/* Круглые отверстия корпуса для окна 3D (tools/nv/build_3d_view.js): кабельные вводы, крепёжные и прочие — по граням B-rep STEP.
   occt-import-js отдаёт для каждой детали диапазоны треугольников граней исходной модели (brep_faces). Грань — часть цилиндра, если
   все нормали перпендикулярны одной оси (собственный вектор), а точки в плоскости, поперечной оси, лежат на окружности (МНК).
   Отверстие — вогнутый цилиндр (нормали к оси); в CAD оно обычно из 2–4 граней — они склеиваются по оси, радиусу и стыку по длине.
   Остаются отверстия, открытые наружу: луч из торца вдоль оси ни во что не упирается (внутренние отверстия плат и крепежа отсеиваются).
   Окно 3D рисует по этим данным ровные кромки (сетку GLB упрощает gltfpack — окружность там многоугольник) и подписывает диаметр. */
'use strict';
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a); return a.map(x => x / l); };

function eig3(C) {   // симметричная 3×3, метод Якоби: собственные значения по возрастанию с векторами
  let a = C.map(r => r.slice()), v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const mul = (A, B) => A.map(r => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j])), T = M => [0, 1, 2].map(i => [0, 1, 2].map(j => M[j][i]));
  for (let it = 0; it < 60; it++) {
    let p = 0, q = 1; for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) if (Math.abs(a[i][j]) > Math.abs(a[p][q])) { p = i; q = j; }
    if (Math.abs(a[p][q]) < 1e-12) break;
    const th = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
    const J = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; J[p][p] = J[q][q] = c; J[p][q] = s; J[q][p] = -s;
    a = mul(T(J), mul(a, J)); v = mul(v, J);
  }
  return [0, 1, 2].map(i => ({ val: a[i][i], vec: [v[0][i], v[1][i], v[2][i]] })).sort((x, y) => x.val - y.val);
}
const det3 = M => M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);

/* вогнутые цилиндрические грани детали: ось, центр (точка на оси), радиус, охват по углу, пределы по оси (мм STEP) */
function concaveCylinders(m) {
  const P = m.attributes.position.array, I = m.index.array, out = [];
  for (const f of m.brep_faces || []) {
    const tris = [], vs = new Set();
    for (let t = f.first; t <= f.last; t++) {
      const ia = I[3 * t], ib = I[3 * t + 1], ic = I[3 * t + 2];
      const pa = [P[3 * ia], P[3 * ia + 1], P[3 * ia + 2]], pb = [P[3 * ib], P[3 * ib + 1], P[3 * ib + 2]], pc = [P[3 * ic], P[3 * ic + 1], P[3 * ic + 2]];
      const n = cross(sub(pb, pa), sub(pc, pa)), l = Math.hypot(...n); if (l < 1e-9) continue;
      tris.push([n.map(x => x / l), [(pa[0] + pb[0] + pc[0]) / 3, (pa[1] + pb[1] + pc[1]) / 3, (pa[2] + pb[2] + pc[2]) / 3]]); vs.add(ia); vs.add(ib); vs.add(ic);
    }
    if (tris.length < 6) continue;
    const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; for (const [n] of tris) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i][j] += n[i] * n[j];
    const e = eig3(C);
    if (e[1].val < 0.05 * tris.length || e[0].val > 0.02 * tris.length) continue;   // плоскость или не цилиндр
    const ax = unit(e[0].vec), u = unit(cross(ax, Math.abs(ax[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), w = cross(ax, u);
    const q = [...vs].map(i => { const p = [P[3 * i], P[3 * i + 1], P[3 * i + 2]]; return [dot(p, u), dot(p, w), dot(p, ax)]; });
    let Sx = 0, Sy = 0, Sxx = 0, Syy = 0, Sxy = 0, Sxz = 0, Syz = 0, Sz = 0; const n = q.length;
    for (const [x, y] of q) { const z = x * x + y * y; Sx += x; Sy += y; Sxx += x * x; Syy += y * y; Sxy += x * y; Sxz += x * z; Syz += y * z; Sz += z; }
    const A = [[Sxx, Sxy, Sx], [Sxy, Syy, Sy], [Sx, Sy, n]], B = [Sxz, Syz, Sz], D = det3(A); if (Math.abs(D) < 1e-9) continue;
    const s = [0, 1, 2].map(k => det3(A.map((r, i) => r.map((v, j) => j === k ? B[i] : v))) / D);
    const cx = s[0] / 2, cy = s[1] / 2, R = Math.sqrt(s[2] + cx * cx + cy * cy);
    if (!(R > 0.5 && R < 150)) continue;
    if (Math.sqrt(q.reduce((a, [x, y]) => a + (Math.hypot(x - cx, y - cy) - R) ** 2, 0) / n) > 0.03 * R + 0.05) continue;
    let conc = 0; for (const [nn, cen] of tris) conc += Math.sign(dot(nn, u) * (dot(cen, u) - cx) + dot(nn, w) * (dot(cen, w) - cy));
    if (conc >= 0) continue;                                                    // нормали наружу — вал, бобышка, скругление снаружи
    const ang = q.map(([x, y]) => Math.atan2(y - cy, x - cx)).sort((a, b) => a - b);
    let gap = 0; for (let i = 0; i < ang.length; i++) gap = Math.max(gap, i ? ang[i] - ang[i - 1] : ang[0] + 2 * Math.PI - ang[ang.length - 1]);
    const zs = q.map(p => p[2]);
    out.push({ ax, R, span: 2 * Math.PI - gap, z0: Math.min(...zs), z1: Math.max(...zs), vs, c: [0, 1, 2].map(k => cx * u[k] + cy * w[k]) });
  }
  return out;
}

/* склейка граней одного отверстия: ось параллельна, ось совпадает, радиус тот же, по длине стыкуются или перекрываются */
function merge(ps) {
  const holes = [];
  for (const p of ps.sort((a, b) => b.span - a.span)) {
    const g = holes.find(g => {
      if (Math.abs(Math.abs(dot(g.ax, p.ax)) - 1) > 2e-3 || Math.abs(g.R - p.R) > 0.02 * p.R + 0.05) return false;
      const d = sub(p.c, g.c), al = dot(d, g.ax); if (Math.hypot(...d.map((v, k) => v - al * g.ax[k])) > 0.03 * p.R + 0.1) return false;
      const s = Math.sign(dot(g.ax, p.ax)), z0 = s > 0 ? p.z0 : -p.z1, z1 = s > 0 ? p.z1 : -p.z0, off = dot(p.c, g.ax) - dot(g.c, g.ax);
      return z0 - off <= g.z1 + 0.3 && z1 - off >= g.z0 - 0.3;           // (смещение центров по оси учтено)
    });
    if (!g) { holes.push({ ax: p.ax, R: p.R, c: p.c, z0: p.z0, z1: p.z1, span: p.span, mesh: p.mesh }); continue; }
    const s = Math.sign(dot(g.ax, p.ax)), off = dot(p.c, g.ax) - dot(g.c, g.ax);
    g.z0 = Math.min(g.z0, (s > 0 ? p.z0 : -p.z1) - off); g.z1 = Math.max(g.z1, (s > 0 ? p.z1 : -p.z0) - off); g.span += p.span;
  }
  return holes.filter(h => h.span > 5.2);                                // ≥ 300° по окружности — отверстие, а не скругление
}

/* луч из точки o по направлению d (единичный): упирается ли во что-нибудь из сеток (кроме совсем рядом) */
function blockedFactory(meshes) {
  const T = []; for (const m of meshes) { const P = m.attributes.position.array, I = m.index.array; for (let i = 0; i < I.length; i++) T.push(P[3 * I[i]], P[3 * I[i] + 1], P[3 * I[i] + 2]); }
  const tri = new Float64Array(T), n = tri.length / 9, sph = new Float64Array(n * 4);
  for (let t = 0; t < n; t++) {
    const o = t * 9, cx = (tri[o] + tri[o + 3] + tri[o + 6]) / 3, cy = (tri[o + 1] + tri[o + 4] + tri[o + 7]) / 3, cz = (tri[o + 2] + tri[o + 5] + tri[o + 8]) / 3;
    let r = 0; for (let k = 0; k < 9; k += 3) r = Math.max(r, Math.hypot(tri[o + k] - cx, tri[o + k + 1] - cy, tri[o + k + 2] - cz));
    sph.set([cx, cy, cz, r], t * 4);
  }
  return (o, d) => {
    for (let t = 0; t < n; t++) {
      const s = t * 4, wx = sph[s] - o[0], wy = sph[s + 1] - o[1], wz = sph[s + 2] - o[2], r = sph[s + 3], al = wx * d[0] + wy * d[1] + wz * d[2];
      if (al < -r) continue;
      const px = wx - al * d[0], py = wy - al * d[1], pz = wz - al * d[2]; if (px * px + py * py + pz * pz > r * r) continue;
      const b = t * 9, e1 = [tri[b + 3] - tri[b], tri[b + 4] - tri[b + 1], tri[b + 5] - tri[b + 2]], e2 = [tri[b + 6] - tri[b], tri[b + 7] - tri[b + 1], tri[b + 8] - tri[b + 2]];
      const pv = cross(d, e2), de = dot(e1, pv); if (Math.abs(de) < 1e-12) continue;
      const tv = [o[0] - tri[b], o[1] - tri[b + 1], o[2] - tri[b + 2]], uu = dot(tv, pv) / de; if (uu < 0 || uu > 1) continue;
      const qv = cross(tv, e1), vv = dot(d, qv) / de; if (vv < 0 || uu + vv > 1) continue;
      if (dot(e2, qv) / de > 0.05) return true;
    }
    return false;
  };
}

/* отверстия, открытые наружу: [{ c: центр торца (мм STEP), n: наружу вдоль оси, d: диаметр, h: глубина, both: открыто с обеих сторон, mesh }] */
function findHoles(meshes) {
  const ps = []; meshes.forEach((m, i) => { for (const p of concaveCylinders(m)) ps.push(Object.assign(p, { mesh: i })); });
  const holes = merge(ps).filter(h => 2 * h.R >= 2.5), blocked = blockedFactory(meshes), out = [];
  for (const h of holes) {
    const ends = [[h.z1, h.ax], [h.z0, h.ax.map(v => -v)]].map(([z, n]) => {
      const c = h.c.map((v, k) => v + z * h.ax[k]), u = unit(cross(h.ax, Math.abs(h.ax[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), w = cross(h.ax, u);
      // открыто, если наружу уходят лучи из центра и из шести точек у края (отверстие за решёткой видно лишь в щели — не годится)
      const pts = [c, ...[0, 1, 2, 3, 4, 5].map(i => { const a = i * Math.PI / 3; return c.map((v, k) => v + 0.85 * h.R * (Math.cos(a) * u[k] + Math.sin(a) * w[k])); })];
      return { c, n, open: pts.every(p => !blocked(p.map((v, k) => v + n[k] * 0.3), n)) };
    }).filter(e => e.open);
    if (!ends.length) continue;
    out.push({ c: ends[0].c, n: ends[0].n, d: 2 * h.R, h: h.z1 - h.z0, both: ends.length === 2, mesh: h.mesh });
  }
  // ступенчатое отверстие (Ø3 → Ø5 → Ø4 на одной оси): оставить то, что снаружи, — его торец дальше всех вдоль n
  return out.filter(a => !out.some(b => b !== a && dot(a.n, b.n) > 0.999 && (() => {
    const d = sub(b.c, a.c), al = dot(d, a.n);
    return al > 0.05 && al < 40 && Math.hypot(...d.map((v, k) => v - al * a.n[k])) < 0.6;
  })()));
}
module.exports = { findHoles, concaveCylinders, merge };
