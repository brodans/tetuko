import type { ApiTrafficEntry } from '../../lib/devTraffic';

/** Log bisa disalin dan dikirim ke orang lain, jadi rahasianya tidak pernah ikut. */
const RAHASIA =
  /^(password.*|pin.*|sandi|token|api_?key|accessToken|refreshToken|authorization|encrypted)$/i;

const sensor = (kunci: string, nilai: unknown): unknown => {
  if (typeof nilai !== 'string') return nilai;
  if (nilai && RAHASIA.test(kunci)) return '***';
  return nilai.length > 5000
    ? `${nilai.slice(0, 200)}… [${nilai.length} karakter]`
    : nilai;
};

export function formatIsi(nilai: unknown): string {
  if (nilai === undefined || nilai === null) return 'null';
  try {
    return JSON.stringify(nilai, sensor, 2);
  } catch {
    return String(nilai);
  }
}

export const isiBalasan = (e: ApiTrafficEntry): string =>
  formatIsi(e.error ? { error: e.error, status: e.status } : e.response);

export function susunLog(entries: ApiTrafficEntry[]): string {
  return entries
    .map((e) =>
      [
        `=== ${e.endpoint} | ${e.timestamp} | ${e.duration}ms | ${e.method || '-'} ===`,
        '[REQUEST]',
        formatIsi(e.payload),
        e.error ? '[ERROR]' : '[RESPONSE]',
        isiBalasan(e),
        '',
      ].join('\n'),
    )
    .join('\n');
}
