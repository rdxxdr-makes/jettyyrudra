import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { createRequire } from 'node:module';
const types = {
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.js': 'text/javascript',
  '.webmanifest': 'application/manifest+json',
  '.html': 'text/html',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.txt': 'text/plain',
};
const headers = createRequire(import.meta.url)('../vercel.json').headers[0].headers;
const base = resolve(process.argv.includes('--dist') ? 'dist' : 'public');
const port = Number(process.env.PORT || 3000);
createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const file = resolve(base, '.' + (pathname === '/' ? '/index.html' : decodeURIComponent(pathname)));
    if (!file.startsWith(base + sep) || !types[extname(file)]) throw Error();
    const body = await readFile(file);
    for (const h of headers) res.setHeader(h.key, h.value);
    res.writeHead(200, { 'Content-Type': types[extname(file)], 'Cache-Control': 'no-cache' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log('Jetping at http://127.0.0.1:' + port));
