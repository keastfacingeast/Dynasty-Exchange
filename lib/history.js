// Daily price history for FantasyCalc values.
//
// FantasyCalc only publishes today's value and its 30-day change, so the site keeps its own
// record: one file per value setup (QB format / teams / PPR), with a [day, value] point per
// player per day. The first time a player is seen, a point 30 days earlier is added from
// FantasyCalc's 30-day trend, so history starts a month back on day one.
//
// Storage: Vercel Blob when the project has a Blob store connected (BLOB_READ_WRITE_TOKEN),
// or a local folder when HISTORY_DIR is set (for running on your own computer). With neither,
// history is off and the site falls back to the 30-day trend line.

const DAY = 86400e3;
const now = () => Date.now() + (+process.env.HISTORY_DAY_OFFSET || 0) * DAY; // offset is for testing only
export const dayNum = ms => Math.floor(ms / DAY);
export const dayStr = n => new Date(n * DAY).toISOString().slice(0, 10);

export const historyOn = () => !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.HISTORY_DIR);

/* ---------- storage ---------- */
let access = process.env.BLOB_ACCESS || null; // 'private' or 'public'; found automatically if unset

async function blobTry(fn) {
  const order = access ? [access] : ['private', 'public'];
  let last;
  for (const a of order) {
    try { const r = await fn(a); access = a; return r; }
    catch (e) { last = e; }
  }
  throw last;
}

async function readJson(path) {
  if (process.env.HISTORY_DIR) {
    const { readFile } = await import('node:fs/promises');
    try { return JSON.parse(await readFile(`${process.env.HISTORY_DIR}/${path.replace(/\//g, '_')}`, 'utf8')); }
    catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  }
  const { get } = await import('@vercel/blob');
  return blobTry(async a => {
    const r = await get(path, { access: a, useCache: false });
    if (!r) return null; // not created yet
    return JSON.parse(await new Response(r.stream).text());
  });
}

async function writeJson(path, obj) {
  const body = JSON.stringify(obj);
  if (process.env.HISTORY_DIR) {
    const { writeFile, mkdir } = await import('node:fs/promises');
    await mkdir(process.env.HISTORY_DIR, { recursive: true });
    return writeFile(`${process.env.HISTORY_DIR}/${path.replace(/\//g, '_')}`, body);
  }
  const { put } = await import('@vercel/blob');
  return blobTry(a => put(path, body, {
    access: a, addRandomSuffix: false, allowOverwrite: true, contentType: 'application/json', cacheControlMaxAge: 60,
  }));
}

/* ---------- recording ---------- */
const mem = new Map(); // key -> { t, file }

async function loadFile(key) {
  const hit = mem.get(key);
  if (hit && Date.now() - hit.t < 3600e3) return hit.file;
  const file = (await readJson(`history/${key}.json`)) || { v: 1, days: [], players: {}, picks: {} };
  mem.set(key, { t: Date.now(), file });
  return file;
}

function addPoints(store, id, v, t, today) {
  const arr = store[id] || (store[id] = []);
  if (!arr.length) arr.push([today - 30, Math.max(1, v - (t || 0))]);
  const last = arr[arr.length - 1];
  if (last[0] === today) last[1] = v; else arr.push([today, v]);
}

// Save today's values if they aren't saved yet. Returns the history file.
export async function record(key, data) {
  const today = dayNum(now());
  const file = await loadFile(key);
  if (file.days.includes(today)) return file;
  for (const p of data.players) addPoints(file.players, p.sid, p.v, p.t, today);
  for (const p of data.picks) addPoints(file.picks, p.n, p.v, p.t, today);
  file.days.push(today);
  await writeJson(`history/${key}.json`, file);
  mem.set(key, { t: Date.now(), file });
  await remember(key);
  return file;
}

/* ---------- weekly series for the page ---------- */
function valueAt(arr, day) {
  if (day <= arr[0][0]) return arr[0][1];
  for (let i = 1; i < arr.length; i++) {
    const [d1, v1] = arr[i];
    if (day <= d1) {
      const [d0, v0] = arr[i - 1];
      return Math.round(v0 + (v1 - v0) * (day - d0) / (d1 - d0));
    }
  }
  return arr[arr.length - 1][1];
}

// Weekly points ending today, back to the earliest saved point (at most two years).
export function weekly(file, data) {
  const today = dayNum(now());
  const first = Math.min(today - 28, ...Object.values(file.players).map(a => a[0][0]));
  const pts = [];
  for (let d = today; d >= first && pts.length < 105; d -= 7) pts.unshift(d);
  const out = { start: dayStr(pts[0]), since: file.days.length ? dayStr(file.days[0]) : null, players: {}, picks: {} };
  for (const p of data.players) { const a = file.players[p.sid]; if (a) out.players[p.sid] = pts.map(d => valueAt(a, d)); }
  for (const p of data.picks) { const a = file.picks[p.n]; if (a) out.picks[p.n] = pts.map(d => valueAt(a, d)); }
  return out;
}

/* ---------- list of value setups to snapshot daily ---------- */
let known = null;
async function remember(key) {
  if (!known) known = new Set((await readJson('history/configs.json')) || []);
  if (known.has(key)) return;
  known.add(key);
  await writeJson('history/configs.json', [...known]);
}
export async function configs() {
  const saved = (await readJson('history/configs.json')) || [];
  return [...new Set(['2-12-1', '1-12-1', ...saved])];
}
