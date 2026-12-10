/* Tes Baca Kitab Gundul — Fathul Qorib. Semua berjalan di peramban. */
(function () {
  "use strict";
  const N = window.NAHWU, K = window.KITAB, $ = id => document.getElementById(id);
  const AR = "\\u0621-\\u064A\\u064B-\\u0652\\u0670\\u0640";
  const RX_ARPIECE = new RegExp("[" + AR + "]+|[^" + AR + "]+", "g");
  const RX_ISAR = new RegExp("^[" + AR + "]");

  /* ---------------- pengaturan ---------------- */
  const CFG = "tk.cfg.v1";
  let cfg = Object.assign({ ki: 0, fi: 0, mode: "lisan", scope: "all", font: 34, theme: "auto", key: "", model: "claude-sonnet-5-5", lang: "ar-SA", learn: false },
    (() => { try { return JSON.parse(localStorage.getItem(CFG) || "{}"); } catch (e) { return {}; } })());
  const saveCfg = () => { try { localStorage.setItem(CFG, JSON.stringify(cfg)); } catch (e) {} };

  /* ---------------- data fasal ---------------- */
  let W = [], P = [], SEG = [], ST = [], cur = 0, focus = 0, errs = 0, tries = {}, memo = {}, spans = [];
  // ST: 0 belum, 1 terbaca benar, 2 dilewati / dibuka, 3 otomatis (di luar matan)

  function load(ki, fi) {
    ki = Math.min(Math.max(ki, 0), K.length - 1);
    fi = Math.min(Math.max(fi, 0), K[ki].f.length - 1);
    cfg.ki = ki; cfg.fi = fi; saveCfg();
    const f = K[ki].f[fi];
    W = []; P = []; SEG = []; memo = {}; tries = {}; errs = 0;
    let sid = 0, cnt = 0;
    const newSeg = () => { if (cnt > 0) { sid++; cnt = 0; } };
    f.p.forEach((txt, pi) => {
      newSeg();
      const nodes = []; let depth = 0, wp = 0;
      txt.split(/(\s+)/).forEach(part => {
        if (!part) return;
        if (/^\s+$/.test(part)) { nodes.push({ t: " " }); return; }
        const pieces = part.match(RX_ARPIECE) || [];
        pieces.forEach((pc, k) => {
          if (!RX_ISAR.test(pc)) {
            depth = Math.max(0, depth + (pc.match(/\(/g) || []).length - (pc.match(/\)/g) || []).length);
            nodes.push({ t: pc }); return;
          }
          const g = N.strip(pc);
          if (g.length < 2) { nodes.push({ t: g }); return; }
          const core = N.canon(pc.replace(/ـ/g, ""));
          const w = { i: W.length, core, g, sk: N.skel(pc), pi, wp: wp++, seg: sid, matan: depth > 0 };
          W.push(w); nodes.push({ w: w.i });
          (SEG[sid] = SEG[sid] || []).push(w.i);
          cnt++;
          const nxt = pieces[k + 1] || "";
          if (/[.؟!؛:]/.test(nxt) || (cnt >= 30 && /\)/.test(nxt)) || cnt >= 46) { sid++; cnt = 0; }
        });
      });
      P.push(nodes);
    });
    SEG = SEG.filter(Boolean);
    // renumber segmen setelah filter
    const remap = {}; let n = 0; const old = [];
    W.forEach(w => { if (!(w.seg in remap)) remap[w.seg] = n++; });
    W.forEach(w => { w.seg = remap[w.seg]; });
    SEG = []; W.forEach(w => (SEG[w.seg] = SEG[w.seg] || []).push(w.i));

    ST = new Array(W.length).fill(0);
    const sv = localStorage.getItem(progKey());
    if (sv && sv.length === W.length) ST = sv.split("").map(Number);
    applyScope();
    renderReader(f.t);
    cur = nextUnread(0); focus = cur >= 0 ? cur : 0;
    paintAll(); refreshAll();
    $("selKitab").value = ki; fillFasal(); $("selFasal").value = fi;
    window.scrollTo({ top: 0 });
  }
  const progKey = () => "tk.p." + cfg.ki + "." + cfg.fi + "." + cfg.scope;
  const saveProg = () => { try { localStorage.setItem(progKey(), ST.join("")); } catch (e) {} };
  function applyScope() {
    W.forEach((w, i) => {
      if (cfg.scope === "matan" && !w.matan && ST[i] === 0) ST[i] = 3;
      else if (cfg.scope === "all" && ST[i] === 3) ST[i] = 0;
    });
  }
  const nextUnread = from => { for (let i = Math.max(0, from); i < W.length; i++) if (ST[i] === 0) return i; return -1; };

  /* ---------------- tampilan teks ---------------- */
  function renderReader(title) {
    const r = $("reader"); r.textContent = ""; spans = [];
    const h = document.createElement("h2"); h.textContent = title; r.appendChild(h);
    P.forEach(nodes => {
      const p = document.createElement("p");
      nodes.forEach(nd => {
        if ("t" in nd) p.appendChild(document.createTextNode(nd.t));
        else {
          const s = document.createElement("span"); s.className = "w"; s.dataset.i = nd.w; s.textContent = W[nd.w].g;
          spans[nd.w] = s; p.appendChild(s);
        }
      });
      r.appendChild(p);
    });
  }
  function paint(i) {
    const s = spans[i]; if (!s) return;
    const st = ST[i];
    s.className = "w" + (st === 1 ? " ok" : st === 2 ? " miss" : st === 3 ? " auto" : "") + (i === cur ? " cur" : "") + (W[focus] && W[i].seg === W[focus].seg ? " sg" : "");
    const t = st ? W[i].core : W[i].g;
    if (s.textContent !== t) s.textContent = t;
  }
  function paintAll() { for (let i = 0; i < W.length; i++) paint(i); }
  function paintSeg(sid) { (SEG[sid] || []).forEach(paint); }

  function stats() {
    let ok = 0, ms = 0, tot = 0;
    ST.forEach(s => { if (s === 1) { ok++; tot++; } else if (s === 2) { ms++; tot++; } else if (s === 0) tot++; });
    $("sRead").textContent = ok; $("sTotal").textContent = tot; $("sMiss").textContent = ms; $("sErr").textContent = errs;
    const done = ok + ms;
    $("sAcc").textContent = done ? Math.round(100 * ok / Math.max(1, done + errs)) + "%" : "–";
    $("bar").style.width = tot ? Math.round(100 * done / tot) + "%" : "0";
  }

  /* ---------------- analisis nahwu per kalimat ---------------- */
  const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  function analysisFor(sid) {
    if (memo[sid]) return memo[sid];
    const ws = SEG[sid].map(i => W[i]);
    let res = N.analyze(ws.map(w => ({ core: w.core }))).map(r => Object.assign(r, { src: "~" }));
    let ai = null;
    try { ai = JSON.parse(localStorage.getItem("tk.ai." + hash(ws.map(w => w.g).join(" "))) || "null"); } catch (e) {}
    if (ai) ai.forEach((r, k) => { if (res[k] && r) res[k] = { jenis: r.jenis || "", irab: r.irab || "", kdd: r.kedudukan || "", src: "ai" }; });
    ws.forEach((w, k) => {
      const c = N.CURATED[cfg.ki + ":" + cfg.fi + ":" + w.pi];
      if (c && c[w.wp]) res[k] = { jenis: c[w.wp][0], irab: c[w.wp][1], kdd: c[w.wp][2], src: "c" };
    });
    return (memo[sid] = res);
  }
  function renderIrab() {
    const body = $("irabBody"); body.textContent = "";
    if (!W.length) return;
    const sid = W[focus].seg, ids = SEG[sid], an = analysisFor(sid);
    $("irabSub").textContent = "Kalimat " + (sid + 1) + " dari " + SEG.length + " · " + ids.length + " kata. Baris terbuka setelah kata dibaca dengan benar.";
    ids.forEach((wi, k) => {
      const w = W[wi], st = ST[wi], show = st === 1 || st === 2 || st === 3 || cfg.learn, a = an[k];
      const tr = document.createElement("tr");
      tr.className = (show ? "" : "hid") + (wi === focus ? " focus" : "");
      const td0 = document.createElement("td"); td0.className = "k"; td0.textContent = (st || cfg.learn) ? w.core : w.g;
      tr.appendChild(td0);
      if (show) {
        const mk = (txt, badge) => { const td = document.createElement("td"); if (badge) { const b = document.createElement("span"); b.className = "badge " + (a.src === "c" ? "c" : a.src === "ai" ? "ai" : ""); b.textContent = a.src === "c" ? "terkurasi" : a.src === "ai" ? "Claude" : "perkiraan"; td.appendChild(b); } td.appendChild(document.createTextNode(txt)); return td; };
        tr.appendChild(mk(a.jenis, true)); tr.appendChild(mk(a.irab, false)); tr.appendChild(mk(a.kdd, false));
      } else {
        const td = document.createElement("td"); td.colSpan = 3; td.textContent = "belum dibaca — ";
        const b = document.createElement("button"); b.textContent = "intip"; b.style.cssText = "padding:2px 8px;min-height:26px;font-size:12px";
        b.onclick = e => { e.stopPropagation(); open(wi); };
        td.appendChild(b); tr.appendChild(td);
      }
      tr.onclick = () => setFocus(wi);
      body.appendChild(tr);
    });
    const srcs = new Set(an.map(r => r.src));
    $("irabNote").textContent = srcs.has("c") ? "Kalimat ini memakai i'rab terkurasi (ditulis & diperiksa manual)." :
      srcs.has("ai") ? "I'rab dari Claude — periksa kembali dengan guru/kitab nahwu." :
        "Ini perkiraan otomatis dari harakat & pola kata, bisa keliru pada kalimat rumit. Tekan “Analisis Claude” untuk i'rab terperinci.";
  }

  /* ---------------- aksi pada kata ---------------- */
  function setFocus(i) {
    const old = W[focus] ? W[focus].seg : -1;
    focus = i; if (old >= 0) paintSeg(old); paintSeg(W[i].seg);
    if (cfg.mode === "ketuk" && ST[i] === 0) { cur = i; paint(i); showTarget(); }
    renderIrab();
  }
  function setState(i, st) {
    if (ST[i] === st) return;
    ST[i] = st; paint(i);
  }
  function open(i) { setState(i, 2); afterChange(i); }
  function afterChange(i) {
    const prev = cur;
    cur = nextUnread(0);
    if (prev >= 0 && prev !== cur) paint(prev);
    if (cur >= 0) { focus = cur; paint(cur); }
    else if (i != null) focus = i;
    paintSeg(W[focus].seg);
    stats(); renderIrab(); saveProg();
    if (cfg.mode === "ketuk") showTarget();
    if (cur === -1) finished();
  }
  function refreshAll() { stats(); renderIrab(); if (cfg.mode === "ketuk") showTarget(); }
  let doneShown = false;
  function finished() {
    stopMic();
    if (doneShown) return; doneShown = true;
    const ok = ST.filter(s => s === 1).length, ms = ST.filter(s => s === 2).length;
    toast("Fasal selesai ✓ — terbaca benar " + ok + ", dilewati/dibuka " + ms + ", salah harakat " + errs + ".", 6000);
  }

  /* ---------------- mode Uji harakat (ketuk) ---------------- */
  const B = "\u25CC"; // lingkaran putus-putus sebagai dasar harakat
  const MARKS = [["u", B + "\u064F", "dhammah"], ["a", B + "\u064E", "fathah"], ["i", B + "\u0650", "kasrah"], ["s", B + "\u0652", "sukun"], ["un", B + "\u064C", "dhammatain"], ["an", B + "\u064B", "fathatain"], ["in", B + "\u064D", "kasratain"], ["n", "\u2014", "tanpa harakat (huruf mad/ya')"]];
  function buildMarks() {
    const box = $("marks"); box.textContent = "";
    MARKS.forEach(([k, ch, nm]) => {
      const b = document.createElement("button"); b.dataset.k = k; b.innerHTML = ch + "<small>" + nm + "</small>";
      b.onclick = () => answer(k, b); box.appendChild(b);
    });
  }
  function showTarget() {
    const a = $("answer");
    if (cfg.mode !== "ketuk") { a.classList.add("hide"); return; }
    a.classList.remove("hide");
    $("marks").querySelectorAll("button").forEach(b => b.classList.remove("wrong"));
    if (cur < 0) { $("target").textContent = "✓"; $("hint").textContent = "Semua kata sudah selesai."; $("hint").className = "hint good"; return; }
    $("target").textContent = W[cur].g;
    if (!$("hint").dataset.keep) { $("hint").textContent = "Pilih harakat huruf TERAKHIR kata di atas (sesuai nahwu)."; $("hint").className = "hint"; }
    delete $("hint").dataset.keep;
    const s = spans[cur]; if (s) s.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  function answer(k, btn) {
    if (cur < 0) return;
    const w = W[cur], exp = N.endMark(w.core);
    // huruf mabni 'ala sukun yang ditulis berharakat karena bertemu hamzah wasal (مِنَ الْأَرْضِ، أَيِ النَّازِلُ) tetap benar bila dijawab sukun
    if (k === exp || (k === "s" && /^[uai]$/.test(exp) && N.wasl(w.core))) {
      const a = analysisFor(w.seg)[SEG[w.seg].indexOf(w.i)];
      setState(cur, tries[cur] >= 3 ? 2 : 1);
      const hint = $("hint"); hint.dataset.keep = "1";
      hint.textContent = "✓ " + w.core + " — " + (a ? a.irab : "");
      hint.className = "hint good";
      afterChange(w.i);
    } else {
      errs++; tries[cur] = (tries[cur] || 0) + 1; btn.classList.add("wrong");
      const s = spans[cur]; s.classList.remove("shake"); void s.offsetWidth; s.classList.add("shake");
      const hint = $("hint"); hint.className = "hint bad";
      if (tries[cur] >= 3) { hint.textContent = "Jawaban: " + (MARKS.find(m => m[0] === exp) || [])[2] + ". Kata dibuka."; setState(cur, 2); hint.dataset.keep = "1"; afterChange(w.i); return; }
      if (tries[cur] >= 2) {
        const a = analysisFor(w.seg)[SEG[w.seg].indexOf(w.i)];
        hint.textContent = "Belum tepat. Petunjuk" + (a && a.src === "~" ? " (perkiraan)" : "") + ": " + (a ? a.kdd : "perhatikan kedudukan kata dalam kalimat");
      } else hint.textContent = "Belum tepat — perhatikan kedudukan kata (fa'il, mubtada', majrur, dst.) lalu coba lagi.";
      stats();
    }
  }

  /* ---------------- mode Baca lisan (mikrofon) ---------------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null, listening = false, anchor = 0;
  const lev = (a, b) => {
    const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const row = [i];
      for (let j = 1; j <= n; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = row;
    }
    return prev[n];
  };
  const sim = (a, b) => { if (a === b) return 1; const n = Math.max(a.length, b.length); if (n <= 2) return 0; return 1 - lev(a, b) / n; };
  const thr = n => (n <= 3 ? 0.66 : 0.7);

  // Cocokkan potongan hasil pengenalan suara dengan kata-kata kitab mulai dari "anchor".
  function feed(text) {
    const toks = text.split(/\s+/).map(N.skel).filter(Boolean);
    let p = anchor, changed = false;
    for (let t = 0; t < toks.length; t++) {
      while (p < W.length && ST[p] === 3) p++;
      if (p >= W.length) break;
      const cand = [];
      for (let q = p; q < W.length && cand.length < 5; q++) if (ST[q] !== 3) cand.push(q);
      let best = -1, bs = 0, merged = false;
      cand.forEach((q, k) => {
        const sk = W[q].sk, th = thr(sk.length);
        let s1 = sim(toks[t], sk), s2 = t + 1 < toks.length ? sim(toks[t] + toks[t + 1], sk) : 0;
        let s = s1, mg = false; if (s2 > s1) { s = s2; mg = true; }
        s -= k * 0.02;
        if (s + k * 0.02 >= th && s > bs) { bs = s; best = k; merged = mg; }
      });
      if (best < 0) continue;
      for (let k = 0; k < best; k++) {            // kata yang terlewati
        const q = cand[k];
        if (ST[q] === 0) { ST[q] = W[q].sk.length <= 2 ? 1 : 2; paint(q); changed = true; }
      }
      const q = cand[best];
      if (ST[q] === 0 || ST[q] === 2) { ST[q] = 1; paint(q); changed = true; }
      p = q + 1; if (merged) t++;
    }
    if (changed) afterChange(null);
  }
  function startMic() {
    if (!SR) { toast("Peramban ini belum mendukung pengenalan suara. Pakai Chrome/Edge/Safari terbaru, atau mode “Uji harakat”."); return; }
    if (listening) return;
    doneShown = false;
    rec = new SR(); rec.lang = cfg.lang; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
    anchor = Math.max(0, nextUnread(0));
    rec.onresult = e => {
      let txt = "";
      for (let i = 0; i < e.results.length; i++) txt += e.results[i][0].transcript + " ";
      $("heard").textContent = txt.trim().split(/\s+/).slice(-10).join(" ");
      feed(txt);
    };
    rec.onerror = e => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") { stopMic(); toast("Izin mikrofon ditolak. Aktifkan di pengaturan peramban."); }
      else if (e.error === "network") { stopMic(); toast("Pengenalan suara butuh internet."); }
      else if (e.error !== "no-speech" && e.error !== "aborted") toast("Mikrofon: " + e.error);
    };
    rec.onend = () => { if (listening) { anchor = Math.max(0, nextUnread(0)); try { rec.start(); } catch (e) {} } };
    listening = true;
    try { rec.start(); } catch (e) { listening = false; toast("Tidak dapat memulai mikrofon."); return; }
    micUi();
  }
  function stopMic() { listening = false; if (rec) { try { rec.stop(); } catch (e) {} } micUi(); }
  function micUi() {
    const b = $("btnMic");
    b.classList.toggle("rec", listening); b.classList.toggle("primary", !listening);
    b.textContent = listening ? "■ Berhenti" : "Mulai membaca";
    if (!listening) $("heard").textContent = "";
  }

  /* ---------------- Analisis Claude ---------------- */
  let busy = false;
  async function askClaude() {
    if (!cfg.key) { toast("Isi kunci API Anthropic di Pengaturan dulu."); $("dlgSet").showModal(); return; }
    if (busy || !W.length) return; busy = true;
    const btn = $("btnClaude"); btn.disabled = true; btn.textContent = "Menganalisis…";
    const sid = W[focus].seg, ws = SEG[sid].map(i => W[i]);
    const list = ws.map((w, k) => (k + 1) + ". " + w.core).join("\n");
    const prompt = "Kamu ahli nahwu dan sharaf. Berikut satu kalimat dari kitab Fathul Qarib (berharakat), dipecah per kata:\n\n" + list +
      "\n\nKalimat utuh: " + ws.map(w => w.core).join(" ") +
      "\n\nBerikan i'rab untuk SETIAP kata (urut nomor) dalam bahasa Indonesia dengan istilah nahwu-sharaf yang lazim, mis. \"isim jamak taksir\", \"marfu' dengan dhammah\", \"mubtada'\". " +
      "Jika kata memuat huruf yang menempel (و/ف/ب/ل/ال/dhamir), sebutkan juga. Balas HANYA array JSON tanpa teks lain: " +
      "[{\"i\":1,\"jenis\":\"...\",\"irab\":\"...\",\"kedudukan\":\"...\"}] dengan tepat " + ws.length + " elemen.";
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": cfg.key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
        body: JSON.stringify({ model: cfg.model || "claude-sonnet-5-5", max_tokens: 4000, messages: [{ role: "user", content: prompt }] })
      });
      const j = await res.json();
      if (!res.ok) throw new Error((j.error && j.error.message) || res.status);
      const t = (j.content || []).map(c => c.text || "").join("");
      const arr = JSON.parse(t.slice(t.indexOf("["), t.lastIndexOf("]") + 1));
      if (!Array.isArray(arr) || arr.length !== ws.length) throw new Error("jumlah kata tidak sesuai");
      try { localStorage.setItem("tk.ai." + hash(ws.map(w => w.g).join(" ")), JSON.stringify(arr)); } catch (e) {}
      delete memo[sid]; renderIrab(); toast("I'rab Claude diterapkan untuk kalimat ini.");
    } catch (e) { toast("Analisis gagal: " + e.message, 5000); }
    busy = false; btn.disabled = false; btn.textContent = "✨ Analisis Claude";
  }

  /* ---------------- UI ---------------- */
  let tt;
  function toast(msg, ms) {
    const t = $("toast"); t.textContent = msg; t.classList.remove("hide");
    clearTimeout(tt); tt = setTimeout(() => t.classList.add("hide"), ms || 3500);
  }
  function setMode(m) {
    cfg.mode = m; saveCfg();
    $("mLisan").classList.toggle("on", m === "lisan"); $("mKetuk").classList.toggle("on", m === "ketuk");
    $("btnMic").classList.toggle("hide", m !== "lisan");
    if (m !== "lisan") stopMic();
    $("answer").classList.toggle("hide", m !== "ketuk");
    if (m === "ketuk") { cur = nextUnread(0); showTarget(); }
    document.querySelector(".grid").style.paddingBottom = m === "ketuk" ? "320px" : "40px";
  }
  function fillFasal() {
    const s = $("selFasal"); s.textContent = "";
    K[cfg.ki].f.forEach((f, i) => { const o = document.createElement("option"); o.value = i; o.textContent = (i + 1) + ". " + f.t; s.appendChild(o); });
  }
  function applyLook() {
    document.documentElement.style.setProperty("--fs", cfg.font + "px");
    if (cfg.theme === "auto") document.documentElement.removeAttribute("data-theme"); else document.documentElement.setAttribute("data-theme", cfg.theme);
  }
  function step(d) {
    let ki = cfg.ki, fi = cfg.fi + d;
    if (fi < 0) { if (ki === 0) return; ki--; fi = K[ki].f.length - 1; }
    else if (fi >= K[ki].f.length) { if (ki === K.length - 1) return; ki++; fi = 0; }
    stopMic(); doneShown = false; load(ki, fi);
  }
  function init() {
    const sk = $("selKitab");
    K.forEach((k, i) => { const o = document.createElement("option"); o.value = i; o.textContent = k.t; sk.appendChild(o); });
    sk.onchange = () => { stopMic(); doneShown = false; load(+sk.value, 0); };
    $("selFasal").onchange = e => { stopMic(); doneShown = false; load(cfg.ki, +e.target.value); };
    $("btnPrev").onclick = () => step(-1); $("btnNext").onclick = () => step(1);
    $("mLisan").onclick = () => setMode("lisan"); $("mKetuk").onclick = () => setMode("ketuk");
    $("selScope").value = cfg.scope;
    $("selScope").onchange = e => { cfg.scope = e.target.value; saveCfg(); stopMic(); doneShown = false; load(cfg.ki, cfg.fi); };
    $("btnMic").onclick = () => (listening ? stopMic() : startMic());
    $("btnReset").onclick = () => { if (!confirm("Ulangi fasal ini dari awal?")) return; stopMic(); doneShown = false; localStorage.removeItem(progKey()); load(cfg.ki, cfg.fi); };
    $("btnClaude").onclick = askClaude;
    $("btnPeek").onclick = () => { if (cur >= 0) { const w = W[cur]; $("hint").textContent = "Jawaban: " + (MARKS.find(m => m[0] === N.endMark(w.core)) || [])[2] + " — " + w.core; $("hint").className = "hint"; $("hint").dataset.keep = "1"; setState(cur, 2); afterChange(w.i); } };
    $("chkLearn").checked = cfg.learn; $("chkLearn").onchange = e => { cfg.learn = e.target.checked; saveCfg(); renderIrab(); };
    $("reader").addEventListener("click", e => { const s = e.target.closest(".w"); if (s) setFocus(+s.dataset.i); });
    $("btnSet").onclick = () => $("dlgSet").showModal();
    $("rngFont").value = cfg.font; $("rngFont").oninput = e => { cfg.font = +e.target.value; saveCfg(); applyLook(); };
    $("selTheme").value = cfg.theme; $("selTheme").onchange = e => { cfg.theme = e.target.value; saveCfg(); applyLook(); };
    $("selLang").value = cfg.lang; $("selLang").onchange = e => { cfg.lang = e.target.value; saveCfg(); };
    $("txtKey").value = cfg.key; $("txtKey").onchange = e => { cfg.key = e.target.value.trim(); saveCfg(); };
    $("txtModel").value = cfg.model; $("txtModel").onchange = e => { cfg.model = e.target.value.trim() || "claude-sonnet-5-5"; saveCfg(); };
    buildMarks(); applyLook();
    if (!SR) $("btnMic").title = "Peramban tidak mendukung pengenalan suara";
    load(cfg.ki, cfg.fi); setMode(cfg.mode);
  }
  window.__tk = { get W() { return W; }, get ST() { return ST; }, get SEG() { return SEG; }, feed, answer, load, setMode, get cur() { return cur; }, analysisFor, sim, setAnchor: a => { anchor = a; } };
  init();
})();
