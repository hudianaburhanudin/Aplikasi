/* Mesin bantu nahwu-sharaf: perkiraan otomatis berbasis harakat + i'rab terkurasi.
   Hasil perkiraan selalu ditandai "(kemungkinan)". Untuk i'rab yang pasti, pakai data
   terkurasi (CURATED) atau tombol "Analisis Claude" di aplikasi. */
(function (G) {
  "use strict";
  const HK = /[ً-ْٰـۖ-ۭ]/g;          // harakat, syaddah, sukun, tatwil, tanda mushaf
  const strip = s => s.replace(HK, "");
  const skel = s => strip(s).replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
    .replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/ء/g, "").replace(/[^ء-ي]/g, "");
  const fkey = s => strip(s).replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي");
  // urutan kanonik: syaddah SEBELUM harakat vokal (sumber data bisa berurutan terbalik)
  const canon = s => s.replace(/([\u064B-\u0650])\u0651/g, "\u0651$1");

  const L = "[\\u0621-\\u064A]", D = "[\\u064B-\\u0652]*";
  const FATHA = "َ", DAMMA = "ُ", KASRA = "ِ", SUKUN = "ْ", SHADDA = "ّ";

  /* ---- harakat huruf terakhir: u,a,i (dhammah/fathah/kasrah) un,an,in (tanwin) s (sukun) n (tanpa) ---- */
  function endMark(c) {
    c = c.replace(/ـ/g, "");
    const m = c.match(/([ء-ي])([ً-ْ]*)$/);
    if (!m) return "n";
    const d = m[2];
    if (d.includes("ً")) return "an";
    if (d.includes("ٌ")) return "un";
    if (d.includes("ٍ")) return "in";
    if (d.includes(DAMMA)) return "u";
    if (d.includes(FATHA)) return "a";
    if (d.includes(KASRA)) return "i";
    if (d.includes(SUKUN)) return "s";
    if (m[1] === "ا") {                                   // كَثِيرًا : tanwin fathah sebelum alif
      const m2 = c.slice(0, m.index).match(/[ء-ي]([ً-ْ]*)$/);
      if (m2 && m2[1].includes("ً")) return "an";
    }
    return "n";
  }
  const MARK_NAME = { u: "dhammah", a: "fathah", i: "kasrah", un: "dhammatain", an: "fathatain", in: "kasratain", s: "sukun", n: "tanpa harakat" };
  const caseOf = m => ({ u: "r", un: "r", a: "n", an: "n", i: "j", in: "j" }[m] || "-");
  const CASE_TXT = { r: "marfu' dengan dhammah", n: "manshub dengan fathah", j: "majrur dengan kasrah" };

  /* ---- kamus huruf & isim mabni: [kunci|kunci, jenis, i'rab, tipe, kedudukan, regex-harakat?] ---- */
  const R = x => new RegExp(x);
  const F = [
    ["ان|لكن|كان", "harf nawasikh (inna wa akhawatuha)", "mabni 'ala fathah", "inna", "menashabkan isim, merafa'kan khabar", R("ن" + SHADDA)],
    ["ليت|لعل", "harf nawasikh (inna wa akhawatuha)", "mabni 'ala fathah", "inna", "menashabkan isim, merafa'kan khabar"],
    ["من", "harf jar", "mabni 'ala sukun", "jar", "harf jar", /^مِ/],
    ["عن|مذ|منذ", "harf jar", "mabni 'ala sukun", "jar", "harf jar"],
    ["الي|علي|في|رب|خلا|عدا|حاشا", "harf jar", "mabni", "jar", "harf jar"],
    ["حتي", "harf jar / 'athaf / ghayah", "mabni", "jar", "harf jar (ghayah)"],
    ["و", "harf 'athaf", "mabni 'ala fathah", "conj", "harf 'athaf / isti'naf"],
    ["ف", "harf 'athaf", "mabni 'ala fathah", "conj", "harf 'athaf / rabth"],
    ["ثم", "harf 'athaf", "mabni 'ala fathah", "conj", "harf 'athaf (tartib & tarakhi)"],
    ["او|ام|بل|لكن", "harf 'athaf", "mabni 'ala sukun", "conj", "harf 'athaf / istidrak"],
    ["ان", "harf mashdari wa nashab", "mabni 'ala sukun", "nashab", "harf nashab: fi'il sesudahnya manshub", R("^[أا]" + FATHA + "ن")],
    ["ان", "harf syarat (in)", "mabni 'ala sukun", "jazm", "adat syarat jazim", R("^[إا]" + KASRA + "ن")],
    ["لن", "harf nashab", "mabni 'ala sukun", "nashab", "harf nashab"],
    ["كي|اذن", "harf nashab", "mabni", "nashab", "harf nashab"],
    ["لم", "harf jazm & nafi", "mabni 'ala sukun", "jazm", "harf jazm: fi'il sesudahnya majzum", R("^ل" + FATHA + "م" + SUKUN)],
    ["لما", "zharaf (lammā) / harf jazm", "mabni 'ala sukun", "zharaf", "zharaf bermakna حين / harf jazm", R("^ل" + FATHA + "م" + SHADDA)],
    ["كان|يكون|ليس|اصبح|امسي|صار|ظل|يصير|تكون|يكن", "fi'il naqish (kāna wa akhawatuha)", "", "kana", "merafa'kan isim, menashabkan khabar"],
    ["هذا|هذه|ذلك|تلك|هؤلاء|اولئك|هذان|هاتان|ذلكم", "isim isyarah", "mabni", "isyarah", "isim isyarah"],
    ["الذي|التي|الذين|اللاتي|اللذان|اللتان|اللائي", "isim maushul", "mabni", "maushul", "isim maushul; kalimat sesudahnya adalah shilah"],
    ["ما", "mā (nafi / maushul / mashdariyah / syarat)", "mabni 'ala sukun", "ma", "makna tergantung konteks"],
    ["من", "man (maushul / syarat / istifham)", "mabni 'ala sukun", "ma", "isim mabni; makna tergantung konteks", /^مَ/],
    ["هو|هي|هم|هن|هما|انت|انتم|انتما|انا|نحن|انتن", "dhamir munfashil", "mabni", "dhamir", "dhamir rafa'"],
    ["اذا|متي|اين|حيث|كلما|كيف|اينما|حيثما", "zharaf / isim syarat-istifham", "mabni", "zharaf", "zharaf (mahal nashab)"],
    ["بعد|قبل|عند|بين|تحت|فوق|مع|امام|وراء|دون|لدي|حين|يوم|خلف|حول|مثل|نحو|قدر", "zharaf / isim yang menjadi mudhaf", "manshub bila tanpa ال", "zharafn", "sesudahnya mudhaf ilaih (majrur)"],
    ["اي", "harf tafsir (أَيْ)", "mabni 'ala sukun", "misc", "harf tafsir: 'yaitu'", R("^[أا]" + FATHA + "ي")],
    ["لا", "lā (nafi / nahi / nafyul-jins)", "mabni 'ala sukun", "misc", "harf"],
    ["الا", "harf istitsna / hashr", "mabni 'ala sukun", "misc", "adat istitsna"],
    ["انما", "adat hashr", "mabni", "misc", "adat hashr"],
    ["هل", "harf istifham", "mabni 'ala sukun", "misc", "harf istifham"],
    ["ا", "harf istifham", "mabni", "misc", "harf istifham"],
    ["قد", "harf (tahqiq / taqlil)", "mabni 'ala sukun", "misc", "harf"],
    ["سوف|س", "harf istiqbal", "mabni", "misc", "harf"],
    ["اما", "harf syarat & tafshil", "mabni", "misc", "harf syarat: jawabnya diawali fā'"],
    ["لو", "harf syarat ghairu jazim", "mabni 'ala sukun", "misc", "harf syarat"],
    ["غير|سوي|كل|بعض|جميع", "isim yang menjadi mudhaf", "i'rab menurut posisi", "mudhaf", "biasanya mudhaf (sesudahnya mudhaf ilaih)"],
  ];
  const FMAP = {};
  F.forEach(e => e[0].split("|").forEach(k => { (FMAP[fkey(k)] = FMAP[fkey(k)] || []).push(e); }));
  function lookupFunc(rest) {
    const es = FMAP[fkey(rest)];
    if (!es) return null;
    for (const e of es) if (!e[5] || e[5].test(rest)) return e;
    return null;
  }

  /* ---- pola jamak taksir ---- */
  const BROKEN = [
    [new RegExp("^[أا]" + FATHA + L + SUKUN + L + FATHA + "ا" + L + D + "$"), "أَفْعَال", false],
    [new RegExp("^[أا]" + FATHA + L + SUKUN + L + KASRA + L + SHADDA + FATHA + "ة" + D + "$"), "أَفْعِلَة", false],
    [new RegExp("^[أا]" + FATHA + L + KASRA + L + SHADDA + FATHA + "ة" + D + "$"), "أَفْعِلَة", false],
    [new RegExp("^[أا]" + FATHA + L + SUKUN + L + KASRA + L + FATHA + "اءُ?" + D + "$"), "أَفْعِلَاء", true],
    [new RegExp("^" + L + DAMMA + L + FATHA + L + FATHA + "اءُ?" + D + "$"), "فُعَلَاء", true],
    [new RegExp("^" + L + DAMMA + L + DAMMA + "و" + L + D + "$"), "فُعُول", false],
    [new RegExp("^م" + FATHA + L + FATHA + "ا" + L + KASRA + "(?:ي" + L + ")?" + D + "$"), "مَفَاعِل", true],
    [new RegExp("^" + L + FATHA + L + FATHA + "ا" + L + KASRA + L + D + "$"), "فَوَاعِل", true],
  ];
  function broken(w) {
    const t = w.replace(/ـ/g, "");
    for (const [re, name, gm] of BROKEN) if (re.test(t)) return { name, gm };
    return null;
  }

  /* ---- awalan: وَ/فَ + بِ/لِ/كَ + ال ---- */
  const hasAl = s => /^[اٱ]ل/.test(strip(s)) && strip(s).length > 3 && /^[اٱ]ْ?ل/.test(s.replace(/^[ً-ْ]/, ""));
  const lamCut = s => s.replace(/^[اٱ]ْ?لّ?/, "");
  const SUFFIX = /(هُمَا|هُمْ|هُنَّ|هِمْ|هِنَّ|هَا|هُ|هِ|كُمْ|كَ|كِ|نَا)$/;
  function looksMudhari(r) {
    return /^[يتنأ][َُ]/.test(r) && !/ة[ً-ْ]*$/.test(r) && strip(r).length >= 3 &&
      !/[ً-ٍ]/.test(r) && !hasAl(r) && !broken(r) &&
      !new RegExp("^ت" + FATHA + L + SUKUN + L + KASRA + "ي" + L + D + "$").test(r) &&            // تَفْعِيل
      (r[0] === "ي" || !/ا/.test(strip(r).slice(1)));
  }
  function looksMadhi(r) {
    const t = r.replace(/\u0640/g, "");
    if (strip(t).length < 3 || hasAl(t) || /[\u064B-\u064D]/.test(t)) return false;
    const T = x => new RegExp(x).test(t);
    return T("^" + L + "[" + FATHA + DAMMA + "]" + L + SHADDA + "?[" + FATHA + KASRA + "]" + L + SHADDA + "?" + FATHA + "$") ||   // فَعَلَ فَعِلَ فُعِلَ فَعَّلَ
      T("^" + L + FATHA + "ا" + L + FATHA + "$") ||                                              // قَالَ
      T("^" + L + FATHA + "ا" + L + FATHA + L + FATHA + "$") ||                                  // قَاتَلَ
      T("^[أإ]" + FATHA + L + SUKUN + L + FATHA + L + FATHA + "$") ||                            // أَوْجَبَ
      T("^[تن]" + FATHA + L + FATHA + L + SHADDA + "?" + FATHA + L + FATHA + "$") ||             // تَقَدَّمَ تَوَضَّأَ
      T("^" + L + "[" + FATHA + DAMMA + "]" + L + FATHA + "تْ$") ||                              // فَعَلَتْ
      (T("^ا" + L + "(?:" + SUKUN + "|" + SHADDA + ")[\\u0621-\\u064A\\u064B-\\u0652]+" + FATHA + "$") && !hasAl(t)); // اسْتَطْرَدَ انْفَعَلَ اتَّفَقَ
  }
  const JARPRON = /^(مِنْ|عَنْ|فِي|إِلَيْ|عَلَيْ|مَعَ|بِ|لَ|لِ)(هَا|هُ|هِ|هُمْ|هِمْ|هُنَّ|هِنَّ|هُمَا|هِمَا|كَ|كِ|كُمْ|نَا|ي)$/;
  function peel(w) {
    let rest = w, conj = null, prep = null;
    let m = rest.match(/^([وف])َ(.+)$/);
    if (m) {
      const r = m[2];
      const ok = !new RegExp("^" + L + SUKUN).test(r) && !/^ا/.test(r) &&
        (lookupFunc(r) || hasAl(r) || looksMudhari(r) || looksMadhi(r) ||
          (/^[بلك][َِ]/.test(r) && (hasAl(r.slice(2)) || r.length <= 5 || /[ٍِ]$/.test(r))));
      if (ok) { conj = m[1]; rest = r; }
    }
    m = rest.match(/^([بلك])([َِ])(.+)$/);
    if (m && !lookupFunc(rest) && !(m[2] === FATHA && m[1] !== "ك" && !hasAl(m[3]) && !lookupFunc(m[3]))) {
      const r = m[3];
      if (hasAl(r) || (m[1] !== "ك" && (lookupFunc(r) || (/^[هك]/.test(r) && strip(r).length <= 4))) ||
        (m[2] === KASRA && m[1] !== "ك" && strip(r).length >= 2 && /[ٍِ]$/.test(r) &&
          !new RegExp("^" + L + SUKUN).test(r) && !looksMadhi(rest) && !looksMudhari(rest))) {
        prep = m[1]; rest = r;
      }
    }
    return { conj, prep, rest };
  }

  /* ---- sifat isim dari bentuk kata ---- */
  function nounInfo(rs) {
    const al = hasAl(rs), body = al ? lamCut(rs) : rs;
    const mk = endMark(rs);
    let jenis = "isim mufrad", irab = "", c = caseOf(mk);
    let pron = null;
    const sm = rs.match(SUFFIX);
    if (sm && strip(rs).length > strip(sm[0]).length + 1 && !al) pron = sm[1];
    const base = pron ? rs.slice(0, rs.length - sm[0].length) : rs;
    const bmk = pron ? endMark(base) : mk;
    if (pron) c = caseOf(bmk);
    const b = base.replace(/^[اٱ]ْ?لّ?/, "");
    let bp;
    const stemLen = strip(b).length - 2;
    const SINGULAR_AN = /^(?:انسان|زمان|مكان|لسان|ميزان|بنيان|عدوان|نقصان|ايمان|احسان|سلطان|شيطان|رمضان|عمران|نسيان|حيوان|ديوان|بطلان|ضمان|امكان|عنوان|برهان|اذان|قران|ختان|عثمان|مروان|جنان)$/;
    if ((bp = broken(b)) && !/ة[\u064B-\u0652]*$/.test(b)) {
      jenis = "isim jamak taksir (pola " + bp.name + ")";
      if (bp.gm && !al && !pron && (bmk === "a" || bmk === "u")) { irab = bmk === "u" ? "marfu' dengan dhammah" : "majrur dengan fathah (mamnu' minash-sharf)"; if (bmk === "a") c = "j"; }
    }
    else if (/وُنَ$/.test(base)) { jenis = "jamak mudzakkar salim"; irab = "marfu' dengan waw"; c = "r"; }
    else if (/(?:يِنَ|يْنَ)$/.test(base) && stemLen >= 3) { jenis = "jamak mudzakkar salim"; irab = "manshub/majrur dengan ya'"; c = "j"; }
    else if (/انِ$/.test(base) && stemLen >= 3 && !SINGULAR_AN.test(skel(b))) { jenis = "mutsanna"; irab = "marfu' dengan alif"; c = "r"; }
    else if (/يْنِ$/.test(base) && stemLen >= 3) { jenis = "mutsanna"; irab = "manshub/majrur dengan ya'"; c = "j"; }
    else if (/ات[ٌٍُِ]$|ات[ًَ]?$/.test(base) && strip(base).length > 4 && !/(?:حياه|صلاه|زكاه|ذات|ثبات|نجاه|ميقات|مات|فات|اوقات|ابيات)$/.test(skel(b))) { jenis = "jamak mu'annats salim"; irab = c === "r" ? "marfu' dengan dhammah" : c === "n" ? "manshub dengan kasrah (ganti fathah)" : "majrur dengan kasrah"; }
    else if (/ة[\u064B-\u0652]*$/.test(base)) jenis = "isim mufrad mu'annats";
    else if (new RegExp("^" + L + FATHA + "ا" + L + KASRA + L + D + "$").test(b)) jenis = "isim fa'il (فَاعِل) — isim mufrad";
    else if (new RegExp("^مَ" + L + SUKUN + L + "ُو" + L + D + "$").test(b)) jenis = "isim maf'ul (مَفْعُول) — isim mufrad";
    else if (new RegExp("^مُ" + L + "[" + FATHA + SUKUN + "]" + L + SHADDA + "?" + KASRA + L + D + "$").test(b)) jenis = "isim fa'il (مُفْعِل/مُفَعِّل) — isim mufrad";
    else if (new RegExp("^تَ" + L + SUKUN + L + KASRA + "ي" + L + D + "$").test(b)) jenis = "isim mashdar (تَفْعِيل)";
    else if (new RegExp("^إِ" + L + SUKUN + L + "َا" + L + D + "$").test(b)) jenis = "isim mashdar (إِفْعَال)";
    if (!irab) {
      irab = CASE_TXT[c] || (mk === "n" ? "mabni / tanda i'rab taqdiri" : "mabni");
      if (c !== "-" && /[ً-ٍ]/.test(base)) irab += " (tanwin)";
    }
    return { jenis, irab, c: c === "j?" ? "j" : c, al, pron, mk, tanwin: /[ً-ٍ]/.test(rs) };
  }

  /* ---- analisis satu kalimat (perkiraan) ---- */
  function analyze(words) {
    const out = [];
    const S = { jar: false, zhr: false, nashab: false, jazm: false, kana: 0, inna: 0, expect: null, verb: null, nominal: true, mubtada: false, khabar: false, lastNoun: false, lastCase: "-", lastAl: false };
    for (const wd of words) {
      const core = canon(wd.core);
      const { conj, prep, rest } = peel(core);
      const r = { jenis: "", irab: "", kdd: "", src: "~" };
      const notes = [];
      // huruf jar + dhamir muttashil dalam satu kata: مِنْهَا فِيهِ عَلَيْهِ لَهُ بِهِ
      const jp = (conj ? core.slice(2) : core).match(JARPRON);
      if (jp) {
        if (conj) notes.push((conj === "و" ? "وَ" : "فَ") + " = harf 'athaf");
        r.jenis = "harf jar + dhamir muttashil (" + jp[2] + ")"; r.irab = "harf jar mabni; dhamir mabni, mahal jar";
        r.kdd = "jar-majrur (berta'alluq dengan fi'il / isim sebelumnya)";
        S.lastNoun = false; S.jar = false;
        if (notes.length) r.jenis += "  [" + notes.join("; ") + "]";
        out.push(r); continue;
      }
      if (conj) notes.push((conj === "و" ? "وَ" : "فَ") + " = harf 'athaf");
      const fe = !prep ? lookupFunc(rest) : null;
      if (fe) {
        r.jenis = fe[1]; r.irab = fe[2]; r.kdd = fe[4];
        const t = fe[3];
        if (t === "jar") S.jar = true;
        else if (t === "inna") { S.inna = 1; }
        else if (t === "kana") { S.kana = 1; S.nominal = false; r.kdd = "fi'il nawasikh: merafa'kan isim, menashabkan khabar"; }
        else if (t === "nashab") S.nashab = true;
        else if (t === "jazm") S.jazm = true;
        else if (t === "zharafn" || t === "mudhaf") { S.zhr = true; if (t === "zharafn") r.irab = (endMark(rest) === "a" ? "manshub dengan fathah" : r.irab); }
        else if (t === "dhamir" && S.nominal) { r.kdd = "mubtada' (kemungkinan)"; S.nominal = false; S.mubtada = true; }
        else if (t === "isyarah" && S.nominal) { r.kdd = "mubtada' (kemungkinan)"; S.nominal = false; S.mubtada = true; }
        S.lastNoun = false;
      } else if (!prep && looksMudhari(rest)) {
        const mk = endMark(rest);
        const pass = /^[يتنأ]ُ/.test(rest) && new RegExp(FATHA + L + SHADDA + "?[" + DAMMA + FATHA + SUKUN + "]$").test(rest);
        r.jenis = "fi'il mudhari'" + (pass ? " mabni lil-majhul" : "") + " (kemungkinan)";
        r.irab = S.jazm || mk === "s" ? "majzum dengan sukun" : S.nashab || mk === "a" ? "manshub dengan fathah" : mk === "u" ? "marfu' dengan dhammah" : "i'rab menurut akhir kata";
        r.kdd = "fi'il" + (S.nashab ? " (setelah harf nashab)" : S.jazm ? " (setelah harf jazm)" : "");
        Object.assign(S, { verb: pass ? "p" : "a", expect: "fail", nashab: false, jazm: false, nominal: false, lastNoun: false });
      } else if (!prep && looksMadhi(rest)) {
        const pass = new RegExp("^" + L + DAMMA + L + KASRA).test(rest);
        r.jenis = "fi'il madhi" + (pass ? " mabni lil-majhul" : "") + " (kemungkinan)";
        r.irab = /تْ$/.test(rest) ? "mabni 'ala fathah (+ ta' ta'nits sakinah)" : "mabni 'ala fathah";
        r.kdd = "fi'il madhi";
        Object.assign(S, { verb: pass ? "p" : "a", expect: "fail", nominal: false, lastNoun: false });
      } else {
        const n = nounInfo(rest);
        r.jenis = n.jenis; r.irab = n.irab;
        if (prep) notes.push((prep === "ب" ? "بِ" : prep === "ك" ? "كَ" : "لِ") + " = harf jar");
        if (n.pron) notes.push("akhiran " + n.pron + " = dhamir muttashil");
        const c = n.c;
        if (prep || S.jar) { r.kdd = "isim majrur bi-harf jar (jar-majrur)"; S.jar = false; }
        else if (S.zhr && c === "j") { r.kdd = "mudhaf ilaih"; S.zhr = false; }
        else if (c === "j") r.kdd = S.lastNoun ? "mudhaf ilaih / na'at (kemungkinan)" : "majrur";
        else if (c === "r") {
          if (S.expect === "fail") { r.kdd = (S.verb === "p" ? "naib fa'il" : "fa'il") + " (kemungkinan)"; S.expect = "maful"; }
          else if (S.kana === 1) { r.kdd = "isim kāna (kemungkinan)"; S.kana = 2; }
          else if (S.inna === 2) { r.kdd = "khabar inna (kemungkinan)"; S.inna = 0; }
          else if (S.nominal) { r.kdd = "mubtada' (kemungkinan)"; S.nominal = false; S.mubtada = true; }
          else if (S.mubtada && !S.khabar && !(S.lastNoun && S.lastCase === "r")) { r.kdd = "khabar (kemungkinan)"; S.khabar = true; }
          else if (S.lastNoun && S.lastCase === "r") r.kdd = n.al && S.lastAl ? "na'at / badal / ma'thuf (kemungkinan)" : "khabar / mudhaf ilaih-nya / ma'thuf (lihat konteks)";
          else r.kdd = "marfu' — khabar / fa'il / ma'thuf (lihat konteks)";
        } else if (c === "n") {
          if (S.inna === 1) { r.kdd = "isim inna (kemungkinan)"; S.inna = 2; }
          else if (S.kana === 2) { r.kdd = "khabar kāna (kemungkinan)"; S.kana = 0; }
          else if (S.expect === "maful") r.kdd = n.tanwin ? "maf'ul bih / hal / tamyiz (lihat makna)" : "maf'ul bih (kemungkinan)";
          else r.kdd = n.tanwin ? "manshub — hal / tamyiz / maf'ul muthlaq (lihat makna)" : "manshub — maf'ul / zharaf (lihat konteks)";
        } else r.kdd = "mabni — lihat konteks";
        S.lastNoun = true; S.lastCase = c; S.lastAl = n.al;
        if (conj && !r.kdd) r.kdd = "ma'thuf";
      }
      if (S.inna === 1 && !fe) { /* tunggu isim inna */ }
      if (notes.length) r.jenis += "  [" + notes.join("; ") + "]";
      if (!r.jenis) r.jenis = "kata";
      out.push(r);
    }
    return out;
  }

  /* ---- I'RAB TERKURASI (ditulis & diperiksa manual) ----
     kunci "kitab:fasal:paragraf" → [jenis, i'rab, kedudukan] urut dari kata pertama paragraf. */
  const CURATED = {
    "1:1:0": [
      ["huruf 'athaf/isti'naf (وَ) + zharaf syarat (لَمَّا)", "mabni; لَمَّا mabni 'ala sukun, mahal nashab", "zharaf bermakna حِينَ; jawabnya اسْتَطْرَدَ"],
      ["fi'il madhi naqish (kāna)", "mabni 'ala fathah", "merafa'kan isim, menashabkan khabar"],
      ["isim mufrad, ma'rifah dengan ال", "marfu' dengan dhammah", "isim kāna"],
      ["isim mufrad, nakirah", "manshub dengan fathatain", "khabar kāna"],
      ["lām = harf jar + isim mufrad", "الطَّهَارَةِ majrur dengan kasrah", "jar-majrur, berta'alluq dengan sifat mahdzuf bagi آلَةً"],
      ["fi'il madhi (istif'āl)", "mabni 'ala fathah", "fi'il; jumlahnya menjadi jawab لَمَّا"],
      ["isim fa'il (dari صَنَّفَ), ma'rifah dengan ال", "marfu' dengan dhammah", "fa'il bagi اسْتَطْرَدَ"],
      ["lām = harf jar + isim jamak taksir (mufrad: نَوْعٌ)", "أَنْوَاعِ majrur dengan kasrah", "jar-majrur berta'alluq dengan اسْتَطْرَدَ; sekaligus mudhaf"],
      ["isim jamak taksir (mufrad: مَاءٌ), ma'rifah dengan ال", "majrur dengan kasrah", "mudhaf ilaih"],
      ["fā' = harf 'athaf + fi'il madhi (ajwaf)", "mabni 'ala fathah", "ma'thuf pada اسْتَطْرَدَ; fa'ilnya dhamir mustatir هُوَ"],
      ["isim jamak taksir (mufrad: مَاءٌ), ma'rifah dengan ال", "marfu' dengan dhammah", "mubtada' (matan)"],
      ["isim maushul (mufrad mu'annats)", "mabni 'ala sukun, mahal rafa'", "na'at bagi الْمِيَاهُ"],
      ["fi'il mudhari' (ajwaf)", "marfu' dengan dhammah", "fi'il; fa'ilnya التَّطْهِيرُ; jumlahnya adalah shilah maushul"],
      ["harf tafsir", "mabni 'ala sukun, tanpa mahal i'rab", "menafsirkan يَجُوزُ"],
      ["fi'il mudhari' (mudha'af)", "marfu' dengan dhammah", "fi'il penafsir bagi يَجُوزُ"],
      ["isim mashdar (mufrad), ma'rifah dengan ال", "marfu' dengan dhammah", "fa'il bagi يَجُوزُ"],
      ["bā' = harf jar + dhamir muttashil هَا", "هَا mabni 'ala sukun, mahal jar", "jar-majrur berta'alluq dengan التَّطْهِيرُ; dhamir kembali ke الْمِيَاهُ"],
      ["isim mufrad (bilangan), nakirah", "marfu' dengan dhammah", "khabar bagi الْمِيَاهُ; sekaligus mudhaf"],
      ["isim jamak taksir (mufrad: مَاءٌ), nakirah", "majrur dengan kasratain", "mudhaf ilaih"],
    ],
  };

  function wasl(core) {
    const { prep, rest } = peel(canon(core));
    const fe = !prep && lookupFunc(rest);
    return !!(fe && /sukun/.test(fe[2]));
  }
  G.NAHWU = { wasl, HK, canon, strip, skel, endMark, caseOf, MARK_NAME, analyze, CURATED, hasAl, peel };
})(typeof window !== "undefined" ? window : globalThis);
