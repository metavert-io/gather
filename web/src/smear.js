// What goes fast is smeared along its way, as far as it goes while a camera's shutter is open. Drawn without that, a tool that came in stood razor sharp at another place in every picture, and of all there is in the film that looked most like a computer's.
//
// Only few things are ever so fast, and those are stiff: a tool, the pipe with its glass, the oven's door. So nothing has to be drawn more than once. Of each it is known where it was when the last picture was drawn, and where it is now; and from that, for every pixel of the finished picture, which place of the thing was
// there a moment ago. Along the way from the one to the other the pixel looks N times: where it meets the thing, the thing stood before it then, for so much of the time; and for the rest of it one sees what lies behind. (What belongs to the thing is told by how far off it is: what lies in the box that the thing fills.)
//
// createSmear({ size, eyes, away, disc, glass, glassAway }) -> { seen(picture) -> q => colour, go({ camera, time, open, take, bodies }) -> how far the fastest is smeared, in pixels of a picture 750 high, on }
//   size: the picture's, in pixels; eyes: { eye, ahead, right, up }, the camera; away(q), glassAway(q): how far off what stands at q is, in the shop's picture and in the glass's; glass: that; disc(z): how wide the lens makes a point that is z off, in pixels
//   go, before each picture: camera: its matrices up to date; time: of the film, s; open: for how much of that the shutter is open, s; take: whatever is another one after a cut
//   bodies: [{ key, matrix (its own frame in the shop), low, high (the corners of its box in that frame, [x, y, z]) }]
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, ceil, clamp, dot, float, fract, int, length, max, mix, step, uint, uniform, vec2, vec3, vec4 } from 'three/tsl';

// MOST: so many things at once, the fastest of them; LOOKS: N; ROUND: and so many more before and after, for only what stands there; LEAST: what goes less far than that, in pixels of a picture 750 high, is left sharp: nobody sees it; LONG: how much time may lie between two pictures for the one to tell of the other, s; RIM: how much farther than the box itself its soft edge may reach, a share of the picture (chosen)
const MOST = 4, LOOKS = 14, ROUND = 4, LEAST = 2.2, LONG = 0.15, RIM = 0.012;

export function createSmear({ size, eyes, away, disc, glass, glassAway }) {
  const on = uniform(0), things = Array.from({ length: MOST }, () => ({ on: uniform(0), off: uniform(1), into: uniform(new THREE.Matrix4()), was: uniform(new THREE.Matrix3()), far: uniform(1), low: uniform(new THREE.Vector3()), high: uniform(new THREE.Vector3()), rect: uniform(new THREE.Vector4()) }));   // (off: how far off its middle is, m)
  // is it this thing that is seen at p? The nearest there: what stands in the shop, or the glass's own picture before it (which has the tools at the glass in it as well)
  const its = (b, p) => { const near = away(p).toVar(); If(glass.sample(p).a.greaterThan(0.5), () => { near.assign(near.min(glassAway(p))); });
    const at = b.into.mul(vec4(eyes.eye.add(eyes.ahead.add(eyes.right.mul(p.x.mul(2).sub(1))).add(eyes.up.mul(float(1).sub(p.y.mul(2)))).mul(near)), 1)).xyz.toVar(), in_ = step(b.low, at).mul(step(at, b.high)); return in_.x.mul(in_.y).mul(in_.z); };
  const seen = picture => Fn(([q]) => {
    const c = picture.sample(q).rgb.toVar();
    If(on.greaterThan(0.5), () => {
      const first = fract(float(52.9829189).mul(fract(dot(q.mul(size).floor(), vec2(0.06711056, 0.00583715))))).toVar();   // (every pixel begins a little sooner or later on its way, or one would see the N looks as so many copies)
      for (const b of things) If(b.on.greaterThan(0.5).and(q.x.greaterThan(b.rect.x)).and(q.y.greaterThan(b.rect.y)).and(q.x.lessThan(b.rect.z)).and(q.y.lessThan(b.rect.w)), () => {
        const at = vec2(q.x.mul(2).sub(1), float(1).sub(q.y.mul(2))).toVar(), h = b.was.mul(vec3(at, 1)).toVar(), to = h.xy.div(h.z).sub(at).mul(vec2(0.5, -0.5)).mul(b.far).toVar(), all = uint(0).toVar();
        Loop({ start: int(0), end: int(LOOKS + 2 * ROUND), type: 'int', condition: '<', name: 'peek' }, ({ peek }) => { If(its(b, q.add(to.mul(float(peek).sub(ROUND).add(first).div(LOOKS)))).greaterThan(0.5), () => { all.bitOrAssign(uint(1).shiftLeft(uint(peek))); }); });
        If(all.greaterThan(uint(0)), () => {
          // (and round it there is a rim that is half its own: the last pixel of its edge, and as much as the lens makes that soft. That goes with it, or the thing left its outline behind where it is now)
          const rim = clamp(ceil(disc(b.off).mul(0.5).add(1.5).div(max(length(to.mul(size)).div(LOOKS), 0.05))), 1, ROUND).toVar(), wide = all.toVar(); for (let j = 1; j <= ROUND; j++) If(rim.greaterThan(j - 0.5), () => { wide.bitOrAssign(all.shiftLeft(uint(j)).bitOr(all.shiftRight(uint(j)))); });
          const mine = float(wide.shiftRight(uint(ROUND - 1)).bitAnd(uint(3)).greaterThan(uint(0))).toVar(), its_ = vec3(0).toVar(), n = float(0).toVar(), other = vec3(0).toVar();
          Loop({ start: int(0), end: int(LOOKS), type: 'int', condition: '<', name: 'look' }, ({ look }) => { const k = float(wide.shiftRight(uint(look).add(uint(ROUND))).bitAnd(uint(1))).toVar(), s = picture.sample(q.add(to.mul(float(look).add(first).div(LOOKS)))).rgb.toVar(); its_.addAssign(s.mul(k)); n.addAssign(k); other.addAssign(s.mul(k.oneMinus())); });
          // (where the thing is now nobody knows what lies behind it: it is taken to look as beside it)
          const rest = float(LOOKS).sub(n).toVar(), behind = mix(c, other.div(rest.max(1)), mine.mul(step(0.5, rest)));
          c.assign(behind.mul(rest).add(its_).div(LOOKS));
        });
      });
    });
    return c;
  });

  // ---- by the processor, once a picture
  const kept = new Map(), VP = new THREE.Matrix4(), M = new THREE.Matrix4(), inv = new THREE.Matrix4(), S0 = new THREE.Matrix3(), S1 = new THREE.Matrix3(), v = new THREE.Vector3(), mid = new THREE.Vector3(), eye = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), p4 = new THREE.Vector4(); let was = -1, taken = null;
  // the plane through the middle of its box, along the longest side of that and square to one's view of it: a place in it, (x, y, 1), to where that is seen (homogeneous)
  const plane = (out, K) => { const e = K.elements, row = r => [e[r] * a.x + e[4 + r] * a.y + e[8 + r] * a.z, e[r] * b.x + e[4 + r] * b.y + e[8 + r] * b.z, e[r] * mid.x + e[4 + r] * mid.y + e[8 + r] * mid.z + e[12 + r]]; return out.set(...row(0), ...row(1), ...row(3)); };
  const at = (K, x, y, z) => { p4.set(x, y, z, 1).applyMatrix4(K); return p4.w > 0.02 ? [p4.x / p4.w, p4.y / p4.w] : null; };
  const go = ({ camera, time, open, take, bodies }) => {
    VP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); eye.setFromMatrixPosition(camera.matrixWorld); const since = time - was, next = take === taken && since > 1e-5 && since < LONG, k = next ? Math.min(open / since, 1) : 0, wide = camera.aspect, all = [];
    for (const { key, matrix, low, high: top } of bodies) {
      const now = M.multiplyMatrices(VP, matrix).clone(), then = kept.get(key); kept.set(key, { K: now, time }); if (!next || !then || then.time !== was) continue;
      const long = [0, 1, 2].map(i => top[i] - low[i]), i = long.indexOf(Math.max(...long)); mid.set(...low.map((q, j) => (q + top[j]) / 2)); a.set(0, 0, 0).setComponent(i, 1);
      // (how far it went, at the places along it that are in the picture)
      let most = 0; for (let j = 0; j <= 8; j++) { const x = [mid.x, mid.y, mid.z]; x[i] = low[i] + long[i] * j / 8; const p = at(now, ...x), q = at(then.K, ...x); if (!p || !q || Math.min(Math.max(Math.abs(p[0]), Math.abs(p[1])), Math.max(Math.abs(q[0]), Math.abs(q[1]))) > 1.05) continue; most = Math.max(most, Math.hypot((p[0] - q[0]) * wide, p[1] - q[1]) / 2 * 750 * k); }
      if (most < LEAST) continue; inv.copy(matrix).invert(); v.copy(eye).applyMatrix4(inv).sub(mid); b.crossVectors(a, v); if (b.lengthSq() < 1e-12) continue; b.normalize(); plane(S1, now); plane(S0, then.K); if (Math.abs(S0.determinant()) < 1e-14) continue; S0.invert(); S1.multiply(S0);
      const r = [1, 1, 0, 0]; let whole = false; for (const K of [now, then.K]) for (let j = 0; j < 8; j++) { const p = at(K, j & 1 ? top[0] : low[0], j & 2 ? top[1] : low[1], j & 4 ? top[2] : low[2]); if (!p) { whole = true; continue; } const x = (p[0] + 1) / 2, y = (1 - p[1]) / 2; r[0] = Math.min(r[0], x); r[1] = Math.min(r[1], y); r[2] = Math.max(r[2], x); r[3] = Math.max(r[3], y); }
      const [mx, my, mz] = [mid.x, mid.y, mid.z], w = now.elements; all.push({ most, off: Math.max(w[3] * mx + w[7] * my + w[11] * mz + w[15], 0.05), into: inv.clone(), was: S1.clone(), low, top, rect: whole ? [0, 0, 1, 1] : [r[0] - RIM, r[1] - RIM, r[2] + RIM, r[3] + RIM] });
    }
    all.sort((x, y) => y.most - x.most); things.forEach((t, j) => { const o = all[j]; t.on.value = o ? 1 : 0; if (!o) return; t.off.value = o.off; t.into.value.copy(o.into); t.was.value.copy(o.was); t.far.value = k; t.low.value.set(...o.low); t.high.value.set(...o.top); t.rect.value.set(...o.rect); });
    on.value = all.length ? 1 : 0; was = time; taken = take; return all.length ? +all[0].most.toFixed(1) : 0;
  };
  return { seen, go, on };
}
