import React from 'react';
import { AUTOMATION_AVAILABLE } from '../lib/deployMode';
import {
  Camera,
  FileCheck,
  FileText,
  Globe,
  Home,
  MapPin,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import PageSkeleton from '../components/ui/PageSkeleton';

type PageModule = { default: React.ComponentType };
const pageImporters = {
  tabBeranda: () => import('../pages/Beranda'),
  tabPresensi: () => import('../pages/Presensi'),
  tabPerizinan: () => import('../pages/Perizinan'),
  tabLaporan: () => import('../pages/Laporan'),
  tabLokasiAbsen: () => import('../pages/LokasiAbsen'),
  tabWeb: () => import('../pages/WebPresensi'),
  ...(AUTOMATION_AVAILABLE
    ? { tabPresetOtomatisasi: () => import('../pages/PresetOtomatisasi') }
    : {}),
} as Record<string, () => Promise<PageModule>>;

const pageModuleCache = new Map<string, Promise<PageModule>>();
const loadPageModule = (pageId: string): Promise<PageModule> => {
  const importer = pageImporters[pageId as keyof typeof pageImporters];
  if (!importer)
    return Promise.reject(new Error(`Halaman ${pageId} tidak tersedia.`));
  const cached = pageModuleCache.get(pageId);
  if (cached) return cached;
  const promise = importer().catch((error) => {
    pageModuleCache.delete(pageId);
    throw error;
  });
  pageModuleCache.set(pageId, promise);
  return promise;
};
function LazyPage({ pageId }: { pageId: string }) {
  const module = React.use(loadPageModule(pageId));
  const Component = module.default;
  return <Component />;
}
const lazyPage =
  (pageId: string): React.ComponentType =>
  () => <LazyPage pageId={pageId} />;
const Beranda = lazyPage('tabBeranda');
const Presensi = lazyPage('tabPresensi');
const Perizinan = lazyPage('tabPerizinan');
const Laporan = lazyPage('tabLaporan');
const LokasiAbsen = lazyPage('tabLokasiAbsen');
const WebPresensi = lazyPage('tabWeb');
const PresetOtomatisasi = AUTOMATION_AVAILABLE
  ? lazyPage('tabPresetOtomatisasi')
  : null;

interface PageDefinition {
  id: string;
  icon: LucideIcon;
  label: string;
  component: React.ComponentType;
}
export const BKD_PAGES: PageDefinition[] = [
  { id: 'tabBeranda', icon: Home, label: 'Beranda', component: Beranda },
  { id: 'tabPresensi', icon: Camera, label: 'Presensi', component: Presensi },
  {
    id: 'tabPerizinan',
    icon: FileCheck,
    label: 'Perizinan',
    component: Perizinan,
  },
  { id: 'tabLaporan', icon: FileText, label: 'Laporan', component: Laporan },
  {
    id: 'tabLokasiAbsen',
    icon: MapPin,
    label: 'Lokasi Absen',
    component: LokasiAbsen,
  },
  ...(AUTOMATION_AVAILABLE && PresetOtomatisasi
    ? [
        {
          id: 'tabPresetOtomatisasi',
          icon: Zap,
          label: 'Preset Auto',
          component: PresetOtomatisasi,
        } as PageDefinition,
      ]
    : []),
  { id: 'tabWeb', icon: Globe, label: 'WEB', component: WebPresensi },
];

export function PageFallback({ pageId }: { pageId?: string }) {
  const [showReset, setShowReset] = React.useState(false);
  React.useEffect(() => {
    const t = setTimeout(() => setShowReset(true), 8000);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="relative">
      <PageSkeleton pageId={pageId} />
      {showReset && (
        <div className="mt-4 flex justify-center">
          <button
            onClick={() => {
              try {
                localStorage.removeItem('presensi_local_session_v1');
                sessionStorage.clear();
              } catch {}
              window.location.href = window.location.pathname + '?reset=1';
            }}
            className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-100 text-xs font-semibold"
          >
            Terlalu lama? Reset & ke Login
          </button>
        </div>
      )}
    </div>
  );
}
