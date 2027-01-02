import { type HistoryAbsenModel, type WorkCodeView } from '../../lib/apiCalls';
import {
  jamTampil,
  pilihWorkCodeUntukHari,
  tanggalKeIso,
  terlambatCompared,
  type AbsensiHarianView,
} from '../../lib/viewModels';
import { isDatang, isPulang } from './waktu';

// ═══════════════════════════════════════════════════════════════════════
//  Pivot baris per rekaman → satu baris per pegawai per tanggal
// ═══════════════════════════════════════════════════════════════════════

/**
 * Kelompokkan baris `history_absen` menjadi satu entri per
 * (pegawai, tanggal).
 *
 * `jam_masuk_awal` diambil dari work code yang cocok dengan tanggal
 * tersebut supaya keterlambatan bisa dihitung lokal — `history_absen`
 * tidak mengirim kolom status sama sekali.
 */
export function buildRekap(
  rows: HistoryAbsenModel[],
  codes: WorkCodeView[],
): AbsensiHarianView[] {
  const groups = new Map<string, HistoryAbsenModel[]>();
  for (const row of rows) {
    const iso = tanggalKeIso(row.waktu);
    if (!iso) continue;
    const key = `${row.nama ?? ''}|${iso}`;
    const bucket = groups.get(key);
    if (bucket) bucket.push(row);
    else groups.set(key, [row]);
  }

  const out: AbsensiHarianView[] = [];
  for (const [key, bucket] of groups) {
    const iso = key.slice(key.lastIndexOf('|') + 1);
    const schedule = pilihWorkCodeUntukHari(codes, iso);
    const punches = bucket
      .slice()
      .sort((a, b) => String(a.waktu).localeCompare(String(b.waktu)));
    const masuk = punches.find((row) => isDatang(row.checktype));
    const pulang = punches.find((row) => isPulang(row.checktype));
    const reference = masuk ?? punches[0];
    // Hari yang hanya punya absen pulang tidak boleh tampil seolah datang pada jam pulang.
    const jamMasuk = jamTampil(
      masuk?.waktu ?? (reference === pulang ? null : reference?.waktu),
    );

    out.push({
      tanggal: iso,
      nama: String(reference?.nama ?? ''),
      departemen: String(reference?.departemen ?? ''),
      jamMasuk,
      jamPulang: jamTampil(pulang?.waktu),
      jarak: String(masuk?.jarak ?? reference?.jarak ?? ''),
      // Toleransi 15 menit tidak ditulis di sini. Angkanya hidup di satu
      // tempat (`terlambatCompared`); dua salinan berarti diam-diam bisa
      // berbeda begitu salah satu diubah.
      status: terlambatCompared(jamMasuk, schedule?.jam.jam_masuk_awal)
        ? 'terlambat'
        : 'hadir',
      punches,
    });
  }

  return out.sort(
    (a, b) =>
      b.tanggal.localeCompare(a.tanggal) || a.nama.localeCompare(b.nama),
  );
}
