'use strict';
/* ===== OCR PDF hasil scan (Tesseract.js, seluruhnya lokal) =====
   Halaman PDF digambar ke kanvas lalu dibaca 2 pekerja di CPU. Hasil per halaman disimpan (store `ocr`) supaya
   pekerjaan berjam-jam bisa dilanjutkan. Kualitas: teks Arab tanpa harakat baik; teks berharakat jauh lebih banyak salah. */
const OCR_W = 1500, OCR_MINCONF = 35;
const ocrLang = () => settings.ocrLang || 'ara';
const bareLen = t => t.replace(/\[Halaman \d+\]/g, '').replace(/\s/g, '').length; // panjang teks tanpa penanda halaman
let ocrPool = null, ocrPoolLang = '', ocrLib = null, ocrIdle = 0, ocrUsers = 0;
function ocrLoadLib() {
  return ocrLib ??= new Promise((res, rej) => { const s = document.createElement('script'); s.src = '/vendor/tess/tesseract.min.js'; s.onload = res; s.onerror = () => { ocrLib = null; rej(new Error('mesin OCR tidak bisa dimuat')); }; document.head.append(s); });
}
async function ocrClose() { const p = ocrPool; ocrPool = null; if (p) for (const w of await p.catch(() => [])) await w.terminate().catch(() => {}); }
async function ocrWorkers() {
  await ocrLoadLib(); const lang = ocrLang();
  if (ocrPool && ocrPoolLang !== lang && ocrUsers <= 1) await ocrClose();
  if (!ocrPool) {
    ocrPoolLang = lang; const n = Math.min(2, Math.max(1, (navigator.hardwareConcurrency || 2) >> 1)), base = location.origin + '/vendor/tess';
    ocrPool = Promise.all(Array.from({ length: n }, () => Tesseract.createWorker(lang.split('+'), 1, { workerPath: base + '/worker.min.js', corePath: base + '/tesseract-core-simd-lstm.wasm.js', langPath: base, gzip: true, cacheMethod: 'none', workerBlobURL: false, errorHandler: () => {} })));
    ocrPool.catch(() => { ocrPool = null; });
  }
  return ocrPool;
}
async function ocrCanvas(w, canvas) {
  const read = async psm => { await w.setParameters({ tessedit_pageseg_mode: psm }); const { data } = await w.recognize(canvas); return { t: data.text.trim(), c: data.confidence }; };
  let a = await read('3'); if (a.c < 60) { const b = await read('6'); if (b.c > a.c) a = b; } // tata letak otomatis; bila ragu, anggap satu kolom
  return a.c < OCR_MINCONF ? '' : a.t.replace(/[‎‏‪-‮⁦-⁩]/g, '');
}
/* → { text, done, total }. key: simpan/lanjutkan hasil per halaman. maxPages: batasi (lampiran obrolan). */
async function ocrPdf(file, { key, stamp = '', maxPages = 5000, signal, onProgress } = {}) {
  pdfjs ??= await import('/vendor/pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.mjs';
  clearTimeout(ocrIdle); ocrUsers++;
  const abort = () => { if (signal?.aborted) throw new DOMException('dihentikan', 'AbortError'); };
  let doc = null;
  try {
    const lang = ocrLang(), old = key ? await DB.get('ocr', key) : null, rec = old && old.stamp === stamp && old.lang === lang ? old : { id: key, stamp, lang, pages: {} };
    doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    const total = Math.min(maxPages, doc.numPages), workers = await ocrWorkers(), save = async () => { if (key) await DB.put('ocr', rec); };
    let next = 1, done = 0, fresh = 0; const t0 = Date.now();
    const run = async w => {
      while (next <= total) {
        abort(); const n = next++;
        if (rec.pages[n] === undefined) {
          const page = await doc.getPage(n), v0 = page.getViewport({ scale: 1 }), viewport = page.getViewport({ scale: OCR_W / v0.width });
          const c = document.createElement('canvas'); c.width = Math.round(viewport.width); c.height = Math.round(viewport.height);
          try { await page.render({ canvasContext: c.getContext('2d', { willReadFrequently: true }), viewport }).promise; rec.pages[n] = await ocrCanvas(w, c); }
          finally { c.width = c.height = 0; page.cleanup(); }
          if (++fresh % 10 === 0) await save();
        }
        done++; onProgress?.({ done, total, left: fresh > 2 ? (Date.now() - t0) / fresh * (total - done) : 0 });
      }
    };
    const results = await Promise.allSettled(workers.map(run)); await save();
    const bad = results.find(r => r.status === 'rejected'); if (bad) throw bad.reason;
    let text = ''; for (let n = 1; n <= total; n++) text += `\n[Halaman ${n}]\n` + (rec.pages[n] || '');
    return { text: text.trim(), done, total, all: doc.numPages };
  } finally {
    doc?.destroy(); ocrUsers--; if (!ocrUsers) ocrIdle = setTimeout(() => { if (!ocrUsers) ocrClose(); }, 20000); // bebaskan memori
  }
}
/* PDF dari pengguna (lampiran, sumber terjemah): teks asli bila ada, OCR bila hasil scan. */
async function pdfTextOrOcr(f, max, maxPages) {
  const text = await pdfToText(f, max); if (bareLen(text) >= 30) return { text, ocr: false };
  const r = await ocrPdf(f, { maxPages, onProgress: p => showBanner(`OCR “${f.name}”: halaman ${p.done}/${p.total}…`) });
  return { text: bareLen(r.text) ? r.text : '', ocr: true, cut: r.all > r.total ? r.total : 0, all: r.all };
}
