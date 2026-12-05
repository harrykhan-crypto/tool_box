// Tool 3 — Invoice PDF Generator (pdfkit)
import PDFDocument from 'pdfkit';
import { allowMethods, getBody } from '../lib/http.js';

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
  if (!items.length) return res.status(400).json({ error: 'Kam az kam ek item daalo' });

  const currency = CURRENCIES[b.currency] !== undefined ? b.currency : 'PKR';
  const subtotal = items.reduce((s, i) => s + i.qty * i.rate, 0);
  const discount = Math.max(0, Number(b.discount) || 0);
  const taxPercent = Math.max(0, Number(b.taxPercent) || 0);
  const tax = ((subtotal - discount) * taxPercent) / 100;
  const total = subtotal - discount + tax;

  const doc = new PDFDocument({ size: 'A4', margin: 50 });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const done = new Promise((r) => doc.on('end', r));

  const accent = /^#[0-9a-f]{6}$/i.test(b.color || '') ? b.color : '#4f46e5';
  const L = 50, R = 545, W = R - L;

  // Header
  doc.rect(0, 0, 595.28, 110).fill(accent);
  doc.fillColor('#fff').font('Helvetica-Bold').fontSize(28).text('INVOICE', L, 38);
  doc.font('Helvetica').fontSize(10)
    .text(`# ${clean(b.invoiceNo, 40) || '001'}`, L, 40, { width: W, align: 'right' })
    .text(`Date: ${clean(b.date, 30) || new Date().toISOString().slice(0, 10)}`, { width: W, align: 'right' });
  if (b.dueDate) doc.text(`Due: ${clean(b.dueDate, 30)}`, { width: W, align: 'right' });

  // From / To
  const top = 135;
  doc.fillColor('#6b7280').fontSize(9).font('Helvetica-Bold').text('FROM', L, top).text('BILL TO', 310, top);
  doc.fillColor('#111827').font('Helvetica').fontSize(10)
    .text(clean(b.from) || '-', L, top + 15, { width: 230 })
    .text(clean(b.to) || '-', 310, top + 15, { width: 235 });

  // Items table
  let y = Math.max(doc.y, top + 70) + 25;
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
    const h = Math.max(doc.heightOfString(i.desc || '-', { width: 260 }), 12);
    if (y + h > 720) { doc.addPage(); y = 60; }
    doc.text(i.desc || '-', col.desc, y, { width: 260 })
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
    doc.fillColor('#374151').font('Helvetica').fontSize(10).text(clean(b.notes, 1500), L, y + 14, { width: W });
  }

  doc.page.margins.bottom = 0; // footer margin ke andar likhne se naya page na bane
  doc.fillColor('#9ca3af').fontSize(8).text('Generated with Toolbox', L, 800, { width: W, align: 'center', lineBreak: false });
  doc.end();
  await done;

  const pdf = Buffer.concat(chunks);
  const filename = `invoice-${clean(b.invoiceNo, 40).replace(/[^\w-]/g, '') || '001'}.pdf`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.status(200).send(pdf);
}
