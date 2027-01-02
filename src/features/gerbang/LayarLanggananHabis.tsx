import {
  STATUS_LABEL,
  STATUS_TONE,
  deskripsiDurasi,
  formatRupiah,
  tambahDurasi,
  type DokumenTagihan,
  type PaketLangganan,
  type PengaturanBilling,
  type RingkasanLangganan,
} from '../../lib/langganan';
import { useCallback, useEffect } from 'react';
import {
  APP_FULL_NAME,
  APP_LOGO,
  APP_NAME,
  APP_VERSION,
} from '../../lib/appIdentity';
import {
  AlertTriangle,
  Clock,
  CreditCard,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import { Badge } from '../../components/ui/Surface';
import { formatTanggalLokal } from '../../lib/tanggal';
import { PanelTagihanMenunggu } from './PanelTagihanMenunggu';
import BayarLanggananModal from '../../components/BayarLanggananModal';

/**
 * Layar "langganan habis" — presentasi murni.
 *
 * Dipisah dari `GerbangLangganan` supaya bisa di-render sendiri di skrip
 * uji: komponen gerbang melakukan pemuatan data asynchron, yang tidak jalan
 * di `renderToStaticMarkup`. Dengan memisahkan presentasi dari keputusan,
 * isi layarnya bisa diperiksa langsung dari HTML yang benar-benar dihasilkan
 * React — bukan dari pembacaan source.
 */
export function LayarLanggananHabis({
  ringkasan,
  namaPegawai,
  username,
  paket,
  tagihan,
  pengaturan,
  bayar,
  setBayar,
  lanjutkan,
  setLanjutkan,
  paketTerpilih,
  setPaketTerpilih,
  mulaiLewatTagihan,
  muatUlang,
  muatUlangLokal,
  onSelesai,
  onTungguVerifikasi,
  onKeluar,
}: {
  ringkasan: RingkasanLangganan;
  namaPegawai?: string;
  username: string;
  paket: PaketLangganan[];
  tagihan: DokumenTagihan[];
  pengaturan: PengaturanBilling | null;
  bayar: boolean;
  setBayar: (nilai: boolean) => void;
  /**
   * `orderId` tagihan `menunggu` yang sedang diselesaikan.
   *
   * Diambil dari parent (`GerbangLangganan`), bukan state lokal, karena
   * auto-open juga perlu menyetelnya — dan auto-open terjadi sebelum layar ini
   * dirender.
   */
  lanjutkan: string | null;
  setLanjutkan: (orderId: string | null) => void;
  paketTerpilih: string | null;
  setPaketTerpilih: (paketId: string | null) => void;
  mulaiLewatTagihan: (orderId: string) => void;
  muatUlang: () => void;
  /** Sama seperti `muatUlang`, tapi bisa di-`await` — dipakai setelah pembatalan. */
  muatUlangLokal: () => Promise<void>;
  onSelesai: () => Promise<void>;
  onTungguVerifikasi: (info: {
    username: string;
    orderId: string;
    paket: string;
    nominal: number;
  }) => void;
  onKeluar: () => void;
}) {
  const menunggu = tagihan.filter((item) => item.status === 'menunggu');

  /*
   * Buka dialog pembayaran.
   *
   * Tiga pemanggil, tiga titik masuk yang berbeda — dan bedanya harus terlihat
   * oleh pengguna, bukan disembunyikan di balik satu tombol:
   *
   * - `paketId` diisi (kartu paket diklik): paketnya sudah dipilih, jadi
   *   dialog langsung ke "pilih metode".
   * - Tagihan `menunggu` ada: yang dibayar adalah tagihan itu. Paket kartu
   *   diabaikan — bukan karena tidak dippedulikan, tapi karena server pasti
   *   menolak pembuatan tagihan kedua, jadi mengabaikannya hanya memindahkan
   *   kegagalan ke langkah terakhir.
   * - Tidak ada keduanya: dialog mulai dari "pilih paket". Hanya ini yang
   *   benar untuk tombol atas, karena di titik itu memang belum ada pilihan.
   */
  const bukaPaket = useCallback(
    (paketId: string) => {
      setPaketTerpilih(menunggu.length > 0 ? null : paketId);
      setLanjutkan(menunggu.length > 0 ? menunggu[0].orderId : null);
      setBayar(true);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dependensi dipertahankan agar perilaku tidak berubah
    [menunggu],
  );

  /*
   * Buang mode "lanjutkan" begitu tidak ada lagi tagihan menunggu.
   *
   * Ini yang membuat "setelah dibatalkan, pembayaran berikutnya benar-benar
   * baru" bisa dijamin. Tanpa efek ini, `lanjutkan` masih berisi `orderId`
   * lama: dialog berikutnya akan mencoba membayar tagihan yang sudah `batal`
   * dan menampilkan "Tagihan ini sudah tidak menunggu pembayaran" — persis
   * keluhan "saya sudah hapus, kok masih muncul selesai pembayaran yang
   * sebelumnya".
   *
   * Dipicu oleh perubahan apa pun pada `tagihan`, bukan hanya oleh pembatalan
   * yang dilakukan di layar ini. Jadi tagihan yang dibatalkan admin, atau yang
   * jadi lunas karena pembayaran terverifikasi, juga ikut dibersihkan.
   */
  useEffect(() => {
    if (menunggu.length === 0) {
      setLanjutkan(null);
      setPaketTerpilih(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dependensi dipertahankan agar perilaku tidak berubah
  }, [menunggu]);

  const muatUlangTagihan = useCallback(async () => {
    await muatUlangLokal();
  }, [muatUlangLokal]);

  return (
    <div className="flex h-dvh min-h-0 flex-col overflow-hidden bg-slate-50 dark:bg-slate-950">
      {/* ─── Kepala ─────────────────────────────────────────────────── */}
      <header
        className="shrink-0 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60"
        style={{ paddingTop: 'var(--poni-atas, 0px)' }}
      >
        <div className="max-w-3xl mx-auto px-4 py-3.5 flex items-center gap-3">
          <img
            src={APP_LOGO}
            alt={`Logo ${APP_NAME}`}
            className="w-9 h-9 rounded-xl object-contain shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
              {APP_NAME}
            </p>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
              {APP_FULL_NAME}
            </p>
          </div>
          <button
            type="button"
            onClick={onKeluar}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            Ganti akun
          </button>
        </div>
      </header>

      {/* ─── Isi ─────────────────────────────────────────────────────── */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="max-w-3xl mx-auto px-4 py-6 sm:py-8 space-y-4">
          <div className="rounded-2xl bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-5">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-950/40 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-amber-500" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-base font-extrabold text-slate-800 dark:text-slate-100">
                    Langganan Habis
                  </h1>
                  <Badge tone={STATUS_TONE[ringkasan.status]}>
                    {STATUS_LABEL[ringkasan.status]}
                  </Badge>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                  Akun <strong>{username}</strong>
                  {namaPegawai ? ` (${namaPegawai})` : ''} tidak bisa masuk ke
                  server pusat maupun membuka menu apa pun sampai langganan
                  diperpanjang.
                </p>
                {ringkasan.masaAkhir && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                    Masa aktif terakhir:{' '}
                    <span className="tabular-nums">
                      {formatTanggalLokal(ringkasan.masaAkhir)}
                    </span>
                    {ringkasan.sisaHari < 0 && (
                      <span className="text-rose-500">
                        {' '}
                        (sudah lewat {-ringkasan.sisaHari} hari)
                      </span>
                    )}
                  </p>
                )}
              </div>
            </div>

            {/* ── Aksi utama ──────────────────────────────────────────── */}
            {/*
             * Satu tombol untuk dua keadaan, dan perilakunya yang berbeda —
             * itu sebabnya judulnya berubah, bukan tombolnya.
             *
             * - **Ada tagihan `menunggu`** →"Lanjut Bayar Tagihan".
             *   Membuka dialog untuk tagihan itu, langsung ke "pilih metode"
             *   dengan paket dari dokumen tagihan. **Tidak** membuat tagihan
             *   baru: server pasti menolak yang kedua, jadi tombol yang selalu
             *   berakhir dengan "Gagal menyiapkan pembayaran." lebih buruk
             *   daripada tombol yang tidak ada.
             * - **Tidak ada tagihan** → "Lakukan Pembayaran". Membuka dialog di
             *   "pilih paket" — di titik ini memang belum ada paket yang
             *   dipilih, jadi itu satu-satunya langkah yang benar.
             *
             * Kartu paket di bawah juga membuka dialog, tapi ke "pilih metode"
             * untuk paket itu — paket sudah dipilih di situ, jadi tidak boleh
             * meminta memilih ulang.
             */}
            <button
              type="button"
              onClick={() => {
                if (menunggu.length > 0) {
                  // Tagihan yang ada yang dibayar. Paket kartu sengaja
                  // diabaikan: membuat tagihan kedua pasti ditolak server.
                  mulaiLewatTagihan(menunggu[0].orderId);
                  return;
                }
                // Mulai dari nol. Buang mode lanjutkan dan paket yang pernah
                // diklik, kalau tidak tombol ini diam-diam membayar tagihan
                // lama alih-alih membuka pemilihan paket.
                setLanjutkan(null);
                setPaketTerpilih(null);
                setBayar(true);
              }}
              disabled={paket.length === 0}
              className="mt-4 w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-blue-600 text-white text-sm font-bold hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <CreditCard className="w-4 h-4" />
              {menunggu.length > 0
                ? 'Lanjut Bayar Tagihan'
                : 'Lakukan Pembayaran'}
            </button>
            {paket.length === 0 && (
              <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-2">
                Belum ada paket yang tersedia. Hubungi administrator.
              </p>
            )}
          </div>

          {/*
           * Tagihan yang masih `menunggu` — dengan jalan keluar.
           *
           * Semula ini hanya `Alert` biru yang menyebutkan jumlahnya, lalu
           * tombol "Lakukan Pembayaran" tetap membuat tagihan baru. Server
           * menolak dengan "Masih ada 5 tagihan yang belum diselesaikan", dan
           * karena tidak ada tombol lanjut/batal di layar itu, akun terkunci:
           * tidak bisa membayar, tidak bisa membuat tagihan baru, tidak ada
           * jalan keluar. Satu-satunya jalan keluar lama: admin yang menghapus
           * tagihannya manual.
           *
           * Sekarang tagihan yang ada ditampilkan utuh — paket, nominal, nomor —
           * dengan dua aksi: lanjutkan pembayarannya, atau batalkan kalau mau
           * memilih paket lain. Setelah dibatalkan, tombol pembayaran kembali
           * membuat tagihan baru.
           *
           * Aturan server: satu akun hanya boleh punya satu tagihan `menunggu`.
           * Jadi daftar ini maksimal satu baris dalam keadaan normal. Kalau
           * ternyata lebih dari satu (dokumen lama dari sebelum aturan ini),
           * semuanya tetap ditampilkan dan **yang paling lama** yang
           * ditawarkan untuk dilanjutkan — menumpuk tagihan di layar justru
           * membuat pengguna bingung harus bayar yang mana.
           */}
          {menunggu.length > 0 && (
            <PanelTagihanMenunggu
              tagihan={menunggu}
              setBayarTagihan={mulaiLewatTagihan}
              muatUlang={muatUlangTagihan}
            />
          )}

          {/* Paket — sekaligus daftar ringkas, supaya pengguna tahu berapa
              yang harus dibayar sebelum masuk ke dialog. */}
          {paket.length > 0 && (
            <div className="rounded-2xl bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-5">
              <h2 className="text-sm font-bold text-slate-700 dark:text-slate-200">
                Pilihan Paket
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-3.5">
                {paket.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => bukaPaket(item.id)}
                    className="p-4 rounded-xl border-2 border-slate-200 dark:border-slate-700 text-left transition-colors hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-blue-950/20"
                  >
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      {item.label}
                    </p>
                    <p className="text-xl font-black text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
                      {formatRupiah(item.harga)}
                    </p>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                      {deskripsiDurasi(item.durasi, item.satuan)} sejak tanggal
                      bayar
                    </p>
                    {/* Tanggal berakhir yang konkret, sama seperti di dialog
                        pembayaran. "1 bulan" tanpa tanggal masih bisa dibaca
                        dua cara; "berakhir 29 Okt 2026" tidak. */}
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-medium">
                      berakhir{' '}
                      {formatTanggalLokal(
                        tambahDurasi(
                          new Date(),
                          item.durasi,
                          item.satuan,
                        ).toISOString(),
                      )}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 px-1">
            <button
              type="button"
              onClick={muatUlang}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Sudah bayar? Periksa lagi
            </button>
            <button
              type="button"
              onClick={onKeluar}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
            <span className="text-[11px] text-slate-400 dark:text-slate-500">
              <Clock className="w-3 h-3 inline mr-1 -mt-0.5" />v{APP_VERSION} ·{' '}
              {APP_FULL_NAME}
            </span>
          </div>
        </div>
      </div>

      {/* ─── Dialog pembayaran ───────────────────────────────────────── */}
      {pengaturan && (
        <BayarLanggananModal
          // Dialog dibuka hanya setelah ada aksi pengguna (klik tombol atau
          // paket). Tanpa `bayar ?` di sini, `ringkasan` selalu non-null dan
          // modal akan terbuka begitu halaman dirender.
          ringkasan={bayar ? ringkasan : null}
          pengaturan={pengaturan}
          paket={paket}
          lanjutkanOrderId={lanjutkan}
          paketTerpilihAwal={paketTerpilih}
          tagihan={tagihan}
          onClose={() => {
            setBayar(false);
            /*
             * Muat ulang tagihan saat dialog ditutup.
             *
             * Tanpa ini, tagihan yang **baru saja dibuat** (pengguna menekan
             * "Saya Sudah Bayar" lalu menutup dialog) tidak terlihat sampai
             * muatan manual — padahal di server dokumennya sudah ada dan
             * berstatus `menunggu`. Akibatnya panel "tagihan belum dibayar"
             * tidak muncul, dan pengguna menekan "Lakukan Pembayaran" lagi
             * laluLOAT kena 409.
             *
             * Muatannya paralel dan kecil (satu dokumen langganan, satu
             * pengaturan, 10 tagihan), jadi tidak terasa berat.
             */
            void muatUlangTagihan();
            // Menutup dialog bukan berarti membatalkan tagihan. Kalau masih ada
            // tagihan `menunggu`, mode lanjutkan harus tetap aktif supaya
            // menekan "Lanjutkan Pembayaran" lagi tidak membuat dokumen baru.
            if (
              tagihan.filter((item) => item.status === 'menunggu').length === 0
            ) {
              setLanjutkan(null);
            }
          }}
          onSelesai={onSelesai}
          onTungguVerifikasi={onTungguVerifikasi}
        />
      )}
    </div>
  );
}
