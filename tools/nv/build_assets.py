"""Картинки и вырезки для конфигураторов НВ ПЧ и НВ УПП — из «Каталога ПЧ и УПП ESQ (2026)» (облако ESQ).

    python3 tools/nv/build_assets.py "Каталог ПЧ и УПП ESQ (2026)_v1.01.pdf" [assets/docs_nv/RE_ESQ-770.pdf]

Создаёт:
  assets/nv/cat.pdf          — нужные листы каталога (схемы подключения и габаритные рисунки) — для ТКП (вектором);
  assets/nv/fig/<id>.webp    — габаритные рисунки для сайта;
  assets/nv/sch/<id>.webp    — схемы подключения для сайта;
  assets/nv/dim.pdf, dim/<id>.webp — габаритные рисунки из руководств по эксплуатации (буквы размеров — по-русски);
  assets/nv/pwr.pdf          — листы 13–14 руководства ESQ-770 со схемами силовой части (рис. 2-1…2-3) — для ТКП (вектором);
  assets/nv/photo/<id>.png|webp — фото изделий (вырезаны из листов «Расшифровка обозначения», с прозрачностью).
Серые подложки под габаритными рисунками убираются. Затем: python3 tools/optimize_pdf.py assets/nv/cat.pdf (если нужно).
Нужны poppler-utils (pdftoppm, pdfimages), pypdf, pikepdf, PyMuPDF, Pillow. Области (pt от левого верхнего угла листа A5 каталога)
должны совпадать с NV.FIG / NV.SCH в nv_data.js.
"""
import os, subprocess, sys, tempfile, glob
from pypdf import PdfReader, PdfWriter
from PIL import Image

SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'nv')
# страницы каталога (номер листа PDF, с 1), которые попадают в cat.pdf, — в этом порядке
PAGES = [14, 22, 23, 35, 53, 68, 73, 77, 16, 24, 25, 26, 39, 40, 41, 42, 43, 55, 56, 69, 70, 74, 78]
FIG = {   # id: (лист PDF каталога, [x0, y0, x1, y1])
    'f190s_1': (16, [34, 49, 391, 213]), 'f190s_2': (16, [34, 219, 391, 382]), 'f190s_3': (16, [34, 388, 391, 563]),
    '230_1': (24, [34, 426, 391, 561]), '230_2': (25, [29, 48, 385, 216]), '230_3': (25, [29, 221, 385, 389]),
    '230_4': (25, [29, 395, 385, 562]), '230_5': (26, [34, 48, 391, 225]),
    '770_1': (39, [29, 48, 385, 204]), '770_2': (39, [29, 210, 385, 375]), '770_3': (39, [29, 381, 385, 561]),
    '770_4': (40, [33, 48, 390, 239]), '770_5': (40, [34, 387, 391, 561]), '770_6': (41, [29, 204, 385, 385]),
    '770_7': (42, [34, 368, 391, 549]), '770_8': (43, [29, 250, 385, 431]),
    '790_1': (55, [29, 40, 385, 299]), '790_2': (55, [29, 303, 385, 562]), '790_3': (56, [34, 40, 390, 299]), '790_4': (56, [34, 303, 390, 562]),
    'gs7_1': (69, [29, 200, 385, 378]), 'gs7_2': (69, [29, 383, 386, 564]), 'gs7_3': (70, [34, 49, 390, 248]), 'gs7_4': (70, [34, 253, 390, 451]),
    'gs9_1': (74, [34, 217, 391, 421]), 'gs9mini_1': (78, [34, 165, 391, 342]), 'gs9mini_2': (78, [34, 348, 391, 557]),
}
SCH = {
    'f190s': (14, [25, 80, 396, 560]), '230a': (22, [25, 100, 396, 566]), '230b': (23, [20, 100, 392, 560]),
    '770': (35, [20, 78, 392, 566]), '790': (53, [20, 78, 392, 560]), 'gs7': (68, [25, 78, 396, 560]),
    'gs9': (73, [20, 78, 392, 560]), 'gs9mini': (77, [20, 78, 392, 560]),
}
PHOTO = {'f190s': (10, 1, 2), '230': (18, 0, 1), '770': (28, 0, 1), '770s': (28, 2, 3), '790': (48, 1, 2),
         'gs7': (66, 0, 1), 'gs9': (72, 1, 2), 'gs9mini': (76, 0, 1)}

# Габаритные рисунки из руководств по эксплуатации (assets/docs_nv) → assets/nv/dim.pdf и assets/nv/dim/<id>.webp.
# DIM_PAGES — листы руководств в порядке листов dim.pdf; DIM — id: (лист dim.pdf, [x0, y0, x1, y1] pt от левого верхнего угла).
# Должны совпадать с NV.DIMF в nv_data.js.
DIM_PAGES = [('RE_ESQ_F190s', 15), ('RE_ESQ_F190s', 16), ('RE_ESQ-230', 8), ('RE_ESQ-230', 9), ('RE_ESQ_F790_EN', 11), ('RE_ESQ_F790_EN', 12),
             ('RE_ESQ-770', 21), ('RE_ESQ-770', 22), ('RE_ESQ-770', 23), ('RE_ESQ-770', 24), ('RE_ESQ-770', 25), ('RE_ESQ-770', 26), ('RE_ESQ-770', 27)]
DIM = {
    'f190s_1': (0, [105.1, 362.5, 327.3, 494.1]), 'f190s_2': (1, [106.8, 30.0, 299.2, 167.1]), 'f190s_3': (1, [87.3, 184.3, 318.7, 333.8]),
    '230_1': (2, [50, 19, 347, 158]), '230_2': (2, [48, 175, 340, 338]), '230_3': (2, [104, 357, 311, 515]),
    '230_4': (3, [90, 20, 349, 156]), '230_5': (3, [86, 164, 352, 312]),
    '790_a': (4, [71.8, 290, 205, 404.8]), '790_b': (4, [205, 266, 375.2, 404.8]),
    '790_c': (5, [47.6, 28.6, 182, 158.2]), '790_d': (5, [182, 28.6, 343.3, 158.2]),
    '770_6': (6, [87.8, 75.6, 352.5, 187.9]), '770_7': (6, [84.0, 368.5, 352.8, 480.6]), '770_8': (7, [42.1, 213, 356.1, 370.6]),
    '770_9': (8, [72.6, 174.9, 366.9, 322.6]), '770_10': (9, [84.1, 57, 327.7, 192.9]), '770_11': (9, [41.5, 305.5, 357.1, 457.0]),
    '770_12': (10, [34, 304, 364, 459]), '770_13': (11, [63.4, 248.9, 332.2, 363.6]), '770_14': (12, [64.7, 57.5, 378.8, 214.8]),
}
# буквы, нарисованные кривыми (ESQ-230, рис. 5; ESQ F 790, рис. 2-4) или в растре (ESQ-770, рис. 2-12): (bbox, новая надпись, поворот 90°)
DIM_PATCH = {
    3: [([123.5, 172.2, 131.2, 178.2], 'Ш', 0), ([220.2, 172.0, 225.2, 178.0], 'Г', 0), ([290.3, 172.2, 301.6, 178.2], 'Ш1', 0),
        ([161.4, 245.2, 167.4, 250.0], 'В', 1), ([182.2, 242.0, 188.2, 251.8], 'В2', 1), ([335.6, 243.2, 341.6, 251.8], 'В1', 1)],
    4: [([99.8, 306.1, 104.0, 309.6], 'Ш1', 0), ([76.0, 353.1, 79.5, 357.3], 'В1', 1), ([101.0, 395.8, 103.0, 399.2], 'Ш', 0), ([124.4, 353.9, 127.9, 355.9], 'В', 1),
        ([166.2, 395.8, 168.2, 399.2], 'Г', 0), ([249.6, 269.1, 253.6, 272.6], 'Ш1', 0), ([219.5, 331.4, 222.8, 335.2], 'В1', 1),
        ([250.7, 391.1, 252.4, 394.4], 'Ш', 0), ([284.8, 331.9, 288.0, 333.9], 'В', 1), ([332.9, 391.1, 334.9, 394.4], 'Г', 0)],
    5: [([81.6, 50.1, 83.1, 52.3], 'Ш', 0), ([80.9, 54.3, 83.8, 56.5], 'Ш1', 0), ([51.7, 103.7, 53.8, 105.2], 'В', 1), ([57.2, 103.1, 59.4, 106.0], 'В1', 1),
        ([150.0, 50.1, 152.9, 52.3], 'Г1', 0), ([150.4, 54.3, 151.8, 56.5], 'Г', 0), ([255.0, 32.6, 259.0, 35.6], 'Г1', 0), ([255.2, 37.3, 257.6, 40.2], 'Г', 0),
        ([313.1, 32.6, 315.3, 35.6], 'Ш', 0), ([312.2, 36.7, 316.2, 39.7], 'Ш1', 0), ([329.7, 91.3, 332.7, 95.2], 'В1', 1), ([335.8, 93.8, 338.7, 95.8], 'В', 1)],
    10: [([101.7, 317.9, 105.7, 321.1], 'Ш', 0), ([205.8, 315.0, 208.6, 318.2], 'Г', 0), ([300.9, 323.7, 307.1, 327.2], 'Ш2', 0),
         ([158.6, 386.5, 161.1, 389.5], 'В', 0), ([247.9, 385.8, 252.4, 389.0], 'В1', 0)],
}


def strip_panels(path, pages):
    """Убрать серые подложки (k 0 0 0 0,15) и плашки с номерами под габаритными рисунками: заливка такой области → «n» (контур без заливки)."""
    import pikepdf
    pdf = pikepdf.open(path, allow_overwriting_input=True)
    for i in pages:
        pg = pdf.pages[i]; ops = pikepdf.parse_content_stream(pg); out = []; col = None; pts = []; n = 0
        for a, op in ops:
            o = str(op)
            if o in ('rg', 'g', 'k', 'sc', 'scn'): col = tuple(round(float(x), 3) for x in a if not isinstance(x, pikepdf.Name))
            elif o in ('m', 'l'): pts.append((float(a[0]), float(a[1])))
            elif o == 'c': pts.append((float(a[4]), float(a[5])))
            elif o == 're': x, y, w_, h_ = map(float, a); pts += [(x, y), (x + w_, y + h_)]
            elif o in ('f', 'f*'):
                xs = [q[0] for q in pts] or [0]; ys = [q[1] for q in pts] or [0]
                w_, h_ = max(xs) - min(xs), max(ys) - min(ys)
                if col == (0.0, 0.0, 0.0, 0.15) and w_ > 150 and h_ > 80: op = pikepdf.Operator('n'); n += 1
                # бирюзовая плашка с номером рисунка каталога (белая цифра на белом фоне не видна)
                elif col == (1.0, 0.1, 0.28, 0.47) and 18 < w_ < 35 and 14 < h_ < 30: op = pikepdf.Operator('n')
                pts = []
            elif o in ('S', 's'):                                # обводка подложки (ширина подложки — 357 pt)
                xs = [q[0] for q in pts] or [0]; ys = [q[1] for q in pts] or [0]
                if max(xs) - min(xs) > 340 and max(ys) - min(ys) > 80: op = pikepdf.Operator('n')
                pts = []
            elif o in ('n', 'B', 'B*', 'b', 'b*'): pts = []
            out.append((a, op))
        pg.Contents = pdf.make_stream(pikepdf.unparse_content_stream(out))
        print('лист', i, '— убрано подложек:', n)
    pdf.save(path)


def relabel(path, figs, font, ab_pages=(), patches=None):
    """Буквенные обозначения размеров на габаритных рисунках — по-русски: W → Ш, H → В, D → Г (W1 → Ш1 …).
    На рисунках ESQ F 190s (ab_pages) монтажные размеры A, B → Ш1, В1 (латинская B неотличима от «В»).
    Клеммы силового блока (U, V, W и т. п. на рисунках ESQ-230) не трогаем: «W» на одной строке с «U» — клемма.
    Надписи «Mounting hole» (руководство ESQ F 790) → «Монтажное отверстие». patches: {лист: [(bbox, текст, поворот)]} —
    буквы, нарисованные кривыми или в растре: закрываются белым прямоугольником, поверх пишется новая надпись."""
    import re, pymupdf
    MAP = {'W': 'Ш', 'w': 'Ш', 'H': 'В', 'Н': 'В', 'D': 'Г'}
    WORDS = {'Mounting hole': 'Монтажное отверстие', 'Mounting': 'Монтажное', 'hole': 'отверстие'}
    doc = pymupdf.open(path)
    by_page = {}
    for p, box in figs: by_page.setdefault(p, []).append(pymupdf.Rect(*box))
    for i in (patches or {}): by_page.setdefault(i, [])
    for i, boxes in by_page.items():
        pg = doc[i]; spans = []
        for b in pg.get_text('dict')['blocks']:
            for l in b.get('lines', []):
                for sp in l['spans']: spans.append((sp, l['dir']))
        us = [sp['bbox'] for sp, _ in spans if sp['text'].strip() == 'U']
        todo = []
        for sp, d in spans:
            t = sp['text'].strip(); m = re.fullmatch(r'([WHDAB])(\d?)' if i in ab_pages else r'([WHDwН])(\d?)', t); r = pymupdf.Rect(sp['bbox'])
            if not any(bx.contains(r.tl) for bx in boxes): continue
            if t in WORDS:                                   # «Mounting hole» в одну строку → одна надпись; в две строки — по словам
                same = [q for q, _ in spans if q['text'].strip() == 'hole' and abs(q['origin'][1] - sp['origin'][1]) < 1 and 0 < q['bbox'][0] - r.x1 < 4]
                if t == 'hole' and any(q['text'].strip() == 'Mounting' and abs(q['origin'][1] - sp['origin'][1]) < 1 and 0 < r.x0 - q['bbox'][2] < 4 for q, _ in spans): new = ''
                else: new = 'Монтажное отверстие' if same else WORDS[t]
                fw = pymupdf.Font(fontfile=font).text_length(new or ' ', 1)
                todo.append((dict(sp, size=min(sp['size'], (same[0]['bbox'][2] - r.x0) * 1.25 / fw) if same else sp['size'] * .8), d, new, r, 1)); continue
            if not m: continue
            if t == 'W' and any(abs(u[1] - r.y0) < 3 and abs(u[0] - r.x0) < 80 for u in us): continue
            todo.append((sp, d, {'A': 'Ш1', 'B': 'В1'}.get(m.group(1)) or MAP[m.group(1)] + m.group(2), r, 0))
        for sp, d, new, r, full in todo:
            c = (r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2; w, h = r.width / 2 * (.98 if full else .7), r.height / 2 * .7
            pg.add_redact_annot(pymupdf.Rect(c[0] - w, c[1] - h, c[0] + w, c[1] + h))
        if todo: pg.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE, graphics=pymupdf.PDF_REDACT_LINE_ART_NONE)
        for bb, new, rot in (patches or {}).get(i, []):
            r0 = pymupdf.Rect(*bb); pg.draw_rect(r0 + (-.5, -.5, .5, .5), color=None, fill=(1, 1, 1), overlay=True)
            fs = (r0.width if rot else r0.height) / .72                 # высота прописной буквы ≈ 0,72 кегля
            if rot: pg.insert_text((r0.x1, r0.y1), new, fontsize=fs, fontname='dj', fontfile=font, color=(.14, .12, .13), rotate=90)
            else: pg.insert_text((r0.x0, r0.y1), new, fontsize=fs, fontname='dj', fontfile=font, color=(.14, .12, .13))
            todo.append(None)
        todo = [t for t in todo if t and t[2]]
        for sp, d, new, r, _ in todo:
            col = sp['color']; col = ((col >> 16 & 255) / 255, (col >> 8 & 255) / 255, (col & 255) / 255)
            rot = 0 if d[0] > .5 else 90 if d[1] < -.5 else 270 if d[1] > .5 else 180
            pg.insert_text(sp['origin'], new, fontsize=sp['size'], fontname='dj', fontfile=font, color=col, rotate=rot)
        print('лист', i, '— обозначений размеров:', len(todo))
    doc.save(path + '.tmp', garbage=3, deflate=True); doc.close(); os.replace(path + '.tmp', path)


def render(page, box, dst, dpi, src=None):
    k = dpi / 72
    x0, y0, x1, y1 = box
    with tempfile.TemporaryDirectory() as t:
        subprocess.run(['pdftoppm', '-q', '-r', str(dpi), '-f', str(page), '-l', str(page), '-x', str(int(x0 * k)), '-y', str(int(y0 * k)),
                        '-W', str(int((x1 - x0) * k)), '-H', str(int((y1 - y0) * k)), '-png', src or SRC, t + '/r'], check=True)
        im = Image.open(glob.glob(t + '/r*.png')[0]).convert('RGB')
        im.save(dst, 'WEBP', quality=88, method=6)


def main():
    for d in ('fig', 'sch', 'photo'):
        os.makedirs(os.path.join(OUT, d), exist_ok=True)
    r = PdfReader(SRC); w = PdfWriter()
    for p in PAGES: w.add_page(r.pages[p - 1])
    w.compress_identical_objects(remove_duplicates=True, remove_unreferenced=True)
    with open(os.path.join(OUT, 'cat.pdf'), 'wb') as f: w.write(f)
    cat = os.path.join(OUT, 'cat.pdf')
    strip_panels(cat, sorted({PAGES.index(p) for p, _ in FIG.values()}))
    relabel(cat, [(PAGES.index(p), b) for p, b in FIG.values()], os.path.join(OUT, '..', 'fonts', 'LiberationSans-Regular.ttf'),
            {PAGES.index(p) for k, (p, b) in FIG.items() if k.startswith('f190s')})
    # габаритные рисунки для сайта — из cat.pdf, уже без серых подложек
    for k, (p, b) in FIG.items(): render(PAGES.index(p) + 1, b, os.path.join(OUT, 'fig', k + '.webp'), 160, cat)
    for k, (p, b) in SCH.items(): render(p, b, os.path.join(OUT, 'sch', k + '.webp'), 170)
    with tempfile.TemporaryDirectory() as t:
        for k, (p, a, m) in PHOTO.items():
            subprocess.run(['pdfimages', '-q', '-png', '-f', str(p), '-l', str(p), SRC, t + '/p%d' % p], check=True)
            im = Image.open(t + '/p%d-%03d.png' % (p, a)).convert('RGB'); im.putalpha(Image.open(t + '/p%d-%03d.png' % (p, m)).convert('L'))
            bb = im.getbbox(); im = im.crop(bb)
            im = im.resize((im.width * 2, im.height * 2), Image.LANCZOS)
            im.save(os.path.join(OUT, 'photo', k + '.png'), optimize=True)
            im.save(os.path.join(OUT, 'photo', k + '.webp'), 'WEBP', quality=90, method=6)
    # габаритные рисунки из руководств по эксплуатации
    import pymupdf
    docs = os.path.join(OUT, '..', 'docs_nv'); dim = os.path.join(OUT, 'dim.pdf'); d = pymupdf.open()
    for f, p in DIM_PAGES:
        src = pymupdf.open(os.path.join(docs, f + '.pdf')); d.insert_pdf(src, from_page=p - 1, to_page=p - 1)
    d.save(dim, garbage=3, deflate=True); d.close()
    relabel(dim, list(DIM.values()), os.path.join(OUT, '..', 'fonts', 'LiberationSans-Regular.ttf'), {0, 1}, DIM_PATCH)
    # растровые картинки листов: вне рисунков — удалить, в рисунках — пережать в JPEG (~200 dpi)
    import io
    d = pymupdf.open(dim)
    for i, pg in enumerate(d):
        boxes = [pymupdf.Rect(*b) for p, b in DIM.values() if p == i]
        for info in pg.get_image_info(xrefs=True):
            x, bb = info['xref'], pymupdf.Rect(info['bbox'])
            if not x: continue
            if not any(bb.intersects(r) for r in boxes): pg.delete_image(x); continue
            pix = pg.get_pixmap(dpi=200, clip=bb)            # как картинка выглядит на листе (маски, Decode и т. п. учтены)
            im = Image.frombytes('RGB', (pix.width, pix.height), pix.samples)
            buf = io.BytesIO(); im.save(buf, 'JPEG', quality=82); pg.replace_image(x, stream=buf.getvalue())
    d.save(dim + '.tmp', garbage=4, deflate=True); d.close(); os.replace(dim + '.tmp', dim)
    os.makedirs(os.path.join(OUT, 'dim'), exist_ok=True)
    for k, (p, b) in DIM.items(): render(p + 1, b, os.path.join(OUT, 'dim', k + '.webp'), 170, dim)
    if len(sys.argv) > 2:                                   # схемы силовой части ESQ-770 — из руководства по эксплуатации
        r2 = PdfReader(sys.argv[2]); w2 = PdfWriter()
        for p in (13, 14): w2.add_page(r2.pages[p - 1])
        w2.compress_identical_objects(remove_duplicates=True, remove_unreferenced=True)
        with open(os.path.join(OUT, 'pwr.pdf'), 'wb') as f: w2.write(f)
    print('pages in cat.pdf:', {p: i for i, p in enumerate(PAGES)})


if __name__ == '__main__':
    main()
