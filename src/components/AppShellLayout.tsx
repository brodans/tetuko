import { useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Menu, X, LogOut, ChevronLeft } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { APP_LOGO } from '../lib/appIdentity';
import { useBackButton } from '../hooks/useBackButton';
import { useMediaQuery } from '../hooks/useMediaQuery';
import TombolTema from './ui/TombolTema';
import AkunDropdown, { type AkunDropdownItem } from './ui/AkunDropdown';

const KUNCI_CIUT = 'tetuko_sidebar_ciut';

export interface ShellPage {
  id: string;
  label: string;
  icon: LucideIcon;
  group?: string;
}

export interface ShellGroup {
  id: string;
  label: string;
  pages: ShellPage[];
}

export interface ShellAccount {
  displayName: string;
  photoUrl?: string | null;
  roleLabel?: string;
  subtitle?: string;
  items?: AkunDropdownItem[];
}

interface AppShellLayoutProps {
  brandTitle: string;
  brandSubtitle?: string;
  pages?: ShellPage[];
  groups?: ShellGroup[];
  activePageId: string;
  onSelectPage: (id: string) => void;
  onLogout: () => void;
  isDarkMode: boolean;
  toggleDarkMode: () => void;
  headerTitle: string;
  headerSubtitle?: string;
  children: ReactNode;
  collapsible?: boolean;
  footer?: ReactNode;
  account?: ShellAccount;
  statusLabel?: string;
  statusTone?: 'emerald' | 'amber' | 'slate';
  showSidebarAccount?: boolean;
  rightPanel?: ReactNode;
}

export default function AppShellLayout({
  brandTitle,
  brandSubtitle,
  pages,
  groups,
  activePageId,
  onSelectPage,
  onLogout,
  isDarkMode,
  toggleDarkMode,
  headerTitle,
  headerSubtitle,
  children,
  collapsible = true,
  footer,
  account,
  statusLabel,
  statusTone = 'slate',
  showSidebarAccount = true,
  rightPanel,
}: AppShellLayoutProps) {
  const [menuTerbuka, setMenuTerbuka] = useState(false);
  const [ciut, setCiut] = useState(() => {
    try {
      return localStorage.getItem(KUNCI_CIUT) === '1';
    } catch {
      return false;
    }
  });
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const mini = ciut && isDesktop;

  const ubahCiut = () =>
    setCiut((v) => {
      try {
        localStorage.setItem(KUNCI_CIUT, v ? '0' : '1');
      } catch {}
      return !v;
    });

  // Tombol Back Android dan Escape menutup laci menu lebih dulu.
  useBackButton(menuTerbuka && !isDesktop, () => {
    setMenuTerbuka(false);
    return true;
  });
  useEffect(() => {
    if (!menuTerbuka) return;
    const tutup = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuTerbuka(false);
    };
    window.addEventListener('keydown', tutup);
    return () => window.removeEventListener('keydown', tutup);
  }, [menuTerbuka]);

  const navItems = (list: ShellPage[]) =>
    list.map((p) => {
      const Icon = p.icon;
      return (
        <button
          key={p.id}
          type="button"
          onClick={() => {
            onSelectPage(p.id);
            setMenuTerbuka(false);
          }}
          className="sb-link"
          aria-current={p.id === activePageId ? 'page' : undefined}
          aria-label={p.label}
          title={mini ? p.label : undefined}
        >
          <span className="sb-chip">
            <Icon />
          </span>
          <span className="sb-label">{p.label}</span>
        </button>
      );
    });

  const statusStyles = {
    emerald:
      'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    amber:
      'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300',
    slate: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300',
  }[statusTone];

  const accountItems: AkunDropdownItem[] =
    account?.items && account.items.length > 0
      ? account.items
      : [
          {
            id: 'logout',
            label: 'Keluar / Ganti Server',
            hint: 'Kembali ke pilihan server',
            icon: <LogOut className="w-4 h-4 text-rose-500" />,
            tone: 'danger',
            onClick: onLogout,
          },
        ];

  const inisial = (account?.displayName || '?')
    .trim()
    .slice(0, 1)
    .toUpperCase();

  return (
    <div className="poni-workspace app-canvas relative flex h-[100svh] w-full overflow-hidden font-sans text-slate-800 dark:text-slate-200">
      <aside
        className="sb-laci"
        data-open={menuTerbuka}
        data-mini={mini}
        aria-label="Menu utama"
      >
        <div className="sb" data-mini={mini}>
          <div className="sb-head">
            <img
              src={APP_LOGO}
              alt=""
              className="h-11 w-11 shrink-0 object-contain"
            />
            {!mini && (
              <div className="min-w-0 flex-1">
                <span className="sb-name">{brandTitle}</span>
                {brandSubtitle && (
                  <span className="sb-tag">{brandSubtitle}</span>
                )}
              </div>
            )}
            {!isDesktop && (
              <button
                type="button"
                onClick={() => setMenuTerbuka(false)}
                className="sb-icon"
                aria-label="Tutup menu"
              >
                <X />
              </button>
            )}
          </div>

          {collapsible && isDesktop && (
            <button
              type="button"
              onClick={ubahCiut}
              className="sb-toggle"
              aria-label={ciut ? 'Perluas menu' : 'Ciutkan menu'}
              title={ciut ? 'Perluas menu' : 'Ciutkan menu'}
            >
              <ChevronLeft />
            </button>
          )}

          <nav className="sb-scroll">
            {groups && groups.length > 0 ? (
              groups.map((g) => (
                <div key={g.id} className="sb-section" aria-label={g.label}>
                  {navItems(g.pages)}
                </div>
              ))
            ) : (
              <div className="sb-section">{navItems(pages || [])}</div>
            )}
          </nav>

          <div className="sb-foot">
            {account && showSidebarAccount && (
              <>
                <span
                  className="sb-avatar overflow-hidden"
                  title={account.displayName}
                >
                  {account.photoUrl ? (
                    <img
                      src={account.photoUrl}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    inisial
                  )}
                </span>
                {!mini && (
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-white">
                      {account.displayName}
                    </p>
                    <p className="truncate text-xs text-[#9fb3d1]">
                      {account.subtitle || account.roleLabel || ''}
                    </p>
                  </div>
                )}
              </>
            )}
            <button
              type="button"
              onClick={onLogout}
              className="sb-icon"
              aria-label="Keluar atau ganti server"
              title="Keluar / Ganti Server"
            >
              <LogOut />
            </button>
          </div>
        </div>
      </aside>

      <AnimatePresence>
        {menuTerbuka && !isDesktop && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-[35] bg-slate-950/60"
            onClick={() => setMenuTerbuka(false)}
          />
        )}
      </AnimatePresence>

      <div className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col">
        <header className="poni-header app-bar relative z-30 flex shrink-0 items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <button
              type="button"
              onClick={() => setMenuTerbuka(true)}
              className="-ml-2 grid h-11 w-11 shrink-0 place-items-center rounded-xl text-slate-600 hover:bg-slate-500/10 dark:text-slate-300 lg:hidden"
              aria-label="Buka menu"
              aria-expanded={menuTerbuka}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h2 className="truncate text-lg font-bold leading-tight tracking-tight text-slate-900 dark:text-slate-100">
                {headerTitle}
              </h2>
              {headerSubtitle && (
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {headerSubtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            {statusLabel && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 text-xs font-semibold sm:px-2.5 ${statusStyles}`}
                title={statusLabel}
              >
                <span
                  className={`h-2 w-2 rounded-full ${statusTone === 'emerald' ? 'bg-emerald-500' : statusTone === 'amber' ? 'bg-amber-500' : 'bg-slate-400'}`}
                />
                <span className="sr-only sm:not-sr-only">{statusLabel}</span>
              </span>
            )}
            <TombolTema isDarkMode={isDarkMode} onToggle={toggleDarkMode} />
            {account && (
              <AkunDropdown
                displayName={account.displayName}
                photoUrl={account.photoUrl || undefined}
                roleLabel={account.roleLabel}
                subtitle={account.subtitle}
                items={accountItems}
              />
            )}
          </div>
        </header>

        <div className="konten-gulir custom-scrollbar relative flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
          <main className="poni-konten mx-auto min-h-full w-full min-w-0 max-w-[1440px] flex-none overflow-x-hidden">
            {children}
          </main>
        </div>
      </div>

      {rightPanel}
      {footer}
    </div>
  );
}
