// The colour as it lies on the glass and goes in: every chip drawn into one map over the turn and s, afresh whenever anything changes. The glass shader reads
// from it how far its skin stands out there and how steeply (daedala/nodes/glass, `raised`), and how much blue a ray crosses.
//
// How a chip melts flat is worked out, not drawn: on thick soft glass every ripple of the skin goes down at gamma k / 2 mu (surface tension, its wave
// number, the stiffness of the glass under it), so after a while the heights are the first ones blurred by a / 2 pi (a^2 + x^2)^1.5, where a, a length, is
// gamma / 2 mu added up over time. Two tenths of a millimetre make the edges round; two millimetres lay a chip flat. For a round lump that blur has an exact
// answer (in the coordinates that belong to a disc: m and z below), so each chip can be drawn by itself and they add up. The skin only goes up and down in
// this; that a chip also runs out as it sinks, the small ones first, is told by the same number (`runs` below). How soft the glass was, and for how long, is the solver's (`ripe`, from scripts/make.mjs).
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { studioViscosity } from 'daedala/solvers/glassoptics';
import { LEAVES } from './colour.js';
import { refuse } from './refuse.js';

const { Fn, If, atan, attribute, clamp, cos, dot, exp, float, floor, int, ivec2, length, log, max, min, mix, positionLocal, pow, select, sin, smoothstep, sqrt, step, texture, textureLoad, uniform, varying, vec2, vec3, vec4 } = TSL, TAU = Math.PI * 2;
export const LEN = 0.160;   // (m along the skin that the map covers: the bed did not reach farther)
export const PICKED = 0.62, SETTLED = 1.45;   // (how wide a chip lies, against R below: as it is picked up, and run out as far as it will; chosen, the first to match the shards in colour.js, the second beside photographs of crushed glass melted in: there the spots all but touch)
const RUNS = 0.9;   // (it has run two thirds of that way when a, below, is this much of R; chosen)
const WHOLE = 0.37, FULL = 0.6;   // (while they lie there as pieces: how much of the glass that `chipOf` gives a chip there is in the shard one sees picked up, as broad as PICKED has it, and which it keeps as it runs out; and how full its edge is then: 0.5 a drop, 1.5 one that runs out to nothing. The first is worked out, the second chosen)
const CHIPS = 6, THIN = 0.25;   // (how fast the blue stops orange light, 1/mm: whole chips, and as thin as it is once it has been blown out, where the mean of it is right)
const PRESSED = 0.35, SIDES = 6;   // (how much of a chip was pressed in as it was picked up; chosen)
const STEEP = 2.3, RIDGE = 0.10;   // (the steepest side a chip has, and how much higher than the first top the second starts; chosen)
const METAL = 4, OTHER = 8;   // (a grain with metal in it, `metal`, and one of the second of two glasses, `other`: added to the number that says how much higher it is than its faces say, which stays under 2, for a chip has no room for more)
const ROUNDS = 1.8, AWAY = [0.10, 0.42];   // (an edge is round over so many times what has run, a below: two flat faces blurred as told above have that curve between them; and by which z below its flat faces are gone, all chosen but the first)
// a chip: `size` across; `R` its mean radius, `thick` how thick it is in the middle once it is round: its glass is a fifth of its box, for they lie on their flat sides, and a lens of that much
export const chipOf = g => { const R = g.size * 0.46; return { R, thick: 0.20 * g.size ** 3 / (2 / 3 * Math.PI * R * R) }; };

// A chip was cold when it stuck, and it draws the glass under it down with it, as its neighbours do: so it goes into the fire far colder than the skin between them, and melts later, the thickest last.
// LAG, by its height h, mm: as it goes in it is this share of the way from the skin's heat back to the room's, the least of [a h, b + c h, most]; that falls by a factor e in every d + e h^2 seconds of fire; and as the fire
// heats a lump on its sides as on its top, while glass passes only 1.6 W/m K on, in the end it is `ahead` C hotter than the skin. One rule for the heat that is seen, that of its outer skin, and one for the lump and the glass under it, which have to go soft.
// scripts/chips.mjs works out how such lumps warm, and holds both rules against it (they lay on the glass for 4.5 s before that, as the film shows it, and cover 55 % of the skin: both chosen)
export const LAG = { seen: [0.40, 0.09, 0.17, 0.60, 0.95, 0.32, 80], soft: [0.30, 0.15, 0.10, 0.60, 1.0, 0.72, 45] }, lagOf = (h, what) => { const [a, b, c, most, d, e, ahead] = LAG[what]; return { share: Math.min(a * h, b + c * h, most), slow: d + e * h * h, ahead }; };
// (what a chip so high is of C, t seconds into the fire, where the skin is of T)
export const chipHeat = (T, h, t, what) => { const { share, slow, ahead } = lagOf(h, what), left = Math.exp(-t / slow); return T + ahead * (1 - left) - share * (T - 60) * left; };
const THICK = [0.9, 1.5, 2.1, 2.9];   // (the heights, mm, for which the melting is worked out: a chip between two of them melts between them)
// how far what lies there has flowed, for chips of these heights: how stiff the glass was is read back from how fast the skin went ({ dt, s, a }: the recording's), and it was stiffer by as much as they were colder; `fire`: how long they were in it, s
export function melting({ dt, s, a }, fire) {
  const HALF = 0.15, heats = a.slice(1).map((row, i) => row.map((v, k) => { const went = v - a[i][k]; if (went <= 0 || (i + 0.5) * dt > fire) return null; let lo = 300, hi = 1500; for (let n = 0; n < 32; n++) { const m = (lo + hi) / 2; if (studioViscosity(m) * went > HALF * dt) lo = m; else hi = m; } return lo; }));   // (HALF: half the pull of the glass's skin, N/m)
  return THICK.map(h => { const sum = s.map(() => 0); return a.map((row, i) => { if (i) row.forEach((v, k) => { const T = heats[i - 1][k]; sum[k] += T === null ? v - a[i - 1][k] : HALF * dt / studioViscosity(chipHeat(T, h, (i - 0.5) * dt, 'soft')); }); return sum.slice(); }); });
}

//   grains: from pickUp(); skinAt(s) -> { r, stretch, per (m of wall in a unit of w) } as they were picked up; ripe: { dt, s: [m], a: melting(...) } from the fire on
//   (a grain that is `other` is of the second of two glasses, one with `metal` is clear and has metal in it, and `leaf` is a sheet of gold)
//   layer.lay(grains, lot): others in their place; lot: which lot of them it is, by which every one has a shape of its own
export function createLayer(renderer, { grains, skinAt, ripe, size = 2048, seed = 41, ...rest }) {
  refuse('createLayer', rest);
  const FILLET = 0.00016 * Math.max(2048 / size, 1);   // (how far, m, the skin has drawn up round a chip, and how round its edges are; chosen: a map half as fine, for a phone, wants it twice as wide, or an edge that runs almost along the map's rows was a comb)
  const CELL = 256, cells = new Float32Array(CELL * 3 * 4), table = new THREE.DataTexture(cells, CELL, 3, THREE.RGBAFormat, THREE.FloatType); table.magFilter = table.minFilter = THREE.NearestFilter;
  const S = c => c / (CELL - 1) * LEN, skin0 = Array.from({ length: CELL }, (_, c) => skinAt(S(c))), read = (row, s) => { const x = clamp(s.div(LEN).mul(CELL - 1), 0, CELL - 1.001).toVar(), i = int(floor(x)).toVar(); return mix(textureLoad(table, ivec2(i, int(row))), textureLoad(table, ivec2(i.add(1), int(row))), x.sub(float(i))); };
  skin0.forEach((q, c) => { const a = skin0[Math.max(c - 1, 0)], b = skin0[Math.min(c + 1, CELL - 1)]; cells.set([q.r, (b.r - a.r) / (S(Math.min(c + 1, CELL - 1)) - S(Math.max(c - 1, 0))), q.per, q.stretch], 4 * c); });
  const U = { spread: uniform(1), runs: uniform(0), rolled: uniform(0), on: uniform(0), to: uniform(0.017), flowed: uniform(0), coat: uniform(0), dark: uniform(THIN), much: uniform(1), full: uniform(1.5), rubbed: uniform(0) };
  // The map keeps the blue as the share of light that it lets through (`dark`: how much of it a millimetre stops, as a power of e), so that a wide look at chips with clear glass between them sees that much
  // light come through, and not one even sheet of their mean thickness, which would be black. (Not as the share it stops: near one a half-float has no steps left, and whatever was thicker than a millimetre had
  // a hard, ragged edge. Near nought they are fine enough for 2.7 mm of a whole chip, and that is black)
  const passes = mm => exp(mm.mul(U.dark).negate()), deep = v => log(max(v, 7e-8)).negate().div(U.dark);

  // ---- the chips: broken glass, no two alike. Six sides, one steep and the next flat, and two tops that meet along an edge; drawn again a turn farther where the map's edge or the piece's nose would cut them
  const laid = (grains, lot) => { const rnd = (() => { let a = seed + lot * 4096; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })(), A = [], B = [], C = [], D = [], sides = [[], [], []], peaks = [];
  for (const g of grains) {
    const { R, thick } = chipOf(g), an = rnd() * TAU, long = 1 + 0.85 * rnd() ** 1.5, n = [], tilt = 0.34 * rnd(), way = rnd() * TAU;
    for (let i = 0; i < SIDES; i++) { const a = i / SIDES * TAU + (rnd() - 0.5) * 0.80, c = R * (0.70 + 0.72 * rnd() ** 1.4) / Math.hypot(Math.cos(a) / Math.sqrt(long), Math.sin(a) * Math.sqrt(long)); n.push(Math.cos(a + an) / c, Math.sin(a + an) / c); }
    // (leans: how far in each side comes on its way up, as a share of how far out it stands: from all but upright to a long slope, and never steeper than the glass can be followed over. top2: the other top's slope)
    const tall = thick * (1 - PRESSED), leans = Array.from({ length: SIDES }, (_, i) => Math.max(0.12 + 0.80 * rnd() ** 1.3, tall * Math.hypot(n[2 * i], n[2 * i + 1]) / STEEP)), steep2 = 0.45 + 0.75 * rnd(), way2 = way + Math.PI * (0.55 + 0.9 * rnd()), T = [tilt * Math.cos(way), tilt * Math.sin(way), steep2 * Math.cos(way2), steep2 * Math.sin(way2)];
    // (much: how much higher than its faces say, so that there is as much glass in it as in the drop it becomes, whatever its shape; and none stands higher than the map can tell)
    let sum = 0, peak = 0; const M = 18, W = 1.7 * R; for (let i = 0; i < M; i++) for (let j = 0; j < M; j++) { const x = ((i + 0.5) / M * 2 - 1) * W, y = ((j + 0.5) / M * 2 - 1) * W; let q = Math.min(1 + (T[0] * x + T[1] * y) / R, 1 + RIDGE + (T[2] * x + T[3] * y) / R); for (let k = 0; k < SIDES; k++) q = Math.min(q, (1 - n[2 * k] * x - n[2 * k + 1] * y) / leans[k]); if (q > 0) { sum += q; peak = Math.max(peak, q); } }
    const much = Math.min(2 / 3 * Math.PI * R * R / Math.max(sum * (2 * W / M) ** 2, 1e-12), 1.7, 0.00205 / (peak * tall)); peaks.push(peak * much);
    // (its farthest corner, in R: the square it is drawn in has to hold that)
    let corner = 1.62; for (let k = 0; k < 72; k++) { const x = Math.cos(k * TAU / 72), y = Math.sin(k * TAU / 72); let most = 0; for (let i = 0; i < SIDES; i++) most = Math.max(most, n[2 * i] * x + n[2 * i + 1] * y); corner = Math.max(corner, 1.02 / (most * R)); }
    const turn = ((g.turn % TAU) + TAU) % TAU, far = g.s < 0.014 ? [-TAU, 0, TAU] : turn < 0.3 ? [0, TAU] : turn > TAU - 0.3 ? [-TAU, 0] : [0];
    for (const f of far) { A.push(turn + f, g.s, R, thick); B.push(T[0], T[1], corner, much + (g.metal ? METAL : 0) + (g.other ? OTHER : 0)); C.push(...leans.slice(0, 4)); D.push(leans[4], leans[5], T[2], T[3]); sides.forEach((s, k) => s.push(...n.slice(4 * k, 4 * k + 4))); }
  }
  const count = A.length / 4, geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); geo.instanceCount = count; geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e3);
  for (const [k, v] of [['chip', A], ['more', B], ['sidesA', sides[0]], ['sidesB', sides[1]], ['sidesC', sides[2]], ['leansA', C], ['leansB', D]]) geo.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(v), 4));
    return { count, geo, chips: grains.map((g, i) => ({ s: g.s, peak: peaks[i], metal: !!g.metal, other: !!g.other, ...chipOf(g) })) }; };
  // (leaf: sheets of it, colour.js, which have no height and are no chips. Each is laid out here as it lies on the piece, every corner at its turn and s)
  const spreadOut = sheets => { const place = [], at = s => skin0[Math.min(Math.round(s / LEN * (CELL - 1)), CELL - 1)]; for (const g of sheets) { const q = at(g.s), c = Math.cos(g.way), s = Math.sin(g.way), k = g.size / 1.7, p = LEAVES()[g.kind].attributes.position, turn = ((g.turn % TAU) + TAU) % TAU; for (const f of [-TAU, 0, TAU]) for (let i = 0; i < p.count; i++) { const x = p.getX(i) * k, z = p.getZ(i) * k; place.push((turn + f + (x * c - z * s) / q.r) / Math.PI - 1, 1 - 2 * Math.max(g.s + (x * s + z * c) / q.stretch, 0) / LEN, 0); } } const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(place.length ? place : [0, 0, 0, 0, 0, 0, 0, 0, 0], 3)); return o; };
  const sorts = (all, lot = 0) => { const sheets = all.filter(g => g.leaf); return { ...laid(all.filter(g => !g.leaf), lot), spread_: spreadOut(sheets), metals: all.some(g => g.metal || g.leaf), two: all.some(g => g.other) }; };
  let { count, geo, chips, metals, two, spread_ } = sorts(grains);

  const chip = attribute('chip', 'vec4'), more = attribute('more', 'vec4'), away = varying(vec2(0)), own = varying(chip), extra = varying(more), sA = varying(attribute('sidesA', 'vec4')), sB = varying(attribute('sidesB', 'vec4')), sC = varying(attribute('sidesC', 'vec4')), lA = varying(attribute('leansA', 'vec4')), lB = varying(attribute('leansB', 'vec4')), ripeV = varying(float(0)), cut = varying(float(2)), wideV = varying(float(1));
  // how wide a chip of radius R lies where the skin has flowed by a
  // (how far the glass has flowed under a chip so high, m, out of the four that the table holds for a place)
  const under = (four, high) => { const h = high.mul(1e3).toVar(); return THICK.slice(1).reduce((v, b, i) => mix(v, [four.y, four.z, four.w][i], clamp(h.sub(THICK[i]).div(b - THICK[i]), 0, 1)), four.x); };
  const runs = (a, R) => U.spread.add(U.runs.mul(SETTLED - PICKED).mul(float(1).sub(exp(a.div(R).div(-RUNS)))));
  const m = new THREE.NodeMaterial(); m.transparent = m.forceSinglePass = true; m.depthTest = m.depthWrite = false; m.side = THREE.DoubleSide; m.fog = false; m.toneMapped = false;   // (in one go, not back sides first: it only adds up)
  // (heights and slopes add up; of the thickness of blue the greater counts: two chips cannot lie in one place, they meet along a line)
  m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = m.blendDst = THREE.OneFactor; m.blendEquationAlpha = THREE.MinEquation; m.blendSrcAlpha = m.blendDstAlpha = THREE.OneFactor;
  m.vertexNode = Fn(() => {
    const q = read(0, chip.y).toVar(), a = under(read(1, chip.y).toVar(), chip.w).toVar(), lies_ = runs(a, chip.z).toVar(), reach = chip.z.mul(lies_).mul(more.z).add(min(a.mul(1.5), 0.0011)).add(FILLET + 1e-4).toVar(), low = max(chip.y.sub(reach.div(q.w)), 0).toVar(), near = read(0, low).x, wide = select(low.lessThan(4e-4), float(Math.PI), min(reach.div(max(near, 1e-5)).mul(1.05), Math.PI)).toVar();
    ripeV.assign(a); wideV.assign(lies_); cut.assign(reach.div(chip.z.mul(lies_)).mul(0.80)); const s = clamp(chip.y.add(positionLocal.y.mul(reach).div(q.w)), 0, LEN).toVar(), t = positionLocal.x.mul(wide).toVar(); away.assign(vec2(t, s)); return vec4(chip.x.add(t).div(Math.PI).sub(1), float(1).sub(s.div(LEN).mul(2)), 0.5, 1);
  })();
  // how far out from its middle, 1 at its outline: by the side it lies toward, and near a corner by both, the less sharply the more it has run
  const rounded = z => mix(14, 3.2, smoothstep(0.01, 0.12, z)).toVar(), outline = (p, sharp) => { const N = [sA.xy, sA.zw, sB.xy, sB.zw, sC.xy, sC.zw], d = N.map(n => max(dot(n, p).div(wideV), 0).toVar()), most = max(d.reduce((x, y) => max(x, y)), 1e-6).toVar(), w = d.map(v => pow(v.div(most), sharp).toVar()), sum = w.reduce((x, y) => x.add(y)).toVar(); return { N, d, most, w, sum, rho: most.mul(pow(sum, sharp.reciprocal())).toVar() }; };
  // (which of the two glasses it is, whether there is metal in it, and how much higher it is than its faces say)
  const kindOf = () => { const other = step(OTHER - 1, extra.w).toVar(), rest_ = extra.w.sub(other.mul(OTHER)).toVar(), metal = step(METAL - 1, rest_).toVar(); return { other, metal, higher: rest_.sub(metal.mul(METAL)).toVar() }; };
  const shard = () => {
    // where that is from the chip's middle, on the skin laid flat: x round, y along (near the nose, which is nearly flat, straight across it)
    const q = read(0, away.y).toVar(), c = cos(away.x).toVar(), s = sin(away.x).toVar(), p = vec2(q.x.mul(s), away.y.sub(own.y).mul(q.w).sub(q.x.mul(c.oneMinus()))).toVar(), R = own.z.mul(wideV).toVar(), z = max(ripeV.div(R), 0.004).toVar();
    // (its corners go round first, over a tenth of its breadth; then its flat sides, by a third. Chosen, between the two shapes that are known)
    const early = float(1).sub(smoothstep(...AWAY, z)).toVar(), sharp = rounded(z);
    const { N, d, most, w, sum, rho } = outline(p, sharp), scale = pow(sum, sharp.reciprocal().sub(1)).toVar();
    const lean = N.map((n, i) => n.mul(w[i]).mul(most).div(max(d[i], most.mul(1e-3)))).reduce((x, y) => x.add(y)).mul(scale).div(wideV).toVar();   // (its slope)
    // a shard: what lies under all its sides and both its tops. Where two of them meet it is round, over FILLET at first (the map has nothing finer: turned from one point to the next, the skin throws each ray of light somewhere else, and every
    // shard had a rim of loose dots), and more and more as the glass runs; and so is the hollow all round its foot, where the skin has drawn up to it
    const { metal: kind, other, higher } = kindOf(), tall = own.w.mul(1 - PRESSED).mul(higher).toVar(), away_ = ripeV.mul(ROUNDS).add(FILLET * 0.5).div(tall).clamp(0.02, 0.8).toVar(), leans = [lA.x, lA.y, lA.z, lA.w, lB.x, lB.y];
    const faces = [...N.map((n, i) => ({ q: float(1).sub(dot(n, p).div(wideV)).div(leans[i]), g: n.div(wideV.mul(leans[i])).negate() })), { q: dot(extra.xy, p).div(R).add(1), g: extra.xy.div(R) }, { q: dot(lB.zw, p).div(R).add(1 + RIDGE), g: lB.zw.div(R) }].map(({ q, g }) => ({ q: q.toVar(), g }));
    const low = faces.map(f => f.q).reduce((x, y) => min(x, y)).toVar(), shares = faces.map(f => exp(low.sub(f.q).div(away_)).toVar()), all = shares.reduce((x, y) => x.add(y)).toVar(), top = low.sub(away_.mul(log(all))).toVar(), slope = faces.map((f, i) => f.g.mul(shares[i])).reduce((x, y) => x.add(y)).div(all).toVar();
    const foot = length(slope).mul(ripeV.mul(0.8).add(FILLET)).clamp(0.02, 0.6).toVar(), in_ = clamp(top.add(foot), 0, foot.mul(2)).toVar(), x = select(top.lessThan(foot), in_.mul(in_).div(foot.mul(4)), top).mul(higher).toVar(), dx = slope.mul(in_.div(foot.mul(2))).mul(higher).toVar();
    // a round lump (its height sqrt(1 - rho^2) at first), blurred by z: m (1 - y acot y), where rho^2 = (1 + y^2)(1 - m^2) and z = m y
    const b = rho.mul(rho).add(z.mul(z)).sub(1).toVar(), S_ = sqrt(b.mul(b).add(z.mul(z).mul(4))).toVar(), y2 = select(b.lessThan(0), z.mul(z).mul(2).div(S_.sub(b)), b.add(S_).mul(0.5)).toVar(), y = sqrt(max(y2, 1e-10)).toVar(), mu = z.div(y).toVar(), ac = atan(float(1).div(y)).toVar(), left = y.mul(ac).oneMinus().toVar();
    const edge = z.div(cut.mul(cut).add(z.mul(z)).pow(1.5)).mul(1 / 3), round = max(mu.mul(left).sub(edge), 0).toVar(), dround = left.mul(rho).mul(b.div(S_).sub(1)).div(mu.mul(2).max(1e-6)).add(mu.mul(y.div(y2.add(1)).sub(ac)).mul(rho).mul(b.div(S_).add(1)).div(y.mul(2))).toVar();
    const stands_ = own.w.mul(1 - PRESSED).toVar(), h = stands_.mul(mix(round, x, early)).toVar(), g = mix(lean.mul(dround), dx, early).mul(stands_).toVar();
    // melted in, it is thick in its middle and runs out to nothing at its edge (as much glass as before, whatever `full` is: hence the 2/3 and the 1); rolled out, it is thinner and wider and its middle flat. A shard is as thick as it is high
    const near = max(float(1).sub(min(rho, 1).pow2()), 0).toVar(), run_ = pow(near, U.full).mul(U.full.add(1)).mul(2 / 3), lens = mix(run_, sqrt(max(float(1).sub(pow(min(rho, 1), 4.5)), 0)), U.rolled), blue = own.w.mul(mix(lens.mul(U.much).div(wideV.mul(wideV)), x, early));
    const alongTurn = g.x.mul(q.x).mul(c).sub(g.y.mul(q.x).mul(s)), alongWall = g.x.mul(q.y).mul(s).add(g.y.mul(q.w.sub(q.y.mul(c.oneMinus())))).div(q.w);
    return { shape: vec3(h, alongTurn, alongWall).mul(1e3), deep: max(blue, 0).mul(1e3).mul(kind.oneMinus()).toVar(), other };   // (in mm; the glass that carries metal is clear)
  };
  m.fragmentNode = Fn(() => { const q = shard(); return vec4(q.shape, passes(q.deep)); })();
  const mesh = new THREE.Mesh(geo, m), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); mesh.frustumCulled = false; scene.add(mesh);
  const target = (n, mips = true) => { const t = new THREE.RenderTarget(n, n, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, generateMipmaps: mips, wrapS: THREE.RepeatWrapping }); t.texture.colorSpace = THREE.NoColorSpace; return t; };
  const map = target(size), run = target(size >> 1);
  // where a sheet that covers a whole map reads another map at the same place. Its own `uv` counts up from below, a map's rows down from above: read by that, all of it lay upside down, the foot's colour at the lip
  const there = () => vec2(TSL.uv().x, TSL.uv().y.oneMinus());

  // ---- which of two glasses lies there, where there are two (`other`): how much of each, in mm, the thickest chip of each; and of both together how much is the second, 0 to 1, in the last channel of `run`. Where neither lies it is as round about, so that a wide look, which takes in clear glass between chips, sees no third colour there
  let pair = null; const both = new THREE.NodeMaterial(); both.vertexNode = m.vertexNode; both.fragmentNode = Fn(() => { const q = shard(); return vec4(q.deep.mul(q.other.oneMinus()), q.deep.mul(q.other), 0, 1); })();
  both.transparent = both.forceSinglePass = true; both.depthTest = both.depthWrite = both.fog = both.toneMapped = false; both.side = THREE.DoubleSide; both.blending = THREE.CustomBlending; both.blendEquation = both.blendEquationAlpha = THREE.MaxEquation; both.blendSrc = both.blendDst = both.blendSrcAlpha = both.blendDstAlpha = THREE.OneFactor;
  const which = new THREE.NodeMaterial(); which.vertexNode = vec4(positionLocal.xy, 0.5, 1); which.transparent = which.forceSinglePass = true; which.depthTest = which.depthWrite = which.fog = which.toneMapped = false; which.side = THREE.DoubleSide; which.blending = THREE.CustomBlending; which.blendEquation = which.blendEquationAlpha = THREE.AddEquation; which.blendSrc = THREE.ZeroFactor; which.blendDst = THREE.OneFactor; which.blendSrcAlpha = THREE.OneFactor; which.blendDstAlpha = THREE.ZeroFactor;
  const pairs = new THREE.Mesh(geo, both), marked = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), which), scene4 = new THREE.Scene(), scene5 = new THREE.Scene(); pairs.frustumCulled = marked.frustumCulled = false; scene4.add(pairs); scene5.add(marked);
  const tells = () => { if (!pair) { pair = target(size >> 1); which.fragmentNode = Fn(() => { const at = there().toVar(), v = [[0, 1], [2, 0.03], [4, 0.001], [6, 3e-5]].map(([l, w]) => texture(pair.texture, at).level(l).xy.mul(w)).reduce((a, b) => a.add(b)).toVar(); return vec4(0, 0, 0, v.y.div(max(v.x.add(v.y), 1e-9))); })(); which.needsUpdate = true; } into(pair, scene4); into(run, scene5, false); };

  // ---- run together: what the steel and the heat smear, a millimetre or so all round
  const smear = new THREE.NodeMaterial(); smear.depthTest = smear.depthWrite = false; smear.fog = false; smear.toneMapped = false; smear.blending = THREE.NoBlending; smear.side = THREE.DoubleSide;
  smear.vertexNode = vec4(positionLocal.xy, 0.5, 1); smear.fragmentNode = Fn(() => {
    const at = there().toVar(), sum = float(0).toVar(), K = 3, sigma = 0.0009, r = max(read(0, at.y.mul(LEN)).x, 0.004).toVar(); let W = 0;
    for (let i = -K; i <= K; i++) for (let j = -K; j <= K; j++) { const w = Math.exp(-(i * i + j * j) / 4.5); W += w; sum.addAssign(deep(texture(map.texture, at.add(vec2(float(i * sigma / 1.5).div(r).div(TAU), j * sigma / 1.5 / LEN))).level(2).w).mul(w)); }
    return vec4(sum.div(W), 0, 0, 0);
  })();
  const full = new THREE.PlaneGeometry(2, 2), sheet = new THREE.Mesh(full, smear), scene2 = new THREE.Scene(); sheet.frustumCulled = false; scene2.add(sheet);

  // ---- how high the chip is that lies there, mm, in the second channel of that map (and in the third, whether it is one with metal in it): a chip is of one heat from side to side, as far as one sees, however thin its edge is. Drawn with the chips, as far as each has run; the first channel stays as it was
  const wipe = new THREE.NodeMaterial(); wipe.vertexNode = smear.vertexNode; wipe.fragmentNode = vec4(1, 0, 0, 1); wipe.blending = THREE.CustomBlending; wipe.blendEquation = THREE.AddEquation; wipe.blendSrc = THREE.ZeroFactor; wipe.blendDst = THREE.SrcColorFactor; wipe.blendSrcAlpha = THREE.ZeroFactor; wipe.blendDstAlpha = THREE.OneFactor;
  const whole = new THREE.NodeMaterial(); whole.vertexNode = m.vertexNode; whole.blending = THREE.CustomBlending; whole.blendEquation = whole.blendEquationAlpha = THREE.MaxEquation; whole.blendSrc = whole.blendDst = whole.blendSrcAlpha = whole.blendDstAlpha = THREE.OneFactor;
  whole.fragmentNode = Fn(() => { const q = read(0, away.y).toVar(), p = vec2(q.x.mul(sin(away.x)), away.y.sub(own.y).mul(q.w).sub(q.x.mul(cos(away.x).oneMinus()))).toVar(), flat = [sA.xy, sA.zw, sB.xy, sB.zw, sC.xy, sC.zw].map(n => dot(n, p).div(wideV)).reduce((x, y) => max(x, y)), { rho } = outline(p, rounded(max(ripeV.div(own.z.mul(wideV)), 0.004).toVar())); return vec4(0, select(flat.lessThan(1.08), own.w.mul(1e3), 0), smoothstep(1.06, 0.90, rho).mul(kindOf().metal), 0); })();
  const wiped = new THREE.Mesh(full, wipe), wholes = new THREE.Mesh(geo, whole), scene3 = new THREE.Scene(); for (const x of [wipe, whole]) { x.transparent = x.forceSinglePass = true; x.depthTest = x.depthWrite = x.fog = x.toneMapped = false; x.side = THREE.DoubleSide; } wholes.renderOrder = 1; wiped.frustumCulled = wholes.frustumCulled = false; scene3.add(wiped, wholes);
  const leaf_ = new THREE.NodeMaterial(); leaf_.vertexNode = vec4(positionLocal.xy, 0.5, 1); leaf_.fragmentNode = vec4(0, 0, 1, 0); leaf_.transparent = leaf_.forceSinglePass = true; leaf_.depthTest = leaf_.depthWrite = leaf_.fog = leaf_.toneMapped = false; leaf_.side = THREE.DoubleSide; leaf_.blending = THREE.CustomBlending; leaf_.blendEquation = leaf_.blendEquationAlpha = THREE.MaxEquation; leaf_.blendSrc = leaf_.blendDst = leaf_.blendSrcAlpha = leaf_.blendDstAlpha = THREE.OneFactor;
  const sheets_ = new THREE.Mesh(spread_, leaf_); sheets_.renderOrder = 2; sheets_.frustumCulled = false; scene3.add(sheets_);

  const into = (t, s, clear = true) => { const was = renderer.getRenderTarget(), auto = renderer.autoClear, tone = renderer.toneMapping, colour = new THREE.Color(), mrt = renderer.getMRT?.() ?? null; renderer.getClearColor(colour); const alpha = renderer.getClearAlpha(); renderer.setMRT?.(null); renderer.autoClear = clear; renderer.toneMapping = THREE.NoToneMapping; renderer.setClearColor(0, 1); renderer.setRenderTarget(t); renderer.render(s, cam); renderer.setRenderTarget(was); renderer.setClearColor(colour, alpha); renderer.autoClear = auto; renderer.toneMapping = tone; renderer.setMRT?.(mrt); };
  const steps = ripe.a[0].length, ripeAt = (secs, s, of) => { const a = ripe.a[of], k = Math.min(Math.max(secs / ripe.dt, 0), steps - 1.001), i = Math.floor(k), n = ripe.s.length, x = Math.min(Math.max((s - ripe.s[0]) / (ripe.s[n - 1] - ripe.s[0]) * (n - 1), 0), n - 1.001), j = Math.floor(x), row = q => q[j] + (q[j + 1] - q[j]) * (x - j); return row(a[i]) * (1 - k + i) + row(a[i + 1]) * (k - i); };
  const ripeUnder = (secs, s, high) => { const h = high * 1e3; let i = 0; while (i < THICK.length - 2 && h > THICK[i + 1]) i++; const k = Math.min(Math.max((h - THICK[i]) / (THICK[i + 1] - THICK[i]), 0), 1); return ripeAt(secs, s, i) * (1 - k) + ripeAt(secs, s, i + 1) * k; };
  // how far the highest of them stands out by then (with a little for its neighbours): the glass looks for lumps no farther off than that
  const highest = (secs, spread, runs) => { let most = 0; for (const c of chips) { const a = ripeUnder(secs, c.s, c.thick), z = Math.max(a / (c.R * (spread + runs * (SETTLED - PICKED) * (1 - Math.exp(-a / c.R / RUNS)))), 0.004), k = Math.min(Math.max((z - AWAY[0]) / (AWAY[1] - AWAY[0]), 0), 1), early = 1 - k * k * (3 - 2 * k); most = Math.max(most, c.thick * (1 - PRESSED) * (early * c.peak + (1 - early) * (1 - z * Math.atan(1 / z)))); } return Math.min(most * 1.15 + 5e-5, 0.0022); };
  // what of the skin has blue in it, and how much, at each place along it, all the way round: the glass of all the chips that lie within half a centimetre, over the skin there is for them (they lie as they fell, so of what they would cover together some lies on some). It thins as the wall does
  const lie = () => Array.from({ length: 65 }, (_, i) => { const at = i / 64 * LEN; let glass = 0, over = 0, area = 0, second = 0; for (let c = 0; c < CELL; c++) if (Math.abs(S(c) - at) < 0.005) area += TAU * skin0[c].r * skin0[c].stretch * LEN / (CELL - 1); for (const c of chips) if (!c.metal && Math.abs(c.s - at) < 0.005) { const v = 2 / 3 * Math.PI * c.R * c.R * c.thick; glass += v; if (c.other) second += v; over += Math.PI * (c.R * 1.55) ** 2; } return { share: glass / Math.max(area, 1e-9) / skin0[Math.round(i / 64 * (CELL - 1))].per, cover: 1 - Math.exp(-over / Math.max(area, 1e-9)), other: second / Math.max(glass, 1e-18) }; }); let lies = lie();
  let shown = null, stands = 0; const look = (spread, runs, rolled) => [spread.toFixed(4), runs.toFixed(3), rolled.toFixed(3), U.dark.value].join(), draw = (secs, spread, runs, rolled) => { for (let c = 0; c < CELL; c++) for (let of = 0; of < 4; of++) cells[4 * (CELL + c) + of] = ripeAt(secs, S(c), of); table.needsUpdate = true; U.spread.value = spread; U.runs.value = runs; U.rolled.value = rolled; into(map, scene); if (rolled < 1 || metals) into(run, scene3, false); if (two) tells(); stands = highest(secs, spread, runs); shown = look(spread, runs, rolled); };
  // whether the chips have run any farther since the map was drawn, or less far, by enough to be seen. Out of the fire they all but stand still, and the map costs 5 ms: drawn for every picture all the same, it made the shot in which the white rods are picked up too slow for a dense screen
  const CREEP = 1e-6, moved = secs => { for (let c = 0; c < CELL; c += 5) for (let of = 0; of < 4; of++) if (Math.abs(ripeAt(secs, S(c), of) - cells[4 * (CELL + c) + of]) > CREEP) return true; return false; };   // (CREEP: m, of what `a` above is: a thousandth of a small chip's radius; chosen)
  const ROLLED = 1.55;   // (how much wider each chip is once the piece has been rolled flush; chosen)
  // (once: how it all lies run together)
  const together = () => { draw(steps * ripe.dt, ROLLED, 0, 1); into(run, scene2); if (metals) into(run, scene3, false); if (two) into(run, scene5, false); }; together();

  return {
    // how the blue lies in the skin at s, for the light it gives (skin.js, `coat`); much: how much of each chip's glass is counted; and how much of it is the second of two glasses, `other`
    blue: (much = 1) => s => { const x = Math.min(s / LEN * 64, 63.999), i = Math.floor(x), k = x - i, of = n => lies[i][n] * (1 - k) + lies[i + 1][n] * k; return s > LEN + 0.004 ? { share: 0, cover: 0, other: 0 } : { share: of('share') * much, cover: of('cover'), other: of('other') }; },
    WHOLE, U, size, map: map.texture, run: run.texture, get count() { return count; }, ROLLED, get stands() { return stands; },
    lay(grains, lot = 0) { mesh.geometry.dispose(); spread_.dispose(); ({ count, geo, chips, metals, two, spread_ } = sorts(grains, lot)); mesh.geometry = wholes.geometry = pairs.geometry = geo; sheets_.geometry = spread_; lies = lie(); const { dark, much, full } = U, was = [dark.value, much.value, full.value]; dark.value = THIN; much.value = 1; full.value = 1.5; together(); [dark.value, much.value, full.value] = was; shown = null; },
    // the chip that lies there: how far its skin stands out just there, and how high it was as a lump (mm; 0: no chip)
    chipAt: ({ turn, s }) => { const at = vec2(turn.div(TAU), s.div(LEN)); return vec2(texture(map.texture, at).level(1).x, texture(run.texture, at).level(0).y).mul(U.on); },
    // ... how much of what lies there is the second of two glasses, 0 to 1 (as daedala/nodes/glass wants it, `other`)
    otherAt: ({ turn, s, blur = 0 }) => texture(run.texture, vec2(turn.div(TAU), s.div(LEN))).level(clamp(TSL.log2(max(float(blur).mul(size / 2 / TAU), 1)), 0, 6)).w,
    // ... and how much metal lies there, 0 to 1
    metalAt: ({ turn, s }) => texture(run.texture, vec2(turn.div(TAU), s.div(LEN))).level(0).z.mul(U.coat),
    // ... and, where that is leaf, how far the glass under it has been drawn out since it was laid on: how many times as wide, round the axis, how many times as long, up the wall, and how many metres of wall lie in a metre of s (as daedala/nodes/glass wants it, `torn`). draws: told by the skin as it is now
    tornAt: ({ s }) => read(2, s).xyz,
    draws(skin) { for (let c = 0; c < CELL; c++) { const q = skin.at(S(c)); cells.set([q.r / Math.max(skin0[c].r, 1e-4), q.stretch / Math.max(skin0[c].stretch, 1e-4), q.stretch, 0], 4 * (2 * CELL + c)); } table.needsUpdate = true; },
    // melted: seconds in the fire; spread: how wide each lies, but for what it has run (runs: 1 while they lie as they melted); rolled: how far they have been rolled flat, 0 to 1
    set({ melted, spread = 1, runs = 0, rolled = 1, whole = false }) {   // (whole: the chips are still whole, and dark)
      melted = Math.min(melted, (steps - 1) * ripe.dt);   // (past the end of the table nothing moves any more)
      U.dark.value = whole ? CHIPS : THIN; U.much.value = whole ? WHOLE : 1; U.full.value = whole ? FULL : 1.5; if (look(spread, runs, rolled) === shown && !moved(melted)) return false; draw(melted, spread, runs, rolled); return true; },
    // for the glass: what stands out from its skin
    raised: { most: 0.0022, wide: 0.0009, at: ({ turn, s, blur }) => { const v = texture(map.texture, vec2(turn.div(TAU), s.div(LEN))).level(blur ? clamp(TSL.log2(max(blur.mul(size / TAU), 1)), 0, 6) : 0).toVar(); return vec3(min(v.x, 2.15), v.y, v.z).mul(1e-3); } },
    // while they lie there as lumps: how deep the chip reaches that lies there, as a share of the wall's depth: as much of it is under the skin as does not stand out. All that
    // stands out is chip: as a lump goes down and wide its height keeps its volume, and that was the chip's. (Never less under it than was pressed in, told by its height: the blue is kept as light let through, which
    // is not even from one point of the map to the next, and says nothing past 2.7 mm). on: how much of what stands out the ray meets as a shape; the rest of it counts here
    under({ turn, s, blur = 0, on = 1 }) {
      const level = clamp(TSL.log2(max(float(blur).mul(size / TAU), 1)), 0, 5).toVar(), v = texture(map.texture, vec2(turn.div(TAU), s.div(LEN))).level(level).toVar();
      return max(deep(v.w), v.x.div(1 - PRESSED)).sub(v.x.mul(on)).div(read(0, s).z.mul(1e3));
    },
    // and how much blue there is, as a share of the coat's own thickness; and how much of that is the second of two glasses: vec2
    // (rubbed: how far round the board has drawn the skin that lies on it, rad. The twist had wound the chips by the tip into rings a millimetre apart, and flat, and seen aslant, they were the grooves of a gramophone record. The board does not turn with the
    // glass: the bottom is pressed on it for a whole turn of the pipe, and the soft skin, which is all the blue there is, is dragged round and its colours run together. FLAT: out to where along the wall that goes, m, fading between the two: chosen)
    vary({ turn, s, blur = 0, sweep = 0 }) {
      const N = 5, FLAT = [0.019, 0.029], share = float(0).toVar(), step_ = max(float(sweep), U.rubbed.mul(float(1).sub(TSL.smoothstep(...FLAT, s)))).div(N).toVar(), level = clamp(TSL.log2(max(max(float(blur), step_.mul(0.8)).mul(size / TAU), 1)), 0, 7).toVar(), c = vec3(0).toVar(), up = s.sub(max(s.sub(0.118), 0).mul(clamp(U.flowed.div(0.4), 0, 1)).mul(0.6)).toVar();   // (run together, the colour draws up toward the neck, where the bed did not reach; chosen)
      const one = (k, by) => { const at = vec2(turn.add(step_.mul(k)).div(TAU), up.div(LEN)), v = texture(map.texture, at).level(level), r = texture(run.texture, at).level(max(level.sub(1), 0)).toVar(); share.addAssign(r.w.mul(by)); return vec3(v.x, deep(v.w), r.x).mul(by); };
      If(step_.greaterThan(1e-4), () => { for (let k = 0; k < N; k++) c.addAssign(one(k - (N - 1) / 2, 1 / N)); }).Else(() => { c.assign(one(0, 1)); });
      return vec2(mix(c.y, c.z, U.flowed).div(c.x.mul(U.on).add(U.to.mul(read(0, up).z).mul(1e3))).mul(U.coat).mul(step(up, LEN)), share);
    },
  };
}
