// WebGL stage: post-processing, the lead dancer and backup dancers, crowd,
// beat ring, camera work, and the lighting direction that follows the song.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Dancer, DANCER_H, makeStudio } from './dancer3d.js';
import { Footing } from './footing.js';
import { solve, mirrorPose, HAND_L, HAND_R } from './figure.js';
import { ENVS } from './envs.js';
import { C, hdr, fireworks, pool, beam, live } from './fx/kit.js';
import { trail, sparks, shadows, crowd } from './fx/dance.js';

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Final look: a touch of lens fringe on hits, richer contrast, vignette and grain.
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, flash: { value: 0 }, vig: { value: 1 }, hit: { value: 0 }, time: { value: 0 }, tint: { value: new THREE.Color('#fff') } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float flash, vig, hit, time; uniform vec3 tint; varying vec2 vUv;
    void main(){ vec2 q = vUv - 0.5; float r2 = dot(q, q);
      vec2 o = q*r2*(0.003 + 0.012*hit);
      vec3 c = vec3(texture2D(tDiffuse, vUv + o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - o).b);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = max(vec3(0.0), mix(vec3(l), c, 1.10));
      c *= mix(0.86, 1.06, smoothstep(0.0, 0.5, l));
      c *= mix(1.0, smoothstep(0.85, 0.25, length(q*vec2(1.0, 0.85))), 0.5*vig);
      c += tint*flash*0.18;
      c += (fract(sin(dot(vUv + fract(time), vec2(12.9898, 78.233)))*43758.5453) - 0.5)*0.012*(0.3 + l);
      gl_FragColor = vec4(c, 1.0); }`,
};

// Backup dancers: [scale, mirrored]
const BACKUPS = [[0.94, true], [0.94, false], [0.9, false], [0.9, true]];
// Formations the backups move between, one per phrase: [x, z] for each, and
// how far behind the lead (in beats) each one dances, for a ripple.
const FORMS = [
  { at: [[-1.55, -1.0], [1.55, -1.0], [-3.0, -1.9], [3.0, -1.9]] },
  { at: [[-1.2, -1.5], [1.2, -1.5], [-2.5, -0.5], [2.5, -0.5]] },
  { at: [[-1.5, -0.5], [1.5, -0.5], [-2.85, -0.8], [2.85, -0.8]], delay: [0.25, 0.25, 0.5, 0.5] },
  { at: [[-1.7, -0.5], [1.7, -1.5], [-3.0, -1.6], [2.9, -0.4]] },
];
// Nobody lands exactly together: [seconds behind the lead, how big they move].
const FEEL = [[0.018, 1.0], [0.035, 0.94], [0.05, 1.04], [0.028, 0.97]];
const mirrored = (p) => { const m = mirrorPose(p); m.rx = -p.rx; m.rz = p.rz; m.ax = -p.ax; m.az = p.az; return m; };
const damp = (cur, vel, to, w, dt) => { const a = w * w * (to - cur) - 2 * w * vel; vel += a * dt; return [cur + vel * dt, vel]; };
// Camera set-ups: [distance, height, side angle, look-at height]
const SHOTS = [[5.2, 1.3, 0, 1.05], [5.8, 1.7, 0.22, 1.0], [4.7, 0.75, -0.16, 1.1], [5.6, 1.25, -0.24, 1.05], [5.0, 1.5, 0.12, 1.0]];

export class Stage3D {
  // `look` picks another palette and set of props for the same song and scene.
  // `quality`: 'auto' lowers the resolution if the computer can't keep up, 'low' starts low and drops reflections.
  // `palette` (0-2) names the scene's colour mood outright instead of reading it from the music.
  constructor(canvas, themeId, analysis, { look = 0, quality = 'auto', palette = null } = {}) {
    const env = ENVS[themeId] || ENVS.city;
    const r = rng((analysis.seed ^ 0x51ed ^ Math.imul(look, 0x9e3779b1)) >>> 0);
    this.quality = quality;
    this.pr = Math.min(quality === 'low' ? 1 : 1.5, window.devicePixelRatio || 1);
    this.slow = 0; this.wall = null; this.checkAt = 0;
    const mood = analysis.mood || { energy: 0.6, bright: 0.5 };
    const m = 0.6 * mood.energy + 0.4 * mood.bright;
    let pi = m < 0.42 ? 0 : m < 0.64 ? 1 : 2;
    if (analysis.seed % 5 === 0) pi = (pi + 1) % 3;
    if (palette != null) pi = palette;
    pi += look;
    const pal = { ...env.palettes[pi % env.palettes.length] };
    const shift = (r() - 0.5) * 0.07;
    pal.g = pal.g.map((c) => '#' + C(c).offsetHSL(shift, 0, 0).getHexString());
    this.pal = pal;

    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene = new THREE.Scene();
    this.scene.background = C(pal.fog[0]);
    this.scene.fog = new THREE.Fog(pal.fog[0], pal.fog[1], pal.fog[2]);
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 700);

    this.hemi = new THREE.HemisphereLight(pal.hemi[0], pal.hemi[1], pal.hemi[2]);
    const key = new THREE.DirectionalLight(pal.key[0], pal.key[1]);
    key.position.set(...(pal.keyDir || [-4, 8, -6]));
    this.accentLight = new THREE.PointLight('#fff', 0, 26, 1.6);
    this.accentLight.position.set(0, 3.2, 1.5);
    this.scene.add(this.hemi, key, this.accentLight);

    // Scene.
    this.updaters = [];
    this.fw = fireworks(this.scene, r);
    const info = env.build({ scene: this.scene, r, pal, mood, fw: this.fw, on: (fn) => this.updaters.push(fn) }) || {};
    this.exposure = info.exposure ?? 1;

    // Dancers.
    // Added light is held back in scenes that are bright already.
    this.soft = Math.max(0.35, Math.min(1, 1.55 - 0.45 * pal.hemi[2] * pal.key[1]));
    this.studio = makeStudio();
    this.studio.skyC.value.set(pal.hemi[0]).multiplyScalar(0.55 * pal.hemi[2]);
    this.studio.floorC.value.set(pal.hemi[1]).multiplyScalar(0.7);
    this.studio.keyC.value.set(pal.key[0]).multiplyScalar(0.55 + 0.35 * pal.key[1]);
    this.reflective = !!info.reflect && quality !== 'low';
    const make = (color, opts) => {
      const d = new Dancer({ color, studio: this.studio, reflect: this.reflective, ...opts });
      const root = new THREE.Group();
      root.add(d.group); if (d.mirror) root.add(d.mirror);
      this.scene.add(root);
      return { d, root, on: 0, foot: new Footing(), J: null };
    };
    const deep = (c, l = 0.2) => { const h = {}; const q = C(c); q.getHSL(h); return '#' + q.setHSL(h.h, Math.min(0.85, h.s * 0.95), l).getHexString(); };
    this.lead = make(pal.lead || pal.g[0], { hands: true, kind: 0, outfit: deep(pal.g[2], 0.3) });
    this.lead.on = 1;
    const others = [pal.g[1], pal.g[2], pal.g[2], pal.g[1]];
    this.backups = BACKUPS.map(([s, mir], i) => { const b = make(others[i], { kind: i + 1, outfit: deep(others[i], 0.13) }); [b.x, b.z] = FORMS[0].at[i]; b.s = s; b.mir = mir; b.color = others[i]; b.root.visible = false; return b; });
    this.shadows = shadows(this.scene, 5 * 3);
    this.trails = [HAND_L, HAND_R].map((c) => trail(this.scene, c));
    this.sparks = sparks(this.scene);
    this.live = live(this.scene); this.beatAt = 0; this.lastBeat = -1;
    this.spot = beam(this.scene, '#fff', 9, 1.5, 0.1);
    this.spot.position.y = 9; this.spot.renderOrder = 5;
    this.beatDur = 60 / analysis.bpm;
    this.hist = [];
    this.maxBackups = info.backups ?? 4;

    // Beat ring and a pool of light under the lead.
    const ringMat = () => new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
    this.rings = [[0.78, 0.82], [1.08, 1.1]].map(([a, b]) => { const mesh = new THREE.Mesh(new THREE.RingGeometry(a, b, 72), ringMat()); mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0.035; mesh.renderOrder = 3; this.scene.add(mesh); return mesh; });
    // Shockwaves for scored moves.
    this.shocks = [0, 1, 2].map(() => { const mesh = new THREE.Mesh(new THREE.RingGeometry(0.965, 1.0, 96), ringMat()); mesh.rotation.x = -Math.PI / 2; mesh.position.y = 0.045; mesh.renderOrder = 4; mesh.visible = false; mesh.userData = { age: 9, k: 1, c: C('#fff') }; this.scene.add(mesh); return mesh; });
    this.hitGlow = 0; this.goldK = 0; this._gold = C('#FFC531'); this._lead = new THREE.Color();
    this.pool = pool(this.scene, '#fff', 4.5, [0, 0.04, 0], 0.5);
    this.pool.renderOrder = 3;
    this.crowd = info.crowd === false ? null : crowd(this.scene, r, pal.g);

    // Post-processing.
    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: { low: 0, high: 4 }[quality] ?? 2 }));
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.5, 1.0);
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());

    this.accent = C(pal.g[0]); this.accent2 = C(pal.g[1]);
    this._ta = new THREE.Color(); this._tb = new THREE.Color();
    this.I = 0.3; this.flash = 0; this.lastCluster = null; this.lastBar = -1; this.last = null;
    this.cam = { d: 6.4, y: 1.7, a: 0.3, ly: 1.05, vd: 0, vy: 0, va: 0, vl: 0, x: 0 };
    this.phraseAt = 0; this.lastPhrase = -1; this.kick = 0;
    this.w = 0; this.h = 0;
  }

  // A scored move: a ring of light bursts out from under the lead.
  hit(color, strength = 1) {
    const s = this.shocks.reduce((a, b) => (b.userData.age > a.userData.age ? b : a));
    s.userData.age = 0; s.userData.k = strength; s.userData.c.set(color);
    this.hitGlow = Math.max(this.hitGlow, strength);
    if (strength > 0.5) for (const h of this.lead.d.handWorld) this.sparks.fire(h, color, strength);
  }

  render({ t, pose, pulse, intensity, cluster, beat, phrase = 0, gold = 0, formation = null }) {
    const c = this.canvas;
    const w = c.clientWidth, h = c.clientHeight;
    // Running slowly? Render fewer pixels.
    const now = performance.now();
    const ms = this.wall == null ? 16 : Math.min(100, now - this.wall);
    this.wall = now;
    this.slow += (ms - this.slow) * 0.05;
    if (this.quality !== 'high' && now > this.checkAt) {
      this.checkAt = now + 2500;
      if (this.slow > 24 && this.pr > 0.7) {
        this.pr = Math.max(0.7, this.pr - 0.25); this.w = 0;
        if (this.pr <= 1) for (const rt of [this.composer.renderTarget1, this.composer.renderTarget2]) if (rt.samples) { rt.samples = 0; rt.dispose(); }
      }
    }
    if (w !== this.w || h !== this.h) {
      this.w = w; this.h = h;
      const pr = this.pr;
      this.renderer.setPixelRatio(pr);
      this.renderer.setSize(w, h, false);
      this.composer.setPixelRatio(pr);
      this.composer.setSize(w, h);
      this.camera.aspect = w / Math.max(1, h);
      this.camera.updateProjectionMatrix();
    }
    const jump = this.last == null || Math.abs(t - this.last) > 0.3;
    const dt = this.last == null ? 0 : Math.min(0.1, Math.max(0, t - this.last));
    this.last = t;
    const k = Math.min(1, dt * 2.2);
    this.I += (intensity - this.I) * (dt ? k : 1);
    const I = this.I;

    // Section changes: new accent colours and a flash of light.
    const g = this.pal.g;
    const ci = Math.max(0, cluster);
    if (cluster !== this.lastCluster) { if (this.lastCluster != null) this.flash = 1; this.lastCluster = cluster; }
    this.flash = Math.max(0, this.flash - dt * 1.8);
    this._ta.set(g[ci % 3]).offsetHSL(Math.floor(ci / 3) * 0.08, 0, 0);
    this._tb.set(g[(ci + 1) % 3]).offsetHSL(Math.floor(ci / 3) * 0.08, 0, 0);
    this.accent.lerp(this._ta, dt ? Math.min(1, dt * 5) : 1);
    this.accent2.lerp(this._tb, dt ? Math.min(1, dt * 5) : 1);
    const bar = beat >= 0 ? Math.floor(beat / 4) : -1;
    const down = bar !== this.lastBar;
    this.lastBar = bar;

    // Dancers.
    const squash = 1 - 0.03 * pulse;
    this.hitGlow = Math.max(0, this.hitGlow - dt * 3);
    this.goldK += (gold - this.goldK) * (dt ? Math.min(1, dt * 6) : 1);
    const glowK = 1.15 + 0.4 * I + 0.35 * pulse * I + 0.5 * this.hitGlow + 0.35 * this.goldK;
    const st = this.studio;
    st.time.value = t; st.pulse.value = pulse; st.accent.value.copy(this.accent).multiplyScalar(0.55 + 0.55 * I + 0.5 * this.flash);
    if (beat !== this.lastBeat) { this.lastBeat = beat; this.beatAt = t; }
    const lv = this.live;
    lv.time.value = t; lv.pulse.value = pulse; lv.beatT.value = Math.max(0, t - this.beatAt); lv.amt.value = (0.25 + I) * this.soft; lv.accent.value.copy(this.accent);
    this.shadows.begin();
    // Each dancer stands at (x, z) plus the choreography's travel, with feet planted.
    const set = (o, p, x, z, s, on = 1) => {
      const unit = DANCER_H * s;
      const J = o.J = solve(p);
      o.foot.apply(J, x / unit + p.rx, z / unit + p.rz, x / unit + p.ax, z / unit + p.az, dt, jump);
      o.root.position.set(x + p.rx * unit, 0, z + p.rz * unit);
      o.d.apply(J, { dt, root: o.root.position, scale: s, snap: jump });
      o.d.group.scale.y = squash; if (o.d.mirror) o.d.mirror.scale.y = -squash;
      const rx = o.root.position.x, rz = o.root.position.z;
      this.shadows.add(rx + J.hipC[0] * unit, rz, 1.25 * s, 0.4 * on);
      for (const a of J.ankle) this.shadows.add(rx + a[0] * unit, rz + (a[2] + 0.03) * unit, 0.52 * s, on * 0.75 * Math.max(0, 1 - a[1] * 6));
    };
    if (pose.rx == null) { pose.rx = pose.rz = pose.ax = pose.az = 0; }
    set(this.lead, pose, 0, 0, 1);
    const lx = this.lead.root.position.x, lz = this.lead.root.position.z;
    if (jump) this.hist.length = 0;
    this.hist.push({ t, p: { ...pose } });
    while (this.hist.length > 2 && this.hist[1].t < t - 1.5) this.hist.shift();
    const past = (delay) => { let i = this.hist.length - 1; while (i > 0 && this.hist[i].t > t - delay) i--; return this.hist[i].p; };
    const form = FORMS[(formation ?? Math.max(0, phrase)) % FORMS.length];
    const wantBackups = I < 0.38 ? 0 : I < 0.62 ? 2 : 4;
    this.backups.forEach((b, i) => {
      const on = i < Math.min(wantBackups, this.maxBackups) ? 1 : 0;
      b.on = Math.max(0, Math.min(1, b.on + Math.sign(on - b.on) * Math.min(Math.abs(on - b.on), dt * 1.1)));
      b.root.visible = b.on > 0.001;
      if (!b.root.visible) return;
      b.root.scale.setScalar(b.s); b.d.u.reveal.value = b.on;
      // Walk to this phrase's place in the formation.
      const tx = form.at[i][0] * Math.max(0.68, Math.min(1, this.camera.aspect / 1.3)), tz = form.at[i][1];
      const gx = tx - b.x, gz = tz - b.z, gap = Math.hypot(gx, gz);
      if (gap > 1e-3) { const go = Math.min(1, (2.4 * dt) / gap, dt * 4); b.x += gx * go; b.z += gz * go; }
      const [late, big] = FEEL[i];
      const p = { ...past((form.delay ? form.delay[i] * this.beatDur : 0) + late) };
      for (const key of ['lean', 'twist', 'sway', 'pitch']) p[key] *= big;
      b.d.setColor(b.color, 0.35 + 0.2 * I + 0.2 * pulse * I);
      set(b, b.mir ? mirrored(p) : p, b.x, b.z, b.s, b.on);
    });
    this.shadows.end();
    this.lead.d.setColor(this._lead.set(this.pal.lead || this.pal.g[0]).lerp(this._gold, this.goldK), glowK);
    for (const s of this.shocks) {
      const u = s.userData; u.age += dt;
      s.visible = u.age < 0.6;
      if (!s.visible) continue;
      const a = u.age / 0.6;
      s.position.x = lx; s.position.z = lz;
      s.scale.setScalar(0.9 + (1.6 + 1.6 * u.k) * (1 - (1 - a) ** 3));
      s.material.color.copy(u.c).multiplyScalar(3.2 * u.k * (1 - a));
      s.material.opacity = 1 - a;
    }

    this.pool.position.x = lx; this.pool.position.z = lz;
    this.live.lead.value.set(lx, lz);
    this.spot.position.x = lx; this.spot.position.z = lz;
    this.spot.material.uniforms.color.value.copy(this.accent).lerp(this._gold, this.goldK).multiplyScalar(1.1);
    this.spot.material.uniforms.opacity.value = (0.03 + 0.07 * I + 0.05 * pulse * I + 0.12 * this.goldK) * this.soft ** 2;
    this.rings.forEach((m, i) => {
      m.position.x = lx; m.position.z = lz;
      m.scale.setScalar(1 + (i ? 0.16 : 0.08) * pulse);
      m.material.color.copy(this.accent).lerp(this._gold, this.goldK).multiplyScalar((1.2 + 2.2 * pulse) * this.soft);
      m.material.opacity = 0.5 + 0.5 * pulse;
    });
    this.pool.material.color.copy(this.accent).multiplyScalar((0.25 + 0.5 * pulse * I) * this.soft);
    this.accentLight.color.copy(this.accent);
    this.accentLight.intensity = (14 + 60 * I * (0.5 + 0.5 * pulse) + 40 * this.flash) * this.soft;
    this.crowd?.(pulse, Math.max(0, I * 1.5 - 0.35), t, dt, I, this.accent);

    // Scene.
    const f = { t, dt, pulse, beat, down, I, accent: this.accent, accent2: this.accent2, flash: this.flash, chorus: I > 0.68 };
    for (const fn of this.updaters) fn(f);
    this.fw.update(dt);

    // Camera: a new set-up each phrase, wider when the backups are on.
    const shot = SHOTS[phrase % SHOTS.length];
    const wide = this.backups[2].on > 0.3 ? (this.camera.aspect > 1.5 ? 1.0 : 1.7) : this.backups[0].on > 0.3 ? 0.9 : 0;
    const narrow = this.camera.aspect < 1.2 ? (1.2 / this.camera.aspect) ** 0.6 : 1;
    // It drifts in slowly over the phrase and gives a little on every hit.
    if (phrase !== this.lastPhrase) { this.lastPhrase = phrase; this.phraseAt = t; }
    const drift = Math.min(1, Math.max(0, t - this.phraseAt) / 9);
    const cam = this.cam;
    const goal = { d: (shot[0] + wide) * Math.min(1.8, narrow) * (1.05 - 0.09 * drift), y: shot[1] + wide * 0.15 + (0.12 - 0.24 * drift) * (phrase % 2 ? 1 : -1), a: shot[2] * (1.15 - 0.45 * drift), l: shot[3] + 0.12 + 0.3 * Math.max(0, 1.1 - this.camera.aspect) };
    if (jump) { cam.d = goal.d; cam.y = goal.y; cam.a = goal.a; cam.ly = goal.l; cam.vd = cam.vy = cam.va = cam.vl = 0; cam.x = lx * 0.5; }
    else {
      [cam.d, cam.vd] = damp(cam.d, cam.vd, goal.d, 2.1, dt); [cam.y, cam.vy] = damp(cam.y, cam.vy, goal.y, 2.0, dt);
      [cam.a, cam.va] = damp(cam.a, cam.va, goal.a, 1.7, dt); [cam.ly, cam.vl] = damp(cam.ly, cam.vl, goal.l, 2.0, dt);
      cam.x += (lx * 0.5 - cam.x) * Math.min(1, dt * 4);
    }
    const a = cam.a + Math.sin(t * 0.17) * 0.07;
    const d = cam.d - (0.12 * pulse * I + 0.10 * this.hitGlow);
    const hand = 0.012 * (0.5 + I);
    this.camera.position.set(Math.sin(a) * d + hand * Math.sin(t * 1.3), Math.max(0.35, cam.y + Math.sin(t * 0.11) * 0.08 + hand * Math.sin(t * 1.7 + 1)), Math.cos(a) * d);
    this.camera.lookAt(cam.x, cam.ly, 0);
    this.camera.rotateZ(0.006 * Math.sin(t * 0.4) * (0.5 + I));
    this.cameraHook?.(this.camera);
    this.trails.forEach((tr, i) => tr.update(this.lead.d.handWorld[i], t, this.camera, 0.35 + 0.65 * I, jump));
    this.sparks.update(dt, h * this.pr * 1.4);

    this.renderer.toneMappingExposure = this.exposure * (0.72 + 0.2 * I + 0.2 * this.flash);
    this.bloom.strength = 0.45 + 0.25 * I + 0.15 * pulse * I + 0.3 * this.flash;
    this.grade.uniforms.flash.value = this.flash;
    this.grade.uniforms.hit.value = this.hitGlow;
    this.grade.uniforms.time.value = t % 10;
    this.grade.uniforms.tint.value.copy(this.accent);
    this.composer.render();
  }

  dispose() {
    for (const o of [this.lead, ...this.backups]) o.d.dispose();
    this.scene.traverse((o) => {
      if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) m.dispose();
    });
    this.composer.dispose?.();
    // The next stage may reuse this canvas: leave its upload settings at their defaults.
    const gl = this.renderer.getContext();
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    this.renderer.dispose();
  }
}

