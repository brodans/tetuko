// Unified cache manager (BKD server-session cache)

// ── BKD: server session cache ────────────────────────────────────────────────
const SESSION_CACHE_PREFIX = 'presensi_session_cache_';
const SESSION_CACHE_VERSION = 1;

export interface ServerSessionCache {
  version: number;
  apiKey: string;
  nip: string;
  pegawaiId: string;
  idLokasi: string;
  kodeInstansi: string;
  kodeUnor: string;
  nama: string;
  jabatan: string;
  instansi: string;
  departemen: string;
  group: string;
  profilePic: string;
  usingWajah: number;
  workCode: string;
  imei?: string;
  cachedAt: string;
}

function toSessionKey(username: string): string {
  const normalized = username.replace(/[^a-zA-Z0-9_]/g, '_');
  return `${SESSION_CACHE_PREFIX}${normalized}`;
}

export function setServerSessionCache(
  username: string,
  cache: Omit<ServerSessionCache, 'version' | 'cachedAt'>,
): void {
  try {
    const key = toSessionKey(username);
    const data: ServerSessionCache = {
      ...cache,
      version: SESSION_CACHE_VERSION,
      cachedAt: new Date().toISOString(),
    };
    sessionStorage.setItem(key, JSON.stringify(data));
  } catch (err) {
    console.warn('[cacheManager] Gagal menyimpan cache sesi server:', err);
  }
}

export function getServerSessionCache(
  username: string,
): ServerSessionCache | null {
  try {
    const key = toSessionKey(username);
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const data = JSON.parse(raw) as ServerSessionCache;
    if (!data || data.version !== SESSION_CACHE_VERSION || !data.apiKey)
      return null;
    return data;
  } catch {
    return null;
  }
}

export function clearServerSessionCache(username: string): void {
  try {
    sessionStorage.removeItem(toSessionKey(username));
  } catch (err) {
    console.warn('[cacheManager] Gagal menghapus cache sesi server:', err);
  }
}
