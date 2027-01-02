import type { ServerProfileId } from './serverProfiles';

export type RouteInfo =
  | { kind: 'masuk' }
  | { kind: 'login' }
  | { kind: 'app'; profileId: ServerProfileId; pageId: string };

import { AUTOMATION_AVAILABLE } from './deployMode';

export const BKD_PAGE_TO_SLUG: Record<string, string> = {
  tabBeranda: 'beranda',
  tabPresensi: 'presensi',
  tabPerizinan: 'izin',
  tabLaporan: 'laporan',
  tabLokasiAbsen: 'lokasi',
  ...(AUTOMATION_AVAILABLE ? { tabPresetOtomatisasi: 'preset' } : {}),
  tabWeb: 'web',
};
export const BKD_SLUG_TO_PAGE: Record<string, string> = Object.fromEntries(
  Object.entries(BKD_PAGE_TO_SLUG).map(([k, v]) => [v, k]),
);

export function defaultPageForProfile(
  _profileId: ServerProfileId,
  _mode: string,
): string {
  return 'tabBeranda';
}

export function pageToPath(
  profileId: ServerProfileId,
  _mode: string,
  pageId: string,
): string {
  const slug = BKD_PAGE_TO_SLUG[pageId] || 'beranda';
  return '/' + profileId + '/' + slug;
}

export function pathToRoute(pathname: string): RouteInfo {
  const clean = (pathname || '/').split('?')[0].split('#')[0];
  const parts = clean.split('/').filter(Boolean);
  if (parts.length === 0) return { kind: 'masuk' };
  if (parts.length === 1 && parts[0] === 'masuk') return { kind: 'masuk' };
  if (parts.length === 1 && parts[0] === 'login') return { kind: 'login' };
  if (parts.length >= 2) {
    // pageId field carries slug here; caller resolves to actual page id with profile mode
    return {
      kind: 'app',
      profileId: parts[0] as ServerProfileId,
      pageId: parts[1],
    };
  }
  // legacy/unknown -> masuk (gate)
  return { kind: 'masuk' };
}

export function slugToPageId(
  profileId: string,
  _mode: string,
  slug: string,
): string {
  return BKD_SLUG_TO_PAGE[slug] || defaultPageForProfile(profileId, _mode);
}

export function navigateTo(path: string, replace = false) {
  if (typeof window === 'undefined') return;
  if (replace) window.history.replaceState({}, '', path);
  else window.history.pushState({}, '', path);
}
