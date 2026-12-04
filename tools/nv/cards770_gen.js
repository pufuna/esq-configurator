/* «Платы расширения ESQ-770 — совместная установка»: перевод сводной таблицы производителя
   («ESQ-770 series expansion card» / «Dual expansion cards table», облако ESQ: Преобразователь частоты 770 /
   Сводная таблица по платам расширения (модели_совместная установка).pdf) в оформлении ТКП ESQ.

   Выполняется в браузере (tools/nv/build_cards770.js открывает пустую страницу сайта и вызывает window.buildCards770()):
   листы-заготовки — assets/upp/shell.pdf, шрифт — Inter (tkpfonts.js), фото плат — tools/nv/cards770/*.jpg.
   Координаты — pt от левого верхнего угла листа. */
(function () {
  'use strict';
  const PRO_STD = 'ESQ-770 PRO 0,75–4 кВт; ESQ-770 от 5,5 кВт';
  const CARDS = [   // [группа, назначение, модель для заказа, артикул ООО «Элком», установка одной платы, фото]
    ['A', 'Плата энкодера (TTL/HTL) + интерфейс CAN', 'SD6-PGCAN01C', '08.06.05.001199', PRO_STD, 'card1'],
    ['A', 'Плата энкодера (TTL/HTL) + вход датчика PTC', 'SD6-PG02B', '08.06.05.001200', PRO_STD, 'card2'],
    ['A', 'Плата энкодера (TTL/HTL) + выход деления частоты 1:1', 'SD6-PG03A', 'по запросу', PRO_STD, 'card3'],
    ['A', 'Плата расширения входов/выходов: 3 дискретных входа, 1 аналоговый вход, 2 релейных выхода', 'SD6-IO-01B', '08.06.05.001202', PRO_STD, 'card4'],
    ['B', 'Плата протокола Profinet', 'SD6-PN-01A', '08.06.05.001180', PRO_STD, 'card5'],
    ['B', 'Плата протокола Modbus TCP (с питанием +24 В)', 'SD6-TCP-01A', '08.06.05.001144', PRO_STD, 'card6'],
    ['B', 'Плата протокола Profibus DP, исполнение 1', 'SD6-DP-01C', 'по запросу', 'ESQ-770 от 7,5 кВт', 'card7'],
    ['B', 'Плата протокола Profibus DP, исполнение 2', 'SD6-DP-02A', '08.06.05.001193', PRO_STD, 'card8']];
  const A = ['Энкодер + CAN\nSD6-PGCAN01C', 'Энкодер + PTC\nSD6-PG02B', 'Энкодер + выход 1:1\nSD6-PG03A', '3 DI + 1 AI + 2 реле\nSD6-IO-01B'];
  const DUAL = {
    std: { title: '2. Совместная установка двух плат: ESQ-770 и ESQ-770 PRO', rows: [
      ['Profinet', 'SD6-PN-01A', PRO_STD], ['Modbus TCP', 'SD6-TCP-01A', PRO_STD],
      ['Profibus DP, исп. 1', 'SD6-DP-01C', 'ESQ-770 PRO 5,5–11 кВт; ESQ-770 от 15 кВт'],
      ['Profibus DP, исп. 2', 'SD6-DP-02A', 'в таблице производителя не указано — уточняйте']],
      pics: [['std_pn_1', 'Profinet + плата группы A (рис. 1)'], ['std_pn_2', 'Profinet + плата группы A (рис. 2)'], ['std_tcp_1', 'Modbus TCP + плата группы A (рис. 1)'],
        ['std_tcp_2', 'Modbus TCP + плата группы A (рис. 2)'], ['std_dp1_1', 'Profibus DP, исп. 1 + плата группы A']] },
    ip54: { title: '3. Совместная установка двух плат: ESQ F 770 (IP54)', rows: [
      ['Profinet', 'SD6-PN-01A', 'все мощности'], ['Modbus TCP', 'SD6-TCP-01A', 'все мощности'],
      ['Profibus DP, исп. 1', 'SD6-DP-01C', 'от 11 кВт'], ['Profibus DP, исп. 2', 'SD6-DP-02A', 'от 7,5 кВт']],
      pics: [['ip54_pn_1', 'Profinet + плата группы A (рис. 1)'], ['ip54_pn_2', 'Profinet + плата группы A (рис. 2)'], ['ip54_tcp_1', 'Modbus TCP + плата группы A'],
        ['ip54_dp1_1', 'Profibus DP, исп. 1 + плата группы A'], ['ip54_dp2_1', 'Profibus DP, исп. 2 + плата группы A']] }
  };

  window.buildCards770 = async function () {
    const { PDFDocument, PDFName, PDFArray, rgb, pushGraphicsState, popGraphicsState, concatTransformationMatrix } = window.PDFLib;
    const WHITE = rgb(1, 1, 1), DARK = rgb(35 / 255, 31 / 255, 33 / 255), TEAL = rgb(10 / 255, 105 / 255, 114 / 255),
      ORANGE = rgb(242 / 255, 105 / 255, 40 / 255), BAND = rgb(.0392, .412, .447), HEAD = rgb(212 / 255, 212 / 255, 212 / 255), PALE = rgb(.92, .955, .96);
    const TX0 = 58.6, TX1 = 554, BOT = 735;
    const get = u => fetch(u).then(r => { if (!r.ok) throw new Error('нет файла ' + u); return r.arrayBuffer(); });
    const [shellBuf, F] = await Promise.all([get('assets/upp/shell.pdf'), window.TkpFonts.load()]);
    const shell = await PDFDocument.load(shellBuf);
    const W = (t, f, z) => F[f].width(String(t), z);

    // план: обложка, лист с заголовком (платы), пустые листы по мере надобности, два листа совместной установки
    const doc = await PDFDocument.create();
    await window.TkpFonts.attach(F, doc);
    const pages = [], slots = new Map();
    const addPage = async kind => {
      const [p] = await doc.copyPages(shell, [{ cover: 0, titled: 4, plain: 5 }[kind]]);
      const c = p.node.get(PDFName.of('Contents'));
      if (c instanceof PDFArray) p.node.set(PDFName.of('Contents'), doc.context.obj(c.asArray().slice()));
      doc.addPage(p); pages.push(p);
      // маски: старое содержимое листа — между потоками pre/post (до того, как на лист что-то дописано)
      p.node.normalize(); const arr = p.node.Contents();
      const pre = doc.context.register(doc.context.stream(' ')), post = doc.context.register(doc.context.stream(' '));
      arr.insert(0, pre); arr.push(post); slots.set(p, { pre, post, zones: [] });
      return p;
    };
    const mask = (p, x0, y0, x1, y1) => slots.get(p).zones.push([x0, y0, x1, y1]);
    const applyMasks = () => {
      for (const [p, sl] of slots) {
        if (!sl.zones.length) continue;
        const H = p.getHeight(), Wd = p.getWidth(), n = v => +v.toFixed(2);
        let op = 'q\n'; for (const [x0, y0, x1, y1] of sl.zones) op += `0 0 ${n(Wd)} ${n(H)} re ${n(x0)} ${n(H - y1)} ${n(x1 - x0)} ${n(y1 - y0)} re W* n\n`;
        doc.context.assign(sl.pre, doc.context.stream(op)); doc.context.assign(sl.post, doc.context.stream('\nQ\n'));
      }
    };
    const put = (p, str, x, y, size, o = {}) => {
      str = String(str); if (!str) return 0;
      const f = o.f || 'L', w0 = W(str, f, size); let hs = 1; if (o.maxW && w0 > o.maxW) hs = o.maxW / w0;
      const w = w0 * hs, off = o.a === 'c' ? -w / 2 : o.a === 'r' ? -w : 0;
      p.pushOperators(pushGraphicsState(), concatTransformationMatrix(hs, 0, 0, 1, x + off, p.getHeight() - y));
      window.TkpFonts.draw(F, f, p, str, size, o.c || DARK);
      p.pushOperators(popGraphicsState());
      return w;
    };
    const wrap = (str, f, size, maxW) => String(str).split('\n').flatMap(line => {
      const out = []; let cur = '';
      for (const w of line.split(' ')) { const t = cur ? cur + ' ' + w : w; if (W(t, f, size) > maxW && cur) { out.push(cur); cur = w; } else cur = t; }
      out.push(cur); return out;
    });
    const para = (p, x0, x1, top, str, o = {}) => {
      const f = o.f || 'L', size = o.size || 9.6, lead = o.lead || size * 1.4, ind = o.indent || 0;
      const lines = []; let cur = [];
      for (const w of String(str).split(' ')) {
        const lim = x1 - x0 - (lines.length ? 0 : ind);
        if (cur.length && W(cur.concat(w).join(' '), f, size) > lim) { lines.push(cur); cur = [w]; } else cur.push(w);
      }
      lines.push(cur);
      let y = top + size * .95;
      lines.forEach((ln, k) => {
        const xs = x0 + (k ? 0 : ind);
        if (o.justify !== false && k < lines.length - 1 && ln.length > 1) {
          const ww = ln.reduce((a, w) => a + W(w, f, size), 0), gap = (x1 - xs - ww) / (ln.length - 1); let xx = xs;
          for (const w of ln) { put(p, w, xx, y, size, { f, c: o.c }); xx += W(w, f, size) + gap; }
        } else put(p, ln.join(' '), xs, y, size, { f, c: o.c });
        y += lead;
      });
      return y - lead + size * .3;
    };
    const line = (p, x0, y0, x1, y1, w = .6, c = DARK) => p.drawLine({ start: { x: x0, y: p.getHeight() - y0 }, end: { x: x1, y: p.getHeight() - y1 }, thickness: w, color: c });
    const img = {};
    const pic = async k => img[k] || (img[k] = await doc.embedJpg(await get('tools/nv/cards770/' + k + '.jpg')));
    const drawPic = async (p, k, x, y, w, h) => {                 // вписать фото в рамку w×h (по центру)
      const im = await pic(k), s = Math.min(w / im.width, h / im.height), iw = im.width * s, ih = im.height * s;
      p.drawImage(im, { x: x + (w - iw) / 2, y: p.getHeight() - y - (h + ih) / 2, width: iw, height: ih });
    };
    const HEADER = 'ПЛАТЫ РАСШИРЕНИЯ ESQ-770';
    const header = p => {                                        // в шапке вместо «Технико-коммерческое предложение» — название документа, номер листа
      mask(p, 170, 44, 562, 62);
      const sp = 2.1, z = 12.7, chars = [...HEADER], tw = chars.reduce((a, ch) => a + W(ch, 'R', z) + sp, -sp);
      let x = 512 - tw; for (const ch of chars) { put(p, ch, x, 57, z, { f: 'R', c: TEAL }); x += W(ch, 'R', z) + sp; }
      put(p, String(pages.indexOf(p)), 535, 57, 12.7, { f: 'R', c: TEAL });
    };
    const title = (p, str) => { mask(p, 52, 104, 562, 130.5); put(p, str, TX0, 122, 13, { f: 'S', c: ORANGE, maxW: TX1 - TX0 }); };

    /* ---------- обложка ---------- */
    const cv = await addPage('cover');
    mask(cv, 30, 545, 540, 630);
    put(cv, 'ПЛАТЫ РАСШИРЕНИЯ', 38.2, 578, 30, { f: 'S', c: ORANGE });
    put(cv, 'ESQ-770', 38.2, 617, 30, { f: 'S', c: ORANGE });
    mask(cv, 0, 712, 595.56, 768);
    cv.drawRectangle({ x: 1.44, y: cv.getHeight() - 768, width: 592.38, height: 56, color: BAND, borderWidth: 0 });
    cv.drawRectangle({ x: 36, y: cv.getHeight() - 708, width: 330, height: 26, color: BAND, borderWidth: 0 });
    put(cv, 'Совместная установка плат', 39.2, 699.8, 20, { f: 'R', c: WHITE });
    put(cv, 'ESQ-770 · ESQ-770 PRO · ESQ F 770 (IP54)', 38.6, 727.5, 15.5, { f: 'R', c: WHITE });
    put(cv, 'Перевод сводной таблицы производителя · ООО «Элком»', 37.6, 758.7, 11, { f: 'R', c: WHITE });
    try {
      const png = await doc.embedPng(await get('assets/nv/photo/770.png'));
      mask(cv, 20, 194.2, 279, 513.6);
      const k = Math.min(240 / png.width, 290 / png.height), w = png.width * k, h = png.height * k;
      cv.drawImage(png, { x: 149.5 - w / 2, y: cv.getHeight() - 354 - h / 2, width: w, height: h });
    } catch (e) { console.warn(e); }

    /* ---------- 1. платы расширения ---------- */
    let p = await addPage('titled'); header(p); title(p, '1. Платы расширения ESQ-770');
    let y = para(p, TX0, TX1, 136, 'К преобразователям частоты серии ESQ-770 (ESQ-770, ESQ-770 PRO, ESQ F 770 в исполнении IP54) подключаются платы расширения — для работы с энкодером двигателя, дополнительных входов и выходов и промышленных протоколов связи. Протокол Modbus RTU (RS-485) встроен в ПЧ и платы не требует.', { indent: 18 }) + 4;
    y = para(p, TX0, TX1, y, 'В ПЧ можно установить до двух плат одновременно: одну плату группы A (энкодер или входы/выходы) и одну плату группы B (протокол связи). Допустимые сочетания и мощности ПЧ — в разделах 2 и 3. В ESQ F 770 (IP54) платы устанавливаются в ПЧ любой мощности.', { indent: 18 }) + 10;
    const C = [TX0, TX0 + 24, TX0 + 168, TX0 + 262, TX0 + 382, TX1], FS = 8.4, PH = 112;
    const head = (pg, yy) => {
      pg.drawRectangle({ x: C[0], y: pg.getHeight() - yy - 26, width: C[5] - C[0], height: 26, color: HEAD, borderWidth: 0 });
      ['№', 'Назначение', 'Модель для заказа\nи артикул', 'Внешний вид', 'Установка одной платы\n(модели ПЧ)'].forEach((t, i) => {
        const L = t.split('\n'); L.forEach((s, j) => put(pg, s, (C[i] + C[i + 1]) / 2, yy + 13 - (L.length - 1) * 5 + j * 10 + 3, FS, { f: 'S', a: 'c' }));
      });
      line(pg, C[0], yy, C[5], yy); line(pg, C[0], yy + 26, C[5], yy + 26);
      return yy + 26;
    };
    let top = y; y = head(p, y);
    const vlines = (pg, y0, y1) => C.forEach(x => line(pg, x, y0, x, y1));
    for (let i = 0; i < CARDS.length; i++) {
      const [g, name, model, art, single, ph] = CARDS[i];
      if (y + PH > BOT) { vlines(p, top, y); p = await addPage('plain'); header(p); top = 96; y = head(p, top); }
      const mid = y + PH / 2;
      put(p, String(i + 1), (C[0] + C[1]) / 2, mid + 3, FS, { a: 'c' });
      const nl = wrap(name, 'L', FS, C[2] - C[1] - 10);
      put(p, 'Группа ' + g, C[1] + 5, mid - nl.length * 5.6 - 4, FS - .6, { f: 'S', c: TEAL });
      nl.forEach((t, j) => put(p, t, C[1] + 5, mid - nl.length * 5.6 + 9 + j * 11.2, FS));
      put(p, model, (C[2] + C[3]) / 2, mid - 2, FS, { f: 'S', a: 'c' });
      put(p, 'арт. ' + art, (C[2] + C[3]) / 2, mid + 10, FS - .6, { a: 'c', c: TEAL });
      await drawPic(p, ph, C[3] + 4, y + 4, C[4] - C[3] - 8, PH - 8);
      const sl = wrap(single.replace('; ', ';\n'), 'L', FS, C[5] - C[4] - 10);
      sl.forEach((t, j) => put(p, t, (C[4] + C[5]) / 2, mid - (sl.length - 1) * 5.6 + 3 + j * 11.2, FS, { a: 'c' }));
      y += PH; line(p, C[0], y, C[5], y);
    }
    vlines(p, top, y);

    /* ---------- 2, 3. совместная установка ---------- */
    for (const key of ['std', 'ip54']) {
      const D = DUAL[key];
      p = await addPage('titled'); header(p); title(p, D.title);
      y = para(p, TX0, TX1, 136, key === 'std'
        ? 'Таблица показывает, на какие ПЧ ESQ-770 и ESQ-770 PRO можно установить одновременно плату группы B (строки) и плату группы A (столбцы). Для любой из плат группы A условия одинаковые.'
        : 'Для исполнения ESQ F 770 (IP54): мощность ПЧ, начиная с которой плата группы B (строки) устанавливается вместе с платой группы A (столбцы).', { indent: 18 }) + 10;
      const K = [TX0, TX0 + 22, TX0 + 102, TX0 + 182, TX0 + 260, TX0 + 338, TX0 + 416];
      K[6] = TX1;
      const hh = 44, H = p.getHeight();
      p.drawRectangle({ x: K[0], y: H - y - hh, width: K[6] - K[0], height: hh, color: HEAD, borderWidth: 0 });
      put(p, '№', (K[0] + K[1]) / 2, y + hh / 2 + 3, FS, { f: 'S', a: 'c' });
      put(p, 'Плата B ↓   Плата A →', (K[1] + K[3]) / 2, y + hh / 2 + 3, FS, { f: 'S', a: 'c' });
      // столбцы A: 4 платы — K[3]..K[6] делится на 4; над ними — группы «энкодер» (3 платы) и «входы/выходы»
      const ax = [K[3], K[3] + (K[6] - K[3]) / 4, K[3] + (K[6] - K[3]) / 2, K[3] + 3 * (K[6] - K[3]) / 4, K[6]];
      put(p, 'Группа A: платы энкодера', (ax[0] + ax[3]) / 2, y + 11, FS - .6, { f: 'S', a: 'c', c: TEAL });
      put(p, 'входы/выходы', (ax[3] + ax[4]) / 2, y + 11, FS - .6, { f: 'S', a: 'c', c: TEAL });
      A.forEach((t, i) => t.split('\n').forEach((s, j) => put(p, s, (ax[i] + ax[i + 1]) / 2, y + 25 + j * 10, FS - 1, { a: 'c', f: j ? 'L' : 'S', maxW: ax[i + 1] - ax[i] - 4 })));
      const ty = y; line(p, K[0], y, K[6], y); y += hh; line(p, K[0], y, K[6], y);
      D.rows.forEach(([nm, md, cond], i) => {
        const L = wrap(cond.replace('; ', ';\n'), 'L', FS - .8, ax[1] - ax[0] - 6), h = Math.max(34, L.length * 10 + 12), mid = y + h / 2;
        put(p, String(i + 1), (K[0] + K[1]) / 2, mid + 3, FS, { a: 'c' });
        put(p, nm, K[1] + 5, mid - 2, FS, { f: 'S' }); put(p, md, K[1] + 5, mid + 9, FS - .6, { c: TEAL });
        for (let c = 0; c < 4; c++) L.forEach((t, j) => put(p, t, (ax[c] + ax[c + 1]) / 2, mid - (L.length - 1) * 5 + 3 + j * 10, FS - .8, { a: 'c' }));
        y += h; line(p, K[0], y, K[6], y);
      });
      [K[0], K[1], K[3], ax[3], K[6]].forEach(x => line(p, x, ty, x, y)); [ax[1], ax[2]].forEach(x => line(p, x, ty + 16, x, y));
      line(p, K[3], ty + 16, K[6], ty + 16);
      y += 8;
      if (key === 'std') y = para(p, TX0, TX1, y, 'Примечание. Для платы Profibus DP исполнения 2 (SD6-DP-02A) совместная установка с платой группы A в таблице производителя для ESQ-770 / ESQ-770 PRO не приводится; одна плата устанавливается на ESQ-770 PRO 0,75–4 кВт и ESQ-770 от 5,5 кВт.', { size: 8.4, c: TEAL, justify: false }) + 4;
      // фото компоновок
      y += 10; put(p, 'Примеры установки двух плат', TX0, y + 4, 11, { f: 'S', c: TEAL }); y += 14;
      const cols = 3, gw = (TX1 - TX0 - 2 * 10) / cols, gh = Math.min(150, (BOT - y - 2 * 16) / 2 - 6);
      for (let i = 0; i < D.pics.length; i++) {
        const [k, cap] = D.pics[i], cx = TX0 + (i % cols) * (gw + 10), cy = y + Math.floor(i / cols) * (gh + 22);
        p.drawRectangle({ x: cx, y: H - cy - gh, width: gw, height: gh, borderColor: TEAL, borderWidth: .6 });
        await drawPic(p, k, cx + 3, cy + 3, gw - 6, gh - 6);
        put(p, cap, cx + gw / 2, cy + gh + 11, 7.6, { a: 'c', maxW: gw });
      }
    }
    applyMasks();
    if (window.PdfScrub) await window.PdfScrub.scrub(doc);
    const bytes = await doc.save({ useObjectStreams: true });
    let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  };
})();
