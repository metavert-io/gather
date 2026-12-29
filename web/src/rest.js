// What the pipe and the second rod lie on while they are turned: a plate on the steel table, a post, and on it a V of thick plate with two steel balls that roll under the shaft, as glassmakers
// set before a furnace. No hand is seen in this film, and something has to hold them (sizes chosen). It stands upright wherever the pipe is; only how far it is drawn out of its sleeve changes.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { refuse } from './refuse.js';
import { heldThings, looks } from './rods.js';

const BALL = 0.0105, APART = 0.0132, SLEEVE = 0.062, PLATE = 0.046, UP = new THREE.Vector3(0, 1, 0);   // (m: a ball's radius, how far each is off the middle, how high the sleeve stands, the plate's radius)
const turned = P => new THREE.LatheGeometry(P.map(p => new THREE.Vector2(...p)), 40);
// a round bar from a to b
const bar = (a, b, r) => { const from = new THREE.Vector3(...a), way = new THREE.Vector3(...b).sub(from), g = new THREE.CylinderGeometry(r, r, way.length(), 14); g.translate(0, way.length() / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, way.normalize())).translate(...from.toArray()); return g; };
const plain = (g, look) => { const q = looks(g.index ? g.toNonIndexed() : g, look); q.deleteAttribute('uv'); return q; }, IRON = 0;

// The V and its two balls (the furnace's own rest is the same thing, bigger: fire.js). On the inside of each arm stands a short cup, bolted through it, and in the cup a ball, down to just past its
// middle (beside furnace/07 of the reference photographs; sizes chosen). The balls' middles lie in the plane y = 0, `apart` to either side of the middle; the pipe goes along z.
// -> { balls, iron: lists of geometry; low: where the V ends (y); above(r): how high over that plane lies the axis of a pipe of radius r }
export function seats({ ball: b, apart }) {
  const q = Math.SQRT1_2, off = 1.10 * b, thick = 0.32 * b, long = 1.36 * b, e = 0.06 * b, deep = 2.4 * b, wide = 1.17 * b, F = [apart + q * off, -q * off], end = [F[0] + q * long, F[1] + q * long], low = apart + off / q;   // (off: the plate, from a ball's middle; F: there, straight under it; end: the arm's)
  const V = new THREE.ExtrudeGeometry(new THREE.Shape([[0, -low - thick / q], [end[0] + q * thick, end[1] - q * thick], end, [0, -low], [-end[0], end[1]], [-end[0] - q * thick, end[1] - q * thick]].map(p => new THREE.Vector2(...p))), { depth: deep - 2 * e, bevelThickness: e, bevelSize: e, bevelOffset: -e, bevelSegments: 1 }).translate(0, 0, e - deep / 2);
  const top = off - 0.05 * b, cup = () => turned([[wide, 0], [wide, top - 1.4 * e], [wide, top - e], [wide - 0.3 * e, top - 0.3 * e], [wide - e, top], [1.03 * b, top], [1.02 * b, top - 0.5 * b]]), nut = () => new THREE.CylinderGeometry(0.42 * b, 0.42 * b, 0.34 * b, 6).translate(0, -thick - 0.16 * b, 0), stud = () => new THREE.CylinderGeometry(0.21 * b, 0.21 * b, 0.4 * b, 14).translate(0, -thick - 0.45 * b, 0);
  return { low: low + thick / q, above: r => Math.sqrt((r + b) ** 2 - apart ** 2), balls: [-1, 1].map(s => new THREE.SphereGeometry(b, 36, 24).translate(s * apart, 0, 0)),
    iron: [V, ...[-1, 1].flatMap(s => { const way = new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(-s * q, q, 0)); return [cup(), nut(), stud()].map(g => g.applyQuaternion(way).translate(s * F[0], F[1], 0)); })] };
}

export function createRest({ world, bright, ...rest }) {
  refuse('createRest', rest); const material = heldThings({ world, bright }), group = new THREE.Group();
  const foot = mergeGeometries([plain(turned([[PLATE, 0], [PLATE, 0.0050], [PLATE - 0.0015, 0.0066], [0.012, 0.0085], [0, 0.0085]]), [IRON, 0.30, 0.35, 0]), plain(turned([[0.0105, 0.007], [0.0088, 0.012], [0.0085, SLEEVE - 0.002], [0.0078, SLEEVE], [0.0060, SLEEVE]]), [IRON, 0.22, 0.45, 0]), plain(bar([0.006, SLEEVE - 0.012, 0], [0.021, SLEEVE - 0.012, 0], 0.0026), [IRON, 0.5, 0.4, 0]), plain(bar([0.021, SLEEVE - 0.020, 0], [0.021, SLEEVE - 0.004, 0], 0.0022), [IRON, 0.5, 0.4, 0])]);
  // (the pipe goes along x here; the balls are rubbed bright by what turns on them)
  const V = seats({ ball: BALL, apart: APART }), across = g => g.rotateY(Math.PI / 2), fork = mergeGeometries([plain(bar([0, -0.100, 0], [0, 0.002 - V.low, 0], 0.0058), [IRON, 0.45, 0.35, 0]), ...V.iron.map(g => plain(across(g), [IRON, 0.22, 0.35, 0])), ...V.balls.map(g => plain(across(g), [IRON, 0.85, 0.75, 0]))]);
  const made = [], stand = () => { const o = new THREE.Group(); o.add(new THREE.Mesh(foot, material), new THREE.Mesh(fork, material)); o.visible = false; group.add(o); made.push(o); return o; }, at = new THREE.Vector3(), way = new THREE.Vector3();
  return {
    group,
    // under each place of an axis (`from` + `along` x far): [{ far, r }], r: how thick (its radius) what lies there is
    place(from, along, places) {
      while (made.length < places.length) stand(); made.forEach((o, i) => {
        const q = places[i]; o.visible = !!q; if (!q) return; const { far, r, ...odd } = q; refuse('a rest', odd); at.copy(from).addScaledVector(along, far); way.set(along.x, 0, along.z).normalize();
        o.position.set(at.x, 0, at.z); o.rotation.set(0, Math.atan2(-way.z, way.x), 0); o.children[1].position.y = at.y - V.above(r) / Math.max(Math.hypot(along.x, along.z), 0.3);
        if (o.children[1].position.y - 0.100 > SLEEVE - 0.004) throw new Error(`a rest: ${at.y.toFixed(3)} m is higher than its post reaches`);
      });
    },
  };
}
