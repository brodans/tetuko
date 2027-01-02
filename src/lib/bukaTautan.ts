import { isTauriRuntime } from './nativeAutomation';

/** Membuka tautan di browser perangkat, bukan di dalam jendela aplikasi. */
export async function bukaTautan(url: string): Promise<void> {
  if (isTauriRuntime()) {
    const { openUrl } = await import('@tauri-apps/plugin-opener');
    await openUrl(url);
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}
