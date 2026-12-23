// @ts-nocheck
import { allowedTarget, resolveEpBase, setCors, DEFAULT_EP_BASE } from './_lib/common.js';

export default async function handler(req: any, res: any) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).send('Method not allowed');
  try {
    const q = req.query || {};
    let raw = String(q.url || q.path || '').trim();
    if (!raw) return res.status(400).send('path/url diperlukan');
    if (raw.startsWith('data:')) return res.status(400).send('data URL tidak didukung');
    // Normalisasi: beberapa pemanggil mengirim "/http(s)://..." sebagai path
    if (raw.startsWith('/http://') || raw.startsWith('/https://')) raw = raw.slice(1);

    const epBase = resolveEpBase(req.headers || {}, q);
    const JATIM_EP = (process.env.VITE_JATIM_EP_BASE_URL || DEFAULT_EP_BASE || 'https://presensi.bkd.jatimprov.go.id').replace(/\/$/, '');
    const MADIUN_EP = (process.env.VITE_MADIUN_EP_BASE_URL || 'https://presensimadiun.appdev.web.id').replace(/\/$/, '');

    const tryFetchImage = async (url: string) => {
      const upstream = await fetch(url, { headers: { 'Accept': 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8', 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' } });
      const buf = Buffer.from(await upstream.arrayBuffer());
      const ct = upstream.headers.get('content-type') || 'application/octet-stream';
      if (!upstream.ok || (ct.includes('text/html') && buf.length < 2048)) {
        throw new Error(`bad response ${upstream.status} ${ct}`);
      }
      return { status: upstream.status, ct, buf };
    };

    let candidates: string[] = [];
    if (raw.startsWith('http://') || raw.startsWith('https://')) {
      if (!allowedTarget(raw, true)) return res.status(403).send('Target gambar tidak diizinkan');
      candidates = [raw];
    } else {
      const cleanPath = raw.startsWith('/') ? raw : `/${raw}`;
      for (const base of [epBase, JATIM_EP, MADIUN_EP]) {
        if (!base) continue;
        const candidate = `${base}${cleanPath}`;
        if (!candidates.includes(candidate)) candidates.push(candidate);
      }
    }

    let lastErr: any = null;
    for (const url of candidates) {
      try {
        const { status, ct, buf } = await tryFetchImage(url);
        res.status(status).setHeader('Content-Type', ct).setHeader('Cache-Control', 'public, max-age=3600');
        return res.send(buf);
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('Gagal memuat gambar');
  } catch (e: any) {
    return res.status(502).send(`Gagal memuat gambar: ${e?.message || e}`);
  }
}
