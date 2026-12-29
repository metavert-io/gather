// How a cold chip of coloured glass warms on a hot gather, worked out, and the page's rule for it (LAG, web/src/layer.js) held against that. Prints a table; takes a few seconds.
//   node scripts/chips.mjs [--cover 0.55] [--lay 4.5] [--fine 1]
// The chip: a round lump on its flat side, as high as it is wide in half (chipOf, layer.js), in full touch with the glass; its neighbours stand round it, so no heat goes through the side of the cell it has to itself (cover: how
// much of the skin they cover). It lies there for `lay` seconds in the shop's air, and then the furnace shines and blows on every free face of it. Heat goes through the glass at 1.6 W/m K; how the skin itself
// warms, farther from any chip, is the recording's. What is written down is the heat of the outer 0.3 mm, which is all one sees of glass so dark (`seen`), and that of the whole lump and as much again under it, which has to go soft (`soft`)
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { unpack } from '../making/pack.js';
import { chipHeat, chipOf } from '../web/src/layer.js';

const opt = { cover: '0.55', lay: '4.5', fine: '1' }; for (let i = 2; i < process.argv.length; i += 2) { const k = process.argv[i].replace(/^--/, ''); if (!(k in opt)) { console.log(`no option --${k}`); process.exit(1); } opt[k] = process.argv[i + 1]; }
const ALPHA = 5.2e-7, K = 1.6, SIGMA = 5.67e-8, ROOM = 40, FIRE = { celsius: 1200, blows: 40 }, WHEN = [0, 1, 2, 3, 4, 6, 8, 10, 12], data = new URL('../web/public/data/', import.meta.url);

// ---- the recording's skin and what is 4 mm under it, a mean over five places of the body
const meta = JSON.parse(readFileSync(new URL('making.json', data))), q = unpack(new Uint8Array(gunzipSync(readFileSync(new URL('making.pack', data)))), meta), J = meta.M + 1, all = (meta.N + 1) * J, melt = meta.stages.find(s => s.name === 'melt').from;
const skinAt = t => { const i = Math.max(meta.times.findIndex(x => x >= melt + t), 1), k = Math.min(Math.max((melt + t - meta.times[i - 1]) / (meta.times[i] - meta.times[i - 1]), 0), 1), v = (f, n) => q[f][(i - 1) * all + n] * (1 - k) + q[f][i * all + n] * k; let sum = 0; for (const s of [0.02, 0.05, 0.08, 0.10, 0.12]) { let n = 0; while (n < meta.N && v('s', n * J) < s) n++; sum += v('celsius', n * J); } return sum / 5; };

// ---- one chip, second by second
function warms(size) {
  const { R, thick: h } = chipOf({ size }), dx = 0.0002 / +opt.fine, nr = Math.max(Math.round(R / Math.sqrt(+opt.cover) / dx), 4), deep = Math.round(0.016 / dx), nz = deep + Math.ceil(h / dx), at = (i, j) => j * nr + i, T = new Float64Array(nr * nz), next = new Float64Array(nr * nz), is = new Uint8Array(nr * nz), skin = skinAt(0);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nr; i++) { const r = (i + 0.5) * dx, z = (j + 0.5 - deep) * dx; if (z < 0) { is[at(i, j)] = 1; T[at(i, j)] = skin + 15 * Math.min(-z / 0.004, 1); } else if ((r / R) ** 2 + (z / h) ** 2 < 1) { is[at(i, j)] = 2; T[at(i, j)] = ROOM; } }
  // (how near a cell is to the free face: straight up, and out along r)
  const near = (i, j) => { let n = 0; while (j + n < nz && is[at(i, j + n)] === 2) n++; let m = 0; while (i + m < nr && is[at(i + m, j)] === 2) m++; return Math.min(n, m) * dx; }, mean = pick => { let s = 0, w = 0; for (let j = 0; j < nz; j++) for (let i = 0; i < nr; i++) if (pick(i, j)) { s += T[at(i, j)] * (i + 0.5); w += i + 0.5; } return s / w; };
  const shell = new Uint8Array(nr * nz); for (let j = deep; j < nz; j++) for (let i = 0; i < nr; i++) if (is[at(i, j)] === 2 && near(i, j) <= 0.0003 + dx / 2) shell[at(i, j)] = 1;
  const lump = (i, j) => is[at(i, j)] === 2 || (is[at(i, j)] === 1 && (i + 0.5) * dx < R && j >= deep - Math.round(h / 2 / dx)), out = [], dt = 0.2 * dx * dx / ALPHA; let t = -opt.lay, k = 0;
  while (k < WHEN.length) {
    if (t >= WHEN[k] - 1e-9) { out.push({ t: WHEN[k], seen: mean((i, j) => shell[at(i, j)]), soft: mean(lump) }); k++; }
    const world = t < 0 ? ROOM : FIRE.celsius, blows = t < 0 ? 12 : FIRE.blows;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nr; i++) { const c = at(i, j); if (!is[c]) continue; const v = T[c], r = i + 0.5; let sum = 0; const face = (n, area) => { sum += area * (n >= 0 && is[n] ? (T[n] - v) * K / dx : blows * (world - v) + 0.9 * SIGMA * ((world + 273) ** 4 - (v + 273) ** 4)); }; if (i > 0) face(at(i - 1, j), i / r); if (i < nr - 1) face(at(i + 1, j), (i + 1) / r); if (j > 0) face(at(i, j - 1), 1); face(j < nz - 1 ? at(i, j + 1) : -1, 1); next[c] = v + sum / dx * ALPHA / K * dt; }
    T.set(next); t += dt;
  } return out;
}
let worst = { seen: 0, soft: 0 }; for (const what of ['seen', 'soft']) {
  console.log(`\n${what}, C: worked out / by the rule, after so many seconds in the fire (the skin between them: ${WHEN.map(t => `${t} s ${skinAt(t).toFixed(0)}`).join(', ')})`);
  for (const size of [0.0016, 0.0024, 0.0036, 0.0050, 0.0064]) { const h = chipOf({ size }).thick * 1e3, rows = warms(size); console.log(`  ${(size * 1e3).toFixed(1)} mm chip, ${h.toFixed(2)} high: ` + rows.map(r => { const by = chipHeat(skinAt(r.t), h, r.t, what); worst[what] = Math.max(worst[what], Math.abs(by - r[what])); return `${r.t} s ${r[what].toFixed(0)}/${by.toFixed(0)}`; }).join('  ')); }
}
console.log(`\nat most ${worst.seen.toFixed(0)} C (seen) and ${worst.soft.toFixed(0)} C (soft) off`);
