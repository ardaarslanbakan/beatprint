// Compares the player's detected body with a target pose.
// Everything is reduced to limb directions as seen from the front (mirrored).
import { solve, BODY } from './figure.js';

const WEIGHTS = { lu: 1, lf: 1, ru: 1, rf: 1, lt: 0.5, ls: 0.35, rt: 0.5, rs: 0.35, lean: 0.4 };
const FREE = 12;   // degrees of error that still count as perfect
const SPAN = 65;   // degrees over which the score falls to zero

const cache = new WeakMap();

// Limb directions of a pose projected onto the screen. `w` drops toward 0 for
// limbs pointing at the camera, which a flat camera image can't judge.
export function poseDirs(pose) {
  let d = cache.get(pose);
  if (d) return d;
  const J = solve(pose);
  const v = (a, b, len) => {
    const x = b[0] - a[0], y = -(b[1] - a[1]);
    const l = Math.hypot(x, y) || 1e-6;
    return { x: x / l, y: y / l, vis: 1, w: Math.max(0, Math.min(1, (l / len - 0.4) / 0.35)) };
  };
  d = {
    lu: v(J.sh[0], J.el[0], BODY.ua), lf: v(J.el[0], J.hand[0], BODY.fa),
    ru: v(J.sh[1], J.el[1], BODY.ua), rf: v(J.el[1], J.hand[1], BODY.fa),
    lt: v(J.hip[0], J.knee[0], BODY.thigh), ls: v(J.knee[0], J.ankle[0], BODY.shin),
    rt: v(J.hip[1], J.knee[1], BODY.thigh), rs: v(J.knee[1], J.ankle[1], BODY.shin),
    lean: v(J.hipC, J.sc, BODY.torso),
  };
  cache.set(pose, d);
  return d;
}

// MediaPipe pose landmarks -> limb directions as seen in a mirrored view.
// The person's anatomical left shows up on the left of a mirrored image.
export function landmarkDirs(lm, aspect) {
  const v = (a, b) => ({
    x: -(lm[b].x - lm[a].x) * aspect,
    y: lm[b].y - lm[a].y,
    vis: Math.min(lm[a].visibility ?? 1, lm[b].visibility ?? 1),
  });
  const mid = (a, b) => ({ x: (lm[a].x + lm[b].x) / 2, y: (lm[a].y + lm[b].y) / 2, vis: Math.min(lm[a].visibility ?? 1, lm[b].visibility ?? 1) });
  const hip = mid(23, 24), sh = mid(11, 12);
  return {
    lu: v(11, 13), lf: v(13, 15), lt: v(23, 25), ls: v(25, 27),
    ru: v(12, 14), rf: v(14, 16), rt: v(24, 26), rs: v(26, 28),
    lean: { x: -(sh.x - hip.x) * aspect, y: sh.y - hip.y, vis: Math.min(hip.vis, sh.vis) },
  };
}

// 0..1 match, or null when not enough of the body is visible.
export function similarity(pose, dirs) {
  const target = poseDirs(pose);
  let sum = 0, wsum = 0, arms = 0;
  for (const k in WEIGHTS) {
    const p = dirs[k];
    if (!p || p.vis < 0.5) continue;
    const len = Math.hypot(p.x, p.y);
    if (len < 1e-4) continue;
    const t = target[k];
    const weight = WEIGHTS[k] * t.w;
    if (k === 'lu' || k === 'lf' || k === 'ru' || k === 'rf') arms++;
    if (weight <= 0) continue;
    const cos = Math.max(-1, Math.min(1, (p.x * t.x + p.y * t.y) / len));
    const err = (Math.acos(cos) * 180) / Math.PI;
    sum += Math.max(0, Math.min(1, 1 - (err - FREE) / SPAN)) * weight;
    wsum += weight;
  }
  if (arms < 2 || wsum <= 0) return null;
  return sum / wsum;
}

export const GRADES = [
  { name: 'Flawless', min: 0.86, factor: 1 },
  { name: 'Solid', min: 0.72, factor: 0.7 },
  { name: 'Close', min: 0.55, factor: 0.4 },
  { name: 'Missed', min: -1, factor: 0 },
];

export function gradeFor(sim) {
  if (sim == null) return GRADES[3];
  return GRADES.find((g) => sim >= g.min);
}

export const STAR_AT = [20, 40, 60, 75, 90];
export const starsFor = (pct) => STAR_AT.filter((s) => pct >= s).length;

export function rankFor(pct) {
  return pct >= 90 ? 'S' : pct >= 75 ? 'A' : pct >= 60 ? 'B' : pct >= 40 ? 'C' : 'D';
}
