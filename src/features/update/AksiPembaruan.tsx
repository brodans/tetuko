/** Tombol dan kemajuan pembaruan: unduh, pasang, atau buka halaman rilis bila harus manual. */
import { Download, ExternalLink, PackageCheck, RotateCw } from 'lucide-react';
import { bukaTautan } from '../../lib/bukaTautan';
import { formatBytes } from '../../lib/updateChecker';
import { ActionButton } from '../../components/ui/Surface';
import {
  pasangPembaruan,
  unduhPembaruan,
  type KeadaanPembaruan,
} from './pembaruan';

const TEKS_PASANG = {
  apk: 'Pasang sekarang',
  appimage: 'Pasang dan mulai ulang',
  deb: 'Buka pemasang',
  none: '',
} as const;

function Kemajuan({
  terunduh,
  total,
}: Pick<KeadaanPembaruan, 'terunduh' | 'total'>) {
  const persen = total
    ? Math.min(100, Math.floor((terunduh / total) * 100))
    : 0;
  return (
    <div className="w-full">
      <div className="mb-1.5 flex justify-between text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
        <span>Mengunduh {persen}%</span>
        <span>
          {formatBytes(terunduh)} dari {formatBytes(total)}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Kemajuan unduhan"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={persen}
        className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
      >
        <div
          className="h-full rounded-full bg-blue-600 transition-[width] duration-200 dark:bg-blue-400"
          style={{ width: `${persen}%` }}
        />
      </div>
    </div>
  );
}

export default function AksiPembaruan({
  keadaan,
}: {
  keadaan: KeadaanPembaruan;
}) {
  const { tahap, info, berkas, jenis, galat, terunduh, total } = keadaan;
  if (!info?.hasUpdate) return null;

  return (
    <div className="space-y-3">
      {tahap === 'mengunduh' ? (
        <Kemajuan terunduh={terunduh} total={total} />
      ) : !berkas ? (
        <ActionButton
          icon={<ExternalLink className="h-4 w-4" />}
          onClick={() => void bukaTautan(info.htmlUrl)}
        >
          Buka halaman unduhan
        </ActionButton>
      ) : tahap === 'diam' || tahap === 'memeriksa' ? (
        <ActionButton
          icon={<Download className="h-4 w-4" />}
          loading={tahap === 'memeriksa'}
          onClick={() => void unduhPembaruan()}
        >
          Unduh dan pasang ({formatBytes(berkas.size)})
        </ActionButton>
      ) : (
        <ActionButton
          icon={
            jenis === 'appimage' ? (
              <RotateCw className="h-4 w-4" />
            ) : (
              <PackageCheck className="h-4 w-4" />
            )
          }
          loading={tahap === 'memasang'}
          onClick={() => void pasangPembaruan()}
        >
          {TEKS_PASANG[jenis]}
        </ActionButton>
      )}
      {tahap === 'izin' && (
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          Izinkan TETUKO memasang aplikasi, lalu kembali ke sini. Pemasangan
          dilanjutkan otomatis.
        </p>
      )}
      {galat && (
        <p role="alert" className="text-xs text-rose-600 dark:text-rose-300">
          {galat}
        </p>
      )}
    </div>
  );
}
