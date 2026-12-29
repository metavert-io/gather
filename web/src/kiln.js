// The annealing oven on the page: what its door and its mouth let in, its wires, the figures on its controller, and how the glass in it finds its walls. Its box and its door are sets of the shop's own (scenes/kiln.ts, baked with the light of each source apart); shop.js draws them, and asks here how much of a light comes past.
//
// createKiln({ K, scene }) -> {
//   lets(p, way, soft), through(p, way, soft), past(p, way, soft): how much of the light that comes from `way` (unit, toward it) gets to p: all told; by the mouth alone; past the door alone. soft: how wide the light is (radians)
//   way(o, d, eye): the way from `eye` to what a ray from o meets there, for a picture taken from `eye`; on: uniform, 1 while the glass is in it
//   raised, sunk: what moves its door, and the weight that balances it (matrices); open: how much of the mouth stands open, 0 to 1; level: the wires' light on things, as a share of what it is at full power (vec3 uniform); shown: how bright the figures are
//   sunRound, restRound: what goes round in there, from brick to brick, of the sun that comes in, and of everything else (lux, uniforms); fromSun(p, n): what comes there straight from where the sun falls in there (lux)
//   lit: { window, fire, work, ... }: how much of each light the glass gets in there, for what is worked out for the glass as a whole (uniforms; 1 outside)
//   set({ door, wires, figures, inside, lights, sun }): how high the door's lower edge is over the shelf (m; left out: it is shut), how hot the wires are (C), what the figures say, whether the glass is in there and where, the shop's lights: { name: { at: [x, y, z], soft (radians), gives: what a thing that faces it at the mouth sends back of it, cd/m2 } },
//     and the sun's: { way, lux }, or null
//   parts: what is to be drawn or not with it }
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { blackbody } from 'daedala/solvers/glassoptics';
import { refuse } from './refuse.js';

const { Fn, If, abs, acos, attribute, clamp, cos, cross, dot, exp, float, floor, fract, fwidth, int, length, max, min, mix, mx_noise_float, normalize, positionLocal, positionWorld, select, sin, smoothstep, step, uniform, uniformArray, varying, vec2, vec3, vec4, cameraPosition } = TSL;
const TAU = Math.PI * 2, lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
// which of the seven bars each figure lights: top, upper left, upper right, middle, lower left, lower right, foot
const SEVEN = { 0: [0, 1, 2, 4, 5, 6], 1: [2, 5], 2: [0, 2, 3, 4, 6], 3: [0, 2, 3, 5, 6], 4: [1, 2, 3, 5], 5: [0, 1, 3, 5, 6], 6: [0, 1, 3, 4, 5, 6], 7: [0, 2, 5], 8: [0, 1, 2, 3, 4, 5, 6], 9: [0, 1, 2, 3, 5, 6], '-': [3], ' ': [] };
// (the wire: how thick it is, how wide the spring it is wound to and how far from one turn to the next, m: a studio kiln's; FIGURES: how bright, cd/m2, and how high one is, m; chosen)
const WIRE = { r: 0.00105, wide: 0.0058, pitch: 0.0047 }, FIGURES = { light: [430, 30, 6], high: 0.030, step: 0.0215, at: 0.034 };

export function createKiln({ K, scene }) {
  const { x: X, front: F, half: A, roof: Y1, floor: Y0, deep: D, door } = K, B = F + D, FACES = [F - door.off, F - door.off - door.thick + 0.004], TALL = door.high - door.low;   // (FACES: where the door's two faces are, z: its lining and its steel)
  // What comes in at the mouth and goes round: a box of pale brick sends on so much of what falls on it (SENDS, its white pad counted in), and all of it is lit by that, about evenly: as light in a box with a hole in it does, what comes in times SENDS over what is lost at each turn. (SUNNY: how much of the sun on the mouth comes past the window's bars; chosen.) The door is as thick as a fist: the sun, which comes down, clears the gap under it only by what that is higher than its rays fall on the way through; and of light from all over the room, a narrow slot lets through the less the deeper it is
  const SENDS = [0.695, 0.64, 0.55], INSIDE = 2 * (2 * A * (Y1 - Y0) + 2 * A * D + (Y1 - Y0) * D), SUNNY = 0.72, sunRound = uniform(new THREE.Vector3()), restRound = uniform(new THREE.Vector3());
  const on = uniform(0), edge = uniform(door.low), level = uniform(new THREE.Vector3()), shown = uniform(1), open = uniform(0), hot = uniform(new THREE.Vector3()), per = uniform(new THREE.Vector3()), room = uniform(new THREE.Vector3());
  const rise = (x, s) => smoothstep(s.negate(), s, x);

  // ---- light through it. The door is a slab before the mouth, that goes up: a line that crosses its inner face or its outer one is stopped by it (edge: how high its lower edge is). Whatever light a place in the box has got came in by the mouth, though the straight line to where that came from may well go through a wall
  // (it went round by the bricks): there the crossing is taken in the mouth, and what comes in is what passes between the shelf and the door, as a share of what passes when that is up
  const past = (p, way, soft) => Fn(() => {
    const wz = select(abs(way.z).lessThan(1e-4), float(-1e-4), way.z).toVar(), left = float(1).toVar(), boxed = step(F + 0.0008, p.z).toVar();
    for (const z of FACES) { const t = float(z).sub(p.z).div(wz).toVar(), q = p.xy.add(way.xy.mul(t)).toVar(), s = max(float(soft).mul(max(t, 0)), 0.0015).toVar(), y = clamp(q.y, K.shelf, Y1).toVar(), under = rise(float(K.shelf).sub(y), s).toVar(), gap = clamp(rise(edge.sub(y), s).sub(under).div(float(1).sub(under)), 0, 1);
      left.mulAssign(mix(float(1).sub(rise(float(door.half).sub(abs(q.x.sub(X))), s).mul(rise(q.y.sub(edge), s)).mul(rise(edge.add(TALL).sub(q.y), s)).mul(step(1e-4, t))), gap, boxed)); }
    return left; })();
  // and by the mouth, for what lies behind its front
  const through = (p, way, soft) => Fn(() => {
    const far = float(F).sub(p.z).div(min(way.z, -1e-3)).toVar(), q = p.xy.add(way.xy.mul(far)).toVar(), s = max(float(soft).mul(max(far, 0)), 0.0012).toVar();
    return select(p.z.greaterThan(F + 0.0008), rise(q.x.sub(X - A), s).mul(rise(float(X + A).sub(q.x), s)).mul(rise(q.y.sub(Y0), s)).mul(rise(float(Y1).sub(q.y), s)).mul(step(way.z, -1e-3)), float(1)); })();
  const lets = (p, way, soft) => through(p, way, soft).mul(past(p, way, soft));

  // ---- where the sun falls in there: on the pad, from the mouth on as far as the gap lets it, and when that is high enough on the back wall. Each is a four-cornered patch that sends back what it gets, the same to all sides: what a place gets of
  // that is known exactly (Lambert's sum over its edges), and is what makes the walls bright low down and near it. GIVES: how much of it, by colour (scenes/looks.ts); the bowl stands in the way of some of it (LEFT; chosen)
  const GIVES = [[0.72, 0.70, 0.645], [0.70, 0.645, 0.545]], LEFT = [0.9, 0.65], patches = [0, 1].map(() => ({ at: uniformArray([0, 1, 2, 3].map(() => new THREE.Vector3()), 'vec3'), gives: uniform(new THREE.Vector3()), where: [] }));
  const fromSun = (p, n) => Fn(() => { const sum = vec3(0).toVar(); patches.forEach(({ at, gives }, k) => { const to = [0, 1, 2, 3].map(i => normalize(at.element(i).sub(p)).toVar()), f = float(0).toVar(); to.forEach((a, i) => { const b = to[(i + 1) % 4], c = cross(a, b).toVar(); f.addAssign(acos(clamp(dot(a, b), -1, 1)).mul(dot(c, n)).div(max(length(c), 1e-6))); }); sum.addAssign(gives.mul(abs(f).mul(0.5)).mul(k ? step(-0.5, n.z) : step(n.y, 0.5))); }); return sum; })();
  // (how much of the view all round a place each of them fills there, 0 to 1: for what stands in the middle of it)
  const fills = (corners, from) => { const [a, b, c, d] = corners.map(q => q.map((v, i) => v - from[i])), three = (u, v, w) => { const L = [u, v, w].map(q => Math.hypot(...q)), of = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2], det = u[0] * (v[1] * w[2] - v[2] * w[1]) - u[1] * (v[0] * w[2] - v[2] * w[0]) + u[2] * (v[0] * w[1] - v[1] * w[0]); return 2 * Math.abs(Math.atan2(det, L[0] * L[1] * L[2] + of(u, v) * L[2] + of(v, w) * L[0] + of(w, u) * L[1])); }; return (three(a, b, c) + three(a, c, d)) / (4 * Math.PI); };
  const falls = sun => { patches.forEach(q => { q.gives.value.set(0, 0, 0); q.where = null; }); if (!sun || !(sun.way[2] < -1e-3) || !(edge.value > K.shelf)) return;
    const [wx, wy, wz] = sun.way, fall = Math.max(wy, 1e-3) / -wz, outer = FACES[1], end = Math.min(outer + (edge.value - K.shelf) / fall, B), high = Math.min(edge.value - fall * (B - outer), Y1), aside = z => { const by = -wx * (z - F) / -wz; return [Math.max(X - A + by, X - A), Math.min(X + A + by, X + A)]; };
    const put = (k, corners, lux) => { const q = patches[k]; q.where = corners; corners.forEach((c, i) => q.at.array[i].set(...c)); q.gives.value.set(...sun.lux.map((v, c) => v * lux * SUNNY * LEFT[k] * GIVES[k][c] / Math.PI)); };
    if (end > F + 0.002) { const [a, b] = aside(F), [c, d] = aside(end); put(0, [[a, K.shelf, F], [b, K.shelf, F], [d, K.shelf, end], [c, K.shelf, end]], Math.max(wy, 0)); }
    if (high > K.shelf + 0.002) { const [a, b] = aside(B); put(1, [[a, K.shelf, B], [b, K.shelf, B], [b, high, B], [a, high, B]], -wz); } };

  // ---- what a ray that has left the glass meets in there, as a picture taken from `eye` shows it: a wall, or the door's lining, at the place where the ray meets that; or under the door, through the mouth, the room, some 4.5 m on
  const FAR = 4.5, way = (o, d, eye) => Fn(() => {
    const inv = vec3(1).div(select(abs(d).lessThan(vec3(1e-5)), vec3(1e-5), d)).toVar(), a = vec3(X - A, K.shelf, F).sub(o).mul(inv).toVar(), b = vec3(X + A, Y1, B).sub(o).mul(inv).toVar(), t3 = max(a, b).toVar(), t = max(min(min(t3.x, t3.y), t3.z), 0).toVar(), q = o.add(d.mul(t)).toVar(), to = q.sub(eye).toVar();
    If(q.z.lessThan(F + 0.002).and(q.y.lessThan(edge)), () => { const far = q.add(d.mul(FAR)).sub(eye).toVar(), m = eye.xy.add(far.xy.mul(float(F).sub(eye.z).div(min(far.z, -1e-3)))).toVar(); to.assign(vec3(clamp(m, vec2(X - A + 0.006, K.shelf + 0.002), vec2(X + A - 0.006, max(min(edge.sub(0.003), Y1 - 0.006), K.shelf + 0.002))), F).sub(eye)); });
    return to; })();

  // ---- the wires: a spring in each groove, along one side, the back and the other side. As bright as its heat makes it: a little hotter here than there, and cooler where it lies on the brick
  const depth = K.groove[1] - WIRE.wide - WIRE.r - 0.0004, path = y => { const a = X - A - depth, b = X + A + depth, c = B + depth, z0 = F + K.wires, R = 0.010, P = [[a, z0], [a, c - R]]; for (let i = 1; i < 6; i++) { const q = i / 6 * Math.PI / 2; P.push([a + R - R * Math.cos(q), c - R + R * Math.sin(q)]); } P.push([a + R, c], [b - R, c]); for (let i = 1; i < 6; i++) { const q = i / 6 * Math.PI / 2; P.push([b - R + R * Math.sin(q), c - R + R * Math.cos(q)]); } P.push([b, c - R], [b, z0]); return P.map(([x, z]) => [x, y, z]); };
  const wires = (() => { const V = [], N = [], S = [], I = [], SIDES = 5, STEPS = 8;
    K.rows.forEach((y, row) => { const P = path(y), L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][2] - P[i - 1][2])); const n = Math.round(L.at(-1) / WIRE.pitch * STEPS), ring = []; let k = 1;
      for (let i = 0; i <= n; i++) { const s = L.at(-1) * i / n; while (k < L.length - 1 && L[k] < s) k++; const f = (s - L[k - 1]) / (L[k] - L[k - 1]), c = P[k - 1].map((v, q) => v + (P[k][q] - v) * f), tx = (P[k][0] - P[k - 1][0]) / (L[k] - L[k - 1]), tz = (P[k][2] - P[k - 1][2]) / (L[k] - L[k - 1]);
        // (not wound by a machine to the last: its turns lie a little closer here than there, and it sags in its groove)
        const a = TAU * s / WIRE.pitch + 1.4 * Math.sin(s * 23 + row * 2.1) + 0.8 * Math.sin(s * 61 + row), sag = 0.0010 * Math.sin(s * 17 + row * 3), ca = Math.cos(a), sa = Math.sin(a), rad = [sa * -tz, ca, sa * tx], p = c.map((v, q) => v + rad[q] * WIRE.wide + (q === 1 ? sag : 0)), run = TAU * WIRE.wide / WIRE.pitch, T = [tx + run * ca * -tz, -run * sa, tz + run * ca * tx], l = Math.hypot(...T), t = T.map(v => v / l), bi = [t[1] * rad[2] - t[2] * rad[1], t[2] * rad[0] - t[0] * rad[2], t[0] * rad[1] - t[1] * rad[0]];
        const first = V.length / 3; for (let j = 0; j < SIDES; j++) { const q = TAU * j / SIDES, cq = Math.cos(q), sq = Math.sin(q), m = rad.map((v, w) => v * cq + bi[w] * sq); V.push(...p.map((v, w) => v + m[w] * WIRE.r)); N.push(...m); S.push(s + row * 7.3); } ring.push(first); }
      for (let i = 0; i < n; i++) for (let j = 0; j < SIDES; j++) { const a = ring[i] + j, b = ring[i] + (j + 1) % SIDES, c = ring[i + 1] + j, d = ring[i + 1] + (j + 1) % SIDES; I.push(a, c, b, b, c, d); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(V), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3)); g.setAttribute('along', new THREE.BufferAttribute(new Float32Array(S), 1)); g.setIndex(I);
    // (an eye that looks in from behind the back wall, as only a film's can, sees nothing of that, nor of the wires in it)
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }); m.colorNode = Fn(() => { TSL.Discard(cameraPosition.z.greaterThan(B).and(positionWorld.z.greaterThan(B - 0.004))); const s = attribute('along', 'float'), n = normalize(varying(attribute('normal', 'vec3'))), warmer = mx_noise_float(vec2(s.mul(31), 2)).mul(16).add(mx_noise_float(vec2(s.mul(7), 9)).mul(14)).sub(smoothstep(0.2, -1, n.y).mul(26)).sub(4);
      return hot.mul(0.85).mul(exp(per.mul(warmer))).add(room.mul(max(n.z.negate(), 0).mul(0.8).add(0.25)).mul(vec3(0.10, 0.088, 0.078))); })();
    const mesh = new THREE.Mesh(g, m); mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; scene.add(mesh); return mesh; })();
  // (the brick beside a wire: what light it gets from that, over pi, beside what the light maps hold, whose panels lie at the back of the grooves and so leave that dark)
  const beside = p => { let near = float(1); for (const y of K.rows) near = min(near, abs(p.y.sub(y))); const deep = max(max(abs(p.x.sub(X)).sub(A), p.z.sub(B)), 0).toVar(); return level.mul(vec3(...blackbody(K.glows))).mul(K.hides * 0.8 * Math.PI).mul(smoothstep(0, 0.006, deep)).mul(smoothstep(0.024, 0.017, deep)).mul(smoothstep(0.016, 0.006, near)).mul(smoothstep(F + 0.030, F + 0.045, p.z)); };

  // ---- the figures on the controller, and its lamp, that is lit while the wires are: one quad before the black plate
  const { at: [CX, CY, CZ], w: CW, h: CH } = K.controller, bars = uniformArray(new Array(28).fill(0), 'float'), lamp = uniform(0), face = { wide: CW - 0.034, high: CH - 0.054 };
  const figures = (() => { const g = new THREE.PlaneGeometry(face.wide, face.high).rotateY(Math.PI), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false }); m.blending = THREE.AdditiveBlending;
    m.colorNode = Fn(() => {
      const p = vec2(positionLocal.x.negate(), positionLocal.y).toVar(), { high: H, step: W, at } = FIGURES, q = vec2(p.x.div(W).add(2), p.y.sub(at)).toVar(), i = clamp(floor(q.x), 0, 3).toVar(), first = int(i).mul(7).toVar(), l = vec2(q.x.sub(i).sub(0.5).mul(W).sub(q.y.mul(0.10)), q.y).toVar(), a = H * 0.235, b = H / 4, t = H * 0.052, sum = float(0).toVar(), halo = float(0).toVar(), px = fwidth(p.x).mul(0.75).add(0.00012).toVar();
      [[0, 2 * b, 1], [-a, b, 0], [a, b, 0], [0, 0, 1], [-a, -b, 0], [a, -b, 0], [0, -2 * b, 1]].forEach(([x, y, flat], k) => { const r = abs(l.sub(vec2(x, y))).toVar(), [u, v] = flat ? [r.x, r.y] : [r.y, r.x], len = (flat ? a : b) - t * 0.35, d = max(v.sub(t), u.add(v).sub(len)).toVar(), lit = bars.element(first.add(k)); sum.addAssign(smoothstep(px, px.negate(), d).mul(lit.add(0.012))); halo.addAssign(exp(max(d, 0).div(-0.0030)).mul(lit).mul(0.055)); });
      const within = step(abs(q.x.sub(2)), 2), dotAt = p.sub(vec2(face.wide * 0.38, FIGURES.at)), c = vec3(...FIGURES.light).mul(min(sum, 1).add(halo).mul(within)).add(vec3(...FIGURES.light).mul(lamp.add(0.02)).mul(smoothstep(0.0034, 0.0026, length(dotAt)).add(exp(length(dotAt).div(-0.0035)).mul(0.08))));
      return c.mul(shown); })();
    const mesh = new THREE.Mesh(g, m); mesh.position.set(CX, CY, CZ - 0.0036); mesh.renderOrder = 2; scene.add(mesh); return mesh; })();
  // what they throw on the steel round about, over pi (as one small light, some 4 cm wide, a little before the plate)
  const lamps = (p, n) => { const d = vec3(CX, CY + FIGURES.at, CZ - 0.012).sub(p).toVar(), r2 = dot(d, d).add(0.0006).toVar(); return vec3(...FIGURES.light).mul(0.00055).mul(shown).mul(max(dot(n, d.div(r2.sqrt())), 0)).div(r2); };

  const lit = Object.fromEntries(['window', 'fire', 'lamp', 'room', 'work', 'all'].map(k => [k, uniform(1)])), glow = uniform(new THREE.Vector3()), raised = new THREE.Matrix4(), sunk = new THREE.Matrix4();
  // (the same as `lets`, for one place and one light: how much of it gets there)
  const share = (p, to, soft) => { const w = to.map((v, k) => v - p[k]), L = Math.hypot(...w), d = w.map(v => v / L), st = (x, s) => { const k = Math.min(Math.max((x / s + 1) / 2, 0), 1); return k * k * (3 - 2 * k); }; let r = 1; if (p[2] > F) { if (d[2] > -1e-3) return 0; const t = (F - p[2]) / d[2], x = p[0] + d[0] * t, y = p[1] + d[1] * t, s = Math.max(soft * t, 1e-3); r = st(x - (X - A), s) * st(X + A - x, s) * st(y - Y0, s) * st(Y1 - y, s); }
    for (const z of FACES) { const t = (z - p[2]) / (Math.abs(d[2]) < 1e-5 ? -1e-5 : d[2]), s = Math.max(soft * Math.max(t, 0), 1e-3), x = p[0] + d[0] * t, y = p[1] + d[1] * t, low = edge.value; if (p[2] > F) { const at = Math.min(Math.max(y, K.shelf), Y1), under = st(K.shelf - at, s); r *= Math.min(Math.max((st(low - at, s) - under) / (1 - under), 0), 1); } else if (t > 0) r *= 1 - st(door.half - Math.abs(x - X), s) * st(y - low, s) * st(low + TALL - y, s); } return r; };
  const full = blackbody(K.glows), api = { K, on, open, edge, level, shown, glow, sunRound, restRound, fromSun, lit, lets, past, through, way, beside, lamps, wires, figures, raised, sunk, share, parts: [wires, figures],
    set({ door: low = door.low, wires: celsius = 25, figures: says = ' 482', lamp: burning = null, inside = false, at = [X, 0.08, F + 0.30], lights = {}, sun = null, bright = 1, ...odd } = {}) {
      refuse('the oven', odd); if (low > door.low + door.rises + 1e-6) throw new Error(`the oven: its door goes up by ${door.rises} m, not by ${(low - door.low).toFixed(3)}`); const up = Math.max(low - door.low, 0); edge.value = door.low + up; open.value = Math.min(Math.max((edge.value - Y0) / (Y1 - Y0), 0), 1); raised.makeTranslation(0, up, 0); sunk.makeTranslation(0, -up, 0);
      // (per: by how much brighter a wire is that is a degree hotter. Its red lies outside what a screen can show, and what is left of its green and blue there is cut off at nothing: a colour that comes to nothing, or out of nothing, in those twenty degrees stays as it is, and none grows faster than Wien's law has it)
      const L = blackbody(celsius), more = blackbody(celsius + 10), less = blackbody(celsius - 10); hot.value.set(...L); per.value.set(...L.map((v, k) => (less[k] > 1e-9 && more[k] > less[k] ? Math.min(Math.log(more[k] / less[k]) / 20, 14388 / [0.61, 0.55, 0.46][k] / (celsius + 273.15) ** 2) : 0))); level.value.set(...L.map((v, k) => (full[k] > 1e-6 ? v / full[k] : 0))); lamp.value = burning ?? (lum(L) > 12 ? 1 : 0); shown.value = bright;
      const text = String(says).padStart(4).slice(-4); [...text].forEach((ch, i) => { for (let k = 0; k < 7; k++) bars.array[7 * i + k] = SEVEN[ch].includes(k) ? 1 : 0; });
      on.value = inside ? 1 : 0; for (const k in lit) lit[k].value = 1; glow.value.set(0, 0, 0);
      // (what the wires send to a white thing in the middle of it, over pi: from the light maps of its shelf, some 6.5 % of a wire's own brightness; chosen)
      const sum = [0, 0, 0], got = {}; for (const k in lights) { got[k] = share(at, lights[k].at, lights[k].soft ?? 0.15); (lights[k].gives ?? []).forEach((v, c) => { sum[c] += v * got[k]; }); } room.value.set(...sum);
      // (what comes in through as much of the mouth as is open, and goes round)
      const high = Math.min(Math.max(edge.value - K.shelf, 0), Y1 - K.shelf), slot = 2 * A * (Math.hypot(high, door.thick) - door.thick), sunny = sun && sun.way[2] < -1e-3 ? 2 * A * Math.max(high - door.thick * Math.max(sun.way[1], 0) / -sun.way[2], 0) : 0, goes = gap => (lux, c) => lux * gap * SENDS[c] / (INSIDE * (1 - SENDS[c]) + slot), all = [0, 0, 0]; for (const k in lights) if (k !== 'work') (lights[k].gives ?? []).forEach((v, c) => { all[c] += v * Math.PI; }); restRound.value.set(...all.map(goes(slot))); sunRound.value.set(...(sun ? sun.lux.map((v, c) => v * Math.max(-sun.way[2], 0) * SUNNY * SENDS[c]) : [0, 0, 0]).map(goes(sunny))); falls(sun);   // (of the sun, only what has gone round more than once: what comes straight from where it falls is `fromSun`)
      if (inside) { for (const k in got) lit[k].value = got[k]; lit.all.value = share(at, [X, 0.5, F - 3], 0.5); glow.value.set(...L).multiplyScalar(0.030).addScaledVector(sunRound.value, 1 / Math.PI).addScaledVector(restRound.value, 1 / Math.PI); for (const q of patches) if (q.where) glow.value.addScaledVector(q.gives.value, fills(q.where, at)); } },
  };
  api.set(); return api;
}
