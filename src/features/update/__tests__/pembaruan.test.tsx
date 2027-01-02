// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const invoke = vi.hoisted(() => vi.fn());
const pasangApk = vi.hoisted(() => vi.fn());
const cek = vi.hoisted(() => vi.fn());
vi.mock('@tauri-apps/api/core', () => ({
  invoke,
  Channel: class {
    onmessage = (_: unknown) => {};
  },
}));
vi.mock('../../../lib/nativeAutomation', () => ({
  isTauriRuntime: () => true,
}));
vi.mock('../../../lib/androidNative', () => ({
  installAndroidUpdate: pasangApk,
}));
vi.mock('../../../lib/updateChecker', async (asli) => ({
  ...(await asli<object>()),
  checkLatestRelease: cek,
}));

import BannerPembaruan from '../BannerPembaruan';
import { aturUlangPembaruan, pilihBerkas } from '../pembaruan';

const berkas = (name: string) => ({
  name,
  url: `https://github.com/brodans/tetuko/releases/download/v2.0.0/${name}`,
  size: 1000,
  digest: 'sha256:ab',
});
const info = {
  hasUpdate: true,
  latestVersion: '2.0.0',
  currentVersion: '1.0.0',
  body: '',
  htmlUrl: '',
  apk: berkas('a.apk'),
  appImage: berkas('a.AppImage'),
};

/** `unduh` menerima argumen perintah supaya tes bisa mengirim kemajuan. */
function siapkan(jenis: string, unduh: (arg: any) => Promise<string>) {
  invoke.mockImplementation((perintah: string, arg: any) => {
    if (perintah === 'update_target') return Promise.resolve(jenis);
    if (perintah === 'update_download') return unduh(arg);
    return Promise.resolve();
  });
}
const tekanUnduh = async () =>
  fireEvent.click(
    await screen.findByRole('button', { name: /Unduh dan pasang/ }),
  );

beforeEach(() => {
  aturUlangPembaruan();
  localStorage.clear();
  invoke.mockReset();
  pasangApk.mockReset();
  cek.mockResolvedValue(info);
});
afterEach(cleanup);

it('memilih berkas sesuai perangkat', () => {
  expect(pilihBerkas(info, 'apk')?.name).toBe('a.apk');
  expect(pilihBerkas(info, 'appimage')?.name).toBe('a.AppImage');
  expect(pilihBerkas(info, 'deb')).toBeNull();
  expect(pilihBerkas(info, 'none')).toBeNull();
});

it('Android: unduh, tampilkan kemajuan, lalu buka pemasang', async () => {
  let selesai = (_: string) => {};
  let arg: any;
  siapkan('apk', (a) => {
    arg = a;
    return new Promise((r) => (selesai = r));
  });
  pasangApk.mockReturnValue('ok');
  render(<BannerPembaruan />);
  await tekanUnduh();
  expect(arg).toMatchObject({ url: info.apk.url, digest: 'sha256:ab' });
  act(() => arg.onProgress.onmessage({ downloaded: 250, total: 1000 }));
  expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe(
    '25',
  );
  await act(async () => selesai('/cache/updates/a.apk'));
  expect(pasangApk).toHaveBeenCalledWith('/cache/updates/a.apk');
  expect(screen.getByRole('button', { name: 'Pasang sekarang' })).toBeTruthy();
});

it('Android: menjelaskan izin pasang bila belum diberikan', async () => {
  siapkan('apk', async () => '/a.apk');
  pasangApk.mockReturnValue('izin');
  render(<BannerPembaruan />);
  await tekanUnduh();
  expect(await screen.findByText(/Izinkan TETUKO memasang/)).toBeTruthy();
});

it('AppImage: menunggu persetujuan sebelum memulai ulang', async () => {
  siapkan('appimage', async () => '/a.AppImage');
  render(<BannerPembaruan />);
  await tekanUnduh();
  const tombol = await screen.findByRole('button', {
    name: 'Pasang dan mulai ulang',
  });
  expect(invoke).not.toHaveBeenCalledWith('update_install');
  await act(async () => fireEvent.click(tombol));
  expect(invoke).toHaveBeenCalledWith('update_install');
});

it('unduhan gagal menampilkan sebab dan bisa diulang', async () => {
  siapkan('apk', () => Promise.reject('Unduhan terputus. Coba lagi.'));
  render(<BannerPembaruan />);
  await tekanUnduh();
  expect((await screen.findByRole('alert')).textContent).toContain('terputus');
  expect(screen.getByRole('button', { name: /Unduh dan pasang/ })).toBeTruthy();
});

it('versi yang ditunda tidak muncul lagi', async () => {
  siapkan('apk', async () => '');
  render(<BannerPembaruan />);
  fireEvent.click(await screen.findByRole('button', { name: /Ingatkan/ }));
  expect(screen.queryByText(/tersedia/)).toBeNull();
  expect(localStorage.getItem('tetuko_update_dismissed_version')).toBe('2.0.0');
});
