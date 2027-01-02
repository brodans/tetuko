import { type HasilImei } from '../../lib/webPresensi';
import { type WebPresensiTab } from '../../context/AppContext';

export function sesiKey(profileId: string) {
  return `portal:web-presensi-session:${profileId}`;
}

export interface SesiWebTersimpan {
  versi: 1;
  username: string;
  nip: string;
  hasilImei: HasilImei;
  tab: WebPresensiTab;
}

export function hapusSesiWeb(profileId: string) {
  try {
    sessionStorage.removeItem(sesiKey(profileId));
  } catch {}
}

export function bacaSesiWeb(
  username: string,
  profileId: string,
): SesiWebTersimpan | null {
  try {
    const raw = sessionStorage.getItem(sesiKey(profileId));
    if (!raw) return null;
    const nilai: any = JSON.parse(raw);
    if (
      !nilai ||
      nilai.versi !== 1 ||
      nilai.username !== username ||
      typeof nilai.nip !== 'string'
    ) {
      hapusSesiWeb(profileId);
      return null;
    }
    const hasil = nilai.hasilImei;
    if (!hasil || typeof hasil !== 'object') {
      hapusSesiWeb(profileId);
      return null;
    }
    const profil = hasil.profil;
    const profilValid =
      profil === null ||
      (typeof profil === 'object' && typeof profil.nip === 'string');
    if (!profilValid) {
      hapusSesiWeb(profileId);
      return null;
    }
    const allowedTabs = ['imei', 'kehadiran', 'detail', 'perizinan'];
    if (!allowedTabs.includes(String(nilai.tab))) {
      hapusSesiWeb(profileId);
      return null;
    }
    return {
      versi: 1,
      username,
      nip: nilai.nip,
      hasilImei: { imei: hasil.imei ?? null, profil: profil ?? null },
      tab: nilai.tab,
    };
  } catch {
    hapusSesiWeb(profileId);
    return null;
  }
}

export function adaSesiWebTersimpan(
  username: string,
  profileId: string,
): boolean {
  if (!username) return false;
  try {
    return !!bacaSesiWeb(username, profileId);
  } catch {
    return false;
  }
}
