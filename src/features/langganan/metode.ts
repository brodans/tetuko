import { type MetodePembayaran } from '../../lib/langganan';
import { Landmark, QrCode, Smartphone } from 'lucide-react';

/** Label metode pembayaran untuk ditampilkan. */
export const METODE_LABEL: Record<MetodePembayaran, string> = {
  qris: 'QRIS',
  qris_midtrans: 'QRIS (Midtrans)',
  transfer: 'Transfer Bank',
};

export const METODE_ICON: Record<MetodePembayaran, typeof QrCode> = {
  qris: QrCode,
  qris_midtrans: Smartphone,
  transfer: Landmark,
};
