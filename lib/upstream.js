// Shared helpers for the serverless functions.
// Upstream addresses can be overridden with environment variables (handy for testing).
export const SLEEPER = process.env.SLEEPER_BASE || 'https://api.sleeper.app/v1';
export const KTC_URL = process.env.KTC_URL || 'https://keeptradecut.com/trade-calculator?format=2';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

export async function getText(url, timeoutMs = 25000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: '*/*' }, signal: ctl.signal });
    if (!r.ok) throw new Error(`${url} answered ${r.status}`);
    return await r.text();
  } finally {
    clearTimeout(timer);
  }
}

export const getJson = async url => JSON.parse(await getText(url));

// Small in-memory cache: survives between requests while the function instance stays warm.
const mem = new Map();
export async function cached(key, ttlMs, fn) {
  const hit = mem.get(key);
  if (hit && Date.now() - hit.t < ttlMs) return hit.v;
  const v = await fn();
  mem.set(key, { t: Date.now(), v });
  return v;
}

// Send JSON with CDN caching headers (Vercel's edge cache honours s-maxage).
export function send(res, status, body, cdnSeconds = 0) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader(
    'Cache-Control',
    cdnSeconds ? `public, max-age=300, s-maxage=${cdnSeconds}, stale-while-revalidate=${cdnSeconds * 2}` : 'no-store'
  );
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

export const query = req => new URL(req.url, 'http://local').searchParams;
