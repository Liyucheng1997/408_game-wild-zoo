// 视觉反馈：表情气泡、飘字
import * as THREE from 'three';
import { W } from '../world/world.js';

const texCache = new Map();
function bubbleTex(emoji) {
  let t = texCache.get(emoji);
  if (t) return t;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = 'rgba(255,255,255,0.96)';
  g.beginPath();
  g.arc(64, 58, 50, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(52, 100); g.lineTo(64, 124); g.lineTo(76, 100);
  g.fill();
  g.font = '62px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(emoji, 64, 62);
  t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(emoji, t);
  return t;
}

const matCache = new Map();
function bubbleMat(emoji) {
  let m = matCache.get(emoji);
  if (!m) { m = new THREE.SpriteMaterial({ map: bubbleTex(emoji), depthWrite: false, transparent: true }); matCache.set(emoji, m); }
  return m;
}

// 附着在实体上方的表情
export class Emote {
  constructor(parent, height) {
    this.sprite = new THREE.Sprite(bubbleMat('❤️'));
    this.sprite.visible = false;
    this.sprite.renderOrder = 10;
    this.sprite.position.y = height;
    this.base = height;
    this.timer = 0;
    this.emoji = null;
    parent.add(this.sprite);
  }
  show(emoji, dur = 2.5, size = 0.8) {
    if (this.emoji !== emoji) { this.sprite.material = bubbleMat(emoji); this.emoji = emoji; }
    this.sprite.visible = true;
    this.timer = dur;
    this.dur = dur;
    this.size = size;
  }
  update(dt, scaleComp = 1) {
    if (this.timer <= 0) return;
    this.timer -= dt;
    const s = Math.min(1, (this.dur - this.timer) * 6, this.timer * 4) * this.size * scaleComp;
    this.sprite.scale.set(s, s, s);
    this.sprite.position.y = this.base + Math.sin(this.timer * 4) * 0.05;
    if (this.timer <= 0) this.sprite.visible = false;
  }
  setHeight(h) { this.base = h; }
}

// 飘字
const floaters = [];
function textSprite(text, color) {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 64;
  const g = cv.getContext('2d');
  g.font = 'bold 44px -apple-system,"PingFang SC","Microsoft YaHei",sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 8;
  g.strokeStyle = 'rgba(0,0,0,0.55)';
  g.strokeText(text, 128, 34);
  g.fillStyle = color;
  g.fillText(text, 128, 34);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false }));
  s.scale.set(2.4, 0.6, 1);
  s.renderOrder = 20;
  return s;
}
const textCache = new Map();
export function floatText(text, x, y, z, color = '#3ddc84') {
  if (floaters.length > 40) return;
  const key = text + color;
  let proto = textCache.get(key);
  if (!proto) { proto = textSprite(text, color); textCache.set(key, proto); }
  const s = new THREE.Sprite(proto.material.clone());
  s.scale.copy(proto.scale);
  s.position.set(x, y, z);
  s.renderOrder = 20;
  W.scene.add(s);
  floaters.push({ s, t: 0 });
}
export function updateFx(dt) {
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.t += dt;
    f.s.position.y += dt * 1.2;
    f.s.material.opacity = 1 - Math.max(0, f.t - 0.8) / 0.8;
    if (f.t > 1.6) { W.scene.remove(f.s); f.s.material.dispose(); floaters.splice(i, 1); }
  }
}
