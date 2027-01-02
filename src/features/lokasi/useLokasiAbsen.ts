import { useCallback, useEffect, useMemo, useState } from 'react';
import { type TitikPeta } from '../../components/peta';
import { useToast } from '../../components/ui/Toast';
import { useAppContext } from '../../context/AppContext';
import { useServerContext } from '../../hooks/useServerContext';
import { rpcGetLokasiAbsen, type LokasiView } from '../../lib/apiCalls';
import {
  bacaTitik,
  bersihkanSemua,
  buangTitikLegacy,
  clearTitikAktif,
  hapusTitik,
  jadikanAktif,
  setTitikAktif,
  tambahTitik,
  type TitikAbsen,
} from '../../lib/lokasiTersimpan';

/** Batas jumlah titik agar localStorage tidak membengkak. */
const MAX_TITIK = 40;

/** Kepresisian penulisan koordinat saat menyunting. */
export const KOORD_DESIMAL = 6;

/** Titik absen dari server dan titik pribadi. */
export function useLokasiAbsen() {
  const { pegawai, loginForm } = useAppContext();
  const { context, ready, titikAbsen, segarkanTitik } = useServerContext();
  const toast = useToast();

  // Titik milik **akun ini saja**. Dulu kuncinya global, jadi seluruh akun
  // yang bergantian di peramban yang sama berbagi satu daftar — dan satu
  // orang bisa absen memakai titik milik orang lain.
  const username = pegawai?.nip || loginForm.username || '';

  const [locations, setLocations] = useState<LokasiView[]>([]);
  const [milikSaya, setMilikSaya] = useState<TitikAbsen[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // ── Mode peta ────────────────────────────────────────────────────
  const [terpilih, setTerpilih] = useState<string | null>(null);
  const [draf, setDraf] = useState<{
    latitude: string;
    longitude: string;
    nama: string;
  } | null>(null);
  const [konfirmasiBersihkan, setKonfirmasiBersihkan] = useState(false);

  const loadData = useCallback(async () => {
    if (!ready) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setLocations(await rpcGetLokasiAbsen(context));
    } catch (err: any) {
      setError(err?.message ?? 'Gagal memuat daftar lokasi absen.');
    } finally {
      setLoading(false);
    }
  }, [context, ready]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Muat ulang dari IndexedDB saat ganti akun; jangan tampilkan titik akun lama.
  useEffect(() => {
    let aktif = true;
    setMilikSaya([]);
    void bacaTitik(username)
      .then((titik) => {
        if (aktif) setMilikSaya(titik);
      })
      .catch(() => {
        if (aktif)
          toast.error('Gagal membaca titik dari penyimpanan perangkat.');
      });
    // Buang kunci lama yang menyimpan titik BERSAMA antar akun. Sekali saja
    // per buka halaman — tidak dipindahkan ke akun mana pun, karena
    // data bersama tidak bisa diketahui milik siapa.
    buangTitikLegacy();
    return () => {
      aktif = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dependensi dipertahankan agar perilaku tidak berubah
  }, [username]);

  // ── Titik untuk peta ─────────────────────────────────────────────
  // Titik server pakai radius asli dari server. Titik milik pengguna
  // tidak punya radius — yang menentukan jarak tetap titik server.
  const drafLatitude = draf?.latitude ?? null;
  const drafLongitude = draf?.longitude ?? null;
  const drafAktif = draf !== null;
  const titikPeta: TitikPeta[] = useMemo(() => {
    const server: TitikPeta[] = locations
      .filter((item) => item.latitude !== null && item.longitude !== null)
      .map((item) => ({
        id: `server-${item.id}`,
        nama: item.nama || item.satuanKerja || item.kode,
        latitude: item.latitude as number,
        longitude: item.longitude as number,
        radius: item.radius,
        dariServer: true,
        aktif: terpilih === `server-${item.id}`,
      }));

    const lokal: TitikPeta[] = milikSaya.map((item) => ({
      id: item.id,
      nama: item.nama,
      latitude: item.latitude,
      longitude: item.longitude,
      radius: 0,
      dariServer: false,
      aktif: item.dipakai,
    }));

    const drafTitik: TitikPeta[] = drafAktif
      ? [
          {
            id: '__draf__',
            nama: 'Lokasi baru',
            latitude: Number(drafLatitude),
            longitude: Number(drafLongitude),
            radius: 0,
            dariServer: false,
            aktif: true,
          },
        ]
      : [];

    return [...server, ...lokal, ...drafTitik];
  }, [locations, milikSaya, terpilih, drafAktif, drafLatitude, drafLongitude]);

  // Fokus awal: titik kantor server, atau titik yang sedang dipakai.
  const fokusAwal = useMemo(
    () =>
      titikAbsen
        ? { id: titikAbsen.id }
        : locations[0]
          ? { id: `server-${locations[0].id}` }
          : null,
    [titikAbsen, locations],
  );

  // ── Aksi titik ──────────────────────────────────────────────────
  const mulaiDraf = (seed: {
    latitude: number;
    longitude: number;
    nama?: string;
  }) => {
    setDraf({
      latitude: seed.latitude.toFixed(KOORD_DESIMAL),
      longitude: seed.longitude.toFixed(KOORD_DESIMAL),
      nama: seed.nama ?? '',
    });
    setTerpilih('__draf__');
  };

  const geserTitik = (
    _id: string,
    koordinat: { latitude: number; longitude: number },
  ) => {
    setDraf((prev) =>
      prev
        ? {
            ...prev,
            latitude: koordinat.latitude.toFixed(KOORD_DESIMAL),
            longitude: koordinat.longitude.toFixed(KOORD_DESIMAL),
          }
        : prev,
    );
  };

  const simpanDraf = async () => {
    if (!draf) return;
    const latitude = Number(draf.latitude);
    const longitude = Number(draf.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      toast.error('Latitude dan longitude harus berupa angka.');
      return;
    }
    if (latitude < -90 || latitude > 90) {
      toast.error('Latitude harus antara -90 dan 90.');
      return;
    }
    if (longitude < -180 || longitude > 180) {
      toast.error('Longitude harus antara -180 dan 180.');
      return;
    }
    if (milikSaya.length >= MAX_TITIK) {
      toast.error(`Maksimal ${MAX_TITIK} titik. Hapus yang lama dulu.`);
      return;
    }

    try {
      const created = await tambahTitik(username, {
        nama: draf.nama.trim() || `Titik ${milikSaya.length + 1}`,
        latitude,
        longitude,
        dipakai: false,
      });
      setMilikSaya((prev) => [created, ...prev]);
      setDraf(null);
      setTerpilih(created.id);
      toast.success('Titik disimpan di perangkat ini.');
    } catch {
      toast.error('Titik gagal disimpan ke penyimpanan perangkat.');
    }
  };

  const pakai = async (id: string) => {
    try {
      await setTitikAktif(username, id);
    } catch {
      toast.error('Titik gagal diaktifkan.');
      return;
    }
    setMilikSaya((prev) =>
      prev.map((item) => ({ ...item, dipakai: item.id === id })),
    );
    // Segarkan juga koordinat yang disuntik ke panggilan berikutnya. Tanpa
    // ini, `context.lastLatLong` masih koordinat lama sampai polling 5 detik
    // selesai — jadi navigasi ke Presensi dan langsung absen bisa mengirim
    // titik sebelumnya.
    segarkanTitik();
    const nama = milikSaya.find((item) => item.id === id)?.nama ?? 'Titik';
    toast.success(`"${nama}" menjadi koordinat absen di halaman Presensi.`);
  };

  const pakaiTitikServer = async (location: LokasiView) => {
    // Titik server bisa langsung dipakai sebagai koordinat absen dengan
    // menyalinnya ke daftar lokal — tidak perlu mengetik koordinat.
    // `jadikanAktif` menyalin titik kalau belum ada, lalu menandainya.
    // `tambahTitik` + `setTitikAktif` terpisah bisa menyisakan dua titik
    // "dipakai" kalau salah satunya gagal di tengah jalan.
    try {
      const entry = await jadikanAktif(username, {
        nama: location.nama || location.satuanKerja || `Titik ${location.id}`,
        latitude: location.latitude as number,
        longitude: location.longitude as number,
        dipakai: true,
      });
      setMilikSaya(entry);
      segarkanTitik();
      toast.success(
        'Titik kantor disalin ke daftar dan langsung dipakai untuk absensi.',
      );
    } catch {
      toast.error('Titik kantor gagal disimpan ke perangkat.');
    }
  };

  const hapus = async (id: string) => {
    try {
      setMilikSaya(await hapusTitik(username, id));
    } catch {
      toast.error('Titik gagal dihapus.');
      return;
    }
    if (terpilih === id) setTerpilih(null);
    if (titikAbsen?.id === id) await clearTitikAktif(username);
    segarkanTitik();
    toast.success('Titik dihapus dari daftar akun ini.');
  };

  const bersihkan = async () => {
    setKonfirmasiBersihkan(false);
    // Hanya titik akun ini. `bersihkanSemua()` tanpa username menghapus kunci
    // global — yang justru menjadi bug aslinya.
    try {
      await bersihkanSemua(username);
      setMilikSaya([]);
      setTerpilih(null);
      segarkanTitik();
      toast.success('Semua titik lokal akun ini dihapus.');
    } catch {
      toast.error('Titik gagal dihapus dari perangkat.');
    }
  };

  return {
    error,
    titikAbsen,
    loading,
    locations,
    titikPeta,
    draf,
    geserTitik,
    mulaiDraf,
    setTerpilih,
    terpilih,
    fokusAwal,
    setDraf,
    simpanDraf,
    milikSaya,
    setKonfirmasiBersihkan,
    pakai,
    hapus,
    pakaiTitikServer,
    konfirmasiBersihkan,
    bersihkan,
  };
}

export type DataLokasi = ReturnType<typeof useLokasiAbsen>;
