import {
  CheckCircle2,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { type DataHub } from './useServerHub';

/** Atur ulang sandi server lewat kode verifikasi. */
export function PulihkanSandi({ data }: { data: DataHub }) {
  const {
    recoveryOpen,
    profile,
    submitRecovery,
    captchaUrl,
    captchaLoading,
    loadCaptcha,
    recoveryBusy,
    captchaText,
    setCaptchaText,
    captchaInfo,
    recoveredImei,
    connecting,
    loading,
    setRecoveryOpen,
    setRecoveredImei,
    setError,
  } = data;
  return (
    <>
      {recoveryOpen && profile?.mode === 'bkd-rpc' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/30 p-3 sm:p-4 space-y-3">
          <form onSubmit={submitRecovery} className="space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center gap-3">
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100 shrink-0">
                <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                Verifikasi Baru
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2 lg:gap-3 flex-1 min-w-0">
                <div className="flex items-center gap-2 shrink-0">
                  <div
                    className={`relative h-11 w-[191px] shrink-0 overflow-hidden rounded-xl border ${captchaUrl ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900' : 'border-dashed border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'}`}
                  >
                    {captchaUrl ? (
                      <img
                        src={captchaUrl}
                        alt="Captcha"
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center text-[11px] text-slate-400">
                        Captcha
                      </div>
                    )}
                    {captchaLoading && (
                      <div
                        className="absolute inset-0 bg-slate-200/40 dark:bg-slate-700/30 animate-pulse"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadCaptcha()}
                    disabled={captchaLoading || recoveryBusy}
                    className="h-11 w-11 shrink-0 inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 hover:text-blue-600 hover:border-blue-300 dark:hover:text-blue-400 disabled:opacity-50 transition-colors"
                    title="Muat ulang captcha"
                    aria-label="Muat ulang captcha"
                  >
                    <RefreshCw
                      className={`w-4 h-4 ${captchaLoading ? 'animate-spin' : ''}`}
                    />
                  </button>
                </div>

                <div className="flex-1 min-w-0">
                  <input
                    value={captchaText}
                    onChange={(e) =>
                      setCaptchaText(e.target.value.replace(/\s/g, ''))
                    }
                    className="w-full h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 text-sm text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500/25 focus:border-blue-400 dark:focus:border-blue-500 tracking-[0.12em]"
                    placeholder="Kode captcha"
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    maxLength={8}
                    aria-label="Kode Captcha"
                  />
                </div>
              </div>
            </div>

            {(captchaInfo || recoveredImei) && (
              <div className="flex flex-wrap items-center gap-2">
                {captchaInfo && (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {captchaInfo}
                  </span>
                )}
                {recoveredImei && (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800/40 bg-emerald-50 dark:bg-emerald-950/20 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" /> IMEI tersimpan
                  </span>
                )}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="submit"
                disabled={
                  recoveryBusy || captchaLoading || connecting || loading
                }
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold py-2.5 text-sm transition-colors"
              >
                {recoveryBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <KeyRound className="w-4 h-4" />
                )}
                {recoveryBusy ? 'Memverifikasi...' : 'Verifikasi & Masuk'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setRecoveryOpen(false);
                  setRecoveredImei(null);
                  setError(null);
                }}
                disabled={recoveryBusy}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
              >
                Tutup
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
