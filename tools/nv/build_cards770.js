/* Сборка assets/docs_nv/CARDS_COMBO_ESQ-770.pdf — «Платы расширения ESQ-770: совместная установка» (tools/nv/cards770_gen.js).
   Запуск из корня репозитория: node tools/nv/build_cards770.js   (нужен Playwright с Chromium) */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.json': 'application/json' };
(async () => {
  const b = await chromium.launch(); const page = await b.newPage();
  await page.route('http://local.build/**', r => {
    const u = new URL(r.request().url()), f = path.join(ROOT, decodeURIComponent(u.pathname));
    if (u.pathname === '/') return r.fulfill({ status: 200, contentType: 'text/html', body: '<!DOCTYPE html><meta charset="utf-8"><body></body>' });
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) return r.fulfill({ status: 404, body: '' });
    r.fulfill({ status: 200, contentType: MIME[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text()); });
  page.on('pageerror', e => console.log('[page error]', String(e)));
  await page.goto('http://local.build/');
  for (const s of ['assets/vendor/pdf-lib.min.js', 'assets/vendor/fontkit.umd.min.js', 'tkpfonts.js', 'pdfscrub.js', 'tools/nv/cards770_gen.js']) await page.addScriptTag({ url: s });
  const b64 = await page.evaluate(() => window.buildCards770());
  const out = path.join(ROOT, 'assets', 'docs_nv', 'CARDS_COMBO_ESQ-770.pdf');
  fs.writeFileSync(out, Buffer.from(b64, 'base64'));
  console.log(out, Math.round(fs.statSync(out).size / 1024) + ' КБ');
  await b.close();
})();
