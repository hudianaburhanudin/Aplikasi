'use strict';
/* ===== Pengolah halaman scan untuk OCR (dipakai sebagai Web Worker; bisa juga diuji di Node) =====
   Tesseract sering salah memotong baris Arab (titik dan harakat dianggap baris/kotoran). Di sini halaman diluruskan,
   dibersihkan, dibagi kolom, lalu tiap komponen huruf ditempatkan ke barisnya. Yang dikirim ke Tesseract hanyalah gambar
   satu baris yang rapat (PSM 13). Masukan: abu-abu 8-bit. Keluaran: daftar baris berurutan (kanan ke kiri untuk kolom). */
const PREP = (() => {
  const T = { sg: .23, near: .9, val: .87, pen: 1.1, tall: 2.4 };
  // Ambang lokal: piksel tinta bila cukup lebih gelap daripada rerata sekitarnya (tahan bayangan dan kertas menguning)
  function inkMask(g) {
    const { w, h, d } = g, W = w + 1, S = new Float64Array(W * (h + 1)), r = Math.max(12, Math.round(w / 50)), m = new Uint8Array(w * h);
    let lo = 0; const hist = new Uint32Array(256); for (let i = 0; i < d.length; i++) hist[d[i]]++;
    for (let i = 0, c = 0; i < 256; i++) { c += hist[i]; if (c > d.length * .01) { lo = i; break; } }
    for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) { s += d[y * w + x]; S[(y + 1) * W + x + 1] = S[y * W + x + 1] + s; } }
    for (let y = 0; y < h; y++) {
      const a = Math.max(0, y - r), b = Math.min(h, y + r + 1);
      for (let x = 0; x < w; x++) {
        const c = Math.max(0, x - r), e = Math.min(w, x + r + 1), mean = (S[b * W + e] - S[a * W + e] - S[b * W + c] + S[a * W + c]) / ((b - a) * (e - c));
        const v = d[y * w + x], span = Math.max(40, mean - lo); if (v < mean - span * .3) m[y * w + x] = 1;
      }
    }
    return m;
  }
  function comps(m, w, h) {
    const lab = new Int32Array(w * h), out = [], st = new Int32Array(w * h);
    for (let i = 0; i < m.length; i++) {
      if (!m[i] || lab[i]) continue; const id = out.length + 1; let sp = 0, x0 = w, x1 = 0, y0 = h, y1 = 0, n = 0, sy = 0; st[sp++] = i; lab[i] = id;
      while (sp) {
        const p = st[--sp], y = (p / w) | 0, x = p - y * w; n++; sy += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (let Y = y > 0 ? y - 1 : 0; Y <= y + 1 && Y < h; Y++) for (let X = x > 0 ? x - 1 : 0; X <= x + 1 && X < w; X++) { const q = Y * w + X; if (m[q] && !lab[q]) { lab[q] = id; st[sp++] = q; } }
      }
      out.push({ id, x0, x1, y0, y1, n, cy: sy / n });
    }
    return { lab, cs: out };
  }
  const median = a => { a = a.slice().sort((x, y) => x - y); return a[a.length >> 1] || 0; };
  // Kemiringan: sudut yang membuat proyeksi baris paling tajam
  function skew(m, w, h) {
    const px = [], py = []; // semua baris y dipakai: melompati baris membuat sudut 0 selalu menang
    for (let y = 0; y < h; y++) for (let x = (y * 7) % 5; x < w; x += 5) if (m[y * w + x]) { px.push(x); py.push(y); }
    if (px.length < 400) return 0; const k = Math.max(1, Math.floor(px.length / 40000));
    const score = a => { const t = Math.tan(a), b = new Float64Array(h + 2 * w); for (let i = 0; i < px.length; i += k) b[Math.round(py[i] - px[i] * t) + w]++; let s = 0; for (let i = 1; i < b.length; i++) s += (b[i] - b[i - 1]) ** 2; return s; };
    let best = 0, bs = score(0) * 1.02; const D = Math.PI / 180;
    for (let a = -5; a <= 5; a += .5) { const s = score(a * D); if (s > bs) { bs = s; best = a; } }
    for (const st of [.2, .05]) { const c = best; for (let i = -3; i <= 3; i++) { const s = score((c + i * st) * D); if (s > bs) { bs = s; best = c + i * st; } } }
    return best * D;
  }
  function rotate(g, a) {
    const { w, h, d } = g, o = new Uint8Array(w * h).fill(255), c = Math.cos(a), s = Math.sin(a), cx = w / 2, cy = h / 2;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const X = c * (x - cx) - s * (y - cy) + cx, Y = s * (x - cx) + c * (y - cy) + cy, x0 = Math.floor(X), y0 = Math.floor(Y); if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) continue;
      const fx = X - x0, fy = Y - y0, i = y0 * w + x0; o[y * w + x] = (d[i] * (1 - fx) + d[i + 1] * fx) * (1 - fy) + (d[i + w] * (1 - fx) + d[i + w + 1] * fx) * fy;
    }
    return { w, h, d: o };
  }
  // Celah tegak yang menembus hampir seluruh tinggi teks: di pinggir = catatan pinggir/nomor baris, di tengah = dua kolom
  function columns(cs, x0, x1, y0, y1, H, rtl) {
    const W = x1 - x0; if (W < 14 * H || y1 - y0 < 8 * H) return [cs]; const cov = new Float64Array(W + 2), mid = c => (c.x0 + c.x1) / 2 - x0;
    for (const c of cs) for (let x = Math.max(0, c.x0 - x0), e = Math.min(W, c.x1 - x0); x <= e; x++) cov[x] += c.y1 - c.y0 + 1;
    const lim = (y1 - y0) * .025, gap = (a, b, min) => { let best = null; for (let x = Math.round(a), s = -1; x <= b + 1; x++) { if (x <= b && cov[x] <= lim) { if (s < 0) s = x; } else if (s >= 0) { if (x - s >= min && (!best || x - s > best[1] - best[0])) best = [s, x]; s = -1; } } return best && (best[0] + best[1]) / 2; };
    const L = gap(1, W * .22, H * .45), R = gap(W * .78, W - 1, H * .45); let body = cs; const side = [];
    if (R) { const m = body.filter(c => mid(c) > R); if (m.length > 1) { side.push(m); body = body.filter(c => mid(c) <= R); } }
    if (L) { const m = body.filter(c => mid(c) < L); if (m.length > 1) { side.push(m); body = body.filter(c => mid(c) >= L); } }
    let out = [body]; const M = W >= 24 * H && y1 - y0 >= 12 * H && gap(W * .3, W * .7, H * .8);
    if (M) {
      const top = [], bot = [], A = [], B = [], cross = body.filter(c => c.x0 - x0 < M - 1 && c.x1 - x0 > M + 1), yT = Math.max(-1, ...cross.filter(c => c.cy < y0 + (y1 - y0) * .3).map(c => c.y1)), yB = Math.min(1e9, ...cross.filter(c => c.cy > y0 + (y1 - y0) * .7).map(c => c.y0));
      for (const c of body) (c.cy <= yT ? top : c.cy >= yB ? bot : (mid(c) >= M) === rtl ? A : B).push(c);
      out = [top, A, B, bot];
    }
    side.forEach(a => a.side = true); return [...out, ...side].filter(a => a.length);
  }
  // Puncak proyeksi = garis dasar tiap baris; lalu tiap komponen ke baris terdekat
  function splitLines(cs, lab, w, H) {
    const big = cs.filter(c => c.y1 - c.y0 + 1 >= H * .55); if (!big.length) return [];
    const y0 = Math.min(...big.map(c => c.y0)), y1 = Math.max(...big.map(c => c.y1)), n = y1 - y0 + 1, P = new Float64Array(n);
    for (const c of big) { const hh = c.y1 - c.y0 + 1; for (let y = c.y0; y <= c.y1; y++) { let k = 0; const o = y * w; for (let x = c.x0; x <= c.x1; x++) if (lab[o + x] === c.id) k++; P[y - y0] += k; } }
    const smooth = sg => { const r = Math.ceil(sg * 3), K = []; for (let i = -r; i <= r; i++) K.push(Math.exp(-i * i / (2 * sg * sg))); const o = new Float64Array(n); for (let i = 0; i < n; i++) { let s = 0, t = 0; for (let j = -r; j <= r; j++) if (i + j >= 0 && i + j < n) { s += P[i + j] * K[j + r]; t += K[j + r]; } o[i] = s / t; } return o; };
    const Q = smooth(H * T.sg), pk = [];
    for (let i = 0; i < n; i++) if (Q[i] > 0 && (i === 0 || Q[i] >= Q[i - 1]) && (i === n - 1 || Q[i] > Q[i + 1])) pk.push(i);
    const valley = (a, b) => { let v = Infinity, p = a; for (let i = a; i <= b; i++) if (Q[i] < v) { v = Q[i]; p = i; } return [v, p]; };
    for (let ch = true; ch && pk.length > 1;) { // gabungkan puncak semu
      ch = false; for (let i = 0; i + 1 < pk.length; i++) { const lo = Math.min(Q[pk[i]], Q[pk[i + 1]]), [v] = valley(pk[i], pk[i + 1]), near = pk[i + 1] - pk[i]; if (near < H * T.near || (v > lo * T.val && near < H * 1.9)) { pk.splice(Q[pk[i]] < Q[pk[i + 1]] ? i : i + 1, 1); ch = true; break; } }
    }
    const cut = pk.slice(1).map((p, i) => y0 + valley(pk[i], p)[1]), base = pk.map(p => p + y0), lines = pk.map(() => []), at = y => { let i = 0; while (i < cut.length && y > cut[i]) i++; return i; };
    const small = [];
    for (const c of cs) {
      if (c.y1 - c.y0 + 1 < H * .55) { small.push(c); continue; }
      const hit = base.map((b, i) => i).filter(i => base[i] >= c.y0 && base[i] <= c.y1); // huruf yang memotong garis dasar pasti milik baris itu
      if (hit.length > 1 && c.y1 - c.y0 > H * 2.2) { for (const i of hit) lines[i].push({ ...c, clip: [i ? cut[i - 1] : 0, i < cut.length ? cut[i] : 1e9] }); continue; } // dua baris bersentuhan → dipotong di celah
      let bi = hit[0]; // ekor huruf menggantung di bawah garisnya sendiri → pakai jarak ke garis dasar, bukan titik tengah
      if (hit.length !== 1) { let bd = Infinity; for (let i = 0; i < base.length; i++) { const D = hit.length ? Math.abs(c.cy - base[i]) : c.y0 > base[i] ? c.y0 - base[i] : (base[i] - c.y1) * 1.2; if (D < bd) { bd = D; bi = i; } } }
      lines[bi].push(c);
    }
    const rows = lines.map(l => l.slice());
    for (const c of small) { // titik & harakat: ke huruf terdekat
      const cx = (c.x0 + c.x1) / 2, i0 = at(c.cy); let bi = i0, bd = Infinity;
      for (let i = Math.max(0, i0 - 1); i <= Math.min(rows.length - 1, i0 + 1); i++) for (const b of rows[i]) { const dx = Math.max(0, b.x0 - cx, cx - b.x1), dy = Math.max(0, b.y0 - c.y1, c.y0 - b.y1), D = dx * 1.2 + dy + (i === i0 ? 0 : H * T.pen); if (D < bd) { bd = D; bi = i; } }
      if (bd < H * 1.6) lines[bi].push(c);
    }
    return lines.filter(l => l.length);
  }
  function page(g0, rtl = true) {
    let g = g0, m = inkMask(g); const a = skew(m, g.w, g.h); if (Math.abs(a) > .0015) { g = rotate(g, a); m = inkMask(g); }
    const { w, h } = g, { lab, cs } = comps(m, w, h); if (!cs.length) return { lines: [], angle: a };
    const cand = cs.filter(c => c.n > 12 && c.y1 - c.y0 > 5 && c.x1 - c.x0 > 3 && c.y1 - c.y0 < h * .08 && c.x1 - c.x0 < w * .4), hs = []; for (const c of cand) for (let i = 0, k = Math.min(20, Math.ceil(c.n / 40)); i < k; i++) hs.push(c.y1 - c.y0 + 1);
    const H = Math.max(8, median(hs)); // tinggi huruf khas (berbobot luas)
    const keep = cs.filter(c => { const cw = c.x1 - c.x0 + 1, ch = c.y1 - c.y0 + 1; if (c.n < Math.max(3, H * H * .004)) return false; if (ch > H * 7 || (cw > H * 4 && ch < H * .4) || (cw > H * 10 && ch < H * .5) || (cw > w * .5 && ch > H * 3)) return false; if ((c.x0 <= 2 || c.x1 >= w - 3) && (ch > H * 2.5 || c.n > cw * ch * .75)) return false; return true; });
    if (!keep.length) return { lines: [], angle: a };
    const big = keep.filter(c => c.y1 - c.y0 + 1 > H * .5), xs = big.map(c => c.x0), X0 = Math.min(...xs, w), X1 = Math.max(...big.map(c => c.x1), 0), Y0 = Math.min(...big.map(c => c.y0), h), Y1 = Math.max(...big.map(c => c.y1), 0);
    const out = [];
    for (const col of columns(keep.filter(c => c.x1 >= X0 && c.x0 <= X1), X0, X1, Y0, Y1, H, rtl)) { const ls = splitLines(col, lab, w, H).map(l => lineImage(g, lab, l, w, h, H)).filter(Boolean); paragraphs(ls, H, rtl); if (col.side) ls.forEach(o => o.side = true); out.push(...ls); }
    return { lines: out, angle: a, H };
  }
  // Tandai awal alinea: menjorok, sesudah baris pendek, atau jarak lebih renggang
  function paragraphs(ls, H, rtl) {
    if (!ls.length) return; const q = (a, k) => a.slice().sort((x, y) => x - y)[Math.floor((a.length - 1) * k)], l = q(ls.map(o => o.x), .15), r = q(ls.map(o => o.x + o.w), .85), step = q(ls.slice(1).map((o, i) => o.y + o.h - ls[i].y - ls[i].h), .5) || 0;
    ls.forEach((o, i) => { const pv = ls[i - 1]; o.p = !pv || (rtl ? r - o.x - o.w : o.x - l) > H * .9 || (rtl ? pv.x - l : r - pv.x - pv.w) > H * 4 || o.y + o.h - pv.y - pv.h > step * 1.6; });
  }
  // Gambar satu baris: hanya komponen milik baris itu (+1 px tepi halus), sisanya putih
  function lineImage(g, lab, l, w, h, H) {
    let x0 = w, x1 = 0, y0 = h, y1 = 0, ink = 0; const own = new Map();
    for (const c of l) { const a = c.clip ? Math.max(c.y0, c.clip[0]) : c.y0, b = c.clip ? Math.min(c.y1, c.clip[1]) : c.y1; own.set(c.id, c.clip || [0, h]); if (c.x0 < x0) x0 = c.x0; if (c.x1 > x1) x1 = c.x1; if (a < y0) y0 = a; if (b > y1) y1 = b; ink += c.n; }
    if (y1 - y0 < H * .5 || x1 - x0 < H * .3) return null; const M = 3, bw = x1 - x0 + 1, bh = y1 - y0 + 1, W = bw + 2 * M, HH = bh + 2 * M, d = new Uint8Array(W * HH).fill(255);
    const lo = 40; let bg = 200; { const s = []; for (let i = 0; i < 400; i++) s.push(g.d[(y0 + ((i * 7919) % bh)) * w + x0 + ((i * 104729) % bw)]); s.sort((p, q) => p - q); bg = Math.max(90, s[Math.floor(s.length * .8)]); }
    const near = new Uint8Array(W * HH);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const q = lab[y * w + x]; if (!q) continue; const c = own.get(q); if (!c || y < c[0] || y > c[1]) continue; const p = (y - y0 + M) * W + x - x0 + M; for (const o of [0, 1, -1, W, -W]) near[p + o] = 1; }
    for (let y = Math.max(0, y0 - 1); y <= Math.min(h - 1, y1 + 1); y++) for (let x = Math.max(0, x0 - 1); x <= Math.min(w - 1, x1 + 1); x++) { const p = (y - y0 + M) * W + x - x0 + M; if (!near[p]) continue; const q = lab[y * w + x]; if (q && !own.has(q)) continue; d[p] = Math.max(0, Math.min(255, (g.d[y * w + x] - lo) * 255 / (bg - lo))); }
    return tight({ w: W, h: HH, d, x: x0, y: y0 }, H);
  }
  // Pengenal menskalakan tinggi gambar ke ukuran tetap, jadi ruang kosong dan harakat yang menjulang mengecilkan huruf.
  // Pangkas atas/bawah: sampai 0,2% tinta selalu boleh hilang; sampai 1,2% bila baris masih lebih tinggi dari 2,4 × tinggi huruf.
  function tight(l, H) {
    const r = new Float64Array(l.h); let s = 0, a = 0, b = 0, ca = 0, cb = 0; for (let y = 0; y < l.h; y++) { let t = 0; for (let x = 0; x < l.w; x++) t += 255 - l.d[y * l.w + x]; r[y] = t; s += t; }
    while (l.h - a - b > 12) { const ta = ca + r[a], tb = cb + r[l.h - 1 - b]; if (Math.min(ta, tb) > s * (l.h - a - b > T.tall * H ? .012 : .002)) break; if (ta <= tb) { ca = ta; a++; } else { cb = tb; b++; } }
    return { ...l, h: l.h - a - b, y: l.y + a, d: l.d.slice(a * l.w, (l.h - b) * l.w) };
  }
  // PGM: format paling sederhana yang dibaca Tesseract, tanpa kompresi
  function pgm(i) { const hd = new TextEncoder().encode(`P5\n${i.w} ${i.h}\n255\n`), o = new Uint8Array(hd.length + i.d.length); o.set(hd); o.set(i.d, hd.length); return o; }
  function gray(rgba, w, h) { const d = new Uint8Array(w * h); for (let i = 0, j = 0; i < d.length; i++, j += 4) d[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8; return { w, h, d }; }
  return { page, pgm, gray, T };
})();
if (typeof module !== 'undefined') module.exports = PREP;
else if (typeof importScripts === 'function') self.onmessage = e => {
  const { id, buf, w, h, rtl } = e.data;
  try { const r = PREP.page(PREP.gray(new Uint8ClampedArray(buf), w, h), rtl), ls = r.lines.map(l => ({ w: l.w, h: l.h, p: l.p, side: !!l.side, img: PREP.pgm(l) })); self.postMessage({ id, lines: ls, angle: r.angle, H: r.H }, ls.map(l => l.img.buffer)); }
  catch (err) { self.postMessage({ id, error: err.message }); }
};
