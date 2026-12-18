// GET /api/ktc
// Reads KeepTradeCut's trade calculator page, pulls out its `playersArray`,
// and returns a trimmed list with both superflex and 1QB values plus weekly price history.
import { KTC_URL, getText, cached, send } from '../lib/upstream.js';

// Find `name = [ ... ]` in the page and parse the array, respecting strings.
export function extractArr(html, name) {
  const i = html.indexOf(name);
  if (i < 0) return null;
  const s = html.indexOf('[', i);
  if (s < 0) return null;
  let d = 0, q = null, bs = false;
  for (let j = s; j < html.length; j++) {
    const c = html[j];
    if (q) { if (bs) bs = false; else if (c === '\\') bs = true; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { q = c; continue; }
    if (c === '[') d++;
    else if (c === ']' && --d === 0) {
      try { return JSON.parse(html.slice(s, j + 1)); } catch { return null; }
    }
  }
  return null;
}

// Keep one point per week (plus the latest) so the payload stays small.
function trim(vals) {
  if (!vals) return null;
  const h = vals.history || [];
  return {
    v: vals.value || 0,
    r: vals.rank ?? null,
    pr: vals.positionalRank ?? null,
    h: h.filter((x, i) => i % 7 === 0 || i === h.length - 1).map(x => x.v),
    hs: h.length ? h[0].d : null,
  };
}

async function load() {
  const html = await getText(KTC_URL);
  const arr = extractArr(html, 'playersArray');
  if (!arr || !arr.length) throw new Error('KeepTradeCut page format changed: playersArray not found');
  return {
    asof: new Date().toISOString().slice(0, 10),
    players: arr.map(k => ({
      n: k.playerName,
      id: k.playerID,
      pos: k.position, // RDP = rookie draft pick
      tm: k.team || '',
      age: k.age ?? null,
      sf: trim(k.superflexValues),
      oq: trim(k.oneQBValues),
    })),
  };
}

export default async function handler(req, res) {
  try {
    const data = await cached('ktc', 6 * 3600e3, load);
    send(res, 200, data, 12 * 3600);
  } catch (e) {
    send(res, 502, { error: String(e.message || e) });
  }
}
