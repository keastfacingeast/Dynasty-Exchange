// GET /api/stats?season=2026
// Season totals from Sleeper, trimmed to the columns the page uses:
// [games, PPR points, targets, carries, snaps, team snaps, receptions, rush yds, rec yds, pass yds]
import { SLEEPER, getJson, cached, send, query } from '../lib/upstream.js';

async function load(season) {
  const all = await getJson(`${SLEEPER}/stats/nfl/regular/${season}`);
  const out = {};
  for (const [id, s] of Object.entries(all || {})) {
    if (!s || !s.gp) continue;
    out[id] = [s.gp, +(s.pts_ppr || 0).toFixed(1), s.rec_tgt || 0, s.rush_att || 0, s.off_snp || 0,
      s.tm_off_snp || 0, s.rec || 0, s.rush_yd || 0, s.rec_yd || 0, s.pass_yd || 0];
  }
  return { season, stats: out };
}

export default async function handler(req, res) {
  const season = query(req).get('season') || '';
  if (!/^20\d\d$/.test(season)) return send(res, 400, { error: 'season must be a year like 2026' });
  try {
    send(res, 200, await cached('stats-' + season, 3 * 3600e3, () => load(season)), 6 * 3600);
  } catch (e) {
    send(res, 502, { error: String(e.message || e) });
  }
}
