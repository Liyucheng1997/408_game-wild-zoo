// 人物模型（游客与员工）：共享基础几何，按个体重新着色
import * as THREE from 'three';
import { blob, limb, ellipsoid, xf, paint, tint, merge, cyl, smooth, rng } from '../core/geom.js';
import { matVC, matEye } from '../core/mats.js';

const C = (h) => new THREE.Color(h);
const eyeGeo = new THREE.SphereGeometry(1, 8, 6);

let base = null;
function bases() {
  if (base) return base;
  const torso = blob({ len: 0.62, w: 0.17, h: 0.11, ws: 20, hs: 16, round: 0.6, prof: (t) => 1 - 0.12 * smooth(0.2, 1, t) + 0.08 * smooth(0.5, 0.9, t) });
  xf(torso, [0, 0, 0], [-Math.PI / 2, 0, 0]);
  const head = ellipsoid(0.115, 0.13, 0.12, 18, 14);
  const leg = limb(0.072, 0.052, 0.82, 10, 3);
  const arm = limb(0.048, 0.04, 0.58, 8, 3);
  const cap = (() => {
    const crown = ellipsoid(0.125, 0.07, 0.13, 16, 8);
    xf(crown, [0, 0.07, 0]);
    const brim = cyl(0.12, 0.12, 0.015, null, 16);
    xf(brim, [0, 0.03, 0.07], [0, 0, 0], [1, 1, 1.1]);
    return [crown, brim];
  })();
  base = { torso, head, leg, arm, cap };
  return base;
}

const SKIN = ['#f1c9a5', '#e0ac85', '#c68a62', '#8d5a3b', '#f5d6bd', '#d8a07a'];
const HAIR = ['#2a1d16', '#4a3020', '#1a1a1a', '#7a4c27', '#c49a5a', '#8c8c8c', '#a33d1d'];
const SHIRT = ['#e85d4a', '#3b7dd8', '#f2c14e', '#4caf7a', '#9b6bd1', '#f08bb4', '#ffffff', '#2f3640', '#ff9f43', '#48c9b0', '#e74c3c', '#5dade2'];
const PANTS = ['#2c3e50', '#34495e', '#5d6d7e', '#1f2a36', '#7f8c8d', '#a0785a', '#273c75', '#d6c7a1'];

export function randomLook(seed, role = 'guest') {
  const R = rng(seed);
  if (role === 'keeper') return { skin: R.pick(SKIN), hair: R.pick(HAIR), shirt: '#7c8a4a', pants: '#5b4a35', shoes: '#3a2a1e', hat: '#6b7a3a', longSleeve: true };
  if (role === 'janitor') return { skin: R.pick(SKIN), hair: R.pick(HAIR), shirt: '#2f6fb3', pants: '#24476e', shoes: '#222', hat: '#f2c14e', longSleeve: true };
  return { skin: R.pick(SKIN), hair: R.pick(HAIR), shirt: R.pick(SHIRT), pants: R.pick(PANTS), shoes: R.pick(['#222', '#eee', '#6b3a1e', '#c0392b']), hat: R() < 0.25 ? R.pick(SHIRT) : null, long: R() < 0.4 };
}

function mesh(g) {
  const m = new THREE.Mesh(g, matVC);
  m.castShadow = true;
  return m;
}

export function buildHuman(look, scale = 1) {
  const b = bases();
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const rig = { root, body, legs: [], arms: [], phase: Math.random() };
  const shirt = C(look.shirt), pants = C(look.pants), skin = C(look.skin), shoes = C(look.shoes), hair = C(look.hair);

  const tg = b.torso.clone();
  paint(tg, (x, y, z, o) => { o.copy(y < -0.24 ? pants : shirt); if (y > 0.28 && Math.abs(x) < 0.06 && z > 0.02) o.copy(skin); });
  const torso = mesh(tg);
  torso.position.y = 1.2;
  body.add(torso);

  const head = new THREE.Group();
  head.position.y = 1.63;
  body.add(head);
  const hg = b.head.clone();
  const longHair = look.long;
  paint(hg, (x, y, z, o) => {
    const isHair = y > 0.035 - (z < 0 ? 0.08 : 0) || (z < -0.04 && y > (longHair ? -0.13 : -0.04));
    o.copy(isHair ? hair : skin);
  });
  head.add(mesh(hg));
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(eyeGeo, matEye);
    e.scale.setScalar(0.014);
    e.position.set(s * 0.042, 0.015, 0.108);
    head.add(e);
  }
  if (look.hat) {
    const [c1, c2] = b.cap;
    const hat = merge([tint(c1.clone(), look.hat), tint(c2.clone(), look.hat)]);
    head.add(mesh(hat));
  }
  rig.head = head;

  for (const s of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(s * 0.085, 0.875, 0);
    const lg = b.leg.clone();
    paint(lg, (x, y, z, o) => o.copy(y < -0.76 ? shoes : pants));
    hip.add(mesh(lg));
    body.add(hip);
    rig.legs.push(hip);
    const sh = new THREE.Group();
    sh.position.set(s * 0.215, 1.44, 0);
    const ag = b.arm.clone();
    paint(ag, (x, y, z, o) => o.copy(y < -0.46 ? skin : y < -0.22 && !look.longSleeve ? skin : shirt));
    const am = mesh(ag);
    am.castShadow = false;
    sh.add(am);
    sh.rotation.z = s * 0.08;
    body.add(sh);
    rig.arms.push(sh);
  }
  root.scale.setScalar(scale);
  root.traverse((o) => { o.userData.pickRoot = root; });
  return rig;
}

// mode: 'walk' | 'idle' | 'sit' | 'work' | 'cheer'
export function animateHuman(rig, speed, dt, mode, t) {
  rig.phase = (rig.phase + dt * speed / 1.1) % 1;
  const ph = rig.phase * Math.PI * 2;
  const mv = Math.min(1, speed * 2);
  const sit = mode === 'sit' ? 1 : 0;
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? 1 : -1;
    rig.legs[i].rotation.x = sit ? -1.5 : Math.sin(ph) * 0.5 * s * mv;
    let arm = -Math.sin(ph) * 0.4 * s * mv;
    if (mode === 'work') arm = -0.9 + Math.sin(t * 6 + i) * 0.35;
    if (mode === 'cheer') arm = -2.6 + Math.sin(t * 10 + i * 2) * 0.3;
    if (mode === 'point' && i === 0) arm = -1.4;
    if (sit) arm = -0.3;
    rig.arms[i].rotation.x = arm;
  }
  rig.body.position.y = sit ? -0.45 : Math.abs(Math.cos(ph)) * 0.035 * mv;
  rig.body.rotation.x = mode === 'work' ? 0.25 : 0;
  rig.head.rotation.y = mode === 'idle' ? Math.sin(t * 0.7 + rig.phase * 9) * 0.5 : 0;
}

export function disposeHuman(rig) {
  rig.root.traverse((o) => { if (o.isMesh && o.geometry !== eyeGeo) o.geometry.dispose(); });
}
