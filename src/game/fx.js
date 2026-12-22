// 视觉反馈：气泡、飘字、尘土、爱心与星光粒子
import * as THREE from 'three';
import { W } from '../world/world.js';
import { drawBubble } from '../ui/icons.js';

const matCache = new Map();
function bubbleMat(k) {
  let m = matCache.get(k);
  if (!m) { const t = new THREE.CanvasTexture(drawBubble(k)); t.colorSpace = THREE.SRGBColorSpace; m = new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true, fog: false }); matCache.set(k, m); }
  return m;
}
export class Emote {
  constructor(parent, height) {
    this.sprite = new THREE.Sprite(bubbleMat('heart'));
    this.sprite.visible = false; this.sprite.renderOrder = 10; this.sprite.position.y = height; this.sprite.raycast = () => {};
    this.base = height; this.timer = 0; this.k = null; this.pin = false; parent.add(this.sprite);
  }
  show(k, dur = 2.5, size = 0.6) { if (this.k !== k) { this.sprite.material = bubbleMat(k); this.k = k; } this.sprite.visible = true; this.timer = this.dur = dur; this.size = size; }
  update(dt, comp = 1) {
    if (this.timer <= 0) return;
    if (!this.pin) this.timer -= dt;
    const t = this.dur - this.timer, s = Math.min(1, t * 6 || 1, this.timer * 4) * this.size * comp * (1 + Math.max(0, 0.25 - t) * 1.2);
    this.sprite.scale.set(s, s, s); this.sprite.position.y = this.base + s * 0.4 + Math.sin(performance.now() * 0.004) * 0.03;
    if (this.timer <= 0) this.sprite.visible = false;
  }
}

// ---------- 飘字 ----------
const floaters = [], textCache = new Map();
function textSprite(text, color) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const g = cv.getContext('2d');
  g.font = '700 42px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = 'rgba(20,16,10,.62)'; g.strokeText(text, 128, 34); g.fillStyle = color; g.fillText(text, 128, 34);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function floatText(text, x, y, z, color = '#ffd873') {
  if (floaters.length > 40) return;
  const key = text + color; let t = textCache.get(key); if (!t) { t = textSprite(text, color); textCache.set(key, t); }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false, fog: false }));
  s.scale.set(1.7, 0.42, 1); s.position.set(x, y, z); s.renderOrder = 20; W.scene.add(s); floaters.push({ s, t: 0 });
}

// ---------- 粒子池 ----------
const MAX = 500; let pts = null, head = 0; const live = [];
function pool() {
  if (pts) return pts;
  const g = new THREE.BufferGeometry(); for (const [n, k] of [['position', 3], ['aCol', 3], ['aS', 2]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(MAX * k), k).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH: { value: 900 } }, vertexShader: 'attribute vec3 aCol; attribute vec2 aS; varying vec3 vC; varying float vA; uniform float uH; void main(){ vC = aCol; vA = aS.y; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = aS.x * uH * projectionMatrix[1][1] / -p.z; }', fragmentShader: 'varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vC, vA * smoothstep(1.0, 0.25, d)); }' });
  pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 9; pts.raycast = () => {}; W.scene.add(pts); return pts;
}
export function spawn(o) { pool(); const i = head; head = (head + 1) % MAX; live[i] = { t: 0, life: 1, vx: 0, vy: 0, vz: 0, g: 0, s0: 0.1, s1: 0.3, a: 0.5, c: [1, 1, 1], ...o }; }
export function puff(x, y, z, s = 0.3) { for (let k = 0; k < 2; k++) spawn({ x: x + (Math.random() - 0.5) * 0.4, y, z: z + (Math.random() - 0.5) * 0.4, vy: 0.25 + Math.random() * 0.3, vx: (Math.random() - 0.5) * 0.5, vz: (Math.random() - 0.5) * 0.5, s0: s * 0.35, s1: s * 1.5, a: 0.26, c: [0.72, 0.62, 0.46], life: 0.8 + Math.random() * 0.5 }); }
export function burst(x, y, z, c = [1, 0.45, 0.55], n = 16, sp = 1.4) { for (let k = 0; k < n; k++) { const a = Math.random() * 6.28, e = Math.random() * 1.2; spawn({ x, y, z, vx: Math.cos(a) * sp * Math.random(), vy: (0.6 + e) * sp, vz: Math.sin(a) * sp * Math.random(), g: 2.2, s0: 0.07, s1: 0.02, a: 1, c, life: 0.9 + Math.random() * 0.7 }); } }
export function sparkle(x, y, z, c = [0.55, 0.85, 1.6]) { spawn({ x: x + (Math.random() - 0.5) * 0.9, y: y + Math.random() * 1.2, z: z + (Math.random() - 0.5) * 0.9, vy: 0.12 + Math.random() * 0.25, s0: 0.05 + Math.random() * 0.05, s1: 0.01, a: 1, c, life: 1.6 + Math.random() * 1.6 }); }

export function updateFx(dt) {
  for (let i = floaters.length - 1; i >= 0; i--) { const f = floaters[i]; f.t += dt; f.s.position.y += dt * 1.1; f.s.material.opacity = 1 - Math.max(0, f.t - 0.8) / 0.8; if (f.t > 1.6) { W.scene.remove(f.s); f.s.material.dispose(); floaters.splice(i, 1); } }
  if (!pts) return;
  const P = pts.geometry.attributes; pts.material.uniforms.uH.value = W.post.h * 0.5;
  for (let i = 0; i < MAX; i++) {
    const p = live[i]; if (!p) continue; p.t += dt; const k = p.t / p.life;
    if (k >= 1) { live[i] = null; P.aS.setXY(i, 0, 0); continue; }
    p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    P.position.setXYZ(i, p.x, p.y, p.z); P.aCol.setXYZ(i, ...p.c); P.aS.setXY(i, p.s0 + (p.s1 - p.s0) * k, p.a * (1 - k) * Math.min(1, k * 8));
  }
  P.position.needsUpdate = P.aCol.needsUpdate = P.aS.needsUpdate = true;
}
