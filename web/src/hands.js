// How hands move things: the pipe, the tools, the camera. Nobody is seen in the film, but what is seen should move as if somebody held it: a pipe goes in pushes and not like a motor, a tool waits, comes on in two parts and leaves at once, and a camera is a little late and
// never quite still. Measured in footage of glassblowers at work and in motion capture of one (how, and what of it is less sure: the study beside the film's plans; M: measured there, P: published, E: estimated; the rest is chosen).
// No Math.random: the same seed gives the same movement every time. Times in seconds, turns in whole ones, lengths in the unit that is stated. What moves for a while is worked out once, in steps of 1/240 s, and read smoothly from that.

// ---- chance, the same every time
export const hash = (seed, k = 0) => { let h = Math.imul((seed | 0) ^ 0x2545f491, 0x9e3779b1) ^ Math.imul((k | 0) + 0x6d2b79f5, 0x85ebca6b); h ^= h >>> 15; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 13; h = Math.imul(h, 0x27d4eb2f); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
// about normal: mean 0, sd 1, never beyond 2
export const chance = (seed, k = 0) => { const p = Math.min(Math.max(hash(seed, k), 0.025), 0.975); return (p ** 0.135 - (1 - p) ** 0.135) / 0.1975; };
// a value out of a measured spread, told by its 10, 50 and 90 % points
export const spread = (seed, k, [lo, mid, hi]) => { const z = chance(seed, k) / 1.2816; return mid * (z < 0 ? (lo / mid) ** -z : (hi / mid) ** z); };
// a smooth wandering curve: mean 0, sd 1, that changes its mind about every `every` seconds (cubic B-spline through chance values: no corners, no fixed period)
export function waver(t, seed, every) { const x = t / every, i = Math.floor(x), u = x - i, v = 1 - u, g = j => chance(seed, j); return (v * v * v * g(i - 1) + (3 * u * u * u - 6 * u * u + 4) * g(i) + (3 * v * v * v - 6 * v * v + 4) * g(i + 1) + u * u * u * g(i + 2)) / 6 / 0.66; }

// how far something that is held is from where it is meant to be, m, in its k-th way: it wanders, the most of it in about a second (by the fire the hand's end of a pipe moved by half a millimetre in a calm spell, by three times that as a rule [M]; the glass is as far from the hand again; chosen: between the two)
export const sways = (t, seed = 1, much = 1) => k => much * (0.0011 * waver(t, 31 * seed + k, 1.10) + 0.00035 * waver(t, 31 * seed + k + 11, 0.42));

// ---- from a speed to a place. rate(t): the speed; gives f(t): the place, with f.rate(t). soft: the speed smoothed over so many seconds
export function laid(rate, secs, { soft = 0, step = 1 / 240 } = {}) {
  const n = Math.max(2, Math.ceil(secs / step) + 1), h = secs / (n - 1); let V = Float64Array.from({ length: n }, (_, i) => rate(i * h)); const S = new Float64Array(n), r = Math.round(soft / h / 2);
  if (r > 0) for (let pass = 0; pass < 2; pass++) { const W = new Float64Array(n); for (let i = 0; i < n; i++) { let q = 0; for (let j = -r; j <= r; j++) q += V[Math.min(Math.max(i + j, 0), n - 1)]; W[i] = q / (2 * r + 1); } V = W; }
  for (let i = 1; i < n; i++) S[i] = S[i - 1] + h * (V[i - 1] + V[i]) / 2;
  const f = t => { if (t <= 0) return 0; if (t >= secs) return S[n - 1]; const q = t / h, i = Math.min(Math.floor(q), n - 2), u = q - i, v = 1 - u; return S[i] * (1 + 2 * u) * v * v + V[i] * h * u * v * v + S[i + 1] * u * u * (3 - 2 * u) - V[i + 1] * h * u * u * v; };
  f.rate = t => { const q = Math.min(Math.max(t / h, 0), n - 1), i = Math.min(Math.floor(q), n - 2); return V[i] + (V[i + 1] - V[i]) * (q - i); }; f.secs = secs; f.end = S[n - 1]; return f;
}
// one movement from 0 to 1 in the time 0 to 1. The speed goes as u^a (1 - u)^b: a = b = 2 is the textbook minimum-jerk curve [P]; a small a and a large b: off at once and long in arriving
const made = new Map();
export function reach(u, [a, b] = [2, 2]) { const k = a + ',' + b; let f = made.get(k); if (!f) { const g = laid(x => x ** a * (1 - x) ** b, 1, { step: 1 / 600 }); f = x => g(x) / g.end; made.set(k, f); } return f(Math.min(Math.max(u, 0), 1)); }
export const HOW = {
  far: [1.75, 2.8],      // a free reach of 20 to 90 cm: fastest at 0.38 of the time [M, 85 reaches, fits to 0.2 % of the way]
  main: [1.8, 3.6],      // the first part of coming on to the glass, see arrive() [M]
  leave: [1.2, 2.4],     // leaving it: fastest at 0.33 of the time [between the two measured: 0.20 and 0.38]
  land: [0.4, 2.8],      // the pipe let down on the rail: fastest at 0.13 of the time [M, 2.9 %]
  lower: [1.15, 2.8],    // its back end let down after that [M, 3.3 %]
  draw: [1.0, 3.8],      // drawn back out of the fire along its own line [M, 1.3 %]
  steel: [0.6, 0.35],    // one roll across the steel table, for keys [the four strokes measured: fits to 5 % of the way, the film's easing to 8 %]
  sweep: [1.6, 0.4],     // swung away from the fire: slow to begin, fastest at 0.8 of the time [M by eye, 1.4 %]
  even: [2, 2],          // [P]
};
// coming on to the glass: one movement that stops a twentieth short, and a second small one that closes the gap and begins before the first has ended [M, shears: fits to 0.5 mm in 178; the two parts are what the laboratories find too, P]
export const arrive = (u, short = 0.05) => (1 - short) * reach(u / 0.93, HOW.main) + short * reach((u - 0.70) / 0.30, HOW.even);
// a place told by keys [[t, v], [t, v, how], ...] as in the film's own track(), but each part with its own way of moving (v: a number, or a list of them)
export const moved = keys => t => { let i = 0; while (i < keys.length - 1 && keys[i + 1][0] <= t) i++; const [t0, a] = keys[i], [t1, b, how] = keys[Math.min(i + 1, keys.length - 1)]; if (t1 <= t0 || t <= t0) return a; const u = (t - t0) / (t1 - t0), k = typeof how === 'function' ? how(u) : reach(u, how ?? HOW.far); return Array.isArray(a) ? a.map((v, c) => v + (b[c] - v) * k) : a + (b - a) * k; };
// to and fro over the steel, by the seconds since it began: strokes([[secs, to], ...], from). Each is fast at once and fastest near its end, and it goes round again without a rest [M]; soft: over so many seconds, longer than makers take, for the pictures' sake (chosen)
export const strokes = (list, from, soft = 0.24) => { const T = [0], Z = [from]; for (const [secs, to] of list) { T.push(T.at(-1) + secs); Z.push(to); } const go = laid(t => { let i = 0; while (i < list.length - 1 && T[i + 1] <= t) i++; const u = Math.min(Math.max((t - T[i]) / list[i][0], 0.01), 0.99); return (Z[i + 1] - Z[i]) / list[i][0] * (reach(u + 0.01, HOW.steel) - reach(u - 0.01, HOW.steel)) / 0.02; }, T.at(-1), { soft }); return t => from + go(t); };

// ---- turning the pipe
// LET RUN DOWN BY HAND: a palm that closes on the turning pipe now and again, and takes some of its speed each time; between two grips it runs on as it is. How far it goes, for a pipe that turned once a second: f(t), and f.rate(t) how fast it still is, 1 to 0. GRIPS: [when, for how long (s), what share of its speed it takes]; chosen
const GRIPS = [[0.10, 0.24, 0.17], [0.50, 0.22, 0.25], [0.88, 0.28, 0.30], [1.36, 0.22, 0.36], [1.74, 0.28, 0.40], [2.24, 0.24, 0.52], [2.70, 0.55, 1]];
export const braked = laid(t => GRIPS.reduce((v, [at, secs, takes]) => { const u = Math.min(Math.max((t - at) / secs, 0), 1); return v * (1 - takes * u * u * (3 - 2 * u)); }, Math.exp(-0.05 * t)), 3.4);
// TURNED WITH THE JACKS ON THE GLASS: pushes, about two a second, a third of a turn each, and nearly still between some of them; one to five one way, then back. rpm: the mean [M 44]. oneWay: never back (then the pushes only grow and shrink)
export function jacksRoll({ secs, seed = 1, rpm = 44, oneWay = false }) {
  const P = [], k0 = rpm / 44; let t = 0.02, dir = 1, left = 1 + Math.floor(4.99 * hash(seed, 3)); for (let k = 0; t < secs + 1; k++) { const gap = spread(seed, 7 * k + 10, [0.29, 0.46, 0.66]), w = 1.35 * gap; P.push([t + w / 2, w, dir * k0 * spread(seed, 7 * k + 11, [42, 76, 118]) / 60]); t += gap; const rest = hash(seed, 7 * k + 12); if (--left <= 0) { left = 1 + Math.floor(4.99 * hash(seed, 7 * k + 13)); if (!oneWay) dir = -dir; t += 0.10 + (rest < 0.35 ? 0.35 : 0); } else if (rest < 0.16) t += 0.25 + 0.3 * hash(seed, 7 * k + 14); }
  return laid(x => { let v = 0; for (const [c, w, p] of P) { const d = Math.abs(x - c); if (d < w / 2) v += p * Math.cos(Math.PI * d / w) ** 2; } const creeps = waver(x, seed + 5, 0.3); return oneWay ? 0.91 * v + k0 * 0.07 * (1 + 0.6 * creeps) : v + k0 * 0.07 * creeps; }, secs, { soft: 0.05 });   // (and between the pushes it creeps a few turns a minute: never quite still)
}
// IN THE FIRE: never still for long, slower and faster once a second (each time the front hand takes hold again), 40 to 80 round a mean of 60 [M]; after 4 to 5 turns it goes the other way, through nothing in half a second.
export function fireTurn({ secs, seed = 1, rpm = 60, swing = 0.33, back = 4.6 }) {
  const least = v => (v > 0.4 ? v : 0.10 + 0.30 * Math.exp((v - 0.4) / 0.30)), D = [-0.6]; while (D.at(-1) < secs + 2) D.push(D.at(-1) + spread(seed, D.length, [0.72, 1.10, 1.45])); const depth = j => swing * spread(seed, 500 + j, [0.5, 1, 2.1]);
  const beat = t => { let j = 0; while (D[j + 1] <= t) j++; const u = (t - D[j]) / (D[j + 1] - D[j]), a = depth(j) + (depth(j + 1) - depth(j)) * u; return a * -(Math.cos(2 * Math.PI * u) + 0.22 * Math.cos(4 * Math.PI * u)); };
  const R = []; if (back) { let t = 0; for (let j = 0; t < secs + 2; j++) { t += back * Math.exp(0.08 * chance(seed, 700 + j)) / (rpm / 60); R.push([t, hash(seed, 720 + j) < 0.5 ? 0.18 : 0]); t += 0.3; } }
  const way = t => { let d = 1; for (const [c, rest] of R) { const x = (Math.abs(t - c) - rest / 2) / 0.28, s = x <= 0 ? 0 : Math.sin(Math.PI / 2 * Math.min(1, x)); if (t < c) return d * s; if (t < c + 1) return -d * s; d = -d; } return d; };
  return laid(t => rpm / 60 * way(t) * least(1 + beat(t) + 0.05 * waver(t, seed + 77, 0.16)), secs, { soft: 0.05 });
}
// BOTH HANDS IN TURN, at the pot and on the way: a push of the right hand, a push of the left, 2.1 pairs a second at the first gather, 1.4 at the second [M, motion capture]. How much of that the pipe shows is [E].
export function pairTurn({ secs, seed = 1, rpm = 30, every = 0.47, differs = 0.07 }) {
  const P = []; let t = -every; for (let k = 0; t < secs + every; k++) { const T = every * Math.exp(differs * chance(seed, 4 * k)); P.push([t + 0.25 * T, 0.78 * T, 0.6 * Math.exp(0.2 * chance(seed, 4 * k + 1)) / (0.39 * T)], [t + 0.75 * T, 0.78 * T, 0.4 * Math.exp(0.2 * chance(seed, 4 * k + 2)) / (0.39 * T)]); t += T; }
  return laid(x => { let v = 0; for (const [c, w, p] of P) { const d = Math.abs(x - c); if (d < w / 2) v += p * Math.cos(Math.PI * d / w) ** 2; } return v * rpm / 60 * every; }, secs, { soft: 0.03 });
}
// THE FILM'S OWN TURNING, MADE UNEVEN AS HANDS MAKE IT: handTime(secs, how, seed) gives a clock h(t) that runs from 0 to secs, now slower, now faster. Turn the pipe by plan(h(t)) in place of plan(t). keep: times at which it must be right. Before 0 and after secs it is t itself.
//    how: 'fire' | 'jacks' | 'bench' | 'pair'; much: 1 as measured, 0 not at all
export function handTime(secs, how = 'fire', seed = 1, { keep = [], much = 1 } = {}) {
  const one = { fire: () => fireTurn({ secs, seed, rpm: 60, back: 0 }), jacks: () => jacksRoll({ secs, seed, oneWay: true }), pair: () => pairTurn({ secs, seed, rpm: 60 }), bench: () => laid(t => Math.max(0.4, 1 + 0.15 * waver(t, seed, 0.30)), secs) }[how]();
  const K = [0, ...keep.filter(t => t > 0 && t < secs).sort((a, b) => a - b), secs], mid = K.slice(1).map((t, i) => (t + K[i]) / 2), g = K.slice(1).map((t, i) => (t - K[i]) / Math.max(one(t) - one(K[i]), 1e-3));
  const even = t => { let i = 0; while (i < mid.length - 1 && mid[i + 1] <= t) i++; const j = Math.min(i + 1, mid.length - 1); return t <= mid[0] ? g[0] : g[i] + (g[j] - g[i]) * Math.min(1, (t - mid[i]) / Math.max(mid[j] - mid[i], 1e-3)); };
  const raw = laid(t => Math.max(0.08, 1 + much * (one.rate(t) * even(t) - 1)), secs), off = K.map(t => t - raw(t)); // what is still wrong at the kept times is made good bit by bit in between
  return t => { if (t <= 0 || t >= secs) return t; let i = 0; while (i < K.length - 2 && K[i + 1] <= t) i++; return raw(t) + off[i] + (off[i + 1] - off[i]) * reach((t - K[i]) / (K[i + 1] - K[i])); };
}

// ---- where the pipe is
// steps: up and down of what is carried, mm ([M] one step in 0.70 s, hips 31 mm, hands 70 to 95 mm from lowest to highest; steps differ by a tenth [C])
export const steps = (t, seed = 1, mm = 31, every = 0.70) => { const k = Math.floor(t / every), a = j => 1 + 0.10 * chance(seed, j), u = t / every - k; return mm / 2 * (a(k) + (a(k + 1) - a(k)) * u) * -Math.cos(2 * Math.PI * (u + 0.03 * waver(t, seed + 5, every))); };

// ---- a tool that knocks
// how high it is over the pipe, mm, t seconds after the first of a row of knocks (T: when each is, and how hard, 0 to 1; [M] 0.14 to 0.20 s from one to the next, the hardest three times the softest): up and back again between two taps ([E] 30 to 40 mm), on it for an instant
// (RESTS: how long it is on it, s: longer than a tool is, or the tap falls between two pictures and seems to have touched nothing; chosen)
const RESTS = 0.036;
export function knockLift(t, T, mm = 35) {
  if (T.some(k => Math.abs(t - k.t) <= RESTS / 2)) return 0;
  if (t < T[0].t) { const s = t - T[0].t + RESTS / 2; return mm * 1.15 * reach((s + 0.45) / 0.30, HOW.even) * (1 - Math.min(1, Math.max(0, (s + 0.09) / 0.09)) ** 2); }
  let i = 0; while (i < T.length - 1 && T[i + 1].t <= t) i++; const u = t - T[i].t - RESTS / 2, d = i < T.length - 1 ? T[i + 1].t - T[i].t - RESTS : Infinity; if (d === Infinity) return mm * 2.2 * reach(u / 0.5, HOW.leave);
  const h = mm * (d > 0.4 ? 1.1 : 0.6 + 0.5 * T[i + 1].hard), up = Math.min(0.55 * d, 0.16), down = Math.min(0.45 * d, 0.09); return u < up ? h * Math.sin(Math.PI / 2 * u / up) : u > d - down ? h * (1 - ((u - d + down) / down) ** 2) : h;
}

// what is held gives when something touches it, and swings back: how far it is out, t seconds after it was struck (by: how far it would go; every: s for once to and fro; lasts: s until a third of it is left; a pipe of a kilogram and a half with glass at its end, in two hands: chosen)
export const jolt = (t, by, every = 0.16, lasts = 0.13) => (t <= 0 ? 0 : by * Math.exp(-t / lasts) * Math.sin(2 * Math.PI * t / every));

// ---- the camera in somebody's hands
// sway, % of the picture's height, [across, up-down]. much: 1 = the calmest fifth of a hand-held film [M]; 0.35: a telephone held still before the work [M]; 3.5: the usual state of that film [M] and too much for this one
export const cameraSway = (t, seed = 1, much = 1) => [0, 1].map(c => much * [[1.0, 1.291], [0.25, 0.363], [0.12, 0.098], [0.06, 0.074]].reduce((s, [every, pc], j) => s + pc * waver(t, seed * 17 + j + 50 * c, every), 0));
// follows a target (a function of time, a number or a list of them) as a person does: late, a little too far, back again. late: s behind something that moves evenly [M 0.6 to 0.9]; over: goes too far by this share of the way [M: half of 77 moves by 0.10 or more]. before: it has been following for so many seconds when t = 0 (target is read from -before on), so a shot begins in full motion
export function cameraFollow(target, secs, { late = 0.6, over = 0.08, before = 0 } = {}) {
  const l = Math.log(1 / Math.max(over, 1e-4)), z = l / Math.hypot(Math.PI, l), w = 2 * z / late, step = 1 / 240, n = Math.ceil((secs + before) / step) + 2, read = t => { const v = target(Math.min(Math.max(t, -before), secs)); return Array.isArray(v) ? v : [v]; }, one = !Array.isArray(target(0)), m = read(0).length, X = Array.from({ length: m }, () => new Float64Array(n)), V = X.map(() => new Float64Array(n)); let x = read(-before), v = x.map(() => 0);
  for (let i = 0; i < n; i++) { for (let c = 0; c < m; c++) { X[c][i] = x[c]; V[c][i] = v[c]; } const g = read((i + 0.5) * step - before); for (let c = 0; c < m; c++) { v[c] += step * (w * w * (g[c] - x[c]) - 2 * z * w * v[c]); x[c] += step * v[c]; } }
  return t => { const q = Math.min(Math.max((t + before) / step, 0), n - 2), i = Math.floor(q), u = q - i, a = 1 - u, o = X.map((P, c) => P[i] * (1 + 2 * u) * a * a + V[c][i] * step * u * a * a + P[i + 1] * u * u * (3 - 2 * u) - V[c][i + 1] * step * u * u * a); return one ? o[0] : o; };
}
