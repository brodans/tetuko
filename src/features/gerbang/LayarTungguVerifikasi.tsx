import {
  TUNGGU_VERIFIKASI_DETIK,
  formatHitungMundur,
  type InfoTungguVerifikasi,
} from './tungguVerifikasi';
import IkonWa from '../../components/ui/IkonWa';
import { formatRupiah } from '../../lib/langganan';
import { Clock, ShieldCheck } from 'lucide-react';
import { APP_NAME, APP_VERSION } from '../../lib/appIdentity';

/**
 * Layar "Mohon Tunggu" — kunci 5 menit setelah menekan tombol konfirmasi.
 *
 * ## Kenapa tidak ada satu pun tombol
 *
 * Ini keputusan yang disengaja, bukan kelupaan. Setelah menekan "Saya Sudah
 * Bayar — Konfirmasi", ada dua jalan keluar dari masa tunggu: pembayaran
 * tercatat, atau 5 menit habis. Tombol "Batal" di sini berarti pengguna bisa
 * membatalkan satu detik setelah menyatakan sudah membayar — dan daftar
 * tagihan jadi penuh permintaan yang dibatalkan sendiri, yang justru
 * membingungkan admin yang sedang memverifikasi mutasi rekening.
 *
 * "Ganti akun" juga dihilangkan: menekan keluar di sini tidak menghapus
 * apa pun — masa tunggu dilanjutkan dari `sessionStorage`, bukan diulang dari
 * nol.
 *
 * Yang tetap ada: kata-kata yang jujur. Layar ini tidak menjanjikan
 * "pembayaran diproses dalam 5 menit"; ia hanya mengatakan apa yang terjadi
 * sekarang, dan apa yang terjadi kalau tidak ada perubahan.
 *
 * ## Tata letak
 *
 * Satu kolom, lebar maksimum `sm`, semua teks `break-words`. Di HP 360 px,
 * nomor tagihan `TETUKO-BULANAN-1759...` tidak boleh menggeserkan isi kartu.
 */
export function LayarTungguVerifikasi({
  info,
  sisaDetik,
}: {
  info: InfoTungguVerifikasi;
  sisaDetik: number;
}) {
  const persen = Math.max(
    0,
    Math.min(100, (sisaDetik / TUNGGU_VERIFIKASI_DETIK) * 100),
  );

  return (
    <div
      className="min-h-[100dvh] bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center px-4"
      style={{
        paddingTop: 'calc(var(--poni-atas, 0px) + 2rem)',
        paddingBottom: 'calc(var(--poni-bawah, 0px) + 2rem)',
      }}
    >
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center text-center">
          <div className="relative w-16 h-16 flex items-center justify-center">
            <span className="relative w-16 h-16 rounded-full bg-[#25D366] flex items-center justify-center">
              <IkonWa className="w-8 h-8 text-white" />
            </span>
          </div>

          <h1 className="mt-5 text-lg font-extrabold text-slate-800 dark:text-slate-100">
            Mohon Tunggu…
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed px-2 text-center">
            Konfirmasi pembayaran{' '}
            <strong className="break-all">{info.orderId}</strong> sudah
            tercatat. Masa aktifmu terbuka otomatis setelah pembayaran
            dikonfirmasi.
          </p>
        </div>

        {/* Hitung mundur. Monospace + `tabular-nums` supaya lebarnya tetap:
            angka yang bergeser-geser tiap detik membuat seluruh kartu ikut
            berdenyut, dan itu terbaca sebagai "ada yang tidak beres". */}
        <div className="mt-6 rounded-2xl bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-5">
          <p className="text-[11px] font-bold text-slate-400 dark:text-slate-500 text-center">
            Sisa waktu tunggu
          </p>
          <p
            className="mt-1 text-4xl font-black text-slate-800 dark:text-slate-100 text-center tabular-nums"
            role="timer"
            aria-live="off"
          >
            {formatHitungMundur(sisaDetik)}
          </p>

          <div
            className="mt-3.5 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={TUNGGU_VERIFIKASI_DETIK}
            aria-valuenow={sisaDetik}
            aria-label="Sisa waktu tunggu verifikasi"
          >
            <div
              className="h-full rounded-full bg-[#25D366] transition-[width] duration-1000 ease-linear"
              style={{ width: `${persen}%` }}
            />
          </div>

          <dl className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-700 space-y-1.5 text-xs">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-slate-500 dark:text-slate-400 shrink-0">
                Akun
              </dt>
              <dd className="tabular-nums font-bold text-slate-700 dark:text-slate-200 break-all text-right min-w-0">
                {info.username}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-slate-500 dark:text-slate-400 shrink-0">
                Paket
              </dt>
              <dd className="font-bold text-slate-700 dark:text-slate-200 text-right min-w-0">
                {info.paket}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-slate-500 dark:text-slate-400 shrink-0">
                Nominal
              </dt>
              <dd className="tabular-nums font-bold text-slate-700 dark:text-slate-200 text-right min-w-0">
                {formatRupiah(info.nominal)}
              </dd>
            </div>
          </dl>
        </div>

        <div className="mt-4 space-y-2.5">
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed flex items-start gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            Kirim pesan di WhatsApp, lalu tunggu di halaman ini.
          </p>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 leading-relaxed">
            Bayar hanya sekali. Aplikasi terbuka sendiri setelah admin
            mencocokkan pembayaran Anda.
          </p>
        </div>

        <p className="mt-6 text-center text-[11px] text-slate-400 dark:text-slate-500">
          <Clock className="w-3 h-3 inline mr-1 -mt-0.5" />
          {APP_NAME} · v{APP_VERSION}
        </p>
      </div>
    </div>
  );
}
