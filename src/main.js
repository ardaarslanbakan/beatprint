import { generateLevel } from './choreo/generate.js';
import { Game, PALETTES } from './game/game.js';
import { Preview, madeUpSong, demoLevel } from './game/preview.js';
import { pickStyle, STYLES } from './choreo/styles.js';
import { rankFor } from './game/score.js';
import { buildBrief, parsePlan } from './choreo/plan.js';

// Add ?auto=0.8 to the address to score a song with made-up accuracy, no camera needed.
const AUTO = new URLSearchParams(location.search).get('auto');
import { makeDemoTrack, DEMO } from './demo/synth.js';
import { ENVS } from './game/envs.js';
import { pickTheme, resample16k } from './theme/theme.js';

const $ = (id) => document.getElementById(id);
const screens = ['home', 'analyzing', 'level', 'game', 'results'];
const show = (name) => {
  screens.forEach((s) => { $(`screen-${s}`).hidden = s !== name; });
  window.scrollTo(0, 0);
  if (name === 'home') homePreview(); else if (name === 'level') songPreview(); else stopPreview();
};

const state = { audioCtx: null, buffer: null, analysis: null, level: null, name: '', difficulty: 'normal', mode: 'camera', game: null, camera: null,
  audio16: null, theme: null, themeChoice: 'auto', language: 'english', lyricsNote: '', lyricsJob: 0, lyricsWorker: null };

function audio() {
  if (!state.audioCtx) state.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return state.audioCtx;
}

const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const bestKey = () => `beatprint:${state.analysis.seed}:${state.difficulty}`;

// --- Loading a song ----------------------------------------------------------
async function loadSong(name, getBuffer, planUrl = null) {
  $('home-error').hidden = true;
  state.name = name;
  $('an-title').textContent = `Listening to ${name}`;
  $('an-step').textContent = 'Decoding audio';
  $('an-bar').style.width = '4%';
  show('analyzing');
  try {
    const buffer = await getBuffer();
    state.buffer = buffer;
    const mono = new Float32Array(buffer.length);
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const ch = buffer.getChannelData(c);
      for (let i = 0; i < mono.length; i++) mono[i] += ch[i] / buffer.numberOfChannels;
    }
    state.audio16 = resample16k(mono, buffer.sampleRate);
    $('an-step').textContent = 'Finding the beat';
    state.analysis = await runAnalysis(mono, buffer.sampleRate);
    state.theme = pickTheme({ title: name, analysis: state.analysis });
    state.lines = [];
    state.plan = null;
    setLook(0);
    // A plan you pasted for this song wins over one that ships with it.
    try {
      const saved = localStorage.getItem(planKey());
      const raw = saved ? JSON.parse(saved) : planUrl ? await fetch(planUrl).then((r) => (r.ok ? r.json() : null)) : null;
      if (raw) state.plan = parsePlan(raw, state.analysis, SCENES);
    } catch (err) { console.warn('Ignoring choreography plan:', err); }
    listenForLyrics();
    showLevel();
  } catch (err) {
    console.error(err);
    const msg = err?.name === 'EncodingError' ? "This browser couldn't read that file. Try an MP3 or WAV." : err.message || 'Something went wrong reading that song.';
    $('home-error').textContent = msg;
    $('home-error').hidden = false;
    show('home');
  }
}

function runAnalysis(mono, sampleRate) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./analysis/worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'progress') {
        $('an-bar').style.width = `${Math.round(4 + m.p * 96)}%`;
        if (m.p > 0.86) $('an-step').textContent = 'Building your routine';
      } else {
        worker.terminate();
        m.type === 'done' ? resolve(m.result) : reject(new Error(m.message));
      }
    };
    worker.onerror = (e) => { worker.terminate(); reject(new Error(e.message || 'Analysis failed.')); };
    worker.postMessage({ mono, sampleRate }, [mono.buffer]);
  });
}

function handleFile(file) {
  if (!file) return;
  if (!file.type.startsWith('audio/') && !/\.(mp3|wav|m4a|aac|ogg|oga|flac|opus)$/i.test(file.name)) {
    $('home-error').textContent = "That doesn't look like a music file.";
    $('home-error').hidden = false;
    return;
  }
  const name = file.name.replace(/\.[^.]+$/, '');
  loadSong(name, async () => audio().decodeAudioData(await file.arrayBuffer()));
}

// Songs that ship with the app (public/songs/index.json).
fetch('/songs/index.json').then((r) => (r.ok ? r.json() : [])).then(async (songs) => {
  if (!Array.isArray(songs) || !songs.length) return;
  // The recordings aren't in the repository, so list only those present in public/songs.
  const there = await Promise.all(songs.map((song) => fetch(`/songs/${encodeURIComponent(song.file)}`, { method: 'HEAD' }).then((r) => r.ok && !r.headers.get('content-type')?.includes('text/html')).catch(() => false)));
  songs = songs.filter((_, i) => there[i]);
  if (!songs.length) return;
  for (const song of songs) {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = '<strong></strong><span></span>';
    b.children[0].textContent = song.title;
    b.children[1].textContent = song.artist || '';
    b.onclick = () => loadSong(song.artist ? `${song.artist} - ${song.title}` : song.title, async () => {
      const res = await fetch(`/songs/${encodeURIComponent(song.file)}`);
      if (!res.ok) throw new Error("Couldn't load that song.");
      return audio().decodeAudioData(await res.arrayBuffer());
    }, `/songs/plans/${song.file.replace(/\.mp3$/, '.json')}`);
    li.append(b);
    $('library-list').append(li);
  }
  $('library').hidden = false;
}).catch(() => {});

$('pick').onclick = () => $('file').click();
$('file').onchange = (e) => { handleFile(e.target.files[0]); e.target.value = ''; };
$('demo').onclick = () => loadSong('Demo beat', async () => {
  const data = makeDemoTrack();
  const buf = audio().createBuffer(1, data.length, DEMO.sampleRate);
  buf.copyToChannel(data, 0);
  return buf;
});

let dragDepth = 0;
window.addEventListener('dragenter', (e) => { e.preventDefault(); if ($('screen-home').hidden) return; dragDepth++; $('drop-hint').classList.add('on'); });
window.addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) $('drop-hint').classList.remove('on'); });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  $('drop-hint').classList.remove('on');
  if (!$('screen-home').hidden) handleFile(e.dataTransfer.files[0]);
});

// --- Scene from lyrics -------------------------------------------------------
// Runs in the background after analysis; the scene updates when it finishes.
function listenForLyrics() {
  const job = ++state.lyricsJob;
  state.lyricsWorker?.terminate();
  const worker = new Worker(new URL('./theme/lyrics-worker.js', import.meta.url), { type: 'module' });
  state.lyricsWorker = worker;
  // The whole song, so a choreography brief can refer to any line.
  const [a, b] = [0, state.analysis.duration];
  const audio = state.audio16.slice(Math.floor(a * 16000), Math.floor(b * 16000));
  const note = (text) => { if (job === state.lyricsJob) { state.lyricsNote = text; renderTheme(); } };
  note('Listening for lyrics…');
  worker.onmessage = (e) => {
    if (job !== state.lyricsJob) return;
    const m = e.data;
    if (m.type === 'loading') note(`Getting the speech model ready (${Math.round(m.p * 100)}%). This download happens once.`);
    else if (m.type === 'transcribing') note('Listening for lyrics…');
    else if (m.type === 'done') {
      console.info('Lyrics heard:', m.text);
      state.lines = (m.lines || []).map((l) => ({ t: l.t + a, text: l.text }));
      state.theme = pickTheme({ lyrics: m.text, title: state.name, analysis: state.analysis });
      note('');
    } else note(`Couldn't listen for lyrics (${m.message}).`);
  };
  worker.onerror = (e) => note(`Couldn't listen for lyrics (${e.message || 'worker failed'}).`);
  worker.postMessage({ audio, language: state.language }, [audio.buffer]);
}

// With a choreography plan, "Auto" means the plan's scene and style.
const themeId = () => (state.themeChoice === 'auto' ? state.plan?.scene || state.theme.id : state.themeChoice);
const wantStyle = () => (state.themeChoice === 'auto' && state.plan?.style) || pickStyle(state.analysis, themeId());
const SCENES = Object.fromEntries(Object.entries(ENVS).map(([id, e]) => [id, e.label]));
const planKey = () => `beatprint-plan:${state.analysis.seed}`;

function buildLevel() {
  state.style = wantStyle();
  state.level = generateLevel(state.analysis, state.difficulty, state.style, state.plan);
  $('lv-moves').textContent = state.level.targets.length;
}

function renderTheme() {
  if (!state.theme) return;
  if (state.analysis && state.style !== wantStyle()) buildLevel();
  const sel = $('theme');
  sel.options[0].textContent = `Auto: ${ENVS[state.plan?.scene || state.theme.id].label}`;
  let why;
  if (state.themeChoice !== 'auto') why = 'You picked this scene.';
  else if (state.plan) why = `Choreographed by Claude${state.plan.why ? `: ${state.plan.why}` : '.'}`;
  else if (state.lyricsNote) why = `${state.lyricsNote} Until then the scene follows the song's tempo and energy.`;
  else if (state.theme.source === 'lyrics') why = `Picked from the lyrics: heard ${state.theme.words.map((w) => `"${w}"`).join(', ')}.`;
  else if (state.theme.source === 'title') why = `Picked from the title ("${state.theme.words[0]}").`;
  else why = "No clear theme in the lyrics, so the scene follows the song's tempo and energy.";
  if (state.lyricsNote.startsWith("Couldn't")) why = `${state.lyricsNote} The scene follows the song's tempo and energy instead.`;
  $('theme-status').textContent = state.style ? `${why} Dance style: ${STYLES[state.style].label}.` : why;
  $('plan-remove').hidden = !state.plan;
  $('plan-paste').textContent = state.plan ? "Replace Claude's plan" : "Paste Claude's plan";
  songPreview();
}

$('theme').append(new Option('Auto', 'auto'), ...Object.entries(ENVS).map(([id, e]) => new Option(e.label, id)));
const setLook = (n) => { state.look = n; $('shuffle').textContent = n ? `Shuffle look (${n + 1})` : 'Shuffle look'; };
$('theme').onchange = (e) => { state.themeChoice = e.target.value; setLook(0); renderTheme(); };
state.look = 0;
state.quality = localStorage.getItem('beatprint-quality') || 'auto';
$('quality').value = state.quality;
$('quality').onchange = (e) => { state.quality = e.target.value; localStorage.setItem('beatprint-quality', state.quality); songPreview(); };
$('shuffle').onclick = () => { setLook(state.look + 1); songPreview(); };

// --- Choreography by Claude ---------------------------------------------------
// Copy a brief about the song, paste it into Claude, paste the answer back.
$('plan-copy').onclick = async () => {
  const text = buildBrief({ name: state.name, analysis: state.analysis, lines: state.lines, scenes: SCENES });
  const btn = $('plan-copy');
  try { await navigator.clipboard.writeText(text); btn.textContent = 'Copied. Paste it into Claude'; }
  catch { $('plan-text').value = text; $('plan-dialog-title').textContent = 'Copy this into Claude'; $('plan-apply').hidden = true; $('plan-dialog').showModal(); $('plan-text').select(); }
  setTimeout(() => { btn.textContent = 'Copy brief for Claude'; }, 2500);
};
$('plan-paste').onclick = () => {
  $('plan-text').value = ''; $('plan-error').hidden = true; $('plan-apply').hidden = false;
  $('plan-dialog-title').textContent = "Paste Claude's answer";
  $('plan-dialog').showModal();
};
$('plan-cancel').onclick = () => $('plan-dialog').close();
$('plan-apply').onclick = () => {
  try {
    state.plan = parsePlan($('plan-text').value, state.analysis, SCENES);
    // Stored in the plan's original wording so it can be read again next time.
    const text = $('plan-text').value;
    localStorage.setItem(planKey(), text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    $('plan-dialog').close();
    $('theme').value = state.themeChoice = 'auto';
    setLook(0);
    showLevel();
  } catch (err) { $('plan-error').textContent = err.message; $('plan-error').hidden = false; }
};
$('plan-remove').onclick = () => { localStorage.removeItem(planKey()); state.plan = null; setLook(0); showLevel(); };
$('lang').onchange = (e) => { state.language = e.target.value; if (state.analysis) listenForLyrics(); };

// --- Level preview -----------------------------------------------------------
function showLevel() {
  buildLevel();
  $('lv-title').textContent = state.name;
  $('lv-bpm').textContent = `${Math.round(state.analysis.bpm)} BPM`;
  $('lv-len').textContent = fmtTime(state.analysis.duration);
  $('lv-moves').textContent = state.level.targets.length;
  const best = localStorage.getItem(bestKey());
  $('lv-best').textContent = best ? `${best}%` : '–';
  $('lv-note').hidden = state.mode !== 'camera';
  $('lv-error').hidden = true;
  renderTheme();
  show('level');
  drawTimeline();
}

function drawTimeline() {
  const c = $('lv-timeline'), g = c.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = c.clientWidth, H = c.clientHeight;
  if (!W) return;
  c.width = W * dpr; c.height = H * dpr;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const { beats, curve, phrases, duration } = state.analysis;
  const x = (t) => (t / duration) * W;
  g.fillStyle = '#16130F';
  g.fillRect(0, 0, W, H);
  const barsH = H - 18;
  for (const ph of phrases) {
    g.fillStyle = ph.silent ? '#3A352E' : PALETTES[(ph.cluster + 1) % PALETTES.length].bg === '#16130F' ? '#8A8378' : PALETTES[(ph.cluster + 1) % PALETTES.length].bg;
    for (let i = ph.startBeat; i < ph.endBeat; i++) {
      const x0 = x(beats[i]), x1 = x(beats[i + 1] ?? duration);
      const h = Math.max(2, curve[i] * (barsH - 6));
      g.fillRect(x0, barsH - h, Math.max(1, x1 - x0 - 1), h);
    }
  }
  for (const t of state.level.targets) {
    g.fillStyle = t.gold ? '#FFC531' : '#F4EFE6';
    g.fillRect(x(t.t) - 1, barsH + 5, 2, t.gold ? 11 : 7);
  }
}
window.addEventListener('resize', () => { if (!$('screen-level').hidden) drawTimeline(); });

function segmented(id, key, after) {
  $(id).addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    [...$(id).children].forEach((x) => x.classList.toggle('on', x === b));
    state[key] = b.dataset.v;
    after();
  });
}
segmented('difficulty', 'difficulty', showLevel);
segmented('mode', 'mode', () => { $('lv-note').hidden = state.mode !== 'camera'; });
$('back').onclick = () => show('home');

// --- Playing -----------------------------------------------------------------
async function startGame() {
  const btn = $('start');
  btn.disabled = true;
  $('lv-error').hidden = true;
  try {
    if (state.mode === 'camera' && !state.camera && AUTO == null) {
      btn.textContent = 'Starting camera…';
      try {
        const { createCamera } = await import('./game/camera.js');
        state.camera = await createCamera($('video'));
      } catch (err) {
        console.error(err);
        const denied = err?.name === 'NotAllowedError';
        $('lv-error').textContent = denied
          ? 'Camera access was blocked. Allow it in the browser, or pick "Just follow along".'
          : `Couldn't start the camera (${err.message || err.name}). You can still pick "Just follow along".`;
        $('lv-error').hidden = false;
        return;
      }
    }
    if (state.mode !== 'camera' && state.camera) { state.camera.stop(); state.camera = null; }
    $('cam').hidden = !state.camera;
    $('pause-overlay').hidden = true;
    const scored = !!state.camera || AUTO != null;
    $('hud-score').textContent = scored ? '0' : '';
    $('hud-stars').hidden = !scored;
    lastHud = {};
    $('hud-streak').textContent = '';
    show('game');
    state.game = new Game({
      canvas: $('stage'), canvas3d: $('stage3d'), theme: themeId(), look: state.look, quality: state.quality, palette: scenePalette(), camCanvas: $('cam-canvas'), ctx: audio(), buffer: state.buffer,
      analysis: state.analysis, level: state.level, camera: state.camera, auto: AUTO == null ? null : Number(AUTO) || 0.8,
      onHud: updateHud, onEnd: showResults,
    });
    await state.game.start();
  } finally {
    btn.disabled = false;
    btn.textContent = 'Start dancing';
  }
}

let lastHud = {};
function updateHud(h) {
  if (h.scored && h.score !== lastHud.score) {
    const el = $('hud-score');
    el.textContent = h.score.toLocaleString();
    el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
  }
  if (h.bonus !== lastHud.bonus) $('hud-streak').textContent = h.bonus > 1 ? `Streak bonus ×${h.bonus.toFixed(1)}` : '';
  if (h.stars !== lastHud.stars) [...$('hud-stars').children].forEach((s, i) => s.classList.toggle('on', i < h.stars));
  if (state.camera) $('cam-match').style.width = `${Math.round(h.match * 100)}%`;
  $('hud-progress').style.width = `${(h.progress * 100).toFixed(2)}%`;
  $('cam-warn').hidden = h.bodyVisible;
  lastHud = h;
}

function endGame() {
  state.game?.stop();
  state.game = null;
  audio().resume();
}

async function setPaused(p) {
  if (!state.game || state.game.ended) return;
  if (p) await state.game.pause(); else await state.game.resume();
  $('pause-overlay').hidden = !p;
}
$('pause').onclick = () => setPaused(true);
$('resume').onclick = () => setPaused(false);
$('restart').onclick = () => { endGame(); startGame(); };
$('quit').onclick = () => { endGame(); releaseCamera(); showLevel(); };
$('start').onclick = startGame;
window.addEventListener('keydown', (e) => {
  if ($('screen-game').hidden) return;
  if (e.code === 'Escape' || e.code === 'Space') { e.preventDefault(); setPaused($('pause-overlay').hidden); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden && state.game) setPaused(true); });

function releaseCamera() {
  state.camera?.stop();
  state.camera = null;
}

// --- Results -----------------------------------------------------------------
function showResults(r) {
  state.game = null;
  $('rs-song').textContent = state.name;
  const stats = $('rs-stats');
  stats.innerHTML = '';
  const add = (k, v) => { const d = document.createElement('div'); d.innerHTML = '<dt></dt><dd></dd>'; d.children[0].textContent = k; d.children[1].textContent = v; stats.append(d); };
  if (r.scored) {
    const pct = Math.round(r.percent);
    $('rs-rank').textContent = rankFor(pct);
    $('rs-rank').hidden = false;
    $('rs-stars').hidden = false;
    [...$('rs-stars').children].forEach((s, i) => { s.classList.remove('on'); setTimeout(() => s.classList.toggle('on', i < r.stars), 350 + i * 220); });
    drawSections(r.sections);
    const prev = Number(localStorage.getItem(bestKey()) || 0);
    $('rs-headline').textContent = pct > prev && prev > 0 ? `${pct}% in sync. New best!` : `${pct}% in sync`;
    if (pct > prev) localStorage.setItem(bestKey(), String(pct));
    add('Score', '0');
    countUp(stats.lastElementChild.children[1], r.score);
    add('Flawless', r.counts.Flawless);
    add('Solid', r.counts.Solid);
    add('Close', r.counts.Close);
    add('Missed', r.counts.Missed);
    add('Best run', `${r.bestStreak} in a row`);
  } else {
    $('rs-rank').hidden = true;
    $('rs-stars').hidden = true;
    $('rs-sections').hidden = $('rs-sections-note').hidden = true;
    $('rs-headline').textContent = `${r.moves} moves danced`;
    add('Mode', 'Follow along, no scoring');
  }
  show('results');
}
function countUp(el, to) {
  const t0 = performance.now();
  const tick = (now) => {
    const u = Math.min(1, (now - t0) / 1100);
    el.textContent = Math.round(to * (1 - (1 - u) ** 3)).toLocaleString();
    if (u < 1 && !$('screen-results').hidden) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// One bar per part of the song, coloured like the timeline, as tall as it went well.
function drawSections(sections) {
  const c = $('rs-sections');
  c.hidden = $('rs-sections-note').hidden = sections.length < 2;
  if (c.hidden) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = c.clientWidth || 520, H = c.clientHeight || 90;
  c.width = W * dpr; c.height = H * dpr;
  const g = c.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const bw = W / sections.length;
  sections.forEach((s, i) => {
    const k = s.of ? s.got / s.of : 0;
    g.fillStyle = 'rgba(22, 19, 15, 0.12)';
    g.fillRect(i * bw + 2, 0, bw - 4, H);
    const col = PALETTES[(s.cluster + 1) % PALETTES.length].bg;
    g.fillStyle = col === '#F4EFE6' ? '#8A8378' : col;
    g.fillRect(i * bw + 2, H - Math.max(3, k * H), bw - 4, Math.max(3, k * H));
  });
}
$('again').onclick = startGame;
$('tune').onclick = () => { releaseCamera(); showLevel(); };
$('new-song').onclick = () => { releaseCamera(); show('home'); };

// --- Live previews -------------------------------------------------------------
// Dancers on the home page, and on the song page this song's own routine in the
// chosen scene. Only one runs at a time, and none while the game is on.
const calmMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
let preview = null, previewKey = '', previewTimer = 0;
function stopPreview() { clearTimeout(previewTimer); preview?.stop(); preview = null; previewKey = ''; }
function openPreview(key, make) {
  if (key === previewKey) return;
  stopPreview();
  previewKey = key;
  previewTimer = setTimeout(() => {
    try { preview = make(); if (calmMotion) preview.freeze(); }
    catch (err) { console.warn('No live preview:', err); }
  }, 60);
}
const HOME_SCENES = ['disco', 'space', 'love', 'forest', 'snow', 'city'];
const homePick = Math.floor(Math.random() * HOME_SCENES.length);
function homePreview() {
  openPreview('home', () => {
    const analysis = madeUpSong({ seed: 11 + homePick });
    return new Preview($('home-art'), { theme: HOME_SCENES[homePick], analysis, level: demoLevel(analysis, 'pop'), quality: state.quality, rest: 9 });
  });
}
function songPreview() {
  const { analysis, level } = state, theme = themeId();
  if ($('screen-level').hidden || !level) return;
  const palette = scenePalette();
  $('pv-label').textContent = `${ENVS[theme].label}, ${STYLES[level.style].label.toLowerCase()} style`;
  openPreview([analysis.seed, theme, state.look, palette, state.quality, state.difficulty, level.style, state.plan?.why, level.targets.length].join('|'), () => {
    // Start at the song's liveliest part and show two phrases of it.
    const { phrases, beats } = analysis;
    let best = 0;
    phrases.forEach((p, i) => { if (!p.silent && p.intensity > phrases[best].intensity + 0.02) best = i; });
    const end = phrases[Math.min(phrases.length - 1, best + 1)].endBeat;
    return new Preview($('lv-preview'), { theme, analysis, level, look: state.look, quality: state.quality, palette, from: beats[phrases[best].startBeat], to: beats[Math.min(beats.length - 1, end)] });
  });
}
const scenePalette = () => (state.themeChoice === 'auto' && state.plan ? state.plan.look : null);
show('home');

// Dev helper: ?song=/file.wav loads a same-origin file straight away.
const devSong = new URLSearchParams(location.search).get('song');
if (devSong && devSong.startsWith('/')) {
  loadSong(devSong.split('/').pop().replace(/\.[^.]+$/, ''), async () => audio().decodeAudioData(await (await fetch(devSong)).arrayBuffer()));
}
