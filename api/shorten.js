// Tool 5 — Link Shortener
// POST { url, alias? }  -> naya short link
// GET  ?code=abc        -> us link ke stats (clicks)
import crypto from 'node:crypto';
import { allowMethods, getBody, getOrigin } from '../lib/http.js';
import { getLink, setLinkIfNew, storeReady, storeMode, storeSource, pingStore } from '../lib/store.js';

const ALPHABET = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const randomCode = (n = 6) => Array.from(crypto.randomBytes(n), (b) => ALPHABET[b % ALPHABET.length]).join('');
const RESERVED = new Set(['api', 'admin', 's', 'index', 'static']);

const NOT_CONNECTED = 'The link database isn’t connected to this deployment yet. In Vercel: Storage → connect Upstash Redis to this project, then make a new Production deployment (Deployments → ⋯ → Redeploy).';
const DB_DOWN = 'The link database didn’t respond. Please try again in a moment.';

export default async function handler(req, res) {
  if (!allowMethods(req, res, ['GET', 'POST'])) return;
  res.setHeader('Cache-Control', 'no-store');
  try {
    return await handle(req, res);
  } catch (e) {
    console.error('shorten:', e);
    const auth = /unauthori[sz]ed|WRONGPASS|invalid token|401/i.test(String(e?.message));
    return res.status(503).json({ error: auth ? 'The link database rejected its credentials. In Vercel, reconnect the Upstash database to this project, then redeploy.' : DB_DOWN });
  }
}

async function handle(req, res) {
  const origin = getOrigin(req);

  // GET /api/shorten (no code) → health check: is the database connected and answering?
  if (req.method === 'GET' && !req.query.code) {
    const ok = storeReady && (await pingStore());
    return res.status(ok ? 200 : 503).json({ ok, storage: storeMode, source: storeSource, ...(ok ? {} : { error: NOT_CONNECTED }) });
  }
  if (!storeReady) return res.status(503).json({ error: NOT_CONNECTED });

  if (req.method === 'GET') {
    const code = String(req.query.code || '').trim();
    const link = code && (await getLink(code));
    if (!link || !link.url) return res.status(404).json({ error: 'Short link not found' });
    return res.status(200).json({ code, shortUrl: `${origin}/s/${code}`, url: link.url, clicks: Number(link.clicks || 0), createdAt: link.createdAt });
  }

  const body = getBody(req);
  let url = String(body.url || '').trim();
  if (!url) return res.status(400).json({ error: 'Please enter a link to shorten.' });
  if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) throw new Error();
    url = u.href;
  } catch {
    return res.status(400).json({ error: 'That doesn’t look like a valid link (e.g. https://example.com).' });
  }

  const alias = String(body.alias || '').trim();
  const data = { url, clicks: 0, createdAt: new Date().toISOString() };
  let code;

  if (alias) {
    if (!/^[a-zA-Z0-9_-]{3,32}$/.test(alias) || RESERVED.has(alias.toLowerCase())) {
      return res.status(400).json({ error: 'Alias must be 3–32 characters (only a-z, 0-9, - and _)' });
    }
    if (!(await setLinkIfNew(alias, data))) return res.status(409).json({ error: 'This alias is already taken' });
    code = alias;
  } else {
    for (let i = 0; i < 5 && !code; i++) {
      const c = randomCode();
      if (await setLinkIfNew(c, data)) code = c;
    }
    if (!code) return res.status(500).json({ error: 'Could not generate a code, please try again' });
  }

  const shortUrl = `${origin}/s/${code}`;
  res.status(201).json({ code, shortUrl, url, qr: `${origin}/api/qr?text=${encodeURIComponent(shortUrl)}`, storage: storeMode });
}
