// What touches the glass, as the solver wants it (daedala/solvers/hotglass): holds and tools, each worked out from a few lengths.
// In the solver's own frame: y along the pipe, whose end is y = 0; the glass hangs below it.
export const RPM = Math.PI / 30, PIPE = 0.0125, BORE = 0.007;
export const lerp = (a, b, t) => a + (b - a) * Math.min(Math.max(t, 0), 1), ease = t => { t = Math.min(Math.max(t, 0), 1); return t * t * (3 - 2 * t); };
// pressed together or pushed apart in several goes, as hands do it, and not in one glide: how far it has got (0 to 1) when the share k of the time has gone. goes: [by when, how far]; in the first three fifths of each it moves, and then the grip gives way again a little before the next (gives: by what share of the
// whole way). Beside footage of makers at work, who press, let go a little and press again about once a second; all chosen
export const inGoes = (goes, gives = 0.02) => k => { let from = 0, at = 0; for (const [i, [by, to]] of goes.entries()) { if (k < by) { const u = (k - from) / (by - from), over = i < goes.length - 1 ? gives : 0; return u < 0.6 ? lerp(at, to + over, ease(u / 0.6)) : lerp(to + over, to, ease((u - 0.6) / 0.4)); } from = by; at = to; } return at; };

// ---------------------------------------------------------------- the glass as it leaves the pot (chosen: 1.3 kg on a 25 mm pipe)
const smooth = (P, per) => { const o = [], at = i => (i < 0 ? [-P[-i][0], P[-i][1]] : i >= P.length ? P.at(-1).map((v, k) => 2 * v - P.at(-2)[k]) : P[i]); for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < per; k++) { const t = k / per, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; o.push([0, 1].map(q => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3))); } o.push(P.at(-1)); o[0][0] = 0; return o; };
export const GATHER = smooth([[0, -0.128], [0.0125, -0.1268], [0.0265, -0.120], [0.0372, -0.1065], [0.0418, -0.086], [0.0416, -0.063], [0.0384, -0.042], [0.0332, -0.024], [0.0284, -0.0095], [0.0246, 0]], 12);
// How hot it is then (chosen, C): what the pot has just given is nearly as hot as the melt; the first gather, under it round the bubble, had cooled while
// it was carried and blown; and by the pipe, which drinks the heat, it is cooler again
export const gathered = ({ y, w }) => { const up = ease((y + 0.052) / 0.052); return lerp(1095, 985, Math.max((w - 0.35) / 0.65, 0) ** 1.4) - up * lerp(205, 165, w); };
// the small puff of air already in it, `deep` below the pipe's end: longer than it is wide, as a puff that is capped with a thumb grows into the hottest glass, ahead of it (chosen. As round as it was at first, 18 mm wide and 25 long, the breath that followed spread it
// into a flat lens, and seen from the side through the clear glass it was a glowing coin)
export const puff = (R = 0.0105, deep = 0.034) => { const P = [], n = 80; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI; if (a <= Math.PI / 2) P.push([R * Math.sin(a), -deep + R * (1 - Math.cos(a))]); else { const k = a / (Math.PI / 2) - 1, s = k * k * (3 - 2 * k); P.push([R + (BORE - R) * s, (R - deep) * (1 - k)]); } } P[0][0] = 0; return P; };

// ---------------------------------------------------------------- holding it
export const pipe = rpm => ({ where: ({ end }) => end, u: 0, v: 0, turning: rpm * RPM, celsius: 680, conduct: 600 });
export const punty = (rpm, wide = 0.011) => ({ where: ({ j, r, s }) => j === 0 && r < wide && s < wide * 1.6, u: 0, v: 0, turning: rpm * RPM, celsius: 620, conduct: 500 });
// tweezers on the very tip, as much of it as their points can hold: v, how fast they draw it out
export const pinch = v => ({ where: ({ j, s }) => j === 0 && s < 0.0045, u: 0, v, turning: 0, celsius: 300, conduct: 400 });

// ---------------------------------------------------------------- shaping it
// a plate rolled against the glass at every lean: whatever is outside the outline is pressed in. P: [r, y] from the tip to the neck, convex
export const hull = (P, more = {}) => { const S = []; for (let i = 1; i < P.length; i++) { const [a, b] = P[i - 1], [c, d] = P[i], l = Math.hypot(c - a, d - b); S.push({ a, b, nr: (d - b) / l, ny: -(c - a) / l }); } return { side: 'outer', gap: (r, y) => { let m = -Infinity, k = 0; for (let i = 0; i < S.length; i++) { const s = S[i], d = (r - s.a) * s.nr + (y - s.b) * s.ny; if (d > m) { m = d; k = i; } } return [-m, -S[k].nr, -S[k].ny]; }, celsius: 150, conduct: 1500, share: 0.06, ...more }; };
// a cylinder of radius R from the tip at y = low, its nose rounded over `nose`, its shoulder drawn in to the pipe. (In steps of half a millimetre and less, finer than the solver's own rows: drawn with
// fourteen corners, as it was at first, it pressed those corners into the glass, and light broke at every one)
export const barrel = (R, low, nose, { shoulder = -0.038, neck = 0.020 } = {}) => { const P = [], A = 100, B = 90; for (let i = 0; i <= A; i++) { const a = i / A * Math.PI / 2; P.push([R * Math.sin(a) ** 0.9, low + nose * (1 - Math.cos(a))]); } for (let i = 0; i <= B; i++) { const a = i / B * Math.PI / 2; P.push([neck + (R - neck) * Math.cos(a) ** 0.9, shoulder + (-shoulder + 0.001) * Math.sin(a) ** 0.9]); } return P; };
// the jacks closed on a neck: a round bar of radius b, bent round it at y0
export const ring = (R, y0, b) => ({ side: 'outer', gap: (r, y) => { const er = r - R, ey = y - y0, l = Math.hypot(er, ey) || 1e-9; return [l - b, er / l, ey / l]; }, celsius: 250, conduct: 700, share: 0.12 });
// what the jacks' blades sweep out inside the mouth: straight at the lip, closing in below it
export const spread = (R, top, deep) => ({ side: 'inner', gap: (r, y) => { const h = Math.max(top - y, 0), a = r / (R * R), b = -h / (deep * deep), F = (r * r) / (R * R) + (h * h) / (deep * deep) - 1, l = 2 * Math.hypot(a, b) || 1; return [F / l, 2 * a / l, 2 * b / l]; }, celsius: 300, conduct: 400, share: 0.12 });
export const plate = y0 => ({ side: 'outer', gap: (r, y) => [y - y0, 0, 1], celsius: 200, conduct: 600, share: 1 });

// ---------------------------------------------------------------- reading it
export const tip = g => g.shape().y[0];
export const widest = g => { const s = g.shape(), J = s.M + 1; let w = 0; for (let i = 0; i <= s.N; i++) w = Math.max(w, s.r[i * J]); return w; };
export const radiusAt = (g, y) => { const s = g.shape(), J = s.M + 1; let r = 0; for (let i = 0; i <= s.N; i++) if (s.y[i * J] < y) r = s.r[i * J]; return r; };
// how high its broken end or lip is
export const lipOf = g => { const s = g.shape(), J = s.M + 1; let y = -1; for (let j = 0; j < J; j++) y = Math.max(y, s.y[s.N * J + j]); return y; };
