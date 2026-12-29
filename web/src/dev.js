// A bench for the making, while it is built: /dev.html?film=<shot>:<seconds>&ev=...&eye=x,y,z&look=x,y,z&window=x,y,z (the work's window)&aim=x,y,z&wide=m&yaw=&pitch=&zoom= (swung by hand: radians, and how much further away)
import { createStage } from './stage.js';
import { createShop } from './shop.js';
import { createMaking } from './making.js';

const q = new URLSearchParams(location.search), num = (k, d) => (q.has(k) ? parseFloat(q.get(k)) : d); globalThis.__daedalaReady = false;
(async () => {
  const T0 = performance.now(), stage = await createStage({ params: q }), { renderer } = stage, shop = await createShop(stage, q);
  const making = await createMaking(stage, shop, { samples: num('spp', 2), chips: num('chips', 1) }); shop.dress();
  const tries = {}; for (const [k, v] of q) if (/^-?[\d.]+$/.test(v)) tries[k] = +v; else if (['eye', 'look', 'window', 'aim', 'tint'].includes(k)) tries[k] = v.split(',').map(Number);
  const [name, secs] = (q.get('film') ?? 'frit:2.5').split(':'), shot = making.shots.find(s => s.name === name); if (!shot) throw new Error(`no shot called ${name}: ${making.shots.map(s => s.name).join(', ')}`);
  for (const k in making.view) making.view[k] = num(k, making.view[k]);
  making.enter({ ...shot, set: shot.set === 'stone' ? 'stone' : null }, tries); making.go(+secs, tries); stage.size(innerWidth, innerHeight, num('dpr', 1)); shop.capture(making, (typeof shot.capture === 'function' ? shot.capture(+secs) : shot.capture) ?? (shot.set === 'stone' ? undefined : [0.62, 0.09, 0.03])); making.enter(shot, tries); making.go(+secs, tries); stage.size(innerWidth, innerHeight, num('dpr', 1));
  const ready = performance.now() - T0; stage.render(0); await renderer.backend.device.queue.onSubmittedWorkDone(); stage.render(0); globalThis.__daedalaReady = true;
  // (another moment, of a shot of the film or of one made up; of whatever reel is playing)
  const see = async (what, secs, more = tries) => { const film = typeof what === 'string' ? making.shots.find(s => s.name === what) : what, s = { ...film, start: film.from ? making.rec.stages[film.from[0]].from + film.from[1] : 0, turns: null, swing: null, follows: null }; for (const [k, v] of [['yaw', 0], ['pitch', 0], ['zoom', 1]]) making.view[k] = +(more[k] ?? v); making.enter({ ...s, set: s.set === 'stone' ? 'stone' : null }, more); making.go(secs, more); shop.capture(making, (typeof s.capture === 'function' ? s.capture(secs) : s.capture) ?? (s.set === 'stone' ? undefined : [0.62, 0.09, 0.03])); making.enter(s, more); making.go(secs, more); renderer._nodes.nodeFrame.update(); stage.render(secs); await renderer.backend.device.queue.onSubmittedWorkDone(); renderer._nodes.nodeFrame.update(); making.go(secs, more); stage.render(secs); await renderer.backend.device.queue.onSubmittedWorkDone(); return s; };
  const { GLASSES } = await import('./glasses.js');
  globalThis.__gather = { stage, shop, making, tries, see, dye: n => { const [name, times = 1] = n.split('*'), glass = GLASSES[name]; return making.dye(glass ? { ...glass, absorb: (nm, celsius) => glass.absorb(nm, celsius) * times } : name); }, bench: async () => { const { createBench } = await import('./bench.js'), b = createBench(making.rec.film); await b.ready; return b; }, async report() { const queue = renderer.backend.device.queue, wait = () => queue.onSubmittedWorkDone(), out = { ready: Math.round(ready), took: making.took }; if (!q.has('time')) return out; const run = async (n, f) => { await wait(); const a = performance.now(); for (let i = 0; i < n; i++) f(i); await wait(); return +((performance.now() - a) / n).toFixed(2); };
    await run(2, () => stage.render(0)); out.still = await run(12, () => { renderer._nodes.nodeFrame.update(); stage.render(0); }); out.both = await run(12, i => { making.go(+secs + 0.02 * (i + 1), tries); renderer._nodes.nodeFrame.update(); stage.render(0); }); return out; } };
})().catch(e => { console.error(e); globalThis.__daedalaReady = { error: String(e?.message ?? e) }; });
