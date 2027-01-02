import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  Shield,
} from 'lucide-react';
import { Pesan } from './bagian';
import { type DataWeb } from './useWebPresensi';

/** Masuk ke situs presensi dengan captcha. */
export function FormMasukWeb({ data }: { data: DataWeb }) {
  const {
    proses,
    tampilDetail,
    sudahLogin,
    hasilImei,
    nip,
    memulihkanSesi,
    nipDiubahManual,
    setNip,
    password,
    passwordDiubahManual,
    setPassword,
    lihatPassword,
    setLihatPassword,
    captcha,
    simpanCaptcha,
    captchaImg,
    loadingCaptcha,
    refreshCaptcha,
    captchaInfo,
    status,
    loadingProses,
    error,
    keluar,
    loadingLogout,
  } = data;
  return (
    <form
      onSubmit={proses}
      className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 sm:p-6 shadow-sm space-y-4"
    >
      <div className="flex items-center gap-2">
        <Shield className="w-4 h-4 text-blue-500" />
        <h2 className="font-semibold text-sm text-slate-800 dark:text-slate-200">
          Login {tampilDetail ? 'e-Presensi' : 'Web Presensi'}
        </h2>
      </div>

      {sudahLogin && (
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/60 sm:flex-row sm:items-center">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-slate-500 dark:text-slate-400" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Berhasil login
            </p>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900/60">
                <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                  Nama
                </p>
                <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">
                  {hasilImei?.profil?.nama || 'Pegawai'}
                </p>
              </div>
              <div className="min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900/60">
                <p className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                  NIP
                </p>
                <p className="break-all text-sm font-medium text-slate-800 dark:text-slate-200">
                  {hasilImei?.profil?.nip || nip.trim() || '—'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {!sudahLogin && !memulihkanSesi && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
                htmlFor="web-nip"
              >
                NIP
              </label>
              <input
                id="web-nip"
                value={nip}
                onChange={(e) => {
                  nipDiubahManual.current = true;
                  setNip(e.target.value.replace(/\s/g, ''));
                }}
                placeholder="NIP 18 digit"
                required
                autoComplete="off"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400 transition"
              />
            </div>
            <div>
              <label
                className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
                htmlFor="web-password"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="web-password"
                  value={password}
                  onChange={(e) => {
                    passwordDiubahManual.current = true;
                    setPassword(e.target.value.replace(/\s/g, ''));
                  }}
                  type={lihatPassword ? 'text' : 'password'}
                  placeholder="Password"
                  required
                  autoComplete="current-password"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-4 pr-11 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400 transition"
                />
                <button
                  type="button"
                  onClick={() => setLihatPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                  tabIndex={-1}
                  aria-label={
                    lihatPassword
                      ? 'Sembunyikan password'
                      : 'Tampilkan password'
                  }
                >
                  {lihatPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto] sm:items-end sm:gap-2">
            <div className="order-2 sm:order-1">
              <label
                className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
                htmlFor="web-captcha"
              >
                Captcha
              </label>
              <input
                id="web-captcha"
                value={captcha}
                onChange={(e) =>
                  simpanCaptcha(e.target.value.replace(/\s/g, ''))
                }
                placeholder="Ketik kode captcha"
                autoComplete="off"
                inputMode="numeric"
                maxLength={6}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400 transition"
              />
            </div>
            <div className="order-1 flex items-center gap-2 sm:order-2">
              <div
                className={`relative h-11 w-[191px] shrink-0 overflow-hidden rounded-none border ${captchaImg ? 'border-black bg-black' : 'border-dashed border-slate-300 bg-white dark:border-slate-600'}`}
                aria-busy={loadingCaptcha}
              >
                {captchaImg && (
                  <img
                    src={captchaImg}
                    alt="Captcha"
                    className="h-full w-full object-contain"
                  />
                )}
                {loadingCaptcha && (
                  <div
                    className="absolute inset-0 animate-pulse bg-slate-200/60 dark:bg-slate-700/50"
                    aria-hidden="true"
                  />
                )}
              </div>
              <button
                type="button"
                onClick={() => void refreshCaptcha()}
                disabled={loadingCaptcha}
                className="h-11 w-11 shrink-0 grow rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-blue-600 hover:border-blue-300 disabled:opacity-40 dark:hover:text-blue-400 transition flex items-center justify-center sm:grow-0 sm:w-11"
                title="Muat ulang captcha"
                aria-label="Muat ulang captcha"
              >
                <RefreshCw
                  className={`w-4 h-4 ${loadingCaptcha ? 'animate-spin' : ''}`}
                />
              </button>
            </div>
          </div>
        </>
      )}

      {!sudahLogin && !memulihkanSesi && captchaInfo && (
        <p className="text-[11px] text-slate-400 dark:text-slate-500 italic">
          {captchaInfo}
        </p>
      )}
      {status && (
        <div className="flex items-center gap-2 text-sm text-blue-600 dark:text-blue-400">
          {memulihkanSesi && !loadingProses ? (
            <RefreshCw className="w-4 h-4 animate-spin" />
          ) : (
            <Loader2 className="w-4 h-4 animate-spin" />
          )}
          {status}
        </div>
      )}
      {error && <Pesan tipe="error">{error}</Pesan>}
      <div className="flex flex-wrap gap-3 pt-1">
        {!sudahLogin && (
          <button
            type="submit"
            disabled={loadingProses || loadingCaptcha || memulihkanSesi}
            className="flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all active:scale-95"
          >
            {loadingProses ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <LogIn className="w-4 h-4" />
            )}
            {loadingProses
              ? 'Memproses...'
              : memulihkanSesi
                ? 'Memulihkan sesi...'
                : 'Login & Ambil Data'}
          </button>
        )}
        {sudahLogin && (
          <button
            type="button"
            onClick={() => void keluar()}
            disabled={loadingLogout}
            className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-5 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors"
          >
            {loadingLogout ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <LogOut className="w-4 h-4" />
            )}
            {loadingLogout ? 'Keluar...' : 'Logout'}
          </button>
        )}
      </div>
    </form>
  );
}
