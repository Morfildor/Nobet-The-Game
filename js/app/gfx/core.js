/* Ortak yardımcılar: matematik, tuval, geometri birleştirme, tohumlu rastgele. */
import * as THREE from 'three';

export const V3 = THREE.Vector3;
export const TAU = Math.PI * 2;
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function rngf(seed) { let a = seed | 0; return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function cvs(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
export function ctex(c, repeat) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
export function hex3(h) { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }
export const gauss = (a, b) => Math.exp(-(a * a + b * b));

/* Birden çok geometriyi (matris + sabit renk ya da renk fonksiyonu ile) tek BufferGeometry'de toplar. */
export class GeoBag {
  constructor() { this.P = []; this.N = []; this.C = []; this.U = []; }
  add(geo, matrix, color, colorFn) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (matrix) g.applyMatrix4(matrix);
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    const c = color == null ? [1, 1, 1] : (Array.isArray(color) ? color : hex3(color));
    const v = new V3();
    for (let i = 0; i < p.count; i++) {
      this.P.push(p.getX(i), p.getY(i), p.getZ(i));
      this.N.push(n.getX(i), n.getY(i), n.getZ(i));
      this.U.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
      if (colorFn) { v.set(p.getX(i), p.getY(i), p.getZ(i)); const cc = colorFn(v, i); this.C.push(cc[0], cc[1], cc[2]); } else this.C.push(c[0], c[1], c[2]);
    }
    g.dispose();
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2));
    g.computeBoundingSphere();
    return g;
  }
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new V3(), _s = new V3();
export function mtx(x, y, z, rx, ry, rz, sx, sy, sz) {
  _e.set(rx || 0, ry || 0, rz || 0); _q.setFromEuler(_e);
  _p.set(x || 0, y || 0, z || 0); _s.set(sx == null ? 1 : sx, sy == null ? (sx == null ? 1 : sx) : sy, sz == null ? (sx == null ? 1 : sx) : sz);
  return new THREE.Matrix4().compose(_p, _q, _s);
}
export function darker(c, f) { return [c[0] * f, c[1] * f, c[2] * f]; }
export function mix3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

/* Gövde: elips kesitlerden yükseltme (loft). sections: {y, rx, rz, ox, oz} */
export function loft(sections, segs, foldFn) {
  const rows = sections.length, pos = [], idx = [];
  for (let i = 0; i < rows; i++) {
    const s = sections[i];
    for (let j = 0; j < segs; j++) {
      const a = j / segs * TAU;
      const f = foldFn ? foldFn(a, s, i / (rows - 1)) : 0;
      const rx = s.rx * (1 + f), rz = s.rz * (1 + f);
      pos.push((s.ox || 0) + Math.sin(a) * rx, s.y, (s.oz || 0) + Math.cos(a) * rz);
    }
  }
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < segs; j++) {
    const a = i * segs + j, b = i * segs + (j + 1) % segs, c = (i + 1) * segs + j, d = (i + 1) * segs + (j + 1) % segs;
    idx.push(a, b, c, b, d, c);
  }
  // kapaklar
  const g = new THREE.BufferGeometry();
  const top = pos.length / 3, bot = top + 1;
  const s0 = sections[0], s1 = sections[rows - 1];
  pos.push(s1.ox || 0, s1.y, s1.oz || 0, s0.ox || 0, s0.y, s0.oz || 0);
  for (let j = 0; j < segs; j++) {
    const j2 = (j + 1) % segs;
    idx.push(top, (rows - 1) * segs + j, (rows - 1) * segs + j2);
    idx.push(bot, j2, j);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
