import { type MetodePembayaran } from '../../lib/langganan';
import { Banknote, Landmark, Smartphone } from 'lucide-react';

export const METODE_LABEL: Record<MetodePembayaran, string> = {
  qris: 'QRIS',
  qris_midtrans: 'QRIS (Midtrans)',
  transfer: 'Transfer Bank',
};

export const METODE_ICON: Record<MetodePembayaran, typeof Landmark> = {
  qris: Landmark,
  qris_midtrans: Smartphone,
  transfer: Banknote,
};

export const METODE_HINT: Record<MetodePembayaran, string> = {
  qris: 'Scan QR dari GoPay, OVO, DANA, atau m-banking',
  qris_midtrans: 'QRIS dari Midtrans, terverifikasi otomatis',
  transfer: 'Transfer ke rekening merchant, verifikasi manual',
};
