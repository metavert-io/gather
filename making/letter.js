// A visitor's bowl written down so shortly that a link can hold it: what was chosen, and what the hand did (making/yours.js: a number for every twentieth of a second). Whoever reads it gets the same numbers back, and so the same bowl.
//   write({ glass, second, grain, rods, copper, gold, rolled, own }, { twist, breath, swell, spin }, { glasses, grains }) -> letters that may stand in an address;   read(letters, { glasses, grains }) -> { chosen, marks }, or null if they are not such
// One letter says which of all this it is written by, one each for the glass, the grain and what goes on with it (and if that is a second glass, one for which; and if it was not rolled over all of it, one for how far: rolled, in NOTCHES of the whole way). Then the pipe's turning: a letter for how fast (in steps of STEP turns a minute, either way), and one more where that stays so for a while; the two breaths, which are held or not: how long, in turn, by twos of letters;
// and the spin, written as the turning is: how the rod was tipped, or 0 where it was not spun. (Links by the first way of writing, 'a', knew no tipping: their spin is written as the breaths are. In those by the third, 'c', two letters more, after what goes on with it, say which lot of grains it was, own, 0 to 4095: before that every bowl had the film's, 0, and one that has them is written as it was then)
import { HELD } from './yours.js';

const SIGNS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', FORM = 'b', LOT = 'c', SECOND = 8, PART = 16, FAST = 20, TIPS = 20;   // (FAST: so many steps are its fastest, TIPS: and so many ways it may be tipped; from there on letters say how much longer it stays so)
const sign = n => { if (!(Number.isInteger(n) && n >= 0 && n < 64)) throw new Error(`no letter for ${n}`); return SIGNS[n]; };
export const STEP = 3, NOTCHES = 64;
// (the nearest speed that has a letter, to so many turns a minute: whatever a finger does, a flick of it above all, is asked of the pipe by this, so that no bowl comes out whose link cannot be written)
export const sayable = rpm => STEP * Math.round(Math.min(Math.max(rpm / STEP, -FAST), FAST)) || 0;

export function write(chosen, marks, { glasses, grains }) {
  if (chosen.copper && chosen.gold) throw new Error('one metal goes on it, not two');
  const { own = 0, second = null, rolled = null } = chosen; if (rolled !== null && !(Number.isInteger(rolled) && rolled > 0 && rolled < NOTCHES)) throw new Error(`it cannot be rolled by ${rolled}`); if (second === chosen.glass) throw new Error('two glasses are not the same one twice'); if (!(Number.isInteger(own) && own >= 0 && own < 4096)) throw new Error(`there is no lot ${own}`);
  let out = (own ? LOT : FORM) + sign(glasses.indexOf(chosen.glass)) + sign(grains.indexOf(chosen.grain)) + sign((chosen.rods ? 1 : 0) + (chosen.copper ? 2 : 0) + (chosen.gold ? 4 : 0) + (second ? SECOND : 0) + (rolled ? PART : 0)) + (second ? sign(glasses.indexOf(second)) : '') + (rolled ? sign(rolled) : '') + (own ? sign(own >> 6) + sign(own & 63) : '');
  const runs = list => { const r = []; for (const v of list) { if (r.length && r.at(-1)[0] === v) r.at(-1)[1]++; else r.push([v, 1]); } return r; };
  // (top: the greatest of the numbers that are written so)
  const long = (list, top, of) => { let s = ''; for (let [v, n] of runs(list)) { const k = of(v); if (!(Number.isInteger(k) && k >= 0 && k <= top)) throw new Error(`${v} cannot be written`); while (n > 0) { const now = Math.min(n, 64 - top); s += sign(k); if (now > 1) s += sign(top + now - 1); n -= now; } } return s; };
  out += long(marks.twist, 2 * FAST, v => { if (v % STEP) throw new Error(`${v} turns a minute is no multiple of ${STEP}`); return v / STEP + FAST; });
  for (const move of ['breath', 'swell']) { const list = marks[move].map(v => (v ? 1 : 0)); out += '.'; let on = 1; for (const [v, n] of runs(list)) { if (v !== on) { out += sign(0) + sign(0); on = v; } out += sign(n >> 6) + sign(n & 63); on = 1 - on; } }
  return `${out}.${long(marks.spin, TIPS, v => v)}`;
}

export function read(letters, { glasses, grains }) {
  try {
    const at = c => { const n = SIGNS.indexOf(c); if (n < 0 || c === undefined) throw new Error('no such letter'); return n; }, [head, ...held] = String(letters).split('.'), old = head[0] === 'a', lots = head[0] === LOT; if (!old && !lots && head[0] !== FORM || held.length !== 3) return null;
    const glass = glasses[at(head[1])], grain = grains[at(head[2])], all = at(head[3]), kinds = all % SECOND, two = !!(all & SECOND), part = !!(all & PART), second = two ? glasses[at(head[4])] : null, rolled = part ? at(head[two ? 5 : 4]) : null, more = 4 + (two ? 1 : 0) + (part ? 1 : 0), own = lots ? at(head[more]) * 64 + at(head[more + 1]) : 0; if (!glass || !grain || all >= 2 * PART || kinds > 5 || rolled === 0 || two && (!second || second === glass) || lots && !own) return null;
    const long = (s, top, of) => { const list = []; for (let i = 0; i < s.length;) { const k = at(s[i++]); if (k > top) throw new Error('too great'); let n = 1; if (i < s.length && at(s[i]) > top) n = at(s[i++]) - top + 1; for (; n > 0; n--) list.push(of(k)); if (list.length > 2000) throw new Error('too long'); } return list; };
    const marks = { twist: long(head.slice(more + (lots ? 2 : 0)), 2 * FAST, k => (k - FAST) * STEP) }; ['breath', 'swell', ...(old ? ['spin'] : [])].forEach((move, m) => { const list = [], s = held[m]; if (s.length % 2) throw new Error('cut off'); for (let i = 0, on = 1; i < s.length; i += 2, on = 1 - on) { const n = at(s[i]) * 64 + at(s[i + 1]); if (list.length + n > 2000) throw new Error('too long'); for (let j = 0; j < n; j++) list.push(on); } marks[move] = list; }); marks.spin = old ? marks.spin.map(v => v * HELD) : long(held[2], TIPS, k => k);
    return { chosen: { glass, ...(second && { second }), grain, rods: !!(kinds & 1), copper: !!(kinds & 2), gold: !!(kinds & 4), ...(rolled && { rolled }), ...(own && { own }) }, marks };
  } catch { return null; }
}
