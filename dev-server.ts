import express from 'express';
import cors from 'cors';
import { createServer as createViteServer } from 'vite';
import http from 'node:http';
import { URL } from 'node:url';

const PORT = Number(process.env.PORT || 5173);
const PRESENSI_VERSION = 89;

const DEFAULT_GATEWAY =
  process.env.PRESENSI_DEFAULT_GATEWAY_URL ||
  'https://presensi.bkd.jatimprov.go.id/service';
const DEFAULT_EP_BASE =
  process.env.PRESENSI_DEFAULT_EP_BASE_URL ||
  'https://presensi.bkd.jatimprov.go.id';

const ALLOWED_HOSTS = (
  process.env.PRESENSI_ALLOWED_HOSTS ||
  'presensi.bkd.jatimprov.go.id,absen.madiunkab.go.id,presensimadiun.appdev.web.id'
)
  .split(',')
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

function hostOf(u: string): string | null {
  try {
    return new URL(u).hostname.toLowerCase();
  } catch {
    return null;
  }
}
function allowedTarget(u: string, allowEp = false): boolean {
  const h = hostOf(u);
  if (!h || !ALLOWED_HOSTS.includes(h)) return false;
  if (allowEp) return true;
  return u.includes('/service') || u.includes('absensApi');
}
function resolveGateway(req: express.Request, param: any): string {
  const h = req.headers['x-presensi-gateway'];
  if (typeof h === 'string' && allowedTarget(h, false)) return h;
  const p = param?.gateway_url;
  if (typeof p === 'string' && allowedTarget(p, false)) return p;
  return DEFAULT_GATEWAY;
}
function resolveEpBase(req: express.Request): string {
  const h = req.headers['x-presensi-ep-base'];
  if (typeof h === 'string' && allowedTarget(h, true))
    return h.replace(/\/$/, '');
  const q = typeof req.query.ep_base === 'string' ? req.query.ep_base : '';
  if (q && allowedTarget(q, true)) return q.replace(/\/$/, '');
  return DEFAULT_EP_BASE.replace(/\/$/, '');
}

function sendJson(res: express.Response, status: number, body: any) {
  res
    .status(status)
    .setHeader('Content-Type', 'application/json; charset=utf-8')
    .send(JSON.stringify(body));
}

async function readRawBody(req: express.Request): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req)
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks);
}

async function start() {
  const app = express();
  app.use(cors({ origin: true, credentials: true }));

  // RPC
  app.post('/api/rpc', express.json({ limit: '2mb' }), async (req, res) => {
    try {
      const input = req.body || {};
      const paramIn =
        input.param &&
        typeof input.param === 'object' &&
        !Array.isArray(input.param)
          ? { ...input.param }
          : {};
      const gateway = resolveGateway(req, paramIn);
      delete paramIn.gateway_url;
      if (paramIn.api_key == null) paramIn.api_key = '';
      if (paramIn.last_latlong == null) paramIn.last_latlong = '';
      if (paramIn.imei == null) paramIn.imei = '';
      const envelope = {
        jsonrpc: 2,
        method: 'POST',
        version: PRESENSI_VERSION,
        object: String(input.object || ''),
        param: paramIn,
      };
      const upstream = await fetch(gateway, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=UTF-8',
          Accept: 'application/json',
          'User-Agent': 'okhttp/4.12.0',
        },
        body: JSON.stringify(envelope),
      });
      const text = await upstream.text();
      let data: any;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = {
          error: 'Respons gateway bukan JSON',
          raw: text,
          huluStatus: 502,
        };
      }
      if (!upstream.ok) {
        const obj =
          data && typeof data === 'object'
            ? { ...data }
            : { error: String(text || upstream.statusText) };
        if (obj.huluStatus == null) obj.huluStatus = upstream.status;
        return sendJson(res, upstream.status, obj);
      }
      return sendJson(res, 200, data);
    } catch (e: any) {
      return sendJson(res, 502, {
        error: `Gagal menghubungi gateway: ${e?.message || e}`,
        errorCode: 502,
        huluStatus: 502,
      });
    }
  });

  // Upload multipart passthrough
  app.all('/api/upload', async (req, res) => {
    try {
      const epBase = resolveEpBase(req);
      const path =
        typeof req.query.path === 'string' ? req.query.path : '/importfile';
      let upstreamUrl = '';
      if (path.startsWith('http')) {
        if (!allowedTarget(path, true))
          return sendJson(res, 403, { error: 'Target upload tidak diizinkan' });
        upstreamUrl = path;
      } else if (path.startsWith('/')) {
        upstreamUrl = `${epBase}${path}`;
      } else {
        upstreamUrl = `${epBase}/${path}`;
      }
      const body = await readRawBody(req);
      const headers: Record<string, string> = { Accept: 'application/json' };
      const ct = req.headers['content-type'];
      if (typeof ct === 'string') headers['Content-Type'] = ct;
      const upstream = await fetch(upstreamUrl, {
        method: req.method,
        headers,
        body: body.length ? body : undefined,
      });
      const text = await upstream.text();
      let data: any;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = { raw: text };
      }
      return res
        .status(upstream.status)
        .type('application/json')
        .send(JSON.stringify(data));
    } catch (e: any) {
      return sendJson(res, 502, { error: String(e?.message || e) });
    }
  });

  // Proxy image (epBase + profil jatim/madiun)
  app.get('/api/proxy-image', async (req, res) => {
    try {
      let raw = String(req.query.url || req.query.path || '').trim();
      if (!raw) return res.status(400).send('path/url diperlukan');
      if (raw.startsWith('data:'))
        return res.status(400).send('data URL tidak didukung');
      // Normalisasi: beberapa pemanggil mengirim "/http(s)://..." sebagai path
      if (raw.startsWith('/http://') || raw.startsWith('/https://'))
        raw = raw.slice(1);

      const epBase = resolveEpBase(req);
      const JATIM_EP = (
        process.env.VITE_JATIM_EP_BASE_URL ||
        process.env.PRESENSI_DEFAULT_EP_BASE_URL ||
        'https://presensi.bkd.jatimprov.go.id'
      ).replace(/\/$/, '');
      const MADIUN_EP = (
        process.env.VITE_MADIUN_EP_BASE_URL ||
        'https://presensimadiun.appdev.web.id'
      ).replace(/\/$/, '');

      const tryFetchImage = async (url: string) => {
        const upstream = await fetch(url, {
          headers: {
            Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
            'User-Agent':
              'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          },
        });
        const buf = Buffer.from(await upstream.arrayBuffer());
        const ct =
          upstream.headers.get('content-type') || 'application/octet-stream';
        if (!upstream.ok || (ct.includes('text/html') && buf.length < 2048)) {
          throw new Error(`bad response ${upstream.status} ${ct}`);
        }
        return { status: upstream.status, ct, buf };
      };

      let candidates: string[] = [];
      if (raw.startsWith('http://') || raw.startsWith('https://')) {
        if (!allowedTarget(raw, true))
          return res.status(403).send('Target gambar tidak diizinkan');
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
          return res
            .status(status)
            .setHeader('Content-Type', ct)
            .setHeader('Cache-Control', 'public, max-age=3600')
            .send(buf);
        } catch (e) {
          lastErr = e;
        }
      }
      throw lastErr || new Error('Gagal memuat gambar');
    } catch (e: any) {
      return res.status(502).send(`Gagal memuat gambar: ${e?.message || e}`);
    }
  });

  // EP reverse proxy (for web/pages/assets + set-cookie/location rewrite)
  const epHandler = async (req: express.Request, res: express.Response) => {
    try {
      const epBase = resolveEpBase(req);
      const original = req.originalUrl || req.url || '/ep/';
      let upstreamPath = original.replace(/^\/ep/, '') || '/';
      // Normalisasi path: klien memakai /p/... sebagai path aman, upstream memakai /index.php/...
      upstreamPath = upstreamPath.replace(/^\/p(\/|$)/, '/index.php$1');
      const upstreamUrl = `${epBase}${upstreamPath}`;
      const headers: Record<string, string> = {};
      for (const [k, v] of Object.entries(req.headers)) {
        if (!v) continue;
        const lk = k.toLowerCase();
        if (
          [
            'host',
            'connection',
            'content-length',
            'origin',
            'referer',
            'x-presensi-ep-base',
            'x-presensi-gateway',
            'accept-encoding',
          ].includes(lk)
        )
          continue;
        headers[k] = Array.isArray(v) ? v.join(', ') : String(v);
      }
      headers['Origin'] = epBase;
      headers['Referer'] = `${epBase}/`;
      try {
        headers['Host'] = new URL(epBase).host;
      } catch {}

      let body: Buffer | undefined;
      if (!['GET', 'HEAD'].includes(req.method)) {
        body = await readRawBody(req);
      }
      const upstream = await fetch(upstreamUrl, {
        method: req.method,
        headers,
        body: body && body.length ? body : undefined,
        redirect: 'manual',
      });
      const buf = Buffer.from(await upstream.arrayBuffer());
      const respStatus = upstream.status;
      const respHeaders = upstream.headers;

      // copy headers with rewrites
      const getSetCookie = (respHeaders as any).getSetCookie?.bind(respHeaders);
      if (typeof getSetCookie === 'function') {
        const cookies: string[] = getSetCookie() || [];
        for (const c of cookies) {
          const filtered =
            c
              .split(';')
              .filter((p: string) => {
                const t = p.trim().toLowerCase();
                return (
                  !t.startsWith('domain=') &&
                  !t.startsWith('path=') &&
                  t !== 'secure' &&
                  !t.startsWith('samesite=')
                );
              })
              .join(';') + '; Path=/ep; SameSite=Lax';
          res.append('Set-Cookie', filtered);
        }
      } else {
        const sc = (respHeaders as any).get?.('set-cookie');
        if (sc) {
          const arr = Array.isArray(sc) ? sc : [sc];
          for (const c of arr) {
            const filtered =
              String(c)
                .split(';')
                .filter((p: string) => {
                  const t = p.trim().toLowerCase();
                  return (
                    !t.startsWith('domain=') &&
                    !t.startsWith('path=') &&
                    t !== 'secure' &&
                    !t.startsWith('samesite=')
                  );
                })
                .join(';') + '; Path=/ep; SameSite=Lax';
            res.append('Set-Cookie', filtered);
          }
        }
      }
      respHeaders.forEach((value, key) => {
        const lk = key.toLowerCase();
        if (
          [
            'content-length',
            'connection',
            'transfer-encoding',
            'set-cookie',
            'content-encoding',
          ].includes(lk)
        )
          return;
        if (lk === 'location') {
          let loc = value;
          try {
            const u = new URL(loc, epBase);
            loc = u.pathname + u.search + u.hash;
          } catch {
            // keep as-is
          }
          if (!loc.startsWith('/')) loc = '/' + loc;
          if (!loc.startsWith('/ep/')) loc = '/ep' + (loc === '/' ? '/' : loc);
          loc = loc.replace(/\/index\.php(\/|$)/g, '/p$1');
          res.setHeader('Location', loc);
          return;
        }
        res.setHeader(key, value);
      });
      res.status(respStatus).send(buf);
    } catch (e: any) {
      res.status(502).send(`Proxy error: ${e?.message || e}`);
    }
  };
  app.use('/ep', epHandler);

  // Midtrans + billing (local dev) - handler API lokal
  const json1mb = express.json({ limit: '1mb' });
  app.all('/api/midtrans-charge', json1mb, async (req, res) => {
    try {
      const mod = await import('./api/midtrans-charge.ts');
      return await (mod.default as any)(req, res);
    } catch (e: any) {
      return res
        .status(500)
        .json({ error: e?.message || 'midtrans-charge error' });
    }
  });
  app.all('/api/billing-aktivasi', json1mb, async (req, res) => {
    try {
      const mod = await import('./api/billing-aktivasi.ts');
      return await (mod.default as any)(req, res);
    } catch (e: any) {
      return res
        .status(500)
        .json({ error: e?.message || 'billing-aktivasi error' });
    }
  });
  app.all('/api/health', async (_req, res) => {
    try {
      const mod = await import('./api/health.ts');
      return await (mod.default as any)(_req, res);
    } catch (e: any) {
      return res.status(500).json({ error: e?.message || 'health error' });
    }
  });

  // Vite middleware (dev)
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });
  app.use(vite.middlewares);

  const server = http.createServer(app);
  server.listen(PORT, () => {
    console.log(`[dev] TETUKO dev server running at http://localhost:${PORT}`);
    console.log(
      `[dev] Local API/proxy enabled: /api/rpc /api/upload /api/proxy-image /api/midtrans-charge /api/billing-aktivasi /api/health /ep`,
    );
  });
}

start().catch((err) => {
  console.error('Failed to start dev server', err);
  process.exit(1);
});
