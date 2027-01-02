import { Map, Monitor, RefreshCw } from 'lucide-react';
import {
  CellWaktu,
  Lencana,
  Paginasi,
  Pesan,
  SkeletonBaris,
  Tabel,
} from './bagian';
import { type DataWeb } from './useWebPresensi';

/** Riwayat kehadiran dari situs presensi. */
export function TabKehadiran({ data }: { data: DataWeb }) {
  const {
    tab,
    muatKehadiran,
    kehadiran,
    kehadiranLoading,
    kehadiranErr,
    bukaPeta,
  } = data;
  return (
    <>
      {tab === 'kehadiran' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <Monitor className="w-5 h-5 text-blue-500" />
              Riwayat Kehadiran
            </h2>
            <button
              type="button"
              onClick={() => void muatKehadiran(kehadiran?.halaman ?? 1)}
              disabled={kehadiranLoading}
              className="flex shrink-0 items-center gap-1.5 rounded-lg !p-2 sm:!px-3 sm:!py-1.5 text-xs font-medium text-slate-500 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${kehadiranLoading ? 'animate-spin' : ''}`}
              />
              <span className="hidden sm:inline">
                {kehadiranLoading ? 'Memuat...' : 'Muat ulang'}
              </span>
            </button>
          </div>
          {kehadiranErr && <Pesan tipe="error">{kehadiranErr}</Pesan>}
          {kehadiranLoading && !kehadiran && (
            <Tabel
              kolom={[
                'Waktu',
                'Jenis',
                'IMEI',
                'Jarak',
                'Lokasi',
                'Status',
                '',
              ]}
            >
              {[...Array(5)].map((_, i) => (
                <SkeletonBaris key={i} cols={7} />
              ))}
            </Tabel>
          )}
          {kehadiran && kehadiran.baris.length > 0 && (
            <>
              <Tabel
                kolom={[
                  'Waktu',
                  'Jenis',
                  'IMEI',
                  'Jarak',
                  'Lokasi Presensi',
                  'Status',
                  '',
                ]}
              >
                {kehadiran.baris.map((r, i) => (
                  <tr
                    key={`${r.id || i}-${r.created_at}`}
                    className="text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors align-top"
                  >
                    <td className="px-3 py-2.5 w-28">
                      <CellWaktu nilai={r.created_at} />
                    </td>
                    <td className="px-3 py-2.5 w-24">
                      <div className="text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {r.checktype}
                      </div>
                      {r.wfh && (
                        <span className="inline-flex mt-0.5 rounded-full bg-blue-100 dark:bg-blue-900/30 px-1.5 py-0.5 text-[11px] font-medium text-blue-600 dark:text-blue-400 whitespace-nowrap">
                          {r.wfh}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 max-w-[140px]">
                      <code className="text-[11px] text-slate-500 dark:text-slate-400 break-all leading-relaxed">
                        {r.imei || '—'}
                      </code>
                    </td>
                    <td className="px-3 py-2.5 text-xs whitespace-nowrap">
                      {r.jarak || '—'}
                    </td>
                    <td className="px-3 py-2.5 text-xs min-w-[180px] max-w-[260px]">
                      {r.alamatPresensi ? (
                        <div className="text-slate-600 dark:text-slate-300 leading-relaxed">
                          {r.alamatPresensi}
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                      {r.unitKerja && (
                        <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 leading-relaxed">
                          {r.unitKerja}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 w-28">
                      <Lencana nilai={r.disetujui} />
                      {r.waktuApproval && <CellWaktu nilai={r.waktuApproval} />}
                    </td>
                    <td className="px-3 py-2.5 w-14">
                      <button
                        type="button"
                        onClick={() => void bukaPeta(r)}
                        disabled={r.lat == null}
                        className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50 disabled:opacity-30 disabled:cursor-not-allowed dark:text-blue-400 dark:hover:bg-blue-950/30 transition-colors"
                      >
                        <Map className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </Tabel>
              <Paginasi
                halaman={kehadiran.halaman}
                totalHalaman={kehadiran.totalHalaman}
                onPilih={muatKehadiran}
                disabled={kehadiranLoading}
              />
            </>
          )}
          {!kehadiranLoading &&
            !kehadiranErr &&
            kehadiran &&
            kehadiran.baris.length === 0 && (
              <Pesan tipe="info">Tidak ada baris kehadiran.</Pesan>
            )}
        </div>
      )}
    </>
  );
}
