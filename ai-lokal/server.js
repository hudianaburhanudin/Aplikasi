// Server kecil tanpa dependensi: menyajikan UI + meneruskan /api/* ke Ollama (menghindari masalah CORS).
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = +process.env.PORT || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const OLLAMA = (process.env.OLLAMA_HOST || 'http://127.0.0.1:11434').replace(/\/$/, '');
const PUB = join(fileURLToPath(new URL('.', import.meta.url)), 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png' };
const ALLOWED = /^\/api\/(chat|tags|pull|show|delete|version|generate)$/;

async function readBody(req, max = 100 * 1024 * 1024) {
  const parts = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > max) throw new Error('Body terlalu besar'); parts.push(c); }
  return Buffer.concat(parts);
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/api/')) {
      if (!ALLOWED.test(url.pathname)) { res.writeHead(404); return res.end('Endpoint tidak diizinkan'); }
      const ac = new AbortController();
      res.on('close', () => ac.abort());
      const hasBody = !['GET', 'HEAD'].includes(req.method);
      let up;
      try {
        up = await fetch(OLLAMA + url.pathname, {
          method: req.method,
          headers: { 'content-type': 'application/json' },
          body: hasBody ? await readBody(req) : undefined,
          signal: ac.signal,
        });
      } catch (e) {
        res.writeHead(502, { 'content-type': 'application/json' });
        return res.end(JSON.stringify({ error: `Tidak bisa terhubung ke Ollama di ${OLLAMA}. Pastikan Ollama berjalan.` }));
      }
      res.writeHead(up.status, { 'content-type': up.headers.get('content-type') || 'application/json', 'cache-control': 'no-store' });
      try { for await (const chunk of up.body) res.write(chunk); } catch {}
      return res.end();
    }
    let p = normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
    if (p === '/' || p === '\\') p = '/index.html';
    const file = join(PUB, p);
    if (!file.startsWith(PUB)) { res.writeHead(403); return res.end(); }
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch (e) {
    res.writeHead(e.code === 'ENOENT' ? 404 : 500); res.end(e.code === 'ENOENT' ? 'Tidak ditemukan' : String(e.message));
  }
}).listen(PORT, HOST, () => console.log(`AI Lokal berjalan di http://${HOST}:${PORT}  (Ollama: ${OLLAMA})`));
