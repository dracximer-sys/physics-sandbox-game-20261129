// GRAVITY YARD — a tiny static file server for local play-testing.
// Serves game/ at the server root (http://localhost:8080 by default),
// standard library only, no dependencies. Usage: `node serve.ts`
// (or `PORT=9000 node serve.ts` for another port).

import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), 'game');
const port = Number(process.env.PORT) || 8080;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  const file = normalize(join(root, rel));
  if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('404 — no such file in game/\n');
    return;
  }
  res.writeHead(200, {
    'content-type': MIME[extname(file)] || 'application/octet-stream',
  });
  res.end(readFileSync(file));
});

server.listen(port, () => {
  console.log(`GRAVITY YARD at http://localhost:${port}`);
  console.log(`  cover:    http://localhost:${port}/?shot=cover&seed=7`);
  console.log(`  collapse: http://localhost:${port}/?shot=collapse&seed=7`);
  console.log(`  vehicle:  http://localhost:${port}/?shot=vehicle&seed=7`);
  console.log(`  build:    http://localhost:${port}/?shot=build&seed=7`);
});
