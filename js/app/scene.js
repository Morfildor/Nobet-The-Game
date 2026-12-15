/* Gece nöbeti: ameliyathane 3B sahnesi (birinci şahıs, masanın baş ucu).
 * Her şey prosedürel: geometri, canvas dokular, shader numaraları. Harici varlık yok.
 * API: createScene(canvas, {monitorCanvas}) -> {resize, update, render, stations, focus, pick,
 *      setHighlight, project, setQuality, stats}
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createCrew } from './gfx/people.js';
import { GeoBag, mtx } from './gfx/core.js';
import { createActs } from './gfx/act.js';
import { makeHead } from './gfx/figure.js';

const V3 = THREE.Vector3;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const TAU = Math.PI * 2;
function rngf(seed) { let a = seed | 0; return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function cvs(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function ctex(c, o) {
  o = o || {};
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

const FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';

/* ---------- malzeme önbelleği ---------- */
const MATS = {};
function mat(key, color, rough, metal, extra) {
  if (MATS[key]) return MATS[key];
  const m = new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: rough == null ? 0.7 : rough, metalness: metal || 0 }, extra || {}));
  MATS[key] = m;
  return m;
}

/* ---------- geometri yardımcıları ---------- */
const RB = (w, h, d, r, s) => new RoundedBoxGeometry(w, h, d, s || 2, r == null ? 0.01 : r);
const UNIT_CYL = new THREE.CylinderGeometry(1, 1, 1, 10, 1);
const UNIT_SPH = new THREE.SphereGeometry(1, 16, 12);
const UP = new V3(0, 1, 0);

function put(parent, g, m, x, y, z, rx, ry, rz, o) {
  const me = new THREE.Mesh(g, m);
  me.position.set(x || 0, y || 0, z || 0);
  me.rotation.set(rx || 0, ry || 0, rz || 0);
  if (o && o.s != null) { if (typeof o.s === 'number') me.scale.setScalar(o.s); else me.scale.set(o.s[0], o.s[1], o.s[2]); }
  me.castShadow = !(o && o.noCast);
  me.receiveShadow = !(o && o.noRecv);
  parent.add(me);
  return me;
}
function cyl(parent, m, r, h, x, y, z, rx, ry, rz, o) {
  const me = put(parent, UNIT_CYL, m, x, y, z, rx, ry, rz, o);
  me.scale.set(r, h, r);
  return me;
}
function limb(mesh, a, b, r) {
  const d = new V3().subVectors(b, a);
  const len = d.length();
  mesh.position.copy(a).addScaledVector(d, 0.5);
  mesh.quaternion.setFromUnitVectors(UP, d.multiplyScalar(1 / Math.max(len, 1e-5)));
  mesh.scale.set(r, len, r);
}

const VCMATS = {};
/* Statik meshleri tek geometride birleştirir (çizim çağrısı tasarrufu). */
function bake(group) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map();
  const doomed = [];
  group.traverse((o) => {
    if (!o.isMesh || o.userData.keep) return;
    const mm = o.material;
    // düz renkli opak standart malzemeleri vertex rengiyle birkaç kovada topla
    const vc = mm.isMeshStandardMaterial && !mm.map && !mm.transparent && !mm.userData.noVC && mm.emissive.getHex() === 0 && !mm.envMap;
    let key, b;
    if (vc) {
      const rq = Math.round(clamp(mm.roughness, 0.25, 0.95) * 4) / 4, mq = mm.metalness > 0.6 ? 0.85 : mm.metalness > 0.15 ? 0.4 : 0;
      key = 'vc' + rq + '_' + mq + '_' + mm.side + (o.castShadow ? 'c' : 'n');
      b = buckets.get(key);
      if (!b) {
        if (!VCMATS[key]) VCMATS[key] = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rq, metalness: mq, side: mm.side });
        b = { mat: VCMATS[key], cast: !!o.castShadow, recv: true, list: [], vc: true }; buckets.set(key, b);
      }
    } else {
      key = mm.uuid;
      b = buckets.get(key);
      if (!b) { b = { mat: mm, cast: false, recv: o.receiveShadow, list: [] }; buckets.set(key, b); }
      if (o.castShadow && !mm.transparent) b.cast = true;
    }
    b.list.push(o);
    doomed.push(o);
  });
  const rel = new THREE.Matrix4();
  buckets.forEach((b) => {
    const gs = b.list.map((o) => {
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      rel.multiplyMatrices(inv, o.matrixWorld);
      g.applyMatrix4(rel);
      return g;
    });
    let n = 0; gs.forEach((g) => { n += g.attributes.position.count; });
    const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), C = b.vc ? new Float32Array(n * 3) : null;
    let o3 = 0, o2 = 0;
    gs.forEach((g, gi) => {
      const cnt = g.attributes.position.count;
      P.set(g.attributes.position.array, o3); N.set(g.attributes.normal.array, o3);
      if (g.attributes.uv) U.set(g.attributes.uv.array, o2);
      if (C) { const col = b.list[gi].material.color; for (let k = 0; k < cnt; k++) { C[o3 + k * 3] = col.r; C[o3 + k * 3 + 1] = col.g; C[o3 + k * 3 + 2] = col.b; } }
      o3 += cnt * 3; o2 += cnt * 2;
      g.dispose();
    });
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(P, 3));
    mg.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    mg.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    if (C) mg.setAttribute('color', new THREE.BufferAttribute(C, 3));
    mg.computeBoundingSphere();
    const m = new THREE.Mesh(mg, b.mat);
    m.castShadow = b.cast; m.receiveShadow = b.recv;
    m.userData.baked = true;
    group.add(m);
  });
  doomed.forEach((o) => { if (o.parent) o.parent.remove(o); });
}

/* ---------- doku üreticileri ---------- */
function tileTexture(base, line, n) {
  const c = cvs(512, 512), g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  const r = rngf(7), s = 512 / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const v = (r() - 0.5) * 14;
    g.fillStyle = 'rgba(' + (v > 0 ? '255,255,255' : '0,0,0') + ',' + (Math.abs(v) / 120).toFixed(3) + ')';
    g.fillRect(i * s, j * s, s, s);
    const gr = g.createLinearGradient(i * s, j * s, i * s + s, j * s + s);
    gr.addColorStop(0, 'rgba(255,255,255,0.05)'); gr.addColorStop(1, 'rgba(0,0,0,0.06)');
    g.fillStyle = gr; g.fillRect(i * s, j * s, s, s);
  }
  g.strokeStyle = line; g.lineWidth = 3;
  for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, 512); g.stroke(); g.beginPath(); g.moveTo(0, i * s); g.lineTo(512, i * s); g.stroke(); }
  return ctex(c, { repeat: true });
}

function floorTexture() {
  const c = cvs(512, 512), g = c.getContext('2d');
  g.fillStyle = '#2b3a40'; g.fillRect(0, 0, 512, 512);
  const r = rngf(11);
  for (let i = 0; i < 2600; i++) {
    const a = r() * 0.12;
    g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,' + a + ')' : 'rgba(0,0,0,' + a + ')';
    g.fillRect(r() * 512, r() * 512, 1 + r() * 3, 1 + r() * 3);
  }
  g.strokeStyle = 'rgba(8,16,20,0.75)'; g.lineWidth = 4;
  g.strokeRect(0, 0, 512, 512);
  return ctex(c, { repeat: true });
}

function blobTexture() {
  const c = cvs(128, 128), g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, 'rgba(0,0,0,0.85)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return ctex(c);
}

function softSprite() {
  const c = cvs(64, 64), g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return ctex(c);
}

function hoseTexture() {
  const c = cvs(32, 8), g = c.getContext('2d');
  g.fillStyle = '#88a2a6'; g.fillRect(0, 0, 32, 8);
  g.fillStyle = '#5a7478'; g.fillRect(0, 0, 16, 8);
  const t = ctex(c, { repeat: true });
  return t;
}

/* Saat ("HH:MM" metni ya da dakika sayısı) -> şafak payı 0..1. 04:30'a kadar 0 (gece), 07:00'de 1; geçersizse 0. */
function dawnFactor(clock) {
  let m = NaN;
  if (typeof clock === 'string') { const p = /^(\d{1,2}):(\d{2})/.exec(clock); if (p) m = +p[1] * 60 + +p[2]; }
  else if (typeof clock === 'number') m = ((clock % 1440) + 1440) % 1440;
  if (!(m >= 270 && m < 720)) return 0;
  const x = clamp((m - 270) / 150, 0, 1);
  return x * x * (3 - 2 * x);
}

/* Boğaz silueti: uzakta, suyun karşısında, gece. */
function skylineTexture(dawn) {
  const W = 2048, H = 512, hz = 300;
  const c = cvs(W, H), g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, hz);
  if (dawn) { sky.addColorStop(0, '#16264e'); sky.addColorStop(0.45, '#3d5488'); sky.addColorStop(0.74, '#a98498'); sky.addColorStop(0.9, '#f0a67c'); sky.addColorStop(1, '#ffd09a'); }
  else { sky.addColorStop(0, '#040a18'); sky.addColorStop(0.55, '#0b1c36'); sky.addColorStop(0.9, '#27405c'); sky.addColorStop(1, '#4a5468'); }
  g.fillStyle = sky; g.fillRect(0, 0, W, hz);
  const r = rngf(2024);
  for (let i = 0; i < (dawn ? 14 : 90); i++) { g.fillStyle = 'rgba(255,255,255,' + (0.15 + r() * 0.5) + ')'; g.fillRect(r() * W, r() * 150, 1.5, 1.5); }
  // ufuk parıltısı
  const glow = g.createRadialGradient(1000, hz, 10, 1000, hz, 700);
  glow.addColorStop(0, dawn ? 'rgba(255,214,150,0.6)' : 'rgba(255,170,90,0.22)'); glow.addColorStop(1, 'rgba(255,170,90,0)');
  g.fillStyle = glow; g.fillRect(0, 0, W, hz);
  if (dawn) {   /* ince bulut şeritleri: alttan ışık alır */
    const rb = rngf(41);
    for (let i = 0; i < 9; i++) { const bx = rb() * W, by = 120 + rb() * 130, bw = 260 + rb() * 420, bg = g.createLinearGradient(bx, 0, bx + bw, 0); bg.addColorStop(0, 'rgba(255,190,150,0)'); bg.addColorStop(0.5, 'rgba(255,196,156,' + (0.1 + rb() * 0.16) + ')'); bg.addColorStop(1, 'rgba(255,190,150,0)'); g.fillStyle = bg; g.fillRect(bx, by, bw, 3 + rb() * 5); }
  }
  const lights = [];
  function hills(col, base, amp, seed, density, wincol) {
    const rr = rngf(seed);
    g.fillStyle = col; g.beginPath(); g.moveTo(0, hz);
    const pts = [];
    for (let x = 0; x <= W; x += 6) {
      const y = hz - base - amp * (0.5 + 0.5 * Math.sin(x * 0.0045 + seed)) - amp * 0.4 * Math.sin(x * 0.013 + seed * 2) - rr() * 3;
      pts.push([x, y]); g.lineTo(x, y);
    }
    g.lineTo(W, hz); g.closePath(); g.fill();
    // bina blokları
    for (let x = 0; x < W; x += 5 + rr() * 9) {
      const p = pts[Math.min(pts.length - 1, Math.floor(x / 6))];
      const bh = 6 + rr() * 22, bw = 6 + rr() * 10;
      g.fillStyle = col; g.fillRect(x, p[1] - bh, bw, bh + 4);
      const n = Math.floor(bh * bw * density);
      for (let k = 0; k < n; k++) {
        const lx = x + 1 + rr() * (bw - 2), ly = p[1] - bh + 2 + rr() * bh;
        lights.push([lx, ly]);
        const warm = rr();
        g.fillStyle = warm > 0.86 ? 'rgba(190,225,255,0.85)' : (warm > 0.3 ? 'rgba(255,196,110,0.9)' : 'rgba(255,150,70,0.8)');
        g.fillRect(lx, ly, 1.6, 1.6);
      }
    }
  }
  hills('#0e1a2e', 16, 26, 3, 0.012);
  // minare / kubbe / kule
  function mosque(cx, s, col) {
    g.fillStyle = col;
    g.beginPath(); g.arc(cx, hz - 40 * s, 26 * s, Math.PI, 0); g.fill();
    g.fillRect(cx - 26 * s, hz - 40 * s, 52 * s, 40 * s);
    g.beginPath(); g.arc(cx - 34 * s, hz - 32 * s, 14 * s, Math.PI, 0); g.fill();
    g.beginPath(); g.arc(cx + 34 * s, hz - 32 * s, 14 * s, Math.PI, 0); g.fill();
    g.fillRect(cx - 48 * s, hz - 32 * s, 96 * s, 32 * s);
    g.fillRect(cx - 1.2 * s, hz - 76 * s, 2.4 * s, 12 * s);
    [-62, 62].forEach((dx) => {
      const mx = cx + dx * s;
      g.fillRect(mx - 3 * s, hz - 100 * s, 6 * s, 100 * s);
      g.fillRect(mx - 5 * s, hz - 78 * s, 10 * s, 3 * s);
      g.beginPath(); g.moveTo(mx - 3.6 * s, hz - 100 * s); g.lineTo(mx, hz - 126 * s); g.lineTo(mx + 3.6 * s, hz - 100 * s); g.fill();
      g.fillStyle = 'rgba(255,200,120,0.9)'; g.fillRect(mx - 1, hz - 78 * s, 2, 2); g.fillStyle = col;
    });
    // ışıklı kubbe çizgisi
    g.fillStyle = 'rgba(255,190,110,0.5)'; g.fillRect(cx - 24 * s, hz - 14 * s, 48 * s, 1.5);
  }
  mosque(560, 1.25, '#09121f');
  mosque(1500, 1.05, '#09121f');
  // Galata kulesi benzeri
  g.fillStyle = '#09121f';
  g.fillRect(1030, hz - 120, 18, 120);
  g.beginPath(); g.moveTo(1026, hz - 120); g.lineTo(1039, hz - 150); g.lineTo(1052, hz - 120); g.fill();
  g.fillRect(1024, hz - 124, 30, 6);
  g.fillStyle = 'rgba(255,205,120,0.95)'; g.fillRect(1037, hz - 118, 3, 3);
  hills('#070f1c', 6, 14, 5, 0.02);
  // boğaz köprüsü: kuleler, tabliye, ışıklar
  g.fillStyle = '#060d19';
  [1760, 1960].forEach((x) => { g.fillRect(x, hz - 96, 6, 96); });
  g.fillRect(1700, hz - 30, 348, 4);
  g.strokeStyle = 'rgba(255,200,130,0.5)'; g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(1700, hz - 30); g.quadraticCurveTo(1760, hz - 100, 1763, hz - 94); g.quadraticCurveTo(1862, hz - 40, 1963, hz - 94); g.quadraticCurveTo(1990, hz - 70, 2048, hz - 30); g.stroke();
  for (let x = 1700; x < 2048; x += 10) { lights.push([x, hz - 31]); g.fillStyle = 'rgba(255,215,150,0.9)'; g.fillRect(x, hz - 31, 2, 2); }
  g.fillStyle = 'rgba(255,60,40,0.95)'; g.fillRect(1761, hz - 98, 3, 3); g.fillRect(1961, hz - 98, 3, 3);
  // su
  const sea = g.createLinearGradient(0, hz, 0, H);
  if (dawn) { sea.addColorStop(0, '#8a6f78'); sea.addColorStop(0.18, '#3a4a6a'); sea.addColorStop(1, '#101a30'); } else { sea.addColorStop(0, '#0f2236'); sea.addColorStop(0.2, '#08141f'); sea.addColorStop(1, '#030710'); }
  g.fillStyle = sea; g.fillRect(0, hz, W, H - hz);
  // yansımalar
  g.globalCompositeOperation = 'lighter';
  const rs = rngf(77);
  lights.forEach((l) => {
    if (rs() > 0.55) return;
    const len = 20 + rs() * 60, dy = l[1] - 0; const ry = hz + (hz - l[1]) * 0.7;
    const grd = g.createLinearGradient(0, ry, 0, ry + len);
    grd.addColorStop(0, 'rgba(255,170,90,0.28)'); grd.addColorStop(1, 'rgba(255,170,90,0)');
    g.fillStyle = grd; g.fillRect(l[0] + (rs() - 0.5) * 4, ry, 1.4, Math.min(len, H - ry));
  });
  // ufuk boyunca ışık şeritleri
  for (let i = 0; i < 160; i++) {
    const x = rs() * W, y = hz + 4 + rs() * 60;
    g.fillStyle = 'rgba(255,190,110,' + (0.05 + rs() * 0.12) + ')'; g.fillRect(x, y, 6 + rs() * 22, 1);
  }
  g.globalCompositeOperation = 'source-over';
  // alt kıyı karanlığı
  const lo = g.createLinearGradient(0, hz + 150, 0, H); lo.addColorStop(0, 'rgba(0,0,0,0)'); lo.addColorStop(1, 'rgba(0,0,0,0.55)');
  g.fillStyle = lo; g.fillRect(0, hz + 150, W, H - hz - 150);
  const t = ctex(c);
  t.anisotropy = 8;
  return t;
}

function ferryTexture() {
  const c = cvs(256, 64), g = c.getContext('2d');
  g.fillStyle = '#05090f';
  g.beginPath(); g.moveTo(10, 40); g.lineTo(246, 40); g.lineTo(226, 56); g.lineTo(28, 56); g.closePath(); g.fill();
  g.fillRect(40, 28, 170, 13); g.fillRect(80, 16, 90, 13); g.fillRect(120, 6, 14, 10);
  g.fillStyle = 'rgba(255,205,130,0.95)';
  for (let x = 46; x < 204; x += 8) g.fillRect(x, 31, 4, 3);
  for (let x = 86; x < 164; x += 8) g.fillRect(x, 19, 4, 3);
  g.fillStyle = 'rgba(255,255,255,1)'; g.fillRect(126, 5, 3, 3);
  g.fillStyle = 'rgba(255,90,60,0.95)'; g.fillRect(14, 38, 3, 3);
  g.fillStyle = 'rgba(120,255,160,0.95)'; g.fillRect(240, 38, 3, 3);
  const glow = g.createRadialGradient(128, 34, 2, 128, 34, 120);
  glow.addColorStop(0, 'rgba(255,190,110,0.28)'); glow.addColorStop(1, 'rgba(255,190,110,0)');
  g.globalCompositeOperation = 'lighter'; g.fillStyle = glow; g.fillRect(0, 0, 256, 64);
  return ctex(c);
}

const DRUGS = [
  ['Propofol', '%1  20 mL', '#f1e8cc', '#1b1b1b'],
  ['Fentanil', '50 mcg/mL', '#3f86dd', '#ffffff'],
  ['Roküronyum', '10 mg/mL', '#d6453d', '#ffffff'],
  ['Efedrin', '5 mg/mL', '#8d5cc4', '#ffffff'],
  ['Atropin', '0.5 mg', '#4aa869', '#ffffff'],
  ['Sugammadeks', '100 mg/mL', '#e0a131', '#1b1b1b'],
  ['Adrenalin', '0.1 mg/mL', '#b4445f', '#ffffff'],
  ['Midazolam', '5 mg/mL', '#e47fa6', '#1b1b1b'],
  ['Ketamin', '50 mg/mL', '#2d9fa0', '#ffffff'],
  ['Noradrenalin', '1 mg/mL', '#7d3f93', '#ffffff'],
  ['Deksametazon', '8 mg', '#cfd6dc', '#1b1b1b'],
  ['NaCl %0.9', '10 mL', '#9fb8c8', '#1b1b1b']
];
function labelAtlas() {
  const c = cvs(1024, 256), g = c.getContext('2d');
  DRUGS.forEach((d, i) => {
    const x = (i % 4) * 256, y = Math.floor(i / 4) * 64;
    g.fillStyle = d[2]; g.fillRect(x, y, 256, 64);
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x, y, 256, 6);
    g.fillStyle = d[3]; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '800 27px ' + FONT; g.fillText(d[0], x + 128, y + 27, 240);
    g.font = '600 16px ' + FONT; g.fillText(d[1], x + 128, y + 51, 240);
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, 254, 62);
  });
  return ctex(c);
}
function labelGeom(w, h, idx) {
  const g = new THREE.PlaneGeometry(w, h);
  g.rotateX(-Math.PI / 2);
  const col = idx % 4, row = Math.floor(idx / 4);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (col + uv.getX(i)) / 4, 1 - (row + 1 - uv.getY(i)) / 4);
  }
  return g;
}

function folderTexture() {
  const c = cvs(512, 360), g = c.getContext('2d');
  g.fillStyle = '#d8c597'; g.fillRect(0, 0, 512, 360);
  g.fillStyle = 'rgba(0,0,0,0.05)'; for (let i = 0; i < 40; i++) g.fillRect(Math.random() * 512, Math.random() * 360, 40, 1);
  g.fillStyle = '#f2ece0'; g.fillRect(40, 60, 250, 175);
  g.fillStyle = '#243b3f'; g.textBaseline = 'top';
  g.font = '700 24px ' + FONT; g.fillText('HASTA DOSYASI', 52, 72);
  g.font = '500 17px ' + FONT;
  ['Ad Soyad: E.K.   58 E', 'Protokol: 24-318-77', 'Tanı: Künt batın travması', 'ASA III-E   Acil', 'Alerji: bilinmiyor'].forEach((t, i) => g.fillText(t, 52, 110 + i * 25, 230));
  g.fillStyle = '#b73a34'; g.fillRect(340, 70, 120, 34);
  g.fillStyle = '#fff'; g.font = '800 22px ' + FONT; g.textAlign = 'center'; g.fillText('ACİL', 400, 76);
  return ctex(c);
}
function labTexture() {
  const c = cvs(300, 520), g = c.getContext('2d');
  g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, 300, 520);
  g.fillStyle = '#222'; g.textBaseline = 'top';
  g.font = '700 22px ' + FONT; g.fillText('LABORATUVAR SONUCU', 18, 16);
  g.font = '500 14px ' + FONT; g.fillStyle = '#444'; g.fillText('Acil Lab. 02:47  Örnek: kan', 18, 46);
  const rows = [['Hb', '7.9', 'g/dL', 1], ['Hct', '24', '%', 1], ['PLT', '168', '10³/µL', 0], ['INR', '1.3', '', 0], ['Laktat', '4.1', 'mmol/L', 1], ['pH', '7.29', '', 1], ['BE', '-6.2', '', 1], ['K', '4.4', 'mmol/L', 0], ['Glukoz', '142', 'mg/dL', 0], ['Kreatinin', '1.1', 'mg/dL', 0], ['Troponin', '0.02', 'ng/mL', 0]];
  rows.forEach((r, i) => {
    const y = 84 + i * 30;
    g.fillStyle = r[3] ? '#b3261e' : '#222'; g.font = (r[3] ? '700 ' : '500 ') + '17px ' + FONT;
    g.fillText(r[0], 22, y); g.fillText(r[1], 140, y); g.font = '400 13px ' + FONT; g.fillStyle = '#666'; g.fillText(r[2], 205, y + 3);
    g.fillStyle = 'rgba(0,0,0,0.1)'; g.fillRect(18, y + 23, 264, 1);
  });
  g.fillStyle = '#b3261e'; g.font = '700 14px ' + FONT; g.fillText('KRİTİK DEĞER BİLDİRİLDİ', 18, 430);
  return ctex(c);
}
function phoneTexture(t) {
  const c = cvs(256, 512), g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0, '#16324a'); gr.addColorStop(1, '#0b1626');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 512);
  g.fillStyle = '#e8f1f6'; g.textAlign = 'center'; g.font = '300 76px ' + FONT; g.fillText('03:12', 128, 120);
  g.font = '500 20px ' + FONT; g.fillStyle = 'rgba(232,241,246,0.75)'; g.fillText('Salı 15 Aralık', 128, 154);
  g.fillStyle = 'rgba(255,255,255,0.14)'; g.beginPath(); g.roundRect(18, 220, 220, 74, 16); g.fill();
  g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = '700 18px ' + FONT; g.fillText('Kan Merkezi', 32, 248);
  g.font = '400 15px ' + FONT; g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillText('4 ünite eritrosit süspansiyonu', 32, 272);
  g.fillStyle = 'rgba(255,255,255,0.1)'; g.beginPath(); g.roundRect(18, 308, 220, 74, 16); g.fill();
  g.fillStyle = '#fff'; g.font = '700 18px ' + FONT; g.fillText('Anne', 32, 336);
  g.font = '400 15px ' + FONT; g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillText('Yine nöbetçi misin? Dikkat et.', 32, 360);
  return ctex(c);
}
function pumpTexture(line1, line2) {
  const c = cvs(128, 64), g = c.getContext('2d');
  g.fillStyle = '#071a14'; g.fillRect(0, 0, 128, 64);
  g.fillStyle = '#7dffb0'; g.textAlign = 'center'; g.font = '700 26px ' + FONT; g.fillText(line1, 64, 30);
  g.font = '500 14px ' + FONT; g.fillStyle = '#4ec98a'; g.fillText(line2, 64, 52);
  return ctex(c);
}
function canisterTexture() {
  const c = cvs(256, 512), g = c.getContext('2d');
  g.clearRect(0, 0, 256, 512);
  g.fillStyle = 'rgba(255,255,255,0.8)'; g.font = '600 22px ' + FONT; g.textAlign = 'left';
  for (let i = 0; i <= 6; i++) {
    const y = 480 - i * 70;
    g.fillRect(150, y, i % 2 === 0 ? 60 : 36, 3);
    if (i % 2 === 0 && i > 0) g.fillText(String(i * 500), 40, y + 7);
  }
  return ctex(c);
}
function clockTexture(canvas, text) {
  const g = canvas.getContext('2d'), S = canvas.width;
  g.clearRect(0, 0, S, S);
  g.fillStyle = '#e9e4d6'; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, TAU); g.fill();
  g.strokeStyle = '#1d2a2e'; g.lineWidth = 8; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 6, 0, TAU); g.stroke();
  g.fillStyle = '#1d2a2e';
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.save(); g.translate(S / 2, S / 2); g.rotate(a); g.fillRect(-3, -S / 2 + 14, 6, i % 3 === 0 ? 22 : 11); g.restore(); }
  const m = /(\d+)\s*[:.]\s*(\d+)/.exec(text || '');
  const hh = m ? +m[1] % 12 : 3, mm = m ? +m[2] : 12;
  function hand(a, len, w, col) { g.save(); g.translate(S / 2, S / 2); g.rotate(a); g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 12); g.lineTo(0, -len); g.stroke(); g.restore(); }
  hand((hh + mm / 60) / 12 * TAU, S * 0.25, 9, '#1d2a2e');
  hand(mm / 60 * TAU, S * 0.38, 6, '#1d2a2e');
  g.fillStyle = '#b3261e'; g.beginPath(); g.arc(S / 2, S / 2, 7, 0, TAU); g.fill();
}

/* ============================================================ */
export function createScene(canvas, opts) {
  opts = opts || {};
  const renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.info.autoReset = false;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x04070d);
  const camera = new THREE.PerspectiveCamera(52, 2.2, 0.05, 60);

  let quality = 'high';
  let cssW = 915, cssH = 412, dpr = 1;

  /* ---- ortam haritası (metal yansıma + dolgu) ---- */
  (function () {
    const pm = new THREE.PMREMGenerator(renderer);
    const es = new THREE.Scene();
    const sg = new THREE.SphereGeometry(10, 24, 12);
    const cols = [];
    const pa = sg.attributes.position, cA = new THREE.Color(0x203a48), cB = new THREE.Color(0x35566a), cC = new THREE.Color(0x0a1218), tmp = new THREE.Color();
    for (let i = 0; i < pa.count; i++) {
      const y = pa.getY(i) / 10;
      if (y > 0) tmp.copy(cB).lerp(cA, y); else tmp.copy(cB).lerp(cC, -y);
      cols.push(tmp.r, tmp.g, tmp.b);
    }
    sg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    es.add(new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const warm = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.72, 0.42).multiplyScalar(2.6), side: THREE.DoubleSide }));
    warm.position.set(0, 7, -1.5); warm.rotation.x = Math.PI / 2; es.add(warm);
    const cool = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.65, 1).multiplyScalar(2.5), side: THREE.DoubleSide }));
    cool.position.set(-2, 3, -8); es.add(cool);
    scene.environment = pm.fromScene(es, 0.03).texture;
    scene.environmentIntensity = 0.5;
    pm.dispose();
  })();

  /* ---- ışıklar ---- */
  const hemi = new THREE.HemisphereLight(0x5f8fb4, 0x1b2a33, 0.3);
  scene.add(hemi);
  const rim = new THREE.DirectionalLight(0x6fa0e0, 0.9);
  rim.position.set(-2, 3, -7); scene.add(rim);
  const LAMP = new V3(0.0, 2.5, -1.6);
  const key = new THREE.SpotLight(0xffd6a6, 31, 9, 0.68, 0.9, 2);
  key.position.copy(LAMP);
  key.target.position.set(0, 0.95, -1.6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 0.6; key.shadow.camera.far = 6.5;
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.025; key.shadow.radius = 3.2;
  scene.add(key); scene.add(key.target);
  const monLight = new THREE.PointLight(0x62d6ff, 2.2, 3.4, 2);
  scene.add(monLight);
  const deskLight = new THREE.PointLight(0xffb870, 0.9, 2.2, 2);
  scene.add(deskLight);

  /* ---- kök gruplar ---- */
  const ST = new THREE.Group(); scene.add(ST);        // statik (birleştirilir)
  const DYN = new THREE.Group(); scene.add(DYN);

  const matBlob = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, toneMapped: true });
  function blob(x, z, sx, sz, a, y) {
    const g = new THREE.PlaneGeometry(sx, sz); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, matBlob);
    m.position.set(x, (y || 0) + 0.004, z); m.castShadow = false; m.receiveShadow = false;
    ST.add(m);
    return m;
  }

  /* ============ ODA ============ */
  const wallTex = tileTexture('#315257', 'rgba(8,24,28,0.8)', 4);
  const matWall = new THREE.MeshStandardMaterial({ map: wallTex, color: 0xffffff, roughness: 0.45, metalness: 0.0, side: THREE.DoubleSide });
  const matFloor = new THREE.MeshStandardMaterial({ map: floorTexture(), color: 0xffffff, roughness: 0.42, metalness: 0.0 });
  const matCeil = mat('ceil', 0x1b2a30, 0.9);
  const TILE = 1.2;
  function wallQuad(p0, p1, p2, p3, mode, material) {
    // p0..p3 saat yönünün tersi (iç yüze bakan)
    const g = new THREE.BufferGeometry();
    const pos = [p0, p1, p2, p3];
    const arr = [], uv = [];
    pos.forEach((p) => {
      arr.push(p[0], p[1], p[2]);
      if (mode === 'z') uv.push(p[0] / TILE, p[1] / TILE);
      else if (mode === 'x') uv.push(p[2] / TILE, p[1] / TILE);
      else uv.push(p[0] / TILE, p[2] / TILE);
    });
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, material || matWall);
    m.receiveShadow = true; m.castShadow = false;
    ST.add(m);
    return m;
  }
  const RX0 = -3.4, RX1 = 3.4, RZ0 = -4.1, RZ1 = 3.0, RH = 3.1;
  const WX0 = -2.7, WX1 = 0.9, WY0 = 0.95, WY1 = 2.75; // pencere açıklığı
  // zemin & tavan
  wallQuad([RX0, 0, RZ1], [RX1, 0, RZ1], [RX1, 0, RZ0], [RX0, 0, RZ0], 'y', matFloor);
  wallQuad([RX0, RH, RZ0], [RX1, RH, RZ0], [RX1, RH, RZ1], [RX0, RH, RZ1], 'y', matCeil);
  // arka duvar (pencere çevresi)
  wallQuad([RX0, 0, RZ0], [RX1, 0, RZ0], [RX1, WY0, RZ0], [RX0, WY0, RZ0], 'z');
  wallQuad([RX0, WY1, RZ0], [RX1, WY1, RZ0], [RX1, RH, RZ0], [RX0, RH, RZ0], 'z');
  wallQuad([RX0, WY0, RZ0], [WX0, WY0, RZ0], [WX0, WY1, RZ0], [RX0, WY1, RZ0], 'z');
  wallQuad([WX1, WY0, RZ0], [RX1, WY0, RZ0], [RX1, WY1, RZ0], [WX1, WY1, RZ0], 'z');
  // yan duvarlar
  wallQuad([RX0, 0, RZ0], [RX0, 0, RZ1], [RX0, RH, RZ1], [RX0, RH, RZ0], 'x');
  wallQuad([RX1, 0, RZ1], [RX1, 0, RZ0], [RX1, RH, RZ0], [RX1, RH, RZ1], 'x');
  // ön duvar (kamera arkası, ışık sızmasın)
  wallQuad([RX1, 0, RZ1], [RX0, 0, RZ1], [RX0, RH, RZ1], [RX1, RH, RZ1], 'z');
  // süpürgelik / korkuluk şeridi
  const matSteel = mat('steel', 0xb5c0c6, 0.32, 0.85);
  const matSteelDark = mat('steelD', 0x6f7b82, 0.4, 0.8);
  const matTrim = mat('trim', 0x1b2c31, 0.5, 0.2);
  put(ST, RB(7.0, 0.1, 0.04, 0.01), matTrim, 0, 0.05, RZ0 + 0.02, 0, 0, 0, { noCast: true });
  put(ST, RB(0.9, 0.04, 0.05, 0.01), matSteel, 1.95, 1.05, RZ0 + 0.03, 0, 0, 0, { noCast: true });
  // pencere çerçevesi
  const matFrame = mat('frame', 0x20343a, 0.5, 0.5);
  const WCX = (WX0 + WX1) / 2, WW = WX1 - WX0, WHH = WY1 - WY0;
  put(ST, RB(WW + 0.2, 0.1, 0.22, 0.015), matFrame, WCX, WY0 - 0.02, RZ0 + 0.1, 0, 0, 0, { noCast: true });                // denizlik
  put(ST, RB(WW + 0.12, 0.08, 0.14, 0.012), matFrame, WCX, WY1 + 0.0, RZ0 + 0.06, 0, 0, 0, { noCast: true });
  put(ST, RB(0.07, WHH, 0.14, 0.012), matFrame, WX0, (WY0 + WY1) / 2, RZ0 + 0.06, 0, 0, 0, { noCast: true });
  put(ST, RB(0.07, WHH, 0.14, 0.012), matFrame, WX1, (WY0 + WY1) / 2, RZ0 + 0.06, 0, 0, 0, { noCast: true });
  for (let i = 1; i < 3; i++) put(ST, RB(0.05, WHH, 0.1, 0.01), matFrame, WX0 + WW * i / 3, (WY0 + WY1) / 2, RZ0 + 0.04, 0, 0, 0, { noCast: true });
  put(ST, RB(WW, 0.05, 0.1, 0.01), matFrame, WCX, WY0 + WHH * 0.58, RZ0 + 0.04, 0, 0, 0, { noCast: true });
  // denizlik üzeri küçük öğeler: saksı yok, ama bir kutu mendil ve ilaç şişesi
  put(ST, RB(0.12, 0.07, 0.08, 0.012), mat('tissue', 0xcfe3e6, 0.7), -2.2, WY0 + 0.07, RZ0 + 0.14, 0, 0.3, 0, { noCast: true });

  // dış dünya: boğaz silueti
  const skyTex = skylineTexture();
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, fog: false, toneMapped: true, color: new THREE.Color(1.15, 1.15, 1.2) });
  // şafak: gökyüzü çarpanı geceden (1.15,1.15,1.2) soluk soğuk mavi-gri ışığa kayar (nesne üretmeden)
  const skyNight = new THREE.Color(1.15, 1.15, 1.2), skyDawn = new THREE.Color(1.45, 1.6, 1.85);
  let lastDawn = 0, dawnMesh = null;   /* şafak dokusu ilk gerektiğinde üretilir */
  const SKY_W = 24, SKY_H = SKY_W / 4, SKY_Z = -10;
  const HZ_Y = 1.62;
  const skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(SKY_W, SKY_H), skyMat);
  skyMesh.position.set(-0.6, HZ_Y - (212 / 512) * SKY_H + SKY_H / 2 - 0.0, SKY_Z);
  // doku ufku y=300/512'de; düzlem merkezini ufuk HZ_Y'ye oturtacak şekilde ayarla
  skyMesh.position.y = HZ_Y + (300 / 512 - 0.5) * SKY_H;
  scene.add(skyMesh);
  // arka dolgu (pencereden kenar görünmesin)
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(80, 40), new THREE.MeshBasicMaterial({ color: 0x050a14, fog: false }));
  backdrop.position.set(0, 4, SKY_Z - 0.5); scene.add(backdrop);
  // vapur
  const ferryMat = new THREE.MeshBasicMaterial({ map: ferryTexture(), transparent: true, depthWrite: false, fog: false });
  const ferry = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.4), ferryMat);
  ferry.position.set(-4, HZ_Y - 0.3, SKY_Z + 0.2); scene.add(ferry);

  // pano / saat / gaz çıkış paneli / çıkış tabelası / kapı
  const clockCv = cvs(256, 256); let clockText = '';
  const clockMap = ctex(clockCv);
  clockTexture(clockCv, '03:12'); clockMap.needsUpdate = true;
  const clockMesh = new THREE.Mesh(new THREE.CircleGeometry(0.2, 40), new THREE.MeshBasicMaterial({ map: clockMap, color: new THREE.Color(0.55, 0.58, 0.6) }));
  clockMesh.position.set(1.7, 2.35, RZ0 + 0.012); scene.add(clockMesh);
  put(ST, new THREE.TorusGeometry(0.205, 0.016, 8, 40), mat('clockrim', 0x2a3d44, 0.4, 0.6), 1.7, 2.35, RZ0 + 0.02, 0, 0, 0, { noCast: true });
  // gaz paneli
  put(ST, RB(0.62, 0.22, 0.05, 0.01), mat('gaspanel', 0x28454a, 0.55, 0.3), 1.7, 1.45, RZ0 + 0.03, 0, 0, 0, { noCast: true });
  [[0xe9eef0], [0x2c78c8], [0xf0f0f0], [0xe6c14a], [0x2a2f33]].forEach((c, i) => {
    cyl(ST, mat('gas' + i, c[0], 0.4, 0.2), 0.03, 0.04, 1.5 + i * 0.1, 1.45, RZ0 + 0.065, Math.PI / 2, 0, 0, { noCast: true });
  });
  // kapı (sol duvar)
  put(ST, RB(0.08, 2.25, 1.3, 0.015), mat('door', 0x24464a, 0.5, 0.1), RX0 + 0.05, 1.125, -2.6, 0, 0, 0, { noCast: true });
  put(ST, RB(0.02, 0.9, 0.5, 0.01), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.025, 0.06, 0.07) }), RX0 + 0.1, 1.55, -2.6, 0, 0, 0, { noCast: true, noRecv: true }).userData.keep = true;
  put(ST, RB(0.05, 0.05, 0.3, 0.01), matSteel, RX0 + 0.12, 1.05, -2.15, 0, 0, 0, { noCast: true });
  const exitSign = new THREE.Mesh(RB(0.04, 0.16, 0.5, 0.01), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 1.3, 0.55) }));
  exitSign.position.set(RX0 + 0.05, 2.55, -2.6); scene.add(exitSign);
  // sağ duvar dolabı
  put(ST, RB(0.5, 1.9, 1.6, 0.02), mat('cabinet', 0x2c4a50, 0.55, 0.15), RX1 - 0.28, 0.95, -1.8, 0, 0, 0);
  put(ST, RB(0.03, 0.8, 0.55, 0.01), mat('glassdoor', 0x4d7a82, 0.15, 0.1), RX1 - 0.54, 1.2, -1.8, 0, 0, 0, { noCast: true });
  // sağ/arka duvar: beyaz tahta (gecenin listesi), film negatoskopu, atık kutusu, duvar gaz çıkışları
  {
    const wb = cvs(512, 320), g = wb.getContext('2d');
    g.fillStyle = '#c9d0cd'; g.fillRect(0, 0, 512, 320);
    g.strokeStyle = '#7d8a88'; g.lineWidth = 10; g.strokeRect(5, 5, 502, 310);
    g.fillStyle = '#26466f'; g.font = 'bold 30px sans-serif'; g.fillText('NÖBET 14.12', 28, 50);
    g.strokeStyle = '#26466f'; g.lineWidth = 3; g.beginPath(); g.moveTo(24, 62); g.lineTo(250, 62); g.stroke();
    g.fillStyle = '#a52a22'; g.font = 'bold 27px sans-serif'; g.fillText('ACİL 1 — LAPAROTOMİ', 28, 112);
    g.fillStyle = '#26466f'; g.font = '25px sans-serif';
    g.fillText('2 — Kolesistektomi (elektif)', 28, 162); g.fillText('3 — Apandisit ?', 28, 206); g.fillText('Kan: 2 Ü ES hazır', 28, 262);
    g.strokeStyle = '#2d6b3a'; g.lineWidth = 3; g.beginPath(); g.moveTo(330, 255); g.lineTo(345, 270); g.lineTo(372, 240); g.stroke();
    const wbMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.56), new THREE.MeshStandardMaterial({ map: ctex(wb), color: 0xb4bcb8, roughness: 0.4 }));
    wbMesh.position.set(2.62, 1.75, RZ0 + 0.015); scene.add(wbMesh);
    const xr = cvs(256, 192), xg = xr.getContext('2d');
    xg.fillStyle = '#b9c9d4'; xg.fillRect(0, 0, 256, 192); xg.fillStyle = '#20303a'; xg.fillRect(8, 8, 118, 176); xg.fillRect(132, 8, 116, 176);
    xg.strokeStyle = '#9fb4c0'; xg.lineWidth = 5;
    for (let i = 0; i < 7; i++) { xg.beginPath(); xg.ellipse(67, 70 + i * 0.0, 20 + i * 5, 52 - i * 2, 0, 0.3, Math.PI - 0.3); xg.stroke(); xg.beginPath(); xg.moveTo(67, 20 + i * 24); xg.lineTo(67, 24 + i * 24); xg.stroke(); }
    xg.beginPath(); xg.moveTo(190, 24); xg.lineTo(190, 170); xg.stroke();
    for (let i = 0; i < 6; i++) { xg.beginPath(); xg.moveTo(190, 40 + i * 22); xg.quadraticCurveTo(150, 30 + i * 22, 146, 52 + i * 22); xg.moveTo(190, 40 + i * 22); xg.quadraticCurveTo(230, 30 + i * 22, 234, 52 + i * 22); xg.stroke(); }
    const lb = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.46), new THREE.MeshBasicMaterial({ map: ctex(xr), color: new THREE.Color(0.2, 0.26, 0.3) }));
    lb.position.set(RX1 - 0.02, 1.75, -3.35); lb.rotation.y = -Math.PI / 2; scene.add(lb);
    put(ST, RB(0.04, 0.5, 0.66, 0.01), mat('lbframe', 0x1f2f34, 0.5, 0.4), RX1 - 0.04, 1.75, -3.35, 0, 0, 0, { noCast: true });
    put(ST, RB(0.14, 0.2, 0.2, 0.015), mat('sharpsb', 0x9a7a1c, 0.55), RX1 - 0.09, 1.05, -3.35, 0, 0, 0, { noCast: true });
    put(ST, RB(0.02, 0.06, 0.12, 0.01), mat('sharpsl', 0x2a2a2a, 0.5), RX1 - 0.17, 1.13, -3.35, 0, 0, 0, { noCast: true });
    [[0xe9eef0], [0x2c78c8]].forEach((c, i) => { put(ST, RB(0.05, 0.1, 0.1, 0.01), mat('wgas' + i, 0x2b4448, 0.5), RX1 - 0.03, 1.25, -3.75 + i * 0.12, 0, 0, 0, { noCast: true }); cyl(ST, mat('wgc' + i, c[0], 0.4, 0.2), 0.025, 0.03, RX1 - 0.07, 1.25, -3.75 + i * 0.12, 0, 0, Math.PI / 2, { noCast: true }); });
  }

  // zemin mühürleri: tuhaf lekeler, zemin lekesi (kan sıçraması hayır, sadece ışık havuzu)
  // ameliyat lambası ışık havuzu (sahte zemin parlaması)
  const poolCv = cvs(256, 256), pg = poolCv.getContext('2d');
  const prg = pg.createRadialGradient(128, 128, 5, 128, 128, 128);
  prg.addColorStop(0, 'rgba(255,200,130,0.22)'); prg.addColorStop(1, 'rgba(255,200,130,0)');
  pg.fillStyle = prg; pg.fillRect(0, 0, 256, 256);
  const poolGeo = new THREE.PlaneGeometry(4.6, 4.6); poolGeo.rotateX(-Math.PI / 2);
  const pool = new THREE.Mesh(poolGeo, new THREE.MeshBasicMaterial({ map: ctex(poolCv), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pool.position.set(0, 0.012, -1.5); scene.add(pool);

  /* ============ AMELİYAT MASASI ============ */
  const matMattress = mat('mattress', 0x3b5a63, 0.7);
  const matGreenDrape = new THREE.MeshStandardMaterial({ color: 0x2f8d7b, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  const TT = 0.925;
  const TILT = new THREE.Group(); TILT.matrixAutoUpdate = false; DYN.add(TILT);
  const TS = new THREE.Group(); TILT.add(TS);
  const tiltM = new THREE.Matrix4(); let tiltA = 0, tiltTgt = 0;
  put(TS, RB(0.62, 0.075, 2.25, 0.03, 3), matMattress, 0, TT - 0.04, -1.3);
  put(TS, RB(0.66, 0.035, 2.3, 0.012), matSteel, 0, TT - 0.095, -1.3);
  put(TS, RB(0.024, 0.04, 2.2, 0.008), matSteelDark, 0.335, TT - 0.04, -1.3);
  put(TS, RB(0.024, 0.04, 2.2, 0.008), matSteelDark, -0.335, TT - 0.04, -1.3);
  cyl(ST, matSteel, 0.085, 0.8, 0, 0.44, -1.35);
  put(ST, RB(0.62, 0.07, 1.0, 0.03), matSteelDark, 0, 0.045, -1.35);
  put(ST, RB(0.34, 0.08, 0.34, 0.03), matSteel, 0, 0.82, -1.35);
  // kafalık jel halka
  put(TS, new THREE.TorusGeometry(0.1, 0.045, 10, 22), mat('headring', 0x4d7078, 0.6), 0, TT + 0.015, -0.62, Math.PI / 2, 0, 0, { s: [1, 1.1, 1] });
  // kol tahtası (sağ)
  put(TS, RB(0.62, 0.032, 0.2, 0.012), matSteel, 0.62, TT - 0.015, -0.95);
  put(TS, RB(0.6, 0.02, 0.18, 0.01), mat('armpad', 0x3b5a63, 0.7), 0.62, TT + 0.005, -0.95);
  // ameliyat ayakları: sol ince tahta (statik, görünmez kalabilir)
  blob(0, -1.35, 1.5, 2.2, 1);

  /* ---- örtü yükseklik alanı (nefes için dinamik) ---- */
  const NX = 34, NZ = 54, DX = 0.375, DZ0 = -0.8, DZ1 = -2.4;
  const keys = {
    z: [-0.8, -0.88, -1.0, -1.2, -1.45, -1.8, -2.05, -2.4],
    h: [0.05, 0.14, 0.165, 0.125, 0.11, 0.125, 0.085, 0.06],
    w: [0.2, 0.24, 0.205, 0.175, 0.18, 0.2, 0.16, 0.14]
  };
  function kint(arr, z) {
    const zs = keys.z;
    if (z >= zs[0]) return arr[0];
    for (let i = 0; i < zs.length - 1; i++) if (z <= zs[i] && z >= zs[i + 1]) { const t = (zs[i] - z) / (zs[i] - zs[i + 1]); const s = t * t * (3 - 2 * t); return lerp(arr[i], arr[i + 1], s); }
    return arr[arr.length - 1];
  }
  function drapeY(x, z) {
    const ax = Math.abs(x);
    const h = kint(keys.h, z), w = kint(keys.w, z);
    const body = h * Math.exp(-Math.pow(ax / w, 2) * 1.5);
    const edge = sstep(0.3, 0.37, ax) * 0.47;
    const fold = Math.sin(z * 31 + x * 17) * 0.003 + Math.sin(z * 11 - x * 23) * 0.004;
    return Math.max(0.46, TT + 0.004 + body - edge + fold * (ax > 0.1 ? 1 : 0.4));
  }
  const dGeo = new THREE.BufferGeometry();
  const dPos = new Float32Array(NX * NZ * 3), dUv = new Float32Array(NX * NZ * 2);
  const dBase = new Float32Array(NX * NZ), dW = new Float32Array(NX * NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = -DX + 2 * DX * i / (NX - 1), z = DZ0 + (DZ1 - DZ0) * j / (NZ - 1);
    const k = j * NX + i, y = drapeY(x, z);
    dPos[k * 3] = x; dPos[k * 3 + 1] = y; dPos[k * 3 + 2] = z; dUv[k * 2] = i / NX; dUv[k * 2 + 1] = j / NZ;
    dBase[k] = y;
    const cw = Math.exp(-Math.pow(x / 0.19, 2) - Math.pow((z + 1.02) / 0.16, 2)) + 0.55 * Math.exp(-Math.pow(x / 0.17, 2) - Math.pow((z + 1.34) / 0.17, 2));
    dW[k] = cw;
  }
  const dIdx = [];
  for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) {
    const a = j * NX + i, b = a + 1, c = a + NX, d = c + 1;
    dIdx.push(a, c, b, b, c, d);
  }
  dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3));
  dGeo.setAttribute('uv', new THREE.BufferAttribute(dUv, 2));
  dGeo.setIndex(dIdx);
  dGeo.computeVertexNormals();
  const drape = new THREE.Mesh(dGeo, matGreenDrape);
  drape.castShadow = true; drape.receiveShadow = true; drape.frustumCulled = false;
  TILT.add(drape);
  let chestRise = 0;
  function updateDrape(rise) {
    if (Math.abs(rise - dGeo.userData.last) < 1e-5) return;
    dGeo.userData.last = rise;
    for (let k = 0; k < NX * NZ; k++) if (dW[k] > 0.002) dPos[k * 3 + 1] = dBase[k] + rise * dW[k];
    dGeo.attributes.position.needsUpdate = true;
    dGeo.computeVertexNormals();
  }
  dGeo.userData.last = 99;

  // omuz & boyun örtüsü (gövde başlangıcı için yumuşak yaka)
  put(TILT, RB(0.36, 0.05, 0.1, 0.02), matGreenDrape, 0, 0.965, -0.8, 0, 0, 0, { noCast: true });

  // ameliyat sahası: cilt yıkama (betadin), yara, aletler
  const FIELD = new V3(0, drapeY(0, -1.58), -1.58);
  const fieldG = new THREE.Group(); fieldG.position.copy(FIELD); TILT.add(fieldG);
  const matBetadine = mat('beta', 0xb7743e, 0.45);
  const matWound = new THREE.MeshStandardMaterial({ color: 0x7e1219, roughness: 0.25, metalness: 0.0, emissive: 0x1a0204 });
  const matBlood = new THREE.MeshStandardMaterial({ color: 0x6a0b12, roughness: 0.12, metalness: 0.1 });
  const matSpleen = new THREE.MeshStandardMaterial({ color: 0x6b1f3c, roughness: 0.28 });
  const matGauze = mat('gauze', 0xe9e1cf, 0.95);
  put(fieldG, RB(0.3, 0.008, 0.42, 0.004), matBetadine, 0, 0.006, 0, 0, 0, 0, { noCast: true });
  const woundSlit = put(fieldG, RB(0.012, 0.01, 0.2, 0.004), matWound, 0, 0.012, 0, 0, 0, 0, { noCast: true });
  const woundOpen = put(fieldG, RB(0.15, 0.012, 0.24, 0.05, 3), matWound, 0, 0.014, 0, 0, 0, 0, { noCast: true });
  const pool2 = put(fieldG, UNIT_SPH, matBlood, 0.02, 0.02, 0.03, 0, 0, 0, { noCast: true, s: [0.07, 0.012, 0.09] });
  const spleen = put(fieldG, UNIT_SPH, matSpleen, -0.01, 0.034, 0.02, 0, 0.5, 0, { noCast: true, s: [0.035, 0.022, 0.07] });
  const dressing = put(fieldG, RB(0.14, 0.012, 0.26, 0.004), mat('dressing', 0xe8eef0, 0.9), 0, 0.014, 0, 0, 0, 0, { noCast: true });
  const stitches = put(fieldG, RB(0.006, 0.006, 0.18, 0.002), mat('stitch', 0x14161a, 0.6), 0.0, 0.016, 0, 0, 0, 0, { noCast: true });
  const retr = new THREE.Group(); fieldG.add(retr);
  put(retr, RB(0.012, 0.03, 0.26, 0.004), matSteel, 0.085, 0.022, 0, 0, 0, 0.35);
  put(retr, RB(0.012, 0.03, 0.26, 0.004), matSteel, -0.085, 0.022, 0, 0, 0, -0.35);
  put(retr, RB(0.2, 0.01, 0.01, 0.003), matSteel, 0, 0.04, 0.1);
  put(fieldG, RB(0.07, 0.012, 0.07, 0.004), matGauze, 0.16, 0.012, 0.1, 0, 0.3, 0, { noCast: true });
  put(fieldG, RB(0.07, 0.012, 0.07, 0.004), mat('gauzeR', 0xd7b8aa, 0.95), -0.15, 0.012, -0.12, 0, -0.4, 0, { noCast: true });
  put(fieldG, RB(0.012, 0.01, 0.16, 0.003), matSteel, 0.2, 0.012, -0.02, 0, 0.2, 0, { noCast: true });

  /* ============ ETER PERDESİ ============ */
  const SCR_Z = -1.14, SCR_TOP = 1.34;
  const screenG = new THREE.Group(); screenG.position.set(0, 0, SCR_Z); ST.add(screenG);
  [-0.42, 0.42].forEach((x) => {
    cyl(screenG, matSteel, 0.013, SCR_TOP - 0.82, x, (SCR_TOP + 0.82) / 2, 0);
    put(screenG, RB(0.07, 0.05, 0.07, 0.01), matSteelDark, x, 0.84, 0, 0, 0, 0, { noCast: true });
  });
  cyl(screenG, matSteel, 0.013, 0.9, 0, SCR_TOP, 0, 0, 0, Math.PI / 2);
  const sheetG = new THREE.PlaneGeometry(0.88, 0.5, 18, 6);
  const sp = sheetG.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const x = sp.getX(i), y = sp.getY(i);
    sp.setZ(i, Math.sin(x * 24 + 0.5) * 0.012 * (0.35 + (0.25 - y)) + (0.25 - y) * 0.045);
  }
  sheetG.computeVertexNormals();
  put(screenG, sheetG, matGreenDrape, 0, SCR_TOP - 0.25 + 0.01, 0.0, 0, 0, 0);
  // perde klipsleri
  [-0.3, 0, 0.3].forEach((x) => put(screenG, RB(0.03, 0.03, 0.03, 0.006), matSteel, x, SCR_TOP + 0.02, 0.02, 0, 0, 0, { noCast: true }));

  /* ============ HASTA ============ */
  const PH = new V3(0, 1.05, -0.62); // baş merkezi
  const patient = new THREE.Group(); patient.position.copy(PH); patient.rotation.x = 0.4; TILT.add(patient);
  const skinLive = new THREE.Color(0xd49c7e), lipLive = new THREE.Color(0xc96a72);
  const skinMat = new THREE.MeshStandardMaterial({ roughness: 0.55 }); skinMat.color = skinLive;
  const SK_BASE = new THREE.Color(0xd49c7e), SK_PALE = new THREE.Color(0xc9c1c0), SK_CY = new THREE.Color(0x8a82b4);
  const LIP_BASE = new THREE.Color(0xc96a72), LIP_PALE = new THREE.Color(0xa88a8c), LIP_CY = new THREE.Color(0x40387e);
  const headMatP = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52 }); headMatP.color = skinLive;
  const lipU = { value: lipLive };
  headMatP.onBeforeCompile = (sh) => {
    sh.uniforms.uLip = lipU;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLip; varying float vLip;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLip = aLip;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLip; uniform vec3 uLip;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uLip * (0.92 + 0.12 * vColor.r), clamp(vLip * 1.25, 0.0, 1.0));');
  };
  const PHd = makeHead('hasta', { relativeSkin: true, nW: 88, nH: 72, material: headMatP, liveColor: skinLive });
  PHd.mesh.userData.keep = true; PHd.eyes.userData.keep = true; PHd.eyes.castShadow = false;
  const headWrap = new THREE.Group(); headWrap.matrixAutoUpdate = false;
  headWrap.matrix.set(-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1);
  headWrap.add(PHd.group); patient.add(headWrap);
  const eyeU = PHd.U;
  // gövde: omuzlar, kol, el (tek birleşik cilt ağı, canlı renk)
  const lmat = (a, b, r0, r1) => { const d = b.clone().sub(a), L = d.length(); return new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), new V3(1, L, 1)); };
  const skinBag = new GeoBag();
  [-1, 1].forEach((s) => skinBag.add(UNIT_SPH, mtx(s * 0.15, 0.985, -0.86, 0, 0, 0, 0.075, 0.04, 0.06)));
  skinBag.add(UNIT_SPH, mtx(0, 0.978, -0.84, 0, 0, 0, 0.17, 0.04, 0.06));
  const SHd = new V3(0.2, 0.99, -0.88), ELb = new V3(0.5, 0.968, -0.95), WRs = new V3(0.8, 0.962, -0.96);
  skinBag.add(new THREE.CylinderGeometry(0.036, 0.042, 1, 12), lmat(SHd, ELb));
  skinBag.add(new THREE.CylinderGeometry(0.029, 0.034, 1, 12), lmat(ELb, WRs));
  skinBag.add(UNIT_SPH, mtx(0.5, 0.968, -0.95, 0, 0, 0, 0.036, 0.036, 0.036));
  // el: avuç içi yukarı, parmaklar +x
  skinBag.add(UNIT_SPH, mtx(0.86, 0.958, -0.96, 0, 0, 0, 0.05, 0.016, 0.042));
  [[-0.026, 0.0], [-0.009, 0.004], [0.009, 0.004], [0.026, 0.0]].forEach((f, i) => {
    const len = i === 1 || i === 2 ? 0.05 : 0.043;
    skinBag.add(new THREE.CapsuleGeometry(0.0075, len, 3, 6), mtx(0.935 + (i === 1 || i === 2 ? 0.008 : 0), 0.957, -0.96 + f[0], 0, 0, Math.PI / 2 + 0.06, 1, 1, 1));
  });
  skinBag.add(new THREE.CapsuleGeometry(0.0085, 0.04, 3, 6), mtx(0.87, 0.96, -0.925, 0, 0.6, Math.PI / 2 - 0.4));
  const bodyP = new THREE.Mesh(skinBag.build(), skinMat); bodyP.castShadow = true; bodyP.receiveShadow = true; TILT.add(bodyP);
  const armG = new THREE.Group(); TILT.add(armG);
  // oksijen maskesi, tüp, LMA
  const clearMat = new THREE.MeshStandardMaterial({ color: 0xbfe9f0, transparent: true, opacity: 0.38, roughness: 0.08, metalness: 0.0, depthWrite: false });
  const maskG = new THREE.Group(); maskG.position.set(0, 0.092, -0.042); patient.add(maskG);
  put(maskG, new THREE.SphereGeometry(1, 22, 12, 0, TAU, 0, Math.PI / 2), clearMat, 0, 0.002, 0, 0, 0, 0, { s: [0.06, 0.075, 0.082], noCast: true });
  put(maskG, new THREE.TorusGeometry(1, 0.17, 8, 28), mat('cushion', 0x8fd0dc, 0.5), 0, 0.002, 0, Math.PI / 2, 0, 0, { s: [0.056, 0.075, 0.016], noCast: true });
  cyl(maskG, mat('conn', 0x2d89a8, 0.4, 0.1), 0.012, 0.035, 0, 0.082, 0.003, 0, 0, 0, { noCast: true });
  cyl(maskG, mat('conn2', 0xe6edf0, 0.4), 0.0155, 0.014, 0, 0.104, 0.003, 0, 0, 0, { noCast: true });
  const tubeG = new THREE.Group(); patient.add(tubeG);
  const ettMat = new THREE.MeshStandardMaterial({ color: 0xd8f0f4, transparent: true, opacity: 0.55, roughness: 0.15, depthWrite: false });
  const lmaMat = mat('lma', 0xf0f3ef, 0.35);
  const ettG = new THREE.Group(); tubeG.add(ettG);
  const ettPts = [new V3(0, 0.104, -0.058), new V3(0, 0.124, -0.1), new V3(0, 0.15, -0.155), new V3(0, 0.168, -0.215)];
  const ettCurve = new THREE.CatmullRomCurve3(ettPts);
  put(ettG, new THREE.TubeGeometry(ettCurve, 14, 0.0058, 8), ettMat, 0, 0, 0, 0, 0, 0, { noCast: true });
  cyl(ettG, mat('ettconn', 0x2f6fb3, 0.35), 0.0095, 0.03, 0, 0.171, -0.228, Math.PI / 2 - 0.2, 0, 0, { noCast: true });
  put(ettG, RB(0.044, 0.003, 0.014, 0.001), mat('tape', 0xf1f1ea, 0.8), 0, 0.114, -0.075, 0, 0, 0, { noCast: true });
  put(ettG, RB(0.012, 0.003, 0.05, 0.001), mat('tape', 0xf1f1ea, 0.8), 0.034, 0.11, -0.052, 0, 0, -0.5, { noCast: true });
  put(ettG, RB(0.012, 0.003, 0.05, 0.001), mat('tape', 0xf1f1ea, 0.8), -0.034, 0.11, -0.052, 0, 0, 0.5, { noCast: true });
  put(ettG, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(0.004, 0.11, -0.1), new V3(0.03, 0.12, -0.14), new V3(0.045, 0.125, -0.165)]), 8, 0.0016, 4), mat('pilot', 0xdfe9ea, 0.5), 0, 0, 0, 0, 0, 0, { noCast: true });
  put(ettG, UNIT_SPH, mat('pilotb', 0x2f8fd0, 0.35), 0.048, 0.127, -0.172, 0, 0, 0, { s: [0.007, 0.006, 0.011], noCast: true });
  const lmaG = new THREE.Group(); tubeG.add(lmaG);
  const lmaCurve = new THREE.CatmullRomCurve3([new V3(0, 0.1, -0.06), new V3(0, 0.122, -0.108), new V3(0, 0.15, -0.165), new V3(0, 0.168, -0.225)]);
  put(lmaG, new THREE.TubeGeometry(lmaCurve, 14, 0.0105, 8), lmaMat, 0, 0, 0, 0, 0, 0, { noCast: true });
  put(lmaG, RB(0.03, 0.02, 0.02, 0.006), mat('bite', 0x2a8f6a, 0.5), 0, 0.108, -0.075, 0, 0, 0, { noCast: true });
  cyl(lmaG, mat('lmaconn', 0x3d8f7a, 0.35), 0.0125, 0.03, 0, 0.172, -0.232, Math.PI / 2 - 0.2, 0, 0, { noCast: true });
  put(lmaG, RB(0.04, 0.003, 0.012, 0.001), mat('tape', 0xf1f1ea, 0.8), 0, 0.118, -0.09, 0, 0, 0, { noCast: true });
  // SpO2 probu, kanül ve flaster (sağ el)
  put(armG, RB(0.03, 0.014, 0.022, 0.005), mat('probe', 0x2d3a40, 0.5), 0.945, 0.972, -0.953, 0, 0, 0, { noCast: true });
  const probeLed = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 0.1, 0.05) }));
  probeLed.position.set(0.945, 0.982, -0.953); armG.add(probeLed);
  put(armG, RB(0.03, 0.003, 0.02, 0.001), mat('tape', 0xf1f1ea, 0.8), 0.84, 0.978, -0.958, 0, 0.1, 0, { noCast: true });
  put(armG, RB(0.018, 0.01, 0.014, 0.004), mat('cannula', 0x39a2d6, 0.35), 0.835, 0.986, -0.955, 0, 0.1, 0, { noCast: true });
  put(armG, RB(0.04, 0.012, 0.045, 0.004), mat('wrband', 0xf4f4ef, 0.6), 0.79, 0.97, -0.96, 0, 0, 0, { noCast: true });
  // basınç manşonu (üst kol)
  put(armG, RB(0.13, 0.082, 0.1, 0.03), mat('cuff', 0x3a6f8c, 0.7), 0.34, 0.97, -0.915, 0, 0, 0, { noCast: true });
  put(armG, RB(0.14, 0.012, 0.11, 0.004), matGreenDrape, 0.5, 0.9, -0.92, 0, 0, 0, { noCast: true });

  /* ============ DAMAR YOLU DİREĞİ, POMPALAR ============ */
  const IVP = new V3(0.86, 0, -0.52);
  const ivG = new THREE.Group(); ivG.position.copy(IVP); ST.add(ivG);
  cyl(ivG, matSteel, 0.014, 2.0, 0, 1.0, 0);
  put(ivG, RB(0.5, 0.03, 0.06, 0.012), matSteelDark, 0, 0.03, 0);
  put(ivG, RB(0.06, 0.03, 0.5, 0.012), matSteelDark, 0, 0.03, 0);
  [[0.2, 0.2], [-0.2, 0.2], [0.2, -0.2], [-0.2, -0.2]].forEach((p) => cyl(ivG, mat('wheel', 0x15191c, 0.7), 0.03, 0.03, p[0], 0.02, p[1], Math.PI / 2, 0, 0));
  put(ivG, RB(0.3, 0.02, 0.02, 0.006), matSteel, 0, 2.0, 0);
  put(ivG, RB(0.2, 0.2, 0.12, 0.02), mat('pumpbody', 0xdfe6e5, 0.45), -0.02, 1.18, 0.05);
  put(ivG, RB(0.2, 0.2, 0.12, 0.02), mat('pumpbody', 0xdfe6e5, 0.45), -0.02, 0.94, 0.05);
  blob(IVP.x, IVP.z, 0.7, 0.7, 1);
  const pumpMat1 = new THREE.MeshBasicMaterial({ map: pumpTexture('2.0', 'mL/s'), color: new THREE.Color(1.5, 1.5, 1.5) });
  const pumpMat2 = new THREE.MeshBasicMaterial({ map: pumpTexture('0.08', 'mcg/kg/dk'), color: new THREE.Color(1.5, 1.5, 1.5) });
  const ps1 = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.075), pumpMat1); ps1.position.set(-0.02, 1.2, 0.112); ivG.add(ps1);
  const ps2 = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.075), pumpMat2); ps2.position.set(-0.02, 0.96, 0.112); ivG.add(ps2);
  // serum torbası + damlalık
  const bagLiquid = mat('bagliq', 0xa7d6dc, 0.1, 0, { transparent: true, opacity: 0.5 });
  put(ivG, RB(0.13, 0.22, 0.04, 0.03, 3), bagLiquid, -0.08, 1.77, 0, 0, 0, 0, { noCast: true });
  put(ivG, RB(0.1, 0.06, 0.03, 0.01), mat('bagcap', 0xe8efef, 0.6), -0.08, 1.66, 0, 0, 0, 0, { noCast: true });
  put(ivG, RB(0.1, 0.04, 0.012, 0.004), mat('baglbl', 0x3c8c96, 0.6), -0.08, 1.8, 0.024, 0, 0, 0, { noCast: true });
  const dripG = new THREE.Group(); dripG.position.set(-0.08, 1.52, 0); ivG.add(dripG);
  put(dripG, new THREE.CylinderGeometry(0.022, 0.022, 0.1, 12), clearMat, 0, 0, 0, 0, 0, 0, { noCast: true });
  cyl(dripG, mat('dripcap', 0xe8efef, 0.5), 0.024, 0.014, 0, 0.056, 0, 0, 0, 0, { noCast: true });
  cyl(dripG, mat('dripcap', 0xe8efef, 0.5), 0.024, 0.014, 0, -0.056, 0, 0, 0, 0, { noCast: true });
  const dripLevel = put(dripG, new THREE.CylinderGeometry(0.019, 0.019, 0.025, 12), mat('dripliq', 0xa7d6dc, 0.1, 0, { transparent: true, opacity: 0.6 }), 0, -0.032, 0, 0, 0, 0, { noCast: true });
  const dropMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 1.2, 1.3) });
  const drop = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 8, 6), dropMat); dripG.add(drop);
  // infüzyon hattı: damlalıktan ele
  const ivLine = new THREE.CatmullRomCurve3([
    new V3(IVP.x - 0.08, 1.46, IVP.z), new V3(IVP.x - 0.1, 1.2, IVP.z + 0.03), new V3(IVP.x - 0.12, 0.95, IVP.z - 0.12), new V3(IVP.x - 0.05, 0.9, IVP.z - 0.3),
    new V3(0.9, 0.93, -0.74), new V3(0.88, 0.99, -0.9), new V3(0.84, 0.985, -0.955)
  ]);
  put(ST, new THREE.TubeGeometry(ivLine, 48, 0.0035, 5), clearMat, 0, 0, 0, 0, 0, 0, { noCast: true });

  /* ============ ANESTEZİ CİHAZI ============ */
  const MP = new V3(-1.3, 0, -0.32);
  const machine = new THREE.Group(); machine.position.copy(MP); machine.rotation.y = 0.58; ST.add(machine);
  const matBody = mat('mbody', 0xdde3e1, 0.4, 0.1);
  const matTeal = mat('mteal', 0x2d8d92, 0.4, 0.2);
  const matBlack = mat('mblack', 0x14191c, 0.6, 0.2);
  put(machine, RB(0.64, 0.74, 0.56, 0.03, 3), matBody, 0, 0.47, 0);
  put(machine, RB(0.66, 0.05, 0.58, 0.015), matSteel, 0, 0.865, 0.0);
  put(machine, RB(0.6, 0.1, 0.5, 0.02), matBlack, 0, 0.1, 0);
  [[-0.27, 0.24], [0.27, 0.24], [-0.27, -0.22], [0.27, -0.22]].forEach((p) => cyl(machine, matBlack, 0.045, 0.045, p[0], 0.04, p[1], 0, 0, Math.PI / 2));
  [0.74, 0.55, 0.36].forEach((y, i) => {
    put(machine, RB(0.56, 0.17, 0.02, 0.01), mat('mdrawer', 0xc8d0ce, 0.42, 0.1), 0, y - 0.04 + 0.0, 0.285, 0, 0, 0);
    put(machine, RB(0.22, 0.025, 0.03, 0.01), matSteel, 0, y - 0.01, 0.305);
  });
  put(machine, RB(0.64, 0.025, 0.58, 0.01), matTeal, 0, 0.77, 0.0, 0, 0, 0, { s: [1, 0.6, 1] });
  // kule
  put(machine, RB(0.64, 0.64, 0.17, 0.03, 3), matBody, 0, 1.2, -0.19);
  put(machine, RB(0.62, 0.05, 0.2, 0.02), matTeal, 0, 1.55, -0.19);
  // flowmetre paneli
  put(machine, RB(0.25, 0.3, 0.02, 0.008), mat('fmpanel', 0x0d1b20, 0.4), -0.2, 1.22, -0.1);
  const fmCols = [0xffffff, 0x2f6fc8, 0x9fb3b8];
  const flowBall = [];
  [-0.27, -0.2, -0.13].forEach((x, i) => {
    put(machine, new THREE.CylinderGeometry(0.0115, 0.0115, 0.22, 10), new THREE.MeshStandardMaterial({ color: 0xcfe9ef, transparent: true, opacity: 0.35, roughness: 0.05, depthWrite: false }), x, 1.22, -0.082, 0, 0, 0, { noCast: true });
    cyl(machine, mat('fmcap' + i, fmCols[i], 0.5), 0.0135, 0.016, x, 1.335, -0.082, 0, 0, 0, { noCast: true });
    cyl(machine, mat('fmcap' + i, fmCols[i], 0.5), 0.0135, 0.016, x, 1.105, -0.082, 0, 0, 0, { noCast: true });
    for (let k = 0; k < 9; k++) put(machine, RB(0.012, 0.0015, 0.002, 0.0005), mat('tick', 0xcdd8d8, 0.5), x + 0.017, 1.12 + k * 0.025, -0.088, 0, 0, 0, { noCast: true });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 10, 8), new THREE.MeshStandardMaterial({ color: i === 1 ? 0xf3c64a : 0xe8f2f4, roughness: 0.25, metalness: 0.4 }));
    ball.position.set(x, 1.15, -0.082); machine.add(ball); flowBall.push(ball);
  });
  // ventilatör ekranı (dinamik canvas)
  const ventCv = cvs(320, 190), ventG = ventCv.getContext('2d');
  const ventTex = ctex(ventCv);
  const ventScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.16), new THREE.MeshBasicMaterial({ map: ventTex, color: new THREE.Color(1.35, 1.35, 1.35) }));
  ventScreen.position.set(0.14, 1.22, -0.1); machine.add(ventScreen);
  put(machine, RB(0.31, 0.2, 0.02, 0.012), matBlack, 0.14, 1.22, -0.11);
  // gösterge: basınç manometresi
  const gauge = new THREE.Mesh(new THREE.CircleGeometry(0.04, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 1.0, 0.95) }));
  gauge.position.set(0.14, 1.4, -0.098); machine.add(gauge);
  const gaugeNeedle = put(machine, RB(0.003, 0.034, 0.003, 0.001), mat('needle', 0xb3261e, 0.5), 0.14, 1.4, -0.094, 0, 0, 0.5, { noCast: true });
  // vaporizör
  const VAP_COL = { sevo: 0xe4b92a, des: 0x2f6fc8, iso: 0x8a4fb0 };
  const vapMat = new THREE.MeshStandardMaterial({ color: VAP_COL.sevo, roughness: 0.4, metalness: 0.2 });
  vapMat.userData.noVC = true;
  put(machine, RB(0.14, 0.2, 0.17, 0.025), vapMat, -0.2, 0.99, 0.02);
  put(machine, RB(0.15, 0.03, 0.175, 0.01), matSteelDark, -0.2, 0.895, 0.02);
  const vapDial = new THREE.Group(); vapDial.position.set(-0.2, 1.1, 0.02); machine.add(vapDial);
  cyl(vapDial, mat('vapknob', 0x20272a, 0.5, 0.3), 0.055, 0.04, 0, 0.0, 0, 0, 0, 0);
  put(vapDial, RB(0.014, 0.006, 0.05, 0.002), mat('vapmark', 0xf3f3ee, 0.4), 0, 0.022, 0.0, 0, 0, 0, { noCast: true });
  put(vapDial, RB(0.012, 0.006, 0.02, 0.002), mat('vapmark2', 0xe33b2f, 0.4), 0, 0.023, 0.04, 0, 0, 0, { noCast: true });
  // soda lime kanisteri
  put(machine, new THREE.CylinderGeometry(0.055, 0.055, 0.17, 18), new THREE.MeshStandardMaterial({ color: 0xf3e9ee, roughness: 0.2, transparent: true, opacity: 0.72 }), 0.0, 0.99, 0.02);
  put(machine, new THREE.CylinderGeometry(0.057, 0.057, 0.025, 18), matSteelDark, 0.0, 0.898, 0.02);
  put(machine, new THREE.CylinderGeometry(0.057, 0.057, 0.025, 18), matSteelDark, 0.0, 1.085, 0.02);
  // körük gövdesi
  put(machine, new THREE.CylinderGeometry(0.098, 0.098, 0.34, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0xdff4f8, transparent: true, opacity: 0.22, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false }), 0.21, 1.06, 0.03, 0, 0, 0, { noCast: true });
  put(machine, new THREE.CylinderGeometry(0.105, 0.105, 0.03, 24), matSteelDark, 0.21, 0.895, 0.03);
  put(machine, new THREE.CylinderGeometry(0.105, 0.105, 0.025, 24), matSteelDark, 0.21, 1.24, 0.03);
  // körük (kıvrımlı lathe, y ölçeklenir)
  const bp = [];
  for (let k = 0; k <= 20; k++) bp.push(new THREE.Vector2(0.07 + (k % 2 === 0 ? 0.0 : 0.014), k / 20));
  const bellows = new THREE.Mesh(new THREE.LatheGeometry(bp, 20), new THREE.MeshStandardMaterial({ color: 0xeaeeee, roughness: 0.55, side: THREE.DoubleSide }));
  bellows.position.set(0.21, 0.91, 0.03); bellows.scale.set(1, 0.3, 1); machine.add(bellows);
  const bellowsTop = put(machine, new THREE.CylinderGeometry(0.083, 0.083, 0.014, 20), mat('btop', 0x2b8f95, 0.4, 0.2), 0.21, 1.2, 0.03, 0, 0, 0, { noCast: true });
  // rezervuar torbası (sol kolda)
  put(machine, RB(0.025, 0.025, 0.2, 0.008), matSteelDark, -0.4, 1.0, 0.04, 0, 0.0, 0);
  const bagG = new THREE.Group(); bagG.position.set(-0.4, 0.8, 0.15); machine.add(bagG);
  const bagProf = [[0, -0.14], [0.04, -0.13], [0.075, -0.09], [0.092, -0.02], [0.09, 0.05], [0.07, 0.1], [0.035, 0.135], [0.025, 0.15], [0.03, 0.18], [0.0, 0.18]].map((p) => new THREE.Vector2(p[0], p[1]));
  const bagMesh = new THREE.Mesh(new THREE.LatheGeometry(bagProf, 18), new THREE.MeshStandardMaterial({ color: 0x4b6872, roughness: 0.38, metalness: 0.0 }));
  bagMesh.castShadow = true; bagMesh.position.y = -0.05; bagG.add(bagMesh);
  bagG.position.set(-0.4, 0.95, 0.12);
  // dolgu hortumları (statik, makineden körüğe)
  const hoseMat = new THREE.MeshStandardMaterial({ map: hoseTexture(), color: 0xffffff, roughness: 0.6 });
  hoseMat.map.repeat.set(1, 1);
  function tubeBetween(parent, pts, r, m, seg) {
    const c = new THREE.CatmullRomCurve3(pts);
    return put(parent, new THREE.TubeGeometry(c, seg || 20, r, 8), m, 0, 0, 0, 0, 0, 0, { noCast: true });
  }
  tubeBetween(machine, [new V3(0.055, 0.99, 0.02), new V3(0.1, 1.06, 0.02), new V3(0.17, 1.28, 0.03)], 0.012, mat('mhose', 0xaebdc0, 0.6));
  tubeBetween(machine, [new V3(-0.4, 1.0, 0.1), new V3(-0.3, 0.97, 0.15), new V3(-0.2, 0.92, 0.1)], 0.013, mat('mhose', 0xaebdc0, 0.6));
  // hasta devresi çıkışı
  put(machine, RB(0.06, 0.05, 0.06, 0.012), matSteelDark, 0.06, 0.915, 0.27);
  cyl(machine, mat('ypiece', 0x2f89a4, 0.4), 0.017, 0.04, 0.06, 0.945, 0.29, Math.PI / 2, 0, 0);
  // küçük aksesuarlar: kılavuz telli kutu, sprey
  put(machine, RB(0.1, 0.05, 0.07, 0.01), mat('tape2', 0xe6dfcf, 0.7), -0.1, 0.915 + 0.0, 0.2, 0, 0.3, 0, { noCast: true });
  blob(MP.x, MP.z, 1.1, 1.0, 1);

  /* ============ MONİTÖR ============ */
  const monCanvas = opts.monitorCanvas || (function () { const c = cvs(1280, 720); const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1280, 720); return c; })();
  const monTex = new THREE.CanvasTexture(monCanvas);
  monTex.colorSpace = THREE.SRGBColorSpace; monTex.anisotropy = 4; monTex.generateMipmaps = false; monTex.minFilter = THREE.LinearFilter;
  const monMat = new THREE.MeshBasicMaterial({ map: monTex, color: new THREE.Color(1.25, 1.25, 1.25), toneMapped: true });
  const monitor = new THREE.Group();
  machine.add(monitor);
  monitor.position.set(0.74, 1.4, 0.0); monitor.rotation.y = -0.3;
  put(monitor, RB(0.82, 0.5, 0.07, 0.03, 3), mat('monbezel', 0x161c20, 0.45, 0.3), 0, 0, 0);
  put(monitor, RB(0.7, 0.04, 0.05, 0.015), mat('monbezel', 0x161c20, 0.45, 0.3), 0, -0.275, 0);
  const monScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.4275), monMat);
  monScreen.position.set(0, 0, 0.036); monitor.add(monScreen);
  const alarmLamp = new THREE.Mesh(RB(0.34, 0.022, 0.04, 0.008), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 0.12, 0.12) }));
  alarmLamp.position.set(0, 0.272, 0.0); monitor.add(alarmLamp);
  // kol
  const monArm = new THREE.Group(); machine.add(monArm);
  put(monArm, RB(0.5, 0.045, 0.06, 0.015), matSteelDark, 0.38, 1.28, -0.12);
  cyl(monArm, matSteelDark, 0.02, 0.2, 0.62, 1.28, -0.045, Math.PI / 2, 0, 0);
  put(monArm, RB(0.08, 0.08, 0.14, 0.02), matSteelDark, 0.7, 1.28, -0.0);
  // iz: monitörün altındaki kablo
  tubeBetween(machine, [new V3(0.7, 1.12, -0.04), new V3(0.62, 0.95, 0.1), new V3(0.4, 0.9, 0.28), new V3(0.25, 0.88, 0.1)], 0.006, mat('cable', 0x1c2226, 0.7));
  put(machine, RB(0.1, 0.02, 0.08, 0.006), mat('cable', 0x1c2226, 0.7), 0.7, 1.05, -0.04, 0, 0, 0, { noCast: true });

  /* ============ HASTA DEVRESİ (dinamik hortum) ============ */
  const circuitHolder = new THREE.Group(); DYN.add(circuitHolder);
  const hoseM = new THREE.MeshStandardMaterial({ map: hoseTexture(), color: 0xb8c0c2, roughness: 0.75 });
  hoseM.map.repeat.set(70, 1);
  const filterMesh = put(circuitHolder, RB(0.04, 0.05, 0.04, 0.012), mat('hme', 0xdde9ea, 0.45), 0, 0, 0, 0, 0, 0, { noCast: true });
  let hoseMesh = null, curAirway = '';
  function buildHose(airway) {
    curAirway = airway;
    if (hoseMesh) { hoseMesh.geometry.dispose(); circuitHolder.remove(hoseMesh); hoseMesh = null; }
    machine.updateMatrixWorld(true);
    const a = machine.localToWorld(new V3(0.06, 0.945, 0.31));
    let end, tip;
    patient.updateMatrixWorld(true);
    const PL = (x, y, z) => patient.localToWorld(new V3(x, y, z));
    if (airway === 'mask') { end = PL(0, 0.2, -0.042); tip = PL(0, 0.27, -0.04); }
    else if (airway === 'ett') { end = PL(0, 0.18, -0.245); tip = PL(0, 0.24, -0.27); }
    else if (airway === 'lma') { end = PL(0, 0.18, -0.25); tip = PL(0, 0.24, -0.27); }
    else { end = new V3(-0.2, TT + 0.04, -0.46); tip = new V3(-0.24, TT + 0.05, -0.42); }
    const pts = airway === 'none'
      ? [a, new V3(a.x + 0.25, 0.8, a.z + 0.12), new V3(-0.65, 0.88, -0.1), new V3(-0.36, 0.95, -0.4), end]
      : [a, new V3(a.x + 0.2, 0.84, a.z + 0.1), new V3(-0.62, 0.95, -0.12), new V3(-0.35, 1.1, -0.38), new V3(-0.14, tip.y, tip.z + 0.1), tip];
    const curve = new THREE.CatmullRomCurve3(pts);
    const geo = new THREE.TubeGeometry(curve, 60, 0.0115, 8);
    hoseMesh = new THREE.Mesh(geo, hoseM); hoseMesh.castShadow = true; hoseMesh.receiveShadow = true;
    circuitHolder.add(hoseMesh);
    filterMesh.position.copy(airway === 'none' ? end : tip.clone().lerp(end, 0.55)); filterMesh.position.y = airway === 'none' ? TT + 0.03 : filterMesh.position.y;
    filterMesh.visible = true;
    filterMesh.rotation.set(0, 0, 0);
    if (airway !== 'none') { const d = new V3().subVectors(end, tip); filterMesh.quaternion.setFromUnitVectors(UP, d.normalize()); }
  }
  buildHose('none');

  /* ============ İLAÇ ARABASI ============ */
  const CP = new V3(0.5, 0, -0.1);
  const cart = new THREE.Group(); cart.position.copy(CP); ST.add(cart);
  const CART_TOP = 0.84;
  put(cart, RB(0.68, 0.045, 0.46, 0.015), mat('carttop', 0xcfd7d6, 0.4, 0.3), 0, CART_TOP, 0);
  put(cart, RB(0.66, 0.012, 0.44, 0.004), mat('cartmat', 0x2d6f6a, 0.8), 0, CART_TOP + 0.027, 0, 0, 0, 0, { noCast: true });
  [[0.34, 0], [-0.34, 0]].forEach((p) => put(cart, RB(0.014, 0.03, 0.46, 0.004), matSteel, p[0], CART_TOP + 0.03, 0));
  put(cart, RB(0.68, 0.03, 0.014, 0.004), matSteel, 0, CART_TOP + 0.03, 0.225);
  put(cart, RB(0.68, 0.03, 0.014, 0.004), matSteel, 0, CART_TOP + 0.03, -0.225);
  put(cart, RB(0.62, 0.64, 0.42, 0.02, 3), mat('cartbody', 0xdbe2e0, 0.45, 0.2), 0, 0.5, 0);
  [0.64, 0.5, 0.36].forEach((y) => {
    put(cart, RB(0.56, 0.12, 0.02, 0.008), mat('cartdrawer', 0xc3ccca, 0.45, 0.2), 0, y, 0.215, 0, 0, 0);
    put(cart, RB(0.2, 0.022, 0.03, 0.008), matSteel, 0, y + 0.035, 0.235);
  });
  put(cart, RB(0.62, 0.05, 0.42, 0.015), matBlack, 0, 0.14, 0);
  [[0.27, 0.17], [-0.27, 0.17], [0.27, -0.17], [-0.27, -0.17]].forEach((p) => cyl(cart, matBlack, 0.04, 0.04, p[0], 0.04, p[1], 0, 0, Math.PI / 2));
  put(cart, RB(0.03, 0.02, 0.4, 0.008), matSteel, -0.345, 0.7, 0);
  blob(CP.x, CP.z, 0.95, 0.8, 1);
  // üst tepsi: şırıngalar
  const atlas = labelAtlas();
  const labelMat = new THREE.MeshBasicMaterial({ map: atlas, color: new THREE.Color(0.92, 0.92, 0.92), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const matSyBarrel = new THREE.MeshStandardMaterial({ color: 0xe5f3f6, transparent: true, opacity: 0.5, roughness: 0.08, depthWrite: false });
  const matPlunger = mat('plunger', 0xf2f6f4, 0.4);
  const syG = new THREE.Group(); syG.position.set(0, CART_TOP + 0.035, 0); cart;
  cart.add(syG);
  const sRows = [
    [0, -0.09, 0.0, 0.05], [1, -0.09, 0.0, -0.02], [2, -0.09, 0.0, 0.1],
    [3, 0.2, 0.0, 0.06], [4, 0.2, 0.0, -0.03], [5, 0.2, 0.0, -0.1]
  ];
  // şırıngalar: 5 adet, sağ tarafa sıralı
  const syDef = [[0, -0.12, 0.15], [1, -0.12, 0.092], [2, -0.12, 0.034], [3, -0.12, -0.024], [4, -0.12, -0.082]];
  syDef.forEach((s, i) => {
    const ang = (i - 2) * 0.05;
    const g = new THREE.Group(); g.position.set(s[1], 0.02, s[2]); g.rotation.y = ang; g.scale.setScalar(1.3); syG.add(g);
    cyl(g, matSyBarrel, 0.0165, 0.17, 0, 0, 0, 0, 0, Math.PI / 2, { noCast: true });
    cyl(g, matPlunger, 0.005, 0.07, 0.115, 0, 0, 0, 0, Math.PI / 2, { noCast: true });
    cyl(g, matPlunger, 0.017, 0.005, 0.15, 0, 0, 0, 0, Math.PI / 2, { noCast: true });
    cyl(g, matPlunger, 0.017, 0.005, -0.085, 0, 0, 0, 0, Math.PI / 2, { noCast: true });
    cyl(g, mat('plunger', 0xf2f6f4, 0.4), 0.007, 0.02, -0.105, 0, 0, 0, 0, Math.PI / 2, { noCast: true });
    const lm = new THREE.Mesh(labelGeom(0.085, 0.028, s[0]), labelMat); lm.position.set(-0.005, 0.0172, 0); lm.userData.keep = false; g.add(lm);
  });
  // ampuller (tepsi içinde, sol taraf)
  put(syG, RB(0.22, 0.014, 0.17, 0.006), mat('ampTray', 0x24464a, 0.7), 0.2, 0.0, 0.0, 0, 0, 0, { noCast: true });
  const ampLathe = new THREE.LatheGeometry([[0, 0], [0.011, 0], [0.012, 0.005], [0.012, 0.045], [0.0075, 0.058], [0.004, 0.066], [0.004, 0.072], [0.0, 0.072]].map((p) => new THREE.Vector2(p[0], p[1])), 12);
  const ampMat = new THREE.MeshStandardMaterial({ color: 0xe9f1f2, transparent: true, opacity: 0.55, roughness: 0.05, depthWrite: false });
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group(); g.position.set(0.11 + (i % 3) * 0.065, 0.02, -0.04 + Math.floor(i / 3) * 0.075); g.rotation.set(-Math.PI / 2 * 0.0, 0, Math.PI / 2 * 0); syG.add(g);
    const a = new THREE.Mesh(ampLathe, ampMat); a.rotation.z = -Math.PI / 2; a.rotation.y = 0; a.position.y = 0.012; g.add(a);
    const lg = labelGeom(0.034, 0.02, 6 + (i % 6)); const lmm = new THREE.Mesh(lg, labelMat); lmm.position.set(0.026, 0.0235, 0); g.add(lmm);
  }
  // diğer: küçük kutu, flaster, laringoskop
  put(syG, RB(0.07, 0.03, 0.05, 0.008), mat('pack', 0xe9e5d7, 0.7), -0.285, 0.012, 0.16, 0, 0.25, 0, { noCast: true });
  const lary = new THREE.Group(); lary.position.set(-0.2, 0.012, -0.17); lary.rotation.y = 0.1; syG.add(lary);
  cyl(lary, mat('lhandle', 0x9aa6ab, 0.3, 0.8), 0.014, 0.12, 0, 0, 0, 0, 0, Math.PI / 2, { noCast: true });
  put(lary, RB(0.13, 0.014, 0.008, 0.003), matSteel, 0.11, 0.0, 0, 0, 0, 0.08, { noCast: true });
  // böbrek tabağı
  const kidney = put(cart, new THREE.SphereGeometry(1, 16, 8, 0, TAU, 0, Math.PI / 2), matSteel, 0.1, CART_TOP + 0.03, -0.15, Math.PI, 0.2, 0, { s: [0.075, 0.025, 0.035], noCast: true });
  kidney.position.y = CART_TOP + 0.052;
  // sivri atık kutusu
  put(cart, RB(0.09, 0.12, 0.07, 0.01), mat('sharps', 0xc8372d, 0.5), 0.27, CART_TOP + 0.09, -0.15, 0, 0.2, 0, {});
  put(cart, RB(0.095, 0.02, 0.075, 0.008), mat('sharpslid', 0xf2c230, 0.5), 0.27, CART_TOP + 0.155, -0.15, 0, 0.2, 0, { noCast: true });
  // asılı fişek: üç musluk serum? atlandı

  /* ============ DESTEK TEPSİSİ / MAYO ============ */
  const mayo = new THREE.Group(); mayo.position.set(0.05, 0, -2.55); ST.add(mayo);
  cyl(mayo, matSteel, 0.012, 0.95, 0, 0.5, 0);
  put(mayo, RB(0.5, 0.025, 0.5, 0.01), matSteelDark, 0, 0.02, 0);
  put(mayo, RB(0.45, 0.02, 0.35, 0.01), matSteel, 0, 1.0, 0);
  put(mayo, RB(0.4, 0.005, 0.3, 0.004), mat('sterile', 0x3a8f84, 0.9), 0, 1.016, 0, 0, 0, 0, { noCast: true });
  for (let i = 0; i < 6; i++) put(mayo, RB(0.012, 0.008, 0.14 + (i % 3) * 0.02, 0.003), matSteel, -0.15 + i * 0.058, 1.026, -0.02, 0, (i - 3) * 0.05, 0, { noCast: true });
  put(mayo, RB(0.06, 0.02, 0.06, 0.006), matGauze, 0.15, 1.03, 0.09, 0, 0.4, 0, { noCast: true });
  blob(0.05, -2.55, 0.7, 0.7, 1);
  // arka yan masa
  const sideT = new THREE.Group(); sideT.position.set(-1.15, 0, -2.95); ST.add(sideT);
  put(sideT, RB(0.9, 0.04, 0.55, 0.012), matSteel, 0, 0.88, 0);
  put(sideT, RB(0.84, 0.02, 0.5, 0.01), mat('sterile', 0x3a8f84, 0.9), 0, 0.91, 0, 0, 0, 0, { noCast: true });
  [[-0.4, -0.22], [0.4, -0.22], [-0.4, 0.22], [0.4, 0.22]].forEach((p) => cyl(sideT, matSteel, 0.014, 0.88, p[0], 0.44, p[1]));
  for (let i = 0; i < 5; i++) put(sideT, RB(0.1, 0.02, 0.07, 0.006), i % 2 ? matSteel : matGauze, -0.28 + i * 0.14, 0.935, 0.0, 0, 0.2 * i, 0, { noCast: true });
  blob(-1.15, -2.95, 1.1, 0.8, 1);

  /* ============ AMELİYAT LAMBASI ============ */
  const lampG = new THREE.Group(); lampG.position.copy(LAMP); ST.add(lampG);
  const lampMat = mat('lamp', 0xd6dcdc, 0.35, 0.5);
  cyl(lampG, matSteelDark, 0.03, 0.7, 0, 0.5, 0.0);
  put(lampG, RB(0.9, 0.04, 0.05, 0.015), matSteelDark, 0.45, 0.8, 0.0, 0, 0, 0.0, {});
  put(lampG, new THREE.CylinderGeometry(0.38, 0.4, 0.07, 36), lampMat, 0, 0.0, 0);
  put(lampG, new THREE.TorusGeometry(0.4, 0.025, 8, 36), mat('lamprim', 0x37454a, 0.4, 0.6), 0, -0.0, 0, Math.PI / 2, 0, 0, { noCast: true });
  put(lampG, new THREE.CylinderGeometry(0.075, 0.075, 0.1, 14), matSteel, 0, 0.07, 0);
  const lampLeds = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.0, 1.35) });
  const ledGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.01, 8);
  for (let ring = 0; ring < 3; ring++) {
    const n = 8 + ring * 6, rr = 0.1 + ring * 0.1;
    for (let k = 0; k < n; k++) {
      const a = k / n * TAU + ring * 0.2;
      const led = new THREE.Mesh(ledGeo, lampLeds); led.position.set(Math.cos(a) * rr, -0.039, Math.sin(a) * rr); led.userData.keep = false; lampG.add(led);
    }
  }
  // handle
  put(lampG, new THREE.CylinderGeometry(0.02, 0.02, 0.16, 8), matSteel, 0, -0.1, 0, 0, 0, 0, { noCast: true });
  put(lampG, UNIT_SPH, mat('handle', 0x4aa3b0, 0.4, 0.2), 0, -0.19, 0, 0, 0, 0, { s: 0.035, noCast: true });

  /* ============ ASPİRATÖR KAVANOZU ============ */
  const SP = new V3(0.66, 0, -1.28);
  const suction = new THREE.Group(); suction.position.copy(SP); ST.add(suction);
  put(suction, RB(0.36, 0.05, 0.36, 0.015), matSteelDark, 0, 0.1, 0);
  cyl(suction, matSteelDark, 0.016, 0.1, 0, 0.05, 0);
  [[0.15, 0.15], [-0.15, 0.15], [0.15, -0.15], [-0.15, -0.15]].forEach((p) => cyl(suction, matBlack, 0.03, 0.03, p[0], 0.03, p[1], 0, 0, Math.PI / 2));
  const CAN_H = 0.42, CAN_R = 0.11;
  put(suction, new THREE.CylinderGeometry(CAN_R, CAN_R, CAN_H, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0xd7eef2, transparent: true, opacity: 0.22, roughness: 0.04, side: THREE.DoubleSide, depthWrite: false }), 0, 0.125 + CAN_H / 2, 0, 0, 0, 0, { noCast: true });
  put(suction, new THREE.CylinderGeometry(CAN_R + 0.002, CAN_R + 0.002, CAN_H, 24, 1, true), new THREE.MeshBasicMaterial({ map: canisterTexture(), transparent: true, depthWrite: false, side: THREE.DoubleSide, color: new THREE.Color(1.0, 1.0, 1.0) }), 0, 0.125 + CAN_H / 2, 0, 0, -0.5, 0, { noCast: true });
  put(suction, new THREE.CylinderGeometry(CAN_R + 0.008, CAN_R + 0.008, 0.035, 24), mat('canlid', 0x2f8d94, 0.4, 0.2), 0, 0.125 + CAN_H + 0.015, 0);
  put(suction, new THREE.CylinderGeometry(CAN_R + 0.008, CAN_R + 0.008, 0.02, 24), mat('canlid', 0x2f8d94, 0.4, 0.2), 0, 0.115, 0);
  cyl(suction, mat('canport', 0xf0f3f2, 0.4), 0.014, 0.04, 0.05, 0.125 + CAN_H + 0.05, 0.02);
  cyl(suction, mat('canport', 0xf0f3f2, 0.4), 0.014, 0.04, -0.05, 0.125 + CAN_H + 0.05, -0.02);
  const bloodMat = new THREE.MeshStandardMaterial({ color: 0x7a0e17, roughness: 0.18, metalness: 0.05, emissive: 0x1f0306, transparent: true, opacity: 0.94 });
  const bloodFill = new THREE.Mesh(new THREE.CylinderGeometry(CAN_R - 0.004, CAN_R - 0.004, 1, 24), bloodMat);
  bloodFill.position.set(0, 0.13, 0); bloodFill.scale.y = 0.001; suction.add(bloodFill);
  // aspiratör hortumu: kavanozdan sahaya
  const suctionHose = new THREE.CatmullRomCurve3([
    new V3(SP.x + 0.05, 0.125 + CAN_H + 0.07, SP.z + 0.02), new V3(SP.x + 0.12, 0.95, SP.z + 0.02), new V3(0.46, 0.93, -1.45), new V3(0.3, 0.95, -1.55), new V3(0.12, 1.02, -1.58)
  ]);
  put(ST, new THREE.TubeGeometry(suctionHose, 36, 0.0085, 8), new THREE.MeshStandardMaterial({ color: 0xe6c6c6, transparent: true, opacity: 0.6, roughness: 0.2, depthWrite: false }), 0, 0, 0, 0, 0, 0, { noCast: true });
  put(ST, RB(0.014, 0.014, 0.18, 0.005), matSteel, 0.06, 1.035, -1.585, 0.0, 0.15, 0.2, { noCast: true });
  blob(SP.x, SP.z, 0.6, 0.6, 1);

  /* ============ EVRAK MASASI ============ */
  const DP = new V3(1.5, 0, -0.18);
  const desk = new THREE.Group(); desk.position.copy(DP); ST.add(desk);
  const DESK_TOP = 0.8;
  put(desk, RB(1.0, 0.05, 0.6, 0.015), mat('desktop', 0x5d554b, 0.55), 0, DESK_TOP, 0);
  [[-0.46, -0.26], [0.46, -0.26], [-0.46, 0.26], [0.46, 0.26]].forEach((p) => put(desk, RB(0.04, DESK_TOP, 0.04, 0.008), matSteelDark, p[0], DESK_TOP / 2, p[1]));
  put(desk, RB(0.92, 0.05, 0.02, 0.006), matSteelDark, 0, 0.55, -0.27);
  put(desk, RB(0.38, 0.28, 0.5, 0.012), mat('deskdrw', 0x3d5d63, 0.55), 0.28, 0.6, 0.0);
  blob(DP.x, DP.z, 1.4, 0.95, 1);
  // klasör
  const folderTex = folderTexture();
  const folder = put(desk, RB(0.3, 0.012, 0.22, 0.004), mat('folder', 0xd0bd8f, 0.8), -0.28, DESK_TOP + 0.03, -0.02, 0, 0.08, 0);
  const folderTop = new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.21), new THREE.MeshStandardMaterial({ map: folderTex, color: 0xbbbbbb, roughness: 0.85 }));
  folderTop.rotation.x = -Math.PI / 2; folderTop.rotation.z = 0.0; folderTop.position.set(0, 0.0072, 0); folderTop.receiveShadow = true; folder.add(folderTop);
  // laboratuvar çıktısı (ince, bir kenar kıvrık)
  const labPaper = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.26), new THREE.MeshStandardMaterial({ map: labTexture(), color: 0xaaaaaa, roughness: 0.9, side: THREE.DoubleSide }));
  labPaper.rotation.x = -Math.PI / 2; labPaper.rotation.z = 0.15; labPaper.position.set(-0.05, DESK_TOP + 0.0275, 0.1); labPaper.receiveShadow = true; desk.add(labPaper);
  // telefon
  const phone = new THREE.Group(); phone.position.set(0.1, DESK_TOP + 0.03, 0.12); phone.rotation.y = -0.45; desk.add(phone);
  put(phone, RB(0.075, 0.009, 0.152, 0.01, 3), mat('phone', 0x1b2025, 0.3, 0.7), 0, 0, 0);
  const phoneScr = new THREE.Mesh(new THREE.PlaneGeometry(0.067, 0.14), new THREE.MeshBasicMaterial({ map: phoneTexture(), color: new THREE.Color(1.3, 1.3, 1.3) }));
  phoneScr.rotation.x = -Math.PI / 2; phoneScr.position.y = 0.0048; phone.add(phoneScr);
  // çay bardağı (ince belli)
  const tea = new THREE.Group(); tea.position.set(0.22, DESK_TOP + 0.025, -0.1); tea.scale.set(1.15, 1.5, 1.15); desk.add(tea);
  put(tea, new THREE.CylinderGeometry(0.052, 0.045, 0.011, 28), mat('saucer', 0xf1ece1, 0.25), 0, 0.0055, 0, 0, 0, 0, {});
  put(tea, new THREE.TorusGeometry(0.0495, 0.0018, 6, 28), mat('gold', 0xc9a24c, 0.3, 0.7), 0, 0.011, 0, Math.PI / 2, 0, 0, { noCast: true });
  const gp = [[0.0, 0], [0.018, 0], [0.0195, 0.004], [0.021, 0.014], [0.0255, 0.03], [0.0325, 0.046], [0.0355, 0.06], [0.0375, 0.072], [0.0395, 0.082]];
  const glassGeo = new THREE.LatheGeometry(gp.map((p) => new THREE.Vector2(p[0], p[1])), 24);
  put(tea, glassGeo, new THREE.MeshStandardMaterial({ color: 0xe6f2f4, transparent: true, opacity: 0.3, roughness: 0.04, metalness: 0.0, side: THREE.DoubleSide, depthWrite: false }), 0, 0.011, 0, 0, 0, 0, { noCast: true });
  const teaLiq = new THREE.LatheGeometry([[0, 0.004], [0.0185, 0.004], [0.021, 0.014], [0.0252, 0.03], [0.032, 0.046], [0.0348, 0.06], [0.0365, 0.068], [0, 0.068]].map((p) => new THREE.Vector2(p[0], p[1])), 24);
  put(tea, teaLiq, new THREE.MeshStandardMaterial({ color: 0xb2410f, emissive: 0x6a1d06, emissiveIntensity: 0.9, roughness: 0.1, transparent: true, opacity: 0.92 }), 0, 0.011, 0, 0, 0, 0, { noCast: true });
  cyl(tea, matSteel, 0.0016, 0.1, 0.045, 0.035, 0.03, 0, 0, 0.25 + Math.PI / 2 * 0.0, { noCast: true }).rotation.set(0.9, 0, 1.4);
  put(tea, RB(0.012, 0.012, 0.012, 0.002), mat('sugar', 0xf6f3ec, 0.7), -0.02, 0.017, 0.06, 0, 0.5, 0, { noCast: true });
  put(tea, RB(0.012, 0.012, 0.012, 0.002), mat('sugar', 0xf6f3ec, 0.7), -0.034, 0.017, 0.065, 0, 0.2, 0, { noCast: true });
  // buhar
  const steamTex = softSprite();
  const steamMats = [];
  const steams = [];
  for (let i = 0; i < 5; i++) {
    const sm = new THREE.MeshBasicMaterial({ map: steamTex, transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(0.7, 0.62, 0.55), fog: false });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.05), sm);
    s.userData.ph = i / 5; tea.add(s); steams.push(s); steamMats.push(sm);
  }
  // masa lambası
  put(desk, new THREE.CylinderGeometry(0.06, 0.07, 0.015, 18), matSteelDark, -0.4, DESK_TOP + 0.03, -0.22);
  tubeBetween(desk, [new V3(-0.4, DESK_TOP + 0.03, -0.22), new V3(-0.4, DESK_TOP + 0.22, -0.22), new V3(-0.32, DESK_TOP + 0.4, -0.2), new V3(-0.2, DESK_TOP + 0.42, -0.18)], 0.006, matSteelDark);
  put(desk, new THREE.ConeGeometry(0.06, 0.07, 14, 1, true), new THREE.MeshStandardMaterial({ color: 0x3a8f84, roughness: 0.4, side: THREE.DoubleSide }), -0.18, DESK_TOP + 0.405, -0.18, 0, 0, 0.5, {});
  const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.7, 1.0) }));
  lampBulb.position.set(-0.19, DESK_TOP + 0.385, -0.185); desk.add(lampBulb);
  deskLight.position.set(DP.x - 0.2, DESK_TOP + 0.35, DP.z - 0.12);
  // masa üzeri: kalem, steto
  put(desk, new THREE.CapsuleGeometry(0.004, 0.13, 3, 6), mat('pen', 0x2f4aa8, 0.4), -0.1, DESK_TOP + 0.03, -0.21, Math.PI / 2, 0, 0.5, { noCast: true });
  put(desk, new THREE.TorusGeometry(0.04, 0.006, 6, 20), mat('steto', 0x1d2a2e, 0.5, 0.3), 0.38, DESK_TOP + 0.03, 0.15, Math.PI / 2, 0, 0, { noCast: true });


  /* ============ TOZ PARÇACIKLARI ============ */
  const NDUST = 140;
  const dustPos = new Float32Array(NDUST * 3), dustSeed = new Float32Array(NDUST * 4);
  const rd = rngf(5);
  for (let i = 0; i < NDUST; i++) { for (let k = 0; k < 4; k++) dustSeed[i * 4 + k] = rd(); }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: softSprite(), color: new THREE.Color(1.0, 0.82, 0.55), size: 0.022, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
  dust.frustumCulled = false; scene.add(dust);

  /* ============ BİRLEŞTİR ============ */
  // sahne meşh'lerinden "keep" olmayanları statik grupta birleştir.
  [bellows, bellowsTop, ventScreen, gauge, gaugeNeedle, alarmLamp, bagG, vapDial, drop, dripLevel, monScreen, ps1, ps2].concat(flowBall, steams).forEach((o) => { o.traverse((m) => { if (m.isMesh) m.userData.keep = true; }); });
  [maskG, tubeG, probeLed, phone].forEach((o) => { o.traverse((m) => { if (m.isMesh) m.userData.keep = true; }); });
  bake(patient); bake(armG);
  bake(TS); bake(ST);
  ST.traverse((o) => { if (o.isMesh) { o.matrixAutoUpdate = o.userData.baked ? false : o.matrixAutoUpdate; } });

  /* ============ TIKLAMA HACİMLERİ & VURGU ============ */
  const worldOf = (obj, v) => obj.localToWorld(v.clone());
  scene.updateMatrixWorld(true);
  const monW = worldOf(monitor, new V3(0, 0, 0));
  const monDir = new V3(0, 0, 1).transformDirection(monitor.matrixWorld).normalize();

  /* ============ İNSANLAR (gfx/people.js) ============ */
  const crewState = { cprPh: 0, chestY: 1.1 };
  const FIELDW = FIELD.clone(), PHW = PH.clone();
  const BAG_COLS = { k: '#bfe6ee', sf: '#c8e6ee', es: '#7a0d16', tdp: '#d9c36a', plt: '#efe29a' };
  let dropFast = false, dripCol = null;
  const DESK_Y0 = 0.83;
  const crew = createCrew({
    DYN: DYN, camera: camera,
    anchors: {
      field: FIELDW, chest: new V3(0, 1.1, -1.05), patientHead: PHW, monitor: monW.clone(), mayo: new V3(0.05, 1.03, -2.55),
      machineTop: machine.localToWorld(new V3(0.12, 0.9, 0.12)), cart: new V3(CP.x, CART_TOP, CP.z), knob: vapDial.getWorldPosition(new V3()).add(new V3(0, 0.03, 0.05)),
      board: new V3(2.35, 1.5, RZ0), armPort: new V3(0.84, 0.97, -0.955)
    }
  });
  const people = crew.people;
  // hareketli temas gölgeleri (tek instanced çizim)
  const blobInst = new THREE.InstancedMesh((function () { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; })(), matBlob, 8);
  blobInst.frustumCulled = false; blobInst.count = 6; DYN.add(blobInst);
  const _bm = new THREE.Matrix4(), _bq = new THREE.Quaternion(), _bp = new V3(), _bs = new V3(0.8, 1, 0.8);
  const blobKeys = ['cerrah', 'asistan', 'scrub', 'tekniker', 'sevgi', 'elif'];

  /* ============ KALICI DURUM PROPS (yalnızca view'dan türetilir) + act() ============ */
  const circuitElbow = new V3(0, 1.1, -0.5);
  const lastingMats = {
    tubeClear: new THREE.MeshStandardMaterial({ color: 0xe6c6c6, transparent: true, opacity: 0.55, roughness: 0.2, depthWrite: false }),
    white: mat('l_white', 0xf1f1ea, 0.7), steel: matSteel
  };
  // --- serum / kan torbaları (direkte iki yuva) ---
  const bagSlots = [0.065, 0.175].map((dx, i) => {
    const g = new THREE.Group(); g.visible = false; g.position.set(IVP.x + dx, 1.8, IVP.z); DYN.add(g);
    const outer = new THREE.Mesh(RB(0.1, 0.22, 0.034, 0.03, 3), new THREE.MeshStandardMaterial({ color: 0xcfe8ee, transparent: true, opacity: 0.34, roughness: 0.1, depthWrite: false })); g.add(outer);
    const liq = new THREE.Mesh(RB(0.088, 1, 0.024, 0.02, 2), new THREE.MeshStandardMaterial({ color: 0xbfe6ee, roughness: 0.25 })); liq.geometry.translate(0, 0.5, 0); g.add(liq);
    const cuff = new THREE.Mesh(RB(0.112, 0.16, 0.05, 0.02, 2), mat('pcuff', 0x3a6f8c, 0.7)); cuff.position.y = -0.02; g.add(cuff);
    const hang = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.06, 6), matSteel); hang.position.y = 0.14; g.add(hang);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(IVP.x + dx, 1.69, IVP.z), new V3(IVP.x + dx - 0.04, 1.62, IVP.z + 0.01), new V3(IVP.x - 0.08, 1.58, IVP.z)]), 12, 0.0032, 5), lastingMats.tubeClear); tube.visible = false; DYN.add(tube);
    return { g, outer, liq, cuff, tube, kind: '', frac: 0, shown: 0 };
  });
  // --- pompalar ---
  const pumpCv = [pumpMat1.map.image, pumpMat2.map.image], pumpMats = [pumpMat1, pumpMat2], pumpLast = ['', ''], pumpFlashT = [0, 0];
  const pumpLeds = [0, 1].map((i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.005, 6, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.0, 0.1, 0.02) })); m.position.set(0.062, i ? 0.995 : 1.235, 0.113); ivG.add(m); m.userData.pl = i; return m; });
  function drawPump(i, rate, label) {
    const key = rate.toFixed(3) + label; if (pumpLast[i] === key) return; pumpLast[i] = key;
    const g = pumpCv[i].getContext('2d'); g.fillStyle = rate > 0 ? '#06241a' : '#04100c'; g.fillRect(0, 0, 128, 64);
    g.textAlign = 'center';
    if (rate > 0) { g.fillStyle = '#7dffb0'; g.font = '700 28px ' + FONT; g.fillText(rate < 1 ? rate.toFixed(2) : rate.toFixed(1), 64, 33); g.font = '500 13px ' + FONT; g.fillStyle = '#4ec98a'; g.fillText(label, 64, 54); }
    else { g.fillStyle = '#2a5a48'; g.font = '600 18px ' + FONT; g.fillText('HAZIR', 64, 38); }
    pumpMats[i].map.needsUpdate = true;
  }
  // --- BIS, arter, idrar torbası, OG, ısıtıcılar ---
  const bisStrip = new THREE.Group(); bisStrip.visible = false; patient.add(bisStrip);
  { const sm = mat('bis', 0xf2f2ee, 0.6); const a = new THREE.Mesh(RB(0.075, 0.016, 0.004, 0.002), sm); a.position.set(0, 0.093, 0.062); a.rotation.x = -0.1; bisStrip.add(a);
    [-0.025, 0, 0.025].forEach((x) => { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.003, 10), mat('bisd', 0x3c8cd6, 0.5)); d.position.set(x, 0.0955, 0.062); d.rotation.x = Math.PI / 2 - 0.1; bisStrip.add(d); }); }
  const bisCable = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(0, 1.12, -0.52), new V3(-0.25, 1.04, -0.45), new V3(-0.55, 0.95, -0.33), new V3(-0.8, 0.9, -0.3)]), 16, 0.0025, 5), mat('bisc', 0x2a3036, 0.6)); bisCable.visible = false; DYN.add(bisCable);
  const artLine = new THREE.Group(); artLine.visible = false; DYN.add(artLine);
  { const t = new THREE.Mesh(RB(0.04, 0.055, 0.026, 0.008), mat('xdc', 0xeef2f2, 0.5)); t.position.set(IVP.x - 0.03, 1.02, IVP.z + 0.06); artLine.add(t);
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), mat('xdcd', 0x2f8fd0, 0.4)); d.position.set(IVP.x - 0.03, 1.055, IVP.z + 0.075); artLine.add(d);
    const c = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(IVP.x - 0.03, 1.0, IVP.z + 0.06), new V3(0.95, 0.96, -0.72), new V3(0.88, 0.97, -0.9), new V3(0.8, 0.985, -0.99)]), 20, 0.0032, 5), new THREE.MeshStandardMaterial({ color: 0xdb7f7a, transparent: true, opacity: 0.7, roughness: 0.2, depthWrite: false })); artLine.add(c);
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.07, 10), mat('roll', 0xe8e4d8, 0.8)); roll.rotation.x = Math.PI / 2; roll.position.set(0.8, 0.945, -0.96); artLine.add(roll); }
  const urine = new THREE.Group(); urine.visible = false; DYN.add(urine);
  const urLiq = new THREE.Mesh(RB(0.08, 1, 0.014, 0.01, 2), new THREE.MeshStandardMaterial({ color: 0xd9b232, roughness: 0.2, emissive: 0x3a2a04 })); urLiq.geometry.translate(0, 0.5, 0);
  { const o = new THREE.Mesh(RB(0.1, 0.17, 0.03, 0.02, 2), new THREE.MeshStandardMaterial({ color: 0xcfe8ee, transparent: true, opacity: 0.38, roughness: 0.1, depthWrite: false })); o.position.set(0.37, 0.62, -1.9); urine.add(o);
    urLiq.position.set(0.37, 0.545, -1.9); urine.add(urLiq);
    const t = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(0.05, 0.9, -1.78), new V3(0.22, 0.78, -1.82), new V3(0.34, 0.72, -1.9), new V3(0.37, 0.705, -1.9)]), 16, 0.004, 5), lastingMats.tubeClear); urine.add(t); }
  const ogTube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(0.013, 0.106, -0.062), new V3(0.022, 0.135, -0.1), new V3(0.03, 0.16, -0.16), new V3(0.04, 0.185, -0.23)]), 14, 0.0032, 5), mat('og', 0xd8c25a, 0.4)); ogTube.visible = false; patient.add(ogTube);
  // sıcak hava örtüsü + cihaz
  const BLG = new THREE.PlaneGeometry(0.52, 0.62, 8, 10); BLG.rotateX(-Math.PI / 2);
  const blP = BLG.attributes.position, blBase = new Float32Array(blP.count);
  for (let i = 0; i < blP.count; i++) blBase[i] = blP.getZ(i);
  const blanket = new THREE.Mesh(BLG, new THREE.MeshStandardMaterial({ color: 0x7cc2e6, emissive: 0x0b2a38, roughness: 0.75, transparent: true, opacity: 0.94, side: THREE.DoubleSide })); blanket.visible = false; blanket.position.set(0, 1.14, -1.0); blanket.castShadow = true; TILT.add(blanket);
  const warmUnit = new THREE.Group(); warmUnit.visible = false; DYN.add(warmUnit);
  { const b = new THREE.Mesh(RB(0.26, 0.3, 0.24, 0.02), mat('wu', 0xdfe6e5, 0.45)); b.position.set(0.62, 0.42, -0.55); warmUnit.add(b);
    const d = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.005), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 0.8, 0.2) })); d.position.set(0.62, 0.5, -0.428); warmUnit.add(d);
    const h = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(0.56, 0.5, -0.55), new V3(0.45, 0.62, -0.62), new V3(0.34, 0.95, -0.82), new V3(0.24, 1.12, -0.95)]), 20, 0.022, 8), mat('whose', 0x9aa8ac, 0.7)); warmUnit.add(h); }
  const fluidWarm = new THREE.Group(); fluidWarm.visible = false; DYN.add(fluidWarm);
  { const b = new THREE.Mesh(RB(0.09, 0.12, 0.07, 0.01), mat('fw', 0xdfe6e5, 0.45)); b.position.set(IVP.x + 0.07, 1.36, IVP.z + 0.04); fluidWarm.add(b);
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.007, 6, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 0.9, 0.2) })); l.position.set(IVP.x + 0.07, 1.4, IVP.z + 0.077); fluidWarm.add(l); }
  const ventLed = new THREE.Mesh(new THREE.SphereGeometry(0.0075, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.02, 0.05, 0.03) })); ventLed.position.set(0.29, 1.33, -0.1); machine.add(ventLed);
  const sBag = new THREE.Group(); sBag.visible = false; DYN.add(sBag);
  { const o = new THREE.Mesh(RB(0.1, 0.07, 0.01, 0.006), new THREE.MeshStandardMaterial({ color: 0xe9f3f5, transparent: true, opacity: 0.5, roughness: 0.1, depthWrite: false })); sBag.add(o);
    [[-0.03, 0x7b4fc0], [0, 0xd6453d], [0.03, 0xe0b131]].forEach((t) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.05, 8), mat('st' + t[1], t[1], 0.4)); c.position.set(t[0], 0, 0.002); sBag.add(c); }); }
  const phoneT = { t: 9, dur: 2.4 };
  let vapS = 0, vapKick = 0, ventFlash = 0, hoseTilt = 0, tiltSettle = 0;
  const flashLight = new THREE.PointLight(0xdfeaff, 0, 6, 2); flashLight.position.set(0, 1.5, -1.0); scene.add(flashLight);
  const pulseCurve = ivLine;
  function pulseAlong(col, k, dur) {
    pulse_.visible = true; const p = pulseCurve.getPoint(clamp(0.88 + k * 0.12, 0, 1)); pulse_.position.copy(p);
    pulse_.material.color.copy(col); pulse_.material.opacity = Math.sin(clamp(k, 0, 1) * Math.PI) * 0.9; pulse_.children[0].material.color.copy(col); pulse_.children[0].material.opacity = pulse_.material.opacity * 0.4;
    clearTimeout(pulse_._to); pulse_._to = setTimeout(() => { pulse_.visible = false; }, 250);
  }
  let pulse_ = null;
  const acts = createActs({
    DYN: DYN, camera: camera, crew: crew, A: crew.A || null, cartTop: new V3(CP.x, CART_TOP + 0.03, CP.z), kidney: new V3(CP.x + 0.1, CART_TOP + 0.07, CP.z - 0.15),
    pumpPos: [ivG.localToWorld(new V3(-0.02, 1.2, 0.14)), ivG.localToWorld(new V3(-0.02, 0.96, 0.14))], pumpFlash: (i, s) => { pumpFlashT[i] = s; },
    bagPos: new V3(IVP.x + 0.1, 1.8, IVP.z), bagPos2: machine.localToWorld(new V3(-0.4, 0.95, 0.12)), PH: PHW, patient: patient, chestY: () => crewState.chestY, softTex: steamTex,
    circuitElbow: circuitElbow, FIELD: FIELDW, monW: monW, pulseAlong: pulseAlong, ventLight: (s) => { ventFlash = s; }, vapClick: () => { vapKick = 1; },
    airDelay: (s) => { awDelay = s; }, sampleBag: (id) => { sampleBagGo(id); }, phoneLift: (s) => { phoneT.t = 0; phoneT.dur = s; }, lasting: null
  });
  pulse_ = acts.pulse;
  function sampleBagGo(id) { sampleT.t = 0; const s = people.sevgi; s.wp = 3; s.path = [new V3(-2.85, 0, -2.6)]; s.pathI = 0; s.wait = 0; }
  const sampleT = { t: 99 };

  function updateLasting(dt, v) {
    // masa eğimi
    const tgt = v.poz === 'basYukari' ? -0.26 : v.poz === 'trendelenburg' ? 0.16 : 0;
    const prevA = tiltA;
    tiltA += (tgt - tiltA) * (1 - Math.exp(-dt * 2.0));
    tiltM.makeTranslation(0, TT, -1.3).multiply(new THREE.Matrix4().makeRotationX(tiltA)).multiply(new THREE.Matrix4().makeTranslation(0, -TT, 1.3));
    TILT.matrix.copy(tiltM); TILT.updateMatrixWorld(true);
    FIELDW.copy(FIELD).applyMatrix4(tiltM); PHW.copy(PH).applyMatrix4(tiltM);
    crew.A.chest.set(0, crewState.chestY, -1.05).applyMatrix4(tiltM); crew.A.chest.y -= 0.0;
    if (Math.abs(tiltA - hoseTilt) > 0.01 && Math.abs(tiltA - prevA) < 0.0008) { hoseTilt = tiltA; buildHose(curAirway); }
    // torbalar
    const run = v.running && v.running.fluids ? v.running.fluids : (v.fluids > 0 ? [{ kind: 'k', frac: 0.7, bag: false }] : []);
    let firstCol = null, fast = false;
    bagSlots.forEach((s, i) => {
      const f = run[i], on = !!f && (f.frac == null || f.frac > 0.015);
      s.shown += ((on ? 1 : 0) - s.shown) * (1 - Math.exp(-dt * 5));
      s.g.visible = s.tube.visible = s.shown > 0.02;
      s.g.scale.setScalar(0.4 + 0.6 * s.shown);
      if (on) {
        if (s.kind !== f.kind) { s.kind = f.kind; const c = new THREE.Color(BAG_COLS[f.kind] || '#bfe6ee'); s.liq.material.color.copy(c); s.liq.material.emissive.copy(c).multiplyScalar(f.kind === 'es' ? 0.12 : 0.05); }
        const fr = f.frac == null ? 0.7 : f.frac; s.frac += (fr - s.frac) * (1 - Math.exp(-dt * 4));
        s.liq.scale.y = Math.max(0.01, 0.2 * s.frac); s.liq.position.y = -0.1 + 0.0;
        s.cuff.visible = !!f.bag; if (!firstCol) firstCol = s.liq.material.color; if (f.bag) fast = true;
      }
    });
    // damla
    dropFast = fast; dripCol = firstCol;
    // pompalar
    const inf = v.inf || {};
    const remi = inf.remi || 0, nor = inf.nor || 0, adr = inf.adr || 0;
    drawPump(0, remi, 'remi µg/kg/dk'); drawPump(1, nor > 0 ? nor : adr, nor > 0 ? 'nor µg/kg/dk' : 'adr µg/kg/dk');
    pumpLeds.forEach((l, i) => { const on = i ? (nor > 0 || adr > 0) : remi > 0; const bl = on ? (Math.sin(T * 6 + i) > 0 ? 1.0 : 0.25) : 0.0; pumpFlashT[i] = Math.max(0, pumpFlashT[i] - dt); l.material.color.setRGB(0.05 + (on ? 0.1 : 0) * bl + (pumpFlashT[i] > 0 ? 1.2 : 0), on || pumpFlashT[i] > 0 ? 1.6 * Math.max(bl, pumpFlashT[i] > 0 ? 1 : 0) : 0.1, 0.1); });
    pumpMats.forEach((m, i) => { m.color.setScalar(1.5 + (pumpFlashT[i] > 0 ? 0.8 : 0)); });
    // kalıcı eklentiler
    bisStrip.visible = bisCable.visible = !!v.bisOn;
    artLine.visible = !!v.art;
    urine.visible = !!v.foley; if (v.foley) { const f = clamp((v.idrarMl || 0) / 500, 0, 1); urLiq.scale.y = Math.max(0.005, 0.14 * f); }
    ogTube.visible = !!v.og && v.airway === 'ett';
    const wm = v.warmer || {};
    blS += ((wm.hava ? 1 : 0) - blS) * (1 - Math.exp(-dt * 4)); blanket.visible = warmUnit.visible = blS > 0.02; blanket.scale.set(0.55 + 0.45 * blS, 0.2 + 0.8 * blS, 0.55 + 0.45 * blS); fluidWarm.visible = !!wm.sivi;
    if (blS > 0.02) { for (let i = 0; i < blP.count; i++) { const x = blP.getX(i), z = blBase[i]; blP.setY(i, 0.012 + Math.abs(Math.sin(x * 38 + T * 0.4)) * 0.022 * (0.8 + 0.2 * Math.sin(T * 0.9 + z * 4)) + 0.01 * Math.sin(T * 1.1 + z * 9)); } BLG.attributes.position.needsUpdate = true; BLG.computeVertexNormals(); }
    // ventilatör ışığı
    ventFlash = Math.max(0, ventFlash - dt);
    const vm = v.mode === 'vent' && v.airway !== 'none';
    ventLed.material.color.setRGB(vm ? 0.1 : v.mode === 'manual' ? 1.6 : 0.03, vm ? 2.0 : v.mode === 'manual' ? 1.0 : 0.05, vm ? 0.5 : 0.05).multiplyScalar(1 + ventFlash * 0.8);
    // vaporizör kadranı: yumuşak ve tıklamalı
    const vt = -clamp((v.dial || 0) / 8, 0, 1) * 4.5;
    vapS += (vt - vapS) * (1 - Math.exp(-dt * 7)); vapKick = Math.max(0, vapKick - dt * 3);
    vapDial.rotation.y = vapS + Math.sin(vapKick * 12) * 0.03 * vapKick;
    // krikoid: Hasan'ın eli boyunda
    const H = people.tekniker;
    if (v.krikoid) {
      const neck = patient.localToWorld(new V3(0, 0.07, -0.17));
      H.over = Object.assign(H.over || {}, { kri: true, stand: new V3(-0.62, 0, -0.62), yaw: 1.35, lean: 0.28, look: PHW, hands: [{ pos: neck.clone().add(new V3(0.0, 0.03, 0)), w: 1 }, null] });
    } else if (H.over && H.over.kri) H.over = null;
    // telefon
    if (phoneT.t < phoneT.dur) {
      phoneT.t += dt; const u = clamp(phoneT.t / phoneT.dur, 0, 1), k = Math.sin(u * Math.PI);
      phone.position.y = DESK_Y0 + 0.17 * Math.min(1, k * 1.6); phone.rotation.x = -0.9 * Math.min(1, k * 1.6); phone.position.z = 0.12 + 0.05 * Math.min(1, k * 1.6);
    } else { phone.position.y = DESK_Y0; phone.rotation.x = 0; phone.position.z = 0.12; }
    // numune torbası
    if (sampleT.t < 12) {
      sampleT.t += dt; const s = people.sevgi, a = s.arms[1];
      const wr = patient.localToWorld(new V3(0.8 - 0.0, 0.0, 0.0));
      sBag.visible = true;
      if (sampleT.t < 1.6) sBag.position.set(0.8, 1.05 + Math.sin(sampleT.t * 3) * 0.02, -0.9).lerp(new V3(0.0, 1.3, -0.3), sampleT.t / 1.6);
      else if (a.wrW) sBag.position.copy(a.wrW).add(new V3(0, -0.06, 0));
      sBag.quaternion.copy(camera.quaternion);
      if (sampleT.t > 11 || (s.pos.distanceTo(new V3(-2.85, 0, -2.6)) < 0.5 && sampleT.t > 3)) { sBag.visible = false; sampleT.t = 99; }
    } else sBag.visible = false;
    acts.update(dt, T, v);
    flashLight.intensity = acts.flash.v * 28;
  }
  const hitDefs = {
    monitor: [{ c: monW, s: [0.95, 0.65, 0.35], r: monitor.getWorldQuaternion(new THREE.Quaternion()) }],
    cihaz: [{ c: machine.localToWorld(new V3(-0.1, 0.8, 0.0)), s: [0.95, 1.7, 0.8], r: machine.getWorldQuaternion(new THREE.Quaternion()) }],
    araba: [{ c: new V3(CP.x, 0.7, CP.z), s: [0.8, 0.85, 0.62] }],
    hasta: [{ c: new V3(0, 1.1, -0.82), s: [0.62, 0.34, 0.8] }],
    saha: [
      { c: new V3(0, 1.1, -1.75), s: [0.8, 0.4, 0.8] },
      { c: new V3(SP.x, 0.35, SP.z), s: [0.42, 0.7, 0.42] },
      { c: new V3(-0.55, 1.2, -1.52), s: [0.55, 1.7, 0.6] },
      { c: new V3(0.6, 1.2, -1.62), s: [0.55, 1.7, 0.6] }
    ],
    evrak: [{ c: new V3(DP.x, 0.9, DP.z), s: [1.08, 0.38, 0.7] }]
  };
  const hitMeshes = [];
  const hlGroups = {};
  const hlMat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uA: { value: 0 }, uC: { value: new THREE.Color(0.45, 0.95, 1.0) } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'uniform float uA; uniform vec3 uC; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0-abs(dot(normalize(vN),normalize(vV))), 2.0); gl_FragColor = vec4(uC*(0.25+f*1.5)*uA, (0.07+f*0.5)*uA); }'
  });
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  Object.keys(hitDefs).forEach((id) => {
    const g = new THREE.Group(); g.visible = false; g.renderOrder = 50; scene.add(g);
    hlGroups[id] = g;
    hitDefs[id].forEach((d) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(d.s[0], d.s[1], d.s[2]), hitMat);
      m.position.copy(d.c); if (d.r) m.quaternion.copy(d.r);
      m.userData.station = id; scene.add(m); m.updateMatrixWorld(true);
      hitMeshes.push(m);
      const sh = new THREE.Mesh(RB(d.s[0] * 0.98, d.s[1] * 0.98, d.s[2] * 0.98, Math.min(d.s[0], d.s[1], d.s[2]) * 0.3, 3), hlMat);
      sh.position.copy(d.c); if (d.r) sh.quaternion.copy(d.r); sh.renderOrder = 50; g.add(sh);
    });
  });
  let hlTarget = null, hlCur = 0, hlShown = null;

  /* ============ KAMERA ============ */
  const heldP = (id) => id;
  const stationList = [
    { id: 'genel', label: 'Genel' }, { id: 'monitor', label: 'Monitör' }, { id: 'cihaz', label: 'Anestezi cihazı' },
    { id: 'araba', label: 'İlaç arabası' }, { id: 'hasta', label: 'Hasta' }, { id: 'saha', label: 'Ameliyat sahası' }, { id: 'evrak', label: 'Evrak masası' }
  ];
  const CAMS = {
    genel: { pos: new V3(0.15, 1.8, 1.7), tgt: new V3(0.12, 1.1, -1.7), fov: 50, shift: 0.06 },
    monitor: { pos: monW.clone().addScaledVector(monDir, 1.0).add(new V3(0.0, 0.08, 0)), tgt: monW.clone().add(new V3(0, -0.01, 0)), fov: 40, shift: 0.11 },
    cihaz: { pos: machine.localToWorld(new V3(0.2, 1.55, 1.6)), tgt: machine.localToWorld(new V3(-0.04, 1.12, 0.0)), fov: 48, shift: 0.1 },
    araba: { pos: new V3(CP.x - 0.04, 1.3, CP.z + 0.52), tgt: new V3(CP.x - 0.03, CART_TOP + 0.03, CP.z - 0.01), fov: 40, shift: 0.1 },
    hasta: { pos: new V3(0.02, 1.9, -0.18), tgt: new V3(0.04, 1.02, -0.85), fov: 46, shift: 0.1 },
    saha: { pos: new V3(0.26, 2.0, -0.34), tgt: new V3(0.22, 0.98, -1.55), fov: 56, shift: 0.1 },
    evrak: { pos: new V3(DP.x - 0.12, 1.32, DP.z + 0.55), tgt: new V3(DP.x - 0.03, DESK_TOP + 0.02, DP.z - 0.02), fov: 40, shift: 0.1 }
  };
  const camNow = { pos: CAMS.genel.pos.clone(), tgt: CAMS.genel.tgt.clone(), fov: CAMS.genel.fov, shift: CAMS.genel.shift };
  const camFrom = { pos: new V3(), tgt: new V3(), fov: 0, shift: 0 };
  let camT = 1, camId = 'genel';
  const dbg = { cam: null };
  let CAM_DUR = 0.55;
  function applyCamera(time) {
    if (dbg.cam) { camera.position.copy(dbg.cam.pos); camera.lookAt(dbg.cam.tgt); camera.fov = dbg.cam.fov || 30; camera.aspect = cssW / cssH; camera.clearViewOffset(); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true); return; }
    const sway = camId === 'genel' ? 1 : 0.35;
    // gerginlik: sakin salınım azalır, çok ince bir titreşim ve hafif ileri itiş eklenir
    const tn = tension, jit = tn * 0.0022;
    camera.position.set(
      camNow.pos.x + Math.sin(time * 0.37) * 0.012 * sway + Math.sin(time * 0.91) * 0.003 + Math.sin(time * 23.1) * jit,
      camNow.pos.y + Math.sin(time * 0.53 + 1) * 0.01 * sway + Math.sin(time * 1.15) * 0.004 + Math.sin(time * 19.7 + 1.3) * jit,
      camNow.pos.z + Math.sin(time * 0.29 + 2) * 0.012 * sway - tn * 0.05 * (camId === 'genel' ? 1 : 0.2)
    );
    camera.lookAt(camNow.tgt.x + Math.sin(time * 0.31) * 0.012 * sway, camNow.tgt.y + Math.sin(time * 0.43 + 0.7) * 0.01 * sway, camNow.tgt.z);
    // yatay görüş alanını dar ekranlarda koru (tasarım en-boy oranı 2.0)
    const aspect = cssW / cssH;
    const k = Math.max(1, 2.0 / aspect);
    camera.fov = Math.min(86, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camNow.fov) / 2) * k)) + Math.sin(time * 1.2566) * 1.0 * (1 - 0.6 * tn) - tn * 0.9);
    camera.aspect = aspect;
    camera.setViewOffset(cssW, cssH, camNow.shift * cssW, cprNudgePx, cssW, cssH);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  }
  function setCam(id, instant) {
    const c = CAMS[id]; if (!c) return;
    camId = id;
    camFrom.pos.copy(camNow.pos); camFrom.tgt.copy(camNow.tgt); camFrom.fov = camNow.fov; camFrom.shift = camNow.shift;
    camT = instant ? 1 : 0; camStartMs = (typeof performance !== 'undefined' ? performance.now() : 0);
    if (instant) { camNow.pos.copy(c.pos); camNow.tgt.copy(c.tgt); camNow.fov = c.fov; camNow.shift = c.shift; }
  }

  /* ============ POST ============ */
  const FinishShader = {
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.42 }, uGrain: { value: 0.03 }, uAlarm: { value: 0 }, uAmber: { value: 0 }, uArrest: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: [
      'uniform sampler2D tDiffuse; uniform float uTime; uniform float uVig; uniform float uGrain; uniform float uAlarm; uniform float uAmber; uniform float uArrest; varying vec2 vUv;',
      'float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }',
      'void main(){',
      '  vec4 c = texture2D(tDiffuse, vUv);',
      '  vec2 q = vUv - 0.5; q.x *= 1.15;',
      '  float v = smoothstep(0.28, 0.92, length(q));',
      '  float l0 = dot(c.rgb, vec3(0.299,0.587,0.114));',
      '  c.rgb += vec3(-0.010,0.010,0.022)*(1.0-l0)*(1.0-l0);',
      '  c.rgb *= mix(vec3(1.0), vec3(1.04,1.0,0.95), smoothstep(0.2,0.8,l0));',
      '  c.rgb *= 1.0 - clamp(uVig + uArrest*0.5, 0.0, 0.95)*v;',
      '  c.rgb += vec3(0.34,0.0,0.03)*uAlarm*(0.18+v*1.7);',
      '  c.rgb *= vec3(1.0+0.14*uAlarm, 1.0-0.16*uAlarm, 1.0-0.16*uAlarm);',
      '  c.rgb += vec3(0.075,0.045,0.0)*uAmber*(0.2+v*1.0);',
      '  float n = hash(vUv*vec2(1733.0, 977.0) + fract(uTime)*91.7) - 0.5;',
      '  c.rgb += n*uGrain*(1.0-0.5*dot(c.rgb, vec3(0.33)));',
      '  gl_FragColor = vec4(c.rgb, 1.0);',
      '}'
    ].join('\n')
  };
  let composer = null, bloomPass = null, finishPass = null;
  function buildComposer() {
    if (composer) { composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); }
    const hi = quality === 'high';
    const rt = new THREE.WebGLRenderTarget(Math.max(2, Math.floor(cssW * dpr)), Math.max(2, Math.floor(cssH * dpr)), { type: THREE.HalfFloatType, samples: hi ? 4 : 0 });
    composer = new EffectComposer(renderer, rt);
    composer.setPixelRatio(dpr); composer.setSize(cssW, cssH);
    composer.addPass(new RenderPass(scene, camera));
    bloomPass = new UnrealBloomPass(new THREE.Vector2(cssW * dpr / 2, cssH * dpr / 2), hi ? 0.55 : 0.45, 0.5, 1.0);
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());
    finishPass = new ShaderPass(FinishShader);
    finishPass.uniforms.uGrain.value = hi ? 0.032 : 0.015;
    composer.addPass(finishPass);
  }
  function applyQuality() {
    const hi = quality === 'high';
    dpr = hi ? Math.min(window.devicePixelRatio || 1, 2) : Math.min(window.devicePixelRatio || 1, 1.25);
    renderer.setPixelRatio(dpr);
    renderer.setSize(cssW, cssH, true);
    const sz = hi ? 2048 : 1024;
    if (key.shadow.mapSize.x !== sz) { key.shadow.mapSize.set(sz, sz); if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; } }
    dust.visible = hi || true;
    buildComposer();
  }

  /* ============ KARE GÜNCELLEMESİ ============ */
  let T = 0, breathPh = 0, cprPh = 0, riseS = 0, lastAirway = 'none';
  let awDelay = 0, awPop = 1, shownAw = 'none', blS = 0;
  const easeOutBack = (t) => { const c1 = 1.4, c3 = c1 + 1, u = t - 1; return 1 + c3 * u * u * u + c1 * u * u; };
  let frameN = 0, lastClock = '', ventAcc = 0, pawHist = new Array(80).fill(0);
  let dripT = 0, dropY = 0;
  const skinC = new THREE.Color(), lipC = new THREE.Color();
  const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3();
  const ikT = new V3(), ikD = new V3(), ikP = new V3(), ikE = new V3();
  let curView = {};
  let alarmLvlS = 0, arrestS = 0, cprNudgePx = 0, camStartMs = 0, tension = 0;
  const _lc = new THREE.Color();


  /* Kriz tepkisi: yalnızca people.over kancaları üzerinden (gfx dosyalarına dokunmadan). */
  const _hf = new V3(), _hr = new V3();
  const crisisHands = { cerrah: [{ pos: new V3(), w: 1 }, { pos: new V3(), w: 1 }], asistan: [{ pos: new V3(), w: 1 }, { pos: new V3(), w: 1 }] };
  function crisisReact(v, crisis, alertR, al2) {
    const A = crew.A;
    ['cerrah', 'asistan', 'scrub', 'tekniker', 'sevgi'].forEach((k, i) => {
      const p = people[k]; if (!p || !p.present) return;
      const mine = !!(p.over && p.over.crisis);
      const act = crisis || ((alertR || al2 === 2) && (k === 'tekniker' || k === 'sevgi' || k === 'scrub'));
      if (!act) { if (mine) p.over = null; return; }
      if (p.over && !mine) return;                     // başka bir eylem (krikoid vb.) öncelikli
      const o = p.over || (p.over = { crisis: true });
      o.look = (Math.floor(T / 2.4 + i * 1.7) % 2) ? A.monitor : A.patientHead;
      if (crisis && (k === 'cerrah' || k === 'asistan')) {
        o.lean = 0.05;
        const hs = crisisHands[k];
        _hf.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)); _hr.set(_hf.z, 0, -_hf.x);
        const bx = p.root.position.x + _hf.x * 0.2 * p.sc, bz = p.root.position.z + _hf.z * 0.2 * p.sc, by = 1.2 + Math.sin(T * 1.6 + i) * 0.004;
        hs[0].pos.set(bx - _hr.x * 0.05, by, bz - _hr.z * 0.05); hs[1].pos.set(bx + _hr.x * 0.05, by, bz + _hr.z * 0.05);
        o.hands = hs;
      } else { o.hands = null; o.lean = undefined; }
      if (k === 'tekniker' && alertR) { o.stand = _stT; o.yaw = 1.2; o.lean = 0.16; } else if (k === 'tekniker') { o.stand = undefined; o.yaw = undefined; }
    });
  }
  const _stT = new V3(-1.38, 0, -0.95);

  function update(view, dtReal) {
    const v = view || {};
    const al_ = v.alarmLvl || 0;
    curView = v;
    const dt = Math.min(0.25, Math.max(0, dtReal || 0.016));
    T += dt; frameN++;
    const _nowReal = (typeof performance !== 'undefined' ? performance.now() : 0);

    // ---- nefes ----
    const rr = v.rr || 0;
    const arrest = !!v.arrest, cpr = !!v.cpr;
    const mode = v.mode || 'spont';
    const moving = (v.breathing || mode === 'vent' || mode === 'manual') && !arrest && rr > 0;
    if (moving) breathPh = (breathPh + dt * rr / 60) % 1;
    const bp = breathPh;
    const wave = bp < 0.4 ? 0.5 - 0.5 * Math.cos(bp / 0.4 * Math.PI) : 0.5 + 0.5 * Math.cos((bp - 0.4) / 0.6 * Math.PI);
    const vt = v.chestVt != null ? v.chestVt : 450;
    let riseT = moving ? wave * clamp(vt / 550, 0, 1.7) * 0.034 : 0;
    if (cpr) { cprPh += dt * 110 / 60; riseT = -0.022 * Math.pow(Math.abs(Math.sin(cprPh * Math.PI)), 0.6); }
    riseS += (riseT - riseS) * (1 - Math.exp(-dt * (cpr ? 30 : 12)));
    updateDrape(riseS);

    // ---- hasta cildi ----
    const sao2 = v.sao2 != null ? clamp(v.sao2, 0, 1) : (v.spo2 != null ? clamp(v.spo2 / 100, 0, 1) : 0.98);
    const perf = v.perf != null ? clamp(v.perf, 0, 1) : (arrest ? 0 : 1);
    const cy = clamp((0.9 - sao2) / 0.2, 0, 1), pale = clamp(1 - perf, 0, 1) * 0.85;
    skinC.copy(SK_BASE).lerp(SK_PALE, pale).lerp(SK_CY, cy * 0.7);
    skinLive.lerp(skinC, 1 - Math.exp(-dt * 4));
    lipC.copy(LIP_BASE).lerp(LIP_PALE, pale).lerp(LIP_CY, cy);
    lipLive.lerp(lipC, 1 - Math.exp(-dt * 4));
    const conscious = !!v.conscious;
    {
      let op = conscious ? 1 : 0;
      if (conscious && Math.sin(T * 0.9) > 0.985) op = 0.05;
      eyeU.uOpen.value += (op - eyeU.uOpen.value) * (1 - Math.exp(-dt * (conscious ? 14 : 5)));
      eyeU.uTape.value = conscious ? 0 : 1;
      eyeU.uGaze.value.set(Math.sin(T * 0.3) * 0.25, 0.35 + Math.sin(T * 0.21) * 0.1);
      eyeU.uBrow.value.set(conscious ? 0.3 : -0.1, conscious ? 0.5 : 0);
    }
    // baş: hafif kıpırtı, CPR sallanması
    patient.rotation.y = Math.sin(T * 0.4) * 0.012 * (conscious ? 3 : 1);
    patient.rotation.x = 0.4 + (cpr ? riseS * 2 : 0);
    patient.position.y = PH.y + (cpr ? riseS * 0.5 : 0);
    // SpO2 probu atımı
    const hr = v.hr || 0;
    const beat = hr > 0 ? Math.pow(Math.max(0, Math.sin(T * hr / 60 * TAU)), 6) : 0;
    probeLed.material.color.setRGB(0.9 + beat * 2.2, 0.05, 0.03);

    // ---- hava yolu ----
    const airway = v.airway || 'none';
    // cihazlar eylem animasyonundan sonra yerleşir/çıkar (act() gecikme ayarlar), yumuşak iniş
    if (awDelay > 0) awDelay -= dt;
    if (awDelay <= 0 && shownAw !== airway) { shownAw = airway; awPop = 0; }
    awPop = Math.min(1, awPop + dt / 0.5);
    maskG.visible = shownAw === 'mask';
    ettG.visible = shownAw === 'ett';
    lmaG.visible = shownAw === 'lma';
    {
      const e = easeOutBack(awPop), k = 0.85 + 0.15 * e;
      maskG.position.y = 0.092 + (1 - Math.min(1, e)) * 0.1; maskG.scale.setScalar(k);
      tubeG.scale.setScalar(k); tubeG.position.y = (1 - Math.min(1, e)) * 0.03;
    }
    if (airway !== curAirway) buildHose(airway);

    // ---- cihaz ----
    const bell = bellows.scale;
    let fill = 0.92;
    if (mode === 'vent' && moving) fill = 1 - wave * clamp(vt / 700, 0.15, 1) * 0.4;
    else if (mode === 'vent') fill = 0.98;
    bell.y += ((0.3 * 0.0 + fill * 0.29 + 0.0) - bell.y) * (1 - Math.exp(-dt * 20)); bellows.scale.y = Math.max(0.05, bell.y);
    bellows.scale.y = Math.max(0.05, bellows.scale.y);
    bellowsTop.position.y = 0.91 + bellows.scale.y * 1.0 + 0.0;
    // körük 1.0 yükseklik * scale.y: toplam yükseklik 0..1 birim → ölçekle metre
    const bellowsH = 0.3 * fill;
    bellows.scale.y = Math.max(0.02, bellowsH);
    bellowsTop.position.y = 0.91 + bellows.scale.y + 0.007;
    // torba
    let bagS = 1;
    if (mode === 'manual' && moving) bagS = 1 - wave * 0.3; else if (mode === 'spont' && moving) bagS = 1 - wave * 0.12; else bagS = 0.97 + Math.sin(T * 0.8) * 0.008;
    bagMesh.scale.set(1 + (1 - bagS) * 0.3, bagS, 1 + (1 - bagS) * 0.3);
    bagMesh.position.y = -0.05 - (1 - bagS) * 0.02;
    // vaporizör
    const agent = String(v.agent || 'sevo').toLowerCase();
    const vc = /des/.test(agent) ? VAP_COL.des : /iso/.test(agent) ? VAP_COL.iso : VAP_COL.sevo;
    vapMat.color.setHex(vc);
    vapDial.rotation.y = -clamp((v.dial || 0) / 8, 0, 1) * 4.5;
    // flowmetre topları
    const fgf = v.fgf != null ? v.fgf : 2, fio2 = v.fio2 != null ? v.fio2 : 0.5;
    const hb = [clamp(fgf * fio2 / 6, 0.03, 0.95), clamp(fgf * (1 - fio2) / 6, 0.03, 0.95), 0.0];
    flowBall[0].position.y = 1.12 + hb[0] * 0.2 + Math.sin(T * 3) * 0.002;
    flowBall[1].position.y = 1.12 + hb[1] * 0.2 + Math.sin(T * 2.3) * 0.002;
    flowBall[2].position.y = 1.12 + 0.01;
    gaugeNeedle.rotation.z = 0.9 - (mode === 'vent' || mode === 'manual' ? wave * 1.1 : 0.15) * (moving ? 1 : 0);
    // ventilatör ekranı (10 Hz)
    pawHist.push(moving && mode !== 'spont' ? wave : 0); pawHist.shift();
    ventAcc += dt;
    if (ventAcc > 0.12) {
      ventAcc = 0;
      const g = ventG;
      g.fillStyle = '#04151a'; g.fillRect(0, 0, 320, 190);
      g.fillStyle = '#5fe0c8'; g.font = '700 22px ' + FONT; g.textAlign = 'left';
      const mt = mode === 'vent' ? 'IPPV' : mode === 'manual' ? 'MANUEL' : 'SPONT';
      g.fillText(mt, 12, 28);
      g.fillStyle = '#9fd5cc'; g.font = '500 17px ' + FONT;
      g.fillText('Vt', 12, 60); g.fillText('f', 112, 60); g.fillText('Ppik', 190, 60);
      g.fillStyle = '#ffffff'; g.font = '700 30px ' + FONT;
      g.fillText(String(Math.round(v.vt != null ? v.vt : vt) || 0), 12, 92);
      g.fillText(String(Math.round(rr)), 112, 92);
      g.fillText(v.ppeak != null ? String(Math.round(v.ppeak)) : '--', 190, 92);
      g.strokeStyle = '#46e0a0'; g.lineWidth = 2.5; g.beginPath();
      for (let i = 0; i < pawHist.length; i++) { const x = 12 + i * 3.8, y = 168 - pawHist[i] * 52; if (i === 0) g.moveTo(x, y); else g.lineTo(x, y); }
      g.stroke();
      g.fillStyle = '#9fd5cc'; g.font = '500 14px ' + FONT; g.fillText('FiO2 ' + Math.round((v.fio2 != null ? v.fio2 : 0.5) * 100) + '%', 12, 184);
      ventTex.needsUpdate = true;
    }

    // ---- damla, serum ----
    const fl = (v.fluids || 0) > 0;
    const rate = fl ? (dropFast ? 8 : 5.5) : 0.8;
    dripT = (dripT + dt * rate) % 1;
    drop.position.y = 0.04 - dripT * dripT * 0.075;
    drop.visible = dripT < 0.95;
    dripLevel.scale.y = 0.9 + (fl ? Math.sin(T * 8) * 0.04 : 0);

    // ---- aspiratör ----
    const sml = clamp((v.suctionMl || 0) / 3000, 0, 1);
    const fh = sml * CAN_H * 0.94;
    bloodFill.scale.y = Math.max(0.0001, fh);
    bloodFill.position.y = 0.125 + fh / 2;
    bloodFill.visible = fh > 0.002;

    // ---- saha: evre ----
    const ph = v.phase || 'bekliyor';
    woundSlit.visible = ph === 'insizyon' || ph === 'kapama';
    woundOpen.visible = ph === 'acik' || ph === 'kontrol' || ph === 'splenektomi';
    retr.visible = ph === 'acik' || ph === 'kontrol' || ph === 'splenektomi';
    pool2.visible = ph === 'acik' || ph === 'splenektomi';
    pool2.scale.set(0.07 + (ph === 'acik' ? 0.03 : 0), 0.012, 0.09 + (ph === 'acik' ? 0.03 : 0));
    spleen.visible = ph === 'splenektomi' || ph === 'kontrol';
    stitches.visible = ph === 'kapama';
    dressing.visible = ph === 'bitti';
    woundOpen.scale.set(ph === 'acik' ? 1.25 : 1, 1, ph === 'acik' ? 1.2 : 1);

    // ---- insanlar ----
    crewState.cprPh = cprPh; crewState.chestY = drapeY(0, -1.05) + riseS + 0.0;
    updateLasting(dt, v);
    crisisReact(v, arrest || cpr, al_ >= 3 && !(arrest || cpr), al_);
    crew.update(dt, T, v, crewState);
    blobKeys.forEach((k, i) => { const p = people[k]; _bp.set(p.pos.x, 0.005, p.pos.z); _bs.set(p.present ? 0.8 : 0.0001, 1, p.present ? 0.8 : 0.0001); _bm.compose(_bp, _bq, _bs); blobInst.setMatrixAt(i, _bm); });
    blobInst.instanceMatrix.needsUpdate = true;

    // ---- alarm, monitör ışığı ----
    const al = v.alarmLvl || 0;
    alarmLvlS += (al - alarmLvlS) * (1 - Math.exp(-dt * 6));
    // gerginlik: 0 sakin, ~0.5 sarı alarm, 1 kırmızı alarm / arrest (yumuşatılmış; sıçrama yok)
    const tensT = arrest ? 1 : al >= 3 ? 1 : al === 2 ? 0.5 : 0;
    tension += (tensT - tension) * (1 - Math.exp(-dt * (tensT > tension ? 3 : 1.4)));
    const amberW = clamp(tension * 2, 0, 1) * (1 - clamp((tension - 0.5) * 2, 0, 1)); // sarı evre ağırlığı
    const redW = clamp((tension - 0.5) * 2, 0, 1);
    const pulse = 0.5 + 0.5 * Math.sin(T * (al >= 3 ? 9 : 4.5));
    if (al >= 3) _lc.setRGB(2.4, 0.15, 0.1).multiplyScalar(0.25 + pulse * 0.75);
    else if (al === 2) _lc.setRGB(2.0, 1.5, 0.1).multiplyScalar(0.35 + pulse * 0.65);
    else if (al === 1) _lc.setRGB(0.2, 1.8, 2.0).multiplyScalar(0.8);
    else _lc.setRGB(0.08, 0.14, 0.12);
    alarmLamp.material.color.copy(_lc);
    const flick = 1 + Math.sin(T * 31.7) * 0.012 + Math.sin(T * 7.3) * 0.015;
    monMat.color.setScalar(1.22 * flick);
    // monitör ışığı: sakin = soğuk mavi; sarı = kehribar nabız; kırmızı = hızlı kırmızı nabız
    const lp = al >= 3 ? pulse : 0.5 + 0.5 * Math.sin(T * 4.2);
    const cr = lerp(0.38, 1.0, clamp(tension * 2, 0, 1)), cg = lerp(0.84, lerp(0.72, 0.3 + (1 - pulse) * 0.25, redW), clamp(tension * 2, 0, 1)), cb = lerp(1.0, lerp(0.35, 0.28, redW), clamp(tension * 2, 0, 1));
    monLight.color.setRGB(cr, cg, cb);
    monLight.intensity = (2.0 + redW * (1.0 + pulse * 1.1) + amberW * (0.5 + lp * 0.9)) * flick;
    monLight.position.copy(monW).addScaledVector(monDir, 0.55); monLight.position.y -= 0.1;
    const roomBr = 0.5 + 0.5 * Math.sin(T * 2.0);
    hemi.intensity = 0.3 + redW * roomBr * 0.14 + amberW * 0.03 + lastDawn * 0.1;   /* şafakta pencereden biraz ışık */
    hemi.color.setRGB(0.37 + redW * roomBr * 0.3 + amberW * 0.12, 0.56 - redW * roomBr * 0.07 + amberW * 0.02, 0.71 - redW * roomBr * 0.14 - amberW * 0.2);
    arrestS += ((arrest ? 1 : 0) - arrestS) * (1 - Math.exp(-dt / (arrest ? 0.3 : 0.4)));
    if (finishPass) { finishPass.uniforms.uAlarm.value = redW * (0.5 + roomBr * 0.5); finishPass.uniforms.uAmber.value = amberW * (0.5 + 0.5 * lp); finishPass.uniforms.uArrest.value = arrestS; finishPass.uniforms.uTime.value = T; }
    monTex.needsUpdate = true;
    // saat
    if (v.clock && v.clock !== lastClock) { lastClock = v.clock; clockTexture(clockCv, v.clock); clockMap.needsUpdate = true; }

    // şafak öncesi gökyüzü (yalnız pencere gökyüzü malzemesi)
    const dawn = dawnFactor(v.clock);
    if (dawn !== lastDawn) {
      lastDawn = dawn; skyMat.color.copy(skyNight).lerp(skyDawn, dawn);
      if (dawn > 0.01 && !dawnMesh) {
        dawnMesh = new THREE.Mesh(skyMesh.geometry, new THREE.MeshBasicMaterial({ map: skylineTexture(true), fog: false, toneMapped: true, transparent: true, opacity: 0, depthWrite: false }));
        dawnMesh.position.copy(skyMesh.position); dawnMesh.position.z += 0.03; dawnMesh.renderOrder = skyMesh.renderOrder + 1; scene.add(dawnMesh);
      }
      if (dawnMesh) { dawnMesh.material.opacity = dawn; dawnMesh.visible = dawn > 0.01; }
    }

    // ---- dış dünya: vapur, buhar, toz ----
    ferry.position.x = -6 + ((T * 0.08) % 14);
    ferry.position.x = -5.5 + ((T * 0.085 + 4) % 14);
    steams.forEach((s) => {
      const t = (T * 0.22 + s.userData.ph) % 1;
      s.position.set(Math.sin(T * 0.7 + s.userData.ph * 9) * 0.01 * (1 + t * 2), 0.095 + t * 0.12, 0);
      s.scale.setScalar(0.6 + t * 1.6);
      s.material.opacity = Math.sin(t * Math.PI) * 0.18;
      s.quaternion.copy(camera.quaternion);
    });
    for (let i = 0; i < NDUST; i++) {
      const sx = dustSeed[i * 4], sy = dustSeed[i * 4 + 1], sz = dustSeed[i * 4 + 2], sv = dustSeed[i * 4 + 3];
      const a = sx * TAU + T * (0.03 + sv * 0.05);
      const r = 0.15 + sy * 0.7;
      const y = 1.0 + ((sz * 1.5 + T * (0.012 + sv * 0.02)) % 1.5);
      dustPos[i * 3] = Math.cos(a) * r * 0.8 + Math.sin(T * 0.3 + sx * 20) * 0.03;
      dustPos[i * 3 + 1] = y;
      dustPos[i * 3 + 2] = -1.6 + Math.sin(a) * r * 0.8 + Math.cos(T * 0.25 + sz * 20) * 0.03;
    }
    dustGeo.attributes.position.needsUpdate = true;

    // ---- vurgu ----
    const want = hlTarget ? 1 : 0;
    if (hlTarget && hlTarget !== hlShown) { Object.keys(hlGroups).forEach((k) => { hlGroups[k].visible = false; }); hlShown = hlTarget; if (hlGroups[hlShown]) hlGroups[hlShown].visible = true; hlCur = 0; }
    hlCur += (want - hlCur) * (1 - Math.exp(-dt * 12));
    if (!hlTarget && hlCur < 0.01 && hlShown) { if (hlGroups[hlShown]) hlGroups[hlShown].visible = false; hlShown = null; }
    hlMat.uniforms.uA.value = hlCur * (0.75 + 0.25 * Math.sin(T * 5));

    // ---- kamera ----
    if (camT < 1) {
      camT = Math.min(1, Math.max(camT + dt / CAM_DUR, (_nowReal - camStartMs) / 1000 / CAM_DUR));
      const e = ease(camT), c = CAMS[camId];
      camNow.pos.lerpVectors(camFrom.pos, c.pos, e); camNow.tgt.lerpVectors(camFrom.tgt, c.tgt, e);
      camNow.fov = lerp(camFrom.fov, c.fov, e); camNow.shift = lerp(camFrom.shift, c.shift, e);
    }
    cprNudgePx = cpr ? clamp(-riseS / 0.022, 0, 1.2) * 1.4 : 0;
    applyCamera(T);
    key.intensity = 31 * (1 +Math.sin(T * 0.7) * 0.01);
    renderer.shadowMap.needsUpdate = true;
  }

  let frameCount = 0;
  function render() {
    renderer.info.reset();
    composer.render();
    frameCount++;
  }

  function resize(w, h) {
    cssW = Math.max(2, Math.floor(w)); cssH = Math.max(2, Math.floor(h));
    dpr = quality === 'high' ? Math.min(window.devicePixelRatio || 1, 2) : Math.min(window.devicePixelRatio || 1, 1.25);
    renderer.setPixelRatio(dpr);
    renderer.setSize(cssW, cssH, true);
    if (composer) {
      composer.setPixelRatio(dpr); composer.setSize(cssW, cssH);
    }
    applyCamera(T);
  }

  /* ============ DIŞ API ============ */
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pickAt(px, py) {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((px - rect.left) / rect.width) * 2 - 1, -((py - rect.top) / rect.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(hitMeshes, false);
    return hit.length ? hit[0].object.userData.station : null;
  }
  function pick(cx, cy) {
    let r = pickAt(cx, cy);
    if (r) return r;
    // dokunmatik: etrafında halka ile ara
    for (let ring = 1; ring <= 2; ring++) {
      const rad = ring * 14;
      for (let k = 0; k < 8; k++) {
        const a = k / 8 * TAU;
        r = pickAt(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
        if (r) return r;
      }
    }
    return null;
  }
  const projV = new V3();
  function project(name) {
    const t = projV;
    if (name === 'hasta') { t.copy(PH); t.y += 0.2; }
    else if (name === 'telefon') { phone.getWorldPosition(t); t.y += 0.1; }
    else if (!crew.project(name, t)) return { x: 0, y: 0, visible: false };
    camera.updateMatrixWorld(true);
    t.project(camera);
    const x = (t.x * 0.5 + 0.5) * cssW, y = (-t.y * 0.5 + 0.5) * cssH;
    return { x: x, y: y, visible: t.z > -1 && t.z < 1 && x > -20 && x < cssW + 20 && y > -20 && y < cssH + 20 };
  }

  // ilk kurulum
  cssW = canvas.clientWidth || 915; cssH = canvas.clientHeight || 412;
  applyQuality();
  setCam('genel', true);
  applyCamera(0);

  return {
    stations: stationList,
    resize: resize,
    update: update,
    render: render,
    focus: function (id, o) { if (!CAMS[id]) return; CAM_DUR = o && o.dur ? o.dur / 1000 : 0.55; setCam(id, o === true || !!(o && o.instant)); },
    pick: pick,
    setHighlight: function (id) { hlTarget = id && hlGroups[id] ? id : null; },
    project: project,
    act: function (c) { try { acts.act(c); } catch (e) { /* sessiz */ } },
    speak: function (id, dur) { try { return !!crew.speak(id, T, dur); } catch (e) { return false; } },
    actTarget: function (c) { try { return acts.actTarget(c); } catch (e) { return null; } },
    setQuality: function (q) { quality = q === 'low' ? 'low' : 'high'; applyQuality(); },
    stats: function () { return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }; },
    _debug: { scene: scene, camera: camera, renderer: renderer, people: people, dbg: dbg, crew: crew }
  };
}
