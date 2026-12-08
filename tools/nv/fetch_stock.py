#!/usr/bin/env python3
"""Тормозные резисторы и прерыватели с сайта ООО «Элком» (каталог, фильтр «тормозной прерыватель / тормозной резистор»)
→ nv_stock.js: window.NV_STOCK = { date, src, items: [...] }.

Конфигуратор НВ подбирает тормозные резисторы и прерыватели только из этого списка и показывает наличие на складах.
Не берётся: прерыватель ESQDB-4045 (EXCLUDE). Позиции Hyundai (прерыватели BRD-VZ3, резисторы RB) помечаются hy: true —
конфигуратор предлагает их только с галочкой «Учитывать Hyundai».

    python3 tools/nv/fetch_stock.py            # обновить nv_stock.js в корне репозитория
    python3 tools/nv/fetch_stock.py --check    # только показать, что на сайте

По будням 9:17 и 15:17 МСК запускается автоматически — .github/workflows/nv-stock.yml (коммит в main, если наличие изменилось).
"""
import html, json, os, re, sys, datetime, urllib.request

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'nv_stock.js')
SITE = 'https://www.elcomspb.ru'
LIST = (SITE + '/retail/invertors/filter/heat_gun-is-%D1%82%D0%BE%D1%80%D0%BC%D0%BE%D0%B7%D0%BD%D0%BE%D0%B9%20%D0%BF%D1%80%D0%B5%D1%80%D1%8B%D0%B2%D0%B0%D1%82%D0%B5%D0%BB%D1%8C'
        '-or-%D1%82%D0%BE%D1%80%D0%BC%D0%BE%D0%B7%D0%BD%D0%BE%D0%B9%20%D1%80%D0%B5%D0%B7%D0%B8%D1%81%D1%82%D0%BE%D1%80/apply/?setView=block')
EXCLUDE = [r'4045']                       # по названию: эти позиции не предлагать


def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (esq-configurator stock)'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode('utf-8', 'replace')


def num(s):
    s = s.replace(',', '.').strip()
    return float(s) if s else None


def stock(block):
    """→ (СПб шт | None, примечание СПб, другие склады шт)"""
    spb, note, other = None, '', 0
    for k, v in re.findall(r'<span>([^<]+):</span>\s*<span class="card_prop__row-right"\s*>\s*([^<]*?)\s*<', block):
        v = html.unescape(v).replace('\xa0', ' ').strip()
        m = re.match(r'(\d+)\s*шт', v)
        if 'Санкт' in k:
            if m: spb = int(m.group(1))
            else: note = v
        elif m:
            other += int(m.group(1))
    return spb, note, other


def parse(page):
    items = []
    for c in page.split('<div class="product-list__item product"')[1:]:
        t = re.search(r'class="product-card__title" href="([^"]+)">\s*([^<]+?)\s*</a>', c)
        if not t: continue
        name = re.sub(r'\s+', ' ', html.unescape(t.group(2))).strip()
        art = (re.search(r'data-art="([^"]+)"', c) or [None, ''])[1]
        pr = re.search(r'class="thisPrice"[^>]*>([^<]*)<', c)
        price = num(re.sub(r'[^\d,]', '', html.unescape(pr.group(1)))) if pr else None
        spb, note, other = stock(c)
        it = dict(art=art, name=name, url=SITE + t.group(1), price=price, spb=spb, note=note, other=other)
        if 'прерыватель' in name.lower():
            m = re.search(r'(ESQ-?DBM-?\d+|ESQDB-\d+|BRD-[\w-]+)', name)
            it.update(kind='dbm', mark=m.group(1) if m else name)
        else:
            m = re.search(r'(SN-\w+|RB-[\w-]+)', name)
            w = re.search(r'(?<![\w-])(\d{1,3}(?:[ \xa0]\d{3})+|\d+)\s*Вт', name); o = re.search(r'([\d,.]+)\s*Ом', name)
            if not (m and w and o): print('  не разобрано:', name, file=sys.stderr); continue
            it.update(kind='res', mark=m.group(1).rstrip(','), P=int(re.sub(r'\D', '', w.group(1))), R=num(o.group(1)))
        if any(re.search(x, name) for x in EXCLUDE): continue
        if re.match(r'(BRD-|RB-)', it['mark']): it['hy'] = True
        items.append(it)
    return items


def main():
    items, seen = [], set()
    for p in range(1, 10):
        page = get(LIST + '&PAGEN_1=%d' % p)
        got = [i for i in parse(page) if i['art'] not in seen]
        if not got: break
        for i in got: seen.add(i['art'])
        items += got
    if len([i for i in items if i['kind'] == 'res']) < 5:
        sys.exit('мало резисторов на сайте (%d) — nv_stock.js не изменён' % len(items))
    items.sort(key=lambda i: (i['kind'], i.get('R') or 0, i.get('P') or 0, i['mark']))
    for i in items:
        print('%-4s %-16s %-26s %8s ₽  СПб %s%s, другие %s' % (i['kind'], i['art'], i['mark'], i['price'], i['spb'] if i['spb'] is not None else '—', ' (' + i['note'] + ')' if i['note'] else '', i['other']))
    if '--check' in sys.argv: return
    data = dict(date=datetime.date.today().isoformat(), src=LIST, items=items)
    js = ('/* Тормозные резисторы и прерыватели с сайта ООО «Элком» с наличием — tools/nv/fetch_stock.py (не править вручную) */\n'
          'window.NV_STOCK = ' + json.dumps(data, ensure_ascii=False, indent=0).replace('\n', '') + ';\n')
    js = js.replace('}, {', '},\n{').replace('"items": [{', '"items": [\n{')
    old = open(OUT, encoding='utf-8').read() if os.path.exists(OUT) else ''
    if old == js: print('без изменений'); return
    open(OUT, 'w', encoding='utf-8').write(js)
    print(OUT, len(items), 'позиций')


if __name__ == '__main__':
    main()
