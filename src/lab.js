// Development page (lab.html, not part of the build): freeze any scene, move or moment.
//   ?scene=disco&look=0&I=0.9&t=12      a moment of a made-up routine
//   ?scene=city&gesture=kick&close=1    one gesture, close up
//   ?bench=1                            average milliseconds per frame, in the title
import { Stage3D } from './game/stage3d.js';
import { createAnimator } from './choreo/animate.js';
import { madeUpSong, demoLevel } from './game/preview.js';
import { GESTURES } from './choreo/styles.js';
import { pose } from './game/figure.js';

const q = new URLSearchParams(location.search), num = (k, d) => (q.has(k) ? Number(q.get(k)) : d);
const I = num('I', 0.9), end = num('t', 12), gesture = GESTURES[q.get('gesture')];
const analysis = madeUpSong({ seed: num('seed', 7), intensities: [I, I, I, I, I, I] });
const level = demoLevel(analysis, q.get('style') || 'pop');
const stage = new Stage3D(document.getElementById('c'), q.get('scene') || 'city', analysis, { look: num('look', 0), palette: q.has('pal') ? num('pal', 0) : null, quality: q.get('quality') || 'high' });
const poseAt = createAnimator({ keyframes: gesture ? [{ t: end + num('off', 0), pose: pose(gesture) }] : level.keyframes, analysis, styleId: level.style });
let bi = 0;
const frame = (t) => {
  const b = analysis.beats; while (bi + 1 < b.length && b[bi + 1] <= t) bi++;
  const pi = Math.min(5, Math.floor(bi / 16));
  if (q.has('close')) stage.cameraHook = (c) => { const h = num('h', 1.05), d = num('close', 1) * 2.2, a = num('a', 0.3); c.position.set(Math.sin(a) * d, h + 0.15, Math.cos(a) * d); c.lookAt(0, h, 0); };
  stage.render({ t, pose: poseAt(t), pulse: Math.exp(-5 * (t - b[bi]) / 0.517), intensity: I, cluster: q.has('cluster') ? num('cluster', 0) : pi, phrase: pi, beat: bi, gold: num('gold', 0) });
};
const dt = 1 / 60;
for (let t = Math.max(0, end - 3); t < end; t += dt) frame(t);
document.title = 'ready';
if (q.has('bench')) {
  const gl = stage.renderer.getContext(), px = new Uint8Array(4), t0 = performance.now();
  for (let i = 0; i < 120; i++) { frame(end + i * dt); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
  document.title = `${((performance.now() - t0) / 120).toFixed(1)} ms/frame, ${stage.renderer.info.memory.geometries} geometries`;
}
if (q.has('play')) { const s = performance.now(); const go = () => { requestAnimationFrame(go); frame(end + (performance.now() - s) / 1000); }; go(); }
window.stage = stage; window.frame = frame;
