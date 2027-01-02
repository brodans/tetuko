import { Plus, X } from 'lucide-react';
import PetaAbsen from '../../components/peta';
import {
  ActionButton,
  Badge,
  Card,
  CardTitle,
  Field,
  Input,
  Skeleton,
} from '../../components/ui/Surface';
import { type DataLokasi } from './useLokasiAbsen';

/** Peta dan formulir titik baru. */
export function KartuPeta({ data }: { data: DataLokasi }) {
  const {
    titikAbsen,
    loading,
    locations,
    titikPeta,
    draf,
    geserTitik,
    mulaiDraf,
    setTerpilih,
    terpilih,
    fokusAwal,
    setDraf,
    simpanDraf,
  } = data;
  return (
    <Card>
      <CardTitle
        action={
          <Badge tone={titikAbsen ? 'emerald' : 'slate'}>
            {titikAbsen
              ? `Dipakai: ${titikAbsen.nama}`
              : 'Belum ada titik dipakai'}
          </Badge>
        }
      >
        Ketuk peta untuk menambah titik
      </CardTitle>

      {loading && locations.length === 0 ? (
        <Skeleton className="h-[min(56dvh,480px)] w-full rounded-2xl" />
      ) : (
        <div className="h-[min(56dvh,480px)] w-full">
          <PetaAbsen
            titik={titikPeta}
            draggableId={draf ? '__draf__' : null}
            onGeser={geserTitik}
            onKlikPeta={(koordinat) => mulaiDraf(koordinat)}
            onPilih={setTerpilih}
            fokus={
              terpilih === '__draf__'
                ? { id: '__draf__' }
                : terpilih
                  ? { id: terpilih }
                  : fokusAwal
            }
            className="h-full rounded-2xl border border-slate-200 dark:border-slate-700"
          />
        </div>
      )}

      {draf && (
        <div className="mt-4 p-4 rounded-2xl border border-blue-200 dark:border-blue-500/40 bg-blue-50/50 dark:bg-blue-500/5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Lokasi Baru
            </p>
            <button
              type="button"
              onClick={() => {
                setDraf(null);
                setTerpilih(null);
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              aria-label="Batal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Nama" className="sm:col-span-3">
              <Input
                value={draf.nama}
                onChange={(event) =>
                  setDraf((prev) =>
                    prev
                      ? { ...prev, nama: event.target.value.slice(0, 60) }
                      : prev,
                  )
                }
                placeholder="mis. Lobby Kantor, Gerbang Timur, Area Parkir"
              />
            </Field>
            <Field label="Latitude">
              <Input
                value={draf.latitude}
                onChange={(event) =>
                  setDraf((prev) =>
                    prev ? { ...prev, latitude: event.target.value } : prev,
                  )
                }
                className="tabular-nums"
                inputMode="decimal"
              />
            </Field>
            <Field label="Longitude">
              <Input
                value={draf.longitude}
                onChange={(event) =>
                  setDraf((prev) =>
                    prev ? { ...prev, longitude: event.target.value } : prev,
                  )
                }
                className="tabular-nums"
                inputMode="decimal"
              />
            </Field>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Geser penanda di peta untuk menyetel titik, lalu simpan.
          </p>

          <div className="flex flex-wrap gap-2">
            <ActionButton
              onClick={simpanDraf}
              icon={<Plus className="w-4 h-4" />}
            >
              Simpan Titik
            </ActionButton>
            <ActionButton
              variant="ghost"
              onClick={() => {
                setDraf(null);
                setTerpilih(null);
              }}
            >
              Batal
            </ActionButton>
          </div>
        </div>
      )}
    </Card>
  );
}
