'use strict';
/* ===== Terjemah Kitab =====
   Alur seperti pengerjaan kitab di Claude: tiap alinea ditulis ulang BERHARAKAT PENUH, lalu diterjemahkan ke Indonesia
   per alinea; hasil akhir Word B5 (Arab Amiri RTL + terjemah Georgia). Bacaan meragukan dicatat, tidak ditebak diam-diam. */
let works = [], tw = null, trRun = null;

const TR_DOMAINS = {
  umum: ['Umum', ''],
  fikih: ['Fikih', 'thaharah = bersuci; hadats = hadas; najis; rukun; syarat; wajib; sunnah; makruh; haram; mubah; shahih = sah; fasid/batil = rusak/tidak sah; ijma\' = kesepakatan ulama; qiyas = analogi hukum; khilaf = perbedaan pendapat; qaul jadid/qadim; ashhab = para pengikut madzhab; al-ashah/al-madzhab = pendapat yang lebih sahih/kuat'],
  hadis: ['Hadis & Musthalah', 'sanad; matan; rawi = perawi; shahih; hasan; dha\'if = lemah; maudhu\' = palsu; marfu\'; mauquf; maqthu\'; mutawatir; ahad; takhrij; jarh wa ta\'dil; tsiqah = terpercaya; mudallis'],
  tafsir: ['Tafsir & Ulumul Qur\'an', 'asbabun nuzul = sebab turun ayat; makkiyyah; madaniyyah; nasikh-mansukh; muhkam; mutasyabih; ta\'wil; qira\'at; tafsir bil ma\'tsur; ijmal; tafshil'],
  nahwu: ['Nahwu & Sharaf', 'fi\'il madhi/mudhari\'/amr; isim; harf; mubtada\'; khabar; fa\'il; maf\'ul bih; marfu\'; manshub; majrur; mabni; mu\'rab; idhafah; na\'at; man\'ut; hal; tamyiz; badal; \'athaf; taukid (pertahankan istilah, jelaskan singkat)'],
  akidah: ['Akidah & Tauhid', 'tauhid; sifat wajib/mustahil/jaiz; ilahiyyat; nubuwwat; sam\'iyyat; dzat; sifat; af\'al; jauhar; \'aradh; hudust = baru/makhluk; qidam = terdahulu tanpa awal; baqa\''],
  tasawuf: ['Tasawuf & Akhlak', 'maqam; hal = keadaan batin; tazkiyatun nafs = penyucian jiwa; muraqabah; muhasabah; ikhlas; tawakkal; zuhud; wara\'; shabar; syukur; thariqah; mursyid; dzikir; faqr'],
  sirah: ['Sirah & Sejarah', 'ghazwah = perang yang diikuti Nabi; sariyyah; hijrah; bai\'at; khulafa\'ur rasyidin; tabi\'in; tabi\'ut tabi\'in'],
};
const TR_KIND = { h1: 'Judul bab', h2: 'Subjudul', p: 'Alinea', fn: 'Catatan kaki' };

const TR_SYSTEM = `Kamu adalah penerjemah dan pemberi harakat kitab-kitab Arab klasik (turats) ke bahasa Indonesia untuk kalangan pesantren. Untuk SETIAP alinea yang diberikan:
1. ARAB: tulis ulang teks Arab dengan harakat penuh yang benar menurut nahwu dan shorof (juga bila sebagian sudah berharakat: periksa dan lengkapi). Isi, urutan, dan kata-kata TIDAK boleh diubah, ditambah, atau dibuang; hanya menambahkan harakat.
2. TERJEMAH: terjemahkan utuh (bukan ringkasan) ke bahasa Indonesia baku yang jelas dan setia pada makna.
Aturan:
- Ayat Al-Qur'an dalam ﴿ ﴾ beserta rujukan [السورة، الآية N] dipertahankan; terjemah ayat ditulis dalam tanda kutip diikuti (nama surah: nomor ayat).
- Hadis dalam « » dipertahankan; terjemahkan matannya dan sebutkan perawinya bila ada di teks.
- Syair: satu paragraf; pemisah hemistich "…" dan pemisah antarbait "◆".
- ﷺ ditulis "shallallahu 'alaihi wa sallam"; رضي الله عنه/عنها/عنهم → "radhiyallahu 'anhu/'anha/'anhum"; رحمه الله → "rahimahullah"; تعالى → "ta'ala"; سبحانه → "subhanahu".
- Istilah keilmuan: pakai padanan lazim di pesantren (transliterasi), ikuti glosarium; beri penjelasan singkat dalam kurung hanya bila perlu agar makna jelas.
- Nama orang dan nama kitab ditransliterasi, bukan diterjemahkan.
- Penanda catatan kaki seperti (١) tetap berada di tempatnya.
- Bila teks sumber tampak rusak atau janggal (huruf hilang, kata terpotong, bacaan diragukan), JANGAN menebak diam-diam: beri bacaan paling mungkin lalu catat di CATATAN (kata — alasan).
- Jangan menambah tafsir, komentar, atau isi yang tidak ada di teks.
Format keluaran WAJIB persis seperti ini, tanpa tambahan apa pun:
ARAB:
(teks Arab berharakat)
TERJEMAH:
(terjemah Indonesia)
CATATAN:
(kosongkan bila tidak ada; satu baris per bacaan yang diragukan)`;

/* ---------- Sumber teks ---------- */
function parseSource(text) {
  text = text.replace(/\r/g, '').replace(/[‎‏]/g, '').replace(/^\[Halaman \d+\]\s*$/gm, '').trim();
  const blocks = /\n\s*\n/.test(text) ? text.split(/\n\s*\n/).map(b => b.replace(/\n+/g, ' ')) : text.split('\n');
  const items = []; let m;
  for (let b of blocks) {
    b = b.replace(/[ \t]+/g, ' ').trim(); if (!b) continue; let k = 'p';
    if ((m = b.match(/^(#{1,2})\s+(.*)$/))) { k = m[1].length === 1 ? 'h1' : 'h2'; b = m[2]; }
    else if (/^[\(\[]\s*[0-9٠-٩]+\s*[\)\]]/.test(b)) k = 'fn';
    else if (b.length < 80 && /^(كتاب|الكتاب)\s/.test(b)) k = 'h1';
    else if (b.length < 80 && /^(باب|الباب|فصل|مطلب|فرع|تنبيه|مسألة)(\s|$)/.test(b)) k = 'h2';
    items.push({ id: uid(), k, src: b, ar: '', idn: '', notes: [], state: 'todo' });
  }
  return items;
}
async function readSourceFile(f) {
  readSourceFile.ocr = null;
  if (/\.docx$/i.test(f.name)) {
    const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const z = await DOCS.unzipText(await f.arrayBuffer(), ['word/document.xml', 'word/footnotes.xml']);
    if (!z['word/document.xml']) throw new Error('word/document.xml tidak ditemukan');
    const parse = x => new DOMParser().parseFromString(x, 'application/xml');
    const txt = p => [...p.getElementsByTagNameNS(W, '*')].filter(n => ['t', 'tab', 'br'].includes(n.localName)).map(n => n.localName === 't' ? n.textContent : ' ').join('');
    const lines = [], body = parse(z['word/document.xml']).getElementsByTagNameNS(W, 'body')[0];
    for (const p of body.children) {
      if (p.localName !== 'p') continue; const t = txt(p).trim(); if (!t) continue;
      const st = p.getElementsByTagNameNS(W, 'pStyle')[0]?.getAttributeNS(W, 'val') || '';
      lines.push((/^(Heading1|Title|1)$/i.test(st) ? '# ' : /^(Heading2|2)$/i.test(st) ? '## ' : '') + t);
    }
    if (z['word/footnotes.xml']) for (const fn of parse(z['word/footnotes.xml']).getElementsByTagNameNS(W, 'footnote')) {
      const id = +fn.getAttributeNS(W, 'id'); if (id < 1) continue;
      const t = [...fn.getElementsByTagNameNS(W, 'p')].map(txt).join(' ').trim(); if (t) lines.push(`(${id}) ${t}`);
    }
    return lines.join('\n\n');
  }
  if (/\.pdf$/i.test(f.name)) { const r = await pdfTextOrOcr(f, undefined, 100); readSourceFile.ocr = r.ocr ? r : null; return r.text; }
  return readAs(f, 'readAsText');
}

/* ---------- Model ---------- */
async function llm(messages, { signal, onToken } = {}) {
  const r = await fetch('/api/chat', { method: 'POST', signal, body: JSON.stringify({ model: settings.model, messages, stream: true, think: false, options: { temperature: 0.15, num_ctx: settings.ctx } }) });
  if (!r.ok) { let t = await r.text(); try { t = JSON.parse(t).error || t; } catch {} throw new Error(t); }
  const reader = r.body.getReader(), dec = new TextDecoder(); let buf = '', out = '';
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream: true }); let n;
    while ((n = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, n).trim(); buf = buf.slice(n + 1); if (!line) continue;
      let j; try { j = JSON.parse(line); } catch { continue; }
      if (j.error) throw new Error(j.error);
      if (j.message?.content) { out += j.message.content; onToken?.(out); }
    }
  }
  return out;
}
const TR_STYLE = { setia: 'Gaya terjemah: setia pada susunan kalimat Arab (lebih harfiah), tetap dalam bahasa Indonesia yang benar.', mengalir: 'Gaya terjemah: mengalir dan enak dibaca dalam bahasa Indonesia baku, tanpa mengubah makna.' };
const glossOf = w => [TR_DOMAINS[w.domain]?.[1], w.glossary].filter(Boolean).join('\n');
const clip = (s, n) => s.length > n ? '…' + s.slice(-n) : s;
function trMessages(w, it, piece, ctx, refs = []) {
  const gl = glossOf(w);
  const kind = it.k === 'fn' ? 'catatan kaki (tulis ARAB berharakat saja; TERJEMAH dikosongkan)' : it.k === 'p' ? 'alinea' : (TR_KIND[it.k].toLowerCase() + ' (terjemahkan singkat)');
  return [
    { role: 'system', content: TR_SYSTEM + '\n' + (TR_STYLE[w.style] || '') },
    { role: 'user', content: (gl ? `Glosarium (ikuti padanan ini bila istilahnya muncul):\n${gl}\n\n` : '') + (ctx ? `Alinea sebelumnya (HANYA untuk menjaga konsistensi istilah dan alur; jangan diproses ulang):\n${clip(ctx.ar, 400)}\n→ ${clip(ctx.idn, 400)}\n\n` : '') + (refs.length ? `Rujukan dari kitab/buku pengguna (untuk menjaga istilah, tata bahasa, dan gaya; JANGAN disalin kecuali bagian yang sama persis; bila ada teks yang sama persis dengan harakat, ikuti harakatnya):\n${refs.map(h => `--- (${libCite(h)})\n${clip(h.text, 450)}`).join('\n')}\n\n` : '') + `Jenis: ${kind}\nAlinea yang harus diproses:\n${piece}` },
  ];
}
function parseOut(raw, kind) {
  const t = raw.replace(/\r/g, '').replace(/\*\*/g, '').replace(/^```[a-z]*\n?|```$/gim, '').trim();
  let m = t.match(/ARAB\s*:\s*([\s\S]*?)\n\s*TERJEMAH\s*:\s*([\s\S]*?)(?:\n\s*CATATAN\s*:\s*([\s\S]*))?$/i);
  if (!m && kind === 'fn') { m = t.match(/ARAB\s*:\s*([\s\S]*?)(?:\n\s*CATATAN\s*:\s*([\s\S]*))?$/i); if (m) m = [m[0], m[1], '', m[2]]; }
  if (!m || !m[1].trim()) return null;
  const notes = (m[3] || '').split('\n').map(x => x.replace(/^[\s\-•*]+/, '').trim()).filter(x => x && !/^(tidak ada|-|—|kosong)\.?$/i.test(x));
  return { ar: m[1].trim(), idn: (m[2] || '').trim(), notes };
}
const skel = s => s.replace(/[ً-ٰٟـۖ-ۭ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/[^ء-ي٠-٩۰-۹0-9]/g, '');
function lev(a, b) {
  if (a === b) return 0; let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const cur = [i]; for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[b.length];
}
function splitLong(s, max = 1400) {
  if (s.length <= max) return [s];
  const parts = []; let cur = '';
  for (const seg of s.match(/[^.؟!۔:؛]+[.؟!۔:؛]*\s*/g) || [s]) { if (cur && (cur + seg).length > max) { parts.push(cur.trim()); cur = seg; } else cur += seg; }
  if (cur.trim()) parts.push(cur.trim()); return parts;
}

/* Proses satu alinea: berharakat + terjemah, dengan pengecekan agar teks Arab tidak berubah */
async function trItem(w, it, ctl) {
  it.state = 'run'; it.live = ''; it.notes = []; delete it.warn; delete it.err; trRow(it);
  const pieces = splitLong(it.src), ars = [], ids = [], notes = []; let warn = '';
  const prevDone = () => { for (let i = w.items.indexOf(it) - 1; i >= 0; i--) { const p = w.items[i]; if (p.state === 'done' && p.k !== 'fn') return { ar: p.ar, idn: p.idn }; } return null; };
  for (let pi = 0; pi < pieces.length; pi++) {
    const piece = pieces[pi], refs = w.useLib && it.k === 'p' ? await libSearch(piece, 3, 1).catch(() => []) : [], msgs = trMessages(w, it, piece, pi ? { ar: ars.at(-1), idn: ids.at(-1) } : prevDone(), refs);
    let res = null, raw = '';
    for (let attempt = 0; attempt < 2 && !res; attempt++) {
      raw = await llm(attempt ? [...msgs, { role: 'assistant', content: raw }, { role: 'user', content: 'Format salah. Ulangi dengan format persis: ARAB:, TERJEMAH:, CATATAN:.' }] : msgs,
        { signal: ctl.signal });
      res = parseOut(raw, it.k);
    }
    if (!res) { ars.push(piece); ids.push(raw.trim()); warn = 'Keluaran model tidak sesuai format; terjemah mentah ditampilkan — periksa atau ulangi'; continue; }
    const s0 = skel(piece), d = lev(s0, skel(res.ar)) / Math.max(1, s0.length);
    if (d > 0.12) { ars.push(piece); warn = 'Harakat tidak diterapkan karena teks hasil menyimpang dari sumber — ulangi atau beri harakat manual'; }
    else { ars.push(res.ar); if (d > 0.025) notes.push('Teks Arab hasil sedikit berbeda dari sumber; cocokkan dengan kitab'); }
    ids.push(res.idn); notes.push(...res.notes);
  }
  it.ar = ars.join(' '); it.idn = it.k === 'fn' ? '' : ids.join(' ').trim(); it.notes = notes; if (warn) it.warn = warn;
  it.state = 'done'; delete it.live;
}
async function runWork(w) {
  if (trRun) return; if (!settings.model) return showBanner('Belum ada model. Buka Pengaturan, lalu Unduh model.');
  const ctl = new AbortController(); trRun = { w, ctl }; delete w.lastError; trStatus();
  try {
    for (const it of w.items) {
      if (it.state === 'done') continue;
      try { await trItem(w, it, ctl); }
      catch (e) { it.state = 'todo'; delete it.live; trRow(it); if (e.name === 'AbortError') break; w.lastError = `alinea ${w.items.indexOf(it) + 1}: ${e.message}`; break; }
      w.updated = Date.now(); await DB.put('works', w); trRow(it); trProgress();
    }
  } finally { trRun = null; await DB.put('works', w); trToolbar(); trProgress(); }
}

/* ---------- Keluaran ---------- */
const trDate = () => new Date().toISOString().slice(0, 10);
const trSlug = s => String(s || '').normalize('NFKD').replace(/[^\w\s-]/g, '').trim().toLowerCase().replace(/\s+/g, '-').slice(0, 50) || 'kitab';
const trFile = w => `${trDate()}-${trSlug(w.titleId || w.title)}-berharakat-terjemah.docx`;
const trDocx = w => DOCS.kitab(w.items.map(i => ({ k: i.k, ar: i.ar || i.src, idn: i.idn })), { title: w.title, titleId: w.titleId });
const trNotes = w => w.items.flatMap((it, i) => [...(it.warn ? [it.warn] : []), ...(it.notes || [])].map(n => `- Alinea ${i + 1} (${TR_KIND[it.k]}): ${n} — «${it.src.slice(0, 50)}…»`)).join('\n');
const trMd = w => w.items.map(i => (i.k === 'h1' ? '# ' : i.k === 'h2' ? '## ' : '') + (i.ar || i.src) + (i.idn ? '\n\n' + i.idn : '')).join('\n\n');
function download(name, data, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click(); }

/* ---------- Halaman ---------- */
function pageTranslate(pg) { tw ? trEditor(pg) : trHome(pg); }
function trHome(pg) {
  pg.innerHTML = `<div class="pg kt kchat"><h1 class="ptitle">Terjemah Kitab</h1>
    <p class="muted">Tiap alinea ditulis ulang <b>berharakat penuh</b>, lalu diterjemahkan ke Indonesia per alinea. Hasil akhir: Word B5 (Arab kanan-ke-kiri + terjemah). Bacaan yang meragukan dicatat, tidak ditebak.</p>
    <div class="ktform">
      <div class="row2"><label class="col"><b>Judul kitab (Arab)</b><input id="trTitle" dir="rtl" placeholder="مثال: فتح القريب المجيب"></label>
      <label class="col"><b>Judul (Indonesia)</b><input id="trTitleId" placeholder="Contoh: Fathul Qarib"></label></div>
      <div class="row2"><label class="col"><b>Bidang ilmu</b><select id="trDomain">${Object.entries(TR_DOMAINS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select></label>
      <label class="col"><b>Gaya terjemah</b><select id="trStyle"><option value="setia">Setia pada susunan Arab (harfiah terpimpin)</option><option value="mengalir">Mengalir (Indonesia baku)</option></select></label></div>
      <label class="col"><b>Teks Arab</b><div class="muted">Tempel teks, atau ambil dari berkas (.docx, .pdf berteks, .txt). Pisahkan alinea dengan baris kosong. Awali <code>#</code> untuk judul bab, <code>##</code> subjudul; baris yang diawali (١) dibaca sebagai catatan kaki.</div>
        <textarea id="trSrc" dir="rtl" rows="9" placeholder="الصق النص هنا…"></textarea></label>
      <div class="row"><button type="button" id="trPick">${ic('upload', 16)} Ambil dari berkas…</button><input type="file" id="trFileIn" accept=".txt,.md,.docx,.pdf" hidden><span class="muted" id="trCount"></span></div>
      <label class="srow" style="margin-bottom:12px"><span><b>Pakai perpustakaan sebagai rujukan</b><span class="muted" style="display:block">Istilah, tata bahasa, dan harakat dicocokkan dengan kitab/buku Anda (menu Perpustakaan)</span></span><span class="sw"><input type="checkbox" id="trLib"><i></i></span></label>
      <label class="col"><b>Glosarium istilah (opsional)</b><div class="muted">Satu baris satu istilah, contoh: <code>مَذْهَب = madzhab</code>. Tersimpan dan dipakai di semua pekerjaan.</div>
        <textarea id="trGloss" rows="3"></textarea></label>
      <div class="row"><button type="button" class="primary" id="trStart">${ic('play', 14)} Mulai menerjemah</button></div></div>
    ${works.length ? `<h3 style="margin-top:28px">Terjemahan tersimpan</h3><div class="pgrid">${[...works].sort((a, b) => b.updated - a.updated).map(w => { const d = w.items.filter(i => i.state === 'done').length; return `<div class="pcard" data-id="${w.id}"><div class="pic">${I.doc}</div><div class="pt"><b>${esc(w.titleId || w.title || 'Tanpa judul')}</b><span>${d}/${w.items.length} alinea · ${ago(w.updated)}</span></div></div>`; }).join('')}</div>` : ''}</div>`;
  $('#trLib').checked = libOn || (typeof libStats === 'function' && libStats().ok > 0);
  $('#trGloss').value = localStorage.getItem('om-glossary') || ''; $('#trGloss').oninput = e => localStorage.setItem('om-glossary', e.target.value);
  const src = $('#trSrc'), cnt = () => { const n = src.value.trim() ? parseSource(src.value).length : 0; $('#trCount').textContent = n ? `${n} alinea terdeteksi` : ''; };
  src.oninput = cnt;
  $('#trPick').onclick = () => $('#trFileIn').click();
  $('#trFileIn').onchange = async e => {
    const f = e.target.files[0]; if (!f) return; e.target.value = '';
    try { showBanner(`Membaca ${f.name}…`); src.value = await readSourceFile(f); showBanner(''); if (!$('#trTitleId').value) $('#trTitleId').value = f.name.replace(/\.[^.]+$/, ''); cnt(); if (src.value.replace(/\s/g, '').length < 20) showBanner('Berkas tidak berisi teks yang bisa dibaca, termasuk dengan OCR.'); else if (readSourceFile.ocr) { const o = readSourceFile.ocr; showBanner(`Teks dibaca dengan OCR${o.cut ? ` (hanya ${o.cut} dari ${o.all} halaman pertama)` : ''}. Periksa dan perbaiki dulu sebelum diterjemahkan: huruf bisa keliru, terutama teks berharakat.`); } }
    catch (err) { showBanner('Gagal membaca berkas: ' + err.message); }
  };
  $('#trStart').onclick = () => {
    if (!src.value.trim()) return showBanner('Tempel atau ambil teks Arab dulu.');
    const items = parseSource(src.value); if (!items.length) return showBanner('Tidak ada alinea terdeteksi.');
    const w = { id: uid(), title: $('#trTitle').value.trim(), titleId: $('#trTitleId').value.trim(), domain: $('#trDomain').value, style: $('#trStyle').value, glossary: $('#trGloss').value.trim(), useLib: $('#trLib').checked, items, created: Date.now(), updated: Date.now() };
    works.push(w); DB.put('works', w); tw = w; renderPage(); runWork(w);
  };
  pg.querySelectorAll('.pcard').forEach(c => c.onclick = () => { tw = works.find(w => w.id === c.dataset.id); renderPage(); });
}
const kindSel = it => `<select data-f="k" title="Jenis">${Object.entries(TR_KIND).map(([k, v]) => `<option value="${k}" ${it.k === k ? 'selected' : ''}>${v}</option>`).join('')}</select>`;
function trRowHTML(it, i) {
  const run = it.state === 'run';
  return `<div class="ktcard ${it.state}" data-id="${it.id}"><div class="kth"><span class="ktn">${i + 1}</span>${kindSel(it)}<span class="spacer"></span>
    ${run ? `<span class="muted">${ic('clock', 14)} memproses…</span>` : it.state === 'err' ? `<span class="err">${ic('alert', 14)} gagal</span>` : ''}<button type="button" class="ghost" data-a="redo" ${trRun ? 'disabled' : ''}>${ic('refresh', 14)} ${it.state === 'done' ? 'Ulangi' : 'Proses'}</button></div>
    ${run ? `<div class="klive" dir="auto">${esc(it.live || '…')}</div>` : `<textarea class="kar" dir="rtl" data-f="ar" placeholder="${esc(it.src)}">${esc(it.ar || it.src)}</textarea>${it.k !== 'fn' ? `<textarea class="kid" data-f="idn" placeholder="Terjemah belum ada">${esc(it.idn)}</textarea>` : ''}`}
    ${[...(it.warn ? [it.warn] : []), ...(it.notes || []), ...(it.err ? [it.err] : [])].map(n => `<div class="knote">${ic('alert', 13)} ${esc(n)}</div>`).join('')}</div>`;
}
const autosize = root => root.querySelectorAll('.ktcard textarea').forEach(t => { t.style.height = 'auto'; t.style.height = Math.max(44, t.scrollHeight + 2) + 'px'; });
function trRow(it) {
  if (view !== 'translate' || !tw) return; const el = $('#trItems')?.querySelector(`[data-id="${it.id}"]`); if (!el) return;
  const i = tw.items.indexOf(it), tmp = document.createElement('div'); tmp.innerHTML = trRowHTML(it, i); el.replaceWith(tmp.firstElementChild);
  const n = $('#trItems').querySelector(`[data-id="${it.id}"]`); autosize(n); if (it.state === 'run') n.scrollIntoView({ block: 'center', behavior: 'smooth' });
}
function trLive(it) { const el = $('#trItems')?.querySelector(`[data-id="${it.id}"] .klive`); if (el) el.textContent = it.live; }
function trProgress() { trStatus(); }
function trToolbar() { trStatus(); }
const issuesOf = w => w.items.flatMap((it, i) => [...(it.warn ? [it.warn] : []), ...(it.notes || []), ...(it.err ? ['Gagal diproses: ' + it.err] : [])].map(msg => ({ n: i + 1, k: it.k, msg })));
/* Pesan asisten: hanya progres + laporan ringkas (isi terjemahan tidak ditampilkan) */
function trStatus() {
  const el = $('#trStatus'); if (!el || !tw || view !== 'translate') return;
  const w = tw, total = w.items.length, done = w.items.filter(i => i.state === 'done').length, pct = Math.round(done / total * 100);
  const running = trRun?.w === w, cur = Math.min(total, w.items.findIndex(i => i.state !== 'done') + 1 || total), issues = issuesOf(w);
  const withFolder = projects.filter(p => p.folder && !p.folderOff && !p.archived);
  let h = running ? `<p>${ic('clock', 15)} Sedang menerjemahkan… alinea ${cur} dari ${total}</p>`
    : done === total ? `<p>${ic('check', 15)} <b>Selesai.</b> ${total} alinea sudah diberi harakat dan diterjemahkan.</p>`
    : w.lastError ? `<p>${ic('alert', 15)} <b>Penerjemahan berhenti</b> di alinea ${cur} dari ${total}.</p>`
    : `<p>${ic('clock', 15)} Dijeda di alinea ${cur} dari ${total}.</p>`;
  h += `<div class="ktbar"><div class="meter"><i style="width:${pct}%"></i></div><span class="muted">${done}/${total} · ${pct}%</span></div>`;
  if (!running && (done > 0 || issues.length || w.lastError)) {
    const bad = new Set(issues.map(x => x.n)).size, show = issues.slice(0, 5), more = issues.slice(5);
    const line = x => `<li><b>Alinea ${x.n}</b> — ${esc(x.msg)}</li>`;
    h += `<div class="ktrep"><b>Laporan</b><ul><li>${done} dari ${total} alinea selesai</li>` +
      (w.lastError ? `<li class="bad">Kendala: ${esc(w.lastError)}</li>` : '') +
      (bad ? `<li>${bad} alinea perlu dicek dengan kitab</li>` : done === total ? '<li>Tidak ada kendala</li>' : '') + '</ul>' +
      (issues.length ? `<ul class="kiss">${show.map(line).join('')}</ul>${more.length ? `<details><summary>${more.length} catatan lainnya</summary><ul class="kiss">${more.map(line).join('')}</ul></details>` : ''}` : '') + '</div>';
  }
  h += '<div class="ktacts">' + (running ? `<button type="button" data-a="pause">${ic('stop', 14)} Jeda</button>`
    : done < total ? `<button type="button" class="primary" data-a="run">${ic('play', 14)} ${done ? 'Lanjutkan' : 'Mulai'}</button>` : '');
  if (!running && done) {
    h += `<button type="button" ${done === total ? 'class="primary"' : ''} data-a="docx">${ic('download', 14)} Unduh Word (B5)</button>`;
    if (withFolder.length) h += `<select id="trProj">${withFolder.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select><button type="button" data-a="save">${ic('save', 14)} Simpan ke folder proyek</button>`;
    h += `<button type="button" data-a="md">${ic('copy', 14)} Salin Markdown</button>`;
    if (issues.length) h += `<button type="button" data-a="notes">${ic('note', 14)} Unduh catatan cek</button>`;
  }
  el.innerHTML = h + '</div>';
}
function trEditor(pg) {
  const w = tw, bidang = TR_DOMAINS[w.domain]?.[0] || 'Umum', name = w.titleId || w.title || 'tanpa judul';
  pg.innerHTML = `<div class="pg kt kchat"><div class="kttop"><button type="button" class="ghost" id="trBack">${ic('chevL', 14)} Semua terjemahan</button><span class="spacer"></span><button type="button" class="ghost" id="trDel">${ic('trash', 14)} Hapus</button></div>
    <div class="msg user"><div class="bubble">Terjemahkan kitab “${esc(name)}”${w.title && w.titleId ? ` (${esc(w.title)})` : ''} — ${w.items.length} alinea · ${esc(bidang)} · gaya ${w.style === 'mengalir' ? 'mengalir' : 'setia pada susunan Arab'}</div></div>
    <div class="msg assistant"><div class="bubble md" id="trStatus"></div>
      <details id="trReview" class="ktreview"><summary>Tinjau dan sunting hasil</summary><div id="trRevBody"></div></details></div></div>`;
  trStatus();
  const fill = () => {
    const body = $('#trRevBody'); if (body.dataset.on) return; body.dataset.on = 1;
    body.innerHTML = `<div class="row2"><label class="col"><b>Judul (Arab)</b><input id="eTitle" dir="rtl" value="${esc(w.title || '')}"></label><label class="col"><b>Judul (Indonesia)</b><input id="eTitleId" value="${esc(w.titleId || '')}"></label></div><div id="trItems">${w.items.map((it, i) => trRowHTML(it, i)).join('')}</div>`;
    autosize(body);
    $('#eTitle').oninput = e => { w.title = e.target.value; DB.put('works', w); }; $('#eTitleId').oninput = e => { w.titleId = e.target.value; DB.put('works', w); };
    const items = $('#trItems');
    items.addEventListener('input', e => { const t = e.target, c = t.closest('.ktcard'); if (!c || !t.dataset.f) return; const it = w.items.find(x => x.id === c.dataset.id); if (t.dataset.f === 'ar') it.ar = t.value; else if (t.dataset.f === 'idn') it.idn = t.value; t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; clearTimeout(items._t); items._t = setTimeout(() => DB.put('works', w), 500); });
    items.addEventListener('change', e => { if (e.target.dataset.f !== 'k') return; const it = w.items.find(x => x.id === e.target.closest('.ktcard').dataset.id); it.k = e.target.value; DB.put('works', w); });
    items.addEventListener('click', async e => {
      const b = e.target.closest('[data-a=redo]'); if (!b || trRun) return; const it = w.items.find(x => x.id === b.closest('.ktcard').dataset.id);
      const ctl = new AbortController(); trRun = { w, ctl }; trStatus();
      try { await trItem(w, it, ctl); await DB.put('works', w); } catch (err) { it.state = 'err'; it.err = err.message; } finally { trRun = null; trRow(it); trStatus(); }
    });
  };
  $('#trReview').addEventListener('toggle', e => { if (e.target.open) fill(); });
  $('#trBack').onclick = () => { if (trRun) return showBanner('Jeda dulu penerjemahan yang sedang berjalan.'); tw = null; renderPage(); };
  $('#trDel').onclick = async () => { if (trRun) return showBanner('Jeda dulu penerjemahan yang sedang berjalan.'); if (!confirm('Hapus terjemahan ini?')) return; await DB.del('works', w.id); works = works.filter(x => x !== w); tw = null; renderPage(); };
  $('#trStatus').addEventListener('click', async e => {
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a;
    if (a === 'run') { delete w.lastError; runWork(w); }
    else if (a === 'pause') trRun?.ctl.abort();
    else if (a === 'docx') download(trFile(w), trDocx(w), DOCS.TYPES.docx.mime);
    else if (a === 'md') { await navigator.clipboard.writeText(trMd(w)); b.textContent = 'Tersalin'; }
    else if (a === 'notes') download('catatan-cek.md', '# Catatan cek\n\n' + trNotes(w) + '\n', 'text/markdown');
    else if (a === 'save') {
      const p = projects.find(x => x.id === $('#trProj').value); if (!p) return;
      try {
        b.disabled = true; const j = await fsCall('/fs/save', { path: trFile(w), b64: DOCS.b64(trDocx(w)), root: p.folder });
        const notes = trNotes(w); if (notes) await fsCall('/fs/tool', { name: 'write_file', args: { path: 'catatan-cek.md', content: '# Catatan cek\n\n' + notes + '\n' }, root: p.folder });
        showBanner(`Tersimpan di folder proyek “${p.name}”: ${j.path}${notes ? ' (+ catatan-cek.md)' : ''}`);
      } catch (err) { showBanner('Gagal menyimpan: ' + err.message); } finally { b.disabled = false; }
    }
  });
}
window.addEventListener('load', async () => { try { works = await DB.all('works'); if (view === 'translate') renderPage(); } catch {} });
$('#navTranslate').onclick = () => { go('translate'); };
