'use strict';
/* ===== Ekspor / impor indeks Perpustakaan (.omlib) =====
   Dipakai untuk memindahkan indeks antar komputer tanpa mengindeks/OCR ulang. Berisi teks potongan, vektor, dan hasil OCR.
   Bentuk: "OMLIB1\n" lalu rekaman [u32 panjang JSON][JSON][data biner]. Rekaman 0 = kepala. Ditulis dan dibaca per berkas
   kitab sehingga hemat memori. Letak folder tiap komputer berbeda: sesudah impor, indeks dihubungkan ke folder setempat
   lewat path relatif + ukuran berkas (nama dinormalkan NFC karena macOS dan Linux menyimpan aksara berbeda). */
const LIBIO_MAGIC = 'OMLIB1\n', LIBIO_T = { z: Uint8Array, pg: Int32Array, len: Uint16Array, off: Uint32Array, th: Uint32Array, tf: Uint8Array, q: Int8Array, sc: Float32Array, oz: Uint8Array };
let libIO = false;
const libFrozen = () => JSON.parse(localStorage.getItem('om-lib-frozen') || '[]'); // akar hasil impor yang belum punya folder di komputer ini
const setFrozen = (root, on) => localStorage.setItem('om-lib-frozen', JSON.stringify([...libFrozen().filter(r => r !== root), ...(on ? [root] : [])]));
const pathKey = p => p.replace(/\\/g, '/').normalize('NFC');

async function libIOrun(fn) {
  if (libJob || libIO) throw new Error('Tunggu atau hentikan dulu pengindeksan yang sedang berjalan.');
  libIO = true; try { return await fn(); } finally { libIO = false; }
}
function libExport() {
  return libIOrun(async () => {
    const docs = libDocs.filter(d => ['ok', 'noText', 'scan'].includes(d.status)), roots = [...new Set(docs.map(d => d.root))]; if (!docs.some(d => d.status === 'ok')) throw new Error('Belum ada indeks untuk diekspor.');
    const blobs = []; let buf = [], size = 0;
    const push = p => { buf.push(p); size += p.length || p.byteLength || 0; if (size > 16e6) { blobs.push(new Blob(buf)); buf = []; size = 0; } }; // Blob boleh ditaruh browser di disk
    const rec = (json, arrs) => { const j = new TextEncoder().encode(JSON.stringify({ ...json, a: arrs.map(([k, v]) => [k, v.length]) })); push(new Uint8Array(new Uint32Array([j.length]).buffer)); push(j); for (const [, v] of arrs) push(v); };
    push(new TextEncoder().encode(LIBIO_MAGIC));
    rec({ v: 1, fmt: LIB_FMT, ocr: OCR_VER, roots, count: docs.length, created: Date.now(), models: [...new Set(docs.map(d => d.model).filter(Boolean))] }, []);
    let i = 0;
    for (const d of docs) {
      const r = d.status === 'ok' ? await DB.get('libchunks', d.id) : null, o = await DB.get('ocr', d.id), arrs = []; if (d.status === 'ok' && !r) throw new Error('Indeks “' + d.name + '” rusak. Pindai ulang foldernya lebih dulu.');
      if (r) for (const k of ['z', 'pg', 'len', 'off', 'th', 'tf', 'q', 'sc']) if (r[k]) arrs.push([k, r[k]]);
      if (o?.z) arrs.push(['oz', o.z]);
      const { id, root, ...doc } = d; rec({ d: doc, r: roots.indexOf(root), c: r && { n: r.n, gz: r.gz, dim: r.dim, model: r.model, bytes: r.bytes }, o: o && { v: o.v, lang: o.lang, gz: o.gz, pages: o.pages } }, arrs);
      if (++i % 20 === 0 || i === docs.length) showBanner(`Mengekspor indeks: ${i}/${docs.length} berkas…`);
    }
    const file = new Blob([...blobs, ...buf]); return { file, count: docs.length };
  });
}
async function libImport(file) {
  const res = await libIOrun(async () => {
    let pos = 0; const bad = () => new Error('Berkas indeks tidak lengkap atau rusak.');
    const read = async n => { if (!(n >= 0) || pos + n > file.size) throw bad(); const b = await file.slice(pos, pos + n).arrayBuffer(); pos += n; return b; };
    if (new TextDecoder().decode(await read(Math.min(LIBIO_MAGIC.length, file.size))) !== LIBIO_MAGIC) throw new Error('Ini bukan berkas indeks Open Mind (.omlib).');
    const rec = async () => {
      const n = new Uint32Array(await read(4))[0]; if (n > 64e6) throw bad(); let j; try { j = JSON.parse(new TextDecoder().decode(await read(n))); } catch { throw bad(); }
      const A = {}; for (const [k, len] of j.a || []) { const T = Object.hasOwn(LIBIO_T, k) && LIBIO_T[k]; if (!T || !Number.isInteger(len)) throw bad(); A[k] = new T(await read(len * T.BYTES_PER_ELEMENT)); } return [j, A];
    };
    const [h] = await rec(); if (h.fmt !== LIB_FMT) throw new Error('Versi indeks berbeda. Perbarui Open Mind di kedua komputer, lalu ekspor ulang.');
    if (!Array.isArray(h.roots) || !h.roots.every(r => typeof r === 'string' && r)) throw bad();
    const have = new Map(libDocs.map(d => [d.id, d])), got = { add: 0, skip: 0, roots: h.roots, models: h.models || [], err: '' };
    try {
      for (let i = 0; i < h.count; i++) {
        const [j, A] = await rec(), root = h.roots[j.r], s = j.d; if (!root || typeof s?.path !== 'string' || typeof s.name !== 'string' || !['ok', 'noText', 'scan'].includes(s.status)) throw bad();
        const id = docId(root, s.path), mine = have.get(id); if (mine && (mine.status === 'ok' || s.status !== 'ok')) { got.skip++; continue; } // milik komputer ini didahulukan
        const doc = { id, root, path: s.path, name: s.name, size: +s.size || 0, mtime: +s.mtime || 0, status: s.status, n: 0, bytes: 0 };
        if (s.status === 'ok') {
          const c = j.c, n = c?.n; if (!(n > 0) || !A.z || A.pg?.length !== n || A.len?.length !== n || A.off?.length !== n + 1 || A.th?.length !== A.off[n] || A.tf?.length !== A.off[n] || (A.q && (A.q.length !== n * c.dim || A.sc?.length !== n))) throw bad();
          await DB.put('libchunks', { id, fmt: LIB_FMT, n, gz: !!c.gz, z: A.z, pg: A.pg, len: A.len, off: A.off, th: A.th, tf: A.tf, q: A.q || null, sc: A.sc || null, dim: A.q ? c.dim : 0, model: c.model || null, bytes: +c.bytes || 0 });
          Object.assign(doc, { n, bytes: +c.bytes || 0, fmt: LIB_FMT, emb: !!A.q, model: c.model || null }); if (s.ocr) doc.ocr = s.ocr; if (s.part) doc.part = +s.part;
        } else if (s.ocr) doc.ocr = s.ocr;
        if (j.o && (A.oz || j.o.pages)) await DB.put('ocr', { id, v: j.o.v, lang: j.o.lang, stamp: doc.size + ':' + doc.mtime, ...(A.oz ? { z: A.oz, gz: !!j.o.gz } : { pages: j.o.pages }) });
        await DB.put('libdocs', doc); const k = libDocs.findIndex(x => x.id === id); k >= 0 ? libDocs[k] = doc : libDocs.push(doc); have.set(id, doc); got.add++;
        if ((i + 1) % 20 === 0) showBanner(`Mengimpor indeks: ${i + 1}/${h.count} berkas…`);
      }
    } catch (e) { got.err = e.name === 'QuotaExceededError' ? 'Ruang penyimpanan browser habis.' : e.message; } // yang sudah masuk tetap dipakai
    for (const r of h.roots) if (libDocs.some(d => d.root === r) && !libRoots().includes(r)) { setLibRoots([...libRoots(), r]); setFrozen(r, true); }
    return got;
  });
  // Coba hubungkan sendiri: path yang sama, atau letak yang sama di dalam folder home komputer ini
  let home = ''; try { home = (await fsCall('/fs/browse?path=')).home; } catch {}
  for (const r of res.roots.filter(r => libFrozen().includes(r))) {
    const rel = r.replace(/\\/g, '/').replace(/^(\/home\/[^/]+|\/Users\/[^/]+|\/root|[A-Za-z]:\/Users\/[^/]+)/, '');
    for (const c of new Set([r, home && home + rel])) { if (!c || c === home) continue; try { const x = await libConnect(r, c); if (x) { (res.linked ||= []).push(x); break; } } catch {} }
  }
  res.open = res.roots.filter(r => libFrozen().includes(r)); return res;
}
/* Pindahkan indeks akar `from` ke folder `dir` di komputer ini. ask(cocok, total): tanya bila sebagian besar tidak cocok. */
function libConnect(from, dir, ask) {
  return libIOrun(async () => {
    const j = await fsCall('/fs/lib/list', { path: dir }), to = j.root, files = new Map(j.files.map(f => [pathKey(f.p), f])), docs = libDocs.filter(d => d.root === from);
    const hit = d => { const f = files.get(pathKey(d.path)); return f && f.s === d.size ? f : null; }, n = docs.filter(hit).length;
    if (!n) throw new Error('Isi folder ini tidak cocok dengan indeksnya. Pilih folder yang sama seperti di komputer asal, bukan induk atau subfoldernya.');
    if (n < docs.length / 2 && !(ask && ask(n, docs.length))) return null;
    let i = 0;
    for (const d of docs) {
      const f = hit(d), id = f && docId(to, f.p), old = d.id;
      if (f) {
        const mine = id !== old && libDocs.find(x => x.id === id), stamp = f.s + ':' + f.m;
        if (!(mine && mine.status === 'ok')) {
          if (id !== old) { const r = await DB.get('libchunks', old); if (r) await DB.put('libchunks', { ...r, id }); if (mine) libDocs = libDocs.filter(x => x !== mine); }
          const o = await DB.get('ocr', old); if (o) await DB.put('ocr', { ...o, id, stamp });
          const nd = { ...d, id, root: to, path: f.p, name: f.p.split('/').pop(), mtime: f.m }; await DB.put('libdocs', nd); libDocs[libDocs.indexOf(d)] = nd;
        }
      }
      if (id !== old) { for (const s of ['libdocs', 'libchunks', 'ocr']) await DB.del(s, old); libDocs = libDocs.filter(x => x.id !== old); }
      if (++i % 50 === 0) showBanner(`Menghubungkan folder: ${i}/${docs.length} berkas…`);
    }
    setFrozen(from, false); setLibRoots([...new Set(libRoots().map(r => r === from ? to : r))]);
    await libScan(to); return { root: to, ok: n, drop: docs.length - n, fresh: libDocs.filter(d => d.root === to && d.status === 'pending').length };
  });
}
/* ---------- Tombol ---------- */
const libLinkMsg = x => `Folder ${x.root} terhubung: ${x.ok} berkas cocok${x.drop ? `, ${x.drop} dibuang karena tidak ada atau berubah` : ''}${x.fresh ? `, ${x.fresh} berkas baru menunggu diindeks` : ''}.`;
async function libExportUI() {
  try {
    const { file, count } = await libExport(), a = document.createElement('a'), url = URL.createObjectURL(file); a.href = url; a.download = `open-mind-perpustakaan-${new Date().toISOString().slice(0, 10)}.omlib`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 600000);
    showBanner(`Indeks ${count} berkas diekspor (${libMB(file.size)}) ke folder unduhan. Berkas ini memuat teks buku Anda, jadi simpan seperti bukunya sendiri.`);
  } catch (e) { showBanner('Ekspor gagal: ' + e.message); }
}
async function libImportUI(file) {
  try {
    showBanner('Membaca berkas indeks…'); const r = await libImport(file), m = await libModel(), out = [`${r.err ? `Impor berhenti sebelum selesai (${r.err})` : 'Impor selesai'}: ${r.add} berkas ditambahkan${r.skip ? `, ${r.skip} dilewati karena sudah ada` : ''}.`];
    for (const x of r.linked || []) out.push(libLinkMsg(x)); if (r.open.length) out.push('Klik “Hubungkan folder” pada kartu yang belum terhubung.');
    const bare = s => s.replace(/:latest$/, ''); if (r.models.length && !r.models.some(x => m && bare(x) === bare(m))) out.push(`Indeks dibuat dengan model ${r.models.join(', ')}; pasang model itu di komputer ini agar pencarian makna berfungsi.`);
    renderPage(); showBanner(out.join(' '));
  } catch (e) { renderPage(); showBanner('Impor gagal: ' + e.message); }
}
function libConnectUI(root) {
  browseCb = async p => { const x = await libConnect(root, p, (n, t) => confirm(`Hanya ${n} dari ${t} berkas yang cocok dengan folder ini. Sisanya akan dibuang dari indeks. Lanjutkan?`)); renderPage(); if (x) showBanner(libLinkMsg(x)); };
  openBrowse();
}
