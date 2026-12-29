// Colour, as it goes on: crushed glass lying on the steel, picked up by the hot piece as it rolls over it, sitting on it as chips.
//
// One list of grains does all of it. Each has a place on the piece (in the glass's own coordinates: the turn and s) and a size; rolling the piece over
// the bed says when that place comes down on the steel and where on the bed it does, so the grain lies there until then. In the fire the same grains
// are lumps of the glass's own skin (layer.js), and, melted flat, the colour in it.
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { fresnel } from 'daedala/nodes/glass';
import { copper, gold } from 'daedala/solvers/glassoptics';
import { refuse } from './refuse.js';

const { Fn, abs, attribute, clamp, cos, cross, dot, exp, float, length, max, mix, normalize, positionGeometry, positionLocal, normalLocal, positionWorld, cameraPosition, modelWorldMatrix, reflect, select, sin, smoothstep, uniform, varying, vec2, vec3, vec4 } = TSL, TAU = Math.PI * 2;
export const random = seed => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// A shard: a lump that planes have cut on all sides. Unit sized, y up. `kinds` of them, no two alike. Glass breaks in shells, so each face is dished, some more than others and a few the other way: its
// normals lean in toward its middle (by up to DISH; chosen). A face that is flat shows one even light, and the whole looks cut like a gem
const DISH = 0.55;
function shards(kinds, seed) {
  const rnd = random(seed), dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => a.map((x, i) => x - b[i]), over = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
  return Array.from({ length: kinds }, () => {
    // a box, cut down: of each face what lies behind the plane stays, and the cut is closed by a new one
    let faces = [0, 1, 2].flatMap(k => [-1, 1].map(s => { const u = (k + 1) % 3, v = (k + 2) % 3; return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const q = [0, 0, 0]; q[k] = s; q[u] = a; q[v] = b * s; return q; }); }));
    const cuts = Array.from({ length: 13 }, (_, i) => { const y = 1 - 2 * (i + rnd()) / 13, a = i * 2.39996 + rnd() * 1.6, r = Math.sqrt(1 - y * y); return [[r * Math.cos(a), y, r * Math.sin(a)], 0.46 + 0.42 * rnd()]; }), wide = [1.06, 0.50 + 0.28 * rnd(), 0.58 + 0.42 * rnd()];   // (they hold 0.18 of the cube they are measured by, as the melted ones do: layer.js, chipOf)
    for (const [n, h] of cuts) { const rim = []; faces = faces.map(f => { const out = []; f.forEach((a, i) => { const b = f[(i + 1) % f.length], da = dot3(a, n) - h, db = dot3(b, n) - h; if (da <= 0) out.push(a); if (da * db < 0) { const c = a.map((x, j) => x + (b[j] - x) * da / (da - db)); out.push(c); rim.push(c); } }); return out; }).filter(f => f.length > 2);
      if (rim.length > 5) { const mid = [0, 1, 2].map(j => rim.reduce((x, q) => x + q[j], 0) / rim.length), e = unit(sub(rim[0], mid)), g = over(n, e), at = q => Math.atan2(dot3(sub(q, mid), g), dot3(sub(q, mid), e)), round = rim.sort((x, y) => at(x) - at(y)).filter((q, i, all) => Math.hypot(...sub(q, all[(i + 1) % all.length])) > 1e-4); if (round.length > 2) faces.push(round); } }
    const place = [], norm = [], low = Math.min(...faces.flat().map(q => q[1])) * wide[1]; let high = 0;
    for (const f of faces) { const F = f.map(q => [q[0] * wide[0], q[1] * wide[1] - low, q[2] * wide[2]]), mid = [0, 1, 2].map(j => F.reduce((x, q) => x + q[j], 0) / F.length), n = unit(F.reduce((x, q, i) => { const c = over(sub(q, mid), sub(F[(i + 1) % F.length], mid)); return x.map((v, j) => v + c[j]); }, [0, 0, 0])), far = Math.max(...F.map(q => Math.hypot(...sub(q, mid)))), dish = DISH * (1.25 * rnd() - 0.25), leans = q => unit(n.map((x, j) => x - dish * (q[j] - mid[j]) / far));
      F.forEach((q, i) => { const r = F[(i + 1) % F.length]; for (const [v, m] of [[mid, n], [q, leans(q)], [r, leans(r)]]) { place.push(...v); norm.push(...m); high = Math.max(high, v[1]); } }); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(place, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3)); g.userData.high = high; return g;
  });
}
// Glass crushed as fine as sand: grains of ten faces or eight, for nobody sees more of one that is three pixels wide; and so many of them in a heap that several are one thing there (`many`, strewn over `wide`, of a grain's own half width). Each as high as the shard in whose place it stands (those)
const sand = (those, seed, many = 1, wide = 0) => { const rnd = random(seed), off = by => 2 * by * (rnd() - 0.5); return those.map(({ userData: { high } }) => { const place = [], norm = [];
    for (let i = 0; i < many; i++) { const a0 = rnd() * TAU, far = wide * Math.sqrt(rnd()), x0 = far * Math.cos(a0), z0 = far * Math.sin(a0), k = many > 1 ? 0.55 + 0.65 * rnd() : 1, up = high * (many > 1 ? 0.5 + 0.5 * rnd() : 1), at = (x, y, z) => [x0 + k * x, up * y, z0 + k * z];
      const top = at(off(0.35), 1, off(0.35)), foot = at(off(0.35), 0, off(0.35)), sides = many > 1 ? 4 : 5, round = Array.from({ length: sides }, (_, j) => { const a = a0 + (j + off(0.36)) * TAU / sides, r = many > 1 ? 0.85 + 0.55 * rnd() : 0.62 + 0.80 * rnd(); return at(r * Math.cos(a), 0.22 + 0.42 * rnd(), r * Math.sin(a)); });
      for (let j = 0; j < sides; j++) for (const [a, b, c] of [[top, round[(j + 1) % sides], round[j]], [foot, round[j], round[(j + 1) % sides]]]) { const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n); for (const q of [a, b, c]) { place.push(...q); norm.push(...n.map(v => v / l)); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(place, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3)); g.userData.high = high; return g; }); };
// A sheet of gold leaf, torn by hand: a ten-thousandth of a millimetre thick, so it has no thickness here either; crumpled, for nothing that thin lies flat. Unit sized as a shard is, y up
// (its outline: four to six sides, bitten into all along; CREASED: how high its folds stand, of how wide it is; all chosen)
const CREASED = 0.050, KINDS = 8; let sheets = null; export const LEAVES = () => (sheets ??= leaves(KINDS, 21));
function leaves(kinds, seed) {
  const rnd = random(seed), ROUND = 96, RINGS = 12;
  return Array.from({ length: kinds }, () => {
    const sides = 4 + Math.floor(rnd() * 3), long = 0.55 + 0.35 * rnd(), planes = Array.from({ length: sides }, (_, i) => [(i + 0.5 * (rnd() - 0.5)) / sides * TAU, 0.62 + 0.30 * rnd()]), bites = Array.from({ length: 7 }, (_, i) => [3 + Math.floor(rnd() * 4) + 5 * i, rnd() * TAU, 0.055 / (1 + 0.42 * i) * (0.5 + rnd())]);
    const out = a => Math.min(...planes.map(([b, d]) => d / Math.max(Math.cos(a - b), 0.25)), 1.05) * (1 + bites.reduce((x, [n, ph, by]) => x + by * Math.sin(n * a + ph), 0));
    const folds = Array.from({ length: 8 }, (_, i) => { const a = rnd() * TAU, k = 2.2 + 2.6 * i; return [Math.cos(a) * k, Math.sin(a) * k, rnd() * TAU, 1 / (1 + 0.75 * i)]; }), high = (x, z) => CREASED * folds.reduce((h, [kx, kz, ph, by]) => h + by * (1 - 2 * Math.abs(Math.sin(kx * x + kz * z + ph))), 0) / 2 + CREASED * 1.2;
    const at = (k, j) => { const a = j / ROUND * TAU, r = k / RINGS * out(a), x = r * Math.cos(a), z = r * Math.sin(a) * long; return [x, high(x, z), z]; }, leans = ([x, , z]) => { const e = 0.03, n = [high(x - e, z) - high(x + e, z), 2 * e, high(x, z - e) - high(x, z + e)], l = Math.hypot(...n); return n.map(v => v / l); };
    const place = [], norm = []; for (let k = 0; k < RINGS; k++) for (let j = 0; j < ROUND; j++) for (const [a, b] of [[k, j], [k + 1, j + 1], [k + 1, j], [k, j], [k, j + 1], [k + 1, j + 1]]) { const q = at(a, b); place.push(...q); norm.push(...leans(q)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(place, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3)); g.userData.high = CREASED * 3; return g;
  });
}
const instanced = (g, n, attrs) => { const o = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal']) o.setAttribute(k, g.attributes[k]); for (const [k, [a, size]] of Object.entries(attrs)) o.setAttribute(k, new THREE.InstancedBufferAttribute(a, size)); o.instanceCount = n; o.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e3); return o; };

// roll: a way over the steel (rolling() in moves.js); skinAt(s, t): the piece's skin at a moment of it
//   -> grains: { turn, s, size, when (s into the roll), x, z (where on the bed it lay), r, stretch, rate (m/s: how fast the skin goes by there just then, and which way; not so slow that a sheet would hang there where the roll turns back) }. They stop where no more would fit: a chip cannot lie
//   where another does. The coarse ones find room first, and the fine ones fill in between
// (bare: how much of the skin stays clear: a scatter of crushed glass on steel is never even, so they lie in drifts; chosen. seed, waves: which lot it is: by what the places are drawn, and by how much each of the seven waves of the drifts is moved on, rad; none: as the film has them)
export function pickUp({ count, roll, skinAt, from, to, sizes, seed = 5, waves = [0, 0, 0, 0, 0, 0, 0], edge = 0.0020, late = 0.2, close = 0.90, tries: most = 14, bare = 0, among = [], ...rest }) {
  refuse('pickUp', rest);   // (among: grains that stick there already)
  const rnd = random(seed), out = [], CELL = 0.004, COLS = 64, cells = new Map(), R = q => q.size * 0.46, widest = Math.max(sizes[1], ...among.map(g => g.size)) * 0.46; let tries = 0; const { n, dt, spin } = roll.table, places = Array.from({ length: 400 }, (_, i) => skinAt(from + (to - from) * i / 399, 0));
  const row = s => Math.floor(s / CELL), put = g => { const v = row(g.s); if (!cells.has(v)) cells.set(v, Array.from({ length: COLS }, () => [])); cells.get(v)[Math.floor(g.turn / TAU * COLS) % COLS].push(g); }; for (const g of among) put(g);
  // is there room there? (near the nose the skin is all but flat, and places are measured straight across it; and there it is asked all round, elsewhere only as far round as a grain can reach)
  const room = q => { const w = TAU / COLS, far = q.s < 0.030 ? TAU : (R(q) + widest) * close / (0.6 * q.r), from = far > 3 ? 0 : Math.floor((q.turn - far) / w), to = far > 3 ? COLS - 1 : Math.floor((q.turn + far) / w); for (let v = row(q.s) - 1; v <= row(q.s) + 1; v++) { const mine = cells.get(v); if (!mine) continue; for (let c = from; c <= to; c++) for (const o of mine[(c + COLS) % COLS]) { let a = Math.abs(o.turn - q.turn); a = Math.min(a, TAU - a); const reach = (R(o) + R(q)) * close; if (Math.abs(o.s - q.s) > reach) continue; const x = Math.min(a, 1.5) * Math.min(o.r, q.r), d2 = q.s < 0.014 ? o.s * o.s + q.s * q.s - 2 * o.s * q.s * Math.cos(a) : x * x + (o.s - q.s) ** 2; if (d2 < reach * reach) return false; } } return true; };
  // drifts: waves of three lengths that go round the piece a whole number of times, 0 (bare) to 1
  const [a, b, c, d, e, f, g] = waves, drift = (turn, s) => { const v = 0.5 + 0.30 * Math.sin(2 * turn + s * 61 + 0.7 + a) * Math.sin(s * 88 + 1.9 + b + Math.sin(turn + c)) + 0.30 * Math.sin(5 * turn - s * 140 + 2.1 + d) * Math.sin(3 * turn + s * 205 + e) + 0.24 * Math.sin(9 * turn + s * 330 + 4 + f) * Math.sin(7 * turn - s * 290 + 1 + g); return Math.min(Math.max((v - bare) / 0.22, 0), 1); };
  // passes(start, k): the next step after k by which that place has come round to the steel once more, or n. (Looked for by halves in each stretch in which the piece turns one way only: step by step it took a third of a second for the finest grains)
  const ends = [], lapAt = (start, k) => Math.floor((start + spin[k]) / TAU); for (let k = 1, way = 0; k < n; k++) { const d = Math.sign(spin[k] - spin[k - 1]); if (d && way && d !== way) ends.push(k - 1); if (d) way = d; } ends.push(n - 1);
  const passes = (start, k) => { const lap = lapAt(start, k); for (const end of ends) { if (end <= k || lapAt(start, end) === lap) continue; let lo = k, hi = end; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (lapAt(start, m) === lap) lo = m; else hi = m; } return hi; } return n; };
  while (out.length < count && tries++ < count * most) {
    // even over the skin as it is, not over s: the nose is small
    const s = from + (to - from) * rnd(), here = places[Math.round((s - from) / (to - from) * 399)]; if (rnd() > here.r / 0.040) continue;
    const turn = rnd() * TAU, size = sizes[0] + (sizes[1] - sizes[0]) * rnd() ** (sizes[2] ?? 2.2) * (1 - 0.6 * Math.min(tries / (count * most * 0.5), 1)), tail = rnd(); if (bare && rnd() > drift(turn, s)) continue; if (!room({ turn, s, size, r: here.r })) continue; const start = turn + here.turn; let miss = tail < late ? 1 : 0;
    for (let k = passes(start, 0); k < n; k = passes(start, k)) {
      // it has just come round to the steel: does the skin come near enough there to take the grain? (and one in five is missed the first time)
      const t = k * dt, q = skinAt(s, t); if (roll.gap(t, q) > edge * (0.35 + size / 0.002) || miss-- > 0) continue;
      const [x, z] = roll.touch(t, q), g = { turn, s, size, when: t, x, z, r: here.r, stretch: here.stretch, odd: rnd(), rate: (spin[k] < spin[k - 1] ? -1 : 1) * Math.max(Math.abs(spin[k] - spin[k - 1]) / dt * here.r, 0.03) }; out.push(g); put(g); break;
    }
  }
  return out;
}

// Which side of the piece has the most colour on it: grains as pickUp gives them, of which all have stuck that came round by `till`; skinAt(s) -> { r, turn }: where the glass that they stick to has come to. -> { way: round the piece's axis from x toward z, rad; much: 0, where it lies evenly all round, to 1 }
// (by how much of each is seen: its size, squared; and those near the foot count for less, for there one sees all sides at once)
export function sideWith({ grains, till = Infinity, skinAt }) {
  let x = 0, z = 0, all = 0; for (const g of grains) { if (g.when > till) continue; const { r, turn } = skinAt(g.s), a = g.turn + turn, m = g.size ** 2 * Math.min(r / 0.04, 1); x += m * Math.cos(a); z += m * Math.sin(a); all += m; }
  return { way: Math.atan2(z, x), much: all ? Math.hypot(x, z) / all : 0 };
}

// ---------------------------------------------------------------- the grains to look at
// (metal: they are goldstone, clear glass full of copper plates; leaf: pieces of gold leaf; into: the grains that they lie among, which have the time, the bed and the piece. A grain that is `other` is of the second glass in the place that `glass` names, where that holds two: daedala/solvers/glassoptics, `mixed`)
export function createGrains({ world, optics, skin, hold, scene, grains, extra, glass = 'cobalt', metal = false, leaf = false, into = null, y0, bright, seed = 9, ...rest }) {
  refuse('createGrains', rest);
  const pass = (metres, C, other) => (optics.mixes(glass) ? optics.pass(glass, metres, C, other) : optics.pass(glass, metres, C)), glow = (metres, C, other) => (optics.mixes(glass) ? optics.glow(glass, metres, C, other) : optics.glow(glass, metres, C));
  const U = into?.U ?? { now: uniform(-1) }, broken = leaf ? LEAVES() : shards(KINDS, 21), bed = into?.bed ?? new THREE.Group(), on = into?.on ?? new THREE.Group(), own_ = { bed: [], on: [] }; if (!into) { scene.add(bed); hold.add(on); }
  // What a shard of goldstone shows. Its plates, 0.05 to 0.12 mm wide and a thousand to the cubic millimetre [research/particles.md], lie at many slants under each of its faces: seen from here one or a few to a pixel, and each is a mirror of copper. Between them the light that has gone in among them comes out brown
  // (COPPER: what a plate throws back, daedala/solvers/glassoptics; TILTS: how far they lean from the face, rad; SHOWN: how much of a face they cover; all but the first chosen, beside photographs)
  const COPPER = copper(), TILTS = 0.55, SHOWN = 0.42, brown = [0.115, 0.046, 0.020], glitter = ({ p, n, v, at, size, e }) => { const cell = TSL.floor(at.mul(size).div(0.00011)).toVar(), id = cell.x.mul(37.7).add(cell.y.mul(91.3)).add(cell.z.mul(53.9)).toVar(), h = i => TSL.hash(id.add(i * 17.3)), e1 = normalize(cross(n, vec3(0.31, 0.95, 0.04))).toVar(), e2 = cross(n, e1), a1 = h(1).mul(TAU), a2 = TSL.sqrt(h(2)).mul(TILTS), nf = normalize(n.add(e1.mul(cos(a1).mul(a2))).add(e2.mul(sin(a1).mul(a2))));
    const thrown = world.surroundings(null, 'piece')({ origin: p, dir: reflect(v.negate(), nf), spread: float(0.05) }).mul(vec3(...COPPER)).toVar(), held = thrown.div(max(dot(thrown, vec3(0.2126, 0.7152, 0.0722)).div(bright.mul(2)), 1)); return e.mul(vec3(...brown)).add(held.mul(select(h(3).lessThan(SHOWN), float(1), float(0.06)))); };
  // Gold leaf is a mirror of gold, crumpled finer than one sees: every crease throws another piece of the room at the eye, so it glitters where there is a lamp, and is dark beside that. On the steel it mirrors the glowing glass over it. Once it is hot itself it glows with what it does not throw back: of a black body's red light 6 parts in a hundred cold and 14.5 at 1,030 C (measured: Worthing 1926, Phys. Rev. 28, 174), and of green and blue more.
  // And it cannot stretch: as soon as it sticks to soft glass that breaks it into plates, and the glow shows between them
  // (GOLD: daedala/solvers/glassoptics. WIDE: how wide a piece of the room a crease sees, rad; FOLDS: how long its creases are, mm, and how far they lean; those shorter than a pixel only spread the light; DULL: how much it throws every way; CREVICE: how much of the glow beside it a crease sees; LOW: of how high its folds stood, what is left once it is pressed on; LIFT: how far off the skin, m: over the chips' feet;
  // PLATES: how wide its plates are, mm, how wide the cracks between them get, mm, and in how many seconds. All chosen, beside photographs)
  const GOLD = gold(), WIDE = 0.09, FOLDS = [[9, 0.62], [3.2, 0.50], [1.1, 0.16]], DULL = 0.07, CREVICE = 0.10, LOW = 0.22, LIFT = 0.00018, PLATES = [[6.5, 0.42, 2.2], [2.4, 0.20, 5.5]], gilt = ({ p, n, v, at, size, lot, e, flat = 1, over = null, behind = null, T = null, age = null }) => {
    const q = at.mul(size).mul(1e3).toVar(), px = length(TSL.fwidth(q)).toVar(), blur = float(0).toVar(), w = vec3(0).toVar(); FOLDS.forEach(([long, lean], i) => { const seen = smoothstep(0.7, 0.2, px.div(long)).toVar(); w.addAssign(TSL.mx_noise_vec3(vec3(q.x, q.z, lot.mul(17).add(5.3 * i)).div(vec3(long, long, 1))).mul(seen.mul(lean * flat))); blur.addAssign(seen.oneMinus().mul(lean * flat * 0.3)); });
    const m = normalize(n.add(w)).toVar(), faces = select(dot(m, v).lessThan(0), m.negate(), m).toVar(), dir = reflect(v.negate(), faces).toVar(), spread = blur.add(WIDE).toVar();
    const thrown = world.surroundings(null, 'piece')({ origin: p, dir, spread }).add(over ? over({ o: p, d: dir, spread }) : vec3(0)).toVar(), held = thrown.div(max(dot(thrown, vec3(0.2126, 0.7152, 0.0722)).div(bright.mul(1.1)), 1)), light = held.mul(1 - DULL).add(e.mul(DULL)).toVar(); if (behind) light.addAssign(behind.mul(CREVICE).mul(length(w.xz).mul(2.5).add(0.3)));
    const metal = light.mul(vec3(...GOLD)).toVar(); if (T) metal.addAssign(optics.glow('black', 0.01, T).mul(vec3(clamp(T.sub(27).div(1000), 0, 1).mul(0.085).add(0.06), 1 - GOLD[1], 1 - GOLD[2])));
    if (age) { const open = float(0).toVar(); PLATES.forEach(([wide, most, secs], i) => { const d = TSL.sqrt(max(TSL.mx_worley_noise_vec2(vec2(q.x, q.z).div(wide).add(lot.mul(23 + 7 * i))), 0)).toVar(), off = d.y.sub(d.x).mul(wide / 2).toVar(), gap = clamp(age.div(secs), 0, 1).mul(most / 2).mul(TSL.mx_noise_float(vec2(q.x, q.z).div(wide * 1.7).add(lot.mul(5))).mul(1.6).add(0.9)).toVar(), soft = max(TSL.fwidth(off), 0.02).toVar(); open.assign(max(open, smoothstep(gap.add(soft), gap.sub(soft), off).mul(smoothstep(0, 0.03, gap)))); }); metal.assign(mix(metal, behind, open)); }
    return metal; };
  // Where a corner of a sheet is, on the steel or on the piece: aside, the way it is rolled; up, along the pipe; high, off what it lies on, m. The gather takes it up from one edge to the other: the front goes through it at the rate at which the skin goes by, and what is before it still lies on the steel, what is behind it is on the glass (side: 1 or -1). The rest of the sheet is folded up in that line, where it is not seen (and all of it in one point, `some`, while the front is not in it)
  // (the piece turns it over: so what was up from the steel is the side that lies on the glass, and it is seen the other way round there. That is how it comes out of itself here, for both are told the same)
  const sheet = (size, side) => { const w = attribute('goes', 'vec4'), q = positionLocal.mul(size), a = q.x.mul(w.x).sub(q.z.mul(w.y)).toVar(), way = select(w.w.lessThan(0), float(-1), float(1)).toVar(), front = w.z.sub(U.now).mul(abs(w.w)).toVar(), here = a.mul(way).toVar(), kept = side > 0 ? TSL.min(here, front) : max(here, front), whole = select(side > 0 ? here.lessThanEqual(front) : here.greaterThanEqual(front), float(1), float(0)), some = select((side > 0 ? front.negate() : front).lessThan(size.mul(1.2)), float(1), float(0)).toVar();
    return { aside: kept.mul(way).mul(some), up: q.x.mul(w.y).add(q.z.mul(w.x)).mul(some), high: q.y.mul(whole), n: { aside: normalLocal.x.mul(w.x).sub(normalLocal.z.mul(w.y)), up: normalLocal.x.mul(w.y).add(normalLocal.z.mul(w.x)), high: normalLocal.y } }; };
  // which of them lie where, for both: those of the bed, and those on the piece (one kind of shard each; fine: as sand, of which half the kinds are the grains that will stick, and half the heaps that they lie among)
  const HEAP = [5, 2.6]; let sands = null; const placed = (grains, extra, fine = false, lot = 0) => { if (fine) sands ??= { one: sand(broken, 31), heap: sand(broken, 32, ...HEAP) }; const rnd = random(seed + lot * 4096), all = [...grains, ...extra], quat = new THREE.Quaternion(), e = new THREE.Euler(), kinds = Array.from({ length: KINDS }, (_, k) => k);
    const lying = kinds.map(k => { const lone = fine && k < KINDS / 2, mine = fine ? (lone ? grains : extra).filter((_, i) => i % (KINDS / 2) === k % (KINDS / 2)) : all.filter((_, i) => i % KINDS === k), lean = fine && !lone ? 0.1 : 0.7, n = mine.length, a = new Float32Array(n * 4), b = new Float32Array(n * 4), c = new Float32Array(n * 2);
      mine.forEach((g, i) => { e.set((rnd() - 0.5) * lean, rnd() * TAU, (rnd() - 0.5) * lean); quat.setFromEuler(e); a.set([g.x, y0 + (g.lift ?? 0), g.z, g.size / 1.7], 4 * i); b.set([quat.x, quat.y, quat.z, quat.w], 4 * i); c.set([Math.min(g.when, 1e6), rnd() + (g.other ? 2 : 0)], 2 * i); }); return instanced(!fine ? broken[k] : lone ? sands.one[k] : sands.heap[k], n, { at: [a, 4], way: [b, 4], when: [c, 2] }); });
    if (leaf) { const those = (list, attrs) => kinds.map(k => { const mine = list.filter(g => g.kind === k); return instanced(broken[k], mine.length, Object.fromEntries(Object.entries(attrs).map(([n, [size, f]]) => [n, [new Float32Array(mine.flatMap(f)), size]]))); }), goes = g => [Math.cos(g.way), Math.sin(g.way), Math.min(g.when, 1e6), g.rate ?? 1];
      return { lying: those(all, { at: [4, g => [g.x, y0 + g.lift, g.z, g.size / 1.7]], goes: [4, goes] }), stuck: those(grains, { grain: [4, g => [g.turn, g.s, g.size / 1.7, 0]], goes: [4, goes] }) }; }
    const stuck = kinds.map(k => { const mine = grains.filter((_, i) => i % KINDS === k), n = mine.length, a = new Float32Array(n * 4), b = new Float32Array(n * 4); mine.forEach((g, i) => { a.set([g.turn, g.s, g.size / 1.7, g.when], 4 * i); b.set([rnd() * TAU, rnd(), 0.18 + 0.3 * rnd(), g.other ? 1 : 0], 4 * i); }); return instanced(fine ? sands.one[k] : broken[k], n, { grain: [a, 4], odd: [b, 4] }); });
    return { lying, stuck }; };
  const { lying, stuck } = placed(grains, extra);
  // broken glass is not flat: its faces are rippled like a shell, so each shows several small lights
  const shell = (n, l, amount) => normalize(n.add(vec3(sin(l.y.mul(9.1).add(l.z.mul(5.3))), sin(l.z.mul(8.3).add(l.x.mul(6.1)).add(1.7)), sin(l.x.mul(9.7).sub(l.y.mul(4.9)).add(4.1))).mul(amount)));
  const sheen = (n, v, p, spread) => { const F = fresnel(clamp(abs(dot(n, v)), 0.03, 1), float(1 / 1.52)).toVar(), r = world.surroundings(null, 'piece')({ origin: p, dir: reflect(v.negate(), n), spread: float(spread) }).toVar(); return { F, r: r.mul(F).div(max(dot(r, vec3(0.2126, 0.7152, 0.0722)).mul(F).div(bright), 1)) }; };

  // (a place on a grain, and how high on it that is, has to be asked of its own shape, positionGeometry: positionLocal is by then where that has been put)
  // ---- on the steel
  const DEEP = 0.0003, THROWS = { back: [0.60, 0.26], sizes: [0.0015, 0.0080], through: 2.1, from: 0.48, slant: 0.5 }; for (let k = 0; k < KINDS; k++) {
    if (leaf) { const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), at = attribute('at', 'vec4'), { aside, up, high, n } = sheet(at.w, 1), nW = varying(vec3(n.up, n.high, n.aside)), size = varying(at.w), own = varying(positionGeometry), lot = varying(attribute('goes', 'vec4').x); m.positionNode = at.xyz.add(vec3(up, high, aside));
      m.colorNode = Fn(() => { const p = positionWorld, v = normalize(cameraPosition.sub(p)).toVar(), nn = normalize(nW).toVar(); return gilt({ p, n: nn, v, at: own, size, lot, over: world.shop.glowSeen, e: world.shop.light({ point: p, normal: normalize(nn.add(vec3(0, 0.6, 0))) }).toVar() }); })(); const x = new THREE.Mesh(lying[k], m); own_.bed.push(x); bed.add(x); continue; }
    const m = new THREE.MeshBasicNodeMaterial(), at = attribute('at', 'vec4'), q = attribute('way', 'vec4'), t = attribute('when', 'vec2'), spun = v => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2)), there = select(U.now.lessThan(t.x), float(1), float(0));
    m.positionNode = Fn(() => at.xyz.add(spun(positionLocal).mul(at.w).mul(there)))();
    const nW = varying(spun(normalLocal)), h = varying(positionGeometry.y.div(broken[k].userData.high)), size = varying(at.w), second = TSL.step(1.5, t.y), tint = varying(t.y.sub(second.mul(2))), other = varying(second), own = varying(positionGeometry);
    m.colorNode = Fn(() => {
      const p = positionWorld, v = normalize(cameraPosition.sub(p)).toVar(), n = shell(normalize(nW), own.add(tint.mul(9)), 0.055).toVar(), { F, r } = sheen(n, v, p, 0.05);
      // light goes in at the top, is thrown back by the steel and the cracks under it, and comes out again: near black in the middle of a chip, blue
      // where it is thin; crushed glass is full of cracks, and they turn the light back before it is through (DEEP: about how far it gets, m, however big the grain is: chosen so that a heap has nearly the colour of the bowl that it makes, as in photographs. Without that, coarse turquoise was plain blue and violet black)
      const e = world.shop.light({ point: p, normal: normalize(n.add(vec3(0, 0.6, 0))) }).toVar(), through = size.mul(h.mul(0.12).add(0.08)).mul(tint.mul(0.7).add(0.5)).toVar(), d = through.mul(DEEP).div(through.add(DEEP)).toVar(), low = mix(0.20, 0.70, smoothstep(0, 0.8, h));
      const inside = pass(d.mul(1.5), float(20), other).mul(0.62).add(pass(d.mul(0.5).add(0.00016), float(20), other).mul(0.07)).mul(mix(THROWS.back[0], THROWS.back[1], smoothstep(THROWS.sizes[0], THROWS.sizes[1], size.mul(1.7)))).toVar();
      // and some goes straight in, is mirrored by the underside, which lies at a slant of its own, and comes out toward the eye, if it stands right for the lamp: so one face of a shard is bright and the next all but black (THROWS: how much of the light goes either way, and how far the undersides slant. back: what the cracks turn back, of small grains, which lie in a heap like sugar, and of large ones, m, which one sees into. All chosen)
      const into = normalize(TSL.refract(v.negate(), n, float(1 / 1.52))), under = normalize(vec3(sin(tint.mul(43).add(n.x.mul(3))).mul(THROWS.slant), 1, sin(tint.mul(71).add(n.z.mul(3)).add(2)).mul(THROWS.slant))), meets = smoothstep(THROWS.from, 1, dot(reflect(into, under), normalize(world.shop.workFrom.sub(p)))).toVar(); inside.addAssign(pass(d.mul(3.5), float(20), other).mul(meets.mul(THROWS.through)));
      if (metal) return r.add(glitter({ p, n, v, at: own, size, e }).mul(mix(0.5, 1, low)).mul(float(1).sub(F)));
      return r.add(e.mul(inside).mul(low).mul(float(1).sub(F)));
    })();
    { const x = new THREE.Mesh(lying[k], m); own_.bed.push(x); bed.add(x); }
  }

  // ---- on the piece
  for (let k = 0; k < KINDS; k++) {
    if (leaf) { const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), g = attribute('grain', 'vec4'), own = varying(positionGeometry), size = varying(g.z), nHere = varying(vec3(0)), nSkin = varying(vec3(0)), behind = varying(vec3(0)), T = varying(float(0)), lot = varying(attribute('goes', 'vec4').x), age = varying(U.now.sub(attribute('goes', 'vec4').z)), { aside, up, high, n } = sheet(g.z, -1);
      // (it wraps round the glass that it is laid on: every corner of it lies on the skin at a place of its own, and its creases are all but pressed out)
      m.positionNode = Fn(() => {
        const A0 = skin.read(0, g.y).toVar(), B0 = skin.read(1, g.y).toVar(), s_ = max(g.y.add(up.div(max(B0.z, 1e-3))), 1e-4).toVar(), A = skin.read(0, s_).toVar(), B = skin.read(1, s_).toVar(), an = g.x.add(A.z).add(aside.div(max(A0.x, 1e-3))).toVar(), c = cos(an).toVar(), s = sin(an).toVar(), N = normalize(vec3(B.x.mul(c), B.y, B.x.mul(s))).toVar(), E = vec3(s.negate(), 0, c).toVar(), L = cross(E, N).toVar();
        nSkin.assign(N); nHere.assign(normalize(E.mul(n.aside.mul(LOW)).add(L.mul(n.up.mul(LOW))).add(N.mul(n.high)))); behind.assign(skin.read(2, s_).xyz); T.assign(A.w);
        return vec3(A.x.mul(c), A.y, A.x.mul(s)).add(N.mul(high.mul(LOW).add(LIFT)));
      })();
      m.colorNode = Fn(() => { const p = positionWorld, v = normalize(cameraPosition.sub(p)).toVar(), turnW = x => normalize(modelWorldMatrix.mul(vec4(x, 0)).xyz), nn = turnW(nHere).toVar(); return gilt({ p, n: nn, v, at: own, size, lot, flat: 0.5, e: world.light({ point: p, normal: nn }).toVar(), behind, T, age }); })();
      const x = new THREE.Mesh(stuck[k], m); x.renderOrder = 2; own_.on.push(x); on.add(x); continue; }
    const m = new THREE.MeshBasicNodeMaterial(), g = attribute('grain', 'vec4'), o = attribute('odd', 'vec4'), high = broken[k].userData.high;
    const ownG = varying(positionGeometry), nSkin = varying(vec3(0)), nHere = varying(vec3(0)), up = varying(float(0)), seedV = varying(o.y), other = varying(o.w), heat = varying(float(0)), behind = varying(vec3(0)), sizeV = varying(float(0));
    m.positionNode = Fn(() => {
      const A = skin.read(0, g.y).toVar(), B = skin.read(1, g.y).toVar(), C = skin.read(2, g.y).toVar(), an = g.x.add(A.z).toVar(), c = cos(an).toVar(), s = sin(an).toVar(), N = normalize(vec3(B.x.mul(c), B.y, B.x.mul(s))).toVar(), E = vec3(s.negate(), 0, c).toVar(), L = cross(E, N).toVar();
      const ca = cos(o.x), sa = sin(o.x), X = E.mul(ca).add(L.mul(sa)), Z = L.mul(ca).sub(E.mul(sa)), age = max(U.now.sub(g.w), 0);
      // (pressed a third of its height into the glass as it is picked up)
      const q = positionLocal, lie = q.y.sub(float(high).mul(o.z.add(0.02))), there = select(U.now.greaterThanEqual(g.w), g.z, float(0)).toVar(), nl = normalLocal;
      nSkin.assign(N); nHere.assign(normalize(X.mul(nl.x).add(N.mul(nl.y)).add(Z.mul(nl.z)))); up.assign(q.y.div(high)); behind.assign(C.xyz); sizeV.assign(g.z);
      // it warms through in a second or two, the bigger the slower
      heat.assign(A.w.sub(A.w.sub(60).mul(exp(age.negate().div(g.z.mul(g.z).mul(4.2e5).add(0.35))))));
      return vec3(A.x.mul(c), A.y, A.x.mul(s)).add(X.mul(q.x).add(Z.mul(q.z)).add(N.mul(lie)).mul(there));
    })();
    m.colorNode = Fn(() => {
      const p = positionWorld, turnW = x => normalize(modelWorldMatrix.mul(vec4(x, 0)).xyz), n = shell(turnW(nHere), ownG.add(seedV.mul(9)), float(0.075)).toVar(), ns = turnW(nSkin).toVar(), v = normalize(cameraPosition.sub(p)).toVar(), { F, r } = sheen(n, v, p, 0.04);
      const facing = max(dot(ns, v), 0).toVar(), d = sizeV.mul(max(up, 0.05)).mul(1.4).div(max(facing, 0.35)).add(0.00006).toVar(), T = heat.toVar();
      // through it one sees the glow of the glass it sits on; at the very outline there is nothing behind it but the room
      const shines = behind.mul(smoothstep(0.0, 0.22, facing)).add(world.light({ point: p, normal: n }).mul(select(world.inside.greaterThan(0.5), mix(1, 0.25, smoothstep(0, 0.5, facing)), float(0)))), body = shines.mul(pass(d, T, other)).add(glow(d, T, other)), e = world.light({ point: p, normal: n }).toVar();
      // (metal hides what is behind it, and hardly glows: it throws back the glow round it)
      if (metal) return r.add(glitter({ p, n, v, at: ownG, size: sizeV, e }).add(behind.mul(vec3(...COPPER)).mul(0.10)).mul(float(1).sub(F)));
      const crushed = e.mul(pass(d.mul(0.4).add(0.0001), T, other)).mul(0.12);
      return r.add(body.add(crushed).mul(float(1).sub(F)));
    })();
    const x = new THREE.Mesh(stuck[k], m); x.renderOrder = 2; own_.on.push(x); on.add(x);
  }
  // (lay: others in their place; fine: they are sand; lot: of which lot, by which each has a slant of its own)
  return { U, bed, on, lay(grains, extra, fine = false, lot = 0) { const o = placed(grains, extra, fine, lot); for (const [mine, all] of [[own_.bed, o.lying], [own_.on, o.stuck]]) mine.forEach((x, k) => { x.geometry.dispose(); x.geometry = all[k]; x.visible = all[k].instanceCount > 0; }); } };
}
