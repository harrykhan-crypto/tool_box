// Tool 4 — OG Image / Social Card Generator (Node.js function)
// Use: /api/og?title=Hello&subtitle=World&theme=gradient
import { ImageResponse } from '@vercel/og';

// Node runtime: Edge par @vercel/og ka stream fail hone par khaali 200 response aata tha.

const THEMES = {
  gradient: { bg: 'linear-gradient(135deg, #4f46e5 0%, #9333ea 50%, #ec4899 100%)', fg: '#ffffff', sub: 'rgba(255,255,255,0.85)' },
  dark:     { bg: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)', fg: '#f8fafc', sub: '#94a3b8' },
  light:    { bg: 'linear-gradient(135deg, #ffffff 0%, #eef2ff 100%)', fg: '#0f172a', sub: '#475569' },
  ocean:    { bg: 'linear-gradient(135deg, #0ea5e9 0%, #10b981 100%)', fg: '#ffffff', sub: 'rgba(255,255,255,0.9)' },
  sunset:   { bg: 'linear-gradient(135deg, #f97316 0%, #e11d48 100%)', fg: '#ffffff', sub: 'rgba(255,255,255,0.9)' },
};

const h = (type, style, children) => ({ type, props: { style, children } });

export default async function handler(req, res) {
  const searchParams = new URL(req.url, 'http://localhost').searchParams;
  const title = (searchParams.get('title') || 'Your title goes here').slice(0, 120);
  const subtitle = (searchParams.get('subtitle') || '').slice(0, 200);
  const site = (searchParams.get('site') || '').slice(0, 60);
  const t = THEMES[searchParams.get('theme')] || THEMES.gradient;
  const size = title.length > 60 ? 56 : title.length > 30 ? 68 : 82;

  const children = [
    h('div', { display: 'flex', fontSize: size, fontWeight: 800, color: t.fg, lineHeight: 1.1, letterSpacing: '-0.02em' }, title),
  ];
  if (subtitle) children.push(h('div', { display: 'flex', fontSize: 34, color: t.sub, marginTop: 28, lineHeight: 1.35 }, subtitle));

  const root = h('div', {
    width: '100%', height: '100%', display: 'flex', flexDirection: 'column',
    justifyContent: 'space-between', padding: '72px 80px', backgroundImage: t.bg,
  }, [
    h('div', { display: 'flex', flexDirection: 'column' }, children),
    h('div', { display: 'flex', alignItems: 'center', fontSize: 28, color: t.sub }, [
      h('div', { width: 16, height: 16, borderRadius: 8, background: t.fg, marginRight: 14 }, ''),
      site || 'toolbox',
    ]),
  ]);

  try {
    const image = new ImageResponse(root, { width: 1200, height: 630 });
    const png = Buffer.from(await image.arrayBuffer());
    res.setHeader('Content-Type', 'image/png');
    // Browser har baar server se poochhe (max-age=0); Vercel CDN 1 din cache kare aur har deploy par khud saaf ho.
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=86400, stale-while-revalidate=604800');
    res.status(200).send(png);
  } catch (err) {
    console.error('OG image error:', err);
    res.status(500).json({ error: 'Could not generate OG image', detail: err.message });
  }
}
