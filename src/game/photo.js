// 相机：识别取景框中的动物、评分、图鉴与相册
import * as THREE from 'three';
import { G, emit, notify } from './state.js';
import { W, render } from '../world/world.js';
import { SPECIES, SHOTS } from '../data/defs.js';
import { P } from './player.js';
import { saveAlbum } from './save.js';
import { sfx } from '../audio/audio.js';
import { clamp } from '../core/geom.js';
import { SPECS } from '../sculpt/species.js';
import { STATE_TEXT } from '../entities/animal.js';

export const FILTERS = [{ k: 'none', n: '原色' }, { k: 'warm', n: '暖阳' }, { k: 'film', n: '胶片' }, { k: 'mono', n: '黑白' }, { k: 'dream', n: '梦境' }];
export const cam = { filter: 0, subject: null, score: 0, parts: null, req: null };
const v = new THREE.Vector3(), w = new THREE.Vector3();
const beh = (a) => (['eat', 'graze', 'bamboo'].includes(a.state) ? 'eat' : a.state === 'sleep' ? 'sleep' : ['play', 'call', 'display', 'greet', 'swimIdle'].includes(a.state) || a.curSpeed > a.sp.walk * 2 ? 'act' : 'any');

export function analyze() {
  const c = W.camera; let best = null;
  for (const a of [...G.animals, ...(G.moonDeer ? [G.moonDeer] : [])]) {
    const S = SPECS[a.species], sc = (S.scale ?? 1) * a.scale, H = (a.height ?? 1.4) * a.scale, d = Math.hypot(a.x - c.position.x, a.z - c.position.z); if (d > 60) continue;
    v.set(a.x, a.y + H * 0.55, a.z).project(c); if (v.z > 1 || Math.abs(v.x) > 0.95 || Math.abs(v.y) > 0.95) continue;
    const L = Math.max(H, 1.4 * sc), frac = L / (2 * d * Math.tan((c.fov * Math.PI) / 360)); // 占画面高度比例
    const s = frac * (1.3 - Math.hypot(v.x, v.y)); if (!best || s > best.s) best = { a, s, frac, x: v.x, y: v.y, d };
  }
  cam.subject = best;
  if (!best) { cam.score = 0; cam.parts = null; return null; }
  const { a, frac, x, y } = best, size = 32 * clamp(1 - Math.abs(Math.log(frac / 0.62)) / 1.9, 0, 1);
  const third = Math.min(...[-0.33, 0, 0.33].map((t) => Math.abs(x - t))), comp = 20 * clamp(1 - third * 3, 0, 1) * clamp(1.25 - Math.abs(y) * 1.2, 0, 1);
  const f = Math.cos(a.heading + (a.a?.look || 0) - Math.atan2(W.camera.position.x - a.x, W.camera.position.z - a.z)), face = 16 * clamp(f * 0.6 + 0.55, 0, 1);
  const h = G.hour, light = 14 * (h > 5.8 && h < 8.2 || h > 16.6 && h < 19.3 ? 1 : W.night > 0.6 ? 0.45 : 0.68), b = beh(a), act = { any: 4, eat: 10, sleep: 9, act: 14 }[b], bonus = (a.isBaby?.() ? 6 : 0) + (a.morph ? 8 : 0) + (a.species === 'moondeer' ? 20 : 0);
  cam.parts = { size, comp, face, light, act, bonus }; cam.beh = b; cam.score = Math.round(clamp(size + comp + face + light + act + bonus + 4, 0, 100)); return best;
}
export const grade = (s) => (s >= 90 ? 'S' : s >= 78 ? 'A' : s >= 62 ? 'B' : s >= 45 ? 'C' : 'D');

export function updatePhoto(dt) {
  const u = W.post.u, on = G.mode === 'photo';
  u.uDof.value += ((on ? 1 : 0) - u.uDof.value) * Math.min(1, dt * 5); if (u.uDof.value < 0.01) u.uDof.value = 0;
  const f = on ? FILTERS[cam.filter].k : 'none';
  const T = { none: [1.04, 0.24, 0.42, [0.95, 1, 1.07], [1.035, 1, 0.955]], warm: [1.12, 0.26, 0.45, [1.0, 0.97, 0.94], [1.10, 1.0, 0.86]], film: [0.86, 0.34, 0.6, [0.92, 1.03, 1.05], [1.07, 1.01, 0.90]], mono: [0.0, 0.45, 0.6, [1, 1, 1], [1, 1, 1]], dream: [1.2, 0.05, 0.3, [1.06, 0.98, 1.12], [1.05, 0.98, 1.03]] }[f];
  u.uSat.value = T[0]; u.uCon.value = T[1]; u.uVig.value = T[2]; u.uTintLo.value.set(...T[3]); u.uTintHi.value.set(...T[4]);
  if (!on) return; analyze(); const s = cam.subject; const d = s ? w.set(s.a.x, s.a.y + s.a.height * s.a.scale * 0.6, s.a.z).distanceTo(W.camera.position) : 9; u.uFocus.value += (d - u.uFocus.value) * Math.min(1, dt * 7); u.uAperture.value = 0.62;
}

export function shoot() {
  if (P.shotT > performance.now()) return null; P.shotT = performance.now() + 900; analyze(); render(); if (cam.filter === 4) W.post.u.uBloom.value += 0.2;
  const src = W.renderer.domElement, cv = document.createElement('canvas'), w0 = 560, h0 = 350; cv.width = w0; cv.height = h0; const g = cv.getContext('2d'), r = Math.min(src.width / w0, src.height / h0), sw = w0 * r, sh = h0 * r; g.imageSmoothingQuality = 'high'; g.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, w0, h0);
  const s = cam.subject, a = s?.a, b = cam.beh, tags = a ? [SPECIES[a.species]?.name || '月光鹿', a.state && STATE_TEXT[a.state]].filter(Boolean) : ['风景'];
  const ph = { img: cv.toDataURL('image/jpeg', 0.82), day: G.day, hour: G.hour, score: a ? cam.score : 0, sp: a?.species || null, name: a?.name || null, tags, b, baby: !!a?.isBaby?.(), morph: a?.morph || null };
  G.album.push(ph); if (G.album.length > 36) { const i = G.album.findIndex((q) => !q.keep); G.album.splice(i < 0 ? 0 : i, 1); } saveAlbum(); G.stats.photos++; sfx('shutter'); W.post.u.uFlash.value = 0.75; const t = setInterval(() => { W.post.u.uFlash.value *= 0.72; if (W.post.u.uFlash.value < 0.01) { W.post.u.uFlash.value = 0; clearInterval(t); } }, 16);
  if (a) {
    const D = (G.dex[a.species] ||= {}); const got = []; const add = (k) => { if (!D[k] || D[k] < ph.score) { if (!D[k]) got.push(k); D[k] = Math.max(1, ph.score); } }; add('any'); if (b !== 'any') add(b); if (ph.baby) add('baby');
    if (got.length) { const cc = got.length * 2; G.cc += cc; notify(`图鉴更新：${SPECIES[a.species]?.name || '月光鹿'} · ${got.map((k) => SHOTS[k]).join('、')}，+${cc} 保育点数`, 'book', 'good'); }
  }
  emit('photo', ph); return ph;
}
