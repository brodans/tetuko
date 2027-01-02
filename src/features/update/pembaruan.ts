/** Keadaan pembaruan aplikasi. Dipakai bersama oleh banner di halaman awal dan tab Pembaruan. */
import { Channel, invoke } from '@tauri-apps/api/core';
import { useSyncExternalStore } from 'react';
import { installAndroidUpdate } from '../../lib/androidNative';
import { isTauriRuntime } from '../../lib/nativeAutomation';
import {
  checkLatestRelease,
  type UpdateAsset,
  type UpdateInfo,
} from '../../lib/updateChecker';

export type JenisBerkas = 'apk' | 'appimage' | 'deb' | 'none';

export type Tahap =
  | 'diam'
  | 'memeriksa'
  | 'mengunduh'
  | 'siap'
  | 'memasang'
  | 'izin';

export interface KeadaanPembaruan {
  tahap: Tahap;
  info: UpdateInfo | null;
  /** Berkas yang cocok untuk perangkat ini, atau null bila harus dipasang manual. */
  berkas: UpdateAsset | null;
  jenis: JenisBerkas;
  terunduh: number;
  total: number;
  galat: string;
  diperiksa: number | null;
  ditunda: boolean;
}

const KUNCI_TUNDA = 'tetuko_update_dismissed_version';

const AWAL: KeadaanPembaruan = {
  tahap: 'diam',
  info: null,
  berkas: null,
  jenis: 'none',
  terunduh: 0,
  total: 0,
  galat: '',
  diperiksa: null,
  ditunda: false,
};

let keadaan = AWAL;
let letakBerkas = '';
const pendengar = new Set<() => void>();

function ubah(perubahan: Partial<KeadaanPembaruan>) {
  keadaan = { ...keadaan, ...perubahan };
  pendengar.forEach((beri) => beri());
}

const pesan = (e: unknown) =>
  typeof e === 'string' ? e : (e as Error)?.message || 'Terjadi kesalahan.';

export function pilihBerkas(
  info: Pick<UpdateInfo, 'apk' | 'appImage' | 'deb'>,
  jenis: JenisBerkas,
): UpdateAsset | null {
  const berkas = { apk: info.apk, appimage: info.appImage, deb: info.deb };
  return (jenis !== 'none' && berkas[jenis]) || null;
}

const sibuk = () =>
  ['memeriksa', 'mengunduh', 'memasang'].includes(keadaan.tahap);

/** Memeriksa rilis terbaru. `diamDiam` untuk pemeriksaan otomatis saat aplikasi dibuka. */
export async function periksaPembaruan(diamDiam = false): Promise<void> {
  if (sibuk()) return;
  const sebelumnya = keadaan.tahap;
  ubah({ tahap: 'memeriksa', galat: '' });
  try {
    const jenis = isTauriRuntime()
      ? await invoke<JenisBerkas>('update_target')
      : 'none';
    const info = await checkLatestRelease();
    const masihSama = info.latestVersion === keadaan.info?.latestVersion;
    let ditunda = false;
    try {
      ditunda = localStorage.getItem(KUNCI_TUNDA) === info.latestVersion;
    } catch {}
    ubah({
      info,
      jenis,
      ditunda,
      berkas: pilihBerkas(info, jenis),
      diperiksa: Date.now(),
      // Unduhan yang sudah siap tidak perlu diulang hanya karena diperiksa lagi.
      tahap: sebelumnya === 'siap' && masihSama ? 'siap' : 'diam',
    });
  } catch (e) {
    ubah({
      tahap: sebelumnya === 'siap' ? 'siap' : 'diam',
      galat: diamDiam ? '' : pesan(e),
    });
  }
}

/** Mengunduh langsung di dalam aplikasi, lalu membuka pemasangnya. */
export async function unduhPembaruan(): Promise<void> {
  const { berkas } = keadaan;
  if (!berkas || sibuk()) return;
  ubah({
    tahap: 'mengunduh',
    galat: '',
    terunduh: 0,
    total: berkas.size,
  });
  try {
    const kemajuan = new Channel<{ downloaded: number; total: number }>();
    kemajuan.onmessage = ({ downloaded, total }) =>
      ubah({ terunduh: downloaded, total });
    letakBerkas = await invoke<string>('update_download', {
      url: berkas.url,
      size: berkas.size,
      digest: berkas.digest ?? '',
      onProgress: kemajuan,
    });
    ubah({ tahap: 'siap' });
  } catch (e) {
    ubah({ tahap: 'diam', galat: pesan(e) });
    return;
  }
  // AppImage langsung mengganti dan memulai ulang aplikasi, jadi menunggu persetujuan pengguna.
  if (keadaan.jenis !== 'appimage') await pasangPembaruan();
}

export async function pasangPembaruan(): Promise<void> {
  if (!letakBerkas || sibuk()) return;
  ubah({ tahap: 'memasang', galat: '' });
  try {
    if (keadaan.jenis === 'apk') {
      const hasil = installAndroidUpdate(letakBerkas);
      if (hasil !== 'ok' && hasil !== 'izin') throw new Error(hasil);
      ubah({ tahap: hasil === 'izin' ? 'izin' : 'siap' });
      return;
    }
    await invoke('update_install');
    ubah({ tahap: 'siap' });
  } catch (e) {
    ubah({ tahap: 'siap', galat: pesan(e) });
  }
}

/** Sembunyikan banner untuk versi ini saja. */
export function tundaPembaruan(): void {
  const versi = keadaan.info?.latestVersion;
  if (!versi) return;
  try {
    localStorage.setItem(KUNCI_TUNDA, versi);
  } catch {}
  ubah({ ditunda: true });
}

export function usePembaruan(): KeadaanPembaruan {
  return useSyncExternalStore(
    (beri) => {
      pendengar.add(beri);
      return () => pendengar.delete(beri);
    },
    () => keadaan,
  );
}

/** Hanya untuk pengujian. */
export function aturUlangPembaruan(): void {
  keadaan = AWAL;
  letakBerkas = '';
}
