/* компоненты связности меша (вершины свариваются по положению с точностью 0,01 мм): массивы смещений треугольников в index */
module.exports = function comps(m) {
  const p = m.attributes.position.array, I = m.index.array, key = new Map(), id = new Int32Array(p.length / 3);
  for (let j = 0; j < p.length / 3; j++) { const k = Math.round(p[3 * j] * 1e2) + ',' + Math.round(p[3 * j + 1] * 1e2) + ',' + Math.round(p[3 * j + 2] * 1e2); if (!key.has(k)) key.set(k, key.size); id[j] = key.get(k); }
  const par = Int32Array.from({ length: key.size }, (_, i) => i), f = x => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  for (let t = 0; t < I.length; t += 3) { const a = f(id[I[t]]); par[f(id[I[t + 1]])] = a; par[f(id[I[t + 2]])] = a; }
  const g = new Map(); for (let t = 0; t < I.length; t += 3) { const r = f(id[I[t]]); if (!g.has(r)) g.set(r, []); g.get(r).push(t); }
  return [...g.values()];
};
