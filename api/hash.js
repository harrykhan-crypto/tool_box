// Tool 1 (Dev Toolbox) — hash generator. Node ka crypto module use hota hai.
import crypto from 'node:crypto';
import { allowMethods, getBody } from '../lib/http.js';

const ALGOS = ['md5', 'sha1', 'sha256', 'sha512'];

export default function handler(req, res) {
  if (!allowMethods(req, res, ['POST'])) return;
  const { text } = getBody(req);
  if (typeof text !== 'string') {
    return res.status(400).json({ error: '"text" field required hai' });
  }
  if (text.length > 1_000_000) {
    return res.status(413).json({ error: 'Text bohat lamba hai (max 1MB)' });
  }
  const result = {};
  for (const algo of ALGOS) {
    result[algo] = crypto.createHash(algo).update(text, 'utf8').digest('hex');
  }
  res.status(200).json(result);
}
