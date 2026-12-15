/* Kafa nesnesi: kafa geometrisi + göz yaması, SHEET kaydından. */
import * as THREE from 'three';
import { hex3 } from './core.js';
import { buildHead, buildEyePatch, eyeMaterial } from './head.js';
import { SHEET } from './cast.js';

let headMat = null;
export function sharedHeadMat() {
  if (!headMat) headMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0 });
  return headMat;
}

export function makeHead(id, opts) {
  opts = opts || {};
  const S = Object.assign({}, SHEET[id], opts.override || {});
  const P = {
    w: S.w || 1, jaw: S.older ? 0.7 : S.female ? 0.25 : 0.55, brow: S.female ? 0.25 : 0.55 * (S.browThick || 1), nose: S.female ? 0.85 : 1.05, age: S.age || 0.3, female: !!S.female,
    skin: opts.relativeSkin ? [1, 1, 1] : hex3(S.skin), cheek: opts.relativeSkin ? [1, 0.82, 0.8] : hex3(S.cheek || S.skin), hair: hex3(S.hair || '#222'),
    mask: S.mask || null, cap: S.cap || null, glasses: !!S.glasses, stache: !!S.stache, ponytail: !!S.ponytail,
    nW: opts.nW || 60, nH: opts.nH || 48, iris: S.iris, browCol: S.brow, browThick: S.browThick || 1, lip: opts.relativeSkin ? [1, 0.7, 0.72] : hex3(S.skin).map((v, i) => v * [1.0, 0.62, 0.62][i] + [0, 0.05, 0.05][i])
  };
  if (opts.relativeSkin) P.capDiv = hex3(S.skin);
  if (opts.liveColor) P.liveColor = opts.liveColor;
  if (opts.noMask) P.mask = null;
  if (opts.noCap) P.cap = null;
  const head = buildHead(P);
  const mesh = new THREE.Mesh(head.geo, opts.material || sharedHeadMat());
  mesh.castShadow = true; mesh.receiveShadow = true;
  const patchGeo = buildEyePatch(head);
  const em = eyeMaterial(P);
  const eyes = new THREE.Mesh(patchGeo, em);
  eyes.renderOrder = 3;
  head.grid.dispose();
  const group = new THREE.Group();
  group.add(mesh, eyes);
  return { group, mesh, eyes, U: em.userData.U, eyeMat: em, S, P };
}
