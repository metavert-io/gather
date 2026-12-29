// What one can do with the film: stop it, take hold of its time and run it either way, keep a picture. The bar goes away when nobody is touching the page;
// the words under the picture, which say what is being done to the glass, how hot it is, and how much faster or slower than life one sees it, stay while it is being made.
import { keep } from './ui.js';

const CSS = `
:root{--ink:#f6eee3;--dim:#f6eee3cc}
/* (the shading behind the words: black over the dark shop; over a fire a deep ember red, since yellow dimmed with black turns olive; and so in the corner where one burns beside the glass: --side) */
.f-ui{--shade:6 5 6;--side:var(--shade);--fades:linear-gradient(0deg,rgb(0 0 0/.77),rgb(0 0 0/0))}.f-ui.fire{--shade:104 10 0;--fades:linear-gradient(0deg,rgb(0 0 0/.84),rgb(0 0 0/.58) 50%,rgb(0 0 0/0))}.f-ui.beside{--side:92 13 1}
.f-ui{position:fixed;inset:0;pointer-events:none;color:var(--ink);font:400 15px/1.4 "Iowan Old Style","Palatino Nova",Palatino,"Book Antiqua",Georgia,serif;-webkit-font-smoothing:antialiased;z-index:5;opacity:0;transition:opacity 1.2s ease}
.f-ui.on{opacity:1}
.f-ui::before,.f-ui::after{content:"";position:absolute;pointer-events:none;transition:opacity 1.2s ease}
.f-ui::before{left:0;right:0;top:0;height:min(210px,30vh);background:radial-gradient(min(560px,70vw) 100% at 0 0,rgb(var(--shade)/0.72),rgb(var(--shade)/0.00) 76%),radial-gradient(min(300px,60vw) 74% at 100% 0,rgb(var(--shade)/0.66),rgb(var(--shade)/0.00) 80%)}
.f-ui::after{left:0;right:0;bottom:0;height:min(200px,34vh);background:linear-gradient(90deg,rgb(var(--shade)) 76%,rgb(var(--side)) 90%);-webkit-mask-image:var(--fades);mask-image:var(--fades)}
.f-ui.fire::after{height:min(190px,30vh)}
.f-name,.f-save,.f-bar{transition:opacity .8s ease}
.f-ui.quiet .f-name,.f-ui.quiet .f-save,.f-ui.quiet .f-bar,.f-ui.quiet::before{opacity:0;transition-duration:1.8s}.f-ui.quiet::after{opacity:.45;transition-duration:1.8s}
.f-name{position:absolute;z-index:1;left:clamp(18px,3.2vw,44px);top:clamp(16px,3vw,38px);font-size:clamp(20px,2.1vw,28px);letter-spacing:.01em;margin:0;font-weight:400;text-shadow:0 1px 18px #000a}
.f-name small{display:block;font-size:15px;line-height:1.4;margin-top:3px;max-width:min(30em,72vw);text-wrap:balance;text-shadow:0 0 8px #000b,0 1px 18px #000a;transition:opacity .7s ease}
.f-save{all:unset;position:absolute;z-index:1;right:clamp(18px,3.2vw,44px);top:calc(clamp(16px,3vw,38px) + env(safe-area-inset-top));pointer-events:auto;cursor:pointer;display:flex;align-items:center;gap:8px;font-size:14px;text-shadow:0 1px 10px #000c;padding:6px 0;transition:opacity .8s ease}
.f-save svg{width:17px;height:17px;filter:drop-shadow(0 1px 5px #000a)}
.f-foot{position:absolute;z-index:1;left:clamp(18px,3.2vw,44px);right:clamp(18px,3.2vw,44px);bottom:calc(clamp(14px,2.8vh,30px) + env(safe-area-inset-bottom));display:grid;gap:clamp(10px,1.7vh,16px)}
.f-say{display:flex;justify-content:space-between;align-items:baseline;gap:20px;font-size:clamp(16px,1.35vw,20px);text-shadow:0 1px 12px #000d,0 0 3px #0008}
.f-say span{transition:opacity .35s ease;text-wrap:balance}.f-say output{font-variant-numeric:tabular-nums lining-nums;color:var(--dim);white-space:nowrap;text-align:right}.f-say output i{font-style:normal}.f-say output s{text-decoration:none}
.f-bar{display:grid;grid-template-columns:auto 1fr auto;gap:16px;align-items:start;pointer-events:auto}
.f-play{all:unset;cursor:pointer;width:26px;height:26px;display:grid;place-items:center;filter:drop-shadow(0 1px 6px #000a)}.f-play svg{width:20px;height:20px;fill:var(--ink)}
.f-time{position:relative;height:44px;cursor:grab;touch-action:none;outline:none}.f-time:active{cursor:grabbing}
.f-parts{display:flex;gap:4px;height:26px;align-items:center}
.f-part{position:relative;height:4px;border-radius:3px;background:#f6eee33d;overflow:visible}
.f-part i{position:absolute;inset:0;border-radius:3px;transform-origin:0 50%;transform:scaleX(0)}
.f-part b{position:absolute;left:0;top:14px;font-weight:400;font-size:13px;color:var(--dim);white-space:nowrap;text-shadow:0 1px 8px #000c;transition:color .3s}
.f-part.now b{color:var(--ink)}
.f-thumb{position:absolute;left:0;top:13px;width:16px;height:16px;margin:-8px 0 0 -8px;border-radius:50%;background:var(--ink);box-shadow:0 0 0 5px #0000002e,0 1px 8px #000a}
.f-play:focus-visible,.f-save:focus-visible,.f-turn:focus-visible{outline:2px solid var(--ink);outline-offset:5px;border-radius:10px}.f-time:focus-visible .f-thumb{outline:2px solid var(--ink);outline-offset:4px}
.f-turn{all:unset;box-sizing:border-box;cursor:pointer;margin:-5px 0 0 6px;padding:8px 17px;border-radius:999px;font-size:15px;line-height:1.25;white-space:nowrap;color:#17100b;background:linear-gradient(180deg,#ffdca6,#f0a552);box-shadow:0 2px 20px #ff8a2a44;transition:box-shadow .8s ease,transform .3s ease}.f-turn:hover{background:linear-gradient(180deg,#ffe6bd,#f6b264)}
.f-ui.over .f-turn{box-shadow:0 2px 34px #ff9a3ab0;transform:scale(1.06)}
.f-sun{position:absolute;right:0;bottom:calc(100% + clamp(10px,1.8vh,18px));width:168px;height:62px;pointer-events:none;opacity:0;transition:opacity 1.2s ease;cursor:grab;touch-action:none;outline:none;color:var(--dim);font-size:14px;text-shadow:0 1px 8px #000c,0 0 3px #0009}.f-ui.sunny .f-sun{opacity:1;pointer-events:auto}.f-sun:active{cursor:grabbing}
.f-sun svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;filter:drop-shadow(0 1px 4px #0009)}.f-sun path{fill:none;stroke:#f6eee399;stroke-width:1.6;stroke-linecap:round}.f-sun .hill{stroke:#f6eee355}
.f-sun i{position:absolute;left:0;top:0;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:radial-gradient(circle,#fff6df,var(--warm,#ffd58a) 60%);box-shadow:0 0 0 1px #0000002e,0 0 18px 4px var(--warm,#ffd58a)}.f-sun:focus-visible i{outline:2px solid var(--ink);outline-offset:4px}
.f-sun b{position:absolute;left:0;top:0;font-weight:400;white-space:nowrap}
.f-ui.clean{display:none}
@media (max-width:720px),(max-aspect-ratio:4/5){.f-say output i{display:block}.f-say output s{display:none}.f-ui.beside{--side:var(--shade)}.f-ui{--fades:linear-gradient(0deg,rgb(0 0 0/.80),rgb(0 0 0/.55) 55%,rgb(0 0 0/0))}.f-ui.fire{--fades:linear-gradient(0deg,rgb(0 0 0/.88),rgb(0 0 0/.72) 52%,rgb(0 0 0/0))}.f-ui::after{height:min(230px,36vh)}.f-ui.fire::after{height:min(240px,38vh)}.f-part b{display:none}.f-part.now b{display:block}.f-part.last b{left:auto;right:0}.f-ui::before{background:linear-gradient(180deg,rgb(var(--shade)/0.72),rgb(var(--shade)/0.42) 45%,rgb(var(--shade)/0.00))}.f-name small{max-width:min(20em,76vw)}}
/* (out: the finished bowl stands in the sun, and the light it throws on the stone is the best of the picture: there it is dark only behind the words, in the two corners, and the bar brings a little shade of its own. On a tall screen the light lies above the words) */
@media (min-width:721px) and (min-aspect-ratio:4/5){.f-ui.out:not(.fire):not(.beside)::after{height:min(300px,40vh);background:radial-gradient(min(700px,56vw) 100% at 0 100%,rgb(var(--shade)/.80),rgb(var(--shade)/.58) 42%,rgb(var(--shade)/0) 100%),radial-gradient(min(330px,28vw) 88% at 100% 100%,rgb(var(--shade)/.66),rgb(var(--shade)/.36) 48%,rgb(var(--shade)/0) 100%);-webkit-mask-image:none;mask-image:none}.f-ui.out .f-part{background:#f6eee370;box-shadow:0 0 0 1px #0000002a,0 1px 12px 3px #00000055}.f-ui.out .f-part b{color:var(--ink);text-shadow:0 1px 5px #000d,0 0 14px #000c}}
@media (prefers-reduced-motion:reduce){.f-ui,.f-ui *{transition:none!important}}`;

// how fast the glass's time runs, in words: a round number
const STEPS = [1.25, 1.5, 2, 3, 5, 7, 10, 15, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 15000, 20000, 40000]; export const paced = r => (r > 1.12 ? `sped up ${STEPS.reduce((a, b) => (Math.abs(Math.log(b / r)) < Math.abs(Math.log(a / r)) ? b : a)).toLocaleString('en-US').replace('1.25', '1¼').replace('1.5', '1½')}× · ` : r < 0.22 ? 'slowed to ⅕ · ' : r < 0.29 ? 'slowed to ¼ · ' : r < 0.42 ? 'slowed to ⅓ · ' : r < 0.75 ? 'slowed to ½ · ' : '');

const ICONS = { play: '<path d="M6 3.6v12.8l11-6.4z"/>', pause: '<path d="M5.2 3.8h3.3v12.4H5.2zM11.5 3.8h3.3v12.4h-3.3z"/>', again: '<path d="M10 4.2V1.6L5.4 5.2 10 8.8V6.1a4.7 4.7 0 1 1-4.7 4.7H3.4A6.6 6.6 0 1 0 10 4.2z"/>' };

// chapters: [{ name, from, to, tone }]; long: seconds; onSeek(T), onHold(on), onPlay(), onSave()
// onTurn(): a visitor wants to make one of their own (yours-ui.js); sun: [from, to], hours, onSun(by): the sun over the finished bowl is wished for so many hours later than it stands there
export function createControls({ chapters, long, onSeek, onHold, onPlay, onSave, onTurn, sun: [least, most] = [0, 0], onSun = () => {} }) {
  const style = document.createElement('style'); style.textContent = CSS; document.head.append(style);
  const root = document.createElement('div'), finger = matchMedia('(pointer: coarse)').matches; root.className = 'f-ui';
  root.innerHTML = `<h1 class="f-name">Gather<small></small></h1>
  <button type="button" class="f-save"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 2.5v8.2M5.6 7.6 9 11l3.4-3.4M3 12.5v2.2h12v-2.2"/></svg><span>Save picture</span></button>
  <div class="f-foot"><div class="f-sun" role="slider" tabindex="-1" aria-label="The sun" aria-valuemin="0" aria-valuemax="100"><svg viewBox="0 0 168 62" aria-hidden="true"><path class="hill" d="M0 57h168"/><path d="M8 57C40 57 118 40 158 13"/></svg><b>Move the sun</b><i></i></div><div class="f-say"><span aria-live="polite"></span><output></output></div>
  <div class="f-bar"><button type="button" class="f-play"><svg viewBox="0 0 20 20" aria-hidden="true"></svg></button>
    <div class="f-time" role="slider" tabindex="0" aria-label="Time" aria-valuemin="0" aria-valuemax="${Math.round(long)}"><div class="f-parts">${chapters.map((c, i) => `<div class="f-part${i === chapters.length - 1 ? ' last' : ''}" style="flex:${(c.to - c.from).toFixed(2)} 1 0"><i style="background:${c.tone}"></i><b>${c.name}</b></div>`).join('')}</div><div class="f-thumb"></div></div><button type="button" class="f-turn">Make your own</button></div></div>`;
  document.body.append(root);
  const $ = s => root.querySelector(s), time = $('.f-time'), parts = [...root.querySelectorAll('.f-part')], fills = parts.map(p => p.firstChild), thumb = $('.f-thumb'), play = $('.f-play'), words = $('.f-say span'), heat = $('.f-say output'), hint = $('.f-name small');
  // the chapters' places on the bar, and the time at a place. (Measured whenever the bar changes its width or comes back, and never while it is hidden: all of them were nought then, and a click anywhere on it led to the film's end)
  let spots = []; const measure = () => { if (time.offsetWidth) spots = parts.map(p => [p.offsetLeft, p.offsetWidth]); }; new ResizeObserver(measure).observe(time);
  const timeAt = x => { let i = spots.length - 1; while (i > 0 && x < spots[i][0] - 2) i--; const [l, w] = spots[i], c = chapters[i]; return c.from + (c.to - c.from) * Math.min(Math.max((x - l) / Math.max(w, 1), 0), 1); };
  let held = false; const seek = e => onSeek(timeAt(e.clientX - time.getBoundingClientRect().left));
  time.addEventListener('pointerdown', e => { if (e.button) return; held = true; time.setPointerCapture(e.pointerId); onHold(true); seek(e); e.preventDefault(); time.focus({ preventScroll: true }); });
  time.addEventListener('pointermove', e => { if (held) seek(e); }); for (const k of ['pointerup', 'pointercancel']) time.addEventListener(k, () => { if (held) { held = false; onHold(false); } });
  let T_ = 0; time.addEventListener('keydown', e => { const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -8, PageUp: 8 }[e.key]; if (by || e.key === 'Home' || e.key === 'End') { onSeek(e.key === 'Home' ? 0 : e.key === 'End' ? long : Math.min(Math.max(T_ + by, 0), long)); e.preventDefault(); } });
  addEventListener('keydown', e => { if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) { onPlay(); e.preventDefault(); } });
  play.addEventListener('click', onPlay); $('.f-turn').addEventListener('click', onTurn); $('.f-save').addEventListener('click', onSave);
  // the sun over the finished bowl, on its way up: dragged along that, or by the arrow keys
  const sun = $('.f-sun'), dot = sun.querySelector('i'), way = sun.querySelector('path:last-of-type'), long_ = way.getTotalLength(); let risen = 0, shines = null, takes = false; const rises = k => { risen = Math.min(Math.max(k, 0), 1); onSun(least + (most - least) * risen); };
  const under = e => { const b = sun.getBoundingClientRect(), x = (e.clientX - b.left) * 168 / b.width; let best = 0, d = 1e9; for (let i = 0; i <= 60; i++) { const p = way.getPointAtLength(long_ * i / 60), far = Math.abs(p.x - x); if (far < d) { d = far; best = i / 60; } } rises(best); };
  sun.addEventListener('pointerdown', e => { if (e.button) return; takes = true; sun.setPointerCapture(e.pointerId); under(e); e.preventDefault(); sun.focus({ preventScroll: true }); }); sun.addEventListener('pointermove', e => { if (takes) under(e); }); for (const k of ['pointerup', 'pointercancel']) sun.addEventListener(k, () => { takes = false; });
  sun.addEventListener('keydown', e => { const by = { ArrowLeft: -0.04, ArrowDown: -0.04, ArrowRight: 0.04, ArrowUp: 0.04 }[e.key]; if (by) { rises(risen + by); e.preventDefault(); e.stopPropagation(); } });
  // quiet when nobody touches the page
  let rest = 0, until = 0; const wake = () => { root.classList.remove('quiet'); clearTimeout(rest); rest = setTimeout(() => { if (held || root.classList.contains('stays')) return; root.classList.add('quiet'); }, Math.max(3600, until - performance.now())); };
  root.addEventListener('pointerdown', wake); root.addEventListener('focusin', wake); addEventListener('keydown', wake); addEventListener('pointermove', wake);
  let hints = [], said = '', icon = '', part = -1, cut = null, rate = '', stood = 0, next = '', since = 0; const tell = (el, text) => { el.style.opacity = 0; setTimeout(() => { el.textContent = text; el.style.opacity = text ? 1 : 0; }, 340); };
  return {
    root, wake, measure,
    // (first, then: what stands under the name to begin with)
    show(first = 'A glass bowl, made from the furnace up', then = 'Drag the bar to run time either way. Drag the picture to look round.') {
      root.classList.add('on'); measure(); until = performance.now() + 11000; wake(); hint.textContent = first; hints = [setTimeout(() => tell(hint, then), 4200), setTimeout(() => tell(hint, ''), 11500)];
    },
    // (whoever goes straight on to something else has no need of it)
    hush() { hints.forEach(clearTimeout); tell(hint, ''); },
    // T: the film's time; playing, over: what the button shows; says, celsius, pace: the words under the picture; fire: one looks into a fire; beside: one burns in the lower right of the picture; sun: how many hours later than it was the sun stands over the finished bowl, or null where it cannot be moved; shot: its name (at a cut
    // the words about time's speed change at once, and else when new ones have held for a third of a second, or the old ones have been wrong for nearly two, so that they can be read)
    set(T, { playing, over, says, celsius, pace = 1, fire = false, beside = false, shot = null, sun: by = null }) {
      T_ = T; root.classList.toggle('fire', fire); root.classList.toggle('out', shot === 'stone'); root.classList.toggle('beside', beside); root.classList.toggle('over', over); let i = chapters.length - 1; while (i > 0 && T < chapters[i].from) i--; const c = chapters[i], k = Math.min(Math.max((T - c.from) / (c.to - c.from), 0), 1);
      if (by !== shines) { if ((by === null) !== (shines === null)) { root.classList.toggle('sunny', by !== null); sun.tabIndex = by === null ? -1 : 0; } shines = by; if (by !== null) { risen = (by - least) / (most - least); const p = way.getPointAtLength(long_ * risen); dot.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`; sun.style.setProperty('--warm', `rgb(255 ${Math.round(150 + 75 * Math.min(risen * 1.3, 1))} ${Math.round(60 + 110 * Math.min(risen * 1.2, 1))})`); sun.setAttribute('aria-valuenow', String(Math.round(risen * 100))); } }
      fills.forEach((f, j) => { f.style.transform = `scaleX(${j < i ? 1 : j > i ? 0 : k.toFixed(4)})`; }); if (spots[i]) thumb.style.transform = `translateX(${(spots[i][0] + spots[i][1] * k).toFixed(1)}px)`;
      if (i !== part) { parts[part]?.classList.remove('now'); parts[part = i].classList.add('now'); }
      const want = over ? 'again' : playing ? 'pause' : 'play'; if (want !== icon) { icon = want; play.firstElementChild.innerHTML = ICONS[want]; play.setAttribute('aria-label', { again: 'Make it again', play: 'Play', pause: 'Pause' }[want]); root.classList.toggle('stays', want !== 'pause'); if (want !== 'pause') wake(); }
      if (says !== said) { said = says; tell(words, says); if (says) time.setAttribute('aria-valuetext', says); }
      const p = paced(pace), now = performance.now(); if (p !== next) { next = p; since = now; } if (p === rate) stood = now; else if (shot !== cut || now - since > 350 || now - stood > 1800) { rate = p; stood = now; } cut = shot; const h = celsius < 45 ? rate.replace(' · ', '') : `${rate}${(Math.round(celsius / 5) * 5).toLocaleString('en-US')} °C at its hottest`; if (heat.textContent !== h) heat.replaceChildren(...h.split(' · ').flatMap((part, i) => { const e = (n, s) => Object.assign(document.createElement(n), { textContent: s }); return i ? [e('s', ' · '), e('i', part)] : [e('i', part)]; }));   // (how fast, and how hot: side by side, or on a narrow screen one over the other)
      time.setAttribute('aria-valuenow', String(Math.round(T)));
    },
    keep: (blob, name) => keep(blob, name), finger,
  };
}
