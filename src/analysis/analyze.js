// Song analysis: tempo, beat grid, downbeats, and phrase-level structure.
// Pure function (no DOM / Web Audio) so it runs in a worker and in Node tests.
import { FFT } from './fft.js';

const N = 1024;
const HOP = 256;
const BANDS = [0, 100, 200, 400, 800, 1600, 3200, 6400, 1e9];
const NB = BANDS.length - 1;
const BEATS_PER_PHRASE = 16;
// Measured on a synthetic click track: onset flux peaks slightly before the hit.
const BEAT_TIME_OFFSET = 0;

export function analyze(input, sampleRate, onProgress = () => {}) {
  const factor = Math.max(1, Math.round(sampleRate / 22050));
  const sr = sampleRate / factor;
  const len = Math.floor(input.length / factor);
  let x = input;
  if (factor > 1) {
    x = new Float32Array(len);
    for (let i = 0, j = 0; i < len; i++) {
      let s = 0;
      for (let k = 0; k < factor; k++) s += input[j++];
      x[i] = s / factor;
    }
  }
  const duration = input.length / sampleRate;
  const fps = sr / HOP;
  const nFrames = Math.floor(len / HOP) + 1;
  if (duration < 8) throw new Error('That track is too short. Pick something at least 8 seconds long.');

  // --- STFT features -------------------------------------------------------
  const fft = new FFT(N);
  const half = N / 2;
  const win = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
  const binBand = new Uint8Array(half);
  let lowBins = 1;
  for (let k = 0; k < half; k++) {
    const hz = (k * sr) / N;
    let b = 0;
    while (hz >= BANDS[b + 1]) b++;
    binBand[k] = b;
    if (hz < 160) lowBins = k + 1;
  }
  const re = new Float32Array(N), im = new Float32Array(N);
  let prev = new Float32Array(half), cur = new Float32Array(half);
  const flux = new Float32Array(nFrames);
  const lowFlux = new Float32Array(nFrames);
  const power = new Float32Array(nFrames);
  const bands = new Float32Array(nFrames * NB);
  const gain = 100 / (N / 4);

  for (let t = 0; t < nFrames; t++) {
    const start = t * HOP - half;
    let p = 0;
    for (let i = 0; i < N; i++) {
      const idx = start + i;
      const v = idx >= 0 && idx < len ? x[idx] : 0;
      p += v * v;
      re[i] = v * win[i];
      im[i] = 0;
    }
    power[t] = p / N;
    fft.transform(re, im);
    let f = 0, lf = 0;
    for (let k = 0; k < half; k++) {
      const m2 = re[k] * re[k] + im[k] * im[k];
      bands[t * NB + binBand[k]] += m2;
      const l = Math.log1p(Math.sqrt(m2) * gain);
      cur[k] = l;
      const d = l - prev[k];
      if (d > 0) { f += d; if (k < lowBins) lf += d; }
    }
    flux[t] = f;
    lowFlux[t] = lf;
    const tmp = prev; prev = cur; cur = tmp;
    if (t % 400 === 0) onProgress(0.85 * (t / nFrames));
  }

  // --- Onset envelope, tempo, beats ---------------------------------------
  const fullEnv = onsetEnvelope(flux, fps);
  const lowEnv = onsetEnvelope(lowFlux, fps);
  // Beats follow the kick/bass far more often than hats or chord stabs, so
  // low-frequency onsets get extra weight when choosing the beat phase.
  const env = new Float32Array(nFrames);
  for (let t = 0; t < nFrames; t++) env[t] = (fullEnv[t] + 1.5 * lowEnv[t]) / 2.5;
  onProgress(0.88);
  const period = estimatePeriod(env, fps);
  onProgress(0.93);
  const beatFrames = trackBeats(env, period);
  if (beatFrames.length < 12) throw new Error("Couldn't find a steady beat in that track.");
  let beats = smoothBeats(beatFrames.map((f) => (f * HOP) / sr + BEAT_TIME_OFFSET));
  const gaps = [];
  for (let i = 1; i < beats.length; i++) gaps.push(beats[i] - beats[i - 1]);
  const bpm = 60 / median(gaps);

  // --- Downbeat phase (assume 4/4): strongest low-frequency onsets ---------
  const phaseScore = [0, 0, 0, 0];
  beatFrames.forEach((f, i) => {
    let m = 0;
    for (let d = -2; d <= 2; d++) m = Math.max(m, lowEnv[f + d] || 0);
    phaseScore[i % 4] += m;
  });
  const downbeat = phaseScore.indexOf(Math.max(...phaseScore));

  // --- Per-beat loudness and band profile ---------------------------------
  const nb = beats.length;
  const beatPower = new Float32Array(nb);
  const beatOnset = new Float32Array(nb);
  const beatBands = new Float32Array(nb * NB);
  for (let i = 0; i < nb; i++) {
    const a = beatFrames[i];
    const b = i + 1 < nb ? beatFrames[i + 1] : Math.min(nFrames, a + Math.round(period));
    let p = 0, o = 0, c = 0;
    for (let t = a; t < b && t < nFrames; t++) {
      p += power[t]; o += env[t]; c++;
      for (let k = 0; k < NB; k++) beatBands[i * NB + k] += bands[t * NB + k];
    }
    beatPower[i] = c ? p / c : 0;
    beatOnset[i] = c ? o / c : 0;
  }

  // --- Phrases (4 bars) ----------------------------------------------------
  const phrases = [];
  for (let s = downbeat; s + 8 <= nb; s += BEATS_PER_PHRASE) {
    const e = Math.min(nb, s + BEATS_PER_PHRASE);
    let p = 0, o = 0;
    const shape = new Array(NB).fill(0);
    for (let i = s; i < e; i++) {
      p += beatPower[i]; o += beatOnset[i];
      for (let k = 0; k < NB; k++) shape[k] += beatBands[i * NB + k];
    }
    p /= e - s; o /= e - s;
    const total = shape.reduce((a, b) => a + b, 0) + 1e-12;
    phrases.push({
      startBeat: s, endBeat: e,
      db: 10 * Math.log10(p + 1e-10),
      onset: o,
      bright: (shape[5] + shape[6] + shape[7]) / total,
      shape: shape.map((v) => Math.log10(v / total + 1e-6)),
    });
  }
  if (!phrases.length) throw new Error("Couldn't find a steady beat in that track.");

  const maxDb = Math.max(...phrases.map((p) => p.db));
  for (const p of phrases) p.silent = p.db < maxDb - 35;
  const live = phrases.filter((p) => !p.silent);
  const centered = (vals, v, minRange) => {
    const s = [...vals].sort((a, b) => a - b);
    const lo = s[Math.floor(0.1 * (s.length - 1))], hi = s[Math.ceil(0.9 * (s.length - 1))];
    return clamp((v - (lo + hi) / 2) / Math.max(hi - lo, minRange) + 0.5, 0, 1);
  };
  const dbs = live.map((p) => p.db), ons = live.map((p) => p.onset);
  const onMed = median(ons) || 1;
  for (const p of phrases) {
    p.intensity = p.silent ? 0 : 0.65 * centered(dbs, p.db, 6) + 0.35 * centered(ons, p.onset, onMed * 0.5);
  }
  clusterPhrases(live);
  for (const p of phrases) { if (p.silent) p.cluster = -1; delete p.shape; }

  // Song-wide mood, used to pick colours and lighting.
  const liveP = phrases.filter((p) => !p.silent);
  const avg = (f) => liveP.reduce((s, p) => s + f(p), 0) / Math.max(1, liveP.length);
  const mood = {
    energy: avg((p) => p.intensity),
    // Share of the sound in the top bands; real recordings run from about 3% (dark) to 30% (bright).
    bright: clamp(Math.log10(avg((p) => p.bright) + 1e-6) + 1.52, 0, 1),
  };

  // Loudness curve per beat for the level preview.
  const maxP = Math.max(...beatPower) || 1;
  const curve = Array.from(beatPower, (p) => Math.sqrt(p / maxP));

  onProgress(1);
  return {
    bpm, duration, beats, downbeat, phrases, curve, mood,
    seed: hashSamples(input),
  };
}

function onsetEnvelope(flux, fps) {
  const n = flux.length;
  const w = Math.round(0.35 * fps);
  const pre = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + flux[i];
  const env = new Float32Array(n);
  let sq = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - w), b = Math.min(n, i + w + 1);
    const v = Math.max(0, flux[i] - (pre[b] - pre[a]) / (b - a));
    env[i] = v;
    sq += v * v;
  }
  const std = Math.sqrt(sq / n) || 1;
  for (let i = 0; i < n; i++) env[i] /= std;
  return env;
}

// Autocorrelation tempo estimate, returns the beat period in frames.
function estimatePeriod(env, fps) {
  const n = env.length;
  const minLag = Math.floor((60 / 200) * fps);
  const maxLag = Math.ceil((60 / 60) * fps);
  const top = Math.min(n - 1, maxLag * 4 + 1);
  const acf = new Float64Array(top + 1);
  for (let l = minLag; l <= top; l++) {
    let s = 0;
    for (let i = 0; i + l < n; i++) s += env[i] * env[i + l];
    acf[l] = s / (n - l);
  }
  const score = new Float64Array(maxLag + 2);
  let best = minLag, bestV = -Infinity;
  for (let l = minLag; l <= maxLag; l++) {
    const bpm = (60 * fps) / l;
    const w = Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.7) ** 2);
    score[l] = w * (acf[l] + 0.5 * (acf[2 * l] || 0) + 0.25 * (acf[4 * l] || 0));
    if (score[l] > bestV) { bestV = score[l]; best = l; }
  }
  const a = score[best - 1] || 0, b = score[best], c = score[best + 1] || 0;
  const den = a - 2 * b + c;
  const shift = best > minLag && best < maxLag && den < 0 ? (0.5 * (a - c)) / den : 0;
  return best + clamp(shift, -0.5, 0.5);
}

// Dynamic-programming beat tracker (after Ellis, 2007).
function trackBeats(env, period) {
  const n = env.length;
  const local = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    local[i] = 0.25 * (env[i - 1] || 0) + 0.5 * env[i] + 0.25 * (env[i + 1] || 0);
  }
  let maxLocal = 0;
  for (let i = 0; i < n; i++) if (local[i] > maxLocal) maxLocal = local[i];
  const lo = Math.max(1, Math.round(period / 2)), hi = Math.round(period * 2);
  const cost = new Float32Array(hi + 1);
  for (let d = lo; d <= hi; d++) cost[d] = -100 * Math.log(d / period) ** 2;
  const cum = new Float32Array(n);
  const back = new Int32Array(n).fill(-1);
  let first = true;
  for (let t = 0; t < n; t++) {
    let best = -Infinity, bi = -1;
    for (let d = lo; d <= hi; d++) {
      const p = t - d;
      if (p < 0) break;
      const v = cum[p] + cost[d];
      if (v > best) { best = v; bi = p; }
    }
    if (bi < 0 || (first && local[t] < 0.01 * maxLocal)) {
      cum[t] = local[t];
    } else {
      cum[t] = local[t] + best;
      back[t] = bi;
      first = false;
    }
  }
  const peaks = [];
  for (let t = 1; t < n - 1; t++) if (cum[t] > cum[t - 1] && cum[t] >= cum[t + 1]) peaks.push(t);
  if (!peaks.length) return [];
  const med = median(peaks.map((t) => cum[t]));
  let tail = peaks[peaks.length - 1];
  for (let i = peaks.length - 1; i >= 0; i--) {
    if (cum[peaks[i]] >= 0.5 * med) { tail = peaks[i]; break; }
  }
  const out = [];
  for (let t = tail; t >= 0; t = back[t]) out.push(t);
  return out.reverse();
}

// Local linear fit removes frame-quantisation jitter from the beat grid.
function smoothBeats(times) {
  const n = times.length, W = 6;
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - W), b = Math.min(n - 1, i + W);
    let sx = 0, sy = 0, sxx = 0, sxy = 0;
    const c = b - a + 1;
    for (let j = a; j <= b; j++) { sx += j; sy += times[j]; sxx += j * j; sxy += j * times[j]; }
    const slope = (c * sxy - sx * sy) / (c * sxx - sx * sx);
    out[i] = (sy - slope * sx) / c + slope * i;
  }
  return out;
}

// Greedy clustering so repeated sections (verse / chorus) share choreography.
function clusterPhrases(phrases) {
  if (!phrases.length) return;
  const dims = NB + 1;
  const feats = phrases.map((p) => [...p.shape, p.db / 10]);
  for (let d = 0; d < dims; d++) {
    const col = feats.map((f) => f[d]);
    const mean = col.reduce((a, b) => a + b, 0) / col.length;
    const std = Math.max(Math.sqrt(col.reduce((a, b) => a + (b - mean) ** 2, 0) / col.length), d < NB ? 0.08 : 0.15);
    for (const f of feats) f[d] = (f[d] - mean) / std;
  }
  const cents = [];
  phrases.forEach((p, i) => {
    let best = -1, bd = Infinity;
    cents.forEach((c, ci) => {
      let s = 0;
      for (let d = 0; d < dims; d++) s += (feats[i][d] - c.v[d]) ** 2;
      const dist = Math.sqrt(s / dims);
      if (dist < bd) { bd = dist; best = ci; }
    });
    if (best >= 0 && (bd < 0.8 || cents.length >= 8)) {
      const c = cents[best];
      for (let d = 0; d < dims; d++) c.v[d] = (c.v[d] * c.n + feats[i][d]) / (c.n + 1);
      c.n++;
      p.cluster = best;
    } else {
      cents.push({ v: [...feats[i]], n: 1 });
      p.cluster = cents.length - 1;
    }
  });
}

function hashSamples(x) {
  let h = 2166136261;
  const step = Math.max(1, Math.floor(x.length / 4096));
  for (let i = 0; i < x.length; i += step) {
    h ^= Math.round(x[i] * 32767) & 0xffff;
    h = Math.imul(h, 16777619);
  }
  return (h ^ x.length) >>> 0;
}

function median(a) {
  if (!a.length) return 0;
  const s = [...a].sort((p, q) => p - q);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
