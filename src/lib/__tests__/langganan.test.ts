import { expect, it } from 'vitest';
import { normalisasiPaket, tambahDurasi } from '../durasi';
import {
  bolehMasuk,
  idTagihan,
  isiPesanWa,
  PAKET_BAWAAN,
  ringkasanLangganan,
  sisaHari,
  tautanWa,
  type DokumenLangganan,
} from '../langganan';
import { normalisasiNomorWa } from '../nomorWa';

const SEKARANG = new Date('2026-06-10T05:00:00Z');
const dok = (isi: Partial<DokumenLangganan>): DokumenLangganan => ({
  username: 'budi',
  paketId: 'bulanan',
  masaAkhir: '2026-06-10T17:00:00Z',
  masaMulai: '',
  gratis: false,
  totalBayar: 0,
  jumlahBayar: 0,
  createdAt: '',
  ...isi,
});
const tgl = (d: Date) => [d.getFullYear(), d.getMonth() + 1, d.getDate()];

it('perpanjangan tidak melompati bulan pendek', () => {
  expect(tgl(tambahDurasi(new Date(2026, 0, 31), 1, 'bulan'))).toEqual([
    2026, 2, 28,
  ]);
  expect(tgl(tambahDurasi(new Date(2026, 11, 31), 2, 'bulan'))).toEqual([
    2027, 2, 28,
  ]);
  expect(tgl(tambahDurasi(new Date(2028, 1, 29), 1, 'tahun'))).toEqual([
    2029, 2, 28,
  ]);
  expect(tgl(tambahDurasi(new Date(2026, 1, 27), 3, 'hari'))).toEqual([
    2026, 3, 2,
  ]);
});

it('durasi negatif atau kosong tidak mengubah masa aktif', () => {
  const dari = new Date(2026, 0, 1);
  expect(tambahDurasi(dari, -3, 'hari').getTime()).toBe(dari.getTime());
  expect(tambahDurasi(dari, -0.4, 'bulan').getTime()).toBe(dari.getTime());
});

it('membaca paket bentuk lama dan membuang yang tidak sah', () => {
  expect(
    normalisasiPaket({ id: 'a', harga: 5, durasiHari: 365 }),
  ).toMatchObject({ durasi: 1, satuan: 'tahun' });
  expect(normalisasiPaket({ id: 'a', harga: 5, durasiHari: 90 })).toMatchObject(
    { durasi: 3, satuan: 'bulan' },
  );
  expect(normalisasiPaket({ id: 'a', harga: 0, durasiHari: 30 })).toBeNull();
  // Firestore menolak `undefined`, jadi kuncinya tidak boleh ada sama sekali.
  expect(
    normalisasiPaket({ id: 'a', harga: 5, durasi: 1, satuan: 'bulan' }),
  ).not.toHaveProperty('keterangan');
});

it.each([
  ['user aktif beberapa jam lagi', dok({}), 'user', 'aktif', true],
  [
    'user yang lewat',
    dok({ masaAkhir: '2026-06-10T04:59:00Z' }),
    'user',
    'kadaluarsa',
    false,
  ],
  ['user belum bayar', null, 'user', 'belum', false],
  [
    'user gratis walau lewat',
    dok({ gratis: true, masaAkhir: '2020-01-01' }),
    'user',
    'gratis',
    true,
  ],
  ['admin tanpa langganan', null, 'admin', 'aktif', true],
] as const)('gerbang: %s', (_, doc, role, status, boleh) => {
  const r = ringkasanLangganan('budi', doc, PAKET_BAWAAN, role, SEKARANG);
  expect(r.status).toBe(status);
  expect(bolehMasuk(r, role)).toBe(boleh);
});

it('sisa hari dibulatkan ke atas, tanggal rusak dianggap lewat', () => {
  expect(sisaHari('2026-06-10T17:00:00Z', SEKARANG)).toBe(1);
  expect(sisaHari('bukan tanggal', SEKARANG)).toBe(-1);
});

it.each([
  ['0812-3456-7890', '6281234567890'],
  ['+62 812 3456 7890', '6281234567890'],
  ['81234567890', '6281234567890'],
])('nomor WA %s', (masuk, hasil) => {
  expect(normalisasiNomorWa(masuk)).toEqual({ ok: true, nomor: hasil });
});

it('nomor WA yang salah ditolak dengan alasan', () => {
  for (const salah of ['', 'abc', '0218765432', '0812', '081234567890123456']) {
    const hasil = normalisasiNomorWa(salah);
    expect(hasil.ok).toBe(false);
    expect(hasil.pesan).toBeTruthy();
  }
  expect(tautanWa('123', 'x')).toBeNull();
});

it('pesan WA membuang baris yang datanya belum ada', () => {
  const pesan = isiPesanWa(undefined, { nama: 'Budi', nominal: 25000 });
  expect(pesan).toContain('Nama     : Budi');
  expect(pesan).toContain('25.000');
  expect(pesan).not.toMatch(/Username|Paket|Tagihan/);
});

it('nomor tagihan cocok dengan batas Midtrans', () => {
  expect(idTagihan('bulanan', SEKARANG)).toBe('TETUKO-BULANAN-20260610050000');
  expect(idTagihan('x'.repeat(80), SEKARANG).length).toBe(50);
});
