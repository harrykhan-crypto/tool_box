// /s/:code yahan aata hai (vercel.json rewrite) aur asal URL par bhej deta hai
import { getLink, incrClicks, storeReady } from '../lib/store.js';

export default async function handler(req, res) {
  const code = String(req.query.code || '');
  const link = storeReady && code ? await getLink(code) : null;
  if (!link || !link.url) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.end('<h1 style="font-family:sans-serif;text-align:center;margin-top:20vh">404 — Yeh link nahi mila</h1><p style="text-align:center"><a href="/">Home</a></p>');
  }
  await incrClicks(code);
  res.statusCode = 302;
  res.setHeader('Location', link.url);
  res.setHeader('Cache-Control', 'no-store');
  res.end();
}
