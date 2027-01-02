import {
  type RingkasanLangganan,
  type SatuanDurasi,
} from '../../lib/langganan';
import { Modal } from '../../components/ui/Modal';
import { Clock } from 'lucide-react';

// ═══════════════════════════════════════════════════════════════════════
//  Dialog: perpanjang manual
// ═══════════════════════════════════════════════════════════════════════

export function PerpanjangModal({
  ringkasan,
  onClose,
  onPilih,
}: {
  ringkasan: RingkasanLangganan | null;
  onClose: () => void;
  onPilih: (durasi: number, satuan: SatuanDurasi) => void;
}) {
  const opsi: { durasi: number; satuan: SatuanDurasi; label: string }[] = [
    { durasi: 7, satuan: 'hari', label: '1 Minggu' },
    { durasi: 1, satuan: 'bulan', label: '1 Bulan' },
  ];

  return (
    <Modal
      open={Boolean(ringkasan)}
      onClose={onClose}
      title="Perpanjang Masa Aktif"
      icon={<Clock className="w-5 h-5 text-blue-500" />}
      size="sm"
    >
      {ringkasan && (
        <div className="space-y-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Perpanjangan untuk{' '}
            <strong className="text-slate-700 dark:text-slate-200">
              {ringkasan.username}
            </strong>
            .
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            {opsi.map((item) => (
              <button
                key={`${item.satuan}-${item.durasi}`}
                type="button"
                onClick={() => onPilih(item.durasi, item.satuan)}
                className="px-3 py-3 rounded-xl border-2 border-slate-200 dark:border-slate-700 text-left hover:border-blue-500 hover:bg-blue-50/50 dark:hover:bg-blue-950/20 transition-colors"
              >
                <span className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                  {item.label}
                </span>
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 leading-relaxed">
            Tidak mengubah riwayat pembayaran.
          </p>
        </div>
      )}
    </Modal>
  );
}
