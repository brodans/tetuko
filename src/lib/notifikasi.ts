import { isAndroidTetuko, showAndroidNotification } from './androidNative';

/**
 * Notifikasi native/web (Tauri desktop, Android bridge, atau Web Notification API).
 */
export async function kirimNotifikasiNative(
  title: string,
  message: string,
): Promise<void> {
  // Jembatan Android lebih dulu: memakai logo, kanal, dan aksi ketuk milik TETUKO.
  if (isAndroidTetuko() && showAndroidNotification(title, message)) return;

  // Tauri plugin-notification
  try {
    const { sendNotification, isPermissionGranted, requestPermission } =
      await import('@tauri-apps/plugin-notification');
    let permitted: boolean = await isPermissionGranted();
    if (!permitted) {
      const permission: string = await requestPermission();
      permitted = permission === 'granted';
    }
    if (permitted) {
      await sendNotification({ title, body: message });
      return;
    }
  } catch {
    // di luar Tauri / plugin tidak tersedia
  }

  // Web Notification API
  try {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'granted') {
        new Notification(title, { body: message, icon: '/assets/logo.svg' });
        return;
      }
      if (Notification.permission !== 'denied') {
        const perm = await Notification.requestPermission();
        if (perm === 'granted') {
          new Notification(title, { body: message, icon: '/assets/logo.svg' });
          return;
        }
      }
    }
  } catch {
    // abaikan
  }

  console.info(`[Notifikasi] ${title}: ${message}`);
}
