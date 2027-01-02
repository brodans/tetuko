import { Check, Copy, Cpu } from 'lucide-react';
import { Pesan } from './bagian';
import { type DataWeb } from './useWebPresensi';

/** IMEI yang terdaftar di situs presensi. */
export function TabImei({ data }: { data: DataWeb }) {
  const { tab, hasilImei, salin, copied } = data;
  return (
    <>
      {tab === 'imei' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
          <h2 className="text-base font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
            <Cpu className="w-5 h-5 text-blue-500" />
            IMEI Device
          </h2>
          {hasilImei?.imei ? (
            <div className="flex items-center gap-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-5 py-4">
              <code className="flex-1 tabular-nums text-base font-semibold text-blue-600 dark:text-blue-400 tracking-wider break-all">
                {hasilImei.imei}
              </code>
              <button
                type="button"
                onClick={() => void salin(hasilImei.imei!)}
                aria-label="Salin IMEI"
                title="Salin IMEI"
                className={`shrink-0 flex items-center gap-1.5 rounded-lg !p-2 sm:!px-3 sm:!py-2 text-sm font-medium transition-all ${copied === hasilImei.imei ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' : 'bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-600'}`}
              >
                {copied === hasilImei.imei ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span className="hidden sm:inline">Tersalin!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span className="hidden sm:inline">Salin</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <Pesan tipe="info">Tidak ada IMEI pada halaman kehadiran.</Pesan>
          )}
        </div>
      )}
    </>
  );
}
