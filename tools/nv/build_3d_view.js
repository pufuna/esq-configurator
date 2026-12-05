/* Предпросмотр 3D-моделей корпусов НВ ПЧ/УПП: STEP → лёгкий GLB (assets/nv/3d/view/*.glb) для окна просмотра на сайте.
   Запуск из корня репозитория (зависимости ставятся во временную папку, в репозиторий не входят):
     npm i --prefix /tmp/occ occt-import-js gltfpack
     NODE_PATH=/tmp/occ/node_modules node tools/nv/build_3d_view.js [папка_кэша_STEP] [имя_файла_предпросмотра …]
   Для файлов, где корпус сохранён поверхностями, нужен ещё OCP: pip install cadquery-ocp (python — в переменной OCP_PYTHON).
   Источники: ZIP из assets/nv/3d (tools/nv/build_3d.py) и файлы облака ESQ (ESQ-770, F 790) — скачиваются в кэш.
   Ориентация: ось, длина которой ближе всего к высоте корпуса по каталогу, становится вертикальной, ближайшая к ширине — шириной;
   Где у корпуса верх, по габаритам не понять: FLIP — перевернуть (верх ↔ низ), ROT — доворот вокруг вертикали (градусы),
   если лицевая сторона смотрит не на зрителя. Заполнены по просмотру всех корпусов (контактный лист). */
const fs = require('fs'), path = require('path'), os = require('os'), { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
global.window = {}; require(path.join(ROOT, 'nv_data.js')); const NV = window.NV;
const FLIP = new Set([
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
  'ESQ_F770_IP54_4T_11-22kW': 180,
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
  'ESQ-230_2S_0.4-2.2kW_4T_0.75-4kW': [['x', 90]],
  'ESQ-230_2S_4kW_4T_5.5-7.5kW': [['x', 90]],
  'ESQ-230_2S_5.5kW_4T_11-15kW': [['x', 90]],
  'ESQ-GS9_200-400kW': [['y', -90], ['z', 90], ['y', 180]],
  'ESQ-GS9_450-630kW': [['y', -90], ['z', 90], ['y', 180]],
};
const cache = process.argv[2] || path.join(os.tmpdir(), 'step_cache'), only = process.argv.slice(3);
const OUT = path.join(ROOT, 'assets', 'nv', '3d', 'view');
fs.mkdirSync(cache, { recursive: true }); fs.mkdirSync(OUT, { recursive: true });

/* все записи M3D с габаритами первой подходящей модели (Ш, В, Г) */
const jobs = new Map();
const dimsOf = (key, m) => {
  if (!key.includes(':')) return m.dims;
  const [s, v] = key.split(':'), d = NV.dimOf(s, m, v); return (d && d.d) || m.dims;
};
for (const key in NV.M3D) for (const r of NV.M3D[key]) {
  const name = NV.view3d(r[3].split('/').pop());
  const models = key.includes(':') ? NV.PCH[key.split(':')[0]].variants[key.split(':')[1]].models : NV.UPP[key].models;
  const m = models.find(m => m.u === r[0] && m.kw[0] >= r[1] && m.kw[0] <= r[2]);
  const dims = m && dimsOf(key, m);
  if (!jobs.has(name) || (!jobs.get(name).dims && dims)) jobs.set(name, { src: r[3], dims });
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
    gm.push({ primitives: [{ attributes: at, indices: ia, material: mi[key] }] }); nodes.push({ mesh: gm.length - 1 });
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
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; let tri = 0;
    for (const m of r.meshes) { const p = m.attributes.position.array; tri += m.index.array.length / 3;
      for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p[i + k]); mx[k] = Math.max(mx[k], p[i + k]); } }
    const ext = mx.map((v, k) => v - mn[k]);
    const raw = path.join(os.tmpdir(), name + '.raw.glb'); fs.writeFileSync(raw, glb(r.meshes, orient(ext, job.dims, name)));
    execFileSync('node', [gltfpack, '-i', raw, '-o', out, '-cc', '-vp', '16', '-kn', '-si', '0.25'], { stdio: 'ignore' });
    fs.unlinkSync(raw); fs.chmodSync(out, 0o644);
    console.log(name, 'габариты STEP', ext.map(Math.round).join('×'), 'каталог', (job.dims || []).join('×'), tri, 'треуг.', Math.round(fs.statSync(out).size / 1024) + ' КБ', ((Date.now() - t0) / 1000).toFixed(0) + ' с');
  }
})();
