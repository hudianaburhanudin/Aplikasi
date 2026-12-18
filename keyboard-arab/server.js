#!/usr/bin/env node
// Keyboard Arab iPad -> MacBook
// Jalankan di MacBook:  node server.js
// Buka alamat yang tercetak di Safari iPad (satu Wi-Fi / hotspot yang sama).
// Tanpa dependensi (hanya Node.js bawaan).

const http = require('http');
const os = require('os');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const PORT = parseInt(process.env.PORT || '8765', 10);
const PIN = process.env.PIN || String(crypto.randomInt(1000, 10000));
const IS_MAC = process.platform === 'darwin';

const KEYCODES = {
  backspace: 51, enter: 36, tab: 48, escape: 53,
  left: 123, right: 124, down: 125, up: 126, delete: 117,
  home: 115, end: 119,
};

// ---------- helper proses ----------
function run(cmd, args, input) {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('error', (e) => resolve({ code: -1, out, err: String(e) }));
    p.on('close', (code) => resolve({ code, out, err }));
    if (input !== undefined) p.stdin.write(input);
    p.stdin.end();
  });
}
const osa = (script) => run('osascript', ['-e', script]);

// ---------- antrean pengetikan (berurutan) ----------
let queue = Promise.resolve();
let savedClip = null;      // isi clipboard asli (teks)
let restoreTimer = null;
let lastError = '';

async function ensureSavedClip() {
  if (savedClip === null) savedClip = (await run('pbpaste', [])).out;
}
function scheduleRestore() {
  clearTimeout(restoreTimer);
  restoreTimer = setTimeout(() => {
    queue = queue.then(async () => {
      if (savedClip !== null) {
        await run('pbcopy', [], savedClip);
        savedClip = null;
      }
    });
  }, 700);
}

function enqueue(fn) {
  queue = queue.then(fn).catch((e) => { lastError = String(e); });
  return queue;
}

function typeText(text) {
  return enqueue(async () => {
    if (!IS_MAC) { console.log('[demo] ketik:', JSON.stringify(text)); return; }
    await ensureSavedClip();
    await run('pbcopy', [], text);
    const r = await osa('tell application "System Events" to keystroke "v" using command down');
    if (r.code !== 0) lastError = r.err.trim();
    else lastError = '';
    scheduleRestore();
  });
}

function pressKey(name, times) {
  const code = KEYCODES[name];
  if (code === undefined) return Promise.resolve();
  const n = Math.max(1, Math.min(times || 1, 50));
  return enqueue(async () => {
    if (!IS_MAC) { console.log('[demo] tombol:', name, 'x' + n); return; }
    const r = await osa(
      `tell application "System Events" to repeat ${n} times\nkey code ${code}\nend repeat`
    );
    if (r.code !== 0) lastError = r.err.trim();
    else lastError = '';
  });
}

// ---------- server HTTP ----------
function lanAddresses() {
  const list = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    for (const a of addrs || []) {
      if (a.family === 'IPv4' && !a.internal) list.push({ name, address: a.address });
    }
  }
  return list;
}

function pinOk(given) {
  const a = Buffer.from(String(given || ''));
  const b = Buffer.from(PIN);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');

  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    const html = fs.readFileSync(path.join(__dirname, 'index.html'));
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(html);
  }

  if (req.method === 'POST' && url.pathname === '/send') {
    let body = '';
    req.on('data', (d) => { body += d; if (body.length > 10000) req.destroy(); });
    req.on('end', async () => {
      let msg;
      try { msg = JSON.parse(body); } catch { res.writeHead(400); return res.end('bad json'); }
      if (!pinOk(msg.pin)) { res.writeHead(401, { 'Content-Type': 'application/json' }); return res.end('{"ok":false,"error":"pin"}'); }
      if (typeof msg.text === 'string' && msg.text.length > 0 && msg.text.length <= 500) {
        typeText(msg.text);
      } else if (typeof msg.key === 'string') {
        pressKey(msg.key, msg.times);
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, error: lastError }));
    });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/ping') {
    const ok = pinOk(url.searchParams.get('pin'));
    res.writeHead(ok ? 200 : 401, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok, error: lastError }));
  }

  res.writeHead(404); res.end('not found');
});

server.listen(PORT, '0.0.0.0', () => {
  const addrs = lanAddresses();
  console.log('\n=== Keyboard Arab iPad -> MacBook ===');
  console.log('PIN :', PIN);
  console.log('\nBuka salah satu alamat ini di Safari iPad:');
  for (const a of addrs) console.log(`  http://${a.address}:${PORT}/?pin=${PIN}   (${a.name})`);
  const host = os.hostname().replace(/\.local$/, '');
  console.log(`  http://${host}.local:${PORT}/?pin=${PIN}`);
  if (!addrs.length) console.log('  (tidak ada jaringan terdeteksi — nyalakan Wi-Fi atau hotspot)');
  if (!IS_MAC) console.log('\n[mode demo] bukan macOS, ketikan hanya dicetak di sini.');
  else console.log('\nPertama kali: izinkan Terminal di Pengaturan Sistem → Privasi & Keamanan → Aksesibilitas.');
  console.log('Letakkan kursor di aplikasi Mac (Word, Pages, dll.), lalu ketik dari iPad.\nCtrl+C untuk berhenti.\n');
});
