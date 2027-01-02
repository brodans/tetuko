/** Perintah ke mesin preset native. */
import { invoke } from '@tauri-apps/api/core';
import type { JadwalAkun } from './sinkronPreset';

export function isTauriRuntime(): boolean {
  return (
    typeof window !== 'undefined' &&
    ('__TAURI_INTERNALS__' in window || '__TAURI__' in window)
  );
}

/** Ganti seluruh jadwal mesin. Akun yang tidak ada di sini berhenti dijadwalkan. */
export async function syncNativeAutomation(
  profiles: Record<string, JadwalAkun>,
): Promise<void> {
  await invoke('automation_sync', { payload: { profiles } });
}

export async function setNativeScheduler(enabled: boolean): Promise<void> {
  try {
    await invoke('automation_set_scheduler', { enabled });
  } catch (e) {
    console.warn('[preset] Status penjadwal belum sampai ke mesin:', e);
  }
}

export async function getNativeAutomationState(): Promise<unknown> {
  try {
    return await invoke('automation_get_state');
  } catch {
    return null;
  }
}
