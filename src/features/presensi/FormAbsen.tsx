import { Fingerprint, MapPin } from 'lucide-react';
import Dropdown from '../../components/ui/Dropdown';
import {
  ActionButton,
  Alert,
  Card,
  CardTitle,
  Checkbox,
  Field,
  Input,
} from '../../components/ui/Surface';
import { setTitikAktif } from '../../lib/lokasiTersimpan';
import {
  CHECK_TYPES,
  TIPE_IJIN_OPTIONS,
  type DataPresensi,
} from './usePresensi';

/** Formulir kirim absen. */
export function FormAbsen({ data }: { data: DataPresensi }) {
  const {
    titikPakai,
    username,
    setKoordinatSementara,
    setTitikSaya,
    segarkanTitik,
    setDialogAbsenOpen,
    toast,
    titikSaya,
    koordinatSementara,
    activeLocation,
    setDrafPeta,
    setPilihOpen,
    geofence,
    koordinat,
    workCodeId,
    setWorkCodeId,
    workCodes,
    setCheckType,
    checkType,
    isWfh,
    hariWfh,
    setIsWfh,
    kirimIjin,
    setKirimIjin,
    typeIjin,
    setTypeIjin,
    keterangan,
    setKeterangan,
    handleAbsen,
  } = data;
  return (
    <Card className="lg:col-span-3">
      <CardTitle>Kirim Absensi</CardTitle>

      <div className="space-y-4">
        {/* ── Koordinat absen ──────────────────────────────────
                Ini yang menggantikan GPS. Titik yang dipilih di sini
                dikirim apa adanya sebagai `last_latlong` ke server saat absen. */}
        <Field label="Koordinat Absen">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <Dropdown
                  value={titikPakai?.id ?? ''}
                  onChange={(value) => {
                    void setTitikAktif(username, value)
                      .then(() => {
                        setKoordinatSementara(null);
                        setTitikSaya((prev) =>
                          prev.map((item) => ({
                            ...item,
                            dipakai: item.id === value,
                          })),
                        );
                        segarkanTitik();
                        setDialogAbsenOpen(false);
                      })
                      .catch(() => toast.error('Titik gagal diaktifkan.'));
                  }}
                  opsi={
                    titikSaya.length === 0
                      ? [
                          {
                            value: '',
                            label: 'Belum ada titik',
                            disabled: true,
                          },
                        ]
                      : titikSaya.map((item) => ({
                          value: item.id,
                          label: item.nama,
                          hint: `${item.latitude.toFixed(5)}, ${item.longitude.toFixed(5)}`,
                        }))
                  }
                  placeholder="— Belum ada titik —"
                  disabled={titikSaya.length === 0}
                  aria-label="Titik absen"
                />
              </div>
              <ActionButton
                variant="secondary"
                onClick={() => {
                  const awal =
                    koordinatSementara ??
                    (titikPakai
                      ? {
                          latitude: titikPakai.latitude,
                          longitude: titikPakai.longitude,
                        }
                      : activeLocation?.latitude != null &&
                          activeLocation.longitude != null
                        ? {
                            latitude: activeLocation.latitude,
                            longitude: activeLocation.longitude,
                          }
                        : null);
                  setDrafPeta(awal);
                  setPilihOpen(true);
                }}
                icon={<MapPin className="w-4 h-4" />}
              >
                Pilih di Peta
              </ActionButton>
            </div>
            {koordinatSementara && (
              <button
                type="button"
                onClick={() => setKoordinatSementara(null)}
                className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
              >
                Kembali ke titik tersimpan
              </button>
            )}

            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40 p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">
                  Jarak ke titik server
                </span>
                <span
                  className={`font-semibold ${
                    geofence.distance === null
                      ? 'text-slate-400 dark:text-slate-500'
                      : geofence.withinRadius
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {geofence.distance === null
                    ? '—'
                    : `${Math.round(geofence.distance).toLocaleString('id-ID')} m`}
                </span>
              </div>
              {koordinat && !geofence.withinRadius && (
                <p className="text-amber-600 dark:text-amber-400">
                  Di luar radius {geofence.radius} m; keputusan tetap ditentukan
                  server.
                </p>
              )}
            </div>
          </div>
        </Field>

        <Field label="Work Code">
          <Dropdown
            value={workCodeId}
            onChange={(value) => {
              setWorkCodeId(value);
              setDialogAbsenOpen(false);
            }}
            opsi={[
              { value: '', label: '— Pilih work code —', disabled: true },
              ...workCodes.map((code) => {
                const jam = code.jam;
                const potong = (v?: string) =>
                  v && v.length >= 5 ? v.slice(0, 5) : '--:--';
                // Work code EVENT bisa punya batas kosong; tampilkan
                // "—" daripada "--:--" yang terbaca seperti error.
                return {
                  value: String(code.id),
                  label: code.nama,
                  hint: `${potong(jam.jam_masuk)} – ${potong(jam.jam_keluar)} · buka ${potong(
                    jam.jam_masuk_awal,
                  )} · tutup ${potong(jam.jam_keluar_akhir)}`,
                };
              }),
            ]}
            placeholder="— Pilih work code —"
            disabled={workCodes.length === 0}
            searchable
            aria-label="Work code"
          />
        </Field>

        <Field label="Jenis Absensi">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {CHECK_TYPES.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => {
                  setCheckType(item.value);
                  setDialogAbsenOpen(false);
                }}
                className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                  checkType === item.value
                    ? 'border-blue-500 bg-blue-50 dark:bg-blue-500/10'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span className="block text-xs font-bold text-slate-800 dark:text-slate-100">
                  {item.label}
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                  {item.hint}
                </span>
              </button>
            ))}
          </div>
        </Field>

        <Field label="Mode Kerja">
          <Checkbox
            checked={isWfh}
            disabled={!hariWfh}
            onChange={(checked) => {
              setIsWfh(checked);
              setDialogAbsenOpen(false);
            }}
            label="Absen dari rumah (WFH)"
          />
        </Field>

        <Field label="Serta Pengajuan Izin">
          <Checkbox
            checked={kirimIjin}
            onChange={(checked) => {
              setKirimIjin(checked);
              setDialogAbsenOpen(false);
            }}
            label="Kirim izin bersama absensi ini"
          />
        </Field>

        {kirimIjin && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Tipe Izin" className="sm:col-span-1">
              <Dropdown
                value={typeIjin}
                onChange={(value) => {
                  setTypeIjin(value);
                  setDialogAbsenOpen(false);
                }}
                opsi={TIPE_IJIN_OPTIONS.map(([value, label]) => ({
                  value,
                  label: `${value} — ${label}`,
                }))}
                aria-label="Tipe izin"
              />
            </Field>
            <Field label="Keterangan" className="sm:col-span-2">
              <Input
                value={keterangan}
                onChange={(event) =>
                  setKeterangan(event.target.value.slice(0, 255))
                }
                placeholder="Alasan singkat izin hari ini"
              />
            </Field>
          </div>
        )}

        {!koordinat ? (
          <Alert tone="rose">
            Pilih titik absen di peta sebelum melakukan absensi.
          </Alert>
        ) : null}

        <div className="space-y-2.5">
          <ActionButton
            block
            size="md"
            disabled={!workCodeId || !koordinat}
            onClick={handleAbsen}
            icon={<Fingerprint className="w-5 h-5" />}
          >
            Absen
          </ActionButton>
        </div>
      </div>
    </Card>
  );
}
