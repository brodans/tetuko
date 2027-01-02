import type { ExpressionSpecification, Map as Peta } from 'maplibre-gl';

/** Peta vektor OpenFreeMap: tanpa kunci dan tanpa batas pemakaian. Datanya dari OpenStreetMap. */
export const alamatGaya = (gelap: boolean): string =>
  `https://tiles.openfreemap.org/styles/${gelap ? 'dark' : 'bright'}`;

/** Nama tempat memakai bahasa Indonesia bila ada, lalu nama setempat. */
const NAMA: ExpressionSpecification = [
  'coalesce',
  ['get', 'name:id'],
  ['get', 'name'],
  ['get', 'name:latin'],
];

type Warna = [lapisan: RegExp, sifat: string, nilai: string];

/** Gaya gelap bawaan hampir hitam. Diganti biru malam TETUKO, dengan jalan yang tetap terbaca. */
const GELAP: Warna[] = [
  [/^background$/, 'background-color', '#111d33'],
  [/^water$/, 'fill-color', '#0a2a5c'],
  [/^waterway$/, 'line-color', '#123a78'],
  [/^landuse_residential$/, 'fill-color', '#15233c'],
  [/^(landcover_wood|landuse_park)$/, 'fill-color', '#14302f'],
  [/^building$/, 'fill-color', '#1c2c4a'],
  [/^building$/, 'fill-outline-color', '#2a3d61'],
  [/^highway_path$/, 'line-color', '#2b3d5e'],
  [/^highway_minor$/, 'line-color', '#35496d'],
  [/^highway_(major|motorway)_casing$/, 'line-color', '#172642'],
  [/^highway_major_(inner|subtle)$/, 'line-color', '#50688f'],
  [/^highway_motorway_(inner|subtle)$/, 'line-color', '#a5813a'],
  [/^railway.*dashline$/, 'line-color', '#111d33'],
  [/^railway(_transit|_minor)?$/, 'line-color', '#3d4d6b'],
  [/^boundary/, 'line-color', '#5c6f92'],
  [/^highway_name/, 'text-color', '#b3c1d9'],
  [/^(highway_name|place_|water_name)/, 'text-halo-color', '#0c1628'],
  [/^place_/, 'text-color', '#e2eaf7'],
  [/^water_name$/, 'text-color', '#8fb6ee'],
];

export const warnaGelap = (lapisan: string): [string, string][] =>
  GELAP.filter(([pola]) => pola.test(lapisan)).map(([, sifat, nilai]) => [
    sifat,
    nilai,
  ]);

/** Dipanggil setiap gaya selesai dimuat, termasuk setelah ganti tema. */
export function sesuaikanGaya(peta: Peta, gelap: boolean): void {
  for (const lapisan of peta.getStyle()?.layers ?? []) {
    // Nomor jalan tidak memakai `name`, jadi tetap apa adanya.
    if (
      lapisan.type === 'symbol' &&
      JSON.stringify(lapisan.layout?.['text-field'] ?? '').includes('name')
    )
      peta.setLayoutProperty(lapisan.id, 'text-field', NAMA);
    if (gelap)
      for (const [sifat, nilai] of warnaGelap(lapisan.id))
        peta.setPaintProperty(lapisan.id, sifat as 'fill-color', nilai);
  }
}
