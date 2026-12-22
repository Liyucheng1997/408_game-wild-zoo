// 人物：雕刻的蒙皮身体 + 表情贴图 + 发型帽子；游客、员工与剧情角色共用
import * as THREE from 'three';
import { Sculpt, sculptGeometry, finishGeometry } from './sdf.js';
import { rng, smooth, lerp, clamp } from '../core/geom.js';

const C = (h) => new THREE.Color(h);
const BONES = [
  ['hips', null, [0, 0.86, 0]], ['spine', 'hips', [0, 0.98, 0]], ['chest', 'spine', [0, 1.12, 0]], ['neck1', 'chest', [0, 1.31, -0.005]], ['head', 'neck1', [0, 1.385, 0]],
  ...[1, -1].flatMap((s) => { const d = s > 0 ? 'L' : 'R'; return [['Au' + d, 'chest', [0.150 * s, 1.245, 0]], ['Al' + d, 'Au' + d, [0.205 * s, 1.03, -0.01]], ['Af' + d, 'Al' + d, [0.240 * s, 0.825, 0.015]], ['Hu' + d, 'hips', [0.082 * s, 0.82, 0]], ['Hl' + d, 'Hu' + d, [0.088 * s, 0.45, 0.012]], ['Hf' + d, 'Hl' + d, [0.090 * s, 0.085, -0.01]]]; }),
];
const NAMES = BONES.map((b) => b[0]);

// 区域：aAux = (上衣, 裤子, 皮肤)，余量为鞋
function bodySculpt(sc, v) {
  const f = v === 'f' || v === 'skirt';
  const sh = f ? 0.92 : 1.04, wa = f ? 0.86 : 1, hp = f ? 1.08 : 1;
  sc.loft('shirt', [
    [0, 0.84, 0, 0.128 * hp, 0.098, 'hips'], [0, 0.92, 0, 0.128 * hp, 0.098, 'hips'], [0, 1.02, 0.004, 0.118 * wa, 0.092, 'spine'], [0, 1.13, 0.004, 0.138 * sh, 0.102, 'chest'], [0, 1.225, -0.004, 0.142 * sh, 0.092, 'chest'], [0, 1.285, -0.006, 0.085, 0.066, 'chest'],
  ], { k: 0.03, tag: 'shirt' });
  sc.loft('arm', [[0.125 * sh, 1.245, -0.004, 0.056, 0.056, 'chest'], [0.158 * sh, 1.225, -0.004, 0.054, 0.056, 'Au'], [0.185 * sh, 1.12, -0.007, 0.046, 0.048, 'Au'], [0.205 * sh, 1.03, -0.01, 0.041, 0.043, ['Au', 'Al']], [0.224 * sh, 0.92, 0.003, 0.038, 0.040, 'Al'], [0.240 * sh, 0.835, 0.014, 0.036, 0.036, 'Al']], { k: 0.035, tag: 'arm' });
  sc.loft('hand', [[0.240 * sh, 0.835, 0.014, 0.026, 0.028, ['Al', 'Af']], [0.246 * sh, 0.775, 0.02, 0.022, 0.038, 'Af'], [0.247 * sh, 0.725, 0.03, 0.019, 0.034, 'Af']], { k: 0.012, tag: 'hand' });
  sc.loft('thumb', [[0.238 * sh, 0.79, 0.045, 0.013, 0.013, 'Af'], [0.232 * sh, 0.755, 0.066, 0.012, 0.012, 'Af']], { k: 0.014, tag: 'hand' });
  if (v === 'skirt') {
    sc.loft('skirt', [[0, 0.98, 0, 0.112, 0.092, 'hips'], [0, 0.86, 0, 0.150, 0.122, 'hips'], [0, 0.68, 0, 0.190, 0.158, 'hips'], [0, 0.54, 0, 0.215, 0.182, 'hips'], [0, 0.40, 0, 0.245, 0.21, 'hips']], { k: 0.02, tag: 'pants' }).ell('hem', [0, 0.33, 0], [0.5, 0.17, 0.5], { k: 0.012, sub: true });
    sc.loft('leg', [[0.082, 0.70, 0, 0.060, 0.066, 'Hu'], [0.086, 0.45, 0.012, 0.043, 0.047, ['Hu', 'Hl']], [0.089, 0.28, -0.004, 0.038, 0.045, 'Hl'], [0.090, 0.10, -0.012, 0.029, 0.033, ['Hl', 'Hf']]], { k: 0.01, tag: 'skinleg' });
  } else {
    sc.loft('leg', [[0.060, 0.86, 0, 0.082, 0.098, 'hips'], [0.080, 0.79, 0, 0.080 * hp, 0.093, 'Hu'], [0.085, 0.62, 0.005, 0.066, 0.074, 'Hu'], [0.088, 0.45, 0.012, 0.054, 0.058, ['Hu', 'Hl']], [0.089, 0.28, -0.002, 0.048, 0.055, 'Hl'], [0.090, 0.115, -0.010, 0.044, 0.049, 'Hl']], { k: 0.025, tag: 'pants' });
  }
  sc.loft('shoe', [[0.090, 0.10, -0.018, 0.036, 0.040, ['Hl', 'Hf']], [0.091, 0.052, 0.0, 0.044, [0.046, 0.048], 'Hf']], { k: 0.02, tag: 'shoe' });
  sc.ell('shoe', [0.093, 0.040, 0.040], [0.047, 0.041, 0.098], { k: 0.03, bone: 'Hf', tag: 'shoe', sq: 2.3 });
  sc.loft('neck', [[0, 1.27, -0.012, 0.050, 0.052, 'chest'], [0, 1.36, -0.004, 0.044, 0.046, ['neck1', 'head']]], { k: 0.02, tag: 'skin' });
  // 头：偏大、柔和
  sc.ell('head', [0, 1.510, 0.0], [0.133, 0.148, 0.138], { k: 0.03, bone: 'head', tag: 'face' });
  sc.ell('cheek', [0.060, 1.452, 0.055], [0.062, 0.055, 0.060], { k: 0.05, bone: 'head', tag: 'face' });
  sc.ell('chin', [0, 1.398, 0.062], [0.042, 0.028, 0.040], { k: 0.05, bone: 'head', tag: 'face' });
  sc.ell('nose', [0, 1.468, 0.141], [0.016, 0.014, 0.017], { k: 0.014, bone: 'head', tag: 'face' });
  sc.ell('ear', [0.132, 1.488, -0.008], [0.016, 0.032, 0.023], { k: 0.012, bone: 'head', tag: 'face' });
}
const paintBody = (longSleeve) => (o) => {
  // 各区域按到部件的距离软混合，权重连续，片元里取最大者即可得到平滑分界
  let a = 0, b = 0, c = 0, d = 0;
  for (const h of o.hits) {
    const w = Math.exp(-Math.max(0, h[0] - o.bestD) / 0.010), t = h[4].tag;
    if (t === 'shirt') { const p = smooth(0.915, 0.845, o.y); b += w * p; a += w * (1 - p); } else if (t === 'arm') { const s = longSleeve ? 1 : smooth(1.055, 1.115, o.y); a += w * s; c += w * (1 - s); } else if (t === 'pants') b += w; else if (t === 'shoe') d += w; else c += w;
  }
  const T = a + b + c + d || 1; a /= T; b /= T; c /= T;
  o.c.setRGB(1, 1, 1); o.str = a; o.leg = b; o.gloss = c; o.rough = c > 0.5 ? 0.62 : 0.86; o.kind = o.tag === 'face' ? 1 : 0;
};

// ---------- 发型 ----------
const HAIR = {
  short(s) { s.ell('h', [0, 1.548, -0.018], [0.146, 0.136, 0.142], { k: 0.02, bone: 'head' }).ell('fr', [0.045, 1.612, 0.085], [0.075, 0.036, 0.055], { k: 0.04, bone: 'head', rot: [0.3, 0, -0.2] }).ell('cut', [0, 1.485, 0.105], [0.118, 0.105, 0.105], { k: 0.03, sub: true }); },
  neat(s) { s.ell('h', [0, 1.552, -0.022], [0.144, 0.130, 0.140], { k: 0.02, bone: 'head' }).ell('q', [0.035, 1.635, 0.075], [0.085, 0.034, 0.060], { k: 0.05, bone: 'head', rot: [0.35, 0, -0.12] }).ell('cut', [0, 1.478, 0.095], [0.128, 0.112, 0.110], { k: 0.02, sub: true }); },
  bob(s) { s.ell('h', [0, 1.525, -0.016], [0.160, 0.166, 0.156], { k: 0.02, bone: 'head' }).ell('side', [0.128, 1.43, 0.02], [0.040, 0.085, 0.070], { k: 0.05, bone: 'head' }).ell('fr', [0.045, 1.598, 0.108], [0.085, 0.034, 0.045], { k: 0.03, bone: 'head', rot: [0.2, 0.2, -0.15] }).ell('cut', [0, 1.475, 0.125], [0.103, 0.115, 0.105], { k: 0.025, sub: true }).ell('cut2', [0, 1.30, 0.02], [0.2, 0.06, 0.2], { k: 0.02, sub: true }); },
  long(s) { HAIR.bob(s); s.loft('back', [[0, 1.52, -0.09, 0.13, 0.06, 'head'], [0, 1.36, -0.105, 0.13, 0.05, 'head'], [0, 1.20, -0.115, 0.115, 0.036, 'chest'], [0, 1.08, -0.112, 0.07, 0.022, 'chest']], { k: 0.05 }); },
  pony(s) { HAIR.neat(s); s.loft('tail', [[0, 1.585, -0.145, 0.034, 0.034, 'head'], [0, 1.55, -0.215, 0.048, 0.044, 'head'], [0, 1.42, -0.235, 0.044, 0.040, 'head'], [0, 1.30, -0.215, 0.016, 0.016, 'head']], { k: 0.03 }); },
  bun(s) { HAIR.neat(s); s.ell('bun', [0, 1.665, -0.105], [0.058, 0.054, 0.056], { k: 0.02, bone: 'head' }); },
  twin(s) { HAIR.bob(s); s.loft('tw', [[0.150, 1.555, -0.05, 0.03, 0.03, 'head'], [0.205, 1.52, -0.055, 0.044, 0.044, 'head'], [0.215, 1.41, -0.05, 0.040, 0.040, 'head'], [0.205, 1.33, -0.045, 0.014, 0.014, 'head']], { k: 0.025 }); },
  curly(s) { const R = rng(5); s.ell('h', [0, 1.545, -0.025], [0.150, 0.140, 0.146], { k: 0.02, bone: 'head' }); for (let i = 0; i < 26; i++) { const a = R() * 3.14 - 1.57, e = R() * 1.7 - 0.35, x = Math.cos(e) * Math.cos(a) * 0.15, y = 1.55 + Math.sin(e) * 0.14, z = -0.02 + Math.cos(e) * Math.sin(a) * 0.145; if (z > 0.06 && y < 1.60) continue; s.ell('c', [Math.abs(x), y, z], 0.036 + R() * 0.018, { k: 0.02, bone: 'head' }); } s.ell('cut', [0, 1.475, 0.115], [0.108, 0.108, 0.105], { k: 0.02, sub: true }); },
  underM(s) { s.ell('h', [0, 1.535, -0.022], [0.143, 0.125, 0.138], { k: 0.02, bone: 'head' }).ell('cut', [0, 1.478, 0.095], [0.128, 0.112, 0.110], { k: 0.02, sub: true }).ell('top', [0, 1.70, 0.0], [0.22, 0.105, 0.22], { k: 0.02, sub: true }); },
  underF(s) { s.ell('h', [0, 1.515, -0.016], [0.155, 0.150, 0.150], { k: 0.02, bone: 'head' }).ell('side', [0.126, 1.43, 0.02], [0.038, 0.085, 0.066], { k: 0.05, bone: 'head' }).ell('cut', [0, 1.485, 0.125], [0.105, 0.125, 0.105], { k: 0.025, sub: true }).ell('cut2', [0, 1.30, 0.02], [0.2, 0.06, 0.2], { k: 0.02, sub: true }).ell('top', [0, 1.70, 0.0], [0.24, 0.105, 0.24], { k: 0.02, sub: true }); },
  bald(s) { s.ell('h', [0.118, 1.485, -0.045], [0.030, 0.048, 0.062], { k: 0.03, bone: 'head' }).ell('b', [0, 1.46, -0.115], [0.09, 0.06, 0.035], { k: 0.05, bone: 'head' }); },
};
const HATS = {
  cap(s) { s.ell('h', [0, 1.578, -0.012], [0.152, 0.110, 0.150], { k: 0.02, bone: 'head' }).ell('cut', [0, 1.46, 0], [0.2, 0.105, 0.2], { k: 0.012, sub: true }).ell('brim', [0, 1.572, 0.165], [0.098, 0.010, 0.085], { k: 0.012, bone: 'head', rot: [0.14, 0, 0] }).ell('btn', [0, 1.690, -0.012], [0.012, 0.008, 0.012], { k: 0.006, bone: 'head' }); },
  straw(s) { s.ell('h', [0, 1.600, -0.01], [0.146, 0.105, 0.146], { k: 0.02, bone: 'head', sq: 2.6 }).ell('cut', [0, 1.46, 0], [0.2, 0.11, 0.2], { k: 0.012, sub: true }).ell('brim', [0, 1.582, 0], [0.262, 0.012, 0.262], { k: 0.02, bone: 'head' }); },
  bean(s) { s.ell('h', [0, 1.580, -0.014], [0.153, 0.128, 0.152], { k: 0.02, bone: 'head' }).ell('cut', [0, 1.465, 0.01], [0.2, 0.10, 0.2], { k: 0.012, sub: true }).loft('cuff', [[0, 1.555, -0.004, 0.156, 0.156, 'head'], [0, 1.590, -0.006, 0.158, 0.158, 'head']], { k: 0.01 }).ell('pom', [0, 1.722, -0.018], 0.036, { k: 0.01, bone: 'head' }); },
  ears(s) { s.loft('band', [[0.002, 1.690, -0.01, 0.012, 0.012, 'head'], [0.09, 1.665, -0.01, 0.012, 0.012, 'head'], [0.145, 1.585, -0.01, 0.011, 0.011, 'head']], { k: 0.01 }).ell('e', [0.088, 1.715, -0.008], [0.048, 0.050, 0.018], { k: 0.012, bone: 'head' }); },
};
const EXTRA = {
  beard(s) { s.ell('b', [0, 1.405, 0.082], [0.085, 0.062, 0.062], { k: 0.03, bone: 'head' }).ell('s', [0.092, 1.455, 0.045], [0.030, 0.052, 0.050], { k: 0.04, bone: 'head' }).ell('m', [0.026, 1.446, 0.142], [0.032, 0.013, 0.018], { k: 0.012, bone: 'head' }).ell('cut', [0, 1.427, 0.165], [0.030, 0.008, 0.030], { k: 0.006, sub: true }); },
  must(s) { s.ell('m', [0.026, 1.446, 0.138], [0.036, 0.012, 0.018], { k: 0.012, bone: 'head', rot: [0, 0, -0.15] }); },
};

const cache = new Map();
function geo(kind, name, lod = 0) {
  const id = kind + name + (lod ? '@' : '');
  let g = cache.get(id);
  if (g) return g;
  const sc = new Sculpt();
  let o = { cell: 0.0145, paint: null, ao: true };
  if (kind === 'body') { const [v, ls] = name.split('|'); bodySculpt(sc, v); o = { cell: 0.0155, fine: { y: [[1.24, 1.66, 0.0115]] }, paint: paintBody(ls === '1'), sigma: 0.4 }; } else { (kind === 'hair' ? HAIR : kind === 'hat' ? HATS : EXTRA)[name](sc); o.paint = (p) => { p.rough = 0.72; }; }
  if (lod) { o.cell *= kind === 'body' ? 1.9 : 2.0; o.ao = false; o.fine = o.fine && { y: [[1.24, 1.66, 0.024]] }; }
  g = finishGeometry(sculptGeometry(sc, NAMES, o));
  if (kind !== 'body') g.boundingSphere.radius += 0.2;
  cache.set(id, g);
  return g;
}

// ---------- 表情图集 ----------
export const EXPR = { smile: 0, happy: 1, blink: 2, sad: 3, wow: 4, stern: 5, talk: 6, love: 7 };
let faceTex = null;
function faceAtlas() {
  if (faceTex) return faceTex;
  const S = 256, cv = document.createElement('canvas'); cv.width = S * 4; cv.height = S * 2;
  const c = cv.getContext('2d');
  const cell = (n, fn) => { c.save(); c.translate((n % 4) * S + S / 2, Math.floor(n / 4) * S + S / 2); c.lineCap = c.lineJoin = 'round'; fn(); c.restore(); };
  const line = (w, col, pts) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(pts[0], pts[1]); if (pts.length === 6) c.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]); else c.lineTo(pts[2], pts[3]); c.stroke(); };
  const INK = '#2b1c17';
  const eye = (r = 1) => { for (const s of [-1, 1]) { const x = s * 45; c.fillStyle = '#fff'; c.beginPath(); c.ellipse(x, -2, 17 * r, 22 * r, 0, 0, 7); c.fill(); c.fillStyle = '#4a2d1c'; c.beginPath(); c.ellipse(x - s * 2, 0, 13 * r, 19 * r, 0, 0, 7); c.fill(); c.fillStyle = '#160d0a'; c.beginPath(); c.ellipse(x - s * 2, 1, 8.5 * r, 13 * r, 0, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.ellipse(x - s * 2 + 5, -8 * r, 4.6, 6, 0, 0, 7); c.fill(); c.beginPath(); c.arc(x - s * 2 - 5, 8 * r, 2.4, 0, 7); c.fill(); line(4.5, INK, [x - 19, -8 * r, x, -30 * r, x + 19, -8 * r]); } };
  const brow = (dy, tilt, w = 6) => { for (const s of [-1, 1]) line(w, '#4a352a', [s * 29, -46 + dy + tilt, s * 46, -54 + dy, s * 64, -45 + dy - tilt * 0.6]); };
  const blush = (a = 0.35) => { for (const s of [-1, 1]) { const g = c.createRadialGradient(s * 66, 32, 0, s * 66, 32, 24); g.addColorStop(0, `rgba(240,120,110,${a})`); g.addColorStop(1, 'rgba(240,120,110,0)'); c.fillStyle = g; c.fillRect(s * 66 - 26, 6, 52, 52); } };
  const open = (w, h, y = 46) => { c.fillStyle = '#7c2a2c'; c.beginPath(); c.moveTo(-w, y); c.quadraticCurveTo(0, y - 3, w, y); c.quadraticCurveTo(w * 0.8, y + h, 0, y + h); c.quadraticCurveTo(-w * 0.8, y + h, -w, y); c.fill(); c.save(); c.clip(); c.fillStyle = '#e8767c'; c.beginPath(); c.ellipse(0, y + h, w * 0.6, h * 0.45, 0, 0, 7); c.fill(); c.fillStyle = '#fff'; c.fillRect(-w, y - 4, w * 2, 7); c.restore(); };
  const arc = (dy) => { for (const s of [-1, 1]) line(6, INK, [s * 45 - 18, 4, s * 45, 4 + dy, s * 45 + 18, 4]); };
  cell(0, () => { blush(); eye(); brow(0, 0); line(4.5, INK, [-20, 48, 0, 62, 20, 48]); });
  cell(1, () => { blush(0.55); arc(-24); brow(-4, 0); open(25, 27, 42); });
  cell(2, () => { blush(); arc(12); brow(0, 0); line(4.5, INK, [-20, 48, 0, 62, 20, 48]); });
  cell(3, () => { eye(0.94); brow(-1, -11); line(4.5, INK, [-18, 60, 0, 46, 18, 60]); });
  cell(4, () => { blush(0.4); eye(1.16); brow(-12, 0); c.fillStyle = '#7c2a2c'; c.beginPath(); c.ellipse(0, 58, 11, 14, 0, 0, 7); c.fill(); });
  cell(5, () => { eye(0.88); brow(9, 10, 7); line(5, INK, [-17, 54, 17, 54]); });
  cell(6, () => { blush(); eye(); brow(-3, 0); open(17, 17, 46); });
  cell(7, () => { blush(0.7); for (const s of [-1, 1]) { c.fillStyle = '#ef4f6c'; c.save(); c.translate(s * 45, 0); c.scale(1.15, 1.15); c.beginPath(); c.moveTo(0, 17); c.bezierCurveTo(-30, -4, -14, -26, 0, -9); c.bezierCurveTo(14, -26, 30, -4, 0, 17); c.fill(); c.restore(); } open(23, 24, 42); });
  faceTex = new THREE.CanvasTexture(cv);
  faceTex.colorSpace = THREE.SRGBColorSpace; faceTex.anisotropy = 4; faceTex.generateMipmaps = true;
  return faceTex;
}

function humanMat(look, part) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const u = { uShirt: { value: C(look.shirt) }, uPants: { value: C(look.pants) }, uSkin: { value: C(look.skin) }, uShoes: { value: C(look.shoes) }, uAlt: { value: C(look.alt ?? '#ffffff') }, uStyle: { value: look.style ?? 0 }, uFace: { value: faceAtlas() }, uExpr: { value: 0 }, uPart: { value: C(part ?? '#fff') }, uOld: { value: look.old ? 1 : 0 } };
  m.uniforms = u;
  const solid = part != null;
  m.defines = solid ? { SOLID: 1 } : {};
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aData; attribute vec3 aAux; varying vec3 vR; varying vec3 vRg; varying vec4 vD; varying vec3 vRn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=position; vRg=aAux; vD=aData; vRn=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vR; varying vec3 vRg; varying vec4 vD; varying vec3 vRn; uniform vec3 uShirt,uPants,uSkin,uShoes,uAlt,uPart; uniform float uStyle,uExpr,uOld; uniform sampler2D uFace;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      #ifdef SOLID
        diffuseColor.rgb *= uPart * (0.92 + 0.12*sin(vR.x*90.0 + vR.y*30.0)*step(0.0, vD.y));
      #else
        float sh = 1.0 - vRg.x - vRg.y - vRg.z; vec3 col = uShoes; float mx = max(max(vRg.x, vRg.y), max(vRg.z, sh));
        if (vRg.x >= mx) { col = uShirt;
          if (uStyle > 0.5 && uStyle < 1.5) col = mix(uShirt, uAlt, step(0.0, sin(vR.y * 145.0)));
          else if (uStyle > 1.5 && uStyle < 2.5) { if (abs(vR.x) < 0.030 + (vR.y-1.0)*0.08 && vR.z > 0.0) col = uAlt; else if (abs(vR.x) < 0.038 + (vR.y-1.0)*0.08 && vR.z > 0.0) col = uShirt*0.7; }
          else if (uStyle > 2.5 && uStyle < 3.5) { if (vR.z > 0.0 ? (abs(vR.x) < 0.085 && vR.y < 1.17) || (abs(abs(vR.x)-0.07) < 0.014) : abs(abs(vR.x)-0.05-(vR.y-1.0)*0.1) < 0.014) col = uPants; }
          else if (uStyle > 3.5 && uStyle < 4.5) { vec2 q = fract(vec2(atan(vR.x, vR.z)*3.2, vR.y*17.0)) - 0.5; if (length(q) < 0.24) col = uAlt; }
          else if (uStyle > 4.5) { if (vR.z > 0.0 && abs(abs(vR.x)-0.062) < 0.030 && vR.y > 1.08 && vR.y < 1.145) col = uShirt*0.78; if (vR.z > 0.0 && abs(vR.x) < 0.004) col = uShirt*0.6; if (vR.z>0.0 && abs(vR.x-0.062) < 0.018 && abs(vR.y-1.168) < 0.010) col = uAlt; }
        } else if (vRg.y >= mx) { col = uPants; if (vR.y > 0.868 && vR.y < 0.895) col = uPants * 0.55; }
        else if (vRg.z >= mx) col = uSkin;
        if (vRg.x < mx && vRg.y < mx && vRg.z < mx) { if (vR.y < 0.018) col = vec3(0.85); }
        if (vD.w > 0.5) {
          col = mix(col, col * vec3(1.06, 0.86, 0.82), smoothstep(0.05, 0.0, abs(vR.y - 1.452)) * smoothstep(0.03, 0.1, abs(vR.x)) * 0.35);
          if (vRn.z > 0.12) { vec2 uv = vec2(vR.x / 0.262 + 0.5, 0.5 + (vR.y - 1.482) / 0.262);
            if (uv.x > 0.01 && uv.x < 0.99 && uv.y > 0.01 && uv.y < 0.99) { vec2 cel = vec2(mod(uExpr, 4.0), 1.0 - floor(uExpr / 4.0)); vec4 f = texture2D(uFace, (uv + cel) / vec2(4.0, 2.0)); col = mix(col, f.rgb, f.a * smoothstep(0.12, 0.35, vRn.z));
              if (uOld > 0.5) { float w = smoothstep(0.006, 0.0, abs(vR.y - 1.578 - sin(vR.x*40.0)*0.002)) + smoothstep(0.006, 0.0, abs(vR.y - 1.594)); col *= 1.0 - 0.16 * w * step(abs(vR.x), 0.06); } } }
        }
        diffuseColor.rgb *= col;
      #endif`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vD.y;');
  };
  m.customProgramCacheKey = () => 'human' + (solid ? 's' : 'b');
  return m;
}

// ---------- 外观 ----------
const SKIN = ['#f0bd92', '#e2a578', '#c08256', '#855234', '#f4c9a6', '#d49b6c'];
const HAIRC = ['#2a1d16', '#4a3020', '#1b1a1c', '#7a4c27', '#c49a5a', '#8c8c8c', '#a8432a', '#3a2a4a'];
const SHIRT = ['#e8695a', '#3f86d8', '#f4c653', '#4fb383', '#9f78d2', '#f29ab8', '#f7f3ea', '#3a4250', '#ff9d52', '#4cc4b4', '#d9534a', '#6cb0e2', '#b5c25a'];
const PANTS = ['#33475b', '#3d5068', '#66788a', '#28333f', '#8b979e', '#a8835f', '#2f4680', '#dccfae', '#5b4a63'];
export function randomLook(seed, role = 'guest') {
  const R = rng(seed);
  const base = { skin: R.pick(SKIN), hair: R.pick(HAIRC), shoes: R.pick(['#2a2a2e', '#f1efe9', '#7a4426', '#c8493c']) };
  if (role === 'keeper') return { ...base, body: R() < 0.5 ? 'm' : 'f', style: 5, shirt: '#8a9a5b', alt: '#f4e3b0', pants: '#6b5a40', shoes: '#4a3424', hairStyle: R.pick(['short', 'pony', 'neat', 'bob']), hat: 'straw', hatCol: '#d9bd7e', longSleeve: true };
  if (role === 'janitor') return { ...base, body: R() < 0.5 ? 'm' : 'f', style: 3, shirt: '#f1ede2', pants: '#2f6fb3', shoes: '#2a2a2e', hairStyle: R.pick(['short', 'neat', 'bun']), hat: 'cap', hatCol: '#f2c14e' };
  if (role === 'vet') return { ...base, body: 'f', style: 2, shirt: '#f4f6f7', alt: '#69b7b0', pants: '#3f5566', hairStyle: 'pony', longSleeve: true };
  if (role === 'guide') return { ...base, body: R() < 0.5 ? 'm' : 'f', style: 2, shirt: '#e58a3c', alt: '#fff6e4', pants: '#4a4f5a', hairStyle: R.pick(['short', 'bob', 'pony']), hat: 'cap', hatCol: '#e58a3c', longSleeve: true };
  const fem = R() < 0.5;
  return {
    ...base, body: fem ? (R() < 0.4 ? 'skirt' : 'f') : 'm', style: R.pick([0, 0, 1, 2, 3, 4]), shirt: R.pick(SHIRT), alt: R.pick(['#ffffff', '#fff3d6', '#2f3640', '#ffe08a', '#e8695a']), pants: R.pick(PANTS),
    hairStyle: fem ? R.pick(['bob', 'long', 'pony', 'bun', 'twin', 'curly']) : R.pick(['short', 'short', 'neat', 'curly', 'bald']), longSleeve: R() < 0.35, hat: R() < 0.3 ? R.pick(['cap', 'straw', 'bean']) : null, hatCol: R.pick(SHIRT),
  };
}

export const HAIR_KEYS = Object.keys(HAIR), HAT_KEYS = Object.keys(HATS);

export function buildHuman(look, scale = 1, kid = false) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const bones = {}, rest = {}, list = [];
  for (const [n, p, v] of BONES) { const o = new THREE.Bone(); const q = p ? rest[p] : [0, 0, 0]; o.position.set(v[0] - q[0], v[1] - q[1], v[2] - q[2]); (p ? bones[p] : body).add(o); bones[n] = o; rest[n] = v; list.push(o); }
  root.updateMatrixWorld(true);
  const skel = new THREE.Skeleton(list), I = new THREE.Matrix4();
  const mats = [humanMat(look)];
  const lods = [];
  const add = ([k, n], m, sh = true) => { const g = geo(k, n), o = new THREE.SkinnedMesh(g, m); lods.push([o, k, n]); o.bind(skel, I); o.castShadow = sh; o.receiveShadow = true; o.frustumCulled = false; body.add(o); return o; };
  const main = add(['body', (look.body || 'm') + '|' + (look.longSleeve ? 1 : 0)], mats[0]);
  const hs = look.hat && look.hat !== 'ears' && look.hairStyle !== 'bald' ? (look.body === 'm' ? 'underM' : 'underF') : look.hairStyle || 'short';
  if (hs !== 'none') { const m = humanMat(look, look.hair); mats.push(m); add(['hair', hs], m); }
  if (look.hat) { const m = humanMat(look, look.hatCol || '#d9bd7e'); mats.push(m); add(['hat', look.hat], m); }
  if (look.extra) { const m = humanMat(look, look.extraCol || look.hair); mats.push(m); add(['extra', look.extra], m); }
  if (look.glasses) {
    const gm = new THREE.MeshStandardMaterial({ color: look.glasses, roughness: 0.3, metalness: 0.4 });
    for (const s of [1, -1]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0035, 8, 24), gm); t.position.set(0.045 * s, 0.10, 0.142); t.rotation.y = 0.28 * s; bones.head.add(t); }
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.04, 6), gm); b.rotation.z = Math.PI / 2; b.position.set(0, 0.105, 0.149); bones.head.add(b);
    mats.push(gm);
  }
  root.scale.setScalar(scale);
  if (kid) { bones.head.scale.setScalar(1.32); }
  const rig = { root, body, bones, mats, main, lods, lod: 0, face: mats[0].uniforms.uExpr, skel, phase: Math.random(), expr: 0, blinkT: Math.random() * 4, cur: {}, kid, sp: Math.random() * 9 };
  root.traverse((o) => { o.userData.pickRoot = root; });
  return rig;
}

export function setHumanLod(rig, d) { const l = d > 15 ? 1 : 0; if (l === rig.lod) return; rig.lod = l; for (const [o, k, n] of rig.lods) o.geometry = geo(k, n, l); }
export function setExpr(rig, name) { rig.expr = EXPR[name] ?? 0; }

// 每种动作给出目标角度，再做指数平滑
const Z = { hy: 0, hx: 0, sx: 0, cx: 0, nx: 0, ny: 0, nz: 0, AuLx: 0, AuLz: 0, AuRx: 0, AuRz: 0, AlL: -0.15, AlR: -0.15, HuL: 0, HuR: 0, HlL: 0, HlR: 0, HfL: 0, HfR: 0, yaw: 0, roll: 0 };
export function animateHuman(rig, speed, dt, mode = 'idle', t = 0) {
  const B = rig.bones, T = { ...Z };
  t += rig.sp;
  rig.phase = (rig.phase + (dt * speed) / (1.25 * (rig.kid ? 0.62 : 1))) % 1;
  const ph = rig.phase * Math.PI * 2, mv = clamp(speed * 1.8, 0, 1), run = smooth(2.2, 4, speed);
  const br = Math.sin(t * 1.9) * 0.012;
  T.cx = br;
  if (mv > 0.01 && mode !== 'sit') {
    const a = (0.46 + run * 0.3) * mv, s = Math.sin(ph), c = Math.cos(ph);
    T.HuL = -s * a; T.HuR = s * a;
    T.HlL = Math.max(0, c) * (0.95 + run * 0.6) * mv + 0.06; T.HlR = Math.max(0, -c) * (0.95 + run * 0.6) * mv + 0.06;
    T.HfL = -T.HuL * 0.3 - T.HlL * 0.35; T.HfR = -T.HuR * 0.3 - T.HlR * 0.35;
    T.AuLx = s * 0.55 * mv; T.AuRx = -s * 0.55 * mv; T.AlL = -0.25 - run * 0.9 - Math.max(0, -s) * 0.3; T.AlR = -0.25 - run * 0.9 - Math.max(0, s) * 0.3;
    T.hy = Math.abs(c) * 0.028 * mv - 0.016 * mv; T.yaw = s * 0.09 * mv; T.sx = 0.03 + run * 0.14; T.roll = c * 0.02 * mv; T.nx = -T.sx * 0.6;
  } else {
    T.ny = Math.sin(t * 0.43) * 0.35 * (Math.sin(t * 0.21) > 0 ? 1 : 0.3); T.roll = Math.sin(t * 0.5) * 0.012; T.AuLx = Math.sin(t * 0.8) * 0.03; T.AuRx = -Math.sin(t * 0.7) * 0.03;
  }
  if (mode === 'sit') { T.hy = -0.40; T.HuL = T.HuR = -1.52; T.HlL = T.HlR = 1.5; T.AuLx = T.AuRx = -0.42; T.AlL = T.AlR = -0.55; T.sx = -0.05; }
  if (mode === 'work') { const w = Math.sin(t * 5); T.sx = 0.45; T.cx = 0.2; T.AuLx = -0.95 + w * 0.25; T.AuRx = -0.85 - w * 0.25; T.AlL = T.AlR = -0.5; T.HlL = T.HlR = 0.35; T.HuL = T.HuR = -0.25; T.hy = -0.03; T.nx = 0.1; }
  if (mode === 'cheer') { const w = Math.abs(Math.sin(t * 5)); T.AuLx = T.AuRx = -2.75 + w * 0.2; T.AuLz = 0.25; T.AuRz = -0.25; T.AlL = T.AlR = -0.25; T.hy = w * 0.07; T.HlL = T.HlR = (1 - w) * 0.3; T.HuL = T.HuR = -(1 - w) * 0.15; T.ny = 0; T.nx = -0.15; }
  if (mode === 'wave') { T.AuRx = -2.5; T.AuRz = -0.35 + Math.sin(t * 9) * 0.28; T.AlR = -0.45; T.ny = 0; }
  if (mode === 'point') { T.AuRx = -1.5; T.AlR = -0.05; T.ny = 0; }
  if (mode === 'photo') { T.AuLx = T.AuRx = -1.25; T.AuLz = -0.35; T.AuRz = 0.35; T.AlL = T.AlR = -1.25; T.nx = 0.08; T.ny = 0; }
  if (mode === 'talk') { T.AuRx = -0.65 + Math.sin(t * 2.6) * 0.25; T.AlR = -1.1 + Math.sin(t * 3.3) * 0.25; T.AuLx = -0.12; T.AlL = -0.5; T.ny = Math.sin(t * 1.1) * 0.08; T.nx = Math.sin(t * 2.4) * 0.05; }
  if (mode === 'think') { T.AuRx = -0.9; T.AuRz = 0.35; T.AlR = -2.0; T.AuLx = -0.55; T.AuLz = -0.5; T.AlL = -1.45; T.nx = 0.12; T.nz = 0.08; T.ny = 0; }
  if (mode === 'sad') { T.nx = 0.38; T.sx = 0.08; T.ny = 0; T.AlL = T.AlR = -0.1; }
  if (mode === 'feed') { T.AuRx = -1.35 + Math.sin(t * 1.6) * 0.06; T.AlR = -0.12; T.sx = 0.12; T.ny = 0; }
  if (mode === 'hold') { T.AuLx = T.AuRx = -0.75; T.AuLz = -0.22; T.AuRz = 0.22; T.AlL = T.AlR = -1.15; }
  if (mode === 'crouch') { T.hy = -0.42; T.HuL = -1.9; T.HuR = -1.2; T.HlL = 2.1; T.HlR = 2.2; T.HfR = 0.5; T.sx = 0.2; T.AuRx = -1.1; T.AlR = -0.3; T.AuLx = -0.5; T.AlL = -0.9; T.nx = 0.05; }
  const k = 1 - Math.exp(-dt * (mv > 0.1 ? 18 : 8)), c = rig.cur;
  for (const q in T) c[q] = c[q] == null ? T[q] : lerp(c[q], T[q], k);
  rig.body.position.y = c.hy;
  B.hips.rotation.set(0, c.yaw, c.roll); B.spine.rotation.set(c.sx, -c.yaw * 0.8, -c.roll); B.chest.rotation.set(c.cx, -c.yaw * 0.8, 0);
  B.neck1.rotation.set(c.nx * 0.4, c.ny * 0.4, 0); B.head.rotation.set(c.nx * 0.6, c.ny * 0.6 + (rig.lookY || 0), c.nz);
  B.AuL.rotation.set(c.AuLx, 0, c.AuLz); B.AuR.rotation.set(c.AuRx, 0, c.AuRz); B.AlL.rotation.x = c.AlL; B.AlR.rotation.x = c.AlR;
  B.HuL.rotation.x = c.HuL; B.HuR.rotation.x = c.HuR; B.HlL.rotation.x = c.HlL; B.HlR.rotation.x = c.HlR; B.HfL.rotation.x = c.HfL; B.HfR.rotation.x = c.HfR;
  // 表情与眨眼
  rig.blinkT -= dt;
  if (rig.blinkT < -0.12) rig.blinkT = 2 + Math.random() * 4;
  let e = rig.expr;
  if (rig.talking) e = Math.sin(t * 17) + Math.sin(t * 11) * 0.7 > 0 ? EXPR.talk : rig.expr;
  if (rig.blinkT < 0 && (e === 0 || e === 3 || e === 5)) e = EXPR.blink;
  rig.face.value = e;
}

export function disposeHuman(rig) { for (const m of rig.mats) m.dispose(); rig.skel.dispose(); }

// 预生成常用几何，避免游戏中卡顿
export function* prebuildHumans() {
  for (const v of ['m', 'f', 'skirt']) for (const l of [0, 1]) { geo('body', v + '|' + l); geo('body', v + '|' + l, 1); yield; }
  for (const h of HAIR_KEYS) { geo('hair', h); geo('hair', h, 1); yield; }
  for (const h of HAT_KEYS) { geo('hat', h); geo('hat', h, 1); }
  geo('extra', 'beard'); geo('extra', 'must'); geo('extra', 'must', 1);
  yield;
}
