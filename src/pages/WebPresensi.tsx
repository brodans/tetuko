import PetaAbsen from '../components/peta';
import { Modal } from '../components/ui/Modal';
import { Pesan } from '../features/web/bagian';
import { FormMasukWeb } from '../features/web/FormMasukWeb';
import { TabDetail } from '../features/web/TabDetail';
import { TabImei } from '../features/web/TabImei';
import { TabKehadiran } from '../features/web/TabKehadiran';
import { TabPerizinan } from '../features/web/TabPerizinan';
import { useWebPresensi } from '../features/web/useWebPresensi';
import { ViewerBerkas } from '../features/web/ViewerBerkas';

export default function WebPresensi() {
  const data = useWebPresensi();
  const {
    sudahLogin,
    DAFTAR_TAB,
    setTab,
    tab,
    peta,
    setPeta,
    titikPeta,
    berkas,
    tutupBerkas,
  } = data;

  return (
    <div className="space-y-6">
      <FormMasukWeb data={data} />

      {sudahLogin && (
        <div className="space-y-4">
          <div className="flex gap-1 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1.5 shadow-sm">
            {DAFTAR_TAB.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-all sm:flex-none ${tab === t.id ? 'bg-blue-600 text-white' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800'}`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="hidden sm:inline">{t.label}</span>
                </button>
              );
            })}
          </div>

          <TabImei data={data} />

          <TabKehadiran data={data} />

          <TabDetail data={data} />

          <TabPerizinan data={data} />
        </div>
      )}

      {peta && (
        <Modal
          open
          onClose={() => setPeta(null)}
          title="Lokasi Presensi"
          flush={titikPeta.length > 0}
        >
          {titikPeta.length > 0 ? (
            <>
              <div className="px-5 pb-3">
                <p className="text-sm font-semibold">{peta.judul}</p>
                {peta.alamat && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {peta.alamat}
                  </p>
                )}
              </div>
              <PetaAbsen
                titik={titikPeta}
                fokus={{ id: 'presensi' }}
                className="h-[min(60dvh,420px)]"
              />
            </>
          ) : (
            <Pesan tipe={peta.err ? 'error' : 'info'}>
              {peta.err || 'Koordinat tidak tersedia.'}
            </Pesan>
          )}
        </Modal>
      )}
      {berkas && <ViewerBerkas berkas={berkas} onTutup={tutupBerkas} />}
    </div>
  );
}
