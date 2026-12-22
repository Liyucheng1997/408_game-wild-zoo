// 鸟类：帝企鹅、火烈鸟、蓝孔雀
import * as THREE from 'three';
import { smooth, lerp, rng } from '../core/geom.js';

export function registerBirds(K) {
  const { C, g, eyes, ellG, coneG, tubeG, PAT } = K;

  // ==================== 帝企鹅 ====================
  const NL = { H: { j: [[0.07, 0.24, 0.0], [0.085, 0.15, 0.06], [0.080, 0.06, 0.0], [0.080, 0.022, 0.03]] } };
  const PENG = {
    cell: 0.013, fine: { y: [[0.84, 1.14, 0.0075]], z: [[-0.02, 0.26, 0.0075]], x: [[0, 0.1, 0.0075]] }, lodScale: 0.7,
    bones: { hips: [0, 0.30, -0.02], spine: [0, 0.50, -0.01], chest: [0, 0.70, 0.0], neck1: [0, 0.85, 0.01], neck2: [0, 0.92, 0.015], head: [0, 0.99, 0.02], tail: [[0.13, -0.17], [0.07, -0.24]], extra: [{ n: 'wing', p: 'chest', side: 1, v: [0.165, 0.75, 0.0] }, { n: 'wing2', p: 'wing', pside: 1, side: 1, v: [0.205, 0.56, -0.01] }] },
    legs: NL,
    sculpt(sc) {
      sc.loft('torso', [[0, 0.10, -0.03, 0.10, [0.09, 0.10], 'hips'], [0, 0.20, -0.02, 0.175, [0.15, 0.165], 'hips'], [0, 0.36, -0.01, 0.205, [0.165, 0.20], 'hips'], [0, 0.54, 0.0, 0.200, [0.155, 0.19], 'spine'], [0, 0.70, 0.0, 0.170, [0.135, 0.155], 'chest'], [0, 0.82, 0.005, 0.118, [0.10, 0.108], 'chest'], [0, 0.90, 0.012, 0.085, 0.082, ['chest', 'neck1']]], { k: 0.03 });
      sc.loft('neck', [[0, 0.86, 0.01, 0.092, 0.088, 'neck1'], [0, 0.94, 0.015, 0.080, 0.080, 'neck2'], [0, 1.0, 0.02, 0.082, 0.088, 'head']], { k: 0.05 });
      sc.ell('head', [0, 1.015, 0.032], [0.082, 0.082, 0.098], { k: 0.04, bone: 'head', tag: 'head' });
      sc.loft('beakb', [[0, 1.012, 0.10, 0.032, 0.030, 'head'], [0, 1.006, 0.145, 0.018, 0.018, 'head']], { k: 0.03, tag: 'head' });
      sc.loft('wing', [[0.150, 0.765, 0.0, 0.03, 0.05, ['chest', 'wing']], [0.185, 0.68, 0.0, 0.020, 0.062, 'wing'], [0.208, 0.56, -0.005, 0.016, 0.064, ['wing', 'wing2']], [0.222, 0.44, -0.015, 0.013, 0.052, 'wing2'], [0.228, 0.35, -0.03, 0.008, 0.022, 'wing2']], { k: 0.02 });
      sc.loft('tail', [[0, 0.16, -0.13, 0.07, 0.03, 'hips'], [0, 0.09, -0.21, 0.05, 0.018, 'tail1'], [0, 0.05, -0.27, 0.025, 0.010, 'tail2']], { k: 0.04 });
      sc.loft('legH', [[0.072, 0.20, 0.0, 0.055, 0.065, 'hips'], [0.080, 0.10, 0.01, 0.040, 0.044, ['Hl', 'Hf']], [0.080, 0.045, 0.01, 0.030, 0.032, 'Hf']], { k: 0.04 });
      sc.ell('foot', [0.082, 0.020, 0.052], [0.046, 0.017, 0.072], { k: 0.02, bone: 'Hp', tag: 'paw' });
      for (let i = -1; i < 2; i++) sc.ell('toe', [0.082 + i * 0.030, 0.014, 0.108 - Math.abs(i) * 0.012], [0.013, 0.013, 0.036], { k: 0.012, bone: 'Hp', tag: 'paw', rot: [0, i * 0.3, 0] });
    },
    rigid(M, sex, add) {
      eyes(M, add, 0.069, 1.034, 0.078, 0.0135, 0.95, 0);
      add(M, tubeG([[0, 1.014, 0.115], [0, 1.013, 0.17], [0, 1.0, 0.215], [0, 0.985, 0.235]], (t) => lerp(0.0175, 0.003, t), 14, 9), 'head', '#1c1b1f', { rough: 0.3 });
      add(M, tubeG([[0, 1.0, 0.115], [0, 0.997, 0.165], [0, 0.986, 0.212]], (t) => lerp(0.013, 0.003, t), 12, 8), 'head', '#e0823f', { rough: 0.35 });
    },
    paint(o) {
      const bk = C('#1d2127'), gy = C('#5c6a7a'), wh = C('#f8f5ee'), yl = C('#f3a92c');
      o.c.copy(gy).lerp(bk, 0.45);
      if (o.tag === 'torso') {
        const a = Math.atan2(o.z + 0.03, o.ax), f = smooth(0.12, 0.24, a);
        o.c.lerp(bk, g(a, 0.10, 0.10) * 0.95); o.c.lerp(wh, f); o.c.lerp(yl, f * smooth(0.70, 0.86, o.y) * 0.75);
        if (o.y < 0.16) o.c.lerp(bk, smooth(0.16, 0.12, o.y) * 0.8);
      }
      if (o.tag === 'neck' || o.tag === 'head') {
        o.c.copy(bk);
        const d = Math.hypot((o.ax - 0.082) / 0.030, (o.y - 0.955) / 0.052, (o.z + 0.01) / 0.045);
        o.c.lerp(yl, smooth(1.25, 0.8, d));
        if (o.tag === 'neck' && o.y < 0.93) o.c.lerp(yl, smooth(0.35, 0.8, o.nz) * smooth(0.92, 0.88, o.y));
      }
      if (o.tag === 'wing') o.c.copy(o.nx * o.side > 0 ? C('#39434f') : wh);
      if (o.tag === 'paw' || o.tag === 'legH') o.c.set('#26262a');
      o.fur = o.tag === 'paw' ? 0 : o.tag === 'wing' ? 0.003 : 0.007; o.leg = 1; o.rough = o.tag === 'paw' ? 0.6 : 0.55;
      if (o.tag === 'head' && o.z > 0.115) o.fur = 0;
    },
    mat: { pattern: 0, iris: '#3a2418', lid: '#15171b', strand: 8, lidY: [0.9, -0.95, 0], comb: [0, -1, -0.2] },
    anim: {
      type: 'quad', step: 0.13, walkSp: 0.5, duty: 0.6, lift: 0.03, bob: 0.006, lieDrop: 0.2, sway: 0, twist: 0, grazeY: 0.1, tailAmp: 0.15, earMove: 0, nod: 0.05,
      poses: { stand: {}, graze: { n: 1.2, h: 0.5, pitch: 0.25 }, drink: { n: 1.1, h: 0.4, pitch: 0.3 }, lie: { y: -0.05, n: 0.1, h: 0.1, pitch: 0.06 }, sleep: { y: -0.05, n: 0.55, h: 0.55, lid: 1 }, call: { n: -0.5, h: -0.75 }, sit: {} },
      custom(rig, s, dt, c) {
        const B = rig.bones, { mv, sw, ph, P, t, breath } = c;
        const w = Math.sin(ph) * 0.13 * mv * (1 - sw);
        rig.body.rotation.z = w; rig.body.position.x = -w * 0.25;
        const pitch = lerp(P.pitch, 1.42, sw);
        B.hips.rotation.set(pitch, Math.cos(ph) * 0.12 * mv * (1 - sw), 0); B.spine.rotation.x = P.spine; B.chest.rotation.x = breath * 0.012;
        rig.body.position.y = P.y + sw * -0.12 + Math.abs(Math.cos(ph)) * 0.012 * mv;
        if (sw > 0.05) P.n1 = lerp(P.n1, -1.15, sw * 0.5);
        const J = rig.L.H, m = c.parentMat(rig, 'hips').clone().invert();
        for (const q of [1, -1]) {
          const sd = q > 0 ? 'L' : 'R', p = (rig.phase + (q > 0 ? 0 : 0.5)) % 1, up = Math.max(0, Math.sin(p * Math.PI * 2)) * mv, z = Math.cos(p * Math.PI * 2) * 0.06 * mv;
          if (sw > 0.5) { B['Hu' + sd].rotation.x = 0.2; B['Hf' + sd].rotation.x = 1.2; } else c.solveLeg(rig, J, q, J.j[2][0] * q, J.j[2][1] + up * 0.045 - rig.body.position.y, J.j[2][2] + z, J.tc, -up * 0.35, pitch, m);
          const flap = sw > 0.5 ? Math.sin(t * 8) * 0.55 + 0.4 : s.happy && Math.sin(t * 0.5) > 0.7 ? 0.7 + Math.sin(t * 16) * 0.35 : s.pose === 'call' ? 0.5 : 0.10 * mv;
          B['wing' + sd].rotation.set(0, 0, q * (0.06 + flap)); B['wing2' + sd].rotation.z = q * flap * 0.4;
        }
        return true;
      },
    },
  };

  // ==================== 火烈鸟 ====================
  const FL = { H: { bend: 1, j: [[0.055, 1.02, -0.02], [0.062, 0.90, 0.055], [0.055, 0.48, -0.045], [0.055, 0.03, -0.005]] } };
  const FLAM = {
    cell: 0.0135, fine: { y: [[1.34, 1.80, 0.008]], z: [[0.1, 0.5, 0.008]], x: [[0, 0.06, 0.007]] }, furMax: 0.02, shells: 12, lodScale: 0.8,
    bones: { hips: [0, 1.05, -0.05], spine: [0, 1.07, 0.02], chest: [0, 1.09, 0.12], neck1: [0, 1.13, 0.22], neck2: [0, 1.27, 0.33], neck3: [0, 1.46, 0.27], neck4: [0, 1.62, 0.225], head: [0, 1.725, 0.29], tail: [[1.03, -0.24], [1.0, -0.33]], extra: [{ n: 'wing', p: 'chest', side: 1, v: [0.10, 1.14, 0.12] }] },
    legs: FL, mouth: [1.62, 0.42],
    sculpt(sc) {
      sc.loft('torso', [[0, 1.02, -0.27, 0.05, [0.04, 0.04], 'hips'], [0, 1.04, -0.15, 0.115, [0.085, 0.09], 'hips'], [0, 1.06, 0.0, 0.142, [0.115, 0.13], 'spine'], [0, 1.08, 0.12, 0.12, [0.11, 0.125], 'chest'], [0, 1.10, 0.21, 0.07, 0.075, 'chest']], { k: 0.03 });
      sc.loft('neck', [[0, 1.09, 0.17, 0.055, 0.06, 'chest'], [0, 1.135, 0.265, 0.038, 0.04, 'neck1'], [0, 1.24, 0.335, 0.031, 0.031, ['neck1', 'neck2']], [0, 1.36, 0.325, 0.027, 0.027, 'neck2'], [0, 1.48, 0.265, 0.025, 0.025, 'neck3'], [0, 1.60, 0.225, 0.024, 0.024, ['neck3', 'neck4']], [0, 1.69, 0.245, 0.025, 0.025, 'neck4'], [0, 1.725, 0.285, 0.030, 0.030, 'head']], { k: 0.04 });
      sc.ell('head', [0, 1.725, 0.305], [0.034, 0.034, 0.046], { k: 0.02, bone: 'head', tag: 'head' });
      sc.loft('wing', [[0.085, 1.14, 0.13, 0.03, [0.03, 0.06], ['chest', 'wing']], [0.128, 1.10, 0.03, 0.026, [0.06, 0.085], 'wing'], [0.118, 1.07, -0.12, 0.022, [0.055, 0.065], 'wing'], [0.075, 1.045, -0.26, 0.016, [0.032, 0.035], 'wing'], [0.045, 1.03, -0.34, 0.008, 0.012, 'wing']], { k: 0.015, tag: 'wing' });
      sc.loft('tail', [[0, 1.02, -0.24, 0.05, 0.025, 'hips'], [0, 0.99, -0.34, 0.03, 0.012, 'tail1']], { k: 0.03 });
      sc.loft('legH', [[0.045, 1.01, -0.03, 0.045, 0.06, 'hips'], [0.060, 0.94, 0.02, 0.034, 0.045, 'Hu'], [0.062, 0.895, 0.045, 0.022, 0.026, ['Hu', 'Hl']], [0.060, 0.80, 0.02, 0.013, 0.014, 'Hl'], [0.057, 0.52, -0.038, 0.012, 0.013, 'Hl'], [0.055, 0.475, -0.042, 0.018, 0.019, ['Hl', 'Hf']], [0.055, 0.43, -0.038, 0.011, 0.012, 'Hf'], [0.055, 0.05, -0.006, 0.010, 0.011, ['Hf', 'Hp']]], { k: 0.02 });
      for (let i = -1; i < 2; i++) sc.loft('toe', [[0.055, 0.022, 0.0, 0.010, 0.009, 'Hp'], [0.055 + i * 0.022, 0.012, 0.05, 0.012, 0.006, 'Hp'], [0.055 + i * 0.038, 0.008, 0.095, 0.004, 0.004, 'Hp']], { k: 0.012, tag: 'paw' });
    },
    rigid(M, sex, add) {
      eyes(M, add, 0.0285, 1.733, 0.318, 0.0085, 1.1, 0);
      add(M, tubeG([[0, 1.722, 0.335], [0, 1.716, 0.385], [0, 1.690, 0.425], [0, 1.645, 0.430]], (t) => lerp(0.022, 0.007, t), 18, 10), 'head', '#f3dcd2', { rough: 0.35, paint: (o) => { if (o.y < 1.692) o.c.set('#17151a'); } });
    },
    paint(o) {
      const pk = C('#f39aa6'), dp = C('#ee6a7c'), wh = C('#fbd9d6');
      o.c.copy(pk).lerp(wh, smooth(0.3, -0.7, o.ny) * 0.35);
      if (o.tag === 'wing') { o.c.copy(dp).lerp(pk, smooth(0.0, 0.8, o.ny) * 0.4); if (o.z < -0.2) o.c.lerp(C('#1c1719'), smooth(-0.2, -0.27, o.z)); }
      if (o.tag === 'neck' || o.tag === 'head') o.c.copy(pk).lerp(dp, 0.25);
      if (o.tag === 'legH' || o.tag === 'paw') { o.c.set('#ef9aa2'); if (Math.abs(o.y - 0.475) < 0.03) o.c.set('#d9606f'); if (o.y > 0.92) o.c.copy(pk); }
      o.fur = o.tag === 'legH' ? (o.y > 0.93 ? 0.008 : 0) : o.tag === 'paw' ? 0 : o.tag === 'neck' || o.tag === 'head' ? 0.005 : 0.013;
      o.rough = 0.7; o.leg = o.tag === 'neck' ? 1 : 0; o.str = o.tag === 'wing' || o.tag === 'torso' ? 1 : 0;
    },
    mat: { pattern: PAT.feather, iris: '#e8c23a', lid: '#e58a96', strand: 5, lidY: [0.85, -0.9, 0] },
    anim: {
      type: 'quad', step: 0.42, walkSp: 0.7, runStep: 0.7, runSp: 3, duty: 0.6, lift: 0.14, bob: 0.01, sway: 0.02, lie: 'fold', lieDrop: 0.4, grazeHead: 2.2, grazeY: 0.06, grazePitch: 0.5, grazeDrop: -0.06, tailAmp: 0.1, nod: 0.09, earMove: 0,
      poses: { lie: { one: 1 }, sleep: { one: 1, n: 0.4, h: 0.4, lid: 1 }, oneleg: { one: 1 }, call: { n: -0.3, h: -0.4 }, sit: { one: 1 } },
    },
    update(rig, s, dt, t) {
      const f = s.happy && Math.sin(t * 0.33) > 0.86 ? 1 : 0;
      rig.wf = lerp(rig.wf || 0, f, Math.min(1, dt * 4));
      for (const q of [1, -1]) rig.bones['wing' + (q > 0 ? 'L' : 'R')].rotation.set(0, q * rig.wf * 0.5, q * rig.wf * (0.9 + Math.sin(t * 9) * 0.5));
    },
  };

  // ==================== 蓝孔雀 ====================
  const CL = { H: { j: [[0.055, 0.42, -0.02], [0.07, 0.32, 0.05], [0.06, 0.17, -0.03], [0.06, 0.025, 0.0]] } };
  let featherTex = null;
  function getFeather() {
    if (featherTex) return featherTex;
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 512;
    const c = cv.getContext('2d'), R = rng(4);
    for (let y = 60; y < 512; y += 3) {
      const w = 20 + 26 * Math.sin(Math.min(1, (512 - y) / 420) * 1.6);
      for (const s of [-1, 1]) { c.strokeStyle = `rgba(${40 + R() * 40},${105 + R() * 60},${45 + R() * 40},${0.55 + R() * 0.45})`; c.lineWidth = 2; c.beginPath(); c.moveTo(64, y); c.quadraticCurveTo(64 + s * w * 0.6, y - 10, 64 + s * w * (0.7 + R() * 0.4), y - 26 - R() * 14); c.stroke(); }
    }
    c.strokeStyle = '#e9dfb8'; c.lineWidth = 3; c.beginPath(); c.moveTo(64, 512); c.lineTo(64, 90); c.stroke();
    for (let i = 0; i < 90; i++) { const a = R() * 6.28; c.strokeStyle = `rgba(${120 + R() * 60},${130 + R() * 50},40,.7)`; c.lineWidth = 2; c.beginPath(); c.moveTo(64, 66); c.lineTo(64 + Math.cos(a) * (46 + R() * 14), 66 + Math.sin(a) * (50 + R() * 12)); c.stroke(); }
    const eye = (rx, ry, col, dy = 0) => { c.fillStyle = col; c.beginPath(); c.ellipse(64, 64 + dy, rx, ry, 0, 0, 7); c.fill(); };
    eye(44, 48, '#3f7d38'); eye(37, 41, '#b98a2e'); eye(29, 33, '#1fae9b', 2); eye(20, 23, '#1c49c9', 5); eye(15, 14, '#0c1140', 10);
    featherTex = new THREE.CanvasTexture(cv); featherTex.colorSpace = THREE.SRGBColorSpace; featherTex.anisotropy = 4;
    return featherTex;
  }
  const PEA = {
    dimorphic: true, cell: 0.0115, fine: { y: [[0.62, 1.05, 0.007]], z: [[0.1, 0.42, 0.007]], x: [[0, 0.05, 0.006]] }, furMax: 0.02, shells: 12, lodScale: 0.9,
    bones: { hips: [0, 0.46, -0.08], spine: [0, 0.48, 0.0], chest: [0, 0.50, 0.10], neck1: [0, 0.56, 0.17], neck2: [0, 0.70, 0.215], neck3: [0, 0.82, 0.22], head: [0, 0.91, 0.24], tail: [[0.46, -0.24], [0.44, -0.36]], extra: [{ n: 'wing', p: 'chest', side: 1, v: [0.075, 0.54, 0.09] }] },
    legs: CL, mouth: [0.90, 0.345],
    sculpt(sc, sex) {
      sc.loft('torso', [[0, 0.46, -0.27, 0.05, 0.045, 'hips'], [0, 0.455, -0.15, 0.095, [0.075, 0.085], 'hips'], [0, 0.46, 0.0, 0.115, [0.095, 0.115], 'spine'], [0, 0.48, 0.10, 0.098, [0.092, 0.11], 'chest'], [0, 0.51, 0.18, 0.06, 0.07, 'chest']], { k: 0.03 });
      sc.loft('neck', [[0, 0.50, 0.14, 0.065, 0.072, 'chest'], [0, 0.60, 0.20, 0.044, 0.046, 'neck1'], [0, 0.72, 0.22, 0.032, 0.033, 'neck2'], [0, 0.83, 0.222, 0.027, 0.028, 'neck3'], [0, 0.90, 0.238, 0.029, 0.030, 'head']], { k: 0.04 });
      sc.ell('head', [0, 0.915, 0.255], [0.031, 0.031, 0.042], { k: 0.02, bone: 'head', tag: 'head' });
      sc.loft('wing', [[0.065, 0.54, 0.11, 0.025, [0.025, 0.05], ['chest', 'wing']], [0.102, 0.51, 0.02, 0.022, [0.05, 0.075], 'wing'], [0.095, 0.48, -0.12, 0.018, [0.045, 0.055], 'wing'], [0.062, 0.46, -0.25, 0.010, 0.022, 'wing']], { k: 0.012 });
      if (sex === 'F') sc.loft('tail', [[0, 0.46, -0.22, 0.05, 0.022, 'hips'], [0, 0.44, -0.38, 0.065, 0.014, 'tail1'], [0, 0.43, -0.50, 0.05, 0.008, 'tail2']], { k: 0.03 });
      sc.loft('legH', [[0.045, 0.42, -0.02, 0.045, 0.06, 'hips'], [0.065, 0.34, 0.03, 0.030, 0.038, 'Hu'], [0.068, 0.30, 0.035, 0.019, 0.022, ['Hu', 'Hl']], [0.062, 0.18, -0.022, 0.012, 0.013, ['Hl', 'Hf']], [0.06, 0.035, -0.002, 0.010, 0.011, ['Hf', 'Hp']]], { k: 0.025 });
      for (let i = -1; i < 2; i++) sc.loft('toe', [[0.06, 0.018, 0.0, 0.009, 0.008, 'Hp'], [0.06 + i * 0.02, 0.012, 0.04, 0.007, 0.007, 'Hp'], [0.06 + i * 0.034, 0.008, 0.078, 0.003, 0.003, 'Hp']], { k: 0.01, tag: 'paw' });
    },
    rigid(M, sex, add) {
      eyes(M, add, 0.0265, 0.922, 0.268, 0.0085, 1.1, 0);
      add(M, tubeG([[0, 0.912, 0.288], [0, 0.910, 0.318], [0, 0.896, 0.342]], (t) => lerp(0.012, 0.002, t), 10, 8), 'head', '#b7ab98', { rough: 0.4 });
      for (let i = -3; i <= 3; i++) {
        const a = i * 0.13, t = [0, 0.945 + Math.cos(a) * 0.085, 0.22 - Math.sin(a) * 0.09];
        add(M, coneG([0, 0.94, 0.245], t, 0.0018, 0.0012, 4), 'head', '#26352c');
        add(M, ellG(t, [0.003, 0.010, 0.008], null, 6, 5), 'head', sex === 'M' ? '#1f66b8' : '#5d7a4a', { rough: 0.35 });
      }
    },
    paint(o, sex) {
      const m = sex === 'M';
      if (m) {
        o.c.set('#1246a8').lerp(C('#0c8f8a'), smooth(0.6, 0.45, o.y) * 0.5);
        if (o.tag === 'torso' && o.z < 0.04) o.c.lerp(C('#1f7a4a'), smooth(0.04, -0.08, o.z));
        if (o.tag === 'wing') o.c.set(Math.sin(o.z * 150 + o.y * 90) > 0 ? '#d9cdb0' : '#4a3d30');
        if (o.tag === 'wing' && o.z < -0.14) o.c.set('#a4532a');
      } else { o.c.set('#7a624a').lerp(C('#e9dfcc'), smooth(0.1, -0.8, o.ny) * 0.7); if (o.tag === 'neck') o.c.set('#3f7a5a').lerp(C('#8a745a'), smooth(0.6, 0.85, o.y) * 0.4); }
      if (o.tag === 'head') { const d = Math.abs(o.y - 0.922); if (o.z > 0.25 && d > 0.009 && d < 0.02) o.c.set('#f5f1ea'); }
      if ((o.tag === 'legH' && o.y < 0.29) || o.tag === 'paw') o.c.set('#8a7f72');
      o.fur = o.tag === 'legH' || o.tag === 'paw' ? 0 : o.tag === 'head' ? 0.003 : o.tag === 'neck' ? 0.007 : 0.012;
      o.rough = m && (o.tag === 'neck' || o.tag === 'torso') ? 0.32 : 0.7; o.leg = o.tag === 'neck' ? 1 : 0; o.str = 1;
    },
    mat: { pattern: PAT.feather, iris: '#4a2a14', lid: '#e9e4da', strand: 6, lidY: [0.85, -0.9, 0] },
    anim: {
      type: 'quad', step: 0.24, walkSp: 0.6, runStep: 0.5, runSp: 2.6, duty: 0.6, lift: 0.07, bob: 0.008, sway: 0.02, lie: 'fold', lieDrop: 0.22, grazeHead: 1.0, grazeY: 0.03, grazePitch: 0.25, tailAmp: 0.05, nod: 0.1, earMove: 0,
      poses: { lie: { y: -0.2, Hw: 1, Hy: 0.05, Hz: -0.05, Hf: 1.5 }, sleep: { y: -0.2, Hw: 1, Hy: 0.05, Hz: -0.05, Hf: 1.5, n: 0.8, h: 0.3, lid: 1 }, display: { pitch: -0.12, n: -0.1 }, call: { n: -0.15, h: -0.3 } },
    },
    attach(rig, seed, sex) {
      if (sex !== 'M') return;
      const n = 96, geo = new THREE.PlaneGeometry(0.15, 1.12, 1, 6).translate(0, 0.56, 0);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) { const t = p.getY(i) / 1.12; p.setZ(i, -t * t * 0.14); }
      geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({ map: getFeather(), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.4, metalness: 0.25 });
      const im = new THREE.InstancedMesh(geo, mat, n);
      im.castShadow = true; im.frustumCulled = false; im.raycast = () => {};
      const g2 = new THREE.Group(); g2.position.set(0, 0.03, -0.17); g2.add(im); rig.bones.hips.add(g2);
      const R = rng(seed), F = [], c = new THREE.Color();
      for (let i = 0; i < n; i++) {
        const ring = i % 4, u = ((Math.floor(i / 4) + (ring % 2) * 0.5) / (n / 4 - 0.5)) * 2 - 1;
        F.push({ a: u * 1.72, s: [1.0, 0.86, 0.7, 0.5][ring] * (0.96 + R() * 0.08), b: ring * 0.045, j: R() - 0.5, k: R() - 0.5 });
        im.setColorAt(i, c.setScalar(0.85 + R() * 0.3));
      }
      rig.train = { im, F, open: -1 };
    },
    update(rig, s, dt, t) {
      const T = rig.train; if (!T) return;
      const want = s.pose === 'display' ? 1 : 0, o = T.open < 0 ? want : lerp(T.open, want, Math.min(1, dt * 1.6));
      if (Math.abs(o - T.open) < 0.0005 && o < 0.01) return;
      T.open = o;
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), z = new THREE.Vector3(0, 0, 1), d = new THREE.Vector3(), nr = new THREE.Vector3(), x = new THREE.Vector3(), q2 = new THREE.Quaternion();
      const sh = Math.sin(t * 24) * 0.012 * o, k = o * o * (3 - 2 * o);
      T.F.forEach((f, i) => {
        // 收拢：向后拖曳；开屏：扇形竖起
        d.set(lerp(f.a * 0.07 + f.j * 0.03, Math.sin(f.a), k), lerp(-0.16 + f.k * 0.05 + f.b * 0.6, Math.cos(f.a) * 0.98 + 0.05, k), lerp(-1, -0.22 + f.b, k)).normalize();
        nr.set(0, lerp(1, 0.2, k), lerp(0, 1, k)); nr.addScaledVector(d, -nr.dot(d)).normalize();
        x.crossVectors(d, nr); m.makeBasis(x, d, nr); q.setFromRotationMatrix(m); q.multiply(q2.setFromAxisAngle(z, sh * (i % 2 ? 1 : -1)));
        m.compose(p.set(0, f.b * 0.2, 0), q, sc.setScalar(f.s * lerp(0.95, 0.92, k))); T.im.setMatrixAt(i, m);
      });
      T.im.instanceMatrix.needsUpdate = true;
    },
  };

  return { penguin: PENG, flamingo: FLAM, peacock: PEA };
}
