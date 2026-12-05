/* Общее для конфигураторов НВ ПЧ (nv_pch.html) и НВ УПП (nv_upp.html) — то же поведение, что у конфигураторов ВВ:
   доп. строки таблицы ТКП, проверка «Составил», фоновая загрузка модулей ТКП, расшифровка маркировки,
   техописание (показать / скопировать), кнопки документации. Страница задаёт window.nvState() и window.nvTechHtml(). */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = s => parseFloat(String(s ?? '').replace(/\s/g, '').replace(',', '.'));
  const fmt = x => String(x).replace('.', ',');
  window.NVC = { $, esc, num, fmt };

  /* ===== Дополнительные строки таблицы ТКП: наименование, количество, ед. изм., цена за ед. ===== */
  function addExtraRow(r = {}, noFocus = false) {
    const box = $('tkpExtras'), row = document.createElement('div');
    row.className = 'ex-row';
    row.innerHTML =
      '<div class="ex-name"><small>Наименование</small><textarea rows="2" class="ex-n" placeholder="Например: Тормозной резистор SN-1500W80RJ"></textarea></div>' +
      '<div><small>Кол-во</small><input type="number" class="ex-q" min="1" value="1"></div>' +
      '<div><small>Ед.</small><input type="text" class="ex-u" value="шт"></div>' +
      '<div><small>Цена за ед., руб.</small><input type="text" class="ex-p" placeholder="Необязательно"></div>' +
      '<div><small>&nbsp;</small><button type="button" class="ex-del" title="Удалить строку" aria-label="Удалить строку">×</button></div>';
    row.querySelector('.ex-n').value = r.name || '';
    if (r.qty) row.querySelector('.ex-q').value = r.qty;
    if (r.unit) row.querySelector('.ex-u').value = r.unit;
    if (r.price) row.querySelector('.ex-p').value = r.price;
    row.querySelector('.ex-del').onclick = () => row.remove();
    box.appendChild(row);
    if (!noFocus) row.querySelector('.ex-n').focus();
  }
  window.addExtraRow = addExtraRow;
  window.getTkpExtras = () => Array.from(document.querySelectorAll('#tkpExtras .ex-row')).map(row => ({
    name: row.querySelector('.ex-n').value.replace(/\s+/g, ' ').trim(),
    qty: Math.max(1, parseInt(row.querySelector('.ex-q').value, 10) || 1),
    unit: row.querySelector('.ex-u').value.trim() || 'шт',
    price: num(row.querySelector('.ex-p').value) || 0
  }));

  /* ===== Расшифровка маркировки: seg = [[код, параметр, выбрано, варианты], …], sep[i] — разделитель после сегмента i ===== */
  window.nvRenderDecode = function (seg, sep) {
    $('dc-code').innerHTML = seg.map((s, i) => `<span class="dc-seg${i % 2 ? ' alt' : ''}" data-i="${i}"><b>${esc(s[0])}</b><i>${i + 1}</i></span>` +
      (sep[i] ? `<span class="dc-sep">${esc(sep[i])}</span>` : '')).join('');
    $('dc-body').innerHTML = seg.map((s, i) =>
      `<tr data-i="${i}"><td>${i + 1}</td><td class="dc-c">${esc(s[0])}</td><td>${esc(s[1])}</td><td>${esc(s[2])}${s[3] ? `<span class="dc-v">${esc(s[3])}</span>` : ''}</td></tr>`).join('');
  };
  const dcHighlight = i => document.querySelectorAll('.dc-seg, #dc-body tr').forEach(el => el.classList.toggle('hl', el.dataset.i === i));

  /* ===== Техописание ===== */
  window.toggleTechDesc = function (e) {
    e.preventDefault();
    const box = $('techdesc');
    box.innerHTML = window.nvTechHtml();
    box.style.display = (box.style.display === 'none' || box.style.display === '') ? 'block' : 'none';
    if (box.style.display === 'block') box.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  window.nvRefreshTechDesc = () => { const box = $('techdesc'); if (box && box.style.display === 'block') box.innerHTML = window.nvTechHtml(); };
  window.copyTechDesc = async function (e) {
    e.preventDefault();
    const box = $('techdesc');
    const src = (box && box.style.display === 'block' && box.innerText.trim()) ? box
      : (() => { const t = document.createElement('div'); t.style.position = 'fixed'; t.style.left = '-99999px'; t.innerHTML = window.nvTechHtml(); document.body.appendChild(t); return t; })();
    const text = src.innerText.replace(/\n{3,}/g, '\n\n').trim();
    try { await navigator.clipboard.writeText(text); alert('Описание скопировано в буфер обмена.'); }
    catch (err) {
      const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.left = '-9999px';
      document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta); alert('Описание скопировано (fallback).');
    }
    if (src !== box) document.body.removeChild(src);
  };

  /* ===== pdf-lib — только для ТКП: при первом скачивании (локальная копия, если её нет — CDN) ===== */
  window.loadPdfLib = function () {
    const add = src => new Promise((ok, fail) => { const el = document.createElement('script'); el.src = src; el.onload = ok; el.onerror = () => { el.remove(); fail(new Error('не загрузилась библиотека pdf-lib')); }; document.head.appendChild(el); });
    return window.PDFLib ? Promise.resolve(window.PDFLib) : (window.__pdfLib = window.__pdfLib ||
      add('assets/vendor/pdf-lib.min.js').catch(() => add('https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js'))
        .then(() => { if (!window.PDFLib) throw new Error('не загрузилась библиотека pdf-lib'); return window.PDFLib; })
        .catch(err => { window.__pdfLib = null; throw err; }));
  };

  /* ===== Модули ТКП грузятся в фоне после открытия страницы, а если кнопку нажали раньше — по нажатию ===== */
  (function () {
    const SRC = ['pdfscrub.js', 'tkpfonts.js', 'tkp_nv.js', 'tkp_docx.js'];
    let real = null, loading = null;
    const add = src => new Promise((ok, fail) => { const el = document.createElement('script'); el.src = src; el.onload = ok; el.onerror = () => fail(new Error('не загрузился ' + src)); document.head.appendChild(el); });
    const load = () => loading || (loading = (async () => {
      const keep = window.downloadTKP;
      for (const s of SRC) await add(s);
      real = window.downloadTKP; window.downloadTKP = keep;
    })().catch(err => { loading = null; throw err; }));
    window.downloadTKP = async function (e, fmt) {
      if (e && e.preventDefault) e.preventDefault();
      const btn = e && e.currentTarget;
      if (!real) { if (btn) btn.style.opacity = .6; try { await load(); } catch (err) { if (btn) btn.style.opacity = 1; alert('Не удалось загрузить модуль ТКП: ' + err.message); return; } }
      return real.call(this, { preventDefault() {}, currentTarget: btn }, fmt);
    };
    const idle = window.requestIdleCallback || (f => setTimeout(f, 1500));
    window.addEventListener('load', () => idle(() => load().catch(() => {})));
  })();

  /* ===== «Составил» (фамилия и инициалы) — необязательно; формат подсказывается ===== */
  function authorCheck() {
    const CAP = '[A-ZА-ЯЁ]', LET = '[A-Za-zА-Яа-яЁё]';
    const SUR = CAP + LET + '+(?:-' + CAP + LET + '+)?', INI = CAP + '\\.(?:\\s?' + CAP + '\\.)?';
    const RE_A = new RegExp('^' + SUR + '\\s+' + INI + '$'), RE_B = new RegExp('^' + INI + '\\s*' + SUR + '$');
    const HINT = 'Укажите фамилию и инициалы, например: Иванов И.И.';
    const input = $('tkpAuthor'), note = $('authorNote');
    const norm = () => (input.value || '').replace(/\s+/g, ' ').trim();
    const valid = s => RE_A.test(s) || RE_B.test(s);
    const show = msg => { if (note) { note.textContent = msg || ''; note.style.color = msg ? '#b42318' : ''; } input.classList.toggle('invalid', !!msg); };
    input.addEventListener('input', () => { if (input.classList.contains('invalid') && valid(norm())) show(''); });
    input.addEventListener('blur', () => { const s = norm(); if (s && !valid(s)) show(HINT); else if (s) show(''); });
    const st = document.createElement('style');
    st.textContent = 'input.invalid{border-color:#b42318!important;box-shadow:0 0 0 3px rgba(180,35,24,.12)!important}';
    document.head.appendChild(st);
    const orig = window.downloadTKP;
    window.downloadTKP = async function (e, fmt) {
      if (e && e.preventDefault) e.preventDefault();
      const btn = e && e.currentTarget;
      if (e) e = { preventDefault() {}, currentTarget: btn };
      // поле необязательное: пустое — ТКП без составителя; заполненное с ошибкой — только подсказка, скачивание не блокируется
      const v = norm(); show(v && !valid(v) ? HINT : '');
      return orig.call(this, e, fmt);
    };
  }

  /* ===== Кнопки документации: файла нет на сайте — понятное сообщение вместо 404 ===== */
  window.nvBindDocs = function () {
    document.querySelectorAll('a.doc-btn').forEach(a => {
      if (a.dataset.bound) return; a.dataset.bound = '1';
      fetch(a.getAttribute('href'), { method: 'HEAD', cache: 'no-store' }).then(r => { if (!r.ok) a.dataset.missing = '1'; }).catch(() => { a.dataset.missing = '1'; });
      a.addEventListener('click', e => {
        if (!a.dataset.missing) return;
        e.preventDefault();
        alert('Документ пока не загружен на сайт. Обратитесь в ООО «Элком» — пришлём его по запросу.');
      });
    });
  };
  window.nvDocLink = (file, label) => `<a class="btn btn-line doc-btn" href="assets/docs_nv/${esc(file)}" download><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 3v12m0 0l-5-5m5 5l5-5M4 19h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>${esc(label)}</a>`;
  /* дополнительные документы (платы, опции, файлы для ПЛК) — компактный список ссылок, подпись переносится */
  window.nvDocItem = (file, label) => `<a class="doc-link" href="assets/docs_nv/${esc(file)}" download><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M12 3v12m0 0l-5-5m5 5l5-5M4 19h16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>${esc(label)}</span></a>`;

  /* 3D-модель корпуса (STEP) с облака ESQ — строкой в списке документов; r — NV.model3d(…) или null */
  window.nv3dItem = r => {
    const ico = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
    if (!r) return `<span class="doc-link doc-off">${ico}<span>3D-модель корпуса — по запросу</span></span>`;
    const mb = String(r.mb).replace('.', ',');
    return r.zip ? `<a class="doc-link" href="${esc(r.url)}" download>${ico}<span>3D-модель корпуса (STEP в ZIP, ${mb} МБ)</span></a>`
      : `<a class="doc-link" href="${esc(r.url)}" target="_blank" rel="noopener" title="Файл на облаке ESQ">${ico}<span>3D-модель корпуса (STEP, ${mb} МБ)</span></a>`;
  };

  document.addEventListener('DOMContentLoaded', () => {
    /* боковая колонка «Итог + Документация» прилипает к верху экрана; если она выше экрана — к низу, чтобы её конец был виден */
    const side = document.querySelector('.side-col');
    if (side) {
      const fit = () => { side.style.top = Math.min(16, innerHeight - side.offsetHeight - 16) + 'px'; };
      if (window.ResizeObserver) new ResizeObserver(fit).observe(side);
      addEventListener('resize', fit); fit();
    }
    authorCheck();
    ['dc-code', 'dc-body'].forEach(id => {
      const box = $(id); if (!box) return;
      box.addEventListener('mouseover', e => { const el = e.target.closest('[data-i]'); if (el) dcHighlight(el.dataset.i); });
      box.addEventListener('mouseleave', () => dcHighlight(null));
    });
    const y = $('year'); if (y) y.textContent = new Date().getFullYear();
  });
})();
