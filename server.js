// Local test server: `npm start`, then open http://localhost:3000
// Serves public/ and runs the same /api handlers Vercel runs.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const types = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const routes = ['values', 'players', 'stats', 'sleeper', 'snapshot'];

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  const m = url.pathname.match(/^\/api\/([a-z]+)$/);
  if (m && routes.includes(m[1])) {
    const mod = await import(`./api/${m[1]}.js`);
    return mod.default(req, res);
  }
  let p = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
  if (p.endsWith('/')) p += 'index.html';
  try {
    const body = await readFile(join(root, 'public', p));
    res.writeHead(200, { 'Content-Type': types[extname(p)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404); res.end('Not found');
  }
}).listen(process.env.PORT || 3000, () => console.log(`The Dynasty Exchange on http://localhost:${process.env.PORT || 3000}`));
