// Shared building blocks for the 3D scenes: sky, floors, water, lava,
// particles, light beams, glow sprites, fireworks, string lights.
// Colours above 1.0 are intentional: the bloom pass turns them into glow.
import * as THREE from 'three';

export const C = (c) => new THREE.Color(c);
export const hdr = (c, k = 2) => new THREE.Color(c).multiplyScalar(k);

export const NOISE = /* glsl */`
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hash3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<5;i++){ s += a*noise(p); p = p*2.03+7.1; a *= 0.5; } return s; }
`;

// ---------------------------------------------------------------- sky ------
export function sky(scene, o) {
  const u = {
    top: { value: C(o.top) }, mid: { value: C(o.mid) }, bot: { value: C(o.bot) },
    stars: { value: o.stars ?? 0 }, neb: { value: o.neb ?? 0 },
    nebA: { value: C(o.nebA || '#000') }, nebB: { value: C(o.nebB || '#000') },
    aur: { value: o.aur ?? 0 }, aurC: { value: C(o.aurC || '#6dffb5') },
    moonDir: { value: new THREE.Vector3(...(o.moonDir || [0.3, 0.5, -1])).normalize() },
    moonC: { value: C(o.moonC || '#000') }, moonSize: { value: o.moonSize ?? 0.05 },
    time: { value: 0 }, pulse: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u,
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      uniform vec3 top, mid, bot, nebA, nebB, aurC, moonC, moonDir;
      uniform float stars, neb, aur, moonSize, time, pulse;
      varying vec3 vDir;
      ${NOISE}
      void main(){
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(mid, top, smoothstep(0.0, 0.65, h));
        col = mix(col, bot, smoothstep(0.22, -0.04, h));
        if (neb > 0.0) {
          vec2 q = d.xz / (abs(d.y) + 0.4);
          float n1 = fbm(q*1.4 + time*0.008), n2 = fbm(q*2.6 - time*0.011 + 9.0);
          col += (nebA*smoothstep(0.42, 0.85, n1) + nebB*smoothstep(0.5, 0.9, n2)) * neb * smoothstep(-0.05, 0.35, h);
        }
        if (stars > 0.0) {
          vec3 p = d*150.0; vec3 c = floor(p); float s = hash3(c);
          float tw = 0.55 + 0.45*sin(time*2.0 + s*50.0);
          float m = smoothstep(0.42, 0.0, length(fract(p) - 0.5));
          col += vec3(1.0, 0.95, 0.88) * step(1.0 - stars*0.05, s) * m * tw * 2.2 * smoothstep(-0.02, 0.2, h);
        }
        if (aur > 0.0) {
          float x = atan(d.x, -d.z);
          float w = fbm(vec2(x*2.2 + time*0.05, time*0.03));
          float band = h - 0.14 - w*0.3;
          float cur = smoothstep(0.0, 0.04, band) * smoothstep(0.42, 0.04, band);
          float streak = 0.45 + 0.55*noise(vec2(x*46.0, time*0.35));
          col += mix(aurC, aurC.gbr, smoothstep(0.1, 0.4, band)) * cur * streak * aur * (0.8 + 0.6*pulse);
        }
        float md = distance(d, moonDir);
        // Sun or moon: darker toward the bottom and rim, with faint markings, and a halo.
        float disc = smoothstep(moonSize, moonSize*0.95, md);
        float shade = mix(0.5, 1.0, clamp((d.y - moonDir.y)/max(moonSize, 0.001)*0.5 + 0.5, 0.0, 1.0))*(1.0 - 0.35*pow(clamp(md/max(moonSize, 0.001), 0.0, 1.0), 4.0));
        shade *= 0.78 + 0.34*fbm((d.xy - moonDir.xy)/max(moonSize, 0.001)*2.2 + 4.0);
        col = mix(col, moonC*shade*0.95 + col*0.75, disc);
        col += moonC * (0.17*exp(-md*9.0) + 0.06*exp(-md*2.5)) * (1.0 - disc);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), mat);
  mesh.renderOrder = -10;
  scene.add(mesh);
  return u;
}

// ------------------------------------------------------------- textures ----
let glowTex = null;
export function glowTexture() {
  if (glowTex) return glowTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.12)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(cv);
  return glowTex;
}

export function noiseTexture(r, size = 256, contrast = 1) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const g = cv.getContext('2d');
  const img = g.createImageData(size, size);
  const grid = (n) => Array.from({ length: n * n }, () => r());
  const layers = [8, 16, 32, 64].map((n) => ({ n, v: grid(n) }));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let s = 0, a = 0.5;
    for (const { n, v } of layers) {
      const fx = (x / size) * n, fy = (y / size) * n;
      const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
      const at = (i, j) => v[((j % n) * n) + (i % n)];
      s += a * ((at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty);
      a *= 0.5;
    }
    const c = Math.max(0, Math.min(255, ((s / 0.94 - 0.5) * contrast + 0.5) * 255));
    const i = (y * size + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = c; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// --------------------------------------------------------------- glows -----
export function glow(parent, color, size, pos = [0, 0, 0], k = 1.5) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: hdr(color, k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  s.scale.setScalar(size); s.position.set(...pos);
  parent.add(s);
  return s;
}

// Soft pool of light lying on the ground.
export function pool(scene, color, size, pos = [0, 0.03, 0], k = 0.8) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: glowTexture(), color: hdr(color, k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(...pos);
  scene.add(m);
  return m;
}

// ------------------------------------------------------------ particles ----
export function particles(scene, o) {
  const n = o.count;
  const pos = new Float32Array(n * 3), seed = new Float32Array(n * 4);
  const r = o.r || Math.random;
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (r() - 0.5) * o.box[0]; pos[i * 3 + 1] = (r() - 0.5) * o.box[1]; pos[i * 3 + 2] = (r() - 0.5) * o.box[2];
    for (let k = 0; k < 4; k++) seed[i * 4 + k] = r();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
  const u = {
    time: { value: 0 }, size: { value: o.size ?? 0.1 }, wobble: { value: o.wobble ?? 0 }, twinkle: { value: o.twinkle ?? 0 },
    vel: { value: new THREE.Vector3(...(o.vel || [0, 0, 0])) }, box: { value: new THREE.Vector3(...o.box) },
    center: { value: new THREE.Vector3(...(o.center || [0, 0, 0])) },
    color: { value: hdr(o.color || '#fff', o.k ?? 1.6) }, color2: { value: hdr(o.color2 || o.color || '#fff', o.k ?? 1.6) },
    opacity: { value: o.opacity ?? 1 }, scale: { value: 700 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, fog: false,
    blending: o.additive === false ? THREE.NormalBlending : THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec4 seed; uniform float time, size, wobble, twinkle, scale; uniform vec3 vel, box, center;
      varying float vA; varying float vS;
      void main(){
        vec3 p = position + vel*time*(0.6 + 0.8*seed.x);
        p += wobble*vec3(sin(time*(0.5+seed.y) + seed.z*6.28), 0.5*sin(time*(0.7+seed.z) + seed.x*6.28), cos(time*(0.6+seed.x) + seed.y*6.28));
        p = mod(p + box*0.5, box) - box*0.5 + center;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = size*(0.45 + seed.w)*scale / max(0.5, -mv.z);
        vA = 1.0 - twinkle*(0.5 + 0.5*sin(time*(2.0 + seed.y*4.0) + seed.x*30.0));
        vS = seed.z;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 color, color2; uniform float opacity; varying float vA; varying float vS;
      void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.05, d);
        gl_FragColor = vec4(mix(color, color2, vS), a*vA*opacity); }`,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);
  return u;
}

// ---------------------------------------------------------------- beams ----
// Volumetric-looking cone of light. Apex at the object's origin, pointing -Y.
export function beam(parent, color, length = 12, radius = 1.6, opacity = 0.35) {
  const geo = new THREE.ConeGeometry(radius, length, 28, 1, true);
  geo.translate(0, -length / 2, 0);
  const mat = new THREE.ShaderMaterial({
    uniforms: { color: { value: hdr(color, 1.4) }, opacity: { value: opacity } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'uniform vec3 color; uniform float opacity; varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ float a = pow(clamp(vUv.y, 0.0, 1.0), 1.5) * pow(abs(dot(normalize(vN), vV)), 1.4); gl_FragColor = vec4(color, a*opacity); }',
  });
  const m = new THREE.Mesh(geo, mat);
  parent.add(m);
  return m;
}

// --------------------------------------------------------------- floors ----
// Glossy tiled floor. Semi-transparent so mirrored dancers show through it
// as a reflection. pattern: 0 checker, 1 random flashes, 2 rings, 3 chase,
// 4 ice / marble (no tiles).
export function tileFloor(scene, o) {
  const u = {
    base: { value: C(o.base || '#14121a') }, lineC: { value: hdr(o.line || '#000', o.lineK ?? 1) }, glowC: { value: hdr(o.glow || '#c9b089', 1) },
    time: { value: 0 }, pulse: { value: 0 }, beat: { value: 0 }, pattern: { value: o.pattern ?? 0 },
    radius: { value: o.radius ?? 9 }, alpha: { value: o.alpha ?? 0.8 }, level: { value: 1 }, tile: { value: o.tile ?? 1 },
  };
  const geo = o.rect ? new THREE.PlaneGeometry(o.rect[0], o.rect[1]) : new THREE.CircleGeometry(o.radius ?? 9, 64);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, fog: false,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: /* glsl */`
      uniform vec3 base, lineC, glowC; uniform float time, pulse, beat, pattern, radius, alpha, level, tile;
      varying vec3 vW;
      ${NOISE}
      void main(){
        vec2 p = vW.xz / tile; float r = length(vW.xz);
        vec2 cell = floor(p); vec2 f = fract(p);
        float edge = min(min(f.x, 1.0-f.x), min(f.y, 1.0-f.y));
        float line = smoothstep(0.035, 0.0, edge);
        float hsh = hash(cell);
        float lit;
        if (pattern < 0.5) lit = step(0.5, mod(cell.x + cell.y, 2.0))*0.5 + hsh*0.35;
        else if (pattern < 1.5) lit = step(0.8 - 0.2*pulse, hash(cell + floor(beat)*1.37));
        else if (pattern < 2.5) lit = smoothstep(0.55, 1.0, sin(length(cell + 0.5)*1.3 - time*3.5));
        else if (pattern < 3.5) lit = smoothstep(0.65, 1.0, sin((cell.x + cell.y)*0.8 - time*5.0));
        else { line = smoothstep(0.02, 0.0, abs(fbm(vW.xz*0.9) - 0.5))*0.6; lit = 0.25 + 0.5*fbm(vW.xz*0.35 + time*0.02); hsh = 0.6; }
        vec3 col = base*(0.45 + 0.55*hsh) + glowC*lit*level*(0.55 + 0.7*pulse)*(pattern < 0.5 ? 1.0 : 0.42) + lineC*line;
        float fade = smoothstep(radius, radius*0.6, r);
        gl_FragColor = vec4(col*fade, alpha);
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = 2;
  scene.add(m);
  // Dark slab below, so the reflection has something to sit on.
  const under = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: o.under || '#050408', fog: false }));
  under.position.y = -2.05;
  scene.add(under);
  return u;
}

// Clock, beat and colour shared by a scene's ground shaders; the stage updates it.
export const live = (scene) => scene.userData.live ||= { time: { value: 0 }, pulse: { value: 0 }, beatT: { value: 0 }, amt: { value: 0 }, accent: { value: C('#fff') }, lead: { value: new THREE.Vector2() } };

// Matte ground: fine grain, drifts, a little glitter, and rings of light that
// run outward from the lead dancer on the beat. Gentle dunes away from the centre.
export function ground(scene, r, o) {
  const geo = new THREE.CircleGeometry(o.radius ?? 80, 96, 0, Math.PI * 2);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  const flat = o.flat ?? 7, h = o.dunes ?? 0;
  if (h) {
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z);
      const k = Math.max(0, Math.min(1, (d - flat) / 14));
      p.setY(i, k * k * h * (Math.sin(x * 0.21 + 1.3) * Math.cos(z * 0.17) + 0.6 * Math.sin(x * 0.07 + z * 0.11)));
    }
    geo.computeVertexNormals();
  }
  const tex = noiseTexture(r, 256, 0.9);
  tex.repeat.set(14, 14);
  const mat = new THREE.MeshStandardMaterial({ color: o.color, roughness: o.rough ?? 0.95, map: tex, bumpMap: tex, bumpScale: o.bump ?? 0.6 });
  const shared = live(scene);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { gTime: shared.time, gBeatT: shared.beatT, gAmt: shared.amt, gAccent: shared.accent, gLead: shared.lead });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGw = (modelMatrix*vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vGw; uniform float gTime, gBeatT, gAmt; uniform vec3 gAccent; uniform vec2 gLead;
      ${NOISE}`).replace('#include <map_fragment>', `#include <map_fragment>
      vec2 gp = vGw.xz; float gd = length(gp - cameraPosition.xz);
      float grain = noise(gp*38.0)*0.6 + noise(gp*90.0)*0.4;
      float drift = 0.5 + 0.5*sin(gp.y*5.0 + 2.6*noise(gp*0.8) + 1.4*noise(gp*2.3));
      diffuseColor.rgb *= 0.92 + (0.34*grain - 0.10)*smoothstep(16.0, 3.0, gd) + 0.10*drift*smoothstep(26.0, 6.0, gd);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float gr = length(gp - gLead);
      float wave = exp(-pow(gr - 1.0 - gBeatT*7.0, 2.0)*3.5)*exp(-gBeatT*3.2)*smoothstep(9.0, 2.0, gr);
      totalEmissiveRadiance += gAccent*gAmt*(0.30*wave + 0.10*exp(-gr*gr*0.09));
      float gl = hash(floor(gp*26.0)); float gls = step(0.988, gl)*smoothstep(0.35, 0.1, length(fract(gp*26.0) - 0.5));
      totalEmissiveRadiance += (0.5 + gAccent)*gls*pow(0.5 + 0.5*sin(gTime*(1.0 + 3.0*fract(gl*91.0)) + gl*400.0 + gd*3.0), 8.0)*smoothstep(13.0, 4.0, gd)*0.9;`);
  };
  const m = new THREE.Mesh(geo, mat);
  m.position.y = o.y ?? 0;
  scene.add(m);
  return m;
}

export function water(scene, o) {
  const u = {
    deep: { value: C(o.deep) }, skyC: { value: C(o.sky) }, glint: { value: hdr(o.glint || '#fff', 2.2) },
    moonDir: { value: new THREE.Vector3(...(o.moonDir || [0.3, 0.5, -1])).normalize() }, time: { value: 0 }, pulse: { value: 0 },
  };
  const geo = new THREE.PlaneGeometry(700, 700); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: u, fog: false,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: /* glsl */`
      uniform vec3 deep, skyC, glint, moonDir; uniform float time, pulse; varying vec3 vW;
      ${NOISE}
      void main(){
        vec2 p = vW.xz;
        float n1 = noise(p*0.35 + vec2(time*0.25, time*0.12)), n2 = noise(p*1.1 - vec2(time*0.3, time*0.22)), n3 = noise(p*3.1 + time*0.5);
        vec3 nrm = normalize(vec3((n1 - 0.5)*0.5 + (n2 - 0.5)*0.35 + (n3 - 0.5)*0.2, 1.0, (n2 - 0.5)*0.5 + (n1 - 0.5)*0.3 + (n3 - 0.5)*0.2));
        vec3 v = normalize(cameraPosition - vW);
        float fres = pow(1.0 - clamp(dot(v, nrm), 0.0, 1.0), 3.0);
        vec3 col = mix(deep, skyC, clamp(fres*1.3 + 0.08, 0.0, 1.0));
        vec3 rf = reflect(-v, nrm);
        float sp = pow(max(dot(rf, moonDir), 0.0), 160.0) + 0.12*pow(max(dot(rf, moonDir), 0.0), 18.0);
        col += glint*sp*(0.8 + 0.4*pulse);
        float dist = length(vW.xz - cameraPosition.xz);
        col = mix(col, skyC, smoothstep(60.0, 320.0, dist));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = o.y ?? -0.4;
  scene.add(m);
  return u;
}

export function lava(scene, o) {
  const u = { hot: { value: hdr(o.hot, 2.6) }, warm: { value: hdr(o.warm, 1.2) }, crust: { value: C(o.crust) }, time: { value: 0 }, pulse: { value: 0 }, fogC: { value: C(o.fog) } };
  const geo = new THREE.PlaneGeometry(600, 600); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: u, fog: false,
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: /* glsl */`
      uniform vec3 hot, warm, crust, fogC; uniform float time, pulse; varying vec3 vW;
      ${NOISE}
      void main(){
        vec2 p = vW.xz*0.16;
        vec2 q = p + 0.6*vec2(fbm(p + time*0.03), fbm(p + 5.2 - time*0.025));
        float n = fbm(q*1.6);
        float vein = pow(clamp(1.0 - abs(n*2.0 - 1.0), 0.0, 1.0), 7.0);
        float glowA = smoothstep(0.35, 0.75, fbm(q*0.7 + time*0.02));
        vec3 col = crust*(0.5 + n) + warm*glowA*0.35 + hot*vein*(0.6 + 0.6*pulse + 0.3*glowA);
        float dist = length(vW.xz - cameraPosition.xz);
        col = mix(col, fogC, smoothstep(40.0, 260.0, dist));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = o.y ?? -0.6;
  scene.add(m);
  return u;
}

// --------------------------------------------------------------- ridges ----
// A ring of silhouette hills / mountains / tree line around the scene.
export function ridge(scene, r, o) {
  const N = o.segments ?? 220, R = o.radius, pts = [], idx = [];
  const ph = r() * 100, jag = o.jag ?? 0;
  const noise1 = (a) => 0.5 + 0.28 * Math.sin(a * 3 + ph) + 0.18 * Math.sin(a * 7.3 + ph * 2) + 0.1 * Math.sin(a * 17.1 + ph * 3) + jag * (((Math.sin(a * 211.7 + ph) * 43758.5) % 1 + 1) % 1 - 0.5);
  const top = [];
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const x = Math.sin(a) * R, z = Math.cos(a) * R;
    // Keep the view behind the camera low.
    const front = Math.max(0, Math.cos(a)) ** 2;
    const y = (o.base ?? 0) + o.height * Math.max(0.05, noise1(a)) * (1 - 0.7 * front);
    pts.push(x, -6, z, x, y, z);
    top.push(new THREE.Vector3(x, y, z));
    if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  geo.setIndex(idx);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: o.color, side: THREE.DoubleSide, fog: false }));
  scene.add(m);
  if (o.rim) scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(top), new THREE.LineBasicMaterial({ color: hdr(o.rim, o.rimK ?? 1.3), fog: false })));
  return m;
}

// ------------------------------------------------------------ fireworks ----
export function fireworks(scene, r, bursts = 6, per = 110) {
  const pool = [];
  for (let b = 0; b < bursts; b++) {
    const dir = new Float32Array(per * 3);
    for (let i = 0; i < per; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(0.55 + 0.45 * r()); dir.set([v.x, v.y, v.z], i * 3); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(dir, 3));
    const u = { age: { value: 9 }, origin: { value: new THREE.Vector3() }, color: { value: C('#fff') }, spread: { value: 6 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: 'uniform float age, spread; uniform vec3 origin; varying float vA; void main(){ vec3 p = origin + position*spread*(1.0 - exp(-age*2.4)) - vec3(0.0, age*age*0.9, 0.0); vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv; vA = clamp(1.0 - age/1.8, 0.0, 1.0); gl_PointSize = (2.0 + 5.0*vA)*120.0/max(1.0, -mv.z); }',
      fragmentShader: 'uniform vec3 color; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(color, smoothstep(0.5, 0.0, d)*vA*vA); }',
    });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; scene.add(pts);
    pool.push(u);
  }
  let next = 0;
  return {
    fire(pos, color, spread = 6) { const u = pool[next++ % pool.length]; u.origin.value.set(...pos); u.color.value.copy(hdr(color, 2.6)); u.spread.value = spread; u.age.value = 0; },
    update(dt) { for (const u of pool) u.age.value += dt; },
  };
}

// --------------------------------------------------------- string lights ---
export function stringLights(scene, r, a, b, colors, n = 14, sag = 0.7) {
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ fog: false }), n);
  const d = new THREE.Object3D(), pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = new THREE.Vector3().lerpVectors(a, b, t); p.y -= Math.sin(t * Math.PI) * sag;
    pts.push(p);
    if (i < n) { const q = new THREE.Vector3().lerpVectors(a, b, (i + 0.5) / n); q.y -= Math.sin(((i + 0.5) / n) * Math.PI) * sag + 0.08; d.position.copy(q); d.updateMatrix(); bulbs.setMatrixAt(i, d.matrix); bulbs.setColorAt(i, hdr(colors[Math.floor(r() * colors.length)], 2.4)); }
  }
  scene.add(bulbs, new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#111' })));
  return bulbs;
}

// Neon tube through a list of [x, y] points.
export function neon(parent, pts, color, radius = 0.05, closed = true, k = 2.4) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2] || 0)), closed, 'catmullrom', 0.05);
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.min(240, pts.length * 12), radius, 6, closed), new THREE.MeshBasicMaterial({ color: hdr(color, k), fog: false }));
  parent.add(m);
  return m;
}
