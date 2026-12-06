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
  [/^ESQ-230/, { base: '#5b5c5a', keys: '#202124', map: { '0.44,0.51,0.59': '#5b5c5a' } }],   // тёмно-серый корпус, как на фото
  [/^ESQ-770-(2S|4t)-0\.7/, { base: '#2f3236' }],
  [/^ESQ-770/, { base: '#43484d', keys: '#1d2023' }],
  [/^ESQ_F790/, { base: '#6d757d', keys: '#1d2023' }],
  [/^ESQ_F770_IP54/, { base: '#43484d', keys: '#1d2023' }],   // как ESQ-770
  [/^ESQ-GS7/, { base: '#464b51', all: true, buttons: '#e8892b', lcd: '#2c5a9e', face: '#1e2226',
    map: { '0.00,0.13,0.13': '#1e2226', '0.32,0.03,0.13': '#2c5a9e', '0.32,0.13,0.03': '#1e2226' } }],
  [/^ESQ-GS9_/, { base: '#26292c', panel: '#d9cdae', keys: '#80868b' }],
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
    const tri = m.index.array.length / 3;                        // пульт GS7: кнопки, дисплей, лицевая плата пульта
    if (rule.buttons && tri >= 100 && tri <= 130 && d[0] < 20 && d[1] < 20) { m.color = lin(rule.buttons); return; }
    if (rule.lcd && tri >= 600 && tri <= 700 && d[0] < 120 && d[1] < 120) { m.color = lin(rule.lcd); return; }
    if (rule.face && tri >= 2300 && tri <= 3400 && d[0] < 130 && d[1] < 130) { m.color = lin(rule.face); return; }
    if (i === panel) { m.color = lin(rule.panel); return; }
    if (panel >= 0 && rule.keys) {                               // пульт на панели GS9
      const P = box[panel];
      if (b.mn[2] > P.mn[2] + 0.5 * (P.mx[2] - P.mn[2]) && b.mn[0] >= P.mn[0] - 1 && b.mx[0] <= P.mx[0] + 1 && b.mn[1] >= P.mn[1] - 1 && b.mx[1] <= P.mx[1] + 1) { m.color = lin(rule.keys); return; }
    } else if (rule.keys && b.mn[2] > hi[2] - 0.12 * S[2] && d[0] < 0.45 * S[0] && d[1] < 0.4 * S[1] && isGray(m.color)) { m.color = lin(rule.keys); return; }
    if (isGray(m.color) || rule.all && !(rule.map && rule.map[key]) && d[0] > 0.3 * S[0] && d[1] > 0.3 * S[1]) m.color = lin(rule.base);
  });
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
  // ESQ F 770 IP54 0,75–37 кВт: в STEP только ниша пульта (≈89×109 мм); пульт — LED-пульт ESQ-770 по рис. 2-11 руководства
  // (рамка 79×128,2 мм, раскладка как на чертеже), по центру ниши
  'ESQ_F770_IP54_4T_0.75-5.5kW': { win: true, led: true }, 'ESQ_F770_IP54_4T_7.5kW': { win: true, led: true },
  'ESQ_F770_IP54_4T_11-22kW': { win: true, led: true }, 'ESQ_F770_IP54_4T_30-37kW': { win: true, led: true },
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
function diskMesh(R, cx, cy, r, z0, z1, color, seg = 40) {
  const P = [], N = [], I = [], ang = i => 2 * Math.PI * i / seg;
  const top = P.length / 3; P.push(...toStep(R, [cx, cy, z1])); N.push(...toStep(R, [0, 0, 1]));
  for (let i = 0; i <= seg; i++) { P.push(...toStep(R, [cx + r * Math.cos(ang(i)), cy + r * Math.sin(ang(i)), z1])); N.push(...toStep(R, [0, 0, 1])); }
  for (let i = 0; i < seg; i++) I.push(top, top + 1 + i, top + 2 + i);
  const side = P.length / 3;
  for (let i = 0; i <= seg; i++) { const c = Math.cos(ang(i)), s2 = Math.sin(ang(i)), n = toStep(R, [c, s2, 0]);
    P.push(...toStep(R, [cx + r * c, cy + r * s2, z0]), ...toStep(R, [cx + r * c, cy + r * s2, z1])); N.push(...n, ...n); }
  for (let i = 0; i < seg; i++) { const a = side + 2 * i; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  return { attributes: { position: { array: P }, normal: { array: N } }, index: { array: I }, color: lin(color), keep: true };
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
  } else if (cfg.win) {                                         // ниша пульта: плоская деталь спереди ≈ 89×109 мм
    const wn = bx.filter(b => b.mx[2] > hi[2] - 25 && b.mx[0] - b.mn[0] > 80 && b.mx[0] - b.mn[0] < 95 && b.mx[1] - b.mn[1] > 100 && b.mx[1] - b.mn[1] < 115);
    if (!wn.length) { console.log('  ниша пульта не найдена', name); return; }
    X0 = Math.min(...wn.map(b => b.mn[0])) + 2; X1 = Math.max(...wn.map(b => b.mx[0])) - 2; Y0 = Math.min(...wn.map(b => b.mn[1])) + 2; Y1 = Math.max(...wn.map(b => b.mx[1])) - 2;
    if (cfg.led) { const xc = (X0 + X1) / 2; Y1 += 2; X0 = xc - LEDK.w / 2; X1 = xc + LEDK.w / 2; Y0 = Y1 - LEDK.h; }   // верх пульта — по верху ниши (как на чертеже)
  } else { X0 = cx + cfg.x[0]; X1 = cx + cfg.x[1]; Y1 = hi[1] - cfg.top[0]; Y0 = hi[1] - cfg.top[1]; }
  // убрать старые детали пульта внутри прямоугольника (спереди)
  const inside = b => b.mn[0] >= X0 - 3 && b.mx[0] <= X1 + 3 && b.mn[1] >= Y0 - 3 && b.mx[1] <= Y1 + 3 && b.mn[2] > hi[2] - 45;
  for (let i = meshes.length - 1; i >= 0; i--) if (meshes.length > 1 && inside(bx[i])) { meshes.splice(i, 1); bx.splice(i, 1); }
  const over = bx.filter(b => b.mn[0] < X1 && b.mx[0] > X0 && b.mn[1] < Y1 && b.mx[1] > Y0);
  const zf = over.length ? Math.max(...over.map(b => b.mx[2])) : hi[2];
  const w = X1 - X0, h = Y1 - Y0, u = v => X0 + v * w, v_ = t => Y1 - t * h, Z0 = zf - 6, Z1 = zf + (cfg.big ? 1.5 : 2.5);
  const add = [];
  if (cfg.led) { ledKeypad(R, X0, Y1, zf, add); add.forEach((m, i) => { m.part = i ? 'Пульт:' + i : 'Пульт'; }); meshes.push(...add); return; }
  add.push(boxMesh(R, X0, X1, Y0, Y1, Z0, Z1, KCOL.frame));
  const gl = cfg.big ? [0.08, 0.92, 0.04, 0.46] : [0.1, 0.9, 0.1, 0.42];          // дисплей
  add.push(boxMesh(R, u(gl[0]), u(gl[1]), v_(gl[3]), v_(gl[2]), Z1, Z1 + 0.4, KCOL.glass));
  for (let d = 0; d < 4; d++) add.push(boxMesh(R, u(0.2 + d * 0.16), u(0.31 + d * 0.16), v_(0.25), v_(0.19), Z1 + 0.4, Z1 + 0.6, KCOL.led));   // «50.00»
  const wy = cfg.big ? 0.66 : 0.64, rr = 0.2 * w;                               // кольцо-джойстик
  add.push(diskMesh(R, u(0.5), v_(wy), rr, Z1, Z1 + 1.6, KCOL.white), diskMesh(R, u(0.5), v_(wy), rr * 0.48, Z1 + 1.6, Z1 + 2.4, KCOL.grey));
  const bw = 0.15 * w, bh = 0.065 * h;
  const btn = (cxr, cyr, col) => add.push(boxMesh(R, u(cxr) - bw / 2, u(cxr) + bw / 2, v_(cyr) - bh / 2, v_(cyr) + bh / 2, Z1, Z1 + 1.4, col));
  btn(0.14, wy - 0.07, KCOL.white); btn(0.86, wy - 0.07, KCOL.white); btn(0.14, wy + 0.08, KCOL.green); btn(0.86, wy + 0.08, KCOL.red);
  if (!cfg.big) { btn(0.3, 0.9, KCOL.dark); btn(0.5, 0.9, KCOL.dark); btn(0.7, 0.9, KCOL.dark); }
  const th = bh * 0.32, lab = (t, cxr, cyr, col, k = 1) => add.push(textMesh(R, t, u(cxr), v_(cyr), th * k, Z1 + 1.8, col));   // надписи на кнопках — по-русски
  lab('ПРОГ', 0.14, wy - 0.07, KCOL.frame); lab('ВВОД', 0.86, wy - 0.07, KCOL.frame); lab('ПУСК', 0.14, wy + 0.08, KCOL.white); lab('СТОП\nСБРОС', 0.86, wy + 0.08, KCOL.white, 0.62);
  if (!cfg.big) { lab('ФУНК', 0.3, 0.9, KCOL.white); lab('СДВИГ', 0.5, 0.9, KCOL.white, 0.8); lab('МЕНЮ', 0.7, 0.9, KCOL.white); }
  add.forEach((m, i) => { m.part = i ? 'Пульт:' + i : 'Пульт'; }); meshes.push(...add);
}

/* ---------- пульт GS9mini: на плёнке выдавлены английские надписи (Start, Esc, Stop/RST, SET/Enter) — поверх кладём русские.
   Кнопки находим по тактовым кнопкам под плёнкой (детали «6-6-8…», 8 шт.): крестовина — Esc слева, ▲ ▶ ▼; слева от неё Start,
   справа Stop/RST, справа снизу SET/Enter (восьмая, слева снизу, — без кнопки на плёнке). */
function membrane(name, meshes, M) {
  if (!/^ESQ-GS9mini/.test(name)) return;
  const R = Rof(M), sw = meshes.filter(m => /6-6-8/.test(m.name || '')).map(m => { const b = sceneBox(m, R); return [0, 1, 2].map(k => (b.mn[k] + b.mx[k]) / 2); });
  if (sw.length !== 8) { console.log('  кнопки пульта не найдены', name, sw.length); return; }
  let best = null;                                              // крестовина: 4 кнопки, ближе всего друг к другу
  for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) for (let c = b + 1; c < 8; c++) for (let d = c + 1; d < 8; d++) {
    const g = [a, b, c, d], cen = [0, 1].map(k => g.reduce((s2, i) => s2 + sw[i][k], 0) / 4), sp = g.reduce((s2, i) => s2 + Math.hypot(sw[i][0] - cen[0], sw[i][1] - cen[1]), 0);
    if (!best || sp < best.sp) best = { g, cen, sp };
  }
  const ring = best.g.map(i => sw[i]), out = sw.filter((_, i) => !best.g.includes(i)), rc = best.cen, step = best.sp / 4;
  const esc = ring.slice().sort((p, q) => p[0] - q[0])[0];
  const mid = out.filter(p => Math.abs(p[1] - rc[1]) < step * 0.6), low = out.filter(p => p[1] < rc[1] - step * 0.6);
  const start = mid.sort((p, q) => p[0] - q[0])[0], stop = mid[mid.length - 1], set = low.sort((p, q) => q[0] - p[0])[0];
  const bx = meshes.map(m => sceneBox(m, R));
  const zAt = p => Math.max(...bx.filter(b => b.mn[0] < p[0] && b.mx[0] > p[0] && b.mn[1] < p[1] && b.mx[1] > p[1]).map(b => b.mx[2]));
  const h = step * 0.26, col = '#2a2d30', add = [];
  const lab = (t, p, k = 1) => { if (p) add.push(textMesh(R, t, p[0], p[1], h * k, zAt(p) + 0.3, col)); };
  lab('ПУСК', start, 0.9); lab('ВЫХОД', esc, 0.62); lab('СТОП\nСБРОС', stop, 0.6); lab('УСТ\nВВОД', set, 0.6);
  const by = (f) => ring.slice().sort(f)[0];
  lab('▲', by((p, q) => q[1] - p[1]), 0.9); lab('▼', by((p, q) => p[1] - q[1]), 0.9); lab('▶', by((p, q) => q[0] - p[0]), 0.9);
  add.forEach((m, i) => { m.part = 'Пульт:надпись' + i; }); meshes.push(...add);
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
  const M2 = M.slice(); for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) M2[c * 4 + r] *= sc[r];
  const cen = [0, 1, 2].map(k => (blo[k] + bhi[k]) / 2 * sc[k] / 1000);
  return { M: M2, meta: { doc: dims || null, model: body.map((v, k) => Math.round(v * sc[k])), scale: sc.map(v => +v.toFixed(3)),
    body: [blo.map((v, k) => +(v * sc[k] / 1000).toFixed(4)), bhi.map((v, k) => +(v * sc[k] / 1000).toFixed(4))] } };
}
const cache = process.argv[2] || path.join(os.tmpdir(), 'step_cache'), only = process.argv.slice(3);
const OUT = path.join(ROOT, 'assets', 'nv', '3d', 'view');
fs.mkdirSync(cache, { recursive: true }); fs.mkdirSync(OUT, { recursive: true });

/* все записи M3D с габаритами первой подходящей модели (Ш, В, Г) */
const jobs = new Map();
const dimsOf = (key, m) => {
  if (!key.includes(':')) return m.dims;
  const [s, v] = key.split(':'), d = NV.dimOf(s, m, v); return d && d.v.Ш ? [d.v.Ш, d.v.В, d.v.Г] : m.dims;
};
for (const key in NV.M3D) for (const r of NV.M3D[key]) {
  const name = NV.view3d(r[3].split('/').pop());
  const models = key.includes(':') ? NV.PCH[key.split(':')[0]].variants[key.split(':')[1]].models : NV.UPP[key].models;
  const ms = models.filter(m => m.u === r[0] && m.kw[0] >= r[1] && m.kw[0] <= r[2]), all = ms.map(m => dimsOf(key, m)).filter(Boolean);
  const dims = all[0];
  if (!jobs.has(name) || (!jobs.get(name).dims && dims)) jobs.set(name, { src: r[3], dims, all });
}

function stepFile(src) {
  if (src[0] === '@') {                                       // ZIP на сайте
    const zip = path.join(ROOT, 'assets', 'nv', '3d', src.slice(1)), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stp'));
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
    const t0 = Date.now(), { file, tmp } = stepFile(job.src);
    let r = occt.ReadStepFile(new Uint8Array(fs.readFileSync(file)), { linearUnit: 'millimeter', linearDeflectionType: 'bounding_box_ratio', linearDeflection: 0.003, angularDeflection: 0.5 });
    if (r.success && !r.meshes.some(m => m.index.array.length)) {   // корпус сохранён поверхностями — запасное чтение через OCP (tools/nv/step_mesh.py)
      const js = path.join(os.tmpdir(), name + '.mesh.json');
      execFileSync(process.env.OCP_PYTHON || 'python3', [path.join(__dirname, 'step_mesh.py'), file, js], { stdio: 'inherit' });
      r = JSON.parse(fs.readFileSync(js)); r.success = true; fs.unlinkSync(js);
    }
    if (tmp) fs.rmSync(tmp, { recursive: true });
    if (!r.success) { console.log('НЕ ПРОЧИТАН', name); continue; }
    r.meshes = r.meshes.filter(m => !PACKING.test(m.name || ''));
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
    const raw = path.join(os.tmpdir(), name + '.raw.glb'); let M = orient(ext, job.dims, name); keypad(name, r.meshes, M); membrane(name, r.meshes, M); paint(name, r.meshes, M); const info = fit(name, r.meshes, M, job.dims, job.all); M = info.M;
    fs.writeFileSync(raw, glb(r.meshes, M)); fs.writeFileSync(out.replace(/\.glb$/, '.json'), JSON.stringify(info.meta));
    execFileSync('node', [gltfpack, '-i', raw, '-o', out, '-cc', '-vp', '16', '-kn', '-km', '-si', '0.25', '-slb', '-se', process.env.SE || '0.004'], { stdio: 'ignore' });
    fs.unlinkSync(raw); fs.chmodSync(out, 0o644);
    console.log(name, 'корпус', info.meta.model.join('×'), 'масштаб', info.meta.scale.join('/'), 'габариты STEP', ext.map(Math.round).join('×'), 'каталог', (job.dims || []).join('×'), tri, 'треуг.', Math.round(fs.statSync(out).size / 1024) + ' КБ', ((Date.now() - t0) / 1000).toFixed(0) + ' с');
  }
})();
