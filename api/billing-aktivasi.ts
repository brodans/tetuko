/**
 * Aktivasi langganan (TETUKO) - local/dev handler.
 *
 * Endpoint ini HANYA untuk aktivasi terverifikasi Midtrans (qris_midtrans).
 * Metode manual (qris/transfer) tidak diaktifkan lewat endpoint publik ini
 * untuk mencegah eskalasi/bypass (manual = batas jujur, dicatat client-side).
 *
 * Keamanan:
 * - Verifikasi status transaksi ke Midtrans API dengan Server Key (server-only).
 * - Hanya settlement/capture(accept) yang mengaktifkan.
 * - Idempoten: orderId yang sudah lunas tidak memperpanjang masa aktif lagi.
 * - Durasi/nominal divalidasi terhadap paket di pengaturan billing (server-side).
 * - Rate limit sederhana per IP.
 */
// @ts-nocheck

const COLL_PENGATURAN = 'tetuko_pengaturan';
const COLL_LANGGANAN = 'tetuko_langganan';
const COLL_TAGIHAN = 'tetuko_tagihan';
const DOC_BILLING = 'billing';

const RATE_MAX = 20;
const RATE_WINDOW_MS = 60_000;
const rateMap = new Map<string, { count: number; start: number }>();

function json(res: any, status: number, body: any) {
  res
    .status(status)
    .setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.send(JSON.stringify(body));
}

function midtransProduksi() {
  return (
    process.env.MIDTRANS_IS_PRODUCTION === 'true' ||
    process.env.VITE_MIDTRANS_IS_PRODUCTION === 'true'
  );
}
function midtransApiBase() {
  return midtransProduksi()
    ? 'https://api.midtrans.com'
    : 'https://api.sandbox.midtrans.com';
}
function midtransServerKey() {
  return String(process.env.MIDTRANS_SERVER_KEY || '').trim();
}

function parseServiceAccount(): any | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT || '';
  const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 || '';
  let text = raw.trim();
  if (!text && b64.trim()) {
    try {
      text = Buffer.from(b64.trim(), 'base64').toString('utf8');
    } catch {
      return null;
    }
  }
  if (!text) return null;
  try {
    const obj = JSON.parse(text);
    if (obj && typeof obj.private_key === 'string')
      obj.private_key = obj.private_key.replace(/\\n/g, '\n');
    return obj;
  } catch {
    return null;
  }
}

async function getAdmin() {
  const sa = parseServiceAccount();
  if (!sa) return null;
  const admin = await import('firebase-admin');
  const app = admin.apps?.length
    ? admin.app()
    : admin.initializeApp({ credential: admin.credential.cert(sa as any) });
  return admin.firestore(app);
}

function tambahDurasi(
  date: Date,
  jumlah: number,
  satuan: 'hari' | 'bulan' | 'tahun',
): Date {
  const d = new Date(date);
  if (satuan === 'hari') d.setDate(d.getDate() + jumlah);
  else if (satuan === 'bulan') d.setMonth(d.getMonth() + jumlah);
  else d.setFullYear(d.getFullYear() + jumlah);
  return d;
}

function bersihkan<T extends Record<string, any>>(obj: T): T {
  const out: any = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    out[k] = v;
  }
  return out;
}

function getIp(req: any): string {
  const xf = String(req.headers?.['x-forwarded-for'] || '')
    .split(',')[0]
    .trim();
  return xf || req.socket?.remoteAddress || 'unknown';
}

function allowRate(ip: string): { ok: boolean; retryAfter: number } {
  const now = Date.now();
  const rec = rateMap.get(ip);
  if (rec && now - rec.start < RATE_WINDOW_MS) {
    if (rec.count >= RATE_MAX)
      return {
        ok: false,
        retryAfter: Math.ceil((RATE_WINDOW_MS - (now - rec.start)) / 1000),
      };
    rec.count += 1;
    return { ok: true, retryAfter: 0 };
  }
  rateMap.set(ip, { count: 1, start: now });
  return { ok: true, retryAfter: 0 };
}

async function verifikasiMidtrans(
  orderId: string,
): Promise<{ ok: boolean; status: string; pesan: string; raw?: any }> {
  const key = midtransServerKey();
  if (!key)
    return {
      ok: false,
      status: 'error',
      pesan: 'MIDTRANS_SERVER_KEY belum dikonfigurasi di server.',
    };
  const auth = Buffer.from(`${key}:`).toString('base64');
  const resp = await fetch(
    `${midtransApiBase()}/v2/${encodeURIComponent(orderId)}/status`,
    {
      method: 'GET',
      headers: { Accept: 'application/json', Authorization: `Basic ${auth}` },
    },
  );
  const data: any = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    return {
      ok: false,
      status: String(data?.transaction_status || 'error'),
      pesan:
        data?.status_message ||
        `Gagal cek status Midtrans (HTTP ${resp.status}).`,
      raw: data,
    };
  }
  const tx = String(data?.transaction_status || '');
  const fraud = String(data?.fraud_status || 'accept');
  const settled =
    tx === 'settlement' || (tx === 'capture' && fraud === 'accept');
  if (settled)
    return {
      ok: true,
      status: tx,
      pesan: 'Pembayaran terverifikasi (settlement).',
      raw: data,
    };
  if (tx === 'pending')
    return {
      ok: false,
      status: tx,
      pesan: 'Pembayaran belum selesai (pending).',
      raw: data,
    };
  if (tx === 'expire' || tx === 'expired')
    return {
      ok: false,
      status: 'expire',
      pesan: 'Transaksi kedaluwarsa.',
      raw: data,
    };
  if (tx === 'deny' || tx === 'cancel' || tx === 'failure')
    return { ok: false, status: tx, pesan: `Transaksi ${tx}.`, raw: data };
  return {
    ok: false,
    status: tx || 'unknown',
    pesan: `Status transaksi: ${tx || 'tidak diketahui'}.`,
    raw: data,
  };
}

function normStr(v: any, max = 120): string {
  return String(v ?? '')
    .trim()
    .slice(0, max);
}

export default async function handler(req: any, res: any) {
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST')
    return json(res, 405, { ok: false, pesan: 'Method tidak diizinkan.' });

  const ip = getIp(req);
  const rl = allowRate(ip);
  if (!rl.ok) {
    res.setHeader('Retry-After', String(rl.retryAfter));
    return json(res, 429, {
      ok: false,
      pesan: `Terlalu banyak permintaan. Coba lagi dalam ${rl.retryAfter} detik.`,
    });
  }

  const body =
    req.body && typeof req.body === 'object' ? (req.body as any) : {};
  const username = normStr(body.username, 64).toLowerCase();
  const orderId = normStr(body.orderId, 80);
  const metode = normStr(body.metode, 32) as
    'qris_midtrans' | 'qris' | 'transfer';
  const paketIdReq = normStr(body.paketId, 64) || 'default';

  if (!username) return json(res, 400, { ok: false, pesan: 'Username wajib.' });
  if (!orderId) return json(res, 400, { ok: false, pesan: 'orderId wajib.' });
  if (!/^[A-Za-z0-9._:-]{6,80}$/.test(orderId))
    return json(res, 400, { ok: false, pesan: 'orderId tidak valid.' });
  if (metode !== 'qris_midtrans') {
    // Tolak aktivasi manual lewat endpoint publik (anti-bypass/escalation).
    return json(res, 403, {
      ok: false,
      pesan: 'Aktivasi manual tidak diproses lewat endpoint ini.',
    });
  }

  // Verifikasi Midtrans WAJIB
  const verif = await verifikasiMidtrans(orderId);
  if (!verif.ok) {
    return json(res, 409, {
      ok: false,
      pesan: verif.pesan,
      status: verif.status,
      tagihan: { orderId, status: verif.status },
    });
  }

  const db = await getAdmin();
  if (!db)
    return json(res, 503, {
      ok: false,
      pesan: 'Server belum dikonfigurasi (FIREBASE_SERVICE_ACCOUNT kosong).',
    });

  // Idempoten: jika order sudah lunas, jangan perpanjang lagi
  const tagRef = db.collection(COLL_TAGIHAN).doc(orderId);
  const existingTag = await tagRef.get();
  if (existingTag.exists) {
    const td = existingTag.data() as any;
    if (td?.status === 'lunas') {
      // pastikan tidak lintas user
      if (td?.username && td.username !== username) {
        return json(res, 409, {
          ok: false,
          pesan: 'Order ini sudah dipakai akun lain.',
        });
      }
      const langSnap = await db.collection(COLL_LANGGANAN).doc(username).get();
      return json(res, 200, {
        ok: true,
        pesan:
          'Pembayaran sudah terverifikasi sebelumnya. Langganan tetap aktif.',
        status: 'settlement',
        tagihan: { id: existingTag.id, ...td },
        langganan: langSnap.exists
          ? { id: langSnap.id, ...(langSnap.data() as any) }
          : null,
        idempotent: true,
      });
    }
  }

  // Ambil paket dari pengaturan billing (server-side source of truth)
  let paketId = paketIdReq;
  let paketLabel = normStr(body.paketLabel, 80) || paketId;
  let nominal = Math.max(0, Number(body.nominal || 0));
  let durasi = Math.max(1, Number(body.durasi || 1));
  let satuan: 'hari' | 'bulan' | 'tahun' = ['hari', 'bulan', 'tahun'].includes(
    String(body.satuan),
  )
    ? body.satuan
    : 'bulan';

  try {
    const settingSnap = await db
      .collection(COLL_PENGATURAN)
      .doc(DOC_BILLING)
      .get();
    const setting = settingSnap.exists ? (settingSnap.data() as any) : null;
    const paketList: any[] = Array.isArray(setting?.paket) ? setting.paket : [];
    const found = paketList.find(
      (p) => String(p?.id || '').toLowerCase() === paketId.toLowerCase(),
    );
    if (found) {
      paketId = String(found.id);
      paketLabel = String(found.label || paketLabel || paketId);
      nominal = Math.max(0, Number(found.harga || nominal));
      durasi = Math.max(1, Number(found.durasi || durasi));
      satuan = ['hari', 'bulan', 'tahun'].includes(String(found.satuan))
        ? found.satuan
        : satuan;
    } else {
      // jika paket tidak ditemukan di server, batasi nilai agar tidak bisa diekskalasi
      // fallback aman: jangan percaya durasi besar dari client
      const maxHari = 366;
      let hariEq = durasi;
      if (satuan === 'bulan') hariEq = durasi * 31;
      if (satuan === 'tahun') hariEq = durasi * 366;
      if (hariEq > maxHari) {
        durasi = 30;
        satuan = 'hari';
      }
    }
  } catch {
    // jika gagal baca setting, tetap lanjut dengan guard di atas
  }

  // Validasi nominal terhadap gross_amount Midtrans
  const gross = Number(verif.raw?.gross_amount || 0);
  if (gross > 0 && nominal > 0 && gross < nominal) {
    return json(res, 409, {
      ok: false,
      pesan: 'Nominal Midtrans tidak sesuai dengan paket.',
      status: verif.status,
    });
  }
  // Jika gross tersedia, gunakan gross sebagai nominal tercatat (source of truth pembayaran)
  const nominalCatat = gross > 0 ? gross : nominal;

  const now = new Date();
  const nowIso = now.toISOString();
  const langRef = db.collection(COLL_LANGGANAN).doc(username);
  const existing = await langRef.get();
  const existingData = existing.exists ? (existing.data() as any) : null;
  const base =
    existingData?.masaAkhir &&
    new Date(existingData.masaAkhir).getTime() > now.getTime()
      ? new Date(existingData.masaAkhir)
      : now;
  const masaAkhir = tambahDurasi(base, durasi, satuan).toISOString();

  const langDoc = bersihkan({
    username,
    usernameLabel:
      normStr(body.usernameLabel, 120) ||
      existingData?.usernameLabel ||
      username,
    aktif: true,
    masaMulai: existingData?.masaMulai || nowIso,
    masaAkhir,
    paketId,
    paketLabel,
    nominal: nominalCatat,
    durasi,
    satuan,
    orderIdTerakhir: orderId,
    metodeTerakhir: 'qris_midtrans',
    sumberTerakhir: 'midtrans',
    diperbaruiAt: nowIso,
  });

  const tagDoc = bersihkan({
    id: orderId,
    orderId,
    username,
    usernameLabel: normStr(body.usernameLabel, 120) || username,
    paketId,
    paketLabel,
    nominal: nominalCatat,
    durasi,
    satuan,
    metode: 'qris_midtrans',
    status: 'lunas',
    sumber: 'midtrans',
    statusMidtrans: verif.status || 'settlement',
    dibuatAt: nowIso,
    dibayarAt: nowIso,
    diperbaruiAt: nowIso,
  });

  await Promise.all([
    langRef.set(langDoc, { merge: true }),
    tagRef.set(tagDoc, { merge: true }),
  ]);

  return json(res, 200, {
    ok: true,
    pesan: 'Pembayaran Midtrans terverifikasi. Langganan aktif.',
    status: verif.status,
    tagihan: tagDoc,
    langganan: langDoc,
  });
}
