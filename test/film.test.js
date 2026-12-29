// The film's clockwork (web/src/film.js), tried on the recording itself, without a graphics card.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { OVEN, SHOTS, burnsAt, nearing, pushed, tallness, turnedAt, watched } from '../web/src/film.js';
import { createRecording } from '../web/src/piece.js';
import { paced } from '../web/src/controls.js';
import { windOn } from '../web/src/pot.js';
import { KILN } from '../scenes/layout.ts';

// (the page fetches the recording: here it comes from the disk. The shots are set up as the page does it: making.js)
globalThis.fetch = async path => new Response(await readFile(new URL(`../web/public/${path}`, import.meta.url)));
const rec = await createRecording(), shots = SHOTS.map(s => { const start = rec.stages[s.from[0]].from + s.from[1]; const skins = s.roll && rec.skins(start, s.secs, s.clock && (t => s.clock(t, rec))); return { ...s, start, ...(skins && { outline: skins.outline, rolled: s.roll(skins.outline) }) }; });

test('a shot that turns as the recording did reads that where there is a recording: outside of it the angle stands still, and then jumps', () => {
  for (const s of shots) { const asked = new Set(), listens = { ...rec, angleAt: t => { asked.add(t); return rec.angleAt(t); } }, at = turnedAt(s, listens); for (let x = 0; x <= s.secs; x += 1 / 20) at(x);
    if (asked.size > 1) for (const t of asked) assert.ok(rec.has(t), `${s.name} asks how far the piece was turned at ${t.toFixed(2)} s, which is not in the recording`); }
});

test('nothing turns by jerks: from one picture to the next the turning of the piece gets faster or slower by a degree at the most', () => {
  for (const s of shots) { const at = turnedAt(s, rec), n = Math.floor(s.secs * 60); for (let i = 1; i < n; i++) { const jerk = Math.abs(at((i + 1) / 60) - 2 * at(i / 60) + at((i - 1) / 60)) * 180 / Math.PI; assert.ok(jerk < 1, `${s.name}, ${(i / 60).toFixed(2)} s: ${jerk.toFixed(1)} degrees`); } }
});

// (what the eye follows is the glass itself: the pipe's turning, and how far the glass there is wound against it. The places are places in the glass, not rows of the mesh, which move along it as the piece is cut)
test('nor does its skin, at four places in the glass; and what stands still starts to turn softly, by half a degree a picture at the most', () => {
  const { N, M } = rec.meta, J = M + 1, wound = at => { const { s, turn } = rec.shape; let i = 1; while (i <= N && s[i * J] < at) i++; if (i > N) return NaN; const a = (i - 1) * J, b = i * J; return turn[a] + (turn[b] - turn[a]) * (at - s[a]) / Math.max(s[b] - s[a], 1e-9); };
  for (const q of shots) { const at = turnedAt(q, rec), clock = q.clock ? t => q.clock(t, rec) : t => q.start + t, n = Math.floor(q.secs * 60), show = t => rec.at(Math.max(clock(t), 0)); show(0); const places = [0.15, 0.4, 0.65, 0.9].map(k => rec.shape.s[Math.round(N * k) * J]);
    const kept = Array.from({ length: n + 1 }, (_, i) => { const a = at(i / 60); show(i / 60); return places.map(p => a + wound(p)); });
    for (let i = 1; i < n; i++) places.forEach((_, k) => { const was = Math.abs(kept[i][k] - kept[i - 1][k]) * 180 / Math.PI, jerk = Math.abs(kept[i + 1][k] - 2 * kept[i][k] + kept[i - 1][k]) * 180 / Math.PI; assert.ok(!(jerk >= (was < 0.05 ? 0.5 : 1)), `${q.name}, ${(i / 60).toFixed(2)} s, place ${k + 1} from the tip: ${jerk.toFixed(1)} degrees`); }); }
});

test('a pipe that is turned faster or slower does so without a step: at every moment that was kept, but where a stage begins, it turns as fast after it as before', () => {
  const { times, starts } = rec.meta, begins = rec.meta.stages.map(q => q.from), e = 1e-4;
  for (let i = 1; i < times.length - 1; i++) { const t = times[i]; if (starts.includes(i) || starts.includes(i + 1) || !rec.has(t - 0.01) || !rec.has(t + 0.01) || begins.some(b => Math.abs(b - t) < 2e-3)) continue;
    const step = Math.abs((rec.angleAt(t + e) - rec.angleAt(t)) - (rec.angleAt(t) - rec.angleAt(t - e))) / e; assert.ok(step < 0.2, `${rec.stageAt(t).name}, ${t} s: ${step.toFixed(2)} radians a second`); }
});

test('what is rolled lies on what it is rolled on: however it is tipped up, no part of it is half a millimetre inside that', () => {
  const rolled = shots.filter(q => q.rolled); assert.equal(rolled.length, 4);
  for (const q of rolled) for (let t = 0; t <= q.secs; t += 1 / 120) { const gap = Math.min(...q.outline(t).map(p => q.rolled.gap(t, p))) * 1000; assert.ok(gap > -0.5, `${q.name}, ${t.toFixed(2)} s: ${(-gap).toFixed(2)} mm deep`); }
});

test('a take that is told in two shots goes on where it was: the pipe, the glass, the eye, and the fire behind it, how bright it is and how it burns', () => {
  const of = name => shots.find(q => q.name === name), begins = q => SHOTS.slice(0, shots.indexOf(q)).reduce((n, s) => n + s.secs, 0), when = (q, t) => (q.clock ? q.clock(t, rec) : q.start + t), burns = (q, t) => burnsAt({ ...q, begins: begins(q) }, t, when(q, t)), apart = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])), told = (v, t) => (typeof v === 'function' ? v(t) : v), held = q => q.burns?.like ?? told(q.ev, 0);
  for (const [first, then] of [['melt', 'melting'], ['twist', 'snip'], ['spin', 'slow']]) { const a = of(first), b = of(then), p = a.pose(a.secs, { rec }), q = b.pose(0, { rec });
    assert.ok(p.at.distanceTo(q.at) < 1e-5 && p.along.angleTo(q.along) < 1e-4, `${first} and ${then}: the pipe`); assert.ok(Math.abs(turnedAt(a, rec)(a.secs) - turnedAt(b, rec)(0)) < 1e-3 && Math.abs(when(a, a.secs) - when(b, 0)) < 1e-3, `${first} and ${then}: the glass`);
    for (const k of ['at', 'look']) assert.ok(apart(a.camera[k](a.secs), b.camera[k](0)) < 1e-5, `${first} and ${then}: the eye`);
    // (in the fire itself there is no shop behind the glass)
    assert.ok(Math.abs(told(a.ev, a.secs) - told(b.ev, 0)) < 1e-6 && (a.set === 'fire' || Math.abs(held(a) - held(b)) < 1e-6), `${first} and ${then}: how it is exposed, and how far the fire is held back`);
    assert.ok(a.set === 'fire' || Math.abs(burns(a, a.secs) - burns(b, 0)) < 1e-3, `${first} and ${then}: its flames`); }
});

// (a blade's tip dipped into the glass's shoulder where they came while the neck was still short. How long it has to be: chosen, by pictures in which they pass clear of it. A tip is over the middle of the neck when they are as far from their place as it reaches past that, 29 mm: tools.js)
test('the shears come to a neck that is there: when a tip is over the middle of it, that has been drawn out by 3 mm at the least', () => {
  const s = shots.find(q => q.name === 'snip'); let off = 1, t = 0; const T = { tweezers() {}, above: () => 0, shears(o) { off = o.away; } }; for (; off > 0.029 && t < s.secs; t += 1 / 240) s.tools(T, { t, tip: 0 });
  assert.ok(t < s.secs, 'they never come'); assert.ok(s.glass(t).nub.pulled > 0.003, `${(s.glass(t).nub.pulled * 1000).toFixed(1)} mm at ${t.toFixed(2)} s`);
});

// (told at a few heights of the sun and by straight lines between, day broke in little stairs)
test('the light of the night comes and goes without stairs: at 60 pictures a second, how fast the sky, the fire and the panes brighten changes by a fifteenth of a stop from one to the next at the most', () => {
  // (in every shot that has a day of its own: the oven's opening, and the bowl in the sun. The night is told in the shut oven, where no light of the sky comes)
  const told = (v, t) => (typeof v === 'function' ? v(t) : v), days = shots.filter(q => q.day); assert.equal(days.length, 2);
  for (const s of days) { const n = Math.floor(s.secs * 60), seen = { 'the sky': t => s.day(t).sky[1], 'its red': t => s.day(t).sky[0], 'the fire': t => s.day(t).fire[0], ...(told(s.work, 0) > 0 && { 'the panes': t => told(s.work, t) }) };
    for (const [what, f] of Object.entries(seen)) { const v = Array.from({ length: n }, (_, i) => Math.log2(f(i / 60)) - told(s.ev, i / 60)); for (let i = 1; i < n - 1; i++) { const jolt = Math.abs(v[i + 1] - 2 * v[i] + v[i - 1]); assert.ok(jolt < 1 / 15, `${s.name}: ${what}, ${(i / 60).toFixed(2)} s: ${jolt.toFixed(3)} stops`); } } }
});

// ---------------------------------------------------------------- moved as by hands (web/src/hands.js)
test('hands turn the pipe now slower, now faster, but never back while they mean to go on, and by the end of the shot they have turned it as far as was planned', () => {
  const by = shots.filter(s => s.turned); assert.ok(by.length > 12, 'most shots are turned by hand');
  for (const s of by) { const h = pushed(s), n = Math.round(s.secs * 60), pace = Array.from({ length: n }, (_, i) => (h((i + 1) / 60) - h(i / 60)) * 60), least = Math.min(...pace), most = Math.max(...pace);
    assert.ok(least > 0 && most < 3, `${s.name}: from ${least.toFixed(2)} to ${most.toFixed(2)} times as fast as planned`); assert.ok(most - least > 0.10, `${s.name} is turned like a motor`); assert.ok(Math.abs(h(s.secs) - s.secs) < 1e-6 && Math.abs(h(0)) < 1e-6, `${s.name} ends ${(h(s.secs) - s.secs).toFixed(4)} s off`); }
});

// (18 stripes, 20 degrees apart: moved on by more than half of that from one picture of the video to the next, thirty a second, they seem to go backwards. In the spin they do go that fast, and are smeared: film.js, swept)
test('where the stripes can be read they never seem to run backwards: they go on by less than half the way to the next one from picture to picture of the video', () => {
  for (const s of shots) { if (s.swept || !s.colour(1).canes) continue; const at = turnedAt(s, rec), n = Math.floor(s.secs * 60); for (let i = 2; i <= n; i++) { const step = Math.abs(at(i / 60) - at((i - 2) / 60)) * 180 / Math.PI; assert.ok(step < 10, `${s.name}, ${(i / 60).toFixed(2)} s: ${step.toFixed(1)} degrees`); } }
});

test('whoever holds the camera does not shake it, and has not moved while the film cuts from one half of a take to the other', () => {
  let begins = 0; const seen = shots.map(s => { const o = { ...s, begins }; begins += s.secs; return o; }), of = name => seen.find(s => s.name === name), apart = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  for (const [a, b] of [['melt', 'melting'], ['twist', 'snip'], ['spin', 'slow'], ['shelf', 'shut'], ['shut', 'night'], ['night', 'opened']]) for (const k of [0, 1]) { const far = apart(watched(of(a), of(a).secs)[k], watched(of(b), 0)[k]); assert.ok(far < 0.0005, `${a} and ${b}: ${(far * 1000).toFixed(2)} mm`); }
  // (how sharply its way changes: % of the picture's height, from one picture of sixty a second to the next)
  for (const s of seen) { const way = t => { const [look, eye] = watched(s, t), d = look.map((v, i) => v - eye[i]), r = Math.hypot(...d); return d.map(v => v / r); }, k = 50 / Math.tan(s.camera.fov * Math.PI / 360); for (let i = 1; i < s.secs * 60 - 1; i++) { const [a, b, c] = [i - 1, i, i + 1].map(j => way(j / 60)), jolt = Math.hypot(...b.map((v, q) => c[q] - 2 * v + a[q])) * k; assert.ok(jolt < 0.12, `${s.name}, ${(i / 60).toFixed(2)} s: ${jolt.toFixed(3)} %`); } }
});

// ---------------------------------------------------------------- the oven
test('the oven of the film is the one that stands in the shop, and its door is shut on the bowl for the night', () => {
  const same = (a, b, says) => assert.ok(Math.abs(a - b) < 1e-9, says ?? `${a} is not ${b}`), { front, shelf, door: { low, rises } } = KILN, of = name => shots.find(s => s.name === name), door = (name, t) => of(name).oven(t, rec).door ?? low, end = name => of(name).secs, wide = 0.45;
  same(OVEN.shelf, shelf); same(OVEN.mouth, front); same(OVEN.shut, low, 'shut is where the door hangs in the shop');
  same(door('oven', 0), low); assert.ok(door('oven', end('oven')) > wide, 'it is up when the bowl comes'); for (let t = 0; t <= end('shelf'); t += 1 / 30) assert.ok(door('shelf', t) > wide); assert.ok(door('shut', 0) > wide); same(door('shut', end('shut')), low); for (let t = 0; t <= end('night'); t += 1 / 30) same(door('night', t), low); same(door('opened', 0), low); assert.ok(door('opened', end('opened')) > 0.30);
  for (const name of ['oven', 'shelf', 'shut', 'opened']) for (let t = 0; t <= end(name); t += 1 / 60) { const y = door(name, t); assert.ok(y >= low - 1e-9 && y <= low + rises, `${name}, ${t.toFixed(2)} s: its edge at ${y.toFixed(3)} m`); }
});

test('the bowl and its rod touch nothing on their way into the oven: neither the door, nor the edges of the mouth, nor the table; and it goes no deeper into the pad than what that gives', () => {
  const { x, front, half, roof, door: { low, thick, off } } = KILN, J = rec.meta.M + 1, TABLE = { x: [0.12 - 0.95, 0.12 + 0.95], z: 0.02 + 0.625, top: -0.022 }, ROD = 0.006, LONG = 1.42; let through = 0, over = 0, deepest = 0;
  for (const s of ['oven', 'shelf', 'shut'].map(n => shots.find(q => q.name === n))) for (let t = 0; t <= s.secs; t += 1 / 60) {
    rec.at(s.start + t); const { at, along } = s.pose(t, { rec }), side = at.clone().set(along.z, 0, -along.x).normalize(), up = along.clone().cross(side).normalize(), edge = s.oven(t, rec).door ?? low, when = `${s.name}, ${t.toFixed(2)} s`, { r, y } = rec.shape;
    const clears = (p, what, much = 0) => { if (p.z > front - off - thick && p.z < front + 0.02) { through++; const gap = Math.min(half - Math.abs(p.x - x), p.y - 0, Math.min(edge, roof) - p.y) - much; assert.ok(gap > 0.012, `${when}: ${what} comes within ${(gap * 1000).toFixed(0)} mm of the mouth's edge or the door`); } };
    for (let k = 0; k <= rec.meta.N; k += 4) for (let a = 0; a < 24; a++) { const f = a / 24 * 2 * Math.PI, p = at.clone().addScaledVector(along, y[k * J]).addScaledVector(side, r[k * J] * Math.cos(f)).addScaledVector(up, r[k * J] * Math.sin(f)); clears(p, 'the bowl'); if (p.z > front + 0.05) deepest = Math.min(deepest, p.y); }
    if (s.name === 'oven' || (s.name === 'shelf' && t < 1.75)) for (let d = 0.14; d < 0.13 + LONG; d += 0.02) { const p = at.clone().addScaledVector(along, -d); clears(p, 'the rod', ROD); if (p.z < TABLE.z && p.x > TABLE.x[0] && p.x < TABLE.x[1]) { over++; assert.ok(p.y > TABLE.top + ROD + 0.005, `${when}: the rod is ${((p.y - TABLE.top - ROD) * 1000).toFixed(0)} mm over the table`); } }
  }
  assert.ok(through > 100 && over > 20, 'both were looked at'); assert.ok(deepest > -0.0045, `${(-deepest * 1000).toFixed(1)} mm into the pad`);
});

// (the paddle: 16 mm thick, 10 cm wide for its first 9 cm, 36 cm from where the glass lies on it to the end of its handle, as web/src/tools.js has it. Its corners are worn round by 4 mm: so its flat top is looked at from there on)
test('the paddle is under the foot before the knock, touches the bowl while that comes down and is never inside it, and is out of the oven, clear of the rod and of its door, when that falls', () => {
  const { x, front, half, door: { low, thick, off } } = KILN, J = rec.meta.M + 1, THICK = 0.016, WIDE = 0.050, BLADE = 0.092, LONG = 0.41; let start = 0, deepest = 0, held = 0, came = null, last = 0, most = 0, was = null, byRod = 1;
  for (const s of ['shelf', 'shut'].map(n => shots.find(q => q.name === n))) { for (let t = 0; t <= s.secs + 1e-9; t += 1 / 120) {
    let paddle = null, rod = null; const T = new Proxy({}, { get: (_, k) => (k === 'above' ? () => 0 : q => { if (k === 'lets') paddle = q; if (k === 'punty') rod = q; }) }); rec.at(s.start + t); s.tools(T, { t, tip: 0, spin: 0 }); const T0 = start + t; if (!paddle) { was = null; continue; } came ??= T0; last = T0;
    const { end, along, up } = paddle, side = up.clone().cross(along), { at, along: axis } = s.pose(t, { rec }), across = at.clone().set(axis.z, 0, -axis.x).normalize(), over = axis.clone().cross(across).normalize(), { r, y } = rec.shape, edge = s.oven(t, rec).door ?? low; let near = 1;
    if (was) most = Math.max(most, end.distanceTo(was) * 120); was = end.clone();
    for (let k = 0; k <= rec.meta.N; k += 2) for (let a = 0; a < 48; a++) { const f = a / 48 * 2 * Math.PI, p = at.clone().addScaledVector(axis, y[k * J]).addScaledVector(across, r[k * J] * Math.cos(f)).addScaledVector(over, r[k * J] * Math.sin(f)).sub(end), l = p.dot(along), w = Math.abs(p.dot(side)), h = p.dot(up), out = Math.hypot(Math.max(Math.abs(h) - THICK / 2 + 0.004, 0), Math.max(0.004 - l, l - BLADE, 0), Math.max(w - WIDE + 0.004, 0)) - 0.004; near = Math.min(near, out); }
    deepest = Math.min(deepest, near); if (T0 > 2.15 && T0 < 3.1) { assert.ok(near < 0.0045, `${T0.toFixed(2)} s: it is ${(near * 1000).toFixed(1)} mm from the bowl, which it lets down`); held++; }
    if (rod && T0 < 1.75) for (let l = 0; l < LONG; l += 0.02) { const p = end.clone().addScaledVector(along, l), pose = s.pose(t, { rec }), d = p.clone().sub(pose.at), q = d.dot(pose.along); if (q < -0.05) byRod = Math.min(byRod, d.addScaledVector(pose.along, -q).length() - THICK / 2 - 0.006); }
    for (let l = 0; l <= LONG; l += 0.01) { const p = end.clone().addScaledVector(along, l), w = l < BLADE ? WIDE : 0.016; if (p.z > front - off - thick && p.z < front + 0.02) assert.ok(half - Math.abs(p.x - x) - w > 0.004 && p.y - THICK / 2 > -0.0035 && edge - p.y - THICK / 2 > 0.012, `${T0.toFixed(2)} s: it meets the mouth or the door, ${((half - Math.abs(p.x - x) - w) * 1000).toFixed(0)} mm from its side (${p.toArray().map(v => v.toFixed(3))}, the door at ${edge.toFixed(3)})`); }
  } start += s.secs; }
  assert.ok(came < 1.0 && held > 50 && last < start, 'it comes, holds and goes'); assert.ok(byRod > 0.004, `${(byRod * 1000).toFixed(1)} mm from the rod`); assert.ok(deepest > -0.0030, `${(-deepest * 1000).toFixed(1)} mm in the glass`); assert.ok(most < 4, `${most.toFixed(1)} m/s`);
});

// (how far the bowl's own zero is over what it stands on, and how wide the ring is that it stands on: as web/src/making.js has them)
const stood = rec => { const J = rec.meta.M + 1, { r, y } = rec.shape, low = Math.min(...y); let wide = 0; for (let k = 0; k <= rec.meta.N; k++) if (y[k * J] - low < 0.0004) wide = Math.max(wide, r[k * J]); return { y: -low, r: wide }; };
test('from the oven to the stone nothing changes but what is round the bowl: the same place of the eye beside it, the same lens, the same sun, the same stripes toward it', () => {
  const a = shots.find(s => s.name === 'opened'), b = shots.find(s => s.name === 'stone'), e = a.secs; const J = rec.meta.M + 1; rec.at(b.start); const REST = stood(rec), from = a.pose(e, { rec, REST }).at, to = b.pose(0, { rec, REST }).at;
  for (const k of ['at', 'look']) { const p = a.camera[k](e), q = b.camera[k](0), far = Math.hypot(...p.map((v, i) => (v - [from.x, 0, from.z][i]) - (q[i] - [to.x, 0, to.z][i]))); assert.ok(far < 0.0015, `${k}: ${(far * 1000).toFixed(1)} mm`); }
  assert.equal(a.camera.fov, b.camera.fov); assert.equal(turnedAt(a, rec)(e), turnedAt(b, rec)(0)); const p = a.day(e).sun, q = b.day(0).sun; assert.ok(Math.abs(p.up - q.up) < 0.05 && Math.abs(p.round - q.round) < 0.05, 'the sun stands where it stood');
  const ev = s => (typeof s.ev === 'function' ? s.ev(s === a ? e : 0) : s.ev); assert.ok(Math.abs(ev(a) - ev(b)) < 0.01); assert.equal(a.balance, b.balance); assert.ok(Math.abs(a.vivid(e) - b.vivid(0)) < 1e-3, 'its colours are drawn as strongly');
});

// (the sun as it stands when the film is over; windows from far wider than high to an upright phone; and of the light only what falls on the stone, 84 cm across. The shapes are those that a hand can make, from a tumbler to a plate)
test('where the film ends, all of the glass and all of the light that it throws on the stone lie in the picture, for a bowl of any shape and a window of any', () => {
  const RAD = Math.PI / 180, last = shots.find(s => s.name === 'stone'), { up, round } = last.day(last.secs + 2.2).sun, way = [Math.sin(round * RAD) * Math.cos(up * RAD), Math.sin(up * RAD), -Math.cos(round * RAD) * Math.cos(up * RAD)], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a.reduce((v, x, i) => v + x * b[i], 0), unit = a => a.map(v => v / Math.hypot(...a));
  for (const [wide, high] of [[0.1203, 0.1118], [0.0565, 0.120], [0.060, 0.150], [0.077, 0.135], [0.105, 0.125], [0.120, 0.090], [0.135, 0.065], [0.145, 0.045]]) for (const window of [2.4, 1.78, 1.6, 1.33, 1.15, 0.95, 0.75, 0.56, 0.46]) { const near = nearing({ wide, high }, 7.6), { secs } = near, camera = near.camera.shaped(window), eye = camera.at(secs), f = unit(camera.look(secs).map((v, i) => v - eye[i])), r = unit(cross(f, [0, 1, 0])), u = cross(r, f), k = tallness(camera.fov, window, camera.upright(secs)); let most = 0;
    for (let i = 0; i < 90; i++) { const a = i * 4 * RAD, x = Math.cos(a) * wide, z = Math.sin(a) * wide, falls = [x - way[0] / way[1] * high, 0, z - way[2] / way[1] * high], off = Math.hypot(falls[0], falls[2]), places = { rim: [x, high, z], light: falls.map(v => v * Math.min(1, 0.42 / off)) };
      for (const n in places) { const d = places[n].map((v, j) => v - eye[j]), deep = dot(d, f), across = dot(d, r) / deep / k / window, over = dot(d, u) / deep / k; most = Math.max(most, Math.abs(across), Math.abs(over)); assert.ok(Math.abs(across) < 0.98 && over < 0.90 && over > -0.98, `${(wide * 200).toFixed(0)} x ${(high * 100).toFixed(0)} cm, in a window ${window} times as wide as high, its ${n}: ${across.toFixed(2)}, ${over.toFixed(2)}`); } }
    // (nor does one stand farther off than it takes: they reach close to an edge of the picture; or the bowl itself fills as much of the width as it may; or one stands as near as one comes)
    const [, , far] = camera.best, fills = wide / (far * k * window); assert.ok(most > 0.84 || fills > 0.45 || far < 0.421, `${(wide * 200).toFixed(0)} x ${(high * 100).toFixed(0)} cm, in a window ${window} times as wide as high: they reach no farther than ${most.toFixed(2)}`); }
});

// (the glass is wound on by hand, as the film tells it, and is the recorded gather from then on: skin, bubble's place and all that lies between, which carries the heat)
test('the gather that is wound on has become the recorded one by the time that takes over: every place in it is within a hundredth of a millimetre', () => {
  const { shape: S } = rec, at = rec.stages.gather.from, from = { coat: 0.0152, past: 0.030 }; rec.at(at); const r = S.r.slice(), y = S.y.slice(); windOn(S, 1 - 1e-6, from); let far = 0; for (let i = 0; i < r.length; i++) far = Math.max(far, Math.hypot(S.r[i] - r[i], S.y[i] - y[i])); assert.ok(far < 1e-5, `${(far * 1000).toFixed(3)} mm`);
  // (nor does anything in it leap on the way there. At 60 pictures a second it takes some 150 to wind it on: from one to the next, how far a place goes changes by less than a sixth of a millimetre)
  const kept = Array.from({ length: 151 }, (_, k) => { rec.at(at); if (k < 150) windOn(S, Math.max(k, 1) / 150, from); return [S.r.slice(), S.y.slice()]; }); let leap = 0; for (let k = 60; k < 150; k++) for (let i = 0; i < r.length; i++) leap = Math.max(leap, Math.hypot(...[0, 1].map(c => kept[k + 1][c][i] - 2 * kept[k][c][i] + kept[k - 1][c][i]))); assert.ok(leap < 0.001 / 6, `${(leap * 1000).toFixed(3)} mm`);
});

test('what the page says of time\u2019s speed, in a shot that keeps one, is right to within a fifth', () => {
  const parts = { '1¼': 1.25, '1½': 1.5, '⅕': 1 / 5, '¼': 1 / 4, '⅓': 1 / 3, '½': 1 / 2 }; let tried = 0;
  for (const s of shots) { if (!s.clock || s.lifelike) continue; const at = t => s.clock(t, rec), n = 40, rates = Array.from({ length: n }, (_, i) => (at(s.secs * (i + 1) / n) - at(s.secs * i / n)) / (s.secs / n)), most = Math.max(...rates); if (most - Math.min(...rates) > 0.02 * most) continue;
    const says = paced(most), word = says.match(/(?:up|to) ([\d,¼½⅓⅕]+)/)?.[1], told = word ? parts[word] ?? +word.replaceAll(',', '') : 1; tried++; assert.ok(Math.max(told / most, most / told) < 1.2, `${s.name} runs at ${most.toFixed(2)} times life\u2019s speed, and the page says "${says}"`); }
  assert.ok(tried > 3, 'there are such shots');
});
