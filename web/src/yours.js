// A visitor's turn at the pipe: the making once more, shorter, with the glass on it that they chose, and with five moves that wait for a hand: the glass rolled over what they chose, the pipe turned against the tweezers, two breaths, and the spin that opens the bowl.
// What one sees are the film's own shots (film.js), each a copy that begins and ends where it suits here. In those that a hand leads, what the film tells by the second is told by how far the hand has got. The glass is worked out meanwhile (bench.js): it is shown a hair behind what the hand does, and never sooner than it is there,
// so where a machine is slow the picture waits for it.
//   createTurn({ making, bench, marks, run }) -> {
//     step(dt) -> { shot, t }: what to show after so many seconds more;   scene: its name, over: the bowl stands on its stone, and that is all, failed: what stopped the glass
//     wants: null, 'choose' (the gather hangs over the crushed glass until roll()), 'turn' (whoever drags turns the pipe) or 'hold' (held, it rolls on over the crushed glass, or there is air in it, or it is turned faster);   begun: whether the hand has been at that move yet, little: and has done next to nothing: it is waited for
//     wears({ rods, evening, words, tells, rolled }): what has been chosen: whether white rods are laid on it too, and the sky in the window, if it is another than the film's; what is said in some of its shots, and what of the choice itself;   roll(): that is it, and it comes down on it
//     rolled: how far it was rolled over the crushed glass, in NOTCHES (making/letter.js), null: all the way. Of a bowl that is known already, wears() tells it
//     says: the words under the picture
//     hold(on): a finger is down, or has gone;   turn(by): it has turned the pipe by so many radians;   key(way): a key turns it, -1, 0 or 1;   leave(): this move is done as the film has it
//     tip(by): while the bowl is spun, the finger has gone up by so much of the picture's height: the rod is tipped up toward level, and the bowl flung out flatter; down, and it hangs deeper;   tipped: how far that is by now, 1: level, 0: as the film has it, -1: as far down as it goes
//     ready: a bowl that was sent is worked out to its end, or roughly at least, and ahead() goes straight to it: the true one takes the rough one's place there as soon as it is done;   gift: it is seen first, before one sees it made, for so long, s (0: not at all: where not even the rough one is there when it begins);   lately: a move has only just been taken out of the hand: a finger that comes down now still means that
//     opens: the mouth has begun to open, and it gets wider;   left: how much of the breath is left, 1 to 0, or how much of the rolling is done, 0 to 1;   wound: turns;   wide: m, from its middle to its edge now;   down: a finger is on it;   marks: all that the hand has done
//     hurry(on): what one only watches goes by faster for as long as that is on;   rush: so many times as fast just now }
//   aside: what is said once, in place of the words under the first of those: that one can have that;   marks: what a hand did once (making/yours.js): then nothing waits, and it is all done again as it was;   run: its sums, where they have been begun already (bench.begin(marks))
import { CUT, LATE, LEFT, LIVES, NIPS, OPENS, SLOWED, SLOWS, slows, PINCHES, WINDS, followed, lifted, nearing, stands } from './film.js';
import { ease, lerp } from './moves.js';
import { NOTCHES, sayable } from '../../making/letter.js';
import { twisting as pushes } from '../../making/stages.js';
import { BEAT, HELD, LIMITS, TIP, blows, rod, tips, winds } from '../../making/yours.js';

const LONG = 1e5, clamp = (v, a, b) => Math.min(Math.max(v, a), b), near = (dt, secs) => 1 - Math.exp(-dt / secs);
// (all chosen. RATE: how fast the glass's time runs while a hand is at it, against life's; BEHIND: how far the picture stays behind the hand, s of the glass's time: so much the worker needs, and a little more, or it would come in jerks; RESTS: so long after the hand has gone, s, a move is done; LITTLE: unless it has done next to nothing yet, a tap: less than so many turns, ml of air, or seconds of the spin; then it is waited for, TAPPED s; LOST: and so long nobody does anything, then it is done for them.
// HURRIES: a bowl that is known already is made once more without its maker's hesitation: where their hand did nothing for longer than a moment, IDLE [s that such a stretch has to be long, and how much of it is left at its beginning and its end], the glass's time runs so many times as fast. A friend saw a bulb hang still in the tweezers for eight seconds)
const RATE = { twist: 1, breath: 1.6, swell: 1.8, spin: 0.5 }, BEHIND = 0.045, RESTS = { frit: 1.8, twist: 2.5, breath: 0.8, swell: 0.8, spin: 0 }, LITTLE = { twist: 0.08, breath: 70, swell: 90, spin: 0.25 }, TAPPED = 5, LOST = 25, HURRIES = 7, IDLE = [0.9, 0.35, 0.25];
// (and what one only watches goes by FASTER, for whoever asks for that: hurry. From the second bowl on they are told that they can; chosen)
const FASTER = 3;
// The words under it (those of the film speak of blue glass, and of a bowl somebody else has made). What the hand is asked for stands elsewhere: yours-ui.js
const SAYS = { melt: 'Into the fire, to melt them in', melting: 'They soften, run, and sink in', plum: 'Out again, it draws itself round', canes: 'White glass rods, picked up one by one', soften: 'The rods soften in the fire', flush: 'Rolled again, until it is smooth', twist: 'Tweezers pinch the end, and hold it', slow: 'As it slows, your pattern comes back', nip: 'Steel blades pinch a neck', neck: 'The neck is warmed, and pinched thinner', foot: 'Wet wood presses the bottom flat',
  punty: 'A second rod takes hold, so the pipe can come off', lip: 'The broken edge melts smooth', open: 'The mouth is pushed open', 'last heat': 'One last time in the fire', through: 'Hard now, and held up to the window', shut: 'Into the annealing kiln, to cool slowly', night: 'All night to cool, or it would crack', stone: 'Cool enough to hold, and set out in the sun' };
// (a bowl that somebody sent is made without anybody being asked: so those four moves are told too)
const TOLD = { slow: 'As it slows, the pattern comes back', breath: 'A breath down the pipe', swell: 'And another, to make it wide', spin: 'Spun fast, the mouth flies open' };
// what the film's own hands did, near enough: for whoever would rather look on
const FILMS = { twist: t => (t < 5.8 ? sayable(Math.max(pushes(t + 0.9), 0)) : null), breath: t => (t < 4.4 ? 1 : null), swell: t => (t < 7 ? 1 : null), spin: t => (t < 1.55 ? HELD : null) };
// (GIFT: so long somebody sees the bowl they were sent, before they see it made, s: as long as the film shows its own; GRIP: so many degrees the rod is tipped for a finger that goes over all of the picture's height: from as the film has it to level is a fifth of that; ROOM: how much of the picture's half height it may fill above its middle, and below that, where the words stand, and of its half width: before the camera steps back; all chosen)
const GIFT = 3.7, GRIP = 190, ROOM = { above: 0.93, below: 0.76, across: 0.97 };

export function createTurn({ making, bench, marks = null, camera = null, aside = null, run = bench.begin(marks) }) {
  const { rec, shots } = making, gift = marks && run.rough ? GIFT : 0; making.play(run.reel);
  const FILM = run.reel.last, known = () => (run.done ? Infinity : Math.max(run.at, FILM));   // (up to FILM the glass is the film's: there it is known from the start)
  // (the shots in which its coloured side is turned to the eye, once for each of the two: making.js, front)
  const FRONT = (([held, set]) => ({ ...Object.fromEntries(['twist', 'snip', 'nip', 'breath', 'swell', 'neck', 'foot', 'punty', 'lip', 'open', 'last heat', 'spin', 'slow', 'through'].map(n => [n, held])), opened: set, stone: set }))([{}, { rests: true }]);
  let hurried = false, rush = 1;
  const film = n => shots.find(s => s.name === n), fresh = (name, more = {}) => { const s = film(name), on = rec.stages[s.from[0]]; return on ? { ...s, start: on.from + s.from[1], turns: null, swing: null, follows: null, pushes: null, says: words?.[name] ?? ((marks && TOLD[name]) || SAYS[name] || ''), front: FRONT[name] ?? null, ...(evening && { evening }), ...(!rods && { colour: t => ({ ...s.colour(t), canes: false }) }), ...more } : null; };
  // how much of dt may go by in a shot that runs by itself, with what is worked out of the glass so far: near the end of that it goes slower and slower. (Not where the glass waits for the hand: there is no more to come before that; nor where the finished bowl stands there as the rough reckoning has it)
  const waits = (s, t, dt) => { if (run.done || run.waits || roughly) return dt; const at = x => (s.clock ? s.clock(x, rec) : s.start + x), needs = at(t + dt) - at(t); return needs <= 0 ? dt : dt * clamp((known() - at(t) - needs) / (needs * 6), 0, 1); };
  const cut = (name, a, b, more = {}, times = 1) => () => { const shot = fresh(name, more); return shot && { shot, t: a, step(s, dt) { s.t += waits(shot, s.t, dt * times * (shot.set === 'stone' ? 1 : rush)); return s.t >= (b ?? shot.secs); } }; };

  // ---- at the table. The gather hangs over the crushed glass, and turns, while one chooses what that is; seen from higher up than in the film, so that one sees it lie there in the gather's light. Then it comes down and is rolled over it, and one goes down to it, to where the film sees it from
  // (OVER: how far above, and behind, it hangs, m; FROM, TO: the eye, and where it looks; TALL: where it looks on an upright screen, lower, so that what one chooses lies between the glass and the words; TURNS: how fast it is turned there, turns a second; ROLLED: how much faster than the film it is rolled. All chosen. What sticks is worked out for a gather that sets out at a certain turn: so the last of them is made in as much time as brings it to that)
  // (LIT: by twice the light, and a creamier one, than the film's: by that, turquoise glass was plain blue on the steel, yellow olive, and cranberry lilac; chosen beside the bowls that they make. glint: and the gather mirrors no more of it for that)
  const LIT = { work: 1.3, glint: 0.9, workAt: { tint: [1.09, 1.00, 0.70] } }, OVER = [0.030, -0.03], FROM = [0.572, 0.275, 0.535], TO = [0.632, -0.012, 0.062], TALL = [0.634, -0.026, 0.092], TURNS = 0.42, ROLLED = 1.55;
  let rods = true, evening = null, words = null, tells = null, enough = null, pressed = null, ended = 0;
  // Then whoever is at it rolls it, for as long as they hold it, and lets go when it has enough: what has not come round to the steel by then stays clear. Let go of, it is lifted off a little, and turned to and fro there, for glass as hot as this is never held still.
  // (ALL: the second of the film's shot by which the last of it sticks; DOWN: and at which it touches; HOVER: how high it is held, m; ROCKS: how far it is turned to and fro, turns, and how often in a second; TOUCHED: less than so much of the shot is next to nothing, s; RISES: so high it is taken off the table when it is not rolled to the end, m. All chosen)
  const ALL = 7.3, DOWN = 0.35, HOVER = 0.013, ROCKS = [0.055, 0.42], TOUCHED = 1.0, RISES = 0.05, sticks = () => making.stuck(enough === null ? Infinity : enough / NOTCHES * ALL);
  const choosing = () => {
    const S = film('frit'), F = followed(S); let turned = 0, went = null, k = 0, up_ = 0, idle = 0, rocks = 0, v = 0, still = 0, waited = 0, films = false, rose = 0;
    const H = { move: 'frit', m: { wound: 0, air: 0 }, down: false, begun: false, done: false, leave() { films = true; }, get little() { return scene.t < TOUCHED; } };
    const shot = fresh('frit', { ...LIT, secs: LONG, turns: t => (turned + rocks) * 2 * Math.PI + S.rolled.spin(t), rolled: { ...S.rolled, pose: t => { const p = S.rolled.pose(t), up = 1 - ease(k * 1.5); p.at.y += OVER[0] * up + HOVER * ease(up_) + RISES * ease(rose); p.at.z += OVER[1] * up; return p; } },
      follows: t => { const f = F(t), q = ease(k); return [...TO, ...FROM].map((v, i) => lerp(v, f[i], q)); }, camera: { ...S.camera, uprightTo: t => S.camera.uprightTo(t).map((v, i) => lerp(TALL[i], v, ease(k))) } });
    return { shot, t: 0, wants: 'choose', hand: null, roll() { went ??= { left: (Math.ceil(turned + 0.35) - turned), secs: 0 }; went.pace ??= Math.max(went.left / 1.3, TURNS); scene.wants = null; },
      step(s, dt) {
        if (!went) { turned += TURNS * dt; if (marks && T > 1.2) scene.roll(); return false; }
        k = Math.min(k + dt / 2.2, 1); if (went.left > 0) { const by = Math.min(went.pace * dt, went.left); turned += by; went.left -= by; if (went.left < 1e-9) { turned = 0; went.left = 0; } return false; }
        if (k < 0.75 && !marks) return false; if (!s.hand) { s.hand = H; s.wants = 'hold'; H.down = pressed !== null; }
        // (it is down again before it rolls on, and has stopped before it is lifted)
        const goes = marks || films || H.down; still = goes ? 0 : still + dt; waited += dt; if (goes) H.begun = true; else if (waited > LOST && !H.begun || H.begun && H.little && still > TAPPED) films = true;
        up_ = clamp(up_ + (goes || s.t < DOWN ? -1 : v < 0.05 ? 1 : 0) * dt / 0.22, 0, 1); v += ((goes && up_ === 0 ? ROLLED : 0) - v) * near(dt, 0.09); idle += dt; rocks += ((goes ? 0 : ROCKS[0] * Math.sin(idle * ROCKS[1] * 2 * Math.PI)) - rocks) * near(dt, goes ? 0.06 : 0.35);
        const last = enough === null ? ALL : enough / NOTCHES * ALL; if (!H.done) { s.t = Math.min(s.t + dt * v, marks ? last : ALL); H.done = s.t >= (marks ? last : ALL) || H.begun && !H.little && still > RESTS.frit; if (H.done) { ended = T; if (!marks) enough = s.t >= ALL ? null : clamp(Math.round(s.t / ALL * NOTCHES), 1, NOTCHES - 1); sticks(); } if (!H.done || enough === null) return H.done; }
        rose = Math.min(rose + dt / 0.55, 1); return rose === 1;
      } };
  };

  // ---- a move that a hand leads. The glass's time stands until the hand is at it. led: how much of it has gone by since, s; at: where in the making the picture is; down: a finger is on it; done: it has let go for good
  const hand = move => {
    const { from } = rec.stages[move], sent = marks?.[move] ?? null, rate = RATE[move], count = move === 'twist' ? winds : move === 'spin' ? null : (m, v) => blows(m, v, move), m = { rpm: 0, wound: 0, flow: 0, air: 0 }; let counted = 0, still = 0, waited = 0, films = false, haste = 1;
    // (which of its marks are such idle ones)
    const idle = (sent ?? []).map(() => false); for (let a = 0; a < idle.length;) { let b = a; while (b < sent.length && !sent[b]) b++; if ((b - a) * BEAT > IDLE[0] * rate) idle.fill(true, a + Math.round(IDLE[1] * rate / BEAT), b === sent.length ? b : b - Math.round(IDLE[2] * rate / BEAT)); a = b + 1; }
    let held = 0; const h = { move, m, led: 0, at: from, down: pressed !== null && pressed > ended, begun: false, done: false, leave() { films = true; }, get still() { return still; }, get haste() { return haste; },
      get little() { return (move === 'twist' ? Math.abs(m.wound) : move === 'spin' ? held : m.air) < LITTLE[move]; },
      // v(): what the hand does just now, or null when it is not at it
      step(dt, v) {
        if (h.done) return; const own = sent ? (h.led < sent.length * BEAT ? sent[Math.floor(h.led / BEAT + 1e-6)] : null) : films ? FILMS[move](h.led) : v(); still = own === null ? still + dt : 0; waited += dt;
        if (!h.begun) { if (sent || films ? waited > 0.7 : own) h.begun = true; else { if (waited > LOST && !h.down) films = true; return; } }
        if (own === null && (sent || films || still > (h.little ? TAPPED : RESTS[move]))) return h.end();
        haste += ((idle[Math.floor(h.led / BEAT + 1e-6)] ? HURRIES : 1) - haste) * near(dt, 0.12); const goes_ = dt * rate * haste; h.led += goes_; if (own) held += goes_; if (!sent) run.lead(move, h.led, own ?? 0);
        const all = sent ?? run.marks[move], upTo = Math.min(Math.floor(h.led / BEAT + 1e-6) + 1, all.length); for (; counted < upTo; counted++) for (let i = 0; i < 3; i++) count?.(m, all[counted]);   // (BEAT: three of the recipe's steps)
        const goes = from + h.led - BEHIND, on = h.at + goes_; h.at = Math.max(h.at, Math.min(on + (goes - on) * near(dt, 0.12), known(), from + h.led));
      },
      end() { if (h.done) return; h.done = true; ended = T; if (!sent) run.let(move); },
    }; return h;
  };

  // ---- turned against the tweezers, which hold its tip; and when the hand has gone, that is cut off. Told by u, the seconds of the film's own shot: they stop short of the shears until then. And as soon as the hand rests, those come in out of the dark, and hold still near by, open: turned again, they draw back (HOVERS: chosen. Nothing moved for four seconds there, and nothing told that it would go on)
  const WAITS_AT = 3.2, HOVERS = 3.95;
  const twisting = () => {
    if (!rec.stages.twist) return null; const S = film('snip'), F = followed(S), H = hand('twist'); let u = 0, w = 1, aim = 0, way = 0, last = 0, push = 0; const by = f => (typeof f === 'function' ? () => f(u) : f);   // (push: how fast it is being turned, a little late: so much the piece and the tweezers give, film.js)
    const shot = fresh('snip', { secs: LONG, rate: () => H.haste, clock: t => H.at + (t - scene.t) * last, ev: by(S.ev), pose: (t, o) => S.pose(t, o, push, u), colour: () => ({ ...S.colour(u), canes: rods }), glass: () => S.glass(u, rec), tools: (T, o) => S.tools(T, { ...o, t: u, push }), follows: () => F(u + LATE) });
    // (what the pipe is to do so that it comes to where the finger is, turns a minute, by such steps as can be written down. Dragged faster than it can go it comes after, but not for long)
    const wants = () => { const { wound } = H.m; if (way) aim = wound + way * 0.06; aim = clamp(aim, wound - 0.5, wound + 0.5); return sayable((aim - wound) * 60 / 0.12) || (H.down ? 0 : null); };
    return { shot, t: 0, hand: H, wants: 'turn', turn(by) { aim += by / (2 * Math.PI); }, key(k) { way = k; },
      step(s, dt) {
        const was = H.at; H.step(dt, wants); if (!H.done) { const { turns } = LIMITS.twist; if (Math.abs(H.m.wound) >= turns - 1e-3 || H.led >= LIMITS.twist.secs) H.end(); }
        last = dt > 0 ? (H.at - was) / dt : 0; push += ((H.done ? 0 : H.m.rpm) - push) * near(dt, 0.06);
        if (H.done) { const free = u > WINDS[1] + NIPS && rec.stages.even, to = free ? rec.stages.free.to - 1e-3 : rec.stages.free ? rec.stages.twist.to - 1e-3 : Math.min(known(), H.at + 0.2); H.at = Math.min(H.at + dt, to); }
        if (H.done || u < WAITS_AT - 0.4) w += (1 - w) * near(dt, 0.4); else w += (clamp(((!marks && H.begun && !H.little && H.still > 0.35 ? HOVERS : WAITS_AT) - u) * 2.4, -1.3, 0.75) - w) * near(dt, 0.18); u += w * dt; s.t += dt; return u >= S.secs - 0.1;
      } };
  };

  // ---- a breath: the longer it is held, the more air is in it. u goes with that; and the camera with u, which sets out from so many times as far away (back): so what one blows grows in the picture by more than the glass does
  const breathing = (move, { from, to, after = null, stays = 0, back = 1 }) => () => {
    if (!rec.stages[move]) return null; const S = film(move), F = followed(S), H = hand(move), { air } = LIMITS[move]; let u = from, over = 0; const by = f => (typeof f === 'function' ? () => f(u) : f);
    const shot = fresh(move, { secs: LONG, droop: 0, rate: () => (H.done ? (after ? 5 : 1) : H.begun ? RATE[move] * H.haste : 1), clock: () => H.at, spin: t => t * Math.PI, turned: { ...S.turned, take: 90 }, ev: by(S.ev), work: by(S.work), glint: by(S.glint), follows: () => { const f = F(u + LATE), k = lerp(back, 1, clamp((u - from) / (to - from), 0, 1)); return k === 1 ? f : f.map((v, i) => (i > 2 && i < 6 ? f[i - 3] + (v - f[i - 3]) * k : v)); } });
    return { shot, t: 0, hand: H, wants: 'hold',
      step(s, dt) {
        H.step(dt, () => (H.down ? 1 : null)); if (!H.done && (H.m.air >= air - 1 || H.led >= LIMITS[move].secs)) H.end(); s.t += dt; let aims = H.begun ? lerp(from + 0.2, to, (H.m.air / air) ** 0.8) : from + 0.2 * near(s.t, 3);
        if (H.done) { over += dt; if (after) { const next = rec.stages[after]; H.at = Math.max(H.at, Math.min(H.at + dt * 5, next ? next.to - 1e-3 : known(), known())); aims = S.secs - 0.3; if (over > 1.1 && next && H.at >= next.to - 0.05) return true; } else { H.at = Math.max(H.at, Math.min(H.at + dt * RATE[move], known(), rec.stages[move].to - 1e-3)); if (over > stays) return true; } }
        const goes = (aims - u) * near(dt, 0.45), most = dt * 1.9; u += clamp(goes, -most, most); return false;
      } };
  };

  // Where a bowl is larger than the film's, or is tipped up so that one sees the whole round of it, the camera sinks, and steps back from what it looks at, no farther than it has to: until the mouth has ROOM in the picture. view: the camera's way in that shot, pose: where the piece is
  let steps = 0, lifts = 0, stepped = null; const mouth = () => { const { r, y, M } = rec.shape; let k = 0; for (let i = 0; i < r.length; i += M + 1) if (r[i] > r[k]) k = i; return [r[k], y[k]]; };
  // (the round of the mouth as the eye has it: across, up, and how far away, m; the camera goes back by the least, and then down by the least, that leaves all of it inside)
  const roomy = (view, pose) => t => {
    const v = view(t); if (!camera) return v; const { at, along } = pose(t, {}), [r, y] = mouth(), look = v.slice(0, 3), eye = v.slice(3, 6), away = eye.map((x, i) => look[i] - x), d = Math.hypot(...away), f = away.map(x => x / d), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const side = (l => [-f[2] / l, 0, f[0] / l])(Math.hypot(f[0], f[2]) || 1), up = cross(side, f), a = [along.x, along.y, along.z], c = [at.x + a[0] * y - eye[0], at.y + a[1] * y - eye[1], at.z + a[2] * y - eye[2]], e1 = (n => { const l = Math.hypot(...n); return n.map(x => x / l); })(cross(a, side)), e2 = cross(a, e1), tan = Math.tan(camera.fov * Math.PI / 360);
    const round = Array.from({ length: 24 }, (_, i) => { const u = r * Math.cos(i * Math.PI / 12), w = r * Math.sin(i * Math.PI / 12), p = c.map((x, k) => x + u * e1[k] + w * e2[k]); return [dot(p, side), dot(p, up), dot(p, f)]; });
    const fits = back => { let low = 0, high = 9, wide = true; for (const [X, Y, Z] of round) { const h = tan * (Z + back); low = Math.max(low, -ROOM.below * h - Y); high = Math.min(high, ROOM.above * h - Y); wide &&= Math.abs(X) <= ROOM.across * h * camera.aspect; } return wide && low <= high ? low : null; };
    let near_ = 0, far = 0; if (fits(0) === null) { far = 2 * d; for (let i = 0; i < 18; i++) { const m = (near_ + far) / 2; if (fits(m) === null) near_ = m; else far = m; } }
    const k = stepped === null ? 1 : near(Math.max(T - stepped, 0), 0.18); steps += (far - steps) * k; lifts += ((fits(far) ?? 0) - lifts) * k; stepped = T; return [...look.map((x, i) => x - up[i] * lifts), ...eye.map((x, i) => x - f[i] * steps - up[i] * lifts)]; };

  // ---- the spin. Held, the pipe is turned faster and faster and the mouth flies open; let go of, it is slowed, and is what it has become. A finger that slides meanwhile tips the rod
  // (tilting: how far it is tipped at a time of the spin, degrees, by what the hand has done: worked out step by step, as the glass is)
  const tilting = of => { const m = rod(); let n = 0, was = m.tip; return at => { for (; n < at * 60 && n < 7200; n++) { was = m.tip; tips(m, of()[Math.floor(n / 3 + 1e-6)] ?? 0); } return lerp(was, m.tip, clamp(at * 60 - (n - 1), 0, 1)) - TIP.rest; }; };
  let released = null;
  const spinning = () => {
    if (!rec.stages.spin) return null; const S = film('spin'), F = followed({ ...S, secs: CUT + 4.6 }), H = hand('spin'), { from } = rec.stages.spin, tilt = tilting(() => marks?.spin ?? run.marks.spin); let u = 0.7, turned = 0, rpm = 45, w = 0, slid = 0, way = 0; stepped = null; const by = f => (typeof f === 'function' ? () => f(u) : f);
    // (the second of the film at which its glass had got as far)
    const OPENED = Array.from({ length: 81 }, (_, i) => 1.6 + i * 0.05).map(x => [OPENS(x), x]), filmAt = led => (OPENED.find(([v]) => v >= led) ?? OPENED.at(-1))[1];
    const shot = fresh('spin', { secs: LONG, turned: null, rate: () => (H.begun ? RATE.spin : 1), clock: () => H.at, spin: t => turned + (t - scene.t) * w, pose: (t, o) => S.pose(u, o, t, tilt(H.at - from)), ev: by(S.ev), work: by(S.work), wobble: by(S.wobble), shutter: by(S.shutter) }); shot.follows = roomy(() => F(u + LATE), shot.pose);
    const first = wide(); return { shot, t: 0, hand: H, wants: 'hold', get tipped() { return slid; }, get opens() { return wide() > first + 0.0015; }, tip(by) { if (H.down) slid = clamp(slid - by * GRIP / TIP.step, TIP.up, TIP.down); }, key(k) { way = k; },
      step(s, dt) {
        if (way) slid = clamp(slid - way * dt * 14, TIP.up, TIP.down); H.step(dt, () => (H.down ? HELD + Math.round(slid) : null)); if (wide() >= LIMITS.spin.wide || H.led >= LIMITS.spin.secs) H.end();
        rpm += ((H.begun ? rec.note.rpm ?? 60 : 45) - rpm) * near(dt, 0.15); w = rpm * Math.PI / 30; turned += w * dt; s.t += dt; const aims = H.begun ? Math.min(filmAt(H.led), CUT) : 0.7 + 0.8 * near(s.t, 2.5); u += clamp((aims - u) * near(dt, 0.3), 0, dt * 2);
        if (H.done) { released = { at: H.at, turned, w, u, F, S, since: s.t, tilt, from }; return true; } return false;
      } };
  };
  const slowing = () => {
    const { at, turned, w, u, F, S, since, tilt, from } = released, U = t => lerp(u + t, CUT + t, ease((t - LATE) / 2.8)), pose = (t, o) => S.pose(U(t), o, since + t, tilt(at + SLOWS(t) - LEFT - from));
    // (AFTER: where the sums for its cooling take longer than this, it goes on cooling, so many times as fast as life, and turning, until they are done)
    const AFTER = 5; return cut('slow', 0, null, { gone: 0, turned: null, clock: t => at - LEFT + SLOWS(Math.min(t, SLOWED)) + Math.max(t - SLOWED, 0) * AFTER, spin: t => turned + slows(w, t), pose, follows: roomy(t => F(U(t)), pose) })();
  };

  // ---- and the finished bowl, whatever its shape: held up to the window, a night in the oven, and set out in the sun
  const showing = () => { if (!run.done) return null; const { set } = rec.stages; return cut('through', 0, 2.8, { start: set.to - 5 })(); };
  let settled = false; const settle = () => { if (!settled) making.settle(); settled = true; };
  const oven = (name, a, b, more = {}) => () => { if (!run.done) return null; if (name === 'shut') settle(); return cut(name, a, b, { ...(name === 'shut' && { start: rec.stages.stands.from + 3 }), ...more })(); };

  // (one comes to it a little sooner than in the film, and as near as it is large. roughly: it stands there as the rough reckoning has it, until the true one is done)
  let roughly = false; const out = () => { if (!run.done && !roughly) return null; const s = cut('stone', 0, LONG, nearing(making.REST, 7.6))(), goes = s.step; s.step = (it, dt) => { if (roughly && run.done) { roughly = false; making.play(run.reel); making.settle(); } return goes(it, dt); }; return s; };
  // ---- a bowl that somebody sent: it is seen first, as the film shows its own, before the window and then before the fire; and after that, how it came to be. (It is not worked out by then: this is the rough reckoning of it)
  const seen_ = () => { sticks(); making.play(run.rough); const S = film('bowl'), s = cut('bowl', 0, null, { start: rec.stages.set.to - 5 })(); s.shot.follows = roomy(followed(S), S.pose); s.step = (it, dt) => { it.t += dt; const over = it.t >= gift; if (over) making.play(run.reel); return over; }; return s; };

  const plan = () => [...(gift ? [seen_] : []), choosing,
    cut('melt', 0.5, null, {}, 1.15), cut('melting', 0.5, 3.2, {}, 1.15),
    ...(rods ? [cut('canes', 0.9, 2.7), cut('soften', 1.0, 2.7), cut('flush', 0.9, 3.2)] : [cut('plum', 0.9, 2.9)]),
    cut('twist', 0.35, null, { clock: (t, r) => r.stages.twist.from + PINCHES(t), from: ['twist', 0], pose: (t, o) => film('twist').pose(t, o, 0), tools: (T, o) => film('twist').tools(T, { ...o, push: 0 }) }, 1.1), twisting,
    cut('nip', 0.1, 2.0), breathing('breath', { from: 0, to: 2.6, after: 'chill' }), breathing('swell', { from: 0, to: 3.0, stays: 0.5, back: 1.75 }),
    cut('neck', 1.9, 4.1), cut('foot', 0.3, 2.6), cut('punty', 0.9, 2.6), cut('lip', 0.3, 2.0), cut('open', 0.3, 3.2), cut('last heat', 0.2, 1.9),
    spinning, slowing, showing,
    oven('shut', 0, null, { pose: (t, { REST }) => stands(REST), tools: undefined }), oven('night', 0.1, 2.8, { pose: (t, { REST }) => stands(REST) }), oven('opened', 0.15, null, { pose: (t, { REST }) => lifted(t, REST) }), out,
  ];
  let scene = null, i = -1, T = 0, all = plan(); const wide = () => { const { r } = rec.shape; let most = 0; for (let k = 0; k < r.length; k += rec.shape.M + 1) most = Math.max(most, r[k]); return most; };
  // (the next one, once the glass is far enough for it: until then the one before goes on)
  const next = () => { const s = all[i + 1]?.(); if (!s) return false; i++; scene = s; return true; };
  // (what has become of it)
  const wounds = () => Math.abs(run.marks.twist.reduce((m, v) => { for (let i = 0; i < 3; i++) winds(m, v); return m; }, { rpm: 0, wound: 0 }).wound);
  const made = () => { const { wide: w, high } = making.REST, n = wounds(); return `${(w * 200).toFixed(0)} cm wide, ${(high * 100).toFixed(0)} cm high${n > 0.12 ? `, wound ${n.toFixed(1)} times` : ''}. Drag to look round it`; };
  const api = {
    run, get scene() { return scene?.shot.name ?? null; }, get wants() { return !marks && !scene?.hand?.done ? scene?.wants ?? null : null; }, get begun() { return !!scene?.hand?.begun; }, get little() { return !!scene?.hand?.little; }, get over() { return scene?.shot.set === 'stone' && scene.t >= scene.shot.secs; }, get rests() { return scene?.shot.set === 'stone' && scene.t >= scene.shot.secs + LIVES; }, get failed() { return run.failed; }, get marks() { return run.marks; },
    get left() { return scene?.shot.name === 'frit' ? clamp(scene.t / ALL, 0, 1) : scene?.hand && scene.shot.name in LIMITS ? 1 - Math.min(scene.hand.m.air / (LIMITS[scene.shot.name].air ?? Infinity), 1) : 1; }, get wound() { return scene?.hand?.m.wound ?? 0; }, get wide() { return wide(); }, get opens() { return !!scene?.opens; }, get tipped() { const s = scene?.tipped ?? 0; return s < 0 ? s / TIP.up : -s / TIP.down; }, tip(by) { scene?.tip?.(by); },
    hold(on) { pressed = on ? T : null; if (scene?.hand) scene.hand.down = on; }, turn(by) { scene?.turn?.(by); }, key(way) { scene?.key?.(way); }, leave() { scene?.hand?.leave(); }, wears(o) { rods = o.rods; words = o.words ?? null; tells = o.tells ?? null; if (marks) enough = o.rolled ?? null; if (`${evening}` !== `${o.evening}`) { evening = o.evening; if (scene?.wants === 'choose') scene.shot = { ...scene.shot, evening }; } if (i <= 0) all = plan(); }, get rods() { return rods; }, get rolled() { return enough; }, get lately() { return ended > 0 && T - ended < 1.2; }, roll() { if (scene?.wants === 'choose') scene.roll(); }, get down() { return !!scene?.hand?.down; },
    get says() { const { name } = scene.shot, live = scene.hand; return name === 'frit' ? (marks || !scene.wants ? 'Hot glass picks up what it touches' : scene.wants === 'choose' ? tells ?? 'Choose what it is rolled in' : '') : name === 'snip' ? (live.done ? 'The tip is cut off' : !marks ? '' : wounds() > 0.12 ? `The pipe is turned, and the ${rods ? 'stripes wind' : 'colour winds'}` : 'Tweezers hold its tip') : live ? (marks ? TOLD[name] ?? '' : '') : api.over ? made() : name === 'melt' && aside && !marks ? aside : typeof scene.shot.says === 'string' ? scene.shot.says : ''; },
    // (whoever was sent a bowl may go straight to it, as soon as all of it is worked out)
    get ready() { return !!marks && (run.done || !!run.rough) && !!scene && scene.shot.set !== 'stone'; }, gift, ahead() { if (!api.ready) return; if (scene.shot.name === 'frit') sticks(); if (!run.done) { roughly = true; settled = false; } making.play(run.done ? run.reel : run.rough); settle(); i = all.length - 2; next(); },
    // (begins: so that begins + t is the turn's own time, which goes on even where a shot's second stands: the flames burn by that, and the camera sways)
    hurry(on) { hurried = on; }, get rush() { return scene?.hand || scene?.shot.set === 'stone' ? 1 : rush; },
    step(dt) { if (!scene && !next()) throw new Error('nothing to begin with'); T += dt; rush += ((hurried ? FASTER : 1) - rush) * near(dt, 0.15); if (scene.step(scene, dt)) next(); scene.shot.begins = T - scene.t; return { shot: scene.shot, t: scene.t }; },
    stop() { bench.stop(); },
  };
  return api;
}
