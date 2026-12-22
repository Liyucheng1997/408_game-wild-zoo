// 由物种规格生成：雕刻网格 + 骨架 + 材质；并提供细节层级
import * as THREE from 'three';
import { Sculpt, sculptGeometry, addRigid, finishGeometry } from './sdf.js';
import { creatureMaterial } from './material.js';
import { SPECS } from './species.js';
import { rng, clamp } from '../core/geom.js';

const geoCache = new Map();

// 骨骼表：[名字, 父骨骼, 绑定位置]
function boneTable(S) {
  const B = [];
  const b = S.bones;
  const add = (n, p, v) => B.push({ n, p, v });
  add('hips', null, b.hips);
  add('spine', 'hips', b.spine);
  add('chest', 'spine', b.chest);
  if (b.neck1) add('neck1', 'chest', b.neck1);
  if (b.neck2) add('neck2', 'neck1', b.neck2);
  if (b.neck3) add('neck3', 'neck2', b.neck3);
  if (b.neck4) add('neck4', 'neck3', b.neck4);
  add('head', b.neck4 ? 'neck4' : b.neck3 ? 'neck3' : b.neck2 ? 'neck2' : b.neck1 ? 'neck1' : 'chest', b.head);
  if (b.jaw) add('jaw', 'head', b.jaw);
  if (b.ear) for (const s of [1, -1]) add('ear' + (s > 0 ? 'L' : 'R'), 'head', [b.ear[0] * s, b.ear[1], b.ear[2]]);
  (b.tail || []).forEach((t, i) => add('tail' + (i + 1), i ? 'tail' + i : 'hips', [0, t[0], t[1]]));
  for (const [k, L] of Object.entries(S.legs || {})) for (const s of [1, -1]) {
    const sd = s > 0 ? 'L' : 'R';
    L.j.forEach((q, i) => add(k + 'ulfp'[i] + sd, i ? k + 'ulfp'[i - 1] + sd : L.parent || (k === 'F' ? 'chest' : 'hips'), [q[0] * s, q[1], q[2]]));
  }
  for (const e of b.extra || []) {
    if (e.side) for (const s of [1, -1]) { const sd = s > 0 ? 'L' : 'R'; add(e.n + sd, e.pside ? e.p + sd : e.p, [e.v[0] * s, e.v[1], e.v[2]]); }
    else add(e.n, e.p, e.v);
  }
  return B;
}

function geometry(key, sex, lod) {
  const id = key + sex + lod;
  let g = geoCache.get(id);
  if (g) return g;
  const S = SPECS[key];
  const bt = boneTable(S);
  const sc = new Sculpt();
  S.sculpt(sc, sex);
  const k = lod ? 2.1 : 1;
  const scaleF = (f) => f && { x: f.x?.map(([a, b, c]) => [a, b, c * k]), y: f.y?.map(([a, b, c]) => [a, b, c * k]), z: f.z?.map(([a, b, c]) => [a, b, c * k]) };
  const M = sculptGeometry(sc, bt.map((b) => b.n), {
    cell: S.cell * k, fine: scaleF(S.fine), paint: (o) => S.paint(o, sex), sigma: S.sigma ?? 0.35,
    islCell: Object.fromEntries(Object.entries(S.islCell || {}).map(([a, b]) => [a, b * k])),
    islFine: Object.fromEntries(Object.entries(S.islFine || {}).map(([a, b]) => [a, scaleF(b)])),
  });
  if (S.rigid) S.rigid(M, sex, addRigid);
  g = finishGeometry(M);
  addFur(g, S, lod);
  geoCache.set(id, g);
  return g;
}

// ---------- 供 Worker 使用：序列化 / 反序列化 ----------
const ATTRS = ['position', 'normal', 'color', 'aData', 'aAux', 'skinIndex', 'skinWeight'];
export function packGeometry(key, sex, lod) {
  const g = geometry(key, sex, lod), o = { idx: g.index.array };
  for (const a of ATTRS) o[a] = g.attributes[a].array;
  geoCache.delete(key + sex + lod);
  return o;
}
export function installGeometry(key, sex, lod, o) {
  const g = new THREE.BufferGeometry(), sz = { position: 3, normal: 3, color: 3, aData: 4, aAux: 3, skinIndex: 4, skinWeight: 4 };
  for (const a of ATTRS) g.setAttribute(a, new THREE.BufferAttribute(o[a], sz[a]));
  g.setIndex(new THREE.BufferAttribute(o.idx, 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  addFur(g, SPECS[key], lod);
  geoCache.set(key + sex + lod, g);
}
function addFur(g, S, lod) {
  if (lod || !S.furMax) return;
  g.userData.fur = [S.shells ?? 18, 8].map((n) => {
    const f = new THREE.InstancedBufferGeometry();
    for (const a in g.attributes) f.setAttribute(a, g.attributes[a]);
    f.setIndex(g.index); f.instanceCount = n; f.boundingSphere = g.boundingSphere; f.boundingBox = g.boundingBox;
    return f;
  });
}
export function prebuild(key, sex, lod) { geometry(key, sex, lod); }
export const isBuilt = (key, sex, lod) => geoCache.has(key + sex + lod);

function applyMorph(mats, S, morph, seed) {
  for (const m of mats) {
    const u = m.uniforms;
    const R = rng(seed * 7 + 3);
    u.uSeed.value.set(R() * 20, R() * 20, R() * 20);
    u.uMorph.value.set(1, 1, 1, 0); u.uMorphDark.value = 0; u.uGold.value = 0;
    u.uPatCol.value.set(S.mat.patCol ?? '#000'); u.uIris.value.set(S.mat.iris ?? '#5a3414');
    // 个体色差
    m.color.setRGB(1 + (R() - 0.5) * 0.14, 1 + (R() - 0.5) * 0.12, 1 + (R() - 0.5) * 0.12);
    if (morph === 'white') { u.uMorph.value.set(1.0, 0.975, 0.93, 0.93); if (S.mat.pattern) u.uPatCol.value.lerp(new THREE.Color(S.mat.morphPat ?? '#6b5a4c'), 0.55); u.uIris.value.set('#7fc4ea'); }
    if (morph === 'dark') { u.uMorphDark.value = 0.86; u.uIris.value.set('#e0a13a'); }
    if (morph === 'gold') { u.uMorph.value.set(1.25, 0.82, 0.36, 0.72); u.uGold.value = 0.14; u.uPatCol.value.lerp(new THREE.Color('#7a3d10'), 0.7); u.uIris.value.set('#d9902c'); }
  }
}

export function buildCreature(key, seed = 1, sex = 'F', morph = null) {
  const S = SPECS[key];
  const sx = S.dimorphic ? sex : 'F';
  const bt = boneTable(S);
  const root = new THREE.Group(), inner = new THREE.Group(), body = new THREE.Group();
  root.add(inner); inner.add(body); inner.scale.setScalar(S.scale ?? 1);
  const bones = {}, rest = {}, list = [];
  for (const b of bt) {
    const o = new THREE.Bone();
    o.name = b.n;
    const pv = b.p ? rest[b.p] : [0, 0, 0];
    o.position.set(b.v[0] - pv[0], b.v[1] - pv[1], b.v[2] - pv[2]);
    (b.p ? bones[b.p] : body).add(o);
    bones[b.n] = o; rest[b.n] = b.v; list.push(o);
  }
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(body.matrixWorld).invert();
  const skel = new THREE.Skeleton(list, list.map((o) => new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld).invert()));
  const mats = [creatureMaterial(S.mat, false)];
  if (S.furMax) mats.push(creatureMaterial(S.mat, true));
  applyMorph(mats, S, morph, seed);
  const I = new THREE.Matrix4();
  const mk = (geo, mat, sh) => {
    const m = new THREE.SkinnedMesh(geo, mat);
    m.bind(skel, I); m.castShadow = sh; m.receiveShadow = true; m.frustumCulled = false;
    body.add(m);
    return m;
  };
  const rig = { key, S, root, inner, body, bones, rest, skel, mats, sex: sx, seed, morph, lod: -1, mesh: null, fur: null, phase: rng(seed)(), sp: rng(seed + 9)() * 10, blink: 0, blinkT: 2 + rng(seed + 4)() * 4, cur: null };
  rig.mesh = mk(geometry(key, sx, 0), mats[0], true);
  if (S.furMax) { rig.fur = mk(rig.mesh.geometry.userData.fur[0], mats[1], false); rig.fur.raycast = () => {}; }
  if (S.attach) S.attach(rig, seed, sex);
  // 拾取用的简化包围体
  root.traverse((o) => { o.userData.pickRoot = root; });
  return rig;
}

export function setMorph(rig, morph) { rig.morph = morph; applyMorph(rig.mats, rig.S, morph, rig.seed); }

// 依相机距离切换细节：近处完整毛发，中距少量毛层，远处低模
export function setLod(rig, d, quality = 1) {
  const s = rig.S.lodScale ?? 1;
  const q = quality;
  const l = d < 11 * s * q ? 0 : d < 26 * s * q ? 1 : d < 46 * s * q ? 2 : 3;
  if (l === rig.lod) return;
  rig.lod = l;
  rig.mesh.geometry = geometry(rig.key, rig.sex, l >= 2 ? 1 : 0);
  if (rig.fur) {
    rig.fur.visible = l < 2;
    if (l < 2) { rig.fur.geometry = rig.mesh.geometry.userData.fur[l]; rig.mats[1].uniforms.uShells.value = rig.fur.geometry.instanceCount; }
  }
}

export function disposeCreature(rig) {
  for (const m of rig.mats) m.dispose();
  rig.skel.dispose();
}
export { clamp };
