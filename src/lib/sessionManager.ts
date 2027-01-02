import type { PegawaiProfile } from '../context/AppContext';
import { getServerProfile, type ServerProfileId } from './serverProfiles';
import { db } from './firebase';
import { doc, setDoc, deleteDoc } from 'firebase/firestore';
import { encryptPayload } from './encryption';

// ─────────────────────────────────────────────────────────────────────────────
// BKD unified session (profile-based, localStorage)
// ─────────────────────────────────────────────────────────────────────────────
const STORAGE_KEY = 'presensi_local_session_v1';

export interface StoredSession {
  profile: PegawaiProfile;
  profileId: ServerProfileId;
  savedAt: number;
  nip?: string;
}

function isBrowser(): boolean {
  return typeof window !== 'undefined';
}

export function loadSession(): StoredSession | null {
  if (!isBrowser()) return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (
      !parsed?.profile ||
      typeof parsed.profile !== 'object' ||
      !parsed?.profileId
    )
      return null;
    // Pastikan profileId valid/terdaftar; tetap izinkan sesi walau apiKey kosong.
    getServerProfile(parsed.profileId);
    const profile = parsed.profile as any;
    const hasIdentity = Boolean(
      profile?.apiKey ||
      profile?.api_key ||
      profile?.token ||
      profile?.nip ||
      profile?.id ||
      profile?.pegawai_id ||
      profile?.nama,
    );
    if (!hasIdentity) return null;
    return parsed as StoredSession;
  } catch {
    return null;
  }
}

export function saveSession(
  profile: PegawaiProfile,
  profileId: ServerProfileId,
  nip?: string,
): void {
  if (!isBrowser()) return;
  try {
    const data: StoredSession = {
      profile,
      profileId,
      savedAt: Date.now(),
      nip,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    // Mirror ke Firestore (non-blocking) agar login/sesi tersimpan terpusat
    try {
      const key = `session_${profileId}`;
      const encrypted = encryptPayload({ ...data, profile: data.profile });
      void setDoc(
        doc(db, 'settings', key),
        { encrypted, updatedAt: new Date().toISOString() },
        { merge: true },
      ).catch(() => {});
    } catch {}
  } catch {
    /* ignore */
  }
}

export function clearAllSessions(): void {
  if (!isBrowser()) return;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {}
  try {
    // clear sessionStorage caches
    const keysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith('presensi_session_cache_')) keysToRemove.push(k);
    }
    keysToRemove.forEach((k) => sessionStorage.removeItem(k));
  } catch {}
  // Hapus mirror sesi di Firestore (best effort)
  for (const pid of ['jatim', 'madiun'] as const) {
    try {
      void deleteDoc(doc(db, 'settings', `session_${pid}`)).catch(() => {});
    } catch {}
  }
}

export function tokenAktif(): string {
  try {
    const s = loadSession();
    return String((s?.profile as any)?.apiKey || '');
  } catch {
    return '';
  }
}

export function touchSession(): void {
  /* no-op for BKD */
}
export function perbaruiTokenSesi(): boolean {
  return false;
}

// ─────────────────────────────────────────────────────────────────────────────
