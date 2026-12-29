// The reckoning of how finely the film is drawn (web/src/pace.js), tried without a graphics card: a machine that takes so long for so many pixels, a screen, a window, and what comes of it is known beforehand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPace } from '../web/src/pace.js';

const SHOTS = [{ name: 'bowl', secs: 2 }, { name: 'snip', secs: 6 }, { name: 'neck', secs: 4, heavy: 0.95 }, { name: 'open', secs: 4 }, { name: 'stone', secs: 10, samples: 1 }];
const WEIGHT = { bowl: 0.6, snip: 1, neck: 0.9, open: 0.7, stone: 0.5 }, LAPTOP = { dense: true, pixels: 2880 * 1800 }, DESK = { dense: false, pixels: 1440 * 900 };
// a machine: how long a whole picture with one path a pixel takes on it (ms, of the heaviest shot, for each million pixels of the screen `base`), as the page's rules have it: a tenth of that is there however few the pixels are
const took = (per, s, pixels, base = LAPTOP.pixels) => per * WEIGHT[s.name] * base / 1e6 * (0.1 + 0.9 * pixels / base), sized = (pace, s, k) => (0.1 + 0.9 * pace.size(k) ** 2) * (pace.paths(k, s) > 1 ? 1.9 : 1);
const begun = (per, screen, opts, upTo = SHOTS.length, base) => { const pace = createPace(SHOTS, opts); pace.screen(screen); for (const s of SHOTS.slice(0, upTo)) pace.timed(s, took(per, s, screen.pixels, base)); return pace; };
const plans = pace => SHOTS.map(s => { const { at, most } = pace.plan(s); return [at, most]; });
// it plays: eight pictures of a shot past its heavy moment, each as long as the machine takes for them at the size they have
const play = (pace, s, per, screen, k = pace.plan(s).at) => { const t = s.secs * (s.heavy ?? 0.5); pace.done(s, 0, k, 1); let news = false; for (let i = 0; i < 8; i++) { pace.drawing(); news = pace.done(s, t + i / 60, k, took(per, s, screen.pixels) * sized(pace, s, k)) || news; } return news; };

test('a quick machine: two paths a pixel on an ordinary screen, the whole picture on a dense one; and a shot that asks for one path gets one', () => {
  const desk = begun(1, DESK), lap = begun(1, LAPTOP); assert.deepEqual(plans(desk), SHOTS.map(s => (s.samples === 1 ? [0.9, 0.9] : [1, 1]))); assert.equal(desk.paths(1, SHOTS[0]), 2); assert.equal(desk.paths(0.9, SHOTS[0]), 1); assert.equal(desk.size(0.9), 1); assert.equal(desk.paths(1, SHOTS[4]), 1);
  assert.deepEqual(plans(lap), SHOTS.map(() => [1, 1])); assert.equal(lap.paths(1, SHOTS[0]), 1);
});

test('as finely as there is time for: a picture of the size it plans is done in the 16 ms there are for it, one size up would not be; and none is planned smaller than need be', () => {
  for (const per of [2, 3, 4, 5, 6, 8, 12, 16, 20, 40]) for (const screen of [DESK, LAPTOP]) {
    const pace = begun(per, screen); for (const s of SHOTS) { const { most } = pace.plan(s), ms = k => took(per, s, screen.pixels) * sized(pace, s, k), least = !screen.dense ? (ms(0.55) < 25 ? 0.55 : Math.sqrt(4e5 / screen.pixels) - 0.1) : ms(0.4) < 25 ? 0.4 : pace.least;   // (on a dense screen two fifths each way and on an ordinary one two thirds, as long as that comes to 40 pictures a second)
      assert.ok(most >= least - 1e-9, `${s.name} ${per}: ${most}, of ${least}`); if (most > least + 1e-9) assert.ok(ms(most) <= 16 + 1e-9, `${s.name} ${per}: ${ms(most)}`); if (most < 1 && !(s.samples === 1 && most === 0.9 && !screen.dense)) assert.ok(ms(most + (most === 0.9 && !screen.dense ? 0.1 : 0.05)) > 16, `${s.name} ${per}: could be finer than ${most}`); }
  }
});

test('moved to another screen, it is drawn as if it had been opened there; and moved back, as it was', () => {
  for (const per of [1, 3, 6, 14]) { const pace = begun(per, DESK, {}, undefined, DESK.pixels), was = plans(pace); assert.ok(pace.screen(LAPTOP)); const there = SHOTS.map(s => pace.plan(s)), fresh = createPace(SHOTS); fresh.screen(LAPTOP); for (const s of SHOTS) fresh.timed(s, took(per, s, LAPTOP.pixels, DESK.pixels)); assert.deepEqual(there, SHOTS.map(s => fresh.plan(s))); assert.equal(pace.least, 0.28); pace.screen(DESK); assert.deepEqual(plans(pace), was); assert.equal(pace.least, 0.55); }
});

test('a window pulled small and large again leaves nothing behind, and what a shot had to go lower it goes lower at every size', () => {
  const pace = begun(3, LAPTOP), was = plans(pace); for (const w of [0.5, 0.2, 0.7, 1]) pace.screen({ dense: true, pixels: LAPTOP.pixels * w }); assert.deepEqual(plans(pace), was);
  const top = pace.plan(SHOTS[3]).most; assert.ok(top > 0.55); pace.went(SHOTS[3], top - 0.1); assert.ok(Math.abs(pace.plan(SHOTS[3]).at - (top - 0.1)) < 1e-9); pace.screen({ dense: true, pixels: LAPTOP.pixels / 40 }); const small = pace.plan(SHOTS[3]); assert.equal(small.most, 1); assert.ok(Math.abs(small.at - (top - 0.1) / top) < 1e-9); pace.screen(LAPTOP); assert.ok(Math.abs(pace.plan(SHOTS[3]).at - (top - 0.1)) < 1e-9); assert.deepEqual(plans(pace).filter((_, i) => i !== 3), was.filter((_, i) => i !== 3));
});

test('a phone’s address bar sliding away is no news; a tenth more each way is', () => { const pace = begun(3, LAPTOP); assert.equal(pace.screen({ dense: true, pixels: LAPTOP.pixels * 1.09 }), false); assert.equal(pace.screen({ dense: true, pixels: LAPTOP.pixels * 1.21 }), true); });

test('a card that was busy at the start: each shot, once it has been played, is drawn as finely as if it had been idle, and the others as they were', () => {
  const idle = plans(begun(2.5, LAPTOP)), pace = begun(7.5, LAPTOP), busy = plans(pace); assert.ok(busy.every(([at], i) => at <= idle[i][0]) && busy.some(([at], i) => at < idle[i][0]));
  SHOTS.forEach((s, i) => { assert.ok(play(pace, s, 2.5, LAPTOP)); assert.deepEqual(plans(pace), [...idle.slice(0, i + 1), ...busy.slice(i + 1)]); });
  // and where it was idle all along, or got slower since, a second timing changes nothing
  for (const per of [2.5, 6]) { const calm = begun(2.5, LAPTOP); for (const s of SHOTS) assert.equal(play(calm, s, per, LAPTOP), false); assert.deepEqual(plans(calm), idle); }
});

test('a shot there was no time for at the start: as the slowest of the others, until it has played', () => {
  const pace = begun(5, LAPTOP, {}, 2), all = begun(5, LAPTOP); assert.equal(pace.plan(SHOTS[4]).most, all.plan(SHOTS[1]).most); assert.ok(pace.plan(SHOTS[4]).most < all.plan(SHOTS[4]).most); assert.ok(play(pace, SHOTS[4], 5, LAPTOP)); assert.equal(pace.plan(SHOTS[4]).most, all.plan(SHOTS[4]).most);
  // and in a window of another size it is worked out for that
  const other = begun(5, LAPTOP, {}, 2); other.screen({ dense: true, pixels: LAPTOP.pixels / 8 }); assert.equal(other.plan(SHOTS[4]).most, 1);
  // and with no shot timed at all it is drawn as finely as it can be
  const none = createPace(SHOTS); none.screen(LAPTOP); assert.deepEqual(plans(none), SHOTS.map(() => [1, 1]));
});

test('the screen\u2019s own beat: 30 or 50 pictures a second are not taken for late ones, however long the card works at them; and a picture that misses a beat is', () => {
  // at 60 a second a wait counts as what it is, short or long; and a slow machine's pictures, which come every other beat, are late
  const at = (pace, wait, work, n = 20) => { let felt; for (let i = 0; i < n; i++) { pace.drawing(); pace.done(SHOTS[1], 0, 1, work); felt = pace.felt(wait); } return felt; }, near = (a, b) => assert.ok(Math.abs(a - b) < 0.02, `${a}, not ${b}`), B = 1000 / 60;
  const sixty = begun(2, LAPTOP); near(at(sixty, B, 9), B); near(at(sixty, 2 * B, 20), 2 * B); near(at(sixty, 2 * B, 17), 2 * B); near(at(sixty, B / 2, 3), B / 2); near(at(sixty, 2 * B, 20), 2 * B); sixty.drawing(); near(sixty.felt(2 * B), 2 * B);
  for (const beat of [2 * B, 20]) { // told by a shot that is light, or by the page as it loads, or while nothing is drawn
    const played = begun(2, LAPTOP); at(played, beat, beat * 0.4); const loaded = begun(2, LAPTOP); loaded.beat([...Array(12).fill(beat), 90, 250, 2 * beat, 2 * beat, 70, 400]); const still = begun(2, LAPTOP); for (let i = 0; i < 10; i++) still.felt(beat, false);
    for (const pace of [played, loaded, still]) { near(at(pace, beat, beat * 0.9), B); near(at(pace, 2 * beat, beat * 1.3), 2 * B); near(at(pace, beat, beat * 0.9), B); near(at(pace, B, 9), B); near(at(pace, 2 * B, 20), 2 * B); }   // (the last two: the battery is full again, and it shows 60)
  }
  const loads = begun(2, LAPTOP); loads.beat([B, B, 40, 33, 120, B, B, 33, 33, 50, B, 33, 33, 300, 33, 33, 33, B, B]); near(at(loads, 2 * B, 20), 2 * B);   // (long pieces of work while a page loads are no slow screen)
});

test('a dense screen on a machine that cannot keep up: what would come at fewer than 40 pictures a second is drawn coarser than elsewhere, only there, and as finely as any once the card is free', () => {
  const at = (per, s, screen = LAPTOP) => begun(per, screen).plan(s).most, [bowl, snip] = SHOTS; assert.equal(at(15, snip), 0.4); assert.equal(at(24, bowl), 0.4); assert.equal(at(24, snip), 0.28); assert.equal(at(60, bowl), 0.28);
  const pace = begun(24, LAPTOP); for (const s of SHOTS) play(pace, s, 5, LAPTOP); assert.deepEqual(plans(pace), plans(begun(5, LAPTOP)));
});

test('an ordinary screen on a machine that cannot keep up: two thirds each way as long as that comes to 40 pictures a second; where it does not, down to 400,000 pixels and no fewer, for that shot alone', () => {
  const FULL = { dense: false, pixels: 1920 * 1080 }, WIDE = { dense: false, pixels: 2560 * 1440 }, SMALL = { dense: false, pixels: 1100 * 720 }, [bowl, snip] = SHOTS, on = (per, s, screen) => { const p = begun(per, screen, {}, undefined, screen.pixels); return { ...p.plan(s), size: p.size(p.plan(s).most) }; };
  // (snip whole: 41 ms and 62 on the full screen; at 0.65 each way 20 and 30)
  assert.equal(on(20, snip, FULL).size, 0.65); assert.equal(on(20, snip, FULL).least, 0.55); const slow = on(30, snip, FULL); assert.ok(slow.size < 0.5 && slow.size >= Math.sqrt(4e5 / FULL.pixels) - 1e-9); assert.ok(Math.abs(on(90, snip, FULL).size - Math.sqrt(4e5 / FULL.pixels)) < 1e-9);
  // a shot that is lighter on the same machine keeps to two thirds, and late frames take it no lower
  assert.equal(on(30, bowl, FULL).size, 0.65); assert.equal(on(30, bowl, FULL).least, 0.55);
  // a larger screen gets smaller pictures by its measure, never under 0.28; one that has hardly more pixels than that is drawn as before
  assert.ok(Math.abs(on(90, snip, WIDE).size - Math.sqrt(4e5 / WIDE.pixels)) < 1e-9); assert.ok(Math.abs(on(90, snip, { dense: false, pixels: 6e6 }).size - 0.28) < 1e-9); assert.equal(on(90, snip, SMALL).size, 0.65);
  // and once the card is free it is as fine as on any
  const pace = begun(30, FULL, {}, undefined, FULL.pixels); for (const s of SHOTS) { const k = pace.plan(s).at, t = s.secs * (s.heavy ?? 0.5); pace.done(s, 0, k, 1); for (let i = 0; i < 8; i++) { pace.drawing(); pace.done(s, t + i / 60, k, took(3, s, FULL.pixels, FULL.pixels) * sized(pace, s, k)); } } assert.deepEqual(plans(pace), plans(begun(3, FULL, {}, undefined, FULL.pixels)));
});

test('a shot that bears being coarser is drawn so from the start, rather than late: on a dense screen alone, and only where there is no time for more', () => {
  const fire = { name: 'fire', secs: 4, coarse: 0.30 }, plain = { name: 'plain', secs: 4 }, at = (ms, s, screen) => { const pace = createPace([fire, plain]); pace.screen(screen); for (const q of [fire, plain]) pace.timed(q, ms); return pace.plan(s).at; };
  for (const ms of [80, 95]) { assert.equal(at(ms, plain, LAPTOP), 0.4); assert.equal(at(ms, fire, LAPTOP), 0.3); }   // (whole, 80 ms: 19.5 at two fifths, 14.5 at three tenths)
  for (const ms of [5, 20, 40, 60]) assert.equal(at(ms, fire, LAPTOP), at(ms, plain, LAPTOP)); for (const ms of [20, 80, 300]) assert.equal(at(ms, fire, DESK), at(ms, plain, DESK));
});

test('a picture that stands still gets as many paths as there is time for, however coarsely the film plays', () => {
  assert.equal(begun(1, DESK).rest(SHOTS[1]), 16); assert.equal(begun(15, DESK).rest(SHOTS[1]), 12); assert.equal(begun(20, LAPTOP).rest(SHOTS[1]), 3); assert.equal(begun(60, LAPTOP).rest(SHOTS[1]), 1); assert.equal(begun(200, DESK).rest(SHOTS[1]), 2);
});

test('timed on a smaller picture, as when the page loads, a shot is planned as if it had been timed on a whole one', () => {
  for (const per of [2, 5, 9]) for (const [screen, size] of [[LAPTOP, 0.5], [DESK, 0.7]]) { const pace = createPace(SHOTS); pace.screen(screen); for (const s of SHOTS) pace.timed(s, took(per, s, screen.pixels) * (0.1 + 0.9 * size ** 2), size); assert.deepEqual(plans(pace), plans(begun(per, screen))); }
});

test('so many paths and no others, where the address says so', () => { const pace = begun(1, DESK, { paths: 4 }); assert.equal(pace.paths(1, SHOTS[0]), 4); assert.equal(pace.paths(0.7, SHOTS[4]), 4); assert.equal(pace.least, 0.65); });
