// Tool 3 — Invoice PDF Generator (pdfkit)
import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';
import { allowMethods, getBody } from '../lib/http.js';

// ---------- Fonts ----------
// Helvetica (built into PDF) only knows Western European letters. Urdu/Arabic text is drawn with
// Noto Naskh Arabic, and other symbols (✓, Greek, Cyrillic, ₹ …) with DejaVu Sans, so nothing turns into garbage.
const FONT_DIR = path.join(process.cwd(), 'fonts');
const FONT_FILES = {
  ar: 'NotoNaskhArabic-Regular.woff', arB: 'NotoNaskhArabic-Bold.woff',
  uni: 'DejaVuSans.ttf', uniB: 'DejaVuSans-Bold.ttf',
};
const fontBytes = {};
const loadFont = (k) => (fontBytes[k] ||= fs.readFileSync(path.join(FONT_DIR, FONT_FILES[k])));
const WINANSI_EXTRA = new Set([...'€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ']);
const isLatin = (c) => { const n = c.codePointAt(0); return (n >= 0x20 && n <= 0x7e) || (n >= 0xa0 && n <= 0xff) || WINANSI_EXTRA.has(c) || c === '\n'; };
const isArabic = (c) => /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(c);
const isNeutral = (c) => /[\s\d.,:;!?()\-\/'"#%&*+=]/.test(c);
const glyphs = {};
const hasGlyph = (k, c) => {
  glyphs[k] ||= new PDFDocument({ autoFirstPage: false }).font(loadFont(k))._font.font;
  return glyphs[k].hasGlyphForCodePoint(c.codePointAt(0));
};
// Split text into runs that each use one font. Spaces/digits/punctuation stick to the run before them,
// so an Urdu phrase stays one right-to-left run. Characters no font has (e.g. emoji) are dropped.
function runs(text) {
  const out = [];
  for (const c of text) {
    let k = isArabic(c) ? 'ar' : isLatin(c) ? 'lat' : 'uni';
    if (k === 'uni' && !hasGlyph('uni', c)) continue;
    const last = out[out.length - 1];
    // Neutral characters (space, digits, punctuation) join the run before them if its font can draw them.
    const joins = last && isNeutral(c) && (last.k === 'lat' || (last.k === 'ar' && (/\s/.test(c) || hasGlyph('ar', c))));
    if (last && (last.k === k || joins)) last.t += c;
    else out.push({ k, t: c });
  }
  // pdfkit drops the last space of a right-to-left line, gluing the last two Urdu words together.
  // Give each Urdu line a sacrificial trailing space, and hand real trailing spaces to the next run.
  for (let i = 0; i < out.length; i++) {
    const r = out[i];
    if (r.k !== 'ar') continue;
    const tail = r.t.match(/[ \t]*$/)[0];
    r.t = r.t.slice(0, r.t.length - tail.length).replace(/[ \t]*\n/g, ' \n') + ' ';
    if (tail && out[i + 1]) out[i + 1].t = tail + out[i + 1].t;
  }
  return out;
}
function setupFonts(doc) {
  const used = new Set();
  return function put(text, x, y, opts = {}, bold = false) {
    const list = runs(String(text ?? ''));
    const fontFor = (k) => {
      if (k === 'lat') return bold ? 'Helvetica-Bold' : 'Helvetica';
      const key = bold ? k + 'B' : k;
      if (!used.has(key)) { doc.registerFont(key, loadFont(key)); used.add(key); }
      return key;
    };
    if (!list.length) list.push({ k: 'lat', t: '' });
    list.forEach((r, i) => {
      doc.font(fontFor(r.k));
      const o = { ...opts, continued: i < list.length - 1 };
      if (i === 0 && x !== undefined) doc.text(r.t, x, y, o); else doc.text(r.t, o);
    });
    return doc;
  };
}
// Height of a (possibly mixed-script) text block — measured with the tallest font it uses.
function heightOf(doc, put, text, opts) {
  const list = runs(String(text ?? ''));
  const k = list.some((r) => r.k === 'ar') ? 'ar' : list.some((r) => r.k === 'uni') ? 'uni' : 'lat';
  const plain = list.map((r) => r.t).join('');
  if (k === 'lat') return doc.font('Helvetica').heightOfString(plain || '-', opts);
  put('', undefined, undefined, {}); // make sure fonts are registered
  doc.font(k === 'ar' ? (doc.registerFont('ar', loadFont('ar')), 'ar') : (doc.registerFont('uni', loadFont('uni')), 'uni'));
  return doc.heightOfString(plain || '-', opts) * 1.05;
}

const CURRENCIES = { PKR: 'Rs. ', USD: '$', EUR: '€', GBP: '£', AED: 'AED ', SAR: 'SAR ' };

const money = (n, cur) =>
  (CURRENCIES[cur] ?? cur + ' ') +
  Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const clean = (v, max = 500) => String(v ?? '').slice(0, max);

export default async function handler(req, res) {
  if (!allowMethods(req, res, ['POST'])) return;
  const b = getBody(req);

  const items = (Array.isArray(b.items) ? b.items : [])
    .slice(0, 50)
    .map((i) => ({ desc: clean(i.desc, 200), qty: Number(i.qty) || 0, rate: Number(i.rate) || 0 }))
    .filter((i) => i.desc || i.qty || i.rate);
  if (!items.length) return res.status(400).json({ error: 'Add at least one item' });

  const currency = CURRENCIES[b.currency] !== undefined ? b.currency : 'PKR';
  const subtotal = items.reduce((s, i) => s + i.qty * i.rate, 0);
  const discount = Math.max(0, Number(b.discount) || 0);
  const taxPercent = Math.max(0, Number(b.taxPercent) || 0);
  const tax = ((subtotal - discount) * taxPercent) / 100;
  const total = subtotal - discount + tax;

  const doc = new PDFDocument({ size: 'A4', margin: 50 });
  const put = setupFonts(doc);
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const done = new Promise((r) => doc.on('end', r));

  const accent = /^#[0-9a-f]{6}$/i.test(b.color || '') ? b.color : '#4f46e5';
  const L = 50, R = 545, W = R - L;

  // Header
  doc.rect(0, 0, 595.28, 110).fill(accent);
  doc.fillColor('#fff').font('Helvetica-Bold').fontSize(28).text('INVOICE', L, 38);
  doc.fontSize(10);
  put(`# ${clean(b.invoiceNo, 40) || '001'}`, L, 40, { width: W, align: 'right' });
  put(`Date: ${clean(b.date, 30) || new Date().toISOString().slice(0, 10)}`, L, doc.y, { width: W, align: 'right' });
  if (b.dueDate) put(`Due: ${clean(b.dueDate, 30)}`, L, doc.y, { width: W, align: 'right' });

  // From / To
  const top = 135;
  doc.fillColor('#6b7280').fontSize(9).font('Helvetica-Bold').text('FROM', L, top).text('BILL TO', 310, top);
  doc.fillColor('#111827').fontSize(10);
  put(clean(b.from) || '-', L, top + 15, { width: 230 });
  const fromBottom = doc.y;
  put(clean(b.to) || '-', 310, top + 15, { width: 235 });
  const toBottom = doc.y;

  // Items table — starts below whichever address block is longer
  let y = Math.max(fromBottom, toBottom, top + 70) + 25;
  const col = { desc: L + 10, qty: 330, rate: 390, amt: 470 };
  doc.rect(L, y, W, 24).fill('#f3f4f6');
  doc.fillColor('#374151').font('Helvetica-Bold').fontSize(9)
    .text('DESCRIPTION', col.desc, y + 8)
    .text('QTY', col.qty, y + 8, { width: 50, align: 'right' })
    .text('RATE', col.rate, y + 8, { width: 70, align: 'right' })
    .text('AMOUNT', col.amt, y + 8, { width: 65, align: 'right' });
  y += 32;

  doc.font('Helvetica').fontSize(10).fillColor('#111827');
  for (const i of items) {
    const h = Math.max(heightOf(doc, put, i.desc || '-', { width: 260 }), 12);
    if (y + h > 720) { doc.addPage(); y = 60; }
    put(i.desc || '-', col.desc, y, { width: 260 });
    doc.font('Helvetica')
      .text(String(i.qty), col.qty, y, { width: 50, align: 'right' })
      .text(money(i.rate, currency), col.rate, y, { width: 70, align: 'right' })
      .text(money(i.qty * i.rate, currency), col.amt - 20, y, { width: 85, align: 'right' });
    y += h + 10;
    doc.moveTo(L, y - 5).lineTo(R, y - 5).strokeColor('#e5e7eb').lineWidth(0.5).stroke();
  }

  // Totals
  if (y > 640) { doc.addPage(); y = 60; }
  y += 10;
  const line = (label, value, bold) => {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 12 : 10).fillColor('#111827')
      .text(label, 330, y, { width: 110, align: 'right' })
      .text(value, 440, y, { width: 105, align: 'right' });
    y += bold ? 22 : 18;
  };
  line('Subtotal', money(subtotal, currency));
  if (discount) line('Discount', '- ' + money(discount, currency));
  if (taxPercent) line(`Tax (${taxPercent}%)`, money(tax, currency));
  doc.rect(330, y - 2, 215, 1).fill(accent); y += 6;
  line('TOTAL', money(total, currency), true);

  if (b.notes) {
    y += 20;
    doc.fillColor('#6b7280').font('Helvetica-Bold').fontSize(9).text('NOTES', L, y);
    doc.fillColor('#374151').fontSize(10);
    put(clean(b.notes, 1500), L, y + 14, { width: W });
  }

  doc.page.margins.bottom = 0; // footer margin ke andar likhne se naya page na bane
  doc.fillColor('#9ca3af').font('Helvetica').fontSize(8).text('Generated with Toolbox', L, 800, { width: W, align: 'center', lineBreak: false });
  doc.end();
  await done;

  const pdf = Buffer.concat(chunks);
  const filename = `invoice-${clean(b.invoiceNo, 40).replace(/[^\w-]/g, '') || '001'}.pdf`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200).send(pdf);
}
