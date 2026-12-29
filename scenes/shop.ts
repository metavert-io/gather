// The hot shop: the parts where the layout puts them, the room round them, and a second set of texture coordinates for its light.
//   near: what stands within reach of the camera; mid: the fires and what is about them; far: the rest; kiln: the annealing oven behind the camera, and door: its door, shut. Each has mat and part on its prims, uv in metres, uv1 for light.
import { graph } from 'daedala';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { kiln, kilnDoor } from './kiln.ts';
import * as S from './parts.ts';
import { FLOOR, ROOM, SLAB, THINGS, WINDOW } from './layout.ts';

const made = createHash('sha256').update(['./parts.ts', './kiln.ts', './layout.ts', './shop.ts'].map(f => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n')).digest('hex').slice(0, 16);

function room(kit: any, rand: () => number, right: boolean) {
  let m = new kit.Mesh(); const { x0, x1, z0, z1, high } = ROOM, y0 = -FLOOR, y1 = y0 + high;
  const flat = (rows: number[][][], mat: string, uv: (p: number[]) => number[]) => m.grid(rows, mat, { uv: rows.map(r => r.map(uv)) });
  const span = (a: number, b: number, step: number) => { const n = Math.max(1, Math.round(Math.abs(b - a) / step)); return Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n); };
  if (right) { flat(span(y0, y1, 0.5).map(y => span(z0, z1, 0.5).map(z => [x1, y, z])), 'wall', p => [p[2], p[1]]); return m.part('room'); }   // (the wall behind the glory hole is lit as finely as what hangs on it)
  // the back wall, with the window's opening and its reveal
  const wx0 = WINDOW.at[0] - WINDOW.w / 2, wx1 = WINDOW.at[0] + WINDOW.w / 2, wy0 = WINDOW.at[1], wy1 = wy0 + WINDOW.h;
  const wall = (a: number, b: number, c: number, d: number) => flat(span(c, d, 0.5).map(y => span(a, b, 0.5).map(x => [x, y, z0])), 'wall', p => [p[0], p[1]]);
  wall(x0, wx0, y0, y1); wall(wx1, x1, y0, y1); wall(wx0, wx1, y0, wy0); wall(wx0, wx1, wy1, y1);
  const zb = z0 - WINDOW.deep, rev = (a: number[], b: number[], u: (p: number[]) => number[]) => flat([[a, b], [[a[0], a[1], zb], [b[0], b[1], zb]]], 'plaster', u);
  rev([wx0, wy1, z0], [wx0, wy0, z0], p => [p[2], p[1]]); rev([wx1, wy0, z0], [wx1, wy1, z0], p => [p[2], p[1]]); rev([wx1, wy1, z0], [wx0, wy1, z0], p => [p[0], p[2]]); rev([wx0, wy0, z0], [wx1, wy0, z0], p => [p[0], p[2]]);
  flat(span(y0, y1, 0.5).map(y => span(z1, z0, 0.5).map(z => [x0, y, z])), 'wall', p => [p[2], p[1]]);
  flat(span(y0, y1, 0.5).map(y => span(x1, x0, 0.5).map(x => [x, y, z1])), 'wall', p => [p[0], p[1]]);
  flat(span(z1, z0, 0.5).map(z => span(x0, x1, 0.5).map(x => [x, y0, z])), 'floor', p => [p[0], p[2]]);
  flat(span(z0, z1, 0.5).map(z => span(x0, x1, 0.5).map(x => [x, y1, z])), 'boards', p => [p[2], p[0]]);
  // roof beams
  for (let z = z0 + 0.7; z < z1; z += 1.35) m.add(kit.beam(x1 - x0, 0.22, 0.14, { grain: [1, 0, 0], r: 0.008, seg: [8, 1, 1], mat: 'darkwood', rand }).move((x0 + x1) / 2, y1 - 0.13, z));
  return m.part('room');
}

export function buildShop(g: any) {
  // (which set is a setting, not a captured value: the cache tells them apart by their settings)
  const code = ({ kit, params: { set } }: any) => {
    if (set === 'kiln') return kiln(kit, S.random(23)); if (set === 'door') return kilnDoor(kit, S.random(29)); const m = new kit.Mesh(), rand = S.random({ near: 11, mid: 5, far: 5 }[set as 'near' | 'mid' | 'far']);
    if (set !== 'near') m.add(room(kit, rand, set === 'mid')); if (set === 'far') m.add(S.steelWindow(kit, WINDOW).move(WINDOW.at[0], WINDOW.at[1], WINDOW.at[2]));
    for (const t of THINGS) { const seed = S.random(t.part.length * 97 + Math.round(t.at[0] * 100)); if ((t.near ? 'near' : t.mid ? 'mid' : 'far') !== set) continue; const [x, y, z] = t.at.length === 3 ? t.at : [t.at[0], -FLOOR, t.at[1]], f = (S as any)[t.part], opts = t.opts?.aim ? { ...t.opts, ...S.aimed(t.at, t.opts.aim) } : t.opts, p = f.length > 2 || /rand/.test(f.toString().slice(0, 60)) ? f(kit, seed, opts) : f(kit, opts); m.add((opts?.aim ? p : p.rot('y', t.turn ?? 0)).move(x, y, z)); }
    if (set === 'near') m.add(S.disc(kit, SLAB).move(SLAB.at[0], 0, SLAB.at[1]));
    return m;
  };
  const near = g.uv('near', g.generate('near_mesh', { params: { made, set: 'near' }, code }), { name: 'uv1', resolution: 1024, padding: 3 });
  const mid = g.uv('mid', g.generate('mid_mesh', { params: { made, set: 'mid' }, code }), { name: 'uv1', resolution: 2048, padding: 2, angle: 50 });
  const far = g.uv('far', g.generate('far_mesh', { params: { made, set: 'far' }, code }), { name: 'uv1', resolution: 1024, padding: 2, angle: 50 });
  const oven = g.uv('kiln', g.generate('kiln_mesh', { params: { made, set: 'kiln' }, code }), { name: 'uv1', resolution: 1024, padding: 2, angle: 50 }), door = g.uv('door', g.generate('door_mesh', { params: { made, set: 'door' }, code }), { name: 'uv1', resolution: 512, padding: 2, angle: 50 });
  return { near, mid, far, kiln: oven, door };
}
export default graph('shop', g => { const { near, mid, far, kiln, door } = buildShop(g); g.output(near, mid, far, kiln, door); });
