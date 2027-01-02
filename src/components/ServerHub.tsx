import { ArrowLeft, LogOut, Server, Settings, Zap } from 'lucide-react';
import { FormServer } from '../features/hub/FormServer';
import { PilihServer } from '../features/hub/PilihServer';
import { PulihkanSandi } from '../features/hub/PulihkanSandi';
import {
  Props,
  TOMBOL_BILAH,
  useServerHub,
} from '../features/hub/useServerHub';
import BannerPembaruan from '../features/update/BannerPembaruan';
import { APP_LOGO } from '../lib/appIdentity';
import { AUTOMATION_AVAILABLE } from '../lib/deployMode';
import AppAccountManagementModal from './AppAccountManagementModal';
import ServerHubPresetManager from './ServerHubPresetManager';
import TombolTema from './ui/TombolTema';

export default function ServerHub(props: Props) {
  const data = useServerHub(props);
  const {
    appSession,
    isDarkMode,
    toggleDarkMode,
    isAppAdmin,
    setShowManage,
    pembaruan,
    onAppLogout,
    hubTab,
    setHubTab,
    accountKey,
    selected,
    connecting,
    needsCreds,
    recoveryOpen,
    setSelected,
    setError,
    setConnecting,
    setNeedsCreds,
    resetRecovery,
    profile,
    error,
    selectedSaved,
    canEditServerCreds,
    isDesktopTauri,
    autostartOn,
    toggleAutostart,
    autostartBusy,
    showManage,
  } = data;

  return (
    <div className="hub font-sans">
      <div
        className="relative mx-auto flex min-h-full w-full max-w-4xl flex-col px-4 sm:px-8"
        style={{
          paddingTop: 'var(--poni-atas)',
          paddingBottom: 'var(--poni-bawah)',
        }}
      >
        <header className="flex items-center gap-3 py-4">
          <img
            src={APP_LOGO}
            alt=""
            className="h-11 w-11 shrink-0 object-contain"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-extrabold tracking-wide text-[#102f58] dark:text-white">
              TETUKO
            </p>
            {appSession && (
              <p className="truncate text-xs text-[#53719a] dark:text-slate-400">
                {appSession.user?.displayName ||
                  appSession.user?.username ||
                  'admin'}{' '}
                · {appSession.role === 'admin' ? 'Admin' : 'Pengguna'}
              </p>
            )}
          </div>
          <TombolTema isDarkMode={isDarkMode} onToggle={toggleDarkMode} />
          {isAppAdmin && (
            <button
              type="button"
              onClick={() => setShowManage(true)}
              className={TOMBOL_BILAH}
              title="Manajemen akun dan pengaturan"
              aria-label="Manajemen"
            >
              <Settings className="h-[18px] w-[18px]" />{' '}
              <span className="hidden sm:inline">Manajemen</span>
              {pembaruan.info?.hasUpdate && (
                <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-slate-900" />
              )}
            </button>
          )}
          {onAppLogout && (
            <button
              type="button"
              onClick={onAppLogout}
              className={TOMBOL_BILAH}
              title="Keluar dari aplikasi"
              aria-label="Keluar"
            >
              <LogOut className="h-[18px] w-[18px]" />{' '}
              <span className="hidden sm:inline">Keluar</span>
            </button>
          )}
        </header>

        <div className="my-auto w-full py-4 sm:py-8">
          <div className="mb-5">
            <h1 className="text-2xl font-bold tracking-tight text-[#102f58] dark:text-white sm:text-[30px]">
              {hubTab === 'preset'
                ? 'Preset Presensi'
                : 'Pilih Server Presensi'}
            </h1>
          </div>
          <div className="rounded-3xl border border-white/90 bg-white/95 p-4 shadow-xl dark:border-slate-700/80 dark:bg-slate-900/95 sm:p-6">
            <div>
              <BannerPembaruan />
              {AUTOMATION_AVAILABLE && (
                <div className="mb-4 flex items-center gap-1 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-100/70 dark:bg-slate-800/50 p-1">
                  <button
                    type="button"
                    onClick={() => setHubTab('server')}
                    className={`flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${hubTab === 'server' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm border border-slate-200 dark:border-slate-700' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'}`}
                  >
                    <Server className="w-4 h-4" /> Server
                  </button>
                  <button
                    type="button"
                    onClick={() => setHubTab('preset')}
                    className={`flex-1 inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${hubTab === 'preset' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm border border-slate-200 dark:border-slate-700' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'}`}
                  >
                    <Zap className="w-4 h-4" /> Preset
                  </button>
                </div>
              )}

              {AUTOMATION_AVAILABLE && (
                <div className={hubTab === 'preset' ? '' : 'hidden'}>
                  <ServerHubPresetManager accountKey={accountKey} />
                </div>
              )}
              {hubTab !== 'preset' &&
                (!selected ? (
                  <PilihServer data={data} />
                ) : connecting && !needsCreds && !recoveryOpen ? (
                  <div className="space-y-4">
                    <button
                      type="button"
                      onClick={() => {
                        setSelected(null);
                        setError(null);
                        setConnecting(false);
                        setNeedsCreds(false);
                        resetRecovery();
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke pilihan
                      server
                    </button>
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-700/70 bg-slate-50/80 dark:bg-slate-800/40 px-6 py-8 text-center">
                      <div className="mx-auto mb-4 h-10 w-10 rounded-full border-[3px] border-slate-200 dark:border-slate-700 border-t-blue-600 dark:border-t-blue-500 animate-spin" />
                      <div className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                        Menghubungkan ke {profile?.nama}
                      </div>
                      <div className="mt-1 flex items-center justify-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                        <span>Login otomatis ke server presensi</span>
                        <span className="inline-flex w-4 justify-start">
                          <span className="animate-pulse">...</span>
                        </span>
                      </div>
                      {error && (
                        <div className="mt-4 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50 dark:bg-rose-950/20 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 whitespace-pre-wrap text-left">
                          {error}
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setSelected(null);
                          setError(null);
                          setConnecting(false);
                          resetRecovery();
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke pilihan
                        server
                      </button>
                    </div>

                    <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/40 px-4 py-3 flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-100 dark:border-blue-800/40 shrink-0">
                        <Server className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-800 dark:text-slate-100 leading-snug">
                          {profile?.nama}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {profile?.label}
                          {selectedSaved?.nip
                            ? ` • kredensial tersimpan (${selectedSaved.nip})${!canEditServerCreds ? ' • dikunci admin' : ''}`
                            : canEditServerCreds
                              ? ' • masuk sekali untuk simpan otomatis'
                              : ' • kredensial ditetapkan admin'}
                        </div>
                      </div>
                    </div>

                    {error && (
                      <div className="rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50 dark:bg-rose-950/20 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 whitespace-pre-wrap">
                        {typeof error === 'string'
                          ? error
                          : (() => {
                              try {
                                return JSON.stringify(error);
                              } catch {
                                return 'Terjadi kesalahan saat login.';
                              }
                            })()}
                      </div>
                    )}

                    <FormServer data={data} />

                    <PulihkanSandi data={data} />
                  </div>
                ))}
            </div>
          </div>
          {isDesktopTauri && (
            <button
              type="button"
              role="switch"
              aria-checked={autostartOn}
              onClick={() => void toggleAutostart()}
              disabled={autostartBusy}
              className="mt-4 flex w-full items-center gap-4 rounded-2xl border border-white/90 bg-white/80 px-5 py-4 text-left dark:border-slate-700/80 dark:bg-slate-900/80 disabled:opacity-60"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Mulai saat komputer menyala
                </span>
                <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">
                  TETUKO berjalan di tray agar jadwal otomatis tetap aktif.
                </span>
              </span>
              <span
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${autostartOn ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-600'}`}
              >
                <span
                  className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${autostartOn ? 'translate-x-5' : ''}`}
                />
              </span>
            </button>
          )}
        </div>
      </div>
      {showManage && isAppAdmin && (
        <AppAccountManagementModal
          onClose={() => {
            setShowManage(false);
          }}
        />
      )}
    </div>
  );
}
