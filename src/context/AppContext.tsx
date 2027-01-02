import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { getTodayWIB } from '../lib/dateFormatter';
import type { PegawaiProfile } from '../lib/serverAutoLogin';
import {
  loadSession,
  saveSession,
  clearAllSessions,
} from '../lib/sessionManager';
import {
  getServerProfile,
  PROFILE_DEFAULT,
  type ServerProfile,
  type ServerProfileId,
} from '../lib/serverProfiles';
import { setActiveServerProfile } from '../lib/activeProfile';
import {
  pathToRoute,
  slugToPageId,
  defaultPageForProfile,
} from '../lib/routes';

export type { PegawaiProfile };

// ─────────────────────────────────────────────────────────────────────────────
// Unified (BKD) App Context
// ─────────────────────────────────────────────────────────────────────────────

export interface LoginFormState {
  username: string;
  password: string;
  imei: string;
  profileId: ServerProfileId;
}

export interface LaporanLogState {
  dateStart: string;
  dateEnd: string;
  reportType: string;
  hasLoadedOnce: boolean;
}

export interface RiwayatPerizinanState {
  dateStart: string;
  dateEnd: string;
  rows: any[];
  hasLoadedOnce: boolean;
}

export type WebPresensiTab = 'imei' | 'kehadiran' | 'detail' | 'perizinan';
export interface WebPresensiState {
  sudahLogin: boolean;
  pemilikSesi: string | null;
  hasilImei: any;
  tab: WebPresensiTab;
  kehadiran: any;
  detail: any;
  ijinAjax: any[] | null;
  perizinan: any;
  semuaPerizinan: any[] | null;
  dimuat: { kehadiran: boolean; detail: boolean; perizinan: boolean };
}

const EMPTY_CONFIG = {
  deviceId: '',
  latitude: '',
  longitude: '',
  idLokasi: '',
  kodeInstansi: '',
  kodeUnor: '',
  workMode: '1',
  imei: '',
  lastLatLong: '',
};

interface AppContextType {
  pegawai: PegawaiProfile | null;
  setPegawai: React.Dispatch<React.SetStateAction<PegawaiProfile | null>>;
  serverProfileId: ServerProfileId;
  setServerProfileId: (id: ServerProfileId) => void;
  serverProfile: ServerProfile;
  serverConnected: boolean;
  setServerConnected: (value: boolean) => void;
  serverLoginError: string | null;
  setServerLoginError: (value: string | null) => void;
  serverAutoLoginPending: boolean;
  setServerAutoLoginPending: (value: boolean) => void;
  serverLogoutRequested: boolean;
  setServerLogoutRequested: (value: boolean) => void;
  loginForm: LoginFormState;
  setLoginForm: React.Dispatch<React.SetStateAction<LoginFormState>>;
  config: typeof EMPTY_CONFIG;
  setConfig: React.Dispatch<React.SetStateAction<typeof EMPTY_CONFIG>>;
  activePage: string;
  setActivePage: (page: string) => void;
  pathname: string;
  laporanLogState: LaporanLogState;
  setLaporanLogState: React.Dispatch<React.SetStateAction<LaporanLogState>>;
  riwayatPerizinanState: RiwayatPerizinanState;
  setRiwayatPerizinanState: React.Dispatch<
    React.SetStateAction<RiwayatPerizinanState>
  >;
  webPresensiState: WebPresensiState;
  setWebPresensiState: React.Dispatch<React.SetStateAction<WebPresensiState>>;
  developerMode: boolean;
  setDeveloperMode: (value: boolean) => void;
  logout: () => void;
  loginAs: (
    profile: PegawaiProfile,
    profileId: ServerProfileId,
    nip?: string,
  ) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

import { AUTOMATION_AVAILABLE } from '../lib/deployMode';

const PATH_MAP: Record<string, string> = {
  tabBeranda: '/beranda',
  tabPresensi: '/presensi',
  tabPerizinan: '/perizinan',
  tabLaporan: '/laporan',
  tabLokasiAbsen: '/lokasi-absen',
  tabWeb: '/web',
  ...(AUTOMATION_AVAILABLE
    ? { tabPresetOtomatisasi: '/preset-otomatisasi' }
    : {}),
};
export const PAGE_PATHS = PATH_MAP;

export function AppProvider({ children }: { children: ReactNode }) {
  const saved = loadSession();
  const [pegawai, setPegawai] = useState<PegawaiProfile | null>(
    saved?.profile ?? null,
  );
  const [serverProfileId, _setServerProfileId] = useState<ServerProfileId>(
    saved?.profileId ?? PROFILE_DEFAULT,
  );
  const [serverConnected, setServerConnected] = useState(
    Boolean(saved?.profile),
  );
  const [serverLoginError, setServerLoginError] = useState<string | null>(null);
  const [serverAutoLoginPending, setServerAutoLoginPending] = useState(false);
  const [serverLogoutRequested, setServerLogoutRequested] = useState(false);
  const [loginForm, setLoginForm] = useState<LoginFormState>({
    username: saved?.nip || (saved?.profile as any)?.nip || '',
    password: '',
    imei: '',
    profileId: saved?.profileId ?? PROFILE_DEFAULT,
  });
  const [config, setConfig] = useState(EMPTY_CONFIG);
  const [activePage, setActivePage] = useState(() => {
    if (typeof window === 'undefined') return 'tabBeranda';
    const savedProfileId = saved?.profileId ?? PROFILE_DEFAULT;
    const prof = getServerProfile(savedProfileId);
    const r = pathToRoute(window.location.pathname);
    if (r.kind === 'app' && r.profileId === prof.id) {
      return (
        slugToPageId(prof.id, prof.mode, r.pageId || '') ||
        defaultPageForProfile(prof.id, prof.mode)
      );
    }
    return defaultPageForProfile(prof.id, prof.mode);
  });
  const [pathname] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/beranda',
  );
  const today = getTodayWIB();
  const [laporanLogState, setLaporanLogState] = useState<LaporanLogState>({
    dateStart: today,
    dateEnd: today,
    reportType: 'log',
    hasLoadedOnce: false,
  });
  const [riwayatPerizinanState, setRiwayatPerizinanState] =
    useState<RiwayatPerizinanState>({
      dateStart: today,
      dateEnd: today,
      rows: [],
      hasLoadedOnce: false,
    });
  const [webPresensiState, setWebPresensiState] = useState<WebPresensiState>({
    sudahLogin: false,
    pemilikSesi: null,
    hasilImei: null,
    tab: 'imei',
    kehadiran: null,
    detail: null,
    ijinAjax: null,
    perizinan: null,
    semuaPerizinan: null,
    dimuat: { kehadiran: false, detail: false, perizinan: false },
  });
  const [developerMode, setDeveloperMode] = useState(false);

  const serverProfile = useMemo(
    () => getServerProfile(serverProfileId),
    [serverProfileId],
  );

  React.useEffect(() => {
    setActiveServerProfile(serverProfileId);
  }, [serverProfileId]);

  const setServerProfileId = useCallback((id: ServerProfileId) => {
    _setServerProfileId(id);
    setActiveServerProfile(id);
    setLoginForm((f) => ({ ...f, profileId: id }));
  }, []);

  const loginAs = useCallback(
    (profile: PegawaiProfile, profileId: ServerProfileId, nip?: string) => {
      setPegawai(profile);
      _setServerProfileId(profileId);
      setActiveServerProfile(profileId);
      setServerConnected(Boolean(profile));
      setServerLoginError(null);
      setServerLogoutRequested(false);
      saveSession(profile as any, profileId, nip || (profile as any).nip);
    },
    [],
  );

  const logout = useCallback(() => {
    setPegawai(null);
    setServerConnected(false);
    setServerLogoutRequested(true);
    clearAllSessions();
  }, []);

  const value = useMemo<AppContextType>(
    () => ({
      pegawai,
      setPegawai,
      serverProfileId,
      setServerProfileId,
      serverProfile,
      serverConnected,
      setServerConnected,
      serverLoginError,
      setServerLoginError,
      serverAutoLoginPending,
      setServerAutoLoginPending,
      serverLogoutRequested,
      setServerLogoutRequested,
      loginForm,
      setLoginForm,
      config,
      setConfig,
      activePage,
      setActivePage,
      pathname,
      laporanLogState,
      setLaporanLogState,
      riwayatPerizinanState,
      setRiwayatPerizinanState,
      webPresensiState,
      setWebPresensiState,
      developerMode,
      setDeveloperMode,
      logout,
      loginAs,
    }),
    [
      pegawai,
      serverProfileId,
      serverProfile,
      serverConnected,
      serverLoginError,
      serverAutoLoginPending,
      serverLogoutRequested,
      loginForm,
      config,
      activePage,
      pathname,
      laporanLogState,
      riwayatPerizinanState,
      webPresensiState,
      developerMode,
      logout,
      loginAs,
      setServerProfileId,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppContext(): AppContextType {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppContext harus dipakai di dalam AppProvider');
  return ctx;
}
