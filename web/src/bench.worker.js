// Where a visitor's own bowl is worked out, beside the page (bench.js speaks to it, and says what is said). It goes on as far as it is known what the hand did, and past the last of those moves on to the cold bowl.
import { createHotGlass } from 'daedala/solvers/hotglass';
import { createRecorder } from '../../making/recorder.js';
import { making } from '../../making/stages.js';
import { readStart, thinned } from '../../making/start.js';
import { GATHER, gathered, puff } from '../../making/tools.js';
import { HANDS, createHand, yours } from '../../making/yours.js';

const SLICE = 10;   // (ms: so long it works before it listens again)
let from = null, run = null, due = false; const chain = new MessageChannel();
const again = () => { if (!due) { due = true; chain.port2.postMessage(0); } };

// (last: nothing is kept of it before the stage of that name: for a glimpse of the finished bowl, on a mesh half as fine)
const begin = ({ run: id, marks, last = null }) => {
  const g = createHotGlass({ outer: GATHER, inner: puff(), celsius: gathered, along: from.N, across: from.M }), out = [], hands = Object.fromEntries(HANDS.map(n => [n, createHand(marks?.[n] ?? null)])), rec = createRecorder(g, { keep: m => out.push(m), laid: from.laid, angle: from.angle, shown: () => !last || rec.marks.some(m => m.name === last) }); g.load(from.state);
  run = { id, g, out, hands, rec, steps: making(g, { plan: yours(hands), from: from.from, on: rec.on }), next: null };
};
// newest: the piece as it is, though that need not be kept; waits: the move that waits for the hand
const tell = more => { const { id, rec, out, g } = run, moments = out.splice(0); postMessage({ run: id, moments, newest: rec.newest, marks: rec.marks, time: g.time, ...more }); };
chain.port1.onmessage = () => {
  due = false; if (!run) return; const t0 = performance.now(); let waits = null, done = false;
  try { do { if (run.next) { const { stage, t } = run.next.value; if (stage.hand && !run.hands[stage.hand].knows(t)) { waits = stage.hand; break; } } run.next = run.steps.next(); if (run.next.done) { run.rec.end(); done = true; break; } } while (performance.now() - t0 < SLICE); }
  catch (e) { tell({ failed: String(e?.message ?? e) }); run = null; return; }
  tell({ waits, done }); if (done) run = null; else if (!waits) again();
};

onmessage = ({ data }) => {
  if (data.start) { from = readStart(data.start); if (data.by) { const { state } = thinned(from.state, data.by); from = { ...from, state, N: state.N, M: state.M }; } } else if ('begin' in data) { begin(data.begin); again(); }
  else if (data.hand) { if (run?.id !== data.run) return; const h = run.hands[data.hand]; for (const v of data.marks) h.add(v); if (data.end) h.end(); again(); }
  else if (data.stop) run = null; else throw new Error(`the bench does not know what to do with ${Object.keys(data)}`);
};
