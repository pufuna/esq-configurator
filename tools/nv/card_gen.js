/* Инструкция платы расширения в оформлении образца (лист 1 — обложка, листы 2/3 — подвал чётного/нечётного листа).
   Выполняется в браузере (tools/nv/build_card.js): window.buildCard(contentB64, { title, ref, cover }) → base64 готового PDF.
   Обложка: заготовка cover (лист 1 образца без рисунка, заголовка и подзаголовка), сверху — первый лист свёрстанного текста.
   Остальные листы: свёрстанная страница + подвал образца (линия, ELCOM STANDARD OF QUALITY, логотип), номер листа — Inter Light. */
(function () {
  'use strict';
  window.buildCard = async function (contentB64, o) {
    const { PDFDocument, rgb } = PDFLib;
    const get = u => fetch(u).then(r => { if (!r.ok) throw new Error('нет файла ' + u); return r.arrayBuffer(); });
    const [refBuf, coverBuf, F] = await Promise.all([get(o.ref), get(o.cover), window.TkpFonts.load()]);
    const ref = await PDFDocument.load(refBuf), cover = await PDFDocument.load(coverBuf);
    const content = await PDFDocument.load(Uint8Array.from(atob(contentB64), c => c.charCodeAt(0)));
    const doc = await PDFDocument.create();
    await window.TkpFonts.attach(F, doc);
    const W = ref.getPage(0).getWidth(), H = ref.getPage(0).getHeight();
    const INK = rgb(.137255, .121569, .12549);

    /* обложка: заготовка tools/nv/cards/cover.pdf (лист 1 образца без рисунка и заголовков, make_cover.py) */
    const [cv] = await doc.copyPages(cover, [0]);
    doc.addPage(cv);

    let emb = await doc.embedPdf(content, content.getPageIndices());
    if (o.vendor) {   // листы инструкции производителя после обложки (свёрстанные листы, кроме обложки, не используются)
      const v = await PDFDocument.load(Uint8Array.from(atob(o.vendor), c => c.charCodeAt(0)));
      emb = [emb[0], ...await doc.embedPdf(v, v.getPageIndices())];
    }
    cv.drawPage(emb[0], { x: 0, y: 0, width: W, height: H });

    /* подвал образца: полоса высотой 58 pt внизу листа (без номера листа) */
    const box = { left: 0, bottom: 0, right: W, top: 58 };
    const [fEven, fOdd] = await doc.embedPages([ref.getPage(1), ref.getPage(2)], [box, box]);
    for (let i = 1; i < emb.length; i++) {
      const lab = o.nums ? o.nums[i] || '-' : String(i + 1), p = doc.addPage([W, H]);
      p.drawPage(emb[i], { x: 0, y: 0, width: W, height: H });
      if (lab === 'x') continue;                                   // лист без подвала
      const no = lab === '-' ? i + 1 : +lab, even = no % 2 === 0;
      p.drawPage(even ? fEven : fOdd, { x: 0, y: 0 });
      // номер листа образца закрываем и пишем свой (Inter Light 10,5 pt; на чётных — слева, на нечётных — справа)
      p.drawRectangle(even ? { x: 18, y: 14, width: 26, height: 22, color: rgb(1, 1, 1) } : { x: 372, y: 14, width: 30, height: 22, color: rgb(1, 1, 1) });
      if (lab === '-') continue;                                   // подвал без номера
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
