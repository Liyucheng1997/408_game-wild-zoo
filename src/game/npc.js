// 剧情角色：外观、走位、面向玩家；以及半身像渲染
import * as THREE from 'three';
import { buildHuman, animateHuman, setExpr, disposeHuman } from '../sculpt/human.js';
import { G } from './state.js';
import { W, heightAt } from '../world/world.js';
import { Emote } from './fx.js';
import { clamp, lerp } from '../core/geom.js';
import { PLAYER_LOOK } from './player.js';

export const CAST = {
  me: { name: '你', look: PLAYER_LOOK },
  zhou: { name: '老周', full: '周大山 · 饲养员', look: { body: 'm', skin: '#c98f66', hair: '#b9b4ab', hairStyle: 'neat', extra: 'must', extraCol: '#c9c4ba', style: 5, shirt: '#7c8a50', alt: '#e8d9a8', pants: '#6b5a40', shoes: '#4a3424', hat: 'straw', hatCol: '#d6b872', longSleeve: true, old: true } },
  lin: { name: '林夏', full: '林夏 · 兽医', look: { body: 'f', skin: '#f3c6a0', hair: '#2b2230', hairStyle: 'pony', style: 2, shirt: '#f6f8f8', alt: '#5fb0a8', pants: '#3b5062', shoes: '#f1efe9', longSleeve: true } },
  man: { name: '小满', full: '小满 · 八岁', kid: true, look: { body: 'skirt', skin: '#f4c9a6', hair: '#4a2f22', hairStyle: 'twin', style: 0, shirt: '#ffcf4a', pants: '#e8695a', shoes: '#e8e2da' } },
  gao: { name: '高启明', full: '高启明 · 金栖地产', look: { body: 'm', skin: '#eab88e', hair: '#23201f', hairStyle: 'neat', style: 2, shirt: '#2f3a4e', alt: '#f2f3f5', pants: '#2a3344', shoes: '#1f1c1b', longSleeve: true, glasses: '#caa84a' } },
  gran: { name: '奶奶', full: '沈秋禾 · 创始人', look: { body: 'skirt', skin: '#efc19b', hair: '#d9d5cd', hairStyle: 'bun', style: 0, shirt: '#8c6fa8', pants: '#5c4a70', shoes: '#4a3a34', longSleeve: true, old: true, glasses: '#8a6f4a' } },
  mayor: { name: '评审员', full: '市园林局 · 评审员', look: { body: 'f', skin: '#e2a578', hair: '#4a3020', hairStyle: 'bob', style: 2, shirt: '#5a7a9c', alt: '#ffffff', pants: '#39424e', shoes: '#2a2a2e', longSleeve: true, glasses: '#333333' } },
};

export class Npc {
  constructor(key, x, z, heading = 0) {
    const c = CAST[key]; this.kind = 'npc'; this.key = key; this.name = c.name; this.x = x; this.z = z; this.y = 0; this.heading = heading; this.visible = true; this.speed = 0; this.mode = 'idle'; this.expr = 'smile'; this.talk = null; this.target = null; this.faceP = true;
    this.rig = buildHuman(c.look, c.kid ? 0.66 : key === 'gao' ? 1.06 : 1, c.kid); this.rig.root.userData.entity = this; W.scene.add(this.rig.root); this.emote = new Emote(this.rig.root, 1.9); this.place(); G.npcs.push(this);
  }
  setMark(on, k = 'bang') { this.emote.pin = on; if (on) { this.emote.show(k, 1, 0.62); this.emote.timer = 0.9; } else { this.emote.timer = 0; this.emote.sprite.visible = false; } }
  walkTo(x, z, sp = 1.5) { this.speedW = sp; return new Promise((r) => { this.target = { x, z, r }; }); }
  async path(pts, sp) { for (const [x, z] of pts) await this.walkTo(x, z, sp); }
  face(x, z) { this.faceTo = Math.atan2(x - this.x, z - this.z); }
  place() { this.y = Math.max(-0.4, heightAt(this.x, this.z)); this.rig.root.position.set(this.x, this.y, this.z); this.rig.root.rotation.y = this.heading; this.rig.root.visible = this.visible; }
  update(dt) {
    let want = null;
    if (this.target) { const dx = this.target.x - this.x, dz = this.target.z - this.z, d = Math.hypot(dx, dz); if (d < 0.12) { const r = this.target.r; this.target = null; this.speed = 0; r(); } else { want = Math.atan2(dx, dz); this.speed = this.speedW; const s = Math.min(d, this.speed * dt); this.x += dx / d * s; this.z += dz / d * s; } } else { this.speed = 0; const P = G.player; if (this.faceTo != null) want = this.faceTo; else if (this.faceP && P?.active && Math.hypot(P.x - this.x, P.z - this.z) < 7) want = Math.atan2(P.x - this.x, P.z - this.z); }
    if (want != null) { const d = Math.atan2(Math.sin(want - this.heading), Math.cos(want - this.heading)); this.heading += clamp(d, -dt * 5, dt * 5); }
    this.place(); setExpr(this.rig, this.expr); animateHuman(this.rig, this.speed / (this.rig.root.scale.x || 1), dt, this.speed > 0.1 ? 'walk' : this.mode, performance.now() / 1000); this.emote.update(dt, 1 / this.rig.root.scale.x);
  }
  dispose() { W.scene.remove(this.rig.root); disposeHuman(this.rig); const i = G.npcs.indexOf(this); if (i >= 0) G.npcs.splice(i, 1); }
}
export const npc = (k) => G.npcs.find((n) => n.key === k);
export function ensureNpc(k, x, z, h) { let n = npc(k); if (!n) n = new Npc(k, x, z, h); else { n.x = x; n.z = z; if (h != null) n.heading = h; n.visible = true; n.target = null; } return n; }

// ---------- 半身像 ----------
const shots = new Map(); let rt = null, sc = null, cam = null;
export function portrait(key, expr = 'smile') {
  const id = key + expr; if (shots.has(id)) return shots.get(id);
  const S = 360, r = W.renderer;
  if (!sc) { sc = new THREE.Scene(); sc.environment = W.scene.environment; sc.environmentIntensity = 0.35; sc.add(new THREE.HemisphereLight(0xe6f0ff, 0x9a8468, 1.5)); const d = new THREE.DirectionalLight(0xfff0dc, 2.7); d.position.set(-1.4, 2.6, 2.6); sc.add(d); const b = new THREE.DirectionalLight(0xffc98a, 2.0); b.position.set(2.4, 2.0, -2.2); sc.add(b); cam = new THREE.PerspectiveCamera(24, 1, 0.1, 10); rt = new THREE.WebGLRenderTarget(S, S, { samples: 4, type: THREE.HalfFloatType }); }
  const c = CAST[key], g = buildHuman(c.look, 1, c.kid); setExpr(g, expr); for (let i = 0; i < 12; i++) { g.blinkT = 9; animateHuman(g, 0, 0.1, expr === 'sad' ? 'sad' : 'idle', 2.0 - g.sp); }
  g.root.rotation.y = -0.32; sc.add(g.root); const k = c.kid ? 1.62 : 1.45; cam.position.set(0, k + 0.02, c.kid ? 2.5 : 2.05); cam.lookAt(0, k - 0.03, 0); g.root.updateMatrixWorld(true);
  const ca = r.getClearAlpha(), cc = new THREE.Color(); r.getClearColor(cc); r.setClearColor(0x000000, 0); r.setRenderTarget(rt); r.clear(); r.render(sc, cam);
  const px = new Uint16Array(S * S * 4), hf = THREE.DataUtils.fromHalfFloat; r.readRenderTargetPixels(rt, 0, 0, S, S, px); r.setRenderTarget(null); r.setClearColor(cc, ca); sc.remove(g.root); disposeHuman(g);
  const cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d'), im = x.createImageData(S, S);
  const enc = (v) => { v = hf(v) * 0.6; v = (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14); return Math.min(255, Math.pow(Math.max(0, v), 1 / 2.2) * 255); };
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const a = ((S - 1 - j) * S + i) * 4, b = (j * S + i) * 4; im.data[b] = enc(px[a]); im.data[b + 1] = enc(px[a + 1]); im.data[b + 2] = enc(px[a + 2]); im.data[b + 3] = Math.min(1, hf(px[a + 3])) * 255; }
  x.putImageData(im, 0, 0); const u = cv.toDataURL(); shots.set(id, u); return u;
}
export { lerp };
