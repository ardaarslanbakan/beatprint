// Sanity test: analyse the synthetic demo track and compare with ground truth.
import { analyze } from '../src/analysis/analyze.js';
import { makeDemoTrack, DEMO } from '../src/demo/synth.js';
import { generateLevel } from '../src/choreo/generate.js';
import { poseDirs, similarity } from '../src/game/score.js';
import { createAnimator } from '../src/choreo/animate.js';
import { solve } from '../src/game/figure.js';
import { pickStyle } from '../src/choreo/styles.js';
import { Footing } from '../src/game/footing.js';
import { parsePlan, buildBrief } from '../src/choreo/plan.js';
import { BODY } from '../src/game/figure.js';

let failed = 0;
const check = (name, ok, detail) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail}`); if (!ok) failed++; };

const mono = makeDemoTrack();
const t0 = Date.now();
const a = analyze(mono, DEMO.sampleRate);
console.log(`analysed ${a.duration.toFixed(1)}s in ${Date.now() - t0}ms`);

check('tempo', Math.abs(a.bpm - DEMO.bpm) < 1, `${a.bpm.toFixed(2)} vs ${DEMO.bpm}`);

const beat = 60 / DEMO.bpm;
const errs = a.beats.map((t) => { const k = Math.round((t - DEMO.offset) / beat); return t - (DEMO.offset + k * beat); });
const mean = errs.reduce((x, y) => x + y, 0) / errs.length;
const maxAbs = Math.max(...errs.map((e) => Math.abs(e - mean)));
check('beat phase', Math.abs(mean) < 0.02, `mean offset ${(mean * 1000).toFixed(1)}ms`);
check('beat jitter', maxAbs < 0.03, `max deviation ${(maxAbs * 1000).toFixed(1)}ms`);

const firstDown = a.beats[a.downbeat];
const barPos = (((firstDown - DEMO.offset) / beat) % 4 + 4) % 4;
check('downbeat', Math.min(barPos, 4 - barPos) < 0.3, `bar position ${barPos.toFixed(2)}`);

console.log('phrases:', a.phrases.map((p) => `${p.cluster}:${p.intensity.toFixed(2)}`).join('  '));
const chorus = a.phrases[3], intro = a.phrases[0];
check('intensity', chorus.intensity > intro.intensity + 0.3, `chorus ${chorus.intensity.toFixed(2)} vs intro ${intro.intensity.toFixed(2)}`);
check('repeat sections share cluster', a.phrases[3].cluster === a.phrases[6].cluster, `${a.phrases[3].cluster} / ${a.phrases[6].cluster}`);

console.log('mood', a.mood);
for (const [diff, style] of [['easy', 'pop'], ['normal', 'hiphop'], ['hard', 'latin'], ['normal', 'flow'], ['normal', 'electro'], ['hard', 'rock'], ['normal', 'disco']]) {
  const level = generateLevel(a, diff, style);
  const anim = createAnimator({ keyframes: level.keyframes, analysis: a, styleId: style });
  let bad = 0;
  for (let t = -3; t < a.duration; t += 1 / 30) { const p = anim(t); for (const k in p) if (!Number.isFinite(p[k])) bad++; const J = solve(p); if (!J.hand.flat().every(Number.isFinite)) bad++; }
  check(`animation ${style}`, bad === 0, `${level.keyframes.length} keyframes`);
  const gaps = level.targets.slice(1).map((t, i) => t.t - level.targets[i].t);
  check(`level ${diff} ${style}`, level.targets.length > 10 && Math.min(...gaps) > 0.3, `${level.targets.length} moves, min gap ${Math.min(...gaps).toFixed(2)}s`);
  const self = level.targets.every((t) => similarity(t.pose, poseDirs(t.pose)) > 0.999);
  check(`self-similarity ${style}`, self, '');
}
// Feet: legs keep their length, a planted foot never slides, and the dancer steps.
for (const style of ['pop', 'latin', 'hiphop', 'electro']) {
  const level = generateLevel(a, 'normal', style);
  const anim = createAnimator({ keyframes: level.keyframes, analysis: a, styleId: style });
  const foot = new Footing();
  let bad = 0, slide = 0, steps = 0, travel = 0;
  const prev = [null, null], was = [false, false];
  for (let t = -1; t < a.duration; t += 1 / 60) {
    const p = anim(t), J = solve(p);
    foot.apply(J, p.rx, p.rz, p.ax, p.az, t === -1 ? 0 : 1 / 60);
    travel = Math.max(travel, Math.abs(p.rx), Math.abs(p.rz));
    for (const i of [0, 1]) {
      const f = foot.f[i], h = J.hip[i], k = J.knee[i], an = J.ankle[i];
      const d = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]);
      if (![...h, ...k, ...an].every(Number.isFinite)) bad++;
      if (f.w > 0.99 && (Math.abs(d(h, k) - BODY.thigh) > 0.01 || Math.abs(d(k, an) - BODY.shin) > 0.01)) bad++;
      const w = [an[0] + p.rx, an[2] + p.rz];
      const still = f.down && !f.step && f.w > 0.99;
      if (still && was[i] && prev[i]) slide = Math.max(slide, Math.hypot(w[0] - prev[i][0], w[1] - prev[i][1]));
      if (f.step && f.u === 0) steps++;
      prev[i] = w; was[i] = still;
    }
  }
  check(`footwork ${style}`, bad === 0 && slide < 0.012 && steps > 20, `${steps} steps, max slide ${(slide * 180).toFixed(1)}cm/frame, travel ${(travel * 180).toFixed(0)}cm`);
}
// Choreography plans: gestures land in the routine, bad names are dropped, the result still animates.
{
  const scenes = { disco: 'Dance floor', city: 'Rooftop' };
  const text = 'Here you go:\n```json\n' + JSON.stringify({ scene: 'city', look: 2, style: 'latin', sections: { A: { travel: 'box', formation: 'line' }, Z: { travel: 'box' } },
    hooks: [{ section: 'B', beat: 0, gesture: 'heart' }, { section: 'B', beat: 8, gesture: 'nope' }], cues: [{ t: 12.3, gesture: 'point_up' }, { t: 30.1, gesture: 'spin' }, { t: 9999, gesture: 'wave' }], why: 'test' }) + '\n```';
  const plan = parsePlan(text, a, scenes);
  check('plan parsing', plan.scene === 'city' && plan.style === 'latin' && plan.cues.length === 2 && plan.hooks.length === 1 && Object.keys(plan.sections).length === 1, JSON.stringify(plan.sections));
  const level = generateLevel(a, 'normal', 'latin', plan);
  const cued = level.targets.filter((t) => t.cue);
  const gaps = level.targets.slice(1).map((t, i) => t.t - level.targets[i].t);
  const near = cued.some((t) => t.cue === 'point_up' && Math.abs(t.t - 12.3) < 0.6);
  check('plan gestures', cued.length >= 3 && near && Math.min(...gaps) > 0.3 && cued.some((t) => t.spin), `${cued.length} gesture moves, min gap ${Math.min(...gaps).toFixed(2)}s`);
  const anim = createAnimator({ keyframes: level.keyframes, analysis: a, styleId: 'latin', plan });
  let bad = 0;
  for (let t = -3; t < a.duration; t += 1 / 30) { const p = anim(t); for (const k in p) if (!Number.isFinite(p[k])) bad++; }
  check('plan animation', bad === 0 && level.keyframes.every((k, i) => !i || k.t >= level.keyframes[i - 1].t), '');
  check('brief', buildBrief({ name: 'Demo', analysis: a, lines: [{ t: 3, text: 'la la' }], scenes }).includes('SECTIONS'), '');
}
console.log('styles:', ['disco','city','fire','love','beach','space','snow','forest'].map((t) => `${t}→${pickStyle(a, t)}`).join(' '));
const l1 = generateLevel(a, 'normal'), l2 = generateLevel(a, 'normal');
check('deterministic', JSON.stringify(l1.targets) === JSON.stringify(l2.targets), '');

process.exit(failed ? 1 : 0);
