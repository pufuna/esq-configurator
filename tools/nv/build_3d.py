"""3D-модели корпусов НВ ПЧ/УПП, которые на облаке ESQ лежат только архивом на всю серию, — по одной модели в ZIP (assets/nv/3d/).
   python3 tools/nv/build_3d.py [папка_с_архивами]   (нужен 7z; без папки архивы скачиваются с облака)
   Имя файла — по серии и мощностям, к которым относится корпус (как в NV.model3d, nv_data.js).
   ESQ-770 (IP20) и ESQ F 790: на облаке отдельный STEP на корпус без сжатия (до 74 МБ) — здесь каждый упаковывается в ZIP (в 4–5 раз меньше);
   одинаковые файлы облака (ESQ-770 2S и 4T в одном корпусе) — один ZIP.
   В ZIP на сайте — STEP без метаданных производителя (step_clean.py: имена деталей, авторы, коды изделий, китайский текст — ESQ);
   исходные ZIP с именами деталей (по ним build_3d_view.js красит модели) — в <временная папка>/step_cache/orig или в $STEP_ORIG. """
import os, sys, subprocess, zipfile, glob, tempfile, urllib.parse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from step_clean import clean
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'assets', 'nv', '3d')
CLOUD = 'https://cloud.elcomspb.ru/public.php/dav/files/QLrkngemd48ToXR/ESQ/'
ARCH = {   # архив на облаке: {файл в архиве: имя на сайте}
    'Преобразователь частоты F 190s/3D модели.zip': {
        'KD600MP-1R5.stp': 'ESQ_F190s_2S_0.4-0.75kW_4T_0.4-2.2kW', 'KD600MP-5R5A_3D.stp': 'ESQ_F190s_2S_1.5-4kW_4T_4-7.5kW',
        'KD600MP-11A-3D.stp': 'ESQ_F190s_2S_5.5-7.5kW_4T_11-15kW', 'KD600MP-18A_3D.stp': 'ESQ_F190s_4T_18.5-22kW'},
    'Преобразователь частоты 230/3D модели ESQ-230.rar': {
        'ESQ230-4t05p6b-s0000.stp': 'ESQ-230_2S_0.4-2.2kW_4T_0.75-4kW', 'ESQ230-4t0017b-s0000.stp': 'ESQ-230_2S_4kW_4T_5.5-7.5kW',
        'ESQ230-4t0032b-s0000.stp': 'ESQ-230_2S_5.5kW_4T_11-15kW'},
    'Преобразователь частоты 770/3D Модели/3D модели ESQ F 770.rar': {
        'sd600hp-4t0040-00000.stp': 'ESQ_F770_IP54_4T_0.75-5.5kW', 'sd600hp-4t0075-00000.stp': 'ESQ_F770_IP54_4T_7.5kW',
        'sd600hp-4t0220-00000.stp': 'ESQ_F770_IP54_4T_11-22kW', 'sd600hp-4t0370-00000.stp': 'ESQ_F770_IP54_4T_30-37kW',
        'sd600hp-4t0550-00000.stp': 'ESQ_F770_IP54_4T_45-55kW', 'sd600hp-4t1100-00000.stp': 'ESQ_F770_IP54_4T_75-110kW',
        'sd600hp-4t1850-00000.stp': 'ESQ_F770_IP54_4T_132-185kW', 'sd600hp-4t2500-00000.stp': 'ESQ_F770_IP54_4T_200-250kW',
        'sd600hp-4t4000-00000.stp': 'ESQ_F770_IP54_4T_280-400kW'},
    'Устройство плавного пуска GS9mini/3D модели ESQ-GS9mini.zip': {
        '360-15kW.stp': 'ESQ-GS9mini_2.2-15kW', '360-18-37kw.stp': 'ESQ-GS9mini_18.5-37kW', '360-45-75kw.stp': 'ESQ-GS9mini_45-75kW',
        '360-90-115kW.stp': 'ESQ-GS9mini_90-110kW'},
    'Устройство плавного пуска GS9/3d модели.rar': {
        'ESQ GS9 5.5-55.stp': 'ESQ-GS9_5.5-55kW', 'ESQ GS9 75.stp': 'ESQ-GS9_75kW', 'ESQ GS9 90-115.stp': 'ESQ-GS9_90-115kW',
        'ESQ GS9 132-185.stp': 'ESQ-GS9_132-185kW', 'ESQ GS9 200-400.stp': 'ESQ-GS9_200-400kW'},   # «450-630» (602×823×367) не совпадает с корпусами руководства — не берётся
    'Устройство плавного пуска GS7/3D модели.rar': {
        'ESQ-GS7 11-75кВт (встроенный байпас).stp': 'ESQ-GS7_5.5-75kW', 'ESQ-GS7 90-200кВт (встроенный байпас).stp': 'ESQ-GS7_90-200kW',
        'ESQ-GS7 250-320кВт (встроенный байпас).stp': 'ESQ-GS7_250-320kW', 'ESQ-GS7 400-450кВт (без встроенного байпаса).stp': 'ESQ-GS7_400-450kW',
        'ESQ-GS7 500-630кВт (без встроенного байпаса).stp': 'ESQ-GS7_500-630kW'},
}
D770, D790 = 'Преобразователь частоты 770/3D Модели/', 'Преобразователь частоты F 790/3D модели/'
SINGLE = {D770 + f: f[:-4] for f in ['ESQ-770-4t-0.7-4kw.stp', 'ESQ-770-4t-5_5kw.stp', 'ESQ-770-4t-7_5kw.stp', 'ESQ-770-4t-11kw.stp',
            'ESQ-770-4t-15-18_5kw.stp', 'ESQ-770-4t-22-30kw.stp', 'ESQ-770-4t-37kw.stp', 'ESQ-770-4t-45-55kw.stp', 'ESQ-770-4t-75kw.stp',
            'ESQ-770-4t-90-110kw.stp', 'ESQ-770-4t-132-185kw.stp', 'ESQ-770-4t-200-250kw.stp', 'ESQ-770-4t-280-350kw.stp',
            'ESQ-770-4T-400-500kW.stp', 'ESQ-770-4T-630-710kW.stp']}   # 2S 0,7–2,2 / 4 / 5,5 кВт = 4T 0,7–4 / 7,5 / 11 кВт (файлы совпадают побайтно)
for f in ['ESQ F790 (2S - 0,4 - 1,5 кВт) и (4T -  0,7 - 2,2 кВт).stp', 'ESQ F790 (2S - 2,2 кВт) и (4T - 3,7  кВт).stp', 'ESQ F790 4T 5,5 - 7,5 кВт.stp',
          'ESQ F790 4T 11 - 15 кВт.stp', 'ESQ F790 4T 18,5 - 22 кВт.stp', 'ESQ F790 4T 30 - 37 кВт.stp', 'ESQ F790 4T 45 - 55 кВт.stp', 'ESQ F790 4T 75 - 90 кВт.stp',
          'ESQ F790 4T 110 кВт.stp', 'ESQ F790 4T 132 кВт.stp', 'ESQ F790 4T 160 кВт.stp', 'ESQ F790 4T 200 - 220 кВт.stp', 'ESQ F790 4T 250 - 315 кВт.stp',
          'ESQ F790 4T 355 - 450 кВт.stp']:   # имя — как у файла предпросмотра (NV.view3d)
    import re
    SINGLE[D790 + f] = re.sub(r'^_+|_+$', '', re.sub(r'_-_', '-', re.sub(r'[^A-Za-z0-9.\-]+', '_', f[:-4].replace('кВт', 'kW'))))
src = sys.argv[1] if len(sys.argv) > 1 else None
os.makedirs(OUT, exist_ok=True)
ORIG = os.environ.get('STEP_ORIG') or os.path.join(tempfile.gettempdir(), 'step_cache', 'orig'); os.makedirs(ORIG, exist_ok=True)


def pack(f, out, arcname, model):
    with zipfile.ZipFile(os.path.join(ORIG, os.path.basename(out)), 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z: z.write(f, arcname)
    t = open(f, 'rb').read().decode('latin1')
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z: z.writestr(arcname, clean(t, model).encode('latin1'))
    os.chmod(out, 0o644); print(out, os.path.getsize(out) // 1024, 'КБ')


with tempfile.TemporaryDirectory() as tmp:
    for arch, files in ARCH.items():
        local = os.path.join(src, os.path.basename(arch)) if src else None
        if not local or not os.path.exists(local):
            local = os.path.join(tmp, 'a' + os.path.splitext(arch)[1])
            subprocess.run(['curl', '-sf', '--retry', '5', '-o', local, CLOUD + urllib.parse.quote(arch)], check=True)
        x = os.path.join(tmp, 'x'); subprocess.run(['7z', 'x', '-y', '-o' + x, local], check=True, stdout=subprocess.DEVNULL)
        for f in glob.glob(os.path.join(x, '**', '*.stp'), recursive=True):
            name = files.get(os.path.basename(f))
            if not name: print('лишний файл в архиве:', f); continue
            out = os.path.join(OUT, name + '.zip')
            pack(f, out, name + '.stp', name)
        subprocess.run(['rm', '-rf', x])
    for path_, name in SINGLE.items():
        local = os.path.join(src, os.path.basename(path_)) if src else None
        if not local or not os.path.exists(local):
            local = os.path.join(tmp, 's.stp'); subprocess.run(['curl', '-sf', '--retry', '5', '-o', local, CLOUD + urllib.parse.quote(path_)], check=True)
        out = os.path.join(OUT, name + '.zip')
        pack(local, out, os.path.basename(path_), name)
