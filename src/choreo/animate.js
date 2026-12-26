// Turns the level's keyframes into continuous motion: eased transitions that
// land on the beat, forearms that trail the upper arm, a little overshoot
// after each hit, spins, and a style-specific groove (bounce, hip sway,
// shoulder twist, head nod) that grows with the music's intensity. It also
// moves the dancer around the floor (rx, rz) with the style's footwork;
// footing.js turns that into steps.
import { REST, lerpPose } from '../game/figure.js';
import { STYLES, TRAVEL } from './styles.js';

const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const snap = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - (1 - t) ** 4);
const ARM = ['lu', 'lf', 'ru', 'rf', 'luz', 'lfz', 'ruz', 'rfz'];
const FORE = ['lf', 'rf', 'lfz', 'rfz'];
const CORE = ['lt', 'ls', 'rt', 'rs', 'ltz', 'lsz', 'rtz', 'rsz', 'lean', 'pitch', 'twist', 'yaw', 'sway'];
const HIP_LEAD = 0.055;       // seconds the hips and legs move ahead of the arms

export function createAnimator({ keyframes, analysis, styleId, plan = null, lead = -4 }) {
  const style = STYLES[styleId] || STYLES.pop;
  const g = style.groove;
  // Arms wind up a little the other way before a move, except in the robotic style.
  const windup = styleId === 'electro' ? 0 : 0.05;
  const curve = styleId === 'electro' ? snap : (u) => ease(u) - (u > 0 && u < 0.36 ? windup * Math.sin((Math.PI * u) / 0.36) : 0);
  const core = styleId === 'electro' ? snap : ease;
  const { beats, phrases } = analysis;
  const start = { t: lead, pose: REST };
  // Footwork per phrase; sections that repeat get the same one.
  const ZERO = [0, 0];
  const travel = phrases.map((ph) => {
    if (ph.silent) return null;
    const chosen = plan?.sections?.[ph.cluster]?.travel;
    if (!chosen && ph.intensity < 0.28) return null;
    const id = chosen || style.travel[(Math.abs(ph.cluster) * 7 + (analysis.seed >>> 3)) % style.travel.length];
    const k = TRAVEL[id].a * (0.7 + 0.5 * ph.intensity);
    return k ? TRAVEL[id].pts.map((p) => [p[0] * k, p[1] * k]) : null;
  });
  const AHEAD = 0.12;
  const root = [0, 0];
  let kf = 0, bi = 0, pi = 0, amp = 0.2, lastT = null;
  const a = {}, b = {}, c = {}, out = {};

  // Where the body should stand on beat n.
  function spot(n, pi) {
    if (n < 0 || n >= beats.length) return ZERO;
    let j = pi;
    while (j > 0 && n < phrases[j].startBeat) j--;
    while (j + 1 < phrases.length && n >= phrases[j + 1].startBeat) j++;
    const pts = travel[j];
    if (!pts || n < phrases[j].startBeat) return ZERO;
    return pts[(n - phrases[j].startBeat) % pts.length];
  }
  // The weight moves over in the second half of a beat and arrives on the next.
  function rootAt(time, bi, pi) {
    if (time < beats[0]) { root[0] = root[1] = 0; return root; }
    let n = bi;
    while (n + 1 < beats.length && beats[n + 1] <= time) n++;
    const bd = (beats[n + 1] ?? beats[n] + 0.5) - beats[n];
    const e = ease(((time - beats[n]) / bd - 0.45) / 0.55);
    const A = spot(n, pi), B = spot(n + 1, pi);
    root[0] = A[0] + (B[0] - A[0]) * e; root[1] = A[1] + (B[1] - A[1]) * e;
    return root;
  }

  return function poseAt(t) {
    if (lastT != null && t < lastT) { kf = 0; bi = 0; pi = 0; }
    const dt = lastT == null ? 0 : Math.min(0.1, t - lastT);
    lastT = t;
    while (kf < keyframes.length && keyframes[kf].t <= t) kf++;
    const prev = kf > 0 ? keyframes[kf - 1] : start;
    const before = kf > 1 ? keyframes[kf - 2] : start;
    const next = keyframes[kf];

    // Transition into the next keyframe, arriving exactly on its beat.
    if (next) {
      const span = next.t - prev.t;
      const move = Math.min(span, Math.max(0.2, span * g.move));
      const u = (t - (next.t - move)) / move;
      lerpPose(prev.pose, next.pose, curve(u), a);
      lerpPose(prev.pose, next.pose, curve(u - g.lag / move), b);
      Object.assign(out, a);
      for (const k of FORE) out[k] = b[k];
      lerpPose(prev.pose, next.pose, core(u + HIP_LEAD / move), c);
      for (const k of CORE) out[k] = c[k];
      if (next.spin) out.yaw += 360 * next.spin * ease(u);
    } else {
      Object.assign(out, prev.pose);
    }

    // Follow-through: arms carry a little past the pose, then settle.
    const since = t - prev.t;
    if (since < 0.6 && prev !== start) {
      const k = g.over * Math.exp(-7 * since) * Math.sin(20 * since);
      for (const key of ARM) out[key] += (prev.pose[key] - before.pose[key]) * k * (key.length === 2 ? 1 : 0.6);
    }

    // Groove.
    while (bi + 1 < beats.length && beats[bi + 1] <= t) bi++;
    while (pi + 1 < phrases.length && beats[phrases[pi + 1].startBeat] <= t) pi++;
    const playing = t >= beats[0] && !phrases[pi].silent && t >= beats[phrases[pi].startBeat];
    const want = playing ? 0.45 + 0.75 * phrases[pi].intensity : 0.12;
    amp += (want - amp) * Math.min(1, dt * 3);
    const bd = (beats[bi + 1] ?? beats[bi] + 0.5) - beats[bi];
    const phase = t >= beats[0] ? Math.min(1, (t - beats[bi]) / bd) : (t * 0.8) % 1;
    const hit = 0.5 + 0.5 * Math.cos(2 * Math.PI * phase);   // 1 on the beat
    const alt = Math.cos(Math.PI * (bi + phase));             // alternates side each beat
    const dip = g.bounce * amp * hit;
    out.ltz += 14 * dip; out.rtz += 14 * dip;
    out.lsz -= 20 * dip; out.rsz -= 20 * dip;
    const sway = 0.03 * g.sway * amp * alt;
    out.sway += sway;
    out.lean -= 2.5 * g.sway * amp * alt;
    out.twist += 9 * g.twist * amp * alt;
    out.pitch += 4 * g.nod * amp * hit;
    // Breathing, most visible when the dance is quiet.
    const calm = Math.max(0, 0.7 - amp), br = Math.sin(t * 1.9);
    out.pitch += 1.6 * calm * br; out.lu += 3 * calm * br; out.ru += 3 * calm * br;

    // Travel, turning a little into the direction of the move.
    let p = rootAt(t, bi, pi);
    out.rx = p[0]; out.rz = p[1];
    p = rootAt(t + AHEAD, bi, pi);
    out.ax = p[0]; out.az = p[1];
    out.yaw += Math.max(-12, Math.min(12, (out.ax - out.rx) * 110));
    return out;
  };
}
