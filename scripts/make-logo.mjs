// Draws the logo from the game's own dancer model: public/logo.svg.
import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { Dancer } from '../src/game/dancer3d.js';
import { solve, pose, HAND_L, HAND_R } from '../src/game/figure.js';

const p = pose({ lu: 40, lf: 46, ru: 142, rf: 150, lt: 12, ls: 6, rt: 40, rs: 16, lean: 7, twist: 6 });
const d = new Dancer({ hands: true, kind: 0 });
for (let i = 0; i < 40; i++) d.apply(solve(p), { dt: 1 / 60 });
d.group.updateMatrixWorld(true);

const light = new THREE.Vector3(-0.45, 0.7, 0.6).normalize(), tris = [];
const mixHex = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
for (const m of d.group.children) {
  const q = m.geometry.attributes.position, z = m.geometry.attributes.zone, hand = d.hands.indexOf(m);
  const v = [0, 1, 2].map(() => new THREE.Vector3()), n = new THREE.Vector3(), e = new THREE.Vector3();
  for (let i = 0; i < q.count; i += 3) {
    v.forEach((w, k) => w.fromBufferAttribute(q, i + k).applyMatrix4(m.matrix));
    n.subVectors(v[1], v[0]).cross(e.subVectors(v[2], v[0]));
    if (n.length() < 1e-7) continue;
    n.normalize(); if (n.z < 0) n.negate();
    const lit = Math.max(0, Math.min(1, 0.42 + 0.6 * n.dot(light) + (((i * 7919) % 13) / 13 - 0.5) * 0.3));
    const base = hand === 0 ? HAND_L : hand === 1 ? HAND_R : null;
    const col = base ? mixHex(base, '#ffffff', lit * lit * 0.22) : z.getX(i) > 0.5 ? mixHex('#120f0c', '#75685a', lit * lit) : mixHex('#a8957a', '#fffaf0', lit);
    tris.push({ z: (v[0].z + v[1].z + v[2].z) / 3 + (m === d.head && z.getX(i) > 0.5 && v[0].y > d.head.matrix.elements[13] ? 0.06 : 0), pts: v.map((w) => [w.x, w.y]), col });
  }
}
tris.sort((a, b) => a.z - b.z);
const xs = tris.flatMap((t) => t.pts.map((q) => q[0])), ys = tris.flatMap((t) => t.pts.map((q) => q[1]));
const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, s = 448 / (Math.max(...ys) - Math.min(...ys));
const body = tris.map((t) => `<path d="M${t.pts.map(([x, y]) => `${(256 + (x - cx) * s).toFixed(1)} ${(256 - (y - cy) * s).toFixed(1)}`).join('L')}Z" fill="${t.col}" stroke="${t.col}"/>`).join('');
writeFileSync(new URL('../public/logo.svg', import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="Beatprint"><circle cx="256" cy="256" r="196" fill="#ff5a3c"/><g stroke-width=".7" stroke-linejoin="round">${body}</g></svg>\n`);
console.log(tris.length, 'facets');
