"""Фото изделий для конфигураторов НВ (assets/nv/photo/<id>.png и .webp, высота 640 px — чётко на экранах высокой плотности).
   Источник — фото 1600–2000 px на сайте ООО «Элком» (elcomspb.ru, карточки товаров) и облаке ESQ (F 790); белый фон убирается
   нейросетью rembg (модель isnet-general-use).  pip install rembg onnxruntime;  python3 tools/nv/build_photos.py
   Старый логотип ESQ на фото заменяется новым (LOGO).  Только логотип на готовых фото: python3 tools/nv/build_photos.py --logo <папка с исходными png>
   (раньше фото брались из каталога — там они 120–340 px и на сайте выглядели размытыми). """
import os, io, sys, urllib.request
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'assets', 'nv', 'photo')
E = 'https://www.elcomspb.ru/upload/dev2fun.imagecompress/webp/iblock/'
CLOUD = 'https://cloud.elcomspb.ru/public.php/dav/files/QLrkngemd48ToXR/ESQ/'
SRC = {   # id: (адрес, обрезка сверху — доля высоты, без надписи на картинке)
    '230': (E + '%s', 0.2), '770': (E + '%s', 0), '770s': (E + '%s', 0), 'f190s': (E + '%s', 0), 'f770': (E + '%s', 0),
    'gs7': (E + '%s', 0), 'gs9': (E + '%s', 0), 'gs9mini': (E + '%s', 0),
    '790': (CLOUD + 'Преобразователь%20частоты%20F%20790/Фотографии/15кВт/08.04.305086_01%20(1).jpg', 0),
}
FILES = {'230': '440/3rxjddwduv192yjshyaaz6jibx3raao7.webp', '770': '91d/5c2b8px9e03g72y1j0g25f4al8f3bit2.webp',
         '770s': '994/w5cepzrtgnns1f3d0aiyraa61ii629zn.webp', 'f190s': 'b6c/av2hn2kz7qitjwq55fb9xi20yrqeuyng.webp',
         'f770': 'e14/x45g6qb25i6ou3y5raxuebj10ysjn3j9.webp', 'gs7': '1d2/ie035f1in02lwsni5ad4mzo2dvkg9f1o.webp',
         'gs9': '1fe/fizyhfg8gnpeyp3mdrrficypvj9fwtcv.webp', 'gs9mini': '6b7/m11ye8ltw0y07ivam531fg6t0dq34giq.webp'}
H = 640
# старый логотип ESQ на фото → новый (tools/nv/esq_logo.svg): область старого (x0, y0, x1, y1 в px при высоте 640) закрашивается
# по окружению (cv2.inpaint), сверху — новый логотип; light — светлые буквы на тёмном фоне (F 790 — на овальной плашке, GS9mini)
LOGO = {'230': ((390, 370, 467, 442), False), '770': ((45, 77, 131, 140), False), '770s': ((133, 445, 197, 488), False),
        '790': ((143, 168, 178, 185), True, 'dark', 0.85), 'f190s': ((70, 421, 165, 455), False, 'light', 0.9),
        'f770': ((142, 81, 219, 141), False), 'gs7': ((76, 153, 114, 179), False), 'gs9': ((311, 137, 371, 174), False),
        'gs9mini': ((90, 157, 143, 194), True, 'dark')}   # (область, light[, заливка плашки: 'dark' | 'light' — её же цветом, без размытия краёв][, масштаб])

def logo_png(w, light):
    """Новый логотип шириной w px (PNG с прозрачностью) — рендер SVG в Chromium (Playwright)."""
    from playwright.sync_api import sync_playwright
    svg = open(os.path.join(ROOT, 'tools', 'nv', 'esq_logo.svg'), encoding='utf-8').read()
    if light: svg = svg.replace('fill="#125F72"', 'fill="#E8EEF0"')
    vw, vh = 1211, 557; h = round(w * vh / vw)
    with sync_playwright() as p:
        b = p.chromium.launch(**({'executable_path': os.environ['CHROME_PATH']} if os.environ.get('CHROME_PATH') else {}), args=['--no-sandbox'])
        pg = b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=4)
        pg.set_content('<html><body style="margin:0;background:transparent">' + svg.replace('<svg ', '<svg style="width:%dpx;height:%dpx;display:block" ' % (w, h), 1) + '</body></html>')
        png = pg.screenshot(omit_background=True); b.close()
    return Image.open(io.BytesIO(png)).convert('RGBA').resize((w, h), Image.LANCZOS)

def new_logo(k, im):
    import numpy as np, cv2
    (x0, y0, x1, y1), light, fill, sc = LOGO[k] + (None, 1)[len(LOGO[k]) - 2:]
    a = np.array(im); rgb = np.ascontiguousarray(a[:, :, :3])
    if fill:   # плашка: её цвет — медиана тёмной (светлой) половины пикселей области
        px = rgb[y0:y1, x0:x1].reshape(-1, 3); l = px.sum(1); px = px[l <= np.median(l)] if fill == 'dark' else px[l >= np.median(l)]
        a[y0:y1, x0:x1, :3] = np.median(px, 0).astype(np.uint8)
    else:
        m = np.zeros(rgb.shape[:2], np.uint8); m[y0:y1, x0:x1] = 255; a[:, :, :3] = cv2.inpaint(rgb, m, 6, cv2.INPAINT_TELEA)
    im = Image.fromarray(a)
    lg = logo_png(round(min(x1 - x0, (y1 - y0) * 1211 / 557) * 0.96 * sc), light)
    im.alpha_composite(lg, (round((x0 + x1 - lg.width) / 2), round((y0 + y1 - lg.height) / 2)))
    return im
if __name__ == '__main__' and sys.argv[1:2] == ['--logo']:
    for k in LOGO:
        r = new_logo(k, Image.open(os.path.join(sys.argv[2], k + '.png')).convert('RGBA'))
        r.save(os.path.join(OUT, k + '.png'), optimize=True); r.save(os.path.join(OUT, k + '.webp'), 'WEBP', quality=90, method=6); print(k)
elif __name__ == '__main__':
    from rembg import remove, new_session
    s = new_session('isnet-general-use')
    for k, (url, top) in SRC.items():
        if k not in sys.argv[1:] and len(sys.argv) > 1: continue
        u = url % FILES[k] if '%s' in url else url
        im = Image.open(io.BytesIO(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'})).read())).convert('RGB')
        if top: im = im.crop((0, int(im.height * top), im.width, im.height))
        r = remove(im, session=s); r = r.crop(r.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox())
        r = r.resize((round(r.width * H / r.height), H), Image.LANCZOS)
        if k in LOGO: r = new_logo(k, r)
        r.save(os.path.join(OUT, k + '.png'), optimize=True); r.save(os.path.join(OUT, k + '.webp'), 'WEBP', quality=90, method=6)
        print(k, r.size)
