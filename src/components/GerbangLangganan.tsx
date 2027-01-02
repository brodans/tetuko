import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useToast } from './ui/Toast';
import { loadAppAuthSession } from '../lib/appAuthSession';
import {
  bolehMasuk,
  paketEfektif,
  ringkasanLangganan,
  type DokumenTagihan,
  type PengaturanBilling,
  type RingkasanLangganan,
} from '../lib/langganan';
import {
  TUNGGU_VERIFIKASI_DETIK,
  bacaTungguVerifikasi,
  hapusTungguVerifikasi,
  simpanTungguVerifikasi,
  type InfoTungguVerifikasi,
} from '../features/gerbang/tungguVerifikasi';
import { resetAutoLogin } from '../lib/serverAutoLogin';
import { clearServerSessionCache } from '../lib/cacheManager';
import { isFirebaseReady } from '../lib/firebase';
import { LayarTungguVerifikasi } from '../features/gerbang/LayarTungguVerifikasi';
import { LayarLanggananHabis } from '../features/gerbang/LayarLanggananHabis';
export {
  TUNGGU_VERIFIKASI_DETIK,
  formatHitungMundur,
} from '../features/gerbang/tungguVerifikasi';
export { LayarLanggananHabis } from '../features/gerbang/LayarLanggananHabis';
export { LayarTungguVerifikasi } from '../features/gerbang/LayarTungguVerifikasi';

/** Berapa sering status langganan dicek ulang selama masa tunggu. */
const JEDA_CEK_VERIFIKASI_MS = 5000;

/**
 * Gerbang langganan.
 *
 * ## Kenapa satu titik, bukan di tiap halaman
 *
 * "Wajib berlangganan" hanya bisa dijamin kalau ada **satu** tempat yang
 * bisa menolak. Kalau tiap halaman memeriksa sendiri, pasti ada satu yang
 * lupa — dan langganan berhenti jadi wajib di halaman itu.
 *
 * Jadi `MainApp` (beserta sidebar, topbar, dan seluruh halaman yang di-lazy
 * load) dirender **di dalam** komponen ini. Akun yang tidak berhak tidak
 * akan pernah sampai ke `MainApp`, artinya:
 *
 * - Auto-login server pusat tidak dijalankan — efeknya ada di `MainApp`.
 * - Tidak ada satu pun menu yang ter-render, jadi tidak bisa dinavigasi.
 * - `resetAutoLogin()` + `clearServerSessionCache()` dipanggil eksplisit
 *   supaya request yang mungkin sudah berjalan ikut berhenti.
 *
 * ## Pengecualian
 *
 * Hanya dua: akun `admin` (kalau admin ikut terkunci, tidak ada yang bisa
 * membukanya lagi) dan akun yang ditandai gratis oleh admin.
 *
 * ## Modal muncul sendiri
 *
 * Begitu statusnya ketahuan tidak entitled, dialog pembayaran langsung
 * dibuka. Minta pengguna mencari tombol dulu adalah langkah yang tidak
 * perlu — tujuannya jelas, dan menunda hanya menambah gesekan. Tombolnya
 * tetap ada di bawah supaya kalau dialog ditutup masih ada jalan kembali.
 *
 * ## Masa tunggu setelah menekan tombol konfirmasi
 *
 * Satu tombol "Saya Sudah Bayar" sekaligus membuka WhatsApp dengan detail
 * tagihan dan mengirim pernyataan bayar ke server. Setelah itu dialog ditutup
 * dan seluruh aplikasi diganti `LayarTungguVerifikasi` selama 5 menit: tidak
 * ada satu pun tombol yang bisa ditekan.
 *
 * Tujuannya bukan menunda — tujuannya memastikan satu keputusan punya satu
 * akibat, dan memberi waktu bagi admin membaca pesan di WhatsApp sebelum
 * pengguna memutuskan untuk membayar lagi.
 */
export default function GerbangLangganan({
  children,
  onKeluar,
  fallbackLoading,
  onLoadingChange,
}: {
  children: ReactNode;
  onKeluar: () => void;
  fallbackLoading?: ReactNode;
  /**
   * Lapor ke pemanggil apakah gerbang **sedang menampilkan kerangka** sambil
   * memeriksa status langganan.
   *
   * Dipakai `AppShell` untuk mengangkat satu skeleton yang sama dari masa
   * pemeriksaan sesi sampai gerbang selesai — supaya kerangka tidak sempat
   * dilepas lalu dipasang ulang (yang membuat pulsanya melompat dan terbaca
   * seperti berlapis-lapis).
   */
  onLoadingChange?: (memuat: boolean) => void;
}) {
  const toast = useToast();
  const appSession = loadAppAuthSession();
  const username = (
    appSession?.user?.username ||
    (appSession?.role === 'admin' ? 'admin' : '') ||
    ''
  )
    .trim()
    .toLowerCase();
  const role = (appSession?.role ?? 'user') as 'admin' | 'user';

  const [ringkasan, setRingkasan] = useState<RingkasanLangganan | null>(null);
  const [pengaturan, setPengaturan] = useState<PengaturanBilling | null>(null);
  const [tagihan, setTagihan] = useState<DokumenTagihan[]>([]);
  const [loading, setLoading] = useState(true);
  const [bayar, setBayar] = useState(false);
  /** Non-null selama masa tunggu verifikasi — lihat `LayarTungguVerifikasi`. */
  const [tunggu, setTunggu] = useState<InfoTungguVerifikasi | null>(null);
  const [sisaDetik, setSisaDetik] = useState(TUNGGU_VERIFIKASI_DETIK);
  /** Dialog hanya boleh auto-terbuka sekali per mount — bukan tiap render. */
  const sudahAutoBuka = useRef(false);

  /*
   * `orderId` tagihan `menunggu` yang sedang diselesaikan, bukan yang baru.
   *
   * Ada di parent, bukan di `LayarLanggananHabis`, karena **auto-open** juga
   * perlu menyetelnya — dan auto-open terjadi sebelum layar itu dirender.
   */
  const [lanjutkan, setLanjutkan] = useState<string | null>(null);
  /** Paket yang diklik di kartu — dialog langsung ke "pilih metode". */
  const [paketTerpilih, setPaketTerpilih] = useState<string | null>(null);

  /** Buka dialog untuk menyelesaikan tagihan yang sudah ada. */
  const mulaiLewatTagihan = useCallback((orderId: string) => {
    setPaketTerpilih(null);
    setLanjutkan(orderId);
    setBayar(true);
  }, []);

  /**
   * Nomor urut muatan — penjaga tumpang-tindih.
   *
   * `muat()` dipanggil dari tiga tempat: sekali saat gerbang dibuka, lalu
   * setiap 3 detik selama masa tunggu, dan sekali lagi setelah pembayaran.
   * Jeda 3 detik itu lebih pendek daripada waktu muatan saat jaringan
   * sedang lambat, jadi dua permintaan bisa hidup bersamaan. Karena
   * jaringan tidak menjamin urutan, respons yang **lebih lama** bisa tiba
   * belakangan dan menimpa state dengan data yang sudah basi.
   *
   * Akibatnya bukan sekadar tabel yang salah: efek di bawah membaca
   * `ringkasan` dan langsung memanggil `resetAutoLogin()` serta
   * `clearServerSessionCache()` kalau hasilnya belum entitle. Jadi satu
   * respons basi yang kebetulan mendarat belakangan bisa **memutus sesi
   * server orang yang pembayarannya baru saja berhasil**, persis di saat
   * aplikasi sedang keluar dari layar tunggu.
   */
  const muatanSeq = useRef(0);

  const muat = useCallback(async () => {
    if (!username) return;
    const seq = ++muatanSeq.current;
    const usang = () => seq !== muatanSeq.current;
    try {
      /*
       * Impor dinamis, bukan statis di atas file.
       *
       * `GerbangLangganan` ada di jalur muat awal, dan `langgananFirestore`
       * menarik `akunFirestore` yang ikut menarik modul lain. Selama impornya
       * statis, Vite menulis `modulepreload` untuk berkas-berkas itu ke
       * `index.html`, jadi setiap orang membayarnya sebelum sempat melihat apa
       * pun.
       *
       * ⚠️ Alasannya **bukan lagi** SDK Firestore — modul itu sudah tidak
       * dipakai di peramban sama sekali. `firebase/firestore` (140 kB gzip,
       * 35% bundle) hilang dari bundle karena pembacaan langganan & tagihan
       * sekarang lewat `POST /api/panel-auth`, yang memverifikasi token.
       *
       * Yang dipisah modul murni tetap diimpor statis di atas: label status,
       * format rupiah, dan perhitungan durasi itu murah, dan gerbang butuh
       * mereka untuk menggambar tampilan sebelum data datang.
       *
       * `tools/analisis-graf-muat.mts` menjaga hal ini.
       */
      const { loadLangganan, loadPengaturanBilling, loadTagihan } =
        await import('../lib/langgananFirestore');

      /*
       * Tiga request, bukan satu Firestore read.
       *
       * Semuanya paralel dan ketiganya kecil: satu dokumen langganan milik
       * pemanggil, satu dokumen pengaturan billing, dan 10 tagihan terakhir.
       * Server yang memfilter tagihan berdasarkan nama akun dari token — jadi
       * tidak ada permintaan yang bisa diarahkan ke akun lain.
       */
      const [doc, setting, daftarTagihan] = await Promise.all([
        loadLangganan(username),
        loadPengaturanBilling(),
        loadTagihan(username, 10),
      ]);
      if (usang()) return;
      setRingkasan(
        ringkasanLangganan(username, doc, paketEfektif(setting), role),
      );
      setPengaturan(setting);
      setTagihan(daftarTagihan);
    } catch (err: any) {
      if (usang()) return;
      toast.error(err?.message ?? 'Gagal memeriksa status langganan.');
    } finally {
      if (!usang()) setLoading(false);
    }
  }, [username, role, toast]);

  const muatStatusLangganan = useCallback(async () => {
    if (!username || !pengaturan) return;
    const seq = ++muatanSeq.current;
    try {
      const { loadLangganan } = await import('../lib/langgananFirestore');
      const doc = await loadLangganan(username);
      if (seq !== muatanSeq.current) return;
      setRingkasan(
        ringkasanLangganan(username, doc, paketEfektif(pengaturan), role),
      );
    } catch (err) {
      if (seq !== muatanSeq.current) return;
      console.warn('[langganan] Gagal memeriksa status pembayaran:', err);
    }
  }, [username, pengaturan, role]);

  useEffect(() => {
    setLoading(true);
    void muat();
  }, [muat]);

  /**
   * Lanjutkan masa tunggu yang tertinggal dari sebelum halaman dimuat ulang.
   *
   * Membuka WhatsApp di HP sering memicu reload, jadi tanpa ini pengguna akan
   * melihat halaman pembayaran lagi padahal uangnya sudah dikirim. Kunci milik
   * akun lain dibuang sekalian — masa tunggu bukan milik yang bisa diwariskan.
   */
  useEffect(() => {
    const info = bacaTungguVerifikasi();
    if (!info || info.username !== username) {
      hapusTungguVerifikasi();
      return;
    }
    setTunggu(info);
    setSisaDetik(Math.max(0, Math.ceil((info.berakhirAt - Date.now()) / 1000)));
  }, [username]);

  /**
   * Hitung mundur.
   *
   * Sisa waktu dihitung ulang dari `berakhirAt`, bukan dikurangi satu per
   * detik. Menghitung dari tenggat berarti angkanya tetap benar meski tab
   * kehilangan fokus — HP yang dipakai untuk mengirim pesan WhatsApp
   * membekukan `setInterval` — atau peramban menunda frame saat tidak terlihat.
   */
  useEffect(() => {
    if (!tunggu) return;
    const id = setInterval(() => {
      const sisa = Math.max(
        0,
        Math.ceil((tunggu.berakhirAt - Date.now()) / 1000),
      );
      setSisaDetik(sisa);
      if (sisa <= 0) {
        hapusTungguVerifikasi();
        setTunggu(null);
        setBayar(true);
        toast.info('Waktu verifikasi habis. Silakan ulangi pembayaran.');
      }
    }, 1000);
    return () => clearInterval(id);
  }, [tunggu, toast]);

  /**
   * Periksa status selama masa tunggu.
   *
   * `muat()` sengaja tidak menyentuh `loading`, jadi polling tidak membuat
   * layar berganti jadi spinner penuh setiap 3 detik. Yang berubah hanya
   * "Mohon Tunggu" → aplikasi.
   */
  useEffect(() => {
    if (!tunggu) return;
    const id = setInterval(() => {
      void muatStatusLangganan();
    }, JEDA_CEK_VERIFIKASI_MS);
    return () => clearInterval(id);
  }, [tunggu, muatStatusLangganan]);

  /**
   * Keluar dari masa tunggu begitu langganan benar-benar aktif.
   *
   * Selain kehabisan waktu, inikah satu-satunya jalan keluar. Pengecekan
   * tetap lewat `bolehMasuk()` yang sama seperti di tempat lain — kalau
   * screen ini punya aturan sendiri, akan ada akun yang lolos dari satu
   * jalur dan tidak dari jalur yang lain.
   */
  useEffect(() => {
    if (!tunggu || !ringkasan || loading) return;
    if (!bolehMasuk(ringkasan, role)) return;
    hapusTungguVerifikasi();
    setTunggu(null);
    toast.success('Pembayaran diterima. Selamat datang kembali.');
  }, [tunggu, ringkasan, role, loading, toast]);

  /**
   * Auto-login server ikut dibatalkan saat terkunci.
   *
   * Ini disengaja: masa aktif yang sudah habis harus terasa
   * konsekuensinya. Auto-login yang tetap berjalan berarti pengguna masih
   * bisa absen tanpa membayar, jadi gerbang ini hanya jadi hiasan.
   */
  useEffect(() => {
    if (loading || !ringkasan) return;
    if (bolehMasuk(ringkasan, role)) return;
    resetAutoLogin();
    if (username) clearServerSessionCache(username);
  }, [loading, ringkasan, role, username]);

  /*
   * Buka dialog pembayaran begitu diketahui tidak entitled.
   *
   * Auto-open ini yang bikin keadaan buntu terasa otomatis: pengguna dengan
   * tagihan `menunggu` mendarat langsung di dialog **"pilih paket"**, memilih
   * satu, lalu `mulai()` membuat tagihan baru yang pasti ditolak 409.
   *
   * Jadi: kalau sudah ada tagihan menunggu, yang dibuka adalah tagihan itu —
   * `mulaiLewatTagihan()` sudah menyetel `lanjutkan`, jadi dialog langsung ke
   * "pilih metode" untuk paket yang ada di tagihan, tanpa membuat dokumen
   * baru.
   */
  useEffect(() => {
    if (loading || !ringkasan || sudahAutoBuka.current) return;
    if (bolehMasuk(ringkasan, role)) return;
    sudahAutoBuka.current = true;
    const menunggu = tagihan.filter((item) => item.status === 'menunggu');
    if (menunggu.length > 0) {
      mulaiLewatTagihan(menunggu[0].orderId);
      return;
    }
    setBayar(true);
  }, [loading, ringkasan, role, tagihan, mulaiLewatTagihan]);

  /** Mulai masa tunggu dari tombol konfirmasi di dialog pembayaran. */
  const mulaiTunggu = useCallback(
    (info: {
      username: string;
      orderId: string;
      paket: string;
      nominal: number;
    }) => {
      const baru: InfoTungguVerifikasi = {
        ...info,
        berakhirAt: Date.now() + TUNGGU_VERIFIKASI_DETIK * 1000,
      };
      simpanTungguVerifikasi(baru);
      setBayar(false);
      setTunggu(baru);
      setSisaDetik(TUNGGU_VERIFIKASI_DETIK);
    },
    [],
  );

  const paket = useMemo(
    () => (pengaturan ? paketEfektif(pengaturan) : []),
    [pengaturan],
  );

  /**
   * Apakah gerbang masih menampilkan kerangka (bukan isi)?
   *
   * Syaratnya sama persis dengan penjaga `if (...)` di bawah — satu-satunya
   * keadaan yang boleh menyembunyikan UI. `muat()` sengaja tidak menyentuh
   * `loading`, jadi pemeriksaan ulang status (setiap 3 detik selama masa
   * tunggu, atau setelah pembayaran) tidak membuat kerangka muncul kembali.
   */
  const tampilkanKerangka =
    loading && (!ringkasan || ringkasan.username !== username || !pengaturan);

  /*
   * Lapor ke `AppShell` supaya kerangka yang sama tetap terpasang (tidak
   * dilepas lalu dipasang ulang) selama sesi diperiksa sampai gerbang selesai.
   */
  useEffect(() => {
    onLoadingChange?.(tampilkanKerangka);
  }, [tampilkanKerangka, onLoadingChange]);

  if (tampilkanKerangka) {
    return fallbackLoading ? <>{fallbackLoading}</> : null;
  }

  /*
   * ⚠️ Tanpa sumber kebenaran, gerbang **dikunci permanen** — jadi dilewati.
   *
   * Dua kondisi yang membuat `ringkasan` kosong:
   *
   * 1. `VITE_FIREBASE_*` belum terisi di peramban (`isFirebaseReady()` false).
   * 2. Permintaan ke server gagal, jadi `loadLangganan()` mengembalikan
   *    `null` — dokumen langganannya tidak terbaca.
   *
   * Kenapa gerbang dilewati, bukan diperketat: kalau gate tetap tertutup saat
   * sumber kebacanya tidak ada, **setiap** akun terbaca "belum bayar" —
   * termasuk yang sudah membayar. Dan tidak ada yang bisa membayar, karena
   * pembayaran juga butuh dokumen yang sama. Hasilnya seluruh aplikasi
   * terkunci dan tidak ada jalan keluar dari dalam aplikasi.
   *
   * ⚠️ Yang membuat "terkunci permanen" sulit noticed adalah bentuknya: aplikasi
   * terbuka, tidak ada yang gagal, dan tidak ada yang complains. Perbaikan
   * satu-satunya di luar aplikasi — `/api/health` yang melapor apakah
   * kredensial Admin terpasang di server.
   *
   * Catatan: "tidak bisa login" **bukan** gejalanya. Autentikasi panel sudah
   * pindah ke server (`POST /api/panel-auth`, yang memakai Admin SDK dan tidak
   * butuh `VITE_*` sama sekali), jadi login tetap berhasil sementara status
   * langganan tidak terbaca.
   */
  if (!isFirebaseReady() || !ringkasan) {
    return <>{children}</>;
  }

  /*
   * Masa tunggu diperiksa **sebelum** `bolehMasuk`. Kalau tidak, layar
   * "Mohon Tunggu" akan dilewati begitu polling pertama melihat langganan
   * sudah aktif — padahal tekanannya baru beberapa detik lalu, dan justru
   * layarlah yang perlu dilihat. Efek di atas sudah membersihkan `tunggu`
   * pada render berikutnya, jadi layar ini hanya tampil satu frame.
   */
  if (tunggu) {
    return <LayarTungguVerifikasi info={tunggu} sisaDetik={sisaDetik} />;
  }

  // Lolos → aplikasi normal, tanpa apa pun tambahan di layar.
  if (bolehMasuk(ringkasan, role)) {
    return <>{children}</>;
  }

  return (
    <LayarLanggananHabis
      ringkasan={ringkasan}
      namaPegawai={
        (appSession?.user?.displayName ||
          appSession?.user?.username ||
          username) as string
      }
      username={username}
      paket={paket}
      tagihan={tagihan}
      pengaturan={pengaturan}
      bayar={bayar}
      setBayar={setBayar}
      lanjutkan={lanjutkan}
      setLanjutkan={setLanjutkan}
      paketTerpilih={paketTerpilih}
      setPaketTerpilih={setPaketTerpilih}
      mulaiLewatTagihan={mulaiLewatTagihan}
      muatUlang={() => {
        setLoading(true);
        void muat();
      }}
      muatUlangLokal={async () => {
        await muat();
      }}
      onSelesai={async () => {
        setBayar(false);
        await muat();
      }}
      onTungguVerifikasi={mulaiTunggu}
      onKeluar={onKeluar}
    />
  );
}
