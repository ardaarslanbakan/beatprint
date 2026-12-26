// Effects tied to the dancers: ribbons of light from the hands, sparks on a
// good hit, contact shadows, and the crowd behind them.
import * as THREE from 'three';
import { C, hdr } from './kit.js';

// A ribbon that follows a point and fades out behind it.
export function trail(scene, color, { points = 26, life = 0.42, width = 0.05 } = {}) {
  const pos = new Float32Array(points * 2 * 3), a = new Float32Array(points * 2), side = new Float32Array(points * 2), idx = [];
  for (let i = 0; i < points; i++) { side[i * 2] = -1; side[i * 2 + 1] = 1; if (i < points - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  const geo = new THREE.BufferGeometry();
  const pa = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage), aa = new THREE.BufferAttribute(a, 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', pa); geo.setAttribute('a', aa); geo.setAttribute('side', new THREE.BufferAttribute(side, 1)); geo.setIndex(idx);
  const u = { color: { value: C(color) }, k: { value: 1 } };
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: 'attribute float a, side; varying float vA, vS; void main(){ vA = a; vS = side; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 color; uniform float k; varying float vA, vS; void main(){ float c = 1.0 - abs(vS); float core = smoothstep(0.55, 1.0, c); gl_FragColor = vec4(color*(0.7 + 1.8*core), vA*vA*k*(0.35*c + 0.5*core)); }',
  }));
  m.frustumCulled = false; m.renderOrder = 6; scene.add(m);
  let hist = [];
  const d = new THREE.Vector3(), v = new THREE.Vector3(), n = new THREE.Vector3();
  return {
    update(p, t, camera, k, snap) {
      if (snap) hist = [];
      hist.unshift({ t, p: p.clone() });
      while (hist.length > points || (hist.length > 1 && t - hist[hist.length - 1].t > life)) hist.pop();
      u.k.value = k; m.visible = k > 0.01;
      for (let i = 0; i < points; i++) {
        const h = hist[Math.min(i, hist.length - 1)], q0 = hist[Math.max(0, Math.min(i, hist.length - 1) - 1)].p, q1 = hist[Math.min(hist.length - 1, i + 1)].p;
        const age = Math.min(1, (t - h.t) / life);
        d.subVectors(q0, q1); v.subVectors(camera.position, h.p); n.crossVectors(d, v);
        const speed = d.length(); if (n.lengthSq() < 1e-10) n.set(0, 1, 0); n.normalize().multiplyScalar(width * (1 - age * 0.85));
        pos.set([h.p.x - n.x, h.p.y - n.y, h.p.z - n.z, h.p.x + n.x, h.p.y + n.y, h.p.z + n.z], i * 6);
        // Only a moving hand draws a ribbon.
        a[i * 2] = a[i * 2 + 1] = i >= hist.length ? 0 : (1 - age) * Math.min(1, speed * 16);
      }
      pa.needsUpdate = aa.needsUpdate = true;
    },
  };
}

// Short bursts of glitter.
export function sparks(scene, bursts = 6, per = 46) {
  const list = [];
  for (let b = 0; b < bursts; b++) {
    const dir = new Float32Array(per * 3), v = new THREE.Vector3();
    for (let i = 0; i < per; i++) { v.randomDirection().multiplyScalar(0.25 + 0.75 * Math.random()); dir.set([v.x, v.y, v.z], i * 3); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(dir, 3));
    const u = { age: { value: 9 }, origin: { value: new THREE.Vector3() }, color: { value: C('#fff') }, k: { value: 1 }, px: { value: 800 } };
    const pts = new THREE.Points(geo, new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: 'uniform float age, k, px; uniform vec3 origin; varying float vA; void main(){ float r = fract(sin(dot(position, vec3(12.98, 78.2, 37.7)))*43758.5); vec3 p = origin + position*(0.45 + 0.75*k)*(1.0 - exp(-age*5.0)) - vec3(0.0, 1.5*age*age, 0.0); vec4 mv = modelViewMatrix*vec4(p, 1.0); gl_Position = projectionMatrix*mv; vA = clamp(1.0 - age/(0.45 + 0.4*r), 0.0, 1.0)*(0.6 + 0.4*sin(age*50.0 + r*40.0)); gl_PointSize = (0.012 + 0.022*r)*px/max(0.5, -mv.z)*(0.4 + vA); }',
      fragmentShader: 'uniform vec3 color; varying float vA; void main(){ vec2 q = abs(gl_PointCoord - 0.5); float s = max(0.0, 1.0 - 7.0*sqrt(q.x*q.y) - 1.6*max(q.x, q.y)); gl_FragColor = vec4(color, s*vA); }',
    }));
    pts.frustumCulled = false; pts.renderOrder = 7; scene.add(pts); list.push({ u, pts });
  }
  let next = 0;
  return {
    fire(p, color, k = 1) { const { u } = list[next++ % list.length]; u.origin.value.copy(p); u.color.value.copy(hdr(color, 2.4)); u.k.value = k; u.age.value = 0; },
    update(dt, px) { for (const { u, pts } of list) { u.age.value += dt; u.px.value = px; pts.visible = u.age.value < 0.9; } },
  };
}

// Soft dark patches under each foot and the body, all dancers in one draw.
export function shadows(scene, max) {
  const geo = new THREE.PlaneGeometry(1, 1); geo.rotateX(-Math.PI / 2);
  const op = new THREE.InstancedBufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('op', op);
  const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    vertexShader: 'attribute float op; varying vec2 vU; varying float vO; void main(){ vU = uv; vO = op; gl_Position = projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vU; varying float vO; void main(){ float d = length(vU - 0.5)*2.0; float a = 1.0 - smoothstep(0.0, 1.0, d); gl_FragColor = vec4(0.0, 0.0, 0.0, a*a*vO); }',
  }), max);
  m.frustumCulled = false; m.renderOrder = 2.5; m.position.y = 0.022; scene.add(m);
  const o = new THREE.Object3D();
  let n = 0;
  return {
    begin() { n = 0; },
    add(x, z, size, k) { if (n >= max) return; o.position.set(x, n * 0.0002, z); o.scale.set(size, 1, size); o.updateMatrix(); m.setMatrixAt(n, o.matrix); op.array[n++] = k; },
    end() { m.count = n; m.instanceMatrix.needsUpdate = true; op.needsUpdate = true; },
  };
}

// People dancing in the dark behind the stage: shoulders, heads and raised
// arms, lit from the edges, some with glow sticks. More arrive as the music builds.
export function crowd(scene, r, colors, count = 60) {
  const pieces = [];
  const piece = (g, arm, stick, y0 = 0) => { const q = g.index ? g.toNonIndexed() : g; pieces.push({ p: q.attributes.position.array, arm, stick, y0 }); };
  const at = (g, x, y, z, rz = 0, rx = 0) => { g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z); return g; };
  piece(at(new THREE.CylinderGeometry(0.175, 0.12, 0.34, 8), 0, 1.17, 0).scale(1, 1, 0.62), 0, 0);
  piece(at(new THREE.CylinderGeometry(0.12, 0.15, 0.18, 8), 0, 0.91, 0).scale(1, 1, 0.7), 0, 0);
  piece(at(new THREE.CylinderGeometry(0.055, 0.175, 0.1, 8), 0, 1.39, 0).scale(1, 1, 0.66), 0, 0);
  piece(at(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 6), 0, 1.47, 0), 0, 0);
  for (const s of [-1, 1]) {
    piece(at(new THREE.CylinderGeometry(0.075, 0.052, 0.44, 6), s * 0.078, 0.62, 0, s * 0.04), 0, 0);
    piece(at(new THREE.CylinderGeometry(0.052, 0.034, 0.42, 6), s * 0.092, 0.2, 0), 0, 0);
  }
  piece(at(new THREE.IcosahedronGeometry(0.115, 1), 0, 1.58, 0).scale(0.92, 1, 1), 0, 0);
  for (const s of [-1, 1]) {
    piece(at(new THREE.CylinderGeometry(0.045, 0.055, 0.34, 5), s * 0.26, 1.46, 0.02, -s * 0.45), s, 0);
    piece(at(new THREE.CylinderGeometry(0.032, 0.042, 0.32, 5), s * 0.34, 1.76, 0.04, -s * 0.06), s, 0);
    piece(at(new THREE.IcosahedronGeometry(0.05, 0), s * 0.35, 1.95, 0.05), s, 0);
    piece(at(new THREE.CylinderGeometry(0.016, 0.016, 0.32, 5), s * 0.35, 2.05, 0.05, 1.2), s, 1);
  }
  const total = pieces.reduce((n, p) => n + p.p.length, 0);
  const pos = new Float32Array(total), kind = new Float32Array((total / 3) * 2);
  let o = 0;
  for (const p of pieces) { pos.set(p.p, o); for (let i = 0; i < p.p.length / 3; i++) { kind[(o / 3 + i) * 2] = p.arm; kind[(o / 3 + i) * 2 + 1] = p.stick; } o += p.p.length; }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('kind', new THREE.BufferAttribute(kind, 2));
  const place = new Float32Array(count * 4), seed = new Float32Array(count * 4), tint = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const row = i % 3, a = ((Math.floor(i / 3) + 0.5 + (r() - 0.5) * 0.7) / Math.ceil(count / 3) - 0.5) * 2.7;
    const d = 6.4 + row * 1.0 + r() * 0.5;
    place.set([Math.sin(a) * d * 1.25, -Math.cos(a) * d + 1.2, 0.88 + r() * 0.24, -a * 0.8], i * 4);
    // phase, how high the arms go, rank (who arrives first), glow stick or not
    seed.set([r() * 6.28, r() < 0.62 ? 0.6 + 0.4 * r() : 0.0, r(), r() < 0.4 ? 1 : 0], i * 4);
    const c = C(colors[i % colors.length]); tint.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('place', new THREE.InstancedBufferAttribute(place, 4));
  geo.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
  geo.setAttribute('tint', new THREE.InstancedBufferAttribute(tint, 3));
  geo.instanceCount = count;
  const u = { time: { value: 0 }, pulse: { value: 0 }, frac: { value: 0 }, I: { value: 0 }, accent: { value: C('#fff') } };
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: u, side: THREE.DoubleSide, fog: false,
    vertexShader: /* glsl */`
      attribute vec2 kind; attribute vec4 place, seed; attribute vec3 tint; uniform float time, pulse, frac, I;
      varying vec3 vW, vT; varying float vS, vH, vOn;
      void main(){
        float on = smoothstep(seed.z - 0.12, seed.z, frac*1.12);
        vec3 p = position; float up = seed.y*smoothstep(0.25, 0.7, I);
        if (abs(kind.x) > 0.5) {
          // Swing the arm about the shoulder: down at the side, or up and waving.
          vec2 s = vec2(kind.x*0.19, 1.33); vec2 q = p.xy - s;
          float a = kind.x*(1.0 - up)*2.75 + up*(0.28*sin(time*3.1 + seed.x) - kind.x*0.12*pulse);
          p.xy = s + mat2(cos(a), -sin(a), sin(a), cos(a))*q;
        }
        float sway = 0.05*sin(time*2.2 + seed.x);
        p.x += sway*p.y*0.6; p.y += (0.10*pulse*(0.4 + I)*(0.5 + 0.5*sin(seed.x*3.0)))*step(0.3, p.y);
        if (kind.y > 0.5 && (seed.w < 0.5 || up < 0.3)) p = vec3(0.0, 1.0, 0.0);
        p *= place.z*step(0.001, on); vOn = on;
        float c = cos(place.w), sn = sin(place.w);
        vec3 w = vec3(p.x*c + p.z*sn + place.x, p.y, -p.x*sn + p.z*c + place.y);
        vW = w; vT = tint; vS = kind.y; vH = position.y;
        gl_Position = projectionMatrix*viewMatrix*vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 accent; uniform float pulse, I; varying vec3 vW, vT; varying float vS, vH, vOn;
      void main(){
        if (vW.y > vOn*2.8) discard;
        vec3 V = normalize(cameraPosition - vW), N = cross(dFdx(vW), dFdy(vW)); float nl = length(N); N = nl > 1e-12 ? N/nl : V; if (dot(N, V) < 0.0) N = -N;
        float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.2);
        vec3 light = mix(vT, accent, 0.45);
        vec3 col = vec3(0.012, 0.010, 0.018) + light*rim*(0.75 + 0.7*pulse*I)*smoothstep(0.2, 1.4, vH) + light*0.12*max(0.0, N.y) + accent*0.05*max(0.0, N.z)*I;
        if (vS > 0.5) col = vT*(2.0 + 1.6*pulse);
        gl_FragColor = vec4(col, 1.0);
      }`,
  }));
  m.frustumCulled = false; scene.add(m);
  return (pulse, frac, t, dt, I, accent) => {
    u.time.value = t; u.pulse.value = pulse; u.I.value = I; u.accent.value.copy(accent);
    u.frac.value += (frac - u.frac.value) * Math.min(1, dt * 1.6);
    m.visible = u.frac.value > 0.01;
  };
}
