// Link shortener ka storage.
// Vercel par: Upstash Redis (free) — env vars se khud connect ho jata hai.
// Local par (bina env ke): memory mein save hota hai (restart par mit jata hai).
import { Redis } from '@upstash/redis';

const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

let redis = null;
if (url && token) redis = new Redis({ url, token });

const memory = new Map();

export const storeReady = Boolean(redis) || !process.env.VERCEL;
export const storeMode = redis ? 'redis' : 'memory';

export async function getLink(code) {
  if (redis) return redis.hgetall(`link:${code}`);
  return memory.get(code) || null;
}

export async function setLinkIfNew(code, data) {
  if (redis) {
    const ok = await redis.hsetnx(`link:${code}`, 'url', data.url);
    if (!ok) return false;
    await redis.hset(`link:${code}`, data);
    return true;
  }
  if (memory.has(code)) return false;
  memory.set(code, { ...data });
  return true;
}

export async function incrClicks(code) {
  if (redis) return redis.hincrby(`link:${code}`, 'clicks', 1);
  const item = memory.get(code);
  if (item) item.clicks = Number(item.clicks || 0) + 1;
  return item?.clicks;
}
