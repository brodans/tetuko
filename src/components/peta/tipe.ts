import type { Koordinat } from './geometri';

export interface TitikPeta extends Koordinat {
  id: string;
  nama: string;
  radius: number;
  /** Titik milik server (`getlokasiabsen`). */
  dariServer: boolean;
  /** Titik yang sedang disunting atau dipakai. */
  aktif?: boolean;
  /** Posisi perangkat saat ini. */
  posisiDevices?: boolean;
  /** Jarak pengguna ke titik ini, meter; null bila belum diketahui. */
  jarak?: number | null;
  dalamRadius?: boolean;
}

export interface PetaAbsenProps {
  titik: TitikPeta[];
  /** Titik yang bisa digeser. */
  draggableId?: string | null;
  onGeser?: (id: string, koordinat: Koordinat) => void;
  /** Ketuk peta untuk membuat titik baru. */
  onKlikPeta?: (koordinat: Koordinat) => void;
  onPilih?: (id: string) => void;
  /** Titik yang dipusatkan. Tanpa ini, semua titik ditampilkan. */
  fokus?: { id?: string; latitude?: number; longitude?: number } | null;
  /** Wajib memuat tinggi. */
  className?: string;
}
