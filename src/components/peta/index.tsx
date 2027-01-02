import { lazy, Suspense } from 'react';
import type { PetaAbsenProps } from './tipe';

export type { TitikPeta } from './tipe';

// Pustaka peta besar dan hanya dipakai di layar lokasi, jadi dimuat saat diperlukan.
const Isi = lazy(() => import('./PetaAbsen'));

export default function PetaAbsen(props: PetaAbsenProps) {
  return (
    <Suspense
      fallback={
        <div
          className={`peta animate-pulse ${props.className ?? ''}`}
          aria-label="Memuat peta"
        />
      }
    >
      <Isi {...props} />
    </Suspense>
  );
}
