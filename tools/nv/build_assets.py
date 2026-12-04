"""Картинки и вырезки для конфигураторов НВ ПЧ и НВ УПП — из «Каталога ПЧ и УПП ESQ (2026)» (облако ESQ).

    python3 tools/nv/build_assets.py "Каталог ПЧ и УПП ESQ (2026)_v1.01.pdf"

Создаёт:
  assets/nv/cat.pdf          — нужные листы каталога (схемы подключения и габаритные рисунки) — для ТКП (вектором);
  assets/nv/fig/<id>.webp    — габаритные рисунки для сайта;
  assets/nv/sch/<id>.webp    — схемы подключения для сайта;
  assets/nv/photo/<id>.png|webp — фото изделий (вырезаны из листов «Расшифровка обозначения», с прозрачностью).
Нужны poppler-utils (pdftoppm, pdfimages), pypdf, Pillow. Области (pt от левого верхнего угла листа A5 каталога)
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


def render(page, box, dst, dpi):
    k = dpi / 72
    x0, y0, x1, y1 = box
    with tempfile.TemporaryDirectory() as t:
        subprocess.run(['pdftoppm', '-q', '-r', str(dpi), '-f', str(page), '-l', str(page), '-x', str(int(x0 * k)), '-y', str(int(y0 * k)),
                        '-W', str(int((x1 - x0) * k)), '-H', str(int((y1 - y0) * k)), '-png', SRC, t + '/r'], check=True)
        im = Image.open(glob.glob(t + '/r*.png')[0]).convert('RGB')
        im.save(dst, 'WEBP', quality=88, method=6)


def main():
    for d in ('fig', 'sch', 'photo'):
        os.makedirs(os.path.join(OUT, d), exist_ok=True)
    r = PdfReader(SRC); w = PdfWriter()
    for p in PAGES: w.add_page(r.pages[p - 1])
    w.compress_identical_objects(remove_duplicates=True, remove_unreferenced=True)
    with open(os.path.join(OUT, 'cat.pdf'), 'wb') as f: w.write(f)
    for k, (p, b) in FIG.items(): render(p, b, os.path.join(OUT, 'fig', k + '.webp'), 160)
    for k, (p, b) in SCH.items(): render(p, b, os.path.join(OUT, 'sch', k + '.webp'), 170)
    with tempfile.TemporaryDirectory() as t:
        for k, (p, a, m) in PHOTO.items():
            subprocess.run(['pdfimages', '-q', '-png', '-f', str(p), '-l', str(p), SRC, t + '/p%d' % p], check=True)
            im = Image.open(t + '/p%d-%03d.png' % (p, a)).convert('RGB'); im.putalpha(Image.open(t + '/p%d-%03d.png' % (p, m)).convert('L'))
            bb = im.getbbox(); im = im.crop(bb)
            im = im.resize((im.width * 2, im.height * 2), Image.LANCZOS)
            im.save(os.path.join(OUT, 'photo', k + '.png'), optimize=True)
            im.save(os.path.join(OUT, 'photo', k + '.webp'), 'WEBP', quality=90, method=6)
    print('pages in cat.pdf:', {p: i for i, p in enumerate(PAGES)})


if __name__ == '__main__':
    main()
