// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { androidDrawables, pathBox } from '../svg-ke-android.mts';

it('mengubah logo resmi menjadi XML yang sah', () => {
  const hasil = androidDrawables(
    readFileSync('public/assets/logo.svg', 'utf8'),
  );
  expect(Object.keys(hasil)).toEqual([
    'tetuko_icon_background',
    'tetuko_icon_foreground',
    'tetuko_icon_monochrome',
    'ic_tetuko_notif',
    'tetuko_splash',
  ]);
  for (const xml of Object.values(hasil)) {
    const dokumen = new DOMParser().parseFromString(xml, 'application/xml');
    expect(dokumen.querySelector('parsererror')).toBeNull();
    expect(xml).not.toMatch(/NaN|undefined|url\(/);
  }
});

it('isi lencana di layar pembuka dipotong sesuai sudut membulatnya', () => {
  const { tetuko_splash: splash } = androidDrawables(
    readFileSync('public/assets/logo.svg', 'utf8'),
  );
  const potong = splash.indexOf('<clip-path');
  expect(potong).toBeGreaterThan(0);
  // Hanya bingkai terluar yang digambar sebelum potongan berlaku.
  expect(splash.slice(0, potong).match(/<path /g)).toHaveLength(1);
});

it('ikon notifikasi hanya berisi bentuk putih tanpa kotak latar', () => {
  const { ic_tetuko_notif: ikon } = androidDrawables(
    readFileSync('public/assets/logo.svg', 'utf8'),
  );
  const warna = new Set(
    [...ikon.matchAll(/fillColor="([^"]+)"/g)].map(([, w]) => w),
  );
  expect([...warna]).toEqual(['#FFFFFF']);
  expect(ikon.match(/<path /g)?.length).toBeGreaterThan(10);
});

it('menghitung batas kurva, bukan titik kendalinya', () => {
  expect(pathBox('M 0 0 C 0 40 100 40 100 0 Z')).toEqual({
    x1: 0,
    y1: 0,
    x2: 100,
    y2: 30,
  });
});

it('menolak bentuk yang belum didukung', () => {
  expect(() => pathBox('M 0 0 Q 1 1 2 2')).toThrow('belum didukung');
});
