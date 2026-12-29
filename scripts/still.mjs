// Takes the page's own opening pictures: what is shown before anything has loaded, where it cannot run, and when a link to it is shared.
// The first is the film's first moment with more round it than the page shows (1.6 times as high, 2.2 times as wide as it is high), so that it can lie
// exactly under the live picture in a wide window of any shape; the second the same for a window taller than it is wide; the third the same moment as the page itself shows it, in the shape of a shared link.
// And two more for a link that brings somebody's bowl: the first moment of that, with nothing on the table yet, for what will lie there is not known.
// (how large the page lays the first two follows from that shot's `upright`: index.html, --laid)
//   node scripts/still.mjs [--base http://127.0.0.1:4461/]      run it again whenever the opening view changes
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { SHOTS } from '../web/src/film.js';
import { browser } from './lib/browser.mjs';

const arg = k => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : null), base = arg('--base') ?? 'http://127.0.0.1:4461/', out = new URL('../web/public/', import.meta.url).pathname;
const { fov, upright } = SHOTS[0].camera, half = Math.tan(fov * Math.PI / 360), angle = tan => (2 * Math.atan(tan) * 180 / Math.PI).toFixed(3), wide = angle(1.6 * half);
// (what the page's own camera makes of a shot in a window `a` times as wide as it is high: half its height, as a tangent, over that of the shot (src/making.js, aim). The tall picture shows as much from top to bottom as a phone 0.42 times as wide as it is high does, and half as much again at its sides, for tablets)
const drawn = (a, up = upright) => { const n = Math.min(Math.max(1.5 - a, 0), 1); return Math.max(1, 1.78 * (0.95 - 0.40 * n) * (1 + (up - 1) * n) / a); }, TALL = [930, 1500], tall = angle(half * drawn(0.42) / drawn(TALL[0] / TALL[1]));
// (that moment is of the shot `frit`, whose lens is another: laid as large as the film's, it lies exactly under the live picture in a wide window, and in a tall one as narrow as a phone, 0.46)
const F = SHOTS.find(s => s.name === 'frit').camera, half2 = Math.tan(F.fov * Math.PI / 360), wide2 = angle(1.6 * half2), tall2 = angle(half2 * drawn(0.42) / drawn(TALL[0] / TALL[1]) * drawn(0.46, F.upright ?? 1) / drawn(0.46));
const PICTURES = { still: { size: [2200, 1000], quality: 74, query: `at=${SHOTS[0].name}:0&fov=${wide}` }, 'still-tall': { size: TALL, quality: 72, query: `at=${SHOTS[0].name}:0&fov=${tall}` }, card: { size: [1200, 630], quality: 84, query: `at=${SHOTS[0].name}:0` },
  'still-sent': { size: [2200, 1000], quality: 74, query: `fov=${wide2}`, sent: true }, 'still-sent-tall': { size: TALL, quality: 72, query: `fov=${tall2}`, sent: true } };
const one = arg('--one'); if (!one) for (const name of Object.keys(PICTURES)) { const r = spawnSync(process.execPath, [new URL(import.meta.url).pathname, '--one', name, '--base', base], { stdio: 'inherit' }); if (r.status) process.exit(r.status); }   // (a browser of its own for each size)
if (one) {
  const { size: [width, height], quality, query, sent } = PICTURES[one], B = await browser({ width, height, limit: 40 }), t = await B.tab(`${base}?shot&hold&fixed&spp=8&dpr=1&${query}`);
  if (sent) await t.run(`const g = __gather, frame = dt => { g.stage.renderer._nodes.nodeFrame.update(); g.draw(dt); }; g.stage.renderer.setAnimationLoop(null); await g.opens({ chosen: { glass: 'clear', grain: 'crushed', rods: false, copper: false, gold: false }, marks: { twist: [], breath: [], swell: [], spin: [] } }); for (let i = 0; i < 6; i++) frame(0.02); const { bed } = g.making.frit; bed.userData.wanted = bed.visible = false; frame(0);`);
  await t.run('await new Promise(r => setTimeout(r, 500));'); const { data } = await t.send('Page.captureScreenshot', { format: 'png' }), jpg = await sharp(Buffer.from(data, 'base64')).jpeg({ quality, mozjpeg: true, progressive: true }).toBuffer();
  writeFileSync(`${out}${one}.jpg`, jpg); console.log(`${one}.jpg`, `${width} x ${height}`, `${(jpg.length / 1000).toFixed(0)} kB`); if (t.errors.length) console.log(t.errors[0].slice(0, 300)); await B.close(0);
}
