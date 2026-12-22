// 剧情演出：对话、选项、字幕卡、运镜
import * as THREE from 'three';
import { G, emit } from './state.js';
import { W } from '../world/world.js';
import { P } from './player.js';
import { CAST, portrait } from './npc.js';
import { sfx } from '../audio/audio.js';
import { clamp } from '../core/geom.js';

const $ = (s) => document.querySelector(s), V = (a) => new THREE.Vector3(...a);
export const S = { skip: false, cam: null, on: 0, prev: 'walk' };
const ease = (t) => t * t * (3 - 2 * t);
const pend = new Set();
// 可被「跳过」打断的等待
export const wait = (ms) => new Promise((r) => { const f = () => { pend.delete(f); clearTimeout(t); r(); }; const t = setTimeout(f, S.skip ? 0 : ms); pend.add(f); });

export function begin() {
  if (S.on++) return;
  S.prev = P.active ? 'walk' : 'build'; if (G.mode === 'photo') P.rig.root.visible = true;
  S.skip = false; G.mode = 'scene'; G.lock++; P.keys.clear(); P.speed = 0; P.prompt = null; P.extra = [];
  document.body.classList.add('scene'); S.cam = { p: W.camera.position.clone(), l: camLook(), f: W.camera.fov, t: 1, d: 1 }; S.cam.p0 = S.cam.p.clone(); S.cam.l0 = S.cam.l.clone(); S.cam.f0 = S.cam.f; emit('mode');
}
export function end(mode) {
  if (--S.on > 0) return; S.on = 0; G.lock = Math.max(0, G.lock - 1); G.music = null;
  if (key) key.intensity = 0;
  document.body.classList.remove('scene'); $('#dlg').classList.remove('show'); S.cam = null; S.skip = false; mode ||= S.prev;
  if (mode === 'walk') { G.mode = 'walk'; P.active = true; P.rig.root.visible = true; P.dc = Math.hypot(W.camera.position.x - P.x, W.camera.position.z - P.z); } else { G.mode = 'build'; P.active = false; P.rig.root.visible = false; W.camera.fov = 45; W.camera.updateProjectionMatrix(); }
  emit('mode'); emit('sceneEnd');
}
const camLook = () => { const d = new THREE.Vector3(); W.camera.getWorldDirection(d); return W.camera.position.clone().addScaledVector(d, 6); };

// 镜头：shot([x,y,z], [x,y,z], 秒, fov)；pts 可给多个途经点
export function shot(p, l, dur = 0, fov = 42, wt = true) {
  const c = S.cam; if (!c) return Promise.resolve(); c.p0 = W.camera.position.clone(); c.l0 = c.l.clone(); c.f0 = W.camera.fov; c.p = V(p); c.l = V(l); c.f = fov; c.t = 0; c.d = S.skip ? 0.001 : Math.max(0.001, dur); c.drift = 0;
  if (dur === 0) { c.p0.copy(c.p); c.l0.copy(c.l); c.f0 = fov; } return wt ? wait(dur * 1000) : Promise.resolve();
}
export function closeUp(n, d = 1.5, side = 0.45, dur = 0, fov = 34) { const h = n.heading + side, y = (n.y || 0) + (n.h ?? (n.key === 'man' ? 1.02 : 1.46)); return shot([n.x + Math.sin(h) * d, y + 0.05, n.z + Math.cos(h) * d], [n.x, y - 0.06, n.z], dur, fov, false); }
export function overShoulder(a, b, dur = 0) { const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, y = (b.y || 0) + (b.key === 'man' ? 1.05 : 1.42); const kd = b.key === 'man'; return shot([a.x - ux * 1.15 - uz * (kd ? 0.85 : 0.62), y + (kd ? 0.72 : 0.22), a.z - uz * 1.15 + ux * (kd ? 0.85 : 0.62)], [b.x, y - 0.08, b.z], dur, 38, false); }
// 跟拍灯：夜间演出时给人物一点暖光
let key = null;
function keyLight(l) { if (!key) { key = new THREE.PointLight(0xffc48a, 0, 11, 1.5); W.scene.add(key); } const d = new THREE.Vector3().subVectors(W.camera.position, l).setY(0).normalize(); key.position.set(l.x + d.x * 1.7 - d.z * 1.5, l.y + 1.3, l.z + d.z * 1.7 + d.x * 1.5); key.intensity += ((l && W.night > 0.3 && G.music !== 'moon' ? 9 * W.night : 0) - key.intensity) * 0.08; }
export function updateScene(dt) {
  const c = S.cam; if (!c) return; c.t += dt; const k = ease(clamp(c.t / c.d, 0, 1)); c.drift = (c.drift || 0) + dt;
  W.camera.position.lerpVectors(c.p0, c.p, k); const l = new THREE.Vector3().lerpVectors(c.l0, c.l, k); if (k >= 1) { W.camera.position.x += Math.sin(c.drift * 0.35) * 0.025; W.camera.position.y += Math.sin(c.drift * 0.27) * 0.015; } if (k < 1) c.lc = l; W.camera.lookAt(l); keyLight(l); W.camera.fov = c.f0 + (c.f - c.f0) * k; W.camera.updateProjectionMatrix(); if (k >= 1) { c.l0.copy(c.l); }
}

// ---------- 对话 ----------
let adv = null;
export function advance() { if (adv) adv(); }
export function say(who, text, expr = 'smile', o = {}) {
  if (S.skip) return Promise.resolve();
  const d = $('#dlg'), c = CAST[who] || { name: who }, n = G.npcs.find((q) => q.key === who); d.classList.add('show'); d.classList.toggle('narr', !CAST[who]);
  $('#dlgName').textContent = CAST[who] ? c.name : ''; const im = $('#dlgImg'); if (CAST[who]) { im.src = portrait(who, expr); im.style.display = ''; im.classList.remove('pop'); void im.offsetWidth; im.classList.add('pop'); } else im.style.display = 'none';
  if (n) { n.expr = expr; n.rig.talking = true; if (o.mode) n.mode = o.mode; else if (n.mode === 'idle' || n.mode === 'talk') n.mode = 'talk'; }
  const el = $('#dlgText'), ch = [...text]; let i = 0; el.textContent = ''; $('#dlgNext').style.opacity = 0; $('#dlgOpts').innerHTML = '';
  return new Promise((res) => {
    const fin = () => { clearInterval(tm); el.textContent = text; i = ch.length; $('#dlgNext').style.opacity = 1; if (n) { n.rig.talking = false; if (n.mode === 'talk') n.mode = 'idle'; } };
    const tm = setInterval(() => { if (i >= ch.length) return fin(); el.textContent += ch[i++]; if (i % 3 === 0) sfx('type'); }, 34);
    adv = () => { if (i < ch.length) fin(); else { adv = null; if (n) n.rig.talking = false; res(); } };
  });
}
export function choose(opts) {
  const d = $('#dlg'); d.classList.add('show'); const b = $('#dlgOpts'); $('#dlgNext').style.opacity = 0; adv = null;
  b.innerHTML = opts.map((o, i) => `<button class="opt" data-o="${i}">${o.t || o}${o.t && o.sub ? `<small>${o.sub}</small>` : ''}</button>`).join('');
  return new Promise((r) => { b.onclick = (e) => { const q = e.target.closest('[data-o]'); if (!q) return; sfx('click'); b.innerHTML = ''; b.onclick = null; r(+q.dataset.o); }; });
}
export function hideDlg() { $('#dlg').classList.remove('show'); }
export function skipScene() { S.skip = true; for (const f of [...pend]) f(); if (adv) { const a = adv; adv = null; a(); a && adv && adv(); } if (S.cam) { S.cam.d = 0.001; S.cam.t = 1; } for (const n of G.npcs) if (n.target) { n.x = n.target.x; n.z = n.target.z; } $('#card').classList.remove('show'); $('#letter').classList.remove('show'); if (S.release) S.release(); }

// ---------- 章节卡 / 信件 / 黑场 ----------
export async function chapter(n, name, sub) { if (S.skip) return; const c = $('#card'); c.innerHTML = `<div class="cn">第${'〇一二三四五六'[n]}章</div><div class="ct">${name}</div><div class="cs">${sub || ''}</div>`; c.classList.add('show'); sfx('fanfare'); await wait(3600); c.classList.remove('show'); await wait(700); }
export function letter(html, btn = '收好') {
  if (S.skip) return Promise.resolve(); const c = $('#letter'); c.innerHTML = `<div class="paper">${html}<button class="lg-pill primary" data-ok>${btn}</button></div>`; c.classList.add('show'); sfx('page');
  return new Promise((r) => { const f = () => { S.release = null; c.classList.remove('show'); r(); }; S.release = f; c.querySelector('[data-ok]').onclick = () => { sfx('click'); f(); }; });
}
export function fade(to, ms = 700) {
  const u = W.post.u.uFade, a = u.value, t0 = performance.now(); if (S.skip) { u.value = to; return Promise.resolve(); }
  return new Promise((r) => { const f = () => { const k = clamp((performance.now() - t0) / ms, 0, 1); u.value = a + (to - a) * k; if (k < 1) requestAnimationFrame(f); else r(); }; f(); setTimeout(() => { u.value = to; r(); }, ms + 300); });
}
