// What is kept of a making, so that the page can play it: the solver's mesh at such moments that a straight line from one to the next is never off by more than one could see.
// They are chosen as the glass is worked out, and each is given away as soon as it is known to be needed: so scripts/make.mjs writes the film's, and the page plays a visitor's bowl while the rest of it is still being made (web/src/bench.js).
//   createRecorder(g, { keep, thin, fine, laid, angle, shown }) -> { on, end, marks, ripe, laid, newest }
//     g: the piece (daedala/solvers/hotglass); on: what `make` (stages.js) is to call; end(): after the last step
//     keep(moment): { time, angle (radians the pipe has been turned), note, stage (its place in marks), fresh (nothing before it belongs to it), r, y, celsius, turn, s, w }
//     newest: the last moment, where that has not been kept (yet): all since the last one kept lies on the line from there to it
//     thin: every so many rows and columns of the mesh; fine: how closely (1: 0.05 mm, 1.5 C; 2: twice as closely); shown(time): whether that moment is wanted at all
//     laid, angle: for a piece that has been worked before: what is said below, and how far the pipe had been turned
//   Where the canes are laid on, they lie straight along the piece: how far it had been turned by then, along its skin ([s, radians]), is `laid`, and is taken off every turn from there on. What was kept before that has it still in it: off(laid, s)
import { studioViscosity } from 'daedala/solvers/glassoptics';
import { RPM } from './tools.js';

export const KEPT = ['r', 'y', 'celsius', 'turn', 's', 'w'], CLOSE = { r: 5e-5, y: 5e-5, celsius: 1.5, turn: 0.006, s: 2e-4, w: 0.004 }, TURNED = 0.02;
// (no two are farther apart than this, s: in a stage where nothing moves half an hour)
const APART = 1.5, SLOW = 1800;

export const off = (laid, s) => { let k = 1; while (k < laid.length - 1 && laid[k][0] < s) k++; const [a, b] = [laid[k - 1], laid[k]], t = Math.min(Math.max((s - a[0]) / Math.max(b[0] - a[0], 1e-9), 0), 1); return a[1] + (b[1] - a[1]) * t; };

// How far what lies on the skin has melted flat, at 33 places along it, twice a second from the time the fire takes it: a = surface tension / (2 x stiffness) added up over time (m; what it means: web/src/layer.js), the
// stiffness as it is 0.7 mm down, where a chip's ripples reach
export function createRipe(g) {
  const ripe = { dt: 0.5, s: Array.from({ length: 33 }, (_, k) => k / 32 * 0.160), unit: 1e-7, a: [] }, sum = ripe.s.map(() => 0); let since = null;
  const under = (q, at, deep) => { const J = q.M + 1; let i = 1; while (i < q.N && q.s[i * J] < at) i++; const a = (i - 1) * J, b = i * J, k = Math.min(Math.max((at - q.s[a]) / Math.max(q.s[b] - q.s[a], 1e-9), 0), 1), v = (f, j) => q[f][a + j] + (q[f][b + j] - q[f][a + j]) * k; let far = 0; for (let j = 1; j <= q.M; j++) { const l = Math.hypot(v('r', j) - v('r', j - 1), v('y', j) - v('y', j - 1)); if (far + l >= deep) return v('celsius', j - 1) + (v('celsius', j) - v('celsius', j - 1)) * (deep - far) / l; far += l; } return v('celsius', q.M); };
  return { ripe, on(stage, t) { if (!['melt', 'carry', 'canes', 'soften'].includes(stage.name)) return; since ??= g.time; if (t > 0) { const q = g.shape(); ripe.s.forEach((at, k) => { sum[k] += 0.3 / 2 / studioViscosity(under(q, at, 0.0007)) * stage.dt; }); } while (g.time - since >= ripe.a.length * ripe.dt - 1e-6) ripe.a.push(sum.map(v => Math.round(v / ripe.unit))); } };
}

export function createRecorder(g, { keep, thin = 1, fine = 1, laid = null, angle = 0, shown = () => true }) {
  const { N, M } = g.shape(), J = M + 1, rows = N / thin, cols = M / thin, nodes = (rows + 1) * (cols + 1); if (!Number.isInteger(rows) || !Number.isInteger(cols)) throw new Error(`every ${thin}. row and column of ${N}x${M} does not come out even`);
  const far = KEPT.map(f => CLOSE[f] / fine), marks = [], ripe = createRipe(g), least = new Float64Array(KEPT.length * nodes), most = new Float64Array(KEPT.length * nodes); let was = g.time, a = null, fits = null, spare = null, turnedLeast = 0, turnedMost = 0, any = false;
  const taken = (note, stage, fresh) => { const o = spare ?? Object.fromEntries(KEPT.map(f => [f, new Float32Array(nodes)])), q = g.shape(); spare = null; Object.assign(o, { time: g.time, angle, note, stage: marks.length - 1, slow: !!stage.slow, fresh });
    for (const f of KEPT) { const from = q[f], to = o[f]; let n = 0; for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) to[n++] = from[i * thin * J + j * thin]; }
    if (api.laid) for (let n = 0; n < nodes; n++) o.turn[n] -= off(api.laid, o.s[n]); return o; };
  // (seen from the last moment kept, every number of the mesh may run on at any slope that passes all it has been since closely enough; a moment whose own slopes are all still allowed can be the next to be kept)
  const from = o => { a = o; fits = null; least.fill(-Infinity); most.fill(Infinity); turnedLeast = -Infinity; turnedMost = Infinity; }, passes = c => { const dt = c.time - a.time; if (dt > (a.slow && c.slow ? SLOW : APART)) return false; const w = (c.angle - a.angle) / dt; if (w < turnedLeast || w > turnedMost) return false; for (let f = 0, m = 0; f < KEPT.length; f++) { const A = a[KEPT[f]], C = c[KEPT[f]]; for (let n = 0; n < nodes; n++, m++) { const k = (C[n] - A[n]) / dt; if (k < least[m] || k > most[m]) return false; } } return true; };
  const narrowed = c => { const dt = c.time - a.time; turnedLeast = Math.max(turnedLeast, (c.angle - TURNED - a.angle) / dt); turnedMost = Math.min(turnedMost, (c.angle + TURNED - a.angle) / dt); for (let f = 0, m = 0; f < KEPT.length; f++) { const A = a[KEPT[f]], C = c[KEPT[f]], e = far[f]; for (let n = 0; n < nodes; n++, m++) { const d = C[n] - A[n], lo = (d - e) / dt, hi = (d + e) / dt; if (lo > least[m]) least[m] = lo; if (hi < most[m]) most[m] = hi; } } spare = fits; fits = c; };
  const last = () => { if (fits) { keep(fits); from(fits); } };
  const api = { marks, ripe: ripe.ripe, laid, laidAt: null,
    on(stage, t, note) {
      if (t === 0) { if (marks.length) marks.at(-1).to = g.time; marks.push({ name: stage.name, from: g.time, to: g.time, lip: !!stage.lip }); }
      ripe.on(stage, t); angle += note.rpm * RPM * (g.time - was); was = g.time; marks.at(-1).to = g.time; const broken = stage.name === 'broken' && t === 0;
      if (stage.name === 'canes' && !api.laid && t >= stage.secs / 2) { const q = g.shape(); api.laid = Array.from({ length: N + 1 }, (_, i) => [q.s[i * J], q.turn[i * J]]); api.laidAt = g.time; last(); a = null; }
      if (t === 0 && any && !broken) return; any = true;   // (it is the last step of the stage before; only a break makes another shape of it)
      if (!shown(g.time)) { last(); a = null; return; }
      const c = taken(note, stage, !a || broken); if (c.fresh) { last(); keep(c); from(c); return; }
      if (!passes(c)) last(); narrowed(c);
    },
    end() { last(); }, get angle() { return angle; }, get newest() { return fits; } };
  return api;
}
