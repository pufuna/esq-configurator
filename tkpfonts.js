/* Шрифты ТКП: всё, что генератор дописывает на листы, выводится настоящим текстом Inter (Light, Regular, SemiBold),
   а не контурами букв — в PDF его можно выделить, найти, скопировать и исправить (Foxit, Acrobat).

   Шрифты — assets/fonts/tkp/*.ttf (Inter, кириллица и латиница, без хинтинга и замен глифов), встраиваются в ТКП целиком,
   чтобы при правке в PDF-редакторе были все буквы. Для встраивания нужен fontkit (assets/vendor/fontkit.umd.min.js,
   запасной вариант — CDN); он грузится только при скачивании ТКП, вместе с pdf-lib.

     const F = await TkpFonts.load();      // { L, R, S }: width(текст, кегль) — ширина в pt, как у pdf-lib
     await TkpFonts.attach(F, doc);         // встроить шрифты в документ pdf-lib (до вывода текста на его листы)
     TkpFonts.draw(F, 'R', page, текст, кегль, цвет)   // текст от точки (0, 0) текущей системы координат листа */
(function () {
  'use strict';
  const FILES = { L: 'Inter-Light', R: 'Inter-Regular', S: 'Inter-SemiBold' };
  const SPACES = /[    ]/g;                        // неразрывные и тонкие пробелы — обычным пробелом
  let fkP = null, fontsP = null, FK = null;

  const add = src => new Promise((ok, fail) => {
    const el = document.createElement('script'); el.src = src; el.onload = ok;
    el.onerror = () => { el.remove(); fail(new Error('не загрузилась библиотека fontkit')); };
    document.head.appendChild(el);
  });
  function loadFontkit() {
    if (window.fontkit) return Promise.resolve(window.fontkit);
    return fkP || (fkP = add('assets/vendor/fontkit.umd.min.js')
      .catch(() => add('https://cdn.jsdelivr.net/npm/@pdf-lib/fontkit@1.1.1/dist/fontkit.umd.min.js'))
      .then(() => { if (!window.fontkit) throw new Error('не загрузилась библиотека fontkit'); return window.fontkit; })
      .catch(e => { fkP = null; throw e; }));
  }

  window.TkpFonts = {
    load() {
      return fontsP || (fontsP = (async () => {
        FK = await loadFontkit();
        const list = await Promise.all(Object.entries(FILES).map(async ([k, name]) => {
          const r = await fetch('assets/fonts/tkp/' + name + '.ttf?v=2');
          if (!r.ok) throw new Error('Не найден шрифт assets/fonts/tkp/' + name + '.ttf');
          return [k, new Uint8Array(await r.arrayBuffer())];
        }));
        const F = {};
        for (const [k, bytes] of list) {
          const font = FK.create(bytes), upm = font.unitsPerEm, has = new Set(font.characterSet);
          const clean = s => {                                       // буквы, которых нет в шрифте, — заменой, а не пустым квадратом
            let out = '';
            for (const ch of String(s).replace(SPACES, ' ')) out += has.has(ch.codePointAt(0)) ? ch : ch === '€' ? 'EUR' : '?';
            return out;
          };
          // ширина — сумма ширин глифов без кернинга, как её считает и выводит pdf-lib
          const width = (s, size) => font.layout(clean(s)).glyphs.reduce((a, g) => a + g.advanceWidth, 0) * size / upm;
          F[k] = { bytes, clean, width, docs: new WeakMap() };
        }
        return F;
      })().catch(e => { fontsP = null; throw e; }));
    },
    async attach(F, doc) {
      doc.registerFontkit(FK);
      for (const k of Object.keys(F)) if (!F[k].docs.has(doc)) F[k].docs.set(doc, await doc.embedFont(F[k].bytes, { subset: false }));
    },
    draw(F, key, page, str, size, color) {
      const f = F[key], font = f && f.docs.get(page.doc);
      if (!font) throw new Error('шрифт ' + key + ' не встроен в документ листа (TkpFonts.attach)');
      page.drawText(f.clean(str), { x: 0, y: 0, size, font, color });
    }
  };
})();
