/* Ekip: figürler (gövde, kafa, göz yaması) + ortak instanced kol/el havuzları + davranış ve bakış mantığı. */
import * as THREE from 'three';
import { V3, TAU, clamp, lerp, sstep, hex3, rngf, GeoBag, mtx, loft, darker, mix3 } from './core.js';
import { makeHead } from './figure.js';
import { SHEET } from './cast.js';

const UPV = new V3(0, 1, 0);
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/* ---------- ortak havuzlar ---------- */
function taperedLimb() {
  const g = new THREE.CylinderGeometry(0.80, 1.0, 1, 10, 3, false);
  g.translate(0, 0.5, 0);               // y: 0..1
  const p = g.attributes.position, c = [];
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); const cuff = y > 0.9 ? 0.62 : 1.0; c.push(cuff, cuff, cuff); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return g;
}
export function handGeo(side) {
  const bag = new GeoBag();
  const w = [1, 1, 1];
  bag.add(new THREE.SphereGeometry(1, 10, 8), mtx(0, 0.045, 0, 0, 0, 0, 0.040, 0.052, 0.020), w);                  // avuç
  bag.add(new THREE.SphereGeometry(1, 10, 8), mtx(0, 0.100, -0.004, 0.18, 0, 0, 0.037, 0.054, 0.018), w);           // parmaklar bloğu
  bag.add(new THREE.SphereGeometry(1, 8, 6), mtx(0, 0.140, -0.012, 0.35, 0, 0, 0.031, 0.026, 0.015), w);            // parmak uçları
  bag.add(new THREE.CapsuleGeometry(0.0125, 0.040, 3, 8), mtx(side * 0.040, 0.060, -0.010, 0.2, 0, -side * 0.75), w); // başparmak
  bag.add(new THREE.CylinderGeometry(0.036, 0.034, 0.05, 10), mtx(0, -0.01, 0), [0.8, 0.8, 0.8]);                    // bilek manşeti
  return bag.build();
}

/* ---------- kumaş malzemesi (köşe renkli, ince doku desenli) ---------- */
function clothMaterial(rough) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough || 0.82, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(position,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n{ float wv = sin(vWP.x*620.0)*sin(vWP.y*620.0+vWP.z*310.0); float d = length(fwidth(vWP))*620.0; diffuseColor.rgb *= 1.0 + 0.035*wv*(1.0-smoothstep(0.6,1.6,d)); }')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.09;');
  };
  return m;
}

export function createCrew(env) {
  const { DYN, camera } = env;
  const A = env.anchors;
  const rnd = rngf(99);

  /* havuzlar */
  const limbMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
  limbMat.onBeforeCompile = clothMaterial().onBeforeCompile;
  const mkInst = (geo, mat, n, shadow) => { const m = new THREE.InstancedMesh(geo, mat, n); m.count = 0; m.frustumCulled = false; m.castShadow = shadow !== false; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); DYN.add(m); return m; };
  const limbs = mkInst(taperedLimb(), limbMat, 48);
  const joints = mkInst(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ roughness: 0.82 }), 32);
  const gloveMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 });
  const handsP = mkInst(handGeo(1), gloveMat, 12), handsN = mkInst(handGeo(-1), gloveMat, 12);
  const tools = mkInst(new THREE.CapsuleGeometry(0.0045, 0.14, 2, 6), new THREE.MeshStandardMaterial({ color: 0xcfd6da, roughness: 0.25, metalness: 0.9 }), 8);
  let nL = 0, nJ = 0, nHP = 0, nHN = 0, nT = 0;
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new V3(), _c = new THREE.Color();
  const _x = new V3(), _y = new V3(), _z = new V3();
  function setLimb(a, b, r, col) {
    _y.subVectors(b, a); const L = Math.max(_y.length(), 1e-4); _y.multiplyScalar(1 / L);
    _q.setFromUnitVectors(UPV, _y); _s.set(r, L, r); _m.compose(a, _q, _s);
    limbs.setMatrixAt(nL, _m); limbs.setColorAt(nL, _c.set(col)); nL++;
  }
  function setJoint(p, r, col) { _s.set(r, r, r); _m.compose(p, _q.identity(), _s); joints.setMatrixAt(nJ, _m); joints.setColorAt(nJ, _c.set(col)); nJ++; }
  function setHand(p, dir, side, col, up) {
    _y.copy(dir).normalize(); _z.copy(up || UPV); _z.addScaledVector(_y, -_z.dot(_y)); if (_z.lengthSq() < 1e-4) _z.set(0, 0, 1); _z.normalize();
    _x.crossVectors(_y, _z);
    _m.makeBasis(_x, _y, _z); _m.setPosition(p);
    const mesh = side > 0 ? handsP : handsN, i = side > 0 ? nHP++ : nHN++;
    mesh.setMatrixAt(i, _m); mesh.setColorAt(i, _c.set(col));
  }
  function setTool(p, dir) {
    _y.copy(dir).normalize(); _q.setFromUnitVectors(UPV, _y); _s.set(1, 1, 1); _m.compose(p, _q, _s); tools.setMatrixAt(nT++, _m); tools.setColorAt(nT - 1, _c.set(0xffffff));
  }

  /* ---------- figür kurucu ---------- */
  const lowerMatCache = clothMaterial(0.85), bodyMat = clothMaterial(0.8);
  function shoeGeo(bag, x, col, tw) {
    bag.add(new THREE.SphereGeometry(1, 12, 8), mtx(x, 0.04, 0.045, 0, 0, 0, 0.052 * tw, 0.04, 0.13), col);
    bag.add(new THREE.CylinderGeometry(0.044 * tw, 0.05 * tw, 0.014, 12), mtx(x, 0.007, 0.04, 0, 0, 0, 1, 1, 2.3), darker(col, 0.7));
    [-1, 0, 1].forEach((k) => bag.add(new THREE.SphereGeometry(0.0045, 5, 4), mtx(x + k * 0.017, 0.062, 0.09), darker(col, 0.45)));
  }
  function addLeg(bag, x, pants, shoe, tw, hipY) {
    const top = hipY - 0.06, bot = 0.09;
    const L = top - bot;
    const g = new THREE.CylinderGeometry(0.072 * tw, 0.052 * tw, L, 10, 2, false);
    bag.add(g, mtx(x, (top + bot) / 2, 0), pants);
    shoeGeo(bag, x, shoe, tw);
  }
  function makePerson(key, c) {
    const S = SHEET[c.id], tw = c.w || 1, sc = c.scale || 1;
    const root = new THREE.Group(); root.position.set(c.x, 0, c.z); root.rotation.y = c.yaw || 0; root.scale.setScalar(sc); DYN.add(root);
    const skin = hex3(S.skin), top = hex3(c.top || S.top), pants = hex3(c.pants || S.top);
    const shoe = hex3(c.shoe || '#e9eceb');
    const HIP = 0.92;
    const gown = c.kind === 'gown';
    // alt gövde
    const lower = new GeoBag();
    let legsL = null, legsR = null;
    if (gown) {
      const sk = loft([{ y: 0.2, rx: 0.255 * tw, rz: 0.185 }, { y: 0.34, rx: 0.25 * tw, rz: 0.18 }, { y: 0.62, rx: 0.235 * tw, rz: 0.17 }, { y: HIP - 0.04, rx: 0.21 * tw, rz: 0.15 }], 22,
        (a, s, t) => 0.02 * Math.sin(a * 9 + t * 4) + 0.012 * Math.sin(a * 17 - t * 7));
      const gc = hex3(c.gown);
      lower.add(sk, null, null, (v) => { const a = Math.atan2(v.x, v.z); const f = 0.5 + 0.5 * Math.sin(a * 9 + (HIP - v.y) * 8); return darker(gc, 0.80 + 0.2 * f - 0.15 * sstep(0.45, 0.2, v.y)); });
      [-1, 1].forEach((s) => shoeGeo(lower, s * 0.1 * tw, shoe, tw));
      [-1, 1].forEach((s) => lower.add(new THREE.CylinderGeometry(0.055 * tw, 0.05 * tw, 0.2, 8), mtx(s * 0.1 * tw, 0.2, 0), pants));
    } else if (!c.walker) {
      [-1, 1].forEach((s) => addLeg(lower, s * 0.1 * tw, pants, shoe, tw, HIP));
    }
    if (lower.P.length) { const lowerMesh = new THREE.Mesh(lower.build(), lowerMatCache); lowerMesh.castShadow = true; lowerMesh.receiveShadow = true; root.add(lowerMesh); }
    if (c.walker) {
      [-1, 1].forEach((s) => {
        const lg = new THREE.Group(); lg.position.set(s * 0.1 * tw, HIP, 0); root.add(lg);
        const bag = new GeoBag(); addLeg(bag, 0, pants, shoe, tw, HIP);
        const geo = bag.build(); geo.translate(0, -HIP, 0);
        const mm = new THREE.Mesh(geo, lowerMatCache); mm.castShadow = true; mm.receiveShadow = true; lg.add(mm);
        (s < 0 ? (legsL = lg) : (legsR = lg));
      });
    }
    // gövde
    const hip = new THREE.Group(); hip.position.y = HIP; root.add(hip);
    const body = new GeoBag();
    const bc = hex3(gown ? c.gown : c.top || S.top);
    const secs = [
      { y: -0.14, rx: 0.19 * tw, rz: 0.125 }, { y: 0.0, rx: 0.20 * tw, rz: 0.13 }, { y: 0.17, rx: 0.176 * tw, rz: 0.115 }, { y: 0.33, rx: 0.2 * tw, rz: 0.128 },
      { y: 0.46, rx: 0.232 * tw, rz: 0.11 }, { y: 0.53, rx: 0.17 * tw, rz: 0.085 }, { y: 0.575, rx: 0.062, rz: 0.058 }, { y: 0.60, rx: 0.052, rz: 0.05 }
    ];
    const tg = loft(secs, 26, (a, s, t) => (gown ? 0.016 : 0.009) * Math.sin(a * 6 + t * 6) + 0.006 * Math.sin(a * 11 - t * 8 + 1));
    body.add(tg, null, null, (v) => {
      const a = Math.atan2(v.x, v.z); const f = 0.5 + 0.5 * Math.sin(a * 6 + (v.y + 0.14) * 9);
      let col = darker(bc, 0.84 + 0.2 * f);
      if (!gown && v.y > 0.45 && v.z > 0.02 && Math.abs(v.x) < (v.y - 0.44) * 0.85) col = darker(skin, 0.85);         // V yaka
      if (!gown && v.y > 0.55) col = mix3(col, darker(bc, 0.7), 0.5);
      if (v.y < -0.1 && !gown) col = darker(col, 0.88);
      return col;
    });
    // kimlik kartı ve ip
    if (!gown) {
      const bdg = hex3(S.badge || '#e9eceb');
      body.add(new THREE.BoxGeometry(0.052, 0.078, 0.004), mtx(0.085 * tw, 0.30, 0.134), bdg);
      body.add(new THREE.BoxGeometry(0.052, 0.014, 0.0045), mtx(0.085 * tw, 0.325, 0.1345), hex3(S.cap ? S.cap.color : '#2c8ea4'));
      body.add(new THREE.BoxGeometry(0.052, 0.014, 0.0045), mtx(0.085 * tw, 0.30, 0.1345), [0.35, 0.4, 0.45]);
      body.add(new THREE.BoxGeometry(0.008, 0.2, 0.004), mtx(0.06 * tw, 0.43, 0.118, 0, 0, -0.25), hex3(S.cap ? S.cap.color : '#2c8ea4'));
      if (c.steto) body.add(new THREE.TorusGeometry(0.085, 0.006, 6, 18, Math.PI * 1.4), mtx(0, 0.52, 0.01, 1.5, 0, -0.2), [0.08, 0.09, 0.1]);
    } else {
      body.add(new THREE.BoxGeometry(0.03, 0.02, 0.01), mtx(0, 0.4, -0.125), darker(bc, 0.8));
    }
    const bodyMesh = new THREE.Mesh(body.build(), bodyMat); bodyMesh.castShadow = true; bodyMesh.receiveShadow = true; hip.add(bodyMesh);
    // kafa
    const neck = new THREE.Group(); neck.position.set(0, 0.585, 0.0); hip.add(neck);
    const H = makeHead(c.id, { nW: c.nW || 60, nH: c.nH || 48 });
    H.group.position.set(0, 0.145, 0.012); neck.add(H.group);
    if (c.visor) {
      const vis = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1), new THREE.MeshStandardMaterial({ color: 0xcfeef4, transparent: true, opacity: 0.16, roughness: 0.05, depthWrite: false }));
      vis.position.set(0, 0.03, 0.125); vis.rotation.x = -0.1; vis.castShadow = false; H.group.add(vis);
    }
    if (c.loupes) {
      const lg = new GeoBag();
      [-1, 1].forEach((s) => lg.add(new THREE.CylinderGeometry(0.012, 0.012, 0.03, 8), mtx(s * 0.03, 0.002, 0.11, Math.PI / 2, 0, 0), [0.1, 0.1, 0.12]));
      lg.add(new THREE.BoxGeometry(0.17, 0.004, 0.004), mtx(0, 0.024, 0.1), [0.1, 0.1, 0.12]);
      const lm = new THREE.Mesh(lg.build(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.4 })); H.group.add(lm);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 0.76, 0.68) })); lamp.position.set(0, 0.058, 0.115); H.group.add(lamp);
    }
    const handCol = c.bare ? S.skin : (c.glove || '#a89c84');
    const sleeveCol = gown ? c.gown : (c.top || S.top);
    const arms = [-1, 1].map((s) => ({ s, sh: new V3(s * 0.222 * tw, 0.49, -0.005), up: new V3(), el: new V3(), wr: new V3(), tgt: new V3(), wt: 0, dir: new V3(0, -1, 0), grip: 0 }));
    const rs = rngf(c.seed * 17 + 3);
    return {
      key, id: c.id, cfg: c, S, root, hip, neck, head: H, legsL, legsR, arms, tw, sc, gown, seed: c.seed, L1: 0.30, L2: 0.29,
      sleeve: sleeveCol, handCol, forearm: gown ? sleeveCol : S.skin, rs,
      pos: new V3(c.x, 0, c.z), yaw: c.yaw || 0, yawT: c.yaw || 0, hy: 0, hx: 0, gaze: new V3(), gz: new V3(), lookT: new V3(), lookUntil: 0, lookKind: 'work',
      blinkAt: 1 + rs() * 3, blinkT: -1, saccAt: 0.5, sacc: new THREE.Vector2(), open: 1, brow: new THREE.Vector2(), walkPh: 0, speed: 0, lean: 0, leanS: 0, w: { work: 0, relax: 0 },
      behavior: c.behavior || 'idle', path: null, pathI: 0, wait: 0, present: true, handBusy: [0, 0], breath: rs() * 6, shiftPh: rs() * 6, tool: !!c.tool,
      over: null, bag: { ph: 0 }, talkUntil: 0, talkAmp: 0, attending: false
    };
  }

  const people = {
    cerrah: makePerson('cerrah', { id: 'mustafa', kind: 'gown', gown: '#2b7a6e', pants: '#2a6b78', x: -0.58, z: -1.52, yaw: 1.12, scale: 1.0, w: 1.0, seed: 1, visor: true, loupes: true, tool: true, behavior: 'op', glove: '#a89c84' }),
    asistan: makePerson('asistan', { id: 'asistan', kind: 'gown', gown: '#338a7b', pants: '#2a6b78', x: 0.62, z: -1.62, yaw: -1.12, scale: 0.97, w: 0.97, seed: 2, visor: true, tool: true, behavior: 'op', glove: '#a89c84' }),
    hemsire: null,
    scrub: makePerson('scrub', { id: 'scrub', kind: 'gown', gown: '#2f8d7b', pants: '#266d72', x: -0.05, z: -3.12, yaw: 0.12, scale: 0.94, w: 0.92, seed: 3, behavior: 'scrub', glove: '#a89c84' }),
    tekniker: makePerson('tekniker', { id: 'hasan', kind: 'scrub', top: '#2c8ea4', pants: '#2c8ea4', x: -1.9, z: -0.98, yaw: 0.85, scale: 1.04, w: 1.08, seed: 4, bare: true, walker: true, steto: true, behavior: 'tech', shoe: '#e9eceb' }),
    sevgi: makePerson('sevgi', { id: 'sevgi', kind: 'scrub', top: '#3d6b4a', pants: '#3d6b4a', x: -3.0, z: -2.6, yaw: 1.5, scale: 0.94, w: 0.92, seed: 5, bare: true, walker: true, behavior: 'circ', shoe: '#d96b8d' }),
    elif: makePerson('elif', { id: 'elif', kind: 'scrub', top: '#2f7f86', pants: '#2f7f86', x: -3.05, z: -2.6, yaw: 1.5, scale: 0.95, w: 0.9, seed: 6, bare: true, walker: true, steto: true, behavior: 'resident', shoe: '#f4f4ef' })
  };
  people.hemsire = people.sevgi;      // project('hemsire') -> Sevgi (UI: sevgi -> 'hemsire')
  const LIST = ['cerrah', 'asistan', 'scrub', 'tekniker', 'sevgi', 'elif'];
  LIST.forEach((k) => { people[k].root.visible = true; });
  people.elif.present = false; people.elif.root.visible = false;
  people.elif.pos.set(-3.05, 0, -2.6);

  /* ---------- yürüyüş yolları ---------- */
  const DOOR = new V3(-3.05, 0, -2.6);
  const ELIF_PATH = [DOOR.clone(), new V3(-2.5, 0, -1.9), new V3(-2.45, 0, 0.5), new V3(-0.5, 0, 0.55), new V3(0.7, 0, 0.5), new V3(1.0, 0, -0.5)];
  const SEVGI_ATTEND = new V3(1.35, 0, -2.75);
  const SEVGI_WP = [
    { p: new V3(-2.7, 0, -3.3), yaw: 3.14, act: 'shelf', t: 6 }, { p: new V3(1.7, 0, -3.62), yaw: 3.14, act: 'board', t: 9 },
    { p: new V3(2.85, 0, -1.9), yaw: 1.57, act: 'cabinet', t: 7 }, { p: new V3(0.9, 0, -3.5), yaw: 3.0, act: 'watch', t: 5 },
    { p: new V3(-2.85, 0, -2.6), yaw: -1.57, act: 'door', t: 8 }, { p: new V3(-1.9, 0, -3.4), yaw: 3.14, act: 'watch', t: 4 }
  ];

  /* ---------- hedefler ---------- */
  const tmp = new V3(), tmp2 = new V3(), tmp3 = new V3(), tmp4 = new V3();
  function solveArm(p, a, target, wt, pole) {
    // hedef dünya -> hip yerel. wt: 0 = dinlenme, 1 = hedef
    const hip = p.hip;
    const rest = tmp.set(a.s * 0.235 * p.tw, -0.12 + Math.abs(a.swing || 0) * 0.03, 0.07 + (a.swing || 0) * 0.2);
    const loc = hip.worldToLocal(tmp2.copy(target));
    const T = tmp3.copy(rest).lerp(loc, wt);
    const D = tmp4.subVectors(T, a.sh);
    let dist = D.length(); const maxR = (p.L1 + p.L2) * 0.992;
    if (dist > maxR) { D.multiplyScalar(maxR / dist); dist = maxR; }
    dist = Math.max(dist, 0.12);
    const dir = D.clone().multiplyScalar(1 / Math.max(D.length(), 1e-5));
    const aa = (p.L1 * p.L1 - p.L2 * p.L2 + dist * dist) / (2 * dist), hh = Math.sqrt(Math.max(0, p.L1 * p.L1 - aa * aa));
    const pl = pole.clone(); pl.addScaledVector(dir, -pl.dot(dir)).normalize();
    const el = a.sh.clone().addScaledVector(dir, aa).addScaledVector(pl, hh);
    const wr = a.sh.clone().add(D);
    a.upL = a.sh; a.elL = el; a.wrL = wr; a.dirL = wr.clone().sub(el).normalize();
    return a;
  }
  function emitArm(p, a) {
    const hip = p.hip;
    const sh = hip.localToWorld(a.sh.clone()), el = hip.localToWorld(a.elL.clone()), wr = hip.localToWorld(a.wrL.clone());
    const sk = p.sc;
    const bare = p.cfg.bare;
    setLimb(sh, el, 0.043 * sk * p.tw * 0.95, p.sleeve);
    setLimb(el, wr, 0.036 * sk, bare ? p.S.skin : p.sleeve);
    setJoint(el, 0.040 * sk, bare ? p.S.skin : p.sleeve);
    setJoint(sh, 0.048 * sk * p.tw * 0.9, p.sleeve);
    const dir = wr.clone().sub(el).normalize();
    const hp = wr.clone().addScaledVector(dir, 0.012);
    const upv = a.palmUp || UPV;
    const hsc = 1.0;
    setHand(hp, dir, a.s, p.handCol, upv);
    a.wrW = wr; a.dirW = dir;
  }

  /* ---------- ana güncelleme ---------- */
  let inited = false;
  const FIELD = A.field, CHEST = A.chest;
  const camPos = new V3();
  function setLook(p, kind, pos, dur, T) { p.lookKind = kind; p.lookT.copy(pos); p.lookUntil = T + dur; }

  function stepPath(p, dt, speed) {
    // yol boyunca yürü; bitince true
    if (!p.path || p.pathI >= p.path.length) { p.speed += (0 - p.speed) * (1 - Math.exp(-dt * 6)); return true; }
    const tg = p.path[p.pathI];
    const dx = tg.x - p.pos.x, dz = tg.z - p.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.06) { p.pathI++; return p.pathI >= p.path.length; }
    const sp = speed * Math.min(1, d / 0.35 + 0.35);
    p.speed += (sp - p.speed) * (1 - Math.exp(-dt * 5));
    p.pos.x += dx / d * p.speed * dt; p.pos.z += dz / d * p.speed * dt;
    p.yawT = Math.atan2(dx, dz);
    return false;
  }
  function angDiff(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }

  function update(dt, T, v, st) {
    nL = nJ = nHP = nHN = nT = 0;
    const ph = v.phase || 'bekliyor';
    const working = ph === 'insizyon' || ph === 'acik' || ph === 'kontrol' || ph === 'splenektomi' || ph === 'kapama';
    const urgency = ph === 'acik' ? 1 : ph === 'splenektomi' ? 0.55 : ph === 'bitti' ? 0 : working ? 0.3 : 0;
    const al = v.alarmLvl || 0;
    camera.getWorldPosition(camPos);
    const cpr = !!v.cpr;
    const elifHere = !!(v.helper && v.helper.present);
    const E = people.elif, Hs = people.tekniker, Sg = people.sevgi;
    // Elif: gelince kapıdan yürü
    if (elifHere && !E.present) {
      E.present = true; E.root.visible = true;
      if (!inited) { E.pos.set(1.0, 0, -0.5); E.yaw = E.yawT = -1.35; E.arrived = true; }
      else { E.pos.copy(DOOR); E.yaw = E.yawT = 1.5; E.path = ELIF_PATH; E.pathI = 1; E.arrived = false; }
    }
    inited = true;
    if (!elifHere && E.present) { E.present = false; E.root.visible = false; }
    const compressor = cpr ? (elifHere && E.arrived ? E : Hs) : null;

    LIST.forEach((k) => {
      const p = people[k];
      if (!p.present) return;
      const roleOp = p.behavior === 'op', S = p.S;
      // ---- konum / davranış ----
      let walkSpeed = 0, moving = false;
      const kt = p.key;
      let tw = 0, tr = 0;
      if (kt === 'cerrah' || kt === 'asistan') {
        tw = working ? 1 : 0; tr = ph === 'bitti' ? 1 : 0;
        const back = ph === 'bitti' ? 0.3 : 0;
        const tx = (kt === 'cerrah' ? -0.58 - back : 0.62 + back);
        p.pos.x += (tx - p.pos.x) * (1 - Math.exp(-dt * 2));
        p.yawT = (kt === 'cerrah' ? 1.12 : -1.12) * (working ? 1.08 : 1.0);
      } else if (kt === 'scrub') {
        tw = working || ph === 'bekliyor' ? 1 : 0.5; tr = 0;
      } else if (kt === 'tekniker') {
        if (p.over && p.over.pos) p.path = p.over.pos;
        let home = new V3(-1.9, 0, -0.98);
        if (compressor === Hs) home = new V3(-0.66, 0, -1.2);
        else if (p.over && p.over.stand) home = p.over.stand;
        if (p.hold) home = p.hold;
        p.path = [home]; p.pathI = 0;
        const d = Math.hypot(home.x - p.pos.x, home.z - p.pos.z);
        stepPath(p, dt, 1.35); moving = d > 0.08;
        if (!moving) p.yawT = compressor === Hs ? 1.5 : (p.over && p.over.yaw != null ? p.over.yaw : 0.85);
      } else if (kt === 'sevgi') {
        if (p.wp == null) { p.wp = 0; p.wait = 3; p.wact = 'door'; p.path = [SEVGI_WP[0].p]; p.pathI = 0; p.pos.set(-3.0, 0, -2.6); }
        const attend = al >= 2 || cpr;
        if (attend) {
          // alarm: gezinmeyi bırak, masanın başucuna yakın dur ve izle
          p.attending = true; p.wact = 'attend';
          p.path = [SEVGI_ATTEND]; p.pathI = 0; const d = Math.hypot(SEVGI_ATTEND.x - p.pos.x, SEVGI_ATTEND.z - p.pos.z);
          stepPath(p, dt, 1.25); moving = d > 0.08;
          if (!moving) p.yawT = -0.7;
        } else {
        if (p.attending) { p.attending = false; p.path = [SEVGI_WP[p.wp % SEVGI_WP.length].p]; p.pathI = 0; p.wait = 1.5; }
        const done = stepPath(p, dt, 0.95); moving = !done;
        if (done) {
          const w = SEVGI_WP[p.wp % SEVGI_WP.length];
          p.yawT = w.yaw; p.wait -= dt; p.wact = w.act;
          if (p.wait <= 0) { p.wp = (p.wp + 1) % SEVGI_WP.length; const nw = SEVGI_WP[p.wp]; p.path = [nw.p]; p.pathI = 0; p.wait = nw.t + p.rs() * 4; }
        }
        }
      } else if (kt === 'elif') {
        let dest = null, destYaw = -1.35;
        if (!E.arrived) { const done = stepPath(p, dt, 1.25); moving = !done; if (done) E.arrived = true; }
        else {
          dest = new V3(1.0, 0, -0.5);
          if (cpr) { dest = new V3(0.62, 0, -1.02); destYaw = -1.5; }
          else if (v.helper && v.helper.busy) {
            const lb = String(v.helper.busy.label || '').toLowerCase();
            if (/arter/.test(lb)) dest = new V3(0.62, 0, -0.95);
            else if (/kan merkez/.test(lb)) dest = DOOR.clone().add(new V3(0.5, 0, 0.0));
            else if (/sıvı/.test(lb)) dest = new V3(0.95, 0, -0.35);
            else if (/örnek/.test(lb)) dest = new V3(0.62, 0, -0.95);
          }
          if (p.over && p.over.stand) dest = p.over.stand;
          const d = Math.hypot(dest.x - p.pos.x, dest.z - p.pos.z);
          p.path = [dest]; p.pathI = 0; stepPath(p, dt, 1.2); moving = d > 0.08;
          if (!moving) p.yawT = destYaw;
        }
      }
      p.w.work += (tw - p.w.work) * (1 - Math.exp(-dt * 2.2));
      p.w.relax += (tr - p.w.relax) * (1 - Math.exp(-dt * 2.2));
      // yaw
      p.yaw += angDiff(p.yaw, p.yawT) * (1 - Math.exp(-dt * (moving ? 7 : 3.5)));
      // ---- kök ----
      const sway = Math.sin(T * 0.31 + p.shiftPh) * 0.012 * (moving ? 0 : 1);
      const bobY = moving ? Math.abs(Math.sin(p.walkPh)) * 0.014 : 0;
      if (moving || p.speed > 0.05) p.walkPh += dt * (3.2 + p.speed * 3.2);
      p.root.position.set(p.pos.x + Math.cos(p.yaw) * sway, bobY, p.pos.z - Math.sin(p.yaw) * sway);
      p.root.rotation.y = p.yaw;
      const stride = clamp(p.speed / 1.2, 0, 1);
      if (p.legsL) { p.legsL.rotation.x = Math.sin(p.walkPh) * 0.5 * stride; p.legsR.rotation.x = -Math.sin(p.walkPh) * 0.5 * stride; }
      // ---- gövde ----
      const isCompressor = compressor === p;
      let lean = (kt === 'tekniker' || kt === 'sevgi' || kt === 'elif' ? 0.03 : 0.06) + p.w.work * (0.24 + urgency * 0.14);
      if (isCompressor) lean = 0.62 + Math.sin(cprPhase(st) * Math.PI) * 0.06;
      if (p.over && p.over.lean != null) lean = p.over.lean;
      p.leanS += (lean - p.leanS) * (1 - Math.exp(-dt * (isCompressor ? 9 : 3)));
      const breath = Math.sin(T * 1.6 + p.breath);
      p.hip.rotation.x = p.leanS + breath * 0.006;
      p.hip.rotation.y = Math.sin(T * 0.33 + p.seed * 3) * 0.03 * (1 - p.w.work);
      p.hip.rotation.z = sway * 1.4 + (moving ? Math.sin(p.walkPh) * 0.03 : 0);
      p.hip.scale.set(1 + breath * 0.004, 1 + breath * 0.004, 1 + breath * 0.007);
      p.root.updateMatrixWorld(true);
      p.hip.updateMatrixWorld(true);

      // ---- bakış hedefi ----
      let want = null, wkind = 'work';
      if (p.over && p.over.look) { want = p.over.look; wkind = 'act'; }
      else if (isCompressor) { want = A.patientHead; wkind = 'pt'; }
      else if (T > p.lookUntil) {
        // yeni hedef seç
        const r = p.rs();
        if (al >= 2 && r < 0.75 && kt !== 'scrub') setLook(p, 'mon', A.monitor, 1.6 + p.rs() * 1.4, T);
        else if (roleOp && p.w.work > 0.5) { if (kt === 'cerrah' && r > 0.9) setLook(p, 'cam', camPos, 1.4, T); else if (r > 0.85) setLook(p, 'mon', A.monitor, 1.0, T); else setLook(p, 'work', FIELD, 3 + p.rs() * 4, T); }
        else if (kt === 'scrub') { if (r > 0.82) setLook(p, 'cam', camPos, 1.3, T); else if (r > 0.6) setLook(p, 'mon', A.monitor, 1, T); else setLook(p, 'tray', A.mayo, 2 + p.rs() * 3, T); }
        else if (kt === 'tekniker') { if (r > 0.75) setLook(p, 'cam', camPos, 1.6, T); else if (r > 0.45) setLook(p, 'mon', A.monitor, 2, T); else if (r > 0.2) setLook(p, 'pt', A.patientHead, 2.5, T); else setLook(p, 'mach', A.machineTop, 1.8, T); }
        else if (kt === 'sevgi') { if (moving) setLook(p, 'ahead', tmp.set(p.pos.x + Math.sin(p.yaw) * 2, 1.45, p.pos.z + Math.cos(p.yaw) * 2), 1.5, T); else if (p.wact === 'board') setLook(p, 'board', A.board, 3, T); else if (r > 0.7) setLook(p, 'cam', camPos, 1.5, T); else setLook(p, 'pt', FIELD, 2, T); }
        else if (kt === 'elif') { if (moving) setLook(p, 'ahead', tmp.set(p.pos.x + Math.sin(p.yaw) * 2, 1.45, p.pos.z + Math.cos(p.yaw) * 2), 1.2, T); else if (r > 0.8) setLook(p, 'cam', camPos, 1.4, T); else if (r > 0.45) setLook(p, 'mon', A.monitor, 1.8, T); else setLook(p, 'pt', A.patientHead, 2.2, T); }
        else setLook(p, 'work', FIELD, 3, T);
        if (ph === 'bitti' && roleOp) setLook(p, 'mon', A.monitor, 3, T);
      }
      const lt = want || p.lookT;
      // başı çevir
      const nk = p.neck;
      const loc = tmp.copy(lt); p.hip.worldToLocal(loc); loc.y -= 0.6 + 0.145 * 0.7; loc.x -= 0;
      const yawW = Math.atan2(loc.x, loc.z), pitchW = Math.atan2(loc.y, Math.hypot(loc.x, loc.z));
      const yawC = clamp(yawW, -1.25, 1.25), pitchC = clamp(pitchW, -0.8, 0.5);
      const hyT = yawC * 0.72, hxT = -pitchC * 0.8 + (isCompressor ? 0.2 : 0) - p.leanS * 0.5 + 0.02;
      p.hy += (hyT - p.hy) * (1 - Math.exp(-dt * 4.2));
      p.hx += (hxT - p.hx) * (1 - Math.exp(-dt * 4.2));
      p.talkAmp += ((p.talkUntil > T ? 1 : 0) - p.talkAmp) * (1 - Math.exp(-dt * 6));
      const ta = p.talkAmp;
      nk.rotation.y = p.hy + Math.sin(T * 3.1 + p.seed) * 0.05 * ta; nk.rotation.x = p.hx + Math.sin(T * 6.5 + p.seed * 2) * 0.03 * ta; nk.rotation.z = Math.sin(T * 0.4 + p.seed) * 0.012;
      // gözler: kalan açı
      const resY = clamp(yawW - p.hy - 0, -0.5, 0.5) / 0.5, resX = clamp((-pitchW - (p.hx + p.leanS * 0.5)) * -1, -0.5, 0.5) / 0.5;
      p.gz.set(resY, clamp(pitchW - (-p.hx + p.leanS * 0.0) * 0, -0.7, 0.7) * 0.0 + clamp((pitchW + p.hx - 0.02 + p.leanS * 0.5) * 1.2, -1, 1), 0);
      // saccade
      if (T > p.saccAt) { p.saccAt = T + 0.6 + p.rs() * 2.2; p.sacc.set((p.rs() - 0.5) * 0.18, (p.rs() - 0.5) * 0.12); }
      p.gaze.x += ((p.gz.x + p.sacc.x) - p.gaze.x) * (1 - Math.exp(-dt * 16));
      p.gaze.y += ((p.gz.y + p.sacc.y) - p.gaze.y) * (1 - Math.exp(-dt * 16));
      // göz kırpma
      if (p.blinkT < 0 && T > p.blinkAt) { p.blinkT = 0; }
      let open = 1;
      if (p.blinkT >= 0) { p.blinkT += dt; const u = p.blinkT / 0.17; open = u < 0.4 ? 1 - u / 0.4 : u < 1 ? (u - 0.4) / 0.6 : 1; if (u >= 1) { p.blinkT = -1; p.blinkAt = T + 1.8 + p.rs() * 4.5; if (p.rs() > 0.8) p.blinkAt = T + 0.25; } }
      open *= 1 - 0.28 * clamp(-p.gaze.y * 0.7, 0, 1) - 0.1 * clamp(p.hx, 0, 1);
      if (p.over && p.over.squint) open *= 0.75;
      const U = p.head.U;
      U.uOpen.value = clamp(open, 0, 1); U.uGaze.value.set(clamp(p.gaze.x, -1, 1), clamp(p.gaze.y, -1, 1));
      // kaş ifadesi
      let bl = 0, bt = 0;
      if (kt === 'cerrah') { bt = -0.28; bl = -0.05; } else if (kt === 'tekniker') { bt = 0.12; bl = 0.05; }
      if (al >= 2) { bt = 0.55; bl = 0.35 + (al >= 3 ? 0.25 : 0); if (kt === 'cerrah') { bt = -0.1; bl = 0.1; } }
      if (p.lookKind === 'cam') bl += 0.25;
      bl += 0.2 * ta; bt += 0.12 * ta;
      if (p.over && p.over.brow) { bl = p.over.brow[0]; bt = p.over.brow[1]; }
      p.brow.x += (bl - p.brow.x) * (1 - Math.exp(-dt * 5)); p.brow.y += (bt - p.brow.y) * (1 - Math.exp(-dt * 5));
      U.uBrow.value.set(p.brow.x, p.brow.y);
      U.uPupil.value = al >= 3 ? 1.35 : 1;

      // ---- kollar ----
      armBehavior(p, k, T, dt, v, ph, urgency, moving, isCompressor, st);
      p.arms.forEach((a) => { emitArm(p, a); });
    });
    limbs.count = nL; joints.count = nJ; handsP.count = nHP; handsN.count = nHN; tools.count = nT;
    [limbs, joints, handsP, handsN, tools].forEach((m) => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
    st.compressor = compressor;
  }
  function cprPhase(st) { return st && st.cprPh != null ? st.cprPh : 0; }

  /* kol davranışı: dünya hedefleri üretir, solveArm çağırır */
  const w1 = new V3(), w2 = new V3(), pole = new V3();
  function setArm(p, a, target, wt, polev) {
    pole.copy(polev || tmp4.set(a.s * 0.5, -0.8, 0.15));
    solveArm(p, a, target, wt, pole);
  }
  const _gp = new V3();
  function armBehavior(p, k, T, dt, v, ph, urgency, moving, isCompressor, st) {
    armBehavior0(p, k, T, dt, v, ph, urgency, moving, isCompressor, st);
    // konuşma: serbest kişinin bir eli göğüs hizasında küçük bir jest yapar
    const ta = p.talkAmp;
    if (ta > 0.05 && !isCompressor && !moving && !(p.over && p.over.hands) && p.key !== 'cerrah' && p.key !== 'asistan') {
      const a = p.arms[1], s = Math.sin(T * 4.2 + p.seed);
      _gp.set(0.12 + s * 0.03, 1.2 + Math.sin(T * 2.6) * 0.03, 0.3); p.hip.parent.localToWorld(_gp);
      setArm(p, a, _gp, ta * 0.75, pole.set(0.6, -0.8, 0.1));
    }
  }
  function armBehavior0(p, k, T, dt, v, ph, urgency, moving, isCompressor, st) {
    const [aN, aP] = p.arms;   // aN: s=-1, aP: s=+1
    const swing = moving ? Math.sin(p.walkPh) * clamp(p.speed / 1.0, 0, 1) : 0;
    aP.swing = swing; aN.swing = -swing;
    if (p.over && p.over.hands) {
      p.arms.forEach((a, i) => { const h = p.over.hands[i]; if (h && h.pos) setArm(p, a, h.pos, h.w == null ? 1 : h.w); else setArm(p, a, rest(p, a, T, moving), 0); });
      return;
    }
    if (isCompressor) {
      const depth = 0.032 * Math.pow(Math.abs(Math.sin(cprPhase(st) * Math.PI)), 0.7);
      const cy = (st.chestY || 1.1) - depth;
      w1.set(CHEST.x + 0.015, cy + 0.045, CHEST.z); w2.set(CHEST.x - 0.015, cy + 0.045, CHEST.z - 0.02);
      const poleLock = tmp4.set(0, -0.2, -0.9);
      setArm(p, aP, w1, 1, poleLock); setArm(p, aN, w2, 1, poleLock);
      aP.palmUp = aN.palmUp = new V3(0, 1, 0);
      return;
    }
    const kt = p.key;
    if (kt === 'cerrah' || kt === 'asistan') {
      const dom = kt === 'cerrah' ? aN : aP, off = kt === 'cerrah' ? aP : aN, sgn = kt === 'cerrah' ? 1 : -1;
      const wk = p.w.work, rx = p.w.relax;
      let sp = 0.9 + urgency * 1.5, amp = 0.02 + urgency * 0.035;
      const t2 = T * sp * 2.2 + p.seed * 1.7;
      const F = A.field;
      let dx = 0, dz = 0, dy = 0;
      if (ph === 'insizyon') { dz = Math.sin(T * 0.7) * 0.07 * (kt === 'cerrah' ? 1 : 0.2); dx = 0.0; dy = 0.0; }
      else if (ph === 'kapama') { dx = Math.cos(t2 * 1.6) * 0.012; dz = Math.sin(t2 * 1.6) * 0.012 + Math.sin(T * 0.4) * 0.05; dy = Math.abs(Math.sin(t2 * 1.6)) * 0.02; }
      else { dx = Math.cos(t2) * amp; dz = Math.sin(t2) * amp * 1.2; dy = Math.sin(t2 * 2.3) * amp * 0.5; }
      const wide = ph === 'acik' || ph === 'splenektomi' ? 0.1 : 0.05;
      w1.set(F.x - sgn * 0.02 + dx, F.y + 0.07 + dy, F.z + (kt === 'cerrah' ? 0.02 : -0.03) + dz);
      w2.set(F.x - sgn * 0.1 + Math.sin(t2 * 0.8 + 1) * amp * 0.6, F.y + 0.075 + Math.sin(t2 * 1.4) * amp * 0.5, F.z + (kt === 'cerrah' ? -0.09 : 0.1) + Math.cos(t2 * 0.9) * amp);
      if (v.alarmLvl >= 3 && wk > 0.5) { w1.y += 0.04; }
      // bekleme: eller göğüs önünde kenetli
      const fold = tmp2.set(0, 0, 0);
      const cx = p.root.position.x, cz = p.root.position.z;
      const fwd = new V3(Math.sin(p.yaw), 0, Math.cos(p.yaw)), rgt = new V3(fwd.z, 0, -fwd.x);
      const clasp = new V3(cx, 1.17 + Math.sin(T * 1.6 + p.seed) * 0.003, cz).addScaledVector(fwd, 0.2 * p.sc).addScaledVector(rgt, -dom.s * 0.03);
      const clasp2 = clasp.clone().addScaledVector(rgt, 0.04 * dom.s);
      const wkA = wk;
      const tD = w1.clone().lerp(clasp, 1 - wkA), tO = w2.clone().lerp(clasp2, 1 - wkA);
      const wtT = Math.max(wk, 1 - rx);
      setArm(p, dom, tD, wtT, pole.set(dom.s * 0.5, -0.8, -0.1)); setArm(p, off, tO, wtT, tmp4.set(off.s * 0.5, -0.8, -0.1));
      dom.palmUp = off.palmUp = undefined;
      if (wk > 0.4 && p.tool) { const dd = dom.dirW || new V3(0, -1, 0); setTool(dom.wrW ? dom.wrW.clone().addScaledVector(dom.dirW, 0.1) : w1, new V3(dom.dirW.x * 0.6 + sgn * -0.2, -0.7, dom.dirW.z * 0.6)); }
      return;
    }
    if (kt === 'scrub') {
      const cyc = (Math.sin(T * 0.5 + 1) > 0.65) ? 1 : 0;
      const m = A.mayo;
      const f = new V3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
      w1.set(m.x + 0.12 + Math.cos(T * 1.2) * 0.02, m.y + 0.07 + Math.sin(T * 1.9) * 0.008, m.z + 0.02 + Math.sin(T * 1.2) * 0.02);
      w2.set(m.x - 0.12 + Math.cos(T * 0.9) * 0.02, m.y + 0.07, m.z + 0.04);
      if (cyc) { w1.set(A.field.x + 0.3, A.field.y + 0.3, A.field.z - 0.7).lerp(w1, 0.0); w1.set(m.x + 0.35, m.y + 0.2, m.z + 0.45); }
      setArm(p, aP, w1, 1, pole.set(0.6, -0.7, -0.1)); setArm(p, aN, w2, 1, tmp4.set(-0.6, -0.7, -0.1));
      aP.palmUp = aN.palmUp = undefined;
      return;
    }
    if (kt === 'tekniker') {
      const mt = A.machineTop;
      const cart = A.cart;
      let t1 = null, t2 = null;
      if (moving) { t1 = null; }
      // boşta: bir el makine üstünde, diğer el yanda; arada düğmeye uzan
      const fid = Math.sin(T * 0.23 + 1) > 0.7;
      w1.set(mt.x + 0.1, mt.y + 0.03, mt.z + 0.12);
      if (fid) w1.set(A.knob.x, A.knob.y, A.knob.z);
      aP.palmUp = aN.palmUp = undefined;
      if (moving) { setArm(p, aP, rest(p, aP, T, true), 0, pole.set(0.6, -0.8, 0)); setArm(p, aN, rest(p, aN, T, true), 0, tmp4.set(-0.6, -0.8, 0)); }
      else { setArm(p, aP, w1, 0.55 + (fid ? 0.45 : 0), pole.set(0.6, -0.8, 0.1)); setArm(p, aN, rest(p, aN, T, false), 0, tmp4.set(-0.6, -0.8, 0)); }
      return;
    }
    if (kt === 'sevgi' || kt === 'elif') {
      aP.palmUp = aN.palmUp = undefined;
      const wact = p.wact;
      if (kt === 'sevgi' && !moving && wact === 'board') {
        const b = A.board;
        w1.set(b.x + Math.sin(T * 1.4) * 0.15, b.y + Math.sin(T * 3) * 0.02, b.z + 0.1);
        setArm(p, aP, w1, 1, pole.set(0.7, -0.4, -0.3)); setArm(p, aN, rest(p, aN, T, false), 0, tmp4.set(-0.6, -0.8, 0));
      } else if (kt === 'sevgi' && !moving && wact === 'cabinet') {
        w1.set(3.05, 1.3 + Math.sin(T * 0.8) * 0.05, -1.9 + Math.sin(T * 0.4) * 0.1);
        setArm(p, aN, w1, 1, tmp4.set(-0.6, -0.4, 0)); setArm(p, aP, rest(p, aP, T, false), 0, pole.set(0.6, -0.8, 0));
      } else if (kt === 'sevgi' && !moving && wact === 'door') {
        setArm(p, aP, rest(p, aP, T, false), 0, pole.set(0.6, -0.8, 0)); setArm(p, aN, rest(p, aN, T, false), 0, tmp4.set(-0.6, -0.8, 0));
      } else if (kt === 'elif' && !moving && p.arrived) {
        const near = A.armPort;
        w1.set(near.x - 0.04, near.y + 0.1, near.z + 0.05 + Math.sin(T * 0.9) * 0.01);
        const busy = v.helper && v.helper.busy;
        if (busy) { w1.set(near.x - 0.08 + Math.sin(T * 2.2) * 0.02, near.y + 0.1, near.z + 0.05); setArm(p, aP, w1, 1, pole.set(0.6, -0.5, -0.2)); }
        else setArm(p, aP, rest(p, aP, T, false), 0, pole.set(0.6, -0.8, 0));
        setArm(p, aN, rest(p, aN, T, false), 0, tmp4.set(-0.6, -0.8, 0));
      } else {
        setArm(p, aP, rest(p, aP, T, moving), 0, pole.set(0.6, -0.8, 0)); setArm(p, aN, rest(p, aN, T, moving), 0, tmp4.set(-0.6, -0.8, 0));
      }
      return;
    }
    p.arms.forEach((a) => setArm(p, a, rest(p, a, T, moving), 0));
  }
  const _rest = new V3();
  function rest(p, a, T, moving) {
    // dinlenme: sadece yerel (wt=0 olduğunda kullanılmaz ama hedef gerekli)
    const sw = moving ? Math.sin(p.walkPh + (a.s > 0 ? 0 : Math.PI)) : 0;
    return _rest.set(0, 1, 0).copy(p.hip.localToWorld(tmp2.set(a.s * 0.235 * p.tw, -0.12 + sw * 0.0, 0.08 + sw * 0.18)));
  }

  /* mevcut walk salınımı için rest wt=0 durumunda yerel kol sallanması */
  const _origSolve = solveArm;

  function project(name, out) {
    let p;
    if (name === 'cerrah') p = people.cerrah; else if (name === 'tekniker') p = people.tekniker;
    else if (name === 'hemsire' || name === 'sevgi') p = people.sevgi; else if (name === 'asistan') p = people.elif.present ? people.elif : people.asistan;
    else if (name === 'elif') p = people.elif; else if (name === 'scrub') p = people.scrub; else if (name === 'kerem') p = people.asistan;
    else return null;
    p.head.group.getWorldPosition(out); out.y += 0.2;
    return out;
  }

  /* konuşma: kişi ~2 sn jest yapar, diğerleri ona bakar. Bilinmeyen id: sessizce yok sayılır. */
  const SPEAK_MAP = { hasan: 'tekniker', tekniker: 'tekniker', elif: 'elif', asistan: 'elif', mustafa: 'cerrah', cerrah: 'cerrah', sevgi: 'sevgi', hemsire: 'sevgi', kerem: 'asistan', scrub: 'scrub', fatma: 'scrub' };
  const _sp = new V3();
  function speak(id, T, dur) {
    const key = SPEAK_MAP[String(id || '').toLowerCase()]; if (!key) return false;
    let sp = people[key]; if (!sp || !sp.present) return false;
    const d = dur || 2.2;
    sp.talkUntil = T + d;
    sp.head.group.getWorldPosition(_sp);
    LIST.forEach((k) => { const o = people[k]; if (o === sp || !o.present) return; if (o.over && o.over.look) return; if (o.lookKind === 'act' && o.lookUntil > T) return; setLook(o, 'spk', _sp, d * 0.8 + o.rs() * 0.4, T); });
    return true;
  }
  return { people, A, update, project, speak, setLook, pools: { limbs, joints, handsP, handsN, tools }, ELIF_PATH, DOOR, sheets: SHEET };
}
