// Pictures of the page as a viewer's browser draws it: one headless Chrome, many shots, its console errors and its timings.
//   node scripts/look.mjs [--base http://127.0.0.1:4461/] [--size 1920x1080] [--dpr 1] [--out shots] [--wait 400] [--mbps 20]
//     name=query [name=query ...]          hero='heat=20&glass=cobalt' hot='heat=900'
// Each shot opens <base>?shot&<query>, waits until the page says it is ready, and writes <out>/<name>.png. --mbps slows the
// network to that speed and gives the time to the first frame. It starts its own browser and stops that one only, and waits its
// turn: one of these at a time on a machine, since each keeps the GPU busy.
// --do 'js' runs in the page once it is ready, before the picture (await is fine): to press, drag or read things.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const opt = { base: 'http://127.0.0.1:4461/', size: '1920x1080', dpr: '1', out: 'shots', wait: '400', mbps: '', limit: '40' }, shots = [];
for (let i = 2; i < process.argv.length; i++) { const a = process.argv[i]; if (a.startsWith('--')) opt[a.slice(2)] = process.argv[++i]; else { const k = a.indexOf('='); shots.push(k < 0 ? [a, ''] : [a.slice(0, k), a.slice(k + 1)]); } }
if (!shots.length) shots.push(['page', '']);
const [W, H] = opt.size.split('x').map(Number), profile = mkdtempSync(join(tmpdir(), 'gather-look-')), out = resolve(opt.out); mkdirSync(out, { recursive: true });
const lock = join(tmpdir(), 'gather-look.lock'); let mine = false;
for (let k = 0; k < 600 && !mine; k++) { try { mkdirSync(lock); mine = true; } catch { try { if (Date.now() - statSync(lock).mtimeMs > 120000) rmSync(lock, { recursive: true, force: true }); } catch { /* let go just now */ } await new Promise(r => setTimeout(r, 200)); } }
if (!mine) { console.log('another look has had the GPU for two minutes: try again later'); process.exit(3); }
process.on('exit', () => { try { rmSync(lock, { recursive: true, force: true }); } catch { /* gone already */ } });
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--disable-extensions', '--enable-unsafe-webgpu', '--use-angle=metal', `--window-size=${W},${H}`, '--remote-debugging-pipe', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
let id = 0, rest = '', code = 0; const waiting = new Map(), heard = [];
chrome.stdio[4].on('data', d => { rest += d; let k; while ((k = rest.indexOf('\0')) >= 0) { const m = JSON.parse(rest.slice(0, k)); rest = rest.slice(k + 1); if (m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id); } else heard.forEach(f => f(m)); } });
const send = (method, params = {}, sessionId) => new Promise((ok, no) => { const n = ++id; waiting.set(n, m => (m.error ? no(new Error(`${method}: ${m.error.message}`)) : ok(m.result))); chrome.stdio[3].write(JSON.stringify({ id: n, method, params, sessionId }) + '\0'); });
const stop = () => { chrome.kill(); setTimeout(() => { try { rmSync(profile, { recursive: true, force: true }); } catch { /* the browser may still hold it */ } process.exit(code); }, 300); };
const timer = setTimeout(() => { console.log(`stopped: more than ${opt.limit} s`); code = 2; stop(); }, +opt.limit * 1000);
const sleep = ms => new Promise(r => setTimeout(r, ms));

try {
  for (const [name, query] of shots) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' }), { sessionId: s } = await send('Target.attachToTarget', { targetId, flatten: true }), errors = []; let bytes = 0;
    const hear = m => { if (m.sessionId !== s) return; const p = m.params;
      if (m.method === 'Runtime.exceptionThrown') errors.push(p.exceptionDetails.exception?.description ?? p.exceptionDetails.text);
      if (m.method === 'Runtime.consoleAPICalled' && (p.type === 'error' || p.type === 'warning')) errors.push(`${p.type}: ${p.args.map(a => a.value ?? a.description ?? '').join(' ')}`);
      if (m.method === 'Network.loadingFinished') bytes += p.encodedDataLength;
      if (m.method === 'Network.responseReceived' && p.response.status >= 400 && !/favicon/.test(p.response.url)) errors.push(`${p.response.status} ${p.response.url}`); };
    heard.push(hear);
    await send('Runtime.enable', {}, s); await send('Page.enable', {}, s); await send('Network.enable', {}, s);
    await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: +opt.dpr, mobile: false }, s);
    if (opt.mbps) { await send('Network.setCacheDisabled', { cacheDisabled: true }, s); await send('Network.emulateNetworkConditions', { offline: false, latency: 20, downloadThroughput: +opt.mbps * 125000, uploadThroughput: +opt.mbps * 125000 }, s); }
    const t0 = Date.now(), url = opt.base + (opt.base.includes('?') ? '&' : '?') + (opt.ui ? '' : 'shot&') + query; await send('Page.navigate', { url }, s);
    let state, broke = null; for (;;) { const r = await send('Runtime.evaluate', { expression: 'JSON.stringify({ r: globalThis.__daedalaReady ?? null })', returnByValue: true }, s).catch(() => null); state = r ? JSON.parse(r.result.value ?? '{}').r : null; if (state === true || state?.error) break;
      if (errors.some(e => !e.startsWith('warning')) && (broke ??= Date.now()) < Date.now() - 1200) { state = { error: 'it reported an error and never became ready' }; break; } await sleep(60); }
    const ready = Date.now() - t0; await sleep(+opt.wait); let did; if (opt.do && state === true) { const x = await send('Runtime.evaluate', { expression: `(async () => { ${opt.do} })().then(v => JSON.stringify(v ?? null))`, awaitPromise: true, returnByValue: true }, s); did = x.exceptionDetails ? `failed: ${x.exceptionDetails.exception?.description ?? x.exceptionDetails.text}` : JSON.parse(x.result.value); await sleep(300); }
    const rep = await send('Runtime.evaluate', { expression: 'Promise.resolve(globalThis.__gather?.report?.()).then(r => JSON.stringify(r ?? null))', awaitPromise: true, returnByValue: true }, s).catch(e => ({ result: { value: JSON.stringify(String(e)) } }));
    if (state?.error) { console.log(name, 'the page failed:', state.error); code = 1; }
    const shot = await send('Page.captureScreenshot', { format: 'png' }, s); writeFileSync(join(out, `${name}.png`), Buffer.from(shot.data, 'base64'));
    console.log(JSON.stringify({ shot: join(out, `${name}.png`), readyMs: ready, MB: +(bytes / 1e6).toFixed(2), report: JSON.parse(rep.result.value ?? 'null'), ...(opt.do ? { did } : {}) }));
    for (const e of [...new Set(errors)].slice(0, 8)) console.log('  ', e.slice(0, 700)); if (errors.some(e => !e.startsWith('warning'))) code ||= 1;
    heard.splice(heard.indexOf(hear), 1); await send('Target.closeTarget', { targetId });
  }
} catch (e) { console.log(String(e)); code = 2; }
clearTimeout(timer); stop();
