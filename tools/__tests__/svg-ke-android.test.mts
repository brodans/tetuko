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
    'tetuko_splash',
  ]);
  for (const xml of Object.values(hasil)) {
    const dokumen = new DOMParser().parseFromString(xml, 'application/xml');
    expect(dokumen.querySelector('parsererror')).toBeNull();
    expect(xml).not.toMatch(/NaN|undefined|url\(/);
  }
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
