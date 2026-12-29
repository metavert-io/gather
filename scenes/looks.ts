// What each material is: its colour (linear sRGB albedo, for the light that bounces off it and for the page until a texture
// says more), how rough, whether metal. Values are typical of the real thing (chosen).
// `glow` (cd/m^2, linear sRGB) is light a thing gives of itself: the bulb, the figures on the furnace.
export const LOOKS: Record<string, { albedo: number[]; rough: number; metal?: number; glow?: number[] }> = {
  // (all chosen: common red bricks, burnt ones, buff ones; whitewash gone grey; gas pipe is painted yellow)
  brickdark: { albedo: [0.15, 0.075, 0.055], rough: 0.92 }, brickburnt: { albedo: [0.055, 0.042, 0.04], rough: 0.85 }, brickpale: { albedo: [0.36, 0.25, 0.15], rough: 0.92 }, blanket: { albedo: [0.50, 0.47, 0.42], rough: 1 },
  sheet: { albedo: [0.27, 0.26, 0.25], rough: 0.5, metal: 0.35 }, screen: { albedo: [0.27, 0.26, 0.25], rough: 0.5, metal: 0.35 }, casing: { albedo: [0.16, 0.18, 0.17], rough: 0.5 }, black: { albedo: [0.012, 0.012, 0.012], rough: 0.4 }, brass: { albedo: [0.42, 0.29, 0.12], rough: 0.4, metal: 0.8 },
  gaspipe: { albedo: [0.46, 0.27, 0.025], rough: 0.5 }, leverred: { albedo: [0.34, 0.03, 0.02], rough: 0.4 }, hose: { albedo: [0.20, 0.03, 0.025], rough: 0.6 },
  bulb: { albedo: [0.5, 0.5, 0.5], rough: 0.5, glow: [9000, 5000, 1900] }, shadeinside: { albedo: [0.6, 0.58, 0.52], rough: 0.6, glow: [560, 310, 118] }, figures: { albedo: [0.05, 0.01, 0.01], rough: 0.5, glow: [420, 42, 8] }, lampgreen: { albedo: [0.02, 0.05, 0.02], rough: 0.4, glow: [12, 110, 30] },
  chalk: { albedo: [0.70, 0.69, 0.66], rough: 1 },
  slab: { albedo: [0.50, 0.475, 0.435], rough: 0.5 },
  fire: { albedo: [0.7, 0.6, 0.5], rough: 1 },
  // (the second fire: four fifths of a black body at 1,150 C, as the light it throws in bake.mjs)
  glory: { albedo: [0.7, 0.6, 0.5], rough: 1, glow: [8198, 1194, 0] },
  default: { albedo: [0.3, 0.3, 0.3], rough: 0.8 },
  // (the annealing oven: soft firebrick, cream (from a photograph of one, planning notes: reference/annealer/02); its white packing, and a pad of the same; the ceramic slab in it; its door's sheet, painted dark long ago and dulled by heat; the controller's plate and keys)
  softbrick: { albedo: [0.70, 0.645, 0.545], rough: 1 }, fibre: { albedo: [0.72, 0.70, 0.64], rough: 1 }, shelfstone: { albedo: [0.60, 0.55, 0.47], rough: 0.95 }, pad: { albedo: [0.72, 0.70, 0.645], rough: 1 }, chain: { albedo: [0.10, 0.095, 0.09], rough: 0.45, metal: 0.8 }, weight: { albedo: [0.05, 0.048, 0.047], rough: 0.55, metal: 0.7 }, doorsteel: { albedo: [0.128, 0.134, 0.146], rough: 0.42, metal: 0.40 }, plate: { albedo: [0.016, 0.016, 0.018], rough: 0.35 }, key: { albedo: [0.34, 0.33, 0.31], rough: 0.5 },
  wall: { albedo: [0.30, 0.25, 0.20], rough: 0.95 }, plaster: { albedo: [0.42, 0.39, 0.34], rough: 0.9 }, floor: { albedo: [0.17, 0.155, 0.14], rough: 0.7 }, boards: { albedo: [0.09, 0.065, 0.045], rough: 0.9 },
  furnacebrick: { albedo: [0.26, 0.13, 0.08], rough: 0.92 }, mortar: { albedo: [0.24, 0.21, 0.18], rough: 0.95 }, firebrick: { albedo: [0.55, 0.42, 0.28], rough: 0.92 }, glazedbrick: { albedo: [0.26, 0.17, 0.10], rough: 0.8 }, refractory: { albedo: [0.34, 0.285, 0.22], rough: 0.95 }, throat: { albedo: [0.6, 0.5, 0.4], rough: 0.95 },
  iron: { albedo: [0.055, 0.047, 0.042], rough: 0.6, metal: 0.6 }, castiron: { albedo: [0.05, 0.048, 0.047], rough: 0.55, metal: 0.7 }, drum: { albedo: [0.075, 0.065, 0.06], rough: 0.6, metal: 0.6 }, galvanised: { albedo: [0.27, 0.28, 0.29], rough: 0.62, metal: 0.8 }, marver: { albedo: [0.115, 0.112, 0.110], rough: 0.32, metal: 1 }, wornsteel: { albedo: [0.35, 0.34, 0.33], rough: 0.25, metal: 1 }, toolsteel: { albedo: [0.24, 0.23, 0.22], rough: 0.32, metal: 1 }, paintedsteel: { albedo: [0.05, 0.06, 0.055], rough: 0.5 }, pipe: { albedo: [0.18, 0.17, 0.16], rough: 0.35, metal: 1 }, grip: { albedo: [0.05, 0.045, 0.04], rough: 0.8 },
  oak: { albedo: [0.20, 0.125, 0.065], rough: 0.75 }, darkwood: { albedo: [0.075, 0.05, 0.032], rough: 0.8 }, burntwood: { albedo: [0.035, 0.026, 0.02], rough: 0.85 },
  water: { albedo: [0.02, 0.025, 0.025], rough: 0.05 }, enamel: { albedo: [0.03, 0.06, 0.05], rough: 0.25 }, paper: { albedo: [0.30, 0.25, 0.18], rough: 0.9 }, scorched: { albedo: [0.15, 0.115, 0.08], rough: 0.95 }, cord: { albedo: [0.03, 0.03, 0.03], rough: 0.9 },
  jarblue: { albedo: [0.02, 0.05, 0.22], rough: 0.2 }, jaramber: { albedo: [0.35, 0.12, 0.02], rough: 0.2 }, jarwhite: { albedo: [0.6, 0.58, 0.52], rough: 0.3 }, jardark: { albedo: [0.05, 0.045, 0.04], rough: 0.2 },
};
