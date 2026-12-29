// The lip of a finished bowl (web/src/ends.js), tried on the recording without a graphics card.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createEnds } from '../web/src/ends.js';
import { createRecording } from '../web/src/piece.js';

globalThis.fetch = async path => new Response(await readFile(new URL(`../web/public/${path}`, import.meta.url)));
const rec = await createRecording(), { N, M } = rec.meta, J = M + 1, done = () => rec.at(rec.meta.times.at(-1)).shape;
// how sharply the outline bends (1/m) at each place from five rows before the edge, across it, to five rows after; marks: where on that list its two marks are
const bends = ({ N, r, y }) => { const at = [...Array.from({ length: 7 }, (_, k) => (N - 6 + k) * J), ...Array.from({ length: M - 1 }, (_, j) => N * J + 1 + j), ...Array.from({ length: 7 }, (_, k) => (N - k) * J + M)], P = at.map(k => [r[k], y[k]]);
  return P.slice(1, -1).map((p, i) => { const a = P[i], b = P[i + 2], u = Math.atan2(p[1] - a[1], p[0] - a[0]), v = Math.atan2(b[1] - p[1], b[0] - p[0]); return Math.atan2(Math.sin(v - u), Math.cos(v - u)) * 2 / (Math.hypot(p[0] - a[0], p[1] - a[1]) + Math.hypot(b[0] - p[0], b[1] - p[1])); }); }, marks = [5, 5 + M];
// by how much it is flatter at a mark than on either side of it, as a share of how it bends all round
const flat = shape => { const b = bends(shape), all = b.slice(marks[0], marks[1] + 1).reduce((q, v) => q + v, 0) / J; return Math.max(...marks.map(k => (Math.min(Math.abs(b[k - 1]), Math.abs(b[k + 1])) - Math.abs(b[k])) / Math.abs(all))); };

// (through a thick lip the lines in the glass were seen broken into steps, where a mark of it had come out by so little flatter than the rest: in bowls that visitors made, not in the film's)
test('a lip has no flat places: one mark or the other pressed in by three hundredths of a millimetre is drawn out again, and the lip of the film stays where it is', () => {
  const S = done(), ends = createEnds(rec), was = ends.dress({ knob: null, sharp: true }).shape, kept = { N: was.N, r: was.r.slice(), y: was.y.slice() }, now = ends.dress({ knob: null }).shape; let moved = 0; for (let i = 0; i < kept.r.length; i++) moved = Math.max(moved, Math.hypot(now.r[i] - kept.r[i], now.y[i] - kept.y[i]));
  assert.ok(moved < 5e-5, `${(moved * 1e6).toFixed(0)} thousandths of a millimetre`); assert.ok(flat(now) < 0.02, `flatter by ${flat(now)}`);
  for (const [j, along] of [[0, 1], [M, -1]]) { const k = N * J + j, a = k - J, b = k + along, l = Math.hypot(S.r[b] - S.r[a], S.y[b] - S.y[a]), n = [(S.y[b] - S.y[a]) / l * along, -(S.r[b] - S.r[a]) / l * along], keep = [S.r[k], S.y[k]]; S.r[k] -= 3e-5 * n[0]; S.y[k] -= 3e-5 * n[1];
    const raw = flat(ends.dress({ knob: null, sharp: true }).shape), even = flat(ends.dress({ knob: null }).shape); if (process.env.SHOW) console.log(j ? 'inner' : 'outer', 'mark pressed in: flatter than its neighbours by', raw.toFixed(3), 'of the lip\'s own bend; drawn:', even.toFixed(3)); [S.r[k], S.y[k]] = keep; assert.ok(raw > 0.1 && even < 0.05, `${raw} before, ${even} after`); }
});
