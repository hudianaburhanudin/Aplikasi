import * as pdfjs from './lib/pdf.min.mjs';
pdfjs.GlobalWorkerOptions.workerSrc = new URL('./lib/pdf.worker.min.mjs', import.meta.url).href;

const $ = id => document.getElementById(id);
const LS = { key: 'kb_key', model: 'kb_model', style: 'kb_style', data: 'kb_data' };

const DEFAULT_STYLE = `Kamu adalah muhaqqiq kitab Arab sekaligus penerjemah ke bahasa Indonesia.

TUGAS 1 — Transkripsi berharakat:
- Salin teks Arab dari halaman yang diberikan, ALINEA PER ALINEA, sesuai urutan di kitab.
- Beri harakat penuh (fathah, dhammah, kasrah, sukun, syaddah, tanwin) yang benar menurut kaidah nahwu (i'rab sesuai kedudukan kata) dan shorof (wazan, bina' ma'lum/majhul, i'lal, idgham). Jika teks sumber sudah berharakat sebagian, periksa dan lengkapi.
- Jangan menambah atau membuang isi. Jangan memperbaiki redaksi penulis. Pertahankan urutan.
- Huruf akhir kalimat/waqaf pada akhir alinea: tetap diberi harakat i'rab, kecuali memang mabni sukun.
- Ayat Al-Qur'an dalam ﴿ ﴾ dengan rujukan [السورة، الآية N]; hadis dalam « ». Syair: satu alinea, pemisah hemistich "…" dan antarbait "◆".
- Penanda catatan kaki (١) (٢) tetap di dalam teks Arab; isi catatan kaki jadi item jenis "fn" (Arab saja, terjemah "").
- Jika tulisan buram/rusak/janggal, jangan menebak diam-diam: ambil bacaan paling mungkin dan catat di "catatan" (halaman, kata, alasan).

TUGAS 2 — Terjemah Indonesia PER ALINEA:
- Satu alinea Arab = satu alinea terjemah. Bahasa Indonesia baku, mengalir, setia pada makna, ringkas, tanpa tambahan tafsir pribadi.
- Istilah fiqih/nahwu/hadis yang lazim dipertahankan (mis. wajib, sunnah, mudhaf, fa'il); beri padanan Indonesia bila perlu dalam kurung sekali saja.
- Terjemah ayat dalam tanda kutip dengan rujukan (surah: ayat). Hadis dalam tanda kutip.
- Jangan memakai kalimat pembuka/penutup AI. Tanpa pujian, tanpa komentar.

GAYA BAKU (diambil dari hasil-hasil Anda sebelumnya di folder Terjemah):
- Harakat lengkap termasuk tanwin, syaddah, dan tanda waqaf akhir kalimat sesuai i'rab; hamzah qatha'/washal ditulis benar (إِنَّ، الْـ، ٱ bila perlu).
- Penanda pemisah ٭ dalam teks sumber dipertahankan; penanda judul kecil dalam kurung seperti (صِفَةُ سَفُوفٍ) dan (وَبَعْدُ) dipertahankan di Arab, dan diterjemahkan di awal alinea terjemah: (Resep serbuk) …, (Amma ba'du) ….
- Shalawat ﷺ dan singkatan dipertahankan di Arab; di terjemah: "Nabi ﷺ", "as." untuk nabi lain, "ra." tidak dipakai kecuali ditulis sumber.
- Nama orang/tempat ditransliterasi gaya Indonesia: Abu Muhammad, Abdul Muththalib, Hasyim, Tha'if, Habasyah; ‘ain ditulis ‘ dan hamzah ditulis ' (Ka‘b, Lu'ayy, Sa‘d). Rangkaian nasab diterjemahkan lengkap dengan "bin".
- Terjemah: kalimat Indonesia yang mengalir dan baku, gabungkan jumlah-jumlah pendek menjadi kalimat wajar; jangan menerjemahkan kata per kata; jangan menambah penjelasan. Ayat/hadis dalam terjemah memakai « » atau tanda kutip, dengan rujukan.
- Judul bab/subbab: terjemah singkat sebagai judul (tanpa titik), mis. "Isra Mikraj, Tha'if, dan Aqabah".

Jenis item: "h1" (judul bab), "h2" (subjudul), "p" (alinea), "fn" (catatan kaki).`;

const FORMAT = `Keluarkan HANYA satu objek JSON valid (tanpa pagar kode, tanpa teks lain):
{
 "patch_sebelumnya": null,
 "items": [ {"jenis":"p","arab":"...","indonesia":"...","hal":1} ],
 "istilah_baru": [{"arab":"الْمُضَافُ","indonesia":"mudhaf"}],
 "catatan": ["hal 2: kata ... diragukan karena ..."]
}
Aturan:
- "istilah_baru": istilah teknis/nama penting yang kamu putuskan terjemahannya di segmen ini (maks. 15), agar konsisten di segmen berikut. Jangan ulangi yang sudah ada di daftar istilah.
- "hal" = nomor urut halaman dalam kiriman ini (1 = halaman pertama).
- Kalimat yang terputus di akhir halaman terakhir: tulis apa adanya tanpa dilengkapi.
- Jika alinea terakhir dari segmen SEBELUMNYA (diberikan di bawah) ternyata berlanjut di awal halaman pertama kiriman ini, isi "patch_sebelumnya" dengan {"arab":"<teks Arab lengkap berharakat alinea itu>","indonesia":"<terjemah lengkapnya>"} dan JANGAN mengulang bagian itu di items. Jika tidak berlanjut, biarkan null.`;

const DEFAULT_EX = `Contoh 1 (matan sejarah):
ARAB: قَالَ أَبُو مُحَمَّدٍ عَبْدُ الْمَلِكِ بْنُ هِشَامٍ: هَذَا كِتَابُ سِيرَةِ رَسُولِ اللَّهِ ﷺ — مُحَمَّدِ بْنِ عَبْدِ اللَّهِ بْنِ عَبْدِ الْمُطَّلِبِ. وَاسْمُ عَبْدِ الْمُطَّلِبِ: شَيْبَةُ بْنُ هَاشِمٍ.
INDONESIA: Abu Muhammad Abdul Malik bin Hisyam berkata: Ini kitab sirah Rasulullah ﷺ — Muhammad bin Abdullah bin Abdul Muththalib. Nama Abdul Muththalib adalah Syaibah bin Hasyim.

Contoh 2 (judul + alinea ringkas):
ARAB: الْإِسْرَاءُ وَالْمِعْرَاجُ وَالطَّائِفُ وَالْعَقَبَةُ
INDONESIA: Isra Mikraj, Tha'if, dan Aqabah
ARAB: وَمَاتَ أَبُو طَالِبٍ وَخَدِيجَةُ فِي عَامٍ وَاحِدٍ، فَاشْتَدَّ الْبَلَاءُ. وَخَرَجَ إِلَى الطَّائِفِ فَرَدَّتْهُ ثَقِيفٌ.
INDONESIA: Abu Thalib dan Khadijah wafat dalam satu tahun, sehingga cobaan semakin berat. Beliau pergi ke Tha'if, tetapi Tsaqif menolaknya.

Contoh 3 (teks dengan penanda ٭ dan judul kecil):
ARAB: (صِفَةُ سَفُوفٍ) يَقْطَعُ الْبَلْغَمَ، وَيُقَوِّي الْمَعِدَةَ، وَيَطْرُدُ الرِّيَاحَ ٭ فُلْفُلٌ وَزَنْجَبِيلٌ مَدْقُوقَيْنِ أَجْزَاءً سَوَاءً، وَقَدْرُهُمَا سُكَّرٌ أَبْيَضُ.
INDONESIA: (Resep serbuk) yang memutus dahak, menguatkan lambung, dan mengusir angin: lada dan jahe yang ditumbuk dengan bagian yang sama, ditambah gula putih seberat keduanya.`;
const L2 = { ctx: 'kb_ctx', gloss: 'kb_gloss', ex: 'kb_ex' };
['ctx','gloss'].forEach(k => $(k).value = localStorage.getItem(L2[k]) || '');
$('ex').value = localStorage.getItem(L2.ex) ?? DEFAULT_EX;
['ctx','gloss','ex'].forEach(k => $(k).onchange = () => localStorage.setItem(L2[k], $(k).value));
$('verify').checked = localStorage.getItem('kb_verify') !== '0';
$('verify').onchange = () => localStorage.setItem('kb_verify', $('verify').checked ? '1' : '0');

function systemPrompt() {
  return $('style').value
    + ($('ctx').value.trim() ? '\n\nKONTEKS KITAB INI:\n' + $('ctx').value.trim() : '')
    + ($('gloss').value.trim() ? '\n\nDAFTAR ISTILAH (wajib konsisten; format "Arab = Indonesia"):\n' + $('gloss').value.trim() : '')
    + ($('ex').value.trim() ? '\n\nCONTOH ACUAN GAYA (hasil yang sudah disetujui; tiru gayanya, jangan disalin isinya):\n' + $('ex').value.trim() : '')
    + '\n\n' + FORMAT;
}

let data = JSON.parse(localStorage.getItem(LS.data) || '{"items":[],"notes":[],"next":1}');
let pdf = null, abort = null;

$('key').value = localStorage.getItem(LS.key) || '';
$('model').value = localStorage.getItem(LS.model) || 'claude-sonnet-5-5';
$('style').value = localStorage.getItem(LS.style) || DEFAULT_STYLE;
$('from').value = data.next || 1;
$('key').onchange = () => localStorage.setItem(LS.key, $('key').value.trim());
$('model').onchange = () => localStorage.setItem(LS.model, $('model').value);
$('style').onchange = () => localStorage.setItem(LS.style, $('style').value);
$('resetStyle').onclick = () => { $('style').value = DEFAULT_STYLE; localStorage.setItem(LS.style, DEFAULT_STYLE); };

const save = () => localStorage.setItem(LS.data, JSON.stringify(data));
const status = t => $('status').textContent = t;
const esc = s => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

function render() {
  $('out').innerHTML = data.items.map((it, i) => `
    <div class="blk ${it.jenis}" data-i="${i}">
      <div class="tag">${it.jenis} · hal PDF ${it.pdfHal ?? ''}</div>
      <p class="ar" contenteditable data-f="arab">${esc(it.arab)}</p>
      ${it.indonesia ? `<p class="id" contenteditable data-f="indonesia">${esc(it.indonesia)}</p>` : ''}
    </div>`).join('');
  $('count').textContent = `(${data.items.length} bagian; lanjut dari halaman PDF ${data.next})`;
  $('checks').innerHTML = data.notes.length ? '<b>Perlu dicek dengan kitab:</b><br>' + data.notes.map(esc).join('<br>') : '';
}
$('out').addEventListener('input', e => {
  const b = e.target.closest('.blk'); if (!b) return;
  data.items[+b.dataset.i][e.target.dataset.f] = e.target.textContent; save();
});
render();

$('file').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  status('Membaca PDF…');
  try {
    pdf = await pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
    if (!$('title').value) $('title').value = f.name.replace(/\.pdf$/i, '');
    status(`PDF dimuat: ${pdf.numPages} halaman.`);
    $('go').disabled = $('auto').disabled = false;
    $('upto').value = pdf.numPages;
  } catch (err) { status('Gagal membaca PDF: ' + err.message); }
};

async function pageImage(n) {
  const p = await pdf.getPage(n);
  const base = p.getViewport({ scale: 1 });
  const scale = Math.min(2.2, 1800 / Math.max(base.width, base.height) * 1.0 + 0.0);
  const vp = p.getViewport({ scale: Math.max(scale, 1.5) });
  const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
  await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
  return c.toDataURL('image/jpeg', 0.85).split(',')[1];
}
async function pageText(n) {
  const t = await (await pdf.getPage(n)).getTextContent();
  return t.items.map(i => i.str).join(' ').replace(/\s+/g, ' ').trim();
}

function parseJSON(s) {
  s = s.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  return JSON.parse(s.slice(a, b + 1));
}

async function callClaude(content, onDelta, system = systemPrompt()) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST', signal: abort.signal,
    headers: {
      'content-type': 'application/json',
      'x-api-key': $('key').value.trim(),
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true'
    },
    body: JSON.stringify({
      model: $('model').value, max_tokens: 32000, stream: true,
      system,
      messages: [{ role: 'user', content }]
    })
  });
  if (!res.ok) throw new Error(`API ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const rd = res.body.getReader(), dec = new TextDecoder();
  let buf = '', out = '';
  for (;;) {
    const { done, value } = await rd.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split('\n'); buf = lines.pop();
    for (const l of lines) {
      if (!l.startsWith('data:')) continue;
      try {
        const j = JSON.parse(l.slice(5));
        if (j.type === 'content_block_delta' && j.delta.text) { out += j.delta.text; onDelta(out.length); }
        if (j.type === 'error') throw new Error(j.error.message);
      } catch (e) { if (e.message && !(e instanceof SyntaxError)) throw e; }
    }
  }
  return out;
}

const VERIFY_SYS = `Kamu pemeriksa harakat (muhaqqiq nahwu & shorof). Terima daftar teks Arab berharakat bernomor. Periksa setiap kata: i'rab sesuai kedudukan, wazan/bina' shorof, syaddah, tanwin, hamzah, harakat yang hilang atau salah. Perbaiki HANYA yang jelas salah; jangan mengubah huruf, kata, urutan, atau redaksi. Keluarkan HANYA JSON: {"koreksi":[{"n":0,"arab":"<teks lengkap hasil perbaikan>","alasan":"kata X: ... karena ..."}]}. Bila semua benar: {"koreksi":[]}.`;
async function verifyHarakat(start, from, to) {
  const part = data.items.slice(start).map((it, n) => ({ n, arab: it.arab })).filter(x => x.arab);
  if (!part.length) return;
  try {
    status(`Halaman ${from}–${to}: memeriksa harakat…`);
    const raw = await callClaude([{ type: 'text', text: JSON.stringify(part) }], () => {}, VERIFY_SYS);
    const k = parseJSON(raw).koreksi || [];
    for (const c of k) { const it = data.items[start + c.n]; if (it && c.arab) { it.arab = c.arab; data.notes.push(`Segmen ${from}–${to} (dikoreksi pemeriksa): ${c.alasan}`); } }
  } catch (e) { if (e.name === 'AbortError') throw e; data.notes.push(`Segmen ${from}–${to}: pemeriksaan harakat gagal (${e.message.slice(0, 60)}); periksa manual.`); }
}
async function runSegment(from, to) {
  const content = [];
  for (let n = from; n <= to; n++) {
    status(`Menyiapkan halaman ${n}…`);
    const [img, txt] = await Promise.all([pageImage(n), pageText(n)]);
    content.push({ type: 'text', text: `— Halaman ${n - from + 1} dalam kiriman (halaman PDF ${n}) —` });
    content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: img } });
    if (txt.length > 30) content.push({ type: 'text', text: `Teks yang terbaca otomatis dari PDF (bisa salah urutan/huruf; gambar adalah acuan utama):\n${txt}` });
  }
  const last = [...data.items].reverse().find(i => i.jenis === 'p');
  content.push({ type: 'text', text:
    'Kerjakan halaman-halaman di atas sesuai aturan.' +
    (last ? `\n\nAlinea terakhir segmen sebelumnya (untuk memeriksa kalimat terputus):\n${last.arab}` : '\n\n(Ini segmen pertama.)') });
  let r, err;
  for (let t = 1; t <= 4; t++) {           // coba ulang otomatis bila gagal / JSON rusak / batas laju
    try {
      status(`Halaman ${from}–${to}: memproses${t > 1 ? ` (percobaan ${t})` : ''}…`);
      const raw = await callClaude(content, n => status(`Halaman ${from}–${to}: ${n} karakter diterima…`));
      r = parseJSON(raw); break;
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      err = e;
      if (/API 4(01|00|03)/.test(e.message)) throw e;   // kunci/permintaan salah: jangan diulang
      const wait = (/429|529|overloaded/i.test(e.message) ? 30 : 5) * t;
      for (let w = wait; w > 0; w--) { status(`Gagal (${e.message.slice(0, 80)}). Mengulang ${w} dtk…`); await new Promise(x => setTimeout(x, 1000)); if (abort.signal.aborted) throw new DOMException('', 'AbortError'); }
    }
  }
  if (!r) throw err;
  if (r.patch_sebelumnya && last) { last.arab = r.patch_sebelumnya.arab; last.indonesia = r.patch_sebelumnya.indonesia; }
  for (const it of r.items || []) data.items.push({ jenis: it.jenis || 'p', arab: it.arab, indonesia: it.indonesia || '', pdfHal: from + (it.hal || 1) - 1 });
  for (const c of r.catatan || []) data.notes.push(`Segmen ${from}–${to}: ${c}`);
  const baru = (r.istilah_baru || []).filter(t => t.arab && t.indonesia && !$('gloss').value.includes(t.arab));
  if (baru.length) { $('gloss').value = ($('gloss').value.trim() + '\n' + baru.map(t => `${t.arab} = ${t.indonesia}`).join('\n')).trim(); localStorage.setItem(L2.gloss, $('gloss').value); }
  if ($('verify').checked) await verifyHarakat(data.items.length - (r.items || []).length, from, to);
  data.next = to + 1; $('from').value = data.next; save(); render();
}

async function run(auto) {
  if (!$('key').value.trim()) return status('Isi kunci API dulu.');
  localStorage.setItem(LS.key, $('key').value.trim());
  const per = Math.min(8, +$('per').value || 4);
  const lastPage = Math.min(pdf.numPages, +$('upto').value || pdf.numPages);
  data.next = Math.max(1, +$('from').value || 1);
  abort = new AbortController();
  $('go').disabled = $('auto').disabled = true; $('stop').disabled = false;
  let wl = null; try { wl = await navigator.wakeLock?.request('screen'); } catch {}
  try {
    do {
      const from = data.next, to = Math.min(lastPage, from + per - 1);
      if (from > lastPage) break;
      await runSegment(from, to);
      if (auto) { status(`Selesai ${from}–${to}. Lanjut otomatis…`); if (data.next > lastPage) break; }
    } while (auto);
    status(data.next > lastPage ? 'SELESAI: seluruh halaman terproses. Unduh Word di bawah.' : `Segmen selesai. Lanjut dari halaman ${data.next}.`);
  } catch (err) {
    status(err.name === 'AbortError' ? `Dihentikan. Hasil tersimpan; lanjut dari halaman ${data.next}.` : `Berhenti: ${err.message}\nHasil sebelumnya aman; tekan lagi untuk melanjutkan dari halaman ${data.next}.`);
  } finally { $('go').disabled = $('auto').disabled = !pdf; $('stop').disabled = true; wl?.release?.(); }
}
$('go').onclick = () => run(false);
$('auto').onclick = () => run(true);
$('stop').onclick = () => abort && abort.abort();
$('clr').onclick = () => { if (confirm('Hapus semua hasil tersimpan?')) { data = { items: [], notes: [], next: 1 }; $('from').value = 1; save(); render(); } };
$('prn').onclick = () => window.print();


// ---------- Word .docx asli (B5, RTL, nomor halaman) ----------
function loadJSZip() {
  return window.JSZip ? Promise.resolve(window.JSZip) : new Promise((ok, no) => {
    const e = document.createElement('script'); e.src = './lib/jszip.min.js';
    e.onload = () => ok(window.JSZip); e.onerror = () => no(new Error('JSZip gagal dimuat')); document.head.appendChild(e);
  });
}
const x = t => esc(t).replace(/"/g, '&quot;');
function arPara(it) {
  const sz = it.jenis === 'h1' ? 32 : it.jenis === 'h2' ? 26 : it.jenis === 'fn' ? 18 : 24;
  const jc = it.jenis.startsWith('h') ? 'center' : 'both';
  const pb = it.jenis === 'h1' ? '<w:pageBreakBefore/>' : '';
  return `<w:p><w:pPr>${pb}<w:bidi/><w:spacing w:after="80" w:line="384" w:lineRule="auto"/><w:jc w:val="${jc}"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Amiri" w:hAnsi="Amiri" w:cs="Amiri"/><w:b/><w:bCs/><w:rtl/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr><w:t xml:space="preserve">${x(it.arab)}</w:t></w:r></w:p>`;
}
function idPara(it) {
  const h = it.jenis.startsWith('h');
  return `<w:p><w:pPr><w:spacing w:after="200" w:line="300" w:lineRule="auto"/><w:jc w:val="${h ? 'center' : 'both'}"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/>${h ? '<w:b/><w:i/>' : ''}<w:sz w:val="20"/></w:rPr><w:t xml:space="preserve">${x(it.indonesia)}</w:t></w:r></w:p>`;
}
async function buildDocx() {
  const JSZip = await loadJSZip();
  const body = data.items.map(it => arPara(it) + (it.indonesia ? idPara(it) : '')).join('');
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const sect = '<w:sectPr><w:footerReference w:type="default" r:id="rId1"/><w:pgSz w:w="9979" w:h="14173"/><w:pgMar w:top="1134" w:right="1021" w:bottom="1134" w:left="1247" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>';
  const z = new JSZip();
  z.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/></Types>');
  z.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  z.file('word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/></Relationships>');
  z.file('word/settings.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings ${W}><w:mirrorMargins/></w:settings>`);
  z.file('word/footer1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${W}><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/><w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:t>1</w:t></w:r><w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>`);
  z.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${body}${sect}</w:body></w:document>`);
  return z.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
const docName = () => `${new Date().toISOString().slice(0, 10)}-${($('title').value || 'kitab').trim().replace(/\s+/g, '-')}-berharakat-terjemah.docx`;

$('dl').onclick = async () => {
  if (!data.items.length) return status('Belum ada hasil.');
  const blob = await buildDocx();
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = docName(); a.click();
  status('Word (.docx) diunduh: ' + docName());
};
$('save').onclick = async () => {
  if (!data.items.length) return status('Belum ada hasil.');
  if (!window.showDirectoryPicker) return status('Peramban ini tidak bisa memilih folder (mis. Safari iPhone). Pakai "Unduh Word (.docx)"; berkas masuk folder Unduhan/Berkas.');
  try {
    const dir = await window.showDirectoryPicker({ mode: 'readwrite' });
    const f = await (await dir.getFileHandle(docName(), { create: true })).createWritable();
    await f.write(await buildDocx()); await f.close();
    status(`Tersimpan di folder "${dir.name}": ${docName()}`);
  } catch (e) { if (e.name !== 'AbortError') status('Gagal menyimpan: ' + e.message); }
};

if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
