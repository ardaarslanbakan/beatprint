// Checks every plan in public/songs/plans against its song (needs ffmpeg): what was understood and how many gestures landed.
import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { analyze } from '../src/analysis/analyze.js';
import { generateLevel } from '../src/choreo/generate.js';
import { parsePlan } from '../src/choreo/plan.js';

const dir = fileURLToPath(new URL('../public/songs/', import.meta.url));
const scenes = Object.fromEntries(['city', 'disco', 'beach', 'space', 'forest', 'snow', 'fire', 'love'].map((s) => [s, s]));
for (const s of JSON.parse(readFileSync(dir + 'index.json', 'utf8'))) {
  const file = dir + 'plans/' + s.file.replace(/\.mp3$/, '.json');
  if (!existsSync(file)) { console.log(`${s.title}: no plan`); continue; }
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', dir + s.file, '-ac', '1', '-ar', '44100', '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  const a = analyze(new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)), 44100);
  const src = JSON.parse(readFileSync(file, 'utf8'));
  const plan = parsePlan(src, a, scenes);
  const base = generateLevel(a, 'normal', plan.style), level = generateLevel(a, 'normal', plan.style, plan);
  const cued = level.targets.filter((t) => t.cue).length;
  const letters = new Set(a.phrases.filter((p) => !p.silent).map((p) => p.cluster)).size;
  const gaps = level.targets.slice(1).map((t, i) => t.t - level.targets[i].t);
  console.log(`${s.title.slice(0, 28).padEnd(28)} ${plan.scene}/${plan.look}/${plan.style}  sections ${Object.keys(plan.sections).length}/${letters}  cues kept ${plan.cues.length}/${src.cues.length} hooks ${plan.hooks.length}/${src.hooks.length}  gesture moves ${cued} of ${level.targets.length} (was ${base.targets.length})  min gap ${Math.min(...gaps).toFixed(2)}s`);
}
