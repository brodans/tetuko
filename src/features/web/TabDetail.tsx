import { Eye, Loader2, RefreshCw, UserSquare2 } from 'lucide-react';
import { urlBerkas } from '../../lib/webPresensi';
import { Lencana, Pesan, Tabel } from './bagian';
import { type DataWeb } from './useWebPresensi';

/** Data lengkap pegawai. */
export function TabDetail({ data }: { data: DataWeb }) {
  const {
    tab,
    tampilDetail,
    muatDetail,
    detailLoading,
    detailErr,
    detail,
    ijinAjaxErr,
    ijinAjaxLoading,
    ijinAjax,
    lihatBerkas,
  } = data;
  return (
    <>
      {tab === 'detail' && tampilDetail && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <UserSquare2 className="w-5 h-5 text-blue-500" />
              Detail Pegawai
            </h2>
            <button
              type="button"
              onClick={() => void muatDetail()}
              disabled={detailLoading}
              className="flex shrink-0 items-center gap-1.5 rounded-lg !p-2 sm:!px-3 sm:!py-1.5 text-xs font-medium text-slate-500 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${detailLoading ? 'animate-spin' : ''}`}
              />
              <span className="hidden sm:inline">
                {detailLoading ? 'Memuat...' : 'Muat ulang'}
              </span>
            </button>
          </div>
          {detailErr && <Pesan tipe="error">{detailErr}</Pesan>}
          {detailLoading && !detail && (
            <div className="animate-pulse space-y-2">
              {[...Array(6)].map((_, i) => (
                <div
                  key={i}
                  className="h-4 rounded bg-slate-200 dark:bg-slate-700"
                  style={{ width: `${40 + i * 8}%` }}
                />
              ))}
            </div>
          )}
          {detail && (
            <>
              <div className="flex gap-5">
                {detail.foto && (
                  <img
                    src={urlBerkas(detail.foto) || ''}
                    alt="Foto pegawai"
                    className="w-24 h-24 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display =
                        'none';
                    }}
                  />
                )}
                <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
                  {Object.entries(detail.profil || {}).map(([k, v]) => (
                    <div key={k} className="flex flex-col">
                      <span className="text-[11px] text-slate-400 dark:text-slate-500">
                        {k}
                      </span>
                      <span className="text-sm text-slate-700 dark:text-slate-300 font-medium">
                        {v}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
                  Riwayat Login / Perangkat
                </h3>
                {detail.logLogin && detail.logLogin.baris.length > 0 ? (
                  <Tabel kolom={detail.logLogin.header}>
                    {detail.logLogin.baris.map((row, i) => (
                      <tr
                        key={i}
                        className="text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                      >
                        {row.map((c, j) => (
                          <td key={j} className="px-3 py-2.5 text-xs">
                            {c}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </Tabel>
                ) : (
                  <Pesan tipe="info">Tidak ada data login/perangkat.</Pesan>
                )}
              </div>
              <div>
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
                  Daftar Ijin
                </h3>
                {ijinAjaxErr && <Pesan tipe="error">{ijinAjaxErr}</Pesan>}
                {ijinAjaxLoading && (
                  <div className="flex items-center gap-2 text-sm text-slate-500 py-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Memuat daftar ijin...
                  </div>
                )}
                {ijinAjax && ijinAjax.length > 0 ? (
                  <Tabel
                    kolom={[
                      'Tipe',
                      'Jenis',
                      'Tgl Ijin',
                      'Alasan',
                      'Status',
                      '',
                    ]}
                  >
                    {ijinAjax.map((r, i) => (
                      <tr
                        key={i}
                        className="text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors align-top"
                      >
                        <td className="px-3 py-2.5 text-xs whitespace-nowrap">
                          {r.tipeIjin}
                        </td>
                        <td className="px-3 py-2.5 text-xs">{r.jenisIjin}</td>
                        <td className="px-3 py-2.5 text-xs whitespace-nowrap">
                          {r.tglIjin}
                        </td>
                        <td className="px-3 py-2.5 text-xs max-w-[200px]">
                          {r.alasan || '—'}
                        </td>
                        <td className="px-3 py-2.5">
                          <Lencana nilai={r.disetujui} />
                        </td>
                        <td className="px-3 py-2.5">
                          {r.berkas ? (
                            <button
                              type="button"
                              onClick={() => void lihatBerkas(r.berkas!)}
                              className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/30 transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Lihat
                            </button>
                          ) : (
                            <span className="text-slate-400 text-xs">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </Tabel>
                ) : (
                  !ijinAjaxLoading &&
                  !ijinAjaxErr && (
                    <Pesan tipe="info">Tidak ada data ijin.</Pesan>
                  )
                )}
              </div>
            </>
          )}
          {!detail && !detailLoading && !detailErr && (
            <Pesan tipe="info">Memuat data detail pegawai...</Pesan>
          )}
        </div>
      )}
    </>
  );
}
