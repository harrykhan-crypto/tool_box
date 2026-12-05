// /s/:code yahan aata hai (vercel.json rewrite) aur asal URL par bhej deta hai
import { getLink, incrClicks, storeReady } from '../lib/store.js';
import { notFoundPage } from '../lib/notfound.js';

export default async function handler(req, res) {
  const code = String(req.query.code || '');
  let link = null;
  try { link = storeReady && code ? await getLink(code) : null; } catch (e) {
    console.error('go:', e);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Retry-After', '5');
    return res.end('<h1 style="font-family:sans-serif;text-align:center;margin-top:20vh">Temporarily unavailable</h1><p style="text-align:center;font-family:sans-serif">Please refresh in a few seconds.</p>');
  }
  if (!link || !link.url) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.end(notFoundPage({ title: 'Short link not found', text: 'This short link doesn’t exist. Check that it was copied completely.' }));
  }
  try { await incrClicks(code); } catch (e) { console.error('go: click count', e); } // never block the redirect
  res.statusCode = 302;
  res.setHeader('Location', link.url);
  res.setHeader('Cache-Control', 'no-store');
  res.end();
}
