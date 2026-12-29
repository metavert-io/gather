// The glass past the ends of the recording. The solver stops at the pipe's end and at the foot; what holds the piece there is put on here, as more rows of the same mesh, so that one
// shader draws all of it and light goes through it as through one piece: the collar that laps the pipe's head, the knob of clear glass on the second rod, and, when the neck
// breaks, both halves of it, cut from the same shape at the same ring.
//
// createEnds(recording) -> { shape, held, joined, thin, rod, stub, cut, dress(parts) }   (joined: between which rows the knob and the foot have run together, or null)
//   parts: { collar: { high, celsius } (what laps the pipe, while that holds the piece; null: nothing does),
//            knob: { away (m from its tip to the foot; below 0: pressed on by so much), stuck (0 to 1: how far it has settled there), celsius, off (m: knocked off again, and so far from the foot) } (how hot the rod in it is: piece.js),
//            nub: { drawn (0 to 1: how far tweezers have pinched it out of the nose; 0: that is round and plain, as it was recorded), closed (0 to 1: how far they have closed on it), chilled (s: how long they have held it: it cools on them); and, all through a shot that cuts it off, pulled (m: how far they have drawn it out by now: the neck behind it gets long and thin), nipped (0 to 1: how far shears have closed on
//            that neck), cut (it is parted there, and how far both ends have drawn themselves round and in since: 0 to 1; none: it is whole), away (m: how far the bit that was cut off has gone since, down along the axis: it stays a part of this mesh, and looks as it did) } (the nose is run out into a
//            short finger of clear glass; not with a knob),
//            parted: { away (m the pipe's half has gone), gone (true: it is out of the picture) }, sharp (the free edge is a fresh break: its corners stay corners),
//            touched: { s (where along the wall, m), groove (true: where the jacks close the neck: a crease, as sharp as a blade leaves it) or back (m from the free edge), wide (m), inside (true: on the inner skin), cold (C), press (m), on (0 to 1) } (where steel lies on it: a ring that is
//            colder than the glass beside it, and a little pressed in),
//            round (the free edge is in the fire, and is drawn round: each of its two corners into an arc whose radius is so many times as far as the glass there can have flowed since the break) }
//   rod: the height of the second rod's end in the knob; joint(): { r, y, dish } where the knob sits on the foot, or sat; stub: the pipe holds a half of its own
//   nub: { y, r, neck, skin } where the tweezers' points lie on it, or null; neck: the height at which it is cut; skin: [[r, y, celsius], ...] all of its outline from the tip up; groove: { s, on }: the mark the jacks leave
//   cut: { s, at (when, s), ring: [[r, y], ...] where the neck breaks, from the outer skin in, along: the way the wall runs there, skin: [[r, y, m past the ring], ...] the outer skin beside it,
//          face(t): [r, y] on the broken face, from its outer corner (0) to the hole (1) }
// (An outline may run back along itself: there it has no thickness, and is not seen)
import { studioViscosity } from 'daedala/solvers/glassoptics';
import { lapped } from './cords.js';
import { refuse } from './refuse.js';
import { R, ROD } from './rods.js';

const FIELDS = ['r', 'y', 'celsius', 'turn', 's', 'w'], lerp = (a, b, t) => a + (b - a) * t, soft = t => { t = Math.min(Math.max(t, 0), 1); return t * t * (3 - 2 * t); };
export const COLLAR = { high: 0.0205, celsius: 600 };   // (how far up the pipe the collar goes, m, and how hot it is at the steel, C: chosen, beside photographs of gathers)
const KNOB = 20, CUT = 10, LAP = 11, HAIR = 2e-6;   // (rows for the knob, for the two faces of a break and for the collar; m between the two sides of a line that is not to be seen)
export const EXTRA = KNOB + CUT + LAP;   // (rows more than the recording has. Those there is no use for go between its own, evenly: crowded together anywhere, they would slow the field)

// The knob's outline, [r, y] from where it leaves the rod up to its tip (chosen). Before it touches: round and hot, y from the rod's end; pressed on and settled: y from the foot. It narrows toward that to a waist,
// and widens again to where it sits on it, all in one hollow curve, as hot glass does that is pressed on and drawn back a little. (Both hold as much glass, 7.8 cm3. It used to spread there in a flat collar with a blunt edge, which was seen as a rubber washer.
// The curve meets the foot at forty degrees: an edge that ran out thin was finer than a cell of the glass's field, and through the globe one saw it as a drawn circle)
const ROUND = [[0.0068, -0.0170], [0.0086, -0.0146], [0.0102, -0.0110], [0.0113, -0.0066], [0.0118, -0.0018], [0.0115, 0.0030], [0.0105, 0.0071], [0.0089, 0.0102], [0.0069, 0.0123], [0.0047, 0.0136], [0.0023, 0.0142], [0, 0.0144]];
const STUCK = [[0.0068, -0.0278], [0.0087, -0.0258], [0.0107, -0.0226], [0.0121, -0.0188], [0.0124, -0.0150], [0.0118, -0.0115], [0.0106, -0.0086], [0.0096, -0.0066], [0.0092, -0.0048], [0.0096, -0.0028], [0.0104, -0.0012], [0.0117, 0]];
// The nub's, [r, y] from its tip up to its waist, where the tweezers' points come to lie (y from there): as it was run out, and with the points closed on it: they press their way in, and what they push
// aside stands out past them (chosen: 7 to 8 mm thick, as one is drawn to hold a piece by. It runs in to the waist no more steeply than this: a ray that comes over a steeper shoulder, toward the skin just in front of it, leaps over the edge of the thin neck behind, and a notch stood in that)
const DRAWN = [[0, -0.0060], [0.0013, -0.0058], [0.0024, -0.0052], [0.0031, -0.0042], [0.0035, -0.0030], [0.0036, -0.0018], [0.0036, -0.0008], [0.0036, 0]], HELD = [[0, -0.0064], [0.0015, -0.0062], [0.0028, -0.0055], [0.0036, -0.0044], [0.0038, -0.0032], [0.0036, -0.0020], [0.0032, -0.0010], [0.0028, 0]];
const NOSE = 4, WAIST = 0.0040, TAKEN = 0.0049, ONTO = 0.75;   // (the recorded row where its shoulder begins: the first that turns with the piece, not with the tweezers; how far past the recorded tip its waist is, m)
// Where it is to be cut off it has more rows, closest where it will part (NECK: how far each is on the way from the waist up to the shoulder, PARTS: where it parts; PULLS, m: drawn out so far, it is as thin there as THIN says). Glass that is drawn out of a piece comes from under its skin: the neck is HOTTER than what
// the points hold, until it is cut: then that evens out. The nub is held by cold steel: CHILLS, how much cooler than the nose was its skin and its heart are, s seconds after the points closed on it (C): worked out for a round rod of glass 7 mm thick that steel touches on three tenths of its skin (1500 W/m2 K there, chosen), and that glows. It is felt up the neck as far as heat
// gets in that time (FELT, m). So it goes dull while they hold it, its skin first, and the glass right behind it stays the brightest: there it winds, and there it is cut (HOTTER and what is not called worked out: chosen). What it draws itself round to when it
// has been cut: the end left on the bit ([r, y from the waist]), and the stump: a low mound on the recorded nose (high: how far it stands out in its middle; r: where it is down to a third of that)
const NECK = [0.12, 0.24, 0.33, 0.385, 0.406, 0.415, 0.425, 0.434, 0.460, 0.505, 0.56, 0.63, 0.71, 0.80, 0.89, 1], PARTS = 0.42, PULLS = 0.0172, THIN = 0.64, HOTTER = 110, FELT = 0.0018, CHILLS = s => [178 * s ** 0.37, 182 * (Math.max(s - 1, 0) / 5) ** 1.3], ROUNDS = [[0.0021, 0.0013], [0.0016, 0.0027], [0.0013, 0.0039], [0.0009, 0.0047], [HAIR, 0.0052]], STUMP = { r: 0.0036, high: 0.0022 }, SCAR = { r: 0.0017, cold: 210 };   // (SCAR: where the blades met in the middle of the stump, their steel leaves its skin so much colder, C: a small dull mark; chosen)
// The recording holds the middle of the nose still, a flat disc 8 mm wide, while the piece turns: so the stripes were wound in a ring round it, and ran straight across it, like the spokes of a wheel. But what was held was pinched, down to a thin neck, and a thin neck is wound the most: so from WRUNG.from along the skin in to the
// middle it is turned on, by so much of what the nose has been wound on the whole (share), ever more loosely toward the point (soft, m). All three chosen: from the ring's own steepness they go over to about 60 degrees, and so in to the point
const WRUNG = { from: 0.0098, soft: 0.0014, share: 0.30, by: 40 };   // (by: the row that has hardly been wound at all)
const SKIN = [110, 210], REACH = 0.010, BREAKS = STUCK.at(-1)[0], dished = rim => Math.min(rim * 0.09, 0.0011);   // (how much cooler the knob gets than its heart is, far from that, C: while it hangs free, and settled; how far the rod's end stays from the foot then; the ring it comes off at; how far the joint stands up into the foot in its middle)
// The knob once more, as a thing of its own, when it has been knocked off and the rod takes it along: [r, y] from the middle of its broken face on, y from the rod's end
export const KNOCKED = [...[0, 0.35, 0.7, 1].map(k => [Math.max(k * BREAKS, 0.0001), -REACH - dished(BREAKS) * (1 - k * k)]), ...STUCK.slice(0, -1).reverse().map(([r, y]) => [r, -REACH - y])];

export function createEnds(recording) {
  const { N, M } = recording.meta, J = M + 1, rows = N + EXTRA, S = recording.shape, out = { N: rows, M, ...Object.fromEntries(FIELDS.map(f => [f, new Float32Array((rows + 1) * J)])) };
  let at = 0;
  // a row as it was recorded, or `k` of the way to the next one; moved up by `up`
  const put = (from, i, k = 0, up = 0) => { const a = i * J, b = Math.min(i + 1, N) * J, o = at++ * J; for (const f of FIELDS) for (let j = 0; j < J; j++) out[f][o + j] = from[f][a + j] + (k ? (from[f][b + j] - from[f][a + j]) * k : 0); if (up) for (let j = 0; j < J; j++) out.y[o + j] += up; return o; };
  // a row between row i and the next, t of the way (0 to 1), on the curve that its neighbours make
  const between = (from, i, t) => { const n = at++ * J, q = i * J, u = Math.min(i + 2, N) * J, end = i + 2 > N, W = [-t * (t - 1) * (t - 2) / 6, (t + 1) * (t - 1) * (t - 2) / 2, -(t + 1) * t * (t - 2) / 2, (t + 1) * t * (t - 1) / 6]; for (const f of FIELDS) for (let j = 0; j < J; j++) { const p1 = from[f][q + j], p2 = from[f][q + J + j], p0 = i ? from[f][q - J + j] : f === 'r' || f === 's' ? -p2 : p2, p3 = end ? 2 * p2 - p1 : from[f][u + j]; out[f][n + j] = W[0] * p0 + W[1] * p1 + W[2] * p2 + W[3] * p3; } };
  // rows a to b, with `more` others between them, evenly; but where a blade creases the glass (at row `crease`; none: below 0) there are three to each gap, or the crease would be as blunt as the rows are far apart (not beside a knob, which needs most of them: there it is seen from farther off, and the crowd of them would cost up to a millisecond)
  const run = (from, a, b, more = 0, crease = -9) => { const sharp = i => more >= 15 && Math.abs(i - crease) <= 2 && i >= a && i < b, gaps = Array.from({ length: b - a }, (_, k) => sharp(a + k)).filter(Boolean).length, left = more - 3 * gaps; let done = 0, past = 0; for (let i = a; i <= b; i++) { put(from, i); if (i === b) break; if (sharp(i)) { for (const t of [0.25, 0.5, 0.75]) between(from, i, t); continue; } if (done < left && (done + 0.5) * (b - a - gaps) / left <= past + 0.5) { done++; between(from, i, 0.5); } past++; } if (done !== left) throw new Error(`createEnds: ${more} rows do not go between ${b - a}`); };
  // a row laid straight across, from o to i ([r, y]); its heat goes from the skin's to the core's within the first third, or is as heat(r, y) says
  const lay = ({ o, i, skin, core, heat = null, turn, s, w }) => { const n = at++ * J; for (let j = 0; j < J; j++) { const x = j / M; out.r[n + j] = lerp(o[0], i[0], x); out.y[n + j] = lerp(o[1], i[1], x); out.celsius[n + j] = heat ? heat(out.r[n + j], out.y[n + j]) : lerp(skin, core, soft(x * 3)); out.turn[n + j] = turn; out.s[n + j] = s; out.w[n + j] = typeof w === 'function' ? w(j) : w; } };

  // ---- the collar, n rows: the skin goes on the way it was going, rounds over, and comes down on the steel bluntly, as a bead does
  // (but not so bluntly that its top is flat: through a shoulder that turned that sharply the pipe's end was seen with notches in its sides)
  const collar = (from, n, up, { high, celsius, ...rest }) => {
    refuse('a collar', rest); lapped.value = from.s[N * J]; const e = N * J, b = (N - 2) * J, r0 = from.r[e], y0 = from.y[e], l = Math.hypot(r0 - from.r[b], y0 - from.y[b]) || 1, tr = Math.min((r0 - from.r[b]) / l, 0.2), ty = Math.max((y0 - from.y[b]) / l, 0.3), top = y0 + high * 0.955;
    const P = [[r0, y0], [r0 + tr * high * 0.58, y0 + ty * high * 0.58], [R + (r0 - R) * 0.40, y0 + high * 0.86], [R - 0.0016, top]], bend = t => { const u = 1 - t; return [0, 1].map(c => u ** 3 * P[0][c] + 3 * u * u * t * P[1][c] + 3 * u * t * t * P[2][c] + t ** 3 * P[3][c]); };
    // (on the inside: across the pipe's end, round its corner, and up its side, all of it a millimetre and more within the steel, whose own shape the ray finds: rods.js. Laid on the steel itself, it was met by turns with it, and showed as a second, square end round the first)
    for (let k = 1; k <= n; k++) { const t = k / n, [r, y] = bend(t), i = k === 1 ? [R - 0.0022, y0 + 0.0011] : [R - 0.0016 - (k === n ? 0.0002 : 0), lerp(y0 + 0.0024, top, (k - 2) / (n - 2))], h = soft(t * 1.15);
      lay({ o: [r, y + up], i: [i[0], i[1] + up], skin: lerp(from.celsius[e], celsius, h), core: lerp(from.celsius[e + (M >> 1)], celsius, h), turn: from.turn[e], s: from.s[e] + high * t, w: j => from.w[e + j] }); }
  };

  // ---- the knob, n rows, and the rod's end in it. Its outline goes up the axis to the rod's end, over the edge, down the rod's side, off it, up round the knob to the foot, and back
  // along the joint to the axis, where the piece's own begins
  const knob = (from, n, { away = 0, stuck = 1, off = 0, celsius, ...rest }) => {
    refuse('a knob', rest); if (off && stuck < 1) throw new Error('a knob that is not stuck cannot be knocked off'); const foot = from.y[0] - off, end = foot - lerp(ROUND.at(-1)[1] + away, REACH, stuck), P = ROUND.map(([r, y], k) => [lerp(r, STUCK[k][0], stuck), lerp(end + y, foot + STUCK[k][1], stuck)]);
    // (while it is pressed on, what would go into the foot stops there, and spreads the rest)
    const over = Math.max(P.at(-1)[1] - foot, 0), wide = 1 + Math.min(over / 0.03, 0.12) * (1 - stuck); for (const p of P) p[0] = p[0] > ROD ? (p[0] - ROD) * wide + ROD : p[0];
    let rim = 0; if (stuck > 0 || over > 1e-5) { let c = P.length - 1; while (c > 1 && P[c - 1][1] > foot) c--; const [a, b] = [P[c - 1], P[c]], k = Math.min(Math.max((foot - a[1]) / Math.max(b[1] - a[1], 1e-9), 0), 1); rim = lerp(a[0], b[0], k); P.length = c; P.push([rim, foot]); }
    const along = t => { const x = t * (P.length - 1), k = Math.min(Math.floor(x), P.length - 2); return [0, 1].map(c => lerp(P[k][c], P[k + 1][c], x - k)); };   // (its points lie closest where it bends most)
    const low = P[0][1], top = P.at(-1)[1], e = 1e-4, dish = dished(rim);   // (dish: the joint stands up into the foot in the middle, so that no stretch of it lies along the field's own rows)
    // (up the inside of the steel, a millimetre and a half and more under its skin, as the collar is: the ray finds the rod by its own shape, whose end is worn round: rods.js. Laid on the steel itself, and with a flat end, this was a second end round the first, a hard square one)
    const under = end - 0.0015, inner = ROD - 0.0016, path = [[0, under], [inner * 0.62, under - 0.0008], [inner, under - 0.0036], [inner, lerp(under, low, 0.6)], [inner, low + e], [ROD + e, low]], m = n - path.length - (off ? 4 : 3);
    for (let k = 1; k <= m; k++) path.push(along(k / (m + 1))); const edge = path.length; path.push(rim ? [rim, top] : along(1 - 0.4 / (m + 1)), rim ? [rim - e, top + dish * e / rim] : [e, top], ...(off ? [[e, top + dish]] : []), [HAIR, top + dish + (rim ? HAIR : 0)]);
    // (on the inside its rows end on the axis, in the rod; the last of them just under the piece's own, so that nothing there bends. It is as hot as asked in its heart, the thick of the glass round the rod's end, and cooler the farther from there: the thin waist, which
    // the foot drinks from as well, loses its red first, then the skin, and the thick of it last. How far each way that goes: chosen)
    const heart = end + lerp(0.004, -0.002, stuck), heat = (r, y) => celsius - lerp(...SKIN, stuck) * (1 - Math.exp(-((r / 0.013) ** 2) - ((y - heart) / (y > heart ? lerp(0.012, 0.008, stuck) : 0.010)) ** 2));
    // (how deep in the wall that is, w: below the joint it goes on as it went in the foot above it, down past nought, and the winding is the foot's at the joint's rim: so a ray that takes foot and knob in one long step still finds the thin white that lies between the two. When all of the knob had one
    // depth, just outside the skin, it could step over it, and the middle of the bowl had a hole with a hard edge, with the rod's end in it. A knob that hangs free is clear all through)
    const wall = from.y[M] - from.y[0], joins = rim && !off, tipped = path.at(-1)[1], deep = (r, y) => (joins ? (y - foot - dish * Math.max(1 - r / rim, 0)) / wall : Math.min((y - tipped) / wall, 0) - 0.10); let at_ = 0; if (joins) while (at_ < N && from.r[at_ * J] < rim) at_ += 1;
    path.forEach((o, k) => { const i = [0, k === n - 1 ? from.y[M] - 1e-5 : Math.min(o[1], under - 1e-5 * (k + 1))], q = k === n - 1 ? 0 : at_ * J; lay({ o, i, heat, turn: from.turn[q], s: from.s[q], w: j => deep(lerp(o[0], i[0], j / M), lerp(o[1], i[1], j / M)) }); });
    return { end, rim, dish, off, edge };   // (edge: the row where its skin meets the foot's)
  };

  // ---- the nub, n rows, in the place of the recorded ones before NOSE, which are the glass that the tweezers hold still: up from its tip to its waist, and out along a smooth shoulder to the recorded skin, the
  // way that runs there. Its rows go straight in from the skin to the axis. What lay round it, blue and white, is drawn out over all of it, so that it glows as the piece does. It is as hot as the recorded glass is so deep in: as the held glass, where steel lies
  const nub = (from, n, { drawn = 1, closed = 1, chilled = 0, pulled = null, nipped = 0, cut = null, away = 0, ...rest }) => {
    refuse('a nub', rest); if (pulled === null && (nipped || cut !== null)) throw new Error('a nub is cut off by the neck that it was drawn out to: say how far'); if (pulled !== null && drawn < 1) throw new Error('a nub is pinched out of the nose before it is drawn out farther'); if (away && cut === null) throw new Error('a nub that is not cut off cannot go away');
    const a = NOSE * J, b = a + J, y0 = from.y[0] - WAIST - (pulled ?? 0), P = DRAWN.map(([r, y], k) => [lerp(r, HELD[k][0], closed), y0 + lerp(y, HELD[k][1], closed)]), own = P.length, W = P.at(-1), E = [from.r[a], from.y[a]], waist = { r: W[0], y: W[1] - away, neck: null, skin: [] };
    // (from the waist, or from any other place on the axis's side, to the recorded skin; and the place on that way at a height)
    const l = Math.hypot(E[0] - from.r[b], E[1] - from.y[b]), out_ = (V, t) => { const far = Math.hypot(E[0] - V[0], E[1] - V[1]) * 0.42, B = [V, [V[0], V[1] + far], [E[0] + (E[0] - from.r[b]) / l * far, E[1] + (E[1] - from.y[b]) / l * far], E], u = 1 - t; return [0, 1].map(c => u ** 3 * B[0][c] + 3 * u * u * t * B[1][c] + 3 * u * t * t * B[2][c] + t ** 3 * B[3][c]); }, high = y => { let u = 0, v = 1; for (let i = 0; i < 20; i++) { const m = (u + v) / 2; if (out_(W, m)[1] < y) u = m; else v = m; } return out_(W, u); };
    const long = E[1] - y0, much = Math.min((pulled ?? 0) / PULLS, 1), mid = y0 + PARTS * long;
    if (pulled === null) for (let k = 1; k <= n - own; k++) P.push(out_(W, k / (n - own)));
    else for (const f of NECK) { const [r, y] = high(y0 + f * long); P.push(f === 1 ? [...E] : [r * (1 - THIN * much * Math.exp(-(((y - mid) / (y < mid ? 0.0050 : 0.0064)) ** 2))), y]); }
    const nose = r => { let i = 0; while (i < NOSE - 1 && from.r[(i + 1) * J] < r) i++; const p = i * J, q = p + J; return lerp(from.y[p], from.y[q], (r * r - from.r[p] ** 2) / (from.r[q] ** 2 - from.r[p] ** 2)); };   // (the height of the recorded nose, r from the axis)
    // (before it is all drawn out: that much of the way from the plain nose. What the points take hold of there is TAKEN, m to each side of the middle: more than the nub is wide in the end, for the glass between them is squeezed together, and what is squeezed is what stands out)
    if (drawn < 1) { P.forEach((p, k) => { const r = k < own ? TAKEN * k / (own - 1) : lerp(TAKEN, E[0], (k - own + 1) / (n - own)); p[0] = lerp(r, p[0], drawn); p[1] = lerp(nose(r), p[1], drawn); }); waist.r = P[own - 1][0]; waist.y = P[own - 1][1]; }
    // (on: how far along the skin from the recorded ring, m; wound: how soon the winding ends there: it goes on as steep as it comes. Both of them, and where each row was, from before the blades come: what is drawn on the glass stays where it is on it when they part it)
    const on = [0]; for (let k = n - 1; k > 0; k--) on.unshift(on[0] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1])); const left = from.turn[0] - from.turn[a], steep = Math.abs((from.turn[a] - from.turn[b]) / (from.s[a] - from.s[b])), wound = Math.min(Math.max(Math.abs(left) / Math.max(steep, 1e-6), 0.0004), 0.003), was = P.map(p => p[1]);
    // (out.s: the white rods run in over the waist and on to the nub, and end short of its tip (ONTO, of the way there; chosen): it is the glass from the middle of their crown, drawn out. Without them it looked like a bead that somebody had brought along)
    // (fine: how many times thinner all that lies under its skin is there than on the shoulder. A finger of glass is drawn out of the nose like a cane: as thick as it still is, in that measure every layer in it is thinner. With the colour as deep in it as in the nose, the nub was white to its heart, and looked like porcelain)
    const fine = P.map(([r], k) => lerp(1, Math.max(E[0] / Math.max(r, k < own ? 0.0036 : 1e-4), 1), drawn));
    // The blades press it thin, and it parts: from then on this is two bodies, each closed on the axis, with a line of no width between them that runs up it (as between the halves of a broken neck, below). Both ends draw themselves round and in, as hot glass does: how fast and how far is chosen. The bit goes off with the tweezers
    if (nipped) for (const p of P) p[0] *= 1 - 0.72 * nipped * Math.exp(-(((p[1] - mid) / 0.0011) ** 2));
    const ends = own + 4; if (cut !== null) { const to = [0, 0.09, 0.18, 0.28, 0.39, 0.51, 0.65, 0.82, 1].map(t => (t === 1 ? E : [t * E[0], nose(t * E[0]) - STUMP.high * Math.exp(-((t * E[0] / STUMP.r) ** 2))])), go = (p, q) => { p[0] = lerp(p[0], q[0], cut); p[1] = lerp(p[1], q[1], cut); };
      ROUNDS.forEach(([r, y], k) => go(P[own + k], [r, y0 + y])); to.forEach((q, k) => go(P[ends + 3 + k], q)); for (let k = 0; k <= ends; k++) P[k][1] -= away;
      const low = P[ends][1], top = P[ends + 3][1], e = Math.min((top - low) / 3, 2e-5); for (let k = 0; k < 4; k++) P[ends + k] = [HAIR, [low, low + e, top - e, top][k]]; }
    const top = from.y[M], wall = Math.hypot(E[0] - from.r[a + M], E[1] - from.y[a + M]), heat = (row, d) => { const o = row * J, x = Math.min(d / wall, 1); let j = 0; while (j < M - 1 && from.w[o + j + 1] < x) j++; const w0 = from.w[o + j]; return lerp(from.celsius[o + j], from.celsius[o + j + 1], Math.min(Math.max((x - w0) / Math.max(from.w[o + j + 1] - w0, 1e-9), 0), 1)); };   // (a recorded row's, d under its skin)
    const [skin, heart] = CHILLS(chilled); let low = P[0][1]; P.forEach((o, k) => {
      // (its inner end: square to the skin on the shoulder, straight across below that; the last row's just under the bubble, and none before another's)
      const u = P[Math.min(k + 1, n - 1)], v = P[Math.max(k - 1, 0)], lean = k === n - 1 ? 1e9 : k < own || (cut !== null && k < ends + 4) ? 0 : Math.max((u[0] - v[0]) / Math.max(u[1] - v[1], 1e-9), 0); low = Math.max(low, Math.min(o[1] + o[0] * lean, top - 1e-5 * (n - k)));
      const deep = Math.hypot(o[0], low - o[1]), close = 1 + 1.25 * Math.min(Math.max(Math.log(deep / 0.0036) / 3.1, 0), 1), x = on[k] / on[own - 1], held = cut !== null && k >= ends + 2 ? 0 : Math.exp(-Math.max(was[k] - y0, 0) / FELT), f = (was[k] - y0) / long - PARTS, hotter = much * HOTTER * (cut !== null && k >= ends + 2 ? 1 - cut : 1) * Math.exp(-((f / (f < 0 ? 0.24 : 0.35)) ** 2)), e = at++ * J;
      for (let j = 0; j < J; j++) { const t = (j / M) ** close, d = deep * t; out.r[e + j] = o[0] * (1 - t); out.y[e + j] = lerp(o[1], low, t); out.celsius[e + j] = lerp(heat(NOSE, d), heat(NOSE + 1, d), soft(x * 4)) + hotter - held * lerp(heart, skin, (1 - t) ** 2.5) - (cut !== null && k >= ends + 2 ? SCAR.cold * Math.min(cut * 4, 1) * Math.exp(-((o[0] / SCAR.r) ** 2)) * (1 - t) ** 2 : 0);
        out.turn[e + j] = from.turn[0] - left * Math.exp(-on[k] / wound); out.s[e + j] = lerp(Math.max(from.s[a] - on[k], 0), x <= 1 ? lerp(from.s[a], -0.0010, x) : lerp(-0.0010, -0.0040, Math.min((on[k] - on[own - 1]) / (on[0] - on[own - 1]) / ONTO, 1)), drawn); out.w[e + j] = d / wall * fine[k]; }
      waist.skin.push([o[0], o[1], out.celsius[e + (M >> 1)]]);
    });
    if (pulled !== null) waist.neck = mid; return waist;
  };

  // ---- where the neck breaks: the shape at the last moment before, and the ring that becomes the lip
  const breaks = () => recording.meta.stages.find(s => s.lip)?.from ?? Infinity;
  const broken = recording.once(() => { const now = recording.time, whole = {}, breaks_ = breaks(); recording.at(breaks_ + 1e-4); const s = S.s[N * J]; recording.at(breaks_ - 1e-3); for (const f of FIELDS) whole[f] = S[f].slice(); if (now >= 0) recording.at(now);
    let row = 0; while (row < N - 1 && whole.s[(row + 1) * J] <= s) row++; const k = (s - whole.s[row * J]) / Math.max(whole.s[(row + 1) * J] - whole.s[row * J], 1e-9), of = f => Array.from({ length: J }, (_, j) => lerp(whole[f][row * J + j], whole[f][(row + 1) * J + j], k)), r = of('r'), y = of('y'), up = (row + 1) * J, was = row * J, l = Math.hypot(whole.r[up] - whole.r[was], whole.y[up] - whole.y[was]);
    return { whole, row, k, s, ring: r.map((v, j) => [v, y[j]]), celsius: of('celsius'), w: of('w'), along: [(whole.r[up] - whole.r[was]) / l, (whole.y[up] - whole.y[was]) / l], wide: Math.max(...Array.from({ length: N + 1 }, (_, i) => whole.r[i * J])) }; });
  // the face of the break, t from its outer corner (0) to the hole (1): the crack begins square to the skin, and bends down as it nears the hole, so that the face is one smooth shell (BOW: chosen)
  const BOW = 3, shell = (b, t) => { const [ro, yo] = b.ring[0], [ri, yi] = b.ring[M]; return [lerp(ro, ri, t), yo + (yi - yo) * t ** BOW]; };
  // The two faces of the break, `up` apart. Down the middle of the gap runs a line of no width that joins the two outlines, midway between two columns of the field, where it is not seen
  const faces = (b, up, texel) => {
    const [ro, yo] = b.ring[0], [ri, yi] = b.ring[M], mid = Math.round((ro + ri) / 2 / texel) * texel, x = (ro - mid) / (ro - ri), face = t => shell(b, t), read = (v, t) => { const q = Math.min(t * M, M - 1e-6), i = Math.floor(q); return lerp(v[i], v[i + 1], q - i); };
    // (a face's rows: the ring; then its two edges run in to meet at `mid`, while the nodes between them stand a little past the face, so that what is read right at it is glass)
    const half = side => [0, 0.004, 0.5, 1].map(q => () => { const n = put(b.whole, b.row, b.k, side > 0 ? up : 0); if (!q) return; for (let j = 1; j < M; j++) { const [r, y] = shell(b, j / M); out.r[n + j] = r - side * b.along[0] * 0.0016; out.y[n + j] = y + (side > 0 ? up : 0) - side * b.along[1] * 0.0016; }
      for (const [j, t] of [[0, x * q], [M, 1 - (1 - x) * q]]) { const [r, y] = face(t); out.r[n + j] = r + (q === 1 ? (j ? -HAIR : HAIR) : 0); out.y[n + j] = y + (side > 0 ? up : 0); out.celsius[n + j] = read(b.celsius, t); out.w[n + j] = read(b.w, t); } });
    const line = y => { const n = put(b.whole, b.row, b.k), m = face(x); for (let j = 0; j < J; j++) { out.r[n + j] = m[0] + (j < M ? HAIR : -HAIR); out.y[n + j] = m[1] + y; } }, e = Math.min(up / 3, 2e-5);
    for (const f of half(-1)) f(); line(e); line(up - e); for (const f of half(1).reverse()) f();
  };

  // where the jacks close the neck: along the wall, the narrowest place when they have done; and on a piece that has not got as far as that, for whoever makes it is at it still, under their blades as they stand now. (That place was none, once, and all of the glass was gone from the picture while somebody's own neck was made)
  const neck = () => recording.stages.neck, narrowest = recording.once(() => { let r = 1, groove = 0; recording.peek(neck().to - 1e-3, () => { for (let i = 0; i <= N; i++) if (S.y[i * J] > -0.035 && S.r[i * J] < r) { r = S.r[i * J]; groove = S.s[i * J]; } }); return groove; });
  const narrow = () => { if (neck()) return narrowest(); const y = recording.note.at ?? 0; let i = N; while (i > 1 && S.y[(i - 1) * J] > y) i--; const a = (i - 1) * J, b = i * J; return lerp(S.s[a], S.s[b], Math.min(Math.max((y - S.y[a]) / Math.max(S.y[b] - S.y[a], 1e-9), 0), 1)); };

  const wrung = from => { const all = (from.turn[0] - from.turn[WRUNG.by * J]) * WRUNG.share / Math.log(1 + WRUNG.from / WRUNG.soft); if (Math.abs(all) < 1e-4) return; for (let i = 0; i < at; i++) { const s = out.s[i * J]; if (s < WRUNG.from) { const more = all * Math.log((WRUNG.from + WRUNG.soft) / (Math.max(s, -0.0004) + WRUNG.soft)); for (let j = 0; j < J; j++) out.turn[i * J + j] += more; } } };

  const creased = (from, a, b) => { const s = narrow(); let i = a; while (i < b - 1 && from.s[(i + 1) * J] <= s) i++; return i; };   // (between which rows it is)

  // ---- the free edge in the fire. flowed(): how far the glass at its two corners, outside and inside, can have flowed since the break (m): what surface tension draws along in that time, glass
  // as stiff as it was at each corner's own recorded heat
  const STEP = 0.25, flowing = recording.once(() => { const now = recording.time, L = recording.stages.lip, flows = [[0, 0]]; for (let t = L.from; t < L.to; t += STEP) { recording.at(t); flows.push([0, M].map((j, i) => flows.at(-1)[i] + 0.30 / 2 / studioViscosity(S.celsius[N * J + j]) * STEP)); } if (now >= 0) recording.at(now); return flows; });
  const flowed = () => { const L = recording.stages.lip; if (!L) return [0, 0]; const flows = flowing();
    const x = Math.min(Math.max((recording.time - L.from) / STEP, 0), flows.length - 1.001), i = Math.floor(x); return flows[i].map((v, c) => lerp(v, flows[i + 1][c], x - i)); };
  // its corners drawn round, to arcs of these radii, the outer one's and the inner one's: the outline's own points move on to them, what is inside stays where it is
  const rounded = radii => {
    const n = (at - 1) * J, BACK = 7, P = []; for (let i = BACK; i > 0; i--) P.push(n - i * J); const a = P.length; for (let j = 0; j < J; j++) P.push(n + j); const c = P.length - 1; for (let i = 1; i <= BACK; i++) P.push(n - i * J + M);
    const Q = P.map(k => [out.r[k], out.y[k]]), far = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1]), unit = (u, v) => { const l = far(u, v); return [(v[0] - u[0]) / l, (v[1] - u[1]) / l]; }, wide = far(Q[a], Q[c]);
    for (const [k, skin, to, r] of [[a, -1, c, radii[0]], [c, 1, a, radii[1]]]) {
      // (u, v: from the corner along the skin and along the face; the arc touches both of them T from it, which is half of the face at most; o: its middle; q: from there to the corner)
      const O = Q[k], u = unit(O, Q[k + 2 * skin]), v = unit(O, Q[to]), half = Math.acos(u[0] * v[0] + u[1] * v[1]) / 2, T = Math.min(r / Math.tan(half), wide * 0.499), R1 = T * Math.tan(half), l = Math.hypot(u[0] + v[0], u[1] + v[1]), q = [-(u[0] + v[0]) / l, -(u[1] + v[1]) / l], o = [O[0] - q[0] * R1 / Math.sin(half), O[1] - q[1] * R1 / Math.sin(half)];
      for (const [w, way] of [[skin, u], [-skin, v]]) for (let i = k + (w === skin ? 0 : w); i >= 0 && i < P.length && i !== to; i += w) { const d = far(O, Q[i]); if (d >= T) break; const x = (Math.PI / 2 - half) * d / T * (way[0] * q[1] - way[1] * q[0] > 0 ? -1 : 1), cs = Math.cos(x), sn = Math.sin(x); out.r[P[i]] = o[0] + R1 * (q[0] * cs - q[1] * sn); out.y[P[i]] = o[1] + R1 * (q[0] * sn + q[1] * cs); }
    }
  };
  // A lip that the fire has drawn round bends evenly. In a recording its two marks, where the rows end on either skin and the line across the edge begins, come out a little flatter than what lies beside them: by two or three hundredths of a millimetre, that no one would find in the outline. But a lip is a strong lens, and the lines
  // in the glass that one sees through it went to and fro just inside the rim, in steps. So each place of its outline goes to the mean of what lies round it (a bell, EVENS as wide as the lip is thick; much: or less), and what such a mean takes off a round edge is put back (that is as much as a second one takes off); from the marks on along either skin less and less, and nothing past PAST such bells (both chosen)
  const EVENS = 0.17, PAST = 5, evened = (much = 1e9) => {
    const e = (at - 1) * J, far = (a, b) => Math.hypot(out.r[a] - out.r[b], out.y[a] - out.y[b]), wide = Math.min(EVENS * far(e, e + M), much), back = j => { const K = []; for (let k = e + j, l = 0; k >= 2 * J && l < (PAST + 4) * wide;) { l += far(k, k - J); k -= J; K.push(k); } return K; }, before = back(0).reverse(), on = [...before, ...Array.from({ length: J }, (_, j) => e + j), ...back(M)], a = before.length, b = a + M, L = [0]; for (let i = 1; i < on.length; i++) L.push(L[i - 1] + far(on[i], on[i - 1]));
    const mean = P => P.map((_, i) => { let w = 0, r = 0, y = 0; for (let k = 1; k < P.length; k++) { if (L[k - 1] - L[i] > 4 * wide || L[i] - L[k] > 4 * wide) continue; const l = L[k] - L[k - 1], n = Math.ceil(l / wide * 2); for (let q = 0; q < n; q++) { const t = (q + 0.5) / n, g = Math.exp(-(((lerp(L[k - 1], L[k], t) - L[i]) / wide) ** 2) / 2) * l / n; w += g; r += g * lerp(P[k - 1][0], P[k][0], t); y += g * lerp(P[k - 1][1], P[k][1], t); } } return [r / w, y / w]; });
    const P = on.map(k => [out.r[k], out.y[k]]), one = mean(P), two = mean(one); on.forEach((k, i) => { const goes = soft(1 - Math.max(L[a] - L[i], L[i] - L[b], 0) / (PAST * wide)); out.r[k] += goes * (2 * one[i][0] - two[i][0] - P[i][0]); out.y[k] += goes * (2 * one[i][1] - two[i][1] - P[i][1]); });
  };
  // a ring that steel has touched (rows 0 to at - 1): the most of it on the skin it lies on, a part of it right through the wall (that part, and the shape of the dent: chosen)
  const EDGE = 0.0003, touch = ({ s = null, groove: jaw = false, back = 0, wide = 0.0015, inside = false, cold = 0, press = 0, on = 1, ...rest }) => {
    refuse('touched glass', rest); if (!on) return; if (jaw) s = narrow(); const own = inside ? M : 0, last = at - 1, was = f => Float32Array.from({ length: at }, (_, i) => out[f][i * J + own]), r = was('r'), y = was('y'); let far = -back;
    if (jaw) { far = 0; let i = last; while (i > 0 && out.s[(i - 1) * J + own] >= s) i--; for (let k = last; k > i; k--) far -= Math.hypot(r[k] - r[k - 1], y[k] - y[k - 1]); const a = out.s[(i - 1) * J + own], b = out.s[i * J + own]; far -= Math.hypot(r[i] - r[i - 1], y[i] - y[i - 1]) * (b - s) / Math.max(b - a, 1e-9); }   // (from here on far is how far each row is from the crease, along the skin as it lies now)
    for (let i = last; i >= 0; i--) { if (i < last) far += Math.hypot(r[i + 1] - r[i], y[i + 1] - y[i]); const x = (jaw ? Math.exp((EDGE - Math.hypot(far, EDGE)) / wide) : Math.exp(-(((s === null ? far : out.s[i * J + own] - s) / wide) ** 2))) * on; if (x < 0.004) continue;
      const a = Math.max(i - 1, 0), b = Math.min(i + 1, last), l = Math.hypot(r[b] - r[a], y[b] - y[a]) || 1, push = (inside ? 1 : -1) * press * x; for (let j = 0; j < J; j++) { const k = (1 - Math.abs(j - own) / M) ** 2 * 0.65 + 0.35, n = i * J + j; out.celsius[n] -= cold * x * k; out.r[n] += push * k * (y[b] - y[a]) / l; out.y[n] -= push * k * (r[b] - r[a]) / l; } }
  };
  // The shoulder on the pipe's side of the jacks' groove. In the recording a round bar presses the neck in, thicker than a blade, and where its side meets glass that is too stiff by then to move it leaves a right angle; beside a
  // blade that is rocked in, the glass swells round. So the corner is drawn round, by about ROUNDED (m; chosen), from a few millimetres past the narrowest place on. first: the row that is; on: how much of it, as far as the groove has been made
  const ROUNDED = 0.0026, shoulder = (first, on) => {
    const n = at - first, P = Array.from({ length: n }, (_, i) => [out.r[(first + i) * J], out.y[(first + i) * J]]), L = [0]; for (let i = 1; i < n; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    for (let i = 0; i < n; i++) { const much = on * soft((L[i] - 0.0030) / 0.0030) * soft((L[n - 1] - L[i]) / 0.0080); if (much <= 0) continue; let a = 0, r = 0, y = 0;
      for (let k = 0; k < n; k++) { const d = (L[k] - L[i]) / ROUNDED; if (Math.abs(d) > 3) continue; const g = Math.exp(-d * d / 2) * (L[Math.min(k + 1, n - 1)] - L[Math.max(k - 1, 0)]); a += g; r += g * P[k][0]; y += g * P[k][1]; }
      for (let j = 0; j < J; j++) { const k = much * (1 - j / M) ** 1.5, q = (first + i) * J + j; out.r[q] += (r / a - P[i][0]) * k; out.y[q] += (y / a - P[i][1]) * k; } }
  };
  const api = {
    shape: out, held: true, joined: null, thin: 0.002, rod: null, nub: null, stub: false, bounds: null,
    // where the knob sits on the foot, or sat
    joint: () => ({ r: BREAKS, y: S.y[0], dish: dished(BREAKS) }),
    // the jacks' mark: { s, on: how far it has been made (0 to 1) }
    get groove() { const at = neck(); return { s: narrow(), on: at ? soft((recording.time - at.from - 1) / (at.to - at.from - 2)) : 0 }; },
    get cut() { const { whole, row, s, ring, along } = broken(), skin = []; for (let i = Math.max(row - 24, 0); i <= Math.min(row + 25, N); i++) { if (i === row + 1) skin.push([...ring[0], 0]); skin.push([whole.r[i * J], whole.y[i * J], 0]); }
      const m = skin.findIndex(p => p[0] === ring[0][0] && p[1] === ring[0][1]); for (const w of [1, -1]) for (let k = m + w; k >= 0 && k < skin.length; k += w) skin[k][2] = skin[k - w][2] + w * Math.hypot(skin[k][0] - skin[k - w][0], skin[k][1] - skin[k - w][1]);
      return { s, at: breaks(), ring, along, skin, face: t => shell(broken(), t) }; },
    // margin, res: the field's (m past the glass; texels), to know where its columns fall
    dress({ collar: lap, knob: bit = null, nub: finger = null, parted = null, touched = null, sharp = false, round = 0, ...rest } = {}, { margin = 0.006, res = [640, 640] } = {}) {
      refuse('createEnds: dress', rest); const { away: up = 0, gone = false, ...odd } = parted ?? {}; refuse('a parted neck', odd);
      const b = parted ? broken() : null, two = b && !gone, from = b ? b.whole : S, last = b ? b.row : N; if (lap === undefined) lap = COLLAR; if (!(two || (!b && recording.held))) lap = null;
      if (finger && (bit || b)) throw new Error('a nub is drawn out of a whole piece with no rod on it');
      const below = finger && 'pulled' in finger ? HELD.length + NECK.length : bit || finger ? KNOB : 0, above = lap ? LAP : 0, first = finger ? NOSE : 0, spare = rows + 1 - below - above - (two ? CUT : 0) - (b && !two ? b.row + 2 : N + 1) + first;
      at = 0; let past = null; const joint = bit ? knob(from, below, bit) : null; api.nub = finger ? nub(from, below, finger) : null; run(from, first, last, spare, touched?.groove ? creased(from, first, last) : -9); if (b && !two) { const n = put(from, b.row, b.k); for (let j = 0; j < J; j++) [out.r[n + j], out.y[n + j]] = shell(b, j / M); }
      // (under the joint the foot's glass gives way to the knob's)
      if (joint?.rim && !joint.off) for (let i = below; i < at; i++) { const n = i * J, r = out.r[n]; if (r >= joint.rim) break; const y0 = out.y[n], deep = out.y[n + M] - y0, lift = from.y[0] + joint.dish * (1 - r / joint.rim) - y0; for (let j = 0; j < M; j++) out.y[n + j] += lift * (1 - (out.y[n + j] - y0) / deep); }
      // (and there is no skin between the two: from the knob's edge it goes on as the foot's, from the first row that lies past it)
      api.joined = null; if (joint?.rim && !joint.off) { let i = below; while (i < at - 1 && out.r[i * J] < joint.rim + 3e-4) i++; api.joined = [joint.edge, i]; }
      if (round && (b || lap)) throw new Error('only a free edge in the fire is drawn round'); const arcs = round ? flowed().map(v => v * round) : null, held = above > 0 || !!b || sharp || (!!arcs && arcs[0] < 0.0006); if (arcs) rounded(arcs); if (!held) evened(arcs ? 0.3 * arcs[0] : undefined);   // (held: its edge has corners; while they are drawn round, no more is evened than they are)
      if (two) { let low = Infinity; for (let i = 0; i < at; i++) low = Math.min(low, out.y[i * J]); const high = from.y[N * J] + (lap ? lap.high * 0.99 : 0) + up; faces(b, up, Math.max((high - low + 2 * margin) / res[1], (b.wide + margin) / res[0])); past = at; for (let i = b.row + 1; i <= N; i++) put(from, i, 0, up); }
      if (touched) touch(touched); if (above) collar(from, above, up, lap);
      if (above && neck() && api.groove.on > 0) { if (past === null) { past = below; while (past < at - 1 && out.s[past * J] < narrow()) past++; } shoulder(past, api.groove.on); }
      if (at !== rows + 1) throw new Error(`createEnds: ${at} rows laid, ${rows + 1} wanted`); wrung(from);
      let thin = Infinity, y0 = Infinity, y1 = -Infinity, wide = 0; for (let i = 0; i <= last; i++) { const a = i * J, c = a + M; thin = Math.min(thin, Math.hypot(from.r[a] - from.r[c], from.y[a] - from.y[c])); y0 = Math.min(y0, from.y[a]); y1 = Math.max(y1, from.y[a]); wide = Math.max(wide, from.r[a]); }
      api.held = held; api.thin = thin; api.rod = joint?.end ?? null; api.stub = !!two; api.bounds = { r: wide, y0, y1 }; return api;
    },
  };
  return api;
}
