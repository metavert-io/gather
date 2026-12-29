// What a gather brings from the pot besides its heat: cords (glass a little stiffer or softer than the rest, wound round by the turning, which stand out
// on the skin as low rings) and a few seeds (bubbles finer than a pinhead). Cords are given in the glass's own places, so they go where it goes: twisted
// when it is twisted, and drawn out to nothing as the wall thins. All of it chosen, beside photographs of gathers.
import * as TSL from 'three/tsl';
import { shells } from './break.js';
import { HEAD, solids, solidsInGlass } from './rods.js';

const { clamp, exp, float, length, pow, select, sin, smoothstep, uniform, vec2 } = TSL, TAU = Math.PI * 2;
export const jacked = { on: uniform(0), s: uniform(0) };   // (the jacks' mark in the neck: how far it has been made, 0 to 1, and where along the wall)
export const lapped = uniform(1);   // (where along the wall the collar on the pipe begins)
export const broken = { on: uniform(0), s: uniform(0) };   // (a fresh break: how fresh, 0 to 1, and where along the wall)
export const cords = uniform(1), seeds = uniform(1), piped = solids.pipe.on, turned = solids.turn;   // (piped: the pipe holds it; turned: how far that has been turned, radians)
// how steeply the skin leans there, along the turn and along the wall
export const relief = ({ turn, s, w, thickness, point: p, laps = 1 }) => {   // (laps: how deep the collar's rings are, against what they come to)
  const a = s.mul(TAU / 0.021).add(turn).add(sin(turn.mul(2).add(s.mul(70))).mul(0.8)), b = s.mul(TAU / 0.0085).sub(turn.mul(2)).add(sin(turn.add(1)).mul(1.1)), c = turn.mul(5).add(s.mul(160)).add(sin(s.mul(90)).mul(0.9));
  // (as the wall thins to a part k of what it was, its waves are k as high and drawn out by 1 / sqrt k)
  const k = clamp(thickness.div(0.032), 0, 1).toVar(), tame = pow(k, 1.5).mul(smoothstep(0.002, 0.016, length(p.xz))).mul(smoothstep(0.004, 0.050, s).mul(0.8).add(0.2)).mul(select(w.lessThan(0.5), float(1), float(0.35))).mul(cords);
  // the lap: where the second gather ends on the first, a soft step round the neck
  const lap = s.sub(0.126).sub(sin(turn.add(0.7)).mul(0.004)).sub(sin(turn.mul(3)).mul(0.0012)).div(0.0026), step_ = exp(lap.mul(lap).negate()).mul(-0.10);
  const lean = vec2(sin(c).mul(0.011), sin(a).mul(0.017).add(sin(b).mul(0.007)).add(step_)).mul(tame).toVar();
  // (the neck turned between the blades is left with fine rings, as a pot is by the potter's fingers, and one line where their edges sat; chosen)
  const off = s.sub(jacked.s).toVar(), ring = sin(off.mul(TAU / 0.00125)).mul(0.034).add(sin(off.mul(TAU / 0.0031).add(1)).mul(0.030)).mul(exp(off.div(0.0050).pow(2).negate())).add(off.div(0.0007).mul(exp(off.div(0.0007).pow(2).negate())).mul(0.16)); lean.y.addAssign(ring.mul(jacked.on).mul(select(w.lessThan(0.5), float(1), float(0))));
  // (the collar is the necks of the first gathers, each drawn over the one before: low round rings, pinched in where one ends on the next, but softly: this glass has been to the fire again since. Pinched by 0.4 mm within a millimetre, each showed
  // the pipe's end and the light behind it once more, in hard bright hairs; chosen, beside gather/01)
  TSL.If(s.greaterThan(lapped), () => { const up = s.sub(lapped).add(sin(turn.add(0.4)).mul(0.0006)).add(sin(turn.mul(3).add(1)).mul(0.0003)).toVar(), pinch = (at, deep, wide) => { const d = up.sub(at).div(wide).toVar(); return d.mul(exp(d.mul(d).negate())).mul(2 * deep / wide); };
    lean.y.addAssign(pinch(0.0070, 0.00020, 0.0024).add(pinch(0.0145, 0.00026, 0.0024)).mul(select(w.lessThan(0.5), float(laps), float(0)))); });
  TSL.If(broken.on.greaterThan(0).and(TSL.abs(s.sub(broken.s)).lessThan(3e-4)), () => { lean.addAssign(shells({ turn, across: w.mul(thickness) }).mul(broken.on)); });   // (the face of a break is rippled like a shell)
  return lean;
};
// The seeds. Few in the body of the glass, which has lain hot in the pot for a day; most of them came with the winding on: air caught between the pipe and the glass and where one lap closes on another, so they are thickest by the pipe and
// just under the skin, and there each is drawn out the way the glass was wound, into a short streak. In the glass by the pipe, 150 C colder than the body of it, their edges throw the hot glass's light to the eye, and they are bright flecks;
// in the body they are small dark rings (how many, how long and how bright are all chosen, beside gather/01, 02 and 07)
const byPipe = s => smoothstep(0.100, 0.146, s), under = (w, thickness) => smoothstep(0.0055, 0.0020, w.mul(thickness));
export const bubbles = { size: [0.00010, 0.00055], every: 0.0056, swell: () => seeds, share: ({ s, w, thickness }) => byPipe(s).mul(0.24).add(under(w, thickness).mul(byPipe(s).mul(0.42).add(0.04))).add(0.03), drawn: ({ s, w, thickness }) => byPipe(s).mul(under(w, thickness).mul(5).add(4)).add(1), rise: 0.22, shine: ({ s }) => byPipe(s).mul(165).add(15) };
// How much more iron there is in the glass than in clear glass, against the whole piece (a number for the glass's `dense`): what laps the pipe has been round the shop with it since
// the first gather, and has taken up scale and soot: it is brown, and glows for itself (chosen, beside gather/01 of the reference photographs)
// (veined: and in streaks before it, that the turning has drawn round the piece: where the first gather's skin ends under the second. So the glass by the pipe is a clear dark red with streaks in it, and one does not
// look through it at the pipe's bare end; how many times the iron, chosen, beside gather/01 and 03. veinedFrom: from where along the wall they are there)
// (nubbed: and in the nub that tweezers pinch out of the nose, before the middle of the skin, s below 0 (ends.js): 7 mm of clear glass gives hardly any light of its own, but a finger drawn out of a coloured piece has the colour from under its skin in it all through, and glows as
// the piece does; how many times the iron, chosen, beside the piece itself)
export const aged = uniform(3), veined = uniform(0), veinedFrom = uniform(0.108), nubbed = uniform(28); export const older = ({ s, turn, w }) => { const k = smoothstep(0.150, 0.162, s).mul(aged).add(smoothstep(0.0008, 0.0036, s.negate()).mul(nubbed)).add(1).toVar(); TSL.If(veined.greaterThan(0).and(s.greaterThan(veinedFrom)), () => {
  const a = sin(s.mul(TAU / 0.0061).add(sin(turn.add(s.mul(90))).mul(2.1)).add(w.mul(5))), b = sin(s.mul(TAU / 0.0143).sub(turn).add(sin(turn.mul(2).add(1)).mul(1.3)).add(w.mul(9))), c = sin(s.mul(TAU / 0.0027).add(sin(turn.mul(3).add(2)).mul(1.7)));
  k.addAssign(a.mul(0.38).add(b.mul(0.34)).add(c.mul(0.16)).add(0.62).max(0).mul(smoothstep(veinedFrom, veinedFrom.add(0.032), s)).mul(veined)); }); return k; };
// The steel the glass is on and that is near it, as it is seen through the glass: the pipe, the second rod in its knob, a tool's blades (rods.js, solids).
// high: how far up the pipe the glass goes at most (m): it ends of itself now, and must do so on the pipe's head
export const pipeInGlass = ({ world, bright, high }) => { if (high > HEAD) throw new Error(`pipeInGlass: glass ${high} m up the pipe, whose head is ${HEAD} m long`); return solidsInGlass({ world, bright }); };
