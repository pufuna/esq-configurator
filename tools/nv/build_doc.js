/* Сборка документа в оформлении ТКП ESQ из HTML-текста (tools/nv/docs/*.html).
   Запуск из корня репозитория:  node tools/nv/build_doc.js tools/nv/docs/dp770.html   (нужен Playwright с Chromium)
   В HTML: <meta name="out" content="assets/docs_nv/…pdf">, <meta name="header">, <meta name="cover" content="Строка 1|Строка 2">,
   <meta name="band" content="Крупная|Средняя|Мелкая">, <meta name="photo" content="assets/…png"> (необязательно).
   1) Chromium верстает текст в листы A4 с полями рамки листа ТКП (стили — tools/nv/docs/doc.css);
   2) tools/nv/doc_gen.js кладёт их на листы-заготовки assets/upp/shell.pdf, добавляет обложку, шапку и номера листов. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.json': 'application/json' };
(async () => {
  const src = process.argv[2]; if (!src) { console.log('укажите HTML: node tools/nv/build_doc.js tools/nv/docs/имя.html'); process.exit(1); }
  const b = await chromium.launch();
  const ctx = await b.newContext();
  await ctx.route('http://local.build/**', r => {
    const u = new URL(r.request().url()), f = path.join(ROOT, decodeURIComponent(u.pathname));
    if (u.pathname === '/') return r.fulfill({ status: 200, contentType: 'text/html', body: '<!DOCTYPE html><meta charset="utf-8"><body></body>' });
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: MIME[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const log = p => { p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text()); }); p.on('pageerror', e => console.log('[page error]', String(e))); };

  // 1. текст → листы A4 (поля = внутренняя область рамки листа ТКП)
  const pg = await ctx.newPage(); log(pg);
  await pg.goto('http://local.build/' + src.replace(/\\/g, '/'));
  await pg.evaluate(() => document.fonts.ready);
  const meta = await pg.evaluate(() => Object.fromEntries([...document.querySelectorAll('meta[name]')].map(m => [m.name, m.content])));
  const pt = v => (v / 72) + 'in';
  const body = await pg.pdf({ width: pt(595.56), height: pt(842.04), margin: { top: pt(100), bottom: pt(118), left: pt(62), right: pt(46) }, printBackground: true });

  // 2. оформление
  const p2 = await ctx.newPage(); log(p2);
  await p2.goto('http://local.build/');
  for (const s of ['assets/vendor/pdf-lib.min.js', 'assets/vendor/fontkit.umd.min.js', 'tkpfonts.js', 'pdfscrub.js', 'tools/nv/doc_gen.js']) await p2.addScriptTag({ url: s });
  const o = { header: meta.header, title: meta.title || (meta.cover || '').replace('|', ' '), cover: (meta.cover || '').split('|'), band: (meta.band || '').split('|'), photo: meta.photo };
  const b64 = await p2.evaluate(([c, q]) => window.buildDoc(c, q), [body.toString('base64'), o]);
  const out = path.join(ROOT, meta.out);
  fs.writeFileSync(out, Buffer.from(b64, 'base64'));
  console.log(out, Math.round(fs.statSync(out).size / 1024) + ' КБ');
  await b.close();
})();
