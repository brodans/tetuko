import { ClipboardCopy } from 'lucide-react';
import { infoBank } from '../../lib/langganan';
import { Nominal } from './RingkasanPaket';
import { TombolKonfirmasiWa } from './TombolKonfirmasiWa';
import { type DataBayar } from './usePembayaran';

/** Langkah 3: transfer bank. */
export function LangkahTransfer({ data }: { data: DataBayar }) {
  const {
    langkah,
    terpilih,
    rekening,
    ringkasan,
    toast,
    orderId,
    urlWa,
    bekerja,
    konfirmasiManual,
  } = data;
  return (
    <>
      {langkah === 'transfer' && terpilih && rekening && (
        <div className="space-y-3.5">
          <Nominal
            besar={terpilih.harga}
            username={ringkasan?.username ?? ''}
          />

          {/*
                Ikon bank memakai warna resmi bank, dengan logo putih di
                atasnya — itu yang membuat daftar lima bank ini terbaca
                sekilas, tanpa pengguna harus membaca teksnya.
              */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40 p-4 text-center">
            {infoBank(rekening.kodeBank) && (
              <div className="flex flex-col items-center gap-2 mb-3">
                <span
                  className="w-14 h-14 rounded-2xl flex items-center justify-center overflow-hidden shadow-sm"
                  style={{
                    backgroundColor: infoBank(rekening.kodeBank)!.warna,
                  }}
                >
                  <img
                    src={infoBank(rekening.kodeBank)!.ikon}
                    alt={infoBank(rekening.kodeBank)!.nama}
                    className="w-full h-full object-contain p-1.5 bg-white"
                  />
                </span>
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  {infoBank(rekening.kodeBank)!.nama}
                </p>
              </div>
            )}
            <p className="text-2xl font-black tabular-nums text-slate-800 dark:text-slate-100 mt-1.5 tracking-tight">
              {rekening.nomorRekening}
            </p>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
              a.n. {rekening.atasNama}
            </p>
            {rekening.catatan && (
              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1.5">
                {rekening.catatan}
              </p>
            )}
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(rekening.nomorRekening);
                  toast.success('Nomor rekening tersalin.');
                } catch {
                  toast.error('Tidak bisa menyalin. Catat manual nomornya.');
                }
              }}
              className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
            >
              <ClipboardCopy className="w-3.5 h-3.5" />
              Salin rekening
            </button>
          </div>

          <p className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums text-center break-all">
            Tagihan: {orderId}
          </p>

          <TombolKonfirmasiWa
            url={urlWa}
            bekerja={bekerja}
            onKonfirmasi={() => void konfirmasiManual('transfer')}
          />
        </div>
      )}
    </>
  );
}
