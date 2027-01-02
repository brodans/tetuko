import { type HistoryAbsenModel } from '../../lib/apiCalls';
import { selCsv, type SelExcel } from '../../lib/excelXml';
import {
  labelCheckType,
  tanggalKeIso,
  type AbsensiHarianView,
} from '../../lib/viewModels';

// ═══════════════════════════════════════════════════════════════════════
//  Ekspor
// ═══════════════════════════════════════════════════════════════════════

/*
 * Kepala tabel didefinisikan **sekali** dan dipakai berdua oleh CSV dan Excel.
 *
 * Semula tiap format punya daftar header sendiri. Dua daftar itu pernah
 * berbeda satu kolom — dan karena yang tampil di layar menjadi acuan,
 * berkas yang diunduh jadi menyesatkan. Sekarang `riwayatCsv` dan
 * `lembarRiwayat` membaca header yang sama, jadi tidak mungkin lagi menyimpang.
 */
export const HEADER_RIWAYAT = [
  'Nama',
  'Departemen',
  'Tanggal',
  'Waktu',
  'Jenis Absen',
  'Persetujuan',
  'Jarak',
] as const;

/** Lebar kolom Excel dalam satuan karakter, mengikuti isi tiap kolom. */
const LEBAR_RIWAYAT = [200, 140, 96, 96, 110, 110, 64];
const LEBAR_REKAP = [200, 140, 96, 96, 96, 64, 110];

export function isiRiwayat(rows: HistoryAbsenModel[]): SelExcel[][] {
  return rows.map((row) => [
    row.nama,
    row.departemen,
    tanggalKeIso(row.waktu),
    row.waktu,
    labelCheckType(row.checktype),
    row.approval ? row.approval_text || 'Disetujui' : 'Belum disetujui',
    // Angka, bukan teks: di Excel kolom ini bisa dijumlahkan dan diurutkan.
    row.jarak,
  ]);
}

export function isiRekap(rows: AbsensiHarianView[]): SelExcel[][] {
  return rows.map((row) => [
    row.nama,
    row.departemen,
    row.tanggal,
    row.jamMasuk,
    row.jamPulang,
    row.jarak,
    row.status,
  ]);
}

export const HEADER_REKAP = [
  'Nama',
  'Departemen',
  'Tanggal',
  'Jam Masuk',
  'Jam Pulang',
  'Jarak',
  'Status',
] as const;

/** Lembar Excel "Riwayat". */
export function lembarRiwayat(rows: HistoryAbsenModel[]) {
  return {
    nama: 'Riwayat',
    header: [...HEADER_RIWAYAT],
    baris: isiRiwayat(rows),
    lebar: LEBAR_RIWAYAT,
  };
}

/** Lembar Excel "Rekap Harian". */
export function lembarRekap(rows: AbsensiHarianView[]) {
  return {
    nama: 'Rekap Harian',
    header: [...HEADER_REKAP],
    baris: isiRekap(rows),
    lebar: LEBAR_REKAP,
  };
}

/*
 * ⚠️ `selCsv` dari `lib/excelXml`, bukan versi lokal lagi.
 *
 * Versi lokal hanya meng-escape tanda kutip, jadi sel yang diawali `=`, `+`,
 * `-`, atau `@` tetap dibaca Excel sebagai rumus. Nama pegawai yang isinya
 * `=HYPERLINK(...)` akan dieksekusi begitu CSV dibuka.
 */
function barisCsv(header: readonly string[], isi: SelExcel[][]): string {
  return [
    header.map((h) => selCsv(h)).join(','),
    ...isi.map((r) => r.map(selCsv).join(',')),
  ].join('\n');
}

export function riwayatCsv(rows: HistoryAbsenModel[]): string {
  return barisCsv(HEADER_RIWAYAT, isiRiwayat(rows));
}

export function rekapCsv(rows: AbsensiHarianView[]): string {
  return barisCsv(HEADER_REKAP, isiRekap(rows));
}
