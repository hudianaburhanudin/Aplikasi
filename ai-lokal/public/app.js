'use strict';
const $ = (s, r = document) => r.querySelector(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- Penyimpanan (IndexedDB untuk obrolan/proyek, localStorage untuk pengaturan) ---------- */
const DB = (() => {
  let db;
  const open = () => new Promise((res, rej) => {
    const r = indexedDB.open('ai-lokal', 6);
    r.onupgradeneeded = () => ['chats', 'projects', 'skills', 'schedules', 'works', 'libdocs', 'libchunks', 'ocr'].forEach(s => { if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const tx = async (s, mode, fn) => {
    db ??= await open();
    return new Promise((res, rej) => { const t = db.transaction(s, mode); const r = fn(t.objectStore(s)); t.oncomplete = () => res(r.result); t.onerror = () => rej(t.error); });
  };
  return { all: s => tx(s, 'readonly', o => o.getAll()), get: (s, id) => tx(s, 'readonly', o => o.get(id)), put: (s, v) => tx(s, 'readwrite', o => o.put(v)), del: (s, id) => tx(s, 'readwrite', o => o.delete(id)), clear: s => tx(s, 'readwrite', o => o.clear()) };
})();

const STYLES = { normal: '', ringkas: 'Gaya jawaban: sangat ringkas dan langsung ke inti, tanpa basa-basi.', penjelas: 'Gaya jawaban: menjelaskan bertahap seperti guru sabar, dengan contoh dan analogi.', formal: 'Gaya jawaban: formal, runtut, dan sopan, cocok untuk dokumen resmi.', santai: 'Gaya jawaban: santai dan akrab, seperti teman yang pintar.' };
const defaults = { emb: 'nomic-embed-text', libEmb: 'bge-m3', style: 'normal', model: '', temp: 0.7, ctx: 8192, theme: 'auto', profile: '' };
const settings = { ...defaults, ...JSON.parse(localStorage.getItem('ai-lokal-settings') || '{}') };
const saveSettings = () => localStorage.setItem('ai-lokal-settings', JSON.stringify(settings));
const applyTheme = () => { document.documentElement.dataset.theme = settings.theme; document.documentElement.style.fontSize = (settings.font || 16) + 'px'; };

let chats = [], projects = [], skills = [], schedules = [], current = null, busy = false, abortCtl = null;
let pending = { images: [], files: [] };
let webOn = localStorage.getItem('ai-lokal-web') === '1', libOn = localStorage.getItem('om-lib') === '1';
const BASE_SYSTEM = 'Kamu adalah asisten AI yang cerdas, jujur, dan membantu. Jawab dalam bahasa yang dipakai pengguna (utamanya Bahasa Indonesia). Gunakan Markdown. Jika membuat halaman web/SVG/aplikasi kecil, tulis dalam satu blok kode ```html yang lengkap agar bisa dipratinjau. Jika pengguna meminta berkas Word, Excel, PowerPoint, atau PDF, tulis ISI-nya dalam satu blok kode dengan bahasa docx, xlsx, pptx, atau pdf, dan nama berkas setelah bahasa (contoh: ```docx laporan-bulanan). Isi ditulis dalam Markdown: docx/pdf = judul #, paragraf, daftar -, tabel |; xlsx = tabel Markdown (| a | b |), judul ## memulai sheet baru, rumus seperti =SUM(B2:B5) boleh; pptx = tiap slide dipisah baris ---, judul slide dengan #, poin dengan -. Aplikasi mengubah blok itu menjadi berkas sungguhan yang bisa diunduh, jadi jangan menulis kode pembuat berkas dan jangan menjelaskan cara membuatnya manual. Untuk PDF gunakan huruf Latin saja.';

/* ---------- Markdown ringan (aman: semua teks di-escape lebih dulu) ---------- */
const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function inline(s) {
  s = esc(s);
  const codes = [];
  s = s.replace(/`([^`]+)`/g, (_, c) => (codes.push(c), '\0' + (codes.length - 1) + '\0'));
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*\w])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>').replace(/~~([^~]+)~~/g, '<del>$1</del>');
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  return s.replace(/\0(\d+)\0/g, (_, i) => '<code>' + codes[i] + '</code>');
}
const LI = /^\s*([-*+]|\d+[.)])\s+/;
function blocks(t) {
  const L = t.split('\n'); let out = '', i = 0, m;
  const startsBlock = l => /^(#{1,6}\s|>|\s*([-*+]|\d+[.)])\s+|(-{3,}|\*{3,})$)/.test(l.trim() === l ? l : l);
  while (i < L.length) {
    const l = L[i];
    if (!l.trim()) { i++; continue; }
    if ((m = l.match(/^(#{1,6})\s+(.*)/))) { out += `<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`; i++; continue; }
    if (/^(-{3,}|\*{3,})\s*$/.test(l)) { out += '<hr>'; i++; continue; }
    if (/^>/.test(l)) { const b = []; while (i < L.length && /^>/.test(L[i])) b.push(L[i++].replace(/^>\s?/, '')); out += '<blockquote>' + blocks(b.join('\n')) + '</blockquote>'; continue; }
    if (LI.test(l)) { const ord = /^\s*\d/.test(l), it = []; while (i < L.length && LI.test(L[i])) it.push(L[i++].replace(LI, '')); out += `<${ord ? 'ol' : 'ul'}>${it.map(x => '<li>' + inline(x) + '</li>').join('')}</${ord ? 'ol' : 'ul'}>`; continue; }
    if (l.includes('|') && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(L[i + 1] || '')) {
      const cells = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => inline(c.trim()));
      const head = cells(l); i += 2; const rows = [];
      while (i < L.length && L[i].includes('|') && L[i].trim()) rows.push(cells(L[i++]));
      out += '<table><thead><tr>' + head.map(c => `<th>${c}</th>`).join('') + '</tr></thead><tbody>' + rows.map(r => '<tr>' + r.map(c => `<td>${c}</td>`).join('') + '</tr>').join('') + '</tbody></table>'; continue;
    }
    const p = [];
    while (i < L.length && L[i].trim() && !startsBlock(L[i])) p.push(L[i++]);
    if (!p.length) p.push(L[i++]);
    out += '<p>' + p.map(inline).join('<br>') + '</p>';
  }
  return out;
}
function renderMD(text) {
  const parts = text.split(/(```[^\n]*\n[\s\S]*?(?:```|$))/g);
  return parts.map(part => {
    const m = part.match(/^```([^\n]*)\n([\s\S]*?)(?:```)?$/);
    if (!m || !part.startsWith('```')) return blocks(part);
    const lang = m[1].trim().toLowerCase().split(/\s/)[0], code = m[2].replace(/\n$/, '');
    const dt = DOCS.norm(lang); if (dt) return `<div class="codebox docbox"><div class="codehead"><span>${DOCS.TYPES[dt].label} · .${dt}</span><span class="spacer"></span><button data-act="mkdoc" type="button" class="primary">${ic('download', 15)} Unduh .${dt}</button><button data-act="copy" type="button">Salin isi</button></div><pre><code>${esc(code)}</code></pre></div>`;
    const runnable = ['js', 'javascript'].includes(lang);
    const previewable = ['html', 'svg', 'xml'].includes(lang) && /<(html|svg|body|div|canvas|script)/i.test(code);
    return `<div class="codebox"><div class="codehead"><span>${esc(lang || 'teks')}</span><span class="spacer"></span>${previewable ? '<button data-act="preview" type="button">' + ic('play', 13) + ' Pratinjau</button>' : ''}${runnable ? '<button data-act="run" type="button">' + ic('play', 13) + ' Jalankan</button>' : ''}<button data-act="copy" type="button">Salin</button></div><pre><code>${esc(code)}</code></pre></div>`;
  }).join('');
}

/* ---------- Jalankan JavaScript (sandbox iframe tanpa akses ke aplikasi/data) ---------- */
function runJS(box) {
  const code = box.querySelector('pre').textContent;
  box.querySelector('.runout')?.remove();
  const out = document.createElement('pre'); out.className = 'runout'; out.textContent = 'Menjalankan…\n'; box.append(out);
  const fr = document.createElement('iframe'); fr.sandbox = 'allow-scripts'; fr.style.display = 'none';
  let first = true; const add = (t, c) => { if (first) { out.textContent = ''; first = false; } out.textContent += (c === 'err' ? 'Galat: ' : '') + t + '\n'; };
  const onMsg = e => { if (e.source !== fr.contentWindow) return; add(e.data.text, e.data.k); if (e.data.k === 'done') cleanup(); };
  const cleanup = () => { clearTimeout(tm); window.removeEventListener('message', onMsg); fr.remove(); if (first) out.textContent = '(selesai, tanpa keluaran)'; };
  const tm = setTimeout(() => { add('Waktu habis (10 dtk)', 'err'); cleanup(); }, 10000);
  window.addEventListener('message', onMsg);
  fr.srcdoc = `<script>const P=(k,text)=>parent.postMessage({k,text},'*');const F=a=>a.map(x=>{try{return typeof x==='string'?x:JSON.stringify(x,null,1)}catch{return String(x)}}).join(' ');
console.log=console.info=(...a)=>P('log',F(a));console.error=console.warn=(...a)=>P('err',F(a));
(async()=>{${code.replace(/<\/script/gi, '<\\/script')}\n})().catch(e=>P('err',String(e))).finally(()=>P('done',''));<\/script>`;
  document.body.append(fr);
}

/* ---------- Artefak ---------- */
let artText = '', artShowCode = false;
function openArtifact(code) {
  artText = code; artShowCode = false;
  const doc = /<html|<!doctype/i.test(code) ? code : /^\s*<svg/i.test(code) ? `<body style="margin:0;display:grid;place-items:center;min-height:100vh">${code}</body>` : `<body>${code}</body>`;
  $('#artFrame').srcdoc = doc; $('#artCode').textContent = code;
  $('#artifact').hidden = false; syncArt();
}
function syncArt() { $('#artFrame').hidden = artShowCode; $('#artCode').hidden = !artShowCode; $('#artTab').textContent = artShowCode ? 'Pratinjau' : 'Lihat kode'; }
$('#artTab').onclick = () => { artShowCode = !artShowCode; syncArt(); };
$('#artClose').onclick = () => { $('#artifact').hidden = true; $('#artFrame').srcdoc = ''; };
$('#artDl').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([artText], { type: 'text/html' })); a.download = 'artefak.html'; a.click(); };

/* ---------- Render daftar & pesan ---------- */
function renderSidebar() {
  const q = $('#search').value.trim().toLowerCase();
  const match = c => !q || c.title.toLowerCase().includes(q) || c.messages.some(m => m.content.toLowerCase().includes(q));
  const nodes = [], byUpd = (a, b) => b.updated - a.updated;
  const dot = () => '<span class="dot"></span>';
  const item = (c, nested) => {
    const d = document.createElement('div'); d.className = 'item' + (nested ? ' nested' : '') + (c === current && view === 'chat' ? ' active' : '');
    d.innerHTML = `<span class="t">${esc(c.title)}</span>${c.unread ? dot() : ''}<button class="x star" title="${c.starred ? 'Lepas sematan' : 'Sematkan'}">${ic(c.starred ? 'starFill' : 'star', 15)}</button><button class="x del" title="Hapus">${ic('x', 14)}</button>`;
    d.querySelector('.star').onclick = async e => { e.stopPropagation(); c.starred = !c.starred; await DB.put('chats', c); renderSidebar(); };
    d.ondblclick = async () => { const t = prompt('Ganti nama obrolan:', c.title); if (t?.trim()) { c.title = t.trim().slice(0, 80); c.titled = true; await DB.put('chats', c); renderSidebar(); } };
    d.onclick = async e => {
      if (e.target.closest('.del')) { if (confirm('Hapus obrolan ini?')) { await DB.del('chats', c.id); chats = chats.filter(x => x !== c); if (current === c) current = null; render(); } return; }
      openChat(c);
    };
    return d;
  };
  const pinnedChats = chats.filter(c => c.starred && match(c)).sort(byUpd);
  if (pinnedChats.length) {
    const folded = localStorage.getItem('om-fold') === '1';
    const h = document.createElement('div'); h.className = 'grp fold'; h.innerHTML = 'Disematkan ' + ic(folded ? 'chevR' : 'chevD', 12);
    h.onclick = () => { localStorage.setItem('om-fold', folded ? '0' : '1'); renderSidebar(); }; nodes.push(h);
    if (!folded) nodes.push(...pinnedChats.map(c => item(c)));
  }
  const day = 864e5, t0 = new Date().setHours(0, 0, 0, 0);
  const groupOf = c => c.updated >= t0 ? 'Hari ini' : c.updated >= t0 - day ? 'Kemarin' : c.updated >= t0 - 7 * day ? '7 hari terakhir' : 'Lebih lama';
  const live = new Set(projects.filter(p => !p.archived).map(p => p.id));
  const rest = chats.filter(c => !c.starred && !(c.projectId && live.has(c.projectId)) && match(c)).sort(byUpd);
  for (const g of ['Hari ini', 'Kemarin', '7 hari terakhir', 'Lebih lama']) {
    const items = rest.filter(c => groupOf(c) === g); if (!items.length) continue;
    const h = document.createElement('div'); h.className = 'grp'; h.textContent = g; nodes.push(h, ...items.map(c => item(c)));
  }
  /* Proyek: di bagian bawah daftar */
  const projList = projects.filter(p => !p.archived && (!q || p.name.toLowerCase().includes(q) || chats.some(c => c.projectId === p.id && match(c))))
    .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || projUpdated(b) - projUpdated(a));
  if (projList.length) {
    const h = document.createElement('div'); h.className = 'grp proj-head'; h.innerHTML = 'Proyek'; nodes.push(h);
    for (const p of projList) {
      const active = (view === 'project' && viewProj === p.id) || (view === 'chat' && current?.projectId === p.id);
      const d = document.createElement('div'); d.className = 'item' + (view === 'project' && viewProj === p.id ? ' active' : '');
      d.innerHTML = `<span class="pi">${I.stack}</span><span class="t">${esc(p.name)}</span>${p.folder && !p.folderOff ? `<span class="pi" title="${esc(p.folder)}">${ic('folder', 14)}</span>` : ''}${p.pinned ? `<span class="pi">${ic('pin', 14)}</span>` : ''}`;
      d.onclick = () => go('project', p.id); nodes.push(d);
      if (active || q) {
        const all = chats.filter(c => c.projectId === p.id && !c.starred && match(c)).sort(byUpd), pc = q ? all : all.slice(0, 4);
        nodes.push(...pc.map(c => item(c, true)));
        if (all.length > pc.length) { const more = document.createElement('div'); more.className = 'item nested muted'; more.textContent = 'Lihat semua (' + all.length + ')'; more.onclick = () => go('project', p.id); nodes.push(more); }
      }
    }
  }
  $('#chatList').replaceChildren(...nodes);
  const sel = $('#projSel'); sel.innerHTML = '<option value="">Tanpa proyek</option>' + projects.filter(p => !p.archived).map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
  sel.value = current?.projectId || '';
}
function msgEl(m, i) {
  const el = document.createElement('div'); el.className = 'msg ' + m.role; el.dataset.i = i;
  const last = current.messages.length - 1 === i;
  let h = '';
  if (m.role === 'user') {
    if (m.images?.length) h += '<div class="thumbs">' + m.images.map(s => `<img src="${s}">`).join('') + '</div>';
    if (m.files?.length) h += m.files.map(f => `<span class="chip">${ic('doc', 14)} ${esc(f.name)}</span>`).join('');
    h += `<div class="bubble">${esc(m.content)}</div><div class="acts"><button data-act="edit">Ubah</button><button data-act="copymsg">Salin</button><button data-act="mkskill">Jadikan skill</button></div>`;
  } else {
    const streaming = busy && last;
    if (m.steps?.length) h += `<details class="think"${streaming ? ' open' : ''}><summary>${ic('folder', 14)} ${m.steps.length} langkah di folder</summary><div>${m.steps.map(t => `${t.ok ? ic('check', 13) : ic('x', 13)} ${esc(t.name)}(${esc(t.label)}) — ${esc(t.note || '')}`).join('\n')}</div></details>`;
    if (m.thinking) h += `<details class="think"${streaming && !m.content ? ' open' : ''}><summary>Proses berpikir</summary><div>${esc(m.thinking)}</div></details>`;
    if (m.status) h += `<div class="muted">${ic('clock', 14)} ${esc(m.status)}</div>`;
    h += `<div class="bubble md${streaming ? ' cursor' : ''}">${renderMD(m.content)}</div>`;
    if (m.docs?.length) h += '<div class="sources">' + [...new Map(m.docs.map(d => [d.f, d])).values()].map(d => `<span class="chip" title="${esc(d.t)}">${ic('doc', 14)} ${esc(d.f)}</span>`).join('') + '</div>';
    if (m.sources?.length) h += '<div class="sources">' + m.sources.filter(s => /^https?:\/\//.test(s.url)).map((s, i) => `<a class="chip" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer" title="${esc(s.title)}">[${i + 1}] ${esc(new URL(s.url).hostname.replace(/^www\./, ''))}</a>`).join('') + '</div>';
    if (m.saved?.length) h += '<div class="sources">' + m.saved.map(s => s.err ? `<span class="chip" title="${esc(s.err)}">${ic('alert', 14)} ${esc(s.name)}: gagal disimpan</span>` : `<span class="chip" title="${esc(s.where)}">${ic('save', 14)} Disimpan di folder: ${esc(s.name)}</span>`).join('') + '</div>';
    if (m.error) h += `<div class="err">${ic('alert', 14)} ${esc(m.error)}</div>`;
    if (!streaming) h += `<div class="acts"><button data-act="copymsg">Salin</button>${last ? '<button data-act="regen">' + ic('refresh', 14) + ' Ulangi</button>' : ''}<span class="muted" style="padding:2px 8px">${esc(m.model || '')}</span></div>`;
  }
  el.innerHTML = h; return el;
}
const dayPart = () => { const h = new Date().getHours(); return h < 11 ? 'pagi' : h < 15 ? 'siang' : h < 18 ? 'sore' : 'malam'; };
const LOGO = `<svg class="logo" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="11" fill="none" stroke="currentColor" stroke-width="3.2" stroke-dasharray="52 17" stroke-linecap="round" transform="rotate(-40 16 16)"/><circle cx="16" cy="16" r="3.4" fill="currentColor"/></svg>`;
const SUGGEST = ['Jelaskan konsep ini dengan sederhana: …', 'Buatkan halaman web satu file: kalkulator zakat', 'Bantu saya merapikan dan memperbaiki tulisan berikut: …', 'Tulis fungsi Python untuk membaca CSV dan merangkum datanya'];
function render() {
  if (!applyView()) { renderSidebar(); return; }
  renderSidebar(); renderSkillChips(); if (typeof syncTemp === 'function') syncTemp(); renderFeat(); renderPanel();
  const box = $('#messages'), isHome = !current || !current.messages.length;
  $('#main').classList.toggle('home', isHome); renderHome(isHome);
  if (isHome) {
    box.innerHTML = `<div id="empty"><h1>${LOGO}${current?.temp ? 'Obrolan sementara' : `Ada yang ingin dipikirkan ${dayPart()} ini?`}</h1>${current?.temp ? '<div class="sub">Tidak disimpan di riwayat dan hilang saat Anda berpindah atau memuat ulang.</div>' : ''}</div>`;
    return;
  }
  box.replaceChildren(...current.messages.map(msgEl)); box.scrollTop = box.scrollHeight;
}
function renderHome(isHome) {
  const box = $('#homeExtra'); box.replaceChildren(); if (!isHome || current?.temp) return;
  const recent = chats.filter(c => c.messages.length).sort((a, b) => b.updated - a.updated).slice(0, 3); if (!recent.length) return;
  const head = document.createElement('div'); head.className = 'home-head'; head.innerHTML = '<span>Terbaru</span><a>Lihat semua</a>'; head.querySelector('a').onclick = showSearch;
  const grid = document.createElement('div'); grid.className = 'cards';
  recent.forEach(c => {
    const last = [...c.messages].reverse().find(m => m.role === 'assistant' && m.content) || c.messages[0];
    const d = document.createElement('div'); d.className = 'card';
    d.innerHTML = `<div class="snip">${esc((last?.content || '').replace(/[#*`>|-]/g, '').slice(0, 170))}</div><div class="meta"><b>${esc(c.title)}</b><span>${new Date(c.updated).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}</span></div>`;
    d.onclick = () => openChat(c); grid.append(d);
  });
  box.append(head, grid);
}
let raf = 0;
function renderLast() {
  if (raf) return; raf = requestAnimationFrame(() => {
    raf = 0; const box = $('#messages'); const i = current.messages.length - 1;
    const near = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
    const old = box.querySelector(`.msg[data-i="${i}"]`), el = msgEl(current.messages[i], i);
    old ? old.replaceWith(el) : box.append(el); if (near) box.scrollTop = box.scrollHeight;
  });
}

/* ---------- Aksi pada pesan ---------- */
$('#messages').addEventListener('click', async e => {
  const b = e.target.closest('button[data-act]'); if (!b) return;
  const act = b.dataset.act, msgNode = b.closest('.msg'), i = msgNode ? +msgNode.dataset.i : -1;
  if (act === 'copy') { await navigator.clipboard.writeText(b.closest('.codebox').querySelector('pre').textContent); b.textContent = 'Tersalin'; setTimeout(() => b.textContent = 'Salin', 1200); }
  else if (act === 'mkdoc') { const box = b.closest('.codebox'); try { const idx = [...msgNode.querySelectorAll('.docbox')].indexOf(box), f = docFences(current.messages[i].content)[idx], d = DOCS.build(f.lang, f.info, f.code); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([d.bytes], { type: d.mime })); a.download = d.name; a.click(); b.textContent = 'Diunduh'; setTimeout(() => b.innerHTML = ic('download', 15) + ' Unduh .' + d.type, 2500); } catch (err) { showBanner('Gagal membuat dokumen: ' + err.message); } }
  else if (act === 'run') runJS(b.closest('.codebox'));
  else if (act === 'preview') openArtifact(b.closest('.codebox').querySelector('pre').textContent);
  else if (act === 'copymsg') { await navigator.clipboard.writeText(current.messages[i].content); b.textContent = 'Tersalin'; setTimeout(() => b.textContent = 'Salin', 1200); }
  else if (act === 'regen' && !busy) { current.messages.pop(); generate(); }
  else if (act === 'mkskill') editSkill(null, { instructions: current.messages[i].content });
  else if (act === 'edit' && !busy) startEdit(msgNode, i);
});
function startEdit(node, i) {
  const m = current.messages[i];
  node.querySelector('.bubble').outerHTML = `<div class="bubble" style="width:100%;max-width:100%"><textarea id="editBox" rows="3"></textarea><div style="display:flex;gap:6px;margin-top:6px;justify-content:flex-end"><button type="button" id="editCancel">Batal</button><button type="button" class="primary" id="editOk">Kirim ulang</button></div></div>`;
  node.querySelector('.acts').remove(); const t = $('#editBox'); t.value = m.content; t.focus();
  $('#editCancel').onclick = render;
  $('#editOk').onclick = () => { const v = t.value.trim(); if (!v) return; m.content = v; current.messages.length = i + 1; generate(); };
}

/* ---------- RAG: pencarian semantik di basis pengetahuan proyek ---------- */
const RAG_MIN = 12000; // di bawah ini berkas dikirim utuh
function chunkText(name, text, size = 900, overlap = 150) {
  const out = []; let cur = '';
  const push = () => { if (cur.trim()) out.push({ f: name, t: cur.trim() }); cur = ''; };
  for (let p of text.split(/\n{2,}/)) {
    while (p.length > size) { if (cur) push(); out.push({ f: name, t: p.slice(0, size) }); p = p.slice(size - overlap); }
    if (cur.length + p.length + 2 > size) { const tail = cur.slice(-overlap); push(); cur = tail; }
    cur += (cur ? '\n\n' : '') + p;
  }
  push(); return out;
}
async function embed(model, texts) {
  const r = await fetch('/api/embed', { method: 'POST', body: JSON.stringify({ model, input: texts }) });
  const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(j.error || 'HTTP ' + r.status);
  return j.embeddings.map(v => { const f = Float32Array.from(v); let n = Math.hypot(...f) || 1; for (let i = 0; i < f.length; i++) f[i] /= n; return f; });
}
async function buildIndex(files, sig, onProgress) {
  const chunks = files.flatMap(f => chunkText(f.name, f.text));
  for (let i = 0; i < chunks.length; i += 16) {
    onProgress(i, chunks.length);
    const vs = await embed(settings.emb, chunks.slice(i, i + 16).map(c => c.t));
    vs.forEach((v, k) => chunks[i + k].v = v);
  }
  return { sig, model: settings.emb, chunks };
}
async function ragSearch(index, query, k = 6) {
  const [q] = await embed(index.model, [query.slice(0, 1000)]);
  const dot = v => { let s = 0; for (let i = 0; i < v.length; i++) s += v[i] * q[i]; return s; };
  return index.chunks.map(c => ({ c, s: dot(c.v) })).sort((a, b) => b.s - a.s).slice(0, k).map(x => x.c);
}

/* ---------- Percakapan ---------- */
function newChat(projectId = '', temp = false) {
  if (busy) return;
  current = mkChat(projectId, temp); $('#sidebar').classList.remove('open'); go('chat'); $('#input').focus();
}
const mkChat = (projectId = '', temp = false) => ({ temp, id: uid(), title: 'Obrolan baru', projectId, created: Date.now(), updated: Date.now(), messages: [], draft: true });
function openChat(c) { current = c; if (c.unread) { delete c.unread; DB.put('chats', c); } $('#sidebar').classList.remove('open'); go('chat'); }
/* Folder kerja milik PROYEK: pindah proyek (atau obrolan di luar proyek) → folder ikut berganti. */
const activeProject = () => projects.find(x => x.id === (view === 'project' ? viewProj : current?.projectId));
async function applyProjectFolder() {
  const p = activeProject();
  rootPath = p?.folder || ''; folderOn = !!(p && p.folder && !p.folderOff); syncFolder();
  if (!folderOn) return;
  try { await fsCall('/fs/root', { path: rootPath }); }
  catch (e) { folderOn = false; syncFolder(); showBanner('Folder proyek “' + p.name + '” tidak bisa dibuka: ' + e.message); }
}
const persistIfReal = () => { if (!current.draft && !current.temp) return persist(); };
const persist = () => { if (current.temp) return; if (current.draft && !current.messages.length) return; delete current.draft; current.updated = Date.now(); if (!chats.includes(current)) chats.push(current); return DB.put('chats', current); };

async function webContext(query) {
  const r = await fetch('/search?q=' + encodeURIComponent(query)); const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.results || [];
}
function skillsText() {
  const on = skills.filter(k => k.always || current?.skills?.includes(k.id));
  return on.length ? 'Skill aktif — ikuti instruksi berikut bila relevan dengan permintaan pengguna:\n' + on.map(k => `### Skill: ${k.name}\n${k.instructions}`).join('\n\n') : '';
}
function buildMessages(extra = '', rag = '') {
  const proj = projects.find(p => p.id === current.projectId);
  const sys = [BASE_SYSTEM,
    STYLES[settings.style], skillsText(), folderText(), settings.memory !== false && (settings.profile || settings.job) && 'Profil & preferensi pengguna:\n' + [settings.name && `Nama: ${settings.name}`, settings.job && `Pekerjaan: ${settings.job}`, settings.profile].filter(Boolean).join('\n'),
    proj?.instructions && `Instruksi proyek "${proj.name}":\n${proj.instructions}`,
    extra, rag, !proj?.index && proj?.files?.length && 'Basis pengetahuan proyek (gunakan sebagai rujukan):\n' + proj.files.map(f => `### ${f.name}\n${f.text}`).join('\n\n')].filter(Boolean).join('\n\n');
  const msgs = current.messages.filter(m => !(m.role === 'assistant' && !m.content && !m.loop?.length)).flatMap(m => {
    if (m.role === 'assistant' && m.loop?.length) return [...m.loop, ...(m.final ? [{ role: 'assistant', content: m.final }] : [])];
    return [{
      role: m.role,
      content: m.content + (m.files || []).map(f => `\n\n[Berkas terlampir: ${f.name}]\n${f.text}`).join(''),
      ...(m.images?.length ? { images: m.images.map(d => d.split(',')[1]) } : {}),
    }];
  });
  return [{ role: 'system', content: sys }, ...msgs];
}

async function send(text) {
  if (busy || !text.trim() && !pending.images.length && !pending.files.length) return;
  if (!settings.model) return showBanner('Belum ada model. Buka Pengaturan, lalu Unduh model (mis. qwen3:8b).');
  if (!current) newChat();
  if (view !== 'chat') go('chat');
  await applyProjectFolder();
  const cmd = text.trim().match(/^\/(\S+)\s*([\s\S]*)$/), sk = cmd && skills.find(k => slug(k.name) === cmd[1].toLowerCase());
  if (sk) { (current.skills ??= []).includes(sk.id) || current.skills.push(sk.id); text = cmd[2]; renderSkillChips(); if (!text.trim() && !pending.images.length && !pending.files.length) return persistIfReal(); }
  const m = { role: 'user', content: text.trim() };
  if (pending.images.length) m.images = pending.images.map(x => x.dataUrl);
  if (pending.files.length) m.files = pending.files;
  current.messages.push(m);
  if (current.messages.length === 1) current.title = (text.trim() || m.files?.[0]?.name || 'Gambar').slice(0, 48);
  pending = { images: [], files: [] }; renderAttachments();
  await generate();
}

async function generate() {
  busy = true; $('#send').hidden = true; $('#stop').hidden = false; showBanner(''); genRoot = folderOn ? rootPath : '';
  const a = { role: 'assistant', content: '', thinking: '', model: settings.model };
  const chat = current; chat.messages.push(a); await persist(); render();
  abortCtl = new AbortController();
  try {
    let extra = '';
    const lastUser = [...chat.messages].reverse().find(m => m.role === 'user');
    if (webOn && lastUser?.content) {
      a.status = 'Mencari di web…'; renderLast();
      try {
        a.sources = await webContext(lastUser.content);
        if (a.sources.length) extra = `Hasil pencarian web (tanggal ${new Date().toLocaleDateString('id-ID')}). Jawab berdasarkan sumber ini bila relevan, sebutkan nomor sumber seperti [1], dan katakan jika sumber tidak memadai:\n` + a.sources.map((s, i) => `[${i + 1}] ${s.title} — ${s.url}\n${s.text || s.snippet}`).join('\n\n');
        else showBanner('Pencarian web tidak menemukan hasil; menjawab tanpa web.');
      } catch (e) { showBanner('Pencarian web gagal: ' + e.message + '. Menjawab tanpa web.'); }
      delete a.status;
    }
    let rag = '';
    const proj = projects.find(p => p.id === chat.projectId);
    if (proj?.index?.chunks.length && lastUser?.content) {
      a.status = 'Mencari di dokumen proyek…'; renderLast();
      try {
        const top = await ragSearch(proj.index, lastUser.content);
        a.docs = top.map(c => ({ f: c.f, t: c.t.slice(0, 240) }));
        rag = `Kutipan paling relevan dari basis pengetahuan proyek "${proj.name}". Jawab berdasarkan kutipan ini, sebutkan nama berkas sumbernya, dan katakan terus terang bila jawabannya tidak ada di sana:\n` + top.map(c => `--- (${c.f})\n${c.t}`).join('\n\n');
      } catch (e) { showBanner(`Pencarian dokumen gagal: ${e.message}. Pastikan model embedding terpasang: ollama pull ${proj.index.model}`); }
      delete a.status;
    }
    if (libOn && lastUser?.content) {
      a.status = 'Mencari di perpustakaan…'; renderLast();
      try {
        const hits = await libSearch(lastUser.content, 6);
        if (hits.length) {
          const ocrNote = hits.some(h => h.ocr) ? ' Rujukan bertanda (OCR) dibaca dari hasil scan sehingga hurufnya bisa keliru: jangan kutip persis tanpa menyebut bahwa teksnya perlu dicek ke kitab asli.' : '';
          a.docs = [...(a.docs || []), ...hits.map(h => ({ f: libCite(h), t: h.text.slice(0, 240) }))];
          rag += (rag ? '\n\n' : '') + 'Rujukan dari perpustakaan pengguna (kitab dan buku di komputernya). Jadikan sumber utama bila relevan: sebut sumber dengan nomor [n] beserta nama berkas dan halamannya, dan ikuti istilah serta tata bahasa pada rujukan. Bila rujukan tidak relevan atau tidak cukup, katakan terus terang; jangan mengarang kutipan atau nomor halaman.' + ocrNote + '\n' + hits.map((h, i) => `[${i + 1}] (${libCite(h)})\n${h.text}`).join('\n\n');
        }
      } catch (e) { showBanner('Pencarian perpustakaan gagal: ' + e.message); }
      delete a.status;
    }
    const work = buildMessages(extra, rag), useTools = folderOn;
    if (useTools) { a.loop = []; a.steps = []; }
    for (let turn = 0; turn < 10; turn++) {
      const r = await fetch('/api/chat', {
        method: 'POST', signal: abortCtl.signal,
        body: JSON.stringify({ model: settings.model, messages: work, stream: true, ...(useTools ? { tools: TOOLS } : {}), ...(thinkOn ? { think: true } : {}), options: { temperature: settings.temp, num_ctx: settings.ctx } }),
      });
      if (!r.ok) { let t = await r.text(); try { t = JSON.parse(t).error || t; } catch {} if (/think/i.test(t)) t += ' — model ini tidak mendukung mode berpikir; matikan tombol Berpikir atau pakai qwen3/deepseek-r1.'; throw new Error(/tool/i.test(t) ? t + ' — pilih model yang mendukung tool (mis. qwen3, llama3.1+, mistral-nemo) untuk akses folder.' : t); }
      const reader = r.body.getReader(), dec = new TextDecoder(); let buf = '', iterText = '', calls = [], started = false;
      for (;;) {
        const { done, value } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true }); let n;
        while ((n = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, n).trim(); buf = buf.slice(n + 1); if (!line) continue;
          const j = JSON.parse(line); if (j.error) throw new Error(j.error);
          const c = j.message?.content || '';
          if (c && !started) { started = true; if (a.content && !a.content.endsWith('\n')) a.content += '\n\n'; }
          a.content += c; iterText += c; a.thinking += j.message?.thinking || '';
          if (j.message?.tool_calls) calls.push(...j.message.tool_calls);
          if (current === chat) renderLast();
        }
      }
      if (!calls.length || !useTools) { a.final = iterText; break; }
      const am = { role: 'assistant', content: iterText, tool_calls: calls }; work.push(am); a.loop.push(am);
      for (const call of calls) {
        a.status = 'Menjalankan ' + (call.function?.name || 'tool') + '…'; if (current === chat) renderLast();
        const { step, text } = await runTool(call); a.steps.push(step); delete a.status; if (typeof renderPanel === 'function') renderPanel();
        const tm = { role: 'tool', tool_name: call.function?.name, content: text.slice(0, 12000) }; work.push(tm); a.loop.push(tm);
        if (current === chat) renderLast();
      }
      if (turn === 9) { a.error = 'Batas 10 langkah tercapai. Tulis “lanjutkan” untuk meneruskan.'; a.final = iterText; }
    }
  } catch (e) { if (e.name !== 'AbortError') a.error = e.message; }
  busy = false; abortCtl = null; $('#send').hidden = false; $('#stop').hidden = true;
  if (!a.content && !a.thinking && !a.error && !a.steps?.length) chat.messages.pop();
  if (a.content && chat.messages.length === 2 && !chat.titled && !chat.temp) autoTitle(chat);
  await autoSaveDocs(a);
  await persist(); if (current === chat) { cancelAnimationFrame(raf); raf = 0; render(); }
}
async function autoTitle(chat) {
  chat.titled = true;
  try {
    const q = chat.messages[0].content.slice(0, 400), ans = chat.messages[1].content.slice(0, 400);
    const r = await fetch('/api/chat', { method: 'POST', signal: AbortSignal.timeout(30000), body: JSON.stringify({ model: settings.model, stream: false, think: false, options: { temperature: 0.2, num_predict: 24 },
      messages: [{ role: 'user', content: `Buat judul percakapan 3-6 kata (tanpa tanda kutip, tanpa titik) untuk:\nPengguna: ${q}\nAI: ${ans}\nHanya tulis judulnya.` }] }) });
    const t = ((await r.json()).message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/["“”*#\n.]/g, ' ').trim().slice(0, 60);
    if (t) { chat.title = t; await persist(); renderSidebar(); if (typeof applyView === 'function') applyView(); }
  } catch {}
}
$('#stop').onclick = () => abortCtl?.abort();

/* ---------- Lampiran ---------- */
const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|html?|css|js|mjs|ts|py|java|c|cpp|h|go|rs|sql|xml|yaml|yml|ini|log|sh|php|rb)$/i;
const readAs = (f, how) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r[how](f); });
let pdfjs;
async function pdfToText(f, max = 300000) {
  pdfjs ??= await import('/vendor/pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument({ data: await f.arrayBuffer() }).promise; let out = '';
  for (let n = 1; n <= doc.numPages && out.length < max; n++) {
    const tc = await (await doc.getPage(n)).getTextContent();
    out += `\n[Halaman ${n}]\n` + tc.items.map(i => i.str + (i.hasEOL ? '\n' : '')).join('');
  }
  return out.trim();
}
async function addFiles(fileList, target) {
  for (const f of fileList) {
    if (f.type.startsWith('image/') && target === pending) {
      pending.images.push({ name: f.name, dataUrl: await shrinkImage(f) });
    } else if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
      try {
        showBanner(`Membaca ${f.name}…`); const { text, ocr, cut, all } = await pdfTextOrOcr(f, undefined, 40); showBanner('');
        if (!text) showBanner(`“${f.name}” tidak berisi teks yang bisa dibaca, termasuk dengan OCR.`);
        else { target.files.push({ name: f.name, text }); if (ocr) showBanner(`“${f.name}” dibaca dengan OCR${cut ? ` (hanya ${cut} dari ${all} halaman pertama)` : ''}. Hurufnya bisa keliru, terutama teks berharakat.`); if (target === pending && text.length > 24000) showBanner(`“${f.name}” besar (${Math.round(text.length / 1000)} rb karakter) dan bisa terpotong oleh konteks model. Untuk dokumen besar, masukkan ke Proyek agar dicari per bagian.`); }
      } catch (e) { showBanner(`Gagal membaca PDF “${f.name}”: ${e.message}`); }
    } else if (f.type.startsWith('text/') || TEXT_EXT.test(f.name)) {
      if (f.size > 400 * 1024) { showBanner(`“${f.name}” terlalu besar (maks 400 KB per berkas teks).`); continue; }
      const text = await readAs(f, 'readAsText'); target.files.push({ name: f.name, text });
      if (target === pending && text.length > 24000) showBanner(`“${f.name}” besar (${Math.round(text.length / 1000)} rb karakter) dan bisa terpotong oleh konteks model. Untuk dokumen besar, masukkan ke Proyek agar dicari per bagian.`);
    } else showBanner(`Format “${f.name}” belum didukung. Gunakan PDF, berkas teks, atau gambar.`);
  }
}
async function shrinkImage(f) { // perkecil agar ringan untuk model visi
  const url = await readAs(f, 'readAsDataURL'); const img = new Image(); img.src = url; await img.decode();
  const k = Math.min(1, 1280 / Math.max(img.width, img.height)); if (k === 1 && f.size < 600e3) return url;
  const c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', .88);
}
function renderAttachments() {
  const box = $('#attachments'); box.replaceChildren();
  pending.images.forEach((x, i) => { const s = document.createElement('span'); s.className = 'chip'; s.innerHTML = `${ic('image', 14)} ${esc(x.name)} <b>${ic('x', 12)}</b>`; s.querySelector('b').onclick = () => { pending.images.splice(i, 1); renderAttachments(); }; box.append(s); });
  pending.files.forEach((x, i) => { const s = document.createElement('span'); s.className = 'chip'; s.innerHTML = `${ic('doc', 14)} ${esc(x.name)} <b>${ic('x', 12)}</b>`; s.querySelector('b').onclick = () => { pending.files.splice(i, 1); renderAttachments(); }; box.append(s); });
}
$('#attach').onclick = () => $('#file').click();
$('#file').onchange = async e => { await addFiles(e.target.files, pending); e.target.value = ''; renderAttachments(); };
$('#input').addEventListener('paste', async e => { const fs = [...e.clipboardData.files]; if (fs.length) { e.preventDefault(); await addFiles(fs, pending); renderAttachments(); } });
document.addEventListener('dragover', e => e.preventDefault());
document.addEventListener('drop', async e => { e.preventDefault(); await addFiles(e.dataTransfer.files, pending); renderAttachments(); });

/* ---------- Menu + dan chip fitur ---------- */
const FEAT_ICON = { lib: ic('library', 14), web: ic('globe', 14), think: ic('brain', 14), folder: ic('folder', 14) };
function featState() { return { lib: libOn, web: webOn, think: thinkOn, folder: typeof folderOn !== 'undefined' && folderOn }; }
function renderFeat() {
  try {
    const st = featState(), box = $('#featChips'); box.replaceChildren();
    const lab = { lib: 'Perpustakaan', web: 'Riset', think: 'Berpikir', folder: typeof folderName === 'function' && rootPath ? folderName() : 'Folder' };
    const btn = { web: '#web', think: '#thinkBtn', folder: '#folderBtn' };
    for (const k of ['lib', 'web', 'think', 'folder']) if (st[k]) {
      const c = document.createElement('span'); c.className = 'chip'; c.innerHTML = `${FEAT_ICON[k]} ${esc(lab[k])} <b>${ic('x', 12)}</b>`; c.title = 'Klik untuk mematikan';
      c.onclick = () => k === 'lib' ? toggleLib() : $(btn[k]).click(); box.append(c);
    }
    if (!$('#plusMenu').hidden) drawPlus();
    if (typeof renderPanel === 'function') renderPanel();
  } catch {}
}
function drawPlus() {
  const st = featState(), menu = $('#plusMenu'), mac = /Mac/i.test(navigator.platform);
  const rows = [
    { i: ic('clip'), t: 'Unggah atau tambahkan file', k: mac ? '⌘U' : 'Ctrl+U', f: () => $('#attach').click(), close: 1 },
    { i: ic('folder'), t: 'Folder kerja', c: st.folder, f: () => $('#folderBtn').click(), close: !rootPath },
    { i: ic('bolt'), t: 'Skill', f: () => { $('#input').value = '/'; $('#input').focus(); updateSlash(); }, close: 1 },
    { sep: 1 },
    { i: ic('library'), t: 'Perpustakaan (kitab & buku saya)', c: st.lib, f: () => toggleLib() },
    { i: ic('globe'), t: 'Riset (cari di web)', c: st.web, f: () => $('#web').click() },
    { i: ic('brain'), t: 'Berpikir', c: st.think, f: () => $('#thinkBtn').click() },
    { i: ic('memory'), t: 'Memori', c: settings.memory !== false, f: () => { settings.memory = settings.memory === false; saveSettings(); drawPlus(); } },
  ];
  menu.replaceChildren(...rows.map(r => {
    if (r.sep) { const d = document.createElement('div'); d.className = 'msep'; return d; }
    const d = document.createElement('div'); d.className = 'mi';
    d.innerHTML = `<span class="ic">${r.i}</span><span>${esc(r.t)}</span>` + (r.k ? `<span class="k">${r.k}</span>` : '') + (r.c ? '<span class="ck">' + ic('check', 16) + '</span>' : '');
    d.onclick = () => { r.f(); if (r.close) menu.hidden = true; setTimeout(renderFeat, 0); }; return d;
  }));
}
$('#plusBtn').onclick = e => { e.stopPropagation(); const m = $('#plusMenu'); m.hidden = !m.hidden; if (!m.hidden) drawPlus(); };
document.addEventListener('click', e => { if (!e.target.closest('#plusMenu')) $('#plusMenu').hidden = true; });
document.addEventListener('keydown', e => { if (e.key === 'Escape') $('#plusMenu').hidden = true; if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'u') { e.preventDefault(); $('#attach').click(); } });

/* ---------- Pustaka: Proyek, Skill, Artefak ---------- */
function collectArtifacts() {
  const out = [];
  for (const c of chats) for (const m of c.messages) if (m.role === 'assistant')
    for (const mm of m.content.matchAll(/```(html|svg)[^\n]*\n([\s\S]*?)```/gi)) if (/<(html|svg|body|div|canvas|script)/i.test(mm[2]))
      out.push({ chat: c, code: mm[2], t: c.updated, title: (mm[2].match(/<title>([^<]+)/i) || mm[2].match(/<h1[^>]*>([^<]+)/i) || [])[1] || c.title });
  return out.sort((a, b) => b.t - a.t);
}
function showSearch() { setSide(true); $('#searchWrap').hidden = false; $('#search').focus(); }
$('#navSearch').onclick = showSearch;
const narrow = () => matchMedia('(max-width:860px)').matches;
const setSide = open => { // open: true/false; di layar lebar = tampil/sembunyi, di layar sempit = geser masuk/keluar
  if (narrow()) $('#sidebar').classList.toggle('open', open);
  else { $('#app').classList.toggle('collapsed', !open); localStorage.setItem('om-side', open ? '1' : '0'); }
};
const sideOpen = () => narrow() ? $('#sidebar').classList.contains('open') : !$('#app').classList.contains('collapsed');
$('#collapseSide').onclick = () => setSide(false);
$('#scrim').onclick = () => setSide(false);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && narrow() && sideOpen()) setSide(false); });
if (!narrow() && localStorage.getItem('om-side') === '0') $('#app').classList.add('collapsed');
const updateProfile = () => { const n = settings.name || 'Pengguna'; $('#pname').textContent = n; $('#avatar').textContent = n.trim()[0]?.toUpperCase() || 'P'; };
$('#themeBtn').onclick = () => { const dark = matchMedia('(prefers-color-scheme: dark)').matches; const cur = settings.theme === 'auto' ? (dark ? 'dark' : 'light') : settings.theme; settings.theme = cur === 'dark' ? 'light' : 'dark'; saveSettings(); applyTheme(); };

/* ---------- Composer ---------- */
const webBtn = $('#web');
const syncWeb = () => { webBtn.style.background = webOn ? 'var(--accent)' : ''; webBtn.style.color = webOn ? '#fff' : ''; webBtn.title = webOn ? 'Pencarian web AKTIF (query dikirim ke DuckDuckGo)' : 'Aktifkan pencarian web'; };
webBtn.onclick = () => { webOn = !webOn; localStorage.setItem('ai-lokal-web', webOn ? '1' : '0'); syncWeb(); renderFeat(); };
syncWeb(); renderFeat();
const input = $('#input');
input.addEventListener('input', () => { updateSlash(); input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight, 220) + 'px'; });
input.addEventListener('keydown', e => { if (!sm.hidden && (e.key === 'Tab' || e.key === 'Enter') && !e.shiftKey) { e.preventDefault(); const k = skills.find(x => slug(x.name) === sm.firstChild.dataset.s); if (k) pickSlash(k); return; } if (e.key === 'Escape') sm.hidden = true; if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#composer').requestSubmit(); } });
$('#composer').onsubmit = e => { e.preventDefault(); const t = input.value; input.value = ''; input.style.height = 'auto'; send(t); };
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
if (!SR) $('#mic').hidden = true; else {
  let rec; $('#mic').onclick = () => {
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = 'id-ID'; rec.interimResults = false;
    rec.onresult = e => { input.value += (input.value ? ' ' : '') + e.results[0][0].transcript; input.dispatchEvent(new Event('input')); };
    rec.onend = () => { rec = null; $('#mic').innerHTML = ic('mic'); $('#mic').classList.remove('rec'); }; rec.start(); $('#mic').innerHTML = ic('record'); $('#mic').classList.add('rec');
  };
}

/* ---------- Model, banner, header ---------- */
function showBanner(t) { const b = $('#banner'); b.textContent = t; b.hidden = !t; }
async function loadModels() {
  const sel = $('#modelSel');
  try {
    const r = await fetch('/api/tags'); const j = await r.json(); if (!r.ok || j.error) throw new Error(j.error || r.status);
    const names = (j.models || []).map(m => m.name).filter(n => !/embed|bge-|minilm|e5-|gte-/i.test(n)).sort();
    sel.innerHTML = names.length ? names.map(n => `<option>${esc(n)}</option>`).join('') : '<option value="">(belum ada model)</option>';
    if (!names.includes(settings.model)) settings.model = names[0] || '';
    sel.value = settings.model; saveSettings();
    showBanner(names.length ? '' : 'Ollama terhubung, tetapi belum ada model. Buka Pengaturan, lalu Unduh model, mis. “qwen3:8b”.');
  } catch (e) { sel.innerHTML = '<option value="">(Ollama tidak terhubung)</option>'; showBanner('Tidak bisa terhubung ke Ollama. Install dari ollama.com lalu jalankan “ollama serve”. ' + e.message); }
}
$('#styleSel').value = settings.style;
$('#styleSel').onchange = e => { settings.style = e.target.value; saveSettings(); };
$('#modelSel').onchange = e => { settings.model = e.target.value; saveSettings(); };
$('#projSel').onchange = async e => { if (current) { current.projectId = e.target.value; if (!current.draft) persist(); await applyProjectFolder(); renderSidebar(); } };
$('#instant').onclick = () => { if (!busy && view === 'chat' && current && !current.projectId && !current.temp && !current.messages.length) return $('#input').focus(); newChat(); };
$('#newChat').onclick = () => newChat();
$('#tempChat').onclick = () => { if (busy) return; if (current?.temp) newChat(); else newChat('', true); syncTemp(); };
const syncTemp = () => { const b = $('#tempChat'); b.style.background = current?.temp ? 'var(--accent)' : ''; b.style.color = current?.temp ? '#fff' : ''; b.title = current?.temp ? 'Keluar dari obrolan sementara' : 'Obrolan sementara (tidak disimpan)'; };
let thinkOn = localStorage.getItem('ai-lokal-think') === '1';
const syncThink = () => { const b = $('#thinkBtn'); b.style.background = thinkOn ? 'var(--accent)' : ''; b.style.color = thinkOn ? '#fff' : ''; b.title = thinkOn ? 'Mode berpikir AKTIF (butuh model reasoning mis. qwen3, deepseek-r1)' : 'Aktifkan mode berpikir'; };
$('#thinkBtn').onclick = () => { thinkOn = !thinkOn; localStorage.setItem('ai-lokal-think', thinkOn ? '1' : '0'); syncThink(); renderFeat(); };
syncThink();
document.addEventListener('keydown', e => {
  const mod = e.metaKey || e.ctrlKey; if (!mod) return;
  if (e.key.toLowerCase() === 'k') { e.preventDefault(); showSearch(); }
  else if (e.shiftKey && e.key.toLowerCase() === 'o') { e.preventDefault(); newChat(); }
});
$('#toggleSide').onclick = () => setSide(!sideOpen());
$('#search').oninput = renderSidebar;
$('#exportChat').onclick = () => {
  if (!current?.messages.length) return;
  const md = `# ${current.title}\n\n` + current.messages.map(m => `**${m.role === 'user' ? 'Anda' : 'AI'}:**\n\n${m.content}`).join('\n\n---\n\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown' })); a.download = current.title.replace(/[^\w\- ]+/g, '').trim() + '.md'; a.click();
};

/* ---------- Pengaturan ---------- */
const dlg = $('#settings');
function openSettings(pane = 'akun') {
  $('#setName').value = settings.name || ''; $('#setMemory').checked = settings.memory !== false; $('#setProfile').value = settings.profile; $('#setTemp').value = settings.temp; $('#tempVal').textContent = settings.temp;
  $('#setCtx').value = settings.ctx; $('#setEmb').value = settings.emb; $('#setTheme').value = settings.theme; $('#setFont').value = settings.font || 16; $('#setEmail').value = settings.email || ''; $('#setJob').value = settings.job || ''; $('#setWebDef').checked = webOn;
  showPane(pane); renderUsage(); if (!dlg.open) dlg.showModal();
}
$('#setTemp').oninput = e => $('#tempVal').textContent = e.target.value;
dlg.addEventListener('close', () => {
  settings.name = $('#setName').value.trim(); settings.email = $('#setEmail').value.trim(); settings.job = $('#setJob').value; settings.font = +$('#setFont').value; settings.memory = $('#setMemory').checked; settings.profile = $('#setProfile').value; settings.temp = +$('#setTemp').value; settings.ctx = +$('#setCtx').value; settings.emb = $('#setEmb').value.trim() || defaults.emb; settings.theme = $('#setTheme').value;
  saveSettings(); applyTheme(); updateProfile(); renderFeat(); webOn = $('#setWebDef').checked; localStorage.setItem('ai-lokal-web', webOn ? '1' : '0'); syncWeb(); renderFeat();
});
$('#pullBtn').onclick = async () => {
  const name = $('#pullName').value.trim(), st = $('#pullStatus'); if (!name) return;
  st.textContent = 'Memulai…'; $('#pullBtn').disabled = true;
  try {
    const r = await fetch('/api/pull', { method: 'POST', body: JSON.stringify({ name, stream: true }) });
    const reader = r.body.getReader(), dec = new TextDecoder(); let buf = '';
    for (;;) {
      const { done, value } = await reader.read(); if (done) break; buf += dec.decode(value, { stream: true }); let n;
      while ((n = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, n).trim(); buf = buf.slice(n + 1); if (!line) continue; const j = JSON.parse(line);
        if (j.error) throw new Error(j.error);
        st.textContent = j.status + (j.total ? ` ${Math.round(j.completed / j.total * 100)}%` : '');
      }
    }
    st.textContent = `${name} siap dipakai`; settings.model = name; await loadModels();
  } catch (e) { st.textContent = 'Gagal: ' + e.message; }
  $('#pullBtn').disabled = false;
};

/* ---------- Akses folder ---------- */
let rootPath = '', folderOn = false, genRoot = '';
const FS_H = { 'content-type': 'application/json', 'x-ai-lokal': '1' };
const APP_VERSION = '3.5';
const OLD_SERVER_MSG = 'Server Open Mind yang berjalan adalah versi lama (belum punya akses folder). Hentikan dengan: lsof -ti tcp:3000 | xargs kill — lalu jalankan lagi: npm start';
async function fsCall(url, body) {
  const r = await fetch(url, body ? { method: 'POST', headers: FS_H, body: JSON.stringify(body) } : { headers: FS_H });
  if (r.status === 404) throw new Error(OLD_SERVER_MSG);
  const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(j.error || 'HTTP ' + r.status); return j;
}
const folderName = () => rootPath.split(/[\\/]/).filter(Boolean).pop() || rootPath;
function syncFolder() {
  const b = $('#folderBtn'); b.style.background = folderOn ? 'var(--accent)' : ''; b.style.color = folderOn ? '#fff' : '';
  b.textContent = folderOn ? folderName() : 'Folder'; b.title = folderOn ? `Akses folder AKTIF: ${rootPath}` : 'Beri model akses ke satu folder';
  { const p = typeof activeProject === 'function' && activeProject(); $('#rootInfo').textContent = !p ? 'Folder hanya bisa dipilih di dalam proyek. Buka atau buat proyek dulu.' : rootPath ? `Folder proyek “${p.name}”: ${rootPath}${p.folderOff ? ' (dimatikan)' : ''}` : `Proyek “${p.name}” belum punya folder.`; } renderFeat(); if (typeof updateFolderBtn === 'function') updateFolderBtn();
}
const NO_PROJ_MSG = 'Folder hanya bisa dipakai di dalam proyek. Buka atau buat proyek dulu; tiap proyek punya foldernya sendiri.';
async function setFolder(p) {
  const pr = activeProject(); if (!pr) throw new Error(NO_PROJ_MSG);
  const j = await fsCall('/fs/root', { path: p }); rootPath = j.path;
  pr.folder = rootPath; delete pr.folderOff; await DB.put('projects', pr);
  folderOn = true; addRecentFolder(rootPath); syncFolder(); renderSidebar();
}
$('#folderBtn').onclick = async () => {
  const pr = activeProject(); if (!pr) return showBanner(NO_PROJ_MSG);
  if (!pr.folder) return openBrowse();
  folderOn = !folderOn; if (folderOn) delete pr.folderOff; else pr.folderOff = true; await DB.put('projects', pr); syncFolder(); renderSidebar();
};
$('#pickFolder').onclick = () => openBrowse();
$('#testFolder').onclick = async () => {
  const o = $('#testOut'); o.textContent = 'Menguji…';
  try { if (!rootPath) throw new Error('Belum ada folder kerja. Pilih atau ketik path-nya dulu.'); const j = await fsCall('/fs/tool', { name: 'list_files', args: { path: '.' }, root: rootPath }); o.textContent = 'Berhasil. ' + j.result.split('\n').slice(0, 6).join(' · '); }
  catch (e) { o.textContent = 'Gagal: ' + e.message; }
};
$('#setRootBtn').onclick = async () => { const v = $('#rootInput').value.trim(); if (!v) return; try { await setFolder(v); $('#rootInput').value = ''; $('#rootErr').textContent = ''; } catch (e) { $('#rootErr').textContent = e.message; } };
const bd = $('#browseDlg'); let browsePath = '', browseCb = null; bd.addEventListener('close', () => { browseCb = null; });
async function openBrowse(p = '') {
  try {
    const j = await fsCall('/fs/browse?path=' + encodeURIComponent(p)); browsePath = j.path;
    $('#bPath').textContent = j.path; $('#bErr').textContent = '';
    const row = (label, target) => { const d = document.createElement('div'); d.className = 'item'; d.innerHTML = `<span>${label.startsWith('..') ? ic('back', 16) : ic('folder', 16)}</span><span class="t">${esc(label)}</span>`; d.onclick = () => openBrowse(target); return d; };
    $('#bList').replaceChildren(...(j.parent ? [row('.. (naik)', j.parent)] : []), ...j.dirs.map(n => row(n, j.path + (j.path.endsWith('/') || j.path.endsWith('\\') ? '' : (j.path.includes('\\') ? '\\' : '/')) + n)));
    if (!bd.open) bd.showModal();
  } catch (e) { showBanner('Akses folder tidak tersedia: ' + e.message); }
}
$('#bChoose').onclick = async () => { try { if (browseCb) { const cb = browseCb; browseCb = null; await cb(browsePath); } else await setFolder(browsePath); bd.close(); } catch (e) { $('#bErr').textContent = e.message; } };
const TOOLS = [
  { type: 'function', function: { name: 'list_files', description: 'Daftar isi sebuah folder di folder kerja pengguna.', parameters: { type: 'object', properties: { path: { type: 'string', description: 'Path relatif dari folder kerja; "." untuk folder kerja itu sendiri' } } } } },
  { type: 'function', function: { name: 'read_file', description: 'Baca isi berkas teks di folder kerja (maks 20.000 karakter per panggilan; gunakan start untuk melanjutkan).', parameters: { type: 'object', properties: { path: { type: 'string' }, start: { type: 'number', description: 'Offset karakter awal' } }, required: ['path'] } } },
  { type: 'function', function: { name: 'search_files', description: 'Cari teks (tanpa membedakan huruf besar/kecil) di semua berkas teks dan nama berkas di folder kerja.', parameters: { type: 'object', properties: { query: { type: 'string' }, path: { type: 'string', description: 'Subfolder untuk dibatasi, opsional' } }, required: ['query'] } } },
  { type: 'function', function: { name: 'write_file', description: 'Buat atau timpa berkas teks di folder kerja. Pengguna akan diminta menyetujui. Berikan isi LENGKAP berkas.', parameters: { type: 'object', properties: { path: { type: 'string' }, content: { type: 'string' } }, required: ['path', 'content'] } } },
];
const folderText = () => folderOn ? `Kamu punya akses ke folder kerja pengguna "${folderName()}" lewat tool list_files, read_file, search_files, dan write_file (path relatif). Jangan menebak isi berkas: telusuri dan baca dulu sebelum menjawab, dan sebutkan nama berkas yang kamu pakai. Dokumen Word/Excel/PowerPoint/PDF yang kamu buat lewat blok kode docx/xlsx/pptx/pdf otomatis disimpan langsung di folder kerja ini, jadi cukup sebutkan nama berkasnya. write_file hanya bila pengguna memintanya; pengguna akan menyetujui tiap penulisan. Berkas tersembunyi (diawali titik) tidak bisa diakses.` : '';
const cd = $('#confirmDlg');
function askWrite(args) {
  return new Promise(async res => {
    let exists = 'false'; try { exists = (await fsCall('/fs/tool', { name: '_exists', args: { path: args.path }, root: genRoot })).result; } catch {}
    $('#cTitle').textContent = exists === 'true' ? 'Timpa berkas?' : 'Buat berkas baru?';
    $('#cInfo').textContent = `${args.path} — ${String(args.content ?? '').length} karakter` + (exists === 'true' ? ' (berkas lama dicadangkan otomatis)' : '');
    $('#cPrev').textContent = String(args.content ?? '').slice(0, 1500) + (String(args.content ?? '').length > 1500 ? '\n…' : '');
    cd.returnValue = ''; cd.onclose = () => res(cd.returnValue === 'yes'); cd.showModal();
  });
}
async function runTool(call) {
  const name = call.function?.name; let args = call.function?.arguments ?? {};
  if (typeof args === 'string') try { args = JSON.parse(args); } catch { args = {}; }
  const step = { name, label: args.path || args.query || '.', ok: false };
  let text;
  if (!genRoot) text = 'Akses folder tidak aktif.';
  else if (name === 'write_file' && !(await askWrite(args))) text = 'Pengguna menolak penulisan berkas ini.';
  else { try { const j = await fsCall('/fs/tool', { name, args, root: genRoot }); if (j.ok === false) throw new Error(j.error); text = j.result; step.ok = true; } catch (e) { text = 'Galat: ' + e.message; } }
  step.path = args.path; const dm = text.match(/\[\+(\d+) −(\d+)\]/); if (dm) step.diff = { a: +dm[1], r: +dm[2] };
  step.note = step.ok ? `${text.length} karakter` : text.slice(0, 400);
  return { step, text };
}

/* ---------- Skill ---------- */
const slug = n => n.toLowerCase().trim().replace(/[^a-z0-9\u00C0-\u024F]+/g, '-').replace(/^-|-$/g, '');
const sd = $('#skillDlg'); let editingSkill = null;
function renderSkills() { if (view === 'skills') renderPage(); }
function renderSkillChips() {
  const box = $('#activeSkills'); box.replaceChildren();
  (current?.skills || []).map(id => skills.find(k => k.id === id)).filter(Boolean).forEach(k => {
    const s = document.createElement('span'); s.className = 'chip'; s.innerHTML = `${ic('bolt', 14)} ${esc(k.name)} <b title="Nonaktifkan di obrolan ini">${ic('x', 12)}</b>`;
    s.querySelector('b').onclick = () => { current.skills = current.skills.filter(x => x !== k.id); renderSkillChips(); persistIfReal(); }; box.append(s);
  });
}
function editSkill(k, prefill = {}) {
  editingSkill = k || { id: uid(), name: '', description: '', instructions: '', always: false, ...prefill };
  $('#kName').value = editingSkill.name; $('#kDesc').value = editingSkill.description; $('#kInstr').value = editingSkill.instructions;
  $('#kAlways').checked = !!editingSkill.always; $('#kDelete').hidden = !k; sd.showModal();
}
$('#kSave').onclick = async () => {
  const name = $('#kName').value.trim(), instructions = $('#kInstr').value.trim();
  if (!name) return $('#kName').focus(); if (!instructions) return $('#kInstr').focus();
  if (skills.some(k => k !== editingSkill && slug(k.name) === slug(name))) return alert('Nama skill sudah dipakai.');
  Object.assign(editingSkill, { name, description: $('#kDesc').value.trim(), instructions, always: $('#kAlways').checked });
  await DB.put('skills', editingSkill); if (!skills.includes(editingSkill)) skills.push(editingSkill); sd.close(); renderSkills();
};
$('#kDelete').onclick = async () => {
  if (!confirm(`Hapus skill “${editingSkill.name}”?`)) return;
  await DB.del('skills', editingSkill.id); skills = skills.filter(k => k !== editingSkill); sd.close(); renderSkills(); renderSkillChips();
};
$('#kExport').onclick = () => {
  const md = `---\nname: ${$('#kName').value.trim()}\ndescription: ${$('#kDesc').value.trim().replace(/\n/g, ' ')}\n---\n\n${$('#kInstr').value.trim()}\n`;
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown' })); a.download = (slug($('#kName').value) || 'skill') + '.SKILL.md'; a.click();
};
$('#kImportBtn').onclick = () => $('#kImport').click();
$('#kImport').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const t = await readAs(f, 'readAsText'); let name = '', description = '', body = t;
  try { if (/\.json$/i.test(f.name)) { const j = JSON.parse(t); ({ name = '', description = '', instructions: body = '' } = Array.isArray(j) ? j[0] : j); }
    else { const m = t.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/); if (m) { body = m[2].trim(); for (const l of m[1].split(/\r?\n/)) { const kv = l.match(/^(\w[\w-]*):\s*(.*)$/); if (kv?.[1] === 'name') name = kv[2]; if (kv?.[1] === 'description') description = kv[2]; } } } }
  catch { return alert('Berkas skill tidak valid.'); }
  $('#kName').value = name || f.name.replace(/\.(skill\.md|md|json)$/i, ''); $('#kDesc').value = description; $('#kInstr').value = body.trim();
};
// menu garis miring: ketik "/" di awal pesan
const sm = $('#slashMenu');
function updateSlash() {
  const m = $('#input').value.match(/^\/(\S*)$/); if (!m || !skills.length) return sm.hidden = true;
  const list = skills.filter(k => slug(k.name).startsWith(m[1].toLowerCase())); sm.hidden = !list.length;
  sm.replaceChildren(...list.map(k => { const d = document.createElement('div'); d.className = 'item'; d.dataset.s = slug(k.name);
    d.innerHTML = `<b>/${esc(slug(k.name))}</b><span class="muted t">${esc(k.description || '')}</span>`; d.onmousedown = e => { e.preventDefault(); pickSlash(k); }; return d; }));
}
function pickSlash(k) { $('#input').value = '/' + slug(k.name) + ' '; sm.hidden = true; $('#input').focus(); }
(async () => { // skill contoh saat pertama kali dipakai
  if (localStorage.getItem('ai-lokal-seeded')) return; localStorage.setItem('ai-lokal-seeded', '1');
  const ex = [
    { name: 'Rapikan Tulisan', description: 'Perbaiki ejaan, tata bahasa, dan alur tulisan Indonesia', instructions: 'Perbaiki ejaan (PUEBI/KBBI), tanda baca, tata bahasa, dan alur tulisan pengguna tanpa mengubah makna atau gaya penulis. Tampilkan hasil perbaikan lebih dulu, lalu daftar singkat perubahan penting.' },
    { name: 'Ringkas Dokumen', description: 'Ringkasan terstruktur: inti, poin penting, tindak lanjut', instructions: 'Ringkas teks/dokumen yang diberikan dengan format: (1) Inti dalam 2 kalimat, (2) 5 poin penting, (3) Pertanyaan atau tindak lanjut yang muncul. Jangan menambah informasi yang tidak ada di dokumen.' },
  ];
  for (const e of ex) { const k = { id: uid(), always: false, ...e }; await DB.put('skills', k); skills.push(k); } renderSkills();
})();

/* ---------- Proyek ---------- */
const pd = $('#projDlg'); let editing = null, draftFiles = [];
function editProject(p) {
  editing = p || { id: uid(), name: '', instructions: '', files: [] }; draftFiles = [...editing.files];
  $('#pName').value = editing.name; $('#pInstr').value = editing.instructions; $('#pDelete').hidden = !p; drawPFiles(); pd.showModal();
}
function drawPFiles() {
  $('#pFileList').replaceChildren(...draftFiles.map((f, i) => { const s = document.createElement('span'); s.className = 'chip'; s.innerHTML = `${ic('doc', 14)} ${esc(f.name)} <b>${ic('x', 12)}</b>`; s.querySelector('b').onclick = () => { draftFiles.splice(i, 1); drawPFiles(); }; return s; }));
}
$('#pFiles').onchange = async e => { const t = { files: draftFiles }; await addFiles([...e.target.files].filter(f => !f.type.startsWith('image/')), t); e.target.value = ''; drawPFiles(); };
$('#pSave').onclick = async () => {
  const name = $('#pName').value.trim(); if (!name) return $('#pName').focus();
  Object.assign(editing, { name, instructions: $('#pInstr').value.trim(), files: draftFiles, updated: Date.now() });
  const st = $('#pStatus'), total = draftFiles.reduce((n, f) => n + f.text.length, 0);
  if (total > RAG_MIN) {
    const sig = settings.emb + '|' + draftFiles.map(f => f.name + ':' + f.text.length).join(',');
    if (editing.index?.sig !== sig) {
      $('#pSave').disabled = true;
      try { editing.index = await buildIndex(draftFiles, sig, (d, n) => st.textContent = `Mengindeks ${d}/${n} potongan…`); }
      catch (e) { editing.index = null; showBanner(`Indeks dokumen gagal (${e.message}). Jalankan “ollama pull ${settings.emb}”, lalu simpan proyek lagi. Untuk sementara berkas dikirim utuh.`); }
      st.textContent = ''; $('#pSave').disabled = false;
    }
  } else editing.index = null;
  await DB.put('projects', editing); if (!projects.includes(editing)) projects.push(editing); pd.close(); renderSidebar(); if (view !== 'chat') renderPage();
};
$('#pDelete').onclick = async () => {
  if (!confirm(`Hapus proyek “${editing.name}”? Obrolan di dalamnya tidak dihapus.`)) return;
  await DB.del('projects', editing.id); projects = projects.filter(p => p !== editing);
  chats.forEach(c => { if (c.projectId === editing.id) { c.projectId = ''; DB.put('chats', c); } }); pd.close(); if (view === 'project' && viewProj === editing.id) go('projects'); else { applyProjectFolder(); renderSidebar(); if (view !== 'chat') renderPage(); }
};

/* ---------- Mulai ---------- */
window.addEventListener('load', async () => {
  applyTheme();
  [chats, projects, skills, schedules] = await Promise.all([DB.all('chats'), DB.all('projects'), DB.all('skills'), DB.all('schedules')]);
  syncFolder(); updateProfile(); current = mkChat(); go('chat'); await loadModels(); startScheduler();
  fetch('/version', { cache: 'no-store' }).then(r => r.ok ? r.json() : Promise.reject()).then(j => { if (j.version !== APP_VERSION) showBanner(`Server Open Mind masih versi ${j.version}, sedangkan tampilan versi ${APP_VERSION}. Hentikan server lama lalu jalankan ulang pemasang (lihat README), kemudian muat ulang dengan Cmd+Shift+R.`); }).catch(() => showBanner(OLD_SERVER_MSG));
});

/* ---------- Dokumen (Word/Excel/PowerPoint/PDF) ---------- */
function docFences(text) {
  const out = []; const re = /```([^\n]*)\n([\s\S]*?)```/g; let m;
  while ((m = re.exec(text))) { const parts = m[1].trim().split(/\s+/), lang = (parts[0] || '').toLowerCase(); if (DOCS.norm(lang)) out.push({ lang, info: parts.slice(1).join(' '), code: m[2] }); }
  return out;
}
// Bila folder kerja aktif, simpan dokumen hasil kerja langsung ke folder itu (berkas lama dicadangkan oleh server).
async function autoSaveDocs(a) {
  if (!genRoot || !a.content) return;
  const fences = docFences(a.content); if (!fences.length) return;
  a.saved = [];
  for (const f of fences) {
    let name = f.info || f.lang;
    try {
      const d = DOCS.build(f.lang, f.info, f.code); name = d.name;
      const j = await fsCall('/fs/save', { path: d.name, b64: DOCS.b64(d.bytes), root: genRoot });
      a.saved.push({ name: j.path, where: genRoot + '/' + j.path + ' — ' + j.note });
    } catch (e) { a.saved.push({ name, err: e.message }); }
  }
}
