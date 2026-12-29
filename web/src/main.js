// Gather: a glass bowl is made, from the furnace to the table. The glass moves as it was worked out to (web/public/data/making.pack); the page plays it,
// and one can take hold of its time, look round it, and keep a picture.
import { createResolution } from 'daedala/perf';
import { Vector3 } from 'three/webgpu';
import { createControls } from './controls.js';
import { CHAPTERS, LIVES, MORNING, saidAt } from './film.js';
import { createMaking, edgeOf } from './making.js';
import { createPace } from './pace.js';
import { createShop } from './shop.js';
import { createStage } from './stage.js';
import { stop } from './ui.js';

const SHELF = 'gather-bowls', q = new URLSearchParams(location.search), num = (k, d) => (q.has(k) ? parseFloat(q.get(k)) : d), clamp = (v, a, b) => Math.min(Math.max(v, a), b), STRAIGHT = { yaw: 0, pitch: 0, zoom: 1, sun: 0 };   // (STRAIGHT: as the shot itself has it, nothing swung round or moved)
globalThis.__daedalaReady = false;

// Every shader the film needs is made before it begins. One after the other that took ten seconds in Chrome on the first visit, and three times as long in Safari: so they are made side by side. Until the promise it gives is called for, what is drawn for the first time is not waited for: its shader is begun, and it is left out of the
// picture (three.js does that by itself for whatever it is still making: only its door for it is not a public one, so where that is missing they are made as before)
// on, off: from when on, and until when; far: how much of what was begun is done; all: when all of it is
const sideBySide = renderer => { const P = renderer._pipelines, own = P?.getForRender; if (typeof own !== 'function' || typeof P.isReady !== 'function') return { far: 1, on() {}, off() {}, all: async () => {} }; const making_ = [], beside = function (o, promises = null) { return own.call(this, o, promises ?? making_); }; let told = 0, n = 0; return { on() { P.getForRender = beside; }, off() { P.getForRender = own; }, get far() { while (told < making_.length) making_[told++].then(() => n++, () => n++); return n / Math.max(told, 1); }, async all() { await Promise.allSettled(making_); } }; };
const breath = () => new Promise(r => setTimeout(r, 0));
// (on the first visit that can take Safari half a minute, and later ones some four seconds: whoever waits longer than those is told so, and sees how far it is)
const waiting = () => { const w = document.getElementById('wait'), line = w?.querySelector('b'), said = w?.querySelector('span'), late = setTimeout(() => { if (!line) return; said.textContent = 'Lighting the furnace. The first visit takes a little longer'; w.classList.add('slow'); }, 4500); let far = 0; return { far: k => { far = Math.max(far, k); if (line) line.style.transform = `scaleX(${far.toFixed(3)})`; }, over: () => clearTimeout(late) }; };

async function start() {
  if (!navigator.gpu) { stop('This is only a picture of it. To see the bowl made, open this link in current Chrome or Edge, or in Safari 26.', true); throw new Error('no WebGPU'); }
  const t0 = performance.now(), wait = waiting(), beats = []; let loading = true; { let was = 0; const tick = now => { if (was) beats.push(now - was); was = now; if (loading) requestAnimationFrame(tick); }; requestAnimationFrame(tick); }   // (beats: how often this screen shows a picture, while there is next to nothing to draw)
  const dense = () => num('dpr', devicePixelRatio) >= 1.75, stage = await createStage({ params: q }), { renderer } = stage, small = Math.min(innerWidth, innerHeight) < 600;
  const shop = await createShop(stage, q), making = await createMaking(stage, shop, { samples: num('spp', dense() ? 1 : 2), chips: num('chips', small ? 0.6 : 1) }), { shots, long, view, glass } = making; shop.dress();
  const made = sideBySide(renderer), tries = {}; for (const k of ['ev', 'work', 'dense', 'haze', 'lamp', 'room', 'aperture', 'fov']) if (q.has(k)) tries[k] = num(k);
  const samples = n => { glass.U.samples.value = n; glass.U.edge.value = edgeOf(n); stage.U.lips.value = 1 / n; };

  // ---- the film's time. ?at= seconds into it, or <shot>:<seconds>; ?hold stays there
  const place = q.get('at') ?? '', named = place.includes(':') ? shots.find(s => s.name === place.split(':')[0]) : null, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let T = clamp(named ? named.begins + +place.split(':')[1] : num('at', 0) || 0, 0, long), aimed = null, playing = !q.has('hold') && !still, held = false, shot = null, idle = 0, over = false, drag = false, let_ = 0;
  const caught = s => shop.capture(making, (typeof s.capture === 'function' ? s.capture(T - s.begins) : s.capture) ?? (s.set === 'stone' ? undefined : [0.62, 0.09, 0.03]));
  const cut = s => { // into another shot: the shop is caught in the glass from where the glass is now
    const t = T - s.begins; shot = s; within(view); if (live()) tune(); if (s.set !== 'fire' && s.set !== 'pot') { making.enter({ ...s, set: s.set === 'stone' ? 'stone' : null }, tries); making.go(t, tries); caught(s); } making.enter(s, tries); if (adapt) samples(pace.paths(sharp.scale, s));
  };
  const step = dt => {
    idle += dt; if (aimed !== null) { const d = aimed - T; T = Math.abs(d) > 5 ? aimed : Math.abs(d) < 0.004 ? aimed : T + d * (1 - Math.exp(-dt * 16)); if (!held && T === aimed) aimed = null; } else if (playing && !held) T += dt;
    over = T >= long; if (over && !playing) T = Math.min(T, long + LIVES); if (over && playing && idle > 45 && T > long + 45) { T = 0; Object.assign(view, STRAIGHT); Object.assign(want, STRAIGHT); idle = 0; }   // (left alone, it is made again)
  };

  // ---- a visitor's own turn at the pipe (yours.js), while there is one: then that says which shot is shown, and which second of it. What it takes is fetched when somebody wants it
  // (sent: the bowl that is made once more, if it is one: from an address, or from the shelf, and then it is mine_; halted: it is stopped, as the film can be)
  let own = null, bench = null, panel = null, parts = null, chosen = null, laid = '', sent = null, mine_ = false, halted = false; const fetches = () => (parts ??= Promise.all([import('./bench.js'), import('./yours.js'), import('./offers.js'), import('./yours-ui.js'), import('../../making/letter.js')]).catch(e => { parts = null; throw e; }));
  const letters = async () => { const [, , { GLASS, GRAIN }] = await fetches(); return { glasses: Object.keys(GLASS), grains: Object.keys(GRAIN) }; };
  // (what an address brings is worked out while the page still loads, so that whoever opens it need not wait as long to see it finished. early: { was, run })
  let early = null; if (q.has('bowl')) (async () => { const [{ createBench }, , , , { read }] = await fetches(), was = read(q.get('bowl'), await letters()); bench ??= createBench(making.rec.film); await bench.ready; if (was && !own) early = { was, run: bench.begin(was.marks) }; })().catch(() => {});
  // the bowls that were made here, in this browser and nowhere else: a small picture of each, and its letters (MANY of them: chosen). owes: the one that has just been finished, whose picture is taken with the next that is drawn
  const MANY = 8, kept = () => { try { return JSON.parse(localStorage.getItem(SHELF) ?? '[]').filter(k => typeof k?.bowl === 'string' && /^data:image\/jpeg;base64,[\w+/=]+$/.test(k.seen)); } catch { return []; } }; let owes = null, took_ = false;   // (took_: a coarse picture of it is there already, which the fine one takes the place of)
  const keeps = () => { const { REST } = making, side = 132, c = document.createElement('canvas'), el = renderer.domElement, at = new Vector3(0, REST.high * 0.46, 0), far = at.distanceTo(stage.camera.position), px = el.height / (2 * Math.tan(stage.camera.fov * Math.PI / 360) * far), half = Math.max(REST.wide, REST.high * 0.62) * 1.22 * px; at.project(stage.camera); c.width = c.height = side;
    const part = Math.min(half, el.width / 2, el.height / 2), from = (v, all) => clamp((v + 1) / 2 * all - part, 0, all - 2 * part); c.getContext('2d').drawImage(el, from(at.x, el.width), from(-at.y, el.height), 2 * part, 2 * part, 0, 0, side, side); const bowl = owes; if (crisp) owes = null; else took_ = true; try { localStorage.setItem(SHELF, JSON.stringify([{ bowl, seen: c.toDataURL('image/jpeg', 0.82) }, ...kept().filter(k => k.bowl !== bowl)].slice(0, MANY))); } catch (e) { console.warn('there is no room to keep it:', e); } panel?.shelf(kept(), bowl); };
  // (what has been chosen is on the steel at once: another glass takes 15 ms, other grains some 60 to 100)
  const lays = async ({ rolled = null, ...c }, what = null) => { const [, , { asked, tells }] = await fetches(), a = asked({ ...c, rolled }), grains = JSON.stringify(a.strew); chosen = c; making.dye(a.dye, a.other); if (grains !== laid) { laid = grains; making.strew(a.strew); } making.wear(a.wear); own?.wears({ ...a, tells: what && tells(what, c) }); idle = 0; };
  // (a bowl is all in its address: it stands there as soon as it is finished, so that it is still there when the page is loaded again)
  const address = bowl => { const u = new URL(location.href); for (const k of [...u.searchParams.keys()]) if (k !== 'dev') u.searchParams.delete(k); if (bowl) u.searchParams.set('bowl', bowl); return u.href; }, stands = bowl => { try { history.replaceState(null, '', address(bowl)); } catch { /* (a page inside another may not) */ } };
  // (what was chosen, and how far it was rolled over that: a bowl that is not rolled to the end is another)
  const all_ = () => ({ ...chosen, ...(own.rolled && { rolled: own.rolled }) });
  // was: { chosen, marks }: a bowl that is known already, made once more; mine: and it was made here
  const opens = async (was = null, mine = false) => {
    const [{ createBench }, { createTurn }, { USUAL, LOTS, asked, swatch }, { createTurnUI }, { write }] = await fetches(); bench ??= createBench(making.rec.film); await bench.ready; const names = await letters();
    panel ??= ui && createTurnUI(ui, { chosen: chosen ?? USUAL, swatch, onPick: lays, onRoll: () => own?.roll(), onHold: on => own?.hold(on), onTip: by => own?.tip(by), onLeave: () => own?.leave(), onAgain: () => { stands(null); return opens(); }, onWatch: () => opens({ chosen: all_(), marks: own.marks }, !sent || mine_), onShelf: async bowl => { const [, , , , { read }] = await fetches(), was = read(bowl, names); if (was) { await opens(was, true); ui.show('Your bowl, made once more', `${ui.finger ? 'Tap' : 'Click'} to stop it. Drag to look round.`); } }, onAhead: () => { halted = false; own?.ahead(); ui.hush(); }, onFilm: closes, onLink: async () => { const url = address(own.letters()); if (ui.finger && navigator.share) try { await navigator.share({ title: 'A glass bowl', text: 'I made this glass bowl.', url }); return null; } catch (e) { if (e.name === 'AbortError') return null; } try { await navigator.clipboard.writeText(url); return true; } catch { return false; } } });   // (on a phone it goes to whoever one likes, by whatever one sends things with)
    made.on(); making.readies(made).catch(e => console.warn('the metal is left out:', e)); await lays(was?.chosen ?? { ...(chosen ?? USUAL), own: 1 + crypto.getRandomValues(new Uint16Array(1))[0] % LOTS });   // (no two alike: another lot of grains for every one that is begun)
    own = createTurn({ making, bench, marks: was?.marks ?? null, camera: stage.camera, aside: !was && ui && kept().length ? `Hold the ${ui.finger ? 'picture' : 'mouse button'} to go faster` : null, ...(was && early?.was === was && { run: early.run }) }); early = null; sent = was; mine_ = mine; own.letters = () => write(all_(), own.marks, names); own.wears(asked({ ...chosen, rolled: was?.chosen.rolled ?? null })); halted = false; T = 0; shot = null; aimed = null; playing = true; over = false; Object.assign(want, STRAIGHT); Object.assign(view, want); panel?.choose(chosen); panel?.shelf(kept()); panel?.show(true, { sent: !!was, mine: mine || !was }); return own;
  };
  const closes = () => { if (!own) return; stands(null); own.stop(); own = null; laid = ''; making.play().settle().dye('cobalt').wear(null); making.strew(); made.off(); panel?.show(false); T = 0; shot = null; over = false; playing = true; Object.assign(want, STRAIGHT); Object.assign(view, want); };
  // a finger that turns the pipe: it may go any way it likes, straight or in circles. How far it goes is how far the pipe is rolled under it (ROLLS: px for a whole turn, as a pipe 26 mm thick is seen there: chosen); which way, is told by the glass under it as it sets out; and when it turns back, so does the pipe
  const ROLLS = 640, grip = { id: null, x: 0, y: 0, by: [0, 0], way: null, sense: 1 };
  const grips = e => { grip.id = e.pointerId; grip.x = e.clientX; grip.y = e.clientY; grip.by = [0, 0]; grip.way = null; };
  const drags = e => { own.tip((grip.y - e.clientY) / innerHeight); if (own.wants !== 'turn') { grip.x = e.clientX; grip.y = e.clientY; return; } grip.by[0] += e.clientX - grip.x; grip.by[1] += e.clientY - grip.y; grip.x = e.clientX; grip.y = e.clientY; const [a, b] = grip.by, far = Math.hypot(a, b); if (far < (grip.way ? 3 : 6)) return; const d = [a / far, b / far]; grip.by = [0, 0];
    if (!grip.way) { const [u, v] = making.goes([(e.clientX - innerWidth / 2) / (innerHeight / 2), 1 - 2 * e.clientY / innerHeight]), with_ = u * d[0] + v * d[1]; grip.sense = Math.abs(with_) > 0.2 ? Math.sign(with_) : Math.sign(d[0] + d[1]) || 1; grip.way = d; }
    else if (d[0] * grip.way[0] + d[1] * grip.way[1] < -0.2) { grip.sense = -grip.sense; grip.way = d; } else { const k = Math.min(far / 40, 1), w = grip.way.map((v, i) => v + (d[i] - v) * k), l = Math.hypot(...w) || 1; grip.way = w.map(v => v / l); }
    own.turn(grip.sense * far * 2 * Math.PI / ROLLS); };
  const asks = () => own && (own.wants === 'turn' || own.wants === 'hold');

  // ---- looking round: dragged, it swings, and comes back to where the shot has it; on the finished bowl it stays where it is put
  const want = { ...STRAIGHT }, resting = () => shot?.set === 'stone', LIMIT = () => (resting() ? shot.swings(stage.camera.aspect) : { left: 0.42, right: 0.42, up: 0.30, down: 0.16, near: 0.72, far: 1.08, ...shot?.swings });   // (swings: less, where a furnace's wall would come before the glass; and round the finished bowl one may walk as one likes)
  const within = v => { const L = LIMIT(); v.yaw = clamp(v.yaw, -L.left, L.right); v.pitch = clamp(v.pitch, -L.down, L.up); v.zoom = clamp(v.zoom, L.near, L.far); if (!resting()) v.sun = 0; };   // (what is wished for, and at a cut what is seen too: a shot that may swing less must not begin beyond that)
  // (CREEP: no slower than this does the view come to where it is wanted, radians a second: chosen; a third of a pixel from one picture to the next. The fine picture waits for it to be there)
  const CREEP = 0.05, swing = dt => { if (!drag && !resting() && (own ? !halted : playing)) { let_ += dt; if (let_ > 0.7) { const k = 1 - Math.exp(-dt * 1.6); want.yaw -= want.yaw * k; want.pitch -= want.pitch * k; want.zoom += (1 - want.zoom) * k; } } const k = 1 - Math.exp(-dt * 7); within(want); for (const n in view) { const d = want[n] - view[n], by = Math.max(Math.abs(d) * k, dt * CREEP); view[n] = Math.abs(d) <= by ? want[n] : view[n] + Math.sign(d) * by; } };
  const el = renderer.domElement, touch = new Map(), spread = () => { const [a, b] = [...touch.values()]; return Math.hypot(a.x - b.x, a.y - b.y); }; let apart = 0, moved = 0, since = 0, rushed = false, onward = false; el.style.cursor = 'grab';
  // (a finger that rests on the picture for longer than STILL, ms, while there is nothing for it to do: then what one only watches goes by faster, yours.js; and so by the arrow key that points onward. Chosen)
  const STILL = 350, hurries = () => !!own && !halted && !own.wants && !own.over && (onward || drag && touch.size === 1 && moved <= 4 && performance.now() - since > STILL);
  el.addEventListener('pointerdown', e => { if (e.button) return; if (asks()) { if (grip.id !== null) return; el.setPointerCapture(e.pointerId); grips(e); own.hold(true); return; } touch.set(e.pointerId, { x: e.clientX, y: e.clientY }); el.setPointerCapture(e.pointerId); if (touch.size === 1) { moved = 0; since = performance.now(); rushed = false; } if (touch.size === 2) { apart = spread(); moved = 99; } drag = true; el.style.cursor = 'grabbing'; idle = 0; });
  el.addEventListener('pointermove', e => {
    if (e.pointerId === grip.id) { if (own) drags(e); return; } const p = touch.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; idle = 0; let_ = 0; moved += Math.abs(dx) + Math.abs(dy);
    if (touch.size === 2) { const d = spread(); want.zoom *= apart / Math.max(d, 1); apart = d; } else if (touch.size === 1 && moved > 4) { want.yaw -= dx * 0.0026; want.pitch += dy * 0.0022; }
  });
  for (const k of ['pointerup', 'pointercancel']) el.addEventListener(k, e => { if (e.pointerId === grip.id) { grip.id = null; own?.hold(false); return; } if (!touch.delete(e.pointerId) || touch.size) return; drag = false; let_ = 0; el.style.cursor = 'grab'; if (k === 'pointerup' && moved <= 4 && !rushed) play(); });
  el.addEventListener('wheel', e => { e.preventDefault(); want.zoom *= Math.exp(e.deltaY * 0.0008); let_ = -1; idle = 0; ui?.wake(); }, { passive: false });
  // (by keys: the space bar holds, the arrows turn)
  { const way = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }; addEventListener('keydown', e => { if (own && !own.wants && e.key === 'ArrowRight') { onward = true; e.preventDefault(); } if (!asks() || e.target instanceof HTMLButtonElement && e.key === 'Enter') return; if (e.key === ' ' && own.wants === 'hold') { if (!e.repeat) own.hold(true); e.preventDefault(); } else if (way[e.key]) { own.key(way[e.key]); e.preventDefault(); } });
    addEventListener('keyup', e => { if (e.key === 'ArrowRight') onward = false; if (!own) return; if (e.key === ' ') own.hold(false); else if (way[e.key]) own.key(0); }); addEventListener('blur', () => { onward = false; own?.hold(false); own?.key(0); }); }
  addEventListener('keydown', e => { if (e.key === 'Escape' && !e.repeat && own && (sent || own.over || own.failed || own.wants === 'choose' || !panel || panel.leaves())) closes(); });
  const play = () => { if (own) { if (!own.wants && !own.over && !own.failed && !own.lately) halted = !halted; return; } idle = 0; if (over) { T = 0; aimed = null; Object.assign(want, STRAIGHT); Object.assign(view, want); playing = true; } else playing = !playing; };

  // ---- what is said, and the bar
  // (how hot it is: the mean of its hottest tenth, which is what is being worked. The mean of all of it has the cold foot in it, and the pipe's end)
  const heat = () => { const c = Float32Array.from(making.rec.shape.celsius).sort(), n = Math.max(Math.round(c.length / 10), 1); let sum = 0; for (let i = c.length - n; i < c.length; i++) sum += c[i]; return sum / n; };
  const chapters = CHAPTERS.map(([first, name, tone], i) => ({ name, tone, from: shots.find(s => s.name === first).begins, to: CHAPTERS[i + 1] ? shots.find(s => s.name === CHAPTERS[i + 1][0]).begins : long }));
  const ui = q.has('shot') ? null : createControls({ chapters, long, onTurn: () => opens(), onSeek: t => { aimed = clamp(t, 0, long); idle = 0; if (over) T = Math.min(T, long); }, onHold: on => { held = on; idle = 0; }, onPlay: play, onSave: () => { saving = true; }, sun: MORNING, onSun: by => { want.sun = by; idle = 0; } }); if (q.has('clean')) ui?.root.classList.add('clean');

  // ---- the picture's size: no more than about five and a half million pixels, past which nobody sees the difference and every frame costs more. And how finely the film is drawn into it while it plays, which src/pace.js works out for each shot
  const pace = createPace(shots, { paths: q.has('spp') ? num('spp') : 0 }), adapt = !q.has('shot') && !q.has('fixed'), live = () => adapt && globalThis.__daedalaReady === true; let crisp = false, sharp = null;
  const ratio = () => Math.min(devicePixelRatio, num('dpr', 2), Math.sqrt(num('pixels', 5.5e6) / (innerWidth * innerHeight))) * num('scale', 1), fit = () => stage.size(innerWidth, innerHeight, ratio());
  const drawAt = size => stage.fine(size), playAt = k => { samples(pace.paths(k, shot)); drawAt(pace.size(k)); };
  // the screen that the page is on, and its window, as they are now
  const look = () => { const news = pace.screen({ dense: dense(), pixels: innerWidth * innerHeight * ratio() ** 2 }); if (news || !sharp) sharp = createResolution({ min: pace.least, apply: playAt }); return news; };
  // a shot begins as finely drawn as is known to be in time, and gets no finer than was worked out for it: it may grow heavier before it ends, and a stutter is seen sooner than a tenth more sharpness
  const tune = (s = shot) => { const { at, most, least } = pace.plan(s); sharp = createResolution({ min: least, apply: playAt }); sharp.reset(at, most); };
  look(); samples(pace.plain); fit();
  const resized = () => { const news = look(); if (news && live()) tune(); fit(); };
  addEventListener('resize', resized); let density = devicePixelRatio;   // (taken to another screen a window need not change its size, and nothing tells: the loop below looks)
  let last = performance.now(), saving = false, busy = false; const frames = [];
  const move = dt => { let s; if (own) { const fast = hurries(); rushed ||= fast; own.hurry(fast); const o = own.step(halted ? 0 : dt), was = over; s = o.shot; T = s.begins + o.t; over = own.over; if (over && !was) try { const bowl = own.letters(); stands(bowl); if (!sent || mine_) { owes = bowl; took_ = false; } } catch (e) { console.warn('this bowl is not kept:', e); } } else { step(dt); s = making.shotAt(T); } if (s !== shot) cut(s); swing(dt); }, show = () => { making.go(T - shot.begins, crisp ? { ...tries, rests: true, legs: 24, pieces: 8 } : rested > 0 ? { ...tries, rests: true } : tries); stage.open = (own?.rush ?? 1) / 60; stage.render(T); if (owes !== null && own?.over && (crisp || !took_)) keeps(); }, draw = dt => { move(dt); show(); };
  const cost = async (n, dt = 0) => { const queue = renderer.backend.device.queue; await queue.onSubmittedWorkDone(); const a = performance.now(); for (let i = 0; i < n; i++) { renderer._nodes.nodeFrame.update(); draw(dt); } await queue.onSubmittedWorkDone(); return (performance.now() - a) / n; };
  // (what appears later in the film is drawn once now, behind the opening picture, so that no cut has to wait for it)
  if (adapt || q.has('warm')) { const now = T, queue = renderer.backend.device.queue; made.on();
    // (small, for only the shaders matter. Each needs a frame of its own: a pass draws itself once a frame, and without a new one all but the first shot would be left out)
    // (Safari holds the whole page up while it draws a shot for the first time: so it is counted by shots too, and after a long one it gets the time to show how far it is)
    drawAt(0.1); for (const [i, s] of shots.entries()) { const a = performance.now(); T = s.begins + s.secs * 0.7; renderer._nodes.nodeFrame.update(); cut(s); making.go(T - s.begins, tries); stage.render(T); wait.far((i + 1) / shots.length * (0.5 + 0.5 * made.far)); await (performance.now() - a > 150 ? new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))) : breath()); }
    const more = setInterval(() => wait.far(0.5 + 0.5 * made.far), 100); made.off(); await made.all(); clearInterval(more); await queue.onSubmittedWorkDone(); drawAt(1);
    // (and once more against the clock, with one path a pixel, for a second and a half at most: smaller, or a Mac mini on a dense screen came to two thirds of the shots by then, and drew the others, the finished bowl among them, more coarsely than need be)
    const until = performance.now() + 1500, size = dense() ? 0.5 : 0.7; drawAt(size); if (adapt) for (const s of shots) { if (performance.now() > until) break;
      T = s.begins + s.secs * (s.heavy ?? 0.5); cut(s); samples(num('spp', 1)); await queue.onSubmittedWorkDone(); const a = performance.now();
      for (let i = 0; i < 2; i++) { renderer._nodes.nodeFrame.update(); making.go(T - s.begins + i / 60, tries); stage.render(T); } await queue.onSubmittedWorkDone(); pace.timed(s, (performance.now() - a) / 2, size);
    }
    T = now; shot = null; if (adapt) tune(making.shotAt(T)); }
  // An address that brings a bowl (letter.js): then the page opens with that one, and with how it was made, and not with the film. (Whoever loads the page again that has their own in it is told so. What it looks like in the end is reckoned roughly by then, or a moment later: SOONEST, ms, is as long as that is waited for; chosen)
  let hints = []; if (q.has('bowl')) {
    const [, , , , { read }] = await fetches(), tap = ui?.finger ? 'Tap' : 'Click', was = early?.was ?? read(q.get('bowl'), await letters()), mine = kept().some(k => k.bowl === q.get('bowl'));
    if (was) { const SOONEST = 4000; if (early) await Promise.race([early.run.roughed, new Promise(r => setTimeout(r, SOONEST))]); await opens(was, mine); halted = still; const stops = `${tap} to stop it. Drag to look round.`; hints = own.gift ? [mine ? 'Your bowl' : 'Somebody made this bowl', `Here is how. ${stops}`] : [mine ? 'Your bowl, made once more' : 'Somebody made this bowl. Here is how', stops]; } else { hints = ['That link holds no bowl, so here is the film']; stands(null); }
  }
  loading = false; wait.over(); pace.beat(beats);
  // Nothing moves: the film is stopped, or over, and nobody looks round. Then one picture is drawn at full sharpness, its light followed for longer and with as many paths a pixel as this machine draws in some 0.3 s,
  // and it stays, with nothing more to draw, until something moves
  let rested = 0, was = ''; const sharply = n => { crisp = true; samples(n); drawAt(1); };
  // (it comes in under the last of the coarse ones, which is kept on a sheet over it and goes out over half a second: chosen. Without that the glass gave a jump whenever one had let go of it. SOON: so long after everything has come to rest, s, it is drawn; and later while a finger is still down, for that may go on, and the fine one takes a moment)
  const SOON = [0.15, 0.7], sheet = document.createElement('canvas'), pen = sheet.getContext('2d'); let kept_ = false; sheet.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;z-index:1;opacity:0;pointer-events:none'; document.body.append(sheet);
  const covers = () => { if (sheet.width !== el.width || sheet.height !== el.height) { sheet.width = el.width; sheet.height = el.height; } pen.drawImage(el, 0, 0); sheet.style.transition = 'none'; sheet.style.opacity = 1; kept_ = true; }, fades = () => renderer.backend.device.queue.onSubmittedWorkDone().then(() => requestAnimationFrame(() => { if (!kept_) return; sheet.style.transition = 'opacity .5s ease'; sheet.style.opacity = 0; })), lifts = () => { kept_ = false; sheet.style.transition = 'none'; sheet.style.opacity = 0; };
  document.addEventListener('visibilitychange', () => { was = ''; });
  renderer.setAnimationLoop(() => {
    if (busy) return; if (devicePixelRatio !== density) { density = devicePixelRatio; resized(); }
    const now = performance.now(), dt = Math.min((now - last) / 1000, 0.1); frames.push(now - last); if (frames.length > 120) frames.shift(); if (live() && !document.hidden) { const k = sharp.scale, wait = pace.felt(now - last, !crisp); if (!crisp && sharp.feed(wait) !== k) pace.went(shot, sharp.scale); } last = now;
    if (saving) { // a picture to keep: one frame at full sharpness, with more light paths a pixel, and no words on it
      saving = false; sharply(Math.max(pace.rest(shot), 8)); draw(0); renderer.domElement.toBlob(b => ui.keep(b, `gather-${shot.name.replace(' ', '-')}.jpg`), 'image/jpeg', 0.93); return;
    }
    move(globalThis.__daedalaReady === true ? dt : 0); const here = [own ? own.rests || T : Math.min(T, long + LIVES), view.yaw, view.pitch, view.zoom, view.sun, innerWidth, innerHeight, devicePixelRatio].join(); rested = here === was ? rested + dt : 0; was = here;
    if (rested === 0) { if (kept_) lifts(); if (crisp) { crisp = false; playAt(sharp.scale); } }
    // (and what the glass mirrors is caught once more, as the shop is lit by now: in a shot whose light changes, it was still as the shot began)
    if (!crisp) { const calm = live() && rested > SOON[+drag]; if (calm && kept_) { if (shot.set !== 'fire' && shot.set !== 'pot') caught(shot); sharply(pace.rest(shot)); } show(); if (crisp) fades(); else if (calm) covers();
      // (how long it took, from here until the card is done with it: src/pace.js learns from that)
      if (live() && !crisp) { const s = shot, t = T - s.begins, k = sharp.scale; pace.drawing(); renderer.backend.device.queue.onSubmittedWorkDone().then(() => { if (pace.done(s, t, k, performance.now() - now) && s === shot && !crisp) sharp.reset(Math.min(sharp.scale, pace.most(s)), pace.most(s)); }); } }
    ui?.set(T, { playing, over, says: own ? (own.failed ? 'This bowl could not be worked out. It was nothing you did: try another' : halted ? `Stopped. ${ui?.finger ? 'Tap' : 'Click'} the picture to go on` : own.says) : over ? 'Finished. Drag to look round it' : saidAt(shot, T - shot.begins), celsius: shot.heat && !over ? shot.heat(T - shot.begins, heat(), making.rec) : heat(), pace: over ? 1 : making.pace(T - shot.begins) * (own?.rush ?? 1), fire: shot.set === 'fire' || shot.set === 'pot', beside: !!shot.beside, shot: shot.name, sun: over && resting() ? want.sun : null }); if (own) panel?.set(own, dt);
    if (globalThis.__daedalaReady === false) { globalThis.__daedalaReady = true; globalThis.__gatherFirst = Math.round(performance.now() - t0); setTimeout(() => ui?.show(...hints), 500); const w = document.getElementById('wait'); if (w && q.has('shot')) w.remove(); else if (w) { w.classList.add('done'); setTimeout(() => w.remove(), 700); } }
  });
  globalThis.__gather = { stage, shop, making, pace, ui, view, want, opens, closes, lays, panel: () => panel, get own() { return own; }, still(on) { busy = on; }, get time() { return T; }, get playing() { return playing; }, get shot() { return shot.name; }, seek(t) { aimed = null; T = t; }, draw, play, async report() {
    const f = [...frames].sort((a, b) => a - b), r = { firstMs: globalThis.__gatherFirst, took: making.took, time: +T.toFixed(2), shot: shot.name, frameMs: +(f[f.length >> 1] ?? 0).toFixed(1), worstMs: +(f[Math.floor(f.length * 0.95)] ?? 0).toFixed(1), scale: pace.size(sharp.scale), paths: glass.U.samples.value, crisp: crisp && glass.U.samples.value, held: Object.fromEntries(adapt ? shots.map(s => { const { at } = pace.plan(s); return [s.name, +pace.size(at).toFixed(2) + (pace.paths(at, s) === 2 ? ', two paths' : '')]; }) : []) };
    if (q.has('time')) { busy = true; await cost(4); const w = []; for (let i = 0; i < 3; i++) w.push(await cost(16)); busy = false; r.costMs = +w.sort((x, y) => x - y)[1].toFixed(2); }
    return r;
  } };
}
start().catch(e => { console.error(e); globalThis.__daedalaReady = { error: String(e?.message ?? e) }; if (!document.querySelector('.g-stop')) stop('The shop could not open. Reload the page; if it happens again, this browser or graphics card may not be able to run it.'); });
