import { Banknote, CheckCircle2, Loader2, Maximize2 } from 'lucide-react';
import { LangkahMetode } from '../features/bayar/LangkahMetode';
import { LangkahPaket } from '../features/bayar/LangkahPaket';
import { LangkahQris } from '../features/bayar/LangkahQris';
import { LangkahTransfer } from '../features/bayar/LangkahTransfer';
import { BayarProps, usePembayaran } from '../features/bayar/usePembayaran';
import { formatTanggalLokal } from '../lib/tanggal';
import { Modal } from './ui/Modal';
import { Alert } from './ui/Surface';

/**
 * Dialog pembayaran mandiri.
 *
 * ## Siapa yang membayar
 *
 * **Akunnya sendiri.** Menu Langganan milik admin hanya memantau; admin
 * sengaja tidak punya tombol "catat pembayaran" karena itu berarti mencatat
 * uang orang lain di atas namanya sendiri.
 *
 * ## Satu tombol, bukan tiga
 *
 * Untuk QRIS manual dan transfer, sebelumnya ada tiga hal yang harus
 * dilakukan terpisah: salin QR, tekan "Konfirmasi via WhatsApp", lalu tekan
 * "Saya Sudah Bayar". Itu bukan tiga langkah — itu satu keputusan yang
 * dipecah tiga, dan akibatnya pengguna sering berhenti di tengah karena tidak
 * tahu tombol mana yang sebenarnya mengaktifkan langganan.
 *
 * Sekarang **satu tombol** melakukan semuanya: membuka WhatsApp dengan pesan
 * konfirmasi (jumlah, paket, nomor tagihan) sekaligus menyatakan "saya sudah
 * bayar" ke server. Setelah itu dialog ditutup dan gerbang masuk ke layar
 * "Mohon Tunggu" selama 5 menit — lihat `LayarTungguVerifikasi`.
 *
 * ## Kenapa aktivasi-langganan ini cukup dengan satu tombol
 *
 * Untuk Midtrans tidak ada pilihan lain: status transaksi dicek ke API, dan
 * hanya `settlement` yang mengaktifkan. Untuk QRIS manual dan transfer,
 * verifikasi mutasi rekening memang tidak bisa dilakukan dari peramban —
 * jadi yang membayar sendiri yang menekan tombol, dan admin memantaunya di
 * riwayat pembayaran.
 *
 * Konsekuensinya harus jujur diketahui: tanpa Midtrans, siapa pun bisa
 * menekan tombol aktivasi tanpa benar-benar membayar. Kalau itu tidak bisa
 * diterima, Midtrans wajib dipakai — dan itu pilihan sadar, bukan
 * ketidaksengaja. Yang bisa diperkuat aplikasi hanyalah *sulit*-nya, bukan
 * *mustahil*-nya.
 *
 * ## Idempoten
 *
 * `catatPembayaran()` menolak `orderId` yang sudah pernah dicatat, jadi
 * menekan tombol berkali-kali tidak akan menambah bulan berulang.
 */
export default function BayarLanggananModal(props: BayarProps) {
  const data = usePembayaran(props);
  const {
    ringkasan,
    onClose,
    langkah,
    galat,
    masaAkhir,
    onSelesai,
    perbesar,
    qrDataUrl,
    setPerbesar,
  } = data;

  if (!ringkasan) return null;

  return (
    <>
      <Modal
        open={Boolean(ringkasan)}
        onClose={onClose}
        title={
          langkah === 'selesai'
            ? 'Pembayaran Berhasil'
            : `Perpanjang ${ringkasan.username}`
        }
        icon={
          langkah === 'selesai' ? undefined : (
            <Banknote className="w-5 h-5 text-blue-500" />
          )
        }
        size="md"
      >
        <div className="space-y-4">
          {galat && <Alert tone="rose">{galat}</Alert>}

          {/* ── Pilih paket ──────────────────────────────────────────── */}
          <LangkahPaket data={data} />

          {/* ── Pilih metode ─────────────────────────────────────────── */}
          <LangkahMetode data={data} />

          {/* ── QRIS ─────────────────────────────────────────────────── */}
          <LangkahQris data={data} />

          {/* ── Transfer bank ────────────────────────────────────────── */}
          <LangkahTransfer data={data} />

          {/* ── Menunggu Midtrans ────────────────────────────────────── */}
          {langkah === 'menunggu' && (
            <div className="flex flex-col items-center py-10 gap-3 text-center">
              <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Menunggu pembayaran di Midtrans…
              </p>
              <p className="text-xs text-slate-400 dark:text-slate-500 max-w-xs">
                Selesaikan pembayaran di jendela Midtrans. Status akan dicek
                otomatis setelah kamu menekan &quot;Kembali&quot;.
              </p>
            </div>
          )}

          {/* ── Selesai ──────────────────────────────────────────────── */}
          {langkah === 'selesai' && (
            <div className="flex flex-col items-center py-6 gap-3 text-center">
              <div className="w-14 h-14 rounded-full bg-emerald-50 dark:bg-emerald-950/30 flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8 text-emerald-500" />
              </div>
              <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                Langganan Aktif
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs">
                {ringkasan.username} aktif sampai{' '}
                <strong>{formatTanggalLokal(masaAkhir)}</strong>. Kamu sekarang
                bisa login ke server pusat dan memakai semua menu.
              </p>
              <button
                type="button"
                onClick={() => void onSelesai()}
                className="mt-2 w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors"
              >
                Lanjut ke Aplikasi
              </button>
            </div>
          )}
        </div>
      </Modal>

      {/* ── Perbesar QR ────────────────────────────────────────────── */}
      {perbesar && qrDataUrl && (
        <Modal
          open={perbesar}
          onClose={() => setPerbesar(false)}
          title="Kode QR Pembayaran"
          icon={<Maximize2 className="w-5 h-5 text-blue-500" />}
          size="sm"
        >
          <div className="flex justify-center">
            <img
              src={qrDataUrl}
              alt="Kartu QRIS pembayaran"
              className="rounded-2xl shadow-sm max-w-full"
            />
          </div>
        </Modal>
      )}
    </>
  );
}
