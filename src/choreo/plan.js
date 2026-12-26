// A choreography plan is what an AI (or a person) decides about a song after
// reading its lyrics and section map: the scene, the dance style, how each
// section moves, and gestures that land on particular lines. The app still
// builds the routine; the plan steers it. Plans only use names the app knows.
import { GESTURES, GESTURE_INFO, TRAVEL, STYLES } from './styles.js';

export const FORMATIONS = ['wedge', 'arc', 'line', 'stagger'];
const TRAVEL_INFO = { none: 'dance on the spot', stepTouch: 'small side-to-side step-touch', travel: 'bigger sideways travel', fwdBack: 'walk forward and back', box: 'box step', zigzag: 'diagonal zigzag' };
const FORM_INFO = { wedge: 'backups in a V behind the lead', arc: 'backups in a close arc', line: 'everyone in one line, moves ripple outward', stagger: 'loose, uneven spacing' };

const letter = (c) => String.fromCharCode(65 + c);
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// The song's sections as the plan refers to them: A, B, C…
export function sectionMap(analysis) {
  const { beats, phrases, duration } = analysis;
  return phrases.map((p, i) => ({
    start: beats[p.startBeat], end: beats[phrases[i + 1]?.startBeat] ?? duration,
    section: p.silent ? null : letter(p.cluster), intensity: p.intensity,
  }));
}

// Text to hand to Claude. `lines` are timed lyric lines [{ t, text }], if any were heard.
export function buildBrief({ name, analysis, lines = [], scenes }) {
  const map = sectionMap(analysis);
  const list = (o) => Object.entries(o).map(([k, v]) => `  ${k}: ${v}`).join('\n');
  return `You are choreographing a dance-game routine for one song. Decide how the dance should reflect what the song is about, then answer with ONE JSON object and nothing else.

SONG: ${name}
Tempo ${Math.round(analysis.bpm)} BPM, length ${clock(analysis.duration)}. Sections with the same letter sound alike (for example every chorus). Each block is 16 beats.

SECTIONS (start-end, letter, intensity 0-1):
${map.map((s) => `  ${clock(s.start)}-${clock(s.end)}  ${s.section ?? 'silence'}  ${s.intensity.toFixed(2)}`).join('\n')}

LYRICS HEARD (seconds, text; machine transcription, may contain mistakes${lines.length ? '' : '; none available, so go by the title and your knowledge of the song'}):
${lines.map((l) => `  ${l.t.toFixed(1)}  ${l.text}`).join('\n') || '  (none)'}

WHAT YOU CAN CHOOSE FROM
scene (where the dance happens):
${list(scenes)}
look: 0, 1 or 2 (three colour moods for the scene: 0 is the calmest and darkest, 2 the brightest and most energetic)
style: ${Object.keys(STYLES).join(', ')}
travel (footwork for a section):
${list(TRAVEL_INFO)}
formation (backup dancers, in loud sections):
${list(FORM_INFO)}
gesture (an arm shape the dancer hits on a beat):
${list(GESTURE_INFO)}

ANSWER FORMAT
{
  "scene": "<scene>", "look": 0, "style": "<style>",
  "sections": { "A": { "travel": "<travel>", "formation": "<formation>" } },
  "hooks": [ { "section": "C", "beat": 0, "gesture": "<gesture>" } ],
  "cues": [ { "t": 42.5, "gesture": "<gesture>" } ],
  "why": "<one sentence on the idea behind the routine>"
}

RULES
- "sections": one entry for each letter above. Give contrasting sections different travel and formation; calmer sections smaller footwork.
- "hooks" repeat every time that section plays: use them for the chorus's signature gestures. "beat" is 0-15 within the block; favour 0, 4, 8 and 12.
- "cues" happen once, at "t" seconds, on a specific lyric line whose meaning the gesture acts out. Aim for 10 to 30, at least 2 seconds apart, and only where the meaning is clear.
- Use only the names listed. Do not quote the lyrics in your answer.`;
}

// Reads a plan (an object, or text containing one JSON object) and keeps only what the app understands.
export function parsePlan(input, analysis, scenes) {
  let raw = input;
  if (typeof input === 'string') {
    const a = input.indexOf('{'), b = input.lastIndexOf('}');
    if (a < 0 || b <= a) throw new Error("That doesn't contain a plan (no { } block found).");
    try { raw = JSON.parse(input.slice(a, b + 1)); } catch { throw new Error("The plan isn't valid JSON. Copy Claude's whole answer and try again."); }
  }
  if (!raw || typeof raw !== 'object') throw new Error('The plan is empty.');
  const clusters = new Set(analysis.phrases.filter((p) => !p.silent).map((p) => p.cluster));
  const sec = (s) => { const c = String(s || '').trim().toUpperCase().charCodeAt(0) - 65; return clusters.has(c) ? c : null; };
  const plan = { sections: {}, hooks: [], cues: [], why: typeof raw.why === 'string' ? raw.why.slice(0, 240) : '' };
  if (scenes[raw.scene]) plan.scene = raw.scene;
  if (STYLES[raw.style]) plan.style = raw.style;
  plan.look = [0, 1, 2].includes(raw.look) ? raw.look : 0;
  for (const [k, v] of Object.entries(raw.sections || {})) {
    const c = sec(k);
    if (c == null || !v) continue;
    const s = {};
    if (TRAVEL[v.travel]) s.travel = v.travel;
    if (FORMATIONS.includes(v.formation)) s.formation = FORMATIONS.indexOf(v.formation);
    plan.sections[c] = s;
  }
  for (const h of Array.isArray(raw.hooks) ? raw.hooks : []) {
    const c = sec(h?.section), beat = Math.round(Number(h?.beat));
    if (c != null && GESTURES[h.gesture] && beat >= 0 && beat < 16) plan.hooks.push({ cluster: c, beat, gesture: h.gesture });
  }
  for (const q of Array.isArray(raw.cues) ? raw.cues : []) {
    const t = Number(q?.t);
    if (GESTURES[q?.gesture] && t >= 0 && t <= analysis.duration) plan.cues.push({ t, gesture: q.gesture });
  }
  plan.cues.sort((a, b) => a.t - b.t);
  if (!plan.scene && !plan.style && !plan.cues.length && !plan.hooks.length && !Object.keys(plan.sections).length) throw new Error("Nothing in that plan matched the app's scenes, styles or gestures.");
  return plan;
}
