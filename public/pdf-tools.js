// ===== PDF Tools — merge, images → PDF, organize, split, compress. 100% in the browser. =====
const panel = document.getElementById('pdf');
if (panel) init();

function init() {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => (n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB');
  const base = (name) => name.replace(/\.[^.]+$/, '').replace(/[^\w\-. ]+/g, '').trim().slice(0, 60) || 'document';
  const uid = () => Math.random().toString(36).slice(2, 10);
  const tick = () => new Promise((r) => setTimeout(r, 0));

  // ---------- Lazy-loaded libraries ----------
  let libs;
  function loadLibs() {
    libs ||= Promise.all([import('/vendor/pdf-lib/pdf-lib.esm.min.js'), import('/vendor/pdfjs/pdf.min.mjs')]).then(([PDFLib, pdfjs]) => {
      pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs';
      return { PDFLib, pdfjs };
    });
    libs.catch(() => { libs = null; });
    return libs;
  }
  let zipLib;
  const loadZip = () => (zipLib ||= import('/vendor/fflate/fflate.js'));

  async function openPdfJs(bytes) {
    const { pdfjs } = await loadLibs();
    try {
      return await pdfjs.getDocument({
        data: bytes.slice(), isEvalSupported: false,
        cMapUrl: '/vendor/pdfjs/cmaps/', cMapPacked: true, standardFontDataUrl: '/vendor/pdfjs/standard_fonts/',
        wasmUrl: '/vendor/pdfjs/wasm/', iccUrl: '/vendor/pdfjs/iccs/',
      }).promise;
    } catch (e) { throw friendly(e); }
  }
  async function openPdfLib(bytes) {
    const { PDFLib } = await loadLibs();
    let doc;
    try { doc = await PDFLib.PDFDocument.load(bytes, { updateMetadata: false }); } catch (e) { throw friendly(e); }
    return doc;
  }
  function friendly(e) {
    const m = String(e?.message || e);
    if (e?.name === 'PasswordException' || /encrypt|password/i.test(m)) return new Error('This PDF is password-protected. Remove the password first, then try again.');
    if (/Invalid PDF|No PDF header|Failed to parse|xref|trailer/i.test(m)) return new Error('This file doesn’t look like a valid PDF (it may be damaged).');
    return new Error(m);
  }

  // ---------- Thumbnails (rendered by pdf.js, one at a time) ----------
  const queue = []; let busy = false;
  function thumb(pdfDoc, pageNo, width = 150) {
    return new Promise((resolve) => { queue.push({ pdfDoc, pageNo, width, resolve }); pump(); });
  }
  async function pump() {
    if (busy) return; busy = true;
    while (queue.length) {
      const { pdfDoc, pageNo, width, resolve } = queue.shift();
      try {
        const page = await pdfDoc.getPage(pageNo);
        const v1 = page.getViewport({ scale: 1 });
        const scale = Math.min(4, (width * Math.min(devicePixelRatio || 1, 2)) / v1.width);
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
        await page.render({ canvas, viewport, background: '#ffffff' }).promise;
        page.cleanup();
        const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.82));
        resolve(blob ? URL.createObjectURL(blob) : '');
      } catch { resolve(''); }
    }
    busy = false;
  }
  // Render thumbnails only when cards scroll into view
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { io.unobserve(e.target); e.target.__load?.(); }
  }, { rootMargin: '300px' });

  // ---------- State ----------
  const MODES = {
    merge: { run: 'Merge PDFs', title: 'Drop PDF files here or click to choose', hint: 'Add 2 or more PDFs · drag cards (or use the arrows) to set the order', accept: '.pdf,application/pdf', multi: true,
      intro: 'Combine several PDFs into one file, in the order you choose.' },
    images: { run: 'Create PDF', title: 'Drop images here or click to choose', hint: 'JPG, PNG, WebP, GIF, BMP · one image per page · Ctrl+V to paste', accept: 'image/*', multi: true,
      intro: 'Turn photos, scans or screenshots into a single PDF. Phone photos keep their correct rotation.' },
    organize: { run: 'Save PDF', title: 'Drop a PDF here or click to choose', hint: 'One PDF · rotate, delete and reorder its pages', accept: '.pdf,application/pdf', multi: false,
      intro: 'Rearrange, rotate or delete pages, then save a new PDF.' },
    split: { run: 'Extract pages', title: 'Drop a PDF here or click to choose', hint: 'One PDF · pick pages or ranges to pull out', accept: '.pdf,application/pdf', multi: false,
      intro: 'Pull pages out of a PDF, or split it into several files (downloaded as a ZIP).' },
    compress: { run: 'Compress', title: 'Drop PDF files here or click to choose', hint: 'One or more PDFs · each is compressed separately', accept: '.pdf,application/pdf', multi: true,
      intro: 'Make PDFs smaller for email, WhatsApp or upload limits.' },
  };
  const st = {
    mode: 'merge', working: false,
    merge: { files: [] }, images: { files: [] }, compress: { files: [] },
    organize: { doc: null }, split: { doc: null, selected: new Set(), last: null },
  };

  const items = $('#pdfItems'), runBtn = $('#pdfRun'), msg = $('#pdfMsg'), result = $('#pdfResult');
  const setMsg = (t, ok = true) => { msg.textContent = t; msg.className = 'msg ' + (t ? (ok ? 'ok' : 'bad') : ''); };
  const progress = (frac) => {
    const p = $('#pdfProgress'); p.hidden = frac == null;
    if (frac != null) $('i', p).style.width = `${Math.round(frac * 100)}%`;
  };

  // ---------- Mode switching ----------
  function setMode(m) {
    if (st.working) return;
    st.mode = m;
    const M = MODES[m];
    $$('[data-pdf-mode]').forEach((b) => { b.classList.toggle('active', b.dataset.pdfMode === m); b.setAttribute('aria-selected', b.dataset.pdfMode === m); });
    $$('.pdf-mode-opts').forEach((d) => (d.hidden = d.dataset.for !== m));
    $('#pdfIntro').textContent = M.intro;
    $('#pdfDropTitle').textContent = M.title; $('#pdfDropHint').textContent = M.hint;
    const inp = $('#pdfInput'); inp.accept = M.accept; inp.multiple = M.multi;
    result.innerHTML = ''; setMsg(''); progress(null);
    render();
  }
  $$('[data-pdf-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.pdfMode)));

  // ---------- Adding files ----------
  const isPdf = (f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
  const isImg = (f) => /^image\/(jpeg|png|webp|gif|bmp|avif)$/.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|avif)$/i.test(f.name);
  async function addFiles(list) {
    if (st.working) return;
    const files = [...list];
    if (!files.length) return;
    const m = st.mode, ok = m === 'images' ? files.filter(isImg) : files.filter(isPdf);
    const skipped = files.length - ok.length;
    if (!ok.length) return setMsg(m === 'images' ? '✗ Those files aren’t images (JPG, PNG, WebP, GIF, BMP).' : '✗ Please choose PDF files.', false);
    result.innerHTML = ''; setMsg(skipped ? `${skipped} file${skipped > 1 ? 's' : ''} skipped (wrong type).` : '', !skipped);
    loadLibs().catch(() => setMsg('✗ Could not load the PDF engine. Check your connection and reload.', false));
    try {
      if (m === 'images') {
        for (const f of ok) st.images.files.push({ id: uid(), name: f.name, size: f.size, file: f, url: URL.createObjectURL(f) });
      } else if (m === 'merge' || m === 'compress') {
        setBusy(true, 'Reading files…');
        for (const [i, f] of ok.entries()) {
          progress(i / ok.length);
          const bytes = new Uint8Array(await f.arrayBuffer());
          try {
            const pdfDoc = await openPdfJs(bytes);
            st[m].files.push({ id: uid(), name: f.name, size: f.size, bytes, pdfDoc, pages: pdfDoc.numPages });
          } catch (e) { setMsg(`✗ ${f.name}: ${e.message}`, false); }
        }
      } else {
        const f = ok[0];
        setBusy(true, 'Opening PDF…');
        const bytes = new Uint8Array(await f.arrayBuffer());
        const pdfDoc = await openPdfJs(bytes);
        const pages = [];
        for (let i = 1; i <= pdfDoc.numPages; i++) pages.push({ n: i, rot: 0, deleted: false });
        st[m].doc = { name: f.name, size: f.size, bytes, pdfDoc, pages };
        if (m === 'split') { st.split.selected = new Set(); st.split.last = null; $('#splitRanges').value = ''; }
        if (ok.length > 1) setMsg('Only the first PDF is used here — this tool works on one file at a time.', false);
      }
    } catch (e) { setMsg('✗ ' + e.message, false); }
    setBusy(false);
    if (msg.textContent.startsWith('⏳')) setMsg('');
    render();
  }
  const input = $('#pdfInput');
  input.addEventListener('change', () => { addFiles(input.files); input.value = ''; });
  const drop = $('#pdfDrop');
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { if (e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); drop.classList.add('over'); } }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => addFiles(e.dataTransfer.files));
  $('#pdfAdd').addEventListener('click', () => input.click());
  document.addEventListener('paste', (e) => {
    if (!panel.classList.contains('active') || st.mode !== 'images') return;
    const files = [...(e.clipboardData?.files || [])];
    if (files.length) addFiles(files);
  });
  $('#pdfClear').addEventListener('click', () => {
    const m = st.mode;
    if (m === 'organize' || m === 'split') { st[m].doc?.pdfDoc?.destroy(); st[m].doc = null; st.split.selected = new Set(); }
    else { st[m].files.forEach((f) => { f.url && URL.revokeObjectURL(f.url); f.pdfDoc?.destroy(); }); st[m].files = []; }
    result.innerHTML = ''; setMsg(''); render();
  });

  function setBusy(on, text) {
    st.working = on;
    panel.classList.toggle('pdf-busy', on);
    runBtn.disabled = on || !ready();
    if (on && text) setMsg('⏳ ' + text);
    if (!on) progress(null);
  }

  // ---------- Rendering the workspace ----------
  const ICON = {
    left: '<svg viewBox="0 0 24 24"><path d="M15 18l-6-6 6-6"/></svg>',
    right: '<svg viewBox="0 0 24 24"><path d="M9 18l6-6-6-6"/></svg>',
    x: '<svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    rotL: '<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 2.6-6.4M3 3v6h6"/></svg>',
    rotR: '<svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-2.6-6.4M21 3v6h-6"/></svg>',
    undo: '<svg viewBox="0 0 24 24"><path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/></svg>',
  };
  function ready() {
    const m = st.mode;
    if (m === 'merge') return st.merge.files.length >= 2;
    if (m === 'images' || m === 'compress') return st[m].files.length > 0;
    if (m === 'organize') return !!st.organize.doc && st.organize.doc.pages.some((p) => !p.deleted);
    if (m === 'split') return !!st.split.doc;
    return false;
  }
  function render() {
    const m = st.mode;
    const has = m === 'organize' || m === 'split' ? !!st[m].doc : st[m].files.length > 0;
    drop.classList.toggle('compact', has);
    $('#pdfAdd').hidden = !has || !MODES[m].multi;
    $('#pdfClear').hidden = !has;
    runBtn.textContent = m === 'split' ? splitLabel() : MODES[m].run;
    runBtn.disabled = st.working || !ready();
    renderToolbar();
    items.className = 'pdf-items pdf-grid';
    io.disconnect(); items.innerHTML = '';
    if (m === 'merge' || m === 'compress') st[m].files.forEach((f, i) => items.append(fileCard(f, i, m)));
    else if (m === 'images') st.images.files.forEach((f, i) => items.append(imageCard(f, i)));
    else if (st[m].doc) {
      const d = st[m].doc;
      d.pages.forEach((p, i) => items.append(pageCard(d, p, i, m)));
    }
    summary();
  }
  function summary() {
    const m = st.mode; let t = '';
    if (m === 'merge' || m === 'compress') {
      const f = st[m].files;
      if (f.length) t = `${f.length} file${f.length > 1 ? 's' : ''} · ${f.reduce((a, x) => a + x.pages, 0)} pages · ${fmt(f.reduce((a, x) => a + x.size, 0))}`;
      if (m === 'merge' && f.length === 1) t += ' — add at least one more PDF';
    } else if (m === 'images') {
      const f = st.images.files; if (f.length) t = `${f.length} image${f.length > 1 ? 's' : ''} → ${f.length} page${f.length > 1 ? 's' : ''}`;
    } else if (st[m].doc) {
      const p = st[m].doc.pages;
      if (m === 'organize') {
        const del = p.filter((x) => x.deleted).length, rot = p.filter((x) => !x.deleted && x.rot % 360).length;
        t = `${p.length - del} of ${p.length} pages kept${del ? ` · ${del} deleted` : ''}${rot ? ` · ${rot} rotated` : ''}`;
      } else t = `${st.split.selected.size} of ${p.length} pages selected`;
    }
    $('#pdfSummary').textContent = t;
  }

  // Reorder support: drag & drop (desktop) + arrow buttons (touch / keyboard)
  function makeSortable(card, list, i) {
    card.draggable = true;
    card.addEventListener('dragstart', (e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-pdf-idx', String(i)); card.classList.add('dragging'); });
    card.addEventListener('dragend', () => card.classList.remove('dragging'));
    card.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('text/x-pdf-idx')) { e.preventDefault(); card.classList.add('drop-target'); } });
    card.addEventListener('dragleave', () => card.classList.remove('drop-target'));
    card.addEventListener('drop', (e) => {
      const from = e.dataTransfer.getData('text/x-pdf-idx'); card.classList.remove('drop-target');
      if (from === '') return;
      e.preventDefault(); e.stopPropagation(); move(list, +from, i);
    });
  }
  function move(list, from, to) {
    if (to < 0 || to >= list.length || from === to) return;
    const [x] = list.splice(from, 1); list.splice(to, 0, x);
    render();
  }
  const btn = (cls, title, html, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'pdf-ic ' + cls; b.title = title; b.setAttribute('aria-label', title); b.innerHTML = html; b.addEventListener('click', (e) => { e.stopPropagation(); fn(); }); return b; };

  function fileCard(f, i, m) {
    const list = st[m].files;
    const card = document.createElement('div'); card.className = 'pdf-card-item';
    card.innerHTML = `<div class="pdf-thumb"><span class="pdf-badge mono">${i + 1}</span><img alt="" /></div>
      <div class="pdf-meta"><b title="${esc(f.name)}">${esc(f.name)}</b><span class="mono">${f.pages} page${f.pages > 1 ? 's' : ''} · ${fmt(f.size)}</span></div>`;
    const img = $('img', card);
    if (f.thumb) img.src = f.thumb;
    else { card.__load = async () => { img.src = f.thumb = await (f.tp ||= thumb(f.pdfDoc, 1)); }; io.observe(card); }
    const tools = document.createElement('div'); tools.className = 'pdf-tools';
    if (m === 'merge') {
      tools.append(btn('', 'Move left', ICON.left, () => move(list, i, i - 1)), btn('', 'Move right', ICON.right, () => move(list, i, i + 1)));
      makeSortable(card, list, i);
    }
    tools.append(btn('danger', 'Remove', ICON.x, () => { f.pdfDoc?.destroy(); list.splice(i, 1); render(); }));
    $('.pdf-thumb', card).append(tools);
    return card;
  }
  function imageCard(f, i) {
    const list = st.images.files;
    const card = document.createElement('div'); card.className = 'pdf-card-item';
    card.innerHTML = `<div class="pdf-thumb img"><span class="pdf-badge mono">${i + 1}</span><img alt="" src="${f.url}" /></div>
      <div class="pdf-meta"><b title="${esc(f.name)}">${esc(f.name)}</b><span class="mono">${fmt(f.size)}</span></div>`;
    const tools = document.createElement('div'); tools.className = 'pdf-tools';
    tools.append(btn('', 'Move left', ICON.left, () => move(list, i, i - 1)), btn('', 'Move right', ICON.right, () => move(list, i, i + 1)),
      btn('danger', 'Remove', ICON.x, () => { URL.revokeObjectURL(f.url); list.splice(i, 1); render(); }));
    $('.pdf-thumb', card).append(tools);
    makeSortable(card, list, i);
    return card;
  }
  // rotate a thumbnail; sideways pages are scaled down so they still fit the card
  function spin(img, rot) {
    const odd = Math.abs(Math.round(rot / 90)) % 2 === 1, w = img.naturalWidth, h = img.naturalHeight;
    const s = odd && w && h ? Math.min(w / h, h / w) : 1;
    img.style.transform = `rotate(${rot}deg) scale(${s})`;
  }
  function pageCard(d, p, i, m) {
    const card = document.createElement('div');
    const sel = m === 'split' && st.split.selected.has(p.n);
    card.className = 'pdf-card-item page' + (p.deleted ? ' deleted' : '') + (sel ? ' selected' : '');
    card.innerHTML = `<div class="pdf-thumb"><span class="pdf-badge mono">${p.n}</span>${m === 'split' ? '<span class="pdf-check" aria-hidden="true"></span>' : ''}<img alt="Page ${p.n}" /></div>`;
    const img = $('img', card);
    img.addEventListener('load', () => spin(img, p.rot));
    if (p.thumb) img.src = p.thumb;
    else { card.__load = async () => { img.src = p.thumb = await (p.tp ||= thumb(d.pdfDoc, p.n)); }; io.observe(card); }
    spin(img, p.rot);
    const tools = document.createElement('div'); tools.className = 'pdf-tools';
    if (m === 'organize') {
      tools.append(
        btn('', 'Rotate left', ICON.rotL, () => { p.rot -= 90; spin(img, p.rot); summary(); }),
        btn('', 'Rotate right', ICON.rotR, () => { p.rot += 90; spin(img, p.rot); summary(); }),
        btn('', 'Move left', ICON.left, () => move(d.pages, i, i - 1)),
        btn('', 'Move right', ICON.right, () => move(d.pages, i, i + 1)),
        btn(p.deleted ? '' : 'danger', p.deleted ? 'Restore page' : 'Delete page', p.deleted ? ICON.undo : ICON.x, () => { p.deleted = !p.deleted; render(); }),
      );
      makeSortable(card, d.pages, i);
    } else {
      card.tabIndex = 0; card.setAttribute('role', 'checkbox'); card.setAttribute('aria-checked', sel);
      const toggle = (e) => {
        const S = st.split.selected;
        if (e.shiftKey && st.split.last != null) {
          const [a, b] = [st.split.last, p.n].sort((x, y) => x - y);
          const on = !S.has(p.n);
          for (let k = a; k <= b; k++) on ? S.add(k) : S.delete(k);
        } else S.has(p.n) ? S.delete(p.n) : S.add(p.n);
        st.split.last = p.n;
        $('#splitRanges').value = toRanges([...S]);
        render();
      };
      card.addEventListener('click', toggle);
      card.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggle(e); } });
    }
    $('.pdf-thumb', card).append(tools);
    return card;
  }

  // ---------- Toolbars ----------
  function renderToolbar() {
    const tb = $('#pdfToolbar'), m = st.mode, d = st[m]?.doc;
    tb.innerHTML = '';
    tb.hidden = !((m === 'organize' || m === 'split') && d);
    if (tb.hidden) return;
    const b = (label, fn) => { const x = document.createElement('button'); x.type = 'button'; x.className = 'pw-chip'; x.textContent = label; x.addEventListener('click', fn); tb.append(x); };
    if (m === 'organize') {
      b('⟲ Rotate all left', () => { d.pages.forEach((p) => (p.rot -= 90)); render(); });
      b('⟳ Rotate all right', () => { d.pages.forEach((p) => (p.rot += 90)); render(); });
      b('⇅ Reverse order', () => { d.pages.reverse(); render(); });
      b('Delete even pages', () => { d.pages.forEach((p) => p.n % 2 === 0 && (p.deleted = true)); render(); });
      b('Reset', () => { d.pages.sort((x, y) => x.n - y.n).forEach((p) => { p.rot = 0; p.deleted = false; }); render(); });
    } else {
      const S = st.split.selected, all = d.pages.map((p) => p.n);
      const sync = () => { $('#splitRanges').value = toRanges([...S]); render(); };
      b('Select all', () => { all.forEach((n) => S.add(n)); sync(); });
      b('Clear', () => { S.clear(); sync(); });
      b('Invert', () => { all.forEach((n) => (S.has(n) ? S.delete(n) : S.add(n))); sync(); });
      b('Odd pages', () => { S.clear(); all.forEach((n) => n % 2 && S.add(n)); sync(); });
      b('Even pages', () => { S.clear(); all.forEach((n) => n % 2 || S.add(n)); sync(); });
    }
  }

  // ---------- Split helpers ----------
  function toRanges(nums) {
    nums = [...new Set(nums)].sort((a, b) => a - b);
    const out = [];
    for (let i = 0; i < nums.length; i++) {
      let j = i; while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++;
      out.push(i === j ? `${nums[i]}` : `${nums[i]}-${nums[j]}`); i = j;
    }
    return out.join(', ');
  }
  // "1-3, 5, 8-" → [[1,2,3],[5],[8..N]]
  function parseRanges(str, N) {
    const groups = [];
    for (const raw of str.split(/[,;]+/).map((s) => s.trim()).filter(Boolean)) {
      const m = raw.match(/^(\d*)\s*(?:-|–|to)\s*(\d*)$/i) || raw.match(/^(\d+)$/);
      if (!m) throw new Error(`“${raw}” isn’t a valid page or range.`);
      let a, b;
      if (m.length === 2) a = b = +m[1];
      else { a = m[1] ? +m[1] : 1; b = m[2] ? +m[2] : N; }
      if (a < 1 || b < 1 || a > N || b > N) throw new Error(`“${raw}” is outside this PDF (it has ${N} pages).`);
      const g = []; for (let k = a; a <= b ? k <= b : k >= b; k += a <= b ? 1 : -1) g.push(k);
      groups.push(g);
    }
    return groups;
  }
  function splitLabel() {
    const v = $('#splitMethod').value;
    return { extract: 'Extract pages', each: 'Split into pages', ranges: 'Split by ranges', every: 'Split PDF' }[v];
  }
  $('#splitMethod').addEventListener('change', () => {
    const v = $('#splitMethod').value;
    $('#splitEveryWrap').hidden = v !== 'every';
    $('#splitRangesWrap').hidden = v === 'every' || v === 'each';
    $('#splitHint').textContent = {
      extract: 'Click pages to select them (Shift-click selects a range), or type pages above — e.g. 1-3, 7.',
      each: 'Every page becomes its own PDF. You’ll get a ZIP file.',
      ranges: 'Each range becomes its own PDF — e.g. “1-3, 4-6, 7-” makes 3 files. Selecting pages fills this in for you.',
      every: 'Cuts the PDF into equal chunks — e.g. 2 makes pages 1-2, 3-4, 5-6…',
    }[v];
    render();
  });
  $('#splitRanges').addEventListener('input', () => {
    const d = st.split.doc; if (!d) return;
    try {
      const nums = parseRanges($('#splitRanges').value, d.pages.length).flat();
      st.split.selected = new Set(nums); setMsg('');
      $$('.pdf-card-item.page', items).forEach((c, i) => { const on = st.split.selected.has(d.pages[i].n); c.classList.toggle('selected', on); c.setAttribute('aria-checked', on); });
      summary();
    } catch (e) { setMsg('✗ ' + e.message, false); }
  });

  // ---------- Output ----------
  async function saveDoc(doc) {
    return new Blob([await doc.save({ useObjectStreams: true })], { type: 'application/pdf' });
  }
  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  let resultUrls = [];
  function showResults(files, opts = {}) {
    resultUrls.forEach((u) => URL.revokeObjectURL(u)); resultUrls = [];
    const rows = files.map((f, i) => {
      const url = URL.createObjectURL(f.blob); resultUrls.push(url);
      const delta = f.before ? Math.round((1 - f.blob.size / f.before) * 100) : null;
      return `<div class="pdf-res-row">
        <div class="pdf-res-name"><b>${esc(f.name)}</b><span class="mono">${f.pages ? `${f.pages} page${f.pages > 1 ? 's' : ''} · ` : ''}${f.before ? `${fmt(f.before)} → ` : ''}${fmt(f.blob.size)}${delta != null ? (f.kept ? ' · already optimal — original kept' : ` · <em>−${delta}%</em>`) : ''}</span></div>
        <a class="btn ghost small" href="${url}" target="_blank" rel="noopener">Preview</a>
        <a class="btn small" href="${url}" download="${esc(f.name)}" data-i="${i}">Download</a>
      </div>`;
    }).join('');
    result.innerHTML = `<div class="card pdf-result">
      <div class="pdf-res-head"><span class="pdf-done">✓</span><div><b>${esc(opts.title || 'Done!')}</b><span class="hint">${esc(opts.sub || 'Processed on your device — nothing was uploaded.')}</span></div>
      ${files.length > 1 ? '<button class="btn" type="button" id="pdfZip">Download all (.zip)</button>' : ''}</div>
      ${rows}</div>`;
    if (files.length > 1) $('#pdfZip').addEventListener('click', async (e) => {
      const b = e.currentTarget; b.disabled = true; b.textContent = 'Zipping…';
      try {
        const { zipSync } = await loadZip(); const entries = {}; const used = new Set();
        for (const f of files) {
          let n = f.name, k = 2; while (used.has(n)) n = f.name.replace(/\.pdf$/i, `-${k++}.pdf`); used.add(n);
          entries[n] = [new Uint8Array(await f.blob.arrayBuffer()), { level: 0 }];
        }
        download(new Blob([zipSync(entries)], { type: 'application/zip' }), opts.zipName || 'pdfs.zip');
      } catch (err) { setMsg('✗ Could not create the ZIP: ' + err.message, false); }
      b.disabled = false; b.textContent = 'Download all (.zip)';
    });
    if (files.length === 1 && opts.auto !== false) download(files[0].blob, files[0].name);
    result.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
  }

  // ---------- Page rasterizing (compression + restricted PDFs) ----------
  async function rasterPage(pdfDoc, n, out, { dpi, q, gray = false }) {
    const page = await pdfDoc.getPage(n);
    const v1 = page.getViewport({ scale: 1 });
    const scale = Math.min(dpi / 72, 5000 / Math.max(v1.width, v1.height));
    const viewport = page.getViewport({ scale });
    const c = document.createElement('canvas'); c.width = Math.ceil(viewport.width); c.height = Math.ceil(viewport.height);
    await page.render({ canvas: c, viewport, background: '#ffffff' }).promise;
    page.cleanup();
    let src = c;
    if (gray) { const g = document.createElement('canvas'); g.width = c.width; g.height = c.height; const gx = g.getContext('2d'); gx.filter = 'grayscale(1)'; gx.drawImage(c, 0, 0); src = g; }
    const jpg = await new Promise((res) => src.toBlob(res, 'image/jpeg', q));
    const img = await out.embedJpg(new Uint8Array(await jpg.arrayBuffer()));
    const pg = out.addPage([v1.width, v1.height]);
    pg.drawImage(img, { x: 0, y: 0, width: v1.width, height: v1.height });
    c.width = c.height = 0;
  }
  // pdf-lib can't edit PDFs with an owner password ("secured" PDFs that still open without one).
  // pdf.js can read them, so we rebuild their pages as high-quality images instead of failing.
  let rebuilt = [];
  async function editable(bytes, pdfDoc, label) {
    try { return await openPdfLib(bytes); } catch (e) {
      if (!/password-protected/.test(e.message) || !pdfDoc) throw e;
      const { PDFLib } = await loadLibs(), out = await PDFLib.PDFDocument.create();
      for (let n = 1; n <= pdfDoc.numPages; n++) { setMsg(`⏳ ${label}: rebuilding restricted page ${n} of ${pdfDoc.numPages}…`); await rasterPage(pdfDoc, n, out, { dpi: 200, q: 0.9 }); await tick(); }
      rebuilt.push(label);
      return out;
    }
  }
  const rebuiltNote = () => (rebuilt.length ? `${rebuilt.join(', ')} ${rebuilt.length > 1 ? 'have' : 'has'} editing restrictions, so ${rebuilt.length > 1 ? 'their' : 'its'} pages were added as high-quality images (text won’t be selectable).` : undefined);

  // ---------- Actions ----------
  runBtn.addEventListener('click', async () => {
    if (st.working || !ready()) return;
    const m = st.mode;
    setBusy(true, 'Working…'); result.innerHTML = '';
    try {
      await loadLibs();
      rebuilt = [];
      const out = await ({ merge: doMerge, images: doImages, organize: doOrganize, split: doSplit, compress: doCompress })[m]();
      if (out) { out.sub = rebuiltNote() || out.sub; setMsg(out.msg || '✓ Done'); showResults(out.files, out); }
    } catch (e) { console.error(e); setMsg('✗ ' + (friendly(e).message || 'Something went wrong.'), false); }
    setBusy(false);
    runBtn.disabled = !ready();
  });

  async function doMerge() {
    const { PDFLib } = await loadLibs();
    const files = st.merge.files, out = await PDFLib.PDFDocument.create();
    for (const [i, f] of files.entries()) {
      setMsg(`⏳ Adding ${f.name} (${i + 1}/${files.length})…`); progress(i / files.length); await tick();
      const src = await editable(f.bytes, f.pdfDoc, f.name);
      (await out.copyPages(src, src.getPageIndices())).forEach((p) => out.addPage(p));
    }
    setMsg('⏳ Saving…'); progress(0.98);
    const blob = await saveDoc(out);
    return { files: [{ name: 'merged.pdf', blob, pages: out.getPageCount() }], msg: `✓ Merged ${files.length} PDFs into one`, title: 'Your merged PDF is ready' };
  }

  // JPEG EXIF orientation (1 = upright)
  function jpegOrientation(b) {
    if (b[0] !== 0xff || b[1] !== 0xd8) return 1;
    let i = 2;
    while (i + 4 < b.length) {
      if (b[i] !== 0xff) return 1;
      const marker = b[i + 1], len = (b[i + 2] << 8) | b[i + 3];
      if (marker === 0xe1 && b[i + 4] === 0x45 && b[i + 5] === 0x78 && b[i + 6] === 0x69 && b[i + 7] === 0x66) {
        const t = i + 10, le = b[t] === 0x49;
        const r16 = (o) => (le ? b[o] | (b[o + 1] << 8) : (b[o] << 8) | b[o + 1]);
        const r32 = (o) => (le ? (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0 : ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0);
        const ifd = t + r32(t + 4), n = r16(ifd);
        for (let k = 0; k < n; k++) { const e = ifd + 2 + k * 12; if (r16(e) === 0x0112) return r16(e + 8) || 1; }
        return 1;
      }
      if (marker === 0xda) return 1;
      i += 2 + len;
    }
    return 1;
  }
  async function viaCanvas(file) {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
    const ctx = c.getContext('2d');
    // keep transparency as PNG; flatten everything else to a high-quality JPEG
    ctx.drawImage(bmp, 0, 0);
    let alpha = false;
    if (/png|webp|gif|avif/.test(file.type)) {
      const s = document.createElement('canvas'); s.width = s.height = 48; const sc = s.getContext('2d'); sc.drawImage(bmp, 0, 0, 48, 48);
      const px = sc.getImageData(0, 0, 48, 48).data; for (let k = 3; k < px.length; k += 4) if (px[k] < 250) { alpha = true; break; }
    }
    bmp.close?.();
    if (!alpha) { ctx.globalCompositeOperation = 'destination-over'; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); }
    const type = alpha ? 'image/png' : 'image/jpeg';
    const blob = await new Promise((r) => c.toBlob(r, type, 0.92));
    if (!blob) throw new Error('could not encode image');
    return { bytes: new Uint8Array(await blob.arrayBuffer()), png: alpha };
  }
  async function doImages() {
    const { PDFLib } = await loadLibs();
    const files = st.images.files, out = await PDFLib.PDFDocument.create();
    const size = $('#imgPdfSize').value, orient = $('#imgPdfOrient').value, margin = +$('#imgPdfMargin').value;
    for (const [i, f] of files.entries()) {
      setMsg(`⏳ Adding ${f.name} (${i + 1}/${files.length})…`); progress(i / files.length); await tick();
      let img;
      try {
        const raw = new Uint8Array(await f.file.arrayBuffer());
        const isJpg = raw[0] === 0xff && raw[1] === 0xd8, isPng = raw[0] === 0x89 && raw[1] === 0x50;
        if (isJpg && jpegOrientation(raw) === 1) img = await out.embedJpg(raw);          // original quality, no re-encode
        else if (isPng) img = await out.embedPng(raw).catch(() => null);
        if (!img) { const c = await viaCanvas(f.file); img = c.png ? await out.embedPng(c.bytes) : await out.embedJpg(c.bytes); }
      } catch { throw new Error(`Couldn’t read ${f.name} — is it a valid image?`); }
      const w = img.width, h = img.height;
      let pw, ph, scale;
      if (size === 'fit') { scale = 0.75; pw = w * scale + margin * 2; ph = h * scale + margin * 2; }
      else {
        [pw, ph] = size === 'letter' ? [612, 792] : [595.28, 841.89];
        const land = orient === 'landscape' || (orient === 'auto' && w > h);
        if (land) [pw, ph] = [ph, pw];
        scale = Math.min((pw - margin * 2) / w, (ph - margin * 2) / h);
      }
      const page = out.addPage([pw, ph]);
      const dw = w * scale, dh = h * scale;
      page.drawImage(img, { x: (pw - dw) / 2, y: (ph - dh) / 2, width: dw, height: dh });
    }
    setMsg('⏳ Saving…');
    const blob = await saveDoc(out);
    const name = files.length === 1 ? base(files[0].name) + '.pdf' : 'images.pdf';
    return { files: [{ name, blob, pages: files.length }], msg: `✓ Created a ${files.length}-page PDF`, title: 'Your PDF is ready' };
  }

  async function doOrganize() {
    const { PDFLib } = await loadLibs();
    const d = st.organize.doc, keep = d.pages.filter((p) => !p.deleted);
    const src = await editable(d.bytes, d.pdfDoc, d.name), out = await PDFLib.PDFDocument.create();
    const copied = await out.copyPages(src, keep.map((p) => p.n - 1));
    copied.forEach((pg, i) => {
      const r = (((pg.getRotation().angle + keep[i].rot) % 360) + 360) % 360;
      pg.setRotation(PDFLib.degrees(r)); out.addPage(pg);
    });
    const blob = await saveDoc(out);
    return { files: [{ name: base(d.name) + '-organized.pdf', blob, pages: keep.length }], msg: `✓ Saved ${keep.length} pages`, title: 'Your reorganized PDF is ready' };
  }

  async function doSplit() {
    const { PDFLib } = await loadLibs();
    const d = st.split.doc, N = d.pages.length, method = $('#splitMethod').value, name = base(d.name);
    let groups;
    if (method === 'extract') {
      const sel = [...st.split.selected].sort((a, b) => a - b);
      if (!sel.length) throw new Error('Select at least one page (click the pages, or type them in the box).');
      groups = [sel];
    } else if (method === 'each') groups = d.pages.map((p) => [p.n]).sort((a, b) => a[0] - b[0]);
    else if (method === 'every') {
      const n = Math.max(1, Math.round(+$('#splitEvery').value) || 1); groups = [];
      for (let k = 1; k <= N; k += n) groups.push(Array.from({ length: Math.min(n, N - k + 1) }, (_, j) => k + j));
    } else {
      groups = parseRanges($('#splitRanges').value, N);
      if (!groups.length) throw new Error('Type the ranges you want, e.g. 1-3, 4-6, 7-');
    }
    const src = await editable(d.bytes, d.pdfDoc, d.name), files = [];
    for (const [i, g] of groups.entries()) {
      setMsg(`⏳ Creating file ${i + 1} of ${groups.length}…`); progress(i / groups.length); await tick();
      const out = await PDFLib.PDFDocument.create();
      (await out.copyPages(src, g.map((n) => n - 1))).forEach((p) => out.addPage(p));
      files.push({ name: `${name}-${g.length === 1 ? `page-${g[0]}` : `pages-${toRanges(g).replace(/, /g, '_')}`}.pdf`, blob: await saveDoc(out), pages: g.length });
    }
    return { files, zipName: `${name}-split.zip`, msg: `✓ Created ${files.length} PDF${files.length > 1 ? 's' : ''}`, title: files.length > 1 ? `${files.length} PDFs ready` : 'Your PDF is ready',
      sub: files.length > 1 ? 'Download them one by one, or all together as a ZIP.' : undefined };
  }

  async function doCompress() {
    const { PDFLib } = await loadLibs();
    const level = $('input[name="pdfLevel"]:checked').value, gray = $('#pdfGray').checked;
    const cfg = { recommended: { dpi: 150, q: 0.72 }, strong: { dpi: 100, q: 0.55 } }[level];
    if (!cfg && gray) throw new Error('Grayscale needs the Recommended or Strong level.');
    const files = st.compress.files, results = [];
    const totalPages = files.reduce((a, f) => a + f.pages, 0); let done = 0;
    for (const f of files) {
      let blob;
      if (!cfg) {
        setMsg(`⏳ Optimizing ${f.name}…`); await tick();
        try { blob = await saveDoc(await openPdfLib(f.bytes)); } catch { blob = new Blob([f.bytes], { type: 'application/pdf' }); }
        done += f.pages; progress(done / totalPages);
      } else {
        const out = await PDFLib.PDFDocument.create();
        for (let n = 1; n <= f.pages; n++) {
          setMsg(`⏳ ${f.name}: page ${n} of ${f.pages}…`); progress(done / totalPages);
          await rasterPage(f.pdfDoc, n, out, { ...cfg, gray });
          done++;
          await tick();
        }
        blob = await saveDoc(out);
      }
      const kept = blob.size >= f.size;
      if (kept) blob = new Blob([f.bytes], { type: 'application/pdf' });
      results.push({ name: base(f.name) + (kept ? '.pdf' : '-compressed.pdf'), blob, pages: f.pages, before: f.size, kept });
    }
    const before = files.reduce((a, f) => a + f.size, 0), after = results.reduce((a, r) => a + r.blob.size, 0);
    const pct = Math.round((1 - after / before) * 100);
    return { files: results, zipName: 'compressed-pdfs.zip', msg: pct > 0 ? `✓ ${fmt(before)} → ${fmt(after)} (${pct}% smaller)` : '✓ These PDFs are already well optimized — originals kept',
      title: pct > 0 ? `Saved ${pct}% — ${fmt(before - after)} smaller` : 'Already optimized', auto: false };
  }

  // Warm up the PDF engine when this tool is open, so the first file is instant
  const warm = () => { if (panel.classList.contains('active')) loadLibs().catch(() => {}); };
  new MutationObserver(warm).observe(panel, { attributes: true, attributeFilter: ['class'] });
  warm();
  setMode('merge');
}
