/** Menyusun jadwal semua akun untuk mesin preset native. */
import { loadAppAuthSession } from './appAuthSession';
import { bacaTitik } from './lokasiTersimpan';
import { bacaSemuaKredensial } from './loginCredsStore';
import { loadNativeSessionContext } from './nativeSessionContextStore';
import {
  bacaSemuaPreset,
  waktuAcakPreset,
  type PresetOtomatisasi,
} from './presetOtomatisasi';
import { imeiStabil } from './serverAutoLogin';
import { SERVER_PROFILES, type ServerProfileConfig } from './envConfig';

export interface JadwalAkun {
  profile_id: string;
  gateway_url: string;
  scheduler_enabled: boolean;
  username: string;
  akun: string;
  peran: string;
  sandi: string;
  bkd: { api_key: string; imei: string; last_latlong: string };
  unified_presets: PresetOtomatisasi[];
  locations: { id: string; latitude: number; longitude: number }[];
}

interface SumberAkun {
  nip: string;
  sandi: string;
  imei: string;
  apiKey: string;
  lokasiTerakhir: string;
  presets: PresetOtomatisasi[];
  titik: { id: string; latitude: number; longitude: number }[];
}

const teks = (...nilai: unknown[]): string => {
  for (const n of nilai) if (typeof n === 'string' && n.trim()) return n.trim();
  return '';
};

export function susunJadwal(
  profil: Pick<ServerProfileConfig, 'id' | 'gatewayUrl'>,
  pemilik: { akun: string; peran: string; aktif: boolean },
  sumber: SumberAkun,
): JadwalAkun {
  return {
    profile_id: profil.id,
    gateway_url: profil.gatewayUrl,
    scheduler_enabled: pemilik.aktif,
    username: sumber.nip,
    akun: pemilik.akun,
    peran: pemilik.peran,
    sandi: sumber.sandi,
    bkd: {
      api_key: sumber.apiKey,
      imei: sumber.imei,
      last_latlong: sumber.lokasiTerakhir,
    },
    unified_presets: sumber.presets,
    locations: sumber.titik.map((t) => ({
      id: String(t.id),
      latitude: Number(t.latitude),
      longitude: Number(t.longitude),
    })),
  };
}

/** Akun aplikasi yang sedang masuk; kuncinya sama dengan kunci kredensial server. */
export function akunAplikasi(): {
  akun: string;
  peran: 'admin' | 'user';
} | null {
  const sesi = loadAppAuthSession();
  if (!sesi) return null;
  const akun = (
    sesi.user?.username || (sesi.role === 'admin' ? 'admin' : 'user')
  ).toLowerCase();
  return { akun, peran: sesi.role };
}

/**
 * Jadwal lengkap semua akun server milik akun aplikasi ini.
 *
 * Melempar bila ada yang gagal dibaca: mesin mengganti seluruh jadwalnya dengan hasil ini, jadi
 * hasil yang terpotong akan mematikan preset yang masih dipakai.
 */
export async function kumpulkanJadwal(
  aktif: boolean,
): Promise<Record<string, JadwalAkun>> {
  const pemilik = akunAplikasi();
  if (!pemilik) throw new Error('Belum masuk ke TETUKO.');
  const hasil: Record<string, JadwalAkun> = {};
  for (const profil of SERVER_PROFILES) {
    const daftar = await bacaSemuaKredensial(profil.id, pemilik.akun);
    for (const akunServer of daftar) {
      const nip = akunServer.nip.trim();
      if (!nip) continue;
      const [presets, titik, sesi] = await Promise.all([
        bacaSemuaPreset(nip, profil.id),
        bacaTitik(nip, profil.id),
        loadNativeSessionContext(profil.id, nip),
      ]);
      hasil[`${profil.id}::${nip}`] = susunJadwal(
        profil,
        { ...pemilik, aktif },
        {
          nip,
          sandi: akunServer.password,
          imei: teks(sesi?.imei, akunServer.imei) || imeiStabil(nip, profil.id),
          apiKey: teks(sesi?.apiKey, sesi?.api_key),
          lokasiTerakhir: teks(sesi?.lastLatLong, sesi?.last_latlong),
          presets,
          titik,
        },
      );
    }
  }
  return hasil;
}

/** Jam preset hari ini untuk isi notifikasi tetap Android. */
export function ringkasJadwal(
  jadwal: Record<string, JadwalAkun>,
  label: (profileId: string) => string,
  tanggal: string,
  hari: number,
): string {
  const perServer = new Map<string, Set<string>>();
  for (const j of Object.values(jadwal)) {
    for (const p of j.unified_presets) {
      if (!p.aktif || !(p.hariAktif as number[]).includes(hari)) continue;
      const jam = waktuAcakPreset(p.id, tanggal, p.jamMulai, p.jamSelesai);
      if (!jam) continue;
      const daftar = perServer.get(j.profile_id) ?? new Set<string>();
      daftar.add(jam);
      perServer.set(j.profile_id, daftar);
    }
  }
  if (perServer.size === 0) return 'Tidak ada preset untuk hari ini.';
  return [...perServer]
    .map(([id, jam]) => `${label(id)} ${[...jam].sort().join(', ')}`)
    .join(' • ');
}
