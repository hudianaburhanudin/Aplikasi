// Akses folder kerja untuk model. Aman secara default:
// - hanya di dalam SATU folder kerja pilihan pengguna (symlink yang keluar folder ditolak)
// - berkas/folder tersembunyi (diawali titik: .git, .ssh, .env, …) tidak bisa dibaca atau ditulis
// - tidak ada fitur hapus; menimpa berkas selalu membuat cadangan di .ai-lokal-backup/
import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

let ROOT = null;
export const getRoot = () => ROOT;
const SKIP = new Set(['node_modules', '__pycache__', 'Library']);
const FORBIDDEN_DIRS = new Set(['.ssh', '.gnupg', '.aws', 'Keychains']);
const inside = (p, base) => p === base || p.startsWith(base + path.sep);

export async function setRoot(p) {
  if (!p || typeof p !== 'string') throw new Error('Path folder kosong');
  p = p.trim().replace(/^~(?=$|[\\/])/, os.homedir());
  const real = await fs.realpath(path.resolve(p));
  if (!(await fs.stat(real)).isDirectory()) throw new Error('Itu bukan folder');
  if (real === path.parse(real).root || real === os.homedir()) throw new Error('Pilih subfolder tertentu, bukan folder root atau home.');
  if (real.split(path.sep).some(s => FORBIDDEN_DIRS.has(s))) throw new Error('Folder ini tidak boleh diakses');
  return ROOT = real;
}

async function safe(rel, mustExist = true) {
  if (!ROOT) throw new Error('Folder kerja belum dipilih');
  const abs = path.resolve(ROOT, String(rel || '.'));
  if (!inside(abs, ROOT)) throw new Error('Path di luar folder kerja');
  if (path.relative(ROOT, abs).split(path.sep).some(s => s.startsWith('.'))) throw new Error('Berkas/folder tersembunyi (diawali titik) tidak boleh diakses');
  let probe = abs;
  if (!mustExist) { probe = path.dirname(abs); for (;;) { try { await fs.realpath(probe); break; } catch { if (probe === ROOT) break; probe = path.dirname(probe); } } }
  const real = await fs.realpath(probe);
  if (!inside(real, ROOT)) throw new Error('Symlink keluar dari folder kerja');
  return abs;
}
const rel = abs => path.relative(ROOT, abs) || '.';
const isText = buf => !buf.subarray(0, 4000).includes(0);

async function* walk(dir, depth = 0) {
  if (depth > 8) return;
  let ents; try { ents = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) {
    if (e.name.startsWith('.') || SKIP.has(e.name) || e.isSymbolicLink()) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p, depth + 1); else if (e.isFile()) yield p;
  }
}

function diffStat(oldT, newT) {
  const cnt = new Map(); for (const l of oldT ? oldT.split('\n') : []) cnt.set(l, (cnt.get(l) || 0) + 1);
  let add = 0; for (const l of newT.split('\n')) { const c = cnt.get(l) || 0; if (c > 0) cnt.set(l, c - 1); else add++; }
  let rem = 0; for (const v of cnt.values()) rem += v; return { add, rem };
}
const tools = {
  async list_files({ path: p = '.' } = {}) {
    const abs = await safe(p); const ents = (await fs.readdir(abs, { withFileTypes: true })).filter(e => !e.name.startsWith('.') && !SKIP.has(e.name));
    ents.sort((a, b) => (b.isDirectory() - a.isDirectory()) || a.name.localeCompare(b.name));
    const lines = await Promise.all(ents.slice(0, 200).map(async e => e.isDirectory() ? e.name + '/' : `${e.name}  (${(await fs.stat(path.join(abs, e.name)).catch(() => ({ size: 0 }))).size} byte)`));
    return `Isi ${rel(abs)}:\n` + (lines.join('\n') || '(kosong)') + (ents.length > 200 ? `\n… dan ${ents.length - 200} lainnya` : '');
  },
  async read_file({ path: p, start = 0 } = {}) {
    const abs = await safe(p); const st = await fs.stat(abs);
    if (!st.isFile()) throw new Error('Itu bukan berkas');
    if (st.size > 5e6) throw new Error('Berkas terlalu besar (>5 MB)');
    const buf = await fs.readFile(abs);
    if (!isText(buf)) throw new Error('Berkas biner/bukan teks tidak didukung (untuk PDF, lampirkan lewat tombol 📎)');
    const text = buf.toString('utf8'), s = Math.max(0, +start || 0), LIM = 20000, part = text.slice(s, s + LIM);
    return part + (s + LIM < text.length ? `\n\n[… terpotong. Total ${text.length} karakter; lanjutkan dengan start=${s + LIM}]` : '');
  },
  async search_files({ query, path: p = '.' } = {}) {
    if (!query || String(query).length < 2) throw new Error('query minimal 2 karakter');
    const q = String(query).toLowerCase(), base = await safe(p), hits = []; let n = 0;
    for await (const f of walk(base)) {
      if (++n > 3000 || hits.length >= 60) break;
      if (path.basename(f).toLowerCase().includes(q)) hits.push(`${rel(f)}  (nama berkas cocok)`);
      const st = await fs.stat(f); if (st.size > 1e6) continue;
      const buf = await fs.readFile(f); if (!isText(buf)) continue;
      const lines = buf.toString('utf8').split('\n');
      for (let i = 0; i < lines.length && hits.length < 60; i++) if (lines[i].toLowerCase().includes(q)) hits.push(`${rel(f)}:${i + 1}: ${lines[i].trim().slice(0, 160)}`);
    }
    return hits.length ? hits.join('\n') : 'Tidak ada hasil.';
  },
  async write_file({ path: p, content } = {}) {
    if (typeof content !== 'string') throw new Error('content harus berupa teks');
    if (content.length > 1e6) throw new Error('Isi terlalu besar (>1 MB)');
    const abs = await safe(p, false); let note = 'berkas baru';
    const old = await fs.readFile(abs).catch(() => null);
    if (old) {
      const bak = path.join(ROOT, '.ai-lokal-backup', new Date().toISOString().replace(/[:.]/g, '-'), rel(abs));
      await fs.mkdir(path.dirname(bak), { recursive: true }); await fs.writeFile(bak, old); note = `menimpa berkas lama; cadangan di ${rel(bak)}`;
    }
    await fs.mkdir(path.dirname(abs), { recursive: true }); await fs.writeFile(abs, content, 'utf8');
    const d = diffStat(old ? old.toString('utf8') : '', content);
    return `Berhasil menulis ${content.length} karakter ke ${rel(abs)} (${note}). [+${d.add} −${d.rem}]`;
  },
  async _exists({ path: p } = {}) { try { return String((await fs.stat(await safe(p, false))).isFile()); } catch { return 'false'; } },
};

export async function runTool(name, args) {
  if (!Object.hasOwn(tools, name)) throw new Error('Tool tidak dikenal: ' + name);
  return tools[name](args && typeof args === 'object' ? args : {});
}

// Penjelajah folder untuk pemilih folder di UI (hanya di bawah folder home, tanpa folder tersembunyi/Library).
export async function browse(p) {
  const home = os.homedir(); const abs = p ? await fs.realpath(path.resolve(p.replace(/^~(?=$|[\\/])/, home))) : home;
  if (!inside(abs, home)) throw new Error('Hanya folder di dalam home yang bisa dijelajahi');
  const ents = (await fs.readdir(abs, { withFileTypes: true })).filter(e => e.isDirectory() && !e.name.startsWith('.') && e.name !== 'Library' && !SKIP.has(e.name));
  return { path: abs, parent: abs === home ? null : path.dirname(abs), home, dirs: ents.map(e => e.name).sort((a, b) => a.localeCompare(b)) };
}
