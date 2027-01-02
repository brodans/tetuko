/**
 * Identitas aplikasi (sumber tunggal untuk UI).
 * Konfigurasi server dipusatkan di .env melalui envConfig/serverProfiles.
 */

export const APP_NAME = 'TETUKO';
export const APP_FULL_NAME = 'TETUKO (Teknologi Terpadu Komprehensif)';
/** Versi dari package.json, diisi saat build. Dipakai juga oleh Tauri dan pemeriksa pembaruan. */
export const APP_VERSION: string = __APP_VERSION__;
export const APP_LOGO = '/assets/logo.svg';
