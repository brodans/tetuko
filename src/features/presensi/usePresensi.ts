import { useCallback, useEffect, useMemo, useState } from 'react';
import { type TitikPeta } from '../../components/peta';
import { useToast } from '../../components/ui/Toast';
import { useAppContext } from '../../context/AppContext';
import { useBackButton } from '../../hooks/useBackButton';
import { useServerContext } from '../../hooks/useServerContext';
import {
  rpcAbsen,
  rpcGetLokasiAbsen,
  rpcGetWorkCode,
  rpcHistoryAbsen,
  type HistoryAbsenModel,
  type LokasiView,
  type WorkCodeView,
} from '../../lib/apiCalls';
import { getNowWIBTime, getTodayWIB } from '../../lib/dateFormatter';
import { checkGeofence } from '../../lib/geo';
import { bacaTitik, type TitikAbsen } from '../../lib/lokasiTersimpan';
import {
  ABSEN_CHECK_TYPE,
  formatLatLong,
  TIPE_IJIN_LABEL,
} from '../../lib/presensiContract';
import {
  isCheckType,
  jamTampil,
  labelCheckType,
  pilihWorkCodeUntukHari,
} from '../../lib/viewModels';

// Foto diproses sederhana (tanpa EXIF) agar kompatibel dan stabil.

/**
 * Opsi jenis absensi — nilai `checktype` yang diterima server.
 *
 * Hint pada "Absen Siang" menyebut rentang 12:00–13:00 karena itulah
 * yang server terapkan; panel ini tidak memblokir, hanya memberi informasi.
 */
export const CHECK_TYPES = [
  {
    value: ABSEN_CHECK_TYPE.DATANG,
    label: 'Absen Datang',
    hint: 'Absen masuk harian',
  },
  {
    value: ABSEN_CHECK_TYPE.PULANG,
    label: 'Absen Pulang',
    hint: 'Absen keluar harian',
  },
  {
    value: ABSEN_CHECK_TYPE.SIANG,
    label: 'Absen Siang',
    hint: 'Umumnya pukul 12:00 – 13:00',
  },
] as const;

/** Opsi `type_ijin` ketika absensi dikirim bersama pengajuan izin. */
export const TIPE_IJIN_OPTIONS = Object.entries(TIPE_IJIN_LABEL);

/**
 * Kalimat saat data Presensi tidak berhasil dimuat karena server pusat.
 *
 * Hulu sesekali membalas badan kosong atau halaman galat HTML — keadaan itu
 * berulang dan mudah terlihat di `getlokasiabsen`. Pada keadaan itu proxy
 * mengirim pesan singkat yang, dibaca sekilas, gampang disalahartikan sebagai
 * masalah akun. Kalimat di sini menegaskan asalnya (server pusat) lebih dulu,
 * lalu menyarankan mencoba lagi — supaya jelas tidak ada yang perlu diperbaiki
 * di akun atau perangkat.
 */
const PESAN_SERVER_PUSAT =
  'Server pusat sedang tidak melayani. Data belum berhasil dimuat — ' +
  'ini gangguan sesaat di sisi server pusat, bukan pada akun atau perangkat ini. ' +
  'Coba lagi beberapa saat lagi.';

/**
 * Apakah galat berasal dari server pusat, bukan dari akun atau perangkat.
 *
 * Dipisah dari pesannya supaya batasnya terbaca: koneksi perangkat terputus
 * (`Koneksi gagal: …`) dan origin ditolak sengaja **tidak** masuk ke sini —
 * penyebab dan saran lanjutannya berbeda, jadi pesannya juga jangan disamakan.
 */
function galatServerPusat(err: unknown): boolean {
  const e = err as { message?: string; huluStatus?: number } | undefined;
  if (!e) return false;
  if (typeof e.huluStatus === 'number' && e.huluStatus >= 502) return true;
  return /server pusat/i.test(e.message ?? '');
}

/** Pesan galat muat data Presensi yang siap ditampilkan. */
function pesanGagalMuat(err: unknown): string {
  if (galatServerPusat(err)) return PESAN_SERVER_PUSAT;
  const pesan = (err as { message?: string } | undefined)?.message?.trim();
  return pesan || 'Gagal memuat data presensi.';
}

/** Jadwal, titik, foto, dan pengiriman absen. */
export function usePresensi() {
  const { pegawai, setActivePage, loginForm } = useAppContext();

  const { context, ready, segarkanTitik } = useServerContext();
  // Titik absen milik akun ini saja — bukan satu daftar bersama untuk semua
  // akun yang bergantian di peramban yang sama.
  const username = pegawai?.nip || loginForm.username || '';
  const toast = useToast();

  const [workCodes, setWorkCodes] = useState<WorkCodeView[]>([]);
  const [history, setHistory] = useState<HistoryAbsenModel[]>([]);
  const [locations, setLocations] = useState<LokasiView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // ── Pilihan yang dikirim ke server ───────────────────────────────
  const [workCodeId, setWorkCodeId] = useState('');
  const [checkType, setCheckType] = useState<number>(ABSEN_CHECK_TYPE.DATANG);
  const [isWfh, setIsWfh] = useState(false);
  const [kirimIjin, setKirimIjin] = useState(false);
  const [typeIjin, setTypeIjin] = useState('1');
  const [keterangan, setKeterangan] = useState('');

  // ── Pemilih titik absen (peta) ───────────────────────────────────
  const [titikSaya, setTitikSaya] = useState<TitikAbsen[]>([]);
  const [pilihOpen, setPilihOpen] = useState(false);
  /** Draft koordinat yang sedang digeser di peta. */
  const [drafPeta, setDrafPeta] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  /** Pilihan peta ini hanya berlaku selama halaman Presensi tetap terbuka. */
  const [koordinatSementara, setKoordinatSementara] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);

  useEffect(() => {
    let aktif = true;
    setTitikSaya([]);
    setKoordinatSementara(null);
    setDrafPeta(null);
    void bacaTitik(username)
      .then((titik) => {
        if (aktif) setTitikSaya(titik);
      })
      .catch(() => {
        if (aktif)
          toast.error('Gagal membaca titik dari penyimpanan perangkat.');
      });
    return () => {
      aktif = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dependensi dipertahankan agar perilaku tidak berubah
  }, [username]);

  // ── Konfirmasi absensi ──────────────────────────────────────────
  const [dialogAbsenOpen, setDialogAbsenOpen] = useState(false);
  const [errorAbsen, setErrorAbsen] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const today = getTodayWIB();

  // ── Muat data ────────────────────────────────────────────────────
  const loadData = useCallback(async () => {
    if (!ready) return;
    setLoading(true);
    setError(null);
    try {
      const [codes, lokasis, riwayat] = await Promise.all([
        rpcGetWorkCode(context),
        rpcGetLokasiAbsen(context),
        rpcHistoryAbsen(context, { tgl: today, page: 1, limit: 30 }),
      ]);
      setWorkCodes(codes);
      setLocations(lokasis);
      setHistory(riwayat);
    } catch (err) {
      setError(pesanGagalMuat(err));
    } finally {
      setLoading(false);
    }
  }, [context, ready, today]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Titik untuk peta: server + milik pengguna + draf.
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
      }));

    const lokal: TitikPeta[] = titikSaya.map((item) => ({
      id: item.id,
      nama: item.nama,
      latitude: item.latitude,
      longitude: item.longitude,
      radius: 100,
      dariServer: false,
      aktif: item.dipakai,
    }));

    const drafTitik: TitikPeta[] = drafPeta
      ? [
          {
            id: '__draf__',
            nama: 'Posisi baru',
            latitude: drafPeta.latitude,
            longitude: drafPeta.longitude,
            radius: 0,
            dariServer: false,
          },
        ]
      : [];

    return [...server, ...lokal, ...drafTitik];
  }, [locations, titikSaya, drafPeta]);

  // ── Sumber koordinat ─────────────────────────────────────────────
  // Titik yang ditandai "Pakai" di halaman Lokasi Absen menggantikan GPS.
  // Dengan begitu koordinat absen bisa disetel dekat kantor lewat peta tanpa
  // perlu GPS, dan tidak ada permintaan izin lokasi ke peramban sama sekali.
  /*
   * Titik yang sedang dipakai — diturunkan dari `titikSaya`, bukan dibaca
   * ulang dari storage.
   *
   * ⚠️ Semula `useMemo(() => bacaTitikAktif(username), [username])`.
   * Dependensinya cuma `username`, jadi memo **tidak pernah dihitung ulang**
   * saat pengguna mengganti titik dari dropdown atau peta. Akibatnya kartu
   * koordinat, hitungan jarak, dan baris konfirmasi di dialog semuanya
   * masih menampilkan titik yang lama — dan `koordinat` tetap `null` kalau
   * sebelumnya belum ada titik, sehingga tombol "Absen" tetap terkunci
   * padahal titik baru saja dibuat.
   *
   * Diturunkan dari state yang sama dengan isi dropdown, jadi keduanya
   * tidak mungkin berbeda: yang tampil di daftar adalah yang akan dikirim.
   */
  const titikPakai = useMemo(
    () => titikSaya.find((item) => item.dipakai) ?? null,
    [titikSaya],
  );
  // Titik server yang dipakai untuk mengecek geofence.
  const activeLocation = useMemo(() => {
    if (locations.length === 0) return null;
    const preferred = locations.find(
      (item) => String(item.id) === String(pegawai?.idLokasi ?? ''),
    );
    return preferred ?? locations[0];
  }, [locations, pegawai?.idLokasi]);

  // Koordinat yang benar-benar dikirim.
  //
  // Tidak ada fallback ke GPS: aplikasi ini tidak pernah meminta izin lokasi
  // ke peramban. Kalau belum ada titik yang dipilih, koordinat kosong dan
  // absensi diblokir di UI dengan arahan memilih titik dulu.
  const koordinat = useMemo(
    () =>
      koordinatSementara ??
      (titikPakai
        ? { latitude: titikPakai.latitude, longitude: titikPakai.longitude }
        : null),
    [koordinatSementara, titikPakai],
  );

  // Jarak ke titik server dihitung dari koordinat yang akan dikirim,
  // sehingga angkanya sama dengan yang dilihat server.
  const geofence = useMemo(
    () =>
      checkGeofence(
        koordinat?.latitude ?? null,
        koordinat?.longitude ?? null,
        activeLocation?.latitude,
        activeLocation?.longitude,
        activeLocation?.radius,
      ),
    [koordinat, activeLocation],
  );

  // ── Jadwal hari ini ──────────────────────────────────────────────
  const schedule = useMemo(
    () => pilihWorkCodeUntukHari(workCodes, today),
    [workCodes, today],
  );

  // Preselect work code yang cocok dengan hari ini, begitu daftar dimuat.
  useEffect(() => {
    if (workCodeId || !schedule) return;
    setWorkCodeId(String(schedule.id));
  }, [schedule, workCodeId]);

  const selectedWorkCode = useMemo(
    () => workCodes.find((code) => String(code.id) === workCodeId) ?? null,
    [workCodes, workCodeId],
  );

  // ── Absensi hari ini ─────────────────────────────────────────────
  // `history_absen` mengembalikan satu baris per rekaman, jadi absen
  // datang/pulang hari ini dibaca dari sana — `cekabsen` hanya
  // hanya untuk satu jenis absensi dan selalu memerlukan work_code.
  const punchMasuk = history.find((row) =>
    isCheckType(row.checktype, ABSEN_CHECK_TYPE.DATANG),
  );
  const punchPulang = history.find((row) =>
    isCheckType(row.checktype, ABSEN_CHECK_TYPE.PULANG),
  );
  const jamMasukAktif = jamTampil(punchMasuk?.waktu);
  const jamPulangAktif = jamTampil(punchPulang?.waktu);

  // WFH hanya diizinkan hari Jumat.
  const hariWfh =
    new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      timeZone: 'Asia/Jakarta',
    })
      .format(new Date(`${today}T00:00:00Z`))
      .toLowerCase() === 'jumat';

  // ── Buka konfirmasi ─────────────────────────────────────────────
  const handleAbsen = () => {
    setError(null);
    setErrorAbsen('');
    if (!workCodeId) {
      setError('Work Code wajib dipilih — server menolak tanpa itu.');
      return;
    }
    if (!koordinat) {
      setError('Koordinat belum dipilih. Pilih titik di peta lebih dulu.');
      return;
    }
    setDialogAbsenOpen(true);
  };

  // ── Kirim absensi ───────────────────────────────────────────────
  const submitAbsen = async () => {
    setError(null);
    setErrorAbsen('');
    if (!workCodeId) {
      setErrorAbsen('Work Code wajib dipilih — server menolak tanpa itu.');
      return;
    }
    if (!koordinat) {
      setErrorAbsen('Koordinat belum dipilih. Pilih titik di peta lebih dulu.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await rpcAbsen(
        {
          ...context,
          lastLatLong: formatLatLong(koordinat.latitude, koordinat.longitude),
        },
        {
          checkType,
          workCode: workCodeId,
          isWfh,
          withIjin: kirimIjin,
          keterangan: kirimIjin ? keterangan.trim() : '',
          typeIjin: kirimIjin ? typeIjin : 0,
          // Koordinat selalu dari titik peta, bukan GPS perangkat — jadi
          // tidak pernah berstatus mock location.
          mock: false,
        },
      );

      if (result === null) {
        setErrorAbsen(
          'Server pusat tidak mengembalikan hasil absensi. Coba lagi beberapa saat.',
        );
        return;
      }
      if (result.absen === false) {
        setErrorAbsen(result.message || 'Server menolak absensi ini.');
        return;
      }

      toast.success(
        `Absen ${labelCheckType(String(checkType))} tercatat pada ${getNowWIBTime().slice(0, 5)} WIB.`,
      );
      setDialogAbsenOpen(false);
      setKeterangan('');
      setKirimIjin(false);
      await loadData();
    } catch (err: any) {
      setErrorAbsen(err?.message ?? 'Gagal mengirim absensi ke server pusat.');
    } finally {
      setSubmitting(false);
    }
  };

  // Tombol kembali menutup dialog konfirmasi lebih dulu.
  useBackButton(dialogAbsenOpen, () => {
    if (!dialogAbsenOpen) return false;
    setDialogAbsenOpen(false);
    return true;
  });

  return {
    ready,
    pegawai,
    setActivePage,
    today,
    loadData,
    error,
    jamMasukAktif,
    schedule,
    jamPulangAktif,
    koordinatSementara,
    titikPakai,
    koordinat,
    username,
    setKoordinatSementara,
    setTitikSaya,
    segarkanTitik,
    setDialogAbsenOpen,
    toast,
    titikSaya,
    activeLocation,
    setDrafPeta,
    setPilihOpen,
    geofence,
    workCodeId,
    setWorkCodeId,
    workCodes,
    setCheckType,
    checkType,
    isWfh,
    hariWfh,
    setIsWfh,
    kirimIjin,
    setKirimIjin,
    typeIjin,
    setTypeIjin,
    keterangan,
    setKeterangan,
    handleAbsen,
    loading,
    history,
    dialogAbsenOpen,
    submitting,
    submitAbsen,
    errorAbsen,
    selectedWorkCode,
    pilihOpen,
    drafPeta,
    titikPeta,
  };
}

export type DataPresensi = ReturnType<typeof usePresensi>;
