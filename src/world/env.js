// 全局环境：共享 uniform、程序化贴图（地表、噪声、叶片）
import * as THREE from 'three';
import { rng, clamp } from '../core/geom.js';
import { N } from '../core/grid.js';

export const U = {
  uTime: { value: 0 }, uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3) }, uSunCol: { value: new THREE.Color(1, 0.95, 0.85) }, uSkyCol: { value: new THREE.Color(0.4, 0.6, 0.9) }, uHorCol: { value: new THREE.Color(0.7, 0.8, 0.9) },
  uSnow: { value: 0 }, uWet: { value: 0 }, uAutumn: { value: 0 }, uSpring: { value: 0 }, uWind: { value: 1 }, uNight: { value: 0 },
  uCells: { value: null }, uHeight: { value: null }, uNoise2: { value: null }, uGround: { value: null }, uCamXZ: { value: new THREE.Vector2() }, uBend: { value: Array.from({ length: 8 }, () => new THREE.Vector3(9999, 0, 0)) },
};

// ---------- 可平铺噪声 ----------
function latticeNoise(S, cells, seed) {
  const R = rng(seed), a = new Float32Array(cells * cells);
  for (let i = 0; i < a.length; i++) a[i] = R();
  const out = new Float32Array(S * S), f = cells / S;
  for (let y = 0; y < S; y++) {
    const fy = y * f, iy = fy | 0; let ty = fy - iy; ty = ty * ty * (3 - 2 * ty);
    const r0 = (iy % cells) * cells, r1 = ((iy + 1) % cells) * cells;
    for (let x = 0; x < S; x++) {
      const fx = x * f, ix = fx | 0; let tx = fx - ix; tx = tx * tx * (3 - 2 * tx);
      const x0 = ix % cells, x1 = (ix + 1) % cells;
      const p = a[r0 + x0] + (a[r0 + x1] - a[r0 + x0]) * tx, q = a[r1 + x0] + (a[r1 + x1] - a[r1 + x0]) * tx;
      out[y * S + x] = p + (q - p) * ty;
    }
  }
  return out;
}
export function tileFbm(S, base, oct, seed) {
  const out = new Float32Array(S * S);
  let a = 0.5, n = 0;
  for (let o = 0; o < oct; o++) { const l = latticeNoise(S, base << o, seed + o * 13); for (let i = 0; i < out.length; i++) out[i] += l[i] * a; n += a; a *= 0.5; }
  for (let i = 0; i < out.length; i++) out[i] /= n;
  return out;
}

function noiseTexture() {
  const S = 256, d = new Uint8Array(S * S * 4);
  const ch = [tileFbm(S, 4, 5, 1), tileFbm(S, 4, 5, 77), tileFbm(S, 16, 3, 5), tileFbm(S, 32, 3, 9)];
  for (let i = 0; i < S * S; i++) for (let c = 0; c < 4; c++) d[i * 4 + c] = clamp((ch[c][i] - 0.5) * 1.6 + 0.5, 0, 1) * 255;
  const t = new THREE.DataTexture(d, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// ---------- 地表图集：rgb 颜色 + a 高度 ----------
export const LAYERS = ['grass', 'savanna', 'sand', 'dirt', 'snow', 'bed', 'forest', 'path'];
function groundArray() {
  const S = 512, L = LAYERS.length, data = new Uint8Array(S * S * 4 * L);
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d', { willReadFrequently: true });
  const n1 = tileFbm(S, 8, 5, 21), n2 = tileFbm(S, 4, 4, 22), n3 = tileFbm(S, 64, 3, 23);
  const put = (layer, fn) => { const o = layer * S * S * 4; for (let i = 0; i < S * S; i++) { const c = fn(i, i % S, (i / S) | 0); data[o + i * 4] = clamp(c[0], 0, 255); data[o + i * 4 + 1] = clamp(c[1], 0, 255); data[o + i * 4 + 2] = clamp(c[2], 0, 255); data[o + i * 4 + 3] = clamp(c[3], 0, 255); } };
  const strokes = (bg, cols, n, len, wd, seed) => {
    const R = rng(seed);
    g.fillStyle = bg; g.fillRect(0, 0, S, S); g.lineCap = 'round';
    for (let k = 0; k < n; k++) {
      const x = R() * S, y = R() * S, a = R() * 6.28, l = len * (0.5 + R()), t = k / n;
      const c = cols[Math.floor((t * 0.7 + R() * 0.3) * cols.length * 0.999)];
      g.strokeStyle = c; g.lineWidth = wd * (0.6 + R() * 0.8); g.globalAlpha = 0.55 + R() * 0.45;
      for (const ox of x < len * 2 ? [0, S] : x > S - len * 2 ? [0, -S] : [0]) for (const oy of y < len * 2 ? [0, S] : y > S - len * 2 ? [0, -S] : [0]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + Math.cos(a) * l * 0.5 + R() * 4, y + oy + Math.sin(a) * l * 0.5, x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); }
    }
    g.globalAlpha = 1;
    return g.getImageData(0, 0, S, S).data;
  };
  let im = strokes('#3d5a22', ['#38571f', '#47692a', '#557c31', '#63903a', '#76a346', '#8bb654'], 15000, 13, 2.2, 31);
  put(0, (i) => { const v = 0.86 + n1[i] * 0.3; return [im[i * 4] * v, im[i * 4 + 1] * v, im[i * 4 + 2] * v, im[i * 4 + 1] * 1.25]; });
  im = strokes('#8d7440', ['#8a713e', '#9c8348', '#ad9450', '#c0a75c', '#d2ba6c', '#b9a24f'], 10000, 15, 2.0, 32);
  put(1, (i) => { const v = 0.82 + n1[i] * 0.36, d = clamp((n2[i] - 0.52) * 5, 0, 1) * 0.6; return [im[i * 4] * v * (1 - d) + 156 * d, im[i * 4 + 1] * v * (1 - d) + 116 * d, im[i * 4 + 2] * v * (1 - d) + 72 * d, im[i * 4] * 1.0 * (1 - d * 0.6)]; });
  put(2, (i, x, y) => { const r = Math.sin((y / S) * Math.PI * 2 * 14 + n2[i] * 16) * 0.5 + 0.5, v = 0.86 + r * 0.10 + (n3[i] - 0.5) * 0.20 + (n1[i] - 0.5) * 0.12; return [228 * v, 200 * v, 148 * v, 90 + r * 90 + n3[i] * 40]; });
  {
    const R = rng(33), h = new Float32Array(S * S);
    for (let k = 0; k < 420; k++) { const cx = R() * S, cy = R() * S, r = 2 + R() * R() * 11, e = 0.7 + R() * 0.6; for (let y = -r | 0; y <= r; y++) for (let x = -r | 0; x <= r; x++) { const d = Math.hypot(x * e, y / e) / r; if (d < 1) { const j = (((cy + y) | 0) + S) % S * S + ((((cx + x) | 0) + S) % S); h[j] = Math.max(h[j], (1 - d * d) * (0.5 + r / 26)); } } }
    put(3, (i) => { const v = 0.74 + n1[i] * 0.4 + (n3[i] - 0.5) * 0.28, p = clamp(h[i] * 3, 0, 1); return [(142 * (1 - p) + 158 * p) * v, (104 * (1 - p) + 142 * p) * v, (72 * (1 - p) + 122 * p) * v, 60 + n1[i] * 90 + h[i] * 120]; });
    put(5, (i) => { const v = 0.70 + n1[i] * 0.42, p = clamp(h[i] * 3, 0, 1); return [(122 * (1 - p) + 128 * p) * v, (112 * (1 - p) + 126 * p) * v, (78 * (1 - p) + 108 * p) * v, 70 + h[i] * 150]; });
  }
  put(4, (i) => { const v = 0.93 + (n2[i] - 0.5) * 0.10 + (n1[i] - 0.5) * 0.08, sp = n3[i] > 0.74 ? 8 : 0; return [238 * v + sp, 244 * v + sp, 252 * v + sp, 120 + n2[i] * 110]; });
  im = strokes('#4a3a24', ['#4b3b25', '#5c4a2c', '#5b6a2f', '#6d7d38', '#7a6236', '#8a5f34', '#6c8a3e'], 9000, 11, 3.2, 35);
  put(6, (i) => { const v = 0.8 + n1[i] * 0.4; return [im[i * 4] * v, im[i * 4 + 1] * v, im[i * 4 + 2] * v, im[i * 4 + 1] * 1.3]; });
  {
    // 碎拼石板路：可平铺 Voronoi
    const C = 7, R = rng(41), P = [];
    for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) P.push([(x + 0.18 + R() * 0.64) / C * S, (y + 0.18 + R() * 0.64) / C * S, R(), R()]);
    put(7, (i, x, y) => {
      let f1 = 1e9, f2 = 1e9, id = 0;
      const ci = (x / S * C) | 0, cj = (y / S * C) | 0;
      for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
        const gi = ci + a, gj = cj + b, q = P[((gj + C) % C) * C + ((gi + C) % C)];
        const px = q[0] + Math.floor(gi / C) * S, py = q[1] + Math.floor(gj / C) * S;
        const d = Math.hypot(px - x + (n1[i] - 0.5) * 14, py - y + (n2[i] - 0.5) * 14);
        if (d < f1) { f2 = f1; f1 = d; id = q; } else if (d < f2) f2 = d;
      }
      const e = clamp((f2 - f1 - 2.5) / 11, 0, 1), v = 0.80 + id[2] * 0.22 + (n3[i] - 0.5) * 0.18 + (n1[i] - 0.5) * 0.12, w = id[3];
      const st = [(206 + w * 14) * v, (192 + w * 8) * v, (168 - w * 6) * v], gr = [112, 104, 78];
      return [st[0] * e + gr[0] * (1 - e), st[1] * e + gr[1] * (1 - e), st[2] * e + gr[2] * (1 - e), 30 + e * 170 + n3[i] * 30];
    });
  }
  const t = new THREE.DataArrayTexture(data, S, S, L);
  t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

export function initTextures() {
  U.uNoise2.value = noiseTexture();
  U.uGround.value = groundArray();
  const c = new THREE.DataTexture(new Uint8Array(N * N * 4), N, N);
  c.magFilter = c.minFilter = THREE.NearestFilter; c.needsUpdate = true;
  U.uCells.value = c;
}

// ---------- 叶片图集 4x2 ----------
export const LEAF = { broad: 0, acacia: 1, pine: 2, bamboo: 3, palm: 4, fern: 5, euca: 6, flower: 7 };
let leafTex = null;
export function leafAtlas() {
  if (leafTex) return leafTex;
  const S = 256, cv = document.createElement('canvas'); cv.width = S * 4; cv.height = S * 2;
  const c = cv.getContext('2d'), R = rng(8);
  const cell = (n, fn) => { c.save(); c.beginPath(); c.rect((n % 4) * S + 1, Math.floor(n / 4) * S + 1, S - 2, S - 2); c.clip(); c.translate((n % 4) * S + S / 2, Math.floor(n / 4) * S + S / 2); fn(); c.restore(); };
  const leaf = (x, y, a, l, w, col, vein = 'rgba(255,255,210,.22)') => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(w, -l * 0.45, 0, -l); c.quadraticCurveTo(-w, -l * 0.45, 0, 0); c.fill(); if (vein) { c.strokeStyle = vein; c.lineWidth = 1.3; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -l * 0.9); c.stroke(); } c.restore(); };
  const gray = (v) => { v = Math.round(v); return `rgb(${v},${v},${v})`; };
  const twig = (n, len) => { c.strokeStyle = gray(120); for (let k = 0; k < n; k++) { const a = R() * 6.28; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * len, Math.sin(a) * len); c.stroke(); } };
  cell(0, () => { twig(7, 80); for (let k = 0; k < 120; k++) { const a = R() * 6.28, d = Math.sqrt(R()) * 88; leaf(Math.cos(a) * d, Math.sin(a) * d, a + 1.57 + (R() - 0.5) * 1.6, 26 + R() * 16, 11 + R() * 5, gray(150 + (k / 120) * 85 + R() * 20)); } });
  cell(1, () => { for (let k = 0; k < 34; k++) { const a = R() * 6.28, d = Math.sqrt(R()) * 74, x = Math.cos(a) * d, y = Math.sin(a) * d, b = R() * 6.28; const v = 150 + (k / 34) * 90; for (let i = -5; i <= 5; i++) for (const s of [-1, 1]) leaf(x + Math.cos(b) * i * 6, y + Math.sin(b) * i * 6, b + 1.57 + s * 1.25, 14, 4, gray(v + R() * 16), null); } });
  cell(2, () => { for (let k = 0; k < 9; k++) { const a = -1.57 + (k - 4) * 0.38, L = 112 - Math.abs(k - 4) * 9; c.strokeStyle = gray(105); c.lineWidth = 4; c.beginPath(); c.moveTo(0, 96); c.lineTo(Math.cos(a) * L, 96 + Math.sin(a) * L * 1.55); c.stroke(); for (let i = 3; i < 34; i++) { const t = i / 34, x = Math.cos(a) * L * t, y = 96 + Math.sin(a) * L * 1.55 * t; for (const s of [-1, 1]) { const b = a + s * (0.75 + R() * 0.25), l = 25 * (1 - t * 0.5); c.strokeStyle = gray(140 + R() * 90); c.lineWidth = 2.3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l); c.stroke(); } } } });
  cell(3, () => { c.strokeStyle = gray(150); c.lineWidth = 3; for (const a of [-2.3, -1.57, -0.85]) { c.beginPath(); c.moveTo(0, 90); c.lineTo(Math.cos(a) * 120, 90 + Math.sin(a) * 130); c.stroke(); for (let i = 1; i < 8; i++) { const t = i / 8; for (const s of [-1, 1]) leaf(Math.cos(a) * 120 * t, 90 + Math.sin(a) * 130 * t, a + 1.57 + s * (0.7 + R() * 0.5), 66 + R() * 20, 9, gray(165 + R() * 80)); } } });
  cell(4, () => { c.strokeStyle = gray(190); c.lineWidth = 5; c.beginPath(); c.moveTo(0, 126); c.lineTo(0, -120); c.stroke(); for (let i = 0; i < 42; i++) { const t = i / 42, y = 118 - t * 232, l = 100 * Math.sin(0.35 + t * 2.5) + 10; for (const s of [-1, 1]) leaf(0, y, s * (1.1 - t * 0.45), l, 6.5, gray(150 + R() * 95), null); } });
  cell(5, () => { c.strokeStyle = gray(160); c.lineWidth = 4; c.beginPath(); c.moveTo(0, 126); c.lineTo(0, -112); c.stroke(); for (let i = 0; i < 26; i++) { const t = i / 26, y = 112 - t * 220, l = 92 * (1 - t) * Math.min(1, 0.4 + t * 5) + 6; for (const s of [-1, 1]) { const n = Math.max(2, (l / 9) | 0); for (let q = 0; q < n; q++) for (const w of [-1, 1]) leaf(s * (q + 0.5) * l / n, y - q * 2.2, s * 1.4 + w * 1.1, 12 * (1 - q / n * 0.5) + 2, 4, gray(150 + R() * 90), null); } } });
  cell(6, () => { twig(6, 90); for (let k = 0; k < 85; k++) { const a = R() * 6.28, d = Math.sqrt(R()) * 84; leaf(Math.cos(a) * d, Math.sin(a) * d - 14, 3.14 + (R() - 0.5) * 1.5, 40 + R() * 22, 7, gray(150 + (k / 85) * 85 + R() * 16)); } });
  cell(7, () => { for (let k = 0; k < 24; k++) leaf((R() - 0.5) * 60, 120, (R() - 0.5) * 1.6, 90 + R() * 70, 9, `rgb(${70 + R() * 40},${120 + R() * 50},50)`); for (let k = 0; k < 13; k++) { const x = (R() - 0.5) * 190, y = -80 + R() * 95, r = 15 + R() * 8; for (let p = 0; p < 6; p++) { const a = p / 6 * 6.28 + k; c.fillStyle = `rgb(${225 + R() * 30},${225 + R() * 30},${225 + R() * 30})`; c.beginPath(); c.ellipse(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.62, r * 0.42, a, 0, 7); c.fill(); } c.fillStyle = '#ffcf3a'; c.beginPath(); c.arc(x, y, r * 0.32, 0, 7); c.fill(); } });
  // 边缘外扩颜色，避免 mipmap 黑边
  const im = c.getImageData(0, 0, cv.width, cv.height), d = im.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = d[i + 1] = d[i + 2] = 170; }
  const t = new THREE.DataTexture(new Uint8Array(d.buffer.slice(0)), cv.width, cv.height);
  t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return (leafTex = t);
}
