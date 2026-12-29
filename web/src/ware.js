// Finished pieces from other days, on the sill of the shop's window: plain turned shapes in coloured glass, that show what a place like this makes. They stand before the sky and are seen by what of it comes through them: straight through, once by the near wall and once by the far one, the
// deeper the more aslant one looks at a wall, and by a pale mirror image of the room along their edges. They are far off and soft in most pictures, so nothing in them is bent (chosen: shapes, colours, places).
import * as THREE from 'three/webgpu';
import * as TSL from 'three/tsl';

const { Fn, abs, dot, exp, float, max, min, mix, normalize, positionWorld, normalWorld, cameraPosition, smoothstep, vec3 } = TSL;
// outlines from the foot up, [radius, height] in metres; takes: how much each millimetre of wall takes of red, green and blue (1/m); wall: how thick (m)
const AMBER = [22, 85, 330], GREEN = [190, 40, 120], SMOKE = [95, 100, 105], AQUA = [170, 45, 38], CLEAR = [9, 5, 6];
export const WARE = [
  { x: -1.05, z: 0.15, takes: GREEN, wall: 0.0050, out: [[0.034, 0], [0.038, 0.012], [0.041, 0.100], [0.052, 0.185], [0.074, 0.245], [0.080, 0.262]] },
  { x: -0.89, z: 0.12, takes: SMOKE, wall: 0.0042, out: [[0.034, 0], [0.040, 0.008], [0.043, 0.090], [0.040, 0.200], [0.024, 0.250], [0.018, 0.330], [0.022, 0.372]] },
  { x: -0.72, z: 0.17, takes: AQUA, wall: 0.0046, out: [[0.030, 0], [0.052, 0.010], [0.076, 0.055], [0.080, 0.092], [0.062, 0.140], [0.030, 0.168], [0.026, 0.196], [0.036, 0.212]] },
  { x: 0.46, z: 0.18, takes: CLEAR, wall: 0.0040, out: [[0.030, 0], [0.046, 0.006], [0.078, 0.040], [0.084, 0.085], [0.068, 0.130], [0.050, 0.150], [0.058, 0.168]] },
  { x: 0.64, z: 0.12, takes: AMBER, wall: 0.0042, out: [[0.040, 0], [0.050, 0.010], [0.056, 0.060], [0.054, 0.130], [0.040, 0.185], [0.017, 0.225], [0.014, 0.300], [0.0165, 0.335], [0.021, 0.340]] },
];
const LAMP = [150, 95, 45];   // (how bright a lamp is in their mirror, cd/m2; chosen)
const curve = (P, per = 7) => { const at = i => P[Math.min(Math.max(i, 0), P.length - 1)], o = []; for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < per; k++) { const t = k / per, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; o.push([0, 1].map(q => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3))); } o.push(P.at(-1)); return o; };

// sill: [y of the sill, z of the wall's inner face], panes: z of the glass in the window; sky(point on the panes) -> its colour there (cd/m2), low, high: from where to where the panes go (m); sun: { lux, up() }; lamps: [[place, how wide it is seen from there (rad)], ...], lit: their level; plainly: 1 while the picture is taken in which every colour counts as grey
export function createWare({ scene, sill: [Y, Z], panes, sky, low, high, sun, plainly, room, lamps = [], lit = 1 }) {
  const group = new THREE.Group();
  for (const w of WARE) {
    const P = curve(w.out), g = new THREE.LatheGeometry([new THREE.Vector2(0, 0), ...P.map(([r, y]) => new THREE.Vector2(r, y))], 56), m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide }), tall = P.at(-1)[1], [a, b, c] = w.takes, grey = (a + b + c) / 3;
    m.colorNode = Fn(() => {
      const p = positionWorld, d = normalize(p.sub(cameraPosition)).toVar(), n = normalize(normalWorld).toVar(), faces = max(abs(dot(n, d)), 0.10).toVar(), up = p.y.sub(Y).div(tall).toVar();
      // where the way through it meets the panes; the edges of a round thing bend it aside, toward its own middle
      const bent = normalize(d.add(n.mul(dot(n, d)).mul(float(1).sub(faces)).mul(0.20))).toVar(), q = p.add(bent.mul(float(panes).sub(p.z).div(min(bent.z, -0.05)))).toVar();
      const seen = mix(vec3(room), sky(q), smoothstep(low - 0.02, low + 0.03, q.y).mul(smoothstep(high + 0.02, high - 0.03, q.y))).toVar();
      const takes = mix(vec3(a, b, c), vec3(grey), plainly), wall = float(w.wall).mul(mix(2.6, 1, smoothstep(0, 0.16, up))).toVar();   // (its foot is heavier)
      const through = exp(takes.mul(wall).mul(2).div(faces).negate()).toVar(), edge = float(1).sub(faces).pow(5).mul(0.96).add(0.04).toVar();
      const col = seen.mul(through).mul(edge.oneMinus().mul(0.92)).toVar(); col.addAssign(seen.mul(0.35).add(vec3(room)).mul(edge));
      // (the two lamps of the shop, small and white on the side toward the eye; and a paler line down its flank, where the wall is seen edge on and light runs along in it)
      const back = d.sub(n.mul(dot(d, n)).mul(2)).toVar(); for (const [at, wide] of lamps) { const l = vec3(...at).sub(p).toVar(), far = l.length().toVar(), off = back.sub(l.div(far)).toVar(); col.addAssign(vec3(...LAMP).mul(lit).mul(exp(dot(off, off).div(-((wide / 2.4) ** 2))))); }
      col.addAssign(seen.mul(smoothstep(0.42, 0.28, faces)).mul(smoothstep(0.10, 0.22, faces)).mul(0.55).mul(through.add(0.15)));
      col.addAssign(sun.lux.mul(0.0035).mul(through).mul(smoothstep(0.95, 0.2, faces)));   // (with the sun on it, it is full of light from wall to wall; chosen)
      return col;
    })();
    const mesh = new THREE.Mesh(g, m); mesh.position.set(w.x, Y, Z - w.z); mesh.updateMatrixWorld(); mesh.matrixAutoUpdate = false; group.add(mesh);
  }
  scene.add(group); return { group };
}
