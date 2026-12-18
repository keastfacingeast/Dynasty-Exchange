// GET /api/values?qbs=2&teams=12&ppr=1
// Dynasty trade values from FantasyCalc's public API, matched to Sleeper player IDs.
// FantasyCalc doesn't send browser (CORS) headers, so the page asks this function instead.
//
// Values are rescaled so the top player is 9,999, the same scale the page's ratings and
// trade grades were built on.
import { getJson, cached, send, query } from '../lib/upstream.js';
import { historyOn, record, weekly } from '../lib/history.js';

const FC = process.env.FC_BASE || 'https://api.fantasycalc.com';
const ORD = { 1: '1st', 2: '2nd', 3: '3rd', 4: '4th', 5: '5th' };

export async function load(qbs, teams, ppr) {
  const raw = await getJson(`${FC}/values/current?isDynasty=true&numQbs=${qbs}&numTeams=${teams}&ppr=${ppr}`);
  if (!Array.isArray(raw) || !raw.length) throw new Error('FantasyCalc returned no values');
  const top = Math.max(...raw.map(x => x.value || 0)) || 1;
  const k = 9999 / top;
  const sc = v => Math.round((v || 0) * k);

  const players = [];
  const pickRaw = {}; // "2027|1|Early" -> {v,t}
  for (const x of raw) {
    const p = x.player || {};
    if (p.position === 'PICK') {
      // "2027 1st (Early)" or "2028 1st"
      const m = /^(\d{4}) (\d)\w\w(?: \((Early|Mid|Late)\))?$/.exec(p.name || '');
      if (m) pickRaw[`${m[1]}|${m[2]}|${m[3] || ''}`] = { v: sc(x.value), t: sc(x.trend30Day) };
      continue;
    }
    if (!p.sleeperId) continue;
    players.push({
      sid: p.sleeperId, n: p.name, pos: p.position, tm: p.maybeTeam || 'FA', age: p.maybeAge ?? null,
      v: sc(x.value), t: sc(x.trend30Day), r: x.overallRank ?? null, pr: x.positionRank ?? null,
    });
  }

  // The page wants Early/Mid/Late picks for every season and round. FantasyCalc lists tiers
  // only for next year's draft, so later years borrow next year's tier-to-base ratio.
  const seasons = [...new Set(Object.keys(pickRaw).map(s => s.split('|')[0]))].sort();
  const picks = [];
  for (const s of seasons) {
    for (let r = 1; r <= 5; r++) {
      const base = pickRaw[`${s}|${r}|`] || pickRaw[`${s}|${r}|Mid`];
      if (!base) continue;
      for (const tier of ['Early', 'Mid', 'Late']) {
        let p = pickRaw[`${s}|${r}|${tier}`];
        if (!p) {
          const ref = seasons.find(y => pickRaw[`${y}|${r}|${tier}`] && pickRaw[`${y}|${r}|`]);
          const ratio = ref ? pickRaw[`${ref}|${r}|${tier}`].v / pickRaw[`${ref}|${r}|`].v
            : { Early: 1.1, Mid: 1, Late: 0.9 }[tier];
          p = { v: Math.round(base.v * ratio), t: Math.round(base.t * ratio) };
        }
        picks.push({ n: `${s} ${tier} ${ORD[r]}`, v: p.v, t: p.t });
      }
    }
  }
  return { asof: new Date().toISOString().slice(0, 10), source: 'FantasyCalc', players, picks };
}

export const keyOf = (qbs, teams, ppr) => `${qbs}-${teams}-${ppr}`;

export default async function handler(req, res) {
  const q = query(req);
  const qbs = q.get('qbs') === '1' ? 1 : 2;
  const teams = Math.max(6, Math.min(32, parseInt(q.get('teams'), 10) || 12));
  const ppr = ['0', '0.5', '1'].includes(q.get('ppr')) ? q.get('ppr') : '1';
  let data;
  try {
    data = await cached(`fc-${qbs}-${teams}-${ppr}`, 3 * 3600e3, () => load(qbs, teams, ppr));
  } catch (e) {
    return send(res, 502, { error: String(e.message || e) });
  }
  // Save today's values and attach the saved history. If storage isn't set up or fails,
  // the page still works from FantasyCalc's 30-day trend.
  let hist = null, histNote = historyOn() ? null : 'History storage is not connected.';
  if (historyOn()) {
    try { hist = weekly(await record(keyOf(qbs, teams, ppr), data), data); }
    catch (e) { histNote = 'History storage error: ' + String(e.message || e); }
  }
  send(res, 200, { ...data, hist, histNote }, 3600);
}
