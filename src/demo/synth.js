// Synthesises a short original demo track (mono Float32Array) so the app can
// be tried without a music file. Also used by the analysis test.
export const DEMO = { bpm: 118, offset: 0.25, bars: 32, sampleRate: 44100 };

export function makeDemoTrack({ bpm, offset, bars, sampleRate: sr } = DEMO) {
  const beat = 60 / bpm;
  const total = Math.ceil((offset + bars * 4 * beat + 1.5) * sr);
  const out = new Float32Array(total);
  let seed = 12345;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296) * 2 - 1;

  const add = (t, dur, fn) => {
    const s = Math.round(t * sr), n = Math.round(dur * sr);
    for (let i = 0; i < n && s + i < total; i++) out[s + i] += fn(i / sr);
  };
  const kick = (t, g) => add(t, 0.3, (x) => {
    const f = 45 + 90 * Math.exp(-x * 28);
    return g * Math.sin(2 * Math.PI * (45 * x + (90 / 28) * (1 - Math.exp(-x * 28)))) * Math.exp(-x * 9) * (f > 0 ? 1 : 0);
  });
  const snare = (t, g) => add(t, 0.2, (x) => g * (0.7 * rnd() * Math.exp(-x * 22) + 0.4 * Math.sin(2 * Math.PI * 190 * x) * Math.exp(-x * 30)));
  const hat = (t, g) => { let p = 0; add(t, 0.05, (x) => { const r = rnd(); const v = r - p; p = r; return g * 0.5 * v * Math.exp(-x * 90); }); };
  const tone = (t, dur, hz, g, bright) => add(t, dur, (x) => {
    const e = Math.min(1, x * 200) * Math.exp(-x * (3 / dur));
    const ph = 2 * Math.PI * hz * x;
    return g * e * (Math.sin(ph) + bright * (0.5 * Math.sin(2 * ph) + 0.33 * Math.sin(3 * ph)));
  });
  const hz = (semi) => 55 * 2 ** (semi / 12);
  const roots = [0, 0, 8, 10]; // A, A, F, G
  const melody = [12, 15, 19, 15, 22, 19, 15, 12];

  for (let bar = 0; bar < bars; bar++) {
    const t0 = offset + bar * 4 * beat;
    const chorus = (bar >= 12 && bar < 20) || bar >= 24;
    const verse = bar >= 4 && bar < 12;
    const brk = bar >= 20 && bar < 24;
    const root = roots[bar % 4];
    for (let b = 0; b < 4; b++) {
      const t = t0 + b * beat;
      if (!brk) kick(t, chorus ? 0.9 : verse ? 0.75 : 0.45);
      if ((verse || chorus) && b % 2 === 1) snare(t, chorus ? 0.6 : 0.4);
      if (!brk) { hat(t + beat / 2, chorus ? 0.5 : 0.3); if (chorus) hat(t + beat / 4, 0.25), hat(t + (3 * beat) / 4, 0.25); }
      if (verse || chorus) {
        tone(t, beat * 0.45, hz(root), 0.35, 0.6);
        tone(t + beat / 2, beat * 0.4, hz(root + (b === 3 ? 7 : 12)), 0.25, 0.6);
      }
      if (chorus) {
        for (const iv of [12, 15, 19]) tone(t + beat / 2, beat * 0.4, hz(root + iv + 12), 0.09, 1);
        tone(t, beat * 0.9, hz(root + melody[(bar * 4 + b) % 8] + 24), 0.12, 0.3);
      }
    }
    if (brk || bar < 4) for (const iv of [0, 7, 15]) tone(t0, beat * 4, hz(root + iv + 12), brk ? 0.08 : 0.05, 0.4);
  }
  for (let i = 0; i < total; i++) out[i] = Math.tanh(out[i] * 1.1) * 0.8;
  return out;
}
