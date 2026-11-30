// Entry point for local use, containers and Vercel (Node backend preset).
// Serves static files from public/ and hands everything else to the handler.

import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { createHandler } from './src/app.js';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' };
const handler = createHandler();

async function serveStatic(pathname, res) {
  const type = TYPES[extname(pathname)];
  if (!type || pathname.includes('..')) return false;
  try {
    const body = await readFile(new URL('./public' + pathname, import.meta.url));
    res.writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' });
    res.end(body);
    return true;
  } catch {
    return false;
  }
}

const port = Number(process.env.PORT || 3000);
http.createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  if (await serveStatic(pathname, res)) return;
  await handler(req, res);
}).listen(port, '0.0.0.0', () => console.log(`PlayZone listening on http://localhost:${port}`));
