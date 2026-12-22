// 各物种的雕刻规格：骨骼位置、形体、毛色分布、步态与姿态
import * as THREE from 'three';
import { PAT } from './material.js';
import { smooth, lerp, clamp, fbm } from '../core/geom.js';
import { registerHerbivores } from './species2.js';
import { registerFurry } from './species3.js';
import { registerBirds } from './species4.js';

const C = (h) => new THREE.Color(h);
const H = Math.PI / 2;
const g = (x, c, w) => Math.exp(-((x - c) ** 2) / (w * w));

// ---------- 刚性小部件 ----------
function eyes(M, add, x, y, z, r, yaw = 0.6, pitch = 0, bone = 'head') {
  if (!M.eyeScale && !M.eyeFix) {
    // 沿视线方向找到头部表面，把眼球嵌进去一半
    const d = new THREE.Vector3(0, 0, 1).applyEuler(new THREE.Euler(-pitch, yaw, 0, 'YXZ'));
    let best = -1e9;
    for (let i = 0; i < M.P.length; i += 3) {
      const px = M.P[i] - x, py = M.P[i + 1] - y, pz = M.P[i + 2] - z, t = px * d.x + py * d.y + pz * d.z;
      const q = Math.hypot(px - d.x * t, py - d.y * t, pz - d.z * t);
      if (q < r * 0.95 && Math.abs(t) < r * 7 && t > best) best = t;
    }
    if (best > -1e8) { const t = best - r * 0.55; x += d.x * t; y += d.y * t; z += d.z * t; }
  }
  (M.eyePos ||= []).push([x, y, z, r]);
  for (const s of [1, -1]) {
    const e = new THREE.SphereGeometry(1, 18, 14);
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-pitch, yaw * s, 0, 'YXZ')).invert();
    const n = e.attributes.normal, v = new THREE.Vector3(), L = [];
    for (let i = 0; i < n.count; i++) { v.set(n.getX(i), n.getY(i), n.getZ(i)).applyQuaternion(q); L.push([v.x * s, v.y, v.z]); }
    e.scale(r, r, r); e.translate(x * s, y, z);
    // 高光方向统一（不镜像）
    add(M, e, bone, '#ffffff', { kind: 1, rough: 0.1, eye: (i) => [L[i][0] * s, L[i][1], L[i][2]] });
  }
}
function ellG(c, r, rot = null, ws = 14, hs = 10) {
  const e = new THREE.SphereGeometry(1, ws, hs);
  e.scale(r[0], r[1], r[2]); e.computeVertexNormals();
  if (rot) e.rotateZ(rot[2]).rotateX(rot[0]).rotateY(rot[1]);
  e.translate(...c);
  return e;
}
const both = (fn) => { fn(1); fn(-1); };
function coneG(a, b, r, r2 = 0.001, seg = 8) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length();
  const e = new THREE.CylinderGeometry(r2, r, L, seg, 3);
  e.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  e.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return e;
}
function tubeG(pts, rf, segs = 24, rad = 10, twist = 0) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const e = new THREE.TubeGeometry(curve, segs, 1, rad, false);
  const p = e.attributes.position, c = new THREE.Vector3();
  for (let i = 0; i <= segs; i++) {
    curve.getPointAt(i / segs, c);
    const r = rf(i / segs);
    for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; p.setXYZ(k, c.x + (p.getX(k) - c.x) * r, c.y + (p.getY(k) - c.y) * r, c.z + (p.getZ(k) - c.z) * r); }
  }
  e.computeVertexNormals();
  return e;
}
function claws(M, add, list, r, len, col = '#2b2622') {
  for (const [bone, x, y, z] of list) add(M, coneG([x, y, z], [x, y - r * 1.2, z + len], r, r * 0.2, 6), bone, col, { rough: 0.35 });
}

// ---------- 猫科 ----------
const HC = [0, 0.965, 0.87];
const hs = (k) => (p) => [HC[0] + (p[0] - HC[0]) * k, HC[1] + (p[1] - HC[1]) * k, HC[2] + (p[2] - HC[2]) * k];
function scaleAbout(geo, c, k) { geo.translate(-c[0], -c[1], -c[2]); geo.scale(k, k, k); geo.translate(...c); return geo; }
const CAT_LEGS = {
  F: { j: [[0.115, 0.70, 0.46], [0.135, 0.49, 0.33], [0.13, 0.195, 0.365], [0.13, 0.062, 0.395]] },
  H: { j: [[0.095, 0.74, -0.52], [0.135, 0.495, -0.415], [0.13, 0.27, -0.630], [0.13, 0.06, -0.575]] },
};
const CAT_BONES = {
  hips: [0, 0.80, -0.52], spine: [0, 0.80, -0.12], chest: [0, 0.78, 0.36], neck1: [0, 0.83, 0.58], neck2: [0, 0.91, 0.74], head: [0, 0.965, 0.87], jaw: [0, 0.925, 0.965], ear: [0.082, 1.075, 0.90],
  tail: [[0.84, -0.70], [0.76, -0.86], [0.63, -0.98], [0.49, -1.07], [0.37, -1.17], [0.31, -1.30]],
};
function catBody(sc, o = {}) {
  const f = o.fat ?? 1, w = o.w ?? 1;
  sc.loft('torso', [
    [0, 0.82, -0.72, 0.07, [0.07, 0.08], 'hips'],
    [0, 0.80, -0.60, 0.135 * w, [0.125, 0.155], 'hips'],
    [0, 0.795, -0.42, 0.15 * w, [0.145, 0.19 * f], 'hips'],
    [0, 0.79, -0.14, 0.142 * w, [0.13, 0.165 * f], 'spine'],
    [0, 0.77, 0.12, 0.165 * w, [0.155, 0.215 * f], 'spine'],
    [0, 0.76, 0.34, 0.165 * w, [0.195, 0.235], 'chest'],
    [0, 0.765, 0.52, 0.125 * w, [0.165, 0.185], 'chest'],
    [0, 0.78, 0.62, 0.075, [0.12, 0.11], 'chest'],
  ], { k: 0.05 });
  const nk = o.neck ?? 1;
  sc.loft('neck', [
    [0, 0.80, 0.42, 0.12 * nk, 0.155 * nk, 'chest'], [0, 0.865, 0.62, 0.118 * nk, 0.142 * nk, 'neck1'], [0, 0.93, 0.78, 0.11 * nk, 0.12 * nk, 'neck2'], [0, 0.97, 0.90, 0.10, 0.10, 'head'],
  ], { k: 0.10 });
  const m = o.leg ?? 1;
  sc.loft('scap', [[0.085, 0.90, 0.33, 0.045, 0.10, 'chest'], [0.115, 0.76, 0.41, 0.07 * m, 0.125, ['chest', 'Fu']], [0.125, 0.64, 0.41, 0.07 * m, 0.10, 'Fu']], { k: 0.07, tag: 'legF' });
  sc.loft('legF', [
    [0.12, 0.70, 0.42, 0.07 * m, 0.115 * m, 'Fu'], [0.13, 0.58, 0.375, 0.063 * m, 0.09 * m, 'Fu'], [0.135, 0.49, 0.34, 0.058 * m, 0.072 * m, ['Fu', 'Fl']],
    [0.133, 0.37, 0.35, 0.05 * m, 0.057 * m, 'Fl'], [0.13, 0.25, 0.362, 0.043 * m, 0.046 * m, 'Fl'], [0.13, 0.195, 0.367, 0.044 * m, 0.047 * m, ['Fl', 'Ff']], [0.13, 0.12, 0.38, 0.043 * m, 0.045 * m, 'Ff'], [0.13, 0.062, 0.392, 0.048 * m, 0.048 * m, ['Ff', 'Fp']],
  ], { k: 0.05 });
  sc.loft('legH', [
    [0.075, 0.82, -0.50, 0.075 * m, 0.14, 'hips'], [0.105, 0.71, -0.485, 0.088 * m, 0.158 * m, 'Hu'], [0.128, 0.59, -0.445, 0.075 * m, 0.122 * m, 'Hu'], [0.135, 0.495, -0.425, 0.059 * m, 0.080 * m, ['Hu', 'Hl']],
    [0.133, 0.395, -0.51, 0.045 * m, 0.060 * m, 'Hl'], [0.13, 0.28, -0.62, 0.035 * m, 0.046 * m, ['Hl', 'Hf']], [0.13, 0.17, -0.605, 0.035 * m, 0.038 * m, 'Hf'], [0.13, 0.068, -0.578, 0.042 * m, 0.042 * m, ['Hf', 'Hp']],
  ], { k: 0.06 });
  for (const [k, z] of [['F', 0.425], ['H', -0.545]]) {
    sc.ell('paw' + k, [0.13, 0.043, z], [0.056 * m, 0.041, 0.075], { k: 0.03, bone: k + 'p', tag: 'paw' });
    for (let i = 0; i < 4; i++) sc.ell('toe', [0.13 + (i - 1.5) * 0.028 * m, 0.03, z + 0.055 + (i === 1 || i === 2 ? 0.012 : 0)], [0.018 * m, 0.024, 0.032], { k: 0.012, bone: k + 'p', tag: 'paw' });
  }
  const T = CAT_BONES.tail, tr = o.tailR ?? 0.034;
  sc.loft('tail', [[0, 0.835, -0.66, tr * 1.5, tr * 1.5, 'hips'], ...T.map((p, i) => [0, p[0], p[1], tr * (1 - i * (o.tailTaper ?? 0.05)), tr * (1 - i * (o.tailTaper ?? 0.05)), i ? 'tail' + i : 'hips']).slice(1), [0, 0.30, -1.40, tr * (o.tailTip ?? 0.75), tr * (o.tailTip ?? 0.75), 'tail6']], { k: 0.05 });
}
function catHead(sc, o = {}) {
  sc.about(HC, o.hs ?? 1.14);
  const w = o.w ?? 1, L = o.len ?? 1;
  const z = (v) => 0.93 + (v - 0.93) * L;
  sc.loft('head', [
    [0, 0.985, 0.835, 0.085 * w, [0.09, 0.09], 'head'], [0, 1.00, 0.93, 0.112 * w, [0.10, 0.105], 'head'], [0, 0.995, z(1.01), 0.105 * w, [0.088, 0.095], 'head'],
    [0, 0.975, z(1.08), 0.076 * w, [0.070, 0.066], 'head'], [0, 0.957, z(1.15), 0.054 * w, [0.052, 0.040], 'head'], [0, 0.950, z(1.195), 0.040 * w, [0.040, 0.030], 'head'],
  ], { k: 0.06 });
  sc.ell('cheek', [0.080 * w, 0.955, 0.955], [0.048 * w, 0.072, 0.066], { k: 0.05, bone: 'head', tag: 'head' });
  sc.ell('brow', [0.050 * w, 1.052, z(1.035)], [0.036 * w, 0.020, 0.040], { k: 0.035, bone: 'head', tag: 'head' });
  sc.ell('pad', [0.030 * w, 0.932, z(1.165)], [0.037 * w, 0.031, 0.044], { k: 0.018, bone: 'head', tag: 'muzzle' });
  sc.loft('bridge', [[0, 1.035, z(1.05), 0.030, 0.02, 'head'], [0, 0.985, z(1.19), 0.026, 0.018, 'head']], { k: 0.03, tag: 'head' });
  sc.ell('socket', [0.066 * w, 1.010, z(1.088)], [0.026, 0.019, 0.026], { k: 0.018, sub: true });
  const er = o.ear ?? 1;
  sc.ell('ear', [0.086 * w, 1.098, 0.905], [0.042 * er, 0.047 * er, 0.019], { k: 0.022, bone: 'ear', tag: 'ear', rot: [0, 0.35, -0.42] });
  sc.ell('earIn', [0.088 * w, 1.100, 0.926], [0.028 * er, 0.034 * er, 0.013], { k: 0.012, sub: true, rot: [0, 0.35, -0.42] });
  sc.loft('jaw', [[0, 0.925, 0.96, 0.060 * w, [0.030, 0.040], 'jaw'], [0, 0.917, z(1.07), 0.046 * w, [0.022, 0.030], 'jaw'], [0, 0.913, z(1.155), 0.032 * w, [0.018, 0.026], 'jaw']], { k: 0.02, isl: 1 });
  sc.about(null);
}
function catRigid(M, add0, o = {}) {
  const k0 = o.hs ?? 1.14, add = (m, geo, ...r) => add0(m, scaleAbout(geo, HC, k0), ...r);
  M.eyeScale = [HC, k0];
  const w = o.w ?? 1, L = o.len ?? 1, z = (v) => 0.93 + (v - 0.93) * L;
  eyes(M, add, 0.0585 * w, 1.008, z(1.066), 0.0205 * (o.eye ?? 1), 0.42, 0.02);
  add(M, ellG([0, 0.968, z(1.216) + (L > 1 ? 0 : 0.008)], [0.026, 0.018, 0.016]), 'head', o.nose ?? '#b56a5e', { rough: 0.28, paint: (p) => { if (p.y < 0.965 && Math.abs(p.x) > 0.008) p.c.multiplyScalar(0.35); } });
  for (const s of [1, -1]) {
    add(M, coneG([s * 0.026, 0.925, z(1.175)], [s * 0.026, 0.897, z(1.172)], 0.007, 0.001), 'head', '#f3ead6', { rough: 0.25 });
    add(M, coneG([s * 0.021, 0.922, z(1.155)], [s * 0.022, 0.955, z(1.16)], 0.006, 0.001), 'jaw', '#f3ead6', { rough: 0.25 });
  }
  add(M, ellG([0, 0.936, z(1.07)], [0.028, 0.008, 0.075]), 'jaw', '#d9787c', { rough: 0.4 });
  add(M, ellG([0, 0.93, z(1.04)], [0.045, 0.012, 0.09]), 'head', '#5a2226', { rough: 0.6 });
}
// 头部局部坐标（抵消头部放大）
function headLocal(o, k = 1.14) { o.hx = o.ax / k; o.hy = HC[1] + (o.y - HC[1]) / k; o.hz = HC[2] + (o.z - HC[2]) / k; o.ed = Math.hypot(o.hx - 0.0635, o.hy - 1.008, (o.hz - 1.068) * 0.9); return o; }
const catFur = (o, base = 0.028) => {
  headLocal(o);
  let f = base;
  if (o.tag === 'head' || o.tag === 'muzzle') f = lerp(base * 0.75, 0.0045, smooth(0.93, 1.09, o.hz)) + base * 0.9 * smooth(0.06, 0.12, o.hx) * smooth(1.03, 0.93, o.hz);
  if (o.tag === 'ear') f = 0.006;
  if (o.tag === 'jaw') f = 0.008;
  if (o.tag === 'paw') f = 0.008;
  if (o.tag === 'legF' || o.tag === 'legH') f = lerp(0.010, base * 0.8, smooth(0.2, 0.6, o.y));
  if (o.tag === 'torso') f = base * (1 + 0.9 * smooth(-0.4, -0.95, o.ny));
  return f;
};
const isLeg = (o) => (o.tag === 'legF' || o.tag === 'legH' || o.tag === 'paw' ? smooth(0.75, 0.5, o.y) : 0);
const CAT_ANIM = {
  type: 'quad', step: 0.62, runStep: 1.35, walkSp: 1.1, runSp: 4.8, duty: 0.62, runDuty: 0.3, lift: 0.075, bob: 0.012, runBob: 0.06, flex: 0.2, sway: 0.03, twist: 0.05,
  lie: 'cat', lieDrop: 0.515, lieHind: 0.02, lieSplay: 0.05, lieHead: 0.02, lieNeck: -0.05, sleepHead: 0.15, sleepY: 0.075, sleepCurl: 0.6,
  grazeHead: 0.75, grazeY: 0.09, grazePitch: 0.12, grazeDrop: -0.05, tailAmp: 0.24, tailCurl: 0.1, tailRun: 0.55, tailUp: 0.15, jawMax: 0.62,
  sit: { y: -0.46, pitch: -0.60, n: 0.18, h: 0.40, hz: 0.10, hx: 0.05, tail: -1.5, back: 0.13 },
};

const TIGER = {
  lodScale: 1, cell: 0.0165, fine: { y: [[0.90, 1.14, 0.0085]], z: [[0.90, 1.24, 0.0085]], x: [[0, 0.115, 0.009]] }, islCell: { 1: 0.011 }, furMax: 0.05, shells: 20,
  bones: CAT_BONES, legs: CAT_LEGS, mouth: [0.93, 1.20],
  sculpt(sc) { catBody(sc, { fat: 1.08, w: 1.12, leg: 1.16, neck: 1.1, tailR: 0.036 }); catHead(sc); },
  rigid(M, sex, add) { catRigid(M, add); },
  paint(o) {
    const org = C('#d5722a'), dk = C('#b9551a'), wh = C('#f4ece0');
    o.c.copy(org).lerp(dk, smooth(0.6, 1, o.ny) * 0.5);
    let w = 0;
    if (o.tag === 'torso' || o.tag === 'neck') w = smooth(-0.55, -0.85, o.ny) * (o.tag === 'neck' ? 1 : 1);
    if (o.tag === 'legF' || o.tag === 'legH') w = Math.max(smooth(0.02, -0.04, o.ax - 0.125) * smooth(0.7, 0.5, o.y) * 0.9, smooth(0.14, 0.05, o.y) * 0.8);
    if (o.tag === 'paw') w = 0.75;
    if (o.tag === 'tail') w = smooth(-0.2, -0.8, o.ny) * 0.6;
    if (o.tag === 'jaw') { w = 1; }
    if (o.tag === 'muzzle') w = 1;
    headLocal(o);
    const hd = o.tag === 'head';
    if (hd) w = Math.max(smooth(0.955, 0.92, o.hy), 1.15 * g(o.hy, 1.055, 0.013) * g(o.hx, 0.052, 0.024) * smooth(0.98, 1.02, o.hz), smooth(0.080, 0.100, o.hx) * smooth(1.02, 0.96, o.hy) * 0.95, smooth(1.11, 1.17, o.hz) * smooth(0.978, 0.955, o.hy), g(o.ed, 0.03, 0.012) * smooth(1.0, 0.985, o.hy) * 0.8);
    o.c.lerp(wh, clamp(w, 0, 1));
    if (o.tag === 'ear') { o.c.set(o.nz > 0.35 ? '#efe2d2' : '#1b1512'); if (o.nz <= 0.35 && Math.abs(o.hy - 1.108) < 0.013) o.c.set('#f4ece0'); }
    if (o.tag === 'jaw' && o.ny > 0.45) o.c.set('#8d3f42');
    // 条纹相位：由位置连续决定，腿上逐渐转为横纹，避免接缝
    const sp = (v) => Math.log(1 + Math.exp(v * 26)) / 26;
    let ph = o.z * 34 + sp(0.60 - o.y) * 46 + sp(o.y - 0.93) * 26 * smooth(0.35, 0.6, o.z);
    let str = 1;
    if (o.tag === 'legF' || o.tag === 'legH') str = smooth(0.10, 0.34, o.y) * (o.tag === 'legF' ? smooth(0.085, 0.135, o.ax) * 0.95 : 1);
    if (o.tag === 'paw' || o.tag === 'jaw' || o.tag === 'ear' || o.tag === 'muzzle') str = 0;
    if (o.tag === 'neck') str = 1 - smooth(0.80, 0.86, o.z);
    if (o.tag === 'tail') ph = Math.hypot(o.y - 0.84, o.z + 0.7) * 46;
    if (hd) {
      const top = Math.hypot(o.hx * 1.25, (o.hy - 1.01) * 0.5) * 135 + o.hz * 46, sd = Math.hypot(o.hy - 1.005, o.hz - 1.06) * 150;
      const q = smooth(0.062, 0.088, o.hx) * smooth(1.045, 1.0, o.hy);
      ph = lerp(top, sd, q);
      str = smooth(1.055, 1.02, o.hz) * smooth(0.84, 0.90, o.hz) * (1 - g(o.hx, 0.052, 0.024) * g(o.hy, 1.055, 0.014)) * smooth(0.028, 0.045, o.ed) * lerp(1, 0.8, q);
      o.c.lerp(C('#17100c'), smooth(0.031, 0.024, o.ed));
    }
    o.pat = ph; o.str = str * (1 - clamp(w, 0, 1) * 0.15);
    o.leg = isLeg(o); o.fur = catFur(o, 0.026); o.rough = 0.82;
  },
  mat: { pattern: PAT.tiger, patCol: '#120c09', iris: '#d8952c', lid: '#1a110c', strand: 7, lidY: [0.42, -0.62, 0.22], morphPat: '#5a4234' },
  anim: { ...CAT_ANIM },
};

const MANE = (o) => smooth(0.16, 0.24, Math.hypot(o.ax, (o.y - 0.94) * 0.9));
const LION = {
  ...TIGER, dimorphic: true, shells: 22,
  sculpt(sc, sex) {
    catBody(sc, { fat: 1.05, w: 1.1, leg: 1.14, neck: 1.05, tailR: 0.026, tailTaper: 0.03, tailTip: 0.8 }); catHead(sc, { len: 1.1, w: sex === 'M' ? 1.04 : 0.96, ear: sex === 'M' ? 0.95 : 1.05 });
    sc.ell('tuft', [0, 0.30, -1.42], [0.045, 0.045, 0.085], { k: 0.03, bone: 'tail6', rot: [-0.1, 0, 0] });
    if (sex === 'M') {
      sc.loft('mane', [[0, 0.80, 0.44, 0.165, [0.20, 0.26], 'chest'], [0, 0.88, 0.62, 0.205, [0.215, 0.27], 'neck1'], [0, 0.955, 0.79, 0.205, [0.20, 0.235], 'neck2'], [0, 0.985, 0.905, 0.165, [0.155, 0.17], 'head']], { k: 0.05, tag: 'mane' });
      sc.ell('chestm', [0, 0.66, 0.60], [0.10, 0.17, 0.10], { k: 0.08, bone: 'chest', tag: 'mane' });
    }
  },
  rigid(M, sex, add) { catRigid(M, add, { len: 1.1, w: sex === 'M' ? 1.04 : 0.96, nose: '#6b3f38' }); },
  paint(o, sex) {
    headLocal(o);
    const tan = C('#c89a5c'), dk = C('#a87840'), wh = C('#efdfc2');
    o.c.copy(tan).lerp(dk, smooth(0.5, 1, o.ny) * 0.45);
    let w = 0;
    if (o.tag === 'torso') w = smooth(-0.35, -0.9, o.ny) * 0.8;
    if (o.tag === 'paw') w = 0.35;
    if (o.tag === 'muzzle' || o.tag === 'jaw') w = 0.95;
    if (o.tag === 'head') w = Math.max(smooth(0.955, 0.92, o.hy), g(o.ed, 0.034, 0.012) * smooth(1.01, 0.99, o.hy));
    if (o.tag === 'legF' || o.tag === 'legH') w = smooth(0.02, -0.04, o.ax - 0.125) * smooth(0.7, 0.5, o.y) * 0.6;
    o.c.lerp(wh, clamp(w, 0, 1));
    o.leg = isLeg(o); o.fur = catFur(o, 0.022);
    if (o.tag === 'mane') {
      const a = C('#b07a3a'), b = C('#6a3d1a'), c = C('#2c1809');
      const d = smooth(0.95, 0.72, o.z) * 0.6 + smooth(0.95, 0.72, o.y) * 0.55;
      o.c.copy(a).lerp(b, smooth(0.1, 0.5, d)).lerp(c, smooth(0.5, 1.0, d));
      o.fur = 0.105 + 0.05 * smooth(0.0, -0.8, o.ny); o.leg = 0.35;
    }
    if (o.tag === 'tuft') { o.c.set('#2e1a0c'); o.fur = 0.05; }
    if (o.tag === 'tail') o.fur = 0.012;
    if (o.tag === 'ear') { o.c.set(o.nz > 0.35 ? '#e6cfa6' : '#7a5230'); }
    if (o.tag === 'jaw' && o.ny > 0.45) o.c.set('#8d3f42');
    if (o.tag === 'head') o.c.lerp(C('#2a1a10'), smooth(0.029, 0.023, o.ed));
  },
  mat: { pattern: 0, iris: '#c98a2e', lid: '#2a1a10', strand: 6.5, lidY: [0.40, -0.62, 0.2] },
  anim: { ...CAT_ANIM, tailUp: 0.1 },
};

// ---------- 马型 ----------
function hoofRigid(M, add, legs, r, h, col) {
  for (const k in legs) for (const s of [1, -1]) {
    const q = legs[k].j[3];
    const e = new THREE.CylinderGeometry(r * 0.84, r * 1.12, h, 14, 1);
    e.translate(q[0] * s, h / 2, q[2] + r * 0.25);
    add(M, e, k + 'p' + (s > 0 ? 'L' : 'R'), col, { rough: 0.45 });
  }
}
const ZEBRA = {
  cell: 0.0165, fine: { y: [[1.28, 1.72, 0.0095]], z: [[0.78, 1.30, 0.0095]], x: [[0, 0.10, 0.009]] }, islCell: { 1: 0.011 }, furMax: 0.05, shells: 14,
  bones: { hips: [0, 1.12, -0.52], spine: [0, 1.10, -0.10], chest: [0, 1.08, 0.38], neck1: [0, 1.16, 0.56], neck2: [0, 1.36, 0.72], head: [0, 1.55, 0.84], jaw: [0, 1.47, 0.90], ear: [0.055, 1.625, 0.845], tail: [[1.17, -0.73], [1.05, -0.80], [0.88, -0.83], [0.70, -0.85]] },
  legs: {
    F: { j: [[0.115, 0.92, 0.50], [0.13, 0.70, 0.38], [0.125, 0.39, 0.40], [0.125, 0.115, 0.42]] },
    H: { j: [[0.10, 1.00, -0.50], [0.14, 0.76, -0.36], [0.13, 0.46, -0.62], [0.13, 0.115, -0.57]] },
  },
  mouth: [1.17, 1.24],
  sculpt(sc) {
    sc.loft('torso', [
      [0, 1.10, -0.78, 0.09, [0.09, 0.12], 'hips'], [0, 1.09, -0.62, 0.20, [0.175, 0.22], 'hips'], [0, 1.08, -0.42, 0.215, [0.185, 0.235], 'hips'], [0, 1.045, -0.10, 0.225, [0.175, 0.265], 'spine'],
      [0, 1.045, 0.18, 0.215, [0.185, 0.265], 'spine'], [0, 1.06, 0.42, 0.18, [0.215, 0.255], 'chest'], [0, 1.06, 0.58, 0.13, [0.18, 0.20], 'chest'], [0, 1.05, 0.66, 0.075, [0.12, 0.12], 'chest'],
    ], { k: 0.06 });
    sc.loft('neck', [[0, 1.08, 0.46, 0.115, [0.17, 0.20], 'chest'], [0, 1.22, 0.62, 0.095, [0.165, 0.175], 'neck1'], [0, 1.40, 0.75, 0.078, [0.13, 0.135], 'neck2'], [0, 1.54, 0.84, 0.068, [0.10, 0.11], ['neck2', 'head']]], { k: 0.12 });
    sc.loft('head', [[0, 1.575, 0.80, 0.055, [0.06, 0.08], 'head'], [0, 1.55, 0.88, 0.078, [0.072, 0.105], 'head'], [0, 1.475, 0.98, 0.076, [0.068, 0.085], 'head'], [0, 1.37, 1.09, 0.056, [0.058, 0.052], 'head'], [0, 1.27, 1.18, 0.050, [0.052, 0.042], 'head'], [0, 1.215, 1.225, 0.050, [0.045, 0.036], 'head'], [0, 1.185, 1.245, 0.036, 0.03, 'head']], { k: 0.05 });
    sc.ell('jowl', [0.042, 1.45, 0.915], [0.034, 0.075, 0.06], { k: 0.04, bone: 'head', tag: 'head', rot: [0.5, 0, 0] });
    sc.ell('brow', [0.066, 1.545, 0.955], [0.020, 0.018, 0.035], { k: 0.025, bone: 'head', tag: 'head', rot: [0.8, 0, 0] });
    sc.ell('nost', [0.036, 1.225, 1.255], [0.013, 0.02, 0.013], { k: 0.012, sub: true, rot: [0.8, 0.4, 0] });
    sc.loft('ear', [[0.052, 1.60, 0.835, 0.02, 0.016, 'ear'], [0.066, 1.665, 0.845, 0.032, 0.02, 'ear'], [0.078, 1.74, 0.855, 0.024, 0.013, 'ear'], [0.084, 1.785, 0.86, 0.007, 0.006, 'ear']], { k: 0.018 });
    sc.loft('earIn', [[0.062, 1.64, 0.868, 0.016, 0.012], [0.072, 1.70, 0.874, 0.018, 0.011], [0.08, 1.75, 0.874, 0.010, 0.007]], { k: 0.01, sub: true });
    sc.loft('jaw', [[0, 1.45, 0.93, 0.045, [0.035, 0.04], 'jaw'], [0, 1.33, 1.05, 0.034, [0.02, 0.026], 'jaw'], [0, 1.215, 1.145, 0.034, [0.02, 0.024], 'jaw'], [0, 1.175, 1.185, 0.030, [0.018, 0.022], 'jaw']], { k: 0.02, isl: 1 });
    this.legsG(sc);
    sc.loft('tail', [[0, 1.17, -0.70, 0.035, 0.035, 'hips'], [0, 1.05, -0.80, 0.024, 0.024, 'tail1'], [0, 0.88, -0.83, 0.022, 0.022, 'tail2'], [0, 0.74, -0.845, 0.034, 0.034, 'tail3'], [0, 0.58, -0.855, 0.036, 0.036, 'tail4'], [0, 0.44, -0.86, 0.012, 0.012, 'tail4']], { k: 0.04 });
    sc.loft('mane', [[0, 1.33, 0.50, 0.022, 0.05, 'chest'], [0, 1.445, 0.60, 0.024, 0.065, 'neck1'], [0, 1.585, 0.71, 0.024, 0.07, 'neck2'], [0, 1.665, 0.79, 0.022, 0.06, ['neck2', 'head']], [0, 1.655, 0.87, 0.018, 0.035, 'head']], { k: 0.015 });
  },
  legsG(sc, m = 1) {
    sc.loft('legF', [[0.08, 1.12, 0.36, 0.06, 0.14, 'chest'], [0.115, 0.95, 0.46, 0.075, 0.13, ['chest', 'Fu']], [0.125, 0.81, 0.43, 0.066, 0.105, 'Fu'], [0.13, 0.70, 0.385, 0.054, 0.075, ['Fu', 'Fl']], [0.127, 0.56, 0.39, 0.044, 0.054, 'Fl'], [0.125, 0.44, 0.398, 0.036, 0.04, 'Fl'],
      [0.125, 0.39, 0.402, 0.038, 0.042, ['Fl', 'Ff']], [0.125, 0.32, 0.402, 0.027, 0.031, 'Ff'], [0.125, 0.18, 0.41, 0.025, 0.029, 'Ff'], [0.125, 0.115, 0.418, 0.031, 0.034, ['Ff', 'Fp']], [0.125, 0.06, 0.432, 0.033, 0.036, 'Fp']], { k: 0.05 });
    sc.loft('legH', [[0.09, 1.12, -0.50, 0.10, 0.17, 'hips'], [0.115, 0.97, -0.50, 0.105, 0.19, 'Hu'], [0.135, 0.84, -0.42, 0.085, 0.135, 'Hu'], [0.14, 0.75, -0.39, 0.062, 0.088, ['Hu', 'Hl']], [0.135, 0.62, -0.495, 0.045, 0.064, 'Hl'], [0.13, 0.50, -0.60, 0.034, 0.05, 'Hl'],
      [0.13, 0.45, -0.622, 0.036, 0.048, ['Hl', 'Hf']], [0.13, 0.36, -0.61, 0.027, 0.034, 'Hf'], [0.13, 0.19, -0.585, 0.026, 0.03, 'Hf'], [0.13, 0.115, -0.572, 0.032, 0.035, ['Hf', 'Hp']], [0.13, 0.06, -0.555, 0.034, 0.037, 'Hp']], { k: 0.06 });
  },
  rigid(M, sex, add) {
    eyes(M, add, 0.066, 1.512, 0.962, 0.023, 1.15, 0.05);
    hoofRigid(M, add, ZEBRA.legs, 0.043, 0.075, '#2a2420');
  },
  paint(o) {
    const wh = C('#f1ece1'), bk = C('#191513');
    o.c.copy(wh);
    const a = 26;
    let ph = o.z * a;
    const pz = -0.12, py = 0.80;
    if (o.z < pz && o.tag !== 'neck') { const th = Math.atan2(pz - o.z, Math.max(-2, o.y - py)); ph = pz * a - th * 8.6; }
    if (o.tag === 'legH') ph = lerp(ph, -o.y * 34 - 2, smooth(0.95, 0.62, o.y) * 0.999);
    if (o.tag === 'legF') ph = lerp(o.z * a, -o.y * 36 + 34, smooth(1.0, 0.72, o.y));
    const nk = (o.y - 1.1) * 0.75 + (o.z - 0.5) * 0.66;
    if (o.tag === 'neck' || o.tag === 'mane') ph = lerp(o.z * a, 0.5 * a + nk * 30, smooth(0.42, 0.56, o.z + (o.y - 1.15) * 0.4));
    let str = 1;
    if (o.tag === 'head') { const d = (o.y - 1.36) * 0.75 - (o.z - 1.05) * 0.66; ph = d * 62 + o.ax * 45; str = smooth(1.20, 1.10, o.z); o.c.lerp(bk, smooth(1.12, 1.20, o.z)); }
    if (o.tag === 'jaw') { str = 0.7 * smooth(1.10, 1.02, o.z); ph = o.z * 60; o.c.lerp(bk, smooth(1.02, 1.12, o.z)); }
    if (o.tag === 'torso') str = 1 - smooth(-0.8, -0.97, o.ny) * 0.8;
    if (o.tag === 'tail') { ph = o.y * 50; str = smooth(0.8, 0.95, o.y); if (o.y < 0.82) o.c.copy(bk); }
    if (o.tag === 'ear') { str = 0; o.c.lerp(bk, Math.max(smooth(1.745, 1.76, o.y), g(o.y, 1.68, 0.02) * (o.nz < 0.2 ? 1 : 0))); if (o.nz > 0.5) o.c.set('#8d8378'); }
    if (o.tag === 'mane') { str = 1; o.c.lerp(bk, smooth(0.5, 1, o.ny) * 0.0); }
    if ((o.tag === 'legF' || o.tag === 'legH') && o.y < 0.13) { o.c.lerp(bk, smooth(0.13, 0.07, o.y)); }
    if (o.tag === 'head' && o.z > 0.9) { const e = Math.hypot((o.y - 1.512) / 0.03, (o.z - 0.965) / 0.034); if (o.ax > 0.045) o.c.lerp(bk, smooth(1.2, 0.8, e)); }
    o.pat = ph; o.str = str; o.leg = isLeg(o);
    o.fur = 0.007; if (o.tag === 'mane') { o.fur = 0.045; o.leg = -0.6; } if (o.tag === 'tail' && o.y < 0.82) { o.fur = 0.045; o.leg = 1; }
    if (o.tag === 'head' && o.z > 1.12) o.fur = 0; o.rough = 0.7;
  },
  mat: { pattern: PAT.stripes, patCol: '#17120f', iris: '#3a2214', lid: '#1c1613', strand: 4, comb: [0, -0.35, -1], morphPat: '#b98a5a' },
  anim: { type: 'quad', step: 0.78, runStep: 1.7, walkSp: 1.3, runSp: 5.5, duty: 0.63, runDuty: 0.3, lift: 0.09, bob: 0.014, flex: 0.07, sway: 0.02, twist: 0.03, lie: 'fold', lieDrop: 0.77, lieHind: 0.02, lieSplay: 0.06, lieNeck: 0.0, sleepHead: 0.55, sleepY: 0.12, sleepCurl: 0.3, grazeHead: 0.42, grazeY: 0.02, grazePitch: 0.12, grazeDrop: -0.05, tailAmp: 0.3, tailRun: 0.5, tailLie1: -0.2, jawMax: 0.25, earMove: 0.4, wristFlex: 1.1 },
};

const kit = { C, H, g, eyes, ellG, both, coneG, tubeG, claws, catBody, catHead, catRigid, catFur, isLeg, CAT_ANIM, CAT_BONES, CAT_LEGS, hoofRigid, headLocal, scaleAbout, HC, PAT };
export const SPECS = { tiger: TIGER, lion: LION, zebra: ZEBRA, ...registerHerbivores(kit), ...registerFurry(kit), ...registerBirds(kit) };

