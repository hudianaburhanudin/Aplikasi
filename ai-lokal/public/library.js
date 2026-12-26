'use strict';
/* ===== Perpustakaan: kitab & buku di komputer pengguna sebagai rujukan =====
   Berkas dibaca server (baca-saja) → teks diekstrak di browser → dipotong, diindeks (kata kunci + embedding) di IndexedDB.
   Dipakai di obrolan dan Terjemah Kitab agar istilah, tata bahasa, dan kedalaman jawaban mengikuti bacaan pengguna.
   Catatan: ini bukan melatih ulang model; bobot model tidak berubah. */
let libDocs = [], libJob = null, LIBC = null; // LIBC dipertahankan hanya agar kode lain yang mereset tetap valid
const libRoots = () => JSON.parse(localStorage.getItem('om-lib-roots') || '[]');
const setLibRoots = l => localStorage.setItem('om-lib-roots', JSON.stringify(l));
const docId = (root, p) => root + '::' + p;

/* ---------- Teks & kata ---------- */
const AR_STRIP = /[ً-ٰٟـۖ-ۭ]/g;
const normAr = s => s.toLowerCase().replace(AR_STRIP, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
function tokens(s) {
  const out = [];
  for (let t of normAr(s).match(/[؀-ۿ]+|[a-z0-9]+/g) || []) {
    if (/[؀-ۿ]/.test(t)) { const u = t.replace(/^(وال|بال|كال|فال|لل|ال)(?=.{3})/, ''); t = u; }
    if (t.length >= 2) out.push(t);
  }
  return out;
}
function chunkWords(text, size = 1400, overlap = 100) {
  const out = []; text = text.replace(/\s+/g, ' ').trim();
  for (let i = 0; i < text.length;) {
    let end = Math.min(text.length, i + size);
    if (end < text.length) { const sp = text.lastIndexOf(' ', end); if (sp > i + size * 0.6) end = sp; }
    const t = text.slice(i, end).trim(); if (t.length > 20) out.push(t);
    if (end >= text.length) break; i = Math.max(end - overlap, i + 1);
  }
  return out;
}
function chunkDoc(text) {
  const pages = text.split(/\n?\[Halaman (\d+)\]\n/); // [pra, no, isi, no, isi…]
  const out = [];
  if (pages.length === 1) return chunkWords(text).map(t => ({ t }));
  for (let i = 1; i < pages.length; i += 2) for (const t of chunkWords(pages[i + 1] || '')) out.push({ t, pg: +pages[i] });
  return out;
}
async function libDecode(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { try { return new TextDecoder('windows-1256').decode(bytes); } catch { return new TextDecoder().decode(bytes); } }
}
async function libExtract(name, bytes) {
  const ext = (name.match(/\.[^.]+$/) || [''])[0].toLowerCase(), file = new File([bytes], name);
  if (ext === '.pdf') return pdfToText(file, 8e6);
  if (ext === '.docx') return readSourceFile(file);
  const t = await libDecode(bytes);
  return /^\.html?$/.test(ext) ? new DOMParser().parseFromString(t, 'text/html').body?.textContent || '' : t;
}
async function libBytes(root, p) {
  const r = await fetch(`/fs/lib/file?root=${encodeURIComponent(root)}&path=${encodeURIComponent(p)}`, { headers: FS_H });
  if (!r.ok || /json/.test(r.headers.get('content-type') || '')) { const j = await r.json().catch(() => ({})); throw new Error(j.error || 'HTTP ' + r.status); }
  return new Uint8Array(await r.arrayBuffer());
}

/* ---------- Indeks ---------- */
async function libLoad() {
  libDocs = await DB.all('libdocs');
  for (const d of libDocs) if (d.status === 'ok' && d.fmt !== LIB_FMT) { d.status = 'pending'; await DB.put('libdocs', d); } // format lama (v3.2) → indeks ulang dalam format padat
  for (const d of libDocs) if (d.ocr && d.ocr !== OCR_VER) { d.status = 'scan'; delete d.ocr; await DB.put('libdocs', d); } // mutu OCR naik → baca ulang
  for (const d of libDocs) if (/\.pdf$/i.test(d.name) && !d.ocr && (d.status === 'noText' || (d.status === 'error' && /undefined/.test(d.error || '')))) { d.status = 'scan'; delete d.error; await DB.put('libdocs', d); } // hasil scan dari versi tanpa OCR
}
const libStats = root => { const d = libDocs.filter(x => !root || x.root === root); return { files: d.length, ok: d.filter(x => x.status === 'ok').length, bad: d.filter(x => x.status === 'noText' || x.status === 'error').length, chunks: d.reduce((a, x) => a + (x.n || 0), 0), bytes: d.reduce((a, x) => a + (x.bytes || 0), 0), pending: d.filter(x => x.status === 'pending').length, scan: d.filter(x => x.status === 'scan' || isPart(x)).length }; };
async function libModel() {
  try { const names = ((await (await fetch('/api/tags')).json()).models || []).map(m => m.name); const has = m => names.find(n => n === m || n.startsWith(m + ':')); return has(settings.libEmb || 'bge-m3') || has(settings.emb) || null; }
  catch { return null; }
}
async function libScan(root) {
  const j = await fsCall('/fs/lib/list', { path: root }); root = j.root;
  try { const sk = JSON.parse(localStorage.getItem('om-lib-skip') || '{}'); sk[root] = j.skipped || {}; localStorage.setItem('om-lib-skip', JSON.stringify(sk)); } catch {}
  const have = new Map(libDocs.filter(d => d.root === root).map(d => [d.path, d])), seen = new Set();
  if (have.size && !j.files.length) throw new Error('folder kosong atau disknya belum terpasang; indeks lama dipertahankan'); 
  for (const f of j.files) {
    seen.add(f.p); const d = have.get(f.p);
    if (d && d.size === f.s && d.mtime === f.m && ['ok', 'noText', 'scan'].includes(d.status)) continue;
    const nd = { id: docId(root, f.p), root, path: f.p, name: f.p.split('/').pop(), size: f.s, mtime: f.m, status: 'pending', n: 0 };
    await DB.put('libdocs', nd); const i = libDocs.findIndex(x => x.id === nd.id); i >= 0 ? libDocs[i] = nd : libDocs.push(nd);
  }
  for (const d of libDocs.filter(x => x.root === root && !seen.has(x.path))) { await DB.del('libdocs', d.id); await DB.del('libchunks', d.id); await DB.del('ocr', d.id); }
  libDocs = libDocs.filter(x => x.root !== root || seen.has(x.path));
  return root;
}
/* ---------- Format simpan padat (fmt 2) ----------
   Teks: gzip satu blob per berkas (dibuka hanya untuk hasil teratas). Vektor: int8 + skala per vektor (¼ ukuran float32).
   Kata kunci: hash 32-bit terurut + tf 1 byte per potongan (tanpa menyimpan kata). Pencarian membaca berkas satu per satu
   dari IndexedDB, sehingga memori yang terpakai hanya sebesar satu berkas, berapa pun besar perpustakaannya. */
const LIB_FMT = 2;
const fnv = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
async function gzip(str) {
  if (typeof CompressionStream === 'undefined') return { gz: false, z: new TextEncoder().encode(str) };
  return { gz: true, z: new Uint8Array(await new Response(new Blob([str]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()) };
}
async function gunzip(z, gz) {
  if (!gz) return new TextDecoder().decode(z);
  return new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}
async function libPack(chunks, vecs) {
  const n = chunks.length, off = new Uint32Array(n + 1), hs = [], tfs = [], pg = new Int32Array(n), len = new Uint16Array(n);
  chunks.forEach((c, i) => {
    const m = new Map(); const tk = tokens(c.t); tk.forEach(t => { const h = fnv(t); m.set(h, (m.get(h) || 0) + 1); });
    const e = [...m.entries()].sort((a, b) => a[0] - b[0]); off[i] = hs.length; for (const [h, f] of e) { hs.push(h); tfs.push(Math.min(255, f)); }
    pg[i] = c.pg || 0; len[i] = Math.min(65535, tk.length);
  });
  off[n] = hs.length;
  const { gz, z } = await gzip(JSON.stringify(chunks.map(c => c.t)));
  const rec = { fmt: LIB_FMT, n, gz, z, pg, len, off, th: Uint32Array.from(hs), tf: Uint8Array.from(tfs), q: null, sc: null, dim: 0 };
  if (vecs) {
    const dim = vecs[0].length, q = new Int8Array(n * dim), sc = new Float32Array(n);
    vecs.forEach((v, i) => { let mx = 0; for (let d = 0; d < dim; d++) mx = Math.max(mx, Math.abs(v[d])); const s = mx / 127 || 1; sc[i] = s; for (let d = 0; d < dim; d++) q[i * dim + d] = Math.round(v[d] / s); });
    rec.q = q; rec.sc = sc; rec.dim = dim;
  }
  rec.bytes = z.byteLength + pg.byteLength + len.byteLength + off.byteLength + rec.th.byteLength + rec.tf.byteLength + (rec.q?.byteLength || 0) + (rec.sc?.byteLength || 0);
  return rec;
}
const isPart = d => d.status === 'ok' && d.part && !d.ocr; // PDF berteks yang sebagian halamannya hasil scan
const libTodo = () => { const fz = new Set(libFrozen()), f = s => libDocs.filter(d => d.status === s && !fz.has(d.root)); return [...f('pending'), ...f('error'), ...(settings.libOcr ? [...f('scan'), ...libDocs.filter(d => isPart(d) && !fz.has(d.root))] : [])]; }; // OCR paling akhir karena lama
async function libIndex() {
  if (libJob || libIO) return; const ctl = new AbortController(), todo = libTodo();
  libJob = { t0: Date.now(), ctl, total: todo.length, done: 0, cur: '', model: await libModel(), failed: [] }; libUI();
  try { navigator.storage?.persist?.(); } catch {}
  try {
    for (const d of todo) {
      if (ctl.signal.aborted) break; libJob.cur = d.name; libUI();
      try {
        let text, scan = d.status === 'scan' || isPart(d), bytes = await libBytes(d.root, d.path);
        if (scan) {
          text = (await ocrPdf(new File([bytes], d.name), { have: d.part ? splitPages(await libExtract(d.name, bytes)) : {}, key: d.id, stamp: d.size + ':' + d.mtime, signal: ctl.signal, onProgress: p => { if (!libJob) return; libJob.cur = `${d.name} (OCR hal. ${p.done}/${p.total}${p.left ? `, sisa ${libEta(p.left)}` : ''})`; libUI(); } })).text;
          d.ocr = OCR_VER; delete d.part;
        } else {
          text = await libExtract(d.name, bytes); bytes = null;
          const pdf = /\.pdf$/i.test(d.name), np = pdf ? Object.keys(splitPages(text)).length : 0, bp = pdf ? badPages(text) : 0; delete d.part;
          if (bp >= 3 && bp > np * .1 && bp < np) d.part = bp;
          if (pdf && (bareLen(text) < 30 || bp === np)) { d.status = 'scan'; d.n = 0; d.bytes = 0; delete d.error; await DB.put('libdocs', d); if (settings.libOcr) todo.push(d); else libJob.done++; libUI(); continue; }
        }
        bytes = null;
        const chunks = bareLen(text) < 30 ? [] : chunkDoc(text); text = null;
        if (!chunks.length) { d.status = 'noText'; d.n = 0; d.bytes = 0; await DB.del('libchunks', d.id); }
        else {
          let vecs = null, model = null;
          if (libJob.model) {
            try {
              const parts = [];
              for (let i = 0; i < chunks.length; i += 16) { if (ctl.signal.aborted) throw new DOMException('x', 'AbortError'); parts.push(...await embed(libJob.model, chunks.slice(i, i + 16).map(c => c.t.slice(0, 1500)))); libJob.cur = `${d.name} (${Math.min(i + 16, chunks.length)}/${chunks.length})`; libUI(); }
              vecs = parts; model = libJob.model;
            } catch (e) { if (e.name === 'AbortError') throw e; libJob.note = 'Embedding gagal (' + e.message + '); memakai pencarian kata kunci saja untuk sebagian berkas.'; }
          }
          const rec = await libPack(chunks, vecs); rec.id = d.id; rec.model = model;
          await DB.put('libchunks', rec); d.status = 'ok'; d.n = chunks.length; d.emb = !!vecs; d.model = model; d.fmt = LIB_FMT; d.bytes = rec.bytes; if (settings.libOcr && isPart(d)) { todo.push(d); libJob.total++; }
        }
        delete d.error;
      } catch (e) { if (e.name === 'AbortError') { break; } d.status = 'error'; d.error = e.message; libJob.failed.push(d); }
      await DB.put('libdocs', d); libJob.done++; libUI();
    }
  } finally { libJob = null; libUI(); }
}

/* ---------- Pencarian hibrida (BM25 kata kunci + kemiripan makna), hemat memori ---------- */
function hasHash(r, ci, h) { let lo = r.off[ci], hi = r.off[ci + 1] - 1; while (lo <= hi) { const m = (lo + hi) >> 1, v = r.th[m]; if (v === h) return r.tf[m]; v < h ? lo = m + 1 : hi = m - 1; } return 0; }
async function libSearch(query, k = 6, perDoc = 2) {
  const docs = libDocs.filter(d => d.status === 'ok' && d.fmt === LIB_FMT); if (!docs.length) return [];
  const qh = [...new Set(tokens(query))].map(fnv), model = docs.find(d => d.model)?.model; let qv = null;
  if (model) { try { [qv] = await embed(model, [query.slice(0, 1000)]); } catch {} }
  let N = 0, tot = 0; const df = qh.map(() => 0), kw = [], semTop = [];
  for (const d of docs) {
    const r = await DB.get('libchunks', d.id); if (!r || r.fmt !== LIB_FMT) continue; N += r.n;
    for (let ci = 0; ci < r.n; ci++) {
      tot += r.len[ci]; let tfs = null;
      for (let j = 0; j < qh.length; j++) { const f = hasHash(r, ci, qh[j]); if (f) { (tfs ||= new Array(qh.length).fill(0))[j] = f; df[j]++; } }
      if (tfs) kw.push({ d, ci, len: r.len[ci], tfs });
    }
    if (qv && r.q && r.dim === qv.length) {
      const dim = r.dim;
      for (let ci = 0; ci < r.n; ci++) { let s = 0; const o = ci * dim; for (let x = 0; x < dim; x++) s += r.q[o + x] * qv[x]; semTop.push({ d, ci, s: s * r.sc[ci] }); }
      if (semTop.length > 400) { semTop.sort((a, b) => b.s - a.s); semTop.length = 60; }
    }
  }
  const avg = tot / Math.max(1, N), key = (d, ci) => d.id + '#' + ci, cand = new Map();
  for (const m of kw) {
    let s = 0; m.tfs.forEach((tf, j) => { if (!tf) return; const idf = Math.log(1 + (N - df[j] + .5) / (df[j] + .5)); s += idf * tf * 2.4 / (tf + 1.4 * (.25 + .75 * m.len / avg)); });
    cand.set(key(m.d, m.ci), { d: m.d, ci: m.ci, b: s, s: 0 });
  }
  const bTop = [...cand.values()].sort((a, b) => b.b - a.b).slice(0, 40); cand.clear(); bTop.forEach(c => cand.set(key(c.d, c.ci), c));
  semTop.sort((a, b) => b.s - a.s); for (const x of semTop.slice(0, 40)) { const c = cand.get(key(x.d, x.ci)); if (c) c.s = x.s; else cand.set(key(x.d, x.ci), { d: x.d, ci: x.ci, b: 0, s: x.s }); }
  // skor semantik untuk kandidat kata kunci yang tidak masuk 40 teratas semantik
  const list = [...cand.values()], maxB = Math.max(1e-9, ...list.map(c => c.b)), maxS = Math.max(1e-9, ...list.map(c => c.s));
  const scored = list.map(c => ({ c, s: qv ? .6 * Math.max(0, c.s) / maxS + .4 * c.b / maxB : c.b / maxB })).sort((a, b) => b.s - a.s);
  const pick = [], per = new Map();
  for (const x of scored) { if (x.s < 0.08) continue; if ((per.get(x.c.d.id) || 0) >= perDoc) continue; per.set(x.c.d.id, (per.get(x.c.d.id) || 0) + 1); pick.push(x); if (pick.length >= k) break; }
  const out = [], texts = new Map();
  for (const x of pick) {
    const d = x.c.d; let rec = texts.get(d.id);
    if (!rec) { const r = await DB.get('libchunks', d.id); rec = { t: JSON.parse(await gunzip(r.z, r.gz)), pg: r.pg }; texts.set(d.id, rec); }
    out.push({ name: d.name, path: d.path, pg: rec.pg[x.c.ci] || undefined, text: rec.t[x.c.ci], score: x.s, ocr: !!d.ocr });
  }
  return out;
}
const libSkipNote = r => { try { const k = JSON.parse(localStorage.getItem('om-lib-skip') || '{}')[r] || {}, e = Object.entries(k); return e.length ? `<div class="knote">Tidak terbaca (format belum didukung): ${e.map(([x, n]) => n + ' ' + x).join(', ')}. Ubah ke .docx / .pdf berteks / .txt agar ikut terindeks.</div>` : ''; } catch { return ''; } };
const libEta = ms => { const m = Math.round(ms / 60000); return m < 1 ? 'kurang dari 1 menit' : m < 90 ? '± ' + m + ' menit' : '± ' + (m / 60).toFixed(1) + ' jam'; };
const libMB = b => b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB';
const libCite = h => `${h.name}${h.pg ? `, hal. ${h.pg}` : ''}${h.ocr ? ' (OCR)' : ''}`;

/* ---------- Halaman ---------- */
function pageLibrary(pg) {
  const roots = libRoots(), st = libStats(), fz = libFrozen();
  pg.innerHTML = `<div class="pg kt klib"><h1 class="ptitle">Perpustakaan</h1>
    <p class="muted">Pilih folder berisi kitab dan buku (.pdf, .docx, .txt, .md, .html). Berkas diindeks di komputer ini lalu dipakai sebagai <b>rujukan</b> saat obrolan dan menerjemahkan, agar istilah, tata bahasa, dan kedalaman jawaban mengikuti bacaan Anda. Ini bukan melatih ulang model. Berkas hanya dibaca, tidak pernah diubah atau dikirim ke internet.</p>
    <div class="ktrep" id="libHint"></div>
    <div class="srow" style="margin:12px 0"><div><b>Pakai perpustakaan di obrolan</b><div class="muted">Setiap pertanyaan dicarikan rujukannya di buku Anda dan sumbernya ditampilkan. Aktifkan juga “Berpikir” untuk jawaban yang lebih mendalam.</div></div><label class="sw"><input type="checkbox" id="libOnSw" ${libOn ? 'checked' : ''}><i></i></label></div>
    <div class="srow" style="margin:12px 0"><div><b>Baca PDF hasil scan (OCR)</b><div class="muted">Berjalan di prosesor komputer ini dan lama untuk kitab tebal, tetapi bisa dihentikan dan dilanjutkan. Kitab Arab cetakan terbaca baik, dengan atau tanpa harakat. Tulisan tangan tidak didukung.</div><select id="libOcrLang" style="margin-top:6px"><option value="ara">Kitab Arab</option><option value="ind">Buku Indonesia</option><option value="ara+ind">Campuran Arab dan Indonesia (lebih lambat)</option></select></div><label class="sw"><input type="checkbox" id="libOcrSw" ${settings.libOcr ? 'checked' : ''}><i></i></label></div>
    <div class="row" style="margin-bottom:10px"><button type="button" class="primary" id="libAdd">${ic('plus', 14)} Tambah folder</button><button type="button" id="libAll" ${roots.length ? '' : 'disabled'}>${ic('refresh', 14)} Pindai &amp; indeks semua</button><button type="button" id="libExp" ${st.ok ? '' : 'disabled'}>${ic('download', 14)} Ekspor</button><button type="button" id="libImp">${ic('upload', 14)} Impor</button><input type="file" id="libImpF" accept=".omlib" hidden><span class="spacer"></span><span class="muted">${st.ok} berkas · ${st.chunks} potongan · ${libMB(st.bytes)}</span></div>
    <div id="libStatus"></div>
    <div id="libRoots">${roots.map(r => { const s = libStats(r); return `<div class="ktcard" data-root="${esc(r)}"><div class="kth"><span>${I.folder}</span><b style="word-break:break-all">${esc(r)}</b><span class="spacer"></span>${fz.includes(r) ? `<button type="button" class="primary" data-a="link">${ic('folder', 14)} Hubungkan folder</button>` : `<button type="button" class="ghost" data-a="scan">${ic('refresh', 14)} Pindai</button>`}<button type="button" class="ghost" data-a="rm">${ic('trash', 14)} Hapus</button></div><div class="muted">${s.files ? `${s.ok} terindeks · ${s.chunks} potongan · ${libMB(s.bytes)}${s.bad ? ` · ${s.bad} bermasalah` : ''}${s.pending ? ` · ${s.pending} menunggu` : ''}${s.scan ? ` · ${s.scan} scan (perlu OCR)` : ''}` : 'Belum dipindai'}</div>${fz.includes(r) ? '<div class="knote">Hasil impor, belum terhubung ke folder di komputer ini. Pencarian sudah bisa dipakai; hubungkan agar berkas baru ikut terpindai.</div>' : ''}${libSkipNote(r)}</div>`; }).join('') || '<div class="muted" style="padding:24px 0">Belum ada folder. Klik “Tambah folder”.</div>'}</div>
    <h3 style="margin-top:22px">Uji pencarian</h3><div class="row"><input id="libQ" style="flex:1" placeholder="Ketik pertanyaan atau kata kunci, mis. شروط الوضوء"><button type="button" id="libGo">Cari</button></div><div id="libRes" style="margin-top:10px"></div></div>`;
  libUI();
  libModel().then(m => { const el = $('#libHint'); if (el) el.innerHTML = m ? `${ic('check', 14)} Pencarian makna aktif dengan model <b>${esc(m)}</b> + kata kunci.${/bge-m3/.test(m) ? '' : ' Untuk teks Arab yang lebih baik, jalankan <code>ollama pull bge-m3</code> lalu pindai ulang.'}` : `${ic('alert', 14)} Model embedding belum terpasang: hanya pencarian kata kunci. Untuk pencarian makna (termasuk Arab) jalankan <code>ollama pull bge-m3</code> di Terminal, lalu klik “Pindai &amp; indeks”.`; });
  $('#libOnSw').onchange = e => { libOn = e.target.checked; localStorage.setItem('om-lib', libOn ? '1' : '0'); renderFeat(); };
  $('#libOcrLang').value = ocrLang(); $('#libOcrLang').onchange = e => { settings.ocrLang = e.target.value; saveSettings(); };
  $('#libOcrSw').onchange = e => { settings.libOcr = e.target.checked; saveSettings(); libUI(); if (settings.libOcr && libStats().scan) libIndex(); };
  $('#libAdd').onclick = () => { browseCb = async p => { const root = await libScan(p); const l = libRoots(); if (!l.includes(root)) setLibRoots([...l, root]); renderPage(); libIndex(); }; openBrowse(); };
  $('#libExp').onclick = libExportUI; $('#libImp').onclick = () => $('#libImpF').click(); $('#libImpF').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) libImportUI(f); };
  $('#libAll').onclick = async () => { try { for (const r of libRoots()) if (!libFrozen().includes(r)) await libScan(r); renderPage(); libIndex(); } catch (e) { showBanner('Pemindaian gagal: ' + e.message); } };
  $('#libRoots').onclick = async e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const root = b.closest('[data-root]').dataset.root; if (libIO) return;
    if (b.dataset.a === 'link') libConnectUI(root);
    else if (b.dataset.a === 'scan') { try { await libScan(root); renderPage(); libIndex(); } catch (err) { showBanner('Pemindaian gagal: ' + err.message); } }
    else if (b.dataset.a === 'rm') { if (!confirm('Hapus indeks folder ini? Berkas aslinya tidak disentuh.')) return; for (const d of libDocs.filter(x => x.root === root)) { await DB.del('libdocs', d.id); await DB.del('libchunks', d.id); await DB.del('ocr', d.id); } libDocs = libDocs.filter(x => x.root !== root); setLibRoots(libRoots().filter(r => r !== root)); setFrozen(root, false); LIBC = null; renderPage(); }
  };
  const go = async () => {
    const q = $('#libQ').value.trim(); if (!q) return; $('#libRes').textContent = 'Mencari…';
    try { const hits = await libSearch(q, 8); $('#libRes').innerHTML = hits.length ? hits.map(h => `<div class="ktcard"><div class="muted">${ic('doc', 13)} ${esc(libCite(h))} · skor ${h.score.toFixed(2)}</div><div style="margin-top:4px;line-height:1.7" dir="auto">${esc(h.text.slice(0, 320))}${h.text.length > 320 ? '…' : ''}</div></div>`).join('') : '<div class="muted">Tidak ada hasil yang cocok.</div>'; }
    catch (err) { $('#libRes').textContent = 'Gagal: ' + err.message; }
  };
  $('#libGo').onclick = go; $('#libQ').onkeydown = e => { if (e.key === 'Enter') go(); };
}
function libUI() {
  const el = $('#libStatus'); if (!el || view !== 'library') return;
  const j = libJob, st = libStats(), bad = libDocs.filter(d => d.status === 'error' || d.status === 'noText');
  let h = '';
  if (j) h += `<div class="ktrep"><p style="margin:0 0 6px">${ic('clock', 15)} Mengindeks ${j.done}/${j.total} berkas${j.done >= 3 ? ` · sisa ${libEta((Date.now() - j.t0) / j.done * (j.total - j.done))}` : ''} — ${esc(j.cur)}</p><div class="ktbar"><div class="meter"><i style="width:${Math.round(j.done / Math.max(1, j.total) * 100)}%"></i></div><button type="button" id="libStop">${ic('stop', 13)} Hentikan</button></div>${j.model ? '' : '<div class="knote">Tanpa model embedding: hanya kata kunci.</div>'}${j.note ? `<div class="knote">${esc(j.note)}</div>` : ''}</div>`;
  else if (settings.libOcr && st.scan) h += `<div class="ktacts"><button type="button" class="primary" id="libResume">${ic('play', 14)} Lanjutkan (${st.pending + st.scan} berkas, ${st.scan} dengan OCR)</button></div>`;
  else if (st.pending) h += `<div class="ktacts"><button type="button" class="primary" id="libResume">${ic('play', 14)} Lanjutkan mengindeks (${st.pending} berkas)</button></div>`;
  if (st.scan && !settings.libOcr) h += `<div class="ktrep">${ic('info', 14)} ${st.scan} PDF hasil scan (seluruhnya atau sebagian) belum terbaca. Aktifkan “Baca PDF hasil scan (OCR)” di atas untuk mengindeksnya.</div>`;
  if (bad.length) h += `<details class="ktrep"><summary>${bad.length} berkas tidak terindeks</summary><ul class="kiss">${bad.slice(0, 40).map(d => `<li><b>${esc(d.name)}</b> — ${d.status === 'noText' ? 'tidak ada teks yang bisa dibaca' : esc(d.error || 'galat')}</li>`).join('')}</ul></details>`;
  el.innerHTML = h;
  $('#libStop')?.addEventListener('click', () => libJob?.ctl.abort()); $('#libResume')?.addEventListener('click', () => libIndex());
  if (!j && view === 'library') { const sub = $('#libRoots'); if (sub) sub.querySelectorAll('[data-root]').forEach(c => { const s = libStats(c.dataset.root); c.querySelector('.muted').textContent = s.files ? `${s.ok} terindeks · ${s.chunks} potongan · ${libMB(s.bytes)}${s.bad ? ` · ${s.bad} bermasalah` : ''}${s.pending ? ` · ${s.pending} menunggu` : ''}${s.scan ? ` · ${s.scan} scan (perlu OCR)` : ''}` : 'Belum dipindai'; }); }
}
function toggleLib() {
  if (!libOn && !libStats().ok) { showBanner('Perpustakaan masih kosong. Tambahkan folder kitab dan buku dulu.'); go('library'); return; }
  libOn = !libOn; localStorage.setItem('om-lib', libOn ? '1' : '0'); renderFeat(); if (typeof drawPlus === 'function') drawPlus();
}
window.addEventListener('load', async () => {
  try { await libLoad(); if (view === 'library') renderPage(); } catch {}
  setTimeout(() => { if (!libJob && libTodo().some(d => d.status !== 'error')) { showBanner('Melanjutkan pengindeksan perpustakaan di latar belakang… (lihat menu Perpustakaan)'); libIndex().finally(() => showBanner('')); } }, 3000);
});
$('#navLibrary').onclick = () => go('library');
