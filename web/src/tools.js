// The tools, which move by themselves: tweezers that hold the nose while it is twisted, jacks for the neck and the mouth, a wooden paddle for the foot, and the second rod
// (the punty). Each is one tool, made as it is made: two blades and the bow that joins them. All of them live in the piece's frame (y up the pipe, its end at 0).
//
// Each is drawn twice: whole, in the shop, where the lens blurs it as it does everything; and, near the glass, in the glass's own sharp pass, where it can
// stand in front of the glass or behind it. What the glass itself shows of it, through a wall or as a mirror, is a third, plain one (rods.js, solids).
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { blackbody } from 'daedala/solvers/glassoptics';
import { createBreak } from './break.js';
import { broken, jacked } from './cords.js';
import { KNOCKED } from './ends.js';
import { refuse } from './refuse.js';
import { ROD, RUBBED, besideNeck, heldThings, looks, solids, turnedRod } from './rods.js';
import { createTorch } from './torch.js';

const { Discard, abs, float, length, positionView, positionWorld, uniform } = TSL, X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), mixn = (a, b, t) => a + (b - a) * t, soft = t => { t = Math.min(Math.max(t, 0), 1); return t * t * (3 - 2 * t); };

// A bar with flat faces and soft edges, drawn through rows of [x, y, half thick, half wide (along z), look]: its line lies in the plane z = 0.
// edge: how round its edges are (m); crown: how far its broad faces swell (a share of how thick it is). look: a list, or (m from its inner face, m from its outer one) => that
function strip(rows, { edge = 0.0008, crown = 0.12 } = {}) {
  const P = [], N = [], L = [], I = [], n = rows.length, faces = [-0.55, 0, 0.55], around = 4 * 4 + 2 * faces.length, put = (p, q, l) => { P.push(...p); N.push(...q); L.push(...l); };
  rows.forEach(([x, y, h, w, look], i) => {
    const a = rows[Math.max(i - 1, 0)], b = rows[Math.min(i + 1, n - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], e = Math.min(edge, 0.9 * h, 0.9 * w);   // (across the thickness: [t1, -t0])
    const round = (z, d, nz, nd) => { const k = 1 + crown * (1 - (z / w) ** 2), tilt = Math.abs(nd) > 0.5 ? 2 * crown * h * z / (w * w) * Math.sign(nd) : 0, m = Math.hypot(nz + tilt * Math.abs(nd), nd); put([x + t[1] * d * k, y - t[0] * d * k, z], [t[1] * nd / m, -t[0] * nd / m, (nz + tilt * Math.abs(nd)) / m], typeof look === 'function' ? look(h + d, h - d) : look); };
    for (const [sz, sd, from] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]]) { for (let k = 0; k < 4; k++) { const an = (from + k * 30) * Math.PI / 180, c = Math.cos(an), s = Math.sin(an); round(sz * (w - e) + e * c, sd * (h - e) + e * s, c, s); } if (from === 0) for (const f of [...faces].reverse()) round(f * w, h, 0, 1); if (from === 180) for (const f of faces) round(f * w, -h, 0, -1); }
  });
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < around; j++) { const a = i * around + j, b = i * around + (j + 1) % around, c = a + around, d = b + around; I.push(a, b, c, b, d, c); }
  for (const [i, s] of [[0, -1], [n - 1, 1]]) { const a = rows[Math.max(i - 1, 0)], b = rows[Math.min(i + 1, n - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, q = [s * (b[0] - a[0]) / l, s * (b[1] - a[1]) / l, 0], c = P.length / 3; const mid = typeof rows[i][4] === 'function' ? rows[i][4](rows[i][2], rows[i][2]) : rows[i][4]; put([rows[i][0], rows[i][1], 0], q, mid); for (let j = 0; j < around; j++) { const k = 3 * (i * around + j); put([P[k], P[k + 1], P[k + 2]], q, mid); } for (let j = 0; j < around; j++) I.push(...(s > 0 ? [c, c + 1 + j, c + 1 + (j + 1) % around] : [c, c + 1 + (j + 1) % around, c + 1 + j])); }
  const g = new THREE.BufferGeometry(); for (const [k, v, m] of [['position', P, 3], ['normal', N, 3], ['look', L, 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, m)); g.setIndex(I); return g;
}
const span = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n)), steel = up => (inner, outer) => [2, up, inner * 1e3, -outer * 1e3];   // (steel: the look of a bar of tool steel, rods.js, so far up from its points: 1 at the heel of its blade)

// ---------------------------------------------------------------- the jacks: half of them, the other half is its mirror image (m; all chosen, a common pair 36 cm long)
// The points at 0, the bow at y = LONG. Closed, the points touch; opened, each half swings about the middle of the bow. A blade is broad seen from the side, as a knife is, and thin along the
// pipe, so that its rounded inner edge goes into a groove; the bow behind it is a strip that lies the other way
const IRON = 0, J = { long: 0.357, blade: 0.208, in: [0.0003, 0.0088], thick: [0.0012, 0.0076], wide: [0.0008, 0.0064] };   // (in: how far each blade's inner edge is from the middle, at the point and at the heel; thick, wide: half its size across the opening and along the pipe)
const jackHalf = () => strip([
  ...span(30, q => { const h = mixn(...J.thick, q), w = mixn(...J.wide, q); return [mixn(...J.in, q) + h, J.blade * q, h, w, steel(q)]; }),
  ...span(9, q => [mixn(J.in[1] + J.thick[1], 0.0176, soft(q)), J.blade + 0.0008 + 0.0195 * q, mixn(J.thick[1] - 0.0002, 0.0014, soft(q * 1.25)), mixn(J.wide[1] - 0.0002, 0.0140, soft(q * 1.1 - 0.05)), steel(1.02)]),
  ...span(12, q => [mixn(0.0178, 0.0300, soft(q * 0.94 + 0.03)), mixn(0.231, 0.322, q), 0.0014, 0.0140, steel(1.02)]),
  ...span(16, q => { const a = q * Math.PI / 2; return [0.0300 * Math.cos(a), 0.3245 + (J.long - 0.3245) * Math.sin(a), 0.0014, 0.0140, steel(1.02)]; }),
], { edge: 0.0010, crown: 0.13 });
// ---- the tweezers: two strips of spring steel, joined at the back, whose end is round, and bowed apart between there and the points (y back from them)
const T = { long: 0.205, pad: 0.052, in: [0.0002, 0.0066], thick: [0.0008, 0.0010], wide: [0.0030, 0.0046] };
const tweezerHalf = () => strip([
  ...span(12, q => [mixn(...T.in, q) + mixn(...T.thick, q), T.pad * q, mixn(...T.thick, q), mixn(...T.wide, q), steel(0.60 * q)]),
  ...span(34, q => { const y = mixn(T.pad + 0.004, T.long, q), k = (y - T.pad) / (T.long - T.pad); return [0.0011 + 0.0066 * (1 - soft((k - 0.38) / 0.40)) + 0.0050 * Math.sin(Math.min(k * 1.40, 1) * Math.PI), y, 0.0011, mixn(0.0047, 0.0080, soft(k * 1.6)) * Math.sqrt(Math.max(1 - Math.max((y - T.long + 0.008) / 0.0085, 0) ** 2, 0.08)), steel(mixn(0.60, 0.95, Math.min(k * 1.5, 1)))]; }),
], { edge: 0.0006, crown: 0.10 });
// ---- the shears: two slim halves that cross at a screw (m; all chosen, beside those of gather/05). Half of them: its blade on the x > 0 side, y from the screw, down to its rounded point at -reach; past the screw it goes over to the other side and out along its shank. And there
// a loop for a finger, of round bar: LOOP: its middle past the shank's end and aside of it, half as wide and half as long as it is, as thick as the bar (half of it). A phone held upright sees them. The two lie back to back: this one fills z from 0 to its thickness, flat where the other slides on it, and on its far side ground down in a bevel to an edge that is a quarter of a millimetre thick and worn round, so that some of it always faces what is between the blades.
// Closed, each edge goes past the other by a millimetre
const SHEARS = { reach: 0.046, long: 0.075, past: 0.0005 }, LOOP = { on: 0.0105, aside: 0.0070, wide: 0.0115, long: 0.0145, bar: 0.0022 };
const shearHalf = () => {
  // [y, its edge, its back (x), how thick, how wide the bevel is, how thick the edge still is, how bare its steel is (1: as dark as it was forged)]
  const blade = q => -SHEARS.past + 0.0056 * Math.sin(Math.PI / 2 * Math.min(q / 0.42, 1)) ** 0.75 + 0.0010 * q + 0.0002, rows = [
    ...span(34, q => { const e = q ** 1.35, p = mixn(0.0009, 0.0017, soft(e * 2.4)) * mixn(0.4, 1, soft(e * 12)); return [mixn(-SHEARS.reach, -0.0070, e), -SHEARS.past, blade(e), p, Math.min(0.0024, 0.55 * (blade(e) + SHEARS.past)), 0.00025, 0]; }),
    ...span(16, q => { const k = soft(q), on = -0.0066 + 0.0216 * q, middle = mixn(0.0027, -0.0056, k), half = mixn(0.0035, 0.0027, soft(q * 1.1)) + 0.0017 * Math.exp(-(((on + 0.0004) / 0.0036) ** 2)); return [on, mixn(-SHEARS.past, middle - half, soft(q * 4.5)), middle + half, mixn(0.0017, 0.0024, k), mixn(0.0024, 0.0006, soft(q * 4)), mixn(0.00025, 0.0011, soft(q * 4)), soft(q * 3)]; }),
    ...span(14, q => { const middle = -0.0057 - 0.0036 * Math.sin(q * Math.PI / 2), half = mixn(0.0027, 0.0022, q); return [0.0154 + (SHEARS.long - 0.0154) * q, middle - half, middle + half, mixn(0.0024, 0.0036, q), 0.0006, mixn(0.0011, 0.0022, q), 1]; })];
  const P = [], N = [], L = [], I = []; let around = 0; for (const [y, x0, x1, p, b, e, dark] of rows) {
    // round it once, [x, z, and which way it faces there]: the flat, from the back to the edge; the edge; the bevel, that swells a little; the outer face; and the back, rounded
    const r = Math.min(0.0006, p * 0.42, (x1 - x0) * 0.2), w = Math.min(b, x1 - x0 - r * 1.2), up = p - e, l = Math.hypot(up, w), nx = -up / l, nz = w / l, turn = (x, z, a) => { const c = nx * Math.cos(a) - nz * Math.sin(a), s = nx * Math.sin(a) + nz * Math.cos(a); return [x, z, c, s]; }, steel_ = (bare, from) => [2, mixn(bare, 1.0, dark), Math.max(from, 0) * 1e3, -Math.max(x1 - x0 - from, 0) * 1e3];
    // (the flat is ground bare in a band along the edge, 2 mm wide, where the other blade rubs it)
    const flat = Math.min(0.0020, (x1 - x0) * 0.5), ring = [...[[x1 - r, 1.0], [mixn(x1 - r, x0 + flat, 0.6), 1.0], [x0 + flat * 1.25, 0.98], [x0 + flat * 0.8, 0.72], [x0 + flat * 0.4, 0.66], [x0, 0.66]].map(([x, bare]) => [x, 0, 0, -1, steel_(bare, x - x0)]), ...[[0, -1, -0.10], [0.45, -0.99, 0.12], [0.85, -0.86, 0.50]].map(([k, c, s]) => [x0 + (k > 0.8 ? 0.00004 : 0), e * k, c, s, steel_(0.66, 0)]), ...[0.02, 0.2, 0.5, 0.8, 1].map(k => [...turn(x0 + w * k, e + up * k + 0.05 * up * Math.sin(k * Math.PI), 0.10 - 0.16 * k), steel_(0.66, w * k)]),
      ...[0, 0.5, 1].map(k => [mixn(x0 + w, x1 - r, k), p, 0, 1, steel_(0.98, 0.002)]), ...[30, 60, 90].map(d => { const c = Math.sin(d * Math.PI / 180), s = Math.cos(d * Math.PI / 180); return [x1 - r + r * c, p - r + r * s, c, s, steel_(0.98, 0.002)]; }), ...[0, 30, 60, 90].map(d => { const c = Math.cos(d * Math.PI / 180), s = -Math.sin(d * Math.PI / 180); return [x1 - r + r * c, r + r * s, c, s, steel_(0.98, 0.002)]; })];
    around = ring.length; for (const [x, z, c, s, look] of ring) { P.push(x, y, z); N.push(c, 0, s); L.push(...look); }
  }
  const n = rows.length; for (let i = 0; i < n - 1; i++) for (let j = 0; j < around; j++) { const a = i * around + j, b = i * around + (j + 1) % around; I.push(a, b, a + around, b, b + around, a + around); }
  // (it narrows and bends as it goes: so what faces across it leans a little along it too)
  for (let i = 0; i < n; i++) for (let j = 0; j < around; j++) { const k = i * around + j, a = Math.max(i - 1, 0) * around + j, b = Math.min(i + 1, n - 1) * around + j, t = [0, 1, 2].map(c => P[3 * b + c] - P[3 * a + c]), d = (t[0] * N[3 * k] + t[1] * N[3 * k + 1] + t[2] * N[3 * k + 2]) / (t[0] ** 2 + t[1] ** 2 + t[2] ** 2), v = [0, 1, 2].map(c => N[3 * k + c] - d * t[c]), l = Math.hypot(...v); for (let c = 0; c < 3; c++) N[3 * k + c] = v[c] / l; }
  // its point is closed: left open, one looked through it at the glass behind
  { const from = P.length / 3; for (let j = 0; j < around; j++) { P.push(...P.slice(3 * j, 3 * j + 3)); N.push(0, -1, 0); L.push(...L.slice(4 * j, 4 * j + 4)); if (j > 0 && j < around - 1) I.push(from, from + j + 1, from + j); } }
  // the loop, an oval ring, met by the end of the shank on its inner side
  { const n = 56, m = 12, from = P.length / 3, x0 = -0.0093 - LOOP.aside, y0 = SHEARS.long + LOOP.on, z0 = 0.0020; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, l = Math.hypot(LOOP.long * Math.cos(a), LOOP.wide * Math.sin(a)), ox = LOOP.long * Math.cos(a) / l, oy = LOOP.wide * Math.sin(a) / l; for (let j = 0; j < m; j++) { const b = j / m * Math.PI * 2, c = Math.cos(b), s = Math.sin(b); P.push(x0 + LOOP.wide * Math.cos(a) + LOOP.bar * c * ox, y0 + LOOP.long * Math.sin(a) + LOOP.bar * c * oy, z0 + LOOP.bar * s); N.push(c * ox, c * oy, s); L.push(2, 1.0, 2, -2); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = from + i * m + j, b = from + i * m + (j + 1) % m, c = from + ((i + 1) % n) * m + j, d = from + ((i + 1) % n) * m + (j + 1) % m; I.push(a, c, b, b, c, d); } }
  const g = new THREE.BufferGeometry(); for (const [k, v, m] of [['position', P, 3], ['normal', N, 3], ['look', L, 4]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, m)); g.setIndex(I); return g;
};
// (its screw: 4.4 mm wide, all but flush, with a slot; seen from the side that lies toward the nub, z < 0)
const screw = () => { const g = looks(new THREE.LatheGeometry([[0.00001, 0.00042], [0.0014, 0.00040], [0.0019, 0.00030], [0.0022, 0.00010], [0.0022, -0.0008]].map(p => new THREE.Vector2(...p)), 28), [2, 0.93, 2, -2]).toNonIndexed(), slot = looks(new THREE.BoxGeometry(0.00055, 0.0001, 0.0037), [2, 0.05, 2, -2]).toNonIndexed().translate(0, 0.00041, 0), out = new THREE.BufferGeometry(); for (const [k, m] of [['position', 3], ['normal', 3], ['look', 4]]) out.setAttribute(k, new THREE.Float32BufferAttribute([...g.attributes[k].array, ...slot.attributes[k].array], m)); return out.rotateX(-Math.PI / 2).rotateZ(0.5).translate(0, 0, -0.0018); };
// ---- the paddle: a cherry board, its broad face to the glass (x = 0 is that face; y along it toward the handle, 0 where the glass is pressed). Years of hot glass have burnt its edges round and eaten at its
// corners; only where the glass lies is it still flat (its size and its wear are chosen)
const BOARD = { thick: 0.016, wide: 0.050, low: -0.050, high: 0.042, long: 0.36 };
// (smooth random hills, one to a unit, -1 to 1)
const hills = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = soft(x - i), v = soft(y - j), w = soft(z - k), h = (a, b, c) => { const s = Math.sin((i + a) * 127.1 + (j + b) * 311.7 + (k + c) * 74.7) * 43758.5453; return 2 * (s - Math.floor(s)) - 1; }, row = (b, c) => mixn(h(0, b, c), h(1, b, c), u); return mixn(mixn(row(0, 0), row(1, 0), v), mixn(row(0, 1), row(1, 1), v), w); };
const paddle = () => {
  const { thick, wide, low, high, long } = BOARD, H = thick / 2, E = 0.0042, ROUND = 0.015, arc = (d, r) => (d >= r ? 0 : r * (1 - Math.sqrt(1 - (1 - d / r) ** 2))), across = y => mixn(wide - arc(y - low, ROUND), 0.0145, soft((y - high) / 0.046)), P = [], L = [], I = [];
  // row by row from its end: [y, half how thick, half how wide]; the first few close the end itself
  const end = H - E, rows = [[0.02, 0], [0.35, 0], [0.7, 0], [1, 0]].map(([k]) => [low, end * k, across(low) - end * (1 - k)]), to = (from, upto, step) => { for (let y = from; y < upto; y += step) rows.push([y, H - arc(y - low, E), across(y)]); };
  for (let q = 1; q <= 5; q++) { const y = low + E * (1 - Math.cos(q * Math.PI / 10)); rows.push([y, H - arc(y - low, E), across(y)]); } to(low + E + 0.0012, 0.108, 0.0018); to(0.108, long, 0.006);
  const ring = (h, w) => { const e = Math.min(E, h * 0.96), out = [], line = (x0, z0, x1, z1, n) => { for (let i = 0; i < n; i++) out.push([mixn(x0, x1, i / n), mixn(z0, z1, i / n)]); }, turn = (x, z, a) => { for (let i = 0; i < 6; i++) { const q = (a + i * 15) * Math.PI / 180; out.push([x + e * Math.cos(q), z + e * Math.sin(q)]); } };
    line(h, e - w, h, w - e, 30); turn(h - e, w - e, 0); line(h - e, w, e - h, w, 4); turn(e - h, w - e, 90); line(-h, w - e, -h, e - w, 30); turn(e - h, e - w, 180); line(e - h, -w, h - e, -w, 4); turn(h - e, e - w, 270); return out; };
  for (const [y, h, w] of rows) for (const [x, z] of ring(h, w)) P.push(x - H, y, z);
  const n = P.length / 3 / rows.length; for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n; j++) { const a = i * n + j, b = i * n + (j + 1) % n; I.push(a, a + n, b, b, a + n, b + n); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
  const p = g.attributes.position, N = g.attributes.normal; for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i), burnt = 1.15 - 1.1 * soft((y - 0.026) / 0.052) - 0.80 * soft((-x - 0.0060) / 0.0090) * soft((y - low - 0.012) / 0.030), k = Math.min(Math.max(burnt, 0.12), 1), brown = nx > 0.6 ? 0.62 * soft((Math.hypot(y, z) - 0.031) / 0.018) : 0, flat = nx > 0.9 ? mixn(0.12, 1, soft((Math.hypot(y, z) - 0.030) / 0.012)) : 1, corner = soft((1 - Math.max(Math.abs(nx), Math.abs(ny), Math.abs(nz))) / 0.22);
    const d = k * flat * (0.00050 * hills(x * 80, y * 62, z * 80) + 0.00026 * hills(x * 230 + 5, y * 170, z * 230)) - corner * (0.0005 + k * (0.0026 * Math.max(hills(x * 60 + 3, y * 47, z * 60) + 0.1, 0) + 0.0012 * Math.max(hills(x * 150, y * 125 + 4, z * 150), 0)));
    p.setXYZ(i, x + nx * d, y + ny * d, z + nz * d); L.push(1, burnt - brown, mixn(0.95, 0.4, soft((y - 0.07) / 0.08)), 0); }
  g.setAttribute('look', new THREE.Float32BufferAttribute(L, 4)); g.computeVertexNormals(); return g;
};

export function createTools({ world, bright, optics, hold, pipeHold, ...rest }) {
  refuse('createTools', rest);
  const reach = uniform(0.12), about = uniform(new THREE.Vector3()), { lens } = world, blurred = lens.held;   // (drawn sharp only within `reach` of here, shop coordinates, and only where the lens would hold it so, to within `blurred` pixels: farther off the shop's own copy goes soft, and the one goes over into the other: stage.js. That is
  // drawn behind the glass: so in a shot where a tool stands close before the glass it has to be let more blurred: `blurred` of film.js, in pixels of a picture 900 high. Counted in a dense screen's own, a blade that stood nearer than the glass ended in a square, sawn off)
  // (the torch's flame is light like the shop's own: the glass is to see it, and is made after this)
  const torch = createTorch({ world, hold }), room = world.surroundings; world.surroundings = (caustics, except = null) => { const f = room(caustics, except); return except === 'piece' ? q => f(q).add(torch.seen(q)) : f; };
  const sharp = () => Discard(length(positionWorld.sub(about)).greaterThan(reach).or(lens.aperture.mul(lens.pixels).mul(abs(float(1).div(lens.focus).add(float(1).div(positionView.z)))).greaterThan(blurred))), far = heldThings({ world, bright }), near = heldThings({ world, bright, keep: sharp }), touching = [heldThings({ world, bright, keep: sharp, beside: true }), heldThings({ world, bright, beside: true })];   // (touching: the same for the tools that hold the neck and cut it, which are lit by it: rods.js)
  // the box that a thing fills, in its own frame, and that frame in the shop, for whoever draws how fast it goes (smear.js). WIDER: m, or its own skin would lie on the box's
  const WIDER = 0.0012, corner = new THREE.Vector3(), boxOf = g => { const low = [1e9, 1e9, 1e9], high = [-1e9, -1e9, -1e9]; g.updateWorldMatrix(true, false); for (const c of g.children) { c.updateMatrix(); const b = c.geometry.boundingBox ?? (c.geometry.computeBoundingBox(), c.geometry.boundingBox); for (let j = 0; j < 8; j++) { corner.set(j & 1 ? b.max.x : b.min.x, j & 2 ? b.max.y : b.min.y, j & 4 ? b.max.z : b.min.z).applyMatrix4(c.matrix).toArray().forEach((q, k) => { low[k] = Math.min(low[k], q - WIDER); high[k] = Math.max(high[k], q + WIDER); }); } } return { matrix: g.matrixWorld, low, high }; };
  // one thing in both passes: its parts, [{ geometry, side }] (side -1: its mirror image)
  const both = (parts, made = [near, far]) => {
    const o = [[made[0], hold], [made[1], pipeHold]].map(([m, to]) => { const g = new THREE.Group(); for (const { geometry, side = 1 } of parts) { const mesh = new THREE.Mesh(geometry, m); mesh.frustumCulled = false; mesh.scale.x = side; g.add(mesh); } g.visible = false; to.add(g); return g; });
    return { show(on) { for (const g of o) g.visible = on; }, each(f) { o.forEach(f); }, body: () => (o[1].visible ? boxOf(o[1]) : null) };
  };
  // two halves that swing about the back of the tool, `long` from its points; and the same two for the glass to see
  const pair = (geometry, S, made) => { const g = geometry(); g.translate(0, -S.long, 0); const o = both([{ geometry: g, side: 1 }, { geometry: g, side: -1 }], made), flat = S.blade ?? S.pad, slope = v => (v[1] - v[0]) / flat, B = solids.blades, m = new THREE.Matrix4();
    // inner(y), outer(y): how far from the middle its blades' faces are, `y` up from the points, when closed
    return { ...o, S, inner: y => S.in[0] + slope(S.in) * y, outer: y => S.in[0] + 2 * S.thick[0] + (slope(S.in) + 2 * slope(S.thick)) * y,
      // at: the tool's own frame in the piece's; turn: how far each half is opened (radians)
      pose(at, turn) { o.show(true); o.each(q => { q.position.copy(at.position); q.quaternion.copy(at.quaternion); q.children.forEach((c, i) => { c.position.set(0, S.long, 0); c.rotation.z = i ? -turn : turn; }); });
        B.on.value = B.steel.value = 1; B.into.value.copy(m.compose(at.position, at.quaternion, ONE).invert()); B.x.value.set(S.in[0] + S.thick[0] + turn * S.long, slope(S.in) + slope(S.thick) - turn, 0, 0); B.size.value.set(S.thick[0], slope(S.thick), S.wide[0], slope(S.wide)); B.long.value = flat; } }; };
  const ONE = new THREE.Vector3(1, 1, 1), m4 = new THREE.Matrix4(), at = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }, q1 = new THREE.Quaternion(), way = (around, tip) => at.quaternion.setFromAxisAngle(Y, around).multiply(q1.setFromAxisAngle(X, tip)), v = new THREE.Vector3(), q3 = new THREE.Vector3();
  const jacks = pair(jackHalf, J), tweezers = pair(tweezerHalf, T, touching), board = both([{ geometry: paddle() }]);
  const rod = both([{ geometry: looks(turnedRod([[0.0001, 0], [ROD - 0.0007, 0], [ROD, 0.0008], [ROD, 1.42], [0.0001, 1.42]], { rough: 0.00012, free: y => soft((y - 0.02) / 0.02) }), [IRON, RUBBED, 0, 2]) }]), burner = both([{ geometry: torch.body }]);

  // (the lump of clear glass that the second rod carries off when it has been knocked loose, as ends.js has it. It is only seen far behind, out of focus)
  const lump = both([{ geometry: looks(new THREE.LatheGeometry(KNOCKED.map(p => new THREE.Vector2(...p)), 40), [0, 0, 1, 0]) }]);
  // (the shears: their two halves, the second the first turned half round its length, so that they lie back to back; and their screw)
  const halves = both([{ geometry: shearHalf() }, { geometry: shearHalf().rotateY(Math.PI) }, { geometry: screw() }], touching);
  // the glass of the nub and its neck, as the two tools that touch it see it (rods.js): as thick as its outline is there, and as bright as a black body as hot as it is half way in, all but a quarter (the colour drawn out over it is dense; chosen)
  const lit = new THREE.Vector3(), glows = () => { const { nub } = world.piece.ends, N = besideNeck; if (!nub?.skin.length) return; const S = nub.skin, y0 = S[0][1], step = (S.at(-1)[1] - y0) / (N.of.length - 1); N.on.value = 1; N.step.value = step; N.from.value.set(0, y0, 0).applyMatrix4(pipeHold.matrixWorld); N.way.value.set(0, 1, 0).transformDirection(pipeHold.matrixWorld);
    let i = 0; N.of.forEach((q, k) => { const y = y0 + k * step; while (i < S.length - 2 && S[i + 1][1] < y) i++; const [a, b] = [S[i], S[i + 1]], x = Math.min(Math.max((y - a[1]) / Math.max(b[1] - a[1], 1e-9), 0), 1); lit.set(...blackbody(mixn(a[2], b[2], x))).multiplyScalar(0.75); q.set(lit.x, lit.y, lit.z, mixn(a[0], b[0], x)); }); };
  // a thing that has a line of its own in the shop ({ at, along }), while the piece goes another way: put there, `y` along it, in the frame of whatever it hangs in
  const into = new THREE.Matrix4(), there = new THREE.Quaternion(), onOwn = (g, own, y) => { into.copy(g.parent.matrixWorld).invert(); g.position.copy(own.at).addScaledVector(own.along, y).applyMatrix4(into); g.quaternion.copy(g.parent.getWorldQuaternion(there).invert()).multiply(there.setFromUnitVectors(Y, own.along)); return g; };

  // how wide the piece is at a height, as recorded
  const wideAt = y => { const { shape: s, meta } = world.piece.recording, J = meta.M + 1; let i = 0; while (i < meta.N && s.y[(i + 1) * J] <= y) i++; const a = i * J, b = Math.min(i + 1, meta.N) * J; return mixn(s.r[a], s.r[b], Math.min(Math.max((y - s.y[a]) / Math.max(s.y[b] - s.y[a], 1e-9), 0), 1)); };
  const snap = createBreak({ world, bright, hold }), all = [jacks, tweezers, board, rod, lump, halves, burner], hide = () => { for (const o of all) o.show(false); snap.hide(); torch.hide(); broken.on.value = 0; solids.blades.on.value = besideNeck.on.value = 0; const { on, s } = world.piece.ends.groove; jacked.on.value = on; jacked.s.value = s; };   // (every moment starts with this)
  const NAMED = { jacks, tweezers, board, rod, lump, halves, burner };
  tweezers.show(true);   // (until the first hide(): so that what draws the tools is made with the glass's shaders, before the film begins)
  return {
    reach, about, blurred, wideAt, hide, bodies: () => Object.entries(NAMED).flatMap(([key, o]) => { const b = o.body(); if (!b) return []; if (o === tweezers && typeof world.piece.parts.nub?.cut === 'number') b.low[1] -= 0.012; return [{ key, ...b }]; }),   // (and what has been cut off goes with the tweezers that hold it)
    hideRing() {},   // (the ring of glass that stayed on the pipe is part of the glass now: a shot asks for it with glass: () => ({ parted: { away } }))
    // held on the nub that the nose ends in (ends.js), or with none on the nose itself. tip: the piece's (y); bite: how far past the nub's waist, or into the nose, the points reach; gap: half the opening
    // at the points (none: sunk into the glass's sides, which is what the recording holds still); around: which way they lie, about the axis; tilt: how far their back is out of line with the piece, away from the eye for more than 0; away: drawn back along
    // themselves; open: farther apart at the points, each (m). (When the nub has been cut off they go where it goes: its height is the glass's own, `away` of ends.js)
    tweezers({ tip, bite = null, gap = null, around = 0, tilt = 0, away = 0, open = 0, ...odd }) {
      refuse('tweezers', odd); const { nub } = world.piece.ends; bite ??= nub ? 0.0004 : 0.0032; gap ??= nub ? nub.r - 0.0003 : wideAt(tip + 0.0006) - 0.0011; way(around, Math.PI + tilt); at.position.set(0, (nub ? nub.y : tip) + bite, 0).addScaledVector(v.set(0, 1, 0).applyQuaternion(at.quaternion), away); tweezers.pose(at, (gap + open - T.in[0]) / T.long); glows();
    },
    // the shears on the neck behind the nub, where it will part (ends.js), which has to be drawn out for them. around, lean: which way their handles lie, as the jacks'; open: how far each half is turned from closed (radians); away: drawn back along themselves; past: how much blade is beyond the neck; turned: about their own
    // length (radians; 0: they cut square to it); behind: a little nearer to the piece than that (m)
    shears({ around = 0, lean = 0, open = 0, away = 0, past = 0.029, turned = 0, behind = 0, ...odd }) {
      refuse('shears', odd); const { nub } = world.piece.ends; if (!nub?.neck) throw new Error('shears cut the nub off by its neck, and it has none'); way(around, lean - Math.PI / 2).multiply(q1.setFromAxisAngle(Y, turned)); at.position.set(0, nub.neck + behind, 0).addScaledVector(v.set(0, 1, 0).applyQuaternion(at.quaternion), SHEARS.reach - past + away);
      halves.show(true); halves.each(g => { g.position.copy(at.position); g.quaternion.copy(at.quaternion); const [a, b] = g.children; a.rotation.z = open; b.rotation.z = -open; }); glows();
    },
    // or its points brought to the side of the piece, to wet a neck or to knock on the pipe. y, r: where to (r: m from the axis); around: which way its back lies (as the jacks' handle; T.above); lean: up
    // the pipe; roll: turned about its own length (radians; 0: it opens across the pipe, a quarter turn: along it); away: how far off it still is; open: m between the points. -> where they are
    // own: the line the piece was on when they came, if it has left that (they hang where the piece is: in the frame of pipeHold, as every tool does)
    // swing: how far they are lifted about their far end, where they are held (radians): so one taps with them
    point({ y, r, around = 0, lean = 0, roll = 0, away = 0, open = 0.0014, swing = 0, own = null, ...odd }) {
      refuse('point', odd); way(around, lean + swing - Math.PI / 2).multiply(q1.setFromAxisAngle(Y, roll)); const out = r + away + T.long * (Math.cos(lean) - Math.cos(lean + swing)); at.position.set(-Math.sin(around) * out, y + T.long * (Math.sin(lean) - Math.sin(lean + swing)), -Math.cos(around) * out); if (own) { into.copy(pipeHold.matrixWorld).invert().multiply(m4.compose(own.at, there.setFromUnitVectors(Y, own.along), ONE)); at.position.applyMatrix4(into); at.quaternion.premultiply(q1.setFromRotationMatrix(into)); } tweezers.pose(at, (open / 2 - T.in[0]) / T.long); if (away > 0.020) solids.blades.on.value = 0; return at.position;   // (drawn back farther than that, their two points stood in the window that the glass mirrors, as hard and black as dirt, right through the next second: the glass is not shown them any more; chosen)
    },
    // the way round to what is `over` past straight up (radians, toward the eye), as `around` counts it
    above(over = 0, own = null) { return -Math.PI / 2 - snap.top(over, own); },
    // closed on a neck from the side, square to the pipe. y: where; r: how far from the axis the blades' insides are (none: on the glass); around: which way the handle lies (0: away from the eye, toward -z); lean: up the
    // pipe, or down it; past: how much blade is beyond the neck; away: drawn back along themselves; off: how far each blade still is from the glass; sink: how far their edges lie in it (m)
    jacksRound({ y, r = wideAt(y), around = 0, lean = 0, past = 0.075, away = 0, off = 0, sink = 0.0004, ...odd }) {
      refuse('jacksRound', odd); way(around, lean - Math.PI / 2); at.position.set(0, y, 0).addScaledVector(v.set(0, 1, 0).applyQuaternion(at.quaternion), away - past); jacks.pose(at, Math.max((r + off - sink - jacks.inner(past)) / (J.long - past), 0));
    },
    // closed, and laid across a rod, to knock on it with the outside of a blade. y: where along it; r: how thick it is (m from its axis); around, lean: which way the handle lies, as above; past: how much blade is beyond the rod; side: which side of
    // it they are on, 1 or -1; swing: how far they are lifted off it, about their bow (radians); roll: turned about their own length, so that they catch a light; away: drawn back along themselves; own: as for `point`
    knock({ y, r = ROD, around = 0, lean = 0, past = 0.045, side = 1, swing = 0, roll = 0, away = 0, own = null, ...odd }) {
      refuse('knock', odd); way(around, lean - Math.PI / 2); const up = v.set(0, 1, 0).applyQuaternion(at.quaternion), out = q3.set(side, 0, 0).applyQuaternion(at.quaternion); at.position.set(0, y, 0).addScaledVector(out, r + jacks.outer(past) + J.long * Math.sin(swing)).addScaledVector(up, away - past + J.long * (1 - Math.cos(swing))); at.quaternion.multiply(q1.setFromAxisAngle(Z, side * swing)).multiply(q1.setFromAxisAngle(Y, roll));
      if (own) { into.copy(pipeHold.matrixWorld).invert().multiply(m4.compose(own.at, there.setFromUnitVectors(Y, own.along), ONE)); at.position.applyMatrix4(into); at.quaternion.premultiply(q1.setFromRotationMatrix(into)); } jacks.pose(at, 0); if (away > 0.6) solids.blades.on.value = 0;
    },
    // the torch on the glass (torch.js). y, r: the place (r: m from the axis; none: on the glass); around, lean: which way its tip lies, as above (its tube is bent off that, toward level); far: m from its tip to the glass; away: drawn back along its
    // flame, which no longer reaches the glass then; aside: drawn off along its tube; on: how much gas it gets, 0 to 1; t: the time in the shot
    torch({ y, r = wideAt(y), around = 0, lean = 0, far = 0.08, away = 0, aside = 0, on = 1, t, ...odd }) {
      refuse('torch', odd); way(around, lean - Math.PI / 2); v.set(0, 1, 0).applyQuaternion(at.quaternion); at.position.set(-Math.sin(around) * r, y, -Math.cos(around) * r).addScaledVector(v, far + away).addScaledVector(q3.copy(torch.tube).applyQuaternion(at.quaternion), aside); burner.show(true); burner.each(g => { g.position.copy(at.position); g.quaternion.copy(at.quaternion); });
      torch.show({ tip: at.position, way: v.negate(), far: far + away, on, t });
    },
    // open in a mouth, the handle coming out along +y. top: the lip's height (y); r: the mouth's radius there; deep: how far in the points are, as far as the mouth lets them; around: which way the
    // blades lie; tilt: how far the handle leans out of line with the piece; away: drawn back out of it; off, sink: as above
    jacksIn({ top, r, deep = 0.05, around = 0, tilt = 0, away = 0, off = 0, sink = 0.0003, ...odd }) {
      refuse('jacksIn', odd); const fit = Math.min(deep, Math.max((r - jacks.outer(0)) / (jacks.outer(1) - jacks.outer(0)), 0.004)); way(around, tilt); at.position.set(0, top, 0).addScaledVector(v.set(0, 1, 0).applyQuaternion(at.quaternion), away - fit); jacks.pose(at, Math.max((r - off + sink - jacks.outer(fit)) / (J.long - fit), 0));
    },
    // pressed flat on the foot. y: where its face is; around: which way the handle lies (as the jacks'); away: how far from the glass it still is, or is again; slide: along its own handle; tilt: not yet
    // square to it; turn: about its own length, its face toward the eye (radians); steam: { secs, lasts, r }: it is wet, and has steamed for so long where it lies on glass r wide
    paddle({ y, around = 0, away = 0, slide = 0, tilt = 0, turn = 0, steam = null, ...odd }) {
      if (steam) { const { r, ...how } = steam; snap.steam({ at: v.set(0, y, 0), rim: r, ...how }); }
      refuse('paddle', odd); at.quaternion.setFromAxisAngle(Y, around).multiply(q1.setFromAxisAngle(X, -Math.PI / 2)).multiply(q1.setFromAxisAngle(Y, -Math.PI / 2)).multiply(q1.setFromAxisAngle(new THREE.Vector3(0, 0, 1), tilt)).multiply(q1.setFromAxisAngle(Y, turn)); at.position.set(0, y - away, 0).addScaledVector(v.set(0, 1, 0).applyQuaternion(at.quaternion), slide);
      board.show(true); board.each(g => { g.position.copy(at.position); g.quaternion.copy(at.quaternion); });
      const B = solids.blades, h = BOARD.thick / 2; B.steel.value = 0; const down = v.set(-h, BOARD.low, 0).applyQuaternion(at.quaternion).add(at.position); B.on.value = 1; B.into.value.compose(down, at.quaternion, ONE).invert(); B.x.value.set(h / 2, 0, 0, 0); B.size.value.set(h / 2, 0, BOARD.wide, 0); B.long.value = BOARD.high - BOARD.low;
    },
    // the same board, held under the foot to let the bowl down (leaves.js, BOARD). end: the middle of its far end, along: the way from there to its handle, up: the way its face looks: all three in the shop. It is put there after every other tool of that moment: the glass sees one of them, and this is the nearest
    lets({ end, along, up, ...odd }) {
      refuse('lets', odd); const h = BOARD.thick / 2; into.makeBasis(up, along, v.crossVectors(up, along)).setPosition(q3.copy(end).addScaledVector(up, h).addScaledVector(along, -BOARD.low)); m4.copy(pipeHold.matrixWorld).invert().multiply(into).decompose(at.position, at.quaternion, v);
      board.show(true); board.each(g => { g.position.copy(at.position); g.quaternion.copy(at.quaternion); });
      const B = solids.blades, down = v.set(-h, BOARD.low, 0).applyQuaternion(at.quaternion).add(at.position); B.steel.value = 0; B.on.value = 1; B.into.value.compose(down, at.quaternion, ONE).invert(); B.x.value.set(h / 2, 0, 0, 0); B.size.value.set(h / 2, 0, BOARD.wide, 0); B.long.value = BOARD.high - BOARD.low;
    },
    // the neck breaks (break.js) when the recording says that it does. touched: when water came to it, wet: the drop, before that (a place in the piece's frame); away: how far the pipe's half has
    // gone since, as the shot asked of the glass; over: how far past the top of the neck, toward the eye, the water came, turned: how far the piece has turned since (radians); healed: how far the fire has smoothed the edge
    get neck() { const [r, y] = snap.cut.ring[0]; return { r, y }; },
    breaks({ spin, away = 0, touched = null, over = 0, turned = 0, wet = null, healed = 0, since = null, ...odd }) { refuse('breaks', odd); const time = since ?? world.piece.recording.time - snap.cut.at;   // (since: s since it broke, less than none before that, where a shot knows better than the recording, whose clock stands still for a while)
      snap.show({ time, spin, away, touched, over, turned, wet, healed }); broken.on.value = time < 0 ? 0 : 1 - healed; broken.s.value = snap.cut.s; },
    // the second rod is knocked off the foot. time: seconds since (below 0: until then); off: how far it has gone by now, as the shot asked of the glass (knob: { off })
    // floor: how high in the shop what lies under it is: its crumbs stay there; own: the rod's own line, once the piece has left it
    freed({ time, spin, off = 0, floor = null, own = null, ...odd }) { refuse('freed', odd); snap.freed({ time, spin, off, floor, own, place: own && ((g, y) => onOwn(g, own, y)) }); },
    // the second rod, its end in the knob that the piece's foot has just now (ends.js), or, with no knob, `away` below the foot, whose y is `tip`. It goes on out of the picture. own: the line in the shop that it is on, if the piece has left it: then the
    // knob is no longer part of the piece's glass, and goes with it
    punty({ tip, spin, away = 0, own = null, ...odd }) {
      refuse('punty', odd); for (const thing of own ? [rod, lump] : [rod]) { thing.show(true); thing.each(g => { if (own) onOwn(g, own, tip - away); else { g.position.set(0, solids.rod.on.value ? solids.rod.y.value : tip - away, 0); g.quaternion.identity(); } g.quaternion.multiply(q1.setFromAxisAngle(X, Math.PI)); g.children[0].rotation.y = spin; }); }
    },
  };
}
