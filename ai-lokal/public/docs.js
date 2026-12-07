/* Pembuat dokumen tanpa pustaka: DOCX, XLSX, PPTX (ZIP + OOXML) dan PDF.
   Masukan berupa Markdown sederhana yang ditulis model di blok kode ```docx / ```xlsx / ```pptx / ```pdf. */
const DOCS = (() => {
  const enc = new TextEncoder();
  const clean = s => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '');
  const X = s => clean(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  /* ---------- ZIP (tanpa kompresi) ---------- */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) {
    const parts = [], central = []; let off = 0;
    const d = new Date(), time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for (const [name, data] of files) {
      const nm = enc.encode(name), u = typeof data === 'string' ? enc.encode(data) : data, crc = crc32(u);
      const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, crc, true); h.setUint32(18, u.length, true); h.setUint32(22, u.length, true); h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
      const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true); c.setUint32(20, u.length, true); c.setUint32(24, u.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
      parts.push(new Uint8Array(h.buffer), nm, u); central.push(new Uint8Array(c.buffer), nm);
      off += 30 + nm.length + u.length;
    }
    const csize = central.reduce((a, b) => a + b.length, 0);
    const e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
    const all = [...parts, ...central, new Uint8Array(e.buffer)], out = new Uint8Array(off + csize + 22); let p = 0;
    for (const a of all) { out.set(a, p); p += a.length; }
    return out;
  }
  const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const CT = 'http://schemas.openxmlformats.org/package/2006/content-types';
  const PR = 'http://schemas.openxmlformats.org/package/2006/relationships';

  /* ---------- Parser Markdown ---------- */
  const LIre = /^(\s*)([-*+•]|\d+[.)])\s+(.*)$/;
  function parseMd(text) {
    const L = clean(text).replace(/\r/g, '').split('\n'), out = []; let i = 0;
    while (i < L.length) {
      const l = L[i], t = l.trim(); let m;
      if (!t) { i++; continue; }
      if ((m = t.match(/^(#{1,6})\s+(.*)$/))) { out.push({ t: 'h', l: Math.min(m[1].length, 3), text: m[2] }); i++; continue; }
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(t)) { out.push({ t: 'hr' }); i++; continue; }
      if (t.includes('|') && /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test((L[i + 1] || '').trim())) {
        const cells = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
        const rows = [cells(t)]; i += 2;
        while (i < L.length && L[i].includes('|') && L[i].trim()) rows.push(cells(L[i++]));
        out.push({ t: 'table', rows }); continue;
      }
      if (LIre.test(l)) {
        const ord = /^\s*\d/.test(l), items = [];
        while (i < L.length && LIre.test(L[i]) && (/^\s*\d/.test(L[i]) === ord || (L[i].match(/^\s*/)[0].length > 1))) { const mm = L[i].match(LIre); items.push({ lvl: Math.min(Math.floor(mm[1].replace(/\t/g, '  ').length / 2), 3), text: mm[3] }); i++; }
        out.push({ t: ord ? 'ol' : 'ul', items }); continue;
      }
      const p = []; while (i < L.length && L[i].trim() && !/^(#{1,6}\s|\s*([-*+•]|\d+[.)])\s+|-{3,}$)/.test(L[i].trim()) && !L[i].trim().startsWith('|')) p.push(L[i++].trim());
      if (!p.length) p.push(L[i++].trim());
      out.push({ t: 'p', text: p.join(' ') });
    }
    return out;
  }
  const runs = s => { const out = []; const re = /(\*\*[^*]+\*\*|__[^_]+__|\*[^*\s][^*]*\*|`[^`]+`)/g; let last = 0, m; s = clean(s);
    while ((m = re.exec(s))) { if (m.index > last) out.push({ t: s.slice(last, m.index) }); const x = m[0];
      if (x.startsWith('**') || x.startsWith('__')) out.push({ t: x.slice(2, -2), b: 1 }); else if (x.startsWith('`')) out.push({ t: x.slice(1, -1), c: 1 }); else out.push({ t: x.slice(1, -1), i: 1 });
      last = m.index + x.length; }
    if (last < s.length) out.push({ t: s.slice(last) }); return out; };
  const plain = s => runs(s).map(r => r.t).join('');

  /* ---------- DOCX ---------- */
  function docx(text) {
    const blocks = parseMd(text); let nums = '', numId = 3;
    const rpr = r => (r.b || r.i || r.c ? '<w:rPr>' + (r.c ? '<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New"/>' : '') + (r.b ? '<w:b/>' : '') + (r.i ? '<w:i/>' : '') + '</w:rPr>' : '');
    const run = (s, extra = {}) => runs(s).map(r => `<w:r>${rpr({ ...r, ...extra })}<w:t xml:space="preserve">${X(r.t)}</w:t></w:r>`).join('');
    const para = (s, style, numPr, extra) => `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${numPr || ''}</w:pPr>${run(s, extra)}</w:p>`;
    let body = '';
    for (const b of blocks) {
      if (b.t === 'h') body += para(b.text, 'Heading' + b.l);
      else if (b.t === 'p') body += para(b.text);
      else if (b.t === 'hr') body += '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="999999"/></w:pBdr></w:pPr></w:p>';
      else if (b.t === 'ul' || b.t === 'ol') {
        let id = 1; if (b.t === 'ol') { id = numId++; nums += `<w:num w:numId="${id}"><w:abstractNumId w:val="2"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride></w:num>`; }
        for (const it of b.items) body += para(it.text, 'ListParagraph', `<w:numPr><w:ilvl w:val="${it.lvl}"/><w:numId w:val="${id}"/></w:numPr>`);
      } else if (b.t === 'table') {
        const n = Math.max(...b.rows.map(r => r.length)), w = Math.floor(9026 / n);
        body += `<w:tbl><w:tblPr><w:tblW w:w="9026" w:type="dxa"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(k => `<w:${k} w:val="single" w:sz="4" w:space="0" w:color="999999"/>`).join('')}</w:tblBorders><w:tblCellMar><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${'<w:gridCol w:w="' + w + '"/>'.repeat(n)}</w:tblGrid>`;
        b.rows.forEach((r, ri) => { body += '<w:tr>' + Array.from({ length: n }, (_, c) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${ri === 0 ? '<w:shd w:val="clear" w:color="auto" w:fill="E8EEF0"/>' : ''}</w:tcPr><w:p>${run(r[c] ?? '', ri === 0 ? { b: 1 } : {})}</w:p></w:tc>`).join('') + '</w:tr>'; });
        body += '</w:tbl><w:p/>';
      }
    }
    if (!body) body = '<w:p/>';
    const doc = `${XML}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
    const hs = (n, sz, before) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="${before}" w:after="120"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:color w:val="0F5C66"/><w:sz w:val="${sz}"/></w:rPr></w:style>`;
    const styles = `${XML}<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Arial"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="id-ID"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${hs(1, 40, 360)}${hs(2, 32, 280)}${hs(3, 26, 220)}<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="60"/></w:pPr></w:style></w:styles>`;
    const lvl = (i, fmt, txt) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/><w:lvlText w:val="${txt}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 + i * 360}" w:hanging="360"/></w:pPr></w:lvl>`;
    const numbering = `${XML}<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${[0, 1, 2, 3].map(i => lvl(i, 'bullet', i % 2 ? '–' : '•')).join('')}</w:abstractNum><w:abstractNum w:abstractNumId="2"><w:multiLevelType w:val="hybridMultilevel"/>${[0, 1, 2, 3].map(i => lvl(i, i % 2 ? 'lowerLetter' : 'decimal', `%${i + 1}.`)).join('')}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num>${nums}</w:numbering>`;
    return zip([
      ['[Content_Types].xml', `${XML}<Types xmlns="${CT}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/></Types>`],
      ['_rels/.rels', `${XML}<Relationships xmlns="${PR}"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`],
      ['word/_rels/document.xml.rels', `${XML}<Relationships xmlns="${PR}"><Relationship Id="rId1" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${REL}/numbering" Target="numbering.xml"/></Relationships>`],
      ['word/document.xml', doc], ['word/styles.xml', styles], ['word/numbering.xml', numbering],
    ]);
  }

  /* ---------- XLSX ---------- */
  const colName = n => { let s = ''; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
  const csvSplit = l => { const out = []; let cur = '', q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (q) { if (ch === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === ',' || ch === '\t' || ch === ';') { out.push(cur.trim()); cur = ''; } else cur += ch; } out.push(cur.trim()); return out; };
  function parseSheets(text) {
    const sheets = []; let cur = null; const start = n => (cur = { name: n || 'Sheet' + (sheets.length + 1), rows: [] }, sheets.push(cur), cur);
    for (const raw of clean(text).replace(/\r/g, '').split('\n')) {
      const t = raw.trim(); let m;
      if (!t) continue;
      if ((m = t.match(/^#{1,6}\s+(.*)$/))) { start(plain(m[1])); continue; }
      if (/^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(t)) continue;
      (cur || start()).rows.push(t.includes('|') ? t.replace(/^\||\|$/g, '').split('|').map(c => plain(c.trim())) : csvSplit(t).map(plain));
    }
    return sheets.filter(s => s.rows.length);
  }
  function xlsx(text) {
    let sheets = parseSheets(text); if (!sheets.length) sheets = [{ name: 'Sheet1', rows: [['']] }];
    const used = new Set(), fixName = (n, i) => { let b = (n.replace(/[\[\]:*?\/\\]/g, ' ').trim() || 'Sheet' + (i + 1)).slice(0, 31), k = b, j = 2; while (used.has(k.toLowerCase())) k = b.slice(0, 28) + ' ' + j++; used.add(k.toLowerCase()); return k; };
    const names = sheets.map((s, i) => fixName(s.name, i));
    const cell = (v, r, c, head) => {
      const ref = colName(c) + (r + 1), st = head ? ' s="1"' : '';
      if (v === '' || v == null) return head ? `<c r="${ref}"${st}/>` : '';
      if (/^=/.test(v)) return `<c r="${ref}"${st}><f>${X(v.slice(1))}</f></c>`;
      if (!head && /^-?(0|[1-9]\d*)([.,]\d+)?$/.test(v) && v.length < 16) return `<c r="${ref}"><v>${v.replace(',', '.')}</v></c>`;
      return `<c r="${ref}"${st} t="inlineStr"><is><t xml:space="preserve">${X(v)}</t></is></c>`;
    };
    const sheetXml = s => {
      const n = Math.max(...s.rows.map(r => r.length)), head = s.rows.length > 1;
      const widths = Array.from({ length: n }, (_, c) => Math.min(60, Math.max(8, ...s.rows.map(r => String(r[c] ?? '').length + 2))));
      return `${XML}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"${head ? '' : ''}>${head ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' : ''}</sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${s.rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => cell(v, ri, ci, head && ri === 0)).join('')}</row>`).join('')}</sheetData></worksheet>`;
    };
    const styles = `${XML}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8EEF0"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs></styleSheet>`;
    return zip([
      ['[Content_Types].xml', `${XML}<Types xmlns="${CT}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
      ['_rels/.rels', `${XML}<Relationships xmlns="${PR}"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `${XML}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><sheets>${names.map((n, i) => `<sheet name="${X(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', `${XML}<Relationships xmlns="${PR}">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', styles], ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s)]),
    ]);
  }

  /* ---------- PPTX ---------- */
  function parseSlides(text) {
    return clean(text).replace(/\r/g, '').split(/^\s*-{3,}\s*$/m).map(chunk => {
      const blocks = parseMd(chunk); let title = '', lines = [];
      for (const b of blocks) {
        if (b.t === 'h' && !title) title = plain(b.text);
        else if (b.t === 'h') lines.push({ lvl: 0, text: plain(b.text), b: 1 });
        else if (b.t === 'p') lines.push({ lvl: 0, text: plain(b.text), np: 1 });
        else if (b.t === 'ul' || b.t === 'ol') b.items.forEach((it, i) => lines.push({ lvl: Math.min(it.lvl, 2), text: plain(it.text), num: b.t === 'ol' ? i + 1 : 0 }));
        else if (b.t === 'table') b.rows.forEach((r, i) => lines.push({ lvl: 0, text: r.map(plain).join('  |  '), b: i === 0, np: 1 }));
      }
      return { title, lines };
    }).filter(s => s.title || s.lines.length);
  }
  function pptx(text) {
    let slides = parseSlides(text); if (!slides.length) slides = [{ title: 'Presentasi', lines: [] }];
    const W = 12192000, H = 6858000, M = 685800;
    const tx = (t, sz, o = {}) => `<a:r><a:rPr lang="id-ID" sz="${sz}"${o.b ? ' b="1"' : ''} dirty="0"><a:solidFill><a:srgbClr val="${o.c || '1F2937'}"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr><a:t>${X(t)}</a:t></a:r>`;
    const shape = (id, name, x, y, w, h, paras, anchor = 't') => `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" rIns="0" anchor="${anchor}"><a:normAutofit/></a:bodyPr><a:lstStyle/>${paras}</p:txBody></p:sp>`;
    const slideXml = (s, idx) => {
      const only = idx === 0 && s.lines.length <= 2 && s.lines.every(l => l.np);
      let sp = '';
      if (only) {
        sp += shape(2, 'Judul', M, 2000000, W - 2 * M, 1300000, `<a:p><a:pPr algn="ctr"/>${tx(s.title || ' ', 4400, { b: 1, c: '0F5C66' })}</a:p>`, 'b');
        if (s.lines.length) sp += shape(3, 'Subjudul', M, 3500000, W - 2 * M, 1200000, s.lines.map(l => `<a:p><a:pPr algn="ctr"/>${tx(l.text, 2400, { c: '4B5563' })}</a:p>`).join(''));
      } else {
        if (s.title) sp += shape(2, 'Judul', M, 380000, W - 2 * M, 950000, `<a:p>${tx(s.title, 3200, { b: 1, c: '0F5C66' })}</a:p>`, 'ctr');
        sp += `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="4" name="Garis"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr><a:xfrm><a:off x="${M}" y="1380000"/><a:ext cx="${W - 2 * M}" cy="0"/></a:xfrm><a:prstGeom prst="line"><a:avLst/></a:prstGeom><a:ln w="19050"><a:solidFill><a:srgbClr val="0F7A87"/></a:solidFill></a:ln></p:spPr></p:cxnSp>`;
        const n = s.lines.length, sz = n > 12 ? 1400 : n > 9 ? 1600 : n > 6 ? 1800 : 2200;
        const paras = s.lines.map(l => {
          const ind = 285750 + l.lvl * 342900, bu = l.np ? '<a:buNone/>' : l.num ? '<a:buFont typeface="+mj-lt"/><a:buAutoNum type="arabicPeriod"/>' : `<a:buFont typeface="Arial"/><a:buChar char="${l.lvl ? '–' : '•'}"/>`;
          return `<a:p><a:pPr ${l.np ? 'marL="0" indent="0"' : `marL="${ind}" indent="-285750"`} lvl="${l.lvl}"><a:spcBef><a:spcPts val="${l.lvl ? 300 : 700}"/></a:spcBef>${bu}</a:pPr>${tx(l.text, sz - l.lvl * 200, { b: l.b })}</a:p>`;
        }).join('') || '<a:p><a:endParaRPr lang="id-ID"/></a:p>';
        sp += shape(3, 'Isi', M, 1600000, W - 2 * M, 4700000, paras);
      }
      sp += shape(9, 'Nomor', W - M - 800000, H - 520000, 800000, 300000, `<a:p><a:pPr algn="r"/>${tx(String(idx + 1), 1100, { c: '9CA3AF' })}</a:p>`);
      return `${XML}<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${REL}" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${sp}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
    };
    const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="' + REL + '" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
    const grp = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
    const clr = (n, v) => `<a:${n}><a:srgbClr val="${v}"/></a:${n}>`;
    const fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>', ln = '<a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>';
    const theme = `${XML}<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Open Mind"><a:themeElements><a:clrScheme name="OM">${clr('dk1', '1F2937')}${clr('lt1', 'FFFFFF')}${clr('dk2', '0F5C66')}${clr('lt2', 'F3F4F6')}${clr('accent1', '0F7A87')}${clr('accent2', 'D97706')}${clr('accent3', '059669')}${clr('accent4', '7C3AED')}${clr('accent5', 'DC2626')}${clr('accent6', '2563EB')}${clr('hlink', '0F7A87')}${clr('folHlink', '7C3AED')}</a:clrScheme><a:fontScheme name="OM"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="OM"><a:fillStyleLst>${fill}${fill}${fill}</a:fillStyleLst><a:lnStyleLst>${ln}${ln}${ln}</a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst>${fill}${fill}${fill}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
    const master = `${XML}<p:sldMaster ${NS}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree>${grp}</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`;
    const layout = `${XML}<p:sldLayout ${NS} type="blank" preserve="1"><p:cSld name="Kosong"><p:spTree>${grp}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;
    const rels = list => `${XML}<Relationships xmlns="${PR}">${list.map(([id, t, tg]) => `<Relationship Id="${id}" Type="${REL}/${t}" Target="${tg}"/>`).join('')}</Relationships>`;
    const pres = `${XML}<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${W}" cy="${H}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`;
    const ov = (p, t) => `<Override PartName="${p}" ContentType="application/vnd.openxmlformats-officedocument.${t}+xml"/>`;
    return zip([
      ['[Content_Types].xml', `${XML}<Types xmlns="${CT}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${ov('/ppt/presentation.xml', 'presentationml.presentation.main')}${ov('/ppt/slideMasters/slideMaster1.xml', 'presentationml.slideMaster')}${ov('/ppt/slideLayouts/slideLayout1.xml', 'presentationml.slideLayout')}${ov('/ppt/theme/theme1.xml', 'theme')}${slides.map((_, i) => ov(`/ppt/slides/slide${i + 1}.xml`, 'presentationml.slide')).join('')}</Types>`],
      ['_rels/.rels', rels([['rId1', 'officeDocument', 'ppt/presentation.xml']])],
      ['ppt/presentation.xml', pres],
      ['ppt/_rels/presentation.xml.rels', rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'theme', 'theme/theme1.xml'], ...slides.map((_, i) => [`rId${i + 3}`, 'slide', `slides/slide${i + 1}.xml`])])],
      ['ppt/slideMasters/slideMaster1.xml', master],
      ['ppt/slideMasters/_rels/slideMaster1.xml.rels', rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']])],
      ['ppt/slideLayouts/slideLayout1.xml', layout],
      ['ppt/slideLayouts/_rels/slideLayout1.xml.rels', rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']])],
      ['ppt/theme/theme1.xml', theme],
      ...slides.flatMap((s, i) => [[`ppt/slides/slide${i + 1}.xml`, slideXml(s, i)], [`ppt/slides/_rels/slide${i + 1}.xml.rels`, rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml']])]]),
    ]);
  }

  /* ---------- PDF (Helvetica, WinAnsi) ---------- */
  const HW = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
  const WIN = { '€': 0x80, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '™': 0x99, ' ': 0x20, '→': 0x2d, '←': 0x2d, '≥': 0x3e, '≤': 0x3c, '✓': 0x2a, '✔': 0x2a };
  const code = ch => { if (WIN[ch] != null) return WIN[ch]; const c = ch.charCodeAt(0); return c >= 32 && c <= 126 || c >= 160 && c <= 255 ? c : 63; };
  const cw = (c, bold) => (c >= 32 && c <= 126 ? HW[c - 32] : c === 0x95 ? 350 : c === 0x96 ? 556 : c === 0x97 ? 1000 : 556) * (bold ? 1.06 : 1);
  function pdf(text) {
    const blocks = parseMd(text), PW = 595, PH = 842, MX = 56, MT = 60, MB = 56, CWID = PW - 2 * MX;
    const pages = [[]]; let y = PH - MT;
    const hex = (s, bold) => { let h = '', w = 0; for (const ch of s) { const c = code(ch); h += c.toString(16).padStart(2, '0'); w += cw(c, bold); } return { h, w }; };
    const width = (s, size, bold) => hex(s, bold).w * size / 1000;
    const wrap = (s, size, bold, maxW) => { const out = []; let line = '';
      for (const word of plain(s).split(/\s+/).filter(Boolean)) {
        let w = word; while (width(w, size, bold) > maxW && w.length > 1) { let k = w.length - 1; while (k > 1 && width(w.slice(0, k), size, bold) > maxW) k--; if (line) { out.push(line); line = ''; } out.push(w.slice(0, k)); w = w.slice(k); }
        const t = line ? line + ' ' + w : w; if (width(t, size, bold) <= maxW) line = t; else { out.push(line); line = w; }
      } if (line || !out.length) out.push(line); return out; };
    const ensure = h => { if (y - h < MB) { pages.push([]); y = PH - MT; } };
    const put = (s, x, yy, size, bold, color = '0.1 0.1 0.1') => pages.at(-1).push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${color} rg ${x.toFixed(2)} ${yy.toFixed(2)} Td <${hex(s, bold).h}> Tj ET`);
    const line = (x1, y1, x2, y2, wd = .5, col = '0.6 0.6 0.6') => pages.at(-1).push(`${col} RG ${wd} w ${x1} ${y1} m ${x2} ${y2} l S`);
    for (const b of blocks) {
      if (b.t === 'h') { const size = [0, 20, 16, 13][b.l], ls = wrap(b.text, size, true, CWID); y -= b.l === 1 ? 6 : 10; ensure(ls.length * (size + 5) + 8); for (const l of ls) { y -= size + 3; put(l, MX, y, size, true, '0.06 0.36 0.4'); y -= 2; } y -= 4; }
      else if (b.t === 'p') { const ls = wrap(b.text, 11, false, CWID); for (const l of ls) { ensure(15); y -= 15; put(l, MX, y, 11, false); } y -= 6; }
      else if (b.t === 'hr') { ensure(14); y -= 8; line(MX, y, PW - MX, y); y -= 6; }
      else if (b.t === 'ul' || b.t === 'ol') { let n = 0; for (const it of b.items) { const ind = 14 + it.lvl * 16, mark = b.t === 'ol' ? `${++n}.` : it.lvl ? '-' : '•', ls = wrap(it.text, 11, false, CWID - ind - 14);
        ls.forEach((l, k) => { ensure(15); y -= 15; if (!k) put(mark, MX + ind - 2 + (b.t === 'ol' ? -4 : 0), y, 11, false); put(l, MX + ind + 14, y, 11, false); }); y -= 2; } y -= 5; }
      else if (b.t === 'table') {
        const n = Math.max(...b.rows.map(r => r.length)), pad = 4, size = 10;
        const need = Array.from({ length: n }, (_, c) => Math.max(...b.rows.map((r, ri) => width(plain(r[c] ?? ''), size, ri === 0))) + 2 * pad + 3);
        let cwids = need.slice(); const tot = cwids.reduce((a, b) => a + b, 0);
        if (tot > CWID) { const mins = Array.from({ length: n }, (_, c) => Math.min(need[c], 60)); const extra = CWID - mins.reduce((a, b) => a + b, 0), over = need.reduce((a, v, i) => a + v - mins[i], 0) || 1; cwids = need.map((v, i) => mins[i] + (v - mins[i]) * Math.max(extra, 0) / over); }
        b.rows.forEach((r, ri) => {
          const cells = Array.from({ length: n }, (_, c) => wrap(r[c] ?? '', size, ri === 0, cwids[c] - 2 * pad)), h = Math.max(...cells.map(c => c.length)) * 13 + 2 * pad;
          ensure(h); const top = y; let x = MX;
          if (ri === 0) pages.at(-1).push(`0.91 0.93 0.94 rg ${MX} ${(top - h).toFixed(2)} ${cwids.reduce((a, b) => a + b, 0).toFixed(2)} ${h.toFixed(2)} re f`);
          cells.forEach((ls, c) => { ls.forEach((l, k) => put(l, x + pad, top - pad - 10 - k * 13, size, ri === 0)); pages.at(-1).push(`0.6 0.6 0.6 RG 0.5 w ${x.toFixed(2)} ${(top - h).toFixed(2)} ${cwids[c].toFixed(2)} ${h.toFixed(2)} re S`); x += cwids[c]; });
          y -= h;
        }); y -= 10;
      }
    }
    pages.forEach((p, i) => p.push(`BT /F1 9 Tf 0.5 0.5 0.5 rg ${PW / 2 - 6} 30 Td <${hex(String(i + 1), false).h}> Tj ET`));
    const objs = []; const add = s => objs.push(s) && objs.length;
    add('<< /Type /Catalog /Pages 2 0 R >>'); add(`<< /Type /Pages /Kids [${pages.map((_, i) => `${6 + i * 2} 0 R`).join(' ')}] /Count ${pages.length} >>`);
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'); add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    pages.forEach((p, i) => { const c = p.join('\n'); add(`<< /Length ${c.length} >>\nstream\n${c}\nendstream`); add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${5 + i * 2} 0 R >>`); });
    let s = '%PDF-1.4\n', offs = [];
    objs.forEach((o, i) => { offs.push(s.length); s += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xr = s.length; s += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF`;
    const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 255; return out;
  }


  /* ---------- Kitab: Arab berharakat + terjemah per alinea (Word B5) ---------- */
  function kitab(items, meta = {}) {
    const AR = sz => `<w:rFonts w:ascii="Amiri" w:hAnsi="Amiri" w:eastAsia="Amiri" w:cs="Amiri"/><w:b/><w:bCs/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/><w:rtl/><w:lang w:bidi="ar-SA"/>`;
    const ARN = sz => `<w:rFonts w:ascii="Amiri" w:hAnsi="Amiri" w:eastAsia="Amiri" w:cs="Amiri"/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/><w:rtl/><w:lang w:bidi="ar-SA"/>`;
    const GE = (sz, extra = '') => `<w:rFonts w:ascii="Georgia" w:hAnsi="Georgia" w:cs="Georgia"/>${extra}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>`;
    const arP = (t, { sz = 24, style, jc = 'both', before = 0, after = 100, line = 384, pb = false, bold = true } = {}) =>
      `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${pb ? '<w:pageBreakBefore/>' : ''}<w:bidi/><w:spacing w:before="${before}" w:after="${after}" w:line="${line}" w:lineRule="auto"/><w:jc w:val="${jc}"/></w:pPr><w:r><w:rPr>${bold ? AR(sz) : ARN(sz)}</w:rPr><w:t xml:space="preserve">${X(t)}</w:t></w:r></w:p>`;
    const idP = (t, { bi = false, jc = 'both', after = 200, sz = 20 } = {}) => t ? `<w:p><w:pPr><w:spacing w:before="0" w:after="${after}" w:line="300" w:lineRule="auto"/><w:jc w:val="${jc}"/></w:pPr><w:r><w:rPr>${GE(sz, bi ? '<w:b/><w:i/>' : '')}<w:lang w:val="id-ID"/></w:rPr><w:t xml:space="preserve">${X(t)}</w:t></w:r></w:p>` : '';
    let body = '';
    if (meta.title || meta.titleId) {
      body += '<w:p><w:pPr><w:spacing w:before="3400" w:after="0"/></w:pPr></w:p>';
      if (meta.title) body += arP(meta.title, { sz: 44, jc: 'center', after: 300, line: 360 });
      if (meta.titleId) body += idP(meta.titleId, { bi: true, jc: 'center', after: 200, sz: 28 });
      body += idP(meta.note || 'Teks Arab berharakat dan terjemah Indonesia per alinea', { jc: 'center', after: 0, sz: 20 });
    }
    let first = !(meta.title || meta.titleId);
    for (const it of items) {
      const ar = clean(it.ar || it.src || ''), idn = clean(it.idn || '');
      if (!ar.trim() && !idn.trim()) continue;
      if (it.k === 'h1') { body += arP(ar, { sz: 32, style: 'Heading1', jc: 'center', pb: !first || !!(meta.title || meta.titleId), before: 0, after: 120, line: 360 }) + idP(idn, { bi: true, jc: 'center', after: 280 }); }
      else if (it.k === 'h2') { body += arP(ar, { sz: 26, style: 'Heading2', jc: 'center', before: 200, after: 80, line: 360 }) + idP(idn, { bi: true, jc: 'center', after: 220 }); }
      else if (it.k === 'fn') { body += arP(ar, { sz: 18, bold: false, line: 312, after: 60 }); }
      else { body += arP(ar, { sz: 24, after: 80 }) + idP(idn); }
      first = false;
    }
    if (!body) body = '<w:p/>';
    const sect = '<w:sectPr><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="9979" w:h="14173"/><w:pgMar w:top="1134" w:right="1021" w:bottom="1134" w:left="1247" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>';
    const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="' + REL + '"';
    const doc = `${XML}<w:document ${W}><w:body>${body}${sect}</w:body></w:document>`;
    const hs = (n, sz) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${sz}"/></w:rPr></w:style>`;
    const styles = `${XML}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr>${GE(20)}<w:lang w:val="id-ID" w:bidi="ar-SA"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${hs(1, 32)}${hs(2, 26)}</w:styles>`;
    const settings = `${XML}<w:settings ${W}><w:mirrorMargins/><w:defaultTabStop w:val="720"/></w:settings>`;
    const footer = `${XML}<w:ftr ${W}><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr>${GE(18)}</w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr>${GE(18)}</w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:rPr>${GE(18)}</w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr>${GE(18)}</w:rPr><w:t>1</w:t></w:r><w:r><w:rPr>${GE(18)}</w:rPr><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>`;
    const ov = (p, t) => `<Override PartName="${p}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${t}+xml"/>`;
    return zip([
      ['[Content_Types].xml', `${XML}<Types xmlns="${CT}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${ov('/word/document.xml', 'document.main')}${ov('/word/styles.xml', 'styles')}${ov('/word/settings.xml', 'settings')}${ov('/word/footer1.xml', 'footer')}</Types>`],
      ['_rels/.rels', `${XML}<Relationships xmlns="${PR}"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`],
      ['word/_rels/document.xml.rels', `${XML}<Relationships xmlns="${PR}"><Relationship Id="rId1" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${REL}/settings" Target="settings.xml"/><Relationship Id="rId3" Type="${REL}/footer" Target="footer1.xml"/></Relationships>`],
      ['word/document.xml', doc], ['word/styles.xml', styles], ['word/settings.xml', settings], ['word/footer1.xml', footer],
    ]);
  }
  /* Baca berkas ZIP (docx) di browser: kembalikan peta nama → teks XML. Memakai DecompressionStream bawaan browser. */
  async function unzipText(buf, wanted) {
    const u = new Uint8Array(buf), dv = new DataView(buf), out = {};
    let e = u.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('Bukan berkas ZIP/DOCX yang valid');
    const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
    for (let i = 0; i < n; i++) {
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true);
      const name = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nlen)); p += 46 + nlen + xlen + clen;
      if (!wanted.includes(name)) continue;
      const ds = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true), raw = u.subarray(ds, ds + csize);
      if (method === 0) out[name] = new TextDecoder().decode(raw);
      else if (method === 8) { const s = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')); out[name] = await new Response(s).text(); }
    }
    return out;
  }

  const TYPES = {
    docx: { fn: docx, mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', label: 'Word' },
    xlsx: { fn: xlsx, mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', label: 'Excel' },
    pptx: { fn: pptx, mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', label: 'PowerPoint' },
    pdf: { fn: pdf, mime: 'application/pdf', label: 'PDF' },
  };
  const ALIAS = { doc: 'docx', word: 'docx', excel: 'xlsx', xls: 'xlsx', csv: 'xlsx', ppt: 'pptx', powerpoint: 'pptx', slides: 'pptx' };
  const norm = t => { t = String(t || '').toLowerCase(); return TYPES[t] ? t : ALIAS[t] || ''; };
  const slug = s => (String(s || '').normalize('NFKD').replace(/[^\w\s.-]/g, '').trim().replace(/\s+/g, '-').replace(/\.(docx|xlsx|pptx|pdf)$/i, '').slice(0, 60)) || '';
  /* Dari info blok kode ("docx laporan-bulanan") dan isinya → {type, name, bytes, mime} */
  function build(lang, info, text) {
    const type = norm(lang); if (!type) return null;
    let name = slug((info || '').trim().split(/\s+/)[0]);
    if (!name) { const h = clean(text).match(/^#{1,3}\s+(.+)$/m); name = slug(h ? plain(h[1]) : '') || 'dokumen'; }
    return { type, name: name + '.' + type, bytes: TYPES[type].fn(text), mime: TYPES[type].mime };
  }
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  return { build, norm, TYPES, b64, parseMd, kitab, unzipText, zip };
})();
