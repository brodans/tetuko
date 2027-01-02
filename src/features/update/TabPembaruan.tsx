/** Tab Pembaruan di Manajemen: versi sekarang, catatan rilis, dan pemasangan. */
import { useEffect } from 'react';
import { CircleCheck, RefreshCw } from 'lucide-react';
import { ActionButton, Alert } from '../../components/ui/Surface';
import { APP_LOGO, APP_VERSION } from '../../lib/appIdentity';
import { bukaTautan } from '../../lib/bukaTautan';
import AksiPembaruan from './AksiPembaruan';
import { periksaPembaruan, usePembaruan } from './pembaruan';

const jam = (waktu: number) =>
  new Date(waktu).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });

const tanggal = (iso: string) =>
  new Date(iso).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

export default function TabPembaruan() {
  const keadaan = usePembaruan();
  const { info, tahap, galat, diperiksa } = keadaan;
  useEffect(() => void periksaPembaruan(), []);

  const catatan = info?.body.trim();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 p-4 dark:border-slate-700 sm:p-5">
        <img src={APP_LOGO} alt="" className="h-14 w-14 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-base font-bold text-slate-900 dark:text-slate-100">
            TETUKO {APP_VERSION}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {diperiksa
              ? `Terakhir diperiksa pukul ${jam(diperiksa)}`
              : 'Belum diperiksa'}
          </p>
        </div>
        <ActionButton
          variant="secondary"
          icon={<RefreshCw className="h-4 w-4" />}
          loading={tahap === 'memeriksa'}
          disabled={tahap === 'mengunduh' || tahap === 'memasang'}
          onClick={() => void periksaPembaruan()}
        >
          Periksa
        </ActionButton>
      </div>

      {info && !info.hasUpdate && (
        <div className="flex items-center gap-3 rounded-2xl bg-emerald-50 px-4 py-3.5 text-sm font-semibold text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
          <CircleCheck className="h-5 w-5 shrink-0" /> Anda memakai versi
          terbaru.
        </div>
      )}
      {galat && !info?.hasUpdate && <Alert tone="rose">{galat}</Alert>}

      {info?.hasUpdate && (
        <div className="space-y-4 rounded-2xl border border-blue-200 bg-blue-50/60 p-4 dark:border-blue-500/30 dark:bg-blue-500/10 sm:p-5">
          <div>
            <p className="text-base font-bold text-slate-900 dark:text-slate-100">
              Versi {info.latestVersion} tersedia
            </p>
            {info.publishedAt && (
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Dirilis {tanggal(info.publishedAt)}
              </p>
            )}
          </div>
          <AksiPembaruan keadaan={keadaan} />
          {catatan && (
            <div>
              <p className="mb-1 text-xs font-semibold text-slate-600 dark:text-slate-300">
                Catatan rilis
              </p>
              <p className="max-h-48 overflow-y-auto whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {catatan}
              </p>
            </div>
          )}
        </div>
      )}
      {info && (
        <button
          type="button"
          onClick={() => void bukaTautan(info.htmlUrl)}
          className="text-xs font-semibold text-blue-600 hover:underline dark:text-blue-300"
        >
          Lihat semua rilis di GitHub
        </button>
      )}
    </div>
  );
}
