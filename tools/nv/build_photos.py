"""Фото изделий для конфигураторов НВ (assets/nv/photo/<id>.png и .webp, высота 640 px — чётко на экранах высокой плотности).
   Источник — фото 1600–2000 px на сайте ООО «Элком» (elcomspb.ru, карточки товаров) и облаке ESQ (F 790); белый фон убирается
   нейросетью rembg (модель isnet-general-use).  pip install rembg onnxruntime;  python3 tools/nv/build_photos.py
   (раньше фото брались из каталога — там они 120–340 px и на сайте выглядели размытыми). """
import os, io, sys, urllib.request
from PIL import Image
from rembg import remove, new_session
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
if __name__ == '__main__':
    s = new_session('isnet-general-use')
    for k, (url, top) in SRC.items():
        if k not in sys.argv[1:] and len(sys.argv) > 1: continue
        u = url % FILES[k] if '%s' in url else url
        im = Image.open(io.BytesIO(urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'})).read())).convert('RGB')
        if top: im = im.crop((0, int(im.height * top), im.width, im.height))
        r = remove(im, session=s); r = r.crop(r.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox())
        r = r.resize((round(r.width * H / r.height), H), Image.LANCZOS)
        r.save(os.path.join(OUT, k + '.png'), optimize=True); r.save(os.path.join(OUT, k + '.webp'), 'WEBP', quality=90, method=6)
        print(k, r.size)
