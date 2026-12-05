/* Инструкция платы расширения ESQ в оформлении «Плата связи Modbus TCP EN-TCP02» (assets/docs_nv/TCP_ESQ_F790.pdf).
   Запуск из корня репозитория:  node tools/nv/build_card.js tools/nv/cards/tcp770.html   (нужны Playwright с Chromium и pdftotext)
   В HTML: <meta name="out" content="assets/docs_nv/…pdf">, <meta name="title">; первая <section class="cover"> — обложка,
   <nav class="toc"></nav> — содержание (строится из h1/h2 с номерами листов), дальше текст (стили — tools/nv/cards/card.css).
   1) Chromium верстает листы A5 (два прохода: второй — с номерами листов в содержании);
   2) tools/nv/card_gen.js кладёт обложку на обложку образца, к остальным листам добавляет подвал образца и номер листа;
   Готовая инструкция производителя: <meta name="vendor" content="tools/nv/cards/src/….pdf"> — её листы (без обложки и подвала,
   tools/nv/cards/vendor_body.py) идут после обложки; <meta name="nums" content="-,1,2,…"> — номера листов в подвале
   ("-" — подвал без номера, "x" — без подвала; по умолчанию — номер листа по порядку).
   3) tools/nv/pdf_palette.py переводит картинки до 256 цветов в палитру (меньше файл, пиксели те же). */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const norm = s => s.replace(/[\s ]+/g, '').replace(/[«»"“”]/g, '').toLowerCase();
(async () => {
  const src = process.argv[2]; if (!src) { console.log('укажите HTML: node tools/nv/build_card.js tools/nv/cards/имя.html'); process.exit(1); }
  const b = await chromium.launch();
  const ctx = await b.newContext();
  await ctx.route('http://local.build/**', r => {
    const u = new URL(r.request().url()), f = path.join(ROOT, decodeURIComponent(u.pathname));
    if (u.pathname === '/') return r.fulfill({ status: 200, contentType: 'text/html', body: '<!DOCTYPE html><meta charset="utf-8"><body></body>' });
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) { console.log('нет файла', u.pathname); return r.fulfill({ status: 404, body: '' }); }
    r.fulfill({ status: 200, contentType: MIME[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
  const log = p => { p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text()); }); p.on('pageerror', e => console.log('[page error]', String(e))); };

  const pg = await ctx.newPage(); log(pg);
  await pg.goto('http://local.build/' + src.replace(/\\/g, '/'));
  await pg.evaluate(() => document.fonts.ready);
  const meta = await pg.evaluate(() => Object.fromEntries([...document.querySelectorAll('meta[name]')].map(m => [m.name, m.content])));
  // содержание: h1 и h2 после блока содержания (h1.notoc / h2.notoc — пропустить)
  const heads = await pg.evaluate(() => {
    const toc = document.querySelector('nav.toc'); if (!toc) return [];
    const hs = [...document.querySelectorAll('h1, h2')].filter(h => !h.closest('.toc') && !h.classList.contains('notoc') && (toc.compareDocumentPosition(h) & 4));
    if (hs.length > 16) toc.classList.add('compact');
    toc.innerHTML = '<h1 class="notoc">Содержание</h1>' + hs.map((h, i) => `<a class="${h.tagName === 'H1' ? 'l1' : 'l2'}"><span class="t">${h.textContent}</span><span class="d"></span><span class="n" data-i="${i}">0</span></a>`).join('');
    return hs.map(h => h.textContent);
  });
  const render = () => pg.pdf({ preferCSSPageSize: true, printBackground: true });
  let body = await render();
  if (heads.length) {
    const tmp = path.join(os.tmpdir(), 'card_' + process.pid + '.pdf'); fs.writeFileSync(tmp, body);
    const pages = execFileSync('pdftotext', ['-layout', tmp, '-'], { maxBuffer: 1 << 26 }).toString().split('\f').map(norm);
    fs.unlinkSync(tmp);
    const tocLast = pages.findIndex((t, i) => i > 0 && !t.startsWith('содержание')) ;      // первый лист после содержания
    let from = Math.max(tocLast, 2), nums = [];
    for (const h of heads) {
      const k = norm(h); let n = pages.findIndex((t, i) => i >= from && t.includes(k));
      if (n < 0) { console.log('не найден заголовок для содержания:', h); n = from; } else from = n;
      nums.push(n + 1);
    }
    await pg.evaluate(ns => ns.forEach((n, i) => { document.querySelector(`.toc .n[data-i="${i}"]`).textContent = n; }), nums);
    body = await render();
  }

  let vendor = '';
  if (meta.vendor) {
    const tmp = path.join(os.tmpdir(), 'vendor_' + process.pid + '.pdf');
    execFileSync('python3', [path.join(__dirname, 'cards', 'vendor_body.py'), path.join(ROOT, meta.vendor), tmp], { stdio: 'inherit' });
    vendor = fs.readFileSync(tmp).toString('base64'); fs.unlinkSync(tmp);
  }
  const p2 = await ctx.newPage(); log(p2);
  await p2.goto('http://local.build/');
  for (const s of ['assets/vendor/pdf-lib.min.js', 'assets/vendor/fontkit.umd.min.js', 'tkpfonts.js', 'pdfscrub.js', 'tools/nv/card_gen.js']) await p2.addScriptTag({ url: s });
  const b64 = await p2.evaluate(([c, q]) => window.buildCard(c, q), [body.toString('base64'), { title: meta.title || '', ref: meta.ref || 'assets/docs_nv/TCP_ESQ_F790.pdf', cover: meta.cover || 'tools/nv/cards/cover.pdf', vendor, nums: meta.nums ? meta.nums.split(',').map(x => x.trim()) : null }]);
  const out = path.join(ROOT, meta.out);
  fs.writeFileSync(out, Buffer.from(b64, 'base64'));
  try { execFileSync('python3', [path.join(__dirname, 'pdf_palette.py'), out], { stdio: 'inherit' }); }   // снимки экрана — в палитру
  catch (e) { console.log('pdf_palette.py не выполнен (нужны python3, pikepdf, numpy) — PDF не сжат'); }
  console.log(out, Math.round(fs.statSync(out).size / 1024) + ' КБ');
  await b.close();
})();
