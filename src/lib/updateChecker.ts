import { APP_VERSION } from './appIdentity';

export type UpdateAsset = {
  name: string;
  url: string;
  size: number;
  /** `sha256:...` dari GitHub; wajib cocok sebelum dipasang. */
  digest?: string;
};

export type UpdateInfo = {
  currentVersion: string;
  latestVersion: string;
  tag: string;
  name: string;
  body: string;
  htmlUrl: string;
  publishedAt?: string;
  hasUpdate: boolean;
  apk?: UpdateAsset;
  appImage?: UpdateAsset;
  deb?: UpdateAsset;
};

const REPO = 'brodans/tetuko';

function normalizeVersion(v: string): string {
  return String(v || '')
    .trim()
    .replace(/^v/i, '');
}

export function compareVersions(a: string, b: string): number {
  const pa = normalizeVersion(a)
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const pb = normalizeVersion(b)
    .split('.')
    .map((n) => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

function pickAsset(assets: any[], ext: string): UpdateAsset | undefined {
  const found = (assets || []).find((a) =>
    String(a?.name || '')
      .toLowerCase()
      .endsWith(ext),
  );
  if (!found?.browser_download_url) return undefined;
  return {
    name: String(found.name || ''),
    url: String(found.browser_download_url),
    size: Number(found.size || 0),
    digest: found.digest ? String(found.digest) : undefined,
  };
}

export async function checkLatestRelease(): Promise<UpdateInfo> {
  const res = await fetch(
    `https://api.github.com/repos/${REPO}/releases/latest`,
    {
      headers: { Accept: 'application/vnd.github+json' },
    },
  ).catch(() => {
    throw new Error(
      'Tidak bisa terhubung ke GitHub. Periksa koneksi internet.',
    );
  });
  if (!res.ok) {
    if (res.status === 404) {
      return {
        currentVersion: APP_VERSION,
        latestVersion: APP_VERSION,
        tag: '',
        name: 'Belum ada rilis',
        body: '',
        htmlUrl: `https://github.com/${REPO}/releases`,
        hasUpdate: false,
      };
    }
    throw new Error(
      res.status === 403
        ? 'Terlalu sering memeriksa. Coba lagi beberapa menit lagi.'
        : `Pembaruan tidak bisa diperiksa (${res.status}).`,
    );
  }
  const data = await res.json();
  const tag = String(data?.tag_name || '');
  const latestVersion = normalizeVersion(tag || data?.name || APP_VERSION);
  const assets = Array.isArray(data?.assets) ? data.assets : [];
  return {
    currentVersion: APP_VERSION,
    latestVersion,
    tag,
    name: String(data?.name || tag || 'Rilis Terbaru'),
    body: String(data?.body || ''),
    htmlUrl: String(data?.html_url || `https://github.com/${REPO}/releases`),
    publishedAt: data?.published_at ? String(data.published_at) : undefined,
    hasUpdate: compareVersions(latestVersion, APP_VERSION) > 0,
    apk: pickAsset(assets, '.apk'),
    appImage: pickAsset(assets, '.appimage'),
    deb: pickAsset(assets, '.deb'),
  };
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '-';
  const units = ['B', 'KB', 'MB', 'GB'];
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v >= 10 || i === 0 ? v.toFixed(0) : v.toFixed(1)} ${units[i]}`;
}
