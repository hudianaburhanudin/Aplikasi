'use strict';
/* ===== Open Mind: navigasi, halaman, menu popup, tugas terjadwal, pengaturan ===== */
let view = 'chat', viewProj = null; const hist = []; let hi = -1;
const mac = /Mac/i.test(navigator.platform);

const SVG = (p, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const I = {
  stack: SVG('<path d="M8 4h8M6 8h12M5 12h14v6a2 2 0 01-2 2H7a2 2 0 01-2-2v-6z"/>'),
  search: SVG('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'),
  pin: SVG('<path d="M9 4h6l-1 5 3 3H7l3-3-1-5zM12 12v8"/>'),
  clock: SVG('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  plus: SVG('<path d="M12 5v14M5 12h14"/>'),
  dots: SVG('<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>'),
  art: SVG('<rect x="4" y="6" width="12" height="14" rx="2"/><path d="M8 6V4h12v12h-4"/>'),
  sort: SVG('<path d="M8 5v14M8 5L5 8M8 5l3 3M16 19V5M16 19l-3-3M16 19l3-3"/>'),
  doc: SVG('<rect x="8" y="8" width="11" height="12" rx="2"/><path d="M5 16V6a2 2 0 012-2h8"/>'),
  note: SVG('<path d="M5 6h14M5 12h9M5 18h6"/>'),
  brain: SVG('<path d="M9 5a3 3 0 00-3 3 3 3 0 00-1 5 3 3 0 004 4 3 3 0 005 0 3 3 0 004-4 3 3 0 00-1-5 3 3 0 00-3-3 3 3 0 00-5 0zM12 5v14"/>'),
  bolt: SVG('<path d="M13 3L5 13h6l-1 8 8-10h-6l1-8z"/>'),
  cloud: SVG('<path d="M7 18a4 4 0 010-8 5 5 0 019.6-1A4.5 4.5 0 0117 18H7z"/>'),
  list: SVG('<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>'),
  folder: SVG('<path d="M3.5 7.5a2 2 0 012-2H10l2 2.5h6.5a2 2 0 012 2v7.5a2 2 0 01-2 2h-13a2 2 0 01-2-2v-10z"/>'),
};
const ago = ts => {
  const s = (Date.now() - ts) / 1000;
  return s < 60 ? 'baru saja' : s < 3600 ? Math.floor(s / 60) + ' menit yang lalu' : s < 86400 ? Math.floor(s / 3600) + ' jam yang lalu' : shortDate(ts);
};
const shortDate = ts => new Date(ts).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }).replace('.', '');
const projUpdated = p => Math.max(p.updated || 0, p.created || 0, ...chats.filter(c => c.projectId === p.id).map(c => c.updated));

/* ---------- Riwayat navigasi (tombol ‹ ›) ---------- */
function go(v, id = null, push = true) {
  view = v; viewProj = id; closePop(); if (narrow()) $('#sidebar').classList.remove('open');
  if (push) { hist.splice(hi + 1); hist.push({ v, id, chat: current?.id }); hi = hist.length - 1; }
  if (v === 'project') { if (!current || current.messages.length || current.projectId !== id || current.temp) current = mkChat(id); }
  if (v === 'chat' && current) ensureFolderFor(current);
  if (v === 'schedules') { settings.schedDot = false; saveSettings(); }
  render(); syncNav();
}
function restore(n) {
  if (n < 0 || n >= hist.length) return; hi = n; const h = hist[n];
  if (h.chat && h.v === 'chat') current = chats.find(c => c.id === h.chat) || current;
  go(h.v, h.id, false);
}
function syncNav() { $('#histBack').disabled = hi <= 0; $('#histFwd').disabled = hi >= hist.length - 1; }

/* ---------- Menu popup serbaguna ---------- */
let popEl = null, popAnchor = null, lastClosed = null;
function closePop() { popEl?.remove(); popEl = null; }
document.addEventListener('mousedown', e => { if (popEl && !popEl.contains(e.target)) { lastClosed = { a: popAnchor, t: Date.now() }; closePop(); } }, true);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closePop(); });
function popMenu(anchor, items, opt = {}) {
  if (lastClosed && lastClosed.a === anchor && Date.now() - lastClosed.t < 350) { lastClosed = null; return; }
  closePop(); popAnchor = anchor;
  const m = document.createElement('div'); m.className = 'pop'; popEl = m;
  if (opt.header) { const h = document.createElement('div'); h.className = 'pop-h'; h.textContent = opt.header; m.append(h); }
  const list = document.createElement('div');
  const draw = arr => list.replaceChildren(...arr.map(i => {
    if (i.sep) { const d = document.createElement('div'); d.className = 'msep'; return d; }
    const d = document.createElement('div'); d.className = 'mi' + (i.danger ? ' danger' : '');
    d.innerHTML = `<span class="ic">${i.i || ''}</span><span class="mt">${esc(i.t)}</span>` + (i.k ? `<span class="k">${esc(i.k)}</span>` : '') + (i.c ? '<span class="ck">✓</span>' : '');
    d.onclick = e => { e.stopPropagation(); closePop(); i.f?.(); }; return d;
  }));
  if (opt.search) {
    const s = document.createElement('input'); s.className = 'pop-s'; s.placeholder = opt.search; m.append(s);
    s.oninput = () => draw(items.filter(i => i.sep || i.always || !s.value || i.t.toLowerCase().includes(s.value.toLowerCase())));
    setTimeout(() => s.focus());
  }
  draw(items); m.append(list); document.body.append(m);
  const r = anchor.getBoundingClientRect(), mw = m.offsetWidth, mh = m.offsetHeight;
  m.style.left = Math.min(Math.max(8, opt.right ? r.right - mw : r.left), innerWidth - mw - 8) + 'px';
  let top = opt.up ? r.top - mh - 6 : r.bottom + 6; top = Math.min(Math.max(8, top), innerHeight - mh - 8); m.style.top = top + 'px';
}

/* ---------- Tampilan: atur visibilitas bagian utama ---------- */
const COMPOSER_PH = 'Apa yang bisa saya bantu hari ini?';
function placeComposer(inPage) {
  const c = $('#composer'), r = $('#modelRow');
  if (inPage) { const slot = $('#projSlot'); if (slot && !slot.contains(c)) slot.append(c, r); }
  else if ($('#main > #composer') === null) { $('#messages').after(c); c.after(r); }
}
function applyView() {
  const chatView = view === 'chat', pg = $('#page');
  document.querySelectorAll('.navitem').forEach(b => b.classList.toggle('active', b.dataset.v === view || (b.dataset.v === 'projects' && view === 'project') || (b.id === 'newChat' && chatView && (!current || !current.messages.length))));
  $('#dotSched').hidden = !settings.schedDot;
  ['#projSel', '#exportChat', '#tempChat', '#panelBtn'].forEach(sel => $(sel).hidden = !chatView); $('#panelBtn').innerHTML = I.list;
  $('#hSearch').hidden = view !== 'project'; $('#hPin').hidden = view !== 'project';
  const showComposer = chatView || view === 'project'; $('#composer').hidden = !showComposer; $('#modelRow').hidden = !showComposer;
  const crumb = $('#crumb'); crumb.replaceChildren();
  if (view === 'project') {
    const p = projects.find(x => x.id === viewProj); if (!p) { go('projects'); return false; }
    crumb.innerHTML = `<a id="crumbRoot">Proyek</a><span class="sl">/</span><button id="crumbName" class="ghost">${esc(p.name)} ▾</button>`;
    $('#crumbRoot').onclick = () => go('projects'); $('#crumbName').onclick = e => projMenu(e.currentTarget, p);
    $('#hPin').style.color = p.pinned ? 'var(--accent)' : ''; $('#hPin').onclick = () => togglePin(p);
    $('#hSearch').onclick = showSearch;
  }
  if (chatView && current?.messages.length) { crumb.innerHTML = `<button id="crumbChat" class="ghost">${esc(current.title)} ▾</button>`; $('#crumbChat').onclick = e => chatMenu(e.currentTarget); }
  if (chatView) { placeComposer(false); pg.hidden = true; $('#messages').hidden = false; $('#input').placeholder = COMPOSER_PH; return true; }
  $('#messages').hidden = true; $('#homeExtra').replaceChildren(); $('#main').classList.remove('home'); pg.hidden = false;
  renderPage(); return false;
}

/* ---------- Halaman ---------- */
let projTab = 'mine', projSort = 'recent', projQuery = '';
function renderPage() {
  const pg = $('#page');
  ({ projects: pageProjects, project: pageProject, artifacts: pageArtifacts, schedules: pageSchedules, skills: pageSkills }[view] || (() => {}))(pg);
  renderSidebar();
}
async function togglePin(p) { p.pinned = !p.pinned; await DB.put('projects', p); renderPage(); }
function projMenu(anchor, p) {
  popMenu(anchor, [
    { i: '✎', t: 'Ubah proyek', f: () => editProject(p) },
    { i: I.pin, t: p.pinned ? 'Lepas sematan' : 'Sematkan', f: () => togglePin(p) },
    { i: '▣', t: p.archived ? 'Pulihkan dari arsip' : 'Arsipkan', f: async () => { p.archived = !p.archived; if (p.archived) p.pinned = false; await DB.put('projects', p); if (view === 'project') go('projects'); else renderPage(); } },
    { sep: 1 },
    { i: '🗑', t: 'Hapus', danger: 1, f: () => { editing = p; $('#pDelete').click(); } },
  ]);
}

function pageProjects(pg) {
  let list = projects.filter(p => !!p.archived === (projTab === 'arch') && (!projQuery || p.name.toLowerCase().includes(projQuery.toLowerCase())));
  list.sort(projSort === 'name' ? (a, b) => a.name.localeCompare(b.name) : (a, b) => projUpdated(b) - projUpdated(a));
  pg.innerHTML = `<div class="pg"><h1 class="ptitle">Proyek</h1>
    <div class="tabs"><button data-t="mine" class="${projTab === 'mine' ? 'on' : ''}">Proyek Anda</button><button data-t="arch" class="${projTab === 'arch' ? 'on' : ''}">Diarsipkan</button><span class="spacer"></span>
      <button class="ghost icon" id="pqBtn" title="Cari">${I.search}</button><button class="ghost icon" id="psBtn" title="Urutkan: ${projSort === 'name' ? 'nama' : 'terbaru'}">${I.sort}</button><button class="dark" id="pNew">Proyek baru</button></div>
    <div id="pqWrap" ${projQuery ? '' : 'hidden'}><input id="pq" placeholder="Cari proyek…" value="${esc(projQuery)}"></div>
    <div class="pgrid">${list.map(p => `<div class="pcard" data-id="${p.id}"><div class="pic">${I.stack}</div><div class="pt"><b>${esc(p.name)}</b><span>${ago(projUpdated(p))}</span></div>
      <button class="ghost icon dots" title="Opsi">${I.dots}</button><button class="pinbtn ${p.pinned ? 'on' : ''}" title="${p.pinned ? 'Lepas sematan' : 'Sematkan'}">${I.pin}</button></div>`).join('')}</div>
    ${list.length ? '' : `<div class="muted" style="padding:40px 0;text-align:center">${projTab === 'arch' ? 'Tidak ada proyek yang diarsipkan.' : 'Belum ada proyek. Klik “Proyek baru”.'}</div>`}</div>`;
  pg.querySelectorAll('.tabs [data-t]').forEach(b => b.onclick = () => { projTab = b.dataset.t; renderPage(); });
  $('#pNew').onclick = () => editProject(null);
  $('#pqBtn').onclick = () => { $('#pqWrap').hidden = !$('#pqWrap').hidden; $('#pq').focus(); };
  $('#pq').oninput = e => { projQuery = e.target.value; const pos = e.target.selectionStart; renderPage(); const q = $('#pq'); q.focus(); q.setSelectionRange(pos, pos); };
  $('#psBtn').onclick = () => { projSort = projSort === 'name' ? 'recent' : 'name'; renderPage(); };
  pg.querySelectorAll('.pcard').forEach(card => {
    const p = projects.find(x => x.id === card.dataset.id);
    card.onclick = e => { if (e.target.closest('.pinbtn')) togglePin(p); else if (e.target.closest('.dots')) projMenu(e.target.closest('.dots'), p); else go('project', p.id); };
  });
}

function pageProject(pg) {
  const p = projects.find(x => x.id === viewProj); if (!p) return;
  const pc = chats.filter(c => c.projectId === p.id).sort((a, b) => b.updated - a.updated);
  const sched = schedules.filter(t => t.projectId === p.id).length;
  pg.innerHTML = `<div class="pg pcols"><div class="pleft"><h1 class="ptitle">${esc(p.name)}</h1><div id="projSlot"></div>
      ${pc.length ? '<div class="home-head" style="margin-top:26px"><span>Terbaru</span></div>' : ''}<div class="crows">${pc.map(c => `<div class="crow" data-id="${c.id}"><span class="t">${esc(c.title)}</span>${c.unread ? '<span class="dot"></span>' : ''}<span class="muted">${shortDate(c.updated)}</span></div>`).join('')}</div>
      ${pc.length ? '' : '<div class="muted" style="margin-top:22px">Belum ada obrolan di proyek ini. Tulis pesan pertama di atas.</div>'}</div>
    <div class="pright"><div class="prow"><span class="pri">${I.note}</span><b>Instruksi</b><span class="spacer"></span><a data-a="instr">${p.instructions ? 'Ubah' : 'Tambahkan'}</a></div>
      <div class="prow"><span class="pri">${I.doc}</span><b>Konteks</b><span class="muted" style="margin-left:8px">${p.files.length ? p.files.length + ' file' : ''}${p.index ? ' · terindeks' : ''}</span><span class="spacer"></span><a data-a="ctx">Tambahkan</a></div>
      <div class="prow"><span class="pri">${I.brain}</span><b>Memori</b><span class="spacer"></span><a data-a="mem">Lihat</a></div>
      <div class="prow"><span class="pri">${I.clock}</span><b>Terjadwal</b><span class="muted" style="margin-left:8px">${sched ? sched + ' tugas' : ''}</span><span class="spacer"></span><a data-a="sched">Tambahkan</a></div>
      <div class="muted" style="margin-top:18px;font-size:13px">Pribadi</div></div></div>`;
  placeComposer(true); $('#input').placeholder = `Sesi baru di ${p.name}`;
  pg.querySelectorAll('.crow').forEach(r => r.onclick = () => openChat(chats.find(c => c.id === r.dataset.id)));
  pg.querySelectorAll('.pright a').forEach(a => a.onclick = () => ({
    instr: () => editProject(p), ctx: () => editProject(p), mem: () => openSettings('persona'), sched: () => editSchedule(null, { projectId: p.id }),
  }[a.dataset.a]()));
  renderFeat(); updateFolderBtn();
}

function pageArtifacts(pg) {
  const arts = collectArtifacts();
  pg.innerHTML = `<div class="pg"><h1 class="ptitle">Artefak</h1><div class="muted" style="margin-bottom:14px">Halaman HTML/SVG yang dibuat AI di obrolan Anda. Klik untuk membuka pratinjau.</div>
    <div class="agrid">${arts.map((a, i) => `<div class="acard" data-i="${i}"><div class="thumb"><iframe sandbox="allow-scripts" tabindex="-1" loading="lazy"></iframe></div><div class="meta"><b>${esc(a.title)}</b><span>${shortDate(a.t)}</span></div></div>`).join('')}</div>
    ${arts.length ? '' : '<div class="muted" style="padding:40px 0;text-align:center">Belum ada artefak. Minta AI: “buatkan halaman web satu file …”.</div>'}</div>`;
  pg.querySelectorAll('.acard').forEach(el => {
    const a = arts[+el.dataset.i], f = el.querySelector('iframe'); f.srcdoc = /<html|<!doctype/i.test(a.code) ? a.code : `<body style="margin:0">${a.code}</body>`;
    el.onclick = () => openArtifact(a.code);
  });
}

function pageSkills(pg) {
  pg.innerHTML = `<div class="pg"><h1 class="ptitle">Skill</h1><div class="tabs" style="border:0"><span class="muted">Instruksi yang bisa dipakai ulang. Panggil dengan <b>/nama</b> di kotak pesan.</span><span class="spacer"></span><button class="ghost" id="kImp">Impor</button><button class="dark" id="kNew">Skill baru</button></div>
    <div class="pgrid">${skills.map(k => `<div class="pcard" data-id="${k.id}"><div class="pic">${I.bolt}</div><div class="pt"><b>/${esc(slug(k.name))}${k.always ? ' ●' : ''}</b><span>${esc(k.description || k.instructions.slice(0, 60))}</span></div><button class="ghost use">Gunakan</button></div>`).join('')}</div>
    ${skills.length ? '' : '<div class="muted" style="padding:40px 0;text-align:center">Belum ada skill.</div>'}</div>`;
  $('#kNew').onclick = () => editSkill(null); $('#kImp').onclick = () => { editSkill(null); setTimeout(() => $('#kImport').click(), 50); };
  pg.querySelectorAll('.pcard').forEach(c => { const k = skills.find(x => x.id === c.dataset.id);
    c.onclick = e => { if (e.target.closest('.use')) { current = mkChat(''); current.skills = [k.id]; go('chat'); $('#input').focus(); } else editSkill(k); }; });
}

/* ---------- Folder: menu di bawah kotak pesan ---------- */
const recentFolders = () => JSON.parse(localStorage.getItem('om-folders') || '[]');
function addRecentFolder(p) { const l = [p, ...recentFolders().filter(x => x !== p)].slice(0, 12); localStorage.setItem('om-folders', JSON.stringify(l)); }
function updateFolderBtn() { const b = $('#folderDrop'); if (!b) return; const on = folderOn && rootPath; b.textContent = (on ? folderName() : 'Tambahkan folder') + ' ▾'; b.classList.toggle('on', !!on); b.title = on ? rootPath : 'Beri model akses ke satu folder'; }
async function chooseFolder(path) {
  try { await setFolder(path); if (current) current.folder = rootPath; const p = projects.find(x => x.id === current?.projectId); if (p) { p.folder = rootPath; await DB.put('projects', p); } persistIfReal(); }
  catch (e) { showBanner('Folder ditolak: ' + e.message); }
}
$('#folderDrop').onclick = e => {
  const items = [...recentFolders().map(f => ({ i: I.folder, t: f.split(/[\\/]/).filter(Boolean).slice(-2).join('/'), c: folderOn && f === rootPath, f: () => chooseFolder(f) })), { sep: 1 }];
  if (folderOn) items.push({ i: '⏻', t: 'Matikan akses folder', always: 1, f: () => { $('#folderBtn').click(); } });
  items.push({ i: I.plus, t: 'Tambahkan folder', always: 1, f: () => openBrowse() });
  popMenu(e.currentTarget, items, { search: 'Cari folder' });
};

/* ---------- Menu profil & pintasan ---------- */
$('#openSettings').onclick = e => popMenu(e.currentTarget, [
  { i: '⚙', t: 'Pengaturan', k: mac ? '⌘,' : 'Ctrl+,', f: () => openSettings('akun') },
  { i: '◔', t: 'Penggunaan', f: () => openSettings('data') },
  { i: '?', t: 'Bantuan', f: () => window.open('https://github.com/hudianaburhanudin/aplikasi/tree/claude/dazzling-ramanujan-40cjxr/ai-lokal#readme', '_blank', 'noopener') },
  { sep: 1 },
  { i: '⇩', t: 'Ekspor semua data', f: exportAll },
  { i: '⇧', t: 'Impor data', f: () => $('#importAll').click() },
  { i: '◐', t: 'Ganti tema', f: () => $('#themeBtn').click() },
  { sep: 1 },
  { i: 'ℹ', t: 'Tentang Open Mind', f: () => alert('Open Mind — asisten AI lokal di atas Ollama.\nData tersimpan hanya di browser komputer ini.') },
], { up: true, header: settings.email || 'Akun lokal — data hanya di komputer ini' });
document.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key === ',') { e.preventDefault(); openSettings('akun'); } });
$('#navProjects').onclick = () => go('projects'); $('#navArtifacts').onclick = () => go('artifacts');
$('#navSched').onclick = () => go('schedules'); $('#navSkills').onclick = () => go('skills');
$('#histBack').onclick = () => restore(hi - 1); $('#histFwd').onclick = () => restore(hi + 1);
$('#sideSearch').onclick = showSearch;

/* ---------- Pengaturan: panel & data ---------- */
function showPane(p) {
  document.querySelectorAll('.setnav [data-sp]').forEach(b => b.classList.toggle('on', b.dataset.sp === p));
  document.querySelectorAll('.setpanes [data-p]').forEach(s => s.hidden = s.dataset.p !== p);
}
document.querySelectorAll('.setnav [data-sp]').forEach(b => b.onclick = () => showPane(b.dataset.sp));
$('#setFind').oninput = e => { const q = e.target.value.toLowerCase(); document.querySelectorAll('.setnav [data-sp]').forEach(b => b.hidden = !!q && !b.textContent.toLowerCase().includes(q)); };
$('#setClose').onclick = () => $('#settings').close();
$('#goSkills').onclick = () => { $('#settings').close(); go('skills'); };
function renderUsage() {
  const msgs = chats.reduce((n, c) => n + c.messages.length, 0), chars = chats.reduce((n, c) => n + c.messages.reduce((m, x) => m + (x.content || '').length, 0), 0);
  const byModel = {}; chats.forEach(c => c.messages.forEach(m => { if (m.role === 'assistant' && m.model) byModel[m.model] = (byModel[m.model] || 0) + 1; }));
  const top = Object.entries(byModel).sort((a, b) => b[1] - a[1])[0];
  $('#usageBox').innerHTML = `<div class="stat"><b>${chats.length}</b><span>obrolan</span></div><div class="stat"><b>${msgs}</b><span>pesan</span></div><div class="stat"><b>~${Math.round(chars / 4 / 1000)}rb</b><span>token (perkiraan)</span></div><div class="stat"><b>${projects.length}</b><span>proyek</span></div><div class="stat"><b>${top ? esc(top[0]) : '—'}</b><span>model terbanyak</span></div><div class="stat" id="stoStat"><b>…</b><span>penyimpanan</span></div>`;
  navigator.storage?.estimate?.().then(e => { const el = $('#stoStat b'); if (el) el.textContent = (e.usage / 1048576).toFixed(1) + ' MB'; });
}
async function exportAll() {
  const data = { app: 'open-mind', version: 1, exported: new Date().toISOString(), settings, chats, projects, skills, schedules };
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' })); a.download = 'open-mind-' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
}
async function importAll(file) {
  try {
    const d = JSON.parse(await readAs(file, 'readAsText')); if (d.app !== 'open-mind') throw new Error('Bukan berkas ekspor Open Mind');
    const merge = async (store, arr, list) => { for (const x of arr || []) { await DB.put(store, x); const i = list.findIndex(y => y.id === x.id); i >= 0 ? list[i] = x : list.push(x); } };
    await merge('chats', d.chats, chats); await merge('projects', d.projects, projects); await merge('skills', d.skills, skills); await merge('schedules', d.schedules, schedules);
    render(); alert(`Diimpor: ${d.chats?.length || 0} obrolan, ${d.projects?.length || 0} proyek, ${d.skills?.length || 0} skill.`);
  } catch (e) { alert('Impor gagal: ' + e.message); }
}
$('#dataExport').onclick = exportAll; $('#dataImport').onclick = () => $('#importAll').click();
$('#importAll').onchange = e => { if (e.target.files[0]) importAll(e.target.files[0]); e.target.value = ''; };
$('#dataWipe').onclick = async () => {
  if (!confirm('Hapus SEMUA obrolan, proyek, skill, dan tugas terjadwal dari browser ini? Tidak bisa dibatalkan (ekspor dulu bila perlu).')) return;
  for (const s of ['chats', 'projects', 'skills', 'schedules']) await DB.clear(s); chats = []; projects = []; skills = []; schedules = [];
  $('#settings').close(); current = mkChat(); go('chat');
};

/* ---------- Terjadwal ---------- */
const DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const schedText = t => t.freq === 'daily' ? `Setiap hari, ${t.time}` : t.freq === 'weekly' ? `Setiap ${t.days.map(d => DAYS[d]).join(', ')}, ${t.time}` : `Sekali: ${t.date}, ${t.time}`;
function lastDue(t, now = new Date()) {
  const [h, m] = t.time.split(':').map(Number);
  if (t.freq === 'once') { if (!t.date) return 0; const [Y, M, D] = t.date.split('-').map(Number); const d = new Date(Y, M - 1, D, h, m); return d <= now ? d.getTime() : 0; }
  for (let i = 0; i < 8; i++) { const d = new Date(now); d.setDate(d.getDate() - i); d.setHours(h, m, 0, 0); if (d > now) continue; if (t.freq === 'daily' || t.days.includes(d.getDay())) return d.getTime(); }
  return 0;
}
function pageSchedules(pg) {
  pg.innerHTML = `<div class="pg"><h1 class="ptitle">Terjadwal</h1><div class="tabs" style="border:0"><span class="muted">Perintah yang dijalankan otomatis pada waktunya. Berjalan selama Open Mind terbuka; yang terlewat dijalankan saat Anda membukanya lagi.</span><span class="spacer"></span><button class="dark" id="sNew">Tugas baru</button></div>
    <div class="pgrid one">${schedules.map(t => { const p = projects.find(x => x.id === t.projectId); return `<div class="pcard" data-id="${t.id}"><div class="pic">${I.clock}</div><div class="pt"><b>${esc(t.name)}</b><span>${esc(schedText(t))}${p ? ' · ' + esc(p.name) : ''}${t.lastRun && t.ran ? ' · terakhir ' + ago(t.ran) : ''}</span></div>
      <button class="ghost run">Jalankan</button><label class="sw" title="Aktif"><input type="checkbox" ${t.enabled ? 'checked' : ''}><i></i></label></div>`; }).join('')}</div>
    ${schedules.length ? '' : '<div class="muted" style="padding:40px 0;text-align:center">Belum ada tugas. Contoh: “Setiap pagi 07:00 ringkas berita pendidikan hari ini”.</div>'}</div>`;
  $('#sNew').onclick = () => editSchedule(null);
  pg.querySelectorAll('.pcard').forEach(c => { const t = schedules.find(x => x.id === c.dataset.id);
    c.querySelector('.sw input').onclick = async e => { e.stopPropagation(); t.enabled = e.target.checked; await DB.put('schedules', t); };
    c.querySelector('.sw').onclick = e => e.stopPropagation();
    c.onclick = e => { if (e.target.closest('.run')) runSchedule(t); else editSchedule(t); }; });
}
let editingSched = null; const sdlg = $('#schedDlg');
function editSchedule(t, pre = {}) {
  editingSched = t || { id: uid(), name: '', prompt: '', projectId: '', freq: 'daily', time: '07:00', days: [1], date: '', enabled: true, ...pre };
  const e = editingSched; $('#sName').value = e.name; $('#sPrompt').value = e.prompt; $('#sFreq').value = e.freq; $('#sTime').value = e.time; $('#sDate').value = e.date || new Date().toISOString().slice(0, 10);
  $('#sProj').innerHTML = '<option value="">Tanpa proyek</option>' + projects.filter(p => !p.archived).map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join(''); $('#sProj').value = e.projectId || '';
  $('#sDays').innerHTML = DAYS.map((d, i) => `<label class="dchip"><input type="checkbox" value="${i}" ${e.days.includes(i) ? 'checked' : ''}>${d}</label>`).join('');
  $('#sDelete').hidden = !t; syncFreq(); sdlg.showModal();
}
const syncFreq = () => { const f = $('#sFreq').value; $('#sDays').parentElement.hidden = f !== 'weekly'; $('#sDateWrap').hidden = f !== 'once'; };
$('#sFreq').onchange = syncFreq;
$('#sSave').onclick = async () => {
  const name = $('#sName').value.trim(), prompt = $('#sPrompt').value.trim(); if (!name) return $('#sName').focus(); if (!prompt) return $('#sPrompt').focus();
  const days = [...document.querySelectorAll('#sDays input:checked')].map(x => +x.value);
  if ($('#sFreq').value === 'weekly' && !days.length) return alert('Pilih minimal satu hari.');
  Object.assign(editingSched, { name, prompt, projectId: $('#sProj').value, freq: $('#sFreq').value, time: $('#sTime').value || '07:00', days, date: $('#sDate').value, lastRun: Date.now() });
  await DB.put('schedules', editingSched); if (!schedules.includes(editingSched)) schedules.push(editingSched); sdlg.close(); if (view === 'schedules' || view === 'project') renderPage();
};
$('#sDelete').onclick = async () => { if (!confirm(`Hapus tugas “${editingSched.name}”?`)) return; await DB.del('schedules', editingSched.id); schedules = schedules.filter(t => t !== editingSched); sdlg.close(); if (view !== 'chat') renderPage(); };
async function runSchedule(t) {
  if (busy) return showBanner('Tunggu jawaban yang sedang berjalan selesai.');
  if (!settings.model) return showBanner('Belum ada model untuk menjalankan tugas terjadwal.');
  t.lastRun = Date.now(); t.ran = Date.now(); await DB.put('schedules', t);
  current = mkChat(t.projectId || ''); current.title = t.name; current.titled = true; current.schedId = t.id;
  current.messages.push({ role: 'user', content: t.prompt }); settings.schedDot = true; saveSettings();
  go('chat'); showBanner(`Menjalankan tugas terjadwal: ${t.name}`); await generate(); showBanner('');
}
function startScheduler() {
  setInterval(async () => {
    if (busy || !settings.model || $('#input').value.trim() || document.querySelector('dialog[open]')) return;
    for (const t of schedules) {
      if (!t.enabled) continue; const due = lastDue(t);
      if (due && (t.lastRun || 0) < due && (t.freq === 'once' || Date.now() - due < 36 * 3600e3)) { await runSchedule(t); break; }
    }
  }, 20000);
}

/* ---------- Menu judul obrolan & pindah proyek ---------- */
function moveMenu(anchor) {
  popMenu(anchor, [{ i: '○', t: 'Tanpa proyek', c: !current.projectId, f: () => setChatProject('') },
    ...projects.filter(p => !p.archived).map(p => ({ i: I.stack, t: p.name, c: current.projectId === p.id, f: () => setChatProject(p.id) }))], { right: true });
}
async function setChatProject(id) { current.projectId = id; await ensureFolderFor(current); persistIfReal(); render(); }
function chatMenu(anchor) {
  popMenu(anchor, [
    { i: '✎', t: 'Ganti nama', f: async () => { const t = prompt('Ganti nama obrolan:', current.title); if (t?.trim()) { current.title = t.trim().slice(0, 80); current.titled = true; await persistIfReal(); render(); } } },
    { i: I.pin, t: current.starred ? 'Lepas sematan' : 'Sematkan', f: async () => { current.starred = !current.starred; await persistIfReal(); render(); } },
    { i: I.stack, t: 'Pindahkan ke proyek…', f: () => setTimeout(() => moveMenu($('#crumbChat') || anchor), 0) },
    { i: '⇩', t: 'Ekspor Markdown', f: () => $('#exportChat').click() },
    { sep: 1 },
    { i: '🗑', t: 'Hapus obrolan', danger: 1, f: async () => { if (!confirm('Hapus obrolan ini?')) return; await DB.del('chats', current.id); chats = chats.filter(c => c !== current); current = mkChat(); go('chat'); } },
  ]);
}

/* ---------- Panel sesi (kanan): Lingkungan, Konteks, Konektor, Output, Perubahan ---------- */
const panelOn = () => localStorage.getItem('om-panel') !== '0';
let connOpen = false;
const fmtK = n => n >= 1000 ? (n / 1000).toFixed(1).replace('.', ',') + ' rb' : String(n);
function ctxTokens() {
  if (!current) return 0; const proj = projects.find(p => p.id === current.projectId);
  let chars = BASE_SYSTEM.length + (settings.profile || '').length;
  chars += current.messages.reduce((n, m) => n + (m.content || '').length + (m.files || []).reduce((k, f) => k + f.text.length, 0) + (m.loop || []).reduce((k, x) => k + (x.content || '').length, 0), 0);
  if (proj) chars += (proj.instructions || '').length + (proj.index ? 5400 : proj.files.reduce((n, f) => n + f.text.length, 0));
  return Math.round(chars / 4);
}
function chatOutputs() {
  const files = new Map(), arts = []; let add = 0, rem = 0;
  for (const m of current?.messages || []) {
    for (const st of m.steps || []) if (st.name === 'write_file' && st.ok) { files.set(st.path || st.label, 1); if (st.diff) { add += st.diff.a; rem += st.diff.r; } }
    if (m.role === 'assistant') for (const mm of (m.content || '').matchAll(/```(html|svg)[^\n]*\n([\s\S]*?)```/gi)) if (/<(html|svg|body|div|canvas|script)/i.test(mm[2]))
      arts.push({ code: mm[2], title: (mm[2].match(/<title>([^<]+)/i) || mm[2].match(/<h1[^>]*>([^<]+)/i) || [])[1] || 'Artefak ' + (arts.length + 1) });
  }
  return { files: [...files.keys()], arts, add, rem };
}
function renderPanel() {
  const el = $('#sessionPanel'); if (!el) return;
  const show = view === 'chat' && !!current && current.messages.length > 0 && panelOn();
  el.hidden = !show; $('#panelBtn').classList.toggle('on', show); if (!show) return;
  const proj = projects.find(p => p.id === current.projectId), out = chatOutputs(), tok = ctxTokens(), pct = Math.min(100, Math.round(tok / settings.ctx * 100));
  const hasF = folderOn && rootPath, mem = settings.memory !== false, sk = (current.skills || []).map(id => skills.find(k => k.id === id)).filter(Boolean);
  const conn = [webOn, hasF, mem].filter(Boolean).length + sk.length;
  const sw = (id, on) => `<label class="sw"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><i></i></label>`;
  el.innerHTML = `
    <div class="sp-sec"><h5>Lingkungan</h5>
      <div class="sp-row" id="spModel">${I.cloud}<span class="t">${esc(settings.model || 'Belum ada model')}</span><button class="ghost icon" title="Pengaturan model">⚙</button></div>
      <div class="sp-row" id="spProj">${I.stack}<span class="t">${proj ? esc(proj.name) : 'Tanpa proyek'}</span><button class="ghost icon" title="Pindahkan ke proyek">▾</button></div>
      <div class="sp-row" id="spFolder">${I.folder}<span class="t">${hasF ? esc(rootPath.split(/[\\/]/).filter(Boolean).slice(-2).join('/')) : 'Tambahkan folder'}</span><button class="ghost icon" title="${hasF ? 'Matikan akses folder' : 'Pilih folder'}">${hasF ? '✕' : '＋'}</button></div></div>
    <div class="sp-sec"><div class="sp-line"><h5>Konteks</h5><span class="muted">${fmtK(tok)} / ${fmtK(settings.ctx)}</span></div><div class="meter ${pct > 85 ? 'hot' : ''}"><i style="width:${pct}%"></i></div></div>
    <div class="sp-sec"><div class="sp-line link" id="spConnHead"><h5>Konektor ${connOpen ? '⌄' : '›'}</h5><span class="muted">${conn} aktif</span></div>
      <div id="spConn" ${connOpen ? '' : 'hidden'}>
        <div class="sp-row">🔎<span class="t">Riset web</span>${sw('spWeb', webOn)}</div>
        <div class="sp-row">${I.folder}<span class="t">Akses folder</span>${sw('spFold', !!hasF)}</div>
        <div class="sp-row">${I.brain}<span class="t">Memori</span>${sw('spMem', mem)}</div>
        ${sk.map(k => `<div class="sp-row">${I.bolt}<span class="t">/${esc(slug(k.name))}</span><button class="ghost icon" data-sk="${k.id}" title="Nonaktifkan">✕</button></div>`).join('')}
      </div></div>
    <div class="sp-sec"><h5>Output</h5>
      ${out.arts.map((a, i) => `<div class="sp-row link" data-art="${i}">${I.art}<span class="t">${esc(a.title)}</span></div>`).join('')}
      ${out.files.map((f, i) => `<div class="sp-row link" data-file="${i}">${I.doc}<span class="t">${esc(f)}</span></div>`).join('')}
      ${out.arts.length || out.files.length ? '' : '<div class="muted">Belum ada keluaran.</div>'}</div>
    <div class="sp-sec"><h5>Perubahan</h5><div class="sp-row">${I.doc}<b class="add">+${out.add}</b><b class="rem">−${out.rem}</b><span class="spacer"></span><button id="spExport">Ekspor</button></div>
      <div class="muted" style="font-size:13px">${out.files.length ? out.files.length + ' berkas ditulis di folder kerja' : 'Tidak ada berkas yang ditulis'}</div></div>`;
  $('#spModel').onclick = () => openSettings('model');
  $('#spProj').onclick = e => moveMenu(e.currentTarget);
  $('#spFolder').onclick = e => { if (hasF) $('#folderBtn').click(); else $('#folderDrop').click(); };
  $('#spConnHead').onclick = () => { connOpen = !connOpen; renderPanel(); };
  const bind = (id, f) => { const c = $(id); if (!c) return; c.onclick = e => { e.stopPropagation(); f(); }; };
  bind('#spWeb', () => $('#web').click()); bind('#spFold', () => $('#folderBtn').click());
  bind('#spMem', () => { settings.memory = settings.memory === false; saveSettings(); renderPanel(); renderFeat(); });
  el.querySelectorAll('[data-sk]').forEach(b => b.onclick = () => { current.skills = current.skills.filter(x => x !== b.dataset.sk); renderSkillChips(); persistIfReal(); renderPanel(); });
  el.querySelectorAll('[data-art]').forEach(r => r.onclick = () => openArtifact(out.arts[+r.dataset.art].code));
  el.querySelectorAll('[data-file]').forEach(r => r.onclick = async () => {
    const f = out.files[+r.dataset.file];
    try { const j = await fsCall('/fs/tool', { name: 'read_file', args: { path: f } }); if (!j.ok) throw new Error(j.error); openArtifact(j.result); if (!/\.html?$/i.test(f)) { artShowCode = true; syncArt(); } }
    catch (e) { showBanner('Tidak bisa membuka ' + f + ': ' + e.message); }
  });
  $('#spExport').onclick = () => $('#exportChat').click();
}
$('#panelBtn').onclick = () => { localStorage.setItem('om-panel', panelOn() ? '0' : '1'); renderPanel(); };
