/* Prosedürel kafa: deforme edilmiş küre + maske / bone / saç / gözlük, tek geometride, köşe renkleriyle.
 * Göz bölgesi ayrı bir yama (eyePatch) olarak shader ile çizilir: kapak, iris, kaş, kırpma, bakış. */
import * as THREE from 'three';
import { V3, TAU, clamp, sstep, hex3, GeoBag, mtx, mix3, darker } from './core.js';

const G = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2));

/* Kafa koordinatı: y yukarı, +z yüz, metre. Merkez ~ kafatası ortası. Göz merkezi y=0.023. */
function shape(dx, dy, dz, P, o) {
  let x = dx * 0.081 * P.w, y = dy > 0 ? dy * 0.113 : dy * 0.102, z = dz > 0 ? dz * 0.096 : dz * 0.100;
  const t = sstep(-0.012, -0.098, y);
  x *= 1 - (0.36 - 0.10 * P.jaw) * t;
  z *= dz < 0 ? 1 - 0.12 * t : 1 - 0.05 * t;
  const fz = sstep(0.05, 0.5, dz);
  const ax = Math.abs(x);
  const nose = P.nose;
  let add = 0;
  add += 0.016 * nose * G(ax, y, 0, 0.013, 0.0075, 0.032);          // burun sırtı
  add += 0.021 * nose * G(ax, y, 0, -0.024, 0.0135, 0.016);         // burun gövdesi
  add += 0.008 * nose * G(ax, y, 0, -0.034, 0.008, 0.008);          // uç
  add += 0.011 * nose * G(ax, y, 0.0165, -0.034, 0.0075, 0.007);    // kanatlar
  add -= 0.004 * G(ax, y, 0.009, -0.042, 0.004, 0.004);             // burun delikleri
  add += 0.0095 * G(ax, y, 0, -0.055, 0.025, 0.0075);               // üst dudak
  add += 0.011 * G(ax, y, 0, -0.068, 0.022, 0.0085);                // alt dudak
  add -= 0.0035 * G(ax, y, 0, -0.0615, 0.027, 0.0025);              // ağız çizgisi
  add += 0.005 * G(ax, y, 0, -0.06, 0.036, 0.02);
  add += 0.012 * (0.6 + 0.4 * P.jaw) * G(ax, y, 0, -0.092, 0.022, 0.014); // çene
  add += 0.0075 * P.brow * G(ax, y, 0.034, 0.040, 0.026, 0.009);    // kaş çıkıntısı
  add += 0.005 * P.brow * G(ax, y, 0, 0.038, 0.012, 0.012);
  add -= 0.0075 * G(ax, y, 0.034, 0.022, 0.017, 0.011);            // göz çukuru
  add += 0.0085 * G(ax, y, 0.052, -0.012, 0.022, 0.02);             // elmacık
  add -= (0.003 + 0.005 * P.age) * G(ax, y, 0.047, -0.05, 0.02, 0.025); // yanak çukuru
  add -= 0.003 * G(ax, y, 0, -0.045, 0.006, 0.006) * 0;
  z += add * fz;
  const nx = x / 0.0066, ny = y / 0.0121, nz = z / 0.0094; const nl = Math.hypot(nx, ny, nz) || 1;
  o.nx = nx / nl; o.ny = ny / nl; o.nz = nz / nl;
  o.x = x; o.y = y; o.z = z; o.ax = ax;
}

function capEdge(x, z) {
  let e = z > 0.03 ? 0.058 : 0.058 + (-0.102) * sstep(0.03, -0.09, z);
  return e;
}

export function buildHead(P) {
  P = Object.assign({ w: 1, jaw: 0.5, brow: 0.5, nose: 1, age: 0.3, nW: 48, nH: 40, skin: [0.8, 0.6, 0.45], cheek: [0.85, 0.5, 0.4], hair: [0.1, 0.08, 0.06], lip: [0.72, 0.38, 0.4], mask: null, cap: null }, P);
  const nW = P.nW, nH = P.nH;
  const pos = [], col = [], lipA = [], idx = [];
  const o = {};
  const cap = P.cap, isBouf = cap && cap.type === 'bouffant';
  const dv = (c) => (P.capDiv ? c.map((v, i) => Math.min(2.5, v / Math.max(0.05, P.capDiv[i]))) : c);
  const capC = cap ? dv(hex3(cap.color)) : null, capC2 = cap ? dv(hex3(cap.color2 || cap.color)) : null;
  if (P.capDiv) P.hair = dv(P.hair);
  const maskC = P.mask ? (Array.isArray(P.mask) ? P.mask : hex3(P.mask)) : null;
  const skin = P.skin, hair = P.hair;
  function vert(dx, dy, dz) {
    shape(dx, dy, dz, P, o);
    let x = o.x, y = o.y, z = o.z; const ax = o.ax;
    // renk
    let c = skin.slice();
    const blush = 0.4 * (G(ax, y, 0.05, -0.022, 0.024, 0.022)) + 0.25 * G(ax, y, 0, -0.026, 0.014, 0.012);
    c = mix3(c, P.cheek, clamp(blush, 0, 0.6));
    let ao = 1 - 0.30 * G(ax, y, 0.034, 0.022, 0.018, 0.012) - 0.22 * G(ax, y, 0, -0.045, 0.02, 0.007) - 0.18 * G(ax, y, 0, -0.0615, 0.024, 0.003)
      - 0.14 * sstep(-0.07, -0.108, y) - 0.25 * G(ax, y, 0.072, 0.0, 0.012, 0.03) * (dz < 0.3 ? 1 : 0);
    ao -= 0.10 * sstep(0.0, 0.113, y) * (1 - sstep(0.0, 0.5, dz)) * 0;
    c = darker(c, clamp(ao, 0.5, 1));
    let lip = 0;
    const lw = clamp(G(ax, y, 0, -0.056, 0.022, 0.0065) + G(ax, y, 0, -0.068, 0.019, 0.0078), 0, 1) * sstep(0.2, 0.6, dz);
    if (lw > 0.02) { c = mix3(c, P.lip, lw * 0.85); lip = lw; }
    if (!P.female && P.age > 0.2) { const st = sstep(-0.045, -0.085, y) * sstep(0.1, 0.5, dz) * (1 - lw) * (0.12 + 0.1 * P.age); c = darker(c, 1 - st); }
    // saç
    const hw = sstep(-0.07, -0.03, y) * (1 - sstep(0.0, 0.1, y)) * (Math.max(sstep(-0.03, -0.07, z), sstep(0.063, 0.074, ax) * sstep(0.05, -0.0, z)));
    if (hw > 0) c = mix3(c, hair, clamp(hw * 1.6, 0, 1));
    // maske
    let push = 0;
    if (maskC) {
      const yTop = 0.015 - 0.30 * Math.max(0, ax - 0.006);
      const e1 = sstep(-0.001, 0.006, yTop - y), e3 = sstep(-0.016, 0.02, z);
      const mw = e1 * e3;
      if (mw > 0.01) {
        const pl = Math.sin(y * 200 + 0.5);
        push += mw * (0.0055 + 0.0009 * pl + 0.0035 * sstep(-0.04, -0.1, y) + (P.stache ? 0.0045 * G(ax, y, 0, -0.04, 0.02, 0.012) : 0));
        let mc = darker(maskC, 1 - 0.07 * sstep(0.55, 1, pl));
        mc = mix3(mc, darker(maskC, 0.72), (1 - sstep(0.0, 0.5, mw)) * 0.9);
        mc = mix3(mc, [0.78, 0.82, 0.84], G(ax, y, 0, yTop - 0.001, 0.02, 0.0016) * 0.7);
        c = mix3(c, mc, sstep(0.05, 0.4, mw));
      }
    }
    // bone
    if (cap) {
      const ed = capEdge(x, z);
      const cw = sstep(-0.001, 0.005, y - ed) * (1 - sstep(0.05, 0.064, ax) * sstep(-0.05, -0.02, z) * sstep(0.04, 0.0, z) * sstep(ed, -0.06, ed - 0.03) * 0 );
      // kulak üstü: bone kenarı kulağın üstünden geçer
      const earCut = sstep(0.06, 0.072, ax) * sstep(0.045, 0.0, Math.abs(z + 0.005)) * sstep(0.035, 0.012, y) * 1;
      const cw2 = cw * (1 - earCut);
      if (cw2 > 0.01) {
        push += cw2 * (isBouf ? 0.011 + 0.01 * sstep(0.02, 0.1, y) + 0.007 * sstep(0, -0.08, z) : 0.0045) + (isBouf ? cw2 * 0.0015 * Math.sin(x * 160 + y * 90) : 0);
        let cc = capC;
        if (cap.pattern === 'stripes') cc = mix3(capC, capC2, sstep(0.25, 0.6, Math.sin((x * 1.0 + z * 0.2) * 430)) * 0.5);
        else if (cap.pattern) { const v = Math.sin(x * 280 + 0.3) * Math.sin(y * 280) * Math.sin(z * 280 + 1.0); cc = mix3(capC, capC2, sstep(0.35, 0.6, v) * 0.85); }
        const band = G(0, y - ed, 0, 0, 1, 0.006);
        cc = darker(cc, 1 - 0.28 * band);
        if (isBouf) cc = darker(cc, 1 - 0.06 * Math.sin(x * 150 + y * 80));
        c = mix3(c, cc, sstep(0.05, 0.5, cw2));
      }
    }
    x += o.nx * push; y += o.ny * push; z += o.nz * push;
    pos.push(x, y, z); col.push(c[0], c[1], c[2]); lipA.push(lip);
  }
  // ızgara: kutuplar tek köşe
  vert(0, 1, 0);
  for (let r = 1; r < nH; r++) {
    const th = r / nH * Math.PI, yy = Math.cos(th), rr = Math.sin(th);
    for (let j = 0; j < nW; j++) { const ph = j / nW * TAU; vert(Math.sin(ph) * rr, yy, Math.cos(ph) * rr); }
  }
  vert(0, -1, 0);
  const bot = 1 + (nH - 1) * nW;
  for (let j = 0; j < nW; j++) { const j2 = (j + 1) % nW; idx.push(0, 1 + j2, 1 + j); }
  for (let r = 1; r < nH - 1; r++) for (let j = 0; j < nW; j++) {
    const j2 = (j + 1) % nW, a = 1 + (r - 1) * nW + j, b = 1 + (r - 1) * nW + j2, c2 = 1 + r * nW + j, d = 1 + r * nW + j2;
    idx.push(a, b, c2, b, d, c2);
  }
  for (let j = 0; j < nW; j++) { const j2 = (j + 1) % nW; idx.push(bot, 1 + (nH - 2) * nW + j, 1 + (nH - 2) * nW + j2); }
  const grid = new THREE.BufferGeometry();
  grid.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  grid.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  grid.setAttribute('aLip', new THREE.Float32BufferAttribute(lipA, 1));
  for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  grid.setIndex(idx);
  grid.computeVertexNormals();
  // son: ek parçalar
  const bag = new GeoBag();
  const sk = P.skin, skD = darker(P.skin, 0.8);
  // boyun
  const neck = new THREE.CylinderGeometry(0.044 * P.w, 0.05 * P.w, 0.13, 14, 1, true);
  bag.add(neck, mtx(0, -0.125, -0.012), null, (v) => darker(sk, 0.92 + 0.06 * sstep(-0.2, -0.07, v.y)));
  // kulaklar
  [-1, 1].forEach((s) => {
    bag.add(new THREE.SphereGeometry(1, 10, 8), mtx(s * (0.082 * P.w + 0.002), 0.0, -0.006, 0, s * 0.3, s * 0.12, 0.0075, 0.026, 0.016), mix3(sk, P.cheek, 0.35));
    bag.add(new THREE.SphereGeometry(1, 8, 6), mtx(s * (0.0795 * P.w + 0.003), -0.002, -0.002, 0, s * 0.3, 0, 0.0045, 0.016, 0.009), darker(sk, 0.62));
  });
  if (P.glasses) {
    const fr = [0.08, 0.08, 0.085];
    bag.add(new THREE.CylinderGeometry(0.0009, 0.0009, 0.024, 5), mtx(0, 0.028, 0.106, 0, 0, Math.PI / 2), fr);
    [-1, 1].forEach((s) => {
      const a = new V3(s * 0.058, 0.026, 0.1), b = new V3(s * 0.083 * P.w, 0.022, -0.004);
      const d = b.clone().sub(a), L = d.length(), m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize()), new V3(1, L, 1));
      bag.add(new THREE.CylinderGeometry(0.0011, 0.0011, 1, 5), m, fr);
    });
  }
  if (cap && P.ponytail) {
    bag.add(new THREE.SphereGeometry(1, 12, 10), mtx(0, 0.015, -0.118, 0, 0, 0, 0.036, 0.042, 0.04), capC);
    bag.add(new THREE.CapsuleGeometry(0.012, 0.06, 4, 8), mtx(0, -0.045, -0.14, 0.25, 0, 0), hair);
  }
  const extra = bag.build();
  const base = grid.toNonIndexed();
  const n0 = base.attributes.position.count, n1 = extra.attributes.position.count;
  const cat = (a, b, sz) => { const r = new Float32Array((n0 + n1) * sz); r.set(a.array, 0); r.set(b ? b.array : new Float32Array(n1 * sz), n0 * sz); return new THREE.BufferAttribute(r, sz); };
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', cat(base.attributes.position, extra.attributes.position, 3));
  out.setAttribute('normal', cat(base.attributes.normal, extra.attributes.normal, 3));
  out.setAttribute('color', cat(base.attributes.color, extra.attributes.color, 3));
  out.setAttribute('aLip', cat(base.attributes.aLip, null, 1));
  out.computeBoundingSphere();
  base.dispose(); extra.dispose();
  return { geo: out, grid: grid, P: P };
}

/* Göz yaması: yüz yüzeyine oturan, shader ile çizilen göz + kaş. Her iki göz tek geometri. */
export function buildEyePatch(head) {
  const P = head.P, grid = head.grid;
  const ray = new THREE.Raycaster();
  const mesh = new THREE.Mesh(grid, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  mesh.updateMatrixWorld(true);
  const NU = 12, NV = 9, X0 = -0.031, X1 = 0.031, Y0 = -0.018, Y1 = 0.035;
  const pos = [], uvp = [], col = [], sideA = [], idx = [];
  let last = 0.09;
  [-1, 1].forEach((s) => {
    const cx = s * 0.034 * P.w, cy = 0.023, base = pos.length / 3;
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
      const lx = X0 + (X1 - X0) * i / NU, ly = Y0 + (Y1 - Y0) * j / NV;
      const x = cx + lx, y = cy + ly;
      ray.set(new V3(x, y, 0.3), new V3(0, 0, -1));
      const h = ray.intersectObject(mesh, false)[0];
      let z = last, c = P.skin;
      if (h) {
        const n = h.face.normal;
        z = h.point.z + 0.0009 * Math.max(0.5, n.z); last = z;
        const ca = grid.attributes.color; c = [(ca.getX(h.face.a) + ca.getX(h.face.b) + ca.getX(h.face.c)) / 3, (ca.getY(h.face.a) + ca.getY(h.face.b) + ca.getY(h.face.c)) / 3, (ca.getZ(h.face.a) + ca.getZ(h.face.b) + ca.getZ(h.face.c)) / 3];
      }
      pos.push(x, y, z); uvp.push(lx * s, ly); col.push(c[0], c[1], c[2]); sideA.push(s);
    }
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
      const a = base + j * (NU + 1) + i, b = a + 1, c2 = a + NU + 1, d = c2 + 1;
      if (s > 0) idx.push(a, b, c2, b, d, c2); else idx.push(a, b, c2, b, d, c2);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('eyeP', new THREE.Float32BufferAttribute(uvp, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('eyeSide', new THREE.Float32BufferAttribute(sideA, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  mesh.material.dispose();
  return g;
}

/* Göz malzemesi: shader parçası MeshStandardMaterial içine eklenir (gerçek ışık + gölge alır). */
export function eyeMaterial(P) {
  const U = {
    uOpen: { value: 1 }, uGaze: { value: new THREE.Vector2() }, uBrow: { value: new THREE.Vector2() },
    uIris: { value: new THREE.Color(P.iris || '#3a2616') }, uBrowCol: { value: new THREE.Color(P.browCol || '#2a1d14') },
    uBrowThick: { value: P.browThick || 1 }, uGlasses: { value: P.glasses ? 1 : 0 }, uTape: { value: 0 }, uFem: { value: P.female ? 1 : 0 },
    uAge: { value: P.age || 0 }, uPupil: { value: 1 }, uLidTint: { value: new THREE.Color(0x000000) }
  };
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  if (P.liveColor) m.color = P.liveColor;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 eyeP; attribute float eyeSide; varying vec2 vEP; varying float vES;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEP = eyeP; vES = eyeSide;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vEP; varying float vES;
uniform float uOpen; uniform vec2 uGaze; uniform vec2 uBrow; uniform vec3 uIris; uniform vec3 uBrowCol; uniform float uBrowThick; uniform float uGlasses; uniform float uTape; uniform float uFem; uniform float uAge; uniform float uPupil; uniform vec3 uLidTint;
float eHash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float eAA(float d, float w){ return clamp(0.5 - d / w, 0.0, 1.0); }
`).replace('#include <color_fragment>', `#include <color_fragment>
float eRough = 0.55;
{
  vec2 p = vEP; vec3 skin = diffuseColor.rgb; float al = 0.0; vec3 oc = skin;
  float px = 0.00045;
  float hw = 0.0150; float u = clamp(p.x / hw, -1.0, 1.0); float q = 1.0 - u*u;
  float tilt = (u * 0.0013);
  float open = uOpen;
  float yU = 0.0072 * open * pow(q, 0.75) + tilt - 0.0006;
  float yL = -0.0046 * pow(q, 0.85) + tilt - 0.0004;
  if (open < 0.12) { yU = -0.0030 * q + tilt; yL = yU - 0.0006; }
  bool inX = abs(p.x) < hw;
  // kapak gölgesi ve göz çukuru
  float sock = exp(-pow(p.x / 0.021, 2.0) - pow((p.y - 0.001) / 0.0125, 2.0));
  float lidShadow = (1.0 - smoothstep(0.0, 0.006, p.y - yU)) * smoothstep(-0.002, 0.003, p.y - yU) * (1.0 - step(0.5, open*0.0)) ;
  vec3 lidCol = skin * (0.93 - 0.06 * uAge) + uLidTint;
  float aLid = 0.0;
  if (open < 0.3) { aLid = sock * 0.95 * (1.0 - open / 0.3); oc = mix(oc, lidCol * 0.92, aLid); }
  al = max(al, aLid);
  float inEye = float(inX) * step(yL, p.y) * step(p.y, yU) * step(0.12, open);
  float aa = eAA(max(max(yL - p.y, p.y - yU), 0.0), px * 1.6);
  if (inX && open >= 0.12 && p.y > yL - 0.001 && p.y < yU + 0.001) {
    // sklera
    float vg = clamp((p.y - yL) / max(yU - yL, 0.001), 0.0, 1.0);
    vec3 scl = mix(vec3(0.86, 0.80, 0.78), vec3(0.97, 0.96, 0.94), smoothstep(0.0, 0.55, vg));
    scl = mix(scl, scl * vec3(1.0, 0.82, 0.8), smoothstep(-0.5, -1.0, u * vES * 0.0 - abs(u)) * 0.0 + (1.0 - smoothstep(0.0, 0.25, 1.0 - abs(u))) * 0.5);
    vec2 ic = vec2(0.0, 0.0008) + vec2(uGaze.x * vES, uGaze.y) * vec2(0.0042, 0.0030);
    float ri = 0.0071; float dd = length((p - ic) * vec2(1.0, 1.04));
    vec3 col = scl;
    float irisM = smoothstep(ri, ri - 0.0007, dd);
    float rr = dd / ri;
    vec3 ir = uIris * (0.65 + 0.7 * smoothstep(0.2, 0.9, rr)) ;
    ir = mix(ir, uIris * 1.5 + vec3(0.05), (1.0 - smoothstep(0.25, 0.6, rr)) * 0.4);
    ir *= 1.0 - 0.45 * smoothstep(0.82, 1.0, rr);
    col = mix(col, ir, irisM);
    float pup = 0.0027 * uPupil;
    col = mix(col, vec3(0.01), smoothstep(pup, pup - 0.0005, dd));
    // yansıma
    float h1 = smoothstep(0.0013, 0.0007, length(p - ic - vec2(-0.0018, 0.0021)));
    float h2 = smoothstep(0.0007, 0.0003, length(p - ic - vec2(0.0018, -0.0016)));
    col = mix(col, vec3(1.0), clamp(h1 + h2 * 0.5, 0.0, 1.0) * irisM + h1 * 0.0);
    // üst kapak gölgesi
    col *= 0.55 + 0.45 * smoothstep(yU, yU - 0.0042, p.y);
    col *= 0.88 + 0.12 * smoothstep(yL, yL + 0.002, p.y);
    oc = col; al = max(al, aa); eRough = 0.18;
  }
  // kirpik çizgisi
  float lw = 0.00060 + 0.00055 * uFem + 0.00025 * open;
  float lashLine = 1.0 - smoothstep(lw * 0.6, lw, abs(p.y - yU)); lashLine *= float(abs(p.x) < hw + 0.0012 * uFem * step(0.0, p.x));
  float wing = uFem * smoothstep(0.0003, 0.0, abs(p.y - (yU + (p.x - hw) * 0.55)) - 0.0004) * step(hw, p.x) * step(p.x, hw + 0.0036);
  lashLine = max(lashLine, wing);
  oc = mix(oc, vec3(0.045, 0.03, 0.028) , lashLine * 0.95); al = max(al, lashLine * 0.95);
  float lowL = (1.0 - smoothstep(0.0002, 0.00055, abs(p.y - yL))) * float(inX) * step(0.12, open);
  oc = mix(oc, skin * 0.6, lowL * 0.45); al = max(al, lowL * 0.45);
  // kapak kıvrımı
  float cr = (1.0 - smoothstep(0.0002, 0.0006, abs(p.y - (yU + 0.0046 + open * 0.0016)))) * float(inX) * 0.28;
  oc = mix(oc, skin * 0.62, cr); al = max(al, cr);
  // kırışıklık (yaş)
  float cf = 0.0; for (int k = 0; k < 3; k++) { float a = 0.5 + float(k) * 0.35; vec2 d = vec2(cos(a), sin(a)); float t = dot(p - vec2(hw + 0.0015, -0.0005), d); float n = abs(dot(p - vec2(hw + 0.0015, -0.0005), vec2(-d.y, d.x))); cf += (1.0 - smoothstep(0.0001, 0.00045, n)) * step(0.0, t) * step(t, 0.0065 - float(k) * 0.0008); }
  oc = mix(oc, skin * 0.7, cf * uAge * 0.5); al = max(al, cf * uAge * 0.5);
  // kaş
  float bx = p.x; float inner = clamp((-bx + 0.003) / 0.02, 0.0, 1.0);
  float byc = 0.0200 + 0.0070 * (1.0 - pow(clamp((bx - 0.004) / 0.027, -1.0, 1.0), 2.0)) * 0.7 - 0.0028 * smoothstep(0.012, 0.03, bx) + uBrow.x * 0.0045 + uBrow.y * 0.0042 * (1.0 - smoothstep(-0.012, 0.02, bx)) * 1.0 - 0.001;
  float th = (0.0027 + 0.0007 * uBrowThick) * uBrowThick * (1.0 - 0.55 * smoothstep(0.004, 0.030, bx)) * (0.55 + 0.45 * smoothstep(-0.016, -0.004, bx)) ;
  float bd = abs(p.y - byc) - th;
  float bAlpha = smoothstep(0.0006, -0.0006, bd) * smoothstep(0.0318, 0.0262, bx) * smoothstep(-0.0215, -0.0115, bx);
  bAlpha *= 0.82 + 0.18 * eHash(floor(p * 2600.0));
  oc = mix(oc, uBrowCol * (0.8 + 0.4 * eHash(floor(p * 1700.0))), bAlpha); al = max(al, bAlpha * 0.95);
  // gözlük camı ve çerçeve
  if (uGlasses > 0.5) {
    vec2 g = p - vec2(0.0, 0.0008); g.x -= -0.0;
    vec2 ga = abs(g) / vec2(0.0245, 0.0205); float sd = pow(pow(ga.x, 3.0) + pow(ga.y, 3.0), 1.0 / 3.0);
    float ring = smoothstep(0.065, 0.0, abs(sd - 1.0)) ;
    oc = mix(oc, vec3(0.05, 0.05, 0.06), ring * 0.95); al = max(al, ring * 0.95);
    float lens = smoothstep(1.0, 0.94, sd) * 0.10; oc = mix(oc, vec3(0.5, 0.65, 0.75), lens * (1.0 - al)); al = max(al, lens);
    float gl = smoothstep(0.012, 0.0, abs(g.x + g.y * 0.9 - 0.004)) * smoothstep(1.0, 0.7, sd) * 0.16; oc += vec3(gl); al = max(al, gl);
  }
  // göz bandı
  if (uTape > 0.5) {
    vec2 t = p - vec2(0.0, 0.0); vec2 tt = abs(t) - vec2(0.0205, 0.0078);
    float td = length(max(tt, 0.0)) + min(max(tt.x, tt.y), 0.0) - 0.0025;
    float ta = smoothstep(0.0004, -0.0004, td) * 0.93;
    vec3 tc = vec3(0.96, 0.96, 0.93) * (0.88 + 0.12 * smoothstep(0.0, -0.002, td));
    oc = mix(oc, tc, ta); al = max(al, ta);
  }
  diffuseColor = vec4(oc, al);
}
`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = eRough;');
    m.userData.shader = sh;
  };
  m.userData.U = U;
  return m;
}
