/* «Менеджер проекта» в ТКП — общий модуль для всех конфигураторов (ПЧ и УПП, высоковольтных и низковольтных).

   • Под полем «Составил» (#tkpAuthor) добавляются поля: ФИО менеджера, телефон, e-mail. Все необязательные.
     Значения запоминаются в браузере (localStorage 'esq.tkpManager') — общие для всех конфигураторов — и в ссылку
     на конфигурацию не попадают (у полей нет id, FormState их не видит).
   • TkpManager.draw(page, F) — генераторы ТКП (tkp.js, tkp_upp.js, tkp_nv.js) вызывают на листе «Наши клиенты»:
     под «С наилучшими пожеланиями, Группа компаний «Элком».» серым, как в образце:
         Менеджер проекта:
         Ягудин Александр Рашидович
         тел: (812) 320-88-81 доб. 2771
         e-mail: yagudin@elcomspb.ru      (подчёркнуто)
     Пустые строки не печатаются; если не заполнено ничего — блока нет. */
(function () {
  'use strict';
  const KEY = 'esq.tkpManager', FIELDS = [
    ['name', 'text', 'Фамилия Имя Отчество', 'name'],
    ['tel', 'tel', 'Телефон, например: (812) 320-88-81 доб. 2771', 'tel'],
    ['mail', 'email', 'E-mail', 'email'],
  ];
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };
  const save = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* приватный режим */ } };
  const clean = s => String(s || '').replace(/\s+/g, ' ').trim();

  function get() {
    const v = load(), box = document.querySelector('.tkp-mgr');
    if (box) box.querySelectorAll('input[data-mgr]').forEach(el => { v[el.dataset.mgr] = el.value; });
    return { name: clean(v.name), tel: clean(v.tel), mail: clean(v.mail) };
  }

  function lines(m) {
    if (!m.name && !m.tel && !m.mail) return [];
    const L = [['Менеджер проекта:']];
    if (m.name) L.push([m.name]);
    if (m.tel) L.push(['тел: ' + m.tel.replace(/^тел\.?:?\s*/i, '')]);
    if (m.mail) L.push(['e-mail: ', m.mail.replace(/^e-?mail:?\s*/i, '')]);
    return L;
  }

  /* page — лист pdf-lib без поворота (A4 595,56 × 842,04 pt), F — шрифты TkpFonts.load(); log — массив [лист, текст] для автопроверки */
  function draw(page, F, log) {
    const L = lines(get()); if (!L.length) return 0;
    const { rgb, pushGraphicsState, popGraphicsState, concatTransformationMatrix } = window.PDFLib;
    const C = rgb(.42, .43, .45), X = 59.2, SIZE = 10.8, LEAD = 14.4, MAXW = 330, H = page.getHeight();
    let y = 603.6 + 2 * LEAD;                                         // базовая линия «Группа компаний «Элком».» + пустая строка
    for (const [a, b] of L) {
      const str = a + (b || ''), w0 = F.L.width(str, SIZE), hs = w0 > MAXW ? MAXW / w0 : 1;
      page.pushOperators(pushGraphicsState(), concatTransformationMatrix(hs, 0, 0, 1, X, H - y));
      window.TkpFonts.draw(F, 'L', page, str, SIZE, C);
      page.pushOperators(popGraphicsState());
      if (log) log.push([page, str]);
      if (b) {                                                        // e-mail подчёркнут, как ссылка в образце
        const x0 = X + F.L.width(a, SIZE) * hs, x1 = X + w0 * hs;
        page.drawLine({ start: { x: x0, y: H - y - 1.8 }, end: { x: x1, y: H - y - 1.8 }, thickness: .6, color: C });
      }
      y += LEAD;
    }
    return L.length;
  }

  function mount() {
    const a = document.getElementById('tkpAuthor'), host = a && a.closest('.param');
    if (!host || document.querySelector('.tkp-mgr')) return;
    const v = load(), box = document.createElement('div');
    box.className = 'param tkp-mgr';
    box.innerHTML = '<label>Менеджер проекта (необязательно)</label>' +
      '<div style="display:grid;gap:6px;min-width:0">' + FIELDS.map(([k, t, ph, ac]) => `<input type="${t}" data-mgr="${k}" placeholder="${ph}" autocomplete="${ac}">`).join('') + '</div>' +
      '<div class="note">Печатается на последнем листе ТКП («Наши клиенты»), под подписью «Группа компаний «Элком».» Запоминается в этом браузере.</div>';
    host.after(box);
    box.querySelectorAll('input[data-mgr]').forEach(el => {
      el.value = v[el.dataset.mgr] || '';
      el.addEventListener('input', () => { const cur = load(); cur[el.dataset.mgr] = el.value; save(cur); });
    });
  }

  window.TkpManager = { get, lines, draw, mount };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
