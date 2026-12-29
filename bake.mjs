// The shop for the page: cook the scene, light it (each source on its own), and write web/public/data/.
//   node bake.mjs [--quick] [--only near,mid,far,kiln,door,slab,wear] [--again]
//     quick: fewer rays and smaller maps, for trying a layout (about 15 s; the full one a few minutes)
//     only: just these; the rest of the last bake is kept as it is (for trying one thing: bake it all before showing anyone)
//     again: use the light the last bake of the same shop traced (kept in .daedala/light/), for trying how it is smoothed
//   shop.json          sets, their groups by material, sizes, the light maps' brightest values, what made them
//   <set>.pack       positions f32 x3, normals i8 x4, uv f32 x2, uv1 u16 x2, indices u32
//   <set>-<source>.webp   the light one source sends to every texel (log-coded, see scripts/lib/lightmap.mjs)
//   The annealing oven (kiln) is lit as it stands open, and its door as it hangs shut; both by the wires in it as well (`coils`, at full power), and not by the lamps that are out whenever it is seen
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { graph, cook, getGpu, closeGpu, recordOutput } from 'daedala';
import { blackbody } from 'daedala/solvers/glassoptics';
import { createLightBaker, despeckle, lightImage, smooth, soup, spread, texels } from './scripts/lib/lightmap.mjs';
import sharp from 'sharp';
import { keep, steel, stone } from './scripts/lib/surfaces.mjs';
import { PAINT, paintImage, painter } from './scripts/lib/paint.mjs';
import { buildShop } from './scenes/shop.ts';
import { FLOOR, KILN, LIGHT, SLAB, THINGS, WINDOW } from './scenes/layout.ts';
import { wires } from './scenes/kiln.ts';
import { aimed, mouthPanels, panes, pendantPanel } from './scenes/parts.ts';
import { LOOKS } from './scenes/looks.ts';

const toHalf = (() => { const f = new Float32Array(1), u = new Uint32Array(f.buffer); return x => { f[0] = Math.min(x, 65000); const b = u[0], e = ((b >>> 23) & 255) - 112, m = b & 0x7fffff; return e <= 0 ? (e < -10 ? 0 : (m | 0x800000) >> (14 - e)) : (e << 10) | (m >> 13); }; })();
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',') : null, wants = n => !only || only.includes(n);
const quick = process.argv.includes('--quick'), ROOT = new URL('.', import.meta.url).pathname, DATA = ROOT + 'web/public/data/', t0 = performance.now(), secs = () => ((performance.now() - t0) / 1000).toFixed(1) + ' s';
mkdirSync(DATA, { recursive: true }); if (!only) for (const f of readdirSync(DATA)) if (/^(near|mid|far|kiln|door|slab|steel|stone|shop)\b.*\.(webp|pack|json)$/.test(f)) unlinkSync(DATA + f);   // (its own files from the last time)
const G = graph('bake-shop', g => { const o = buildShop(g); g.output(o.near, o.mid, o.far, o.kiln, o.door); }); G.file = ROOT + 'scenes/shop.ts';
const { values } = await cook(G, { cacheDir: ROOT + '.daedala/cache/' }); console.log('cooked', secs());
const sets = [['near', values.get('near'), quick ? 512 : 1024], ['mid', values.get('mid'), quick ? 1024 : 2048], ['far', values.get('far'), quick ? 512 : 1024], ['kiln', values.get('kiln'), quick ? 512 : 1024], ['door', values.get('door'), quick ? 256 : 512]].map(([name, geo, res]) => ({ name, geo, res, s: soup(geo), uv1: geo.points.data('uv1'), uv: geo.points.data('uv') }));

// ---------------------------------------------------------------- the lights, as panels
const lights = [], quad = (corner, u, v, radiance, group, focus) => lights.push({ corner, u, v, radiance, group, ...(focus ? { focus } : {}) });
const turned = (p, t) => { const a = (t.turn ?? 0) * Math.PI / 180, [x, y, z] = p, at = t.at.length === 3 ? t.at : [t.at[0], -FLOOR, t.at[1]]; return [at[0] + x * Math.cos(a) + z * Math.sin(a), at[1] + y, at[2] - x * Math.sin(a) + z * Math.cos(a)]; };
const facing = (t, x0, x1, y0, y1, z, radiance, group) => { const a = turned([x0, y0, z], t), b = turned([x1, y0, z], t), c = turned([x0, y1, z], t); quad(a, b.map((v, k) => v - a[k]), c.map((v, k) => v - a[k]), radiance, group); };
const fire = blackbody(LIGHT.fire.celsius);
for (const t of THINGS) {
  if (t.part === 'furnace') for (const [half, from, to] of mouthPanels(t.opts)) facing(t, -half, half, from, to, -0.03, fire, 'fire');
  if (t.part === 'gloryHole') { const r = t.opts.r ?? 0.15, y = t.opts.axis ?? 1.12; facing(t, -r * 1.05, r * 1.05, y - r * 0.62, y + r * 0.62, -0.02, fire.map(v => v * 0.8), 'back'); facing(t, -r * 0.6, r * 0.6, y + r * 0.62, y + r * 0.95, -0.02, fire.map(v => v * 0.8), 'back'); facing(t, -r * 0.6, r * 0.6, y - r * 0.95, y - r * 0.62, -0.02, fire.map(v => v * 0.8), 'back'); }
  // (`back`: what else burns behind: it lights the shop and nothing else, so it is in the light maps only)
  if (t.part === 'pendant') { const a = pendantPanel(t.opts), [x, y, z] = t.at; quad([x - a, y - 0.004, z - a], [2 * a, 0, 0], [0, 0, 2 * a], LIGHT.pendant.tint.map(c => c * LIGHT.pendant.cdm2), 'back'); }
}
// the strip light, facing what it is aimed at; and the room's tube on the ceiling, facing down
for (const t of THINGS) if (t.part === 'strip') { const { u, v, dir } = aimed(t.at, t.opts.aim), { long, wide } = t.opts, L = LIGHT.lamp; quad(t.at.map((x, k) => x - u[k] * long / 2 - v[k] * wide / 2 + dir[k] * 0.002), u.map(x => x * long), v.map(x => x * wide), L.tint.map(c => c * L.cdm2), 'lamp', L.focus); }
{ const { at: [x, y, z], w, d, tint, cdm2 } = LIGHT.room; quad([x - w / 2, y, z - d / 2], [w, 0, 0], [0, 0, d], tint.map(c => c * cdm2), 'room'); }
for (const p of panes(WINDOW)) quad([WINDOW.at[0] + p.x, WINDOW.at[1] + p.y, WINDOW.at[2] + p.z], [p.w, 0, 0], [0, p.h, 0], LIGHT.window.tint.map(v => v * LIGHT.window.cdm2), 'window');
const groups = [...new Set(lights.map(l => l.group))], near_ = groups.filter(g => g !== 'back');
// the mouths, for the soot above them
const fires = THINGS.filter(t => t.part === 'furnace' || t.part === 'gloryHole').map(t => { const a = (t.turn ?? 0) * Math.PI / 180, o = t.opts, glory = t.part === 'gloryHole', half = glory ? (o.r ?? 0.15) + 0.06 : o.mouth, top = (glory ? (o.axis ?? 1.12) + half : o.sill + o.straight + o.mouth) - FLOOR; return { at: turned([0, top - half + FLOOR, glory ? 0.06 : 0], t), out: [Math.sin(a), Math.cos(a)], half, top }; });

// ---------------------------------------------------------------- one scene for the rays, both sets in it
// (the oven's door is left out of it: it stands open while anything in the oven is seen. Its own light is worked out in a second scene, that has it shut)
const names = [...new Set(sets.flatMap(s => s.s.mat))], P = [], idx = [], mat = []; let base = 0, shut = 0;
for (const { name, s } of sets) { if (name === 'door') shut = idx.length; P.push(s.P); s.owner.forEach((o, t) => { if (s.mat[o] === 'fire' || s.mat[o] === 'glory') return; idx.push(s.index[3 * t] + base, s.index[3 * t + 1] + base, s.index[3 * t + 2] + base); mat.push(names.indexOf(s.mat[o])); }); base += s.points; }   // (the fire one sees is not a wall)
const all = new Float32Array(base * 3); { let o = 0; for (const p of P) { all.set(p, o); o += p.length; } }
const coils = wires(blackbody(KILN.glows)).map(l => ({ ...l, group: 'coils' })), OWN = ['fire', 'back', 'window', 'coils'], ownLights = [...lights.filter(l => OWN.includes(l.group)), ...coils];
const gpu = await getGpu(), scene = (n, lights, groups) => createLightBaker(gpu, { positions: all, indices: new Uint32Array(idx.slice(0, n)), material: new Uint16Array(mat.slice(0, n / 3)), albedo: names.map(n => (LOOKS[n] ?? LOOKS.default).albedo), lights, groups }), baker = scene(shut, lights, groups), bakers = { kiln: () => scene(shut, ownLights, OWN), door: () => scene(idx.length, ownLights, OWN) };
console.log(`${baker.triangles} triangles, ${lights.length} panels in ${groups.join(', ')}`, secs());

// a set's light, traced; or read back as the last bake of the very same scene, lights and settings traced it
async function traced(name, how) {
  const own = bakers[name], groups_ = own ? OWN : groups, key = createHash('sha256').update(name).update(all).update(new Uint32Array(idx)).update(new Uint16Array(mat)).update(how.points).update(how.normals).update(JSON.stringify([own ? ownLights : lights, names.map(n => (LOOKS[n] ?? LOOKS.default).albedo), how.samples, how.bounces, how.lift, how.breathe])).digest('hex').slice(0, 20), dir = ROOT + '.daedala/light/', file = `${dir}${name}-${key}.bin`, n = how.points.length;
  if (process.argv.includes('--again')) { if (!existsSync(file)) throw new Error(`--again: no light kept for ${name} as it is now; bake it once without`); const b = readFileSync(file), light = {}; groups_.forEach((g, k) => { light[g] = new Float32Array(b.buffer, b.byteOffset + 4 * k * n, n); }); return { light, seconds: 0, longest: 0 }; }
  const by = own ? own() : baker, r = await by.bake(how); if (own) by.dispose(); mkdirSync(dir, { recursive: true }); for (const f of readdirSync(dir)) if (f.startsWith(name + '-')) unlinkSync(dir + f);
  writeFileSync(file, Buffer.concat(groups_.map(g => { const a = Float32Array.from(r.light[g]); return Buffer.from(a.buffer, 0, a.byteLength); }))); return r;
}

const area = s => { let A = 0; for (let t = 0; t < s.index.length; t += 3) { const [a, b, c] = [0, 1, 2].map(k => { const i = s.index[t + k]; return [s.P[3 * i], s.P[3 * i + 1], s.P[3 * i + 2]]; }), u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k]); A += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; } return A; };
const commit = d => { try { return execFileSync('git', ['-C', d, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim() + (execFileSync('git', ['-C', d, 'status', '--porcelain'], { encoding: 'utf8' }).trim() ? '+' : ''); } catch { return null; } };
const meta = { made: { gather: commit(ROOT), daedala: commit(ROOT + 'node_modules/daedala/'), quick }, sets: {}, looks: Object.fromEntries(names.map(n => [n, LOOKS[n] ?? LOOKS.default])), names, lights, kiln: KILN, log: 10 };
let bytes = 0; const before = only && existsSync(DATA + 'shop.json') ? JSON.parse(readFileSync(DATA + 'shop.json', 'utf8')) : null; if (only) { if (!before || JSON.stringify(before.names) !== JSON.stringify(names)) throw new Error('--only needs a last bake with the same materials: bake everything once'); meta.sets = before.sets; meta.slab = before.slab; meta.wear = before.wear; meta.made.parts = only; }
meta.names = names;
for (const { name, geo, res, s, uv, uv1 } of sets.filter(s => wants(s.name))) {
  // geometry, ordered by material: one draw each
  const order = [...s.owner.keys()].sort((a, b) => names.indexOf(s.mat[s.owner[a]]) - names.indexOf(s.mat[s.owner[b]]) || a - b), index = new Uint32Array(order.length * 3), draws = [];
  order.forEach((t, k) => { index.set([s.index[3 * t], s.index[3 * t + 1], s.index[3 * t + 2]], 3 * k); const m = s.mat[s.owner[t]]; if (draws.at(-1)?.mat !== m) draws.push({ mat: m, start: 3 * k, count: 0 }); draws.at(-1).count += 3; });
  const n = s.points, N8 = new Int8Array(n * 4), u16 = new Uint16Array(n * 2); for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) N8[4 * i + c] = Math.round(s.N[3 * i + c] * 127); u16[2 * i] = Math.round(uv1[2 * i] * 65535); u16[2 * i + 1] = Math.round(uv1[2 * i + 1] * 65535); }
  for (const d of draws) for (let k = d.start; k < d.start + d.count; k++) N8[4 * index[k] + 3] = names.indexOf(d.mat);   // (points are never shared between materials: the unwrapper split them)
  const parts = [s.P, N8, uv, u16, index], raw = Buffer.concat(parts.map(a => Buffer.from(a.buffer, a.byteOffset, a.byteLength))), gz = gzipSync(raw, { level: 9 }); writeFileSync(`${DATA}${name}.pack`, gz); bytes += gz.length;
  // light
  const t = texels(s, uv1, res), out = { points: n, indices: index.length, draws, res, light: {} };
  const r = await traced(name, { points: t.points, normals: t.normals, samples: quick ? 96 : 448, bounces: 5, lift: 1.5e-3, breathe: 0.3 });
  for (const g of bakers[name] ? OWN : groups) {
    let map = new Float32Array(res * res * 3); for (let k = 0; k < res * res; k++) { const o = t.at[k]; if (o >= 0) for (let c = 0; c < 3; c++) map[3 * k + c] = r.light[g][3 * o + c]; }
    // (most of the room sees the fire only by rare paths, so its light is the noisy one)
    if (g === 'fire') map = smooth(despeckle(despeckle(map, t, res), t, res), t, res, { rounds: name === 'near' ? 2 : name === 'mid' || name === 'kiln' ? 4 : 3 }); else map = smooth(map, t, res, { rounds: quick ? 2 : 1 });
    map = spread(map, t.at, res); const i = await lightImage(map, res, `${DATA}${name}-${g}.webp`); out.light[g] = { most: i.most }; bytes += i.bytes; }
  // what use has done to it (scripts/lib/paint.mjs)
  { const wide = Math.sqrt(s.index.length / 3 ? area(s) / t.count : 1), shade = geo.points.has('shade') ? geo.points.data('shade') : null, paint = painter({ fires, room: { floor: FLOOR }, wide }), i = await paintImage({ t, res, mats: f => s.mat[s.owner[f]], shades: f => (shade ? shade[s.index[3 * f]] : 0), paint, spread, file: `${DATA}${name}-paint.webp` }); out.paint = PAINT; bytes += i.bytes; console.log(`${name}: painted, a texel is ${(1000 * wide).toFixed(1)} mm`, secs()); }
  meta.sets[name] = out; console.log(`${name}: ${t.count} texels, light in ${r.seconds.toFixed(1)} s (longest job ${r.longest.toFixed(0)} ms)`, secs());
}
// ---------------------------------------------------------------- the slab the bowl stands on: straight light and all light apart,
// since the bowl bends the first (its caustics) and only dims the rest
if (wants('slab')) { const { w, d } = SLAB, W = quick ? 120 : 224, H = Math.round(W * d / w), pts = [], nrm = []; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { pts.push(SLAB.at[0] + ((i + 0.5) / W - 0.5) * w, 0, SLAB.at[1] + ((j + 0.5) / H - 0.5) * d); nrm.push(0, 1, 0); }
  const o = { points: new Float32Array(pts), normals: new Float32Array(nrm), lift: 1e-3, breathe: 0.3 }, straight = await baker.bake({ ...o, samples: quick ? 512 : 2048, bounces: 0 }), whole = await baker.bake({ ...o, samples: quick ? 1024 : 6144, bounces: 5 }), h = v => toHalf(v), f = new Uint16Array(W * H * 4 * near_.length * 2);
  // (bounced light is smooth on a flat slab in the open: a rare bright path is cut to its neighbours' level, then blurred)
  straight.light.room.fill(0);   // (the room's light is so wide that the bowl only dims it: it all counts as bounced)
  near_.forEach((g, k) => { const b = new Float32Array(W * H * 3); for (let i = 0; i < b.length; i++) b[i] = Math.max(whole.light[g][i] - straight.light[g][i], 0);
    const soft = new Float32Array(b.length), R = 5; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) { const v = []; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < W && Y < H) v.push(b[3 * (Y * W + X) + c]); } v.sort((p, q) => p - q); const cut = v.slice(Math.floor(v.length * 0.1), Math.ceil(v.length * 0.95)); soft[3 * (y * W + x) + c] = cut.reduce((p, q) => p + q, 0) / cut.length; }
    for (let i = 0; i < W * H; i++) for (let c = 0; c < 3; c++) { f[(2 * k * W * H + i) * 4 + c] = h(straight.light[g][3 * i + c]); f[((2 * k + 1) * W * H + i) * 4 + c] = h(soft[3 * i + c]); } });
  const gz = gzipSync(Buffer.from(f.buffer), { level: 9 }); writeFileSync(DATA + 'slab.pack', gz); bytes += gz.length; meta.slab = { ...SLAB, W, H, groups: near_ }; console.log('slab', secs()); }
// ---------------------------------------------------------------- wear (the stone's alone: scripts/stone.mjs)
if (wants('wear')) { meta.wear = {}; for (const [name, make] of [['steel', steel], ['stone', stone]]) { const kept = await keep(sharp, name, make(1024), DATA + name); bytes += kept.bytes; meta.wear[name] = kept.about; }
console.log('wear', secs()); }
writeFileSync(DATA + 'shop.json', JSON.stringify(meta)); recordOutput(DATA + 'shop.json', G);
console.log(`${(bytes / 1e6).toFixed(2)} MB`, secs()); baker.dispose(); await closeGpu(); process.exit(0);
