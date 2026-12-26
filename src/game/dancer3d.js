// Crystal dancer: one continuous faceted body, lofted over the joints from
// figure.js `solve` every frame, plus a head with hair, hands and shoes. The
// surface is a stylised gem: flat facets that reflect a small made-up light
// studio, an inner glow, and bright cut edges.
import * as THREE from 'three';
import { BODY, HAND_L, HAND_R } from './figure.js';

export const DANCER_H = 1.8;
const H = DANCER_H;
const LIFT = 0.036;                 // sole to ankle, in body heights
const WHITE = new THREE.Color('#ffffff');
const TAU = Math.PI * 2;

// ------------------------------------------------------------- gem shader --
const VERT = /* glsl */`
  attribute vec3 bary; attribute vec2 zone; attribute float fid;
  varying vec3 vB; varying vec2 vZ; varying float vF; varying vec3 vW;
  void main(){ vB = bary; vZ = zone; vF = fid; vec4 w = modelMatrix*vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;
const FRAG = /* glsl */`
  uniform vec3 color, outfit, trim, skyC, floorC, keyC, keyDir, accent;
  uniform float glow, dim, time, pulse, mirror, reveal;
  varying vec3 vB; varying vec2 vZ; varying float vF; varying vec3 vW;
  float hash(float n){ return fract(sin(n*127.1)*43758.5453); }
  // The light the gem sees: sky above, lit floor below, two softboxes and the key light.
  vec3 studio(vec3 d){
    vec3 c = mix(floorC, skyC, smoothstep(-0.5, 0.7, d.y));
    c += accent*smoothstep(-0.25, -0.95, d.y)*(0.35 + 0.5*pulse);
    float box = smoothstep(0.55, 0.7, d.x)*smoothstep(0.75, 0.2, abs(d.y - 0.2)) + 0.6*smoothstep(0.6, 0.78, -d.x)*smoothstep(0.7, 0.1, abs(d.y - 0.35));
    c += vec3(0.9, 0.95, 1.0)*box*0.8;
    c += keyC*pow(max(dot(d, keyDir), 0.0), 14.0)*1.6;
    return c;
  }
  void main(){
    // Dancers appear facet by facet from the floor up.
    float front = reveal*1.25 - (abs(vW.y)/2.2 + 0.16*(hash(vF + 40.0) - 0.5));
    if (reveal < 0.999 && front < 0.0) discard;
    vec3 V = normalize(cameraPosition - vW);
    vec3 N = cross(dFdx(vW), dFdy(vW)); float nl = length(N);
    N = nl > 1e-12 ? N/nl : V;                 // sliver triangles have no normal
    if (dot(N, V) < 0.0) N = -N;
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fres = pow(1.0 - ndv, 2.6);
    float h1 = hash(vF), h2 = hash(vF + 17.3);
    vec3 base = mix(color, outfit, vZ.x);
    vec3 R = reflect(-V, N);
    // Light bouncing around inside: each facet looks in its own direction.
    vec3 T = normalize(refract(-V, N, 0.66) + 0.55*(vec3(h1, h2, hash(vF + 5.1)) - 0.5));
    vec3 inner = studio(vec3(T.x, -T.y, T.z));
    float wrap = clamp(dot(N, keyDir)*0.6 + 0.4, 0.0, 1.0);
    vec3 hemi = mix(floorC, skyC, N.y*0.5 + 0.5);
    vec3 col = base*(0.10 + 0.50*hemi + 0.55*keyC*wrap*wrap);
    col += base*inner*(0.20 + 0.75*h1*h1);
    col += base*glow*(0.12 + 0.20*h2)*(0.5 + 0.5*ndv);
    // Thin-film shimmer on glancing facets.
    vec3 film = 0.5 + 0.5*cos(6.2831*(vec3(0.0, 0.33, 0.67) + ndv*1.1 + h1*0.25));
    col += studio(R)*(0.07 + 0.75*fres)*mix(vec3(1.0), film, 0.45);
    // A facet that catches the light flashes for a moment.
    float tw = smoothstep(0.965, 1.0, sin(time*(0.7 + h1*1.3) + h2*6.2831 + dot(R, vec3(3.0, 2.0, 1.0))));
    col += (0.4*base + 0.35)*tw*(0.35 + 0.65*pulse);
    // Rim light in the accent colour, from behind.
    col += mix(accent, vec3(1.0), 0.25)*fres*(0.55 + 0.4*glow);
    // Cut edges.
    vec3 fw = fwidth(vB)*1.15 + 1e-5;
    vec3 e = smoothstep(vec3(0.0), fw, vB);
    float line = 1.0 - min(min(e.x, e.y), e.z);
    float thin = clamp(1.25 - 5.5*max(fw.x, max(fw.y, fw.z)), 0.06, 1.0);
    col += mix(base, vec3(1.0), 0.45)*line*thin*(0.30 + 0.60*glow)*(0.35 + 1.0*fres);
    col = mix(col, trim*(0.6 + 0.4*glow + 0.5*pulse), vZ.y);
    if (reveal < 0.999) col += (accent + 0.4)*2.0*smoothstep(0.14, 0.0, front);
    float k = dim;
    if (mirror > 0.5) k *= exp(min(0.0, vW.y)*0.9);
    gl_FragColor = vec4(clamp(col*k, 0.0, 12.0), 1.0);
  }`;

// Shared light settings; the stage writes to these once a frame.
export function makeStudio() {
  return {
    skyC: { value: new THREE.Color('#446') }, floorC: { value: new THREE.Color('#112') }, keyC: { value: new THREE.Color('#fff') },
    keyDir: { value: new THREE.Vector3(-0.4, 0.8, 0.45).normalize() }, accent: { value: new THREE.Color('#fff') },
    time: { value: 0 }, pulse: { value: 0 },
  };
}
const gem = (studio, u, mirror) => new THREE.ShaderMaterial({
  uniforms: { ...studio, ...u, dim: { value: mirror ? 0.42 : 1 }, mirror: { value: mirror ? 1 : 0 } },
  vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, fog: false,
});

// ---------------------------------------------------------- rigid pieces ---
// Gives a geometry the attributes the gem shader needs.
let nextFid = 1;
function facet(geo, zone = [0, 0]) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const n = g.attributes.position.count;
  const bary = new Float32Array(n * 3), z = new Float32Array(n * 2), f = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    bary[i * 3 + (i % 3)] = 1;
    if (typeof zone === 'function') { const t = i - (i % 3), p = g.attributes.position; const q = zone((p.getX(t) + p.getX(t + 1) + p.getX(t + 2)) / 3, (p.getY(t) + p.getY(t + 1) + p.getY(t + 2)) / 3, (p.getZ(t) + p.getZ(t + 1) + p.getZ(t + 2)) / 3); z[i * 2] = q[0]; z[i * 2 + 1] = q[1]; }
    else { z[i * 2] = zone[0]; z[i * 2 + 1] = zone[1]; }
    f[i] = nextFid + Math.floor(i / 3);
  }
  nextFid = (nextFid + n / 3) % 5000;
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', g.attributes.position.clone());
  out.setAttribute('bary', new THREE.BufferAttribute(bary, 3));
  out.setAttribute('zone', new THREE.BufferAttribute(z, 2));
  out.setAttribute('fid', new THREE.BufferAttribute(f, 1));
  return out;
}
function merge(list) {
  const out = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['bary', 3], ['zone', 2], ['fid', 1]]) {
    const total = list.reduce((s, g) => s + g.attributes[name].array.length, 0), a = new Float32Array(total);
    let o = 0;
    for (const g of list) { a.set(g.attributes[name].array, o); o += g.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(a, size));
  }
  out.userData.shared = true;
  return out;
}
const move = (g, x, y, z, rx = 0, ry = 0, rz = 0) => { g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); return g; };
const each = (g, fn) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = fn(p.getX(i), p.getY(i), p.getZ(i)); p.setXYZ(i, v[0], v[1], v[2]); } return g; };

// Head: origin at its centre, +Z is the face. Sizes in body heights.
function headGeo(style) {
  const R = BODY.headR;
  const skull = each(new THREE.IcosahedronGeometry(1, 2), (x, y, z) => {
    const jaw = Math.max(0, -y);
    x *= 0.78 * (1 - 0.34 * jaw * jaw); z *= 0.9 - 0.12 * jaw;
    if (z > 0) { z += 0.12 * jaw; z -= 0.10 * Math.exp(-((y - 0.12) ** 2) / 0.03) * Math.max(0, z); }   // chin forward, eye line in
    if (z > 0.5 && Math.abs(x) < 0.25 && y > -0.35 && y < 0.05) z += 0.10;                                // nose
    return [x * R, y * R * 1.2, z * R];
  });
  const parts = [facet(skull, [0, 0])];
  const hair = [1, 0];
  const cap = (low, fringe) => each(new THREE.IcosahedronGeometry(1, 2), (x, y, z) => {
    // Pull the front of the shell back behind the hairline, leaving the face open.
    const face = z > 0.1 && y < fringe;
    const k = face ? 0.62 : 1.0;
    const drop = z < 0.2 && y < -0.1 ? low : 0;
    return [x * R * (face ? 0.7 : 0.93), (y * 1.2 + 0.1 - drop * (-y)) * R, (z * (z > 0 ? 0.98 : 1.1) * k - 0.08) * R];
  });
  if (style === 'bob') {
    parts.push(facet(cap(0.55, 0.42), hair));
    for (const s of [-1, 1]) parts.push(facet(move(new THREE.ConeGeometry(R * 0.42, R * 2.0, 5), s * R * 0.72, -R * 0.35, -R * 0.12, Math.PI, 0, s * 0.1), hair));
  } else if (style === 'spikes') {
    parts.push(facet(cap(0, 0.5), hair));
    const at = [[0, 1.15, 0.45, 0.6], [0, 1.3, 0.05, 0.1], [0, 1.15, -0.4, -0.45], [0.4, 1.1, 0.15, 0.25], [-0.4, 1.1, 0.15, 0.25], [0.35, 1.0, -0.35, -0.5], [-0.35, 1.0, -0.35, -0.5]];
    for (const [x, y, z, tilt] of at) parts.push(facet(move(new THREE.ConeGeometry(R * 0.5, R * 1.0, 5), x * R, (y - 0.12) * R, z * R, tilt, 0, -x * 0.9), hair));
  } else if (style === 'bun') {
    parts.push(facet(cap(0, 0.42), hair));
    parts.push(facet(move(new THREE.IcosahedronGeometry(R * 0.52, 1), 0, R * 1.35, -R * 0.55), hair));
    parts.push(facet(move(new THREE.CylinderGeometry(R * 0.34, R * 0.34, R * 0.12, 7), 0, R * 1.0, -R * 0.42, -0.5), [0, 1]));
  } else {
    parts.push(facet(cap(0, 0.42), hair));
    parts.push(facet(move(new THREE.CylinderGeometry(R * 0.3, R * 0.3, R * 0.16, 7), 0, R * 0.62, -R * 1.12, 1.1), [0, 1]));
  }
  return merge(parts);
}

const GLOVE = [0, 0.3];
// Hand: origin at the wrist, fingers along +Y, palm facing +Z, thumb at +X.
function handGeo(flip) {
  const box = (w, h, d, taper = 1) => each(new THREE.CylinderGeometry(0.5 * taper, 0.5, 1, 5, 1), (x, y, z) => [x * w, (y + 0.5) * h, z * d]);
  const parts = [facet(box(0.05, 0.05, 0.028, 1.15), GLOVE)];
  for (let i = 0; i < 4; i++) {
    const u = i - 1.5;
    parts.push(facet(move(box(0.0135, 0.046 - Math.abs(u - 0.3) * 0.006, 0.0135, 0.6), u * 0.0135, 0.046, 0, 0.12 + 0.05 * i, 0, -u * 0.09), GLOVE));
  }
  parts.push(facet(move(box(0.016, 0.04, 0.016, 0.6), 0.02, 0.012, 0.002, 0.15, 0, -0.75), GLOVE));
  const g = merge(parts);
  if (flip) each(g, (x, y, z) => [-x, y, z]);
  return g;
}

// Shoe: origin at the ankle, toe along +Z, sole at -LIFT.
function shoeGeo() {
  const up = each(new THREE.BoxGeometry(1, 1, 1, 1, 1, 4), (x, y, z) => {
    const v = z + 0.5, top = y > 0;                                 // v: 0 heel, 1 toe
    const w = 0.052 + 0.016 * Math.sin(Math.min(1, v * 1.25) * Math.PI * 0.75) - (v > 0.9 ? 0.02 : 0);
    const h = top ? (v < 0.3 ? 0.03 : 0.03 - (v - 0.3) * 0.058) : -LIFT + 0.012;
    return [x * w * (top ? 0.72 : 1), h, -0.045 + v * 0.165];
  });
  const sole = each(new THREE.BoxGeometry(1, 1, 1, 1, 1, 4), (x, y, z) => {
    const v = z + 0.5;
    const w = 0.06 + 0.016 * Math.sin(Math.min(1, v * 1.25) * Math.PI * 0.75) - (v > 0.9 ? 0.022 : 0);
    return [x * w, y > 0 ? -LIFT + 0.013 : -LIFT, -0.05 + v * 0.176];
  });
  return merge([facet(up, [1, 0]), facet(sole, [0, 1])]);
}
const CACHE = new Map();
const cached = (k, make) => { if (!CACHE.has(k)) CACHE.set(k, make()); return CACHE.get(k); };

// ------------------------------------------------------------- body loft ---
// Rings along each limb: [position along the bone, half width, half depth, push forward, outfit, trim]
const THIGH = [[-0.14, 0.03, 0.036, 0, 1, 0], [0.1, 0.053, 0.059, 0, 1, 0], [0.4, 0.052, 0.056, 0.004, 1, 0], [0.74, 0.041, 0.044, 0.004, 1, 0], [1, 0.034, 0.037, 0.006, 1, 0]];
const SHIN = [[0.16, 0.034, 0.036, -0.002, 1, 0], [0.36, 0.037, 0.041, -0.01, 1, 0], [0.66, 0.027, 0.029, -0.005, 1, 0], [0.86, 0.025, 0.026, 0, 0, 1], [0.92, 0.023, 0.024, 0, 1, 0], [1.02, 0.024, 0.026, 0, 1, 0]];
const UPPER = [[-0.3, 0.026, 0.026, 0, 1, 0], [-0.02, 0.040, 0.040, 0, 1, 0], [0.22, 0.036, 0.037, 0, 1, 0], [0.55, 0.029, 0.031, 0.002, 1, 0], [0.8, 0.026, 0.027, 0, 0, 1], [0.86, 0.024, 0.025, 0, 0, 0], [1, 0.0225, 0.0235, 0, 0, 0]];
const FORE = [[0.22, 0.0255, 0.0245, 0, 0, 0], [0.55, 0.0215, 0.0205, 0, 0, 0], [0.86, 0.0165, 0.0155, 0, 0, 0], [1.02, 0.0175, 0.0135, 0, 0, 0]];
// Torso: [height above the hips, half width, half depth, push forward, outfit, trim, which width scale]
const TORSO = [
  [-0.062, 0.022, 0.026, 0, 1, 0, 'hip'], [-0.04, 0.078, 0.054, -0.003, 1, 0, 'hip'], [-0.004, 0.094, 0.064, -0.006, 1, 0, 'hip'], [0.042, 0.08, 0.055, -0.002, 0, 1, 'hip'],
  [0.054, 0.072, 0.051, 0, 0, 0, 'waist'], [0.098, 0.062, 0.045, 0.003, 0, 0, 'waist'], [0.145, 0.069, 0.05, 0.005, 1, 0, 'chest'], [0.195, 0.084, 0.06, 0.009, 1, 0, 'chest'],
  [0.245, 0.092, 0.058, 0.004, 1, 0, 'chest'], [0.284, 0.084, 0.046, -0.002, 1, 0, 'chest'], [0.306, 0.046, 0.036, -0.003, 0, 1, 'neck'], [0.314, 0.031, 0.031, 0, 0, 0, 'neck'], [0.35, 0.0265, 0.028, 0.004, 0, 0, 'neck'],
];
const TAIL_N = 7, TAIL_R = [0.02, 0.03, 0.034, 0.031, 0.025, 0.016, 0.003];

// Bodies differ a little so the group doesn't look cloned.
const BUILDS = [
  { hair: 'pony', hip: 1.0, waist: 0.95, chest: 0.96, limb: 0.98 },
  { hair: 'spikes', hip: 0.92, waist: 1.1, chest: 1.1, limb: 1.08 },
  { hair: 'bob', hip: 1.06, waist: 0.94, chest: 0.94, limb: 0.96 },
  { hair: 'bun', hip: 1.04, waist: 0.95, chest: 0.95, limb: 0.97 },
  { hair: 'spikes', hip: 0.94, waist: 1.05, chest: 1.06, limb: 1.04 },
];

// Turns v by the smallest rotation that takes direction a to direction b.
function turn(a, b, v, out) {
  const wx = a[1] * b[2] - a[2] * b[1], wy = a[2] * b[0] - a[0] * b[2], wz = a[0] * b[1] - a[1] * b[0];
  const k = 1 / Math.max(0.06, 1 + a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);
  const cx = wy * v[2] - wz * v[1], cy = wz * v[0] - wx * v[2], cz = wx * v[1] - wy * v[0];
  const dx = wy * cz - wz * cy, dy = wz * cx - wx * cz, dz = wx * cy - wy * cx;
  out[0] = v[0] + cx + dx * k; out[1] = v[1] + cy + dy * k; out[2] = v[2] + cz + dz * k;
  return norm(out);
}
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return v; };
const dirTo = (a, b, out) => { out[0] = b[0] - a[0]; out[1] = b[1] - a[1]; out[2] = b[2] - a[2]; return norm(out); };
const cross = (a, b, out) => { out[0] = a[1] * b[2] - a[2] * b[1]; out[1] = a[2] * b[0] - a[0] * b[2]; out[2] = a[0] * b[1] - a[1] * b[0]; return out; };
const wrapPi = (a) => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };

class Loft {
  constructor(build) {
    this.b = build;
    this.rings = 0; this.tris = []; this.verts = 0; this.zones = [];
    const leg = [...THIGH, ...SHIN], arm = [...UPPER, ...FORE];
    this.legs = [this.add(leg, 7), this.add(leg, 7)];
    this.arms = [this.add(arm, 6), this.add(arm, 6)];
    this.torso = this.add(TORSO, 9);
    this.tail = build.hair === 'pony' ? this.add(TAIL_R.map(() => [0, 0, 0, 0, 1, 0]), 5) : null;
    this.P = new Float32Array(this.verts * 3);
    const n = this.tris.length;
    this.map = Uint16Array.from(this.tris);
    const bary = new Float32Array(n * 3), zone = new Float32Array(n * 2), fid = new Float32Array(n);
    for (let i = 0; i < n; i++) { bary[i * 3 + (i % 3)] = 1; const z = this.zones[Math.floor(i / 3)]; zone[i * 2] = z[0]; zone[i * 2 + 1] = z[1]; fid[i] = 1 + Math.floor(i / 3); }
    const g = this.geo = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('bary', new THREE.BufferAttribute(bary, 3));
    g.setAttribute('zone', new THREE.BufferAttribute(zone, 2));
    g.setAttribute('fid', new THREE.BufferAttribute(fid, 1));
    delete this.tris; delete this.zones;
  }

  // Reserves rings of `n` points; every other ring is turned half a step, which
  // gives the triangular, gem-like facets.
  add(profile, n) {
    const first = this.verts;
    profile.forEach((_, i) => {
      if (i === profile.length - 1) return;
      const a = first + i * n, b = a + n, odd = i % 2;
      const z = [profile[i][4], profile[i][5]];
      for (let j = 0; j < n; j++) {
        const j1 = (j + 1) % n;
        if (odd) this.tris.push(a + j, a + j1, b + j1, a + j, b + j1, b + j);
        else this.tris.push(a + j, a + j1, b + j, a + j1, b + j1, b + j);
        this.zones.push(z, z);
      }
    });
    this.verts += profile.length * n;
    return { first, n, profile };
  }

  ring(part, i, cx, cy, cz, X, Z, a, b, fwd = 0) {
    const { n } = part, off = i % 2 ? 0.5 : 0;
    let o = (part.first + i * n) * 3;
    const P = this.P;
    cx += Z[0] * fwd; cy += Z[1] * fwd; cz += Z[2] * fwd;
    for (let j = 0; j < n; j++) {
      const th = ((j + off) / n) * TAU, c = Math.cos(th) * a, s = Math.sin(th) * b;
      P[o++] = cx + X[0] * c + Z[0] * s; P[o++] = cy + X[1] * c + Z[1] * s; P[o++] = cz + X[2] * c + Z[2] * s;
    }
  }

  flush() {
    const { P, map } = this, out = this.pos.array;
    for (let i = 0, o = 0; i < map.length; i++) { const k = map[i] * 3; out[o++] = P[k] * H; out[o++] = P[k + 1] * H; out[o++] = P[k + 2] * H; }
    this.pos.needsUpdate = true;
  }
}

const v3 = () => [0, 0, 0];

export class Dancer {
  // `kind` picks the build and hair; `hands` lights the hands in the player's
  // left/right colours; `reflect` also makes an upside-down copy for glossy floors.
  constructor({ color = '#FFB45A', outfit = '#5b8cff', kind = 0, hands = false, reflect = false, studio = makeStudio() } = {}) {
    this.group = new THREE.Group();
    this.mirror = reflect ? new THREE.Group() : null;
    const b = this.build = BUILDS[kind % BUILDS.length];
    this.loft = new Loft(b);
    this.u = { color: { value: new THREE.Color() }, outfit: { value: new THREE.Color() }, trim: { value: new THREE.Color() }, glow: { value: 1 }, reveal: { value: 1 } };
    this.mats = [];
    const pair = (u) => { const m = [gem(studio, u, false), reflect ? gem(studio, u, true) : null]; this.mats.push(...m.filter(Boolean)); return m; };
    const main = pair(this.u);
    const part = (geo, mats) => {
      const m = new THREE.Mesh(geo, mats[0]); m.frustumCulled = false; m.matrixAutoUpdate = false; this.group.add(m);
      if (reflect) { const r = new THREE.Mesh(geo, mats[1]); r.frustumCulled = false; r.matrixAutoUpdate = false; r.matrix = m.matrix; this.mirror.add(r); }
      return m;
    };
    part(this.loft.geo, main);
    this.head = part(cached('head:' + b.hair, () => headGeo(b.hair)), main);
    this.shoes = [0, 1].map(() => part(cached('shoe', shoeGeo), main));
    this.hands = [HAND_L, HAND_R].map((c, i) => {
      let mats = main;
      if (hands) {
        const col = new THREE.Color(c);
        mats = pair({ color: { value: col }, outfit: { value: col }, trim: { value: col }, glow: { value: 2.4 }, reveal: this.u.reveal });
      }
      return part(cached('hand' + i, () => handGeo(i === 0)), mats);
    });
    this.outfitHex = outfit;
    this.setColor(color);
    // Working vectors.
    this.t1 = v3(); this.t2 = v3(); this.x1 = v3(); this.z1 = v3(); this.x2 = v3(); this.z2 = v3(); this.xm = v3(); this.zm = v3(); this.f = v3(); this.tm = v3();
    this.handAt = [v3(), v3()]; this.handV = [v3(), v3()];
    this.handWorld = [new THREE.Vector3(), new THREE.Vector3()];
    this.headYaw = 0; this.fresh = true;
    this.tail = Array.from({ length: TAIL_N }, () => ({ p: v3(), q: v3() }));
    this._m = new THREE.Matrix4(); this._a = new THREE.Vector3(); this._b = new THREE.Vector3(); this._c = new THREE.Vector3();
  }

  setColor(color, glow = 1) {
    const { u } = this;
    u.color.value.set(color);
    u.outfit.value.set(this.outfitHex).lerp(u.color.value, 0.12);
    u.trim.value.copy(u.color.value).lerp(WHITE, 0.35);
    u.glow.value = glow;
  }

  basis(mesh, X, Y, Z, p, s = H) {
    const e = mesh.matrix.elements;
    e[0] = X[0] * s; e[1] = X[1] * s; e[2] = X[2] * s; e[3] = 0;
    e[4] = Y[0] * s; e[5] = Y[1] * s; e[6] = Y[2] * s; e[7] = 0;
    e[8] = Z[0] * s; e[9] = Z[1] * s; e[10] = Z[2] * s; e[11] = 0;
    e[12] = p[0] * H; e[13] = p[1] * H; e[14] = p[2] * H; e[15] = 1;
    mesh.matrixWorldNeedsUpdate = true;
  }

  // One bent limb: two bones with a shared, averaged ring at the joint.
  limb(part, A, B, C, X0, Z0, from, nUpper, k) {
    const { t1, t2, x1, z1, x2, z2, xm, zm, tm } = this;
    dirTo(A, B, t1); dirTo(B, C, t2);
    turn(from, t1, X0, x1); turn(from, t1, Z0, z1);
    turn(t1, t2, x1, x2); turn(t1, t2, z1, z2);
    for (let c = 0; c < 3; c++) tm[c] = t1[c] + t2[c];
    norm(tm); turn(t1, tm, x1, xm); turn(t1, tm, z1, zm);
    const { profile } = part;
    for (let i = 0; i < profile.length; i++) {
      const [s, a, b, fwd] = profile[i];
      const up = i < nUpper, joint = i === nUpper - 1;
      const P = up ? A : B, Q = up ? B : C;
      this.loft.ring(part, i, P[0] + (Q[0] - P[0]) * s, P[1] + (Q[1] - P[1]) * s, P[2] + (Q[2] - P[2]) * s,
        joint ? xm : up ? x1 : x2, joint ? zm : up ? z1 : z2, a * k, b * k, fwd);
    }
  }

  // J: joints; root: where the dancer stands in the world; scale: body size.
  apply(J, { dt = 0, root = null, scale = 1, snap = false } = {}) {
    snap = snap || this.fresh; this.fresh = false;
    const { loft, build: b, f } = this;
    const yaw = J.yaw, sy = Math.sin(yaw), cy = Math.cos(yaw);
    const right = [cy, 0, -sy], fore = [sy, 0, cy], down = [0, -1, 0];
    for (const g of [this.group, this.mirror]) if (g) g.position.y = (g === this.mirror ? -1 : 1) * LIFT * H;

    // Legs.
    for (let i = 0; i < 2; i++) this.limb(loft.legs[i], J.hip[i], J.knee[i], J.ankle[i], right, fore, down, THIGH.length, b.limb);

    // Torso: the lower back stays upright and the bend grows toward the chest.
    const Hc = J.hipC, S = J.sc, sp = J.spine;
    const mx = (Hc[0] + S[0]) / 2 - sp[0] * 0.05, my = (Hc[1] + S[1]) / 2 + (1 - sp[1]) * 0.05, mz = (Hc[2] + S[2]) / 2 - sp[2] * 0.05;
    const L = BODY.torso, X = v3(), Z = v3(), T = v3();
    TORSO.forEach(([y, a, d, fwd, , , part], i) => {
      const u = y / L, w = Math.max(0, Math.min(1, u)), iu = 1 - w;
      let x = iu * iu * Hc[0] + 2 * iu * w * mx + w * w * S[0], yy = iu * iu * Hc[1] + 2 * iu * w * my + w * w * S[1], z = iu * iu * Hc[2] + 2 * iu * w * mz + w * w * S[2];
      for (let c = 0; c < 3; c++) T[c] = 2 * iu * ([mx, my, mz][c] - Hc[c]) + 2 * w * (S[c] - [mx, my, mz][c]);
      norm(T);
      if (u < 0) yy += y; else if (u > 1) { const e = y - L; x += sp[0] * e; yy += sp[1] * e; z += sp[2] * e; }
      const q = w * w * (3 - 2 * w);
      for (let c = 0; c < 3; c++) X[c] = right[c] * (1 - q) + J.shAxis[c] * q;
      norm(X); cross(X, T, Z); norm(Z); cross(T, Z, X);
      loft.ring(loft.torso, i, x, yy, z, X, Z, a * (b[part] ?? 1), d * (part === 'neck' ? 1 : (b[part] ?? 1)), fwd);
    });

    // Arms, reaching out from inside the shoulder.
    const chestF = cross(J.shAxis, sp, v3()); norm(chestF);
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      const out = [J.shAxis[0] * s, J.shAxis[1] * s, J.shAxis[2] * s];
      this.limb(loft.arms[i], J.sh[i], J.el[i], J.hand[i], sp, chestF, out, UPPER.length, b.limb);
      // Hands trail behind the wrist as it swings.
      const hv = this.handV[i], ha = this.handAt[i], hp = J.hand[i];
      const k = dt > 0 && !snap ? Math.min(1, dt * 14) : 1;
      for (let c = 0; c < 3; c++) { const vel = dt > 0 && !snap ? (hp[c] - ha[c]) / dt : 0; hv[c] += (vel - hv[c]) * k; ha[c] = hp[c]; }
      const Y = f;
      const sp1 = Math.hypot(hv[0], hv[1], hv[2]), lim = Math.min(0.22, 0.7 / Math.max(0.5, sp1));
      for (let c = 0; c < 3; c++) Y[c] = this.t2[c] - hv[c] * lim;
      norm(Y);
      const Zp = turn(this.t2, Y, this.z2, v3()), Xp = turn(this.t2, Y, this.x2, v3());
      // Keep the palm toward the viewer where possible so the hand shape reads.
      const Xh = cross(Y, [0, 0, 1], v3()), flat = Math.hypot(Xh[0], Xh[1], Xh[2]);
      if (flat > 0.25) { norm(Xh); const w = Math.min(1, (flat - 0.25) * 2.5); for (let c = 0; c < 3; c++) Xp[c] = Xp[c] * (1 - w) + Xh[c] * w; norm(Xp); }
      cross(Xp, Y, Zp); norm(Zp); cross(Y, Zp, Xp);
      this.basis(this.hands[i], Xp, Y, Zp, hp, H * 1.12);
      this.handWorld[i].set((root ? root.x : 0) + (hp[0] + Y[0] * 0.05) * H * scale, (hp[1] + Y[1] * 0.05 + LIFT) * H * scale, (root ? root.z : 0) + (hp[2] + Y[2] * 0.05) * H * scale);
    }

    // Shoes: flat when planted, toes hanging when the foot is off the floor.
    for (let i = 0; i < 2; i++) {
      const an = J.ankle[i], air = Math.max(0, Math.min(1, an[1] * 7));
      const a = yaw + (i ? 1 : -1) * 0.24, pitch = air * 0.85;
      const sa = Math.sin(a), ca = Math.cos(a), sp0 = Math.sin(pitch), cp = Math.cos(pitch);
      this.basis(this.shoes[i], [ca, 0, -sa], [sa * sp0, cp, ca * sp0], [sa * cp, -sp0, ca * cp], an);
    }

    // The head keeps its eyes on the audience and whips round late in a turn.
    const body = wrapPi(J.up), range = 1.15;
    const want = Math.abs(body) < range ? body * 0.3 : body - Math.sign(body) * range * 0.7;
    if (snap) this.headYaw = want; else this.headYaw = wrapPi(this.headYaw + wrapPi(want - this.headYaw) * Math.min(1, dt * 16));
    const hy = this.headYaw;
    const Yh = norm([sp[0] * 0.65, sp[1] * 0.65 + 0.35, sp[2] * 0.65]);
    const Fh = [Math.sin(hy), 0, Math.cos(hy)];
    const Xh = norm(cross(Yh, Fh, v3())), Zh = norm(cross(Xh, Yh, v3()));
    this.basis(this.head, Xh, Yh, Zh, J.head);

    if (loft.tail) this.swing(J, Xh, Yh, Zh, dt, root, scale, snap);
    loft.flush();
  }

  // Ponytail: a chain hanging from the back of the head, simulated in world space.
  swing(J, X, Y, Z, dt, root, scale, snap) {
    const { tail, loft } = this, R = BODY.headR, seg = 0.027;
    const rx = (root ? root.x : 0) / (H * scale), rz = (root ? root.z : 0) / (H * scale);
    const h = J.head;
    const ax = h[0] + rx + (Y[0] * 0.62 - Z[0] * 1.15) * R, ay = h[1] + (Y[1] * 0.62 - Z[1] * 1.15) * R, az = h[2] + rz + (Y[2] * 0.62 - Z[2] * 1.15) * R;
    if (snap) tail.forEach((n, i) => { n.p[0] = n.q[0] = ax - Z[0] * 0.01 * i; n.p[1] = n.q[1] = ay - seg * i; n.p[2] = n.q[2] = az - Z[2] * 0.01 * i; });
    const steps = dt > 0 ? Math.max(1, Math.min(4, Math.round(dt / 0.0085))) : 0, sd = steps ? dt / steps : 0;
    for (let s = 0; s < steps; s++) {
      const drag = Math.exp(-3.2 * sd);
      for (let i = 1; i < TAIL_N; i++) {
        const { p, q } = tail[i];
        for (let c = 0; c < 3; c++) { const v = (p[c] - q[c]) * drag; q[c] = p[c]; p[c] += v + (c === 1 ? -4.6 * sd * sd : 0); }
      }
      tail[0].p[0] = ax; tail[0].p[1] = ay; tail[0].p[2] = az;
      for (let it = 0; it < 4; it++) for (let i = 1; i < TAIL_N; i++) {
        const p = tail[i].p, o = tail[i - 1].p;
        let dx = p[0] - o[0], dy = p[1] - o[1], dz = p[2] - o[2];
        const l = Math.hypot(dx, dy, dz) || 1e-5, k = (seg - l) / l;
        if (i === 1) { p[0] += dx * k; p[1] += dy * k; p[2] += dz * k; }
        else { p[0] += dx * k * 0.5; p[1] += dy * k * 0.5; p[2] += dz * k * 0.5; o[0] -= dx * k * 0.5; o[1] -= dy * k * 0.5; o[2] -= dz * k * 0.5; }
        // Stay outside the head and back.
        for (const [bx, by, bz, br] of [[h[0] + rx, h[1], h[2] + rz, R * 1.2], [J.sc[0] + rx, J.sc[1] - 0.05, J.sc[2] + rz, 0.085]]) {
          dx = p[0] - bx; dy = p[1] - by; dz = p[2] - bz;
          const d = Math.hypot(dx, dy, dz);
          if (d < br && d > 1e-5) { const m = br / d - 1; p[0] += dx * m; p[1] += dy * m; p[2] += dz * m; }
        }
      }
    }
    const T = v3(), Xr = v3(), Zr = v3();
    for (let i = 0; i < TAIL_N; i++) {
      dirTo(tail[Math.max(0, i - 1)].p, tail[Math.min(TAIL_N - 1, i + 1)].p, T);
      cross(T, Z, Xr); if (Math.hypot(Xr[0], Xr[1], Xr[2]) < 0.05) { Xr[0] = X[0]; Xr[1] = X[1]; Xr[2] = X[2]; }
      norm(Xr); cross(Xr, T, Zr); norm(Zr);
      const p = tail[i].p;
      loft.ring(loft.tail, i, p[0] - rx, p[1], p[2] - rz, Xr, Zr, TAIL_R[i], TAIL_R[i] * 0.75);
    }
  }

  dispose() { this.loft.geo.dispose(); for (const m of this.mats) m.dispose(); }
}
