import { Loader2 } from 'lucide-react';
import { RingkasanPaket } from './RingkasanPaket';
import { METODE_HINT, METODE_ICON, METODE_LABEL } from './metode';
import { type DataBayar } from './usePembayaran';

/** Langkah 2: pilih cara bayar. */
export function LangkahMetode({ data }: { data: DataBayar }) {
  const {
    langkah,
    terpilih,
    setLangkah,
    setTerpilih,
    setOrderId,
    orderId,
    perluCekMidtrans,
    bekerja,
    cekUlangPembayaranMidtrans,
    metodeTersedia,
    mulai,
    memeriksaMidtrans,
  } = data;
  return (
    <>
      {langkah === 'pilih-metode' && terpilih && (
        <div className="space-y-3">
          <RingkasanPaket
            paket={terpilih}
            onKembali={() => setLangkah('pilih-paket')}
            onUbah={() => {
              setTerpilih(null);
              setOrderId('');
              setLangkah('pilih-paket');
            }}
          />

          {orderId && (
            <p className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums">
              Tagihan: {orderId}
            </p>
          )}

          <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
            Metode Pembayaran
          </p>
          {perluCekMidtrans ? (
            <div className="space-y-2">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Pembayaran sudah dikirim ke Midtrans. Cek statusnya untuk
                mengaktifkan langganan; tidak perlu membayar lagi.
              </p>
              <button
                type="button"
                disabled={bekerja}
                onClick={() => void cekUlangPembayaranMidtrans()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
              >
                {bekerja && <Loader2 className="h-4 w-4 animate-spin" />}
                Cek Status Pembayaran
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              {metodeTersedia.map((metode) => {
                const Icon = METODE_ICON[metode];
                return (
                  <button
                    key={metode}
                    type="button"
                    disabled={bekerja}
                    onClick={() => void mulai(terpilih, metode)}
                    className="w-full flex items-center gap-3 p-3 rounded-xl border-2 border-slate-200 dark:border-slate-700 text-left transition-colors hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-blue-950/20 disabled:opacity-50"
                  >
                    <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        {METODE_LABEL[metode]}
                      </p>
                      <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                        {METODE_HINT[metode]}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
          {metodeTersedia.length === 0 && memeriksaMidtrans && (
            <p
              className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400"
              role="status"
            >
              <Loader2 className="h-4 w-4 animate-spin" />
              Memeriksa metode pembayaran…
            </p>
          )}
        </div>
      )}
    </>
  );
}
