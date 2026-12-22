// 建筑、围栏、入口与小物件：圆角木石构件 + 顶点环境遮蔽 + 手绘招牌
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { tube, lump, xf, paint, tint, merge, cyl, sph, fbm, smooth, lerp, rng, V3, hard, finalize, clamp } from '../core/geom.js';
import { matVC, matVCGloss, matLampOn, matGlass, matWindow, fadeable } from '../core/mats.js';
import { buildFoliage, plantGeo } from './plants.js';

const C = (h) => new THREE.Color(h);
const PI = Math.PI;
export { buildFoliage };
export const foliageGeo = plantGeo;

function mesh(g, m = matVC, shadow = true) { const o = new THREE.Mesh(g, m); o.castShadow = shadow; o.receiveShadow = true; return o; }

// ---------- 构件 ----------
function rb(w, h, d, col, r = 0.03, y0 = true) {
  r = Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3);
  const g = hard(new RoundedBoxGeometry(w, h, d, 2, r));
  if (y0) g.translate(0, h / 2, 0);
  return col ? wood(g, col, 0.05) : g;
}
const at = (g, x, y, z, r = [0, 0, 0], s = 1) => xf(g, [x, y, z], r, s);
// 轻微色差 + 底部压暗
function wood(g, col, amt = 0.12, sc = 4) {
  const c = C(col), s = Math.floor(Math.random() * 50);
  return paint(g, (x, y, z, o) => { const v = 1 + (fbm(x * sc, y * sc * 0.4, z * sc, 3, s) - 0.5) * 2 * amt; o.setRGB(c.r * v, c.g * v, c.b * v); });
}
function stone(g, a = '#a59c8c', b = '#7d766b', sc = 5) { const ca = C(a), cb = C(b); return paint(g, (x, y, z, o) => { const n = fbm(x * sc, y * sc, z * sc, 3, 3); o.copy(ca).lerp(cb, smooth(0.35, 0.7, n)).multiplyScalar(0.82 + 0.25 * smooth(-0.1, 0.5, y)); }); }
function planks(w, h, d, col, n = 6, axis = 'x') {
  const out = [], R = rng(w * 97 + h * 31), L = axis === 'x' ? w : h;
  for (let i = 0; i < n; i++) { const p = L / n, c = C(col).multiplyScalar(0.86 + R() * 0.26); out.push(axis === 'x' ? at(rb(p * 0.965, h, d, '#' + c.getHexString(), 0.012), -w / 2 + p * (i + 0.5), 0, 0) : at(rb(w, p * 0.955, d, '#' + c.getHexString(), 0.012), 0, p * i, 0)); }
  return out;
}
// 瓦片双坡屋顶
function gable(w, d, rise, a, b, over = 0.16, rows = 6) {
  const out = [], half = d / 2 + over, L = Math.hypot(half, rise), ang = Math.atan2(rise, half), R = rng(5), ca = C(a), cb = C(b), W = w + over * 2, n = Math.max(5, Math.round(W / 0.26));
  for (const s of [1, -1]) for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
    const t = (r + 0.5) / rows, c = ca.clone().lerp(cb, R()), g = rb(W / n * 0.94, 0.045, L / rows * 1.28, '#' + c.getHexString(), 0.015, false);
    g.rotateX(s * (ang + 0.05)); g.translate(-W / 2 + W / n * (i + 0.5) + (r % 2 ? 0.02 : -0.02), rise - Math.sin(ang) * L * t + 0.045, s * Math.cos(ang) * L * t);
    out.push(g);
  }
  const ridge = finalize(new THREE.CylinderGeometry(0.06, 0.06, W, 8)); ridge.rotateZ(PI / 2).translate(0, rise + 0.07, 0); out.push(tint(ridge, '#' + ca.clone().multiplyScalar(0.8).getHexString()));
  // 山墙
  const tri = new THREE.Shape(); tri.moveTo(-d / 2, 0); tri.lineTo(d / 2, 0); tri.lineTo(0, rise * (d / 2) / half + 0.02);
  for (const s of [1, -1]) { const g = hard(new THREE.ExtrudeGeometry(tri, { depth: 0.06, bevelEnabled: false })); g.rotateY(PI / 2).translate(s * (w / 2) - 0.03, 0, 0); out.push(g); }
  return out;
}
function awning(w, d, a, b, n = 8) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const p = w / n, c = i % 2 ? b : a, x = -w / 2 + p * (i + 0.5);
    const g = hard(new THREE.BoxGeometry(p, 0.025, d, 1, 1, 6)), P = g.attributes.position;
    for (let k = 0; k < P.count; k++) { const t = P.getZ(k) / d + 0.5; P.setY(k, P.getY(k) - t * t * d * 0.42); }
    g.computeVertexNormals(); out.push(tint(g.translate(x, 0, d / 2), c));
    const s = hard(new THREE.CylinderGeometry(p / 2, p / 2, 0.022, 14, 1, false, PI / 2, PI)); s.rotateX(PI / 2).translate(x, -d * 0.42 - 0.005, d); out.push(tint(s, c));
  }
  return out;
}
function win(w, h, x, y, z, fr = '#f4ead6') { return { frame: [at(rb(w + 0.1, 0.06, 0.07, fr, 0.01), x, y - 0.05, z), at(rb(w + 0.1, 0.06, 0.07, fr, 0.01), x, y + h, z), at(rb(0.05, h, 0.06, fr, 0.01), x - w / 2, y, z), at(rb(0.05, h, 0.06, fr, 0.01), x + w / 2, y, z), at(rb(0.03, h, 0.05, fr, 0.01), x, y, z), at(rb(w, 0.03, 0.05, fr, 0.01), x, y + h * 0.55, z)], pane: new THREE.PlaneGeometry(w, h).translate(x, y + h / 2, z + 0.005) }; }
const flowerBox = (x, y, z, w = 0.5) => { const R = rng(x * 50 + 3), o = [at(rb(w, 0.12, 0.14, '#8a5a36', 0.015), x, y, z)]; for (let i = 0; i < 12; i++) { const g = sph(0.035 + R() * 0.02, R() < 0.35 ? '#5b8c3e' : ['#ff7d9c', '#ffd23f', '#ffffff', '#f0643c'][Math.floor(R() * 4)], 7, 5); o.push(at(g, x + (R() - 0.5) * w * 0.9, y + 0.14 + R() * 0.07, z + (R() - 0.5) * 0.1)); } return o; };

// ---------- 招牌贴图 ----------
export function signTexture(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); g.lineCap = g.lineJoin = 'round'; draw(g, w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const FONT = '"PingFang SC","Microsoft YaHei",sans-serif';
export function textTexture(lines, { w = 512, h = 128, bg = '#2f5d3a', fg = '#fff8e6', font = `bold 64px ${FONT}`, border = '#e9d8a6' } = {}) {
  return signTexture(w, h, (g) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); if (border) { g.strokeStyle = border; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16); } g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; const a = Array.isArray(lines) ? lines : [lines]; a.forEach((l, i) => { g.font = l.font || font; g.fillText(l.t ?? l, w / 2, (h / (a.length + 1)) * (i + 1) + 4); }); });
}
const signBoard = (txt, bg, fg = '#fff6e2') => signTexture(512, 128, (g, w, h) => { g.fillStyle = bg; g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 26); g.fill(); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 5; g.beginPath(); g.roundRect(15, 15, w - 30, h - 30, 18); g.stroke(); g.fillStyle = fg; g.font = `700 66px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, w / 2, h / 2 + 4); });

// ---------- 建筑 ----------
const BLD = {
  burger() {
    const p = [stone(rb(1.86, 0.12, 1.66, null, 0.04)), ...planks(1.6, 0.95, 0.08, '#d9a066', 9).map((g) => g.translate(0, 0.12, 0.52)), ...[-0.77, 0.77].flatMap((x) => planks(1.15, 2.0, 0.08, '#cf9559', 7).map((g) => g.rotateY(PI / 2).translate(x, 0.12, -0.03))), ...planks(1.6, 2.0, 0.08, '#cf9559', 9).map((g) => g.translate(0, 0.12, -0.6))];
    for (const x of [-0.77, 0.77]) p.push(at(rb(0.12, 2.05, 0.12, '#8a5a36'), x, 0.1, 0.52));
    p.push(at(rb(1.8, 0.08, 0.42, '#f3e3c4', 0.03), 0, 1.06, 0.62), at(rb(1.74, 0.1, 1.34, '#b5402f', 0.04), 0, 2.12, -0.04), ...awning(1.86, 0.72, '#e5533f', '#fff5e6', 9).map((g) => g.translate(0, 2.12, 0.55)));
    // 柜台上的小物
    p.push(at(cyl(0.05, 0.05, 0.16, '#d63c2e', 10), -0.6, 1.14, 0.66), at(cyl(0.05, 0.05, 0.16, '#f1b62c', 10), -0.46, 1.14, 0.66), at(rb(0.3, 0.03, 0.22, '#7a4a2a'), 0.45, 1.14, 0.64), at(finalize(new THREE.SphereGeometry(0.1, 14, 8, 0, 6.3, 0, PI / 2)), 0.45, 1.2, 0.64)); tint(p[p.length - 1], '#e2a353');
    // 屋顶大汉堡
    const y = 2.22, bun = (r, h, col) => { const g = finalize(new THREE.SphereGeometry(r, 26, 12, 0, PI * 2, 0, PI / 2)); g.scale(1, h, 1); return paint(g, (X, Y, Z, o) => o.set(col).multiplyScalar(0.86 + 0.24 * smooth(0, r * h, Y))); };
    p.push(at(tint(finalize(new THREE.CylinderGeometry(0.6, 0.52, 0.17, 26)), '#dd9c48'), 0, y + 0.09, -0.05), at(tint(finalize(new THREE.CylinderGeometry(0.64, 0.64, 0.13, 26)), '#5d331d'), 0, y + 0.25, -0.05), at(tint(hard(new THREE.BoxGeometry(1.0, 0.03, 1.0)), '#ffc93c'), 0, y + 0.33, -0.05, [0, 0.6, 0]));
    const let_ = finalize(new THREE.CylinderGeometry(0.68, 0.68, 0.05, 40, 1)), lp = let_.attributes.position; for (let i = 0; i < lp.count; i++) { const a = Math.atan2(lp.getZ(i), lp.getX(i)); lp.setY(i, lp.getY(i) + Math.sin(a * 11) * 0.035); } let_.computeVertexNormals(); p.push(at(tint(let_, '#6fb544'), 0, y + 0.39, -0.05), at(tint(finalize(new THREE.CylinderGeometry(0.6, 0.6, 0.06, 26)), '#e1432f'), 0, y + 0.45, -0.05), at(bun(0.66, 0.68, '#e3a04a'), 0, y + 0.48, -0.05));
    for (let k = 0; k < 26; k++) { const a = k * 2.4, r = 0.10 + Math.sqrt(k / 26) * 0.42, e = Math.sqrt(1 - (r / 0.66) ** 2) * 0.45; p.push(at(sph(0.022, '#fff3d2', 6, 4), Math.cos(a) * r, y + 0.49 + e, -0.05 + Math.sin(a) * r, [0, a, 0], [1.5, 0.7, 1])); }
    return { geo: merge(p), sign: { tex: () => signBoard('大口汉堡', '#b5402f'), w: 1.2, h: 0.3, y: 1.86, z: 1.29, rx: 0.0 }, light: [0, 1.75, 0.35] };
  },
  drinks() {
    // 大橙子造型果汁亭
    const g = finalize(new THREE.SphereGeometry(0.98, 40, 30)), org = C('#f58a1f'), lt = C('#ffb04a');
    paint(g, (x, y, z, o) => o.copy(org).lerp(lt, fbm(x * 9, y * 9, z * 9, 2, 3) * 0.6 + smooth(-0.3, 0.9, y) * 0.2)); g.translate(0, 1.12, -0.05);
    const p = [stone(cyl(0.92, 0.96, 0.14, null, 30)), g, at(rb(1.18, 0.78, 0.5, '#3a2415', 0.03), 0, 1.0, 0.56), at(rb(1.34, 0.08, 0.36, '#fff3df', 0.03), 0, 0.96, 0.92), at(rb(1.28, 0.10, 0.12, '#ffffff', 0.03), 0, 1.76, 0.80), ...awning(1.36, 0.44, '#3fae6a', '#fff8ea', 7).map((q) => q.translate(0, 1.86, 0.74))];
    for (const x of [-0.62, 0.62]) p.push(at(rb(0.10, 0.86, 0.12, '#ffffff', 0.03), x, 0.98, 0.82));
    p.push(at(wood(cyl(0.05, 0.08, 0.26, null, 9), '#6b4a2b'), 0, 2.04, -0.05, [0.1, 0, 0.15]));
    for (const [a, r] of [[0.4, 1], [2.3, 0.8]]) { const l = finalize(new THREE.SphereGeometry(1, 16, 8)); l.scale(0.15 * r, 0.02, 0.36 * r); p.push(at(tint(l, '#5da63c'), Math.sin(a) * 0.28, 2.24, -0.05 + Math.cos(a) * 0.28, [-0.25, a, 0])); }
    for (let i = 0; i < 4; i++) { const c = ['#f45d5d', '#ffc93c', '#8fd14f', '#6cc4e8'][i]; p.push(at(cyl(0.055, 0.04, 0.17, c, 12), -0.42 + i * 0.15, 1.04, 0.96), at(cyl(0.008, 0.008, 0.12, '#ffffff', 5), -0.40 + i * 0.15, 1.19, 0.96, [0, 0, -0.25])); }
    p.push(at(sph(0.075, '#f58a1f', 12, 9), 0.36, 1.11, 0.95), at(sph(0.075, '#ffd23f', 12, 9), 0.5, 1.11, 0.92));
    return { geo: merge(p), gloss: false, light: [0, 1.6, 0.7] };
  },
  icecream() {
    const p = [];
    p.push(at(rb(1.3, 0.72, 0.74, '#fdeef2', 0.09), 0, 0.42, 0), at(rb(1.34, 0.09, 0.78, '#f58fb0', 0.03), 0, 1.12, 0), at(rb(1.31, 0.12, 0.75, '#f58fb0', 0.02), 0, 0.62, 0));
    for (let i = 0; i < 4; i++) p.push(at(cyl(0.11, 0.11, 0.05, ['#ffd1dc', '#fff3c4', '#c4e8c9', '#8a5a3c'][i], 16), -0.42 + i * 0.28, 1.2, 0.02));
    for (const x of [-0.42, 0.42]) { p.push(at(tint(hard(new THREE.TorusGeometry(0.25, 0.035, 10, 28)), '#4a3b36'), x, 0.28, 0.42)); for (let k = 0; k < 4; k++) p.push(at(rb(0.46, 0.022, 0.022, '#d8c9b8', 0.005, false), x, 0.28, 0.42, [0, 0, k * PI / 4])); }
    p.push(at(cyl(0.022, 0.022, 1.5, '#e8e2da', 8), 0.0, 1.15, -0.22));
    const um = hard(new THREE.ConeGeometry(1.02, 0.42, 10, 1, true)); paint(um, (x, y, z, o) => o.set(Math.floor((Math.atan2(z, x) + PI) / (PI / 5)) % 2 ? '#f58fb0' : '#fffaf2')); p.push(at(um, 0, 2.78, -0.22)); const um2 = um.clone().scale(0.995, 0.98, 0.995); um2.index && um2.setIndex([...um2.index.array].reverse()); p.push(at(um2, 0, 2.78 * 0 - 0.012, 0));
    p.push(at(sph(0.05, '#f58fb0', 10, 8), 0, 3.0, -0.22));
    // 大甜筒
    const cn = hard(new THREE.ConeGeometry(0.17, 0.5, 18, 6)); paint(cn, (x, y, z, o) => o.set(Math.sin(Math.atan2(z, x) * 9 + y * 34) * Math.sin(Math.atan2(z, x) * 9 - y * 34) > 0 ? '#e0a45c' : '#c98a42')); p.push(at(cn, -0.72, 1.42, 0.1, [PI, 0, 0]), at(rb(0.08, 0.7, 0.08, '#e8e2da'), -0.72, 0.5, 0.1));
    p.push(at(sph(0.19, '#ffb3c9', 18, 14), -0.72, 1.74, 0.1), at(sph(0.165, '#fff3d6', 18, 14), -0.72, 1.98, 0.1), at(sph(0.05, '#e5383b', 10, 8), -0.70, 2.17, 0.1));
    return { geo: merge(p) };
  },
  gift() {
    const p = [stone(rb(1.92, 0.14, 1.8, null, 0.04)), ...planks(1.56, 1.45, 0.08, '#f2dfbd', 10).map((g) => g.translate(0, 0.14, 0.58)), ...planks(1.56, 1.45, 0.08, '#f2dfbd', 10).map((g) => g.translate(0, 0.14, -0.72)), ...[-0.76, 0.76].flatMap((x) => planks(1.32, 1.45, 0.08, '#ead3ac', 9).map((g) => g.rotateY(PI / 2).translate(x, 0.14, -0.07)))];
    for (const x of [-0.78, 0.78]) for (const z of [0.6, -0.74]) p.push(at(rb(0.13, 1.5, 0.13, '#9a6238'), x, 0.12, z));
    const roof = gable(1.56, 1.36, 0.95, '#7d4fa0', '#a274c4', 0.18, 7); for (const g of roof) { if (!g.attributes.color) wood(g, '#f2dfbd', 0.05); g.translate(0, 1.58, -0.07); } p.push(...roof);
    p.push(at(rb(0.52, 1.08, 0.06, '#b0563a', 0.04), 0.36, 0.14, 0.63), at(sph(0.03, '#ffd23f', 8, 6), 0.54, 0.68, 0.68), at(rb(0.7, 0.06, 0.34, '#c9b08a', 0.02), 0.36, 0.1, 0.84));
    const w1 = win(0.62, 0.62, -0.36, 0.62, 0.63), w2 = win(0.34, 0.34, 0, 1.84, 0.70); p.push(...w1.frame, ...w2.frame, ...flowerBox(-0.36, 0.42, 0.72, 0.64), ...awning(0.86, 0.34, '#f2b134', '#fff7e6', 5).map((g) => g.translate(-0.36, 1.46, 0.62)));
    p.push(at(rb(0.24, 0.7, 0.24, '#b06a4c', 0.02), -0.5, 2.0, -0.42), at(rb(0.3, 0.07, 0.3, '#8f4f38', 0.02), -0.5, 2.68, -0.42));
    // 门口礼物堆
    for (const [x, z, s, a, b] of [[0.86, 0.8, 0.3, '#e5533f', '#fff3d6'], [0.98, 0.62, 0.22, '#3f9fd6', '#ffd23f'], [0.88, 0.76, 0.18, '#59b36a', '#fff']]) { const y = s === 0.18 ? 0.43 : 0.13; p.push(at(rb(s, s, s, a, 0.015), x - 0.1, y, z), at(rb(s * 1.02, s * 1.01, s * 0.2, b, 0.005), x - 0.1, y, z), at(rb(s * 0.2, s * 1.01, s * 1.02, b, 0.005), x - 0.1, y, z)); }
    return { geo: merge(p), panes: [w1.pane, w2.pane], sign: { tex: () => signBoard('动物纪念馆', '#7d4fa0'), w: 1.3, h: 0.30, y: 1.64, z: 0.86 }, light: [0, 1.4, 0.7] };
  },
  restroom() {
    const p = [stone(rb(1.92, 0.14, 1.8, null, 0.04))], R = rng(4);
    for (let r = 0; r < 9; r++) for (const [L, fz, rot] of [[1.6, 0.6, 0], [1.6, -0.74, 0], [1.34, 0.8, PI / 2], [1.34, -0.8, PI / 2]]) { const n = Math.round(L / 0.27); for (let i = 0; i < n; i++) { const g = rb(L / n * 0.96, 0.165, 0.1, '#' + C('#e9dccb').multiplyScalar(0.86 + R() * 0.2).getHexString(), 0.02); g.translate(-L / 2 + L / n * (i + 0.5), 0, 0); if (rot) { g.rotateY(rot); g.translate(fz, 0.14 + r * 0.172, -0.07); } else g.translate(0, 0.14 + r * 0.172, fz); p.push(g); } }
    const roof = gable(1.62, 1.44, 0.6, '#4d7f95', '#79a9bb', 0.2, 5); for (const g of roof) { if (!g.attributes.color) tint(g, '#e9dccb'); g.translate(0, 1.68, -0.07); } p.push(...roof);
    p.push(at(rb(0.52, 1.26, 0.08, '#3f7fb0', 0.03), -0.42, 0.14, 0.64), at(rb(0.52, 1.26, 0.08, '#d0607a', 0.03), 0.42, 0.14, 0.64), at(sph(0.025, '#ffe7a6', 8, 6), -0.24, 0.74, 0.7), at(sph(0.025, '#ffe7a6', 8, 6), 0.24, 0.74, 0.7), ...flowerBox(0, 0.14, 0.78, 0.26));
    return { geo: merge(p), signs: [{ tex: () => signTexture(128, 128, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 28, 14, 0, 7); g.fill(); g.beginPath(); g.roundRect(44, 46, 40, 40, 10); g.fill(); g.fillRect(48, 80, 13, 38); g.fillRect(67, 80, 13, 38); }), w: 0.26, h: 0.26, x: -0.42, y: 1.02, z: 0.69, tr: 1 }, { tex: () => signTexture(128, 128, (g) => { g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 28, 14, 0, 7); g.fill(); g.beginPath(); g.moveTo(64, 42); g.lineTo(94, 92); g.lineTo(34, 92); g.fill(); g.fillRect(50, 88, 11, 30); g.fillRect(67, 88, 11, 30); }), w: 0.26, h: 0.26, x: 0.42, y: 1.02, z: 0.69, tr: 1 }], light: [0, 1.55, 0.75] };
  },
  clinic() {
    const p = [stone(rb(1.94, 0.14, 1.84, null, 0.04)), at(rb(1.64, 1.6, 1.4, '#f6f8f7', 0.05), 0, 0.14, -0.08), at(rb(1.67, 0.34, 1.43, '#7cc4bb', 0.04), 0, 0.14, -0.08)];
    const roof = gable(1.64, 1.4, 0.72, '#4fa79c', '#7cc4bb', 0.18, 6); for (const g of roof) { if (!g.attributes.color) tint(g, '#f6f8f7'); g.translate(0, 1.74, -0.08); } p.push(...roof);
    p.push(at(rb(0.56, 1.14, 0.06, '#e9f3f1', 0.03), 0.34, 0.14, 0.63), at(rb(0.44, 0.5, 0.07, '#9ed3e6', 0.02), 0.34, 0.66, 0.63)); const w1 = win(0.52, 0.5, -0.42, 0.72, 0.64); p.push(...w1.frame, ...flowerBox(-0.42, 0.52, 0.72, 0.52));
    p.push(at(rb(0.46, 0.15, 0.06, '#e5533f', 0.02, false), 0, 2.08, 0.70), at(rb(0.15, 0.46, 0.06, '#e5533f', 0.02, false), 0, 2.08, 0.70));
    return { geo: merge(p), panes: [w1.pane], sign: { tex: () => signBoard('动物诊所', '#3f978c'), w: 1.2, h: 0.28, y: 1.58, z: 0.68 }, light: [0, 1.4, 0.8] };
  },
  bench() {
    const p = [];
    for (const x of [-0.6, 0.6]) { const g = tube([new V3(x, 0, 0.26), new V3(x, 0.22, 0.2), new V3(x, 0.42, 0.22), new V3(x, 0.44, -0.05), new V3(x, 0.5, -0.2), new V3(x, 0.92, -0.32)], 0.024, 26, 8); p.push(tint(g, '#33393d')); p.push(tint(tube([new V3(x, 0, -0.3), new V3(x, 0.2, -0.22), new V3(x, 0.43, -0.12)], 0.024, 12, 8), '#33393d')); p.push(tint(tube([new V3(x, 0.44, 0.2), new V3(x, 0.66, 0.2), new V3(x, 0.68, -0.05), new V3(x, 0.66, -0.24)], 0.02, 14, 8), '#33393d')); }
    for (let k = 0; k < 5; k++) p.push(at(rb(1.5, 0.035, 0.085, k % 2 ? '#a8703f' : '#b57c49', 0.012), 0, 0.445, 0.21 - k * 0.095)); for (let k = 0; k < 4; k++) p.push(at(rb(1.5, 0.082, 0.032, k % 2 ? '#a8703f' : '#b57c49', 0.012), 0, 0.55 + k * 0.095, -0.215 - k * 0.026, [-0.26, 0, 0]));
    return { geo: merge(p) };
  },
  bin() {
    const p = []; for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2; p.push(at(rb(0.10, 0.72, 0.035, i % 2 ? '#5c8a56' : '#6b9a62', 0.012), Math.sin(a) * 0.235, 0.04, Math.cos(a) * 0.235, [0, a, 0])); }
    p.push(at(cyl(0.22, 0.22, 0.7, '#2b3230', 16), 0, 0.03, 0), at(tint(hard(new THREE.TorusGeometry(0.245, 0.018, 8, 26).rotateX(PI / 2)), '#39443f'), 0, 0.2, 0), at(tint(hard(new THREE.TorusGeometry(0.245, 0.018, 8, 26).rotateX(PI / 2)), '#39443f'), 0, 0.62, 0));
    const lid = finalize(new THREE.SphereGeometry(0.28, 22, 10, 0, 6.3, 0, PI / 2)); lid.scale(1, 0.55, 1); p.push(at(tint(lid, '#39443f'), 0, 0.86, 0)); for (const a of [0.6, 2.7, 4.8]) p.push(at(cyl(0.012, 0.012, 0.13, '#39443f', 6), Math.sin(a) * 0.22, 0.75, Math.cos(a) * 0.22));
    return { geo: merge(p) };
  },
  lamp() {
    const k = '#2c3438', p = [cyl(0.15, 0.19, 0.10, k, 14), at(cyl(0.09, 0.13, 0.22, k, 14), 0, 0.1, 0), at(cyl(0.032, 0.048, 2.55, k, 12), 0, 0.3, 0), at(tint(hard(new THREE.TorusGeometry(0.055, 0.02, 8, 18).rotateX(PI / 2)), k), 0, 1.2, 0), at(tint(hard(new THREE.TorusGeometry(0.05, 0.018, 8, 18).rotateX(PI / 2)), k), 0, 2.6, 0)], ex = [];
    for (const s of [-1, 1]) { p.push(tint(tube([new V3(0, 2.62, 0), new V3(s * 0.2, 2.86, 0), new V3(s * 0.42, 2.86, 0), new V3(s * 0.44, 2.72, 0)], 0.018, 18, 7), k), at(tint(hard(new THREE.ConeGeometry(0.17, 0.12, 6)), k), s * 0.44, 2.70, 0), at(cyl(0.085, 0.07, 0.03, k, 6), s * 0.44, 2.36, 0)); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + 0.52; p.push(at(rb(0.012, 0.28, 0.012, k, 0.003), s * 0.44 + Math.cos(a) * 0.105, 2.38, Math.sin(a) * 0.105)); } ex.push(new THREE.Mesh(hard(new THREE.CylinderGeometry(0.105, 0.078, 0.26, 6)).translate(s * 0.44, 2.52, 0), matLampOn)); }
    p.push(at(tint(hard(new THREE.ConeGeometry(0.04, 0.16, 8)), k), 0, 2.9, 0));
    return { geo: merge(p), extra: ex, light: [0, 2.5, 0], pool: 3.6 };
  },
  lantern() {
    // 中式灯笼串：两根竹竿拉起一串灯笼
    const p = [], ex = [], red = new THREE.MeshStandardMaterial({ color: 0xd9341f, emissive: 0xff4a1c, emissiveIntensity: 0, roughness: 0.6 }); red.userData.lantern = true;
    for (const x of [-0.85, 0.85]) p.push(wood(tube([new V3(x, 0, 0), new V3(x * 1.02, 1.4, 0), new V3(x * 0.96, 2.8, 0)], 0.04, 12, 8), '#7f9a4c'), at(stone(cyl(0.13, 0.16, 0.14, null, 10)), x, 0, 0));
    p.push(tint(tube([new V3(-0.82, 2.72, 0), new V3(-0.4, 2.5, 0), new V3(0, 2.42, 0), new V3(0.4, 2.5, 0), new V3(0.82, 2.72, 0)], 0.008, 24, 5), '#5a3a28'));
    for (const [x, y, s] of [[-0.55, 2.24, 0.85], [0, 2.10, 1.05], [0.55, 2.24, 0.85]]) { const b = finalize(new THREE.SphereGeometry(0.17 * s, 20, 14)); b.scale(1.12, 0.9, 1.12); ex.push(new THREE.Mesh(b.translate(x, y, 0), red)); p.push(at(cyl(0.07 * s, 0.07 * s, 0.035, '#e8b93f', 12), x, y + 0.135 * s, 0), at(cyl(0.07 * s, 0.07 * s, 0.035, '#e8b93f', 12), x, y - 0.17 * s, 0), at(cyl(0.004, 0.028 * s, 0.17 * s, '#e8b93f', 8), x, y - 0.33 * s, 0)); }
    return { geo: merge(p), extra: ex, light: [0, 2.1, 0], pool: 3.0, lantern: red };
  },
  edu() {
    const p = [at(rb(0.09, 1.7, 0.09, '#7a5334'), -0.62, 0, -0.03), at(rb(0.09, 1.7, 0.09, '#7a5334'), 0.62, 0, -0.03), at(rb(1.3, 0.92, 0.06, '#8f6540', 0.02), 0, 0.62, 0, [-0.1, 0, 0])]; const roof = gable(1.42, 0.5, 0.2, '#5c7a3a', '#7d9c52', 0.08, 2); for (const g of roof) { if (!g.attributes.color) tint(g, '#8f6540'); g.translate(0, 1.66, -0.04); } p.push(...roof);
    return { geo: merge(p), sign: { tex: () => signTexture(512, 384, (g, w, h) => { g.fillStyle = '#fbf4e2'; g.fillRect(0, 0, w, h); g.fillStyle = '#3f6b45'; g.fillRect(0, 0, w, 76); g.fillStyle = '#fff'; g.font = `700 46px ${FONT}`; g.textAlign = 'center'; g.fillText('认识新朋友', w / 2, 54); g.fillStyle = '#d6e6c4'; g.beginPath(); g.roundRect(24, 98, 218, 260, 16); g.fill(); g.fillStyle = '#6b8f56'; const paw = (x, y, s) => { g.beginPath(); g.ellipse(x, y + 14 * s, 26 * s, 22 * s, 0, 0, 7); g.fill(); for (const [a, b] of [[-28, -14], [-10, -28], [12, -28], [30, -14]]) { g.beginPath(); g.ellipse(x + a * s, y + b * s, 9 * s, 12 * s, a / 90, 0, 7); g.fill(); } }; paw(133, 226, 2.1); g.fillStyle = '#c9b78f'; for (let i = 0; i < 7; i++) g.fillRect(268, 110 + i * 35, 214 - (i % 3) * 38, 13); }), w: 1.16, h: 0.8, y: 1.085, z: 0.075, rx: -0.1 } };
  },
  photospot() {
    const p = [stone(rb(1.7, 0.10, 0.7, null, 0.04))], h = new THREE.Shape(); h.moveTo(0, 0.25); h.bezierCurveTo(-1.35, 1.15, -0.95, 2.35, 0, 1.75); h.bezierCurveTo(0.95, 2.35, 1.35, 1.15, 0, 0.25); const q = new THREE.Path(); q.moveTo(0, 0.52); q.bezierCurveTo(-1.02, 1.22, -0.78, 2.02, 0, 1.50); q.bezierCurveTo(0.78, 2.02, 1.02, 1.22, 0, 0.52); h.holes.push(q);
    const g = hard(new THREE.ExtrudeGeometry(h, { depth: 0.12, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, curveSegments: 22 })); p.push(tint(g.translate(0, 0.02, -0.06), '#f0667f')); const R = rng(8);
    for (let i = 0; i < 60; i++) { const t = R() * 6.28, x = 16 * Math.sin(t) ** 3 / 17 * 0.92, y = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17 * 0.82 + 1.24; p.push(at(sph(0.045 + R() * 0.035, R() < 0.3 ? '#6fa046' : ['#ffffff', '#ffd1dc', '#ffe08a'][Math.floor(R() * 3)], 8, 6), x + (R() - 0.5) * 0.12, y, 0.09 + R() * 0.05)); }
    return { geo: merge(p) };
  },
  fountain() {
    const lat = (pts, seg = 40) => finalize(new THREE.LatheGeometry(pts.map((q) => new THREE.Vector2(...q)), seg)); const p = [stone(lat([[0, 0], [0.97, 0], [0.99, 0.06], [0.93, 0.10], [0.93, 0.34], [0.99, 0.38], [0.98, 0.46], [0.84, 0.46], [0.82, 0.14], [0, 0.12]]), '#d3c9b6', '#a89e8c'), stone(lat([[0, 0.12], [0.24, 0.12], [0.13, 0.32], [0.09, 0.62], [0.15, 0.86], [0.44, 0.98], [0.50, 1.06], [0.46, 1.09], [0.10, 1.02], [0.055, 1.24], [0.09, 1.36], [0.22, 1.43], [0.24, 1.48], [0.05, 1.45], [0.04, 1.6], [0, 1.64]]), '#d3c9b6', '#a89e8c')];
    const wm = new THREE.MeshStandardMaterial({ color: 0x4f9fbe, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.8 }), ex = [];
    for (const [r, y] of [[0.84, 0.38], [0.45, 1.065], [0.21, 1.46]]) ex.push(new THREE.Mesh(new THREE.CircleGeometry(r, 30).rotateX(-PI / 2).translate(0, y, 0), wm));
    return { geo: merge(p), extra: ex, spray: true };
  },
  feeder() {
    const p = []; for (const x of [-0.62, 0.62]) for (const s of [-1, 1]) p.push(at(wood(cyl(0.04, 0.05, 0.95, null, 8), '#7a5334'), x, 0, s * 0.02, [s * 0.32, 0, 0]));
    p.push(...planks(1.4, 0.05, 0.62, '#9a6d42', 1), at(rb(1.46, 0.2, 0.05, '#8f6540'), 0, 0.24, 0.32, [0.25, 0, 0]), at(rb(1.46, 0.2, 0.05, '#8f6540'), 0, 0.24, -0.32, [-0.25, 0, 0]), at(rb(0.05, 0.2, 0.62, '#8f6540'), 0.7, 0.24, 0), at(rb(0.05, 0.2, 0.62, '#8f6540'), -0.7, 0.24, 0)); p[4].translate(0, 0.22, 0);
    const R = rng(3), f = []; f.push(at(paint(lump(1, 3, 0.35, 3, 4), (x, y, z, o) => o.set('#d8b75a').lerp(C('#9d8437'), fbm(x * 9, y * 9, z * 9, 2, 1))), 0, 0, 0, [0, 0, 0], [0.62, 0.22, 0.26])); for (let i = 0; i < 70; i++) f.push(at(rb(0.26 + R() * 0.16, 0.007, 0.012, R() < 0.5 ? '#e6cc74' : '#b8a04a', 0.002, false), (R() - 0.5) * 1.1, 0.06 + R() * 0.16, (R() - 0.5) * 0.44, [R() - 0.5, R() * 6, (R() - 0.5) * 0.9])); for (let i = 0; i < 9; i++) f.push(at(sph(0.05, ['#e5533f', '#f0932b', '#7fb344'][i % 3], 9, 7), (R() - 0.5) * 0.9, 0.2, (R() - 0.5) * 0.3));
    const fm = mesh(merge(f)); fm.position.y = 0.36; return { geo: merge(p), extra: [fm], level: fm };
  },
  trough() {
    const R = rng(6), p = []; for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; p.push(at(stone(lump(0.17, 2, 0.35, 5, i)), Math.cos(a) * 0.68, 0.14 + R() * 0.04, Math.sin(a) * 0.42, [R(), R() * 6, R()], [1, 0.95, 1])); } p.push(at(tint(hard(new THREE.CircleGeometry(1, 24).rotateX(-PI / 2)), '#5b6a62'), 0, 0.06, 0, [0, 0, 0], [0.62, 1, 0.38]));
    const wm = new THREE.Mesh(new THREE.CircleGeometry(1, 30).rotateX(-PI / 2).scale(0.63, 1, 0.39), new THREE.MeshStandardMaterial({ color: 0x3f8fa8, roughness: 0.04, metalness: 0.25, transparent: true, opacity: 0.86 })); wm.position.y = 0.22; return { geo: merge(p), extra: [wm], level: wm, levelMin: 0.08, levelMax: 0.22 };
  },
  shelter() {
    const p = []; for (const x of [-0.86, 0.86]) for (let i = 0; i < 7; i++) p.push(at(wood(cyl(0.095, 0.105, 1.18 + (i % 2) * 0.05, null, 9), i % 2 ? '#8a6340' : '#9a7049'), x, 0, -0.75 + i * 0.25)); for (let i = 0; i < 8; i++) p.push(at(wood(cyl(0.10, 0.11, 1.22, null, 9), i % 2 ? '#8a6340' : '#9a7049'), -0.75 + i * 0.215, 0, -0.84)); for (const x of [-0.66, 0.66]) p.push(at(wood(cyl(0.10, 0.11, 1.2, null, 9), '#7d5838'), x, 0, 0.82)); p.push(at(wood(cyl(0.07, 0.07, 1.9, null, 9, false), '#7d5838'), 0, 1.2, 0.82, [0, 0, PI / 2]));
    p.push(at(paint(lump(1, 3, 0.2, 3, 2), (x, y, z, o) => o.set('#d9bd72').lerp(C('#a88b43'), fbm(x * 8, y * 8, z * 8, 2, 1))), 0, 0.02, 0, [0, 0, 0], [0.8, 0.10, 0.78]));
    // 茅草顶：多层草片
    const rf = gable(1.86, 1.86, 0.92, '#cfae66', '#97793a', 0.24, 9); for (const g of rf) { if (!g.attributes.color) wood(g, '#8a6340', 0.2); g.translate(0, 1.2, 0); } p.push(...rf);
    const R = rng(12); for (const s of [1, -1]) for (let i = 0; i < 46; i++) p.push(at(rb(0.035, 0.30, 0.02, R() < 0.5 ? '#d8ba74' : '#a5853f', 0.006, false), -1.14 + i * 0.05 + R() * 0.02, 1.17 + R() * 0.05, s * 1.17, [s * 0.35 + R() * 0.1, 0, (R() - 0.5) * 0.3]));
    p.push(at(wood(cyl(0.10, 0.10, 2.36, null, 10, false), '#a8863f'), 0, 2.15, 0, [0, 0, PI / 2]));
    return { geo: merge(p) };
  },
  toy() {
    const g = finalize(new THREE.IcosahedronGeometry(0.38, 5)); const a = C('#e5533f'), b = C('#fff6e6'), c = C('#3f8fd6'), y = C('#ffc93c'); paint(g, (X, Y, Z, o) => { const n = Math.atan2(Z, X) + PI, k = Math.floor(n / (PI / 3)); o.copy(k % 3 === 0 ? a : k % 3 === 1 ? b : c); if (Math.abs(Y) > 0.33) o.copy(y); }); g.translate(0, 0.38, 0); return { geo: g, ball: true, mat: matVCGloss };
  },
  log() {
    const p = [], w = (pts, r, c = '#8a6442') => p.push(wood(tube(pts.map((q) => new V3(...q)), r, 18, 9), c, 0.22, 7)); w([[-0.72, 0, -0.45], [-0.7, 0.9, -0.42], [-0.62, 1.9, -0.36]], (t) => 0.12 - t * 0.03); w([[0.68, 0, -0.4], [0.7, 0.8, -0.38], [0.62, 1.55, -0.3]], (t) => 0.12 - t * 0.03); w([[-0.95, 1.18, -0.4], [0, 1.26, -0.36], [0.98, 1.16, -0.34]], 0.085); w([[-0.7, 1.62, -0.38], [0.1, 1.05, 0.25], [0.7, 0.05, 0.75]], (t) => 0.08 + t * 0.03); w([[-0.85, 0.14, 0.55], [0, 0.17, 0.62], [0.85, 0.13, 0.5]], 0.15, '#75563a'); w([[-0.62, 1.7, -0.36], [-0.3, 2.05, -0.2]], (t) => 0.05 - t * 0.03);
    p.push(...planks(0.86, 0.05, 0.62, '#a9794c', 5).map((g) => g.translate(0.15, 1.30, -0.36))); for (const [x, y] of [[-0.2, 1.2], [0.45, 1.24]]) { p.push(tint(tube([new V3(x, y, -0.34), new V3(x + 0.02, y - 0.4, -0.2), new V3(x, y - 0.75, -0.24)], 0.018, 12, 6), '#c9b07c'), at(sph(0.06, '#c9b07c', 9, 7), x, y - 0.78, -0.24)); } return { geo: merge(p) };
  },
  mud() {
    const g = paint(lump(1, 5, 0.25, 1.6, 6), (x, y, z, o) => o.set('#5a3d28').lerp(C('#7a5638'), smooth(0.45, 0.7, fbm(x * 5, y * 5, z * 5, 3, 2)))); xf(g, [0, 0.0, 0], [0, 0, 0], [0.98, 0.10, 0.94]); const w = new THREE.Mesh(new THREE.CircleGeometry(0.74, 30).rotateX(-PI / 2).translate(0, 0.092, 0), new THREE.MeshStandardMaterial({ color: 0x4a301e, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.88 })); const p = [g]; for (let i = 0; i < 9; i++) p.push(at(stone(lump(0.12, 1, 0.3, 5, i)), Math.cos(i * 0.7) * 0.92, 0.05, Math.sin(i * 0.7) * 0.88)); return { geo: merge(p), extra: [w] };
  },
  slide() {
    const p = [], ic = (g) => paint(g, (x, y, z, o, nx, ny) => o.set('#8cc6e6').lerp(C('#f3fbff'), smooth(-0.3, 0.9, ny) * 0.7 + fbm(x * 4, y * 4, z * 4, 2, 3) * 0.3)); p.push(at(ic(rb(0.86, 1.05, 0.7, null, 0.1)), 0, 0, -0.55), at(ic(rb(0.8, 0.7, 0.3, null, 0.08)), 0, 0, -0.98), at(ic(rb(0.8, 0.35, 0.3, null, 0.08)), 0, 0, -1.0 + 0.0)); const s = finalize(new THREE.BoxGeometry(0.72, 0.12, 1.5, 8, 1, 22)), P = s.attributes.position; for (let i = 0; i < P.count; i++) { const t = P.getZ(i) / 1.5 + 0.5, x = P.getX(i); P.setY(i, P.getY(i) + 1.02 * (1 - t) ** 1.8 + 0.06 + (x / 0.36) ** 4 * 0.10); } s.computeVertexNormals(); p.push(at(ic(s), 0, 0, 0.42)); for (const x of [-0.6, 0.62]) p.push(at(ic(lump(0.22, 2, 0.35, 3, x * 10)), x, 0.08, 0.1)); return { geo: merge(p), mat: matVCGloss };
  },
  statue() {
    const p = [stone(rb(1.1, 0.22, 1.1, null, 0.03)), at(stone(rb(0.8, 0.62, 0.8, null, 0.03)), 0, 0.22, 0), at(stone(rb(0.92, 0.09, 0.92, null, 0.02)), 0, 0.84, 0)]; return { geo: merge(p), figure: 'grandma', sign: { tex: () => textTexture([{ t: '沈秋禾', font: `700 50px ${FONT}` }, { t: '把园子还给它们', font: `400 30px ${FONT}` }], { w: 512, h: 256, bg: '#8c6d3a', fg: '#fff3cf', border: '#e9cf8a' }), w: 0.56, h: 0.3, y: 0.53, z: 0.405 } };
  },
  ruin() {
    const p = [], R = rng(31); for (let i = 0; i < 9; i++) p.push(at(rb(0.5 + R() * 0.8, 0.07, 0.14, R() < 0.5 ? '#7a6a58' : '#8f7c64', 0.01), (R() - 0.5) * 1.1, 0.04 + i * 0.05, (R() - 0.5) * 1.1, [(R() - 0.5) * 0.5, R() * 6, (R() - 0.5) * 0.5])); for (let i = 0; i < 6; i++) p.push(at(stone(lump(0.18 + R() * 0.12, 1, 0.4, 4, i)), (R() - 0.5) * 1.4, 0.08, (R() - 0.5) * 1.4)); p.push(at(rb(0.12, 1.1, 0.12, '#6e5d4b'), -0.5, 0, -0.4, [0.1, 0, 0.25]), at(rb(0.9, 0.5, 0.05, '#96876f', 0.01), 0.1, 0.35, 0.3, [0.5, 0.4, 0.2])); return { geo: merge(p) };
  },
};
export const BLD_KEYS = Object.keys(BLD);

// ---------- 喷泉水花 ----------
let sprayMat = null;
export const sprayTime = { value: 0 };
function spray() {
  sprayMat ||= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: sprayTime }, vertexShader: 'attribute vec4 aR; uniform float uTime; varying float vA; varying vec2 vU; void main(){ float t = fract(uTime * (0.75 + aR.w * 0.2) + aR.x); float a = aR.y * 6.283; float up = aR.z < 0.5 ? 1.0 : 0.0; vec3 p = up > 0.5 ? vec3(cos(a) * t * 0.26, 1.6 + t * 1.7 - t * t * 2.5, sin(a) * t * 0.26) : vec3(cos(a) * (0.46 + t * 0.20), 1.07 - t * t * 0.70, sin(a) * (0.46 + t * 0.20)); vA = 1.0 - t * 0.7; vU = position.xy * 2.0; vec4 m = modelViewMatrix * vec4(p, 1.0); m.xy += position.xy * (0.035 + aR.w * 0.045); gl_Position = projectionMatrix * m; }', fragmentShader: 'varying float vA; varying vec2 vU; void main(){ float d = length(vU); if (d > 1.0) discard; gl_FragColor = vec4(vec3(0.86, 0.95, 1.0), (1.0 - d) * vA * 0.75); }' });
  const g = new THREE.InstancedBufferGeometry(), R = rng(2), n = 260, a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = R(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2]); g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
  const m = new THREE.Mesh(g, sprayMat); m.frustumCulled = false; m.raycast = () => {}; return m;
}

const cache = new Map();
export const lanternMats = new Set();
let figureFn = null;
export function setFigureBuilder(f) { figureFn = f; }
export function buildBuilding(type) {
  let def = cache.get(type);
  if (!def) {
    def = BLD[type]();
    def.signsT = (def.signs || (def.sign ? [def.sign] : [])).map((s) => ({ ...s, map: s.tex() }));
    cache.set(type, def);
  }
  const g = new THREE.Group(), out = { group: g };
  g.add(mesh(def.geo, def.mat || matVC));
  for (const e of def.extra || []) { const c = e.clone(); c.castShadow = false; g.add(c); if (e === def.level) out.level = c; }
  if (def.lantern) lanternMats.add(def.lantern);
  for (const q of def.panes || []) g.add(new THREE.Mesh(q, matWindow));
  for (const s of def.signsT) { const m = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), fadeable(new THREE.MeshStandardMaterial({ map: s.map, roughness: 0.6, transparent: true, alphaTest: 0.1 }))); m.position.set(s.x || 0, s.y, s.z); if (s.rx) m.rotation.x = s.rx; g.add(m); }
  if (def.spray) g.add(spray());
  if (def.figure && figureFn) { const f = figureFn(def.figure); if (f) { f.position.y = 0.93; g.add(f); } }
  out.light = def.light; out.pool = def.pool; if (def.ball) out.ball = g.children[0];
  out.levelMin = def.levelMin; out.levelMax = def.levelMax;
  g.traverse((o) => { o.userData.pickRoot = g; });
  return out;
}

// ---------- 围栏：木 / 石 / 玻璃 ----------
export function buildFence(edges, style = 'wood') {
  const parts = [], glass = [], posts = new Set(), S = (x, z) => Math.floor(x * 13 + z * 7);
  for (const e of edges) {
    const len = Math.hypot(e.x2 - e.x1, e.z2 - e.z1), ang = Math.atan2(e.z2 - e.z1, e.x2 - e.x1), mx = (e.x1 + e.x2) / 2, mz = (e.z1 + e.z2) / 2;
    const put = (g, y = 0, dx = 0, dz = 0, r = [0, 0, 0]) => { xf(g, [dx, y, dz], r); xf(g, [mx, 0, mz], [0, -ang, 0]); return g; };
    for (const [x, z] of [[e.x1, e.z1], [e.x2, e.z2]]) {
      const k = x.toFixed(2) + ',' + z.toFixed(2); if (posts.has(k)) continue; posts.add(k);
      if (style === 'stone') { parts.push(at(stone(rb(0.42, 1.05, 0.42, null, 0.04)), x, 0, z), at(stone(rb(0.5, 0.09, 0.5, null, 0.03), '#bdb3a2', '#968d7f'), x, 1.05, z), at(stone(finalize(new THREE.SphereGeometry(0.13, 14, 10)), '#bdb3a2', '#968d7f'), x, 1.26, z)); } else if (style === 'glass') parts.push(at(rb(0.09, 1.5, 0.09, '#4b5a5e', 0.02), x, 0, z), at(rb(0.13, 0.04, 0.13, '#8fa3a8', 0.01), x, 1.5, z));
      else { const g = wood(cyl(0.075, 0.095, 1.42 + ((S(x, z) % 5) * 0.012), null, 9), '#7f5c3c', 0.25, 6); parts.push(at(g, x, 0, z), at(wood(finalize(new THREE.SphereGeometry(0.078, 10, 6)), '#94704c'), x, 1.43, z, [0, 0, 0], [1, 0.5, 1])); }
    }
    if (e.gate) {
      for (const s of [-1, 1]) parts.push(put(wood(cyl(0.10, 0.13, 2.45, null, 10), '#6b4a30', 0.2), 0, s * len * 0.43)); parts.push(put(wood(cyl(0.09, 0.09, len * 1.12, null, 10, false), '#6b4a30', 0.2), 2.34, 0, 0, [0, 0, PI / 2])); const roof = gable(len * 0.94, 0.5, 0.26, '#a45a3a', '#c27a52', 0.1, 2); for (const g of roof) { if (!g.attributes.color) tint(g, '#8f6540'); parts.push(put(g, 2.42)); }
      for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) parts.push(put(rb(len * 0.088, 1.15, 0.05, i % 2 ? '#9a6d42' : '#a87a4c', 0.012), 0.12, s * (len * 0.05 + i * len * 0.094))); parts.push(put(rb(len * 0.37, 0.08, 0.07, '#7a5334', 0.012), 0.34, s * len * 0.195), put(rb(len * 0.37, 0.08, 0.07, '#7a5334', 0.012), 0.95, s * len * 0.195)); }
      continue;
    }
    if (style === 'stone') { const R = rng(S(mx, mz) + 5); for (let r = 0; r < 4; r++) { let x = -len / 2 + 0.2; while (x < len / 2 - 0.22) { const w = Math.min(0.22 + R() * 0.24, len / 2 - 0.2 - x); if (w > 0.06) parts.push(put(stone(rb(w * 0.96, 0.17, 0.26 + R() * 0.05, null, 0.04), R() < 0.5 ? '#a59c8c' : '#b5a68f', '#7d766b'), r * 0.172, x + w / 2)); x += w; } } parts.push(put(stone(rb(len - 0.36, 0.08, 0.36, null, 0.025), '#bdb3a2', '#968d7f'), 0.69)); parts.push(put(rb(len - 0.3, 0.05, 0.05, '#3c4448', 0.015), 1.04)); for (let i = 1; i < 6; i++) parts.push(put(cyl(0.013, 0.013, 0.3, '#3c4448', 6), 0.76, -len / 2 + (i / 6) * len)); } else if (style === 'glass') { parts.push(put(stone(rb(len, 0.22, 0.2, null, 0.03)), 0), put(rb(len, 0.05, 0.07, '#4b5a5e', 0.012), 1.42)); glass.push(put(hard(new THREE.BoxGeometry(len * 0.95, 1.2, 0.025)), 0.82)); } else {
      const R = rng(S(mx, mz) + 3);
      for (const y of [0.40, 0.80, 1.20]) parts.push(put(wood(finalize(new THREE.CylinderGeometry(0.045, 0.052, len, 8)), R() < 0.5 ? '#a37c55' : '#94704c', 0.25, 6), y + (R() - 0.5) * 0.03, 0, 0.0, [0, 0, PI / 2 + (R() - 0.5) * 0.02]));
      parts.push(put(wood(cyl(0.05, 0.06, 1.3, null, 8), '#866242', 0.25, 6), 0, 0));
    }
  }
  if (!parts.length) return null;
  const m = mesh(merge(parts)); if (glass.length) { const gm = new THREE.Mesh(merge(glass), matGlass); gm.renderOrder = 3; gm.raycast = () => {}; m.add(gm); } return m;
}

// ---------- 小物件 ----------
let lit = null;
export function litterGeo(i) { lit ||= [tint(xf(lump(0.07, 1, 0.5, 6, 1), [0, 0.05, 0]), '#f1efe6'), merge([tint(xf(cyl(0.05, 0.038, 0.13, null, 12, false), [0, 0.045, 0], [PI / 2, 0, 0.4]), '#e5533f'), tint(xf(cyl(0.006, 0.006, 0.15, null, 5, false), [0.05, 0.05, 0.09], [PI / 2, 0, 0.7]), '#ffffff')]), tint(xf(rb(0.17, 0.02, 0.12, null, 0.008), [0, 0.01, 0], [0, 0.6, 0]), '#d9a066')]; return lit[i % 3]; }
let poop = null;
export function getPoopGeo() { if (!poop) { const p = []; for (let k = 0; k < 5; k++) p.push(xf(lump(0.075 + (k % 2) * 0.02, 2, 0.3, 7, k), [Math.cos(k * 1.4) * 0.09, 0.05, Math.sin(k * 1.4) * 0.09])); p.push(xf(lump(0.08, 2, 0.3, 7, 9), [0, 0.12, 0])); poop = tint(merge(p), '#4f3520'); } return poop; }

// ---------- 入口大门 ----------
export function buildEntrance() {
  const g = new THREE.Group(), p = [], R = rng(9);
  for (const s of [-1, 1]) {
    for (let r = 0; r < 13; r++) { const w = 1.5 - r * 0.012; for (const [dx, dz] of [[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]]) p.push(at(stone(rb(w / 2 - 0.02, 0.36, w / 2 - 0.02, null, 0.05), ['#a89a84', '#b8a88e', '#998d7a'][Math.floor(R() * 3)], '#7b7264'), s * 4.3 + dx, r * 0.365, dz)); }
    p.push(at(stone(rb(1.86, 0.22, 1.86, null, 0.05), '#c2b69f', '#998d7a'), s * 4.3, 4.74, 0));
    const rf = gable(1.7, 1.7, 0.8, '#3f6b45', '#5f8f5c', 0.25, 5); for (const q of rf) { if (!q.attributes.color) tint(q, '#d6c39c'); p.push(q.translate(s * 4.3, 4.96, 0)); }
    // 售票亭
    p.push(at(stone(rb(2.5, 0.18, 2.2, null, 0.05)), s * 7.7, 0, 0), ...planks(2.1, 2.0, 0.09, '#e9d3a8', 12).map((q) => q.translate(s * 7.7, 0.18, 0.86)), ...planks(2.1, 2.0, 0.09, '#e9d3a8', 12).map((q) => q.translate(s * 7.7, 0.18, -0.86)), ...[-1, 1].flatMap((t) => planks(1.72, 2.0, 0.09, '#dfc697', 10).map((q) => q.rotateY(PI / 2).translate(s * 7.7 + t * 1.02, 0.18, 0))), at(rb(1.4, 0.92, 0.14, '#3a2a1e', 0.03), s * 7.7, 1.0, 0.86), at(rb(1.6, 0.09, 0.4, '#8f6540', 0.02), s * 7.7, 0.96, 1.0), ...awning(1.8, 0.6, '#e08a3c', '#fff5e2', 8).map((q) => q.translate(s * 7.7, 2.1, 0.9)));
    const r2 = gable(2.2, 1.9, 0.9, '#3f6b45', '#5f8f5c', 0.25, 6); for (const q of r2) { if (!q.attributes.color) tint(q, '#e9d3a8'); p.push(q.translate(s * 7.7, 2.2, 0)); }
    for (let i = 0; i < 6; i++) p.push(at(stone(rb(0.5, 0.42, 0.5, null, 0.06)), s * (9.4 + (i % 3) * 0.52), Math.floor(i / 3) * 0.42, 0));
  }
  // 木拱
  for (const z of [-0.42, 0.42]) p.push(wood(tube([new V3(-3.7, 3.9, z), new V3(-2, 4.75, z), new V3(0, 5.05, z), new V3(2, 4.75, z), new V3(3.7, 3.9, z)], 0.14, 40, 9), '#7a5334', 0.2));
  for (let i = -6; i <= 6; i++) { const x = i * 0.56, y = 5.05 - x * x * 0.083; p.push(at(rb(0.13, 0.13, 0.96, '#8f6540', 0.02, false), x, y, 0)); }
  p.push(at(rb(5.7, 1.06, 0.18, '#6b4a30', 0.06, false), 0, 4.0, 0));
  g.add(mesh(merge(p)));
  const tex = signTexture(1280, 232, (c, w, h) => { c.fillStyle = '#35593b'; c.beginPath(); c.roundRect(0, 0, w, h, 40); c.fill(); c.strokeStyle = '#e8c46b'; c.lineWidth = 8; c.beginPath(); c.roundRect(16, 16, w - 32, h - 32, 30); c.stroke(); c.fillStyle = '#ffedbd'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 124px "STKaiti","KaiTi","Kaiti SC",${FONT}`; c.fillText('野 趣 动 物 园', w / 2, h / 2 - 12); c.font = `400 30px ${FONT}`; c.fillStyle = 'rgba(255,237,189,.75)'; c.fillText('W I L D   Z O O   ·   始 于 1 9 8 6', w / 2, h - 44); });
  for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 0.99), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, transparent: true })); m.position.set(0, 4.0, s * 0.1); if (s < 0) m.rotation.y = PI; g.add(m); }
  const flags = []; for (const s of [-1, 1]) { g.add(at2(mesh(cyl(0.035, 0.035, 1.7, '#e8e2da', 8)), s * 4.3, 5.7, 0)); const f = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.6, 10, 1), new THREE.MeshStandardMaterial({ color: s > 0 ? '#e5533f' : '#f2b134', side: THREE.DoubleSide, roughness: 0.7 })); f.position.set(s * 4.3 + 0.56, 7.05, 0); f.castShadow = true; g.add(f); flags.push(f); }
  g.userData.flags = flags;
  return g;
}
const at2 = (o, x, y, z) => { o.position.set(x, y, z); return o; };
export { clamp, lerp, BLD };
