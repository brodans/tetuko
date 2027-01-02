import { type ServerProfileId } from '../../lib/serverProfiles';
import {
  BKD_MENU_DEFS,
  type AppUserPermissions,
} from '../../lib/appUserManager';
import { PROFILE_LABELS, Toggle, deepClone } from './bagian';

export function ProfileMenuEditor({
  profileId,
  perms,
  onChange,
  disabled,
}: {
  profileId: ServerProfileId;
  perms: AppUserPermissions;
  onChange: (p: AppUserPermissions) => void;
  disabled?: boolean;
}) {
  const allowed = (perms.profiles as any)[profileId] as boolean;
  const menus = BKD_MENU_DEFS;
  const setProfile = (v: boolean) => {
    const next = deepClone(perms);
    (next.profiles as any)[profileId] = v;
    onChange(next);
  };
  const setMenu = (id: string, v: boolean) => {
    if (id === 'tabBeranda') return;
    const next = deepClone(perms);
    (next.menus as any)[profileId][id] = v;
    onChange(next);
  };
  const setAllMenus = (v: boolean) => {
    const next = deepClone(perms);
    for (const m of menus)
      (next.menus as any)[profileId][m.id] = m.id === 'tabBeranda' ? true : v;
    onChange(next);
  };
  return (
    <div
      className={`rounded-2xl border p-3 sm:p-4 space-y-3 ${allowed ? 'border-blue-200 dark:border-blue-800/50 bg-blue-50/40 dark:bg-blue-950/10' : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/30'}`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
            {PROFILE_LABELS[profileId]}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            Akses server & menu BKD
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`text-[11px] font-bold ${allowed ? 'text-blue-700 dark:text-blue-300' : 'text-slate-500'}`}
          >
            {allowed ? 'AKTIF' : 'NONAKTIF'}
          </span>
          <Toggle checked={allowed} onChange={setProfile} disabled={disabled} />
        </div>
      </div>
      {allowed && (
        <div className="space-y-2 pt-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-bold text-slate-500">Menu</span>
            <button
              type="button"
              onClick={() => setAllMenus(true)}
              className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800"
            >
              Semua ON
            </button>
            <button
              type="button"
              onClick={() => setAllMenus(false)}
              className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
            >
              Semua OFF
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {menus.map((m) => {
              const on = (perms.menus as any)[profileId][m.id] !== false;
              const mandatory = m.id === 'tabBeranda';
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => !mandatory && setMenu(m.id, !on)}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-semibold text-left transition-colors ${mandatory ? 'bg-blue-50/70 border-blue-200 dark:bg-blue-950/30 dark:border-blue-900/60 text-blue-700 dark:text-blue-300' : on ? 'bg-white dark:bg-slate-800 border-emerald-200 dark:border-emerald-900/50 text-slate-700 dark:text-slate-200' : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-400'}`}
                >
                  <span className="truncate">{m.label}</span>
                  <span
                    className={`text-[11px] font-bold px-1.5 py-0.5 rounded ${mandatory ? 'bg-blue-100 dark:bg-blue-900/40' : on ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400' : 'bg-slate-100 dark:bg-slate-800'}`}
                  >
                    {mandatory ? 'WAJIB' : on ? 'ON' : 'OFF'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
