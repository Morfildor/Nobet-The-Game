/* scene.act(cmd): komuta bağlı kısa animasyonlar, kalıcı durum props'ları (view'dan türetilir) ve oyuncu elleri.
 * Prensip: kalıcı görünüm yalnızca view'dan; act() üstüne geçici hareket ekler. Hiçbir ipucu gizli hasta durumuna bağlı değildir. */
import * as THREE from 'three';
import { V3, TAU, clamp, lerp, sstep, hex3, cvs, ctex } from './core.js';
import { handGeo } from './people.js';

const UPV = new V3(0, 1, 0);
const easeIO = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const DRUG_COL = { propofol: '#f1e8cc', ketamine: '#2d9fa0', fentanyl: '#3f86dd', rocuronium: '#d6453d', succinylcholine: '#e9e5ea', sugammadex: '#e0a131', neoAtropin: '#e7d98a', ephedrine: '#8d5cc4', adrenaline: '#b4445f', adrenalin1mg: '#b4445f', adrenalinIM: '#b4445f', atropine: '#4aa869', kalsiyum: '#f5f2e8', kalsiyumKlorur: '#f5f2e8', txa: '#dfe9ef', magnezyum: '#e8e8f4', steroid: '#d9e0e6', feniramin: '#f3d1a8', sefazolin: '#efe6c8', fibrinojen: '#f2efe2' };
const BAG_COL = { k: '#bfe6ee', sf: '#c8e6ee', es: '#6a0b12', tdp: '#d9c36a', plt: '#efe29a' };
const INFUSION = { remifentanil: 0, noradrenaline: 1, adrenalinInf: 1 };
const FLUIDS = { kristaloid: 'k', sf: 'sf', es: 'es', tdp: 'tdp', trombosit: 'plt' };

export function createActs(env) {
  const { DYN, camera, crew, A } = env;
  const people = crew.people;
  const camP = new V3();
  const fx = [];            // etkin animasyonlar
  let T = 0;
  const mat = (c, r, m, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: r == null ? 0.5 : r, metalness: m || 0 }, o || {}));
  const basic = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o || {}));
  const add = (m, parent) => { (parent || DYN).add(m); return m; };

  /* ---------- işaret halkası ---------- */
  const ringC = cvs(128, 128), rg = ringC.getContext('2d');
  { const g = rg.createRadialGradient(64, 64, 34, 64, 64, 62); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.55, 'rgba(255,255,255,0.9)'); g.addColorStop(0.7, 'rgba(255,255,255,0.25)'); g.addColorStop(1, 'rgba(255,255,255,0)'); rg.fillStyle = g; rg.fillRect(0, 0, 128, 128); }
  const ringTex = ctex(ringC);
  const rings = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, opacity: 0, color: new THREE.Color(0.45, 0.9, 1) })); m.visible = false; m.renderOrder = 60; m.frustumCulled = false; DYN.add(m); m.userData.free = true; return m; });
  function ring(pos, size, dur, col) {
    const m = rings.find((r) => r.userData.free) || rings[0];
    m.userData.free = false; m.visible = true; m.position.copy(pos); m.material.color.copy(col || new THREE.Color(0.45, 0.9, 1));
    fx.push({ t: 0, dur: dur || 1.1, upd(u) { const s = size * (0.5 + u * 1.1); m.scale.set(s, s, 1); m.material.opacity = Math.sin(Math.min(1, u * 1.15) * Math.PI) * 0.9; m.quaternion.copy(camera.quaternion); }, end() { m.visible = false; m.userData.free = true; } });
  }

  /* ---------- oyuncu eldiveni ---------- */
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0xa89c84, roughness: 0.5, vertexColors: true });
  const hand = new THREE.Group(); hand.visible = false; DYN.add(hand);
  const handMesh = new THREE.Mesh(handGeo(1), gloveMat); hand.add(handMesh); handMesh.scale.setScalar(1.2);
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.075, 1.0, 12), mat(0x2b7a6e, 0.8)); sleeve.geometry.translate(0, -0.5, 0); sleeve.position.y = -0.02; sleeve.scale.set(0.62, 0.3, 0.62); hand.add(sleeve);
  let handAlpha = 0;
  const handState = { pos: new V3(), dir: new V3(0, 0, -1), want: 0, tgtPos: new V3(), up: new V3(0, 1, 0), on: false };
  function placeHand(p, dir, up) {
    // el bileği p, parmaklar dir yönünde, avuç aşağı; kol kameraya doğru uzanır
    const y = dir.clone().normalize(), z = (up || UPV).clone(); z.addScaledVector(y, -z.dot(y)); if (z.lengthSq() < 1e-4) z.set(0, 0, 1); z.normalize();
    const x = new V3().crossVectors(y, z);
    hand.matrix.makeBasis(x, y, z).setPosition(p); hand.matrixAutoUpdate = false; hand.matrixWorldNeedsUpdate = true; hand.visible = true;
  }

  /* ---------- şırınga ---------- */
  const sy = new THREE.Group(); sy.visible = false; DYN.add(sy);
  const syBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0165, 0.12, 12), mat(0xe5f3f6, 0.08, 0, { transparent: true, opacity: 0.45, depthWrite: false })); syBarrel.rotation.z = Math.PI / 2; sy.add(syBarrel);
  const syLiq = new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.0135, 1, 12), basic(0xffffff)); syLiq.rotation.z = Math.PI / 2; sy.add(syLiq);
  const syPl = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.1, 6), mat(0xf2f6f4, 0.4)); syPl.rotation.z = Math.PI / 2; sy.add(syPl);
  const syTh = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.005, 12), mat(0xf2f6f4, 0.4)); syTh.rotation.z = Math.PI / 2; sy.add(syTh);
  const syTip = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.02, 8), mat(0xe5f3f6, 0.2)); syTip.rotation.z = Math.PI / 2; syTip.position.x = 0.07; sy.add(syTip);
  function setSy(frac) {           // frac: 1 dolu .. 0 boş (sıvı uzunluğu)
    const L = 0.11 * frac + 0.002;
    syLiq.scale.y = L; syLiq.position.x = 0.056 - L / 2;
    syPl.position.x = 0.056 - L - 0.04; syTh.position.x = 0.056 - L - 0.09;
  }
  // iv hattı boyunca atım
  const pulse = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), basic(0xffffff, { transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending })); pulse.visible = false; DYN.add(pulse);
  const pulseHalo = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), basic(0xffffff, { transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); pulse.add(pulseHalo);

  function doDrug(c) {
    const id = c.id;
    const col = new THREE.Color(c.renk || DRUG_COL[id] || '#9fb8c8');
    const dur = c.hiz === 'hizli' ? 1.0 : c.hiz === 'yavas' ? 5.0 : 2.6;
    const cartTop = env.cartTop, port = env.A.armPort.clone().add(new V3(-0.015, 0.045, 0));
    const from = cartTop.clone().add(new V3(-0.1, 0.035, 0.05 - Math.abs(hashI(id) % 5) * 0.058 + 0.1));
    const used = env.kidney.clone();
    syLiq.material.color.copy(col);
    if (INFUSION[id] != null) { ring(env.pumpPos[INFUSION[id]], 0.3, 1.4, col); lookH(env.pumpPos[INFUSION[id]], 1.5); env.pumpFlash(INFUSION[id], 1.6); return; }
    if (FLUIDS[id]) { const bp = env.bagPos.clone(); lookH(env.bagPos, 1.5); toolAnim('none', [bp.clone().add(new V3(0.25, -0.35, 0.35)), bp.clone().add(new V3(0.03, -0.12, 0.12)), bp.clone().add(new V3(0.03, -0.12, 0.12))], 1.2); return; }
    if (id === 'salbutamol') { doPuffer(); return; }
    // el + şırınga: aşamalar: 0 uzan, 1 kaldır, 2 taşı, 3 bas, 4 geri
    const tot = 0.5 + 0.45 + 0.7 + dur + 0.2 + 0.7;
    const u0 = { a: 0.5 / tot, b: 0.95 / tot, c: 1.65 / tot, d: (1.65 + dur) / tot, e: (1.85 + dur) / tot };
    lookH(from, 1.2);
    const aim = new V3(); const fromW = from.clone(), portW = port.clone();
    ring(portW, 0.26, tot * 0.9, col);
    fx.push({
      t: 0, dur: tot, upd(u, dt, t) {
        sy.visible = true; hand.visible = true;
        let p = new V3(), pl = 1, seg;
        const lift = fromW.clone().add(new V3(0, 0.16, 0.0)), appr = portW.clone().add(new V3(-0.12, 0.03, 0));
        if (u < u0.a) { p.lerpVectors(fromW.clone().add(new V3(0, 0.06, 0.25)), fromW, easeIO(u / u0.a)); }
        else if (u < u0.b) { p.lerpVectors(fromW, lift, easeIO((u - u0.a) / (u0.b - u0.a))); }
        else if (u < u0.c) { const k = easeIO((u - u0.b) / (u0.c - u0.b)); p.lerpVectors(lift, appr, k); p.y += Math.sin(k * Math.PI) * 0.07; }
        else if (u < u0.d) { const k = (u - u0.c) / (u0.d - u0.c); p.lerpVectors(appr, portW.clone().add(new V3(-0.1, 0.015, 0)), Math.min(1, k * 8)); pl = 1 - k; env.pulseAlong(col, k, dur); }
        else if (u < u0.e) { p.copy(portW).add(new V3(-0.1, 0.015, 0)); pl = 0; p.lerp(appr, easeIO((u - u0.d) / (u0.e - u0.d))); }
        else { const k = easeIO((u - u0.e) / (1 - u0.e)); p.lerpVectors(appr, used.clone().add(new V3(0, 0.04, 0)), k); pl = 0; }
        sy.position.copy(p); sy.rotation.set(0, 0, 0);
        const lvl = pl; setSy(lvl);
        // eldiven şırıngayı tutar: bileği şırıngadan kameraya doğru
        camera.getWorldPosition(camP);
        const toward = camP.clone().sub(p).normalize();
        placeHand(p.clone().add(toward.clone().multiplyScalar(0.07)).add(new V3(0, 0.01, 0)), new V3(1, -0.25, -0.35).normalize(), new V3(0, 1, 0));
        // iğne ucu yerine: eldiven arkaya kaçmasın
      }, end() { sy.visible = false; hand.visible = false; }
    });
  }
  function hashI(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }

  /* Hasan'ın bakışı / yönelişi */
  function lookH(pos, dur) {
    const h = people.tekniker; h.over = Object.assign(h.over || {}, { look: pos.clone(), until: T + dur });
  }

  /* ---------- puffer ---------- */
  const puffer = new THREE.Group(); puffer.visible = false; DYN.add(puffer);
  { const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.07, 0.025), mat(0x2f7fb0, 0.4)); puffer.add(b); const c = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.04), mat(0xdfe6ea, 0.4)); c.position.set(0, -0.045, 0.02); puffer.add(c); }
  const mist = []; for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.05), new THREE.MeshBasicMaterial({ map: env.softTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, color: new THREE.Color(0.7, 0.85, 1) })); m.visible = false; DYN.add(m); mist.push(m); }
  function doPuffer() {
    const at = env.circuitElbow.clone();
    ring(at, 0.3, 1.4, new THREE.Color(0.6, 0.9, 1));
    fx.push({ t: 0, dur: 2.2, upd(u) {
      puffer.visible = true; hand.visible = true;
      const k = easeIO(Math.min(1, u * 3)); const pp = at.clone().add(new V3(-0.05, 0.12 - k * 0.07, 0.05));
      puffer.position.copy(pp); puffer.rotation.z = -0.5 + Math.sin(u * 20) * 0.02 * (u > 0.4 && u < 0.7 ? 1 : 0);
      camera.getWorldPosition(camP); placeHand(pp.clone().add(new V3(0, 0.0, 0.07)), new V3(0.3, -0.8, -0.2), new V3(0, 0, 1));
      mist.forEach((m, i) => { const t = clamp((u - 0.45) * 2.2 - i * 0.05, 0, 1); m.visible = t > 0 && t < 1; m.position.copy(at).add(new V3(0.02 + t * 0.1 + i * 0.004, -0.01 + Math.sin(i) * 0.02, 0.03)); m.scale.setScalar(0.6 + t * 2.4); m.material.opacity = Math.sin(t * Math.PI) * 0.5; m.quaternion.copy(camera.quaternion); });
    }, end() { puffer.visible = false; hand.visible = false; mist.forEach((m) => { m.visible = false; }); } });
  }

  /* ---------- aletler: stetoskop, laringoskop, kalem fener, sinir uyarıcı ---------- */
  const tool = new THREE.Group(); tool.visible = false; DYN.add(tool);
  const toolParts = {
    steto: (() => { const g = new THREE.Group(); const d = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.012, 16), mat(0xb8c2c8, 0.3, 0.8)); g.add(d); const t = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.004, 6, 16, Math.PI), mat(0x15191c, 0.6)); t.position.set(0, 0.03, 0); t.rotation.x = Math.PI / 2; g.add(t); return g; })(),
    lary: (() => { const g = new THREE.Group(); const h = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.13, 10), mat(0x9aa6ab, 0.3, 0.8)); h.rotation.z = Math.PI / 2; g.add(h); const b = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.012, 0.022), mat(0xcfd6da, 0.25, 0.9)); b.position.set(0.11, -0.01, 0); b.rotation.z = -0.3; g.add(b); const l = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 6), basic(new THREE.Color(2.5, 2.4, 2))); l.position.set(0.17, -0.02, 0); g.add(l); return g; })(),
    pen: (() => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 8), mat(0x20262a, 0.4, 0.5)); b.rotation.z = Math.PI / 2; g.add(b); const l = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), basic(new THREE.Color(3, 3, 2.6))); l.position.x = 0.074; g.add(l); return g; })(),
    stim: (() => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, 0.05), mat(0x2f6fb3, 0.4)); g.add(b); const l = new THREE.Mesh(new THREE.SphereGeometry(0.005, 6, 6), basic(new THREE.Color(0, 2.5, 0.4))); l.position.set(0.02, 0.016, 0); l.name = 'led'; g.add(l); return g; })(),
    probe: (() => { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.03, 0.045), mat(0xdfe6e5, 0.4)); g.add(b); return g; })()
  };
  Object.values(toolParts).forEach((g) => { g.visible = false; tool.add(g); });
  const vid = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.04), basic(new THREE.Color(0.6, 1.4, 1.5))); vid.visible = false; DYN.add(vid);
  function showTool(name) { Object.keys(toolParts).forEach((k) => { toolParts[k].visible = k === name; }); }
  /* genel el + alet animasyonu: yol noktaları boyunca */
  function toolAnim(name, pts, dur, opts) {
    opts = opts || {};
    ring(pts[pts.length - 1].clone(), 0.28, Math.min(dur, 1.6), opts.col);
    fx.push({ t: 0, dur: dur, upd(u) {
      tool.visible = true; showTool(name); hand.visible = true;
      const n = pts.length - 1, s = clamp(easeIO(u) * n, 0, n - 1e-4), i = Math.floor(s), k = s - i;
      const p = new V3().lerpVectors(pts[i], pts[i + 1], k);
      tool.position.copy(p); tool.rotation.set(0, opts.yaw || 0, opts.roll || 0);
      if (opts.wiggle) tool.position.x += Math.sin(u * 40) * opts.wiggle;
      placeHand(p.clone().add(new V3(-0.02, 0.05, 0.1)), new V3(0.4, -0.5, -0.7), new V3(0, 1, 0));
      if (opts.onU) opts.onU(u, p);
      if (name === 'lary' && opts.video) { vid.visible = true; vid.position.copy(p).add(new V3(-0.03, 0.09, 0.03)); vid.quaternion.copy(camera.quaternion); }
    }, end() { tool.visible = false; hand.visible = false; vid.visible = false; } });
  }

  /* ---------- hasta üstü noktalar (dünya) ---------- */
  const W = () => ({ head: env.PH.clone(), chestL: new V3(-0.06, env.chestY() + 0.05, -1.0), chestR: new V3(0.1, env.chestY() + 0.05, -0.95), wrist: new V3(0.82, 0.985, -0.96), mouth: env.patient.localToWorld(new V3(0, 0.12, -0.06)), eye: env.patient.localToWorld(new V3(0, 0.1, 0.0)) });

  /* ---------- sürekli dünya durumu: props ---------- */
  const lasting = env.lasting;   // scene.js tarafından kurulan nesneler
  const flash = { v: 0 };
  function lightFlash(v0) { flash.v = Math.max(flash.v, v0); }

  /* ---------- API ---------- */
  function act(c) {
    if (!c || typeof c !== 'object') return;
    try { dispatch(c); } catch (e) { if (!act._w) { act._w = 1; console.warn("act", e); } }
  }
  function dispatch(c) {
    const P = W();
    switch (c.type) {
      case 'ilac': doDrug(c); break;
      case 'maske': {
        const on = c.on !== false; env.airDelay(on ? 0.6 : 0.5);
        const hd = P.head.clone();
        toolAnim('none', on ? [hd.clone().add(new V3(0.28, 0.3, 0.2)), hd.clone().add(new V3(0.1, 0.2, 0.06)), hd.clone().add(new V3(0.0, 0.14, 0.0)), hd.clone().add(new V3(0.0, 0.14, 0.0))] : [hd.clone().add(new V3(0.0, 0.14, 0.0)), hd.clone().add(new V3(0.0, 0.14, 0.0)), hd.clone().add(new V3(0.2, 0.28, 0.15))], 1.1);
        lookH(P.head, 1.8); crewNod(people.tekniker); break;
      }
      case 'mod': lookH(env.bagPos2, 1.5); if (c.mode === 'vent') env.ventLight(1.6);
        toolAnim('none', [env.bagPos2.clone().add(new V3(0.2, 0.15, 0.3)), env.bagPos2.clone().add(new V3(0.02, 0.0, 0.08)), env.bagPos2.clone().add(new V3(0.02, 0.0, 0.08))], 1.1); break;
      case 'entube': {
        const vid = c.device === 'video';
        toolAnim('lary', [P.head.clone().add(new V3(0.18, 0.2, 0.12)), P.head.clone().add(new V3(0.06, 0.14, 0.02)), P.head.clone().add(new V3(0.01, 0.1, -0.02)), P.head.clone().add(new V3(0.0, 0.1, -0.02))], vid ? 3.4 : 3.0, { video: vid, roll: 0.3, yaw: -1.57 });
        env.airDelay(2.7); lookH(P.head, 3.5); break;
      }
      case 'lma': case 'ekstube': case 'tupCek': {
        const out = c.type !== 'lma', hd = P.head.clone(), mo = P.mouth.clone();
        env.airDelay(out ? 0.7 : 1.0);
        toolAnim('none', out ? [mo.clone().add(new V3(0.0, 0.08, 0.0)), mo.clone().add(new V3(0.0, 0.1, 0.0)), mo.clone().add(new V3(0.18, 0.3, 0.2))] : [hd.clone().add(new V3(0.26, 0.28, 0.2)), hd.clone().add(new V3(0.06, 0.16, 0.04)), hd.clone().add(new V3(0.0, 0.13, 0.0)), hd.clone().add(new V3(0.0, 0.13, 0.0))], out ? 1.3 : 1.5);
        lookH(P.head, 1.8); break;
      }
      case 'vent': case 'volatil': {
        const kn = env.A.knob.clone();
        lookH(env.A.machineTop, 1.4); if (c.type === 'volatil' && c.dial != null) env.vapClick(1.0);
        toolAnim('none', [kn.clone().add(new V3(0.15, 0.12, 0.3)), kn.clone().add(new V3(0.02, 0.0, 0.1)), kn.clone().add(new V3(0.0, 0.0, 0.09)), kn.clone().add(new V3(0.0, 0.0, 0.09))], 1.2); break;
      }
      case 'muayene':
        if (c.kind === 'dinle') toolAnim('steto', [P.chestL.clone().add(new V3(0.12, 0.1, 0.2)), P.chestL, P.chestR, P.chestR.clone().add(new V3(0, 0.03, 0))], 2.6, { wiggle: 0.002 });
        else if (c.kind === 'pupil') { toolAnim('pen', [P.eye.clone().add(new V3(0.12, 0.12, 0.05)), P.eye.clone().add(new V3(0.04, 0.07, 0.0))], 1.8, { onU: (u, p) => { if (u > 0.55 && u < 0.7) lightFlash(0.4); } }); }
        else if (c.kind === 'tof') toolAnim('stim', [P.wrist.clone().add(new V3(-0.2, 0.2, 0.25)), P.wrist.clone().add(new V3(-0.05, 0.05, 0.0))], 2.6, { onU: (u, p) => { const led = toolParts.stim.getObjectByName('led'); if (led) led.visible = (Math.floor(u * 14) % 2 === 0) && u > 0.35 && u < 0.9; } });
        else if (c.kind === 'agiz' || c.kind === 'havayolu') { ring(P.mouth, 0.3, 1.5); lookH(P.head, 2); }
        else if (c.kind === 'saha') { ring(env.FIELD.clone().add(new V3(0, 0.1, 0)), 0.5, 1.5); }
        else if (c.kind === 'gogus') { ring(P.chestL, 0.5, 1.4); lookH(P.chestL, 1.5); }
        else if (c.kind === 'kanGazi') { ring(P.wrist, 0.25, 1.5); }
        else { ring(P.chestR, 0.4, 1.4); }
        break;
      case 'tetkik': env.sampleBag(c.id); ring(P.wrist, 0.22, 1.3); break;
      case 'arter': toolAnim('probe', [P.wrist.clone().add(new V3(-0.2, 0.2, 0.25)), P.wrist.clone().add(new V3(-0.04, 0.06, 0.0)), P.wrist.clone().add(new V3(-0.04, 0.06, 0.0))], 2.0); lookH(P.wrist, 2.2); break;
      case 'bis': ring(P.head.clone().add(new V3(0, 0.12, 0.0)), 0.28, 1.4); break;
      case 'sonda': ring(c.kind === 'og' ? P.mouth : new V3(0.45, 0.8, -1.9), 0.3, 1.4); break;
      case 'isit': ring(new V3(0, 1.05, -1.9), 0.7, 1.6, new THREE.Color(1, 0.7, 0.4)); break;
      case 'pozisyon': ring(new V3(0, 0.95, -1.3), 0.8, 1.4); break;
      case 'krikoid': ring(env.patient.localToWorld(new V3(0, 0.1, -0.15)), 0.3, 1.2); break;
      case 'kpr': ring(new V3(0, env.chestY() + 0.1, -1.05), 0.45, 1.4, new THREE.Color(1, 0.55, 0.45)); break;
      case 'cerrah': if (c.soz !== 'basla') crewNod(people.cerrah, true); if (c.soz === 'basla') { handover(); ring(env.FIELD.clone().add(new V3(0, 0.1, 0)), 0.5, 1.6); people.asistan.leanBoost = 1.0; } break;
      case 'bitir': ring(env.FIELD.clone().add(new V3(0, 0.1, 0)), 0.6, 1.6); crewNod(people.cerrah, true); crewNod(people.asistan, true); lookH(P.head, 2.0); break;
      case 'kanIste': case 'yardim': env.phoneLift(2.4); break;
      case 'gorev': ring(c.kind === 'kanMerkezi' ? new V3(-3.0, 1.2, -2.6) : P.wrist, 0.3, 1.4); break;
      case 'nibp': ring(env.monW.clone(), 0.4, 1.0); break;
      default: break;
    }
  }
  /* ---------- "Bıçak": hemşire neşteri uzatır, cerrah alır ---------- */
  const scalpel = new THREE.Group(); scalpel.visible = false; DYN.add(scalpel);
  { const h = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.01, 0.008), mat(0xb9c2c6, 0.25, 0.9)); scalpel.add(h); const b = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.008, 0.002), mat(0xe8eef0, 0.15, 1)); b.position.x = 0.08; scalpel.add(b); }
  const hoHands = { cerrah: [{ pos: new V3(), w: 1 }, { pos: new V3(), w: 1 }], scrub: [{ pos: new V3(), w: 1 }, { pos: new V3(), w: 1 }] };
  const hoPt = new V3(-0.3, 1.14, -2.05), hoS = [new V3(), new V3()], hoC = [new V3(), new V3()];
  let hoBusy = false;
  function handover() {
    const c = people.cerrah, s = people.scrub;
    if (hoBusy || (c.over && !c.over.beat) || (s.over && !s.over.beat)) return;
    hoBusy = true;
    // başlangıç bilekleri (o anki poz), sonra yumuşak uzanış
    for (let i = 0; i < 2; i++) { hoC[i].copy(c.arms[i].wrW || hoPt); hoS[i].copy(s.arms[i].wrW || hoPt); }
    const dc = 0, ds = 1;       // cerrahın baskın eli: arms[0], hemşirenin: arms[1]
    c.over = { beat: true, hands: hoHands.cerrah, look: hoPt, until: T + 9 }; s.over = { beat: true, hands: hoHands.scrub, look: hoPt, until: T + 9 };
    fx.push({
      t: 0, dur: 1.9, upd(u) {
        const e = u < 0.4 ? easeIO(u / 0.4) : u < 0.62 ? 1 : 1 - easeIO((u - 0.62) / 0.38);
        const e2 = u < 0.3 ? 0 : u < 0.7 ? easeIO((u - 0.3) / 0.4) : 1;   // cerrahın eli biraz geç uzanır
        for (let i = 0; i < 2; i++) { hoHands.cerrah[i].pos.copy(hoC[i]); hoHands.scrub[i].pos.copy(hoS[i]); }
        hoHands.scrub[ds].pos.lerp(hoPt, e);
        hoHands.cerrah[dc].pos.lerp(hoPt, Math.min(e, e2) * (u > 0.62 ? e : 1));
        scalpel.visible = true; scalpel.rotation.set(0, 1.2, 0);
        if (u < 0.5) scalpel.position.copy(hoHands.scrub[ds].pos); else scalpel.position.copy(hoHands.cerrah[dc].pos);
        scalpel.position.y += 0.015;
        if (c.over) c.over.until = T + 9; if (s.over) s.over.until = T + 9;
      }, end() { hoBusy = false; scalpel.visible = false; if (c.over && c.over.beat) c.over = null; if (s.over && s.over.beat) s.over = null; }
    });
  }
  function crewNod(p, camLook) {
    camera.getWorldPosition(camP);
    p.over = Object.assign(p.over || {}, { look: camLook ? camP.clone() : p.over && p.over.look, until: T + 1.4, brow: [0.3, 0.1] });
  }
  function actTarget(c) {
    if (!c) return null;
    switch (c.type) {
      case 'vent': case 'volatil': return 'cihaz';
      case 'cerrah': return 'saha';
      case 'kanIste': case 'yardim': return 'evrak';
      case 'nibp': return 'monitor';
      case 'tetkik': return null;
      case 'muayene': return c.kind === 'saha' ? 'saha' : 'hasta';
      case 'ilac': case 'maske': case 'mod': case 'entube': case 'lma': case 'ekstube': case 'tupCek': case 'arter': case 'bis': case 'sonda': case 'isit': case 'pozisyon': case 'krikoid': case 'kpr': case 'gorev': return 'hasta';
      default: return null;
    }
  }

  function update(dt, t, v) {
    T = t;
    camera.getWorldPosition(camP);
    for (let i = fx.length - 1; i >= 0; i--) {
      const e = fx[i]; e.t += dt; const u = clamp(e.t / e.dur, 0, 1);
      e.upd(u, dt, e.t);
      if (e.t >= e.dur) { if (e.end) e.end(); fx.splice(i, 1); }
    }
    const h = people.tekniker;
    if (h.over && h.over.until && T > h.over.until) { h.over = null; }
    if (people.cerrah.over && people.cerrah.over.until && T > people.cerrah.over.until) people.cerrah.over = null;
    flash.v *= Math.exp(-dt * 5);
  }
  return { act, actTarget, update, flash, ring, lightFlash, pulse, busy: () => fx.length > 0 };
}
