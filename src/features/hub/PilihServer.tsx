import { CheckCircle2, ChevronRight, Server } from 'lucide-react';
import { loadServerCreds } from '../../lib/loginCredsStore';
import { type ServerProfileId } from '../../lib/serverProfiles';
import { type DataHub } from './useServerHub';

/** Daftar server yang boleh dipakai akun ini. */
export function PilihServer({ data }: { data: DataHub }) {
  const {
    visibleProfiles,
    savedMap,
    setError,
    accountKey,
    setSavedMap,
    canEditServerCreds,
    setSelected,
    setNeedsCreds,
    doLogin,
  } = data;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-4xl mx-auto">
        {visibleProfiles.map((p) => {
          const saved = savedMap[p.id];
          return (
            <button
              key={p.id}
              type="button"
              onClick={async () => {
                setError(null);
                const saved =
                  savedMap[p.id] ??
                  (await loadServerCreds(p.id as ServerProfileId, accountKey));
                setSavedMap((prev) => ({
                  ...prev,
                  [p.id]: saved,
                }));
                if (!canEditServerCreds && saved?.nip && saved?.password) {
                  // langsung masuk memakai kredensial yang ditetapkan admin
                  setSelected(p.id as ServerProfileId);
                  setNeedsCreds(true);
                  void doLogin(
                    p.id as ServerProfileId,
                    {
                      nip: saved.nip,
                      password: saved.password,
                      imei: saved.imei,
                    },
                    {
                      showErrors: true,
                      connectingUi: true,
                      allowRecovery: true,
                    },
                  );
                  return;
                }
                setSelected(p.id as ServerProfileId);
              }}
              className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-left transition-all hover:border-blue-300 hover:shadow-xl dark:border-slate-700 dark:bg-slate-800/60 dark:hover:border-blue-500/70"
            >
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-300">
                <Server className="h-[22px] w-[22px]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold leading-snug text-slate-900 dark:text-slate-100">
                  {p.nama}
                </span>
                <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                  {p.label}
                </span>
                {saved?.nip ? (
                  <span className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {saved.nip}
                      {!canEditServerCreds ? ' (dikunci admin)' : ''}
                    </span>
                  </span>
                ) : (
                  <span className="mt-1.5 block text-xs text-slate-500 dark:text-slate-400">
                    Belum ada akun tersimpan
                  </span>
                )}
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5" />
            </button>
          );
        })}
      </div>
      {visibleProfiles.length === 0 && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900/40 bg-amber-50 dark:bg-amber-950/20 px-4 py-3 text-xs text-amber-700 dark:text-amber-300">
          Akun Anda belum memiliki akses ke server presensi mana pun. Hubungi
          administrator.
        </div>
      )}
    </div>
  );
}
