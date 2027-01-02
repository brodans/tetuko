import { useAppContext } from '../context/AppContext';
import { usePresensiServerOnline } from '../hooks/usePresensiServerOnline';
import { loadAppAuthSession } from '../lib/appAuthSession';
import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { BKD_PAGES, PageFallback } from './halaman';
import { isMenuAllowed } from '../lib/appUserManager';
import { navigateTo, pageToPath, slugToPageId } from '../lib/routes';
import { useBackButton } from '../hooks/useBackButton';
import { rpcLogout } from '../lib/apiCalls';
import { tandaiKeluarServer } from '../lib/serverAutoLogin';
import { apiUrl } from '../lib/apiBase';
import AppShellLayout from '../components/AppShellLayout';
import { AUTOMATION_AVAILABLE } from '../lib/deployMode';
import GlobalPresetScheduler from '../components/GlobalPresetScheduler';
import DeveloperInspector from '../components/DeveloperInspector';
import { Code2, KeyRound, LogOut } from 'lucide-react';
import ProfilServerAkunModal from '../components/ProfilServerAkunModal';
import { ConfirmLogoutModal } from './ConfirmLogoutModal';

export function BkdShell({
  isDarkMode,
  toggleDarkMode,
  devInspectorOpen,
  onToggleInspector,
  routePageSlug,
}: {
  isDarkMode: boolean;
  toggleDarkMode: () => void;
  devInspectorOpen: boolean;
  onToggleInspector: () => void;
  routePageSlug?: string | null;
}) {
  const {
    pegawai,
    activePage,
    setActivePage,
    logout,
    serverProfile,
    loginForm,
  } = useAppContext();
  const serverStatus = usePresensiServerOnline();
  const appSession = loadAppAuthSession();
  const [profilServerOpen, setProfilServerOpen] = useState(false);
  const allowedBkdPages = useMemo(
    () =>
      BKD_PAGES.filter((p) =>
        isMenuAllowed(
          appSession?.permissions as any,
          serverProfile.id,
          p.id,
          (appSession?.role as any) || 'user',
        ),
      ),
    [appSession, serverProfile.id],
  );
  const lastAppliedRouteSlug = React.useRef<string | null | undefined>(
    undefined,
  );

  // Sinkronkan hanya saat slug URL berubah dari luar (refresh/deep-link/popstate), bukan saat klik menu internal.
  React.useEffect(() => {
    if (!pegawai) return;
    if (routePageSlug === lastAppliedRouteSlug.current) return;
    lastAppliedRouteSlug.current = routePageSlug;
    if (!routePageSlug) return;
    const pid = slugToPageId(
      serverProfile.id,
      serverProfile.mode,
      routePageSlug,
    );
    if (pid && pid !== activePage) setActivePage(pid);
  }, [
    pegawai,
    routePageSlug,
    serverProfile.id,
    serverProfile.mode,
    activePage,
    setActivePage,
  ]);

  React.useEffect(() => {
    if (!pegawai) return;
    // Hindari menimpa URL deep-link saat sinkronisasi awal dari route slug
    if (routePageSlug) {
      const expectedPid = slugToPageId(
        serverProfile.id,
        serverProfile.mode,
        routePageSlug,
      );
      if (expectedPid && expectedPid !== activePage) return;
    }
    const path = pageToPath(serverProfile.id, serverProfile.mode, activePage);
    if (window.location.pathname !== path) navigateTo(path, true);
  }, [
    pegawai,
    activePage,
    serverProfile.id,
    serverProfile.mode,
    routePageSlug,
  ]);

  useEffect(() => {
    if (!pegawai) return;
    const allowed = allowedBkdPages.some((p) => p.id === activePage);
    if (!allowed) {
      const fallback = allowedBkdPages[0]?.id || 'tabBeranda';
      if (fallback !== activePage) setActivePage(fallback);
    }
  }, [pegawai, activePage, allowedBkdPages, setActivePage]);

  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  // Back Android: dari halaman lain kembali ke halaman pertama sebelum aplikasi turun ke latar.
  const halamanUtama = allowedBkdPages[0]?.id;
  useBackButton(!!halamanUtama && activePage !== halamanUtama, () => {
    setActivePage(halamanUtama!);
    return true;
  });

  if (!pegawai) return null;

  const effectivePageId = allowedBkdPages.some((p) => p.id === activePage)
    ? activePage
    : allowedBkdPages[0]?.id || 'tabBeranda';
  const page =
    allowedBkdPages.find((p) => p.id === effectivePageId) ?? BKD_PAGES[0];
  const Page = page.component;
  const doLogout = async () => {
    try {
      if ((pegawai as any).apiKey)
        await rpcLogout({
          apiKey: (pegawai as any).apiKey,
          imei: (pegawai as any).imei,
        });
    } catch {}
    try {
      tandaiKeluarServer(
        loginForm.username || (pegawai as any).nip || '',
        serverProfile.id,
      );
    } catch {}
    logout();
    setConfirmLogoutOpen(false);
    navigateTo('/login', true);
  };
  const requestLogout = () => setConfirmLogoutOpen(true);

  const displayName =
    (pegawai as any).nama ||
    (pegawai as any).nip ||
    loginForm.username ||
    'Pengguna';
  const nip = (pegawai as any).nip || loginForm.username || '';
  const rawPhoto = (pegawai as any).profilePic || (pegawai as any).foto || '';
  const accountPhotoUrl = rawPhoto
    ? rawPhoto.startsWith('data:') || rawPhoto.startsWith('blob:')
      ? rawPhoto
      : rawPhoto.startsWith('http://') || rawPhoto.startsWith('https://')
        ? apiUrl(`/api/proxy-image?path=${encodeURIComponent(rawPhoto)}`)
        : apiUrl(
            `/api/proxy-image?path=${encodeURIComponent(rawPhoto.startsWith('/') ? rawPhoto : `/${rawPhoto}`)}`,
          )
    : null;

  return (
    <>
      <AppShellLayout
        brandTitle={serverProfile.nama}
        brandSubtitle={serverProfile.label}
        pages={allowedBkdPages.map((p) => ({
          id: p.id,
          label: p.label,
          icon: p.icon,
        }))}
        activePageId={page.id}
        onSelectPage={setActivePage}
        onLogout={requestLogout}
        isDarkMode={isDarkMode}
        toggleDarkMode={toggleDarkMode}
        headerTitle={page.label}
        headerSubtitle={`${displayName}${nip ? ` · ${nip}` : ''}`}
        footer={AUTOMATION_AVAILABLE ? <GlobalPresetScheduler /> : undefined}
        statusLabel={serverStatus === 'online' ? 'Online' : 'Offline'}
        statusTone={serverStatus === 'online' ? 'emerald' : 'amber'}
        rightPanel={
          <DeveloperInspector
            enabled={devInspectorOpen}
            onClose={onToggleInspector}
          />
        }
        account={{
          displayName,
          photoUrl: accountPhotoUrl,
          roleLabel: serverProfile.label,
          subtitle: nip || serverProfile.nama,
          items: [
            {
              id: 'profil-server',
              label: 'Profil Akun Server',
              hint: 'Ubah profil dan password di server',
              icon: <KeyRound className="w-4 h-4 text-blue-500" />,
              onClick: () => setProfilServerOpen(true),
            },
            {
              id: 'dev-inspector',
              label: 'Developer Inspector',
              hint: devInspectorOpen
                ? 'Panel dev aktif (buka/tutup)'
                : 'Buka panel network/API inspector',
              icon: <Code2 className="w-4 h-4 text-sky-500" />,
              onClick: onToggleInspector,
            },
            {
              id: 'logout-server',
              label: 'Keluar / Ganti Server',
              hint: 'Putuskan sesi server dan kembali ke pilihan server',
              icon: <LogOut className="w-4 h-4 text-rose-500" />,
              tone: 'danger',
              onClick: requestLogout,
            },
          ],
        }}
      >
        <Suspense fallback={<PageFallback pageId={page.id} />}>
          <Page />
        </Suspense>
      </AppShellLayout>
      {profilServerOpen && (
        <ProfilServerAkunModal onClose={() => setProfilServerOpen(false)} />
      )}
      <ConfirmLogoutModal
        open={confirmLogoutOpen}
        onCancel={() => setConfirmLogoutOpen(false)}
        onConfirm={doLogout}
      />
    </>
  );
}
