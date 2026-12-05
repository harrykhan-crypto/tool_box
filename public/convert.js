// ===== PDF Converter — PDF → JPG/PNG, PDF → Text, Word → PDF. 100% in the browser. =====
const panel = document.getElementById('convert');
if (panel) init();

function init() {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => (n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB');
  const base = (name) => name.replace(/\.[^.]+$/, '').replace(/[^\w\-. ]+/g, '').trim().slice(0, 60) || 'document';
  const tick = () => new Promise((r) => setTimeout(r, 0));
  const secs = (t0) => { const s = (performance.now() - t0) / 1000; return s < 10 ? s.toFixed(1) + ' s' : Math.round(s) + ' s'; };

  // ---------- Lazy-loaded libraries (downloaded once, then cached by the browser) ----------
  let pdfjsP, pdfLibP, zipP, wordP, h2cP;
  const loadPdfJs = () => {
    pdfjsP ||= import('/vendor/pdfjs/pdf.min.mjs').then((m) => { m.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs'; return m; });
    pdfjsP.catch(() => { pdfjsP = null; }); return pdfjsP;
  };
  const loadPdfLib = () => (pdfLibP ||= import('/vendor/pdf-lib/pdf-lib.esm.min.js'));
  const loadZip = () => (zipP ||= import('/vendor/fflate/fflate.js'));
  const script = (src) => new Promise((res, rej) => {
    const s = Object.assign(document.createElement('script'), { src, async: false });
    s.onload = res; s.onerror = () => rej(new Error('Could not load the converter. Check your connection and try again.'));
    document.head.append(s);
  });
  const loadWord = () => {
    wordP ||= (window.JSZip ? Promise.resolve() : script('/vendor/docx/jszip.min.js')).then(() => (window.docx?.renderAsync ? 0 : script('/vendor/docx/docx-preview.min.js'))).then(() => window.docx);
    wordP.catch(() => { wordP = null; }); return wordP;
  };
  const loadH2C = () => {
    h2cP ||= (window.html2canvas ? Promise.resolve() : script('/vendor/docx/html2canvas.min.js')).then(() => window.html2canvas);
    h2cP.catch(() => { h2cP = null; }); return h2cP;
  };

  async function openPdf(bytes) {
    const pdfjs = await loadPdfJs();
    try {
      return await pdfjs.getDocument({
        data: bytes.slice(), isEvalSupported: false,
        cMapUrl: '/vendor/pdfjs/cmaps/', cMapPacked: true, standardFontDataUrl: '/vendor/pdfjs/standard_fonts/',
        wasmUrl: '/vendor/pdfjs/wasm/', iccUrl: '/vendor/pdfjs/iccs/',
      }).promise;
    } catch (e) {
      const m = String(e?.message || e);
      if (e?.name === 'PasswordException' || /password/i.test(m)) throw new Error('This PDF is password-protected. Remove the password first, then try again.');
      if (/Invalid PDF|No PDF header|Failed to parse|xref|trailer/i.test(m)) throw new Error('This file doesn’t look like a valid PDF (it may be damaged).');
      throw new Error(m);
    }
  }
  const closePdf = () => { const d = st.pdf?.doc; try { (d?.loadingTask || d)?.destroy?.(); } catch {} };
  // "1-3, 5, 8-" → [1,2,3,5,8..N] (unique, in order given)
  function parsePages(str, N) {
    if (!str.trim()) return Array.from({ length: N }, (_, i) => i + 1);
    const out = [], seen = new Set();
    for (const raw of str.split(/[,;]+/).map((s) => s.trim()).filter(Boolean)) {
      const m = raw.match(/^(\d*)\s*(?:-|–|to)\s*(\d*)$/i) || raw.match(/^(\d+)$/);
      if (!m) throw new Error(`“${raw}” isn’t a valid page or range.`);
      let a, b;
      if (m.length === 2) a = b = +m[1]; else { a = m[1] ? +m[1] : 1; b = m[2] ? +m[2] : N; }
      if (a < 1 || b < 1 || a > N || b > N) throw new Error(`“${raw}” is outside this PDF (it has ${N} page${N > 1 ? 's' : ''}).`);
      for (let k = a; a <= b ? k <= b : k >= b; k += a <= b ? 1 : -1) if (!seen.has(k)) { seen.add(k); out.push(k); }
    }
    return out;
  }
  function download(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  // ---------- UI state ----------
  const MODES = {
    img: { accept: 'application/pdf,.pdf', title: 'Drop a PDF here or click to choose', hint: 'Every page becomes a JPG or PNG image.', run: 'Convert to images',
      intro: 'Turn PDF pages into JPG or PNG images — great for WhatsApp, Instagram, slides or anywhere a PDF won’t open.' },
    text: { accept: 'application/pdf,.pdf', title: 'Drop a PDF here or click to choose', hint: 'Copies all the text out of the PDF.', run: 'Extract text',
      intro: 'Copy every word out of a PDF into plain text you can edit, paste or save as a .txt file.' },
    word: { accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document', title: 'Drop a Word file (.docx) here or click to choose', hint: 'Shows a preview, then saves it as a PDF.', run: 'Download PDF',
      intro: 'Turn a Word document (.docx) into a PDF. You’ll see a preview first, then download it.' },
  };
  const st = { mode: 'img', pdf: null, word: null, working: false, cancel: false };
  const input = $('#cvInput'), drop = $('#cvDrop'), runBtn = $('#cvRun'), clearBtn = $('#cvClear'), printBtn = $('#cvPrint');
  const msg = $('#cvMsg'), note = $('#cvNote'), bar = $('#cvProgress'), result = $('#cvResult'), fileBox = $('#cvFile');
  const setMsg = (t, ok = true) => { msg.textContent = t || ''; msg.className = 'msg' + (t ? (ok ? ' ok' : ' bad') : ''); };
  const progress = (p) => { bar.hidden = p == null; if (p != null) bar.firstElementChild.style.width = Math.round(p * 100) + '%'; };
  const isPdfMode = () => st.mode !== 'word';
  const cur = () => (isPdfMode() ? st.pdf : st.word);

  function setMode(m) {
    if (st.working) return;
    st.mode = m;
    $$('[data-cv-mode]', panel).forEach((b) => { const on = b.dataset.cvMode === m; b.classList.toggle('active', on); b.setAttribute('aria-selected', on); });
    const c = MODES[m];
    $('#cvIntro').textContent = c.intro; $('#cvDropTitle').textContent = c.title; $('#cvDropHint').textContent = c.hint;
    input.accept = c.accept;
    setMsg(''); note.textContent = ''; result.innerHTML = '';
    render();
  }
  function render() {
    const f = cur();
    drop.classList.toggle('compact', !!f);
    if (f) $('#cvDropTitle').textContent = isPdfMode() ? 'Choose a different PDF' : 'Choose a different Word file';
    else $('#cvDropTitle').textContent = MODES[st.mode].title;
    fileBox.hidden = !f;
    if (f) fileBox.innerHTML = `<svg viewBox="0 0 24 24"><path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6"/></svg><div><b>${esc(f.file.name)}</b><span class="mono">${f.pages ? `${f.pages} page${f.pages > 1 ? 's' : ''} · ` : ''}${fmt(f.file.size)}</span></div>`;
    $$('.cv-opts', panel).forEach((o) => { o.hidden = o.dataset.for !== st.mode || !f; });
    $('#cvQualWrap').style.visibility = $('#cvFormat').value === 'image/png' ? 'hidden' : '';
    runBtn.textContent = MODES[st.mode].run;
    runBtn.disabled = !f || st.working || (st.mode === 'word' && !f.ready);
    printBtn.hidden = st.mode !== 'word' || !f?.ready;
    clearBtn.hidden = !f && !st.working;
    clearBtn.textContent = st.working ? 'Cancel' : 'Start over';
    $('#cvWordStage').hidden = st.mode !== 'word' || !f;
  }
  function setBusy(on) {
    st.working = on; st.cancel = false;
    panel.classList.toggle('cv-busy', on);
    $$('[data-cv-mode]', panel).forEach((b) => { b.disabled = on; });
    input.disabled = on;
    if (!on) progress(null);
    render();
  }

  $$('[data-cv-mode]', panel).forEach((b) => b.addEventListener('click', () => setMode(b.dataset.cvMode)));
  $('#cvFormat').addEventListener('change', render);
  $('#cvQual').addEventListener('input', (e) => { $('#cvQualOut').textContent = e.target.value + '%'; });
  input.addEventListener('change', () => { if (input.files[0]) take(input.files[0]); input.value = ''; });
  ['dragenter', 'dragover'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => { const f = e.dataTransfer.files[0]; if (f && !st.working) take(f); });
  clearBtn.addEventListener('click', () => {
    if (st.working) { st.cancel = true; clearBtn.textContent = 'Stopping…'; return; }
    if (isPdfMode()) { closePdf(); st.pdf = null; } else { st.word = null; $('#cvDoc').innerHTML = ''; $('#cvDocStyle').innerHTML = ''; }
    setMsg(''); note.textContent = ''; result.innerHTML = ''; render();
  });

  async function take(file) {
    setMsg(''); note.textContent = ''; result.innerHTML = '';
    if (isPdfMode()) {
      if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') return setMsg('✗ Please choose a PDF file.', false);
      setBusy(true); setMsg('⏳ Opening PDF…');
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const doc = await openPdf(bytes);
        closePdf();
        st.pdf = { file, doc, pages: doc.numPages };
        setMsg('');
      } catch (e) { setMsg('✗ ' + e.message, false); }
      return setBusy(false);
    }
    // Word
    if (/\.doc$/i.test(file.name)) return setMsg('✗ This is an old .doc file. Open it in Word (or Google Docs) and “Save as” .docx, then try again.', false);
    if (!/\.docx$/i.test(file.name)) return setMsg('✗ Please choose a Word document (.docx).', false);
    st.word = { file, ready: false };
    setBusy(true); setMsg('⏳ Reading your document…');
    const t0 = performance.now();
    try {
      const docx = await loadWord();
      const body = $('#cvDoc'), styles = $('#cvDocStyle');
      body.innerHTML = ''; styles.innerHTML = '';
      await docx.renderAsync(await file.arrayBuffer(), body, styles, {
        className: 'docx', inWrapper: true, ignoreWidth: false, ignoreHeight: false, ignoreFonts: false,
        breakPages: true, ignoreLastRenderedPageBreak: false, experimental: true, renderHeaders: true, renderFooters: true,
        renderFootnotes: true, renderEndnotes: true, useBase64URL: true,
      });
      fixBullets(styles);
      await document.fonts?.ready;
      const pages = $$('section.docx', body).length;
      if (!pages) throw new Error('empty');
      Object.assign(st.word, { ready: true, pages });
      $('#cvWordInfo').textContent = `${pages} page${pages > 1 ? 's' : ''} · ready in ${secs(t0)}`;
      setMsg('✓ Preview ready — check it below, then download your PDF.');
      note.textContent = 'Tip: “Print / Save as PDF” keeps text selectable. If a font isn’t installed on this device, a similar one is used.';
    } catch (e) {
      console.error(e);
      st.word = null;
      setMsg(e.message === 'empty' ? '✗ This document looks empty.' : /zip|corrupt|end of central/i.test(String(e?.message)) ? '✗ This file doesn’t look like a valid .docx (it may be damaged).' : '✗ ' + (e.message || 'Could not read this document.'), false);
    }
    setBusy(false);
  }

  runBtn.addEventListener('click', async () => {
    if (st.working || !cur()) return;
    const m = st.mode;
    setBusy(true); result.innerHTML = ''; note.textContent = ''; progress(0);
    const t0 = performance.now();
    try {
      await ({ img: toImages, text: toText, word: wordToPdf })[m](t0);
    } catch (e) {
      console.error(e);
      setMsg(e.message === 'cancelled' ? 'Stopped.' : '✗ ' + (e.message || 'Something went wrong.'), e.message === 'cancelled');
    }
    setBusy(false);
  });
  const checkCancel = () => { if (st.cancel) throw new Error('cancelled'); };

  // ---------- PDF → JPG / PNG ----------
  let urls = [];
  const freeUrls = () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; };
  async function toImages(t0) {
    const { doc, file } = st.pdf;
    const list = parsePages($('#cvPages').value, doc.numPages);
    const type = $('#cvFormat').value, ext = type === 'image/png' ? 'png' : 'jpg';
    const dpi = +$('#cvDpi').value, q = +$('#cvQual').value / 100;
    const pad = String(doc.numPages).length < 2 ? 2 : String(doc.numPages).length;
    const out = [];
    for (let i = 0; i < list.length; i++) {
      checkCancel();
      const n = list[i];
      setMsg(`⏳ Converting page ${n} (${i + 1} of ${list.length})…`);
      const page = await doc.getPage(n);
      const v1 = page.getViewport({ scale: 1 });
      // Keep each image under ~16 megapixels so phones (especially iPhones) don’t run out of memory.
      const scale = Math.min(dpi / 72, Math.sqrt(16e6 / (v1.width * v1.height)));
      const viewport = page.getViewport({ scale });
      const c = document.createElement('canvas'); c.width = Math.floor(viewport.width); c.height = Math.floor(viewport.height);
      await page.render({ canvas: c, viewport, background: '#ffffff' }).promise;
      page.cleanup();
      const blob = await new Promise((res) => c.toBlob(res, type, q));
      if (!blob) throw new Error('This page is too large to turn into an image on this device. Try a lower resolution.');
      out.push({ blob, name: `${base(file.name)}-page-${String(n).padStart(pad, '0')}.${ext}`, w: c.width, h: c.height, n });
      c.width = c.height = 0;
      progress((i + 1) / list.length); await tick();
    }
    const total = out.reduce((s, f) => s + f.blob.size, 0);
    setMsg(`✓ ${out.length} image${out.length > 1 ? 's' : ''} ready in ${secs(t0)}`);
    freeUrls();
    const cards = out.map((f, i) => {
      const u = URL.createObjectURL(f.blob); urls.push(u);
      return `<figure class="cv-img"><a href="${u}" target="_blank" rel="noopener" class="cv-img-thumb"><img src="${u}" alt="Page ${f.n}" loading="lazy" /></a>
        <figcaption><b>Page ${f.n}</b><span class="mono">${f.w}×${f.h} · ${fmt(f.blob.size)}</span></figcaption>
        <a class="btn small" href="${u}" download="${esc(f.name)}" data-i="${i}">Download</a></figure>`;
    }).join('');
    result.innerHTML = `<div class="card pdf-result">
      <div class="pdf-res-head"><span class="pdf-done">✓</span><div><b>${out.length} ${ext.toUpperCase()} image${out.length > 1 ? 's' : ''} · ${fmt(total)}</b><span class="hint">Converted on your device in ${secs(t0)} — nothing was uploaded.</span></div>
      ${out.length > 1 ? '<button class="btn" type="button" id="cvZip">Download all (.zip)</button>' : ''}</div>
      <div class="cv-img-grid">${cards}</div></div>`;
    if (out.length > 1) $('#cvZip').addEventListener('click', async (e) => {
      const b = e.currentTarget; b.disabled = true; b.textContent = 'Zipping…';
      try {
        const { zipSync } = await loadZip(); const entries = {};
        for (const f of out) entries[f.name] = [new Uint8Array(await f.blob.arrayBuffer()), { level: 0 }];
        download(new Blob([zipSync(entries)], { type: 'application/zip' }), `${base(file.name)}-${ext}.zip`);
      } catch (err) { setMsg('✗ Could not create the ZIP: ' + err.message, false); }
      b.disabled = false; b.textContent = 'Download all (.zip)';
    });
    if (out.length === 1) download(out[0].blob, out[0].name);
    scrollToResult();
  }

  // ---------- PDF → Text ----------
  async function toText(t0) {
    const { doc, file } = st.pdf;
    const list = parsePages($('#cvTextPages').value, doc.numPages);
    const sep = $('#cvSep').checked, keepLines = $('#cvLines').checked;
    const parts = []; let empty = 0;
    for (let i = 0; i < list.length; i++) {
      checkCancel();
      const n = list[i];
      setMsg(`⏳ Reading page ${n} (${i + 1} of ${list.length})…`);
      const page = await doc.getPage(n);
      const tc = await page.getTextContent();
      page.cleanup();
      const txt = pageText(tc.items, keepLines);
      if (!txt.trim()) empty++;
      parts.push(sep ? `——— Page ${n} ———\n${txt}` : txt);
      progress((i + 1) / list.length);
      if (i % 10 === 9) await tick();
    }
    const text = parts.join(sep ? '\n\n' : '\n\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
    const words = (text.match(/[^\s—]+/g) || []).filter((w) => !/^Page$/.test(w)).length;
    const scanned = empty >= Math.max(1, list.length * 0.8);
    setMsg(scanned ? '⚠ Very little text was found.' : `✓ Text extracted from ${list.length} page${list.length > 1 ? 's' : ''} in ${secs(t0)}`, !scanned);
    if (scanned) note.textContent = 'This PDF is probably a scan or a photo, so its words are part of an image. Text can only be pulled from PDFs made on a computer (not scanned).';
    else if (empty) note.textContent = `${empty} page${empty > 1 ? 's have' : ' has'} no text (likely images or scans).`;
    const name = base(file.name) + '.txt';
    result.innerHTML = `<div class="card pdf-result">
      <div class="pdf-res-head"><span class="pdf-done">✓</span><div><b>${words.toLocaleString()} words · ${text.length.toLocaleString()} characters</b><span class="hint">Extracted on your device — nothing was uploaded.</span></div>
        <button class="btn ghost" type="button" id="cvCopy">Copy text</button><button class="btn" type="button" id="cvTxt">Download .txt</button></div>
      <textarea class="mono cv-text" id="cvOut" spellcheck="false" aria-label="Extracted text"></textarea></div>`;
    $('#cvOut').value = text;
    $('#cvCopy').addEventListener('click', async (e) => {
      const b = e.currentTarget;
      try { await navigator.clipboard.writeText($('#cvOut').value); } catch { $('#cvOut').select(); document.execCommand('copy'); }
      b.textContent = 'Copied ✓'; setTimeout(() => { b.textContent = 'Copy text'; }, 1500);
    });
    $('#cvTxt').addEventListener('click', () => download(new Blob(['﻿' + $('#cvOut').value.replace(/\n/g, '\r\n')], { type: 'text/plain;charset=utf-8' }), name));
    scrollToResult();
  }
  // Rebuild lines from pdf.js text items, then (optionally) join lines into paragraphs.
  function pageText(items, keepLines) {
    const lines = []; let line = null;
    for (const it of items) {
      if (it.str === undefined) continue;
      const y = it.transform[5], h = Math.abs(it.transform[3]) || it.height || 10;
      if (!line || (Math.abs(y - line.y) > h * 0.6 && it.str.trim())) { line = { y, h, s: '' }; lines.push(line); }
      line.s += it.str;
      line.h = Math.max(line.h, h);
      if (it.hasEOL) line = null;
    }
    const clean = lines.map((l) => ({ ...l, s: l.s.normalize('NFKC').replace(/[ \t ]+/g, ' ').trim() }));
    if (keepLines) {
      // Keep lines, but mark larger vertical gaps as blank lines (paragraph breaks).
      let out = '', prev = null;
      for (const l of clean) {
        if (prev && Math.abs(prev.y - l.y) > Math.max(prev.h, l.h) * 1.9) out += '\n';
        out += l.s + '\n'; prev = l;
      }
      return out.replace(/\n{3,}/g, '\n\n').trim();
    }
    const paras = []; let p = '', prev = null;
    for (const l of clean) {
      if (!l.s) { if (p) paras.push(p); p = ''; prev = null; continue; }
      const gap = prev ? Math.abs(prev.y - l.y) > Math.max(prev.h, l.h) * 1.9 : false;
      if (gap && p) { paras.push(p); p = ''; }
      if (!p) p = l.s;
      else if (/[A-Za-z]-$/.test(p) && /^[a-z]/.test(l.s)) p = p.slice(0, -1) + l.s; // join hyphenated words
      else p += ' ' + l.s;
      prev = l;
    }
    if (p) paras.push(p);
    return paras.join('\n\n');
  }

  // ---------- Word → PDF ----------
  // Word stores bullets as private-use glyphs of the Symbol/Wingdings fonts, which most phones and
  // Macs/Linux don't have — they'd show as empty boxes. Swap them for normal Unicode bullets.
  const BULLETS = { '\uF0B7': '•', '\uF0A7': '▪', '\uF0D8': '➢', '\uF0FC': '✓', '\uF076': '❖', '\uF0E0': '→', '\uF0A8': '□', '\uF06E': '■', '\uF071': '❑', '\uF0D7': '•' };
  function fixBullets(root) {
    for (const el of root.querySelectorAll('style')) {
      let css = el.textContent;
      if (!/[\uF000-\uF0FF]/.test(css)) continue;
      css = css.replace(/content:\s*"([^"]*[\uF000-\uF0FF][^"]*)"([^}]*)/g, (m, txt, rest) =>
        `content: "${txt.replace(/[\uF000-\uF0FF]/g, (c) => BULLETS[c] || '•')}"${rest.replace(/font-family:\s*(Symbol|Wingdings[^;]*);?/gi, '')}`);
      el.textContent = css;
    }
  }
  // True when a canvas slice is (almost) pure white — e.g. just the bottom margin spilling over.
  function isBlank(canvas) {
    const w = canvas.width, h = canvas.height, ctx = canvas.getContext('2d', { willReadFrequently: true });
    const step = Math.max(1, Math.floor(Math.min(w, h) / 200));
    const d = ctx.getImageData(0, 0, w, h).data;
    for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) { const i = (y * w + x) * 4; if (d[i] < 245 || d[i + 1] < 245 || d[i + 2] < 245) return false; }
    return true;
  }
  const PX2PT = 0.75;
  function pageBox(sec) {
    const w = sec.offsetWidth;
    const minH = parseFloat(getComputedStyle(sec).minHeight) || sec.offsetHeight;
    return { w, h: Math.max(100, Math.round(minH)) };
  }
  async function wordToPdf(t0) {
    const [h2c, { PDFDocument }] = await Promise.all([loadH2C(), loadPdfLib()]);
    const secsEls = $$('#cvDoc section.docx');
    const out = await PDFDocument.create();
    out.setTitle(base(st.word.file.name)); out.setCreator('Toolbox PDF Converter'); out.setProducer('Toolbox');
    const scale = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
    let pages = 0;
    for (let i = 0; i < secsEls.length; i++) {
      checkCancel();
      setMsg(`⏳ Creating PDF page ${i + 1} of ${secsEls.length}…`);
      const sec = secsEls[i];
      const { w, h } = pageBox(sec);
      const canvas = await h2c(sec, { scale, backgroundColor: '#ffffff', useCORS: true, logging: false, windowWidth: Math.max(document.documentElement.clientWidth, w + 40) });
      // A section can be taller than one page (e.g. a long table): slice it into page-sized pieces.
      const sliceH = Math.round(h * (canvas.height / sec.offsetHeight));
      for (let y = 0; y < canvas.height - 2; y += sliceH) {
        const part = document.createElement('canvas');
        part.width = canvas.width; part.height = sliceH;
        const ctx = part.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, part.width, part.height);
        ctx.drawImage(canvas, 0, -y);
        if (y > 0 && isBlank(part)) { part.width = part.height = 0; continue; }
        const jpg = await new Promise((r) => part.toBlob(r, 'image/jpeg', 0.92));
        const img = await out.embedJpg(new Uint8Array(await jpg.arrayBuffer()));
        const pg = out.addPage([w * PX2PT, h * PX2PT]);
        pg.drawImage(img, { x: 0, y: 0, width: w * PX2PT, height: h * PX2PT });
        part.width = part.height = 0; pages++;
      }
      canvas.width = canvas.height = 0;
      progress((i + 1) / secsEls.length); await tick();
    }
    const blob = new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' });
    const name = base(st.word.file.name) + '.pdf';
    freeUrls(); const u = URL.createObjectURL(blob); urls.push(u);
    setMsg(`✓ PDF ready in ${secs(t0)}`);
    note.textContent = 'This PDF is an exact picture of each page. Need selectable text? Use “Print / Save as PDF” and pick “Save as PDF” as the printer.';
    result.innerHTML = `<div class="card pdf-result">
      <div class="pdf-res-head"><span class="pdf-done">✓</span><div><b>Your PDF is ready</b><span class="hint">Converted on your device in ${secs(t0)} — nothing was uploaded.</span></div></div>
      <div class="pdf-res-row"><div class="pdf-res-name"><b>${esc(name)}</b><span class="mono">${pages} page${pages > 1 ? 's' : ''} · ${fmt(blob.size)}</span></div>
        <a class="btn ghost small" href="${u}" target="_blank" rel="noopener">Preview</a><a class="btn small" href="${u}" download="${esc(name)}">Download</a></div></div>`;
    download(blob, name);
    scrollToResult();
  }
  // Selectable-text PDF via the browser’s own “Save as PDF”.
  printBtn.addEventListener('click', () => {
    const first = $('#cvDoc section.docx'); if (!first) return;
    const { w, h } = pageBox(first);
    const css = $$('#cvDocStyle style').map((s) => s.textContent).join('\n');
    const f = Object.assign(document.createElement('iframe'), { title: 'Print preview' });
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    document.body.append(f);
    const d = f.contentDocument;
    d.open();
    d.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(base(st.word.file.name))}</title><style>${css}
      @page { size: ${(w * PX2PT).toFixed(1)}pt ${(h * PX2PT).toFixed(1)}pt; margin: 0; }
      html, body { margin: 0; padding: 0; background: #fff; }
      .docx-wrapper { background: none !important; padding: 0 !important; display: block !important; }
      .docx-wrapper > section.docx { margin: 0 !important; box-shadow: none !important; break-after: page; page-break-after: always; overflow: hidden; }
      .docx-wrapper > section.docx:last-child { break-after: auto; page-break-after: auto; }
      * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    </style></head><body>${$('#cvDoc').innerHTML}</body></html>`);
    d.close();
    const go = () => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 60000); };
    Promise.race([Promise.all([...d.images].map((im) => (im.complete ? 0 : new Promise((r) => { im.onload = im.onerror = r; })))), new Promise((r) => setTimeout(r, 3000))])
      .then(() => (d.fonts?.ready || 0)).then(go);
  });

  function scrollToResult() {
    result.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest' });
  }

  setMode('img');
}
