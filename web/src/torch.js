// A hand torch, propane and oxygen, that keeps one place on the glass soft: a steel tube, bent near its end, with a brass tip full of small holes. On each hole stands a short, sharp cone, light blue. Past them the flame is
// a long blue jet, drawn out in streaks, until it meets hot glass: there the sodium that leaves the glass colours it yellow and orange. It parts round the glass, closes again behind it, and goes on the way it was blown, a
// little upward, in streaks that tear and are gone. (All of it chosen, beside the ringed piece in the flame of hot-colour/08.)
// Everything follows from the time in the shot, so the film runs either way.
//
// createTorch({ world, hold }) -> { body (the solid torch: its end at 0, its tip along +y, its tube bent off that), tube (which way that runs), hide(), show({ tip, way, far, on, t }), seen({ origin, dir }) }
//   tip: where its end is, way: the way it blows (both in the frame that the piece is held in); far: m from there to the glass; on: 0 to 1; t: s. seen: the light of the flame along a ray out in the shop, plainly: for what
//   the glass and the steel mirror, and what is seen through the glass
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';
import { refuse } from './refuse.js';
import { looks, turnedRod } from './rods.js';
import { random } from './colour.js';

const { Break, Fn, If, Loop, attribute, cameraPosition, ceil, clamp, dot, exp, float, fract, length, max, min, mix, modelWorldMatrixInverse, normalWorld, normalize, positionLocal, positionWorld, pow, screenCoordinate, select, smoothstep, sqrt, texture, uniform, vec2, vec3, vec4 } = TSL;

// (the size of the tip and its holes, m; how wide the flame is as it leaves it, and how much wider it gets with every metre; how far the blue goes, m, and how fast it is drawn, m/s: far slower than it blows, or it would only flicker)
const TIP = { r: 0.0068, long: 0.021, tube: 0.0046 }, HOLES = [[0, 0], ...Array.from({ length: 6 }, (_, k) => [0.0038 * Math.cos(k * Math.PI / 3), 0.0038 * Math.sin(k * Math.PI / 3)])], CONE = { r: 0.00080, long: 0.0078 };
const JET = { r: 0.0036, opens: 0.080, runs: 1.5, blue: 0.150 }, WAKE = { runs: 1.15, long: 0.132, round: 0.080, wide: 0.0105, opens: 0.14, lies: 0.0014 };
// (and what goes on from where it meets the glass: how fast it is drawn; how far it goes, how big a ball holds all of it, half how wide it is along the pipe there, and how much wider with every metre; how thick it lies on the glass, m)
const BEND = { from: 0.044, r: 0.030, by: 0.82, toward: 0.56 };   // (the tube's: how far from its end it begins, m; how sharp, m; how far round, radians; and which way, from its own z to its own x)
// (cd/m2, and for the flame that much for every metre one looks through)
const BLUE = [0.21, 0.56, 1.0].map(v => v * 6200), VIOLET = [0.30, 0.30, 1.0].map(v => v * 2600), GOLD = [1.0, 0.455, 0.030].map(v => v * 46000), EMBER = [1.0, 0.200, 0.006].map(v => v * 38000), CONES = [0.16, 0.50, 1.0].map(v => v * 430);

export function createTorch({ world, hold, ...rest }) {
  refuse('createTorch', rest); const { field } = world.piece, vec = () => uniform(new THREE.Vector3()), U = { on: uniform(0), tip: vec(), way: vec(), side: vec(), over: vec(), hit: vec(), up: vec(), wide: vec(), deep: vec(), heart: vec(), far: uniform(0.08), thick: uniform(0.02), t: uniform(0) };   // (hit: where it meets the glass; up, wide, deep: the way it goes on from there, round the glass and off behind it, and the two ways across; thick: how thick the glass is there, from its axis, m)
  const group = new THREE.Group(); hold.add(group);

  // ---- four soft noises in one small tile that repeats: read far faster than worked out
  const grain = (() => { const W = 128, d = new Uint8Array(W * W * 4), rnd = random(23); for (let c = 0; c < 4; c++) { const v = new Float32Array(W * W); for (const [n, much] of [[8, 1], [16, 0.55], [32, 0.28]]) { const g = Float32Array.from({ length: n * n }, () => rnd() * 2 - 1), at = (i, j) => g[(j % n) * n + i % n]; for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const u = x / W * n, w = y / W * n, i = Math.floor(u), j = Math.floor(w), s = t => t * t * (3 - 2 * t), a = s(u - i), b = s(w - j); v[y * W + x] += much * ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b); } } for (let k = 0; k < W * W; k++) d[4 * k + c] = Math.min(Math.max(127.5 + 127.5 * v[k] / 1.25, 0), 255); }
    const t = new THREE.DataTexture(d, W, W, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })(), noise = uv => texture(grain, uv).level(0).sub(0.5).mul(2);
  const gone = exp(pow(U.far.div(0.125), 5).negate()).mul(U.on);   // (how much of it still comes to the glass)
  // how far a place is from the glass (m; past the edge of the field at least so far)
  const off = p => { const q = vec2(length(p.xz), p.y).toVar(), B = field.U.box, c = clamp(q, B.xy.add(1e-4), B.xy.add(B.zw).sub(1e-4)).toVar(); return texture(field.distance, c.sub(B.xy).div(B.zw)).level(0).x.div(100).add(length(q.sub(c))); };

  // ---- the flame: followed along each ray in steps that are the finer the nearer the glass is
  const light = () => { const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false }); m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; return m; };
  const burn = light(); burn.side = THREE.DoubleSide; burn.forceSinglePass = true; burn.depthTest = false; burn.outputNode = Fn(() => {
    const eye = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz.toVar(), d = normalize(positionLocal.sub(eye)).toVar(), w = eye.sub(U.tip).toVar(), b = dot(d, U.way).toVar(), k = max(float(1).sub(b.mul(b)), 0.02).toVar(), far = U.far, T = U.t, sum = vec3(0).toVar();
    // (where the ray comes nearest to the jet, and where it goes through the ball that holds the rest: outside both there is nothing. Its steps are the same for all rays: begun at the ball's skin they drew rings)
    const near = clamp(dot(w, U.way).sub(b.mul(dot(w, d))).div(k), 0, far).toVar(), foot = U.tip.add(U.way.mul(near)).toVar(), mid = dot(foot.sub(eye), d).toVar(), miss = length(eye.add(d.mul(mid)).sub(foot)).toVar(), slim = near.mul(JET.opens).add(JET.r).mul(2.3).toVar(), inJet = miss.lessThan(slim).toVar(), half = slim.div(sqrt(k)).toVar();
    const m1 = dot(U.heart.sub(eye), d).toVar(), h2 = float(WAKE.round ** 2).sub(dot(U.heart.sub(eye), U.heart.sub(eye)).sub(m1.mul(m1))).toVar(), inBall = h2.greaterThan(0).and(gone.greaterThan(0.002)).toVar(), half1 = sqrt(max(h2, 0)).toVar(), beat = noise(vec2(T.mul(1.3), 0.43)).x.mul(0.22).add(1).mul(WAKE.long).toVar();
    If(inJet.or(inBall), () => {
      // (where the steps begin differs from one point of the screen to the next, evenly, by less than a step)
      const least = select(inBall, float(0.0037), half.mul(0.13)).toVar(), grainy = fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189)), from = min(select(inJet, mid.sub(half), float(1e3)), select(inBall, m1.sub(half1), float(1e3))).toVar(), s = ceil(from.div(least)).add(grainy.mul(0.8)).mul(least).toVar(), end = max(select(inJet, mid.add(half), float(0)), select(inBall, m1.add(half1), float(0))).toVar(), D = off(eye.add(d.mul(s))).toVar();
      Loop(56, () => {
        // (one step, up to the glass and no farther: what lies in a skin thinner than the step is added up exactly along it, or it shows as grain)
        If(s.greaterThan(end).or(D.lessThan(0.00002)), () => { Break(); }); const ds = min(max(D.mul(0.6), 0.0009), least).toVar(), p1 = eye.add(d.mul(s.add(ds))).toVar(), D1 = off(p1).toVar(), step = ds.mul(select(D1.lessThan(0), D.div(D.sub(D1)), float(1))).toVar(), p = eye.add(d.mul(s.add(step.mul(0.5)))).toVar();
        If(p.y.greaterThan(0).and(length(p.xz).lessThan(0.0125)), () => { Break(); });   // (what is behind the pipe is not seen here)
        const q = p.sub(U.tip).toVar(), a = dot(q, U.way).toVar(), across = q.sub(U.way.mul(a)).toVar(), R = max(a, 0).mul(JET.opens).add(JET.r).toVar(), u = vec2(dot(across, U.side), dot(across, U.over)).div(R).toVar();
        // the jet: long streaks, carried along; the farther it has come the more they waver
        const n = noise(vec2(a.mul(4.4).sub(T.mul(JET.runs * 4.4)), u.x.mul(0.34).add(u.y.mul(0.22)).add(T.mul(0.13)))).toVar(), v = u.add(n.xy.mul(smoothstep(0, 0.07, a).mul(0.42))).toVar(), whole = exp(dot(v, v).negate()).mul(smoothstep(-0.001, 0.003, a)).mul(U.on).toVar(), ahead = far.sub(a).toVar();
        sum.addAssign(mix(vec3(...VIOLET), vec3(...BLUE), smoothstep(0.85, 0.10, dot(u, u))).mul(whole).mul(exp(pow(max(a, 0).div(JET.blue), 3).negate())).mul(smoothstep(-0.009, 0.004, ahead)).mul(smoothstep(-0.55, 0.65, n.z.add(n.w.mul(0.45))).mul(1.35).add(0.30)).mul(exp(max(a, 0).div(-0.012)).mul(1.6).add(1)).mul(step));
        // past where it meets the glass (l: how far on; x: along the pipe; z: across)
        If(inBall, () => {
          const e = p.sub(U.hit).toVar(), l = dot(e, U.up).toVar(), on_ = max(l, 0).toVar(), run = l.sub(T.mul(WAKE.runs)).toVar(), sway = noise(vec2(run.mul(1.5), 0.37)).xy.mul(max(l.sub(0.012), 0)).mul(0.21).toVar(), wide = on_.mul(WAKE.opens).add(WAKE.wide).toVar(), x = dot(e, U.wide).sub(sway.x).div(wide).toVar(), z = dot(e, U.deep).sub(sway.y).toVar();
          // (it opens from the jet's own width till it goes past the neck on both sides, and closes slowly behind it)
          const deep = min(max(l.add(0.005), 0).mul(1.1).add(0.0075), U.thick.add(0.0045)).mul(smoothstep(0.03, 0.12, l).mul(-0.30).add(1)).toVar(), zz = z.div(deep).toVar();
          const n1 = noise(vec2(run.mul(2.5), x.mul(0.25).add(zz.mul(0.10)))).toVar(), n2 = noise(vec2(run.mul(4.1).add(x.mul(0.10)), zz.mul(0.22).sub(x.mul(0.29)).add(0.5))).toVar(), n3 = noise(vec2(run.mul(1.3).add(0.31), x.mul(1.15).add(zz.mul(0.43)).add(n1.y.mul(0.09)))).z.toVar(), torn = n1.x.mul(0.75).add(n2.y.mul(0.55)).add(n3.mul(0.55)).toVar(), done = on_.div(beat).toVar();
          // (one body, streaked finely along its way, that only tears toward its end: with coarser noise, and more of it, it burnt in tongues like a wood fire)
          const low = mix(float(-2.20), float(0.42), pow(min(done, 1), 0.95)).toVar(), strand = smoothstep(low, low.add(1.15), torn).toVar(), shape = exp(x.mul(x).negate()).mul(exp(pow(zz, 4).negate())).mul(smoothstep(-0.007, 0.003, l)).toVar();
          const c0 = exp(D.div(-WAKE.lies)).toVar(), c1 = exp(max(D1, 0).div(-WAKE.lies)).toVar(), fall = D.sub(max(D1, 0)).toVar(), skin = select(TSL.abs(fall).lessThan(1e-5), c0, c1.sub(c0).mul(WAKE.lies).div(select(fall.equal(0), float(1), fall))).mul(smoothstep(0.0050, 0.0030, min(D, max(D1, 0)))).mul(exp(on_.div(-0.040))).toVar();   // (and what lies close on the glass: farther off than that the field is not exact: piecefield.js)
          const lit = shape.mul(strand).mul(skin.mul(2.2).add(1)).mul(smoothstep(1, 0.86, length(p.sub(U.heart)).div(WAKE.round))).toVar(), hot = clamp(exp(on_.div(-0.031)).mul(1.05).add(strand.mul(0.16)).add(n2.z.mul(0.40)).sub(0.06), 0, 1);
          sum.addAssign(mix(vec3(...EMBER), vec3(...GOLD), hot).mul(lit).mul(gone).mul(step));
        });
        If(D1.lessThanEqual(0), () => { Break(); }); s.addAssign(ds); D.assign(D1);
      });
    });
    return vec4(sum, 0);
  })();
  // (what it is drawn on: a sheet that faces the eye, just large enough)
  const sheet_ = (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)); g.setIndex([0, 1, 2, 2, 1, 3]); const o = new THREE.Mesh(g, burn); o.frustumCulled = false; o.renderOrder = 7; group.add(o); return o; })();

  // ---- the cones on its holes
  const blaze = light(); blaze.side = THREE.DoubleSide; blaze.forceSinglePass = true; blaze.outputNode = Fn(() => { const v = normalize(cameraPosition.sub(positionWorld)), facing = TSL.abs(dot(normalize(normalWorld), v)).toVar(), k = attribute('mark', 'float').toVar(); return vec4(vec3(...CONES).mul(smoothstep(0.02, 0.55, facing).mul(0.75).add(0.05)).mul(smoothstep(0.02, 0.30, k)).mul(smoothstep(1, 0.70, k)).mul(U.on), 0); })();
  const cones = (() => { // (each stands a little off its hole)
     const P = [], N = [], K = [], I = [], n = 10; for (const [i, [x, z]] of HOLES.entries()) { const long = CONE.long * (i ? 1 : 1.18), o = P.length / 3; for (let k = 0; k <= 5; k++) for (let j = 0; j < n; j++) { const a = j / n * 2 * Math.PI, h = k / 5, r = CONE.r * (1 - h) ** 0.72; P.push(x + r * Math.cos(a), -0.0002 - long * h, z + r * Math.sin(a)); N.push(Math.cos(a), -0.1, Math.sin(a)); K.push(h); } for (let k = 0; k < 5; k++) for (let j = 0; j < n; j++) { const a = o + k * n + j, b = o + k * n + (j + 1) % n; I.push(a, b, a + n, b, b + n, a + n); } }
    const g = new THREE.BufferGeometry(); for (const [k, v, s] of [['position', P, 3], ['normal', N, 3], ['mark', K, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, s)); g.setIndex(I); const o = new THREE.Mesh(g, blaze); o.frustumCulled = false; o.renderOrder = 6; group.add(o); return o; })();
  // ---- the torch itself: the brass tip, the nut that holds it, and the tube, rough with scale (rods.js: 2 is brass)
  const body = looks(turnedRod([[0.0001, 0.0002], [TIP.r - 0.0012, 0], [TIP.r - 0.0004, 0.0006], [TIP.r, 0.004], [TIP.r, TIP.long], [TIP.r + 0.0014, TIP.long + 0.0006], [TIP.r + 0.0014, TIP.long + 0.0090], [TIP.tube + 0.0008, TIP.long + 0.0104], [TIP.tube, TIP.long + 0.0118], [TIP.tube, BEND.from], [TIP.tube, BEND.from + BEND.r * BEND.by + 0.002], [TIP.tube, 0.50], [0.0001, 0.50]], { sides: 28, rough: 0.00008 }), (x, y) => [2, y < TIP.long + 0.0100 ? 2 : 0.93, 9, -9]);
  { const P = body.attributes.position, N = body.attributes.normal, ex = Math.sin(BEND.toward), ez = Math.cos(BEND.toward); for (let i = 0; i < P.count; i++) { const s = P.getY(i) - BEND.from; if (s <= 0) continue; const a = Math.min(s / BEND.r, BEND.by), left = Math.max(s - BEND.r * BEND.by, 0), sn = Math.sin(a), cs = Math.cos(a), x = P.getX(i), z = P.getZ(i), g = x * ex + z * ez, nx = N.getX(i), ny = N.getY(i), nz = N.getZ(i), ng = nx * ex + nz * ez, G = BEND.r - (BEND.r - g) * cs + left * sn - g, M = ng * cs + ny * sn - ng;
    P.setXYZ(i, x + G * ex, BEND.from + (BEND.r - g) * sn + left * cs, z + G * ez); N.setXYZ(i, nx + M * ex, ny * cs - ng * sn, nz + M * ez); } }

  // ---- what of it is met by a ray that is out in the shop: a few soft balls of light, blue before the glass and gold on it and behind it
  const BALLS = 7, balls = Array.from({ length: BALLS }, () => ({ at: uniform(new THREE.Vector3()), size: uniform(0.01), light: uniform(new THREE.Vector3()) }));
  const seen = ({ origin, dir }) => Fn(() => { const c = vec3(0).toVar(); If(U.on.greaterThan(0.001), () => { for (const q of balls) { const g = q.at.sub(origin).toVar(), s = dot(g, dir).toVar(), r2 = q.size.mul(q.size); c.addAssign(q.light.mul(exp(dot(g, g).sub(s.mul(s)).div(r2).negate())).mul(smoothstep(q.size.negate(), q.size, s))); } }); return c; })();

  const Y = new THREE.Vector3(0, 1, 0), AXIS = new THREE.Vector3(0, 1, 0), into = new THREE.Quaternion(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), eyeX = new THREE.Vector3(), eyeY = new THREE.Vector3(), eyeZ = new THREE.Vector3(), at = new THREE.Vector3(), back = new THREE.Matrix4();
  return {
    body, tube: new THREE.Vector3(Math.sin(BEND.by) * Math.sin(BEND.toward), Math.cos(BEND.by), Math.sin(BEND.by) * Math.cos(BEND.toward)), seen, hide() { sheet_.visible = cones.visible = false; U.on.value = 0; },
    show({ tip, way, far, on = 1, t, ...odd }) {
      refuse('the torch', odd); sheet_.visible = cones.visible = on > 0; U.on.value = on; U.t.value = t; if (!(on > 0)) return; group.updateWorldMatrix(true, false); group.getWorldQuaternion(into).invert(); const w = U.way.value.copy(way).normalize(), { side, over, up, wide, deep, hit, heart } = U, sky = a.copy(Y).applyQuaternion(into);
      U.tip.value.copy(tip); U.far.value = far; side.value.crossVectors(w, sky).normalize(); over.value.crossVectors(side.value, w).normalize(); hit.value.copy(tip).addScaledVector(w, far); cones.position.copy(tip); cones.quaternion.setFromUnitVectors(b.set(0, -1, 0), w);
      // (from there on it goes the way it was blown, but along the pipe the glass turns most of it aside; and a little up; across that: along the pipe, and to either side of it)
      U.thick.value = Math.hypot(hit.value.x, hit.value.z); up.value.copy(w).setY(w.y * 0.50).addScaledVector(sky, 0.25).normalize(); wide.value.copy(AXIS).addScaledVector(up.value, -up.value.dot(AXIS)).normalize(); deep.value.crossVectors(wide.value, up.value).normalize(); c.copy(hit.value).setY(0); if (deep.value.dot(c) < 0) deep.value.negate(); heart.value.copy(hit.value).addScaledVector(up.value, WAKE.long * 0.49);
      // the sheet, through where it meets the glass, as wide and high as the flame looks from the eye
      const e = world.camera; back.copy(group.matrixWorld).invert(); at.setFromMatrixPosition(e.matrixWorld).applyMatrix4(back); eyeX.setFromMatrixColumn(e.matrixWorld, 0).applyQuaternion(into); eyeY.setFromMatrixColumn(e.matrixWorld, 1).applyQuaternion(into); eyeZ.setFromMatrixColumn(e.matrixWorld, 2).applyQuaternion(into);
      const deepness = q => -b.copy(q).sub(at).dot(eyeZ), D0 = deepness(hit.value), box = [1e9, 1e9, -1e9, -1e9]; for (const [q, r] of [[tip, 0.012], [heart.value, WAKE.round * 1.02], [hit.value, 0.020]]) { const k = D0 / Math.max(deepness(q), 0.05), x = b.dot(eyeX) * k, y = b.dot(eyeY) * k, R = r * k; box[0] = Math.min(box[0], x - R); box[1] = Math.min(box[1], y - R); box[2] = Math.max(box[2], x + R); box[3] = Math.max(box[3], y + R); }
      const P = sheet_.geometry.attributes.position; [[0, 1], [2, 1], [0, 3], [2, 3]].forEach(([x, y], i) => { b.copy(at).addScaledVector(eyeZ, -D0).addScaledVector(eyeX, box[x]).addScaledVector(eyeY, box[y]); P.setXYZ(i, b.x, b.y, b.z); }); P.needsUpdate = true;
      // (the balls: where, how wide, how bright; all chosen)
      const left = Math.exp(-((far / 0.125) ** 5)) * on, gold = GOLD.map(v => v * 0.0100 * left), blue = BLUE.map(v => v * 0.006 * on), H = hit.value;
      [[tip, w, 0.012, 0, 0.007, blue, 2], [tip, w, far * 0.6, 0, 0.008, blue, 1], [H, w, -0.004, 0, 0.013, gold, 1.1], [H, up.value, 0.018, U.thick.value + 0.003, 0.012, gold, 0.6], [H, up.value, 0.018, -U.thick.value - 0.003, 0.012, gold, 0.6], [H, up.value, U.thick.value * 2 + 0.010, 0, 0.016, gold, 0.6], [H, up.value, U.thick.value * 2 + 0.036, 0, 0.017, gold, 0.3]].forEach(([from, to, x, z, size, l, k], i) => { const f = 1 + 0.25 * Math.sin(t * (23 + 5 * i) + i * 2); balls[i].at.value.copy(from).addScaledVector(to, x).addScaledVector(deep.value, z).applyMatrix4(group.matrixWorld); balls[i].size.value = size; balls[i].light.value.set(l[0] * k * f, l[1] * k * f, l[2] * k * f); });
    },
  };
}
