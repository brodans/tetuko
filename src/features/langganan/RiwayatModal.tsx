import {
  formatRupiah,
  type DokumenTagihan,
  type RingkasanLangganan,
} from '../../lib/langganan';
import { useEffect, useState } from 'react';
import { loadTagihanAkunAdmin } from '../../lib/langgananFirestore';
import { Modal } from '../../components/ui/Modal';
import { Receipt } from 'lucide-react';
import { Badge, EmptyState, SkeletonList } from '../../components/ui/Surface';
import { METODE_LABEL } from './metode';
import { formatTanggalLokal } from '../../lib/tanggal';

// ═══════════════════════════════════════════════════════════════════════
//  Dialog: riwayat pembayaran satu akun
// ═══════════════════════════════════════════════════════════════════════

export function RiwayatModal({
  ringkasan,
  onClose,
}: {
  ringkasan: RingkasanLangganan | null;
  onClose: () => void;
}) {
  const [tagihan, setTagihan] = useState<DokumenTagihan[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!ringkasan) {
      setTagihan([]);
      return;
    }
    let hidup = true;
    setLoading(true);
    void loadTagihanAkunAdmin(ringkasan.username, 30)
      .then((data) => {
        if (hidup) setTagihan(data);
      })
      .finally(() => {
        if (hidup) setLoading(false);
      });
    return () => {
      hidup = false;
    };
  }, [ringkasan]);

  return (
    <Modal
      open={Boolean(ringkasan)}
      onClose={onClose}
      title={`Riwayat — ${ringkasan?.username ?? ''}`}
      icon={<Receipt className="w-5 h-5 text-blue-500" />}
      size="lg"
    >
      {loading ? (
        <SkeletonList rows={4} />
      ) : tagihan.length === 0 ? (
        <EmptyState
          message="Belum ada pembayaran."
          hint="Riwayat akan muncul setelah ada pembayaran tercatat."
        />
      ) : (
        <div className="space-y-2">
          {tagihan.map((item) => (
            <div
              key={item.orderId}
              className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/30"
            >
              <div className="min-w-0">
                <p className="tabular-nums text-[11px] text-slate-700 dark:text-slate-200 truncate">
                  {item.orderId}
                </p>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                  {METODE_LABEL[item.metode]} ·{' '}
                  {formatTanggalLokal(item.waktuBayar || item.createdAt)}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-sm tabular-nums font-bold text-slate-700 dark:text-slate-200">
                  {formatRupiah(item.nominal)}
                </p>
                <Badge
                  tone={
                    item.status === 'lunas'
                      ? 'emerald'
                      : item.status === 'batal'
                        ? 'slate'
                        : 'amber'
                  }
                >
                  {item.status === 'lunas'
                    ? 'Lunas'
                    : item.status === 'batal'
                      ? 'Batal'
                      : 'Menunggu'}
                </Badge>
              </div>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
