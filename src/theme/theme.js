// Picks a 3D environment for a song: from its lyrics if any were heard,
// otherwise from its title, otherwise from how the music itself feels.
const WORDS = {
  disco: { disco: 4, party: 3, club: 3, dj: 3, dancefloor: 4, dance: 2, dancing: 2, dancer: 2, groove: 2, floor: 2, boogie: 3, funk: 2, rhythm: 2, music: 1, beat: 1, tonight: 1 },
  beach: { beach: 4, ocean: 3, sea: 3, wave: 3, waves: 3, summer: 3, sand: 3, island: 3, surf: 3, shore: 3, tropical: 3, paradise: 2, sunshine: 2, swim: 2, sail: 2, tide: 3, coast: 3, sun: 1, water: 1 },
  space: { space: 4, galaxy: 4, rocket: 4, planet: 3, planets: 3, universe: 3, moon: 3, gravity: 3, orbit: 3, cosmic: 3, astronaut: 4, alien: 3, mars: 3, stars: 2, star: 2, starlight: 3, satellite: 3, comet: 3, sky: 1, fly: 1, flying: 1 },
  forest: { forest: 4, woods: 4, jungle: 4, tree: 3, trees: 3, leaves: 3, river: 2, wild: 2, garden: 2, flower: 2, flowers: 2, nature: 3, bird: 2, birds: 2, meadow: 3, wolf: 3, roots: 2, green: 1, grow: 1 },
  city: { city: 4, downtown: 4, street: 3, streets: 3, neon: 3, highway: 3, town: 2, car: 2, cars: 2, drive: 2, driving: 2, road: 2, money: 2, taxi: 3, subway: 3, traffic: 3, skyline: 4, rain: 2, raining: 2, lights: 1, night: 1, midnight: 2 },
  snow: { snow: 4, winter: 4, christmas: 4, ice: 3, frozen: 3, freeze: 3, freezing: 3, december: 3, blizzard: 4, frost: 3, snowman: 4, sleigh: 4, santa: 4, cold: 2, chill: 1 },
  fire: { fire: 3, burn: 3, burning: 3, flame: 3, flames: 3, hell: 3, devil: 3, inferno: 4, blaze: 3, lava: 4, volcano: 4, ashes: 3, smoke: 2, heat: 2, ignite: 3, dynamite: 3, explode: 2, hot: 1 },
  love: { love: 1, heart: 2, hearts: 2, kiss: 3, kissing: 3, darling: 2, lover: 2, lovers: 2, romance: 3, honey: 2, valentine: 4, sweetheart: 3, baby: 1, forever: 1, beautiful: 1, sweet: 1, angel: 2 },
};

function scoreText(text) {
  const counts = new Map();
  for (const w of text.toLowerCase().match(/[a-z']+/g) || []) counts.set(w, (counts.get(w) || 0) + 1);
  let best = null;
  for (const id in WORDS) {
    let score = 0;
    const hits = [];
    for (const [w, weight] of Object.entries(WORDS[id])) {
      const c = counts.get(w);
      if (c) { score += weight * Math.min(c, 3); hits.push([w, weight * c]); }
    }
    if (!best || score > best.score) best = { id, score, words: hits.sort((a, b) => b[1] - a[1]).slice(0, 3).map((h) => h[0]) };
  }
  return best;
}

function moodTheme(analysis) {
  const live = analysis.phrases.filter((p) => !p.silent);
  const energy = live.reduce((s, p) => s + p.intensity, 0) / Math.max(1, live.length);
  const bpm = analysis.bpm;
  if (bpm >= 124 && energy > 0.45) return 'disco';
  if (bpm >= 108) return energy > 0.5 ? 'city' : 'beach';
  if (bpm < 86) return energy > 0.55 ? 'fire' : 'space';
  return ['forest', 'beach', 'space', 'love'][analysis.seed % 4];
}

// -> { id, source: 'lyrics' | 'title' | 'mood', words: [] }
export function pickTheme({ lyrics = '', title = '', analysis }) {
  const l = scoreText(lyrics);
  if (l && l.score >= 3) return { id: l.id, source: 'lyrics', words: l.words };
  const t = scoreText(title);
  if (t && t.score >= 2) return { id: t.id, source: 'title', words: t.words };
  return { id: moodTheme(analysis), source: 'mood', words: [] };
}

// Resample mono audio to the 16 kHz the speech model expects.
export function resample16k(mono, sampleRate) {
  const ratio = sampleRate / 16000;
  const out = new Float32Array(Math.floor(mono.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * ratio), b = Math.min(mono.length, Math.floor((i + 1) * ratio));
    let s = 0;
    for (let j = a; j < b; j++) s += mono[j];
    out[i] = s / Math.max(1, b - a);
  }
  return out;
}

// The stretch of the song most likely to have singing: from the first
// energetic section, up to `seconds` long.
export function lyricWindow(analysis, seconds = 75) {
  const first = analysis.phrases.find((p) => !p.silent && p.intensity >= 0.45) || analysis.phrases[0];
  const start = Math.max(0, Math.min(analysis.beats[first.startBeat], analysis.duration - seconds));
  return [start, Math.min(analysis.duration, start + seconds)];
}
