type SisiLayar = 'atas' | 'kanan' | 'bawah' | 'kiri';

/** Tinggi atau lebar area status bar, navbar, dan poni di satu sisi layar, dalam px. */
export function jarakAman(sisi: SisiLayar): number {
  const nilai = Number.parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue(
      `--poni-${sisi}`,
    ),
  );
  return Number.isFinite(nilai) ? nilai : 0;
}
