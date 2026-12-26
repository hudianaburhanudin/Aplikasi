'use strict';
/* ===== OCR PDF hasil scan, seluruhnya lokal =====
   PDF → gambar halaman → ocr-prep.js (luruskan, bersihkan, pisah kolom & baris; di Web Worker) → Tesseract per baris (PSM 13).
   Hasil per halaman disimpan (store `ocr`, dipadatkan setelah selesai) supaya pekerjaan berjam-jam bisa dilanjutkan. */
const OCR_VER = 2; // naikkan bila mutu OCR berubah berarti → berkas hasil OCR lama dibaca ulang
const ocrLang = () => settings.ocrLang || 'ara';
const bareLen = t => t.replace(/\[Halaman \d+\]/g, '').replace(/\s/g, '').length; // panjang teks tanpa penanda halaman
/* Halaman tanpa teks, atau lapisan teksnya rusak (huruf acak akibat pengodean font) → perlu OCR */
function pageBad(t) {
  const s = t.replace(/\s/g, ''); if (s.length < 20) return true;
  const ok = (s.match(/[\p{Script=Arabic}A-Za-z0-9.,:;!?()\[\]{}«»"'“”‘’\-–—/*%+=&@#ـ…•]/gu) || []).length, latin1 = (s.match(/[\u00A1-\u00FF]/g) || []).length;
  return ok < s.length * .7 || latin1 > s.length * .25;
}
const splitPages = text => { const m = text.split(/\n?\[Halaman (\d+)\]\n?/), o = {}; for (let i = 1; i < m.length; i += 2) o[m[i]] = m[i + 1] || ''; return o; };
const badPages = text => Object.entries(splitPages(text)).filter(([, t]) => pageBad(t)).length;

let ocrPool = null, ocrPoolLang = '', ocrLib = null, ocrIdle = 0, ocrUsers = 0, ocrSeq = 0;
function ocrLoadLib() {
  return ocrLib ??= new Promise((res, rej) => { const s = document.createElement('script'); s.src = '/vendor/tess/tesseract.min.js'; s.onload = res; s.onerror = () => { ocrLib = null; rej(new Error('mesin OCR tidak bisa dimuat')); }; document.head.append(s); });
}
async function ocrClose() { const p = ocrPool; ocrPool = null; if (!p) return; const o = await p.catch(() => null); if (o) { o.prep.terminate(); for (const w of o.ws) await w.terminate().catch(() => {}); } }
async function ocrStart() {
  await ocrLoadLib(); const lang = ocrLang(); if (ocrPool && ocrPoolLang !== lang && ocrUsers <= 1) await ocrClose();
  if (!ocrPool) {
    ocrPoolLang = lang; const n = Math.min(3, Math.max(1, (navigator.hardwareConcurrency || 2) >> 1)), base = location.origin + '/vendor/tess';
    ocrPool = Promise.all(Array.from({ length: n }, async () => {
      const w = await Tesseract.createWorker(lang.split('+'), 1, { workerPath: base + '/worker.min.js', corePath: base + '/tesseract-core-simd-lstm.js', langPath: base, gzip: false, cacheMethod: 'none', workerBlobURL: false, errorHandler: () => {} });
      await w.setParameters({ tessedit_pageseg_mode: '13', debug_file: '/dev/null' }); return w;
    })).then(ws => {
      const prep = new Worker('/ocr-prep.js'), wait = new Map(); prep.onmessage = e => { const f = wait.get(e.data.id); wait.delete(e.data.id); f && f(e.data); };
      prep.onerror = e => { for (const f of wait.values()) f({ error: e.message || 'pengolah gambar gagal' }); wait.clear(); };
      return { ws, prep: { run: m => new Promise((res, rej) => { m.id = ++ocrSeq; wait.set(m.id, r => r.error ? rej(new Error(r.error)) : res(r)); prep.postMessage(m, [m.buf]); }), terminate: () => prep.terminate() } };
    });
    ocrPool.catch(() => { ocrPool = null; });
  }
  return ocrPool;
}
/* Rapikan satu baris: tanda arah, dan koma Arab yang terbaca » atau ء */
function ocrClean(t, rtl) {
  t = t.replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '').replace(/[ \t\n]+/g, ' ').trim(); if (!rtl) return t;
  let open = 0; t = t.replace(/[«»]/g, c => c === '«' ? (open++, c) : open > 0 ? (open--, c) : '،');
  return t.replace(/([\u0621-\u064A][\u064B-\u0652]*)؛(?=\s*و)/g, '$1،').replace(/ +([،؛.:؟])/g, '$1').replace(/،(?=[^\s،])/g, '، ');
}
async function ocrPage(o, w, page, rtl) {
  const v0 = page.getViewport({ scale: 1 }), wide = v0.width > v0.height * 1.1, viewport = page.getViewport({ scale: (wide ? 2600 : 1500) / v0.width }); // 1500 px ≈ 200–250 dpi; halaman ganda dua kali lebih lebar
  const c = document.createElement('canvas'); c.width = Math.round(viewport.width); c.height = Math.min(9000, Math.round(viewport.height)); let m;
  try { const g = c.getContext('2d', { willReadFrequently: true }); await page.render({ canvasContext: g, viewport }).promise; m = { buf: g.getImageData(0, 0, c.width, c.height).data.buffer, w: c.width, h: c.height, rtl }; } finally { c.width = c.height = 0; }
  const { lines } = await o.prep.run(m); let out = '';
  for (const l of lines) {
    const { data } = await w.recognize(l.img), t = ocrClean(data.text, rtl), letters = (t.match(/\p{L}/gu) || []).length;
    if (!t || data.confidence < 25 || (data.confidence < 45 && letters < 4) || (l.side && letters < 3)) continue; // noda, hiasan, nomor baris
    out += (l.p || /^[(\[]\s*[0-9٠-٩]+\s*[)\]]/.test(t) ? '\n\n' : ' ') + t;
  }
  return out.trim();
}
/* → { text, done, total, all }. key: simpan/lanjutkan. have: teks asli per halaman; hanya halaman yang rusak/kosong di-OCR. */
async function ocrPdf(file, { key, stamp = '', maxPages = 5000, have = {}, signal, onProgress } = {}) {
  pdfjs ??= await import('/vendor/pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.mjs';
  clearTimeout(ocrIdle); ocrUsers++; const abort = () => { if (signal?.aborted) throw new DOMException('dihentikan', 'AbortError'); }; let doc = null;
  try {
    const lang = ocrLang(), rtl = lang !== 'ind', old = key ? await DB.get('ocr', key) : null, same = old && old.v === OCR_VER && old.stamp === stamp && old.lang === lang;
    const pages = !same ? {} : old.z ? JSON.parse(await gunzip(old.z, old.gz)) : old.pages, meta = { id: key, v: OCR_VER, stamp, lang };
    doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    const total = Math.min(maxPages, doc.numPages), need = n => have[n] === undefined || pageBad(have[n]); let next = 1, done = 0, fresh = 0, left = 0; const t0 = Date.now();
    for (let n = 1; n <= total; n++) if (need(n) && pages[n] === undefined) left++;
    const o = left ? await ocrStart() : null;
    const run = async w => {
      while (next <= total) {
        abort(); const n = next++;
        if (need(n) && pages[n] === undefined) {
          const page = await doc.getPage(n); try { pages[n] = await ocrPage(o, w, page, rtl); } finally { page.cleanup(); }
          left--; if (++fresh % 10 === 0 && key) await DB.put('ocr', { ...meta, pages });
        }
        done++; onProgress?.({ done, total, left: fresh > 2 ? (Date.now() - t0) / fresh * left : 0 });
      }
    };
    const results = await Promise.allSettled((o ? o.ws : [null]).map(run)), bad = results.find(r => r.status === 'rejected');
    if (key && fresh) await DB.put('ocr', bad ? { ...meta, pages } : { ...meta, ...await gzip(JSON.stringify(pages)) });
    if (bad) throw bad.reason;
    let text = ''; for (let n = 1; n <= total; n++) text += `\n\n[Halaman ${n}]\n` + (need(n) ? pages[n] || '' : have[n]);
    return { text: text.trim(), done, total, all: doc.numPages };
  } finally { doc?.destroy(); ocrUsers--; if (!ocrUsers) ocrIdle = setTimeout(() => { if (!ocrUsers) ocrClose(); }, 20000); } // bebaskan memori
}
/* PDF dari pengguna (lampiran, sumber terjemah): teks asli bila ada, OCR untuk halaman hasil scan. */
async function pdfTextOrOcr(f, max, maxPages) {
  const text = await pdfToText(f, max), have = splitPages(text), n = Object.keys(have).length, bad = badPages(text);
  if (n && bad < n && !(bad >= 3 && bad > n * .1)) return { text, ocr: false };
  const r = await ocrPdf(f, { maxPages, have, onProgress: p => showBanner(`OCR “${f.name}”: halaman ${p.done}/${p.total}…`) });
  return { text: bareLen(r.text) ? r.text : '', ocr: true, cut: r.all > r.total ? r.total : 0, all: r.all };
}
