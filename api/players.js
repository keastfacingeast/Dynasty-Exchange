// GET /api/players
// Sleeper's full player file is ~5 MB and Sleeper asks apps to pull it at most once a day.
// This keeps only offensive skill players: id -> [name, pos, team, age, yearsExp, injury].
import { SLEEPER, getJson, cached, send } from '../lib/upstream.js';

const KEEP = new Set(['QB', 'RB', 'WR', 'TE']);

async function load() {
  const all = await getJson(`${SLEEPER}/players/nfl`);
  const out = {};
  for (const [id, p] of Object.entries(all || {})) {
    if (!p || !KEEP.has(p.position)) continue;
    const name = p.full_name || [p.first_name, p.last_name].filter(Boolean).join(' ');
    if (!name) continue;
    out[id] = [name, p.position, p.team || 'FA', p.age ?? null, p.years_exp ?? null, p.injury_status || ''];
  }
  return { asof: new Date().toISOString().slice(0, 10), players: out };
}

export default async function handler(req, res) {
  try {
    send(res, 200, await cached('players', 12 * 3600e3, load), 24 * 3600);
  } catch (e) {
    send(res, 502, { error: String(e.message || e) });
  }
}
