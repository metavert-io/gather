// Iron as a hot shop has it: black with scale, pitted, and near the glass lit by its own heat. The blowpipe; and the pipe, the second rod and a tool's two
// blades once more, as simple solids that the glass's own shader can meet, so that they are seen through the glass and mirrored in it.
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { blackbody } from 'daedala/solvers/glassoptics';
import { refuse } from './refuse.js';

const { Fn, If, abs, clamp, cos, dot, exp, float, floor, fwidth, hash, length, max, min, mix, mx_noise_float, mx_noise_vec3, modelWorldMatrix, normalLocal, normalize, pow, positionLocal, positionWorld, normalWorld, cameraPosition, reflect, select, sin, smoothstep, sqrt, uniform, vec2, vec3, vec4, cross } = TSL;
export const R = 0.0125, SHAFT = 0.0085, HEAD = 0.045, BORE = 0.007;   // (m) the pipe's head, the shaft behind it, how long the head is (chosen), the hole down it
export const ROD = 0.0065, RUBBED = 0.50;   // the second rod's radius (chosen: the 13 mm bar a shop has most of); and how far use has rubbed it to grey steel (chosen: a black one can't be made out in the evening shop)

// Oxidised steel glows as a grey body: nearly as bright as black at the same heat
export function steelGlow(celsius) {
  const table = steelGlow.table ??= (() => { const N = 96, d = new Uint16Array(N * 4); for (let i = 0; i < N; i++) { const c = 300 + 1000 * i / (N - 1), v = blackbody(c); for (let k = 0; k < 3; k++) d[4 * i + k] = THREE.DataUtils.toHalfFloat(Math.sqrt(v[k] * 0.8)); d[4 * i + 3] = THREE.DataUtils.toHalfFloat(1); }
    const t = new THREE.DataTexture(d, N, 1, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
  const r = TSL.texture(table, TSL.vec2(clamp(float(celsius).sub(300).div(1000), 0.005, 0.995), 0.5)).level(0).rgb;
  return r.mul(r);
}

// ---------------------------------------------------------------- how it looks
// The small round pits that scale leaves where it breaks away: one to a cell of E metres, no two alike. -> { deep: 0 to 1, lean: the way its side faces (in l's own frame) }
const pits = (l, E, wide) => {
  const q = l.div(E).add(vec3(40, 6, 40)).toVar(), c = floor(q).toVar(), id = c.x.add(c.z.mul(97)).add(c.y.mul(9409)).toVar(), h = k => hash(id.add(k));
  const v = q.sub(c).sub(vec3(h(7919), h(104729), h(15485)).mul(0.44).add(0.28)).toVar(), r = pow(h(1299709), 2).mul(wide).add(0.05).toVar(), d = length(v).div(r).toVar();
  return { deep: smoothstep(1.05, 0.5, d), lean: v.div(r).mul(smoothstep(1.35, 0.8, d)).negate() };
};
// The glowing piece as a ray from a thing close beside it finds it. As shop.js has it (glowSeen), but for `near` of 1: then its edge is as soft as a rough face sees what is as near as that, also where the ray has
// hardly set out: on the flat faces of a tool that lies in line with the piece its light would end at a line
const pieceSeen = ({ shop, o, d, spread, near }) => { const g = shop.glows.find(q => q.rod); if (!g) return shop.glowSeen({ o, d, spread }); const n = g.rod.length, ao = o.sub(g.rod[0].at).toVar(), b = dot(d, g.way).toVar(), e = dot(ao, d), f = dot(ao, g.way), t = clamp(f.sub(b.mul(e)).div(max(float(1).sub(b.mul(b)), 1e-4)), g.long.mul(-0.5), g.long.mul(n - 0.5)).toVar(), s = max(t.mul(b).sub(e), 0).toVar(), miss = length(o.add(d.mul(s)).sub(g.rod[0].at.add(g.way.mul(t)))).toVar(), x = clamp(t.div(g.long), 0, n - 1).toVar();
  let L = vec3(0), R = float(0); g.rod.forEach((q, i) => { const k = max(float(1).sub(abs(x.sub(i))), 0); L = L.add(q.radiance.mul(k)); R = R.add(q.r.mul(k)); }); const r = R.toVar(), soft = max(float(spread).mul(max(s, miss.mul(near).mul(1.6))), 0.0006).toVar(); return L.mul(smoothstep(r.add(soft), max(r.sub(soft), 0), miss)).mul(clamp(r.div(soft), 0, 1)).mul(mix(TSL.step(1e-4, s), smoothstep(-0.25, 0.35, b.mul(t.sub(f)).div(max(abs(t.sub(f)), 1e-4))), near)); };
// The nub that tweezers hold and the thin neck behind it (ends.js) glow too, close beside the steel, and the shop's own lights know nothing of them: they begin where the recorded piece does. So the two tools that touch them, tweezers and shears, have this as well (heldMaterial, `beside`; no other thing pays for it).
// It is PLACES places along the axis, evenly from the nub's tip (`from`, in the shop) to the shoulder, each as thick and as bright as the glass is there (r 0: nothing is there: the gap where it has been cut)
const PLACES = 28; export const besideNeck = { on: uniform(0), from: uniform(new THREE.Vector3()), way: uniform(new THREE.Vector3(1, 0, 0)), step: uniform(0.001), of: Array.from({ length: PLACES }, () => new THREE.Vector4()) };
const neckAt = TSL.uniformArray(besideNeck.of, 'vec4');
// -> { L: what a ray finds of it, much: how much of the ray it fills }; and what falls from it on a place that faces n (over pi), the glass taken as so many small balls
const neckSeen = ({ o, d, spread }) => { const N = besideNeck, ao = o.sub(N.from).toVar(), b = dot(d, N.way).toVar(), e = dot(ao, d).toVar(), f = dot(ao, N.way).toVar(), t = clamp(f.sub(b.mul(e)).div(max(float(1).sub(b.mul(b)), 1e-3)), 0, N.step.mul(PLACES - 1.001)).toVar(), s = max(t.mul(b).sub(e), 0).toVar(), miss = length(o.add(d.mul(s)).sub(N.from.add(N.way.mul(t)))).toVar(), x = t.div(N.step).toVar(), i = TSL.int(floor(x)).toVar(), q = mix(neckAt.element(i), neckAt.element(i.add(1)), x.sub(floor(x))).toVar(), soft = max(s.mul(spread), 0.0003).toVar();
  return { L: q.xyz, much: smoothstep(q.w.add(soft), max(q.w.sub(soft), 0), miss).mul(clamp(q.w.div(soft), 0, 1)).mul(N.on) }; };
const neckOn = ({ p, n }) => { const N = besideNeck, sum = vec3(0).toVar(); TSL.Loop({ start: TSL.int(0), end: TSL.int(PLACES), type: 'int', condition: '<' }, ({ i }) => { const q = neckAt.element(i).toVar(), v = N.from.add(N.way.mul(N.step.mul(float(i)))).sub(p).toVar(), d2 = max(dot(v, v), q.w.mul(q.w).add(1e-8)).toVar(); sum.addAssign(q.xyz.mul(max(dot(n, v), 0).div(sqrt(d2)).mul(q.w.mul(2).mul(N.step)).div(d2.mul(Math.PI)))); }); return sum.mul(N.on); };
// What a surface shows: the room in it, as soft as it is rough, and the light it scatters. base, f0: what it sends back of light that goes in, and straight off it; spread: how wide its
// reflections are (radians); nn: the way it faces for the light (n, tilted by its pits); glow: how much of the piece's own light finds it; turns: how far nn turns across a pixel
const shown = ({ world, bright, p, n, nn, v, base, f0, edge, spread, glow, turns = 0, haze = 0.2, soft = 0, beside = false }) => {
  const { shop } = world, f = f0.add(vec3(1).sub(f0).mul(pow(float(1).sub(max(dot(nn, v), min(float(turns), 1).mul(0.45))), 5).mul(edge))).toVar(), d = normalize(reflect(v.negate(), nn)).toVar(), o = p.add(n.mul(0.002)).toVar();
  const seen = world.surroundings(null, 'piece')({ origin: o, dir: d, spread }).add(pieceSeen({ shop, o, d, spread: spread.mul(1.5).add(haze), near: float(soft) }).mul(glow)).toVar(), lit = world.light({ point: p, normal: nn }).add(shop.glowOn({ point: p, normal: nn }, 'piece').mul(float(glow).div(Math.PI))).toVar();
  // (from so near, the fine scratches of the steel throw its light about widely: a glow along the edge that is beside it, and no image; how widely: chosen)
  if (beside) { const k = neckSeen({ o, d, spread: spread.mul(1.5).add(0.30) }); seen.assign(mix(seen, k.L, k.much)); lit.addAssign(neckOn({ p: o, n: nn })); } seen.mulAssign(f); lit.mulAssign(base);
  const much = max(seen.x, max(seen.y, seen.z)).div(float(bright).mul(0.8)).toVar(); return seen.div(mix(max(much, 1), much.add(1), soft)).add(lit);   // (at its very edge it mirrors the fire: a line thinner than a pixel, which would break into dots, so it is kept within the picture's range. soft: 1 for steel, whose lights end in a long slope, not at once)
};
// Black iron. l: the place on the thing itself (m), so that its marks go with it; worn: 0 all scale, 1 rubbed to grey steel; smooth: 0 dry scale, 1 waxed and oiled
// -> { tilt (how its skin leans there, in l's own frame), base, f0, edge, spread, cool (C its scale is below the iron under it) }
// (its colours are chosen, beside photographs of pipes and jacks: near black, blue where the scale is whole and brown where it has rusted; and so is its wear, which is patchy, and drawn lengthwise)
const iron = ({ l, worn, smooth }) => {
  const patch = mx_noise_float(l.mul(vec3(70, 26, 70))).toVar(), grain = mx_noise_vec3(l.mul(vec3(900, 620, 900))).toVar(), big = pits(l, 0.0034, 0.26), small = pits(l.add(0.0007), 0.0016, 0.24), rub = float(worn).mul(patch.mul(0.7).add(mx_noise_float(l.mul(vec3(1100, 34, 1100))).mul(0.6)).add(1)).clamp(0, 1).toVar(), even = float(1).sub(rub.mul(0.7)).mul(float(1).sub(float(smooth).mul(1.2)).max(0.12)).toVar();
  const cloud = mx_noise_float(l.mul(vec3(240, 120, 240))).toVar(), deep = max(big.deep, small.deep.mul(0.8)).mul(even).toVar(), brown = smoothstep(-0.35, 0.45, patch.add(grain.x.mul(0.30))).toVar(), hollow = float(1).sub(deep.mul(0.6)).toVar();
  return { tilt: grain.mul(0.12).add(big.lean.mul(0.42)).add(small.lean.mul(0.30)).mul(even),
    base: mix(mix(vec3(0.0098, 0.0118, 0.0150), vec3(0.0240, 0.0152, 0.0105), brown).mul(grain.y.mul(0.5).add(1)), vec3(0.092, 0.078, 0.060), rub).mul(hollow).mul(float(1).sub(float(smooth).mul(0.4))), f0: mix(mix(vec3(0.019, 0.022, 0.027), vec3(0.026, 0.020, 0.015), brown), vec3(0.21, 0.186, 0.150), rub).mul(hollow).mul(float(1).sub(float(smooth).mul(0.35))),
    edge: mix(0.12, 0.30, smooth), spread: mix(mix(float(0.70), 0.40, rub), 0.34, smooth).add(grain.z.mul(0.10)), cool: smoothstep(0.05, 0.75, grain.x.add(cloud.mul(0.5))).mul(smoothstep(-0.30, 0.45, cloud)).mul(44).add(small.deep.mul(smoothstep(-0.1, 0.5, cloud)).mul(34)).sub(patch.mul(60)).sub(cloud.mul(34)).mul(0.45), soft: float(0) };
};
// Tool steel: forged, ground, and kept smooth by use, with hair-fine scratches along it. Almost half of a blade is black with burnt wax, glossy where that is thick and matt where it has flaked; past that heat has coloured the steel, in a band two
// fingers wide: blue, purple, bronze and straw, and then its own grey, spotted with wax, dark again toward the hand. up: how far along the blade (0 at the points, 1 at its heel; 2: brass, that heat has browned); inner, outer: how far a place is from its two edges (m): there the glass rubs it bright
// (its colours, and how far up each of them goes, are chosen, beside the jacks of hot-colour/07)
const TINT = [[0.05, [0.030, 0.030, 0.032]], [0.40, [0.038, 0.038, 0.042]], [0.46, [0.062, 0.076, 0.110]], [0.495, [0.112, 0.092, 0.122]], [0.53, [0.205, 0.142, 0.100]], [0.57, [0.310, 0.262, 0.190]], [0.62, [0.350, 0.352, 0.350]], [0.90, [0.330, 0.336, 0.342]], [1.02, [0.120, 0.124, 0.130]]];
const steel = ({ l, up, inner, outer }) => {
  const cloud = mx_noise_float(l.mul(vec3(110, 80, 110))).toVar(), smear = mx_noise_float(l.mul(vec3(300, 150, 300)).add(9)).add(mx_noise_float(l.mul(vec3(1150, 620, 1150)).add(3)).mul(0.55)).toVar(), scratch = mx_noise_vec3(l.mul(vec3(3600, 60, 3600))).toVar(), dents = mx_noise_vec3(l.mul(vec3(64, 48, 64))).toVar(), x = float(up).add(cloud.mul(0.030)).add(smear.mul(0.012)).toVar(), c = vec3(...TINT[0][1]).toVar();
  for (let i = 1; i < TINT.length; i++) c.assign(mix(c, vec3(...TINT[i][1]), smoothstep(TINT[i - 1][0], TINT[i][0], x)));
  c.assign(mix(c, mix(vec3(0.46, 0.30, 0.115), vec3(0.20, 0.115, 0.055), smoothstep(-0.25, 0.45, cloud)), smoothstep(1.4, 1.6, float(up))));
  const rub = max(smoothstep(0.0013, 0.0004, inner), smoothstep(0.0010, 0.0003, outer).mul(0.8)).mul(smoothstep(0.02, 0.10, up)).mul(smoothstep(0.86, 0.55, up)).mul(scratch.y.mul(0.5).add(cloud.mul(0.9)).add(smear.mul(0.9)).add(0.62)).clamp(0, 1).mul(mix(0.45, 1, smoothstep(0.40, 0.75, x))).toVar(), waxed = smoothstep(0.52, 0.40, x).toVar(), dirt = smoothstep(-0.35, 0.95, smear.add(cloud.mul(0.6))).mul(float(1).sub(waxed)).mul(smoothstep(1.4, 1.2, up)).toVar(), flaked = smoothstep(0, 0.85, cloud.mul(0.7).sub(smear)).mul(waxed).toVar();
  c.assign(mix(mix(c, vec3(0.045, 0.043, 0.042), dirt.mul(0.62)), vec3(0.086, 0.083, 0.080), flaked.mul(0.7)));
  const f0 = mix(c.mul(cloud.mul(0.20).add(scratch.y.mul(0.14)).add(0.92)), vec3(0.58, 0.575, 0.56), rub.mul(0.9)).toVar();
  return { tilt: vec3(scratch.x, 0, scratch.z).mul(0.030).mul(float(1).sub(waxed.mul(0.7))).add(dents.mul(0.045)), base: f0.mul(0.14), f0, edge: 0.6, soft: 1, spread: mix(mix(cloud.mul(0.05).add(0.21).add(dirt.mul(0.16)), 0.11, rub), flaked.mul(0.30).add(0.17), waxed), haze: 0.05 };
};
// wet: 1 where hot glass has lain on it: that takes the scale up, and what shows through the glass is grey steel, drawn into fine lines round it, in a skin of small bubbles that catch the
// light, thickest at its very end (chosen, beside the pipe's end inside the clear collar of hot-colour/03). While it glows none of that is seen
// blade: { on, up, inner, outer }: where it is on, the thing is a steel tool (as above)
export const ironAt = ({ world, bright, T, p, n, v, l, to, worn = 0, smooth = 0, dull = 1, glow = 1, wet = null, blade: made = null, ...rest }) => {
  refuse('ironAt', rest); const s = iron({ l, worn, smooth }); for (const k in s) s[k] = s[k].toVar(); if (made) If(made.on, () => { const q = steel({ l, ...made }); for (const k in s) s[k].assign(q[k] ?? 0); });
  const { tilt, base, f0, edge, spread, cool, soft } = s, nn = normalize(n.add(to(tilt))).toVar(), dry = base.toVar();
  if (wet) If(wet.greaterThan(0.001), () => { const round = length(l.xz), line = mx_noise_float(vec3(l.x.mul(90), l.y.add(round).mul(1500), l.z.mul(90))).toVar(), b = pits(l.mul(1.02), 0.0011, 0.30), many = smoothstep(0.0030, 0.0005, l.y).mul(0.55).add(0.45);
    dry.assign(mix(dry, vec3(0.040, 0.041, 0.043).mul(line.mul(0.55).add(1)).mul(tilt.x.mul(1.6).add(1)).add(b.deep.mul(many).mul(0.16)), wet)); });
  return shown({ world, bright, p, n, nn, v, base: dry, f0: f0.toVar(), edge, spread: spread.mul(dull).toVar(), glow, soft }).add(steelGlow(float(T).sub(wet ? cool.mul(float(1).sub(float(wet).mul(0.8))) : cool)).mul(0.85));   // (hot, its loose scale is cooler than the iron under it, and shows as dark flecks)
};

// ---------------------------------------------------------------- how hot
// How hot a rod is, y metres from its end. Where glass lies round it (LAPPED, m: as far as the collar goes up the pipe, ends.js) it is as hot as that has made it. Past it, it gives its heat to the room, and what comes down it keeps it red for no more than a
// centimetre: in steel 4 mm thick the heat falls to a third in 21 mm (sqrt(k d / h), with k 30 W/m K and h 260 W/m2 K at that heat). And what stood in a fire was reddened from outside, a hand's breadth
// of it (fired), and goes dark again as one watches: 40 mm from its end it has 0.88 of that heat, at 60 mm 0.72 (REDDENS: chosen, a little longer than a sum of heat along it gives, 0.080)
const LAPPED = 0.0182, FALLS = 0.021, REDDENS = 0.095;
export const heatAlong = (celsius, y, fired = 20) => max(float(celsius).sub(20).mul(exp(max(y.sub(LAPPED), 0).div(-FALLS))), float(fired).sub(20).mul(exp(pow(max(y, 0).div(REDDENS), 2.4).negate()))).add(20);
export const pipeHeat = uniform(700), rodHeat = uniform(500), pipeFired = uniform(20), rodFired = uniform(20);   // (C, at the end of the pipe and of the second rod; and on their outsides)
// What each heat brings the pipe's end to, and how it falls away between them (all chosen, by the photographs: red as it leaves a fire, black within a minute)
const HEATS = { gather: 1000, melt: 960, soften: 940, heat: 950, even: 930 }, COOL = 560, FADE = 34;
export function pipeWarmth(rec, t) {
  let T = COOL; for (const s of rec.meta.stages) { if (t < s.from) break; const last = Math.min(t, s.to) - s.from, top = s.name in HEATS ? HEATS[s.name] : null; if (s.name === 'gather') T = COOL + (top - COOL) * Math.exp(-last / FADE); else if (top) T += (top - T) * (1 - Math.exp(-last / 5)); else T = COOL + (T - COOL) * Math.exp(-last / FADE); }
  return T;
}
// And its outside, past the glass: what each fire brings it to. A sum of heat along a pipe of this wall (28 W/m K, 0.8 of a black body's glow, a fire of 1150 C for as long as each of these lasts) comes to 785 to 860 C at the glass, falling by 3 or 4 C a
// second. But the pictures are exposed for glass at a thousand degrees and more, and next to that such steel is black: beside the photographs (hot-colour/06, a dull red at the glass that is gone two widths of the pipe on; gather/02) the eye missed it.
// So it is shown hotter than that as it comes out, by 40 to 110 degrees (by most out of the fire the chips melt in: that shot is exposed for glass two stops brighter than the others), and it goes dark two or three times as fast, just as its end does: one
// sees it cool, where minutes of a shop's work are told in seconds (all of FIRED is chosen). It goes into the pot cold, and is as hot as that brings it when it leaves (DIPS: from when on it is in there, s, and how soon it takes that on: chosen; by the seconds of that shot, pot.js,
// while the recording waits for the glass to be lifted out)
const FIRED = { gather: 940, melt: 970, soften: 910, heat: 905, even: 915 }, DIPS = [0.6, 1.5];
export const pipeDipped = t => 20 + (FIRED.gather - 20) * (1 - Math.exp(-Math.max(t - DIPS[0], 0) / DIPS[1]));
export function pipeOutside(rec, t) {
  let T = 20; for (const s of rec.meta.stages) { if (t < s.from) break; const last = Math.min(t, s.to) - s.from, top = FIRED[s.name]; T = s.name === 'gather' ? (t < s.to ? 20 : top) : top ? T + (top - T) * (1 - Math.exp(-last / 5)) : Math.min(T, COOL) + Math.max(T - COOL, 0) * Math.exp(-last / FADE); }
  return T;
}

// ---------------------------------------------------------------- the blowpipe
// a rod turned from an outline [[r, y], ...] (m), never quite true: rough: how far its skin strays (m), where `free` says it may (y => 0 to 1)
export function turnedRod(P, { sides = 56, step = 0.0025, rough = 0.00022, free = () => 1 } = {}) {
  const fine = []; for (let i = 0; i < P.length - 1; i++) { const [a, b] = [P[i], P[i + 1]], long = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.min(60, Math.ceil(long / (step * (a[1] > 0.2 ? 8 : 1))))); for (let k = 0; k < n; k++) fine.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } fine.push(P.at(-1));
  const g = new THREE.LatheGeometry(fine.map(p => new THREE.Vector2(...p)), sides), v = g.attributes.position, m = fine.length;
  for (let i = 0; i < v.count; i++) { const x = v.getX(i), y = v.getY(i), z = v.getZ(i), r = Math.hypot(x, z), a = Math.atan2(x, z); if (r < 1e-4) continue; const w = Math.sin(3 * a + y * 190) * Math.sin(y * 410 + 1) + 0.8 * Math.sin(5 * a - y * 330 + 2) * Math.sin(y * 730) + 0.6 * Math.sin(9 * a + y * 910) * Math.sin(2 * a - y * 1290 + 1), k = 1 + rough * w * free(y) / r; v.setXYZ(i, x * k, y, z * k); }
  g.computeVertexNormals(); const N = g.attributes.normal; for (let j = 0; j < m; j++) { const a = j, b = sides * m + j, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; for (const i of [a, b]) N.setXYZ(i, x / l, y / l, z / l); }   // (the seam round it: one normal)
  return g;
}
const rough_ = y => Math.min(Math.max((y - 0.021) / 0.010, 0), 1), soft = t => { t = Math.min(Math.max(t, 0), 1); return t * t * (3 - 2 * t); };   // (true where glass can lie on it, rough past that)
// a slim shaft, the head it is welded to, and the lumpy bead of the weld
const PIPE = [[0.0004, 0.0006], [BORE, 0.0006], [BORE + 0.0004, 0], [R - 0.0004, 0], [R, 0.0005], [R, HEAD], [0.0117, HEAD + 0.010], [0.0099, HEAD + 0.024], [0.0096, HEAD + 0.027], [0.0104, HEAD + 0.029], [0.0106, HEAD + 0.032], [0.0098, HEAD + 0.035], [SHAFT, HEAD + 0.038], [SHAFT, 1.42]];
// The one material for everything solid that is held: pipe, rod and tools. look: a vec4 at every corner of a mesh, [what (0 iron, 1 wood), worn (wood: charred), smooth, heat (0 none, 1 the
// pipe's, 2 the second rod's: along its own y)]; or, for a steel tool, [2, up, inner, -outer] (as above; the last two in mm). keep: () => what is drawn of it, if not all
// (beside: for tools of steel alone, which touch the glass of the neck and are lit by it)
const heldMaterial = ({ world, bright, keep = null, beside = false }) => {
  const m = new THREE.MeshBasicNodeMaterial(); m.colorNode = Fn(() => {
    keep?.(); const p = positionWorld, l = positionLocal, n = normalize(normalWorld).toVar(), v = normalize(cameraPosition.sub(p)).toVar(), k = TSL.attribute('look', 'vec4').toVar(), tilt = vec3(0).toVar(), base = vec3(0).toVar(), f0 = vec3(0).toVar(), spread = float(0.5).toVar(), edge = float(0.1).toVar(), cool = float(0).toVar(), haze = float(0.2).toVar(), soft = float(0).toVar(), open = float(1).toVar(), px = fwidth(l).toVar();
    const steeled = () => { const s = steel({ l, up: k.y, inner: k.z.mul(1e-3), outer: k.w.mul(-1e-3) }); tilt.assign(s.tilt); base.assign(s.base); f0.assign(s.f0); spread.assign(s.spread); haze.assign(s.haze); edge.assign(s.edge); soft.assign(1); };
    if (beside) steeled(); else If(k.x.lessThan(0.5), () => { const s = iron({ l, worn: k.y, smooth: k.z }); tilt.assign(s.tilt); base.assign(s.base); f0.assign(s.f0); spread.assign(s.spread); edge.assign(s.edge); cool.assign(s.cool); }).ElseIf(k.x.greaterThan(1.5), steeled).Else(() => { const s = wood({ l, char: k.y, wet: k.z, n: normalLocal, px }); tilt.assign(s.tilt); base.assign(s.base); f0.assign(s.f0); spread.assign(s.spread); haze.assign(s.haze); edge.assign(0.5); open.assign(smoothstep(-0.0150, -0.0060, l.x)); });   // (open: a board stands in its own light: its back, 16 mm behind its face, sees nothing of the glass in front)
    const nn = normalize(n.add(modelWorldMatrix.mul(vec4(tilt, 0)).xyz)).toVar(); const turns = length(fwidth(nn)).toVar(); spread.assign(sqrt(spread.mul(spread).add(min(turns.mul(turns), 1.5))));   // (a pixel that takes in an edge or a pit sees as much of the room as all of it does: else its glints break into dots)
    if (beside) return shown({ world, bright, p, n, nn, v, base, f0, edge, spread: spread.mul(world.inside.mul(1.2).add(1)).toVar(), glow: open, turns, haze, soft, beside });
    const pipe = k.w.greaterThan(0.5).and(k.w.lessThan(1.5)).toVar(), rod = k.w.greaterThan(1.5), T = select(pipe, heatAlong(pipeHeat, l.y, pipeFired), select(rod, heatAlong(rodHeat, l.y, rodFired), float(20)));
    const c = shown({ world, bright, p, n, nn, v, base, f0, edge, spread: spread.mul(world.inside.mul(1.2).add(1)).toVar(), glow: select(pipe, smoothstep(0.004, 0.03, l.y).mul(0.7), open).toVar(), turns, haze, soft }).add(steelGlow(T.sub(cool)).mul(0.85));
    return c.mul(select(pipe.and(l.y.lessThan(0.0008)).and(length(l.xz).lessThan(BORE)), float(0.05), float(1)));   // (the hole down the pipe)
  })(); return m;
};
export const heldThings = o => (o.keep || o.beside ? heldMaterial(o) : o.world.held ??= heldMaterial(o));
// every corner of a mesh with the same look, or one by its place: [what, worn, smooth, heat] or (x, y, z) => that
export const looks = (g, look) => { const p = g.attributes.position, a = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) a.set(typeof look === 'function' ? look(p.getX(i), p.getY(i), p.getZ(i)) : look, i * 4); g.setAttribute('look', new THREE.BufferAttribute(a, 4)); return g; };
// Cherry wood that is kept wet and used on hot glass. The grain runs along y: rings and fine pores, red-brown, dark with water. Where it works it is charred, and char shrinks: it checks across the grain and
// along it into small crumbs, matt and black, and only the wet edges of those catch the light (all of it chosen, beside the wet blocks of gather/04 and gather/06). n: the way it faces, in its own frame; px: how far l goes
// across a pixel: a texture finer than that is left out, and a crack narrower than that is drawn wider and so much fainter, or they would crawl over it as it moves
const wood = ({ l, char, wet, n, px }) => {
  const by = f => length(px.mul(f)), calm = f => smoothstep(0.85, 0.30, by(f)), one = max(px.x, max(px.y, px.z)).toVar(), wa = by(vec3(95, 330, 95)).mul(4.5).add(0.19).toVar(), wb = by(vec3(600, 24, 600)).mul(1.5).add(0.19).toVar(), hair = calm(vec3(1700, 45, 1700)).toVar();
  const fibre = mx_noise_float(l.mul(vec3(1500, 60, 1500))).mul(calm(vec3(1500, 60, 1500))).toVar(), tongues = mx_noise_float(l.mul(vec3(150, 13, 150))).mul(0.34).add(mx_noise_float(l.mul(vec3(520, 34, 520))).mul(0.24)).toVar(), burnt = float(char).add(tongues).toVar(), black = smoothstep(0.34, 0.62, burnt).toVar();
  const ring = length(vec3(l.x.add(0.045), 0, l.z.sub(0.021))).add(mx_noise_float(l.mul(vec3(60, 7, 60))).mul(0.0040)).div(0.0033).toVar(), of = ring.sub(floor(ring)).toVar(), late = smoothstep(0.15, 0.90, of).mul(smoothstep(1, float(0.93).sub(by(vec3(303)).mul(1.5)), of)).toVar();
  // how high its skin stands (m), at a place and a hair's breadth to either side of it: rough: how badly it is checked there
  const bend = mx_noise_float(l.mul(vec3(130, 70, 130))).mul(0.55).toVar(), rough = smoothstep(-0.45, 0.35, mx_noise_float(l.mul(vec3(75, 42, 75)).add(5))).mul(0.8).add(0.2).mul(black).toVar();
  const high = q => { const f = mx_noise_float(q.mul(vec3(1700, 45, 1700))).toVar(), a = abs(mx_noise_float(vec3(q.x, q.y.add(f.mul(0.0007)), q.z).mul(vec3(95, 330, 95))).add(bend)), b = abs(mx_noise_float(q.mul(vec3(600, 24, 600))).add(bend.mul(0.6)).add(0.1)), ga = a.mul(rough.mul(-2.2).add(3.6)).div(wa).toVar(), gb = b.div(wb).toVar(); return float(1).sub(max(exp(ga.mul(ga).negate()).mul(float(0.19).div(wa)), exp(gb.mul(gb).negate()).mul(float(0.19).div(wb)))).mul(rough).mul(0.00016).add(f.mul(hair).mul(0.00007)).toVar(); };
  const e = max(one.mul(0.7), 0.00016).toVar(), t = normalize(select(abs(n.y).greaterThan(0.8), vec3(1, 0, 0), vec3(0, 1, 0)).sub(n.mul(select(abs(n.y).greaterThan(0.8), n.x, n.y)))).toVar(), u = cross(n, t).toVar(), h0 = high(l), slope = t.mul(high(l.add(t.mul(e))).sub(h0)).add(u.mul(high(l.add(u.mul(e))).sub(h0))).div(e).negate().toVar();
  const film = smoothstep(-0.15, 0.40, mx_noise_float(l.mul(vec3(230, 150, 230)).add(11))).mul(wet).toVar(), flake = smoothstep(0.30, 0.60, mx_noise_float(l.mul(vec3(260, 150, 260)).add(23))).toVar(), beads = mx_noise_vec3(l.mul(vec3(430, 270, 430))).mul(film.mul(black)).mul(calm(vec3(430, 270, 430))).mul(0.26).toVar();
  const sound = mix(vec3(0.060, 0.0215, 0.0090), vec3(0.034, 0.0110, 0.0046), late).mul(fibre.mul(0.5).add(1)).mul(smoothstep(0.36, -0.10, burnt).mul(0.75).add(0.25)), char_ = mix(vec3(0.0130, 0.0112, 0.0100), vec3(0.040, 0.0275, 0.0205), flake).mul(fibre.mul(0.6).add(1)).mul(h0.div(0.0002).clamp(0, 1).mul(0.6).add(0.4));
  return { tilt: slope.add(beads), base: mix(sound, char_, black), f0: vec3(mix(mix(0.008, 0.005, black), 0.026, film)), spread: mix(mix(0.40, 0.60, black), mix(0.22, 0.07, black), film), haze: mix(float(0.2), 0.05, film) };
};
export function createPipe({ world, bright }) {
  const g = looks(turnedRod(PIPE, { free: y => rough_(y) * (y > HEAD + 0.024 && y < HEAD + 0.038 ? 3.2 : 1) }), (x, y) => [0, 0.35 * soft((y - 0.62) / 0.25), 0, 1]);
  return { mesh: new THREE.Mesh(g, heldThings({ world, bright })), heat: pipeHeat };
}

// ---------------------------------------------------------------- the same, as the glass meets it
// In the piece's own frame. pipe: on, and how far up its end has gone (y); rod: on, the height of its end (y), the rod below it; blades: on, and the tool's own frame (its points at 0,
// its handle along +y, the two blades to either side in x) with, for each blade, its middle's x at the points and how that changes with y, half how thick and half how wide it is, and how long
export const solids = { pipe: { on: uniform(1), y: uniform(0) }, rod: { on: uniform(0), y: uniform(-0.14) }, turn: uniform(0),
  blades: { on: uniform(0), into: uniform(new THREE.Matrix4()), x: uniform(new THREE.Vector4()), size: uniform(new THREE.Vector4()), long: uniform(0.2), heat: uniform(300), steel: uniform(1) } };   // (steel: 0 for the wooden board)
const NONE = 1e9, PIPE_END = 0.0012, ROD_END = 0.0042;   // (how round their ends are worn: how much lower the edge is than the middle, m; chosen)
// How much of a ray is stopped by what it meets `t` on and passes `deep` within the outline of (below 0: outside it): a ray is as wide there as `wide` and `spread` say, and EDGE more
const EDGE = 0.00006, stops = (deep, t, { wide, spread }) => { const w = float(wide).add(float(spread).mul(t)).add(EDGE); return smoothstep(w.negate(), w, deep); };
// a ray and an upright round bar of radius r: where it is met, if that is between two heights, and how much of it that stops
const bar = ({ o, d, r, from, to, ...ray }) => { const A = max(dot(d.xz, d.xz), 1e-9).toVar(), B = dot(o.xz, d.xz).toVar(), C = dot(o.xz, o.xz).toVar(), off = max(C.sub(B.mul(B).div(A)), 0).toVar(), t = B.negate().div(A).sub(sqrt(max(float(r * r).sub(off), 0).div(A))).toVar(), y = o.y.add(d.y.mul(t)); return vec2(t, select(t.greaterThan(1e-5).and(y.greaterThan(from)).and(y.lessThan(to)), stops(float(r).sub(sqrt(off)), t, ray), float(0))); };
// and its flat end, at height y, facing down (way -1) or up
const cap = ({ o, d, r, y, way, ...ray }) => { const t = float(y).sub(o.y).div(select(abs(d.y).lessThan(1e-6), float(1e-6), d.y)).toVar(), q = o.xz.add(d.xz.mul(t)); return vec2(t, select(d.y.mul(way).lessThan(0).and(t.greaterThan(1e-5)), stops(float(r).sub(length(q)), t, ray), float(0))); };
// The same bar with its end worn round, as a ray that is in the glass finds it: `end`: how high that is, the bar above it (way 1) or below it (-1); dome: how much lower its edge is than its middle (m). Into `met`, if it is nearer than what is there: vec3(how far along the ray, how much of the ray it stops there, how much farther on the ray has it behind it).
// Its edge is soft, and that is the point of it. Cut off dead, the end was torn: any ripple in the skin throws a ray that skims the steel to and fro across its edge, by millimetres for a hundredth of a slope, and drew a ring of saw teeth.
// (near, far: where the ray is in and out of so thick a bar without an end; k, m: in and out of the ball, pressed flat, that is its end: whichever of the two it goes through at that height. deep: how far inside the bar's outline the ray passes: at the edge of steel in glass there is no line: scale and the finest bubbles lie round it, and the lens
// and the threads in the glass have spread the ray. VAGUE: how wide that is besides, half of it, m; chosen)
const VAGUE = 0.00035, stub = ({ o, d, r, end, way, dome, wide, spread, met }) => {
  const y = o.y.sub(end).mul(way).toVar(), up = d.y.mul(way).toVar(), A = max(dot(d.xz, d.xz), 1e-9).toVar(), B = dot(o.xz, d.xz).toVar(), C = dot(o.xz, o.xz).toVar(), off = C.sub(B.mul(B).div(A)).toVar();
  If(off.lessThan(r * r).and(y.greaterThan(0).or(up.greaterThan(0))), () => {   // (most rays in the glass pass it by, or go away from it)
    const miss = sqrt(max(off, 0)).toVar(), half = sqrt(float(r * r).sub(miss.mul(miss)).div(A)).toVar(), near = B.negate().div(A).sub(half).toVar(), far = B.negate().div(A).add(half).toVar();
    const k = r / dome, h = y.sub(dome).mul(k).toVar(), v = up.mul(k).toVar(), a = A.add(v.mul(v)).toVar(), b = B.add(h.mul(v)).toVar(), at = b.negate().div(a).toVar(), c = C.add(h.mul(h)).sub(b.mul(b).div(a)).toVar(), m = sqrt(max(float(r * r).sub(c), 0).div(a)).toVar(), sideIn = y.add(up.mul(near)).greaterThan(dome).toVar(), sideOut = y.add(up.mul(far)).greaterThan(dome).toVar();
    const from = max(select(sideIn, near, at.sub(m)), 0).toVar(), to = select(sideOut, far, at.add(m)).toVar(), q = sqrt(max(c, 1e-12)).toVar(), flat = h.add(v.mul(at)).div(q).toVar(), round = float(r).sub(q).mul(sqrt(max(float(1).sub(flat.mul(flat).mul(1 - 1 / (k * k))), 0))).toVar();   // (round: how deep it goes in that ball, in true metres: it is k times as wide as it is high)
    const deep = min(float(r).sub(miss), select(sideIn.and(sideOut), float(1), round)).toVar();
    If(deep.greaterThan(0).and(to.greaterThan(1e-5)).and(from.lessThan(met.x)), () => { met.assign(vec3(from, smoothstep(0, float(wide).add(float(spread).mul(from)).add(VAGUE).mul(2), deep), to.sub(from))); });
  }); };
// a blade: six flat faces, each leaning a little. side: 1 or -1. -> the four planes round it at a height: vec4(outer, inner, front, back), how far past each a point is
const past = (q, side) => { const B = solids.blades, x = q.x.mul(side).sub(B.x.x.add(B.x.y.mul(q.y))).toVar(), hx = B.size.x.add(B.size.y.mul(q.y)), hz = B.size.z.add(B.size.w.mul(q.y)); return vec4(x.sub(hx), x.negate().sub(hx), q.z.sub(hz), q.z.negate().sub(hz)); };
const blade = ({ o, d, side, ...ray }) => { // (each face's distance runs evenly along the ray: where it is crossed follows from two points of it)
  const B = solids.blades, a = past(o, side).toVar(), g = past(o.add(d), side).sub(a).toVar(), near = float(1e-5).toVar(), far = float(NONE).toVar();
  const cut = (f0, g0) => { const t = f0.negate().div(select(abs(g0).lessThan(1e-7), float(1e-7), g0)).toVar(); near.assign(select(g0.lessThan(0), max(near, t), near)); far.assign(select(g0.lessThan(0), far, min(far, t))); };
  for (const k of ['x', 'y', 'z', 'w']) cut(a[k], g[k]); cut(o.y.negate(), d.y.negate()); cut(o.y.sub(B.long), d.y);
  // (how deep it goes in, or by how much it misses: read half way between where it is in by all of them and where it is out by the first)
  const mid = near.add(far).mul(0.5).toVar(), q = o.add(d.mul(mid)).toVar(), f = past(q, side).toVar(), out = max(max(max(f.x, f.y), max(f.z, f.w)), max(q.y.negate(), q.y.sub(B.long))); return vec2(select(near.lessThan(far), near, mid), select(mid.greaterThan(1e-5).and(mid.lessThan(9)), stops(out.negate(), mid, ray), float(0))); };
// from the tool's frame to the piece's: its rows the other way about (it only turns)
const untool = v => { const m = solids.blades.into, x = m.mul(vec4(1, 0, 0, 0)).xyz, y = m.mul(vec4(0, 1, 0, 0)).xyz, z = m.mul(vec4(0, 0, 1, 0)).xyz; return vec3(dot(x, v), dot(y, v), dot(z, v)); };
export const solidsInGlass = ({ world, bright, ...rest }) => {
  refuse('solidsInGlass', rest);
  const S = solids, own = p => { const c = cos(S.turn), s = sin(S.turn); return vec3(p.x.mul(c).add(p.z.mul(s)), p.y, p.z.mul(c).sub(p.x.mul(s))); }, back = p => { const c = cos(S.turn), s = sin(S.turn); return vec3(p.x.mul(c).sub(p.z.mul(s)), p.y, p.z.mul(c).add(p.x.mul(s))); };   // (what turns with the piece: a place on it, and the way back)
  const inPipe = p => S.pipe.on.greaterThan(0.5).and(length(p.xz).lessThan(R + 0.0005)).and(p.y.greaterThan(S.pipe.y.sub(0.0006))), inRod = p => S.rod.on.greaterThan(0.5).and(length(p.xz).lessThan(ROD + 0.0005)).and(p.y.lessThan(S.rod.y.add(0.0006))), tool = p => S.blades.into.mul(vec4(p, 1)).xyz;
  // (the pipe's end is met a fifth of a millimetre before the glass's own skin there: with the two in one place, light found its way between them in a jagged line)
  return {
    stands: ({ origin: o, dir: d, wide, spread }) => { const met = vec3(NONE, 0, 0).toVar(); If(S.pipe.on.greaterThan(0.5), () => stub({ o, d, r: R, end: S.pipe.y.sub(0.0002), way: 1, dome: PIPE_END, wide, spread, met })); If(S.rod.on.greaterThan(0.5), () => stub({ o, d, r: ROD, end: S.rod.y, way: -1, dome: ROD_END, wide, spread, met })); return met; },
    // (what stands outside the glass, as it is mirrored in it or seen through it: how far off, and how much of the ray it stops. Of two in its way the nearer counts, unless that is only grazed and the other stops more)
    edged: true, meets: ({ origin: o, dir: d, wide, spread }) => {
      const met = vec2(NONE, 0).toVar(), low = S.pipe.y, neck = low.add(HEAD + 0.012), ray = { wide, spread }, take = v_ => { const v = v_.toVar(); If(v.y.greaterThan(met.y).and(met.y.lessThan(0.5)).or(v.y.greaterThanEqual(0.5).and(v.x.lessThan(met.x))), () => { met.assign(v); }); };
      If(S.pipe.on.greaterThan(0.5), () => { take(bar({ o, d, r: R, from: low, to: neck, ...ray })); take(bar({ o, d, r: SHAFT + 0.0006, from: neck, to: 9, ...ray })); take(cap({ o, d, r: R, y: low, way: -1, ...ray })); });
      If(S.rod.on.greaterThan(0.5), () => { take(bar({ o, d, r: ROD, from: -9, to: S.rod.y, ...ray })); take(cap({ o, d, r: ROD, y: S.rod.y, way: 1, ...ray })); });
      If(S.blades.on.greaterThan(0.5), () => { const a = tool(o).toVar(), b = S.blades.into.mul(vec4(d, 0)).xyz.toVar(); take(blade({ o: a, d: b, side: 1, ...ray })); take(blade({ o: a, d: b, side: -1, ...ray })); });
      return met;
    },
    shade: ({ point: p, dir }) => Fn(() => {
      const n = vec3(0, 1, 0).toVar(), l = vec3(0).toVar(), T = float(20).toVar(), worn = float(0).toVar(), smooth = float(0).toVar(), hole = float(0).toVar(), within = float(20).toVar(), turns = float(1).toVar(), over = float(1).toVar(), wet = float(0).toVar(), tooled = vec4(0).toVar();   // (over: -1 where a thing's own y runs down)
      // (hole: how much of what is seen is the hole down the pipe, and within: how hot its wall is where the ray meets it, as deep in as it goes first. A hole in hot steel is no darker than the steel but brighter, for what its wall does not send out it sends on:
      // painted black, it was a hard black ring in the middle of a glowing end)
      If(inPipe(p), () => { l.assign(own(p.sub(vec3(0, S.pipe.y, 0)))); n.assign(normalize(vec3(p.x, min(l.y.sub(PIPE_END), 0).mul((R / PIPE_END) ** 2), p.z))); T.assign(heatAlong(pipeHeat, l.y, pipeFired)); wet.assign(smoothstep(0.0200, 0.0175, l.y).mul(smoothstep(900, 640, T)));
        const A = max(dot(dir.xz, dir.xz), 1e-6).toVar(), B = dot(p.xz, dir.xz).toVar(), deep = dir.y.mul(sqrt(max(B.mul(B).sub(A.mul(dot(p.xz, p.xz).sub(BORE * BORE))), 0)).sub(B)).div(A); hole.assign(smoothstep(BORE + 0.0003, BORE - 0.0003, length(p.xz)).mul(smoothstep(0.0016, 0.0010, l.y))); within.assign(heatAlong(pipeHeat, max(deep, 0), pipeFired)); })
        .ElseIf(inRod(p), () => { l.assign(own(p.sub(vec3(0, S.rod.y, 0))).mul(vec3(1, -1, -1))); over.assign(-1); n.assign(normalize(vec3(p.x, max(float(ROD_END).sub(l.y), 0).mul((ROD / ROD_END) ** 2), p.z))); T.assign(heatAlong(rodHeat, l.y, rodFired)); worn.assign(RUBBED); wet.assign(smoothstep(0.0150, 0.0130, l.y).mul(smoothstep(900, 640, T))); })
        .Else(() => { // (a blade: the face it is nearest to)
          const q = tool(p).toVar(), a = past(q, 1).toVar(), b = past(q, -1).toVar(), one = max(max(a.x, a.y), max(a.z, a.w)).toVar(), two = max(max(b.x, b.y), max(b.z, b.w)).toVar(), first = one.lessThan(two), side = select(first, float(1), float(-1)), f = select(first, a, b).toVar(), m = min(one, two).toVar();
          const way = select(m.lessThan(q.y.negate()), vec3(0, -1, 0), select(f.x.greaterThanEqual(m), vec3(side, 0, 0), select(f.y.greaterThanEqual(m), vec3(side.negate(), 0, 0), select(f.z.greaterThanEqual(m), vec3(0, 0, 1), vec3(0, 0, -1)))));
          l.assign(q); n.assign(normalize(untool(way))); T.assign(S.blades.heat); smooth.assign(0.35); turns.assign(0); tooled.assign(vec4(S.blades.steel, q.y.div(S.blades.long), f.y.negate(), f.x.negate())); });
      const go = v => normalize(modelWorldMatrix.mul(vec4(v, 0)).xyz), to = v => modelWorldMatrix.mul(vec4(mix(untool(v), back(v.mul(vec3(1, over, over))), turns), 0)).xyz;
      return ironAt({ world, bright, p: modelWorldMatrix.mul(vec4(p, 1)).xyz, n: go(n), v: go(dir.negate()), l, to, T, worn, smooth, wet, dull: world.inside.mul(1.2).add(1), glow: 0.7, blade: { on: tooled.x.greaterThan(0.5), up: tooled.y, inner: tooled.z, outer: tooled.w } }).mul(float(1).sub(hole.mul(0.95))).add(steelGlow(within).mul(hole.div(0.8)));
    })(),
  };
};
