// Keeps a dancer's feet on the floor. The pose says where each foot would like
// to be; a foot that is down stays planted where it landed and only moves by
// taking a step (a quick arc) once the body has drifted away from it. The legs
// are then re-solved from hip to foot, so the hips can sway, bounce and travel
// without the feet sliding.
import { BODY } from './figure.js';

const L = BODY.thigh;            // thigh and shin are the same length
const REACH = 2 * L * 0.995;
const STEP_AT = 0.045;           // drift (body heights) that triggers a step
const HOP_AT = 0.3;              // drift at which a foot goes even if the other is in the air
const ease = (u) => u * u * (3 - 2 * u);

export class Footing {
  constructor() {
    this.f = [0, 1].map(() => ({ x: 0, z: 0, w: 0, down: false, step: false, u: 0, dur: 0.2, sx: 0, sz: 0, lift: 0, rest: 1, dx: 0, dz: 0, drift: 0 }));
    this.ready = false;
    this._a = [[0, 0, 0], [0, 0, 0]];
  }

  // J: joints from `solve`, relative to the dancer's root, in body heights
  // (changed in place). (rx, rz) is where the root is now and (ax, az) where
  // it will be a moment from now, so the feet lead the body into a move.
  apply(J, rx, rz, ax, az, dt, snap = false) {
    snap = snap || !this.ready;
    this.ready = true;
    const sway = J.hipC[0];
    const F = this.f;

    for (let i = 0; i < 2; i++) {
      const f = F[i], a = J.ankle[i];
      f.dx = ax + a[0] - sway; f.dz = az + a[2];
      f.down = f.down ? a[1] < 0.07 : a[1] < 0.04;
      if (snap) { f.x = f.dx; f.z = f.dz; f.step = false; f.w = f.down ? 1 : 0; f.rest = 1; }
      f.w += ((f.down ? 1 : 0) - f.w) * Math.min(1, dt * 14);
      f.rest += dt;
      f.drift = 0;
      if (!f.down) { f.x = f.dx; f.z = f.dz; f.step = false; continue; }
      if (f.step) {
        f.u += dt / f.dur;
        if (f.u >= 1) { f.step = false; f.x = f.dx; f.z = f.dz; f.rest = 0; }
        continue;
      }
      f.drift = Math.hypot(f.dx - f.x, f.dz - f.z);
      if (f.drift > 0.6) { f.x = f.dx; f.z = f.dz; f.drift = 0; }
    }

    // Start a step: the foot on the side we're heading goes first.
    let pickI = -1, best = STEP_AT;
    for (let i = 0; i < 2; i++) {
      const f = F[i], o = F[1 - i];
      if (!f.down || f.step || f.rest < 0.05) continue;
      if (o.step && f.drift < HOP_AT) continue;
      const score = f.drift + ((f.dx - f.x) * (i ? 1 : -1) > 0 ? 0.03 : 0);
      if (f.drift > STEP_AT && score > best) { best = score; pickI = i; }
    }
    if (pickI >= 0) {
      const f = F[pickI];
      f.step = true; f.u = 0; f.sx = f.x; f.sz = f.z;
      f.dur = Math.min(0.26, 0.13 + 0.5 * f.drift);
      f.lift = Math.min(0.075, 0.02 + 0.28 * f.drift);
    }

    // Where each foot actually is, relative to the root.
    let drop = 0;
    for (let i = 0; i < 2; i++) {
      const f = F[i], a = J.ankle[i], A = this._a[i];
      let px = f.x, pz = f.z, py = 0;
      if (f.step) {
        const e = ease(f.u);
        px = f.sx + (f.dx - f.sx) * e; pz = f.sz + (f.dz - f.sz) * e;
        py = f.lift * Math.sin(Math.PI * f.u);
      }
      A[0] = a[0] + (px - rx - a[0]) * f.w;
      A[1] = a[1] + (py - a[1]) * f.w;
      A[2] = a[2] + (pz - rz - a[2]) * f.w;
      // A wide stance pulls the hips down.
      const h = J.hip[i];
      const r = Math.min(REACH * 0.97, Math.hypot(A[0] - h[0], A[2] - h[2]));
      const maxY = A[1] + Math.sqrt(REACH * REACH - r * r);
      drop = Math.min(drop, (maxY - h[1]) * f.w);
    }
    if (drop < 0) {
      for (const p of [J.hipC, J.sc, J.head, ...J.hip, ...J.knee, ...J.sh, ...J.el, ...J.hand]) p[1] += drop;
      for (let i = 0; i < 2; i++) this._a[i][1] += drop * (1 - F[i].w);
    }

    // Two-bone leg from hip to foot, bending the knee the way the pose does.
    for (let i = 0; i < 2; i++) {
      const w = F[i].w, A = this._a[i], h = J.hip[i], k = J.knee[i], a = J.ankle[i];
      if (w > 0.001) {
        let ex = A[0] - h[0], ey = A[1] - h[1], ez = A[2] - h[2];
        let dist = Math.hypot(ex, ey, ez) || 1e-5;
        if (dist > REACH) { const s = REACH / dist; ex *= s; ey *= s; ez *= s; A[0] = h[0] + ex; A[1] = h[1] + ey; A[2] = h[2] + ez; dist = REACH; }
        let vx = k[0] - h[0], vy = k[1] - h[1], vz = k[2] - h[2];
        let dot = (vx * ex + vy * ey + vz * ez) / (dist * dist);
        vx -= ex * dot; vy -= ey * dot; vz -= ez * dot;
        let vl = Math.hypot(vx, vy, vz);
        if (vl < 1e-3) {
          vx = Math.sin(J.yaw); vy = 0; vz = Math.cos(J.yaw);
          dot = (vx * ex + vz * ez) / (dist * dist);
          vx -= ex * dot; vy -= ey * dot; vz -= ez * dot;
          vl = Math.hypot(vx, vy, vz) || 1;
        }
        const hgt = Math.sqrt(Math.max(0, L * L - dist * dist / 4)) / vl;
        k[0] += (h[0] + ex / 2 + vx * hgt - k[0]) * w;
        k[1] += (h[1] + ey / 2 + vy * hgt - k[1]) * w;
        k[2] += (h[2] + ez / 2 + vz * hgt - k[2]) * w;
      }
      a[0] = A[0]; a[1] = A[1]; a[2] = A[2];
    }
    return J;
  }
}
