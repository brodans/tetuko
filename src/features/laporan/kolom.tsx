import { Badge, type Column } from '../../components/ui/Surface';
import { type HistoryAbsenModel } from '../../lib/apiCalls';
import {
  jamTampil,
  labelCheckType,
  tanggalKeIso,
  type AbsensiHarianView,
} from '../../lib/viewModels';
import { isDatang, isPulang } from './waktu';

// ═══════════════════════════════════════════════════════════════════════
//  Kolom tabel
// ═══════════════════════════════════════════════════════════════════════

/** Baris mentah `history_absen` — ditampilkan apa adanya seperti aplikasi asli. */
export const riwayatColumns: Column<HistoryAbsenModel>[] = [
  {
    key: 'nama',
    header: 'Pegawai',
    /*
     * ⚠️ `max-w-[220px]` itu **wajib**, bukan hiasan.
     *
     * `truncate` sendirian tidak membatasi apa pun: di dalam tabel
     * `table-layout: auto`, lebar min-content sebuah sel tetap sebesar
     * teks penuhnya, karena nowrap tidak pernah membungkus. Diukur di DOM,
     * nama seperti "Agus Prasetyo / UPT Informatika Dinas Komunikasi dan
     * Informatika" membuat kolom Pegawai melebar **277 px**, dan tabel
     * 686 px — sedangkan wadah di 1024 px hanya **644 px** (sidebar
     * melebar ke `w-64` tepat di titik itu, jadi wadah justru menyempit
     * dibanding 768 px). Akibatnya kolom paling kanan keluar layar persis
     * di lebar yang biasanya dianggap aman.
     *
     * Yang menurunkan min-content hanyalah `max-width` pada sel/isi —
     * `max-w-0 w-full` atau `min-w-0` saja tidak, keduanya tetap mengukur
     * teks penuh. Dengan plafon 220 px tabel jadi 629 px, di bawah kuota
     * 644 px, dan truncate akhirnya berfungsi seperti seharusnya.
     */
    className: 'max-w-[220px]',
    render: (row) => (
      <div className="min-w-0">
        <p className="font-semibold text-slate-700 dark:text-slate-200 truncate">
          {row.nama || '-'}
        </p>
        <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
          {row.departemen || '-'}
        </p>
      </div>
    ),
  },
  {
    key: 'tanggal',
    header: 'Tanggal',
    /*
     * Lebar eksplisit, bukan "biarkan meyakinkan diri sendiri".
     *
     * Tanpa `w-*`, `DataTable` memakai auto-layout dan kolom ini bersaing
     * dengan kolom yang isinya `truncate` — dan truncate-lah yang kalah,
     * karena ia mau menyusut. Akibatnya tanggal ikut terpotong padahal
     * formatnya `2026-03-01` yang hanya 10 karakter.
     *
     * `whitespace-nowrap` saja tidak menolong: ia mencegah pembungkusan baris,
     * bukan pemampatan kolom — dan `w-full` + `min-w-[640px]` tetap membuat
     * browser membagi ruang sesuai proporsi konten yang bisa menyusut.
     */
    className: 'w-[110px]',
    render: (row) => (
      <span className="tabular-nums text-xs whitespace-nowrap">
        {tanggalKeIso(row.waktu) ?? '-'}
      </span>
    ),
  },
  {
    key: 'waktu',
    header: 'Waktu',
    // `HH:MM` — 5 karakter, selalu muat; lebarnya dikunci supaya kolom Jam
    // Masuk/Pulang di tabel rekap tidak ikut bergeser-bergeser.
    className: 'w-[80px]',
    render: (row) => (
      <span className="tabular-nums text-xs whitespace-nowrap">
        {jamTampil(row.waktu) ?? '-'}
      </span>
    ),
  },
  {
    key: 'checktype',
    header: 'Jenis Absen',
    render: (row) => (
      <Badge
        tone={
          isDatang(row.checktype)
            ? 'blue'
            : isPulang(row.checktype)
              ? 'violet'
              : 'slate'
        }
      >
        {labelCheckType(row.checktype)}
      </Badge>
    ),
  },
  {
    key: 'approval',
    header: 'Persetujuan',
    render: (row) =>
      row.approval ? (
        <Badge tone="emerald">{row.approval_text || 'Disetujui'}</Badge>
      ) : (
        <Badge tone="amber">-</Badge>
      ),
  },
  {
    key: 'jarak',
    header: 'Jarak',
    render: (row) => (
      <span className="tabular-nums text-xs whitespace-nowrap">
        {row.jarak || '-'}
      </span>
    ),
  },
];

/** Baris rekap harian hasil pivot lokal. */
export const rekapColumns: Column<AbsensiHarianView>[] = [
  {
    key: 'nama',
    header: 'Pegawai',
    // Sama seperti di `riwayatColumns`: `truncate` tanpa plafon `max-width`
    // tidak membatasi apa pun, dan kolom Pegawai ikut melebar sampai
    // 277 px di kondisi terburuk. Lihat catatan panjang di sana.
    className: 'max-w-[220px]',
    render: (row) => (
      <div className="min-w-0">
        <p className="font-semibold text-slate-700 dark:text-slate-200 truncate">
          {row.nama || '-'}
        </p>
        <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
          {row.departemen || '-'}
        </p>
      </div>
    ),
  },
  {
    key: 'tanggal',
    header: 'Tanggal',
    // Sama seperti di `riwayatColumns`: lebar eksplisit supaya tidak bersaing
    // dengan kolom `truncate`. Lihat catatan panjang di sana.
    className: 'w-[110px]',
    render: (row) => (
      <span className="tabular-nums text-xs whitespace-nowrap">
        {row.tanggal}
      </span>
    ),
  },
  {
    key: 'masuk',
    header: 'Jam Masuk',
    render: (row) => (
      <span
        className={`tabular-nums text-xs whitespace-nowrap ${
          row.status === 'terlambat'
            ? 'text-amber-600 dark:text-amber-400 font-semibold'
            : ''
        }`}
      >
        {row.jamMasuk ?? '-'}
      </span>
    ),
  },
  {
    key: 'keluar',
    header: 'Jam Pulang',
    render: (row) => (
      <span className="tabular-nums text-xs whitespace-nowrap">
        {row.jamPulang ?? '-'}
      </span>
    ),
  },
  {
    key: 'jarak',
    header: 'Jarak',
    render: (row) => (
      <span className="tabular-nums text-xs whitespace-nowrap">
        {row.jarak || '-'}
      </span>
    ),
  },
  {
    key: 'status',
    header: 'Status',
    render: (row) =>
      row.status === 'terlambat' ? (
        <Badge tone="amber">Terlambat</Badge>
      ) : (
        <Badge tone="emerald">Hadir</Badge>
      ),
  },
];
