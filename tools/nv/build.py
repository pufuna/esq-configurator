"""Сборка НВ-части одной командой (конфигураторы НВ ПЧ и НВ УПП). Запуск из любого места:

    python3 tools/nv/build.py                 — проверить, что установлено (ничего не собирает)
    python3 tools/nv/build.py all             — собрать всё: assets 3d view photos, затем test
    python3 tools/nv/build.py view photos     — только нужные шаги (по порядку, как перечислены ниже)
    python3 tools/nv/build.py view photos --only ESQ-GS9_5.5-55kW gs9   — только эти корпуса (view) и фото (photos)

Шаги:
    assets  картинки и вырезки из каталога и руководств: cat.pdf, fig/, sch/, dim.pdf, dim/, pwr.pdf  (build_assets.py,
            затем сжатие PDF tools/optimize_pdf.py)
            — каталог и руководство ESQ-770 берутся из assets/docs_nv; другой каталог: --catalog файл.pdf
    3d      STEP корпусов с облака ESQ → assets/nv/3d/*.zip                                       (build_3d.py)
    view    STEP → лёгкие GLB для окна 3D, assets/nv/3d/view/                                     (build_3d_view.js)
    photos  фото изделий 640 px с сайта Элком, фон убран, новый логотип → assets/nv/photo/        (build_photos.py)
    three   библиотека окна 3D assets/vendor/three3d.min.js (нужно только при смене версии three.js) (three3d_entry.js)
    test    автотесты НВ (tests/nv_tests.py)
    sync    перенос НВ-части в esq-config (sync_config.py; папка — --config, по умолчанию ../esq-config)

Пакеты Node ставятся сами в рабочую папку (--work, по умолчанию ~/.cache/esq-nv; там же кэш STEP), в репозиторий не попадают.
Пакеты Python и программы — см. проверку без аргументов: она показывает, чего не хватает и какой командой поставить.
После сборки: git status — посмотреть изменения, python3 tests/run_tests.py — полный прогон, коммит. """
import importlib.util, os, shutil, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
NV = os.path.join(ROOT, 'tools', 'nv')
ORDER = ['assets', '3d', 'view', 'photos', 'three', 'test', 'sync']
ALL = ['assets', '3d', 'view', 'photos', 'test']
PHOTOS = ['230', '770', '770s', '790', 'f190s', 'f770', 'gs7', 'gs9', 'gs9mini']   # как SRC в build_photos.py
NPM = {'occt-import-js': '0.0.23', 'gltfpack': '1.3.0', 'earcut': '3.2.4', 'opentype.js': '2.0.0'}   # проверенные версии
NPM_THREE = {'three': '0.187.0', 'esbuild': '0.28.2'}
THREE_LICENSE = ('/*! three.js r187 (MIT License, Copyright © 2010-2025 three.js authors, https://github.com/mrdoob/three.js) — сборка для окна '
                 '3D-просмотра (tools/nv/three3d_entry.js: esbuild из three, GLTFLoader, OrbitControls, MeshoptDecoder). window.ESQ3D */')
# шаг: (программы, модули Python, команда установки модулей)
NEEDS = {
    'assets': (['pdftoppm', 'pdfimages'], ['pypdf', 'pikepdf', 'pymupdf', 'PIL'], 'pip install pypdf pikepdf pymupdf pillow; apt install poppler-utils'),
    '3d': (['curl', '7z'], [], 'apt install curl p7zip-full'),
    'view': (['node', 'npm'], [], 'Node.js 18+ (пакеты npm ставятся сами)'),
    'photos': ([], ['PIL', 'numpy', 'cv2', 'rembg', 'onnxruntime', 'playwright'], 'pip install pillow numpy opencv-python-headless rembg onnxruntime playwright'),
    'three': (['node', 'npm'], [], 'Node.js 18+'),
    'test': ([], ['playwright', 'pdfplumber', 'docx', 'openpyxl', 'PIL'], 'pip install playwright pdfplumber python-docx openpyxl pillow'),
    'sync': (['git'], [], ''),
}


def missing(step):
    progs, mods, _ = NEEDS[step]
    return [p for p in progs if not shutil.which(p)] + [m for m in mods if importlib.util.find_spec(m) is None]


def report():
    print('Сборка НВ: что установлено (python3 tools/nv/build.py all — собрать всё)\n')
    for s in ORDER:
        miss = missing(s)
        print('  %-7s %s' % (s, 'готово' if not miss else 'нет: ' + ', '.join(miss) + '   →  ' + NEEDS[s][2]))
    print('\nШаг 3d/view/photos скачивает исходники с облака ESQ и сайта Элком — нужен доступ в интернет.')


def npm(work, pkgs):
    mods = os.path.join(work, 'node_modules')
    if all(os.path.exists(os.path.join(mods, p, 'package.json')) for p in pkgs): return mods
    print('npm: ставлю', ', '.join(pkgs), 'в', work)
    subprocess.run(['npm', 'i', '--no-audit', '--no-fund', '--prefix', work] + ['%s@%s' % kv for kv in pkgs.items()], check=True)
    return mods


def run(cmd, env=None):
    print('\n$ ' + ' '.join(cmd), flush=True)
    subprocess.run(cmd, cwd=ROOT, check=True, env=dict(os.environ, **(env or {})))


def main(argv):
    opt = {}; steps = []; i = 0
    while i < len(argv):
        a = argv[i]
        if a.startswith('--'):
            if a == '--only': opt['only'] = argv[i + 1:]; break
            opt[a[2:]] = argv[i + 1]; i += 2; continue
        steps += ALL if a == 'all' else [a]; i += 1
    if not steps: report(); return 0
    bad = [s for s in steps if s not in ORDER]
    if bad: print('неизвестный шаг:', ', '.join(bad), '— есть:', ' '.join(ORDER)); return 2
    steps = [s for s in ORDER if s in steps]
    miss = {s: missing(s) for s in steps if missing(s)}
    if miss:
        for s, m in miss.items(): print('%s: нет %s  →  %s' % (s, ', '.join(m), NEEDS[s][2]))
        return 1
    work = os.path.abspath(os.path.expanduser(opt.get('work', '~/.cache/esq-nv'))); os.makedirs(work, exist_ok=True)
    py = sys.executable
    for s in steps:
        print('\n========== %s ==========' % s, flush=True)
        if s == 'assets':
            cat = opt.get('catalog', os.path.join(ROOT, 'assets', 'docs_nv', 'Catalog_ESQ_2026.pdf'))
            run([py, os.path.join(NV, 'build_assets.py'), cat, os.path.join(ROOT, 'assets', 'docs_nv', 'RE_ESQ-770.pdf')])
            run([py, os.path.join(ROOT, 'tools', 'optimize_pdf.py')] + [os.path.join(ROOT, 'assets', 'nv', f) for f in ('cat.pdf', 'dim.pdf', 'pwr.pdf')])
        elif s == '3d':
            run([py, os.path.join(NV, 'build_3d.py')] + ([opt['archives']] if 'archives' in opt else []))
        elif s == 'view':
            only = [x for x in opt.get('only', []) if x not in PHOTOS]
            if opt.get('only') and not only: print('пропущен: в --only нет корпусов'); continue
            mods = npm(os.path.join(work, 'node'), NPM)
            run(['node', os.path.join(NV, 'build_3d_view.js'), os.path.join(work, 'step')] + only, {'NODE_PATH': mods})
        elif s == 'photos':
            only = [x for x in opt.get('only', []) if x in PHOTOS]
            if opt.get('only') and not only: print('пропущен: в --only нет фото (%s)' % ' '.join(PHOTOS)); continue
            run([py, os.path.join(NV, 'build_photos.py')] + only)
        elif s == 'three':
            mods = npm(os.path.join(work, 'node-three'), NPM_THREE)
            run([os.path.join(mods, '.bin', 'esbuild'), os.path.join(NV, 'three3d_entry.js'), '--bundle', '--minify', '--format=iife', '--banner:js=' + THREE_LICENSE,
                 '--outfile=' + os.path.join(ROOT, 'assets', 'vendor', 'three3d.min.js')], {'NODE_PATH': mods})
        elif s == 'test':
            run([py, os.path.join(ROOT, 'tests', 'nv_tests.py')])
        elif s == 'sync':
            run([py, os.path.join(NV, 'sync_config.py'), opt.get('config', os.path.join(ROOT, '..', 'esq-config'))])
    print('\nГотово: %s. Дальше — git status, python3 tests/run_tests.py, коммит.' % ' '.join(steps))
    return 0


if __name__ == '__main__':
    try: sys.exit(main(sys.argv[1:]))
    except subprocess.CalledProcessError as e: print('\nшаг прервался: %s (код %d)' % (' '.join(map(str, e.cmd))[:200], e.returncode)); sys.exit(1)
