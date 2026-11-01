// 程序化动物模型：带骨骼层级（髋、膝、颈、头、尾），每只个体花纹独一无二
import * as THREE from 'three';
import { blob, limb, tube, ellipsoid, lump, xf, paint, tint, merge, cyl, fbm, worley, smooth, lerp, clamp, V3 } from '../core/geom.js';
import { matVC, matEye, matVCGloss } from '../core/mats.js';

const C = (h) => new THREE.Color(h);
const _t = new THREE.Color(), _t2 = new THREE.Color();
const eyeGeo = new THREE.SphereGeometry(1, 14, 10);
const ray = new THREE.Raycaster();

function mesh(g, m = matVC) {
  const o = new THREE.Mesh(g, m);
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
}

// 把眼睛贴到头部表面：从侧面射线求交得到表面位置
function surfaceX(geo, y, z) {
  const tmp = new THREE.Mesh(geo, matVC);
  ray.set(new V3(3, y, z), new V3(-1, 0, 0));
  const hit = ray.intersectObject(tmp, false)[0];
  return hit ? hit.point.x : 0.1;
}
function eyesOn(parent, geo, y, z, r, inset = 0.45) {
  const x = surfaceX(geo, y, z) - r * inset;
  const out = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(eyeGeo, matEye);
    e.scale.setScalar(r);
    e.position.set(s * x, y, z);
    parent.add(e);
    out.push(e);
  }
  return out;
}

function pointEar(parent, x, y, z, size, base, tip, rx = -0.2, rz = 0.35, flat = 0.45) {
  const g = limb(size * 0.36, size * 0.07, size, 10);
  xf(g, [0, 0, 0], [Math.PI, 0, 0], [1, 1, flat]);
  const cb = C(base), ct = C(tip);
  paint(g, (px, py, pz, o) => o.copy(cb).lerp(ct, smooth(size * 0.55, size * 0.95, py)));
  const p = new THREE.Group();
  p.position.set(x, y, z);
  p.rotation.set(rx, 0, rz);
  p.add(mesh(g));
  parent.add(p);
  return p;
}
function roundEar(parent, x, y, z, size, outer, inner, rz = 0) {
  const g = ellipsoid(size, size, size * 0.38, 14, 10);
  const co = C(outer), ci = C(inner);
  paint(g, (px, py, pz, o) => o.copy(co).lerp(ci, pz > 0.01 && Math.hypot(px, py) < size * 0.6 ? 0.8 : 0));
  const p = new THREE.Group();
  p.position.set(x, y, z);
  p.rotation.set(-0.15, 0, rz);
  p.add(mesh(g));
  parent.add(p);
  return p;
}

// ---------- 通用四足骨架 ----------
function quad(c, seed, sex) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const rig = { type: 'quad', root, body, legs: [], tail: [], ears: [], cfg: c, phase: Math.random(), sp: Math.random() * 10, extra: {} };
  const P = c.paint;

  const tg = blob({ len: c.L, w: c.W / 2, h: c.H / 2, ws: 36, hs: c.hs || 34, prof: c.prof, yOff: c.yOff, round: c.round ?? 0.72, xs: c.xs });
  paint(tg, (x, y, z, o) => P.torso(x, y, z, o, seed));
  const torso = mesh(tg);
  torso.position.y = c.torsoY;
  body.add(torso);
  rig.torso = torso;

  // 步态相位：左后 0、左前 .25、右后 .5、右前 .75
  const defs = [
    [true, -1, c.hipZF, c.legF, c.legRF, 0.25], [true, 1, c.hipZF, c.legF, c.legRF, 0.75],
    [false, -1, c.hipZB, c.legB, c.legRB, 0], [false, 1, c.hipZB, c.legB, c.legRB, 0.5],
  ];
  for (const [front, side, z, len, r, off] of defs) {
    const hip = new THREE.Group();
    hip.position.set(side * c.legX, len, z);
    body.add(hip);
    const uLen = len * (c.uFrac || 0.48);
    const lLen = len - uLen - r[2];
    let ug = limb(r[0], r[1], uLen, 12, 4);
    const bulk = front ? c.shoulder : c.thigh;
    if (bulk) {
      const th = ellipsoid(r[0] * bulk * 0.9, uLen * 0.6, r[0] * bulk * 1.2, 16, 14);
      xf(th, [-side * r[0] * 0.2, uLen * 0.05, front ? 0 : -r[0] * 0.25]);
      ug = merge([ug, th]);
    }
    paint(ug, (x, y, zz, o) => P.leg(x, y + len, zz, o, seed, front));
    hip.add(mesh(ug));
    const knee = new THREE.Group();
    knee.position.y = -uLen;
    hip.add(knee);
    const lg = limb(r[1], r[2], lLen, 12, 4);
    paint(lg, (x, y, zz, o) => P.leg(x, y + len - uLen, zz, o, seed, front));
    knee.add(mesh(lg));
    let fg;
    if (c.foot === 'hoof') {
      fg = cyl(r[2] * 1.08, r[2] * 1.28, r[2] * 1.25, c.hoofColor || '#2a2420', 14);
      xf(fg, [0, -lLen - r[2], 0]);
    } else if (c.foot === 'pad') {
      fg = cyl(r[2] * 1.1, r[2] * 1.2, r[2] * 0.55, c.padColor || '#5b5654', 16);
      xf(fg, [0, -lLen - r[2], 0]);
    } else {
      fg = ellipsoid(r[2] * 1.3, r[2] * 0.8, r[2] * 1.6, 14, 10);
      xf(fg, [0, -lLen - r[2] * 0.2, r[2] * 0.5]);
      paint(fg, (x, y, zz, o) => P.leg(x, 0.02, zz, o, seed, front, true));
    }
    knee.add(mesh(fg));
    rig.legs.push({ hip, knee, front, side, off });
  }

  if (c.neck) {
    const n = c.neck;
    const np = new THREE.Group();
    np.position.set(0, c.torsoY + n.y, n.z);
    np.rotation.x = -n.angle;
    body.add(np);
    const ng = limb(n.r1, n.r2, n.len, 18, 5);
    xf(ng, [0, 0, 0], [-Math.PI / 2, 0, 0], [1, n.flat || 1, 1]);
    paint(ng, (x, y, z, o) => (P.neck || P.torso)(x, y, z, o, seed, n.len));
    np.add(mesh(ng));
    const hp = new THREE.Group();
    hp.position.z = n.len;
    hp.rotation.x = n.angle + c.head.tilt;
    np.add(hp);
    rig.neck = np;
    rig.head = hp;
    rig.neckRest = -n.angle;
    rig.headRest = hp.rotation.x;
    c.head.build(hp, seed, rig, sex);
  }

  if (c.tail) {
    const t = c.tail;
    const tp = new THREE.Group();
    tp.position.set(0, c.torsoY + t.y, t.z);
    tp.rotation.x = t.angle;
    body.add(tp);
    const pt = P.tail || ((x, y, z, o) => P.torso(0, 0, 0, o, seed));
    const g1 = limb(t.r, t.r * 0.72, t.len / 2, 8, 3);
    paint(g1, (x, y, z, o) => pt(x, y, z, o, seed, 0));
    tp.add(mesh(g1));
    const tp2 = new THREE.Group();
    tp2.position.y = -t.len / 2;
    tp.add(tp2);
    const g2 = limb(t.r * 0.72, t.r * 0.42, t.len / 2, 8, 3);
    paint(g2, (x, y, z, o) => pt(x, y, z, o, seed, 1));
    tp2.add(mesh(g2));
    if (t.tuft) {
      const tf = lump(1, 2, 0.25, 3, seed);
      xf(tf, [0, -t.len / 2 - t.r * 1.5, 0], [0, 0, 0], [t.r * 1.9, t.r * 4, t.r * 1.9]);
      tint(tf, t.tuft);
      tp2.add(mesh(tf));
    }
    rig.tail = [tp, tp2];
  }
  if (c.extras) c.extras(rig, seed, sex);
  return rig;
}

function animQuad(rig, s, dt) {
  const c = rig.cfg;
  const sp = s.speed;
  rig.phase = (rig.phase + (dt * sp) / c.stride) % 1;
  const mv = smooth(0.03, 0.3, sp);
  const run = smooth(c.walkSp * 1.5, c.walkSp * 2.4, sp);
  const amp = (0.34 + 0.22 * run) * mv * (c.legAmp || 1);
  const lie = s.lie, sw = s.swim;
  const t = s.t + rig.sp;
  for (const L of rig.legs) {
    const off = run > 0.5 ? (L.front ? (L.side < 0 ? 0.55 : 0.65) : (L.side < 0 ? 0 : 0.1)) : L.off;
    const ph = (rig.phase + off) * Math.PI * 2;
    let hip = -Math.sin(ph) * amp;
    let knee = Math.max(0, Math.cos(ph)) * amp * (L.front ? 1.9 : 1.4);
    if (sw > 0) {
      const pp = t * 5 + off * 6.28;
      hip = lerp(hip, -Math.sin(pp) * 0.55 - 0.2, sw);
      knee = lerp(knee, 0.5 + 0.4 * Math.cos(pp), sw);
    }
    const sphinx = c.lieFront === 'sphinx' && L.front;
    hip = lerp(hip, sphinx ? -1.45 : L.front ? -1.2 : -1.0, lie);
    knee = lerp(knee, sphinx ? 0.1 : 2.5, lie);
    L.hip.rotation.x = hip;
    L.knee.rotation.x = knee;
  }
  const bob = Math.abs(Math.sin(rig.phase * Math.PI * 2)) * 0.03 * mv * (1 + run * 1.5);
  rig.body.position.y = bob * (1 - lie) - lie * c.lieDrop;
  rig.body.rotation.x = run * Math.sin(rig.phase * Math.PI * 2) * 0.05 * (1 - lie);
  rig.body.rotation.z = lie * (c.lieRoll || 0);
  rig.torso.scale.y = 1 + Math.sin(t * (lie > 0.5 ? 1.4 : 2.2)) * 0.012;
  if (rig.neck) {
    const idle = Math.sin(t * 0.6) * 0.06;
    const walkNod = mv * Math.sin(rig.phase * Math.PI * 4) * 0.05;
    let n = rig.neckRest + idle + walkNod + lie * (c.neck.lieAngle ?? 0.3);
    n = lerp(n, c.neck.eatAngle, s.eat);
    rig.neck.rotation.x = n;
    rig.head.rotation.x = lerp(rig.headRest, rig.headRest + (c.head.eatTilt ?? 0.3), s.eat);
    rig.head.rotation.y = s.look * (1 - s.eat) * 0.8;
    rig.neck.rotation.y = s.look * 0.25 * (1 - s.eat);
  }
  if (rig.tail.length) {
    const sw2 = c.tailSwish ?? 1;
    rig.tail[0].rotation.z = Math.sin(t * 1.6) * 0.22 * sw2;
    rig.tail[0].rotation.x = c.tail.angle + run * 0.7 + (s.happy || 0) * 0.15 * Math.sin(t * 6);
    rig.tail[1].rotation.z = Math.sin(t * 1.6 - 0.9) * 0.3 * sw2;
  }
  for (const e of rig.ears) {
    const tw = Math.sin(t * 0.9 + e.userData.k) > 0.985 ? 0.35 : 0;
    e.rotation.z = e.userData.rz + tw * Math.sign(e.userData.rz || 1);
  }
  if (rig.update) rig.update(rig, s, dt, t);
}

// ---------- 头部构件 ----------
function horseHead({ len, w, h, z = 0.24, y = -0.03, paintFn, eyeR = 0.022, eyeY = 0.04, eyeZ = 0.1, ears, earSize = 0.12, earColor, earTip }) {
  return (hp, seed, rig) => {
    const hg = blob({ len, w, h, ws: 26, hs: 26, prof: (t) => 1 - 0.36 * smooth(-0.4, 0.85, t) + 0.14 * smooth(0.7, 1, t), round: 0.62 });
    xf(hg, [0, y, z]);
    paint(hg, (px, py, pz, o) => paintFn(px, py, pz, o, seed));
    hp.add(mesh(hg));
    eyesOn(hp, hg, y + eyeY, z + eyeZ - len * 0.25, eyeR);
    // 鼻孔
    const nz = z + len / 2 - 0.03;
    for (const s of [-1, 1]) {
      const ng = ellipsoid(0.014, 0.02, 0.01, 8, 6);
      tint(ng, '#151110');
      const m = mesh(ng);
      m.position.set(s * w * 0.42, y + 0.0, nz);
      hp.add(m);
    }
    if (ears !== false) {
      for (const s of [-1, 1]) {
        const e = pointEar(hp, s * w * 0.55, y + h * 0.85, z - len * 0.33, earSize, earColor, earTip, -0.35, s * -0.35);
        e.userData = { k: s * 3 + seed, rz: s * -0.35 };
        rig.ears.push(e);
      }
    }
    return hg;
  };
}

function catHead({ base, muzzle, nose = '#4a2e26', paintFn, earOuter, earInner, scale = 1, stripes = false }) {
  return (hp, seed, rig, sex) => {
    const s = scale;
    const hg = blob({ len: 0.4 * s, w: 0.16 * s, h: 0.15 * s, ws: 28, hs: 26, prof: (t) => 1 - 0.18 * smooth(0, 1, t), round: 0.7 });
    xf(hg, [0, 0.02 * s, 0.12 * s]);
    const cb = C(base), cm = C(muzzle);
    paint(hg, (x, y, z, o) => (paintFn ? paintFn(x, y, z, o, seed) : o.copy(cb)));
    hp.add(mesh(hg));
    const mg = blob({ len: 0.2 * s, w: 0.1 * s, h: 0.075 * s, ws: 20, hs: 16, round: 0.6 });
    xf(mg, [0, -0.045 * s, 0.27 * s]);
    paint(mg, (x, y, z, o) => o.copy(cm).lerp(cb, smooth(0.0, 0.05 * s, y + 0.045 * s) * 0.6));
    hp.add(mesh(mg));
    const chin = ellipsoid(0.065 * s, 0.04 * s, 0.08 * s, 14, 10);
    xf(chin, [0, -0.1 * s, 0.22 * s]);
    tint(chin, muzzle);
    hp.add(mesh(chin));
    const ns = ellipsoid(0.034 * s, 0.022 * s, 0.022 * s, 12, 8);
    xf(ns, [0, -0.012 * s, 0.37 * s]);
    tint(ns, nose);
    hp.add(mesh(ns, matVCGloss));
    eyesOn(hp, hg, 0.05 * s, 0.25 * s, 0.021 * s);
    for (const sd of [-1, 1]) {
      const e = roundEar(hp, sd * 0.1 * s, 0.14 * s, 0.03 * s, 0.065 * s, earOuter, earInner, sd * -0.3);
      e.userData = { k: sd * 2 + seed, rz: sd * -0.3 };
      rig.ears.push(e);
    }
    return hg;
  };
}

function bearHead({ base, snout, nose = '#1a1716', earOuter, earInner, len = 0.42, w = 0.16, h = 0.15, snoutLen = 0.22, patches = null, earSize = 0.06 }) {
  return (hp, seed, rig) => {
    const hg = blob({ len, w, h, ws: 28, hs: 24, prof: (t) => 1 - 0.1 * smooth(0, 1, t), round: 0.72 });
    xf(hg, [0, 0.02, len * 0.3]);
    tint(hg, base);
    hp.add(mesh(hg));
    const sg = blob({ len: snoutLen, w: w * 0.55, h: h * 0.5, ws: 20, hs: 16, prof: (t) => 1 - 0.25 * smooth(-0.5, 1, t), round: 0.6 });
    xf(sg, [0, -h * 0.25, len * 0.3 + len * 0.42]);
    tint(sg, snout);
    hp.add(mesh(sg));
    const ns = ellipsoid(w * 0.24, h * 0.16, h * 0.14, 12, 8);
    xf(ns, [0, -h * 0.12, len * 0.3 + len * 0.42 + snoutLen * 0.47]);
    tint(ns, nose);
    hp.add(mesh(ns, matVCGloss));
    const ez = len * 0.3 + len * 0.3;
    if (patches) {
      for (const sd of [-1, 1]) {
        const pg = ellipsoid(w * 0.32, h * 0.24, h * 0.14, 14, 10);
        const x = surfaceX(hg, h * 0.15, ez) - 0.02;
        xf(pg, [sd * x, h * 0.12, ez], [0.2, sd * 0.9, sd * -0.5]);
        tint(pg, patches);
        hp.add(mesh(pg));
      }
    }
    eyesOn(hp, hg, h * 0.18, ez + 0.01, w * 0.11, 0.2);
    for (const sd of [-1, 1]) {
      const e = roundEar(hp, sd * w * 0.68, h * 0.85, len * 0.12, earSize, earOuter, earInner, sd * -0.4);
      e.userData = { k: sd * 2 + seed, rz: sd * -0.4 };
      rig.ears.push(e);
    }
    return hg;
  };
}

// ---------- 物种 ----------
const ZW = C('#f3f0e8'), ZK = C('#1b1918'), ZM = C('#2c2826');
function zebra(seed, sex) {
  const stripe = (v) => smooth(-0.13, 0.13, Math.sin(v));
  return quad({
    L: 1.5, W: 0.5, H: 0.64, torsoY: 1.06, legF: 0.86, legB: 0.88, legX: 0.14, hipZF: 0.5, hipZB: -0.52,
    legRF: [0.075, 0.05, 0.038], legRB: [0.095, 0.055, 0.038], thigh: 1.45, shoulder: 1.2, foot: 'hoof', round: 0.7, hs: 60,
    stride: 1.7, walkSp: 1.3, lieFront: 'fold', lieDrop: 0.66, lieRoll: 0.05,
    prof: (t) => 1 - 0.06 * smooth(0.4, 1, t),
    neck: { len: 0.72, r1: 0.19, r2: 0.1, angle: 0.95, y: 0.12, z: 0.58, eatAngle: 1.05, flat: 1.25 },
    head: {
      tilt: 0.75, eatTilt: 0.45,
      build: horseHead({
        len: 0.6, w: 0.11, h: 0.13, earColor: '#efece4', earTip: '#1b1918', paintFn: (x, y, z, o, s) => {
          o.copy(ZW).lerp(ZK, stripe(z * 24 + Math.abs(x) * 8 + y * 10 + fbm(x * 5, y * 5, z * 5, 2, s) * 3));
          o.lerp(ZM, smooth(0.36, 0.48, z));
        },
      }),
    },
    tail: { y: 0.18, z: -0.73, len: 0.6, r: 0.035, angle: 0.28, tuft: '#151312' },
    paint: {
      torso: (x, y, z, o, s) => {
        const n = fbm(x * 2.5, y * 2.5, z * 2.5, 3, s);
        const rump = smooth(-0.3, -0.72, z);
        const ph = lerp(z * 21, (y * 1.1 + z * 0.4) * 22, rump * 0.85) + n * 5;
        o.copy(ZW).lerp(ZK, stripe(ph));
        o.lerp(ZW, smooth(-0.2, -0.3, y) * 0.8);
      },
      neck: (x, y, z, o, s) => { o.copy(ZW).lerp(ZK, stripe(z * 24 + fbm(x * 4, y * 4, z * 4, 2, s) * 3 + y * 3)); },
      leg: (x, h, z, o, s, f, foot) => { o.copy(ZW).lerp(ZK, stripe(h * 32 + fbm(x * 5, h * 5, z * 5, 2, s) * 2) * smooth(0.1, 0.25, h)); },
      tail: (x, y, z, o, s, k) => { o.copy(ZW).lerp(ZK, k ? 0.8 : stripe(y * 40)); },
    },
    extras: (rig, s) => {
      const n = rig.cfg.neck;
      const mg = blob({ len: n.len * 1.1, w: 0.022, h: 0.08, ws: 10, hs: 30, round: 0.5, yOff: (t) => -t * 0.045 });
      xf(mg, [0, 0.17, n.len * 0.5]);
      paint(mg, (x, y, z, o) => o.copy(ZW).lerp(ZK, stripe(z * 40) * 0.9 + smooth(0.0, 0.08, y - 0.17) * 0.5));
      rig.neck.add(mesh(mg));
    },
  }, seed, sex);
}

const LT = C('#c99e5f'), LB = C('#ecd7ad'), LD = C('#9a7243');
function lion(seed, sex) {
  const male = sex === 'M';
  const torso = (x, y, z, o, s) => {
    const n = fbm(x * 3, y * 3, z * 3, 3, s);
    o.copy(LT).lerp(LD, smooth(0.1, 0.3, y) * 0.25 + (n - 0.5) * 0.3);
    o.lerp(LB, smooth(-0.1, -0.28, y));
  };
  const rig = quad({
    L: 1.62, W: 0.52, H: 0.6, torsoY: 0.8, legF: 0.64, legB: 0.66, legX: 0.15, hipZF: 0.52, hipZB: -0.52,
    legRF: [0.12, 0.085, 0.068], legRB: [0.13, 0.08, 0.064], thigh: 1.6, shoulder: 1.4, foot: 'paw', round: 0.72,
    stride: 1.5, walkSp: 1.1, lieFront: 'sphinx', lieDrop: 0.5, lieRoll: 0.12, tailSwish: 1.3,
    prof: (t) => 1 - 0.14 * Math.exp(-((t + 0.15) ** 2) / 0.12), xs: (t) => 1 - 0.2 * smooth(0.3, -0.7, t),
    neck: { len: 0.36, r1: 0.2, r2: 0.16, angle: 0.4, y: 0.08, z: 0.66, eatAngle: 1.0 },
    head: {
      tilt: 0.1, eatTilt: 0.35,
      build: catHead({ base: '#c49757', muzzle: '#efe0c4', earOuter: '#8a6234', earInner: '#d9b98a', scale: male ? 1.1 : 1 }),
    },
    tail: { y: 0.15, z: -0.78, len: 0.9, r: 0.04, angle: 0.55, tuft: '#3e2716' },
    paint: { torso, leg: (x, h, z, o, s, f, foot) => { o.copy(LT); o.lerp(LB, foot ? 0.6 : smooth(0.4, 0.1, h) * 0.35); }, neck: (x, y, z, o, s) => torso(x, y, z, o, s) },
    extras: (rig, s) => {
      if (!male) return;
      const mg = lump(1, 3, 0.32, 2.4, s);
      xf(mg, [0, 0.0, 0.03], [0, 0, 0], [0.33, 0.35, 0.27]);
      const a = C('#6e4421'), b = C('#3a2312'), g = C('#a57a3e');
      paint(mg, (x, y, z, o) => { o.copy(g).lerp(a, smooth(0.2, -0.05, z)).lerp(b, smooth(-0.05, -0.25, z) * 0.7 + fbm(x * 9, y * 9, z * 9, 2, s) * 0.3); });
      rig.head.add(mesh(mg));
      const cg = lump(1, 2, 0.3, 2, s + 1);
      xf(cg, [0, -0.02, 0.18], [0, 0, 0], [0.22, 0.26, 0.3]);
      tint(cg, '#5a371b');
      rig.neck.add(mesh(cg));
    },
  }, seed, sex);
  return rig;
}

const TO = C('#e0782a'), TW = C('#f6efe2'), TK = C('#1d1410');
function tiger(seed, sex) {
  const stripe = (v, th = 0.55) => smooth(th - 0.08, th + 0.05, Math.sin(v));
  const torso = (x, y, z, o, s) => {
    const n = fbm(x * 3, y * 3, z * 3, 3, s);
    o.copy(TO);
    o.lerp(TK, stripe(z * 13 + n * 6 + y * 1.5) * smooth(-0.18, 0.05, y));
    o.lerp(TW, smooth(-0.12, -0.27, y));
  };
  return quad({
    L: 1.8, W: 0.52, H: 0.58, torsoY: 0.78, legF: 0.62, legB: 0.64, legX: 0.15, hipZF: 0.6, hipZB: -0.6, hs: 50,
    legRF: [0.125, 0.088, 0.07], legRB: [0.135, 0.082, 0.066], thigh: 1.6, shoulder: 1.45, foot: 'paw', round: 0.72,
    stride: 1.6, walkSp: 1.1, lieFront: 'sphinx', lieDrop: 0.48, lieRoll: 0.15, tailSwish: 1.4,
    prof: (t) => 1 - 0.12 * Math.exp(-((t + 0.15) ** 2) / 0.12), xs: (t) => 1 - 0.15 * smooth(0.3, -0.7, t),
    neck: { len: 0.36, r1: 0.2, r2: 0.16, angle: 0.3, y: 0.06, z: 0.74, eatAngle: 1.0 },
    head: {
      tilt: 0.1, eatTilt: 0.35,
      build: catHead({
        base: '#e0782a', muzzle: '#f6efe2', earOuter: '#2a1c14', earInner: '#f3e4cf', scale: 1.05, paintFn: (x, y, z, o, s) => {
          o.copy(TO);
          o.lerp(TK, stripe(y * 40 + Math.abs(x) * 12 + fbm(x * 6, y * 6, z * 6, 2, s) * 3, 0.7) * smooth(0.05, 0.12, z + 0.0) * smooth(0.0, 0.05, y));
          o.lerp(TW, smooth(0.22, 0.3, z) * smooth(0.06, -0.02, y) + smooth(-0.02, -0.08, y));
          if (Math.abs(x) < 0.05 && z > 0.18 && y > 0.06) o.lerp(TW, 0.6);
        },
      }),
    },
    tail: { y: 0.14, z: -0.86, len: 0.95, r: 0.045, angle: 0.6 },
    paint: {
      torso,
      neck: (x, y, z, o, s) => { o.copy(TO).lerp(TK, stripe(z * 18 + fbm(x * 5, y * 5, z * 5, 2, s) * 4) * smooth(-0.05, 0.08, y)); o.lerp(TW, smooth(-0.04, -0.14, y)); },
      leg: (x, h, z, o, s, f, foot) => { o.copy(TO).lerp(TK, stripe(h * 26 + fbm(x * 6, h * 6, z * 6, 2, s) * 3, 0.7) * smooth(0.2, 0.4, h)); o.lerp(TW, smooth(0.25, 0.05, h) * 0.6 + (foot ? 0.3 : 0)); },
      tail: (x, y, z, o, s, k) => { o.copy(TO).lerp(TK, k ? smooth(-0.3, -0.45, y) + stripe(y * 30, 0.4) : stripe(y * 30, 0.4)); },
    },
  }, seed, sex);
}

const GB = C('#a8642a'), GB2 = C('#7c4419'), GC = C('#efdcb8');
function giraffe(seed, sex) {
  const patch = (x, y, z, o, s, sc = 5.5) => {
    const [f1, f2, id] = worley(x * sc + s * 0.37, y * sc, z * sc, s);
    _t.copy(GB).lerp(GB2, id * 0.8);
    o.copy(GC).lerp(_t, smooth(0.05, 0.12, f2 - f1));
  };
  return quad({
    L: 1.5, W: 0.5, H: 0.72, torsoY: 1.95, legF: 1.78, legB: 1.62, legX: 0.15, hipZF: 0.48, hipZB: -0.5,
    legRF: [0.085, 0.052, 0.04], legRB: [0.105, 0.052, 0.04], thigh: 1.6, shoulder: 1.4, foot: 'hoof', round: 0.68, uFrac: 0.5,
    stride: 2.6, walkSp: 1.2, lieFront: 'fold', lieDrop: 1.45, legAmp: 0.85,
    yOff: (t) => t * 0.1, prof: (t) => 1 + 0.08 * smooth(0, 1, t),
    neck: { len: 1.95, r1: 0.21, r2: 0.085, angle: 1.05, y: 0.16, z: 0.56, eatAngle: 0.25, lieAngle: 0.1, flat: 1.3 },
    head: {
      tilt: 0.75, eatTilt: 0.6,
      build: (hp, s, rig) => {
        const hg = horseHead({ len: 0.55, w: 0.1, h: 0.11, z: 0.2, y: -0.02, earColor: '#c9a676', earTip: '#5c3a1c', earSize: 0.11, paintFn: (x, y, z, o, sd) => { patch(x, y, z, o, sd, 9); o.lerp(GC, smooth(0.1, 0.3, z) * 0.7); } })(hp, s, rig);
        for (const sd of [-1, 1]) {
          const og = limb(0.025, 0.022, 0.13, 8, 3);
          xf(og, [0, 0, 0], [Math.PI, 0, 0]);
          const knob = ellipsoid(0.034, 0.03, 0.034, 10, 8);
          xf(knob, [0, 0.13, 0]);
          tint(knob, '#2b1a10');
          const all = merge([tint(og, '#b98a55'), knob]);
          const m = mesh(all);
          m.position.set(sd * 0.04, 0.09, 0.04);
          m.rotation.set(-0.35, 0, sd * -0.2);
          hp.add(m);
        }
        return hg;
      },
    },
    tail: { y: 0.1, z: -0.72, len: 0.85, r: 0.03, angle: 0.25, tuft: '#2d1a0e' },
    paint: {
      torso: (x, y, z, o, s) => { patch(x, y, z, o, s); o.lerp(GC, smooth(-0.22, -0.34, y) * 0.6); },
      neck: (x, y, z, o, s) => { patch(x, y, z, o, s, 6.5); },
      leg: (x, h, z, o, s, f, foot) => { patch(x, h, z, o, s, 9); o.lerp(GC, smooth(1.1, 0.7, h)); },
    },
    extras: (rig, s) => {
      const n = rig.cfg.neck;
      const mg = blob({ len: n.len * 1.0, w: 0.018, h: 0.06, ws: 10, hs: 30, round: 0.5, yOff: (t) => -t * 0.06 });
      xf(mg, [0, 0.17, n.len * 0.5]);
      tint(mg, '#5c3a1c');
      rig.neck.add(mesh(mg));
    },
  }, seed, sex);
}

const EG = C('#8d8783'), EG2 = C('#6f6a67');
function elephant(seed, sex) {
  const skin = (x, y, z, o, s) => {
    const n = fbm(x * 7, y * 7, z * 7, 3, s), w2 = fbm(x * 2, y * 25, z * 2, 2, s + 4);
    o.copy(EG).lerp(EG2, (n - 0.4) * 0.8 + (w2 - 0.5) * 0.25);
  };
  const male = sex === 'M';
  return quad({
    L: 2.4, W: 1.2, H: 1.45, torsoY: 1.78, legF: 1.38, legB: 1.32, legX: 0.34, hipZF: 0.7, hipZB: -0.72,
    legRF: [0.27, 0.235, 0.22], legRB: [0.29, 0.235, 0.215], thigh: 1.3, shoulder: 1.2, foot: 'pad', padColor: '#b8b1a8', round: 0.62,
    stride: 2.4, walkSp: 1.0, lieFront: 'fold', lieDrop: 1.0, legAmp: 0.7, tailSwish: 0.8,
    yOff: (t) => t * 0.06 + Math.exp(-((t - 0.45) ** 2) / 0.1) * 0.06,
    neck: { len: 0.32, r1: 0.52, r2: 0.46, angle: 0.15, y: 0.18, z: 0.85, eatAngle: 0.35, flat: 1.1 },
    head: {
      tilt: 0.2, eatTilt: 0.1,
      build: (hp, s, rig) => {
        const hg = blob({ len: 0.9, w: 0.42, h: 0.48, ws: 30, hs: 26, round: 0.7, prof: (t) => 1 - 0.18 * smooth(0.2, 1, t), yOff: (t) => -smooth(0, 1, t) * 0.12 });
        xf(hg, [0, 0.08, 0.3]);
        paint(hg, (x, y, z, o) => skin(x, y, z, o, s));
        hp.add(mesh(hg));
        eyesOn(hp, hg, 0.08, 0.48, 0.035, 0.3);
        // 鼻子：多段链条
        let parent = hp;
        const segs = [];
        const n = 7, len = 0.25;
        for (let i = 0; i < n; i++) {
          const piv = new THREE.Group();
          if (i === 0) piv.position.set(0, -0.12, 0.66);
          else piv.position.y = -len;
          const r1 = lerp(0.17, 0.065, i / n), r2 = lerp(0.17, 0.065, (i + 1) / n);
          const g = limb(r1, r2, len, 12, 3);
          paint(g, (x, y, z, o) => { skin(x, y * 3, z, o, s); o.multiplyScalar(0.92 + 0.12 * Math.sin(y * 90)); });
          piv.add(mesh(g));
          parent.add(piv);
          parent = piv;
          segs.push(piv);
        }
        rig.trunk = segs;
        // 象牙
        const tl = male ? 0.55 : 0.32;
        for (const sd of [-1, 1]) {
          const tg = tube([new V3(sd * 0.17, -0.22, 0.48), new V3(sd * 0.2, -0.42, 0.58), new V3(sd * 0.18, -0.48 - tl * 0.3, 0.6 + tl * 0.5), new V3(sd * 0.12, -0.38 - tl * 0.3, 0.68 + tl * 0.8)], (t) => lerp(0.05, 0.015, t) * (male ? 1.1 : 0.85), 14, 8);
          tint(tg, '#efe6d0');
          hp.add(mesh(tg, matVCGloss));
        }
        // 大耳朵
        for (const sd of [-1, 1]) {
          const ep = new THREE.Group();
          ep.position.set(sd * 0.36, 0.2, 0.18);
          const eg = blob({ len: 0.8, w: 0.05, h: 0.62, ws: 16, hs: 22, round: 0.8, prof: (t) => 0.8 + 0.2 * Math.sin((t + 1) * 1.4) });
          xf(eg, [sd * 0.06, -0.25, -0.38], [0, sd * 0.25, 0]);
          paint(eg, (x, y, z, o) => { skin(x, y, z, o, s); if (Math.abs(x) < 0.04 && y > -0.6) o.lerp(C('#a88f8a'), 0.25); });
          ep.add(mesh(eg));
          hp.add(ep);
          (rig.bigEars ||= []).push({ g: ep, s: sd });
        }
        rig.update = (rg, st, dt, t) => {
          const curl = st.eat;
          rg.trunk.forEach((p, i) => {
            const k = i / rg.trunk.length;
            p.rotation.x = Math.sin(t * 1.1 - i * 0.6) * 0.06 + k * 0.12 + curl * (i < 2 ? 0.2 : 0.55) - (i === 0 ? 0.2 : 0);
            p.rotation.z = Math.sin(t * 0.7 - i * 0.5) * 0.05;
          });
          for (const e of rg.bigEars) e.g.rotation.y = e.s * (0.15 + Math.max(0, Math.sin(t * 0.8)) ** 4 * 0.5);
        };
        return hg;
      },
    },
    tail: { y: 0.4, z: -1.14, len: 0.9, r: 0.05, angle: 0.15, tuft: '#2f2b29' },
    paint: { torso: skin, neck: skin, leg: (x, h, z, o, s) => skin(x, h, z, o, s) },
  }, seed, sex);
}

const HT = C('#7e6c70'), HB = C('#c9978f');
function hippo(seed, sex) {
  const skin = (x, y, z, o, s) => {
    o.copy(HT).lerp(HB, smooth(0.0, -0.35, y)).multiplyScalar(0.92 + fbm(x * 5, y * 5, z * 5, 2, s) * 0.16);
  };
  return quad({
    L: 2.1, W: 1.0, H: 0.92, torsoY: 0.8, legF: 0.46, legB: 0.46, legX: 0.3, hipZF: 0.6, hipZB: -0.62,
    legRF: [0.17, 0.15, 0.135], legRB: [0.18, 0.15, 0.135], foot: 'pad', padColor: '#5d4f52', round: 0.55,
    stride: 1.1, walkSp: 0.9, lieFront: 'fold', lieDrop: 0.36, legAmp: 0.8,
    neck: { len: 0.24, r1: 0.4, r2: 0.37, angle: 0.05, y: 0.06, z: 0.82, eatAngle: 0.45, flat: 1.0 },
    head: {
      tilt: 0.15, eatTilt: 0.2,
      build: (hp, s, rig) => {
        const hg = blob({ len: 0.75, w: 0.3, h: 0.24, ws: 30, hs: 26, round: 0.5, prof: (t) => 1 + 0.18 * smooth(0.2, 0.85, t) - 0.25 * smooth(-0.2, -1, t) });
        xf(hg, [0, 0.03, 0.32]);
        paint(hg, (x, y, z, o) => { skin(x, y, z, o, s); o.lerp(HB, smooth(-0.02, -0.18, y) * 0.8); });
        hp.add(mesh(hg));
        const jp = new THREE.Group();
        jp.position.set(0, -0.08, 0.05);
        const jg = blob({ len: 0.68, w: 0.27, h: 0.1, ws: 24, hs: 20, round: 0.5, prof: (t) => 1 + 0.15 * smooth(0.2, 0.85, t) });
        xf(jg, [0, -0.04, 0.3]);
        const pink = C('#d98a8a');
        paint(jg, (x, y, z, o) => { if (y > -0.025) o.copy(pink); else { skin(x, y, z, o, s); o.lerp(HB, 0.6); } });
        jp.add(mesh(jg));
        for (const sd of [-1, 1]) {
          const tg = limb(0.035, 0.015, 0.11, 8, 3);
          xf(tg, [sd * 0.2, 0.02, 0.56], [Math.PI, 0, 0]);
          tint(tg, '#f1ead6');
          jp.add(mesh(tg));
        }
        hp.add(jp);
        rig.jaw = jp;
        // 鼻孔与眼睛凸起
        for (const sd of [-1, 1]) {
          const nb = ellipsoid(0.07, 0.05, 0.06, 12, 8);
          xf(nb, [sd * 0.12, 0.16, 0.6]);
          paint(nb, (x, y, z, o) => { skin(x, y, z, o, s); if (y > 0.2 && Math.abs(Math.abs(x) - 0.12) < 0.025) o.set('#2a2224'); });
          hp.add(mesh(nb));
          const eb = ellipsoid(0.07, 0.06, 0.07, 12, 8);
          xf(eb, [sd * 0.17, 0.17, 0.16]);
          paint(eb, (x, y, z, o) => skin(x, y, z, o, s));
          hp.add(mesh(eb));
          const ey = new THREE.Mesh(eyeGeo, matEye);
          ey.scale.setScalar(0.03);
          ey.position.set(sd * 0.21, 0.2, 0.2);
          hp.add(ey);
          const e = roundEar(hp, sd * 0.16, 0.24, 0.02, 0.05, '#6c5a5e', '#c48b88', sd * -0.3);
          e.userData = { k: sd * 4 + s, rz: sd * -0.3 };
          rig.ears.push(e);
        }
        rig.yawn = 0;
        rig.update = (rg, st, dt, t) => {
          const y = st.special === 'yawn' ? 1 : 0;
          rg.yawn = lerp(rg.yawn, y, Math.min(1, dt * 3));
          rg.jaw.rotation.x = rg.yawn * 0.85;
          rg.head.rotation.x -= rg.yawn * 0.5;
        };
        return hg;
      },
    },
    tail: { y: 0.15, z: -1.02, len: 0.28, r: 0.05, angle: 0.4 },
    paint: { torso: skin, neck: skin, leg: (x, h, z, o, s) => skin(x, h - 0.5, z, o, s), tail: (x, y, z, o, s) => skin(x, y, z, o, s) },
  }, seed, sex);
}

const PW = C('#f2eee4');
function polarbear(seed, sex) {
  const fur = (x, y, z, o, s) => { o.copy(PW).multiplyScalar(0.94 + fbm(x * 6, y * 6, z * 6, 2, s) * 0.1); o.lerp(C('#ded3bd'), smooth(0, -0.35, y) * 0.5); };
  return quad({
    L: 1.85, W: 0.72, H: 0.78, torsoY: 0.88, legF: 0.62, legB: 0.66, legX: 0.2, hipZF: 0.6, hipZB: -0.6,
    legRF: [0.15, 0.12, 0.1], legRB: [0.16, 0.12, 0.1], thigh: 1.4, shoulder: 1.3, foot: 'paw', round: 0.66,
    stride: 1.4, walkSp: 1.0, lieFront: 'sphinx', lieDrop: 0.48, lieRoll: 0.1,
    yOff: (t) => -t * 0.05, prof: (t) => 1 - 0.08 * smooth(0.3, 1, t),
    neck: { len: 0.55, r1: 0.28, r2: 0.18, angle: 0.12, y: 0.0, z: 0.72, eatAngle: 0.9, flat: 1.1 },
    head: { tilt: 0.1, eatTilt: 0.3, build: bearHead({ base: '#f1ebdd', snout: '#ece4d2', earOuter: '#e9e1cf', earInner: '#cfc2a8', len: 0.42, w: 0.15, h: 0.14, snoutLen: 0.22, earSize: 0.05 }) },
    tail: { y: 0.15, z: -0.9, len: 0.14, r: 0.06, angle: 0.8 },
    paint: { torso: fur, neck: fur, leg: (x, h, z, o, s, f, foot) => { fur(x, h, z, o, s); if (foot) o.lerp(C('#cdbf9f'), 0.2); } },
  }, seed, sex);
}

const PB = C('#1e1c1c'), PWW = C('#f3f0e9');
function panda(seed, sex) {
  return quad({
    L: 1.3, W: 0.72, H: 0.72, torsoY: 0.72, legF: 0.47, legB: 0.47, legX: 0.2, hipZF: 0.42, hipZB: -0.42,
    legRF: [0.14, 0.12, 0.11], legRB: [0.15, 0.12, 0.11], thigh: 1.3, shoulder: 1.3, foot: 'paw', round: 0.62,
    stride: 1.0, walkSp: 0.7, lieFront: 'sphinx', lieDrop: 0.36, lieRoll: 0.25,
    neck: { len: 0.25, r1: 0.3, r2: 0.27, angle: 0.25, y: 0.08, z: 0.5, eatAngle: 0.6, flat: 1.0 },
    head: {
      tilt: 0.05, eatTilt: 0.1,
      build: (hp, s, rig) => {
        const hg = bearHead({ base: '#f3f0e9', snout: '#f3f0e9', earOuter: '#1e1c1c', earInner: '#1e1c1c', len: 0.46, w: 0.24, h: 0.22, snoutLen: 0.17, patches: '#1e1c1c', earSize: 0.085 })(hp, s, rig);
        return hg;
      },
    },
    tail: { y: 0.1, z: -0.62, len: 0.12, r: 0.06, angle: 1.0 },
    paint: {
      torso: (x, y, z, o) => { const band = smooth(-0.05, 0.06, z) * smooth(0.48, 0.36, z); o.copy(PWW).lerp(PB, band); },
      neck: (x, y, z, o) => { o.copy(PB).lerp(PWW, smooth(0.08, 0.2, z)); },
      leg: (x, h, z, o) => o.copy(PB),
    },
  }, seed, sex);
}

// ---------- 企鹅 ----------
function penguin(seed) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const rig = { type: 'penguin', root, body, phase: Math.random(), sp: Math.random() * 10, flippers: [], feet: [] };
  const BK = C('#1f2328'), WH = C('#f5f3ee'), YL = C('#f2b33d');
  const bg = blob({ len: 0.86, w: 0.2, h: 0.18, ws: 30, hs: 30, round: 0.8, prof: (t) => 1 - 0.32 * smooth(0.1, 1, t) + 0.06 * smooth(-0.2, -0.8, t) });
  xf(bg, [0, 0, 0], [-Math.PI / 2, 0, 0]);
  paint(bg, (x, y, z, o) => {
    const front = smooth(-0.02, 0.06, z + Math.abs(x) * 0.2 - 0.04);
    o.copy(BK).lerp(WH, front * smooth(0.36, 0.28, y));
    const patch = smooth(0.06, 0.02, Math.abs(y - 0.3)) * smooth(0.04, 0.1, Math.abs(x)) * smooth(-0.1, 0.02, z);
    o.lerp(YL, patch * 0.9);
    o.lerp(C('#f7e6b5'), front * smooth(0.18, 0.32, y) * 0.5);
  });
  const torso = mesh(bg);
  torso.position.y = 0.45;
  body.add(torso);
  rig.torso = torso;
  const head = new THREE.Group();
  head.position.set(0, 0.86, 0.01);
  body.add(head);
  const hg = ellipsoid(0.105, 0.11, 0.12, 22, 16);
  paint(hg, (x, y, z, o) => { o.copy(BK); if (Math.abs(x) > 0.06 && y < 0.0 && z < 0.06) o.lerp(YL, 0.9); });
  head.add(mesh(hg));
  const bk = tube([new V3(0, -0.01, 0.08), new V3(0, -0.02, 0.15), new V3(0, -0.04, 0.22)], (t) => lerp(0.028, 0.006, t), 10, 8);
  paint(bk, (x, y, z, o) => o.set(z < 0.15 && y < -0.02 ? '#f08a3a' : '#222'));
  head.add(mesh(bk));
  eyesOn(head, hg, 0.025, 0.06, 0.014, 0.3);
  rig.head = head;
  for (const sd of [-1, 1]) {
    const fp = new THREE.Group();
    fp.position.set(sd * 0.17, 0.66, -0.01);
    const fg = ellipsoid(0.025, 0.24, 0.075, 12, 12);
    xf(fg, [0, -0.2, 0]);
    paint(fg, (x, y, z, o) => o.copy(BK).lerp(WH, x * sd < -0.005 ? 0.7 : 0));
    fp.add(mesh(fg));
    fp.rotation.z = sd * 0.15;
    body.add(fp);
    rig.flippers.push({ g: fp, s: sd });
    const ft = ellipsoid(0.05, 0.02, 0.08, 10, 6);
    tint(ft, '#2b2a2a');
    const fm = mesh(ft);
    fm.position.set(sd * 0.07, 0.02, 0.06);
    root.add(fm);
    rig.feet.push(fm);
  }
  return rig;
}
function animPenguin(rig, s, dt) {
  const t = s.t + rig.sp;
  rig.phase = (rig.phase + dt * s.speed / 0.35) % 1;
  const mv = smooth(0.02, 0.15, s.speed);
  const ph = rig.phase * Math.PI * 2;
  const sw = s.swim;
  rig.body.rotation.z = Math.sin(ph) * 0.14 * mv * (1 - sw);
  rig.body.rotation.x = lerp(s.lie * 0.15, 1.45, sw);
  rig.body.position.y = lerp(Math.abs(Math.cos(ph)) * 0.02 * mv, 0.1, sw);
  rig.body.position.z = sw * -0.3;
  rig.feet.forEach((f, i) => { f.position.z = 0.06 + Math.sin(ph + i * Math.PI) * 0.05 * mv; f.visible = sw < 0.5; });
  for (const f of rig.flippers) {
    const flap = sw > 0.5 ? Math.sin(t * 9) * 0.6 : s.happy > 0.5 && Math.sin(t * 0.7) > 0.8 ? Math.sin(t * 18) * 0.5 : 0;
    f.g.rotation.z = f.s * (0.15 + 0.18 * mv + Math.abs(flap)) ;
  }
  rig.head.rotation.y = s.look;
  rig.head.rotation.x = s.eat * 0.6 - sw * 1.0;
  rig.torso.scale.y = 1 + Math.sin(t * 2) * 0.01;
}

// ---------- 火烈鸟 ----------
function flamingo(seed) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const rig = { type: 'flamingo', root, body, phase: Math.random(), sp: Math.random() * 10, legs: [] };
  const PK = C('#f08aa0'), PK2 = C('#e45f7f'), BK = C('#1b1b1b');
  const bg = blob({ len: 0.5, w: 0.14, h: 0.13, ws: 24, hs: 22, round: 0.8, prof: (t) => 1 - 0.4 * smooth(-0.3, -1, t), yOff: (t) => smooth(-0.3, -1, t) * 0.04 });
  paint(bg, (x, y, z, o) => { o.copy(PK).lerp(PK2, smooth(0.0, 0.1, y) * 0.5 * smooth(-0.1, -0.2, z)); if (z < -0.12 && y > 0.02 && Math.abs(x) > 0.06) o.lerp(BK, smooth(-0.12, -0.22, z)); });
  const torso = mesh(bg);
  torso.position.set(0, 0.95, 0);
  torso.rotation.x = -0.12;
  body.add(torso);
  rig.torso = torso;
  const np = new THREE.Group();
  np.position.set(0, 1.0, 0.18);
  body.add(np);
  const ng = tube([new V3(0, 0, 0), new V3(0, 0.15, 0.08), new V3(0, 0.3, -0.02), new V3(0, 0.45, 0.02), new V3(0, 0.55, 0.1)], (t) => lerp(0.04, 0.022, t), 30, 10);
  tint(ng, '#f292a6');
  np.add(mesh(ng));
  const hd = new THREE.Group();
  hd.position.set(0, 0.56, 0.12);
  np.add(hd);
  const hg = ellipsoid(0.04, 0.042, 0.055, 14, 10);
  tint(hg, '#f39fb0');
  hd.add(mesh(hg));
  const bk = tube([new V3(0, 0, 0.04), new V3(0, -0.005, 0.1), new V3(0, -0.04, 0.14), new V3(0, -0.08, 0.13)], (t) => lerp(0.02, 0.008, t), 12, 8);
  paint(bk, (x, y, z, o) => o.set(y < -0.035 ? '#151515' : '#f3e9e2'));
  hd.add(mesh(bk));
  eyesOn(hd, hg, 0.01, 0.015, 0.009, 0.3);
  rig.neck = np;
  rig.head = hd;
  for (const sd of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(sd * 0.05, 0.88, 0);
    body.add(hip);
    const ug = limb(0.016, 0.014, 0.42, 8, 3);
    tint(ug, '#e8879b');
    hip.add(mesh(ug));
    const knee = new THREE.Group();
    knee.position.y = -0.42;
    hip.add(knee);
    const kj = ellipsoid(0.022, 0.024, 0.022, 8, 6);
    tint(kj, '#d86e85');
    knee.add(mesh(kj));
    const lg = limb(0.014, 0.012, 0.43, 8, 3);
    tint(lg, '#e8879b');
    knee.add(mesh(lg));
    const ft = ellipsoid(0.035, 0.01, 0.06, 10, 6);
    xf(ft, [0, -0.44, 0.03]);
    tint(ft, '#d86e85');
    knee.add(mesh(ft));
    rig.legs.push({ hip, knee, s: sd });
  }
  rig.oneLeg = 0;
  return rig;
}
function animFlamingo(rig, s, dt) {
  const t = s.t + rig.sp;
  rig.phase = (rig.phase + dt * s.speed / 0.7) % 1;
  const mv = smooth(0.02, 0.15, s.speed);
  const ph = rig.phase * Math.PI * 2;
  const want = s.special === 'oneleg' && mv < 0.1 ? 1 : 0;
  rig.oneLeg = lerp(rig.oneLeg, want, Math.min(1, dt * 2));
  rig.legs.forEach((L, i) => {
    const p = ph + i * Math.PI;
    let hip = -Math.sin(p) * 0.4 * mv;
    let knee = -Math.max(0, Math.cos(p)) * 0.9 * mv;
    if (i === 1) { hip = lerp(hip, -0.5, rig.oneLeg); knee = lerp(knee, -2.4, rig.oneLeg); }
    L.hip.rotation.x = hip;
    L.knee.rotation.x = knee;
  });
  rig.body.position.y = Math.abs(Math.sin(ph)) * 0.02 * mv;
  rig.body.position.x = rig.oneLeg * -0.03;
  const eat = s.eat;
  rig.neck.rotation.x = eat * 1.9 + Math.sin(t * 0.8) * 0.04 + mv * Math.sin(ph * 2) * 0.05;
  rig.head.rotation.x = eat * 1.2 + (rig.oneLeg > 0.5 ? 0.0 : 0);
  rig.neck.rotation.y = s.look * 0.6;
}

// ---------- 袋鼠 ----------
function kangaroo(seed) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const rig = { type: 'kangaroo', root, body, phase: 0, sp: Math.random() * 10, legs: [], ears: [] };
  const RB = C('#a9643c'), CR = C('#e4cdab'), DK = C('#6b3d24');
  const fur = (x, y, z, o, s) => { o.copy(RB).multiplyScalar(0.92 + fbm(x * 6, y * 6, z * 6, 2, s) * 0.16); };
  const tp = new THREE.Group();
  tp.position.set(0, 0.58, -0.05);
  body.add(tp);
  const tg = blob({ len: 0.78, w: 0.17, h: 0.21, ws: 26, hs: 26, round: 0.7, prof: (t) => 1 - 0.38 * smooth(-0.2, 1, t) + 0.12 * smooth(-0.2, -0.9, t) });
  xf(tg, [0, 0, 0.3]);
  paint(tg, (x, y, z, o) => { fur(x, y, z, o, seed); o.lerp(CR, smooth(-0.04, -0.16, y) * 0.9); });
  tp.add(mesh(tg));
  tp.rotation.x = -1.0;
  rig.torso = tp;
  // 头
  const np = new THREE.Group();
  np.position.set(0, 0.03, 0.66);
  tp.add(np);
  np.rotation.x = 0.9;
  const hg = blob({ len: 0.3, w: 0.08, h: 0.085, ws: 20, hs: 18, round: 0.65, prof: (t) => 1 - 0.35 * smooth(-0.2, 1, t) });
  xf(hg, [0, 0.03, 0.12]);
  paint(hg, (x, y, z, o) => { fur(x, y, z, o, seed); o.lerp(CR, smooth(0.0, -0.05, y) * 0.5); });
  np.add(mesh(hg));
  const ns = ellipsoid(0.03, 0.022, 0.018, 10, 8);
  xf(ns, [0, 0.03, 0.27]);
  tint(ns, '#2a1a14');
  np.add(mesh(ns, matVCGloss));
  eyesOn(np, hg, 0.06, 0.12, 0.016, 0.3);
  for (const sd of [-1, 1]) {
    const e = pointEar(np, sd * 0.045, 0.1, 0.02, 0.15, '#a0603a', '#e0c3a0', -0.2, sd * -0.3, 0.35);
    e.userData = { k: sd * 3 + seed, rz: sd * -0.3 };
    rig.ears.push(e);
  }
  rig.head = np;
  // 前肢
  for (const sd of [-1, 1]) {
    const ap = new THREE.Group();
    ap.position.set(sd * 0.1, -0.06, 0.48);
    const ag = limb(0.035, 0.022, 0.24, 8, 3);
    paint(ag, (x, y, z, o) => fur(x, y, z, o, seed));
    ap.add(mesh(ag));
    ap.rotation.x = 1.4;
    tp.add(ap);
  }
  // 后腿
  for (const sd of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(sd * 0.12, 0.5, 0);
    body.add(hip);
    let ug = limb(0.1, 0.06, 0.32, 12, 4);
    const th = ellipsoid(0.11, 0.17, 0.15, 14, 10);
    xf(th, [0, -0.1, 0.02]);
    ug = merge([ug, th]);
    paint(ug, (x, y, z, o) => fur(x, y, z, o, seed));
    hip.add(mesh(ug));
    const knee = new THREE.Group();
    knee.position.y = -0.32;
    hip.add(knee);
    const lg = limb(0.05, 0.03, 0.3, 10, 3);
    paint(lg, (x, y, z, o) => fur(x, y, z, o, seed));
    knee.add(mesh(lg));
    const ankle = new THREE.Group();
    ankle.position.y = -0.3;
    knee.add(ankle);
    const fg = ellipsoid(0.042, 0.028, 0.19, 12, 8);
    xf(fg, [0, -0.01, 0.13]);
    tint(fg, '#5c3420');
    ankle.add(mesh(fg));
    rig.legs.push({ hip, knee, ankle });
  }
  // 尾巴
  const tl = new THREE.Group();
  tl.position.set(0, 0.42, -0.2);
  body.add(tl);
  const tlg = tube([new V3(0, 0, 0), new V3(0, -0.15, -0.25), new V3(0, -0.32, -0.6), new V3(0, -0.38, -0.95)], (t) => lerp(0.075, 0.02, t), 20, 10);
  paint(tlg, (x, y, z, o) => { fur(x, y, z, o, seed); o.lerp(DK, smooth(-0.7, -0.95, z)); });
  tl.add(mesh(tlg));
  rig.tailG = tl;
  return rig;
}
function animKangaroo(rig, s, dt) {
  const t = s.t + rig.sp;
  const mv = smooth(0.1, 0.5, s.speed);
  if (mv > 0.05) rig.phase = (rig.phase + dt * s.speed / 1.6) % 1;
  else rig.phase = lerp(rig.phase, rig.phase > 0.5 ? 1 : 0, Math.min(1, dt * 4)) % 1;
  const air = Math.max(0, Math.sin(rig.phase * Math.PI * 2)) * mv;
  rig.body.position.y = air * 0.32 - s.lie * 0.25;
  rig.torso.rotation.x = lerp(-1.0, -0.45, air) + s.eat * 0.5 + s.lie * 0.5;
  rig.head.rotation.x = 0.9 - air * 0.35 + s.eat * 0.5;
  rig.head.rotation.y = s.look;
  const hip = lerp(-0.7, 0.35, air), knee = lerp(1.54, 0.35, air);
  for (const L of rig.legs) {
    L.hip.rotation.x = lerp(hip, -1.2, s.lie);
    L.knee.rotation.x = lerp(knee, 2.2, s.lie);
    L.ankle.rotation.x = -(L.hip.rotation.x + L.knee.rotation.x) + air * 0.6;
  }
  rig.tailG.rotation.x = -air * 0.3 + Math.sin(t) * 0.02;
}

const BUILDERS = { zebra, lion, tiger, giraffe, elephant, hippo, polarbear, panda, penguin, flamingo, kangaroo };

export function buildAnimal(species, seed = 1, sex = 'F') {
  const rig = BUILDERS[species](seed, sex);
  rig.species = species;
  rig.root.traverse((o) => { o.userData.pickRoot = rig.root; });
  return rig;
}

export function animateAnimal(rig, s, dt) {
  if (rig.type === 'quad') animQuad(rig, s, dt);
  else if (rig.type === 'penguin') animPenguin(rig, s, dt);
  else if (rig.type === 'flamingo') animFlamingo(rig, s, dt);
  else if (rig.type === 'kangaroo') animKangaroo(rig, s, dt);
}

export function disposeRig(rig) {
  rig.root.traverse((o) => { if (o.isMesh && o.geometry !== eyeGeo) o.geometry.dispose(); });
}
