import { expect, it } from 'vitest';
import { alamatGaya, warnaGelap } from '../gaya';
import { lingkaran, zoomUntukRadius } from '../geometri';

const meter = (a: [number, number], b: [number, number]) => {
  const r = Math.PI / 180;
  const x = (b[0] - a[0]) * r * Math.cos(((a[1] + b[1]) / 2) * r);
  return Math.hypot(x, (b[1] - a[1]) * r) * 6_371_000;
};

it('semua titik lingkaran berjarak sama dengan radius absen', () => {
  const pusat = { latitude: -7.25, longitude: 112.75 };
  const cincin = lingkaran(pusat, 100);
  expect(cincin[0]).toEqual(cincin[cincin.length - 1]);
  for (const titik of cincin)
    expect(
      Math.abs(meter([pusat.longitude, pusat.latitude], titik) - 100),
    ).toBeLessThan(1);
});

it('radius yang lebih besar tidak pernah memakai zoom yang lebih dekat', () => {
  const zoom = [10, 50, 100, 200, 500, 1000, 3000, 9000].map(zoomUntukRadius);
  expect(zoom).toEqual([...zoom].sort((a, b) => b - a));
  expect(zoomUntukRadius()).toBe(17);
});

it('tema terang dan gelap memakai gaya peta yang berbeda', () => {
  expect(alamatGaya(true)).not.toBe(alamatGaya(false));
  expect(warnaGelap('water')).toEqual([['fill-color', '#0a2a5c']]);
  expect(warnaGelap('lapisan-tak-dikenal')).toEqual([]);
});
