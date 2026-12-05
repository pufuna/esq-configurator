/* Инструкция платы расширения в оформлении образца (лист 1 — обложка, листы 2/3 — подвал чётного/нечётного листа).
   Выполняется в браузере (tools/nv/build_card.js): window.buildCard(contentB64, { title, ref }) → base64 готового PDF.
   Обложка: с листа 1 образца убираются его рисунок, заголовок и подзаголовок, сверху — первый лист свёрстанного текста.
   Остальные листы: свёрстанная страница + подвал образца (линия, ELCOM STANDARD OF QUALITY, логотип), номер листа — Inter Light. */
(function () {
  'use strict';
  window.buildCard = async function (contentB64, o) {
    const { PDFDocument, PDFName, PDFArray, rgb } = PDFLib;
    const get = u => fetch(u).then(r => { if (!r.ok) throw new Error('нет файла ' + u); return r.arrayBuffer(); });
    const [refBuf, F] = await Promise.all([get(o.ref), window.TkpFonts.load()]);
    const ref = await PDFDocument.load(refBuf);
    const content = await PDFDocument.load(Uint8Array.from(atob(contentB64), c => c.charCodeAt(0)));
    const doc = await PDFDocument.create();
    await window.TkpFonts.attach(F, doc);
    const W = ref.getPage(0).getWidth(), H = ref.getPage(0).getHeight();
    const INK = rgb(.137255, .121569, .12549);

    /* обложка */
    const [cv] = await doc.copyPages(ref, [0]);
    const c0 = cv.node.get(PDFName.of('Contents'));
    if (c0 instanceof PDFArray) cv.node.set(PDFName.of('Contents'), doc.context.obj(c0.asArray().slice()));
    doc.addPage(cv); cv.node.normalize();
    const arr = cv.node.Contents(), n = v => +v.toFixed(2);
    const zones = [[70, 220, 352, 368], [30, 398, 404, 466], [30, 476, 282, 552]];    // рисунок, заголовок, подзаголовок образца (сверху листа)
    let op = 'q\n'; for (const [x0, y0, x1, y1] of zones) op += `0 0 ${n(W)} ${n(H)} re ${n(x0)} ${n(H - y1)} ${n(x1 - x0)} ${n(y1 - y0)} re W* n\n`;
    arr.insert(0, doc.context.register(doc.context.stream(op))); arr.push(doc.context.register(doc.context.stream('\nQ\n')));

    const emb = await doc.embedPdf(content, content.getPageIndices());
    cv.drawPage(emb[0], { x: 0, y: 0, width: W, height: H });

    /* подвал образца: полоса высотой 58 pt внизу листа (без номера листа) */
    const box = { left: 0, bottom: 0, right: W, top: 58 };
    const [fEven, fOdd] = await doc.embedPages([ref.getPage(1), ref.getPage(2)], [box, box]);
    for (let i = 1; i < emb.length; i++) {
      const p = doc.addPage([W, H]), no = i + 1, even = no % 2 === 0;
      p.drawPage(emb[i], { x: 0, y: 0, width: W, height: H });
      p.drawPage(even ? fEven : fOdd, { x: 0, y: 0 });
      // номер листа образца закрываем и пишем свой (Inter Light 10,5 pt; на чётных — слева, на нечётных — справа)
      p.drawRectangle(even ? { x: 18, y: 14, width: 26, height: 22, color: rgb(1, 1, 1) } : { x: 372, y: 14, width: 30, height: 22, color: rgb(1, 1, 1) });
      const s = String(no), z = 10.5, w = F.L.width(s, z);
      p.pushOperators(PDFLib.pushGraphicsState(), PDFLib.concatTransformationMatrix(1, 0, 0, 1, even ? 23 : 396.6 - w, 22.6));
      window.TkpFonts.draw(F, 'L', p, s, z, INK);
      p.pushOperators(PDFLib.popGraphicsState());
    }
    doc.setTitle(o.title); doc.setAuthor('ООО «Элком»'); doc.setCreator('ESQ'); doc.setProducer('ESQ');
    if (window.PdfScrub) await window.PdfScrub.scrub(doc);
    const bytes = await doc.save();
    let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  };
})();
