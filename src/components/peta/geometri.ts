export interface Koordinat {
  latitude: number;
  longitude: number;
}

const METER_PER_DERAJAT = 111_320;

/** Lingkaran berjari-jari `radius` meter sebagai cincin poligon [lng, lat]. */
export function lingkaran(
  { latitude, longitude }: Koordinat,
  radius: number,
  sisi = 64,
): [number, number][] {
  const lat = radius / METER_PER_DERAJAT;
  const lng = lat / Math.max(0.01, Math.cos((latitude * Math.PI) / 180));
  return Array.from({ length: sisi + 1 }, (_, i) => {
    const sudut = ((i % sisi) / sisi) * 2 * Math.PI;
    return [
      longitude + lng * Math.cos(sudut),
      latitude + lat * Math.sin(sudut),
    ];
  });
}

/** Zoom yang membuat seluruh radius terlihat. */
export function zoomUntukRadius(radius = 0): number {
  const batas: [number, number][] = [
    [50, 18],
    [100, 17],
    [200, 16],
    [500, 15],
    [1000, 14],
    [3000, 13],
  ];
  if (radius <= 0) return 17;
  return batas.find(([maks]) => radius <= maks)?.[1] ?? 12;
}
