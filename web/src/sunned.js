// The finished bowl in low sun: the shadow it throws on the stone, and in it the light that comes through the glass, bent and coloured by what it crossed. The light is followed as the lamps' is (daedala's
// glasscaustics, a net of rays from each point of the source), but the sun moves, and that solver keeps its sources where they were at the start. So it is given one that stands still, FAR off and SET above
// the level, and the glass is leaned toward or away from it instead (its U.toLocal); what comes out of the glass is put back upright before it lands (its U.toWorld), and on a sheet of its own, off to
// one side of the shadow that the solver itself would take away for its own sun: that shadow is worked out here, from the bowl's outline. The bowl is round: a sun that goes round it only turns its colours.
// The net is coarse, and where rays part ways it leaves an edge as jagged as its cells. So many of them are laid over one another, each a part of a cell aside of the last and turned about the line to the sun,
// which takes the light from other points of it as well. They are not followed all at once, which took 2.5 ms of every frame, but one with every picture; and what lies on the stone is the mean of the last few: of as many as the sun has not moved on by more than half its own width since (SLIP), a few where it runs, many
// where it creeps or stands still (fine: or the film does). All at once only where the sun comes up, or the film has been put to another moment.
//
// createSunned(renderer, { glass, up (m: how far the glass's own zero stands above the stone), outline: [{ r, y }] (its outer skin where it stands, y from the stone up), inside (m: how wide its mouth is), sun (the shop's) })
// The same light falls on the bowl's own inside before it comes to the stone: on the wall that is turned away from the sun, what has come through the one across from it, as on a screen: its spots of colour, the gaps between them, the shadows of its white lines, and the light its unevenness has gathered.
// The white lines there are seen by it, from behind. (By one mean colour for all of it they were one even white, and looked painted on.) The solver tells that too (its source's `inside`); it is kept beside what lies on the stone, on the right half of the same sheet, as one would see it from the sun.
//
//   -> { left(p, soft), within({ p, n }), below({ p, n }) (how much of the sun lies, on the whole, on what of the stone a place on the bowl sees), update({ up, round, spin, at, fine }) }   (as the shop wants them; up, round: where the sun is, radians; at: where the middle of its foot is: on the stone, or on the oven's shelf, or a little over either while it is lifted or set down; what it throws lies on the plane y = 0, farther off the higher it is held)
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { createGlassCaustics } from 'daedala/solvers/glasscaustics';
import { refuse } from './refuse.js';

const { Fn, If, Loop, abs, clamp, dot, float, int, length, log2, max, min, mix, smoothstep, sqrt, texture, uniform, uniformArray, uv, vec2, vec3, vec4 } = TSL;
const FAR = 10, SET = 20 * Math.PI / 180, ASIDE = 3, SIZE = 0.30, RES = 512, NET = 96, RINGS = 15, FEW = 3, MANY = 20, SLIP = 0.0045, LEAP = 0.12, SPREADS = 1, MILK = 0.0025;   // (ASIDE: m from the shadow to the sheet; SIZE: how wide that is; FEW, MANY: nets; SLIP: rad; LEAP: rad: the sun has moved farther than that since the last frame: it has just come up, or the film was put to another moment, and all of them are followed at once; SPREADS: light goes a little aside in white glass, by about as much as a line of it is thick: 1, a millimetre of its pattern is one; MILK: m up the wall; both chosen)

export function createSunned(renderer, { glass, up: high, outline, inside: mouth, sun, ...rest }) {
  refuse('createSunned', rest);
  // (the solver's own middle stays where it was put first, whatever glass stands there: `pose` brings each one's to it. mid: how high that is over the glass's own zero)
  const half = sun.half, bounds = () => glass.field.profile.bounds, middle = () => (bounds().y0 + bounds().y1) / 2, broad = () => 2 * Math.hypot(bounds().r, (bounds().y1 - bounds().y0) / 2) * 1.01 / NET, hub = new THREE.Vector3(0, middle() + high, 0), pose = new THREE.Matrix4(), stood_ = new THREE.Matrix4(), top = uniform(0), inside = uniform(0), ball = uniform(new THREE.Vector2());   // (ball: how high over the stone the middle of the ball round it is, and how wide that is, m)
  let mid = 0, wide = 0, cell = 0; const take = () => { mid = middle(); cell = broad(); wide = Math.max(...outline.map(p => p.r)); top.value = outline.at(-1).y; inside.value = mouth; ball.value.set(mid + high, cell * NET / 2); pose.makeTranslation(0, hub.y - mid, 0); stood_.makeTranslation(0, high, 0); }; take();
  // two points of it at a time, one from its inner half and one from its outer
  const toward = new THREE.Vector3(0, Math.sin(SET), -Math.cos(SET)), across = new THREE.Vector3(1, 0, 0), over = new THREE.Vector3(0, Math.cos(SET), Math.sin(SET)), points = [0.5, -0.866].map(r => toward.clone().addScaledVector(across, r * half).normalize().multiplyScalar(FAR).add(hub).toArray());
  const net = createGlassCaustics(renderer, { glass, pose, sources: [{ name: 'sun', points, lines: true, inside: true }], net: NET, size: SIZE, centre: [0, ASIDE], res: RES, blur: 0.0004 });
  // along: how much shorter the sheet is than what lies on it, away from the sun, where a low one draws everything out; mid: what is in its middle; way: the sun's place, as sine and cosine
  const U = { along: uniform(1), mid: uniform(0.15), way: uniform(new THREE.Vector2(0, 1)), sine: uniform(0.4), cosine: uniform(0.9), share: uniform(1), at: uniform(new THREE.Vector3()), lift: uniform(new THREE.Vector2()), soft: uniform(0.01), lean: uniform(new THREE.Vector2()), seen: uniform(new THREE.Matrix4()) };   // (share: that of the net that is laid now, in the mean of all of them. soft: how soft the lip's shadow is, across the mouth, m; lean: how far a line to the sun goes
  // sideways for every metre up; seen: from a place on the bowl to where the sun sees it, on the sheet's right half. Each is one for all of a picture. Worked out on the card, they cost every picture with white lines in it up to a millisecond, whether the sun was up or not)

  const plain = o => new THREE.MeshBasicNodeMaterial({ depthTest: false, depthWrite: false, toneMapped: false, fog: false, ...o }), target = mips => { const t = new THREE.RenderTarget(2 * RES, RES, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, generateMipmaps: mips }); t.texture.colorSpace = THREE.NoColorSpace; return t; };
  // the mean of the nets' light: each one that is laid on it takes its share, and what lay there before keeps the rest
  const pile = target(false), lay = new THREE.QuadMesh(plain({ transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })), half_ = vec2(uv().x.mul(2), uv().y), { cols, rows, of } = net.tiles;
  lay.material.fragmentNode = Fn(() => { const q = half_.toVar(), light = vec3(0).toVar(), laid = q.sub(0.5).mul(SIZE);
    If(q.x.lessThan(1), () => { light.assign(max(net.node('sun', vec3(laid.x, 0, laid.y.add(ASIDE))).sub(1), 0)); }).Else(() => { light.assign(texture(net.texture, q.sub(vec2(1, 0)).add(vec2(...of['sun inside'])).div(vec2(cols, rows))).level(0).rgb); }); return vec4(light.mul(U.share), U.share); })();

  // ---- its shadow: a ring of the outline throws a circle as wide as itself, and the skin between two of them all that lies between their circles; as soft as the ring is far. And in it, what has come through
  const rings = uniformArray(Array.from({ length: RINGS }, () => new THREE.Vector4()), 'vec4'), ringed = () => rings.array.forEach((v, i) => { const q = outline[Math.round(i / (RINGS - 1) * (outline.length - 1))]; v.set(q.r, Math.max(q.y, 0), 0, 0); }); ringed();
  const sheet = target(true), quad = new THREE.QuadMesh(plain()); sheet.texture.anisotropy = 4;
  quad.material.fragmentNode = Fn(() => { const own = texture(pile.texture, uv()).level(0).rgb.toVar(); If(half_.x.lessThan(1), () => {   // (the bowl's inside is as it lies there)
    const q = half_.sub(0.5).mul(SIZE).toVar(), x = q.x, z = q.y.div(U.along).add(U.mid).toVar(), dark = float(0).toVar();
    Loop({ start: int(0), end: int(RINGS - 1), type: 'int', condition: '<' }, ({ i }) => {
      const a = rings.element(i).toVar(), b = rings.element(i.add(1)).toVar(), far = U.cosine.div(U.sine).toVar(), from = a.y.mul(far).toVar(), long = max(b.y.sub(a.y).mul(far), 1e-5).toVar();
      // (the line that touches both circles leans by as much as one is wider than the other; the place on their common axis that lies square under this point)
      const lean = clamp(a.x.sub(b.x).div(long), -0.9999, 0.9999).toVar(), up = sqrt(float(1).sub(lean.mul(lean))).toVar(), k = clamp(z.sub(from).sub(abs(x).mul(lean).div(up)).div(long), 0, 1).toVar(), g = mix(a, b, k).toVar();
      const v = vec2(x, z.sub(from).sub(k.mul(long))).toVar(), l = max(length(v), 1e-5).toVar(), n = v.div(l), soft = g.y.div(U.sine).mul(half).mul(sqrt(n.x.mul(n.x).add(n.y.mul(n.y).div(U.sine.mul(U.sine))))).add(2e-4).toVar();
      dark.assign(max(dark, smoothstep(soft, soft.negate(), l.sub(g.x))));
    });
    // (the solver tells it as a share of what its own sun would give there: told again for this one)
    const D = length(vec3(q.x, hub.y + FAR * Math.sin(SET), q.y.add(ASIDE + FAR * Math.cos(SET)))), k = U.along.mul(FAR * FAR * (hub.y + FAR * Math.sin(SET))).div(D.mul(D).mul(D).mul(U.sine));
    own.assign(own.mul(k).add(float(1).sub(dark))); }); return vec4(own, 1);
  })();

  let stood = null, nets = 0, next = 0, owed = 0;   // (where it stood when last asked; how many nets the mean is of; whose turn it is; and how many more are to take a great share, for it has run and what lies there is from where it stood then)
  const m = new THREE.Matrix4(), aside = new THREE.Vector3(), part = v => v - Math.floor(v) - 0.5;
  // (one half of the sheet at q, `level` times half as fine: 0 the stone, 1 the bowl's inside. Nothing of the other half comes in, however coarse)
  const at_ = (q, side, level) => { const edge = float(level).exp2().mul(0.5 / RES).toVar(), at = clamp(q, edge, float(1).sub(edge)).toVar(); return texture(sheet.texture, vec2(at.x.add(side).mul(0.5), at.y)).level(level).rgb; };
  // p: level with the top of what it stands on; soft: how wide a stretch of that is asked for (m)
  const left = (p_, soft = 0) => {
    const p = vec3(p_.x.sub(U.at.x).add(U.lift.x), 0, p_.z.sub(U.at.z).add(U.lift.y)).toVar(), q = vec2(p.x.mul(U.way.y).add(p.z.mul(U.way.x)), p.z.mul(U.way.y).sub(p.x.mul(U.way.x)).sub(U.mid).mul(U.along)).div(SIZE).add(0.5).toVar(), edge = min(min(q.x, float(1).sub(q.x)), min(q.y, float(1).sub(q.y)));
    return mix(vec3(1), at_(q, 0, log2(max(float(soft).mul(1.5 * RES / SIZE), 1))), smoothstep(0, 0.02, edge));
  };
  return {
    sheet, left,
    // the glass has another colour now, or something else lies in it: all its light is followed again
    again() { stood = null; },
    // or it is another bowl
    fit(o) { ({ up: high, outline, inside: mouth } = o); take(); ringed(); net.fit(pose); stood = null; },
    // The sun on what lies in its walls: straight on, where the skin faces it from outside; on the inside, straight on too where it comes in through the open mouth, and there and below that what the wall across from there has let through. The lip's shadow is as soft as the sun is wide, seen from the
    // wall across from it: over 2 to 3 mm up the wall. The lip is thick and round, and white glass passes light on aside by about as much as a line of it is thick: that makes it softer by MILK up the wall, to either side. So it takes some 7 mm there, however low the sun stands. (Counted across the mouth, as this is, MILK is the more the lower the sun: added there
    // as so many millimetres for all heights, it left the border as good as hard in the first second, with the sun at 8 degrees.) The pattern is read coarser where the skin lies aslant to the sun, up to four times where it lies along its light: there the net's cells are drawn out over it, and stood on a white line as fine combed stripes. (What looks inward: toward the middle of the mouth)
    within({ p: p_, n }) {
      const p = p_.sub(U.at).toVar(), below = top.sub(p.y).toVar(), over = smoothstep(U.soft.negate(), U.soft, inside.sub(length(p.xz.add(U.lean.mul(below))))), seen = U.seen.mul(vec4(p, 1)).toVar(), inward = dot(n, vec3(p.x.negate(), below, p.z.negate()));
      return mix(vec3(1), at_(seen.xy.div(seen.w), 1, max(float(2).sub(dot(n, sun.way).mul(4)), 0).add(SPREADS)).add(over), smoothstep(-0.0025, 0.0025, inward));
    },
    // (one soft look at it, 0.6 of its height out from the place, the way that faces, and half as wide again as it is high, or 60 mm: the sheet is not much wider. Beside the sum over all that such a place sees, at six heights, five sides of the bowl and three heights of the sun: 0.07 off on the whole, 0.2 at the most, near the foot at the side)
    below({ p, n }) { const high = max(p.y, 0.004).toVar(); return mix(1, left(p.add(vec3(n.x, 0, n.z).mul(high.mul(0.6).div(max(length(n.xz), 0.2)))), min(high, 0.04)), 0.786); },
    update({ up, round, spin, at = [0, 0, 0], fine = false, ...odd }) {
      refuse('sunned.update', odd); U.at.value.set(...at); U.lift.value.set(Math.sin(round), -Math.cos(round)).multiplyScalar(at[1] / Math.tan(up)); { const w = sun.way.value; U.soft.value = (2 * half * inside.value + MILK * Math.hypot(w.x, w.z)) / Math.max(w.y, 0.08); U.lean.value.set(w.x, w.z).divideScalar(Math.max(w.y, 1e-3)); } const far = stood ? Math.max(Math.abs(up - stood.up), Math.abs(round - stood.round), Math.abs(spin - stood.spin)) : 1e3; let todo;   // (todo: [which net, its share])
      if (far > LEAP) { nets = fine ? MANY : FEW; owed = 0; todo = Array.from({ length: nets }, (_, i) => [i, 1 / (i + 1)]); next = nets % MANY; }
      else if (far > 0 || owed > 0 || (fine && nets < MANY)) { if (far * FEW > SLIP) owed = 2 * FEW; else if (far === 0 && owed > 0) { owed--; nets = Math.min(nets, FEW); }
        nets = Math.min(nets + 1, far > 0 ? Math.min(Math.max(SLIP / far, FEW), MANY) : MANY); todo = [[next, 1 / nets]]; next = (next + 1) % MANY; } else return;
      stood = { up, round, spin }; const s = Math.sin(up), c = Math.cos(up), from = -wide * 0.55, to = wide + top.value * c / s + 0.03, along = SIZE / (to - from), centre = (from + to) / 2; U.sine.value = s; U.cosine.value = c; U.along.value = along; U.mid.value = centre; U.way.value.set(Math.sin(round), Math.cos(round));
      // (what the sun sees of the bowl: turned by where it is, from FAR off, the ball round it as wide as the sheet)
      { const a = Math.sin(round), b = Math.cos(round), low = ball.value.x, k = FAR / ball.value.y / 2, x = -a * c / 2, y = -s / 2, z = b * c / 2, w = (FAR + low * s) / 2; U.seen.value.set(k * b + x, y, k * a + z, w, x - k * a * s, k * c + y, k * b * s + z, w - k * low * c, 0, 0, 0, 0, 2 * x, 2 * y, 2 * z, 2 * w); }
      net.U.toWorld.value.makeTranslation(0, 0, ASIDE - along * centre).multiply(m.makeScale(1, 1, along)).multiply(stood_);
      const was = renderer.getRenderTarget(), auto = renderer.autoClear;
      for (const [i, share] of todo) {
        aside.set(0, 0, 0).addScaledVector(across, part(0.5 + i * 0.754878) * cell).addScaledVector(over, part(0.5 + i * 0.569840) * cell);
        net.U.toLocal.value.makeTranslation(0, mid, 0).multiply(m.makeRotationX(up - SET)).multiply(m.makeRotationAxis(toward, i * 2.399963)).multiply(m.makeTranslation(aside.x, aside.y - hub.y, aside.z));
        net.update(round - spin); U.share.value = share; renderer.setRenderTarget(pile); renderer.autoClear = false; lay.render(renderer); }
      renderer.autoClear = auto; renderer.setRenderTarget(sheet); quad.render(renderer); renderer.setRenderTarget(was);
    },
  };
}
