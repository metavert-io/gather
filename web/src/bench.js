// A visitor's own bowl, worked out while they watch, or while something else is shown (bench.worker.js: beside the page, or it would stutter).
//   createBench(film) -> { ready, begin(marks), glimpse(marks), stop() }   film: the film's reel (reel.js), which every own one begins with
//   begin(marks: { twist, breath, swell, spin }, what a hand did, if that is known already: a bowl that somebody sent) -> {
//     reel (to be played: it grows), marks (what the hand has done so far), at (how far it is worked out, s of the making's time), done, failed (what stopped it), waits (the move that waits for the hand),
//     rough: of a bowl that is known already, the finished piece alone, as a reel, long before all of it is there: worked out beside it on a mesh half as fine, in a fifth of the time, and some thousandths of its width off (null until then, or where it did not come out); roughed: resolves when that is known,
//     lead(move, secs, value): the hand is at it, so many seconds since that began, and this is what it does now; let(move, secs): it has let go for good, moved(): resolves when there is more }
import { BEAT, HANDS, createHand } from '../../making/yours.js';
import { finer, ownReel } from './reel.js';

export function createBench(film, D = './data/') {
  // (LAST: from this stage on a glimpse has the finished piece; BY: so many rows and columns of the page's mesh make one of its)
  const LAST = 'set', BY = 2, from = film.stages.find(s => s.name === 'settle').from; let worker = null, runs = 0, now = null, begins = null; const news = [];
  const open = async () => { const r = await fetch(D + 'start.pack'); if (!r.ok) throw new Error(`start.pack: ${r.status}`); const start = begins = new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    worker = new Worker(new URL('./bench.worker.js', import.meta.url), { type: 'module' }); worker.postMessage({ start });
    worker.onmessage = ({ data }) => { if (data.run !== now?.id) return; const { moments, newest, marks, time, waits = null, done = false, failed = null } = data; now.reel.add(moments, newest, marks); Object.assign(now, { at: time, waits, done, failed }); for (const f of news.splice(0)) f(); };
    worker.onerror = e => { if (now) { now.failed = e.message || 'the bench has stopped'; for (const f of news.splice(0)) f(); } }; };
  const glimpse = marks => new Promise(ok => {
    const w = new Worker(new URL('./bench.worker.js', import.meta.url), { type: 'module' }), kept = [], ends = reel => { w.terminate(); ok(reel); }; w.onerror = () => ends(null);
    w.onmessage = ({ data }) => { kept.push(...data.moments); if (data.failed) { console.warn('no glimpse of it:', data.failed); ends(null); } else if (data.done) try { ends(ownReel(film, from).add(kept.map(m => finer(m, { N: film.N / BY, M: film.M / BY }, BY)), null, data.marks)); } catch (e) { console.warn('no glimpse of it:', e); ends(null); } };
    w.postMessage({ start: begins, by: BY }); w.postMessage({ begin: { run: 1, marks, last: LAST } });
  });
  return {
    ready: open(), glimpse,
    begin(marks = null) {
      if (!worker) throw new Error('the bench is not open yet: wait for its `ready`'); const id = ++runs, hands = Object.fromEntries(HANDS.map(n => [n, createHand(marks?.[n] ?? null)])), told = Object.fromEntries(HANDS.map(n => [n, 0]));
      const send = (move, end = false) => { const h = hands[move], fresh = h.marks.slice(told[move]); if (!fresh.length && !end) return; told[move] = h.marks.length; worker.postMessage({ run: id, hand: move, marks: fresh, end }); };
      // (one mark for every BEAT that has begun: what the hand does as it begins)
      const upTo = (move, secs, v) => { const h = hands[move]; while (h.marks.length <= Math.floor(secs / BEAT + 1e-6)) h.add(v); };
      worker.postMessage({ begin: { run: id, marks } }); const rough = marks ? glimpse(marks) : null; now = { id, reel: ownReel(film, from), rough: null, roughed: rough, at: 0, waits: null, done: false, failed: null, get marks() { return Object.fromEntries(HANDS.map(n => [n, hands[n].marks])); }, moved: () => new Promise(r => news.push(r)),
        lead(move, secs, v) { if (hands[move].ended) return; upTo(move, secs, v); send(move); }, let(move) { if (hands[move].ended) return; hands[move].end(); send(move, true); }, ended: move => hands[move].ended }; { const run = now; rough?.then(reel => { run.rough = reel; }); } return now;
    },
    stop() { worker?.postMessage({ stop: true }); now = null; },
  };
}
