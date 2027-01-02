import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useAppContext } from '../../context/AppContext';
import { useBackButton } from '../../hooks/useBackButton';
import { loadAppAuthSession } from '../../lib/appAuthSession';
import { isProfileAllowed } from '../../lib/appUserManager';
import {
  loadAllServerCreds,
  loadServerCreds,
  saveServerCreds,
  type SavedServerCreds,
} from '../../lib/loginCredsStore';
import { isTauriRuntime } from '../../lib/nativeAutomation';
import { saveNativeSessionContext } from '../../lib/nativeSessionContextStore';
import {
  getAutostartEnabled,
  listenAutostartChanged,
  setAutostartEnabled,
} from '../../lib/nativeTray';
import {
  imeiStabil,
  loginServerPusat,
  simpanImei,
  tandaiAktifServer,
} from '../../lib/serverAutoLogin';
import {
  SERVER_PROFILES,
  type ServerProfileId,
} from '../../lib/serverProfiles';
import {
  ambilImei,
  muatCaptcha,
  setWebPresensiEpBase,
  login as webLogin,
  logout as webLogout,
} from '../../lib/webPresensi';
import { usePembaruan } from '../update/pembaruan';

type SavedCreds = SavedServerCreds;

export const TOMBOL_BILAH =
  'relative inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-[#d7e3f1] bg-white/80 px-3 text-sm font-semibold text-[#45618c] hover:bg-white dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800 transition-colors';

export interface Props {
  isDarkMode: boolean;
  toggleDarkMode: () => void;
  onAppLogout?: () => void;
}

/** Akun tersimpan, masuk server, dan pemulihan sandi. */
export function useServerHub({
  isDarkMode,
  toggleDarkMode,
  onAppLogout,
}: Props) {
  const { loginAs, setServerProfileId } = useAppContext();
  const pembaruan = usePembaruan();
  const [selected, setSelected] = useState<ServerProfileId | null>(null);
  const [nip, setNip] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [needsCreds, setNeedsCreds] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMap, setSavedMap] = useState<Record<string, SavedCreds | null>>(
    {},
  );
  const [savedAccountsMap, setSavedAccountsMap] = useState<
    Record<string, SavedCreds[]>
  >({});
  const [showManage, setShowManage] = useState(false);
  const [hubTab, setHubTab] = useState<'server' | 'preset'>('server');
  const [autostartOn, setAutostartOn] = useState(false);
  const [autostartBusy, setAutostartBusy] = useState(false);
  const isDesktopTauri =
    isTauriRuntime() && !/android/i.test(navigator.userAgent);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- sengaja refresh sesi saat modal manajemen ditutup
  const appSession = useMemo(() => loadAppAuthSession(), [showManage]);
  const isAppAdmin = appSession?.role === 'admin';
  const accountKey = (
    appSession?.user?.username || (isAppAdmin ? 'admin' : 'user')
  ).toLowerCase();
  const canEditServerCreds =
    isAppAdmin || appSession?.permissions?.allowEditServerCreds !== false;
  const visibleProfiles = useMemo(() => {
    if (!appSession) return [];
    if (appSession.role === 'admin') return SERVER_PROFILES;
    return SERVER_PROFILES.filter((p) =>
      isProfileAllowed(
        appSession.permissions,
        p.id as ServerProfileId,
        appSession.role,
      ),
    );
  }, [appSession]);

  useEffect(() => {
    if (selected && !visibleProfiles.some((p) => p.id === selected)) {
      setSelected(null);
    }
  }, [selected, visibleProfiles]);

  // Web captcha / IMEI recovery (BKD: Jatim/Madiun)
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [captchaUrl, setCaptchaUrl] = useState<string | null>(null);
  const [captchaText, setCaptchaText] = useState('');
  const [captchaInfo, setCaptchaInfo] = useState('');
  const [captchaLoading, setCaptchaLoading] = useState(false);
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [recoveredImei, setRecoveredImei] = useState<string | null>(null);
  const captchaBlobRef = useRef<Blob | null>(null);

  const profile = useMemo(
    () => SERVER_PROFILES.find((p) => p.id === selected) || null,
    [selected],
  );

  useEffect(() => {
    if (!isDesktopTauri) return;
    let un: (() => void) | null = null;
    (async () => {
      try {
        setAutostartOn(await getAutostartEnabled());
      } catch {}
      try {
        un = await listenAutostartChanged((v) => setAutostartOn(v));
      } catch {}
    })();
    return () => {
      try {
        un?.();
      } catch {}
    };
  }, [isDesktopTauri]);

  const toggleAutostart = async () => {
    if (!isDesktopTauri || autostartBusy) return;
    setAutostartBusy(true);
    try {
      const next = !autostartOn;
      await setAutostartEnabled(next);
      setAutostartOn(next);
    } catch (e) {
      console.warn('Gagal mengubah autostart', e);
    } finally {
      setAutostartBusy(false);
    }
  };

  const resetRecovery = useCallback(() => {
    setRecoveryOpen(false);
    if (captchaUrl?.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(captchaUrl);
      } catch {}
    }
    setCaptchaUrl(null);
    setCaptchaText('');
    setCaptchaInfo('');
    setCaptchaLoading(false);
    setRecoveryBusy(false);
    setRecoveredImei(null);
    captchaBlobRef.current = null;
  }, [captchaUrl]);

  const refreshSavedForProfile = useCallback(
    async (profileId: ServerProfileId) => {
      const [active, all] = await Promise.all([
        loadServerCreds(profileId, accountKey),
        loadAllServerCreds(profileId, accountKey),
      ]);
      setSavedMap((prev) => ({ ...prev, [profileId]: active }));
      setSavedAccountsMap((prev) => ({ ...prev, [profileId]: all }));
      return { active, all };
    },
    [accountKey],
  );

  // Muat indikator kredensial tersimpan (Firestore, per akun app) untuk profil yang terlihat
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const profilesToLoad = visibleProfiles.length > 0 ? visibleProfiles : [];
      const entries = await Promise.all(
        profilesToLoad.map(async (p) => {
          const [active, all] = await Promise.all([
            loadServerCreds(p.id as ServerProfileId, accountKey),
            loadAllServerCreds(p.id as ServerProfileId, accountKey),
          ]);
          return [p.id, active, all] as const;
        }),
      );
      if (!cancelled) {
        const next: Record<string, SavedCreds | null> = {};
        const nextAll: Record<string, SavedCreds[]> = {};
        for (const [id, val, all] of entries) {
          next[id] = val;
          nextAll[id] = all;
        }
        setSavedMap(next);
        setSavedAccountsMap(nextAll);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [accountKey, showManage, visibleProfiles]);

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    resetRecovery();
    setNip('');
    setPassword('');
    setError(null);
    setNeedsCreds(true);
    (async () => {
      const { active } = await refreshSavedForProfile(selected);
      if (cancelled) return;
      setNip(active?.nip || '');
      setPassword(active?.password || '');
      // Jika user tidak boleh ubah kredensial dan kredensial lengkap: langsung masuk (tanpa isi form)
      if (!canEditServerCreds && active?.nip && active?.password) {
        void doLogin(
          selected,
          { nip: active.nip, password: active.password, imei: active.imei },
          { showErrors: true, connectingUi: true, allowRecovery: true },
        );
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, accountKey, refreshSavedForProfile]);

  const loadCaptcha = useCallback(
    async (_hint = '') => {
      if (!profile) return;
      setCaptchaLoading(true);
      setCaptchaInfo(_hint || '');
      setCaptchaText('');
      setRecoveredImei(null);
      try {
        setWebPresensiEpBase(profile.epBaseUrl);
        const got = await muatCaptcha();
        if (captchaUrl?.startsWith('blob:')) {
          try {
            URL.revokeObjectURL(captchaUrl);
          } catch {}
        }
        captchaBlobRef.current = got.blob;
        setCaptchaUrl(got.url);
        setCaptchaInfo(_hint || 'Ketik kode captcha.');
      } catch (e: any) {
        setCaptchaInfo(
          `Gagal memuat captcha${e?.message ? `: ${e.message}` : ''}`,
        );
      } finally {
        setCaptchaLoading(false);
      }
    },
    [profile, captchaUrl],
  );

  const openRecovery = useCallback(
    async (_reason?: string) => {
      if (!profile || profile.mode !== 'bkd-rpc') return;
      setRecoveryOpen(true);
      setError(null);
      await loadCaptcha();
    },
    [profile, loadCaptcha],
  );

  const doLogin = useCallback(
    async (
      pId: ServerProfileId,
      creds: { nip: string; password: string; imei?: string },
      opts?: {
        showErrors?: boolean;
        connectingUi?: boolean;
        allowRecovery?: boolean;
      },
    ) => {
      const prof = SERVER_PROFILES.find((p) => p.id === pId);
      if (!prof) return false;
      const showErrors = opts?.showErrors ?? true;
      const connectingUi = opts?.connectingUi ?? false;
      const allowRecovery = opts?.allowRecovery ?? true;

      if (connectingUi) setConnecting(true);
      else setLoading(true);
      setError(null);
      try {
        setServerProfileId(pId as ServerProfileId);
        const saved = savedMap[pId] ?? (await loadServerCreds(pId, accountKey));
        const knownImei =
          prof.mode === 'bkd-rpc'
            ? creds.imei?.trim() ||
              saved?.imei?.trim() ||
              imeiStabil(creds.nip, pId as ServerProfileId)
            : '';

        const hasil = await loginServerPusat(
          creds.nip.trim(),
          creds.password,
          pId as ServerProfileId,
          knownImei || undefined,
        );
        if (hasil.status === 'berhasil' && hasil.profile) {
          const finalImei = String(
            (hasil.profile as any)?.imei || knownImei || '',
          );
          tandaiAktifServer(creds.nip.trim(), pId as ServerProfileId);
          if (prof.mode === 'bkd-rpc' && finalImei)
            simpanImei(creds.nip.trim(), finalImei, pId as ServerProfileId);
          const toSave: SavedCreds = {
            nip: creds.nip.trim(),
            password: creds.password,
            imei: prof.mode === 'bkd-rpc' ? finalImei || undefined : undefined,
          };
          // simpan hanya jika akun ini diizinkan mengubah kredensialnya sendiri (atau admin)
          if (canEditServerCreds) {
            await saveServerCreds(pId, toSave, accountKey);
          }
          await refreshSavedForProfile(pId);
          try {
            await saveNativeSessionContext(
              pId,
              creds.nip.trim(),
              hasil.profile as any,
            );
          } catch {}
          loginAs(
            hasil.profile as any,
            pId as ServerProfileId,
            creds.nip.trim(),
          );
          return true;
        }

        const pesanStr =
          typeof hasil.pesan === 'string'
            ? hasil.pesan
            : (() => {
                try {
                  return JSON.stringify(hasil.pesan ?? 'Login gagal.');
                } catch {
                  return 'Login gagal.';
                }
              })();

        // BKD: jika perangkat/IMEI bermasalah, tawarkan pemulihan IMEI via captcha web
        const indikasiImei =
          hasil.status === 'terkunci-perangkat' ||
          /imei|perangkat|device|terikat|terkunci|sudah terdaftar/i.test(
            pesanStr,
          );
        if (prof.mode === 'bkd-rpc' && allowRecovery && indikasiImei) {
          setNeedsCreds(true);
          if (showErrors)
            setError(pesanStr || 'Verifikasi perangkat diperlukan.');
          await openRecovery();
          return false;
        }

        if (showErrors) {
          setError(
            pesanStr ||
              'Login gagal. Periksa NIP/username, password, dan koneksi server presensi.',
          );
          setNeedsCreds(true);
        }
        return false;
      } catch (err: any) {
        if (showErrors) {
          const raw = err?.message ?? err;
          const msg =
            typeof raw === 'string'
              ? raw
              : (() => {
                  try {
                    return JSON.stringify(
                      raw ?? 'Terjadi kesalahan saat login.',
                    );
                  } catch {
                    return 'Terjadi kesalahan saat login.';
                  }
                })();
          setError(msg || 'Terjadi kesalahan saat login.');
          setNeedsCreds(true);
        }
        return false;
      } finally {
        if (connectingUi) setConnecting(false);
        else setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refreshSavedForProfile dipanggil manual; menambahkannya mengubah identitas callback
    [
      accountKey,
      canEditServerCreds,
      loginAs,
      openRecovery,
      savedMap,
      setServerProfileId,
    ],
  );

  // Tidak auto-login saat memilih server; pengguna menekan tombol Masuk secara manual.

  // Permintaan navigasi cepat dari tray (pilih server / langsung coba masuk jika kredensial tersimpan)
  useEffect(() => {
    const handler = async (ev: Event) => {
      const detail = (ev as CustomEvent<any>).detail || {};
      const profileId = detail.profileId as ServerProfileId | undefined;
      const autoLogin = detail.autoLogin !== false;
      if (!profileId) return;
      if (!visibleProfiles.some((p) => p.id === profileId)) return;
      setError(null);
      setHubTab('server');
      const { active } = await refreshSavedForProfile(profileId);
      setSelected(profileId);
      if (autoLogin && active?.nip && active?.password) {
        setNeedsCreds(true);
        void doLogin(
          profileId,
          { nip: active.nip, password: active.password, imei: active.imei },
          { showErrors: true, connectingUi: true, allowRecovery: true },
        );
      } else {
        setNeedsCreds(true);
      }
    };
    window.addEventListener('tetuko-tray-open-profile', handler as any);
    return () =>
      window.removeEventListener('tetuko-tray-open-profile', handler as any);
  }, [accountKey, doLogin, refreshSavedForProfile, visibleProfiles]);

  // Buka tab ServerHub tertentu dari tray (mis. Preset Otomasi)
  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<any>).detail || {};
      if (detail.tab === 'preset') {
        setError(null);
        setConnecting(false);
        setNeedsCreds(false);
        setSelected(null);
        resetRecovery();
        setHubTab('preset');
      } else if (detail.tab === 'server') {
        setHubTab('server');
      }
    };
    window.addEventListener('tetuko-tray-open-hub', handler as any);
    return () =>
      window.removeEventListener('tetuko-tray-open-hub', handler as any);
  }, [resetRecovery]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    if (!nip.trim() || !password) {
      setError('NIP/username dan password wajib diisi.');
      return;
    }
    await doLogin(
      selected,
      { nip, password },
      { showErrors: true, connectingUi: !recoveryOpen, allowRecovery: true },
    );
  };

  const submitRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !profile || profile.mode !== 'bkd-rpc') return;
    if (!nip.trim() || !password) {
      setError('Isi NIP/username dan password terlebih dahulu.');
      return;
    }
    if (!captchaText.trim()) {
      setError('Kode captcha wajib diisi.');
      return;
    }

    setRecoveryBusy(true);
    setError(null);
    try {
      setWebPresensiEpBase(profile.epBaseUrl);
      await webLogin({
        nip: nip.trim(),
        password,
        captcha: captchaText.trim(),
      });
      const imeiData = await ambilImei();
      const imei = String(imeiData?.imei || '').trim();
      if (!imei) {
        setError(
          'Login web berhasil, tetapi IMEI tidak ditemukan. Coba muat captcha ulang dan verifikasi kembali.',
        );
        await loadCaptcha('Captcha baru dimuat.');
        return;
      }

      setRecoveredImei(imei);
      simpanImei(nip.trim(), imei, selected);
      // Coba logout sesi web (best effort) agar tidak menggantung sesi
      try {
        await webLogout();
      } catch {}

      // Lanjut login ke server presensi dengan IMEI hasil web
      const ok = await doLogin(
        selected,
        { nip, password, imei },
        { showErrors: true, connectingUi: true, allowRecovery: false },
      );
      if (!ok) {
        setNeedsCreds(true);
      }
    } catch (err: any) {
      const msg = err?.message || 'Verifikasi web gagal.';
      setError(msg);
      await loadCaptcha(
        /captcha/i.test(String(msg))
          ? 'Captcha salah/kadaluarsa. Captcha baru dimuat.'
          : 'Coba verifikasi ulang. Captcha baru dimuat.',
      );
    } finally {
      setRecoveryBusy(false);
    }
  };

  const selectedSaved = selected ? (savedMap[selected] ?? null) : null;
  const selectedSavedAccounts = selected
    ? (savedAccountsMap[selected] ?? [])
    : [];

  // Back Android: dari formulir kembali ke daftar server, dari Preset kembali ke Server.
  useBackButton(!!selected || hubTab === 'preset', () => {
    if (hubTab === 'preset') setHubTab('server');
    else {
      setSelected(null);
      setError(null);
      setConnecting(false);
      setNeedsCreds(false);
      resetRecovery();
    }
    return true;
  });

  return {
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
    visibleProfiles,
    savedMap,
    setError,
    setSavedMap,
    canEditServerCreds,
    setSelected,
    setNeedsCreds,
    doLogin,
    connecting,
    needsCreds,
    recoveryOpen,
    setConnecting,
    resetRecovery,
    profile,
    error,
    selectedSaved,
    submit,
    selectedSavedAccounts,
    setNip,
    setPassword,
    setRecoveredImei,
    setRecoveryOpen,
    nip,
    refreshSavedForProfile,
    showPass,
    password,
    setShowPass,
    loading,
    recoveryBusy,
    savedAccountsMap,
    openRecovery,
    submitRecovery,
    captchaUrl,
    captchaLoading,
    loadCaptcha,
    captchaText,
    setCaptchaText,
    captchaInfo,
    recoveredImei,
    isDesktopTauri,
    autostartOn,
    toggleAutostart,
    autostartBusy,
    showManage,
  };
}

export type DataHub = ReturnType<typeof useServerHub>;
