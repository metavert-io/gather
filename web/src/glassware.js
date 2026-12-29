// The two pieces of glass: the finished bowl on its slab, and the gather on the pipe.
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { wallProfile, solidProfile, viewFactors, createTurnedField } from 'daedala/solvers/turned';
import { createGlass } from 'daedala/nodes/glass';
import { createGlassCaustics } from 'daedala/solvers/glasscaustics';
import { createGlassOptics, blackbody, coolingWall, glowing, transmitted } from 'daedala/solvers/glassoptics';

// The bowl's shape: its outer and inner skin from the axis to the lip (r, y, r, y in m). Made by hand (chosen): inside, one full curve from the
// floor to the lip, near a ball of 19 cm, turned out a little at the end; outside, a ring to stand on, 7 cm across with a hollow in it, and a
// belly that thins as it rises, since the lip has travelled farthest in the spin; the lip rounded by the fire. The curve is drawn by how sharply it
// bends, which changes smoothly along it: put down point by point, it bent in small jumps, and every reflection broke at them.
const bowlSkins = () => {
  const LONG = 0.1795, ease = x => { const t = Math.min(Math.max(x, 0), 1); return t * t * t * (t * (6 * t - 15) + 10); }, bends = u => 5.35 - 11 * ease((u - 0.112) / 0.084), thick = u => 0.00375 + 0.0105 * Math.exp(-u / 0.0415) + 0.0011 * Math.exp(-(((LONG - u) / 0.0065) ** 2));
  const inner = []; let r = 0, y = 0.0112, a = 0; const H = 0.00005; for (let u = 0; u <= LONG + 1e-9; u += H) { inner.push([u, r, y, a]); const m = a + bends(u) * H / 2; r += Math.cos(m) * H; y += Math.sin(m) * H; a += bends(u + H / 2) * H; }
  const at = u => inner[Math.min(Math.round(u / H), inner.length - 1)], over = x => inner.find(p => p[1] >= x) ?? inner.at(-1);
  const foot = [[0, 0.0034, 0], [0.0065, 0.0034, 0.0065], [0.013, 0.0034, 0.013], [0.018, 0.0033, 0.018], [0.0225, 0.0029, 0.0225], [0.0255, 0.0020, 0.0255], [0.0280, 0.0008, 0.0280], [0.0305, 0, 0.0304], [0.0330, 0, 0.0328], [0.0353, 0, 0.0350], [0.0375, 0.0011, 0.0370], [0.0390, 0.0036, 0.0385], [0.0402, 0.0063, 0.0398], [0.0425, 0.0083, 0.0418]].map(([x, h, i]) => [x, h, i, over(i)[2]]);
  const wall = Array.from({ length: 38 }, (_, i) => { const u = 0.0465 + (LONG - 0.0465) * i / 37, [, x, h, t] = at(u), d = thick(u); return [x + Math.sin(t) * d, h - Math.cos(t) * d, x, h]; });
  return [...foot, ...wall];
};
const BOWL = {
  skins: bowlSkins(),
  cased: 0.0046,           // the colour and the canes lie in this much of it, under the inner skin; the foot and the heavy base are clear glass
  turns: 0.5, ease: 1.9,   // how far the canes wind from foot to lip, and how much of that lies near the foot (a quarter to a half is usual)
  knot: 0.4, wound: 0.0075,   // and what the first twist wound up at the very middle: more turns, within this many metres of it
  // How hot each part was as it left the fire (C), foot to lip: the heavy base keeps what the lip loses on the way to the stone. And how far along
  // the wall heat evens itself out while it glows (m; about the root of twice the glass's 0.5 mm^2/s times a minute)
  left: x => 965 - 95 * x ** 1.15, evens: 0.0110,
  warp: [{ turns: 2, wide: 0.011, phase: 0.6, from: 0.05, to: 0.155 }, { turns: 3, lift: 0.0021, phase: 1.1, from: 0.05, to: 0.155 }, { turns: 5, lift: 0.0005, phase: 0.2, from: 0.09, to: 0.155 }],
};
// How a hand-made wall departs from smooth, as slopes of its skins. The fire leaves the skins themselves smooth (fine cords in them broke what one
// sees through the wall into whorls, like cut agate's). Outside there is only the shallow dish where the punty was ground off; inside, the
// wall is 2% thicker and thinner in two and three slow waves.
const bowlRelief = ({ turn, s, w, point: p }) => {
  const r = max(length(p.xz), 0.004).toVar(), c = p.xz.sub(vec2(0.0016, 0.0009)).toVar(), dish = TSL.smoothstep(0.0132, 0.0118, length(c)).mul(-2 * 0.0012 / 0.0125 ** 2), punty = vec2(c.y.mul(p.x).sub(c.x.mul(p.z)), dot(c, p.xz)).div(r).mul(dish);
  const slow = (n, a, f, k) => { const x = turn.mul(n).add(f).add(s.mul(k)); return vec2(TSL.cos(x).mul(a * n).div(r), TSL.cos(x).mul(a * k)); };
  return TSL.select(w.lessThan(0.5), punty, slow(2, 0.00009, 0.4, 7).add(slow(3, 0.00003, 2.2, -9)).mul(TSL.smoothstep(0.03, 0.08, r)));
};
const RECIPES = (twist, L) => {
  // the colour is thickest where the glass is: it gathers at the lip as the fire draws that back, and in the base (chosen)
  const gathers = (base, lip) => ({ turn, s }) => exp(s.div(0.050).pow(2).negate()).mul(base).add(TSL.smoothstep(L - 0.0065, L - 0.0010, s).mul(lip)).add(TSL.sin(turn.mul(2).add(s.mul(17))).mul(0.13)).add(1);
  // copper lies in drifts, thick here and bare there
  const drift = (much, seed) => ({ turn, s }) => TSL.smoothstep(-0.12, 0.42, TSL.mx_noise_float(vec3(TSL.cos(turn).mul(2.6), TSL.sin(turn).mul(2.6), s.mul(26).add(seed)))).mul(much);
  return {
    // white canes and cobalt ones picked up side by side, eighteen times round: a broad white and a pair of threads, no two alike in width or
    // place, some threads missing, each wandering a little as a hand lays it; drawn out until they are lenses in section, with the cobalt between
    // them. Their white core was 2 mm in the cane and ends an eighth of the wall, half a millimetre at the lip, where a fifth of the light comes through it
    cobalt: { coats: [{ glass: 'cobalt', from: 0.535, to: 0.585, strength: 0.56, vary: gathers(1.5, 2.6) }],
      canes: { count: 18, rods: [{ at: 0, width: 0.23, depth: 0.56, thick: 0.15, uneven: 0.48, stray: 0.16, lens: 1, wander: [0.030, 0.105] }, { at: 0.44, width: 0.066, depth: 0.56, thick: 0.12, uneven: 0.55, stray: 0.13, lens: 1, missing: 0.12, wander: [0.026, 0.085] }, { at: 0.60, width: 0.056, depth: 0.56, thick: 0.12, uneven: 0.55, stray: 0.13, lens: 1, missing: 0.22, wander: [0.026, 0.085] }], twist } },
    // a clear cadmium orange through the middle of the wall: amber where it is thin, red where it is thick, a breath of white in it so that it
    // lights up; and copper, shed as flakes that lie nearly flat in the wall, so they fire together round a light and are quiet elsewhere
    orange: { cased: 0.0080, coats: [{ glass: 'tangerine', from: 0.20, to: 0.44, strength: 0.13, vary: gathers(0.4, 3.0) }, { glass: 'tangerine', from: 0.58, to: 0.82, strength: 0.13, vary: gathers(0.4, 3.0) }], veil: { from: 0.46, to: 0.56, strength: 170 },
      // (copper leaf crumples as it sheds: a flake throws the lamp's light wide, so it flashes gold rather than white; a few lie flat and glint)
      flecks: [{ depth: 0.86, around: 660, along: 0.0010, size: [0.00007, 0.00034], share: drift(0.92, 11), tilt: 0.20, soft: 0.42 }, { depth: 0.90, around: 240, along: 0.0029, size: [0.00016, 0.00070], share: drift(0.42, 11), tilt: 0.28, soft: 0.24 }]
        .map(f => ({ ...f, colour: [0.95, 0.44, 0.11], shine: 0.55, body: [0.62, 0.20, 0.045], twist })) },
  };
};
// The gather: where its tip hangs, which way its pipe runs from there, and how long it takes to go round (s)
// the levels of the lamp, of the room's tube and of the evening outside, while the bowl is cold and while it glows; and the heats (C) between which they move
const CUE = { lamp: [1.3, 0.10], room: [1, 0.4], window: [1, 0.5], from: 540, to: 840 };
const WHITE = 7500;   // how strongly the white scatters (Kubelka and Munk's S, 1/m; opal glasses measure 4,400 to 8,000)
const HANG = { at: [0.265, 0.150, -0.03], along: [0.86, 0.36, -0.36], period: 1.1 };   // (55 rpm: turned slower, glass this hot pours off the pipe)
const { Fn, float, vec2, vec3, exp, mix, pow, clamp, abs, dot, length, uniform, max, min } = TSL, TAU = Math.PI * 2;

// A wall's heat as it cools: thin parts go first, so the lip is dark while the foot still glows. One row of temperatures along
// the wall, worked out from each part's own thickness.
function coolingRow(shape, { left, evens }) {
  // (half precision: half a degree at the hottest, and every graphics card can smooth between its texels)
  const N = 128, half = THREE.DataUtils.toHalfFloat, data = new Uint16Array(N * 4), tex = new THREE.DataTexture(data, N, 1, THREE.RGBAFormat, THREE.HalfFloatType); tex.magFilter = tex.minFilter = THREE.LinearFilter;
  const at = i => { const s = i / (N - 1) * shape.length, c = shape.centre; let k = 1; while (k < c.length - 1 && c[k][3] < s) k++; const t = (s - c[k - 1][3]) / Math.max(c[k][3] - c[k - 1][3], 1e-9); return c[k - 1][2] + (c[k][2] - c[k - 1][2]) * Math.min(Math.max(t, 0), 1); };
  // (a part cools as the glass within reach of it does: heat runs along the wall as well as out of it)
  const even = i => { let w = 0, v = 0; for (let j = 0; j < N; j++) { const g = Math.exp(-(((i - j) / (N - 1) * shape.length / evens) ** 2) / 2); w += g; v += g * at(j); } return v / w; };
  const curves = Array.from({ length: N }, (_, i) => coolingWall({ thickness: even(i), from: left(i / (N - 1)) })), middle = curves[Math.round(N * 0.62)], most_ = middle(0);
  // the moment the middle of the wall is at `celsius`
  const when = celsius => { let a = 0, b = 6000; if (celsius >= most_) return 0; for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (middle(m) > celsius) a = m; else b = m; } return a; };
  const show = seconds => { let most = 0; for (let i = 0; i < N; i++) { const v = curves[i](seconds); data[4 * i] = half(v); most = Math.max(most, v); } tex.needsUpdate = true; return most; };
  show(1e5);
  return { tex, when, show, middle, at: (share, seconds) => curves[Math.round(share * (N - 1))](seconds), thick: share => at(share * (N - 1)), node: s => TSL.texture(tex, TSL.vec2(s.div(shape.length).mul((N - 1) / N).add(0.5 / N), 0.5)).level(0).x };
}

export async function createGlassware(stage, shop, q) {
  const { renderer, glass, scene } = stage, look = q.get('glass') ?? 'cobalt', samples = +(q.get('spp') ?? (stage.dense ? 1 : 2));   // (light paths a pixel: a dense screen's pixels are smoothing enough)
  const optics = createGlassOptics(THREE, TSL, ['clear', 'cobalt', 'tangerine']);
  const view = shop.view, white = 1.2 * 2 ** view.ev;

  const GATHER = { ...HANG, ...(stage.tall ? shop.view.tall.gather : {}) };
  // what the gather gives the room: about what 6 cm of clear glass at its mean heat gives out
  const along = new THREE.Vector3(...GATHER.along).normalize(), heart = new THREE.Vector3(...GATHER.at).addScaledVector(along, 0.042), warm = glowing('clear', 0.065 * 20, 905), end_ = t => uniform(new THREE.Vector3(...glowing('clear', 0.06 * 20, t).map(v => Math.max(v, 1e-3))));
  shop.glows.push({ name: 'gather', at: uniform(heart), r: uniform(0.04), radiance: uniform(new THREE.Vector3(...warm)), drop: { axis: uniform(along), middle: uniform(new THREE.Vector3(...GATHER.at).addScaledVector(along, 0.066)), long: 1.8, tip: end_(945), neck: end_(745) } });
  // and the bowl, for the steel round it and for the gather: one soft ball inside its wall, lit in heat()
  const bowlBall = { name: 'bowl', at: uniform(new THREE.Vector3(0, 0.044, 0)), r: uniform(0.095), radiance: uniform(new THREE.Vector3()) }; shop.glows.push(bowlBall);
  const skinPoints = Array.from({ length: 6 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 6, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [heart.x + 0.032 * r * Math.cos(a), heart.y + 0.032 * y, heart.z + 0.032 * r * Math.sin(a)]; });

  // ---------------------------------------------------------------- the bowl, in both glasses: one shape, two recipes
  const bowlShape = wallProfile({ skins: BOWL.skins, per: 8 }), bowlField = createTurnedField(renderer).set(bowlShape).bake(), L = bowlShape.length, cooling = coolingRow(bowlShape, BOWL);
  const twist = s => float(1).sub(exp(s.div(L).mul(-BOWL.ease))).mul(TAU * BOWL.turns / (1 - Math.exp(-BOWL.ease))).add(float(1).sub(exp(s.div(-BOWL.wound))).mul(TAU * BOWL.knot));
  const turningBowl = new THREE.Group(); glass.add(turningBowl);
  const names = ['cobalt', 'orange'], bowls = {}, sources = [...shop.sources(), { name: 'gather', points: skinPoints, size: 0.70 }];
  const recipes = RECIPES(twist, L), relief = bowlRelief;
  for (const n of names) {
    const shell = createGlass({ field: bowlField, optics, surroundings: () => vec3(0), light: () => vec3(0), cased: BOWL.cased, ...recipes[n], flecks: [], relief });
    bowls[n] = { caustics: createGlassCaustics(renderer, { glass: shell, sources, net: 112, size: 0.92, blur: 0.0012, share: bowls.cobalt?.caustics }).trace() };
  }
  // (both glasses draw on the one sheet, whichever is out. The lamp is two sets of points, each lying between the other's, drawn turn about: twice the
  // points for the same work, so its shadow's edge is soft and not a row of outlines)
  const cast = (g, p) => { const at = n => bowls.cobalt.caustics.node(n, p); return g === 'lamp' ? at('lamp').add(at('lamp2')).mul(0.5) : at(g); };
  // What the bowl does to the stone round it, ring by ring outward, from how much of the view up from there each stretch of its wall
  // fills: it stands in the way of the light that has bounced round the room, and when it is hot it gives light of its own.
  const RINGS = 96, REACH = 0.7, PARTS = 12, radiusAt = Array.from({ length: RINGS }, (_, i) => REACH * (i / (RINGS - 1)) ** 2), fills = viewFactors(bowlShape, { radii: radiusAt, parts: PARTS, rays: 256 });
  const rings = TSL.uniformArray(Array.from({ length: RINGS }, (_, i) => new THREE.Vector4(0, 0, 0, fills.slice(i * PARTS, (i + 1) * PARTS).reduce((x, y) => x + y, 0))), 'vec4');   // the bowl's light (lux); the share it fills
  const ring = p => { const x = TSL.sqrt(clamp(length(p.xz).div(REACH), 0, 1)).mul(RINGS - 1).toVar(), i = TSL.floor(x).min(RINGS - 2).toVar(); return mix(rings.element(TSL.int(i)), rings.element(TSL.int(i).add(1)), x.sub(i)); };
  // Each recipe's coats, all together, as a share of the casing; and what a casing of the bowl's mean thickness does to light: `through`, the
  // share of light coming every way that crosses it (two skins, 0.845; the coats on a slant of 1.2; the white, canes over their share of the
  // turn or a veil all round); `milk`, the share of the lamp's light that its white scatters on, to fall all round under the bowl.
  const C = bowlShape.centre, ringOf = i => Math.PI * (C[i][0] + C[i - 1][0]) * (C[i][3] - C[i - 1][3]), area = C.reduce((a, _, i) => a + (i ? ringOf(i) : 0), 0), casing = n => recipes[n].cased ?? BOWL.cased, meanOf = n => C.reduce((a, c, i) => a + (i ? ringOf(i) * Math.min(c[2], casing(n)) : 0), 0) / area;
  const walls = Object.fromEntries(names.map(n => {
    const mean = meanOf(n), { coats, canes, veil } = recipes[n], share = coats.reduce((a, c) => a + (c.to - c.from) * c.strength, 0), colour = transmitted(coats[0].glass, mean * share * 1.2).map(v => v * 0.845);
    const K = veil ? veil.strength * (veil.to - veil.from) * mean : WHITE * (canes?.rods[0].thick ?? 0) * mean, cover = veil ? 1 : canes ? canes.rods.reduce((a, r) => a + r.width, 0) : 0, on = 1 / (1 + K), straight = Math.exp(-2 * K);
    return [n, { coat: coats[0].glass, share, through: colour.map(v => v * (1 - cover + cover * on)), milk: colour.map(v => v * cover * (on - straight)) }];
  }));
  const start = walls[names.includes(look) ? look : 'cobalt'], milk = uniform(new THREE.Vector3(...start.milk));
  const through = uniform(new THREE.Vector3(...start.through)), KEY = shop.onStone(0.2).lamp.straight, key = uniform(new THREE.Vector3());   // (key: the lamp's light on the stone, clear of the bowl)
  const shade = p => mix(vec3(1), through, ring(p).w);
  // The lit stone throws light up at the bowl's outer skin: the same view factors, read the other way (what a stretch of wall gets from a
  // ring is what the ring would get from it, by their areas). `under`: that light over pi, by how far out on the bowl one stands.
  const LAP = 12, under = TSL.uniformArray(Array.from({ length: LAP }, () => new THREE.Vector3()), 'vec3'), stone = shop.meta.looks.slab.albedo, reach = radiusAt.map(r => shop.onStone(r));
  const lift = () => {
    const dim = i => { const f = rings.array[i].w, t = through.value; return [t.x, t.y, t.z].map(v => 1 + (v - 1) * f); }, sends = radiusAt.map((r, i) => { const k = dim(i), glow = rings.array[i]; return [0, 1, 2].map(c => { let e = [glow.x, glow.y, glow.z][c] + glow.w * milk.value.getComponent(c) * key.value.getComponent(c); for (const [g, l] of Object.entries(reach[i])) e += ((g === 'lamp' && r > 0.16 ? l.straight[c] : l.straight[c] * k[c]) + l.rest[c] * k[c]) * shop.level[g].value.getComponent(c); return e * stone[c]; }); });
    const parts = Array.from({ length: PARTS }, (_, k) => { const at = (k + 0.5) / PARTS * bowlShape.length, n = C.findIndex(c => c[3] >= at), r = C[n][0], area = 2 * Math.PI * r * bowlShape.length / PARTS, e = [0, 0, 0]; radiusAt.forEach((x, i) => { const dA = Math.PI * (((radiusAt[i + 1] ?? x) + x) ** 2 - ((radiusAt[i - 1] ?? 0) + x) ** 2) / 4; for (let c = 0; c < 3; c++) e[c] += sends[i][c] * dA * fills[i * PARTS + k] / area; }); return { r, e }; });
    under.array.forEach((v, j) => { const r = (j + 0.5) / LAP * 0.16, n = Math.max(1, parts.findIndex(p => p.r >= r)), a = parts[n - 1], b = parts[n] ?? a, t = Math.min(Math.max((r - a.r) / Math.max(b.r - a.r, 1e-6), 0), 1); v.set(...a.e.map((x, c) => (x + (b.e[c] - x) * t) / Math.PI)); });
  };
  // Hot, the inside of the bowl lights itself: a part of a ball sees the rest of it over its share of the whole ball's skin, here 0.19 of the view
  const within = uniform(new THREE.Vector3());
  const lightOnBowl = ({ point, normal }) => { const x = clamp(length(point.xz).div(0.16).mul(LAP).sub(0.5), 0, LAP - 1.001).toVar(), i = TSL.int(x).toVar(); return shop.light({ point, normal, except: 'bowl' }).add(mix(under.element(i), under.element(i.add(1)), x.sub(float(i))).mul(TSL.smoothstep(0.1, -0.3, normal.y))).add(within.mul(TSL.smoothstep(0, 0.6, dot(normal, TSL.normalize(vec3(point.x.negate(), 0.1, point.z.negate())))))); };
  shop.finish({ caustics: cast, shade, add: p => ring(p).xyz.add(milk.mul(key).mul(ring(p).w)).add(shop.glowOn({ point: p, normal: vec3(0, 1, 0) }, 'gather').mul(cast('gather', p))), shadeOfBowl: p => TSL.smoothstep(0.035, 0.17, length(p.xz)) }); shop.dress();
  for (const n of names) {
    const g = createGlass({ field: bowlField, optics, surroundings: shop.surroundings(true, 'bowl'), light: lightOnBowl, samples, bounces: 18, cased: BOWL.cased, ...recipes[n], temperature: ({ s }) => cooling.node(s), warp: BOWL.warp, relief }); g.U.whiteness.value = WHITE; g.U.trapped.value = 9;
    g.U.bright.value = white; g.mesh.visible = n === look; turningBowl.add(g.mesh); bowls[n].glass = g;
  }

  // ---------------------------------------------------------------- the gather, on the end of the pipe
  // The y axis is the pipe's. The glass covers the last two centimetres of the pipe and ends on it in a rolled bead; twice as long as it is
  // wide, and as much glass as the bowl (1.3 kg).
  const R = 0.0125, end = 0.1370;
  const outline = [[0, 0], [0.0125, 0.0012], [0.0265, 0.0080], [0.0372, 0.0225], [0.0418, 0.0440], [0.0416, 0.0680], [0.0384, 0.0900], [0.0332, 0.1090], [0.0284, 0.1240], [0.0246, 0.1335], [0.0200, 0.1412], [0.0168, 0.1468], [0.0149, 0.1506], [0.0134, 0.1520], [0.0125, 0.1512], [0.0125, 0.1470], [0.0125, 0.1394], [0.0115, end + 0.001], [0.006, end], [0, end]];
  // (put down by hand, then eased along its body over 7 mm, so that light runs over it without a break; the edge on the steel stays as drawn)
  const eased = (() => {
    const P = [], step_ = 0.0007; for (let i = 1; i < outline.length; i++) { const [a, b] = [outline[i - 1], outline[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step_)); for (let k = 0; k < n; k++) P.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } P.push(outline.at(-1));
    const last = P.findIndex(p => p[1] > 0.1445), read = i => (i < 0 ? [-P[-i][0], P[-i][1]] : P[Math.min(i, P.length - 1)]), W = 10, Q = P.map((p, i) => { if (i >= last) return p; const keep = Math.min(Math.max((p[1] - 0.118) / (0.1445 - 0.118), 0), 1), x = [0, 0]; let w = 0; for (let k = -3 * W; k <= 3 * W; k++) { const g = Math.exp(-((k / W) ** 2) / 2), q = read(i + k); w += g; x[0] += g * q[0]; x[1] += g * q[1]; } return [Math.max(x[0] / w + (p[0] - x[0] / w) * keep, 0), x[1] / w + (p[1] - x[1] / w) * keep]; });
    Q[0][0] = 0; return Q.filter((_, i) => i === 0 || i === Q.length - 1 || i >= last || i % 5 === 0);
  })();
  const gatherField = createTurnedField(renderer, { res: [512, 1024] }).set(solidProfile({ outline: eased, per: 6 })).bake();
  const G = { core: uniform(972), skin: uniform(920), pipe: uniform(704), swirl: uniform(8), drop: uniform(235), neck: uniform(85), chill: uniform(26) };
  // where the last gather laps the one before it: a third of the way down, a little askew
  const lap = p => p.y.sub(0.104).sub(p.x.mul(0.10)).sub(p.z.mul(0.06));
  const hold = new THREE.Group(); hold.position.set(...GATHER.at); hold.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along);
  const down = new THREE.Vector3(0, -1, 0).applyQuaternion(hold.quaternion.clone().invert());
  const gather = createGlass({ field: gatherField, optics, surroundings: shop.surroundings(true, 'gather'), light: shop.light, samples, bounces: 16, pieces: 8, haze: 3.5, dense: ({ point: p }) => mix(20, 9, TSL.smoothstep(0.078, 0.140, p.y)),   // (the body has more iron than the 200 ppm of the measured glass, so that its own light is all one sees; the older glass at the neck is clearer; chosen)
    // Hottest in the heavy end, which left the pot last and is thickest; coolest by the pipe, which drinks its heat. Cooler skin was
    // folded in as the glass was wound on: bands of it lie wrapped round the pipe's line, drawn out by the turning (chosen)
    temperature: ({ w, turn, point: p }) => {
      const y = p.y.mul(46), r = length(p.xz).mul(62), axis = TSL.smoothstep(0.003, 0.028, length(p.xz)).mul(TSL.smoothstep(0, 0.040, p.y)).toVar(), wind = TSL.sin(y.mul(1.9).add(turn).add(TSL.sin(y.mul(0.8).add(r).add(turn.mul(2))).mul(1.7)).add(r.mul(1.3))), fine = TSL.sin(y.mul(4.7).sub(turn.mul(2)).add(r.mul(3.1)).add(wind.mul(1.6)));
      const up = clamp(p.y.div(0.152), 0, 1).toVar(), base = mix(G.skin, G.core, pow(clamp(w, 0, 1), 0.5)).sub(min(up, 0.60).mul(G.drop)).sub(max(up.sub(0.60), 0).mul(G.neck)).sub(TSL.smoothstep(-0.0008, 0.0022, lap(p).add(TSL.sin(turn.mul(3).add(0.7)).mul(0.0022))).mul(22));   // (the older gather, above the lap, is cooler: a wavy line round it)
      // the pipe drinks the heat of the glass that touches it
      const by = length(vec2(max(length(p.xz).sub(R), 0), max(float(end).sub(p.y), 0)));
      return base.sub(exp(by.div(-0.010)).mul(G.chill)).add(wind.mul(G.swirl).mul(axis)).add(fine.mul(G.swirl.mul(0.45)).mul(axis));   // (none near the axis, where a turn means nothing, nor in the tip, where it has flowed smooth)
    },
    // a few seeds, and a ring of small bubbles caught along the lap
    seeds: { size: [0.00012, 0.0008], every: 0.0072, swell: p => exp(lap(p).div(0.0050).pow(2).negate()).mul(1.9).add(0.6) },
    // the skin: the lap's soft step, and the low rings that turning winds into it, dying away toward the hottest end where it flows smooth
    relief: ({ turn, point: p }) => {
      const x = lap(p).div(0.0022).toVar(), step_ = exp(x.mul(x).negate()).mul(0.09), cool = TSL.smoothstep(0.015, 0.085, p.y);
      const a = p.y.mul(2 * Math.PI / 0.021).add(turn).add(TSL.sin(turn.mul(2).add(p.y.mul(70))).mul(0.8)), b = p.y.mul(2 * Math.PI / 0.0085).sub(turn.mul(2)).add(TSL.sin(turn.add(1)).mul(1.1));
      return vec2(TSL.sin(turn.mul(5).add(p.y.mul(160))).mul(0.010), TSL.sin(a).mul(0.015).add(TSL.sin(b).mul(0.006))).mul(cool.mul(0.95).add(0.05)).mul(TSL.smoothstep(0.001, 0.014, length(p.xz))).add(vec2(0, step_));
    },
    // the pipe's end: steel from the warmer, a dull red-brown plug in the melt round it, hottest at its tip, its scale uneven
    core: { holds: p => length(p.xz).lessThan(R + 0.00025).and(p.y.greaterThan(end - 0.008)),
      shade: ({ point: p, dir, normal }) => steelGlow(G.pipe.sub(max(p.y.sub(end), 0).mul(1400)).add(TSL.mx_noise_float(p.mul(120)).mul(7))).mul(mix(0.55, 1, abs(dot(dir, normal)))) },
    // (and it ends on the pipe unevenly, a few millimetres higher here than there)
    warp: [{ turns: 2, wide: 0.012, phase: 0.4, from: 0, to: 0.04 }, { turns: 1, lift: 0.0022, phase: 1.2, to: 0.001, up: [0.126, 0.150] }, { turns: 3, lift: 0.0012, phase: 0.3, to: 0.001, up: [0.126, 0.150] }],
    // soft, it hangs from the pipe's end toward the floor, whichever way it is turned (chosen; a real one sags as fast as it is turned slowly)
    sag: { by: [down.x, down.z].map(v => v * 0.026), from: end, to: 0 } });
  gather.U.hot.value = 1; gather.U.bright.value = white;
  hold.add(gather.mesh); glass.add(hold);
  // the pipe: a slim shaft behind a wider head
  const pipe = new THREE.Mesh(new THREE.LatheGeometry([[R, 0], [R, 0.105], [0.0118, 0.118], [0.0092, 0.134], [0.0086, 0.146], [0.0086, 1.35]].map(([r, y]) => new THREE.Vector2(r, y - 0.675)), 48), new THREE.MeshBasicNodeMaterial()); pipe.position.y = 0.675 + end;
  pipe.material.colorNode = Fn(() => {
    // worn stainless: it shows the shop in it, softly; browned and dulled where the glass has heated it time after time
    const y = TSL.positionLocal.y.add(0.675).toVar(), p = TSL.positionWorld, n = TSL.normalWorld, v = TSL.normalize(TSL.cameraPosition.sub(p)).toVar(), hot = steelGlow(G.pipe.sub(4).sub(y.mul(1200)).sub(max(y.sub(0.014), 0).mul(3600)));   // (it has just come out of the melt: its first centimetres are still red)
    const scale = TSL.smoothstep(0.34, 0.03, y.add(TSL.mx_noise_float(vec3(y.mul(34), TSL.positionLocal.x.mul(60), TSL.positionLocal.z.mul(60))).mul(0.05))).toVar(), face = pow(float(1).sub(max(dot(n, v), 0)), 5);
    const steel = mix(vec3(0.68, 0.68, 0.69), vec3(0.24, 0.155, 0.105), scale), seen = shop.surroundings(null, 'gather')({ origin: p.add(n.mul(0.002)), dir: TSL.reflect(v.negate(), n), spread: mix(float(0.16), 0.34, scale) });
    // (at its very edge steel mirrors the fire: a line thinner than a pixel, which would break into dots, so it is kept within the picture's range)
    const shown = seen.mul(steel.add(vec3(1).sub(steel).mul(face.mul(0.6)))).toVar();
    return hot.mul(0.85).add(shown.div(max(max(shown.x, max(shown.y, shown.z)).div(white * 0.8), 1))).add(shop.light({ point: p, normal: n }).mul(mix(vec3(0.02), vec3(0.05, 0.034, 0.025), scale)));
  })();
  const pipeHold = new THREE.Group(); pipeHold.position.copy(hold.position); pipeHold.quaternion.copy(hold.quaternion); pipeHold.add(pipe); scene.add(pipeHold);

  // the lamp draws fine lines on the stone, every frame; the wider lights throw soft patterns that can take turns
  const SOFT = ['window', 'fire', 'gather']; let now = look, hotNow = 20, turns = 0, fresh = true;
  return {
    bowls, gather, cooling, G, heart, get glass() { return now; },
    show(on) { glass.visible = on; pipeHold.visible = on; },
    pick(n) { now = n; fresh = true; through.value.set(...walls[n].through); milk.value.set(...walls[n].milk); for (const k of names) bowls[k].glass.mesh.visible = k === n; this.heat(hotNow); },
    // light paths a pixel, for all the glass at once -> what it was
    // (with few, a cane's edge is softened over more of them, or it would climb in steps that crawl as the bowl turns)
    samples(n) { const all = [...names.map(k => bowls[k].glass), gather], was = all[0].U.samples.value; for (const g of all) { g.U.samples.value = n; g.U.edge.value = n < 2 ? 2.2 : n < 3 ? 1.6 : 1; } return was; },
    // seconds since it left the fire -> the middle of the wall, C; and back
    after: s => cooling.middle(s), since: c => cooling.when(c),
    // celsius: the middle of the bowl's wall
    heat(c) {
      hotNow = c;
      // a light cue, as a photographer would give it: the strip light and the room are kept low while the glass gives its own, and come up as that fades (chosen)
      const cue = Math.min(Math.max((c - CUE.from) / (CUE.to - CUE.from), 0), 1), [lamp, room, dusk] = [CUE.lamp, CUE.room, CUE.window].map(([a, b]) => a + (b - a) * cue * cue * (3 - 2 * cue)); shop.level.lamp.value.setScalar(lamp); shop.glint.value.setScalar(Math.max(lamp, 0.75));   // (hot glass is wet: the lamp still gleams on it, whatever the cue does to the stone; chosen)
      shop.level.room.value.setScalar(room); shop.level.window.value.copy(shop.dusk).multiplyScalar(dusk); key.value.set(...KEY).multiplyScalar(lamp);
      const s = cooling.when(c), most = cooling.show(c <= 25 ? 1e5 : s); for (const n of names) bowls[n].glass.U.hot.value = most > 430 ? 1 : 0;
      // its light on the stone, each stretch of the wall at its own heat
      const { coat, share } = walls[now], gives = Array.from({ length: PARTS }, (_, k) => { const x = (k + 0.5) / PARTS; return most > 430 ? glowing(coat, Math.min(cooling.thick(x), casing(now)) * share, cooling.at(x, c <= 25 ? 1e5 : s)) : [0, 0, 0]; });
      { const all = [0, 1, 2].map(c => gives.reduce((a, g, k) => a + g[c] * (k > 2 ? 1 / 9 : 0), 0)); bowlBall.radiance.value.set(...all).multiplyScalar(0.55); within.value.set(...all).multiplyScalar(0.19); }
      rings.array.forEach((v, i) => { v.x = v.y = v.z = 0; gives.forEach((g, k) => { const f = Math.PI * fills[i * PARTS + k]; v.x += f * g[0]; v.y += f * g[1]; v.z += f * g[2]; }); }); lift();
      return { seconds: s, most };
    },
    turn(t) {
      // the fire breathes, a few percent
      shop.level.fire.value.setScalar(1 + 0.035 * (Math.sin(t * 5.3) * 0.5 + Math.sin(t * 8.9 + 1.3) * 0.3 + Math.sin(t * 13.7 + 0.4) * 0.2) + 0.02 * Math.sin(t * 0.9));
      const a = t * TAU / 18; turningBowl.rotation.y = a; shop.turn(a); shop.tick(t); bowls[now].caustics.update(a, fresh ? undefined : [turns % 2 ? 'lamp' : 'lamp2', SOFT[turns % SOFT.length]]); turns++; fresh = false; { const w = t * TAU / GATHER.period, run = 0.0036; gather.U.sag.value.set(down.x * 0.026 + run * Math.cos(w), down.z * 0.026 + run * Math.sin(w)); } gather.U.turn.value = -t * TAU / GATHER.period; pipe.rotation.y = -t * TAU / GATHER.period; },
    // draw everything once, hidden or not, so nothing compiles while someone is looking
    async warm() { for (const n of names) { const m = bowls[n].glass.mesh, v = m.visible; m.visible = true; await renderer.compileAsync(glass, stage.camera); m.visible = v; bowls[n].caustics.update(0); } bowls[now].caustics.update(0); },
  };
}

// Oxidised steel glows as a grey body: nearly as bright as black at the same heat
function steelGlow(celsius) {
  const table = steelGlow.table ??= (() => { const N = 96, d = new Uint16Array(N * 4); for (let i = 0; i < N; i++) { const c = 300 + 1000 * i / (N - 1), v = blackbody(c); for (let k = 0; k < 3; k++) d[4 * i + k] = THREE.DataUtils.toHalfFloat(Math.sqrt(v[k] * 0.8)); d[4 * i + 3] = THREE.DataUtils.toHalfFloat(1); }
    const t = new THREE.DataTexture(d, N, 1, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })();
  const r = TSL.texture(table, TSL.vec2(clamp(float(celsius).sub(300).div(1000), 0.005, 0.995), 0.5)).level(0).rgb;
  return r.mul(r);
}
