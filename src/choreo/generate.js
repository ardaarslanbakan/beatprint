// Turns a song analysis into a dance level: a list of timed target poses in
// the chosen dance style. Repeated sections of the song (same cluster) get the
// same choreography.
import { pose, REST, mirrorPose, poseDistance } from '../game/figure.js';
import { STYLES, BASE_ARMS, BASE_LEGS, BASE_LEANS, GESTURES } from './styles.js';

const MIN_GAP = { easy: 0.95, normal: 0.6, hard: 0.42 };
const TIER_SHIFT = { easy: -0.7, normal: 0, hard: 0.8 };

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, a) => a[Math.floor(r() * a.length)];
const pool = (table, tier) => table.slice(0, tier + 1).flat();

function makePose(r, tier, style) {
  // Lean on the style's signature shapes, mixed with shapes any style can use.
  const arms = style.arms.length && r() < 0.55 ? pick(r, style.arms) : pick(r, r() < 0.6 ? BASE_ARMS[tier] : pool(BASE_ARMS, tier));
  const legs = style.legs.length && r() < 0.45 ? pick(r, style.legs) : pick(r, r() < 0.5 ? BASE_LEGS[tier] : pool(BASE_LEGS, tier));
  let p = pose({ ...arms, ...legs, lean: pick(r, BASE_LEANS[tier]) });
  if (r() < 0.5) p = mirrorPose(p);
  return p;
}

function distinctPose(r, tier, style, avoid) {
  let p = makePose(r, tier, style);
  for (let i = 0; i < 12 && avoid.some((q) => poseDistance(p, q) < 35); i++) p = makePose(r, tier, style);
  return p;
}

function makeMotif(r, tier, style) {
  if (style.combos?.length && r() < 0.4) {
    const c = pick(r, style.combos).map((q) => pose(q));
    return r() < 0.5 ? c.map(mirrorPose) : c;
  }
  const a = distinctPose(r, tier, style, []);
  const type = r();
  const am = mirrorPose(a);
  if (type < 0.3 && poseDistance(a, am) >= 35) return [a, am, a, am];
  const b = distinctPose(r, tier, style, [a]);
  if (type < 0.65) return [a, b, a, b];
  const c = distinctPose(r, tier, style, [a, b]);
  return [a, b, a, c];
}

// A 16-beat pattern: [{ beat, pose, gold, spin, fill }]
function makePattern(r, step, tier, intensity, style, beatDur) {
  const slots = 16 / step;
  const m1 = makeMotif(r, tier, style);
  const m2 = r() < 0.5 ? m1.map(mirrorPose) : makeMotif(r, tier, style);
  const out = [];
  for (let i = 0; i < slots; i++) {
    const motif = slots > 4 && i >= slots / 2 ? m2 : m1;
    out.push({ beat: i * step, pose: motif[i % 4], gold: false, spin: 0, fill: null });
  }
  for (let i = 1; i < out.length; i++) {
    if (poseDistance(out[i].pose, out[i - 1].pose) < 20) out[i].pose = distinctPose(r, tier, style, [out[i - 1].pose, out[(i + 1) % out.length].pose]);
  }
  const roomy = step >= 2 && step * beatDur >= 0.9;
  for (const slot of out) {
    // Unscored in-between move so the dancer keeps dancing through long gaps.
    if (roomy && r() < 0.75) {
      const f = pick(r, style.fills);
      slot.fill = pose({ ...slot.pose, ...f, lean: -slot.pose.lean * 0.5 });
    }
  }
  if (intensity > 0.6) out[out.length - 1].gold = true;
  if (step * beatDur >= 0.8 && intensity > 0.4 && r() < style.spin) out[out.length - 1].spin = r() < 0.5 ? 1 : -1;
  return out;
}

// Puts the plan's gestures into the routine: each lands on the move nearest its
// beat, keeping that move's legs, or becomes a new move where there is room.
function applyCues(targets, keyframes, plan, analysis, minGap) {
  const { beats, phrases } = analysis;
  const cues = plan.cues.map((c) => ({ ...c }));
  for (const h of plan.hooks) for (const ph of phrases) {
    if (ph.cluster === h.cluster && ph.startBeat + h.beat < ph.endBeat) cues.push({ t: beats[ph.startBeat + h.beat], gesture: h.gesture, hook: true });
  }
  const beatDur = 60 / analysis.bpm;
  let bi = 0;
  cues.sort((a, b) => a.t - b.t);
  for (const cue of cues) {
    while (bi + 1 < beats.length && Math.abs(beats[bi + 1] - cue.t) <= Math.abs(beats[bi] - cue.t)) bi++;
    const bt = beats[bi];
    let i = targets.findIndex((t) => t.t >= bt - 1e-3);
    if (i < 0) i = targets.length;
    const after = targets[i], before = targets[i - 1];
    let tg = null;
    if (after && after.t - bt < 0.6 * beatDur) tg = after;
    else if (before && bt - before.t < 0.6 * beatDur) tg = before;
    else if ((!before || bt - before.t >= minGap) && (!after || after.t - bt >= minGap)) {
      const ph = phrases.find((p) => bi >= p.startBeat && bi < p.endBeat);
      if (!ph || ph.silent) continue;
      tg = { t: bt, pose: pose({ ...(before?.pose || REST) }), gold: false, spin: 0, cluster: ph.cluster };
      targets.splice(i, 0, tg);
      let k = keyframes.findIndex((f) => f.t >= bt - 1e-3);
      if (k < 0) k = keyframes.length;
      if (keyframes[k]?.fill && keyframes[k].t - bt < 1e-3) keyframes.splice(k, 1, tg); else keyframes.splice(k, 0, tg);
    }
    // No room for a move of its own: borrow the nearest one, if it is within a beat.
    if (!tg) tg = [after, before].find((q) => q && !q.cue && Math.abs(q.t - bt) < 1.05 * beatDur) || null;
    if (!tg || tg.cue) continue;
    const { spin, seq, step, ...shape } = GESTURES[cue.gesture];
    const legs = tg.pose;
    let p = pose({ ...legs, lean: 0, ...shape });
    const prev = targets[targets.indexOf(tg) - 1];
    const flip = prev && poseDistance(prev.pose, p) < 12;
    if (flip) p = mirrorPose(p);
    tg.pose = p; tg.cue = cue.gesture;
    if (spin) tg.spin = 1;
    if (!seq) continue;
    // A short move: the follow-up shapes play out over the next beats, taking
    // the place of ordinary moves there but stopping short of gold or cued ones.
    const tAt = (x) => { const n = Math.min(beats.length - 1, Math.floor(x)); return beats[n] + (x - n) * ((beats[n + 1] ?? beats[n] + beatDur) - beats[n]); };
    const tb = beats.findIndex((b) => b >= tg.t - 1e-3);
    const ph = phrases.find((q) => tb >= q.startBeat && tb < q.endBeat);
    const j = targets.indexOf(tg);
    let stop = ph ? tAt(ph.endBeat) : tg.t;
    for (let k = j + 1; k < targets.length && targets[k].t < stop; k++) if (targets[k].gold || targets[k].cue) { stop = targets[k].t; break; }
    const added = [];
    seq.forEach((sh, n) => {
      const t = tAt(tb + (n + 1) * step);
      if (t > stop - 0.45 * beatDur) return;
      const q = pose({ ...legs, lean: 0, ...sh });
      added.push({ t, pose: flip ? mirrorPose(q) : q, fill: true });
    });
    if (!added.length) continue;
    const end = added[added.length - 1].t + 0.3 * beatDur;
    while (targets[j + 1] && targets[j + 1].t <= end) keyframes.splice(keyframes.indexOf(targets.splice(j + 1, 1)[0]), 1);
    let k = keyframes.indexOf(tg) + 1;
    while (keyframes[k] && keyframes[k].fill && keyframes[k].t <= end) keyframes.splice(k, 1);
    keyframes.splice(k, 0, ...added);
    tg.long = true;
  }
}

export function generateLevel(analysis, difficulty = 'normal', styleId = 'pop', plan = null) {
  const { beats, phrases, bpm, seed } = analysis;
  const style = STYLES[styleId] || STYLES.pop;
  const beatDur = 60 / bpm;
  const patterns = new Map();
  const targets = [];
  const keyframes = [];
  let resting = true;
  let styleSalt = 0;
  for (const ch of styleId) styleSalt = (styleSalt * 31 + ch.charCodeAt(0)) >>> 0;

  for (const ph of phrases) {
    const startT = beats[ph.startBeat];
    if (ph.silent) {
      if (!resting) keyframes.push({ t: startT + beatDur, pose: REST });
      resting = true;
      continue;
    }
    const minGap = MIN_GAP[difficulty] * (1.3 - 0.55 * ph.intensity);
    let step = 1;
    while (step < 4 && step * beatDur < minGap) step *= 2;
    const tier = Math.max(0, Math.min(2, Math.round(ph.intensity * 2 + TIER_SHIFT[difficulty])));
    const key = `${ph.cluster}:${step}:${tier}`;
    if (!patterns.has(key)) {
      const r = rng((seed ^ styleSalt ^ Math.imul(ph.cluster + 1, 0x9e3779b1) ^ (step * 131 + tier * 17)) >>> 0);
      patterns.set(key, makePattern(r, step, tier, ph.intensity, style, beatDur));
    }
    for (const slot of patterns.get(key)) {
      const bi = ph.startBeat + slot.beat;
      if (bi >= ph.endBeat) break;
      const prev = targets[targets.length - 1];
      let p = slot.pose;
      if (prev && poseDistance(prev.pose, p) < 20) p = mirrorPose(p);
      if (prev && poseDistance(prev.pose, p) < 20) continue;
      const target = { t: beats[bi], pose: p, gold: slot.gold, spin: slot.spin, cluster: ph.cluster };
      targets.push(target);
      keyframes.push(target);
      const fb = bi + step / 2;
      if (slot.fill && fb < ph.endBeat && Number.isInteger(fb)) keyframes.push({ t: beats[fb], pose: slot.fill, fill: true });
    }
    resting = false;
  }
  if (plan) applyCues(targets, keyframes, plan, analysis, MIN_GAP[difficulty] * 0.8);
  // Drop anything in the first second so the player has time to get ready.
  while (targets.length && targets[0].t < 1) keyframes.splice(keyframes.indexOf(targets.shift()), 1);
  while (keyframes.length && keyframes[0].fill) keyframes.shift();
  const last = targets[targets.length - 1];
  if (last) {
    while (keyframes[keyframes.length - 1] !== last) keyframes.pop();
    keyframes.push({ t: last.t + beatDur * 2, pose: REST });
  }
  return { targets, keyframes, difficulty, style: styleId, plan };
}
