import { formatRupiah, type PaketLangganan } from '../../lib/langganan';
import { ArrowLeft } from 'lucide-react';

/** Nominal besar di atas QR / rekening. */
export function Nominal({
  besar,
  username,
}: {
  besar: number;
  username: string;
}) {
  return (
    <div className="rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 p-4 text-center text-white">
      <p className="text-[11px] font-bold text-white/70">Total Pembayaran</p>
      <p className="text-2xl font-black mt-0.5 tabular-nums tracking-tight">
        {formatRupiah(besar)}
      </p>
      <p className="text-xs text-white/75 mt-1">{username}</p>
    </div>
  );
}

/** Ringkasan paket di langkah kedua, dengan tombol kembali. */
export function RingkasanPaket({
  paket,
  onKembali,
  onUbah,
}: {
  paket: PaketLangganan;
  onKembali: () => void;
  onUbah: () => void;
}) {
  return (
    <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700">
      <button
        type="button"
        onClick={onKembali}
        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
        aria-label="Kembali ke pilihan paket"
      >
        <ArrowLeft className="w-4 h-4" />
      </button>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
          {paket.label}
        </p>
        <p className="text-base font-black text-slate-800 dark:text-slate-100 tabular-nums mt-0.5">
          {formatRupiah(paket.harga)}
        </p>
      </div>
      <button
        type="button"
        onClick={onUbah}
        className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline shrink-0"
      >
        Ubah
      </button>
    </div>
  );
}
