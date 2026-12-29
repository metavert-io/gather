// A visitor's own making (making/yours.js, web/src/reel.js), without a page: what a hand did is all there is to know of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { createHotGlass } from 'daedala/solvers/hotglass';
import { createRecorder } from '../making/recorder.js';
import { making } from '../making/stages.js';
import { readStart } from '../making/start.js';
import { GATHER, gathered, puff } from '../making/tools.js';
import { BEAT, HANDS, HELD, LIMITS, TIP, createHand, rod, tips, yours } from '../making/yours.js';
import { createRecording } from '../web/src/piece.js';
import { ownReel } from '../web/src/reel.js';

globalThis.fetch = async path => new Response(await readFile(new URL(`../web/public/${path}`, import.meta.url)));
const rec = await createRecording(), film = rec.film, from = readStart(new Uint8Array(gunzipSync(await readFile(new URL('../web/public/data/start.pack', import.meta.url)))));
const runs = list => list.flatMap(([v, secs]) => Array(Math.round(secs / BEAT)).fill(v)), TWIST = runs([[20, 1.2], [45, 2], [0, 0.6], [-30, 1]]);

// a making as far as the end of its twist. told: how many marks of the hand are known at a time (as in the worker, the glass waits for the next ones); every: after so many steps the reel is told what there is
function made(marks, { told = Infinity, reel = null, every = 25 } = {}) {
  const g = createHotGlass({ outer: GATHER, inner: puff(), celsius: gathered, along: from.N, across: from.M }), hands = Object.fromEntries(HANDS.map(n => [n, createHand(told === Infinity || n !== 'twist' ? (n === 'twist' ? marks : []) : null)])), out = [], seen = []; g.load(from.state);
  const r = createRecorder(g, { keep: m => out.push(m), laid: from.laid, angle: from.angle }), steps = making(g, { plan: yours(hands), from: from.from, to: 'twist', on: r.on }); let next = steps.next(), n = 0, waited = 0, at = 0;
  const tell = () => { if (reel) { reel.add(out.splice(0), r.newest, r.marks.map(m => ({ ...m }))); seen.push([reel.last, reel.stages.length, reel.edition]); } };
  while (!next.done) { const { stage, t } = next.value, h = hands[stage.hand]; if (h && !h.knows(t)) { waited++; for (const v of marks.slice(at, at += told)) h.add(v); if (at >= marks.length) h.end(); continue; } next = steps.next(); if (++n % every === 0) tell(); }
  r.end(); tell(); return { shape: g.shape(), time: g.time, angle: r.angle, waited, seen };
}

test('a visitor goes on from the very piece that the film has when its white rods have settled, on the same mesh', () => {
  const s = film.stages.find(q => q.name === from.from); assert.ok(Math.abs(from.state.time - s.from) < 1e-3, `${from.state.time} s, and the film's is at ${s.from}`); assert.deepEqual([from.N, from.M], [film.N, film.M]);
  // (the film shows none of its last moment in the fire, and little of what comes then: compared where it goes on, three seconds and a half later, when both have hung in the air for as long)
  const g = createHotGlass({ outer: GATHER, inner: puff(), celsius: gathered, along: from.N, across: from.M }); g.load(from.state); for (const _ of making(g, { plan: yours(Object.fromEntries(HANDS.map(n => [n, createHand([])]))), from: from.from, on() {} })) if (g.time > s.from + 3.5) break;
  // (both skins, each as a line: where the mesh has its rows on them, and inside the wall, is its own affair)
  const q = g.shape(), J = from.M + 1, line = (o, j) => Array.from({ length: from.N + 1 }, (_, i) => [o.r[i * J + j], o.y[i * J + j]]); rec.play(); assert.ok(rec.has(g.time)); rec.at(g.time);
  const off = ([x, y], l) => { let d = Infinity; for (let i = 1; i < l.length; i++) { const [a, b] = l[i - 1], [c, e] = l[i], u = c - a, v = e - b, k = Math.min(Math.max(((x - a) * u + (y - b) * v) / Math.max(u * u + v * v, 1e-18), 0), 1); d = Math.min(d, Math.hypot(x - a - k * u, y - b - k * v)); } return d; };
  for (const j of [0, from.M]) { const film_ = line(rec.shape, j), far = Math.max(...line(q, j).map(p => off(p, film_))); assert.ok(far < 2e-4, `${j ? 'inside' : 'outside'}: ${(far * 1000).toFixed(3)} mm off`); }
  for (let i = 0; i <= from.N; i += 8) assert.ok(Math.abs(q.celsius[i * J] - rec.shape.celsius[i * J]) < 25, `row ${i}: ${q.celsius[i * J].toFixed(0)} C and ${rec.shape.celsius[i * J].toFixed(0)} C`);
});

test('the same marks give the same glass to the last digit, told one by one while it goes on, or all at once', () => {
  const once = made(TWIST), slowly = made(TWIST, { told: 1 }); assert.ok(slowly.waited >= TWIST.length, `it waited ${slowly.waited} times`); assert.equal(slowly.time, once.time); assert.equal(slowly.angle, once.angle);
  for (const f of ['r', 'y', 'celsius', 'turn']) assert.deepEqual(Float64Array.from(slowly.shape[f]), Float64Array.from(once.shape[f]), f);
});

test('it is wound the way the hand turns, and no farther than it may be', () => {
  const wound = m => { const { shape: q } = made(m), J = from.M + 1; let i = 1; while (i < from.N && q.r[i * J] < 0.02) i++; return q.turn[from.N * J] - q.turn[i * J]; }, none = wound([]), on = wound(runs([[40, 2]])) - none, back = wound(runs([[-40, 2]])) - none; assert.ok(on * back < 0 && Math.abs(on) > 0.5, `${on.toFixed(2)} and ${back.toFixed(2)} radians`); assert.ok(Math.abs(on + back) < 0.05 * Math.abs(on));
  assert.throws(() => { const h = createHand(null); h.end(); h.add(1); }); assert.ok(LIMITS.twist.turns <= 5);
});

test('its reel grows while it is made: the times only go up, all that is kept with them is as long, and what lies between the last two moments is there to be shown', () => {
  const reel = ownReel(film, film.stages.find(s => s.name === from.from).from), before = reel.times.length, edition = reel.edition, { seen, time } = made(TWIST, { told: 4, reel });
  assert.ok(reel.times.length > before + 20); for (let k = 1; k < reel.times.length; k++) assert.ok(reel.times[k] >= reel.times[k - 1], `moment ${k}`); assert.equal(reel.angles.length, reel.times.length); for (const n in reel.notes) assert.equal(reel.notes[n].length, reel.times.length, n); assert.ok(Math.abs(reel.last - time) < 1e-9);
  assert.ok(seen.every(([t], k) => !k || t >= seen[k - 1][0])); assert.ok(reel.edition > edition); assert.equal(film.times.length, rec.film.times.length); assert.deepEqual(reel.stages.slice(-2).map(s => s.name), ['settle', 'twist']);
  rec.play(reel); try { const s = rec.stages.twist; assert.ok(rec.has(s.from + 0.5) && rec.has(s.to - 1e-3) && !rec.has(s.to + 1)); const a = rec.angleAt(s.from + 2.2); assert.ok(rec.angleAt(s.from + 3.0) > a, 'it is turned on'); rec.at(s.from + 1); assert.ok(rec.shape.r.every(Number.isFinite)); } finally { rec.play(); }
});

test('the rod goes where the hand tips it, without a jerk and not past it, and stays there when the hand has gone', () => {
  const run = (v, n, m = rod()) => { const way = []; for (let i = 0; i < n; i++) { tips(m, i < n / 2 ? v : 0); way.push(m.tip); } return [way, m]; };
  assert.ok(Math.abs(9.81 * Math.sin(TIP.rest * Math.PI / 180) - 6.1) < 1e-9, 'as the film has it, it pulls as in the film'); assert.ok(Math.abs(run(HELD, 60)[1].tip - TIP.rest) < 1e-9);
  for (const v of [HELD + TIP.up, HELD + TIP.down]) { const to = TIP.rest + (v - HELD) * TIP.step, [way, m] = run(v, 120); assert.ok(to > 0 && to < 62, `${to} degrees`); assert.ok(Math.abs(m.tip - to) < 0.05, `it is at ${m.tip}, and should be at ${to}`);
    const past = way.map(t => (t - to) * Math.sign(to - TIP.rest)); assert.ok(Math.max(...past) < 0.05, 'it goes too far'); const speed = way.map((t, i) => (t - (way[i - 1] ?? TIP.rest)) * 60), jerk = speed.map((s, i) => Math.abs(s - (speed[i - 1] ?? 0))); assert.ok(Math.max(...speed.map(Math.abs)) < 200 && Math.max(...jerk) < 90, `${Math.max(...speed.map(Math.abs))} degrees a second, ${Math.max(...jerk)} more from one step to the next`); }
});
