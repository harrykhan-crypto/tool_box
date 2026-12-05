// Local testing ke liye chhota server: `npm run dev` → http://localhost:3000
// (Vercel par is file ki zaroorat nahi; wahan Vercel khud api/ aur public/ chalata hai)
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.jpg': 'image/jpeg', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8' };

function vercelify(req, res, url, raw) {
  req.query = Object.fromEntries(url.searchParams);
  const type = req.headers['content-type'] || '';
  req.body = raw.length ? (type.includes('json') ? safeJson(raw.toString()) : raw.toString()) : undefined;
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (o) => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); return res; };
  res.send = (d) => { if (typeof d === 'object' && !Buffer.isBuffer(d)) return res.json(d); res.end(d); return res; };
}
const safeJson = (s) => { try { return JSON.parse(s); } catch { return s; } };

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const chunks = []; for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks);
  try {
    // vercel.json wala rewrite
    const short = url.pathname.match(/^\/s\/([^/]+)$/);
    if (short) { url.pathname = '/api/go'; url.searchParams.set('code', short[1]); }

    const api = url.pathname.match(/^\/api\/([\w-]+)$/);
    if (api) {
      const mod = await import(pathToFileURL(path.join(root, 'api', api[1] + '.js')).href);
      if (mod.config?.runtime === 'edge') {
        const request = new Request(url, { method: req.method, headers: req.headers, body: raw.length ? raw : undefined });
        const response = await mod.default(request);
        res.writeHead(response.status, Object.fromEntries(response.headers));
        return res.end(Buffer.from(await response.arrayBuffer()));
      }
      vercelify(req, res, url, raw);
      return await mod.default(req, res);
    }

    // vercel.json redirects + cleanUrls (/tools/seo → public/tools/seo.html)
    if (/^\/(tools|app)\/?$/.test(url.pathname)) { res.writeHead(307, { Location: '/tools/dev' }); return res.end(); }
    if (/^\/[\w/-]+[\w-]$/.test(url.pathname)) url.pathname += '.html';

    let file = path.join(root, 'public', decodeURIComponent(url.pathname));
    if (!file.startsWith(path.join(root, 'public'))) throw Object.assign(new Error(), { code: 'ENOENT' });
    if (url.pathname.endsWith('/')) file = path.join(file, 'index.html');
    const data = await fs.readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ERR_MODULE_NOT_FOUND') {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(await fs.readFile(path.join(root, 'public', '404.html')).catch(() => 'Not found'));
    }
    console.error(err);
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Server error', detail: err.message }));
  }
}).listen(PORT, () => console.log(`🚀 Toolbox chal raha hai: http://localhost:${PORT}`));
