import { useAppContext } from '../context/AppContext';
import { useServerContext } from '../hooks/useServerContext';
import { useToast } from '../components/ui/Toast';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  rpcGetWorkCode,
  rpcHistoryAbsen,
  type HistoryAbsenModel,
  type WorkCodeView,
} from '../lib/apiCalls';
import {
  averageMinutes,
  eachDate,
  formatMinutes,
} from '../features/laporan/waktu';
import { buildRekap } from '../features/laporan/rekap';
import { tanggalKeIso } from '../lib/viewModels';
import { unduhExcel } from '../lib/excelXml';
import {
  HEADER_REKAP,
  HEADER_RIWAYAT,
  isiRekap,
  isiRiwayat,
  lembarRekap,
  lembarRiwayat,
  rekapCsv,
  riwayatCsv,
} from '../features/laporan/ekspor';
import { unduhTeks } from '../lib/unduh';
import { unduhPdf } from '../lib/pdfTabel';
import {
  ActionButton,
  Alert,
  Card,
  CardTitle,
  DataTable,
  EmptyState,
  Field,
  SkeletonTable,
  StatTile,
} from '../components/ui/Surface';
import Dropdown from '../components/ui/Dropdown';
import DatePicker from '../components/ui/DatePicker';
import { getTodayWIB, getTodayWIBWithDaysOffset } from '../lib/dateFormatter';
import {
  BarChart3,
  CalendarRange,
  Download,
  FileDown,
  FileSpreadsheet,
  FileText,
  RefreshCw,
} from 'lucide-react';
import { TombolMenu } from '../components/ui/TombolMenu';
import { rekapColumns, riwayatColumns } from '../features/laporan/kolom';

type ReportType = 'riwayat' | 'rekap';

/**
 * Server pusat hanya punya satu endpoint laporan: `history_absen`.
 * Object `laporan` dan `presensi` sama-sama dibalas `-32601 Object not
 * found`, jadi "Rekap" di sini adalah agregasi lokal dari `history_absen`.
 *
 * `history_absen` mengembalikan SATU BARIS PER PUKUL (satu baris "Datang",
 * satu baris "Pulang"), bukan satu baris per hari. Karena itu laporan
 * punya dua tampilan: "Riwayat" menampilkan baris mentah apa adanya
 * seperti aplikasi asli, "Rekap" memivotnya menjadi satu baris per
 * pegawai per tanggal.
 */
const REPORT_TYPES: {
  value: ReportType;
  label: string;
  rpc: string;
  hint: string;
}[] = [
  {
    value: 'riwayat',
    label: 'Riwayat Absen',
    rpc: 'history_absen',
    hint: 'Baris mentah dari server pusat: satu baris per rekaman absensi.',
  },
  {
    value: 'rekap',
    label: 'Rekap Harian',
    rpc: 'history_absen',
    hint: 'Rekap absensi per pegawai per tanggal.',
  },
];

/** Berapa baris yang ditarik per halaman `history_absen`. */
const HISTORY_PAGE_LIMIT = 200;

function BkdLaporan() {
  const {
    pegawai,
    loginForm,
    laporanLogState,
    setLaporanLogState,
    serverProfile,
  } = useAppContext();
  const { context, ready } = useServerContext();
  const toast = useToast();

  const { dateStart, dateEnd, reportType, hasLoadedOnce } = laporanLogState;

  const [rows, setRows] = useState<HistoryAbsenModel[]>([]);
  const [workCodes, setWorkCodes] = useState<WorkCodeView[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /**
   * Nomor urut muatan yang sedang berjalan.
   *
   * ⚠️ Tanpa ini, dua muatan yang tumpang tindih bisa saling menimpa.
   * `dateStart`/`dateEnd` bisa diganti beberapa kali dengan cepat, dan
   * `loadData` menembakkan satu request **per hari** (sampai 62). Rentang
   * yang lebih baru belum tentu selesai lebih dulu — jaringan tidak menjamin
   * urutan — jadi muatan lama yang telat selesai akan menimpa hasilnya dan
   * tabel menampilkan data untuk rentang yang sudah tidak dipilih.
   *
   * Pola yang dipakai: setiap muatan mengambil nomor, dan hanya muatan dengan
   * nomor terbesar yang boleh menulis state. `ref` dipakai karena nomor harus
   * terbaca di dalam continuation async, bukan di deps effect.
   */
  const muatanSeq = useRef(0);

  const activeReport = useMemo(
    () =>
      REPORT_TYPES.find((item) => item.value === reportType) ?? REPORT_TYPES[0],
    [reportType],
  );

  // ── Muat data ────────────────────────────────────────────────────
  const loadData = useCallback(async () => {
    if (!ready) return;
    const seq = ++muatanSeq.current;
    const usang = () => seq !== muatanSeq.current;
    setLoading(true);
    setError(null);
    try {
      // Satu-satunya sumber data: `history_absen` per tanggal, dijahit
      // harian karena server hanya menerima satu `tgl` per panggilan.
      // Work code diambil bersamaan untuk mengetahui batas jam masuk saat rekap.
      const [codes, ...pages] = await Promise.all([
        rpcGetWorkCode(context),
        ...eachDate(dateStart, dateEnd).map((tgl) =>
          rpcHistoryAbsen(context, { tgl, page: 1, limit: HISTORY_PAGE_LIMIT }),
        ),
      ]);
      if (usang()) return;
      setWorkCodes(codes);
      setRows(pages.flat());
      setLaporanLogState((prev) => ({ ...prev, hasLoadedOnce: true }));
    } catch (err: any) {
      if (usang()) return;
      setError(err?.message ?? 'Gagal memuat laporan.');
      setRows([]);
    } finally {
      if (!usang()) setLoading(false);
    }
  }, [context, ready, dateStart, dateEnd, setLaporanLogState]);

  /*
   * Muat saat rentang tanggal berubah, atau saat pertama kali halaman dibuka.
   *
   * ⚠️ `reportType` **tidak** ada di dependensi, dan itu disengaja. Kedua
   * jenis laporan — "Riwayat Absen" dan "Rekap Harian" — memakai RPC yang
   * sama persis (`history_absen`); rekap hanya pivot lokal dari baris yang
   * sudah ada. Memuat ulang saat jenis diganti berarti menembakkan ulang
   * seluruh 1 + jumlah hari request hanya untuk menggambar ulang tabel yang
   * datanya identik — dan karena `patch()` menyalakan `hasLoadedOnce` lagi,
   * tabel ikut berkedip kosong di tengahnya.
   */
  useEffect(() => {
    if (hasLoadedOnce) return;
    void loadData();
  }, [hasLoadedOnce, ready, dateStart, dateEnd, loadData]);

  // Semua baris dari rentang tanggal ditampilkan apa adanya. Penyaring
  // tanggal sudah berasal dari rentang yang dipilih, dan penyaring tambahan
  // tidak dimungkinkan karena `history_absen` tidak punya kolom NIP.
  const filtered = rows;

  // ── Rekap harian (pivot per pegawai per tanggal) ────────────────
  const rekap = useMemo(
    () => buildRekap(filtered, workCodes),
    [filtered, workCodes],
  );

  // ── Statistik ────────────────────────────────────────────────────
  const stats = useMemo(() => {
    const days = new Set<string>();
    for (const row of filtered) {
      const iso = tanggalKeIso(row.waktu);
      if (iso) days.add(iso);
    }
    const terlambat = rekap.filter(
      (item) => item.status === 'terlambat',
    ).length;
    return {
      total: filtered.length,
      hari: days.size,
      hadir: rekap.length - terlambat,
      terlambat,
      tanpaPulang: rekap.filter((item) => item.jamPulang === null).length,
      rataMasuk: averageMinutes(rekap.map((item) => item.jamMasuk)),
      rataKeluar: averageMinutes(rekap.map((item) => item.jamPulang)),
    };
  }, [filtered, rekap]);

  const patch = (next: Partial<typeof laporanLogState>) =>
    setLaporanLogState((prev) => ({ ...prev, ...next, hasLoadedOnce: false }));

  // ── Ekspor ────────────────────────────────────────────────────────
  /*
   * Satu tombol, tiga format — dan tiap format memang beda kegunaan nyata.
   *
   * Semula ada dropdown "Format Unduhan" yang menjanjikan "Excel / CSV",
   * padahal nilainya tidak pernah dibaca: tombol Ekspor selalu menghasilkan
   * CSV. Dropdown itu dihapus, dan spreadsheet sungguhan ditulis sendiri
   * (`lib/excelXml.ts`) supaya pilihan "Excel" bukan janji kosong.
   *
   * Namun ketiga format langsung jadi tiga tombol di kepala halaman, dan baris
   * aksinya jadi ±354 px — di layar 360 px yang tersedia hanya 328 px, sehingga
   * tombol terakhir keluar viewport tanpa ada yang memberi tahu.
   *
   * Sekarang format berhenti jadi tombol dan **pilihannya** yang jadi menu.
   * Format dipakai rutin, jadi namanya harus terlihat tanpa klik; yang layak
   * disembunyikan hanya daftar pilihannya.
   */
  const tanpaData = useCallback(() => {
    toast.info('Tidak ada data untuk diekspor.');
    return true;
  }, [toast]);

  /** `laporan-riwayat-2026-09-01_2026-09-30` — sama untuk tiga format. */
  const namaBerkas = `laporan-${reportType}-${dateStart}_${dateEnd}`;

  const exportExcel = () => {
    if (filtered.length === 0) return void tanpaData();
    unduhExcel(namaBerkas, [lembarRiwayat(filtered), lembarRekap(rekap)]);
    toast.success(
      `${filtered.length} baris diekspor ke Excel, lengkap dengan rekap harian.`,
    );
  };

  const exportCsv = () => {
    if (filtered.length === 0) return void tanpaData();
    unduhTeks(
      `${namaBerkas}.csv`,
      '\ufeff' +
        (reportType === 'rekap' ? rekapCsv(rekap) : riwayatCsv(filtered)),
      'text/csv',
    );
    toast.success(`${filtered.length} baris diekspor ke CSV.`);
  };

  const [sibukPdf, setSibukPdf] = useState(false);

  const exportPdf = async () => {
    if (filtered.length === 0) return void tanpaData();
    setSibukPdf(true);
    try {
      await unduhPdf({
        nama: namaBerkas,
        judul: activeReport.label,
        subjudul: `Periode ${dateStart} sampai ${dateEnd}`,
        meta: [
          `Sumber data: ${serverProfile?.gatewayUrl || 'server presensi aktif'}`,
          `Akun: ${(pegawai?.nip || loginForm.username || '-') ?? '-'} · ${filtered.length} baris`,
        ],
        catatan:
          reportType === 'rekap'
            ? 'Rekap harian dihitung lokal dari riwayat absensi.'
            : 'Baris ditampilkan apa adanya seperti pada aplikasi asli.',
        tabel:
          reportType === 'rekap'
            ? {
                header: [...HEADER_REKAP],
                baris: isiRekap(rekap),
                // Bobot, bukan milimeter: kolom Pegawai memang butuh ruang
                // dua kali kolom Jam Masuk, dan angka ini ikut menentukan
                // berapa karakter yang muat sebelum dipotong.
                lebar: [34, 22, 13, 11, 12, 11, 11],
                rata: [
                  'kiri',
                  'kiri',
                  'kiri',
                  'tengah',
                  'tengah',
                  'kanan',
                  'tengah',
                ],
              }
            : {
                header: [...HEADER_RIWAYAT],
                baris: isiRiwayat(filtered),
                lebar: [32, 22, 12, 10, 12, 13, 10],
                rata: [
                  'kiri',
                  'kiri',
                  'kiri',
                  'tengah',
                  'tengah',
                  'tengah',
                  'kanan',
                ],
              },
      });
      toast.success('Laporan PDF berhasil dibuat.');
    } catch (galat) {
      console.error('[laporan] gagal membuat PDF', galat);
      toast.error(
        'PDF gagal dibuat. Coba lagi, atau pakai Excel kalau browsernya tidak mendukung.',
      );
    } finally {
      setSibukPdf(false);
    }
  };

  const visible = reportType === 'rekap' ? rekap : filtered;

  return (
    <div className="space-y-6">
      {error && <Alert tone="rose">{error}</Alert>}

      {/* Jenis laporan dan rentang tanggal berbagi lebar yang seimbang. */}
      <Card className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Field label="Jenis Laporan">
            <Dropdown
              value={reportType}
              onChange={(value) => patch({ reportType: value })}
              opsi={REPORT_TYPES.map((item) => ({
                value: item.value,
                label: item.label,
                hint: item.hint,
              }))}
              aria-label="Jenis laporan"
            />
          </Field>

          <DatePicker
            className="w-full"
            label="Dari Tanggal"
            value={dateStart}
            onChange={(value) => patch({ dateStart: value })}
            max={dateEnd}
          />
          <DatePicker
            className="w-full"
            label="Sampai Tanggal"
            value={dateEnd}
            onChange={(value) => patch({ dateEnd: value })}
            min={dateStart}
            max={getTodayWIBWithDaysOffset(365)}
          />
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-100 dark:border-slate-700/60 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <span className="shrink-0 text-[11px] font-bold text-slate-500 dark:text-slate-400">
              Rentang
            </span>
            <ActionButton
              variant="ghost"
              size="sm"
              onClick={() =>
                patch({
                  dateStart: getTodayWIBWithDaysOffset(-7),
                  dateEnd: getTodayWIB(),
                })
              }
            >
              7 Hari
            </ActionButton>
            <ActionButton
              variant="ghost"
              size="sm"
              onClick={() =>
                patch({
                  dateStart: getTodayWIBWithDaysOffset(-30),
                  dateEnd: getTodayWIB(),
                })
              }
            >
              30 Hari
            </ActionButton>
          </div>

          <ActionButton
            block
            className="sm:w-auto"
            onClick={() => void loadData()}
            loading={loading}
            icon={<BarChart3 className="w-4 h-4" />}
          >
            Tampilkan Laporan
          </ActionButton>
        </div>
      </Card>

      {/* ── Statistik ────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatTile
          label="Total Baris"
          value={stats.total}
          tone="blue"
          icon={<CalendarRange className="w-4 h-4" />}
          hint={`${stats.hari} hari terliput`}
        />
        <StatTile
          label="Hadir"
          value={stats.hadir}
          tone="emerald"
          hint={formatMinutes(stats.rataMasuk)}
        />
        <StatTile
          label="Terlambat"
          value={stats.terlambat}
          tone="amber"
          hint={formatMinutes(stats.rataKeluar)}
        />
        <StatTile
          label="Belum Absen Pulang"
          value={stats.tanpaPulang}
          tone="rose"
          hint="Absen pulang belum tercatat"
        />
      </div>

      {/* ── Tabel laporan ────────────────────────────────────────── */}
      <Card
        padded={false}
        className="p-5 sm:p-6 print:shadow-none print:border-0"
      >
        <CardTitle
          action={
            <div className="flex items-center justify-end gap-2 sm:flex-wrap">
              <ActionButton
                variant="ghost"
                size="sm"
                onClick={() => void loadData()}
                loading={loading}
                icon={<RefreshCw className="w-4 h-4" />}
                aria-label="Muat ulang laporan"
                title="Muat ulang"
                className="!p-2 sm:!px-3 sm:!py-1.5"
              >
                <span className="hidden sm:inline">Muat Ulang</span>
              </ActionButton>
              <TombolMenu
                label="Ekspor"
                icon={<Download className="w-4 h-4" />}
                variant="primary"
                disabled={visible.length === 0}
                loading={sibukPdf}
                ariaLabel="Ekspor laporan"
                labelClassName="hidden sm:inline"
                className="!p-2 sm:!px-3 sm:!py-1.5"
                items={[
                  {
                    id: 'excel',
                    label: 'Excel',
                    hint: '.xls · dua lembar (riwayat + rekap) · kolom Jarak bisa dijumlahkan',
                    icon: FileSpreadsheet,
                    onClick: exportExcel,
                  },
                  {
                    id: 'pdf',
                    label: 'PDF',
                    hint: '.pdf · A4 mendatar · teksnya bisa dicari, bukan gambar',
                    icon: FileDown,
                    onClick: () => void exportPdf(),
                  },
                  {
                    id: 'csv',
                    label: 'CSV',
                    hint: '.csv · untuk diimpor ke sistem lain',
                    icon: FileText,
                    onClick: exportCsv,
                  },
                ]}
              />
            </div>
          }
        >
          {activeReport.label}
        </CardTitle>
        {loading ? (
          <SkeletonTable
            columns={
              reportType === 'rekap'
                ? rekapColumns.length
                : riwayatColumns.length
            }
            rows={6}
          />
        ) : visible.length === 0 ? (
          <EmptyState
            message="Belum ada data laporan."
            hint="Ubah rentang tanggal atau jenis laporan, lalu muat ulang."
          />
        ) : reportType === 'rekap' ? (
          <DataTable
            columns={rekapColumns}
            rows={rekap}
            keyOf={(row, index) => `${row.nama}-${row.tanggal}-${index}`}
          />
        ) : (
          <DataTable
            columns={riwayatColumns}
            rows={filtered}
            keyOf={(row, index) => `${row.nama}-${row.waktu}-${index}`}
          />
        )}

        {visible.length > 0 && (
          <p className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700 text-[11px] text-slate-400 dark:text-slate-500 print:hidden">
            Sumber data:{' '}
            <span className="tabular-nums">
              {serverProfile?.gatewayUrl || 'server presensi aktif'}
            </span>{' '}
            · akun {(pegawai?.nip || loginForm.username || '-') ?? '-'}
            {reportType === 'rekap' && ' · rekap dihitung lokal'}
          </p>
        )}
      </Card>
    </div>
  );
}

export default function Laporan() {
  return <BkdLaporan />;
}
