/* Предпросмотр 3D-моделей корпусов НВ ПЧ/УПП: STEP → лёгкий GLB (assets/nv/3d/view/*.glb) для окна просмотра на сайте.
   Запуск из корня репозитория (зависимости ставятся во временную папку, в репозиторий не входят):
     npm i --prefix /tmp/occ occt-import-js gltfpack
     NODE_PATH=/tmp/occ/node_modules node tools/nv/build_3d_view.js [папка_кэша_STEP] [имя_файла_предпросмотра …]
   Для файлов, где корпус сохранён поверхностями, нужен ещё OCP: pip install cadquery-ocp (python — в переменной OCP_PYTHON).
   Источники: ZIP из assets/nv/3d (tools/nv/build_3d.py) и файлы облака ESQ (ESQ-770, F 790) — скачиваются в кэш.
   Ориентация: ось, длина которой ближе всего к высоте корпуса по каталогу, становится вертикальной, ближайшая к ширине — шириной;
   Где у корпуса верх, по габаритам не понять: FLIP — перевернуть (верх ↔ низ), ROT — доворот вокруг вертикали (градусы),
   если лицевая сторона смотрит не на зрителя, TURN — прочие повороты. Заполнены по просмотру всех корпусов (контактный лист)
   и сверены с фото и габаритными рисунками каталога. Упаковка из STEP убирается (PACKING), окраска — по фото (PAINT).
   Круглые отверстия (кабельные вводы, крепёж), открытые наружу, — в JSON рядом с GLB (tools/nv/holes3d.js): окно 3D рисует по ним
   ровные кромки, диаметр — при наведении в режиме «Отверстия». Внутренности красятся по форме деталей (interior),
   логотипы и таблички ложатся на поверхность детали под ними и снимаются вместе с ней (drape).
   VERBOSE=1 — что как покрашено внутри, VERBOSE=2 — разбор крупных деталей.
   DUMP=папка — вместо GLB выгрузить список деталей (имя, цвет, габарит) для разбора. */
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
global.window = {}; require(path.join(ROOT, 'nv_data.js')); const NV = window.NV;
const FLIP = new Set([
  'ESQ_F790_2S-0_4-1_5_kW_4T-0_7-2_2_kW',
  'ESQ_F790_2S-2_2_kW_4T-3_7_kW',
  'ESQ_F790_4T_11-15_kW',
  'ESQ_F790_4T_110_kW',
  'ESQ_F790_4T_132_kW',
  'ESQ_F790_4T_160_kW',
  'ESQ_F790_4T_18_5-22_kW',
  'ESQ_F790_4T_30-37_kW',
  'ESQ_F790_4T_45-55_kW',
  'ESQ_F790_4T_5_5-7_5_kW',
  'ESQ_F790_4T_75-90_kW',
  'ESQ_F790_4T_200-220_kW',   // рис. 2-4 (d): пульт вверху справа, решётка и колёса внизу
  'ESQ_F790_4T_250-315_kW',
  'ESQ-770-4t-22-30kw',
  'ESQ-770-4t-37kw',
  'ESQ-770-4t-45-55kw',
  'ESQ-770-4t-75kw',
  'ESQ-770-4t-90-110kw',
  'ESQ-770-4t-132-185kw',
  'ESQ-770-4t-200-250kw',
  'ESQ-770-4t-280-350kw',
  'ESQ-230_2S_0.4-2.2kW_4T_0.75-4kW',
  'ESQ-230_2S_4kW_4T_5.5-7.5kW',
  'ESQ-230_2S_5.5kW_4T_11-15kW',
  'ESQ-770-2S-0.7-2.2kW',
  'ESQ-770-4t-0.7-4kw',
  'ESQ-GS7_400-450kW',
  'ESQ-GS7_500-630kW',
  // УПП: вводы 1L1… сверху, пульт и надписи читаются — по фото каталога
  'ESQ-GS7_5.5-75kW',
  'ESQ-GS9_132-185kW',
  'ESQ-GS9_200-400kW',
  'ESQ-GS9_5.5-55kW',
  'ESQ-GS9_75kW',
  'ESQ-GS9_90-115kW',
  'ESQ-GS9mini_2.2-15kW',
  'ESQ-GS9mini_45-75kW',
  'ESQ-GS9mini_90-110kW',
  'ESQ_F190s_2S_0.4-0.75kW_4T_0.4-2.2kW',
  'ESQ_F190s_2S_1.5-4kW_4T_4-7.5kW',
  'ESQ_F770_IP54_4T_0.75-5.5kW',
  'ESQ_F770_IP54_4T_11-22kW',
  'ESQ_F770_IP54_4T_132-185kW',
  'ESQ_F770_IP54_4T_200-250kW',
  'ESQ_F770_IP54_4T_280-400kW',
  'ESQ_F770_IP54_4T_30-37kW',
  'ESQ_F770_IP54_4T_45-55kW',
  'ESQ_F770_IP54_4T_7.5kW',
  'ESQ_F770_IP54_4T_75-110kW',
]);
const ROT = {
  'ESQ-770-4t-22-30kw': 180,
  'ESQ-770-4t-37kw': 180,
  'ESQ-770-4t-45-55kw': 180,
  'ESQ-770-4t-75kw': 180,
  'ESQ-770-4t-90-110kw': 180,
  'ESQ-770-4t-132-185kw': 180,
  'ESQ-770-4t-200-250kw': 180,
  'ESQ-770-4t-280-350kw': 180,
  'ESQ-230_2S_0.4-2.2kW_4T_0.75-4kW': 180,
  'ESQ-230_2S_4kW_4T_5.5-7.5kW': 180,
  'ESQ-230_2S_5.5kW_4T_11-15kW': 180,
  'ESQ-770-2S-0.7-2.2kW': 180,
  'ESQ-770-4t-0.7-4kw': 180,
  'ESQ-GS9_132-185kW': 180,
  'ESQ-GS9_75kW': 180,
  'ESQ-GS9_90-115kW': 180,
  'ESQ-GS9mini_45-75kW': 180,
  'ESQ_F790_2S-0_4-1_5_kW_4T-0_7-2_2_kW': 180,
  'ESQ_F790_2S-2_2_kW_4T-3_7_kW': 180,
  'ESQ_F790_4T_11-15_kW': 180,
  'ESQ_F790_4T_110_kW': 180,
  'ESQ_F790_4T_132_kW': 180,
  'ESQ_F790_4T_160_kW': 180,
  'ESQ_F790_4T_18_5-22_kW': 180,
  'ESQ_F790_4T_200-220_kW': 180,
  'ESQ_F790_4T_250-315_kW': 180,
  'ESQ_F790_4T_30-37_kW': 180,
  'ESQ_F790_4T_45-55_kW': 180,
  'ESQ_F790_4T_5_5-7_5_kW': 180,
  'ESQ_F790_4T_75-90_kW': 180,
  'ESQ_F770_IP54_4T_0.75-5.5kW': 180,
  'ESQ_F770_IP54_4T_132-185kW': 180,
  'ESQ_F770_IP54_4T_200-250kW': 180,
  'ESQ_F770_IP54_4T_280-400kW': 180,
  'ESQ_F770_IP54_4T_30-37kW': 180,
  'ESQ_F770_IP54_4T_45-55kW': 180,
  'ESQ_F770_IP54_4T_7.5kW': 180,
  'ESQ_F770_IP54_4T_75-110kW': 180,
};
// TURN — дополнительные повороты уже в осях сцены (X вправо, Y вверх, Z к зрителю), по порядку: [['x', 90], ...]
const TURN = {
  // GS9 «200–400 кВт» (корпус 400–630 кВт) с габаритами руководства ориентируется сам
};
/* Окраска под реальный вид (по фото изделий в каталоге). В STEP у большинства деталей цвета нет или он условный серый.
   base — корпус; keys — мелкие детали на лицевой стороне (пульт); panel — лицевая панель (GS9);
   map — замена условных цветов САПР (ключ — цвет с точностью 0,01); all — перекрашивать и цветные детали корпуса. */
const PAINT = [
  [/^ESQ-230/, { base: '#5b5c5a', map: { '0.44,0.51,0.59': '#5b5c5a' }, names: [[/^(WJ762|221300003|2242005)/, '#3f9a52']] }],   // силовые клеммники — зелёные   // тёмно-серый корпус, как на фото
  [/^ESQ-770-(2S|4t)-0\.7/, { base: '#2f3236' }],
  [/^ESQ-770-4t-(37|45|75|90|132|200|280)/, { base: '#43484d', keys: '#1d2023', metal: '#c3c7ca' }],   // от 37 кВт: боковые и задняя стенки — оцинкованная сталь, как у крупных ESQ-230
  [/^ESQ-770/, { base: '#43484d', keys: '#1d2023' }],
  [/^ESQ_F790/, { base: '#6d757d', keys: '#1d2023' }],
  [/^ESQ_F190s/, { map: { '1.00,1.00,0.89': '#2a2e31', '0.89,0.89,0.89': '#2a2e31', '0.74,0.74,0.74': '#e6e9eb' }, names: [[/^RJ45/, '#1f2225'], [/_VIS$|_VIS_|^VIS|SCREW|^S-M\d/i, '#e6e9eb']] }],   // кремовый блок и белые колодки силовых клемм — тёмные, гнездо RJ45 тёмное, винты — светлый никель
  [/^ESQ_F770_IP54/, { base: '#6f7275' }],   // серый металлический корпус, как на фото изделия
  [/^ESQ-GS7/, { base: '#7d7e83', all: true, buttons: '#e8892b', lcd: '#2c5a9e', face: '#1e2226',
    map: { '0.00,0.13,0.13': '#1e2226', '0.32,0.03,0.13': '#2c5a9e', '0.32,0.13,0.03': '#1e2226' } }],
  [/^ESQ-GS9_/, { base: '#656c74', all: true, panel: '#d9cdae', keys: '#b9a47f' }],   // рамка пульта — в тон бежевой панели (фото)
  // GS9mini: клеммники в STEP условно сине-зелёные — на фото все зелёные
  [/^ESQ-GS9mini/, { map: { '0.00,1.00,0.00': '#3f9a52', '0.05,0.12,1.00': '#3f9a52' } }],
];
const PACKING = /-HC-\d/;                                       // упаковка (пенопластовые вкладыши) — не показывать
const lin = h => [1, 3, 5].map(i => { const v = parseInt(h.substr(i, 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
const isGray = c => !c || (Math.abs(c[0] - c[1]) < 0.03 && Math.abs(c[1] - c[2]) < 0.03 && c[0] > 0.5 && c[0] < 0.75);
function paint(name, meshes, M) {
  const rule = (PAINT.find(([re]) => re.test(name)) || [])[1]; if (!rule) return;
  const o = v => [0, 1, 2].map(r => (M[r] * v[0] + M[4 + r] * v[1] + M[8 + r] * v[2]) * 1000);
  const box = meshes.map(m => { const p = m.attributes.position.array, a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9];
    for (let j = 0; j < p.length; j += 3) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], p[j + k]); b[k] = Math.max(b[k], p[j + k]); }
    const c1 = o(a), c2 = o(b); return { mn: c1.map((v, k) => Math.min(v, c2[k])), mx: c1.map((v, k) => Math.max(v, c2[k])) }; });
  const lo = [0, 1, 2].map(k => Math.min(...box.map(b => b.mn[k]))), hi = [0, 1, 2].map(k => Math.max(...box.map(b => b.mx[k])));
  const S = hi.map((v, k) => v - lo[k]), sz = b => b.mx.map((v, k) => v - b.mn[k]);
  let panel = -1;
  if (rule.panel) {                                             // лицевая панель: самая подробная деталь спереди, уже корпуса
    let best = 0;
    meshes.forEach((m, i) => { const b = box[i], d = sz(b);
      if (b.mx[2] > hi[2] - 0.05 * S[2] && b.mn[2] > lo[2] + 0.4 * S[2] && d[0] < 0.95 * S[0] && d[1] < 0.9 * S[1] && d[0] > 0.3 * S[0] && m.index.array.length > best) { best = m.index.array.length; panel = i; } });
  }
  meshes.forEach((m, i) => {
    if (m.keep) return;
    const b = box[i], d = sz(b), key = m.color ? m.color.map(x => x.toFixed(2)).join(',') : '';
    if (rule.map && rule.map[key]) { m.color = lin(rule.map[key]); return; }
    const nm = (rule.names || []).find(([re]) => re.test(m.name || '')); if (nm) { m.color = lin(nm[1]); return; }
    const tri = m.index.array.length / 3;                        // пульт GS7: кнопки, дисплей, лицевая плата пульта
    if (rule.buttons && tri >= 100 && tri <= 130 && d[0] < 20 && d[1] < 20) { m.color = lin(rule.buttons); return; }
    if (rule.lcd && tri >= 600 && tri <= 700 && d[0] < 120 && d[1] < 120) { m.color = lin(rule.lcd); return; }
    if (rule.face && tri >= 2300 && tri <= 3400 && d[0] < 130 && d[1] < 130) { m.color = lin(rule.face); return; }
    if (i === panel) { m.color = lin(rule.panel); return; }
    if (panel >= 0 && rule.keys) {                               // пульт на панели GS9
      const P = box[panel];
      if (b.mn[2] > P.mn[2] + 0.5 * (P.mx[2] - P.mn[2]) && b.mn[0] >= P.mn[0] - 1 && b.mx[0] <= P.mx[0] + 1 && b.mn[1] >= P.mn[1] - 1 && b.mx[1] <= P.mx[1] + 1) { m.color = lin(rule.keys); return; }
    } else if (rule.keys && b.mn[2] > hi[2] - 0.12 * S[2] && d[0] < 0.45 * S[0] && d[1] < 0.4 * S[1] && isGray(m.color)) { m.color = lin(rule.keys); return; }
    if (rule.metal && isGray(m.color) && d[2] > 0.6 * S[2] && b.mn[2] < lo[2] + 0.1 * S[2] && (d[0] > 0.6 * S[0] || d[1] > 0.6 * S[1]) || rule.metal && isGray(m.color) && b.mn[2] < lo[2] + 0.05 * S[2] && b.mx[2] < lo[2] + 0.6 * S[2] && d[0] > 0.6 * S[0] && d[1] > 0.1 * S[1]) { m.color = lin(rule.metal); m.based = true; return; }   // шасси: бока и задняя стенка
    if (rule.base && (isGray(m.color) || rule.all && !(rule.map && rule.map[key]) && d[0] > 0.3 * S[0] && d[1] > 0.3 * S[1])) { m.color = lin(rule.base); m.based = true; }
  });
}
/* ---------- GS7 90–630 кВт: корпус в STEP — одно тело вместе с силовыми шинами; выступы над верхом и под низом корпуса
   (кроме ушей крепления у задней стенки) отделяются в свои детали и красятся медью ---------- */
function gs7Bars(name, meshes, M) {
  if (!/^ESQ-GS7_(90|250|400|500)/.test(name)) return;
  const R = Rof(M), bx = meshes.map(m => sceneBox(m, R)), vol = b => b.mx.reduce((a, v, k) => a * (v - b.mn[k]), 1);
  const bi = bx.reduce((best, b, i) => vol(b) > vol(bx[best]) ? i : best, 0), m = meshes[bi], B = bx[bi];
  const p = m.attributes.position.array, I = m.index.array, V = j => toScene(R, [p[3 * j], p[3 * j + 1], p[3 * j + 2]]), W = B.mx[0] - B.mn[0], D = B.mx[2] - B.mn[2];
  const slab = new Map();                                            // горизонтальные грани по высоте: где площадь больше четверти Ш×Г — верх/низ корпуса
  for (let t = 0; t < I.length; t += 3) { const a = V(I[t]), b = V(I[t + 1]), c = V(I[t + 2]), u = b.map((q, k) => q - a[k]), v = c.map((q, k) => q - a[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n);
    if (l && Math.abs(n[1]) > 0.95 * l) { const y = Math.round(a[1]); slab.set(y, (slab.get(y) || 0) + l / 2); } }
  const ys = [...slab].filter(([, A]) => A > 0.25 * W * D).map(([y]) => y); if (!ys.length) return;
  const yTop = Math.max(...ys) + 0.6, yBot = Math.min(...ys) - 0.6, keepT = [], out = [];
  for (let t = 0; t < I.length; t += 3) { const ya = [V(I[t]), V(I[t + 1]), V(I[t + 2])].map(q => q[1]); (ya.every(y => y > yTop) || ya.every(y => y < yBot) ? out : keepT).push(t); }
  if (!out.length) return;
  const sub = ts => { const idx = []; ts.forEach(t => idx.push(I[t], I[t + 1], I[t + 2])); return { attributes: m.attributes, index: { array: idx }, name: m.name }; };
  const comps = require(path.join(__dirname, 'comp_split.js'))(sub(out)), keepBack = [];
  let nb = 0;
  for (const c of comps) { const tri = c.map(k => out[k / 3]); const zs = tri.flatMap(t => [V(I[t])[2], V(I[t + 1])[2], V(I[t + 2])[2]]), z0 = Math.min(...zs), z1 = Math.max(...zs);
    if ((z0 + z1) / 2 - B.mn[2] < 0.12 * D) { keepBack.push(...tri); continue; }                      // уши крепления у задней стенки
    // продолжение шины в углублении верха/низа корпуса — треугольники в её плане (X×Z) на глубину до 60 мм
    const vs = tri.flatMap(t => [V(I[t]), V(I[t + 1]), V(I[t + 2])]), x0 = Math.min(...vs.map(q => q[0])) - 0.3, x1 = Math.max(...vs.map(q => q[0])) + 0.3, zz0 = z0 - 0.3, zz1 = z1 + 0.3;
    const up = vs[0][1] > yTop, more = [];
    for (let k = keepT.length - 1; k >= 0; k--) { const t = keepT[k], q = [V(I[t]), V(I[t + 1]), V(I[t + 2])];
      if (q.every(p_ => p_[0] >= x0 && p_[0] <= x1 && p_[2] >= zz0 && p_[2] <= zz1 && (up ? p_[1] > yTop - 60 : p_[1] < yBot + 60))) { more.push(t); keepT.splice(k, 1); } }
    const bar = sub(tri.concat(more)); bar.color = lin(INNER.cu); bar.keep = true; bar.name = 'Шина'; meshes.push(bar); nb++; }
  m.index = { array: sub(keepT.concat(keepBack)).index.array };
  if (process.env.VERBOSE) console.log('  шины GS7', name, nb);
}
/* ---------- гравировка (надписи иероглифами на платах и кожухах в STEP производителя): неглубокие (до 0,6 мм) впадины и выступы
   на больших плоских гранях детали выравниваются по грани — надпись исчезает, форма детали не меняется ---------- */
function flattenText(name, meshes, M) {
  if (process.env.NOFLAT) return;
  const R = Rof(M); let nt = 0;
  meshes.forEach(m => {
    if (m.keep || !m.index || m.index.array.length < 300) return;
    if (process.env.FLATSKIP && process.env.FLATSKIP.split(',').includes(String(meshes.indexOf(m)))) return;
    const p = m.attributes.position.array, n = p.length / 3, V = new Float64Array(p.length);
    const I = m.index.array;
    for (let j = 0; j < n; j++) { const q = toScene(R, [p[3 * j], p[3 * j + 1], p[3 * j + 2]]); V[3 * j] = q[0]; V[3 * j + 1] = q[1]; V[3 * j + 2] = q[2]; }
    const lo = [0, 1, 2].map(k => { let v = 1e9; for (let j = 0; j < n; j++) v = Math.min(v, V[3 * j + k]); return v; }), hi = [0, 1, 2].map(k => { let v = -1e9; for (let j = 0; j < n; j++) v = Math.max(v, V[3 * j + k]); return v; });
    const hv = new Set(); if (m.brep_faces) for (const c of require('./holes3d.js').concaveCylinders(m)) for (const j of c.vs) hv.add(j);   // стенки отверстий — не надпись
    const caps = [];
    for (let k = 0; k < 3; k++) {
      if (hi[k] - lo[k] < 2) continue;                                 // тонкий лист — не трогать
      const u = (k + 1) % 3, w = (k + 2) % 3, faceA = (hi[u] - lo[u]) * (hi[w] - lo[w]);
      const planes = { 1: [new Map(), new Map()], '-1': [new Map(), new Map()] };   // [площадь, протяжённость] по координате грани
      for (let t = 0; t < I.length; t += 3) { const a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2];
        const e1 = [V[b] - V[a], V[b + 1] - V[a + 1], V[b + 2] - V[a + 2]], e2 = [V[c] - V[a], V[c + 1] - V[a + 1], V[c + 2] - V[a + 2]];
        const nn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(...nn);
        if (!l || Math.abs(nn[k]) < 0.999 * l) continue;
        const [area, ext] = planes[nn[k] > 0 ? 1 : -1], key = Math.round(V[a + k] * 20); area.set(key, (area.get(key) || 0) + l / 2);
        const e = ext.get(key) || [1e9, 1e9, -1e9, -1e9]; for (const q of [a, b, c]) { e[0] = Math.min(e[0], V[q + u]); e[1] = Math.min(e[1], V[q + w]); e[2] = Math.max(e[2], V[q + u]); e[3] = Math.max(e[3], V[q + w]); } ext.set(key, e); }
      for (const sg of [1, -1]) {
        const [area, ext] = planes[sg], back = [...planes[-sg][0]].filter(([, A]) => A > 0.1 * faceA).map(([q]) => q / 20);   // обратная сторона листа — не трогать
        for (const [key, A] of area) { if (A < 0.2 * faceA) continue;
          const c0 = key / 20, e = ext.get(key), inE = j => V[3 * j + u] > e[0] + 1.5 && V[3 * j + u] < e[2] - 1.5 && V[3 * j + w] > e[1] + 1.5 && V[3 * j + w] < e[3] - 1.5;
          const tb = [1e9, 1e9, -1e9, -1e9]; let cnt = 0;                // область надписи: вершины на глубине 0,02–1,05 мм под гранью
          for (let j = 0; j < n; j++) { const x = V[3 * j + k], d = sg * (c0 - x);
            if (d > 0.02 && d <= 1.05 && !hv.has(j) && !back.some(q => Math.abs(q - x) < 0.05) && inE(j)) { cnt++; tb[0] = Math.min(tb[0], V[3 * j + u]); tb[1] = Math.min(tb[1], V[3 * j + w]); tb[2] = Math.max(tb[2], V[3 * j + u]); tb[3] = Math.max(tb[3], V[3 * j + w]); } }
          if (cnt < 24 || (tb[2] - tb[0]) * (tb[3] - tb[1]) > 0.35 * (e[2] - e[0]) * (e[3] - e[1])) continue;   // надпись — малая часть грани, а не вся она (рёбра, выдавки листа)
          const g = 0.3, inside = j => { const d = sg * (c0 - V[3 * j + k]); return d >= -0.02 && d <= 1.1 && V[3 * j + u] >= tb[0] - g && V[3 * j + u] <= tb[2] + g && V[3 * j + w] >= tb[1] - g && V[3 * j + w] <= tb[3] + g; };
          if ([...hv].some(j => inside(j))) continue;                   // в области — отверстие: крышка закрыла бы его
          for (let j = 0; j < n; j++) if (inside(j)) V[3 * j + k] = c0;   // дно и стенки букв — на уровень грани: стенки вырождаются в линию, контуров букв не остаётся (видны в прозрачном режиме)
          caps.push({ k, u, w, sg, c0, r: [tb[0] - g, tb[1] - g, tb[2] + g, tb[3] + g] }); nt++;
        }
      }
    }
    if (process.env.FLATDBG && caps.length) console.log('FL', meshes.indexOf(m), m.name, 'hv', hv.size, (m.brep_faces || []).length, JSON.stringify(caps.map(c => [c.k, c.sg, +c.c0.toFixed(2), c.r.map(v => +v.toFixed(1))])));
    if (!caps.length) return;
    const N = m.attributes.normal ? m.attributes.normal.array : null;
    for (let j = 0; j < n; j++) { const q = toStep(R, [V[3 * j], V[3 * j + 1], V[3 * j + 2]]); p[3 * j] = q[0]; p[3 * j + 1] = q[1]; p[3 * j + 2] = q[2]; }
    if (N) for (const c of caps) { const nn = [0, 0, 0]; nn[c.k] = c.sg; const ns = toStep(R, nn);   // нормали дна — как у грани
      for (let j = 0; j < n; j++) if (Math.abs(V[3 * j + c.k] - c.c0) < 1e-6 && V[3 * j + c.u] >= c.r[0] && V[3 * j + c.u] <= c.r[2] && V[3 * j + c.w] >= c.r[1] && V[3 * j + c.w] <= c.r[3]) { N[3 * j] = ns[0]; N[3 * j + 1] = ns[1]; N[3 * j + 2] = ns[2]; } }
  });
  if (process.env.VERBOSE && nt) console.log('  гравировка закрыта', name, nt);
}
/* ---------- наложение граней: плоские грани разных деталей разного цвета в одной плоскости (мерцают при вращении) —
   меньшая деталь отодвигается от грани на 0,12 мм ---------- */
function zfight(name, meshes, M) {
  const R = Rof(M), map = new Map(); let moved = 0;
  meshes.forEach((m, mi) => {
    if (!m.index || !m.color) return;
    const p = m.attributes.position.array, I = m.index.array, loc = new Map();
    for (let t = 0; t < I.length; t += 3) {
      const a = toScene(R, [p[3 * I[t]], p[3 * I[t] + 1], p[3 * I[t] + 2]]), b = toScene(R, [p[3 * I[t + 1]], p[3 * I[t + 1] + 1], p[3 * I[t + 1] + 2]]), c = toScene(R, [p[3 * I[t + 2]], p[3 * I[t + 2] + 1], p[3 * I[t + 2] + 2]]);
      const e1 = b.map((q, k) => q - a[k]), e2 = c.map((q, k) => q - a[k]), nn = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]], l = Math.hypot(...nn);
      if (!l) continue; const k = [0, 1, 2].find(q => Math.abs(nn[q]) > 0.999 * l); if (k === undefined) continue;
      const u = (k + 1) % 3, w = (k + 2) % 3, key = k + ':' + Math.sign(nn[k]) + ':' + Math.round(a[k] * 20);
      const g = loc.get(key) || { A: 0, r: [1e9, 1e9, -1e9, -1e9] }; g.A += l / 2;
      for (const q of [a, b, c]) { g.r[0] = Math.min(g.r[0], q[u]); g.r[1] = Math.min(g.r[1], q[w]); g.r[2] = Math.max(g.r[2], q[u]); g.r[3] = Math.max(g.r[3], q[w]); }
      loc.set(key, g); }
    for (const [key, g] of loc) if (g.A > 4) { if (!map.has(key)) map.set(key, []); map.get(key).push({ mi, A: g.A, r: g.r }); }
  });
  const done = new Set();
  for (const [key, list] of map) { if (list.length < 2) continue; const [k, sg] = key.split(':').map(Number);
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const A = list[i], B = list[j]; if (A.mi === B.mi) continue;
      const ca = meshes[A.mi].color, cb = meshes[B.mi].color; if (ca.every((q, z) => Math.abs(q - cb[z]) < 0.02)) continue;   // один цвет — не видно
      const ov = Math.max(0, Math.min(A.r[2], B.r[2]) - Math.max(A.r[0], B.r[0])) * Math.max(0, Math.min(A.r[3], B.r[3]) - Math.max(A.r[1], B.r[1])); if (ov < 1) continue;
      const S = A.A < B.A ? A : B, id = S.mi + ':' + k; if (done.has(id)) continue; done.add(id);
      const d = [0, 0, 0]; d[k] = 0.12 * sg; const ds = toStep(R, d), pa = meshes[S.mi].attributes.position.array;
      for (let q = 0; q < pa.length; q += 3) { pa[q] += ds[0]; pa[q + 1] += ds[1]; pa[q + 2] += ds[2]; } moved++; } }
  if (process.env.VERBOSE && moved) console.log('  наложение граней устранено', name, moved);
}
/* ---------- внутренности — правдоподобные цвета: что не видно снаружи (лучи с шести сторон), красится по форме детали:
   платы — зелёные, силовые шины — медь (и видимые снаружи тоже), электролитические конденсаторы — тёмно-синие гильзы,
   радиатор — алюминий, прочее железо — оцинковка. Толщина пластины — 2·объём/площадь. Совпадающие плоские листы
   (контуры плат без толщины, лежат друг на друге и мерцают) — остаётся один. ---------- */
const INNER = { pcb: '#2f6b3f', cu: '#c27c4e', cap: '#2b3a5c', alu: '#b4b9be', steel: '#9ea3a8', dark: '#3a3d40' };
function outerSet(meshes, R, G = 72) {
  const T = []; meshes.forEach((m, mi) => { const p = m.attributes.position.array, I = m.index.array, v = j => toScene(R, [p[3 * j], p[3 * j + 1], p[3 * j + 2]]);
    for (let t = 0; t < I.length; t += 3) T.push([v(I[t]), v(I[t + 1]), v(I[t + 2]), mi]); });
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const t of T) for (let q = 0; q < 3; q++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], t[q][k]); hi[k] = Math.max(hi[k], t[q][k]); }
  const hit = new Map();
  for (let ax = 0; ax < 3; ax++) {
    const u = (ax + 1) % 3, w = (ax + 2) % 3, du = (hi[u] - lo[u]) / G, dw = (hi[w] - lo[w]) / G, cells = Array.from({ length: G * G }, () => []);
    T.forEach((t, k) => { const mnu = Math.min(t[0][u], t[1][u], t[2][u]), mxu = Math.max(t[0][u], t[1][u], t[2][u]), mnw = Math.min(t[0][w], t[1][w], t[2][w]), mxw = Math.max(t[0][w], t[1][w], t[2][w]);
      const i0 = Math.max(0, Math.floor((mnu - lo[u]) / du - 0.5)), i1 = Math.min(G - 1, Math.floor((mxu - lo[u]) / du - 0.5)), j0 = Math.max(0, Math.floor((mnw - lo[w]) / dw - 0.5)), j1 = Math.min(G - 1, Math.floor((mxw - lo[w]) / dw - 0.5));
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) cells[i * G + j].push(k); });
    for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) {
      const x = lo[u] + (i + 0.5) * du, y = lo[w] + (j + 0.5) * dw; let near = null, far = null;
      for (const k of cells[i * G + j]) { const [a, b, c, mi] = T[k], d = (b[w] - c[w]) * (a[u] - c[u]) + (c[u] - b[u]) * (a[w] - c[w]); if (!d) continue;
        const l1 = ((b[w] - c[w]) * (x - c[u]) + (c[u] - b[u]) * (y - c[w])) / d, l2 = ((c[w] - a[w]) * (x - c[u]) + (a[u] - c[u]) * (y - c[w])) / d, l3 = 1 - l1 - l2;
        if (l1 < 0 || l2 < 0 || l3 < 0) continue; const z = l1 * a[ax] + l2 * b[ax] + l3 * c[ax];
        if (!near || z < near[0]) near = [z, mi]; if (!far || z > far[0]) far = [z, mi]; }
      for (const h of [near, far]) if (h) hit.set(h[1], (hit.get(h[1]) || 0) + 1);
    }
  }
  return new Set([...hit].filter(([, n]) => n >= 2).map(([mi]) => mi));
}
function interior(name, meshes, M) {
  const R = Rof(M), bx = meshes.map(m => sceneBox(m, R)), sz = b => b.mx.map((v, k) => v - b.mn[k]);
  for (let i = meshes.length - 1; i >= 0; i--) { const d = sz(bx[i]); if (Math.min(...d) > 0.05 || meshes[i].keep) continue;   // плоские листы-двойники
    if (meshes.some((m, j) => j !== i && !m.keep && bx[j].mn.every((v, k) => Math.abs(v - bx[i].mn[k]) < 0.5) && bx[j].mx.every((v, k) => Math.abs(v - bx[i].mx[k]) < 0.5) && (j < i || Math.min(...sz(bx[j])) > 0.05))) { meshes.splice(i, 1); bx.splice(i, 1); } }
  let nz = 0; for (let i = meshes.length - 1; i >= 0; i--) { const d = sz(bx[i]).slice().sort((x, y) => x - y);   // плоскость нулевой толщины (вспомогательная поверхность STEP), серая, крупная — не деталь
    if (!meshes[i].keep && d[0] < 0.005 && d[1] > 20 && isGray(meshes[i].color)) { meshes.splice(i, 1); bx.splice(i, 1); nz++; } }
  if (nz && process.env.VERBOSE) console.log('  убраны плоскости нулевой толщины', name, nz);
  for (let i = meshes.length - 1; i >= 0; i--) { if (meshes[i].keep) continue;                       // точные двойники деталей в STEP (одна снаружи, другая «внутри» — красится сталью и просвечивает)
    if (meshes.some((m, j) => j < i && !m.keep && m.index.array.length === meshes[i].index.array.length && bx[j].mn.every((v, k) => Math.abs(v - bx[i].mn[k]) < 0.05) && bx[j].mx.every((v, k) => Math.abs(v - bx[i].mx[k]) < 0.05))) { meshes.splice(i, 1); bx.splice(i, 1); } }
  const lo = [0, 1, 2].map(k => Math.min(...bx.map(b => b.mn[k]))), hi = [0, 1, 2].map(k => Math.max(...bx.map(b => b.mx[k]))), S = Math.max(...hi.map((v, k) => v - lo[k]));
  const out = outerSet(meshes, R), stat = {};
  meshes.forEach((m, i) => {
    if (m.keep) return;
    const p = m.attributes.position.array, I = m.index.array; let V = 0, A = 0;
    for (let t = 0; t < I.length; t += 3) { const a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2];
      const u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], v = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      A += Math.hypot(...n) / 2; V += (p[a] * n[0] + p[a + 1] * n[1] + p[a + 2] * n[2]) / 6; }
    V = Math.abs(V); const d = sz(bx[i]).slice().sort((x, y) => x - y), th = A ? 2 * V / A : 0, fill = V / Math.max(1e-9, d[0] * d[1] * d[2]);
    const colored = m.color && !isGray(m.color) && Math.max(...m.color) - Math.min(...m.color) > 0.08;      // своя окраска STEP (клеммники, светодиоды…)
    let c = null;
    if (process.env.VERBOSE === '2' && d[2] > 40) console.log('   ', i, (m.name || '').slice(0, 24), d.map(Math.round).join('×'), 'th', th.toFixed(1), 'fill', fill.toFixed(2), 'tri', I.length / 3, out.has(i) ? 'снаружи' : 'внутри', m.color ? m.color.map(x => x.toFixed(2)).join(',') : '-');
    // силовая шина: медная полоса 2,2–12 мм, плоская и вытянутая (не стойка), не больше 0,6 корпуса; белые в STEP — тоже медь
    const strip = d[0] <= 8 && d[1] >= 3 * d[0] && d[2] >= 2.5 * d[1] && th <= 1.25 * d[0] && d[2] <= 0.6 * S;   // прямая сплошная полоса (шина без изгибов)
    if (th >= 2.2 && th <= 12 && d[2] >= 25 && d[2] <= (fill < 0.35 ? 0.95 : 0.6) * S && d[1] <= 0.25 * S && d[2] >= 2.2 * d[1] * 0.5 && (d[1] >= 1.35 * d[0] || (fill < 0.08 && th <= 4 && d[2] >= 4 * d[1])) && (fill < 0.75 || strip) && (!colored || Math.min(...m.color) > 0.8) && (d[0] <= 14 || fill < 0.35) && I.length / 3 < 6000 && !(d[0] >= 0.45 * d[1] && d[2] < 1.6 * d[1]) && !(A / (2 * d[1] * d[2]) > 1.3 || (d[0] >= 32 && A / (2 * d[1] * d[2]) > 1.1))) c = 'cu';   // коробчатый кожух (площадь больше, чем у полосы) — не шина
    else if (!out.has(i)) {
      if (colored) return;
      if (d[0] <= 2.6 && d[1] >= 20 && th <= 2.2) c = 'pcb';                                         // плата
      else if (d[1] >= 6 && d[0] / d[1] > 0.85 && fill > 0.6 && fill < 0.85 && d[2] >= 0.8 * d[0] && d[2] <= 3.2 * d[0] && d[0] <= 100) c = 'cap';   // цилиндр — конденсатор
      else if (I.length / 3 > 4000 && fill < 0.4 && d[2] > 0.25 * S && th < 6) c = 'alu';            // оребрённый радиатор
      else if (m.color && !m.based && Math.max(...m.color) < 0.08) c = 'dark';                                     // чёрное (вентилятор, пластик)
      else c = 'steel';
    } else return;
    if (process.env.CU && c === 'cu') console.log('   медь', i, m.name, d.map(Math.round).join('×'), 'ar', (A / (2 * d[1] * d[2])).toFixed(2), 'th', th.toFixed(1), 'fill', fill.toFixed(2), 'tri', I.length / 3);
    m.color = lin(INNER[c]); stat[c] = (stat[c] || 0) + 1;
  });
  if (process.env.VERBOSE) console.log('  внутренности', name, JSON.stringify(stat), 'снаружи', out.size, 'из', meshes.length);
}
/* ---------- корпуса без STEP — по габаритным рисункам 4 и 5 руководства и фото изделий на сайте Элком (src 'gen:рисунок'): ESQ-230 18,5–200 кВт.
   Сцена: x — вправо, y — вверх, z — к зрителю, мм; задняя стенка — z = 0. Крепёжные отверстия — по Ш1, В1, d таблицы размеров.
   230_4 (18,5–22 кВт): пластиковый тёмно-серый корпус; сзади — металлическая плита с ушами; задний отсек ниже, на нём вентилятор;
     лицевая сторона — три колонки (пазы), верхняя крышка с пультом, нижняя; логотип на бирюзовой плашке слева вверху; решётка — внизу сзади на боковине.
   230_5 (30–200 кВт): боковины и задняя плита из оцинкованной стали; плита выше корпуса — фланцы с отверстиями сверху и снизу;
     сверху вентиляторы между скосами боковин; лицевые крышки тёмные (заходят на бок), на нижней — три светлые полосы;
     пульт в тёмной рамке слева вверху; на боковинах три решётки у лицевой стороны и большая внизу сзади; с 110 кВт — рым-болты. ---------- */
function ringMesh(R, c, r0, r1, h0, h1, axis, color, seg = 32) {   // кольцо (r0 = 0 — диск) в плоскости ⟂ оси axis ('x' | 'y' | 'z'), толщина h0…h1 вдоль оси
  const P = [], N = [], I = [], pt = (u, v, w) => axis === 'z' ? [c[0] + u, c[1] + v, w] : axis === 'y' ? [c[0] + u, w, c[2] + v] : [w, c[1] + v, c[2] + u];
  const nv = s => axis === 'z' ? [0, 0, s] : axis === 'y' ? [0, s, 0] : [s, 0, 0], quad = (a, b, cc, d, n) => { const k = P.length / 3; [a, b, cc, d].forEach(p => { P.push(...toStep(R, p)); N.push(...toStep(R, n)); }); I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  for (let i = 0; i < seg; i++) { const a0 = 2 * Math.PI * i / seg, a1 = 2 * Math.PI * (i + 1) / seg, C0 = Math.cos(a0), S0 = Math.sin(a0), C1 = Math.cos(a1), S1 = Math.sin(a1);
    for (const [h, s] of [[h1, 1], [h0, -1]]) quad(pt(r0 * C0, r0 * S0, h), pt(r1 * C0, r1 * S0, h), pt(r1 * C1, r1 * S1, h), pt(r0 * C1, r0 * S1, h), nv(s));
    const no = pt(C0, S0, 0).map((q, k) => q - pt(0, 0, 0)[k]);
    quad(pt(r1 * C0, r1 * S0, h0), pt(r1 * C1, r1 * S1, h0), pt(r1 * C1, r1 * S1, h1), pt(r1 * C0, r1 * S0, h1), no);
    if (r0 > 0) quad(pt(r0 * C0, r0 * S0, h1), pt(r0 * C1, r0 * S1, h1), pt(r0 * C1, r0 * S1, h0), pt(r0 * C0, r0 * S0, h0), no.map(q => -q)); }
  return { attributes: { position: { array: P }, normal: { array: N } }, index: { array: I }, color: lin(color), keep: true };
}
function prismX(R, pts, x0, x1, color) {                           // выпуклый многоугольник [z, y] от x0 до x1
  const P = [], N = [], I = [], n = pts.length, add = (p, nn) => { P.push(...toStep(R, p)); N.push(...toStep(R, nn)); return P.length / 3 - 1; };
  for (const [x, s] of [[x0, -1], [x1, 1]]) { const b = P.length / 3; pts.forEach(([z, y]) => add([x, y, z], [s, 0, 0])); for (let i = 1; i < n - 1; i++) I.push(b, b + i, b + i + 1); }
  for (let i = 0; i < n; i++) { const [za, ya] = pts[i], [zb, yb] = pts[(i + 1) % n], l = Math.hypot(zb - za, yb - ya) || 1, nn = [0, (za - zb) / l, (yb - ya) / l];
    const k = P.length / 3; add([x0, ya, za], nn); add([x1, ya, za], nn); add([x1, yb, zb], nn); add([x0, yb, zb], nn); I.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  return { attributes: { position: { array: P }, normal: { array: N } }, index: { array: I }, color: lin(color), keep: true };
}
/* пульт ESQ-230 крупных мощностей (фото 18,5–160 кВт): рамка со скобой сверху, чёрное поле, индикаторы, дисплей, ручка,
   кнопки ПРОГ / ВВОД, МФ ▲ >>, ПУСК ▼ СТОП. Доли — от левого верхнего угла рамки w×h */
function keypadL(R, x0, yTop, w, h, zf, add, o = {}) {
  const u = f => x0 + f * w, v = f => yTop - f * h, Z0 = zf - (o.recess || 1), Z1 = zf + (o.raise || 3), Zf = Z1 + 0.6, Zk = Zf + 1.4;
  const box = (a, b, c, d, z0, z1, col) => add.push(boxMesh(R, u(a), u(b), v(d), v(c), z0, z1, col));
  box(0, 1, 0, 1, Z0, Z1, o.bezel || '#2a2d30');                                       // рамка
  box(.4, .6, .035, .1, Z1, Z1 + .5, '#16181a');                                        // скоба
  box(.09, .91, .13, .9, Z1, Zf, '#141517');                                            // чёрное поле
  box(.27, .73, .17, .29, Zf, Zf + .25, '#050607');                                     // дисплей
  add.push(textMesh(R, '50.00', u(.5), v(.23), h * .07, Zf + .3, '#e0362e'));
  [.18, .23, .28].forEach(y => { add.push(diskMesh(R, u(.17), v(y), w * .012, Zf, Zf + .3, '#d8322c', 12), diskMesh(R, u(.83), v(y), w * .012, Zf, Zf + .3, '#d8322c', 12)); });
  add.push(diskMesh(R, u(.5), v(.43), w * .12, Zf, Zk + .6, '#2b2e31', 32), diskMesh(R, u(.5), v(.43), w * .03, Zk + .6, Zk + .9, '#6b7075', 16));   // ручка
  const key = o.key || '#4a4f54', bw = .2, bh = .075, rk = (cx, cy, col) => box(cx - bw / 2, cx + bw / 2, cy - bh / 2, cy + bh / 2, Zf, Zk, col);
  rk(.22, .43, key); rk(.78, .43, key); rk(.22, .58, key); rk(.5, .58, key); rk(.78, .58, key);
  rk(.22, .73, o.green || '#2f9a4a'); rk(.5, .73, key); rk(.78, .73, o.red || '#cf2b2b');
  const lab = (t, x, y, k = 1) => add.push(textMesh(R, t, u(x), v(y), h * .028 * k, Zk + .1, '#ffffff'));
  lab('ПРОГ', .22, .43); lab('ВВОД', .78, .43); lab('МФ', .22, .58); lab('▲', .5, .58, 1.3); lab('>>', .78, .58); lab('ПУСК', .22, .73); lab('▼', .5, .73, 1.3); lab('СТОП', .78, .73);
}
function genHousing(fig, v) {
  const W = v.Ш, H = v.В, D = v.Г, R = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], ms = [], holes = [];
  const box = (x0, x1, y0, y1, z0, z1, col) => { const m = boxMesh(R, x0, x1, y0, y1, z0, z1, col); ms.push(m); return m; };
  const put = m => { ms.push(m); return m; }, on = (m, c) => { m.drape = true; m.on = c; return m; };
  const metal = fig === '230_5', hx = [-1, 1].map(s => W / 2 + s * v.Ш1 / 2), hy = [-1, 1].map(s => H / 2 + s * v.В1 / 2);
  let yb, yt, zc, cu, cl, split, t;
  const dark = '#3b3e42', steel = '#c3c7ca', slot = '#17191b';
  const slots = (x, z0, z1, y0, y1, nc, nr, fz = .55, fy = .78) => {            // решётка на боковине: nc столбцов × nr рядов прорезей
    for (let i = 0; i < nc; i++) for (let j = 0; j < nr; j++) { const cz = z0 + (i + .5) * (z1 - z0) / nc, cy = y0 + (j + .5) * (y1 - y0) / nr, dz = (z1 - z0) / nc * fz / 2, dy = (y1 - y0) / nr * fy / 2;
      box(x ? x - .05 : x - .25, x ? x + .25 : x + .05, cy - dy, cy + dy, cz - dz, cz + dz, slot); } };
  if (!metal) {
    // ---- рисунок 4: пластик ----
    t = 2.5; const plate = '#b9bdc0', body = '#3a3d40', zr = D * .5, ys = 10;
    yb = 4; yt = H - 4; zc = D * .84; split = H * .55;
    box(4, W - 4, 0, H, 0, t, plate);                                                       // металлическая плита (уши по углам)
    // задний отсек (радиатор) — ниже лицевого, сверху вентилятор
    box(0, 2, ys, H - ys, t, zr, body); box(W - 2, W, ys, H - ys, t, zr, body); box(2, W - 2, H - ys - 2, H - ys, t, zr, body); box(2, W - 2, ys, ys + 2, t, zr, body);
    const fr = Math.min(W * .34, zr * .42), fc = [W / 2, 0, (t + zr) / 2];
    put(ringMesh(R, [fc[0], 0, fc[2]], 0, fr, H - ys - .6, H - ys + .2, 'y', '#202224', 40));
    for (let i = 1; i <= 4; i++) put(ringMesh(R, [fc[0], 0, fc[2]], fr * i / 4.6 - .9, fr * i / 4.6, H - ys, H - ys + .9, 'y', '#4a4e52', 40));
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 * i; const m = boxMesh(R, -fr, fr, -0.6, 0.6, -.7, .7, '#4a4e52'); const p = m.attributes.position.array, nn = m.attributes.normal.array;
      for (let j = 0; j < p.length; j += 3) { const x = p[j], z = p[j + 2]; p[j] = fc[0] + x * Math.cos(a) - z * Math.sin(a); p[j + 2] = fc[2] + x * Math.sin(a) + z * Math.cos(a); p[j + 1] += H - ys + .4;
        const nx = nn[j], nz = nn[j + 2]; nn[j] = nx * Math.cos(a) - nz * Math.sin(a); nn[j + 2] = nx * Math.sin(a) + nz * Math.cos(a); } ms.push(m); }
    // лицевой отсек
    box(0, 2, yb, yt, zr, zc, body); box(W - 2, W, yb, yt, zr, zc, body); box(2, W - 2, yt - 2, yt, zr, zc, body); box(2, W - 2, yb, yb + 2, zr, zc, body);
    box(2, W - 2, yb, ys + 2, zr - 2, zr, body); box(2, W - 2, H - ys - 2, yt, zr - 2, zr, body);   // уступы между отсеками
    box(-.1, 0, yb, yt, zr - .6, zr + .6, '#1c1e20'); box(W, W + .1, yb, yt, zr - .6, zr + .6, '#1c1e20');               // стык отсеков
    // крышки: верхняя с пультом, нижняя; пазы колонок
    cu = box(0, W, split + .3, yt, zc, D, '#3e4145'); cl = box(0, W, yb, split - .3, zc, D - .5, '#3e4145');
    for (const fx of [.23, .77]) { on(box(W * fx - .5, W * fx + .5, split + 1, yt - 1, D, D + .15, '#202224'), cu); on(box(W * fx - .5, W * fx + .5, yb + 1, split - 1, D - .5, D - .35, '#202224'), cl); }
    // боковины: решётка внизу сзади, табличка
    for (const x of [0, W]) { slots(x, D * .08, D * .45, H * .07, H * .31, 5, 9, .5, .62); }
    on(box(W, W + .25, H * .46, H * .66, D * .13, D * .4, '#55595d'), ms[1]);
    // пульт — по рисунку 4: по центру, верх ≈ 0,035 В
    const kw = Math.min(W * .45, 76), kh = kw * 1.4, pad = [];
    keypadL(R, W / 2 - kw / 2, H - H * .035, kw, kh, D, pad, { bezel: '#26292c', recess: 1, raise: 2 });
    pad.forEach((m, i) => { m.part = i ? 'Пульт:' + i : 'Пульт'; ms.push(m); });
  } else {
    // ---- рисунок 5: металл ----
    t = 1.5; const fd = Math.min(24, D * .1);                                                // лицевые крышки заходят на бок на fd
    yb = Math.max(H * .03, (H - v.В1) / 2 + v.d * 1.1); yt = H - Math.max(H * .055, (H - v.В1) / 2 + v.d * 1.3); zc = D - fd;
    split = yt - (yt - yb) * (W > 300 ? .44 : .5);
    box(0, W, 0, H, 0, t, steel);                                                             // задняя плита с фланцами
    for (const x of hx) { const r = v.d / 2; box(x - r, x + r, hy[1] - r * .2, hy[1] + r * 1.6, -.05, t + .05, '#101112'); }   // «замочные» прорези сверху
    for (const x of hx) put(ringMesh(R, [x, hy[0], 0], 0, v.d / 2, -.05, t + .05, 'z', '#101112', 24));
    box(0, t, yb, yt, t, zc, steel); box(W - t, W, yb, yt, t, zc, steel);                       // боковины
    box(t, W - t, yb, yb + t, t, D, '#9a9ea2');                                                   // дно
    // скосы боковин над верхом (до фланца) — как на рисунке сбоку и фото
    for (const [a, b] of [[0, t], [W - t, W]]) put(prismX(R, [[t, yt], [D * .42, yt], [D * .16, H - 1], [t, H - 1]], a, b, steel));
    box(t, W - t, yt - t, yt, t, zc, '#aeb2b5');                                                  // верх (под вентиляторами)
    const nf = W > 300 ? 3 : 2, fr = Math.min((W - 2 * t) / nf * .42, (zc - t) * .38), fz = (t + zc) / 2;
    for (let i = 0; i < nf; i++) { const cx = t + (i + .5) * (W - 2 * t) / nf;
      put(ringMesh(R, [cx, 0, fz], 0, fr, yt - .2, yt + .4, 'y', '#202224', 40));
      for (let k = 1; k <= 5; k++) put(ringMesh(R, [cx, 0, fz], fr * k / 5.4 - .8, fr * k / 5.4, yt + .4, yt + 1.3, 'y', '#8d9296', 40));
      put(ringMesh(R, [cx, 0, fz], fr * .18, fr * .3, yt + .4, yt + 1.4, 'y', '#8d9296', 24)); }
    if (W >= 390) for (const x of [W * .2, W * .8]) { const rr = Math.min(22, W * .045);                        // рым-болты
      put(ringMesh(R, [x, yt + rr + 8, D * .55], rr * .55, rr, D * .55 - 3, D * .55 + 3, 'z', '#b8bcbf', 28));
      box(x - 4, x + 4, yt, yt + 9, D * .55 - 4, D * .55 + 4, '#b8bcbf'); }
    if (W >= 390) box(W * .38, W * .62, yt, yt + 1.2, zc * .78, zc * .95, '#b5b9bc');               // лючок сверху
    // лицевые крышки: заходят на бок; верхняя с пультом и логотипом, нижняя с полосами и табличкой
    cu = box(0, W, split + .4, yt, zc, D, dark); cl = box(0, W, yb, split - .4, zc, D, dark);
    const sx = W * .27, sw = Math.min(34, W * .14), th = 4, gp = 5, st = (a, b) => on(box(a, b, yb + 1, split - 1.2, D, D + .2, '#a9b6c0'), cl);
    st(sx - sw / 2, sx + sw / 2); st(sx - sw / 2 - gp - th, sx - sw / 2 - gp); st(sx + sw / 2 + gp, sx + sw / 2 + gp + th);
    // боковины: три решётки у лицевой стороны, большая внизу сзади, винты
    for (const x of [0, W]) {
      const g = (H - yb) / 390;
      for (const f of [.15, .37, .58]) slots(x, zc - D * .32, zc - D * .2, yt - (yt - yb) * (f + .08), yt - (yt - yb) * f, 3, 1, .5, .96);
      slots(x, D * .05, D * .44, yb + (yt - yb) * .04, yb + (yt - yb) * .34, Math.max(4, Math.round(D / 55)), Math.max(5, Math.round(7 * g)), .55, .85);
      for (let j = 0; j < 6; j++) for (const zz of [D * .06, zc - D * .06]) box(x - .3, x + .3, yb + (j + .5) * (yt - yb) / 6 - 1.5, yb + (j + .5) * (yt - yb) / 6 + 1.5, zz - 1.5, zz + 1.5, '#7c8185');
    }
    for (const fx of [.1, .9]) box(W * fx - 8, W * fx + 8, 0, yb, D - 22, D - 6, '#1b1c1e');            // ножки
    // пульт — по фото: тёмная рамка слева вверху
    const kw = 78, kh = 112, kx = W * .13 + (W - 240) * .1, pad = [];
    keypadL(R, kx, H - H * .19, kw, kh, D, pad, { bezel: '#2b2e31', recess: 1, raise: 1.5, key: '#4a4f54', green: '#4a4f54', red: '#9c3f42' });
    pad.forEach((m, i) => { m.part = i ? 'Пульт:' + i : 'Пульт'; ms.push(m); });
  }
  // внутренности: силовой модуль, плата управления, конденсаторы, шины, клеммник (видны, если снять крышки)
  const iz = t + 1, ix0 = t + W * .06, ix1 = W - t - W * .06, ZI = zc - 4;
  box(ix0, ix1, yb + (yt - yb) * .45, yt - t - (yt - yb) * .05, iz, iz + 18, '#3a3d40');
  box(ix0 + 4, ix1 - 4, yb + (yt - yb) * .5, yt - t - (yt - yb) * .08, iz + 22, iz + 23.6, '#2f6b3f');
  for (let i = 0; i < 5; i++) box(ix0 + 10 + i * (ix1 - ix0 - 20) / 5, ix0 + 18 + i * (ix1 - ix0 - 20) / 5, yb + (yt - yb) * .62, yb + (yt - yb) * .66, iz + 23.6, iz + 25, '#151618');
  const nc = W > 300 ? 4 : W > 200 ? 3 : 2, cr = Math.min(22, (ix1 - ix0) / nc / 2.6);
  for (let i = 0; i < nc; i++) put(diskMesh(R, ix0 + (i + .5) * (ix1 - ix0) / nc, yb + (yt - yb) * .32, cr, iz, Math.min(ZI, iz + cr * 4), '#2b3a5c', 32));
  const ty = yb + t + (yt - yb) * .06, tH = Math.min(30, (yt - yb) * .06), tz = Math.min(ZI, iz + 26);
  box(ix0, ix1, ty, ty + tH, iz, tz, '#3f9a52');
  for (let i = 0; i < 8; i++) { const cx = ix0 + (i + .5) * (ix1 - ix0) / 8, ww = Math.min(8, (ix1 - ix0) / 8 * .5);
    box(cx - ww / 2, cx + ww / 2, ty + tH, yb + (yt - yb) * .2, iz + 4, iz + 7, '#c27c4e');
    put(diskMesh(R, cx, ty + tH / 2, ww * .4, tz, tz + .6, '#b8bcc0', 16)); }
  // крепёжные отверстия (метаданные для окна 3D; у пластика — тёмные кружки на ушах плиты)
  for (const cx of hx) for (const cy of hy) { if (!metal) put(ringMesh(R, [cx, cy, 0], 0, v.d / 2, -.05, t + .05, 'z', '#101112', 24)); holes.push({ c: [cx, cy, 0], n: [0, 0, -1], d: v.d, h: t, both: true }); }
  ms.forEach(m => { m.keep = true; m.attributes.position.array = new Float32Array(m.attributes.position.array); m.attributes.normal.array = new Float32Array(m.attributes.normal.array); m.index.array = new Uint32Array(m.index.array); });
  return { meshes: ms, holes };
}
/* ---------- оси сцены: R (строки) из матрицы узла; точка STEP → сцена (мм) и обратно ---------- */
const Rof = M => [0, 1, 2].map(r => [0, 1, 2].map(c => M[c * 4 + r] / 0.001));
const toScene = (R, v) => R.map(row => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
const toStep = (R, v) => [0, 1, 2].map(c => R[0][c] * v[0] + R[1][c] * v[1] + R[2][c] * v[2]);
function sceneBox(m, R) {
  const p = m.attributes.position.array, a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9];
  for (let j = 0; j < p.length; j += 3) { const q = toScene(R, [p[j], p[j + 1], p[j + 2]]); for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], q[k]); b[k] = Math.max(b[k], q[k]); } }
  return { mn: a, mx: b };
}

/* ---------- пульт ESQ-770 как на фото каталога: чёрная панель, дисплей, белое кольцо-джойстик, белые кнопки, зелёная «Пуск», красная «Стоп».
   KEYPAD: x — от центра корпуса по ширине (мм), top — от верха корпуса (мм), w×h — размер пульта; старые детали пульта в этой области убираются.
   big — пульт малого корпуса 0,75–4 кВт (крупный, на всю верхнюю часть). Места взяты по нишам/защёлкам пульта в моделях и чертежам руководства. */
const KEYPAD = {
  'ESQ-770-2S-0.7-2.2kW': { x: [-35, 35], top: [12, 115], big: true },
  'ESQ-770-4t-0.7-4kw': { x: [-35, 35], top: [12, 115], big: true },
  'ESQ-770-4t-5_5kw': { auto: true }, 'ESQ-770-4t-7_5kw': { auto: true }, 'ESQ-770-2S-4kW': { auto: true },
  'ESQ-770-4t-11kw': { auto: true }, 'ESQ-770-2S-5.5kW': { auto: true },
  'ESQ-770-4t-15-18_5kw': { x: [11, 85], top: [18, 120] },
  'ESQ-770-4t-22-30kw': { x: [48, 122], top: [20, 126] },
  'ESQ-770-4t-37kw': { clips: true }, 'ESQ-770-4t-45-55kw': { clips: true }, 'ESQ-770-4t-75kw': { clips: true },
  'ESQ-770-4t-90-110kw': { clips: true }, 'ESQ-770-4t-200-250kw': { clips: true }, 'ESQ-770-4t-280-350kw': { clips: true },
  'ESQ-770-4t-132-185kw': { x: [95, 167], top: [77, 199] },
  // шкафы 400–560 и 630–710 кВт: в STEP пульта нет — по рис. 2-9 / 2-10 руководства, на левой двери вверху
  'ESQ-770-4T-400-500kW': { x: [-235, -161], top: [175, 297] }, 'ESQ-770-4T-630-710kW': { x: [-255, -181], top: [330, 452] },
  // ESQ F 770 IP54 0,75–37 кВт: в STEP только ниша пульта (≈89×109 мм); пульт — LED-пульт ESQ-770 по рис. 2-11 руководства
  // (рамка 79×128,2 мм, раскладка как на чертеже), по центру ниши
  // ESQ F 770 IP54 0,75–37 кВт: в STEP только ниша пульта (≈89×109 мм); пульт — как на фото изделия: чёрная панель, индикаторы,
  // два дисплея, ПРОГ / ВВОД, ромб ▲ S ▶ ▼, зелёная ПУСК, красная СТОП/СБРОС
  'ESQ_F770_IP54_4T_0.75-5.5kW': { win: true, ip54: true }, 'ESQ_F770_IP54_4T_7.5kW': { win: true, ip54: true },
  'ESQ_F770_IP54_4T_11-22kW': { win: true, ip54: true }, 'ESQ_F770_IP54_4T_30-37kW': { win: true, ip54: true },
  // 45–400 кВт: в STEP пульта нет — место по рис. 2-11 (45–110 кВт: по центру верхней крышки) и 2-12 (шкафы: на двери слева вверху);
  // fx — центр (доля ширины корпуса), fy — верх (доля высоты), fw — ширина пульта (доля ширины, не больше 78 мм)
  'ESQ_F770_IP54_4T_45-55kW': { frac: [0.5, 0.2, 0.17], ip54: true }, 'ESQ_F770_IP54_4T_75-110kW': { frac: [0.5, 0.2, 0.17], ip54: true },
  'ESQ_F770_IP54_4T_132-185kW': { frac: [0.22, 0.08, 0.12], ip54: true }, 'ESQ_F770_IP54_4T_200-250kW': { frac: [0.22, 0.08, 0.12], ip54: true },
  'ESQ_F770_IP54_4T_280-400kW': { frac: [0.2, 0.08, 0.1], ip54: true },
};
const KCOL = { frame: '#17191b', glass: '#0a0c0f', led: '#d8322c', white: '#eceeee', grey: '#9aa0a5', green: '#2f9a4a', red: '#cf2b2b', dark: '#3a3d40',
  bezel: '#26292d', knob: '#2b2e31', key: '#5b6166', teal: '#1f8a96' };
function boxMesh(R, x0, x1, y0, y1, z0, z1, color) {
  const P = [], N = [], I = [];
  const F = [[[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], [1, 0, 0]], [[x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0], [-1, 0, 0]],
    [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [0, 1, 0]], [[x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [0, -1, 0]],
    [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]]];
  for (const f of F) { const b = P.length / 3; for (let i = 0; i < 4; i++) { P.push(...toStep(R, f[i])); N.push(...toStep(R, f[4])); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  return { attributes: { position: { array: P }, normal: { array: N } }, index: { array: I }, color: lin(color), keep: true };
}
function diskMesh(R, cx, cy, r, z0, z1, color, seg = 40, ry = r) {
  const P = [], N = [], I = [], ang = i => 2 * Math.PI * i / seg;
  const top = P.length / 3; P.push(...toStep(R, [cx, cy, z1])); N.push(...toStep(R, [0, 0, 1]));
  for (let i = 0; i <= seg; i++) { P.push(...toStep(R, [cx + r * Math.cos(ang(i)), cy + ry * Math.sin(ang(i)), z1])); N.push(...toStep(R, [0, 0, 1])); }
  for (let i = 0; i < seg; i++) I.push(top, top + 1 + i, top + 2 + i);
  const side = P.length / 3;
  for (let i = 0; i <= seg; i++) { const c = Math.cos(ang(i)), s2 = Math.sin(ang(i)), n = toStep(R, [c, s2, 0]);
    P.push(...toStep(R, [cx + r * c, cy + ry * s2, z0]), ...toStep(R, [cx + r * c, cy + ry * s2, z1])); N.push(...n, ...n); }
  for (let i = 0; i < seg; i++) { const a = side + 2 * i; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  return { attributes: { position: { array: P }, normal: { array: N } }, index: { array: I }, color: lin(color), keep: true };
}
/* ---------- наклейка по поверхности: логотип и таблички ложатся на деталь под ними (изгиб панели GS9 и т. п.), выступают на доли мм
   и принадлежат этой детали — снимаются вместе с ней. add — меши наклейки, z0 — плоскость, на которой они построены ---------- */
function surfaceFn(R, meshes, x0, x1, y0, y1, z0) {               // высота поверхности (наибольшая, не выше z0 + 0,5) в точке x, y сцены
  const G = 48, gx = (x1 - x0) / G, gy = (y1 - y0) / G, grid = Array.from({ length: G * G }, () => []), tris = [];
  meshes.forEach(m => { if (m.drape || !m.index || !m.index.array.length) return; const p = m.attributes.position.array, I = m.index.array;
    const box = sceneBox(m, R); if (box.mx[0] < x0 || box.mn[0] > x1 || box.mx[1] < y0 || box.mn[1] > y1 || box.mn[2] > z0 + 0.5) return;
    for (let t = 0; t < I.length; t += 3) {
      const a = toScene(R, [p[3 * I[t]], p[3 * I[t] + 1], p[3 * I[t] + 2]]), b = toScene(R, [p[3 * I[t + 1]], p[3 * I[t + 1] + 1], p[3 * I[t + 1] + 2]]), c = toScene(R, [p[3 * I[t + 2]], p[3 * I[t + 2] + 1], p[3 * I[t + 2] + 2]]);
      const mnx = Math.min(a[0], b[0], c[0]), mxx = Math.max(a[0], b[0], c[0]), mny = Math.min(a[1], b[1], c[1]), mxy = Math.max(a[1], b[1], c[1]);
      if (mxx < x0 || mnx > x1 || mxy < y0 || mny > y1 || Math.min(a[2], b[2], c[2]) > z0 + 0.5) continue;
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n);
      if (!l || Math.abs(n[2]) < 0.05 * l) continue;                 // стенки вдоль луча
      const k = tris.push({ a, b, c, n: n.map(q => q / l * Math.sign(n[2])), m }) - 1;
      for (let i = Math.max(0, Math.floor((mnx - x0) / gx)); i <= Math.min(G - 1, Math.floor((mxx - x0) / gx)); i++)
        for (let j = Math.max(0, Math.floor((mny - y0) / gy)); j <= Math.min(G - 1, Math.floor((mxy - y0) / gy)); j++) grid[i * G + j].push(k);
    } });
  return (x, y) => { const i = Math.floor((x - x0) / gx), j = Math.floor((y - y0) / gy); if (!(i >= 0 && j >= 0 && i < G && j < G)) return null; let best = null;
    for (const k of grid[i * G + j]) { const { a, b, c } = tris[k], d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]); if (!d) continue;
      const l1 = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d, l2 = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d, l3 = 1 - l1 - l2;
      if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue; const z = l1 * a[2] + l2 * b[2] + l3 * c[2];
      if (z <= z0 + 0.5 && (!best || z > best.z)) best = { z, t: tris[k] }; }
    return best; };
}
function drape(R, meshes, add, z0) {
  const sc = add.flatMap(m => { const p = m.attributes.position.array, o = []; for (let j = 0; j < p.length; j += 3) o.push(toScene(R, [p[j], p[j + 1], p[j + 2]])); return [o]; });
  const all = sc.flat(), x0 = Math.min(...all.map(v => v[0])) - 1, x1 = Math.max(...all.map(v => v[0])) + 1, y0 = Math.min(...all.map(v => v[1])) - 1, y1 = Math.max(...all.map(v => v[1])) + 1;
  const surf = surfaceFn(R, meshes, x0, x1, y0, y1, z0);
  const span = Math.max(x1 - x0, y1 - y0), maxE = Math.max(1.2, span / 60), votes = new Map();
  add.forEach((m, mi) => {
    let V = sc[mi], N = []; const n0 = m.attributes.normal ? m.attributes.normal.array : null;
    for (let j = 0; j < V.length; j++) N.push(n0 ? toScene(R, [n0[3 * j], n0[3 * j + 1], n0[3 * j + 2]]) : [0, 0, 1]);
    let I = Array.from(m.index.array);
    for (let pass = 0; pass < 6; pass++) {                          // мелкие треугольники — чтобы лечь по изгибу
      const out = [], mid = new Map(); let split = false;
      const md = (i, j) => { const key = i < j ? i + ',' + j : j + ',' + i; if (!mid.has(key)) { mid.set(key, V.length); V.push(V[i].map((q, k) => (q + V[j][k]) / 2)); N.push(N[i]); } return mid.get(key); };
      for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t], I[t + 1], I[t + 2]], e = (i, j) => Math.hypot(V[i][0] - V[j][0], V[i][1] - V[j][1]);
        if (Math.max(e(a, b), e(b, c), e(c, a)) > maxE && Math.abs(N[a][2]) > 0.5) { const ab = md(a, b), bc = md(b, c), ca = md(c, a); out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca); split = true; }
        else out.push(a, b, c); }
      I = out; if (!split) break;
    }
    const P = [], NN = [];
    V.forEach((v, j) => { const h = surf(v[0], v[1]); let z = v[2], n = N[j];
      if (h) { z = h.z + (m.part === 'Логотип:подложка' ? 0.3 : m.part === 'Логотип' && add.some(q => q.part === 'Логотип:подложка') ? 0.6 : 0.12) + Math.max(0, v[2] - z0 + 0.5) * 0.25; if (Math.abs(n[2]) > 0.5 && !(m.part === 'Логотип:подложка' && h.t.n[2] < 0.9)) n = h.t.n; votes.set(h.t.m, (votes.get(h.t.m) || 0) + 1); }
      P.push(...toStep(R, [v[0], v[1], z])); NN.push(...toStep(R, n)); });
    m.attributes = { position: { array: P }, normal: { array: NN } }; m.index = { array: I }; m.drape = true;
  });
  const on = [...votes].sort((a, b) => b[1] - a[1])[0];
  add.forEach(m => { m.on = on ? on[0] : null; });
}
/* ---------- надписи на пульте (русские): контуры букв шрифта Liberation Sans → плоские треугольники над поверхностью.
   cx, cy — центр надписи в сцене (мм), h — высота прописной буквы, z — плоскость; несколько строк — через \n ---------- */
let FONT = null;
function textMesh(R, str, cx, cy, h, z, color, o = {}) {
  if (!FONT) { const b = fs.readFileSync(path.join(ROOT, 'assets', 'fonts', 'LiberationSans-Regular.ttf')); FONT = require('opentype.js').parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
  const earcut = require('earcut').default || require('earcut');
  const P = [], N = [], I = [], up = toStep(R, [0, 0, 1]), size = h / 0.73, lines = String(str).split('\n'), lh = h * 1.45;
  if ('▲▼▶◀'.includes(str)) {                                    // стрелки — треугольником (в шрифте их нет)
    const T = { '▲': [[-.6, -.5], [.6, -.5], [0, .5]], '▼': [[-.6, .5], [0, -.5], [.6, .5]], '▶': [[-.5, -.6], [.5, 0], [-.5, .6]], '◀': [[.5, -.6], [.5, .6], [-.5, 0]] }[str];
    T.forEach(q => { P.push(...toStep(R, [cx + q[0] * h, cy + q[1] * h, z])); N.push(...up); });
    I.push(0, 1, 2);
    return { attributes: { position: { array: P }, normal: { array: N } }, index: { array: I }, color: lin(color), keep: true };
  }
  lines.forEach((ln, li) => {
    const w = FONT.getAdvanceWidth(ln, size), x0 = cx - (o.align === 'l' ? 0 : w / 2), base = cy - h / 2 - (li - (lines.length - 1) / 2) * lh;
    const path_ = FONT.getPath(ln, 0, 0, size), rings = []; let cur = null, last = [0, 0];
    const pt = (x, y) => { cur.push([x0 + x, base - y]); last = [x, y]; };
    for (const c of path_.commands) {
      if (c.type === 'M') { cur = []; rings.push(cur); pt(c.x, c.y); }
      else if (c.type === 'L') pt(c.x, c.y);
      else if (c.type === 'Q') { const [ax, ay] = last; for (let t = 1; t <= 4; t++) { const u = t / 4, v = 1 - u; pt(v * v * ax + 2 * v * u * c.x1 + u * u * c.x, v * v * ay + 2 * v * u * c.y1 + u * u * c.y); } }
      else if (c.type === 'C') { const [ax, ay] = last; for (let t = 1; t <= 5; t++) { const u = t / 5, v = 1 - u; pt(v * v * v * ax + 3 * v * v * u * c.x1 + 3 * v * u * u * c.x2 + u * u * u * c.x, v * v * v * ay + 3 * v * v * u * c.y1 + 3 * v * u * u * c.y2 + u * u * u * c.y); } }
    }
    const area = r => r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
    const inside = (p, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
    rings.forEach(r => { while (r.length > 1 && Math.hypot(r[0][0] - r[r.length - 1][0], r[0][1] - r[r.length - 1][1]) < 1e-6) r.pop(); });   // замыкающая точка = первой
    const rs = rings.filter(r => r.length > 2), A = rs.map(area), sgn = Math.sign(A.reduce((a, v, i) => Math.abs(v) > Math.abs(a) ? v : a, 0));
    const outer = rs.map((r, i) => Math.sign(A[i]) === sgn);
    rs.forEach((r, i) => {
      if (!outer[i]) return;
      const holes = rs.filter((h2, j) => !outer[j] && inside(h2[0], r)), flat = [], hi = [];
      r.forEach(p => flat.push(p[0], p[1]));
      holes.forEach(h2 => { hi.push(flat.length / 2); h2.forEach(p => flat.push(p[0], p[1])); });
      const tri = earcut(flat, hi, 2), b = P.length / 3;
      for (let k = 0; k < flat.length; k += 2) { P.push(...toStep(R, [flat[k], flat[k + 1], z])); N.push(...up); }
      tri.forEach(t => I.push(b + t));
    });
  });
  return { attributes: { position: { array: P }, normal: { array: N } }, index: { array: I }, color: lin(color), keep: true };
}
/* Пульт ESQ F 770 IP54 0,75–37 кВт. Размер — по габаритному чертежу руководства (рис. «0.7–37 кВт», в масштабе корпуса 230×370):
   ≈ 80×118 мм, верх ≈ 82 мм от верха корпуса — там же верх ниши в STEP. Раскладка — LED-пульт ESQ-770 (рис. 2-11, рамка 79×128,2 мм):
   координаты ниже — мм от левого верхнего угла рамки рис. 2-11, пересчитываются в размер LEDK. */
const LEDK = { w: 80, h: 118 };
function ledKeypad(R, x0, yTop, zf, add) {
  const kx = LEDK.w / 79, ky = LEDK.h / 128.2, X = x => x0 + x * kx, Y = y => yTop - y * ky, Z0 = zf - 6, Z1 = zf + 2, Zf = Z1 + 0.8;
  const box = (a, b, c, d, z0, z1, col) => add.push(boxMesh(R, X(a), X(b), Y(d), Y(c), z0, z1, col));
  box(0, 79, 0, 128.2, Z0, Z1, KCOL.bezel);                                  // рамка
  box(2.6, 76.4, 20.4, 124.7, Z1, Zf, KCOL.frame);                                 // чёрное поле с кнопками
  box(24, 55, 7, 9, Z1, Z1 + 3, KCOL.bezel); box(24, 26, 7, 20.4, Z1, Z1 + 3, KCOL.bezel); box(53, 55, 7, 20.4, Z1, Z1 + 3, KCOL.bezel);   // скоба сверху
  [18.8, 31.9, 46.3, 59.4].forEach((x, i) => add.push(diskMesh(R, X(x), Y(31.7), 0.9 * kx, Zf, Zf + 0.3, i ? KCOL.white : KCOL.led, 16)));   // индикаторы
  for (const [y0, y1] of [[41.3, 53.5], [60.4, 72.6]]) {                           // два дисплея «50.00»
    box(20.1, 58.1, y0, y1, Zf, Zf + 0.3, KCOL.glass);
    for (let d = 0; d < 4; d++) box(23 + d * 8.6, 29.6 + d * 8.6, y0 + 2.5, y1 - 2.5, Zf + 0.3, Zf + 0.5, KCOL.led);
  }
  add.push(diskMesh(R, X(39.5), Y(95.6), 9.6 * ky, Zf, Zf + 2.2, KCOL.knob), diskMesh(R, X(39.5), Y(99.5), 2.6 * ky, Zf + 2.2, Zf + 2.6, KCOL.grey));   // ручка
  const bw = 11.3, bh = 7, btn = (cx, cy, col) => box(cx - bw / 2, cx + bw / 2, cy - bh / 2, cy + bh / 2, Zf, Zf + 1.2, col);
  btn(17.5, 88.7, KCOL.key); btn(60.7, 88.7, KCOL.key); btn(17.5, 101.3, KCOL.key); btn(60.7, 101.3, KCOL.key);   // ПРОГ, ВВОД, S, >>
  btn(17.5, 113.4, KCOL.teal); btn(32.7, 113.4, KCOL.key); btn(46.7, 113.4, KCOL.key); btn(60.7, 113.4, KCOL.red);   // ПУСК, ▲, ▼, СТОП/СБРОС
  const lab = (t, x, y, hh = 1.7) => add.push(textMesh(R, t, X(x), Y(y), hh * ky, Zf + 1.6, KCOL.white));
  lab('ПРОГ', 17.5, 88.7); lab('ВВОД', 60.7, 88.7); lab('МФ', 17.5, 101.3); lab('СДВИГ', 60.7, 101.3, 1.4);
  lab('ПУСК', 17.5, 113.4); lab('▲', 32.7, 113.4, 2.2); lab('▼', 46.7, 113.4, 2.2); lab('СТОП\nСБРОС', 60.7, 113.4, 1.25);
  [['ПУСК', 18.8], ['МЕСТ', 31.9], ['РЕВ', 46.3], ['ОШИБ', 59.4]].forEach(([t, x]) => add.push(textMesh(R, t, X(x), Y(36.2), 1.3 * ky, Zf + 0.3, KCOL.grey)));   // индикаторы
}
/* пульт ESQ F 770 IP54 — по фото изделия: доли ширины / высоты панели от левого верхнего угла */
const IP54K = { w: 78, h: 128 };
function ip54Keypad(R, x0, yTop, zf, add, k = 1) {               // k — масштаб (крупные корпуса по чертежу)
  const W = IP54K.w * k, H = IP54K.h * k, u = f => x0 + f * W, v = f => yTop - f * H, Z1 = zf + 1.2, Zk = Z1 + 1.4;
  const box = (a, b, c, d, z0, z1, col) => add.push(boxMesh(R, u(a), u(b), v(d), v(c), z0, z1, col));
  box(0, 1, 0, 1, zf - 1, Z1, '#141518');                                                   // чёрная панель
  const txt = (t, x, y, h, col = '#d9dcde', z = Z1) => add.push(textMesh(R, t, u(x), v(y), h * k, z + 0.05, col));
  [['ПРОГ/НАСТР', .17], ['ВПЕР/НАЗАД', .39], ['МЕСТ/ДИСТ', .61], ['АВАРИЯ', .83]].forEach(([t, x]) => { txt(t, x, .1, 1.25); add.push(diskMesh(R, u(x), v(.145), .7 * k, Z1, Z1 + .2, '#8a8f93', 12)); });
  for (const [a, b] of [[.21, .395], [.415, .6]]) {                                        // два дисплея в рамках
    box(.17, .79, a, b, Z1, Z1 + .15, '#6a6f74'); box(.185, .775, a + .012, b - .012, Z1 + .15, Z1 + .3, '#050607');
    if (a < .3) add.push(textMesh(R, '50.00', u(.48), v((a + b) / 2), (b - a) * H * .55, Z1 + .35, '#e0362e'));   // «50.00»
  }
  [['Гц', .13], ['об/мин', .3], ['А', .48], ['%', .65], ['В', .83]].forEach(([t, x]) => txt(t, x, .635, 1.3));
  const key = '#2e3135', rk = (cx, cy, w, h, col) => box(cx - w / 2, cx + w / 2, cy - h / 2, cy + h / 2, Z1, Zk, col);
  rk(.15, .705, .2, .085, key); rk(.85, .705, .2, .085, key);                                 // ПРОГ, ВВОД
  rk(.15, .845, .2, .085, '#2f9a4a'); rk(.85, .845, .2, .085, '#cf2b2b');                     // ПУСК, СТОП/СБРОС
  const d = (cx, cy) => add.push(diskMesh(R, u(cx), v(cy), W * .085, Z1, Zk, key, 28));
  d(.5, .7); d(.5, .885); d(.36, .79); d(.64, .79);                                           // ▲ ▼ S ▶
  const lab = (t, x, y, h) => add.push(textMesh(R, t, u(x), v(y), h * k, Zk + 0.1, '#ffffff'));
  lab('ПРОГ', .15, .705, 1.9); lab('ВВОД', .85, .705, 1.9); lab('ПУСК', .15, .845, 1.9); lab('СТОП\nСБРОС', .85, .845, 1.5);
  lab('▲', .5, .7, 3); lab('▼', .5, .885, 3); lab('S', .36, .79, 2.6); lab('▶', .64, .79, 3);
}
/* табличка «ВНИМАНИЕ» (как на фото): рамка, треугольник, строки текста */
function warnLabel(R, cx, cy, w, h, z, add, bg = null, fg = '#e8eaeb') {
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2, t = Math.max(0.35, w * 0.012);
  if (bg) add.push(boxMesh(R, x0, x1, y0, y1, z - 0.2, z + 0.1, bg));
  const zz = z + 0.15;
  add.push(boxMesh(R, x0, x1, y1 - t, y1, z, zz, fg), boxMesh(R, x0, x1, y0, y0 + t, z, zz, fg), boxMesh(R, x0, x0 + t, y0, y1, z, zz, fg), boxMesh(R, x1 - t, x1, y0, y1, z, zz, fg));
  add.push(textMesh(R, '▲', x0 + w * 0.1, y1 - h * 0.18, Math.min(h * 0.17, w * 0.08), zz, fg), textMesh(R, 'ВНИМАНИЕ', cx + w * 0.08, y1 - h * 0.17, Math.min(h * 0.15, w * 0.075), zz, fg));
  for (let i = 0; i < 5; i++) { const yy = y1 - h * (0.38 + i * 0.12); add.push(boxMesh(R, x0 + w * 0.07, x1 - w * (i === 4 ? 0.45 : 0.07), yy - h * 0.025, yy + h * 0.025, z, zz, fg)); }
  add.forEach(m => { if (!m.part) m.part = 'Табличка'; });
}
/* пульт ESQ-230 — как на фото каталога: чёрное поле, дисплей «50.00», ручка; кнопки 2×4: ПРОГ ▲ >> ПУСК / ВПР-НЗД ▼ ВВОД СТОП.
   Место — плёнка пульта из STEP (деталь …SF001), колпачки кнопок (…SG001) убираются; столбцы и ряды — по тактовым кнопкам. */
function keypad230(name, meshes, M) {
  if (!/^ESQ-230/.test(name)) return;
  const R = Rof(M), bx = meshes.map(m => sceneBox(m, R)), fi = meshes.findIndex(m => /SF001/.test(m.name || ''));
  if (fi < 0) { console.log('  плёнка пульта 230 не найдена', name); return; }
  const P = bx[fi], X0 = P.mn[0], X1 = P.mx[0], Y0 = P.mn[1], Y1 = P.mx[1], W = X1 - X0, H = Y1 - Y0, zf = P.mx[2];
  for (let i = meshes.length - 1; i >= 0; i--) if (/SF001|SG001/.test(meshes[i].name || '')) meshes.splice(i, 1);
  meshes.forEach(m => { if (/SN004/.test(m.name || '')) { m.color = lin('#2b2e31'); m.keep = true; } });   // ручка
  const u = f => X0 + f * W, v = f => Y1 - f * H, Z1 = zf + 0.4, Zk = Z1 + 1.6, add = [];
  add.push(boxMesh(R, X0 - 1, X1 + 1, Y0 - 1, Y1 + 1, zf - 1, Z1, '#151618'));                                 // чёрное поле
  add.push(boxMesh(R, u(.04), u(.58), v(.38), v(.07), Z1, Z1 + .3, '#050607'), textMesh(R, '50.00', u(.31), v(.225), H * .17, Z1 + .35, '#e0362e'));
  [['А', .63], ['В', .68], ['Гц', .74]].forEach(([t, x]) => add.push(textMesh(R, t, u(x), v(.1), H * .045, Z1 + .05, '#c9ccce')));
  const cols = [.15, .38, .61, .84], rows = [.57, .82], kw = W * .15, kh = H * .16;
  const keys = [['ПРОГ', '▲', '>>', 'ПУСК'], ['ВПР\nНЗД', '▼', 'ВВОД', 'СТОП']];
  rows.forEach((ry, r) => cols.forEach((cx, c) => {
    const t = keys[r][c], col = t === 'ПУСК' ? '#2f9a4a' : t === 'СТОП' ? '#d12f2a' : '#eceeee', tc = col === '#eceeee' ? '#1d1f22' : '#ffffff';
    add.push(boxMesh(R, u(cx) - kw / 2, u(cx) + kw / 2, v(ry) - kh / 2, v(ry) + kh / 2, Z1, Zk, col));
    add.push(textMesh(R, t, u(cx), v(ry), H * (t.length > 4 ? .045 : /[▲▼]/.test(t) ? .085 : .06), Zk + .1, tc));
  }));
  add.forEach((m, i) => { m.part = i ? 'Пульт:' + i : 'Пульт'; }); meshes.push(...add);
}
/* пульт ESQ-GS9 — как на фото каталога: чёрная рамка с серо-зелёным LCD, ниже бежево-коричневое поле: ВЫХОД / МЕНЮ,
   чёрный круг навигации, зелёная ПУСК, красная СТОП. Место — плёнка пульта из STEP (деталь «6000-…» ≈72×96 мм). */
/* ---------- пульт и клеммник GS7 — как на фото каталога: под дисплеем шесть кнопок 3×2 (ПРОГ/ВВОД, ▲, ПУСК / ВЫХОД, ▼, СТОП),
   оранжевые, ПУСК — зелёная, СТОП — красная; внизу под крышкой — зелёный клеммник цепей управления с винтами.
   Место — лицевая плата пульта (деталь 92×117 мм) и дисплей (92×71 мм) из STEP; колпачки кнопок STEP (12×12 мм) убираются. ---------- */
function keypadGS7(name, meshes, M) {
  if (!/^ESQ-GS7/.test(name)) return;
  const R = Rof(M); let bx = meshes.map(m => sceneBox(m, R)); const sz = b => b.mx.map((v, k) => v - b.mn[k]);
  const fi = bx.findIndex(b => { const d = sz(b); return d[0] > 85 && d[0] < 100 && d[1] > 108 && d[1] < 126 && d[2] > 8 && d[2] < 22; });
  const li = bx.findIndex(b => { const d = sz(b); return d[0] > 85 && d[0] < 100 && d[1] > 62 && d[1] < 80 && d[2] < 8; });
  if (fi < 0 || li < 0) { console.log('  пульт GS7 не найден', name); return; }
  const F = bx[fi], L = bx[li];
  for (let i = meshes.length - 1; i >= 0; i--) { const d = sz(bx[i]); if (d[0] < 14 && d[1] < 14 && bx[i].mn[0] >= F.mn[0] - 1 && bx[i].mx[0] <= F.mx[0] + 1 && bx[i].mn[1] >= F.mn[1] - 1 && bx[i].mx[1] <= F.mx[1] + 1) { meshes.splice(i, 1); bx.splice(i, 1); } }
  const X0 = F.mn[0], W = F.mx[0] - X0, Yt = L.mn[1], Yb = F.mn[1], H = Yt - Yb, zf = Math.max(F.mx[2], L.mx[2]), add = [];
  add.push(boxMesh(R, X0 + W * .04, X0 + W * .96, Yb + H * .04, Yt - 0.5, zf - 0.6, zf + 0.25, '#141518'));        // чёрное поле кнопок
  const Z1 = zf + 0.25, r = Math.min(W * .085, H * .2);
  const keys = [[.2, .3, '#e8892b', 'ПРОГ\nВВОД', .55], [.5, .3, '#e8892b', '▲', 1], [.8, .3, '#2f9a4a', 'ПУСК', .6],
                [.2, .72, '#e8892b', 'ВЫХОД', .52], [.5, .72, '#e8892b', '▼', 1], [.8, .72, '#cf2b2b', 'СТОП', .6]];
  for (const [fx, fy, col, lab, k] of keys) { const cx = X0 + fx * W, cy = Yt - fy * H;
    add.push(diskMesh(R, cx, cy, r, Z1, Z1 + 1.6, col, 32), textMesh(R, lab, cx, cy, r * (lab.length > 1 ? 0.42 : 0.7) * k * (lab.length > 1 ? 1.6 : 1), Z1 + 1.65, '#ffffff')); }
  add.forEach((m, i) => { m.part = i ? 'Пульт:' + i : 'Пульт'; }); meshes.push(...add);
  // клеммник — как на фото: внизу лицевой крышки, в тёмной нише над её нижним краем (в STEP корпус ниже крышки не продолжается)
  const lo = [0, 1, 2].map(k => Math.min(...bx.map(b => b.mn[k]))), hi = [0, 1, 2].map(k => Math.max(...bx.map(b => b.mx[k]))), BW = hi[0] - lo[0];
  const cover = bx.filter(b => sz(b)[0] > 0.8 * BW && sz(b)[1] > 0.5 * (hi[1] - lo[1])).sort((a, b) => b.mx[2] - a.mx[2])[0];
  if (!cover) { console.log('  место клеммника GS7 не найдено', name); return; }
  const x0 = lo[0] + BW * .12, x1 = hi[0] - BW * .12;
  // низ лицевой стороны: снизу вверх — первая высота, где поверхность спереди близко к лицу крышки (у крупных корпусов в габарит входят шины снизу)
  const sf = surfaceFn(R, meshes.filter(m => !m.keep), x0, x1, cover.mn[1], cover.mn[1] + 0.4 * (cover.mx[1] - cover.mn[1]), cover.mx[2] + 1);
  const sm = surfaceFn(R, meshes.filter(m => !m.keep), x0, x1, Yb - 30, Yb - 2, cover.mx[2] + 1), zs = [.15, .3, .7, .85].map(f => sm(x0 + (x1 - x0) * f, Yb - 15)).filter(Boolean).map(h => h.z);
  const zface = zs.length ? Math.min(...zs) : cover.mx[2];                  // лицо крышки под пультом
  let yf = cover.mn[1]; for (let y = cover.mn[1]; y < cover.mn[1] + 0.4 * (cover.mx[1] - cover.mn[1]); y += 1) { let ok = 0; for (const f of [.2, .5, .8]) { const h = sf(x0 + (x1 - x0) * f, y); if (h && h.z > zface - 8) ok++; } if (ok === 3) { yf = y; break; } }
  // ниша под нижним краем крышки (малый корпус, между двумя винтами): ровное дно на 35–70 мм глубже лица — клеммник ставится в неё
  const sn = surfaceFn(R, meshes.filter(m => !m.keep), lo[0], hi[0], lo[1], yf, cover.mx[2] + 1), cxm = (lo[0] + hi[0]) / 2;
  const dep = (x, y) => { const h = sn(x, y); return h ? zface - h.z : 1e9; };
  const rows = []; for (let y = Math.floor(yf) - 1; y > lo[1]; y -= 0.5) { const d = [.3, .4, .5, .6, .7].map(f => dep(lo[0] + BW * f, y)); const m = d.reduce((a, b) => a + b) / 5;
    rows.push({ y, ok: d.every(v => v > 35 && v < 70 && Math.abs(v - m) < 1.5), m }); }
  let nb = null; for (let k = 0; k < rows.length; k++) if (rows[k].ok) { let e = k; while (e + 1 < rows.length && rows[e + 1].ok && Math.abs(rows[e + 1].m - rows[k].m) < 1.5) e++;
    if (rows[k].y - rows[e].y >= 6) { nb = { yt: rows[k].y, yb: rows[e].y, d: rows[k].m }; break; } k = e; }
  if (nb) {
    const ym = (nb.yt + nb.yb) / 2, fl = d => Math.abs(d - nb.d) < 2;
    let nx0 = cxm, nx1 = cxm; while (nx0 > lo[0] && fl(dep(nx0 - 0.5, ym))) nx0 -= 0.5; while (nx1 < hi[0] && fl(dep(nx1 + 0.5, ym))) nx1 += 0.5;
    let ny1 = nb.yt; while (ny1 < yf && (fl(dep(cxm, ny1 + 0.5)) || dep(cxm, ny1 + 0.5) > 100)) ny1 += 0.5;   // над дном — сквозная щель, клеммник её закрывает
    const zb = zface - nb.d, a0 = nx0 + 1.5, a1 = nx1 - 1.5, b0 = nb.yb + 0.8, b1 = Math.min(ny1, b0 + 15), hh = b1 - b0, dz = Math.min(11, nb.d - 30);
    const n = Math.max(8, Math.round((a1 - a0) / 5.08 / 2)), gap = (a1 - a0) * .04, gw = (a1 - a0 - gap) / 2, tb = [];
    for (let g = 0; g < 2; g++) { const a = a0 + g * (gw + gap), pitch = gw / n;
      tb.push(boxMesh(R, a, a + gw, b0, b1, zb, zb + dz * .55, '#2f8f4a'), boxMesh(R, a, a + gw, b0 + hh * .45, b1, zb + dz * .55, zb + dz, '#2f8f4a'));
      for (let i = 0; i < n; i++) { const cx = a + pitch * (i + .5);
        tb.push(diskMesh(R, cx, b0 + hh * .72, pitch * .32, zb + dz, zb + dz + .4, '#b8bcc0', 16),
                boxMesh(R, cx - pitch * .3, cx + pitch * .3, b0 + hh * .08, b0 + hh * .36, zb + dz * .55, zb + dz * .55 + .3, '#101112')); } }
    if (process.env.VERBOSE) console.log('  клеммник GS7 в нише', [a0, a1, b0, b1, nb.d].map(Math.round).join(' '));
    tb.forEach(m => { m.part = 'Клеммник'; }); meshes.push(...tb); return;
  }
  const y0 = yf + 5, y1 = y0 + 13, yl = y1 + 9;   // yl — верх полосы с подписями
  if (yl > Yb - 4) { console.log('  клеммник GS7 не помещается под пультом', name); return; }
  const surf = surfaceFn(R, meshes.filter(m => !m.keep), x0 - 3, x1 + 3, y0 - 3, yl + 1, cover.mx[2] + 1);
  let zc = -1e9; for (let i = 0; i <= 10; i++) for (const y of [y0, (y0 + yl) / 2, yl]) { const h = surf(x0 + (x1 - x0) * i / 10, y); if (h) zc = Math.max(zc, h.z); }
  if (zc < -1e8) { console.log('  поверхность под клеммником GS7 не найдена', name); return; }
  const tb = [];
  tb.push(boxMesh(R, x0 - 3, x1 + 3, y0 - 3, yl + 1, zc - 0.4, zc + 0.3, '#17191b'));                                  // тёмная ниша
  const hh = y1 - y0, dz = 7, zb = zc + 0.3, n = Math.max(8, Math.round((x1 - x0) / 5.08 / 2)), gap = (x1 - x0) * .04, gw = (x1 - x0 - gap) / 2;
  for (let g = 0; g < 2; g++) { const a = x0 + g * (gw + gap), pitch = gw / n;
    tb.push(boxMesh(R, a, a + gw, y0, y1, zb, zb + dz * .55, '#2f8f4a'), boxMesh(R, a, a + gw, y0 + hh * .45, y1, zb + dz * .55, zb + dz, '#2f8f4a'));   // ступенчатый корпус
    for (let i = 0; i < n; i++) { const cx = a + pitch * (i + .5);
      tb.push(diskMesh(R, cx, y0 + hh * .72, pitch * .32, zb + dz, zb + dz + .4, '#b8bcc0', 16),                     // винт
              boxMesh(R, cx - pitch * .3, cx + pitch * .3, y0 + hh * .08, y0 + hh * .36, zb + dz * .55, zb + dz * .55 + .3, '#101112'),   // ввод провода
              diskMesh(R, cx, y1 + 3.2, pitch * .28, zb, zb + .15, '#d9dcde', 12)); }                                       // номер клеммы (кружок)
  }
  const lab = (t, f) => tb.push(textMesh(R, t, x0 + (x1 - x0) * f, y1 + 6.6, 1.5, zb + .05, '#d9dcde'));
  lab('Старт Стоп Сброс Общий', .2); lab('Выход 4–20 мА', .47); lab('Программир. реле', .7); lab('Реле аварии', .9);
  if (process.env.VERBOSE) console.log('  клеммник GS7', [x0, x1, y0, yl, zc].map(Math.round).join(' '));
  tb.forEach(m => { m.part = 'Клеммник'; }); meshes.push(...tb);
}
function keypadGS9(name, meshes, M) {
  if (!/^ESQ-GS9_/.test(name)) return;
  const R = Rof(M), bx = meshes.map(m => sceneBox(m, R));
  const fi = meshes.findIndex((m, i) => { const d = [0, 1].map(k => bx[i].mx[k] - bx[i].mn[k]); return /^6000-/.test(m.name || '') && d[0] > 65 && d[0] < 80 && d[1] > 88 && d[1] < 105; });
  if (fi < 0) { console.log('  плёнка пульта GS9 не найдена', name); return; }
  const P = bx[fi], X0 = P.mn[0], X1 = P.mx[0], Y0 = P.mn[1], Y1 = P.mx[1], W = X1 - X0, H = Y1 - Y0, zf = P.mx[2];
  const filmRef = meshes[fi], inner = [];                                         // корпус, плата, кнопки и дисплей пульта из STEP — снимаются вместе с ним
  for (let i = meshes.length - 1; i >= 0; i--) { const b = bx[i];
    if (i !== fi && b.mn[0] >= X0 - 3 && b.mx[0] <= X1 + 3 && b.mn[1] >= Y0 - 3 && b.mx[1] <= Y1 + 3 && b.mn[2] > zf - 30) inner.push(meshes.splice(i, 1)[0]); }
  const film = meshes.splice(meshes.indexOf(filmRef), 1)[0];
  const u = f => X0 + f * W, v = f => Y1 - f * H, Z1 = zf + 0.3, Zk = Z1 + 1.4, add = [];
  const box = (a, b, c, d, z0, z1, col) => add.push(boxMesh(R, u(a), u(b), v(d), v(c), z0, z1, col));
  film.color = lin('#c3aa82'); film.keep = true; add.push(film);             // бежево-коричневое поле кнопок — сама плёнка STEP: контур точно по нише
  box(0, 1, 0, .5, zf - 0.5, Z1 + .2, '#1a1b1d');                               // рамка дисплея
  box(.13, .87, .07, .43, Z1 + .2, Z1 + .4, '#9fa996');                         // LCD
  add.push(textMesh(R, '0.0 А', u(.5), v(.2), H * .07, Z1 + .45, '#2a2f2a'), textMesh(R, 'ГОТОВ', u(.5), v(.33), H * .035, Z1 + .45, '#2a2f2a'));
  const rk = (cx, cy, w, h, col) => box(cx - w / 2, cx + w / 2, cy - h / 2, cy + h / 2, Z1, Zk, col);
  rk(.17, .68, .22, .075, '#2b2d30'); rk(.83, .68, .22, .075, '#2b2d30');      // ВЫХОД, МЕНЮ
  rk(.17, .9, .2, .075, '#2f9a4a'); rk(.83, .9, .2, .075, '#cf2b2b');        // ПУСК, СТОП
  add.push(diskMesh(R, u(.5), v(.795), W * .2, Z1, Zk, '#151618', 40), diskMesh(R, u(.5), v(.795), W * .075, Zk, Zk + .4, '#4a4e53', 28));   // навигация
  const t = (s_, x, y, h, col = '#ffffff', z = Zk + .45) => add.push(textMesh(R, s_, u(x), v(y), h, z, col));
  t('▲', .5, .795 - .085, H * .03); t('▼', .5, .795 + .085, H * .03); t('◀', .5 - .125, .795, H * .03); t('▶', .5 + .125, .795, H * .03);
  t('ВЫХОД', .17, .68, H * .028, '#ffffff', Zk + .1); t('МЕНЮ', .83, .68, H * .028, '#ffffff', Zk + .1); t('ПУСК', .17, .9, H * .03, '#ffffff', Zk + .1); t('СТОП', .83, .9, H * .03, '#ffffff', Zk + .1);
  add.push(...inner); add.forEach((m, i) => { m.part = i ? 'Пульт:' + i : 'Пульт'; }); meshes.push(...add);
}
/* пульт ESQ F 790 — как на фото каталога: чёрная панель, дисплей «50.00», индикаторы, кнопки ВЫХОД/МЕНЮ, ▲, ВВОД/ДАННЫЕ,
   зелёная ПУСК, ▼, красная СТОП/СБРОС; у большого пульта (LED16-D, 60×102 мм) ниже — потенциометр. Место — плёнка из STEP (…F000000100/200). */
function keypad790(name, meshes, M) {
  if (!/^ESQ_F790/.test(name)) return;
  const R = Rof(M), bx = meshes.map(m => sceneBox(m, R)), fi = meshes.findIndex(m => /^RM25\d\dF00000010/.test(m.name || ''));
  if (fi < 0) { console.log('  плёнка пульта F790 не найдена', name); return; }
  const P = bx[fi], X0 = P.mn[0], X1 = P.mx[0], Y0 = P.mn[1], Y1 = P.mx[1], W = X1 - X0, H = Y1 - Y0, zf = P.mx[2], big = H > 1.3 * W;
  for (let i = meshes.length - 1; i >= 0; i--) { const b = bx[i];                  // плёнка и колпачки кнопок, торчащие сквозь неё
    if (/^RM25\d\dF000000[12]0/.test(meshes[i].name || '') || (b.mx[2] > zf - 0.1 && b.mn[0] >= X0 - 1 && b.mx[0] <= X1 + 1 && b.mn[1] >= Y0 - 1 && b.mx[1] <= Y1 + 1)) meshes.splice(i, 1); }
  const u = f => X0 + f * W, v = f => Y1 - f * H, Z1 = zf + 0.4, Zk = Z1 + 1.3, add = [];
  const box = (a, b, c, d, z0, z1, col) => add.push(boxMesh(R, u(a), u(b), v(d), v(c), z0, z1, col));
  box(0, 1, 0, 1, zf - 0.5, Z1, '#151618');
  const L = big ? { d: [.04, .2], i: .25, r: [.4, .58] } : { d: [.04, .33], i: .42, r: [.6, .84] };
  box(.08, .92, L.d[0], L.d[1], Z1, Z1 + .3, '#050607');
  add.push(textMesh(R, '50.00', u(.5), v((L.d[0] + L.d[1]) / 2), (L.d[1] - L.d[0]) * H * .6, Z1 + .35, '#e0362e'));
  [['РЕЖ', .1], ['АВАР', .26], ['А', .42], ['Гц', .58], ['ВПЕР', .74], ['РЕВ', .9]].forEach(([t, x]) => {
    add.push(diskMesh(R, u(x), v(L.i - .035 * (big ? .5 : 1)), W * .012, Z1, Z1 + .2, '#3c4044', 10), textMesh(R, t, u(x), v(L.i + .02), H * (big ? .018 : .035), Z1 + .05, '#c9ccce')); });
  const kw = W * .26, kh = H * (big ? .1 : .17), key = '#8e959b';
  const keys = [[['ВЫХОД\nМЕНЮ', key], ['▲', key], ['ВВОД\nДАННЫЕ', key]], [['ПУСК', '#35a845'], ['▼', key], ['СТОП\nСБРОС', '#d6312b']]];
  keys.forEach((row, r) => row.forEach(([t, col], c) => {
    const cx = u([.17, .5, .83][c]), cy = v(L.r[r]);
    add.push(boxMesh(R, cx - kw / 2, cx + kw / 2, cy - kh / 2, cy + kh / 2, Z1, Zk, col));
    add.push(textMesh(R, t, cx, cy, /[▲▼]/.test(t) ? kh * .45 : t.includes('\n') ? kh * .2 : kh * .3, Zk + .1, '#ffffff'));
  }));
  if (big) add.push(diskMesh(R, u(.5), v(.8), W * .17, Z1, Zk + 2, '#2b2e31', 40), diskMesh(R, u(.5), v(.8 - .06), W * .02, Zk + 2, Zk + 2.3, '#c9ccce', 12));   // потенциометр
  add.forEach((m, i) => { m.part = i ? 'Пульт:' + i : 'Пульт'; }); meshes.push(...add);
}
/* пульт ESQ F 190s — как на фото каталога: кнопки ПРОГ, ПК (справа — ручка потенциометра) / зелёная ПУСК, >>, красная СТОП/СБРОС;
   дисплей «50.00». Место — чёрная плата кнопок из STEP (≈65×33 мм) и окно индикатора (≈37×14 мм). */
function keypad190(name, meshes, M) {
  if (!/^ESQ_F190s/.test(name)) return;
  { const R0 = Rof(M), b0 = meshes.map(m => sceneBox(m, R0)), xl = Math.min(...b0.map(b => b.mn[0])), xh = Math.max(...b0.map(b => b.mx[0]));   // белая пустая табличка на боку — убрать
    for (let i = meshes.length - 1; i >= 0; i--) { const c = meshes[i].color, b = b0[i];
      if (c && Math.min(...c) > 0.9 && b.mx[0] - b.mn[0] < 1 && (b.mn[0] < xl + 2 || b.mx[0] > xh - 2) && b.mx[1] - b.mn[1] > 15) meshes.splice(i, 1); } }
  const R = Rof(M), bx = meshes.map(m => sceneBox(m, R)), dk = c => c && Math.max(...c) < 0.12;
  const zmax = Math.max(...bx.map(b => b.mx[2])), sz = b => [0, 1].map(k => b.mx[k] - b.mn[k]);
  const ki = bx.findIndex((b, i) => { const d = sz(b); return dk(meshes[i].color) && d[0] > 58 && d[0] < 70 && d[1] > 30 && d[1] < 40 && b.mx[2] > zmax - 20; });
  if (ki < 0) { console.log('  плата кнопок F190s не найдена', name); return; }
  const P = bx[ki], X0 = P.mn[0], X1 = P.mx[0], Y0 = P.mn[1], Y1 = P.mx[1], W = X1 - X0, H = Y1 - Y0;
  const u = f => X0 + f * W, v = f => Y1 - f * H;
  const cov = bx.filter(b => b.mn[0] < u(.4) && b.mx[0] > u(.6) && b.mn[1] < v(.6) && b.mx[1] > v(.4));   // крышка поверх платы (F190s 5,5–15 кВт)
  const fi = bx.findIndex((b, i) => i !== ki && dk(meshes[i].color) && b.mx[2] - b.mn[2] < 1 && b.mn[0] <= X0 + 1 && b.mx[0] >= X1 - 1 && b.mn[1] <= Y0 + 1 && b.mx[1] >= Y1 - 1);   // плёнка пульта заподлицо с крышкой
  const film = fi >= 0 && bx[fi].mx[2] < P.mx[2] && bx[fi].mx[2] > P.mx[2] - 5 ? bx[fi] : null;
  const zf = film ? film.mx[2] + 0.05 : Math.max(P.mx[2], ...cov.map(b => b.mx[2])) + 0.2, Zk = zf + (film ? 0.9 : 1.4), add = [];
  if (film) { meshes.splice(ki, 1); bx.splice(ki, 1); if (process.env.VERBOSE) console.log('  пульт F190s по плёнке', name, 'было выше на', (P.mx[2] - film.mx[2]).toFixed(1), 'мм'); }   // рамка кнопок из STEP выступала из плёнки
  add.push(boxMesh(R, X0, X1, Y0, Y1, zf - 0.4, zf, '#141517'));
  const keys = [[['ПРОГ', '#2c2f33'], ['ПК', '#2c2f33'], null], [['ПУСК', '#2f9a4a'], ['>>', '#2c2f33'], ['СТОП\nСБРОС', '#d12f2a']]];
  keys.forEach((row, r) => row.forEach((k, c) => { if (!k) return;
    const cx = u([.17, .5, .83][c]), cy = v([.28, .74][r]), kw = W * .27, kh = H * .34;
    add.push(boxMesh(R, cx - kw / 2, cx + kw / 2, cy - kh / 2, cy + kh / 2, zf, Zk, k[1]), textMesh(R, k[0], cx, cy, k[0].includes('\n') ? kh * .2 : kh * .3, Zk + .1, '#ffffff')); }));
  meshes.forEach((m, i) => { const d = sz(bx[i]); if (/^DWQ/.test(m.name || '') || (d[0] > 12 && d[0] < 18 && d[1] > 12 && d[1] < 18 && bx[i].mn[0] > X0 + .6 * W && bx[i].mn[1] > Y0 + .3 * H && bx[i].mx[1] < Y1 + 4 && bx[i].mx[2] > zf)) { m.color = lin('#2b2e31'); m.keep = true; } });   // ручка
  { const kn = meshes.map((m, i) => i).filter(i => meshes[i].keep && meshes[i].color && Math.abs(meshes[i].color[0] - lin('#2b2e31')[0]) < 1e-4 && bx[i].mn[0] > X0 + .5 * W);   // ручка — по центру пустого места в ряду кнопок, не выше 4,5 мм над плёнкой
    if (kn.length) { const k0 = Math.min(...kn.map(i => bx[i].mn[0])), k1 = Math.max(...kn.map(i => bx[i].mx[0])), j0 = Math.min(...kn.map(i => bx[i].mn[1])), j1 = Math.max(...kn.map(i => bx[i].mx[1])), kz = Math.max(...kn.map(i => bx[i].mx[2]));
      const d = [u(.83) - (k0 + k1) / 2, v(.28) - (j0 + j1) / 2, Math.min(0, zf + 4.5 - kz)], o = toStep(R, [0, 0, 0]), ds = toStep(R, d).map((q, k) => q - o[k]);
      kn.forEach(i => { const pa = meshes[i].attributes.position.array; for (let q = 0; q < pa.length; q += 3) { pa[q] += ds[0]; pa[q + 1] += ds[1]; pa[q + 2] += ds[2]; } });
      if (process.env.VERBOSE) console.log('  ручка F190s сдвинута', name, d.map(q => q.toFixed(1)).join(','), kn.map(i => meshes[i].name + ' ' + bx[i].mx[2].toFixed(1)).join(' | '), 'zf', zf.toFixed(1)); } }
  const li = bx.findIndex((b, i) => { const d = sz(b); return d[0] > 34 && d[0] < 39 && d[1] > 12 && d[1] < 16 && b.mn[1] > Y1 - 2; });   // окно индикатора
  if (li >= 0) { const L = bx[li], z = Math.max(L.mx[2], zf - 0.4) + 0.2;
    add.push(boxMesh(R, L.mn[0], L.mx[0], L.mn[1], L.mx[1], z - 0.3, z, '#050607'), textMesh(R, '50.00', (L.mn[0] + L.mx[0]) / 2, (L.mn[1] + L.mx[1]) / 2, (L.mx[1] - L.mn[1]) * .6, z + .05, '#e0362e')); }
  add.forEach((m, i) => { m.part = i ? 'Пульт:' + i : 'Пульт'; }); meshes.push(...add);
}
const nicheOf = (bx, hi) => bx.filter(b => b.mx[2] > hi[2] - 25 && b.mx[0] - b.mn[0] > 80 && b.mx[0] - b.mn[0] < 95 && b.mx[1] - b.mn[1] > 100 && b.mx[1] - b.mn[1] < 115);
function keypad(name, meshes, M) {
  const cfg = KEYPAD[name]; if (!cfg) return;
  const R = Rof(M), bx = meshes.map(m => sceneBox(m, R));
  const lo = [0, 1, 2].map(k => Math.min(...bx.map(b => b.mn[k]))), hi = [0, 1, 2].map(k => Math.max(...bx.map(b => b.mx[k])));
  const cx = (lo[0] + hi[0]) / 2, S = hi.map((v, k) => v - lo[k]);
  let X0, X1, Y0, Y1;                                           // прямоугольник пульта в сцене (мм)
  if (cfg.auto) {                                               // старый пульт: мелкие детали спереди
    const kp = bx.filter(b => b.mx[2] > hi[2] - 40 && b.mx[0] - b.mn[0] < 0.6 * S[0] && b.mx[1] - b.mn[1] < 0.5 * S[1] && b.mx[0] - b.mn[0] > 50 && b.mx[1] - b.mn[1] > 70);
    if (!kp.length) { console.log('  пульт не найден', name); return; }
    X0 = Math.min(...kp.map(b => b.mn[0])); X1 = Math.max(...kp.map(b => b.mx[0])); Y0 = Math.min(...kp.map(b => b.mn[1])); Y1 = Math.max(...kp.map(b => b.mx[1]));
  } else if (cfg.clips) {                                       // защёлки держателя пульта (пара деталей 9×18 мм слева)
    const cl = bx.filter((b, i) => { const t = meshes[i].index.array.length / 3, d = [0, 1].map(k => b.mx[k] - b.mn[k]);
      return t >= 150 && t <= 180 && d[0] < 12 && d[1] > 14 && d[1] < 22 && b.mx[2] > hi[2] - 12; });
    if (cl.length < 2) { console.log('  защёлки пульта не найдены', name); return; }
    const xl = Math.min(...cl.map(b => b.mn[0])), ya = Math.min(...cl.map(b => b.mn[1])), yb = Math.max(...cl.map(b => b.mx[1]));
    X0 = xl - 2; X1 = X0 + 72; Y0 = ya - 12; Y1 = yb + 12;
  } else if (cfg.win || (cfg.frac && nicheOf(bx, hi).length)) {   // ниша пульта: плоская деталь спереди ≈ 89×109 мм (у шкафов F770 — по центру двери)
    const wn = nicheOf(bx, hi);
    if (!wn.length) { console.log('  ниша пульта не найдена', name); return; }
    if (cfg.frac && process.env.VERBOSE) console.log('  пульт в нише', name, wn.map(b => b.mn.map(q => q.toFixed(0)) + ' / ' + b.mx.map(q => q.toFixed(0))).join(' ; '));
    X0 = Math.min(...wn.map(b => b.mn[0])) + 2; X1 = Math.max(...wn.map(b => b.mx[0])) - 2; Y0 = Math.min(...wn.map(b => b.mn[1])) + 2; Y1 = Math.max(...wn.map(b => b.mx[1])) - 2;
    if (cfg.led) { const xc = (X0 + X1) / 2; Y1 += 2; X0 = xc - LEDK.w / 2; X1 = xc + LEDK.w / 2; Y0 = Y1 - LEDK.h; }   // верх пульта — по верху ниши (как на чертеже)
    if (cfg.ip54) {                                             // ширина — как на фото: около 0,36 ширины лицевой стороны (не больше 78 мм)
      const big = bx.filter(b => [0, 1].every(k => b.mx[k] - b.mn[k] >= 0.5 * S[k])), fw = Math.max(...big.map(b => b.mx[0])) - Math.min(...big.map(b => b.mn[0]));
      const kw = Math.min(IP54K.w, 0.36 * fw), xc = (X0 + X1) / 2; Y1 += 4 - (IP54K.w - kw) * 0.6; X0 = xc - kw / 2; X1 = xc + kw / 2; Y0 = Y1 - kw * IP54K.h / IP54K.w; }
  } else if (cfg.frac) {                                       // по долям корпуса (крупные детали — без рым-болтов и вводов)
    const big = bx.filter(b => [0, 1].every(k => b.mx[k] - b.mn[k] >= 0.5 * S[k]));
    const blo = [0, 1].map(k => Math.min(...big.map(b => b.mn[k]))), bhi = [0, 1].map(k => Math.max(...big.map(b => b.mx[k])));
    const [fx, fy, fw] = cfg.frac, w = Math.min(IP54K.w, fw * (bhi[0] - blo[0])), h = w * IP54K.h / IP54K.w, xc = blo[0] + fx * (bhi[0] - blo[0]);
    X0 = xc - w / 2; X1 = xc + w / 2; Y1 = bhi[1] - fy * (bhi[1] - blo[1]); Y0 = Y1 - h;
  } else { X0 = cx + cfg.x[0]; X1 = cx + cfg.x[1]; Y1 = hi[1] - cfg.top[0]; Y0 = hi[1] - cfg.top[1]; }
  // убрать старые детали пульта внутри прямоугольника (спереди)
  const inside = b => b.mn[0] >= X0 - 3 && b.mx[0] <= X1 + 3 && b.mn[1] >= Y0 - 3 && b.mx[1] <= Y1 + 3 && b.mn[2] > hi[2] - 45;
  for (let i = meshes.length - 1; i >= 0; i--) if (meshes.length > 1 && inside(bx[i])) { meshes.splice(i, 1); bx.splice(i, 1); }
  let bez = null;
  if (cfg.clips) {                                              // вырез под держатель пульта в крышке шире пульта — найти (глубокие точки, связные с пультом), пульт по центру, вырез — чёрная рамка
    const g = 1, ex = 30, surf = surfaceFn(R, meshes, X0 - ex, X1 + ex, Y0 - ex, Y1 + ex, hi[2] + 1), nx = Math.round((X1 - X0 + 2 * ex) / g), ny = Math.round((Y1 - Y0 + 2 * ex) / g);
    const deep = new Uint8Array(nx * ny); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const q = surf(X0 - ex + i * g, Y0 - ex + j * g); deep[i * ny + j] = !q || q.z < hi[2] - 4 ? 1 : 0; }
    const seen = new Uint8Array(nx * ny), st = []; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const x = X0 - ex + i * g, y = Y0 - ex + j * g; if (deep[i * ny + j] && x > X0 && x < X1 && y > Y0 && y < Y1) { seen[i * ny + j] = 1; st.push(i * ny + j); } }
    const r = [X0, Y0, X1, Y1]; while (st.length) { const c = st.pop(), i = (c / ny) | 0, j = c % ny, x = X0 - ex + i * g, y = Y0 - ex + j * g; r[0] = Math.min(r[0], x); r[1] = Math.min(r[1], y); r[2] = Math.max(r[2], x); r[3] = Math.max(r[3], y);
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= ny) continue; const k = a * ny + b; if (deep[k] && !seen[k]) { seen[k] = 1; st.push(k); } } }
    if (r[2] - r[0] < X1 - X0 + 2 * ex - 2 && r[3] - r[1] < Y1 - Y0 + 2 * ex - 2 && (r[0] < X0 - 1 || r[2] > X1 + 1 || r[1] < Y0 - 1 || r[3] > Y1 + 1)) {   // вырез найден и не «утёк» за края
      bez = [r[0] - 1.5, r[1] - 1.5, r[2] + 1.5, r[3] + 1.5]; const dx = (bez[0] + bez[2]) / 2 - (X0 + X1) / 2, dy = (bez[1] + bez[3]) / 2 - (Y0 + Y1) / 2; X0 += dx; X1 += dx; Y0 += dy; Y1 += dy;
      if (process.env.VERBOSE) console.log('  вырез под пульт', name, bez.map(v => v.toFixed(1)).join(','), 'пульт сдвинут', dx.toFixed(1), dy.toFixed(1));
    }
  }
  const over = bx.filter(b => b.mn[0] < X1 && b.mx[0] > X0 && b.mn[1] < Y1 && b.mx[1] > Y0);
  const zf = over.length ? Math.max(...over.map(b => b.mx[2])) : hi[2];
  const w = X1 - X0, h = Y1 - Y0, u = v => X0 + v * w, v_ = t => Y1 - t * h, Z0 = zf - 6, Z1 = zf + (cfg.big ? 1.5 : 2.5);
  const add = [];
  if (cfg.ip54) { ip54Keypad(R, X0, Y1, zf, add, (X1 - X0) / IP54K.w); add.forEach((m, i) => { m.part = i ? 'Пульт:' + i : 'Пульт'; }); meshes.push(...add); return; }
  if (cfg.led) { ledKeypad(R, X0, Y1, zf, add); add.forEach((m, i) => { m.part = i ? 'Пульт:' + i : 'Пульт'; }); meshes.push(...add); return; }
  add.push(boxMesh(R, X0, X1, Y0, Y1, Z0, Z1, KCOL.frame));
  if (bez) add.push(boxMesh(R, bez[0], bez[2], bez[1], bez[3], Z0, Z1 - 0.6, KCOL.frame));   // закрывает вырез держателя
  const gl = cfg.big ? [0.08, 0.92, 0.04, 0.46] : [0.1, 0.9, 0.1, 0.42];          // дисплей
  add.push(boxMesh(R, u(gl[0]), u(gl[1]), v_(gl[3]), v_(gl[2]), Z1, Z1 + 0.4, KCOL.glass));
  add.push(textMesh(R, '50.00', u(0.5), v_((gl[2] + gl[3]) / 2), (gl[3] - gl[2]) * h * 0.28, Z1 + 0.45, KCOL.led));   // «50.00»
  const wy = cfg.big ? 0.66 : 0.72, rr = 0.2 * w;                               // кольцо-джойстик; ниже кнопок нет — как на фото
  add.push(diskMesh(R, u(0.5), v_(wy), rr, Z1, Z1 + 1.6, KCOL.white), diskMesh(R, u(0.5), v_(wy), rr * 0.48, Z1 + 1.6, Z1 + 2.4, KCOL.grey));
  const bw = 0.15 * w, bh = 0.065 * h;
  const btn = (cxr, cyr, col) => add.push(boxMesh(R, u(cxr) - bw / 2, u(cxr) + bw / 2, v_(cyr) - bh / 2, v_(cyr) + bh / 2, Z1, Z1 + 1.4, col));
  btn(0.14, wy - 0.07, KCOL.white); btn(0.86, wy - 0.07, KCOL.white); btn(0.14, wy + 0.08, KCOL.green); btn(0.86, wy + 0.08, KCOL.red);
  const th = bh * 0.32, lab = (t, cxr, cyr, col, k = 1) => add.push(textMesh(R, t, u(cxr), v_(cyr), th * k, Z1 + 1.8, col));   // надписи на кнопках — по-русски
  lab('ПРОГ', 0.14, wy - 0.07, KCOL.frame); lab('ВВОД', 0.86, wy - 0.07, KCOL.frame); lab('ПУСК', 0.14, wy + 0.08, KCOL.white); lab('СТОП\nСБРОС', 0.86, wy + 0.08, KCOL.white, 0.62);
  add.forEach((m, i) => { m.part = i ? 'Пульт:' + i : 'Пульт'; }); meshes.push(...add);
}

/* ---------- логотип ESQ (новый: «ESQ» бирюзовый с оранжевой планкой, «ЭЛКОМ STANDARD OF QUALITY») — tools/nv/esq_logo.svg.
   Контуры SVG (fill-rule evenodd) → треугольники: чётная вложенность — контур, нечётная — отверстие. ---------- */
let LOGO_SVG = null;
function logoRings() {
  if (LOGO_SVG) return LOGO_SVG;
  const svg = fs.readFileSync(path.join(__dirname, 'esq_logo.svg'), 'utf8'), vb = svg.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number);
  const out = [];
  for (const [, fill, d] of svg.matchAll(/<path[^>]*fill="([^"]+)"[^>]*\sd="([^"]+)"/g)) {
    const rings = []; let cur = null, last = [0, 0];
    const tok = d.match(/[MLCZ]|-?[\d.]+/g); let i = 0, cmd = '';
    const num = () => +tok[i++];
    while (i < tok.length) {
      if (/[MLCZ]/.test(tok[i])) cmd = tok[i++];
      if (cmd === 'M') { cur = []; rings.push(cur); last = [num(), num()]; cur.push(last); cmd = 'L'; }
      else if (cmd === 'L') { last = [num(), num()]; cur.push(last); }
      else if (cmd === 'C') { const [ax, ay] = last, x1 = num(), y1 = num(), x2 = num(), y2 = num(), x = num(), y = num();
        for (let t = 1; t <= 4; t++) { const u = t / 4, v = 1 - u; cur.push([v * v * v * ax + 3 * v * v * u * x1 + 3 * v * u * u * x2 + u * u * u * x, v * v * v * ay + 3 * v * v * u * y1 + 3 * v * u * u * y2 + u * u * u * y]); }
        last = [x, y]; }
      else if (cmd === 'Z') { cmd = ''; }
      else i++;
    }
    out.push({ fill, rings: rings.filter(r => r.length > 2) });
  }
  return (LOGO_SVG = { w: vb[2], h: vb[3], paths: out });
}
function logoMeshes(R, cx, cy, w, z, light) {                   // light — светлые буквы (на тёмной плашке)                           // cx, cy — центр логотипа в сцене (мм), w — ширина
  const earcut = require('earcut').default || require('earcut');
  const L = logoRings(), k = w / L.w, up = toStep(R, [0, 0, 1]);
  const inside = (p, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  return L.paths.map(({ fill, rings }) => {
    const P = [], N = [], I = [];
    const depth = rings.map((r, i) => rings.filter((q, j) => j !== i && inside(r[0], q)).length);
    rings.forEach((r, i) => {
      if (depth[i] % 2) return;
      const holes = rings.filter((q, j) => depth[j] === depth[i] + 1 && inside(q[0], r)), flat = [], hi = [];
      r.forEach(p => flat.push(p[0], p[1]));
      holes.forEach(h => { hi.push(flat.length / 2); h.forEach(p => flat.push(p[0], p[1])); });
      const tri = earcut(flat, hi, 2), b = P.length / 3;
      for (let q = 0; q < flat.length; q += 2) { P.push(...toStep(R, [cx + (flat[q] - L.w / 2) * k, cy - (flat[q + 1] - L.h / 2) * k, z])); N.push(...up); }
      tri.forEach(t => I.push(b + t));
    });
    return { attributes: { position: { array: P }, normal: { array: N } }, index: { array: I }, color: lin(light && fill.toUpperCase() === '#125F72' ? '#e8eef0' : fill), keep: true, part: 'Логотип' };
  });
}
/* где логотип на фото каталога: x, y — центр (доля ширины слева / высоты сверху лицевой стороны корпуса), w — ширина (доля ширины);
   badge — подложка (цвет), как на фото; старый логотип из STEP (детали ESQ-LOGO) убирается, новый — на его место */
const LOGO = [
  [/^ESQ-230_4T_18/, { x: 0.115, y: 0.1, w: 0.15, badge: '#1d8597', light: true, sq: true }],   // по рисунку 4 и фото: бирюзовая плашка слева вверху
  [/^ESQ-230_4T_(30|45|75|110|132|200)/, { x: 0.86, y: 0.2, w: 0.11, tint: '#2a9cb3' }],               // по фото: справа вверху
  [/^ESQ-230/, { x: 0.68, y: 0.6, w: 0.24 }],
  [/^ESQ-770-(2S-0\.7|4t-0\.7)/, { x: 0.5, y: 0.655, w: 0.2 }],
  [/^ESQ-770-4T-400/, { x: 0.74, y: 0.13, w: 0.11 }],                                // рис. 2-9: на правой двери вверху
  [/^ESQ-770-4T-630/, { x: 0.27, y: 0.09, w: 0.09, more: [{ x: 0.75, y: 0.09 }] }],     // рис. 2-10: на обеих дверях     // малый корпус с крупным пультом — под пультом
  [/^ESQ-770/, { x: 0.2, y: 0.12, w: 0.2 }],
  [/^ESQ_F790/, { x: 0.62, y: 0.4, w: 0.17, light: true, plate: /^RM25\d\dJ000000300/, kpc: 0.5 }],   // все F790 одинаково: овал по центру под пультом, ширина — доля пульта; овальная плашка STEP убирается
  [/^ESQ_F190s/, { kp: 0.42, badge: '#f2f2f0' }],   // все F190s одинаково: под пультом, левый край по пульту, между пультом и клеммами   // на месте логотипа STEP, если он есть; ширина — своя
  [/^ESQ-GS7_(90|250|400|500)/, { x: 0.5, y: 0.17, w: 0.1, kpc: 0.62, kpf: 1.8, kph: 7 }],   // крупные: на скосе держателя пульта мешают винты — по центру под держателем, на ровной панели
  [/^ESQ-GS7/, { x: 0.5, y: 0.17, w: 0.1 }],
  [/^ESQ-GS9_/, { x: 0.5, y: 0.185, w: 0.17, on: '#d9cdae', py: 0.1, pw: 0.3 }],   // вверху по центру бежевой панели (on — цвет панели, py/pw — доли панели)
  [/^ESQ_F770_IP54/, { old: true, x: 0.5, y: 0.14, w: 0.2, overKp: true }],          // старый логотип STEP заменяется; где его нет — над пультом по центру
];
/* таблички «ВНИМАНИЕ» по фото: x, y — центр (доли), w, h — доли ширины и высоты лицевой стороны; bg — подложка, fg — рамка и текст */
const LABEL = [
  [/^ESQ-GS9_/, { x: 0.5, y: 0.72, w: 0.2, h: 0.075, bg: '#d6a43a', fg: '#3b2a12', flat: true }],   // жёлтая табличка под пультом
  [/^ESQ-770-4T-400/, { x: 0.2, y: 0.77, w: 0.17, h: 0.06 }],
  [/^ESQ-770-4T-630/, [{ x: 0.27, y: 0.52, w: 0.12, h: 0.045 }, { x: 0.73, y: 0.52, w: 0.12, h: 0.045 }]],
  [/^ESQ-230_4T_18/, { x: 0.5, y: 0.85, w: 0.36, ar: 0.55, bg: '#f1f1ef', fg: '#2a2b2d' }],   // фото: внизу по центру
  [/^ESQ-230_4T_(30|45|75|110|132|200)/, { x: 0.72, y: 0.86, w: 0.22, ar: 0.72, bg: '#f1f1ef', fg: '#2a2b2d' }],   // фото: справа внизу
  [/^ESQ-230/, { x: 0.3, y: 0.6, w: 0.42, h: 0.085, bg: '#f1f1ef', fg: '#2a2b2d' }],
  [/^ESQ_F770_IP54_4T_(0\.75|7\.5|11|30)/, { x: 0.47, y: 0.8, w: 0.32, h: 0.1, below: true }],   // below — посередине между пультом и низом лицевой стороны, как на фото
];
function logos(name, meshes, M) {
  if (process.env.NOLOGO === '1') return;                                   // отладка: без логотипа (видно, что под ним в STEP)
  const rule = (LOGO.find(([re]) => re.test(name)) || [])[1]; if (!rule) return;
  const R = Rof(M);
  let bx = meshes.map(m => sceneBox(m, R)), old = null;
  for (let i = meshes.length - 1; i >= 0; i--) if (/LOGO/i.test(meshes[i].name || '')) {      // старый логотип
    const b = bx[i]; old = old ? { mn: old.mn.map((v, k) => Math.min(v, b.mn[k])), mx: old.mx.map((v, k) => Math.max(v, b.mx[k])) } : b;
    meshes.splice(i, 1); bx.splice(i, 1);
  }
  const lo = [0, 1, 2].map(k => Math.min(...bx.map(b => b.mn[k]))), hi = [0, 1, 2].map(k => Math.max(...bx.map(b => b.mx[k]))), S = hi.map((v, k) => v - lo[k]);
  const big = bx.filter(b => [0, 1].every(k => b.mx[k] - b.mn[k] >= 0.5 * S[k]));
  const blo = [0, 1].map(k => Math.min(...big.map(b => b.mn[k]))), bhi = [0, 1].map(k => Math.max(...big.map(b => b.mx[k])));
  let cx, cy, w, pan = null;
  if (rule.on) { const c = lin(rule.on); let best = 0; meshes.forEach((m, i) => { const b = bx[i], a = (b.mx[0] - b.mn[0]) * (b.mx[1] - b.mn[1]); if (m.color && m.color.every((q, k) => Math.abs(q - c[k]) < 1e-3) && a > best) { best = a; pan = b; } }); }
  const pi = rule.plate ? meshes.findIndex(m => rule.plate.test(m.name || '')) : -1;
  if (old) { cx = (old.mn[0] + old.mx[0]) / 2; cy = (old.mn[1] + old.mx[1]) / 2; w = rule.keepW ? rule.w * (bhi[0] - blo[0]) : (old.mx[0] - old.mn[0]) * 1.05; }
  else if (pi >= 0) { const b = bx[pi]; cx = (b.mn[0] + b.mx[0]) / 2; cy = (b.mn[1] + b.mx[1]) / 2; w = (b.mx[0] - b.mn[0]) * 0.95; }
  else if (rule.old && rule.x == null) return;
  else if (pan) { w = rule.pw * (pan.mx[0] - pan.mn[0]); cx = (pan.mn[0] + pan.mx[0]) / 2; cy = pan.mx[1] - rule.py * (pan.mx[1] - pan.mn[1]); }   // по лицевой панели
  else { w = rule.w * (bhi[0] - blo[0]); cx = blo[0] + rule.x * (bhi[0] - blo[0]); cy = bhi[1] - rule.y * (bhi[1] - blo[1]); }
  if (rule.overKp) {                                                // логотип STEP на месте пульта (шкафы F770: пульт в нише по центру двери) — по центру между верхом двери и пультом
    const kb = bx.filter((b, i) => /^Пульт/.test(meshes[i].part || ''));
    if (kb.length) { const k0 = Math.min(...kb.map(b => b.mn[0])), k1 = Math.max(...kb.map(b => b.mx[0])), ky1 = Math.max(...kb.map(b => b.mx[1])), hh = w * logoRings().h / logoRings().w;
      if (cx + w / 2 > k0 && cx - w / 2 < k1 && cy - hh / 2 < ky1 + 10) { cx = (k0 + k1) / 2; cy = (ky1 + bhi[1]) / 2; if (process.env.VERBOSE) console.log('  логотип над пультом', name, cy.toFixed(1)); } }
  }
  let badgeWH = null;
  if (rule.kp) {                                                    // по пульту: ширина подложки — доля пульта, верх — под пультом, низ — не на клеммах
    const kb = bx.filter((b, i) => /^Пульт/.test(meshes[i].part || ''));
    if (kb.length) {
      const k0 = Math.min(...kb.map(b => b.mn[0])), k1 = Math.max(...kb.map(b => b.mx[0])); let ky = Math.min(...kb.map(b => b.mn[1])); const kz = Math.min(...kb.map(b => b.mn[2])), r = logoRings().h / logoRings().w, gap = 2.5;
      bx.forEach(b => { if (b.mn[0] <= k0 + 5 && b.mx[0] >= k1 - 5 && b.mx[0] - b.mn[0] < 0.9 * S[0] && b.mx[2] >= kz - 3 && b.mn[1] < ky && b.mx[1] > ky && ky - b.mn[1] < 15) ky = b.mn[1]; });   // рамка пульта ниже кнопок
      w = rule.kp * (k1 - k0) / 1.2;
      const x0 = k0, x1 = k0 + 1.2 * w;
      const below = bx.filter((b, i) => !/^Пульт/.test(meshes[i].part || '') && b.mn[0] < x1 && b.mx[0] > x0 && b.mx[1] < ky + 0.5 && b.mx[1] > ky - 60 && b.mx[2] - b.mn[2] > 2 && b.mx[2] > kz - 15 && b.mx[0] - b.mn[0] > 1.5 && b.mx[0] - b.mn[0] < 0.8 * S[0] && b.mx[1] - b.mn[1] < 0.5 * S[1]);
      if (process.env.LOGODBG) below.forEach(b => console.log('   под пультом', b.mn.map(q => q.toFixed(1)).join(','), b.mx.map(q => q.toFixed(1)).join(','), 'низ пульта', ky.toFixed(1)));
      const floor = below.length ? Math.max(...below.map(b => b.mx[1])) : ky - 60;
      const bh2 = 1.5 * w * r, room = ky - gap - (floor + gap);
      if (bh2 > room && room > 0) w *= room / bh2;
      cx = k0 + 0.6 * w; cy = ky - gap - 0.75 * w * r;
      const pl = bx.filter(b => b.mx[2] - b.mn[2] < 1.5 && b.mx[0] - b.mn[0] > 15 && b.mx[0] - b.mn[0] < 40 && b.mx[1] - b.mn[1] > 6 && b.mx[1] - b.mn[1] < 20 && b.mx[1] < ky + 1 && b.mx[1] > ky - 20 && b.mn[0] < (k0 + k1) / 2 && b.mx[0] > k0 - 10 && b.mx[2] > kz - 15)[0];
      {                                                             // место под наклейку в STEP (пластина 26×10) — подложка закрывает её целиком; без неё — такая же 26×10 под пультом
        const pw = pl ? pl.mx[0] - pl.mn[0] : Math.min(26, 1.2 * w - 1.6), ph = pl ? pl.mx[1] - pl.mn[1] : pw * 10 / 26;
        cx = pl ? (pl.mn[0] + pl.mx[0]) / 2 : k0 + pw / 2 + 0.8; cy = pl ? (pl.mn[1] + pl.mx[1]) / 2 : Math.max(ky - gap - ph / 2 - 0.8, (ky + floor) / 2); w = Math.min(0.8 * pw, 0.8 * ph / r); badgeWH = [pw / 2 + 0.8, ph / 2 + 0.8];
      }
      if (process.env.VERBOSE) console.log('  логотип по пульту', name, 'ширина', (1.2 * w).toFixed(1), 'место', room.toFixed(1));
    }
  }
  if (rule.kpc) {                                                   // по центру под пультом, на одном расстоянии от него
    const kb = bx.filter((b, i) => /^Пульт/.test(meshes[i].part || ''));
    if (kb.length) {
      const k0 = Math.min(...kb.map(b => b.mn[0])), k1 = Math.max(...kb.map(b => b.mx[0])), kz = Math.min(...kb.map(b => b.mn[2])); let ky = Math.min(...kb.map(b => b.mn[1]));
      const ky1 = Math.max(...kb.map(b => b.mx[1]));
      let fr = null; bx.forEach((b, i) => { if (!/^Пульт/.test(meshes[i].part || '') && b.mn[0] <= k0 + 1 && b.mx[0] >= k1 - 1 && b.mn[1] <= ky + 1 && b.mx[1] >= ky1 - 25 && b.mx[0] - b.mn[0] < Math.min(0.6 * S[0], (rule.kpf || 1.6) * (k1 - k0)) && b.mx[1] - b.mn[1] < (rule.kph || 1.6) * (ky1 - ky) && b.mx[2] >= kz - 40 && (!fr || (b.mx[0] - b.mn[0]) * (b.mx[1] - b.mn[1]) > (fr.mx[0] - fr.mn[0]) * (fr.mx[1] - fr.mn[1]))) fr = b; });   // держатель (рамка) пульта — самый крупный вокруг него
      const f0 = fr ? fr.mn[0] : k0, f1 = fr ? fr.mx[0] : k1; if (fr) ky = Math.min(ky, fr.mn[1]);
      if (process.env.VERBOSE) console.log('  пульт', k0.toFixed(1), k1.toFixed(1), ky.toFixed(1), ky1.toFixed(1), 'рамка', fr ? fr.mn.map(q => q.toFixed(1)) + ' / ' + fr.mx.map(q => q.toFixed(1)) : '—');
      w = rule.kpc * (f1 - f0); const hh = w * logoRings().h / logoRings().w;
      cx = (f0 + f1) / 2; cy = ky - 0.12 * (f1 - f0) - (rule.light ? 0.95 : 0.5) * hh;
      if (pi >= 0) { meshes.splice(pi, 1); bx.splice(pi, 1); }
      if (rule.kph) {                                               // ниже — до первого ровного места (без ступенек под логотипом)
        const surf = surfaceFn(R, meshes, cx - w / 2 - 1, cx + w / 2 + 1, cy - (f1 - f0) - hh, cy + hh, hi[2] + 1);
        const bad = y => { let n = 0, zl = 1e9, zh = -1e9; for (let i = 0; i <= 14; i++) for (let j = 0; j <= 6; j++) { const q = surf(cx - w / 2 + i * w / 14, y - hh / 2 - 1 + j * (hh + 2) / 6); if (!q || q.t.n[2] < 0.97) n++; else { zl = Math.min(zl, q.z); zh = Math.max(zh, q.z); } } return n + (zh - zl > 0.6 ? 50 : 0); };
        for (let d = 0; d <= f1 - f0; d += 1) if (!bad(cy - d)) { cy -= d; if (process.env.VERBOSE) console.log('  логотип ниже на', d, 'мм — ровное место'); break; }
      }
      if (process.env.VERBOSE) console.log('  логотип под пультом', name, 'ширина', w.toFixed(1), 'пульт', (k1 - k0).toFixed(1), pi >= 0 ? 'плашка убрана' : '');
    }
  }
  const h = w * logoRings().h / logoRings().w;
  if (!old && !rule.badge && rule.on) {                                     // крутой изгиб под логотипом (верх панели GS9) растягивает его — ниже, на ровное место
    const zt = hi[2] + 1, surf = surfaceFn(R, meshes, cx - w / 2 - 1, cx + w / 2 + 1, cy - 4 * h, cy + 4 * h, zt);
    const pc = rule.on ? lin(rule.on) : null, isPan = m => m && m.color && pc && m.color.every((q, i) => Math.abs(q - pc[i]) < 1e-3);
    const kp = meshes.map((m, i) => /^Пульт/.test(m.part || '') || (m.color && m.color.every((q, i2) => Math.abs(q - lin('#c3aa82')[i2]) < 1e-3)) ? bx[i].mx[1] : -1e9).reduce((a, v) => Math.max(a, v), -1e9);
    const score = y => { let n = 0; for (let i = 0; i <= 16; i++) for (let j = 0; j <= 10; j++) { const q = surf(cx - w / 2 + i * w / 16, y - h / 2 - 1 + j * (h + 2) / 10); if (q && (q.t.n[2] < 0.94 || (pc && !isPan(q.t.m)))) n++; } return n; };
    let k = 0, best = [score(cy), 0];
    if (best[0]) for (let j = -12; j <= 12; j++) { const y = cy + j * h * 0.25; if (y - h / 2 < kp + 2 && j < 0) continue; if (pan && y + h / 2 > pan.mx[1] - 2) continue;
      const sc = score(y); if (sc < best[0] || (sc === best[0] && Math.abs(j) < Math.abs(best[1]))) best = [sc, j]; }
    k = best[1]; cy += k * h * 0.25;
    if (k && process.env.VERBOSE) console.log('  логотип сдвинут с изгиба на', (k * h * 0.25).toFixed(1), 'мм, неровных точек', best[0], name);
  }
  if (!rule.noflat) {                                              // рельеф под логотипом и рядом (буквы завода SINOVO и т. п., выпуклые или вдавленные) — в плоскость поверхности
    const hw = (rule.light ? 0.62 : 0.6) * w, hh0 = (rule.light ? 0.95 : 0.75) * h;
    for (const sc of [1.9, 1.6, 1.3, 1.05]) {
      const rx = hw * sc + 2, ry = hh0 * sc * 1.3 + 2, x0 = cx - rx, x1 = cx + rx * 1.25, surf = surfaceFn(R, meshes, x0 - 4, x1 + 4, cy - ry - 4, cy + ry + 4, hi[2] + 1);
      const P = []; for (let i = 0; i <= 20; i++) for (const [x, y] of [[x0 + i * (x1 - x0) / 20, cy - ry], [x0 + i * (x1 - x0) / 20, cy + ry], [x0, cy - ry + i * 2 * ry / 20], [x1, cy - ry + i * 2 * ry / 20]]) { const q = surf(x, y); if (q && q.t.n[2] > 0.8) P.push([x, y, q.z]); }
      if (P.length < 60) { if (process.env.VERBOSE) console.log('  плоскость под логотипом: мало точек', name, sc, P.length); continue; }
      const det = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
      const fit = Q => { const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], B = [0, 0, 0]; for (const [x, y, z] of Q) { const r = [1, x - cx, y - cy]; for (let a = 0; a < 3; a++) { B[a] += r[a] * z; for (let b = 0; b < 3; b++) A[a][b] += r[a] * r[b]; } }
        const D = det(A); return D ? [0, 1, 2].map(k => det(A.map((row, a) => row.map((v, b) => b === k ? B[a] : v))) / D) : null; };
      let Q = P.slice(), cf = null; const zm = Math.max(...P.map(p => p[2])); Q = Q.filter(p => p[2] > zm - 6);   // верхняя поверхность, не край корпуса
      for (let it = 0; it < 4 && Q.length >= 12; it++) { cf = fit(Q); if (!cf) break; const r = Q.map(([x, y, z]) => Math.abs(z - (cf[0] + cf[1] * (x - cx) + cf[2] * (y - cy)))), lim = Math.max(0.3, [...r].sort((a, b) => a - b)[Math.floor(r.length * 0.7)]); Q = Q.filter((p, k) => r[k] <= lim); }
      if (!cf) continue; const pz = (x, y) => cf[0] + cf[1] * (x - cx) + cf[2] * (y - cy), inl = P.filter(([x, y, z]) => Math.abs(z - pz(x, y)) < 0.3).length;
      if (process.env.VERBOSE) console.log('  плоскость под логотипом', name, sc, P.length, 'на плоскости', inl);
      if (inl < 0.6 * P.length) continue;
      let nv = 0; const W0 = [x0 - 2 * rx, cy - 3 * ry, x1 + 2 * rx, cy + 3 * ry], cand = [];   // вершины рельефа (0,02–1,6 мм от плоскости) в широком окне
      meshes.forEach((m, mi) => { const b = bx[mi]; if (m.drape || /^(Пульт|Логотип|Наклейка)/.test(m.part || '') || b.mx[0] < W0[0] || b.mn[0] > W0[2] || b.mx[1] < W0[1] || b.mn[1] > W0[3]) return;
        const pa = m.attributes.position.array; for (let q = 0; q < pa.length; q += 3) { const v = toScene(R, [pa[q], pa[q + 1], pa[q + 2]]);
          if (v[0] > W0[0] && v[0] < W0[2] && v[1] > W0[1] && v[1] < W0[3]) { const d = v[2] - pz(v[0], v[1]); if (Math.abs(d) > 0.02 && Math.abs(d) <= 1.6) cand.push([mi, q, v]); } } });
      const bb = [x0, cy - ry, x1, cy + ry], inb = (v, g) => v[0] > bb[0] - g && v[0] < bb[2] + g && v[1] > bb[1] - g && v[1] < bb[3] + g;
      let sel = cand.filter(c => inb(c[2], 0));
      if (sel.length) { bb[0] = Math.min(...sel.map(c => c[2][0])); bb[1] = Math.min(...sel.map(c => c[2][1])); bb[2] = Math.max(...sel.map(c => c[2][0])); bb[3] = Math.max(...sel.map(c => c[2][1]));
        for (let it = 0; it < 12; it++) { const nx = cand.filter(c => inb(c[2], 4)); if (nx.length === sel.length) break; sel = nx;
          bb[0] = Math.min(...sel.map(c => c[2][0])); bb[1] = Math.min(...sel.map(c => c[2][1])); bb[2] = Math.max(...sel.map(c => c[2][0])); bb[3] = Math.max(...sel.map(c => c[2][1])); } }
      const touched = new Set(); for (const [mi, q, v] of sel) { v[2] = pz(v[0], v[1]); const t = toStep(R, v), pa = meshes[mi].attributes.position.array; pa[q] = t[0]; pa[q + 1] = t[1]; pa[q + 2] = t[2]; touched.add(mi); nv++; }
      touched.forEach(mi => { bx[mi] = sceneBox(meshes[mi], R); });
      if (nv && process.env.VERBOSE) console.log('  рельеф под логотипом прижат', name, nv, 'вершин, область ×' + sc);
      break;
    }
  }
  if (process.env.NOLOGO === '2') return;                              // отладка: рельеф прижат, логотипа нет
  const over = bx.filter(b => b.mn[0] < cx + w / 2 && b.mx[0] > cx - w / 2 && b.mn[1] < cy + h / 2 && b.mx[1] > cy - h / 2);
  let z = (old ? old.mx[2] : Math.max(...over.map(b => b.mx[2]))) + 0.3;
  if (rule.badge) {                                                  // табличка на подложке — плоская, над самой высокой точкой поверхности под ней (рельеф не протыкает)
    const [bw, bh] = badgeWH || [w * 0.6, rule.sq ? w * 0.6 : h * 0.75], surf = surfaceFn(R, meshes, cx - bw - 1, cx + bw + 1, cy - bh - 1, cy + bh + 1, z + 50);
    let zm = -1e9; for (let i = 0; i <= 16; i++) for (let j = 0; j <= 10; j++) { const q = surf(cx - bw + i * 2 * bw / 16, cy - bh + j * 2 * bh / 10); if (q) zm = Math.max(zm, q.z); }
    if (zm > -1e9) z = zm + 0.6; const qc = surf(cx, cy); var badgeOn = qc ? qc.t.m : null;
  }
  let flatOn = null;
  if (rule.kpc) {                                                   // по пульту — плоско над самой высокой точкой под овалом (выемки и рельеф не гнут логотип)
    const rx = (rule.light ? 0.62 : 0.6) * w, ry = (rule.light ? 0.95 : 0.6) * h, surf = surfaceFn(R, meshes, cx - rx - 1, cx + rx + 1, cy - ry - 1, cy + ry + 1, z + 50);
    let zm = -1e9; for (let i = 0; i <= 20; i++) for (let j = 0; j <= 12; j++) { const x = cx - rx + i * 2 * rx / 20, y = cy - ry + j * 2 * ry / 12; if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 > 1) continue; const q = surf(x, y); if (q) zm = Math.max(zm, q.z); }
    if (zm > -1e9) z = zm + 0.4; const qc = surf(cx, cy); flatOn = qc ? qc.t.m : null;
  }
  const add = [];
  if (rule.light) { add.push(Object.assign(diskMesh(R, cx, cy, w * 0.62, z - 0.3, z + 0.3, '#17181a', 48, h * 0.95), { part: 'Логотип:подложка' })); z += rule.badge || rule.kpc ? 0.5 : 1.6; }   // тёмный овал, как на фото
  if (rule.badge) { const [bw, bh] = badgeWH || [w * 0.6, rule.sq ? w * 0.6 : h * 0.75]; add.push(Object.assign(boxMesh(R, cx - bw, cx + bw, cy - bh, cy + bh, z - 0.3, z + 0.3, rule.badge), { part: 'Логотип:подложка' })); z += rule.badge || rule.kpc ? 0.5 : 1.6; }   // после укладки по поверхности зазор ×0,25 — 0,4 мм над подложкой
  add.push(...logoMeshes(R, cx, cy, w, z, rule.light)); if (rule.tint) add.forEach(m => { if (m.part === 'Логотип' && m.color.every((q, k) => Math.abs(q - lin('#125F72')[k]) < 1e-3)) m.color = lin(rule.tint); });
  if (rule.badge) add.forEach(m => { m.drape = true; m.on = badgeOn; }); else if (rule.kpc) add.forEach(m => { m.drape = true; m.on = flatOn; }); else drape(R, meshes, add, z);
  for (const o of rule.more || []) { const more = logoMeshes(R, blo[0] + o.x * (bhi[0] - blo[0]), bhi[1] - o.y * (bhi[1] - blo[1]), w, z, rule.light); drape(R, meshes, more, z); add.push(...more); }
  for (const lr of [].concat((LABEL.find(([re]) => re.test(name)) || [])[1] || [])) {
    let lw = lr.w * (bhi[0] - blo[0]), lh = lr.ar ? lw * lr.ar : lr.h * (bhi[1] - blo[1]), lx = blo[0] + lr.x * (bhi[0] - blo[0]), ly = bhi[1] - lr.y * (bhi[1] - blo[1]);
    const kp = bx.filter((b, i) => /^Пульт/.test(meshes[i].part || '')).map(b => b.mn[1]);
    if (lr.below && kp.length) { const kb = Math.min(...kp), gap = kb - blo[1], nh = Math.min(lh, 0.62 * gap); lw *= nh / lh; lh = nh; ly = blo[1] + gap * 0.47; }
    if (lr.flat && kp.length && pan) {                         // под пультом — на ровное место панели, не на ступеньку или проём
      const kb = Math.min(...kp), pc = lin(rule.on), surf = surfaceFn(R, meshes, lx - lw / 2 - 1, lx + lw / 2 + 1, pan.mn[1], kb, hi[2] + 1);
      const sc = y => { let n = 0; for (let i = 0; i <= 12; i++) for (let j = 0; j <= 8; j++) { const q = surf(lx - lw / 2 + i * lw / 12, y - lh / 2 - 1 + j * (lh + 2) / 8);
        if (!q || q.t.n[2] < 0.94 || !(q.t.m.color && q.t.m.color.every((c, k) => Math.abs(c - pc[k]) < 1e-3))) n++; } return n; };
      let best = [1e9, ly];
      for (let y = kb - lh / 2 - 3; y > pan.mn[1] + lh / 2 + 2; y -= 1.5) { const v = sc(y); if (v < best[0] || (v === best[0] && Math.abs(y - ly) < Math.abs(best[1] - ly))) best = [v, y]; }
      if (best[0] > 6) { if (process.env.VERBOSE) console.log('  табличка под пультом не ставится: нет ровного места', name); continue; }
      if (best[0] < 1e9) { if (process.env.VERBOSE) console.log('  табличка под пультом: сдвиг', (best[1] - ly).toFixed(1), 'мм, неровных точек', best[0], name); ly = best[1]; }
    }
    const ov = bx.filter(b => b.mn[0] < lx + lw / 2 && b.mx[0] > lx - lw / 2 && b.mn[1] < ly + lh / 2 && b.mx[1] > ly - lh / 2);
    const lz = Math.max(...ov.map(b => b.mx[2])) + 0.3, lab = []; warnLabel(R, lx, ly, lw, lh, lz, lab, lr.bg, lr.fg); drape(R, meshes, lab, lz); add.push(...lab);
  }
  meshes.push(...add);
}

/* ---------- пульт GS9mini — как на рисунке руководства (разд. 6) и фото каталога: чёрная панель, логотип ESQ, голубой дисплей,
   ▲; ОТМЕНА, МЕНЮ/ВВОД, ▶; зелёная СТАРТ, ▼, красная СТОП; индикатор работы. Старая плёнка из STEP (другой пульт) убирается.
   Место — по плёнке над тактовыми кнопками (детали «6-6-8…»). ---------- */
function miniKeypad(name, meshes, M) {
  if (!/^ESQ-GS9mini/.test(name)) return;
  const R = Rof(M), bx = meshes.map(m => sceneBox(m, R));
  const sw = meshes.map((m, i) => /6-6-8/.test(m.name || '') ? bx[i] : null).filter(Boolean);
  if (sw.length < 4) { console.log('  пульт GS9mini не найден', name); return; }
  const sc = sw.map(b => [0, 1, 2].map(k => (b.mn[k] + b.mx[k]) / 2)), sx = sc.map(p => p[0]), sy = sc.map(p => p[1]), szm = Math.max(...sw.map(b => b.mx[2]));
  // плёнка: деталь спереди тактовых кнопок, накрывающая их все
  let mem = -1, best = 1e18;
  bx.forEach((b, i) => { if (b.mn[2] < szm - 1 || b.mn[0] > Math.min(...sx) || b.mx[0] < Math.max(...sx) || b.mn[1] > Math.min(...sy) || b.mx[1] < Math.max(...sy)) return;
    const a = (b.mx[0] - b.mn[0]) * (b.mx[1] - b.mn[1]); if (a < best) { best = a; mem = i; } });
  if (mem < 0) { console.log('  плёнка пульта GS9mini не найдена', name); return; }
  const P = bx[mem], X0 = P.mn[0], X1 = P.mx[0], Y0 = P.mn[1], Y1 = P.mx[1], zf = P.mx[2];
  for (let i = meshes.length - 1; i >= 0; i--) {                    // плёнка и всё, что на ней
    const b = bx[i]; if (i === mem || (b.mn[2] >= P.mn[2] - 0.5 && b.mn[0] >= X0 - 0.5 && b.mx[0] <= X1 + 0.5 && b.mn[1] >= Y0 - 0.5 && b.mx[1] <= Y1 + 0.5)) meshes.splice(i, 1);
  }
  const W = X1 - X0, H = Y1 - Y0, u = f => X0 + f * W, v = f => Y1 - f * H, Z1 = zf + 1.8, add = [];
  add.push(boxMesh(R, X0, X1, Y0, Y1, zf - 1, Z1, '#1b1d20'));                                   // панель
  add.push(boxMesh(R, u(.14), u(.86), v(.44), v(.15), Z1, Z1 + .4, '#2c3034'), boxMesh(R, u(.18), u(.82), v(.41), v(.18), Z1 + .4, Z1 + .6, '#86aabb'));   // дисплей
  add.push(...logoMeshes(R, u(.5), v(.075), W * 0.34, Z1 + 0.1, true));
  const r = Math.min(W * .075, H * .05), kz = Z1 + 1.2, key = '#3a3e43';
  const rbox = (cx, cy, w, h, col) => add.push(boxMesh(R, cx - w / 2, cx + w / 2, cy - h / 2, cy + h / 2, Z1, kz, col));
  rbox(u(.5), v(.545), W * .13, H * .1, key); rbox(u(.75), v(.69), W * .13, H * .1, key); rbox(u(.5), v(.86), W * .13, H * .1, key);   // ▲ ▶ ▼
  rbox(u(.25), v(.69), W * .22, H * .075, key);                                                     // ОТМЕНА
  add.push(diskMesh(R, u(.5), v(.69), r, Z1, kz, key, 32));                                         // МЕНЮ/ВВОД
  add.push(diskMesh(R, u(.25), v(.86), W * .11, Z1, kz, '#2f9a4a', 32, H * .045), diskMesh(R, u(.75), v(.86), W * .11, Z1, kz, '#cf2b2b', 32, H * .045));   // СТАРТ, СТОП
  add.push(diskMesh(R, u(.75), v(.53), W * .022, Z1, Z1 + .5, '#39c85a', 16));                      // индикатор
  const th = H * .022, tz = kz + 0.2, lab = (t, cx, cy, k = 1) => add.push(textMesh(R, t, cx, cy, th * k, tz, '#ffffff'));
  lab('▲', u(.5), v(.545), 1.4); lab('▶', u(.75), v(.69), 1.4); lab('▼', u(.5), v(.86), 1.4);
  lab('ОТМЕНА', u(.25), v(.69), 0.8); lab('МЕНЮ\nВВОД', u(.5), v(.69), 0.55); lab('СТАРТ', u(.25), v(.86), 0.8); lab('СТОП', u(.75), v(.86), 0.8);
  add.forEach((m, i) => { m.part = i ? 'Пульт:' + i : 'Пульт'; }); meshes.push(...add);   // логотип на панели пульта снимается вместе с ним
}
/* ---------- габариты: корпус (без шин, вводов, рым-болтов — мелких выступов) подгоняется под Ш×В×Г руководства/каталога, если
   расхождение по оси меньше 8 %; если больше, но не больше 15 % — модель не трогается, размеры подписываются по документации
   (так бывает, когда в документе размер без ушей или цоколя); из корпусов диапазона мощностей берётся ближайший); больше 15 % хотя бы по одной оси — doc = null.
   Корпус — детали, у которых хотя бы два размера не меньше 30 % габарита. Рядом с GLB — JSON: габариты по документации, корпус модели
   после подгонки (мм и м), масштаб. Крупные детали
   получают имена — их можно снимать в окне просмотра. */
function fit(name, meshes, M, dims, all) {
  const R = Rof(M), bx = meshes.map(m => sceneBox(m, R));
  const lo = [0, 1, 2].map(k => Math.min(...bx.map(b => b.mn[k]))), hi = [0, 1, 2].map(k => Math.max(...bx.map(b => b.mx[k])));
  const S = hi.map((v, k) => v - lo[k]);
  const big = bx.filter(b => [0, 1, 2].filter(k => b.mx[k] - b.mn[k] >= 0.3 * S[k]).length >= 2);
  const blo = [0, 1, 2].map(k => Math.min(...big.map(b => b.mn[k]))), bhi = [0, 1, 2].map(k => Math.max(...big.map(b => b.mx[k])));
  // по каждой оси — то, что ближе к документации: корпус без выступов или полный габарит (в документах встречается и то и другое)
  const pick = d => [0, 1, 2].map(k => Math.abs(Math.log(d[k] / (bhi[k] - blo[k]))) <= Math.abs(Math.log(d[k] / S[k])) ? 0 : 1);
  const err = d => { const w = pick(d); return d.reduce((a, v, k) => a + Math.abs(Math.log(v / (w[k] ? S[k] : bhi[k] - blo[k]))), 0); };
  if (all && all.length) dims = all.slice().sort((a, b) => err(a) - err(b))[0];        // ближайший корпус диапазона
  const w = dims ? pick(dims) : [0, 0, 0];
  for (let k = 0; k < 3; k++) if (w[k]) { blo[k] = lo[k]; bhi[k] = hi[k]; }
  const body = bhi.map((v, k) => v - blo[k]), sc = [1, 1, 1];
  if (dims && dims.every((v, k) => v / body[k] > 0.85 && v / body[k] < 1.15))
    for (let k = 0; k < 3; k++) { const f = dims[k] / body[k]; if (Math.abs(Math.log(f)) < 0.08) sc[k] = f; }   // подгонка — только малые расхождения
  else if (dims) { console.log('  габариты 3D-модели', body.map(Math.round).join('×'), '≠ документации', dims.join('×'), name); dims = null; }
  const diag = Math.hypot(...S);
  meshes.forEach((m, i) => { const b = bx[i]; if (!m.part && Math.hypot(...b.mx.map((v, k) => v - b.mn[k])) > 0.12 * diag) m.part = 'Деталь ' + (i + 1); });
  // мелкие детали на лицевой стороне снимаемой детали (кнопки, плёнка, дисплей пульта) снимаются вместе с ней
  const parts = meshes.map((m, i) => m.part && !m.drape ? i : -1).filter(i => i >= 0);
  meshes.forEach((m, i) => { if (m.part || m.drape) return; const b = bx[i]; let best = -1, ba = 1e18;
    for (const j of parts) { const P = bx[j]; if (b.mn[0] < P.mn[0] - 1 || b.mx[0] > P.mx[0] + 1 || b.mn[1] < P.mn[1] - 1 || b.mx[1] > P.mx[1] + 1) continue;
      if (b.mx[2] < P.mx[2] - 2 || b.mn[2] < P.mn[2] + 0.5 * (P.mx[2] - P.mn[2])) continue;
      const a = (P.mx[0] - P.mn[0]) * (P.mx[1] - P.mn[1]); if (a < ba) { ba = a; best = j; } }
    if (best >= 0) { m.drape = true; m.on = meshes[best]; } });
  let dn = 0; meshes.forEach(m => { if (m.drape) m.part = m.on && m.on.part ? m.on.part + ' н' + (++dn) : undefined; });   // наклейка снимается вместе с деталью под ней
  const M2 = M.slice(); for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) M2[c * 4 + r] *= sc[r];
  const cen = [0, 1, 2].map(k => (blo[k] + bhi[k]) / 2 * sc[k] / 1000);
  return { M: M2, meta: { doc: dims || null, model: body.map((v, k) => Math.round(v * sc[k])), scale: sc.map(v => +v.toFixed(3)),
    body: [blo.map((v, k) => +(v * sc[k] / 1000).toFixed(4)), bhi.map((v, k) => +(v * sc[k] / 1000).toFixed(4))] } };
}
const cache = process.argv[2] || path.join(os.tmpdir(), 'step_cache'), only = process.argv.slice(3);
const OUT = process.env.OUTDIR || path.join(ROOT, 'assets', 'nv', '3d', 'view');   // OUTDIR — отладка: писать не в сайт
fs.mkdirSync(cache, { recursive: true }); fs.mkdirSync(OUT, { recursive: true });

/* все записи M3D с габаритами первой подходящей модели (Ш, В, Г) */
const jobs = new Map();
const dimsOf = (key, m) => {
  if (!key.includes(':')) return m.dims;
  const [s, v] = key.split(':'), d = NV.dimOf(s, m, v); return d && d.v.Ш ? [d.v.Ш, d.v.В, d.v.Г] : m.dims;
};
for (const key in NV.M3D) for (const r of NV.M3D[key]) {
  const name = r[5] || NV.view3d(r[3].split('/').pop());
  const models = key.includes(':') ? NV.PCH[key.split(':')[0]].variants[key.split(':')[1]].models : NV.UPP[key].models;
  const ms = models.filter(m => m.u === r[0] && m.kw[0] >= r[1] && m.kw[0] <= r[2]), all = ms.map(m => dimsOf(key, m)).filter(Boolean);
  const dims = all[0];
  const dv = key.includes(':') && ms.length ? NV.dimOf(key.split(':')[0], ms[0], key.split(':')[1]) : null;
  if (!jobs.has(name) || (!jobs.get(name).dims && dims)) jobs.set(name, { src: r[3], dims, all, dimv: dv && dv.v });
}

function stepFile(src) {
  if (src[0] === '@') {                                       // ZIP на сайте
    const orig = path.join(cache, 'orig', src.slice(1));       // исходный ZIP с именами деталей (build_3d.py) — на сайте имена убраны, по ним красится модель
    if (!fs.existsSync(orig)) console.log('  нет исходного STEP', orig, '— беру ZIP сайта без имён деталей: окраска по именам не сработает (нужен build_3d.py)');
    const zip = fs.existsSync(orig) ? orig : path.join(ROOT, 'assets', 'nv', '3d', src.slice(1)), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stp'));
    execFileSync('python3', ['-c', 'import zipfile,sys; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', zip, dir]);
    return { file: path.join(dir, fs.readdirSync(dir)[0]), tmp: dir };
  }
  const f = path.join(cache, src.split('/').pop());           // файл облака
  if (!fs.existsSync(f)) execFileSync('curl', ['-sf', '--retry', '8', '--retry-all-errors', '--max-time', '1800', '-o', f, NV.CLOUD3D + src.split('/').map(encodeURIComponent).join('/')]);
  return { file: f };
}

function glb(meshes, rot) {   // минимальный glTF 2.0: позиции, нормали, индексы, материал на цвет; rot — матрица узла (столбцы)
  const bufs = [], views = [], acc = [], gm = [], nodes = [], mats = [], mi = {}; let off = 0;
  const push = (arr, target) => { const b = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), pad = (4 - b.length % 4) % 4;
    bufs.push(b, Buffer.alloc(pad)); views.push({ buffer: 0, byteOffset: off, byteLength: b.length, target }); off += b.length + pad; return views.length - 1; };
  for (const m of meshes) {
    const pos = new Float32Array(m.attributes.position.array), idx = new Uint32Array(m.index.array);
    if (!idx.length) continue;
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], pos[i + k]); mx[k] = Math.max(mx[k], pos[i + k]); }
    const c = m.color || [0.62, 0.64, 0.66], key = c.map(x => x.toFixed(2)).join(',');
    if (!(key in mi)) { mi[key] = mats.length; mats.push({ pbrMetallicRoughness: { baseColorFactor: [...c, 1], metallicFactor: 0.1, roughnessFactor: 0.65 }, doubleSided: true }); }
    const at = { POSITION: acc.push({ bufferView: push(pos, 34962), componentType: 5126, count: pos.length / 3, type: 'VEC3', min: mn, max: mx }) - 1 };
    if (m.attributes.normal) { const n = new Float32Array(m.attributes.normal.array); at.NORMAL = acc.push({ bufferView: push(n, 34962), componentType: 5126, count: n.length / 3, type: 'VEC3' }) - 1; }
    const ia = acc.push({ bufferView: push(idx, 34963), componentType: 5125, count: idx.length, type: 'SCALAR' }) - 1;
    gm.push({ primitives: [{ attributes: at, indices: ia, material: mi[key] }] }); nodes.push(m.part ? { mesh: gm.length - 1, name: m.part } : { mesh: gm.length - 1 });
  }
  const bin = Buffer.concat(bufs);
  const json = { asset: { version: '2.0', generator: 'ESQ build_3d_view' }, scene: 0, scenes: [{ nodes: [nodes.length] }],
    nodes: [...nodes, { children: nodes.map((_, i) => i), matrix: rot }], meshes: gm, materials: mats, accessors: acc, bufferViews: views, buffers: [{ byteLength: bin.length }] };
  let js = Buffer.from(JSON.stringify(json)); js = Buffer.concat([js, Buffer.alloc((4 - js.length % 4) % 4, 0x20)]);
  const ch = (b, t) => { const h = Buffer.alloc(8); h.writeUInt32LE(b.length, 0); h.writeUInt32LE(t, 4); return Buffer.concat([h, b]); };
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546C67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
  return Buffer.concat([head, ch(js, 0x4E4F534A), ch(bin, 0x004E4942)]);
}

/* круглые отверстия, открытые наружу (tools/nv/holes3d.js) — в JSON рядом с GLB для окна 3D: c — центр торца (м, сцена),
   n — наружу вдоль оси, d — диаметр и h — глубина (мм), b — открыто с обеих сторон, p — снимаемая деталь, которой принадлежит */
function holesFind(meshes) {                // до закрытия надписей и разделения шин GS7: нумерация граней B-rep ещё исходная
  const own = meshes.filter(m => m.brep_faces && m.brep_faces.length);
  return require('./holes3d.js').findHoles(own).map(h => Object.assign(h, { m: own[h.mesh] }));
}
function holesMeta(meshes, M, hs) {
  const tr = v => [0, 1, 2].map(r => M[r] * v[0] + M[4 + r] * v[1] + M[8 + r] * v[2]);
  return hs.filter(h => meshes.includes(h.m)).map(h => { const n = tr(h.n), l = Math.hypot(...n), part = h.m.part;
    const o = { c: tr(h.c).map(v => +v.toFixed(5)), n: n.map(v => +(v / l).toFixed(3)), d: +h.d.toFixed(1), h: +h.h.toFixed(1) };
    if (h.both) o.b = 1; if (part) o.p = part; return o; });
}

/* матрица поворота: исходные оси (0,1,2) → X (ширина), Y (высота), Z (глубина); масштаб мм → м */
function orient(ext, dims, name) {
  let up = 2, wi = 0;                                          // по умолчанию STEP — Z вверх
  if (dims) {
    const [W, H] = dims, err = (a, b) => Math.abs(Math.log(a / b));
    up = [0, 1, 2].sort((a, b) => err(ext[a], H) - err(ext[b], H))[0];
    wi = [0, 1, 2].filter(a => a !== up).sort((a, b) => err(ext[a], W) - err(ext[b], W))[0];
  }
  const de = [0, 1, 2].find(a => a !== up && a !== wi);
  const e = a => [0, 1, 2].map(i => +(i === a));
  let X = e(wi), Y = e(up), Z = e(de);
  const det = X[0] * (Y[1] * Z[2] - Y[2] * Z[1]) - X[1] * (Y[0] * Z[2] - Y[2] * Z[0]) + X[2] * (Y[0] * Z[1] - Y[1] * Z[0]);
  if (det < 0) Z = Z.map(v => -v);
  if (FLIP.has(name)) { X = X.map(v => -v); Y = Y.map(v => -v); }   // поворот на 180° вокруг оси «к зрителю»
  // строки матрицы R (новая = R · старая): X, Y, Z; доворот вокруг Y
  const t = (ROT[name] || 0) * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
  const R = [X.map((v, i) => c * v + s * Z[i]), Y, Z.map((v, i) => -s * X[i] + c * v)];
  for (const [ax, deg] of TURN[name] || []) {                  // R ← M · R
    const a = deg * Math.PI / 180, c2 = Math.round(Math.cos(a)), s2 = Math.round(Math.sin(a));
    const M = ax === 'x' ? [[1, 0, 0], [0, c2, -s2], [0, s2, c2]] : ax === 'y' ? [[c2, 0, s2], [0, 1, 0], [-s2, 0, c2]] : [[c2, -s2, 0], [s2, c2, 0], [0, 0, 1]];
    const R2 = M.map(row => [0, 1, 2].map(j => row[0] * R[0][j] + row[1] * R[1][j] + row[2] * R[2][j]));
    R.splice(0, 3, ...R2);
  }
  const k = 0.001;   // glTF — столбцы
  return [R[0][0] * k, R[1][0] * k, R[2][0] * k, 0, R[0][1] * k, R[1][1] * k, R[2][1] * k, 0, R[0][2] * k, R[1][2] * k, R[2][2] * k, 0, 0, 0, 0, 1];
}

(async () => {
  const occt = await require('occt-import-js')();
  const gltfpack = path.join(path.dirname(require.resolve('gltfpack/package.json')), 'cli.js');
  for (const [name, job] of jobs) {
    if (only.length && !only.includes(name)) continue;
    const out = path.join(OUT, name + '.glb');
    const t0 = Date.now();
    if (job.src.startsWith('gen:')) {                              // по габаритному рисунку (genHousing)
      const g = genHousing(job.src.slice(4), job.dimv), M = [0.001, 0, 0, 0, 0, 0.001, 0, 0, 0, 0, 0.001, 0, 0, 0, 0, 1];
      paint(name, g.meshes, M); interior(name, g.meshes, M); logos(name, g.meshes, M); zfight(name, g.meshes, M); const info = fit(name, g.meshes, M, job.dims, job.all);
      info.meta.holes = [];                                         // диаметры отверстий по рисунку точно не известны — в окне 3D не показываются
      const raw = path.join(os.tmpdir(), name + '.raw.glb'), tri = g.meshes.reduce((a, m) => a + m.index.array.length / 3, 0);
      fs.writeFileSync(raw, glb(g.meshes, info.M)); fs.writeFileSync(out.replace(/\.glb$/, '.json'), JSON.stringify(info.meta));
      execFileSync('node', [gltfpack, '-i', raw, '-o', out, '-cc', '-vp', '16', '-kn', '-km', '-si', '0.25', '-slb', '-se', process.env.SE || '0.004'], { stdio: 'ignore' });
      fs.unlinkSync(raw); fs.chmodSync(out, 0o644);
      console.log(name, 'корпус по рисунку', info.meta.model.join('×'), tri, 'треуг.', Math.round(fs.statSync(out).size / 1024) + ' КБ', ((Date.now() - t0) / 1000).toFixed(0) + ' с');
      continue;
    }
    const { file, tmp } = stepFile(job.src);
    let r = occt.ReadStepFile(new Uint8Array(fs.readFileSync(file)), { linearUnit: 'millimeter', linearDeflectionType: 'bounding_box_ratio', linearDeflection: 0.003, angularDeflection: 0.5 });
    if (r.success && !r.meshes.some(m => m.index.array.length)) {   // корпус сохранён поверхностями — запасное чтение через OCP (tools/nv/step_mesh.py)
      const js = path.join(os.tmpdir(), name + '.mesh.json');
      execFileSync(process.env.OCP_PYTHON || 'python3', [path.join(__dirname, 'step_mesh.py'), file, js], { stdio: 'inherit' });
      r = JSON.parse(fs.readFileSync(js)); r.success = true; fs.unlinkSync(js);
    }
    if (tmp) fs.rmSync(tmp, { recursive: true });
    if (!r.success) { console.log('НЕ ПРОЧИТАН', name); continue; }
    r.meshes = r.meshes.filter(m => !PACKING.test(m.name || '') && (!process.env.ONLY || new RegExp(process.env.ONLY).test(m.name || '')));   // ONLY — отладка: только эти детали
    // вспомогательные плоскости STEP (ESQ-230: безымянные прямоугольники 2–4 треугольника во всю ширину корпуса) — их кромки торчали из боков
    r.meshes = r.meshes.filter(m => { if (m.name || m.index.array.length / 3 > 4) return true;
      const p = m.attributes.position.array, a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9];
      for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], p[i + k]); b[k] = Math.max(b[k], p[i + k]); }
      return b.map((v, k) => v - a[k]).filter(d => d > 0.03).length < 2; });
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; let tri = 0;
    for (const m of r.meshes) { const p = m.attributes.position.array; tri += m.index.array.length / 3;
      for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p[i + k]); mx[k] = Math.max(mx[k], p[i + k]); } }
    const ext = mx.map((v, k) => v - mn[k]);
    if (process.env.DUMP) {                                      // разбор деталей: имя, цвет, габарит, треугольники
      const parts = r.meshes.map((m, i) => { const p = m.attributes.position.array, a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9];
        for (let j = 0; j < p.length; j += 3) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], p[j + k]); b[k] = Math.max(b[k], p[j + k]); }
        const M = orient(ext, job.dims, name), o = v => [0, 1, 2].map(r => (M[r] * v[0] + M[4 + r] * v[1] + M[8 + r] * v[2]) * 1000);
        const c1 = o(a), c2 = o(b), omin = c1.map((v, k) => Math.round(Math.min(v, c2[k]))), omax = c1.map((v, k) => Math.round(Math.max(v, c2[k])));
        return { i, name: m.name, color: m.color, tri: m.index.array.length / 3, min: a.map(Math.round), max: b.map(Math.round), omin, omax }; });
      fs.mkdirSync(process.env.DUMP, { recursive: true });
      fs.writeFileSync(path.join(process.env.DUMP, name + '.json'), JSON.stringify({ ext, min: mn, max: mx, parts }, null, 1));
      console.log(name, r.meshes.length, 'деталей'); continue;
    }
    const raw = path.join(os.tmpdir(), name + '.raw.glb'); let M = orient(ext, job.dims, name); keypad(name, r.meshes, M); keypad230(name, r.meshes, M); keypadGS7(name, r.meshes, M); keypadGS9(name, r.meshes, M); keypad790(name, r.meshes, M); keypad190(name, r.meshes, M); miniKeypad(name, r.meshes, M); paint(name, r.meshes, M); const hs = holesFind(r.meshes); flattenText(name, r.meshes, M); gs7Bars(name, r.meshes, M); interior(name, r.meshes, M); logos(name, r.meshes, M); zfight(name, r.meshes, M); const info = fit(name, r.meshes, M, job.dims, job.all); M = info.M;
    info.meta.holes = holesMeta(r.meshes, M, hs);
    fs.writeFileSync(raw, glb(r.meshes, M)); fs.writeFileSync(out.replace(/\.glb$/, '.json'), JSON.stringify(info.meta));
    execFileSync('node', [gltfpack, '-i', raw, '-o', out, '-cc', '-vp', '16', '-kn', '-km', '-si', '0.25', '-slb', '-se', process.env.SE || '0.004'], { stdio: 'ignore' });
    fs.unlinkSync(raw); fs.chmodSync(out, 0o644);
    console.log(name, 'корпус', info.meta.model.join('×'), 'масштаб', info.meta.scale.join('/'), 'габариты STEP', ext.map(Math.round).join('×'), 'каталог', (job.dims || []).join('×'), tri, 'треуг.', Math.round(fs.statSync(out).size / 1024) + ' КБ', ((Date.now() - t0) / 1000).toFixed(0) + ' с');
  }
})();
