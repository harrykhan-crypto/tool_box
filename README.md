# ⚡ Toolbox — 6 useful tools, ek website

Node.js + Vercel par chalne wali website jismein 6 tools hain. Har tool ka apna page hai: `/tools/dev`, `/tools/seo`, `/tools/invoice`, `/tools/og`, `/tools/image`, `/tools/short`.

| # | Tool | API | Database chahiye? |
|---|------|-----|-------------------|
| 1 | 🧰 Dev Toolbox (JSON, Base64, URL, JWT, Hash, UUID, Timestamp) | `POST /api/hash` | Nahi |
| 2 | 🔍 SEO / Meta Checker | `GET /api/meta?url=` | Nahi |
| 3 | 🧾 Invoice PDF Generator | `POST /api/invoice` | Nahi |
| 4 | 🖼️ OG Image Generator | `GET /api/og?title=&subtitle=&site=&theme=` | Nahi |
| 5 | 🗜️ Image Compressor (JPG, PNG, WebP — browser mein, koi upload nahi) | — | Nahi |
| 6 | 🔗 Link Shortener + QR | `POST/GET /api/shorten`, `GET /api/qr?text=`, `/s/:code` | Haan (Upstash Redis, free) |

## Folder structure

```
api/          → har file ek serverless function (Vercel khud bana deta hai)
lib/          → shared code (helpers, database)
public/       → website (HTML, CSS, JS)
public/tools/ → har tool ka page (GENERATED — seedha edit mat karo)
templates/    → tool page ka template
scripts/      → build-pages.mjs: tool pages + sitemap.xml + robots.txt banata hai
vercel.json   → /s/:code ko /api/go par bhejta hai
dev-server.js → sirf local testing ke liye
```

## Local par chalao

```bash
npm install
npm run dev        # http://localhost:3000
```
Local par link shortener memory mein save karta hai (restart par links mit jate hain).
Chaho to `npx vercel dev` bhi use kar sakte ho.

## Vercel par live karo

**Tareeqa A — GitHub se (recommended)**
1. Is folder ko GitHub repo mein push karo.
2. vercel.com → **Add New → Project** → repo select karo → **Deploy**. Koi setting badalne ki zaroorat nahi.

**Tareeqa B — CLI se**
```bash
npm i -g vercel
vercel          # preview
vercel --prod   # live
```

### Link shortener ke liye database (2 minute)
1. Vercel dashboard → apna project → **Storage** → **Upstash for Redis** (Marketplace) → Create (free plan).
2. Project se connect karo — env vars (`KV_REST_API_URL`, `KV_REST_API_TOKEN`) khud add ho jayenge.
3. **Deployments → Redeploy**.

Upstash par khud account banao to `UPSTASH_REDIS_REST_URL` aur `UPSTASH_REDIS_REST_TOKEN` env vars daal do — dono naam chalte hain.
Database ke baghair baaqi 4 tools aur QR code poori tarah kaam karte hain.

## Tool pages aur SEO

Tool pages `templates/tool-page.html` se bante hain. Template, kisi tool ka title/description
(`scripts/build-pages.mjs` mein `TOOLS`) ya domain (`SITE`) badlo to yeh chalao aur result commit karo:

```bash
npm run build:pages
```

Custom domain lagao to `scripts/build-pages.mjs` mein `SITE` aur `public/index.html` ke canonical/OG URLs badlo.

## Note
- `@vercel/og` ko `0.8.x` par rakha hai — version `1.0.3` plain Node mein import par crash karta hai.
- OG image ko apni kisi bhi site mein aise lagao:
  `<meta property="og:image" content="https://YOUR-APP.vercel.app/api/og?title=Mera%20Post&theme=dark" />`
