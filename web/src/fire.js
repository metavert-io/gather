// The reheating furnace: a drum lined with fibre at about 1,200 C, closed by two pale cast doors with half of a round hole in each, held in dark steel. Its
// own small world: the doors' front is z = 0, the middle of the hole the origin, the fire behind it (-z), the dark shop before it. Nothing inside is lit: a
// hollow this hot gives every point in it nearly the same light, so what one sees is each spot's own heat, and it is almost even. What is outside is lit by
// the hole. Beside photographs of such furnaces; lengths and heats are chosen where nothing else is said.
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { blackbody } from 'daedala/solvers/glassoptics';
import { sways } from './hands.js';
import { ease, glide, lerp, track } from './moves.js';
import { seats } from './rest.js';
import { ROD, SHAFT, steelGlow } from './rods.js';

const { Fn, If, abs, atan, attribute, cameraPosition, clamp, cos, dot, exp, exp2, float, floor, fract, hash, length, max, min, mix, mx_noise_float, normalize, normalGeometry, positionWorld, pow, reflect, select, sin, smoothstep, sqrt, uniform, varying, vec2, vec3, vec4 } = TSL, TAU = Math.PI * 2;
const ROUND = 0.0045;   // (how round the hole's edges are worn; chosen)
export const HOLE = { r: 0.150, wide: 0.195, deep: 0.52, thick: 0.065, celsius: 1195 };   // (chosen, as a mid-sized studio one)
// The hollow as a ray meets it. The big furnace the glass is gathered from (pot.js) is the same thing in another shape, so whatever looks about it in a fire asks one function:
//   its mouth: r (half as wide), spring and low (between these heights its sides are straight), sill (nothing opens below it); its inside: a vault `wide` round the line y = middle, `deep`,
//   its front wall `thick`, filled with melt up to `pool` (y); celsius: the lining, melt: the melt; worn: how soft its mouth's edge is, mirrored (m); surely: how far behind the middle of its mouth the light is all the fire's, for a ray that has lost its heading in the glass (m); wisps: how much brighter the flame is at most than what is behind it (stops)
export const DRUM = { r: HOLE.r, spring: 0, low: 0, sill: -9, wide: HOLE.wide, middle: 0, deep: HOLE.deep, thick: HOLE.thick, pool: -9, celsius: HOLE.celsius, melt: HOLE.celsius, worn: 0.002, surely: 0.002, wisps: 0.20 };

// ---------------------------------------------------------------- the rod's way in, and the views of it. It lies on the rest before the doors, a little uphill and a little to the right;
// `k`: how far its hot end is before the doors (m; below 0 it is in the fire). A maker's hands are never quite still
const LINE = { at: [0, -0.006, 0], way: new THREE.Vector3(0.06, 0.05, 1).normalize() }, FORK = { ball: 0.0175, apart: 0.0185 }, LIES = seats(FORK), REST = { x: 0.26 * 0.06, y: -0.006 + 0.26 * 0.05 - LIES.above(SHAFT), z: 0.26 };   // (the rest: rest.js; FORK chosen)
const lying = (k, t, still, low, seed) => { const n = sways(t, seed, 0.8 * still), way = LINE.way.clone(); way.x += n(3) * 2.5; way.y += n(5) * 2.5; way.normalize(); return { p: new THREE.Vector3(...LINE.at).addScaledVector(way, k + 1.5 * n(4)).add(new THREE.Vector3(n(1), n(2) - low, 0)), way }; };
// on the blowpipe, whose end is at k; on the second rod, that holds the foot at k, the lip toward the fire
// (swung: with the pipe drawn round to the right, by so many degrees about its hot end, so that the piece turns its side to an eye on the left; aside: and so far to the right, m)
const onPipe = (k, t = 0, still = 1, swung = 0, aside = 0, seed = 21) => { const { p, way } = lying(k, t, still, 0, seed); p.x += aside; return { at: p, along: way.applyAxisAngle(new THREE.Vector3(0, 1, 0), swung * Math.PI / 180) }; }, FOOT = 0.126;
const onPunty = (k, t = 0, still = 1, seed = 24) => { const { p, way } = lying(k, t, still, LIES.above(SHAFT) - LIES.above(ROD), seed); return { at: p.addScaledVector(way, -FOOT), along: way.clone().negate() }; };
// an eye `far` from what it looks at, `round` degrees off the way out of the fire (+: to the right) and `up` degrees over it
const eye = (look, round, up, far) => { const a = round * Math.PI / 180, b = up * Math.PI / 180; return [look[0] + far * Math.sin(a) * Math.cos(b), look[1] + far * Math.sin(b), look[2] + far * Math.cos(a) * Math.cos(b)]; };
// (DEEP: how far before the doors the pipe's end is while the piece goes in, m. DIVE: the eye goes after it, from across the shop to a foot from the glass, in one move and with one lens, and all but stops there; TURNS: on the way, as the rest goes out of the picture, the piece turns its side
// to it: degrees, and m to the right. So one sees it against the fire from end to end, with the pipe that holds it and the dark ring of the doorway round it, near enough to follow one chip; all chosen. Nearer still, from a hand's breadth, chips and glass filled the picture, and all of it was one orange)
const DEEP = track([[0, 0.18], [1.3, -0.030]]), DIVE = { at: glide([[0, eye([0.01, -0.010, 0], -30, 9, 1.62)], [1.8, eye([0.0, -0.004, -0.04], -32, 11, 0.80)], [3.0, eye([-0.002, -0.001, -0.064], -32, 14, 0.44)], [4.4, eye([0.000, 0.000, -0.070], -32, 16, 0.355)], [7.4, eye([0.000, 0.000, -0.071], -33, 17, 0.315)]]),
  look: glide([[0, [0.012, -0.010, 0]], [1.8, [0.0, -0.004, -0.04]], [3.0, [-0.002, -0.001, -0.064]], [4.4, [0.000, 0.000, -0.070]], [7.4, [0.000, 0.000, -0.071]]]), focus: glide([[0, [-0.006, -0.011, -0.10]], [1.8, [-0.006, -0.011, -0.10]], [3.0, [-0.018, 0.004, -0.058]], [4.4, [-0.018, 0.010, -0.050]], [7.4, [-0.018, 0.010, -0.050]]]) },
  TURNS = track([[2.0, [0, 0]], [4.4, [44, 0.034]]]);
// (swings: how far one may swing the eye by hand before the doors, rad, and how much nearer: at the most a tenth of the glass goes behind the hole's edge then; on a phone, as the last heat begins, a seventh)
const BEFORE = { left: 0.12, up: 0.14, near: 0.85 };
// (how long the rods have been in the fire when that shot has run t s: they need eight for what it shows, and it has three; chosen)
export const SAGS = t => 2.4477 * Math.max(t - 0.15, 0);
export const VIEWS = {
  // the piece goes in, and one goes after it, in one take of two shots (DIVE): exposed for the pale doors and the frame at first, and closing down for the fire as one looks into it, till all round it is dark. (Chosen, here and in the shot after it: the exposure;
  // vivid: the picture's colours are drawn up to a tenth stronger, as film does it, or chips and glass are two oranges; hard: and it is printed the harder (stage.js, film), as photographs of furnaces are; wisps: and its flames stand out from its wall by a quarter of a stop, where a fire so hot hardly shows them: even all over, it was a yellow lampshade, and by twice as much they were white blobs drifting behind the glass; tube: the lamp beside the doors goes out as one comes near, or its image would lie on the chips)
  goingIn: { set: 'fire', secs: 2.4, swings: BEFORE, droop: 0.018, ev: t => lerp(9.7, 11.9, ease(t / 1.7)), vivid: t => lerp(1, 1.10, ease(t / 2.4)), hard: t => lerp(1, 1.36, ease((t - 0.3) / 1.3)), wisps: 0.25, veins: 40, veinsFrom: 0.120, wobble: 0.008, samples: 1, legs: 6, pieces: 4, faint: 0.03,
    pose: t => onPipe(DEEP(t), t, 1, ...TURNS(t)),   // (it begins to turn its side to the eye before this shot is over: left to the next one, pipe and glass hopped by a centimetre in one picture)
    camera: { at: DIVE.at, look: DIVE.look, focus: DIVE.focus, fov: 25, upright: 1.24, aperture: t => lerp(0.010, 0.007, ease((t - 0.8) / 1.5)) } },
  // and there it melts, before one's eyes: broken pieces with edges, then drops, then spots in a smooth skin. Clear glass lets the fire's bright wall through, a chip shows only its own heat: so each stands dark before the fire, black while it is cold, then ember, and one can follow it as it softens,
  // runs and sinks in. (hard: printed as photographs of furnaces are, so that the chips are wine red before a yellow flame; and the same from the first picture to the last: where that rose on the way, the glass went from honey to blood red while it got hotter, which no heating does.
  // Seen from inside the fire, looking out, chips and glass were one orange and the melting could not be read. legs, pieces, faint, in both shots: as few as cannot be told from the whole of it; all chosen)
  melting: { set: 'fire', secs: 4.6, heavy: 0.48, swings: BEFORE, droop: 0.018, ev: 11.9, vivid: t => lerp(1.10, 1.06, ease(t / 2.5)), hard: 1.36, wisps: 0.25, veins: 40, veinsFrom: 0.120, tube: t => 1 - ease(t / 0.9), wobble: 0.008, samples: 1, legs: 6, pieces: 4, faint: 0.03,
    pose: t => onPipe(DEEP(9), 2.4 + t, 1, ...TURNS(2.4 + t)),
    camera: { at: t => DIVE.at(2.4 + t), look: t => DIVE.look(2.4 + t), focus: t => DIVE.focus(2.4 + t), fov: 25, upright: 1.24, aperture: t => lerp(0.007, 0.0035, ease((t - 0.2) / 1.6)) } },
  // the rods of white glass on it, from inside the fire, looking out at the dark shop: white throws back the light of all the fire round it, so there they are gold on black, straight and past its round end at first; then they slump, wrap themselves round it and begin to sink in, and one comes nearer the while.
  // (From the side, so that one sees them all along: from nearer the pipe's own line the round end took up half of the glass. Seen from outside they stood before the fire's own wall, and were copper pipes on orange. legs: fewer than in the other shots here, for so near the glass takes long to draw; with one fewer still, its end at the pipe was flat. hard: printed as the camera has it, glass, rods and wall were three ambers.
  // widest: the pipe's far end, which nobody holds, is left of the picture, and a wider window must not show it)
  soften: { set: 'fire', secs: 3.4, swings: { right: 0, down: 0.05, near: 1 }, heavy: 0.9, ev: 10.7, hard: 1.38, wisps: 0.4, wobble: 0.006, samples: 1, legs: 5, pieces: 4, faint: 0.03, clock: (t, rec) => rec.stages.soften.from + 2 + SAGS(t), spin: (t, rec) => rec.angleAt(rec.stages.soften.from + 2) + t * 24 * Math.PI / 30, turned: { how: 'fire', seed: 17 },
    pose: t => onPipe(DEEP(9), t, 1, 0, 0, 22),
    camera: { widest: 1.78, at: glide([[0, [0.178, 0.058, -0.276]], [1.8, [0.168, 0.051, -0.250]], [3.7, [0.156, 0.044, -0.222]]]), look: glide([[0, [0.004, -0.002, -0.068]], [3.7, [0.0, -0.001, -0.084]]]), focus: () => [0.030, 0.0, -0.095], fov: 40, aperture: 0.003 } },
  // back in the fire for the third time, near by, from before the doors as when the chips melted: the barrel goes round, and its red goes over into orange. Two seconds of it: only so that one sees that it stays soft because it is heated again and again. (veins: the clear glass by the pipe
  // has its streaks here too, and they glow: without them one looked through it at the dark shop, in black splinters; chosen)
  heat: { set: 'fire', secs: 2.0, swings: BEFORE, heavy: 0.9, ev: 11.2, vivid: 1.08, hard: 1.24, wisps: 0.25, veins: 60, veinsFrom: 0.088, tube: 0, wobble: 0.007, samples: 1, legs: 8, pieces: 4, faint: 0.03,
    pose: t => onPipe(DEEP(9), t, 1, 0, 0, 23),
    camera: { at: glide([[-0.5, eye([-0.010, -0.004, -0.066], -36, 11, 0.46)], [2.5, eye([-0.016, -0.004, -0.070], -40, 10, 0.38)]]), look: glide([[-0.5, [-0.010, -0.004, -0.066]], [2.5, [-0.016, -0.004, -0.070]]]), focus: () => [-0.030, 0.0, -0.05], fov: 25, upright: 1.24, aperture: 0.007 } },
  // from inside, where nobody can stand: out through the hole into the dark shop, past the globe that hangs in the mouth on its rod; and nearer to the broken edge as that melts. The first picture has
  // the whole mouth in it, the shop's window and the rod on its rest, all fairly sharp, so that one knows at once where one is. The edge's own melting is the recording's: a groove a third of a millimetre
  // deep has closed, on glass as hot as its outer corner, when the shot's clock has run 13 s (1.2 s of the shot), and by 24 s that corner is round (ends.js, round)
  lip: { set: 'fire', secs: 4.5, swings: { right: 0, down: 0.05, near: 1 }, heavy: 0.95, ev: t => lerp(10.3, 10.7, ease(t / 2.2)), hard: 1.38, wisps: 0.4, wobble: 0.004, samples: 1, faint: 0.0405, legs: 5, pieces: 4,   // (as few as cannot be told from the whole of it: it fills the picture. With one less the edge of the lip was torn)
    pose: t => onPunty(-0.055, t, 0.7, 24),
    // (the eye comes round in front of the mouth, where one sees the broken edge itself: ragged and glittering, then drawn into a smooth ring. It stops before the bowl's far wall shows the mouth's own image, with the bright fire in it, as a hollow mirror does: cut off by the mouth's edge, that was a hard half-moon. Nobody holds the rod: its far end goes off small, blurred and all but black into the dark. swings: who drags the picture to the left would come to see it, and who looks from lower down or nearer. widest: so a window wider than that sees no more at its sides)
    camera: { widest: 1.78, at: glide([[-0.4, [0.164, 0.076, -0.398]], [0, [0.158, 0.073, -0.386]], [0.8, [0.106, 0.049, -0.329]], [1.6, [0.086, 0.043, -0.311]], [3.0, [0.082, 0.042, -0.304]], [4.0, [0.081, 0.042, -0.302]]]), look: glide([[0, [0.004, 0.006, -0.064]], [0.8, [0.0015, 0.001, -0.104]], [1.6, [0.0005, 0.0005, -0.118]], [3.0, [0.0005, 0.0003, -0.121]], [4.0, [0.0005, 0.0003, -0.121]]]), focus: () => [-0.004, -0.014, -0.150], fov: 42, aperture: 0.003 } },
  // the last heat, from inside once more: the whole bowl on its second rod, its mouth toward the eye, against the dark shop. Between the stripes the glass is clear and dark at first, and fills with light; the mouth goes soft and draws itself in. (From outside, before the hole, it was
  // the foot one saw, which stays the coolest, black before the fire's wall from the beginning to the end)
  lastHeat: { set: 'fire', secs: 2.4, swings: { right: 0, down: 0.05, near: 1 }, heavy: 0.95, ev: t => lerp(10.5, 10.8, ease(t / 2.2)), hard: 1.38, wisps: 0.4, wobble: 0.004, samples: 1, faint: 0.0405, legs: 7, pieces: 4,
    pose: t => onPunty(-0.045, t, 0.7, 25),
    camera: { widest: 1.78, at: glide([[-0.8, [0.178, 0.074, -0.380]], [0, [0.182, 0.073, -0.372]], [2.4, [0.194, 0.070, -0.348]], [3.3, [0.199, 0.069, -0.338]]]), look: glide([[-0.8, [0.002, 0.001, -0.079]], [3.3, [0.002, -0.001, -0.078]]]), focus: () => [0.030, 0.0, -0.095], fov: 42, aperture: 0.003 } },
};

// ---------------------------------------------------------------- shapes: one mesh for a whole set, so that it costs one shader. Every point says what it is made of (`part`)
export function kit() {
  const P = [], N = [], K = [], I = [], point = (k, p, n) => { P.push(...p); N.push(...n); K.push(k); return K.length - 1; };
  const api = {
    // rows x cols of faces: at(i, j) -> [[x, y, z], its normal]
    grid(k, rows, cols, at) { const o = K.length; for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) point(k, ...at(i, j)); for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = o + i * (cols + 1) + j, b = a + cols + 1; I.push(a, b, a + 1, b, b + 1, a + 1); } return api; },
    // an outline ([[u, v], ...], counterclockwise) drawn out `deep` to the back, its front edge rounded by e. on: where its frame is, and how that lies
    prism(k, line, deep, e = 0.002, { at = [0, 0, 0], u = [1, 0, 0], v = [0, 1, 0], w = [0, 0, 1] } = {}) {
      const n = line.length, put = (a, b, c) => [0, 1, 2].map(i => at[i] + u[i] * a + v[i] * b + w[i] * c), way = (a, b, c) => [0, 1, 2].map(i => u[i] * a + v[i] * b + w[i] * c);
      const side = line.map((p, i) => { const q = line[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[1] - p[1]) / l, (p[0] - q[0]) / l]; }), before = i => side[(i + n - 1) % n], turn = i => before(i)[0] * side[i][0] + before(i)[1] * side[i][1];
      const inset = (i, d) => { const a = before(i), b = side[i], m = d / (1 + Math.max(turn(i), -0.5)); return [line[i][0] - (a[0] + b[0]) * m, line[i][1] - (a[1] + b[1]) * m]; }, inner = line.map((_, i) => inset(i, e));
      for (const [z, face] of [[0, 1], [-deep, -1]]) { const f = (face > 0 ? inner : line).map(p => point(k, put(...p, z), way(0, 0, face))); for (const t of THREE.ShapeUtils.triangulateShape(line.map(p => new THREE.Vector2(...p)), [])) I.push(...t.map(q => f[q])); }
      // (a corner stays sharp where the outline turns by more than half a radian; where it is a curve it is shown as one)
      const normal = (i, s) => { if (turn(i) < 0.87) return side[s]; const a = before(i), b = side[i], l = Math.hypot(a[0] + b[0], a[1] + b[1]); return [(a[0] + b[0]) / l, (a[1] + b[1]) / l]; };
      for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = normal(i, i), b = normal(j, i), ring = [[inner, 0, 1], [line, -e, 0], [line, -deep, 0]].map(([L, z, up]) => [[i, a], [j, b]].map(([q, m]) => point(k, put(...L[q], z), up ? way(0, 0, 1) : way(...m, 0)))); for (let r = 0; r < 2; r++) I.push(ring[r][0], ring[r + 1][0], ring[r][1], ring[r + 1][0], ring[r + 1][1], ring[r][1]); }
      return api;
    },
    box(k, [x0, y0, z0], [x1, y1, z1], e) { return api.prism(k, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z1 - z0, e, { at: [0, 0, z1] }); },
    // a round bar from a to b, its ends flat or, with `ball`, round
    bar(k, a, b, r, cols = 18, ball = 0) {
      const A = new THREE.Vector3(...a), w = new THREE.Vector3(...b).sub(A), long = w.length(); w.normalize(); const u = new THREE.Vector3(Math.abs(w.y) > 0.9 ? 1 : 0, Math.abs(w.y) > 0.9 ? 0 : 1, 0).cross(w).normalize(), v = w.clone().cross(u), cap = ball ? 6 : 1, rows = [];
      if (ball) { for (let i = 0; i <= cap; i++) { const q = i / cap * Math.PI / 2; rows.push([-Math.cos(q) * r, Math.sin(q) * r, -Math.cos(q)]); } for (let i = 0; i <= cap; i++) { const q = i / cap * Math.PI / 2; rows.push([long + Math.sin(q) * r, Math.cos(q) * r, Math.sin(q)]); } }
      else rows.push([0, 0, -1], [0, r, -1], [0, r, 0], [long, r, 0], [long, r, 1], [long, 0, 1]);
      return api.grid(k, rows.length - 1, cols, (i, j) => { const [z, q, m] = rows[i], t = j / cols * TAU, c = Math.cos(t), s = Math.sin(t), o = Math.sqrt(Math.max(1 - m * m, 0)); return [[0, 1, 2].map(x => a[x] + w.getComponent(x) * z + (u.getComponent(x) * c + v.getComponent(x) * s) * q), [0, 1, 2].map(x => w.getComponent(x) * m + (u.getComponent(x) * c + v.getComponent(x) * s) * o)]; });
    },
    // a shape that is ready made (three's own kind), put at a place
    solid(k, g, at) { const q = g.index ? g.toNonIndexed() : g, p = q.attributes.position, n = q.attributes.normal; for (let i = 0; i < p.count; i++) I.push(point(k, [p.getX(i) + at[0], p.getY(i) + at[1], p.getZ(i) + at[2]], [n.getX(i), n.getY(i), n.getZ(i)])); return api; },
    mesh(material) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I); const m = new THREE.Mesh(g, material); m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; return m; },
  };
  return api;
}
export const PART = { lining: 0, cast: 1, steel: 2, black: 2.2, polished: 2.4, room: 3 };   // (black: the iron of the rest, sooty and dry; polished: its balls, that the pipe rolls on, as bright as that keeps them)

// ---------------------------------------------------------------- how the two kinds of stuff outside look: cast refractory, and steel
// pits in cast stone: one to a cell, in some of the cells; q: a place on the surface (m); -> how dark (0 to 1)
const pits = (q, cell, share, r) => { const at = q.div(cell).toVar(), id = floor(at).toVar(), k = id.x.mul(17.31).add(id.y.mul(131.7)).toVar(), size = float(r).mul(hash(k).mul(0.75).add(0.25)).div(cell).toVar(), miss = length(fract(at).sub(vec2(hash(k.add(1.3)), hash(k.add(2.9))).mul(0.5).add(0.25))); return smoothstep(size, size.mul(0.55), miss).mul(TSL.step(hash(k.add(4.1)), share)); };
// what cast refractory throws back, 0 to 1: a pale grey-pink, stained by the flames that have licked round the hole; q: a place on its surface, off: how far from the hole's edge
export const castLook = (p, q, off) => {
  const cloud = mx_noise_float(p.mul(9)).toVar(), fine = mx_noise_float(p.mul(vec3(75, 75, 75))).toVar(), up = smoothstep(-0.05, 0.25, p.y), many = smoothstep(-0.25, 0.35, mx_noise_float(p.mul(5.2).add(7))).toVar();   // (the pits come in crowds)
  const yellow = smoothstep(0.02, 0.09, off).mul(smoothstep(0.26, 0.10, off)).mul(cloud.mul(0.8).add(up.mul(0.5)).add(0.25)).clamp(0, 1), burnt = smoothstep(0.05, 0.0, off).mul(0.35).add(smoothstep(0.15, 0.55, cloud).mul(0.25)).clamp(0, 1);
  const holes = max(pits(q, 0.0062, many.mul(0.55), 0.0009), max(pits(q.add(0.013), 0.0125, many.mul(0.40), 0.0016), pits(q.add(0.031), 0.034, 0.30, 0.0026).mul(0.8)));
  return mix(mix(vec3(0.62, 0.53, 0.47), vec3(0.62, 0.46, 0.19), yellow.mul(0.75)), vec3(0.44, 0.27, 0.18), burnt).mul(fine.mul(0.10).add(1)).mul(float(1).sub(holes.mul(0.60)));
};

export function createFire({ scene, lip }) {
  const clock = uniform(0), { r: R, thick } = HOLE, S = Object.fromEntries(Object.keys(DRUM).map(k => [k, uniform(0)])), L = uniform(new THREE.Vector3()), heat = S.celsius;
  const become = shape => { for (const k of Object.keys({ ...DRUM, ...shape })) { if (!(k in S) || !Number.isFinite(shape[k])) throw new Error(`fire.become: ${k}: ${shape[k]}`); S[k].value = shape[k]; } L.value.set(...blackbody(shape.celsius).map(v => v * 0.96)); }; become(DRUM);
  // how far a place in the mouth's plane is outside it (m; below 0 in it), and which way is out: (x, y, m)
  const mouth = q => { const c = vec2(q.x, max(q.y.sub(S.spring), 0).add(min(q.y.sub(S.low), 0))).toVar(), l = max(length(c), 1e-5).toVar(), side = l.sub(S.r).toVar(), foot = S.sill.sub(q.y).toVar(); return vec3(select(foot.greaterThan(side), vec2(0, -1), c.div(l)), max(side, foot)); };
  // a place in the vault, as in the drum
  const own = p => vec3(p.x, p.y.sub(S.middle), 0).mul(float(HOLE.wide).div(S.wide)).add(vec3(0, 0, p.z.mul(float(HOLE.deep).div(S.deep))));
  // the lining: hottest at the back, cooler toward the doors and along the floor. Where the burner's flame strikes it, up on the right and, after half a turn, low on the left, it is hotter still
  const struck = (a, p, at, z, wide, long) => { const u = a.sub(at).add(p.z.sub(z).mul(1.6)).div(wide).pow2().toVar(), v = p.z.sub(z).div(long).pow2().toVar(); return smoothstep(1.25, 0.70, u.mul(u).add(v.mul(v)).pow(0.25)); };
  const lining = p => { const a = atan(p.y, p.x).toVar(), r = length(p.xy); return heat.add(smoothstep(-0.30, -0.50, p.z).mul(8)).sub(smoothstep(-0.34, -0.07, p.z).mul(36)).sub(smoothstep(-0.085, -0.135, p.y).mul(16))
    .add(struck(a, p, 0.62, -0.42, 0.50, 0.16).mul(62).add(struck(a, p, -2.45, -0.40, 0.55, 0.13).mul(30)).mul(smoothstep(0.05, 0.11, r))); };
  // the flame, that winds slowly toward the doors: a few soft folds, each with one clearer edge (as big in a wide furnace as in a narrow one)
  const flame = p_ => { const p = p_.mul(max(S.wide.div(HOLE.wide).mul(0.8), 1)).toVar(), t = clock.mul(1.2).sub(p_.z.mul(5)).toVar(), c = cos(t).toVar(), s = sin(t).toVar(), q = vec3(p.x.mul(c).sub(p.y.mul(s)), p.x.mul(s).add(p.y.mul(c)), p.z.mul(0.7).sub(clock.mul(0.24))).mul(6.5).toVar(), f = mx_noise_float(q.add(mx_noise_float(q.mul(0.55).add(clock.mul(0.36))).mul(1.1))).toVar(); return smoothstep(-0.05, 0.22, f).mul(smoothstep(0.80, 0.12, f)).sub(0.2).mul(S.wisps); };
  const burning = p => { const q = own(p).toVar(); return steelGlow(lining(q)).mul(1.2).mul(exp2(flame(q))); };
  // the same as a ray along d meets it at p, or the melt before it, where p is below that: the melt mirrors the vault, the more the flatter one looks along it. soft: how wide the ray is there (m)
  const met = (p, d, soft) => { const under = smoothstep(soft, soft.negate(), p.y.sub(S.pool)).toVar(), c = burning(vec3(p.x, max(p.y, S.pool), p.z)).toVar(); If(under.greaterThan(0.001), () => { c.assign(mix(c, mix(steelGlow(S.melt).mul(1.2), L, float(0.96).mul(pow(float(1).sub(min(abs(d.y), 1)), 5)).add(0.04)), under)); }); return c; };

  // the lip where it was cracked off the pipe, as it was recorded: a face across the wall, from its outer corner to its inner one (r, y; m). The face of a break is smooth; only next to its edge is it
  // combed, by fine lines that run in from there. That leans the skin and does not move it. rough: how much is left of that (y; 0 in every other shot)
  const LIP = { at: uniform(new THREE.Vector2()), run: uniform(new THREE.Vector2()) }, brokenAt = ([a, b]) => { LIP.at.value.set(...a); LIP.run.value.set(b[0] - a[0], b[1] - a[1]).normalize(); }, rough = uniform(new THREE.Vector2(0, 0)); brokenAt(lip);
  const broken = smooth => o => { const up = smooth(o).toVar(); If(rough.y.greaterThan(0.01), () => {
    const p = o.point, at = vec2(length(p.xz), p.y).sub(LIP.at).toVar(), across = dot(at, LIP.run).toVar(), off = abs(dot(at, vec2(LIP.run.y.negate(), LIP.run.x))), near = smoothstep(0.0024, 0.0012, off).mul(smoothstep(-0.0010, -0.0002, across)).mul(smoothstep(0.0022, 0.0002, across)).toVar();
    // (each line as wide as it is far from the next, none like its neighbour: how many, how steep and how far in they run is chosen)
    If(near.greaterThan(0.01), () => { const c = o.turn.mul(170 / TAU).add(mx_noise_float(vec2(o.turn.mul(9), across.mul(300))).mul(0.8)).toVar(), id = floor(c).toVar(), own = k => hash(id.sub(floor(id.div(170)).mul(170)).add(k)); up.x.addAssign(sin(fract(c).mul(TAU)).mul(own(3).mul(0.08).add(0.02)).mul(smoothstep(own(7).mul(0.0018).add(0.0004), 0.0002, across)).mul(near).mul(rough.y)); });
  }); return up; };

  // the dark shop, as one sees it out of the hole or mirrored in the glass: near black, with a tall window at dusk a little to one side (its blue is the shop's own)
  const WINDOW = { at: [-0.88, 0.56, 3.4], half: [0.42, 0.62], light: [62, 98, 176] }, dusk = uniform(new THREE.Vector3(...WINDOW.light)), sky = by => { dusk.value.set(...WINDOW.light.map((v, i) => v * (by?.[i] ?? 1))); };   // (sky: so many times the evening's light, for a bowl that wants another sky behind it: offers.js)
  // a frosted lamp beside the furnace, an arm long: on hot glass a soft patch that is brightest in its middle (two rows of four bare tubes, as in many a shop, drew a broken ladder there, and one tall tube a jagged line. Its light is a bulb's: a cool one lay on the orange as violet patches; chosen)
  const TUBE = { from: [-1.2, 0.95, 0.66], to: [-1.2, 1.50, 0.66], r: 0.17, soft: 0.13, light: [9600, 6900, 3700] };
  const lampOn = uniform(1), tube = ({ o, d, spread }) => { const u = TUBE.to.map((v, k) => v - TUBE.from[k]), A = u.reduce((s, v) => s + v * v, 0), U = vec3(...u), B = dot(d, U).toVar(), w = o.sub(vec3(...TUBE.from)).toVar(), D = dot(w, U), E = dot(d, w), k = clamp(D.sub(B.mul(E)).div(max(float(A).sub(B.mul(B)), 1e-5)), 0, 1).toVar(), s = max(B.mul(k).sub(E), 0).toVar(), miss = length(w.add(d.mul(s)).sub(U.mul(k))), wide = s.mul(spread).toVar(), soft = wide.add(TUBE.soft).toVar(); return vec3(...TUBE.light).mul(lampOn).mul(smoothstep(soft.add(TUBE.r), max(float(TUBE.r).sub(soft), 0), miss)).mul(min(float(TUBE.r).div(max(wide, 1e-4)), 1)); };
  const room = ({ o, d, spread }) => { const t = float(WINDOW.at[2]).sub(o.z).div(max(d.z, 1e-3)).toVar(), h = o.xy.add(d.xy.mul(t)).sub(vec2(WINDOW.at[0], WINDOW.at[1])).toVar(), soft = max(float(spread).mul(t), 0.012).toVar(), in_ = (x, w) => smoothstep(soft.add(w), max(float(w).sub(soft), 0), abs(x)), bar = (x, every) => mix(float(1), smoothstep(0.012, float(0.02).add(soft), abs(fract(x.div(every).add(0.5)).sub(0.5)).mul(every)), smoothstep(0.10, 0.02, soft).mul(0.85));
    return vec3(5.0, 4.2, 4.0).mul(max(d.y, 0).mul(0.8).add(0.5)).add(vec3(dusk).mul(in_(h.x, WINDOW.half[0])).mul(in_(h.y, WINDOW.half[1])).mul(min(float(WINDOW.half[0]).div(soft), 1)).mul(bar(h.x, 0.42)).mul(bar(h.y, 0.42)).mul(select(d.z.greaterThan(0.02), float(1), float(0)))).add(tube({ o, d, spread })); };
  // light from the hole on what stands before it, over pi, as a share of the fire's own: a disc of even light
  const fromHole = (p, n) => { const d2 = dot(p, p).add(1e-5).toVar(), l = p.negate().div(sqrt(d2)).toVar(); return max(dot(n, l), 0).mul(max(l.z.negate(), 0)).mul(S.r.mul(S.r)).div(d2.add(S.r.mul(S.r))); };
  // what the doors' front gives back at `off` from the hole's edge: hot for a finger's width, then only what the pipe, the rest and the air before it throw back at it (chosen)
  const spill = off => exp(off.div(-0.035)).mul(0.095).add(exp(off.div(-0.19)).mul(0.052));

  // what a ray meets: the lining, or out of the hole the shop; from outside, the fire in the hole, or the doors round it
  const surroundings = ({ origin: o, dir, spread }) => Fn(() => {
    // (a ray that has run out of bounces in the glass has lost its heading: it takes the fire's light, turned back from the mouth if it was going there, but for the mouth's share of all that is
    // round it, about a seventh from where the glass stands)
    const inside = o.z.lessThan(S.thick.mul(-0.5)).toVar(), lost = smoothstep(0.45, 0.69, spread).mul(smoothstep(0, S.surely, o.z.add(S.thick.mul(0.5)).negate())).toVar(), d = normalize(vec3(dir.xy, mix(dir.z, abs(dir.z).negate(), lost))).toVar(), away = d.z.greaterThan(0).toVar(), A = max(dot(d.xy, d.xy), 1e-7).toVar(), oc = vec2(o.x, o.y.sub(S.middle)).toVar(), B = dot(oc, d.xy).toVar(), C = dot(oc, oc).sub(S.wide.mul(S.wide));
    const wall = B.negate().add(sqrt(max(B.mul(B).sub(A.mul(C)), 0))).div(A).toVar(), end = select(away, S.thick.negate().sub(o.z), o.z.add(S.deep)).div(max(abs(d.z), 1e-5)).toVar(), c = vec3(0).toVar();
    // how much of the ray goes through the mouth
    const over = o.z.add(S.thick.mul(0.5)).negate().div(select(away, max(d.z, 1e-5), min(d.z, -1e-5))).toVar(), off = mouth(o.xy.add(d.xy.mul(over))).z.toVar(), soft = max(float(spread).mul(abs(over)), S.worn), thro = smoothstep(soft, soft.negate(), off).mul(select(over.greaterThan(0), float(1), float(0))).toVar();
    thro.assign(mix(thro, 0.15, lost));
    const lit = select(inside, float(1).sub(thro), thro).toVar();
    If(lit.greaterThan(0.002), () => { const far = max(min(wall, end), 0).toVar(); c.assign(met(o.add(d.mul(far)).toVar(), d, max(far.mul(spread), 0.002).toVar()).mul(lit)); });
    If(lit.lessThan(0.998), () => { off.assign(max(off, 0)); const front = mix(steelGlow(float(960).sub(off.mul(9000))).add(L.mul(vec3(0.55, 0.42, 0.30)).mul(spill(off))), room({ o, d, spread }), select(inside, float(1), smoothstep(float(spread).negate(), spread, d.z))); c.addAssign(front.mul(float(1).sub(lit))); });
    return c;
  })();
  // the light on a place, over pi: inside it comes from everywhere, in the hole from behind, before it from the hole
  // (inside, by the way it faces: most from the back, less from the sides, whose walls are cooler toward the mouth, least on what looks at the mouth, which is dark; a little more from above than from the cool floor. Worked out by adding up what a face sees
  // of `lining`, in the round fire, on its axis 2 to 20 cm in, as a share of a black body's light at the fire's own heat; what follows is within 4 % of that. At 8 cm: 0.97 from the back, 0.54 from the sides, 0.11 from the mouth)
  const round = (p, n) => { const d = max(p.z.negate(), 1e-3).toVar(), r = S.r, r2 = r.mul(r), all = r2.add(d.mul(d)).toVar(), z2 = n.z.mul(n.z).toVar(), back = d.mul(1.42).add(0.86), side = float(1).sub(atan(r.div(d)).sub(d.mul(r).div(all)).div(Math.PI)).mul(d.add(0.64)), front = float(1).sub(r2.div(all)).mul(d.mul(0.75).add(0.45)); return select(n.z.lessThan(0), back, front).mul(z2).add(side.mul(float(1).sub(z2))).add(n.y.mul(d.mul(0.22).add(0.025))); };
  const light = ({ point: p, normal: n }) => L.mul(mix(round(p, n), fromHole(p, n), smoothstep(0.0, 0.06, p.z))).add(vec3(4, 3.8, 4.2));

  // ---------------------------------------------------------------- what one sees of it
  const K = kit(), { cast, steel } = PART;
  { // the drum, from the middle of its back to the doors
    const rows = [[0, -HOLE.deep, 0, 1], [0.08, -HOLE.deep, 0, 1], [0.150, -HOLE.deep + 0.002, -0.1, 1], [0.178, -HOLE.deep + 0.010, -0.4, 0.9], [HOLE.wide, -HOLE.deep + 0.035, -1, 0.2], [HOLE.wide, -0.30, -1, 0], [HOLE.wide, -thick, -1, 0]];
    K.grid(PART.lining, rows.length - 1, 96, (i, j) => { const [r, z, nr, nz] = rows[i], a = j / 96 * TAU, c = Math.cos(a), s = Math.sin(a); return [[r * c, r * s, z], [nr * c, nr * s, nz]]; }); }
  // a cast plate with a round hole in it: its outline (counterclockwise), the hole's edge by angle, its front at z, how thick; round the hole in rings, from its back through the hole to the front and out over its edge
  const plate = (part, line, hole, z0, deep, e, extra = []) => {
    const angles = [...line.map(p => Math.atan2(p[1], p[0])), ...extra]; for (let j = 0; j <= 200; j++) angles.push(-Math.PI + j / 200 * TAU); angles.sort((a, b) => a - b);
    const edge = a => { const c = Math.cos(a), s = Math.sin(a); let best = Infinity, n = [1, 0]; line.forEach((p, i) => { const q = line[(i + 1) % line.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), m = [(q[1] - p[1]) / l, (p[0] - q[0]) / l], d = c * m[0] + s * m[1]; if (d > 1e-6) { const t = (p[0] * m[0] + p[1] * m[1]) / d; if (t < best) { best = t; n = m; } } }); return [best, n]; };
    const turn = Array.from({ length: 6 }, (_, i) => i / 5 * Math.PI / 2), rows = [[Math.max(HOLE.wide - R, 0.03), -deep, 0, -1], ...turn.map(q => [e * (1 - Math.sin(q)), -deep + e * (1 - Math.cos(q)), -Math.sin(q), -Math.cos(q)]), ...turn.map(q => [e * (1 - Math.cos(q)), -e * (1 - Math.sin(q)), -Math.cos(q), Math.sin(q)])], out = [[0.25, 0, 0], [0.6, 0, 0], [1, 0, 0], [1, -0.004, 1], [1, -deep, 1]];
    K.grid(part, rows.length + out.length - 1, angles.length - 1, (i, j) => { const a = angles[j], c = Math.cos(a), s = Math.sin(a), h = hole(a); if (i < rows.length) { const [r, z, nr, nz] = rows[i]; return [[(h + r) * c, (h + r) * s, z0 + z], [nr * c, nr * s, nz]]; }
      const [k, z, side] = out[i - rows.length], [far, n] = edge(a), r = lerp(h + e, side ? far : far - 0.004, k); return [[r * c, r * s, z0 + z], side ? [n[0], n[1], 0] : [0, 0, 1]]; });
  }, eight = (X, Y, c) => [[X, -Y + c], [X, Y - c], [X - c, Y], [-X + c, Y], [-X, Y - c], [-X, -Y + c], [-X + c, -Y], [X - c, -Y]];
  // the pair of doors (where they meet, the corners have crumbled away a little); behind them the drum's front wall, another casting, and its steel shell
  plate(cast, eight(0.243, 0.320, 0.060), a => R + 0.0008 * (Math.sin(a * 3 + 1) * 0.5 + Math.sin(a * 7 + 2.3) * 0.3 + Math.sin(a * 19) * 0.25) + 0.0045 * Math.exp(-Math.abs(Math.cos(a) * R) / 0.0030), 0, thick, ROUND, [-1, 1].flatMap(m => Array.from({ length: 29 }, (_, j) => m * Math.PI / 2 + (j - 14) * 0.0035)));
  plate(cast, eight(0.42, 0.47, 0.20), () => 0.205, -0.070, 0.055, 0.006); plate(steel, Array.from({ length: 48 }, (_, i) => [0.62 * Math.cos(i / 48 * TAU), 0.62 * Math.sin(i / 48 * TAU)]), () => 0.30, -0.128, 0.5, 0.004);
  // the frame that holds the doors: a bar to each corner, chamfered beside the seam, on posts with bolts through them
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    const fit = P => { const Q = P.map(([a, b]) => [a * x, b * y]); return x * y > 0 ? Q : Q.reverse(); };
    K.prism(steel, fit([[0.070, 0.262], [0.330, 0.262], [0.330, 0.320], [0.037, 0.320], [0.037, 0.292]]), 0.045, 0.0025, { at: [0, 0, 0.026] });
    K.prism(steel, fit([[0.110, 0.352], [0.405, 0.352], [0.405, 0.408], [0.066, 0.408], [0.066, 0.392]]), 0.045, 0.0025, { at: [0, 0, -0.030] });
    K.bar(steel, [x * 0.274, y * 0.250, 0.044], [x * 0.274, y * 0.372, 0.044], 0.0115); K.bar(steel, [x * 0.274, y * 0.336, 0.044], [x * 0.274, y * 0.356, 0.044], 0.0185, 6); K.box(steel, [x * 0.274 - 0.034, y * 0.328 - 0.004, 0.012], [x * 0.274 + 0.034, y * 0.328 + 0.004, 0.072], 0.0015);
    if (y > 0) K.bar(steel, [x * 0.062, 0.30, 0.006], [x * 0.062, 0.358, 0.006], 0.0092, 18, 1);
  }
  for (const x of [-1, 1]) { K.box(steel, [x * 0.300 - 0.022, -0.50, -0.055], [x * 0.300 + 0.022, 0.42, -0.012], 0.003); K.box(steel, [x * 0.415 - 0.02, -0.62, -0.10], [x * 0.415 + 0.02, 0.62, -0.06], 0.003); }
  // the rest the pipe turns on (its place: where the pipe of the views above lies)
  { const { x, y, z } = REST, at = [x, y, z]; for (const g of LIES.balls) K.solid(PART.polished, g, at); for (const g of LIES.iron) K.solid(PART.black, g, at); K.bar(PART.black, [x, -0.72, z], [x, y + 0.003 - LIES.low, z], 0.0135); K.bar(PART.black, [x, y - 0.125, z], [x, y - 0.098, z], 0.022, 6); }
  // the far end of the shop, for a camera in the fire that looks out
  K.grid(PART.room, 1, 1, (i, j) => [[(i - 0.5) * 9, (j - 0.5) * 6, WINDOW.at[2]], [0, 0, -1]]);

  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }); m.colorNode = Fn(() => {
    const p = positionWorld, n = normalize(varying(normalGeometry)).toVar(), part = varying(attribute('part', 'float')), c = vec3(0).toVar(), v = normalize(cameraPosition.sub(p)).toVar(), r = length(p.xy).toVar();
    If(part.lessThan(0.5), () => { c.assign(burning(p)); }).ElseIf(part.lessThan(1.5), () => {
      const off = max(r.sub(R), 0).toVar(), front = smoothstep(0.35, 0.95, n.z).mul(smoothstep(-0.012, -0.004, p.z)).mul(smoothstep(0.03, 0.01, p.z)).toVar(), ours = r.lessThan(0.42).and(p.z.lessThan(0.002)).and(p.z.greaterThan(-thick - 0.001)).and(abs(p.x).lessThan(0.246)), deep = clamp(p.z.div(-thick), 0, 1).toVar(), rim = smoothstep(0.03, 0.012, off).mul(float(1).sub(front)).toVar();
      const q = select(abs(n.z).greaterThan(0.6), p.xy, select(abs(n.x).greaterThan(abs(n.y)), p.yz, p.xz)).toVar(), look = castLook(p, q, off).toVar(), glow = vec3(0).toVar(), e = vec3(0).toVar();
      If(ours, () => {
        // through the hole: it looks at the fire on one side and at the dark room on the other (at the fire with half of all it sees at the back, with a third in front), which gives how it is lit
        // and how hot it gets; the front: hot for a finger's width
        e.assign(L.mul(spill(off).mul(float(1).sub(rim)).add(mix(0.32, 0.50, deep).mul(float(1).sub(max(n.z, 0).pow(1.5))).mul(rim)))); e.addAssign(L.mul(smoothstep(-0.5, -0.95, n.z)).mul(0.35));
        const grain = mx_noise_float(p.mul(60)).mul(22), T = mix(float(900).sub(off.mul(11000).min(340)), mix(830, 960, deep), rim).add(grain);
        glow.assign(steelGlow(T).mul(1.1));
        // the seam: a slot as deep as the doors are thick, that glows less and less away from the hole; above it, where the doors hang tighter, sooner
        const s = abs(p.x.add(mx_noise_float(vec3(p.y.mul(28), 3, 7)).mul(0.0009))).toVar(), far = max(abs(p.y).sub(R), 0).toVar(), gap = float(0.0011).add(exp(far.div(-0.010)).mul(0.0016)), slot = smoothstep(gap.add(0.0007), gap.sub(0.0003), s).mul(front), Ts = float(1110).sub(far.mul(select(p.y.greaterThan(0), float(3600), float(1250))));
        glow.assign(mix(glow, steelGlow(Ts), slot)); e.assign(mix(e.add(L.mul(exp(s.div(-0.006)).mul(0.030).mul(exp(far.div(select(p.y.greaterThan(0), float(0.035), float(0.12)).negate()))).mul(front))), vec3(0), slot)); look.mulAssign(float(1).sub(smoothstep(0.004, 0.0015, s).mul(front).mul(0.5)));
      }).Else(() => { e.assign(L.mul(fromHole(p, n))); });
      c.assign(glow.add(look.mul(e.add(cool(n)))));
    }).ElseIf(part.lessThan(2.5), () => {
      // steel, black with scale, browned where it is hottest: it throws little back, and mirrors the hole softly at a low angle
      // (the rest is black iron and its balls are dull with soot, chosen; and for an eye in the fire it is darker still: it stands before the darkest of the shop, which that eye sees as black. So is it here; chosen)
      const smooth = part.greaterThan(2.3).toVar(), black = part.greaterThan(2.1).and(part.lessThan(2.3)).toVar(), wear = mx_noise_float(p.mul(vec3(40, 40, 40))).mul(0.5).add(mx_noise_float(p.mul(170)).mul(0.3)).toVar(), base = select(smooth, vec3(0.17, 0.162, 0.152), select(black, vec3(0.036, 0.032, 0.030), mix(vec3(0.115, 0.108, 0.105), vec3(0.16, 0.095, 0.06), smoothstep(-0.1, 0.4, wear.add(exp(r.sub(R).div(-0.10)).mul(0.5)))))).mul(wear.mul(0.4).add(1)).toVar(), d = reflect(v.negate(), n).toVar(), matt = select(smooth, float(0.20), float(1)).toVar();
      const t = p.z.div(max(d.z.negate(), 1e-3)).toVar(), hit = length(p.xy.add(d.xy.mul(t))), soft = t.mul(select(smooth, float(0.20), float(0.35))).add(0.01).toVar(), fire = smoothstep(float(R).add(soft), float(R).sub(soft).max(0), hit).mul(min(float(R).div(soft), 1).pow(2)).mul(select(d.z.lessThan(-0.01).and(p.z.greaterThan(0.001)), float(1), float(0))), f = base.add(vec3(1).sub(base).mul(pow(float(1).sub(max(dot(n, v), 0)), 5)).mul(select(black, float(0.15), float(0.5))));
      c.assign(base.mul(matt).mul(L.mul(fromHole(p, n).add(spill(max(r.sub(R), 0)).mul(max(dot(n.xy, p.xy.div(max(r, 1e-3))).negate(), 0).mul(0.9).add(max(n.z, 0).mul(0.2)).add(0.05)))).add(cool(n))).add(f.mul(L).mul(fire)).add(vec3(dusk).mul(0.5).mul(smoothstep(0.55, 0.95, dot(d, vec3(-0.42, 0.55, 0.72)))).mul(f)));
      c.mulAssign(select(smooth.or(black), mix(float(1), select(smooth, float(0.10), float(0.20)), smoothstep(0.02, -0.06, cameraPosition.z)), float(1)));
    }).Else(() => { const o = p.sub(vec3(0, 0, 3)); c.assign(room({ o: cameraPosition, d: v.negate(), spread: float(0.0155) })); });
    return c;
  })();
  const mesh = K.mesh(m); scene.add(mesh);

  // what the doors hide of the glass behind them: a line of sight that passes the mouth's front edge, or its back one, outside it (seen aslant, a blurred edge is the wider)
  const on = uniform(0), screen = { on, seen: ({ eye, way, at, soft }) => Fn(() => {
    // (where the line passes the middle of the worn edge: k: how much farther it goes there than straight in, along the way out of the hole)
    const down = max(way.z.negate(), 1e-4).toVar(), pass = z => { const t = eye.z.sub(z).div(down).toVar(), h = mouth(eye.xy.add(way.xy.mul(t))).toVar(), k = sqrt(dot(way.xy, h.xy).div(down).pow2().add(1)).toVar(), w = soft(t).mul(length(way)).mul(k).toVar(), edge = float(ROUND).mul(float(1).sub(k)); return select(at.z.lessThan(z), smoothstep(edge.add(w), edge.sub(w), h.z), float(1)); };
    const share = select(way.z.lessThan(-1e-3).and(eye.z.greaterThan(0)), pass(float(-ROUND)).mul(pass(S.thick.negate().add(ROUND))), float(1)).toVar(), c = vec3(0).toVar(); If(share.greaterThan(0.001).and(share.lessThan(0.999)), () => { c.assign(surroundings({ origin: vec3(at.xy, min(at.z, S.thick.negate())), dir: normalize(way), spread: float(0.003) })); }); return vec4(c, share);
  })() };
  return { mesh, clock, heat, tube: lampOn, surroundings, light, burning, screen, become, broken, brokenAt, rough, shape: S, over: L, mouth, room, fromHole, spill, sky };
}
// what little light the shop sends back, over pi: cool from the window side, warm from below (chosen)
const cool = n => vec3(26, 36, 58).mul(max(dot(n, vec3(-0.45, 0.60, 0.66)), 0)).add(vec3(6, 5, 4.6));

// The shop, the fire or the pot: what the glass and what lies on it see round them, whichever they are in.
// lens: { aperture, focus } (uniforms, m): what is seen through the glass, or in it, is as far out of focus as what is seen past it. The light of one point of the picture comes from all over the lens,
// meets where that is focused, which is the glass, and spreads again behind it: by half the lens's width for every length as long as the way from it (half: spread is to either side)
export function createWorld({ shop, fire, lens }) {
  const inside = uniform(0), blurred = spread => length(vec2(spread, lens.aperture.div(lens.focus.mul(2))));
  return { inside, shop, fire,
    surroundings: (caustics, except) => ({ origin, dir, spread: sharp, width }) => Fn(() => { const c = vec3(0).toVar(), spread = blurred(sharp).toVar(); If(inside.greaterThan(0.5), () => { c.assign(fire.surroundings({ origin, dir, spread })); }).Else(() => { c.assign(shop.surroundings(caustics, except)({ origin, dir, spread, width })); }); return c; })(),
    light: ({ point, normal }) => Fn(() => { const c = vec3(0).toVar(); If(inside.greaterThan(0.5), () => { c.assign(fire.light({ point, normal })); }).Else(() => { c.assign(shop.light({ point, normal, except: 'piece' })); }); return c; })(),
  };
}
