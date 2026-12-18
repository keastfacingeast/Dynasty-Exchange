// GET /api/ktc
// Pulls KeepTradeCut's dynasty player pool and price histories and returns a trimmed list with
// both superflex and 1QB values plus weekly price history.
//
// Since Dec 18 2026 KTC no longer puts the players in the page itself. The page loads:
//   /dynasty-rankings/player-pool  -> players with current values (no history)
//   /dynasty-rankings/histories    -> daily histories, each point a string "YYMMDD" + value
// If those ever stop answering, this falls back to the old method of reading `playersArray`
// out of the trade calculator page.
import { KTC_URL, getText, cached, send } from '../lib/upstream.js';

const KTC = process.env.KTC_BASE || 'https://keeptradecut.com';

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

// "2607035613" -> { d: "2026-07-03", v: 5613 }
const decode = s => ({ d: `20${s.slice(0, 2)}-${s.slice(2, 4)}-${s.slice(4, 6)}`, v: +s.slice(6) });

// Keep one point per week (plus the latest) so the payload stays small.
function trim(vals, hist) {
  if (!vals) return null;
  const h = hist || vals.history || [];
  return {
    v: vals.value || 0,
    r: vals.rank ?? null,
    pr: vals.positionalRank ?? null,
    h: h.filter((x, i) => i % 7 === 0 || i === h.length - 1).map(x => x.v),
    hs: h.length ? h[0].d : null,
  };
}

const shape = (k, sfHist, oqHist) => ({
  n: k.playerName,
  id: k.playerID,
  pos: k.position, // RDP = rookie draft pick
  tm: k.team || '',
  age: k.age ?? null,
  sf: trim(k.superflexValues, sfHist),
  oq: trim(k.oneQBValues, oqHist),
});

// Current method: player pool + histories files.
async function loadPool() {
  const [poolText, histText] = await Promise.all([
    getText(`${KTC}/dynasty-rankings/player-pool`, 30000),
    getText(`${KTC}/dynasty-rankings/histories`, 30000).catch(() => null),
  ]);
  const pool = JSON.parse(poolText);
  if (!Array.isArray(pool) || !pool.length) throw new Error('KTC player pool came back empty');
  const hist = {};
  if (histText) {
    try {
      for (const x of JSON.parse(histText)) {
        hist[x.playerID] = {
          sf: (x.superflex?.valueHistory || []).map(decode),
          oq: (x.oneQB?.valueHistory || []).map(decode),
        };
      }
    } catch { /* no histories: charts stay flat, values still work */ }
  }
  return pool.map(k => {
    const h = hist[k.playerID];
    return shape(k, h && h.sf.length ? h.sf : null, h && h.oq.length ? h.oq : null);
  });
}

// Old method: playersArray inside the trade calculator page.
async function loadPage() {
  const arr = extractArr(await getText(KTC_URL), 'playersArray');
  if (!arr || !arr.length) throw new Error('playersArray not found in the page');
  return arr.map(k => shape(k));
}

async function load() {
  let players, first;
  try { players = await loadPool(); }
  catch (e) { first = e; }
  if (!players) {
    try { players = await loadPage(); }
    catch (e) { throw new Error(`KeepTradeCut data not found (${first.message}; ${e.message})`); }
  }
  return { asof: new Date().toISOString().slice(0, 10), players };
}

export default async function handler(req, res) {
  try {
    const data = await cached('ktc', 6 * 3600e3, load);
    send(res, 200, data, 12 * 3600);
  } catch (e) {
    send(res, 502, { error: String(e.message || e) });
  }
}
