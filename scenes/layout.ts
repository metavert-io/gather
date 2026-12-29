// Where everything stands. Metres, y up; the surface under the finished bowl is y = 0 and the bowl's axis is x = z = 0, so the
// floor is at -FLOOR. The camera looks toward -z.
export const FLOOR = 0.9;
export const ROOM = { x0: -3.3, x1: 3.4, z0: -3.7, z1: 2.6, high: 3.4 };
// what is made (scenes/parts.ts) and where: at [x, z] (or [x, y, z]), turned by degrees about y
// near: on or under the table; mid: the fires and what stands about them, which have a finer light map; the rest are far
export const THINGS: { part: string; at: number[]; turn?: number; near?: boolean; mid?: boolean; opts?: any }[] = [
  { part: 'furnace', mid: true, at: [1.28, -2.0], turn: -26, opts: { sill: 0.75, mouth: 0.135, straight: 0.10 } },
  { part: 'rest', mid: true, at: [1.005, -1.74], turn: -26, opts: { h: 0.82 } },
  { part: 'shelves', at: [-2.95, -1.7], turn: 80, opts: {} },
  // to the right of it the second fire, the glory hole, where a piece is heated again: its doors nearly shut, the light of it in the gap
  { part: 'gloryHole', mid: true, at: [2.72, -1.62], turn: -46, opts: { long: 0.8 } },
  { part: 'rest', mid: true, at: [2.38, -1.27], turn: -46, opts: { h: 0.99 } },
  // along the right wall: pipes in their rack, tools on a rail under a lamp, the gas
  { part: 'pipeRack', mid: true, at: [3.20, -2.86], turn: -90, opts: { w: 0.8, n: 9 } },
  { part: 'toolRail', mid: true, at: [3.395, 0.98, -2.62], turn: -90, opts: {} },
  { part: 'pendant', mid: true, at: [3.08, 1.28, -2.26], opts: { drop: 1.2 } },
  // a second lamp before the furnace, where one stands to gather: it shows its bricks, its doors and its hood
  { part: 'pendant', mid: true, at: [0.80, 1.30, -1.02], opts: { drop: 1.2 } },
  { part: 'run', mid: true, at: [0, 0, 0], opts: { path: [[3.355, 1.42, -3.69], [3.355, 1.42, -1.72], [3.355, 0.60, -1.72], [3.17, 0.60, -1.72]], valves: [2.55] } },
  { part: 'run', mid: true, at: [0, 0, 0], opts: { path: [[1.62, 1.42, -3.665], [3.355, 1.42, -3.665]] } },
  { part: 'run', mid: true, at: [0, 0, 0], opts: { path: [[3.365, 2.4, -1.50], [3.365, 0.72, -1.50], [3.365, 0.72, -1.2]], r: 0.009, mat: 'galvanised' } },
  { part: 'marver', at: [0.12, 0.02], near: true, opts: { w: 1.9, d: 1.25, h: FLOOR - 0.022 } },
  { part: 'strip', at: [-0.66, 0.60, -0.50], opts: { aim: [0.06, 0, 0.13], long: 0.30, wide: 0.03, drop: 1.7 } },
  // left where they were last used
  { part: 'jacks', at: [1.02, -0.022, -0.02], turn: 200, near: true, opts: {} },
  { part: 'bench', at: [-1.75, -1.5], turn: 28, opts: {} },
  { part: 'bucket', at: [0.35, -1.75], opts: {} },
];
// The window stands behind the bowl, and comes down below the table: glass shows what is behind it, and blue glass is dead in
// firelight and alive against an evening sky.
export const WINDOW = { at: [-0.10, 0.28 - FLOOR, ROOM.z0], w: 2.3, h: 2.6, across: 5, up: 7, deep: 0.32 };
// Light, in cd/m^2 (linear sRGB). The furnace's mouth is a black body at 1,150 C; the window a clear sky after sunset; the strip light
// about 5,800 K, cool like the window it hangs beside, 300 cd toward the stone; the room's own light a tube on the ceiling behind the
// camera, enough for the whites to be white and for the dark to have something in it (all but the first chosen). The strip has a grid over it, as a
// photographer's would: aimed just in front of the bowl, its light falls away behind it, so the glass runs from bright to deep (chosen).
export const LIGHT = { fire: { celsius: 1150 }, pendant: { cdm2: 4200, tint: [1.62, 0.92, 0.38] }, window: { cdm2: 230, tint: [0.50, 0.76, 1.38] }, lamp: { cdm2: 36000, tint: [1.108, 0.976, 0.917], focus: 14 }, room: { cdm2: 2400, tint: [1.181, 0.966, 0.802], at: [0.1, 2.25, 1.35], w: 1.2, d: 0.12 } };
// the round stone the finished bowl turns on: its top is y = 0 (w and d: the square its light is worked out over). It is wide enough that its
// far edge stands clear above the bowl's lip as one looks down at it: seen through the wall, that edge made the bowl look half full
export const SLAB = { at: [0, 0], r: 0.42, w: 0.84, d: 0.84, thick: 0.022 };
// The annealing oven (scenes/kiln.ts), in the room's own frame, metres. front: the plane of its mouth, which faces the window; its inside: 2 x half wide, from floor to roof, `deep`; shelf: the level the glass stands on, which is the top of the white fibre pad (`pad`: its middle, x and z, half its
// width and its depth, how thick) on a slab of ceramic; rows: how high each wire runs round three of its walls, in a groove [high, deep]; wires: how far behind the front they begin; glows: how hot they are at full power, C, and how much of a groove they hide. frame: the steel round the front, `wide`.
// door: 2 x half wide, from low to high as it hangs shut; thick, and how far off the front its lining is. It goes straight up (at most by `rises`), as on the ovens that are sold for putting a piece in on its rod: it runs in two rails (rails: x of their middle, from low to high; shaft: how high the shaft over them is; chains: x of the two chains
// from that to the door), and is balanced by an iron weight on the shaft's end (weight: x, and y of its middle while the door is shut; its radius; half its length), so that it stays where it is let go of. controller: the middle of its face; chalk: what is written on the door, and where
export const KILN = {
  x: 0, front: 1.70, half: 0.30, floor: -0.028, roof: 0.500, deep: 0.60, shelf: 0, pad: { at: [0, 2.0245], half: [0.250, 0.2655], thick: 0.010 }, rows: [0.105, 0.185, 0.265, 0.345], groove: [0.015, 0.015], wires: 0.040, glows: 900, hides: 0.6,
  frame: { wide: 0.048, half: 0.452, low: -0.178, high: 0.652 }, door: { half: 0.372, low: -0.054, high: 0.606, thick: 0.092, off: 0.006, rises: 0.570 },
  rails: { x: 0.391, low: -0.130, high: 1.235, shaft: 1.300, chains: 0.300 }, weight: { x: 0.512, y: 0.985, r: 0.042, half: 0.150 },
  controller: { at: [-0.560, 0.315, 1.690], w: 0.165, h: 0.215, deep: 0.085 }, chalk: { x: 0.296, y: 0.400, high: 0.105, in: '18:30', out: '8:25' },
};
