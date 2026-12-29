// The film, drawn frame by frame by the page itself: as a sheet of moments to look over, or as a clip.
//   node scripts/film.mjs --sheet shots/film.png [--every 0.5] [--cols 8] [--tile 320] [--from twist] [--to spin] [--query 'ev=8'] [--names 0]
//   node scripts/film.mjs --video shots/film.mp4 [--fps 30] [--size 1280x720] [--spp 4] [--mbps 14] [--from 0] [--to 107] [--rest 0]
//     size: the picture's; of a sheet's pictures only the shape (--size 390x844: as on a phone held upright)
//     rest: how many seconds a clip stays on its last picture (as the page does on the film's)
//     from, to: seconds into the film, or a shot's name (its start; its end for `to`); names 0: no shot's name on the pictures
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { browser } from './lib/browser.mjs';

const opt = { base: 'http://127.0.0.1:4461/', sheet: '', video: '', every: '0.5', cols: '8', tile: '320', from: '0', to: '', fps: '30', size: '1280x720', spp: '', mbps: '14', query: '', limit: '170', names: '1', rest: '0' }; for (let i = 2; i < process.argv.length; i += 2) { const k = process.argv[i].replace(/^--/, ''); if (!(k in opt)) { console.log(`no option --${k}`); process.exit(1); } opt[k] = process.argv[i + 1]; }
const [W, H] = opt.size.split('x').map(Number), [width, height] = opt.sheet ? [+opt.tile * 2, Math.round(+opt.tile * 2 * H / W)] : [W, H], B = await browser({ width, height, limit: +opt.limit }), t0 = Date.now(), out = resolve(opt.sheet || opt.video); mkdirSync(dirname(out), { recursive: true });
try {
  const t = await B.tab(`${opt.base}?shot&hold&fixed&spp=${opt.spp || (opt.sheet ? 2 : 4)}${opt.query ? `&${opt.query}` : ''}`), parts = [];
  const ends = await t.run(`const g = __gather, at = (v, end) => { const s = g.making.shots.find(s => s.name === v); return s ? (end ? s.begins + s.secs - 0.02 : s.begins) : v === '' ? g.making.long : +v; }; g.renderer = g.stage.renderer; g.renderer.setAnimationLoop(null); return [at(${JSON.stringify(opt.from)}, false), at(${JSON.stringify(opt.to)}, true)];`);
  const frame = 'const frame = T => { g.seek(T); g.stage.renderer._nodes.nodeFrame.update(); g.draw(0); };';
  if (opt.sheet) {
    parts.push(await t.run(`const g = __gather, tile = ${+opt.tile}, cols = ${+opt.cols}, high = ${Math.round(+opt.tile * H / W)}, n = Math.floor((${ends[1] - ends[0]}) / ${+opt.every}) + 1, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = cols * tile; c.height = Math.ceil(n / cols) * high; ${frame}
      x.imageSmoothingQuality = 'high'; for (let i = 0; i < n; i++) { const T = ${ends[0]} + i * ${+opt.every}; frame(T); x.drawImage(g.stage.renderer.domElement, (i % cols) * tile, Math.floor(i / cols) * high, tile, high); x.fillStyle = '#fff'; x.font = '${Math.max(11, Math.round(+opt.tile / 24))}px sans-serif'; if (${opt.names !== '0'}) x.fillText(g.shot + ' ' + (T - g.making.shots.find(s => s.name === g.shot).begins).toFixed(1), (i % cols) * tile + 6, Math.floor(i / cols) * high + 15); }
      return c.toDataURL('image/png').split(',')[1];`));
  } else {
    const n = await t.run(`const g = __gather, { clip } = await import('/src/clip.js'); ${frame} const b = await clip({ canvas: g.stage.renderer.domElement, draw: s => frame(Math.min(${ends[0]} + s, ${ends[1] - 1 / +opt.fps})), secs: ${ends[1] - ends[0] + +opt.rest}, fps: ${+opt.fps}, bitrate: ${+opt.mbps * 1e6} }); g.file = b; return b.length;`), STEP = 3e6;
    for (let a = 0; a < n; a += STEP) parts.push(await t.run(`const b = __gather.file.subarray(${a}, ${Math.min(a + STEP, n)}); return await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(new Blob([b])); });`));
  }
  const all = Buffer.concat(parts.map(p => Buffer.from(p, 'base64'))); writeFileSync(out, all); console.log(out, `${(all.length / 1e6).toFixed(1)} MB, ${((Date.now() - t0) / 1000).toFixed(1)} s, film ${ends.map(v => v.toFixed(1)).join(' to ')} s`); for (const e of [...new Set(t.errors)].slice(0, 6)) console.log('  ', e.slice(0, 500)); await B.close(0);
} catch (e) { console.log(String(e)); await B.close(1); }
