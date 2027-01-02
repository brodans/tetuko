/**
 * Keputusan boleh atau tidaknya sebuah akun masuk.
 *
 * Aturannya gagal tertutup: status yang tidak bisa dipastikan tidak pernah dianggap aktif. Supaya
 * pelanggan yang sah tidak terkunci saat sinyal hilang, bukti terakhir dari server masih dipakai
 * paling lama 72 jam, sama dengan `MASA_BUKTI_MS` di mesin native.
 */
import HmacSHA256 from 'crypto-js/hmac-sha256';
import { PAYLOAD_ENCRYPTION_KEY } from './encryption';
import type { DokumenLangganan } from './langganan';
import { isTauriRuntime } from './nativeAutomation';
import { bacaStorage, hapusStorage, tulisStorage } from './storageAman';

export const MASA_BUKTI_MS = 72 * 3_600_000;
/** Selisih jam yang wajar antara perangkat dan server. */
const TOLERANSI_MS = 5 * 60_000;
const KUNCI = 'tetuko_bukti_langganan';

export interface BuktiLangganan {
  akun: string;
  dokumen: DokumenLangganan;
  /** Waktu server saat status ini diambil. */
  diperiksa: number;
}

const tandaTangan = (isi: string): string =>
  HmacSHA256(isi, PAYLOAD_ENCRYPTION_KEY).toString();

export function simpanBukti(bukti: BuktiLangganan): void {
  const isi = JSON.stringify(bukti);
  tulisStorage(KUNCI, JSON.stringify({ isi, tanda: tandaTangan(isi) }));
}

export function hapusBukti(): void {
  hapusStorage(KUNCI);
}

/** Bukti yang masih boleh dipakai tanpa server, atau `null`. */
export function bacaBukti(
  akun: string,
  sekarang: number = Date.now(),
): BuktiLangganan | null {
  try {
    const { isi, tanda } = JSON.parse(bacaStorage(KUNCI)) as {
      isi: string;
      tanda: string;
    };
    if (tandaTangan(isi) !== tanda) return null;
    const bukti = JSON.parse(isi) as BuktiLangganan;
    const umur = sekarang - bukti.diperiksa;
    // Umur negatif berarti jam perangkat dimundurkan.
    const berlaku = umur >= -TOLERANSI_MS && umur <= MASA_BUKTI_MS;
    return bukti.akun === akun && berlaku ? bukti : null;
  } catch {
    return null;
  }
}

/** Waktu server. Di aplikasi native diambil dari internet, karena jam perangkat bisa diubah. */
export async function waktuServer(): Promise<number> {
  if (!isTauriRuntime()) return Date.now();
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<number>('waktu_server');
}
