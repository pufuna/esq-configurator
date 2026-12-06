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

  /* ===== Цены опций и доп. оборудования (у каждой строки ТКП — своя цена). Хранятся в скрытом поле optPriceMap (сохраняется с формой) ===== */
  const optKey = name => String(name).replace(/\. Арт\..*$/, '').trim();
  const priceMap = () => { try { return JSON.parse(($('optPriceMap') || {}).value || '{}') || {}; } catch (e) { return {}; } };
  window.nvApplyOptPrices = rows => { const m = priceMap(); rows.forEach(r => { r.price = num(m[optKey(r.name)]) || 0; }); return rows; };
  window.nvRenderOptPrices = function (rows) {
    const box = $('optPrices'), wrap = $('optPriceBox'); if (!box) return;
    const keys = rows.map(r => optKey(r.name)), sig = keys.join('|') + '#' + rows.map(r => r.qty).join(',');
    wrap.style.display = rows.length ? '' : 'none';
    if (box.dataset.sig === sig) return;                                 // список не изменился — поля не пересоздаём (фокус остаётся)
    box.dataset.sig = sig;
    const m = priceMap();
    box.innerHTML = rows.map((r, i) => `<div class="op-row"><div class="op-name">${esc(keys[i])}<small>${r.qty} ${esc(r.unit || 'шт')}</small></div>` +
      `<input type="text" class="op-p" data-k="${esc(keys[i])}" placeholder="Цена за ед." value="${esc(m[keys[i]] || '')}"></div>`).join('');
    box.querySelectorAll('.op-p').forEach(inp => inp.addEventListener('input', () => {
      const mm = priceMap(); const v = inp.value.trim(); if (v) mm[inp.dataset.k] = v; else delete mm[inp.dataset.k];
      $('optPriceMap').value = JSON.stringify(mm);
    }));
  };

  /* ===== Несколько ПЧ/УПП в одном ТКП: снимок формы (formstate.js) + количество и цена ===== */
  function addTkpModelRow(m) {
    const box = $('tkpModels'); if (!box) return;
    const row = document.createElement('div');
    row.className = 'md-row'; row.dataset.cfg = JSON.stringify(m.cfg || {}); row.dataset.mark = m.mark || ''; row.dataset.summary = m.summary || '';
    row.innerHTML = '<div class="md-mark"></div>' +
      '<div><small>Кол-во</small><input type="number" class="md-q" min="1" value="1"></div>' +
      '<div><small>Цена за ед., руб.</small><input type="text" class="md-p" placeholder="Необязательно"></div>' +
      '<div><button type="button" class="md-del" title="Убрать позицию из ТКП" aria-label="Убрать позицию из ТКП">×</button></div>';
    row.querySelector('.md-mark').textContent = m.mark || '';
    if (m.summary) { const sm = document.createElement('small'); sm.textContent = m.summary; row.querySelector('.md-mark').appendChild(sm); }
    if (m.qty) row.querySelector('.md-q').value = m.qty;
    if (m.price) row.querySelector('.md-p').value = m.price;
    row.querySelector('.md-del').onclick = () => { row.remove(); updateModelsNote(); };
    box.appendChild(row); updateModelsNote();
  }
  function updateModelsNote() {
    const n = document.querySelectorAll('#tkpModels .md-row').length, b = document.querySelector('.md-add');
    if (b) b.textContent = n ? '+ Добавить текущую позицию в ТКП (в списке: ' + n + ')' : '+ Добавить текущую позицию в ТКП';
  }
  window.addModelToTkp = function () {
    const cfg = window.FormStateSnapshot ? window.FormStateSnapshot() : {};
    Object.keys(cfg).forEach(k => { if (/^(tkpAuthor|tkpQty|tkpPrice|mp[A-Z]|br[A-Z])/.test(k)) delete cfg[k]; });   // составитель общий, кол-во и цена — в строке списка
    const mark = $('result').textContent.trim();
    if ([...document.querySelectorAll('#tkpModels .md-row')].some(r => r.dataset.mark === mark) && !confirm('Позиция ' + mark + ' уже в списке. Добавить ещё раз?')) return;
    addTkpModelRow({ cfg, mark, qty: Math.max(1, parseInt($('tkpQty').value, 10) || 1), price: $('tkpPrice').value.trim(), summary: ($('old-result') || {}).textContent ? $('old-result').textContent.trim() : '' });
  };
  window.addTkpModelRow = addTkpModelRow;
  window.getTkpModels = () => Array.from(document.querySelectorAll('#tkpModels .md-row')).map(row => ({
    cfg: JSON.parse(row.dataset.cfg || '{}'), mark: row.dataset.mark, summary: row.dataset.summary,
    qty: Math.max(1, parseInt(row.querySelector('.md-q').value, 10) || 1), price: String(row.querySelector('.md-p').value).trim()
  }));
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

  /* 3D-модель корпуса: строка «скачать STEP» и кнопка «Посмотреть в 3D» в списке документов; r — NV.model3d(…) или null, title — подпись окна */
  window.nv3dItem = (r, title) => {
    const ico = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
    if (!r) return `<span class="doc-link doc-off">${ico}<span>3D-модель корпуса — по запросу</span></span>`;
    const mb = String(r.mb).replace('.', ',');
    const dl = r.gen ? `<span class="doc-link doc-off">${ico}<span>3D-модель построена по габаритному чертежу; STEP — по запросу</span></span>` : r.zip ? `<a class="doc-link" href="${esc(r.url)}" download>${ico}<span>3D-модель корпуса (STEP в ZIP, ${mb} МБ)</span></a>`
      : `<a class="doc-link" href="${esc(r.url)}" target="_blank" rel="noopener" title="Файл на облаке ESQ">${ico}<span>3D-модель корпуса (STEP, ${mb} МБ)</span></a>`;
    return `<button type="button" class="btn btn-teal v3d-open" data-view="${esc(r.view)}" data-url="${esc(r.url)}" data-zip="${r.zip ? 1 : ''}" data-mb="${esc(mb)}" data-title="${esc(title || '')}">`
      + `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>Посмотреть в 3D</button>` + dl;
  };

  /* ===== Окно 3D-просмотра — поверх страницы в этой же вкладке; three.js (assets/vendor/three3d.min.js) грузится при первом открытии ===== */
  (function () {
    let lib = null, box = null, ctx = null;
    const loadLib = () => lib || (lib = new Promise((ok, fail) => {
      const el = document.createElement('script'); el.src = 'assets/vendor/three3d.min.js';
      el.onload = () => window.ESQ3D ? ok(window.ESQ3D) : fail(new Error('нет ESQ3D')); el.onerror = () => { lib = null; fail(new Error('не загрузилась библиотека 3D')); };
      document.head.appendChild(el);
    }));
    function build() {
      box = document.createElement('div'); box.className = 'v3d-back'; box.hidden = true;
      box.innerHTML = `<div class="v3d card" role="dialog" aria-modal="true" aria-labelledby="v3dTitle">
        <div class="v3d-head"><div><h2 id="v3dTitle">3D-модель корпуса</h2><div class="lead" id="v3dSub"></div></div>
          <button type="button" class="v3d-x" aria-label="Закрыть" title="Закрыть (Esc)">×</button></div>
        <div class="v3d-stage" id="v3dStage"><div class="v3d-msg" id="v3dMsg">Загрузка модели…</div>
          <div class="v3d-tools" id="v3dTools" hidden>
            <button type="button" class="v3d-tool" id="v3dDims" aria-pressed="false">Габариты</button>
            <button type="button" class="v3d-tool" id="v3dHoles" aria-pressed="false" hidden>Отверстия</button>
            <button type="button" class="v3d-tool" id="v3dUndo" disabled>Вернуть деталь</button>
            <button type="button" class="v3d-tool" id="v3dAll" disabled>Вернуть все</button>
          </div><div class="v3d-toast" id="v3dToast" hidden></div></div>
        <div class="v3d-foot"><span class="v3d-hint">Вращение — мышью или пальцем, масштаб — колесом, сдвиг — правой кнопкой. Нажмите на крышку или другую деталь — она снимется, внутренности станут видны. «Отверстия» — наведите на отверстие, будут диаметр и глубина.</span>
          <div class="v3d-btns"><button type="button" class="btn btn-line" id="v3dReset">Исходный вид</button><a class="btn btn-primary" id="v3dDl">Скачать STEP</a></div></div>
      </div>`;
      document.body.appendChild(box);
      box.addEventListener('mousedown', e => { if (e.target === box) close(); });
      box.querySelector('.v3d-x').addEventListener('click', close);
      box.querySelector('#v3dReset').addEventListener('click', () => ctx && ctx.reset());
      box.querySelector('#v3dDims').addEventListener('click', () => ctx && ctx.dims && ctx.dims());
      box.querySelector('#v3dHoles').addEventListener('click', () => ctx && ctx.holes && ctx.holes());
      box.querySelector('#v3dUndo').addEventListener('click', () => ctx && ctx.undo && ctx.undo());
      box.querySelector('#v3dAll').addEventListener('click', () => ctx && ctx.all && ctx.all());
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden) close(); });
    }
    function close() {
      box.hidden = true; document.documentElement.classList.remove('v3d-lock');
      if (ctx) { ctx.stop(); ctx = null; }
    }
    async function open(b) {
      if (!box) build();
      const d = b.dataset, dl = box.querySelector('#v3dDl'), msg = box.querySelector('#v3dMsg'), stage = box.querySelector('#v3dStage');
      box.querySelector('#v3dSub').textContent = d.title;
      dl.hidden = !d.url; dl.href = d.url; dl.textContent = 'Скачать STEP' + (d.zip ? ' (ZIP, ' : ' (') + d.mb + ' МБ)';
      if (d.zip) { dl.setAttribute('download', ''); dl.removeAttribute('target'); } else { dl.removeAttribute('download'); dl.target = '_blank'; dl.rel = 'noopener'; }
      stage.querySelectorAll('canvas, .v3d-dim').forEach(c => c.remove()); msg.textContent = 'Загрузка модели…'; msg.hidden = false;
      const tools = box.querySelector('#v3dTools'), bDims = box.querySelector('#v3dDims'), bHoles = box.querySelector('#v3dHoles'), bUndo = box.querySelector('#v3dUndo'), bAll = box.querySelector('#v3dAll'), toast = box.querySelector('#v3dToast');
      tools.hidden = true; toast.hidden = true; bDims.setAttribute('aria-pressed', 'false'); bHoles.setAttribute('aria-pressed', 'false'); bHoles.textContent = 'Отверстия'; bHoles.hidden = true; bUndo.disabled = bAll.disabled = true;
      box.hidden = false; document.documentElement.classList.add('v3d-lock'); box.querySelector('.v3d-x').focus();
      const my = {}; if (ctx) ctx.stop(); ctx = my;
      try {
        const T = await loadLib(); if (ctx !== my) return;
        const W = () => stage.clientWidth, H = () => stage.clientHeight;
        const ren = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
        ren.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); ren.setSize(W(), H()); ren.outputColorSpace = T.SRGBColorSpace;
        stage.appendChild(ren.domElement);
        const sc = new T.Scene(); sc.background = new T.Color(0xf3f8f8);
        sc.add(new T.HemisphereLight(0xffffff, 0x9aa7ad, 2.2));
        const l1 = new T.DirectionalLight(0xffffff, 2.2); l1.position.set(1.5, 2.5, 3); sc.add(l1);
        const l2 = new T.DirectionalLight(0xffffff, 0.8); l2.position.set(-3, 1, -2); sc.add(l2);
        const cam = new T.PerspectiveCamera(30, W() / H(), 0.001, 100);
        const ctl = new T.OrbitControls(cam, ren.domElement); ctl.enableDamping = true; ctl.dampingFactor = 0.12;
        let raf = 0, home = null, labels = [];
        const loop = () => { raf = requestAnimationFrame(loop); ctl.update(); ren.render(sc, cam);
          for (const [el, p] of labels) { const v = p.clone().project(cam); el.style.left = ((v.x + 1) / 2 * W()) + 'px'; el.style.top = ((1 - v.y) / 2 * H()) + 'px'; el.hidden = v.z > 1; } };
        const fit = () => { ren.setSize(W(), H()); cam.aspect = W() / H(); cam.updateProjectionMatrix(); };
        const ro = new ResizeObserver(fit); ro.observe(stage);
        my.stop = () => { clearTimeout(my.tt); cancelAnimationFrame(raf); ro.disconnect(); ctl.dispose(); ren.dispose(); ren.forceContextLoss && ren.forceContextLoss(); ren.domElement.remove(); };
        my.reset = () => { if (!home) return; cam.position.copy(home[0]); ctl.target.copy(home[1]); ctl.update(); };
        loop();
        const g = await new Promise((ok, fail) => new T.GLTFLoader().setMeshoptDecoder(T.MeshoptDecoder).load(d.view, ok, undefined, fail));
        if (ctx !== my) return;
        const o = g.scene, edge = new T.LineBasicMaterial({ color: 0x3d4a50, transparent: true, opacity: 0.55 });
        o.traverse(m => { if (m.isMesh) { if (!m.geometry.attributes.normal) m.geometry.computeVertexNormals(); m.material = new T.MeshStandardMaterial({ color: m.material.color, metalness: 0.15, roughness: 0.6, side: 2 });
          m.add(new T.LineSegments(new T.EdgesGeometry(m.geometry, 35), edge)); } });
        sc.add(o);
        const bb = new T.Box3().setFromObject(o), c = bb.getCenter(new T.Vector3()), sz = bb.getSize(new T.Vector3()), r = sz.length() / 2;
        o.position.sub(c);
        const dist = r / Math.sin(cam.fov * Math.PI / 360) * 1.15;
        home = [new T.Vector3(0.55, 0.38, 1).normalize().multiplyScalar(dist), new T.Vector3(0, 0, 0)];
        cam.near = dist / 100; cam.far = dist * 10; cam.updateProjectionMatrix();
        ctl.minDistance = r * 0.3; ctl.maxDistance = dist * 4; my.reset();
        /* снятие деталей: крупные детали в GLB — именованные узлы (tools/nv/build_3d_view.js); «Пульт…» — части одного пульта
           (GLTFLoader убирает из имён «:» и пробелы: «Пульт:3» → «Пульт3») */
        const groups = new Map(), meshes = [], removed = [];
        const gk = nm => /^Пульт/.test(nm) ? 'Пульт' : nm.replace(/_н\d+$/, '');     // «Деталь_7_н2» — наклейка на детали 7, снимается с ней
        o.traverse(n => { if (/^(Деталь|Пульт)/.test(n.name)) { const k = gk(n.name); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(n); } if (n.isMesh) meshes.push(n); });
        const vis = m => { for (let n = m; n; n = n.parent) if (!n.visible) return false; return true; };
        const keyOf = m => { for (let n = m; n && n !== o; n = n.parent) if (n.name && groups.has(gk(n.name))) return gk(n.name); return null; };
        const ray = new T.Raycaster(), pt = new T.Vector2();
        const pick = e => { const r = ren.domElement.getBoundingClientRect(); pt.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
          ray.setFromCamera(pt, cam); const h = ray.intersectObjects(meshes.filter(vis), false)[0]; return h ? h.object : null; };
        const say = t => { toast.textContent = t; toast.hidden = false; clearTimeout(my.tt); my.tt = setTimeout(() => { toast.hidden = true; }, 2200); };
        const holeSync = { f: () => {} };
        const sync = () => { bUndo.disabled = bAll.disabled = !removed.length; box.dataset.removed = removed.join('|'); holeSync.f(); };
        let lit = null;
        const light = k => { if (k === lit) return; const set = (key, v) => key && groups.get(key).forEach(n => n.traverse(m => { if (m.isMesh) m.material.emissive.setHex(v); }));
          set(lit, 0x000000); set(k, 0x1f6b70); lit = k; ren.domElement.style.cursor = k ? 'pointer' : ''; };
        let down = null;
        ren.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY, e.button]; });
        ren.domElement.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'touch') return;
          if (holeSync.hover && holeSync.hover(e)) { light(null); ren.domElement.style.cursor = 'pointer'; return; } const m = pick(e); light(m && keyOf(m)); });
        ren.domElement.addEventListener('pointerleave', () => light(null));
        ren.domElement.addEventListener('pointerup', e => {
          if (!down || down[2] !== 0 || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
          if (holeSync.click && holeSync.click(e)) return;
          const m = pick(e); if (!m) return; const k = keyOf(m);
          if (!k) { say('Эта мелкая деталь не снимается'); return; }
          light(null); groups.get(k).forEach(n => { n.visible = false; }); removed.push(k); sync();
        });
        my.undo = () => { const k = removed.pop(); if (k) groups.get(k).forEach(n => { n.visible = true; }); sync(); };
        my.all = () => { while (removed.length) my.undo(); };
        /* габариты: корпус модели и размеры по документации (JSON рядом с GLB) — размерные линии Ш, В, Г */
        const meta = await fetch(d.view.replace(/\.glb$/, '.json')).then(r => r.ok ? r.json() : null).catch(() => null);
        if (ctx !== my) return;
        const dimGrp = new T.Group(); dimGrp.visible = false; sc.add(dimGrp);
        if (meta && meta.body) {
          const [a, b] = meta.body.map(v => new T.Vector3(...v).sub(c)), off = r * 0.08, tk = r * 0.03, mat = new T.LineBasicMaterial({ color: 0xe8711a, depthTest: false });
          const val = k => Math.round((meta.doc || meta.model)[k] * 10) / 10;
          const dim = (p, q, n, txt) => {          // линия p→q с выносными засечками по направлению n
            const pts = [p.clone().addScaledVector(n, tk), p.clone().addScaledVector(n, -tk), p, q, q.clone().addScaledVector(n, tk), q.clone().addScaledVector(n, -tk)];
            const gm = new T.BufferGeometry().setFromPoints(pts); gm.setIndex([0, 1, 2, 3, 4, 5]);
            const ln = new T.LineSegments(gm, mat); ln.renderOrder = 10; dimGrp.add(ln);
            const el = document.createElement('div'); el.className = 'v3d-dim'; el.textContent = txt; el.hidden = true; stage.appendChild(el);
            labels.push([el, p.clone().add(q).multiplyScalar(0.5)]);
          };
          dim(new T.Vector3(a.x, a.y - off, b.z + off), new T.Vector3(b.x, a.y - off, b.z + off), new T.Vector3(0, 1, 0), 'Ш ' + String(val(0)).replace('.', ',') + ' мм');
          dim(new T.Vector3(a.x - off, a.y, b.z), new T.Vector3(a.x - off, b.y, b.z), new T.Vector3(1, 0, 0), 'В ' + String(val(1)).replace('.', ',') + ' мм');
          dim(new T.Vector3(b.x + off, a.y - off, a.z), new T.Vector3(b.x + off, a.y - off, b.z), new T.Vector3(0, 1, 0), 'Г ' + String(val(2)).replace('.', ',') + ' мм');
          const lab = labels.slice();
          my.dims = () => { dimGrp.visible = !dimGrp.visible; bDims.setAttribute('aria-pressed', String(dimGrp.visible));
            if (dimGrp.visible && !meta.doc) say('Размеры по 3D-модели: в каталоге для этой мощности указан другой корпус');
            lab.forEach(x => { x[0].style.display = dimGrp.visible ? '' : 'none'; }); };
          lab.forEach(x => { x[0].style.display = 'none'; });
          bDims.hidden = false;
        } else bDims.hidden = true;
        /* круглые отверстия (кабельные вводы, крепёж — tools/nv/holes3d.js): ровная кромка поверх сетки GLB, где окружность —
           многоугольник; кнопка «Отверстия» — при наведении на отверстие его диаметр и глубина */
        if (meta && meta.holes && meta.holes.length) {
          const fmt = v => String(v).replace('.', ',');
          const san = n => n.replace(/\s/g, '_').replace(/[\[\]\.:\/]/g, '');          // имя узла так, как его оставляет GLTFLoader
          const rimMat = new T.MeshBasicMaterial({ color: 0x23292c, side: 2, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
          const pickMat = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: 2 });   // невидимый диск — наводить можно на всё отверстие
          const hotMat = new T.MeshBasicMaterial({ color: 0xe8711a, side: 2, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
          const lift = r * 0.0006, holes = meta.holes.map((h, i) => {
            const R = h.d / 2000, n = new T.Vector3(...h.n), c = new T.Vector3(...h.c), grp = new T.Group(), rims = [], picks = [];
            const rim = (at, dir) => { const m = new T.Mesh(new T.RingGeometry(R * (1 - (h.d < 8 ? 0.16 : h.d < 20 ? 0.1 : 0.06)), R, 64), rimMat); m.position.copy(at).addScaledVector(dir, lift);
              m.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), dir); m.renderOrder = 2; grp.add(m);
              const d = new T.Mesh(new T.CircleGeometry(R, 32), pickMat); d.position.copy(m.position); d.quaternion.copy(m.quaternion); d.userData.hole = i; grp.add(d); rims.push(m); picks.push(d); };
            rim(c, n); if (h.b) rim(c.clone().addScaledVector(n, -h.h / 1000), n.clone().negate());
            o.add(grp);
            return { h, grp, rims, picks, part: h.p ? san(h.p) : null };
          });
          const tip = document.createElement('div'); tip.className = 'v3d-dim v3d-hole'; tip.hidden = true; stage.appendChild(tip);
          let on = false, hot = null;
          holeSync.f = () => { holes.forEach(x => { x.grp.visible = on && (!x.part || !removed.includes(x.part)); }); };   // ободки — только в режиме «Отверстия»
          const hitHole = e => { const b = ren.domElement.getBoundingClientRect(); pt.set((e.clientX - b.left) / b.width * 2 - 1, -(e.clientY - b.top) / b.height * 2 + 1);
            ray.setFromCamera(pt, cam); const hr = ray.intersectObjects(holes.filter(x => x.grp.visible).flatMap(x => x.picks), false)[0]; if (!hr) return null;
            const hm = ray.intersectObjects(meshes.filter(vis), false)[0];
            return !hm || hr.distance <= hm.distance + r * 0.01 ? holes[hr.object.userData.hole] : null; };
          const heat = x => { if (x === hot) return; if (hot) hot.rims.forEach(m => { m.material = rimMat; }); if (x) x.rims.forEach(m => { m.material = hotMat; }); hot = x; };
          /* диаметр — только в режиме «Отверстия» и только у отверстия под курсором */
          holeSync.hover = e => { const x = on ? hitHole(e) : null; heat(x);
            if (!x) { tip.hidden = true; return false; }
            const b = stage.getBoundingClientRect(); tip.textContent = 'Ø ' + fmt(x.h.d) + ' мм' + (x.h.h >= 0.5 ? ' · глубина ' + fmt(x.h.h) + ' мм' : '');
            tip.style.left = (e.clientX - b.left) + 'px'; tip.style.top = (e.clientY - b.top - 22) + 'px'; tip.hidden = false; return true; };
          holeSync.click = e => on && !!hitHole(e);                    // в режиме «Отверстия» щелчок по отверстию деталь не снимает
          ren.domElement.addEventListener('pointerleave', () => { heat(null); tip.hidden = true; });
          ctl.addEventListener('change', () => { if (!tip.hidden) { tip.hidden = true; heat(null); } });
          my.holes = () => { on = !on; bHoles.setAttribute('aria-pressed', String(on)); holeSync.f();
            if (on) say('Наведите курсор на отверстие — будут диаметр и глубина'); else { heat(null); tip.hidden = true; } };
          holeSync.f();
          box.holePts = () => holes.filter(x => x.grp.visible).map(x => { const v = x.rims[0].getWorldPosition(new T.Vector3()).project(cam), b = ren.domElement.getBoundingClientRect();
            return { d: x.h.d, x: b.left + (v.x + 1) / 2 * b.width, y: b.top + (1 - v.y) / 2 * b.height }; });   // для автотестов: где на экране отверстия
          box.dataset.holes = String(holes.length); bHoles.hidden = false;
        }
        tools.hidden = false;
        msg.hidden = true; box.dataset.ready = '1';
      } catch (err) {
        if (ctx !== my) return;
        msg.textContent = 'Не удалось открыть 3D-просмотр (' + err.message + '). Модель можно скачать кнопкой ниже.';
      }
    }
    document.addEventListener('click', e => { const b = e.target.closest('.v3d-open'); if (b) { e.preventDefault(); open(b); } });
  })();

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
