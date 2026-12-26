// Runs the analysis on every song in public/songs (needs ffmpeg) and prints what it found.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { analyze } from '../src/analysis/analyze.js';
import { generateLevel } from '../src/choreo/generate.js';
import { pickStyle } from '../src/choreo/styles.js';

const SR = 44100;
const dir = fileURLToPath(new URL('../public/songs/', import.meta.url));
for (const s of JSON.parse(readFileSync(dir + 'index.json', 'utf8'))) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', dir + s.file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  const mono = new Float32Array(raw.buffer, raw.byteOffset, raw.length >> 2);
  const t0 = Date.now();
  const a = analyze(mono, SR);
  const ms = Date.now() - t0;
  const level = generateLevel(a, 'normal', pickStyle(a, 'disco'));
  const live = a.phrases.filter((p) => !p.silent);
  const clusters = new Set(live.map((p) => p.cluster)).size;
  const I = live.map((p) => p.intensity);
  console.log(`${s.title.slice(0, 30).padEnd(30)} ${a.bpm.toFixed(1).padStart(6)} BPM  ${Math.round(a.duration)}s  ${live.length} phrases/${clusters} sections  intensity ${Math.min(...I).toFixed(2)}-${Math.max(...I).toFixed(2)}  ${level.targets.length} moves  mood e${a.mood.energy.toFixed(2)} b${a.mood.bright.toFixed(2)}  ${ms}ms`);
}
