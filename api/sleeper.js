// GET /api/sleeper?path=/league/123/rosters
// Backup route for Sleeper's league API. The page calls Sleeper directly first;
// it only comes here if the browser call fails. Only read-only league/draft paths are allowed.
import { SLEEPER, getText, send, query } from '../lib/upstream.js';

const OK = /^\/(league\/\d{6,25}(\/(users|rosters|traded_picks|drafts|matchups\/\d{1,2}|transactions\/\d{1,2}))?|draft\/\d{6,25}(\/picks)?)$/;

export default async function handler(req, res) {
  const path = query(req).get('path') || '';
  if (!OK.test(path)) return send(res, 400, { error: 'path not allowed' });
  try {
    send(res, 200, await getText(SLEEPER + path), 300);
  } catch (e) {
    send(res, 502, { error: String(e.message || e) });
  }
}
