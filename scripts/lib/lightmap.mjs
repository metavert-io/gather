// From a cooked set to light maps: which point of the set lies under every texel, how much light each source sends there
// (daedala/solvers/lightbake), and small images a page can stream.
import { createLightBaker } from 'daedala/solvers/lightbake';
import sharp from 'sharp';

// Every closed polygon as triangles, with its material and part. geo: a cooked Geometry with `mat` (str) on its prims.
export function soup(geo) {
  const P = geo.points.data('P'), N = geo.points.has('N') ? geo.points.data('N') : null, mat = geo.prims.data('mat'), start = geo.primStart, vp = geo.vertPoint, tris = [], owner = [];
  for (let p = 0; p < geo.primCount; p++) if (geo.primClosed[p]) for (let v = start[p] + 1; v + 1 < start[p + 1]; v++) { tris.push(vp[start[p]], vp[v], vp[v + 1]); owner.push(p); }
  return { P, N, index: new Uint32Array(tris), owner: new Uint32Array(owner), mat, points: P.length / 3 };
}

// The texels a mesh covers in its light map: for each, where it is and which way it faces.
export function texels(s, uv, res, { from = 0, to = s.index.length / 3 } = {}) {
  const at = new Int32Array(res * res).fill(-1), pts = [], nrm = [], tri = [], best = new Float32Array(res * res).fill(-1e9);
  const put = (x, y, t, a, b, c, inside) => {
    const k = y * res + x; if (inside <= best[k]) return; best[k] = inside;
    const [i, j, l] = [s.index[3 * t], s.index[3 * t + 1], s.index[3 * t + 2]], p = [0, 0, 0], n = [0, 0, 0];
    for (let q = 0; q < 3; q++) { p[q] = a * s.P[3 * i + q] + b * s.P[3 * j + q] + c * s.P[3 * l + q]; if (s.N) n[q] = a * s.N[3 * i + q] + b * s.N[3 * j + q] + c * s.N[3 * l + q]; }
    const e = [0, 1, 2].map(q => s.P[3 * j + q] - s.P[3 * i + q]), f = [0, 1, 2].map(q => s.P[3 * l + q] - s.P[3 * i + q]), g = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const m = s.N && Math.hypot(...n) > 0.2 ? n : g, len = Math.hypot(...m) || 1; let o = at[k];
    if (o < 0) { o = at[k] = tri.length; tri.push(t); pts.push(0, 0, 0); nrm.push(0, 0, 0); } else tri[o] = t;
    for (let q = 0; q < 3; q++) { pts[3 * o + q] = p[q]; nrm[3 * o + q] = m[q] / len; }
  };
  for (let t = from; t < to; t++) {
    const [i, j, l] = [s.index[3 * t], s.index[3 * t + 1], s.index[3 * t + 2]], U = [i, j, l].map(v => [uv[2 * v] * res - 0.5, uv[2 * v + 1] * res - 0.5]);
    const d = (U[1][0] - U[0][0]) * (U[2][1] - U[0][1]) - (U[2][0] - U[0][0]) * (U[1][1] - U[0][1]); if (Math.abs(d) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(...U.map(u => u[0])) - 0.5)), x1 = Math.min(res - 1, Math.ceil(Math.max(...U.map(u => u[0])) + 0.5)), y0 = Math.max(0, Math.floor(Math.min(...U.map(u => u[1])) - 0.5)), y1 = Math.min(res - 1, Math.ceil(Math.max(...U.map(u => u[1])) + 0.5));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      let b = ((x - U[0][0]) * (U[2][1] - U[0][1]) - (U[2][0] - U[0][0]) * (y - U[0][1])) / d, c = ((U[1][0] - U[0][0]) * (y - U[0][1]) - (x - U[0][0]) * (U[1][1] - U[0][1])) / d, a = 1 - b - c; const m = Math.min(a, b, c);
      if (m >= -1e-6) { put(x, y, t, a, b, c, 1); continue; }
      // a texel whose middle just misses the face but whose edge touches it: lit at the nearest point of the face
      const g = Math.max(Math.hypot(U[1][0] - U[0][0], U[1][1] - U[0][1]), Math.hypot(U[2][0] - U[0][0], U[2][1] - U[0][1]), 1e-6); if (m * Math.abs(d) / g < -0.75) continue;
      a = Math.max(a, 0); b = Math.max(b, 0); c = Math.max(c, 0); const w = a + b + c; put(x, y, t, a / w, b / w, c / w, m);
    }
  }
  return { at, points: new Float32Array(pts), normals: new Float32Array(nrm), tri: new Uint32Array(tri), count: tri.length };
}

// Fill the empty texels round every chart from their neighbours, so filtering never reads black
export function spread(map, at, res, rounds = 8) {
  const has = Uint8Array.from(at, v => (v >= 0 ? 1 : 0));
  for (let r = 0; r < rounds; r++) { const add = [];
    for (let y = 0; y < res; y++) for (let x = 0; x < res; x++) { const k = y * res + x; if (has[k]) continue; let n = 0; const c = [0, 0, 0];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= res || Y >= res) continue; const q = Y * res + X; if (!has[q]) continue; n++; for (let i = 0; i < 3; i++) c[i] += map[3 * q + i]; }
      if (n) add.push(k, c[0] / n, c[1] / n, c[2] / n); }
    if (!add.length) break;
    for (let i = 0; i < add.length; i += 4) { has[add[i]] = 1; for (let c = 0; c < 3; c++) map[3 * add[i] + c] = add[i + 1 + c]; } }
  return map;
}

// A rare path that found the fire leaves one texel far brighter than all round it: such a texel is brought down to its
// neighbours' middle (only texels near in space and facing the same way count, so a real edge of light stays)
export function despeckle(map, t, res, { times = 2, near = 0.09 } = {}) {
  const lum = k => map[3 * k] * 0.3 + map[3 * k + 1] * 0.6 + map[3 * k + 2] * 0.1, out = Float32Array.from(map); let n = 0;
  for (let y = 0; y < res; y++) for (let x = 0; x < res; x++) { const k = y * res + x, o = t.at[k]; if (o < 0) continue; const v = [];
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const X = x + i, Y = y + j; if ((!i && !j) || X < 0 || Y < 0 || X >= res || Y >= res) continue; const q = Y * res + X, p = t.at[q]; if (p < 0) continue;
      if (t.normals[3 * o] * t.normals[3 * p] + t.normals[3 * o + 1] * t.normals[3 * p + 1] + t.normals[3 * o + 2] * t.normals[3 * p + 2] < 0.8 || Math.hypot(t.points[3 * o] - t.points[3 * p], t.points[3 * o + 1] - t.points[3 * p + 1], t.points[3 * o + 2] - t.points[3 * p + 2]) > near) continue; v.push([lum(q), q]); }
    if (v.length < 6) continue; v.sort((a, b) => a[0] - b[0]); const mid = v[v.length >> 1], hi = v[Math.floor(v.length * 0.8)][0]; if (lum(k) > Math.max(mid[0] * times, hi * 1.25)) { n++; for (let c = 0; c < 3; c++) out[3 * k + c] = map[3 * mid[1] + c]; } }
  out.changed = n; return out;
}

// Smooth the last of the noise along the surface: texels near each other in space and facing the same way, in the log of the
// light so an edge between bright and dark stays
export function smooth(map, t, res, { radius = 2, near = 0.05, rounds = 1 } = {}) {
  let src = map;
  for (let r = 0; r < rounds; r++) { const out = new Float32Array(src.length), step = 1 << r;
    for (let y = 0; y < res; y++) for (let x = 0; x < res; x++) { const k = y * res + x, o = t.at[k]; if (o < 0) continue; let W = 0; const c = [0, 0, 0], l0 = Math.log(1e-4 + src[3 * k] + src[3 * k + 1] + src[3 * k + 2]);
      for (let j = -radius; j <= radius; j++) for (let i = -radius; i <= radius; i++) { const X = x + i * step, Y = y + j * step; if (X < 0 || Y < 0 || X >= res || Y >= res) continue; const q = Y * res + X, p = t.at[q]; if (p < 0) continue;
        const dn = t.normals[3 * o] * t.normals[3 * p] + t.normals[3 * o + 1] * t.normals[3 * p + 1] + t.normals[3 * o + 2] * t.normals[3 * p + 2]; if (dn < 0.8) continue;
        const d = Math.hypot(t.points[3 * o] - t.points[3 * p], t.points[3 * o + 1] - t.points[3 * p + 1], t.points[3 * o + 2] - t.points[3 * p + 2]); if (d > near * step) continue;
        const l = Math.log(1e-4 + src[3 * q] + src[3 * q + 1] + src[3 * q + 2]) - l0, w = Math.exp(-(i * i + j * j) / (radius * radius) - l * l * 12); W += w; for (let n = 0; n < 3; n++) c[n] += w * src[3 * q + n]; }
      for (let n = 0; n < 3; n++) out[3 * k + n] = c[n] / W; }
    src = out; }
  return src;
}

// Light as 8-bit pictures: the log of it, so a dim corner has as many steps as the furnace's own bricks. -> { data, most }
export const LOG = 10;   // stops above 1 lux-ish (the page's shader uses the same)
export async function lightImage(map, res, file, { quality = 90 } = {}) {
  let most = 0; for (const v of map) if (v > most) most = v;
  const k = most / 2 ** LOG, px = Buffer.alloc(res * res * 3); let seed = 1;
  for (let i = 0; i < map.length; i++) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; px[i] = Math.max(0, Math.min(255, Math.floor(Math.log2(1 + Math.max(map[i], 0) / k) / Math.log2(1 + 2 ** LOG) * 255 + seed / 4294967296))); }
  const info = await sharp(px, { raw: { width: res, height: res, channels: 3 } }).webp({ quality, effort: 5, smartSubsample: true }).toFile(file);
  return { most, bytes: info.size };
}

export { createLightBaker };
