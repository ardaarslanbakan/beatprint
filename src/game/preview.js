// A small live stage for the home and song pages: dancers on a loop, no sound.
import { Stage3D } from './stage3d.js';
import { createAnimator } from '../choreo/animate.js';
import { generateLevel } from '../choreo/generate.js';

// A made-up song, for showing a routine before one is loaded.
export function madeUpSong({ bpm = 116, seed = 7, intensities = [0.55, 0.8, 0.95, 0.7] } = {}) {
  const bd = 60 / bpm, n = intensities.length * 16;
  return {
    bpm, seed, downbeat: 0, duration: n * bd + 1, mood: { energy: 0.7, bright: 0.6 },
    beats: Array.from({ length: n + 1 }, (_, i) => 0.5 + i * bd),
    phrases: intensities.map((v, i) => ({ startBeat: i * 16, endBeat: (i + 1) * 16, intensity: v, cluster: i, silent: false })),
  };
}

export class Preview {
  // Loops the part of the song between `from` and `to` (seconds).
  constructor(canvas, { theme, analysis, level, look = 0, quality = 'auto', palette = null, from = 0, to = null, rest = 0 }) {
    this.canvas = canvas; this.analysis = analysis; this.level = level;
    this.from = from; this.to = to ?? analysis.duration - 0.5;
    this.stage = new Stage3D(canvas, theme, analysis, { look, quality, palette });
    this.poseAt = createAnimator({ keyframes: level.keyframes, analysis, styleId: level.style, plan: level.plan });
    this.t = this.from + rest; this.last = null; this.bi = 0; this.pi = 0; this.on = true;
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  loop(now) {
    if (!this.on) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = this.last == null ? 0 : Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (document.hidden || !this.canvas.clientWidth) return;
    this.t += dt;
    if (this.t > this.to) { this.t = this.from; this.bi = this.pi = 0; }
    this.draw(this.t);
  }

  draw(t) {
    const { beats, phrases, downbeat } = this.analysis;
    while (this.bi + 1 < beats.length && beats[this.bi + 1] <= t) this.bi++;
    while (this.pi + 1 < phrases.length && beats[phrases[this.pi + 1].startBeat] <= t) this.pi++;
    const bd = (beats[this.bi + 1] ?? beats[this.bi] + 0.5) - beats[this.bi];
    const pulse = t >= beats[0] ? Math.exp(-5 * Math.min(1, (t - beats[this.bi]) / bd)) : 0;
    const ph = phrases[this.pi];
    this.stage.render({ t, pose: this.poseAt(t), pulse, intensity: ph.intensity, cluster: ph.cluster, phrase: this.pi, beat: this.bi - downbeat + 4, formation: this.level.plan?.sections?.[ph.cluster]?.formation ?? null });
  }

  // A single still frame, for people who prefer less motion.
  freeze() { this.on = false; cancelAnimationFrame(this.raf); for (let i = 0; i < 90; i++) this.draw(this.t += 1 / 60); }

  stop() {
    if (this.done) return;
    this.done = true; this.on = false; cancelAnimationFrame(this.raf); this.stage.dispose();
  }
}

export const demoLevel = (analysis, style = 'pop') => generateLevel(analysis, 'normal', style);
