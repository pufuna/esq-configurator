/* Документ в оформлении ТКП ESQ (обложка + листы с рамкой) из страниц, свёрстанных Chromium (tools/nv/build_doc.js).
   Выполняется в браузере: листы-заготовки — assets/upp/shell.pdf, шрифт шапки и обложки — Inter (tkpfonts.js).
   window.buildDoc(contentB64, o) → base64 готового PDF.
   o: { header: 'ПЛАТА PROFIBUS SD6-DP-01', cover: ['СТРОКА 1', 'СТРОКА 2'], band: ['Крупная строка', 'Средняя', 'Мелкая'], photo: 'assets/…png' } */
(function () {
  'use strict';
  window.buildDoc = async function (contentB64, o) {
    const { PDFDocument, PDFName, PDFArray, rgb, pushGraphicsState, popGraphicsState, concatTransformationMatrix } = PDFLib;
    const TEAL = rgb(10 / 255, 105 / 255, 114 / 255), WHITE = rgb(1, 1, 1), ORANGE = rgb(242 / 255, 105 / 255, 40 / 255), BAND = rgb(.0392, .412, .447);
    const get = u => fetch(u).then(r => { if (!r.ok) throw new Error('нет файла ' + u); return r.arrayBuffer(); });
    const [shellBuf, F] = await Promise.all([get('assets/upp/shell.pdf'), window.TkpFonts.load()]);
    const shell = await PDFDocument.load(shellBuf);
    const content = await PDFDocument.load(Uint8Array.from(atob(contentB64), c => c.charCodeAt(0)));
    const W = (t, f, z) => F[f].width(String(t), z);
    const doc = await PDFDocument.create();
    await window.TkpFonts.attach(F, doc);
    const pages = [], slots = new Map();
    const addPage = async kind => {
      const [p] = await doc.copyPages(shell, [{ cover: 0, plain: 5 }[kind]]);
      const c = p.node.get(PDFName.of('Contents'));
      if (c instanceof PDFArray) p.node.set(PDFName.of('Contents'), doc.context.obj(c.asArray().slice()));
      doc.addPage(p); pages.push(p);
      p.node.normalize(); const arr = p.node.Contents();
      const pre = doc.context.register(doc.context.stream(' ')), post = doc.context.register(doc.context.stream(' '));
      arr.insert(0, pre); arr.push(post); slots.set(p, { pre, post, zones: [] });
      return p;
    };
    const mask = (p, x0, y0, x1, y1) => slots.get(p).zones.push([x0, y0, x1, y1]);
    const put = (p, str, x, y, size, q = {}) => {
      str = String(str); if (!str) return 0;
      const f = q.f || 'L', w0 = W(str, f, size); let hs = 1; if (q.maxW && w0 > q.maxW) hs = q.maxW / w0;
      p.pushOperators(pushGraphicsState(), concatTransformationMatrix(hs, 0, 0, 1, x, p.getHeight() - y));
      window.TkpFonts.draw(F, f, p, str, size, q.c || TEAL);
      p.pushOperators(popGraphicsState());
      return w0 * hs;
    };
    const header = p => {                                        // в шапке — название документа и номер листа (без кружка)
      mask(p, 170, 34, 562, 66);
      const sp = 2.1, z = 12.7, chars = [...o.header], tw = chars.reduce((a, ch) => a + W(ch, 'R', z) + sp, -sp);
      let x = 512 - tw; for (const ch of chars) { put(p, ch, x, 57, z, { f: 'R' }); x += W(ch, 'R', z) + sp; }
      put(p, String(pages.indexOf(p)), 535, 57, 12.7, { f: 'R' });
    };

    /* обложка */
    const cv = await addPage('cover');
    mask(cv, 30, 545, 540, 630);
    o.cover.forEach((t, i) => put(cv, t, 38.2, 578 + i * 39 - (o.cover.length > 2 ? 39 : 0), 30, { f: 'S', c: ORANGE, maxW: 500 }));
    mask(cv, 0, 712, 595.56, 768);
    cv.drawRectangle({ x: 1.44, y: cv.getHeight() - 768, width: 592.38, height: 56, color: BAND, borderWidth: 0 });
    const b0w = W(o.band[0], 'R', 20) + 10;
    cv.drawRectangle({ x: 36, y: cv.getHeight() - 708, width: Math.min(520, b0w), height: 26, color: BAND, borderWidth: 0 });
    put(cv, o.band[0], 39.2, 699.8, 20, { f: 'R', c: WHITE, maxW: 512 });
    if (o.band[1]) put(cv, o.band[1], 38.6, 727.5, 15.5, { f: 'R', c: WHITE, maxW: 515 });
    if (o.band[2]) put(cv, o.band[2], 37.6, 758.7, 11, { f: 'R', c: WHITE, maxW: 515 });
    mask(cv, 20, 194.2, 279, 513.6);                             // фото шкафа из заготовки
    if (o.photo) try {
      const buf = await get(o.photo), im = /\.png$/i.test(o.photo) ? await doc.embedPng(buf) : await doc.embedJpg(buf);
      const k = Math.min(230 / im.width, 280 / im.height), w = im.width * k, h = im.height * k;
      cv.drawImage(im, { x: 149.5 - w / 2, y: cv.getHeight() - 354 - h / 2, width: w, height: h });
    } catch (e) { console.warn(e); }

    /* листы с текстом: свёрстанная страница целиком поверх заготовки (у Chromium фон страницы прозрачный) */
    const emb = await doc.embedPdf(content, content.getPageIndices());
    for (const ep of emb) {
      const p = await addPage('plain'); header(p);
      p.drawPage(ep, { x: 0, y: 0, width: p.getWidth(), height: p.getHeight() });
    }

    for (const [p, sl] of slots) {
      if (!sl.zones.length) continue;
      const H = p.getHeight(), Wd = p.getWidth(), n = v => +v.toFixed(2);
      let op = 'q\n'; for (const [x0, y0, x1, y1] of sl.zones) op += `0 0 ${n(Wd)} ${n(H)} re ${n(x0)} ${n(H - y1)} ${n(x1 - x0)} ${n(y1 - y0)} re W* n\n`;
      doc.context.assign(sl.pre, doc.context.stream(op)); doc.context.assign(sl.post, doc.context.stream('\nQ\n'));
    }
    doc.setTitle(o.title || o.header); doc.setAuthor('ООО «Элком»'); doc.setCreator('ESQ'); doc.setProducer('ESQ');
    if (window.PdfScrub) await window.PdfScrub.scrub(doc);
    const bytes = await doc.save();
    let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  };
})();
