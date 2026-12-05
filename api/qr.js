// Tool 5 (part) — QR code PNG. Bina database ke bhi kaam karta hai.
// Use: /api/qr?text=https://example.com&size=400
import QRCode from 'qrcode';
import { allowMethods } from '../lib/http.js';

export default async function handler(req, res) {
  if (!allowMethods(req, res, ['GET'])) return;
  const text = String(req.query.text || '').slice(0, 2000);
  if (!text) return res.status(400).json({ error: 'Add some text or a link, e.g. ?text=https://example.com' });
  const size = Math.min(Math.max(Number(req.query.size) || 400, 100), 1000);
  let png;
  try { png = await QRCode.toBuffer(text, { width: size, margin: 2, errorCorrectionLevel: 'M' }); } catch {
    return res.status(400).json({ error: 'This text is too long for a QR code. Try a shorter link.' });
  }
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
  res.status(200).send(png);
}
