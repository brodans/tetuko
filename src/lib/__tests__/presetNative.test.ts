import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ABSEN_CHECK_TYPE } from '../presensiContract';
import type { PresetOtomatisasi } from '../presetOtomatisasi';
import { waktuAcakPreset } from '../presetOtomatisasi';
import { bacaRiwayatMesin, logDariKejadian } from '../riwayatMesin';
import { ringkasJadwal, susunJadwal } from '../sinkronPreset';

const preset: PresetOtomatisasi = {
  id: 'p1',
  nama: 'Masuk',
  tipe: 'datang',
  lokasiIds: ['a'],
  workcodeId: '11',
  jamMulai: '07:00',
  jamSelesai: '07:00',
  hariAktif: [1],
  aktif: true,
  dibuatPada: 0,
  diperbarui: 0,
};

const jadwal = susunJadwal(
  { id: 'jatim', gatewayUrl: 'https://contoh.invalid/service' },
  { akun: 'budi', peran: 'user', aktif: true },
  {
    nip: '1987',
    sandi: 'rahasia',
    imei: 'imei-1',
    apiKey: 'kunci',
    lokasiTerakhir: '',
    presets: [preset],
    titik: [{ id: 'a', latitude: -7.5, longitude: 112.25 }],
  },
);

describe('jadwal untuk mesin native', () => {
  // Nama kolom ini dibaca langsung oleh `ProfileAutomation` di automation.rs.
  it('memakai nama kolom yang dibaca mesin', () => {
    expect(jadwal).toMatchObject({
      profile_id: 'jatim',
      gateway_url: 'https://contoh.invalid/service',
      scheduler_enabled: true,
      username: '1987',
      akun: 'budi',
      peran: 'user',
      sandi: 'rahasia',
      bkd: { api_key: 'kunci', imei: 'imei-1' },
      locations: [{ id: 'a', latitude: -7.5, longitude: 112.25 }],
    });
    expect(jadwal.unified_presets[0]).toMatchObject({
      workcodeId: '11',
      lokasiIds: ['a'],
      jamMulai: '07:00',
      jamSelesai: '07:00',
      hariAktif: [1],
      aktif: true,
    });
  });

  it('meringkas jam preset hari ini saja', () => {
    const semua = { 'jatim::1987': jadwal };
    expect(ringkasJadwal(semua, () => 'Jatim', '2027-01-04', 1)).toBe(
      'Jatim 07:00',
    );
    expect(ringkasJadwal(semua, () => 'Jatim', '2027-01-05', 2)).toBe(
      'Tidak ada preset untuk hari ini.',
    );
  });
});

describe('riwayat mesin native', () => {
  it('menyalin catatan yang dibuat saat halaman tertutup', () => {
    const hasil = bacaRiwayatMesin({
      runtime: {
        execution_log: {
          'jatim::1987::2027-01-04': {
            p1: {
              preset_id: 'p1',
              berhasil: true,
              pesan: 'Tercatat',
              eksekusi_pada: 5,
              lokasi_dipilih: 'a',
            },
          },
        },
      },
    });
    expect(hasil).toEqual([
      {
        profileId: 'jatim',
        username: '1987',
        log: {
          presetId: 'p1',
          tanggal: '2027-01-04',
          eksekusiPada: 5,
          berhasil: true,
          pesan: 'Tercatat',
          lokasiDipilih: 'a',
        },
      },
    ]);
  });

  it('mengabaikan data yang tidak lengkap', () => {
    expect(bacaRiwayatMesin(null)).toEqual([]);
    expect(logDariKejadian({ profile_id: 'jatim' })).toBeNull();
  });
});

describe('kode jenis presensi', () => {
  // Kode yang berbeda membuat preset Pulang tercatat sebagai Siang di server.
  it('sama di halaman dan di mesin native', () => {
    const rust = readFileSync('src-tauri/src/presensi.rs', 'utf8');
    const isi = rust.slice(rust.indexOf('pub fn kode_jenis'));
    expect(isi).toContain(`"pulang" => ${ABSEN_CHECK_TYPE.PULANG},`);
    expect(isi).toContain(`"siang" => ${ABSEN_CHECK_TYPE.SIANG},`);
    expect(isi).toContain(`_ => ${ABSEN_CHECK_TYPE.DATANG},`);
  });
});

describe('jam acak preset', () => {
  it('sama dengan mesin native dan menyisakan waktu mencoba lagi', () => {
    // Nilai yang sama diuji di src-tauri/src/automation.rs.
    const jam = (id: string, mulai: string, selesai: string) =>
      waktuAcakPreset(id, '2027-01-04', mulai, selesai);
    expect(jam('p1', '07:00', '07:30')).toBe('07:02');
    expect(jam('p2', '23:30', '00:30')).toBe('23:55');
    expect(jam('p3', '15:30', '15:33')).toBe('15:32');
    for (let n = 0; n < 500; n++) {
      expect(jam(`p${n}`, '07:00', '07:30')! <= '07:20').toBe(true);
    }
  });
});
