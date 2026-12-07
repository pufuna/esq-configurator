/* Генератор ТКП для конфигураторов низковольтного оборудования ESQ: преобразователи частоты (nv_pch.html)
   и устройства плавного пуска (nv_upp.html). Оформление — как у ТКП на высоковольтные ПЧ и УПП.

   Листы берутся из assets/upp/shell.pdf: 0 обложка, 1 письмо, 2 содержание, 3 предложение, 4 лист с заголовком, 5 пустой лист,
   6 лист-чертёж с рамкой и штампом, 7 «Наши клиенты». Схемы подключения и габаритные чертежи вырезаются (вектором)
   из листов каталога ESQ — assets/nv/cat.pdf (tools/nv/build_assets.py). Данные комплектации — window.nvState() страницы.
   Текст — шрифтом Inter (tkpfonts.js). Ненужное содержимое листов-заготовок вырезается отсечением (маски).

   Координаты — pt от левого верхнего угла листа «как его видит человек». */
(function () {
  'use strict';
  let gen = null;
  window.downloadTKP = async function (ev, fmt) {
    if (!gen) {
      try { await window.loadPdfLib(); } catch (e) { if (ev && ev.preventDefault) ev.preventDefault(); alert('Не удалось сформировать ТКП: ' + e.message); return; }
      gen = init();
    }
    return gen(ev, fmt);
  };

  function init() {
  const { PDFDocument, PDFName, PDFArray, rgb, pushGraphicsState, popGraphicsState, concatTransformationMatrix, rectangle, clipEvenOdd, endPath } = window.PDFLib;
  const WHITE = rgb(1, 1, 1), DARK = rgb(35 / 255, 31 / 255, 33 / 255), TEAL = rgb(10 / 255, 105 / 255, 114 / 255),
    ORANGE = rgb(242 / 255, 105 / 255, 40 / 255), LINE = rgb(12 / 255, 106 / 255, 115 / 255), BAND = rgb(.0392, .412, .447),
    HEAD = rgb(212 / 255, 212 / 255, 212 / 255), TEAL5 = rgb(3 / 255, 91 / 255, 110 / 255), OR5 = rgb(243 / 255, 95 / 255, 39 / 255),
    PALE = rgb(.92, .955, .96);
  const money = x => { const [a, b] = x.toFixed(2).replace(/\.00$/, '').split('.'); return a.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (b ? ',' + b : ''); };
  const SH = { cover: 0, letter: 1, contents: 2, offer: 3, titled: 4, plain: 5, frame: 6, clients: 7 };
  const FR = { x0: 45.5, x1: 567, top: 82.5, bot: 741.5 }, TX0 = 58.6, TX1 = 554;

  /* Маски: старое содержимое листа обёрнуто в отсечение «страница минус зоны» */
  function prepareMasks(doc, pages) {
    const slots = new Map();
    const slot = p => {
      if (slots.has(p)) return slots.get(p);
      p.node.normalize();
      const arr = p.node.Contents();
      const pre = doc.context.register(doc.context.stream(' ')), post = doc.context.register(doc.context.stream(' '));
      arr.insert(0, pre); arr.push(post);
      const sl = { p, pre, post, zones: [] }; slots.set(p, sl); return sl;
    };
    pages.forEach(slot);
    return {
      add(p, x0, y0, x1, y1) { slot(p).zones.push([x0, y0, x1, y1]); },
      apply() {
        for (const sl of slots.values()) {
          if (!sl.zones.length) continue;
          const W = sl.p.getWidth(), H = sl.p.getHeight(), r = sl.p.getRotation().angle, n = v => +v.toFixed(2);
          let op = 'q\n';
          for (const [x0, y0, x1, y1] of sl.zones) {
            const [a, b, c, d] = r === 90 ? [y0, x0, y1, x1] : [x0, H - y1, x1, H - y0];
            op += `0 0 ${n(W)} ${n(H)} re ${n(a)} ${n(b)} ${n(c - a)} ${n(d - b)} re W* n\n`;
          }
          doc.context.assign(sl.pre, doc.context.stream(op));
          doc.context.assign(sl.post, doc.context.stream('\nQ\n'));
        }
      }
    };
  }

  const months = n => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? 'месяц' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'месяца' : 'месяцев');
  const warranty = s => 'Гарантийный срок на ' + (s.kind === 'upp' ? 'устройство плавного пуска' : 'преобразователь частоты') + ' составляет ' + months(s.warrantyMonths || 24) +
    ' с даты продажи при условии соблюдения Покупателем правил монтажа и эксплуатации изделия, изложенных в руководстве по эксплуатации. ' +
    'Информация о ценах, содержащихся в данном документе, является конфиденциальной и действительна только при заказе оборудования и услуг. ' +
    'Данное предложение носит информационный характер и не является публичной офертой (согласно ст. 435 ГК РФ).';
  const offerRows = s => s.rowsAll || [{ name: s.name, qty: s.qty, unit: 'шт', price: s.price }].concat(s.optRows || [], s.extra || []);   // rowsAll — ТКП на несколько позиций
  const offerTotal = rows => {
    const allPriced = rows.every(r => r.price > 0), sum = rows.reduce((a, r) => a + (r.price || 0) * r.qty, 0);
    return 'Всего позиций: ' + rows.length + ', на сумму ' + (allPriced ? money(sum) : '______________') + ' рублей, включая НДС 22 %';
  };

  /* запись в реестр выданных ТКП (registry.js; на сайте без реестра — ничего не делает) */
  function registry(s, rows, fmt) {
    if (!window.TkpRegistry) return;
    const priced = rows.every(r => r.price > 0);
    window.TkpRegistry.add({ product: s.kind === 'upp' ? 'НВ УПП' : 'НВ ПЧ', model: s.title, mark: s.mark, kv: s.kv, P: +s.P, I: +s.I, who: s.who, qty: s.qty, price: s.price || 0,
      total: priced ? rows.reduce((a, r) => a + r.price * r.qty, 0) : 0,
      extra: rows.slice(1).map(r => ({ name: r.name, qty: r.qty, unit: r.unit, price: r.price })), fmt, link: window.TkpRegistry.link() });
  }

  /* Стр. 3: таблица предложения — шапка из шаблона, строки (изделие + опции + доп. оборудование), итог и гарантия. Не помещается — кегль меньше. */
  function drawOfferTable(p, s, put, wrap, para) {
    const H = p.getHeight(), X = [60.3, 97.2, 341.3, 404.5, 537.3], TOP = 146.1, BOTTOM = 735;
    const rows = offerRows(s), total = offerTotal(rows), WARR = warranty(s);
    const vline = (x, y0, y1, w) => p.drawRectangle({ x, y: H - y1, width: w, height: y1 - y0, color: TEAL, borderWidth: 0 });
    const hline = y => p.drawRectangle({ x: X[0], y: H - y - .95, width: X[4] + .9 - X[0], height: .95, color: TEAL, borderWidth: 0 });
    const layout = (size, dry) => {
      const lead = size * 1.28, pad = size * .75;
      let y = TOP;
      rows.forEach((r, i) => {
        const L = wrap(r.name, 'L', size, X[2] - X[1] - 10), h = Math.max(L.length * lead + 2 * pad, size * (i ? 2.4 : 3.2));
        if (!dry) {
          L.forEach((t, j) => put(p, t, X[1] + 5, y + pad + size * .82 + j * lead, size));
          const mid = y + h / 2 + size * .36;
          put(p, String(i + 1), (X[0] + X[1]) / 2 + 1, mid, size, { a: 'c' });
          put(p, r.qty + ' ' + (r.unit || 'шт'), (X[2] + X[3]) / 2 + .5, mid, size, { a: 'c', maxW: X[3] - X[2] - 6 });
          if (r.price) put(p, money(r.price), (X[3] + X[4]) / 2 + .5, mid, size, { a: 'c', maxW: X[4] - X[3] - 8 });
          hline(y + h);
        }
        y += h;
      });
      if (!dry) { vline(X[0], TOP, y + .95, 2.1); [X[1], X[2], X[3]].forEach(x => vline(x, TOP, y + .95, 1.05)); vline(X[4], TOP, y + .95, .9); }
      y += 27.4;
      if (!dry) put(p, total, 58.6, y, Math.min(10.6, size + 1));
      y += 11.9;
      return para(dry ? null : p, 58.6, 537, y, WARR, { size: Math.min(9.6, size), lead: Math.min(9.6, size) * 1.6 });
    };
    let size = 9.6;
    while (size > 6.4 && layout(size, true) > BOTTOM) size -= .2;
    layout(size, false);
  }

  /* Дополнительная комплектация (описание): опции и доп. оборудование из таблицы предложения */
  const extrasList = s => (s.optRows || []).concat(s.extra || []).map(r => [r.name.replace(/\. Арт\..*$/, ''), r.qty > 1 ? ' — ' + r.qty + ' ' + (r.unit || 'шт') + '.' : '.']);

  /* ================= Описание ================= */
  function descBlocks(s) {
    const what = s.kind === 'upp' ? 'Устройства плавного пуска' : 'Преобразователи частоты';
    const B = [{ paras: [s.lead + (s.load ? ' Тип нагрузки: ' + s.load.replace(/^./, c => c.toLowerCase()) + '.' : '')] },
      { paras: [what + ' серии ' + s.title + ' выпускаются в диапазоне: ' + s.range + '.'] },
      { head: 'Преимущества серии ' + s.title + ':', bullets: s.advantages }];
    const ex = extrasList(s);
    if (ex.length) B.push({ head: 'Дополнительная комплектация в данном предложении:', teal: true, bullets: ex });
    return B;
  }
  function drawDescription(p, s, para, put, W) {
    const X0 = 56, X1 = 548, TOP = 133, BOTTOM = 728, blocks = descBlocks(s);
    const layout = (size, dry) => {
      const lead = size * 1.37, o = { size, lead }, gap = size * .45, P = dry ? null : p;
      const bullet = (b, y, c) => {
        if (P) put(P, '•', X0 + 4, y + size * .95, size, { c: c || DARK });
        if (!Array.isArray(b)) return para(P, X0 + 15, X1, y, b, { ...o, justify: false });
        const [head, rest] = b, avail = X1 - X0 - 15;
        if (W(head, 'S', size) + W(rest, 'L', size) > avail) {          // длинное название (резистор, опции) — переносим по словам
          const lines = []; let cur = '';
          for (const w of head.split(' ')) { const t = cur ? cur + ' ' + w : w; if (cur && W(t, 'S', size) > avail) { lines.push(cur); cur = w; } else cur = t; }
          lines.push(cur);
          const lw = W(lines[lines.length - 1], 'S', size), restFits = lw + W(rest, 'L', size) <= avail;
          lines.forEach((ln, k) => { if (P) put(P, ln, X0 + 15, y + size * .95 + k * lead, size, { f: 'S' }); });
          let yy = y + (lines.length - 1) * lead;
          if (restFits) { if (P) put(P, rest, X0 + 15 + lw, yy + size * .95, size); }
          else { yy += lead; if (P) put(P, rest.replace(/^ — /, ''), X0 + 15, yy + size * .95, size); }
          return yy + size * 1.25;
        }
        const hw = W(head, 'S', size);
        if (P) put(P, head, X0 + 15, y + size * .95, size, { f: 'S' });
        if (rest === '.') { if (P) put(P, '.', X0 + 15 + hw, y + size * .95, size); return y + size * 1.25; }
        const glue = /^ /.test(rest) ? W(' ', 'L', size) : 0;
        return para(P, X0 + 15, X1, y, rest.replace(/^ /, ''), { ...o, indent: hw + glue, justify: false });
      };
      let y = TOP;
      for (const b of blocks) {
        if (b.head) { y += gap; if (P) put(P, b.head, X0 + 22, y + size * .95, size, { f: 'S', c: b.teal ? TEAL : DARK }); y += lead + 1; }
        for (const t of b.paras || []) y = para(P, X0, X1, y, t, { ...o, indent: 22 }) + gap;
        for (const t of b.bullets || []) y = bullet(t, y, b.teal ? TEAL : null) + size * .3;
      }
      return y;
    };
    let size = 10;
    while (size > 7 && layout(size, true) > BOTTOM) size -= .1;
    layout(size, false);
  }

  /* ================= Таблица (шапка серым), выделенная строка — hl ================= */
  function grid(p, put, wrap, y, cols, head, body, o = {}) {
    const H = p.getHeight(), FS = o.fs || 8.4, LH = FS * 1.26, PAD = o.pad || 3.6;
    const line = (x0, y0, x1, y1) => p.drawLine({ start: { x: x0, y: H - y0 }, end: { x: x1, y: H - y1 }, thickness: .6, color: DARK });
    const hh = 16, top = y, X0 = cols[0], X1 = cols[cols.length - 1];
    p.drawRectangle({ x: X0, y: H - y - hh, width: X1 - X0, height: hh, color: HEAD, borderWidth: 0 });
    head.forEach((t, i) => put(p, t, (cols[i] + cols[i + 1]) / 2, y + hh / 2 + FS * .36, FS, { f: 'S', a: 'c', maxW: cols[i + 1] - cols[i] - 4 }));
    line(X0, y, X1, y); y += hh; line(X0, y, X1, y);
    body.forEach((r, ri) => {
      const L = r.map((t, i) => wrap(t || '—', 'L', FS, cols[i + 1] - cols[i] - 2 * PAD)), n = Math.max(...L.map(l => l.length)), h = n * LH + 2 * PAD - 1;
      if (o.hl === ri) p.drawRectangle({ x: X0, y: H - y - h, width: X1 - X0, height: h, color: PALE, borderWidth: 0 });
      L.forEach((ls, i) => {
        const ty = y + PAD + FS * .82 + (n - ls.length) * LH / 2, left = (o.left || []).includes(i);
        ls.forEach((t, j) => put(p, t, left ? cols[i] + PAD : (cols[i] + cols[i + 1]) / 2, ty + j * LH, FS, { f: o.hl === ri ? 'S' : 'L', a: left ? 'l' : 'c' }));
      });
      y += h; line(X0, y, X1, y);
    });
    cols.forEach(cx => line(cx, top, cx, y));
    return y;
  }
  const gridH = (wrap, cols, body, o = {}) => {                 // высота таблицы без рисования
    const FS = o.fs || 8.4, LH = FS * 1.26, PAD = o.pad || 3.6;
    return 16 + body.reduce((a, r) => a + Math.max(...r.map((t, i) => wrap(t || '—', 'L', FS, cols[i + 1] - cols[i] - 2 * PAD).length)) * LH + 2 * PAD - 1, 0);
  };

  /* ================= Расшифровка обозначения ================= */
  function drawDecode(p, s, put, W, wrap, y0) {
    const H = p.getHeight(), X0 = 58, X1 = 554;
    const seg = []; s.decode.forEach((d, i) => { seg.push([d[0], i + 1]); if (s.decodeSep[i]) seg.push([s.decodeSep[i]]); });
    const fw = (t, z) => W(t, 'S', z), gap = .3;
    const w1 = seg.reduce((a, [t]) => a + fw(t, 1), 0) + gap * (seg.length - 1);
    const z = Math.min(26, (X1 - X0 - 4) / w1), base = y0 + 40;
    let x = X0 + ((X1 - X0) - w1 * z) / 2, k = 0;
    for (const [t, n] of seg) {
      const w = fw(t, z);
      if (!n) { put(p, t, x, base, z, { f: 'S' }); x += w + gap * z; continue; }
      const c = k++ % 2 ? OR5 : TEAL5;
      put(p, t, x, base, z, { f: 'S', c });
      const uy = base + z * .2, cx = x + w / 2;
      p.drawRectangle({ x, y: H - uy - z * .1, width: w, height: z * .1, color: c, borderWidth: 0 });
      p.drawLine({ start: { x: cx, y: H - uy - z * .1 }, end: { x: cx, y: H - uy - z * .5 }, thickness: .6, color: DARK });
      put(p, String(n), cx, uy + z * 1.0, Math.max(6.5, z * .42), { f: 'R', a: 'c' });
      x += w + gap * z;
    }
    put(p, 'Маркировка: ' + s.product.toLowerCase() + (s.art ? ', артикул ' + s.art : ''), (X0 + X1) / 2, base + z * 1.85 + 4, 8.5, { a: 'c' });
    const body = s.decode.map((d, i) => [String(i + 1), d[0], d[1], d[2] + (d[3] ? ' (' + d[3] + ')' : '')]);
    return grid(p, put, wrap, base + z * 2.6 + 6, [X0, X0 + 34, X0 + 128, X0 + 250, X1], ['Поз.', 'Код', 'Параметр', 'Значение'], body, { left: [2, 3] });
  }

  async function generate(ev, fmt) {                                  // fmt: 'docx' — ТКП в Word, иначе PDF
    if (ev) ev.preventDefault();
    const btn = ev && ev.currentTarget; if (btn) btn.style.opacity = .6;
    try {
      const extra = (window.getTkpExtras ? window.getTkpExtras() : []).filter(r => r.name);
      const get = u => fetch(u).then(r => { if (!r.ok) throw new Error('Не найден файл ' + u); return r; });
      const [shellBuf, catBuf, F] = await Promise.all([get('assets/upp/shell.pdf?v=2').then(r => r.arrayBuffer()), get('assets/nv/cat.pdf?v=2').then(r => r.arrayBuffer()), window.TkpFonts.load()]);
      const shell = await PDFDocument.load(shellBuf), cat = await PDFDocument.load(catBuf);
      let pwrP = null, dimP = null;
      const pwrDoc = () => pwrP || (pwrP = get('assets/nv/pwr.pdf?v=1').then(r => r.arrayBuffer()).then(b => PDFDocument.load(b)));   // силовые схемы ESQ-770 из руководства
      const dimDocOf = () => dimP || (dimP = get('assets/nv/dim.pdf?v=1').then(r => r.arrayBuffer()).then(b => PDFDocument.load(b)));   // габаритные рисунки из руководств
      const list = window.getTkpModels ? window.getTkpModels() : [];
      /* Сборка ТКП по состоянию s. o (для ТКП на несколько позиций): sec — номер раздела описания позиции (листы описания,
         расшифровки, схем, чертежа и характеристик), pageBase — номер листа описания в общем документе, clientsNo, clientsPage —
         номер раздела и листа «Наши клиенты», front — { coverMark, toc } для общих листов. Возвращает { out, plan, rows, titles }. */
      const build = async (s, o = {}) => {
      const pwr = s.pwr ? await pwrDoc() : null;
      const dimDoc = s.dim ? await dimDocOf() : null;
      /* ---------- текстовые помощники ---------- */
      const W = (str, f, size) => F[f].width(String(str), size);
      const LOG = window.__tkpLog = [];                                    // что выведено на листы — для автопроверки (tests/)
      const putOn = (p, str, vx, vy, size, o = {}) => {
        str = String(str); if (!str) return 0;
        LOG.push([p, str]);
        const f = F[o.f || 'L'], w0 = f.width(str, size);
        let hs = 1; if (o.maxW && w0 > o.maxW) hs = o.maxW / w0;
        const w = w0 * hs, r = p.getRotation().angle, H = p.getHeight(), th = r * Math.PI / 180, cs = Math.cos(th), sn = Math.sin(th);
        const off = o.a === 'c' ? -w / 2 : o.a === 'r' ? -w : 0;
        let ux = r === 90 ? vy : vx, uy = r === 90 ? vx : H - vy;
        ux += off * cs; uy += off * sn;
        p.pushOperators(pushGraphicsState(), concatTransformationMatrix(cs * hs, sn * hs, -sn, cs, ux, uy));
        window.TkpFonts.draw(F, o.f || 'L', p, str, size, o.c || DARK);
        p.pushOperators(popGraphicsState());
        return w;
      };
      const wrap = (str, f, size, maxW) => {
        const out = []; let cur = '';
        for (const w of String(str).split(' ')) { const t = cur ? cur + ' ' + w : w; if (W(t, f, size) > maxW && cur) { out.push(cur); cur = w; } else cur = t; }
        out.push(cur); return out;
      };
      /* абзац с выравниванием по ширине; top — верх строки; возвращает низ абзаца */
      const para = (p, x0, x1, top, str, o = {}) => {
        const f = o.f || 'L', size = o.size || 9.4, lead = o.lead || size * 1.37, ind = o.indent || 0, c = o.c || DARK;
        const words = String(str).split(' '), lines = []; let cur = [];
        for (const w of words) {
          const lim = x1 - x0 - (lines.length ? 0 : ind), t = cur.concat(w).join(' ');
          if (cur.length && W(t, f, size) > lim) { lines.push(cur); cur = [w]; } else cur.push(w);
        }
        lines.push(cur);
        let y = top + size * .95;
        lines.forEach((ln, k) => {
          const xs = x0 + (k ? 0 : ind), avail = x1 - xs;
          if (o.justify !== false && k < lines.length - 1 && ln.length > 1) {
            const ww = ln.reduce((a, w) => a + W(w, f, size), 0), gap = (avail - ww) / (ln.length - 1);
            let xx = xs; for (const w of ln) { if (p) putOn(p, w, xx, y, size, { f, c }); xx += W(w, f, size) + gap; }
          } else if (p) putOn(p, ln.join(' '), xs, y, size, { f, c });
          y += lead;
        });
        return y - lead + size * .3;
      };
      /* ---------- план листов ---------- */
      const rows = s.spec;
      const tPages = layoutTable(rows, null, W, wrap).pages;
      // модельный ряд: на листе расшифровки, если помещается, иначе — отдельным листом
      const MC = [58, 214, 320, 430, 554], mBody = s.models.map(r => r.slice()), mH = gridH(wrap, MC, mBody, { fs: 8 });
      const decH = 40 + 26 * 2.6 + 6 + gridH(wrap, [58, 92, 186, 308, 554], s.decode.map((d, i) => [String(i + 1), d[0], d[1], d[2] + (d[3] ? ' (' + d[3] + ')' : '')]));
      const modelsApart = 128 + decH + 30 + mH > FR.bot - 8;
      const plan = [['cover'], ['letter'], ['contents'], ['offer'], ['titled', 'desc'], ['titled', 'decode']];
      if (modelsApart) plan.push(['titled', 'models']);
      if (s.kind === 'pch') plan.push(['frame', 'power']);           // силовая схема: выпрямитель — ЗПТ — инвертор
      plan.push(['frame', 'scheme'], ['frame', 'draw']);
      for (let i = 0; i < tPages; i++) plan.push([i ? 'plain' : 'titled', 'tech' + i]);
      plan.push(['clients']);
      const at = key => plan.findIndex(x => x[1] === key || x[0] === key);
      const doc = await PDFDocument.create();
      await window.TkpFonts.attach(F, doc);
      const copied = await doc.copyPages(shell, plan.map(x => SH[x[0]]));
      // у копий одного листа-заготовки общий массив Contents — каждому свой
      copied.forEach(p => {
        const c = p.node.get(PDFName.of('Contents'));
        if (c instanceof PDFArray) p.node.set(PDFName.of('Contents'), doc.context.obj(c.asArray().slice()));
      });
      copied.forEach(p => doc.addPage(p));
      const pg = doc.getPages();
      LOG.pages = pg;
      const M = prepareMasks(doc, pg);
      const put = (i, ...a) => putOn(pg[i], ...a);
      const iD0 = at('desc'), PN = i => String(plan[i][0] === 'clients' && o.clientsPage ? o.clientsPage : o.pageBase && i >= iD0 ? o.pageBase + i - iD0 : i);
      plan.forEach(([kind], i) => {
        if (['titled', 'plain'].includes(kind)) { M.add(pg[i], 532, 44.5, 562, 60); put(i, PN(i), 535.0, 57.0, 12.7, { f: 'R', c: TEAL }); }
        else if (kind === 'frame') { M.add(pg[i], 526, 34, 562, 66); put(i, PN(i), 535.0, 57.0, 12.7, { f: 'R', c: TEAL }); }   // номер без кружка шаблона, как на остальных листах
        else if (kind === 'clients') { M.add(pg[i], 532, 42, 562, 57.5); put(i, PN(i), 535.0, 54.5, 12.7, { f: 'R', c: TEAL }); }
      });
      const title = (i, str) => { M.add(pg[i], 52, 104, 562, 130.5); put(i, str, TX0, 122, 13, { f: 'S', c: ORANGE, maxW: TX1 - TX0 }); };
      const frameTitle = (i, str) => { M.add(pg[i], 84, 127, 520, 150); put(i, str, 302.2, 144.25, 14.8, { f: 'R', c: TEAL, a: 'c', maxW: 420 }); };
      const stamp = i => put(i, s.mark, 348.75, 713.0, 9, { f: 'R', a: 'c', maxW: 296 });
      const WHAT = s.kind === 'upp' ? 'устройства плавного пуска' : 'преобразователя частоты';
      /* ---------- обложка ---------- */
      const bw = Math.max(300, W(s.product, 'R', 20) + 12);
      pg[0].drawRectangle({ x: 36, y: pg[0].getHeight() - 708, width: bw, height: 26, color: BAND, borderWidth: 0 });
      put(0, s.product, 39.2, 699.8, 20, { f: 'R', c: WHITE });
      put(0, o.front && o.front.coverMark || s.mark, 38.6, 727.5, 15.5, { f: 'R', c: WHITE, maxW: 518 });
      if (s.who) put(0, s.who, 37.6 + W('Составил:', 'R', 12.5) + 7, 758.7, 12.5, { f: 'R', c: WHITE, maxW: 330 });
      else pg[0].drawRectangle({ x: 36, y: pg[0].getHeight() - 763.5, width: W('Составил:', 'R', 12.5) + 6, height: 16, color: BAND, borderWidth: 0 });   // без ФИО строку «Составил:» не показываем
      put(0, new Date().toLocaleDateString('ru-RU'), 443.5 + W('ДАТА:', 'R', 12.5) + 6, 758.7, 12.5, { f: 'R', c: WHITE });
      try {
        const png = await doc.embedPng(await get(s.photo).then(r => r.arrayBuffer()));
        M.add(pg[0], 20, 194.2, 279, 513.6);                                   // фото из шаблона — заменяется фото изделия
        const k = Math.min(240 / png.width, 290 / png.height), w = png.width * k, h = png.height * k;
        pg[0].drawImage(png, { x: 149.5 - w / 2, y: pg[0].getHeight() - 354 - h / 2, width: w, height: h });
      } catch (e) { console.warn('Фото для обложки не найдено', e); }
      /* ---------- содержание ---------- */
      M.add(pg[2], 60, 158, 553, 600);
      // подразделы описания нумеруются по порядку: 2.1, 2.2, …
      const SUB = [['decode', 'Расшифровка обозначения'], ['models', 'Модельный ряд ' + s.title], ['power', 'Силовая схема'], ['scheme', 'Схема подключения'], ['draw', 'Габаритный чертёж']]
        .filter(([k]) => at(k) >= 0), NUM = {};
      const SEC = o.sec || 2;
      SUB.forEach(([k], i) => { NUM[k] = SEC + '.' + (i + 1); });
      const T_DESC = o.sec ? SEC + '. ' + s.mark + ' — описание ' + WHAT + ' ' + s.title : '2. Описание ' + WHAT + ' ' + s.title;
      const T_TECH = o.sec ? SEC + '.' + (SUB.length + 1) + ' Технические характеристики ' + s.mark : '3. Основные технические характеристики предлагаемого оборудования';
      const toc = o.front && o.front.toc ? o.front.toc : [['1. Технико-коммерческое предложение', at('offer')], ['2. Описание ' + WHAT, at('desc')]]
        .concat(SUB.map(([k, t]) => [NUM[k] + ' ' + t, at(k)]),
          [['3. Основные технические характеристики предлагаемого оборудования', at('tech0')], ['4. Наши клиенты', at('clients')]]);
      const tStep = Math.min(28.95, 430 / Math.max(1, toc.length));
      toc.forEach(([t, n], k) => {
        const y = 174.0 + k * tStep, num = String(n), nw = W(num, 'L', 9.6), tw = put(2, t, 74, y, 9.6);
        const x0 = 74 + tw + 4, x1 = 535 - nw - 4, dw = W('.', 'L', 9.6), cnt = Math.max(0, Math.floor((x1 - x0) / dw));
        put(2, '.'.repeat(cnt), x1 - cnt * dw, y, 9.6);
        put(2, num, 535, y, 9.6, { a: 'r' });
      });
      /* ---------- предложение ---------- */
      M.add(pg[3], 55, 146.6, 553, 745);                                          // тело таблицы, итог и гарантия шаблона — рисуем заново
      drawOfferTable(pg[3], s, putOn, wrap, para);
      /* ---------- описание ---------- */
      const iDesc = at('desc');
      title(iDesc, T_DESC);
      drawDescription(pg[iDesc], s, para, putOn, W);
      /* ---------- расшифровка обозначения и модельный ряд ---------- */
      const iDec = at('decode');
      title(iDec, NUM.decode + ' Расшифровка обозначения');
      let y = drawDecode(pg[iDec], s, putOn, W, wrap, 128);
      const sel = s.models.findIndex(r => r[0] === s.mark);
      if (modelsApart) { const iM = at('models'); title(iM, NUM.models + ' Модельный ряд ' + s.title); grid(pg[iM], putOn, wrap, 136, MC, s.modelsHead, mBody, { fs: 8, hl: sel, left: [0] }); }
      else { y += 26; putOn(pg[iDec], 'Модельный ряд ' + s.title, 58, y, 11, { f: 'S', c: TEAL }); grid(pg[iDec], putOn, wrap, y + 8, MC, s.modelsHead, mBody, { fs: 8, hl: sel, left: [0] }); }
      /* ---------- листы-чертежи: схема подключения и габаритный чертёж — вырезки из каталога ---------- */
      const iS = at('scheme'), iD = at('draw');
      frameTitle(iS, NUM.scheme + ' Схема подключения ' + s.title); frameTitle(iD, NUM.draw + ' Габаритный чертёж ' + s.mark);
      if (s.kind === 'pch') {                                          // силовая схема: из руководства по эксплуатации или нарисованная по данным модели
        const iP = at('power'); frameTitle(iP, NUM.power + ' Силовая схема ' + s.mark); stamp(iP);
        let yb;
        if (s.pwr) {
          const mp = await placeCrop(doc, pwr.getPage(s.pwr[0]), s.pwr[1], pg[iP], [100, 185, 504, 470], { max: 1.7 });
          yb = mp(0, s.pwr[1][3])[1] + 22;
          put(iP, s.pwr[2], 302.2, yb, 8.4, { a: 'c', c: TEAL }); yb += 26;
        } else {
          const kk = Math.min(1, 410 / 530), g = makeGNV(pg[iP], putOn, 302.2 - 265 * kk, 200, kk); g.setW(W); drawPower(g, s);
          yb = 200 + 285 * kk + 20;
        }
        const P = s.power, drawn = !s.pwr, notes = [
          [P.phase1 ? 'L, N' : 'R, S, T', ' — подключение питающей сети (' + (P.phase1 ? '1 ф 220 В' : '3 ф 380 В') + '); PE — заземление.'],
          ['Выпрямитель', ' — неуправляемый диодный мост: преобразует переменное напряжение сети в постоянное.'],
          ['Звено постоянного тока (ЗПТ)', ' — конденсаторы фильтра сглаживают выпрямленное напряжение' + (P.choke ? '; встроенный дроссель постоянного тока снижает гармоники тока сети' : '') + '.'],
          ['Инвертор', ' — IGBT-модули, по ШИМ формируют на выходе U, V, W напряжение регулируемой частоты и амплитуды.'],
          [P.brake ? 'Тормозной прерыватель' : 'Торможение', P.brake ? ' — встроенный' + (drawn ? ' (VT, обратный диод VD)' : '') + '; внешний тормозной резистор' + (drawn ? ' Rт' : '') + ' подключается к выводам ' + (s.pwr ? 'P+ и PB' : P.brT.join(' и ')) + ' (поставляется отдельно).'
            : ' — встроенного тормозного прерывателя нет; при необходимости к выводам ' + P.extT.join(' и ') + ' подключается внешний тормозной прерыватель с резистором' + (drawn ? ' (БТ на схеме).' : '.')]];
        if (drawn) notes.splice(2, 0, ['Зарядная цепь', ' — резистор Rз ограничивает ток заряда конденсаторов при включении, затем шунтируется контактором K.']);
        if (s.pwr && s.pwr[3] !== '770_1')
          notes.splice(3, 0, ['P, P+', ' — выводы для подключения внешнего дросселя постоянного тока; при поставке между ними установлена перемычка.']);
        for (const [h, r] of notes) {
          put(iP, '•', 112, yb + 9, 9);
          const hw = W(h, 'S', 9); put(iP, h, 122, yb + 9, 9, { f: 'S' });
          yb = para(pg[iP], 122, 500, yb, r, { size: 9, lead: 12.4, indent: hw, justify: false }) + 4;
        }
      }
      [iS, iD].forEach(stamp);
      if (s.sch) await placeCrop(doc, cat.getPage(s.sch[0]), s.sch[1], pg[iS], [92, 160, 512, 684], { max: 1.6 });
      if (s.dim) {                                           // рисунок и размеры — из руководства по эксплуатации
        const f = s.dim.fig, mp = await placeCrop(doc, dimDoc.getPage(f[0]), f[1], pg[iD], [92, 172, 512, 520], { max: 1.7 });
        let yb = mp(0, f[1][3])[1] + 18;
        put(iD, f[2], 302.2, yb, 8.4, { a: 'c', c: TEAL }); yb += 18;
        const c = s.dim.cells, cw = Math.min(56, 400 / c.length), x0 = 302.2 - cw * c.length / 2, gD = makeGNV(pg[iD], putOn, 0, 0, 1);   // лист-рамка повёрнут
        const ln = (a, b, e, f2) => gD.line(a, b, e, f2, { c: LINE, w: .6 });
        [0, 1, 2].forEach(k => ln(x0, yb + k * 18, x0 + cw * c.length, yb + k * 18));
        for (let k = 0; k <= c.length; k++) ln(x0 + k * cw, yb, x0 + k * cw, yb + 36);
        c.forEach(([h, v], k) => { put(iD, h, x0 + k * cw + cw / 2, yb + 12.4, 8.6, { a: 'c', f: 'S' }); put(iD, v, x0 + k * cw + cw / 2, yb + 30.4, 8.6, { a: 'c' }); });
        yb += 56;
        put(iD, 'Габариты (Ш×В×Г): ' + s.dims + ' мм', 302.2, yb, 10.5, { a: 'c', f: 'S' });
        put(iD, 'Размеры — в мм, по руководству по эксплуатации; рисунок общий для группы типоразмеров.', 302.2, yb + 16, 8.6, { a: 'c', c: TEAL });
      } else if (s.fig) {
        const mp = await placeCrop(doc, cat.getPage(s.fig[0]), s.fig[1], pg[iD], [92, 175, 512, 600], { max: 1.6 });
        const yb = mp(0, s.fig[1][3])[1] + 30;
        put(iD, 'Габариты (Ш×В×Г): ' + s.dims + ' мм', 302.2, yb, 10.5, { a: 'c', f: 'S' });
        put(iD, 'Размеры на чертеже — в мм; чертёж общий для группы типоразмеров.', 302.2, yb + 16, 8.6, { a: 'c', c: TEAL });
      } else {
        put(iD, 'Габаритный чертёж для ' + s.mark + ' предоставляется по запросу.', 302.2, 400, 11, { a: 'c', c: TEAL });
      }
      /* ---------- технические характеристики ---------- */
      const i0 = at('tech0');
      title(i0, T_TECH);
      layoutTable(rows, pg.slice(i0, i0 + tPages), W, wrap, putOn);
      /* ---------- «Наши клиенты» ---------- */
      const iK = at('clients');
      M.add(pg[iK], 54, 104, 330, 127); put(iK, (o.clientsNo || 4) + '. Наши клиенты', 59.2, 120.0, 13, { f: 'S', c: ORANGE });
      if (window.TkpManager) window.TkpManager.draw(pg[iK], F, LOG);    // менеджер проекта (tkpmgr.js)
      M.apply();
      if (window.PdfScrub) await window.PdfScrub.scrub(doc);
      const out = await doc.save({ useObjectStreams: true });
      return { out, plan, rows, T_DESC, T_TECH, log: LOG };
      };   // build
      const techOf = (r, s) => ({ title: r.T_TECH, rows: r.rows.map(([k, v]) => k === '§' ? { section: v } : { label: k, value: v }) });
      const save = (bytes, name) => {
        const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
        const link = document.createElement('a'); link.href = url; link.download = name;
        document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
      };
      if (list.length) return await generateMulti(list, fmt, extra, build, techOf, save);
      const s = window.nvState(); s.extra = extra;
      const r = await build(s);
      if (fmt === 'docx') {
        if (!window.TkpDocx) throw new Error('не загружен модуль Word (tkp_docx.js)');
        const orows = offerRows(s);
        await window.TkpDocx.upp({ pdf: r.out, s, plan: r.plan,
          offer: { rows: orows, money, warranty: warranty(s), total: offerTotal(orows) },
          desc: { title: r.T_DESC, blocks: descBlocks(s) }, tech: techOf(r, s) });
        registry(s, orows, 'Word');
        return;
      }
      save(r.out, 'TKP_' + s.mark.replace(/[ /]/g, '_') + '.pdf');
      registry(s, offerRows(s), 'PDF');
    } catch (e) { console.error(e); alert('Не удалось сформировать ТКП: ' + e.message); }
    finally { if (btn) btn.style.opacity = 1; }
  }

  /* ================= ТКП на несколько позиций =================
     Список «Несколько моделей в одном ТКП» (nv_common.js): у каждой позиции — снимок формы (formstate.js), количество и цена.
     Общие листы — обложка (все маркировки), письмо, содержание, предложение (все позиции и их опции строками, затем прочее
     оборудование), «Наши клиенты». У каждой позиции — свой раздел: описание серии, расшифровка, схемы, чертёж, характеристики.
     Каждая позиция собирается по своей конфигурации (форма временно переключается на неё и потом возвращается). */
  async function generateMulti(list, fmt, extra, build, techOf, save) {
    if (!window.FormStateSnapshot || !window.FormStateApply) throw new Error('нет модуля сохранения формы (formstate.js)');
    const $ = id => document.getElementById(id), orig = window.FormStateSnapshot(), author = $('tkpAuthor').value;
    const priceOf = p => parseFloat(String(p || '').replace(/\s/g, '').replace(',', '.')) || 0;
    let S;
    try {
      S = list.map(md => {
        window.FormStateApply(md.cfg); $('tkpAuthor').value = author; $('tkpQty').value = md.qty;   // опции — на количество позиции
        const s = window.nvState();
        if (s.mark !== md.mark) throw new Error('конфигурация ' + md.mark + ' не восстановилась (получилось ' + s.mark + ') — удалите её из списка и добавьте заново');
        s.qty = md.qty; s.price = priceOf(md.price); s.extra = [];
        return s;
      });
    } finally { window.FormStateApply(orig); $('tkpAuthor').value = author; }
    const n = S.length, parts = [];
    let base = 4;                                                       // обложка, письмо, содержание, предложение — листы 0–3
    for (let k = 0; k < n; k++) {
      const r = await build(S[k], { sec: k + 2, pageBase: base, clientsNo: n + 2 });
      const a = r.plan.findIndex(x => x[1] === 'desc'), b = r.plan.findIndex(x => x[0] === 'clients');
      parts.push({ r, a, b, base }); base += b - a;
    }
    const rowsAll = S.flatMap(s => [{ name: s.name, qty: s.qty, unit: 'шт', price: s.price }].concat(s.optRows || [])).concat(extra);
    const marks = S.map(s => s.mark), coverMark = n <= 3 ? marks.join('; ') : marks.slice(0, 2).join('; ') + ' и ещё ' + (n - 2) + ' поз.';
    const toc = [['1. Технико-коммерческое предложение', 3]].concat(S.map((s, k) => [(k + 2) + '. ' + s.mark, parts[k].base]),
      [[(n + 2) + '. Наши клиенты', base]]);
    const s0 = Object.assign({}, S[0], { rowsAll, extra });
    const front = await build(s0, { front: { coverMark, toc }, clientsNo: n + 2, clientsPage: base });
    const { PDFDocument } = window.PDFLib, doc = await PDFDocument.create(), plan = [];
    const take = async (bytes, idx, tag) => {
      const src = await PDFDocument.load(bytes), pages = await doc.copyPages(src, idx);
      pages.forEach((p, j) => { doc.addPage(p); plan.push(tag(idx[j])); });
    };
    const fp = front.plan, fK = fp.findIndex(x => x[0] === 'clients');
    await take(front.out, [0, 1, 2, 3], i => fp[i]);
    for (let k = 0; k < n; k++) { const P = parts[k]; await take(P.r.out, [...Array(P.b - P.a).keys()].map(j => P.a + j), i => [P.r.plan[i][0], P.r.plan[i][1], k]); }
    await take(front.out, [fK], i => fp[i]);
    const at = (log, i) => typeof i === 'number' ? i : log.pages.indexOf(i);                          // журнал — номерами листов итогового документа
    window.__tkpLog = [].concat(front.log.filter(([p]) => at(front.log, p) < 4).map(([p, t]) => [at(front.log, p), t]),
      ...parts.map(P => P.r.log.map(([p, t]) => [at(P.r.log, p), t]).filter(([i]) => i >= P.a && i < P.b).map(([i, t]) => [P.base + i - P.a, t])),
      front.log.filter(([p]) => at(front.log, p) === fK).map(([, t]) => [base, t]));
    const out = await doc.save({ useObjectStreams: true });
    const name = 'TKP_' + (n > 1 ? n + '_poz_' : '') + S[0].mark.replace(/[ /]/g, '_');
    if (fmt === 'docx') {
      if (!window.TkpDocx) throw new Error('не загружен модуль Word (tkp_docx.js)');
      await window.TkpDocx.upp({ pdf: out, s: Object.assign({}, s0, { mark: marks.join('; ') }), plan, fileName: name,
        offer: { rows: rowsAll, money, warranty: warranty(s0), total: offerTotal(rowsAll) },
        desc: parts.map((P, k) => ({ title: P.r.T_DESC, blocks: descBlocks(S[k]) })), tech: parts.map((P, k) => techOf(P.r, S[k])) });
    } else save(out, name + '.pdf');
    registry(Object.assign({}, s0, { mark: marks.join('; '), qty: S.reduce((a, s) => a + s.qty, 0) }), rowsAll, fmt === 'docx' ? 'Word' : 'PDF');
  }

  /* ================= Силовая схема ПЧ (вектор): выпрямитель — ЗПТ — инвертор =================
     s.power = { phase1, brake, choke }. Координаты рисунка: ширина 530, высота 300. */
  function makeGNV(p, put, ox, oy, k) {
    const H = p.getHeight(), X = x => ox + x * k, Y = y => oy + y * k, rot = p.getRotation().angle % 360 === 90;
    const path = (d, o = {}) => {
      if (rot) p.pushOperators(pushGraphicsState(), concatTransformationMatrix(0, 1, -1, 0, H, 0));   // лист-чертёж повёрнут на 90°
      p.drawSvgPath(d, { x: 0, y: H, borderColor: o.c || (o.fill && !o.stroke ? undefined : DARK), borderWidth: o.fill && !o.stroke ? 0 : (o.w || .8), color: o.fill, borderDashArray: o.dash, borderLineCap: o.cap });
      if (rot) p.pushOperators(popGraphicsState());
    };
    const g = {
      k, X, Y,
      line: (x0, y0, x1, y1, o = {}) => path(`M ${X(x0)} ${Y(y0)} L ${X(x1)} ${Y(y1)}`, o),
      poly: (pts, o = {}) => path('M ' + pts.map(([x, y]) => X(x) + ' ' + Y(y)).join(' L ') + (o.open ? '' : ' Z'), o),
      rect: (x, y, w, h, o = {}) => g.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], o),
      circle: (cx, cy, r, o = {}) => { const R = r * k, a = X(cx), b = Y(cy);
        path(`M ${a - R} ${b} A ${R} ${R} 0 1 0 ${a + R} ${b} A ${R} ${R} 0 1 0 ${a - R} ${b} Z`, o); },
      text: (str, x, y, size, o = {}) => put(p, str, X(x), Y(y), size, o),
      // штриховка прямоугольника линиями под 45°
      hatch: (x0, y0, x1, y1, step, o = {}) => {
        for (let c = x0 - (y1 - y0); c < x1; c += step) {
          let ax = c, ay = y1, bx = c + (y1 - y0), by = y0;
          if (ax < x0) { ay -= x0 - ax; ax = x0; }
          if (bx > x1) { by += bx - x1; bx = x1; }
          if (ay > y0 && by < y1 && ax < bx) g.line(ax, ay, bx, by, { w: o.w || .35, c: o.c || SOIL });
        }
      },
      arrow: (x, y, dx, dy, o = {}) => { const L = 4 / k, W2 = 1.4 / k, n = Math.hypot(dx, dy), ux = dx / n, uy = dy / n;
        g.poly([[x, y], [x - ux * L - uy * W2, y - uy * L + ux * W2], [x - ux * L + uy * W2, y - uy * L - ux * W2]], { fill: o.c || TEAL }); },
      // размер: линия со стрелками и текст по середине
      dim: (x0, y0, x1, y1, str, o = {}) => {
        const c = o.c || TEAL; g.line(x0, y0, x1, y1, { c, w: .6 }); g.arrow(x0, y0, x0 - x1, y0 - y1, { c }); g.arrow(x1, y1, x1 - x0, y1 - y0, { c });
        if (y0 === y1) g.text(str, (x0 + x1) / 2, y0 - 3 / k, o.size || 7.4, { f: 'S', c, a: 'c' });
        else g.text(str, x0 + (o.side === 'r' ? 4 / k : -4 / k), (y0 + y1) / 2 + 2.5 / k, o.size || 7.4, { f: 'S', c, a: o.side === 'r' ? 'l' : 'r' });
      },
      // выноска с подписью
      lead: (x0, y0, x1, y1, str, o = {}) => { g.circle(x0, y0, .9 / k, { fill: DARK }); g.line(x0, y0, x1, y1, { w: .5 }); const r = o.a === 'r';
        const z = o.size || 7.6; g.line(x1, y1, x1 + (r ? -1 : 1) * (W(str) * z / 7.6 / k + 2 / k), y1, { w: .5 }); g.text(str, x1 + (r ? -1 : 1) * 1 / k, y1 - 2 / k, z, { f: 'R', a: r ? 'r' : 'l' }); }
    };
    let W = s => 0; g.setW = f => { W = s => f(s, 'R', 7.6); };
    return g;
  }
  /* Силовая схема ПЧ — по образцу рис. 2-1…2-3 руководства ESQ-770:
     выпрямитель → шина «+» с зарядной цепью (Rз ‖ K) → конденсаторы ЗПТ (2 последовательно, с выравнивающими резисторами)
     → тормозной ключ VT с обратным диодом VD (вывод PB) → инвертор на 6 IGBT с обратными диодами → U, V, W.
     Пересечение линий без точки — соединения нет (ГОСТ 2.702). Координаты: ширина 530, ось y вниз. */
  function drawPower(g, s) {
    const P = s.power, TOP = 70, BOT = 210, sz = 7.6, MID = 140;
    const diode = (x, yc) => { g.poly([[x - 5, yc + 4], [x + 5, yc + 4], [x, yc - 4]], { fill: DARK }); g.line(x - 5.5, yc - 4, x + 5.5, yc - 4, { w: 1.1 }); };
    const dot = (x, y) => g.circle(x, y, 1.6, { fill: DARK });
    const term = (x, y) => g.circle(x, y, 3.2, { fill: WHITE, stroke: true, w: .9 });
    const lab = (str, x, y, a, o = {}) => g.text(str, x, y, o.size || sz, { f: 'S', a: a || 'l', c: o.c });
    const igbt = (L, yc) => {                       // коллектор сверху (L, yc−10), эмиттер снизу (L, yc+10), обратный диод справа
      g.line(L, yc - 10, L, yc - 7); g.line(L, yc - 7, L - 6, yc - 4); g.line(L - 6, yc + 4, L, yc + 7); g.line(L, yc + 7, L, yc + 10);
      g.arrow(L - .4, yc + 6.8, 6, 3, { c: DARK });
      g.line(L - 6, yc - 7, L - 6, yc + 7, { w: 1.4 }); g.line(L - 9.5, yc - 6, L - 9.5, yc + 6, { w: 1 }); g.line(L - 15, yc, L - 9.5, yc, { w: .7 });
      g.poly([[L, yc - 9], [L + 9, yc - 9], [L + 9, yc + 9], [L, yc + 9]], { open: true, w: .8 }); diode(L + 9, yc); dot(L, yc - 9); dot(L, yc + 9);
    };
    const ground = (x, y) => { g.line(x, y, x, y + 5); g.line(x - 6, y + 5, x + 6, y + 5, { w: 1 }); g.line(x - 4, y + 7.5, x + 4, y + 7.5, { w: .9 }); g.line(x - 2, y + 10, x + 2, y + 10, { w: .8 }); };
    const cap = (x, y) => { g.line(x - 8, y - 3, x + 8, y - 3, { w: 1.8 }); g.line(x - 8, y + 3, x + 8, y + 3, { w: 1.8 }); g.text('+', x - 12, y - 4, sz - 1, { a: 'c' }); };
    const resV = (x, y0, y1, o = {}) => g.rect(x - 3, y0, 6, y1 - y0, Object.assign({ w: .8, fill: WHITE, stroke: true }, o));
    const cap2 = (str, x) => g.text(str, x, BOT + 14, sz - 1, { a: 'c', c: TEAL });

    // ---- вход и выпрямитель (диодный мост) ----
    const XI = 32, inLab = P.phase1 ? ['L', 'N'] : ['R', 'S', 'T'], xs = [60, 84, 108].slice(0, inLab.length), ym = [118, 136, 154];
    xs.forEach((x, i) => {
      g.line(x, TOP, x, BOT); dot(x, TOP); dot(x, BOT); diode(x, 96); diode(x, 184); dot(x, ym[i]);
      g.line(10, ym[i], XI - 3.2, ym[i]); term(XI, ym[i]); g.line(XI + 3.2, ym[i], x, ym[i]); lab(inLab[i], 12, ym[i] - 2.5);   // сеть → клемма → мост
    });
    g.text(P.phase1 ? '1 ф 220 В' : '3 ф 380 В', 10, ym[inLab.length - 1] + 14, sz - 1, { c: TEAL });
    g.line(10, 192, XI - 3.2, 192); term(XI, 192); lab('PE', 12, 189.5); g.line(XI + 3.2, 192, 44, 192); ground(44, 192);   // PE сети → клемма → корпус ПЧ
    cap2('Выпрямитель', 84);

    // ---- шина «+»: дроссель (если встроен) и зарядная цепь ----
    const XR = 428;                                          // правый край шин — последний элемент инвертора
    let x = xs[0];
    if (P.choke) {                                         // встроенный дроссель постоянного тока
      g.line(x, TOP, 124, TOP, { w: 1.1 });
      for (let b = 0; b < 4; b++) {                        // 4 витка — отдельными полуокружностями (без острых стыков ломаной)
        const pts = []; for (let t = 0; t <= 16; t++) { const a = Math.PI * t / 16; pts.push([124 + b * 6 + 3 - 3 * Math.cos(a), TOP - 3 * Math.sin(a)]); }
        g.poly(pts, { open: true, w: 1.1 });
      }
      g.line(148, TOP, 152, TOP, { w: 1.1 }); lab('L', 136, TOP - 7, 'c'); x = 152;
    }
    const A = 160, B = 204;
    g.line(x, TOP, A, TOP, { w: 1.1 }); dot(A, TOP); dot(B, TOP);
    g.line(A, TOP, 174, TOP, { w: 1.1 }); g.line(174, TOP, 189, TOP - 7, { w: 1 }); g.line(190, TOP - 3, 190, TOP); g.line(190, TOP, B, TOP, { w: 1.1 });   // контакт K
    lab('K', 182, TOP - 10, 'c');
    g.line(A, TOP, A, 92); g.line(A, 92, 172, 92); g.rect(172, 88.5, 20, 7, { w: .8 }); g.line(192, 92, B, 92); g.line(B, 92, B, TOP);   // зарядный резистор Rз
    lab('Rз', 182, 105, 'c');
    // ---- ЗПТ: два конденсатора последовательно + выравнивающие резисторы ----
    const xc = 226, xr = 246;
    g.line(B, TOP, XR, TOP, { w: 1.1 });
    dot(xc, TOP); dot(xr, TOP);
    g.line(xc, TOP, xc, 109); cap(xc, 112); g.line(xc, 115, xc, 165); cap(xc, 168); g.line(xc, 171, xc, BOT);
    g.line(xr, TOP, xr, 100); resV(xr, 100, 122); g.line(xr, 122, xr, 158); resV(xr, 158, 180); g.line(xr, 180, xr, BOT);
    g.line(xc, MID, xr, MID); dot(xc, MID); dot(xr, MID);
    lab('C1', xc - 15, 115, 'r'); lab('C2', xc - 15, 171, 'r');
    dot(xc, BOT); dot(xr, BOT);
    cap2('ЗПТ', 236);
    // ---- выводы «+» и тормозной ключ ----
    const xp = 270, xq = 292, xd = 312, yT = 44, T = P.brake ? P.brT : P.extT;
    dot(xp, TOP); g.line(xp, TOP, xp, yT + 3.2); term(xp, yT); lab(T[0], xp - 5, yT + 3, 'r');
    if (P.brake) {
      term(xq, yT); lab(T[1], xq + 5, yT + 3);
      g.line(xq, yT + 3.2, xq, 160); igbt(xq, 170); g.line(xq, 180, xq, BOT); dot(xq, BOT);    // PB → коллектор VT; эмиттер → шина «−»
      dot(xd, TOP); g.line(xd, TOP, xd, 92); diode(xd, 96); g.line(xd, 100, xd, 112); g.line(xd, 112, xq, 112); dot(xq, 112);   // VD: PB → «+»
      lab('VD', xd + 7, 99); lab('VT', xq - 17, 166, 'r');
      // внешний тормозной резистор (опция) — пунктиром
      const d = { dash: [2.4, 1.8], w: .8 };
      g.line(xp, yT - 3.2, xp, 24, d); g.line(xp, 24, 274, 24, d); g.rect(274, 21, 14, 6, d); g.line(288, 24, xq, 24, d); g.line(xq, 24, xq, yT - 3.2, d);
      lab('Rт', 281, 16, 'c');
    }
    if (!P.brake) {                                        // без встроенного прерывателя: выводы «+» и «−» ЗПТ → внешний тормозной прерыватель с резистором
      term(xq, yT); lab(T[1], xq + 5, yT + 3);
      g.line(xq, yT + 3.2, xq, BOT); dot(xq, BOT);         // от шины «−» вверх (с шиной «+» не соединён)
      const d = { dash: [2.4, 1.8], w: .8 };
      g.line(xp, yT - 3.2, xp, 26, d); g.line(xp, 26, 273, 26, d); g.rect(273, 18, 16, 16, d); g.line(289, 26, xq, 26, d); g.line(xq, 26, xq, yT - 3.2, d);
      lab('БТ', 281, 14, 'c');
    }
    // ---- инвертор ----
    const xi = [352, 390, 428], out = ['U', 'V', 'W'], yo = [122, 140, 158];
    g.line(xp, BOT, XR, BOT, { w: 1.1 }); g.line(xs[0], BOT, xp, BOT, { w: 1.1 });
    xi.forEach((L, i) => {
      dot(L, TOP); dot(L, BOT);
      g.line(L, TOP, L, 90); igbt(L, 100); g.line(L, 110, L, 170); igbt(L, 180); g.line(L, 190, L, BOT);
      dot(L, yo[i]); g.line(L, yo[i], 470 - 3.2, yo[i]); term(470, yo[i]); lab(out[i], 464, yo[i] - 3, 'r');
      { const dx = 506 - 482, dy = MID - yo[i], n = Math.hypot(dx, dy); g.line(473.2, yo[i], 482, yo[i]); g.line(482, yo[i], 506 - dx / n * 17, MID - dy / n * 17, { w: .8 }); }
    });
    g.circle(506, MID, 17, { fill: WHITE, stroke: true, w: 1.1 }); g.text('M', 506, MID + 1, 11, { f: 'S', a: 'c' }); g.text('3~', 506, MID + 11, sz, { a: 'c' });
    term(470, 186); lab('PE', 464, 183, 'r'); g.line(466.8, 186, 452, 186); ground(452, 186);   // корпус ПЧ → клемма PE → корпус двигателя
    g.line(473.2, 186, 506, 186); g.line(506, 186, 506, MID + 17);
    cap2('Инвертор', 390);
  }

  /* ================= Вставка фрагмента листа (вектором) =================
     box — область исходного листа «как его видит человек», zone — куда вписать на листе ТКП.
     holes — области исходного листа, которые нужно скрыть (надписи под замену).
     Возвращает функцию пересчёта точки исходного листа в координаты листа ТКП (и масштаб map.k). */
  async function placeCrop(doc, srcPage, box, dst, zone, o = {}) {
    const [sx0, sy0, sx1, sy1] = box, sw = sx1 - sx0, sh = sy1 - sy0;
    const zw = zone[2] - zone[0], zh = zone[3] - zone[1];
    const k = Math.min(zw / sw, zh / sh, o.max || 99);
    const DX = zone[0] + (zw - sw * k) / 2, DY = zone[1] + (zh - sh * k) / 2, Hd = dst.getHeight(), rd = dst.getRotation().angle % 360;
    const r = srcPage.getRotation().angle % 360, Hs = srcPage.getHeight();
    const bb = r === 90 ? { left: sy0, right: sy1, bottom: sx0, top: sx1 } : { left: sx0, right: sx1, bottom: Hs - sy1, top: Hs - sy0 };
    const em = await doc.embedPage(srcPage, bb);
    const map = (x, y) => [DX + (x - sx0) * k, DY + (y - sy0) * k];
    map.k = k;
    // прямоугольник «как видит человек» → координаты листа ТКП (у листов-чертежей /Rotate 90)
    const vrect = (X0, Y0, X1, Y1) => rd === 90 ? rectangle(Y0, X0, Y1 - Y0, X1 - X0) : rectangle(X0, Hd - Y1, X1 - X0, Y1 - Y0);
    dst.pushOperators(pushGraphicsState());
    if (o.holes && o.holes.length) {
      const ops = [rectangle(0, 0, dst.getWidth(), Hd)];
      for (const [a, b, c, d] of o.holes) { const p = map(a, b), q = map(c, d); ops.push(vrect(p[0], p[1], q[0], q[1])); }
      dst.pushOperators(...ops, clipEvenOdd(), endPath());
    }
    // (u, v) — координаты вырезки исходного листа без поворота; матрица переводит их сразу в координаты листа ТКП
    const m = r === 90
      ? (rd === 90 ? [k, 0, 0, k, DY, DX] : [0, -k, k, 0, DX, Hd - DY])
      : (rd === 90 ? [0, k, -k, 0, DY + sh * k, DX] : [k, 0, 0, k, DX, Hd - DY - sh * k]);
    dst.pushOperators(concatTransformationMatrix(...m));
    dst.drawPage(em, { x: 0, y: 0, width: bb.right - bb.left, height: bb.top - bb.bottom });
    dst.pushOperators(popGraphicsState());
    return map;
  }

  /* ================= Таблица характеристик (оформление как в ТКП на ПЧ) =================
     Без pages — только считает, сколько листов займёт. Первый лист — под заголовком (таблица с y 128,7),
     следующие — от верха рамки. */
  function layoutTable(rows, pages, W, wrap, put) {
    const FS = 8.6, LD = FS * 1.24, PAD = 4.5, C0 = FR.x0, C1 = 244.8, C2 = FR.x1, MINH = 18;
    const lines = (str, w) => str ? wrap(str, 'L', FS, w - 2 * PAD) : [''];
    const hOf = n => Math.max(MINH, (n - 1) * LD + FS * .72 + 2 * 6.2);
    const meas = rows.map(([a, b]) => {
      if (a === '§') return { sec: b, h: 21 };
      const L = lines(a, C1 - C0), vals = (Array.isArray(b) ? b : [b]).map(v => lines(v, C2 - C1)), vh = vals.map(v => hOf(v.length));
      return { L, vals, vh, h: Math.max(hOf(L.length), vh.reduce((x, y) => x + y, 0)) };
    });
    let page = 0, y = 128.7;
    const P = () => pages && pages[page];
    const hline = (x0, x1, yy) => P() && P().drawLine({ start: { x: x0, y: P().getHeight() - yy }, end: { x: x1, y: P().getHeight() - yy }, thickness: .7, color: LINE });
    const vline = (x, y0, y1) => P() && P().drawLine({ start: { x, y: P().getHeight() - y0 }, end: { x, y: P().getHeight() - y1 }, thickness: .55, color: LINE });
    const text = (ls, cx, top, h, f = 'L') => {
      if (!P()) return;
      const th = (ls.length - 1) * LD + FS * .72; let yy = top + h / 2 - th / 2 + FS * .72;
      for (const l of ls) { put(P(), l, cx, yy, FS, { f, a: 'c' }); yy += LD; }
    };
    if (P()) hline(C0, C2, y);
    for (const r of meas) {
      if (y + r.h > FR.bot - 1) { page++; y = FR.top; }
      if (r.sec) { text([r.sec], (C0 + C2) / 2, y, r.h, 'S'); y += r.h; if (y < FR.bot - 3) hline(C0, C2, y); continue; }
      text(r.L, (C0 + C1) / 2, y, r.h);
      let vy = y;
      r.vals.forEach((v, k) => {
        const h = k === r.vals.length - 1 ? y + r.h - vy : r.vh[k];
        text(v, (C1 + C2) / 2, vy, h); vy += h;
        if (k < r.vals.length - 1) hline(C1, C2, vy);
      });
      vline(C1, y, y + r.h);
      y += r.h;
      if (y < FR.bot - 3) hline(C0, C2, y);
    }
    return { pages: page + 1 };
  }

  return generate;
  }
})();
