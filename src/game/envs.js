// The eight 3D scenes. Each has three colour palettes (picked from the song's
// mood) and a set of optional modules; every song draws its own subset and
// layout from its seed, so two songs in the same scene still look different.
// Every frame a scene receives { t, dt, pulse, beat, down, I, accent,
// accent2, flash, chorus } so its lights and props can follow the music.
import * as THREE from 'three';
import { C, hdr, NOISE, sky, glow, pool, particles, beam, tileFloor, ground, water, lava, ridge, stringLights, neon, noiseTexture } from './fx/kit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...o });
const glowMat = (color, k = 2) => new THREE.MeshBasicMaterial({ color: hdr(color, k), fog: false });
const pickN = (r, list, n) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); };
const mesh = (parent, geo, mat, pos, scale) => { const m = new THREE.Mesh(geo, mat); if (pos) m.position.set(...pos); if (scale) m.scale.set(...scale); parent.add(m); return m; };

// Random spot on a ring around the dancers, keeping the camera's view clear.
function spot(r, min, max, clear = 5) {
  for (;;) {
    const a = r() * Math.PI * 2, d = min + r() * (max - min);
    const x = Math.sin(a) * d, z = Math.cos(a) * d;
    if (z > 1.5 && Math.abs(x) < clear + z * 0.35) continue;
    return [x, z];
  }
}
// A spot behind the dancers, inside the camera's view.
const backSpot = (r, min, max, spread = 1.1) => { const a = (r() - 0.5) * 2 * spread, d = min + r() * (max - min); return [Math.sin(a) * d, -Math.cos(a) * d]; };

function instanced(scene, geo, mat, n, each) {
  const m = new THREE.InstancedMesh(geo, mat, n);
  const d = new THREE.Object3D();
  for (let i = 0; i < n; i++) { d.position.set(0, 0, 0); d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1); each(d, i); d.updateMatrix(); m.setMatrixAt(i, d.matrix); }
  m.frustumCulled = false;
  scene.add(m);
  return m;
}

// Keeps shader clocks running.
const tick = (x, ...us) => x.on((f) => { for (const u of us) { if (u.time) u.time.value = f.t; if (u.pulse) u.pulse.value = f.pulse; if (u.beat) u.beat.value = Math.max(0, f.beat); } });
const skyOf = (x, extra = {}) => { const p = x.pal; const u = sky(x.scene, { top: p.top, mid: p.mid, bot: p.bot, moonDir: p.moonDir, moonC: hdr(p.moon || '#000', p.moonK ?? 1), moonSize: p.moonSize, ...extra }); tick(x, u); return u; };
const chorusFireworks = (x, y = 16, spread = 7) => x.on((f) => { if (f.down && f.chorus) { const [px, pz] = backSpot(x.r, 30, 55, 0.7); x.fw.fire([px, y + x.r() * 10, pz], x.pal.g[Math.floor(x.r() * 3)], spread + x.r() * 4); } });

// A rough standing stone: tapered, chipped, base at y = 0 once lifted by h / 2.
function monolith(r, w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d, 3, 5, 2), p = g.attributes.position, off = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join();
    if (!off.has(k)) off.set(k, [(r() - 0.5) * 0.13, (r() - 0.5) * 0.16, (r() - 0.5) * 0.1]);
    const o = off.get(k), t = 1 - 0.28 * (p.getY(i) / h + 0.5);
    p.setXYZ(i, p.getX(i) * t + o[0], p.getY(i) + o[1], p.getZ(i) * t + (p.getZ(i) > 0 ? Math.min(0, o[2]) : o[2]));
  }
  return g;
}

// ------------------------------------------------------------------ props --
function crystals(x, pos, color, n = 5, h = 1.6) {
  const g = new THREE.Group(); g.position.set(...pos); x.scene.add(g);
  const body = new THREE.MeshStandardMaterial({ color: C(color).multiplyScalar(0.25), emissive: C(color), emissiveIntensity: 0.7, flatShading: true, roughness: 0.3 });
  const line = new THREE.LineBasicMaterial({ color: hdr(color, 2) });
  for (let i = 0; i < n; i++) {
    const geo = new THREE.ConeGeometry(0.16 + x.r() * 0.2, h * (0.5 + x.r() * 0.8), 5);
    geo.translate(0, geo.parameters.height / 2, 0);
    const m = mesh(g, geo, body, [(x.r() - 0.5) * 0.9, 0, (x.r() - 0.5) * 0.9]);
    m.rotation.set((x.r() - 0.5) * 0.7, x.r() * 6, (x.r() - 0.5) * 0.7);
    m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), line));
  }
  glow(g, color, 2.6, [0, 0.5, 0], 0.5);
  return body;
}

function torch(x, pos, color, tall = 1.5) {
  mesh(x.scene, new THREE.CylinderGeometry(0.035, 0.05, tall, 6), std('#2a1a12'), [pos[0], pos[1] + tall / 2, pos[2]]);
  const f = glow(x.scene, color, 0.9, [pos[0], pos[1] + tall + 0.12, pos[2]], 2.4);
  pool(x.scene, color, 3, [pos[0], pos[1] + 0.03, pos[2]], 0.35);
  const ph = x.r() * 9;
  x.on(({ t, pulse }) => f.scale.setScalar(0.8 + 0.18 * Math.sin(t * 13 + ph) + 0.25 * pulse));
}

function palm(x, px, pz, s, leafC) {
  const g = new THREE.Group(); g.position.set(px, 0, pz); g.scale.setScalar(s); x.scene.add(g);
  const bend = (x.r() - 0.5) * 2.4;
  const curve = new THREE.QuadraticBezierCurve3(V(0, 0, 0), V(bend * 0.25, 2.6, 0), V(bend, 4.8, 0));
  mesh(g, new THREE.TubeGeometry(curve, 10, 0.13, 6), std('#3a2a1e'));
  const crown = new THREE.Group(); crown.position.set(bend, 4.8, 0); g.add(crown);
  const leafGeo = new THREE.PlaneGeometry(0.6, 2.8, 1, 8);
  const p = leafGeo.attributes.position;
  for (let i = 0; i < p.count; i++) { const v = (p.getY(i) + 1.4) / 2.8; p.setX(i, p.getX(i) * (1 - v * 0.9)); p.setZ(i, -v * v * 1.3); p.setY(i, v * 2.6); }
  leafGeo.computeVertexNormals();
  const lm = std(leafC, { side: THREE.DoubleSide });
  for (let k = 0; k < 9; k++) { const l = mesh(crown, leafGeo, lm); l.rotation.order = 'YXZ'; l.rotation.set(0.95 + x.r() * 0.35, (k / 9) * Math.PI * 2, 0); }
  mesh(crown, new THREE.SphereGeometry(0.2, 6, 5), std('#2a1a12'));
  const ph = x.r() * 6;
  x.on(({ t, pulse }) => { crown.rotation.z = Math.sin(t * 0.9 + ph) * 0.05 + pulse * 0.03; crown.rotation.x = Math.sin(t * 0.7 + ph) * 0.04; });
  return V(px + bend * s, 4.8 * s, pz);
}

function pines(x, n, min, max, leaf, snowC, lights) {
  const spots = Array.from({ length: n }, () => [...spot(x.r, min, max), 0.8 + x.r() * 1.1]);
  instanced(x.scene, new THREE.CylinderGeometry(0.14, 0.2, 1.4, 6), std('#2a1d14'), n, (d, i) => { d.position.set(spots[i][0], 0.7 * spots[i][2], spots[i][1]); d.scale.setScalar(spots[i][2]); });
  for (let k = 0; k < 4; k++) {
    instanced(x.scene, new THREE.ConeGeometry(1.5 - k * 0.32, 1.7, 7), std(leaf, { emissive: C(leaf).multiplyScalar(0.55) }), n, (d, i) => { d.position.set(spots[i][0], (1.7 + k * 0.95) * spots[i][2], spots[i][1]); d.scale.setScalar(spots[i][2]); d.rotation.y = k; });
    if (snowC) instanced(x.scene, new THREE.ConeGeometry(1.1 - k * 0.26, 0.7, 7), std(snowC, { roughness: 1 }), n, (d, i) => { d.position.set(spots[i][0], (2.25 + k * 0.95) * spots[i][2], spots[i][1]); d.scale.setScalar(spots[i][2]); d.rotation.y = k; });
  }
  if (lights) {
    const near = spots.filter((s) => Math.hypot(s[0], s[1]) < 22).slice(0, 14);
    const bulbs = instanced(x.scene, new THREE.SphereGeometry(0.06, 6, 5), new THREE.MeshBasicMaterial({ fog: false }), near.length * 12, (d, i) => {
      const s = near[Math.floor(i / 12)], k = (i % 12) / 12, rad = (1.4 - k * 1.2) * s[2];
      d.position.set(s[0] + Math.sin(k * 14) * rad, (1.3 + k * 3.6) * s[2], s[1] + Math.cos(k * 14) * rad);
    });
    for (let i = 0; i < near.length * 12; i++) bulbs.setColorAt(i, hdr(lights[i % lights.length], 2.5));
  }
  return spots;
}

let heartGeo = null;
function heart() {
  if (heartGeo) return heartGeo;
  const s = new THREE.Shape();
  s.moveTo(0, -0.9); s.bezierCurveTo(-1.7, 0.1, -1.0, 1.3, 0, 0.5); s.bezierCurveTo(1.0, 1.3, 1.7, 0.1, 0, -0.9);
  heartGeo = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelSize: 0.14, bevelThickness: 0.14, bevelSegments: 2, curveSegments: 10 });
  heartGeo.center();
  return heartGeo;
}
const heartPts = (s = 1, n = 40) => Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2; return [s * 16 * Math.sin(t) ** 3 / 16, s * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16]; });
const ringPts = (rad, n = 24) => Array.from({ length: n }, (_, i) => [Math.sin((i / n) * Math.PI * 2) * rad, Math.cos((i / n) * Math.PI * 2) * rad]);
const polyPts = (rad, sides, rot = 0) => Array.from({ length: sides * 4 }, (_, i) => { const k = i / 4, a0 = (Math.floor(k) / sides) * Math.PI * 2 + rot, a1 = ((Math.floor(k) + 1) / sides) * Math.PI * 2 + rot, f = k % 1; return [(Math.sin(a0) * (1 - f) + Math.sin(a1) * f) * rad, (Math.cos(a0) * (1 - f) + Math.cos(a1) * f) * rad]; });

// Instanced tower blocks whose windows are drawn in the shader and switch on
// as the music builds.
function skyline(x, n, min, max, hMin, hMax, baseY, o) {
  const u = { wall: { value: C(o.wall) }, warm: { value: hdr(o.warm, 0.8) }, cool: { value: hdr(o.cool, 0.8) }, fogC: { value: C(x.pal.fog[0]) }, lit: { value: 0.3 }, fogNear: { value: 40 }, fogFar: { value: 260 } };
  const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: u, fog: false,
    vertexShader: 'varying vec3 vP; varying vec3 vN; varying float vId; varying float vD; void main(){ vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vP = position*sc; vN = normal; vId = instanceMatrix[3].x*0.13 + instanceMatrix[3].z*0.07; vec4 mv = modelViewMatrix*instanceMatrix*vec4(position,1.0); vD = -mv.z; gl_Position = projectionMatrix*mv; }',
    fragmentShader: `uniform vec3 wall, warm, cool, fogC; uniform float lit, fogNear, fogFar; varying vec3 vP; varying vec3 vN; varying float vId; varying float vD;
      ${NOISE}
      void main(){ vec3 col = wall;
        if (abs(vN.y) < 0.5) { vec2 uv = abs(vN.x) > 0.5 ? vP.zy : vP.xy; vec2 gq = uv/vec2(1.5, 2.1) + floor(vId*37.0); vec2 c = floor(gq); vec2 f = fract(gq);
          float win = step(0.24, f.x)*step(f.x, 0.76)*step(0.28, f.y)*step(f.y, 0.78);
          float on = step(hash(c), lit*(0.6 + 0.8*hash(vec2(floor(vId*91.0), 3.0))));
          col += mix(warm, cool, step(0.82, hash(c*1.7 + 3.0)))*win*on*(0.7 + 0.7*hash(c + 9.0)); }
        col = mix(col, fogC, smoothstep(fogNear, fogFar, vD)*0.9);
        gl_FragColor = vec4(col, 1.0); }`,
  });
  const tops = [];
  instanced(x.scene, geo, mat, n, (d) => {
    const [px, pz] = spot(x.r, min, max, 9);
    const h = hMin + x.r() * x.r() * (hMax - hMin), w = 6 + x.r() * 9;
    d.position.set(px, baseY, pz); d.scale.set(w, h - baseY, w * (0.7 + x.r() * 0.6)); d.rotation.y = x.r() < 0.3 ? x.r() : 0;
    tops.push([px, h, pz]);
  });
  x.on((f) => { u.lit.value = 0.1 + 0.42 * f.I + 0.08 * f.flash; });
  return tops;
}

// ------------------------------------------------------------------ scenes --
export const ENVS = {
  // ======================================================== CITY ROOFTOP ==
  city: {
    label: 'City rooftop',
    palettes: [
      { top: '#06071a', mid: '#1a1636', bot: '#4a2f55', fog: ['#221a36', 40, 300], hemi: ['#5a5a9a', '#1a1420', 0.9], key: ['#b9c4ff', 1.1], moon: '#dfe6ff', moonDir: [-0.5, 0.55, -1], moonSize: 0.035, g: ['#ffb45a', '#49e0d0', '#5b8cff'] },
      { top: '#030611', mid: '#0d1b3c', bot: '#1f5a78', fog: ['#10243c', 40, 300], hemi: ['#4a78a8', '#0d1420', 0.9], key: ['#a8e0ff', 1.1], moon: '#e8fbff', moonDir: [0.6, 0.5, -1], moonSize: 0.05, g: ['#49e0d0', '#ff5fa8', '#ffd36b'] },
      { top: '#12041c', mid: '#3d1050', bot: '#c2415a', fog: ['#3a1440', 40, 300], hemi: ['#a85a9a', '#1a0d1a', 1.0], key: ['#ffb0c8', 1.2], moon: '#ffd9a8', moonDir: [0.2, 0.16, -1], moonSize: 0.09, moonK: 1.4, g: ['#ff4fa3', '#ffb45a', '#7c5cff'] },
    ],
    build(x) {
      const { scene, r, pal, on } = x;
      skyOf(x, { stars: 1 });
      const floor = tileFloor(scene, { rect: [20, 14], radius: 40, pattern: 0, base: '#17141d', glow: '#bfa684', alpha: 0.8 });
      tick(x, floor);
      mesh(scene, new THREE.BoxGeometry(20.6, 70, 14.6), new THREE.MeshBasicMaterial({ color: '#07060b', fog: false }), [0, -37.1, 0]);
      // Parapet with an LED strip.
      const strip = glowMat(pal.g[0], 1.6);
      for (const [px, pz, w, d] of [[0, -7.15, 20.6, 0.3], [-10.15, 0, 0.3, 14.6], [10.15, 0, 0.3, 14.6]]) {
        mesh(scene, new THREE.BoxGeometry(w, 0.7, d), std('#12101a'), [px, 0.35, pz]);
        mesh(scene, new THREE.BoxGeometry(w, 0.05, d * 0.5), strip, [px, 0.73, pz]);
      }
      on((f) => strip.color.copy(f.accent).multiplyScalar(1 + 1.6 * f.pulse * f.I));
      const tops = skyline(x, 60, 44, 90, -6, 46, -70, { wall: '#0b0a12', warm: '#ffd9a0', cool: '#a8d0ff' });
      skyline(x, 90, 80, 230, 6, 90, -70, { wall: '#0d0b16', warm: '#ffd9a0', cool: '#a8d0ff' });

      const modules = {
        neon() {
          const shapes = [ringPts(1.5), polyPts(1.7, 3), polyPts(1.6, 4, Math.PI / 4), heartPts(1.7), polyPts(1.6, 6)];
          pickN(r, shapes, 3).forEach((pts, i) => {
            const g = new THREE.Group(); const [px, pz] = backSpot(r, 11, 15, 0.8);
            g.position.set(px, 3.2 + r() * 3, pz); g.lookAt(0, 2, 4); scene.add(g);
            const col = pal.g[i % 3];
            const tube = neon(g, pts, col, 0.06);
            if (r() < 0.6) neon(g, pts.map((p) => [p[0] * 0.7, p[1] * 0.7]), pal.g[(i + 1) % 3], 0.04);
            mesh(scene, new THREE.CylinderGeometry(0.05, 0.05, g.position.y, 5), std('#111'), [px, g.position.y / 2 - 1.6, pz]);
            glow(g, col, 6, [0, 0, -0.2], 0.3);
            on((f) => tube.material.color.copy(C(col)).multiplyScalar(1.6 + 1.8 * f.pulse * (0.3 + f.I)));
          });
        },
        antennas() {
          pickN(r, tops.filter((t) => t[1] > 14), 7).forEach(([px, h, pz], i) => {
            mesh(scene, new THREE.CylinderGeometry(0.08, 0.2, 9, 4), std('#15131c'), [px, h + 4.5, pz]);
            const s = glow(scene, '#ff3b3b', 2.4, [px, h + 9.2, pz], 2);
            on((f) => { s.material.opacity = 0.25 + 0.75 * (Math.sin(f.t * 2.4 + i) > 0.4 ? 1 : 0); });
          });
        },
        watertowers() {
          for (const sx of pickN(r, [-7.6, 7.6, -5, 5], 2)) {
            const g = new THREE.Group(); g.position.set(sx, 0, -5.4 - r()); scene.add(g);
            mesh(g, new THREE.CylinderGeometry(0.9, 0.9, 1.5, 10), std('#2a2330'), [0, 2.8, 0]);
            mesh(g, new THREE.ConeGeometry(1.0, 0.7, 10), std('#1d1824'), [0, 3.9, 0]);
            for (let k = 0; k < 4; k++) mesh(g, new THREE.CylinderGeometry(0.05, 0.05, 2.1, 4), std('#15121a'), [Math.sin(k * 1.57 + 0.78) * 0.7, 1.05, Math.cos(k * 1.57 + 0.78) * 0.7]);
          }
        },
        searchlights() {
          for (let i = 0; i < 3; i++) {
            const [px, pz] = backSpot(r, 34, 60, 0.9);
            const pivot = new THREE.Group(); pivot.position.set(px, 4, pz); pivot.rotation.x = Math.PI; scene.add(pivot);
            const b = beam(pivot, pal.g[i % 3], 90, 5, 0.22);
            const ph = r() * 6, sp = 0.25 + r() * 0.3;
            on((f) => { pivot.rotation.z = Math.sin(f.t * sp + ph) * 0.55; pivot.rotation.x = Math.PI + Math.cos(f.t * sp * 0.7 + ph) * 0.3; b.material.uniforms.opacity.value = 0.06 + 0.3 * f.I; });
          }
        },
        strings() {
          const poles = [[-9.4, -6.6], [-3.2, -6.8], [3.2, -6.8], [9.4, -6.6]];
          poles.forEach(([px, pz]) => mesh(scene, new THREE.CylinderGeometry(0.04, 0.04, 3.4, 5), std('#111'), [px, 1.7, pz]));
          for (let i = 0; i < 3; i++) stringLights(scene, r, V(poles[i][0], 3.4, poles[i][1]), V(poles[i + 1][0], 3.4, poles[i + 1][1]), ['#ffd9a0', pal.g[0], pal.g[1]], 12, 0.6);
          stringLights(scene, r, V(-9.4, 3.4, -6.6), V(-9.8, 2.6, 6), ['#ffd9a0'], 14, 0.8);
          stringLights(scene, r, V(9.4, 3.4, -6.6), V(9.8, 2.6, 6), ['#ffd9a0'], 14, 0.8);
        },
        billboards() {
          for (let i = 0; i < 2; i++) {
            const [px, pz] = backSpot(r, 13, 18, 1.0);
            const g = new THREE.Group(); g.position.set(px, 5 + r() * 3, pz); g.lookAt(0, 3, 6); scene.add(g);
            mesh(g, new THREE.BoxGeometry(5.4, 3.2, 0.2), std('#0c0a12'));
            const bars = Array.from({ length: 9 }, (_, k) => mesh(g, new THREE.PlaneGeometry(0.44, 1), glowMat(pal.g[k % 3], 1.5), [-2.2 + k * 0.55, 0, 0.12]));
            mesh(scene, new THREE.CylinderGeometry(0.12, 0.12, 12, 5), std('#0c0a12'), [px, g.position.y - 7.6, pz]);
            on((f) => bars.forEach((b, k) => { const h = 0.3 + 2.4 * (0.2 + 0.8 * f.I) * (0.35 + 0.65 * f.pulse) * (0.5 + 0.5 * Math.sin(f.t * 3 + k * 1.7 + i)); b.scale.y = h; b.position.y = -1.4 + h / 2; }));
          }
        },
        vents() {
          for (let i = 0; i < 4; i++) { const px = (r() - 0.5) * 17, pz = -5.2 - r() * 1.2; mesh(scene, new THREE.BoxGeometry(1 + r(), 0.7 + r() * 0.5, 0.9), std('#221d2a'), [px, 0.4, pz]); }
          particles(scene, { r, count: 60, box: [16, 5, 2], center: [0, 2.6, -5.6], vel: [0.1, 0.5, 0], size: 1.6, color: '#8a86a8', k: 0.12, wobble: 0.3, opacity: 0.5 });
        },
        rain() {
          const u = particles(scene, { r, count: 900, box: [30, 16, 24], center: [0, 8, -2], vel: [-1.5, -16, 0], size: 0.07, color: '#a9c0ff', k: 1.1, opacity: 0.7 });
          tick(x, u);
        },
      };
      const chosen = pickN(r, ['neon', 'antennas', 'watertowers', 'searchlights', 'strings', 'billboards', 'vents'], 4);
      if (x.mood.energy < 0.45 && r() < 0.6) chosen.push('rain');
      chosen.forEach((m) => modules[m]());
      const dust = particles(scene, { r, count: 140, box: [24, 9, 16], center: [0, 4.5, -2], vel: [0.15, 0.08, 0], size: 0.09, color: pal.g[0], k: 1.2, wobble: 0.5, twinkle: 0.8, opacity: 0.6 });
      tick(x, dust);
      chorusFireworks(x, 22);
      return { reflect: true };
    },
  },

  // ========================================================= DANCE FLOOR ==
  disco: {
    label: 'Dance floor',
    palettes: [
      { top: '#04030a', mid: '#0a0718', bot: '#140c28', fog: ['#0a0716', 20, 80], hemi: ['#4a3a9a', '#0d0a18', 0.7], key: ['#b9a8ff', 0.8], g: ['#7c5cff', '#49e0d0', '#ff5fa8'] },
      { top: '#06020c', mid: '#12061e', bot: '#280a34', fog: ['#120618', 20, 80], hemi: ['#9a3a8a', '#0d0612', 0.7], key: ['#ffa8e0', 0.8], g: ['#ff3fa8', '#3fd8ff', '#ffe14f'] },
      { top: '#0a0402', mid: '#1c0a06', bot: '#3a1408', fog: ['#180a06', 20, 80], hemi: ['#b0703a', '#120806', 0.7], key: ['#ffd0a0', 0.8], g: ['#ffb02e', '#ff4a3a', '#ff7fd0'] },
    ],
    build(x) {
      const { scene, r, pal, on } = x;
      skyOf(x);
      const floor = tileFloor(scene, { radius: 13, pattern: 1 + Math.floor(r() * 3), base: '#0c0a14', glow: pal.g[0], line: '#000', alpha: 0.76 });
      tick(x, floor);
      on((f) => { floor.glowC.value.copy(f.accent).multiplyScalar(0.9); floor.level.value = 0.3 + 0.6 * f.I; });
      // LED wall: equaliser, plasma or tunnel, depending on the song.
      const wallU = { time: { value: 0 }, pulse: { value: 0 }, beat: { value: 0 }, I: { value: 0.5 }, a: { value: C(pal.g[0]) }, b: { value: C(pal.g[1]) }, mode: { value: Math.floor(r() * 3) } };
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(15, 15, 9, 64, 1, true, Math.PI * 0.6, Math.PI * 0.8), new THREE.ShaderMaterial({
        uniforms: wallU, side: THREE.BackSide, fog: false,
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: `uniform float time, pulse, beat, I, mode; uniform vec3 a, b; varying vec2 vUv;
          ${NOISE}
          void main(){ vec2 g = vUv*vec2(96.0, 30.0); vec2 c = floor(g); vec2 f = fract(g) - 0.5; float dot_ = smoothstep(0.42, 0.2, length(f));
            vec2 u = c/vec2(96.0, 30.0); float v;
            if (mode < 0.5) { float col = floor(u.x*32.0); float hgt = (0.15 + 0.8*hash(vec2(col, floor(beat))))*(0.25 + 0.75*I)*(0.55 + 0.45*pulse); v = step(u.y, hgt)*(0.35 + 0.65*u.y/max(hgt, 0.01)); }
            else if (mode < 1.5) { v = smoothstep(0.45, 0.8, fbm(u*vec2(7.0, 3.0) + vec2(time*0.25, -time*0.1)) + 0.25*pulse*I); }
            else { vec2 q = (u - vec2(0.5, 0.45))*vec2(3.2, 1.0); v = smoothstep(0.5, 1.0, sin(length(q)*26.0 - time*5.0))*(0.4 + 0.6*I); }
            vec3 colr = mix(a, b, u.y + 0.2*sin(u.x*9.0 + time))*v*dot_*(0.6 + 0.7*pulse);
            gl_FragColor = vec4(colr + vec3(0.008, 0.006, 0.014), 1.0); }`,
      }));
      wall.position.set(0, 4.3, 0); scene.add(wall);
      tick(x, wallU);
      on((f) => { wallU.I.value = f.I; wallU.a.value.copy(f.accent); wallU.b.value.copy(f.accent2); });
      // Truss overhead.
      for (const z of [-4, 1]) mesh(scene, new THREE.BoxGeometry(22, 0.18, 0.18), std('#1a1822', { metalness: 0.6, roughness: 0.4 }), [0, 7.6, z]);

      const modules = {
        mirrorball() {
          const n = 1 + Math.floor(r() * 2);
          for (let i = 0; i < n; i++) {
            const ball = mesh(scene, new THREE.IcosahedronGeometry(0.7, 2), std('#cfd4ff', { metalness: 0.9, roughness: 0.15, emissive: '#8f9bff', emissiveIntensity: 0.35 }), [n > 1 ? (i ? 3.2 : -3.2) : 0, 6.1, -1.2]);
            const dots = new THREE.Group(); dots.position.copy(ball.position); scene.add(dots);
            const u = particles(dots, { r, count: 220, box: [1, 1, 1], size: 0.22, color: '#ffffff', color2: pal.g[1], k: 1.6, twinkle: 0.5 });
            // Spread the dots over a sphere so they sweep the room as it turns.
            const p = dots.children[0].geometry.attributes.position;
            for (let k = 0; k < p.count; k++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(11 + r() * 3); p.setXYZ(k, v.x, v.y * 0.6, v.z); }
            u.box.value.set(1e4, 1e4, 1e4);
            on((f) => { ball.rotation.y = f.t * 0.5; dots.rotation.y = f.t * 0.3; u.time.value = f.t; u.opacity.value = 0.35 + 0.65 * f.I; });
          }
        },
        lasers() {
          const n = 10;
          const rays = Array.from({ length: n }, (_, i) => {
            const pivot = new THREE.Group(); pivot.position.set((i < n / 2 ? -1 : 1) * 9.5, 7.2, -5); scene.add(pivot);
            const m = mesh(pivot, new THREE.BoxGeometry(0.025, 30, 0.025), new THREE.MeshBasicMaterial({ color: '#fff', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }), [0, -15, 0]);
            return { pivot, m, k: (i % (n / 2)) / (n / 2 - 1) - 0.5, side: i < n / 2 ? 1 : -1 };
          });
          on((f) => rays.forEach((ry, i) => {
            ry.pivot.rotation.z = ry.side * (0.9 + ry.k * 0.7 * Math.sin(f.t * 0.8) + 0.25 * Math.sin(f.t * 1.7 + i));
            ry.pivot.rotation.x = 0.35 + ry.k * 0.5 * Math.cos(f.t * 0.6);
            ry.m.material.color.copy(i % 2 ? f.accent : f.accent2).multiplyScalar(f.chorus ? 1.1 + 1.1 * f.pulse : 0.35 * f.I);
            ry.m.visible = f.I > 0.3;
          }));
        },
        movingheads() {
          const heads = Array.from({ length: 6 }, (_, i) => {
            const pivot = new THREE.Group(); pivot.position.set((i - 2.5) * 3.2, 7.4, i % 2 ? -4 : 1); scene.add(pivot);
            mesh(pivot, new THREE.CylinderGeometry(0.18, 0.24, 0.4, 8), std('#111'));
            return { pivot, b: beam(pivot, pal.g[i % 3], 11, 1.5, 0.3), ph: r() * 6 };
          });
          on((f) => heads.forEach((h, i) => {
            h.pivot.rotation.z = Math.sin(f.t * 0.9 + h.ph) * 0.55; h.pivot.rotation.x = Math.sin(f.t * 0.6 + h.ph * 2) * 0.4 + (i % 2 ? 0.35 : -0.2);
            h.b.material.uniforms.color.value.copy(i % 2 ? f.accent : f.accent2).multiplyScalar(1.3);
            h.b.material.uniforms.opacity.value = 0.05 + 0.35 * f.I * (0.45 + 0.55 * f.pulse);
          }));
        },
        speakers() {
          for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) {
            const g = new THREE.Group(); g.position.set(sx * 8.2, 0.75 + k * 1.5, -5.6); g.rotation.y = -sx * 0.5; scene.add(g);
            mesh(g, new THREE.BoxGeometry(1.5, 1.45, 1.1), std('#0d0c12', { flatShading: false }));
            const ring = mesh(g, new THREE.TorusGeometry(0.46, 0.035, 6, 28), glowMat(pal.g[0], 1.5), [0, 0, 0.56]);
            const cone = mesh(g, new THREE.CircleGeometry(0.44, 24), std('#1a1822', { flatShading: false }), [0, 0, 0.555]);
            on((f) => { ring.material.color.copy(f.accent).multiplyScalar(0.8 + 2.4 * f.pulse * f.I); cone.scale.setScalar(1 + 0.07 * f.pulse * f.I); });
          }
        },
        arches() {
          for (let i = 0; i < 4; i++) {
            const pts = Array.from({ length: 41 }, (_, k) => { const a = (k / 40) * Math.PI; return [Math.cos(a) * (4 + i * 1.5), Math.sin(a) * (3.2 + i * 1.1)]; });
            const g = new THREE.Group(); g.position.set(0, 0, -7.5 - i * 1.3); scene.add(g);
            const tube = neon(g, pts, pal.g[i % 3], 0.03, false);
            on((f) => tube.material.color.copy(i % 2 ? f.accent : f.accent2).multiplyScalar(0.4 + 1.3 * Math.max(0, Math.sin(f.t * 3 - i * 0.9)) * (0.3 + f.I)));
          }
        },
        bulbs() {
          for (let i = 0; i < 5; i++) stringLights(scene, r, V(-10, 7.4, -6 + i * 2.2), V(10, 7.4, -6 + i * 2.2), ['#ffd9a0', pal.g[0], pal.g[2]], 18, 1.6);
        },
      };
      pickN(r, ['mirrorball', 'lasers', 'movingheads', 'speakers', 'arches', 'bulbs'], 4).forEach((m) => modules[m]());
      const haze = particles(scene, { r, count: 160, box: [22, 8, 14], center: [0, 4, -2], vel: [0.2, 0.05, 0.05], size: 0.08, color: '#ffffff', k: 0.9, wobble: 0.6, twinkle: 0.9, opacity: 0.55 });
      const confetti = particles(scene, { r, count: 500, box: [18, 10, 12], center: [0, 5, -1], vel: [0.3, -1.6, 0], size: 0.16, color: pal.g[0], color2: pal.g[2], k: 1.4, wobble: 0.5, twinkle: 0.6, opacity: 0 });
      tick(x, haze, confetti);
      on((f) => { confetti.opacity.value += ((f.chorus ? 1 : 0) - confetti.opacity.value) * Math.min(1, f.dt * 2); });
      return { reflect: true, exposure: 1.05 };
    },
  },

  // =============================================================== BEACH ==
  beach: {
    label: 'Twilight beach',
    palettes: [
      { top: '#040a1c', mid: '#0c2a4a', bot: '#1f6a80', fog: ['#123a52', 50, 300], hemi: ['#5a9ab8', '#2a2418', 1.0], key: ['#bfe6ff', 1.4], moon: '#eaf8ff', moonDir: [-0.35, 0.42, -1], moonSize: 0.055, stars: 1, sea: '#04202e', sand: '#8a7a5c', leaf: '#143a2a', g: ['#49e0d0', '#ffd36b', '#ff7f6b'] },
      { top: '#140a30', mid: '#4a2466', bot: '#ff8a5c', fog: ['#5a3058', 50, 300], hemi: ['#b07ab0', '#3a2418', 1.1], key: ['#ffb890', 1.5], moon: '#ffd08a', moonDir: [0.25, 0.1, -1], moonSize: 0.05, moonK: 0.6, stars: 0.5, sea: '#1a1240', sand: '#a8826a', leaf: '#1c2a2a', g: ['#ff8a5c', '#ff5fa8', '#ffd36b'] },
      { top: '#3a1c5c', mid: '#e0567a', bot: '#ffc46b', fog: ['#c2607a', 50, 300], hemi: ['#ffb0a0', '#5a3420', 1.3], key: ['#ffd0a0', 1.8], moon: '#fff0c0', moonDir: [-0.15, 0.09, -1], moonSize: 0.07, moonK: 0.95, stars: 0.15, sea: '#5a2450', sand: '#c89a78', leaf: '#2a2a22', g: ['#ffc46b', '#ff5f7a', '#49e0d0'] },
    ],
    build(x) {
      const { scene, r, pal, on } = x;
      skyOf(x, { stars: pal.stars, neb: 0.25, nebA: C(pal.mid).multiplyScalar(0.6), nebB: C(pal.bot).multiplyScalar(0.3) });
      const sea = water(scene, { deep: pal.sea, sky: pal.bot, glint: pal.moon, moonDir: pal.moonDir, y: -0.45 });
      tick(x, sea);
      ground(scene, r, { color: C(pal.sand).multiplyScalar(0.42), radius: 10.5, dunes: -0.9, flat: 6.5, bump: 0.5 });
      ridge(scene, r, { radius: 210, height: 14, base: -2, color: C(pal.mid).lerp(C(pal.bot), 0.35).multiplyScalar(0.55), segments: 160 });
      pool(scene, pal.g[0], 14, [0, 0.05, 0], 0.12);
      const leaf = pal.leaf;
      const modules = {
        palms() {
          const tops = [];
          for (const [px, pz, s] of pickN(r, [[-5.5, -3.5, 1.1], [5.8, -4.2, 1.25], [-8.2, -6.5, 0.95], [8, -1.8, 0.9], [3.2, -8, 1.05], [-3, -8.5, 1.15]], 3 + Math.floor(r() * 3))) tops.push(palm(x, px, pz, s, leaf));
          if (tops.length > 1 && r() < 0.7) for (let i = 0; i + 1 < tops.length; i++) stringLights(scene, r, tops[i].clone().multiplyScalar(0.8).setY(tops[i].y * 0.72), tops[i + 1].clone().multiplyScalar(0.8).setY(tops[i + 1].y * 0.72), ['#ffd9a0', pal.g[0], pal.g[1]], 14, 1.1);
        },
        torches() { const n = 6 + Math.floor(r() * 3); for (let i = 0; i < n; i++) { const a = (i / (n - 1) - 0.5) * 2.6; torch(x, [Math.sin(a) * 5.6, 0, -Math.cos(a) * 5.6 + 1], '#ffa23a'); } },
        bonfire() {
          const [px, pz] = [r() < 0.5 ? -4.6 : 4.6, -2.6];
          for (let k = 0; k < 5; k++) { const l = mesh(scene, new THREE.CylinderGeometry(0.07, 0.09, 1.1, 5), std('#2a1a10'), [px, 0.3, pz]); l.rotation.set(0.9, k * 1.26, 0); }
          const flames = [0, 1, 2].map((k) => glow(scene, k ? '#ff7a1a' : '#ffd36b', 1.0 - k * 0.2, [px, 0.5 + k * 0.3, pz], 1.0));
          const light = new THREE.PointLight('#ff8a2a', 20, 14); light.position.set(px, 1, pz); scene.add(light);
          const emb = particles(scene, { r, count: 70, box: [1.6, 5, 1.6], center: [px, 2.8, pz], vel: [0.1, 1.3, 0], size: 0.09, color: '#ffb347', k: 2.4, wobble: 0.25, twinkle: 0.7 });
          tick(x, emb);
          on((f) => { flames.forEach((s, k) => s.scale.setScalar((0.95 - k * 0.2) * (0.85 + 0.2 * Math.sin(f.t * 11 + k * 2) + 0.3 * f.pulse))); light.intensity = 16 + 14 * f.pulse + 3 * Math.sin(f.t * 15); });
        },
        boats() {
          for (let i = 0; i < 2 + Math.floor(r() * 3); i++) {
            const [px, pz] = backSpot(r, 28, 70, 0.9);
            const g = new THREE.Group(); g.position.set(px, -0.3, pz); g.rotation.y = r() * 6; scene.add(g);
            const hull = mesh(g, new THREE.CylinderGeometry(0.5, 0.25, 2.6, 4, 1), std('#1a1420'), [0, 0.1, 0]); hull.rotation.z = Math.PI / 2; hull.scale.z = 0.5;
            mesh(g, new THREE.CylinderGeometry(0.03, 0.03, 2.4, 4), std('#1a1420'), [0, 1.4, 0]);
            glow(g, '#ffc46b', 2.2, [0, 1.1, 0], 2);
            const ph = r() * 6;
            on((f) => { g.position.y = -0.3 + Math.sin(f.t * 0.8 + ph) * 0.12; g.rotation.z = Math.sin(f.t * 0.6 + ph) * 0.06; });
          }
        },
        lighthouse() {
          const [px, pz] = backSpot(r, 46, 70, 0.9);
          const g = new THREE.Group(); g.position.set(px, 0, pz); scene.add(g);
          mesh(g, new THREE.DodecahedronGeometry(6, 0), std('#14121a'), [0, -1.5, 0], [1.6, 0.6, 1.3]);
          mesh(g, new THREE.CylinderGeometry(0.9, 1.5, 11, 10), std('#d9d2c4', { flatShading: false }), [0, 6.5, 0]);
          mesh(g, new THREE.CylinderGeometry(1.1, 1.1, 1.2, 10), glowMat('#ffe9b0', 2.2), [0, 12.4, 0]);
          mesh(g, new THREE.ConeGeometry(1.3, 1.2, 10), std('#7a2a2a'), [0, 13.6, 0]);
          const pivot = new THREE.Group(); pivot.position.set(0, 12.4, 0); g.add(pivot);
          for (const s of [1, -1]) { const b = beam(pivot, '#ffe9b0', 60, 2.4, 0.1); b.rotation.z = s * Math.PI / 2; }
          on((f) => { pivot.rotation.y = f.t * 0.5; });
        },
        rocks() { instanced(scene, new THREE.DodecahedronGeometry(1, 0), std('#1c1a22'), 16, (d) => { const [px, pz] = spot(r, 7.5, 16); const s = 0.5 + r() * 1.6; d.position.set(px, -0.1, pz); d.scale.set(s, s * (0.4 + r() * 0.5), s); d.rotation.y = r() * 6; }); },
        lanterns() {
          const n = 26;
          const list = Array.from({ length: n }, () => { const [px, pz] = backSpot(r, 12, 44, 1.3); return glow(scene, pickN(r, ['#ffc46b', pal.g[0], pal.g[1]], 1)[0], 1.3, [px, -0.2, pz], 2); });
          on((f) => list.forEach((s, i) => { s.position.y = -0.15 + Math.sin(f.t * 0.9 + i) * 0.08; s.material.opacity = 0.6 + 0.4 * Math.sin(f.t * 1.3 + i * 2.1); }));
        },
        shimmer() { tick(x, particles(scene, { r, count: 420, box: [60, 0.3, 40], center: [0, -0.3, -32], size: 0.14, color: pal.g[0], color2: '#ffffff', k: 2, twinkle: 1, wobble: 0.2 })); },
      };
      pickN(r, ['palms', 'torches', 'bonfire', 'boats', 'lighthouse', 'rocks', 'lanterns', 'shimmer'], 5).forEach((m) => modules[m]());
      tick(x, particles(scene, { r, count: 90, box: [26, 6, 18], center: [0, 3.2, -2], vel: [0.25, 0.05, 0], size: 0.07, color: '#fff3d0', k: 1.4, wobble: 0.6, twinkle: 0.9, opacity: 0.6 }));
      chorusFireworks(x, 14);
      return { reflect: false, exposure: 1.0 };
    },
  },

  // =============================================================== SPACE ==
  space: {
    label: 'Deep space',
    palettes: [
      { top: '#02030c', mid: '#040a1c', bot: '#06142a', fog: ['#040a1c', 60, 400], hemi: ['#4a7ab8', '#0a0d1a', 0.8], key: ['#cfe6ff', 1.6], moon: '#bfe0ff', moonDir: [0.6, 0.6, -1], moonSize: 0.02, nebA: '#0f3a6a', nebB: '#0a5a5a', planet: ['#2f7fb0', '#bfe6ff', '#184a78'], g: ['#49e0d0', '#5b8cff', '#ffd36b'] },
      { top: '#06020f', mid: '#10061f', bot: '#200a30', fog: ['#10061f', 60, 400], hemi: ['#8a5ab8', '#0d0a1a', 0.8], key: ['#f0d0ff', 1.6], moon: '#ffd0f0', moonDir: [-0.6, 0.55, -1], moonSize: 0.02, nebA: '#5a1a7a', nebB: '#7a1a4a', planet: ['#b05a9a', '#ffd0e8', '#5a2a78'], g: ['#c26bff', '#ff5fa8', '#49e0d0'] },
      { top: '#0c0402', mid: '#1c0a06', bot: '#30140a', fog: ['#1c0a06', 60, 400], hemi: ['#b87a4a', '#1a0d0a', 0.8], key: ['#ffe0c0', 1.6], moon: '#ffe0b0', moonDir: [0.5, 0.5, -1], moonSize: 0.03, nebA: '#7a2a0f', nebB: '#6a4a0a', planet: ['#d08a4a', '#ffe6c0', '#8a3a1a'], g: ['#ffb45a', '#ff5f4a', '#5bd0ff'] },
    ],
    build(x) {
      const { scene, r, pal, on } = x;
      skyOf(x, { stars: 1.6, neb: 1, nebA: pal.nebA, nebB: pal.nebB });
      const floor = tileFloor(scene, { radius: 7.5, pattern: 2, base: '#0a0c16', glow: pal.g[0], line: pal.g[1], lineK: 0.5, alpha: 0.72 });
      tick(x, floor);
      on((f) => { floor.glowC.value.copy(f.accent); floor.level.value = 0.3 + 0.8 * f.I; });
      const rim = neon(scene, ringPts(7.5, 48).map((p) => [p[0], 0.02, p[1]]), pal.g[0], 0.05);
      on((f) => rim.material.color.copy(f.accent).multiplyScalar(1.2 + 2 * f.pulse));
      mesh(scene, new THREE.CylinderGeometry(7.5, 5.5, 1.6, 48), std('#12141f', { flatShading: false, metalness: 0.6, roughness: 0.4 }), [0, -2.9, 0]);
      // Planet with banded clouds and a lit rim.
      const pu = { a: { value: C(pal.planet[0]) }, b: { value: C(pal.planet[2]) }, rimC: { value: hdr(pal.planet[1], 1.6) }, time: { value: 0 }, sun: { value: V(...pal.moonDir).normalize() } };
      const side = r() < 0.5 ? -1 : 1, pr = 16 + r() * 14;
      const planet = mesh(scene, new THREE.SphereGeometry(pr, 48, 32), new THREE.ShaderMaterial({
        uniforms: pu, fog: false,
        vertexShader: 'varying vec3 vN; varying vec3 vP; varying vec3 vV; void main(){ vN = normalize(mat3(modelMatrix)*normal); vP = position; vec4 w = modelMatrix*vec4(position,1.0); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix*viewMatrix*w; }',
        fragmentShader: `uniform vec3 a, b, rimC, sun; uniform float time; varying vec3 vN; varying vec3 vP; varying vec3 vV; ${NOISE}
          void main(){ float band = fbm(vec2(vP.y*0.35 + 0.4*fbm(vP.xz*0.12 + time*0.01), vP.x*0.03)); vec3 col = mix(b, a, smoothstep(0.3, 0.7, band));
            float l = max(dot(vN, sun), 0.0); col *= 0.06 + 1.1*l; float fr = pow(1.0 - clamp(dot(vN, vV), 0.0, 1.0), 2.5); col += rimC*fr*(0.25 + l);
            gl_FragColor = vec4(col, 1.0); }`,
      }), [side * (26 + r() * 14), 12 + r() * 12, -70 - r() * 30]);
      tick(x, pu);
      if (r() < 0.7) {
        const ring = mesh(planet, new THREE.RingGeometry(pr * 1.35, pr * 2.1, 96), new THREE.ShaderMaterial({ uniforms: { c: { value: hdr(pal.planet[1], 0.9) } }, transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false,
          vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
          fragmentShader: `uniform vec3 c; varying vec3 vP; void main(){ float d = length(vP.xy); float s = 0.5 + 0.5*sin(d*${(40 / pr).toFixed(3)}) ; gl_FragColor = vec4(c, (0.25 + 0.6*s)*smoothstep(0.0, 1.0, fract(d*0.37)+0.4)); }` }));
        ring.rotation.set(1.15 + r() * 0.4, r() - 0.5, 0);
      }
      on((f) => { planet.rotation.y = f.t * 0.02; });

      const modules = {
        asteroids() {
          const rocks = Array.from({ length: 46 }, () => { const m = mesh(scene, new THREE.DodecahedronGeometry(0.25 + r() * 0.8, 0), std('#3a3848')); const [px, pz] = spot(r, 9, 34); m.userData = { px, pz, y: -2 + r() * 14, ph: r() * 6, sp: 0.15 + r() * 0.5 }; return m; });
          on((f) => rocks.forEach((m) => { const u = m.userData; m.position.set(u.px, u.y + Math.sin(f.t * u.sp + u.ph) * 0.6 + f.pulse * 0.2, u.pz); m.rotation.set(f.t * u.sp, f.t * u.sp * 0.7, 0); }));
        },
        crystals() { for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 3.6; const b = crystals(x, [Math.sin(a) * 7.1, 0, -Math.cos(a) * 7.1], pal.g[i % 3], 4 + Math.floor(r() * 3), 1.4 + r()); on((f) => { b.emissiveIntensity = 0.45 + 1.1 * f.pulse * f.I; }); } },
        station() {
          const g = new THREE.Group(); g.position.set(-side * (16 + r() * 8), 9 + r() * 5, -30 - r() * 14); g.rotation.set(1.1, 0.4, 0.2); scene.add(g);
          mesh(g, new THREE.TorusGeometry(5, 0.45, 8, 40), std('#2a2c3a', { flatShading: false, metalness: 0.7, roughness: 0.35 }));
          mesh(g, new THREE.CylinderGeometry(0.9, 0.9, 2.4, 10), std('#2a2c3a'), null, null).rotation.x = Math.PI / 2;
          for (let k = 0; k < 4; k++) { const s = mesh(g, new THREE.CylinderGeometry(0.12, 0.12, 10, 5), std('#22242f')); s.rotation.z = k * Math.PI / 4; }
          const lights = Array.from({ length: 12 }, (_, k) => glow(g, pal.g[k % 3], 1.2, [Math.cos(k / 12 * 6.283) * 5, Math.sin(k / 12 * 6.283) * 5, 0.5], 2));
          on((f) => { g.rotation.z = f.t * 0.12; lights.forEach((s, k) => { s.material.opacity = 0.3 + 0.7 * (((Math.floor(f.beat) + k) % 4 === 0) ? 1 : 0.2); }); });
        },
        comets() {
          const list = Array.from({ length: 4 }, () => { const g = new THREE.Group(); scene.add(g); const head = glow(g, '#ffffff', 2.2, [0, 0, 0], 2.4); const tail = glow(g, pal.g[1], 1, [-4, 0, 0], 1.2); tail.scale.set(11, 1.1, 1); return { g, head, t0: r() * 12, y: 14 + r() * 16, z: -50 - r() * 40, sp: 18 + r() * 14 }; });
          on((f) => list.forEach((c) => { const k = ((f.t + c.t0) % 12); c.g.position.set(-90 + k * c.sp, c.y - k * 1.2, c.z); c.g.visible = k < 9; }));
        },
        moons() {
          const list = Array.from({ length: 3 }, (_, i) => ({ m: mesh(scene, new THREE.IcosahedronGeometry(1.2 + r() * 1.6, 1), std(['#8a88a0', '#a89a8a', '#6a7a9a'][i])), d: 24 + i * 9, y: 6 + r() * 9, sp: 0.04 + r() * 0.04, ph: r() * 6 }));
          on((f) => list.forEach((o) => { const a = f.t * o.sp + o.ph; o.m.position.set(Math.sin(a) * o.d, o.y, -18 - Math.abs(Math.cos(a)) * o.d); o.m.rotation.y = f.t * 0.1; }));
        },
        holo() {
          const rings = [0, 1, 2].map((i) => { const m = neon(scene, ringPts(8.6 + i * 1.1, 48).map((p) => [p[0], 0, p[1]]), pal.g[i], 0.03); m.position.y = 0.6 + i * 1.3; return m; });
          on((f) => rings.forEach((m, i) => { m.rotation.y = f.t * (0.15 + i * 0.08) * (i % 2 ? -1 : 1); m.rotation.x = Math.sin(f.t * 0.3 + i) * 0.12; m.material.color.copy(i % 2 ? f.accent2 : f.accent).multiplyScalar(0.4 + 1.1 * f.pulse * f.I); }));
        },
        pillars() {
          const ps = Array.from({ length: 6 }, (_, i) => { const a = (i / 5 - 0.5) * 3.2; const pivot = new THREE.Group(); pivot.position.set(Math.sin(a) * 7.4, 0, -Math.cos(a) * 7.4); pivot.rotation.x = Math.PI; scene.add(pivot); return beam(pivot, pal.g[i % 3], 26, 0.9, 0.3); });
          on((f) => ps.forEach((b, i) => { b.material.uniforms.opacity.value = 0.04 + 0.4 * f.I * (0.4 + 0.6 * (((Math.floor(f.beat) + i) % 2) ? f.pulse : 0.3)); b.material.uniforms.color.value.copy(i % 2 ? f.accent : f.accent2).multiplyScalar(1.4); }));
        },
      };
      pickN(r, ['asteroids', 'crystals', 'station', 'comets', 'moons', 'holo', 'pillars'], 4).forEach((m) => modules[m]());
      const warp = particles(scene, { r, count: 700, box: [70, 40, 120], center: [0, 10, -30], vel: [0, 0, 3], size: 0.16, color: '#ffffff', color2: pal.g[0], k: 2, twinkle: 0.5 });
      on((f) => { warp.time.value += f.dt * (1 + 9 * Math.max(0, f.I - 0.5)); });
      return { reflect: true, exposure: 1.05 };
    },
  },

  // ============================================================== FOREST ==
  forest: {
    label: 'Glowing forest',
    palettes: [
      { top: '#020a12', mid: '#06202a', bot: '#0e4a48', fog: ['#0a2e30', 14, 110], hemi: ['#3a9a8a', '#06140f', 0.9], key: ['#bff0ff', 1.3], moon: '#e6fbff', moonDir: [0.3, 0.42, -1], moonSize: 0.05, floorC: '#123226', leaf: '#0d3a2c', g: ['#49e0d0', '#9bff6b', '#c26bff'] },
      { top: '#04061a', mid: '#0e1a44', bot: '#2a4a8a', fog: ['#14245a', 14, 110], hemi: ['#5a7ad8', '#0a0f1f', 0.9], key: ['#cfd8ff', 1.4], moon: '#f0f4ff', moonDir: [-0.3, 0.5, -1], moonSize: 0.06, floorC: '#16223a', leaf: '#0f2444', g: ['#6b9bff', '#c26bff', '#49e0d0'] },
      { top: '#120a06', mid: '#3a1c0c', bot: '#a85a1c', fog: ['#4a280f', 14, 110], hemi: ['#d8904a', '#1a0f06', 1.0], key: ['#ffd9a0', 1.5], moon: '#ffe0a0', moonDir: [0.2, 0.2, -1], moonSize: 0.06, moonK: 0.7, floorC: '#3a2a14', leaf: '#3a2a0f', g: ['#ffb45a', '#ffe14f', '#ff6b4a'] },
    ],
    build(x) {
      const { scene, r, pal, on } = x;
      skyOf(x, { stars: 0.9, neb: 0.3, nebA: C(pal.bot).multiplyScalar(0.4), nebB: C(pal.mid) });
      ground(scene, r, { color: pal.floorC, radius: 90, dunes: 1.2, flat: 9, bump: 0.8 });
      const far = C(pal.fog[0]);
      ridge(scene, r, { radius: 120, height: 34, color: far.clone().lerp(C(pal.bot), 0.35), jag: 0.25, segments: 400 });
      ridge(scene, r, { radius: 80, height: 22, color: far.clone().multiplyScalar(0.6), jag: 0.4, segments: 400 });
      ridge(scene, r, { radius: 50, height: 13, color: far.clone().multiplyScalar(0.32), jag: 0.55, segments: 400 });
      // Great trees.
      const trunks = [];
      for (let i = 0; i < 12; i++) {
        const [px, pz] = spot(r, 8, 30, 6), s = 1 + r() * 1.3;
        const g = new THREE.Group(); g.position.set(px, 0, pz); g.scale.setScalar(s); scene.add(g);
        const lean = (r() - 0.5) * 1.6;
        mesh(g, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(0, -0.2, 0), V(lean * 0.2, 4, 0), V(lean, 8, 0)), 8, 0.42, 7), std('#2a1f18', { emissive: C(pal.leaf).multiplyScalar(0.18) }));
        for (let k = 0; k < 5; k++) mesh(g, new THREE.IcosahedronGeometry(1.8 + r() * 1.6, 0), std(pal.leaf, { emissive: C(pal.leaf).multiplyScalar(0.5) }), [lean + (r() - 0.5) * 3.4, 8 + r() * 2.6, (r() - 0.5) * 3.4]);
        trunks.push(V(px + lean * s, 4.2 * s, pz));
      }
      pool(scene, pal.g[0], 16, [0, 0.06, 0], 0.14);
      const modules = {
        mushrooms() {
          for (let i = 0; i < 26; i++) {
            const [px, pz] = spot(r, 3.8, 15, 3.2), s = 0.3 + r() * 0.9, col = pal.g[i % 3];
            mesh(scene, new THREE.CylinderGeometry(0.05 * s, 0.08 * s, 0.5 * s, 6), std('#d8d0c0'), [px, 0.25 * s, pz]);
            const cap = mesh(scene, new THREE.SphereGeometry(0.3 * s, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), glowMat(col, 1.4), [px, 0.5 * s, pz]);
            const gl = glow(scene, col, 1.1 * s, [px, 0.6 * s, pz], 0.45);
            on((f) => { const k = 0.7 + 1.3 * f.pulse * f.I + 0.3 * Math.sin(f.t * 1.5 + i); cap.material.color.copy(C(col)).multiplyScalar(k * 1.4); gl.material.opacity = 0.25 + 0.2 * k; });
          }
        },
        lanterns() {
          const near = trunks.filter((t) => t.z < 2).sort((a, b) => a.x - b.x).slice(0, 6);
          for (let i = 0; i + 1 < near.length; i++) stringLights(scene, r, near[i], near[i + 1], ['#ffd9a0', pal.g[0], pal.g[1]], 16, 1.4);
        },
        godrays() {
          const d = V(...pal.moonDir).normalize();
          for (let i = 0; i < 5; i++) {
            const pivot = new THREE.Group(); pivot.position.set(d.x * 30 + (i - 2) * 5, d.y * 30 + 4, d.z * 30); pivot.lookAt((i - 2) * 3, 0, 0); pivot.rotateX(-Math.PI / 2); scene.add(pivot);
            const b = beam(pivot, pal.moon, 46, 2.6 + r() * 1.5, 0.14);
            on((f) => { b.material.uniforms.opacity.value = 0.025 + 0.045 * f.I + 0.015 * Math.sin(f.t * 0.5 + i); });
          }
        },
        stones() {
          const n = 7;
          for (let i = 0; i < n; i++) {
            const a = (i / (n - 1) - 0.5) * 3.4, h = 1.6 + r() * 1.4;
            const g = new THREE.Group(); g.position.set(Math.sin(a) * 6.4, 0, -Math.cos(a) * 6.4 + 0.8); g.rotation.y = -a + (r() - 0.5) * 0.4; g.rotation.z = (r() - 0.5) * 0.15; scene.add(g);
            mesh(g, monolith(r, 0.9, h, 0.45), std('#3a3e46', { emissive: C(pal.leaf).multiplyScalar(0.25) }), [0, h / 2, 0]);
            const rune = neon(g, polyPts(0.22, 3 + (i % 3), i), pal.g[i % 3], 0.02); rune.position.set(0, h * 0.62, 0.24);
            on((f) => rune.material.color.copy(i % 2 ? f.accent : f.accent2).multiplyScalar(0.5 + 2.6 * f.pulse * f.I));
          }
        },
        pond() {
          const px = r() < 0.5 ? -7 : 7;
          const u = tileFloor(scene, { radius: 3.4, pattern: 4, base: '#06181c', glow: pal.g[0], line: pal.moon, lineK: 0.4, alpha: 0.9 });
          const m = scene.children[scene.children.length - 2]; m.position.set(px, 0.05, -4.5); scene.children[scene.children.length - 1].visible = false;
          tick(x, u);
        },
        spores() { tick(x, particles(scene, { r, count: 320, box: [34, 9, 26], center: [0, 4.5, -4], vel: [0.05, 0.35, 0], size: 0.1, color: pal.g[1], color2: pal.g[2], k: 1.8, wobble: 0.7, twinkle: 0.7 })); },
        ferns() { instanced(scene, new THREE.ConeGeometry(0.5, 0.9, 5), std(pal.leaf, { emissive: C(pal.leaf).multiplyScalar(0.5) }), 140, (d) => { const [px, pz] = spot(r, 4.5, 26, 3.5); const s = 0.5 + r() * 1.1; d.position.set(px, 0.35 * s, pz); d.scale.set(s, s, s); d.rotation.y = r() * 6; }); },
        fairyring() {
          const dots = Array.from({ length: 18 }, (_, i) => glow(scene, pal.g[i % 3], 0.5, [Math.sin(i / 18 * 6.283) * 3.3, 0.26, Math.cos(i / 18 * 6.283) * 3.3], 2.2));
          on((f) => dots.forEach((s, i) => { s.position.y = 0.26 + 0.3 * Math.max(0, Math.sin(f.t * 2 - i * 0.7)) * f.I; s.scale.setScalar(0.28 + 0.22 * f.pulse * ((Math.floor(f.beat) + i) % 2 ? 1 : 0.4)); }));
        },
      };
      pickN(r, ['mushrooms', 'lanterns', 'godrays', 'stones', 'pond', 'spores', 'ferns', 'fairyring'], 5).forEach((m) => modules[m]());
      const flies = particles(scene, { r, count: 300, box: [36, 5, 30], center: [0, 2.2, -5], size: 0.13, color: '#f6ff8a', color2: pal.g[0], k: 2.6, wobble: 1.2, twinkle: 1 });
      tick(x, flies);
      on((f) => { flies.size.value = 0.1 + 0.1 * f.I + 0.06 * f.pulse; });
      return { reflect: false, exposure: 0.92 };
    },
  },

  // ================================================================ SNOW ==
  snow: {
    label: 'Aurora snowfield',
    palettes: [
      { top: '#020818', mid: '#06183a', bot: '#12406a', fog: ['#0e2c50', 26, 200], hemi: ['#6a9ad8', '#1a2a44', 1.1], key: ['#cfe6ff', 1.5], moon: '#eef8ff', moonDir: [-0.4, 0.5, -1], moonSize: 0.045, aur: '#4dffa8', snow: '#9ab4d8', g: ['#4dffa8', '#5bd0ff', '#ffd36b'] },
      { top: '#0a0420', mid: '#22104a', bot: '#5a2a78', fog: ['#2a1650', 26, 200], hemi: ['#a07ad8', '#221a3a', 1.1], key: ['#e6d0ff', 1.5], moon: '#fff0ff', moonDir: [0.4, 0.45, -1], moonSize: 0.05, aur: '#ff6bd0', snow: '#b0a0d8', g: ['#ff6bd0', '#8f7bff', '#5bd0ff'] },
      { top: '#0a1838', mid: '#3a6aa8', bot: '#ffc0a0', fog: ['#6a8ab8', 26, 200], hemi: ['#c0d8ff', '#4a5a78', 1.4], key: ['#ffe0c8', 1.9], moon: '#fff0d8', moonDir: [0.2, 0.12, -1], moonSize: 0.09, moonK: 1.4, aur: '#8fffd0', snow: '#d0dcec', g: ['#ffc0a0', '#5bd0ff', '#8fffd0'] },
    ],
    build(x) {
      const { scene, r, pal, on } = x;
      const skyU = skyOf(x, { stars: 1.1, aur: 1, aurC: hdr(pal.aur, 0.5) });
      on((f) => { skyU.aur.value = 0.22 + 0.5 * f.I; skyU.aurC.value.copy(f.accent).lerp(C(pal.aur), 0.5).multiplyScalar(0.5); });
      const lake = r() < 0.55;
      ground(scene, r, { color: pal.snow, radius: 110, dunes: 1.5, flat: lake ? 11 : 8, bump: 0.25, rough: 1, y: lake ? -0.12 : 0 });
      if (lake) { const u = tileFloor(scene, { radius: 8.5, pattern: 4, base: '#0a1c30', glow: pal.g[1], line: '#dff4ff', lineK: 0.7, alpha: 0.74 }); const m = scene.children[scene.children.length - 2]; m.position.y = 0.02; tick(x, u); on((f) => u.level.value = 0.3 + 0.7 * f.I); }
      const far = C(pal.fog[0]);
      ridge(scene, r, { radius: 190, height: 70, color: far.clone().lerp(C('#ffffff'), 0.22), rim: '#dff0ff', rimK: 0.5, segments: 120 });
      ridge(scene, r, { radius: 130, height: 42, color: far.clone().lerp(C('#ffffff'), 0.1), rim: '#dff0ff', rimK: 0.35, segments: 140 });
      ridge(scene, r, { radius: 80, height: 18, color: far.clone().multiplyScalar(0.7), segments: 160 });
      const modules = {
        pines() { pines(x, 60, 10, 46, '#1c5a4e', '#eaf2fa', r() < 0.6 ? ['#ffd9a0', pal.g[0], pal.g[2]] : null); },
        shards() { for (let i = 0; i < 8; i++) { const [px, pz] = spot(r, lake ? 9 : 5.5, 14, 4); const b = crystals(x, [px, 0, pz], pal.g[i % 2 ? 1 : 0], 4 + Math.floor(r() * 4), 2 + r() * 1.6); on((f) => { b.emissiveIntensity = 0.35 + 1.0 * f.pulse * f.I; }); } },
        cabins() {
          for (let i = 0; i < 2 + Math.floor(r() * 2); i++) {
            const [px, pz] = backSpot(r, 13, 22, 1.2);
            const g = new THREE.Group(); g.position.set(px, 0, pz); g.rotation.y = Math.atan2(-px, -pz) + (r() - 0.5) * 0.5; scene.add(g);
            mesh(g, new THREE.BoxGeometry(3.4, 2, 2.6), std('#2a1c16'), [0, 1, 0]);
            const roof = mesh(g, new THREE.CylinderGeometry(0.01, 2.3, 1.5, 4), std('#eaf2fa', { roughness: 1 }), [0, 2.75, 0]); roof.rotation.y = Math.PI / 4; roof.scale.set(1.15, 1, 0.9);
            for (const wx of [-0.9, 0.9]) { mesh(g, new THREE.PlaneGeometry(0.6, 0.6), glowMat('#ffc46b', 2.2), [wx, 1.1, 1.31]); }
            glow(g, '#ffb45a', 5, [0, 1.1, 1.6], 0.5);
            mesh(g, new THREE.BoxGeometry(0.4, 1, 0.4), std('#1c1410'), [1, 3, -0.4]);
            tick(x, particles(g, { r, count: 26, box: [0.8, 5, 0.8], center: [1, 6, -0.4], vel: [0.25, 0.7, 0], size: 1.4, color: '#c8d4e8', k: 0.2, wobble: 0.3, opacity: 0.5 }));
          }
        },
        posts() {
          for (let i = 0; i < 8; i++) { const a = (i / 7 - 0.5) * 2.9; const px = Math.sin(a) * 9.4, pz = -Math.cos(a) * 9.4 + 1.5; mesh(scene, new THREE.CylinderGeometry(0.04, 0.05, 2.2, 5), std('#16141c'), [px, 1.1, pz]); mesh(scene, new THREE.BoxGeometry(0.22, 0.3, 0.22), glowMat('#ffc46b', 2.4), [px, 2.3, pz]); glow(scene, '#ffb45a', 2.4, [px, 2.3, pz], 0.7); pool(scene, '#ffb45a', 4, [px, 0.05, pz], 0.22); }
        },
        snowmen() {
          for (let i = 0; i < 3; i++) { const [px, pz] = spot(r, lake ? 9.5 : 6, 12, 4); const g = new THREE.Group(); g.position.set(px, 0, pz); g.rotation.y = Math.atan2(-px, 6 - pz); scene.add(g); const m = std('#eef4fa', { flatShading: false, roughness: 1 });
            mesh(g, new THREE.SphereGeometry(0.55, 14, 10), m, [0, 0.5, 0]); mesh(g, new THREE.SphereGeometry(0.4, 14, 10), m, [0, 1.25, 0]); mesh(g, new THREE.SphereGeometry(0.28, 14, 10), m, [0, 1.82, 0]);
            const nose = mesh(g, new THREE.ConeGeometry(0.05, 0.3, 6), std('#ff8a2a'), [0, 1.82, 0.38]); nose.rotation.x = Math.PI / 2;
            on((f) => { g.scale.y = 1 - 0.04 * f.pulse * f.I; }); }
        },
        arch() {
          const pts = Array.from({ length: 15 }, (_, k) => { const a = (k / 14) * Math.PI; return [Math.cos(a) * 5.2, Math.sin(a) * 4.6]; });
          const g = new THREE.Group(); g.position.set(0, -0.1, -8.6); scene.add(g);
          const body = new THREE.MeshStandardMaterial({ color: '#9fd4ff', emissive: C(pal.g[1]), emissiveIntensity: 0.4, roughness: 0.15, flatShading: true, transparent: true, opacity: 0.8 });
          g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(p[0], p[1], 0))), 30, 0.34, 5), body));
          on((f) => { body.emissive.copy(f.accent); body.emissiveIntensity = 0.3 + 1.1 * f.pulse * f.I; });
        },
        igloo() { const [px, pz] = backSpot(r, 11, 15, 1.1); mesh(scene, new THREE.SphereGeometry(1.9, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), std('#dfeaf6', { roughness: 1 }), [px, 0, pz]); const d = mesh(scene, new THREE.CircleGeometry(0.6, 12), glowMat('#ffc46b', 2), [px, 0.55, pz]); d.lookAt(0, 0.6, 6); d.translateZ(1.85); glow(scene, '#ffb45a', 4, [d.position.x, 0.7, d.position.z], 0.5); },
      };
      pickN(r, ['pines', 'shards', 'cabins', 'posts', 'snowmen', 'arch', 'igloo'], 4).forEach((m) => modules[m]());
      const flakes = particles(scene, { r, count: 1600, box: [44, 18, 36], center: [0, 9, -4], vel: [0.5, -1.7, 0.1], size: 0.11, color: '#ffffff', k: 1.5, wobble: 0.5, opacity: 0.9 });
      on((f) => { flakes.time.value += f.dt * (1 + 2.5 * Math.max(0, f.I - 0.6)); });
      tick(x, particles(scene, { r, count: 260, box: [40, 0.2, 30], center: [0, 0.12, -6], size: 0.08, color: '#ffffff', k: 2.4, twinkle: 1 }));
      return { reflect: lake, exposure: 1.0 };
    },
  },

  // ================================================================ FIRE ==
  fire: {
    label: 'Volcano',
    palettes: [
      { top: '#070202', mid: '#1c0605', bot: '#5a1408', fog: ['#2a0a06', 18, 220], hemi: ['#a84a2a', '#140605', 0.8], key: ['#ffb890', 0.9], moon: '#ff6a2a', moonDir: [0.3, 0.2, -1], moonSize: 0.0, hot: '#ffb02e', warm: '#ff3a0a', crust: '#120807', g: ['#ff5a1a', '#ffb02e', '#ff2a4a'] },
      { top: '#120402', mid: '#3a0c04', bot: '#c2410a', fog: ['#4a1406', 18, 220], hemi: ['#d86a2a', '#1a0805', 0.9], key: ['#ffc890', 1.0], moon: '#ffb04a', moonDir: [-0.3, 0.14, -1], moonSize: 0.08, hot: '#ffd36b', warm: '#ff5a0a', crust: '#160a06', g: ['#ffb02e', '#ff5a1a', '#ffe14f'] },
      { top: '#08020e', mid: '#22062e', bot: '#7a1050', fog: ['#2e0a34', 18, 220], hemi: ['#b84a9a', '#12061a', 0.8], key: ['#ffb0e0', 0.9], moon: '#ff6bd0', moonDir: [0.3, 0.2, -1], moonSize: 0.0, hot: '#ff8fd8', warm: '#c21a8a', crust: '#10060f', g: ['#ff4fb0', '#c26bff', '#ff8a4a'] },
    ],
    build(x) {
      const { scene, r, pal, on } = x;
      skyOf(x, { neb: 1, nebA: C(pal.warm).multiplyScalar(0.22), nebB: C(pal.bot).multiplyScalar(0.3), stars: 0.3 });
      const lv = lava(scene, { hot: pal.hot, warm: pal.warm, crust: pal.crust, fog: pal.fog[0], y: -0.7 });
      tick(x, lv);
      // Rock platform with a cracked, glowing top.
      mesh(scene, new THREE.CylinderGeometry(8.2, 10.5, 1.6, 11), std('#1a1210'), [0, -0.82, 0]);
      const top = tileFloor(scene, { radius: 8.2, pattern: 4, base: '#140c0a', glow: pal.warm, line: pal.hot, lineK: 1.2, alpha: 1 });
      scene.children[scene.children.length - 1].visible = false;
      tick(x, top);
      on((f) => { top.level.value = 0.15 + 0.5 * f.I; });
      const far = C(pal.fog[0]);
      ridge(scene, r, { radius: 170, height: 60, color: far.clone().multiplyScalar(0.7), jag: 0.12, rim: pal.warm, rimK: 0.8, segments: 200 });
      ridge(scene, r, { radius: 90, height: 24, color: far.clone().multiplyScalar(0.35), jag: 0.2, rim: pal.hot, rimK: 0.9, segments: 220 });
      const light = new THREE.PointLight(pal.warm, 30, 40); light.position.set(0, 1, -8); scene.add(light);
      on((f) => { light.intensity = 30 + 50 * f.pulse * f.I + 4 * Math.sin(f.t * 13); });
      const modules = {
        volcano() {
          for (let i = 0; i < 1 + Math.floor(r() * 2); i++) {
            const [px, pz] = backSpot(r, 60, 95, 0.8), h = 34 + r() * 22;
            mesh(scene, new THREE.CylinderGeometry(h * 0.16, h * 0.8, h, 9, 4, true), new THREE.MeshBasicMaterial({ color: far.clone().multiplyScalar(0.25), side: THREE.DoubleSide, fog: false }), [px, h / 2 - 2, pz]);
            const crater = glow(scene, pal.hot, h * 0.7, [px, h - 1, pz], 1.6);
            for (let k = 0; k < 4; k++) { const a = r() * 6.28; const s = mesh(scene, new THREE.PlaneGeometry(0.9 + r(), h * 0.95), glowMat(pal.hot, 1.8), [px + Math.sin(a) * h * 0.34, h / 2 - 2, pz + Math.cos(a) * h * 0.34]); s.lookAt(px + Math.sin(a) * h * 3, h * 2.6, pz + Math.cos(a) * h * 3); }
            on((f) => { crater.scale.setScalar(h * (0.6 + 0.35 * f.pulse * f.I)); if (f.down && f.chorus) x.fw.fire([px, h + 2, pz], pal.hot, 14); });
          }
        },
        spires() { for (let i = 0; i < 9; i++) { const [px, pz] = spot(r, 10.5, 30, 6); const b = crystals(x, [px, -0.7, pz], pal.g[i % 3], 3 + Math.floor(r() * 3), 3.5 + r() * 4); b.color.set('#0a0606'); on((f) => { b.emissiveIntensity = 0.12 + 0.5 * f.pulse * f.I; }); } },
        fountains() {
          for (let i = 0; i < 4; i++) {
            const [px, pz] = backSpot(r, 12, 26, 1.2);
            const u = particles(scene, { r, count: 90, box: [1.2, 7, 1.2], center: [px, 2.8, pz], vel: [0, 3.2, 0], size: 0.22, color: pal.hot, color2: pal.warm, k: 2.6, wobble: 0.3 });
            const g = glow(scene, pal.hot, 4, [px, -0.3, pz], 1.8);
            on((f) => { u.time.value += f.dt * (0.6 + 1.6 * f.I); u.opacity.value = 0.3 + 0.7 * f.I; g.scale.setScalar(3 + 2.5 * f.pulse * f.I); });
          }
        },
        braziers() { for (let i = 0; i < 6; i++) { const a = (i / 5 - 0.5) * 2.7; const p = [Math.sin(a) * 6.6, 0, -Math.cos(a) * 6.6 + 1]; mesh(scene, new THREE.CylinderGeometry(0.3, 0.12, 0.35, 6), std('#1a1210'), [p[0], 1.35, p[2]]); torch(x, p, pal.hot, 1.2); } },
        floaters() {
          const rocks = Array.from({ length: 22 }, () => { const m = mesh(scene, new THREE.DodecahedronGeometry(0.4 + r() * 1.1, 0), std('#1c1412')); const [px, pz] = spot(r, 10, 30, 6); m.userData = { px, pz, y: 1 + r() * 9, ph: r() * 6, sp: 0.2 + r() * 0.4 }; return m; });
          on((f) => rocks.forEach((m) => { const u = m.userData; m.position.set(u.px, u.y + Math.sin(f.t * u.sp + u.ph) * 0.8 + f.pulse * f.I * 0.4, u.pz); m.rotation.set(f.t * u.sp * 0.5, f.t * u.sp * 0.3, 0); }));
        },
        meteors() {
          const list = Array.from({ length: 5 }, () => { const g = new THREE.Group(); scene.add(g); glow(g, pal.hot, 2.6, [0, 0, 0], 2.6); const tail = glow(g, pal.warm, 1, [3, 3, 0], 1.4); tail.scale.set(9, 9, 1); return { g, t0: r() * 5, px: (r() - 0.5) * 120, z: -40 - r() * 60 }; });
          on((f) => list.forEach((c) => { const k = ((f.t * 1.2 + c.t0) % 5); c.g.position.set(c.px - k * 14, 50 - k * 16, c.z); c.g.visible = f.I > 0.55 && k < 3.2; }));
        },
        smoke() { tick(x, particles(scene, { r, count: 80, box: [70, 20, 30], center: [0, 16, -40], vel: [0.6, 0.5, 0], size: 9, color: '#2a1410', k: 0.5, wobble: 1, opacity: 0.35, additive: false })); },
      };
      pickN(r, ['volcano', 'spires', 'fountains', 'braziers', 'floaters', 'meteors', 'smoke'], 4).forEach((m) => modules[m]());
      const embers = particles(scene, { r, count: 800, box: [46, 16, 36], center: [0, 7, -5], vel: [0.3, 1.4, 0], size: 0.1, color: pal.hot, color2: pal.warm, k: 2.6, wobble: 0.5, twinkle: 0.6 });
      on((f) => { embers.time.value += f.dt * (0.6 + 1.8 * f.I); });
      return { reflect: false, exposure: 1.0 };
    },
  },

  // ================================================================ LOVE ==
  love: {
    label: 'Hearts in the clouds',
    palettes: [
      { top: '#1a0a3a', mid: '#6a2a7a', bot: '#ff8fb1', fog: ['#8a4a8a', 30, 240], hemi: ['#e0a0e0', '#5a2a5a', 1.1], key: ['#ffd0e0', 1.5], moon: '#ffe0e8', moonDir: [0.25, 0.16, -1], moonSize: 0.075, moonK: 0.9, stars: 0.6, cloud: '#c98ac0', g: ['#ff5f9a', '#ffc46b', '#c26bff'] },
      { top: '#22143f', mid: '#a83a62', bot: '#f09a68', fog: ['#7a3858', 30, 240], hemi: ['#f0a8b0', '#4a2438', 0.95], key: ['#ffd8b8', 1.4], moon: '#fff0c8', moonDir: [-0.2, 0.1, -1], moonSize: 0.075, moonK: 0.9, stars: 0.3, cloud: '#b0607c', g: ['#ff6b8a', '#ffd36b', '#ff9a5a'] },
      { top: '#0a0418', mid: '#3a0c4a', bot: '#b0286a', fog: ['#4a1050', 30, 240], hemi: ['#c05ab0', '#2a0a2a', 1.0], key: ['#ffb0e0', 1.3], moon: '#ffd0f0', moonDir: [0.4, 0.4, -1], moonSize: 0.05, stars: 1.2, cloud: '#7a2a78', g: ['#ff3f8a', '#c26bff', '#ffb45a'] },
    ],
    build(x) {
      const { scene, r, pal, on } = x;
      skyOf(x, { stars: pal.stars, neb: 0.5, nebA: C(pal.mid).multiplyScalar(0.5), nebB: C(pal.bot).multiplyScalar(0.25) });
      const floor = tileFloor(scene, { radius: 7, pattern: 4, base: '#3a1630', glow: pal.g[0], line: '#ffe0ee', lineK: 0.5, alpha: 0.72 });
      tick(x, floor);
      on((f) => { floor.glowC.value.copy(f.accent); floor.level.value = 0.3 + 0.7 * f.I; });
      const rim = neon(scene, ringPts(7, 48).map((p) => [p[0], 0.02, p[1]]), '#ffe0ee', 0.04, true, 1.6);
      // Sea of clouds: big soft sprites in layers.
      const clouds = [];
      const cloudTex = noiseTexture(r, 64, 1);
      for (let i = 0; i < 90; i++) {
        const [px, pz] = spot(r, 8, 120, 4);
        const s = glow(scene, pal.cloud, 14 + r() * 26, [px, -4.5 + r() * 3 + Math.hypot(px, pz) * 0.02, pz], 0.5 + r() * 0.3);
        s.material.blending = THREE.NormalBlending; s.material.opacity = 0.75;
        clouds.push(s);
      }
      void cloudTex;
      for (let i = 0; i < 14; i++) { const [px, pz] = backSpot(r, 40, 110, 1.3); const g = glow(scene, '#ffffff', 30 + r() * 30, [px, 10 + r() * 30, pz], 0.25); g.material.blending = THREE.NormalBlending; g.material.color.copy(C(pal.cloud).lerp(C('#ffffff'), 0.5)); g.material.opacity = 0.5; clouds.push(g); }
      on((f) => clouds.forEach((c, i) => { c.position.x += (0.15 + (i % 5) * 0.05) * f.dt; if (c.position.x > 130) c.position.x = -130; }));
      mesh(scene, new THREE.CylinderGeometry(7, 5, 1.4, 40), std('#4a1c3c', { flatShading: false, roughness: 0.5 }), [0, -2.8, 0]);
      const modules = {
        hearts() {
          const body = new THREE.MeshStandardMaterial({ color: C(pal.g[0]).multiplyScalar(0.35), emissive: C(pal.g[0]), emissiveIntensity: 0.7, roughness: 0.25, flatShading: true });
          const line = new THREE.LineBasicMaterial({ color: hdr('#ffd0e0', 1.8) });
          const edges = new THREE.EdgesGeometry(heart(), 30);
          const list = Array.from({ length: 30 }, () => { const m = mesh(scene, heart(), body); m.add(new THREE.LineSegments(edges, line)); const [px, pz] = spot(r, 5.5, 34, 4.5); m.userData = { px, pz, y: 0.8 + r() * 10, ph: r() * 6, sp: 0.3 + r() * 0.6, s: 0.3 + r() * 0.9 }; return m; });
          on((f) => { body.emissive.copy(f.accent); body.emissiveIntensity = 0.5 + 0.9 * f.pulse * f.I; list.forEach((m) => { const u = m.userData; m.position.set(u.px, u.y + Math.sin(f.t * u.sp + u.ph) * 0.6, u.pz); m.rotation.y = f.t * u.sp + u.ph; m.scale.setScalar(u.s * (1 + 0.25 * f.pulse)); }); });
        },
        lanterns() {
          const n = 70;
          const geo = new THREE.CylinderGeometry(0.22, 0.16, 0.42, 6);
          const im = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ fog: false }), n); im.frustumCulled = false; scene.add(im);
          const seeds = Array.from({ length: n }, () => { const [px, pz] = spot(r, 6, 50, 5); return { px, pz, y: r() * 26, sp: 0.25 + r() * 0.5, ph: r() * 6 }; });
          for (let i = 0; i < n; i++) im.setColorAt(i, hdr(i % 4 ? '#ffb45a' : pal.g[0], 2.2));
          const d = new THREE.Object3D();
          on((f) => { seeds.forEach((s, i) => { s.y += s.sp * f.dt * (0.6 + f.I); if (s.y > 26) s.y = -2; d.position.set(s.px + Math.sin(f.t * 0.4 + s.ph) * 0.6, s.y, s.pz); d.rotation.z = Math.sin(f.t + s.ph) * 0.1; d.updateMatrix(); im.setMatrixAt(i, d.matrix); }); im.instanceMatrix.needsUpdate = true; });
        },
        balloons() {
          for (let i = 0; i < 5; i++) {
            const [px, pz] = spot(r, 6.5, 16, 4.5); const g = new THREE.Group(); g.position.set(px, 0, pz); scene.add(g);
            for (let k = 0; k < 5; k++) { const b = mesh(g, new THREE.SphereGeometry(0.42, 14, 10), std(pal.g[k % 3], { flatShading: false, roughness: 0.25, emissive: pal.g[k % 3], emissiveIntensity: 0.35 }), [(r() - 0.5) * 1.1, 3 + r() * 1.2, (r() - 0.5) * 1.1], [1, 1.2, 1]); g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([b.position.clone(), V(0, -1.4, 0)]), new THREE.LineBasicMaterial({ color: '#ffe0ee' }))); }
            const ph = r() * 6; on((f) => { g.position.y = Math.sin(f.t * 0.7 + ph) * 0.25 + 0.12 * f.pulse; g.rotation.z = Math.sin(f.t * 0.5 + ph) * 0.06; });
          }
        },
        petals() { tick(x, particles(scene, { r, count: 500, box: [34, 14, 26], center: [0, 7, -3], vel: [0.5, -0.9, 0], size: 0.16, color: pal.g[0], color2: '#ffd0e0', k: 1.2, wobble: 0.9, opacity: 0.9 })); },
        arch() {
          const g = new THREE.Group(); g.position.set(0, 3.6, -8.5); scene.add(g);
          const tubes = [3.6, 2.8, 2].map((s, i) => neon(g, heartPts(s, 48), pal.g[i % 3], 0.07 - i * 0.012));
          glow(g, pal.g[0], 12, [0, 0, -0.3], 0.3);
          on((f) => tubes.forEach((m, i) => { m.material.color.copy(i % 2 ? f.accent2 : f.accent).multiplyScalar(0.75 + 1.0 * Math.max(0, Math.sin(f.t * 2.5 - i)) * (0.3 + f.I)); m.scale.setScalar(1 + 0.04 * f.pulse); }));
        },
        strings() { const n = 6; for (let i = 0; i < n; i++) { const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2; stringLights(scene, r, V(Math.sin(a0) * 7.2, 3, Math.cos(a0) * 7.2), V(Math.sin(a1) * 7.2, 3, Math.cos(a1) * 7.2), ['#ffd9a0', pal.g[0]], 12, 0.9); mesh(scene, new THREE.CylinderGeometry(0.035, 0.035, 5, 5), std('#ffe0ee', { emissive: '#ffe0ee', emissiveIntensity: 0.2 }), [Math.sin(a0) * 7.2, 0.5, Math.cos(a0) * 7.2]); } },
        sparkles() { tick(x, particles(scene, { r, count: 260, box: [26, 10, 20], center: [0, 5, -2], size: 0.1, color: '#ffffff', color2: pal.g[1], k: 2.4, wobble: 0.6, twinkle: 1 })); },
      };
      pickN(r, ['hearts', 'lanterns', 'balloons', 'petals', 'arch', 'strings', 'sparkles'], 5).forEach((m) => modules[m]());
      on((f) => rim.material.color.copy(f.accent).lerp(C('#ffe0ee'), 0.4).multiplyScalar(1.1 + 1.6 * f.pulse));
      chorusFireworks(x, 16);
      return { reflect: true, exposure: 1.0 };
    },
  },
};
