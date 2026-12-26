// Server kecil tanpa dependensi: menyajikan UI + meneruskan /api/* ke Ollama (menghindari masalah CORS).
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setRoot, getRoot, runTool, browse, saveBinary, libList, libFile } from './fs-tools.js';

const VERSION = '3.6';
const PORT = +process.env.PORT || 3000;
const HOST = process.env.HOST || '127.0.0.1';
const OLLAMA = (process.env.OLLAMA_HOST || 'http://127.0.0.1:11434').replace(/\/$/, '');
const PUB = join(fileURLToPath(new URL('.', import.meta.url)), 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.wasm': 'application/wasm' };
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
const decodeEnt = t => t.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&nbsp;/g, ' ');
const stripTags = h => decodeEnt(h.replace(/<(script|style|noscript|svg|nav|footer|header)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const isPublicHttp = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) && !/^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[)/i.test(x.hostname) && x.hostname.includes('.'); } catch { return false; } };

// Parse halaman hasil DuckDuckGo versi HTML.
export function parseDDG(html) {
  const out = [];
  const re = /<a[^>]+class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>([\s\S]*?)(?=<a[^>]+class="[^"]*result__a|$)/g;
  let m;
  while ((m = re.exec(html))) {
    let url = decodeEnt(m[1]);
    const u = url.match(/[?&]uddg=([^&]+)/); if (u) url = decodeURIComponent(u[1]);
    if (url.startsWith('//')) url = 'https:' + url;
    const sn = m[3].match(/class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/(?:a|td|div)>/);
    if (/duckduckgo\.com\/y\.js/.test(url) || !isPublicHttp(url)) continue;
    out.push({ title: stripTags(m[2]), url, snippet: sn ? stripTags(sn[1]) : '' });
  }
  return out;
}
async function webSearch(q) {
  const r = await fetch('https://html.duckduckgo.com/html/?q=' + encodeURIComponent(q), { headers: { 'user-agent': UA, 'accept-language': 'id,en;q=0.8' }, signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error('Pencarian gagal (HTTP ' + r.status + ')');
  const results = parseDDG(await r.text()).slice(0, 5);
  await Promise.all(results.slice(0, 3).map(async x => {
    try {
      const p = await fetch(x.url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(6000), redirect: 'follow' });
      if (p.ok && /text\/html|text\/plain/.test(p.headers.get('content-type') || '') && isPublicHttp(p.url)) x.text = stripTags((await p.text()).slice(0, 400000)).slice(0, 3500);
    } catch {}
  }));
  return results;
}

const ALLOWED = /^\/api\/(chat|tags|pull|show|delete|version|generate|embed)$/;

async function readBody(req, max = 100 * 1024 * 1024) {
  const parts = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > max) throw new Error('Body terlalu besar'); parts.push(c); }
  return Buffer.concat(parts);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/version') { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }); return res.end(JSON.stringify({ app: 'open-mind', version: VERSION, fs: true })); }
    if (url.pathname.startsWith('/fs/')) {
      // Perlindungan: hanya loopback, header khusus (memicu preflight CORS sehingga situs lain tak bisa memanggil), dan Origin harus sama.
      const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
      const loop = /^(127\.0\.0\.1|localhost|::1|\[::1\])$/.test(HOST);
      const hostOk = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(req.headers.host || '');
      const originOk = !req.headers.origin || req.headers.origin === 'http://' + req.headers.host;
      if (!loop) return send(403, { error: 'Akses folder dinonaktifkan karena server tidak terikat ke 127.0.0.1.' });
      if (!hostOk || !originOk || req.headers['x-ai-lokal'] !== '1') return send(403, { error: 'Permintaan ditolak' });
      try {
        if (url.pathname === '/fs/lib/file' && req.method === 'GET') {
          const buf = await libFile(url.searchParams.get('root'), url.searchParams.get('path'));
          res.writeHead(200, { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' }); return res.end(buf);
        }
        if (url.pathname === '/fs/root' && req.method === 'GET') return send(200, { path: getRoot() });
        if (url.pathname === '/fs/browse' && req.method === 'GET') return send(200, await browse(url.searchParams.get('path') || ''));
        const body = JSON.parse((await readBody(req, url.pathname === '/fs/save' ? 40 * 1024 * 1024 : 5 * 1024 * 1024)).toString() || '{}');
        if (url.pathname === '/fs/root' && req.method === 'POST') return send(200, { path: await setRoot(body.path) });
        if (url.pathname === '/fs/lib/list' && req.method === 'POST') return send(200, { ok: true, ...(await libList(body.path)) });
        if (url.pathname === '/fs/save' && req.method === 'POST') {
          if (body.root && body.root !== getRoot()) await setRoot(body.root);
          return send(200, { ok: true, ...(await saveBinary(body.path, body.b64)) });
        }
        if (url.pathname === '/fs/tool' && req.method === 'POST') {
          if (body.root && body.root !== getRoot()) await setRoot(body.root); // server di-restart? pulihkan folder kerja dari klien
          return send(200, { ok: true, result: await runTool(body.name, body.args) });
        }
        return send(404, { error: 'Tidak ditemukan' });
      } catch (e) { return send(200, { ok: false, error: e.message }); }
    }
    if (url.pathname === '/search') {
      const q = (url.searchParams.get('q') || '').trim().slice(0, 300);
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      if (!q) return res.end('{"results":[]}');
      try { return res.end(JSON.stringify({ results: await webSearch(q) })); }
      catch (e) { return res.end(JSON.stringify({ results: [], error: e.message })); }
    }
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
    let data, gz = false; // berkas mesin OCR disimpan padat (.gz) dan dibuka oleh browser
    try { data = await readFile(file); } catch (e) { if (e.code !== 'ENOENT' || !p.includes('vendor')) throw e; data = await readFile(file + '.gz'); gz = true; }
    res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache', ...(gz ? { 'content-encoding': 'gzip' } : {}) });
    res.end(data);
  } catch (e) {
    res.writeHead(e.code === 'ENOENT' ? 404 : 500); res.end(e.code === 'ENOENT' ? 'Tidak ditemukan' : String(e.message));
  }
}).on('error', e => {
  if (e.code === 'EADDRINUSE') {
    console.error(`\n✗ Port ${PORT} sudah dipakai — kemungkinan Open Mind VERSI LAMA masih berjalan, sehingga fitur baru (akses folder) tidak aktif.\n  Hentikan yang lama:   lsof -ti tcp:${PORT} | xargs kill\n  lalu jalankan lagi:   npm start\n  (atau pakai port lain: PORT=${PORT + 1} npm start)\n`);
  } else console.error('Server gagal start:', e.message);
  process.exit(1);
}).listen(PORT, HOST, () => console.log(`Open Mind berjalan di http://${HOST}:${PORT}  (Ollama: ${OLLAMA})`));
