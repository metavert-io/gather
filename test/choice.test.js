// What a visitor can choose at the table (web/src/offers.js), which side of what they made is turned to them (colour.js), and the first look at a bowl that was sent, worked out on half the mesh (bench.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { createHotGlass } from 'daedala/solvers/hotglass';
import { transmitted } from 'daedala/solvers/glassoptics';
import { making } from '../making/stages.js';
import { readStart, thinned } from '../making/start.js';
import { GATHER, gathered, puff } from '../making/tools.js';
import { sideWith } from '../web/src/colour.js';
import { GLASS, GRAIN, USUAL, asked, swatch, tells } from '../web/src/offers.js';
import { createRecording } from '../web/src/piece.js';
import { FIELDS, finer } from '../web/src/reel.js';

globalThis.fetch = async path => new Response(await readFile(new URL(`../web/public/${path}`, import.meta.url)));
const rec = await createRecording(), film = rec.film, start = await readFile(new URL('../web/public/data/start.pack', import.meta.url)), chosen = (glass, more = {}) => asked({ ...USUAL, glass, ...more });

// (how unlike two colours are to an eye: Ottosson's Oklab, 2020, in which two hundredths is just to be seen side by side)
const lab = ([r, g, b]) => { const [l, m, s] = [0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b, 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b].map(v => Math.cbrt(Math.max(v, 0))); return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]; };

// (the hue of what is said, degrees in that space; and how light it is by then, at the most. What has no hue any more has only that)
const SAID = { greener: [180, 216, 1], golden: [80, 98, 1], 'almost red': [30, 45, 1], 'dark red': [20, 40, 0.55], 'almost black': [0, 360, 0.30] };

test('a glass of which it is said that it looks otherwise while it is hot looks so, by what was measured of it; and none of which nothing is said changes as much as they do', () => {
  const far = { told: [], not: [] }; for (const [name, { hot }] of Object.entries(GLASS)) { const { dye, words } = chosen(name), [cold, warm] = [20, 480].map(c => lab(transmitted(dye, 0.0002, c))), much = Math.hypot(...cold.map((v, i) => v - warm[i])), hue = ((Math.atan2(warm[2], warm[1]) * 180 / Math.PI) % 360 + 360) % 360; if (process.env.SHOW) console.log(name.padEnd(10), much.toFixed(3), hue.toFixed(0), warm[0].toFixed(2), hot ?? '');
    far[hot ? 'told' : 'not'].push(much); assert.equal(!!words, !!hot, name); if (!hot) continue; const [from, to, light] = SAID[hot]; assert.ok(hue >= from && hue <= to && warm[0] <= light, `${name} should look ${hot} at 480 C: hue ${hue.toFixed(0)}, lightness ${warm[0].toFixed(2)}`); assert.match(words.through, new RegExp(`the ${GLASS[name].name.toLowerCase()} looks ${hot}$`)); }
  assert.ok(Math.min(...far.told) > Math.max(...far.not), `${Math.min(...far.told).toFixed(3)} and ${Math.max(...far.not).toFixed(3)}`); assert.ok(Math.min(...far.told) > 0.04, 'one sees nothing of what is said');
  // (of two, the one of which there is something to say)
  assert.match(chosen('cobalt', { second: 'red' }).words.through, /red looks almost black/); assert.equal(chosen('cobalt', { second: 'violet' }).words, null); for (const what of ['glass', 'second', 'grain', 'rods', 'copper', 'gold']) assert.ok(tells(what, USUAL).length > 3, what);
});

test('the side with the most colour on it is found, wherever the glass has been turned to; and none where it lies evenly', () => {
  const at = (deg, more = {}) => ({ s: 0.05, turn: deg * Math.PI / 180, size: 0.004, when: 1, ...more }), skinAt = turn => () => ({ r: 0.05, turn }), deg = o => ((o.way * 180 / Math.PI) % 360 + 360) % 360;
  const some = [at(80), at(100), at(90, { size: 0.008 })]; assert.ok(Math.abs(deg(sideWith({ grains: some, skinAt: skinAt(0) })) - 90) < 1e-9); assert.ok(Math.abs(deg(sideWith({ grains: some, skinAt: skinAt(Math.PI / 2) })) - 180) < 1e-9); assert.ok(sideWith({ grains: some, skinAt: skinAt(0) }).much > 0.95);
  // (what came round after the roll was over did not stick)
  const late = at(270, { size: 0.05, when: 3 }); assert.ok(Math.abs(deg(sideWith({ grains: [...some, late], till: 2, skinAt: skinAt(0) })) - 90) < 1e-9); assert.ok(Math.abs(deg(sideWith({ grains: [...some, late], skinAt: skinAt(0) })) - 270) < 1);
  assert.ok(sideWith({ grains: Array.from({ length: 36 }, (_, i) => at(i * 10)), skinAt: skinAt(1) }).much < 1e-9); assert.deepEqual(sideWith({ grains: [], skinAt: skinAt(0) }), { way: 0, much: 0 });
});

// (from the stage on that a glimpse begins with. A tenth of what so coarse a mesh is off by itself)
test('of every second row and column of a finished piece all of them come back: those there were as they were, and the others where the film has them', () => {
  const { N, M } = film, J = M + 1, by = 2, from = film.stages.find(s => s.name === 'set').from; let off = 0, at = null, n = 0;
  for (let k = 0; k < film.times.length; k++) { if (film.times[k] < from) continue; n++; const whole = Object.fromEntries(FIELDS.map(f => [f, film.field(f, k)])), few = Object.fromEntries(FIELDS.map(f => [f, Float32Array.from({ length: (N / by + 1) * (M / by + 1) }, (_, q) => whole[f][Math.floor(q / (M / by + 1)) * by * J + (q % (M / by + 1)) * by])])), back = finer({ time: 1, ...few }, { N: N / by, M: M / by }, by);
    assert.equal(back.time, 1); for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const q = i * J + j; if (i % by === 0 && j % by === 0) for (const f of FIELDS) assert.equal(back[f][q], whole[f][q]); const d = Math.hypot(back.r[q] - whole.r[q], back.y[q] - whole.y[q]); if (d > off) { off = d; at = `row ${i}, column ${j}, ${film.times[k].toFixed(2)} s`; } } }
  if (process.env.SHOW) console.log(`${n} moments, at the most ${(1000 * off).toFixed(3)} mm off: ${at}`); assert.ok(n > 3); assert.ok(off < 0.00025, `${(1000 * off).toFixed(2)} mm off: ${at}`);
});

test('the first look at a bowl that was sent, on half the page’s mesh, is that bowl: the film’s own, made so, comes out as wide and as high', () => {
  const from = readStart(new Uint8Array(gunzipSync(start))), { state, more } = thinned(from.state, 2); assert.deepEqual([state.N, state.M], [from.N / 2, from.M / 2]); assert.ok(Math.abs(more) < 0.05, `${(100 * more).toFixed(1)} % more glass than its quads hold`); const sum = v => v.reduce((a, b) => a + b, 0); assert.ok(Math.abs(sum(state.volumes) / sum(from.state.volumes) - 1) < 1e-9);
  const g = createHotGlass({ outer: GATHER, inner: puff(), celsius: gathered, along: state.N, across: state.M }); g.load(state); for (const _ of making(g, { from: from.from, on() {} })) { /* on */ }
  const size = ({ r, y }) => [2000 * Math.max(...r), 1000 * (Math.max(...y) - Math.min(...y))], [w, h] = size(g.shape()); rec.play(); const [W, H] = size(rec.at(rec.meta.times.at(-1)).shape); if (process.env.SHOW) console.log(`${w.toFixed(1)} x ${h.toFixed(1)} mm, the film's ${W.toFixed(1)} x ${H.toFixed(1)}`);
  assert.ok(Math.abs(w / W - 1) < 0.03 && Math.abs(h / H - 1) < 0.04, `${w.toFixed(1)} x ${h.toFixed(1)} mm, and the film's is ${W.toFixed(1)} x ${H.toFixed(1)}`);
  assert.throws(() => thinned(from.state, 3), /does not come out even/);
});

test('for every glass in every grain there is a picture of what comes of it, and no picture too many', () => {
  const there = readdirSync(new URL('../web/public/glass/', import.meta.url)).filter(f => !f.startsWith('.')).sort(), wanted = Object.keys(GLASS).flatMap(g => Object.keys(GRAIN).map(n => swatch(g, n).split('/').pop())).sort();
  assert.deepEqual(there, wanted);
});
