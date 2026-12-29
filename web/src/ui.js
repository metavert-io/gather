// The page's few words and controls, set over the picture: how hot the bowl is, which glass, a picture to keep. They go quiet when nobody
// is touching the page, so that what is on the screen, or in a recording of it, is only the picture.
const CSS = `
:root{--ink:#f6eee3;--dim:#f6eee3cc}
.g-ui{position:fixed;inset:0;pointer-events:none;color:var(--ink);font:400 13px/1.45 "Iowan Old Style","Palatino Nova",Palatino,"Book Antiqua",Georgia,serif;-webkit-font-smoothing:antialiased;z-index:5;opacity:0;transition:opacity 1.2s ease}
.g-ui.on{opacity:1}.g-ui.on.quiet{opacity:0;transition-duration:2.4s}
.g-ui::before,.g-ui::after{content:"";position:absolute;pointer-events:none}
.g-ui::before{left:0;top:0;width:min(560px,60vw);height:min(210px,30vh);background:radial-gradient(100% 100% at 0 0,#060506b8,#06050600 76%)}
.g-ui::after{left:0;right:0;bottom:0;height:min(210px,34vh);background:linear-gradient(0deg,#060506b0,#06050600)}
.g-name{position:absolute;left:clamp(18px,3.2vw,44px);top:clamp(16px,3vw,38px);font-size:clamp(20px,2.1vw,28px);letter-spacing:.01em;margin:0;font-weight:400;text-shadow:0 1px 18px #000a}
.g-name{z-index:1;right:clamp(18px,3.2vw,44px)}.g-name small{transition:opacity .9s ease;display:block;font-size:15px;line-height:1.4;color:var(--ink);margin-top:3px;letter-spacing:.01em}
.g-save{all:unset;position:absolute;z-index:1;right:clamp(18px,3.2vw,44px);bottom:calc(clamp(18px,3.4vh,38px) + env(safe-area-inset-bottom));pointer-events:auto;cursor:pointer;display:flex;align-items:center;gap:8px;font-size:14px;color:var(--ink);text-shadow:0 1px 10px #000c;padding:6px 0}
.g-save svg{width:17px;height:17px;filter:drop-shadow(0 1px 5px #000a)}.g-save:focus-visible{outline:2px solid var(--ink);outline-offset:6px;border-radius:10px}
.g-panel{position:absolute;left:50%;transform:translateX(-50%);z-index:1;bottom:calc(clamp(16px,3.2vh,34px) + env(safe-area-inset-bottom));width:min(560px,calc(100vw - 36px));display:grid;grid-template-columns:1fr auto;gap:10px 22px;align-items:end;pointer-events:auto}
.g-heat{display:grid;gap:7px}
.g-heat .row{display:flex;justify-content:space-between;align-items:baseline;gap:12px;text-shadow:0 1px 10px #000c}
.g-heat em{font-style:normal;color:var(--dim)}.g-heat output{font-variant-numeric:tabular-nums lining-nums;color:var(--dim);white-space:nowrap}
.g-heat input{-webkit-appearance:none;appearance:none;width:100%;height:28px;margin:-10px 0 0;background:none;cursor:grab;touch-action:pan-y}
.g-heat input:active{cursor:grabbing}
.g-heat input::-webkit-slider-runnable-track{height:3px;border-radius:3px;background:linear-gradient(90deg,#2c4fb8 0,#51507e 30%,#7a2b18 48%,#d2551b 72%,#ffc46b 100%)}
.g-heat input::-moz-range-track{height:3px;border-radius:3px;background:linear-gradient(90deg,#2c4fb8 0,#51507e 30%,#7a2b18 48%,#d2551b 72%,#ffc46b 100%)}
.g-heat input::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;margin-top:-7.5px;border-radius:50%;background:var(--ink);border:0;box-shadow:0 0 0 5px #0000002e,0 1px 8px #000a}
.g-heat input::-moz-range-thumb{width:18px;height:18px;border-radius:50%;background:var(--ink);border:0}
.g-heat input:focus-visible,.g-glass button:focus-visible{outline:2px solid var(--ink);outline-offset:4px;border-radius:12px}
.g-glass{display:flex;gap:12px;padding-bottom:6px}
.g-glass button{all:unset;cursor:pointer;display:grid;justify-items:center;gap:6px;font-size:12px;color:var(--dim);text-shadow:0 1px 10px #000c}
.g-glass i{display:block;width:30px;height:30px;margin:0 7px;border-radius:50%;box-shadow:inset 0 0 0 1px #ffffff33,0 1px 10px #0009;transition:transform .25s ease}
.g-glass button[aria-pressed=true]{color:var(--ink)}.g-glass button[aria-pressed=true] i{box-shadow:inset 0 0 0 1px #ffffff55,0 0 0 3px #0006,0 0 0 4px var(--ink)}
.g-glass .cobalt i{background:conic-gradient(from 20deg,#f4f2ec 0 7%,#1733a4 0 25%,#f4f2ec 0 32%,#0f2380 0 50%,#f4f2ec 0 57%,#1733a4 0 75%,#f4f2ec 0 82%,#0f2380 0)}
.g-glass .orange i{background:radial-gradient(circle at 32% 30%,#ffd9a0 0 5%,transparent 6%),radial-gradient(circle at 62% 55%,#ffe2b0 0 4%,transparent 5%),radial-gradient(circle at 45% 74%,#ffd08a 0 4%,transparent 5%),radial-gradient(circle at 35% 35%,#ff8b1f,#e04a06 75%)}
.g-stop{position:fixed;inset:0;display:grid;align-content:end;justify-items:center;gap:16px;text-align:center;padding:0 28px max(7vh,34px);color:#f6eee3;background:linear-gradient(0deg,#060506e6,#06050600 62%) 0 0/100% 100%,url(still.jpg) var(--laid,50% 50%/cover) no-repeat #0a0706;font:400 17px/1.5 "Iowan Old Style",Palatino,Georgia,serif;z-index:9}
.g-stop p{max-width:30em;margin:0}.g-stop button{all:unset;cursor:pointer;border:1px solid #f6eee399;border-radius:999px;padding:9px 20px;font-size:16px}.g-stop button:focus-visible{outline:2px solid #f6eee3;outline-offset:4px}
@media (max-aspect-ratio:1/1){.g-stop{background-image:linear-gradient(0deg,#060506e6,#06050600 62%),url(still-tall.jpg)}}
/* (a phone has no room beside the slider, and no fire behind the top right corner) */
@media (max-width:860px),(max-aspect-ratio:4/5){.g-save{bottom:auto;top:calc(clamp(16px,3vw,38px) + env(safe-area-inset-top))}.g-ui::before{width:auto;right:0;background:linear-gradient(180deg,#060506b8,#0605066b 45%,#06050600)}}
@media (max-width:560px){.g-panel{grid-template-columns:1fr;gap:16px}.g-glass{justify-content:center}}
@media (prefers-reduced-motion:reduce){.g-ui,.g-glass i{transition:none}}`;

export function createUI({ heat, glass, onHeat, onHold, onGlass, onSave }) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const root = document.createElement('div'); root.className = 'g-ui';
  root.innerHTML = `<h1 class="g-name">Gather<small>A glass bowl, just out of the fire</small></h1>
  <button type="button" class="g-save"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 2.5v8.2M5.6 7.6 9 11l3.4-3.4M3 12.5v2.2h12v-2.2"/></svg><span>Save picture</span></button>
  <div class="g-panel"><div class="g-heat"><div class="row"><label for="g-heat">Slide to reheat</label><span><output for="g-heat"></output><em></em></span></div>
    <input id="g-heat" type="range" min="20" max="950" step="5" value="${heat}"></div>
    <div class="g-glass" role="group" aria-label="Glass"><button type="button" class="cobalt"><i></i>Cobalt</button><button type="button" class="orange"><i></i>Orange</button></div></div>`;
  document.body.append(root);
  const input = root.querySelector('input'), out = root.querySelector('output'), buttons = { cobalt: root.querySelector('.cobalt'), orange: root.querySelector('.orange') };
  const words = c => (c < 45 ? 'cold' : `${Math.round(c / 5) * 5} °C`), show = () => { out.textContent = words(+input.value); input.setAttribute('aria-valuetext', words(+input.value)); };
  const press = g => { for (const [k, b] of Object.entries(buttons)) b.setAttribute('aria-pressed', String(k === g)); };
  const pace = root.querySelector('em');
  input.addEventListener('input', () => { show(); onHeat(+input.value); });
  // held while a finger is on it; let go, and it cools by itself
  for (const k of ['pointerdown', 'keydown']) input.addEventListener(k, () => onHold(true)); for (const k of ['pointerup', 'pointercancel', 'keyup', 'blur', 'change']) input.addEventListener(k, () => onHold(false)); for (const [k, b] of Object.entries(buttons)) b.addEventListener('click', () => { press(k); onGlass(k); });
  show(); press(glass);
  // the line under the name says what this is, then what one can do, and then gets out of the way
  const small = root.querySelector('small'), say = words => { small.style.opacity = 0; if (words) setTimeout(() => { small.textContent = words; small.style.opacity = 1; }, 900); }; let told = false, rest = 0, until = 0;
  const finger = matchMedia('(pointer: coarse)').matches, press_ = finger ? 'Tap' : 'Click';
  const lines = [[2200, `Drag to look round. ${press_} the bowl to reheat it.`], [8600, finger ? 'Pinch to come nearer, or tap the molten glass.' : 'Scroll to come nearer, or click the molten glass.'], [15500, '']];
  const wake = () => { root.classList.remove('quiet'); clearTimeout(rest); rest = setTimeout(() => { if (!root.contains(document.activeElement) || !document.activeElement.matches(':focus-visible')) root.classList.add('quiet'); }, Math.max(9000, until - performance.now())); };
  root.addEventListener('pointerdown', wake); root.addEventListener('focusin', wake); addEventListener('keydown', wake);
  const save = root.querySelector('.g-save'), name = () => `gather-${root.querySelector('.cobalt').getAttribute('aria-pressed') === 'true' ? 'cobalt' : 'orange'}-${input.value}.jpg`; save.addEventListener('click', () => { wake(); onSave(); });
  return {
    root, wake, press,
    show() { root.classList.add('on'); if (!told) { told = true; until = performance.now() + 15000; for (const [ms, line] of lines) setTimeout(() => say(line), ms); } wake(); },
    set(c, words = '') { input.value = c; show(); pace.textContent = words && ` · ${words}`; },
    // a picture to keep: a phone offers its own ways of sending it, anything else saves it
    keep: blob => keep(blob, name()),
  };
}
export async function keep(blob, name) {
  if (!blob) return; const file = new File([blob], name, { type: 'image/jpeg' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
// where the page cannot run: the picture, why, and (when another browser would do) the link to take there
export function stop(text, elsewhere = false) {
  document.getElementById('wait')?.remove(); const style = document.createElement('style'); style.textContent = CSS; document.head.append(style); const d = document.createElement('div'); d.className = 'g-stop'; d.innerHTML = '<p></p>'; d.firstChild.textContent = text;
  if (elsewhere && navigator.clipboard) { const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Copy the link'; b.addEventListener('click', async () => { try { await navigator.clipboard.writeText(location.href); b.textContent = 'Copied'; } catch { b.textContent = location.href; } }); d.append(b); }
  document.body.append(d);
}
