// The making of one bowl, move by move, as a maker would do it: what is done to the glass from the pot to the last turn on the punty.
// The glass itself is worked out (daedala/solvers/hotglass); what is chosen here is what a maker chooses: how long in the fire, how fast to
// turn, where to press, when to blow. Numbers are a hot shop's (sources in the planning notes, research/practice.md), except where marked (chosen).
//
// STAGES: [{ name, secs, dt, begin(g) -> m, move({ g, t, k, m }) -> { step, note }, end(g) }]
//   t: seconds into it; k: how far through (0 to 1); step: what piece.step takes; note: numbers for the page to draw the tools from; slow: nothing moves in it, so that the recording may be told by moments far apart
import { lipOf, RPM, barrel, ease, hull, inGoes, lerp, pinch, pipe, plate, punty, radiusAt, ring, spread, tip, widest } from './tools.js';

const FIRE = { celsius: 1200, blows: 40 }, SHUT = { flow: 0 };
// the maker lifts and lowers the pipe by eye, so that the piece hangs as long as wanted
const hang = (g, long, most = 0.8) => -Math.min(Math.max((long + tip(g)) * 40, -most), most);
const turned = (rpm, more = {}) => ({ holds: [pipe(rpm)], turning: rpm * RPM, breath: SHUT, ...more });
// rolled on steel, pressed in to a radius over the first three quarters of it
// (the blades close on the neck in five goes, and push the mouth open in as many: [by when, how far], chosen)
const SQUEEZED = inGoes([[0.24, 0.30], [0.42, 0.58], [0.60, 0.80], [0.76, 0.93], [0.87, 1]]), PUSHED = inGoes([[0.28, 0.22], [0.50, 0.50], [0.68, 0.73], [0.83, 0.90], [0.95, 1]], 0.012);
const NIPPED = inGoes([[0.36, 0.52], [0.68, 0.84], [0.94, 1]]);
const rolled = (R, rpm, conduct) => ({ dt: 1 / 60, begin: g => ({ from: widest(g), to: R ?? widest(g) - 0.004 }), move: ({ g, k, m }) => { const r = lerp(m.from, m.to, ease(k * 1.3)), low = tip(g) - 0.003; return { step: turned(rpm, { tools: [hull(barrel(r, low, 0.030), conduct ? { conduct } : {})] }), note: { roll: r, rpm } }; } });
const fired = (secs, long = 0) => ({ secs, dt: 1 / 30, move: ({ g }) => ({ step: turned(32, { air: FIRE, gravity: long ? hang(g, long) : 0 }), note: { rpm: 32, fire: 1 } }) });
const carried = (secs, long = 0, rpm = 30) => ({ secs, dt: 1 / 30, move: ({ g }) => ({ step: turned(rpm, { gravity: long ? hang(g, long) : 0 }), note: { rpm } }) });
// on the punty the lip goes deep into the fire, and the foot stays at its door
const glory = (g, reach, door) => { const lo = tip(g); return { celsius: ({ y }) => lerp(door, 1230, (y - lo - 0.004) / reach), blows: 40 }; };

// How the last heats go: found by trying about a thousand ways and keeping what opened into one flowing line, as a maker learns it.
//   cut: how far below the jacks' groove the neck breaks (m; 0: on it); rest: how long the punty sets, its foot cooled by jets; fire, door, reach: the first heat of the broken lip (s; C at the fire's door; how far from the
//   foot it takes to come up to the fire's own heat, m); drop, falls: hung mouth down, so that the shoulder draws out; wide, deep, held: opened with the
//   jacks, the rod a little down; again, door2, reach2, turning: the last heat; pause: on the way to the open floor; rpm, up, stop, down: the spin (down: gravity along the piece, m/s2: the rod 38 degrees from level, as the film holds it);
//   sets, over: how the rim, once it is as wide as wanted, is let come in as the glass sets: toward this half width (m), all but a third of the way in this many seconds
export const LAST = { cut: 0, drop: 1.462, falls: 9.152, held: 1.919, deep: 0.06897, rest: 42.77, jets: 221, fire: 34.32, door: 585.6, reach: 0.098, wide: 0.0491, again: 17.22, reach2: 0.02, door2: 829.6, turning: 30.61, pause: 3.119, rpm: 110.1, down: 6.1, stop: 0.126, sets: 0.118, over: 6, up: 1.308 };

// The breaths (chosen by trying): even, long, longer: how far the piece hangs; flow and more in ml a second; the shoulder chilled between them
export const BLOW = { nip: { at: 0.013, to: 0.0225, secs: 3 }, even: 0.124, wait: 5, breath: 5, flow: 100, chill: 6, jet: 200, belly: 0.03, swell: 8, more: 85, long: 0.132, longer: 0.144, flame: 14, lit: 0.0145 };

// The annealing oven, by hours from when the glass goes in ([h, C]). It waits at 482 and holds that until the bowl is as warm all through and what pulls in it has let go; it comes down by 15 C an hour through the range where a skin colder than
// its heart would lock strain into the glass for good, and faster below that. The corners are those of a glass maker's chart for a slab of 25 mm, which is the row it says to take for a foot of 12 to 13 mm that is no flat slab (Bullseye Glass; planning notes,
// research/annealer.md). opened: when its door is, when all of it has come down to the room's heat: nobody opens one above 93, and by then the bowl can be held
export const OVEN = { waits: 482, falls: [[0, 482], [4, 482], [7.67, 427], [9.74, 371], [13.63, 21]], opened: 13.9, room: 22 };
export const ovenAt = h => { const f = OVEN.falls, i = Math.max(f.findIndex(([a]) => a > h), 0) || f.length - 1, [a, x] = f[i - 1], [b, y] = f[i]; return h >= f.at(-1)[0] ? f.at(-1)[1] : lerp(x, y, (Math.max(h, 0) - a) / (b - a)); };
// The twist, as a hand makes it that turns the pipe while the tip is held: not evenly, but in pushes, no two alike, and between two of them the hand goes back and the pipe all but rests. (Measured on a maker who rolls the pipe under a tool: a third of a turn each, 0.12 to 0.69, two or so a second, at most 71 turns a
// minute, and down to a few between them; planning notes, research/hands.md. Here none is quicker than 49: past 50 the 18 stripes go on by more than half the way to the next one from picture to picture of the video, and seem to run backwards.) First a little one, to feel whether the tip is held, and a little back; then
// long ones and short ones by turns, with the hand slipping once; then it only goes on slowly, while shears take the tip. (Eight of nearly one size stood here before: beside footage of hands those were still a machine's.) PUSHES: [when it begins, s; how long it takes, s; how fast it gets, turns a minute]; CREEPS: how fast it goes on by itself; CUT_AT: when the tip is cut off, s; FREE: how long it is turned on in the open after that, s. (All chosen; together nearly as far as the even
// turning that stood here at first, 27 a minute: that was a motor, switched on and off)
const PUSHES = [[0.05, 0.50, 13], [0.57, 0.42, -8], [0.96, 0.60, 33], [1.55, 1.00, 46.5], [2.62, 0.48, 29], [3.06, 0.92, 46.5], [3.98, 0.38, -10], [4.30, 0.98, 46], [5.24, 0.46, 31], [5.66, 1.06, 46.5]], CREEPS = 2.4;
export const CUT_AT = 7.30, FREE = 1.2;
export const twisting = t => { let v = CREEPS * ease(t / 0.2); for (const [from, secs, top] of PUSHES) { const u = (t - from) / secs; if (u > 0 && u < 1) v += top * ease(u / 0.30) * (1 - ease((u - 0.44) / 0.56)); } return v; };   // (turns a minute, t seconds after the tip is held. A push is up to its speed in a third of its time, and takes longer to let go)
const SOAKS = 600;   // (s: how long of it is worked out in short steps, while the bowl and the oven come to one heat)

export const stages = (p = LAST, b = BLOW) => [
  // (carried with its nose a little down, so that it stays as long as it came out of the furnace: held level, it drew itself up to a ball on the way to the table)
  // (it was wound on by the turning pipe, and comes out of the pot turning with it: started from rest, it lagged behind for a quarter of a second)
  { name: 'gather', secs: 5, dt: 1 / 60, begin: g => { const was = g.save(); was.om.fill(40 * RPM); g.load(was); }, move: ({ g, t }) => ({ step: turned(40, { gravity: t < 1 ? -0.4 : hang(g, 0.136) }), note: { rpm: 40 } }) },
  { name: 'steel', secs: 12, ...rolled(0.0375, 60) },
  { name: 'puff', secs: 5, dt: 1 / 60, move: ({ g, k }) => ({ step: turned(40, { gravity: hang(g, 0.150, 0.2), breath: { flow: 16e-6 * ease(k * 5) * (1 - ease((k - 0.8) * 5)), most: 4000 } }), note: { rpm: 40 } }) },
  { name: 'frit', secs: 5, ...rolled(0.0378, 30, 600) },
  { name: 'melt', ...fired(12, 0.128) },
  // (turned in the open until its skin has cooled some 200 C and the colour stands dark on the glow: then it is rolled)
  { name: 'carry', ...carried(30, 0.128) },
  // rolled straight, so that the canes will lie along it; and over them
  { name: 'straight', secs: 5, ...rolled(0.0378, 45) },
  { name: 'canes', secs: 4, ...rolled(0.0375, 15, 600) },
  { name: 'soften', ...fired(16, 0.128) },
  { name: 'flush', secs: 4, ...rolled(0.0370, 60) },
  { name: 'heat', ...fired(15, 0.132) },
  // (its end is cooled with a jet of air before it is pinched: how long and how strong, chosen. A stiffer end is wound less, and the twist runs up the body, as a maker wants it. With an end as hot as the rest nearly all of it
  // gathered in a ring round the tweezers, five stripes to a millimetre, which was a blank grey disc in the middle of the bowl)
  // (and the pipe slows down for it, and comes to rest just as the tweezers have the tip: stopped dead there, the soft glass swung on by five degrees; how, chosen)
  { name: 'settle', secs: 5, dt: 1 / 30, move: ({ g, t }) => { const lo = tip(g), rpm = 30 * (1 - ease((t - 3.0) / 1.95)); return { step: turned(rpm, { gravity: hang(g, 0.132), air: { celsius: 60, blows: ({ y }) => lerp(200, 12, (y - lo) / 0.03) } }), note: { rpm, jet: 1 } }; } },
  // (the tip is drawn out by 2 mm a second meanwhile, 12 mm in all; chosen)
  { name: 'twist', secs: CUT_AT, dt: 1 / 60, move: ({ t }) => { const rpm = twisting(t - 1 / 120); return { step: { holds: [pipe(rpm), pinch(t < 6 ? -0.002 : 0)], turning: rpm * RPM, breath: SHUT }, note: { rpm, pinch: 1 } }; } },
  { name: 'free', secs: FREE, dt: 1 / 60, move: ({ t }) => { const rpm = lerp(CREEPS, 28, ease((t - 0.15) / 0.7)); return { step: turned(rpm), note: { rpm } }; } },
  { name: 'even', ...fired(9, b.even) },
  { name: 'wait', ...carried(b.wait, b.even) },
  // a neck is put in before it is blown, so that the breath goes into what hangs beyond it and the shoulder stays small; later it is warmed and closed the rest of the way (NIP: where, m from the pipe, how far in, m, and how long it takes; chosen)
  { name: 'nip', secs: b.nip.secs, dt: 1 / 60, begin: g => ({ y: -b.nip.at, r: radiusAt(g, -b.nip.at) }), move: ({ g, k, m }) => { const r = lerp(m.r + 0.010, b.nip.to + 0.010, NIPPED(k)); return { step: turned(32, { gravity: hang(g, b.even), tools: [ring(r, m.y, 0.010)] }), note: { rpm: 32, jacks: r - 0.010, at: m.y } }; } },
  { name: 'breath', secs: b.breath, dt: 1 / 60, move: ({ g, k }) => ({ step: turned(30, { gravity: hang(g, lerp(b.even, b.long, k)), breath: { flow: b.flow * 1e-6 * ease(k * 4) * (1 - ease((k - 0.8) * 5)), most: 4000 } }), note: { rpm: 30, blowing: 1 } }) },
  // the thin shoulder is chilled between breaths, so that the second one goes into the heavy end
  { name: 'chill', secs: b.chill, dt: 1 / 30, move: ({ g }) => ({ step: turned(30, { gravity: hang(g, b.long), air: { celsius: 60, blows: ({ y }) => lerp(20, b.jet, (-0.020 - y) / 0.015) * lerp(1, b.belly, (-0.055 - y) / 0.030) } }), note: { rpm: 30, jet: 1 } }) },
  { name: 'swell', secs: b.swell, dt: 1 / 60, move: ({ g, k }) => ({ step: turned(30, { gravity: hang(g, lerp(b.long, b.longer, k)), breath: { flow: b.more * 1e-6 * ease(k * 4) * (1 - ease((k - 0.85) * 7)), most: 4000 } }), note: { rpm: 30, blowing: 1 } }) },
  // the neck has gone stiff by the cold pipe: a hand torch warms it again, all round, and nothing else (as much heat as one burning propane in oxygen
  // gives a piece that turns before it, some 0.33 MW/m2 on the whole: 1300 C and 160 W/m2 K; how wide and how long, chosen), so that it is the hottest of the piece when the jacks close on it
  { name: 'flame', secs: b.flame, dt: 1 / 30, move: ({ g }) => { const lit = ({ y }) => Math.exp(-(((y + b.lit) / 0.013) ** 2)); return { step: turned(30, { gravity: hang(g, b.longer), air: { celsius: q => lerp(25, 1300, lit(q)), blows: q => lerp(9, 160, lit(q)) } }), note: { rpm: 30, flame: 1 } }; } },
  { name: 'neck', secs: 6, dt: 1 / 60, begin: g => ({ y: -0.015, r: radiusAt(g, -0.015) }), move: ({ g, k, m }) => { const r = lerp(m.r + 0.010, 0.0275, SQUEEZED(k)); return { step: turned(32, { gravity: hang(g, 0.140), tools: [ring(r, m.y, 0.010)] }), note: { rpm: 32, jacks: r - 0.010, at: m.y } }; } },
  { name: 'foot', secs: 4, dt: 1 / 60, begin: g => ({ y: tip(g) }), move: ({ k, m }) => { const y = m.y + 0.0095 * ease(k * 1.25); return { step: turned(30, { tools: [plate(y)] }), note: { rpm: 30, paddle: y } }; } },
  // wet folded paper held under it as it turns: it takes heat, not shape
  { name: 'paper', secs: 14, dt: 1 / 30, move: ({ g }) => ({ step: turned(32, { gravity: hang(g, 0.134), air: { celsius: 60, blows: 260 } }), note: { rpm: 32, paper: 1 } }) },
  { name: 'rest', secs: 20, dt: 1 / 30, move: ({ g }) => ({ step: turned(30, { gravity: hang(g, 0.134), air: { blows: 30 } }), note: { rpm: 30 } }) },
  // the punty goes on, and the foot is cooled so that it will keep its shape to the end
  { name: 'cool', secs: p.rest, dt: 1 / 12, move: ({ g }) => { const lo = tip(g); return { step: turned(25, { air: { blows: ({ y }) => lerp(p.jets, 15, (y - lo - 0.006) / 0.016) } }), note: { rpm: 25, punty: 1 } }; },
    end(g) { // broken off at the line the jacks left, or a little below it (cut: m below the narrowest place)
      const s = g.shape(), J = s.M + 1; let at = 0, low = 1; for (let i = 0; i <= s.N; i++) if (s.y[i * J] > -0.03 && s.r[i * J] < low) { low = s.r[i * J]; at = s.s[i * J] - p.cut; } g.cut({ end: at }); } },
  { name: 'broken', secs: 1, dt: 1 / 30, lip: true, move: () => ({ step: { holds: [punty(20)], turning: 20 * RPM }, note: { rpm: 20, punty: 1 } }) },
  { name: 'lip', secs: p.fire, dt: 1 / 15, lip: true, move: ({ g }) => ({ step: { holds: [punty(35)], turning: 35 * RPM, air: glory(g, p.reach, p.door), open: 0.35 }, note: { rpm: 35, punty: 1 } }) },
  // held mouth down, so that the soft shoulder draws out into a wall
  { name: 'drop', secs: p.drop, dt: 1 / 60, lip: true, move: () => ({ step: { gravity: p.falls, holds: [punty(30)], turning: 30 * RPM }, note: { rpm: 30, punty: 1, down: p.falls } }) },
  { name: 'open', secs: 6, dt: 1 / 60, lip: true, begin: g => ({ top: lipOf(g) + 0.004 }), move: ({ g, k, m }) => { const R = lerp(0.004, p.wide, PUSHED(k)), top = Math.min(m.top, lipOf(g) + 0.004); m.top = top; return { step: { gravity: p.held, holds: [punty(70)], turning: 70 * RPM, tools: [spread(R, top, p.deep)] }, note: { rpm: 70, punty: 1, spread: R, top } }; } },
  { name: 'last heat', secs: p.again, dt: 1 / 20, lip: true, move: ({ g }) => ({ step: { holds: [punty(p.turning)], turning: p.turning * RPM, air: glory(g, p.reach2, p.door2), open: 0.7 }, note: { rpm: p.turning, punty: 1 } }) },
  { name: 'out', secs: p.pause, dt: 1 / 30, lip: true, move: () => ({ step: { holds: [punty(40)], turning: 40 * RPM }, note: { rpm: 40, punty: 1 } }) },
  // turned faster and faster until the rim is where it is wanted, the rod held toward the floor so that the bowl keeps its depth; then slowed at once, and from there on turned just fast enough to let the rim come in a little while the glass sets, as a
  // maker does it by eye (72 turns a minute, and six more for every millimetre it is too narrow: chosen). At 78 to the end it opened again for ten seconds, and closed when it was slowed: it settled in two goes
  { name: 'spin', secs: 21, dt: 1 / 60, lip: true, begin: () => ({ rpm: 60, there: null }), move: ({ g, t, m }) => {
    const wide = Math.max(...g.shape().r); if (m.there === null && wide > p.stop) m.there = t;
    if (m.there === null) m.rpm = Math.min(m.rpm + (p.rpm - 60) / p.up / 60, p.rpm);
    else { const aim = p.sets + (p.stop - p.sets) * Math.exp(-(t - m.there) / p.over), wants = Math.min(Math.max(72 + 6000 * (aim - wide), 26), p.rpm); m.rpm += Math.min(Math.max(wants - m.rpm, -(t - m.there < 0.5 ? 150 : 40) / 60), 40 / 60); }
    return { step: { gravity: p.down, holds: [punty(m.rpm)], turning: m.rpm * RPM }, note: { rpm: m.rpm, punty: 1, down: p.down } }; } },
  // then the rod comes up level, and is only turned until the bowl is stiff enough to stand; and with that goes in at the oven's door, whose air is as hot as the glass is by then (all chosen but the oven's heat)
  { name: 'set', secs: 50, dt: 1 / 10, lip: true, move: ({ t }) => { const rpm = 26 * (1 - ease((t - 43) / 3)); return { step: { gravity: 0.4, holds: [punty(rpm)], turning: rpm * RPM, air: t < 44 ? { blows: 24 } : { celsius: OVEN.waits, blows: 9 } }, note: { rpm, punty: 1, down: 0.4 } }; } },
  // on its foot in the oven, the door shut: the first ten minutes, the night, and the morning after the door has been opened (its shape stays; it only cools)
  { name: 'oven', secs: SOAKS, dt: 2, lip: true, slow: true, move: ({ t }) => ({ step: { still: true, air: { celsius: ovenAt(t / 3600), blows: 9 } }, note: { rpm: 0 } }) },
  { name: 'night', secs: OVEN.opened * 3600 - SOAKS, dt: 60, lip: true, slow: true, move: ({ t }) => ({ step: { still: true, air: { celsius: ovenAt((SOAKS + t) / 3600), blows: 9 } }, note: { rpm: 0 } }) },
  { name: 'morning', secs: 7200, dt: 30, lip: true, slow: true, move: () => ({ step: { still: true, air: { celsius: OVEN.room, blows: 9 } }, note: { rpm: 0 } }) },
];

// Runs them on a piece, one step each time it is asked for the next, so that whoever leads it may stop, or wait, or change what comes (web/src/bench.worker.js). on(stage, seconds into it, note): called at the start of each and after every step. from, to: the names of the first and last
// -> before every step: { stage, t (seconds into it) }
// (a stage with an `over` ends when that says so: over({ g, t, m }), asked before every step, when whoever leads it has let it go on; `secs` is then the longest it may take)
export function* making(g, { on = () => {}, plan = stages(), from = null, to = null } = {}) {
  let going = !from; for (const s of plan) {
    if (s.name === from) going = true; if (!going) continue;
    const m = s.begin?.(g) ?? {}, n = Math.round(s.secs / s.dt); on(s, 0, s.move({ g, t: 0, k: 0, m: { ...m } }).note);
    for (let i = 0; i < n; i++) { yield { stage: s, t: i * s.dt }; if (s.over?.({ g, t: i * s.dt, m })) break; const { step, note } = s.move({ g, t: i * s.dt, k: (i + 1) / n, m }); g.step(s.dt, step); on(s, (i + 1) * s.dt, note); }
    s.end?.(g); if (s.name === to) break;
  }
}
// ... all of it at once
export function make(g, how) { const it = making(g, how); while (!it.next().done); return g; }
