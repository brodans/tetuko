/**
 * Lamanya kunci "Mohon Tunggu", dalam detik.
 *
 * Dipakai juga sebagai pembatas: begitu habis, pengguna otomatis dikembalikan
 * ke halaman pembayaran — bukan dibiarkan menatap layar yang tidak akan
 * berubah.
 */
export const TUNGGU_VERIFIKASI_DETIK = 300;

/**
 * `sessionStorage` hanya ada di peramban.
 *
 * Pola yang sama dipakai `sessionManager.ts`, `cacheManager.ts`, dan
 * `lokasiTersimpan.ts` — masing-masing punya salinan kecil sendiri, bukan
 * satu modul bersama, supaya komponen yang hanya butuh satu cek tidak ikut
 * memuat logika penyimpanan yang lain.
 */
function isBrowser(): boolean {
  return typeof window !== 'undefined';
}

/**
 * Kunci di `sessionStorage`, bukan state biasa.
 *
 * Alasannya nyata: membuka WhatsApp dari HP sering memuat ulang halaman — di
 * Android `wa.me` dipindah ke tab/aplikasi lain dan beberapa peramban
 * membuang seluruh state React saat kembali. Tanpa kunci ini, masa tunggu 5
 * menit akan hilang tepat di detik pengguna menekan tombol, dan countdown
 * mulai lagi dari nol — atau lebih buruk, aplikasi langsung balik ke
 * pembayaran padahal uangnya sudah dikirim.
 */
const KUNCI_TUNGGU = 'tetuko_tunggu_verifikasi';

export interface InfoTungguVerifikasi {
  username: string;
  orderId: string;
  paket: string;
  nominal: number;
  /** Batas akhir masa tunggu, epoch milidetik. */
  berakhirAt: number;
}

/** Baca kunci masa tunggu; `null` kalau tidak ada, rusak, atau sudah lewat. */
export function bacaTungguVerifikasi(): InfoTungguVerifikasi | null {
  if (!isBrowser()) return null;
  try {
    const mentah = sessionStorage.getItem(KUNCI_TUNGGU);
    if (!mentah) return null;
    const data = JSON.parse(mentah) as Partial<InfoTungguVerifikasi>;
    if (!data?.username || !data.orderId || typeof data.berakhirAt !== 'number')
      return null;
    if (data.berakhirAt <= Date.now()) {
      sessionStorage.removeItem(KUNCI_TUNGGU);
      return null;
    }
    return {
      username: String(data.username),
      orderId: String(data.orderId),
      paket: String(data.paket ?? ''),
      nominal: Number(data.nominal) || 0,
      berakhirAt: data.berakhirAt,
    };
  } catch {
    // `sessionStorage` bisa melempar di mode privat / iframe terisolasi.
    return null;
  }
}

export function simpanTungguVerifikasi(info: InfoTungguVerifikasi): void {
  if (!isBrowser()) return;
  try {
    sessionStorage.setItem(KUNCI_TUNGGU, JSON.stringify(info));
  } catch {
    /* memori saja — tanpa kunci, masa tunggu tetap berjalan di state. */
  }
}

export function hapusTungguVerifikasi(): void {
  if (!isBrowser()) return;
  try {
    sessionStorage.removeItem(KUNCI_TUNGGU);
  } catch {
    /* diam-diam — tidak ada yang bisa dilakukan. */
  }
}

/** `04:37` — sisa waktu dalam format jam:menit. */
export function formatHitungMundur(detik: number): string {
  const total = Math.max(0, Math.floor(detik));
  const menit = Math.floor(total / 60);
  return `${String(menit).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
