// 熊、熊猫、小熊猫、雪豹、水豚、袋鼠
import * as THREE from 'three';
import { smooth, lerp, clamp } from '../core/geom.js';
import { limb } from './species2.js';

export function registerFurry(K) {
  const { C, g, eyes, ellG, coneG, tubeG, catBody, catHead, catRigid, catFur, isLeg, CAT_ANIM, CAT_BONES, CAT_LEGS, headLocal, PAT } = K;
  const bearClaws = (M, add, legs, zf, col = '#2a2421', sc = 1) => {
    for (const k in legs) for (const s of [1, -1]) {
      const q = legs[k].j[3];
      for (let i = 0; i < 5; i++) { const x = q[0] * s + (i - 2) * 0.034 * sc; add(M, coneG([x, 0.04 * sc, q[2] + zf], [x, 0.012 * sc, q[2] + zf + 0.055 * sc], 0.009 * sc, 0.002, 6), k + 'p' + (s > 0 ? 'L' : 'R'), col, { rough: 0.4 }); }
    }
  };

  // ==================== 熊脸 ====================
  function bearFace(sc, c, k, o = {}) {
    const p = (x, y, z) => [x * k, c[1] + y * k, c[2] + z * k], w = o.w ?? 1, L = o.len ?? 1;
    sc.loft('head', [
      [...p(0, 0.01, -0.06), 0.105 * k * w, 0.105 * k, 'head'], [...p(0, 0.02, 0.05), 0.135 * k * w, [0.115 * k, 0.115 * k], 'head'], [...p(0, 0.0, 0.14), 0.105 * k * w, [0.092 * k, 0.09 * k], 'head'],
      [...p(0, -0.025, 0.21), 0.064 * k, [0.062 * k, 0.05 * k], 'head'], [...p(0, -0.035, 0.29 * L), 0.048 * k, [0.046 * k, 0.034 * k], 'head'], [...p(0, -0.035, 0.335 * L), 0.036 * k, [0.034 * k, 0.026 * k], 'head'],
    ], { k: 0.05 * k });
    sc.ell('cheek', p(0.088 * w, -0.03, 0.05), [0.055 * k, 0.07 * k, 0.07 * k], { k: 0.05 * k, bone: 'head', tag: 'head' });
    sc.ell('brow', p(0.05, 0.075, 0.155), [0.034 * k, 0.02 * k, 0.035 * k], { k: 0.035 * k, bone: 'head', tag: 'head' });
    const e = o.ear ?? 0.045;
    sc.ell('ear', p(0.100 * w, 0.125, 0.0), [e * k, e * k, 0.02 * k], { k: 0.022 * k, bone: 'ear', tag: 'ear', rot: [0, 0.3, -0.4] });
    sc.ell('earIn', p(0.103 * w, 0.127, 0.022), [e * 0.62 * k, e * 0.62 * k, 0.014 * k], { k: 0.012 * k, sub: true, rot: [0, 0.3, -0.4] });
    sc.loft('jaw', [[...p(0, -0.06, 0.09), 0.062 * k, [0.03 * k, 0.036 * k], 'jaw'], [...p(0, -0.07, 0.19), 0.044 * k, [0.02 * k, 0.026 * k], 'jaw'], [...p(0, -0.072, 0.285 * L), 0.030 * k, [0.016 * k, 0.02 * k], 'jaw']], { k: 0.015 * k, isl: 1 });
  }
  function bearFaceRigid(M, add, c, k, o = {}) {
    const p = (x, y, z) => [x * k, c[1] + y * k, c[2] + z * k], L = o.len ?? 1;
    const e = p(0.060, 0.040, 0.172 + (o.ez ?? 0));
    eyes(M, add, e[0], e[1], e[2], (o.er ?? 0.0165) * k, 0.5, 0.05);
    add(M, ellG(p(0, -0.012, 0.352 * L), [0.027 * k, 0.02 * k, 0.018 * k]), 'head', '#15110f', { rough: 0.25 });
    add(M, ellG(p(0, -0.05, 0.19), [0.026 * k, 0.008 * k, 0.07 * k]), 'jaw', '#c9767a', { rough: 0.4 });
    add(M, ellG(p(0, -0.055, 0.17), [0.04 * k, 0.012 * k, 0.09 * k]), 'head', '#4a2224', { rough: 0.6 });
    for (const s of [1, -1]) add(M, coneG(p(0.020 * s, -0.055, 0.265 * L), p(0.021 * s, -0.082, 0.268 * L), 0.007 * k, 0.001), 'head', '#efe6d0', { rough: 0.3 });
  }

  // ==================== 北极熊 ====================
  const PBL = {
    F: { j: [[0.17, 0.82, 0.54], [0.195, 0.52, 0.415], [0.19, 0.20, 0.455], [0.19, 0.072, 0.50]] },
    H: { j: [[0.15, 0.86, -0.62], [0.20, 0.51, -0.52], [0.185, 0.18, -0.665], [0.185, 0.068, -0.60]] },
  };
  const HB = [0, 1.13, 1.06];
  const POLAR = {
    cell: 0.0215, fine: { y: [[0.98, 1.34, 0.0115]], z: [[0.98, 1.50, 0.0115]], x: [[0, 0.16, 0.0115]] }, islCell: { 1: 0.012 }, furMax: 0.07, shells: 22, lodScale: 1.3,
    bones: { hips: [0, 1.0, -0.60], spine: [0, 1.0, -0.08], chest: [0, 0.97, 0.48], neck1: [0, 1.02, 0.72], neck2: [0, 1.08, 0.90], head: HB, jaw: [0, 1.07, 1.13], ear: [0.095, 1.25, 1.06], tail: [[1.02, -0.93], [0.95, -0.99]] },
    legs: PBL, mouth: [1.06, 1.42],
    sculpt(sc) {
      sc.loft('torso', [[0, 0.98, -0.94, 0.12, [0.14, 0.16], 'hips'], [0, 0.98, -0.76, 0.28, [0.25, 0.30], 'hips'], [0, 0.99, -0.45, 0.33, [0.28, 0.36], 'hips'], [0, 0.97, -0.05, 0.335, [0.25, 0.38], 'spine'], [0, 0.95, 0.30, 0.30, [0.255, 0.36], 'spine'], [0, 0.95, 0.56, 0.225, [0.26, 0.29], 'chest'], [0, 0.97, 0.74, 0.15, [0.18, 0.20], 'chest']], { k: 0.07 });
      sc.loft('neck', [[0, 0.98, 0.56, 0.18, [0.215, 0.235], 'chest'], [0, 1.045, 0.80, 0.14, [0.155, 0.165], 'neck1'], [0, 1.10, 0.97, 0.12, [0.125, 0.13], 'neck2'], [0, 1.135, 1.06, 0.11, 0.11, 'head']], { k: 0.12 });
      bearFace(sc, HB, 1, { len: 1.12, w: 0.92, ear: 0.038 });
      limb(sc, 'F', PBL.F.j, [0.12, 1.04, 0.42, 0.09, 0.17], [[0.12, 0.18], [0.115, 0.145], [0.105, 0.12], [0.092, 0.10], [0.086, 0.09], [0.088, 0.09], [0.092, 0.085]], { k: 0.08 });
      limb(sc, 'H', PBL.H.j, [0.12, 1.02, -0.60, 0.13, 0.21], [[0.145, 0.225], [0.13, 0.165], [0.11, 0.13], [0.088, 0.10], [0.078, 0.085], [0.085, 0.075], [0.09, 0.07]], { k: 0.08 });
      for (const [k, x, z] of [['F', 0.19, 0.555], ['H', 0.185, -0.55]]) {
        sc.ell('paw' + k, [x, 0.05, z], [0.098, 0.05, 0.13], { k: 0.05, bone: k + 'p', tag: 'paw' });
        for (let i = 0; i < 5; i++) sc.ell('toe', [x + (i - 2) * 0.037, 0.036, z + 0.105 - Math.abs(i - 2) * 0.012], [0.022, 0.03, 0.035], { k: 0.015, bone: k + 'p', tag: 'paw' });
      }
      sc.loft('tail', [[0, 1.02, -0.90, 0.06, 0.05, 'hips'], [0, 0.95, -1.0, 0.05, 0.035, 'tail1'], [0, 0.88, -1.03, 0.02, 0.015, 'tail2']], { k: 0.05 });
    },
    rigid(M, sex, add) { bearFaceRigid(M, add, HB, 1, { len: 1.12, ez: 0.012, er: 0.0175 }); bearClaws(M, add, PBL, 0.17); },
    paint(o) {
      o.c.set('#f4efe2').lerp(C('#e3d6b8'), smooth(0.1, -0.9, o.ny) * 0.55 + smooth(0.3, 0.0, o.y) * 0.3);
      const z = o.z - HB[2];
      o.fur = 0.052;
      if (o.tag === 'head') o.fur = lerp(0.036, 0.005, smooth(0.08, 0.26, z));
      if (o.tag === 'jaw') { o.fur = 0.010; if (o.ny > 0.5) o.c.set('#5a3438'); }
      if (o.tag === 'ear') o.fur = 0.016;
      if (o.tag === 'paw') o.fur = 0.022;
      if (o.tag === 'legF' || o.tag === 'legH') o.fur = lerp(0.03, 0.055, smooth(0.2, 0.8, o.y));
      if (o.tag === 'head') { const e = Math.hypot(o.ax - 0.060, o.y - HB[1] - 0.040, z - 0.18); o.c.lerp(C('#1f1a18'), smooth(0.024, 0.017, e)); }
      o.leg = isLeg(o); o.rough = 0.78;
    },
    mat: { pattern: 0, iris: '#2a1810', lid: '#1f1a18', strand: 6, lidY: [0.5, -0.7, 0.05] },
    anim: { ...CAT_ANIM, step: 0.68, runStep: 1.25, walkSp: 1.0, runSp: 4.0, lift: 0.09, runDuty: 0.4, flex: 0.1, sway: 0.05, twist: 0.07, lieDrop: 0.60, lieReach: 0.16, lieHind: 0.06, lieSplay: 0.08, sleepHead: 0.12, sleepY: 0.08, grazeHead: 0.6, grazeY: 0.07, grazePitch: 0.2, grazeDrop: -0.06, tailAmp: 0.1, tailRun: 0, jawMax: 0.6, off: { HL: 0, FL: 0.2, HR: 0.5, FR: 0.7 }, sit: { y: -0.60, pitch: -0.66, n: 0.25, h: 0.40, hz: 0.30, hx: 0.12, tail: 0, back: 0.16 } },
  };

  // ==================== 大熊猫 ====================
  const PL = {
    F: { j: [[0.155, 0.58, 0.33], [0.185, 0.36, 0.255], [0.18, 0.155, 0.29], [0.18, 0.062, 0.325]] },
    H: { j: [[0.14, 0.60, -0.42], [0.19, 0.355, -0.35], [0.18, 0.145, -0.455], [0.18, 0.058, -0.405]] },
  };
  const HP = [0, 0.885, 0.62];
  const PANDA = {
    cell: 0.0195, fine: { y: [[0.70, 1.14, 0.0115]], z: [[0.54, 1.02, 0.0115]], x: [[0, 0.2, 0.012]] }, islCell: { 1: 0.012 }, furMax: 0.06, shells: 22, lodScale: 1.1,
    bones: { hips: [0, 0.68, -0.40], spine: [0, 0.72, -0.05], chest: [0, 0.70, 0.30], neck1: [0, 0.78, 0.45], head: HP, jaw: [0, 0.80, 0.70], ear: [0.14, 1.06, 0.62], tail: [[0.70, -0.66], [0.63, -0.72]] },
    legs: PL, mouth: [0.79, 1.0],
    sculpt(sc) {
      sc.loft('torso', [[0, 0.68, -0.66, 0.12, [0.13, 0.15], 'hips'], [0, 0.69, -0.52, 0.26, [0.22, 0.27], 'hips'], [0, 0.70, -0.25, 0.32, [0.255, 0.34], 'hips'], [0, 0.70, 0.02, 0.315, [0.245, 0.345], 'spine'], [0, 0.69, 0.24, 0.265, [0.245, 0.31], 'chest'], [0, 0.71, 0.42, 0.18, [0.19, 0.22], 'chest']], { k: 0.06 });
      sc.loft('neck', [[0, 0.74, 0.34, 0.19, [0.19, 0.22], 'chest'], [0, 0.82, 0.48, 0.17, [0.165, 0.175], 'neck1'], [0, 0.88, 0.60, 0.15, 0.15, 'head']], { k: 0.1 });
      bearFace(sc, HP, 1.32, { len: 0.88, w: 1.18, ear: 0.05 });
      sc.ell('puff', [0.125, 0.845, 0.70], [0.085, 0.10, 0.10], { k: 0.07, bone: 'head', tag: 'head' });
      limb(sc, 'F', PL.F.j, [0.12, 0.76, 0.26, 0.08, 0.15], [[0.115, 0.15], [0.108, 0.125], [0.098, 0.108], [0.090, 0.095], [0.085, 0.088], [0.085, 0.085], [0.088, 0.08]], { k: 0.07 });
      limb(sc, 'H', PL.H.j, [0.12, 0.70, -0.40, 0.12, 0.18], [[0.135, 0.19], [0.122, 0.148], [0.105, 0.118], [0.088, 0.095], [0.080, 0.085], [0.082, 0.075], [0.086, 0.07]], { k: 0.07 });
      for (const [k, z] of [['F', 0.365], ['H', -0.365]]) sc.ell('paw' + k, [0.18, 0.045, z], [0.088, 0.046, 0.105], { k: 0.05, bone: k + 'p', tag: 'paw' });
      sc.ell('tail', [0, 0.655, -0.70], [0.055, 0.075, 0.04], { k: 0.04, bone: 'tail1' });
    },
    rigid(M, sex, add) { bearFaceRigid(M, add, HP, 1.32, { len: 0.88, ez: 0.017, er: 0.0165 }); bearClaws(M, add, PL, 0.115, '#3a332e', 0.62); },
    paint(o) {
      const wh = C('#f5f1e8'), bk = C('#1c1917');
      o.c.copy(wh);
      let b = 0;
      if (o.tag === 'legF' || o.tag === 'legH' || o.tag === 'paw') b = o.tag === 'legH' ? smooth(0.62, 0.54, o.y) : 1;
      if (o.tag === 'torso') b = smooth(0.06, 0.13, o.z + (o.y - 0.7) * 0.1) * smooth(0.52, 0.44, o.z);
      if (o.tag === 'neck') b = smooth(0.50, 0.44, o.z + (0.8 - o.y) * 0.2);
      if (o.tag === 'ear') b = 1;
      const q = 1.32, x = o.ax / q, y = (o.y - HP[1]) / q, z = (o.z - HP[2]) / q;
      if (o.tag === 'head') {
        const u = (x - 0.064) * 0.85 + (y - 0.030) * 0.55, v = -(x - 0.064) * 0.55 + (y - 0.030) * 0.85;
        b = smooth(1.12, 0.9, Math.hypot(u / 0.024, v / 0.040)) * smooth(0.10, 0.13, z);
      }
      if (o.tag === 'jaw' && o.ny > 0.5) o.c.set('#5a3438');
      o.c.lerp(bk, b);
      if (o.tag === 'torso' && b < 0.5) o.c.lerp(C('#e2d6bd'), smooth(0, -0.9, o.ny) * 0.4);
      o.fur = 0.040;
      if (o.tag === 'head') o.fur = lerp(0.032, 0.006, smooth(0.10, 0.23, z)) + 0.012 * smooth(0.08, 0.13, x);
      if (o.tag === 'jaw') o.fur = 0.008;
      if (o.tag === 'ear') o.fur = 0.022;
      if (o.tag === 'paw') o.fur = 0.018;
      o.leg = isLeg(o); o.rough = 0.8;
    },
    mat: { pattern: 0, iris: '#3d2412', lid: '#1c1917', strand: 6.5, lidY: [0.7, -0.85, 0], morphPat: '#8a5a34' },
    anim: {
      ...CAT_ANIM, step: 0.42, runStep: 0.75, walkSp: 0.7, runSp: 2.5, lift: 0.06, runDuty: 0.45, flex: 0.06, sway: 0.07, twist: 0.08, lieDrop: 0.36, lieReach: 0.13, lieHind: 0.06, lieSplay: 0.08, sleepHead: 0.05, sleepY: 0.06, grazeHead: 0.8, grazeY: 0.06, grazePitch: 0.1, tailAmp: 0.05, tailRun: 0, jawMax: 0.4, off: { HL: 0, FL: 0.2, HR: 0.5, FR: 0.7 },
      sit: { y: -0.36, pitch: -1.12, n: 0.55, h: 0.62, hz: 0.42, hx: 0.12, tail: 0, arms: { Fw: 1, Fx: 0.0, Fy: 0.62, Fz: 0.06, Ff: 0.9, Fp: 0.2 }, eat: { Fx: -0.115, Fy: 0.80, Fz: 0.11, Ff: 1.9, Fp: -1.0, asym: 0.02 } },
    },
    attach(rig) {
      const m = new THREE.Mesh(tubeG([[0, 0.55, 0], [0, 0.0, 0.0], [0, -0.45, 0]], () => 0.014, 6, 7), new THREE.MeshStandardMaterial({ color: '#86a83c', roughness: 0.6 }));
      const lf = new THREE.MeshStandardMaterial({ color: '#6d9a34', roughness: 0.7, side: THREE.DoubleSide });
      for (let i = 0; i < 9; i++) { const l = new THREE.Mesh(new THREE.PlaneGeometry(0.035, 0.2, 1, 3).translate(0, 0.1, 0), lf); l.position.y = 0.15 + i * 0.045; l.rotation.set(0.9, i * 2.4, 0, 'YXZ'); m.add(l); }
      m.visible = false; m.position.set(-0.17, -0.05, 0.06); m.rotation.z = 1.15;
      rig.bones.FpL.add(m); rig.prop = m;
    },
    update(rig, s) { rig.prop.visible = s.pose === 'siteat'; },
  };

  // ==================== 小熊猫 ====================
  const RED = {
    scale: 0.56, cell: 0.0175, fine: { y: [[0.86, 1.22, 0.0105]], z: [[0.80, 1.20, 0.0105]], x: [[0, 0.17, 0.011]] }, islCell: { 1: 0.011 }, furMax: 0.07, shells: 22, lodScale: 0.7,
    bones: { ...CAT_BONES, ear: [0.10, 1.10, 0.90] }, legs: CAT_LEGS, mouth: [0.92, 1.19],
    sculpt(sc) {
      catBody(sc, { fat: 1.2, w: 1.32, leg: 1.42, neck: 1.22, tailR: 0.095, tailTaper: -0.03, tailTip: 0.9 });
      sc.loft('head', [[0, 0.99, 0.84, 0.115, 0.11, 'head'], [0, 1.005, 0.93, 0.158, [0.125, 0.125], 'head'], [0, 0.99, 1.02, 0.135, [0.108, 0.108], 'head'], [0, 0.96, 1.09, 0.070, [0.062, 0.056], 'head'], [0, 0.945, 1.15, 0.045, [0.040, 0.034], 'head'], [0, 0.942, 1.178, 0.032, 0.026, 'head']], { k: 0.06 });
      sc.ell('cheek', [0.118, 0.96, 0.96], [0.060, 0.075, 0.07], { k: 0.05, bone: 'head', tag: 'head' });
      sc.loft('ear', [[0.10, 1.085, 0.91, 0.05, 0.024, 'ear'], [0.132, 1.15, 0.91, 0.048, 0.022, 'ear'], [0.160, 1.21, 0.91, 0.018, 0.012, 'ear']], { k: 0.025 });
      sc.loft('earIn', [[0.112, 1.11, 0.936, 0.030, 0.014], [0.136, 1.155, 0.934, 0.028, 0.013], [0.154, 1.19, 0.93, 0.010, 0.008]], { k: 0.012, sub: true });
      sc.loft('jaw', [[0, 0.915, 1.0, 0.060, [0.028, 0.034], 'jaw'], [0, 0.910, 1.08, 0.038, [0.018, 0.022], 'jaw'], [0, 0.915, 1.14, 0.026, [0.014, 0.016], 'jaw']], { k: 0.015, isl: 1 });
    },
    rigid(M, sex, add) {
      eyes(M, add, 0.068, 1.008, 1.090, 0.0205, 0.42, 0.05);
      add(M, ellG([0, 0.965, 1.196], [0.024, 0.019, 0.015]), 'head', '#17110f', { rough: 0.25 });
      add(M, ellG([0, 0.928, 1.07], [0.022, 0.007, 0.06]), 'jaw', '#d9787c', { rough: 0.4 });
    },
    paint(o) {
      const rd = C('#b4501d'), dk = C('#241310'), wh = C('#fbf3e4');
      o.c.copy(rd).lerp(C('#8f3a14'), smooth(0.5, 1, o.ny) * 0.4);
      if (o.tag === 'torso' || o.tag === 'neck') o.c.lerp(dk, smooth(-0.25, -0.7, o.ny));
      if (o.tag === 'legF' || o.tag === 'legH' || o.tag === 'paw') o.c.lerp(dk, smooth(0.72, 0.56, o.y));
      if (o.tag === 'tail') { const d = Math.hypot(o.y - 0.84, o.z + 0.7); o.c.set('#c4632a').lerp(C('#f0c48c'), smooth(-0.2, 0.25, Math.sin(d * 36 + 1))); if (d > 0.8) o.c.lerp(dk, 0.7); }
      if (o.tag === 'head') {
        const e = Math.hypot(o.ax - 0.068, o.y - 1.010);
        let w = Math.max(smooth(0.985, 0.955, o.y) * smooth(1.0, 1.06, o.z), g(Math.hypot(o.ax - 0.07, o.y - 1.052), 0, 0.022) * smooth(1.0, 1.04, o.z) * 1.2, smooth(0.10, 0.128, o.ax) * smooth(1.02, 0.98, o.y) * smooth(0.90, 0.96, o.z) * 1.1, smooth(1.10, 1.13, o.z));
        w *= 1 - g(o.ax, 0.078 + (1.0 - o.y) * 0.15, 0.016) * smooth(1.0, 0.98, o.y) * 0.95;
        o.c.lerp(wh, clamp(w, 0, 1)); o.c.lerp(dk, smooth(0.028, 0.022, e) * smooth(1.04, 1.07, o.z));
        if (o.ny < -0.7 && o.z < 1.08) o.c.lerp(dk, 0.7);
      }
      if (o.tag === 'ear') o.c.copy(o.nz > 0.1 ? C('#f7ead6') : rd);
      if (o.tag === 'jaw') o.c.copy(o.ny > 0.5 ? C('#8d3f42') : wh);
      o.fur = 0.042;
      if (o.tag === 'head') o.fur = lerp(0.034, 0.006, smooth(1.0, 1.12, o.z)) + 0.02 * smooth(0.09, 0.14, o.ax);
      if (o.tag === 'tail') o.fur = 0.055;
      if (o.tag === 'jaw') o.fur = 0.006;
      if (o.tag === 'ear') o.fur = 0.018;
      if (o.tag === 'paw') o.fur = 0.02;
      if (o.tag === 'legF' || o.tag === 'legH') o.fur = 0.028;
      o.leg = isLeg(o); o.rough = 0.82;
    },
    mat: { pattern: 0, iris: '#3a2010', lid: '#241310', strand: 5.5, lidY: [0.72, -0.85, 0] },
    anim: { ...CAT_ANIM, tailAmp: 0.18, tailUp: 0.5, sway: 0.05, sit: { ...CAT_ANIM.sit, y: -0.36, pitch: -1.05, n: 0.35, h: 0.72, hz: 0.22, hx: 0.07, arms: { Fw: 1, Fx: 0, Fy: 0.95, Fz: 0.20, Ff: 1.0, Fp: 0.4 }, eat: { Fx: -0.06, Fy: 1.10, Fz: 0.24, Ff: 1.7, Fp: -0.6, asym: 0.01 } } },
  };

  // ==================== 雪豹 ====================
  const SNOW = {
    scale: 0.8, cell: 0.0165, fine: { y: [[0.86, 1.12, 0.0085]], z: [[0.82, 1.22, 0.0085]], x: [[0, 0.115, 0.009]] }, islCell: { 1: 0.011 }, furMax: 0.07, shells: 22, lodScale: 0.9,
    bones: CAT_BONES, legs: CAT_LEGS, mouth: [0.93, 1.18],
    sculpt(sc) { catBody(sc, { fat: 1.08, w: 1.1, leg: 1.2, neck: 1.12, tailR: 0.060, tailTaper: 0.0, tailTip: 0.95 }); catHead(sc, { hs: 1.06, len: 0.9, ear: 0.9 }); },
    rigid(M, sex, add) { catRigid(M, add, { hs: 1.06, len: 0.9, nose: '#a9807a' }); },
    paint(o) {
      const loc = () => { headLocal(o, 1.06); o.hz = 0.93 + (o.hz - 0.93) / 0.9; o.ed = Math.hypot(o.hx - 0.0635, o.hy - 1.008, o.hz - 1.068); };
      loc();
      const gr = C('#c9c3b6'), wh = C('#f7f4ec');
      o.c.copy(gr).lerp(C('#a9a294'), smooth(0.4, 1, o.ny) * 0.6);
      let w = 0;
      if (o.tag === 'torso' || o.tag === 'neck') w = smooth(-0.2, -0.8, o.ny);
      if (o.tag === 'paw' || o.tag === 'jaw' || o.tag === 'muzzle') w = 0.9;
      if (o.tag === 'legF' || o.tag === 'legH') w = smooth(0.02, -0.03, o.ax - 0.125) * 0.8;
      if (o.tag === 'head') w = Math.max(smooth(0.965, 0.93, o.hy), g(o.hy, 1.05, 0.012) * g(o.hx, 0.052, 0.022) * smooth(0.98, 1.02, o.hz), g(o.ed, 0.032, 0.012) * smooth(1.0, 0.98, o.hy));
      o.c.lerp(wh, clamp(w, 0, 1));
      if (o.tag === 'ear') o.c.set(o.nz > 0.35 ? '#efe9dc' : '#2a2725');
      if (o.tag === 'jaw' && o.ny > 0.45) o.c.set('#8d3f42');
      if (o.tag === 'head') o.c.lerp(C('#1a1614'), smooth(0.030, 0.024, o.ed));
      let str = o.tag === 'torso' || o.tag === 'neck' || o.tag === 'legF' || o.tag === 'legH' || o.tag === 'tail' ? 1 - w * 0.9 : 0;
      if (o.tag === 'head') str = smooth(1.05, 1.0, o.hz) * (1 - w) * smooth(0.03, 0.045, o.ed) * smooth(1.03, 1.06, o.hy) * 0.9;
      if (o.tag === 'neck') str *= 1 - smooth(0.74, 0.86, o.z) * 0.8;
      o.str = str; o.fur = catFur(o, 0.036); if (o.tag === 'tail') o.fur = 0.05;
      o.leg = isLeg(o); o.rough = 0.82;
    },
    mat: { pattern: PAT.rosette, patCol: '#4a423b', patScale: 9.5, iris: '#a9c4b4', lid: '#1a1614', strand: 6, lidY: [0.44, -0.62, 0.22], morphPat: '#8a7a68' },
    anim: { ...CAT_ANIM, tailAmp: 0.2, tailRun: 0.5 },
  };

  // ==================== 水豚 ====================
  const CPL = {
    F: { j: [[0.10, 0.42, 0.30], [0.12, 0.27, 0.245], [0.115, 0.12, 0.265], [0.115, 0.042, 0.285]] },
    H: { j: [[0.09, 0.44, -0.33], [0.125, 0.27, -0.245], [0.115, 0.13, -0.355], [0.115, 0.04, -0.32]] },
  };
  const CAPY = {
    cell: 0.0135, fine: { y: [[0.46, 0.78, 0.009]], z: [[0.40, 0.86, 0.009]], x: [[0, 0.1, 0.009]] }, islCell: { 1: 0.009 }, furMax: 0.03, shells: 18, lodScale: 0.75,
    bones: { hips: [0, 0.50, -0.32], spine: [0, 0.52, -0.04], chest: [0, 0.50, 0.26], neck1: [0, 0.54, 0.40], head: [0, 0.60, 0.51], jaw: [0, 0.545, 0.57], ear: [0.066, 0.715, 0.515], tail: [[0.50, -0.52], [0.47, -0.54]] },
    legs: CPL, mouth: [0.515, 0.80],
    sculpt(sc) {
      sc.loft('torso', [[0, 0.48, -0.53, 0.10, [0.11, 0.13], 'hips'], [0, 0.48, -0.42, 0.185, [0.17, 0.20], 'hips'], [0, 0.495, -0.20, 0.225, [0.175, 0.285], 'hips'], [0, 0.50, 0.03, 0.225, [0.165, 0.30], 'spine'], [0, 0.50, 0.22, 0.19, [0.165, 0.265], 'chest'], [0, 0.52, 0.37, 0.13, [0.135, 0.165], 'chest']], { k: 0.05 });
      sc.loft('neck', [[0, 0.52, 0.30, 0.135, [0.145, 0.17], 'chest'], [0, 0.565, 0.43, 0.11, [0.115, 0.13], 'neck1'], [0, 0.60, 0.51, 0.095, 0.10, 'head']], { k: 0.09 });
      sc.loft('head', [[0, 0.625, 0.49, 0.080, [0.078, 0.085], 'head'], [0, 0.625, 0.57, 0.092, [0.080, 0.082], 'head'], [0, 0.605, 0.67, 0.078, [0.075, 0.062], 'head'], [0, 0.590, 0.76, 0.070, [0.073, 0.052], 'head'], [0, 0.585, 0.805, 0.060, [0.064, 0.042], 'head'], [0, 0.585, 0.828, 0.036, 0.035, 'head']], { k: 0.04, sq: 2.35 });
      sc.ell('brow', [0.068, 0.670, 0.615], [0.018, 0.016, 0.03], { k: 0.02, bone: 'head', tag: 'head' });
      sc.ell('nost', [0.026, 0.632, 0.828], [0.009, 0.007, 0.012], { k: 0.008, sub: true });
      sc.ell('ear', [0.072, 0.722, 0.508], [0.022, 0.024, 0.012], { k: 0.012, bone: 'ear', rot: [-0.2, 0.7, -0.3] });
      sc.loft('jaw', [[0, 0.555, 0.60, 0.060, [0.03, 0.035], 'jaw'], [0, 0.535, 0.70, 0.048, [0.02, 0.026], 'jaw'], [0, 0.532, 0.775, 0.040, [0.016, 0.022], 'jaw']], { k: 0.015, isl: 1 });
      limb(sc, 'F', CPL.F.j, [0.09, 0.52, 0.24, 0.06, 0.11], [[0.075, 0.105], [0.066, 0.082], [0.052, 0.060], [0.042, 0.047], [0.035, 0.038], [0.034, 0.036], [0.040, 0.040]], { k: 0.05 });
      limb(sc, 'H', CPL.H.j, [0.08, 0.50, -0.32, 0.09, 0.15], [[0.095, 0.145], [0.082, 0.108], [0.060, 0.072], [0.044, 0.050], [0.036, 0.041], [0.036, 0.036], [0.042, 0.038]], { k: 0.05 });
      for (const [k, z] of [['F', 0.305], ['H', -0.295]]) for (let i = 0; i < 3; i++) sc.ell('toe', [0.115 + (i - 1) * 0.026, 0.022, z + 0.02 + (i === 1 ? 0.012 : 0)], [0.016, 0.020, 0.036], { k: 0.015, bone: k + 'p', tag: 'paw' });
    },
    rigid(M, sex, add) {
      eyes(M, add, 0.0805, 0.657, 0.624, 0.0165, 1.0, 0.15);
      for (const s of [1, -1]) add(M, new THREE.BoxGeometry(0.017, 0.032, 0.007).translate(0.0095 * s, 0.556, 0.806), 'head', '#e6cf98', { rough: 0.35 });
    },
    paint(o) {
      o.c.set('#8f6236').lerp(C('#6b4524'), smooth(0.4, 1, o.ny) * 0.5).lerp(C('#b98d56'), smooth(-0.3, -0.9, o.ny) * 0.5);
      if (o.tag === 'paw') o.c.set('#3b2a1e');
      if (o.tag === 'head') o.c.lerp(C('#3d2a1c'), smooth(0.74, 0.82, o.z) * 0.75 + smooth(0.60, 0.545, o.y) * 0.3);
      if (o.tag === 'jaw') o.c.set(o.ny > 0.5 ? '#6b3a36' : '#8a6a48');
      if (o.tag === 'ear') o.c.set('#4a3222');
      o.fur = o.tag === 'head' ? lerp(0.016, 0.004, smooth(0.62, 0.78, o.z)) : o.tag === 'paw' || o.tag === 'jaw' || o.tag === 'ear' ? 0.004 : o.y < 0.2 ? 0.006 : 0.024;
      o.leg = isLeg({ ...o, y: o.y * 2 }); o.rough = 0.85;
    },
    mat: { pattern: 0, iris: '#2a180e', lid: '#5a3c22', strand: 5.5, lidY: [0.5, -0.75, 0.05] },
    anim: { type: 'quad', step: 0.32, runStep: 0.75, walkSp: 0.7, runSp: 3.0, duty: 0.64, runDuty: 0.35, lift: 0.045, bob: 0.008, runBob: 0.045, flex: 0.1, lie: 'cat', lieDrop: 0.245, lieReach: 0.06, lieHind: 0.02, lieSplay: 0.03, sleepHead: 0.12, sleepY: 0.05, sleepCurl: 0.1, grazeHead: 0.5, grazeY: 0.03, grazePitch: 0.16, grazeDrop: -0.03, wristFlex: 0.8, jawMax: 0.4, jawRest: -0.09, earMove: 0.5, sit: { y: -0.20, pitch: -0.40, n: 0.12, h: 0.26, hz: 0.07, hx: 0.02, tail: 0, back: 0.05 } },
  };

  // ==================== 红袋鼠 ====================
  const KL = {
    H: { j: [[0.11, 0.60, -0.02], [0.155, 0.40, 0.20], [0.135, 0.085, -0.10], [0.135, 0.032, 0.22]] },
    F: { bend: -1, j: [[0.105, 1.045, 0.185], [0.125, 0.905, 0.145], [0.105, 0.83, 0.29], [0.10, 0.775, 0.335]] },
  };
  const ROO = {
    cell: 0.0155, fine: { y: [[1.16, 1.60, 0.0085]], z: [[0.15, 0.56, 0.0085]], x: [[0, 0.09, 0.0085]] }, islCell: { 1: 0.009 }, furMax: 0.03, shells: 16, lodScale: 0.9,
    bones: { hips: [0, 0.62, -0.04], spine: [0, 0.80, 0.05], chest: [0, 1.00, 0.13], neck1: [0, 1.15, 0.20], head: [0, 1.27, 0.255], jaw: [0, 1.225, 0.30], ear: [0.038, 1.35, 0.235], tail: [[0.50, -0.20], [0.34, -0.40], [0.20, -0.62], [0.115, -0.86], [0.085, -1.10]] },
    legs: KL, mouth: [1.20, 0.505],
    sculpt(sc) {
      sc.loft('torso', [[0, 0.44, -0.10, 0.12, [0.11, 0.10], 'hips'], [0, 0.56, -0.07, 0.185, [0.165, 0.175], 'hips'], [0, 0.70, 0.0, 0.185, [0.155, 0.185], 'hips'], [0, 0.85, 0.08, 0.155, [0.13, 0.165], 'spine'], [0, 0.98, 0.135, 0.125, [0.105, 0.125], 'chest'], [0, 1.08, 0.17, 0.098, [0.085, 0.09], 'chest'], [0, 1.15, 0.195, 0.065, 0.065, 'chest']], { k: 0.05 });
      sc.loft('neck', [[0, 1.08, 0.165, 0.075, 0.075, 'chest'], [0, 1.18, 0.21, 0.058, 0.062, 'neck1'], [0, 1.26, 0.25, 0.054, 0.056, 'head']], { k: 0.06 });
      sc.loft('head', [[0, 1.30, 0.225, 0.048, 0.05, 'head'], [0, 1.298, 0.285, 0.062, [0.055, 0.060], 'head'], [0, 1.268, 0.355, 0.050, [0.044, 0.044], 'head'], [0, 1.232, 0.43, 0.034, [0.032, 0.030], 'head'], [0, 1.212, 0.48, 0.027, [0.027, 0.022], 'head'], [0, 1.206, 0.50, 0.018, 0.016, 'head']], { k: 0.035 });
      sc.ell('brow', [0.046, 1.308, 0.332], [0.015, 0.012, 0.024], { k: 0.018, bone: 'head', tag: 'head', rot: [0.4, 0, 0] });
      sc.loft('ear', [[0.038, 1.335, 0.24, 0.018, 0.014, 'ear'], [0.055, 1.405, 0.235, 0.030, 0.016, 'ear'], [0.072, 1.485, 0.235, 0.027, 0.013, 'ear'], [0.085, 1.555, 0.24, 0.007, 0.006, 'ear']], { k: 0.015 });
      sc.loft('earIn', [[0.050, 1.385, 0.256, 0.017, 0.010], [0.068, 1.46, 0.254, 0.019, 0.010], [0.080, 1.52, 0.252, 0.008, 0.006]], { k: 0.008, sub: true });
      sc.loft('jaw', [[0, 1.235, 0.32, 0.034, [0.018, 0.024], 'jaw'], [0, 1.200, 0.40, 0.023, [0.012, 0.016], 'jaw'], [0, 1.182, 0.465, 0.017, [0.010, 0.013], 'jaw']], { k: 0.01, isl: 1 });
      sc.loft('legH', [[0.085, 0.60, -0.06, 0.09, 0.15, 'hips'], [0.125, 0.555, 0.02, 0.095, 0.155, 'Hu'], [0.15, 0.475, 0.12, 0.080, 0.115, 'Hu'], [0.158, 0.405, 0.185, 0.056, 0.072, ['Hu', 'Hl']], [0.150, 0.26, 0.055, 0.042, 0.052, 'Hl'], [0.138, 0.12, -0.075, 0.029, 0.036, 'Hl'], [0.135, 0.075, -0.095, 0.032, 0.032, ['Hl', 'Hf']], [0.135, 0.045, 0.04, 0.036, 0.026, 'Hf'], [0.135, 0.034, 0.21, 0.036, 0.026, ['Hf', 'Hp']], [0.135, 0.026, 0.32, 0.022, 0.018, 'Hp']], { k: 0.05 });
      sc.loft('legF', [[0.075, 1.06, 0.15, 0.04, 0.055, 'chest'], [0.108, 1.03, 0.18, 0.040, 0.046, ['chest', 'Fu']], [0.125, 0.905, 0.15, 0.027, 0.029, ['Fu', 'Fl']], [0.108, 0.84, 0.275, 0.019, 0.020, ['Fl', 'Ff']], [0.10, 0.785, 0.325, 0.020, 0.018, ['Ff', 'Fp']], [0.098, 0.755, 0.345, 0.012, 0.010, 'Fp']], { k: 0.03 });
      sc.loft('tail', [[0, 0.52, -0.12, 0.11, 0.12, 'hips'], [0, 0.44, -0.27, 0.085, 0.092, 'tail1'], [0, 0.31, -0.45, 0.066, 0.070, 'tail2'], [0, 0.185, -0.66, 0.050, 0.052, 'tail3'], [0, 0.10, -0.88, 0.040, 0.040, 'tail4'], [0, 0.07, -1.12, 0.028, 0.028, 'tail5'], [0, 0.06, -1.25, 0.012, 0.012, 'tail5']], { k: 0.08 });
    },
    rigid(M, sex, add) {
      eyes(M, add, 0.0475, 1.286, 0.334, 0.017, 1.0, 0.1);
      add(M, ellG([0, 1.217, 0.512], [0.019, 0.014, 0.010]), 'head', '#1b1311', { rough: 0.3 });
      for (const s of [1, -1]) {
        const sd = s > 0 ? 'L' : 'R';
        add(M, coneG([0.135 * s, 0.03, 0.31], [0.135 * s, 0.012, 0.375], 0.016, 0.003), 'Hp' + sd, '#1d1714', { rough: 0.4 });
        for (let i = -1; i < 2; i++) add(M, coneG([(0.098 + i * 0.010) * s, 0.755, 0.35], [(0.098 + i * 0.012) * s, 0.725, 0.368], 0.005, 0.001, 5), 'Fp' + sd, '#1d1714', { rough: 0.4 });
      }
    },
    paint(o) {
      o.c.set('#b06a3f').lerp(C('#8f4e2a'), smooth(-0.2, -1, o.nz) * 0.5);
      let w = 0;
      if (o.tag === 'torso' || o.tag === 'neck') w = smooth(0.3, 0.85, o.nz);
      if (o.tag === 'legH') w = smooth(0.02, -0.03, o.ax - 0.14) * 0.6;
      if (o.tag === 'jaw') w = 0.9;
      if (o.tag === 'head') w = smooth(1.235, 1.205, o.y) * 0.7 + g(o.y, 1.25, 0.012) * smooth(0.035, 0.045, o.ax) * 0.3;
      if (o.tag === 'tail') w = 0.25;
      o.c.lerp(C('#efdcc0'), clamp(w, 0, 1));
      if (o.tag === 'head') o.c.lerp(C('#4a2f22'), smooth(0.45, 0.49, o.z) * 0.8);
      if (o.tag === 'ear') o.c.set(o.nz > 0.3 ? '#e2c3a4' : '#7c4a2e');
      if ((o.tag === 'legH' && o.y < 0.08) || (o.tag === 'legF' && o.y < 0.84)) o.c.lerp(C('#33231b'), 0.75);
      o.fur = o.tag === 'head' || o.tag === 'ear' ? 0.005 : o.tag === 'jaw' || o.y < 0.1 ? 0.003 : o.tag === 'legF' ? 0.006 : 0.017;
      o.leg = o.tag === 'torso' ? 1 : isLeg({ ...o, y: o.y + 0.1 });
      if (o.tag === 'tail') { o.leg = 0; o.fur = 0.012; }
      o.rough = 0.82;
    },
    mat: { pattern: 0, iris: '#2a180f', lid: '#5a3420', strand: 7, lidY: [0.65, -0.8, 0.1] },
    anim: {
      type: 'hop', step: 0.4, walkSp: 2, lie: 'cat', lieDrop: 0.36, grazeHead: 0.9, grazeY: 0.06, tailAmp: 0.06, tailCurl: 0.02, jawMax: 0.3, jawRest: -0.1, earMove: 0.6, sleepY: 0.3,
      poses: { stand: {}, graze: { pitch: 0.62, n: 0.65, h: 0.0, y: -0.1 }, drink: { pitch: 0.8, n: 0.75, h: 0.0, y: -0.12 }, lie: { y: -0.34, pitch: 0.55, n: -0.35, h: 0.0 }, sleep: { y: -0.36, pitch: 0.75, n: 0.1, h: 0.2, lid: 1 }, sit: {}, call: { n: -0.2, h: -0.2, jaw: 0.3 }, alert: { pitch: -0.18, n: -0.05 } },
      custom(rig, s, dt, c) {
        const B = rig.bones, { P, t, breath } = c;
        const mvv = smooth(0.15, 0.6, s.speed), L = 1.35, duty = 0.36;
        if (mvv > 0.03) rig.phase = (rig.phase + dt * s.speed / L) % 1; else rig.phase += (Math.round(rig.phase) - rig.phase) * Math.min(1, dt * 6);
        const ph = ((rig.phase % 1) + 1) % 1;
        const airT = ph > duty ? (ph - duty) / (1 - duty) : 0, air = airT * (1 - airT) * 4 * mvv, st = ph < duty ? ph / duty : 0;
        const y = P.y + air * 0.34 - (ph < duty ? Math.sin(Math.PI * st) * 0.09 : 0) * mvv, pitch = P.pitch + mvv * (0.62 + Math.sin(ph * Math.PI * 2) * 0.12);
        rig.body.position.y = y;
        B.hips.rotation.set(pitch, 0, Math.sin(t * 0.4) * 0.015); B.spine.rotation.set(-pitch * 0.12, 0, 0); B.chest.rotation.set(breath * 0.012 - pitch * 0.12, 0, 0);
        const J = rig.L.H, m = c.parentMat(rig, 'hips').clone().invert();
        for (const q of [1, -1]) {
          let z3 = J.j[3][2], y3 = J.j[3][1], th = J.tc, pw = 0;
          const S = L * duty;
          if (ph < duty) { z3 += S * (0.5 - st) * mvv; const o = smooth(0.35, 1, st) * mvv; th -= o * 1.15; pw = o * 0.9; }
          else { const e = airT * airT * (3 - 2 * airT); z3 += S * (-0.5 + e) * mvv; y3 += (Math.sin(Math.PI * airT) * 0.12 + air * 0.34) * mvv; th -= (1.15 * (1 - e) + Math.sin(Math.PI * airT) * 0.35) * mvv; pw = 0.9 * (1 - e) * mvv; }
          c.solveLeg(rig, J, q, J.j[2][0] * q, y3 + Math.cos(th) * J.c - y, z3 - Math.sin(th) * J.c, th, pw, pitch, m);
          const sd = q > 0 ? 'L' : 'R', arm = Math.sin(t * 0.7 + q) * 0.04, gz = s.pose === 'graze' || s.pose === 'drink' ? 1 : 0;
          B['Fu' + sd].rotation.set(-0.15 - mvv * 0.3 - gz * 0.75 + arm, 0, 0); B['Fl' + sd].rotation.set(-0.3 - mvv * 0.4 + gz * 0.4, 0, 0);
        }
        P.n1 += (((rig.P[s.pose] || {}).n ?? 0) - mvv * 0.55 - P.n1) * Math.min(1, dt * 5);
        rig.tailBase = -pitch * 0.92 - air * 0.25 + (y < -0.1 ? 0.2 : 0);
        return true;
      },
    },
    update(rig) { const B = rig.bones; B.tail1.rotation.x = rig.tailBase || 0; for (let i = 2; i <= 5; i++) B['tail' + i].rotation.x *= 0.5; },
  };

  return { polarbear: POLAR, panda: PANDA, redpanda: RED, snowleopard: SNOW, capybara: CAPY, kangaroo: ROO };
}
