// A wall blown by hand is never quite even, and the sun shows it: what goes through gathers into a net of fine bright lines (reference: caustics/01, a clear dish with white threads, and 03). The simulation blows a wall
// that is even all round. What it leaves out is told here, for the cold bowl: the wall is thicker and thinner by turns, by some hundredths of a millimetre on two or three. The waves lie in the glass's own places, so the
// twist has laid them aslant with the white rods. Chosen, beside those photographs. The same slopes bend what is seen through the glass and what the sun throws through it on the stone (sunned.js).
import * as TSL from 'three/tsl';

const { If, cos, exp, float, length, max, sin, smoothstep, sqrt, uniform, vec2 } = TSL;
export const worked = uniform(0);   // (how much of it there is: 0 none, 1 as below)
// each wave: how many go round, how fast it runs along the wall (radians a metre), how high (m), where it begins, and what bends its crests: how much, how many round, and how fast along
const WAVES = [
  { round: 16, along: 0, high: 0.000060, from: 0.3, bent: [0.9, 5, 60] },
  { round: 9, along: 250, high: 0.000046, from: 2.1, bent: [1.1, 3, -70] },
  { round: -13, along: 360, high: 0.000032, from: 4.4, bent: [0.8, 4, 90] },
  { round: 27, along: 140, high: 0.000022, from: 1.2, bent: [0.7, 6, 110] },
  { round: -21, along: 480, high: 0.000016, from: 5.6, bent: [0.8, 5, -130] },
];

// Where the twist has wound them tight they are lower: a hot skin pulls small waves flat, the closer they lie the sooner. By the film's own heat (tension 0.3 N/m over twice the stiffness of the skin, summed up from the
// twist until it is hard, longer by as much as the glass was drawn out since) a wave of k radians a metre keeps exp(-k L) of its height, L from 0.7 mm low on the wall to 3 mm by the lip. (Without it a bowl wound five
// times round had ridges two millimetres apart that leaned by ten degrees, and a window mirrored in its rim was torn like paper)
const PULLED = { by: 0.0007, more: 0.024, from: 0.045 };

// slopes: another relief ({ turn, s, w, thickness, point, wind } -> vec2: how steeply the skin leans, along the turn and along the wall) -> that one, with the waves in the finished wall added to its outer skin
export const uneven = slopes => o => {
  const up = slopes(o).toVar();
  If(worked.greaterThan(0).and(o.w.lessThan(0.5)).and(o.s.greaterThan(0.030)), () => {
    const turn = float(o.turn).toVar(), s = float(o.s).toVar(), byTurn = float(0).toVar(), bySide = float(0).toVar();   // (how the height changes with each radian round, and with each metre along)
    const r = max(length(o.point.xz), 0.01).toVar(), wind = float(o.wind()).toVar(), L = max(s.sub(PULLED.from), 0).mul(PULLED.more).add(PULLED.by).toVar(), radians = (round, a) => { const k = float(round).div(r); return sqrt(k.mul(k).add(a.mul(a))); };
    for (const { round, along, high, from, bent: [much, n, k] } of WAVES) {
      const q = turn.mul(n).add(s.mul(k)).add(from * 2.3).toVar(), rise = cos(turn.mul(round).add(s.mul(along)).add(from).add(sin(q).mul(much))).mul(high).mul(exp(max(radians(round, wind.mul(-round).add(along)).sub(radians(round, float(along))), 0).mul(L).negate())).toVar(), bend = cos(q).mul(much).toVar();
      byTurn.addAssign(rise.mul(bend.mul(n).add(round))); bySide.addAssign(rise.mul(bend.mul(k).add(along))); }
    // (none on the foot, which was pressed flat, and where the waves would crowd together)
    up.addAssign(vec2(byTurn.div(r), bySide.sub(byTurn.mul(wind))).mul(worked).mul(smoothstep(0.030, 0.050, s)));
  });
  return up;
};
