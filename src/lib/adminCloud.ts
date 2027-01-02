/**
 * Identitas admin di server.
 *
 * Kata sandi di layar masuk hanya membuka tampilan admin. Yang memberi hak menulis adalah akun
 * Firebase Auth ini, yang diperiksa `firestore.rules`, sehingga mengubah data di perangkat sendiri
 * tidak menghasilkan hak apa pun.
 */
import { app } from './firebase';

const EMAIL =
  import.meta.env.VITE_ADMIN_EMAIL ||
  `admin@${import.meta.env.VITE_FIREBASE_PROJECT_ID}.firebaseapp.com`;

async function layanan() {
  const fb = await import('firebase/auth');
  let auth;
  try {
    // Tanpa popup, jadi tidak memuat halaman bantu dari luar di dalam aplikasi native.
    auth = fb.initializeAuth(app, {
      persistence: fb.indexedDBLocalPersistence,
    });
  } catch {
    auth = fb.getAuth(app);
  }
  await auth.authStateReady();
  return { fb, auth };
}

/** Pulihkan sesi admin tersimpan sebelum data admin diminta. */
export async function siapkanAdminCloud(): Promise<boolean> {
  try {
    return Boolean((await layanan()).auth.currentUser);
  } catch (err) {
    console.warn('[admin] Sesi server belum pulih:', err);
    return false;
  }
}

export async function masukAdminCloud(sandi: string): Promise<boolean> {
  try {
    const { fb, auth } = await layanan();
    await fb.signInWithEmailAndPassword(auth, EMAIL, sandi);
    return true;
  } catch (err) {
    console.warn('[admin] Akun server belum bisa dipakai:', err);
    return false;
  }
}

/** Samakan kata sandi akun server dengan kata sandi admin yang baru. */
export async function gantiSandiAdminCloud(
  lama: string,
  baru: string,
): Promise<void> {
  const { fb, auth } = await layanan();
  if (!auth.currentUser) return;
  await fb.signInWithEmailAndPassword(auth, EMAIL, lama);
  await fb.updatePassword(auth.currentUser, baru);
}

export async function keluarAdminCloud(): Promise<void> {
  try {
    const { fb, auth } = await layanan();
    await fb.signOut(auth);
  } catch {
    /* Belum pernah masuk. */
  }
}
