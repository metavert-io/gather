// The finished bowl where it stands, on the stone or on the oven's pad: the light it bends, and the shade it casts on what has bounced round the room. All of it follows from the bowl's own outline, and is fitted
// again to every other bowl (fit): the shaders stay as they are.
//   createStanding(renderer, { rec, piece, skin, glass (as createGlass gave it), shop, colour (its glass), metals: { name: flecks as createGlass has them } (what may lie in it, wear(name) or none) })
//     -> { REST, caustics, sunned, unsent({ point, normal }), names (of the lamps whose light it bends), RAISED, foot (where its foot is on the oven's pad), fit(), dye(colour), clears(passes, films), wear(metal), onPad(pose), seenLeaning(sun, along) }
//     REST: { y: how far its own zero is above what it stands on, r: how wide the ring is that it stands on, high, wide (m) }: always the same object, for the shots hold on to it
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { createGlassCaustics } from 'daedala/solvers/glasscaustics';
import { transmitted } from 'daedala/solvers/glassoptics';
import { refuse } from './refuse.js';
import { createSunned } from './sunned.js';

const { dot, exp, float, length, max, min, mix, smoothstep, sqrt, uniform, vec3 } = TSL;

export function createStanding(renderer, { rec, piece, skin, glass: bare, shop, colour, metals = {}, ...rest }) {
  refuse('createStanding', rest); const REST = { y: 0, r: 0, high: 0, wide: 0 }, pose = new THREE.Matrix4(), sources = shop.sources(), names = sources.map(s => s.name); let stands = [];
  const stand = () => { piece.show(rec.meta.times.at(-1)); const own = skin.refresh().outline(); REST.y = -Math.min(...own.map(p => p.y)); stands = own.map(p => ({ r: p.r, y: p.y + REST.y })); REST.r = Math.max(...stands.filter(p => p.y < 0.0004).map(p => p.r)); REST.high = Math.max(...stands.map(p => p.y)); REST.wide = Math.max(...stands.map(p => p.r)); pose.makeTranslation(0, REST.y, 0); }; stand();
  // (the metal that it wears stops the light that would come through there: each kind there is may be worn or not)
  const worn = Object.fromEntries(Object.keys(metals).map(k => [k, uniform(0)])), glass = { ...bare, parts: { ...bare.parts, flecks: Object.entries(metals).map(([k, f]) => ({ ...f, within: at => f.within(at).mul(worn[k]) })) } };
  const { N, M } = rec.meta, inside = () => rec.shape.r[(N + 1) * (M + 1) - 1];
  const caustics = createGlassCaustics(renderer, { glass, pose, sources, net: 112, size: 0.92, blur: 0.0012 }).trace(), cast = (n, p) => (n === 'lamp' ? caustics.node('lamp', p).add(caustics.node('lamp2', p)).mul(0.5) : caustics.node(n, p));
  // (how much of the view up from the stone it fills: a disc as wide as the bowl, hung at HUNG of its height; chosen)
  const HUNG = 0.324, wide = uniform(0), high = uniform(0), fills = p => { const r2 = dot(p.xz, p.xz).toVar(), h2 = high.mul(high).toVar(), w2 = wide.mul(wide).toVar(), a = r2.add(h2).add(w2).toVar(); return float(0.5).mul(float(1).sub(r2.add(h2).sub(w2).div(sqrt(a.mul(a).sub(r2.mul(w2).mul(4)))))); };
  const lets = (glass, other = null, share = 0) => { const a = transmitted(glass, 0.00016), b = other && transmitted(other, 0.00016); return a.map((v, i) => (b ? v + (b[i] - v) * share : v) * 0.62); }, through = uniform(new THREE.Vector3(...lets(colour)));
  // (all this was set for the film's bowl, whose wall is blue and white nearly all over. One that lets more light through than that has less of a shade under it, and none at all is left of a pool that would be black under clear glass: CLEAR is what the three of these come to there: all chosen, beside photographs of clear bowls on a table. clear: how far a bowl is on the way from the one to the other)
  const CLEAR = { through: 0.86, under: 0.85, touches: 0.78 }, toward = (a, b) => a + (b - a) * clear, bright = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b; let clear = 0, dyed = [colour], passes = [1, 1, 1];
  // (and how much of it the lowest centimetre of its wall fills, which rounds off over the stone and leaves a wedge there that hardly any light gets into: by rays from the stone, against the bowl's own outline: half as far out as wedge.x m from its middle, and falling off over wedge.y. What light comes there comes
  // through the thick foot: UNDER of it; chosen. Without that the bowl seemed to float)
  const RAISED = uniform(0), BLACK = { under: 0.35, touches: 0.30 }, UNDER = uniform(BLACK.under), wedge = uniform(new THREE.Vector2(0.03, 0.003)), wedged = () => {   // (RAISED: how far its foot is over what it stands on, m, while it is lifted or set down: then light comes in under it)
    const low = stands.reduce((b, p, i) => (p.y < stands[b].y ? i : b), 0), up = []; for (const p of stands.slice(low)) if (!up.length || p.y > up.at(-1).y) up.push(p); const rows = up.filter(p => p.y < 0.010 && p.y > 0), n = 256;
    const seen = at => { let hits = 0; for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, a = 2 * Math.PI * (i * 0.61803398875 % 1), side = Math.sqrt(u / (1 - u)); if (rows.some(({ r, y }) => Math.hypot(at + side * Math.cos(a) * y, side * Math.sin(a) * y) < r)) hits++; } return hits / n; };
    const where = share => { let a = 0, b = piece.bounds.x; for (let i = 0; i < 12; i++) { const c = (a + b) / 2; if (seen(c) > share) a = c; else b = c; } return (a + b) / 2; }; return [where(0.5), Math.max((where(0.27) - where(0.73)) / 2, 1e-4)]; };
  const under = p => float(1).div(exp(length(p.xz).sub(wedge.x).div(wedge.y)).add(1)).mul(smoothstep(0.012, 0, RAISED));
  // (and of what comes through the glass itself, TOUCHES is left where the gap under its rounded edge is less than half a millimetre high, and all of it from where that is 6 mm: the nets that follow that light have cells 2 mm wide, and lay it even in a gap that is thinner. Chosen, beside the dark line round the foot in caustics/02 and 06 of the reference photographs)
  const TOUCHES = uniform(BLACK.touches), near = uniform(new THREE.Vector2(0.03, 0.04)), gap = y => stands.findLast(p => p.y < y).r, contact = p => mix(TOUCHES, float(1), max(smoothstep(near.x, near.y, length(p.xz)), smoothstep(0, 0.006, RAISED)));
  const outer = uniform(new THREE.Vector3(0.03, 0.1, 0.1));   // (the ring that it stands on, how wide it is at its widest, and how high that is: how far from the stone what the stone mirrors of it is)
  const sunned = createSunned(renderer, { glass, up: REST.y, outline: stands, inside: inside(), sun: shop.sun });
  // What the shop's light counts as thrown back up by the stone in the sun, and is not: light over pi, to be taken off. It takes the sun to lie on all of the stone, and the stone to be as bright as the one that the shop was lit with. But under the wall that is turned away from the sun lies the bowl's own shadow: a place on it 1 cm over the
  // stone gets 97 % of its light from below from there, at half its height 74 %, just under the rim 62 %. (Lit by the sun on it, the white lines on that side were a fifth brighter than they are, and brighter than the table)
  // (thrown: that of it which is one for all of a picture: worked out at the corners of what is drawn, not at every place of it)
  const { sun, oven } = shop, STONE = 0.6, thrown = TSL.varying(sun.lux.mul(oven.lit.all).mul(max(sun.way.y, 0)).mul(shop.sunThrough(vec3(0))).mul(vec3(...shop.meta.looks.slab.albedo)).mul(0.75 / Math.PI).mul(oven.on.oneMinus())), unsent = ({ point: p, normal: n }) => { const e = vec3(0).toVar(); TSL.If(sun.lux.y.greaterThan(0), () => { e.assign(thrown.mul(float(0.5).sub(n.y.mul(0.5))).mul(float(1).sub(sunned.below({ p, n }).mul(STONE)))); }); return e; };
  // On the oven's pad: what it keeps off the light that goes round in there, as it comes down to it and tips over (a ball as big as it is, its middle at `body`; and it is dark close to where it touches, `rim`), and as it stands on it (on), the same as on the stone
  const PAD = { on: uniform(0), foot: uniform(new THREE.Vector3()), body: uniform(new THREE.Vector3()), rim: uniform(new THREE.Vector3()) }, BALL = 0.088, dims = p => mix(vec3(1), through, fills(p)).mul(mix(float(1), UNDER, under(p)));
  const pad = { round: p => { const d = PAD.body.sub(p).toVar(), far = length(d).toVar(), kept = min(float(BALL * BALL).div(far.mul(far)).mul(max(d.y.div(far), 0)), 0.95), close = length(p.sub(PAD.rim)).toVar(), q = p.sub(PAD.foot).toVar(); return mix(mix(vec3(1), through, kept).mul(float(1).sub(exp(close.div(-0.006)).mul(0.60)).sub(exp(close.div(-0.022)).mul(0.25))), dims(q).mul(contact(q)), PAD.on); }, sun: p => mix(float(1), contact(p.sub(PAD.foot)), PAD.on) };
  shop.finish({ pad, caustics: cast, shade: dims, add: p => shop.glowOn({ point: p, normal: vec3(0, 1, 0) }), shadeOfBowl: p => smoothstep(0.03, wide, length(p.xz)), contact, sun: sunned, dark: STONE, honed: 0.66, stands: { glass: () => piece.glasses.find(g => g.mesh.parent) ?? bare, foot: outer.x, wide: outer.y, high: outer.z, lift: RAISED } });   // (a darker, coarser stone than the older page's, so that the white threads are the whitest thing on it, and it does not blind one with the sun)
  const measure = () => { outer.value.set(REST.r, REST.wide, stands.find(p => p.r >= REST.wide).y); wide.value = piece.bounds.x; high.value = HUNG * REST.high; wedge.value.set(...wedged()); near.value.set(gap(0.0005), gap(0.006)); if (near.value.y < near.value.x + 1e-4) near.value.y = near.value.x + 1e-4; }; measure();
  const shades = () => { through.value.set(...lets(...dyed).map((v, i) => toward(v, passes[i] * CLEAR.through))); UNDER.value = toward(BLACK.under, CLEAR.under); TOUCHES.value = toward(BLACK.touches, CLEAR.touches); };
  const leant = new THREE.Quaternion(), at_ = new THREE.Vector3();
  return {
    REST, caustics, sunned, unsent, names, RAISED, foot: PAD.foot,
    // another bowl stands there now: the last moment of the recording that plays. (What the glass has on it, its colour and its rods, is as the glass is set)
    fit() { stand(); measure(); caustics.fit(pose).trace(); sunned.fit({ up: REST.y, outline: stands, inside: inside() }); },
    // (other, share: the second of two glasses, and how much of the colour is that)
    dye(glass, other = null, share = 0) { dyed = [glass, other, share]; shades(); sunned.again(); },
    // (passes: how much of white light gets through its wall on the whole, [r, g, b]; films: and through the film's)
    clears(now, films) { passes = now; clear = Math.min(Math.max((bright(now) - bright(films)) / (1 - bright(films)), 0), 1); shades(); },
    wear(metal) { for (const k in worn) worn[k].value = k === metal ? 1 : 0; sunned.again(); },
    // (where the sun is for a bowl that still leans a little as it is set down: its pattern is worked out for one that stands upright)
    seenLeaning({ up, round }, along) { const u = up * Math.PI / 180, r = round * Math.PI / 180; if (along.y > 1 - 1e-9) return { up: u, round: r }; const w = at_.set(Math.sin(r) * Math.cos(u), Math.sin(u), -Math.cos(r) * Math.cos(u)).applyQuaternion(leant.setFromUnitVectors(along, new THREE.Vector3(0, 1, 0))); return { up: Math.asin(w.y), round: Math.atan2(w.x, -w.z) }; },
    onPad(pose, up = new THREE.Vector3()) { const { at, along } = pose, foot = -REST.y, rim = stands.reduce((a, b) => (b.r > a.r ? b : a)), low = (r, y) => up.set(0, 1, 0).addScaledVector(along, -along.y).setLength(along.y > 0.99999 ? 0 : -r).addScaledVector(along, y).add(at).clone(), a = low(rim.r, rim.y - REST.y), b = low(stands[0].r + 0.040, foot); PAD.on.value = THREE.MathUtils.smoothstep(along.y, 0.985, 0.9995); PAD.foot.value.copy(along).multiplyScalar(foot).add(at); RAISED.value = Math.max(PAD.foot.value.y - 0.001, 0); PAD.body.value.copy(along).multiplyScalar(-0.078).add(at); PAD.rim.value.copy(a.y < b.y ? a : b); },
  };
}
