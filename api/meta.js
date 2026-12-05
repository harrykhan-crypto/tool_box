// Tool 2 — Website SEO / Meta Checker
import * as cheerio from 'cheerio';
import { allowMethods } from '../lib/http.js';

const PRIVATE_HOST = /^(localhost|0\.0\.0\.0|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|\[?::1\]?$)/i;

export default async function handler(req, res) {
  if (!allowMethods(req, res, ['GET'])) return;

  let target = String(req.query.url || '').trim();
  if (!target) return res.status(400).json({ error: 'URL do, jaise ?url=example.com' });
  if (!/^https?:\/\//i.test(target)) target = 'https://' + target;

  let parsed;
  try { parsed = new URL(target); } catch {
    return res.status(400).json({ error: 'URL theek nahi hai' });
  }
  if (PRIVATE_HOST.test(parsed.hostname)) {
    return res.status(400).json({ error: 'Private / local addresses check nahi ho sakte' });
  }

  const started = Date.now();
  let response, html;
  try {
    response = await fetch(parsed.href, {
      redirect: 'follow',
      signal: AbortSignal.timeout(9000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; ToolboxSEOChecker/1.0)',
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    html = (await response.text()).slice(0, 3_000_000);
  } catch (err) {
    return res.status(502).json({
      error: err.name === 'TimeoutError' ? 'Site ne 9 second mein jawab nahi diya' : `Site tak nahi pohanch sake: ${err.message}`,
    });
  }
  const timeMs = Date.now() - started;

  const $ = cheerio.load(html);
  const meta = (sel) => $(sel).attr('content')?.trim() || null;
  const abs = (u) => { try { return u ? new URL(u, response.url).href : null; } catch { return u; } };

  const title = $('head title').first().text().trim() || null;
  const description = meta('meta[name="description"]');
  const h1 = $('h1').map((_, el) => $(el).text().trim().replace(/\s+/g, ' ')).get().filter(Boolean);
  const h2Count = $('h2').length;
  const images = $('img');
  const imagesNoAlt = images.filter((_, el) => !($(el).attr('alt') || '').trim()).length;

  let internalLinks = 0, externalLinks = 0;
  const host = new URL(response.url).hostname;
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href');
    if (!href || href.startsWith('#') || /^(mailto|tel|javascript):/i.test(href)) return;
    try { new URL(href, response.url).hostname === host ? internalLinks++ : externalLinks++; } catch {}
  });

  const data = {
    url: parsed.href,
    finalUrl: response.url,
    status: response.status,
    timeMs,
    https: response.url.startsWith('https://'),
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
    [data.https, 'Site HTTPS par nahi hai'],
    [!!title, 'Title tag missing hai'],
    [!title || (title.length >= 20 && title.length <= 65), `Title ${title?.length} characters ka hai (20–65 behtar hai)`],
    [!!description, 'Meta description missing hai'],
    [!description || (description.length >= 50 && description.length <= 160), `Description ${description?.length} characters ki hai (50–160 behtar hai)`],
    [h1.length === 1, h1.length === 0 ? 'Koi H1 heading nahi hai' : `${h1.length} H1 headings hain (sirf 1 honi chahiye)`],
    [!!data.viewport, 'Viewport meta tag nahi hai (mobile par masla)'],
    [!!data.lang, '<html lang="..."> set nahi hai'],
    [!!data.canonical, 'Canonical link nahi hai'],
    [!!data.og.title && !!data.og.image, 'Open Graph title/image missing (social share par preview nahi aayega)'],
    [imagesNoAlt === 0, `${imagesNoAlt} images ka alt text nahi hai`],
    [timeMs < 2500, `Page slow hai (${timeMs} ms)`],
  ];
  const issues = checks.filter(([ok]) => !ok).map(([, msg]) => msg);
  data.score = Math.round(((checks.length - issues.length) / checks.length) * 100);
  data.issues = issues;

  res.setHeader('Cache-Control', 's-maxage=60');
  res.status(200).json(data);
}
