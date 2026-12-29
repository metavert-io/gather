// Make the bowl once, and write down how it went, for the page to play: web/public/data/making.json and making.pack.
//   node scripts/make.mjs [--mesh 256x20] [--thin 2] [--sheet shots/making.png] [--fine 1]
//     It is worked out on a mesh of so many quads along and across the wall, and of that the page gets every second row and column (thin). On a mesh half as fine the bowl comes out the same to a millimetre and the white wound
//     as far to four degrees (from 20 mm out from the middle to the lip: 35.2 on 128x10, 37.5 on 192x15, 38.8 on 256x20 and on 320x25, which is as wide and as high to 0.1 mm). Some two and a half minutes
//     Only the stretches the film shows (web/src/film.js) are written, or all of it with --all 1.
//     sheet: a picture of the piece's section after every move; fine: how closely the recording follows (1: 0.05 mm, 1.5 C; 2: twice as closely)
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { createHotGlass } from 'daedala/solvers/hotglass';
import { make, stages } from '../making/stages.js';
import { GATHER, gathered, puff } from '../making/tools.js';
import { FIELDS, pack, unpack } from '../making/pack.js';
import { createRecorder, off } from '../making/recorder.js';
import { spans } from '../making/spans.js';
import { sheet, snap } from './lib/section.mjs';

const opt = { mesh: '256x20', thin: '2', sheet: '', fine: '1', all: '', out: 'web/public/data' }; for (let i = 2; i < process.argv.length; i += 2) { const k = process.argv[i].replace(/^--/, ''); if (!(k in opt)) { console.log(`no option --${k}`); process.exit(1); } opt[k] = process.argv[i + 1]; }
const [N, M] = opt.mesh.split('x').map(Number), J = M + 1, thin = +opt.thin, [N_, M_] = [N / thin, M / thin], nodes = (N_ + 1) * (M_ + 1), plan = stages(), t0 = performance.now(), root = new URL('..', import.meta.url).pathname;
const g = createHotGlass({ outer: GATHER, inner: puff(), celsius: gathered, along: N, across: M });
if (!Number.isInteger(N_) || !Number.isInteger(M_)) throw new Error(`every ${thin}. row and column of ${opt.mesh} does not come out even`);

// ---------------------------------------------------------------- the making, every step of it; and of the stretches the film shows, each of which starts afresh, the moments worth keeping
// (how long every move takes is told by the recipe: so it is known beforehand what is shown)
const plan_ = plan.reduce((o, s) => { const from = o.at(-1)?.to ?? 0; o.push({ name: s.name, from, to: from + Math.round(s.secs / s.dt) * s.dt }); return o; }, []), shown = opt.all ? [[0, Infinity]] : spans((await import('../web/src/film.js')).SHOTS, Object.fromEntries(plan_.map(m => [m.name, m])), plan_.at(-1).to);
const kept = [], snaps = [], fine = +opt.fine, rec = createRecorder(g, { thin, fine, keep: k => kept.push(k), shown: t => shown.some(([a, b]) => t >= a - 1e-6 && t <= b + 1e-6) }); let steps = 0;
make(g, { plan, on(stage, t, note) { rec.on(stage, t, note); if (t > 0) steps++; if (opt.sheet && t >= stage.secs - stage.dt * 0.6) snaps.push(snap(g, stage.name)); } }); rec.end();
const { marks, ripe } = rec; for (const k of kept) if (k.time < rec.laidAt - 1e-6) for (let n = 0; n < nodes; n++) k.turn[n] -= off(rec.laid, k.s[n]);
console.log(`${steps} steps, ${g.time.toFixed(1)} s of glass in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
const starts = kept.flatMap((k, i) => (k.fresh ? [i] : []));

const { bytes, bases } = pack(kept, { N: N_, M: M_, starts }), zipped = gzipSync(bytes, { level: 9 }), back = unpack(new Uint8Array(gunzipSync(zipped)), { N: N_, M: M_, keys: kept.length, starts, bases });
for (const [f, step] of FIELDS) { let e = 0; kept.forEach((k, q) => { for (let n = 0; n < nodes; n++) e = Math.max(e, Math.abs(back[f][q * nodes + n] - k[f][n])); }); if (e > step * 0.6) throw new Error(`${f} came back ${e} off`); }

const round = (v, d) => +v.toFixed(d), daedala = dirname(new URL(import.meta.resolve('daedala/solvers/hotglass')).pathname), git = (dir, ...a) => execFileSync('git', ['-C', dir, ...a]).toString().trim();
const names = [...new Set(kept.flatMap(k => Object.keys(k.note)))], json = { N: N_, M: M_, shown: shown.map(s => s.map(v => (Number.isFinite(v) ? round(v, 3) : round(g.time, 3)))), starts, bases, keys: kept.length, times: kept.map(k => round(k.time, 4)), angles: kept.map(k => round(k.angle, 4)), ripe, notes: Object.fromEntries(names.map(n => [n, kept.map(k => (n in k.note ? round(k.note[n], 5) : null))])), stages: marks.map(m => ({ name: m.name, from: round(m.from, 4), to: round(m.to, 4), lip: m.lip })),
  made: { daedala: git(daedala, 'rev-parse', '--short', 'HEAD') + (git(daedala, 'status', '--porcelain', '--', 'hotglass.js') ? ' and changes' : ''), moves: createHash('sha256').update(['stages.js', 'tools.js'].map(f => readFileSync(root + 'making/' + f)).join('\n')).digest('hex').slice(0, 12), mesh: opt.mesh, thin, fine } };
const out = resolve(root, opt.out); mkdirSync(out, { recursive: true }); writeFileSync(out + '/making.pack', zipped); writeFileSync(out + '/making.json', JSON.stringify(json));
console.log(`${kept.length} moments kept, ${(zipped.length / 1e6).toFixed(2)} MB (${(zipped.length / kept.length / 1000).toFixed(1)} KB each), ${(JSON.stringify(json).length / 1000).toFixed(0)} KB of notes, ${((performance.now() - t0) / 1000).toFixed(1)} s`);
for (const m of marks) console.log(m.name.padEnd(10), `${(m.to - m.from).toFixed(1).padStart(5)} s`, `${kept.filter(k => k.stage === marks.indexOf(m)).length} moments`);
if (opt.sheet) { const file = resolve(opt.sheet); mkdirSync(dirname(file), { recursive: true }); await sheet(file, snaps, { cols: 7, cell: [280, 320] }); console.log(file); }
