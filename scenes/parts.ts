// The things in a hot shop, modelled at true size with Daedala's kit: each function returns a mesh standing on y = 0, its
// front toward +z, centred on x = 0. Materials are names; the page and the light bake give them their looks.
// Sizes are typical ones (chosen), not measured from any one shop.
type Kit = any; type Mesh = any;
const TAU = Math.PI * 2;
// the same numbers every time from a seed
export const random = (seed: number) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// ---------------------------------------------------------------- brickwork
// A wall face of bricks, w x h, one brick deep, in running bond; `hole(x, y)` leaves bricks out. Each brick is a little out of
// true, some spalled back. The mortar is a sheet behind the faces.
export function brickFace(kit: Kit, rand: () => number, { w, h, brick = [0.215, 0.065, 0.1], joint = 0.01, mat = 'brick', mortar = 'mortar', hole = null as null | ((x: number, y: number) => boolean), rough = 0.0025, seg = 1, mixed = null as null | [string, number][] }): Mesh {
  const m = new kit.Mesh(), [L, H, D] = brick, dx = L + joint, dy = H + joint, rows = Math.ceil(h / dy), cols = Math.ceil(w / dx) + 1;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    let x0 = -w / 2 + (i - (j % 2) / 2) * dx, x1 = x0 + L; x0 = Math.max(x0, -w / 2); x1 = Math.min(x1, w / 2); const y = j * dy + H / 2, len = x1 - x0; if (len < 0.03 || y + H / 2 > h + 0.03) continue;
    if (hole?.((x0 + x1) / 2, y)) continue;
    const back = rand() < 0.07 ? 0.006 + rand() * 0.01 : 0;
    // (`mixed`: bricks of other clays among them, as [material, share]; `shade`: how light each one is, for the bake's paint)
    let clay = mat; if (mixed) { let q = rand(); for (const [name, share] of mixed) { if (q < share) { clay = name; break; } q -= share; } }
    m.add(kit.rbox(len, H, D, { r: 0.004 + rand() * 0.003, seg: [seg, 1, 1], mat: clay, skip: [[2, 0]] }).tag('shade', mixed ? 0.62 + 0.66 * rand() : 1).rot('y', (rand() - 0.5) * 0.8).rot('z', (rand() - 0.5) * 0.7).move((x0 + x1) / 2, y, -D / 2 - back + (rand() - 0.5) * rough));
  }
  // the mortar, a little back from the faces: a grid with the same hole left out
  const nx = Math.max(2, Math.round(w / 0.06)), ny = Math.max(2, Math.round(h / 0.06)), sheet = new kit.Mesh(), made = new Map<number, number>();
  const at = (i: number, j: number) => { const k = j * (nx + 1) + i; if (!made.has(k)) made.set(k, sheet.vert([-w / 2 + w * i / nx, h * j / ny, -0.007])); return made.get(k)!; };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (!hole?.(-w / 2 + w * (i + 0.5) / nx, h * (j + 0.5) / ny)) sheet.face([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], mortar);
  return m.add(sheet);
}
const CLAYS: [string, number][] = [['brickdark', 0.26], ['brickburnt', 0.09], ['brickpale', 0.045]];
// ---------------------------------------------------------------- the furnace: brick in an iron frame, a block of cast refractory
// with an arch through it for a mouth, a hood over it
export function furnace(kit: Kit, rand: () => number, { w = 1.7, h = 2.0, d = 1.3, mouth = 0.17, sill = 0.92, straight = 0.12, figures = '1150' } = {}): Mesh {
  const m = new kit.Mesh(), top = sill + straight, brick = [0.225, 0.068, 0.11] as [number, number, number], W = mouth + 0.19, y0 = sill - 0.09, y1 = top + mouth + 0.17;
  m.add(brickFace(kit, rand, { w, h, brick, mat: 'furnacebrick', mortar: 'mortar', mixed: CLAYS, hole: (x, y) => Math.abs(x) < W + 0.02 && y > y0 - 0.02 && y < y1 + 0.02 }));
  // The block. Its opening is wider behind than in front, so from the shop one sees the fire and, of the block, only its worn edge
  const arch = (out: number, z: number) => { const o: number[][] = []; for (let i = 0; i <= 6; i++) o.push([-mouth - out, sill - 0.03 + (straight + 0.03) * i / 6, z]); for (let i = 1; i < 44; i++) { const t = Math.PI - Math.PI * i / 44; o.push([(mouth + out) * Math.cos(t), top + (mouth + out) * Math.sin(t), z]); } for (let i = 6; i >= 0; i--) o.push([mouth + out, sill - 0.03 + (straight + 0.03) * i / 6, z]); return o; };
  const worn = (p: number[]) => 0.0022 * Math.sin(p[0] * 71 + p[1] * 43) * Math.sin(p[1] * 97 - p[0] * 29), rim = arch(0.03, 0.03), square = rim.map(([x, y]) => { const c = x / W, q = (y - top) / (y1 - top), k = Math.max(Math.abs(c), q, 1e-6); return y < top && Math.abs(c) >= q ? [Math.sign(x) * W, y, 0.03] : [x / k, top + (y - top) / k, 0.03]; });
  const edge = [[0.03, 0.030], [0.016, 0.0275], [0.006, 0.021], [0.001, 0.011], [0, 0], [0.004, -0.02], [0.14, -0.15]].map(([out, z]) => arch(out, z).map(p => { const k = out < 0.02 ? worn(p) : 0; return [p[0] + k * Math.sign(p[0] || 1), p[1] + (p[1] > top ? k : 0), p[2]]; }));
  { const g = new kit.Mesh(); g.grid([square, ...edge], 'refractory'); m.add(g.faceNormals()[0][2] < 0 ? g.flip() : g); }
  for (const s of [-1, 1]) m.add(kit.rbox(0.05, y1 - y0, 0.05, { r: 0.006, mat: 'refractory' }).move(s * (W - 0.024), (y0 + y1) / 2, 0.0045)); m.add(kit.rbox(W * 2, 0.05, 0.05, { r: 0.006, mat: 'refractory' }).move(0, y1 - 0.024, 0.0045));
  // the hearth in front of the fire, worn, glazed with drips
  m.add(kit.rbox(W * 2, 0.062, 0.29, { r: 0.012, seg: [8, 1, 4], mat: 'glazedbrick' }).push((p: number[]) => (p[1] > 0.01 ? -0.007 * Math.exp(-((p[0] / 0.09) ** 2)) + 0.002 * Math.sin(p[0] * 47) * Math.sin(p[2] * 61) : 0)).move(0, sill - 0.031, -0.065));
  // the fire one sees through it: one sheet, bent from the hearth's back edge up the far side, wider than any view through the mouth (the
  // room is lit by panels standing in the mouth itself, as a hole into a hot chamber lights a room)
  { const f = new kit.Mesh(), row = (y: number, z: number) => Array.from({ length: 9 }, (_, i) => [-0.62 + 1.24 * i / 8, y, z]); f.grid([row(sill - 0.012, -0.12), row(sill - 0.01, -0.3), row(sill + 0.05, -0.34), row(sill + 0.45, -0.34), row(y1 + 0.35, -0.3)], 'fire'); m.add(f.faceNormals()[8][1] < 0 ? f.flip() : f); }
  // sides and top
  for (const s of [-1, 1]) m.add(brickFace(kit, rand, { w: d, h, brick, mat: 'furnacebrick', mixed: CLAYS }).rot('y', s * 90).move(s * (w / 2), 0, -d / 2));
  m.add(kit.rbox(w + 0.04, 0.09, d + 0.04, { r: 0.01, mat: 'refractory' }).move(0, h + 0.035, -d / 2));
  // iron: corner angles, two bands with tie rods, a frame round the block, the shelf it stands on
  const iron = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => m.add(kit.rbox(sx, sy, sz, { r: 0.003, mat: 'iron' }).move(x, y, z));
  for (const s of [-1, 1]) { iron(s * (w / 2 + 0.002), h / 2, -0.03, 0.012, h + 0.04, 0.09); iron(s * (w / 2 - 0.035), h / 2, 0.008, 0.09, h + 0.04, 0.012); }
  for (const y of [0.36, h - 0.16]) { iron(0, y, 0.018, w + 0.1, 0.08, 0.012); for (const s of [-1, 1]) { iron(s * (w / 2 + 0.03), y, -d / 2, 0.012, 0.08, d); m.add(kit.prism(6, [[0, 0], [0.016, 0], [0.016, 0.014], [0, 0.014]], { mat: 'iron', axis: 'z' }).move(s * (w / 2 - 0.02), y, 0.024)); } }
  for (const s of [-1, 1]) { iron(s * (W + 0.026), (0.36 + h - 0.16) / 2, 0.024, 0.052, h - 0.52, 0.024); for (const y of [y0 + 0.06, y1 - 0.06]) m.add(kit.prism(6, [[0, 0], [0.013, 0], [0.013, 0.011], [0, 0.011]], { mat: 'iron', axis: 'z' }).move(s * (W + 0.026), y, 0.036)); }
  iron(0, y1 + 0.026, 0.024, W * 2, 0.052, 0.024); iron(0, y0 - 0.02, 0.06, W * 2 + 0.2, 0.03, 0.16);
  // a sliding door, hung on a rail, stands half across the mouth: a slab of refractory in an iron frame, thin at the edge one sees
  const rail = y1 + 0.075, x0 = mouth * 0.42, dw = 0.46, dy = sill - 0.05, dh = y1 - sill + 0.02; iron(0.16, rail, 0.075, w * 0.86, 0.045, 0.022);
  m.add(kit.rbox(dw - 0.05, dh - 0.05, 0.04, { r: 0.008, seg: [3, 3, 1], mat: 'refractory' }).move(x0 + dw / 2, dy + dh / 2, 0.082));
  for (const [x, y, sx, sy] of [[x0 + dw / 2, dy + 0.012, dw, 0.03], [x0 + dw / 2, dy + dh - 0.012, dw, 0.03], [x0 + 0.012, dy + dh / 2, 0.026, dh], [x0 + dw - 0.012, dy + dh / 2, 0.026, dh], [x0 + dw / 2, dy + dh / 2, 0.022, dh]]) iron(x, y, 0.088, sx, sy, 0.05);
  for (const x of [x0 + 0.09, x0 + dw - 0.09]) { iron(x, (dy + dh + rail) / 2, 0.1, 0.026, rail - dy - dh + 0.05, 0.01); m.add(kit.lathe([[0, -0.012], [0.034, -0.012], [0.034, 0.012], [0, 0.012]], 20, { mat: 'iron', axis: 'z' }).move(x, rail + 0.045, 0.082)); }
  // a hood over the mouth and its flue: folded sheet, soot inside
  const hy = y1 + 0.20, ring = (y: number, a: number, f: number) => [[-a, y, 0.02], [a, y, 0.02], [a, y, f], [-a, y, f]];
  m.add(kit.loft([ring(hy, 0.50, 0.44), ring(hy + 0.07, 0.50, 0.44), ring(hy + 0.42, 0.13, 0.28)], { mat: 'drum' }).outward()); m.add(kit.tube([[0, hy + 0.38, 0.15], [0, hy + 0.8, 0.15], [0, 3.38, 0.15]], 0.11, { sides: 22, mat: 'galvanised' })); for (const y of [hy + 0.44, hy + 1.0]) m.add(kit.lathe([[0.11, y - 0.012], [0.117, y - 0.008], [0.117, y + 0.008], [0.11, y + 0.012]], 24, { mat: 'galvanised' }).move(0, 0, 0.15));
  // on top: a blanket of fibre thrown over it, loose bricks left there
  { const n = 26, k = 9, ring = Array.from({ length: k + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => { const x = -w * 0.46 + w * 0.80 * i / n, z = -d * 0.86 + (d * 0.86 + 0.035) * j / k, e = Math.min(i, n - i, 3) / 3 * Math.min(k - j, 2) / 2; return [x + 0.012 * Math.sin(z * 31 + i), h + 0.085 + 0.045 * Math.sqrt(e) + 0.012 * Math.sin(x * 17 + z * 9) * e - (j === k ? 0.07 + 0.03 * Math.sin(x * 11) : 0), z + (j === k ? 0.012 : 0)]; })), g = new kit.Mesh(); g.grid(ring, 'blanket'); m.add(g.faceNormals()[n * 4 + 8][1] < 0 ? g.flip() : g); }
  for (const [x, y, z, t, name] of [[0.52, 0.115, -0.10, 12, 'brickpale'], [0.60, 0.115, -0.30, -20, 'firebrick'], [0.55, 0.182, -0.18, 38, 'firebrick'], [0.74, 0.115, -0.14, 75, 'brickdark'], [-0.76, 0.115, -0.12, -8, 'firebrick'], [-0.74, 0.182, -0.14, 5, 'brickpale']] as [number, number, number, number, string][]) m.add(kit.rbox(0.225, 0.066, 0.11, { r: 0.006, mat: name }).tag('shade', 0.7 + 0.5 * rand()).rot('y', t).move(x, h + y, z));
  // a rolled edge round the hood, its seams, and its rivets
  { const hy_ = y1 + 0.20, a = 0.506, f = 0.446; for (const y of [hy_ + 0.002, hy_ + 0.068]) { m.add(kit.tube([[-a, y, 0.03], [-a, y, f], [a, y, f], [a, y, 0.03]].flatMap((p, i, o) => (i === 1 || i === 2 ? [[p[0] - Math.sign(p[0]) * (i === 1 ? 0 : 0.012), p[1], p[2] - (i === 1 ? 0.012 : 0)], [p[0] - Math.sign(p[0]) * (i === 1 ? 0.012 : 0), p[1], p[2] - (i === 1 ? 0 : 0.012)]] : [p])), 0.0065, { sides: 8, mat: 'drum' })); }
    for (const s of [-1, 1]) m.add(kit.tube([[s * 0.50, hy_ + 0.07, 0.44], [s * 0.13, hy_ + 0.42, 0.28]], 0.006, { sides: 6, mat: 'drum' })); for (let i = 0; i <= 8; i++) m.add(kit.ellipsoid([-0.46 + 0.92 * i / 8, hy_ + 0.036, 0.442], [0.007, 0.007, 0.005], { seg: 8, rings: 4, mat: 'iron' })); }
  // two sheets of steel on hinges stand out from the front, to keep the heat of the mouth off whoever is working beside it (the left one is a
  // material of its own: the page folds it away where it would stand behind the glass)
  m.add(screen(kit, { w: 0.46, h: 1.02, all: 'screen' }).rot('y', -(90 + 24)).move(-(W + 0.14), 0.62, 0.05)); { const door = screen(kit, { w: 0.40, h: 1.02 }); door.add(sketch(kit, random(7))); m.add(door.rot('y', -(90 - 38)).move(W + 0.33, 0.62, 0.05)); }
  // the furnace's own temperature, in figures one can read across the shop
  m.add(gauge(kit, { figures }).move(w / 2 - 0.115, h - 0.18, 0.024));
  return m.part('furnace');
}
// a sheet in an angle-iron frame, hung on its left edge (x = 0), its face creased from corner to corner so that it stays flat
export function screen(kit: Kit, { w = 0.46, h = 1.0, all = '' } = {}): Mesh {
  const m = new kit.Mesh(), n = 8, crease = (u: number, v: number) => 0.010 * (1 - Math.max(Math.abs(u), Math.abs(v))), rows = (back: number) => Array.from({ length: n + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => { const u = 2 * i / n - 1, v = 2 * j / n - 1; return [w * (u + 1) / 2, h * (v + 1) / 2, crease(u, v) - back]; })), a = new kit.Mesh(), b = new kit.Mesh();
  a.grid(rows(0), 'sheet'); b.grid(rows(0.003), 'sheet'); m.add(a.faceNormals()[0][2] < 0 ? a.flip() : a); m.add(b.faceNormals()[0][2] > 0 ? b.flip() : b);
  for (const [x, y, sx, sy] of [[w / 2, 0.012, w, 0.026], [w / 2, h - 0.012, w, 0.026], [0.012, h / 2, 0.026, h], [w - 0.012, h / 2, 0.026, h]]) m.add(kit.rbox(sx, sy, 0.016, { r: 0.002, mat: 'iron' }).move(x, y, 0));
  for (const y of [0.16, h - 0.16]) m.add(kit.tube([[-0.006, y - 0.04, 0], [-0.006, y + 0.04, 0]], 0.009, { sides: 10, mat: 'iron' })); m.add(kit.tube([[w - 0.05, h * 0.46, 0.012], [w - 0.05, h * 0.46, 0.05], [w - 0.05, h * 0.60, 0.05], [w - 0.05, h * 0.60, 0.012]], 0.006, { sides: 8, mat: 'wornsteel' }));
  return (all ? m.material(all) : m).part('screen');
}
// The piece to be made, sketched in chalk on a steel door, as shops do it: seen from the side with its stripes, and from above as the spiral they make; how wide and how high it is to be, in centimetres. Lines of chalk, a hand's: never quite straight, and drawn twice where it mattered.
// [x, y] on the door, z: its face there; the bowl's outline is that of the finished one (240 mm wide, 105 high, its foot 90), drawn at `size` times that
export function sketch(kit: Kit, rand: () => number, { size = 1.12, at = [0.195, 0.60], z = 0.0105 } = {}): Mesh {
  const m = new kit.Mesh(), [cx, cy] = at, k = size, shaky = (P: number[][], more = 1) => { const a = rand() * 9, b = rand() * 9; return P.map(([x, y], i) => [cx + k * x + 0.0011 * more * Math.sin(i * 0.41 + a), cy + k * y + 0.0011 * more * Math.sin(i * 0.33 + b), z]); };
  const line = (P: number[][], r = 0.0017, more = 1) => m.add(kit.tube(shaky(P, more), r * (0.85 + 0.3 * rand()), { sides: 5, mat: 'chalk' })), along = (n: number, f: (t: number) => number[]) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  const R = (t: number) => 0.045 + 0.075 * t ** 1.25, H = (t: number) => 0.105 * t ** 0.92, tip = 0.019;   // (its wall, from the foot (0) to the rim (1))
  for (const s of [-1, 1]) for (let q = 0; q < 2; q++) line(along(16, t => [s * R(t) + 0.0012 * q, H(t)]), 0.0019);
  line(along(40, t => [0.120 * Math.cos(t * TAU), 0.105 + tip * Math.sin(t * TAU)]), 0.0019); line(along(10, t => [-0.045 + 0.09 * t, -0.003 * Math.sin(Math.PI * t)]), 0.0019);
  for (let i = 0; i < 7; i++) line(along(12, t => { const a = Math.PI * (1.06 + 0.88 * i / 6) + 0.75 * t, r = R(t); return [r * Math.cos(a), H(t) + tip * (r / 0.120) * Math.sin(a)]; }).filter(([, y]) => y > -0.002), 0.0013);
  // (from above)
  const oy = -0.185, OX = -0.030; line(along(44, t => [OX + 0.085 * Math.cos(t * TAU), oy + 0.085 * Math.sin(t * TAU)]), 0.0018); for (let i = 0; i < 10; i++) line(along(14, t => { const a = i / 10 * TAU + 1.9 * (1 - t) ** 1.4, r = 0.006 + 0.077 * t; return [OX + r * Math.cos(a), oy + r * Math.sin(a)]; }), 0.0013);
  // (how wide, how high)
  const digit = (d: string, x: number, y: number, h: number) => { const D: Record<string, number[][][]> = { 1: [[[0.25, 0.75], [0.5, 1], [0.5, 0]]], 2: [[[0, 0.8], [0.25, 1], [0.6, 0.92], [0.62, 0.65], [0, 0], [0.7, 0.02]]], 4: [[[0.5, 0], [0.5, 1], [0, 0.35], [0.7, 0.35]]], 0: [along(14, t => [0.33 + 0.33 * Math.sin(t * TAU), 0.5 + 0.5 * Math.cos(t * TAU)])] }; for (const s of D[d]) line(s.flatMap((p, i) => (i ? [[(p[0] + s[i - 1][0]) / 2, (p[1] + s[i - 1][1]) / 2], p] : [p])).map(([a, b]) => [x + a * h * 0.62, y + b * h]), 0.0014, 0.5); };
  line([[-0.120, 0.146], [0, 0.1475], [0.120, 0.1465]], 0.0013); for (const s of [-1, 1]) line([[s * 0.120, 0.138], [s * 0.120, 0.154]], 0.0013); digit('2', -0.022, 0.158, 0.026); digit('4', 0.002, 0.158, 0.026);
  line([[0.138, 0], [0.1385, 0.05], [0.138, 0.105]], 0.0013); for (const y of [0, 0.105]) line([[0.130, y], [0.146, y]], 0.0013); digit('1', 0.146, 0.040, 0.024); digit('0', 0.158, 0.040, 0.024);
  return m.part('sketch');
}
// a box with figures made of light: the thermocouple's reading
const SEVEN: Record<string, number[]> = { 0: [0, 1, 2, 4, 5, 6], 1: [2, 5], 2: [0, 2, 3, 4, 6], 3: [0, 2, 3, 5, 6], 4: [1, 2, 3, 5], 5: [0, 1, 3, 5, 6], 6: [0, 1, 3, 4, 5, 6], 7: [0, 2, 5], 8: [0, 1, 2, 3, 4, 5, 6], 9: [0, 1, 2, 3, 5, 6] };
export function gauge(kit: Kit, { figures = '1150', high = 0.052 } = {}): Mesh {
  const m = new kit.Mesh(), step = high * 0.72, wide = step * figures.length + 0.03; m.add(kit.rbox(Math.max(wide, 0.19), 0.25, 0.09, { r: 0.006, mat: 'casing' }).move(0, 0, 0.045)); m.add(kit.rbox(wide, high + 0.028, 0.006, { r: 0.002, mat: 'black' }).move(0, 0.062, 0.092));
  const t = high * 0.12, bar = (x: number, y: number, sx: number, sy: number) => m.add(kit.rbox(sx, sy, 0.003, { r: 0.0008, mat: 'figures' }).move(x, y, 0.0965));
  [...figures].forEach((c, i) => { const x = (i - (figures.length - 1) / 2) * step, a = high * 0.24, b = high / 2, y = 0.062; for (const s of SEVEN[c]) s === 0 ? bar(x, y + b, a * 1.7, t) : s === 3 ? bar(x, y, a * 1.7, t) : s === 6 ? bar(x, y - b, a * 1.7, t) : bar(x + (s === 1 || s === 4 ? -a : a), y + (s === 1 || s === 2 ? b / 2 : -b / 2), t, high * 0.42); });
  for (const [x, mat] of [[-0.05, 'lampgreen'], [0, 'grip'], [0.05, 'grip']] as [number, string][]) m.add(kit.lathe([[0, 0.012], [0.010, 0.012], [0.013, 0.008], [0.013, 0]], 14, { mat, axis: 'z' }).move(x, -0.055, 0.09));
  m.add(kit.tube([[0.03, 0.125, 0.05], [0.03, 0.30, 0.05], [0.03, 0.62, 0.03]], 0.009, { sides: 8, mat: 'galvanised' })); m.add(kit.tube([[-0.05, -0.12, 0.05], [-0.06, -0.22, 0.06], [-0.13, -0.30, 0.06], [-0.24, -0.29, 0.05], [-0.30, -0.22, 0.03]], 0.005, { sides: 6, mat: 'cord' }));
  return m.part('gauge');
}
// where the furnace's fire is, for the light bake: a hole into a hot chamber sends light out evenly from the mouth itself. The arch as level
// strips: [half width, from, to]
export const mouthPanels = ({ mouth = 0.17, sill = 0.92, straight = 0.12 } = {}) => [[mouth, sill, sill + straight], ...Array.from({ length: 5 }, (_, i) => { const a = i / 5, b = (i + 1) / 5, y = (a + b) / 2; return [mouth * Math.sqrt(1 - y * y), sill + straight + mouth * a, sill + straight + mouth * b]; })];

// ---------------------------------------------------------------- a glory hole: a steel drum lined with refractory, doors parted
// (hole: the radius of the mouth left when the doors meet, for the pipe; gap: how far apart they stand)
export function gloryHole(kit: Kit, rand: () => number, { r = 0.15, drum = 0.42, long = 0.9, axis = 1.12, gap = 0, hole = 0.06 } = {}): Mesh {
  const m = new kit.Mesh();
  m.add(kit.lathe([[drum - 0.004, 0], [drum, -0.004], [drum, -long], [drum - 0.12, -long - 0.02], [0, -long - 0.02]], 56, { mat: 'drum', axis: 'z' }).flip());
  for (const z of [-0.06, -long + 0.08]) m.add(kit.lathe([[drum, z - 0.02], [drum + 0.012, z - 0.02], [drum + 0.012, z + 0.02], [drum, z + 0.02]], 56, { mat: 'iron', axis: 'z' }).outward());
  // the face: cast refractory, cracked round the hole; the lining behind it
  m.add(kit.lathe([[r + 0.05, -0.05], [r + 0.052, 0.006], [r + 0.075, 0.016], [drum - 0.03, 0.012], [drum - 0.004, 0]], 56, { mat: 'refractory', axis: 'z' }).push((p: number[]) => 0.003 * Math.sin(p[0] * 60 + p[1] * 37) * Math.sin(p[1] * 53)));
  m.add(kit.lathe([[r + 0.05, -0.05], [r + 0.09, -0.09], [r + 0.1, -long + 0.08], [0, -long + 0.05]], 48, { mat: 'throat', axis: 'z' }));
  { const f = new kit.Mesh(), N = 40, c = f.vert([0, 0, -0.075]), o = Array.from({ length: N }, (_, i) => f.vert([(r + 0.07) * Math.cos(TAU * i / N), (r + 0.07) * Math.sin(TAU * i / N), -0.075])); for (let i = 0; i < N; i++) f.face([c, o[i], o[(i + 1) % N]], 'glory'); m.add(f); }
  // two doors, each a half ring of refractory in an iron channel, parted
  for (const s of [-1, 1]) {
    const pts: number[][] = [], N = 26, R1 = r + 0.13; const front: number[][] = [], back: number[][] = [];
    for (let i = 0; i <= N; i++) { const a = -Math.PI / 2 + Math.PI * i / N; pts.push([Math.cos(a), Math.sin(a)]); }
    const ring = (rad: number, z: number) => pts.map(([c, q]) => [s * (gap / 2 + rad * c), rad * q, z]);
    const g = new kit.Mesh(); g.grid([ring(hole, 0.03), ring(hole, 0.095), ring(hole + 0.02, 0.105), ring(R1, 0.105), ring(R1 + 0.004, 0.03)], 'refractory'); m.add(s > 0 ? g.flip() : g);
    const f = new kit.Mesh(); f.grid([ring(R1, 0.028), ring(R1, 0.108), ring(R1 + 0.022, 0.108), ring(R1 + 0.022, 0.028)], 'iron'); m.add(s > 0 ? f.flip() : f);
    m.add(kit.tube([[s * (gap / 2 + R1), 0.02, 0.07], [s * (gap / 2 + R1 + 0.16), 0.02, 0.09], [s * (gap / 2 + R1 + 0.2), -0.03, 0.12]], 0.008, { sides: 8, mat: 'iron' }));
  }
  m.add(kit.rbox(1.25, 0.03, 0.05, { r: 0.004, mat: 'iron' }).move(0, r + 0.2, 0.07));
  // burner and gas line on the shoulder
  m.add(kit.tube([[drum * 0.75, drum * 0.72, -long * 0.55], [drum * 1.25, drum * 1.2, -long * 0.55], [drum * 1.32, drum * 1.35, -long * 0.55], [drum * 1.32, 2.1, -long * 0.55]], 0.034, { sides: 14, mat: 'iron' }));
  m.move(0, axis, 0);
  // the stand
  for (const x of [-0.34, 0.34]) for (const z of [-0.1, -long + 0.1]) m.add(kit.rbox(0.05, axis - 0.28, 0.05, { r: 0.004, mat: 'iron' }).move(x, (axis - 0.28) / 2, z));
  for (const z of [-0.1, -long + 0.1]) m.add(kit.rbox(0.75, 0.05, 0.05, { r: 0.004, mat: 'iron' }).move(0, axis - 0.28, z)); for (const x of [-0.34, 0.34]) m.add(kit.rbox(0.05, 0.05, long - 0.15, { r: 0.004, mat: 'iron' }).move(x, 0.25, -long / 2));
  return m.part('gloryhole');
}

// ---------------------------------------------------------------- the steel table glass is rolled on
export function marver(kit: Kit, rand: () => number, { w = 1.1, d = 0.6, h = 0.88, thick = 0.028 } = {}): Mesh {
  const m = new kit.Mesh(); m.add(kit.rbox(w, thick, d, { r: 0.003, seg: [2, 1, 2], mat: 'marver' }).move(0, h - thick / 2, 0));
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.add(kit.rbox(0.05, h - thick - 0.05, 0.05, { r: 0.004, mat: 'iron' }).move(x * (w / 2 - 0.07), (h - thick - 0.05) / 2, z * (d / 2 - 0.06)));
  for (const z of [-1, 1]) m.add(kit.rbox(w - 0.09, 0.05, 0.05, { r: 0.004, mat: 'iron' }).move(0, h - thick - 0.025, z * (d / 2 - 0.06))); for (const x of [-1, 1]) m.add(kit.rbox(0.05, 0.05, d - 0.12, { r: 0.004, mat: 'iron' }).move(x * (w / 2 - 0.07), h - thick - 0.026, 0));
  m.add(kit.rbox(w - 0.16, 0.02, d - 0.14, { r: 0.004, mat: 'darkwood' }).move(0, 0.24, 0)); return m.part('marver');
}

// ---------------------------------------------------------------- the bench: a seat between two rails the pipe rolls on
export function bench(kit: Kit, rand: () => number, { w = 1.25, seat = 0.48, rail = 0.78, deep = 0.42, long = 0.95 } = {}): Mesh {
  const m = new kit.Mesh(), wood = (sx: number, sy: number, sz: number, x: number, y: number, z: number, grain = [1, 0, 0], mat = 'oak') => m.add(kit.beam(sx, sy, sz, { grain, r: 0.006, seg: [2, 1, 2], mat, rand }).move(x, y, z));
  wood(w, 0.05, deep, 0, seat, 0);
  for (const s of [-1, 1]) {
    wood(0.06, 0.12, long, s * (w / 2 + 0.03), rail - 0.07, 0.08, [0, 0, 1]); m.add(kit.rbox(0.045, 0.012, long + 0.02, { r: 0.004, mat: 'wornsteel' }).move(s * (w / 2 + 0.03), rail - 0.004, 0.08));
    for (const z of [-0.32, 0.46]) wood(0.06, rail - 0.12, 0.08, s * (w / 2 + 0.03), (rail - 0.12) / 2, z, [0, 1, 0]);
  }
  wood(0.42, 0.035, 0.62, w / 2 + 0.28, seat + 0.1, 0.06, [0, 0, 1], 'burntwood'); for (const z of [-0.2, 0.32]) wood(0.05, seat + 0.08, 0.05, w / 2 + 0.44, (seat + 0.08) / 2, z, [0, 1, 0]);
  return m.part('bench');
}

// ---------------------------------------------------------------- hand tools (lying along +x, on y = 0)
// jacks: two long blades, square at the root, sprung from one bow
export function jacks(kit: Kit, { long = 0.36, open = 0.055, mat = 'toolsteel' } = {}): Mesh {
  const m = new kit.Mesh(), bow = 0.13;
  const blade = (s: number) => { const rings: number[][][] = [], N = 16; for (let i = 0; i <= N; i++) { const t = i / N, x = bow + t * (long - bow), z = s * (0.017 + (open / 2 - 0.017) * t), a = 0.0075 * (1 - 0.78 * t), b = 0.0042 * (1 - 0.6 * t); rings.push([[x, 0.008 - b, z - a], [x, 0.008 - b, z + a], [x, 0.008 + b, z + a], [x, 0.008 + b, z - a]]); } return kit.loft(rings, { mat, caps: [true, true] }).outward(); };
  m.add(blade(1)); m.add(blade(-1));
  const half: number[][] = Array.from({ length: 21 }, (_, i) => { const t = i / 20, a = Math.PI / 2 * t; return [bow * (1 - t) + (t > 0.86 ? 0 : 0), 0.008, 0.017 + 0.0065 * Math.sin(Math.PI * Math.min(t * 1.15, 1))]; }), tip = 0.0235, arc: number[][] = [];
  for (const p of half) if (p[0] > tip) arc.push(p); const z0 = arc[arc.length - 1][2]; for (let i = 1; i < 16; i++) { const a = Math.PI * i / 16; arc.push([tip - Math.sin(a) * tip, 0.008, Math.cos(a) * z0]); } for (const p of half.slice().reverse()) if (p[0] > tip) arc.push([p[0], p[1], -p[2]]);
  const ribbon = arc.map((p, i) => { const a = arc[Math.max(0, i - 1)], b = arc[Math.min(arc.length - 1, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, nx = -dz / l * 0.0016, nz = dx / l * 0.0016; return [[p[0] - nx, 0.0015, p[2] - nz], [p[0] + nx, 0.0015, p[2] + nz], [p[0] + nx, 0.0165, p[2] + nz], [p[0] - nx, 0.0165, p[2] - nz]]; });
  m.add(kit.loft(ribbon, { mat }).outward()); return m.part('jacks');
}
export function tweezers(kit: Kit, { long = 0.24, mat = 'toolsteel' } = {}): Mesh {
  const m = new kit.Mesh(); for (const s of [-1, 1]) { const rings: number[][][] = []; for (let i = 0; i <= 12; i++) { const t = i / 12, x = t * long, z = s * (0.004 + 0.013 * Math.sin(Math.PI * Math.min(t * 0.72 + 0.02, 1))), a = 0.0016, b = 0.006 * (1 - 0.6 * t); rings.push([[x, 0.006 - b, z - a], [x, 0.006 - b, z + a], [x, 0.006 + b, z + a], [x, 0.006 + b, z - a]]); } m.add(kit.loft(rings, { mat, caps: [true, true] }).outward()); } return m.part('tweezers');
}
export function paddle(kit: Kit, rand: () => number): Mesh { const m = new kit.Mesh(); m.add(kit.beam(0.24, 0.018, 0.11, { grain: [1, 0, 0], r: 0.005, seg: [3, 1, 2], mat: 'burntwood', rand }).move(0.12, 0.012, 0)); m.add(kit.tube([[0.22, 0.012, 0], [0.34, 0.014, 0], [0.5, 0.015, 0]], [0.014, 0.0115, 0.013], { sides: 12, mat: 'oak' })); return m.part('paddle'); }
// a block: half a bowl turned out of fruitwood, charred inside, on a handle
export function block(kit: Kit, { r = 0.055 } = {}): Mesh { const m = new kit.Mesh(); const p: number[][] = []; for (let i = 0; i <= 10; i++) { const a = Math.PI / 2 * i / 10; p.push([(r + 0.022) * Math.sin(a), -(r + 0.018) * Math.cos(a)]); } p.push([r + 0.016, 0.004], [r, 0]); for (let i = 1; i <= 9; i++) { const a = Math.PI / 2 * (1 - i / 9); p.push([r * Math.sin(a), -r * Math.cos(a)]); } m.add(kit.lathe(p, 32, { mat: 'burntwood' })); m.add(kit.tube([[r + 0.01, -0.02, 0], [r + 0.12, -0.012, 0], [r + 0.26, 0, 0]], [0.015, 0.0125, 0.0135], { sides: 12, mat: 'oak' })); return m.move(0, r + 0.02, 0).part('block'); }
export function bucket(kit: Kit, rand: () => number, { r = 0.15, h = 0.28 } = {}): Mesh {
  const m = new kit.Mesh(); m.add(kit.lathe([[0, 0.006], [r * 0.8, 0.006], [r * 0.82, 0], [r * 0.84, 0.004], [r * 0.99, h - 0.01], [r + 0.006, h - 0.004], [r + 0.005, h + 0.004], [r - 0.004, h], [r * 0.81, 0.016], [0, 0.014]], 40, { mat: 'galvanised' })); m.add(kit.lathe([[r * 0.965, h * 0.82], [0, h * 0.82]], 40, { mat: 'water' }).flip());
  for (const y of [h * 0.3, h * 0.72]) m.add(kit.lathe([[r * (0.84 + 0.15 * y / h), y - 0.006], [r * (0.84 + 0.15 * y / h) + 0.004, y], [r * (0.84 + 0.15 * y / h), y + 0.006]], 40, { mat: 'galvanised' }));
  m.add(kit.tube(Array.from({ length: 15 }, (_, i) => { const a = Math.PI * i / 14; return [Math.cos(a) * r, h - 0.02 - Math.sin(a) * r * 0.62, Math.sin(a) * r * 0.86 + 0.012]; }), 0.004, { sides: 8, mat: 'iron' })); return m.part('bucket');
}

// ---------------------------------------------------------------- pipes standing in their rack
export function pipeRack(kit: Kit, rand: () => number, { n = 7, w = 0.9, h = 1.5 } = {}): Mesh {
  const m = new kit.Mesh(); m.add(kit.beam(w, 0.06, 0.24, { grain: [1, 0, 0], mat: 'darkwood', rand }).move(0, 0.03, 0)); m.add(kit.beam(w, 0.05, 0.06, { grain: [1, 0, 0], mat: 'darkwood', rand }).move(0, h * 0.72, -0.13));
  for (const s of [-1, 1]) m.add(kit.beam(0.05, h * 0.75, 0.05, { grain: [0, 1, 0], mat: 'darkwood', rand }).move(s * (w / 2 - 0.03), h * 0.375, -0.15));
  for (let i = 0; i < n; i++) { const x = -w / 2 + 0.1 + (w - 0.2) * (i + (rand() - 0.5) * 0.4) / (n - 1), z = -0.09 + rand() * 0.02, lean = (rand() - 0.5) * 0.05, L = 1.32 + rand() * 0.14, r = i % 3 === 2 ? 0.007 : 0.0125, a = [x, 0.06, 0.04 + rand() * 0.05], b = [x + lean, L, z - 0.02]; const at = (t: number) => a.map((v, k) => v + (b[k] - v) * t); m.add(kit.tube([at(0), at(0.1), at(0.72)], r, { sides: 14, mat: 'pipe' })); m.add(kit.tube([at(0.72), at(0.73), at(0.99), at(1)], [r + 0.001, r + 0.004, r + 0.004, r + 0.001], { sides: 14, mat: r > 0.01 ? 'grip' : 'pipe' })); }
  return m.part('pipes');
}

// ---------------------------------------------------------------- an old steel window: frame, glazing bars, sill (its panes are the light)
export function steelWindow(kit: Kit, { w = 1.6, h = 1.8, across = 4, up = 5, deep = 0.32 } = {}): Mesh {
  const m = new kit.Mesh(), bar = (x: number, y: number, sx: number, sy: number, t = 0.03) => m.add(kit.rbox(sx, sy, t, { r: 0.003, mat: 'paintedsteel' }).move(x, y, -deep + 0.02));
  bar(0, h - 0.02, w, 0.045, 0.05); bar(0, 0.02, w, 0.045, 0.05); for (const s of [-1, 1]) bar(s * (w / 2 - 0.02), h / 2, 0.045, h, 0.05);
  for (let i = 1; i < across; i++) bar(-w / 2 + w * i / across, h / 2, 0.022, h - 0.05); for (let j = 1; j < up; j++) bar(0, h * j / up, w - 0.05, j === 2 ? 0.04 : 0.022);
  m.add(kit.rbox(w + 0.12, 0.06, deep + 0.08, { r: 0.01, seg: [4, 1, 1], mat: 'plaster' }).move(0, -0.03, -deep / 2 + 0.04)); return m.part('window');
}
export const panes = ({ w = 1.6, h = 1.8, across = 4, up = 5, deep = 0.32 } = {}) => Array.from({ length: across * up }, (_, k) => { const i = k % across, j = Math.floor(k / across), a = w / across, b = h / up; return { x: -w / 2 + i * a + 0.014, y: j * b + 0.014, w: a - 0.028, h: b - 0.028, z: -deep + 0.004 }; });

// ---------------------------------------------------------------- a strip light on two cords, turned to face what it lights: a slim iron
// trough, its tube flush with the opening. `aim`: the point it faces, from where it hangs
export const aimed = (at: number[], aim: number[]) => { const v = aim.map((x, k) => x - at[k]), l = Math.hypot(...v), dir = v.map(x => x / l), a = Math.acos(-dir[1]), b = Math.atan2(-dir[0], -dir[2]), u = [Math.cos(b), 0, -Math.sin(b)]; return { dir, u, v: [dir[1] * u[2] - dir[2] * u[1], dir[2] * u[0] - dir[0] * u[2], dir[0] * u[1] - dir[1] * u[0]], tilt: a * 180 / Math.PI, turn: b * 180 / Math.PI }; };
export function strip(kit: Kit, { long = 0.3, wide = 0.03, tilt = 0, turn = 0, drop = 1.6 } = {}): Mesh {
  const m = new kit.Mesh(), s = Math.sin(turn * Math.PI / 180), c = Math.cos(turn * Math.PI / 180);
  m.add(kit.rbox(long + 0.05, 0.04, wide + 0.03, { r: 0.006, seg: [2, 1, 1], mat: 'enamel' }).move(0, 0.021, 0).rot('x', tilt).rot('y', turn));
  for (const e of [-1, 1]) { const x = e * long * 0.42; m.add(kit.tube([[x * c, 0.03, -x * s], [x * c, drop / 2, -x * s], [x * c, drop, -x * s]], 0.0022, { sides: 6, mat: 'cord' })); }
  return m.part('strip');
}
// the stone the finished piece turns on: a honed disc, cut back underneath so that it stands clear of the table on its bearing
export function disc(kit: Kit, { r = 0.27, thick = 0.022 } = {}): Mesh { const m = new kit.Mesh(); m.add(kit.lathe([[0, -thick], [r - 0.05, -thick], [r - 0.05, -thick + 0.007], [r - 0.004, -thick + 0.007], [r - 0.0005, -thick + 0.0095], [r, -0.005], [r - 0.0015, -0.0015], [r - 0.005, 0], [r * 0.6, 0], [0, 0]], 128, { mat: 'slab' }).outward()); return m.part('slab'); }
// a forked rest a pipe is laid in while its end is in the fire
export function rest(kit: Kit, { h = 0.98 } = {}): Mesh { const m = new kit.Mesh(); m.add(kit.tube([[0, 0.02, 0], [0, h - 0.06, 0]], 0.011, { sides: 10, mat: 'iron' })); for (const s of [-1, 1]) m.add(kit.tube([[0, h - 0.07, 0], [s * 0.03, h - 0.04, 0], [s * 0.052, h + 0.03, 0]], [0.010, 0.009, 0.007], { sides: 8, mat: 'iron' })); for (let i = 0; i < 3; i++) { const a = i * 2.0944 + 0.5; m.add(kit.tube([[0, 0.16, 0], [Math.cos(a) * 0.2, 0.012, Math.sin(a) * 0.2]], 0.009, { sides: 8, mat: 'iron' })); } return m.part('rest'); }
// a pad of newspaper, folded thick, soaked and scorched: what a maker shapes hot glass with in the palm
export function paper(kit: Kit, rand: () => number, { w = 0.21, d = 0.15 } = {}): Mesh { const m = new kit.Mesh(); for (let i = 0; i < 6; i++) { const t = 0.0042, turn = (rand() - 0.5) * 5, g = kit.rbox(w - i * 0.004 + rand() * 0.006, t, d - i * 0.003 + rand() * 0.006, { r: 0.0016, seg: [8, 1, 6], mat: i === 5 ? 'scorched' : 'paper' }).warp((p: number[]) => [p[0], p[1] - 0.007 * (i / 5) * Math.exp(-((p[0] / 0.06) ** 2) - ((p[2] / 0.05) ** 2)) + 0.004 * Math.max(0, Math.abs(p[0]) / w * 2 - 0.7) ** 2 * (i / 5), p[2]]); m.add(g.rot('y', turn).move((rand() - 0.5) * 0.006, t / 2 + i * t * 0.96, (rand() - 0.5) * 0.006)); } return m.part('paper'); }
// shelves of glass colour: jars and bars, a shape in the dark
export function shelves(kit: Kit, rand: () => number, { w = 1.3, h = 1.9, d = 0.3, rows = 4 } = {}): Mesh {
  const m = new kit.Mesh(); for (const s of [-1, 1]) for (const z of [-1, 1]) m.add(kit.rbox(0.035, h, 0.035, { r: 0.003, mat: 'iron' }).move(s * (w / 2 - 0.02), h / 2, z * (d / 2 - 0.02)));
  for (let j = 0; j < rows; j++) { const y = 0.3 + j * (h - 0.4) / (rows - 1); m.add(kit.beam(w, 0.028, d, { grain: [1, 0, 0], mat: 'darkwood', rand }).move(0, y, 0)); let x = -w / 2 + 0.1; while (x < w / 2 - 0.1) { const r = 0.035 + rand() * 0.02, t = 0.11 + rand() * 0.09; if (rand() < 0.82) { m.add(kit.lathe([[0, 0], [r, 0], [r, t * 0.82], [r * 0.8, t * 0.9], [r * 0.8, t], [0, t]], 18, { mat: ['jarblue', 'jaramber', 'jarwhite', 'jardark'][Math.floor(rand() * 4)] }).move(x + r, y + 0.014, (rand() - 0.5) * 0.08)); } x += 2 * r + 0.02 + rand() * 0.03; } }
  return m.part('shelves');
}
// a small turntable under the finished piece: cast iron, a stone disc on top
export function turntable(kit: Kit, { r = 0.115, h = 0.05 } = {}): Mesh { const m = new kit.Mesh(); m.add(kit.lathe([[0, 0], [r * 0.72, 0], [r * 0.74, 0.004], [r * 0.7, 0.012], [r * 0.3, 0.02], [r * 0.26, h - 0.014], [r * 0.3, h - 0.012], [r, h - 0.009], [r + 0.002, h - 0.004], [r, h], [0, h]], 64, { mat: 'castiron' })); return m.part('turntable'); }

// ---------------------------------------------------------------- along the walls
// a pipe through these points, its corners rounded, a coupling on each side of every corner; valves: how far along it (m) a lever valve sits
export function run(kit: Kit, { path = [] as number[][], r = 0.013, bend = 0.045, mat = 'gaspipe', valves = [] as number[] } = {}): Mesh {
  const m = new kit.Mesh(), sub = (a: number[], b: number[]) => a.map((v, k) => v - b[k]), len = (a: number[]) => Math.hypot(...a), to = (a: number[], b: number[], d: number) => { const v = sub(b, a), l = len(v); return a.map((x, k) => x + v[k] * d / l); };
  const pts: number[][] = [path[0]]; path.slice(1, -1).forEach((c, i) => { const a = to(c, path[i], bend), b = to(c, path[i + 2], bend); for (let k = 0; k <= 5; k++) { const t = k / 5; pts.push(a.map((x, q) => (1 - t) ** 2 * x + 2 * t * (1 - t) * c[q] + t * t * b[q])); } m.add(kit.tube([to(a, path[i], 0.004), to(a, path[i], 0.026)], r * 1.42, { sides: 14, mat })); m.add(kit.tube([to(b, path[i + 2], 0.004), to(b, path[i + 2], 0.026)], r * 1.42, { sides: 14, mat })); }); pts.push(path[path.length - 1]);
  m.add(kit.tube(pts, r, { sides: 14, mat }));
  for (const at of valves) { let left = at, i = 0; while (i < path.length - 2 && left > len(sub(path[i + 1], path[i]))) left -= len(sub(path[i + 1], path[i++])); const p = to(path[i], path[i + 1], left), q = to(path[i], path[i + 1], left + 0.07), w = to(path[i], path[i + 1], left + 0.035); m.add(kit.tube([p, q], r * 1.75, { sides: 6, mat: 'brass' })); const up = Math.abs(q[1] - p[1]) > 0.05; m.add(kit.tube([w, [w[0] - 0.045, w[1], w[2]]], 0.006, { sides: 8, mat: 'brass' })); m.add(kit.rbox(0.006, up ? 0.12 : 0.018, up ? 0.018 : 0.12, { r: 0.002, mat: 'leverred' }).move(w[0] - 0.045, w[1] + (up ? 0.045 : 0), w[2] + (up ? 0 : 0.045))); }
  return m.part('pipes');
}
// a lamp on a cord: an enamelled shade, dark outside and pale within, the bulb up in it. It hangs with its rim at y = 0
export function pendant(kit: Kit, { r = 0.19, drop = 1.2 } = {}): Mesh {
  const m = new kit.Mesh(), n = 40, g = kit.lathe([[0, 0.092], [0.05, 0.078], [r * 0.8, 0.016], [r - 0.003, -0.002], [r, 0.001], [r * 0.8, 0.023], [0.06, 0.086], [0.036, 0.10], [0.03, 0.17], [0, 0.17]], n, { mat: 'enamel' }).outward(); g.F.forEach((f: any, i: number) => { if (i < 3 * n) f.mat = 'shadeinside'; }); m.add(g);
  m.add(kit.ellipsoid([0, 0.045, 0], [0.031, 0.040, 0.031], { seg: 16, rings: 10, mat: 'bulb' })); m.add(kit.tube([[0, 0.165, 0], [0, drop / 2, 0], [0, drop, 0]], 0.0035, { sides: 8, mat: 'cord' })); return m.part('pendant');
}
export const pendantPanel = ({ r = 0.19 } = {}) => r * 0.80;   // half the side of the square its light leaves by, for the bake
// hand tools on a rail, hung by their bows and handles; the wall behind it at z = 0, the rail's middle at y = 0
export function toolRail(kit: Kit, rand: () => number, { w = 1.05 } = {}): Mesh {
  const m = new kit.Mesh(); for (const y of [0, -0.34]) m.add(kit.beam(w, 0.085, 0.022, { grain: [1, 0, 0], mat: 'oak', r: 0.004, seg: [3, 1, 1], rand }).move(0, y, 0.012));
  const hang = (part: Mesh, x: number, y = -0.012, lean = 0) => { m.add(part.rot('x', 90).rot('z', -90 + lean).move(x, y, 0.036)); m.add(kit.tube([[x, y - 0.012, 0.02], [x, y - 0.012, 0.055], [x, y + 0.006, 0.06]], 0.0028, { sides: 6, mat: 'iron' })); };
  hang(jacks(kit, { long: 0.38 }), -w / 2 + 0.09, -0.004, 1.5); hang(jacks(kit, { long: 0.33, open: 0.04 }), -w / 2 + 0.21, -0.004, -2); hang(jacks(kit, { long: 0.29, open: 0.07, mat: 'wornsteel' }), -w / 2 + 0.33, -0.004, 1);
  hang(tweezers(kit, { long: 0.26 }), -w / 2 + 0.43, -0.004, -1); hang(tweezers(kit, { long: 0.21, mat: 'wornsteel' }), -w / 2 + 0.50, -0.004, 2);
  for (const [x, l] of [[0.10, 1], [0.24, -2]]) m.add(paddle(kit, rand).rot('x', 90).rot('z', 90 + l).move(x, -0.50, 0.034)); { const c = kit.lathe([[0.012, 0.0], [0.05, 0.002], [0.075, 0.02], [0.082, 0.05], [0.074, 0.05], [0.067, 0.026], [0.045, 0.012], [0, 0.010]], 24, { mat: 'burntwood', axis: 'z' }); m.add(c.move(0.40, -0.06, 0.02)); }
  { const N = 60, a: number[][] = []; for (let i = 0; i <= N; i++) { const t = i / N * TAU * 3.2; a.push([0.40 + (0.085 + 0.006 * Math.sin(i)) * Math.sin(t), -0.36 - 0.105 * Math.cos(t), 0.03 + 0.006 * i / N * 3]); } m.add(kit.tube(a, 0.006, { sides: 7, mat: 'hose' })); }
  return m.part('tools');
}
