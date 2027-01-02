import React, { useEffect, useReducer, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldAlert,
  User,
} from 'lucide-react';
import { setKepalaGelapAndroid } from '../lib/androidNative';
import { masukAdminCloud } from '../lib/adminCloud';
import {
  bersihkanSandiLama,
  verifyAdminCredentials,
  verifyAppUserPassword,
  sanitizeStr,
  DEFAULT_ADMIN_APP_PERMISSIONS,
} from '../lib/appUserManager';
import type { AppUserSafe, AppUserPermissions } from '../lib/appUserManager';
import { createAdminAppUser, saveAppAuthSession } from '../lib/appAuthSession';
import { APP_LOGO, APP_VERSION } from '../lib/appIdentity';
import JamMasuk from './JamMasuk';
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

const MAX_ATTEMPTS = 5;
const COOLDOWN_MS = 5 * 60 * 1000;
const MAX_USERNAME_LEN = 32;
const MAX_PASSWORD_LEN = 128;
const MIN_AUTH_DELAY_MS = 800;
const LS_ATTEMPTS = 'tetuko_login_attempts';
const LS_COOLDOWN = 'tetuko_cooldown_until';

class KredensialSalah extends Error {}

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

  useEffect(() => {
    const terangkan = () => setKepalaGelapAndroid(true);
    // Layar ini sudah terpasang di balik splash terang; ikon baru diterangkan saat splash menutup.
    const boot = document.getElementById('boot');
    if (!boot || boot.classList.contains('tutup')) terangkan();
    else window.addEventListener('tetuko-splash-selesai', terangkan);
    return () => {
      window.removeEventListener('tetuko-splash-selesai', terangkan);
      setKepalaGelapAndroid(false);
    };
  }, []);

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
        await masukAdminCloud(pass);
        void bersihkanSandiLama(pass).catch(() => {});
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
        throw new KredensialSalah();
      }
    } catch (err) {
      const elapsed = Date.now() - t0;
      if (elapsed < MIN_AUTH_DELAY_MS)
        await new Promise((r) => setTimeout(r, MIN_AUTH_DELAY_MS - elapsed));
      if (!(err instanceof KredensialSalah)) {
        // Server tidak terjangkau: bukan salah pengguna, jadi jatah percobaannya tidak berkurang.
        console.warn('[masuk]', err);
        dispatch({
          type: 'AUTH_FAILED',
          payload: {
            attempts: state.attempts,
            errorMsg: 'Server tidak terjangkau. Periksa koneksi internet.',
          },
        });
        return;
      }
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
    <div ref={loginViewportRef} className="masuk font-sans">
      <section className="masuk-panggung">
        <div className="orbit" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <div className="masuk-merek">
          <img src={APP_LOGO} alt="" width={168} height={168} />
          <div>
            <p className="masuk-nama">TETUKO</p>
            <p className="masuk-slogan">Teknologi Terpadu Komprehensif</p>
          </div>
        </div>
        <JamMasuk />
      </section>

      <main className="masuk-sisi">
        <div className="masuk-tema">
          <TombolTema isDarkMode={isDarkMode} onToggle={toggleDarkMode} />
        </div>
        <div className="masuk-kotak">
          <h1>Masuk ke TETUKO</h1>
          <form
            onSubmit={handleAuthentication}
            className="masuk-form"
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
              <label
                htmlFor="login-username"
                className="mb-2 block text-sm font-semibold"
              >
                Username
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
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
                  placeholder="Username"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="next"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-2 block text-sm font-semibold"
              >
                Kata Sandi
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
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
                  placeholder="Kata sandi"
                  autoComplete="current-password"
                  enterKeyHint="go"
                />
                <button
                  type="button"
                  onClick={() => setShowPin(!showPin)}
                  aria-label={
                    showPin ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'
                  }
                  aria-pressed={showPin}
                  className="absolute right-1.5 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-lg text-slate-400"
                >
                  {showPin ? (
                    <EyeOff className="h-[18px] w-[18px]" />
                  ) : (
                    <Eye className="h-[18px] w-[18px]" />
                  )}
                </button>
              </div>
            </div>

            <button type="submit" disabled={terkunci} className="masuk-tombol">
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
                  <Lock className="h-4 w-4" /> Terkunci
                </>
              ) : (
                <>
                  Masuk <ArrowRight className="h-[18px] w-[18px]" />
                </>
              )}
            </button>
          </form>
        </div>
        <footer>Versi {APP_VERSION}</footer>
      </main>
    </div>
  );
}
