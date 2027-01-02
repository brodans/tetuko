import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  formatCompactDateTime,
  getNowWIBTime,
  getTodayWIB,
  getTodayWIBWithDaysOffset,
  getTodayWIBWithOffset,
  timeToMinutes,
} from '../dateFormatter';
import { jamTampil, tanggalKeIso } from '../viewModels';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

// 05.30 WIB: di UTC masih tanggal sebelumnya.
const SUBUH = new Date('2026-09-09T22:30:00Z');

it('memakai tanggal WIB walau di UTC masih kemarin', () => {
  vi.setSystemTime(SUBUH);
  expect(getTodayWIB()).toBe('2026-09-10');
  expect(getNowWIBTime()).toBe('05:30');
  expect(getTodayWIBWithDaysOffset(0)).toBe('2026-09-10');
  expect(getTodayWIBWithDaysOffset(-6)).toBe('2026-09-04');
  expect(getTodayWIBWithDaysOffset(21)).toBe('2026-10-01');
});

it('menulis hari ini dan kemarin menurut WIB', () => {
  vi.setSystemTime(SUBUH);
  expect(formatCompactDateTime('2026-09-10T05:00:00+07:00')).toBe(
    'Hari ini, 05:00',
  );
  expect(formatCompactDateTime('2026-09-09T16:05:00+07:00')).toBe(
    'Kemarin, 16:05',
  );
  expect(formatCompactDateTime('2026-08-01 07:30:00')).toBe(
    '1 Agt 2026, 07:30',
  );
  expect(formatCompactDateTime('', { emptyAsDash: true })).toBe('-');
});

it('bulan lalu dari tanggal 31 dijepit ke akhir bulan', () => {
  vi.setSystemTime(new Date('2026-03-31T05:00:00Z'));
  expect(getTodayWIBWithOffset(-1)).toBe('2026-02-28');
});

it.each([
  ['07:30', 450],
  ['7:05', 425],
  ['25:00', null],
  ['08:99', null],
  ['', null],
])('membaca jam %s', (teks, menit) => {
  expect(timeToMinutes(teks)).toBe(menit);
});

it('membaca tanggal dan jam dari server', () => {
  expect(tanggalKeIso('2026-09-09 08:12:33')).toBe('2026-09-09');
  expect(tanggalKeIso('9 september 2026')).toBe('2026-09-09');
  expect(tanggalKeIso('entah')).toBeNull();
  expect(jamTampil('2026-09-09 08:12:33')).toBe('08:12');
  expect(jamTampil(null)).toBeNull();
});
