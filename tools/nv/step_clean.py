"""Очистка метаданных STEP перед выкладкой на сайт: в файлах производителя — имена конструкторов, коды изделий и узлов
   завода-изготовителя, китайские надписи (\\X2\\…\\X0\\). Геометрия и цвета не меняются, меняются только строки:
   заголовок (FILE_NAME, FILE_DESCRIPTION) — имя модели ESQ, автор и организация — ESQ;
   изделия (PRODUCT) — корневое — имя модели ESQ, остальные — ESQ_PART_N; люди и организации — ESQ;
   все прочие строки (вхождения сборки, формы, слои, тела, свойства, описания) — пустые, кроме служебных строк стандарта
   (контексты, роли, цвета, имена свойств валидации и т. п.).
   python3 tools/nv/step_clean.py файл.stp имя_модели [выход.stp]      (без выхода — на месте)
   В коде: clean(text, model) -> text """
import re, sys

KEEP = {   # служебные строки стандарта: нужны программам, ничего о производителе не говорят
    'attribute type designation', 'geometric validation property', 'user defined attribute', 'attribute description',
    'centroid', 'surface area', 'volume', 'centre point', 'surface area measure', 'volume measure',
    'part definition', 'design', 'part', 'detail', 'assembly', 'mechanical', 'automotive_design', 'config_control_design',
    'international standard', 'draft international standard', 'creator', 'design_owner', 'design_supplier',
    'classification_officer', 'creation_date', 'classification_date', 'continuous', 'approver', 'approved',
    'not_yet_approved', 'unclassified', 'confidential', 'shape', 'none', 'inch', 'degree', 'degrees', 'radian', 'foot', 'mm',
    'configuration controlled 3d designs of mechanical parts and assemblies', 'cmass', 'model', 'ap203', 'ap214', 'ap242',
    'part_definition', 'design_definition', 'surface_area', 'volume_measure', 'generic', 'unknown', 'mechanical design',
    'version', 'product', 'item', 'mass', 'density', 'density measure', 'mass measure', 'area', 'length',
    'distance_accuracy_value', 'maximum model space distance between geometric entities at asserted connectivities',
    'closed curve', 'open curve', 'colour', 'face', 'edge', 'vertex', 'solid', 'surface', 'curve', 'point', 'line', 'plane',
}
COLOURS = {'red', 'green', 'blue', 'yellow', 'magenta', 'cyan', 'black', 'white'}
PEOPLE = {'PERSON', 'ORGANIZATION', 'PERSON_AND_ORGANIZATION', 'DATE_AND_TIME', 'ADDRESS', 'PERSONAL_ADDRESS', 'ORGANIZATIONAL_ADDRESS'}
STR = re.compile(r"'((?:[^']|'')*)'")
REC = re.compile(r"#(\d+)\s*=\s*(.*?);(?=\s*(?:#\d+\s*=|ENDSEC))", re.S)
REF = re.compile(r"#(\d+)")


def _ok(s):
    return s.strip().lower() in KEEP or s.strip().lower() in COLOURS or re.fullmatch(r"[\d .,#+-]*", s) is not None


def clean(text, model):
    hdr_end = text.index('ENDSEC;')
    head, body = text[:hdr_end], text[hdr_end:]
    head = re.sub(r"FILE_DESCRIPTION\s*\(.*?\)\s*;", "FILE_DESCRIPTION(('ESQ %s'),'2;1');" % model, head, count=1, flags=re.S)
    stamp = re.search(r"(\d{4}-\d{2}-\d{2})", head)
    head = re.sub(r"FILE_NAME\s*\(.*?\)\s*;(?=\s*FILE_SCHEMA)",
                  "FILE_NAME('%s.stp','%sT',('ESQ'),('ESQ'),'ESQ','ESQ','');" % (model, stamp.group(1) if stamp else '2026-01-01'),
                  head, count=1, flags=re.S)
    recs = {int(m.group(1)): m for m in REC.finditer(body)}
    typ = lambda r: (re.match(r"\s*([A-Z_0-9]+)", r.group(2)) or re.match(r"\s*\(\s*([A-Z_0-9]+)", r.group(2))).group(1)
    T = {k: typ(r) for k, r in recs.items()}
    # корневое изделие: определение, которое собирает, но никуда не входит
    pd_prod, relating, related = {}, set(), set()
    for k, r in recs.items():
        if T[k] in ('PRODUCT_DEFINITION', 'PRODUCT_DEFINITION_WITH_ASSOCIATED_DOCUMENTS'):
            f = REF.findall(STR.sub('', r.group(2)))
            if f and int(f[0]) in recs:
                p = REF.findall(STR.sub('', recs[int(f[0])].group(2)))
                if p: pd_prod[k] = int(p[0])
        elif T[k] == 'NEXT_ASSEMBLY_USAGE_OCCURRENCE':
            f = REF.findall(STR.sub('', r.group(2)))
            if len(f) >= 2: relating.add(int(f[0])); related.add(int(f[1]))
    roots = {pd_prod[d] for d in (relating - related) if d in pd_prod} or set(pd_prod.values()) if not relating else {pd_prod[d] for d in (relating - related) if d in pd_prod}
    names, out, pos = {}, [], 0

    def sub_rec(k, r):
        t, args = T[k], r.group(2)
        if t == 'PRODUCT':
            nm = model if k in roots else names.setdefault(k, 'ESQ_PART_%d' % (len(names) + 1))
            i = [0]
            def f(m):
                i[0] += 1
                return "'%s'" % (nm if i[0] <= 2 else '')
            return STR.sub(f, args)
        if t in PEOPLE:
            return STR.sub(lambda m: "'ESQ'" if m.group(1).strip() else "''", args)
        return STR.sub(lambda m: m.group(0) if _ok(m.group(1)) else "''", args)   # остальное: только служебные строки стандарта

    for k, r in sorted(recs.items(), key=lambda kv: kv[1].start()):
        out.append(body[pos:r.start(2)]); out.append(sub_rec(k, r)); pos = r.end(2)
    out.append(body[pos:])
    body = ''.join(out)
    return head + body


if __name__ == '__main__':
    src, model = sys.argv[1], sys.argv[2]
    t = open(src, 'rb').read().decode('latin1')
    open(sys.argv[3] if len(sys.argv) > 3 else src, 'wb').write(clean(t, model).encode('latin1'))
