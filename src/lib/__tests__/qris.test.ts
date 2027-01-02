import { expect, it } from 'vitest';
import {
  calculateCRC16,
  parseTLV,
  qrisDinamis,
  ringkasQRIS,
  validateQRIS,
} from '../qris';

const tlv = (tag: string, isi: string) =>
  tag + String(isi.length).padStart(2, '0') + isi;
function buat(): string {
  const isi =
    tlv('00', '01') +
    tlv('01', '11') +
    tlv('26', tlv('00', 'ID.CO.QRIS.WWW') + tlv('02', '12345')) +
    tlv('52', '5411') +
    tlv('53', '360') +
    tlv('58', 'ID') +
    tlv('59', 'TOKO UJI') +
    tlv('60', 'MADIUN') +
    '6304';
  return isi + calculateCRC16(isi);
}

it('CRC sesuai nilai acuan CCITT-FALSE', () => {
  expect(calculateCRC16('123456789')).toBe('29B1');
});

it('QRIS statis menjadi dinamis dengan nominal dan CRC baru', () => {
  const statis = buat();
  expect(validateQRIS(statis)).toEqual({ valid: true, errors: [] });
  const dinamis = qrisDinamis(statis, { nominal: 25000 });
  expect(validateQRIS(dinamis).valid).toBe(true);
  expect(
    parseTLV(dinamis)
      .filter((e) => e.tag === '54')
      .map((e) => e.value),
  ).toEqual(['25000']);
  expect(ringkasQRIS(dinamis)).toMatchObject({
    metode: 'dinamis',
    nominal: '25000',
    namaMerchant: 'TOKO UJI',
  });
  expect(ringkasQRIS(statis).metode).toBe('statis');
});

it('satu karakter yang berubah ketahuan', () => {
  expect(validateQRIS(buat().replace('TOKO', 'TOKA')).valid).toBe(false);
});

it('menolak nominal dan QR yang tidak sah', () => {
  expect(() => qrisDinamis(buat(), { nominal: 0 })).toThrow('Nominal');
  expect(() => qrisDinamis('', { nominal: 1 })).toThrow('wajib');
  expect(() => qrisDinamis('xx', { nominal: 1 })).toThrow('tidak bisa dibaca');
});
