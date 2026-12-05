// Har tool ka static page + sitemap.xml + robots.txt banata hai.
// Chalao: npm run build:pages   (templates/tool-page.html badalne ke baad)
// Generated files (public/tools/*.html, public/sitemap.xml, public/robots.txt) commit hoti hain.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Custom domain lagao to sirf yeh line badlo aur script dobara chalao.
export const SITE = 'https://toolbox-nine-nu.vercel.app';

export const TOOLS = [
  {
    slug: 'dev', name: 'Dev Tools',
    title: 'Free Developer Tools — JSON Formatter, Base64, JWT Decoder, Hash, UUID',
    description: 'Free online developer toolbox: format and minify JSON, Base64 encode/decode, URL encode, decode JWT tokens, generate MD5/SHA hashes, UUIDs and convert Unix timestamps. No signup.',
    og: 'JSON, Base64, JWT, Hash, UUID, Timestamp',
  },
  {
    slug: 'seo', name: 'SEO Checker',
    title: 'Free SEO Checker — Meta Tags, Open Graph & Google Preview',
    description: 'Check any website’s SEO for free: title, meta description, Open Graph and Twitter tags, headings, canonical and a Google search preview with an SEO score.',
    og: 'Meta tags, OG tags and Google preview',
  },
  {
    slug: 'invoice', name: 'Invoice Generator',
    title: 'Free Invoice Generator — Download PDF Invoices (PKR, USD, AED)',
    description: 'Create professional PDF invoices for free. Add items, tax and discount in PKR, USD, EUR, GBP, AED or SAR and download instantly. No signup needed.',
    og: 'Professional PDF invoices, free',
  },
  {
    slug: 'og', name: 'OG Image Generator',
    title: 'Free OG Image Generator — Social Share Cards (1200×630)',
    description: 'Generate 1200×630 Open Graph images for blogs, LinkedIn and Twitter/X. Pick a theme, copy the image URL straight into your og:image tag.',
    og: '1200×630 social cards, 5 themes',
  },
  {
    slug: 'image', name: 'Image Compressor',
    title: 'Free Image Compressor — Compress & Resize JPG, PNG, WebP',
    description: 'Compress and resize JPG, PNG and WebP images online for free. Convert to WebP, set quality and max width. Runs in your browser — images are never uploaded.',
    og: 'JPG, PNG, WebP · in your browser, no upload',
  },
  {
    slug: 'pdf', name: 'PDF Tools',
    title: 'Free PDF Tools — Merge, Split, Compress PDF & JPG to PDF (No Upload)',
    description: 'Merge PDF files, split or extract pages, rotate, reorder and delete pages, compress PDFs and convert JPG/PNG images to PDF — free, no signup, no watermark. Runs in your browser, so your files are never uploaded.',
    og: 'Merge · Split · Compress · JPG → PDF — no upload',
  },
  {
    slug: 'convert', name: 'PDF Converter',
    title: 'Free PDF Converter — PDF to JPG, PDF to Text, Word to PDF (No Upload)',
    description: 'Convert PDF to JPG or PNG images, extract text from a PDF, and turn Word (.docx) documents into PDF — free, no signup, no watermark. Runs in your browser, so your files are never uploaded.',
    og: 'PDF → JPG · PDF → Text · Word → PDF — no upload',
  },
  {
    slug: 'password', name: 'Password Generator',
    title: 'Free Password Generator — Strong Passwords, Passphrases & PINs',
    description: 'Generate strong random passwords, memorable passphrases, pronounceable passwords and PINs in your browser. Live strength meter, crack-time estimate, bulk export and a password strength checker. Nothing is sent or stored.',
    og: 'Passwords, passphrases & PINs · 100% in your browser',
  },
  {
    slug: 'calc', name: 'Calculators',
    title: 'Free Online Calculators — Loan EMI, Percentage, Age & Zakat Calculator',
    description: 'Free loan EMI calculator with a repayment schedule, percentage and discount calculator, GST/tax calculator, age and date difference calculator, and a Zakat calculator in PKR with gold and silver nisab. Instant, no signup.',
    og: 'Loan EMI · Percentage · Age & Date · Zakat',
  },
  {
    slug: 'short', name: 'Link Shortener',
    title: 'Free Link Shortener with QR Code & Click Stats',
    description: 'Shorten long links for free with a custom alias, get a QR code and track clicks. Simple, fast and no signup.',
    og: 'Short links, QR codes and click stats',
  },
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const ogImage = (title, subtitle) =>
  `${SITE}/api/og?${new URLSearchParams({ title, subtitle, site: new URL(SITE).host, theme: 'gradient' })}`;

function seoBlock(t) {
  const url = `${SITE}/tools/${t.slug}`;
  const img = ogImage(t.name, t.og);
  const fullTitle = `${t.title} | Toolbox`;
  const ld = [
    {
      '@context': 'https://schema.org', '@type': 'WebApplication',
      name: `${t.name} — Toolbox`, url, description: t.description,
      applicationCategory: 'UtilitiesApplication', operatingSystem: 'Any', browserRequirements: 'Requires JavaScript',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      author: { '@type': 'Person', name: 'Harry Khan', url: 'https://github.com/harrykhan-crypto' },
    },
    {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: 'Tools', item: `${SITE}/tools/dev` },
        { '@type': 'ListItem', position: 3, name: t.name, item: url },
      ],
    },
  ];
  return `  <title>${esc(fullTitle)}</title>
  <meta name="description" content="${esc(t.description)}" />
  <link rel="canonical" href="${url}" />
  <meta name="robots" content="index, follow" />
  <meta name="theme-color" content="#05060c" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Toolbox" />
  <meta property="og:url" content="${url}" />
  <meta property="og:title" content="${esc(fullTitle)}" />
  <meta property="og:description" content="${esc(t.description)}" />
  <meta property="og:image" content="${esc(img)}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(fullTitle)}" />
  <meta name="twitter:description" content="${esc(t.description)}" />
  <meta name="twitter:image" content="${esc(img)}" />
  <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;
}

function renderTool(tpl, t) {
  let html = tpl.replace('  <!--SEO-->', seoBlock(t));
  // Sahi tab/panel pehle se active (bina JavaScript ke bhi sahi tool dikhe)
  html = html.replace(/class="tab active"/g, 'class="tab"').replace(/class="panel active"/g, 'class="panel"');
  html = html.replace(`class="tab" data-tab="${t.slug}"`, `class="tab active" data-tab="${t.slug}" aria-current="page"`);
  html = html.replace(`<section id="${t.slug}" class="panel">`, `<section id="${t.slug}" class="panel active">`);
  html = html.replace(/<b id="crumbTool">[^<]*<\/b>/, `<b id="crumbTool">${esc(t.name)}</b>`);
  for (const check of [`class="tab active" data-tab="${t.slug}"`, `<section id="${t.slug}" class="panel active">`, `<link rel="canonical"`]) {
    if (!html.includes(check)) throw new Error(`${t.slug}: "${check}" not found in template`);
  }
  return html;
}

export async function build() {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const tpl = await fs.readFile(path.join(root, 'templates/tool-page.html'), 'utf8');
  if (!tpl.includes('  <!--SEO-->')) throw new Error('<!--SEO--> marker missing from template');
  await fs.mkdir(path.join(root, 'public/tools'), { recursive: true });
  for (const t of TOOLS) await fs.writeFile(path.join(root, `public/tools/${t.slug}.html`), renderTool(tpl, t));

  const today = new Date().toISOString().slice(0, 10);
  const urls = [`${SITE}/`, ...TOOLS.map((t) => `${SITE}/tools/${t.slug}`)];
  await fs.writeFile(path.join(root, 'public/sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map((u, i) => `  <url><loc>${u}</loc><lastmod>${today}</lastmod><priority>${i ? '0.8' : '1.0'}</priority></url>`)
      .join('\n')}\n</urlset>\n`);
  await fs.writeFile(path.join(root, 'public/robots.txt'),
    `User-agent: *\nAllow: /\nAllow: /api/og\nDisallow: /api/\nDisallow: /s/\n\nSitemap: ${SITE}/sitemap.xml\n`);
  const { notFoundPage } = await import('../lib/notfound.js');
  await fs.writeFile(path.join(root, 'public/404.html'), notFoundPage());
  return TOOLS.length;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  build().then((n) => console.log(`✓ ${n} tool pages + sitemap.xml + robots.txt + 404.html generated`)).catch((e) => { console.error(e); process.exit(1); });
}
