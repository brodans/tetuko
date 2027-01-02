import { useAppContext } from '../../context/AppContext';
import { useServerContext } from '../../hooks/useServerContext';
import { useToast } from '../../components/ui/Toast';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FILTER_STATUS,
  LIMIT_RIWAYAT,
  PeriodeCell,
  StatusBadge,
  inRange,
  jumlahStatus,
  namaBerkas,
  rowsToCsv,
  type StatusFilter,
} from './riwayat';
import { rpcDeleteIjin, rpcListIjin, type IjinView } from '../../lib/apiCalls';
import { unduhTeks } from '../../lib/unduh';
import {
  ActionButton,
  Alert,
  Badge,
  Card,
  CardTitle,
  DataTable,
  EmptyState,
  SkeletonTable,
  StatTile,
  type Column,
} from '../../components/ui/Surface';
import {
  formatCompactDateTime,
  getTodayWIB,
  getTodayWIBWithDaysOffset,
} from '../../lib/dateFormatter';
import {
  CalendarRange,
  Download,
  FileText,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import DatePicker from '../../components/ui/DatePicker';

export function RiwayatIzinPanel({ aktif }: { aktif: boolean }) {
  const { riwayatPerizinanState: state, setRiwayatPerizinanState: setState } =
    useAppContext();
  const { context, ready } = useServerContext();
  const toast = useToast();
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const muatanSeq = useRef(0);

  const loadData = useCallback(async () => {
    if (!ready) return;
    const seq = ++muatanSeq.current;
    const usang = () => seq !== muatanSeq.current;
    setLoading(true);
    setError(null);
    try {
      const rows = await rpcListIjin(context, {
        page: 1,
        limit: LIMIT_RIWAYAT,
      });
      if (usang()) return;
      setState((prev) => ({ ...prev, rows, hasLoadedOnce: true }));
    } catch (err: any) {
      if (usang()) return;
      setError(err?.message ?? 'Gagal memuat riwayat izin.');
    } finally {
      if (!usang()) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dependensi dipertahankan agar perilaku tidak berubah
  }, [context, ready]);

  useEffect(() => {
    if (!aktif || state.hasLoadedOnce) return;
    void loadData();
  }, [aktif, state.hasLoadedOnce, loadData]);

  const inWindow = state.rows.filter((row) =>
    inRange(row, state.dateStart, state.dateEnd),
  );
  const filtered = inWindow.filter(
    (row) => filter === 'all' || row.status === filter,
  );
  const stats = {
    total: inWindow.length,
    pending: inWindow.filter((row) => row.status === 'pending').length,
    approved: inWindow.filter((row) => row.status === 'approved').length,
    sudahDisetujui: inWindow.filter(
      (row) => row.status === 'approved' && Boolean(row.approvedAt),
    ).length,
  };

  const removeRow = async (id: string) => {
    setDeletingId(id);
    try {
      const result = await rpcDeleteIjin(context, id);
      if (result === null) {
        toast.error('Server pusat menolak penghapusan pengajuan ini.');
        return;
      }
      toast.success('Pengajuan izin dihapus.');
      await loadData();
    } catch (err: any) {
      toast.error(err?.message ?? 'Gagal menghapus pengajuan.');
    } finally {
      setDeletingId(null);
    }
  };

  const exportCsv = () => {
    if (filtered.length === 0) {
      toast.info('Tidak ada data untuk diekspor.');
      return;
    }
    unduhTeks(
      `riwayat-izin-${state.dateStart}_${state.dateEnd}.csv`,
      '\ufeff' + rowsToCsv(filtered),
      'text/csv',
    );
    toast.success(`${filtered.length} baris diekspor ke CSV.`);
  };

  const columns: Column<IjinView>[] = [
    {
      key: 'jenis',
      header: 'Jenis / Tipe',
      className: 'max-w-[220px]',
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate font-semibold text-slate-700 dark:text-slate-200">
            {row.tipeIjinText || '-'}
          </p>
          <p className="truncate text-[11px] text-slate-400 dark:text-slate-500">
            {row.jenisIjinNama || '-'}
          </p>
        </div>
      ),
    },
    {
      key: 'nama',
      header: 'Pengaju',
      className: 'max-w-[220px]',
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-slate-700 dark:text-slate-200">
            {row.nama || '-'}
          </p>
          <p className="truncate tabular-nums text-[11px] text-slate-400 dark:text-slate-500">
            {row.nip || '-'}
          </p>
        </div>
      ),
    },
    {
      key: 'periode',
      header: 'Periode',
      className: 'w-[190px]',
      render: (row) => <PeriodeCell row={row} />,
    },
    {
      key: 'alasan',
      header: 'Alasan',
      render: (row) => (
        <div className="min-w-0">
          <p className="max-w-[220px] truncate text-xs">{row.alasan || '-'}</p>
          {row.berkas && (
            <p className="max-w-[220px] truncate text-[11px] text-slate-400 dark:text-slate-500">
              Lampiran: {namaBerkas(row.berkas)}
            </p>
          )}
          {row.catatan && (
            <p className="max-w-[220px] truncate text-[11px] text-rose-500 dark:text-rose-400">
              Catatan: {row.catatan}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'diajukan',
      header: 'Diajukan',
      className: 'w-[120px]',
      render: (row) => (
        <span className="whitespace-nowrap text-xs">
          {formatCompactDateTime(row.createdAt || null)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      className: 'w-[132px]',
      render: (row) => <StatusBadge row={row} />,
    },
    {
      key: 'aksi',
      header: '',
      className: 'w-10',
      render: (row) =>
        row.status === 'pending' && true ? (
          <button
            type="button"
            onClick={() => void removeRow(String(row.id))}
            disabled={deletingId === String(row.id)}
            className="rounded-lg p-1.5 text-rose-500 transition-colors hover:bg-rose-50 disabled:opacity-40 dark:hover:bg-rose-900/30"
            aria-label="Hapus pengajuan"
            title="Hapus pengajuan"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        ) : null,
    },
  ];

  return (
    <div className="space-y-6">
      {error && <Alert tone="rose">{error}</Alert>}
      <Card className="space-y-4">
        {/*
         * Tiga kolom sama lebar, mengisi penuh dari kiri ke kanan.
         *
         * Sebelumnya kelompok tanggal dikunci `max-w-md` dan tombol Tampilkan
         * berdiri tepat setelahnya, jadi di layar lebar sisa ruang di kanan
         * menganga. Dengan `grid-cols-3`, kedua tanggal berbagi lebar
         * sama rata dan tombolnya menutup ujung kanan — tidak ada kolom
         * kosong.
         */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end">
          <DatePicker
            className="w-full"
            label="Dari Tanggal"
            value={state.dateStart}
            onChange={(value) =>
              setState((prev) => ({ ...prev, dateStart: value }))
            }
            max={getTodayWIBWithDaysOffset(365)}
          />
          <DatePicker
            className="w-full"
            label="Sampai Tanggal"
            value={state.dateEnd}
            onChange={(value) =>
              setState((prev) => ({ ...prev, dateEnd: value }))
            }
            min={state.dateStart}
            max={getTodayWIB()}
          />
          <ActionButton
            className="w-full"
            onClick={() => void loadData()}
            loading={loading}
            icon={<FileText className="h-4 w-4" />}
          >
            Tampilkan
          </ActionButton>
        </div>

        <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 dark:border-slate-700/60 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
            Status Pengajuan
          </p>
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:justify-end">
            {FILTER_STATUS.map((item) => {
              const jumlah = jumlahStatus(item.value, inWindow);
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setFilter(item.value)}
                  aria-pressed={filter === item.value}
                  className={`inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-bold transition-colors sm:w-auto sm:px-3 sm:text-[11px] ${
                    filter === item.value
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700'
                  }`}
                >
                  {item.label}
                  <span
                    className={`rounded-md px-1.5 py-px tabular-nums text-[11px] ${filter === item.value ? 'bg-white/20' : 'bg-slate-100 dark:bg-slate-700'}`}
                  >
                    {jumlah}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatTile
          label="Total"
          value={stats.total}
          tone="blue"
          icon={<CalendarRange className="h-4 w-4" />}
        />
        <StatTile label="Menunggu" value={stats.pending} tone="amber" />
        <StatTile label="Disetujui" value={stats.approved} tone="emerald" />
        <StatTile
          label="Tanggal Persetujuan"
          value={stats.sudahDisetujui}
          tone="slate"
        />
      </div>

      <Card padded={false} className="p-5 sm:p-6">
        <CardTitle
          action={
            <div className="flex items-center gap-2">
              <ActionButton
                variant="ghost"
                size="sm"
                onClick={() => void loadData()}
                loading={loading}
                icon={<RefreshCw className="h-4 w-4" />}
                aria-label="Muat ulang riwayat izin"
                title="Muat ulang"
                className="!p-2 sm:!px-3 sm:!py-1.5"
              >
                <span className="hidden sm:inline">Muat Ulang</span>
              </ActionButton>
              <ActionButton
                variant="secondary"
                size="sm"
                onClick={exportCsv}
                disabled={filtered.length === 0}
                icon={<Download className="h-4 w-4" />}
                aria-label="Ekspor CSV"
                title="Ekspor CSV"
                className="!p-2 sm:!px-3 sm:!py-1.5"
              >
                <span className="hidden sm:inline">CSV</span>
              </ActionButton>
            </div>
          }
        >
          Daftar Pengajuan
        </CardTitle>
        <div className="mb-3">
          <Badge tone="slate">{filtered.length} baris</Badge>
        </div>
        {loading ? (
          <SkeletonTable columns={columns.length} rows={6} />
        ) : filtered.length === 0 ? (
          <EmptyState
            message="Tidak ada pengajuan pada rentang ini."
            hint="Ubah rentang tanggal atau ajukan izin baru."
          />
        ) : (
          <DataTable
            columns={columns}
            rows={filtered}
            keyOf={(row, index) => String(row.id || index)}
          />
        )}
      </Card>
    </div>
  );
}
