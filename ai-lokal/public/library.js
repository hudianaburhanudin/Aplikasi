'use strict';
/* ===== Perpustakaan: kitab & buku di komputer pengguna sebagai rujukan =====
   Berkas dibaca server (baca-saja) → teks diekstrak di browser → dipotong, diindeks (kata kunci + embedding) di IndexedDB.
   Dipakai di obrolan dan Terjemah Kitab agar istilah, tata bahasa, dan kedalaman jawaban mengikuti bacaan pengguna.
   Catatan: ini bukan melatih ulang model; bobot model tidak berubah. */
let libDocs = [], libJob = null, LIBC = null;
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
function chunkWords(text, size = 1000, overlap = 150) {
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
async function libLoad() { libDocs = await DB.all('libdocs'); }
const libStats = root => { const d = libDocs.filter(x => !root || x.root === root); return { files: d.length, ok: d.filter(x => x.status === 'ok').length, bad: d.filter(x => x.status === 'noText' || x.status === 'error').length, chunks: d.reduce((a, x) => a + (x.n || 0), 0), pending: d.filter(x => x.status === 'pending').length }; };
async function libModel() {
  try { const names = ((await (await fetch('/api/tags')).json()).models || []).map(m => m.name); const has = m => names.find(n => n === m || n.startsWith(m + ':')); return has(settings.libEmb || 'bge-m3') || has(settings.emb) || null; }
  catch { return null; }
}
async function libScan(root) {
  const j = await fsCall('/fs/lib/list', { path: root }); root = j.root;
  const have = new Map(libDocs.filter(d => d.root === root).map(d => [d.path, d])), seen = new Set();
  for (const f of j.files) {
    seen.add(f.p); const d = have.get(f.p);
    if (d && d.size === f.s && d.mtime === f.m && (d.status === 'ok' || d.status === 'noText')) continue;
    const nd = { id: docId(root, f.p), root, path: f.p, name: f.p.split('/').pop(), size: f.s, mtime: f.m, status: 'pending', n: 0 };
    await DB.put('libdocs', nd); const i = libDocs.findIndex(x => x.id === nd.id); i >= 0 ? libDocs[i] = nd : libDocs.push(nd);
  }
  for (const d of libDocs.filter(x => x.root === root && !seen.has(x.path))) { await DB.del('libdocs', d.id); await DB.del('libchunks', d.id); }
  libDocs = libDocs.filter(x => x.root !== root || seen.has(x.path)); LIBC = null;
  return root;
}
async function libIndex() {
  if (libJob) return; const ctl = new AbortController(), todo = libDocs.filter(d => d.status === 'pending' || d.status === 'error');
  libJob = { ctl, total: todo.length, done: 0, cur: '', model: await libModel(), failed: [] }; libUI();
  try {
    for (const d of todo) {
      if (ctl.signal.aborted) break; libJob.cur = d.name; libUI();
      try {
        const text = await libExtract(d.name, await libBytes(d.root, d.path));
        if (text.replace(/\s/g, '').length < 30) { d.status = 'noText'; d.n = 0; await DB.del('libchunks', d.id); }
        else {
          const chunks = chunkDoc(text); let vec = null, dim = 0, model = null;
          if (libJob.model) {
            try {
              const parts = [];
              for (let i = 0; i < chunks.length; i += 16) { if (ctl.signal.aborted) throw new DOMException('x', 'AbortError'); parts.push(...await embed(libJob.model, chunks.slice(i, i + 16).map(c => c.t.slice(0, 1500)))); libJob.cur = `${d.name} (${Math.min(i + 16, chunks.length)}/${chunks.length})`; libUI(); }
              dim = parts[0].length; vec = new Float32Array(parts.length * dim); parts.forEach((v, i) => vec.set(v, i * dim)); model = libJob.model;
            } catch (e) { if (e.name === 'AbortError') throw e; libJob.note = 'Embedding gagal (' + e.message + '); memakai pencarian kata kunci saja untuk sebagian berkas.'; }
          }
          await DB.put('libchunks', { id: d.id, chunks, vec, dim, model }); d.status = 'ok'; d.n = chunks.length; d.emb = !!vec; d.model = model;
        }
        delete d.error;
      } catch (e) { if (e.name === 'AbortError') { break; } d.status = 'error'; d.error = e.message; libJob.failed.push(d); }
      await DB.put('libdocs', d); libJob.done++; LIBC = null; libUI();
    }
  } finally { libJob = null; LIBC = null; libUI(); }
}

/* ---------- Pencarian hibrida (BM25 kata kunci + kemiripan makna) ---------- */
async function libCache() {
  if (LIBC) return LIBC;
  const recs = await DB.all('libchunks'), all = [], post = new Map(); let hasVec = false, model = null, total = 0;
  for (const r of recs) {
    const doc = libDocs.find(d => d.id === r.id); if (!doc) continue; if (r.vec) { hasVec = true; model ||= r.model; }
    r.chunks.forEach((c, ci) => {
      const idx = all.length, tk = tokens(c.t), tf = new Map(); tk.forEach(t => tf.set(t, (tf.get(t) || 0) + 1));
      all.push({ doc, c, ci, len: tk.length, r }); total += tk.length;
      for (const [t, n] of tf) { let l = post.get(t); if (!l) post.set(t, l = []); l.push(idx, n); }
    });
  }
  return LIBC = { all, post, avg: total / Math.max(1, all.length), hasVec, model };
}
async function libSearch(query, k = 6, perDoc = 2) {
  const C = await libCache(); if (!C.all.length) return [];
  const N = C.all.length, bm = new Map();
  for (const t of new Set(tokens(query))) {
    const l = C.post.get(t); if (!l) continue; const df = l.length / 2, idf = Math.log(1 + (N - df + .5) / (df + .5));
    for (let i = 0; i < l.length; i += 2) { const ch = C.all[l[i]], tf = l[i + 1]; bm.set(l[i], (bm.get(l[i]) || 0) + idf * tf * 2.4 / (tf + 1.4 * (.25 + .75 * ch.len / C.avg))); }
  }
  let sem = null;
  if (C.hasVec) {
    try {
      const [q] = await embed(C.model, [query.slice(0, 1000)]); sem = new Map();
      for (let i = 0; i < N; i++) { const ch = C.all[i]; if (!ch.r.vec || ch.r.dim !== q.length) continue; let s = 0, o = ch.ci * ch.r.dim; for (let d = 0; d < q.length; d++) s += ch.r.vec[o + d] * q[d]; sem.set(i, s); }
    } catch { sem = null; }
  }
  const topOf = (m, n) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n);
  const cand = new Set([...topOf(bm, 40), ...(sem ? topOf(sem, 40) : [])].map(x => x[0]));
  const maxB = Math.max(1e-9, ...[...cand].map(i => bm.get(i) || 0)), maxS = Math.max(1e-9, ...[...cand].map(i => sem?.get(i) || 0));
  const scored = [...cand].map(i => ({ i, s: sem ? .6 * Math.max(0, sem.get(i) || 0) / maxS + .4 * (bm.get(i) || 0) / maxB : (bm.get(i) || 0) / maxB })).sort((a, b) => b.s - a.s);
  const out = [], per = new Map();
  for (const x of scored) {
    const ch = C.all[x.i]; if ((per.get(ch.doc.id) || 0) >= perDoc) continue; if (x.s < 0.08) continue;
    per.set(ch.doc.id, (per.get(ch.doc.id) || 0) + 1); out.push({ name: ch.doc.name, path: ch.doc.path, pg: ch.c.pg, text: ch.c.t, score: x.s }); if (out.length >= k) break;
  }
  return out;
}
const libCite = h => `${h.name}${h.pg ? `, hal. ${h.pg}` : ''}`;

/* ---------- Halaman ---------- */
function pageLibrary(pg) {
  const roots = libRoots(), st = libStats();
  pg.innerHTML = `<div class="pg kt klib"><h1 class="ptitle">Perpustakaan</h1>
    <p class="muted">Pilih folder berisi kitab dan buku (.pdf berteks, .docx, .txt, .md, .html). Berkas diindeks di komputer ini lalu dipakai sebagai <b>rujukan</b> saat obrolan dan menerjemahkan, agar istilah, tata bahasa, dan kedalaman jawaban mengikuti bacaan Anda. Ini bukan melatih ulang model. Berkas hanya dibaca, tidak pernah diubah atau dikirim ke internet.</p>
    <div class="ktrep" id="libHint"></div>
    <div class="srow" style="margin:12px 0"><div><b>Pakai perpustakaan di obrolan</b><div class="muted">Setiap pertanyaan dicarikan rujukannya di buku Anda dan sumbernya ditampilkan. Aktifkan juga “Berpikir” untuk jawaban yang lebih mendalam.</div></div><label class="sw"><input type="checkbox" id="libOnSw" ${libOn ? 'checked' : ''}><i></i></label></div>
    <div class="row" style="margin-bottom:10px"><button type="button" class="primary" id="libAdd">${ic('plus', 14)} Tambah folder</button><button type="button" id="libAll" ${roots.length ? '' : 'disabled'}>${ic('refresh', 14)} Pindai &amp; indeks semua</button><span class="spacer"></span><span class="muted">${st.ok} berkas · ${st.chunks} potongan</span></div>
    <div id="libStatus"></div>
    <div id="libRoots">${roots.map(r => { const s = libStats(r); return `<div class="ktcard" data-root="${esc(r)}"><div class="kth"><span>${I.folder}</span><b style="word-break:break-all">${esc(r)}</b><span class="spacer"></span><button type="button" class="ghost" data-a="scan">${ic('refresh', 14)} Pindai</button><button type="button" class="ghost" data-a="rm">${ic('trash', 14)} Hapus</button></div><div class="muted">${s.files ? `${s.ok} terindeks · ${s.chunks} potongan${s.bad ? ` · ${s.bad} bermasalah` : ''}${s.pending ? ` · ${s.pending} menunggu` : ''}` : 'Belum dipindai'}</div></div>`; }).join('') || '<div class="muted" style="padding:24px 0">Belum ada folder. Klik “Tambah folder”.</div>'}</div>
    <h3 style="margin-top:22px">Uji pencarian</h3><div class="row"><input id="libQ" style="flex:1" placeholder="Ketik pertanyaan atau kata kunci, mis. شروط الوضوء"><button type="button" id="libGo">Cari</button></div><div id="libRes" style="margin-top:10px"></div></div>`;
  libUI();
  libModel().then(m => { const el = $('#libHint'); if (el) el.innerHTML = m ? `${ic('check', 14)} Pencarian makna aktif dengan model <b>${esc(m)}</b> + kata kunci.${/bge-m3/.test(m) ? '' : ' Untuk teks Arab yang lebih baik, jalankan <code>ollama pull bge-m3</code> lalu pindai ulang.'}` : `${ic('alert', 14)} Model embedding belum terpasang: hanya pencarian kata kunci. Untuk pencarian makna (termasuk Arab) jalankan <code>ollama pull bge-m3</code> di Terminal, lalu klik “Pindai &amp; indeks”.`; });
  $('#libOnSw').onchange = e => { libOn = e.target.checked; localStorage.setItem('om-lib', libOn ? '1' : '0'); renderFeat(); };
  $('#libAdd').onclick = () => { browseCb = async p => { const root = await libScan(p); const l = libRoots(); if (!l.includes(root)) setLibRoots([...l, root]); renderPage(); libIndex(); }; openBrowse(); };
  $('#libAll').onclick = async () => { try { for (const r of libRoots()) await libScan(r); renderPage(); libIndex(); } catch (e) { showBanner('Pemindaian gagal: ' + e.message); } };
  $('#libRoots').onclick = async e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const root = b.closest('[data-root]').dataset.root;
    if (b.dataset.a === 'scan') { try { await libScan(root); renderPage(); libIndex(); } catch (err) { showBanner('Pemindaian gagal: ' + err.message); } }
    else if (b.dataset.a === 'rm') { if (!confirm('Hapus indeks folder ini? Berkas aslinya tidak disentuh.')) return; for (const d of libDocs.filter(x => x.root === root)) { await DB.del('libdocs', d.id); await DB.del('libchunks', d.id); } libDocs = libDocs.filter(x => x.root !== root); setLibRoots(libRoots().filter(r => r !== root)); LIBC = null; renderPage(); }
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
  if (j) h += `<div class="ktrep"><p style="margin:0 0 6px">${ic('clock', 15)} Mengindeks ${j.done}/${j.total} berkas — ${esc(j.cur)}</p><div class="ktbar"><div class="meter"><i style="width:${Math.round(j.done / Math.max(1, j.total) * 100)}%"></i></div><button type="button" id="libStop">${ic('stop', 13)} Hentikan</button></div>${j.model ? '' : '<div class="knote">Tanpa model embedding: hanya kata kunci.</div>'}${j.note ? `<div class="knote">${esc(j.note)}</div>` : ''}</div>`;
  else if (st.pending) h += `<div class="ktacts"><button type="button" class="primary" id="libResume">${ic('play', 14)} Lanjutkan mengindeks (${st.pending} berkas)</button></div>`;
  if (bad.length) h += `<details class="ktrep"><summary>${bad.length} berkas tidak terindeks (scan tanpa teks / galat)</summary><ul class="kiss">${bad.slice(0, 40).map(d => `<li><b>${esc(d.name)}</b> — ${d.status === 'noText' ? 'tidak berisi teks (mungkin hasil scan; OCR belum didukung)' : esc(d.error || 'galat')}</li>`).join('')}</ul></details>`;
  el.innerHTML = h;
  $('#libStop')?.addEventListener('click', () => libJob?.ctl.abort()); $('#libResume')?.addEventListener('click', () => libIndex());
  if (!j && view === 'library') { const sub = $('#libRoots'); if (sub) sub.querySelectorAll('[data-root]').forEach(c => { const s = libStats(c.dataset.root); c.querySelector('.muted').textContent = s.files ? `${s.ok} terindeks · ${s.chunks} potongan${s.bad ? ` · ${s.bad} bermasalah` : ''}${s.pending ? ` · ${s.pending} menunggu` : ''}` : 'Belum dipindai'; }); }
}
function toggleLib() {
  if (!libOn && !libStats().ok) { showBanner('Perpustakaan masih kosong. Tambahkan folder kitab dan buku dulu.'); go('library'); return; }
  libOn = !libOn; localStorage.setItem('om-lib', libOn ? '1' : '0'); renderFeat(); if (typeof drawPlus === 'function') drawPlus();
}
window.addEventListener('load', async () => { try { await libLoad(); if (view === 'library') renderPage(); } catch {} });
$('#navLibrary').onclick = () => go('library');
