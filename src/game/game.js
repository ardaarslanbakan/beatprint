// The play screen: audio clock, dancer animation, move lane, and scoring.
import { drawFigure, HAND_L, HAND_R } from './figure.js';
import { createAnimator } from '../choreo/animate.js';
import { landmarkDirs, similarity, gradeFor, starsFor, GRADES } from './score.js';
import { Stage3D } from './stage3d.js';

const LEAD = 3.4;            // seconds of count-in before the song starts
const LOOKAHEAD = 4;         // seconds of upcoming moves shown in the lane
const CAM_LATENCY = 0.09;    // camera + pose-model delay
const WINDOW = [-0.18, 0.3]; // when a pose counts, relative to its beat
const JUDGE_AFTER = 0.42;

const INK = '#16130F', PAPER = '#F4EFE6';
export const PALETTES = [
  { bg: '#16130F', sun: '#FF5A3C', fig: PAPER },
  { bg: '#FF5A3C', sun: '#F4EFE6', fig: INK },
  { bg: '#2B3A8C', sun: '#FF8FB1', fig: PAPER },
  { bg: '#F4EFE6', sun: '#FF5A3C', fig: INK },
  { bg: '#1F6F4A', sun: '#F4EFE6', fig: INK },
  { bg: '#5B2A5E', sun: '#FF5A3C', fig: PAPER },
];
const GRADE_COLORS = { Flawless: '#FFC531', Solid: '#19C2B0', Close: PAPER, Missed: '#8A8378' };
const COMBO_CALLS = { 10: 'On a roll', 25: 'Unstoppable', 50: 'Legendary' };
const FONT = '"Avenir Next Condensed", "Arial Narrow", "Helvetica Neue", sans-serif';

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const x = hex(a), y = hex(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`; };

export class Game {
  // `auto` (0..1) scores the song with made-up accuracy instead of a camera, to try the game without one.
  constructor({ canvas, canvas3d, theme, look = 0, quality = 'auto', palette = null, camCanvas, ctx: audioCtx, buffer, analysis, level, camera, auto = null, onHud, onEnd }) {
    Object.assign(this, { canvas, canvas3d, camCanvas, audioCtx, buffer, analysis, level, camera, auto, onHud, onEnd });
    this.scored = !!camera || auto != null;
    this.stage = new Stage3D(canvas3d, theme, analysis, { look, quality, palette });
    this.poseAt = createAnimator({ keyframes: level.keyframes, analysis, styleId: level.style, plan: level.plan, lead: -LEAD });
    this.g = canvas.getContext('2d');
    this.targets = level.targets.map((t) => ({ ...t, grade: null }));
    this.keyframes = level.keyframes;
    this.samples = [];
    this.score = 0;
    this.base = 0;          // points before the combo bonus; accuracy and stars come from this
    this.stars = 0;
    this.match = 0;
    this.sections = [];     // [cluster, earned, possible] per phrase
    this.hitFlash = null;
    this.callout = null;
    this.maxScore = this.targets.reduce((s, t) => s + (t.gold ? 200 : 100), 0);
    this.streak = 0;
    this.bestStreak = 0;
    this.counts = Object.fromEntries(GRADES.map((g) => [g.name, 0]));
    this.judged = 0;
    this.kf = 0;
    this.bi = 0;
    this.pi = 0;
    this.feedback = null;
    this.bodySeen = 0;
    this.ended = false;
    this.frame = this.frame.bind(this);
  }

  async start() {
    await this.audioCtx.resume();
    this.source = this.audioCtx.createBufferSource();
    this.source.buffer = this.buffer;
    this.source.connect(this.audioCtx.destination);
    // ?at=30 in the address starts 30 seconds into the song (for checking scenes).
    const at = Math.max(0, Math.min(this.buffer.duration - 5, Number(new URLSearchParams(location.search).get('at')) || 0));
    this.t0 = this.audioCtx.currentTime + (at ? 0.3 - at : LEAD);
    this.source.start(Math.max(this.t0, this.audioCtx.currentTime), at);
    this.raf = requestAnimationFrame(this.frame);
  }

  get time() { return this.audioCtx.currentTime - this.t0; }
  get paused() { return this.audioCtx.state === 'suspended'; }
  pause() { if (!this.ended) return this.audioCtx.suspend(); }
  resume() { if (!this.ended) return this.audioCtx.resume(); }

  stop() {
    this.ended = true;
    cancelAnimationFrame(this.raf);
    try { this.source?.stop(); } catch { /* already stopped */ }
    this.source?.disconnect();
    this.stage.dispose();
  }

  finish() {
    if (this.ended) return;
    this.stop();
    this.onEnd({
      scored: this.scored,
      score: Math.round(this.score),
      percent: this.maxScore ? (100 * this.base) / this.maxScore : 0,
      stars: this.stars,
      sections: this.sections,
      counts: this.counts,
      bestStreak: this.bestStreak,
      moves: this.targets.length,
    });
  }

  frame() {
    if (this.ended) return;
    this.raf = requestAnimationFrame(this.frame);
    const t = this.time;
    if (!this.paused) {
      this.track(t);
      this.judge(t);
    }
    this.draw(t);
    if (t > this.analysis.duration + 0.4) this.finish();
  }

  // --- Camera ---------------------------------------------------------------
  track(t) {
    if (!this.camera) return;
    const lm = this.camera.detect();
    if (lm === undefined) return;
    const c = this.camCanvas, g = c.getContext('2d'), v = this.camera.video;
    if (c.width !== v.videoWidth && v.videoWidth) { c.width = v.videoWidth; c.height = v.videoHeight; }
    g.save();
    g.translate(c.width, 0); g.scale(-1, 1);
    g.drawImage(v, 0, 0, c.width, c.height);
    g.restore();
    if (!lm) { this.bodySeen = Math.max(0, this.bodySeen - 1); return; }
    this.bodySeen = Math.min(20, this.bodySeen + 2);
    const dirs = landmarkDirs(lm, this.camera.aspect);
    this.samples.push({ t: t - CAM_LATENCY, dirs });
    // How close you are to the move that is coming up, shown live under the camera picture.
    const next = this.targets[this.judged];
    const live = next && next.t - t < 1.2 ? similarity(next.pose, dirs) ?? 0 : 0;
    this.match += (live - this.match) * 0.35;
    while (this.samples.length && this.samples[0].t < t - 2) this.samples.shift();

    // Skeleton overlay, hands coloured to match the dancer's.
    const P = (i) => [(1 - lm[i].x) * c.width, lm[i].y * c.height];
    g.lineCap = 'round'; g.lineWidth = c.width * 0.014; g.strokeStyle = PAPER;
    for (const [a, b] of [[11, 13], [13, 15], [12, 14], [14, 16], [11, 12], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]]) {
      g.beginPath(); g.moveTo(...P(a)); g.lineTo(...P(b)); g.stroke();
    }
    for (const [i, col] of [[15, HAND_L], [16, HAND_R]]) {
      g.beginPath(); g.arc(...P(i), c.width * 0.028, 0, Math.PI * 2);
      g.fillStyle = col; g.fill(); g.lineWidth = 2; g.strokeStyle = INK; g.stroke();
    }
  }

  // --- Scoring --------------------------------------------------------------
  // Keeping a run going is worth up to half as much again.
  get bonus() { return 1 + 0.1 * Math.min(5, Math.floor(this.streak / 5)); }

  judge(t) {
    while (this.judged < this.targets.length && t > this.targets[this.judged].t + JUDGE_AFTER) {
      const target = this.targets[this.judged++];
      if (!this.scored) { target.grade = 'passed'; continue; }
      let best = this.auto != null ? this.auto + (Math.random() - 0.5) * 0.34 : null;
      for (const s of this.samples) {
        const d = s.t - target.t;
        if (d < WINDOW[0] || d > WINDOW[1]) continue;
        const sim = similarity(target.pose, s.dirs);
        if (sim != null && (best == null || sim > best)) best = sim;
      }
      const grade = gradeFor(best);
      target.grade = grade.name;
      this.counts[grade.name]++;
      const worth = target.gold ? 200 : 100, pts = worth * grade.factor;
      this.streak = grade.factor > 0 ? this.streak + 1 : 0;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      this.base += pts;
      this.score += pts * this.bonus;
      let sec = this.sections[this.sections.length - 1];
      if (!sec || sec.phrase !== this.pi) this.sections.push(sec = { phrase: this.pi, cluster: target.cluster, got: 0, of: 0 });
      sec.got += pts; sec.of += worth;
      const color = GRADE_COLORS[grade.name];
      this.feedback = { text: grade.name + (target.gold && grade.factor > 0 ? ' ×2' : ''), at: t, color, streak: this.streak };
      this.hitFlash = { at: t, color };
      if (grade.factor > 0) this.stage.hit(target.gold ? '#FFC531' : color, (target.gold ? 1 : 0.55) * (0.5 + 0.5 * grade.factor));
      const stars = starsFor((100 * this.base) / this.maxScore);
      if (stars > this.stars) { this.stars = stars; this.callout = { text: `${'★'.repeat(stars)}`, at: t, color: '#FFC531' }; }
      else if (COMBO_CALLS[this.streak]) this.callout = { text: COMBO_CALLS[this.streak], at: t, color: PAPER };
    }
    this.onHud({
      score: Math.round(this.score),
      streak: this.streak,
      bonus: this.bonus,
      stars: this.stars,
      match: this.match,
      scored: this.scored,
      progress: Math.max(0, Math.min(1, t / this.analysis.duration)),
      bodyVisible: !this.camera || this.bodySeen > 4,
    });
  }

  // --- Drawing --------------------------------------------------------------
  draw(t) {
    const { canvas, g } = this;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Beat pulse and current section colours.
    const beats = this.analysis.beats;
    while (this.bi + 1 < beats.length && beats[this.bi + 1] <= t) this.bi++;
    const bd = (beats[this.bi + 1] ?? beats[this.bi] + 0.5) - beats[this.bi];
    const phase = t >= beats[0] ? Math.min(1, (t - beats[this.bi]) / bd) : 1;
    const pulse = Math.exp(-5 * phase);
    const phrases = this.analysis.phrases;
    while (this.pi + 1 < phrases.length && beats[phrases[this.pi + 1].startBeat] <= t) this.pi++;
    const ph = phrases[this.pi];
    const started = t >= beats[ph.startBeat];
    const intensity = started ? ph.intensity : 0.3;

    const laneH = Math.max(96, Math.min(150, H * 0.2));
    const stageH = H - laneH;
    const cx = W / 2;
    if (this.laneH !== laneH) { this.laneH = laneH; this.canvas3d.style.height = `${stageH}px`; }

    g.clearRect(0, 0, W, H);
    // The dancer turns gold just before a double-points move.
    const nx = this.targets[this.judged];
    const gold = nx?.gold ? Math.max(0, Math.min(1, 1 - (nx.t - t - 0.2) / 1.3)) : 0;
    this.stage.render({ t, pose: this.poseAt(t), pulse, intensity, gold, formation: started ? this.level.plan?.sections?.[ph.cluster]?.formation : null, cluster: started ? ph.cluster : -1, phrase: this.pi, beat: t >= beats[0] ? this.bi - this.analysis.downbeat + 4 : -1 });

    this.drawLane(g, t, W, H, laneH, pulse);

    // Count-in.
    if (t < 0) {
      const n = Math.ceil(-t);
      if (n <= 3) {
        const f = -t - (n - 1);
        g.fillStyle = PAPER; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = `800 ${Math.round(stageH * 0.34 * (0.8 + 0.2 * f))}px ${FONT}`;
        g.lineWidth = 10; g.strokeStyle = INK; g.lineJoin = 'round';
        g.strokeText(String(n), cx, stageH * 0.42); g.fillText(String(n), cx, stageH * 0.42);
      }
    }

    // Grade pop.
    if (this.feedback && t - this.feedback.at < 0.7) {
      const a = (t - this.feedback.at) / 0.7;
      const size = Math.round(Math.min(W * 0.09, 72) * (1 + 0.25 * Math.exp(-a * 9)));
      g.globalAlpha = 1 - a * a;
      g.font = `800 ${size}px ${FONT}`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 8; g.lineJoin = 'round'; g.strokeStyle = INK;
      const y = stageH * 0.14 - a * 14;
      g.strokeText(this.feedback.text, cx, y);
      g.fillStyle = this.feedback.color; g.fillText(this.feedback.text, cx, y);
      if (this.feedback.streak >= 3) {
        g.font = `800 ${Math.round(size * 0.42)}px ${FONT}`; g.lineWidth = 6;
        g.strokeText(`${this.feedback.streak} in a row`, cx, y + size * 0.72);
        g.fillStyle = PAPER; g.fillText(`${this.feedback.streak} in a row`, cx, y + size * 0.72);
      }
      g.globalAlpha = 1;
    }

    // Stars earned and streak milestones.
    if (this.callout && t - this.callout.at < 1.4) {
      const a = (t - this.callout.at) / 1.4;
      const size = Math.round(Math.min(W * 0.075, 60) * (1 + 0.5 * Math.exp(-a * 12)));
      g.globalAlpha = Math.min(1, 3 * (1 - a));
      g.font = `800 ${size}px ${FONT}`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 8; g.lineJoin = 'round'; g.strokeStyle = INK;
      // Beside the dancer when the window is wide, above them when it isn't.
      const wide = W > stageH * 1.5, x = wide ? W * 0.8 : cx, y = stageH * (wide ? 0.24 : 0.3);
      g.strokeText(this.callout.text, x, y);
      g.fillStyle = this.callout.color; g.fillText(this.callout.text, x, y);
      g.globalAlpha = 1;
    }
  }

  drawLane(g, t, W, H, laneH, pulse) {
    const y0 = H - laneH;
    g.fillStyle = INK;
    g.fillRect(0, y0, W, laneH);
    const tile = laneH * 0.78;
    const hitX = Math.max(tile * 0.8, W * 0.16);
    const speed = (W - hitX) / LOOKAHEAD;
    const cy = y0 + laneH / 2;

    // Hit frame.
    const fl = this.hitFlash && t - this.hitFlash.at < 0.35 ? 1 - (t - this.hitFlash.at) / 0.35 : 0;
    g.lineWidth = 4 + 3 * pulse + 6 * fl;
    g.strokeStyle = fl > 0 ? this.hitFlash.color : PAPER;
    const hs = tile + 12 + 14 * fl;
    g.strokeRect(hitX - hs / 2, cy - hs / 2, hs, hs);

    for (let i = Math.max(0, this.judged - 3); i < this.targets.length; i++) {
      const tg = this.targets[i];
      const dt = tg.t - t;
      if (dt > LOOKAHEAD + 0.5) break;
      const x = hitX + dt * speed;
      if (x < -tile) continue;
      let alpha = 1;
      if (dt < 0) alpha = Math.max(0, 1 + dt / 0.6);
      if (alpha <= 0) continue;
      const fill = tg.grade && tg.grade !== 'passed' ? GRADE_COLORS[tg.grade] : tg.gold ? '#FFC531' : PAPER;
      // Tiles swell as they reach the frame.
      const k = 1 + 0.14 * Math.max(0, 1 - Math.abs(dt) / 0.3);
      g.save();
      g.translate(x, cy); g.scale(k, k); g.translate(-x, -cy);
      g.fillStyle = fill;
      g.fillRect(x - tile / 2, cy - tile / 2, tile, tile);
      drawFigure(g, tg.pose, x, cy + tile * 0.43, tile * 0.77, { color: INK, outline: fill });
      if (tg.gold) {
        g.fillStyle = INK; g.font = `800 ${Math.round(tile * 0.2)}px ${FONT}`;
        g.textAlign = 'right'; g.textBaseline = 'top';
        g.fillText('×2', x + tile / 2 - 5, cy - tile / 2 + 4);
      }
      if (tg.cue) { g.fillStyle = '#19C2B0'; g.fillRect(x - tile / 2, cy + tile / 2 - 6, tile, 6); }
      if (alpha < 1) { g.globalAlpha = 1 - alpha; g.fillStyle = INK; g.fillRect(x - tile / 2 - 1, cy - tile / 2 - 1, tile + 2, tile + 2); g.globalAlpha = 1; }
      g.restore();
    }
  }
}
