// What use has done to the shop: soot over the fires, rust, whitewash gone patchy on brick, stains. Worked out for every texel of a set's light
// map, as what its colour is multiplied by, and kept as one picture. All of it is drawn, none of it measured (chosen, beside photographs).
import { makeNoise } from 'daedala/kit';
import sharp from 'sharp';
import { KILN } from '../../scenes/layout.ts';

const N = makeNoise(41), clamp = (x, a = 0, b = 1) => Math.min(Math.max(x, a), b), step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
const hash = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

// a wall of bricks: how much of a texel `wide` metres across is joint, and a number of its own for the brick it is on
function bond(u, v, wide, [L, H, J] = [0.215, 0.065, 0.011]) {
  const dy = H + J, dx = L + J, j = Math.floor(v / dy), x = u / dx + (j % 2 ? 0.5 : 0), i = Math.floor(x), fx = (x - i) * dx, fy = v - j * dy;
  const cover = d => clamp((J / 2 + wide / 2 - Math.abs(d)) / wide, 0, Math.min(1, J / wide));   // (d: how far the texel's middle is from the joint's)
  return { joint: Math.max(cover(Math.min(fx, dx - fx)), cover(Math.min(fy, dy - fy))), own: hash(i, j), other: hash(i + 57, j - 13) };
}

// at: { p, n } a point of a set and the way it faces; mat: its material; shade: its brick's own (0: none). fires: [{ at, out: [x, z], half, top }] the mouths,
// in the room, and which way they look
export function painter({ fires, room, wide }) {
  // soot: thickest just above a mouth, drawn upward, fainter to the sides
  const soot = p => { let s = 0; for (const f of fires) { const dx = p[0] - f.at[0], dz = p[2] - f.at[2], away = dx * f.out[0] + dz * f.out[1], x = dx * f.out[1] - dz * f.out[0], y = p[1] - f.top; if (away < -0.5 || away > 0.6) continue;
    const spread = f.half * 1.5 + 0.30 * Math.max(y, 0), up = y > 0 ? Math.exp(-y / 0.62) : Math.exp(y / 0.05) * 0.8; s = Math.max(s, up * Math.exp(-((x / spread) ** 2)) * (1 - step(0.25, 0.6, away))); } return clamp(s * (1.02 + 0.55 * N.fbm(p, 5.3, 1, 3))); };
  return (mat, p, n, shade) => {
    let c = [1, 1, 1]; const tone = shade > 0 ? shade : 1;
    if (/brick$|^brick|mortar|glazed/.test(mat)) {
      const s = soot(p), pale = step(0.28, 0.62, N.fbm(p, 2.1, 2, 4)) * 0.55 * (1 - s), dirt = 0.5 + 0.5 * N.fbm(p, 9, 3, 3);
      c = [tone, tone, tone].map((v, k) => v * [1.10, 1, 0.90][k] ** ((hash(Math.round(tone * 997), 3) - 0.5) * 3)); c = c.map(v => v * (0.72 + 0.5 * dirt)); c = mix(c, [1.9, 2.1, 2.3], pale * (mat === 'mortar' ? 0.35 : 0.42)); c = mix(c, [0.16, 0.16, 0.17], s * 0.92); return c; }
    if (mat === 'refractory' || mat === 'blanket') { // scorched yellow near the heat, grey further off, run with soot
      const s = soot(p), f = fires.reduce((a, b) => Math.min(a, Math.hypot(p[0] - b.at[0], p[1] - b.at[1], p[2] - b.at[2])), 9), warm = Math.exp(-f / 0.28), crack = step(0.05, 0.0, Math.abs(N.fbm(p, 6.5, 4, 4))) * 0.5, run = step(0.15, 0.7, N.fbm([p[0] * 7, p[1] * 0.9, p[2] * 7], 2, 5, 3));
      c = mix([0.86, 0.86, 0.88], [1.35, 1.12, 0.78], warm); c = c.map(v => v * (0.78 + 0.34 * N.fbm(p, 4, 6, 4) + 0.18) * (1 - crack) * (1 - 0.45 * run)); return mix(c, [0.2, 0.19, 0.19], s * 0.75); }
    if (mat === 'iron' || mat === 'paintedsteel' || mat === 'drum' || mat === 'castiron' || mat === 'weight') { // rust in patches, dust where it can lie
      const r = step(mat === 'drum' ? 0.22 : 0.02, 0.62, N.fbm(p, 6.2, 7, 4)), run = step(0.1, 0.8, N.fbm([p[0] * 5, p[1] * 0.6, p[2] * 5], 2.3, 8, 3)), dust = clamp(n[1]) ** 3 * (0.5 + 0.5 * N.fbm(p, 3, 9, 2));
      c = mix([0.9, 0.9, 0.9], mat === 'drum' ? [2.1, 1.25, 0.85] : [2.7, 1.35, 0.75], clamp(r + 0.4 * run * r)); c = mix(c, [4.2, 4.0, 3.7], dust * 0.65); const s = soot(p); return mix(c.map(v => v * (0.86 + 0.22 * N.fbm(p, 15, 10, 2))), [0.35, 0.33, 0.33], s * 0.7); }
    if (mat === 'galvanised' || mat === 'sheet') { const f = fires.reduce((a, b) => Math.min(a, Math.hypot(p[0] - b.at[0], p[1] - b.at[1], p[2] - b.at[2])), 9), hot = Math.exp(-((f / 0.42) ** 2)), s = soot(p), bloom = step(0.2, 0.7, N.fbm(p, 4.2, 11, 4)), run = step(0.2, 0.8, N.fbm([p[0] * 8, p[1] * 0.7, p[2] * 8], 2.1, 12, 3));
      c = [0.86, 0.86, 0.88].map(v => v * (0.8 + 0.4 * hash(Math.floor(p[0] * 40 + p[2] * 31), Math.floor(p[1] * 40)) * 0.5 + 0.2 * N.fbm(p, 8, 13, 3))); c = mix(c, [0.55, 0.50, 0.46], bloom * 0.6); c = mix(c, [0.95, 0.66, 0.42], hot * 0.7); c = mix(c, [0.5, 0.36, 0.26], run * 0.35); return mix(c, [0.25, 0.24, 0.24], s * 0.8); }
    if (mat === 'wall') { // brick, whitewashed once; oil paint up to the shoulder; soot under the roof and behind the fires
      const side = Math.abs(n[0]) > 0.5, u = side ? p[2] : p[0], y = p[1] + room.floor, b = bond(u + 40, y, wide), q = [p[0] * 1, p[1] * 1, p[2] * 1], low = step(1.36, 1.33, y + 0.012 * N.fbm(q, 3, 14, 2)), worn = step(low ? 0.10 : 0.02, low ? 0.32 : 0.24, N.fbm(q, 1.25, 15, 5) * 0.8 + N.fbm(q, 7, 16, 2) * 0.22 + (b.own - 0.5) * 0.22);
      const raw = mix([0.72, 0.36, 0.24], [0.42, 0.24, 0.18], b.own).map(v => v * (0.75 + 0.5 * b.other)), joint = [1.0, 0.98, 0.95], bare = mix(raw, joint, b.joint), wash = mix([1.62, 1.72, 1.80], [0.40, 0.62, 0.60], low).map(v => v * (0.80 + 0.13 * b.own + 0.20 * N.fbm(q, 2.2, 17, 4)) * (1 - 0.34 * b.joint));
      c = mix(wash, bare, worn); const drip = step(0.18, 0.8, N.fbm([u * 5.5, y * 0.35, 3], 2, 18, 3)) * 0.4, high = step(1.5, 3.4, y) * 0.55, smoke = Math.max(...fires.map(f => { const d = Math.hypot(p[0] - f.at[0], p[2] - f.at[2]); return Math.exp(-((d / 1.7) ** 2)) * step(0.2, 1.4, p[1]); }));
      return c.map((v, k) => v * (1 - drip * [0.8, 0.9, 1][k]) * (1 - high) * (1 - 0.6 * smoke)); }
    if (mat === 'floor') { const worn = N.fbm(p, 0.9, 19, 5), crack = step(0.018, 0.0, Math.abs(N.fbm(p, 0.8, 20, 4))) * 0.6, spot = step(0.42, 0.55, N.fbm(p, 6, 21, 3)) * 0.5; return [1, 0.97, 0.93].map(v => v * (0.95 + 0.42 * worn) * (1 - crack) * (1 - spot)); }
    if (/wood|oak|boards/.test(mat)) { const g = N.fbm([p[0] * 2.2, p[1] * 2.2, p[2] * 2.2], 3, 22, 4); return [1.02, 1, 0.97].map(v => v * (0.88 + 0.45 * g)); }
    if (mat === 'softbrick' || mat === 'shelfstone') { // cream when new; browned above and behind the wires, by years of their heat; greyed by dust where things are set down; crumbled at its edges
      const wire = Math.min(...KILN.rows.map(y => Math.abs(p[1] - y - 0.004))), wall = mat === 'softbrick' && p[2] > KILN.front + 0.03 && Math.abs(n[1]) < 0.5, burnt = wall ? Math.exp(-((wire / 0.017) ** 2)) * (0.55 + 0.45 * N.fbm(p, 9, 31, 3)) : 0, roof = mat === 'softbrick' && n[1] < -0.5 ? 0.35 : 0, stain = step(0.12, 0.62, N.fbm(p, 5.5, 32, 4)) * 0.34, dust = clamp(n[1]) * (0.18 + 0.16 * N.fbm(p, 12, 33, 3)), front = p[2] < KILN.front + 0.02 && n[2] < -0.5 ? 0.16 + 0.20 * N.fbm(p, 7, 34, 3) : 0;
      c = [1, 1, 1].map(v => v * (0.90 + 0.20 * N.fbm(p, 22, 35, 3))); c = mix(c, [0.62, 0.45, 0.30], clamp(burnt + roof * (0.6 + 0.6 * N.fbm(p, 4, 36, 3)))); c = mix(c, [0.70, 0.60, 0.50], stain); return mix(c, [0.66, 0.66, 0.68], clamp(dust + front)); }
    if (mat === 'pad') { const y = step(0.10, 0.75, N.fbm(p, 5, 43, 4)); return mix([1, 1, 1], [0.90, 0.85, 0.74], y * 0.6).map(v => v * (0.95 + 0.08 * N.fbm(p, 26, 44, 2))); }   // (white, a little yellowed here and there)
    if (mat === 'fibre') { const y = step(0.05, 0.6, N.fbm(p, 6, 41, 3)); return mix([1, 1, 1], [0.86, 0.78, 0.62], y * 0.55).map(v => v * (0.90 + 0.18 * N.fbm(p, 30, 42, 2))); }
    if (mat === 'doorsteel') { // dull sheet, brushed upright; straw and blue where heat has crept out at its edge; wiped where chalk was; dark where hands take hold of it
      const d = KILN.door, u = (p[0] + d.half) / (2 * d.half), v = (p[1] - d.low) / (d.high - d.low), edge = Math.min(u, 1 - u, v, 1 - v), heat = Math.exp(-edge / 0.035) * (0.6 + 0.6 * N.fbm(p, 6, 51, 3)), brush = 0.10 * N.fbm([p[0] * 60, p[1] * 1.4, 0], 3, 52, 2), wiped = step(0.0, 0.55, N.fbm([p[0] * 1.2, p[1] * 2.2, 0], 5, 53, 3)) * step(0.45, 0.62, v) * step(0.98, 0.86, v), hand = Math.exp(-(((u - 0.5) / 0.20) ** 2) - (((v - 0.14) / 0.055) ** 2)), drip = step(0.30, 0.85, N.fbm([p[0] * 9, p[1] * 0.5, 1], 2.1, 54, 3)) * 0.22;
      c = [1, 1, 1].map(q => q * (0.94 + brush + 0.12 * N.fbm(p, 3, 55, 3))); c = mix(c, [1.02, 0.80, 0.52], clamp(heat * 0.75)); c = mix(c, [1.30, 1.30, 1.28], wiped * 0.20); c = mix(c, [0.45, 0.42, 0.38], clamp(hand * (0.35 + 0.3 * N.fbm(p, 14, 56, 3)))); return mix(c, [0.62, 0.56, 0.50], drip); }
    if (mat === 'plaster') return [1, 0.98, 0.95].map(v => v * (0.9 + 0.3 * N.fbm(p, 3, 23, 4)));
    if (mat === 'gaspipe' || mat === 'casing' || mat === 'enamel') { const chip = step(0.36, 0.42, N.fbm(p, 21, 24, 3)); return mix([1, 1, 1].map(v => v * (0.88 + 0.2 * N.fbm(p, 6, 25, 2))), [0.35, 0.28, 0.24], chip * 0.8); }
    return c; };
}

// the picture: the square root of half the factor, in eight bits (so the dark end has its steps). map: at each texel, which of the set's points it is (-1: none)
export async function paintImage({ t, res, mats, shades, paint, file, spread, quality = 88 }) {
  const map = new Float32Array(res * res * 3); let most = 0;
  for (let k = 0; k < res * res; k++) { const o = t.at[k]; if (o < 0) continue; const c = paint(mats(t.tri[o]), [t.points[3 * o], t.points[3 * o + 1], t.points[3 * o + 2]], [t.normals[3 * o], t.normals[3 * o + 1], t.normals[3 * o + 2]], shades(t.tri[o])); for (let q = 0; q < 3; q++) { map[3 * k + q] = c[q]; if (c[q] > most) most = c[q]; } }
  spread(map, t.at, res); const px = Buffer.alloc(res * res * 3); for (let i = 0; i < map.length; i++) px[i] = Math.round(255 * Math.sqrt(clamp(map[i] / PAINT, 0, 1)));
  const info = await sharp(px, { raw: { width: res, height: res, channels: 3 } }).webp({ quality, effort: 5, smartSubsample: true }).toFile(file); return { bytes: info.size, most };
}
export const PAINT = 4;   // the most a colour can be multiplied by
