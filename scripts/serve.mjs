// Serve the built page (web/dist, or another folder) on this machine only, compressed: for a last look before it goes out.
//   node scripts/serve.mjs [port, 4462] [folder]
import { createServer } from 'node:http';
import { readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants } from 'node:zlib';

const root = process.argv[3] ? resolve(process.argv[3]) + '/' : fileURLToPath(new URL('../web/dist/', import.meta.url)), port = +(process.argv[2] ?? 4462), kept = new Map();
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.pack': 'application/octet-stream' };
createServer((q, r) => {
  let path; try { path = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch { r.writeHead(400).end(); return; }
  if (q.method !== 'GET' && q.method !== 'HEAD') { r.writeHead(405, { Allow: 'GET, HEAD' }).end(); return; }
  const file = join(root, normalize(path.endsWith('/') ? path + 'index.html' : path)); if (!file.startsWith(root)) { r.writeHead(403).end(); return; }
  let s; try { s = statSync(file); if (!s.isFile()) throw 0; } catch { r.writeHead(404, { 'Content-Type': 'text/plain' }).end('not here'); return; }
  const ext = extname(file), tag = `"${s.size.toString(36)}-${Math.round(s.mtimeMs).toString(36)}"`, head = { 'Content-Type': TYPES[ext] ?? 'application/octet-stream', ETag: tag, 'Cache-Control': /\/assets\//.test(path) ? 'public, max-age=31536000, immutable' : 'no-cache', 'X-Content-Type-Options': 'nosniff' };
  if (q.headers['if-none-match'] === tag) { r.writeHead(304, head).end(); return; }
  let body = null; const squeeze = /\bbr\b/.test(q.headers['accept-encoding'] ?? '') && ['.html', '.js', '.css', '.json', '.svg'].includes(ext);
  if (squeeze) { if (kept.get(file)?.tag !== tag) kept.set(file, { tag, body: brotliCompressSync(readFileSync(file), { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }) }); body = kept.get(file).body; head['Content-Encoding'] = 'br'; head.Vary = 'Accept-Encoding'; } else body = readFileSync(file);
  head['Content-Length'] = body.length; r.writeHead(200, head); r.end(q.method === 'HEAD' ? undefined : body);
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/`));
