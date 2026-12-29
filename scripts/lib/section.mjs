// A sheet of the piece's section through time, for looking at what the solver did: heat as colour on the left, on the right the outside with straight
// canes on it as they are wound by then, the inner skin dashed. sheet(file, [snap(piece, label), ...], { cols, cell, span, top, canes })
import sharp from 'sharp';
const heat = c => { const t = Math.min(Math.max((c - 500) / 650, 0), 1), k = [[30, 30, 60], [90, 20, 40], [190, 40, 20], [250, 120, 30], [255, 200, 80], [255, 250, 210]], x = t * 5, i = Math.min(4, Math.floor(x)), f = x - i; return `rgb(${k[i].map((v, q) => Math.round(v + (k[i + 1][q] - v) * f)).join(',')})`; };
export const snap = (g, label) => { const s = g.shape(); return { label, N: s.N, M: s.M, r: s.r.slice(), y: s.y.slice(), T: s.celsius.slice(), turn: s.turn.slice(), volume: g.volume, cavity: g.cavity, time: g.time }; };
export async function sheet(file, snaps, { cols = 6, cell = [330, 380], span = 0.2, top = 0.02, canes = 18 } = {}) {
  const rows = Math.ceil(snaps.length / cols), [W, H] = cell; let out = `<svg xmlns="http://www.w3.org/2000/svg" width="${cols * W}" height="${rows * H}"><rect width="100%" height="100%" fill="#15171c"/>`;
  snaps.forEach((q, n) => {
    const J = q.M + 1, k = (H - 60) / span, ox = (n % cols) * W + W / 2, oy = Math.floor(n / cols) * H + 26, X = (r, side) => (ox + side * r * k).toFixed(1), Y = y => (oy + (top - y) * k).toFixed(1), di = Math.max(1, Math.round(q.N / 64)), T = [...q.T].sort((a, b) => a - b);
    for (let i = 0; i < q.N; i += di) for (let j = 0; j < q.M; j++) { const b = Math.min(i + di, q.N) * J + j, id = [i * J + j, b, b + 1, i * J + j + 1], c = heat(id.reduce((v, p) => v + q.T[p] / 4, 0)); out += `<path d="M${id.map(p => `${X(q.r[p], -1)} ${Y(q.y[p])}`).join('L')}Z" fill="${c}" stroke="${c}" stroke-width=".6"/>`; }
    const skin = j => Array.from({ length: q.N + 1 }, (_, i) => `${X(q.r[i * J + j], 1)} ${Y(q.y[i * J + j])}`); out += `<path d="M${skin(0).join('L')}L${X(0, 1)} ${Y(q.y[q.N * J])}Z" fill="#26324a"/>`;
    for (let c = 0; c < canes; c++) { let d = '', on = false; for (let i = 0; i <= q.N; i++) { const a = c / canes * 2 * Math.PI + q.turn[i * J], x = Math.sin(a) * q.r[i * J]; if (Math.cos(a) > 0 && x > 0) { d += `${on ? 'L' : 'M'}${X(x, 1)} ${Y(q.y[i * J])}`; on = true; } else on = false; } out += `<path d="${d}" fill="none" stroke="#fff" stroke-width="1.4"/>`; }
    out += `<path d="M${skin(q.M).join('L')}" fill="none" stroke="#7fd" stroke-width=".8" stroke-dasharray="3 3"/><g font-family="Helvetica"><text x="${ox - W / 2 + 8}" y="${oy - 8}" fill="#ddd" font-size="13">${q.label}</text><text x="${ox - W / 2 + 8}" y="${oy + H - 34}" fill="#9ab" font-size="11">${q.time.toFixed(1)} s, ${(q.volume * 1e6).toFixed(0)} cc, air ${(q.cavity * 1e6).toFixed(0)} cc, ${T[0].toFixed(0)} to ${T.at(-1).toFixed(0)} C</text></g>`;
  });
  await sharp(Buffer.from(out + '</svg>')).png().toFile(file);
}
