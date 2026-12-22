// 步行模式：园长本人走进园子，与动物、员工、游客互动；以及相机模式
import * as THREE from 'three';
import { G, notify, emit, spend } from './state.js';
import { W, heightAt, U } from '../world/world.js';
import { grid, idx, inB, toI, toJ, tileX, tileZ, isWater, HALF, N, WATER_Y } from '../core/grid.js';
import { buildHuman, animateHuman, setExpr } from '../sculpt/human.js';
import { habitatAt, removeBuilding, cleanPoops } from './zoo.js';
import { SPECIES } from '../data/defs.js';
import { clamp, lerp } from '../core/geom.js';
import { sfx, cry } from '../audio/audio.js';
import { burst } from './fx.js';
import { SPECS } from '../sculpt/species.js';

export const PLAYER_LOOK = { body: 'm', skin: '#f0bd92', hair: '#33231a', hairStyle: 'short', style: 2, shirt: '#d9973f', alt: '#fff6e6', pants: '#46566b', shoes: '#6b4128', longSleeve: true };
const V = THREE.Vector3;
export const P = {
  active: false, x: 0, z: 40, y: 0, heading: Math.PI, yaw: 0, pitch: 0.18, dist: 4.2, dg: 4.2, speed: 0, rig: null, mode: 'idle', act: 0, keys: new Set(), drag: null, fov: 50, prompt: null, extra: [], near: null, shotT: 0,
};
G.player = P;

export function initPlayer(dom) {
  P.rig = buildHuman(PLAYER_LOOK, 1.02); P.rig.root.visible = false; W.scene.add(P.rig.root);
  dom.addEventListener('pointerdown', (e) => { if (P.active && G.mode !== 'scene') { P.drag = { x: e.clientX, y: e.clientY, m: 0 }; try { dom.setPointerCapture(e.pointerId); } catch { /* 忽略 */ } } });
  dom.addEventListener('pointermove', (e) => { if (!P.drag) return; const k = (G.mode === 'photo' ? 0.0042 * P.fov / 50 : 0.0052), dx = e.clientX - P.drag.x, dy = e.clientY - P.drag.y; P.drag.x = e.clientX; P.drag.y = e.clientY; P.drag.m += Math.abs(dx) + Math.abs(dy); const s = G.mode === 'photo' ? -1 : 1; P.yaw -= dx * k * s * (G.mode === 'photo' ? -1 : 1); P.pitch = clamp(P.pitch + dy * k * (G.mode === 'photo' ? 1 : 1), G.mode === 'photo' ? -0.9 : -0.25, G.mode === 'photo' ? 0.8 : 1.2); });
  dom.addEventListener('pointerup', () => { P.drag = null; });
  dom.addEventListener('wheel', (e) => { if (!P.active || G.mode === 'scene') return; e.preventDefault(); if (G.mode === 'photo') P.fov = clamp(P.fov * (1 + Math.sign(e.deltaY) * 0.1), 9, 62); else P.dg = clamp(P.dg * (1 + Math.sign(e.deltaY) * 0.12), 2.2, 9); }, { passive: false });
  window.addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') return; P.keys.add(e.code); if (P.active && G.mode === 'walk' && !e.repeat && document.querySelector('#modal').classList.contains('hidden')) { const h = P.extra.find((q) => q.code === e.code); if (h) h.fn(); } });
  window.addEventListener('keyup', (e) => P.keys.delete(e.code));
  window.addEventListener('blur', () => P.keys.clear());
}

export function enterWalk(x, z) {
  if (x != null && canStand(x, z)) { P.x = x; P.z = z; } else if (!canStand(P.x, P.z)) { P.x = 0; P.z = tileZ(50); }
  P.active = true; G.mode = 'walk'; P.rig.root.visible = true; P.dist = Math.max(P.dg, 7); P.fov = 50; emit('mode');
}
export function exitWalk() { P.active = false; G.mode = 'build'; P.rig.root.visible = false; W.camera.fov = 45; W.camera.updateProjectionMatrix(); P.prompt = null; P.extra = []; emit('mode'); }
export function enterPhoto() { if (!P.active) enterWalk(); G.mode = 'photo'; P.pitch = 0; P.fov = 46; P.rig.root.visible = false; emit('mode'); }
export function exitPhoto() { G.mode = 'walk'; P.pitch = 0.18; P.rig.root.visible = true; P.fov = 50; emit('mode'); }

const carn = (h) => h && G.animals.some((a) => a.hab === h.id && SPECIES[a.species].diet === 'carn' && !a.isBaby());
export function canStand(x, z) {
  if (z > HALF - 0.4) return Math.abs(x) < 3 && z < HALF + 15;
  const i = toI(x), j = toJ(z); if (!inB(i, j)) return false; const k = idx(i, j);
  if (grid.occ[k] >= 0 && !grid.path[k]) { const b = G.buildings.get(grid.occ[k]); if (b && !['bench', 'mud'].includes(b.type)) { const r = b.type === 'lamp' || b.type === 'bin' ? 0.35 : b.type === 'ruin' ? 0.8 : 0.98; if (Math.abs(x - tileX(i)) < r && Math.abs(z - tileZ(j)) < r) return false; } }
  return heightAt(x, z) > WATER_Y - 0.55;
}
let warnT = 0;
function tryMove(nx, nz) {
  if (!canStand(nx, nz)) return false;
  const a = idx(toI(P.x), toJ(P.z)), b = idx(toI(nx), toJ(nz));
  if (nz < HALF && P.z < HALF && a !== b && grid.hab[a] !== grid.hab[b]) {
    const h = habitatAt(grid.hab[b] >= 0 ? b : a), g = h?.gate; if (!g) { if (grid.hab[b] >= 0 && carn(h)) return false; P.x = nx; P.z = nz; return true; }
    const inK = idx(g.i, g.j), outK = idx(g.oi, g.oj);
    if (!((a === inK && b === outK) || (a === outK && b === inK))) return false;
    if (grid.hab[b] >= 0 && carn(h)) { if (G.time - warnT > 4) { warnT = G.time; notify('里面住着猛兽，隔着栅栏看就好', 'bang', 'info'); } return false; }
  }
  P.x = nx; P.z = nz; return true;
}

// ---------- 互动 ----------
function doFeed(a) {
  if (a.needs.food > 97 && a.fedT > G.time - 20) { notify(`${a.name} 吃饱了，把头扭到一边`, 'smile'); return; }
  if (!spend(5, 'upkeep')) return;
  a.fedT = G.time; P.mode = 'feed'; P.act = 2.4; P.heading = Math.atan2(a.x - P.x, a.z - P.z); a.setState(a.species === 'elephant' ? 'greet' : 'graze', 3.2); a.faceTo = { x: P.x, z: P.z };
  setTimeout(() => { a.needs.food = Math.min(100, a.needs.food + 35); a.emote.show('heart', 2.2); burst(a.x, a.y + a.height * a.scale * 0.8, a.z); sfx('heart'); if (a.bondDay !== G.day || (a.feeds || 0) < 2) { a.feeds = a.bondDay === G.day ? (a.feeds || 0) + 1 : 1; a.bondDay = G.day; a.addBond(a.trait === 'glutton' ? 9 : 6); } G.stats.fed++; emit('feed', a); }, 1100);
}
function doPet(a) {
  if (a.sick?.k === 'lonely') a.comfort = (a.comfort || 0) + 1;
  P.mode = 'feed'; P.act = 2.6; P.heading = Math.atan2(a.x - P.x, a.z - P.z); a.faceTo = { x: P.x, z: P.z };
  const ok = a.bond > (a.trait === 'shy' ? 25 : 8) || Math.random() < 0.6;
  if (!ok) { a.emote.show('ask', 2); a.setState('idle', 2); notify(`${a.name} 往后退了半步，先喂它点吃的吧`, 'ask'); return; }
  a.setState('greet', 4); setTimeout(() => { a.emote.show('heart', 2.4); burst(a.x, a.y + a.height * a.scale * 0.8, a.z, [1, 0.55, 0.65], 12); sfx('heart'); cry(a.species, a.x, a.z, 1.25); if (a.petDay !== G.day) { a.petDay = G.day; a.addBond(5); a.needs.fun = Math.min(100, a.needs.fun + 25); } emit('pet', a); }, 800);
}

function scan() {
  const list = [], f = { x: Math.sin(P.heading), z: Math.cos(P.heading) }; let best = null, bs = 1e9;
  const cand = (o, r, mk) => { const dx = o.x - P.x, dz = o.z - P.z, d = Math.hypot(dx, dz); if (d > r) return; const s = d - (dx * f.x + dz * f.z) / (d + 0.01) * 0.9; if (s < bs) { bs = s; best = mk; } };
  for (const n of G.npcs) if (n.visible && n.talk) cand(n, 3, () => ({ title: n.name, obj: n, acts: [{ k: 'E', code: 'KeyE', t: '交谈', fn: () => n.talk(n) }] }));
  for (const s of G.sceneObjs || []) cand(s, s.r || 2.6, () => ({ title: s.title, obj: s, acts: [{ k: 'E', code: 'KeyE', t: s.verb || '查看', fn: s.fn }] }));
  for (const a of G.animals) { const L = (SPECS[a.species].bones.head[2] * (SPECS[a.species].scale ?? 1) + 0.6) * a.scale; cand(a, 2.5 + L, () => { const same = grid.hab[idx(toI(P.x), toJ(P.z))] === a.hab || a.bond > 30; const acts = [{ k: 'E', code: 'KeyE', t: '喂食 $5', fn: () => doFeed(a) }]; if (a.sp.gentle && same) acts.push({ k: 'R', code: 'KeyR', t: '抚摸', fn: () => doPet(a) }); if (a.sick) acts.unshift({ k: 'T', code: 'KeyT', t: '诊治', fn: () => emit('diagnose', a) }); return { title: a.name, animal: a, obj: a, acts }; }); }
  for (const b of G.buildings.values()) if (b.type === 'ruin') cand({ x: tileX(b.i), z: tileZ(b.j) }, 2.6, () => ({ title: '废墟', obj: b, acts: [{ k: 'E', code: 'KeyE', t: '清理', fn: () => { P.mode = 'work'; P.act = 1.6; sfx('build'); setTimeout(() => { if (!G.buildings.has(b.id)) return; removeBuilding(b, 0); for (let i = 0; i < 3; i++) burst(tileX(b.i), 0.4, tileZ(b.j), [0.7, 0.6, 0.45], 10, 1.1); sfx('build'); G.money += 200; emit('ruin', b); }, 1300); } }] }));
  if (!best) {
    for (const l of G.litter) cand(l, 1.8, () => ({ title: '垃圾', obj: l, acts: [{ k: 'E', code: 'KeyE', t: '捡起', fn: () => { const i = G.litter.indexOf(l); if (i >= 0) { G.litter.splice(i, 1); W.scene.remove(l.mesh); P.mode = 'work'; P.act = 0.7; sfx('plant'); } } }] }));
    for (const g of G.guests) if (g.rig.root.visible && g.state !== 'enter') cand(g, 1.9, () => ({ title: g.name, obj: g, acts: [{ k: 'E', code: 'KeyE', t: '打招呼', fn: () => { P.mode = 'wave'; P.act = 1.5; if (!g.greeted) { g.greeted = true; g.happy = Math.min(100, g.happy + 6); } g.think(['园长好！', '我好喜欢这里！', '下次还来！', '能和您合个影吗？'][Math.floor(Math.random() * 4)], 'smile'); } }] }));
    const h = habitatAt(idx(clamp(toI(P.x), 0, N - 1), clamp(toJ(P.z), 0, N - 1))); if (h && h.poops.length) for (const p of h.poops) cand(p.position, 1.7, () => ({ title: '粪便', obj: p, acts: [{ k: 'E', code: 'KeyE', t: '清理', fn: () => { cleanPoops(h); P.mode = 'work'; P.act = 1; sfx('plant'); } }] }));
  }
  const r = best ? best() : null; P.prompt = r; P.extra = r ? r.acts : list; P.near = r?.animal || null;
}

let scanT = 0, stepT = 0;
const _p = new V(), _l = new V();
export function updatePlayer(dt) {
  if (!P.active) return;
  const K = P.keys; let mx = 0, mz = 0;
  if (G.mode === 'walk') { if (K.has('KeyW') || K.has('ArrowUp')) mz += 1; if (K.has('KeyS') || K.has('ArrowDown')) mz -= 1; if (K.has('KeyA') || K.has('ArrowLeft')) mx += 1; if (K.has('KeyD') || K.has('ArrowRight')) mx -= 1; if (P.stick) { mx -= P.stick.x; mz -= P.stick.y; } if (K.has('KeyQ')) P.yaw += dt * 1.8; }
  if (P.act > 0) { P.act -= dt; mx = mz = 0; if (P.act <= 0) P.mode = 'idle'; }
  const m = Math.hypot(mx, mz), run = K.has('ShiftLeft') || K.has('ShiftRight') || P.autoRun, want = m > 0.05 ? (run ? 5.0 : 2.5) * Math.min(1, m) : 0;
  P.speed = lerp(P.speed, want, 1 - Math.exp(-dt * 10));
  if (m > 0.05) {
    // 镜头朝向：从相机看向角色
    const a = Math.atan2(mx, mz) + P.yaw + Math.PI, d = Math.atan2(Math.sin(a - P.heading), Math.cos(a - P.heading)); P.heading += d * (1 - Math.exp(-dt * 11));
    const s = P.speed * dt, vx = Math.sin(P.heading) * s, vz = Math.cos(P.heading) * s; if (!tryMove(P.x + vx, P.z + vz)) { if (!tryMove(P.x + vx, P.z)) tryMove(P.x, P.z + vz); }
    stepT -= dt * P.speed; if (stepT < 0) { stepT = 1.15; sfx('step'); }
  }
  const g = Math.max(heightAt(P.x, P.z), WATER_Y - 0.35); P.y = lerp(P.y, g, 1 - Math.exp(-dt * 14));
  P.rig.root.position.set(P.x, P.y, P.z); P.rig.root.rotation.y = P.heading;
  const near = P.near; if (near) { const w = Math.atan2(near.x - P.x, near.z - P.z) - P.heading; P.rig.lookY = lerp(P.rig.lookY || 0, clamp(Math.atan2(Math.sin(w), Math.cos(w)), -0.9, 0.9), 0.1); } else P.rig.lookY = lerp(P.rig.lookY || 0, 0, 0.1);
  setExpr(P.rig, near && P.act > 0 ? 'happy' : 'smile'); animateHuman(P.rig, P.speed, dt, P.speed > 0.2 ? 'walk' : P.mode, G.time);
  U.uBend.value[0].set(P.x, P.z, 0.75);
  if (G.mode === 'scene') return;
  scanT -= dt; if (scanT < 0) { scanT = 0.12; if (G.mode === 'walk' && P.act <= 0) scan(); else if (G.mode !== 'walk') { P.prompt = null; P.extra = []; } }
  // ---- 镜头 ----
  const c = W.camera; let fov = P.fov;
  if (G.mode === 'photo') {
    P.fovC = lerp(P.fovC || fov, fov, 1 - Math.exp(-dt * 10)); const cp = Math.cos(P.pitch), wob = Math.sin(G.time * 0.9) * 0.0016 * (50 / fov), a = P.yaw + Math.PI;
    _p.set(P.x, P.y + 1.52, P.z); c.position.copy(_p); _l.set(P.x + Math.sin(a + wob) * cp, P.y + 1.52 - Math.sin(P.pitch + wob * 0.7), P.z + Math.cos(a + wob) * cp); c.lookAt(_l); c.fov = P.fovC;
  } else {
    P.dist = lerp(P.dist, P.dg, 1 - Math.exp(-dt * 6)); const cp = Math.cos(P.pitch), tx = P.x, ty = P.y + 1.42, tz = P.z; let d = P.dist;
    for (let q = 0.6; q < d; q += 0.35) { const x = tx + Math.sin(P.yaw) * cp * q, z = tz + Math.cos(P.yaw) * cp * q, y = ty + Math.sin(P.pitch) * q; const i = toI(x), j = toJ(z); if (y < heightAt(x, z) + 0.2) { d = q - 0.2; break; } if (inB(i, j) && grid.occ[idx(i, j)] >= 0) { const b = G.buildings.get(grid.occ[idx(i, j)]); if (b && !['lamp', 'bench', 'bin', 'ruin', 'mud', 'trough', 'feeder', 'lantern', 'edu'].includes(b.type) && y < 2.6) { d = Math.max(1.0, q - 0.4); break; } } }
    P.dc = lerp(P.dc || d, d, 1 - Math.exp(-dt * (d < (P.dc || d) ? 20 : 5))); c.position.set(tx + Math.sin(P.yaw) * cp * P.dc, ty + Math.sin(P.pitch) * P.dc, tz + Math.cos(P.yaw) * cp * P.dc); _l.set(tx, ty + 0.1, tz); c.lookAt(_l); c.fov = lerp(c.fov, 52, 0.1);
  }
  c.updateProjectionMatrix();
}
