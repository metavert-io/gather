// thinned(state, by): the solver's own state (its save()) with only every so-manieth row and column of its mesh. How much glass is in each of the larger quads is what lies within its straight sides, and all of it together as much as there was. more: by how much that is more than what lies within them
export function thinned(state, by) {
  const N = state.N / by, M = state.M / by, J = M + 1, was = { ...state, N, M }; if (!Number.isInteger(N) || !Number.isInteger(M)) throw new Error(`every ${by}. row and column of ${state.N}x${state.M} does not come out even`);
  for (const [k, v] of Object.entries(state)) if (ArrayBuffer.isView(v) && k !== 'volumes') { const o = was[k] = new Float64Array((N + 1) * J); for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) o[i * J + j] = v[i * by * (state.M + 1) + j * by]; }
  const { r, y } = was, within = Float64Array.from({ length: N * M }, (_, e) => { const a = Math.floor(e / M) * J + e % M, round = [a, a + 1, a + J + 1, a + J]; return Math.abs(round.reduce((v, p, k) => { const q = round[(k + 1) % 4]; return v + Math.PI / 3 * (y[q] - y[p]) * (r[p] * r[p] + r[p] * r[q] + r[q] * r[q]); }, 0)); }), sum = v => v.reduce((a, b) => a + b, 0), keep = sum(state.volumes) / sum(within);
  was.volumes = within.map(v => v * keep); return { state: was, more: keep - 1 };
}

// The piece that a visitor's own making goes on from (scripts/start.mjs wrote it): read(bytes) -> { state (for the solver's load), N, M, laid, angle, from }
export function readStart(bytes) {
  const long = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + long))), all = new Float32Array(bytes.slice(4 + long).buffer), { N, M, end, time, fields, ...rest } = head; let at = 0;
  const state = { N, M, end, time }; for (const [k, n] of fields) { state[k] = Float64Array.from(all.subarray(at, at + n)); at += n; } if (at !== all.length) throw new Error(`start.pack: ${all.length} numbers, ${at} of them named`); return { N, M, state, ...rest };
}
