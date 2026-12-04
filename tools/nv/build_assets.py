"""Картинки и вырезки для конфигураторов НВ ПЧ и НВ УПП — из «Каталога ПЧ и УПП ESQ (2026)» (облако ESQ).

    python3 tools/nv/build_assets.py "Каталог ПЧ и УПП ESQ (2026)_v1.01.pdf" [assets/docs_nv/RE_ESQ-770.pdf]

Создаёт:
  assets/nv/cat.pdf          — нужные листы каталога (схемы подключения и габаритные рисунки) — для ТКП (вектором);
  assets/nv/fig/<id>.webp    — габаритные рисунки для сайта;
  assets/nv/sch/<id>.webp    — схемы подключения для сайта;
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


def relabel(path, figs, font, ab_pages=()):
    """Буквенные обозначения размеров на габаритных рисунках — по-русски: W → Ш, H → В, D → Г (W1 → Ш1 …).
    На рисунках ESQ F 190s (ab_pages) монтажные размеры A, B → Ш1, В1 (латинская B неотличима от «В»).
    Клеммы силового блока (U, V, W и т. п. на рисунках ESQ-230) не трогаем: «W» на одной строке с «U» — клемма."""
    import re, pymupdf
    MAP = {'W': 'Ш', 'H': 'В', 'D': 'Г'}
    doc = pymupdf.open(path)
    by_page = {}
    for p, box in figs: by_page.setdefault(p, []).append(pymupdf.Rect(*box))
    for i, boxes in by_page.items():
        pg = doc[i]; spans = []
        for b in pg.get_text('dict')['blocks']:
            for l in b.get('lines', []):
                for sp in l['spans']: spans.append((sp, l['dir']))
        us = [sp['bbox'] for sp, _ in spans if sp['text'].strip() == 'U']
        todo = []
        for sp, d in spans:
            t = sp['text'].strip(); m = re.fullmatch(r'([WHDAB])(\d?)' if i in ab_pages else r'([WHD])(\d?)', t); r = pymupdf.Rect(sp['bbox'])
            if not m or not any(bx.contains(r.tl) for bx in boxes): continue
            if t == 'W' and any(abs(u[1] - r.y0) < 3 and abs(u[0] - r.x0) < 80 for u in us): continue
            todo.append((sp, d, {'A': 'Ш1', 'B': 'В1'}.get(m.group(1)) or MAP[m.group(1)] + m.group(2), r))
        for sp, d, new, r in todo:
            c = (r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2; w, h = r.width / 2 * .7, r.height / 2 * .7
            pg.add_redact_annot(pymupdf.Rect(c[0] - w, c[1] - h, c[0] + w, c[1] + h))
        pg.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE, graphics=pymupdf.PDF_REDACT_LINE_ART_NONE)
        for sp, d, new, r in todo:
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
    if len(sys.argv) > 2:                                   # схемы силовой части ESQ-770 — из руководства по эксплуатации
        r2 = PdfReader(sys.argv[2]); w2 = PdfWriter()
        for p in (13, 14): w2.add_page(r2.pages[p - 1])
        w2.compress_identical_objects(remove_duplicates=True, remove_unreferenced=True)
        with open(os.path.join(OUT, 'pwr.pdf'), 'wb') as f: w2.write(f)
    print('pages in cat.pdf:', {p: i for i, p in enumerate(PAGES)})


if __name__ == '__main__':
    main()
