import { useCallback, useEffect, useRef, useState } from 'react';
import { useAppContext } from '../context/AppContext';
import {
  ambilPenghentianAndroid,
  isAndroidTetuko,
  requestAndroidBatteryOptimization,
  requestAndroidNotificationPermission,
  startAndroidForegroundService,
  stopAndroidForegroundService,
} from '../lib/androidNative';
import { syncAllCloudToLocal } from '../lib/cloudAutomationSync';
import { getTodayWIB } from '../lib/dateFormatter';
import { AUTOMATION_AVAILABLE } from '../lib/deployMode';
import {
  getNativeAutomationState,
  isTauriRuntime,
  setNativeScheduler,
  syncNativeAutomation,
} from '../lib/nativeAutomation';
import { saveNativeSessionContext } from '../lib/nativeSessionContextStore';
import {
  getPenjadwalAktifStorage,
  setPenjadwalAktifStorage,
} from '../lib/penjadwal';
import { tulisLog } from '../lib/presetOtomatisasi';
import { bacaRiwayatMesin, logDariKejadian } from '../lib/riwayatMesin';
import { getServerProfile } from '../lib/serverProfiles';
import {
  kumpulkanJadwal,
  ringkasJadwal,
  type JadwalAkun,
} from '../lib/sinkronPreset';

const JEDA_SINKRON_MS = 60_000;
/** Sinkronisasi pertama menunggu tampilan awal selesai digambar. */
const JEDA_AWAL_MS = 4_000;
/** Cloud cukup ditarik sesekali; perubahan di perangkat ini langsung dikirim. */
const JEDA_CLOUD_MS = 10 * 60_000;

const kabariHalaman = () =>
  window.dispatchEvent(new Event('presensi-preset-updated'));

/** Layanan latar Android hanya menyala bila memang ada preset yang harus dijalankan. */
function aturLayananAndroid(
  aktif: boolean,
  jadwal: Record<string, JadwalAkun>,
): void {
  if (!isAndroidTetuko()) return;
  const adaPreset = Object.values(jadwal).some((j) =>
    j.unified_presets.some((p) => p.aktif),
  );
  if (!aktif || !adaPreset) {
    stopAndroidForegroundService();
    return;
  }
  requestAndroidNotificationPermission();
  startAndroidForegroundService(
    'Presensi otomatis aktif',
    ringkasJadwal(
      jadwal,
      (id) => getServerProfile(id).label,
      getTodayWIB(),
      new Date(Date.now() + 7 * 3_600_000).getUTCDay(),
    ),
  );
}

/**
 * Jembatan antara halaman dan mesin preset.
 *
 * Halaman hanya mengirim jadwal dan menampilkan hasilnya. Presensinya dijalankan oleh mesin native
 * di `src-tauri/src/automation.rs`, jadi tetap berjalan saat halaman ditutup.
 */
function Penjembatan() {
  const { pegawai, serverProfileId } = useAppContext();
  const [aktif, setAktif] = useState(getPenjadwalAktifStorage);
  const berjalan = useRef(false);
  const ulangi = useRef(false);
  const cloudTerakhir = useRef(0);
  const izinDiminta = useRef(false);

  useEffect(() => {
    const ubah = (e: Event) =>
      setAktif(Boolean((e as CustomEvent<boolean>).detail));
    window.addEventListener('presensi-scheduler-toggle', ubah);
    return () => window.removeEventListener('presensi-scheduler-toggle', ubah);
  }, []);

  // Sesi akun yang sedang dipakai disimpan supaya mesin tidak perlu masuk ulang.
  useEffect(() => {
    const nip = pegawai?.nip;
    if (!nip) return;
    void saveNativeSessionContext(serverProfileId, nip, { ...pegawai });
  }, [pegawai, serverProfileId]);

  const sinkron = useCallback(async () => {
    // Perubahan yang datang saat sinkronisasi berjalan dikirim sesudahnya, tidak dibuang.
    if (berjalan.current) {
      ulangi.current = true;
      return;
    }
    berjalan.current = true;
    try {
      do {
        ulangi.current = false;
        if (Date.now() - cloudTerakhir.current > JEDA_CLOUD_MS) {
          cloudTerakhir.current = Date.now();
          await syncAllCloudToLocal();
        }
        const jadwal = await kumpulkanJadwal(aktif);
        await syncNativeAutomation(jadwal);
        aturLayananAndroid(aktif, jadwal);
      } while (ulangi.current);
    } catch (e) {
      // Mesin tetap memakai jadwal terakhir yang utuh.
      console.warn('[preset] Jadwal belum tersinkron:', e);
    } finally {
      berjalan.current = false;
    }
  }, [aktif]);

  /** Presensi yang berjalan saat halaman tertutup disalin ke riwayat di halaman. */
  const salinRiwayat = useCallback(async () => {
    const riwayat = bacaRiwayatMesin(await getNativeAutomationState());
    for (const r of riwayat) await tulisLog(r.username, r.log, r.profileId);
    if (riwayat.length > 0) kabariHalaman();
  }, []);

  useEffect(() => {
    void setNativeScheduler(aktif);
    if (aktif && !izinDiminta.current) {
      izinDiminta.current = true;
      requestAndroidBatteryOptimization();
    }
  }, [aktif]);

  useEffect(() => {
    const kembali = () => {
      if (document.visibilityState !== 'visible') return;
      if (ambilPenghentianAndroid()) setPenjadwalAktifStorage(false);
      void salinRiwayat();
    };
    kembali();
    document.addEventListener('visibilitychange', kembali);
    return () => document.removeEventListener('visibilitychange', kembali);
  }, [salinRiwayat]);

  useEffect(() => {
    const kirim = () => void sinkron();
    const awal = setTimeout(kirim, JEDA_AWAL_MS);
    const berkala = setInterval(kirim, JEDA_SINKRON_MS);
    window.addEventListener('presensi-automasi-updated', kirim);
    return () => {
      clearTimeout(awal);
      clearInterval(berkala);
      window.removeEventListener('presensi-automasi-updated', kirim);
    };
  }, [sinkron]);

  useEffect(() => {
    let lepas: (() => void) | undefined;
    let selesai = false;
    void import('@tauri-apps/api/event').then(async ({ listen }) => {
      const berhenti = await listen<unknown>(
        'tetuko://automation-executed',
        async ({ payload }) => {
          const hasil = logDariKejadian(payload);
          if (!hasil) return;
          await tulisLog(hasil.username, hasil.log, hasil.profileId);
          kabariHalaman();
        },
      );
      if (selesai) berhenti();
      else lepas = berhenti;
    });
    return () => {
      selesai = true;
      lepas?.();
    };
  }, []);

  return null;
}

export default function GlobalPresetScheduler() {
  return AUTOMATION_AVAILABLE && isTauriRuntime() ? <Penjembatan /> : null;
}
