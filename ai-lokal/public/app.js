'use strict';
const $ = (s, r = document) => r.querySelector(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- Penyimpanan (IndexedDB untuk obrolan/proyek, localStorage untuk pengaturan) ---------- */
const DB = (() => {
  let db;
  const open = () => new Promise((res, rej) => {
    const r = indexedDB.open('ai-lokal', 2);
    r.onupgradeneeded = () => ['chats', 'projects', 'skills'].forEach(s => { if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const tx = async (s, mode, fn) => {
    db ??= await open();
    return new Promise((res, rej) => { const t = db.transaction(s, mode); const r = fn(t.objectStore(s)); t.oncomplete = () => res(r.result); t.onerror = () => rej(t.error); });
  };
  return { all: s => tx(s, 'readonly', o => o.getAll()), put: (s, v) => tx(s, 'readwrite', o => o.put(v)), del: (s, id) => tx(s, 'readwrite', o => o.delete(id)) };
})();

const STYLES = { normal: '', ringkas: 'Gaya jawaban: sangat ringkas dan langsung ke inti, tanpa basa-basi.', penjelas: 'Gaya jawaban: menjelaskan bertahap seperti guru sabar, dengan contoh dan analogi.', formal: 'Gaya jawaban: formal, runtut, dan sopan, cocok untuk dokumen resmi.', santai: 'Gaya jawaban: santai dan akrab, seperti teman yang pintar.' };
const defaults = { emb: 'nomic-embed-text', style: 'normal', model: '', temp: 0.7, ctx: 8192, theme: 'auto', profile: '' };
const settings = { ...defaults, ...JSON.parse(localStorage.getItem('ai-lokal-settings') || '{}') };
const saveSettings = () => localStorage.setItem('ai-lokal-settings', JSON.stringify(settings));
const applyTheme = () => document.documentElement.dataset.theme = settings.theme;

let chats = [], projects = [], skills = [], current = null, busy = false, abortCtl = null;
let pending = { images: [], files: [] };
let webOn = localStorage.getItem('ai-lokal-web') === '1';
const BASE_SYSTEM = 'Kamu adalah asisten AI yang cerdas, jujur, dan membantu. Jawab dalam bahasa yang dipakai pengguna (utamanya Bahasa Indonesia). Gunakan Markdown. Jika membuat halaman web/SVG/aplikasi kecil, tulis dalam satu blok kode ```html yang lengkap agar bisa dipratinjau.';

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
    const runnable = ['js', 'javascript'].includes(lang);
    const previewable = ['html', 'svg', 'xml'].includes(lang) && /<(html|svg|body|div|canvas|script)/i.test(code);
    return `<div class="codebox"><div class="codehead"><span>${esc(lang || 'teks')}</span><span class="spacer"></span>${previewable ? '<button data-act="preview" type="button">▶ Pratinjau</button>' : ''}${runnable ? '<button data-act="run" type="button">▶ Jalankan</button>' : ''}<button data-act="copy" type="button">Salin</button></div><pre><code>${esc(code)}</code></pre></div>`;
  }).join('');
}

/* ---------- Jalankan JavaScript (sandbox iframe tanpa akses ke aplikasi/data) ---------- */
function runJS(box) {
  const code = box.querySelector('pre').textContent;
  box.querySelector('.runout')?.remove();
  const out = document.createElement('pre'); out.className = 'runout'; out.textContent = '⏳ menjalankan…\n'; box.append(out);
  const fr = document.createElement('iframe'); fr.sandbox = 'allow-scripts'; fr.style.display = 'none';
  let first = true; const add = (t, c) => { if (first) { out.textContent = ''; first = false; } out.textContent += (c === 'err' ? '✗ ' : '') + t + '\n'; };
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
  $('#projectList').replaceChildren(...projects.map(p => {
    const d = document.createElement('div'); d.className = 'item';
    d.innerHTML = `<span>📁</span><span class="t">${esc(p.name)}</span><button class="x" title="Ubah">✎</button>`;
    d.onclick = e => e.target.closest('.x') ? editProject(p) : newChat(p.id);
    return d;
  }));
  const list = chats.filter(c => !q || c.title.toLowerCase().includes(q) || c.messages.some(m => m.content.toLowerCase().includes(q))).sort((a, b) => b.updated - a.updated);
  const day = 864e5, t0 = new Date().setHours(0, 0, 0, 0);
  const groupOf = c => c.starred ? 'Favorit' : c.updated >= t0 ? 'Hari ini' : c.updated >= t0 - day ? 'Kemarin' : c.updated >= t0 - 7 * day ? '7 hari terakhir' : 'Lebih lama';
  const order = ['Favorit', 'Hari ini', 'Kemarin', '7 hari terakhir', 'Lebih lama'], nodes = [];
  const item = c => {
    const d = document.createElement('div'); d.className = 'item' + (c === current ? ' active' : '');
    d.innerHTML = `<span class="t">${esc(c.title)}</span><button class="x star" title="${c.starred ? 'Hapus dari favorit' : 'Favoritkan'}">${c.starred ? '★' : '☆'}</button><button class="x del" title="Hapus">✕</button>`;
    d.querySelector('.star').onclick = async e => { e.stopPropagation(); c.starred = !c.starred; await DB.put('chats', c); renderSidebar(); };
    d.ondblclick = async () => { const t = prompt('Ganti nama obrolan:', c.title); if (t?.trim()) { c.title = t.trim().slice(0, 80); c.titled = true; await DB.put('chats', c); renderSidebar(); } };
    d.onclick = async e => {
      if (e.target.closest('.del')) { if (confirm('Hapus obrolan ini?')) { await DB.del('chats', c.id); chats = chats.filter(x => x !== c); if (current === c) current = null; render(); } return; }
      current = c; $('#sidebar').classList.remove('open'); render();
    };
    return d;
  };
  for (const g of order) { const items = list.filter(c => groupOf(c) === g); if (!items.length) continue; const h = document.createElement('div'); h.className = 'grp'; h.textContent = g; nodes.push(h, ...items.map(item)); }
  $('#chatList').replaceChildren(...nodes);
  const sel = $('#projSel'); sel.innerHTML = '<option value="">Tanpa proyek</option>' + projects.map(p => `<option value="${p.id}">📁 ${esc(p.name)}</option>`).join('');
  sel.value = current?.projectId || '';
}
function msgEl(m, i) {
  const el = document.createElement('div'); el.className = 'msg ' + m.role; el.dataset.i = i;
  const last = current.messages.length - 1 === i;
  let h = '';
  if (m.role === 'user') {
    if (m.images?.length) h += '<div class="thumbs">' + m.images.map(s => `<img src="${s}">`).join('') + '</div>';
    if (m.files?.length) h += m.files.map(f => `<span class="chip">📄 ${esc(f.name)}</span>`).join('');
    h += `<div class="bubble">${esc(m.content)}</div><div class="acts"><button data-act="edit">Ubah</button><button data-act="copymsg">Salin</button><button data-act="mkskill">Jadikan skill</button></div>`;
  } else {
    const streaming = busy && last;
    if (m.steps?.length) h += `<details class="think"${streaming ? ' open' : ''}><summary>📁 ${m.steps.length} langkah di folder</summary><div>${m.steps.map(t => `${t.ok ? '✓' : '✗'} ${esc(t.name)}(${esc(t.label)}) — ${esc(t.note || '')}`).join('\n')}</div></details>`;
    if (m.thinking) h += `<details class="think"${streaming && !m.content ? ' open' : ''}><summary>Proses berpikir</summary><div>${esc(m.thinking)}</div></details>`;
    if (m.status) h += `<div class="muted">⏳ ${esc(m.status)}</div>`;
    h += `<div class="bubble md${streaming ? ' cursor' : ''}">${renderMD(m.content)}</div>`;
    if (m.docs?.length) h += '<div class="sources">' + [...new Map(m.docs.map(d => [d.f, d])).values()].map(d => `<span class="chip" title="${esc(d.t)}">📄 ${esc(d.f)}</span>`).join('') + '</div>';
    if (m.sources?.length) h += '<div class="sources">' + m.sources.filter(s => /^https?:\/\//.test(s.url)).map((s, i) => `<a class="chip" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer" title="${esc(s.title)}">[${i + 1}] ${esc(new URL(s.url).hostname.replace(/^www\./, ''))}</a>`).join('') + '</div>';
    if (m.error) h += `<div class="err">⚠ ${esc(m.error)}</div>`;
    if (!streaming) h += `<div class="acts"><button data-act="copymsg">Salin</button>${last ? '<button data-act="regen">↻ Ulangi</button>' : ''}<span class="muted" style="padding:2px 8px">${esc(m.model || '')}</span></div>`;
  }
  el.innerHTML = h; return el;
}
const greeting = () => { const h = new Date().getHours(); return (h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam') + ', apa yang ingin Anda kerjakan?'; };
const SUGGEST = ['Jelaskan konsep ini dengan sederhana: …', 'Buatkan halaman web satu file: kalkulator zakat', 'Bantu saya merapikan dan memperbaiki tulisan berikut: …', 'Tulis fungsi Python untuk membaca CSV dan merangkum datanya'];
function render() {
  renderSidebar(); renderSkillChips(); if (typeof syncTemp === 'function') syncTemp();
  const box = $('#messages');
  if (!current || !current.messages.length) {
    box.innerHTML = `<div id="empty"><h1>✦ ${current?.temp ? 'Obrolan sementara' : greeting()}</h1><div>${current?.temp ? 'Tidak disimpan di riwayat dan hilang saat Anda berpindah atau memuat ulang.' : 'Berjalan 100% di komputer Anda. Data tidak keluar ke internet.'}</div><div class="sug">${SUGGEST.map(s => `<button type="button">${esc(s)}</button>`).join('')}</div></div>`;
    box.querySelectorAll('.sug button').forEach(b => b.onclick = () => { $('#input').value = b.textContent; $('#input').focus(); });
    return;
  }
  box.replaceChildren(...current.messages.map(msgEl)); box.scrollTop = box.scrollHeight;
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
  if (act === 'copy') { await navigator.clipboard.writeText(b.closest('.codebox').querySelector('pre').textContent); b.textContent = 'Tersalin ✓'; setTimeout(() => b.textContent = 'Salin', 1200); }
  else if (act === 'run') runJS(b.closest('.codebox'));
  else if (act === 'preview') openArtifact(b.closest('.codebox').querySelector('pre').textContent);
  else if (act === 'copymsg') { await navigator.clipboard.writeText(current.messages[i].content); b.textContent = 'Tersalin ✓'; setTimeout(() => b.textContent = 'Salin', 1200); }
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
  current = { temp, id: uid(), title: 'Obrolan baru', projectId, created: Date.now(), updated: Date.now(), messages: [], draft: true };
  $('#sidebar').classList.remove('open'); render(); $('#input').focus();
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
    STYLES[settings.style], skillsText(), folderText(), settings.profile && 'Profil & preferensi pengguna:\n' + settings.profile,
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
  if (!settings.model) return showBanner('Belum ada model. Buka Pengaturan → Unduh model (mis. qwen3:8b).');
  if (!current) newChat();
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
  busy = true; $('#send').hidden = true; $('#stop').hidden = false; showBanner('');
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
    const work = buildMessages(extra, rag), useTools = folderOn;
    if (useTools) { a.loop = []; a.steps = []; }
    for (let turn = 0; turn < 10; turn++) {
      const r = await fetch('/api/chat', {
        method: 'POST', signal: abortCtl.signal,
        body: JSON.stringify({ model: settings.model, messages: work, stream: true, ...(useTools ? { tools: TOOLS } : {}), ...(thinkOn ? { think: true } : {}), options: { temperature: settings.temp, num_ctx: settings.ctx } }),
      });
      if (!r.ok) { let t = await r.text(); try { t = JSON.parse(t).error || t; } catch {} if (/think/i.test(t)) t += ' — model ini tidak mendukung mode berpikir; matikan tombol 🧠 atau pakai qwen3/deepseek-r1.'; throw new Error(/tool/i.test(t) ? t + ' — pilih model yang mendukung tool (mis. qwen3, llama3.1+, mistral-nemo) untuk akses folder.' : t); }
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
        const { step, text } = await runTool(call); a.steps.push(step); delete a.status;
        const tm = { role: 'tool', tool_name: call.function?.name, content: text.slice(0, 12000) }; work.push(tm); a.loop.push(tm);
        if (current === chat) renderLast();
      }
      if (turn === 9) { a.error = 'Batas 10 langkah tercapai. Tulis “lanjutkan” untuk meneruskan.'; a.final = iterText; }
    }
  } catch (e) { if (e.name !== 'AbortError') a.error = e.message; }
  busy = false; abortCtl = null; $('#send').hidden = false; $('#stop').hidden = true;
  if (!a.content && !a.thinking && !a.error && !a.steps?.length) chat.messages.pop();
  if (a.content && chat.messages.length === 2 && !chat.titled && !chat.temp) autoTitle(chat);
  await persist(); if (current === chat) { cancelAnimationFrame(raf); raf = 0; render(); }
}
async function autoTitle(chat) {
  chat.titled = true;
  try {
    const q = chat.messages[0].content.slice(0, 400), ans = chat.messages[1].content.slice(0, 400);
    const r = await fetch('/api/chat', { method: 'POST', signal: AbortSignal.timeout(30000), body: JSON.stringify({ model: settings.model, stream: false, think: false, options: { temperature: 0.2, num_predict: 24 },
      messages: [{ role: 'user', content: `Buat judul percakapan 3-6 kata (tanpa tanda kutip, tanpa titik) untuk:\nPengguna: ${q}\nAI: ${ans}\nHanya tulis judulnya.` }] }) });
    const t = ((await r.json()).message?.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/["“”*#\n.]/g, ' ').trim().slice(0, 60);
    if (t) { chat.title = t; await persist(); renderSidebar(); }
  } catch {}
}
$('#stop').onclick = () => abortCtl?.abort();

/* ---------- Lampiran ---------- */
const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|html?|css|js|mjs|ts|py|java|c|cpp|h|go|rs|sql|xml|yaml|yml|ini|log|sh|php|rb)$/i;
const readAs = (f, how) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r[how](f); });
let pdfjs;
async function pdfToText(f) {
  pdfjs ??= await import('/vendor/pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument({ data: await f.arrayBuffer() }).promise; let out = '';
  for (let n = 1; n <= doc.numPages && out.length < 300000; n++) {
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
        showBanner(`Membaca ${f.name}…`); const text = await pdfToText(f); showBanner('');
        if (text.replace(/\s/g, '').length < 20) showBanner(`“${f.name}” tidak berisi teks (mungkin hasil scan/gambar). OCR belum didukung.`);
        else { target.files.push({ name: f.name, text }); if (target === pending && text.length > 24000) showBanner(`“${f.name}” besar (${Math.round(text.length / 1000)} rb karakter) dan bisa terpotong oleh konteks model. Untuk dokumen besar, masukkan ke Proyek agar dicari per bagian.`); }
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
  pending.images.forEach((x, i) => { const s = document.createElement('span'); s.className = 'chip'; s.innerHTML = `🖼 ${esc(x.name)} <b>✕</b>`; s.querySelector('b').onclick = () => { pending.images.splice(i, 1); renderAttachments(); }; box.append(s); });
  pending.files.forEach((x, i) => { const s = document.createElement('span'); s.className = 'chip'; s.innerHTML = `📄 ${esc(x.name)} <b>✕</b>`; s.querySelector('b').onclick = () => { pending.files.splice(i, 1); renderAttachments(); }; box.append(s); });
}
$('#attach').onclick = () => $('#file').click();
$('#file').onchange = async e => { await addFiles(e.target.files, pending); e.target.value = ''; renderAttachments(); };
$('#input').addEventListener('paste', async e => { const fs = [...e.clipboardData.files]; if (fs.length) { e.preventDefault(); await addFiles(fs, pending); renderAttachments(); } });
document.addEventListener('dragover', e => e.preventDefault());
document.addEventListener('drop', async e => { e.preventDefault(); await addFiles(e.dataTransfer.files, pending); renderAttachments(); });

/* ---------- Composer ---------- */
const webBtn = $('#web');
const syncWeb = () => { webBtn.style.background = webOn ? 'var(--accent)' : ''; webBtn.style.color = webOn ? '#fff' : ''; webBtn.title = webOn ? 'Pencarian web AKTIF (query dikirim ke DuckDuckGo)' : 'Aktifkan pencarian web'; };
webBtn.onclick = () => { webOn = !webOn; localStorage.setItem('ai-lokal-web', webOn ? '1' : '0'); syncWeb(); };
syncWeb();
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
    rec.onend = () => { rec = null; $('#mic').textContent = '🎤'; }; rec.start(); $('#mic').textContent = '⏺';
  };
}

/* ---------- Model, banner, header ---------- */
function showBanner(t) { const b = $('#banner'); b.textContent = t; b.hidden = !t; }
async function loadModels() {
  const sel = $('#modelSel');
  try {
    const r = await fetch('/api/tags'); const j = await r.json(); if (!r.ok || j.error) throw new Error(j.error || r.status);
    const names = (j.models || []).map(m => m.name).sort();
    sel.innerHTML = names.length ? names.map(n => `<option>${esc(n)}</option>`).join('') : '<option value="">(belum ada model)</option>';
    if (!names.includes(settings.model)) settings.model = names[0] || '';
    sel.value = settings.model; saveSettings();
    showBanner(names.length ? '' : 'Ollama terhubung, tetapi belum ada model. Buka Pengaturan → Unduh model, mis. “qwen3:8b”.');
  } catch (e) { sel.innerHTML = '<option value="">(Ollama tidak terhubung)</option>'; showBanner('Tidak bisa terhubung ke Ollama. Install dari ollama.com lalu jalankan “ollama serve”. ' + e.message); }
}
$('#styleSel').value = settings.style;
$('#styleSel').onchange = e => { settings.style = e.target.value; saveSettings(); };
$('#modelSel').onchange = e => { settings.model = e.target.value; saveSettings(); };
$('#projSel').onchange = e => { if (current) { current.projectId = e.target.value; if (!current.draft) persist(); } };
$('#newChat').onclick = () => newChat();
$('#tempChat').onclick = () => { if (busy) return; if (current?.temp) newChat(); else newChat('', true); syncTemp(); };
const syncTemp = () => { const b = $('#tempChat'); b.style.background = current?.temp ? 'var(--accent)' : ''; b.style.color = current?.temp ? '#fff' : ''; b.title = current?.temp ? 'Keluar dari obrolan sementara' : 'Obrolan sementara (tidak disimpan)'; };
let thinkOn = localStorage.getItem('ai-lokal-think') === '1';
const syncThink = () => { const b = $('#thinkBtn'); b.style.background = thinkOn ? 'var(--accent)' : ''; b.style.color = thinkOn ? '#fff' : ''; b.title = thinkOn ? 'Mode berpikir AKTIF (butuh model reasoning mis. qwen3, deepseek-r1)' : 'Aktifkan mode berpikir'; };
$('#thinkBtn').onclick = () => { thinkOn = !thinkOn; localStorage.setItem('ai-lokal-think', thinkOn ? '1' : '0'); syncThink(); };
syncThink();
document.addEventListener('keydown', e => {
  const mod = e.metaKey || e.ctrlKey; if (!mod) return;
  if (e.key.toLowerCase() === 'k') { e.preventDefault(); $('#sidebar').classList.add('open'); $('#search').focus(); }
  else if (e.shiftKey && e.key.toLowerCase() === 'o') { e.preventDefault(); newChat(); }
});
$('#toggleSide').onclick = () => $('#sidebar').classList.toggle('open');
$('#search').oninput = renderSidebar;
$('#exportChat').onclick = () => {
  if (!current?.messages.length) return;
  const md = `# ${current.title}\n\n` + current.messages.map(m => `**${m.role === 'user' ? 'Anda' : 'AI'}:**\n\n${m.content}`).join('\n\n---\n\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown' })); a.download = current.title.replace(/[^\w\- ]+/g, '').trim() + '.md'; a.click();
};

/* ---------- Pengaturan ---------- */
const dlg = $('#settings');
$('#openSettings').onclick = () => {
  $('#setProfile').value = settings.profile; $('#setTemp').value = settings.temp; $('#tempVal').textContent = settings.temp;
  $('#setCtx').value = settings.ctx; $('#setEmb').value = settings.emb; $('#setTheme').value = settings.theme; dlg.showModal();
};
$('#setTemp').oninput = e => $('#tempVal').textContent = e.target.value;
dlg.addEventListener('close', () => {
  settings.profile = $('#setProfile').value; settings.temp = +$('#setTemp').value; settings.ctx = +$('#setCtx').value; settings.emb = $('#setEmb').value.trim() || defaults.emb; settings.theme = $('#setTheme').value;
  saveSettings(); applyTheme();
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
    st.textContent = `✓ ${name} siap dipakai`; settings.model = name; await loadModels();
  } catch (e) { st.textContent = 'Gagal: ' + e.message; }
  $('#pullBtn').disabled = false;
};

/* ---------- Akses folder ---------- */
let rootPath = localStorage.getItem('ai-lokal-root') || '', folderOn = localStorage.getItem('ai-lokal-folder') === '1' && !!rootPath;
const FS_H = { 'content-type': 'application/json', 'x-ai-lokal': '1' };
async function fsCall(url, body) {
  const r = await fetch(url, body ? { method: 'POST', headers: FS_H, body: JSON.stringify(body) } : { headers: FS_H });
  const j = await r.json().catch(() => ({})); if (!r.ok || j.error) throw new Error(j.error || 'HTTP ' + r.status); return j;
}
const folderName = () => rootPath.split(/[\\/]/).filter(Boolean).pop() || rootPath;
function syncFolder() {
  const b = $('#folderBtn'); b.style.background = folderOn ? 'var(--accent)' : ''; b.style.color = folderOn ? '#fff' : '';
  b.textContent = folderOn ? `📁 ${folderName()}` : '📁 Folder'; b.title = folderOn ? `Akses folder AKTIF: ${rootPath}` : 'Beri model akses ke satu folder';
  $('#rootInfo').textContent = rootPath ? 'Folder kerja: ' + rootPath : 'Belum ada folder kerja.';
}
async function setFolder(p) {
  const j = await fsCall('/fs/root', { path: p }); rootPath = j.path; localStorage.setItem('ai-lokal-root', rootPath);
  folderOn = true; localStorage.setItem('ai-lokal-folder', '1'); syncFolder();
}
$('#folderBtn').onclick = () => {
  if (!rootPath) return openBrowse();
  folderOn = !folderOn; localStorage.setItem('ai-lokal-folder', folderOn ? '1' : '0'); syncFolder();
};
$('#pickFolder').onclick = () => openBrowse();
$('#setRootBtn').onclick = async () => { const v = $('#rootInput').value.trim(); if (!v) return; try { await setFolder(v); $('#rootInput').value = ''; $('#rootErr').textContent = ''; } catch (e) { $('#rootErr').textContent = e.message; } };
const bd = $('#browseDlg'); let browsePath = '';
async function openBrowse(p = '') {
  try {
    const j = await fsCall('/fs/browse?path=' + encodeURIComponent(p)); browsePath = j.path;
    $('#bPath').textContent = j.path; $('#bErr').textContent = '';
    const row = (label, target) => { const d = document.createElement('div'); d.className = 'item'; d.innerHTML = `<span>${label.startsWith('..') ? '↩' : '📁'}</span><span class="t">${esc(label)}</span>`; d.onclick = () => openBrowse(target); return d; };
    $('#bList').replaceChildren(...(j.parent ? [row('.. (naik)', j.parent)] : []), ...j.dirs.map(n => row(n, j.path + (j.path.endsWith('/') || j.path.endsWith('\\') ? '' : (j.path.includes('\\') ? '\\' : '/')) + n)));
    if (!bd.open) bd.showModal();
  } catch (e) { showBanner('Akses folder tidak tersedia: ' + e.message); }
}
$('#bChoose').onclick = async () => { try { await setFolder(browsePath); bd.close(); } catch (e) { $('#bErr').textContent = e.message; } };
const TOOLS = [
  { type: 'function', function: { name: 'list_files', description: 'Daftar isi sebuah folder di folder kerja pengguna.', parameters: { type: 'object', properties: { path: { type: 'string', description: 'Path relatif dari folder kerja; "." untuk folder kerja itu sendiri' } } } } },
  { type: 'function', function: { name: 'read_file', description: 'Baca isi berkas teks di folder kerja (maks 20.000 karakter per panggilan; gunakan start untuk melanjutkan).', parameters: { type: 'object', properties: { path: { type: 'string' }, start: { type: 'number', description: 'Offset karakter awal' } }, required: ['path'] } } },
  { type: 'function', function: { name: 'search_files', description: 'Cari teks (tanpa membedakan huruf besar/kecil) di semua berkas teks dan nama berkas di folder kerja.', parameters: { type: 'object', properties: { query: { type: 'string' }, path: { type: 'string', description: 'Subfolder untuk dibatasi, opsional' } }, required: ['query'] } } },
  { type: 'function', function: { name: 'write_file', description: 'Buat atau timpa berkas teks di folder kerja. Pengguna akan diminta menyetujui. Berikan isi LENGKAP berkas.', parameters: { type: 'object', properties: { path: { type: 'string' }, content: { type: 'string' } }, required: ['path', 'content'] } } },
];
const folderText = () => folderOn ? `Kamu punya akses ke folder kerja pengguna "${folderName()}" lewat tool list_files, read_file, search_files, dan write_file (path relatif). Jangan menebak isi berkas: telusuri dan baca dulu sebelum menjawab, dan sebutkan nama berkas yang kamu pakai. write_file hanya bila pengguna memintanya; pengguna akan menyetujui tiap penulisan. Berkas tersembunyi (diawali titik) tidak bisa diakses.` : '';
const cd = $('#confirmDlg');
function askWrite(args) {
  return new Promise(async res => {
    let exists = 'false'; try { exists = (await fsCall('/fs/tool', { name: '_exists', args: { path: args.path } })).result; } catch {}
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
  if (!folderOn) text = 'Akses folder tidak aktif.';
  else if (name === 'write_file' && !(await askWrite(args))) text = 'Pengguna menolak penulisan berkas ini.';
  else { try { text = (await fsCall('/fs/tool', { name, args })).result; step.ok = true; } catch (e) { text = 'Galat: ' + e.message; } }
  step.note = step.ok ? `${text.length} karakter` : text.slice(0, 120);
  return { step, text };
}

/* ---------- Skill ---------- */
const slug = n => n.toLowerCase().trim().replace(/[^a-z0-9\u00C0-\u024F]+/g, '-').replace(/^-|-$/g, '');
const sd = $('#skillDlg'); let editingSkill = null;
function renderSkills() {
  $('#skillList').replaceChildren(...skills.map(k => {
    const d = document.createElement('div'); d.className = 'item'; d.title = k.description || '';
    d.innerHTML = `<span>⚡</span><span class="t">${esc(k.name)}</span>${k.always ? '<span class="muted" title="Selalu aktif">●</span>' : ''}`;
    d.onclick = () => editSkill(k); return d;
  }));
}
function renderSkillChips() {
  const box = $('#activeSkills'); box.replaceChildren();
  (current?.skills || []).map(id => skills.find(k => k.id === id)).filter(Boolean).forEach(k => {
    const s = document.createElement('span'); s.className = 'chip'; s.innerHTML = `⚡ ${esc(k.name)} <b title="Nonaktifkan di obrolan ini">✕</b>`;
    s.querySelector('b').onclick = () => { current.skills = current.skills.filter(x => x !== k.id); renderSkillChips(); persistIfReal(); }; box.append(s);
  });
}
function editSkill(k, prefill = {}) {
  editingSkill = k || { id: uid(), name: '', description: '', instructions: '', always: false, ...prefill };
  $('#kName').value = editingSkill.name; $('#kDesc').value = editingSkill.description; $('#kInstr').value = editingSkill.instructions;
  $('#kAlways').checked = !!editingSkill.always; $('#kDelete').hidden = !k; sd.showModal();
}
$('#newSkill').onclick = () => editSkill(null);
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
  $('#pFileList').replaceChildren(...draftFiles.map((f, i) => { const s = document.createElement('span'); s.className = 'chip'; s.innerHTML = `📄 ${esc(f.name)} <b>✕</b>`; s.querySelector('b').onclick = () => { draftFiles.splice(i, 1); drawPFiles(); }; return s; }));
}
$('#newProject').onclick = () => editProject(null);
$('#pFiles').onchange = async e => { const t = { files: draftFiles }; await addFiles([...e.target.files].filter(f => !f.type.startsWith('image/')), t); e.target.value = ''; drawPFiles(); };
$('#pSave').onclick = async () => {
  const name = $('#pName').value.trim(); if (!name) return $('#pName').focus();
  Object.assign(editing, { name, instructions: $('#pInstr').value.trim(), files: draftFiles });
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
  await DB.put('projects', editing); if (!projects.includes(editing)) projects.push(editing); pd.close(); renderSidebar();
};
$('#pDelete').onclick = async () => {
  if (!confirm(`Hapus proyek “${editing.name}”? Obrolan di dalamnya tidak dihapus.`)) return;
  await DB.del('projects', editing.id); projects = projects.filter(p => p !== editing);
  chats.forEach(c => { if (c.projectId === editing.id) { c.projectId = ''; DB.put('chats', c); } }); pd.close(); renderSidebar();
};

/* ---------- Mulai ---------- */
(async () => {
  applyTheme();
  [chats, projects, skills] = await Promise.all([DB.all('chats'), DB.all('projects'), DB.all('skills')]); renderSkills();
  if (rootPath) { try { await fsCall('/fs/root', { path: rootPath }); } catch { rootPath = ''; folderOn = false; localStorage.removeItem('ai-lokal-root'); } }
  syncFolder(); newChat(); await loadModels();
})();
