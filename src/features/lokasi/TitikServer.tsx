import { Building2, Star } from 'lucide-react';
import {
  Card,
  CardTitle,
  EmptyState,
  SkeletonList,
} from '../../components/ui/Surface';
import { checkGeofence } from '../../lib/geo';
import { Cell } from './Cell';
import { KOORD_DESIMAL, type DataLokasi } from './useLokasiAbsen';

/** Titik resmi dari server. */
export function TitikServer({ data }: { data: DataLokasi }) {
  const {
    loading,
    locations,
    titikAbsen,
    setTerpilih,
    terpilih,
    pakaiTitikServer,
  } = data;
  return (
    <Card padded={false} className="p-5 sm:p-6">
      <CardTitle>Titik Kantor dari Server</CardTitle>

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <SkeletonList rows={2} />
          <SkeletonList rows={2} />
        </div>
      ) : locations.length === 0 ? (
        <EmptyState
          message="Belum ada titik absen terdaftar."
          hint="Hubungkan akun ke server pusat lewat halaman Beranda."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {locations.map((location) => {
            const fence = checkGeofence(
              titikAbsen?.latitude ?? null,
              titikAbsen?.longitude ?? null,
              location.latitude,
              location.longitude,
              location.radius,
            );
            return (
              <div
                key={String(location.id)}
                className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/40 p-4"
              >
                <div className="flex items-start gap-3 mb-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                      {location.nama ||
                        location.satuanKerja ||
                        `Lokasi ${location.id}`}
                    </p>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                      {location.satuanKerja || `id: ${location.id}`}
                    </p>
                  </div>
                </div>

                <dl className="grid grid-cols-2 gap-2 text-xs">
                  <Cell
                    label="Latitude"
                    value={location.latitude?.toFixed(KOORD_DESIMAL) ?? '-'}
                    mono
                  />
                  <Cell
                    label="Longitude"
                    value={location.longitude?.toFixed(KOORD_DESIMAL) ?? '-'}
                    mono
                  />
                  <Cell label="Radius" value={`${fence.radius} m`} />
                  <Cell
                    label="Jarak dari koordinat"
                    value={
                      fence.distance === null
                        ? '-'
                        : `${Math.round(fence.distance).toLocaleString('id-ID')} m`
                    }
                    mono
                  />
                </dl>

                <div className="flex flex-wrap gap-2 mt-3">
                  <button
                    type="button"
                    onClick={() =>
                      setTerpilih(
                        terpilih === `server-${location.id}`
                          ? null
                          : `server-${location.id}`,
                      )
                    }
                    className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    {terpilih === `server-${location.id}`
                      ? 'Sembunyikan'
                      : 'Fokus di peta'}
                  </button>
                  {location.latitude !== null &&
                    location.longitude !== null && (
                      <button
                        type="button"
                        onClick={() => pakaiTitikServer(location)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition-colors"
                      >
                        <Star className="w-3 h-3" />
                        Pakai untuk absen
                      </button>
                    )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
