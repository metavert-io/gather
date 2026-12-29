// Where the pipe is while something is done with it. In the piece's own frame y runs up the pipe, whose end is y = 0; a pose puts that frame in the shop:
// { at (the pipe's end), along (up the pipe), spin (radians) }.
import * as THREE from 'three/webgpu';
import { refuse } from './refuse.js';

export const STEEL = -0.022, TAU = Math.PI * 2;
export const ease = t => { t = Math.min(Math.max(t, 0), 1); return t * t * (3 - 2 * t); }, lerp = (a, b, t) => a + (b - a) * t;
// a value through time: keys [[t, v], ...], gliding from one to the next with no jerk (v: a number or a list of them)
export function track(keys, how = ease) {
  return t => { let i = 0; while (i < keys.length - 1 && keys[i + 1][0] <= t) i++; const [t0, a] = keys[i], [t1, b] = keys[Math.min(i + 1, keys.length - 1)]; if (t1 <= t0 || t <= t0) return a; const k = how((t - t0) / (t1 - t0)); return Array.isArray(a) ? a.map((v, n) => lerp(v, b[n], k)) : lerp(a, b, k); };
}
// the same through every key at a steady pace, turning smoothly at each (Catmull and Rom's curve)
export function glide(keys) {
  const V = keys.map(([, v]) => (Array.isArray(v) ? v : [v])), T = keys.map(k => k[0]), n = keys.length, one = !Array.isArray(keys[0][1]), slope = (i, c) => (i === 0 || i === n - 1 ? 0 : (V[i + 1][c] - V[i - 1][c]) / (T[i + 1] - T[i - 1]));
  return t => { let i = 0; while (i < n - 2 && T[i + 1] <= t) i++; const h = T[i + 1] - T[i], x = Math.min(Math.max((t - T[i]) / h, 0), 1), a = 1 - x, out = V[i].map((v, c) => v * (1 + 2 * x) * a * a + slope(i, c) * h * x * a * a + V[i + 1][c] * x * x * (3 - 2 * x) - slope(i + 1, c) * h * x * x * a); return one ? out[0] : out; };
}

// the same through every key, turning smoothly at each, and never beyond the two it is between: where it rises or falls it goes on doing so (Fritsch and Butland's slopes). For what is told at a few places and is seen in between: a sky's light by the sun's height. Straight lines from key to key are seen as stairs
export function climb(keys) {
  const V = keys.map(([, v]) => (Array.isArray(v) ? v : [v])), T = keys.map(k => k[0]), n = keys.length, one = !Array.isArray(keys[0][1]), rise = (i, c) => (V[i + 1][c] - V[i][c]) / (T[i + 1] - T[i]);
  const slope = V.map((v, i) => v.map((_, c) => { if (i === 0 || i === n - 1) return 0; const a = rise(i - 1, c), b = rise(i, c), h = T[i] - T[i - 1], k = T[i + 1] - T[i]; return a * b <= 0 ? 0 : 3 * (h + k) / ((2 * k + h) / a + (k + 2 * h) / b); }));
  return t => { let i = 0; while (i < n - 2 && T[i + 1] <= t) i++; const h = T[i + 1] - T[i], x = Math.min(Math.max((t - T[i]) / h, 0), 1), a = 1 - x, out = V[i].map((v, c) => v * (1 + 2 * x) * a * a + slope[i][c] * h * x * a * a + V[i + 1][c] * x * x * (3 - 2 * x) - slope[i + 1][c] * h * x * x * a); return one ? out[0] : out; };
}

// Rolled over the steel without slipping, away from the eye (toward -z) as z falls: what lies on the steel comes up the side one sees.
//   secs; x: where the pipe's end is; z(t), lift(t) (m over what it rolls on), tilt(t) (radians: the nose down), yaw(t) (radians: how far the pipe lies askew over the steel, about the middle of the piece: only for the eye, what is picked up is worked out without it); outline(t) -> [{ r, y }]: the piece's skin then; on: how high that is over the steel, m (a plate that lies there)
export function rolling({ secs, x, z, lift = () => 0, tilt = () => 0, yaw = () => 0, outline, spin: from = 0, idle = 0.5, carries = false, on = 0, ...rest }) {
  refuse('rolling', rest);
  const dt = 1 / 120, n = Math.round(secs / dt) + 1, spin = new Float32Array(n), high = new Float32Array(n), wide = new Float32Array(n); let a = from;
  // (how it is tilted is worked out for every step, and against the two outlines, read twenty times a second, that the step lies between. Held from one reading to the next, the height of a piece that was tipped up went in steps, and it hopped by half a millimetre in every third picture)
  const lowest = (P, b) => { const c = Math.cos(b), s = Math.sin(b); let best = -1, r = 0; for (const p of P) { const h = p.r * c - p.y * s; if (h > best) { best = h; r = p.r; } } return [best, r]; };
  for (let k = 0; k < n; k++) { const t = k * dt, b = tilt(t), i = Math.floor(k / 6), [[h0, r0], [h1, r1]] = [lowest(outline(i / 20), b), lowest(outline((i + 1) / 20), b)]; high[k] = lerp(h0, h1, k / 6 - i); wide[k] = lerp(r0, r1, k / 6 - i); }
  for (const v of [high, wide]) { const w = v.slice(); for (let k = 0; k < n; k++) { let q = 0, m = 0; for (let j = -5; j <= 5; j++) { const i = Math.min(Math.max(k + j, 0), n - 1); q += w[i]; m++; } v[k] = q / m; } }
  for (let k = 0; k < n; k++) { if (k) { const t = k * dt, up = carries ? 0 : Math.min(lift(t) / 0.004, 1); a += -(z(t) - z(t - dt)) / wide[k] * (1 - up) + idle * TAU * dt * up; } spin[k] = a; }   // (held up, it is turned at `idle` turns a second; or, if it carries on, as if it still rolled: a hand that lifts it for one stroke goes on turning it the way it goes)
  const read = (v, t) => { const q = Math.min(Math.max(t / dt, 0), n - 1.001), i = Math.floor(q); return v[i] + (v[i + 1] - v[i]) * (q - i); }, height = t => STEEL + on + read(high, t) + lift(t);
  return {
    secs, table: { n, dt, spin }, spin: t => read(spin, t),
    pose(t) { const b = tilt(t), a = yaw(t), c = Math.cos(b), along = new THREE.Vector3(c * Math.cos(a), Math.sin(b), c * Math.sin(a)); return { at: new THREE.Vector3(x + 0.066 * (along.x - c), height(t), z(t) + 0.066 * along.z), along, spin: read(spin, t) }; },
    gap(t, { r, y }) { const b = tilt(t); return lift(t) + read(high, t) - r * Math.cos(b) + y * Math.sin(b); },
    touch(t, { r, y }) { const b = tilt(t); return [x + r * Math.sin(b) + y * Math.cos(b), z(t)]; },
  };
}
