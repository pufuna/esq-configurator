/* Спецификация НВ (ПЧ / УПП) в Excel: позиции, опции и прочее оборудование — с артикулами, количеством, ценой и суммой.
   Без библиотек: книга .xlsx собирается вручную (несжатый ZIP). Позиции — из списка «Несколько позиций в одном ТКП»
   (каждая по своему снимку формы, formstate.js), а если список пуст — текущая конфигурация. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const price = p => typeof p === 'number' ? p : parseFloat(String(p || '').replace(/\s/g, '').replace(',', '.')) || 0;

  /* ---------- состояния позиций ---------- */
  function states() {
    const list = window.getTkpModels ? window.getTkpModels() : [];
    if (!list.length) return [window.nvState()];
    const orig = window.FormStateSnapshot(), author = $('tkpAuthor').value;
    try {
      return list.map(md => {
        window.FormStateApply(md.cfg); $('tkpAuthor').value = author; $('tkpQty').value = md.qty;   // опции считаются на количество позиции
        const s = window.nvState();
        if (s.mark !== md.mark) throw new Error('конфигурация ' + md.mark + ' не восстановилась (получилось ' + s.mark + ') — удалите её из списка и добавьте заново');
        s.qty = md.qty; s.price = price(md.price);
        return s;
      });
    } finally { window.FormStateApply(orig); $('tkpAuthor').value = author; }
  }
  const split = name => { const m = /^(.*?)\. Арт\. ([^\s.]+(?:\.[^\s.]+)*)\.?(.*)$/.exec(name); return m ? [m[1] + (m[3] ? '.' + m[3] : ''), m[2]] : [name, '']; };

  /* ---------- строки спецификации ---------- */
  function rows() {
    const S = states(), extra = (window.getTkpExtras ? window.getTkpExtras() : []).filter(r => r.name), out = [];
    S.forEach(s => {
      out.push({ name: s.name, qty: s.qty, unit: 'шт', price: price(s.price), main: true });
      (s.optRows || []).forEach(r => out.push({ name: r.name, qty: r.qty, unit: r.unit || 'шт', price: price(r.price) }));
    });
    extra.forEach(r => out.push({ name: r.name, qty: r.qty, unit: r.unit || 'шт', price: price(r.price) }));
    return { S, rows: out.map(r => { const [n, a] = split(r.name); return Object.assign(r, { name: n, art: a }); }) };
  }

  /* ---------- XLSX ---------- */
  const X = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const col = i => String.fromCharCode(65 + i);
  function sheetXml(title, sub, rs) {
    const head = ['№', 'Наименование', 'Артикул', 'Кол-во', 'Ед.', 'Цена за ед., руб. с НДС', 'Сумма, руб. с НДС'];
    const cell = (r, c, v, st) => v === '' || v == null ? `<c r="${col(c)}${r}" s="${st}"/>`
      : typeof v === 'number' ? `<c r="${col(c)}${r}" s="${st}"><v>${v}</v></c>`
      : v.f ? `<c r="${col(c)}${r}" s="${st}"><f>${X(v.f)}</f></c>`
      : `<c r="${col(c)}${r}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${X(v)}</t></is></c>`;
    const L = [];
    L.push(`<row r="1">${cell(1, 0, title, 5)}</row>`, `<row r="2">${cell(2, 0, sub, 7)}</row>`);
    L.push(`<row r="4">${head.map((h, c) => cell(4, c, h, 1)).join('')}</row>`);
    rs.forEach((x, i) => {
      const r = i + 5;
      L.push(`<row r="${r}">` + [cell(r, 0, i + 1, 3), cell(r, 1, x.name, x.main ? 8 : 2), cell(r, 2, x.art, 3), cell(r, 3, x.qty, 3), cell(r, 4, x.unit, 3),
        cell(r, 5, x.price || '', 4), cell(r, 6, { f: `IF(F${r}="","",D${r}*F${r})` }, 4)].join('') + '</row>');
    });
    const t = rs.length + 5;
    L.push(`<row r="${t}">${cell(t, 0, '', 6)}${cell(t, 1, 'Итого', 6)}${[2, 3, 4, 5].map(c => cell(t, c, '', 6)).join('')}${cell(t, 6, { f: `SUM(G5:G${t - 1})` }, 9)}</row>`);
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
      '<sheetViews><sheetView workbookViewId="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      '<cols><col min="1" max="1" width="5" customWidth="1"/><col min="2" max="2" width="70" customWidth="1"/><col min="3" max="3" width="16" customWidth="1"/>' +
      '<col min="4" max="5" width="8" customWidth="1"/><col min="6" max="7" width="18" customWidth="1"/></cols>' +
      `<sheetData>${L.join('')}</sheetData><mergeCells count="2"><mergeCell ref="A1:G1"/><mergeCell ref="A2:G2"/></mergeCells>` +
      '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>';
  }
  const STYLES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts>' +
    '<fonts count="4"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font>' +
    '<font><b/><sz val="13"/><color rgb="FF125F72"/><name val="Arial"/></font><font><sz val="9"/><color rgb="FF667085"/><name val="Arial"/></font></fonts>' +
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
    '<fill><patternFill patternType="solid"><fgColor rgb="FFDCEDEF"/></patternFill></fill></fills>' +
    '<borders count="2"><border/><border><left style="thin"><color rgb="FF9DB6BB"/></left><right style="thin"><color rgb="FF9DB6BB"/></right>' +
    '<top style="thin"><color rgb="FF9DB6BB"/></top><bottom style="thin"><color rgb="FF9DB6BB"/></bottom></border></borders>' +
    '<cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="10">' +
    '<xf/>' +                                                                                                            // 0
    '<xf fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>' + // 1 шапка
    '<xf borderId="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' +                // 2 текст
    '<xf borderId="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>' +         // 3 по центру
    '<xf numFmtId="164" borderId="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>' + // 4 деньги
    '<xf fontId="2" applyFont="1"/>' +                                                                                   // 5 заголовок
    '<xf fontId="1" borderId="1" applyFont="1" applyBorder="1"/>' +                                                      // 6 итог
    '<xf fontId="3" applyFont="1"/>' +                                                                                   // 7 подзаголовок
    '<xf fontId="1" borderId="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' + // 8 основная позиция
    '<xf numFmtId="164" fontId="1" borderId="1" applyNumberFormat="1" applyFont="1" applyBorder="1"/>' +                 // 9 итог-деньги
    '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

  /* ---------- ZIP без сжатия ---------- */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
    const d = new Date(), dt = ((d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate()), tm = (d.getHours() << 11 | d.getMinutes() << 5 | (d.getSeconds() >> 1));
    files.forEach(([name, text]) => {
      const nb = enc.encode(name), data = enc.encode(text), crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, tm, 2], [12, dt, 2], [14, crc, 4], [18, data.length, 4], [22, data.length, 4], [26, nb.length, 2], [28, 0, 2]]
        .forEach(([o, v, n]) => n === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true));
      const c = new DataView(new ArrayBuffer(46));
      [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, tm, 2], [14, dt, 2], [16, crc, 4], [20, data.length, 4], [24, data.length, 4], [28, nb.length, 2],
        [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, off, 4]].forEach(([o, v, n]) => n === 4 ? c.setUint32(o, v, true) : c.setUint16(o, v, true));
      parts.push(new Uint8Array(h.buffer), nb, data); cen.push(new Uint8Array(c.buffer), nb);
      off += 30 + nb.length + data.length;
    });
    const size = cen.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22));
    [[0, 0x06054b50, 4], [8, files.length, 2], [10, files.length, 2], [12, size, 4], [16, off, 4]].forEach(([o, v, n]) => n === 4 ? e.setUint32(o, v, true) : e.setUint16(o, v, true));
    return new Blob(parts.concat(cen, [new Uint8Array(e.buffer)]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  function book(sheet) {
    return zip([
      ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets><sheet name="Спецификация" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="0" fullCalcOnLoad="1"/></workbook>'],
      ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', STYLES],
      ['xl/worksheets/sheet1.xml', sheet]
    ]);
  }

  window.specXlsxRows = rows;                                            // для тестов
  window.downloadSpecXlsx = function (ev) {
    if (ev) ev.preventDefault();
    try {
      const { S, rows: rs } = rows(), who = ($('tkpAuthor') || {}).value || '';
      const date = new Date().toLocaleDateString('ru-RU');
      const title = 'Спецификация: ' + S.map(s => s.mark).join('; ');
      const blob = book(sheetXml(title, 'Дата: ' + date + (who.trim() ? ' · Составитель: ' + who.trim() : '') + ' · ООО «Элком»', rs));
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = 'Spec_' + (S.length > 1 ? S[0].mark + '_i_eshche_' + (S.length - 1) : S[0].mark).replace(/А/g, 'A').replace(/[ /;]/g, '_') + '.xlsx';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (e) { console.error(e); alert('Не удалось сформировать спецификацию: ' + e.message); }
  };
})();
