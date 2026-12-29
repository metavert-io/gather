// The piece as it is when a visitor takes the pipe: web/public/data/start.pack, some 50 KB. It is the film's own: made by the same recipe on the same fine mesh (making.json says which) up to the twist, and of that every second row and column, as the page plays it.
// A visitor's glass goes on from there on that coarser mesh. (Made on the coarse one from the start, its wall was 1 mm off here and there and 45 C cooler inside)
//   node scripts/start.mjs [--out web/public/data]     (a minute and a half)
// Zipped: how long the header is (4 bytes), the header (JSON: { N, M, end, time, angle, laid, fields: [[name, how many], ...], from }), and every field of the solver's own state (g.save()) as 32-bit numbers
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { createHotGlass } from 'daedala/solvers/hotglass';
import { make, stages } from '../making/stages.js';
import { thinned } from '../making/start.js';
import { GATHER, gathered, puff } from '../making/tools.js';
import { createRecorder } from '../making/recorder.js';

const FROM = 'settle', opt = { out: 'web/public/data' }; for (let i = 2; i < process.argv.length; i += 2) { const k = process.argv[i].replace(/^--/, ''); if (!(k in opt)) { console.log(`no option --${k}`); process.exit(1); } opt[k] = process.argv[i + 1]; }
const root = new URL('..', import.meta.url).pathname, film = JSON.parse(readFileSync(root + 'web/public/data/making.json')), { N, M } = film, { thin } = film.made, [fineN, fineM] = film.made.mesh.split('x').map(Number), plan = stages(), to = plan[plan.findIndex(s => s.name === FROM) - 1].name, t0 = performance.now(); if (fineN !== N * thin || fineM !== M * thin) throw new Error(`${film.made.mesh} by ${thin} is not ${N}x${M}`);
const g = createHotGlass({ outer: GATHER, inner: puff(), celsius: gathered, along: fineN, across: fineM }), rec = createRecorder(g, { keep() {} }); make(g, { plan, to, on: rec.on });
const fine = g.save(), { state: was, more } = thinned({ ...fine, N: fineN, M: fineM }, thin), sum = v => v.reduce((a, b) => a + b, 0);
const fields = Object.entries(was).filter(([, v]) => ArrayBuffer.isView(v)), head = Buffer.from(JSON.stringify({ N, M, end: was.end, time: was.time, angle: rec.angle, laid: rec.laid, fields: fields.map(([k, v]) => [k, v.length]), from: FROM })), size = Buffer.alloc(4); size.writeUInt32LE(head.length);
const zipped = gzipSync(Buffer.concat([size, head, ...fields.map(([, v]) => Buffer.from(Float32Array.from(v).buffer))]), { level: 9 }), out = resolve(root, opt.out); mkdirSync(out, { recursive: true }); writeFileSync(out + '/start.pack', zipped);
console.log(`${film.made.mesh}, ${g.time.toFixed(1)} s of glass in ${((performance.now() - t0) / 1000).toFixed(1)} s; ${(zipped.length / 1000).toFixed(0)} KB; ${(sum(fine.volumes) * 1e6).toFixed(2)} ml, of which ${(more * 100).toFixed(3)} % between the straight sides and the glass`);
