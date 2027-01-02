// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  localStorage.clear();
});

const muat = () => import('../appStorage');

/** Isi IndexedDB seperti peninggalan versi lama. */
async function isiLama(data: Record<string, string>) {
  const lama = await muat();
  await lama.initializeAppStorage();
  Object.entries(data).forEach(([k, v]) => lama.appStorage.setItem(k, v));
  await lama.flushAppStorage();
  vi.resetModules();
}

it('tidak menyentuh kunci yang dibaca langsung dari localStorage', async () => {
  localStorage.setItem('theme', 'dark');
  localStorage.setItem('presensi_local_session_v1', '{"a":1}');
  await (await muat()).initializeAppStorage();
  expect(localStorage.getItem('theme')).toBe('dark');
  expect(localStorage.getItem('presensi_local_session_v1')).toBe('{"a":1}');
  expect(document.documentElement.classList.contains('dark')).toBe(true);
});

it('mengembalikan data yang terlanjur dipindahkan, tanpa menimpa yang baru', async () => {
  await isiLama({
    presensi_imei_x: '123',
    theme: 'dark',
    presensi_local_session_v1: 'basi',
  });
  localStorage.setItem('theme', 'light');
  await (await muat()).initializeAppStorage();
  expect(localStorage.getItem('presensi_imei_x')).toBe('123');
  expect(localStorage.getItem('theme')).toBe('light');
  expect(localStorage.getItem('presensi_local_session_v1')).toBeNull();
});

it('sesi masuk dan sesi native tetap ada setelah mulai ulang', async () => {
  await isiLama({
    tetuko_app_session_admin: 'sesi',
    native_session_ctx__jatim__budi: 'ctx',
  });
  const baru = await muat();
  await baru.initializeAppStorage();
  expect(baru.appStorage.getItem('tetuko_app_session_admin')).toBe('sesi');
  expect(baru.appStorage.getItem('native_session_ctx__jatim__budi')).toBe(
    'ctx',
  );
});
