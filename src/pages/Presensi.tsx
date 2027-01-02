import { Clock, Fingerprint, MapPin, RefreshCw } from 'lucide-react';
import {
  ActionButton,
  Alert,
  Badge,
  Card,
  CardTitle,
  EmptyState,
  PageHeader,
  SkeletonList,
  StatTile,
} from '../components/ui/Surface';
import { FormAbsen } from '../features/presensi/FormAbsen';
import { KonfirmasiAbsen } from '../features/presensi/KonfirmasiAbsen';
import { PilihTitik } from '../features/presensi/PilihTitik';
import { usePresensi } from '../features/presensi/usePresensi';
import { getNowWIBTime } from '../lib/dateFormatter';
import { ABSEN_CHECK_TYPE } from '../lib/presensiContract';
import { isCheckType, jamTampil, labelCheckType } from '../lib/viewModels';

function BkdPresensi() {
  const data = usePresensi();
  const {
    ready,
    pegawai,
    setActivePage,
    today,
    loadData,
    error,
    jamMasukAktif,
    schedule,
    jamPulangAktif,
    koordinatSementara,
    titikPakai,
    koordinat,
    loading,
    history,
  } = data;

  if (!ready || !pegawai) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Presensi"
          icon={<Fingerprint className="w-5 h-5" />}
        />
        <Card>
          <EmptyState
            message="Belum terhubung ke server pusat."
            hint="Masuk dulu lewat Beranda."
          />
          <div className="flex justify-center">
            <ActionButton
              onClick={() => setActivePage('tabBeranda')}
              icon={<Fingerprint className="w-4 h-4" />}
            >
              Ke Beranda
            </ActionButton>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={new Date(`${today}T12:00:00+07:00`).toLocaleDateString('id-ID', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          timeZone: 'Asia/Jakarta',
        })}
        action={
          <ActionButton
            variant="ghost"
            size="sm"
            onClick={() => void loadData()}
            icon={<RefreshCw className="w-4 h-4" />}
            aria-label="Muat ulang presensi"
            title="Muat ulang presensi"
            className="!p-2 sm:!px-3 sm:!py-1.5"
          >
            <span className="hidden sm:inline">Muat Ulang</span>
          </ActionButton>
        }
      />

      {error && <Alert tone="rose">{error}</Alert>}

      {/* ── Status ────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatTile
          label="Absen Datang"
          value={jamMasukAktif ?? '--:--'}
          hint={
            schedule?.jam.jam_masuk
              ? `Jadwal ${schedule.jam.jam_masuk}`
              : 'Jadwal belum tersedia'
          }
          tone={jamMasukAktif ? 'emerald' : 'slate'}
        />
        <StatTile
          label="Absen Pulang"
          value={jamPulangAktif ?? '--:--'}
          hint={
            schedule?.jam.jam_keluar
              ? `Jadwal ${schedule.jam.jam_keluar}`
              : 'Jadwal belum tersedia'
          }
          tone={jamPulangAktif ? 'emerald' : 'slate'}
        />
        <StatTile
          label="Koordinat Dipakai"
          value={
            koordinatSementara
              ? 'Sementara'
              : titikPakai
                ? 'Titik Peta'
                : 'Belum Ada'
          }
          hint={
            koordinat
              ? `${koordinat.latitude.toFixed(5)}, ${koordinat.longitude.toFixed(5)}`
              : 'Pilih titik di Lokasi Absen'
          }
          tone={koordinat ? 'emerald' : 'rose'}
          icon={<MapPin className="w-4 h-4" />}
        />
        <StatTile
          label="Waktu Sekarang"
          value={getNowWIBTime().slice(0, 5)}
          hint="WIB"
          tone="blue"
          icon={<Clock className="w-4 h-4" />}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* ── Panel aksi ──────────────────────────────────────────── */}
        <FormAbsen data={data} />

        {/* ── Riwayat absensi hari ini ─────────────────────────── */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardTitle>Riwayat Absensi Hari Ini</CardTitle>
            {loading ? (
              <SkeletonList rows={4} />
            ) : history.length === 0 ? (
              <EmptyState message="Belum ada riwayat absensi untuk hari ini." />
            ) : (
              <div className="space-y-2">
                {history.map((row, index) => (
                  <div
                    key={`${row.waktu}-${index}`}
                    className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/30 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                        {row.nama || pegawai.nama}
                      </p>
                      <p className="text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                        {jamTampil(row.waktu) ?? '-'} · {row.jarak || '-'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-xs tabular-nums">
                      <Badge
                        tone={
                          isCheckType(row.checktype, ABSEN_CHECK_TYPE.DATANG)
                            ? 'blue'
                            : 'violet'
                        }
                      >
                        {labelCheckType(row.checktype)}
                      </Badge>
                      {row.approval_text && (
                        <Badge tone={row.approval ? 'emerald' : 'amber'}>
                          {row.approval_text}
                        </Badge>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* ── Dialog konfirmasi ───────────────────────────────────── */}
      <KonfirmasiAbsen data={data} />

      {/* ── Peta pemilih koordinat ─────────────────────────────── */}
      <PilihTitik data={data} />
    </div>
  );
}

// Helper function to find matching location in dataLokasi
export default function Presensi() {
  return <BkdPresensi />;
}
