// Link shortener storage.
// On Vercel: Upstash Redis (free). It connects by itself from the environment variables that
// Vercel adds when the database is connected to the project.
// Locally (no env vars): links are kept in memory (lost on restart).
import { Redis } from '@upstash/redis';

// Vercel's Upstash integration names the variables KV_REST_API_URL / KV_REST_API_TOKEN by default,
// Upstash itself uses UPSTASH_REDIS_REST_URL / _TOKEN, and a custom prefix (e.g. STORAGE_KV_REST_API_URL)
// can be chosen when connecting. Accept all of them.
function findCredentials(env = process.env) {
  const pairs = [
    ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'],
    ['KV_REST_API_URL', 'KV_REST_API_TOKEN'],
  ];
  for (const [u, t] of pairs) if (env[u] && env[t]) return { url: env[u], token: env[t], from: u };
  for (const key of Object.keys(env).sort()) {
    const m = key.match(/^(.*?)(KV_REST_API_URL|REDIS_REST_URL)$/);
    if (!m || !/^https:\/\//.test(env[key] || '')) continue;
    const tokenKey = m[1] + m[2].replace(/URL$/, 'TOKEN');
    if (env[tokenKey]) return { url: env[key], token: env[tokenKey], from: key };
  }
  return null;
}

const creds = findCredentials();
const redis = creds ? new Redis({ url: creds.url.trim(), token: creds.token.trim() }) : null;
const memory = new Map();

export const storeReady = Boolean(redis) || !process.env.VERCEL;
export const storeMode = redis ? 'redis' : 'memory';
export const storeSource = creds?.from || null;

// Quick round-trip to prove the database answers (used by the health check).
export async function pingStore() {
  if (!redis) return storeReady;
  return (await redis.ping()) === 'PONG';
}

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
