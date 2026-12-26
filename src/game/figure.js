// Pose model, 3D solver and the flat pictogram drawing.
//
// A pose is a set of angles in degrees.
//   Limb angles (lu lf ru rf lt ls rt rs): direction in the body's frontal
//     plane. 0 = hanging down, 90 = out to that limb's own side, 180 = up,
//     negative = across the body. "l" is the limb on the LEFT OF THE SCREEN
//     (the player mirrors the dancer, so it is their left).
//   Depth angles (same names + "z"): how far that limb tilts forward, toward
//     the viewer (90 = pointing straight at you).
//   Body: lean (side tilt), pitch (forward bend), twist (shoulders against
//     hips), yaw (whole-body turn), sway (hip shift, in body heights),
//     air (how far off the floor, in body heights).
const LIMB = ['lu', 'lf', 'ru', 'rf', 'lt', 'ls', 'rt', 'rs'];
const LINEAR = ['lean', 'luz', 'lfz', 'ruz', 'rfz', 'ltz', 'lsz', 'rtz', 'rsz', 'yaw', 'twist', 'pitch', 'sway', 'air'];
export const KEYS = [...LIMB, ...LINEAR];

export const HAND_L = '#FFC531';
export const HAND_R = '#19C2B0';

const rad = (d) => (d * Math.PI) / 180;
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

export function pose(p = {}) {
  const out = { lu: 12, lf: 8, ru: 12, rf: 8, lt: 6, ls: 3, rt: 6, rs: 3 };
  for (const k of LINEAR) out[k] = 0;
  return Object.assign(out, p);
}
export const REST = pose();

export function lerpPose(a, b, t, out = {}) {
  for (const k of LIMB) out[k] = a[k] + wrap(b[k] - a[k]) * t;
  for (const k of LINEAR) out[k] = a[k] + (b[k] - a[k]) * t;
  return out;
}

export function mirrorPose(p) {
  return {
    lu: p.ru, lf: p.rf, ru: p.lu, rf: p.lf, lt: p.rt, ls: p.rs, rt: p.lt, rs: p.ls,
    luz: p.ruz, lfz: p.rfz, ruz: p.luz, rfz: p.lfz, ltz: p.rtz, lsz: p.rsz, rtz: p.ltz, rsz: p.lsz,
    lean: -p.lean, yaw: -p.yaw, twist: -p.twist, sway: -p.sway, pitch: p.pitch, air: p.air,
  };
}

export function poseDistance(a, b) {
  let s = 0;
  for (const k of ['lu', 'lf', 'ru', 'rf']) s += Math.abs(wrap(a[k] - b[k]));
  for (const k of ['luz', 'lfz', 'ruz', 'rfz']) s += Math.abs(a[k] - b[k]) * 0.6;
  return s / 4;
}

// Body proportions as fractions of total height.
export const BODY = { thigh: 0.245, shin: 0.245, torso: 0.29, shW: 0.1, hipW: 0.055, ua: 0.15, fa: 0.14, headR: 0.062, neck: 0.035 };

function limbDir(side, a, z, yaw) {
  const cz = Math.cos(rad(z));
  const x = side * Math.sin(rad(a)) * cz, y = -Math.cos(rad(a)) * cz, zz = Math.sin(rad(z));
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [x * c + zz * s, y, -x * s + zz * c];
}
const add = (p, d, len) => [p[0] + d[0] * len, p[1] + d[1] * len, p[2] + d[2] * len];

// Joint positions in units of body height. Y is up, the floor is y = 0,
// +Z points at the viewer, -X is the left of the screen.
export function solve(p) {
  const B = BODY;
  const yaw = rad(p.yaw), up = rad(p.yaw + p.twist);
  const legs = [-1, 1].map((side) => {
    const t = side < 0 ? p.lt : p.rt, s = side < 0 ? p.ls : p.rs;
    const tz = (side < 0 ? p.ltz : p.rtz) + 20 * Math.sin(rad(Math.min(90, Math.abs(t))));
    const sz = side < 0 ? p.lsz : p.rsz;
    const d1 = limbDir(side, t, tz, yaw), d2 = limbDir(side, s, sz, yaw);
    return { side, d1, d2, reach: -(d1[1] * B.thigh + d2[1] * B.shin) };
  });
  const hipY = Math.max(legs[0].reach, legs[1].reach, 0.12) + (p.air || 0);
  const hipC = [p.sway, hipY, 0];
  const right = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const J = { hipC, hip: [], knee: [], ankle: [], sh: [], el: [], hand: [], yaw, up };
  for (const leg of legs) {
    const h = add(hipC, right, leg.side * B.hipW);
    const k = add(h, leg.d1, B.thigh);
    J.hip.push(h); J.knee.push(k); J.ankle.push(add(k, leg.d2, B.shin));
  }
  // Spine: side lean and forward pitch, turned with the body.
  const ln = rad(p.lean), pt = rad(p.pitch);
  const sx = Math.sin(ln), sy = Math.cos(ln) * Math.cos(pt), sz = Math.cos(ln) * Math.sin(pt);
  const spine = [sx * Math.cos(yaw) + sz * Math.sin(yaw), sy, -sx * Math.sin(yaw) + sz * Math.cos(yaw)];
  const sc = add(hipC, spine, B.torso);
  const shAxis = [Math.cos(ln) * Math.cos(up), -Math.sin(ln), -Math.cos(ln) * Math.sin(up)];
  J.sc = sc; J.spine = spine; J.shAxis = shAxis;
  J.head = add(sc, spine, B.neck + B.headR);
  for (const side of [-1, 1]) {
    const u = side < 0 ? p.lu : p.ru, f = side < 0 ? p.lf : p.rf;
    const bend = Math.abs(wrap(f - u));
    const uz = side < 0 ? p.luz : p.ruz;
    const fz = (side < 0 ? p.lfz : p.rfz) + 16 * Math.sin(rad(bend / 2));
    const du = limbDir(side, u, uz, up);
    const s = add(sc, shAxis, side * B.shW);
    // The shoulder rides up and in as the arm goes overhead, and forward on a reach.
    const lift = Math.max(0, du[1] + 0.15) * 0.024;
    s[0] += spine[0] * lift - shAxis[0] * side * lift * 0.5; s[1] += spine[1] * lift; s[2] += spine[2] * lift + du[2] * 0.012;
    const e = add(s, du, B.ua);
    J.sh.push(s); J.el.push(e); J.hand.push(add(e, limbDir(side, f, fz, up), B.fa));
  }
  return J;
}

// Flat pictogram of a pose (move lane and results). Limbs taper, and anything
// coming toward the viewer is drawn larger and on top, so reaches and kicks read.
export function drawFigure(ctx, p, cx, groundY, H, { color = '#16130F', outline = '#F4EFE6', hands = true } = {}) {
  const J = solve(p);
  const near = (v) => 1 / (1 - Math.max(-0.3, Math.min(0.42, v[2])) * 0.95);
  const P = (v) => { const k = 1 + (near(v) - 1) * 0.35; return [cx + v[0] * H * k, groundY - (0.5 + (v[1] - 0.5) * k) * H]; };
  const w = 0.034 * H;
  const limb = (a, b, ra, rb) => {
    const A = P(a), B = P(b), r1 = ra * w * near(a), r2 = rb * w * near(b);
    const an = Math.atan2(B[1] - A[1], B[0] - A[0]);
    ctx.beginPath();
    ctx.arc(A[0], A[1], r1, an + Math.PI / 2, an - Math.PI / 2);
    ctx.arc(B[0], B[1], r2, an - Math.PI / 2, an + Math.PI / 2);
    ctx.closePath();
  };
  // Parts in front get a thin outline so they separate from the body.
  const fill = (front) => { if (front) { ctx.lineWidth = Math.max(1, w * 0.7); ctx.strokeStyle = outline; ctx.stroke(); } ctx.fillStyle = color; ctx.fill(); };
  ctx.save();
  ctx.lineJoin = 'round';
  const parts = [];
  const cz = (J.hipC[2] + J.sc[2]) / 2;
  for (const i of [0, 1]) {
    const yaw = J.yaw + (i ? 1 : -1) * 0.5, a = J.ankle[i], toe = [a[0] + Math.sin(yaw) * 0.075, a[1] - 0.004, a[2] + Math.cos(yaw) * 0.05];
    const lf = J.knee[i][2] - cz > 0.1, af = J.hand[i][2] - cz > 0.12;
    parts.push([lf ? 1.0 : -1, () => {
      limb(J.hip[i], J.knee[i], 1.15, 0.86); fill(lf); limb(J.knee[i], a, 0.86, 0.6); fill(lf); limb(a, toe, 0.62, 0.45); fill(false);
      if (lf) { limb(J.hip[i], J.knee[i], 1.15, 0.86); fill(false); }
    }]);
    parts.push([af ? 2 + J.hand[i][2] : -0.5, () => {
      limb(J.sh[i], J.el[i], 0.86, 0.68); fill(af); limb(J.el[i], J.hand[i], 0.68, 0.52); fill(af);
      if (af) { limb(J.sh[i], J.el[i], 0.86, 0.68); fill(false); }
      if (!hands) return;
      const q = P(J.hand[i]);
      ctx.beginPath(); ctx.arc(q[0], q[1], w * 1.12 * near(J.hand[i]), 0, Math.PI * 2);
      ctx.fillStyle = i ? HAND_R : HAND_L; ctx.fill();
      ctx.lineWidth = Math.max(1.5, w * 0.3); ctx.strokeStyle = color; ctx.stroke();
    }]);
  }
  parts.push([0, () => {
    const [sl, sr, hl, hr, c] = [J.sh[0], J.sh[1], J.hip[0], J.hip[1], J.hipC].map(P), t = P(J.sc);
    const wx = c[0] + (t[0] - c[0]) * 0.32, wy = c[1] + (t[1] - c[1]) * 0.32, ww = 0.05 * H * Math.max(0.6, Math.abs(Math.cos(J.yaw)));
    const x = (a, b) => (a[0] < b[0] ? [a, b] : [b, a]);
    const [L, R] = x(sl, sr), [A, B] = x(hl, hr), g = 0.62 * w;
    ctx.beginPath();
    ctx.moveTo(L[0] - g, L[1]); ctx.quadraticCurveTo(t[0], t[1] - w * 1.6, R[0] + g, R[1]);
    ctx.quadraticCurveTo(wx + ww * 1.25, (R[1] + wy) / 2, wx + ww, wy);
    ctx.quadraticCurveTo(B[0] + g * 1.4, (wy + B[1]) / 2, B[0] + g * 1.7, B[1]);
    ctx.lineTo(A[0] - g * 1.7, A[1]);
    ctx.quadraticCurveTo(A[0] - g * 1.4, (wy + A[1]) / 2, wx - ww, wy);
    ctx.quadraticCurveTo(wx - ww * 1.25, (L[1] + wy) / 2, L[0] - g, L[1]);
    ctx.closePath(); fill(false);
    limb(J.sc, J.head, 0.62, 0.62); fill(false);
  }]);
  parts.push([0.5, () => { const h = P(J.head); ctx.beginPath(); ctx.ellipse(h[0], h[1], BODY.headR * H * 0.86, BODY.headR * H * 1.08, Math.atan2(J.spine[0], J.spine[1]), 0, Math.PI * 2); fill(false); }]);
  parts.sort((a, b) => a[0] - b[0]).forEach((q) => q[1]());
  ctx.restore();
}
