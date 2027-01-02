import { useToast } from '../../components/ui/Toast';
import { useEffect, useState } from 'react';
import {
  STATUS_LABEL,
  STATUS_TONE,
  formatRupiah,
  paketEfektif,
  ringkasanLangganan,
  type PengaturanBilling,
  type RingkasanLangganan,
  type SatuanDurasi,
} from '../../lib/langganan';
import { fetchAllAppUsers } from '../../lib/appUserManager';
import {
  loadPengaturanBilling,
  mapLangganan,
  perpanjangManual,
  setGratis,
  setMasaAkhir,
} from '../../lib/langgananFirestore';
import {
  Badge,
  Card,
  CardTitle,
  DataTable,
  EmptyState,
  SkeletonTable,
  type Column,
} from '../../components/ui/Surface';
import { formatTanggalLokal } from '../../lib/tanggal';
import { AksiMenu } from '../../components/ui/AksiMenu';
import {
  BadgeCheck,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Users,
} from 'lucide-react';
import { PerpanjangModal } from './PerpanjangModal';
import { SetMasaModal } from './SetMasaModal';
import { RiwayatModal } from './RiwayatModal';

export function MonitoringLangganan({
  toast,
}: {
  toast: ReturnType<typeof useToast>;
}) {
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<any[]>([]);
  const [, setPengaturan] = useState<PengaturanBilling | null>(null);
  const [dialogPerpanjang, setDialogPerpanjang] =
    useState<RingkasanLangganan | null>(null);
  const [dialogSetMasa, setDialogSetMasa] = useState<RingkasanLangganan | null>(
    null,
  );
  const [dialogRiwayat, setDialogRiwayat] = useState<RingkasanLangganan | null>(
    null,
  );

  const muat = async () => {
    setLoading(true);
    try {
      const [users, langMap, setting] = await Promise.all([
        fetchAllAppUsers(),
        mapLangganan(),
        loadPengaturanBilling(),
      ]);
      const paket = paketEfektif(setting);
      const list = (users || []).map((u: any) => {
        const username = String(u.username || '')
          .trim()
          .toLowerCase();
        const doc = langMap.get(username) || null;
        const ringkasan = ringkasanLangganan(username, doc, paket, 'user');
        return {
          ...u,
          username,
          displayName: u.displayName || u.username,
          ringkasan,
        };
      });
      setRows(list);
      setPengaturan(setting);
    } catch (e: any) {
      toast.error(e?.message || 'Gagal memuat monitoring langganan.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void muat();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- muat dipanggil sekali saat mount
  }, []);

  const onPerpanjang = async (durasi: number, satuan: SatuanDurasi) => {
    if (!dialogPerpanjang) return;
    try {
      await perpanjangManual({
        username: dialogPerpanjang.username,
        durasi,
        satuan,
        catatan: 'Perpanjang manual admin',
      });
      toast.success(`Langganan ${dialogPerpanjang.username} diperpanjang.`);
      setDialogPerpanjang(null);
      await muat();
    } catch (e: any) {
      toast.error(e?.message || 'Gagal memperpanjang.');
    }
  };

  const onSetMasa = async (iso: string) => {
    if (!dialogSetMasa) return;
    try {
      await setMasaAkhir(dialogSetMasa.username, iso);
      toast.success(`Masa aktif ${dialogSetMasa.username} diperbarui.`);
      setDialogSetMasa(null);
      await muat();
    } catch (e: any) {
      toast.error(e?.message || 'Gagal menyimpan masa aktif.');
    }
  };

  const onToggleGratis = async (row: any) => {
    const next = !row?.ringkasan?.gratis;
    try {
      await setGratis(
        row.username,
        next,
        next ? 'Ditandai gratis oleh admin' : '',
      );
      toast.success(
        next
          ? `${row.username} ditandai gratis.`
          : `Status gratis ${row.username} dibatalkan.`,
      );
      await muat();
    } catch (e: any) {
      toast.error(e?.message || 'Gagal mengubah status gratis.');
    }
  };

  const kolom: Column<any>[] = [
    {
      key: 'user',
      header: 'Akun',
      render: (row) => (
        <div>
          <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
            {row.displayName}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            @{row.username}
          </div>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => {
        const s = row.ringkasan?.status || 'belum';
        return (
          <Badge tone={(STATUS_TONE as any)[s] || 'slate'}>
            {(STATUS_LABEL as any)[s] || s}
          </Badge>
        );
      },
    },
    {
      key: 'masa',
      header: 'Masa Aktif',
      render: (row) => (
        <div className="text-xs text-slate-600 dark:text-slate-300">
          <div>
            Sampai:{' '}
            <span className="font-semibold text-slate-800 dark:text-slate-100">
              {row.ringkasan?.masaAkhir
                ? formatTanggalLokal(row.ringkasan.masaAkhir)
                : '-'}
            </span>
          </div>
          <div className="text-[11px] text-slate-500">
            {row.ringkasan?.sisaHari != null
              ? `${row.ringkasan.sisaHari} hari`
              : 'Belum ada langganan'}
          </div>
        </div>
      ),
    },
    {
      key: 'paket',
      header: 'Paket Terakhir',
      render: (row) => (
        <div className="text-xs text-slate-600 dark:text-slate-300">
          <div className="font-semibold text-slate-800 dark:text-slate-100">
            {row.ringkasan?.paketLabel || '-'}
          </div>
          <div className="text-[11px] text-slate-500">
            {row.ringkasan?.nominal
              ? formatRupiah(Number(row.ringkasan.nominal))
              : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'aksi',
      header: 'Aksi',
      className: 'w-[72px]',
      render: (row) => (
        <div className="flex justify-end">
          <AksiMenu
            ariaLabel={`Aksi langganan ${row.username}`}
            items={[
              {
                id: 'perpanjang',
                label: 'Perpanjang',
                icon: Plus,
                onClick: () => setDialogPerpanjang(row.ringkasan),
              },
              {
                id: 'setmasa',
                label: 'Set Masa Aktif',
                icon: Pencil,
                onClick: () => setDialogSetMasa(row.ringkasan),
              },
              {
                id: 'gratis',
                label: row.ringkasan?.gratis
                  ? 'Batalkan Gratis'
                  : 'Tandai Gratis',
                icon: BadgeCheck,
                onClick: () => void onToggleGratis(row),
              },
              {
                id: 'riwayat',
                label: 'Riwayat Tagihan',
                icon: Receipt,
                onClick: () => setDialogRiwayat(row.ringkasan),
              },
            ]}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <Card>
        <CardTitle
          action={
            <button
              type="button"
              onClick={() => void muat()}
              disabled={loading}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
            >
              <RefreshCw
                className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`}
              />{' '}
              Muat Ulang
            </button>
          }
        >
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-blue-500" />
            <span>Monitoring Langganan Pengguna</span>
          </div>
        </CardTitle>
        <p className="mt-1 mb-4 text-xs text-slate-500 dark:text-slate-400">
          Atur status langganan per akun user (gratis, perpanjang, set masa
          aktif, riwayat).
        </p>

        {loading ? (
          <SkeletonTable columns={5} rows={5} />
        ) : rows.length === 0 ? (
          <EmptyState
            message="Belum ada akun user."
            hint="Tambahkan user di tab Pengguna & Akses, lalu atur langganannya di sini."
          />
        ) : (
          <DataTable columns={kolom} rows={rows} keyOf={(r) => r.username} />
        )}
      </Card>

      <PerpanjangModal
        ringkasan={dialogPerpanjang}
        onClose={() => setDialogPerpanjang(null)}
        onPilih={(durasi, satuan) => void onPerpanjang(durasi, satuan)}
      />
      <SetMasaModal
        ringkasan={dialogSetMasa}
        onClose={() => setDialogSetMasa(null)}
        onSimpan={(iso) => void onSetMasa(iso)}
      />
      <RiwayatModal
        ringkasan={dialogRiwayat}
        onClose={() => setDialogRiwayat(null)}
      />
    </div>
  );
}
