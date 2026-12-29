// The piece while it is made: the recording of the solver's mesh (scripts/make.mjs), laid out for the shader at any moment of it.
import * as THREE from 'three/webgpu';
import { createPieceField } from 'daedala/solvers/piecefield';
import { COLLAR, EXTRA, createEnds } from './ends.js';
import { track } from './moves.js';
import { FIELDS, filmReel } from './reel.js';
import { pipeWarmth, rodFired, rodHeat, solids } from './rods.js';

const D = './data/';
export { COLLAR };   // (the glass that laps the pipe's head)

// What is played: the film's reel, or another one put in its place (play; none: the film's again)
export async function createRecording() {
  const film = await filmReel(D), { N, M } = film, nodes = (N + 1) * (M + 1); let reel = film, named = null, of = -1;
  const shape = { N, M, ...Object.fromEntries(FIELDS.map(f => [f, new Float32Array(nodes)])) };
  // the two kept moments round a time, and how far between them (never across a break)
  const find = t => { const { times, starts } = reel; let a = 0, b = times.length - 1; if (t <= times[0]) return [0, 0, 0]; if (t >= times[b]) return [b, b, 0]; while (b - a > 1) { const m = (a + b) >> 1; if (times[m] <= t) a = m; else b = m; } if (starts.includes(b)) return [a, a, 0]; return [a, b, (t - times[a]) / Math.max(times[b] - times[a], 1e-9)]; };
  const api = {
    film, shape, held: true, time: -1, angle: 0, note: {}, get meta() { return reel; }, get edition() { return reel.edition; },
    get stages() { if (of !== reel.edition) { of = reel.edition; named = Object.fromEntries(reel.stages.map(s => [s.name, s])); } return named; },
    play(other = film) { if (other.N !== N || other.M !== M) throw new Error(`a reel of ${other.N}x${other.M}, where ${N}x${M} is played`); reel = other; api.time = -1; api.note = {}; return api; },
    // something that is worked out from the reel as it is, and again only when there is another, or more of it: once(f) -> () => f()
    once(f) { let at = -1, v; return () => { if (at !== reel.edition) { at = reel.edition; v = f(); } return v; }; },
    // the moment `secs` into a stage
    when(name, secs = 0) { const s = api.stages[name]; if (!s) throw new Error(`no move called '${name}': ${Object.keys(api.stages).join(', ')}`); return Math.min(s.from + secs, s.to - 1e-4); },
    // is that moment in the recording? (only what the film shows is)
    has(t) { return !reel.shown || reel.shown.some(([a, b]) => t >= a - 1e-3 && t <= b + 1e-3); },
    // how far the pipe has been turned by then (radians): between two kept moments its speed goes over from the one's to the other's, which were kept too. (Straight from the one to the other, a pipe that runs down went slower in steps, up to three quarters of a second long)
    angleAt(t) { const { times, angles, notes } = reel, [a, b, k] = find(t), h = times[b] - times[a], by = angles[b] - angles[a]; if (!k) return angles[a]; const way = by < 0 ? -1 : 1, [u, v] = [a, b].map(i => way * Math.min(Math.max(way * notes.rpm[i] * Math.PI / 30 * h, 0), 3 * way * by)), l = 1 - k; return angles[a] + k * (u * l * l + k * (by * (1 + 2 * l) - v * l)); },
    stageAt(t) { return reel.stages.find(s => t < s.to) ?? reel.stages.at(-1); },
    at(t) {
      const [a, b, k] = find(t); api.time = t; for (const f of FIELDS) { const v = reel.field(f, a), o = shape[f]; if (k === 0) o.set(v); else { const w = reel.field(f, b); for (let n = 0; n < nodes; n++) o[n] = v[n] + (w[n] - v[n]) * k; } }
      api.angle = api.angleAt(t); api.held = !api.stageAt(t).lip;
      for (const [n, v] of Object.entries(reel.notes)) api.note[n] = v[a] === null ? null : v[b] === null ? v[a] : v[a] + (v[b] - v[a]) * k;
      return api;
    },
    // ... and read there without staying: f() with the piece as it was at t
    peek(t, f) { const now = api.time; api.at(t); const v = f(shape); if (now >= 0) api.at(now); return v; },
    // the outer skin over a stretch of time, read twenty times a second: outline(t) -> [{ r, y }]; at(s, t) -> { r, y, turn, stretch }; t: seconds from `start`
    // (clock: or the time in the recording by the shot's own seconds, where that does not run as life does)
    skins(start, secs, clock = t => start + t) {
      const J = M + 1, n = Math.ceil(secs * 20) + 1, kept = Array.from({ length: n }, (_, k) => { api.at(Math.max(clock(k / 20), reel.times[0])); return Array.from({ length: N + 1 }, (_, i) => ({ s: shape.s[i * J], r: shape.r[i * J], y: shape.y[i * J], turn: shape.turn[i * J] })); }), near = t => kept[Math.min(Math.max(Math.round(t * 20), 0), n - 1)];
      return { outline: near, at(s, t) { const P = near(t); let a = 0, b = N; while (b - a > 1) { const m = (a + b) >> 1; if (P[m].s <= s) a = m; else b = m; } const p = P[a], q = P[b], k = Math.min(Math.max((s - p.s) / Math.max(q.s - p.s, 1e-9), 0), 1); return { r: p.r + (q.r - p.r) * k, y: p.y + (q.y - p.y) * k, turn: p.turn + (q.turn - p.turn) * k, stretch: Math.hypot(q.r - p.r, q.y - p.y) / Math.max(q.s - p.s, 1e-9) }; }, s: (r, t) => { const P = near(t); return P.find(p => p.r >= r)?.s; }, last: kept[0].at(-1).s };
    },
    // the lip as it breaks off the pipe: the corners of the face across its wall, outside and inside ([r, y]; m)
    lip: null,
  };
  const lip = api.once(() => api.peek(api.stages.broken.from, S => [0, M].map(j => [S.r[N * (M + 1) + j], S.y[N * (M + 1) + j]]))); Object.defineProperty(api, 'lip', { enumerable: true, get: lip });
  return api;
}

// The field the shader traces, kept in step with the recording, and with what holds the piece (ends.js). parts: what a shot asks of its ends; left out, the pipe has its collar and the
// second rod its knob whenever the recording says that they hold it
// (per, tile: the rows are close enough together for two pieces of curve each, and in squares this small none has more skin near it than its list holds: a third of the work)
export function createPiece(renderer, recording, { res = [640, 640] } = {}) {
  const { meta } = recording, field = createPieceField(renderer, { along: meta.N + EXTRA, across: meta.M, res, per: 2, tile: 12 }), ends = createEnds(recording), glasses = []; let shown = -1, as = '', by = -1, told = false;
  // (a place that is no number, anywhere on it, and the shader draws nothing at all: then it stays as it was, and that is said, once)
  const sound = ({ r, y, turn }) => { let all = 0; for (let i = 0; i < r.length; i++) all += r[i] + y[i] + turn[i]; return Number.isFinite(all); };
  // (how hot the knob is: red as it comes, dark within the minute, and red again each time it stands at the fire's door: AT_DOOR, chosen. From there on it cools as a ball of glass 24 mm wide does by its own glow and the air: COOLS, seconds and C. iron: how hot the rod's end is in it: as hot as the glass, all but a little, unless a shot says otherwise: fresh from the furnace the glass is up to 300 C hotter;
  // fired: and its outside behind the glass, which stood in the furnace's mouth)
  const AT_DOOR = 720, COOLS = track([[0, AT_DOOR], [3, 708], [8, 689], [15, 665], [24, 638], [60, 549], [90, 495], [600, 100]], x => x), doors = recording.once(() => recording.meta.stages.filter(s => ['lip', 'last heat'].includes(s.name)));
  const knobbed = () => { const last = doors().findLast(s => recording.time >= s.from); return { away: 0, stuck: 1, celsius: last ? COOLS(Math.max(recording.time - last.to, 0)) : 560 }; };
  const api = {
    field, recording, glasses, ends, parts: {}, bounds: new THREE.Vector4(),   // (bounds: the piece's own, without what holds it: its widest radius, its lowest and highest y)
    // go to a moment: true if anything changed
    show(t) {
      const asked = JSON.stringify(api.parts); if (t === shown && asked === as && by === recording.edition) return false; shown = t; as = asked; by = recording.edition; recording.at(t); const { knob: asks = recording.note.punty ? knobbed() : null, collar = { ...COLLAR, celsius: pipeWarmth(recording, t) - 25 }, ...parts } = api.parts;
      const { iron = asks && asks.celsius - 60, fired = 20, ...knob } = asks ?? {}, e = ends.dress({ ...parts, knob: asks && knob, collar }, { res }); if (!sound(e.shape)) { if (!told) console.error(`the glass has no shape at ${t.toFixed(3)} s of the making, with ${as}`); told = true; return false; } field.set(e.shape, { held: e.held, joined: e.joined }); field.U.thin.value = e.thin; field.bake(); for (const g of glasses) g.fit(); api.bounds.set(e.bounds.r, e.bounds.y0, e.bounds.y1, 0);
      solids.rod.on.value = e.rod === null ? 0 : 1; if (e.rod !== null) solids.rod.y.value = e.rod; if (recording.note.punty || asks) { rodHeat.value = iron ?? knobbed().celsius - 60; rodFired.value = fired; } return true;   // (the rod is as hot where a shot leaves out its knob, or its glow would hang on what was shown before)
    },
    // the steel in it: the pipe, which may have gone its own way with the half of the neck that is on it (pipe: how far, m)
    holding({ pipe = 0 } = {}) { solids.pipe.y.value = pipe; solids.pipe.on.value = recording.held || ends.stub ? 1 : 0; },
    add(g) { glasses.push(g); return g; },
  };
  return api;
}
