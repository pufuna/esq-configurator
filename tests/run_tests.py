"""Автопроверка конфигураторов ESQ в настоящем браузере (Chromium через Playwright).

Запуск из корня репозитория:
    pip install playwright pdfplumber python-docx && python -m playwright install chromium
    python tests/run_tests.py            # проверка
    python tests/run_tests.py --update   # пересохранить эталон маркировок (после намеренных изменений модельного ряда)

Что проверяется:
  • маркировки, ток, габариты и пусковой шкаф ESQ F ME800 и ME800-R на наборе конфигураций — против эталона tests/expected.json;
  • пример маркировки из техописания ME800-R (п. 5.1);
  • ТКП ПЧ (ME800, ME800-R, 3 кВ, с доп. строками) и ТКП УПП собираются, на листе 3 — нужная маркировка и итог;
  • УПП: подбор по двигателю, ЗИП в строке УПП (PDF и Word);
  • габариты и масса, вписанные вручную (ПЧ и УПП), — в техописании и ТКП;
  • ТКП ПЧ на несколько моделей (PDF и Word);
  • форма восстанавливается после перезагрузки страницы;
  • из ТКП удалено скрытое содержимое шаблонов и чертежей (pdfscrub.js);
  • сайт работает без CDN (cdn.jsdelivr.net заблокирован — библиотеки берутся из assets/vendor);
  • НВ ПЧ и НВ УПП: все модели без пустых значений, ТКП в PDF и Word;
  • в консоли нет ошибок JavaScript.
"""
import asyncio, glob, functools, http.server, io, json, os, re, sys, threading

import pdfplumber
import docx as pydocx
import openpyxl, tempfile
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXPECTED = os.path.join(ROOT, 'tests', 'expected.json')
UPDATE = '--update' in sys.argv
CHROME = os.environ.get('CHROME_PATH')                       # необязательно: свой Chrome вместо скачанного Playwright

fails = []
def check(cond, msg):
    print(('  ok   ' if cond else '  FAIL ') + msg)
    if not cond: fails.append(msg)

def check_nv_docs():
    """Все документы, на которые ссылаются серии НВ (docs: [[файл, название]] в nv_data.js), лежат в assets/docs_nv."""
    src = open(os.path.join(ROOT, 'nv_data.js'), encoding='utf-8').read()
    files = set(re.findall(r"\['([^'\s]+\.(?:pdf|xml|gsd))',\s*'", src))
    miss = sorted(f for f in files if not os.path.exists(os.path.join(ROOT, 'assets', 'docs_nv', f)))
    check(len(files) >= 20 and not miss, 'НВ: документы для скачивания на месте (%d файлов)%s' % (len(files), ' — нет: ' + ', '.join(miss) if miss else ''))

def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(Quiet, directory=ROOT)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv.server_address[1]

LAST_PDF = {}
def pdf_pages(data):
    LAST_PDF['data'] = data
    with pdfplumber.open(io.BytesIO(data)) as pdf:
        return len(pdf.pages)

def shared_streams(data):
    """Листы с одинаковым списком потоков содержимого. Тело листа-заготовки у копий общее — это нормально,
    но если копии делят сам массив Contents, всё нарисованное на одном листе проступает на всех."""
    seen = {}
    with pdfplumber.open(io.BytesIO(data)) as pdf:
        for i, pg in enumerate(pdf.pages):
            c = pg.page_obj.attrs.get('Contents')
            key = tuple(getattr(r, 'objid', None) for r in (c if isinstance(c, list) else [c]))
            seen.setdefault(key, []).append(i + 1)
    return [v for v in seen.values() if len(v) > 1]

NV_ALL = '''(() => {
  const ch = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); };
  const opts = id => [...document.getElementById(id).options].filter(o => !o.disabled).map(o => o.value);
  const bad = [], n = { c: 0 };
  const check = () => {
    try {
      const s = nvState(); n.c++;
      if (!s.mark || !s.spec.length || !s.sch) bad.push('empty ' + s.mark);
      if (s.spec.some(r => r[1] === undefined || r[1] === '' || /undefined|NaN/.test(String(r[1])))) bad.push('spec ' + s.mark + ' ' + JSON.stringify(s.spec.filter(r => r[1] === undefined || r[1] === '' || /undefined|NaN/.test(String(r[1])))));
      if (/undefined|NaN/.test(s.name + JSON.stringify(s.decode) + document.getElementById('old-result').textContent)) bad.push('text ' + s.mark);
      if (!s.fig && s.dims) bad.push('fig ' + s.mark);
      nvTechHtml();
    } catch (e) { bad.push(String(e)); }
  };
  const isPch = !!document.getElementById('variant');
  for (const se of opts('series')) {
    ch('series', se);
    for (const va of isPch ? opts('variant') : ['']) {
      if (isPch) ch('variant', va);
      for (const net of opts('net')) {
        ch('net', net);
        for (const w of (!isPch && document.getElementById('wiringRow').style.display !== 'none') ? ['line', 'delta'] : ['']) {
          if (w) ch('wiring', w);
          for (const p of opts('power')) { ch('power', p); check(); }
        }
      }
    }
  }
  return { count: n.c, bad: bad.slice(0, 30), nbad: bad.length };
})()'''

PCH_CASES = []
for model, volts in [('ME800', {'T060': ['280', '1250', '1600', '1800', '4500', '8000'], 'T100': ['280', '2650', '2800', '12500']}),
                     ('ME800R', {'T030': ['250', '800', '900', '3300'], 'T060': ['280', '630', '1500', '1600', '2800', '8000'],
                                 'T100': ['280', '1000', '2500', '2650', '4500', '12500']})]:
    for v, powers in volts.items():
        for p in powers:
            for cap in ['EL', 'PF']:
                PCH_CASES.append({'model': model, 'voltage': v, 'power': p, 'capacitorType': cap})

async def main():
    port = serve(); base = f'http://127.0.0.1:{port}/'
    async with async_playwright() as pw:
        kw = {'args': ['--no-sandbox']}
        if CHROME: kw['executable_path'] = CHROME
        browser = await pw.chromium.launch(**kw)
        ctx = await browser.new_context(accept_downloads=True)
        await ctx.route('https://cdn.jsdelivr.net/**', lambda r: r.abort())          # проверяем работу без CDN
        page = await ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('dialog', lambda d: asyncio.ensure_future(d.dismiss()))

        async def sel(i, v):
            if i == 'model':                                   # модель — кнопками (список скрыт)
                await page.click(f'#modelTabs button[data-m="{v}"]')
                assert await page.input_value('#model') == v
                return
            await page.select_option('#' + i, v)

        async def word():
            """Скачать ТКП в Word; вернуть весь текст документа (абзацы и таблицы)."""
            async with page.expect_download(timeout=180000) as dl:
                await page.click('a.btn-word')
            d = pydocx.Document(await (await dl.value).path())
            parts = [p.text for p in d.paragraphs]
            for t in d.tables:
                for row in t.rows: parts += [c.text for c in row.cells]
            return ' '.join(parts), len(d.sections)

        async def tkp():
            """Скачать ТКП; вернуть (число листов, функция «текст листа i»).
            Текст в ТКП рисуется контурами букв, поэтому берём журнал выведенных строк генератора (window.__tkpLog)."""
            async with page.expect_download(timeout=120000) as dl:
                await page.click('a.btn-primary')
            d = await dl.value
            n = pdf_pages(open(await d.path(), 'rb').read())
            log = await page.evaluate("() => (window.__tkpLog || []).map(([p, s]) => [typeof p === 'number' ? p : window.__tkpLog.pages.indexOf(p), s])")
            return n, lambda i: ' '.join(s for p, s in log if p == i).replace('А', 'A')

        # ---------- ПЧ: маркировки ----------
        print('ПЧ: маркировки и габариты')
        await page.goto(base + 'configurator_vv_pch.html'); await page.wait_for_timeout(400)
        await page.evaluate("localStorage.clear()"); await page.reload(); await page.wait_for_timeout(400)
        got = {}
        for c in PCH_CASES:
            for k in ['model', 'voltage', 'power']: await sel(k, c[k])
            if await page.eval_on_selector('#capacitorType option[value="' + c['capacitorType'] + '"]', 'o => o.disabled'):
                continue                                                  # плёночные недоступны на этой мощности — такой конфигурации нет
            await sel('capacitorType', c['capacitorType'])
            got['|'.join(c.values())] = await page.evaluate("""() => ({ mark: result.textContent, mech: getMechanicalFor(voltage.value, power.value),
              starter: starter.value + (starter.disabled ? '!' : ''), cap: capacitorType.value })""")
        if UPDATE or not os.path.exists(EXPECTED):
            json.dump(got, open(EXPECTED, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
            print(f'  эталон записан: {len(got)} конфигураций')
        else:
            exp = json.load(open(EXPECTED, encoding='utf-8'))
            diff = [k for k in exp if exp[k] != got.get(k)]
            check(not diff, f'{len(exp)} конфигураций совпадают с эталоном' + (f'; расходятся: {diff[:5]}' if diff else ''))

        await sel('model', 'ME800R'); await sel('voltage', 'T060'); await sel('power', '1250'); await sel('capacitorType', 'PF')
        for k, v in [('material', 'AL'), ('ip', '31'), ('expansion', 'X'), ('ups', 'U'), ('cable', 'D'), ('protocol', 'MR'), ('motor', 'A'),
                     ('sync', 'X'), ('bypass', 'X'), ('reactor', 'X'), ('starter', 'X'), ('cellBypass', 'B')]: await sel(k, v)
        mark = (await page.text_content('#result')).replace('А', 'A')
        check(mark == 'ESQ F ME800-1250P154AT060AL30XXX31XUDMRAX-RFB', 'маркировка ME800-R (как у ME800, окончание RFB): ' + mark)
        hid = await page.eval_on_selector_all('#protocol option', 'os => os.filter(o => o.disabled || o.hidden).map(o => o.value)')
        await sel('protocol', 'EI'); mark_ei = (await page.text_content('#result')).replace('А', 'A'); await sel('protocol', 'MR')
        check(not hid and mark_ei == 'ESQ F ME800-1250P154AT060AL30XXX31XUDEIAX-RFB', 'ME800-R: доступны все протоколы, как у ME800 (EI): ' + mark_ei)

        uo = await page.evaluate("() => { const e = document.getElementById('tkpUout'); e.value = '4,6'; e.dispatchEvent(new Event('input')); const m = document.getElementById('result').textContent; e.value = ''; e.dispatchEvent(new Event('input')); return m; }")
        check('AT060/046AL30' in uo.replace('А', 'A'), 'маркировка с выходным напряжением 4,6 кВ: ' + uo)
        # ME800-R: свои заводские чертежи (10 кВ)
        drw = await page.evaluate("() => { const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change', {bubbles: true})); };"
                                  " set('voltage', 'T100'); set('power', '630'); set('capacitorType', 'PF'); set('bypass', 'M'); const a = rDrawing();"
                                  " set('capacitorType', 'EL'); set('power', '2500'); const b = rDrawing(); set('voltage', 'T060'); const c = rDrawing(); set('bypass', 'X');"
                                  " return [a && a.file, b && b.file, c]; }")
        check(drw[0].endswith('R_F_10_280-1000_M.pdf') and drw[1].endswith('R_E_10_2500-2650_B.pdf') and drw[2] is None, f'чертежи ME800-R по модели: {drw}')
        # компактные (плёночные 1600×1330): 6 кВ — те же чертежи, что 10 кВ; шкаф реактора 1000×1300×2100
        c6 = await page.evaluate("() => { const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change', {bubbles: true})); };"
                                 " set('voltage', 'T060'); set('power', '400'); set('capacitorType', 'PF'); set('bypass', 'A'); set('reactor', 'R'); const a = rDrawing(), na = rExtrasNote();"
                                 " set('voltage', 'T100'); set('power', '1000'); const b = rDrawing(); set('reactor', 'X'); set('bypass', 'X');"
                                 " return [a && a.file, b && b.file, na]; }")
        check(c6[0] and c6[0] == c6[1] and c6[0].endswith('R_F_10_280-1000_A_R.pdf') and os.path.exists(os.path.join(ROOT, c6[0])) and '1000×1300×2100' in c6[2],
              f'ME800-R компактный 6 кВ — чертёж как у 10 кВ, реактор 1000×1300×2100: {c6}')
        for fn in [d for d in drw if d]:
            check(os.path.exists(os.path.join(ROOT, fn)), 'файл чертежа есть: ' + fn)
        # ME800-R, плёночные вне компактного корпуса — корпус G1: файл есть для каждой мощности и комплектации
        g1 = await page.evaluate("() => { const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change', {bubbles: true})); };"
                                 " const out = []; for (const v of ['T060', 'T100']) { set('voltage', v); set('capacitorType', 'PF');"
                                 " for (const p of [...document.getElementById('power').options].map(o => o.value)) { set('power', p);"
                                 " for (const b of ['X', 'M', 'A']) for (const s of ['X', 'S']) for (const r of ['X', 'R']) { set('bypass', b); set('starter', s); set('reactor', r);"
                                 " const d = rDrawing(); out.push([v, p, b + s + r, d && d.file, getMechanicalFor(v, +p).size, document.getElementById('capacitorType').value]); } } }"
                                 " set('bypass', 'X'); set('starter', 'X'); set('reactor', 'X'); set('voltage', 'T060'); set('capacitorType', 'EL'); return out; }")
        big = [x for x in g1 if int(x[1]) > (630 if x[0] == 'T060' else 1000) and x[5] == 'PF' and x[4] not in (None, '—')]   # плёночные мощности из таблицы РЭ
        miss = [x for x in big if not x[3] or not os.path.exists(os.path.join(ROOT, x[3]))]
        check(big and not miss, f'чертежи G1 ME800-R для всех плёночных вне компактного корпуса ({len(big)} вариантов), нет: {miss[:3]}')
        nowarn = await page.evaluate("() => { const set = (id, v) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('change', {bubbles: true})); };"
                                     " set('voltage', 'T100'); set('capacitorType', 'PF'); set('power', '1600'); const r = [isFilmBig(), document.getElementById('capNote').textContent];"
                                     " set('voltage', 'T060'); set('capacitorType', 'EL'); return r; }")
        check(nowarn[0] is False and 'не прикладывается' not in nowarn[1], f'ME800-R G1: нет предупреждения «чертёж не прикладывается»: {nowarn}')
        ex = {(x[0], x[1], x[2]): x[3] for x in g1}
        check((ex.get(('T100', '1600', 'MXX')) or '').endswith('R_G1_2450_2537_B.pdf') and (ex.get(('T060', '2000', 'XSX')) or '').endswith('R_G1L_2881.pdf'),
              f"чертёж G1 по мощности: {ex.get(('T100', '1600', 'MXX'))}, {ex.get(('T060', '2000', 'XSX'))}")

        # подбор по двигателю: 6 кВ, 1000 кВт, винтовой компрессор → на ступень выше 1000 кВт
        await page.click('#motorPick summary'); await page.fill('#mpKw', '1000'); await sel('mpLoad', '1')
        await page.click('#motorPick .btn');
        check(await page.input_value('#power') == '1120', 'подбор по двигателю: 1000 кВт, винтовой компрессор → 1120 кВт')

        # ---------- ПЧ: ТКП ----------
        print('ПЧ: ТКП')
        await page.fill('#tkpAuthor', 'Иванов И.И.'); await page.fill('#tkpPrice', '1000000')
        n, t = await tkp()
        check(n > 15 and 'ME800-1120P135' in t(3).replace('- ', '-') and 'REB' in t(3), f'ТКП ME800-R: {n} стр., маркировка на листе 3')
        check('150% в течение 2 секунд' in t(13) and 'Русский, английский' in t(14), 'ТКП ME800-R: характеристики по техописанию R')
        with pdfplumber.open(io.BytesIO(LAST_PDF['data'])) as pdf:              # дописанный текст — настоящим шрифтом, а не контурами (tkpfonts.js)
            txt3 = (pdf.pages[3].extract_text() or '').replace('\n', ' ')
            fonts = {c.get('fontname', '') for c in pdf.pages[3].chars}
        check('ME800-1120P135' in txt3.replace('А', 'A') and any('Inter-Regular' in f for f in fonts), 'ТКП: маркировка на листе 3 — редактируемый текст (шрифт Inter встроен)')
        with pdfplumber.open(io.BytesIO(LAST_PDF['data'])) as pdf:              # сетка старой таблицы шаблона под схемой цепей управления
            pg9 = pdf.pages[9]
            grid = [l for l in pg9.lines if (abs(l['x0'] - 373.1) < 0.5 and l['bottom'] - l['top'] > 20) or (l['x1'] - l['x0'] > 100 and 530 < l['top'] < 694)]
        check(not grid, 'ТКП: под схемой цепей управления нет скрытой сетки таблицы шаблона' + (f': {len(grid)} линий' if grid else ''))
        await page.evaluate("addExtraRow({name:'Комплект ЗИП', qty:2, unit:'компл.', price:'50000'}, true)")
        n, t = await tkp()
        check('Комплект ЗИП' in t(3) and 'Всего позиций: 2, на сумму 1 100 000' in t(3), 'ТКП: доп. строка и итог на листе 3')
        text, nsec = await word()
        check('Комплект ЗИП' in text and '150% в течение 2 секунд' in text and 'Расшифровка обозначения' in text and nsec > 15,
              f'ТКП ME800-R в Word: доп. строка, характеристики R, расшифровка; разделов {nsec}')
        await sel('voltage', 'T030'); await sel('power', '1000')
        n, t = await tkp()
        check(n > 15 and 'T030AL18' in t(3), 'ТКП ME800-R 3 кВ собирается')
        await sel('model', 'ME800'); await sel('voltage', 'T100'); await sel('power', '1000'); await sel('capacitorType', 'PF')
        n, t = await tkp()
        check('ESQ F ME800-1000P072' in t(3).replace('- ', '-') and '150% в течение 2 секунд' not in t(13), 'ТКП ME800 (плёночные, корпус G4) собирается, характеристики шаблона ME800')
        # ТКП на несколько моделей: общая часть + по модели расшифровка, схема коммутации, чертёж, характеристики
        for pw_ in ['315', '800']:
            for i_, v_ in [('model', 'ME800R'), ('voltage', 'T060'), ('power', pw_), ('capacitorType', 'PF')]: await sel(i_, v_)
            await page.click('.md-add')
        await sel('model', 'ME800'); await sel('voltage', 'T100'); await sel('power', '1000'); await sel('capacitorType', 'PF')
        keep = await page.text_content('#result')
        async with page.expect_download(timeout=300000) as dl:
            await page.click('a.btn-primary')
        d_ = await dl.value
        n_ = pdf_pages(open(await d_.path(), 'rb').read())
        check(n_ == 27 and d_.suggested_filename == 'TKP_ESQ_F_ME800_315-800kW.pdf' and await page.text_content('#result') == keep,
              f'ТКП на 2 модели: {n_} листов (5 общих + по модели 2+2+1+3, топология 1+2, 9 общих), форма вернулась к своей конфигурации')
        text, nsec = await word()
        check(nsec == 23 and '0315P038' in text and '0800P096' in text and text.count('Расшифровка обозначения') == 2 and 'Всего позиций:' in text,
              f'ТКП на 2 модели в Word: {nsec} разделов, обе модели')
        while await page.query_selector('#tkpModels .md-del'): await page.click('#tkpModels .md-del')
        # габариты и масса, вписанные вручную, — в техописании и ТКП
        await page.fill('#tkpDims', '2700x1400 x 2500'); await page.fill('#tkpMass', '3,1')
        check('2700×1400×2500' in await page.text_content('#dimsNote'), 'ручные габариты распознаны: ' + await page.text_content('#dimsNote'))
        await page.click('a.techdesc-btn'); await page.wait_for_timeout(300)
        td = await page.text_content('#techdesc')
        check('2700×1400×2500' in td and 'по согласованию' in td and ('3.1' in td or '3,1' in td), 'техописание: ручные габариты и масса')
        await page.click('a.techdesc-btn')
        n, t = await tkp()
        check('2700×1400×2500' in t(10) and '3100' in t(10) and '3,1' in t(14), 'ТКП: ручные габариты на листе чертежа, масса 3100 кг и в характеристиках')
        await page.fill('#tkpDims', ''); await page.fill('#tkpMass', '')

        # ---------- сохранение формы ----------
        print('Сохранение формы')
        await page.wait_for_timeout(300); before = await page.text_content('#result')
        await page.reload(); await page.wait_for_timeout(600)
        check(await page.text_content('#result') == before, 'конфигурация восстановлена после перезагрузки')
        check(await page.input_value('#tkpAuthor') == 'Иванов И.И.', 'составитель восстановлен')
        check(await page.eval_on_selector_all('#tkpExtras .ex-row', 'r => r.length') == 1, 'доп. строки ТКП восстановлены')
        await page.goto(base + 'configurator_vv_pch.html?cfg=1&model=ME800R&voltage=T100&power=2650&capacitorType=PF'); await page.wait_for_timeout(600)
        check((await page.text_content('#result')).startswith('ESQ F ME800-2650P191'), 'конфигурация открывается по ссылке')

        # ---------- УПП ----------
        print('УПП: ТКП')
        await page.goto(base + 'vv_upp.html'); await page.wait_for_timeout(500)
        check(await page.evaluate('!window.PDFLib'), 'pdf-lib не грузится вместе со страницей (только при скачивании ТКП)')
        await page.evaluate("document.getElementById('motorPick').open = true")
        await page.fill('#mpKw', '600'); await page.fill('#mpA', '80'); await page.click('#motorPick .btn')
        check(await page.input_value('#power') == '120', 'УПП: подбор по двигателю 600 кВт / 80 А → 120 А (1000 кВт)')
        await page.fill('#tkpAuthor', 'Иванов И.И.')
        await page.fill('#tkpZip', 'тиристорный блок')
        await page.fill('#tkpDims', '1100*1600*2400'); await page.fill('#tkpMass', '950')
        await page.evaluate("addExtraRow({name:'Шеф-монтаж', qty:1, unit:'усл.'}, true)")
        n, t = await tkp()
        check(n > 8 and 'ESQ F HVS' in t(3) and 'Шеф-монтаж' in t(3), f'ТКП УПП: {n} стр., доп. строка на листе 3')
        check('ЗИП: тиристорный блок' in t(3), 'ТКП УПП: ЗИП в строке УПП на листе 3')
        with pdfplumber.open(io.BytesIO(LAST_PDF['data'])) as pdf:
            txt3 = (pdf.pages[3].extract_text() or '').replace('\n', ' ')
        check('ESQ F HVS' in txt3 and 'тиристорный блок' in txt3, 'ТКП УПП: строка УПП на листе 3 — редактируемый текст')
        sh = shared_streams(LAST_PDF['data'])
        check(not sh, 'ТКП УПП: листы не накладываются друг на друга (у каждого листа свой набор потоков)' + (f': листы {sh}' if sh else ''))
        tu = ' '.join(t(i) for i in range(n))
        check('1100×1600×2400' in tu and '950 кг' in tu and 'по согласованию' in tu, 'ТКП УПП: ручные габариты и масса')
        text, nsec = await word()
        check('Шеф-монтаж' in text and 'Функции защиты' in text and 'ESQ F HVS' in text and 'ЗИП: тиристорный блок' in text, 'ТКП УПП в Word: доп. строка, ЗИП и характеристики')

        # ---------- НВ УПП: подбор по двигателю ----------
        print('НВ УПП: подбор по двигателю')
        await page.goto(base + 'nv_upp.html'); await page.wait_for_timeout(500)
        await page.evaluate("document.getElementById('motorPick').open = true")
        async def ump(kw, a, u, load, dl=False):
            await page.fill('#mpKw', kw); await page.fill('#mpA', a); await page.select_option('#mpU', u); await page.select_option('#mpLoad', load)
            await page.set_checked('#mpDelta', dl); await page.click('#motorPick .btn')
            return [await page.input_value(i) for i in ('#series', '#wiring', '#power')], await page.text_content('#mpNote')
        r, t = await ump('55', '105', '4T', 'pump')
        check(r == ['gs9', 'line', 'ESQ-GS9-055'] and 'гидроудар' in t and 'GS9-037' in t, f'УПП: насос 55 кВт → {r[2]}, подсказки о плавном останове и «треугольнике»')
        r, t = await ump('90', '170', '4T', 'heavy')
        check(r[2] == 'ESQ-GS9-110' and 'ступень выше' in t and '30 в час' in t, f'УПП: тяжёлый пуск 90 кВт → {r[2]}')
        r, t = await ump('160', '300', '4T', 'gen', True)
        check(r == ['gs9', 'delta', 'ESQ-GS9-110'] and '√3' in t, f'УПП: 160 кВт, 6 выводов → {r[2]} внутри треугольника')
        r, t = await ump('400', '', '7T', 'gen')
        check(r[0] == 'gs7' and '7T' in r[2] and 'внешний' in t, f'УПП: 690 В 400 кВт → {r[2]}, внешний байпас')

        # ---------- НВ ПЧ: тормозной резистор по циклу ----------
        print('НВ ПЧ: тормозной резистор по циклу')
        await page.goto(base + 'nv_pch.html'); await page.wait_for_timeout(500)
        await page.evaluate("(()=>{const c=(i,x)=>{const e=document.getElementById(i);e.value=x;e.dispatchEvent(new Event('change',{bubbles:true}))};c('series','790');c('power',[...document.getElementById('power').options].find(o=>o.text.startsWith('18,5')).value);document.getElementById('brCalc').open=true})()")
        for k, v in (('brJ', '2.5'), ('brN', '1480'), ('brTb', '5'), ('brCyc', '60')): await page.fill('#' + k, v)
        await page.click('#brCalc .btn')
        t = await page.text_content('#extPick_bres'); n_ = await page.text_content('#brNote')
        check(await page.input_value('#ext_bres') == 's2' and 'SN-2500W27RJ' in t and '10,8 кВт' in n_, f'останов 2,5 кг·м² / 1480 об/мин / 5 с → {t[:40]}…, пик 10,8 кВт')
        await page.select_option('#brMode', 'lift')
        for k, v in (('brM', '5'), ('brV', '0.15'), ('brTl', '20')): await page.fill('#' + k, v)
        await page.click('#brCalc .btn')
        rows = await page.evaluate("nvState().optRows.map(r=>r.name)")
        check(any('SN-3000W27RJ' in r and 'цикла' in r for r in rows), f'опускание 5 т / 0,15 м/с → резистор в ТКП: {rows}')

        # ---------- НВ: несколько позиций в одном ТКП и спецификация Excel ----------
        print('НВ: несколько позиций в одном ТКП, спецификация Excel')
        CHN = "(a)=>{const c=(i,v)=>{const e=document.getElementById(i);e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))};a.forEach(x=>c(x[0],x[1]))}"
        for pg_, first, second in [('nv_pch.html', [['series', '770'], ['variant', 'std'], ['net', '4T'], ['power', 'ESQ-770-4T0185G/0220P'], ['optProto', 'dp']], [['series', '230'], ['net', '4T']]),
                                   ('nv_upp.html', [], None)]:
            await page.goto(base + pg_); await page.wait_for_timeout(500)
            await page.evaluate("localStorage.clear()"); await page.reload(); await page.wait_for_timeout(500)
            marks = []
            for i, cfg in enumerate([first, second]):
                if cfg is None: await page.evaluate(CHN, [['power', await page.evaluate("[...document.querySelectorAll('#power option')].pop().value")]])
                elif cfg: await page.evaluate(CHN, cfg)
                marks.append(await page.evaluate("result.textContent.trim()"))
                await page.fill('#tkpQty', str(i + 2)); await page.fill('#tkpPrice', '150000' if i == 0 else ''); await page.click('.md-add')
            await page.evaluate("addExtraRow({name:'Кабель силовой', qty:10, unit:'м', price:500}, true)")
            check(await page.evaluate("getTkpModels().length") == 2 and marks[0] != marks[1], f'{pg_}: в списке ТКП две позиции — ' + ', '.join(marks))
            n, t = await tkp()
            check(n >= 14 and marks[0] in t(0) and marks[1] in t(0), f'{pg_}: ТКП на две позиции — {n} листов, на обложке обе маркировки')
            check('2. ' + marks[0] in t(2) and '3. ' + marks[1] in t(2) and '4. Наши клиенты' in t(2), f'{pg_}: в содержании разделы по позициям')
            check(marks[0] in t(3) and marks[1] in t(3) and 'Кабель силовой' in t(3), f'{pg_}: в таблице предложения обе позиции и прочее оборудование')
            check(await page.evaluate("result.textContent.trim()") == marks[1], f'{pg_}: после ТКП форма вернулась к текущей позиции')
            w, secs = await word()
            check(marks[0] in w.replace('А', 'A') and marks[1] in w.replace('А', 'A') and 'Кабель силовой' in w, f'{pg_}: ТКП на две позиции в Word ({secs} разделов)')
            async with page.expect_download() as dl:
                await page.click('.btn-xlsx')
            d = await dl.value; fx = os.path.join(tempfile.mkdtemp(), d.suggested_filename); await d.save_as(fx)
            ws = openpyxl.load_workbook(fx).active; rws = [r for r in ws.iter_rows(min_row=5, values_only=True)]
            body = [r for r in rws if r[0]]
            check(d.suggested_filename.endswith('.xlsx') and len(body) >= 3 and body[0][3] == 2 and body[0][5] == 150000 and body[0][6] == '=IF(F5="","",D5*F5)'
                  and body[0][2] and any(r[1] == 'Кабель силовой' and r[3] == 10 and r[4] == 'м' for r in body) and rws[-1][1] == 'Итого' and str(rws[-1][6]).startswith('=SUM('),
                  f'{pg_}: спецификация Excel — {len(body)} строк, артикулы, количество, цена, формулы суммы и итога')
            await page.evaluate("document.querySelectorAll('#tkpModels .md-del').forEach(b => b.click()); document.querySelectorAll('#tkpExtras .ex-del').forEach(b => b.click())")

        # ---------- НВ ПЧ: резистор для всех моделей, цены опций ----------
        print('НВ ПЧ: тормозной резистор для всех моделей, цены опций')
        await page.goto(base + 'nv_pch.html'); await page.wait_for_timeout(500)
        await page.evaluate("localStorage.clear()"); await page.reload(); await page.wait_for_timeout(500)
        miss = await page.evaluate("""()=>{const c=(i,v)=>{const e=document.getElementById(i);e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))};const out=[];
          for(const s of [...series.options].map(o=>o.value)){c('series',s);
            for(const vr of [...variant.options].filter(o=>!o.disabled).map(o=>o.value)){c('variant',vr);
              for(const n of [...net.options].filter(o=>!o.disabled).map(o=>o.value)){c('net',n);
                for(const pw of [...power.options].map(o=>o.value)){c('power',pw); if(document.getElementById('ext_bres').disabled) out.push(pw);}}}}return out}""")
        check(not miss, 'тормозной резистор подбирается для всех моделей ПЧ' + (': нет для ' + ', '.join(miss[:5]) if miss else ''))
        await page.evaluate("""()=>{const c=(i,v)=>{const e=document.getElementById(i);e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))};
          c('series','770');c('variant','std');c('net','4T');c('power','ESQ-770-4T3150G/3500P');c('ext_dbm','s0');c('ext_bres','s0')}""")
        t = await page.text_content('#extPick_bres')
        check('ESQ-DBM' in await page.text_content('#extPick_dbm') and 'на каждый из 2 прерывателей' in t, '770 315 кВт: 2 прерывателя, резисторы поровну на каждый')
        await page.evaluate("""()=>{const c=(i,v)=>{const e=document.getElementById(i);e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))};
          c('power','ESQ-770-4T0185G/0220P');c('optProto','dp');c('ext_acl','s0');c('ext_bres','s0')}""")
        await page.wait_for_timeout(200)
        ins = page.locator('#optPrices .op-p')
        check(await ins.count() == 3, f'цены опций: строк {await ins.count()} (плата, дроссель, резистор)')
        await ins.nth(0).fill('35000'); await ins.nth(2).fill('12 500')
        await page.wait_for_timeout(400); await page.reload(); await page.wait_for_timeout(800)
        pr = await page.evaluate("nvState().optRows.map(r => r.price)")
        check(pr == [35000, 0, 12500], f'цены опций сохраняются с формой и идут в ТКП: {pr}')
        await page.evaluate("localStorage.clear()")

        # ---------- НВ: фото изделий ----------
        print('НВ: фото изделий')
        from PIL import Image as _I
        for f in sorted(glob.glob(os.path.join(ROOT, 'assets', 'nv', 'photo', '*.webp'))):
            check(_I.open(f).height >= 600, f'фото {os.path.basename(f)}: высота ≥ 600 px (чётко на HiDPI)')
        await page.goto(base + 'nv_pch.html'); await page.wait_for_timeout(500)
        sel = "((a)=>{for(const [i,v] of a){const e=document.getElementById(i);e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))}})"
        for a, ph in [([['series', '770'], ['variant', 'ip54']], 'f770'), ([['series', '770'], ['variant', 'std'], ['net', '4T'], ['power', 'ESQ-770-4T-0022']], '770s'),
                      ([['series', '770'], ['variant', 'std'], ['net', '4T'], ['power', 'ESQ-770-4T0185G/0220P']], '770'), ([['series', '790']], '790')]:
            await page.evaluate(sel + '(' + json.dumps(a) + ')'); await page.wait_for_timeout(100)
            src = await page.get_attribute('#heroPhoto', 'src')
            check(src.endswith('/' + ph + '.webp'), f'фото в шапке для {a[-1][1]}: {ph} ({src})')
        # ---------- НВ ПЧ: подбор по двигателю ----------
        print('НВ ПЧ: подбор по двигателю')
        await page.goto(base + 'nv_pch.html'); await page.wait_for_timeout(500)
        await page.evaluate("document.getElementById('motorPick').open = true")
        async def mp(kw, a, u, load):
            await page.fill('#mpKw', kw); await page.fill('#mpA', a); await page.select_option('#mpU', u); await page.select_option('#mpLoad', load)
            await page.click('#motorPick .btn')
            return [await page.input_value(i) for i in ('#series', '#mode', '#power')], await page.text_content('#mpNote')
        r, t = await mp('15', '30', '4T', 'pump')
        check(r == ['770', 'G', 'ESQ-770-4T0150G/0185P'] and 'Выбрать режим P' in t and 'F 190s' in t, f'насос 15 кВт / 30 А → по умолчанию режим G, {r[2]}, предложен P, альтернатива F 190s')
        await page.click('#mpNote .mp-mode[data-mode=P]')
        r = [await page.input_value(i) for i in ('#series', '#mode', '#power')]; t = await page.text_content('#mpNote')
        check(r == ['770', 'P', 'ESQ-770-4T0110G/0150P'] and '+7%' in t and 'Вернуть режим G' in t, f'насос: кнопка «режим P» → {r[2]} (на ступень меньше)')
        await page.click('#mpNote .mp-mode[data-mode=G]')
        check(await page.input_value('#power') == 'ESQ-770-4T0150G/0185P', 'насос: кнопка «вернуть G»')
        r, t = await mp('15', '30', '4T', 'gen')
        check(r == ['770', 'G', 'ESQ-770-4T0150G/0185P'], f'конвейер 15 кВт → режим G, {r[2]}')
        r, t = await mp('15', '30', '4T', 'heavy')
        check(r[2] == 'ESQ-770-4T0185G/0220P' and 'ступень выше' in t, f'тяжёлый пуск 15 кВт → на ступень выше, {r[2]}')
        r, t = await mp('55', '105', '4T', 'crane')
        check(r[2] == 'ESQ-770-4T0750G/0900P' and 'тормозной резистор' in t, f'кран 55 кВт → {r[2]}, тормозной резистор')
        await page.evaluate("(()=>{const e=document.getElementById('series');e.value='f190s';e.dispatchEvent(new Event('change',{bubbles:true}))})()")
        r, t = await mp('5.5', '', '4T', 'crane')
        check(r[0] in ('790', '770') and 'не рассчитан' in t and 'не указан' in t, f'кран при выбранной F 190s → серия {r[0]}, подсказки о серии и токе')
        r, t = await mp('2.2', '', '2S', 'gen')
        check(await page.input_value('#net') == '2S' and '2S' in r[2], f'1 фаза 220 В → {r[2]}')
        r, t = await mp('800', '', '4T', 'gen')
        check('по запросу' in t, 'нет модели 800 кВт → «по запросу»')
        mnt = {}
        for ser_ in ('f190s', '770', '790'):
            await page.evaluate("s=>{const e=document.getElementById('series');e.value=s;e.dispatchEvent(new Event('change',{bubbles:true}))}", ser_)
            mnt[ser_] = await page.evaluate("[...document.getElementById('optMount').options].some(o=>o.text.startsWith('Крепёжное основание'))")
        check(all(mnt.values()), f'крепёжное основание выносного пульта в опциях серий: {mnt}')
        await page.evaluate("s=>{const e=document.getElementById('series');e.value=s;e.dispatchEvent(new Event('change',{bubbles:true}))}", '230')
        r = await page.evaluate("[document.getElementById('optMount').closest('.param').style.display, [...document.getElementById('optPult').options].map(o=>o.text).join('|'), window.NV.CARDS['230'].map(c=>c.art).join()]")
        check(r[0] == 'none' and 'Выносной пульт управления для ESQ-230 (с крепёжным основанием)' in r[1] and r[2] == '08.06.05.001061', f'ESQ-230: выносной пульт 08.06.05.001061 с крепёжным основанием, без отдельной позиции основания: {r}')

        # ---------- НВ ПЧ и НВ УПП ----------
        for pg_, label, setup, mark in [
                ('nv_pch.html', 'НВ ПЧ', "(()=>{const c=(i,v)=>{const e=document.getElementById(i);e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))};c('series','770');c('variant','std');c('net','4T');c('power','ESQ-770-4T0185G/0220P');c('optProto','dp')})()", 'ESQ-770-4T0185G/0220P'),
                ('nv_upp.html', 'НВ УПП', "(()=>{const c=(i,v)=>{const e=document.getElementById(i);e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))};c('series','gs7');c('net','7T');c('power','ESQ-GS7-7T-018')})()", 'ESQ-GS7-7T-018')]:
            print(label + ': все модели, ТКП')
            await page.goto(base + pg_); await page.wait_for_timeout(500)
            await page.evaluate("localStorage.clear()"); await page.reload(); await page.wait_for_timeout(500)
            r = await page.evaluate(NV_ALL)
            check(r['count'] > 50 and not r['bad'], f"{label}: {r['count']} конфигураций без пустых и неопределённых значений" + (f": {r['bad'][:3]}" if r['bad'] else ''))
            await page.evaluate(setup); await page.fill('#tkpAuthor', 'Иванов И.И.')
            await page.evaluate("addExtraRow({name:'Шеф-монтаж', qty:1, unit:'усл.'}, true)")
            n, t = await tkp()
            check(n >= 10 and mark in t(3) and 'Шеф-монтаж' in t(3), f'{label}: ТКП {n} стр., маркировка и доп. строка на листе 3' + ('' if mark in t(3) and 'Шеф-монтаж' in t(3) else ': ' + t(3)[:300]))
            if pg_ == 'nv_pch.html': check('Profibus' in t(3), 'НВ ПЧ: плата расширения в таблице предложения')
            else: check('по запросу' in ' '.join(t(i) for i in range(n)), 'НВ УПП: GS7 690 В — габариты по запросу')
            sh = shared_streams(LAST_PDF['data'])
            check(not sh, f'{label}: листы ТКП не накладываются' + (f': листы {sh}' if sh else ''))
            text, nsec = await word()
            check(mark in text and 'Шеф-монтаж' in text, f'{label}: ТКП в Word')
            if pg_ == 'nv_pch.html':
                # окно 3D-просмотра: всплывает в этой же вкладке, подпись — выбранная модель, скачивание — её STEP; закрывается по Esc
                await page.click('.v3d-open')
                await page.wait_for_function("(()=>{const b=document.querySelector('.v3d-back');return b&&!b.hidden&&(b.dataset.ready||!document.getElementById('v3dMsg').textContent.startsWith('Загрузка'))})()", timeout=90000)
                v = await page.evaluate("({sub:document.getElementById('v3dSub').textContent,dl:document.getElementById('v3dDl').href,msg:document.getElementById('v3dMsg').hidden?'':document.getElementById('v3dMsg').textContent})")
                check(mark in v['sub'] and '15-18_5kw.zip' in v['dl'], f"НВ ПЧ: окно 3D — {v['sub']}, STEP выбранного корпуса" + (f" (WebGL недоступен: {v['msg']})" if v['msg'] else ''))
                if not v['msg']:
                    # снятие детали щелчком (центр окна — лицевая крышка), возврат; размерные линии Ш, В, Г
                    st = await page.query_selector('#v3dStage canvas'); bb = await st.bounding_box()
                    await page.mouse.click(bb['x'] + bb['width'] * 0.5, bb['y'] + bb['height'] * 0.5); await page.wait_for_timeout(300)
                    took = await page.evaluate("!document.getElementById('v3dUndo').disabled")
                    await page.click('#v3dUndo'); back = await page.evaluate("document.getElementById('v3dUndo').disabled")
                    check(took and back, 'НВ ПЧ: окно 3D — деталь снимается щелчком и возвращается')
                    await page.click('#v3dDims'); await page.wait_for_timeout(200)
                    dims = await page.evaluate("[...document.querySelectorAll('.v3d-dim')].filter(e=>e.style.display!=='none').map(e=>e.textContent)")
                    check(len(dims) == 3 and 'Ш 176 мм' in dims and 'В 295 мм' in dims, 'НВ ПЧ: окно 3D — габариты по документации: ' + ', '.join(dims))
                await page.keyboard.press('Escape')
                check(await page.evaluate("document.querySelector('.v3d-back').hidden"), 'НВ ПЧ: окно 3D закрывается по Esc')
                # у каждого корпуса есть файл предпросмотра (GLB), у ZIP-моделей — сам ZIP на сайте
                miss = await page.evaluate("""(async()=>{const N=window.NV,u=new Set(),bad=[];
                  for(const s in N.PCH)for(const v in N.PCH[s].variants)for(const m of N.PCH[s].variants[v].models){const r=N.model3d(s+':'+v,m);if(r){u.add(r.view);u.add(r.view.replace(".glb",".json"));if(r.zip)u.add(r.url)}}
                  for(const k in N.UPP)for(const m of N.UPP[k].models){const r=N.model3d(k,m);if(r){u.add(r.view);u.add(r.view.replace(".glb",".json"));if(r.zip)u.add(r.url)}}
                  for(const x of u){const r=await fetch(x,{method:'HEAD'});if(!r.ok)bad.push(x)}return [u.size,bad]})()""")
                check(miss[0] > 80 and not miss[1], f'НВ: 3D-модели и файлы предпросмотра на месте ({miss[0]} файлов)' + (f': нет {miss[1][:4]}' if miss[1] else ''))
                # GS9: габариты по руководству (разд. 4) и 3D-модель только того же корпуса
                g9 = await page.evaluate("""(()=>{const N=window.NV,f=k=>N.UPP.gs9.models.find(m=>m.kw[0]===k),r=k=>{const x=N.model3d('gs9',f(k));return x?x.view.split('/').pop():null};
                  return [f(185).dims.join('x'), f(200).dims.join('x'), f(400).dims.join('x'), r(185), r(200), r(400), r(630)]})()""")
                check(g9 == ['258x470x310', '366x460x363', '443.5x557x285', 'ESQ-GS9_132-185kW.glb', None, 'ESQ-GS9_200-400kW.glb', 'ESQ-GS9_200-400kW.glb'], f'НВ УПП: GS9 — габариты и 3D по руководству: {g9}')

        st = await page.evaluate('window.__scrubStat')
        check(bool(st) and st['removed'] > 0 and st['orphans'] > 0, f'скрытое содержимое шаблонов и чертежей удалено из ТКП (pdfscrub.js): {st}')

        check_nv_docs()
        check(not errors, 'нет ошибок JavaScript' + (': ' + '; '.join(errors[:3]) if errors else ''))
        await browser.close()

asyncio.run(main())
print('\nИТОГ: ' + ('все проверки пройдены' if not fails else f'не пройдено {len(fails)}'))
sys.exit(1 if fails else 0)
