import {
  BILLING_DEFAULT,
  deskripsiDurasi,
  formatRupiah,
  paketById,
  paketEfektif,
  type DokumenTagihan,
  type PengaturanBilling,
  type RekeningBank,
} from '../lib/langganan';
import { loadAppAuthSession } from '../lib/appAuthSession';
import { useToast } from '../components/ui/Toast';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Trash2,
  XCircle,
} from 'lucide-react';
import { MonitoringLangganan } from '../features/langganan/MonitoringLangganan';
import {
  hapusSemuaTagihan,
  catatPembayaran,
  hapusTagihan,
  loadPengaturanBilling,
  loadSemuaTagihan,
  savePengaturanBilling,
  setStatusTagihan,
} from '../lib/langgananFirestore';
import {
  ActionButton,
  Badge,
  Card,
  CardTitle,
  DataTable,
  EmptyState,
  Skeleton,
  SkeletonTable,
  type Column,
} from '../components/ui/Surface';
import { METODE_ICON, METODE_LABEL } from '../features/langganan/metode';
import { formatTanggalLokal } from '../lib/tanggal';
import { AksiMenu } from '../components/ui/AksiMenu';
import { PengaturanPaket } from '../features/langganan/PengaturanBillingForm';
import { RekeningModal } from '../features/langganan/RekeningModal';
import { ConfirmDialog } from '../components/ui/Modal';

const CACHE_ADMIN_MS = 30_000;

interface CacheLanggananAdmin {
  username: string;
  cachedAt: number;
  tagihan: DokumenTagihan[];
  pengaturan: PengaturanBilling;
}

let cacheLanggananAdmin: CacheLanggananAdmin | null = null;

function cacheAdminTerbaru(username: string): CacheLanggananAdmin | null {
  if (
    !cacheLanggananAdmin ||
    cacheLanggananAdmin.username !== username ||
    Date.now() - cacheLanggananAdmin.cachedAt >= CACHE_ADMIN_MS
  ) {
    return null;
  }
  return cacheLanggananAdmin;
}

function invalidasiCacheAdmin(): void {
  cacheLanggananAdmin = null;
}

type LanggananSection = 'pembayaran' | 'metode' | 'monitoring';

export default function Langganan({ section }: { section?: LanggananSection }) {
  const appSession = loadAppAuthSession();
  const toast = useToast();
  const [tab, setTab] = useState<LanggananSection>(section || 'pembayaran');

  if (!appSession || appSession.role !== 'admin') {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="max-w-md text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-rose-50 dark:bg-rose-950/40 flex items-center justify-center mx-auto">
            <ShieldCheck className="w-7 h-7 text-rose-500" />
          </div>
          <h1 className="text-lg font-bold text-slate-800 dark:text-slate-100">
            Akses Ditolak
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Menu Langganan hanya bisa diakses oleh admin.
          </p>
        </div>
      </div>
    );
  }

  const username = appSession.user?.username || 'admin';
  const activeSection = section || tab;
  return (
    <div className="space-y-4">
      {!section && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('pembayaran')}
            className={`px-3 py-2 rounded-xl text-sm font-semibold border ${activeSection === 'pembayaran' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}`}
          >
            Pembayaran
          </button>
          <button
            type="button"
            onClick={() => setTab('metode')}
            className={`px-3 py-2 rounded-xl text-sm font-semibold border ${activeSection === 'metode' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}`}
          >
            Pengaturan & Metode
          </button>
          <button
            type="button"
            onClick={() => setTab('monitoring')}
            className={`px-3 py-2 rounded-xl text-sm font-semibold border ${activeSection === 'monitoring' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}`}
          >
            Monitoring Akun
          </button>
        </div>
      )}
      {activeSection === 'monitoring' ? (
        <MonitoringLangganan toast={toast} />
      ) : (
        <LanggananInner
          toast={toast}
          section={activeSection as any}
          username={username}
        />
      )}
    </div>
  );
}

/** Isi halaman — dipisah supaya aturan admin dievaluasi sekali di awal render. */
function LanggananInner({
  toast,
  section,
  username,
}: {
  toast: ReturnType<typeof useToast>;
  section: LanggananSection;
  username: string;
}) {
  const cacheAwal = cacheAdminTerbaru(username);
  const [loading, setLoading] = useState(() => cacheAwal === null);
  /** Muat ulang diam-diam setelah data pertama sampai — lihat `muat()`. */
  const [menyegarkan, setMenyegarkan] = useState(false);
  const sudahPernahMuat = useRef(cacheAwal !== null);
  const [tagihan, setTagihan] = useState<DokumenTagihan[]>(
    () => cacheAwal?.tagihan ?? [],
  );
  const [pengaturan, setPengaturan] = useState<PengaturanBilling>(
    () => cacheAwal?.pengaturan ?? BILLING_DEFAULT,
  );
  const muatanRef = useRef<Promise<void> | null>(null);

  // ── Dialog ────────────────────────────────────────────────────────
  const [dialogRekening, setDialogRekening] = useState<RekeningBank | null>(
    null,
  );
  const [konfirmasiHapus, setKonfirmasiHapus] = useState<string | null>(null);
  const [konfirmasiHapusSemua, setKonfirmasiHapusSemua] = useState(false);
  const [menghapusSemua, setMenghapusSemua] = useState(false);
  const [menghapusTagihanId, setMenghapusTagihanId] = useState<string | null>(
    null,
  );

  // ── Muat data ─────────────────────────────────────────────────────
  /**
   * Muat ulang data.
   *
   * ## Kenapa `loading` hanya untuk pemuatan pertama
   *
   * Versi lama selalu `setLoading(true)`, dan `loading`=swap seluruh
   * tabel dengan loader. Setiap aksi di tab "Semua Pembayaran" —
   * tandai lunas, batalkan, hapus — memanggil fungsi ini, jadi setiap klik
   * membuat tabel **dibongkar dan dirakit ulang**. Akibatnya yang dirasakan
   * admin:
   *
   * - posisi scroll kembali ke atas, jadi baris yang tadi diklik tidak ada
   *   lagi di layar;
   * - dialog tempat tombol itu berada ikut tertutup;
   * - di HP halaman terlihat "reload" setiap kali satu tagihan diubah.
   *
   * Perbaikan: blok "memuat" hanya untuk pemuatan pertama. Setelah itu, data
   * diperbarui di tempat dan tabel tetap di DOM — tidak ada yang bergeser.
   * `menyegarkan` tetap memberi tanda bahwa ada yang sedang jalan.
   */
  const muat = useCallback(
    async (paksa = false) => {
      const cache = cacheAdminTerbaru(username);
      if (!paksa && cache) {
        setTagihan(cache.tagihan);
        setPengaturan(cache.pengaturan);
        sudahPernahMuat.current = true;
        setLoading(false);
        return;
      }
      if (muatanRef.current) return muatanRef.current;
      if (!sudahPernahMuat.current) setLoading(true);
      else setMenyegarkan(true);
      const muatan = (async () => {
        try {
          const [semuaTagihan, setting] = await Promise.all([
            loadSemuaTagihan(),
            loadPengaturanBilling(),
          ]);
          setTagihan(semuaTagihan);
          setPengaturan(setting);
          cacheLanggananAdmin = {
            username,
            cachedAt: Date.now(),
            tagihan: semuaTagihan,
            pengaturan: setting,
          };
        } catch (err: any) {
          toast.error(err?.message ?? 'Gagal memuat data langganan.');
        } finally {
          sudahPernahMuat.current = true;
          setLoading(false);
          setMenyegarkan(false);
        }
      })();
      muatanRef.current = muatan;
      try {
        await muatan;
      } finally {
        if (muatanRef.current === muatan) muatanRef.current = null;
      }
    },
    [toast, username],
  );

  useEffect(() => {
    void muat();
  }, [muat]);

  useEffect(() => {
    const segarkanJikaPerlu = () => {
      if (document.visibilityState !== 'visible') return;
      if (!cacheAdminTerbaru(username)) void muat();
    };
    window.addEventListener('focus', segarkanJikaPerlu);
    document.addEventListener('visibilitychange', segarkanJikaPerlu);
    return () => {
      window.removeEventListener('focus', segarkanJikaPerlu);
      document.removeEventListener('visibilitychange', segarkanJikaPerlu);
    };
  }, [muat, username]);

  const paket = useMemo(() => paketEfektif(pengaturan), [pengaturan]);

  /*
   * Aksi tagihan diperbarui **di tempat**, bukan dengan `muat()`.
   *
   * `muat()` membaca ulang seluruh koleksi tagihan untuk mengubah satu baris.
   *  Itu mahal, dan — yang lebih penting — membuat tabel yang sedang dibaca
   * admin ikut berubah isinya: baris yang tadi diklik tiba-tiba hilang atau
   * berpindah tempat, jadi mata admin kehilangan targetnya di detik
   * terakhir. Memperbarui satu baris di state menjaga tabel diam.
   *
   * Statistik dihitung dari state `tagihan` yang sama, jadi perubahan lokal
   * sudah memperbarui tabel dan angkanya. Tidak perlu membaca ulang seluruh
   * koleksi hanya untuk mengonfirmasi perubahan yang baru saja berhasil.
   */
  const aksiHapusTagihan = async (orderId: string) => {
    setMenghapusTagihanId(orderId);
    try {
      await hapusTagihan(orderId);
      invalidasiCacheAdmin();
      setTagihan((prev) => prev.filter((item) => item.orderId !== orderId));
      setKonfirmasiHapus(null);
      toast.success('Tagihan dihapus.');
    } catch (err: any) {
      toast.error(err?.message ?? 'Gagal menghapus tagihan.');
    } finally {
      setMenghapusTagihanId(null);
    }
  };

  const aksiHapusSemuaTagihan = async () => {
    setMenghapusSemua(true);
    try {
      const jumlah = await hapusSemuaTagihan();
      invalidasiCacheAdmin();
      setTagihan([]);
      setKonfirmasiHapusSemua(false);
      toast.success(
        jumlah > 0
          ? `${jumlah} tagihan dihapus.`
          : 'Tidak ada tagihan untuk dihapus.',
      );
    } catch (err: any) {
      toast.error(
        err?.message ?? 'Gagal menghapus seluruh riwayat pembayaran.',
      );
    } finally {
      setMenghapusSemua(false);
    }
  };

  const aksiSetStatusTagihan = async (
    orderId: string,
    status: 'lunas' | 'batal',
  ) => {
    try {
      const item = tagihan.find((t) => t.orderId === orderId);
      if (status === 'lunas') {
        if (!item) throw new Error('Tagihan tidak ditemukan. Muat ulang.');
        // Tagihan dibuat di perangkat pengguna, jadi durasinya diambil dari paket resmi.
        const resmi = paketById(paket, item.paketId);
        if (!resmi)
          throw new Error('Paket tagihan ini sudah tidak ada. Atur manual.');
        if (item.nominal !== resmi.harga)
          throw new Error(
            `Nominal tagihan tidak sama dengan harga paket (${formatRupiah(resmi.harga)}). Atur manual.`,
          );
        await catatPembayaran({
          username: item.username,
          usernameLabel: item.usernameLabel,
          orderId,
          paketId: item.paketId,
          paketLabel: item.paketLabel || item.paketId,
          nominal: item.nominal,
          durasi: resmi.durasi,
          satuan: resmi.satuan,
          metode: item.metode,
          sumber: 'manual',
        });
      } else {
        await setStatusTagihan(orderId, status);
      }
      invalidasiCacheAdmin();
      if (status === 'lunas') void muat();
      setTagihan((prev) =>
        prev.map((item) =>
          item.orderId === orderId ? { ...item, status } : item,
        ),
      );
      toast.success(
        status === 'lunas'
          ? 'Tagihan lunas. Masa aktif diperpanjang.'
          : 'Tagihan dibatalkan.',
      );
    } catch (err: any) {
      toast.error(err?.message ?? 'Gagal mengubah status tagihan.');
    }
  };

  const kolomTagihan: Column<DokumenTagihan>[] = [
    {
      key: 'order',
      header: 'Order',
      // Sama seperti kolom "Akun" di atas: `orderId` + label pengguna perlu
      // plafon, kalau tidak satu order yang panjang menentukan lebar tabel.
      className: 'max-w-[240px]',
      render: (item) => (
        <div className="min-w-0">
          <p className="tabular-nums text-[11px] text-slate-700 dark:text-slate-200 truncate">
            {item.orderId}
          </p>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
            {item.usernameLabel || item.username}
          </p>
        </div>
      ),
    },
    {
      key: 'paket',
      header: 'Paket',
      className: 'w-[130px]',
      render: (item) => (
        <span className="text-xs">
          {paketById(paket, item.paketId)?.label ?? item.paketId}
          <span className="text-[11px] text-slate-400 dark:text-slate-500">
            {item.durasi && item.satuan
              ? ` · ${deskripsiDurasi(item.durasi, item.satuan)}`
              : item.durasiHari
                ? ` · ${item.durasiHari} hari`
                : ''}
          </span>
        </span>
      ),
    },
    {
      key: 'metode',
      header: 'Metode',
      className: 'w-[150px]',
      render: (item) => {
        const Icon = METODE_ICON[item.metode] ?? QrCode;
        return (
          <span className="inline-flex items-center gap-1.5 text-xs">
            <Icon className="w-3.5 h-3.5 text-slate-400" />
            {METODE_LABEL[item.metode]}
          </span>
        );
      },
    },
    {
      key: 'nominal',
      header: 'Nominal',
      className: 'w-[110px]',
      render: (item) => (
        <span className="text-xs tabular-nums">
          {formatRupiah(item.nominal)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      className: 'w-[110px]',
      render: (item) => (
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
      ),
    },
    {
      key: 'waktu',
      header: 'Waktu',
      className: 'w-[150px]',
      render: (item) => (
        <span className="text-[11px] tabular-nums whitespace-nowrap text-slate-500 dark:text-slate-400">
          {formatTanggalLokal(item.waktuBayar || item.createdAt)}
        </span>
      ),
    },
    {
      key: 'aksi',
      header: '',
      className: 'w-[56px]',
      render: (item) => (
        <AksiMenu
          ariaLabel={`Aksi tagihan ${item.orderId}`}
          items={
            item.status === 'menunggu'
              ? [
                  {
                    id: 'lunas',
                    label: 'Tandai lunas',
                    icon: CheckCircle2,
                    onClick: () =>
                      void aksiSetStatusTagihan(item.orderId, 'lunas'),
                  },
                  {
                    id: 'batal',
                    label: 'Batalkan tagihan',
                    icon: XCircle,
                    onClick: () =>
                      void aksiSetStatusTagihan(item.orderId, 'batal'),
                    pemisah: true,
                  },
                ]
              : [
                  {
                    id: 'hapus',
                    label: 'Hapus tagihan',
                    icon: Trash2,
                    onClick: () => setKonfirmasiHapus(item.orderId),
                    tone: 'danger' as const,
                  },
                ]
          }
        />
      ),
    },
  ];

  return (
    <div className="space-y-4">
      {loading ? (
        section === 'pembayaran' ? (
          <div role="status" aria-label="Memuat riwayat pembayaran">
            <Card padded={false} className="p-4 sm:p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <Skeleton className="h-4 w-40" />
                <div className="flex gap-2">
                  <Skeleton className="h-8 w-24 rounded-lg" />
                  <Skeleton className="h-8 w-24 rounded-lg" />
                </div>
              </div>
              <SkeletonTable columns={kolomTagihan.length} rows={6} />
            </Card>
          </div>
        ) : (
          <div
            className="space-y-5"
            role="status"
            aria-label="Memuat metode pembayaran"
          >
            <Card>
              <div className="mb-4 flex items-center justify-between gap-3">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-8 w-24 rounded-lg" />
              </div>
              <div className="space-y-2.5">
                {[0, 1, 2].map((item) => (
                  <Skeleton key={item} className="h-14 w-full rounded-xl" />
                ))}
              </div>
              <div className="mt-4 space-y-3 border-t border-slate-100 pt-4 dark:border-slate-700/60">
                <Skeleton className="h-5 w-56 rounded-lg" />
                <Skeleton className="h-4 w-64 max-w-full rounded-lg" />
                <Skeleton className="h-4 w-48 rounded-lg" />
              </div>
            </Card>
            <Card>
              <div className="mb-3 flex items-center justify-between">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-6 w-20 rounded-full" />
              </div>
              <Skeleton className="mb-3 h-3 w-3/4" />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_160px]">
                <div className="space-y-3">
                  <Skeleton className="h-36 w-full rounded-xl" />
                  <Skeleton className="h-12 w-full rounded-xl" />
                </div>
                <Skeleton className="mx-auto aspect-[440/580] w-40 rounded-2xl" />
              </div>
            </Card>
            <Card>
              <div className="mb-4 flex items-center justify-between">
                <Skeleton className="h-4 w-44" />
                <Skeleton className="h-6 w-20 rounded-full" />
              </div>
              <Skeleton className="mb-2 h-3 w-32" />
              <Skeleton className="h-10 w-full rounded-xl" />
              <Skeleton className="mt-4 mb-2 h-3 w-28" />
              <Skeleton className="h-28 w-full rounded-xl" />
            </Card>
            <Card>
              <div className="mb-4 flex items-center justify-between">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-8 w-28 rounded-lg" />
              </div>
              {[0, 1].map((item) => (
                <div
                  key={item}
                  className="mb-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700"
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {[0, 1, 2, 3].map((field) => (
                      <div key={field} className="space-y-2">
                        <Skeleton className="h-3 w-1/3" />
                        <Skeleton className="h-10 w-full rounded-xl" />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </Card>
            <div className="flex justify-end">
              <Skeleton className="h-10 w-44 rounded-xl" />
            </div>
          </div>
        )
      ) : section === 'pembayaran' ? (
        <Card padded={false} className="p-4 sm:p-5">
          <CardTitle
            action={
              <div className="flex flex-wrap items-center justify-end gap-2">
                <ActionButton
                  size="sm"
                  variant="ghost"
                  onClick={() => void muat(true)}
                  loading={menyegarkan || loading}
                  icon={<RefreshCw className="h-4 w-4" />}
                  aria-label="Muat ulang riwayat pembayaran"
                  title="Muat ulang"
                >
                  <span className="hidden sm:inline">Muat Ulang</span>
                </ActionButton>
                <ActionButton
                  size="sm"
                  variant="danger"
                  disabled={tagihan.length === 0 || menghapusSemua}
                  onClick={() => setKonfirmasiHapusSemua(true)}
                  icon={<Trash2 className="h-4 w-4" />}
                  aria-label="Hapus semua pembayaran"
                  title="Hapus semua"
                >
                  <span className="hidden sm:inline">Hapus Semua</span>
                </ActionButton>
              </div>
            }
          >
            Riwayat Pembayaran Akun
          </CardTitle>
          {tagihan.length === 0 ? (
            <EmptyState message="Belum ada tagihan." />
          ) : (
            <DataTable
              columns={kolomTagihan}
              rows={tagihan}
              keyOf={(item) => item.orderId}
            />
          )}
        </Card>
      ) : (
        <PengaturanPaket
          pengaturan={pengaturan}
          onMuatUlang={() => void muat(true)}
          menyegarkan={menyegarkan || loading}
          onSimpan={async (nilai) => {
            await savePengaturanBilling(nilai);
            invalidasiCacheAdmin();
            setPengaturan(nilai);
            toast.success('Pengaturan pembayaran disimpan.');
          }}
          onEditRekening={(rek) => setDialogRekening(rek)}
        />
      )}

      <RekeningModal
        rekening={dialogRekening}
        onClose={() => setDialogRekening(null)}
        onSimpan={async (nilai) => {
          const adaRekening = [...pengaturan.rekening];
          const index = adaRekening.findIndex((item) => item.id === nilai.id);
          if (index >= 0) adaRekening[index] = nilai;
          else adaRekening.push(nilai);
          const baru = { ...pengaturan, rekening: adaRekening };
          await savePengaturanBilling(baru);
          invalidasiCacheAdmin();
          setPengaturan(baru);
          setDialogRekening(null);
          toast.success('Rekening disimpan.');
        }}
      />
      <ConfirmDialog
        open={Boolean(konfirmasiHapus)}
        title="Hapus Tagihan?"
        message={`Tagihan ${konfirmasiHapus} akan dihapus permanen.`}
        confirmLabel="Ya, Hapus"
        tone="danger"
        loading={menghapusTagihanId === konfirmasiHapus}
        onConfirm={() => void aksiHapusTagihan(konfirmasiHapus ?? '')}
        onCancel={() => setKonfirmasiHapus(null)}
      />
      <ConfirmDialog
        open={konfirmasiHapusSemua}
        title="Hapus Semua Riwayat Pembayaran?"
        message="Seluruh tagihan dihapus permanen, termasuk yang lunas. Masa aktif akun tidak berubah."
        confirmLabel="Ya, Hapus Semua"
        tone="danger"
        loading={menghapusSemua}
        onConfirm={() => void aksiHapusSemuaTagihan()}
        onCancel={() => setKonfirmasiHapusSemua(false)}
      />
    </div>
  );
}
