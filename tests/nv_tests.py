"""Автотесты конфигураторов НВ ПЧ и НВ УПП — общие для esq-configurator и esq-config (файл переносится tools/nv/sync_config.py,
   правится только в esq-configurator). Вызываются из tests/run_tests.py; отдельно, только НВ (быстрее):
     python3 tests/nv_tests.py        (нужны playwright с Chromium, pdfplumber, python-docx, openpyxl, Pillow; свой Chrome — CHROME_PATH)
   Проверяется: подбор по двигателю, тормозной резистор, несколько позиций в ТКП и спецификация Excel, цены опций, фото изделий,
   все модели без пустых значений, ТКП в PDF и Word (на сайте с реестром — и запись в реестр), окно 3D, файлы 3D и документов. """
import asyncio, functools, glob, http.server, io, json, os, re, sys, tempfile, threading
import pdfplumber
import openpyxl
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HAS_REGISTRY = os.path.exists(os.path.join(ROOT, 'registry.js'))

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

def check_nv_docs(check):
    """Все документы, на которые ссылаются серии НВ (docs: [[файл, название]] в nv_data.js), лежат в assets/docs_nv."""
    src = open(os.path.join(ROOT, 'nv_data.js'), encoding='utf-8').read()
    files = set(re.findall(r"\['([^'\s]+\.(?:pdf|xml|gsd|zip))',\s*'", src))
    miss = sorted(f for f in files if not os.path.exists(os.path.join(ROOT, 'assets', 'docs_nv', f)))
    check(len(files) >= 20 and not miss, 'НВ: документы для скачивания на месте (%d файлов)%s' % (len(files), ' — нет: ' + ', '.join(miss) if miss else ''))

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


async def run(page, base, check, tkp, word, last_pdf):
    """page — вкладка Playwright, base — адрес сайта, check(условие, текст), tkp() → (листов, текст листа i), word() → (текст, разделов),
       last_pdf['data'] — байты последнего скачанного PDF."""
    LAST_PDF = last_pdf
    # ---------- НВ УПП: подбор по двигателю ----------
    print('НВ УПП: подбор по двигателю')
    await page.goto(base + 'nv_upp.html'); await page.wait_for_timeout(500)
    await page.evaluate("document.getElementById('motorPick').open = true")
    async def ump(kw, a, u, load):
        await page.fill('#mpKw', kw); await page.fill('#mpA', a); await page.select_option('#mpU', u); await page.select_option('#mpLoad', load)
        await page.click('#motorPick .btn')
        return [await page.input_value(i) for i in ('#series', '#wiring', '#power')], await page.text_content('#mpNote')
    r, t = await ump('55', '105', '4T', 'pump')
    check(r == ['gs9', 'line', 'ESQ-GS9-055'] and 'гидроудар' in t and 'треугольник' not in t, f'УПП: насос 55 кВт → {r[2]}, подсказка о плавном останове, без «треугольника»')
    r, t = await ump('90', '170', '4T', 'heavy')
    check(r[2] == 'ESQ-GS9-110' and 'ступень выше' in t and '30 в час' in t, f'УПП: тяжёлый пуск 90 кВт → {r[2]}')
    hid = await page.evaluate("[getComputedStyle(document.getElementById('wiringRow')).display, document.getElementById('mpDeltaRow').hidden, document.querySelector('#ctlRow .note').textContent]")
    check(hid[0] == 'none' and hid[1] and 'на заказ' in hid[2], f'УПП GS9: поля «Схема подключения» нет, внешнее питание цепей управления — исполнение на заказ: {hid}')
    r, t = await ump('400', '', '7T', 'gen')
    check(r[0] == 'gs7' and '7T' in r[2] and 'внешний' in t, f'УПП: 690 В 400 кВт → {r[2]}, внешний байпас')

    # ---------- НВ ПЧ: тормозной резистор по циклу ----------
    print('НВ ПЧ: тормозной резистор по циклу')
    await page.goto(base + 'nv_pch.html'); await page.wait_for_timeout(500)
    await page.evaluate("(()=>{const c=(i,x)=>{const e=document.getElementById(i);e.value=x;e.dispatchEvent(new Event('change',{bubbles:true}))};c('series','790');c('power',[...document.getElementById('power').options].find(o=>o.text.startsWith('18,5')).value);document.getElementById('brCalc').open=true})()")
    for k, v in (('brJ', '2.5'), ('brN', '1480'), ('brTb', '5'), ('brCyc', '60')): await page.fill('#' + k, v)
    await page.click('#brCalc .btn')
    t = await page.text_content('#extPick_bres'); n_ = await page.text_content('#brNote')
    site = await page.evaluate("(t)=>(window.NV_STOCK?NV_STOCK.items:[]).filter(i=>i.kind==='res').some(i=>t.includes(i.mark+' (арт. '+i.art+')'))", t)
    check(await page.input_value('#ext_bres') == 's2' and site and '10,8 кВт' in n_ and (await page.locator('#extPick_bres .stock-badge').count() == 1),
          f'останов 2,5 кг·м² / 1480 об/мин / 5 с → резистор с сайта и наличие: {t[:60]}…, пик 10,8 кВт')
    await page.select_option('#brMode', 'lift')
    for k, v in (('brM', '5'), ('brV', '0.15'), ('brTl', '20')): await page.fill('#' + k, v)
    await page.click('#brCalc .btn')
    rows = await page.evaluate("nvState().optRows.map(r=>r.name)")
    check(any('цикла' in r and 'Арт. 08.' in r for r in rows), f'опускание 5 т / 0,15 м/с → резистор в ТКП: {rows}')

    # ---------- НВ: несколько позиций в одном ТКП и спецификация Excel ----------
    print('НВ: несколько позиций в одном ТКП, спецификация Excel')
    CHN = "(a)=>{const c=(i,v)=>{const e=document.getElementById(i);e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))};a.forEach(x=>c(x[0],x[1]))}"
    for pg_, first, second in [('nv_pch.html', [['series', '770'], ['variant', 'std'], ['net', '4T'], ['power', 'ESQ-770-4T0185G/0220P'], ['optProto', 'dp1']], [['series', '230'], ['net', '4T']]),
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
    bad = await page.evaluate(r"""()=>{const c=(i,v)=>{const e=document.getElementById(i);e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))};const out=[];
      const site=new Set((window.NV_STOCK?NV_STOCK.items:[]).map(i=>i.art));
      for(const s of [...series.options].map(o=>o.value)){c('series',s);for(const v of [...variant.options].map(o=>o.value)){c('variant',v);
        for(const n of [...net.options].filter(o=>!o.disabled).map(o=>o.value)){c('net',n);for(const pw of [...power.options].map(o=>o.value)){c('power',pw);
          for(const id of ['dbm','bres']){const sel=document.getElementById('ext_'+id);for(const o of [...sel.options].slice(1)){c('ext_'+id,o.value);
            const t=document.getElementById('extPick_'+id).textContent, a=(t.match(/арт\. ([\d.]+)/)||[])[1];
            if(!a||!site.has(a)||/BRD-VZ3|4045|RB-/.test(t)) out.push(pw+' '+id+' '+t.slice(0,50));}c('ext_'+id,'');}}}}}return out}""")
    check(bad == [], 'резисторы и прерыватели — только позиции сайта ООО «Элком» (без Hyundai BRD-VZ3 / RB и 4045)' + (': ' + '; '.join(bad[:3]) if bad else ''))
    hy = await page.evaluate("""()=>{const c=(i,v)=>{const e=document.getElementById(i);e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))};
      c('series','230');c('variant','std');c('net','4T');c('power',[...power.options].find(o=>/45/.test(o.text)).value);
      const h=document.getElementById('brHy');h.checked=true;h.dispatchEvent(new Event('change',{bubbles:true}));c('ext_dbm','s0');
      const r=[document.getElementById('extPick_dbm').textContent];h.checked=false;h.dispatchEvent(new Event('change',{bubbles:true}));r.push(document.getElementById('extPick_dbm').textContent);return r}""")
    check('BRD-VZ3-550H' in hy[0] and 'ESQ-DBM' in hy[1], f'«Учитывать Hyundai»: 230 45 кВт → {hy[0][:30]}…, без галочки → {hy[1][:30]}…')
    await page.evaluate("""()=>{const c=(i,v)=>{const e=document.getElementById(i);e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))};
      c('series','770');c('variant','std');c('net','4T');c('power','ESQ-770-4T3150G/3500P');c('ext_dbm','s0');c('ext_bres','s0')}""")
    t = await page.text_content('#extPick_bres')
    check('ESQ-DBM' in await page.text_content('#extPick_dbm') and 'на каждый из 2 прерывателей' in t, '770 315 кВт: 2 прерывателя, резисторы поровну на каждый')
    await page.evaluate("""()=>{const c=(i,v)=>{const e=document.getElementById(i);e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))};
      c('power','ESQ-770-4T0185G/0220P');c('optProto','dp1');c('ext_acl','s0');c('ext_bres','s0')}""")
    await page.wait_for_timeout(200)
    ins = page.locator('#optPrices .op-p')
    check(await ins.count() == 3, f'цены опций: строк {await ins.count()} (плата, дроссель, резистор)')
    cl = await page.evaluate("""()=>{const c=(i,v)=>{const e=document.getElementById(i);e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))};
      const dis=(id,v)=>[...document.getElementById(id).options].find(o=>o.value===v).disabled, ioAll=()=>[...optIo.options].slice(1).every(o=>o.disabled), r={};
      const sv=['optProto','optEnc','optIo'].map(i=>[i,document.getElementById(i).value]);
      c('optProto','');c('optIo','');c('optEnc','pgcan');r.io=ioAll();r.dpStd=dis('optProto','dp');r.tcp=!dis('optProto','tcp');r.dp01=dis('optProto','dp01');c('optEnc','');c('optIo','io1');r.io1=['tcp','pn','dp1'].every(v=>dis('optProto',v));c('optIo','');c('optEnc','pgcan');
      c('variant','ip54');c('power','ESQ F 770-4T0185G/0220P-IP54');c('optEnc','pgcan');r.dpIp54=!dis('optProto','dp');
      c('series','790');c('power',[...power.options].find(o=>/18,5/.test(o.text)).value);c('optProto','tcp');c('optEnc','htl');r.slots790=ioAll();
      c('optProto','');c('optEnc','');c('series','770');c('variant','std');c('net','4T');c('power','ESQ-770-4T0185G/0220P');sv.forEach(([i,v])=>c(i,v));return r}""")
    check(all(cl.values()), f'платы 770/790: несовместимые недоступны (группа A, Profibus DP02 + группа A, 2 слота F790): {cl}')
    nb = await page.evaluate("[...document.querySelectorAll('#extRow_acl .stock-badge, #stk_optProto .stock-badge')].length")
    check(nb == 2, f'наличие показано у опций: дроссель и плата протокола — плашек {nb}')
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
    # ---------- НВ: «Сбросить» оставляет выбранную серию ----------
    print('НВ: сброс конфигурации')
    await page.evaluate(sel + "([['series', '230'], ['net', '4T']])"); await page.wait_for_timeout(200)
    last = await page.evaluate("[...document.getElementById('power').options].pop().value")
    await page.select_option('#power', last); await page.wait_for_timeout(300)
    await page.evaluate("window.confirm = () => true")
    async with page.expect_navigation(): await page.click('.fs-reset')
    await page.wait_for_timeout(600)
    r = [await page.input_value(i) for i in ('#series', '#power')]
    check(r[0] == '230' and r[1] != last, f'НВ ПЧ: «Сбросить» — серия 230 осталась, остальное по умолчанию: {r}')
    await page.evaluate("localStorage.clear()")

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
    await page.evaluate("(()=>{const e=document.getElementById('series');e.value='770';e.dispatchEvent(new Event('change',{bubbles:true}))})()")
    await page.fill('#mpT', '45'); await page.fill('#mpH', '2000')
    r, t = await mp('15', '30', '4T', 'gen')
    check(r[2] == 'ESQ-770-4T0220G/0300P' and 'снижается до 77 %' in t, f'+45 °C, 2000 м: 15 кВт / 30 А → {r[2]} (ток ×0,77)')
    await page.fill('#mpT', ''); await page.fill('#mpH', ''); await page.fill('#mpN', '2')
    r, t = await mp('15', '30', '4T', 'gen')
    check(r[2] == 'ESQ-770-4T0370G/0450P' and 'Групповой привод: 2 двигателя' in t and '66 А' in t, f'2 двигателя по 30 А → {r[2]} (≥ 1,1 × 60 А)')
    await page.fill('#mpN', '1')
    sw = await page.evaluate("document.querySelector('.stock-badge')?.textContent")
    check(re.search(r'на \d\d\.\d\d\.\d{4} \d\d:\d\d', sw or '') and not await page.locator('.stock-when').count(), f'дата и время проверки наличия — у самой опции: {sw}')
    portal = [f for f in glob.glob(os.path.join(ROOT, '*.html')) if 'portal.elcomspb.ru' not in open(f, encoding='utf-8').read()]
    check(not portal, f'кнопка «Вернуться на портал» на всех страницах: нет в {portal}')
    mnt = {}
    for ser_ in ('f190s', '770', '790'):
        await page.evaluate("s=>{const e=document.getElementById('series');e.value=s;e.dispatchEvent(new Event('change',{bubbles:true}))}", ser_)
        mnt[ser_] = await page.evaluate("[...document.getElementById('optMount').options].some(o=>/основани/i.test(o.text))")
    check(all(mnt.values()), f'крепёжное основание выносного пульта в опциях серий: {mnt}')
    await page.evaluate("s=>{const e=document.getElementById('series');e.value=s;e.dispatchEvent(new Event('change',{bubbles:true}))}", '230')
    r = await page.evaluate("[document.getElementById('optMount').closest('.param').style.display, [...document.getElementById('optPult').options].map(o=>o.text).join('|'), window.NV.CARDS['230'].map(c=>c.art).join()]")
    check(r[0] == 'none' and 'Выносной пульт управления для ESQ-230 (с крепёжным основанием)' in r[1] and r[2] == '08.06.05.001061', f'ESQ-230: выносной пульт 08.06.05.001061 с крепёжным основанием, без отдельной позиции основания: {r}')

    # ---------- НВ ПЧ и НВ УПП ----------
    for pg_, label, setup, mark in [
            ('nv_pch.html', 'НВ ПЧ', "(()=>{const c=(i,v)=>{const e=document.getElementById(i);e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))};c('series','770');c('variant','std');c('net','4T');c('power','ESQ-770-4T0185G/0220P');c('optProto','dp1')})()", 'ESQ-770-4T0185G/0220P'),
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
        if HAS_REGISTRY:   # сайт с реестром выданных ТКП (esq-config): обе выгрузки записаны
            reg = await page.evaluate("JSON.parse(localStorage.getItem('esq.registry') || '[]').filter(e => e.mark === '" + mark + "').map(e => e.product + ' ' + e.fmt)")
            check(len(reg) == 2 and reg[0].startswith(label), f'{label}: ТКП записаны в реестр (PDF и Word): {reg}')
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
                dims = await page.evaluate("[...document.querySelectorAll('.v3d-dim:not(.v3d-hole)')].filter(e=>e.style.display!=='none').map(e=>e.textContent)")
                check(len(dims) == 3 and 'Ш 176 мм' in dims and 'В 295 мм' in dims, 'НВ ПЧ: окно 3D — габариты по документации: ' + ', '.join(dims))
                # круглые отверстия (tools/nv/holes3d.js): диаметр — только в режиме «Отверстия» при наведении на отверстие
                await page.click('#v3dDims')
                tip = "(()=>{const t=document.querySelector('.v3d-hole');return t&&!t.hidden?t.textContent:''})()"
                pts0 = await page.evaluate("document.querySelector('.v3d-back').holePts()")
                await page.click('#v3dHoles'); await page.wait_for_timeout(300)
                n = int(await page.evaluate("document.querySelector('.v3d-back').dataset.holes") or 0)
                seen = set()
                for p in await page.evaluate("document.querySelector('.v3d-back').holePts()"):
                    await page.mouse.move(p['x'], p['y']); await page.wait_for_timeout(60)
                    t = await page.evaluate(tip)
                    if t: seen.add(t.split(' мм')[0])
                await page.mouse.move(bb['x'] + 5, bb['y'] + 5); await page.wait_for_timeout(300)
                fill = await page.evaluate("getComputedStyle(document.getElementById('v3dHoles')).backgroundColor")
                check(n >= 5 and not pts0 and 'Ø 6,5' in seen and fill == 'rgb(213, 236, 238)' and not await page.evaluate(tip),
                      f'НВ ПЧ: окно 3D — отверстия: диаметр при наведении в режиме «Отверстия» ({n} шт., видно: {", ".join(sorted(seen))}; нажатая кнопка выделена: {fill})')
                await page.click('#v3dHoles')
            await page.keyboard.press('Escape')
            check(await page.evaluate("document.querySelector('.v3d-back').hidden"), 'НВ ПЧ: окно 3D закрывается по Esc')
            # у каждого корпуса есть файл предпросмотра (GLB), у ZIP-моделей — сам ZIP на сайте
            miss = await page.evaluate("""(async()=>{const N=window.NV,u=new Set(),bad=[];
              for(const s in N.PCH)for(const v in N.PCH[s].variants)for(const m of N.PCH[s].variants[v].models){const r=N.model3d(s+':'+v,m);if(r){u.add(r.view);u.add(r.view.replace(".glb",".json"));if(r.zip)u.add(r.url)}}
              for(const k in N.UPP)for(const m of N.UPP[k].models){const r=N.model3d(k,m);if(r){u.add(r.view);u.add(r.view.replace(".glb",".json"));if(r.zip)u.add(r.url)}}
              for(const x of u){const r=await fetch(x,{method:'HEAD'});if(!r.ok)bad.push(x)}return [u.size,bad]})()""")
            check(miss[0] > 80 and not miss[1], f'НВ: 3D-модели и файлы предпросмотра на месте ({miss[0]} файлов)' + (f': нет {miss[1][:4]}' if miss[1] else ''))
            # корпуса ESQ-230 18,5–200 кВт построены по рисунку: диаметры отверстий не известны — в окне 3D не показываются
            import json as _json
            gen = [f for f in glob.glob(os.path.join(ROOT, 'assets/nv/3d/view/ESQ-230_4T_*.json'))]
            bad = [os.path.basename(f) for f in gen if _json.load(open(f)).get('holes')]
            check(len(gen) == 7 and not bad, f'НВ: ESQ-230 18,5–200 кВт — без диаметров отверстий ({len(gen)} моделей)' + (f': есть у {bad}' if bad else ''))
            # STEP на сайте — без метаданных производителя: автор и организация ESQ, без китайского текста и кодов изделий завода
            import zipfile as _zf, re as _re
            dirty = []
            for f in sorted(glob.glob(os.path.join(ROOT, 'assets/nv/3d/*.zip'))):
                with _zf.ZipFile(f) as z: t = z.read(z.namelist()[0])
                if b"('ESQ'),('ESQ'),'ESQ','ESQ'" not in t[:2000] or _re.search(rb"\\X2\\|[\x80-\xff]|KD600|SD600|sd600|CA[12]00|EN750|ranqinwen|chenshiquan", t): dirty.append(os.path.basename(f))
            check(not dirty, f'НВ: STEP на сайте без метаданных производителя (все — ESQ)' + (f': не очищены {dirty[:4]}' if dirty else ''))
            # GS9: габариты по руководству (разд. 4) и 3D-модель только того же корпуса
            g9 = await page.evaluate("""(()=>{const N=window.NV,f=k=>N.UPP.gs9.models.find(m=>m.kw[0]===k),r=k=>{const x=N.model3d('gs9',f(k));return x?x.view.split('/').pop():null};
              return [f(185).dims.join('x'), f(200).dims.join('x'), f(400).dims.join('x'), r(185), r(200), r(400), r(630)]})()""")
            check(g9 == ['258x470x310', '366x460x363', '443.5x557x285', 'ESQ-GS9_132-185kW.glb', None, 'ESQ-GS9_200-400kW.glb', 'ESQ-GS9_200-400kW.glb'], f'НВ УПП: GS9 — габариты и 3D по руководству: {g9}')

    check_nv_docs(check)


# ---------- отдельный запуск: только НВ ----------
def _serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv.server_address[1]

async def _main():
    import docx as pydocx
    from playwright.async_api import async_playwright
    fails, last = [], {}
    def check(cond, msg):
        print(('  ok   ' if cond else '  FAIL ') + msg)
        if not cond: fails.append(msg)
    base = 'http://127.0.0.1:%d/' % _serve()
    async with async_playwright() as pw:
        kw = {'args': ['--no-sandbox']}
        if os.environ.get('CHROME_PATH'): kw['executable_path'] = os.environ['CHROME_PATH']
        browser = await pw.chromium.launch(**kw)
        ctx = await browser.new_context(accept_downloads=True)
        await ctx.route('https://cdn.jsdelivr.net/**', lambda r: r.abort())
        await ctx.route('https://functions.yandexcloud.net/**', lambda r: r.abort())
        page = await ctx.new_page(); errors = []
        page.on('pageerror', lambda e: errors.append(str(e))); page.on('dialog', lambda d: asyncio.ensure_future(d.dismiss()))
        async def word():
            async with page.expect_download(timeout=180000) as dl:
                await page.click('a.btn-word')
            d = pydocx.Document(await (await dl.value).path())
            parts = [p.text for p in d.paragraphs] + [c.text for t in d.tables for row in t.rows for c in row.cells]
            return ' '.join(parts), len(d.sections)
        async def tkp():
            async with page.expect_download(timeout=120000) as dl:
                await page.click('a.btn-primary')
            data = open(await (await dl.value).path(), 'rb').read(); last['data'] = data
            with pdfplumber.open(io.BytesIO(data)) as pdf: n = len(pdf.pages)
            log = await page.evaluate("() => (window.__tkpLog || []).map(([p, s]) => [typeof p === 'number' ? p : window.__tkpLog.pages.indexOf(p), s])")
            return n, lambda i: ' '.join(s for p, s in log if p == i).replace('А', 'A')
        await page.goto(base + 'nv_pch.html'); await page.wait_for_timeout(500)
        await run(page, base, check, tkp, word, last)
        check(not errors, 'нет ошибок JavaScript' + (': ' + '; '.join(errors[:3]) if errors else ''))
        await browser.close()
    print('\nИТОГ НВ: ' + ('все проверки пройдены' if not fails else 'не пройдено %d' % len(fails)))
    return 1 if fails else 0

if __name__ == '__main__':
    sys.exit(asyncio.run(_main()))
