"""Замена китайских подписей на рисунках из исходных инструкций русскими.
   relabel(src, dst, [(x0, y0, x1, y1, 'текст', 'l'|'r'), ...]): прямоугольник заливается белым, текст пишется
   от x0 ('l') или до x1 ('r'); кегль — по высоте прямоугольника, '\n' — перенос строки.
   Шрифт — LiberationSans (assets/fonts), как Arial на исходных чертежах."""
import os
from PIL import Image, ImageDraw, ImageFont
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
FONT = os.path.join(ROOT, 'assets', 'fonts', 'LiberationSans-Regular.ttf')

def relabel(src, dst, items, k=.74):
    im = Image.open(src).convert('RGB'); d = ImageDraw.Draw(im); W = im.width
    for x0, y0, x1, y1, txt, al in items:
        d.rectangle((x0, y0, x1, y1), fill=(255, 255, 255))
        lines = txt.split('\n'); h = (y1 - y0) / len(lines); sz = max(8, int(h * k))
        for i, ln in enumerate(lines):
            f = ImageFont.truetype(FONT, sz)
            while sz > 8 and ((al == 'r' and d.textlength(ln, font=f) > x1) or (al == 'l' and x0 + d.textlength(ln, font=f) > W - 2)):
                sz -= 1; f = ImageFont.truetype(FONT, sz)
            w = d.textlength(ln, font=f); x = x1 - w if al == 'r' else x0
            d.text((x, y0 + i * h + (h - sz) / 2 - sz * .08), ln, fill=(0, 0, 0), font=f)
    im.save(dst, optimize=True)
