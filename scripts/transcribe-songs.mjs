// Transcribes every song in public/songs on this computer (Whisper via transformers.js, needs ffmpeg)
// and writes timed lines to the folder given as the first argument. Nothing is uploaded.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { pipeline } from '@huggingface/transformers';

const out = process.argv[2];
if (!out) { console.error('usage: node scripts/transcribe-songs.mjs <output folder>'); process.exit(1); }
const dir = fileURLToPath(new URL('../public/songs/', import.meta.url));
const LANG = { 'stella-aamun-kuiskaus': 'finnish', 'stella-piste': 'finnish', 'benjamin-mina-mina-maa': 'finnish', 'hepsi-kalpsizsin': 'turkish', 'los-del-rio-macarena': 'spanish' };
const asr = await pipeline('automatic-speech-recognition', 'Xenova/whisper-small', { dtype: 'q8' });
for (const s of JSON.parse(readFileSync(dir + 'index.json', 'utf8'))) {
  const slug = s.file.replace(/\.mp3$/, '');
  const dest = `${out}/${slug}.json`;
  if (existsSync(dest)) continue;
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', dir + s.file, '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  const audio = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
  const language = LANG[slug] || 'english';
  const t0 = Date.now();
  const r = await asr(audio, { chunk_length_s: 30, stride_length_s: 5, return_timestamps: true, language, task: language === 'english' ? 'transcribe' : 'translate' });
  const lines = (r.chunks || []).map((c) => ({ t: c.timestamp[0], end: c.timestamp[1], text: c.text.trim() })).filter((c) => c.text);
  writeFileSync(dest, JSON.stringify({ title: s.title, language, lines }, null, 1));
  console.log(`${slug}: ${lines.length} lines in ${Math.round((Date.now() - t0) / 1000)}s`);
}
