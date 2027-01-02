import { bacaStorage, tulisStorage } from './storageAman';

const KUNCI = 'presensi_penjadwal_otomatis_aktif';

/** Apakah penjadwal preset dinyalakan (bawaan: menyala). */
export function getPenjadwalAktifStorage(): boolean {
  return bacaStorage(KUNCI, 'true') !== 'false';
}

/** Simpan status penjadwal dan kabari semua tampilan yang memakainya. */
export function setPenjadwalAktifStorage(aktif: boolean): void {
  tulisStorage(KUNCI, aktif ? 'true' : 'false');
  window.dispatchEvent(
    new CustomEvent('presensi-scheduler-toggle', { detail: aktif }),
  );
}

/** Kabari mesin native bahwa preset, titik, atau akun berubah. */
export function notifyPresetUpdated(): void {
  window.dispatchEvent(new CustomEvent('presensi-automasi-updated'));
}
