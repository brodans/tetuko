import { Cpu, FileText, Monitor, UserSquare2 } from 'lucide-react';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAppContext, type WebPresensiTab } from '../../context/AppContext';
import {
  ambilBerkas,
  ambilDetailPegawai,
  ambilIjinPegawai,
  ambilImei,
  ambilKehadiran,
  ambilLatlong,
  ambilPerizinan,
  login,
  logout,
  muatCaptcha,
  setWebPresensiEpBase,
  urlBerkas,
  type BarisIjin,
  type BarisKehadiran,
  type DetailPegawai,
  type HasilImei,
  type HasilKehadiran,
  type HasilPerizinan,
} from '../../lib/webPresensi';
import {
  adaSesiWebTersimpan,
  bacaSesiWeb,
  hapusSesiWeb,
  sesiKey,
  type SesiWebTersimpan,
} from './sesiWeb';
import { type BerkasState } from './ViewerBerkas';

/** Sesi, captcha, dan data halaman Web Presensi. */
export function useWebPresensi() {
  const {
    webPresensiState,
    setWebPresensiState,
    serverProfile,
    pegawai,
    loginForm,
  } = useAppContext();
  const profileId = serverProfile.id || 'jatim';
  const username = String(pegawai?.nip || loginForm.username || profileId);
  const isBkdWebProfile = serverProfile.mode === 'bkd-rpc';
  const tampilDetail =
    isBkdWebProfile || profileId === 'jatim' || profileId === 'madiun';

  // set EP base for proxy routing
  useEffect(() => {
    setWebPresensiEpBase(serverProfile.epBaseUrl);
    return () => {
      /* keep last */
    };
  }, [serverProfile.epBaseUrl]);

  const DAFTAR_TAB = useMemo(
    () =>
      tampilDetail
        ? [
            { id: 'imei' as const, label: 'IMEI', icon: Cpu },
            {
              id: 'detail' as const,
              label: 'Detail Pegawai',
              icon: UserSquare2,
            },
            { id: 'kehadiran' as const, label: 'Kehadiran', icon: Monitor },
            { id: 'perizinan' as const, label: 'Perizinan', icon: FileText },
          ]
        : [
            { id: 'imei' as const, label: 'IMEI', icon: Cpu },
            { id: 'kehadiran' as const, label: 'Kehadiran', icon: Monitor },
            { id: 'perizinan' as const, label: 'Perizinan', icon: FileText },
          ],
    [tampilDetail],
  );

  const sudahLogin = webPresensiState.sudahLogin;
  const hasilImei = webPresensiState.hasilImei as HasilImei | null;
  const tab = (
    DAFTAR_TAB.some((t) => t.id === webPresensiState.tab)
      ? webPresensiState.tab
      : 'imei'
  ) as WebPresensiTab;
  const kehadiran = webPresensiState.kehadiran as HasilKehadiran | null;
  const detail = (webPresensiState as any).detail as DetailPegawai | null;
  const ijinAjax = (webPresensiState as any).ijinAjax as BarisIjin[] | null;
  const perizinan = webPresensiState.perizinan as HasilPerizinan | null;
  const semuaPerizinan = webPresensiState.semuaPerizinan as BarisIjin[] | null;

  const patch = useCallback(
    (updates: Partial<typeof webPresensiState>) =>
      setWebPresensiState((prev: any) => ({ ...prev, ...updates })),
    [setWebPresensiState],
  );
  const setSudahLogin = useCallback(
    (v: boolean) => patch({ sudahLogin: v }),
    [patch],
  );
  const setPemilikSesi = useCallback(
    (v: string | null) => patch({ pemilikSesi: v }),
    [patch],
  );
  const setHasilImei = useCallback(
    (v: HasilImei | null) => patch({ hasilImei: v as any }),
    [patch],
  );
  const setTab = useCallback((v: WebPresensiTab) => patch({ tab: v }), [patch]);
  const setKehadiran = useCallback(
    (v: HasilKehadiran | null) => patch({ kehadiran: v as any }),
    [patch],
  );
  const setDetail = useCallback(
    (v: DetailPegawai | null) => patch({ detail: v as any }),
    [patch],
  );
  const setIjinAjax = useCallback(
    (v: BarisIjin[] | null) => patch({ ijinAjax: v as any }),
    [patch],
  );
  const setPerizinan = useCallback(
    (v: HasilPerizinan | null) => patch({ perizinan: v as any }),
    [patch],
  );
  const setSemuaPerizinan = useCallback(
    (v: BarisIjin[] | null) => patch({ semuaPerizinan: v as any }),
    [patch],
  );

  const initialNip = String(pegawai?.nip || loginForm.username || '');
  const isBkdWeb = serverProfile.mode === 'bkd-rpc';
  const [nip, setNip] = useState(initialNip);
  const nipDiubahManual = useRef(false);
  const [password, setPassword] = useState(isBkdWeb ? initialNip : '');
  const passwordDiubahManual = useRef(false);
  const [lihatPassword, setLihatPassword] = useState(false);
  const [captcha, setCaptcha] = useState('');
  const [captchaImg, setCaptchaImg] = useState<string | null>(null);
  const [captchaInfo, setCaptchaInfo] = useState('');
  const [loadingCaptcha, setLoadingCaptcha] = useState(false);
  const [loadingProses, setLoadingProses] = useState(false);
  const [loadingLogout, setLoadingLogout] = useState(false);
  const [memulihkanSesi, setMemulihkanSesi] = useState(() =>
    adaSesiWebTersimpan(username, profileId),
  );
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [copied, setCopied] = useState('');
  const [kehadiranErr, setKehadiranErr] = useState('');
  const [kehadiranLoading, setKehadiranLoading] = useState(false);
  const [detailErr, setDetailErr] = useState('');
  const [detailLoading, setDetailLoading] = useState(false);
  const [ijinAjaxErr, setIjinAjaxErr] = useState('');
  const [ijinAjaxLoading, setIjinAjaxLoading] = useState(false);
  const [perizinanErr, setPerizinanErr] = useState('');
  const [perizinanLoading, setPerizinanLoading] = useState(false);
  const [memuatSemua, setMemuatSemua] = useState(false);
  type PetaState = {
    judul: string;
    lat: number | null;
    lng: number | null;
    loading?: boolean;
    err: string;
    sumber?: string;
    alamat?: string;
  };
  const [peta, setPeta] = useState<PetaState | null>(null);
  const titikPeta = useMemo(
    () =>
      peta?.lat != null && peta.lng != null
        ? [
            {
              id: 'presensi',
              nama: peta.judul || 'Lokasi presensi',
              latitude: peta.lat,
              longitude: peta.lng,
              radius: 0,
              dariServer: false,
              aktif: true,
            },
          ]
        : [],
    [peta],
  );
  const [berkas, setBerkas] = useState<BerkasState | null>(null);

  const captchaRef = useRef('');
  const dimuatRef = useRef<any>(
    webPresensiState.dimuat || {
      kehadiran: false,
      detail: false,
      perizinan: false,
    },
  );
  useEffect(() => {
    dimuatRef.current = webPresensiState.dimuat || {
      kehadiran: false,
      detail: false,
      perizinan: false,
    };
  }, [webPresensiState.dimuat]);

  useEffect(() => {
    if (nipDiubahManual.current) return;
    const nextNip = String(pegawai?.nip || loginForm.username || '');
    setNip(nextNip);
    if (isBkdWeb && !passwordDiubahManual.current) {
      setPassword(nextNip);
    }
  }, [pegawai?.nip, loginForm.username, isBkdWeb]);

  function simpanCaptcha(nilai: string) {
    captchaRef.current = nilai;
    setCaptcha(nilai);
  }

  const refreshCaptcha = useCallback(async (alasan = '') => {
    setLoadingCaptcha(true);
    simpanCaptcha('');
    setCaptchaInfo(alasan || 'Memuat captcha...');
    try {
      const hasil = await muatCaptcha();
      setCaptchaImg(hasil.url);
      setCaptchaInfo(
        (alasan ? alasan + ' ' : '') +
          'Ketik kode captcha dari gambar di atas.',
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setCaptchaImg(null);
      setCaptchaInfo(
        `Gagal memuat captcha — ${msg}. Klik ikon refresh untuk coba lagi.`,
      );
    } finally {
      setLoadingCaptcha(false);
    }
    return '';
  }, []);

  const kosongkanData = useCallback(() => {
    setHasilImei(null);
    setKehadiran(null);
    setKehadiranErr('');
    setDetail(null);
    setDetailErr('');
    setIjinAjax(null);
    setIjinAjaxErr('');
    setPerizinan(null);
    setPerizinanErr('');
    setSemuaPerizinan(null);
    setPeta(null);
    dimuatRef.current = { kehadiran: false, detail: false, perizinan: false };
    patch({
      dimuat: { kehadiran: false, detail: false, perizinan: false } as any,
    });
  }, [
    patch,
    setDetail,
    setHasilImei,
    setIjinAjax,
    setKehadiran,
    setPerizinan,
    setSemuaPerizinan,
  ]);

  type ApiError = Error & { sesiHabis?: boolean };

  const tanganiSesiHabis = useCallback(
    async (pesan = 'Sesi berakhir, silakan login ulang.') => {
      hapusSesiWeb(profileId);
      setSudahLogin(false);
      setPemilikSesi(null);
      kosongkanData();
      setTab('imei');
      setError(pesan);
      await refreshCaptcha('Captcha baru dimuat.');
    },
    [
      kosongkanData,
      profileId,
      refreshCaptcha,
      setPemilikSesi,
      setSudahLogin,
      setTab,
    ],
  );

  useEffect(() => {
    let hidup = true;
    if (sudahLogin && webPresensiState.pemilikSesi === username) {
      setMemulihkanSesi(false);
      return () => {
        hidup = false;
      };
    }
    if (sudahLogin) {
      patch({
        sudahLogin: false,
        pemilikSesi: null,
        hasilImei: null,
        tab: 'imei',
        kehadiran: null,
        detail: null,
        ijinAjax: null,
        perizinan: null,
        semuaPerizinan: null,
        dimuat: { kehadiran: false, detail: false, perizinan: false } as any,
      });
    }
    const tersimpan = username ? bacaSesiWeb(username, profileId) : null;
    if (!tersimpan) {
      setMemulihkanSesi(false);
      if (!sudahLogin) void refreshCaptcha();
      return () => {
        hidup = false;
      };
    }
    setMemulihkanSesi(true);
    setError('');
    setStatus('Memverifikasi sesi Web Presensi...');
    void ambilImei()
      .then((hasil) => {
        if (!hidup) return;
        const hasilTerverifikasi = {
          ...hasil,
          profil:
            hasil.profil ??
            tersimpan.hasilImei.profil ??
            (tersimpan.nip ? { nama: '', nip: tersimpan.nip } : null),
        };
        setHasilImei(hasilTerverifikasi as any);
        setSudahLogin(true);
        setPemilikSesi(username);
        const nextTab =
          !tampilDetail && tersimpan.tab === 'detail' ? 'imei' : tersimpan.tab;
        setTab(nextTab);
        dimuatRef.current = {
          kehadiran: false,
          detail: false,
          perizinan: false,
        };
        patch({
          dimuat: { kehadiran: false, detail: false, perizinan: false } as any,
        });
      })
      .catch((e: unknown) => {
        if (!hidup) return;
        const err = e as ApiError;
        if (err.sesiHabis) hapusSesiWeb(profileId);
        setError(
          err.sesiHabis
            ? 'Sesi Web Presensi sudah berakhir. Silakan login kembali.'
            : `Gagal memverifikasi sesi Web Presensi: ${err.message}`,
        );
        void refreshCaptcha();
      })
      .finally(() => {
        if (!hidup) return;
        setMemulihkanSesi(false);
        setStatus('');
      });
    return () => {
      hidup = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [username, profileId]);

  useEffect(() => {
    if (!sudahLogin || !username || !hasilImei) return;
    const sesi: SesiWebTersimpan = {
      versi: 1,
      username,
      nip: hasilImei.profil?.nip ?? nip.trim(),
      hasilImei,
      tab,
    };
    try {
      sessionStorage.setItem(sesiKey(profileId), JSON.stringify(sesi));
    } catch (e) {
      console.warn('Gagal simpan sesi web presensi', e);
    }
  }, [sudahLogin, username, hasilImei, tab, nip, profileId]);

  const jalankan = useCallback(
    function jalankanImpl<T>(opts: {
      fn: () => Promise<T>;
      setData: (d: T) => void;
      setErr: (e: string) => void;
      setLoading: (b: boolean) => void;
    }) {
      const { fn, setData, setErr, setLoading } = opts;
      setErr('');
      setLoading(true);
      return fn()
        .then((data) => {
          setData(data);
          return data as T | null;
        })
        .catch(async (e: unknown) => {
          const err = e as ApiError;
          if (err.sesiHabis) await tanganiSesiHabis(err.message);
          else setErr(err.message);
          return null as T | null;
        })
        .finally(() => setLoading(false));
    },
    [tanganiSesiHabis],
  );

  const muatKehadiran = useCallback(
    (halaman = 1) =>
      jalankan({
        fn: () => ambilKehadiran({ halaman }),
        setData: setKehadiran,
        setErr: setKehadiranErr,
        setLoading: setKehadiranLoading,
      }),
    [jalankan, setKehadiran],
  );
  const muatDetail = useCallback(
    () =>
      jalankan({
        fn: async () => {
          const d = await ambilDetailPegawai();
          if (d.idPegawai) {
            setIjinAjaxErr('');
            setIjinAjaxLoading(true);
            try {
              const ij = await ambilIjinPegawai(d.idPegawai);
              setIjinAjax(ij.baris);
            } catch (e) {
              const err = e as ApiError;
              if (err.sesiHabis) await tanganiSesiHabis(err.message);
              else setIjinAjaxErr(err.message);
            } finally {
              setIjinAjaxLoading(false);
            }
          }
          return d;
        },
        setData: setDetail,
        setErr: setDetailErr,
        setLoading: setDetailLoading,
      }),
    [jalankan, setDetail, setIjinAjax, tanganiSesiHabis],
  );
  const muatPerizinan = useCallback(
    (halaman = 1) =>
      jalankan({
        fn: () => ambilPerizinan({ halaman }),
        setData: setPerizinan,
        setErr: setPerizinanErr,
        setLoading: setPerizinanLoading,
      }),
    [jalankan, setPerizinan],
  );

  const muatSemuaPerizinan = useCallback(async () => {
    setPerizinanErr('');
    setMemuatSemua(true);
    try {
      const pertama = await ambilPerizinan({ halaman: 1 });
      let semua = [...pertama.baris];
      for (let p = 2; p <= pertama.totalHalaman; p++) {
        setStatus(`Memuat halaman ${p}/${pertama.totalHalaman}...`);
        semua = semua.concat((await ambilPerizinan({ halaman: p })).baris);
      }
      setSemuaPerizinan(semua);
      setStatus(`${semua.length} baris dari ${pertama.totalHalaman} halaman.`);
    } catch (e) {
      const err = e as ApiError;
      if (err.sesiHabis) await tanganiSesiHabis(err.message);
      else setPerizinanErr(err.message);
    } finally {
      setMemuatSemua(false);
      setTimeout(() => setStatus(''), 4000);
    }
  }, [setSemuaPerizinan, tanganiSesiHabis]);

  useEffect(() => {
    if (!sudahLogin) return;
    if (tab === 'kehadiran' && !dimuatRef.current.kehadiran) {
      dimuatRef.current.kehadiran = true;
      patch({ dimuat: { ...dimuatRef.current } as any });
      void muatKehadiran(1);
    }
    if (tab === 'detail' && tampilDetail && !dimuatRef.current.detail) {
      dimuatRef.current.detail = true;
      patch({ dimuat: { ...dimuatRef.current } as any });
      void muatDetail();
    }
    if (tab === 'perizinan' && !dimuatRef.current.perizinan) {
      dimuatRef.current.perizinan = true;
      patch({ dimuat: { ...dimuatRef.current } as any });
      void muatPerizinan(1);
    }
  }, [
    tab,
    sudahLogin,
    tampilDetail,
    muatKehadiran,
    muatDetail,
    muatPerizinan,
    patch,
  ]);

  async function proses(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setHasilImei(null);
    setLoadingProses(true);
    try {
      const kode = captchaRef.current.trim();
      if (!kode) {
        setError('Captcha belum terisi. Tunggu OCR selesai atau ketik manual.');
        return;
      }
      await login({ nip: nip.trim(), password, captcha: kode });
      setPassword('');
      passwordDiubahManual.current = false;
      setStatus('Mengambil IMEI...');
      const data = await ambilImei();
      setHasilImei(data as any);
      setSudahLogin(true);
      setPemilikSesi(username);
      setTab('imei');
      dimuatRef.current = { kehadiran: false, detail: false, perizinan: false };
      patch({
        dimuat: { kehadiran: false, detail: false, perizinan: false } as any,
      });
      setStatus(data.imei ? 'Selesai.' : 'Login berhasil, tidak ada IMEI.');
    } catch (err) {
      const ae = err as Error & {
        sesiHabis?: boolean;
        perluCaptchaBaru?: boolean;
      };
      setError(ae.message);
      if (ae.sesiHabis || ae.perluCaptchaBaru)
        await refreshCaptcha('Captcha baru dimuat.');
    } finally {
      setLoadingProses(false);
      setStatus('');
    }
  }

  async function keluar() {
    setLoadingLogout(true);
    try {
      await logout();
    } finally {
      hapusSesiWeb(profileId);
      setSudahLogin(false);
      setPemilikSesi(null);
      kosongkanData();
      setTab('imei');
      setError('');
      setStatus('');
      setLoadingLogout(false);
      void refreshCaptcha();
    }
  }

  async function salin(nilai: string) {
    try {
      await navigator.clipboard.writeText(nilai);
      setCopied(nilai);
      setTimeout(() => setCopied(''), 1500);
    } catch {
      setError('Gagal menyalin ke clipboard.');
    }
  }

  const bukaPeta = useCallback(
    async (row: BarisKehadiran) => {
      const judul =
        [row.nama, row.created_at].filter(Boolean).join(' — ') ||
        'Lokasi presensi';
      if (row.lat == null || row.lng == null) {
        setPeta({
          judul,
          lat: null,
          lng: null,
          loading: false,
          err: 'Baris ini tidak punya koordinat.',
          alamat: '',
        });
        return;
      }
      if (row.idMap) {
        setPeta({
          judul,
          lat: row.lat,
          lng: row.lng,
          loading: false,
          err: '',
          alamat: row.alamatPresensi || '',
        });
        try {
          const k = await ambilLatlong(row.idMap);
          if (k.lat != null && k.lng != null)
            setPeta((p) => (p ? { ...p, lat: k.lat!, lng: k.lng! } : p));
        } catch (e) {
          const err = e as ApiError;
          if (err.sesiHabis) {
            await tanganiSesiHabis(err.message);
            return;
          }
        }
      } else {
        setPeta({
          judul,
          lat: row.lat,
          lng: row.lng,
          loading: false,
          err: '',
          alamat: row.alamatPresensi || '',
        });
      }
    },
    [tanganiSesiHabis],
  );

  const lihatBerkas = useCallback(
    async (path: string) => {
      const nama = String(path).split('/').pop() || 'berkas';
      const proxyUrl = urlBerkas(path);
      const ext = nama.split('.').pop()?.toLowerCase() || '';
      const isImageExt = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(
        ext,
      );
      if (isImageExt && proxyUrl) {
        setBerkas({
          nama,
          loading: false,
          err: '',
          url: proxyUrl,
          tipe: 'image/jpeg',
        });
        return;
      }
      setBerkas({ nama, loading: true, err: '', url: null, tipe: '' });
      try {
        const { blob, contentType } = await ambilBerkas(path);
        setBerkas({
          nama,
          loading: false,
          err: '',
          url: URL.createObjectURL(blob),
          tipe: contentType || blob.type || '',
        });
      } catch (e) {
        const err = e as ApiError;
        if (err.sesiHabis) {
          await tanganiSesiHabis(err.message);
          return;
        }
        setBerkas({
          nama,
          loading: false,
          err: err.message,
          url: null,
          tipe: '',
        });
      }
    },
    [tanganiSesiHabis],
  );

  const tutupBerkas = useCallback(() => {
    setBerkas((b) => {
      if (b?.url && b.url.startsWith('blob:')) URL.revokeObjectURL(b.url);
      return null;
    });
  }, []);
  const barisPerizinanTampil =
    semuaPerizinan || (perizinan ? perizinan.baris : []);
  const berkasUnik = semuaPerizinan
    ? [...new Set(semuaPerizinan.map((r) => r.berkas).filter(Boolean))].length
    : 0;

  return {
    proses,
    tampilDetail,
    sudahLogin,
    hasilImei,
    nip,
    memulihkanSesi,
    nipDiubahManual,
    setNip,
    password,
    passwordDiubahManual,
    setPassword,
    lihatPassword,
    setLihatPassword,
    captcha,
    simpanCaptcha,
    captchaImg,
    loadingCaptcha,
    refreshCaptcha,
    captchaInfo,
    status,
    loadingProses,
    error,
    keluar,
    loadingLogout,
    DAFTAR_TAB,
    setTab,
    tab,
    salin,
    copied,
    muatKehadiran,
    kehadiran,
    kehadiranLoading,
    kehadiranErr,
    bukaPeta,
    muatDetail,
    detailLoading,
    detailErr,
    detail,
    ijinAjaxErr,
    ijinAjaxLoading,
    ijinAjax,
    lihatBerkas,
    setSemuaPerizinan,
    muatPerizinan,
    perizinan,
    perizinanLoading,
    memuatSemua,
    muatSemuaPerizinan,
    perizinanErr,
    semuaPerizinan,
    berkasUnik,
    barisPerizinanTampil,
    peta,
    setPeta,
    titikPeta,
    berkas,
    tutupBerkas,
  };
}

export type DataWeb = ReturnType<typeof useWebPresensi>;
