// ─────────────────────────────────────────────────────────────────────────────
// Preset Automasi — model data, IndexedDB persistence, CRUD, dan helper waktu.
//
// Database: "ponorogo-automasi" (v2)
//   • "preset-akun"  (keyPath: 'akun')  → { akun, presets: PresetAutomasi[] }
//   • "log-harian"   (keyPath: 'kunci') → { kunci, logs: LogEksekusi[] }
//   • "stock-foto"   (keyPath: 'id')    → StockFoto
//   • "foto-queue"   (keyPath: 'kunci') → { kunci: presetId, antrian: string[] }
//
// Foto dipilih dengan antrian shuffled per-preset:
//   – Setiap preset punya antrian terpisah.
//   – Ambil dari depan antrian; saat antrian habis, isi ulang dengan shuffle baru.
//   – Dijamin semua foto terpakai sebelum ada yang diulang.
// ─────────────────────────────────────────────────────────────────────────────

import { appStorage } from './appStorage';
import {
  bacaSemuaPreset as bacaUnifiedPresets,
  simpanSemuaPreset as simpanUnifiedPresets,
  bacaSemuaStockFoto as bacaUnifiedStockFoto,
  hapusStockFoto as hapusUnifiedStockFoto,
  type PresetOtomatisasi,
  type StockFoto as UnifiedStockFoto,
} from './presetOtomatisasi';

export type HariKerja = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Minggu … 6 = Sabtu

export interface PresetAutomasi {
  id: string;
  nama: string;
  tipe: 'masuk' | 'pulang';
  /** Rentang waktu eksekusi, format "HH:MM" (WIB) */
  jamMulai: string;
  jamSelesai: string;
  hariAktif: HariKerja[];
  /** ID stock foto yang boleh dipakai, dipilih acak saat eksekusi. Maks 20. */
  stockFotoIds: string[];
  aktif: boolean;
  dibuatPada: number;  // ms timestamp
  diperbarui: number;  // ms timestamp
}

export interface LogEksekusi {
  presetId: string;
  tanggal: string;      // "YYYY-MM-DD" WIB
  fotoDipilih: string;  // ID stock foto
  eksekusiPada: number; // ms timestamp
  berhasil: boolean;
  pesan?: string;
}

export interface StockFoto {
  id: string;
  /** Nama bebas untuk identifikasi di UI */
  nama: string;
  /** Data URL JPEG yang sudah diperkecil ke maksimum 320 px tanpa metadata sumber. */
  dataUrl: string;
  /** Ukuran file asli (bytes, sebelum processing) — hanya informatif */
  ukuranAsli: number;
  /** Dimensi hasil processing */
  lebarPx: number;
  tinggiPx: number;
  dibuatPada: number;
}

// ─── Nama hari ────────────────────────────────────────────────────────────────
export const NAMA_HARI: Record<HariKerja, string> = {
  0: 'Min', 1: 'Sen', 2: 'Sel', 3: 'Rab', 4: 'Kam', 5: 'Jum', 6: 'Sab',
};
export const URUTAN_HARI: HariKerja[] = [1, 2, 3, 4, 5, 6, 0];

// ─── Database ─────────────────────────────────────────────────────────────────
const DB_NAME = 'ponorogo-automasi';
const DB_VERSION = 2;
const STORE_PRESET = 'preset-akun';
const STORE_LOG = 'log-harian';
const STORE_FOTO = 'stock-foto';
const STORE_QUEUE = 'foto-queue';

let dbPromise: Promise<IDBDatabase> | null = null;

function bukaDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (_event) => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PRESET)) {
        db.createObjectStore(STORE_PRESET, { keyPath: 'akun' });
      }
      if (!db.objectStoreNames.contains(STORE_LOG)) {
        db.createObjectStore(STORE_LOG, { keyPath: 'kunci' });
      }
      if (!db.objectStoreNames.contains(STORE_FOTO)) {
        db.createObjectStore(STORE_FOTO, { keyPath: 'id' });
      }
      // v2: antrian foto per-preset
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: 'kunci' });
      }
    };
    req.onsuccess = () => { req.result.onversionchange = () => req.result.close(); resolve(req.result); };
    req.onerror = () => { dbPromise = null; reject(req.error || new Error('Gagal membuka database automasi.')); };
    req.onblocked = () => { dbPromise = null; reject(new Error('Database automasi diblokir oleh tab lain.')); };
  });
  return dbPromise;
}

function reqResult<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}

// ─── Sanitasi username sebagai kunci ──────────────────────────────────────────
function kunciAkun(username: string): string {
  return username.replace(/[/\\.#$[\]]/g, '_').slice(0, 64).toLowerCase();
}

// ─── Sinkronisasi ke unified store (profil ponorogo) ──────────────────────────
// Agar preset Ponorogo yang diatur di halaman Automasi juga tampil/sinkron di
// Server Hub dan scheduler native (yang membaca presetOtomatisasi scoped profile).
const PONOROGO_PROFILE_ID = 'ponorogo';

function mapLegacyToUnified(p: PresetAutomasi): PresetOtomatisasi {
  return {
    id: p.id,
    nama: p.nama,
    tipe: p.tipe === 'pulang' ? 'pulang' : 'datang',
    lokasiIds: [],
    workcodeId: '',
    stockFotoIds: Array.isArray(p.stockFotoIds) ? [...p.stockFotoIds] : [],
    jamMulai: p.jamMulai,
    jamSelesai: p.jamSelesai,
    hariAktif: Array.isArray(p.hariAktif) ? [...p.hariAktif] : [1, 2, 3, 4, 5],
    aktif: !!p.aktif,
    dibuatPada: Number(p.dibuatPada || Date.now()),
    diperbarui: Number(p.diperbarui || Date.now()),
  };
}

function mapUnifiedToLegacy(p: PresetOtomatisasi): PresetAutomasi {
  return {
    id: p.id,
    nama: p.nama,
    tipe: p.tipe === 'pulang' ? 'pulang' : 'masuk',
    jamMulai: p.jamMulai || '07:00',
    jamSelesai: p.jamSelesai || '09:00',
    hariAktif: (Array.isArray(p.hariAktif) ? p.hariAktif : [1, 2, 3, 4, 5]) as HariKerja[],
    stockFotoIds: Array.isArray(p.stockFotoIds) ? [...p.stockFotoIds] : [],
    aktif: !!p.aktif,
    dibuatPada: Number(p.dibuatPada || Date.now()),
    diperbarui: Number(p.diperbarui || Date.now()),
  };
}

async function syncLegacyPresetsToUnified(username: string, presets: PresetAutomasi[]): Promise<void> {
  try {
    const existing = await bacaUnifiedPresets(username, PONOROGO_PROFILE_ID).catch(() => [] as PresetOtomatisasi[]);
    const existingById = new Map(existing.map(p => [p.id, p]));
    const mapped = presets.map(p => {
      const ex = existingById.get(p.id);
      const base = mapLegacyToUnified(p);
      // Pertahankan field unified yang tidak ada di legacy (lokasiIds/workcodeId) bila diisi dari ServerHub
      if (ex) {
        if (Array.isArray(ex.lokasiIds) && ex.lokasiIds.length > 0) base.lokasiIds = ex.lokasiIds;
        if (ex.workcodeId) base.workcodeId = ex.workcodeId;
        // jika tipe custom di unified, pertahankan
        if (ex.tipe === 'custom') base.tipe = 'custom';
      }
      return base;
    });
    const legacyIds = new Set(mapped.map(p => p.id));
    const kept = existing.filter(p => !legacyIds.has(p.id));
    await simpanUnifiedPresets(username, [...kept, ...mapped], PONOROGO_PROFILE_ID);
  } catch (e) {
    console.warn('[presetAutomasi] gagal sinkron ke unified:', e);
  }
}

async function syncLegacyStockToUnified(): Promise<void> {
  try {
    const [legacy, unified] = await Promise.all([
      bacaSemuaStockFoto().catch(() => [] as StockFoto[]),
      bacaUnifiedStockFoto().catch(() => [] as UnifiedStockFoto[]),
    ]);
    const unifiedIds = new Set(unified.map(f => f.id));
    for (const f of legacy) {
      if (unifiedIds.has(f.id)) continue;
      try {
        await tambahUnifiedStockFotoWithId(f);
      } catch { /* ignore per-item */ }
    }
  } catch (e) {
    console.warn('[presetAutomasi] gagal sinkron stock foto ke unified:', e);
  }
}

async function tambahUnifiedStockFotoWithId(f: StockFoto): Promise<void> {
  // tulis langsung ke store unified dengan ID yang sama agar referensi preset tetap valid
  const DB_NAME_U = 'presensi-automasi';
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME_U, 2);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains('preset-akun')) d.createObjectStore('preset-akun', { keyPath: 'akun' });
      if (!d.objectStoreNames.contains('preset-log')) d.createObjectStore('preset-log', { keyPath: 'kunci' });
      if (!d.objectStoreNames.contains('stock-foto')) d.createObjectStore('stock-foto', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('foto-queue')) d.createObjectStore('foto-queue', { keyPath: 'kunci' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const foto: UnifiedStockFoto = {
    id: f.id, nama: f.nama, dataUrl: f.dataUrl, ukuranAsli: f.ukuranAsli,
    lebarPx: f.lebarPx, tinggiPx: f.tinggiPx, dibuatPada: f.dibuatPada,
  };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('stock-foto', 'readwrite');
    tx.objectStore('stock-foto').put(foto);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

// ─────────────────────────────────────────────────────────────────────────────
// CRUD: Preset
// ─────────────────────────────────────────────────────────────────────────────

export async function bacaSemuaPreset(username: string): Promise<PresetAutomasi[]> {
  const akun = kunciAkun(username);
  const db = await bukaDatabase();
  const tx = db.transaction(STORE_PRESET, 'readonly');
  const store = tx.objectStore(STORE_PRESET);
  const row = await reqResult<{ akun: string; presets: PresetAutomasi[] } | undefined>(store.get(akun));
  const legacy = row?.presets ?? [];

  // Merge dua arah dengan unified (profil ponorogo) agar Server Hub <-> Automasi sinkron
  try {
    const unified = await bacaUnifiedPresets(username, PONOROGO_PROFILE_ID);
    if (unified.length > 0 || legacy.length > 0) {
      const byId = new Map<string, PresetAutomasi>();
      for (const p of legacy) byId.set(p.id, p);
      let changed = false;
      for (const up of unified) {
        const lp = mapUnifiedToLegacy(up);
        const existing = byId.get(lp.id);
        if (!existing) { byId.set(lp.id, lp); changed = true; }
        else if ((lp.diperbarui || 0) > (existing.diperbarui || 0)) { byId.set(lp.id, lp); changed = true; }
      }
      // Juga dorong legacy yang belum ada di unified
      const unifiedIds = new Set(unified.map(p => p.id));
      for (const p of legacy) { if (!unifiedIds.has(p.id)) changed = true; }
      const merged = Array.from(byId.values()).sort((a, b) => (a.dibuatPada || 0) - (b.dibuatPada || 0));
      if (changed) {
        // tulis balik ke legacy DB tanpa memicu loop berat; sync ke unified juga
        const db2 = await bukaDatabase();
        const tx2 = db2.transaction(STORE_PRESET, 'readwrite');
        tx2.objectStore(STORE_PRESET).put({ akun, presets: merged });
        await new Promise<void>((res, rej) => { tx2.oncomplete = () => res(); tx2.onerror = () => rej(tx2.error); });
        await syncLegacyPresetsToUnified(username, merged);
      }
      // sync stock photos juga (best effort)
      syncLegacyStockToUnified().catch(() => {});
      return merged;
    }
  } catch (e) {
    console.warn('[presetAutomasi] merge unified gagal, pakai legacy:', e);
  }
  return legacy;
}

export async function simpanSemuaPreset(username: string, presets: PresetAutomasi[]): Promise<void> {
  const akun = kunciAkun(username);
  const db = await bukaDatabase();
  const tx = db.transaction(STORE_PRESET, 'readwrite');
  tx.objectStore(STORE_PRESET).put({ akun, presets });
  await new Promise<void>((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
  // Sinkron ke unified store agar Server Hub / native scheduler melihat perubahan
  await syncLegacyPresetsToUnified(username, presets);
}

export async function tambahPreset(
  username: string,
  data: Omit<PresetAutomasi, 'id' | 'dibuatPada' | 'diperbarui'>,
): Promise<PresetAutomasi> {
  const presets = await bacaSemuaPreset(username);
  const now = Date.now();
  const id = typeof crypto?.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${now}-${Math.random().toString(36).slice(2, 9)}`;
  const baru: PresetAutomasi = { ...data, id, dibuatPada: now, diperbarui: now };
  await simpanSemuaPreset(username, [...presets, baru]);
  return baru;
}

export async function perbaruiPreset(
  username: string,
  id: string,
  data: Partial<Omit<PresetAutomasi, 'id' | 'dibuatPada'>>,
): Promise<void> {
  const presets = await bacaSemuaPreset(username);
  const updated = presets.map(p => p.id === id ? { ...p, ...data, diperbarui: Date.now() } : p);
  await simpanSemuaPreset(username, updated);
}

export async function hapusPreset(username: string, id: string): Promise<void> {
  const presets = await bacaSemuaPreset(username);
  await simpanSemuaPreset(username, presets.filter(p => p.id !== id));
}

export async function toggleAktifPreset(username: string, id: string): Promise<void> {
  const presets = await bacaSemuaPreset(username);
  const updated = presets.map(p => p.id === id ? { ...p, aktif: !p.aktif, diperbarui: Date.now() } : p);
  await simpanSemuaPreset(username, updated);
}

// ─────────────────────────────────────────────────────────────────────────────
// CRUD: Stock Foto (per-database, bukan per-akun — foto bebas dipakai semua preset)
// ─────────────────────────────────────────────────────────────────────────────

export const MAX_STOCK_FOTO = 20;

export async function bacaSemuaStockFoto(): Promise<StockFoto[]> {
  const db = await bukaDatabase();
  const tx = db.transaction(STORE_FOTO, 'readonly');
  const legacy = await reqResult<StockFoto[]>(tx.objectStore(STORE_FOTO).getAll());
  try {
    const unified = await bacaUnifiedStockFoto().catch(() => [] as UnifiedStockFoto[]);
    if (unified.length === 0) return legacy;
    const byId = new Map<string, StockFoto>();
    for (const f of legacy) byId.set(f.id, f);
    let changed = false;
    for (const uf of unified) {
      if (!byId.has(uf.id)) {
        byId.set(uf.id, { id: uf.id, nama: uf.nama, dataUrl: uf.dataUrl, ukuranAsli: uf.ukuranAsli, lebarPx: uf.lebarPx, tinggiPx: uf.tinggiPx, dibuatPada: uf.dibuatPada });
        changed = true;
      }
    }
    if (changed) {
      // tulis balik ke legacy agar konsisten
      const db2 = await bukaDatabase();
      const tx2 = db2.transaction(STORE_FOTO, 'readwrite');
      const store2 = tx2.objectStore(STORE_FOTO);
      for (const f of byId.values()) { if (!legacy.find(l => l.id === f.id)) store2.put(f); }
      await new Promise<void>((res, rej) => { tx2.oncomplete = () => res(); tx2.onerror = () => rej(tx2.error); });
    }
    return Array.from(byId.values());
  } catch {
    return legacy;
  }
}

export async function tambahStockFoto(
  data: Omit<StockFoto, 'id' | 'dibuatPada'>,
): Promise<StockFoto> {
  const db = await bukaDatabase();
  // Cek batas langsung dari DB (bukan dari state React yang bisa stale)
  const jumlah = await new Promise<number>((res, rej) => {
    const tx  = db.transaction(STORE_FOTO, 'readonly');
    const req = tx.objectStore(STORE_FOTO).count();
    req.onsuccess = () => res(req.result);
    req.onerror   = () => rej(req.error);
  });
  if (jumlah >= MAX_STOCK_FOTO) {
    throw new Error(`Batas ${MAX_STOCK_FOTO} foto sudah tercapai.`);
  }
  const id = typeof crypto?.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  const foto: StockFoto = { ...data, id, dibuatPada: Date.now() };
  const tx2 = db.transaction(STORE_FOTO, 'readwrite');
  tx2.objectStore(STORE_FOTO).put(foto);
  await new Promise<void>((res, rej) => { tx2.oncomplete = () => res(); tx2.onerror = () => rej(tx2.error); });
  // Sinkron ke unified stock foto agar Server Hub/PresetOtomatisasi juga melihatnya
  try { await tambahUnifiedStockFotoWithId(foto); } catch (e) { console.warn('[presetAutomasi] sync foto ke unified gagal:', e); }
  return foto;
}

export async function hapusStockFoto(id: string): Promise<void> {
  const db = await bukaDatabase();
  const tx = db.transaction(STORE_FOTO, 'readwrite');
  tx.objectStore(STORE_FOTO).delete(id);
  await new Promise<void>((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
  try { await hapusUnifiedStockFoto(id); } catch (e) { console.warn('[presetAutomasi] sync hapus foto ke unified gagal:', e); }
}

export async function bacaStockFotoById(id: string): Promise<StockFoto | undefined> {
  const db = await bukaDatabase();
  const tx = db.transaction(STORE_FOTO, 'readonly');
  return reqResult<StockFoto | undefined>(tx.objectStore(STORE_FOTO).get(id));
}

// ─────────────────────────────────────────────────────────────────────────────
// CRUD: Log Eksekusi
// ─────────────────────────────────────────────────────────────────────────────

export async function bacaLogHarian(username: string, tanggal: string): Promise<LogEksekusi[]> {
  const kunci = `${kunciAkun(username)}__${tanggal}`;
  const db = await bukaDatabase();
  const tx = db.transaction(STORE_LOG, 'readonly');
  const row = await reqResult<{ kunci: string; logs: LogEksekusi[] } | undefined>(
    tx.objectStore(STORE_LOG).get(kunci),
  );
  return row?.logs ?? [];
}

export async function tulisLog(username: string, tanggal: string, log: LogEksekusi): Promise<void> {
  const kunci = `${kunciAkun(username)}__${tanggal}`;
  const db = await bukaDatabase();
  const tx = db.transaction(STORE_LOG, 'readwrite');
  const store = tx.objectStore(STORE_LOG);
  const row = await reqResult<{ kunci: string; logs: LogEksekusi[] } | undefined>(store.get(kunci));
  const logs = row?.logs ?? [];
  const idx = logs.findIndex(l => l.presetId === log.presetId);
  if (idx >= 0) logs[idx] = log; else logs.push(log);
  store.put({ kunci, logs });
  return new Promise<void>((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
}

export async function sudahDieksekusiHariIni(
  username: string,
  presetId: string,
  tanggal: string,
): Promise<boolean> {
  const logs = await bacaLogHarian(username, tanggal);
  return logs.some(l => l.presetId === presetId && l.berhasil);
}

// ─────────────────────────────────────────────────────────────────────────────
// Helper waktu
// ─────────────────────────────────────────────────────────────────────────────

/** "HH:MM" → menit dari tengah malam */
function toMenit(jam: string): number {
  const [h, m] = jam.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/** Apakah jamSekarang (WIB "HH:MM") ada di dalam rentang [jamMulai, jamSelesai]? */
export function dalamRentangWaktu(jamMulai: string, jamSelesai: string, jamSekarang: string): boolean {
  const mulai = toMenit(jamMulai);
  const selesai = toMenit(jamSelesai);
  const skrg = toMenit(jamSekarang);
  if (mulai <= selesai) {
    return skrg >= mulai && skrg <= selesai;
  }
  // Melintasi tengah malam (mis. 23:00 – 02:00)
  return skrg >= mulai || skrg <= selesai;
}

/** Apakah preset aktif pada hari ini? */
export function hariIniAktif(hariAktif: HariKerja[], hariSekarang: number): boolean {
  return hariAktif.includes(hariSekarang as HariKerja);
}

/** "HH:MM" WIB saat ini */
export function getNowWIBTime(): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date()).replace('.', ':');
}

/** "YYYY-MM-DD" WIB saat ini */
export function getTodayWIBAutomasi(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    const now = new Date();
    const wib = new Date(now.getTime() + (7 * 60 + now.getTimezoneOffset()) * 60000);
    return wib.toISOString().split('T')[0];
  }
}


// ─────────────────────────────────────────────────────────────────────────────
// Antrian Foto Per-Preset (shuffled queue, round-robin tanpa pengulangan)
//
// Setiap preset punya antrian terpisah di store "foto-queue".
// Kunci: presetId.
// Isi: { kunci: presetId, antrian: string[] } — array ID foto yang belum dipakai.
//
// Algoritma:
//   1. Baca antrian preset dari IndexedDB.
//   2. Filter antrian: buang ID yang sudah tidak ada di stockFotoIds (foto dihapus).
//   3. Jika antrian kosong → buat shuffle baru dari stockFotoIds.
//   4. Ambil ID pertama dari antrian, simpan sisa kembali ke IndexedDB.
//   5. Kembalikan ID yang diambil.
// ─────────────────────────────────────────────────────────────────────────────

/** Fisher–Yates shuffle, kembalikan array baru (tidak ubah aslinya). */
function shuffleArray<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Ambil foto berikutnya untuk preset ini secara round-robin shuffled.
 * Semua foto dipakai satu kali sebelum ada yang diulang.
 * Jika stockFotoIds berubah (foto ditambah/dihapus), antrian otomatis disesuaikan.
 */
export async function ambilFotoBerikutnya(
  presetId: string,
  stockFotoIds: string[],
): Promise<string | null> {
  if (!stockFotoIds.length) return null;

  const db = await bukaDatabase();
  const tx = db.transaction(STORE_QUEUE, 'readwrite');
  const store = tx.objectStore(STORE_QUEUE);

  const row = await reqResult<{ kunci: string; antrian: string[] } | undefined>(
    store.get(presetId),
  );

  // Pertahankan hanya ID yang masih ada di stockFotoIds saat ini
  const setValid = new Set(stockFotoIds);
  let antrian = (row?.antrian ?? []).filter(id => setValid.has(id));

  // Antrian habis (atau baru pertama kali) → shuffle ulang dari pool lengkap
  if (antrian.length === 0) {
    antrian = shuffleArray(stockFotoIds);
  }

  const dipilih = antrian[0];
  const sisanya = antrian.slice(1);

  store.put({ kunci: presetId, antrian: sisanya });

  await new Promise<void>((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });

  return dipilih;
}

/**
 * Reset antrian foto preset (mis. ketika stockFotoIds diubah drastis oleh user).
 * Tidak wajib — ambilFotoBerikutnya() auto-filter foto yang sudah tidak ada.
 */
export async function resetAntrianFoto(presetId: string): Promise<void> {
  const db = await bukaDatabase();
  const tx = db.transaction(STORE_QUEUE, 'readwrite');
  tx.objectStore(STORE_QUEUE).delete(presetId);
  return new Promise<void>((res, rej) => {
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

/**
 * Baca status antrian foto preset: berapa yang sudah dipakai dan berapa sisa.
 * Berguna untuk ditampilkan di UI.
 */
export async function bacaStatusAntrian(
  presetId: string,
  stockFotoIds: string[],
): Promise<{ terpakai: number; sisa: number; total: number }> {
  const total = stockFotoIds.length;
  if (total === 0) return { terpakai: 0, sisa: 0, total: 0 };

  const db = await bukaDatabase();
  const tx = db.transaction(STORE_QUEUE, 'readonly');
  const row = await reqResult<{ kunci: string; antrian: string[] } | undefined>(
    tx.objectStore(STORE_QUEUE).get(presetId),
  );

  const setValid = new Set(stockFotoIds);
  const antrian = (row?.antrian ?? []).filter(id => setValid.has(id));
  const sisa = antrian.length;
  const terpakai = total - sisa;

  return { terpakai, sisa, total };
}

// ─── Event bus sederhana ──────────────────────────────────────────────────────
export function notifyPresetUpdated(): void {
  window.dispatchEvent(new Event('presensi-preset-updated'));
}

export function notifySchedulerToggle(aktif: boolean): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('presensi-scheduler-toggle', { detail: aktif }));
  }
}

// ─── Persistensi toggle penjadwal ─────────────────────────────────────────────
// Gunakan kunci unified yang sama dengan GlobalPresetScheduler agar status penjadwal konsisten (Jatim/Madiun/Ponorogo, unified & legacy)
const KEY_PENJADWAL = 'presensi_penjadwal_otomatis_aktif';
const LEGACY_KEY_PENJADWAL = 'automasi_penjadwal_aktif';

export function getPenjadwalAktif(): boolean {
  try {
    const v = appStorage.getItem(KEY_PENJADWAL);
    if (v === 'true' || v === 'false') return v === 'true';
    const legacy = appStorage.getItem(LEGACY_KEY_PENJADWAL);
    if (legacy === 'true' || legacy === 'false') {
      // migrasi ke kunci unified (default lama: false)
      appStorage.setItem(KEY_PENJADWAL, legacy);
      return legacy === 'true';
    }
    return false;
  } catch {
    return false;
  }
}

export function setPenjadwalAktif(aktif: boolean): void {
  try {
    const val = aktif ? 'true' : 'false';
    appStorage.setItem(KEY_PENJADWAL, val);
    appStorage.setItem(LEGACY_KEY_PENJADWAL, val);
  } catch {
    // ignore
  }
}
