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
const TOOLS = { dev: 'Dev Tools', seo: 'SEO Checker', invoice: 'Invoice Generator', og: 'OG Image Generator', image: 'Image Compressor', short: 'Link Shortener' };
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
$$('.sub').forEach((b) => b.addEventListener('click', () => {
  $$('.sub').forEach((x) => x.classList.toggle('active', x === b));
  $$('.subpanel').forEach((p) => p.classList.toggle('active', p.id === 'sub-' + b.dataset.sub));
}));

// ===== 1. Dev Tools =====
const actions = {
  'json-pretty'() { try { $('#jsonIn').value = JSON.stringify(JSON.parse($('#jsonIn').value), null, 2); setMsg($('#jsonMsg'), '✓ Valid JSON'); } catch (e) { setMsg($('#jsonMsg'), '✗ ' + e.message, false); } },
  'json-min'() { try { $('#jsonIn').value = JSON.stringify(JSON.parse($('#jsonIn').value)); setMsg($('#jsonMsg'), '✓ Minified'); } catch (e) { setMsg($('#jsonMsg'), '✗ ' + e.message, false); } },
  'json-copy'(btn) { copy($('#jsonIn').value, btn); },
  'b64-enc'() { $('#b64Out').value = b64enc($('#b64In').value); },
  'b64-dec'() { try { $('#b64Out').value = b64dec($('#b64In').value.trim()); } catch { $('#b64Out').value = '✗ Yeh valid Base64 nahi hai'; } },
  'url-enc'() { $('#urlOut').value = encodeURIComponent($('#urlIn').value); },
  'url-dec'() { try { $('#urlOut').value = decodeURIComponent($('#urlIn').value); } catch { $('#urlOut').value = '✗ Decode nahi ho saka'; } },
  jwt() {
    const parts = $('#jwtIn').value.trim().split('.');
    try {
      if (parts.length < 2) throw new Error('JWT mein 3 hisse hote hain (a.b.c)');
      const head = JSON.parse(b64dec(parts[0])), body = JSON.parse(b64dec(parts[1]));
      $('#jwtHead').textContent = JSON.stringify(head, null, 2);
      $('#jwtBody').textContent = JSON.stringify(body, null, 2);
      if (body.exp) {
        const exp = new Date(body.exp * 1000);
        setMsg($('#jwtMsg'), (exp < new Date() ? '✗ Expire ho chuka: ' : '✓ Expire hoga: ') + exp.toLocaleString(), exp >= new Date());
      } else setMsg($('#jwtMsg'), '✓ Decoded (exp field nahi hai)');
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
    if (isNaN(d)) { $('#tsOut').innerHTML = '<p class="msg bad">✗ Samajh nahi aaya. Timestamp ya date likho.</p>'; return; }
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
  btn.disabled = true; out.innerHTML = '<div class="card">⏳ Check ho raha hai...</div>';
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
      ${d.issues.length ? `<div class="card"><b>Theek karne wali cheezein (${d.issues.length})</b><ul class="issues">${d.issues.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>` : '<div class="card">🎉 Koi bada masla nahi mila!</div>'}
      <div class="card"><b>Google mein aisa dikhega</b>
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
  row.innerHTML = `<input placeholder="Kaam / product" value="${esc(desc)}" data-f="desc"><input type="number" min="0" step="any" value="${qty}" data-f="qty" placeholder="Qty"><input type="number" min="0" step="any" value="${rate}" data-f="rate" placeholder="Rate"><button type="button" class="btn icon" title="Hatao">✕</button>`;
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
    setMsg($('#invMsg'), '✓ PDF download ho gayi');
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
  setMsg($('#imgMsg'), `${img.files.length} image${img.files.length === 1 ? '' : 's'} tayyar${skipped ? ` · ${skipped} file skip (sirf JPG, PNG, WebP, GIF, BMP)` : ''}`, !skipped);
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
        ${r && !r.error ? (r.kept ? '<span class="hint">Original pehle se chhoti thi, wahi rakhi</span>' : `<span class="saved">−${saved}%</span>`) : ''}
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
  const blob = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Encode nahi ho saki'))), type, quality));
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
    setMsg($('#imgMsg'), `⏳ ${i + 1}/${img.files.length} compress ho rahi hai...`);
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
      img.results[i] = { error: err.message || 'Yeh image nahi khul saki' };
    }
    imgRender();
  }
  const pct = before ? Math.round((1 - after / before) * 100) : 0;
  setMsg($('#imgMsg'), before ? `✓ ${fmtBytes(before)} → ${fmtBytes(after)} (${pct}% bachat)` : '✗ Koi image compress nahi ho saki', !!before);
  $('#imgAll').hidden = !img.results.some((r) => r && !r.error);
  btn.disabled = false;
});
$('#imgAll').addEventListener('click', () => {
  img.results.forEach((r, i) => r && !r.error && setTimeout(() => {
    const a = document.createElement('a'); a.href = r.url; a.download = r.name; a.click();
  }, i * 250));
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
        <div class="hint">Aapka short link</div>
        <div class="big"><a href="${esc(r.shortUrl)}" target="_blank" rel="noopener">${esc(r.shortUrl)}</a></div>
        <div class="hint" style="margin:6px 0 12px">→ ${esc(r.url)}</div>
        <div class="row"><button class="btn" data-copy="${esc(r.shortUrl)}">Copy link</button><a class="btn ghost" href="${esc(r.qr)}&size=800" download="qr-${esc(r.code)}.png">QR download</a></div>
        ${r.storage === 'memory' ? '<p class="hint">⚠️ Local mode: links memory mein hain, server restart par mit jayenge.</p>' : ''}
      </div></div>`;
    $('#alias').value = '';
  } catch (err) { setMsg($('#shortMsg'), '✗ ' + err.message, false); }
  btn.disabled = false;
});
$('#statsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const code = $('#statsCode').value.trim().split('/').pop();
  try {
    const r = await api('/api/shorten?code=' + encodeURIComponent(code));
    $('#statsOut').innerHTML = `<div class="card kv">
      <div class="kv-item"><b>Clicks</b><span style="font-size:22px">${r.clicks}</span><span></span></div>
      <div class="kv-item"><b>Short</b><span>${esc(r.shortUrl)}</span><span></span></div>
      <div class="kv-item"><b>Asal URL</b><span>${esc(r.url)}</span><span></span></div>
      <div class="kv-item"><b>Bana</b><span>${esc(new Date(r.createdAt).toLocaleString())}</span><span></span></div></div>`;
  } catch (err) { $('#statsOut').innerHTML = `<div class="card msg bad">✗ ${esc(err.message)}</div>`; }
});

{
  const name = showTab(toolFromUrl());
  if (location.pathname !== '/tools/' + name) history.replaceState({ tool: name, depth: history.state?.depth || 1 }, '', '/tools/' + name);
}
