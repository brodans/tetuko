import { Loader2 } from 'lucide-react';
import { Alert } from '../../components/ui/Surface';
import {
  deskripsiDurasi,
  formatRupiah,
  tambahDurasi,
} from '../../lib/langganan';
import { formatTanggalLokal } from '../../lib/tanggal';
import { type DataBayar } from './usePembayaran';

/** Langkah 1: pilih paket. */
export function LangkahPaket({ data }: { data: DataBayar }) {
  const {
    langkah,
    paket,
    bekerja,
    metodeTersedia,
    memeriksaMidtrans,
    setTerpilih,
    setLangkah,
  } = data;
  return (
    <>
      {langkah === 'pilih-paket' && (
        <div className="space-y-3">
          {paket.length === 0 ? (
            <Alert tone="amber">
              Belum ada paket yang tersedia. Hubungi administrator untuk
              mengaktifkan langganan.
            </Alert>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {paket.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={
                    bekerja ||
                    (metodeTersedia.length === 0 && !memeriksaMidtrans)
                  }
                  onClick={() => {
                    setTerpilih(item);
                    setLangkah('pilih-metode');
                  }}
                  className="p-4 rounded-xl border-2 border-slate-200 dark:border-slate-700 text-left transition-colors hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-blue-950/20 disabled:opacity-50"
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
                  {item.keterangan && (
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                      {item.keterangan}
                    </p>
                  )}
                </button>
              ))}
            </div>
          )}

          {paket.length > 0 && metodeTersedia.length === 0 && (
            <Alert tone="amber">
              {memeriksaMidtrans ? (
                <span className="inline-flex items-center gap-2" role="status">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Memeriksa metode pembayaran…
                </span>
              ) : (
                <>
                  Belum ada metode pembayaran yang siap. Hubungi administrator —
                  atau minta akunmu ditandai gratis sementara.
                </>
              )}
            </Alert>
          )}
        </div>
      )}
    </>
  );
}
