// 几何与程序化工具：噪声、随机数、平滑形体、渐细肢体、管道、顶点着色
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const V3 = THREE.Vector3;

// ---------- 随机与噪声 ----------
export function hash(ix, iy, iz, seed = 0) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(iz | 0, 1274126177) ^ Math.imul(seed | 0, 1911520717);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function rng(seed) {
  let a = (seed >>> 0) || 1;
  const f = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (lo, hi) => lo + f() * (hi - lo);
  f.int = (lo, hi) => Math.floor(lo + f() * (hi - lo + 1));
  f.pick = (arr) => arr[Math.floor(f() * arr.length)];
  return f;
}

const fade = (t) => t * t * (3 - 2 * t);
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export function smooth(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function vnoise(x, y, z, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = fade(x - ix), fy = fade(y - iy), fz = fade(z - iz);
  const h = (a, b, c) => hash(ix + a, iy + b, iz + c, seed);
  const x00 = lerp(h(0, 0, 0), h(1, 0, 0), fx), x10 = lerp(h(0, 1, 0), h(1, 1, 0), fx);
  const x01 = lerp(h(0, 0, 1), h(1, 0, 1), fx), x11 = lerp(h(0, 1, 1), h(1, 1, 1), fx);
  return lerp(lerp(x00, x10, fy), lerp(x01, x11, fy), fz);
}

export function fbm(x, y, z, oct = 3, seed = 0) {
  let a = 0.5, f = 1, s = 0, n = 0;
  for (let o = 0; o < oct; o++) {
    s += a * vnoise(x * f, y * f, z * f, seed + o * 17);
    n += a; a *= 0.5; f *= 2.03;
  }
  return s / n;
}

// 可平铺的二维噪声（用于贴图）
export function pnoise2(x, y, P, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = fade(x - ix), fy = fade(y - iy);
  const m = (v) => ((v % P) + P) % P;
  const h = (a, b) => hash(m(ix + a), m(iy + b), 0, seed);
  return lerp(lerp(h(0, 0), h(1, 0), fx), lerp(h(0, 1), h(1, 1), fx), fy);
}

// Worley 细胞噪声：返回 [f1, f2, 细胞随机值]
export function worley(x, y, z, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let f1 = 9, f2 = 9, id = 0;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
    const cx = ix + a, cy = iy + b, cz = iz + c;
    const px = cx + hash(cx, cy, cz, seed), py = cy + hash(cx, cy, cz, seed + 1), pz = cz + hash(cx, cy, cz, seed + 2);
    const d = Math.hypot(px - x, py - y, pz - z);
    if (d < f1) { f2 = f1; f1 = d; id = hash(cx, cy, cz, seed + 3); } else if (d < f2) f2 = d;
  }
  return [f1, f2, id];
}

// ---------- 几何整理 ----------
// 平滑物体：去掉 UV，焊接顶点后重算法线
export function finalize(g) {
  if (g.attributes.uv) g.deleteAttribute('uv');
  if (g.attributes.uv1) g.deleteAttribute('uv1');
  if (g.attributes.normal) g.deleteAttribute('normal');
  g = mergeVertices(g, 1e-4);
  g.computeVertexNormals();
  return g;
}
// 硬表面物体：保留原法线
export function hard(g) {
  if (g.attributes.uv) g.deleteAttribute('uv');
  if (g.attributes.uv1) g.deleteAttribute('uv1');
  return g;
}
// 低多边形风格：每个面独立法线
export function faceted(g) {
  g = finalize(g).toNonIndexed();
  g.computeVertexNormals();
  return g;
}

export function merge(list) {
  const anyNon = list.some((g) => !g.index);
  const arr = anyNon ? list.map((g) => (g.index ? g.toNonIndexed() : g)) : list;
  const out = mergeGeometries(arr, false);
  for (const g of list) g.dispose();
  return out;
}

const _c = new THREE.Color();
export function paint(g, fn) {
  const p = g.attributes.position, n = g.attributes.normal;
  const arr = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    _c.setRGB(1, 1, 1);
    fn(p.getX(i), p.getY(i), p.getZ(i), _c, n ? n.getX(i) : 0, n ? n.getY(i) : 0, n ? n.getZ(i) : 0);
    arr[i * 3] = _c.r; arr[i * 3 + 1] = _c.g; arr[i * 3 + 2] = _c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}
export function tint(g, color) {
  const c = color instanceof THREE.Color ? color : new THREE.Color(color);
  return paint(g, (x, y, z, o) => o.copy(c));
}
// 带少量噪声变化的纯色
export function tintN(g, color, amt = 0.08, sc = 3, seed = 0) {
  const c = new THREE.Color(color);
  return paint(g, (x, y, z, o) => {
    const v = 1 + (fbm(x * sc, y * sc, z * sc, 2, seed) - 0.5) * 2 * amt;
    o.setRGB(c.r * v, c.g * v, c.b * v);
  });
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new V3(), _s = new V3();
export function xf(g, p = [0, 0, 0], r = [0, 0, 0], s = 1) {
  _e.set(r[0], r[1], r[2]);
  _q.setFromEuler(_e);
  _p.set(p[0], p[1], p[2]);
  if (typeof s === 'number') _s.set(s, s, s); else _s.set(s[0], s[1], s[2]);
  _m.compose(_p, _q, _s);
  g.applyMatrix4(_m);
  return g;
}

// ---------- 形体 ----------
export function ellipsoid(rx, ry, rz, ws = 20, hs = 14) {
  const g = new THREE.SphereGeometry(1, ws, hs);
  g.scale(rx, ry, rz);
  return finalize(g);
}

/**
 * 沿 Z 轴的有机形体（躯干、头部）。
 * t ∈ [-1,1] 从尾到头；prof(t) 截面缩放；yOff(t) 竖直偏移；round<1 更圆钝。
 */
export function blob({ len = 1, w = 0.5, h = 0.5, ws = 28, hs = 22, prof = null, yOff = null, xs = null, round = 0.8, noise = 0, nsc = 3, seed = 0 } = {}) {
  const g = new THREE.SphereGeometry(1, ws, hs);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const t = y;
    const rr = Math.hypot(x, z);
    const k = rr > 1e-6 ? Math.pow(rr, round) / rr : 0;
    const pf = prof ? prof(t) : 1;
    let px = x * k * w * pf;
    let py = -z * k * h * pf;
    if (xs) py *= py < 0 ? xs(t) : 1; // 腹部收紧
    let pz = (t * len) / 2;
    if (noise) {
      const n = 1 + (fbm(px * nsc, py * nsc, pz * nsc, 3, seed) - 0.5) * noise;
      px *= n; py *= n;
    }
    if (yOff) py += yOff(t);
    p.setXYZ(i, px, py, pz);
  }
  return finalize(g);
}

// 渐细肢体：顶端在原点（关节），沿 -Y 方向延伸 len
export function limb(r1, r2, len, seg = 10, rings = 4) {
  const pts = [];
  for (let i = 0; i <= rings; i++) {
    const a = -Math.PI / 2 + (i / rings) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(1e-4, Math.cos(a) * r2), -len + Math.sin(a) * r2));
  }
  const mid = Math.max(3, Math.min(14, Math.round(len / 0.045)));
  for (let i = 1; i < mid; i++) {
    const t = i / mid;
    pts.push(new THREE.Vector2(lerp(r2, r1, t), -len + len * t));
  }
  for (let i = 0; i <= rings; i++) {
    const a = (i / rings) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(1e-4, Math.cos(a) * r1), Math.sin(a) * r1));
  }
  pts[0].x = 0; pts[pts.length - 1].x = 0;
  return finalize(new THREE.LatheGeometry(pts, seg));
}

// 渐细管道（尾巴、脖子、鼻子、枝干）
export function tube(points, rf, segs = 20, radial = 10) {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(segs, false);
  const pos = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const P = curve.getPointAt(t), N = frames.normals[i], B = frames.binormals[i];
    const r = typeof rf === 'number' ? rf : rf(t);
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      pos.push(P.x + r * (c * N.x + s * B.x), P.y + r * (c * N.y + s * B.y), P.z + r * (c * N.z + s * B.z));
    }
  }
  const sc = pos.length / 3;
  const P0 = curve.getPointAt(0), P1 = curve.getPointAt(1);
  pos.push(P0.x, P0.y, P0.z, P1.x, P1.y, P1.z);
  for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) {
    const a = i * radial + j, b = i * radial + ((j + 1) % radial), c = (i + 1) * radial + j, d = (i + 1) * radial + ((j + 1) % radial);
    idx.push(a, b, c, b, d, c);
  }
  for (let j = 0; j < radial; j++) {
    idx.push(sc, (j + 1) % radial, j);
    idx.push(sc + 1, segs * radial + j, segs * radial + ((j + 1) % radial));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return finalize(g);
}

// 带噪声的块状（岩石、树冠）
export function lump(r, detail = 2, amt = 0.3, sc = 1.5, seed = 0, sy = 1) {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + (fbm(x * sc + 5, y * sc + 5, z * sc + 5, 3, seed) - 0.5) * 2 * amt;
    p.setXYZ(i, x * n, y * n * sy, z * n);
  }
  return finalize(g);
}

export function box(w, h, d, color, y0 = true) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (y0) g.translate(0, h / 2, 0);
  hard(g);
  return color ? tint(g, color) : g;
}
export function cyl(rt, rb, h, color, seg = 12, y0 = true) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  if (y0) g.translate(0, h / 2, 0);
  hard(g);
  return color ? tint(g, color) : g;
}
export function sph(r, color, ws = 14, hs = 10) {
  const g = finalize(new THREE.SphereGeometry(r, ws, hs));
  return color ? tint(g, color) : g;
}

export function col(hex) { return new THREE.Color(hex); }
