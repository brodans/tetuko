/**
 * Akses data langganan & tagihan (Firestore client, TETUKO).
 *
 * Dipakai oleh gerbang langganan dan halaman admin. Implementasi langsung
 * ke Firestore client agar konsisten dengan arsitektur TETUKO.
 */
import { db } from './firebase';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  BILLING_DEFAULT,
  normalisasiNomorWa,
  PAKET_BAWAAN,
  TEMPLATE_WA_DEFAULT,
  tambahDurasi,
  type DokumenLangganan,
  type DokumenTagihan,
  type PengaturanBilling,
} from './langganan';

const COLL_PENGATURAN = 'tetuko_pengaturan';
const COLL_LANGGANAN = 'tetuko_langganan';
const COLL_TAGIHAN = 'tetuko_tagihan';
const DOC_BILLING = 'billing';

/** Tagihan versi lama hanya menyimpan `id` dan `dibuatAt`, sedangkan layar membaca kolom di bawah. */
function bacaTagihan(
  id: string,
  data: Partial<DokumenTagihan>,
): DokumenTagihan {
  return {
    ...(data as DokumenTagihan),
    id,
    orderId: id,
    createdAt: data.createdAt ?? data.dibuatAt,
    waktuBayar: data.waktuBayar ?? data.dibayarAt,
  };
}

function clean<T extends Record<string, any>>(obj: T): T {
  const out: any = Array.isArray(obj) ? [] : {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date))
      out[k] = clean(v as any);
    else if (Array.isArray(v))
      out[k] = v.map((x) => (x && typeof x === 'object' ? clean(x) : x));
    else out[k] = v;
  }
  return out;
}

export async function loadPengaturanBilling(): Promise<PengaturanBilling> {
  try {
    const snap = await getDoc(doc(db, COLL_PENGATURAN, DOC_BILLING));
    const data = snap.exists()
      ? (snap.data() as Partial<PengaturanBilling>)
      : null;
    if (!data) return { ...BILLING_DEFAULT };
    return {
      ...BILLING_DEFAULT,
      ...data,
      rekening: Array.isArray(data.rekening) ? data.rekening : [],
      paket:
        Array.isArray(data.paket) && data.paket.length > 0
          ? data.paket
          : PAKET_BAWAAN,
      nomorWa: normalisasiNomorWa(String(data.nomorWa ?? '')).nomor,
      templateWa:
        typeof data.templateWa === 'string' && data.templateWa.trim()
          ? data.templateWa
          : TEMPLATE_WA_DEFAULT,
      metodeAktif:
        Array.isArray(data.metodeAktif) && data.metodeAktif.length > 0
          ? data.metodeAktif
          : BILLING_DEFAULT.metodeAktif,
      midtransAktif:
        typeof data.midtransAktif === 'boolean'
          ? data.midtransAktif
          : Array.isArray(data.metodeAktif) &&
            data.metodeAktif.includes('qris_midtrans'),
    };
  } catch (err) {
    console.warn('[langganan] Gagal memuat pengaturan billing:', err);
    return { ...BILLING_DEFAULT };
  }
}

export async function savePengaturanBilling(
  value: PengaturanBilling,
): Promise<void> {
  await setDoc(
    doc(db, COLL_PENGATURAN, DOC_BILLING),
    clean({ ...value, updatedAt: new Date().toISOString() } as any),
    { merge: true },
  );
}

/**
 * Langganan satu akun; `null` berarti memang belum pernah berlangganan.
 *
 * Kegagalan dilempar, tidak disamakan dengan `null`, supaya pemanggil bisa membedakan "belum bayar"
 * dari "tidak bisa diperiksa".
 */
export async function loadLangganan(
  username: string,
): Promise<DokumenLangganan | null> {
  const snap = await getDocFromServer(
    doc(
      db,
      COLL_LANGGANAN,
      String(username || '')
        .trim()
        .toLowerCase(),
    ),
  );
  if (!snap.exists()) return null;
  return { ...(snap.data() as DokumenLangganan), username: snap.id };
}

export async function mapLangganan(): Promise<Map<string, DokumenLangganan>> {
  try {
    const snap = await getDocs(
      query(collection(db, COLL_LANGGANAN), limit(500)),
    );
    const m = new Map<string, DokumenLangganan>();
    snap.forEach((d) =>
      m.set(d.id, { ...(d.data() as DokumenLangganan), username: d.id }),
    );
    return m;
  } catch (err) {
    console.warn('[langganan] Gagal memuat map langganan:', err);
    return new Map();
  }
}

export async function loadTagihan(
  username: string,
  batas = 20,
): Promise<DokumenTagihan[]> {
  try {
    const q = query(
      collection(db, COLL_TAGIHAN),
      where(
        'username',
        '==',
        String(username || '')
          .trim()
          .toLowerCase(),
      ),
      limit(Math.max(1, Math.min(batas, 200))),
    );
    const snap = await getDocs(q);
    const rows: DokumenTagihan[] = [];
    snap.forEach((d) => rows.push(bacaTagihan(d.id, d.data())));
    rows.sort((a, b) =>
      String(b.dibuatAt || '').localeCompare(String(a.dibuatAt || '')),
    );
    return rows;
  } catch (err) {
    console.warn('[langganan] Gagal memuat tagihan:', err);
    return [];
  }
}

export async function loadTagihanAkunAdmin(
  username: string,
  batas = 30,
): Promise<DokumenTagihan[]> {
  return loadTagihan(username, batas);
}

export async function loadSemuaTagihan(batas = 200): Promise<DokumenTagihan[]> {
  try {
    const q = query(
      collection(db, COLL_TAGIHAN),
      orderBy('dibuatAt', 'desc'),
      limit(Math.max(1, Math.min(batas, 500))),
    );
    const snap = await getDocs(q);
    const rows: DokumenTagihan[] = [];
    snap.forEach((d) => rows.push(bacaTagihan(d.id, d.data())));
    return rows;
  } catch (err) {
    console.warn('[langganan] Gagal memuat semua tagihan:', err);
    return [];
  }
}

export async function setStatusTagihan(
  orderId: string,
  status: DokumenTagihan['status'],
): Promise<void> {
  await setDoc(
    doc(db, COLL_TAGIHAN, orderId),
    clean({ status, diperbaruiAt: new Date().toISOString() }),
    { merge: true },
  );
}

export async function hapusTagihan(orderId: string): Promise<void> {
  await deleteDoc(doc(db, COLL_TAGIHAN, orderId));
}

export async function hapusSemuaTagihan(): Promise<number> {
  const snap = await getDocs(query(collection(db, COLL_TAGIHAN), limit(500)));
  await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
  return snap.size;
}

/**
 * Pengguna menyatakan sudah membayar.
 *
 * Ini hanya pemberitahuan untuk admin. Masa aktif baru bertambah setelah admin mencocokkan uangnya
 * dan menandai tagihan ini lunas.
 */
export async function konfirmasiTagihan(
  orderId: string,
  metode: DokumenTagihan['metode'],
): Promise<void> {
  const nowIso = new Date().toISOString();
  await updateDoc(doc(db, COLL_TAGIHAN, orderId), {
    metode,
    dikonfirmasiAt: nowIso,
    diperbaruiAt: nowIso,
  });
}

export async function batalkanTagihan(orderId: string): Promise<void> {
  await setStatusTagihan(orderId, 'batal');
}

export async function perpanjangManual(input: {
  username: string;
  usernameLabel?: string;
  durasi?: number;
  satuan?: 'hari' | 'bulan' | 'tahun';
  catatan?: string;
}): Promise<DokumenLangganan> {
  const username = String(input.username || '')
    .trim()
    .toLowerCase();
  if (!username) throw new Error('Username tidak valid.');
  const durasi = Math.max(
    1,
    Math.min(366, Math.floor(Number(input.durasi || 30))),
  );
  const satuan = (
    ['hari', 'bulan', 'tahun'].includes(String(input.satuan))
      ? input.satuan
      : 'hari'
  ) as 'hari' | 'bulan' | 'tahun';
  const now = new Date();
  const nowIso = now.toISOString();
  const ref = doc(db, COLL_LANGGANAN, username);
  const snap = await getDoc(ref);
  const existing = snap.exists() ? (snap.data() as any) : null;
  const base =
    existing?.masaAkhir &&
    new Date(existing.masaAkhir).getTime() > now.getTime()
      ? new Date(existing.masaAkhir)
      : now;
  const masaAkhir = tambahDurasi(base, durasi, satuan).toISOString();
  const docData = clean({
    username,
    usernameLabel: input.usernameLabel || existing?.usernameLabel || username,
    aktif: true,
    masaMulai: existing?.masaMulai || nowIso,
    masaAkhir,
    paketId: existing?.paketId || 'manual',
    paketLabel: existing?.paketLabel || 'Manual',
    diperbaruiAt: nowIso,
    catatanAdmin: input.catatan || existing?.catatanAdmin,
  });
  await setDoc(ref, docData, { merge: true });
  return { ...(existing || {}), ...docData } as DokumenLangganan;
}

export async function setMasaAkhir(
  username: string,
  iso: string,
): Promise<void> {
  const u = String(username || '')
    .trim()
    .toLowerCase();
  if (!u) throw new Error('Username tidak valid.');
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) throw new Error('Tanggal tidak valid.');
  await setDoc(
    doc(db, COLL_LANGGANAN, u),
    clean({
      username: u,
      aktif: true,
      masaAkhir: d.toISOString(),
      diperbaruiAt: new Date().toISOString(),
    }),
    { merge: true },
  );
}

export async function setGratis(
  username: string,
  gratis: boolean,
  alasan = '',
): Promise<void> {
  const u = String(username || '')
    .trim()
    .toLowerCase();
  if (!u) throw new Error('Username tidak valid.');
  await setDoc(
    doc(db, COLL_LANGGANAN, u),
    clean({
      username: u,
      gratis,
      aktif: gratis ? true : undefined,
      alasanGratis: gratis ? alasan || 'Ditandai gratis oleh admin' : '',
      diperbaruiAt: new Date().toISOString(),
    }),
    { merge: true },
  );
}
export async function buatTagihan(input: {
  orderId: string;
  username: string;
  usernameLabel?: string;
  paketId: string;
  paketLabel?: string;
  nominal: number;
  durasi: number;
  satuan: 'hari' | 'bulan' | 'tahun';
  metode: DokumenTagihan['metode'];
}): Promise<void> {
  const username = String(input.username || '')
    .trim()
    .toLowerCase();
  const nowIso = new Date().toISOString();
  const ref = doc(db, COLL_TAGIHAN, input.orderId);
  const existing = await getDoc(ref);
  // Idempoten: jika sudah ada dan milik user yang sama, jangan timpa status lunas
  if (existing.exists()) {
    const d = existing.data() as any;
    if (d?.username === username && d?.status === 'lunas') return;
    if (d?.username && d.username !== username)
      throw new Error('Tagihan ini milik akun lain.');
  }
  await setDoc(
    ref,
    clean({
      id: input.orderId,
      orderId: input.orderId,
      username,
      usernameLabel: input.usernameLabel || username,
      paketId: input.paketId,
      paketLabel: input.paketLabel || input.paketId,
      nominal: input.nominal,
      durasi: input.durasi,
      satuan: input.satuan,
      metode: input.metode,
      status: 'menunggu',
      dibuatAt: nowIso,
      diperbaruiAt: nowIso,
    }),
    { merge: true },
  );
}

export async function catatPembayaran(params: {
  username: string;
  usernameLabel?: string;
  orderId: string;
  paketId: string;
  paketLabel: string;
  nominal: number;
  durasi: number;
  satuan: 'hari' | 'bulan' | 'tahun';
  metode: DokumenTagihan['metode'];
  sumber: 'manual' | 'midtrans';
}): Promise<{ masaAkhir: string; masaMulai: string }> {
  const now = new Date();
  const nowIso = now.toISOString();
  const username = String(params.username || '')
    .trim()
    .toLowerCase();
  if (!username) throw new Error('Username tidak valid.');
  if (!params.orderId) throw new Error('Order ID tidak valid.');

  // Guard dasar anti-escalation pada jalur client (manual = batas jujur).
  const durasi = Math.max(
    1,
    Math.min(366, Math.floor(Number(params.durasi) || 0)),
  );
  const satuan = (
    ['hari', 'bulan', 'tahun'].includes(String(params.satuan))
      ? params.satuan
      : 'hari'
  ) as 'hari' | 'bulan' | 'tahun';
  const durasiAman =
    satuan === 'tahun'
      ? Math.min(durasi, 2)
      : satuan === 'bulan'
        ? Math.min(durasi, 24)
        : durasi;
  const nominal = Math.max(0, Math.floor(Number(params.nominal) || 0));

  // Idempoten: jangan perpanjang ulang order yang sudah lunas
  // Semuanya satu transaksi, supaya dua admin yang menekan bersamaan tidak memperpanjang dua kali.
  const tagRef = doc(db, COLL_TAGIHAN, params.orderId);
  const langRef = doc(db, COLL_LANGGANAN, username);
  return runTransaction(db, async (tx) => {
    const [existingTag, existing] = await Promise.all([
      tx.get(tagRef),
      tx.get(langRef),
    ]);
    if (existingTag.exists()) {
      const td = existingTag.data() as any;
      if (td?.status === 'lunas' && td?.username === username) {
        const d0 = existing.exists() ? (existing.data() as any) : null;
        return {
          masaAkhir: d0?.masaAkhir || nowIso,
          masaMulai: d0?.masaMulai || nowIso,
        };
      }
      if (td?.username && td.username !== username) {
        throw new Error('Order ID ini sudah digunakan akun lain.');
      }
    }

    const existingData = existing.exists()
      ? (existing.data() as DokumenLangganan)
      : null;
    const base =
      existingData?.masaAkhir &&
      new Date(existingData.masaAkhir).getTime() > now.getTime()
        ? new Date(existingData.masaAkhir)
        : now;
    const masaAkhir = tambahDurasi(base, durasiAman, satuan).toISOString();

    tx.set(
      langRef,
      clean({
        username,
        usernameLabel:
          params.usernameLabel || existingData?.usernameLabel || username,
        aktif: true,
        masaMulai: existingData?.masaMulai || nowIso,
        masaAkhir,
        paketId: String(params.paketId || 'manual').slice(0, 64),
        paketLabel: String(
          params.paketLabel || params.paketId || 'Paket',
        ).slice(0, 80),
        nominal,
        durasi: durasiAman,
        satuan,
        orderIdTerakhir: params.orderId,
        metodeTerakhir: params.metode,
        sumberTerakhir: params.sumber,
        totalBayar: (existingData?.totalBayar ?? 0) + nominal,
        jumlahBayar: (existingData?.jumlahBayar ?? 0) + 1,
        pembayaranTerakhir: {
          orderId: params.orderId,
          nominal,
          metode: params.metode,
          waktu: nowIso,
        },
        diperbaruiAt: nowIso,
      }),
      { merge: true },
    );

    tx.set(
      tagRef,
      clean({
        id: params.orderId,
        orderId: params.orderId,
        username,
        usernameLabel: params.usernameLabel || username,
        paketId: String(params.paketId || 'manual').slice(0, 64),
        paketLabel: String(
          params.paketLabel || params.paketId || 'Paket',
        ).slice(0, 80),
        nominal,
        durasi: durasiAman,
        satuan,
        metode: params.metode,
        status: 'lunas',
        sumber: params.sumber,
        dibuatAt: existingTag.data()?.dibuatAt ?? nowIso,
        dibayarAt: nowIso,
        diperbaruiAt: nowIso,
      }),
      { merge: true },
    );

    return { masaAkhir, masaMulai: existingData?.masaMulai || nowIso };
  });
}
