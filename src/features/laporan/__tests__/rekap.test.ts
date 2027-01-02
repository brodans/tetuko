import { expect, it } from 'vitest';
import type { HistoryAbsenModel, WorkCodeView } from '../../../lib/apiCalls';
import { rekapCsv, riwayatCsv } from '../ekspor';
import { buildRekap } from '../rekap';
import { averageMinutes, eachDate, formatMinutes } from '../waktu';

const absen = (waktu: string, checktype: string, nama = 'Budi') =>
  ({
    nama,
    departemen: 'Umum',
    jarak: '12',
    checktype,
    waktu,
  }) as HistoryAbsenModel;
// 9 September 2026 adalah hari Rabu.
const jadwal = [
  {
    id: 1,
    nama: 'Rabu',
    hari: 'Rabu',
    jam: {
      jam_masuk_awal: '07:30',
      jam_masuk: '',
      jam_keluar: '',
      jam_keluar_akhir: '',
    },
  },
] as WorkCodeView[];

it('menggabungkan datang dan pulang menjadi satu baris per hari', () => {
  const [r, ...sisa] = buildRekap(
    [
      absen('2026-09-09 16:00:00', 'Pulang'),
      absen('2026-09-09 07:20:00', 'Datang'),
    ],
    jadwal,
  );
  expect(sisa).toEqual([]);
  expect(r).toMatchObject({
    tanggal: '2026-09-09',
    jamMasuk: '07:20',
    jamPulang: '16:00',
    status: 'hadir',
  });
});

it('terlambat dihitung setelah toleransi', () => {
  const status = (jam: string) =>
    buildRekap([absen(`2026-09-09 ${jam}:00`, 'Datang')], jadwal)[0].status;
  expect(status('07:45')).toBe('hadir');
  expect(status('07:46')).toBe('terlambat');
});

it('hanya absen pulang tidak dianggap datang terlambat', () => {
  const [r] = buildRekap([absen('2026-09-09 16:00:00', 'Pulang')], jadwal);
  expect(r).toMatchObject({
    jamMasuk: null,
    jamPulang: '16:00',
    status: 'hadir',
  });
});

it('terbaru di atas, lalu menurut nama', () => {
  const hasil = buildRekap(
    [
      absen('2026-09-08 07:00:00', 'Datang'),
      absen('2026-09-09 07:00:00', 'Datang', 'Citra'),
      absen('2026-09-09 07:00:00', 'Datang', 'Ani'),
    ],
    jadwal,
  );
  expect(hasil.map((r) => r.nama)).toEqual(['Ani', 'Citra', 'Budi']);
});

it('rentang tanggal melewati akhir bulan dan dibatasi', () => {
  expect(eachDate('2026-02-27', '2026-03-01')).toEqual([
    '2026-02-27',
    '2026-02-28',
    '2026-03-01',
  ]);
  expect(eachDate('2026-01-01', '2030-01-01')).toHaveLength(62);
  expect(eachDate('rusak', '2026-01-01')).toEqual([]);
});

it('rata-rata mengabaikan jam kosong', () => {
  expect(averageMinutes(['07:00', null, '08:00'])).toBe(450);
  expect(formatMinutes(450)).toBe('rata-rata 07:30');
  expect(formatMinutes(averageMinutes([]))).toBe('-');
});

it('CSV tidak bisa menjalankan rumus Excel', () => {
  const nama = '=HYPERLINK("http://x")';
  const baris = [absen('2026-09-09 07:00:00', 'Datang', nama)];
  for (const csv of [riwayatCsv(baris), rekapCsv(buildRekap(baris, jadwal))]) {
    expect(csv.split('\n')[1]).not.toMatch(/^"?=/);
  }
});
