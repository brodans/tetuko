import { type IjinView } from '../../lib/apiCalls';
import { selCsv } from '../../lib/excelXml';
import { Badge } from '../../components/ui/Surface';

export type StatusFilter = 'all' | 'pending' | 'approved' | 'ditolak';

export const LIMIT_RIWAYAT = 200;
export const FILTER_STATUS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'Semua' },
  { value: 'pending', label: 'Menunggu' },
  { value: 'approved', label: 'Disetujui' },
  { value: 'ditolak', label: 'Ditolak' },
];

export function inRange(row: IjinView, start: string, end: string): boolean {
  const from = row.tglDari ?? '';
  const to = row.tglSampai ?? from;
  if (!from && !to) return false;
  return (from || '0000-00-00') <= end && (to || from || '0000-00-00') >= start;
}

const HEADER_IJIN = [
  'ID',
  'Nama',
  'NIP',
  'Jenis',
  'Tipe',
  'Mulai',
  'Selesai',
  'Alasan',
  'Berkas',
  'Diajukan',
  'Status',
  'Catatan',
] as const;

export function rowsToCsv(rows: IjinView[]): string {
  const values = rows.map((row) => [
    row.id,
    row.nama,
    row.nip,
    row.jenisIjinNama,
    row.tipeIjinText,
    row.tglDari ?? '',
    row.tglSampai ?? '',
    (row.alasan ?? '').replace(/[\r\n]+/g, ' '),
    namaBerkas(row.berkas),
    row.createdAt,
    row.status,
    (row.catatan ?? '').replace(/[\r\n]+/g, ' '),
  ]);
  return [
    HEADER_IJIN.map(selCsv).join(','),
    ...values.map((row) => row.map(selCsv).join(',')),
  ].join('\n');
}

export function jumlahStatus(status: StatusFilter, rows: IjinView[]): number {
  if (status === 'all') return rows.length;
  return rows.filter((row) => row.status === status).length;
}

export function PeriodeCell({ row }: { row: IjinView }) {
  const dari = row.tglDari || '-';
  const sampai = row.tglSampai || row.tglDari || '-';
  const satuHari = dari === sampai;
  return (
    <div className="min-w-0 text-[11px] leading-tight">
      <p className="tabular-nums font-semibold text-slate-700 dark:text-slate-200">
        {dari}
      </p>
      <p className="tabular-nums text-slate-400 dark:text-slate-500">
        {satuHari ? <span className="italic">satu hari</span> : `s/d ${sampai}`}
      </p>
    </div>
  );
}

export function StatusBadge({ row }: { row: IjinView }) {
  if (row.status === 'approved') {
    return (
      <Badge tone="emerald">
        {row.approvedAt ? 'Disetujui' : 'Disetujui (tanpa tanggal)'}
      </Badge>
    );
  }
  if (row.status === 'ditolak') return <Badge tone="rose">Ditolak</Badge>;
  return <Badge tone="amber">Menunggu</Badge>;
}

export function namaBerkas(value: string): string {
  const path = value.split(/[\\/]/).pop() ?? value;
  return path.length > 0 ? path : '-';
}
