// 植物、建筑、围栏、入口等静态模型
import * as THREE from 'three';
import { blob, limb, tube, ellipsoid, lump, xf, paint, tint, tintN, merge, box, cyl, sph, faceted, fbm, smooth, lerp, rng, V3, hard } from '../core/geom.js';
import { matVC, matVCGloss, matLampOn, matGlass } from '../core/mats.js';

const C = (h) => new THREE.Color(h);
const _c = new THREE.Color();

function mesh(g, m = matVC, shadow = true) {
  const o = new THREE.Mesh(g, m);
  o.castShadow = shadow;
  o.receiveShadow = true;
  return o;
}

export function textTexture(lines, { w = 512, h = 128, bg = '#2f5d3a', fg = '#fff8e6', font = 'bold 64px "PingFang SC","Microsoft YaHei",sans-serif', border = '#e9d8a6' } = {}) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  if (border) { g.strokeStyle = border; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16); }
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const arr = Array.isArray(lines) ? lines : [lines];
  arr.forEach((ln, i) => {
    g.font = typeof ln === 'object' ? ln.font : font;
    g.fillText(typeof ln === 'object' ? ln.t : ln, w / 2, (h / (arr.length + 1)) * (i + 1) + 4);
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ---------- 植物 ----------
function leafy(g, a, b, s, sc = 2.5) {
  const ca = C(a), cb = C(b);
  return paint(g, (x, y, z, o, nx, ny) => {
    const n = fbm(x * sc, y * sc, z * sc, 3, s);
    o.copy(ca).lerp(cb, smooth(0.3, 0.75, n) * 0.8 + Math.max(0, ny) * 0.25);
  });
}
function bark(g, a, s) {
  const ca = C(a);
  return paint(g, (x, y, z, o) => { const v = 0.8 + fbm(x * 12, y * 3, z * 12, 2, s) * 0.4; o.setRGB(ca.r * v, ca.g * v, ca.b * v); });
}

const FOL = {
  acacia(s) {
    const R = rng(s);
    const parts = [bark(tube([new V3(0, -0.1, 0), new V3(0.15, 1.0, 0.05), new V3(0.05, 1.9, -0.05), new V3(0.15, 2.4, 0)], (t) => lerp(0.17, 0.09, t), 14, 9), '#6b4b32', s)];
    const n = 3 + R.int(0, 1);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + R() * 0.6, d = R.range(0.8, 1.3);
      parts.push(bark(tube([new V3(0.1, 1.9, 0), new V3(Math.cos(a) * d * 0.5, 2.5, Math.sin(a) * d * 0.5), new V3(Math.cos(a) * d, 2.95, Math.sin(a) * d)], (t) => lerp(0.08, 0.035, t), 8, 6), '#6b4b32', s + k));
    }
    const top = lump(1, 2, 0.3, 1.3, s, 1);
    xf(top, [0, 3.15, 0], [0, R() * 3, 0], [2.0, 0.38, 1.7]);
    parts.push(leafy(top, '#5d7a2c', '#a3b45a', s));
    for (let k = 0; k < 3; k++) {
      const a = R() * 6.28, d = R.range(0.9, 1.4);
      const l = lump(1, 2, 0.3, 1.5, s + k + 9);
      xf(l, [Math.cos(a) * d, 3.0 + R() * 0.2, Math.sin(a) * d], [0, 0, 0], [R.range(0.8, 1.1), 0.3, R.range(0.7, 1.0)]);
      parts.push(leafy(l, '#58742a', '#9db055', s + k));
    }
    return merge(parts);
  },
  oak(s) {
    const R = rng(s);
    const parts = [bark(tube([new V3(0, -0.1, 0), new V3(0.05, 1.2, 0), new V3(-0.05, 2.2, 0.05)], (t) => lerp(0.22, 0.13, t), 10, 9), '#5a4030', s)];
    const n = 5 + R.int(0, 2);
    for (let k = 0; k < n; k++) {
      const a = R() * 6.28, d = k === 0 ? 0 : R.range(0.5, 0.95), r = k === 0 ? 1.15 : R.range(0.65, 0.9);
      const l = lump(r, 2, 0.28, 1.4, s + k);
      xf(l, [Math.cos(a) * d, 2.7 + R.range(-0.3, 0.5) + (k === 0 ? 0.3 : 0), Math.sin(a) * d]);
      parts.push(leafy(l, '#3d6b2a', '#79a443', s + k));
    }
    return merge(parts);
  },
  pine(s) {
    const R = rng(s);
    const h = R.range(3.6, 4.6);
    const parts = [bark(cyl(0.1, 0.16, h * 0.4, null, 8), '#5a4232', s)];
    const layers = 4;
    for (let k = 0; k < layers; k++) {
      const t = k / layers;
      const g = new THREE.ConeGeometry(lerp(1.25, 0.45, t), h * 0.42, 9, 2);
      xf(g, [0, h * 0.35 + t * h * 0.55, 0], [0, R() * 3, 0]);
      const gg = faceted(g);
      const a = C('#2d5a3a'), b = C('#4f7f4d'), sn = C('#f2f6fa');
      paint(gg, (x, y, z, o, nx, ny) => {
        o.copy(a).lerp(b, fbm(x * 3, y * 3, z * 3, 2, s) * 0.8);
        if (ny > 0.4 && fbm(x * 2.5 + 3, y * 2.5, z * 2.5, 2, s + 5) > 0.66) o.lerp(sn, 0.7);
      });
      parts.push(gg);
    }
    return merge(parts);
  },
  bamboo(s) {
    const R = rng(s);
    const parts = [];
    const n = 7 + R.int(0, 4);
    for (let k = 0; k < n; k++) {
      const a = R() * 6.28, d = R() * 0.45, h = R.range(2.6, 4.2);
      const lean = [R.range(-0.08, 0.08), 0, R.range(-0.08, 0.08)];
      const g = cyl(0.035, 0.045, h, null, 7);
      const c1 = C('#7ea33b'), c2 = C('#4e6e25');
      paint(g, (x, y, z, o) => o.copy(c1).lerp(c2, (y % 0.45) < 0.04 ? 0.9 : y / h * 0.3));
      xf(g, [Math.cos(a) * d, 0, Math.sin(a) * d], lean);
      parts.push(g);
      for (let m = 0; m < 3; m++) {
        const l = ellipsoid(0.32, 0.04, 0.09, 8, 4);
        const yy = h * R.range(0.55, 1.0), ang = R() * 6.28;
        xf(l, [Math.cos(a) * d + lean[2] * yy + Math.cos(ang) * 0.28, yy, Math.sin(a) * d - lean[0] * yy + Math.sin(ang) * 0.28], [0, -ang, -0.4]);
        tint(l, R() < 0.5 ? '#6f9a33' : '#8bb848');
        parts.push(l);
      }
    }
    return merge(parts);
  },
  fern(s) {
    const R = rng(s);
    const parts = [];
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * 6.28 + R() * 0.3;
      const l = ellipsoid(0.09, 0.02, 0.45, 8, 6);
      xf(l, [0, 0, 0.35], [0, 0, 0]);
      xf(l, [0, 0.12, 0], [-0.55 - R() * 0.3, a, 0]);
      parts.push(tintN(l, R() < 0.5 ? '#3f7a34' : '#58913f', 0.1, 4, s + k));
    }
    return merge(parts);
  },
  icerock(s) {
    const g = faceted(lump(0.75, 1, 0.35, 1.2, s, 0.85));
    const a = C('#dbeefa'), b = C('#8fbfdc');
    paint(g, (x, y, z, o, nx, ny) => o.copy(b).lerp(a, ny * 0.5 + 0.5));
    xf(g, [0, 0.35, 0], [0, s, 0], [1.2, 1.1, 1]);
    return g;
  },
  reeds(s) {
    const R = rng(s);
    const parts = [];
    for (let k = 0; k < 14; k++) {
      const a = R() * 6.28, d = R() * 0.35, h = R.range(0.9, 1.6);
      const g = cyl(0.004, 0.022, h, '#6f8a3a', 5);
      const tilt = [R.range(-0.15, 0.15), 0, R.range(-0.15, 0.15)];
      xf(g, [Math.cos(a) * d, 0, Math.sin(a) * d], tilt);
      parts.push(g);
      if (R() < 0.35) {
        const c = ellipsoid(0.03, 0.11, 0.03, 6, 5);
        tint(c, '#6a4127');
        xf(c, [Math.cos(a) * d + tilt[2] * h * 0.85, h * 0.85, Math.sin(a) * d - tilt[0] * h * 0.85]);
        parts.push(c);
      }
    }
    return merge(parts);
  },
  palm(s) {
    const R = rng(s);
    const lean = R.range(0.3, 0.7);
    const top = new V3(lean, 3.6, 0.1);
    const tr = tube([new V3(0, -0.1, 0), new V3(lean * 0.2, 1.2, 0), new V3(lean * 0.6, 2.5, 0.05), top], (t) => lerp(0.17, 0.12, t), 22, 9);
    const c1 = C('#8a6a48'), c2 = C('#5f4630');
    paint(tr, (x, y, z, o) => o.copy(c1).lerp(c2, (y * 5) % 1 < 0.25 ? 0.7 : 0));
    const parts = [tr];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * 6.28 + R() * 0.3;
      const pts = [];
      for (let i = 0; i <= 4; i++) {
        const t = i / 4;
        pts.push(new V3(top.x + Math.cos(a) * t * 1.7, top.y + 0.1 + Math.sin(t * 2.2) * 0.45 - t * t * 0.9, top.z + Math.sin(a) * t * 1.7));
      }
      const f = tube(pts, (t) => Math.sin(Math.PI * Math.min(1, t * 1.1)) * 0.2 + 0.01, 12, 4);
      const pos = f.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const cy = top.y;
        pos.setY(i, cy + (y - cy) * 1.0);
      }
      xf(f, [0, 0, 0], [0, 0, 0], [1, 1, 1]);
      parts.push(leafy(f, '#3f7a2e', '#7bb04a', s + k, 4));
    }
    for (let k = 0; k < 3; k++) parts.push(xf(sph(0.1, '#6a4a22', 8, 6), [top.x + Math.cos(k * 2) * 0.13, top.y - 0.12, top.z + Math.sin(k * 2) * 0.13]));
    return merge(parts);
  },
  eucalyptus(s) {
    const R = rng(s);
    const tr = tube([new V3(0, -0.1, 0), new V3(0.2, 1.6, 0), new V3(-0.1, 3.0, 0.1), new V3(0.1, 3.8, 0)], (t) => lerp(0.16, 0.07, t), 16, 8);
    const c1 = C('#d8d2c4'), c2 = C('#a08a70');
    paint(tr, (x, y, z, o) => o.copy(c1).lerp(c2, smooth(0.45, 0.7, fbm(x * 6, y * 2, z * 6, 2, s))));
    const parts = [tr];
    for (let k = 0; k < 5; k++) {
      const a = R() * 6.28, d = R.range(0.3, 0.9);
      const l = lump(R.range(0.5, 0.8), 2, 0.35, 1.6, s + k);
      xf(l, [Math.cos(a) * d, R.range(3.1, 4.1), Math.sin(a) * d], [0, 0, 0], [1, 0.7, 1]);
      parts.push(leafy(l, '#6c7f4c', '#a9b882', s + k));
    }
    return merge(parts);
  },
  spinifex(s) {
    const R = rng(s);
    const parts = [];
    for (let k = 0; k < 26; k++) {
      const a = R() * 6.28, el = R.range(0.15, 1.2);
      const g = cyl(0.002, 0.018, R.range(0.45, 0.7), null, 4);
      xf(g, [0, 0, 0], [Math.cos(a) * el, 0, Math.sin(a) * el]);
      parts.push(tint(g, R() < 0.5 ? '#b9b25a' : '#93984a'));
    }
    return merge(parts);
  },
  tallgrass(s) {
    const R = rng(s);
    const parts = [];
    for (let k = 0; k < 22; k++) {
      const a = R() * 6.28, d = R() * 0.3, h = R.range(0.6, 1.2);
      const g = cyl(0.003, 0.02, h, null, 4);
      xf(g, [Math.cos(a) * d, 0, Math.sin(a) * d], [R.range(-0.3, 0.3), 0, R.range(-0.3, 0.3)]);
      const c1 = C('#c7b260'), c2 = C('#8f8a3e');
      paint(g, (x, y, z, o) => o.copy(c2).lerp(c1, y / h));
      parts.push(g);
    }
    return merge(parts);
  },
  rock(s) {
    const R = rng(s);
    const g = faceted(lump(0.7, 1, 0.38, 1.1, s, 0.75));
    const a = C('#8d8a84'), b = C('#6c6a66'), m = C('#6f8a4a');
    paint(g, (x, y, z, o, nx, ny) => { o.copy(b).lerp(a, fbm(x * 3, y * 3, z * 3, 2, s)); if (ny > 0.6 && fbm(x * 5, y * 5, z * 5, 2, s + 3) > 0.5) o.lerp(m, 0.5); });
    xf(g, [0, 0.22, 0], [0, R() * 6, 0], [R.range(1, 1.5), 1, R.range(0.9, 1.3)]);
    return g;
  },
  bush(s) {
    const R = rng(s);
    const parts = [];
    for (let k = 0; k < 3; k++) {
      const l = lump(R.range(0.35, 0.55), 2, 0.3, 2, s + k);
      xf(l, [R.range(-0.3, 0.3), 0.35, R.range(-0.3, 0.3)]);
      parts.push(leafy(l, '#3e6a2e', '#6e9a45', s + k, 3));
    }
    return merge(parts);
  },
  flowers(s) {
    const R = rng(s);
    const base = lump(0.5, 1, 0.2, 2, s, 0.35);
    xf(base, [0, 0.08, 0]);
    const parts = [leafy(base, '#3e6b30', '#5b8c3e', s)];
    const cols = ['#f05a7e', '#ffd23f', '#ffffff', '#b56cf0', '#ff8c42'];
    const ccol = R.pick(cols);
    for (let k = 0; k < 18; k++) {
      const a = R() * 6.28, d = Math.sqrt(R()) * 0.42;
      parts.push(xf(sph(0.055, R() < 0.7 ? ccol : R.pick(cols), 6, 4), [Math.cos(a) * d, 0.2 + R() * 0.06, Math.sin(a) * d]));
    }
    return merge(parts);
  },
};

const folCache = new Map();
export function foliageGeo(type, variant) {
  const key = type + ':' + variant;
  let g = folCache.get(key);
  if (!g) { g = FOL[type](variant * 101 + 7); folCache.set(key, g); }
  return g;
}
export function buildFoliage(type, variant = 0) {
  const m = mesh(foliageGeo(type, variant % 3));
  return m;
}

// ---------- 建筑 ----------
function stripes(g, a, b, freq, axis = 'x') {
  const ca = C(a), cb = C(b);
  return paint(g, (x, y, z, o) => o.copy(Math.sin((axis === 'x' ? x : z) * freq) > 0 ? ca : cb));
}
function awning(w, d, a, b) {
  const g = box(w, 0.06, d, null, false);
  stripes(g, a, b, 14);
  xf(g, [0, 0, 0], [0.35, 0, 0]);
  return g;
}
function kiosk(wall, awA, awB, roof) {
  const parts = [
    box(1.7, 0.12, 1.3, '#8a8378'),
    xf(box(1.6, 1.9, 1.15, wall), [0, 0.1, -0.05]),
    xf(box(1.66, 0.12, 0.3, '#7a5534'), [0, 1.0, 0.6]),
    xf(box(1.3, 0.75, 0.05, '#2b2b2b'), [0, 1.15, 0.53]),
    xf(box(1.85, 0.14, 1.45, roof), [0, 2.0, -0.05]),
    xf(awning(1.8, 0.7, awA, awB), [0, 1.95, 0.75]),
  ];
  return parts;
}

const BLD = {
  burger() {
    const parts = kiosk('#f6ead2', '#e84a3c', '#ffffff', '#c0392b');
    const y = 2.15;
    parts.push(xf(ellipsoid(0.62, 0.3, 0.62, 18, 10), [0, y + 0.45, 0]));
    tint(parts[parts.length - 1], '#e0a04a');
    parts.push(xf(cyl(0.64, 0.64, 0.12, '#5a3420', 18), [0, y + 0.25, 0]));
    parts.push(xf(cyl(0.68, 0.66, 0.05, '#5aa83c', 18), [0, y + 0.37, 0]));
    parts.push(xf(box(1.1, 0.04, 1.1, '#ffd23f'), [0, y + 0.33, 0], [0, 0.6, 0]));
    parts.push(xf(cyl(0.62, 0.55, 0.18, '#e0a04a', 18), [0, y + 0.07, 0]));
    for (let k = 0; k < 10; k++) { const a = k * 2.4, r = 0.2 + (k % 3) * 0.13; parts.push(xf(ellipsoid(0.04, 0.02, 0.025, 6, 4), [Math.cos(a) * r, y + 0.72 - r * 0.25, Math.sin(a) * r])); tint(parts[parts.length - 1], '#fff3d6'); }
    return { geo: merge(parts) };
  },
  drinks() {
    const parts = kiosk('#e9f2f8', '#2e86de', '#ffffff', '#1f5f9e');
    const y = 2.1;
    const cup = cyl(0.42, 0.3, 1.0, null, 18);
    stripes(cup, '#e74c3c', '#ffffff', 10, 'z');
    parts.push(xf(cup, [0, y, 0]));
    parts.push(xf(cyl(0.45, 0.45, 0.08, '#ffffff', 18), [0, y + 1.0, 0]));
    parts.push(xf(cyl(0.035, 0.035, 0.7, '#ffd23f', 8), [0.1, y + 1.0, 0], [0, 0, -0.3]));
    return { geo: merge(parts) };
  },
  icecream() {
    const parts = [
      box(1.5, 0.12, 0.9, '#8a8378'),
      xf(box(1.4, 0.9, 0.8, '#fbe3ec'), [0, 0.35, 0]),
      xf(box(1.42, 0.08, 0.82, '#f08bb4'), [0, 1.25, 0]),
    ];
    for (const x of [-0.5, 0.5]) parts.push(xf(cyl(0.2, 0.2, 0.08, '#333', 14), [x, 0.2, 0.45], [Math.PI / 2, 0, 0]));
    parts.push(xf(cyl(0.03, 0.03, 1.6, '#ddd', 6), [0.5, 1.3, -0.1]));
    const um = new THREE.ConeGeometry(1.0, 0.45, 12, 1);
    hard(um);
    stripes(um, '#f06292', '#ffffff', 6);
    parts.push(xf(um, [0.5, 3.1, -0.1]));
    const cone = new THREE.ConeGeometry(0.22, 0.6, 12);
    hard(cone);
    tint(cone, '#d9a066');
    parts.push(xf(cone, [-0.35, 1.65, 0], [Math.PI, 0, 0]));
    parts.push(xf(sph(0.24, '#ff9ec7', 14, 10), [-0.35, 2.0, 0]));
    parts.push(xf(sph(0.2, '#fff3d6', 14, 10), [-0.35, 2.3, 0]));
    return { geo: merge(parts) };
  },
  gift() {
    const parts = [
      box(1.9, 0.12, 1.7, '#8a8378'),
      xf(box(1.7, 1.7, 1.4, '#f3e1c3'), [0, 0.1, -0.1]),
      xf(box(0.55, 1.1, 0.05, '#7a4a2a'), [0, 0.12, 0.61]),
      xf(box(0.45, 0.45, 0.05, '#9fd3e6'), [-0.55, 0.85, 0.61]),
      xf(box(0.45, 0.45, 0.05, '#9fd3e6'), [0.55, 0.85, 0.61]),
    ];
    const roof = new THREE.CylinderGeometry(1.15, 1.15, 1.95, 3);
    hard(roof);
    tint(roof, '#8e44ad');
    xf(roof, [0, 2.15, -0.1], [-Math.PI / 2, 0, Math.PI / 2], [1, 1, 0.55]);
    parts.push(roof);
    parts.push(xf(box(0.6, 0.6, 0.6, '#e74c3c'), [0, 2.75, -0.1], [0, 0.4, 0]));
    parts.push(xf(box(0.64, 0.62, 0.12, '#ffd23f'), [0, 2.74, -0.1], [0, 0.4, 0]));
    parts.push(xf(box(0.12, 0.62, 0.64, '#ffd23f'), [0, 2.74, -0.1], [0, 0.4, 0]));
    return { geo: merge(parts) };
  },
  restroom() {
    const parts = [
      box(1.9, 0.12, 1.8, '#8a8378'),
      xf(box(1.8, 2.1, 1.6, '#dfe6ea'), [0, 0.1, -0.1]),
      xf(box(1.95, 0.18, 1.75, '#5d7f99'), [0, 2.2, -0.1]),
      xf(box(0.5, 1.3, 0.05, '#4a6f8c'), [-0.45, 0.12, 0.71]),
      xf(box(0.5, 1.3, 0.05, '#b5506e'), [0.45, 0.12, 0.71]),
    ];
    return { geo: merge(parts), sign: { text: 'WC', y: 1.8, z: 0.73, w: 1.2, h: 0.4, bg: '#2e86de' } };
  },
  bench() {
    const parts = [];
    for (const x of [-0.6, 0.6]) {
      parts.push(xf(box(0.06, 0.45, 0.45, '#3b3b3b'), [x, 0, 0]));
      parts.push(xf(box(0.06, 0.5, 0.06, '#3b3b3b'), [x, 0.45, -0.2]));
    }
    for (let k = 0; k < 3; k++) parts.push(xf(box(1.5, 0.05, 0.12, '#9b6a3e'), [0, 0.45, -0.15 + k * 0.15]));
    for (let k = 0; k < 2; k++) parts.push(xf(box(1.5, 0.1, 0.04, '#9b6a3e'), [0, 0.65 + k * 0.17, -0.23], [-0.15, 0, 0]));
    return { geo: merge(parts) };
  },
  bin() {
    const parts = [cyl(0.25, 0.22, 0.75, '#2e7d4f', 14), xf(cyl(0.28, 0.28, 0.08, '#24653f', 14), [0, 0.75, 0]), xf(cyl(0.12, 0.12, 0.05, '#1b1b1b', 10), [0, 0.83, 0])];
    return { geo: merge(parts) };
  },
  lamp() {
    const parts = [cyl(0.12, 0.16, 0.25, '#2b2f33', 10), xf(cyl(0.05, 0.06, 3.0, '#2b2f33', 8), [0, 0.2, 0]), xf(cyl(0.22, 0.12, 0.12, '#2b2f33', 10), [0, 3.45, 0]), xf(cyl(0.02, 0.22, 0.2, '#2b2f33', 10), [0, 3.57, 0])];
    const bulb = new THREE.Mesh(xf(sph(0.16, null, 12, 8), [0, 3.3, 0]), matLampOn);
    return { geo: merge(parts), extra: [bulb], light: [0, 3.3, 0] };
  },
  edu() {
    const parts = [xf(box(0.08, 1.3, 0.08, '#6b4b32'), [-0.55, 0, 0]), xf(box(0.08, 1.3, 0.08, '#6b4b32'), [0.55, 0, 0]), xf(box(1.3, 0.85, 0.06, '#7a5534'), [0, 0.75, 0], [-0.15, 0, 0]), xf(box(1.4, 0.08, 0.2, '#5a3a22'), [0, 1.62, -0.02])];
    return { geo: merge(parts), sign: { text: '🐾 科普', y: 1.17, z: 0.06, w: 1.15, h: 0.7, bg: '#2f5d3a', rx: -0.15, font: 'bold 120px sans-serif', ch: 256 } };
  },
  fountain() {
    const parts = [cyl(0.95, 0.95, 0.4, '#b9b3a6', 24), xf(cyl(0.85, 0.85, 0.02, '#8a857a', 24), [0, 0.38, 0]), xf(cyl(0.12, 0.18, 1.1, '#c9c3b6', 12), [0, 0.3, 0]), xf(cyl(0.45, 0.2, 0.18, '#c9c3b6', 16), [0, 1.3, 0]), xf(cyl(0.06, 0.08, 0.4, '#c9c3b6', 8), [0, 1.45, 0])];
    const wmat = new THREE.MeshStandardMaterial({ color: 0x5fb3d6, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.8 });
    const w1 = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.03, 24), wmat);
    w1.position.y = 0.35;
    const w2 = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.03, 16), wmat);
    w2.position.y = 1.47;
    return { geo: merge(parts), extra: [w1, w2], fountain: true };
  },
  feeder() {
    const parts = [xf(box(1.3, 0.35, 0.6, '#7a5534'), [0, 0.15, 0]), xf(box(0.08, 0.35, 0.08, '#5a3a22'), [-0.6, 0, -0.25]), xf(box(0.08, 0.35, 0.08, '#5a3a22'), [0.6, 0, 0.25]), xf(box(0.08, 0.35, 0.08, '#5a3a22'), [-0.6, 0, 0.25]), xf(box(0.08, 0.35, 0.08, '#5a3a22'), [0.6, 0, -0.25])];
    const food = lump(1, 1, 0.3, 3, 4, 1);
    xf(food, [0, 0, 0], [0, 0, 0], [0.58, 0.16, 0.24]);
    tintN(food, '#d9b44a', 0.25, 9, 2);
    const fm = mesh(food);
    fm.position.y = 0.5;
    return { geo: merge(parts), extra: [fm], level: fm };
  },
  trough() {
    const parts = [box(1.2, 0.4, 0.6, '#9a958c'), xf(box(1.0, 0.02, 0.4, '#6d6962'), [0, 0.12, 0])];
    const wm = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.02, 0.4), new THREE.MeshStandardMaterial({ color: 0x3f8fb0, roughness: 0.05, transparent: true, opacity: 0.85 }));
    wm.position.y = 0.36;
    return { geo: merge(parts), extra: [wm], level: wm, levelMin: 0.14, levelMax: 0.36 };
  },
  shelter() {
    const parts = [
      xf(box(1.9, 1.4, 0.12, '#8a6340'), [0, 0, -0.85]),
      xf(box(0.12, 1.4, 1.8, '#8a6340'), [-0.9, 0, 0]),
      xf(box(0.12, 1.4, 1.8, '#8a6340'), [0.9, 0, 0]),
      xf(box(0.5, 1.4, 0.12, '#8a6340'), [-0.7, 0, 0.85]),
      xf(box(0.5, 1.4, 0.12, '#8a6340'), [0.7, 0, 0.85]),
      xf(box(1.9, 0.3, 0.12, '#8a6340'), [0, 1.1, 0.85]),
      box(1.8, 0.05, 1.7, '#c9a86a'),
    ];
    const roof = new THREE.CylinderGeometry(1.35, 1.35, 2.3, 3);
    hard(roof);
    paint(roof, (x, y, z, o) => o.set(Math.sin(y * 30 + x * 3) > 0.6 ? '#a3824a' : '#c4a35e'));
    xf(roof, [0, 1.85, 0], [-Math.PI / 2, 0, Math.PI / 2], [1, 1, 0.5]);
    parts.push(roof);
    return { geo: merge(parts) };
  },
  toy() {
    const g = sph(0.38, null, 20, 14);
    const a = C('#e74c3c'), b = C('#ffffff'), c = C('#2e86de');
    paint(g, (x, y, z, o) => { const ang = Math.atan2(z, x); const k = Math.floor((ang + Math.PI) / (Math.PI / 3)); o.copy(k % 3 === 0 ? a : k % 3 === 1 ? b : c); });
    xf(g, [0, 0.38, 0]);
    return { geo: g, ball: true };
  },
  log() {
    const parts = [
      xf(cyl(0.1, 0.12, 1.8, null, 9), [-0.7, 0, 0]),
      xf(cyl(0.1, 0.12, 1.8, null, 9), [0.7, 0, 0]),
      xf(cyl(0.09, 0.09, 1.6, null, 9, false), [0, 1.5, 0], [0, 0, Math.PI / 2]),
      xf(cyl(0.09, 0.09, 1.6, null, 9, false), [0, 0.9, 0], [0, 0, Math.PI / 2]),
      xf(cyl(0.18, 0.2, 1.6, null, 10, false), [0, 0.18, 0.55], [0, 0.3, Math.PI / 2]),
    ];
    for (const p of parts) bark(p, '#7a5a3c', 3);
    return { geo: merge(parts) };
  },
};

const bldCache = new Map();
export function buildBuilding(type) {
  let def = bldCache.get(type);
  if (!def) { def = BLD[type](); bldCache.set(type, def); }
  const g = new THREE.Group();
  g.add(mesh(def.geo));
  const out = { group: g };
  if (def.extra) {
    // 需要独立动画的部件每次新建（共享几何）
    for (const e of def.extra) {
      const c = e.clone();
      g.add(c);
      if (e === def.level) out.level = c;
    }
  }
  if (def.sign) {
    const s = def.sign;
    const tex = textTexture(s.text, { w: 256, h: s.ch || 96, bg: s.bg, border: null, font: s.font || 'bold 64px sans-serif' });
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
    pm.position.set(0, s.y, s.z);
    if (s.rx) pm.rotation.x = s.rx;
    g.add(pm);
  }
  if (def.light) out.light = def.light;
  if (def.ball) out.ball = g.children[0];
  if (def.fountain) out.fountain = true;
  out.levelMin = def.levelMin; out.levelMax = def.levelMax;
  g.traverse((o) => { o.userData.pickRoot = g; });
  return out;
}

// ---------- 围栏 ----------
// edges: [{x1,z1,x2,z2, gate}] 世界坐标中的围栏段
export function buildFence(edges, style = 'wood') {
  const parts = [];
  const posts = new Set();
  const postGeo = (x, z, h, r, colr) => { const g = cyl(r * 0.85, r, h, colr, 8); xf(g, [x, 0, z]); return g; };
  for (const e of edges) {
    const len = Math.hypot(e.x2 - e.x1, e.z2 - e.z1);
    const ang = Math.atan2(e.z2 - e.z1, e.x2 - e.x1);
    const mx = (e.x1 + e.x2) / 2, mz = (e.z1 + e.z2) / 2;
    for (const [x, z] of [[e.x1, e.z1], [e.x2, e.z2]]) {
      const k = x.toFixed(2) + ',' + z.toFixed(2);
      if (!posts.has(k)) { posts.add(k); parts.push(postGeo(x, z, 1.55, 0.09, '#6e4f33')); }
    }
    if (e.gate) {
      parts.push(xf(postGeo(0, 0, 2.4, 0.11, '#5a3e27'), [e.x1 + (e.x2 - e.x1) * 0.08, 0, e.z1 + (e.z2 - e.z1) * 0.08]));
      parts.push(xf(postGeo(0, 0, 2.4, 0.11, '#5a3e27'), [e.x1 + (e.x2 - e.x1) * 0.92, 0, e.z1 + (e.z2 - e.z1) * 0.92]));
      const top = box(len * 0.95, 0.22, 0.16, '#5a3e27', false);
      xf(top, [mx, 2.3, mz], [0, -ang, 0]);
      parts.push(top);
      for (const sgn of [-1, 1]) {
        const door = box(len * 0.4, 1.2, 0.06, null, false);
        paint(door, (x, y, z, o) => o.set(Math.sin(x * 40) > 0.7 ? '#4a321f' : '#7d5a3a'));
        xf(door, [len * 0.21 * sgn, 0.75, 0]);
        xf(door, [mx, 0, mz], [0, -ang, 0]);
        parts.push(door);
      }
      continue;
    }
    for (const y of [0.45, 0.95, 1.4]) {
      const r = box(len, 0.1, 0.08, null, false);
      tintN(r, '#8a6643', 0.15, 6, Math.floor(mx * 7 + mz));
      xf(r, [mx, y, mz], [0, -ang, 0]);
      parts.push(r);
    }
    // 中间立柱
    parts.push(postGeo(mx, mz, 1.45, 0.06, '#6e4f33'));
  }
  if (!parts.length) return null;
  const m = mesh(merge(parts));
  return m;
}

// ---------- 小物件 ----------
let litterGeos = null;
export function litterGeo(i) {
  if (!litterGeos) {
    litterGeos = [
      tint(xf(lump(0.08, 0, 0.4, 6, 1), [0, 0.06, 0]), '#f4f4f0'),
      tint(xf(cyl(0.05, 0.05, 0.14, null, 8, false), [0, 0.05, 0], [Math.PI / 2, 0, 0.4]), '#e74c3c'),
      tint(xf(box(0.16, 0.02, 0.12, null), [0, 0.03, 0], [0, 0.6, 0]), '#d9a066'),
    ];
  }
  return litterGeos[i % 3];
}
let poopGeo = null;
export function getPoopGeo() {
  if (!poopGeo) {
    const parts = [];
    for (let k = 0; k < 3; k++) parts.push(xf(lump(0.09, 1, 0.3, 5, k), [k * 0.07 - 0.07, 0.05, (k % 2) * 0.06]));
    poopGeo = tint(merge(parts), '#5a3b1e');
  }
  return poopGeo;
}

// ---------- 入口大门 ----------
export function buildEntrance() {
  const g = new THREE.Group();
  const parts = [];
  for (const x of [-4.2, 4.2]) {
    parts.push(xf(box(1.4, 5.2, 1.4, null), [x, 0, 0]));
    paint(parts[parts.length - 1], (px, py, pz, o) => { const v = 0.85 + fbm(px * 3, py * 3, pz * 3, 2, 1) * 0.3; o.setRGB(0.55 * v, 0.5 * v, 0.43 * v); });
    parts.push(xf(box(1.7, 0.4, 1.7, '#6b5a45'), [x, 5.2, 0]));
    parts.push(xf(lump(0.9, 2, 0.3, 1.5, x > 0 ? 1 : 2), [x, 6.0, 0]));
    leafy(parts[parts.length - 1], '#3d6b2a', '#79a443', 3);
  }
  const beam = box(9.8, 0.9, 0.9, '#7a5534', false);
  xf(beam, [0, 4.6, 0]);
  parts.push(beam);
  // 售票亭
  for (const x of [-7.5, 7.5]) {
    parts.push(xf(box(2.4, 2.3, 2.0, '#f3e1c3'), [x, 0, 0]));
    parts.push(xf(box(2.0, 0.8, 0.05, '#9fd3e6'), [x, 1.1, 1.01]));
    const roof = new THREE.CylinderGeometry(1.6, 1.6, 2.8, 3);
    hard(roof);
    tint(roof, '#2f5d3a');
    xf(roof, [x, 2.85, 0], [-Math.PI / 2, 0, Math.PI / 2], [1, 1, 0.5]);
    parts.push(roof);
  }
  // 低矮围墙
  for (const sgn of [-1, 1]) parts.push(xf(box(3, 1.1, 0.6, '#8b8170'), [sgn * 10.3, 0, 0]));
  g.add(mesh(merge(parts)));
  const tex = textTexture([{ t: '野趣动物园', font: 'bold 92px "PingFang SC","Microsoft YaHei",sans-serif' }], { w: 1024, h: 160, bg: '#2f5d3a', fg: '#fff3d0', border: '#e9c46a' });
  for (const z of [0.47, -0.47]) {
    const sm = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 1.3), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
    sm.position.set(0, 5.05, z);
    if (z < 0) sm.rotation.y = Math.PI;
    g.add(sm);
  }
  // 彩旗
  const flagCols = ['#e74c3c', '#f1c40f', '#2ecc71', '#3498db', '#9b59b6'];
  const flags = [];
  for (let k = 0; k < 2; k++) {
    const x = k ? 4.2 : -4.2;
    const pole = mesh(xf(cyl(0.04, 0.04, 2.5, '#ddd', 6), [x, 6.4, 0]));
    g.add(pole);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.6, 8, 1), new THREE.MeshStandardMaterial({ color: flagCols[k * 2], side: THREE.DoubleSide, roughness: 0.7 }));
    fl.position.set(x + 0.56, 8.55, 0);
    g.add(fl);
    flags.push(fl);
  }
  g.userData.flags = flags;
  return g;
}

export { BLD };
