// A visitor's own making: the film's recipe from the twist on, but for four moves that a hand leads. What the hand did is all there is to know of it: the same marks give the same bowl again, on any machine (web/src/bench.worker.js plays them back for whoever was sent them).
// A hand is read every BEAT of the glass's own time: one number each, from the moment its move begins. The glass goes on only as far as it is known what the hand did.
//   twist: how fast the pipe is turned against the tweezers (turns a minute, either way); breath, swell: 1 while it is held, 0 when it is not; spin: 0 when it is not, and else how far the rod is tipped meanwhile: HELD as the film has it, and TIP.step degrees more for every one more
import { studioViscosity } from 'daedala/solvers/glassoptics';
import { BLOW, LAST, OVEN, stages } from './stages.js';
import { RPM, ease, lerp, pinch, pipe, punty, tip } from './tools.js';

export const BEAT = 0.05, HANDS = ['twist', 'breath', 'swell', 'spin'];

// createHand(marks): all of it, if it is known already. -> { marks, add(v), end(), knows(t), at(t), over(t) }
export function createHand(given = null) {
  const marks = given ? [...given] : []; let ended = !!given; const nth = t => Math.floor(t / BEAT + 1e-6);
  return { marks, add(v) { if (ended) throw new Error('a hand that has let go does nothing more'); marks.push(v); }, end() { ended = true; }, get ended() { return ended; }, knows: t => ended || nth(t) < marks.length, at: t => marks[nth(t)] ?? 0, over: t => ended && nth(t) >= marks.length };
}

// (what it may do; all chosen, within what was tried: every bowl of these came out whole. most: s, or the times it winds the glass round; air: ml of one breath, flow: ml/s; wide: m, half the mouth's width, where the spin is let go of by itself)
export const LIMITS = { twist: { secs: 14, rpm: 60, turns: 5 }, breath: { secs: 12, air: 520, flow: BLOW.flow }, swell: { secs: 14, air: 780, flow: BLOW.more }, spin: { secs: 9, wide: 0.146 } };
const near = (v, to, by) => v + Math.min(Math.max(to - v, -by), by), nap = 1 / 60;
// The rod while the bowl is spun open. rest: how far its glass end hangs below level in the film, degrees; tipped up toward level the soft wall is flung out flat, a plate; pointed down it hangs from the rod and stays a deep bowl: nothing but the weight of the glass, which pulls along the piece by as much more or less (a student's
// handbook of Tulane's glass shop has it so for shaping by hand). up, down: so many steps at most; above level the wall folds back on itself, and the mesh with it. (stiff: how quickly the rod follows the hand that tips it, 1/s of the glass's time; all chosen)
// (WALKS: how fast the rod is turned on the way from the last fire, and until somebody spins it, turns a minute: at the film's forty a thin wide bowl is flung all the way open in those three seconds, before anybody has touched it; STARTS: how quickly it gets from there to where the film's own spin begins, turns a minute in a second. Both chosen)
const WALKS = 20, STARTS = 120;
// (DARK: the second rod is set to a piece whose heart is no hotter than this, C, as the film's is when it has been turned in the air for twenty seconds: a thick one would sink on the rod, and is turned for longer; LONGEST: but for no longer than this, s: then a lump that nobody has blown into can only just still be pushed open. Both chosen)
const DARK = 860, LONGEST = 130;
export const HELD = 13, TIP = { rest: Math.asin(LAST.down / 9.81) * 180 / Math.PI, step: 3, up: -12, down: 7, stiff: 11 };
// One step (nap, s) of what a hand does with the pipe and with its breath. The page counts by the same rules how far the pipe has been turned and how much air is left, before the glass itself has got there (web/src/yours.js).
//   winds(m, v): m { rpm, wound (turns) }, v turns a minute wanted. The pipe has some weight: it comes up to that within a few hundredths of a second; and wound as far as it may be, it only goes back
//   blows(m, on, name): m { flow (ml/s), air (ml) }: air for as long as it is held, up to what one breath has
export const winds = (m, v) => { const { rpm: most, turns } = LIMITS.twist, wants = Math.abs(m.wound) >= turns && v * m.wound > 0 ? 0 : Math.min(Math.max(v, -most), most); m.rpm = near(m.rpm, wants, 600 * nap); m.wound += m.rpm / 60 * nap; return m; };
//   tips(m, v): m { tip, swing, aim (degrees, degrees a second, degrees) }, v a mark of the spin: the rod is heavy, and held in two hands; let go of the spin, it is held as it was
export const tips = (m, v) => { if (v) m.aim = TIP.rest + (v - HELD) * TIP.step; m.swing += ((m.aim - m.tip) * TIP.stiff ** 2 - 2 * TIP.stiff * m.swing) * nap; m.tip += m.swing * nap; return m; };
export const rod = () => ({ tip: TIP.rest, swing: 0, aim: TIP.rest });
export const blows = (m, on, name) => { const { air, flow } = LIMITS[name], wants = on && m.air < air ? flow : 0; m.flow = near(m.flow, wants, flow / 0.35 * nap); m.air += m.flow * nap; return m; };
const hang = (g, long, most = 0.8) => -Math.min(Math.max((long + tip(g)) * 40, -most), most), turned = (rpm, more = {}) => ({ holds: [pipe(rpm)], turning: rpm * RPM, breath: { flow: 0 }, ...more });

export function yours(hands) {
  const p = LAST, b = BLOW, own = {
    // (the tip is drawn out for as long as the film's is, and then only held)
    twist: { secs: LIMITS.twist.secs, dt: nap, hand: 'twist', begin: () => ({ rpm: 0, wound: 0 }), over: ({ t, m }) => hands.twist.over(t) && Math.abs(m.rpm) < 0.5, move: ({ t, m }) => { winds(m, hands.twist.at(t)); return { step: { holds: [pipe(m.rpm), pinch(t < 6 ? -0.002 : 0)], turning: m.rpm * RPM, breath: { flow: 0 } }, note: { rpm: m.rpm, pinch: 1 } }; } },
    breath: { secs: LIMITS.breath.secs, dt: nap, hand: 'breath', ...blown('breath', b.even, b.long) },
    swell: { secs: LIMITS.swell.secs, dt: nap, hand: 'swell', ...blown('swell', b.long, b.longer) },
    spin: { secs: 30, dt: nap, hand: 'spin', begin: () => ({ rpm: WALKS, there: null, stop: 0, ...rod() }), over: ({ t, m }) => m.there !== null && t > m.there + 19, move: ({ g, t, m }) => {
      const wide = Math.max(...g.shape().r); if (m.there === null && (hands.spin.over(t) || t >= LIMITS.spin.secs || wide > LIMITS.spin.wide)) { m.there = t; m.stop = wide; }
      if (m.there === null) m.rpm = near(m.rpm, hands.spin.at(t) ? p.rpm : WALKS, (hands.spin.at(t) && m.rpm >= 60 ? (p.rpm - 60) / p.up : STARTS) * nap);
      else { const aim = m.stop * (1 - (1 - p.sets / p.stop) * (1 - Math.exp(-(t - m.there) / p.over))), wants = Math.min(Math.max(72 + 6000 * (aim - wide), 26), p.rpm); m.rpm += Math.min(Math.max(wants - m.rpm, -(t - m.there < 0.5 ? 150 : 40) * nap), 40 * nap); }
      const { tip } = tips(m, m.there === null ? hands.spin.at(t) : 0), down = 9.81 * Math.sin(tip * Math.PI / 180);
      return { step: { gravity: down, holds: [punty(m.rpm)], turning: m.rpm * RPM }, note: { rpm: m.rpm, punty: 1, down } }; } },
  };
  // (a breath let go of: a thumb is over the pipe. The piece is let hang the longer the more is in it)
  function blown(name, from, to) { const { flow } = LIMITS[name]; return { begin: () => ({ flow: 0, air: 0 }), over: ({ t, m }) => hands[name].over(t) && m.flow < 1, move: ({ g, t, m }) => { blows(m, hands[name].at(t), name); return { step: turned(30, { gravity: hang(g, lerp(from, to, m.air / (flow * 5))), breath: { flow: m.flow * 1e-6, most: 4000 } }), note: { rpm: 30, blowing: m.flow > 1 ? 1 : 0 } }; } }; }
  const hottest = g => { const c = Float32Array.from(g.shape().celsius).sort(), n = Math.round(c.length / 10); let sum = 0; for (let i = c.length - n; i < c.length; i++) sum += c[i]; return sum / n; };
  own.rest = { secs: LONGEST, dt: 1 / 12, over: ({ g, t }) => t >= 20 && hottest(g) < DARK, move: ({ g }) => ({ step: turned(30, { gravity: hang(g, 0.134), air: { blows: 30 } }), note: { rpm: 30 } }) };
  own.out = { secs: p.pause, dt: 1 / 30, move: () => ({ step: { holds: [punty(WALKS)], turning: WALKS * RPM }, note: { rpm: WALKS, punty: 1 } }) };
  // turned in the air until even its heart is too stiff to give way, thick or thin as it is; and only then stood in the oven, whose air is as hot as it is
  const level = (rpm, air) => ({ step: { gravity: 0.4, holds: [punty(rpm)], turning: rpm * RPM, air }, note: { rpm, punty: 1, down: 0.4 } }), stiff = g => studioViscosity(Math.max(...g.shape().celsius)) > 1.5e8;
  own.set = { secs: 900, dt: 1 / 10, over: ({ g, t }) => t > 30 && stiff(g), move: () => level(26, { blows: 24 }) };
  const stands = { name: 'stands', secs: 6, dt: 1 / 10, lip: true, move: ({ k }) => level(26 * (1 - ease(k * 1.5)), { celsius: OVEN.waits, blows: 9 }) };
  return stages(p, b).flatMap(s => { const o = own[s.name] ? { name: s.name, ...(s.lip && { lip: true }), ...own[s.name] } : s; return s.name === 'set' ? [o, stands] : [o]; });
}
