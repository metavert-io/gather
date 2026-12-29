// The camera and its picture. Light in the scene is in cd/m^2 throughout; the camera decides what that looks like: exposure
// value, white balance, a real aperture (so blur follows from the lens and the distances), glare, and a film's response.
//
// Drawn in this order: the shop (still, lit beforehand), blurred by the lens; the glass over it, traced at full sharpness,
// which sees the shop through its own captured surroundings; then glare, the grade and a little grain.
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, float, int, vec2, vec3, vec4, mat3, uniform, uniformArray, uv, pass, rtt, max, min, abs, mix, clamp, smoothstep, step, dot, length, sin, fract, exp, select, screenCoordinate, perspectiveDepthToViewZ, convertToTexture } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { shaderLets } from 'daedala/perf/shaderlets';
import { createSmear } from './smear.js';

// ---------------------------------------------------------------- white balance (CPU): what a light of T kelvin becomes white under
const M_RGB = [[3.2404542, -1.5371385, -0.4985314], [-0.9692660, 1.8760108, 0.0415560], [0.0556434, -0.2040259, 1.0572252]];
const app = (m, v) => m.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
function whitePoint(T) {   // CIE daylight above 4000 K, the Planckian locus below (Kim et al. 2002)
  let x, y; if (T >= 4000) { x = T <= 7000 ? 0.244063 + 99.11 / T + 2967800 / T ** 2 - 4.607e9 / T ** 3 : 0.23704 + 247.48 / T + 1901800 / T ** 2 - 2.0064e9 / T ** 3; y = -3 * x * x + 2.87 * x - 0.275; }
  else { x = -0.2661239e9 / T ** 3 - 0.2343589e6 / T ** 2 + 877.6956 / T + 0.17991; y = T < 2222 ? -1.1063814 * x ** 3 - 1.3481102 * x * x + 2.18555832 * x - 0.20219683 : -0.9549476 * x ** 3 - 1.37418593 * x * x + 2.09137015 * x - 0.16748867; }
  return [x / y, 1, (1 - x - y) / y];
}
// As a camera does it: each channel turned up or down, none leaking into another, so a fire with no blue in it stays without
export function whiteBalance(T) {
  const w = app(M_RGB, whitePoint(T)), l = 0.2126 * w[0] + 0.7152 * w[1] + 0.0722 * w[2]; return [[l / w[0], 0, 0], [0, l / w[1], 0], [0, 0, l / w[2]]];
}

// ---------------------------------------------------------------- the film: a camera's, straight for most of its length, with a soft toe and
// a short shoulder. (A long shoulder looks gentler, but it draws red toward green as things get bright: hot glass came out mustard,
// where in photographs it runs yellow, orange, red.) Neighbouring layers leak a little into each other, so only what is far brighter
// than white, a furnace's mouth, goes to cream.
const IN = [[0.985, 0.012, 0.003], [0.012, 0.978, 0.010], [0.004, 0.030, 0.966]];
const columns = m => mat3(...[0, 1, 2].map(c => vec3(m[0][c], m[1][c], m[2][c])));
const GREY = 0.30, CREAM = [1.6, 0.12];   // (chosen: hard: how hard it is printed: 1, as the camera has it; more, and what is brighter than this grey goes brighter, what is darker goes darker, each colour by itself, so that dark reds lose the last of their green; and from this many times white on, this much of the light goes into every layer, so a fire burns out to cream and keeps its wisps)
export const film = Fn(([c, colour, hard]) => {
  const x = max(columns(IN).mul(max(c, 0)), 0).toVar(); x.assign(x.div(GREY).max(1e-6).pow(vec3(hard)).mul(GREY)); x.addAssign(max(dot(x, vec3(0.2126, 0.7152, 0.0722)).sub(CREAM[0]), 0).mul(CREAM[1]));   // (what is many times brighter than white, a furnace's heart, bleeds into every layer)
  const y = x.mul(x).div(x.add(0.010)).toVar(), top = float(0.62);
  const d = select(y.lessThan(top), y, float(1).sub(exp(y.sub(top).div(-0.38)).mul(0.38))).toVar(), l = dot(d, vec3(0.2126, 0.7152, 0.0722));
  return clamp(mix(vec3(l), d, mix(colour, 1, smoothstep(0.45, 0.80, l))), 0, 1);   // (light on the screen, 0 to 1. Colours made stronger than they are: only what is not near white, or a fire's yellow loses the last of its blue and looks painted)
});

export async function createStage({ parent = document.body, params }) {
  const renderer = new THREE.WebGPURenderer({ antialias: false, powerPreference: 'high-performance' });
  await renderer.init();
  if (!renderer.backend.isWebGPUBackend) throw new Error('This page needs WebGPU.');
  shaderLets(renderer);   // (Safari refuses a shader with more than 8 KB of variables, and three.js makes one of every step: without this there was no glass there at all)
  renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
  parent.prepend(renderer.domElement);

  const scene = new THREE.Scene(), glass = new THREE.Scene(); scene.background = new THREE.Color(0, 0, 0);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.03, 40);
  const U = {
    ev: uniform(8), balance: uniform(new THREE.Matrix3()), focus: uniform(1), aperture: uniform(0.02), pixels: uniform(1000), held: uniform(1.1),   // (pixels: how many a radian covers at the middle of the picture; held: the tools at the glass are drawn once more with it, sharp, as far as the lens blurs them by no more than so many pixels: tools.js)
    glare: uniform(0.05), colour: uniform(1), hard: uniform(1), vignette: uniform(0.35), grain: uniform(0.012), own: uniform(1), lips: uniform(1), field: uniform(1), frame: uniform(0), fade: uniform(1), width: uniform(1920), height: uniform(1080),
  };
  const cameraNearU = uniform(camera.near), cameraFarU = uniform(camera.far);   // (a full-screen pass has its own camera)
  const setBalance = T => { const m = whiteBalance(T); U.balance.value.set(...m.flat()); };
  setBalance(4300);

  // (Safari works out a pixel once for each of its samples, where other engines do it once for all four: measured in Safari 27's engine with the plainest shader there is, 14.2 ms against 3.6. For the glass that is four times the work, and at twelve pictures a second nobody would have watched it. The glass smooths its own edges anyway:
  // drawn with one sample there, one has to enlarge the picture three times to see a difference, and only along the tools)
  const EACH = navigator.vendor.startsWith('Apple');
  const pipeline = new THREE.RenderPipeline(renderer), shopPass = pass(scene, camera, { samples: 4 }), glassPass = pass(glass, camera, { samples: params.get('gs') ? +params.get('gs') : EACH ? 0 : 4 });
  glassPass.setClearColor?.(0x000000, 0);
  const shop = shopPass.getTextureNode('output'), depth = shopPass.getTextureNode('depth');
  // the blur disc's diameter in pixels: the aperture seen from the point against the plane in focus
  const disc = z => U.aperture.mul(U.pixels).mul(abs(float(1).div(U.focus).sub(float(1).div(max(z, 0.02)))));

  // ---- the lens, at half size. Each tap counts where its own disc reaches this pixel (after Gustafsson); the discs near
  // the frame's edge are cut by the barrel, as a fast lens's are. A second, small pass fills between the taps: no grain.
  const RINGS = [[0.24, 6], [0.44, 11], [0.64, 16], [0.83, 21], [1, 26]], taps = []; RINGS.forEach(([r, n], j) => { for (let i = 0; i < n; i++) { const a = (i + j * 0.37) / n * Math.PI * 2; taps.push(new THREE.Vector4(Math.cos(a) * r, Math.sin(a) * r, r, 0)); } });
  const tapA = uniformArray(taps, 'vec4'), px = vec2(1).div(vec2(U.width, U.height)), MOST = U.height.mul(0.048).div(U.field);   // (the widest disc, a share of the picture, so that every screen shows the same softness)
  const zAt = q => perspectiveDepthToViewZ(depth.sample(q).x, cameraNearU, cameraFarU).negate();
  const lens = (source, first) => Fn(() => {
    const q = uv(), here = zAt(q).toVar(), c0 = min(disc(here), MOST).toVar(), s0 = source.sample(q).toVar(), sum = s0.rgb.toVar(), n = float(1).toVar();
    const off = q.sub(0.5).mul(vec2(U.width.div(U.height), 1)).toVar();
    // how far to reach: as far as the widest disc that can lie over this pixel, its own or that of something near it (so that the taps are spread over
    // the disc there is, and a glint far off is a soft one, not a hexagon of dots)
    const wide = c0.toVar(); if (first) for (let k = 0; k < 12; k++) { const a = k * 2.399963, r = Math.sqrt((k + 0.5) / 12) * 0.5, p = q.add(vec2(Math.cos(a) * r, Math.sin(a) * r).mul(MOST).mul(px)), c = min(disc(zAt(p)), MOST); wide.assign(max(wide, select(c.mul(0.5).greaterThan(MOST.mul(r * 0.8)), c, float(0)))); }
    const R = first ? max(wide, 2).mul(0.5).toVar() : max(c0.mul(0.11), 0.6), N = first ? taps.length : 17;
    Loop({ start: int(0), end: int(N), type: 'int', condition: '<' }, ({ i }) => {
      const t = tapA.element(i).toVar(), r = t.z.mul(R).mul(first ? 1 : 1 / 0.44).toVar(), p = q.add(t.xy.mul(first ? 1 : 1 / 0.44).mul(R).mul(px)), s = source.sample(p).rgb.toVar(), z = zAt(p).toVar();
      const c = min(disc(z), MOST).toVar(); c.assign(select(z.greaterThan(here.mul(1.01)), min(c, c0.mul(1.5)), c));
      const m = smoothstep(r.sub(first ? 1.6 : 1), r.add(first ? 1.6 : 1), c.mul(0.5)).toVar();
      if (first) m.mulAssign(mix(1, smoothstep(1.34, 1.1, length(t.xy.mul(R).div(max(c.mul(0.5), 0.5)).add(off.mul(1.1)))), smoothstep(4, 12, c)));
      sum.addAssign(mix(sum.div(n), s, m)); n.addAssign(1);
    });
    return vec4(sum.div(n), here);   // (and how far off the thing at this pixel is, for joining it to the sharp picture)
  })();
  const halves = [], small = uniform(new THREE.Vector2(960, 540)), half = node => { const t = rtt(node, null, null, { type: THREE.HalfFloatType }); t.setResolutionScale(0.5); halves.push(t); return t; };   // (small: how many pixels they have)
  // What the taps gather from: the shop at half size, each pixel the mean of a patch as wide as the gap between taps (of what stands about as
  // far off), so that a glint opens into an even disc and a window's bar into one soft band, not into a ring of copies
  const patch = half(Fn(() => {
    const q = uv(), z = zAt(q).toVar(), g = min(MOST, disc(z)).mul(0.11).div(3).toVar(), sum = vec3(0).toVar(), W = float(0).toVar();
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const p = q.add(vec2(i, j).mul(g).mul(px)), w = i || j ? exp(abs(zAt(p).sub(z)).div(z).mul(-24)).toVar() : float(1); sum.addAssign(shop.sample(p).rgb.mul(w)); W.addAssign(w); }
    return vec4(sum.div(W), 1);
  })());
  const wideBlur = half(lens(patch, true)), blurred = half(lens(wideBlur, false));
  // The blurred picture at a pixel, from the four half-size ones round it, by how near in depth each is to what stands here: beside the edge of
  // a sharp pipe, the fire behind it takes only the fire's blur, never the pipe's. (Where both are well out of focus there is no edge left to keep, and choosing between them would draw the half-size
  // picture's own steps along it: a pipe's side ran in small saw-teeth against the fire)
  const soft = Fn(([q, z]) => {
    const size = small, own = disc(z).toVar(), at = q.mul(size).sub(0.5).toVar(), base = at.floor().toVar(), f = at.sub(base).toVar(), sum = vec3(0).toVar(), W = float(0).toVar();
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const s = blurred.sample(base.add(vec2(i + 0.5, j + 0.5)).div(size)).toVar(), w = (i ? f.x : float(1).sub(f.x)).mul(j ? f.y : float(1).sub(f.y)).add(0.02).mul(exp(abs(s.w.sub(z)).div(z).mul(smoothstep(4, 1.5, min(own, disc(s.w))).mul(-24))).add(1e-4)).toVar(); sum.addAssign(s.rgb.mul(w)); W.addAssign(w); }
    return sum.div(W);
  });

  // ---- what stands before the glass. The glass is drawn over the shop, so nothing there hides it by itself: a set with something in front of its glass (a
  // furnace's doors) puts a screen here: { on: uniform (0 or 1), seen({ eye, way, at, soft }) -> vec4: the light that comes from behind the glass there, and how
  // much of the glass one sees }. way: from the eye through the pixel, 1 m into the picture; at: where the glass is; soft(z): half the width (m) over which
  // the lens draws an edge z metres into the picture. Off, a screen costs one comparison
  const screens = [], V = { eye: uniform(new THREE.Vector3()), ahead: uniform(new THREE.Vector3()), right: uniform(new THREE.Vector3()), up: uniform(new THREE.Vector3()) };
  const glassDeep = glassPass.getTextureNode('depth'), edgeAt = z => max(disc(z).min(MOST), 1.4).mul(0.5).div(U.pixels).mul(z);
  const screened = (q, back, g) => { const c = back.mul(float(1).sub(g.a)).add(g.rgb).toVar();
    for (const s of screens) If(s.on.greaterThan(0.5).and(g.a.greaterThan(0)), () => {
      // (the nearest of a pixel and its neighbours: at the edge of the glass a pixel's own depth may be that of nothing at all)
      const one = vec2(1).div(vec2(U.width, U.height)), d = [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].map(([x, y]) => glassDeep.sample(q.add(one.mul(vec2(x, y)))).x).reduce((x, y) => min(x, y));
      const way = V.ahead.add(V.right.mul(q.x.mul(2).sub(1))).add(V.up.mul(float(1).sub(q.y.mul(2)))).toVar(), at = V.eye.add(way.mul(perspectiveDepthToViewZ(d, cameraNearU, cameraFarU).negate())).toVar(), r = s.seen({ eye: V.eye, way, at, soft: edgeAt }).toVar();
      // (`back` is the blurred shop: at a soft edge some of it is the thing in front and some what lies behind the glass, and only that is the glass's to cover.
      // The nearer one sees all of the glass, the more is `back` itself what lies behind)
      If(r.w.lessThan(0.999), () => { c.assign(max(back.add(g.rgb.sub(mix(r.rgb, back, r.w.pow(4)).mul(g.a)).mul(r.w)), back.mul(float(1).sub(r.w)).mul(0.3))); });
    });
    return c; };

  // ---- all together
  const lit = Fn(() => {
    const q = uv(), z = perspectiveDepthToViewZ(depth.sample(q).x, cameraNearU, cameraFarU).negate().toVar(), c = disc(z);
    const back = mix(shop.sample(q).rgb, soft(q, z), smoothstep(0.8, 3, c)).toVar(), g = glassPass.getTextureNode('output').sample(q).toVar();
    // (such a tool is in both pictures, soft in the shop's and sharp in the glass's. Where the sharp one ended, the bright line along a tweezer went from sharp to soft in one hard step: so it goes over into the other before that. What is in both stands as far off in the one as in the other; at its very edge, where
    // the glass's picture is only partly covered, a neighbour tells)
    If(U.held.greaterThan(1.5).and(g.a.greaterThan(0)), () => {
      const one = vec2(1).div(vec2(U.width, U.height)), twin = p => { const a = perspectiveDepthToViewZ(glassDeep.sample(p).x, cameraNearU, cameraFarU).negate(), b = zAt(p); return step(abs(a.sub(b)), b.mul(0.002)); }, own = twin(q).toVar();
      If(g.a.lessThan(0.99), () => { for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) own.assign(max(own, twin(q.add(one.mul(vec2(x, y)))))); });
      g.mulAssign(float(1).sub(own.mul(smoothstep(0.35, 0.95, c.div(U.held)))));
    });
    return vec4(max(screened(q, back, g), 0).mul(float(1 / 1.2).mul(exp(U.ev.mul(-Math.LN2)))), 1);   // now 1 is the brightest a plain sensor would hold
  })();
  const seen = convertToTexture(lit), smear = createSmear({ size: vec2(U.width, U.height), eyes: V, away: zAt, disc, glass: glassPass.getTextureNode('output'), glassAway: q => perspectiveDepthToViewZ(glassDeep.sample(q).x, cameraNearU, cameraFarU).negate() }), smeared = smear.seen(seen);   // (what goes fast, as a camera has it: smear.js)
  const glow = bloom(seen, 1, 0.75, 0), GLOW = 450;   // (the lens's glow is worked out on so many pixels across the picture's shorter side, whatever that has: it reaches so many of those, and so as far on every screen, and as far while the film plays as when it stands still)
  const picture = Fn(() => {
    const q = uv(), p = q.sub(0.5).toVar(), c = mix(smeared(q), glow.rgb.mul(0.34), U.glare).toVar();
    // light falls off toward the corners as the lens's cos^4 does
    const t = dot(p.mul(vec2(U.width.div(U.height), 1)), p.mul(vec2(U.width.div(U.height), 1)));
    c.mulAssign(float(1).div(t.mul(U.field.mul(U.field)).mul(U.vignette.mul(2)).add(1).pow2()));
    return vec4(film(U.balance.mul(c), U.colour, U.hard).pow(1 / 2.2), 1);   // (coded as a screen's, which is what smoothing edges and grain want)
  });
  // the edges are smoothed once more: beside something far out of focus the shop's own smoothing is lost
  // (but not within the glass, which smooths its own: there it cuts threads a pixel wide into dashes. But where glass stands before more glass, as a bowl's near lip does before its far wall, that edge is as sharp as an outline,
  // and thinner than a pixel, and broke into beads: there the picture is softened a little, by `lips`, the less the more paths a pixel has. Told by how much farther from the eye one of a pixel's neighbours is than another)
  const drawn = convertToTexture(picture()), print = fxaa(drawn), glassAt = glassPass.getTextureNode('output'), size = uniform(1);   // (size: how finely the picture is drawn by now, as a share of the screen's own pixels)
  const smooth = convertToTexture(Fn(() => {
    const q = uv(), one = vec2(1).div(vec2(U.width, U.height).mul(size)), least = [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].map(([x, y]) => glassAt.sample(q.add(one.mul(vec2(x, y)))).a).reduce((x, y) => min(x, y));
    const away = [[2, 0], [-2, 0], [0, 2], [0, -2]].map(([x, y]) => perspectiveDepthToViewZ(glassDeep.sample(q.add(one.mul(vec2(x, y)))).r, cameraNearU, cameraFarU).negate().toVar()), leap = away.reduce((x, y) => max(x, y)).div(away.reduce((x, y) => min(x, y)));
    const within = smoothstep(0.9, 1, least).mul(U.own).toVar(), soft = [[0.5, 0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]].map(([x, y]) => drawn.sample(q.add(one.mul(vec2(x, y)))).rgb).reduce((x, y) => x.add(y)).mul(0.25);
    return vec4(mix(print.rgb, mix(drawn.sample(q).rgb, soft, smoothstep(1.01, 1.03, leap).mul(U.lips)), within), 1);
  })());
  // A picture drawn smaller than the screen is stretched by a curve through four pixels each way (Catmull and Rom's, in five looks): straight between two of them, as the card does it by itself, every edge and thread went soft
  const stretched = Fn(() => {
    const q = uv(), c = smooth.sample(q).rgb.toVar(); If(size.lessThan(0.97), () => {
      const whole = vec2(U.width, U.height).mul(size).floor().toVar(), p = q.mul(whole).toVar(), at = p.sub(0.5).floor().add(0.5).toVar(), f = p.sub(at).toVar();
      const w0 = f.mul(f.mul(float(1).sub(f.mul(0.5))).sub(0.5)).toVar(), w1 = f.mul(f).mul(f.mul(1.5).sub(2.5)).add(1).toVar(), w2 = f.mul(f.mul(float(2).sub(f.mul(1.5))).add(0.5)).toVar(), w3 = f.mul(f).mul(f.mul(0.5).sub(0.5)).toVar(), w = w1.add(w2).toVar(), mid = at.add(w2.div(w)).div(whole).toVar(), a = at.sub(1).div(whole).toVar(), b = at.add(2).div(whole).toVar();
      const looks = [[mid.x, a.y, w.x.mul(w0.y)], [a.x, mid.y, w0.x.mul(w.y)], [mid.x, mid.y, w.x.mul(w.y)], [b.x, mid.y, w3.x.mul(w.y)], [mid.x, b.y, w.x.mul(w3.y)]], sum = vec3(0).toVar(), all = float(0).toVar(); for (const [x, y, v] of looks) { sum.addAssign(smooth.sample(vec2(x, y)).rgb.mul(v)); all.addAssign(v); }
      c.assign(max(sum.div(all), 0)); });
    return c;
  });
  const grained = Fn(() => {
    const f = stretched().toVar(), n = fract(sin(dot(screenCoordinate.xy.add(U.frame.mul(17.13)), vec2(12.9898, 78.233))).mul(43758.5453)).sub(0.5), l = dot(f, vec3(0.2126, 0.7152, 0.0722));
    f.addAssign(n.mul(U.grain).mul(float(1).sub(l.mul(0.6))).mul(smoothstep(0, 0.08, l).mul(0.7).add(0.3)));
    return vec4(max(f, 0).pow(2.2).mul(U.fade), 1);   // (three encodes again on the way out)
  })();
  pipeline.outputNode = grained;

  // (the shop's blur is drawn at half the screen's size, but not at more than two thirds of what it blurs. On a dense screen, where a moving picture is drawn at less than half, the blur alone took a third of the time)
  const softly = () => { const s = Math.min(0.5, shopPass.getResolutionScale() * 2 / 3), all = Math.min(Math.max(shopPass.getResolutionScale(), glassPass.getResolutionScale()), 1); for (const t of halves) t.setResolutionScale(s); for (const t of [seen, drawn, smooth]) t.setResolutionScale(all); size.value = all; renderer.getDrawingBufferSize(small.value).multiplyScalar(s).floor(); };
  const stage = { THREE, renderer, scene, glass, camera, U, setBalance, pipeline, shopPass, glassPass, screens, first: [],   // (first: what draws a picture of its own that the shop's shows, before each of them)
    // bodies: () => the things that may go fast just now, take: whatever is another one after a cut (smear.js); open: for how long the shutter is open, s of the film: a sixtieth, as at thirty pictures a second with the shutter open for half of each. smears: false: nothing is
    bodies: () => [], take: null, open: 1 / 60, smears: params.get('smear') !== '0', smeared: 0,
    size(w, h, ratio) {
      renderer.setPixelRatio(ratio); renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
      U.width.value = w * ratio; U.height.value = h * ratio; stage.lens(); softly(); glow.setResolutionScale(Math.min(GLOW / (Math.min(w, h) * ratio), 1));
    },
    lens() { U.pixels.value = U.height.value / 2 / Math.tan(camera.fov * Math.PI / 360); },
    fine(shop_, glass_ = shop_) { shopPass.setResolutionScale(shop_); glassPass.setResolutionScale(glass_); softly(); },   // how finely the two are drawn, each way, as a share of the screen's own pixels
    // the grain belongs to the moment, 24 a second: the same time gives the same picture, to the pixel
    render(t = 0) {
      camera.updateMatrixWorld(); stage.smeared = stage.smears ? smear.go({ camera, time: t, open: stage.open, take: stage.take, bodies: stage.bodies() }) : 0; if (!stage.smears) smear.on.value = 0;
      if (smear.on.value || screens.some(s => s.on.value)) { const e = camera.matrixWorld.elements, k = Math.tan(camera.fov * Math.PI / 360); V.eye.value.setFromMatrixPosition(camera.matrixWorld); V.right.value.set(e[0], e[1], e[2]).multiplyScalar(k * camera.aspect); V.up.value.set(e[4], e[5], e[6]).multiplyScalar(k); V.ahead.value.set(-e[8], -e[9], -e[10]); }
      for (const draw of stage.first) draw(); U.frame.value = Math.floor(t * 24) % 997; pipeline.render();
    } };
  return stage;
}
