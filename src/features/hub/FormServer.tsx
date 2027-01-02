import {
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogIn,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  deleteServerCreds,
  setActiveServerCred,
} from '../../lib/loginCredsStore';
import { type DataHub } from './useServerHub';

/** Masuk ke server dengan akun tersimpan atau manual. */
export function FormServer({ data }: { data: DataHub }) {
  const {
    submit,
    selectedSavedAccounts,
    canEditServerCreds,
    setNip,
    setPassword,
    setRecoveredImei,
    setError,
    setRecoveryOpen,
    nip,
    selectedSaved,
    selected,
    accountKey,
    refreshSavedForProfile,
    showPass,
    password,
    setShowPass,
    recoveryOpen,
    loading,
    connecting,
    recoveryBusy,
    savedAccountsMap,
    setNeedsCreds,
    resetRecovery,
    profile,
    openRecovery,
  } = data;
  return (
    <form onSubmit={submit} className="space-y-4">
      {selectedSavedAccounts.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/50 p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Akun tersimpan ({selectedSavedAccounts.length})
            </div>
            {canEditServerCreds && (
              <button
                type="button"
                onClick={() => {
                  setNip('');
                  setPassword('');
                  setRecoveredImei(null);
                  setError(null);
                  setRecoveryOpen(false);
                }}
                className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Tambah akun
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {selectedSavedAccounts.map((acc) => {
              const active =
                acc.nip.trim().toLowerCase() ===
                (nip || selectedSaved?.nip || '').trim().toLowerCase();
              return (
                <button
                  key={acc.nip}
                  type="button"
                  onClick={async () => {
                    setNip(acc.nip || '');
                    setPassword(acc.password || '');
                    setError(null);
                    if (selected) {
                      try {
                        await setActiveServerCred(
                          selected,
                          acc.nip,
                          accountKey,
                        );
                      } catch {}
                      await refreshSavedForProfile(selected);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${active ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-50 dark:bg-slate-800/60 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                  title={`Gunakan akun ${acc.nip}`}
                >
                  <span className="truncate max-w-[160px]">{acc.nip}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-1">
          <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
            NIP / Username
          </label>
          <div className="relative">
            <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              value={nip}
              onChange={(e) => canEditServerCreds && setNip(e.target.value)}
              readOnly={!canEditServerCreds}
              className={`w-full rounded-xl border border-slate-200 dark:border-slate-700 pl-9 pr-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-400 dark:focus:border-blue-500 ${canEditServerCreds ? 'bg-white dark:bg-slate-900/70 text-slate-800 dark:text-slate-100' : 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 cursor-not-allowed'}`}
              placeholder={
                canEditServerCreds
                  ? 'Masukkan NIP / username'
                  : 'Ditetapkan admin'
              }
              autoComplete="username"
              inputMode="text"
            />
          </div>
        </div>
        <div className="sm:col-span-1">
          <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
            Password
          </label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type={showPass ? 'text' : 'password'}
              value={password}
              onChange={(e) =>
                canEditServerCreds && setPassword(e.target.value)
              }
              readOnly={!canEditServerCreds}
              className={`w-full rounded-xl border border-slate-200 dark:border-slate-700 pl-9 pr-10 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-400 dark:focus:border-blue-500 ${canEditServerCreds ? 'bg-white dark:bg-slate-900/70 text-slate-800 dark:text-slate-100' : 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 cursor-not-allowed'}`}
              placeholder={
                canEditServerCreds ? 'Masukkan password' : 'Ditetapkan admin'
              }
              autoComplete="current-password"
            />
            <button
              type="button"
              onClick={() => setShowPass((v) => !v)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
              aria-label={
                showPass ? 'Sembunyikan password' : 'Tampilkan password'
              }
            >
              {showPass ? (
                <EyeOff className="w-4 h-4" />
              ) : (
                <Eye className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      </div>

      {!recoveryOpen && (
        <div className="pt-1">
          <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
            <button
              type="submit"
              disabled={loading || connecting || recoveryBusy}
              className="sm:flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold px-4 py-2.5 text-sm transition-colors"
            >
              {loading || connecting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              {loading || connecting
                ? 'Menghubungkan...'
                : selectedSaved?.nip
                  ? 'Masuk'
                  : canEditServerCreds
                    ? 'Simpan & Masuk'
                    : 'Masuk'}
            </button>
            {selectedSaved && canEditServerCreds && (
              <button
                type="button"
                onClick={async () => {
                  if (!selected) return;
                  const targetNip = (nip || selectedSaved.nip || '').trim();
                  await deleteServerCreds(
                    selected,
                    accountKey,
                    targetNip || undefined,
                  );
                  await refreshSavedForProfile(selected);
                  const next = (savedAccountsMap[selected] || []).filter(
                    (a) =>
                      a.nip.trim().toLowerCase() !== targetNip.toLowerCase(),
                  );
                  const active = next[0] || null;
                  setNip(active?.nip || '');
                  setPassword(active?.password || '');
                  setError(null);
                  setNeedsCreds(true);
                  resetRecovery();
                }}
                className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Hapus Akun Ini
              </button>
            )}
            {profile?.mode === 'bkd-rpc' && (
              <button
                type="button"
                onClick={() => void openRecovery()}
                disabled={
                  loading ||
                  connecting ||
                  recoveryBusy ||
                  !nip.trim() ||
                  !password
                }
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/60 px-4 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                Verifikasi Baru
              </button>
            )}
          </div>
        </div>
      )}
    </form>
  );
}
