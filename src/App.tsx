import { AppProvider, useAppContext } from './context/AppContext';
import { useCallback, useEffect, useState } from 'react';
import {
  clearAppAuthSession,
  loadAppAuthSession,
  touchAppAuthSession,
} from './lib/appAuthSession';
import {
  defaultPageForProfile,
  navigateTo,
  pageToPath,
  pathToRoute,
  slugToPageId,
} from './lib/routes';
import { clearRememberedAppLogin } from './lib/rememberAppLogin';
import { isTauriRuntime } from './lib/nativeAutomation';
import { listenTrayNavigate, type TrayNavigateTarget } from './lib/nativeTray';
import {
  PENDING_TRAY_TARGET_KEY,
  trayTargetToPageId,
  trayTargetToProfile,
} from './app/tray';
import { type ServerProfileId } from './lib/serverProfiles';
import AppLoginScreen from './components/AppLoginScreen';
import { isProfileAllowed } from './lib/appUserManager';
import { AUTOMATION_AVAILABLE } from './lib/deployMode';
import GlobalPresetScheduler from './components/GlobalPresetScheduler';
import ServerHub from './components/ServerHub';
import { BkdShell } from './app/BkdShell';
import GerbangLangganan from './components/GerbangLangganan';
import { keluarAdminCloud } from './lib/adminCloud';
import { useDarkMode } from './hooks/useDarkMode';
import { AppErrorBoundary } from './app/AppErrorBoundary';
import { ToastProvider } from './components/ui/Toast';

function AppRouter({
  isDarkMode,
  toggleDarkMode,
}: {
  isDarkMode: boolean;
  toggleDarkMode: () => void;
}) {
  const {
    pegawai,
    serverProfile,
    logout,
    setActivePage: setBkdActivePage,
  } = useAppContext();
  const [devInspectorOpen, setDevInspectorOpen] = useState(false);
  const [appAuthed, setAppAuthed] = useState<boolean>(
    () => !!loadAppAuthSession(),
  );
  const [routeSlug, setRouteSlug] = useState<string | null>(() => {
    const r = pathToRoute(window.location.pathname);
    return r.kind === 'app' ? r.pageId || null : null;
  });

  const handleAppLogin = useCallback(() => {
    setAppAuthed(!!loadAppAuthSession());
    navigateTo('/login', true);
  }, []);

  const handleAppLogout = useCallback(() => {
    try {
      clearAppAuthSession();
    } catch {}
    void keluarAdminCloud();
    try {
      clearRememberedAppLogin();
    } catch {}
    try {
      logout();
    } catch {}
    setAppAuthed(false);
    navigateTo('/masuk', true);
  }, [logout]);

  useEffect(() => {
    const syncRoute = () => {
      const r = pathToRoute(window.location.pathname);
      if (r.kind === 'app') setRouteSlug(r.pageId || null);
      else setRouteSlug(null);
      // resync auth state (in case session expired/cleared)
      const ok = !!loadAppAuthSession();
      if (ok !== appAuthed) setAppAuthed(ok);
    };
    window.addEventListener('popstate', syncRoute);
    return () => window.removeEventListener('popstate', syncRoute);
  }, [appAuthed]);

  // touch session on activity (web) & periodic expiry check
  useEffect(() => {
    if (!appAuthed) return;
    const touch = () => {
      try {
        touchAppAuthSession();
      } catch {}
    };
    const check = () => {
      if (!loadAppAuthSession()) {
        setAppAuthed(false);
        navigateTo('/masuk', true);
      }
    };
    const events = ['mousedown', 'keydown', 'scroll', 'touchstart', 'click'];
    events.forEach((e) => window.addEventListener(e, touch));
    const iv = setInterval(check, 15000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, touch));
      clearInterval(iv);
    };
  }, [appAuthed]);

  // Navigasi cepat dari system tray (native)
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let unlisten: (() => void) | null = null;
    (async () => {
      try {
        unlisten = await listenTrayNavigate((target) => {
          const targetProfile = trayTargetToProfile(target);
          const targetPage = trayTargetToPageId(target, targetProfile);
          const currentSession = loadAppAuthSession();
          if (!currentSession) {
            try {
              sessionStorage.setItem(
                PENDING_TRAY_TARGET_KEY,
                JSON.stringify({ target, targetProfile, targetPage }),
              );
            } catch {}
            navigateTo('/masuk', true);
            return;
          }

          // Preset Otomasi: langsung buka ServerHub tab Preset
          if (target === 'preset') {
            try {
              sessionStorage.removeItem(PENDING_TRAY_TARGET_KEY);
            } catch {}
            try {
              logout();
            } catch {}
            navigateTo('/login', true);
            setTimeout(() => {
              try {
                window.dispatchEvent(
                  new CustomEvent('tetuko-tray-open-hub', {
                    detail: { tab: 'preset' },
                  }),
                );
              } catch {}
            }, 60);
            return;
          }

          // Belum login server / sesi server tidak cocok -> buka ServerHub dan pilih profil target
          if (
            !pegawai ||
            !targetProfile ||
            serverProfile.id !== targetProfile
          ) {
            try {
              sessionStorage.setItem(
                PENDING_TRAY_TARGET_KEY,
                JSON.stringify({ target, targetProfile, targetPage }),
              );
            } catch {}
            // jika sedang di server lain, kembali ke hub agar bisa login profil target
            try {
              logout();
            } catch {}
            navigateTo('/login', true);
            setTimeout(() => {
              if (targetProfile) {
                try {
                  window.dispatchEvent(
                    new CustomEvent('tetuko-tray-open-profile', {
                      detail: { profileId: targetProfile, autoLogin: true },
                    }),
                  );
                } catch {}
              }
            }, 60);
            return;
          }

          // Sesi aktif & profil cocok -> langsung ke menu tujuan
          try {
            sessionStorage.removeItem(PENDING_TRAY_TARGET_KEY);
          } catch {}
          setBkdActivePage(targetPage);
          const path = pageToPath(
            targetProfile,
            serverProfile.mode,
            targetPage,
          );
          navigateTo(path, true);
        });
      } catch (e) {
        console.warn('[tray] listener gagal', e);
      }
    })();
    return () => {
      try {
        unlisten?.();
      } catch {}
    };
  }, [pegawai, serverProfile.id, serverProfile.mode, logout, setBkdActivePage]);

  // Setelah login server sukses dari tray, buka menu tujuan bila masih sesuai profil
  useEffect(() => {
    if (!pegawai) return;
    let pending: any = null;
    try {
      const raw = sessionStorage.getItem(PENDING_TRAY_TARGET_KEY);
      pending = raw ? JSON.parse(raw) : null;
    } catch {}
    if (!pending) return;
    if (pending.target === 'preset') {
      try {
        sessionStorage.removeItem(PENDING_TRAY_TARGET_KEY);
      } catch {}
      return;
    }
    if (!pending.targetProfile || pending.targetProfile !== serverProfile.id)
      return;
    try {
      sessionStorage.removeItem(PENDING_TRAY_TARGET_KEY);
    } catch {}
    const pageId =
      pending.targetPage ||
      trayTargetToPageId(
        pending.target as TrayNavigateTarget,
        serverProfile.id as ServerProfileId,
      );
    setBkdActivePage(pageId);
    try {
      navigateTo(
        pageToPath(serverProfile.id, serverProfile.mode, pageId),
        true,
      );
    } catch {}
  }, [pegawai, serverProfile.id, serverProfile.mode, setBkdActivePage]);

  // routing guard: /masuk <-> /login <-> /<profile>/*
  useEffect(() => {
    const pathname = window.location.pathname;
    const r = pathToRoute(pathname);

    if (!appAuthed) {
      if (pathname !== '/masuk') navigateTo('/masuk', true);
      if (routeSlug !== null) setRouteSlug(null);
      return;
    }

    if (!pegawai) {
      if (pathname !== '/login') navigateTo('/login', true);
      if (routeSlug !== null) setRouteSlug(null);
      return;
    }

    if (r.kind !== 'app' || r.profileId !== serverProfile.id) {
      const keepSlug =
        r.kind === 'app' && r.profileId === serverProfile.id ? r.pageId : null;
      const keepPageId = keepSlug
        ? slugToPageId(serverProfile.id, serverProfile.mode, keepSlug)
        : null;
      let targetPageId = keepPageId || null;
      if (!targetPageId) {
        try {
          const raw = sessionStorage.getItem(PENDING_TRAY_TARGET_KEY);
          const pending = raw ? JSON.parse(raw) : null;
          if (
            pending &&
            pending.target !== 'preset' &&
            pending.targetProfile === serverProfile.id
          ) {
            targetPageId =
              pending.targetPage ||
              trayTargetToPageId(
                pending.target as TrayNavigateTarget,
                serverProfile.id as ServerProfileId,
              );
          }
        } catch {}
      }
      if (!targetPageId)
        targetPageId = defaultPageForProfile(
          serverProfile.id,
          serverProfile.mode,
        );
      const path = pageToPath(
        serverProfile.id,
        serverProfile.mode,
        targetPageId,
      );
      if (pathname !== path) navigateTo(path, true);
      const nr = pathToRoute(path);
      const nextSlug = nr.kind === 'app' ? nr.pageId || null : null;
      if (routeSlug !== nextSlug) setRouteSlug(nextSlug);
      return;
    }

    if (r.pageId !== routeSlug) setRouteSlug(r.pageId || null);
  }, [appAuthed, pegawai, serverProfile.id, serverProfile.mode]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!appAuthed) {
    return (
      <AppLoginScreen
        onLogin={handleAppLogin}
        isDarkMode={isDarkMode}
        toggleDarkMode={toggleDarkMode}
      />
    );
  }

  // Cegah akses profil server yang tidak diizinkan untuk role user
  const appSession = loadAppAuthSession();
  if (
    pegawai &&
    appSession &&
    appSession.role !== 'admin' &&
    !isProfileAllowed(appSession.permissions, serverProfile.id, appSession.role)
  ) {
    try {
      logout();
    } catch {}
    navigateTo('/login', true);
    return (
      <>
        {AUTOMATION_AVAILABLE && isTauriRuntime() ? (
          <GlobalPresetScheduler />
        ) : null}
        <ServerHub
          isDarkMode={isDarkMode}
          toggleDarkMode={toggleDarkMode}
          onAppLogout={handleAppLogout}
        />
      </>
    );
  }

  const appContent = !pegawai ? (
    <>
      {AUTOMATION_AVAILABLE && isTauriRuntime() ? (
        <GlobalPresetScheduler />
      ) : null}
      <ServerHub
        isDarkMode={isDarkMode}
        toggleDarkMode={toggleDarkMode}
        onAppLogout={handleAppLogout}
      />
    </>
  ) : (
    <BkdShell
      isDarkMode={isDarkMode}
      toggleDarkMode={toggleDarkMode}
      devInspectorOpen={devInspectorOpen}
      onToggleInspector={() => setDevInspectorOpen((v) => !v)}
      routePageSlug={routeSlug}
    />
  );

  return (
    <GerbangLangganan onKeluar={handleAppLogout}>{appContent}</GerbangLangganan>
  );
}

export default function App() {
  const { isDarkMode, toggleDarkMode } = useDarkMode();
  return (
    <AppErrorBoundary>
      <AppProvider>
        <ToastProvider>
          <AppRouter isDarkMode={isDarkMode} toggleDarkMode={toggleDarkMode} />
        </ToastProvider>
      </AppProvider>
    </AppErrorBoundary>
  );
}
