"""Перенос НВ-части (конфигураторы НВ ПЧ и НВ УПП) из esq-configurator в esq-config — вместо ручного копирования.
   esq-configurator — источник: НВ правится только здесь, затем
     python3 tools/nv/sync_config.py ../esq-config            — перенести (показывает, что изменилось)
     python3 tools/nv/sync_config.py ../esq-config --check    — только сверить: код выхода 1, если esq-config отстал или правлен вручную
   Что переносится:
   • общие файлы НВ — побайтно (SHARED, SHARED_DIRS; в папках SHARED_DIRS лишние файлы в esq-config удаляются);
   • страницы nv_pch.html и nv_upp.html — с отличиями сайта esq-config (to_config): картинки оформления PNG/JPG вместо WebP,
     кнопка «Реестр выданных ТКП» и registry.js.
   • nv_stock.js (наличие) — только если в источнике дата не старше;
   Не переносится: tests/run_tests.py (у каждого сайта свой; НВ-проверки — в общем tests/nv_tests.py), остальной сайт.
   После переноса: в esq-config — python3 tests/run_tests.py, коммит. """
import filecmp, os, shutil, subprocess, sys
SRC = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SHARED = ['nv_data.js', 'nv_common.js', 'nv.css', 'tkp_nv.js', 'spec_xlsx.js', 'tests/nv_tests.py', 'assets/vendor/three3d.min.js',
          'tools/optimize_pdf.py',   # сжатие PDF — для tools/nv/build.py assets
          'tkpmgr.js']              # менеджер проекта в ТКП — общий для всех конфигураторов обоих сайтов
SHARED_DIRS = ['assets/nv', 'assets/docs_nv', 'tools/nv']
PAGES = ['nv_pch.html', 'nv_upp.html']
STOCK = 'nv_stock.js'   # тормозные резисторы и прерыватели с наличием (tools/nv/fetch_stock.py)
def stock_date(f):
    import re
    t = open(f, encoding='utf-8').read(); m = re.search(r'"date": "([\d-]+)"', t); h = re.search(r'"time": "([\d:]+)"', t)
    return (m.group(1) if m else '') + ' ' + (h.group(1) if h else '00:00')
UI = {'assets/ui/elkom.webp': 'assets/ui/elkom.png', 'assets/ui/arcs.webp': 'assets/ui/arcs.jpg',
      'assets/ui/esq.webp': 'assets/ui/esq.png', 'assets/ui/icons.webp': 'assets/ui/icons.png'}
REG_BTN = ('        <div class="btns"><a class="btn btn-line doc-btn reg-link" href="registry.html" hidden><svg viewBox="0 0 24 24" width="18" height="18" '
           'aria-hidden="true"><path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7" fill="none" stroke="currentColor" stroke-width="2" '
           'stroke-linejoin="round" stroke-linecap="round"/></svg>Реестр выданных ТКП</a></div>\n')

def to_config(html, name):
    """Страница НВ в виде сайта esq-config."""
    for a, b in UI.items(): html = html.replace(a, b)
    def after(s, anchor, add):
        assert s.count(anchor) == 1, '%s: нет однозначного места «%s» — поправьте to_config' % (name, anchor.strip())
        return s.replace(anchor, anchor + add)
    html = after(html, '        <div class="btns" id="docsBtns"></div>\n', REG_BTN)
    fs = '  <script src="formstate.js"></script>\n'
    assert html.count(fs) == 1, name + ': нет однозначного места для registry.js — поправьте to_config'
    return html.replace(fs, '  <script src="registry.js"></script>\n' + fs)

def tracked(root, d):
    out = subprocess.run(['git', '-C', root, 'ls-files', '-z', d], capture_output=True, check=True).stdout.decode().split('\0')
    return {f for f in out if f}

def plan(dst):
    """[(действие, путь, байты | None)] — что нужно сделать, чтобы esq-config совпал с источником."""
    acts = []
    files = set(SHARED)
    for d in SHARED_DIRS:
        src_f = tracked(SRC, d); files |= src_f
        for f in sorted(tracked(dst, d) - src_f): acts.append(('удалить', f, None))
    for f in sorted(files):
        s, t = os.path.join(SRC, f), os.path.join(dst, f)
        if not os.path.exists(t): acts.append(('добавить', f, None))
        elif not filecmp.cmp(s, t, shallow=False): acts.append(('обновить', f, None))
    s, t = os.path.join(SRC, STOCK), os.path.join(dst, STOCK)              # наличие: каждый сайт обновляет своё по расписанию — переносится, только если в источнике новее
    if os.path.exists(s) and (not os.path.exists(t) or (stock_date(s) >= stock_date(t) and not filecmp.cmp(s, t, shallow=False))): acts.append(('обновить', STOCK, None))
    for p in PAGES:
        want = to_config(open(os.path.join(SRC, p), encoding='utf-8').read(), p).encode('utf-8')
        t = os.path.join(dst, p)
        if not os.path.exists(t) or open(t, 'rb').read() != want: acts.append(('обновить', p, want))
    return acts

if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    dst = os.path.abspath(args[0] if args else os.path.join(SRC, '..', 'esq-config'))
    acts = plan(dst)
    for a, f, _ in acts: print('%-9s %s' % (a, f))
    if '--check' in sys.argv:
        print('esq-config совпадает с источником' if not acts else 'расхождений: %d' % len(acts)); sys.exit(1 if acts else 0)
    for a, f, data in acts:
        t = os.path.join(dst, f)
        if a == 'удалить': os.remove(t); continue
        os.makedirs(os.path.dirname(t) or dst, exist_ok=True)
        if data is not None: open(t, 'wb').write(data)
        else: shutil.copy2(os.path.join(SRC, f), t)
    print('перенесено: %d' % len(acts) if acts else 'нечего переносить')
