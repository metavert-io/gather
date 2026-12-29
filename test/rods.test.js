// The white rods of a visitor's own bowl (web/src/canes.js, LOTS): others than the film's, and where the glass has them too.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { getGpu, closeGpu } from 'daedala';
import { CANES, INSIDE, LOTS, RHYTHMS, layCanes, own, rhythm, shallower, shallowerBy, tellCanes } from '../web/src/canes.js';
import { SHOTS } from '../web/src/film.js';
import { createRecording } from '../web/src/piece.js';

globalThis.fetch = async path => new Response(await readFile(new URL(`../web/public/${path}`, import.meta.url)));
let gpu = null, none = false; try { gpu = await getGpu(); } catch (e) { none = `no WebGPU here: ${e.message}`; } after(closeGpu);
const TAU = Math.PI * 2, rec = await createRecording(), shot = SHOTS.find(s => s.name === 'canes'), skins = rec.skins(rec.stages[shot.from[0]].from + shot.from[1], shot.secs, shot.clock && (t => shot.clock(t, rec))), roll = shot.roll(skins.outline), laid = which => layCanes({ roll, skinAt: skins.at, which });
// where rod ri of repeat k lies s metres along the wall, and its half width there, in shares of a repeat: what the plate and the skin have of it, told as the glass is
const place = (lot, k, ri, s) => { const w = own(k + lot * CANES.count, ri), r = INSIDE[ri], [first, second, fast, most] = w.thins; return { at: w.at + r.wander[0] * Math.sin(s * TAU / r.wander[1] + w.phase), half: r.width / 2 * w.wide * (1 + most * (0.65 * Math.sin(s * fast + first) + 0.35 * Math.sin(s * fast * 2.3 + second))) }; };

test('other rods in the place of the film’s, and then the film’s again: all that the shaders are told of them is as it was, to the last digit', () => {
  const all = t => [t.cane, t.lies, t.thins, ...t.lying.map(v => v.toArray()), ...t.more.map(v => v.toArray())].map(v => [...v]), told = tellCanes(laid(0)), film = all(told), arrays = [told.cane, told.lies, told.thins, ...told.lying, ...told.more], before = laid(0);
  assert.equal(before.lot, 0, 'the film’s are not the first lot'); told.lay(laid(5)); const five = laid(5); assert.notEqual(five.lot, 5); assert.ok(five.every((c, i) => Math.abs(c.turn - before[i].turn) > 1e-5 && c.phase !== before[i].phase && c.thick !== before[i].thick), 'some rod lies where the film’s does'); assert.notDeepEqual(all(told), film);
  assert.deepEqual(all(told), all(tellCanes(laid(5))), 'they are not what they would be if they had been laid first'); told.lay(laid(0)); assert.deepEqual(all(told), film); assert.ok([told.cane, told.lies, told.thins, ...told.lying, ...told.more].every((v, i) => v === arrays[i]), 'what the graphics card reads is another array now');
  for (const which of [-1, LOTS.length, 1.5, '3', null]) assert.throws(() => laid(which), /none of the lots/, `${which}`); assert.throws(() => layCanes({ roll, skinAt: skins.at, lot: 3 })); assert.throws(() => told.lay(laid(0).slice(1)));
});

test('sixty-four lots of rods: no two alike; in each, all of them are rolled over, and nowhere along the wall do two lie in one another', () => {
  assert.equal(LOTS.length, 64); assert.equal(new Set(LOTS).size, 64); assert.equal(LOTS[0], 0); assert.ok(LOTS.every(l => (l + 1) * CANES.count <= 6700), 'one is farther out than the shader and these sums draw alike');
  const top = Math.max(...rec.at(rec.meta.times.at(-1)).shape.s); let least = Infinity, who = null; assert.ok(top > 0.14);   // (the wall ends there)
  for (const [which, lot] of LOTS.entries()) { assert.equal(laid(which).length, CANES.count * CANES.rods.length);
    for (let s = 0.030; s <= top + 0.004; s += 0.001) { const all = []; for (let k = 0; k <= CANES.count; k++) INSIDE.forEach((r, ri) => { const { at, half } = place(lot, k % CANES.count, ri, s); all.push([k + at - half, k + at + half]); }); for (let i = 1; i <= CANES.count * INSIDE.length; i++) { const gap = all[i][0] - all[i - 1][1]; if (gap < least) { least = gap; who = [which, lot, i, s]; } } } }
  if (process.env.SHOW) console.log(`the nearest two are ${least.toFixed(4)} of a repeat apart: ${who}`); assert.ok(least > 0, `${who}: ${-least} of a repeat in one another`);
});

test('eight rhythms, the film’s first: each for as many lots, no two alike, and about as much of the way round covered by each', () => {
  assert.equal(RHYTHMS.length, 8); assert.equal(RHYTHMS[0], null); const seen = new Set(), cover = at => { let c = 0; for (let k = 0; k < CANES.count; k++) INSIDE.forEach((r, ri) => { c += r.width * (at(k, ri)?.times ?? 1) / CANES.count; }); return c; }, film = cover(() => null);
  for (let i = 0; i < LOTS.length; i++) { const of = (k, ri) => rhythm(LOTS[i], k, ri), like = JSON.stringify(Array.from({ length: CANES.count * 3 }, (_, q) => of(Math.floor(q / 3), q % 3))), c = cover(of) / film; if (i < 8) { seen.add(like); if (process.env.SHOW) console.log(`rhythm ${i}: ${c.toFixed(2)} times the film's white`); } else assert.ok(seen.has(like), `lot ${i} has a ninth rhythm`); assert.ok(c > 0.75 && c < 1.15, `lot ${i} covers ${c.toFixed(2)} times as much as the film's`); }
  assert.equal(seen.size, 8); assert.equal(rhythm(1, 0, 0), null, 'a lot that is none of these has the film’s');
});

test('a rod lies on the plate and on the skin where it will be in the glass, whichever lot it is of: these sums beside the shader’s own', { skip: none }, async () => {
  // (the engine's own three.js: a shader can not be made of two)
  const from = createRequire(import.meta.resolve('daedala/nodes/glass')), { Fn, instancedArray, instanceIndex, float, vec4, uniform } = await import(from.resolve('three/tsl')), { handed, rodOf } = await import('daedala/nodes/glass'), ALONG = 6, N = CANES.count * ALONG, lot = uniform(0), draws = handed(CANES.count, INSIDE, lot, rhythm), out = instancedArray(N, 'vec4'); let off = 0;
  for (const [ri, rod] of INSIDE.entries()) { const all = Fn(() => { const i = float(instanceIndex), r = rodOf(rod, ri, i.div(ALONG).floor(), i.mod(ALONG).mul(0.02).add(0.034), draws); out.element(instanceIndex).assign(vec4(r.at, r.half, 0, 0)); })().compute(N);
    for (const [which, l] of LOTS.entries()) { lot.value = l; gpu.renderer._nodes.nodeFrame.update(); gpu.renderer.compute(all); const v = new Float32Array(await gpu.renderer.getArrayBufferAsync(out.value)), canes = laid(which); for (let k = 0; k < CANES.count; k++) { const c = canes[k * INSIDE.length + ri]; assert.ok(Math.abs(c.turn / TAU * CANES.count - k - own(k + l * CANES.count, ri).at) < 1e-9); for (let j = 0; j < ALONG; j++) { const p = place(l, k, ri, j * 0.02 + 0.034); off = Math.max(off, Math.abs(v[4 * (k * ALONG + j)] - p.at), Math.abs(v[4 * (k * ALONG + j) + 1] - p.half)); } } } }
  if (process.env.SHOW) console.log(`${off.toExponential(1)} of a repeat apart at the most`); assert.ok(off < 1e-5, `${off} of a repeat apart`);
});

test('rolled flush, the broad rods are as deep in the glass as they were thick on the plate, at its solid end as by the pipe; and the shader is told what these sums are', { skip: none }, async () => {
  // (their round side is met at depth + thick / 2 of the wall by the pipe, and at so much less of it elsewhere as `shallower` says. The recording has how thick the glass is there, layer by layer, when they have just been rolled flush. It is not even: a third of a millimetre too much or too little here and there is as near as one straight line comes)
  const { r, y, s, w } = rec.at(rec.stages.flush.to).shape, J = rec.meta.M + 1, [broad] = INSIDE, all = []; for (let i = 0; i <= rec.meta.N; i++) { const at = s[i * J]; if (at < CANES.nose || at > CANES.shoulder) continue; const to = shallowerBy(at) * (broad.depth + broad.thick / 2); let deep = 0; for (let a = i * J + 1; ; a++) { const d = Math.hypot(r[a] - r[a - 1], y[a] - y[a - 1]); if (w[a] >= to) { deep += d * (to - w[a - 1]) / (w[a] - w[a - 1]); break; } deep += d; } all.push([at, deep]); }
  const mean = all.reduce((q, [, d]) => q + d, 0) / all.length, off = Math.max(...all.map(([, d]) => Math.abs(d - CANES.rods[0].thick))); if (process.env.SHOW) console.log(`${all.length} places: ${(mean * 1e3).toFixed(2)} mm deep on the whole, ${(off * 1e3).toFixed(2)} mm off at the most`); assert.ok(all.length > 40); assert.ok(Math.abs(mean - CANES.rods[0].thick) < 0.1e-3 && off < 0.35e-3, `${mean} m deep on the whole, ${off} m off at the most`);
  // (told as one share of the wall all along, as they were, they were five times as deep at the solid end as there was rod)
  assert.ok(shallowerBy(CANES.nose) < 0.25 && shallowerBy(CANES.shoulder) > 0.95); const from = createRequire(import.meta.resolve('daedala/nodes/glass')), { Fn, instancedArray, instanceIndex, float } = await import(from.resolve('three/tsl')), N = 160, out = instancedArray(N, 'float');
  gpu.renderer.compute(Fn(() => { out.element(instanceIndex).assign(shallower(float(instanceIndex).mul(0.001))); })().compute(N)); const v = new Float32Array(await gpu.renderer.getArrayBufferAsync(out.value)); for (let i = 0; i < N; i++) assert.ok(Math.abs(v[i] - shallowerBy(i * 0.001)) < 1e-5 && v[i] > 0 && v[i] <= 1, `${i} mm along: ${v[i]} in the glass, ${shallowerBy(i * 0.001)} here`);
});
