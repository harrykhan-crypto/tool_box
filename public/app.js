// ===== Helpers =====
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const setMsg = (el, text, ok = true) => { el.textContent = text; el.className = 'msg ' + (text ? (ok ? 'ok' : 'bad') : ''); };
async function copy(text, btn) {
  try { await navigator.clipboard.writeText(text); } catch { return; }
  if (btn) { const t = btn.textContent; btn.textContent = 'Copied ✓'; setTimeout(() => (btn.textContent = t), 1200); }
}
async function api(url, opts = {}) {
  const res = await fetch(url, opts.body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, ...opts, body: JSON.stringify(opts.body) } : opts);
  const isJson = (res.headers.get('content-type') || '').includes('json');
  const data = isJson ? await res.json() : await res.blob();
  if (!res.ok) throw new Error((isJson && data.error) || `Error ${res.status}`);
  return data;
}
// UTF-8 safe Base64 (Urdu text bhi chalega)
const b64enc = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const b64dec = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/').replace(/\s/g, '') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0)));

// ===== Tabs: har tool ka apna URL (/tools/seo, /tools/invoice ...) =====
const TOOLS = { dev: 'Dev Tools', seo: 'SEO Checker', invoice: 'Invoice Generator', og: 'OG Image Generator', image: 'Image Compressor', pdf: 'PDF Tools', convert: 'PDF Converter', password: 'Password Generator', calc: 'Calculators', short: 'Link Shortener' };
const toolFromUrl = () => (location.pathname.match(/^\/tools\/([\w-]+)/) || [])[1] || location.hash.slice(1);
let firstShow = true;
function showTab(name) {
  if (!TOOLS[name]) name = 'dev';
  $$('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  $$('.panel').forEach((p) => p.classList.toggle('active', p.id === name));
  if (!firstShow) document.title = `${TOOLS[name]} — Toolbox`;
  firstShow = false;
  $$('.tab').forEach((b) => (b.dataset.tab === name ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  const crumb = $('#crumbTool'); if (crumb) crumb.textContent = TOOLS[name];
  if (name === 'og') updateOg();
  return name;
}
$$('.tab').forEach((b) => b.addEventListener('click', (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; // naye tab mein kholna ho to browser sambhale
  e.preventDefault();
  const name = b.dataset.tab;
  if (location.pathname !== '/tools/' + name) history.pushState({ tool: name, depth: (history.state?.depth || 1) + 1 }, '', '/tools/' + name);
  showTab(name);
}));
addEventListener('popstate', () => showTab(toolFromUrl()));
$$('#dev .sub').forEach((b) => b.addEventListener('click', () => {
  $$('#dev .sub').forEach((x) => x.classList.toggle('active', x === b));
  $$('.subpanel').forEach((p) => p.classList.toggle('active', p.id === 'sub-' + b.dataset.sub));
}));

// ===== 1. Dev Tools =====
const actions = {
  'json-pretty'() { try { $('#jsonIn').value = JSON.stringify(JSON.parse($('#jsonIn').value), null, 2); setMsg($('#jsonMsg'), '✓ Valid JSON'); } catch (e) { setMsg($('#jsonMsg'), '✗ ' + e.message, false); } },
  'json-min'() { try { $('#jsonIn').value = JSON.stringify(JSON.parse($('#jsonIn').value)); setMsg($('#jsonMsg'), '✓ Minified'); } catch (e) { setMsg($('#jsonMsg'), '✗ ' + e.message, false); } },
  'json-copy'(btn) { copy($('#jsonIn').value, btn); },
  'b64-enc'() { $('#b64Out').value = b64enc($('#b64In').value); },
  'b64-dec'() { try { $('#b64Out').value = b64dec($('#b64In').value.trim()); } catch { $('#b64Out').value = '✗ This is not valid Base64'; } },
  'url-enc'() { $('#urlOut').value = encodeURIComponent($('#urlIn').value); },
  'url-dec'() { try { $('#urlOut').value = decodeURIComponent($('#urlIn').value); } catch { $('#urlOut').value = '✗ Could not decode'; } },
  jwt() {
    const parts = $('#jwtIn').value.trim().split('.');
    try {
      if (parts.length < 2) throw new Error('A JWT has 3 parts (a.b.c)');
      const head = JSON.parse(b64dec(parts[0])), body = JSON.parse(b64dec(parts[1]));
      $('#jwtHead').textContent = JSON.stringify(head, null, 2);
      $('#jwtBody').textContent = JSON.stringify(body, null, 2);
      if (body.exp) {
        const exp = new Date(body.exp * 1000);
        setMsg($('#jwtMsg'), (exp < new Date() ? '✗ Expired on: ' : '✓ Expires on: ') + exp.toLocaleString(), exp >= new Date());
      } else setMsg($('#jwtMsg'), '✓ Decoded (no exp field)');
    } catch (e) { $('#jwtHead').textContent = $('#jwtBody').textContent = ''; setMsg($('#jwtMsg'), '✗ ' + e.message, false); }
  },
  async hash(btn) {
    btn.disabled = true;
    try {
      const r = await api('/api/hash', { body: { text: $('#hashIn').value } });
      $('#hashOut').innerHTML = Object.entries(r).map(([k, v]) => `<div class="kv-item"><b>${k.toUpperCase()}</b><span>${v}</span><button class="btn icon small" data-copy="${v}">Copy</button></div>`).join('');
    } catch (e) { $('#hashOut').innerHTML = `<p class="msg bad">${esc(e.message)}</p>`; }
    btn.disabled = false;
  },
  uuid() { const n = Math.min(Math.max(+$('#uuidCount').value || 1, 1), 100); $('#uuidOut').textContent = Array.from({ length: n }, () => crypto.randomUUID()).join('\n'); },
  'uuid-copy'(btn) { copy($('#uuidOut').textContent, btn); },
  'ts-now'() { $('#tsIn').value = Math.floor(Date.now() / 1000); actions.ts(); },
  ts() {
    const v = $('#tsIn').value.trim();
    let d;
    if (/^\d{9,13}$/.test(v)) d = new Date(v.length > 10 ? +v : +v * 1000);
    else d = new Date(v.replace(' ', 'T'));
    if (isNaN(d)) { $('#tsOut').innerHTML = '<p class="msg bad">✗ Couldn’t parse that. Enter a timestamp or a date.</p>'; return; }
    const rows = { 'Local': d.toLocaleString(), 'UTC': d.toUTCString(), 'ISO 8601': d.toISOString(), 'Unix (sec)': Math.floor(d / 1000), 'Unix (ms)': +d };
    $('#tsOut').innerHTML = Object.entries(rows).map(([k, v]) => `<div class="kv-item"><b>${k}</b><span>${esc(v)}</span><button class="btn icon small" data-copy="${esc(v)}">Copy</button></div>`).join('');
  },
  'og-copy'(btn) { copy(new URL($('#ogUrl').value, location.href).href, btn); },
};
document.addEventListener('click', (e) => {
  const act = e.target.closest('[data-act]');
  if (act) actions[act.dataset.act]?.(act);
  const c = e.target.closest('[data-copy]');
  if (c) copy(c.dataset.copy, c);
});
actions.uuid();

// ===== 2. SEO Checker =====
$('#seoForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = $('#seoOut'), btn = e.submitter;
  const raw = $('#seoUrl').value.trim();
  let hostOk = false;
  try { hostOk = /\.[a-z][a-z0-9-]{1,62}$/i.test(new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw).hostname); } catch {}
  if (!hostOk) { out.innerHTML = '<div class="card msg bad">✗ Please enter a website address, e.g. example.com or https://example.com/page</div>'; return; }
  btn.disabled = true; out.innerHTML = '<div class="card">⏳ Checking...</div>';
  try {
    const d = await api('/api/meta?url=' + encodeURIComponent($('#seoUrl').value));
    const color = d.score >= 80 ? 'var(--ok)' : d.score >= 50 ? 'var(--warn)' : 'var(--bad)';
    const yes = (v) => v ? '<span class="tag ok">✓</span>' : '<span class="tag bad">✗</span>';
    const host = (() => { try { return new URL(d.finalUrl).hostname; } catch { return d.finalUrl; } })();
    out.innerHTML = `
      <div class="card score">
        <div class="ring" style="border:6px solid ${color};color:${color}">${d.score}</div>
        <div>
          <div><b>${esc(d.finalUrl)}</b></div>
          <div class="hint">Status ${d.status} · ${d.timeMs} ms · ${d.https ? 'HTTPS ✓' : 'HTTP'} · ${d.images.total} images · ${d.links.internal} internal / ${d.links.external} external links</div>
        </div>
      </div>
      ${d.issues.length ? `<div class="card"><b>Things to fix (${d.issues.length})</b><ul class="issues">${d.issues.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>` : '<div class="card">🎉 No major issues found!</div>'}
      <div class="card"><b>How it looks on Google</b>
        <div class="preview" style="margin-top:10px"><div class="u">${esc(host)}</div><div class="t">${esc(d.title || '(no title)')}</div><div class="d">${esc(d.description || '(no description)')}</div></div>
      </div>
      <div class="card"><b>Social share preview</b>
        <div class="social" style="margin-top:10px">${d.og.image ? `<img src="${esc(d.og.image)}" alt="" onerror="this.remove()">` : ''}<div><div class="hint">${esc(host)}</div><b>${esc(d.og.title || d.title || '')}</b><div class="hint">${esc(d.og.description || d.description || '')}</div></div></div>
      </div>
      <div class="card kv">
        ${[
          ['Title', d.title ? `${d.title} (${d.title.length})` : null],
          ['Description', d.description ? `${d.description} (${d.description.length})` : null],
          ['H1', d.headings.h1.join(' | ') || null],
          ['Canonical', d.canonical], ['Robots', d.robots], ['Lang', d.lang], ['Viewport', d.viewport],
          ['og:title', d.og.title], ['og:image', d.og.image], ['twitter:card', d.twitter.card],
        ].map(([k, v]) => `<div class="kv-item"><b>${k}</b><span>${esc(v ?? '—')}</span>${yes(v)}</div>`).join('')}
      </div>`;
  } catch (err) { out.innerHTML = `<div class="card msg bad">✗ ${esc(err.message)}</div>`; }
  btn.disabled = false;
});

// ===== 3. Invoice =====
const invForm = $('#invForm');
function addItem(desc = '', qty = 1, rate = '') {
  const row = document.createElement('div');
  row.className = 'item';
  row.innerHTML = `<input placeholder="Work / product" value="${esc(desc)}" data-f="desc"><input type="number" min="0" step="any" value="${qty}" data-f="qty" placeholder="Qty"><input type="number" min="0" step="any" value="${rate}" data-f="rate" placeholder="Rate"><button type="button" class="btn icon" title="Remove">✕</button>`;
  row.querySelector('button').onclick = () => { row.remove(); invTotal(); };
  $('#items').append(row);
}
function invData() {
  const f = Object.fromEntries(new FormData(invForm));
  f.items = $$('.item').map((r) => Object.fromEntries($$('input', r).map((i) => [i.dataset.f, i.value])));
  return f;
}
function invTotal() {
  const f = invData();
  const sub = f.items.reduce((s, i) => s + (+i.qty || 0) * (+i.rate || 0), 0);
  const after = sub - (+f.discount || 0);
  const total = after + (after * (+f.taxPercent || 0)) / 100;
  $('#invTotal').textContent = `${f.currency} ${total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
$('#addItem').onclick = () => addItem();
invForm.addEventListener('input', invTotal);
invForm.date.value = new Date().toISOString().slice(0, 10);
invForm.dueDate.value = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
addItem('Website design', 1, 25000);
addItem('Hosting setup (1 year)', 1, 5000);
invTotal();
invForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.submitter; btn.disabled = true; setMsg($('#invMsg'), '');
  try {
    const blob = await api('/api/invoice', { body: invData() });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `invoice-${invForm.invoiceNo.value || '001'}.pdf`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    setMsg($('#invMsg'), '✓ PDF downloaded');
  } catch (err) { setMsg($('#invMsg'), '✗ ' + err.message, false); }
  btn.disabled = false;
});

// ===== 4. OG Image =====
let ogTimer;
function updateOg() {
  const p = new URLSearchParams({ title: $('#ogTitle').value, subtitle: $('#ogSub').value, site: $('#ogSite').value, theme: $('#ogTheme').value });
  const url = '/api/og?' + p;
  $('#ogUrl').value = location.origin + url;
  $('#ogImg').src = url;
  $('#ogDl').href = url;
}
['#ogTitle', '#ogSub', '#ogSite', '#ogTheme'].forEach((s) => $(s).addEventListener('input', () => { clearTimeout(ogTimer); ogTimer = setTimeout(updateOg, 400); }));

// ===== 6. Image Compressor (sirf browser mein — koi upload nahi) =====
const img = { files: [], results: [] };
const fmtBytes = (n) => (n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB');
const EXT = { 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/png': 'png' };
function imgAdd(list) {
  const ok = [...list].filter((f) => /^image\/(jpeg|png|webp|gif|bmp)$/.test(f.type));
  const skipped = list.length - ok.length;
  img.files.push(...ok);
  $('#imgRun').disabled = !img.files.length;
  $('#imgClear').hidden = !img.files.length;
  setMsg($('#imgMsg'), `${img.files.length} image${img.files.length === 1 ? '' : 's'} ready${skipped ? ` · ${skipped} file${skipped === 1 ? '' : 's'} skipped (only JPG, PNG, WebP, GIF, BMP)` : ''}`, !skipped);
  imgRender();
}
function imgRender() {
  $('#imgList').innerHTML = img.files.map((f, i) => {
    const r = img.results[i];
    const saved = r && !r.error ? Math.round((1 - r.blob.size / f.size) * 100) : 0;
    return `<div class="img-item">
      <img src="${r?.url || f.preview || (f.preview = URL.createObjectURL(f))}" alt="" />
      <div class="img-meta">
        <b title="${esc(f.name)}">${esc(f.name)}</b>
        <span class="hint">${fmtBytes(f.size)}${r && !r.error ? ` → <b class="${saved > 0 ? 'ok' : ''}">${fmtBytes(r.blob.size)}</b> · ${r.w}×${r.h}` : ''}</span>
        ${r?.error ? `<span class="msg bad">✗ ${esc(r.error)}</span>` : ''}
        ${r && !r.error ? (r.kept ? '<span class="hint">Original was already smaller, kept it</span>' : `<span class="saved">−${saved}%</span>`) : ''}
      </div>
      ${r && !r.error ? `<a class="btn small" href="${r.url}" download="${esc(r.name)}">Download</a>` : ''}
    </div>`;
  }).join('');
}
async function imgCompress(file, type, quality, maxW) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = maxW && bmp.width > maxW ? maxW / bmp.width : 1;
  const w = Math.max(1, Math.round(bmp.width * scale)), h = Math.max(1, Math.round(bmp.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (type === 'image/jpeg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); } // JPEG mein transparency nahi hoti
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  const blob = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not encode'))), type, quality));
  return { blob, w, h, resized: scale < 1 };
}
$('#imgInput').addEventListener('change', (e) => { imgAdd(e.target.files); e.target.value = ''; });
const drop = $('#imgDrop');
['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => imgAdd(e.dataTransfer.files));
document.addEventListener('paste', (e) => {
  if (!$('#image')?.classList.contains('active')) return;
  const files = [...(e.clipboardData?.files || [])];
  if (files.length) imgAdd(files);
});
$('#imgQuality').addEventListener('input', (e) => ($('#imgQOut').textContent = e.target.value + '%'));
$('#imgRun').addEventListener('click', async (e) => {
  const btn = e.currentTarget; btn.disabled = true;
  img.results.forEach((r) => r?.url && URL.revokeObjectURL(r.url));
  img.results = [];
  const fmt = $('#imgFormat').value, q = +$('#imgQuality').value / 100, maxW = +$('#imgMaxW').value || 0;
  let before = 0, after = 0;
  for (const [i, f] of img.files.entries()) {
    setMsg($('#imgMsg'), `⏳ ${i + 1}/${img.files.length} compressing...`);
    const type = fmt === 'auto' ? (EXT[f.type] ? f.type : 'image/png') : fmt;
    try {
      const out = await imgCompress(f, type, q, maxW);
      // Agar size bada ho gaya aur format/size same hai to original hi rakho
      const kept = out.blob.size >= f.size && type === f.type && !out.resized;
      const blob = kept ? f : out.blob;
      const name = f.name.replace(/\.[^.]+$/, '') + (kept ? '' : '-min') + '.' + (kept ? f.name.split('.').pop() : EXT[type]);
      img.results[i] = { blob, w: out.w, h: out.h, kept, name, url: URL.createObjectURL(blob) };
      before += f.size; after += blob.size;
    } catch (err) {
      img.results[i] = { error: err.message || 'Could not open this image' };
    }
    imgRender();
  }
  const pct = before ? Math.round((1 - after / before) * 100) : 0;
  setMsg($('#imgMsg'), before ? `✓ ${fmtBytes(before)} → ${fmtBytes(after)} (${pct}% saved)` : '✗ No image could be compressed', !!before);
  $('#imgAll').hidden = !img.results.some((r) => r && !r.error);
  btn.disabled = false;
});
// Several files → one ZIP (browsers block a burst of separate downloads).
$('#imgAll').addEventListener('click', async (e) => {
  const ok = img.results.filter((r) => r && !r.error);
  const save = (href, name) => { const a = document.createElement('a'); a.href = href; a.download = name; document.body.append(a); a.click(); a.remove(); };
  if (ok.length === 1) return save(ok[0].url, ok[0].name);
  const btn = e.currentTarget, label = btn.textContent; btn.disabled = true; btn.textContent = 'Zipping…';
  try {
    const { zipSync } = await import('/vendor/fflate/fflate.js');
    const entries = {}, used = new Set();
    for (const r of ok) {
      let n = r.name, k = 2; while (used.has(n)) n = r.name.replace(/(\.[^.]+)$/, `-${k++}$1`); used.add(n);
      entries[n] = [new Uint8Array(await r.blob.arrayBuffer()), { level: 0 }];
    }
    const url = URL.createObjectURL(new Blob([zipSync(entries)], { type: 'application/zip' }));
    save(url, 'compressed-images.zip'); setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (err) { setMsg($('#imgMsg'), '✗ Could not create the ZIP: ' + err.message, false); }
  btn.disabled = false; btn.textContent = label;
});
$('#imgClear').addEventListener('click', () => {
  img.files.forEach((f) => f.preview && URL.revokeObjectURL(f.preview));
  img.results.forEach((r) => r?.url && URL.revokeObjectURL(r.url));
  img.files = []; img.results = [];
  $('#imgRun').disabled = true; $('#imgAll').hidden = $('#imgClear').hidden = true;
  setMsg($('#imgMsg'), ''); imgRender();
});

// ===== 5. Short Link =====
$('#shortForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.submitter; btn.disabled = true; setMsg($('#shortMsg'), '');
  try {
    const r = await api('/api/shorten', { body: { url: $('#longUrl').value, alias: $('#alias').value } });
    $('#shortOut').innerHTML = `<div class="card result">
      <img src="${esc(r.qr)}" alt="QR code">
      <div>
        <div class="hint">Your short link</div>
        <div class="big"><a href="${esc(r.shortUrl)}" target="_blank" rel="noopener">${esc(r.shortUrl)}</a></div>
        <div class="hint" style="margin:6px 0 12px">→ ${esc(r.url)}</div>
        <div class="row"><button class="btn" data-copy="${esc(r.shortUrl)}">Copy link</button><a class="btn ghost" href="${esc(r.qr)}&size=800" download="qr-${esc(r.code)}.png">QR download</a></div>
        ${r.storage === 'memory' ? '<p class="hint">⚠️ Local mode: links are kept in memory and will be lost when the server restarts.</p>' : ''}
      </div></div>`;
    $('#alias').value = '';
  } catch (err) { setMsg($('#shortMsg'), '✗ ' + err.message, false); }
  btn.disabled = false;
});
$('#statsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const code = $('#statsCode').value.trim().replace(/[?#].*$/, '').replace(/\/+$/, '').split('/').pop();
  if (!code) { $('#statsOut').innerHTML = '<div class="card msg bad">✗ Paste a short link or its code.</div>'; return; }
  try {
    const r = await api('/api/shorten?code=' + encodeURIComponent(code));
    $('#statsOut').innerHTML = `<div class="card kv">
      <div class="kv-item"><b>Clicks</b><span style="font-size:22px">${r.clicks}</span><span></span></div>
      <div class="kv-item"><b>Short</b><span>${esc(r.shortUrl)}</span><span></span></div>
      <div class="kv-item"><b>Original URL</b><span>${esc(r.url)}</span><span></span></div>
      <div class="kv-item"><b>Created</b><span>${esc(new Date(r.createdAt).toLocaleString())}</span><span></span></div></div>`;
  } catch (err) { $('#statsOut').innerHTML = `<div class="card msg bad">✗ ${esc(err.message)}</div>`; }
});

{
  const name = showTab(toolFromUrl());
  if (location.pathname !== '/tools/' + name) history.replaceState({ tool: name, depth: history.state?.depth || 1 }, '', '/tools/' + name);
}

// ===== Password Generator (everything stays in the browser) =====
(() => {
  const panel = $('#password'); if (!panel) return;
  const LOWER = 'abcdefghijklmnopqrstuvwxyz', UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', DIGITS = '0123456789';
  const AMBIG = new Set('0Oo1lI|`\'"');
  const RAND_SEP = '0123456789!@#$%&*?', EXTRA_SYM = '!@#$%&*?';
  const CONS = 'bcdfghjklmnprstvwz', VOW = 'aeiou';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(+v) || lo));

  // Unbiased random integer in [0, n) — rejection sampling, no modulo bias
  const buf = new Uint32Array(1);
  function rnd(n) {
    if (n <= 1) return 0;
    const lim = Math.floor(0x100000000 / n) * n;
    do crypto.getRandomValues(buf); while (buf[0] >= lim);
    return buf[0] % n;
  }
  const pick = (arr) => arr[rnd(arr.length)];
  const falling = (n, m) => { if (n < m) return -Infinity; let t = 0; for (let i = 0; i < m; i++) t += Math.log2(n - i); return t; };

  const st = { mode: 'password', hidden: false, value: '', words: null, history: [], bulk: [] };

  // ---------- Password ----------
  function pwConfig() {
    const ex = new Set($('#pwExclude').value), amb = $('#pwAmbig').checked;
    const clean = (str, onlySym) => [...new Set(str)].filter((c) => c.trim() && !ex.has(c) && !(amb && AMBIG.has(c)) && !(onlySym && /[a-z0-9]/i.test(c))).join('');
    const sets = [];
    if ($('#pwLower').checked) sets.push({ letter: true, c: clean(LOWER) });
    if ($('#pwUpper').checked) sets.push({ letter: true, c: clean(UPPER) });
    if ($('#pwDigits').checked) sets.push({ c: clean(DIGITS) });
    if ($('#pwSymbols').checked) sets.push({ c: clean($('#pwSymSet').value, true) });
    const live = sets.filter((x) => x.c.length);
    return {
      sets: live, pool: live.map((x) => x.c).join(''), letters: live.filter((x) => x.letter).map((x) => x.c).join(''),
      len: clamp($('#pwLen').value, 4, 128), each: $('#pwEach').checked, noRep: $('#pwNoRepeat').checked, start: $('#pwStartLetter').checked,
    };
  }
  // Exact entropy: count every string the generator can output (inclusion–exclusion over "type missing")
  function pwLogCount(cfg, excluded) {
    const s = excluded.reduce((t, x) => t + x.c.length, 0), P = cfg.pool.length - s, L = cfg.len;
    if (!cfg.start) return cfg.noRep ? falling(P, L) : L * Math.log2(P);
    const f = cfg.letters.length - excluded.filter((x) => x.letter).reduce((t, x) => t + x.c.length, 0);
    if (f <= 0 || P <= 0) return -Infinity;
    return Math.log2(f) + (cfg.noRep ? falling(P - 1, L - 1) : (L - 1) * Math.log2(P));
  }
  function pwBits(cfg) {
    const base = pwLogCount(cfg, []);
    if (!cfg.each) return { bits: base, accept: 1 };
    let frac = 0; const n = cfg.sets.length;
    for (let m = 0; m < 1 << n; m++) {
      const ex = cfg.sets.filter((_, i) => m & (1 << i));
      const lc = pwLogCount(cfg, ex);
      if (lc > -Infinity) frac += (ex.length % 2 ? -1 : 1) * 2 ** (lc - base);
    }
    return { bits: base + Math.log2(Math.max(frac, 1e-300)), accept: frac };
  }
  function genPassword(cfg, acc) {
    if (!cfg.pool) return { error: 'Pick at least one character type.' };
    if (cfg.start && !cfg.letters) return { error: '“Start with a letter” needs lowercase or uppercase turned on.' };
    if (cfg.noRep && cfg.len > cfg.pool.length) return { error: `Only ${cfg.pool.length} unique characters available — lower the length or allow repeats.` };
    if (cfg.each && cfg.len < cfg.sets.length) return { error: 'Length is shorter than the number of character types.' };
    if (acc < 1e-6) return { error: 'These options leave almost no valid passwords — relax a setting.' };
    for (let tries = 0; tries < 20000; tries++) {
      const avail = [...cfg.pool], out = [];
      for (let i = 0; i < cfg.len; i++) {
        const from = i === 0 && cfg.start ? [...cfg.letters].filter((c) => avail.includes(c)) : avail;
        const c = pick(from); out.push(c);
        if (cfg.noRep) avail.splice(avail.indexOf(c), 1);
      }
      const v = out.join('');
      if (!cfg.each || cfg.sets.every((x) => [...v].some((c) => x.c.includes(c)))) return { value: v };
    }
    return { error: 'Could not satisfy these options — try relaxing them.' };
  }

  // ---------- Passphrase ----------
  async function loadWords() {
    if (st.words) return st.words;
    const txt = await (await fetch('/words.txt')).text();
    st.words = txt.split('\n').map((w) => w.trim()).filter(Boolean);
    return st.words;
  }
  function genPassphrase() {
    const W = st.words, n = clamp($('#ppWords').value, 3, 12), sepOpt = $('#ppSep').value, kase = $('#ppCase').value;
    let bits = n * Math.log2(W.length);
    const words = Array.from({ length: n }, () => {
      const w = pick(W);
      if (kase === 'title') return w[0].toUpperCase() + w.slice(1);
      if (kase === 'upper') return w.toUpperCase();
      if (kase === 'random') return rnd(2) ? w.toUpperCase() : w;
      return w;
    });
    if (kase === 'random') bits += n;
    if ($('#ppNum').checked) { const i = rnd(n); words[i] += pick(DIGITS); bits += Math.log2(10 * n); }
    if ($('#ppSym').checked) { const i = rnd(n); words[i] += pick(EXTRA_SYM); bits += Math.log2(EXTRA_SYM.length * n); }
    let v = words[0];
    for (let i = 1; i < n; i++) v += (sepOpt === 'random' ? pick(RAND_SEP) : sepOpt) + words[i];
    if (sepOpt === 'random') bits += (n - 1) * Math.log2(RAND_SEP.length);
    return { value: v, bits, note: `${n} words from a ${W.length.toLocaleString()}-word list ≈ ${Math.log2(W.length).toFixed(0)} bits each.` };
  }

  // ---------- Pronounceable ----------
  function genPronounceable() {
    const L = clamp($('#prLen').value, 6, 40), dig = $('#prDigits').checked, sym = $('#prSym').checked;
    const letters = L - (dig ? 2 : 0) - (sym ? 1 : 0);
    let v = '', bits = 0;
    for (let i = 0; i < letters; i++) { const set = i % 2 ? VOW : CONS; v += pick(set); bits += Math.log2(set.length); }
    if ($('#prCap').checked) v = v[0].toUpperCase() + v.slice(1);
    if (dig) { v += pick(DIGITS) + pick(DIGITS); bits += Math.log2(100); }
    if (sym) { v += pick(EXTRA_SYM); bits += Math.log2(EXTRA_SYM.length); }
    return { value: v, bits, note: 'Consonant–vowel syllables: easy to say, but fewer bits per character than a random password.' };
  }

  // ---------- PIN ----------
  const obviousPin = (p) => /^(\d)\1+$/.test(p) || [...p].every((c, i) => !i || +c === +p[i - 1] + 1) || [...p].every((c, i) => !i || +c === +p[i - 1] - 1);
  function genPin() {
    const n = clamp($('#pinLen').value, 4, 12), avoid = $('#pinObvious').checked;
    let v;
    do v = Array.from({ length: n }, () => pick(DIGITS)).join(''); while (avoid && obviousPin(v));
    const rejected = avoid ? 10 + 2 * Math.max(0, 11 - n) : 0;
    return { value: v, bits: Math.log2(10 ** n - rejected), note: 'PINs are only safe where attempts are limited (phones, cards, lock screens).' };
  }

  // ---------- Strength checker ----------
  const COMMON = new Set('password passw0rd p@ssw0rd 123456 1234567 12345678 123456789 1234567890 qwerty qwertyuiop asdfgh letmein welcome admin administrator iloveyou monkey dragon football baseball cricket sunshine princess master shadow superman batman trustno1 abc123 starwars whatever freedom login hello secret google facebook instagram pakistan karachi lahore islamabad india london michael jordan charlie robert thomas hunter ranger buster soccer hockey killer pepper ginger summer winter flower lovely loveme mustang access computer internet changeme default guest root toor test qazwsx zxcvbnm 111111 000000 654321 666666 121212 696969 987654321 harley'.split(' '));
  const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1234567890'];
  const LEET = { 4: 'a', '@': 'a', 3: 'e', 1: 'i', '!': 'i', 0: 'o', 5: 's', $: 's', 7: 't' };
  function estimate(pw) {
    const ch = [...pw], L = ch.length, tips = [];
    let pool = 0;
    const has = (re) => ch.some((c) => re.test(c));
    if (has(/[a-z]/)) pool += 26; if (has(/[A-Z]/)) pool += 26; if (has(/[0-9]/)) pool += 10;
    if (has(/[^\w\s]|_|\s/)) pool += 33; if (ch.some((c) => c.codePointAt(0) > 126)) pool += 100;
    const per = Math.log2(Math.max(pool, 2)), cost = ch.map(() => per);
    const cheap = (from, to, total) => { const was = cost.slice(from, to).reduce((a, b) => a + b, 0); for (let i = from; i < to; i++) cost[i] = 0; cost[from] = Math.min(was, total); };
    const low = pw.toLowerCase(), norm = [...low].map((c) => LEET[c] || c).join('');
    // common password (ignoring case, leetspeak and a short number/symbol tail)
    const lowCore = low.replace(/[\d!@#$%^&*?._-]{0,4}$/, ''), normCore = [...lowCore].map((c) => LEET[c] || c).join('');
    if ([low, norm, lowCore, normCore].some((x) => COMMON.has(x))) {
      cheap(0, lowCore.length || L, 8); tips.push('This is (or is built on) one of the most common passwords — attackers try it first.');
    }
    // dictionary words (4+ letters)
    const dict = st.words ? new Set(st.words) : null;
    if (dict) {
      let found = 0;
      for (let i = 0; i < L; i++) for (let j = Math.min(L, i + 8); j >= i + 4; j--) {
        if (dict.has(norm.slice(i, j))) { cheap(i, j, 11); found++; i = j - 1; break; }
      }
      if (found) tips.push(`Contains ${found} dictionary word${found > 1 ? 's' : ''} — words are guessed as a whole, not letter by letter.`);
    }
    // repeats, sequences, keyboard rows, years
    let rep = 0, seq = 0, kb = 0;
    for (let i = 0; i < L;) {
      let j = i + 1; while (j < L && ch[j] === ch[i]) j++;
      if (j - i >= 3) { cheap(i, j, per + Math.log2(j - i)); rep++; } i = j;
    }
    for (const dir of [1, -1]) for (let i = 0; i < L;) {
      let j = i + 1; while (j < L && low.charCodeAt(j) - low.charCodeAt(j - 1) === dir && /[a-z0-9]/.test(low[j])) j++;
      if (j - i >= 3) { cheap(i, j, per + 1); seq++; } i = j;
    }
    for (const row of ROWS) for (const r of [row, [...row].reverse().join('')]) for (let len = 6; len >= 4; len--) for (let k = 0; k + len <= r.length; k++) {
      const idx = low.indexOf(r.slice(k, k + len)); if (idx >= 0 && cost[idx + 1]) { cheap(idx, idx + len, 6); kb++; }
    }
    // word-like letter runs not in our list (English text carries ~2.5 bits per letter)
    let wordy = 0;
    for (const m of norm.matchAll(/[a-z]{5,}/g)) {
      const w = m[0], i = m.index, vow = (w.match(/[aeiouy]/g) || []).length / w.length;
      if (vow >= 0.25 && vow <= 0.6 && !/[^aeiouy]{4}/.test(w) && cost.slice(i, i + w.length).every((c) => c === per)) { cheap(i, i + w.length, 4 + 2.5 * w.length); wordy++; }
    }
    if (wordy) tips.push('Looks like real words or names — attackers try those long before random letters.');
    const yr = low.match(/(19|20)\d\d/); if (yr) { cheap(yr.index, yr.index + 4, 7); tips.push('Contains a year — birthdays and years are among the first guesses.'); }
    if (rep) tips.push('Repeated characters (like “aaa” or “111”) add almost nothing.');
    if (seq) tips.push('Sequences like “abc” or “123” are easy to guess.');
    if (kb) tips.push('Keyboard patterns like “qwerty” or “asdf” are in every cracking list.');
    if (L < 12) tips.push(`Only ${L} characters — aim for 14+ (or 5+ random words).`);
    if (pool && pool <= 36 && L < 20) tips.push('Mix in more character types, or just make it much longer.');
    const bits = Math.max(0, cost.reduce((a, b) => a + b, 0));
    if (!tips.length) tips.push('No common patterns found. Use it for one account only, and keep it in a password manager.');
    return { value: pw, bits, tips, estimate: true, note: 'Estimate based on length, character mix and known patterns — real attackers may know more about you.' };
  }

  // ---------- Strength / crack time ----------
  const LEVELS = [[28, 'Very weak', 1, 'var(--bad)'], [36, 'Weak', 2, '#ff8a3d'], [60, 'Fair', 3, '#f5b800'], [80, 'Strong', 4, '#2bc4a0'], [Infinity, 'Very strong', 5, 'var(--ok)']];
  function human(sec) {
    if (!isFinite(sec) || sec > 3.15e7 * 1e15) return 'longer than the universe';
    if (sec < 1) return 'instantly';
    const units = [[60, 'second'], [60, 'minute'], [24, 'hour'], [365.25, 'day'], [1e3, 'year']];
    let v = sec;
    for (const [k, name] of units) { if (v < k) { const r = Math.round(v); return `${r} ${name}${r === 1 ? '' : 's'}`; } v /= k; }
    v *= 1e3; // years
    for (const [k, name] of [[1e15, 'quadrillion'], [1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']]) if (v >= k) return `${Math.round(v / k)} ${name} years`;
    return `${Math.round(v)} years`;
  }
  function showStrength(bits, estimateMode) {
    const lv = LEVELS.find((l) => bits < l[0]);
    const meter = $('#pwMeter');
    meter.style.setProperty('--pw-c', lv[3]);
    $$('i', meter).forEach((seg, i) => seg.classList.toggle('on', i < lv[2]));
    $('#pwLabel').textContent = lv[1]; $('#pwLabel').style.color = lv[3];
    $('#pwBits').textContent = `${estimateMode ? '≈ ' : ''}${bits.toFixed(1)} bits of entropy`;
    const guesses = 2 ** Math.max(0, bits - 1);
    $('#pwCrackOff').textContent = human(guesses / 1e11);
    $('#pwCrackOn').textContent = human(guesses / 10);
    $('#pwSpace').innerHTML = bits < 30 ? Math.round(2 ** bits).toLocaleString() : `2<sup>${Math.floor(bits)}</sup> ≈ 10<sup>${Math.floor(bits * Math.LOG10E * Math.LN2)}</sup>`;
  }
  function clearStrength(msg) {
    $$('#pwMeter i').forEach((s) => s.classList.remove('on'));
    $('#pwLabel').textContent = msg || '—'; $('#pwLabel').style.color = '';
    $('#pwBits').textContent = ''; ['#pwCrackOff', '#pwCrackOn', '#pwSpace'].forEach((s) => ($(s).textContent = '—'));
  }

  // ---------- Rendering (colour-coded, scramble reveal) ----------
  const GLYPHS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz0123456789!@#$%&*?';
  const charHtml = (c) => (/[0-9]/.test(c) ? `<span class="d">${c}</span>` : /[A-Za-z]/.test(c) ? esc(c) : `<span class="s">${esc(c)}</span>`);
  let anim = 0;
  function render(v, animate) {
    const el = $('#pwDisplay'); cancelAnimationFrame(anim);
    const ch = [...v];
    const hide = st.mode === 'check' ? $('#pwCheckIn').type === 'password' : st.hidden;
    const final = () => { el.innerHTML = hide ? '•'.repeat(Math.min(ch.length, 64)) : ch.map(charHtml).join(''); };
    if (!animate || reduce || hide || ch.length > 80) return final();
    const t0 = performance.now(), dur = 380, at = ch.map(() => Math.random() * dur);
    const tick = (now) => {
      const t = now - t0;
      if (t >= dur) return final();
      el.innerHTML = ch.map((c, i) => (t >= at[i] ? charHtml(c) : `<span class="g">${esc(GLYPHS[Math.floor(Math.random() * GLYPHS.length)])}</span>`)).join('');
      anim = requestAnimationFrame(tick);
    };
    anim = requestAnimationFrame(tick);
  }

  // ---------- Generate ----------
  let histTimer;
  async function generate(animate = true) {
    const out = $('#pwDisplay');
    let r;
    if (st.mode === 'password') {
      const cfg = pwConfig(), { bits, accept } = pwBits(cfg);
      r = genPassword(cfg, accept);
      if (!r.error) { r.bits = bits; r.note = `${cfg.pool.length}-character pool${cfg.each ? ' · every selected type guaranteed' : ''}${cfg.noRep ? ' · no repeats' : ''}.`; }
      $('#pwOptSummary').textContent = `${cfg.len} chars · pool ${cfg.pool.length}`;
    } else if (st.mode === 'passphrase') {
      if (!st.words) { out.innerHTML = '<span class="hint">Loading word list…</span>'; try { await loadWords(); } catch { r = { error: 'Could not load the word list. Check your connection.' }; } }
      r = r || genPassphrase();
      $('#pwOptSummary').textContent = `${clamp($('#ppWords').value, 3, 12)} words`;
    } else if (st.mode === 'pronounceable') { r = genPronounceable(); $('#pwOptSummary').textContent = `${clamp($('#prLen').value, 6, 40)} chars`; }
    else if (st.mode === 'pin') { r = genPin(); $('#pwOptSummary').textContent = `${clamp($('#pinLen').value, 4, 12)} digits`; }
    else return check();
    if (r.error) {
      st.value = ''; out.innerHTML = `<span class="pw-err">${esc(r.error)}</span>`; $('#pwOutLen').textContent = ''; $('#pwNote').textContent = ''; clearStrength('—');
      return;
    }
    st.value = r.value;
    render(r.value, animate);
    $('#pwOutLen').textContent = `${[...r.value].length} characters`;
    $('#pwNote').textContent = r.note || '';
    showStrength(r.bits);
    clearTimeout(histTimer);
    histTimer = setTimeout(() => addHistory(r.value), 1200);
  }
  async function check() {
    const v = $('#pwCheckIn').value;
    if (!st.words) loadWords().then(() => st.mode === 'check' && check()).catch(() => {});
    st.value = v;
    $('#pwOptSummary').textContent = v ? `${[...v].length} chars` : '';
    $('#pwOutLen').textContent = v ? `${[...v].length} characters` : '';
    if (!v) { $('#pwDisplay').innerHTML = '<span class="hint">Type a password on the left to see how strong it is.</span>'; $('#pwTips').innerHTML = ''; $('#pwNote').textContent = ''; return clearStrength(); }
    const r = estimate(v);
    render(v, false);
    showStrength(r.bits, true);
    $('#pwNote').textContent = r.note;
    $('#pwTips').innerHTML = r.tips.map((t) => `<li>${esc(t)}</li>`).join('');
  }

  // ---------- History & bulk ----------
  function renderHistory() {
    const ol = $('#pwHist');
    ol.innerHTML = st.history.length
      ? st.history.map((v, i) => `<li><button type="button" data-hist="${i}" title="Copy">${st.hidden ? '•'.repeat(Math.min([...v].length, 32)) : esc(v)}</button></li>`).join('')
      : '<li class="hint">Nothing yet.</li>';
  }
  function addHistory(v) {
    if (!v || st.history[0] === v) return;
    st.history = [v, ...st.history.filter((x) => x !== v)].slice(0, 15);
    renderHistory();
  }
  $('#pwHist').addEventListener('click', (e) => { const b = e.target.closest('[data-hist]'); if (b) doCopy(st.history[+b.dataset.hist], b); });
  $('#pwHistClear').addEventListener('click', () => { st.history = []; renderHistory(); });

  async function bulk() {
    const n = clamp($('#pwBulkN').value, 2, 200); $('#pwBulkN').value = n;
    if (st.mode === 'passphrase' && !st.words) await loadWords();
    const list = [];
    for (let i = 0; i < n; i++) {
      let r;
      if (st.mode === 'password') { const cfg = pwConfig(); r = genPassword(cfg, pwBits(cfg).accept); }
      else r = { passphrase: genPassphrase, pronounceable: genPronounceable, pin: genPin }[st.mode]();
      if (r.error) { setMsgBulk(r.error); return; }
      list.push(r.value);
    }
    st.bulk = list;
    $('#pwBulkList').innerHTML = list.map((v, i) => `<li><button type="button" data-bulk="${i}" title="Copy">${esc(v)}</button></li>`).join('');
    $('#pwBulkCopy').hidden = $('#pwBulkDl').hidden = false;
  }
  const setMsgBulk = (t) => ($('#pwBulkList').innerHTML = `<li class="pw-err">${esc(t)}</li>`);
  $('#pwBulkGo').addEventListener('click', bulk);
  $('#pwBulkList').addEventListener('click', (e) => { const b = e.target.closest('[data-bulk]'); if (b) doCopy(st.bulk[+b.dataset.bulk], b); });
  $('#pwBulkCopy').addEventListener('click', (e) => doCopy(st.bulk.join('\n'), e.currentTarget));
  $('#pwBulkDl').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([st.bulk.join('\n') + '\n'], { type: 'text/plain' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `${st.mode}s.txt` });
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  // ---------- Copy (optional clipboard auto-clear) ----------
  let clipTimer;
  async function doCopy(text, btn) {
    if (!text) return;
    await copy(text, btn);
    addHistory(text);
    clearTimeout(clipTimer);
    if ($('#pwClipClear').checked) clipTimer = setTimeout(() => navigator.clipboard.writeText('').catch(() => {}), 30000);
  }
  $('#pwCopy').addEventListener('click', (e) => doCopy(st.value, e.currentTarget));
  $('#pwRegen').addEventListener('click', () => { addHistory(st.value); generate(); });
  $('#pwHide').addEventListener('click', (e) => {
    st.hidden = !st.hidden; e.currentTarget.classList.toggle('on', st.hidden);
    render(st.value, false); renderHistory();
  });
  $('#pwDisplay').addEventListener('click', () => { if (st.mode !== 'check' && st.value) doCopy(st.value, $('#pwCopy')); });

  // ---------- Modes, sliders, options ----------
  function setMode(m) {
    st.mode = m;
    $$('[data-pw-mode]').forEach((b) => { b.classList.toggle('active', b.dataset.pwMode === m); b.setAttribute('aria-selected', b.dataset.pwMode === m); });
    $$('.pw-mode-opts').forEach((d) => (d.hidden = d.dataset.for !== m));
    $$('[data-gen-only]', panel).forEach((el) => (el.hidden = m === 'check'));
    $('#pwPresets').hidden = m === 'check';
    $('#pwOutTitle').textContent = m === 'check' ? 'Strength' : 'Generated';
    $('#pwTips').innerHTML = '';
    generate();
    if (m === 'check') $('#pwCheckIn').focus();
  }
  $$('[data-pw-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.pwMode)));

  for (const [r, n] of [['pwLen', 'pwLenNum'], ['ppWords', 'ppWordsNum'], ['prLen', 'prLenNum'], ['pinLen', 'pinLenNum']]) {
    const range = $('#' + r), num = $('#' + n);
    range.addEventListener('input', () => { num.value = range.value; generate(false); });
    num.addEventListener('change', () => { num.value = range.value = clamp(num.value, +range.min, +range.max); generate(); });
  }
  $$('.pw-opts input:not([type="range"]):not([type="number"]):not(#pwCheckIn):not(#pwClipClear), .pw-opts select').forEach((el) =>
    el.addEventListener(el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'input', () => generate()));
  $('#pwCheckIn').addEventListener('input', check);
  $('#pwCheckEye').addEventListener('click', (e) => {
    const inp = $('#pwCheckIn'), show = inp.type === 'password';
    inp.type = show ? 'text' : 'password'; e.currentTarget.textContent = show ? 'Hide' : 'Show';
    check();
  });

  const PRESETS = {
    strong: { mode: 'password', pwLen: 16, pwLower: 1, pwUpper: 1, pwDigits: 1, pwSymbols: 1, pwEach: 1, pwAmbig: 0, pwNoRepeat: 0, pwStartLetter: 0, pwExclude: '' },
    alnum: { mode: 'password', pwLen: 16, pwLower: 1, pwUpper: 1, pwDigits: 1, pwSymbols: 0, pwEach: 1, pwAmbig: 0, pwNoRepeat: 0, pwStartLetter: 0, pwExclude: '' },
    clear: { mode: 'password', pwLen: 16, pwLower: 1, pwUpper: 1, pwDigits: 1, pwSymbols: 1, pwEach: 1, pwAmbig: 1, pwNoRepeat: 0, pwStartLetter: 0, pwExclude: '' },
    apikey: { mode: 'password', pwLen: 32, pwLower: 1, pwUpper: 1, pwDigits: 1, pwSymbols: 0, pwEach: 1, pwAmbig: 0, pwNoRepeat: 0, pwStartLetter: 0, pwExclude: '' },
    wifi: { mode: 'password', pwLen: 20, pwLower: 1, pwUpper: 1, pwDigits: 1, pwSymbols: 1, pwEach: 1, pwAmbig: 1, pwNoRepeat: 0, pwStartLetter: 1, pwExclude: '{}[]()<>;:,./\\`~^' },
    phrase: { mode: 'passphrase', ppWords: 6, ppSep: '-', ppCase: 'title', ppNum: 1, ppSym: 0 },
    pin6: { mode: 'pin', pinLen: 6, pinObvious: 1 },
  };
  $$('[data-preset]').forEach((b) => b.addEventListener('click', () => {
    const p = PRESETS[b.dataset.preset];
    for (const [k, v] of Object.entries(p)) {
      if (k === 'mode') continue;
      const el = $('#' + k);
      if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
      const num = $('#' + k + 'Num'); if (num) num.value = v;
    }
    $$('[data-preset]').forEach((x) => x.classList.toggle('active', x === b));
    setMode(p.mode);
  }));
  $('.pw-opts').addEventListener('input', (e) => { if (e.isTrusted) $$('[data-preset]').forEach((x) => x.classList.remove('active')); });

  // Keyboard: R = regenerate, C = copy (when not typing)
  document.addEventListener('keydown', (e) => {
    if (!panel.classList.contains('active') || st.mode === 'check' || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = e.target;
    if (t.isContentEditable || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || (t.tagName === 'INPUT' && !['range', 'checkbox'].includes(t.type))) return;
    if (e.key === 'r' || e.key === 'R') { e.preventDefault(); addHistory(st.value); generate(); }
    else if (e.key === 'c' || e.key === 'C') { e.preventDefault(); doCopy(st.value, $('#pwCopy')); }
  });

  $('[data-preset="strong"]').classList.add('active');
  generate(false);
})();
