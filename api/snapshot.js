// GET /api/snapshot
// Run once a day by Vercel Cron (see vercel.json) so price history keeps growing even on days
// nobody opens the site. Saves today's FantasyCalc values for every value setup the site has
// been asked for.
import { send } from '../lib/upstream.js';
import { historyOn, record, configs } from '../lib/history.js';
import { load } from './values.js';

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) return send(res, 401, { error: 'unauthorized' });
  if (!historyOn()) return send(res, 200, { saved: [], note: 'History storage is not connected.' });
  const saved = [], failed = [];
  for (const key of await configs()) {
    const [qbs, teams, ppr] = key.split('-');
    try { await record(key, await load(+qbs, +teams, ppr)); saved.push(key); }
    catch (e) { failed.push({ key, error: String(e.message || e) }); }
  }
  send(res, failed.length && !saved.length ? 502 : 200, { saved, failed });
}
