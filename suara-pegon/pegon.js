/* Konverter Latin (Indonesia) -> Pegon, mengikuti kaidah skill pegon-indonesia
   (gaya Terjemah Imrithi). Hasil wajib ditashih musyrif. */
(function (root) {
  'use strict';

  // Kosakata baku + istilah Arab (ejaan Arab asli).
  var DICT = {
    'dan':'دان','jika':'جيكا','maka':'ماكا','atau':'أتاو','namun':'نامون','sedangkan':'سداڠكان',
    'ketika':'كتيكا','sebab':'سباب','karena':'كارنا','sebagai':'سباگائي','tidak':'تيداك',
    'boleh':'بوليه','mungkin':'موڠكين','harus':'هاروس','bisa':'بيسا','berarti':'برارتي',
    'contoh':'چونتوه','saja':'ساجا','kepada':'كفادا','bahasa':'باهاسا','itu':'إيتو','ini':'إيني',
    'ada':'أدا','masih':'ماسيه','mirip':'ميريڤ','menyimpang':'مۑيمڤاڠ','mati':'ماتي',
    'pasti':'ڤاستي','penanda':'ڤناندا','datang':'داتاڠ','terlihat':'ترليهات',
    'pengertian':'ڤڠرتييان','termasuk':'ترماسوك','yang':'ياڠ','dengan':'دڠان','pada':'ڤادا',
    'seperti':'سڤرتي','sebut':'سبوت','juga':'جوگا','menjadi':'منجادي','adalah':'أدالاه',
    'untuk':'أونتوك','oleh':'أوليه','akan':'أكان','dari':'داري','sini':'سيني','beda':'بيدا',
    'kata':'كاتا','tulisan':'توليسان','sambil':'سامبيل','tahu':'تاهو','satu':'ساتو','pilih':'ڤيليه',
    'minum':'مينوم','kira':'كيرا','bila':'بيلا','nyata':'ۑاتا','penyanyi':'ڤۑاۑي',
    'menyingkir':'مۑيڠكير','mencakup':'منچاكوڤ','mencakupnya':'منچاكوڤۑا','bentuk':'برنتوك',
    'walaupun':'والاؤڤون','selain':'سلائين','yaitu':'يائيتو','lain':'لائين','kalau':'كالاؤ',
    'engkau':'اڠكاؤ','mendahului':'منداهولوئي','hukum':'حكم','hukumnya':'حكمۑا',
    'makna':'معنا','maknanya':'معناۑا','masyhur':'مشهور','nun':'نون','sukun':'سكون',
    'allah':'الله','nabi':'نبي','muhammad':'محمد','islam':'إسلام','shalat':'صلاة','salat':'صلاة',
    'quran':'القرآن','alquran':'القرآن','al-quran':'القرآن','alhamdulillah':'الحمد لله',
    'assalamualaikum':'السلام عليكم','bismillah':'بسم الله','insyaallah':'إن شاء الله',
    'kepada':'كفادا','ke':'كي','di':'دي','nahwu':'نحو','fiil':'فعل','fail':'فاعل','mubtada':'مبتدأ'
  };

  // Awalan di- dipisah dari kata dasar (di jadikan -> دي جاديكان); kecuali kata utuh berikut.
  var DI_EXCEPT = {};
  ('dia diam dian diri dini dinas dingin dinding dikit direksi direktur dimensi diskusi disiplin ' +
   'dinamis dinamika diagnosa dialog diploma dilema dinar dirham disko diet dikte diare digit ' +
   'digital dibuk').split(' ').forEach(function (w) { DI_EXCEPT[w] = 1; });

  var CONS = {
    b:'ب', c:'چ', d:'د', f:'ف', g:'گ', h:'ه', j:'ج', k:'ك', l:'ل', m:'م', n:'ن', p:'ڤ',
    q:'ق', r:'ر', s:'س', t:'ت', v:'ۏ', w:'و', x:'كس', y:'ي', z:'ز'
  };
  var VOWELS = 'aiueo';

  function translit(w) {
    var out = '', flag = false, prevVowel = false, i = 0, n = w.length;
    while (i < n) {
      var c = w[i], two = w.substr(i, 2), three = w.substr(i, 3);
      if (three === 'ngg') { out += 'ڠگ'; i += 3; prevVowel = false; continue; }
      if (two === 'ng') { out += 'ڠ'; i += 2; prevVowel = false; continue; }
      if (two === 'ny') { out += 'ۑ'; i += 2; prevVowel = false; continue; }
      if (two === 'sy') { out += 'ش'; i += 2; prevVowel = false; flag = true; continue; }
      if (two === 'kh') { out += 'خ'; i += 2; prevVowel = false; flag = true; continue; }
      if (two === 'gh') { out += 'غ'; i += 2; prevVowel = false; flag = true; continue; }
      if (VOWELS.indexOf(c) >= 0) {
        if (i === 0) {                       // vokal awal kata
          if (c === 'a') out += 'أ';
          else if (c === 'i') out += 'إي';
          else if (c === 'e') { out += 'أ'; flag = true; }   // pepet di awal: tashih
          else out += 'أو';                  // u dan o
          prevVowel = c !== 'e';
        } else if (c === 'e') {              // pepet tidak ditulis
          prevVowel = false;
        } else {
          if (c === 'a') out += 'ا';
          else if (c === 'i') out += prevVowel ? 'ئي' : 'ي';
          else out += prevVowel ? 'ؤ' : 'و';
          prevVowel = true;
        }
        i++; continue;
      }
      if (CONS[c]) {
        out += CONS[c];
        if ('fqzvx'.indexOf(c) >= 0) flag = true;   // serapan: cek ejaan Arab
        prevVowel = false; i++; continue;
      }
      if (c === "'" || c === '’') { out += 'ء'; i++; prevVowel = false; continue; }
      out += c; i++;
    }
    return { text: out, flag: flag };
  }

  function convertWord(raw) {
    var w = raw.toLowerCase();
    if (DICT[w]) return { text: DICT[w], flag: false };
    if (w.indexOf('-') > 0) {                 // reduplikasi: kira-kira
      var parts = w.split('-'), flag = false;
      var t = parts.map(function (p) { var r = convertWord(p); flag = flag || r.flag; return r.text; });
      return { text: t.join('-'), flag: flag };
    }
    if (w.length > 4 && w.indexOf('di') === 0 && !DI_EXCEPT[w]) {
      var r = convertWord(w.slice(2));
      return { text: 'دي ' + r.text, flag: r.flag };
    }
    return translit(w);
  }

  var DIGITS = '٠١٢٣٤٥٦٧٨٩';
  var PUNCT = { ',':'،', '?':'؟', ';':'؛' };

  // Mengembalikan array token {t: teks pegon, flag: bool}.
  function convert(text) {
    var re = /[A-Za-z]+(?:[-'’][A-Za-z]+)*|\d+|\s+|[^\sA-Za-z\d]/g, m, out = [];
    while ((m = re.exec(text))) {
      var s = m[0];
      if (/^[A-Za-z]/.test(s)) { var r = convertWord(s); out.push({ t: r.text, flag: r.flag }); }
      else if (/^\d/.test(s)) out.push({ t: s.replace(/\d/g, function (d) { return DIGITS[d]; }), flag: false });
      else out.push({ t: PUNCT[s] || s, flag: false });
    }
    return out;
  }

  var api = { convert: convert, convertWord: convertWord };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Pegon = api;
})(typeof self !== 'undefined' ? self : this);
