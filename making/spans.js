// Which stretches of the making the film shows: [[from, to], ...] in seconds of glass, joined where they meet. A shot runs from its place in a stage, or by
// a clock of its own; the last goes on to the end, since the finished bowl can be looked at for as long as one likes.
export function spans(shots, stages, end, margin = 0.15) {
  const all = shots.map((s, i) => { const a = stages[s.from[0]].from + s.from[1]; let lo = Infinity, hi = -Infinity; for (let t = 0; t <= s.secs + 1e-9; t += Math.min(0.05, s.secs / 20)) { const w = s.clock ? s.clock(t, { stages }) : a + t; lo = Math.min(lo, w); hi = Math.max(hi, w); } return [Math.max(lo - margin, 0), i === shots.length - 1 ? end : Math.min(hi + margin, end)]; }).sort((p, q) => p[0] - q[0]), out = [];
  for (const s of all) { const last = out.at(-1); if (last && s[0] <= last[1]) last[1] = Math.max(last[1], s[1]); else out.push([...s]); } return out;
}
