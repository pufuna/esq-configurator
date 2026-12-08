"""Фото изделий для конфигураторов НВ (assets/nv/photo/<id>.png и .webp, высота 640 px — чётко на экранах высокой плотности).
   Источник — фото 1600–2000 px на сайте ООО «Элком» (elcomspb.ru, карточки товаров) и облаке ESQ (F 790); белый фон убирается
   нейросетью rembg (модель isnet-general-use).  pip install rembg onnxruntime;  python3 tools/nv/build_photos.py
   Старый логотип ESQ на фото заменяется новым (LOGO).  Только логотип на готовых фото: python3 tools/nv/build_photos.py --logo <папка с исходными png>
   (раньше фото брались из каталога — там они 120–340 px и на сайте выглядели размытыми). """
import os, io, sys, urllib.parse, urllib.request
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'assets', 'nv', 'photo')
E = 'https://www.elcomspb.ru/upload/dev2fun.imagecompress/webp/iblock/'
CLOUD = 'https://cloud.elcomspb.ru/public.php/dav/files/QLrkngemd48ToXR/ESQ/'
SRC = {   # id: (адрес, обрезка сверху — доля высоты, без надписи на картинке)
    '230': (E + '%s', 0.2), '770': (E + '%s', 0), '770s': (E + '%s', 0), 'f190s': ('file:tools/nv/photo_src/f190s.jpg', 0), 'f770': (E + '%s', 0),
    'gs7': (E + '%s', 0), 'gs9': (E + '%s', 0), 'gs9mini': (E + '%s', 0),
    '790': (CLOUD + 'Преобразователь%20частоты%20F%20790/Фотографии/15кВт/08.04.305086_01%20(1).jpg', 0),
}
FILES = {'230': '440/3rxjddwduv192yjshyaaz6jibx3raao7.webp', '770': '91d/5c2b8px9e03g72y1j0g25f4al8f3bit2.webp',
         '770s': '994/w5cepzrtgnns1f3d0aiyraa61ii629zn.webp',
         'f770': 'e14/x45g6qb25i6ou3y5raxuebj10ysjn3j9.webp', 'gs7': '1d2/ie035f1in02lwsni5ad4mzo2dvkg9f1o.webp',
         'gs9': '1fe/fizyhfg8gnpeyp3mdrrficypvj9fwtcv.webp', 'gs9mini': '6b7/m11ye8ltw0y07ivam531fg6t0dq34giq.webp'}
H = 640
# старый логотип ESQ на фото → новый (tools/nv/esq_logo.svg). area — область старого (x0, y0, x1, y1 в px при высоте 640): закрашивается
# по окружению (cv2.inpaint) или, для плашек (fill 'dark' | 'light'), её же цветом; light — светлые буквы на тёмном фоне.
# warp — корпус снят под углом: перспектива берётся из самого старого логотипа (он напечатан на корпусе) — его маска совмещается
# (cv2.findTransformECC, гомография) с фронтальным старым логотипом tools/nv/esq_logo_old_ref.png (с фото ESQ-770), и новый логотип
# искажается тем же преобразованием. Буквы перенимают светотень корпуса и мягкость фото — логотип выглядит напечатанным, а не наклеенным.
LOGO = {'230': dict(area=(390, 370, 467, 442), warp=True), '770': dict(area=(45, 77, 131, 140), warp=True),
        '770s': dict(area=(133, 445, 197, 488), warp=True), '790': dict(area=(143, 168, 178, 185), light=True, fill='dark', sc=0.85),
        'f770': dict(area=(142, 81, 219, 141), warp=True),
        'gs7': dict(area=(76, 153, 114, 179)), 'gs9': dict(area=(311, 137, 371, 174), warp=True),
        'gs9mini': dict(area=(90, 157, 143, 194), light=True, fill='dark')}
REF_AREA, REF_PAD = (45, 77, 131, 140), 12        # где старый логотип на esq_logo_old_ref.png (он вырезан с отступом REF_PAD)

# ESQ F190s — фото производителя (tools/nv/photo_src/f190s.jpg, 1280×1280, анфас): английские надписи пульта → русские, как в руководстве
# (рис. 4-1: ПРОГ, ПК, ПУСК, СТОП/СБРОС; индикаторы ПУСК, НЗД, ВНЕШ, АВАРИЯ), новый логотип ESQ — на белой наклейке под пультом.
# (x0, y0, x1, y1) — область старой надписи (закрашивается построчно по краям — сохраняется градиент кнопки), текст, высота букв, цвет
F190S_TXT = [((424, 519, 520, 553), ['ПРОГ'], 27, (226, 233, 240)), ((592, 519, 684, 550), ['ПК'], 27, (226, 233, 240)),
             ((420, 649, 518, 684), ['ПУСК'], 27, (246, 250, 248)), ((752, 652, 861, 690), ['СТОП', 'СБРОС'], 15, (248, 244, 246)),
             ((746, 331, 788, 349), ['ПУСК'], 12, (90, 99, 118)), ((806, 331, 894, 349), ['НЗД'], 12, (90, 99, 118)),
             ((741, 395, 792, 413), ['ВНЕШ'], 12, (90, 99, 118)), ((806, 395, 890, 413), ['АВАРИЯ'], 12, (90, 99, 118))]
F190S_STICKER = (374, 790, 571, 868)

def f190s_ru(im):
    import numpy as np
    from PIL import ImageDraw, ImageFont, ImageFilter
    a = np.array(im.convert('RGB')).astype(np.float32)
    for (x0, y0, x1, y1), _, _, _ in F190S_TXT:                 # закраска: по строке — от левого края к правому
        L, R = a[y0:y1, x0 - 3:x0].mean(1), a[y0:y1, x1:x1 + 3].mean(1); t = np.linspace(0, 1, x1 - x0)[None, :, None]
        a[y0:y1, x0:x1] = L[:, None] * (1 - t) + R[:, None] * t
    im = Image.fromarray(a.clip(0, 255).astype(np.uint8)); K = 4
    font = os.path.join('/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf')
    for (x0, y0, x1, y1), lines, cap, col in F190S_TXT:
        f = ImageFont.truetype(font, round(cap * K / 0.72))             # 0,72 — высота прописных к кеглю
        w = max(f.getbbox(l)[2] - f.getbbox(l)[0] for l in lines) / K
        if w > (x1 - x0) * 1.05: f = ImageFont.truetype(font, round(cap * K / 0.72 * (x1 - x0) * 1.05 / w))
        lay = Image.new('L', (im.width * K, im.height * K)); d = ImageDraw.Draw(lay)
        cx, cy = (x0 + x1) / 2 * K, (y0 + y1) / 2 * K; gap = 1.25 * (f.getbbox('Н')[3] - f.getbbox('Н')[1])
        for i, l in enumerate(lines):
            d.text((cx, cy + (i - (len(lines) - 1) / 2) * gap), l, font=f, fill=255, anchor='mm')
        m = lay.resize(im.size, Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.35))
        im.paste(Image.new('RGB', im.size, col), (0, 0), m)
    x0, y0, x1, y1 = F190S_STICKER; h = (y1 - y0) * 0.66; w = h * 1211 / 557
    lg = logo_png(w, False, 2); lg = lg.resize((round(w), round(h)), Image.LANCZOS)
    im.paste(lg, (round((x0 + x1 - w) / 2), round((y0 + y1 - h) / 2)), lg)
    return im

def logo_png(w, light, k=1):
    """Новый логотип шириной w px (PNG с прозрачностью; k — во сколько раз крупнее) — рендер SVG в Chromium (Playwright)."""
    from playwright.sync_api import sync_playwright
    svg = open(os.path.join(ROOT, 'tools', 'nv', 'esq_logo.svg'), encoding='utf-8').read()
    if light: svg = svg.replace('fill="#125F72"', 'fill="#E8EEF0"')
    vw, vh = 1211, 557; h = w * vh / vw
    with sync_playwright() as p:
        b = p.chromium.launch(**({'executable_path': os.environ['CHROME_PATH']} if os.environ.get('CHROME_PATH') else {}), args=['--no-sandbox'])
        pg = b.new_page(viewport={'width': round(w * k), 'height': round(h * k)})
        pg.set_content('<html><body style="margin:0;background:transparent">' + svg.replace('<svg ', '<svg style="width:%dpx;height:%dpx;display:block" ' % (round(w * k), round(h * k)), 1) + '</body></html>')
        png = pg.screenshot(omit_background=True); b.close()
    return Image.open(io.BytesIO(png)).convert('RGBA')

def _teal(rgb):
    import numpy as np, cv2
    t = (rgb[:, :, 1].astype(np.float32) + rgb[:, :, 2]) / 2 - rgb[:, :, 0]
    t = np.clip((t - np.percentile(t, 50)) / (np.percentile(t, 99) - np.percentile(t, 50) + 1e-6), 0, 1)
    return cv2.GaussianBlur(t, (0, 0), 1.2)

def _warp(rgb, area):
    """Гомография: координаты esq_logo_old_ref.png → координаты фото (по маске бирюзового старого логотипа)."""
    import numpy as np, cv2
    ref = _teal(np.array(Image.open(os.path.join(ROOT, 'tools', 'nv', 'esq_logo_old_ref.png')).convert('RGB')))
    x0, y0, x1, y1 = area; p = REF_PAD; m = _teal(rgb[y0 - p:y1 + p, x0 - p:x1 + p])
    bb = lambda q: (lambda ys, xs: (xs.min(), ys.min(), xs.max(), ys.max()))(*np.where(q > 0.5))
    a, b = bb(ref), bb(m); sx, sy = (b[2] - b[0]) / (a[2] - a[0]), (b[3] - b[1]) / (a[3] - a[1])
    W = np.array([[sx, 0, b[0] - a[0] * sx], [0, sy, b[1] - a[1] * sy], [0, 0, 1]], np.float32)
    big = np.zeros((max(m.shape[0], 2 * ref.shape[0]), max(m.shape[1], 2 * ref.shape[1])), np.float32); big[:m.shape[0], :m.shape[1]] = m
    cc, W = cv2.findTransformECC(ref, big, W, cv2.MOTION_HOMOGRAPHY, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 300, 1e-6), None, 5)
    if cc < 0.9: raise SystemExit('логотип: совмещение не удалось (%.2f) — проверьте область' % cc)
    return np.array([[1, 0, x0 - p], [0, 1, y0 - p], [0, 0, 1]]) @ W

def new_logo(k, im):
    import numpy as np, cv2
    c = LOGO[k]; x0, y0, x1, y1 = c['area']; fill = c.get('fill')
    a = np.array(im); rgb = np.ascontiguousarray(a[:, :, :3])
    M = _warp(rgb, c['area']) if c.get('warp') else None
    if fill:   # плашка: её цвет — медиана тёмной (светлой) половины пикселей области
        px = rgb[y0:y1, x0:x1].reshape(-1, 3); l = px.sum(1); px = px[l <= np.median(l)] if fill == 'dark' else px[l >= np.median(l)]
        a[y0:y1, x0:x1, :3] = np.median(px, 0).astype(np.uint8)
    else:
        m = np.zeros(rgb.shape[:2], np.uint8); m[y0:y1, x0:x1] = 255; a[:, :, :3] = cv2.inpaint(rgb, m, 6, cv2.INPAINT_TELEA)
    K = 4; Hh, Ww = a.shape[:2]
    if M is not None:   # логотип в координатах эталона — как на фронтальном ESQ-770 — и в фото через гомографию
        r0, r1, r2, r3 = REF_AREA; w = min(r2 - r0, (r3 - r1) * 1211 / 557) * 0.96 * c.get('sc', 1)
        lg = np.array(logo_png(w, c.get('light'), K)).astype(np.float32); h = w * 557 / 1211
        cx, cy = (r0 + r2) / 2 - r0 + REF_PAD, (r1 + r3) / 2 - r1 + REF_PAD
        T = np.array([[1 / K, 0, cx - w / 2], [0, 1 / K, cy - h / 2], [0, 0, 1]])
    else:
        w = min(x1 - x0, (y1 - y0) * 1211 / 557) * 0.96 * c.get('sc', 1); h = w * 557 / 1211
        lg = np.array(logo_png(w, c.get('light'), K)).astype(np.float32)
        M = np.eye(3); T = np.array([[1 / K, 0, (x0 + x1 - w) / 2], [0, 1 / K, (y0 + y1 - h) / 2], [0, 0, 1]])
    S = np.diag([K, K, 1.0]); lg[:, :, :3] *= lg[:, :, 3:] / 255     # премультипликация — без тёмной каймы при интерполяции
    lay = cv2.warpPerspective(lg, S @ M @ T, (Ww * K, Hh * K), flags=cv2.INTER_LINEAR, borderValue=(0, 0, 0, 0))
    lay = cv2.resize(lay, (Ww, Hh), interpolation=cv2.INTER_AREA)
    lay = cv2.GaussianBlur(lay, (0, 0), 0.45)                          # мягкость, как у самого фото
    bg = a[:, :, :3].astype(np.float32); lum = cv2.GaussianBlur(bg.mean(2), (0, 0), 2.5)
    al = lay[:, :, 3:] / 255; ref_l = np.median(lum[al[:, :, 0] > 0.3]) if (al > 0.3).any() else 1
    shade = np.clip(lum / max(ref_l, 1), 0.75, 1.25)[:, :, None]       # светотень корпуса — на буквы
    col = np.clip(lay[:, :, :3] / np.maximum(al, 1e-6) * shade, 0, 255)
    al = al * 0.96
    a[:, :, :3] = np.clip(bg * (1 - al) + col * al, 0, 255).astype(np.uint8)
    return Image.fromarray(a)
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
        im = (Image.open(os.path.join(ROOT, u[5:])) if u.startswith('file:') else
              Image.open(io.BytesIO(urllib.request.urlopen(urllib.request.Request(urllib.parse.quote(u, safe=':/%'), headers={'User-Agent': 'Mozilla/5.0'})).read()))).convert('RGB')
        if k == 'f190s': im = f190s_ru(im)
        if top: im = im.crop((0, int(im.height * top), im.width, im.height))
        r = remove(im, session=s); r = r.crop(r.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox())
        r = r.resize((round(r.width * H / r.height), H), Image.LANCZOS)
        if k in LOGO: r = new_logo(k, r)
        r.save(os.path.join(OUT, k + '.png'), optimize=True); r.save(os.path.join(OUT, k + '.webp'), 'WEBP', quality=90, method=6)
        print(k, r.size)
