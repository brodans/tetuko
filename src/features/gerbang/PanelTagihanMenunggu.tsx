import {
  deskripsiDurasi,
  formatRupiah,
  type DokumenTagihan,
} from '../../lib/langganan';
import { useToast } from '../../components/ui/Toast';
import { useMemo, useState } from 'react';
import { batalkanTagihan } from '../../lib/langgananFirestore';
import { Clock, CreditCard, X } from 'lucide-react';
import { formatTanggalLokal } from '../../lib/tanggal';
import { Badge } from '../../components/ui/Surface';

/**
 * Kartu tagihan yang masih `menunggu`, dengan jalan keluar.
 *
 * Ini perbaikan atas keadaan buntu yang pernah ada: server menolak pembuatan
 * tagihan baru selama masih ada tagihan `menunggu`, tapi layarnya hanya
 * menampilkan jumlahnya. Tidak ada tombol untuk melanjutkan pembayaran tagihan
 * itu, dan tidak ada untuk membatalkannya — sehingga akun yang salah pilih
 * paket tidak bisa apa-apa sampai admin menghapus tagihannya manual.
 *
 * Dua aksi, dan hanya dua, sesuai aturan server:
 *
 * - **Lanjutkan pembayaran** → membuka dialog pembayaran untuk `orderId` yang
 *   sudah ada. Tidak ada dokumen baru, jadi tidak ada duplikat.
 * - **Batalkan** → `tagihan:status` dengan `batal`. Server memverifikasi dokumen
 *   itu milik pemanggil dan masih `menunggu`, lalu menghapusnya.
 *
 * Setelah batal, daftar dimuat ulang dan tagihan `menunggu` habis — tombol
 * "Lakukan Pembayaran" kembali bekerja seperti biasa.
 */
export function PanelTagihanMenunggu({
  tagihan,
  setBayarTagihan,
  muatUlang,
}: {
  tagihan: DokumenTagihan[];
  setBayarTagihan: (orderId: string) => void;
  muatUlang: () => Promise<void>;
}) {
  const toast = useToast();
  const [sibuk, setSibuk] = useState(false);

  /*
   * Kalau ternyata ada lebih dari satu (dokumen lama dari sebelum aturan
   * satu-tagihan), yang ditawarkan untuk dilanjutkan adalah yang paling lama.
   * Menampilkan semuanya sekaligus untuk dibayar adalah cara tercepat membuat
   * pengguna membayar dua kali. Sisanya tetap terlihat di halaman Langganan
   * setelah masuk, dan bisa dibatalkan satu per satu dari sana.
   */
  const urut = useMemo(
    () =>
      [...tagihan].sort((a, b) =>
        String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? '')),
      ),
    [tagihan],
  );
  const utama = urut[0];

  /*
   * ⚠️ Panel ini **tidak** pernah menulis `lanjutkan` sendiri.
   *
   * Semula ada `useEffect` yang memaksa `setLanjutkan(utama.orderId)` setiap
   * kali panel ini muncul. Itu sumber kebenaran kedua: begitu daftar tagihan
   * ter-muat ulang (pembatalan, pembayaran terverifikasi, muatan berkala),
   * efek itu menulis ulang `lanjutkan` — termasuk setelah tagihan dibatalkan,
   * saat nilainya harus kosong.
   *
   * Gejalanya persis keluhan "sudah saya hapus, kok masih muncul 'selesaikan
   * pembayaran sebelumnya'": tagihannya sudah `batal` di server, tapi dialog
   * tetap mencoba memakai `orderId` lama.
   *
   * Jadi panel ini hanya **membaca** tagihan apa adanya. Satu-satunya yang
   * menulis `lanjutkan` adalah aksi pengguna (`mulaiLewatTagihan`) dan efek
   * pembersih di `LayarLanggananHabis` saat tagihan kosong.
   */

  const batalkan = async (orderId: string) => {
    if (sibuk) return;
    setSibuk(true);
    try {
      await batalkanTagihan(orderId);
      toast.success(
        'Tagihan dibatalkan dan dihapus. Silakan buat tagihan baru.',
      );
      await muatUlang();
    } catch (galat) {
      toast.error(
        galat instanceof Error
          ? galat.message
          : 'Gagal membatalkan tagihan. Muat ulang halaman lalu coba lagi.',
      );
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="rounded-2xl bg-blue-50 dark:bg-blue-950/25 border border-blue-200 dark:border-blue-900/60 p-5">
      <div className="flex items-start gap-3.5">
        <div className="w-11 h-11 rounded-xl bg-blue-100 dark:bg-blue-900/50 flex items-center justify-center shrink-0">
          <Clock className="w-5 h-5 text-blue-600 dark:text-blue-400" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
            {utama?.dikonfirmasiAt
              ? 'Menunggu verifikasi admin'
              : 'Ada tagihan yang belum dibayar'}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
            {utama?.dikonfirmasiAt
              ? 'Pembayaran Anda sedang dicocokkan. Jangan membayar lagi.'
              : 'Bayar tagihan ini, atau batalkan untuk memilih paket lain.'}
          </p>
        </div>
      </div>

      {utama && (
        <div className="mt-4 rounded-xl bg-white dark:bg-slate-800/60 border border-blue-100 dark:border-slate-700 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {utama.usernameLabel || utama.username}
              </p>
              <p className="text-2xl font-black text-blue-600 dark:text-blue-400 tabular-nums mt-0.5">
                {formatRupiah(utama.nominal)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 break-all">
                <span className="tabular-nums">{utama.orderId}</span>
              </p>
              {utama.durasi !== undefined && utama.satuan && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {deskripsiDurasi(utama.durasi, utama.satuan)}
                  {utama.createdAt && (
                    <> · dibuat {formatTanggalLokal(utama.createdAt)}</>
                  )}
                </p>
              )}
            </div>
            <Badge tone="amber">
              {utama.dikonfirmasiAt ? 'Diverifikasi' : 'Menunggu pembayaran'}
            </Badge>
          </div>

          <div className="flex flex-col sm:flex-row gap-2 mt-4">
            <button
              type="button"
              disabled={sibuk}
              onClick={() => setBayarTagihan(utama.orderId)}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <CreditCard className="w-4 h-4" />
              Lanjutkan Pembayaran
            </button>
            <button
              type="button"
              disabled={sibuk}
              onClick={() => void batalkan(utama.orderId)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <X className="w-4 h-4" />
              Batalkan Tagihan
            </button>
          </div>
        </div>
      )}

      {urut.length > 1 && (
        <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-3 leading-relaxed">
          Ada {urut.length - 1} tagihan lama lain yang masih menunggu.
        </p>
      )}
    </div>
  );
}
