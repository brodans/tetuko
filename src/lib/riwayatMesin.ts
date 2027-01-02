/** Mengubah catatan mesin preset native menjadi riwayat yang ditampilkan halaman. */
import type { LogEksekusi } from './presetOtomatisasi';

export interface RiwayatMesin {
  profileId: string;
  username: string;
  log: LogEksekusi;
}

type Isi = Record<string, unknown>;
const objek = (nilai: unknown): Isi =>
  nilai && typeof nilai === 'object' ? (nilai as Isi) : {};
const teks = (nilai: unknown): string =>
  typeof nilai === 'string' ? nilai : '';

/** Satu kejadian `tetuko://automation-executed`. */
export function logDariKejadian(nilai: unknown): RiwayatMesin | null {
  const p = objek(nilai);
  const profileId = teks(p.profile_id);
  const username = teks(p.username);
  const presetId = teks(p.preset_id);
  const tanggal = teks(p.tanggal);
  if (!profileId || !username || !presetId || !tanggal) return null;
  return {
    profileId,
    username,
    log: {
      presetId,
      tanggal,
      eksekusiPada: Number(p.eksekusi_pada) || Date.now(),
      berhasil: p.ok === true,
      pesan: teks(p.message) || undefined,
      lokasiDipilih: teks(p.lokasi_dipilih) || undefined,
    },
  };
}

/** Seluruh catatan di keadaan mesin, termasuk yang dibuat saat halaman tertutup. */
export function bacaRiwayatMesin(keadaan: unknown): RiwayatMesin[] {
  const catatan = objek(objek(objek(keadaan).runtime).execution_log);
  const hasil: RiwayatMesin[] = [];
  for (const [kunci, hari] of Object.entries(catatan)) {
    const [profileId, username, tanggal] = kunci.split('::');
    for (const entri of Object.values(objek(hari))) {
      const e = objek(entri);
      const satu = logDariKejadian({
        profile_id: profileId,
        username,
        tanggal,
        preset_id: e.preset_id,
        ok: e.berhasil,
        message: e.pesan,
        lokasi_dipilih: e.lokasi_dipilih,
        eksekusi_pada: e.eksekusi_pada,
      });
      if (satu) hasil.push(satu);
    }
  }
  return hasil;
}
