// Branded "not found" page, used by public/404.html (via scripts/build-pages.mjs) and by /s/:code.
export function notFoundPage({ title = 'Page not found', text = 'This page doesn’t exist or has moved.' } = {}) {
  const tools = [['dev', 'Dev Tools'], ['seo', 'SEO Checker'], ['invoice', 'Invoice'], ['og', 'OG Image'], ['image', 'Image Compressor'], ['pdf', 'PDF Tools'], ['convert', 'PDF Converter'], ['password', 'Password'], ['calc', 'Calculators'], ['short', 'Short Link']];
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title} — Toolbox</title><meta name="robots" content="noindex" /><link rel="icon" href="/favicon.svg" />
<style>
  *{box-sizing:border-box} body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(ellipse at top,#1b1640,#05060c 60%);color:#d8dbef;font:16px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
  main{max-width:560px;text-align:center} .code{font:800 clamp(72px,18vw,132px)/1 system-ui;letter-spacing:-.04em;background:linear-gradient(120deg,#7c5cff,#00e1ff);-webkit-background-clip:text;background-clip:text;color:transparent}
  h1{margin:8px 0 6px;color:#fff;font-size:26px} p{margin:0 0 24px;color:#9aa0c3}
  .home{display:inline-block;padding:12px 22px;border-radius:12px;background:#7c5cff;color:#fff;text-decoration:none;font-weight:600;box-shadow:0 8px 24px -6px rgba(124,92,255,.6)}
  .home:hover{background:#6a48ff} nav{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:28px}
  nav a{padding:6px 12px;border-radius:99px;border:1px solid rgba(255,255,255,.12);color:#c9cdea;text-decoration:none;font-size:13px} nav a:hover{border-color:#7c5cff;color:#fff}
</style></head><body><main>
  <div class="code">404</div><h1>${title}</h1><p>${text}</p>
  <a class="home" href="/">← Back to Toolbox</a>
  <nav aria-label="Tools">${tools.map(([s, n]) => `<a href="/tools/${s}">${n}</a>`).join('')}</nav>
</main></body></html>`;
}
