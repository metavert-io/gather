// What stands on the stone, as the stone mirrors it: the glass is drawn once more, small, for an eye as far under the stone's top as the camera is over it. What such an eye sees through a place of the stone, the camera sees mirrored
// there; and a thing that a rough stone sees a little aside of that is a little aside in this picture too, so that shop.js can smear it by looking up a few places of it.
// It is a small thing beside the glass's own picture: a twenty-fifth of its pixels, and each light followed through no more skins than the five that a straight way through a bowl has to do with. But so few pixels keep
// the graphics card waiting for the slowest of them, a millisecond and more: so it is not drawn for every picture, but when what it shows has moved or changed by as much as one could tell. In between one looks up the places of the room where they were in it, not where they would be, so nothing in the stone lags behind.
//
// createMirror(stage, { glass() -> the one that stands there now (as createGlass gave it: the plain one, or one with metal in its skin), lit() -> [[numbers], ...]: the lights that it stands in, without: [uniforms]: lights that are put out while this picture is drawn, share, bounces }) -> { picture: its texture (light in cd/m2, over what it covers, premultiplied), soft: the same, smeared, a quarter as fine, fine: how many pixels it has (uniform vec2), at(q) -> vec4: where a place q of the room is in it, as a projection has it (seen(that) -> vec2: that place in the texture; both go evenly along
//   a line until then), on: uniform (0: the stone mirrors no glass), draw(): before each picture, forget(): the next one has it drawn anew, drawn: how often it was }
import { HalfFloatType, LinearFilter, Matrix4, Mesh, NodeMaterial, PerspectiveCamera, QuadMesh, RenderTarget, Scene, Vector2, Vector3 } from 'three/webgpu';
import { Fn, texture, uniform, uv, vec2, vec4 } from 'three/tsl';
import { refuse } from './refuse.js';

// (SHARE: of the glass's own pixels, each way: a line on the bowl is three pixels wide in it, and the stone blurs all but what is close by its foot by more than that. WIDER: how much more than the camera it sees, for looks that go past the picture's edge, and for an eye that has moved on. STEP: how far the eye goes before it is drawn anew, as an angle round the glass, radians; the
// glass itself, m; the light, as a share of it; and the most pictures that it serves. All chosen. In the film's last shot it is drawn for one picture in two where the eye moves the most, for one in twelve at the end; and one does not see when: of 108 pictures one after the other the light under the foot lies off the line of its neighbours by 1.2 % rms, and by 1.1 % where the stone mirrors nothing. That is so because the sun's own disc is left out of it, shop.js, finish)
const SHARE = 0.2, BOUNCES = 5, WIDER = 1.08, STEP = { eye: 0.006, glass: 0.0004, light: 0.02, pictures: 12 };

export function createMirror({ renderer, camera, glassPass }, { glass, lit = () => [], without = [], share = SHARE, bounces = BOUNCES, ...rest } = {}) {
  refuse('createMirror', rest);
  // (as many samples to a pixel as the glass's own picture has, and the same kind of numbers: then the graphics card has one program for both)
  const eye = new PerspectiveCamera(), target = new RenderTarget(1, 1, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, samples: glassPass.options.samples }), seen = uniform(new Matrix4()), on = uniform(0), size = new Vector2(); eye.matrixAutoUpdate = false; target.texture.name = 'mirrored';
  // smeared once, over eight of its pixels each way: a few looks into it, each at one place, would show so many copies of a glint; into this they make one soft light of it. (Blurred copies down to the last pixel, as a texture has them by itself, kept the graphics card waiting for longer than the picture took)
  const soft = new RenderTarget(1, 1, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false }), fine = uniform(new Vector2(1, 1)), smear = new QuadMesh(new NodeMaterial()); soft.texture.name = 'mirrored, smeared';
  smear.material.fragmentNode = Fn(() => { const all = vec4(0).toVar(); for (const [y, b] of [[-3, 1], [-1, 3], [1, 3], [3, 1]]) for (const [x, a] of [[-3, 1], [-1, 3], [1, 3], [3, 1]]) all.addAssign(texture(target.texture, uv().add(vec2(x, y).div(fine))).level(0).mul(a * b / 64)); return all; })();
  const twin = new Mesh(), own = new Scene(); twin.frustumCulled = false; twin.matrixAutoUpdate = false; own.add(twin); let of = [], last = null, asked = null, served = 0;
  // (which glass that is: another one is put in its place when there is to be metal in it, or none any more. It is drawn in the same hull as there; changed: whether that is another one than the last time)
  let stands = null; const meets = () => { const g = glass(); if (g !== stands) { stands = g; twin.geometry = g.mesh.geometry; twin.material = g.mesh.material; last = null; } return g.mesh; };
  const changed = ({ array: P }) => { if (P.length === of.length && P.every((v, i) => v === of[i])) return false; of = P.slice(); return true; };
  // what it shows is as it was, but for so little: the eye (where it is, and which way it looks and how widely), the glass and the light
  const shown = o => !o || (o.visible && shown(o.parent)), here = new Vector3(), there = new Vector3();
  const now = () => ({ size: [size.x, size.y], eye: camera.matrixWorld.elements.slice(), wide: camera.projectionMatrix.elements.slice(), glass: [...stands.mesh.matrixWorld.elements, stands.U.turn.value], light: lit(), there: shown(stands.mesh) }), most = (a, b) => a.reduce((s, v, i) => Math.max(s, Math.abs(v - b[i])), 0);
  const same = (a, b, k) => { if (!a || !b || a.there !== b.there || most(a.size, b.size)) return false; const d = here.fromArray(a.eye, 12).length(); return here.distanceTo(there.fromArray(b.eye, 12)) <= STEP.eye * d * k && most(a.eye.slice(0, 12), b.eye.slice(0, 12)) <= STEP.eye * k && most(a.wide, b.wide) <= STEP.eye * k && most(a.glass, b.glass) <= STEP.glass * k && a.light.every((v, i) => Math.hypot(...v.map((x, j) => x - b.light[i][j])) <= STEP.light * k * Math.max(Math.hypot(...v), Math.hypot(...b.light[i]))); };
  const mirror = {
    picture: target.texture, soft: soft.texture, fine, on, drawn: 0,
    at: q => seen.mul(q), seen: c => vec2(c.x, c.y.negate()).div(c.w).mul(0.5).add(0.5),
    forget() { last = null; },
    // seen: whether anything of it is seen in the stone from there
    draw(seen_ = true) {
      const mesh = meets(); camera.updateMatrixWorld(); mesh.updateWorldMatrix(true, false); renderer.getDrawingBufferSize(size).multiplyScalar(share * glassPass.getResolutionScale()).floor().clampScalar(8, 4096);
      // (a picture that is asked for twice stands still, and has it exactly as it is then)
      if (!seen_) return;
      const own_ = changed(mesh.geometry.attributes.position), is = now(), still = same(is, asked, 0); asked = is; if (!own_ && same(is, last, 1) && ++served < STEP.pictures && !(still && !same(is, last, 0))) return; last = is; served = 0; mirror.drawn++;
      target.setSize(size.x, size.y); soft.setSize(Math.ceil(size.x / 4), Math.ceil(size.y / 4)); fine.value.copy(size); twin.matrix.copy(mesh.matrixWorld); twin.visible = is.there;
      // (mirrored in the level y = 0, and then left for right, for a camera has no left-handed way of looking)
      const m = eye.matrix.copy(camera.matrixWorld).elements; for (const k of [1, 5, 9, 13]) m[k] = -m[k]; for (const k of [0, 1, 2]) m[k] = -m[k];
      eye.fov = Math.atan(Math.tan(camera.fov * Math.PI / 360) * WIDER) * 360 / Math.PI; eye.aspect = camera.aspect; eye.near = camera.near; eye.far = camera.far; eye.coordinateSystem = camera.coordinateSystem; eye.updateProjectionMatrix(); eye.updateMatrixWorld(true); seen.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
      const to = renderer.getRenderTarget(), ways = stands.U.bounces, was = [ways, ...without].map(u => [u, u.value]); ways.value = Math.min(ways.value, bounces); for (const u of without) u.value = 0; renderer.setRenderTarget(target); renderer.render(own, eye); renderer.setRenderTarget(soft); smear.render(renderer); renderer.setRenderTarget(to); for (const [u, v] of was) u.value = v;
    },
  };
  return mirror;
}
