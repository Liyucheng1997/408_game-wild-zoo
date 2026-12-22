// 植物：树干 + 叶片卡片，随风摆动、随季节变色；实例化批次绘制
import * as THREE from 'three';
import { rng, lerp, clamp, smooth, fbm, lump, faceted, tube, xf, V3 } from '../core/geom.js';
import { U, leafAtlas, LEAF } from '../world/env.js';
import { matGhostOK, FADE, FADE_PARS, FADE_FRAG } from '../core/mats.js';

const C = (h) => new THREE.Color(h);

class Builder {
  constructor(seed) { this.R = rng(seed); this.p = []; this.n = []; this.c = []; this.l = []; this.i = []; }
  // 叶片四边形：中心/方向/上方向
  card(p, x, y, w, h, tile, col, nr, sway = 1, bottom = false) {
    const k = this.p.length / 3, u0 = tile % 4, v0 = Math.floor(tile / 4);
    for (const [a, b] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) {
      const yy = bottom ? b : b - 0.5;
      this.p.push(p.x + x.x * a * w * 0.5 + y.x * yy * h, p.y + x.y * a * w * 0.5 + y.y * yy * h, p.z + x.z * a * w * 0.5 + y.z * yy * h);
      this.n.push(nr.x, nr.y, nr.z); this.c.push(col.r, col.g, col.b);
      this.l.push((u0 + 0.5 + a * 0.485) / 4, (v0 + 1 - (b * 0.97 + 0.015)) / 2, 1, sway * (bottom ? b : 1));
    }
    this.i.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
  }
  // 椭球壳上的叶簇
  blob(c, r, n, size, tile, a, b, o = {}) {
    const R = this.R, d = new V3(), x = new V3(), y = new V3(), nr = new V3(), p = new V3(), ca = C(a), cb = C(b), q = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const yy = 1 - 2 * (i + 0.5) / n, an = i * 2.39996 + R() * 0.8, rr = Math.sqrt(Math.max(0, 1 - yy * yy));
      d.set(Math.cos(an) * rr, yy, Math.sin(an) * rr);
      if (o.top && d.y < -0.35) continue;
      const k = 0.72 + R() * 0.3;
      p.set(c[0] + d.x * r[0] * k, c[1] + d.y * r[1] * k, c[2] + d.z * r[2] * k);
      nr.set(d.x / r[0], d.y / r[1] + 0.35 / Math.max(...r), d.z / r[2]).normalize();
      x.set(R() - 0.5, (R() - 0.5) * 0.6, R() - 0.5).normalize(); x.addScaledVector(nr, -x.dot(nr) * 0.75).normalize(); y.crossVectors(nr, x).normalize();
      if (o.droop) { y.set(0, 1, 0); x.crossVectors(y, nr).normalize(); y.addScaledVector(nr, -0.35).normalize(); }
      q.copy(ca).lerp(cb, clamp(0.25 + d.y * 0.4 + R() * 0.45, 0, 1)).multiplyScalar(0.72 + 0.34 * smooth(-0.9, 0.7, d.y));
      const s = size * (0.8 + R() * 0.45);
      this.card(p, x, y, s, s, tile, q, nr, 0.6 + p.y * 0.12);
    }
  }
  // 沿曲线弯曲的长叶（棕榈、蕨）
  frond(o, az, len, rise, drop, w, tile, col, segs = 5) {
    const u0 = tile % 4, v0 = Math.floor(tile / 4), dx = Math.cos(az), dz = Math.sin(az), k0 = this.p.length / 3;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, r = len * (t - t * t * 0.18), y = o.y + rise * t * len - drop * t * t * len, sx = -dz * w * 0.5, sz = dx * w * 0.5;
      const ny = 0.8, nx = dx * (drop * t - rise * 0.5), nz = dz * (drop * t - rise * 0.5), L = Math.hypot(nx, ny, nz);
      for (const s of [-1, 1]) {
        this.p.push(o.x + dx * r + sx * s, y - Math.abs(s) * w * 0.10, o.z + dz * r + sz * s); this.n.push(nx / L, ny / L, nz / L);
        const v = 0.7 + 0.4 * t; this.c.push(col.r * v, col.g * v, col.b * v); this.l.push((u0 + 0.5 + s * 0.485) / 4, (v0 + 0.985 - t * 0.97) / 2, 1, 0.4 + t);
      }
      if (i < segs) { const k = k0 + i * 2; this.i.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
  }
  solid(g, paint, sway = 0) {
    if (g.index == null) { const n = g.attributes.position.count; g.setIndex([...Array(n).keys()]); }
    if (!g.attributes.normal) g.computeVertexNormals();
    const k = this.p.length / 3, P = g.attributes.position, Nn = g.attributes.normal, c = new THREE.Color();
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      paint(c, x, y, z, Nn.getX(i), Nn.getY(i), Nn.getZ(i));
      this.p.push(x, y, z); this.n.push(Nn.getX(i), Nn.getY(i), Nn.getZ(i)); this.c.push(c.r, c.g, c.b); this.l.push(0, 0, 0, typeof sway === 'function' ? sway(y) : sway);
    }
    for (let i = 0; i < g.index.count; i++) this.i.push(g.index.getX(i) + k);
    g.dispose();
  }
  trunk(pts, rf, a, b, segs = 14, rad = 9, ring = 0) {
    const ca = C(a), cb = C(b), s = Math.floor(this.R() * 99);
    this.solid(tube(pts.map((p) => new V3(...p)), rf, segs, rad), (c, x, y, z) => { const n = fbm(x * 9, y * (ring ? 0.5 : 2.2), z * 9, 3, s); c.copy(ca).lerp(cb, ring ? (y * ring) % 1 < 0.28 ? 0.8 : n * 0.3 : smooth(0.3, 0.7, n)).multiplyScalar(0.8 + n * 0.4); }, (y) => y * 0.05);
  }
  blade(x, z, h, w, lean, az, a, b, segs = 3) {
    const dx = Math.cos(az), dz = Math.sin(az), k = this.p.length / 3, ca = C(a), cb = C(b), q = new THREE.Color();
    for (let i = 0; i <= segs; i++) { const t = i / segs, ww = w * (1 - t * 0.9), o = lean * t * t; q.copy(ca).lerp(cb, t); for (const s of [-1, 1]) { this.p.push(x + dx * o - dz * ww * s, h * (t - t * t * lean * 0.12), z + dz * o + dx * ww * s); this.n.push(dx * 0.3, 0.9, dz * 0.3); this.c.push(q.r, q.g, q.b); this.l.push(0, 0, 0, t * 1.4); } if (i < segs) this.i.push(k + i * 2, k + i * 2 + 1, k + i * 2 + 2, k + i * 2 + 1, k + i * 2 + 3, k + i * 2 + 2); }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aLeaf', new THREE.Float32BufferAttribute(this.l, 4)); g.setIndex(this.i);
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

function broadTree(B, v, o) {
  const R = B.R, H = o.h ?? 2.5, k = o.k ?? 1;
  B.trunk([[0, -0.15, 0], [0.04, H * 0.3, 0.02], [-0.05, H * 0.65, 0.04], [0.03, H * 1.1, 0]], (t) => lerp(0.24, 0.08, t) * k + (t < 0.12 ? (0.12 - t) * 0.9 : 0), o.bark[0], o.bark[1], 16, 10);
  const n = 5 + R.int(0, 1), bl = [[0, H * 1.32, 0, 1.0]];
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.28 + R() * 0.7, d = R.range(0.75, 1.15) * k, y = H * R.range(0.85, 1.25);
    B.trunk([[0, H * R.range(0.42, 0.62), 0], [Math.cos(a) * d * 0.45, y * 0.82, Math.sin(a) * d * 0.45], [Math.cos(a) * d * 0.85, y, Math.sin(a) * d * 0.85]], (t) => lerp(0.085, 0.025, t) * k, o.bark[0], o.bark[1], 7, 6);
    bl.push([Math.cos(a) * d, y, Math.sin(a) * d, R.range(0.62, 0.8)]);
  }
  for (const [x, y, z, s] of bl) B.blob([x, y, z], [1.0 * s * k, 0.78 * s * k, 1.0 * s * k], o.n ?? 52, (o.size ?? 0.70) * k, o.tile ?? LEAF.broad, o.a, o.b);
}

const PL = {
  oak: (B, v) => broadTree(B, v, { bark: ['#5b4433', '#7d6550'], a: '#3a5f24', b: '#86a64c' }),
  cherry: (B, v) => broadTree(B, v, { bark: ['#4a3530', '#6f5148'], a: '#e98fae', b: '#ffe3ec', h: 2.1, n: 56 }),
  maple: (B, v) => broadTree(B, v, { bark: ['#4d3d33', '#6b584b'], a: '#b3301a', b: '#f08a2c', h: 2.3 }),
  acacia(B) {
    const R = B.R;
    B.trunk([[0, -0.15, 0], [0.18, 0.9, 0.05], [0.06, 1.7, -0.05], [0.1, 2.1, 0]], (t) => lerp(0.2, 0.12, t) + (t < 0.1 ? (0.1 - t) * 0.8 : 0), '#6a5038', '#8e7355', 14, 9);
    const n = 5 + R.int(0, 1);
    for (let k = 0; k < n; k++) {
      const a = k / n * 6.28 + R() * 0.6, d = R.range(1.0, 1.7), y = 3.05 + R() * 0.35;
      B.trunk([[0.08, 1.75, 0], [Math.cos(a) * d * 0.45, 2.45, Math.sin(a) * d * 0.45], [Math.cos(a) * d, y, Math.sin(a) * d]], (t) => lerp(0.09, 0.022, t), '#6a5038', '#8e7355', 8, 6);
      B.blob([Math.cos(a) * d, y + 0.12, Math.sin(a) * d], [0.95, 0.24, 0.95], 40, 0.76, LEAF.acacia, '#56692a', '#a3ab5a');
    }
    B.blob([0.05, 3.42, 0], [1.25, 0.28, 1.25], 52, 0.78, LEAF.acacia, '#5c702c', '#adb362');
  },
  pine(B) {
    const R = B.R, H = R.range(4.4, 5.6), x = new V3(), y = new V3(), n = new V3(), p = new V3(), a = C('#1f4a30'), b = C('#5c8a4c'), q = new THREE.Color();
    B.trunk([[0, -0.15, 0], [0.02, H * 0.5, 0], [0, H * 0.98, 0]], (t) => lerp(0.17, 0.015, t), '#4f3a2b', '#77604c', 12, 8);
    const lv = 15;
    for (let i = 0; i < lv; i++) {
      const t = i / (lv - 1), yy = lerp(0.55, H - 0.25, t), L = lerp(1.55, 0.32, Math.pow(t, 0.85)), m = Math.round(lerp(9, 4, t));
      for (let k = 0; k < m; k++) {
        const an = k / m * 6.28 + i * 1.1 + R() * 0.4, dr = lerp(-0.42, 0.25, t) + (R() - 0.5) * 0.16, dx = Math.cos(an), dz = Math.sin(an);
        y.set(dx, dr, dz).normalize(); x.set(-dz, 0, dx); n.set(dx * 0.55, 0.85, dz * 0.55).normalize(); p.set(dx * 0.03, yy, dz * 0.03);
        q.copy(a).lerp(b, 0.2 + t * 0.35 + R() * 0.35); const l = L * (0.88 + R() * 0.24);
        B.card(p, x, y, l * 0.95, l, LEAF.pine, q, n, 0.3 + t * 0.8, true);
        x.set(-dz * 0.4, 0.9, dx * 0.4).normalize(); q.multiplyScalar(0.8); B.card(p, x, y, l * 0.6, l * 0.95, LEAF.pine, q, n, 0.3 + t * 0.8, true);
      }
    }
    y.set(0, 1, 0); for (const an of [0, 1.57]) { x.set(Math.cos(an), 0, Math.sin(an)); B.card(p.set(0, H - 0.6, 0), x, y, 0.5, 0.85, LEAF.pine, b, n.set(0, 1, 0), 1.2, true); }
  },
  bamboo(B) {
    const R = B.R, c1 = C('#7fa83c'), c2 = C('#486a22'), c3 = C('#d5dc9a'), x = new V3(), y = new V3(), n = new V3(), p = new V3();
    for (let k = 0; k < 11 + R.int(0, 4); k++) {
      const a = R() * 6.28, d = Math.sqrt(R()) * 0.62, h = R.range(3.2, 5.4), bx = Math.cos(a) * d, bz = Math.sin(a) * d, lx = (R() - 0.5) * 0.9 + bx * 0.6, lz = (R() - 0.5) * 0.9 + bz * 0.6, r = R.range(0.028, 0.045);
      const pts = [0, 0.35, 0.7, 1].map((t) => [bx + lx * t * t, h * t - (t === 0 ? 0.1 : 0), bz + lz * t * t]);
      B.solid(tube(pts.map((q) => new V3(...q)), (t) => r * (1 - t * 0.55), 22, 7), (c, X, Y) => { const m = (Y % 0.38) / 0.38; c.copy(c1).lerp(c2, k % 3 ? 0.15 : 0.5); if (m < 0.08) c.lerp(c3, 0.8); else if (m < 0.16) c.lerp(c2, 0.6); }, (yy) => (yy / h) ** 2 * 1.2);
      for (let m = 0; m < 11; m++) {
        const t = 0.38 + 0.62 * (m / 10), an = R() * 6.28, dx = Math.cos(an), dz = Math.sin(an);
        p.set(bx + lx * t * t, h * t, bz + lz * t * t); y.set(dx, 0.25 - R() * 0.7, dz).normalize(); x.set(-dz, (R() - 0.5) * 0.5, dx).normalize(); n.set(dx * 0.5, 0.8, dz * 0.5).normalize();
        B.card(p, x, y, 0.62, 0.78, LEAF.bamboo, C(R() < 0.5 ? '#76a436' : '#9cc455').multiplyScalar(0.75 + t * 0.35), n, t * t * 1.5, true);
      }
    }
  },
  palm(B) {
    const R = B.R, l = R.range(0.35, 0.9), top = new V3(l, 4.1, 0.1);
    B.trunk([[0, -0.15, 0], [l * 0.12, 1.3, 0], [l * 0.5, 2.8, 0.04], [top.x, top.y, top.z]], (t) => lerp(0.19, 0.115, t) + (t < 0.08 ? (0.08 - t) * 1.2 : 0), '#a08462', '#6a5340', 26, 10, 5.5);
    for (let k = 0; k < 17; k++) { const up = k % 3; B.frond(top, k * 2.39996, 2.15 - up * 0.22, [0.35, 0.72, 1.15][up], [1.05, 1.0, 0.95][up], 0.78, LEAF.palm, C(['#5f8f34', '#74a83f', '#94c153'][up]), 6); }
    for (let k = 0; k < 4; k++) B.solid(xf(new THREE.IcosahedronGeometry(0.115, 2), [top.x + Math.cos(k * 1.7) * 0.15, top.y - 0.12, top.z + Math.sin(k * 1.7) * 0.15]), (c) => c.set('#6f4d26'));
  },
  eucalyptus(B) {
    const R = B.R;
    B.trunk([[0, -0.15, 0], [0.22, 1.7, 0], [-0.08, 3.2, 0.1], [0.12, 4.3, 0]], (t) => lerp(0.18, 0.05, t), '#e4ddd0', '#a08c78', 20, 9);
    for (let k = 0; k < 6; k++) { const a = k * 1.05 + R(), d = R.range(0.6, 1.15), y = R.range(3.2, 4.7); B.trunk([[0, y - 1.0, 0.05], [Math.cos(a) * d * 0.5, y - 0.35, Math.sin(a) * d * 0.5], [Math.cos(a) * d, y, Math.sin(a) * d]], (t) => lerp(0.055, 0.015, t), '#e4ddd0', '#a08c78', 7, 6); B.blob([Math.cos(a) * d, y, Math.sin(a) * d], [0.68, 0.55, 0.68], 20, 0.88, LEAF.euca, '#6f8a5c', '#b4c79a', { droop: 1 }); }
    B.blob([0.1, 4.9, 0], [0.62, 0.5, 0.62], 20, 0.85, LEAF.euca, '#7a9465', '#bfd0a4', { droop: 1 });
  },
  fern(B) { for (let k = 0; k < 13; k++) B.frond(new V3(0, 0.02, 0), k * 2.39996, 0.62 + B.R() * 0.22, k % 2 ? 1.05 : 0.65, k % 2 ? 0.95 : 0.7, 0.34, LEAF.fern, C(k % 3 ? '#4d8a35' : '#75ad48'), 4); },
  bush(B, v) { B.blob([0, 0.42, 0], [0.62, 0.48, 0.58], 46, 0.44, LEAF.broad, '#375c24', '#789a48', { top: 1 }); B.blob([0.34, 0.3, 0.2], [0.4, 0.34, 0.4], 26, 0.4, LEAF.broad, '#375c24', '#789a48', { top: 1 }); },
  flowers(B, v) {
    const R = B.R, cols = [['#ff7d9c', '#ffd1dc', '#ffffff'], ['#ffd23f', '#ff9e3d', '#fff1b8'], ['#b98cff', '#8fb8ff', '#ffffff']][v % 3], x = new V3(), y = new V3(0, 1, 0), n = new V3(0, 1, 0), p = new V3();
    for (let k = 0; k < 15; k++) { const a = R() * 6.28, d = Math.sqrt(R()) * 0.42, an = R() * 3.14; x.set(Math.cos(an), 0, Math.sin(an)); y.set((R() - 0.5) * 0.4, 1, (R() - 0.5) * 0.4).normalize(); B.card(p.set(Math.cos(a) * d, -0.02, Math.sin(a) * d), x, y, 0.46, 0.46 + R() * 0.12, LEAF.flower, C(R.pick(cols)), n, 0.5, true); }
  },
  reeds(B) {
    const R = B.R;
    for (let k = 0; k < 42; k++) { const a = R() * 6.28, d = Math.sqrt(R()) * 0.42; B.blade(Math.cos(a) * d, Math.sin(a) * d, R.range(0.9, 1.9), 0.017, R.range(0.1, 0.5), R() * 6.28, '#4f6b26', '#9db35a'); }
    for (let k = 0; k < 7; k++) { const a = R() * 6.28, d = R() * 0.3, h = R.range(1.3, 1.9), X = Math.cos(a) * d, Z = Math.sin(a) * d; B.blade(X, Z, h, 0.008, 0.02, 0, '#5d7a30', '#8aa048', 2); B.solid(xf(new THREE.CapsuleGeometry(0.028, 0.17, 4, 8), [X, h - 0.05, Z]), (c) => c.set('#6b4022'), 1.2); }
  },
  tallgrass(B) { const R = B.R; for (let k = 0; k < 60; k++) { const a = R() * 6.28, d = Math.sqrt(R()) * 0.4; B.blade(Math.cos(a) * d, Math.sin(a) * d, R.range(0.7, 1.45), 0.013, R.range(0.15, 0.7), a + (R() - 0.5), '#8a7a34', R() < 0.4 ? '#e8d692' : '#cdb35c'); } },
  spinifex(B) { const R = B.R; for (let k = 0; k < 90; k++) { const a = R() * 6.28; B.blade(Math.cos(a) * 0.06, Math.sin(a) * 0.06, R.range(0.35, 0.72), 0.009, R.range(0.15, 0.75), a, '#7f8038', R() < 0.5 ? '#d8cd7c' : '#b8b862', 2); } },
  lotus(B) {
    const R = B.R, pad = C('#4f8f45'), pd = C('#79b25c');
    for (let k = 0; k < 9; k++) { const a = R() * 6.28, d = Math.sqrt(R()) * 0.85, r = R.range(0.16, 0.32), g = new THREE.CircleGeometry(r, 18, 0.25, 5.8).rotateX(-Math.PI / 2).rotateY(R() * 6.28).translate(Math.cos(a) * d, 0.40 + R() * 0.02, Math.sin(a) * d); B.solid(g, (c, x, y, z) => c.copy(pad).lerp(pd, R() * 0.5)); }
    for (let k = 0; k < 3; k++) { const a = k * 2.3 + R(), d = 0.2 + R() * 0.5, X = Math.cos(a) * d, Z = Math.sin(a) * d, h = 0.62 + R() * 0.25; B.blade(X, Z, h, 0.012, 0, 0, '#5a8a3c', '#7cab52', 2); for (let m = 0; m < 16; m++) { const b = m * 2.39996, op = m < 6 ? 0.35 : m < 11 ? 0.8 : 1.15; const g = new THREE.SphereGeometry(1, 6, 5).scale(0.036, 0.095, 0.014).translate(0, 0.085, 0).rotateX(op).rotateY(b).translate(X, h, Z); B.solid(g, (c, x, y) => c.set('#fff3f6').lerp(C('#ef7fa2'), smooth(h + 0.03, h + 0.16, y)), 0.6); } B.solid(new THREE.SphereGeometry(0.03, 8, 6).translate(X, h + 0.03, Z), (c) => c.set('#f3c843'), 0.6); }
  },
  rock(B, v) {
    const R = B.R, mk = (r, x, z, sy, s) => { const g = lump(r, 4, 0.55, 1.5 / r, s, sy); const g2 = g; g2.translate(x, r * sy * 0.45, z); B.solid(g2, (c, X, Y, Z, nx, ny) => { const n = fbm(X * 3.5, Y * 3.5, Z * 3.5, 4, s), st = fbm(X * 1.5, Y * 7, Z * 1.5, 2, s + 2); c.set('#8f8a82').lerp(C('#5e5a55'), smooth(0.35, 0.68, n)).lerp(C('#b3a68f'), smooth(0.55, 0.75, st) * 0.5); c.lerp(C('#6a8440'), smooth(0.45, 0.8, ny) * smooth(0.46, 0.6, fbm(X * 2.2, Y * 2.2, Z * 2.2, 3, s + 9)) * 0.85); c.multiplyScalar(0.75 + 0.3 * smooth(-0.2, 0.7, Y)); }); };
    mk(0.72, 0, 0, 0.8, 5 + v * 7); mk(0.38, 0.72, 0.28, 0.75, 9 + v * 5); if (v !== 1) mk(0.27, -0.55, 0.5, 0.7, 3 + v * 3); if (v === 2) mk(0.5, -0.5, -0.45, 1.25, 77);
  },
  icerock(B, v) {
    const R = B.R;
    for (let k = 0; k < 5; k++) { const h = R.range(0.5, 1.5) * (k ? 0.75 : 1.2), r = R.range(0.2, 0.42); let g = new THREE.CylinderGeometry(r * 0.25, r, h, 6, 3); const P = g.attributes.position; for (let i = 0; i < P.count; i++) { P.setX(i, P.getX(i) * (0.8 + fbm(P.getX(i) * 4, P.getY(i) * 3, k, 2, 3) * 0.5)); } g.rotateZ((R() - 0.5) * 0.7).rotateX((R() - 0.5) * 0.7).translate(k ? Math.cos(k * 1.5) * 0.42 : 0, h * 0.38, k ? Math.sin(k * 1.5) * 0.42 : 0); g = faceted(g); B.solid(g, (c, x, y, z, nx, ny) => c.set('#7fb9da').lerp(C('#eaf7ff'), smooth(-0.2, 0.9, ny) * 0.7 + y * 0.15)); }
  },
};
export const PLANT_KEYS = Object.keys(PL);

const geoC = new Map();
export function plantGeo(type, v) {
  const k = type + (v % 3);
  let g = geoC.get(k);
  if (!g) { const B = new Builder((v % 3) * 101 + 7); PL[type](B, v % 3); g = B.build(); geoC.set(k, g); }
  return g;
}

// ---------- 材质 ----------
const WIND = /* glsl */`
#ifdef USE_INSTANCING
  vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
#else
  vec3 ip = vec3(modelMatrix[3][0], 0.0, modelMatrix[3][2]);
#endif
  float gst = 0.55 + 0.75 * sin(uTime * 0.55 + ip.x * 0.06 + ip.z * 0.045);
  transformed.x += (sin(uTime * 1.5 + ip.x * 0.8 + position.y * 0.5) * 0.5 + sin(uTime * 3.7 + position.x * 5.0 + position.z * 4.0) * 0.22 * aLeaf.z) * 0.10 * aLeaf.w * uWind * gst;
  transformed.z += (cos(uTime * 1.2 + ip.z * 0.8 + position.y * 0.6) * 0.5 + cos(uTime * 3.1 + position.z * 5.0) * 0.22 * aLeaf.z) * 0.08 * aLeaf.w * uWind * gst;
`;
const mats = new Map();
export function plantMaterial(type) {
  const ever = type === 'pine' || type === 'icerock' || type === 'rock' || type === 'palm' || type === 'bamboo' || type === 'eucalyptus' ? 1 : 0, key = (type === 'oak' || type === 'bush' ? 2 : type === 'cherry' ? 3 : ever) + '';
  let m = mats.get(key);
  if (m) return m;
  m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide });
  const seas = key === '2' ? 1 : key === '1' ? 0 : key === '3' ? -1 : 0.4;
  m.onBeforeCompile = (s) => {
    for (const k of ['uTime', 'uWind', 'uSnow', 'uAutumn', 'uSunDir', 'uSunCol', 'uWet', 'uNoise2']) s.uniforms[k] = U[k];
    s.uniforms.tLeaf = { value: leafAtlas() }; Object.assign(s.uniforms, FADE);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aLeaf; varying vec3 vLf; varying vec3 vWp; varying float vNy; uniform float uTime, uWind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLf = aLeaf.xyz;' + WIND)
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n{ vec4 w = vec4(transformed, 1.0); vec3 nn = objectNormal;\n#ifdef USE_INSTANCING\n w = instanceMatrix * w; nn = mat3(instanceMatrix) * nn;\n#endif\n vWp = (modelMatrix * w).xyz; vNy = normalize(nn).y; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLf; varying vec3 vWp; varying float vNy; uniform sampler2D tLeaf, uNoise2; uniform float uSnow, uAutumn, uWet; uniform vec3 uSunDir, uSunCol; ' + FADE_PARS)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>' + FADE_FRAG)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vLf.z > 0.5) { vec4 t = texture2D(tLeaf, vLf.xy); if (t.a < 0.42) discard; diffuseColor.rgb *= t.rgb * 1.30; float am = uAutumn * ${seas.toFixed(2)}; if (am > 0.0) { float n = texture2D(uNoise2, vWp.xz * 0.05).r; vec3 au = mix(vec3(0.62, 0.17, 0.03), vec3(0.80, 0.50, 0.06), n) * t.rgb * 1.25; diffuseColor.rgb = mix(diffuseColor.rgb, au, clamp(am * 1.1 * smoothstep(0.1, 0.5, n + am * 0.4), 0.0, 0.95)); } }
        diffuseColor.rgb *= 1.0 - uWet * 0.22;
        float sn = uSnow * smoothstep(0.15, 0.65, vNy + (texture2D(uNoise2, vWp.xz * 0.6 + vWp.y).b - 0.5) * 0.9); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.90, 0.94, 1.0), clamp(sn * 1.1, 0.0, 0.92));`)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vLf.z > 0.5) { vec3 V = normalize(vWp - cameraPosition); totalEmissiveRadiance += diffuseColor.rgb * uSunCol * (0.07 + 0.40 * pow(max(dot(V, uSunDir), 0.0), 4.0)); }');
  };
  m.customProgramCacheKey = () => 'plant' + key;
  mats.set(key, m);
  return m;
}
let depthM = null;
function depthMat() {
  if (depthM) return depthM;
  depthM = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depthM.onBeforeCompile = (s) => {
    s.uniforms.uTime = U.uTime; s.uniforms.uWind = U.uWind; s.uniforms.tLeaf = { value: leafAtlas() };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aLeaf; varying vec3 vLf; uniform float uTime, uWind;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLf = aLeaf.xyz;' + WIND);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLf; uniform sampler2D tLeaf;').replace('#include <map_fragment>', 'if (vLf.z > 0.5 && texture2D(tLeaf, vLf.xy).a < 0.42) discard;');
  };
  return depthM;
}

export function buildFoliage(type, v = 0) {
  const m = new THREE.Mesh(plantGeo(type, v), plantMaterial(type));
  m.castShadow = m.receiveShadow = true; m.customDepthMaterial = depthMat();
  return m;
}
export function ghostFoliage(type) { return new THREE.Mesh(plantGeo(type, 0), matGhostOK); }

// ---------- 实例化批次 ----------
const batches = new Map(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new V3(), _s = new V3(), Y = new V3(0, 1, 0);
let scene = null;
export const plantRoot = new THREE.Group();
export function initPlants(sc) { scene = sc; scene.add(plantRoot); }
function batch(key, type, v, shadow) {
  let b = batches.get(key);
  if (!b) { b = { type, v, shadow, refs: [], mesh: null, cap: 0 }; grow(b, 32); batches.set(key, b); }
  return b;
}
function grow(b, cap) {
  const im = new THREE.InstancedMesh(plantGeo(b.type, b.v), plantMaterial(b.type), cap);
  im.customDepthMaterial = depthMat(); im.castShadow = b.shadow; im.receiveShadow = true; im.frustumCulled = false; im.userData.batch = b;
  if (b.mesh) { im.instanceMatrix.array.set(b.mesh.instanceMatrix.array); plantRoot.remove(b.mesh); b.mesh.dispose(); }
  im.count = b.refs.length; b.mesh = im; b.cap = cap; plantRoot.add(im);
}
export function addPlant(ref, type, v, x, y, z, rot, s, shadow = true) {
  const b = batch(type + (v % 3) + (shadow ? '' : 'far'), type, v % 3, shadow);
  if (b.refs.length >= b.cap) grow(b, b.cap * 2);
  const i = b.refs.length;
  b.refs.push(ref); ref._b = b; ref._i = i;
  _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(Y, rot), _s.set(s, s, s)); b.mesh.setMatrixAt(i, _m);
  b.mesh.count = b.refs.length; b.mesh.instanceMatrix.needsUpdate = true; b.mesh.boundingSphere = null;
}
export function removePlant(ref) {
  const b = ref._b; if (!b) return;
  const last = b.refs.length - 1, i = ref._i;
  if (i !== last) { b.mesh.getMatrixAt(last, _m); b.mesh.setMatrixAt(i, _m); b.refs[i] = b.refs[last]; b.refs[i]._i = i; }
  b.refs.pop(); b.mesh.count = b.refs.length; b.mesh.instanceMatrix.needsUpdate = true; b.mesh.boundingSphere = null; ref._b = null;
}
export function plantFromHit(hit) { const b = hit.object.userData.batch; return b && b.shadow ? b.refs[hit.instanceId] : null; }
export function plantPickList() { return [...batches.values()].filter((b) => b.shadow && b.refs.length).map((b) => b.mesh); }
