// The glass that a visitor makes, while they are making it (web/src/reel.js, ends.js): then nothing is known of it but what has been done so far.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createEnds } from '../web/src/ends.js';
import { createRecording } from '../web/src/piece.js';
import { FIELDS, ownReel } from '../web/src/reel.js';

globalThis.fetch = async path => new Response(await readFile(new URL(`../web/public/${path}`, import.meta.url)));
const rec = await createRecording(), film = rec.film, { N, M } = film, J = M + 1, stage = n => film.stages.find(s => s.name === n);
// the film's own glass, as a visitor's that has got as far as `till`: its stages end there
const sofar = till => { const from = stage('settle').from, reel = ownReel(film, from), all = film.times.map((time, k) => ({ time, angle: film.angles[k], fresh: film.starts.includes(k), note: Object.fromEntries(Object.entries(film.notes).map(([n, v]) => [n, v[k]])), ...Object.fromEntries(FIELDS.map(f => [f, film.field(f, k)])) })).filter(m => m.time >= from - 1e-6 && m.time <= till + 1e-6);
  return reel.add(all, null, film.stages.filter(s => s.from >= from - 1e-6 && s.from < till).map(s => ({ ...s, to: Math.min(s.to, till) }))); };
const finite = v => v.every(Number.isFinite);

// (a turn at the pipe goes on from there only when somebody blows. The mark that the blades leave was looked for where the neck is narrowest in the end, which was not there yet: every place of the glass came out as no number, and it was gone from the picture for two seconds)
test('while the neck is pinched in a glass that nobody has blown yet, all of it is there, and the mark is under the blades', () => {
  const nip = stage('nip'), ends = createEnds(rec), crease = on => ({ groove: true, wide: 0.0013, press: 0.0020, on }); rec.play(sofar(nip.to)); assert.equal(rec.stages.neck, undefined);
  for (const [secs, on] of [[-0.4, 0], [0.2, 0.1], [1.5, 0.4], [2.9, 0.55]]) { rec.at(nip.from + secs); const plain = ends.dress({}).shape, r = plain.r.slice(), y = plain.y.slice(), e = ends.dress({ touched: crease(on) }), S = e.shape; for (const f of FIELDS) assert.ok(finite([...S[f]]), `${f}, ${secs} s into it`); if (!on) continue;
    // (how much narrower the outer skin is than without the mark, and how high up that is most)
    const skin = Array.from({ length: S.r.length / J }, (_, i) => i * J), at = v => { let best = 0; for (const k of skin) if (v(k) > v(best)) best = k; return best; }, near = (Y, R) => { let b = 0; for (const k of skin) if (Math.abs(y[k] - Y) + Math.abs(r[k] - R) < Math.abs(y[b] - Y) + Math.abs(r[b] - R)) b = k; return b; }, dent = k => (S.y[k] > -0.04 && S.y[k] < -0.002 ? r[near(S.y[k], S.r[k])] - S.r[k] : 0), deepest = at(dent);
    assert.ok(Math.abs(S.y[deepest] - rec.note.at) < 0.003, `${(1000 * (S.y[deepest] - rec.note.at)).toFixed(1)} mm from the blades`); assert.ok(dent(deepest) > 0.0008 * on / 0.55, `${(1000 * dent(deepest)).toFixed(2)} mm deep`); }
  rec.play();
});
// (and of the whole film, as far as it shows a visitor's glass while the rest of that is not known)
test('at no moment of a making is there a place of the glass that is no number, with no more known of it than what has been', () => {
  const ends = createEnds(rec); for (const name of ['twist', 'free', 'even', 'nip', 'breath', 'chill', 'swell', 'neck', 'foot', 'punty', 'broken', 'lip', 'open', 'last heat', 'spin', 'slow', 'set'].filter(stage)) { const s = stage(name); rec.play(sofar(s.to)); for (const k of [0.02, 0.5, 0.98]) { rec.at(s.from + (s.to - s.from) * k); for (const parts of [{}, ...(rec.held ? [{ touched: { groove: true, wide: 0.0013, press: 0.0020, on: 0.5 } }] : [])]) { const S = ends.dress({ knob: null, ...parts }).shape; for (const f of FIELDS) assert.ok(finite([...S[f]]), `${f} at ${k} of ${name}, ${JSON.stringify(parts)}`); } } } rec.play();
});
