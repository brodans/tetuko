import { ABSEN_CHECK_TYPE } from '../../lib/presensiContract';
import { timeToMinutes } from '../../lib/dateFormatter';

/** Batas hari yang dijahit per muatan — `history_absen` satu tanggal per panggilan. */
const MAX_REPORT_DAYS = 62;

export function isDatang(checktype: unknown): boolean {
  const text = String(checktype ?? '')
    .trim()
    .toLowerCase();
  return text === 'datang' || text === String(ABSEN_CHECK_TYPE.DATANG);
}

export function isPulang(checktype: unknown): boolean {
  const text = String(checktype ?? '')
    .trim()
    .toLowerCase();
  return text === 'pulang' || text === String(ABSEN_CHECK_TYPE.PULANG);
}

// ═══════════════════════════════════════════════════════════════════════
//  Helper
// ═══════════════════════════════════════════════════════════════════════

/**
 * Daftar tanggal `yyyy-mm-dd` dari `start` sampai `end` (inklusif).
 *
 * `history_absen` hanya menerima satu `tgl` per panggilan, jadi rentang
 * laporan dijahit dengan mengulang endpoint per hari. Dibatasi `maxDays`
 * agar rentang yang tidak masuk akal tidak menembak server.
 */
export function eachDate(
  start: string,
  end: string,
  maxDays = MAX_REPORT_DAYS,
): string[] {
  const out: string[] = [];
  const cursor = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  if (Number.isNaN(cursor.getTime()) || Number.isNaN(last.getTime()))
    return out;
  while (cursor <= last && out.length < maxDays) {
    out.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return out;
}

/** Rata-rata menit sejak tengah malam dari daftar jam "HH:MM". */
export function averageMinutes(values: (string | null)[]): number | null {
  let total = 0;
  let count = 0;
  for (const value of values) {
    const minutes = timeToMinutes(value ?? '');
    if (minutes === null) continue;
    total += minutes;
    count += 1;
  }
  return count === 0 ? null : Math.round(total / count);
}

export function formatMinutes(minutes: number | null): string {
  if (minutes === null) return '-';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `rata-rata ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
