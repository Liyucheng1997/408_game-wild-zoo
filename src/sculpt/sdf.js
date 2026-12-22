// 隐式曲面雕刻：用放样体 / 椭球的平滑并集定义形体，再用 Surface Nets 提取连续网格，
// 同时按各部件的距离自动计算骨骼权重。模型以 x=0 对称，只需描述 x>=0 的一侧。
import * as THREE from 'three';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);

function catmull(a, b, c, d, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
}
const boneMix = (b) => (b == null ? null : Array.isArray(b) ? b : [b, b]);

export class Sculpt {
  constructor() { this.parts = []; this.T = null; }
  /** 之后加入的部件以 c 为中心缩放 k（用于整体放大头部等） */
  about(c, k) { this.T = c ? [c, k] : null; return this; }

  /**
   * 放样体。st：[x, y, z, 侧向半径, 上向半径 | [上, 下], 骨骼]
   * 方向为 +Z 时「上」是 +Y；方向为 -Y（腿）时「上」是 +Z（前方）。
   * k：与前面部件融合的半径；sub：从形体中挖去；sq>2 更方
   */
  loft(name, st, o = {}) {
    if (this.T) {
      const [c, k] = this.T, sr = (r) => (Array.isArray(r) ? r.map((v) => v * k) : r == null ? r : r * k);
      st = st.map((q) => [c[0] + (q[0] - c[0]) * k, c[1] + (q[1] - c[1]) * k, c[2] + (q[2] - c[2]) * k, q[3] * k, sr(q[4]), q[5]]);
    }
    const n = st.length, N = o.div ?? 4, S = [];
    const get = (i) => st[clamp(i, 0, n - 1)];
    const up = (s) => (Array.isArray(s[4]) ? s[4][0] : s[4] ?? s[3]);
    const dn = (s) => (Array.isArray(s[4]) ? s[4][1] : s[4] ?? s[3]);
    for (let i = 0; i < n - 1; i++) {
      const a = get(i - 1), b = get(i), c = get(i + 1), d = get(i + 2);
      const last = i === n - 2 ? N : N - 1;
      for (let j = 0; j <= last; j++) {
        const t = j / N;
        const f = (g) => catmull(g(a), g(b), g(c), g(d), t);
        S.push({
          p: [f((s) => s[0]), f((s) => s[1]), f((s) => s[2])],
          rx: Math.max(0.002, f((s) => s[3])), ru: Math.max(0.002, f(up)), rd: Math.max(0.002, f(dn)),
          b0: boneMix(b[5]), b1: boneMix(c[5]), t,
        });
      }
    }
    const segs = [];
    for (let i = 0; i < S.length - 1; i++) {
      const A = S[i], B = S[i + 1];
      const bx = B.p[0] - A.p[0], by = B.p[1] - A.p[1], bz = B.p[2] - A.p[2];
      const L2 = bx * bx + by * by + bz * bz + 1e-12, L = Math.sqrt(L2);
      const dx = bx / L, dy = by / L, dz = bz / L;
      // 侧向 = X 轴去掉沿轴分量
      let sx = 1 - dx * dx, sy = -dx * dy, sz = -dx * dz;
      let sl = Math.hypot(sx, sy, sz);
      if (sl < 1e-3) { sx = 0; sy = 0; sz = 1; sl = 1; }
      sx /= sl; sy /= sl; sz /= sl;
      const ux = dy * sz - dz * sy, uy = dz * sx - dx * sz, uz = dx * sy - dy * sx;
      const tb = A.t, te = B.t <= A.t ? 1 : B.t;
      segs.push(new Float64Array([A.p[0], A.p[1], A.p[2], bx, by, bz, 1 / L2, dx, dy, dz, sx, sy, sz, ux, uy, uz, A.rx, B.rx, A.ru, B.ru, A.rd, B.rd, tb, te]));
      segs[i].b0 = A.b0; segs[i].b1 = A.b1;
    }
    const box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (const s of S) { const r = Math.max(s.rx, s.ru, s.rd); for (let k = 0; k < 3; k++) { box[k] = Math.min(box[k], s.p[k] - r); box[k + 3] = Math.max(box[k + 3], s.p[k] + r); } }
    this.parts.push({ kind: 0, name, segs, box, k: o.k ?? 0.03, sub: !!o.sub, sq: o.sq ?? 2, wide: o.wide ?? 1, tag: o.tag ?? name, isl: o.isl ?? 0 });
    return this;
  }

  ell(name, c, r, o = {}) {
    if (typeof r === 'number') r = [r, r, r];
    if (this.T) { const [q, k] = this.T; c = c.map((v, i) => q[i] + (v - q[i]) * k); r = r.map((v) => v * k); }
    const rot = o.rot || [0, 0, 0];
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ')).elements;
    const R = Math.max(...r);
    this.parts.push({
      kind: 1, name, c, r, mr: Math.min(...r), m: new Float64Array([m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]]),
      box: [c[0] - R, c[1] - R, c[2] - R, c[0] + R, c[1] + R, c[2] + R], k: o.k ?? 0.03, sub: !!o.sub, sq: o.sq ?? 2, bone: boneMix(o.bone), wide: o.wide ?? 1, tag: o.tag ?? name, isl: o.isl ?? 0,
    });
    return this;
  }
}

const HIT = { b0: null, b1: null, t: 0 };
function evalPart(P, x, y, z) {
  if (P.kind === 1) {
    const c = P.c, m = P.m, r = P.r;
    const dx = x - c[0], dy = y - c[1], dz = z - c[2];
    const a = (dx * m[0] + dy * m[1] + dz * m[2]) / r[0], b = (dx * m[3] + dy * m[4] + dz * m[5]) / r[1], e = (dx * m[6] + dy * m[7] + dz * m[8]) / r[2];
    const k = P.sq === 2 ? Math.sqrt(a * a + b * b + e * e) : Math.pow(Math.pow(Math.abs(a), P.sq) + Math.pow(Math.abs(b), P.sq) + Math.pow(Math.abs(e), P.sq), 1 / P.sq);
    HIT.b0 = HIT.b1 = P.bone; HIT.t = 0;
    const g = Math.sqrt((a / r[0]) ** 2 + (b / r[1]) ** 2 + (e / r[2]) ** 2);
    return g < 1e-6 ? -P.mr : Math.max(-P.mr, k * (k - 1) / g);
  }
  let best = 1e9, bs = null, bh = 0;
  const segs = P.segs, sq = P.sq;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const px = x - s[0], py = y - s[1], pz = z - s[2];
    let h = (px * s[3] + py * s[4] + pz * s[5]) * s[6];
    h = h < 0 ? 0 : h > 1 ? 1 : h;
    const qx = px - s[3] * h, qy = py - s[4] * h, qz = pz - s[5] * h;
    const u = qx * s[10] + qy * s[11] + qz * s[12], v = qx * s[13] + qy * s[14] + qz * s[15], w = qx * s[7] + qy * s[8] + qz * s[9];
    const rx = s[16] + (s[17] - s[16]) * h, rv = v > 0 ? s[18] + (s[19] - s[18]) * h : s[20] + (s[21] - s[20]) * h;
    const r1 = s[18] + (s[19] - s[18]) * h, r2 = s[20] + (s[21] - s[20]) * h, mr = Math.min(rx, r1, r2);
    const a = u / rx, b = v / rv, e = w / mr;
    const k = sq === 2 ? Math.sqrt(a * a + b * b + e * e) : Math.sqrt(Math.pow(Math.pow(Math.abs(a), sq) + Math.pow(Math.abs(b), sq), 2 / sq) + e * e);
    const g = Math.sqrt((a / rx) ** 2 + (b / rv) ** 2 + (e / mr) ** 2);
    const d = g < 1e-6 ? -mr : Math.max(-mr, k * (k - 1) / g);
    if (d < best) { best = d; bs = s; bh = h; }
  }
  HIT.b0 = bs.b0; HIT.b1 = bs.b1; HIT.t = bs[22] + (bs[23] - bs[22]) * bh;
  return best;
}

function evalField(parts, x, y, z) {
  if (x < 0) x = -x;
  let d = 1e3;
  for (let i = 0; i < parts.length; i++) {
    const P = parts[i], e = evalPart(P, x, y, z);
    d = P.sub ? smax(d, -e, P.k) : d > 900 ? e : smin(d, e, P.k);
  }
  return d;
}

// 变密度轴：ranges [[from, to, cell]...]，未覆盖处用 base
function axis(lo, hi, base, ranges = []) {
  const out = [lo];
  let v = lo;
  while (v < hi) {
    let c = base;
    for (const [a, b, s] of ranges) {
      if (v >= a - s && v <= b) c = Math.min(c, s);
      else { const dist = v < a ? a - v : v - b; c = Math.min(c, s + dist * 0.35); }
    }
    v += c; out.push(v);
  }
  return Float64Array.from(out);
}

/** 对一个部件集合（岛）提取网格，返回 { pos, nor, idx, parts } */
function extract(parts, cell, fine) {
  const add = parts.filter((p) => !p.sub);
  const B = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (const p of add) for (let k = 0; k < 3; k++) { B[k] = Math.min(B[k], p.box[k]); B[k + 3] = Math.max(B[k + 3], p.box[k + 3]); }
  const pad = cell * 2.5;
  const xm = B[3] + pad;
  const half = axis(cell * 0.5 * (fine?.xs ?? 1), xm, cell, fine?.x);
  const nxh = half.length, nx = nxh * 2;
  const xs = new Float64Array(nx);
  for (let i = 0; i < nxh; i++) { xs[nxh + i] = half[i]; xs[nxh - 1 - i] = -half[i]; }
  const ys = axis(B[1] - pad, B[4] + pad, cell, fine?.y), zs = axis(B[2] - pad, B[5] + pad, cell, fine?.z);
  const ny = ys.length, nz = zs.length;
  const F = new Float32Array(nxh * ny * nz).fill(1);
  const BS = 4;
  const kmax = Math.max(...parts.map((p) => p.k));
  // 分块：先在块中心估距，远离表面的块整块跳过
  for (let bz = 0; bz < nz; bz += BS) for (let by = 0; by < ny; by += BS) for (let bx = 0; bx < nxh; bx += BS) {
    const ex = Math.min(bx + BS, nxh), ey = Math.min(by + BS, ny), ez = Math.min(bz + BS, nz);
    const x0 = half[bx], x1 = half[ex - 1], y0 = ys[by], y1 = ys[ey - 1], z0 = zs[bz], z1 = zs[ez - 1];
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
    const rad = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + cell * 1.5;
    const m = kmax * 0.6;
    const near = parts.filter((p) => p.box[0] - m < x1 && p.box[3] + m > x0 && p.box[1] - m < y1 && p.box[4] + m > y0 && p.box[2] - m < z1 && p.box[5] + m > z0);
    if (!near.length || near.every((p) => p.sub)) continue;
    const dc = evalField(near, cx, cy, cz);
    if (Math.abs(dc) > rad * 1.7) { if (dc < 0) for (let k = bz; k < ez; k++) for (let j = by; j < ey; j++) for (let i = bx; i < ex; i++) F[(k * ny + j) * nxh + i] = dc; continue; }
    for (let k = bz; k < ez; k++) for (let j = by; j < ey; j++) for (let i = bx; i < ex; i++) F[(k * ny + j) * nxh + i] = evalField(near, half[i], ys[j], zs[k]);
  }
  const at = (i, j, k) => F[(k * ny + j) * nxh + (i >= nxh ? i - nxh : nxh - 1 - i)];
  const vid = new Int32Array(nx * ny * nz).fill(-1);
  const V = [];
  const c = new Float64Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let q = 0; q < 8; q++) { const v = at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2)); c[q] = v; if (v < 0) mask |= 1 << q; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    const edge = (a, b) => {
      const va = c[a], vb = c[b];
      if (va < 0 === vb < 0) return;
      const t = va / (va - vb);
      sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++;
    };
    edge(0, 1); edge(2, 3); edge(4, 5); edge(6, 7); edge(0, 2); edge(1, 3); edge(4, 6); edge(5, 7); edge(0, 4); edge(1, 5); edge(2, 6); edge(3, 7);
    vid[(k * ny + j) * nx + i] = V.length / 3;
    V.push(xs[i] + (xs[i + 1] - xs[i]) * (sx / n), ys[j] + (ys[j + 1] - ys[j]) * (sy / n), zs[k] + (zs[k + 1] - zs[k]) * (sz / n));
  }
  const I = [];
  const id = (i, j, k) => vid[(k * ny + j) * nx + i];
  const quad = (a, b, d, e, flip) => { if (a < 0 || b < 0 || d < 0 || e < 0) return; if (flip) I.push(a, d, b, b, d, e); else I.push(a, b, d, b, e, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = at(i, j, k) < 0;
    if (s !== at(i + 1, j, k) < 0) quad(id(i, j - 1, k - 1), id(i, j, k - 1), id(i, j - 1, k), id(i, j, k), !s);
    if (s !== at(i, j + 1, k) < 0) quad(id(i - 1, j, k - 1), id(i, j, k - 1), id(i - 1, j, k), id(i, j, k), s);
    if (s !== at(i, j, k + 1) < 0) quad(id(i - 1, j - 1, k), id(i, j - 1, k), id(i - 1, j, k), id(i, j, k), !s);
  }
  return { pos: V, idx: I };
}

/**
 * 雕刻 → BufferGeometry（含骨骼权重）
 * bones: 骨骼名数组；paint(p) 写入颜色与材质数据
 */
export function sculptGeometry(sc, bones, { cell = 0.02, fine = null, paint, sigma = 0.35, ao = true, islCell = {}, islFine = {} } = {}) {
  const bid = new Map(bones.map((b, i) => [b, i]));
  const isls = [...new Set(sc.parts.map((p) => p.isl))];
  const P = [], NOR = [], IDX = [], COL = [], DAT = [], AUX = [], SI = [], SW = [];
  const col = new THREE.Color();
  const acc = new Float64Array(bones.length);
  for (const isl of isls) {
    const parts = sc.parts.filter((p) => p.isl === isl);
    const { pos, idx } = extract(parts, islCell[isl] ?? cell, islFine[isl] ?? (isl === 0 ? fine : null));
    const base = P.length / 3;
    const nv = pos.length / 3;
    const adds = parts.filter((p) => !p.sub);
    const kmax = Math.max(...parts.map((p) => p.k));
    const H = cell * 0.25;
    let near = parts;
    const pick = (x, y, z, m) => parts.filter((p) => p.box[0] - m < x && p.box[3] + m > x && p.box[1] - m < y && p.box[4] + m > y && p.box[2] - m < z && p.box[5] + m > z);
    for (let v = 0; v < nv; v++) {
      let x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
      const sgn = x < 0 ? -1 : 1;
      let ax = Math.abs(x);
      near = pick(ax, y, z, kmax + cell * 2);
      let gx = 0, gy = 1, gz = 0;
      for (let it = 0; it < 2; it++) {
        const d = evalField(near, ax, y, z);
        gx = evalField(near, ax + H, y, z) - evalField(near, ax - H, y, z);
        gy = evalField(near, ax, y + H, z) - evalField(near, ax, y - H, z);
        gz = evalField(near, ax, y, z + H) - evalField(near, ax, y, z - H);
        const l2 = Math.hypot(gx, gy, gz) || 1;
        const gl = l2 / (2 * H);
        const st = clamp(d / Math.max(gl, 0.35), -cell, cell) * (it ? 1 : 0.9);
        ax -= (gx / l2) * st; y -= (gy / l2) * st; z -= (gz / l2) * st;
        if (ax < 0) ax = 0;
        gx /= l2; gy /= l2; gz /= l2;
      }
      if (ax < cell * 0.05) gx *= 0.2;
      // 权重
      acc.fill(0);
      let bestD = 1e9, tag = '';
      const hits = [];
      for (const p of near) {
        if (p.sub) continue;
        const d = evalPart(p, ax, y, z);
        if (d < bestD) { bestD = d; tag = p.tag; }
        hits.push([d, HIT.b0, HIT.b1, HIT.t, p]);
      }
      for (const [d, b0, b1, t, p] of hits) {
        const s = Math.max(0.006, p.k * sigma) * p.wide;
        const w = Math.exp(-Math.max(0, d - bestD) / s);
        if (w < 0.01 || !b0) continue;
        const put = (name, ww) => {
          let i = bid.get(name);
          if (i == null) i = bid.get(name + (sgn > 0 ? 'L' : 'R'));
          if (i == null) throw new Error('未知骨骼 ' + name);
          acc[i] += ww;
        };
        const e = t * t * (3 - 2 * t);
        put(b0[0], w * (1 - e) * 0.5); put(b0[1], w * (1 - e) * 0.5);
        put(b1[0], w * e * 0.5); put(b1[1], w * e * 0.5);
      }
      const top = [0, 0, 0, 0], tw = [0, 0, 0, 0];
      for (let b = 0; b < acc.length; b++) {
        if (acc[b] <= tw[3]) continue;
        let q = 3;
        while (q > 0 && acc[b] > tw[q - 1]) { tw[q] = tw[q - 1]; top[q] = top[q - 1]; q--; }
        tw[q] = acc[b]; top[q] = b;
      }
      const ws = tw[0] + tw[1] + tw[2] + tw[3] || 1;
      if (tw[0] === 0) { tw[0] = 1; }
      SI.push(...top); SW.push(tw[0] / ws, tw[1] / ws, tw[2] / ws, tw[3] / ws);
      // 环境光遮蔽：沿法线采样距离场
      let occ = 1;
      if (ao) {
        let o = 0, k = 1;
        const s0 = cell * 2.2;
        for (let q = 1; q <= 4; q++) {
          const h = s0 * q * q * 0.6;
          const nn = pick(ax + gx * h, y + gy * h, z + gz * h, h);
          const dd = nn.length ? evalField(nn, ax + gx * h, y + gy * h, z + gz * h) : h;
          o += Math.max(0, h - Math.max(dd, 0)) / h * k; k *= 0.7;
        }
        occ = clamp(1 - o * 0.32, 0.25, 1);
      }
      const out = { hits, bestD, x: ax * sgn, ax, y, z, nx: gx * sgn, ny: gy, nz: gz, tag, side: sgn, c: col.setRGB(1, 1, 1), fur: 0, rough: 0.85, pat: 0, str: 0, leg: 0, gloss: 0, kind: 0, ao: occ };
      if (paint) paint(out);
      P.push(ax * sgn, y, z); NOR.push(gx * sgn, gy, gz);
      const aoC = 0.45 + 0.55 * occ;
      COL.push(col.r * aoC, col.g * aoC, col.b * aoC);
      DAT.push(out.fur, out.rough, out.pat, out.kind);
      AUX.push(out.str, out.leg, out.gloss);
    }
    for (const i of idx) IDX.push(i + base);
  }
  return { P, NOR, IDX, COL, DAT, AUX, SI, SW, bid };
}

// 把普通几何体（角、蹄、眼睛、牙齿）刚性绑定到某根骨骼后并入
export function addRigid(M, geo, bone, color, { fur = 0, rough = 0.5, kind = 0, paint = null, eye = null } = {}) {
  const b = M.bid.get(bone);
  if (b == null) throw new Error('未知骨骼 ' + bone);
  const base = M.P.length / 3, p = geo.attributes.position, n = geo.attributes.normal;
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    M.P.push(p.getX(i), p.getY(i), p.getZ(i)); M.NOR.push(n.getX(i), n.getY(i), n.getZ(i));
    c.set(color ?? '#ffffff');
    const o = { c, x: p.getX(i), y: p.getY(i), z: p.getZ(i), nx: n.getX(i), ny: n.getY(i), nz: n.getZ(i), fur, rough };
    if (paint) paint(o);
    M.COL.push(c.r, c.g, c.b);
    M.DAT.push(o.fur, o.rough, o.pat || 0, kind);
    M.SI.push(b, 0, 0, 0); M.SW.push(1, 0, 0, 0);
    if (eye) M.AUX.push(...eye(i)); else M.AUX.push(o.str || 0, o.leg || 0, o.gloss || 0);
  }
  if (geo.index) for (let i = 0; i < geo.index.count; i++) M.IDX.push(geo.index.getX(i) + base);
  else for (let i = 0; i < p.count; i++) M.IDX.push(base + i);
  geo.dispose();
}

export function finishGeometry(M) {
  // 眼睛周围不长毛
  if (M.eyePos) for (let [x, y, z, r] of M.eyePos) {
    if (M.eyeScale) { const [c, k] = M.eyeScale; x = c[0] + (x - c[0]) * k; y = c[1] + (y - c[1]) * k; z = c[2] + (z - c[2]) * k; r *= k; }
    for (let i = 0; i < M.P.length / 3; i++) {
      const d = Math.hypot(Math.abs(M.P[i * 3]) - x, M.P[i * 3 + 1] - y, M.P[i * 3 + 2] - z) / r;
      if (d < 2.4) M.DAT[i * 4] *= Math.max(0, Math.min(1, (d - 1.35) / 1.0));
    }
  }
  const g = new THREE.BufferGeometry();
  const nv = M.P.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(M.P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(M.NOR, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(M.COL, 3));
  g.setAttribute('aData', new THREE.Float32BufferAttribute(M.DAT, 4));
  g.setAttribute('aAux', new THREE.Float32BufferAttribute(M.AUX, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(M.SI, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(M.SW, 4));
  g.setIndex(nv > 65535 ? new THREE.Uint32BufferAttribute(M.IDX, 1) : new THREE.Uint16BufferAttribute(M.IDX, 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
