// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { bacaBukti, MASA_BUKTI_MS, simpanBukti } from '../aksesLangganan';
import type { DokumenLangganan } from '../langganan';

const KUNCI = 'tetuko_bukti_langganan';
const kini = Date.parse('2027-01-04T00:00:00Z');
const dokumen = {
  username: 'budi',
  masaAkhir: '2027-02-01T00:00:00.000Z',
} as DokumenLangganan;

describe('bukti langganan tanpa internet', () => {
  beforeEach(() => {
    localStorage.clear();
    simpanBukti({ akun: 'budi', dokumen, diperiksa: kini });
  });

  it('berlaku paling lama 72 jam', () => {
    expect(bacaBukti('budi', kini + MASA_BUKTI_MS)?.dokumen).toEqual(dokumen);
    expect(bacaBukti('budi', kini + MASA_BUKTI_MS + 1)).toBeNull();
  });

  it('tidak berlaku untuk akun lain atau saat jam dimundurkan', () => {
    expect(bacaBukti('sari', kini)).toBeNull();
    expect(bacaBukti('budi', kini - 3_600_000)).toBeNull();
  });

  it('ditolak bila isinya diubah', () => {
    const tersimpan = localStorage.getItem(KUNCI)!;
    localStorage.setItem(KUNCI, tersimpan.replace('2027-02', '2099-02'));
    expect(localStorage.getItem(KUNCI)).not.toBe(tersimpan);
    expect(bacaBukti('budi', kini)).toBeNull();
  });
});
