// The shop, lit beforehand: each source's light is a layer of its own (web/public/data, made by bake.mjs), added up here with
// a level each, so the fire can flicker and the evening fade without baking again. What the light maps cannot hold is worked
// out here: the shine of metal and polished stone, and the glow of what hangs over the table.
import { createKiln } from './kiln.js';
import { createMirror } from './mirror.js';
import { createWare } from './ware.js';
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { blackbody } from 'daedala/solvers/glassoptics';
import { refuse } from './refuse.js';
import { Fn, If, Loop, sin, cos, vec2, vec3, vec4, float, int, positionWorld, normalWorld, cameraPosition, cubeTexture, texture, textureLoad, normalize, max, min, dot, log2, exp2, clamp, length, uniform, mix, smoothstep, abs, exp, floor, step, select, uv, attribute, reflect, sqrt, pow, uniformArray, cross, varying, ivec2, fract, hash } from 'three/tsl';

const D = './data/';
async function unzip(url) { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }
async function image(url) { const b = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); const t = new THREE.Texture(b); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t; }

export async function createShop(stage) {
  const { scene, renderer } = stage, meta = await (await fetch(D + 'shop.json')).json(), layers = Object.keys(Object.values(meta.sets)[0].light), groups = layers.filter(g => g !== 'back');
  // (`back`: the second fire and the lamp over the back wall. They light the shop, in its light maps, and nothing that is worked out here)
  const level = Object.fromEntries(layers.map(g => [g, uniform(new THREE.Vector3(1, 1, 1))]));
  // each source's level is a colour: light adds up channel by channel, so a source can be tinted without baking again
  // (the dusk is deeper and bluer than the sky it was baked with, so that the glass is the brightest thing in the shop; chosen beside
  // photographs. ?sky=r,g,b tries another)
  const dusk = new URLSearchParams(location.search).get('sky'); const evening_ = new THREE.Vector3(...(dusk ? dusk.split(',').map(Number) : [0.24, 0.29, 0.31])); level.window.value.copy(evening_);
  // each group's panels as one point and a size, for light worked out here
  const mean = Object.fromEntries(layers.map(g => { const L = meta.lights.filter(l => l.group === g), at = [0, 0, 0], n = [0, 0, 0]; let A = 0; const e = [0, 0, 0];
    for (const l of L) { const c = [l.u[1] * l.v[2] - l.u[2] * l.v[1], l.u[2] * l.v[0] - l.u[0] * l.v[2], l.u[0] * l.v[1] - l.u[1] * l.v[0]], a = Math.hypot(...c); A += a; for (let k = 0; k < 3; k++) { at[k] += a * (l.corner[k] + l.u[k] / 2 + l.v[k] / 2); n[k] += c[k]; e[k] += a * l.radiance[k]; } }
    const m = Math.hypot(...n); return [g, { at: at.map(v => v / A), n: n.map(v => v / m), area: A, radiance: e.map(v => v / A), focus: L[0].focus ?? 0 }]; }));
  // how much of a source's light goes this way, for one with a grid over it
  const beam = (m, c) => (m.focus ? pow(max(c, 1e-4), m.focus) : float(1));
  // points spread over a group's panels, for shine and caustics
  const spreadPoints = (g, n) => { const L = meta.lights.filter(l => l.group === g), A = L.map(l => Math.hypot(...l.u) * Math.hypot(...l.v)), T = A.reduce((a, b) => a + b, 0), out = []; for (let i = 0; i < n; i++) { let x = (i + 0.5) / n * T, k = 0; while (k < L.length - 1 && x > A[k]) x -= A[k++]; const a = (i * 0.754877 + 0.5) % 1, b = (i * 0.569840 + 0.5) % 1; out.push(L[k].corner.map((c, q) => c + L[k].u[q] * a + L[k].v[q] * b)); } return out; };

  // the same across the furnace's mouth, for what mirrors it: n places side by side, each before as much of it as the next, by turns low and high in it. (Four strewn places were two columns: steel seen this low draws each out to a streak no wider than itself, and the fire stood on the table as two posts with a dark gap between)
  const acrossFire = n => { const L = meta.lights.filter(l => l.group === 'fire'), a = L.reduce((p, l) => (Math.hypot(...l.u) > Math.hypot(...p.u) ? l : p)), A = Math.hypot(...a.u), way = a.u.map(x => x / A), low = Math.min(...L.map(l => l.corner[1])), at = l => l.corner.reduce((s, c, k) => s + (c - a.corner[k]) * way[k] * (k === 1 ? 0 : 1), 0);
    const high = x => Math.max(low, ...L.filter(l => x >= at(l) - 1e-6 && x <= at(l) + Math.hypot(...l.u) + 1e-6).map(l => l.corner[1] + l.v[1])) - low, N = 400, sum = [0]; for (let i = 0; i < N; i++) sum.push(sum[i] + high((i + 0.5) / N * A));
    return Array.from({ length: n }, (_, k) => { const s = (k + 0.5) / n * sum[N]; let i = 0; while (sum[i + 1] < s) i++; const x = (i + (s - sum[i]) / (sum[i + 1] - sum[i])) / N * A; return [a.corner[0] + way[0] * x, low + high(x) * (k % 2 ? 0.75 : 0.25), a.corner[2] + way[2] * x]; }); };

  // ---- the sun, low in the morning, in the shop's own window (film.js, the last shot). way: toward it; lux: what falls on a thing held square to it, by colour (0: it is not up, and nothing is worked
  // out for it). From where a thing stands it shines through a pane, or half past the edge of one: it is half a degree wide and old glass blurs it a little more (HALF: radians, chosen), so the bars'
  // shadows are soft, and none of them is quite dark
  const stoneOut = uniform(1), disc = uniform(1);   // (whether the stone is on the table; and whether the glass is shown the sun's own disc, 0 or 1: not where it is drawn for the stone to mirror it, see `finish`)
  const HALF = 0.0060, sun = { half: HALF, way: uniform(new THREE.Vector3(0, 0.4, -0.9)), lux: uniform(new THREE.Vector3()) }, sunUp = () => sun.lux.y.greaterThan(0);
  const PANES = (() => { const L = meta.lights.filter(l => l.group === 'window'), line = (k, e) => { const a = [...new Set(L.map(l => l.corner[k]))].sort((x, y) => x - y); return { from: a[0], step: a[1] - a[0], wide: L[0][e][k], n: a.length }; }; return { z: L[0].corner[2], x: line(0, 'u'), y: line(1, 'v') }; })();
  // (along one way of it: across its whole width, less the bar that is nearest)
  const paned = (x, g, soft) => { const rise = x => smoothstep(-1, 1, x), bar = (g.step - g.wide) / 2, k = clamp(floor(x.sub(g.from).add(bar).div(g.step).add(0.5)), 1, g.n - 1), t = x.sub(k.mul(g.step).add(g.from - bar)).toVar(); return rise(x.sub(g.from).div(soft)).mul(rise(float(g.from + g.step * g.n - bar * 2).sub(x).div(soft))).mul(float(1).sub(rise(t.add(bar).div(soft)).sub(rise(t.sub(bar).div(soft))))); };
  const sunThrough = p => {
    const far = float(PANES.z).sub(p.z).div(min(sun.way.z, -1e-3)).toVar(), q = p.xy.add(sun.way.xy.mul(far)).toVar(), soft = max(far.mul(HALF), 1e-3).toVar();
    return paned(q.x, PANES.x, soft).mul(paned(q.y, PANES.y, soft)).mul(step(0, far));
  };
  // The air of a shop is never quite clean, and what hangs in it shows the light on its way in from the window: as much as a look from one place to another goes through it (AIR: how much of the light a metre of it
  // sends on to the eye, a steradian, with the sun nearly in one's face; chosen). The whole window's, without its bars
  const AIR = 0.00045, inAir = (from, to) => {
    const cross_ = p => p.xy.add(sun.way.xy.mul(float(PANES.z).sub(p.z).div(min(sun.way.z, -1e-3)))), a = cross_(from).toVar(), d = cross_(to).sub(a).toVar(), one = vec2(select(abs(d.x).lessThan(1e-4), 1e-4, d.x), select(abs(d.y).lessThan(1e-4), 1e-4, d.y)).toVar();
    const wide = g => g.from + g.step * g.n - (g.step - g.wide), s = vec2(PANES.x.from, PANES.y.from).sub(a).div(one).toVar(), e = vec2(wide(PANES.x), wide(PANES.y)).sub(a).div(one).toVar(), near = min(s, e).toVar(), far = max(s, e).toVar();
    return sun.lux.mul(AIR).mul(max(min(min(far.x, far.y), 1).sub(max(max(near.x, near.y), 0)), 0)).mul(length(to.sub(from))); };
  // what it throws on a thing there; and the shine of it, for a surface as rough as that
  const sunOn = ({ p, n }) => sun.lux.mul(max(dot(n, sun.way), 0)).mul(sunThrough(p));
  const sunShine = ({ p, n, v, rough, f0 }) => { const a2 = pow(max(rough, 0.15), 4).toVar(), l = sun.way, h = normalize(l.add(v)), nh = max(dot(n, h), 0), nl = max(dot(n, l), 0), q = nh.mul(nh).mul(a2.sub(1)).add(1), D_ = a2.div(q.mul(q).mul(Math.PI)), V = float(0.25).div(max(nl, max(dot(n, v), 0)).add(0.05)), F = f0.add(vec3(1).sub(f0).mul(pow(float(1).sub(max(dot(h, v), 0)), 5))); return min(F.mul(D_).mul(V).mul(nl), 30).mul(sun.lux).mul(sunThrough(p)); };
  // The bowl on the stone stands in it: what is left of it there, and what comes through the glass, is looked up where a line to the sun crosses the level of the stone's top (making.js gives it, by `finish`);
  // the stone keeps it off the steel round its foot
  let sunLeft = null; const sunDown = p => p.add(sun.way.mul(p.y.negate().div(max(sun.way.y, 1e-3)))), sunPast = (p, soft = 0) => { const q = sunDown(p).toVar(), S = meta.slab, under = step(p.y, -1e-3).mul(smoothstep(0.003, -0.003, length(q.xz.sub(vec2(...S.at))).sub(S.r))); return (sunLeft ? sunLeft(q, soft) : vec3(1)).mul(float(1).sub(under.mul(stoneOut))); };

  // the annealing oven, behind the camera of all but the film's last shots (kiln.js)
  const oven = createKiln({ K: meta.kiln, scene }), KF = meta.kiln.front;
  // (seen from inside it, the room's air begins at its mouth)
  const airTo = p => { const c = cameraPosition, f = clamp(float(KF).sub(c.z).div(min(p.z.sub(c.z), -1e-4)), 0, 1); return inAir(mix(c, p, select(c.z.greaterThan(KF), select(p.z.lessThan(KF), f, 1), 0)), p); };

  // What glows by its own heat, at so many C: cd/m2 by colour, as a black body does. (Between two heats the logarithm of each colour goes evenly with 1 / T: that is within 3 in a hundred of the whole sum from 850 to 1200 C. Of blue there is none)
  const hot = (() => { const K = 273.15, [a, b] = [900, 1200], A = blackbody(a), B = blackbody(b), falls = [0, 1].map(i => Math.log(B[i] / A[i]) / (1 / (a + K) - 1 / (b + K))), most = [0, 1].map(i => Math.log(B[i]) + falls[i] / (b + K)); return T => vec3(exp(vec2(...most).sub(vec2(...falls).div(max(T, 300).add(K)))), 0); })();
  // where the furnace's mouth is (the middle of its sill), which way it faces, and its opening: half as wide as this, upright so far, and round over that
  const MOUTH = (() => { const low = meta.lights.find(l => l.group === 'fire'), a = Math.hypot(...low.u); return { at: low.corner.map((c, k) => c + low.u[k] / 2), c: low.u[0] / a, s: -low.u[2] / a, half: a / 2, top: low.v[1] }; })();
  // (a place as it lies to that: x along the furnace's face, y up, z out into the shop; and how far outside of the opening's outline it is, m: less than nothing within)
  const atMouth = p => { const q = p.sub(vec3(...MOUTH.at)); return vec3(q.x.mul(MOUTH.c).sub(q.z.mul(MOUTH.s)), q.y, q.x.mul(MOUTH.s).add(q.z.mul(MOUTH.c))); }, outOf = q => select(q.y.greaterThan(MOUTH.top), length(vec2(q.x, q.y.sub(MOUTH.top))), abs(q.x)).sub(MOUTH.half);
  // (the lip of that: how far out it stands at so many m farther out from the outline, as it was baked: the wall's face is rounded off toward the hole. pastLip: by how much a look from the eye to such a place misses the hole that this leaves, m, less than nothing for one that goes through; WORN: how much its edge is worn, m, here a little more and there less; chosen)
  const LIP = [[0.033, 0.002], [0.045, 0.005], [0.054, 0.011]], WORN = 0.004, pastLip = p => { const q = atMouth(p).toVar(), way = q.sub(atMouth(cameraPosition)).toVar(), run = way.xy.div(min(way.z, -1e-3)).toVar(), at = z => q.xy.add(run.mul(float(z).sub(q.z))), a = at(LIP[0][0]).toVar(); return max(LIP.map(([z, wide]) => outOf(at(z)).sub(wide)).reduce((m, v) => max(m, v)).add(TSL.mx_noise_float(vec3(a.mul(17), 6)).mul(WORN)), a.y.negate().mul(1e3)); };
  // Its door slides on a rail. It was baked as it stands in the evening, half across the mouth; for the night it is drawn before the middle of it. (The points of it: iron and refractory within this box, from the middle of the sill; shuts: how far it goes, m. scenes/parts.ts)
  const DOOR = { from: [0.044, -0.075, 0.088], to: [0.530, 0.565, 0.145], shuts: -0.2867, half: 0.230, high: 0.375, low: -0.050 }; let slides = null;
  const doorOf = (g, o) => {
    const P = g.attributes.position, I = g.index.array, found = new Set(); for (const d of o.draws) if (d.mat === 'iron' || d.mat === 'refractory') for (let i = d.start; i < d.start + d.count; i++) { const v = I[i], x = P.getX(v) - MOUTH.at[0], z = P.getZ(v) - MOUTH.at[2]; if ([x * MOUTH.c - z * MOUTH.s, P.getY(v) - MOUTH.at[1], x * MOUTH.s + z * MOUTH.c].every((q, k) => q > DOOR.from[k] && q < DOOR.to[k])) found.add(v); }
    if (found.size < 100) throw new Error(`shop: the furnace's door has ${found.size} points`); const all = [...found].map(v => [v, P.getX(v), P.getZ(v)]); let now = 0;
    return by => { if (by === now) return; now = by; for (const [v, x, z] of all) { P.setX(v, x + by * MOUTH.c); P.setZ(v, z - by * MOUTH.s); } P.needsUpdate = true; }; };

  // ---- the light over the steel, for the work: a tall window of small panes, high up beside the camera. It is not baked: only what is near takes its light,
  // and the piece and its pipe stand in it (a shadow with soft edges). level: 0 is off; glint: how much of it the camera sees in the glass (1 is all; a
  // polarising filter on the lens takes the rest away). How it looks there: SKY, below
  const WORK = { at: [0.30, 0.86, 0.62], aim: [0.62, 0.05, 0.0], along: [1, 0, 0], wide: 0.34, high: 1.05, panes: [2, 4], bar: 0.020, tint: [0.965, 1.0, 1.05], cdm2: 9800 }, workLevel = uniform(0), workSpill = uniform(1), workSheen = uniform(1), workGlint = uniform(1), workShade = { on: uniform(0), a: uniform(new THREE.Vector3()), b: uniform(new THREE.Vector3()), c: uniform(new THREE.Vector3()), r: uniform(0.038), r2: uniform(0.010) };
  // (where it is, which way it faces, the way its short side runs, along the piece, and the way its long side does, across it)
  const workAt = uniform(new THREE.Vector3()), workN = uniform(new THREE.Vector3()), workU = uniform(new THREE.Vector3()), workV = uniform(new THREE.Vector3()), workSize = uniform(new THREE.Vector2()), PARTS = [-0.375, -0.125, 0.125, 0.375].map(k => ({ k, at: uniform(new THREE.Vector3()) }));
  // (tint: its colour, daylight unless a shot has a lamp there; edge: over how much its rim fades, m; bars: 0, a lamp's frosted front has none)
  const workTint = uniform(new THREE.Vector3()), workEdge = uniform(0), workBars = uniform(1);
  const placeWork = ({ at = WORK.at, aim = WORK.aim, along = WORK.along, wide = WORK.wide, high = WORK.high, tint = WORK.tint, edge = 0, bars = 1, ...odd } = {}) => { refuse('placeWork', odd); workTint.value.set(...tint); workEdge.value = edge; workBars.value = bars; workAt.value.set(...at); workN.value.set(...aim).sub(workAt.value).normalize(); workV.value.crossVectors(workU.value.set(...along), workN.value).normalize(); workU.value.crossVectors(workN.value, workV.value).normalize(); workSize.value.set(wide, high); PARTS.forEach(q => q.at.value.copy(workAt.value).addScaledVector(workV.value, q.k * high)); };
  placeWork(); const workArea = workSize.x.mul(workSize.y).mul((1 - WORK.bar * 1.5 / WORK.wide) * (1 - WORK.bar * 3.5 / WORK.high));
  // How it looks in the glass. The light it throws is worked out as if it were even; but what glass mirrors is a sky, palest high up, that goes down behind roofs, seen through old panes: each a little
  // clearer or duller than the next, and none quite flat, so that every edge is soft and waves. It is one of a row along its wall, so that a long piece carries a streak of them, the farther the fainter.
  // Drawn once, in shares of the even one's light; across, up: how much of the wall is in the picture, in widths and heights of the window (all chosen, beside gather/04 and hot-colour/01 and 03 of
  // the reference photographs)
  const SKY = { wide: 512, high: 256, across: 4.2, up: 1.4, row: 1.40, next: 0.42, top: [0.86, 0.98, 1.16], low: [0.13, 0.24, 0.50], bars: [0.10, 0.045] };
  const sky = (() => {
    const { wide: W, high: H, bars } = SKY, [nx, ny] = WORK.panes, px = new Uint16Array(W * H * 4), S = Math.sin, half = THREE.DataUtils.toHalfFloat, rise = (a, b, x) => { const t = Math.min(Math.max((x - a) / (b - a), 0), 1); return t * t * (3 - 2 * t); };
    const chance = n => { const s = (Math.imul(n, 747796405) + 2891336453) >>> 0, w = Math.imul(((s >>> ((s >>> 28) + 4)) ^ s) >>> 0, 277803737) >>> 0; return (((w >>> 22) ^ w) >>> 0) / 2 ** 32; };
    const bar = (q, n, wide, soft) => { const at = Math.round(q), w = wide / 2 * n, blur = soft * n * 0.7; return at < 1 || at > n - 1 ? 1 : 1 - 0.95 * rise(blur, -blur, Math.abs(q - at) - w) * Math.min(w / blur, 1); };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const x = ((i + 0.5) / W - 0.5) * SKY.across, k = Math.min(Math.max(Math.round(x / SKY.row), -1), 1), far = Math.abs(k), u0 = x - k * SKY.row, v0 = ((j + 0.5) / H - 0.5) * SKY.up;   // (k: which of the row; u, v: from side to side of it and up, -0.5 to 0.5)
      const u = u0 + 0.026 * S(15 * v0 + 2.3 * k + 1.7) + 0.007 * S(41 * v0 + 7 * u0), v = v0 + 0.009 * S(9 * u0 + 9 * v0) + 0.0025 * S(23 * u0 - 14 * v0 + k), su = 0.060 + 0.060 * far, sv = 0.026 + 0.025 * far;   // (su, sv: how soft it is)
      const a = (u + 0.5) * nx, b = (v + 0.5) * ny, clear = chance(Math.floor(a) + 5 * Math.floor(b) + 23 * k + 61), lean = 0.42 * ((a - Math.floor(a) - 0.5) * S(7 * clear) + (b - Math.floor(b) - 0.5) * Math.cos(11 * clear));   // (clear: how clear a pane is; lean: a little more so toward one of its sides)
      const pale = rise(-0.38, 0.36, v + 0.05 * S(6 * u + 3 * k)), roofs = 0.45 + 0.55 * rise(-0.03, 0.05, v + 0.23 + 0.045 * S(8 * u + 5 * k + 1) + 0.022 * S(23 * u + 2));
      const all = roofs * Math.max(0.60 * clear + 0.42 + lean, 0.1) * rise(-su, su, 0.5 - Math.abs(u)) * rise(-sv, sv, 0.5 - Math.abs(v)) * bar(a, nx, bars[0], su) * bar(b, ny, bars[1], sv) * (far ? SKY.next : 1), o = (j * W + i) * 4;
      for (let c = 0; c < 3; c++) px[o + c] = half(all * (SKY.low[c] + (SKY.top[c] - SKY.low[c]) * pale)); px[o + 3] = half(1);
    }
    const t = new THREE.DataTexture(px, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  })();
  // x, y: where on its plane (m, from its middle); soft: how wide the ray is there (m); -> its colour. A lamp (bars: 0) is a frosted front, brightest in its middle
  const skyIn = (x, y, soft) => {
    const q = vec2(x, y).div(workSize).toVar(), s = vec2(max(soft, workEdge)).div(workSize).toVar(), whole = mix(vec2(1, 1), vec2(SKY.across, SKY.up), workBars).mul(0.5).toVar(), within = smoothstep(s.negate(), s, whole.sub(abs(q))).mul(min(whole.div(s), 1)).toVar();   // (q: from side to side of it and up, -0.5 to 0.5; s: how soft it is, told in the same way)
    const px = s.mul(vec2(SKY.wide / SKY.across, SKY.high / SKY.up)), seen = texture(sky, q.div(vec2(SKY.across, SKY.up)).add(0.5)).level(log2(max(px.x, px.y).mul(2).max(1))).rgb;
    const m = q.div(s.mul(1.6).add(1)).toVar();   // (its middle is as much wider as the ray is: or a wide ray would find a line as thin as a sharp one does, only fainter, and it broke into dashes along the white rods)
    return mix(vec3(max(float(1.25).sub(dot(m, m).mul(2.2)), 0)), seen, workBars).mul(within.x.mul(within.y));
  };
  // how much of the lamp a point sees past a rod from a to b (a line of sight to the lamp's middle, its edge as soft as the lamp is wide)
  const past = (p, l, far, a, b, r) => { const ab = b.sub(a).toVar(), w = p.sub(a).toVar(), A = dot(ab, ab), B = dot(ab, l).toVar(), D = dot(ab, w), E = dot(l, w), t = clamp(D.sub(B.mul(E)).div(max(A.sub(B.mul(B)), 1e-7)), 0, 1).toVar(), s = max(B.mul(t).sub(E), 0).toVar(), miss = length(w.add(l.mul(s)).sub(ab.mul(t))), soft = s.div(far).mul(workSize.y.mul(0.40)).add(0.0015); return smoothstep(r.sub(soft), r.add(soft), miss); };
  const workOn = ({ p, n, wrap = 0, shade = true }) => { let e = float(0); for (const q of PARTS) { const d = q.at.sub(p).toVar(), r2 = dot(d, d).toVar(), l = d.div(sqrt(r2)).toVar(); e = e.add(max(dot(n, l).mul(1 - wrap).add(wrap), 0).mul(max(dot(l, workN).negate(), 0)).div(r2)); }
    const m = workAt.sub(p).toVar(), far = length(m).toVar(), l = m.div(far).toVar(), S = workShade, k = shade ? select(S.on.greaterThan(0.5), past(p, l, far, S.a, S.b, S.r).mul(past(p, l, far, S.b, S.c, S.r2)), float(1)) : float(1); return workTint.mul(e.mul(k).mul(workArea.mul(WORK.cdm2 / PARTS.length)).mul(workLevel)); };

  // ---- light on a point in the open, over pi, from the sources as wholes (canes and pipe use it)
  // (lamp: false leaves out the light over the steel, for what works that out by itself, with the shadows that lie in it)
  const fromRoom = (p, n, how = () => 1, of = groups) => { let e = vec3(0); for (const g of of) { const m = mean[g], d = vec3(...m.at).sub(p), r2 = max(dot(d, d), 0.05), l = d.div(sqrt(r2)), c = max(dot(vec3(...m.n), l).negate(), 0); e = e.add(vec3(...m.radiance).mul(level[g]).mul(m.area).mul(how(g)).mul(max(dot(n, l).mul(0.8).add(0.2), 0)).mul(c).mul(beam(m, c)).div(r2)); } return e; };
  const light = ({ point: p, normal: n, except = null, lamp = true }) => {
    // (in the oven it gets as much of each as comes in at its mouth and past its door, and what the wires send it)
    const e = (lamp ? workOn({ p, n, wrap: 0.2, shade: false }).mul(oven.lit.work) : vec3(0)).add(oven.glow.mul(Math.PI)).add(fromRoom(p, n, g => oven.lit[g]));
    // (the sun, as much of it as the bowl's own walls let by, `within`; and what the stone in the sun throws back up)
    const day = vec3(0).toVar(); If(sunUp(), () => { day.assign(sunOn({ p, n }).mul(within ? within({ p, n }) : vec3(1)).mul(select(oven.on.greaterThan(0.5), oven.lets(p, sun.way, HALF), 1)).add(sun.lux.mul(oven.lit.all).mul(max(sun.way.y, 0)).mul(sunThrough(vec3(0))).mul(vec3(...meta.looks.slab.albedo)).mul(float(0.5).sub(n.y.mul(0.5))).mul(0.75))); });
    return e.add(glowOn({ point: p, normal: n }, null, except)).add(day).div(Math.PI).add(ambient.mul(oven.lit.all));
  };
  let within = null, onPad = null;   // (onPad: { round(p), sun(p) }: how much of the light that goes round in the oven, and of the sun that has come past or through the bowl, gets to a place on its pad)
  // Lamps round the stone, for metal to flash with: the morning comes from behind the bowl, and a plate of copper that has only a dark room before it is brown. A ring of seven, hung where most of the copper that one sees from the resting place has one to throw there: worked out for four kinds of bowl, from a deep one to a plate; it is nine
  // tenths of it. Only the metal shows them: not the glass, nor the stone, on which they would throw some 700 lx beside the sun's 9,000. How large and how bright: chosen
  const LAMPS = { at: [[-0.32, 0.95, -1.18], [1.00, 1.15, -0.27], [-0.27, 1.15, 1.00], [-0.38, 0.48, -1.42], [1.42, 0.48, -0.38], [-1.32, 0.73, 0.35], [0.35, 0.73, 1.32]], r: 0.060, colour: [1, 0.72, 0.45], cdm2: 24000 }, lamps = uniform(0);
  const glint = uniform(new THREE.Vector3(1, 1, 1));   // (how strongly the lamp shows in the glass)
  const AMBIENT = [0.6, 0.55, 0.5], ambient = uniform(new THREE.Vector3(...AMBIENT));
  // ---- what glows and is not part of the still shop (the gather, a hot bowl): balls of even brightness; or, for the piece being made, a rod with round
  // ends, thicker here than there, each stretch of it as bright as the glass is
  const glows = [];   // { name, at: uniform vec3, r: uniform, radiance: uniform vec3 } or { name, rod: [{ at, r, radiance }, ...], long: uniform (m, from one to the next), way: uniform vec3 }
  const glowOn = ({ point: p, normal: n }, only = null, except = null) => { let e = vec3(0); for (const g of glows) { if ((only && g.name !== only) || (except && g.name === except)) continue;
    if (g.rod) { // each stretch exactly: a cylinder of even brightness, radius r, as a strip 2 r wide that always faces the point; its light added up along it. (rho: how far the axis passes from the point, `side` the way there)
      const from = g.rod[0].at.sub(p).toVar(), t0 = dot(from, g.way).toVar(), side = from.sub(g.way.mul(t0)).toVar(), rho2 = max(dot(side, side), 1e-6).toVar(), rho = sqrt(rho2).toVar(), across = dot(n, side).div(rho).toVar(), along_ = dot(n, g.way).toVar();
      const upto = i => { const t = t0.add(g.long.mul(i - 0.5)).toVar(), r2 = rho2.add(t.mul(t)).toVar(); return across.mul(t.div(r2).add(TSL.atan(t.div(rho)).div(rho))).sub(along_.mul(rho).div(r2)).toVar(); }, ends = Array.from({ length: g.rod.length + 1 }, (_, i) => upto(i));
      g.rod.forEach((q, i) => { e = e.add(q.radiance.mul(q.r.mul(min(rho.div(q.r), 1))).mul(max(ends[i + 1].sub(ends[i]), 0))); }); continue; }
    const d = g.at.sub(p), r2 = max(dot(d, d), g.r.mul(g.r).mul(1.05)), c = dot(n, d.div(sqrt(r2))); e = e.add(g.radiance.mul(Math.PI).mul(g.r.mul(g.r).div(r2)).mul(smoothstep(-0.25, 1, c).mul(max(c.add(0.12), 0)).mul(0.95))); } return e; };

  // the piece being made, as a ray finds it (in steel beside it): how near the ray comes to its axis, and how bright it is there
  const glowSeen = ({ o, d, spread }) => { let c = vec3(0); for (const g of glows) if (g.rod) { const A = g.rod[0].at, w = g.way, n = g.rod.length, whole = g.long.mul(n - 1), ao = o.sub(A).toVar(), b = dot(d, w).toVar(), e = dot(ao, d), f = dot(ao, w), t0 = clamp(f.sub(b.mul(e)).div(max(float(1).sub(b.mul(b)), 1e-4)), g.long.mul(-0.5), whole.add(g.long.mul(0.5))).toVar(), s = max(t0.mul(b).sub(e), 0).toVar(), q = o.add(d.mul(s)).sub(A.add(w.mul(t0))).toVar(), miss = length(q).toVar(), x = clamp(t0.div(g.long), 0, n - 1).toVar();
    let L = vec3(0), R = float(0); for (let i = 0; i < n; i++) { const k = max(float(1).sub(abs(x.sub(i))), 0); L = L.add(g.rod[i].radiance.mul(k)); R = R.add(g.rod[i].r.mul(k)); } const soft = max(float(spread).mul(s), 0.0006).toVar(), r = R.toVar();
    c = c.add(L.mul(smoothstep(r.add(soft), max(r.sub(soft), 0), miss)).mul(clamp(r.div(soft), 0, 1)).mul(step(1e-4, s))); } return c; };

  // Where the piece lies on the steel: close beside the line on which it touches, the steel sees nothing but glass that it has just chilled. (How dark, 0 to 1: by how wide the gap between the two is there, m; the glass
  // is round, so that is d^2 / 2 r at d beside the line. The table knows its thickness in five places only, so a gap of a millimetre counts as none. 0.0020 and 0.93: chosen)
  const touching = p => { let k = float(0); for (const g of glows) if (g.rod) { const ao = p.sub(g.rod[0].at).toVar(), n = g.rod.length, t = dot(ao, g.way).toVar(), x = clamp(t.div(g.long), -0.5, n - 0.5).toVar(), across = ao.sub(g.way.mul(t)).toVar(); let r = float(0); g.rod.forEach((q, i) => { const c = clamp(x, 0, n - 1); r = r.add(q.r.mul(max(float(1).sub(abs(c.sub(i))), 0))); });
    const R = r.div(0.96).toVar(), gap = dot(across.xz, across.xz).div(R.mul(2)).add(max(abs(across.y).sub(R).sub(0.0012), 0)).toVar(), ends = smoothstep(-0.5, -0.1, x).mul(smoothstep(n - 0.5, n - 1.0, x)); k = k.add(exp(gap.div(0.0020).pow2().negate()).mul(ends)); } return k.mul(0.93); };

  // ---- shine: the sources seen in a rough surface, by a few points of each (GGX)
  // bare: how much of it is worn down to bare steel, smooth among its scale, which mirrors the piece on it more sharply and more brightly; of: whose shine, where it is not all of them
  const shine = ({ p, n, v, rough, f0, bare = null, of = groups }) => {
    const a = max(rough.mul(rough), 0.02).toVar(), a2 = a.mul(a), nv = max(dot(n, v), 0.02).toVar(), sum = vec3(0).toVar(), most_ = f0.add(vec3(1).sub(f0).mul(pow(float(1).sub(nv), 5))).toVar();
    for (const g of of) { const N = { window: 12, fire: 12 }[g] ?? 4, pts = g === 'fire' ? acrossFire(N) : spreadPoints(g, N), arr = uniformArray(pts.map(q => new THREE.Vector3(...q)), 'vec3'), m = mean[g], part = vec3(0).toVar();
      Loop({ start: int(0), end: int(N), type: 'int', condition: '<' }, ({ i }) => { const d = arr.element(i).sub(p), r2 = max(dot(d, d), m.area / N).toVar(), l = normalize(d).toVar(), nl = dot(n, l).toVar(); If(nl.greaterThan(0), () => { const h = normalize(l.add(v)), nh = max(dot(n, h), 0), q = nh.mul(nh).mul(a2.sub(1)).add(1), size = a2.add(m.area / N / 12), D_ = a2.div(q.mul(q).mul(Math.PI)).mul(a2.div(size).min(1)), V = float(0.5).div(nl.mul(sqrt(nv.mul(nv).mul(float(1).sub(a2)).add(a2))).add(nv.mul(sqrt(nl.mul(nl).mul(float(1).sub(a2)).add(a2)))).add(1e-4)), F = f0.add(vec3(1).sub(f0).mul(pow(float(1).sub(max(dot(h, v), 0)), 5)));
        const c = max(dot(vec3(...m.n), l).negate(), 0); part.addAssign(F.mul(D_.mul(V).mul(nl).mul(c).mul(beam(m, c)).div(r2))); }); });
      // (a few points stand for each source, and near one the sum can pass what the surface can send back: never more than its reflectance)
      sum.addAssign(min(part.mul(m.area / N), most_).mul(vec3(...m.radiance)).mul(level[g])); }
    // the work's window: the place on it nearest to where the surface looks. (A look that passes it by is followed twice as far as it is and no further: else the nearest place leaps from one
    // end of it to the other, and draws a line across the steel)
    { const to = reflect(v.negate(), n).toVar(), c = workAt.sub(p).toVar(), toward = min(dot(to, workN), -1e-3).toVar(), hit = to.mul(clamp(dot(c, workN).div(toward), 0, length(c).mul(2))).sub(c).toVar(), q = c.add(workU.mul(clamp(dot(hit, workU), workSize.x.mul(-0.5), workSize.x.mul(0.5)))).add(workV.mul(clamp(dot(hit, workV), workSize.y.mul(-0.5), workSize.y.mul(0.5)))).toVar();
      const dist = length(q).toVar(), l = q.div(dist).toVar(), nl = dot(n, l), h = normalize(l.add(v)), nh = max(dot(n, h), 0), one = workSize.x.mul(0.30).div(dist), two = workSize.y.mul(0.30).div(dist), size = a2.add(one.mul(one)), s1 = sqrt(size.mul(a2.add(two.mul(two)))), g = nh.mul(nh).mul(size.sub(1)).add(1), D_ = size.div(g.mul(g).mul(Math.PI)).mul(sqrt(size.div(s1))), V = float(0.25).div(max(nl, nv).add(0.05)), F = f0.add(vec3(1).sub(f0).mul(pow(float(1).sub(max(dot(h, v), 0)), 5)));
      sum.addAssign(min(F.mul(D_).mul(V).mul(max(nl, 0)).mul(max(dot(l, workN).negate(), 0)).mul(workArea).div(dist.mul(dist)), most_).mul(workTint.mul(WORK.cdm2).mul(workLevel).mul(workSheen))); }
    // the rod that is being made: how much of what the surface mirrors, blurred as it is, the rod covers, stretch by stretch. A rough surface seen low mirrors a streak, not a spot: its blur is
    // `up` radians high and only as much of that wide as one sees it from above. So steel shines where the glass lies on it, and the less the further off. (SCALE: how rough its
    // oxide is at least; BARE: the same for the steel between, worn smooth, which reflects 0.56 seen straight on, as iron does; chosen)
    const SCALE = 0.24, BARE = 0.05;
    const mirrored = (g, fine, back) => {
      const under = x => float(1).div(float(1).add(TSL.exp(x.mul(-1.7)))), to = reflect(v.negate(), n).toVar(), up = max(a, fine).mul(1.6).toVar(), u = normalize(n.sub(to.mul(dot(n, to)))).toVar(), h = cross(to, u).toVar(), low = max(nv, 0.12);
      const wide = d => length(vec2(dot(d, u), dot(d, h).mul(low))).mul(up), ao = p.sub(g.rod[0].at).toVar(), b = dot(to, g.way).toVar(), last = g.rod.length - 1;
      const t0 = dot(ao, g.way).sub(b.mul(dot(ao, to))).div(max(float(1).sub(b.mul(b)), 1e-3)).toVar(), tc = clamp(t0, g.long.mul(-0.5), g.long.mul(last + 0.5)).toVar(), c = g.way.mul(tc).sub(ao).toVar(), dist = max(length(c), 0.004).toVar(), x = clamp(tc.div(g.long), 0, last).toVar();
      let R = float(0); g.rod.forEach((q, i) => { R = R.add(q.r.mul(max(float(1).sub(abs(x.sub(i))), 0))); });
      const across = normalize(cross(to, g.way)).toVar(), off = TSL.atan(dot(c, across), dot(c, to)).toVar(), half = TSL.asin(min(R.div(dist), 1)).toVar(), blur = wide(across).toVar(), high = under(off.add(half).div(blur)).sub(under(off.sub(half).div(blur))).toVar();
      const run = g.way.sub(to.mul(b)).toVar(), seen = max(length(run), 0.05).toVar(), S = dist.mul(wide(run.div(seen))).div(seen).add(0.002).toVar(), ends = Array.from({ length: last + 2 }, (_, i) => under(g.long.mul(i - 0.5).sub(t0).div(S)).toVar());
      let L = vec3(0); g.rod.forEach((q, i) => { L = L.add(q.radiance.mul(ends[i + 1].sub(ends[i]))); });
      return L.mul(high).div(max(under(nv.div(up)), 0.5)).mul(back); };
    for (const g of glows) if (g.rod) { sum.addAssign(mirrored(g, SCALE, most_).mul(bare ? float(1).sub(bare) : 1)); if (bare) If(bare.greaterThan(0), () => { sum.addAssign(mirrored(g, BARE, float(0.56).add(pow(float(1).sub(nv), 5).mul(0.44))).mul(bare)); }); }
    // a glowing ball in the surface: six points round it, joined by their size
    for (const g of glows) if (!g.rod) { const c = g.at.sub(p).toVar(), dist = length(c).toVar(), w = c.div(dist).toVar(), t = normalize(cross(w, vec3(0.13, 0.99, 0.05))).toVar(), b = cross(w, t).toVar(), part = vec3(0).toVar(), size = a2.add(pow(g.r.div(dist).mul(0.45), 2)).toVar();
      for (let i = 0; i < 6; i++) { const an = i * Math.PI / 3 + 0.4, l = normalize(c.add(t.mul(Math.cos(an) * 0.6).add(b.mul(Math.sin(an) * 0.6)).mul(g.r))).toVar(), nl = dot(n, l), h = normalize(l.add(v)), nh = max(dot(n, h), 0), q = nh.mul(nh).mul(size.sub(1)).add(1), D_ = size.div(q.mul(q).mul(Math.PI)), V = float(0.25).div(max(nl, nv).add(0.05)), F = f0.add(vec3(1).sub(f0).mul(pow(float(1).sub(max(dot(h, v), 0)), 5))); part.addAssign(F.mul(D_).mul(V).mul(max(nl, 0)).mul(a2.div(size).sqrt())); }
      sum.addAssign(part.div(6).mul(g.radiance).mul(g.r.mul(g.r).mul(Math.PI).div(dist.mul(dist)))); }
    return sum;
  };

  // ---- wear: the steel's, as slopes and marks, and the stone's
  const wear = {}; await Promise.all(Object.keys(meta.wear).map(async k => { const pictures = await Promise.all((meta.wear[k].alone ? ['a'] : ['a', 'b']).map(q => image(`${D}${k}-${q}.webp`))), [a, b] = pictures; for (const t of pictures) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; } wear[k] = { a, b, ...meta.wear[k] }; }));
  // at a point of a level surface: { slope (vec2), c, d }: see scripts/lib/surfaces.mjs. Read at two scales that never line up, so the tile's repeat does not show.
  const worn = (k, q) => { const w = wear[k], u = q.div(w.size), a = texture(w.a, u), b = texture(w.b, u.mul(0.61).add(vec2(0.37, 0.11))), far = texture(w.a, u.mul(0.37).add(vec2(0.19, 0.63))); return { slope: a.rg.sub(0.5).mul(0.24), c: mix(a.b, far.b, 0.28), d: b.r }; };
  // the stone's own: { c (how light it is; 0.5: as light as the stone), d (how warm; 0.5: neither), dull (how rough; 0.5: as it was honed) }. Read at three sizes: as it was drawn; nearly three times as large; and three and a half times as small, which is what there is to see of it from a hand's breadth. The card blurs each to its mean before it is finer than a pixel: so there is always some grain, and none of it crawls.
  // (GRAIN: for each of the three how much finer it is than it was drawn, where on it that begins, how much of it there is, and how many times it is halved first: of the largest one sees the clouds alone, or its shells were giants': chosen. plain: without the finest, for the glass's shader, which may read no more than sixteen textures)
  const GRAIN = { own: [1, 0, 0, 1, 0], far: [0.37, 0.19, 0.63, 0.45, 3.5], near: [3.53, 0.41, 0.27, 0.9, 0] };
  // What there is one of on the slab is not in that picture, which comes round again after half a metre: a crack that clear calcite has filled, here as fine as a hair and there three millimetres wide, and a finer one that leaves it; and a dark seam, jagged, where the stone dissolved under its own weight. (Each a line, by how far a place is to the side of it. It breaks from one way into
  // another, as cracks do: in waves with corners, so many a metre and so high; wide: half its width, m, and how that comes and goes. It passes the slab's middle to one side: in the film's last view the vein runs in from the left, to where the bowl stands, and the seam behind that. fine: how wide a pixel is there; grain: the stone's own, that frays them. All chosen)
  const VEIN = { past: 0.150, waves: [1.3, 4.1, 11.3, 31], high: [0.017, 0.0052, 0.0019, 0.0006], wide: [0.00055, [7.7, 0.00065], [23.3, 0.00040]], frays: 0.0035, leaves: 0.03, long: 0.21, slant: 0.30, c: 0.125, warm: -0.30, dull: -0.15 };
  const SEAM = { past: 0.235, waves: [1.7, 6.1, 79, 173], high: [0.013, 0.0036, 0.0010, 0.0007], wide: 0.00042, c: -0.17, warm: 0.30, dull: 0.2 };
  const linesOf = (q, fine, grain) => { const jag = x => abs(fract(x).sub(0.5)).mul(4).sub(1), sway = (s, L, from) => dot(jag(vec4(...L.waves).mul(s).add(vec4(0.17, 0.43, 0.71, 0.29).add(from))), vec4(...L.high)), pixel = off => (fine ? max(fine, 2e-5) : max(TSL.fwidth(off), 2e-5)), cover = (off, half) => { const px = pixel(off).toVar(); return clamp(half.sub(abs(off)).div(px).add(0.5), 0, 1).mul(min(half.mul(2).div(px), 1)); };
    const [w0, [k1, w1], [k2, w2]] = VEIN.wide, off = q.x.add(VEIN.past).add(sway(q.y, VEIN, 0)).add(grain.mul(VEIN.frays)).toVar(), gone = q.y.sub(VEIN.leaves).div(VEIN.long).toVar(), half = max(jag(q.y.mul(k1)).mul(w1).add(jag(q.y.mul(k2).add(0.3)).mul(w2)).add(w0), 0.00010);
    return vec2(max(cover(off, half), cover(off.sub(gone.mul(VEIN.long * VEIN.slant)).add(sway(q.y.mul(1.7), VEIN, 0.37).mul(gone).mul(0.5)), max(gone.mul(float(1).sub(gone)), 0).mul(0.0014))), cover(q.y.add(SEAM.past).add(sway(q.x, SEAM, 0.5)).add(grain.mul(VEIN.frays)), jag(q.x.mul(5.9)).mul(0.00018).add(SEAM.wide))); };
  const ofStone = (q, plain = false, fine = null) => { const w = wear.stone, u = q.div(w.size), at = ([k, x, z, much, halved]) => { const t = texture(w.a, u.mul(k).add(vec2(x, z))), s = (halved ? t.bias(halved) : t).rgb; return vec3(s.g.sub(w.mean), s.rb.sub(s.g).div(w.tint)).mul(much); }, all = at(GRAIN.own).add(at(GRAIN.far)).add(plain ? vec3(0) : at(GRAIN.near)).toVar(), of = linesOf(q, fine, all.x).toVar(), with_ = (v, k) => v.add(0.5).add(dot(of, vec2(VEIN[k], SEAM[k])));
    return { c: max(with_(all.x, 'c'), 0.06), d: with_(all.y, 'warm'), dull: with_(all.z, 'dull') }; };

  // ---- the sets
  let jacks = null, shield = null, slabMesh = null, mirror = null; const addSlab = g => { slabMesh = new THREE.Mesh(g, new THREE.MeshBasicNodeMaterial()); scene.add(slabMesh); };
  const maps = {}; await Promise.all(Object.entries(meta.sets).flatMap(([s, o]) => Object.keys(o.light).map(async g => { maps[`${s}-${g}`] = await image(`${D}${s}-${g}.webp`); })).concat(Object.entries(meta.sets).filter(([, o]) => o.paint).map(async ([s]) => { maps[`${s}-paint`] = await image(`${D}${s}-paint.webp`); })));
  // (by: how much of each source there is: its level, unless the oven says how much of that gets there)
  const lightAt = (s, q, by = g => level[g]) => { let e = vec3(0); for (const g of Object.keys(meta.sets[s].light)) { const most = meta.sets[s].light[g].most, k = most / 2 ** meta.log; e = e.add(exp2(texture(maps[`${s}-${g}`], q).rgb.mul(Math.log2(1 + 2 ** meta.log))).sub(1).mul(k).mul(by(g))); } return e; };
  // One material for everything still: what each thing is made of is a row in a small table, read by the number on its points.
  // (A material each was 27 shaders to compile, and seconds of waiting on a first visit.)
  const table = (() => { const N = meta.names.length, d = new Float32Array(N * 3 * 4); meta.names.forEach((n, i) => { const l = meta.looks[n]; d.set([...l.albedo, l.rough], 4 * i); d.set([l.metal ?? 0, n === 'fire' ? 1 : 0, 0, 0], 4 * (N + i)); d.set([...(l.glow ?? [0, 0, 0]), 0], 4 * (2 * N + i)); }); const t = new THREE.DataTexture(d, N, 3, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; })();
  // slow flames in the furnace: soft curls up to half a stop over the rest and under it, rolling up its far wall in one or two seconds (chosen; so many stops, by where on that wall, m)
  const low_ = uniform(0), bright_ = uniform(1), behind = uniform(1), shut_ = uniform(0), plainly = uniform(0);   // (behind: how much brighter the fire itself is than what it throws into the shop, as a share of what it was baked with; plainly, 1: everything grey, for the picture that is taken by source: capture)
  const clock = uniform(0), curls = Fn(([q]) => { const u = vec2(q.x.mul(8), q.y.mul(5).sub(clock.mul(1.1))).toVar(), bend = TSL.mx_noise_float(vec3(u.mul(0.7), clock.mul(0.35))).mul(0.9); return smoothstep(0.02, 0.55, TSL.mx_noise_float(vec3(u.x.add(bend), u.y, clock.mul(0.48)))).mul(0.55).sub(smoothstep(0.1, 0.6, TSL.mx_noise_float(vec3(u.x.mul(0.8).add(7), u.y.mul(0.8), clock.mul(0.29)))).mul(0.45)); });
  // What is as hot as that, as the picture shows it: what is as bright as the fire is held back with the fire (burns, below), what glows dark red is not
  const ember = T => hot(T).mul(level.fire).mul(behind).mul(mix(1, bright_, smoothstep(850, 1000, T)));
  // Looking into it. The scene has a single sheet of fire behind the mouth; but that is a hole through a wall, and behind it is a room. So a look goes on from there: along the side of the hole, as deep as a brick is long, which is a dull orange at its outer edge and nearly as hot as the fire at its inner one; and past that, through
  // the flames, to the far wall. That is hottest where the burner's flame lies against it, over the middle, and less so in its corners and low down, where the glass stands, and a cold draught comes in over the sill
  // (throat: the narrowest place of the hole, as far out as this; wall, deep: how thick the one is, and how far behind it the other; C: that wall as a whole, a stop under the 1150 C that the shop is lit with, or it outshone the glass before it; and so many C more or less here and there: a stop is some fifty. edge: the side of the hole, from its outer edge to its inner one. All chosen, beside the reference photographs furnace/01, 02 and 08)
  const INSIDE = { throat: 0.01, wall: 0.19, deep: 0.62, C: 1100, heart: 40, floor: 55, corner: 45, flame: 75, edge: [1015, 1078] }, chamber = p => {
    const q = atMouth(p).toVar(), way = q.sub(atMouth(cameraPosition)).toVar(), run = way.xy.div(min(way.z, -1e-3)).toVar(), at = z => q.xy.add(run.mul(float(z).sub(q.z))), a = outOf(at(INSIDE.throat)).toVar(), b = outOf(at(INSIDE.throat - INSIDE.wall)).toVar(), mid = at(INSIDE.throat - INSIDE.wall - INSIDE.deep * 0.4).toVar(), far = at(INSIDE.throat - INSIDE.wall - INSIDE.deep).toVar();
    const heart = far.sub(vec2(-0.17, 0.07)).div(vec2(0.16, 0.11)).toVar(), k = low_.mul(0.7).add(0.5), flame = curls(far.mul(0.9)).add(curls(mid.add(vec2(3.1, 1.7)))).mul(0.7), rough = TSL.mx_noise_float(vec3(at(INSIDE.throat - INSIDE.wall * 0.5).mul(24), 2)).toVar();
    const T = flame.mul(INSIDE.flame).add(k.mul(exp(dot(heart, heart).negate()).mul(INSIDE.heart).sub(smoothstep(0.03, -0.09, far.y).mul(INSIDE.floor)).sub(smoothstep(0.20, 0.42, abs(far.x.add(0.10))).mul(INSIDE.corner)))).add(INSIDE.C), side = mix(INSIDE.edge[0], INSIDE.edge[1], clamp(a.negate().div(max(b.sub(a), 1e-3)), 0, 1)).add(rough.mul(35));
    return ember(mix(T, side, smoothstep(-0.003, 0.003, b))); };
  // (of the shut door's line of fire: how wide it is and how hot, and how much less hot at the door's lower corners, where a furnace draws the cold air in, while the flame presses out at its top; how fast it cools on the wall outside of that, C a metre, and farther from the mouth. out: how far before the wall its light comes from; under, beside: how wide a line of fire
  // one would see from under the door, which hangs free of the wall, and from its side, m; reach: over what distance its light is lost. PEEP: where the hole in the door is, from the middle of the sill, and its radius, m. Chosen)
  const LINE = { wide: 0.005, C: 1120, lower: 200, falls: 24000, aside: 1100, out: 0.05, under: 0.13, beside: 0.045, reach: 0.18 }, PEEP = { at: [-0.095, 0.135], r: 0.014 };
  // (how hot the wall is, so far outside of the hole: as hot as its edge there, still red for the breadth of some fingers, and black past a hand's; a little more here and less there, from one centimetre to the next: in larger patches the glow bulges, and out of focus the round mouth has corners again. Chosen)
  const warm = (off, p) => exp(off.div(-0.07)).mul(465).add(500).sub(TSL.mx_noise_float(p.mul(90)).mul(18));
  let top_ = null; const later = [], still = s => {
    const m = new THREE.MeshBasicNodeMaterial();
    later.push(() => { m.colorNode = Fn(() => {
      const id = int(varying(attribute('look', 'vec4').w.mul(127)).add(0.5)), A = textureLoad(table, ivec2(id, int(0))).toVar(), B = textureLoad(table, ivec2(id, int(1))).toVar();
      const n = normalize(normalWorld).toVar(), p = positionWorld, v = normalize(cameraPosition.sub(p)).toVar(), base = A.rgb.toVar(), metal = B.x, rough = A.w.toVar(), bare = float(0).toVar();
      // what use has done to it: soot, rust, old whitewash (painted beforehand, scripts/lib/paint.mjs)
      if (meta.sets[s].paint) { const q = texture(maps[`${s}-paint`], attribute('uv1', 'vec2')).rgb.toVar(); base.mulAssign(q.mul(q).mul(meta.sets[s].paint)); }
      // the marver: bright where it is rolled on, blue-grey scale elsewhere, straw and blue where hot glass has sat
      if (s === 'near') If(id.equal(int(meta.names.indexOf('marver'))).and(n.y.greaterThan(0.9)), () => { const w = worn('steel', p.xz), used = smoothstep(0.62, 0.12, length(p.xz.sub(vec2(0.34, 0.12)).mul(vec2(0.75, 1)))).mul(0.5), polish = clamp(w.c.add(used.mul(0.35)), 0, 1).toVar(), t = w.d.sub(0.5).mul(2);
        n.assign(normalize(vec3(w.slope.x.negate(), 1, w.slope.y.negate()))); rough.assign(mix(0.52, 0.2, smoothstep(0.2, 0.95, polish)).add(max(t, 0).mul(0.16))); bare.assign(smoothstep(0.25, 0.95, polish).mul(0.65)); base.mulAssign(mix(0.42, 1.35, smoothstep(0.1, 0.9, polish))); base.mulAssign(mix(vec3(1), select(t.greaterThan(0), vec3(0.62, 0.74, 1.02), vec3(1.16, 0.95, 0.68)), min(abs(t).mul(1.5), 0.75))); });
      base.assign(mix(base, vec3(dot(base, vec3(0.3, 0.6, 0.1))), plainly));
      const e = lightAt(s, attribute('uv1', 'vec2')).toVar();
      // the steel under the stone was baked in the dark: with the stone put away its light is carried in from the steel round about
      if (s === 'near') { const r = length(p.xz).toVar(), OUT = 0.53; If(stoneOut.lessThan(0.5).and(id.equal(int(meta.names.indexOf('marver')))).and(normalWorld.y.greaterThan(0.9)).and(r.lessThan(OUT)), () => { const sum = vec4(0).toVar(); for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2, x = Math.cos(a) * OUT, z = Math.sin(a) * OUT, d = p.xz.sub(vec2(x, z)); sum.addAssign(vec4(lightAt(s, vec2(...top_.map(k => k[0] * x + k[1] * z + k[2]))), 1).div(dot(d, d).add(0.004))); } e.assign(mix(sum.rgb.div(sum.a), e, smoothstep(OUT - 0.06, OUT, r))); }); }
      e.addAssign(glowOn({ point: p, normal: n })); if (s === 'near') If(workLevel.greaterThan(0), () => { e.addAssign(workOn({ p, n })); });
      const past = vec3(1).toVar(); If(sunUp(), () => { if (s === 'near') past.assign(sunPast(p)); e.addAssign(sunOn({ p, n }).mul(past)); });
      const c = base.mul(float(1).sub(metal.mul(0.9))).mul(e).div(Math.PI).toVar();
      // shine: the sources themselves, kept to what light reaches here at all
      // (where a surface turns within a pixel, as on a rounded edge, it counts as rougher: the glint spreads instead of breaking into beads)
      const nx = TSL.dFdx(n), ny = TSL.dFdy(n), bent = min(dot(nx, nx).add(dot(ny, ny)).mul(0.5), 0.18), even = pow(pow(max(rough, 0.15), 4).add(bent), 0.25);
      const reach = smoothstep(0, 1, dot(e, vec3(0.33)).div(3)); c.addAssign(shine({ p, n, v, rough: even, f0: mix(vec3(0.04), min(base.mul(2.2), 0.9), metal), bare: s === 'near' ? bare : null }).mul(reach));
      If(sunUp(), () => { c.addAssign(sunShine({ p, n, v, rough: even, f0: mix(vec3(0.04), min(base.mul(2.2), 0.9), metal) }).mul(past)); });
      if (s === 'near') If(id.equal(int(meta.names.indexOf('marver'))).and(normalWorld.y.greaterThan(0.9)), () => { c.mulAssign(float(1).sub(touching(p))); });
      c.addAssign(textureLoad(table, ivec2(id, int(2))).rgb.mul(level.back ?? 1));   // (what gives light of itself: the bulb, the figures on the furnace)
      if (s === 'mid') {
        // The furnace's face: the refractory round the mouth is hot enough to glow for a hand's breadth, orange at its worn edge, then red, then sooty. (What stands before it is its door)
        If(id.equal(nameOf('refractory')), () => { const q = atMouth(p).toVar(), off = max(outOf(q), 0).toVar(), T = warm(off, p);
          c.mulAssign(mix(0.42, 1, exp2(off.mul(-14))).mul(TSL.mx_noise_float(p.mul(vec3(9, 5, 9))).mul(0.35).add(0.95))); If(q.z.lessThan(0.08), () => { c.addAssign(ember(T)); });
          // (its door is shut: it hangs a finger's breadth before the wall, and what burns in there presses out round it, a line of fire, here thicker and there thinner, brightest beside the mouth and over it, and red on the wall for a finger's breadth more; and one looks in at its peephole)
          If(shut_.greaterThan(0.5), () => { const out = max(max(abs(q.x).sub(DOOR.half), q.y.sub(DOOR.high)), float(DOOR.low).sub(q.y)).toVar(), gap = TSL.mx_noise_float(vec3(q.x.mul(9), q.y.mul(9), 5)).toVar(), wide = max(gap.mul(1.3).add(TSL.mx_noise_float(vec3(q.x.mul(41), q.y.mul(41), 9)).mul(0.5)).add(1).sub(q.x.mul(1.2)), 0.15).mul(LINE.wide).toVar(), eye_ = length(q.xy.sub(vec2(...PEEP.at))).sub(PEEP.r).toVar();
            If(q.z.lessThan(0.08), () => { c.addAssign(ember(float(LINE.C).sub(smoothstep(0.14, -0.03, q.y).mul(LINE.lower)).sub(max(out.sub(wide), 0).mul(LINE.falls)).sub(max(off.sub(0.10), 0).mul(LINE.aside)).add(gap.mul(60)).add(curls(q.xy.mul(1.7)).mul(40)))); c.addAssign(base.mul(vec3(...mean.fire.radiance)).mul(level.fire).mul(behind).mul(bright_).mul(wide.div(max(out, 0).add(0.008).mul(Math.PI))).mul(exp(max(out, 0).div(-0.030)))); })
              .Else(() => { c.assign(mix(c.add(ember(float(900).sub(eye_.mul(60000)))), ember(curls(q.xy).mul(45).add(1150)), smoothstep(0.001, -0.001, eye_))); }); }); });
        // (and its light falls on what is near: most on the iron shelf under it, which keeps it off all that is lower down, and on the iron and the bricks at its sides the less the farther they are from its edge)
        If(shut_.greaterThan(0.5), () => { const q = atMouth(p).toVar(), above = step(-0.108, q.y), to = vec3(clamp(q.x, -DOOR.half, DOOR.half), clamp(q.y, DOOR.low, DOOR.high), LINE.out).sub(q).toVar(), far = max(length(to), 0.03).toVar(), faces = n.x.mul(to.x.mul(MOUTH.c).add(to.z.mul(MOUTH.s))).add(n.y.mul(to.y)).add(n.z.mul(to.z.mul(MOUTH.c).sub(to.x.mul(MOUTH.s)))).div(far);
          c.addAssign(mix(base, vec3(0.3), metal).mul(vec3(...mean.fire.radiance)).mul(level.fire).mul(behind).mul(bright_).mul(max(faces, 0)).mul(exp(far.div(-LINE.reach)).div(far).mul(0.5)).mul(mix(LINE.beside, smoothstep(DOOR.half + 0.06, 0.08, abs(q.x)).mul(LINE.under), smoothstep(DOOR.low + 0.01, DOOR.low - 0.03, q.y))).mul(TSL.mx_noise_float(vec3(q.x.mul(17), q.z.mul(9), 3)).mul(0.5).add(1)).mul(above)); });
        // the hearth goes on into it, past where the baked light begins: there it lies in the fire's own light, and is itself as hot as the wall beside it
        If(id.equal(nameOf('glazedbrick')), () => { const q = atMouth(p).toVar(), aside = max(abs(q.x).sub(MOUTH.half), 0).toVar(); c.addAssign(ember(float(1068).sub(q.z.add(0.18).mul(1400)).sub(aside.mul(2600)).sub(max(q.y.negate().sub(0.004), 0).mul(6000)))); c.addAssign(base.mul(vec3(...mean.fire.radiance)).mul(level.fire).mul(behind).mul(smoothstep(0.006, -0.010, q.z)).mul(mix(0.5, 0.9, smoothstep(0, -0.18, q.z))).mul(smoothstep(0.02, 0, aside))); });
      }
      If(sunUp(), () => { c.addAssign(airTo(p)); });
      // (The mouth's edge was baked worn, in so few points that its arch has corners, and out of focus those are all that one sees of it: so it is drawn anew here, round, and worn as smoothly as fire wears it. What of the baked wall stands in the way of a look through that is not there; and a look past it, through the baked hole, ends on the wall, as hot as at the very edge)
      if (s === 'mid') { const fire = B.y.greaterThan(0.5).toVar(); If(fire.or(id.equal(nameOf('refractory')).and(shut_.lessThan(0.5)).and(atMouth(p).z.lessThan(0.08))), () => { const past_ = pastLip(p).toVar(), hole = fire.or(atMouth(p).z.lessThan(LIP[0][0] - 0.003)).toVar();
        If(hole.or(past_.lessThan(0.001)), () => { c.assign(mix(chamber(p), select(hole, ember(warm(max(past_, 0), p)), c), smoothstep(-0.001, 0.001, past_))); }); }); }
      return c;
    })(); });
    return m;
  };
  // The oven and its door: the same table and light maps; but how much of each source there is depends on the door, which was baked shut and goes up, and the wires' light goes with their heat
  // (of what a source sends in, two thirds come straight, and are cut off by the door's edge; the rest goes round in there, and grows with the gap: STRAIGHT; chosen)
  const STRAIGHT = 0.65;
  const nameOf = k => int(meta.names.indexOf(k)), SOFT = { window: 0.20, fire: 0.05, back: 0.25 }, seamed = (x, each, from) => abs(fract(x.sub(from).div(each).add(0.5)).sub(0.5)).mul(each);
  const ofOven = s => {
    const m = new THREE.MeshBasicNodeMaterial();
    later.push(() => { m.colorNode = Fn(() => {
      const id = int(varying(attribute('look', 'vec4').w.mul(127)).add(0.5)), A = textureLoad(table, ivec2(id, int(0))).toVar(), B = textureLoad(table, ivec2(id, int(1))).toVar();
      const n = normalize(normalWorld).toVar(), p = positionWorld, v = normalize(cameraPosition.sub(p)).toVar(), base = A.rgb.toVar(), metal = B.x, rough = A.w.toVar(), q1 = attribute('uv1', 'vec2');
      if (meta.sets[s].paint) { const q = texture(maps[`${s}-paint`], q1).rgb.toVar(); base.mulAssign(q.mul(q).mul(meta.sets[s].paint)); }
      const inside = smoothstep(KF - 0.004, KF + 0.012, p.z), e = vec3(0).toVar();
      if (s === 'kiln') {
        // (an eye behind the back wall, as only a film's can be, looks through that: nor does it see the grooves in it from the side; but the pad goes on toward it, `lengthened`, or on a tall screen one would see out under it)
        { const back = KF + meta.kiln.deep, behind = cameraPosition.z.greaterThan(back), ofPad = id.equal(nameOf('pad')); TSL.Discard(select(behind, p.z.greaterThan(back - 0.0015).and(ofPad.not()), p.z.greaterThan(back).and(ofPad))); }
        // Soft firebrick, three inches high and nine long, a groove along the middle of each course; laid dry, so its joints are dark lines a millimetre wide, here open and there closed by dust. No two bricks are quite one colour, and all are full of holes
        If(id.equal(nameOf('softbrick')), () => { const flat = abs(n.y).greaterThan(0.7), y0 = meta.kiln.rows[0] - 0.040, row = floor(p.y.sub(y0).div(0.080)).toVar(), lie = select(abs(n.x).greaterThan(abs(n.z)), p.z.add(0.031), p.x).toVar(), odd = fract(row.mul(0.5)).mul(2).toVar();
          const d1 = select(flat, seamed(p.z, 0.114, KF), seamed(p.y, 0.080, y0)).toVar(), d2 = select(flat, seamed(p.x, 0.230, 0.115), seamed(lie.add(odd.mul(0.115)), 0.230, 0.02)).toVar(), px = length(TSL.fwidth(p)).mul(0.6).add(1e-5).toVar(), wide = float(0.0011), tight = smoothstep(-0.55, 0.35, TSL.mx_noise_float(p.mul(vec3(23, 29, 23)))).toVar(), line = d => smoothstep(wide.add(px).add(0.0004), wide.sub(px).sub(0.0004), d).mul(min(wide.div(px), 1)).mul(tight.mul(0.38).add(0.14));
          const which = select(flat, floor(p.z.sub(KF).div(0.114).add(0.5)).mul(7.1).add(floor(p.x.sub(0.115).div(0.230).add(0.5)).mul(3.7)).add(40), row.mul(5.3).add(floor(lie.add(odd.mul(0.115)).sub(0.02).div(0.230).add(0.5)).mul(11.9))), tone = fract(sin(which.mul(12.9898)).mul(43758.5453));
          const deep = max(max(abs(p.x.sub(meta.kiln.x)).sub(meta.kiln.half), p.z.sub(KF + meta.kiln.deep)), 0), holes = smoothstep(0.35, 0.75, TSL.mx_noise_float(p.mul(610))).mul(smoothstep(0.0016, 0.0004, px));
          base.mulAssign(float(1).sub(max(line(d1), line(d2)).mul(smoothstep(0.002, 0, deep)))); base.mulAssign(tone.mul(0.16).add(0.92)); base.mulAssign(mix(vec3(1), vec3(1.03, 0.98, 0.90), fract(tone.mul(7.3)))); base.mulAssign(float(1).sub(holes.mul(0.30))); });
        // (the pad: matted white fibre, that low light brings out; and what stands on it, or comes down to it: the bowl keeps off some of all light that goes round, and what the sun sends through it lies there as it does on the stone)
        const felt = id.equal(nameOf('pad')).and(n.y.greaterThan(0.5)).toVar(), kept = vec3(1).toVar();
        If(felt, () => { const px = length(TSL.fwidth(p)).add(1e-5).toVar(), keep = each => clamp(float(1.5).sub(px.div(each).mul(1.6)), 0, 1), q = p.xz, tuft = TSL.mx_noise_vec3(vec3(q.x.mul(190), 1, q.y.mul(190))).mul(keep(0.005)), hair = TSL.mx_noise_vec3(vec3(q.x.mul(900).add(q.y.mul(300)), 4, q.y.mul(760).sub(q.x.mul(260)))).mul(keep(0.0012)).toVar();
          n.assign(normalize(n.add(vec3(tuft.x.mul(0.020).add(hair.x.mul(0.035)), 0, tuft.z.mul(0.020).add(hair.z.mul(0.035)))))); base.mulAssign(hair.y.mul(0.09).add(tuft.y.mul(0.05)).add(1)); if (onPad) kept.assign(onPad.round(p)); });
        // (outside it the wires' light goes with the door)
        const wide = smoothstep(0.02, 0.8, oven.open);
        e.assign(lightAt(s, q1, g => (g === 'coils' ? oven.level.mul(mix(wide, 1, inside)) : level[g].mul(mix(oven.past(p, normalize(vec3(...mean[g].at).sub(p)), SOFT[g]), oven.open, inside.mul(1 - STRAIGHT))))).add(oven.beside(p)).add(oven.lamps(p, n).mul(Math.PI)).add(oven.sunRound.mul(inside)).add(ambient.mul(Math.PI * 0.5).mul(float(1).sub(inside)).mul(mix(1, wide, smoothstep(KF, KF + 0.0006, p.z)))).mul(kept));
        If(sunUp(), () => { const left = vec3(1).toVar(); If(felt, () => { if (sunLeft) left.assign(sunLeft(sunDown(p), 0).mul(onPad ? onPad.sun(p) : 1)); }); e.addAssign(sunOn({ p, n }).mul(oven.lets(p, sun.way, HALF)).mul(left)); e.addAssign(oven.fromSun(p, n).mul(inside).mul(kept)); });
        If(workLevel.greaterThan(0), () => { e.addAssign(workOn({ p, n, shade: false }).mul(workSpill).mul(oven.lets(p, normalize(workAt.sub(p)), 0.15)).mul(kept)); });
      } else {
        // The door, and what balances it. Its steel was lit as it hung shut, and goes up in much the same light. Its lining sees the wires, and what comes in under it and goes round in there, as far as it is before the mouth: over that it looks at brick a finger's breadth away; and nothing straight from outside, for it lies deep behind the rim of its steel (packed: its packing, and the rope round that). (What of its chains is over the shaft has run over that)
        TSL.Discard(id.equal(nameOf('chain')).or(id.equal(nameOf('weight'))).and(p.y.greaterThan(meta.kiln.rails.shaft)));
        const lining = smoothstep(0.2, 0.6, n.z).toVar(), packed = step(KF - meta.kiln.door.off - 0.0125, p.z).toVar(), before = smoothstep(meta.kiln.roof + 0.010, meta.kiln.roof - 0.030, p.y).toVar(), lumps = TSL.mx_noise_vec3(p.sub(vec3(0, oven.edge, 0)).mul(240)).toVar();
        n.assign(normalize(n.add(lumps.mul(lining.mul(0.10))))); base.mulAssign(lumps.y.mul(lining).mul(0.10).add(1));
        e.assign(lightAt(s, q1, g => (g === 'coils' ? oven.level.mul(before) : level[g].mul(float(1).sub(packed)))).add(oven.sunRound.add(oven.restRound).mul(lining).mul(before)));
        If(sunUp(), () => { e.addAssign(sunOn({ p, n }).mul(float(1).sub(packed))); e.addAssign(oven.fromSun(p, n).mul(lining).mul(before)); }); If(workLevel.greaterThan(0), () => { e.addAssign(workOn({ p, n, shade: false }).mul(workSpill).mul(float(1).sub(max(lining, packed)))); });
      }
      const c = base.mul(float(1).sub(metal.mul(0.9))).mul(e).div(Math.PI).toVar(), f0 = mix(vec3(0.04), min(base.mul(2.2), 0.9), metal).toVar();
      const nx = TSL.dFdx(n), ny = TSL.dFdy(n), bent = min(dot(nx, nx).add(dot(ny, ny)).mul(0.5), 0.18), even = pow(pow(max(rough, 0.15), 4).add(bent), 0.25);
      If(rough.lessThan(0.7), () => { c.addAssign(shine({ p, n, v, rough: even, f0 }).mul(smoothstep(0, 1, dot(e, vec3(0.33)).div(3)))); If(sunUp(), () => { c.addAssign(sunShine({ p, n, v, rough: even, f0 }).mul(s === 'kiln' ? oven.lets(p, sun.way, HALF) : 1)); }); });
      If(sunUp(), () => { c.addAssign(airTo(p)); });
      return c;
    })(); });
    return m;
  };
  // (the oven's pad, drawn on from the last row of points before its far edge by a third of a metre, as evenly lit as it is there)
  const lengthened = (g, o, by = 0.36) => {
    const d = o.draws.find(d => d.mat === 'pad'), I = g.index.array, { position: P, normal: N, uv: V, uv1: U } = g.attributes, all = new Set(I.subarray(d.start, d.start + d.count)), end = Math.max(...[...all].map(v => P.getZ(v))), row = [...all].filter(v => N.getY(v) > 0.8 && P.getZ(v) < end - 0.0090 && P.getZ(v) > end - 0.0160).sort((a, b) => P.getX(a) - P.getX(b)).filter((v, i, r) => !i || P.getX(v) - P.getX(r[i - 1]) > 0.002);
    if (row.length < 40) throw new Error(`shop: the oven's pad has ${row.length} points along its far edge`); const n = o.points, m = row.length, out = new THREE.BufferGeometry(), grown = (a, T, k, of) => { const q = new T((n + 2 * m) * k); q.set(a.array); row.forEach((v, i) => { for (const [j, far] of [[n + i, 0], [n + m + i, by]]) for (let c = 0; c < k; c++) q[j * k + c] = of(a.array[v * k + c], c, far); }); return new THREE.BufferAttribute(q, k, a.normalized); }, keep = q => q;
    out.setAttribute('position', grown(P, Float32Array, 3, (q, c, far) => (c === 2 ? q + far : q))); out.setAttribute('normal', grown(N, Int8Array, 4, (q, c) => [0, 127, 0, q][c])); out.setAttribute('uv', grown(V, Float32Array, 2, keep)); out.setAttribute('uv1', grown(U, Uint16Array, 2, keep));
    const more = []; for (let i = 0; i + 1 < m; i++) { const [a, b, c, e] = [n + i, n + i + 1, n + m + i, n + m + i + 1]; more.push(a, c, b, b, c, e); } const J = new Uint32Array(o.indices + more.length); J.set(I); J.set(more, o.indices); out.setIndex(new THREE.BufferAttribute(J, 1)); out.setAttribute('look', out.attributes.normal); return out; };
  const OWN = {}; for (const [s, o] of Object.entries(meta.sets)) {
    const b = await unzip(`${D}${s}.pack`), n = o.points; let at = 0; const take = (T, k) => { const a = new T(b, at, k); at += k * T.BYTES_PER_ELEMENT; return a; };
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(take(Float32Array, n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(take(Int8Array, n * 4), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(take(Float32Array, n * 2), 2)); g.setAttribute('uv1', new THREE.BufferAttribute(take(Uint16Array, n * 2), 2, true)); g.setIndex(new THREE.BufferAttribute(take(Uint32Array, o.indices), 1));
    g.setAttribute('look', g.attributes.normal); const top = o.draws.find(d => d.mat === 'slab');   // (the slab has a shader of its own: the bowl's light plays on it)
    if (top) { const h = g.clone(); h.setDrawRange(top.start, top.count); addSlab(h); g.addGroup(0, top.start, 0); g.addGroup(top.start + top.count, o.indices - top.start - top.count, 0); }
    if (s === 'near') { const d = o.draws.find(d => d.mat === 'marver'), P = g.attributes.position, U = g.attributes.uv1, I = g.index.array; let best = 0; for (let i = d.start; i < d.start + d.count; i += 3) { const [A, B, C] = [0, 1, 2].map(k => { const v = I[i + k]; return [P.getX(v), P.getZ(v), U.getX(v), U.getY(v), P.getY(v)]; }), x1 = B[0] - A[0], z1 = B[1] - A[1], x2 = C[0] - A[0], z2 = C[1] - A[1], D_ = x1 * z2 - x2 * z1; if (Math.abs(A[4] - B[4]) + Math.abs(A[4] - C[4]) > 1e-4 || A[4] < -0.03 || Math.abs(D_) <= best) continue; best = Math.abs(D_); top_ = [2, 3].map(k => { const u1 = B[k] - A[k], u2 = C[k] - A[k], x = (u1 * z2 - u2 * z1) / D_, z = (x1 * u2 - x2 * u1) / D_; return [x, z, A[k] - x * A[0] - z * A[1]]; }); } if (!best) throw new Error('shop: the steel has no level top'); }
    if (s === 'mid') slides = doorOf(g, o);
    if (s === 'kiln' || s === 'door') { const mesh = new THREE.Mesh(s === 'kiln' ? lengthened(g, o) : g, ofOven(s)); mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; scene.add(mesh); OWN[s] = mesh; if (s === 'door') { // (its weight goes down as it goes up: a mesh of its own)
      const w = o.draws.find(d => d.mat === 'weight'), h = g.clone(), sinks = new THREE.Mesh(h, mesh.material); h.setDrawRange(w.start, w.count); g.addGroup(0, w.start, 0); g.addGroup(w.start + w.count, o.indices - w.start - w.count, 0); mesh.material = [mesh.material]; mesh.matrix = oven.raised; sinks.matrix = oven.sunk; sinks.matrixAutoUpdate = false; sinks.frustumCulled = false; scene.add(sinks); OWN.weight = sinks; }
      continue; }
    const mat = still(s), mesh = new THREE.Mesh(g, top ? [mat] : mat); mesh.matrixAutoUpdate = false; scene.add(mesh);
    // the jacks lie on the table, and a steel screen stands beside the furnace's mouth, as meshes of their own, so that they can be put away
    const apart = { near: 'toolsteel', mid: 'screen' }[s], left = o.draws.find(d => d.mat === apart); if (left) { const h = g.clone(); h.clearGroups(); h.setDrawRange(left.start, left.count); const own = new THREE.Mesh(h, mat); own.matrixAutoUpdate = false; scene.add(own); if (s === 'near') jacks = own; else shield = own; g.clearGroups(); mesh.material = [mat]; const cuts = [top, left].filter(Boolean).sort((a, b) => a.start - b.start); let from = 0; for (const c of [...cuts, { start: o.indices, count: 0 }]) { if (c.start > from) g.addGroup(from, c.start - from, 0); from = c.start + c.count; } }
  }
  // the sources themselves. The evening outside keeps the mean the light was baked with: paler and warmer low down, deeper above. (pane: every pane between its bars lets through a little more or less, 7 % at most, chosen)
  const W = mean.window, lo = Math.min(...meta.lights.filter(l => l.group === 'window').map(l => l.corner[1])), hi = Math.max(...meta.lights.filter(l => l.group === 'window').map(l => l.corner[1] + l.v[1]));
  // (skyAt: the sky by itself, h of the way up the window, 0 to 1, and so much over the hills' line, a tangent. In the morning it is palest along the hills, all but white to an eye that is set for the sunlit stone, and bluer and darker some degrees above them; glow: how much so; chosen, beside photographs of glass before a window)
  // (sets: whether the sun has just gone down there, 0 to 1, for a bowl of warm glass (offers.js). Then it is orange along the hills, rose above them, and higher up the evening's own blue. SETS: by how much in each colour, low down and high up, beside what the window's light is in the mean; over: the tangent in which it goes from the one to the other; chosen, beside photographs)
  const ROOFS = 0.34, outside = uniform(ROOFS), glow = uniform(0), sets = uniform(0), SETS = { low: [2.4, 1.3, 0.58], high: [0.45, 0.68, 1.25], over: 0.13 }, HILLS = -0.052, skyAt = (h, over) => vec3(...W.radiance).mul(mix(vec3(1.55, 1.2, 0.86), vec3(0.62, 0.84, 1.08), pow(h, 0.62))).mul(mix(vec3(1), mix(vec3(1.70, 1.62, 1.55), vec3(0.80, 0.84, 0.94), float(1).sub(exp(max(over, 0).div(-0.075)))), glow)).mul(mix(vec3(1), mix(vec3(...SETS.high), vec3(...SETS.low), exp(max(over, 0).div(-SETS.over))), sets));
  const evening = p => { const h = clamp(p.y.sub(lo).div(hi - lo), 0, 1), of = (x, g) => floor(x.sub(g.from - (g.step - g.wide) / 2).div(g.step)), pane = of(p.x, PANES.x).mul(12.9898).add(of(p.y, PANES.y).mul(78.233)).sin().mul(43758.5453).fract(); const away = p.sub(cameraPosition).toVar(), az = away.x.div(away.z.negate()), up_ = away.y.div(away.z.negate()), line = TSL.mx_noise_float(vec2(az.mul(7), 3.1)).mul(0.018).add(TSL.mx_noise_float(vec2(az.mul(23), 8.7)).mul(0.008)).add(HILLS), roofs = smoothstep(line.add(0.012), line.sub(0.006), up_),
      // (nearer than those hills, on the slope below: a wood, and under it the roofs of the place. What lies between is haze, which gathers in the valley: there the hill is paler again)
      wood = TSL.mx_noise_float(vec2(az.mul(9), 21.3)).mul(0.020).add(TSL.mx_noise_float(vec2(az.mul(37), 5.5)).mul(0.010)).add(TSL.mx_noise_float(vec2(az.mul(105), 2.2)).mul(0.005)).add(HILLS - 0.045), house = az.mul(15).add(0.35), which = hash(floor(house).add(97)), aside = abs(fract(house).sub(0.5)),
      ridge = which.mul(0.034).sub(aside.mul(hash(floor(house).add(41)).mul(0.05))).add(HILLS - 0.098), trees = smoothstep(wood.add(0.004), wood.sub(0.004), up_), town = smoothstep(ridge.add(0.002), ridge.sub(0.002), up_),
      below = mix(mix(vec3(outside.mul(smoothstep(0, 0.05, line.sub(up_)).mul(0.45).add(1))), vec3(0.44, 0.42, 0.33).mul(outside), trees), vec3(1.05, 1, 0.86).mul(outside).mul(which.mul(0.22).add(0.20)), town), grime = TSL.mx_noise_float(vec2(p.x, p.y).mul(3.1)).mul(0.06).add(TSL.mx_noise_float(vec2(p.x.mul(11), p.y.mul(2.3))).mul(0.05)).add(0.97);
    const off = length(normalize(away).sub(sun.way)).toVar(), round = exp(off.div(-0.055)).mul(7).add(exp(off.div(-0.20)).mul(2.2)).mul(glow).mul(sunUp().select(1, 0)).add(1);   // (round the low sun the air itself shines, white, for a hand's breadth at arm's length and faintly for three; chosen)
    return skyAt(h, up_.sub(line)).mul(round).mul(mix(vec3(1), below, roofs)).mul(grime).mul(pane.mul(0.14).add(0.93)); };
  // the strip light and the room's tube. In the glass the strip is met exactly, not in the picture of the shop, whose texels would show in
  // so sharp a glint
  const panelOf = g => { const { corner: c, u, v, radiance } = meta.lights.find(l => l.group === g), a = Math.hypot(...u), b = Math.hypot(...v); return { at: c.map((x, k) => x + u[k] / 2 + v[k] / 2), u: u.map(x => x / a), v: v.map(x => x / b), a, b, radiance }; };
  const lampSeen = Object.fromEntries(['lamp', 'room'].map(g => { const L = panelOf(g), m = new THREE.Mesh(new THREE.PlaneGeometry(L.a, L.b), new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide })); // (the ceiling's tube is brightest along its middle and fades to its ends, with as much light in all: a plain rectangle mirrored in the bowl looked cut out)
    const q = uv().sub(0.5).mul(2), x = float(1).sub(q.x.mul(q.x)), y = float(1).sub(q.y.mul(q.y)); m.material.colorNode = vec3(...L.radiance).mul(level[g]).mul(g === 'room' ? x.mul(x).mul(y).mul(2.81) : 1); m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...L.u), new THREE.Vector3(...L.v), new THREE.Vector3(...L.u).cross(new THREE.Vector3(...L.v)))); m.position.set(...L.at); scene.add(m); return [g, m]; }));
  const STRIP = panelOf('lamp'), stripFace = new THREE.Vector3(...STRIP.u).cross(new THREE.Vector3(...STRIP.v));
  // Seen in the glass it is a spindle: brightest along its middle, narrowing and fading to nothing at its ends, so its reflections are streaks that thin
  // away; as much light in all as the even panel the shop was lit with. `along`: n places on it, each worth the same light (-1 to 1; `shift`, in
  // places, for a second set between them)
  const narrow = x => Math.sqrt(Math.max(1 - x * x, 0)), glows_ = x => narrow(x) * Math.max(1 - x * x, 0), WHOLE = 0.589 * 0.8, along = (n, shift = 0) => { const N = 400, c = [0]; for (let i = 0; i < N; i++) c.push(c[i] + glows_((i + 0.5) / N * 2 - 1)); return Array.from({ length: n }, (_, k) => { const x = (k + 0.5 + shift) / n * c[N]; let i = 0; while (c[i + 1] < x) i++; return ((i + (x - c[i]) / (c[i + 1] - c[i])) / N) * 2 - 1; }); };
  const lampPoints = shift => along(14, shift).map((x, i) => STRIP.at.map((c, k) => c + STRIP.u[k] * x * STRIP.a / 2 + STRIP.v[k] * (i % 2 ? 0.25 : -0.25) * STRIP.b));
  const strip = ({ o, d, spread }) => { // how bright a ray that has left the glass finds it, as a share of the panel's own brightness
    const n = vec3(stripFace), toward = dot(d, n).negate().toVar(), t = dot(vec3(...STRIP.at).sub(o), n).negate().div(max(toward, 1e-4)).toVar(), h = o.add(d.mul(t)).sub(vec3(...STRIP.at)).toVar();
    const x = abs(dot(h, vec3(...STRIP.u)).div(STRIP.a / 2)).toVar(), y = abs(dot(h, vec3(...STRIP.v)).div(STRIP.b / 2)).toVar(), soft = max(spread.mul(t).mul(0.6), 4e-4).toVar(), sx = soft.div(STRIP.a / 2).toVar(), sy = soft.div(STRIP.b / 2).toVar();
    // (a ray grown wider than the strip sees a share of it, spread over its own width)
    const u = x.div(max(sx, 1)).min(1).toVar(), wide = max(sqrt(max(float(1).sub(u.mul(u)), 0)), 0.02).toVar(), v = y.div(wide).toVar(), sv = sy.div(wide).toVar();
    return smoothstep(sx.add(1), max(float(1).sub(sx), 0), x).mul(float(1).sub(u.mul(u))).mul(smoothstep(sv.add(1), max(float(1).sub(sv), 0), v)).mul(float(1).sub(min(v.mul(v), 1).mul(0.6).mul(step(sv, 1)))).mul(min(float(1).div(sx), 1)).mul(min(float(1).div(sv), 1)).div(WHOLE).mul(beam(mean.lamp, toward)).mul(step(1e-3, toward)).mul(step(0, t));
  };
  for (const l of meta.lights) { if (l.group !== 'window') continue; const q = new THREE.BufferGeometry(), c = l.corner, a = c.map((x, k) => x + l.u[k]), d = a.map((x, k) => x + l.v[k]), e = c.map((x, k) => x + l.v[k]); q.setAttribute('position', new THREE.BufferAttribute(new Float32Array([...c, ...a, ...d, ...c, ...d, ...e]), 3)); const m = new THREE.MeshBasicNodeMaterial(); m.colorNode = l.group === 'window' ? Fn(() => { const c = evening(positionWorld).mul(level.window).toVar(); If(sunUp(), () => { const off = normalize(positionWorld.sub(cameraPosition)).sub(sun.way), w2 = HALF * HALF; c.addAssign(min(sun.lux.div(w2 * Math.PI), 4e4).mul(exp(dot(off, off).div(w2).negate()))); c.addAssign(airTo(positionWorld)); }); return c; })() : vec3(...l.radiance).mul(level[l.group]); scene.add(new THREE.Mesh(q, m)); }

  // what stands on its sill (ware.js)
  { const L = meta.lights.filter(l => l.group === 'window'), z = L[0].corner[2]; createWare({ scene, sill: [lo - 0.018, z + 0.32], panes: z, lamps: [[[0.80, 1.29, -1.02], 0.17], [[3.08, 1.27, -2.26], 0.13]], lit: level.back.x, low: lo, high: hi, sun, plainly, room: [0.35, 0.30, 0.28],
      sky: q => { const bar = (x, g) => { const f = x.sub(g.from - (g.step - g.wide) / 2).div(g.step).fract().mul(g.step), e = (g.step - g.wide) / 2; return smoothstep(e, e + 0.012, f).mul(smoothstep(g.step - e, g.step - e - 0.012, f)); }; return evening(q).mul(level.window).mul(bar(q.x, PANES.x).mul(bar(q.y, PANES.y)).mul(0.94).add(0.06)); } }); }

  // ---- the slab: straight light, bent by the bowl, and the rest, only dimmed by it
  // (all in one texture, a band for each: straight and rest of every source)
  const S = meta.slab, bands = 2 * S.groups.length, all = new THREE.DataTexture(new Uint16Array(await unzip(D + 'slab.pack')), S.W, S.H * bands, THREE.RGBAFormat, THREE.HalfFloatType); all.magFilter = all.minFilter = THREE.LinearFilter; all.needsUpdate = true;
  const band = (k, q) => texture(all, vec2(q.x, clamp(q.y, 0.5 / S.H, 1 - 0.5 / S.H).add(k).div(bands))).level(0).rgb;
  const slabLight = (p, caustics, shade) => { const q = vec2(p.x.sub(S.at[0]).div(S.w).add(0.5), p.z.sub(S.at[1]).div(S.d).add(0.5)).toVar(), dim = shade ? shade(p).toVar() : float(1); let e = vec3(0); S.groups.forEach((g, k) => { e = e.add(band(2 * k, q).mul(caustics && g !== 'room' ? caustics(g, p) : 1).add(band(2 * k + 1, q).mul(dim)).mul(level[g])); }); return e; };
  const spin = uniform(0);

  // ---- What the stone mirrors. Honed, it is ground flat but for scratches finer than a hair and for its holes: `flat` of it is flat, the sides of its scratches lean by some `lean` (GGX's alpha), and they are `rough` deep (micrometres, rms). Of what comes in, glassy stone of index `n` throws a twentieth back where one
  // looks down on it, a sixth at 21 degrees over its level and nearly half at 8 (Fresnel); so high up one sees nothing of that, and low down a window lies in it as a veil of light with soft bars, longer than it is wide, and the bowl hangs under itself upside down, sharp where its foot is and dissolving toward its rim. What comes in
  // very low passes over so fine a roughness as if it were polished: exp -(4 pi rough sin e / wavelength)^2 of it, the red sooner than the blue. (Ground granite measures 0.41 to 0.52 micrometres at grit 600 and 0.11 to 0.15 at 1500, PMC8585234; stone is honed with 400 to 800. All four chosen, within that: they come to ten of the units shine is measured in, at
  // 60 degrees, where a polished floor has ninety)
  // It is followed by a few looks from each place. The facets that one sees from there are taken in `looks` equal shares, from those that lean away the most to those that lean toward the eye the most (as they are seen, not as they are: after Heitz 2018), by turns a little to this side and to that, and each is a look at the window and into the small
  // picture of the glass (mirror.js), smeared as widely as that share is, and as the lens blurs what is so far off. (over: from where on, sine of how high the eye stands, less and less of all that is drawn, and from where none: 30 and 40 degrees. That leaves out a five-hundredth of the light that the stone shows from there, and some hundredths in the bowl's own shade, measured; and a picture from there is spared the work)
  // Before the lens there is a polarising filter, as a photographer has one for a bowl on such a stone before a window, or the window's pale veil took the gold out of the stone and lay over the net of light. What a smooth face sends back swings level for the most part, all of it at 33 degrees over the stone (Brewster's angle), less the lower one
  // looks; what comes out of the stone itself swings every way. The filter lets by what swings upright, and FILTER of what swings level (one turned by 27 degrees from where it takes away the most; chosen): so of what the stone mirrors there is half left at 21 degrees, three fifths at 17, and nine tenths at 5, where a window lies in the stone as it does without one.
  // passes: how much of what comes in at such a cosine goes back out and through the filter; spares: that, as a share of what there would be without it
  const FILTER = 0.2, faces = (c, n) => { const a = clamp(c, 0, 1).toVar(), t = sqrt(a.mul(a).sub(1).div(n * n).add(1)).toVar(), level_ = a.sub(t.mul(n)).div(a.add(t.mul(n))), upright = a.mul(n).sub(t).div(a.mul(n).add(t)); return vec2(level_.mul(level_), upright.mul(upright)).toVar(); };
  const passes = c => { const f = faces(c, HONED.n); return mix(f.y, f.x, FILTER); }, spares = c => { const f = faces(c, HONED.n); return mix(f.y, f.x, FILTER).div(f.x.add(f.y).mul(0.5)); };
  // (FURNACE: half its width, m: scenes/layout.ts. From its left corner on it stands before the window)
  // slope: how the stone leans there; dull: how rough it is beside HONED; stands: { foot, wide, high, lift } (m, uniforms): the ring that the glass stands on, how wide it is at its widest, how high up that is, and how far it is held over the stone. -> vec4: the light (cd/m2), and how much of all that comes in goes back out like that
  const FURNACE = 0.85, HONED = { lean: 0.07, rough: 0.20, n: 1.55, flat: 0.42, looks: 6, over: [0.50, 0.64] }, mirrored = ({ p, slope, dull, mirror, stands }) => {
    const N = HONED.looks, U = stage.U, out = cameraPosition.sub(p).toVar(), d = length(out).toVar(), s = max(out.y.div(d), 0.02).toVar(), all = vec4(vec3(0), passes(s)).toVar();   // (s, c: how high the eye stands, sine and cosine; h: the way to it, along the stone; side: across that)
    If(s.lessThan(HONED.over[1]), () => {
      const a = dull.mul(HONED.lean).toVar(), c = sqrt(max(float(1).sub(s.mul(s)), 1e-4)).toVar(), h = out.xz.div(d.mul(c)).toVar(), side = vec2(h.y.negate(), h.x);
      // (the window, as tangents from there: how far to the side and up of straight ahead its edges are; and how wide the lens smears it)
      const D = p.z.sub(PANES.z).toVar(), across = [PANES.x.from, PANES.x.from + PANES.x.step * (PANES.x.n - 1) + PANES.x.wide], corner = [MOUTH.at[0] - FURNACE * MOUTH.c, MOUTH.at[2] + FURNACE * MOUTH.s];
      const left = float(across[0]).sub(p.x).div(D).toVar(), right = min(float(across[1]).sub(p.x).div(D), float(corner[0]).sub(p.x).div(p.z.sub(corner[1]))).toVar(), under = float(lo).sub(p.y).div(D).toVar(), over = float(hi).sub(p.y).div(D).toVar(), lens = U.aperture.mul(0.5).mul(abs(d.add(D).div(U.focus).sub(1))).div(D).toVar();
      // (far: how far along that look the glass is: up to a cone from the ring that it stands on to its widest. here, ahead, aside, up: that place in its picture, and the ways from there)
      // (small: how many of its pixels a radian is there, as the stone sees it: a look that is smeared by more than some of them is one into the smeared picture. So the glass is sharp in the stone where it touches it)
      const far = float(0).toVar(), small = float(0).toVar(), of = mirror ? { here: mirror.at(vec4(p, 1)).toVar(), ahead: mirror.at(vec4(h.x, 0, h.y, 0)).toVar(), aside: mirror.at(vec4(side.x, 0, side.y, 0)).toVar(), up: mirror.at(vec4(0, 1, 0, 0)).toVar() } : null;
      if (mirror) { const flare = stands.wide.sub(stands.foot).div(stands.high), ring = stands.foot.sub(flare.mul(stands.lift)).toVar(), b = dot(p.xz, h).mul(c).add(ring.mul(flare).mul(s)).toVar(), k = dot(p.xz, p.xz).sub(ring.mul(ring)).toVar(), j = c.mul(c).sub(flare.mul(flare).mul(s).mul(s));
        far.assign(clamp(k.div(max(b.add(sqrt(max(b.mul(b).sub(j.mul(k)), 0))), 1e-4)), 0, stands.high.add(stands.lift).div(s))); small.assign(U.pixels.mul(mirror.fine.y).div(U.height).mul(far).div(d.add(far))); }
      const rise = (x, soft) => smoothstep(soft.negate(), soft, x), band = (x, from, to, soft) => rise(x.sub(from), soft).sub(rise(x.sub(to), soft));   // (between here and there, smeared so far to either side)
      // (one look: x, y: how the facet leans, toward the eye and to the side; wide, tall: how far it is smeared to either side, and up and down, radians; rough: as `a`; bars: whether the window's are seen, or lie over all of it as one veil. -> what it sees, and how much of that comes back)
      const look = (x, y, wide, tall, rough, bars) => {
        const vm = max(c.mul(x).add(s), 1e-3).toVar(), n2 = x.mul(x).add(y.mul(y)).add(1).toVar(), t = vm.mul(2).div(n2).toVar(), up = t.sub(s).toVar(), A = t.mul(x).sub(c).toVar(), B = t.mul(y).toVar(), r = h.mul(A).add(side.mul(B)).toVar(), k = float(1).div(max(r.y.negate(), 0.02)).toVar(), az = r.x.mul(k).toVar(), el = up.mul(k).toVar(), sx = wide.mul(k).mul(k).add(lens).toVar(), sy = tall.mul(k).add(lens).toVar();
        const L = skyAt(clamp(el.sub(under).div(over.sub(under)), 0, 1), max(up, 0).div(max(c, 0.05)).sub(HILLS)).mul(level.window).mul(band(az, left, right, sx)).mul(band(el, under, over, sy)).mul(step(r.y, -0.02)).toVar();
        L.mulAssign(bars ? paned(p.x.add(az.mul(D)), PANES.x, sx.mul(D).toVar()).mul(paned(p.y.add(el.mul(D)), PANES.y, sy.mul(D).toVar())) : float(PANES.x.wide / PANES.x.step * PANES.y.wide / PANES.y.step));
        if (mirror) { const at = clamp(mirror.seen(of.here.add(of.ahead.mul(A).add(of.aside.mul(B)).add(of.up.mul(up)).mul(far))), 0.002, 0.998).toVar(), sharp = texture(mirror.picture, at).level(0), g = (bars ? sharp : mix(sharp, texture(mirror.soft, at).level(0), smoothstep(0.5, 3.5, max(wide, tall).mul(small)))).mul(mirror.on).toVar(); L.assign(L.mul(float(1).sub(g.a)).add(g.rgb)); }
        return vec4(L, passes(vm.div(sqrt(n2))).mul(float(2).div(sqrt(float(1).div(max(up.mul(up), 1e-4)).sub(1).mul(rough).mul(rough).add(1)).add(1)))).mul(step(0, up)); };
      const k = a.mul(c).div(s).toVar(), q = sqrt(k.mul(k).add(1)).toVar(), lean = dot(slope, h).negate().toVar(), lies = dot(slope, side).negate().toVar(), sum = vec4(0).toVar();
      Loop({ start: int(0), end: int(N), type: 'int', condition: '<', name: 'look' }, ({ look: i }) => {
        const j = float(i).add(0.5).div(N).mul(q.add(1)).sub(q).toVar(), R = sqrt(max(k.mul(k).sub(j.mul(j)).add(1), 0)).toVar(), x = a.mul(select(j.lessThan(0), k.mul(k).sub(j.mul(j)).div(max(k.sub(j.mul(R)), 1e-4)), k.add(j.mul(R)).div(max(float(1).sub(j.mul(j)), 1e-4)))).toVar(), w = sqrt(a.mul(a).add(x.mul(x))).toVar();
        const one = look(x.add(lean), lies.add(fract(float(i).add(0.5).mul(0.618)).sub(0.5).mul(1.3).mul(w)), w.mul(c.mul(x).add(s)).mul(2.4), min(q.add(1).mul(w.mul(w).mul(w)).mul(1.5 / N).div(a.mul(a).mul(max(x.mul(c).div(s).add(1), 0.1))), 0.6), a, false).toVar(); sum.addAssign(vec4(one.rgb, 1).mul(one.a)); });
      const plain = look(lean.mul(0.5), lies.mul(0.5), float(0.001), float(0.001), float(0), true).toVar(), K = exp(vec3(0.62, 0.55, 0.46).reciprocal().mul(s.mul(4 * Math.PI * HONED.rough)).pow(2).negate()).toVar();   // (that plain mirror sees only half of how the grain leans: it is the flat between the grains)
      // (the furnace's mouth: once for all of that, as wide a smear as the facets all together make of it)
      { const at = p.sub(vec3(...MOUTH.at)).toVar(), t = s.mul(2), r = vec3(h.mul(c.negate()), s).xzy, in_ = r.x.mul(MOUTH.s).add(r.z.mul(MOUTH.c)).negate().toVar(), off = at.x.mul(MOUTH.s).add(at.z.mul(MOUTH.c)).div(max(in_, 0.02)).toVar(), fx = at.x.add(r.x.mul(off)).mul(MOUTH.c).sub(at.z.add(r.z.mul(off)).mul(MOUTH.s)).toVar(), fy = at.y.add(s.mul(off)).toVar(), high = float(MOUTH.top + MOUTH.half * 0.9);
        const fire = (wide, tall) => band(fx, float(-MOUTH.half), float(MOUTH.half), off.mul(wide).add(0.02).toVar()).mul(band(fy, float(0), high, off.mul(tall).add(0.02).toVar())).mul(step(0.02, in_)), F = vec3(...mean.fire.radiance).mul(level.fire);
        sum.rgb.addAssign(F.mul(fire(a.mul(t).mul(1.6), a.mul(3.2))).mul(sum.a)); plain.rgb.addAssign(F.mul(fire(float(0.002), float(0.002)))); }
      const low = smoothstep(HONED.over[1], HONED.over[0], s); all.assign(mix(sum.div(N), vec4(plain.rgb, 1).mul(plain.a), vec4(K, K.y)).mul(vec4(vec3(low), 1))); });
    return all.mul(HONED.flat);
  };

  // (each side is drawn flat, smoothed as the page's own picture is, and laid into the cube: then a thing in the shop is seen in both by one shader, not by two, which is what a first visit in Safari waits for)
  const cube = new THREE.CubeRenderTarget(512, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }), flat = new THREE.RenderTarget(512, 512, { type: THREE.HalfFloatType, samples: 4 }), into = new THREE.Vector3();
  const eye = new THREE.Vector3(0, 0.07, 0), eyeU = uniform(eye), views = new THREE.CubeCamera(0.03, 30, cube); let next = 0;
  // (some of its six sides, drawn anew; its blurred copies are made once, after the last of them)
  const taken = sides => { if (views.coordinateSystem !== renderer.coordinateSystem) { views.coordinateSystem = renderer.coordinateSystem; views.updateCoordinateSystem(); } views.position.copy(eye); views.updateMatrixWorld(true); const to = renderer.getRenderTarget(), own = cube.texture.mipmapsAutoUpdate; sides.forEach((k, i) => { cube.texture.mipmapsAutoUpdate = i === sides.length - 1 ? own : false; renderer.setRenderTarget(flat); renderer.render(scene, views.children[k]); renderer.copyTextureToTexture(flat.texture, cube.texture, null, into.set(0, 0, k)); }); cube.texture.mipmapsAutoUpdate = own; renderer.setRenderTarget(to); };
  const looks = new THREE.Vector3(), toSide = way => { let best = 0, most = -2; views.children.forEach((c, k) => { c.getWorldDirection(looks); const d = looks.x * way[0] + looks.y * way[1] + looks.z * way[2]; if (d > most) { most = d; best = k; } }); return best; };   // (which of its sides looks that way)
  // The picture of the shop is taken once, as a shot begins. In one whose light changes as it goes (a night passes) it is taken by source: how much of the fire's light there is in red, of the window's in green, of the
  // sun's and what that sends round the room in blue; and it is seen in their colours of the moment, the columns of seenAs. (The things in it are grey: it is only seen in the glass)
  const seenAs = uniform(new THREE.Matrix3()), UNIT = 100, toward = (up, round, v) => { const e = up * Math.PI / 180, a = round * Math.PI / 180; return v.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); }, bySource = { on: false, bounce: 0, fire: 1, way: new THREE.Vector3() }, WINDOW = mean.window.radiance, FIRE = mean.fire.radiance, inColours = () => { const f = level.fire.value, w = level.window.value, l = sun.lux.value, F = bySource.fire; if (bySource.on) seenAs.value.set(f.x / F, WINDOW[0] / WINDOW[1] * w.x, l.x / UNIT, FIRE[1] / FIRE[0] * f.y / F, w.y, l.y / UNIT, FIRE[2] / FIRE[0] * f.z / F, WINDOW[2] / WINDOW[1] * w.z, l.z / UNIT); else seenAs.value.identity(); };
  const shop = {
    meta, level, glint, light, shine, workLevel, workGlint, workSheen, workSpill, workShade, workOn, workFrom: workAt, lamps, touching, placeWork, groups, ambient, glows, glowOn, glowSeen, spreadPoints, dusk: evening_,
    view: { camera: [0.036, 0.485, 0.893, 0.110, 0.100, 0], fov: 26.5, focusAt: new THREE.Vector3(0.05, 0.05, 0.04), aperture: 0.018, ev: 6.0, hot: 0.35, balance: 5000,
      // a tall screen: the gather hangs over the bowl, not beside it, the fire behind it
      tall: { camera: [0.066, 0.545, 0.985, 0.036, 0.137, 0], fov: 45, gather: { at: [0.050, 0.258, -0.05], along: [0.80, 0.50, -0.33] } } },
    sources: () => groups.filter(g => g !== 'room').flatMap(g => (g === 'lamp' ? [-0.25, 0.25].map((shift, i) => ({ name: i ? 'lamp2' : 'lamp', points: lampPoints(shift), lines: true, net: 96, size: 0.62, centre: [0.02, 0.03] })) : [{ name: g, points: spreadPoints(g, { window: 20 }[g] ?? 6) }])),
    // what a ray leaving the glass meets: the slab exactly, the rest from a picture of the shop taken at the bowl
    // except: the name of a glowing thing that must not see itself
    surroundings: (caustics, except = null) => ({ origin: o, dir: d, spread }) => Fn(() => {
      const level_ = clamp(log2(spread.mul(512 / 1.57).max(1)), 0, 8).toVar(), way = vec3(d).toVar(), onto = float(0).toVar(), p = vec3(0).toVar();
      if (caustics) If(d.y.lessThan(-1e-4).and(o.y.greaterThan(-1e-3)).and(stoneOut.greaterThan(0.5)), () => {
        p.assign(o.add(d.mul(o.y.negate().div(d.y))));
        // how much of the ray's width is on the stone. (Its far edge stands a hand's breadth behind the glass, out of the lens's plane of focus, so
        // even a fine ray meets it several millimetres wide: kept sharp, it looked like the level of a liquid in the bowl)
        const soft = spread.mul(length(p.sub(o))).mul(0.7).add(0.0085); onto.assign(smoothstep(soft, soft.negate(), length(p.xz.sub(vec2(...S.at))).sub(S.r)));
        // past the stone lies the table: look at the very point of it the ray meets, as the picture's own viewpoint sees it
        If(onto.lessThan(1), () => { way.assign(o.add(d.mul(float(-S.thick).sub(o.y).div(d.y))).sub(eyeU)); });
      });
      If(oven.on.greaterThan(0.5), () => { way.assign(oven.way(o, d, eyeU)); });
      const c = seenAs.mul(cubeTexture(cube.texture, way).level(level_).rgb).toVar();
      if (caustics) If(onto.greaterThan(0), () => { c.assign(mix(c, shop.slab(p, spread.mul(length(p.sub(o)))), onto)); });
      for (const g of glows) { if (g.name === except || g.rod) continue;   // (the piece being made is alone in its scene: nothing of glass stands beside it)
        if (g.drop) { // the gather: twice as long as it is wide, yellow at its tip, dark red at its neck, thinner glass toward its edge
          const { axis, middle, long, tip, neck } = g.drop, squash = v => v.add(axis.mul(dot(v, axis).mul(1 / long - 1))), a = squash(o.sub(middle)).toVar(), b = squash(d).toVar(), t = dot(a, b).negate().div(max(dot(b, b), 1e-6)).toVar(), near = a.add(b.mul(max(t, 0))).div(g.r).toVar(), miss = length(near).toVar();
          const soft = clamp(spread.mul(t).mul(0.6).div(g.r), 0.03, 4).toVar(), cover = smoothstep(soft.add(1), max(float(1).sub(soft), 0), miss).mul(min(float(1).div(soft.mul(soft)), 1)).mul(step(0, t)), up = clamp(dot(near, axis).mul(0.5).add(0.5), 0, 1), deep = sqrt(max(float(1).sub(miss.mul(miss)), 0));
          c.assign(mix(c, TSL.exp(mix(TSL.log(tip), TSL.log(neck), up.mul(up).mul(0.75).add(up.mul(0.25)))).mul(deep.mul(0.55).add(0.45)), cover)); continue; }
        // a ball, its edge as soft as the ray has become; hottest at its heart
        const to = g.at.sub(o).toVar(), along = dot(to, d).toVar(), far = length(to).toVar(), miss = sqrt(max(dot(to, to).sub(along.mul(along)), 0)).div(max(along, 1e-3)).toVar(), size = g.r.div(far).toVar(), soft = max(spread.mul(0.6), 0.004).toVar();
        const cover = smoothstep(size.add(soft), max(size.sub(soft), 0), miss).mul(min(size.mul(size).div(soft.mul(soft)), 1)).mul(step(0, along)); c.assign(mix(c, g.radiance.mul(mix(1.15, 0.8, clamp(miss.div(size), 0, 1))), cover)); }
      c.addAssign(vec3(...STRIP.radiance).mul(glint).mul(oven.lit.lamp).mul(strip({ o, d, spread })));
      If(sunUp(), () => { const off = d.sub(sun.way).toVar(), wide = max(spread.mul(0.6), HALF * 1.6).toVar(), w2 = wide.mul(wide); c.addAssign(sun.lux.mul(disc).mul(exp(dot(off, off).div(w2).negate()).div(w2.mul(Math.PI))).mul(sunThrough(o)).mul(select(oven.on.greaterThan(0.5), oven.lets(o, sun.way, HALF), 1))); c.addAssign(inAir(o, o.add(d.mul(3.4))).mul(float(1).sub(onto)).mul(float(1).sub(oven.on))); });   // (the sun itself: as bright as it must be for what it throws, spread over the ray's own width; and the air on the way to the walls, some 3.4 m)
      If(workLevel.greaterThan(0), () => { // the work's window
        const toward = dot(d, workN).negate().toVar(), t = dot(workAt.sub(o), workN).negate().div(max(toward, 1e-4)).toVar(), h = o.add(d.mul(t)).sub(workAt).toVar();
        c.addAssign(workTint.mul(WORK.cdm2).mul(workLevel).mul(workGlint).mul(oven.lit.work).mul(skyIn(dot(h, workU), dot(h, workV), max(spread.mul(t).mul(0.7), 0.004))).mul(step(1e-3, toward)).mul(step(0, t))); });
      return c;
    })(),
    // what metal in the glass flashes with (daedala/nodes/glass, flecks: `sparks`): those lamps, and the sun, where it comes in
    sparks: [...LAMPS.at.map(at => ({ at, r: LAMPS.r, radiance: () => vec3(...LAMPS.colour).mul(LAMPS.cdm2).mul(lamps) })), { way: sun.way, half: HALF, radiance: ({ point: o }) => sun.lux.div(HALF * HALF * Math.PI).mul(sunThrough(o)).mul(select(oven.on.greaterThan(0.5), oven.lets(o, sun.way, HALF), 1)) }],
    slab: null, oven,
    // the oven as it is at a moment of a shot that has one (kiln.js, set; null: the shot has none). What is worked out for the glass as a whole gets as much of each source as comes in to it past the door
    inOven(state) { if (!state) { oven.set(); return; } oven.set({ ...state, lights: { ...Object.fromEntries(groups.map(g => { const m = mean[g], l = level[g].value, k = m.area / Math.PI / ((m.at[0] - meta.kiln.x) ** 2 + (m.at[1] - 0.2) ** 2 + (m.at[2] - KF) ** 2); return [g, { at: m.at, soft: SOFT[g] ?? 0.1, gives: [l.x, l.y, l.z].map((v, c) => v * m.radiance[c] * k) }]; })), work: { at: workAt.value.toArray(), soft: 0.15 } }, sun: sun.lux.value.y > 0 ? { way: sun.way.value.toArray(), lux: sun.lux.value.toArray() } : null }); },
    turn(a) { spin.value = a; }, tick(t) { clock.value = t; }, sun, sunThrough, sets,
    // How the furnace's inside looks, beside the light it throws on things, which stays as it is. seen: how much of its brightness is seen; low: how far it is let down, 0 to 1: its floor stays yellow, its roof goes red
    burns({ seen = 1, low = 0, ...odd } = {}) { refuse('burns', odd); bright_.value = seen; low_.value = low; },
    // The sky in the window (the level of its light, by colour; null: as the shot's `dusk` has it) and the sun in it, as they are now. up, round: degrees above the level, and to the right of straight out of
    // the window, seen from the stone; lux: on a thing held square to it; kelvin: its colour. fire: how much of its light the furnace throws into the shop, by colour; shut: whether its door is drawn before it, behind which it burns on as bright as ever; roofs: how bright what stands under the sky outside
    // is beside it; glow: how much paler the sky is along the hills than above, 0 to 1. bounce: its light comes back from the floor and the walls as well: as the `room` layer, whose light maps come
    // nearest to that, by so much of its level a lux. seen: [up, round], where the sun stands in the picture of the shop that the glass mirrors
    daylight({ sky = null, sun: s = null, bounce = 0, fire = [1, 1, 1], shut = false, roofs = ROOFS, glow: along = 0, seen = [20, 0], ...odd } = {}) {
      refuse('daylight', odd); slides(shut ? DOOR.shuts : 0); shut_.value = shut ? 1 : 0; bySource.fire = shut && fire[0] > 0 ? fire[0] : 1; behind.value = 1 / bySource.fire; bySource.on = !!sky && !OWN.kiln.visible;   // (in the oven the picture is taken anew all the time, in the colours of the moment)
       bySource.bounce = bounce; toward(...seen, bySource.way); lampSeen.room.visible = !sky; if (sky) { level.window.value.set(...sky); sets.value = 0; } level.fire.value.set(...fire); outside.value = roofs; glow.value = along;
      if (!s || !(s.lux > 0)) sun.lux.value.set(0, 0, 0); else { const { up, round, lux, kelvin = 4000, ...rest } = s; refuse('the sun', rest); const c = blackbody(kelvin - 273.15), l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; toward(up, round, sun.way.value); sun.lux.value.set(...c).multiplyScalar(lux / l); }
      if (sky) level.room.value.copy(sun.lux.value).multiplyScalar(bounce);   // (none, where there is neither sun nor moon: or what the moon last threw back would lie on the stone until morning)
      ambient.value.copy(sun.lux.value).multiplyScalar(0.0032).add(new THREE.Vector3(...AMBIENT)); inColours(); },   // (0.0032 cd/m2 a lux: what a sunny patch on the floor and the wall sends back up into the glass; chosen)
    // the light on the stone round the bowl's axis, r metres out, as it was baked (each source at full): { group: { straight, rest } }, lux
    onStone(r) {
      const data = all.image.data, out = {}, N = 24;
      S.groups.forEach((g, k) => { const sum = b => { const c = [0, 0, 0]; let n = 0; for (let i = 0; i < N; i++) { const a = i / N * 2 * Math.PI, x = Math.floor(((r * Math.cos(a) - S.at[0]) / S.w + 0.5) * S.W), y = Math.floor(((r * Math.sin(a) - S.at[1]) / S.d + 0.5) * S.H); if (x < 0 || y < 0 || x >= S.W || y >= S.H) continue; n++; for (let q = 0; q < 3; q++) c[q] += THREE.DataUtils.fromHalfFloat(data[((b * S.H + y) * S.W + x) * 4 + q]); } return c.map(v => v / N); };
        out[g] = { straight: sum(2 * k), rest: sum(2 * k + 1) }; });
      return out;   // (past the stone's edge there is steel, which sends little up: it counts as dark)
    },
    // the picture of the shop that glass and steel see round them, taken where they are
    // (without the sheen of the work's window on the steel: from below, that is a pale fog on the glass, which a photographer keeps off it with a black card)
    // (sides: how many of its six are taken now, one after the other; or the way one of them looks, that is taken now with one of the others in turn: so in the oven, whose door moves in that one from picture to picture)
    capture(ware, at = [0, 0.07, 0], sides = 6) { eye.set(...at); ware.show(false); lampSeen.lamp.visible = false; const wet = workSheen.value, held = mirror?.on.value; workSheen.value = 0; if (mirror) mirror.on.value = 0;
      const own = [level.fire, level.window, level.room, level.lamp, sun.lux, sun.way], was = own.map(u => u.value.clone()); if (bySource.on) { level.fire.value.set(bySource.fire, 0, 0); level.window.value.set(0, 1, 0); level.lamp.value.set(0, 0, 0); level.room.value.set(0, 0, UNIT * bySource.bounce); sun.lux.value.set(0, 0, UNIT); sun.way.value.copy(bySource.way); plainly.value = 1; }
      taken(Array.isArray(sides) ? [toSide(sides), (toSide(sides) + 1 + next++ % 5) % 6] : Array.from({ length: sides }, () => next++ % 6)); ware.show(true); lampSeen.lamp.visible = true; workSheen.value = wet; if (mirror) mirror.on.value = held; plainly.value = 0; own.forEach((u, i) => u.value.copy(was[i])); },
    // caustics(source, p) -> share of the straight light that still lands; shade(p) -> share of the rest; add(p) -> light the glass itself gives
    // sun: { left(p, soft) -> share of the sun's light that lands at a point level with the stone's top, with the bowl there; within({ p, n }) -> how much of it the bowl's walls let through to a thing in them }
    // contact(p) -> share of all of it that is left close to where the bowl touches the stone
    // dark: how bright the stone is beside the one the shop was lit with; honed: how rough (both chosen)
    // pad: { round(p) -> share of the light that goes round in the oven, sun(p) -> of the sun, that gets to a place on its pad, close to where the bowl touches it }
    // stands: { glass() -> the glass that stands on it now, as createGlass gave it (another one takes its place when there is metal in it), foot, wide, high, lift: its outline }, if the stone is to mirror that (see mirrored, above)
    finish({ caustics, shade, add, shadeOfBowl, contact = null, sun: own_ = null, pad = null, dark = 1, honed = 0.44, stands = null }) {
      // (from high up nothing of the glass is seen in the stone, and its picture is not drawn)
      const seenIn = () => { const e = stage.camera.matrixWorld.elements; return e[13] < Math.hypot(e[12], e[13], e[14]) * (HONED.over[1] + 0.05); };
      // (The sun's own disc is not in that picture. Seen through the thick foot it is up to twenty times as bright as white is on the screen, and lay on the stone as a stain, as if a lamp stood under the bowl: over the net of light that comes from the same sun through the same glass, and is what one is to see. Its glare on the stone round about is held back as well, below)
      if (stands) { mirror = createMirror(stage, { glass: stands.glass, without: [disc], lit: () => [...[sun.way, sun.lux, level.window, level.fire].map(u => u.value.toArray()), [1, workLevel.value]] }); mirror.on.value = stoneOut.value; stage.first.push(() => { if (mirror.on.value > 0) mirror.draw(seenIn()); }); }
      const stone = vec3(...meta.looks.slab.albedo.map(v => v * dark));
      sunLeft = own_?.left ?? null; within = own_?.within ?? null; onPad = pad;
      // the disc turns with the bowl, and its marks with it: read where they were
      const C = cos(spin), Z = sin(spin), marks = (p, plain, fine) => ofStone(vec2(p.x.mul(C).sub(p.z.mul(Z)), p.x.mul(Z).add(p.z.mul(C))), plain, fine);
      const own = w => stone.mul(w.c.mul(2)).mul(mix(vec3(0.94, 0.99, 1.06), vec3(1.05, 1, 0.91), w.d));
      const sunned = (p, square, soft) => { const e = vec3(0).toVar(); If(sunUp(), () => { e.assign(sun.lux.mul(max(square, 0)).mul(sunThrough(p)).mul(sunPast(p, soft))); }); return e; };   // (square: how squarely it falls there)
      const body = (p, w, sunlit) => own(w).mul(slabLight(p, caustics, shade).add(add ? add(p) : 0).add(sunlit)).mul(contact ? contact(p) : 1).div(Math.PI);
      shop.slab = (p, soft = 0) => { const w = marks(p, soft !== 0, soft === 0 ? null : soft); return body(p, w, sunned(p, sun.way.y, soft)); };
      // Its edge is rounded, by 5 mm: thinner than the light map's texels, so it takes the top's light; but how it leans tells for the sun and for what it mirrors: somewhere along it the sun stands just so, and hands and sleeves have worn it smoother than the top, so the windows lie along it as one soft bright line. Its upright side has the light map's own light.
      // (The sun's glare on the top is spread wide, `honed`, as light is by a coarser stone: on this one it would be a streak twelve times as bright beside the bowl, which a photographer would keep out of the picture. GLARE: how strong it is, beside that, before the filter: chosen, so that the pool of gold behind the bowl is as bright as it was in the oven, when
      // it has just been set out and the sun is 7 degrees up. The filter takes the more of it the higher the sun climbs: at last there is two thirds of that, and the net is the brightest thing on the stone. RIM: how rough the edge is: chosen)
      const RIM = 0.24, GLARE = 1.35;
      slabMesh.material.colorNode = Fn(() => {
        const p = positionWorld, n = normalize(normalWorld).toVar(), top = smoothstep(0.08, 0.38, n.y).toVar(), w = marks(vec3(p.x.sub(n.x.mul(p.y)), 0, p.z.sub(n.z.mul(p.y)))), m = mirrored({ p, slope: n.xz.div(max(n.y, 0.15)).negate(), dull: mix(float(0.6), 1.4, w.dull), mirror, stands }).toVar(), v = normalize(cameraPosition.sub(p)).toVar(), dull = w.dull.mul(0.12).add(honed), round = smoothstep(0.001, 0.03, float(1).sub(n.y)).toVar(), f0 = vec3(0.045);
        const near = shadeOfBowl ? shadeOfBowl(p) : float(1), sunlit = sunned(p, dot(n, sun.way), 0).toVar(), c = body(p, w, sunlit).mul(float(1).sub(m.a)).add(mirror ? m.rgb : m.rgb.mul(near)).add(shine({ p, n, v, rough: mix(dull, RIM, round), f0, of: ['lamp', 'room'] }).mul(near)).toVar();
        If(sunUp(), () => { c.addAssign(sunShine({ p, n, v, rough: mix(dull, RIM, round), f0 }).mul(sunPast(p)).mul(spares(dot(v, normalize(sun.way.add(v)))).mul(GLARE))); });
        return mix(own(w).mul(lightAt('near', attribute('uv1', 'vec2')).add(glowOn({ point: p, normal: n })).add(sunlit)).div(Math.PI), c, top); })(); slabMesh.material.needsUpdate = true;
    },
  };
  shop.dress = () => { for (const f of later) f(); };
  // the whole shop, there or not
  shield && (shield.visible = false); const whole = scene.children.slice(); shop.show = on => { for (const o of whole) o.userData.off = !on; for (const o of whole) o.visible = on; };
  // put away or set out: the stone with its bowl, the jacks, the steel screen by the furnace's mouth (away unless asked for: from the table it would stand,
  // lit orange, right behind the glass)
  // (and the oven, which only the film's last shots look at: what it mirrors and throws is in no other's light)
  // the oven's door as a thing that may go fast (smear.js): its slab, with what is screwed to its face, 3 cm deep
  shop.doorway = () => { const { x, front, door: D } = meta.kiln; return OWN.door?.visible ? { key: 'door', matrix: oven.raised, low: [x - D.half - 0.002, D.low - 0.002, front - D.off - D.thick - 0.030], high: [x + D.half + 0.002, D.high + 0.002, front - D.off + 0.002] } : null; };
  shop.set = ({ stone: a = true, jacks: b = true, screen: c = false, kiln: d = false } = {}) => { slabMesh.visible = a; stoneOut.value = a ? 1 : 0; if (mirror) { mirror.on.value = a ? 1 : 0; mirror.forget(); } if (jacks) jacks.visible = b; if (shield) shield.visible = c; for (const o of [OWN.kiln, OWN.door, OWN.weight, ...oven.parts]) o.visible = d; };
  shop.set();
  return shop;
}
