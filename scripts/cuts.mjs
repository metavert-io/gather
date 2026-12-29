// Plays the film's page across every cut, and says how long its slowest frames took there: a hitch at a cut is seen by everybody.
//   node scripts/cuts.mjs [--base http://127.0.0.1:4461/] [--size 1440x900] [--dpr 1]
import { browser, sleep } from './lib/browser.mjs';

const arg = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d), [width, height] = arg('--size', '1440x900').split('x').map(Number), B = await browser({ width, height, limit: 100 }); let bad = 0;
try {
  const t = await B.tab(arg('--base', 'http://127.0.0.1:4461/'), { dpr: +arg('--dpr', '1') }); await sleep(800);
  const shots = await t.run('const g = __gather; globalThis.__log = []; let was = performance.now(); const tick = now => { __log.push([g.shot, now - was]); was = now; requestAnimationFrame(tick); }; requestAnimationFrame(tick); return g.making.shots.map(s => [s.name, s.begins, s.secs]);');
  for (const [name, begins, secs] of shots.slice(1)) {
    await t.run(`__gather.seek(${begins - 0.25}); if (!__gather.playing) __gather.play();`); await sleep(120); await t.run('__log.length = 0;'); await sleep(Math.min(1100, secs * 1000));
    const [worst, mid, held, paths] = await t.run(`const f = __log.filter(l => l[0] === ${JSON.stringify(name)}).map(l => l[1]), s = f.slice().sort((a, b) => a - b); const r = await __gather.report(); return [Math.max(...f.slice(0, 8)), s[s.length >> 1], r.scale, r.paths];`), late = worst > 60; if (late) bad++;
    console.log(`${late ? 'LATE' : 'ok  '} into ${name.padEnd(10)} slowest ${worst.toFixed(0).padStart(4)} ms, usual ${mid.toFixed(1)} ms, at ${held} of full size, ${paths === 1 ? 'one light path' : `${paths} light paths`} a pixel`);
  }
  for (const e of [...new Set(t.errors)].slice(0, 5)) { bad++; console.log('  ', e.slice(0, 400)); } console.log(bad ? `${bad} late or wrong` : 'every cut is clean'); await B.close(bad ? 1 : 0);
} catch (e) { console.log(String(e)); await B.close(2); }
