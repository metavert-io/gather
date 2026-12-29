// The recording of a making: the solver's mesh at moments chosen so that a straight line between two of them is never off by more than one could see.
// Six numbers a node (where it is, its heat, how far it has been turned, and which bit of the glass it is), whole numbers of a small step each, written as
// what differs from what the moment before and the node before foretell, low bytes and high bytes apart, so that gzip makes them small.
// pack(keys, { N, M, starts }) -> { bytes, bases }; unpack(bytes, { N, M, keys: n, starts, bases }) -> { r, y, celsius, turn, s, w }: Float32Array, n * nodes each
// (bases: the first node's own number wherever the recording begins afresh)
export const FIELDS = [['r', 4e-6], ['y', 4e-6], ['celsius', 0.25], ['turn', 2e-4], ['s', 2e-6], ['w', 5e-5]];
// starts: the keys that begin afresh (the first, and the one after the piece is broken off its pipe)
export function pack(keys, { N, M, starts }) {
  const J = M + 1, nodes = (N + 1) * J, out = new Uint8Array(keys.length * nodes * FIELDS.length * 2), bases = {}; let at = 0;
  for (const [name, step] of FIELDS) {
    const size = keys.length * nodes, low = out.subarray(at, at + size), high = out.subarray(at + size, at + 2 * size); at += 2 * size; let was = new Int32Array(nodes), now = new Int32Array(nodes); bases[name] = [];
    keys.forEach((k, q) => {
      const fresh = starts.includes(q), v = k[name]; for (let n = 0; n < nodes; n++) now[n] = Math.round(v[n] / step);
      if (fresh) { bases[name].push(now[0]); was.fill(now[0]); }
      const d = now.map((x, n) => x - was[n]);
      for (let n = 0; n < nodes; n++) { const i = (n / J) | 0, j = n % J, up = i ? d[n - J] : 0, left = j ? d[n - 1] : 0, both = i && j ? d[n - J - 1] : 0, e = d[n] - (i && j ? up + left - both : up + left), z = e >= 0 ? 2 * e : -2 * e - 1; if (z > 65535) throw new Error(`pack: ${name} jumps by ${e} steps at key ${q}`); low[q * nodes + n] = z & 255; high[q * nodes + n] = z >> 8; }
      [was, now] = [now, was];
    });
  }
  return { bytes: out, bases };
}
export function unpack(bytes, { N, M, keys, starts, bases }) {
  const J = M + 1, nodes = (N + 1) * J, size = keys * nodes, out = {}; let at = 0;
  for (const [name, step] of FIELDS) {
    const low = bytes.subarray(at, at + size), high = bytes.subarray(at + size, at + 2 * size), v = out[name] = new Float32Array(size), was = new Int32Array(nodes), d = new Int32Array(nodes); at += 2 * size;
    for (let q = 0; q < keys; q++) {
      const o = q * nodes; if (starts.includes(q)) was.fill(bases[name][starts.indexOf(q)]);
      for (let n = 0; n < nodes; n++) { const z = low[o + n] | (high[o + n] << 8), e = z & 1 ? -((z + 1) >> 1) : z >> 1, i = (n / J) | 0, j = n % J, up = i ? d[n - J] : 0, left = j ? d[n - 1] : 0; d[n] = e + up + left - (i && j ? d[n - J - 1] : 0); was[n] += d[n]; v[o + n] = was[n] * step; }
    }
  }
  return out;
}
