import { Building2, Star, Trash2 } from 'lucide-react';
import {
  Badge,
  Card,
  CardTitle,
  EmptyState,
} from '../../components/ui/Surface';
import { KOORD_DESIMAL, type DataLokasi } from './useLokasiAbsen';

/** Titik yang disimpan pengguna. */
export function TitikTersimpan({ data }: { data: DataLokasi }) {
  const {
    milikSaya,
    setKonfirmasiBersihkan,
    terpilih,
    pakai,
    setTerpilih,
    hapus,
  } = data;
  return (
    <Card padded={false} className="p-5 sm:p-6">
      <CardTitle
        action={
          milikSaya.length > 0 ? (
            <button
              type="button"
              onClick={() => setKonfirmasiBersihkan(true)}
              className="text-[11px] font-semibold text-rose-500 hover:text-rose-600 transition-colors"
            >
              Hapus Semua
            </button>
          ) : undefined
        }
      >
        Titik Tersimpan
      </CardTitle>

      {milikSaya.length === 0 ? (
        <EmptyState
          message="Belum ada titik yang Anda buat."
          hint="Klik peta di atas untuk menambah titik, atau pakai salah satu titik kantor di bawah."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {milikSaya.map((item) => {
            const aktif = terpilih === item.id;
            return (
              <div
                key={item.id}
                className={`rounded-2xl border p-4 transition-colors ${
                  item.dipakai
                    ? 'border-violet-300 dark:border-violet-500/50 bg-violet-50/50 dark:bg-violet-500/5'
                    : aktif
                      ? 'border-blue-300 dark:border-blue-500/50 bg-blue-50/50 dark:bg-blue-500/5'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/40'
                }`}
              >
                <div className="flex items-start gap-3 mb-3">
                  <div className="w-9 h-9 rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                      {item.nama}
                    </p>
                    <p className="text-[11px] tabular-nums text-slate-400 dark:text-slate-500 truncate">
                      {item.latitude.toFixed(KOORD_DESIMAL)},{' '}
                      {item.longitude.toFixed(KOORD_DESIMAL)}
                    </p>
                  </div>
                  {item.dipakai && (
                    <Badge tone="violet">
                      <Star className="w-2.5 h-2.5" /> Dipakai
                    </Badge>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {item.dipakai ? (
                    <span className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border border-violet-200 dark:border-violet-500/40 text-violet-700 dark:text-violet-300">
                      Koordinat absen aktif
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => pakai(item.id)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-violet-300 dark:hover:border-violet-500/40 hover:text-violet-600 dark:hover:text-violet-400 transition-colors"
                    >
                      <Star className="w-3 h-3" />
                      Pakai untuk absen
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setTerpilih(aktif ? null : item.id)}
                    className="text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    {aktif ? 'Sembunyikan' : 'Fokus di peta'}
                  </button>
                  <button
                    type="button"
                    onClick={() => hapus(item.id)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                    Hapus
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
