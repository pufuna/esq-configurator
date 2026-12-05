"""Заготовка обложки инструкций плат: лист 1 образца (assets/docs_nv/TCP_ESQ_F790.pdf) без его рисунка,
   заголовка и подзаголовка — остаются логотип, линия под заголовком и дуга с квадратом.
   python3 tools/nv/cards/make_cover.py  →  tools/nv/cards/cover.pdf  (нужен pikepdf)
   Операторы удаляются из потока, а не закрываются маской: маска задевала дугу."""
import os
import pikepdf
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
src = pikepdf.open(os.path.join(ROOT, 'assets', 'docs_nv', 'TCP_ESQ_F790.pdf'))
out = pikepdf.new()
out.pages.append(src.pages[0])
pg = out.pages[0]
ops = pikepdf.parse_content_stream(pg)
keep, i = [], 0
while i < len(ops):
    op = str(ops[i].operator)
    if op == 'cm' and [float(x) for x in ops[i].operands][:4] == [.66, 0, 0, .66]:
        d = 0                                   # рисунок платы: от «.66 0 0 .66 … cm» до Q, закрывающего его q
        while True:
            o = str(ops[i].operator)
            if o == 'q': d += 1
            if o == 'Q':
                if d == 0: break
                d -= 1
            i += 1
        continue
    if op == 'BT':                              # заголовок (23 pt) и подзаголовок (25 pt)
        j = i
        while str(ops[j].operator) != 'ET': j += 1
        sizes = [float(o.operands[1]) for o in ops[i:j] if str(o.operator) == 'Tf']
        if sizes and sizes[0] in (23, 25):
            i = j + 1; continue
    keep.append(ops[i]); i += 1
pg.Contents = out.make_stream(pikepdf.unparse_content_stream(keep))
pg.remove_unreferenced_resources()
out.save(os.path.join(HERE, 'cover.pdf'), compress_streams=True)
print('cover.pdf:', len(ops), '→', len(keep), 'операторов')
