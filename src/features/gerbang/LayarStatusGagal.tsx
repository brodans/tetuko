import { CloudOff, LogOut, RefreshCw } from 'lucide-react';

/** Status langganan tidak bisa dipastikan, jadi aplikasi belum dibuka. */
export function LayarStatusGagal({
  memeriksa,
  onCobaLagi,
  onKeluar,
}: {
  memeriksa: boolean;
  onCobaLagi: () => void;
  onKeluar: () => void;
}) {
  return (
    <div
      className="min-h-[100dvh] bg-slate-50 dark:bg-slate-950 flex items-center justify-center px-5"
      style={{
        paddingTop: 'calc(var(--poni-atas, 0px) + 1.5rem)',
        paddingBottom: 'calc(var(--poni-bawah, 0px) + 1.5rem)',
      }}
    >
      <div className="w-full max-w-sm text-center" role="alert">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
          <CloudOff className="h-7 w-7" />
        </span>
        <h1 className="mt-5 text-lg font-extrabold text-slate-800 dark:text-slate-100">
          Langganan belum bisa diperiksa
        </h1>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
          Periksa koneksi internet, lalu coba lagi.
        </p>
        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onCobaLagi}
            disabled={memeriksa}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-600 text-sm font-bold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${memeriksa ? 'animate-spin' : ''}`}
            />
            {memeriksa ? 'Memeriksa…' : 'Coba Lagi'}
          </button>
          <button
            type="button"
            onClick={onKeluar}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-200 text-sm font-bold text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <LogOut className="h-4 w-4" />
            Keluar
          </button>
        </div>
      </div>
    </div>
  );
}
