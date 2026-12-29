// One making, as moments of the solver's mesh one after the other, and what was done to the glass at each: the film's, as scripts/make.mjs wrote it down, or a visitor's own, which begins as the film's does
// and goes on with what comes out of the worker (bench.js) while the rest of it is still being made.
//   { N, M, times, angles (radians the pipe has been turned), starts (the moments that nothing before them leads to), stages: [{ name, from, to, lip }], notes: { name: [a number, or null] }, shown: [[from, to], ...] (what of it there is),
//     ripe, made, edition, field(name, k) -> the numbers of moment k }
//   edition: another number for every reel, and again as soon as one has another stage: whoever has worked something out from it does it afresh then
import { unpack } from '../../making/pack.js';

export const FIELDS = ['r', 'y', 'celsius', 'turn', 's', 'w'];
let editions = 0;

export async function filmReel(D = './data/') {
  const meta = await (await fetch(D + 'making.json')).json(), zipped = await fetch(D + 'making.pack'); if (!zipped.ok) throw new Error(`making.pack: ${zipped.status}`);
  const raw = unpack(new Uint8Array(await new Response(zipped.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), meta), nodes = (meta.N + 1) * (meta.M + 1);
  return { ...meta, edition: ++editions, field: (f, k) => raw[f].subarray(k * nodes, (k + 1) * nodes) };
}

// a moment that was worked out on a mesh of N by M (as the reel's, but only every so-manieth row and column of it: `by`), with the rows and columns between them put in, on a smooth line through those there are
export function finer(moment, { N, M }, by) {
  const n = N * by, m = M * by, out = { ...moment }, at = (v, i, most, step) => (i < 0 ? 2 * v(0) - v(step) : i > most ? 2 * v(most) - v(most - step) : v(i)), through = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  const line = (v, most, x) => { const i = Math.min(Math.floor(x), most - 1), t = x - i; return t === 0 ? v(i) : through(at(v, i - 1, most, 1), v(i), v(i + 1), at(v, i + 2, most, 1), t); };
  for (const f of FIELDS) { const v = moment[f], half = new Float32Array((N + 1) * (m + 1)), o = out[f] = new Float32Array((n + 1) * (m + 1)); for (let i = 0; i <= N; i++) for (let j = 0; j <= m; j++) half[i * (m + 1) + j] = line(k => v[i * (M + 1) + k], M, j / by); for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) o[i * (m + 1) + j] = line(k => half[k * (m + 1) + j], N, i / by); }
  return out;
}

// a visitor's own: the film's up to the time `from`, and from there on what is added
export function ownReel(film, from) {
  const first = film.times.findIndex(t => t >= from - 1e-6), cut = v => v.slice(0, first), before = film.stages.filter(s => s.to <= from + 1e-6), own = []; let loose = false; if (first < 0) throw new Error(`the film has nothing at ${from} s to go on from`);
  const reel = { N: film.N, M: film.M, times: cut(film.times), angles: cut(film.angles), starts: film.starts.filter(k => k < first), notes: Object.fromEntries(Object.entries(film.notes).map(([n, v]) => [n, cut(v)])), stages: before.slice(), shown: [...film.shown.filter(([a]) => a < from).map(([a, b]) => [a, Math.min(b, from)]), [from, from]], ripe: film.ripe, made: null, edition: ++editions,
    field: (f, k) => (k < first ? film.field(f, k) : own[k - first][f]), get last() { return reel.times.at(-1); },
    // moments to be kept, and the newest there is by now, which only stays until there are others (recorder.js: everything between the last one kept and that lies on the line from the one to the other); marks: its stages so far
    add(moments, newest, marks) {
      const put = m => { const k = reel.times.push(m.time) - 1; reel.angles.push(m.angle); if (m.fresh) reel.starts.push(k); for (const n in m.note) reel.notes[n] ??= Array(k).fill(null); for (const n in reel.notes) reel.notes[n].push(m.note[n] ?? null); own.push(m); };
      if (loose && (moments.length || newest)) { for (const v of [reel.times, reel.angles, ...Object.values(reel.notes)]) v.pop(); if (own.pop().fresh) reel.starts.pop(); loose = false; }
      for (const m of moments) put(m); if (newest && newest.time > (reel.times.at(-1) ?? -1) + 1e-9) { put(newest); loose = true; }
      if (reel.stages.length !== before.length + marks.length) reel.edition = ++editions; reel.stages = [...before, ...marks]; reel.shown.at(-1)[1] = reel.times.at(-1); return reel;
    } };
  return reel;
}
