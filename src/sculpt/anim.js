// 程序化动画：步态相位 + 腿部两段 IK + 姿态混合（站、吃、喝、卧、睡、坐、游、叫……）
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../core/geom.js';

const PI = Math.PI, TAU = PI * 2;
const dirA = (z, y) => Math.atan2(z, -y); // 0 = 垂直向下，正 = 向前
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function legData(rig, k) {
  const L = rig.S.legs[k], j = L.j;
  const d = (a, b) => Math.hypot(j[b][1] - j[a][1], j[b][2] - j[a][2]);
  const t = (a, b) => dirA(j[b][2] - j[a][2], j[b][1] - j[a][1]);
  return { k, j, bend: L.bend ?? (k === 'F' ? -1 : 1), a: d(0, 1), b: d(1, 2), c: d(2, 3), ta: t(0, 1), tb: t(1, 2), tc: t(2, 3), parent: L.parent || (k === 'F' ? 'chest' : 'hips') };
}

const POSE0 = { y: 0, pitch: 0, roll: 0, spine: 0, chest: 0, n1: 0, n2: 0, h: 0, jaw: 0, tail: 0, ear: 0, hx: 0, Fw: 0, Fx: 0, Fy: 0, Fz: 0, Ff: 0, Fp: 0, Hw: 0, Hx: 0, Hy: 0, Hz: 0, Hf: 0, Hp: 0, lid: 0, curl: 0, w1: 0, asym: 0, one: 0 };

function initRig(rig) {
  const S = rig.S, b = S.bones;
  rig.L = {};
  for (const k of Object.keys(S.legs || {})) rig.L[k] = legData(rig, k);
  rig.pose = { ...POSE0 };
  rig.nTail = (b.tail || []).length;
  const neck = ['neck1', 'neck2', 'neck3', 'neck4'].filter((n) => b[n]);
  rig.neck = neck;
  rig.nw = [[1], [1], [0.68, 0.32], [0.45, 0.3, 0.25], [0.42, 0.24, 0.18, 0.16]][neck.length];
  // 求解颈部弯曲量，让口鼻到达指定高度
  const solve = (py, targetY, headAbs, drop = 0, pitch = 0) => {
    if (!neck.length || !S.mouth) return [0, 0];
    const base = b.chest, m = S.mouth;
    const tip = (B) => {
      let y = b.chest[1] + drop, z = b.chest[2], ang = pitch, pr = base;
      for (let i = 0; i < neck.length; i++) {
        const n = neck[i];
        const dy = b[n][1] - pr[1], dz = b[n][2] - pr[2];
        y += dy * Math.cos(ang) - dz * Math.sin(ang); z += dy * Math.sin(ang) + dz * Math.cos(ang);
        ang += B * rig.nw[i]; pr = b[n];
      }
      const dy = b.head[1] - pr[1], dz = b.head[2] - pr[2];
      y += dy * Math.cos(ang) - dz * Math.sin(ang);
      const my = m[0] - b.head[1], mz = m[1] - b.head[2];
      return y + my * Math.cos(headAbs) - mz * Math.sin(headAbs);
    };
    let lo = -0.6, hi = 2.7;
    if (tip(hi) > targetY) return [hi, headAbs - hi - pitch];
    for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (tip(mid) > targetY) lo = mid; else hi = mid; }
    return [hi, headAbs - hi - pitch];
  };
  rig.solveNeck = solve;
  const A = S.anim, P = {};
  const [gb, gh] = solve(0, A.grazeY ?? 0.05, A.grazeHead ?? 1.0, A.grazeDrop ?? 0, A.grazePitch ?? 0);
  P.stand = {};
  P.graze = { n: gb, h: gh, chest: A.grazePitch ?? 0, y: (A.grazeDrop ?? 0), Fx: A.grazeSplay ?? 0 };
  const [db, dh] = solve(0, (A.grazeY ?? 0.05) - 0.12, (A.grazeHead ?? 1.0) * 0.85, A.grazeDrop ?? 0, A.grazePitch ?? 0);
  P.drink = { n: db, h: dh, chest: A.grazePitch ?? 0, y: A.grazeDrop ?? 0, Fx: A.grazeSplay ?? 0 };
  if (rig.L.H) {
    const F = rig.L.F, H = rig.L.H, drop = -A.lieDrop;
    const cat = A.lie !== 'fold';
    const lieLegs = {};
    if (F) Object.assign(lieLegs, cat
      ? { Fw: 1, Fx: 0.02, Fy: F.j[3][1] * 0.75 + 0.01, Fz: F.j[0][2] + (A.lieReach ?? F.b * 0.42), Ff: PI / 2 - 0.12, Fp: 0 }
      : { Fw: 1, Fx: 0.02, Fy: F.j[3][1] * 0.8 + 0.02, Fz: F.j[0][2] + F.a * 0.42, Ff: -PI / 2 + 0.05, Fp: 1.5 });
    Object.assign(lieLegs, { Hw: 1, Hx: A.lieSplay ?? 0.05, Hy: H.j[3][1] * 0.8 + 0.02, Hz: H.j[0][2] + (A.lieHind ?? -0.02), Hf: PI / 2 - 0.1, Hp: cat ? 0 : -1.25 });
    P.lie = { y: drop, ...lieLegs, n: A.lieNeck ?? 0.05, h: A.lieHead ?? 0, tail: A.lieTail ?? 0.5, roll: A.lieRoll ?? 0 };
    const [sb, sh] = solve(0, A.sleepY ?? 0.07, A.sleepHead ?? 0.12, drop, 0);
    P.sleep = { ...P.lie, n: sb, h: sh, lid: 1, tail: (A.lieTail ?? 0.5) + 0.1, curl: A.sleepCurl ?? 0.5 };
    if (A.sit) {
      P.sit = { y: A.sit.y, pitch: A.sit.pitch, n: A.sit.n ?? 0.3, h: A.sit.h ?? 0.3, tail: A.sit.tail ?? 0.6, Hw: 1, Hx: A.sit.hx ?? 0.04, Hy: H.j[3][1] * 0.8 + 0.02, Hz: H.j[0][2] + (A.sit.hz ?? 0.05), Hf: PI / 2 - 0.05, Hp: 0, ...(A.sit.arms || (F ? { Fw: 1, Fx: 0, Fy: F.j[2][1], Fz: F.j[2][2] - (A.sit.back ?? 0.12), Ff: F.tc, Fp: 0 } : {})) };
      P.siteat = { ...P.sit, ...(A.sit.eat || {}) };
    }
  }
  P.call = { n: -0.18, h: -0.35, jaw: A.jawMax ?? 0.55, ear: -0.4 };
  P.alert = { n: -0.12, h: 0.05, ear: 0.2 };
  for (const [k, v] of Object.entries(A.poses || {})) P[k] = (k === 'sleep' || k === 'lie') && P.lie && S.legs.F && A.type !== 'hop' ? { ...P.lie, ...v } : v;
  rig.P = P;
  rig.bodyY0 = 0;
}

const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _mc = {};
function parentMat(rig, name) {
  // 髋/脊/胸 相对 body 的矩阵
  const B = rig.bones;
  const m = (_mc[name] ||= new THREE.Matrix4());
  B.hips.updateMatrix();
  m.copy(B.hips.matrix);
  if (name !== 'hips') { B.spine.updateMatrix(); m.multiply(B.spine.matrix); if (name === 'chest') { B.chest.updateMatrix(); m.multiply(B.chest.matrix); } }
  return m;
}

// target：J2（腕/跗）在 body 空间的位置；thF：末段绝对角；paw：爪绝对俯仰
function solveLeg(rig, L, side, tx, ty, tz, thF, paw, pitch, minv) {
  const sd = side > 0 ? 'L' : 'R', B = rig.bones, k = L.k;
  _v.set(tx, ty, tz).applyMatrix4(minv);
  const p = B[k + 'u' + sd].position;
  const dx = _v.x - p.x, dy = _v.y - p.y, dz = _v.z - p.z;
  const rx = (L.j[2][0] - L.j[0][0]) * side;
  const h = Math.hypot(dy, dx - rx) || 1e-4;
  const yy = -h * Math.sign(-dy || 1);
  let d = Math.hypot(yy, dz);
  const mx = (L.a + L.b) * 0.9995, mn = Math.abs(L.a - L.b) * 1.02 + 0.001;
  d = clamp(d, mn, mx);
  const tv = dirA(dz, yy);
  const al = Math.acos(clamp((L.a * L.a + d * d - L.b * L.b) / (2 * L.a * d), -1, 1));
  const tu = tv + L.bend * al;
  const kz = Math.sin(tu) * L.a, ky = -Math.cos(tu) * L.a;
  const ez = Math.sin(tv) * d, ey = -Math.cos(tv) * d;
  const tl = dirA(ez - kz, ey - ky);
  const pu = wrap(L.ta - tu), pl = wrap(wrap(L.tb - tl) - pu);
  const tfL = thF + pitch;
  const pf = wrap(L.tc - tfL) - pu - pl;
  B[k + 'u' + sd].rotation.set(pu, 0, Math.atan2(dx - rx, -dy));
  B[k + 'l' + sd].rotation.x = pl;
  B[k + 'f' + sd].rotation.x = wrap(pf);
  if (B[k + 'p' + sd]) B[k + 'p' + sd].rotation.x = wrap(paw - pitch - pu - pl - pf);
}

const damp = (a, b, k) => a + (b - a) * k;

export function animate(rig, s, dt) {
  if (!rig.L) initRig(rig);
  const S = rig.S, A = S.anim, B = rig.bones, P = rig.pose, t = s.t + rig.sp;
  const sp = s.speed;
  // ---- 目标姿态 ----
  const name = s.pose || (s.lie > 0.5 ? 'lie' : s.eat > 0.5 ? 'graze' : 'stand');
  const T = rig.P[name] || rig.P.stand;
  const kk = 1 - Math.exp(-dt * (T.rate ?? (name === 'call' ? 6 : 3.2)));
  for (const f in POSE0) {
    let v = T[f];
    if (v == null) v = 0;
    if (T.n != null && (f === 'n1' || f === 'n2')) v = T.n;
    // 腿部目标：未启用时保持上一目标，避免插值穿越
    if ((f[0] === 'F' || f[0] === 'H') && f.length === 2 && f[1] !== 'w' && f[1] !== 'x' && !(T[f[0] + 'w'] > 0)) continue;
    if ((f[0] === 'F' || f[0] === 'H') && f.length === 2 && f[1] !== 'w' && P[f[0] + 'w'] < 0.02 && T[f[0] + 'w'] > 0) { P[f] = v; continue; }
    P[f] = damp(P[f], v, kk);
  }
  const anim = A.type || 'quad';
  const mv = smooth(0.02, 0.25, sp);
  const run = A.runSp ? smooth(A.runSp * 0.45, A.runSp * 0.8, sp) : 0;
  const sw = s.swim || 0;

  // ---- 步态 ----
  const duty = lerp(A.duty ?? 0.62, A.runDuty ?? 0.36, run);
  const Slen = lerp(A.step, A.runStep ?? A.step * 1.5, run) * (A.minStep ? Math.max(A.minStep, Math.min(1, sp / (A.walkSp ?? 1))) : 1);
  const cyc = Slen / duty;
  if (anim !== 'hop') rig.phase = (rig.phase + (dt * sp) / cyc + (sw > 0.3 && sp < 0.1 ? dt * 0.6 : 0)) % 1;
  const ph = rig.phase * TAU;

  // ---- 躯干 ----
  const breath = Math.sin(t * (P.lid > 0.5 ? 1.2 : 2.0));
  let y = P.y, pitch = P.pitch, roll = P.roll, spine = P.spine, chest = P.chest, yaw = 0;
  const still = 1 - mv;
  y += Math.cos(ph * 2) * (A.bob ?? 0.012) * mv * (1 - run) + run * Math.sin(ph) * (A.runBob ?? 0.05);
  pitch += run * Math.sin(ph + 0.7) * (A.runPitch ?? 0.07);
  spine += run * Math.sin(ph + 0.2) * (A.flex ?? 0.1);
  chest += run * Math.sin(ph + 0.2) * (A.flex ?? 0.1) * 0.8;
  roll += Math.sin(ph) * (A.sway ?? 0.03) * mv * (1 - run);
  yaw += Math.cos(ph) * (A.twist ?? 0.04) * mv * (1 - run);
  // 闲置时重心微移
  const shift = Math.sin(t * 0.37) * still * (1 - P.Hw) * (1 - sw);
  roll += shift * 0.012;
  if (sw > 0) { pitch = lerp(pitch, -(A.swimPitch ?? 0.12), sw); y += Math.sin(t * 1.6) * 0.025 * sw; roll += Math.sin(t * 1.3) * 0.03 * sw; }
  rig.body.position.y = y;
  if (A.custom && A.custom(rig, s, dt, { t, mv, run, sw, ph, P, y, pitch, roll, spine, chest, yaw, breath, solveLeg, parentMat })) { finish(rig, s, dt, t, P, mv, run); return; }
  B.hips.rotation.set(pitch, yaw, roll);
  B.spine.rotation.set(spine, -yaw * 0.9 + P.curl * 0.22, 0);
  B.chest.rotation.set(chest + (A.chestK ?? 0) * pitch, -yaw * 0.9 + P.curl * 0.22, -roll * 1.4);
  const b1 = 1 + breath * 0.013;
  B.spine.scale.set(b1, b1, 1); B.chest.scale.set(1 / b1, 1 / b1, 1);

  // ---- 腿 ----
  const walkOff = A.off ?? { HL: 0, FL: 0.25, HR: 0.5, FR: 0.75 };
  const runOff = A.runOff ?? { HL: 0, HR: 0.12, FL: 0.52, FR: 0.64 };
  for (const k in rig.L) {
    const L = rig.L[k];
    const m = parentMat(rig, L.parent);
    const minv = _m.copy(m).invert();
    const parentPitch = L.parent === 'hips' ? pitch : pitch + spine + chest + (A.chestK ?? 0) * pitch;
    const w = P[k + 'w'];
    for (const side of [1, -1]) {
      const sd = side > 0 ? 'L' : 'R';
      const o = lerp(walkOff[k + sd], runOff[k + sd], run > 0.5 ? 1 : 0);
      const p = (((rig.phase + o) % 1) + 1) % 1;
      const j3 = L.j[3], j2 = L.j[2];
      let z3 = j3[2], y3 = j3[1], th = L.tc, pw = 0;
      const lift = (A.lift ?? 0.07) * (1 + run * 1.4);
      if (p < duty) {
        const q = p / duty;
        z3 += Slen * (0.5 - q) * mv;
        const off = smooth(0.62, 1, q) * mv;
        th -= off * (k === 'F' ? 0.38 : 0.45);
        pw += off * 0.5; y3 += off * L.c * 0.05;
      } else {
        const q = (p - duty) / (1 - duty), e = q * q * (3 - 2 * q);
        z3 += Slen * (-0.5 + e) * mv;
        const a = Math.sin(PI * q);
        y3 += lift * Math.pow(a, 0.8) * mv;
        th -= (k === 'F' ? 0.38 * (1 - q) + (A.wristFlex ?? 0.95) * a : 0.45 * (1 - q) + 0.35 * a - 0.12 * q) * mv;
        pw += (0.5 * (1 - q) + 0.75 * a) * mv;
      }
      if (P.one > 0.01 && k === 'H' && side > 0) { y3 += P.one * (L.b + L.c) * 0.42; z3 += P.one * 0.10; th = lerp(th, L.tc - 1.9, P.one); pw = lerp(pw, 0.9, P.one); }
      let x2 = (j2[0] + P[k + 'x'] * (1 - w)) * side, y2 = y3 + Math.cos(th) * L.c, z2 = z3 - Math.sin(th) * L.c;
      x2 -= (rig.body.position.x || 0);
      y2 -= y;
      if (sw > 0) {
        const pp = t * 4.2 + (o + (k === 'F' ? 0 : 0.5)) * TAU;
        y2 = lerp(y2, L.j[0][1] - (L.a + L.b) * (0.72 + 0.12 * Math.sin(pp)), sw);
        z2 = lerp(z2, L.j[0][2] + (k === 'F' ? 0.12 : -0.05) + Math.cos(pp) * (L.a + L.b) * 0.38, sw);
        th = lerp(th, L.tc - 0.5 + Math.sin(pp) * 0.5, sw); pw = lerp(pw, 0.5, sw);
      }
      if (w > 0.001) {
        const as = side > 0 ? P.asym : -P.asym;
        x2 = lerp(x2, (j2[0] + P[k + 'x']) * side, w); y2 = lerp(y2, P[k + 'y'] - y + (k === 'F' ? as * 0.5 : 0), w); z2 = lerp(z2, P[k + 'z'] + (k === 'F' ? as : 0), w);
        th = lerp(th, P[k + 'f'], w); pw = lerp(pw, P[k + 'p'], w);
      }
      solveLeg(rig, L, side, x2, y2, z2, th, pw, parentPitch, minv);
    }
  }
  finish(rig, s, dt, t, P, mv, run);
}

function finish(rig, s, dt, t, P, mv, run) {
  const S = rig.S, A = S.anim, B = rig.bones;
  const n = rig.neck.length;
  // ---- 颈与头 ----
  const look = (s.look || 0) * (P.lid > 0.5 ? 0 : 1);
  const down = clamp((P.n1 - 0.4) / 0.8, 0, 1);
  const chew = (s.pose === 'graze' || s.pose === 'siteat' || s.pose === 'drink' || s.eat > 0.5) && P.lid < 0.5;
  const nod = mv * Math.sin(rig.phase * TAU * 2 + 0.6) * (A.nod ?? 0.045) * (1 - run * 0.5) + Math.sin(t * 0.55) * 0.022 * (1 - mv);
  rig.neck.forEach((nm, i) => {
    B[nm].rotation.x = P.n1 * rig.nw[i] + nod * (i ? 0.6 : 1) - run * (A.runNeck ?? 0.0) / n;
    B[nm].rotation.y = (look * 0.42 * (1 - down) + P.curl * 0.5) / Math.max(1, n) * 1.4;
  });
  B.head.rotation.set(P.h - nod * 1.3 + (chew ? Math.sin(t * 3.1) * 0.035 : 0), look * 0.55 * (1 - down) + (chew ? Math.sin(t * 0.8) * 0.12 : 0), P.hx + Math.sin(t * 0.31) * 0.03);
  if (B.jaw) {
    const pant = s.pant ? 0.12 + Math.sin(t * 9) * 0.03 : 0;
    B.jaw.rotation.x = (A.jawRest ?? 0) + Math.max(P.jaw, pant) + (chew ? (Math.sin(t * 7) * 0.5 + 0.5) * (A.chew ?? 0.09) : 0);
    B.jaw.rotation.y = chew && A.lie === 'fold' ? Math.sin(t * 3.5) * 0.06 : 0;
  }
  // ---- 耳 ----
  if (B.earL) for (const q of [1, -1]) {
    const e = q > 0 ? B.earL : B.earR;
    const f = Math.sin(t * 0.83 + q * 1.7 + rig.sp);
    const tw = f > 0.94 ? Math.sin((f - 0.94) * 160) * 0.3 : 0;
    e.rotation.set(P.ear * 0.5 + (P.lid > 0.5 ? -0.25 : 0), Math.sin(t * 0.4 + q * 2.1) * (A.earMove ?? 0.18) * q, tw * q);
  }
  // ---- 尾 ----
  for (let i = 1; i <= rig.nTail; i++) {
    const b = B['tail' + i], k = i / rig.nTail;
    const am = (A.tailAmp ?? 0.16) * (1 + (s.happy ? 0.8 : 0)) * (P.lid > 0.5 ? 0.15 : 1);
    b.rotation.x = -(run * (A.tailRun ?? 0.3) + (A.tailUp ?? 0) * (s.happy ? 1 : 0)) / rig.nTail * 2 * (i < 3 ? 1 : 0.2) - Math.sin(t * 0.9 - i * 0.7) * (A.tailCurl ?? 0.07) + P.tail * (i === 1 ? (A.tailLie1 ?? -0.5) : i === 2 ? (A.tailLie2 ?? 0.35) : (A.tailLie3 ?? 0.1));
    b.rotation.y = Math.sin(t * (A.tailSp ?? 1.3) - i * 0.75) * am * (0.4 + k) + P.curl * 0.35 + Math.sin(rig.phase * TAU - i * 0.6) * 0.06 * mv;
  }
  // ---- 眨眼 ----
  rig.blinkT -= dt;
  if (rig.blinkT < 0) { rig.blink = 1; rig.blinkT = 2 + Math.random() * 5; }
  rig.blink = Math.max(0, rig.blink - dt * 5);
  const lid = Math.max(P.lid, Math.sin(Math.min(1, rig.blink) * PI), s.sad ? 0.38 : 0);
  for (const m of rig.mats) m.uniforms.uBlink.value = lid;
  // 幼崽：头大身小
  const baby = s.baby || 0;
  B.head.scale.setScalar(1 + baby * (A.babyHead ?? 0.42));
  if (S.update) S.update(rig, s, dt, t, P, mv, run);
}
