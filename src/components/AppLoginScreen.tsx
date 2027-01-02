import React, { useEffect, useReducer, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  Lock,
  MapPin,
  ShieldAlert,
  User,
} from 'lucide-react';
import {
  verifyAdminCredentials,
  verifyAppUserPassword,
  sanitizeStr,
  DEFAULT_ADMIN_APP_PERMISSIONS,
} from '../lib/appUserManager';
import type { AppUserSafe, AppUserPermissions } from '../lib/appUserManager';
import { createAdminAppUser, saveAppAuthSession } from '../lib/appAuthSession';
import { APP_LOGO, APP_VERSION } from '../lib/appIdentity';
import { AUTOMATION_AVAILABLE } from '../lib/deployMode';
import LatarMasuk from './ui/LatarMasuk';
import TombolTema from './ui/TombolTema';
import { isTauriRuntime } from '../lib/nativeAutomation';
import {
  loadRememberedAppLogin,
  saveRememberedAppLogin,
} from '../lib/rememberAppLogin';

interface Props {
  onLogin: () => void;
  isDarkMode: boolean;
  toggleDarkMode: () => void;
}

const FITUR = [
  [MapPin, 'Presensi multi server'],
  ...(AUTOMATION_AVAILABLE
    ? [[CalendarClock, 'Jadwal otomatis'] as const]
    : []),
  [FileText, 'Laporan PDF & Excel'],
] as const;

const MAX_ATTEMPTS = 5;
const COOLDOWN_MS = 5 * 60 * 1000;
const MAX_USERNAME_LEN = 32;
const MAX_PASSWORD_LEN = 128;
const MIN_AUTH_DELAY_MS = 800;
const LS_ATTEMPTS = 'tetuko_login_attempts';
const LS_COOLDOWN = 'tetuko_cooldown_until';

type AuthStatus = 'IDLE' | 'AUTHENTICATING' | 'LOCKED' | 'SUCCESS';
interface AuthState {
  status: AuthStatus;
  username: string;
  pin: string;
  attempts: number;
  cooldownUntil: number | null;
  errorMessage: string | null;
}
type AuthAction =
  | { type: 'SET_USERNAME'; payload: string }
  | { type: 'SET_PIN'; payload: string }
  | { type: 'START_AUTH' }
  | { type: 'AUTH_SUCCESS' }
  | {
      type: 'AUTH_FAILED';
      payload: { attempts: number; cooldownUntil?: number; errorMsg: string };
    }
  | { type: 'UPDATE_COOLDOWN'; payload: number | null };

function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'SET_USERNAME':
      return {
        ...state,
        username: action.payload.substring(0, MAX_USERNAME_LEN),
      };
    case 'SET_PIN':
      return { ...state, pin: action.payload.substring(0, MAX_PASSWORD_LEN) };
    case 'START_AUTH':
      return { ...state, status: 'AUTHENTICATING', errorMessage: null };
    case 'AUTH_SUCCESS':
      return { ...state, status: 'SUCCESS', pin: '', errorMessage: null };
    case 'AUTH_FAILED':
      return {
        ...state,
        status: action.payload.cooldownUntil ? 'LOCKED' : 'IDLE',
        attempts: action.payload.attempts,
        cooldownUntil: action.payload.cooldownUntil ?? state.cooldownUntil,
        errorMessage: action.payload.errorMsg,
        pin: '',
      };
    case 'UPDATE_COOLDOWN':
      return {
        ...state,
        cooldownUntil: action.payload,
        status:
          action.payload && action.payload > Date.now() ? 'LOCKED' : 'IDLE',
      };
    default:
      return state;
  }
}

function sanitizeUsername(val: string): string {
  return sanitizeStr(val, MAX_USERNAME_LEN).toLowerCase().replace(/\s/g, '');
}
function sanitizePassword(val: string): string {
  // eslint-disable-next-line no-control-regex -- sengaja menghapus karakter kontrol dari input password
  return val.replace(/[\x00-\x1F\x7F]/g, '').substring(0, MAX_PASSWORD_LEN);
}

export default function AppLoginScreen({
  onLogin,
  isDarkMode,
  toggleDarkMode,
}: Props) {
  const [state, dispatch] = useReducer(authReducer, {
    status: 'IDLE',
    username: '',
    pin: '',
    attempts: 0,
    cooldownUntil: null,
    errorMessage: null,
  });
  const [showPin, setShowPin] = useState(false);
  const [timeLeft, setTimeLeft] = useState(0);
  const authInFlight = useRef(false);
  const autoLoginTried = useRef(false);
  const loginViewportRef = useRef<HTMLDivElement>(null);

  // Ikuti area yang benar-benar terlihat agar kolom isian tidak tertutup keyboard.
  useEffect(() => {
    const viewport = window.visualViewport;
    const sesuaikan = () => {
      const halaman = loginViewportRef.current;
      if (!halaman) return;
      halaman.style.top = `${viewport?.offsetTop ?? 0}px`;
      halaman.style.height = `${viewport?.height ?? window.innerHeight}px`;
    };
    sesuaikan();
    viewport?.addEventListener('resize', sesuaikan);
    viewport?.addEventListener('scroll', sesuaikan);
    window.addEventListener('resize', sesuaikan);
    return () => {
      viewport?.removeEventListener('resize', sesuaikan);
      viewport?.removeEventListener('scroll', sesuaikan);
      window.removeEventListener('resize', sesuaikan);
    };
  }, []);

  useEffect(() => {
    if (!isTauriRuntime()) return;
    const remembered = loadRememberedAppLogin();
    if (remembered) {
      dispatch({ type: 'SET_USERNAME', payload: remembered.username });
      dispatch({ type: 'SET_PIN', payload: remembered.password });
    }
  }, []);

  useEffect(() => {
    try {
      const savedAttempts = parseInt(
        localStorage.getItem(LS_ATTEMPTS) || '0',
        10,
      );
      const savedCooldown = parseInt(
        localStorage.getItem(LS_COOLDOWN) || '0',
        10,
      );
      if (savedCooldown && savedCooldown > Date.now()) {
        dispatch({
          type: 'AUTH_FAILED',
          payload: {
            attempts: savedAttempts,
            cooldownUntil: savedCooldown,
            errorMsg: 'Login terkunci sementara.',
          },
        });
      } else if (savedAttempts > 0) {
        localStorage.setItem(LS_ATTEMPTS, '0');
        localStorage.removeItem(LS_COOLDOWN);
      }
    } catch {}
  }, []);

  useEffect(() => {
    let iv: any;
    if (state.cooldownUntil && state.cooldownUntil > Date.now()) {
      iv = setInterval(() => {
        const rem = Math.ceil((state.cooldownUntil! - Date.now()) / 1000);
        if (rem <= 0) {
          setTimeLeft(0);
          dispatch({ type: 'UPDATE_COOLDOWN', payload: null });
          try {
            localStorage.removeItem(LS_COOLDOWN);
            localStorage.setItem(LS_ATTEMPTS, '0');
          } catch {}
        } else setTimeLeft(rem);
      }, 1000);
    }
    return () => iv && clearInterval(iv);
  }, [state.cooldownUntil]);

  const fmtTime = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  const handleAuthentication = async (
    e?: React.FormEvent,
    creds?: { username: string; password: string },
  ) => {
    if (e && typeof (e as any).preventDefault === 'function')
      e.preventDefault();
    if (authInFlight.current) return;
    try {
      const savedCooldown = parseInt(
        localStorage.getItem(LS_COOLDOWN) || '0',
        10,
      );
      if (savedCooldown && savedCooldown > Date.now()) {
        const rem = Math.ceil((savedCooldown - Date.now()) / 1000);
        dispatch({
          type: 'AUTH_FAILED',
          payload: {
            attempts: state.attempts,
            cooldownUntil: savedCooldown,
            errorMsg: `Login terkunci. Tunggu ${fmtTime(rem)}.`,
          },
        });
        return;
      }
    } catch {}
    if (state.status === 'LOCKED' || state.cooldownUntil) {
      dispatch({
        type: 'AUTH_FAILED',
        payload: {
          attempts: state.attempts,
          errorMsg: `Login terkunci. Tunggu ${fmtTime(timeLeft)}.`,
        },
      });
      return;
    }
    const uname = sanitizeUsername(creds?.username ?? state.username);
    const pass = sanitizePassword(creds?.password ?? state.pin);
    if (!uname || !pass) {
      dispatch({
        type: 'AUTH_FAILED',
        payload: {
          attempts: state.attempts,
          errorMsg: 'Username dan kata sandi wajib diisi.',
        },
      });
      return;
    }

    authInFlight.current = true;
    dispatch({ type: 'START_AUTH' });
    const t0 = Date.now();
    try {
      let authenticated = false;
      let loginUser: AppUserSafe | null = null;
      let loginPerms: AppUserPermissions = DEFAULT_ADMIN_APP_PERMISSIONS;

      // 1) Admin (settings/app_auth)
      if (await verifyAdminCredentials(uname, pass)) {
        authenticated = true;
        loginUser = createAdminAppUser(uname);
        loginPerms = DEFAULT_ADMIN_APP_PERMISSIONS;
      }

      // 2) User (tetuko_users)
      if (!authenticated) {
        const u = await verifyAppUserPassword(uname, pass);
        if (u) {
          authenticated = true;
          loginUser = u;
          loginPerms = u.permissions;
        }
      }

      const elapsed = Date.now() - t0;
      if (elapsed < MIN_AUTH_DELAY_MS)
        await new Promise((r) => setTimeout(r, MIN_AUTH_DELAY_MS - elapsed));

      if (authenticated && loginUser) {
        try {
          localStorage.setItem(LS_ATTEMPTS, '0');
          localStorage.removeItem(LS_COOLDOWN);
        } catch {}
        if (isTauriRuntime()) {
          saveRememberedAppLogin({ username: uname, password: pass });
        }
        saveAppAuthSession({
          user: loginUser,
          role: loginUser.role,
          permissions: loginPerms,
        });
        dispatch({ type: 'AUTH_SUCCESS' });
        setTimeout(() => onLogin(), 700);
      } else {
        throw new Error('invalid');
      }
    } catch {
      const elapsed = Date.now() - t0;
      if (elapsed < MIN_AUTH_DELAY_MS)
        await new Promise((r) => setTimeout(r, MIN_AUTH_DELAY_MS - elapsed));
      const nextAttempts = state.attempts + 1;
      try {
        localStorage.setItem(LS_ATTEMPTS, String(nextAttempts));
      } catch {}
      if (nextAttempts >= MAX_ATTEMPTS) {
        const lockUntil = Date.now() + COOLDOWN_MS;
        try {
          localStorage.setItem(LS_COOLDOWN, String(lockUntil));
        } catch {}
        dispatch({
          type: 'AUTH_FAILED',
          payload: {
            attempts: nextAttempts,
            cooldownUntil: lockUntil,
            errorMsg:
              'Terlalu banyak percobaan gagal. Coba lagi dalam 5 menit.',
          },
        });
      } else {
        dispatch({
          type: 'AUTH_FAILED',
          payload: {
            attempts: nextAttempts,
            errorMsg: `Username atau kata sandi salah. ${MAX_ATTEMPTS - nextAttempts} percobaan tersisa.`,
          },
        });
      }
    } finally {
      authInFlight.current = false;
    }
  };

  useEffect(() => {
    if (!isTauriRuntime() || autoLoginTried.current) return;
    try {
      const savedCooldown = parseInt(
        localStorage.getItem(LS_COOLDOWN) || '0',
        10,
      );
      if (savedCooldown && savedCooldown > Date.now()) return; // hormati lockout
    } catch {}
    const remembered = loadRememberedAppLogin();
    if (!remembered?.username || !remembered?.password) return;
    autoLoginTried.current = true;
    void handleAuthentication(undefined, remembered);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isLocked = state.status === 'LOCKED';
  const isAuthing = state.status === 'AUTHENTICATING';
  const isSuccess = state.status === 'SUCCESS';
  const terkunci = isLocked || isAuthing || isSuccess;

  return (
    <div ref={loginViewportRef} className="login-page z-40 font-sans">
      <LatarMasuk />
      <main
        className="relative mx-auto flex min-h-full w-full max-w-[1300px] flex-col px-4 sm:px-10"
        style={{
          paddingTop: 'var(--poni-atas)',
          paddingBottom: 'var(--poni-bawah)',
        }}
      >
        <div className="flex items-center justify-end pt-3">
          <TombolTema isDarkMode={isDarkMode} onToggle={toggleDarkMode} />
        </div>

        <div className="flex flex-1 items-center justify-center gap-12 py-6 lg:justify-between">
          <section className="hidden max-w-[520px] lg:block">
            <div className="flex items-center gap-6">
              <img
                src={APP_LOGO}
                alt="Logo TETUKO"
                width={96}
                height={96}
                className="h-24 w-24 object-contain drop-shadow-xl"
              />
              <div>
                <p className="text-[42px] font-extrabold leading-tight tracking-[1px] text-[#102f58] dark:text-white">
                  TETUKO
                </p>
                <p className="mt-1 text-[15px] leading-relaxed text-[#53719a] dark:text-slate-400">
                  Teknologi Terpadu Komprehensif
                </p>
              </div>
            </div>
            <p className="mt-11 flex items-center gap-3 text-[11px] font-bold tracking-[2px] text-[#45618c] dark:text-slate-400">
              <span className="h-0.5 w-7 bg-[#e0ad3b]" />
              APLIKASI PRESENSI TERPADU
            </p>
            <p className="mt-4 text-[38px] font-bold leading-[1.27] tracking-[-1px] text-[#17365f] dark:text-white">
              Presensi tepat waktu.
              <br />
              <span className="text-blue-600 dark:text-blue-400">
                Semua dalam satu aplikasi.
              </span>
            </p>
            <p className="mt-5 text-sm leading-[1.8] text-[#53719a] dark:text-slate-400">
              Kelola presensi, perizinan, dan laporan dari beberapa server dalam
              satu tempat.
            </p>
            <ul className="mt-7 flex flex-wrap gap-2">
              {FITUR.map(([Icon, teks]) => (
                <li
                  key={teks}
                  className="flex items-center gap-2 rounded-full border border-[#d7e3f1] bg-white/80 py-2 pl-3 pr-3.5 text-xs text-[#45618c] shadow-sm dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300"
                >
                  <span className="grid h-6 w-6 place-items-center rounded-full bg-blue-100 text-blue-600 dark:bg-slate-700 dark:text-blue-300">
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  {teks}
                </li>
              ))}
            </ul>
          </section>

          <div className="w-full max-w-[460px]">
            <div className="mb-6 flex items-center justify-center gap-3.5 lg:hidden">
              <img
                src={APP_LOGO}
                alt=""
                width={60}
                height={60}
                className="h-[60px] w-[60px] object-contain drop-shadow-lg"
              />
              <div>
                <p className="text-2xl font-extrabold tracking-[0.5px] text-[#102f58] dark:text-white">
                  TETUKO
                </p>
                <p className="text-xs text-[#53719a] dark:text-slate-400">
                  Teknologi Terpadu Komprehensif
                </p>
              </div>
            </div>

            <div className="login-card">
              <div className="login-heading">
                <h1 className="login-title">Selamat Datang Kembali</h1>
                <p className="login-description">
                  Silakan login menggunakan username dan kata sandi Anda.
                </p>
              </div>

              <form
                onSubmit={handleAuthentication}
                className="login-fields"
                noValidate
              >
                {state.errorMessage && (
                  <div
                    role="alert"
                    className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${isLocked ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-800/50 dark:bg-red-950/40 dark:text-red-300' : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-700/50 dark:bg-amber-950/40 dark:text-amber-300'}`}
                  >
                    {isLocked ? (
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    )}
                    <span className="min-w-0 flex-1">{state.errorMessage}</span>
                    {isLocked && timeLeft > 0 && (
                      <span className="flex items-center gap-1 font-bold tabular-nums">
                        <Clock className="h-3.5 w-3.5" />
                        {fmtTime(timeLeft)}
                      </span>
                    )}
                  </div>
                )}

                <div>
                  <label htmlFor="login-username" className="mb-2 block">
                    Username
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#6b88b5]" />
                    <input
                      id="login-username"
                      name="username"
                      type="text"
                      value={state.username}
                      disabled={terkunci}
                      onChange={(e) =>
                        dispatch({
                          type: 'SET_USERNAME',
                          payload: e.target.value,
                        })
                      }
                      className="w-full border pl-11 pr-4"
                      placeholder="Masukkan username"
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      enterKeyHint="next"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="login-password" className="mb-2 block">
                    Kata Sandi
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#6b88b5]" />
                    <input
                      id="login-password"
                      name="password"
                      type={showPin ? 'text' : 'password'}
                      value={state.pin}
                      disabled={terkunci}
                      onChange={(e) =>
                        dispatch({ type: 'SET_PIN', payload: e.target.value })
                      }
                      className="w-full border pl-11 pr-12"
                      placeholder="Masukkan kata sandi"
                      autoComplete="current-password"
                      enterKeyHint="go"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPin(!showPin)}
                      aria-label={
                        showPin
                          ? 'Sembunyikan kata sandi'
                          : 'Tampilkan kata sandi'
                      }
                      aria-pressed={showPin}
                      className="absolute right-1.5 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-lg text-[#6b88b5]"
                    >
                      {showPin ? (
                        <EyeOff className="h-[18px] w-[18px]" />
                      ) : (
                        <Eye className="h-[18px] w-[18px]" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={terkunci}
                  className="login-submit"
                >
                  {isSuccess ? (
                    <>
                      <CheckCircle2 className="h-[18px] w-[18px]" /> Berhasil,
                      membuka aplikasi
                    </>
                  ) : isAuthing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Memproses…
                    </>
                  ) : isLocked ? (
                    <>
                      <Lock className="h-4 w-4" /> Login terkunci
                    </>
                  ) : (
                    <>
                      Login <ArrowRight className="h-[18px] w-[18px]" />
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        </div>

        <footer className="border-t border-[#c9daf0] py-4 text-center text-[11px] text-[#5d7aa2] dark:border-slate-700 dark:text-slate-400 lg:text-left">
          © {new Date().getFullYear()} TETUKO · Versi {APP_VERSION}
        </footer>
      </main>
    </div>
  );
}
