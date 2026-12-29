// Gather, Gate 1: the finished bowl and the glowing gather, turning in the shop.
import * as THREE from 'three/webgpu';
import { createStage } from './stage.js';
import { createShop } from './shop.js';
import { createGlassware } from './glassware.js';

import { createUI, stop } from './ui.js';
import { createResolution } from 'daedala/perf';

const q = new URLSearchParams(location.search), num = (k, d) => (q.has(k) ? parseFloat(q.get(k)) : d), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
globalThis.__daedalaReady = false;

// (a screen turned from lying to standing wants another picture: the page is laid out afresh, and this is what it was showing)
const kept = (() => { try { const v = JSON.parse(sessionStorage.getItem('gather') ?? 'null'); sessionStorage.removeItem('gather'); return v; } catch { return null; } })();

async function start() {
  if (!navigator.gpu) { stop('This is only a picture of it. To heat the glass yourself, open this link in current Chrome or Edge, or in Safari 26.', true); throw new Error('no WebGPU'); }
  const t0 = performance.now(), stage = await createStage({ params: q }), { renderer, camera, U } = stage, upright = () => innerWidth / innerHeight < 0.8; stage.tall = upright(); stage.dense = num('dpr', devicePixelRatio) >= 1.75;
  if (kept?.glass && !q.has('glass')) q.set('glass', kept.glass);
  const shop = await createShop(stage, q), ware = await createGlassware(stage, shop, q), V = { ...shop.view, ...(stage.tall ? shop.view.tall : {}) };
  // The bowl comes in from the fire and cools by itself: at true speed while there is anything to see, then ever faster, and the page says
  // so. Once it is cold and nobody has touched the page for a while it goes back into the fire, so that something is always happening.
  // ?heat= holds it at one temperature.
  const pinned = q.has('heat') || q.has('t') || q.has('shot'), START = 780, HOT = 850, SLOW = 560, IDLE = 8;
  let heat = num('heat', pinned ? 20 : kept?.heat ?? START), held_ = pinned, gone = ware.since(heat), wait = 0.4, rise = null, idle = 0; ware.heat(heat);
  const reheat = (seconds = 3.2) => { if (!pinned) rise = { from: heat, t: 0, seconds: seconds * Math.min(1, 0.35 + Math.max(HOT - heat, 0) / HOT) }; };
  const cool = dt => {
    idle += dt;
    if (rise) { // back into the fire, over a few seconds
      rise.t = Math.min(1, rise.t + dt / rise.seconds); const k = rise.t * rise.t * (3 - 2 * rise.t); heat = rise.from + (HOT - rise.from) * k; if (rise.t === 1) { rise = null; heat = HOT; gone = ware.since(heat); wait = 0.4; } ware.heat(heat); ui?.set(heat, 'back in the fire'); return;
    }
    if (held_ || heat <= 25) { if (!held_ && !pinned && idle > IDLE) { idle = 0; reheat(4); } return; } if (wait > 0) { wait -= dt; return; }
    const fast = heat > SLOW ? 1 : heat > 380 ? 8 : 60; gone += dt * fast; heat = Math.max(20, ware.after(gone)); if (heat < 45) { heat = 20; idle = Math.min(idle, 0); } ware.heat(heat); ui?.set(heat, heat > SLOW ? 'cooling in real time' : heat > 25 ? 'cooling, sped up' : '');
  };

  // ---- the camera: a slow drift, and dragging to look round, kept to where the picture holds
  const home = (q.get('cam') ?? '').split(',').map(Number), pose = home.length >= 6 ? home : V.camera, look = new THREE.Vector3(...pose.slice(3)), off = new THREE.Vector3(...pose.slice(0, 3)).sub(look), far = off.length();
  const base = { yaw: Math.atan2(off.x, off.z), pitch: Math.asin(off.y / far) }, rest = look.clone(), turn = { yaw: 0, pitch: 0, zoom: 1, wantYaw: num('yaw', 0) * Math.PI / 180, wantPitch: num('pitch', 0) * Math.PI / 180, wantZoom: 1 };
  Object.assign(turn, { yaw: turn.wantYaw, pitch: turn.wantPitch }); const LIMIT = { left: 0.62, right: 0.26, up: 0.35, down: 0.25, near: 0.52, far: 1.14 };
  U.aperture.value = num('aperture', V.aperture); const exposure = c => { const k = Math.min(Math.max((c - 560) / 260, 0), 1); return V.ev + V.hot * k * k * (3 - 2 * k); };   // (as a camera would, it closes a little while the bowl glows; chosen)
  U.ev.value = num('ev', exposure(heat)); stage.setBalance(num('wb', V.balance));
  const BOWL_AT = new THREE.Vector3(0.01, 0.052, 0); let close = 0, going = 0;   // (close: whether one has gone up to the gather; going: how far on the way)
  const place = (t, dt) => {
    const k = 1 - Math.exp(-dt * 5); turn.yaw += (turn.wantYaw - turn.yaw) * k; turn.pitch += (turn.wantPitch - turn.pitch) * k; turn.zoom += (turn.wantZoom - turn.zoom) * k;
    going += (close - going) * (1 - Math.exp(-dt * 2.6)); look.lerpVectors(rest, BOWL_AT, Math.min(Math.max(1 - turn.zoom, 0) / 0.5, 1) * 0.72 * (1 - going)); look.lerp(ware.heart, going * 0.94);   // (nearer is nearer to the bowl)
    const drift = still || q.has('t') ? 0 : 1, yaw = base.yaw + turn.yaw + drift * 0.045 * Math.sin(t * 0.11), pitch = base.pitch + turn.pitch + drift * 0.012 * Math.sin(t * 0.083), r = far * turn.zoom * (1 - 0.42 * going);
    camera.position.set(look.x + r * Math.sin(yaw) * Math.cos(pitch), look.y + r * Math.sin(pitch), look.z + r * Math.cos(yaw) * Math.cos(pitch)); camera.lookAt(look); camera.updateMatrixWorld();
    U.focus.value = going > 0.02 && !q.has('focus') ? THREE.MathUtils.lerp(camera.position.distanceTo(V.focusAt), camera.position.distanceTo(ware.heart), going) : q.has('focus') ? num('focus', 1) : Math.max(0.2, (V.focusAt ? camera.position.distanceTo(V.focusAt) : r) * (V.focus ?? 1));
  };
  // (?field=1.5: the same view from the same place with half as much again round it, for the still that is shown while the page loads)
  const field = U.field.value = num('field', 1), fit = () => { // (a window narrower than the picture sees it whole, with more above and below)
    const a = innerWidth / innerHeight, whole = q.has('cam') || field > 1 ? 1 : Math.max(1, (stage.tall ? 0.5 : 1.76) / a); camera.fov = 2 * Math.atan(field * whole * Math.tan(num('fov', V.fov) * Math.PI / 360)) * 180 / Math.PI; // (no more than about five and a half million pixels: past that nobody sees the difference and every frame costs more)
    stage.size(innerWidth, innerHeight, Math.min(devicePixelRatio, num('dpr', 2), Math.sqrt(num('pixels', 5.5e6) / (innerWidth * innerHeight))) * num('scale', 1)); };
  let turned = 0; fit(); addEventListener('resize', () => { fit(); clearTimeout(turned); if (upright() !== stage.tall && !q.has('shot')) turned = setTimeout(() => { try { sessionStorage.setItem('gather', JSON.stringify({ heat, glass: ware.glass })); } catch { /* it starts afresh */ } location.reload(); }, 250); }); place(0, 1); shop.capture(ware);
  // One finger or the mouse looks round; two fingers, or the wheel, come nearer; a tap on the bowl puts it back in the fire, a tap on the
  // gather goes up to it and another comes back.
  const el = renderer.domElement, within = (v, a, b) => Math.max(a, Math.min(b, v)), clampTo = () => { turn.wantYaw = within(turn.wantYaw, -LIMIT.left, LIMIT.right); turn.wantPitch = within(turn.wantPitch, -LIMIT.down, LIMIT.up); turn.wantZoom = within(turn.wantZoom, LIMIT.near, LIMIT.far); };
  const touch = new Map(), spread = () => { const [a, b] = [...touch.values()]; return Math.hypot(a.x - b.x, a.y - b.y); }; let apart = 0, moved = 0; el.style.cursor = 'grab';
  el.addEventListener('pointerdown', e => { touch.set(e.pointerId, { x: e.clientX, y: e.clientY }); el.setPointerCapture(e.pointerId); if (touch.size === 1) moved = 0; if (touch.size === 2) { apart = spread(); moved = 99; } el.style.cursor = 'grabbing'; idle = 0; ui?.wake(); });
  el.addEventListener('pointermove', e => {
    ui?.wake(); const p = touch.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; idle = 0; moved += Math.abs(dx) + Math.abs(dy);
    if (touch.size === 2) { const d = spread(); turn.wantZoom *= apart / Math.max(d, 1); apart = d; } else if (touch.size === 1 && moved > 4) { turn.wantYaw -= dx * 0.0026; turn.wantPitch += dy * 0.0022; }
    clampTo();
  });
  const onScreen = p => { const v = p.clone().project(camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }, over = (x, y) => { // what is under a tap: the bowl, the gather, or nothing
    const size = innerHeight / 2 / Math.tan(camera.fov * Math.PI / 360), near = (p, r) => { const [a, b] = onScreen(p); return Math.hypot(a - x, b - y) < r * size / camera.position.distanceTo(p); };
    return near(ware.heart, 0.075) ? 'gather' : near(new THREE.Vector3(0, 0.04, 0), 0.15) ? 'bowl' : null;
  };
  for (const k of ['pointerup', 'pointercancel']) el.addEventListener(k, e => { if (!touch.delete(e.pointerId)) return; if (touch.size) return; el.style.cursor = 'grab'; if (k === 'pointerup' && moved <= 4) { const what = over(e.clientX, e.clientY); if (what === 'bowl') { idle = 0; reheat(2.2); } else if (what === 'gather' || close) close = close ? 0 : 1; } });
  el.addEventListener('wheel', e => { e.preventDefault(); turn.wantZoom *= Math.exp(e.deltaY * 0.0008); clampTo(); idle = 0; ui?.wake(); }, { passive: false });

  const ui = q.has('shot') ? null : createUI({ heat, glass: ware.glass, onHeat: c => { heat = c; ware.heat(c); ui.set(c); }, onHold: on => { held_ = on; rise = null; idle = 0; if (!on) { gone = ware.since(heat); wait = 5; ui.set(heat, 'holding'); } }, onGlass: n => { idle = 0; ware.pick(n); }, onSave: () => { saving = true; } });
  ware.samples(num('spp', stage.dense ? 1 : 2)); await ware.warm();

  // when frames run late the shop is drawn smaller, and the glass a little (its canes are what one looks at); larger again when there is room
  const drawAt = k => stage.fine(k, Math.max(k, 0.75)), sharp = createResolution({ min: 0.55, apply: drawAt }), adapt = !q.has('shot') && !q.has('fixed');

  let last = performance.now(), t = num('t', 0), frames = [], busy = false, saving = false; const frozen = q.has('t');
  const draw = dt => { cool(dt); if (!q.has('ev')) U.ev.value = exposure(heat); ware.turn(t); place(t, dt); stage.render(t); };
  // what a frame really costs, whatever the screen's rate: many at once, waited for together (three draws its passes once per tick of its own
  // frame counter, so that is moved on by hand)
  const cost = async (n, dt = 0.016) => { const queue = renderer.backend.device.queue; await queue.onSubmittedWorkDone(); const a = performance.now(); for (let i = 0; i < n; i++) { renderer._nodes.nodeFrame.update(); draw(dt); } await queue.onSubmittedWorkDone(); return (performance.now() - a) / n; };
  // behind the opening picture, a few frames are timed, and the page starts at a sharpness this machine can hold
  if (adapt) { await cost(2, 0); const ms = await cost(5, 0), room = Math.sqrt(Math.min(1, Math.max(0.2, (14.5 / ms - 0.3) / 0.7))); sharp.reset(Math.max(0.55, Math.floor(room * 10) / 10)); }
  renderer.setAnimationLoop(() => {
    if (busy) return; const now = performance.now(), dt = Math.min((now - last) / 1000, 0.1); frames.push(now - last); if (frames.length > 120) frames.shift(); if (adapt && globalThis.__daedalaReady && !document.hidden) sharp.feed(now - last); last = now; if (!frozen) t += dt;
    if (saving) { // a picture to keep: one frame at full sharpness, with more light paths a pixel, and no words on it
      saving = false; const n = ware.samples(8); drawAt(1); draw(0); renderer.domElement.toBlob(b => ui.keep(b), 'image/jpeg', 0.93); ware.samples(n); drawAt(sharp.scale); return;
    }
    draw(dt); if (!globalThis.__daedalaReady) { globalThis.__daedalaReady = true; globalThis.__gatherFirst = Math.round(performance.now() - t0); setTimeout(() => ui?.show(), 700); const w = document.getElementById('wait'); if (w && q.has('shot')) w.remove(); else if (w) { w.classList.add('done'); setTimeout(() => w.remove(), 700); } }
  });
  globalThis.__gather = { stage, shop, ware, ui, turn, close: () => close, heat: () => heat, where: k => onScreen(k === 'gather' ? ware.heart : new THREE.Vector3(0, 0.04, 0)), async report() {
    const f = [...frames].sort((a, b) => a - b), r = { firstMs: globalThis.__gatherFirst, frameMs: +(f[f.length >> 1] ?? 0).toFixed(1), worstMs: +(f[Math.floor(f.length * 0.95)] ?? 0).toFixed(1), scale: sharp.scale, calls: renderer.info.render.drawCalls, tris: renderer.info.render.triangles };
    if (q.has('time')) { busy = true; await cost(4); const w = []; for (let i = 0; i < 3; i++) w.push(await cost(16)); busy = false; r.costMs = +w.sort((x, y) => x - y)[1].toFixed(2); }
    return r;
  } };
}
start().catch(e => { console.error(e); globalThis.__daedalaReady = { error: String(e?.message ?? e) }; if (!document.querySelector('.g-stop')) stop('The shop could not open. Reload the page; if it happens again, this browser or graphics card may not be able to run it.'); });
