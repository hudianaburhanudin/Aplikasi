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

Jenis item: "h1" (judul bab), "h2" (subjudul), "p" (alinea), "fn" (catatan kaki).`;

const FORMAT = `Keluarkan HANYA satu objek JSON valid (tanpa pagar kode, tanpa teks lain):
{
 "patch_sebelumnya": null,
 "items": [ {"jenis":"p","arab":"...","indonesia":"...","hal":1} ],
 "catatan": ["hal 2: kata ... diragukan karena ..."]
}
Aturan:
- "hal" = nomor urut halaman dalam kiriman ini (1 = halaman pertama).
- Kalimat yang terputus di akhir halaman terakhir: tulis apa adanya tanpa dilengkapi.
- Jika alinea terakhir dari segmen SEBELUMNYA (diberikan di bawah) ternyata berlanjut di awal halaman pertama kiriman ini, isi "patch_sebelumnya" dengan {"arab":"<teks Arab lengkap berharakat alinea itu>","indonesia":"<terjemah lengkapnya>"} dan JANGAN mengulang bagian itu di items. Jika tidak berlanjut, biarkan null.`;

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

async function callClaude(content, onDelta) {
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
      system: $('style').value + '\n\n' + FORMAT,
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

$('dl').onclick = () => {
  const body = data.items.map(it => {
    const sz = it.jenis === 'h1' ? 16 : it.jenis === 'h2' ? 13 : it.jenis === 'fn' ? 9 : 12;
    const al = it.jenis.startsWith('h') ? 'center' : 'right';
    const pb = it.jenis === 'h1' ? 'page-break-before:always;' : '';
    return `<p dir="rtl" style="${pb}text-align:${al};font-family:Amiri,'Traditional Arabic';font-size:${sz}pt;font-weight:bold;line-height:160%;margin:0 0 4pt">${esc(it.arab)}</p>` +
      (it.indonesia ? `<p style="font-family:Georgia;font-size:10pt;line-height:125%;margin:0 0 10pt;${it.jenis.startsWith('h') ? 'text-align:center;font-weight:bold;font-style:italic' : ''}">${esc(it.indonesia)}</p>` : '');
  }).join('\n');
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><style>@page{size:176mm 250mm;margin:20mm 18mm 20mm 22mm}</style></head><body>${body}</body></html>`;
  const d = new Date().toISOString().slice(0, 10);
  const name = `${d}-${($('title').value || 'kitab').trim().replace(/\s+/g, '-')}-berharakat-terjemah.doc`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff', html], { type: 'application/msword' }));
  a.download = name; a.click();
};
