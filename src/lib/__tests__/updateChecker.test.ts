import { expect, it, vi } from 'vitest';
import {
  checkLatestRelease,
  compareVersions,
  formatBytes,
} from '../updateChecker';

const balas = (status: number, data: unknown = {}) =>
  vi.stubGlobal(
    'fetch',
    async () => new Response(JSON.stringify(data), { status }),
  );

it.each([
  ['1.1.0', '1.0.9', 1],
  ['v1.10.0', '1.9.0', 1],
  ['1.0', '1.0.0', 0],
  ['1.0.0', '2.0.0', -1],
])('membandingkan %s dengan %s', (a, b, hasil) => {
  expect(compareVersions(a, b)).toBe(hasil);
});

it('memilih berkas menurut jenisnya beserta kode pemeriksa', async () => {
  const aset = (name: string) => ({
    name,
    browser_download_url: `https://x/${name}`,
    size: 5,
    digest: 'sha256:ab',
  });
  balas(200, {
    tag_name: 'v9.0.0',
    assets: [aset('a.apk'), aset('b.AppImage'), aset('c.deb')],
  });
  const info = await checkLatestRelease();
  expect(info.hasUpdate).toBe(true);
  expect(info.apk?.name).toBe('a.apk');
  expect(info.appImage?.name).toBe('b.AppImage');
  expect(info.deb?.digest).toBe('sha256:ab');
});

it('belum ada rilis bukan kesalahan, tetapi gangguan server iya', async () => {
  balas(404);
  expect((await checkLatestRelease()).hasUpdate).toBe(false);
  balas(403);
  await expect(checkLatestRelease()).rejects.toThrow('Terlalu sering');
  balas(500);
  await expect(checkLatestRelease()).rejects.toThrow('500');
});

it('menulis ukuran berkas', () => {
  expect(formatBytes(0)).toBe('-');
  expect(formatBytes(1536)).toBe('1.5 KB');
  expect(formatBytes(90 * 1024 * 1024)).toBe('90 MB');
});
