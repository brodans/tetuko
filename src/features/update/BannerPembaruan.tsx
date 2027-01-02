/** Banner di halaman awal saat ada versi baru. Semua pengguna bisa memperbarui, bukan hanya admin. */
import { useEffect } from 'react';
import { Sparkles, X } from 'lucide-react';
import AksiPembaruan from './AksiPembaruan';
import { periksaPembaruan, tundaPembaruan, usePembaruan } from './pembaruan';

export default function BannerPembaruan() {
  const keadaan = usePembaruan();
  useEffect(() => {
    if (!keadaan.diperiksa) void periksaPembaruan(true);
    // Cukup sekali saat halaman awal dibuka.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!keadaan.info?.hasUpdate || keadaan.ditunda) return null;
  return (
    <section
      aria-label="Pembaruan aplikasi"
      className="mb-5 rounded-2xl border border-blue-200 bg-blue-50 p-4 dark:border-blue-500/30 dark:bg-blue-500/10"
    >
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-600 text-white">
          <Sparkles className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
            TETUKO {keadaan.info.latestVersion} tersedia
          </p>
          <p className="mb-3 mt-0.5 text-xs text-slate-600 dark:text-slate-300">
            Anda memakai versi {keadaan.info.currentVersion}.
          </p>
          <AksiPembaruan keadaan={keadaan} />
        </div>
        {keadaan.tahap === 'diam' && (
          <button
            type="button"
            onClick={tundaPembaruan}
            aria-label="Ingatkan di versi berikutnya"
            title="Ingatkan di versi berikutnya"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-500/10 dark:text-slate-300"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </section>
  );
}
