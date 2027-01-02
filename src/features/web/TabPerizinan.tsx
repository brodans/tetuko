import { Download, Eye, FileText, Loader2, RefreshCw } from 'lucide-react';
import {
  CellWaktu,
  Lencana,
  Paginasi,
  Pesan,
  SkeletonBaris,
  Tabel,
} from './bagian';
import { type DataWeb } from './useWebPresensi';

/** Riwayat izin beserta berkasnya. */
export function TabPerizinan({ data }: { data: DataWeb }) {
  const {
    tab,
    setSemuaPerizinan,
    muatPerizinan,
    perizinan,
    perizinanLoading,
    memuatSemua,
    muatSemuaPerizinan,
    perizinanErr,
    status,
    semuaPerizinan,
    berkasUnik,
    barisPerizinanTampil,
    lihatBerkas,
  } = data;
  return (
    <>
      {tab === 'perizinan' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <h2 className="text-base font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <FileText className="w-5 h-5 text-blue-500" />
              Perizinan / Cuti
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSemuaPerizinan(null);
                  void muatPerizinan(perizinan?.halaman ?? 1);
                }}
                disabled={perizinanLoading || memuatSemua}
                className="flex shrink-0 items-center gap-1.5 rounded-lg !p-2 sm:!px-3 sm:!py-1.5 text-xs font-medium text-slate-500 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800 transition-colors border border-slate-200 dark:border-slate-700"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${perizinanLoading ? 'animate-spin' : ''}`}
                />
                <span className="hidden sm:inline">
                  {perizinanLoading ? 'Memuat...' : 'Muat ulang'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => void muatSemuaPerizinan()}
                disabled={memuatSemua || perizinanLoading}
                className="flex shrink-0 items-center gap-1.5 rounded-lg !p-2 sm:!px-3 sm:!py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50 disabled:opacity-40 dark:text-blue-400 dark:hover:bg-blue-950/30 transition-colors border border-blue-200 dark:border-blue-800/40"
              >
                {memuatSemua ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">
                  {memuatSemua ? 'Memuat...' : 'Semua halaman'}
                </span>
              </button>
            </div>
          </div>
          {perizinanErr && <Pesan tipe="error">{perizinanErr}</Pesan>}
          {memuatSemua && status && (
            <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              {status}
            </div>
          )}
          {semuaPerizinan && (
            <div className="flex items-center justify-between rounded-xl bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800/40 px-4 py-3 text-sm text-blue-700 dark:text-blue-300">
              <span>
                <strong>{semuaPerizinan.length}</strong> baris
                {berkasUnik > 0 && (
                  <>
                    {' '}
                    · <strong>{berkasUnik}</strong> berkas unik
                  </>
                )}
              </span>
              <button
                type="button"
                onClick={() => setSemuaPerizinan(null)}
                className="text-xs underline hover:no-underline"
              >
                Per halaman
              </button>
            </div>
          )}
          {perizinanLoading && !perizinan && (
            <Tabel
              kolom={[
                'Tipe / Jenis',
                'Tgl Izin',
                'Alasan',
                'Status',
                'Dibuat',
                '',
              ]}
            >
              {[...Array(5)].map((_, i) => (
                <SkeletonBaris key={i} cols={6} />
              ))}
            </Tabel>
          )}
          {barisPerizinanTampil.length > 0 && (
            <>
              <Tabel
                kolom={[
                  'Tipe / Jenis',
                  'Tgl Izin',
                  'Alasan',
                  'Status',
                  'Dibuat',
                  '',
                ]}
              >
                {barisPerizinanTampil.map((r, i) => (
                  <tr
                    key={`${r.id || i}-${r.createdAt}`}
                    className="text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors align-top"
                  >
                    <td className="px-3 py-2.5 text-xs min-w-[100px]">
                      <div className="font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {r.tipeIjin}
                      </div>
                      <div className="text-slate-400 dark:text-slate-500 mt-0.5 whitespace-nowrap">
                        {r.jenisIjin}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-xs min-w-[90px] max-w-[130px]">
                      {r.tglIjin ? (
                        r.tglIjin.includes('s/d') ||
                        r.tglIjin.includes(' - ') ? (
                          (() => {
                            const sep = r.tglIjin.includes('s/d') ? 's/d' : '-';
                            const [tgl1, tgl2] = r.tglIjin.split(
                              new RegExp(`\\s*${sep}\\s*`),
                            );
                            return (
                              <div>
                                <div className="whitespace-nowrap">
                                  {tgl1?.trim()}
                                </div>
                                <div className="text-slate-400 dark:text-slate-500 whitespace-nowrap">
                                  s/d {tgl2?.trim()}
                                </div>
                              </div>
                            );
                          })()
                        ) : (
                          <div className="whitespace-nowrap">{r.tglIjin}</div>
                        )
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-xs min-w-[140px] max-w-[240px]">
                      <div className="leading-relaxed">{r.alasan || '—'}</div>
                      {r.catatan && (
                        <div className="text-slate-400 dark:text-slate-500 mt-0.5 leading-relaxed">
                          Catatan: {r.catatan}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 min-w-[90px]">
                      <Lencana nilai={r.disetujui} />
                      {r.approvalAt && <CellWaktu nilai={r.approvalAt} />}
                    </td>
                    <td className="px-3 py-2.5">
                      <CellWaktu nilai={r.createdAt} />
                    </td>
                    <td className="px-3 py-2.5 w-14">
                      {r.berkas ? (
                        <button
                          type="button"
                          onClick={() => void lihatBerkas(r.berkas!)}
                          className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/30 transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <span className="text-slate-400 text-xs">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </Tabel>
              {!semuaPerizinan && perizinan && (
                <Paginasi
                  halaman={perizinan.halaman}
                  totalHalaman={perizinan.totalHalaman}
                  onPilih={muatPerizinan}
                  disabled={perizinanLoading}
                />
              )}
            </>
          )}
          {!perizinanLoading &&
            !perizinanErr &&
            barisPerizinanTampil.length === 0 && (
              <Pesan tipe="info">Tidak ada data perizinan.</Pesan>
            )}
        </div>
      )}
    </>
  );
}
