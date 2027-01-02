import { isTauriRuntime } from './nativeAutomation';
import { encryptPayload, decryptPayload } from './encryption';
import { appStorage } from './appStorage';

const KEY = 'tetuko_remember_app_login_v1';

export interface RememberedAppLogin {
  username: string;
  password: string;
}

function readRaw(): string | null {
  try {
    // Canonical: appStorage (IndexedDB-backed, Tauri-safe). Fallback: localStorage.
    const v = appStorage.getItem(KEY);
    if (v) return v;
    if (typeof window !== 'undefined') return window.localStorage.getItem(KEY);
  } catch {}
  return null;
}

function writeRaw(val: string): void {
  try {
    appStorage.setItem(KEY, val);
  } catch {}
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(KEY, val);
  } catch {}
}

function removeRaw(): void {
  try {
    appStorage.removeItem(KEY);
  } catch {}
  try {
    if (typeof window !== 'undefined') window.localStorage.removeItem(KEY);
  } catch {}
}

export function loadRememberedAppLogin(): RememberedAppLogin | null {
  if (!isTauriRuntime()) return null;
  try {
    const raw = readRaw();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as any;
    if (!parsed || parsed.remember !== true || !parsed.payload) return null;
    const dec = decryptPayload(String(parsed.payload)) as any;
    const username = typeof dec?.username === 'string' ? dec.username : '';
    const password = typeof dec?.password === 'string' ? dec.password : '';
    if (!username || !password) return null;
    // pastikan tersimpan di storage canonical
    writeRaw(raw);
    return { username, password };
  } catch {
    return null;
  }
}

export function saveRememberedAppLogin(data: RememberedAppLogin): void {
  if (!isTauriRuntime()) return;
  try {
    const payload = encryptPayload({
      username: data.username,
      password: data.password,
      t: Date.now(),
    });
    writeRaw(JSON.stringify({ remember: true, payload }));
  } catch {
    // ignore
  }
}

export function clearRememberedAppLogin(): void {
  removeRaw();
}

export function hasRememberedAppLogin(): boolean {
  if (!isTauriRuntime()) return false;
  try {
    const raw = readRaw();
    if (!raw) return false;
    const parsed = JSON.parse(raw) as any;
    return parsed?.remember === true && !!parsed?.payload;
  } catch {
    return false;
  }
}
