// The piece's outer skin as a small table over s, for what rides on it (chips, canes) and for the light it gives: refreshed whenever the piece changes.
//   row 0: r, y, how far turned, C;   row 1: the normal's r and y, metres of wall per metre of s, metres per unit of w;   row 2: how bright the glass is there (linear sRGB, cd/m^2)
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { glowing, transmitted } from 'daedala/solvers/glassoptics';

export const CELLS = 256, LONG = 0.30;   // (the skin is 17 cm long at the start and is never longer than this in s)
const { float, int, ivec2, mix, textureLoad, clamp, floor } = TSL;

// what clear glass gives out and takes away, by its heat: per metre, linear sRGB
const thin = Array.from({ length: 91 }, (_, i) => { const c = 400 + i * 10; return [...glowing('clear', 1e-3, c).map(v => v * 1e3), ...transmitted('clear', 1e-2, c).map(v => -100 * Math.log(Math.max(v, 1e-9)))]; });

// and coloured glass (cobalt, if nobody says otherwise), by how thick it lies (from 0.01 mm on, each step a quarter more) and its heat. It gives out far more than clear glass does: a tenth of a millimetre of it more than a centimetre of that
const FROM = 1e-5, BY = 1.25, STEPS = 26, HEATS = 46, tableOf = glass => Array.from({ length: STEPS * HEATS }, (_, i) => { const d = FROM * BY ** Math.floor(i / HEATS), c = 400 + (i % HEATS) * 20; return [...glowing(glass, d, c), ...transmitted(glass, d, c)]; });
const coloured = (table, metres, celsius, out) => { const x = Math.min(Math.max(Math.log(metres / FROM) / Math.log(BY), 0), STEPS - 1.001), y = Math.min(Math.max((celsius - 400) / 20, 0), HEATS - 1.001), i = Math.floor(x), j = Math.floor(y), k = x - i, l = y - j, a = table[i * HEATS + j], b = table[i * HEATS + j + 1], c = table[(i + 1) * HEATS + j], d = table[(i + 1) * HEATS + j + 1]; for (let e = 0; e < 6; e++) out[e] = (a[e] * (1 - l) + b[e] * l) * (1 - k) + (c[e] * (1 - l) + d[e] * l) * k; return out; };

export function createSkin(recording) {
  const data = new Float32Array(CELLS * 3 * 4), tex = new THREE.DataTexture(data, CELLS, 3, THREE.RGBAFormat, THREE.FloatType); tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.needsUpdate = true;
  const read = (row, s) => { const x = clamp(s.div(LONG).mul(CELLS - 1), 0, CELLS - 1.001).toVar(), i = int(floor(x)).toVar(); return mix(textureLoad(tex, ivec2(i, int(row))), textureLoad(tex, ivec2(i.add(1), int(row))), x.sub(float(i))); };
  const J = recording.meta.M + 1, N = recording.meta.N, hot = new Float64Array(J), long = new Float64Array(J), of = new Float64Array(6), by = new Float64Array(6); let table = tableOf('cobalt'), second = null; const api = {
    // (other: the second of two glasses, which lie side by side)
    tex, data, read, dye(glass, other = null) { table = tableOf(glass); second = other && tableOf(other); },
    // one place on the skin now, on the CPU: { r, y, turn, celsius, nr, ny, stretch, depth }
    at(s) { const x = Math.min(Math.max(s / LONG * (CELLS - 1), 0), CELLS - 1.001), i = Math.floor(x), k = x - i, g = (row, c) => data[(row * CELLS + i) * 4 + c] * (1 - k) + data[(row * CELLS + i + 1) * 4 + c] * k; return { r: g(0, 0), y: g(0, 1), turn: g(0, 2), celsius: g(0, 3), nr: g(1, 0), ny: g(1, 1), stretch: g(1, 2), depth: g(1, 3) }; },
    // and how bright the glass is there: [r, g, b], as in row 2
    lit(s) { const x = Math.min(Math.max(s / LONG * (CELLS - 1), 0), CELLS - 1.001), i = Math.floor(x), k = x - i, o = (2 * CELLS + i) * 4; return [0, 1, 2].map(c => data[o + c] * (1 - k) + data[o + 4 + c] * k); },
    end: 0,
    // its outer skin from tip to lip: [{ r, y }]
    outline: () => Array.from({ length: N + 1 }, (_, i) => ({ r: recording.shape.r[i * J], y: recording.shape.y[i * J] })),
    // coat: s => { share (metres of blue to each metre that a unit of w is there), cover (how much of the skin has any), other (how much of it is the second of two glasses) }, or none: how the coloured chips lie in it
    refresh(dense = 12, coat = null) {
      const { r, y, s, turn, celsius, w } = recording.shape; let i = 1; api.end = s[N * J];
      for (let c = 0; c < CELLS; c++) {
        const at = c / (CELLS - 1) * LONG; while (i < N && s[i * J] < at) i++; const a = (i - 1) * J, b = i * J, k = Math.min(Math.max((at - s[a]) / Math.max(s[b] - s[a], 1e-9), 0), 1), f = v => v[a] + (v[b] - v[a]) * k, o = 4 * c, o1 = 4 * (CELLS + c), o2 = 4 * (2 * CELLS + c);
        data[o] = f(r); data[o + 1] = f(y); data[o + 2] = f(turn);
        // (what a chip feels: the skin's own heat. And what one sees of it, square on: all that both walls give out, layer by layer, less what lies before each, neither wall deeper than the axis.
        // dense: how much more iron it has than the measured glass. Glass this clear shows its heart: told by its skin's heat alone it was up to thirteen times too dark for whatever stood by it)
        const heat = celsius[a] + (celsius[b] - celsius[a]) * k, most = Math.max(data[o], 0.03); let far = 0, m = 0; for (let j = 1; j < J && far < most; j++) { const d = Math.min(Math.hypot(r[a + j] - r[a + j - 1], y[a + j] - y[a + j - 1]), most - far), T = (celsius[a + j] + celsius[a + j - 1] + (celsius[b + j] - celsius[a + j] + celsius[b + j - 1] - celsius[a + j - 1]) * k) / 2; far += d; hot[m] = Math.min(Math.max((T - 400) / 10, 0), 89.999); long[m++] = d * dense; }
        // (its colour lies in its very skin, of the far wall as of the near one)
        const depth = Math.hypot(r[a + 1] - r[a], y[a + 1] - y[a]) / Math.max(w[a + 1] - w[a], 1e-9), q_ = coat?.(at), much = q_ ? q_.cover : 0; if (much > 0) { coloured(table, q_.share * depth / much, heat, of); if (second && q_.other > 0) { coloured(second, q_.share * depth / much, heat, by); for (let e = 0; e < 6; e++) of[e] += (by[e] - of[e]) * q_.other; } }
        const lit = much > 0 ? [of[0] * much, of[1] * much, of[2] * much] : [0, 0, 0], layer = n => { const q = Math.floor(hot[n]), x = hot[n] - q, A = thin[q], B = thin[q + 1]; for (let e = 0; e < 3; e++) lit[e] = lit[e] * Math.exp(-(A[e + 3] + (B[e + 3] - A[e + 3]) * x) * long[n]) + (A[e] + (B[e] - A[e]) * x) * long[n]; }; for (let n = 0; n < m; n++) layer(n); for (let n = m - 1; n >= 0; n--) layer(n); if (much > 0) for (let e = 0; e < 3; e++) lit[e] = lit[e] * (1 - much + much * of[e + 3]) + of[e] * much;
        data[o + 3] = heat;
        // the normal, from the nodes either side
        const p = Math.max(0, i - 2) * J, q = Math.min(N, i + 1) * J; let tr = r[q] - r[p], ty = y[q] - y[p]; const l = Math.hypot(tr, ty) || 1; tr /= l; ty /= l; data[o1] = at < 1e-3 ? 0 : ty; data[o1 + 1] = at < 1e-3 ? -1 : -tr;
        data[o1 + 2] = Math.hypot(r[b] - r[a], y[b] - y[a]) / Math.max(s[b] - s[a], 1e-9); data[o1 + 3] = depth;
        const here = at <= s[N * J] + LONG / CELLS; for (let e = 0; e < 3; e++) data[o2 + e] = here ? lit[e] : 0; data[o2 + 3] = 0;
      }
      tex.needsUpdate = true; return api;
    },
  };
  return api;
}
