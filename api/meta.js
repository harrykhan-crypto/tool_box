// Tool 2 — Website SEO / Meta Checker
import dns from 'node:dns/promises';
import net from 'node:net';
import * as cheerio from 'cheerio';
import { allowMethods } from '../lib/http.js';

const PRIVATE_HOST = /^(localhost|0\.0\.0\.0|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|\[?::1\]?$)/i;
const DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z][a-z0-9-]{1,62}$/i;

// Is this IP address on a private/internal network (or otherwise not a normal public address)?
function privateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  const v = ip.toLowerCase();
  if (v.startsWith('::ffff:')) return privateIp(v.slice(7));
  return v === '::' || v === '::1' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80');
}
// Only public websites may be checked: the name must resolve to public addresses only.
async function assertPublic(u) {
  if (!/^https?:$/.test(u.protocol) || !DOMAIN.test(u.hostname) || PRIVATE_HOST.test(u.hostname)) throw Object.assign(new Error('blocked'), { code: 'BLOCKED' });
  let addrs;
  try { addrs = await dns.lookup(u.hostname, { all: true }); } catch (e) { throw Object.assign(new Error('dns'), { cause: { code: e.code || 'ENOTFOUND' } }); }
  if (!addrs.length || addrs.some((a) => privateIp(a.address))) throw Object.assign(new Error('blocked'), { code: 'BLOCKED' });
}

export default async function handler(req, res) {
  if (!allowMethods(req, res, ['GET'])) return;

  let target = String(req.query.url || '').trim();
  if (!target) return res.status(400).json({ error: 'Provide a URL, e.g. ?url=example.com' });
  if (!/^https?:\/\//i.test(target)) target = 'https://' + target;

  let parsed;
  try { parsed = new URL(target); } catch {
    return res.status(400).json({ error: 'Invalid URL' });
  }
  // Must be a real domain name with a letter TLD (e.g. example.com). This also rejects bare numbers
  // like "1211313", which browsers/Node silently turn into an IP address (0.18.123.217).
  if (!/^https?:$/.test(parsed.protocol) || !DOMAIN.test(parsed.hostname)) {
    return res.status(400).json({ error: 'Please enter a website address, e.g. example.com or https://example.com/page' });
  }
  if (PRIVATE_HOST.test(parsed.hostname)) {
    return res.status(400).json({ error: 'Private / local addresses cannot be checked' });
  }

  const started = Date.now();
  let response, html, finalUrl;
  try {
    // Follow redirects by hand so every hop is checked (a public site must not bounce us to an internal address).
    const signal = AbortSignal.timeout(9000);
    let next = parsed;
    for (let hop = 0; ; hop++) {
      await assertPublic(next);
      response = await fetch(next.href, {
        redirect: 'manual', signal,
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ToolboxSEOChecker/1.0)', Accept: 'text/html,application/xhtml+xml' },
      });
      const loc = response.status >= 300 && response.status < 400 && response.headers.get('location');
      if (!loc) break;
      if (hop >= 5) throw Object.assign(new Error('redirects'), { code: 'REDIRECTS' });
      next = new URL(loc, next);
    }
    finalUrl = next.href;
    html = (await response.text()).slice(0, 3_000_000);
  } catch (err) {
    if (err.code === 'BLOCKED') return res.status(400).json({ error: 'Only public websites can be checked (this address points to a private or local network).' });
    if (err.code === 'REDIRECTS') return res.status(502).json({ error: 'This page redirects too many times.' });
    return res.status(502).json({
      error: err.name === 'TimeoutError' ? 'The site did not respond within 9 seconds. It may be down or very slow — try again later.'
        : /ENOTFOUND|EAI_AGAIN/.test(err.cause?.code || '') ? `“${parsed.hostname}” doesn’t seem to exist. Check the spelling of the address.`
        : /CERT|SSL|TLS/i.test(String(err.cause?.code || err.cause?.message || '')) ? 'This site has a broken security certificate (HTTPS), so it couldn’t be checked.'
        : /ECONNREFUSED|ECONNRESET/.test(err.cause?.code || '') ? 'The site refused the connection. It may be down — try again later.'
        : `Could not reach the site (${err.cause?.code || err.message}).`,
    });
  }
  const timeMs = Date.now() - started;

  const $ = cheerio.load(html);
  const meta = (sel) => $(sel).attr('content')?.trim() || null;
  const abs = (u) => { try { return u ? new URL(u, finalUrl).href : null; } catch { return u; } };

  const title = $('head title').first().text().trim() || null;
  const description = meta('meta[name="description"]');
  const h1 = $('h1').map((_, el) => $(el).text().trim().replace(/\s+/g, ' ')).get().filter(Boolean);
  const h2Count = $('h2').length;
  const images = $('img');
  const imagesNoAlt = images.filter((_, el) => !($(el).attr('alt') || '').trim()).length;

  let internalLinks = 0, externalLinks = 0;
  const host = new URL(finalUrl).hostname;
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href');
    if (!href || href.startsWith('#') || /^(mailto|tel|javascript):/i.test(href)) return;
    try { new URL(href, finalUrl).hostname === host ? internalLinks++ : externalLinks++; } catch {}
  });

  const data = {
    url: parsed.href,
    finalUrl: finalUrl,
    status: response.status,
    timeMs,
    https: finalUrl.startsWith('https://'),
    title,
    description,
    canonical: abs($('link[rel="canonical"]').attr('href')),
    robots: meta('meta[name="robots"]'),
    lang: $('html').attr('lang') || null,
    viewport: meta('meta[name="viewport"]'),
    favicon: abs($('link[rel~="icon"]').first().attr('href')) || abs('/favicon.ico'),
    og: {
      title: meta('meta[property="og:title"]'),
      description: meta('meta[property="og:description"]'),
      image: abs(meta('meta[property="og:image"]')),
      type: meta('meta[property="og:type"]'),
      siteName: meta('meta[property="og:site_name"]'),
    },
    twitter: {
      card: meta('meta[name="twitter:card"]'),
      title: meta('meta[name="twitter:title"]'),
      image: abs(meta('meta[name="twitter:image"]')),
    },
    headings: { h1, h2Count },
    images: { total: images.length, withoutAlt: imagesNoAlt },
    links: { internal: internalLinks, external: externalLinks },
  };

  // Simple score + suggestions
  const checks = [
    [data.status >= 200 && data.status < 300, `Page ne status ${data.status} diya`],
    [data.https, 'Site is not served over HTTPS'],
    [!!title, 'Title tag is missing'],
    [!title || (title.length >= 20 && title.length <= 65), `Title is ${title?.length} characters (20–65 is better)`],
    [!!description, 'Meta description is missing'],
    [!description || (description.length >= 50 && description.length <= 160), `Description is ${description?.length} characters (50–160 is better)`],
    [h1.length === 1, h1.length === 0 ? 'No H1 heading' : `${h1.length} H1 headings (there should be only 1)`],
    [!!data.viewport, 'No viewport meta tag (breaks mobile)'],
    [!!data.lang, '<html lang="..."> is not set'],
    [!!data.canonical, 'No canonical link'],
    [!!data.og.title && !!data.og.image, 'Open Graph title/image missing (no preview when shared on social)'],
    [imagesNoAlt === 0, `${imagesNoAlt} images have no alt text`],
    [timeMs < 2500, `Page is slow (${timeMs} ms)`],
  ];
  const issues = checks.filter(([ok]) => !ok).map(([, msg]) => msg);
  data.score = Math.round(((checks.length - issues.length) / checks.length) * 100);
  data.issues = issues;

  res.setHeader('Cache-Control', 's-maxage=60');
  res.status(200).json(data);
}
