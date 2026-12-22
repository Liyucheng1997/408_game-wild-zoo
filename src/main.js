// 入口：加载模型、初始化世界与界面、主循环
import * as THREE from 'three';
import { W, initWorld, setTime, worldFrame, render, U, SKY, setQuality } from './world/world.js';
import { CameraRig } from './world/camera.js';
import { G, on, notify } from './game/state.js';
import { simUpdate, entitiesUpdate, computeRating, updateWelfare } from './game/sim.js';
import { initTools } from './game/tools.js';
import { initUI, sel, setSpeed, updateHud, ask } from './ui/ui.js';
import { makeThumbs } from './ui/thumbs.js';
import { updateFx } from './game/fx.js';
import { newGame, load, save, hasSave, saveInfo } from './game/save.js';
import { initPlayer, updatePlayer, P } from './game/player.js';
import { updateScene, S } from './game/scene.js';
import { updateStory, intro, start as startStory, cur, STEPS, CH } from './game/story.js';
import { updatePhoto } from './game/photo.js';
import { loadModels } from './sculpt/loader.js';
import { prebuildHumans, buildHuman, animateHuman } from './sculpt/human.js';
import { setFigureBuilder } from './models/props.js';
import { CAST } from './game/npc.js';
import { initAudio, updateAudio, sfx } from './audio/audio.js';
import { tileX, tileZ, isWater, idx, toI, toJ, inB } from './core/grid.js';
import { SPECS } from './sculpt/species.js';
import { FADE } from './core/mats.js';
import { updateLampLights } from './game/zoo.js';
import './game/events.js';

const $ = (s) => document.querySelector(s), tick = () => new Promise((r) => setTimeout(r));
const bar = (v, m) => { $('#ldBar').style.width = Math.round(v * 100) + '%'; if (m) $('#loadMsg').textContent = m; };

async function boot() {
  const T0 = performance.now(), mark = (n) => import.meta.env.DEV && console.log(n, Math.round(performance.now() - T0));
  let q = null; try { q = localStorage.getItem('wildzoo_q'); } catch { /* 忽略 */ }
  await tick();
  // 雕像：青铜质感的奶奶
  setFigureBuilder((k) => { const f = buildHuman(CAST[k === 'grandma' ? 'gran' : k].look, 1); for (let i = 0; i < 10; i++) animateHuman(f, 0, 0.1, 'wave', 1.4 - f.sp); const m = new THREE.MeshStandardMaterial({ color: '#8d7346', metalness: 0.65, roughness: 0.48 }); f.root.traverse((o) => { if (o.isMesh) o.material = m; }); return f.root; });
  const models = loadModels(Object.keys(SPECS), (v) => bar(0.05 + v * 0.55, v < 0.5 ? '正在唤醒动物们' : '大象还想再睡五分钟'));
  await tick(); initWorld($('#view'), q || 'high'); mark('world'); await models; mark('models');
  bar(0.62, '给大家梳理毛发'); await tick(); for (const _ of prebuildHumans()) await tick();
  mark('humans'); bar(0.7, '粉刷招牌'); await makeThumbs((v) => bar(0.7 + v * 0.22));
  mark('thumbs'); bar(0.93, '种下最后一棵樱花'); await tick();
  const rig = new CameraRig(W.camera, W.renderer.domElement);
  initPlayer(W.renderer.domElement); initTools(W.renderer.domElement, $('#tooltip')); initUI(rig);
  const saved = hasSave(); let has = saved && load(); if (!has) newGame();
  if (has) { const i = saveInfo(); $('#bContinue').classList.remove('hidden'); $('#bContinue').innerHTML = `继续<small>第 ${i.day} 天 · ${CH[i.ch] || '尾声'}</small>`; $('#bNew').textContent = '重新开始'; }
  updateWelfare(); computeRating();
  // 标题画面：黄昏慢镜头
  const menu = { on: true, t: 0 }, star = G.animals.find((a) => a.story === 'aman') || G.animals[0], keep = { hour: G.hour, x: star?.x, z: star?.z };
  if (star) { star.x = tileX(24); star.z = tileZ(39.5); star.heading = 0.9; star.setState('idle', 9999); star.needs.food = 80; } G.hour = 17.7; SKY.cloud = 0.4;

  const begin = async (fresh) => {
    initAudio(); sfx('click'); if (fresh && has && !(await ask('重新开始？', '当前进度会被覆盖。', '重新开始'))) return;
    $('#start').classList.add('out'); setTimeout(() => $('#start').remove(), 1000); if (fresh) { if (has) newGame(); else { G.hour = 7.4; } } else G.hour = keep.hour;
    if (star && !star.gone && !fresh) { star.x = keep.x; star.z = keep.z; } if (star && !star.gone) star.setState('idle', 1);
    menu.on = false; if (fresh) document.body.classList.add('scene'); G.started = true; $('#hud').classList.remove('hidden'); setSpeed(1);
    if (fresh) await intro(); else { rig.snap(0, tileZ(46), 34, 0.8, 0); startStory(true); notify(`欢迎回来，第 ${G.day} 天`, 'home', 'good'); }
  };
  $('#bNew').onclick = () => begin(true); $('#bContinue').onclick = () => begin(false);
  on('day', () => { if (G.started) save(); }); on('hour', (h) => { if (G.started && h % 4 === 0) save(); }); window.addEventListener('beforeunload', () => { if (G.started) save(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && G.started) save(); });

  // 选中标记
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 0.96, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffb340, transparent: true, opacity: 0.95, depthWrite: false, fog: false })); ring.visible = false; ring.renderOrder = 6; W.scene.add(ring);
  const outline = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffb340 })); outline.visible = false; W.scene.add(outline);
  on('selected', (p) => { outline.visible = false; if (p?.kind === 'habitat') { const h = p.obj, a = tileX(h.i0) - 1, b = tileX(h.i1) + 1, c = tileZ(h.j0) - 1, d = tileZ(h.j1) + 1; outline.geometry.dispose(); outline.geometry = new THREE.BufferGeometry().setFromPoints([[a, c], [b, c], [b, d], [a, d]].map(([x, z]) => new THREE.Vector3(x, 0.14, z))); outline.visible = true; } });

  mark('game'); bar(1); render(); mark('render'); const L = $('#loading'); L.style.opacity = 0; setTimeout(() => L.remove(), 900);
  const clock = new THREE.Clock(); let el = 0, slow = 0, fcount = 0, auto = !q;
  const bend = () => {
    // 把镜头附近的大型动物传给草海与水面，形成踩踏和涟漪
    const c = P.active ? P : rig.target, near = G.animals.filter((a) => Math.hypot(a.x - c.x, a.z - c.z) < 30).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z)); for (let i = 1; i < 8; i++) { const a = near[i - 1]; U.uBend.value[i].set(a ? a.x : 9999, a ? a.z : 0, a ? 0.55 + a.height * a.scale * 0.35 : 0); } if (!P.active) U.uBend.value[0].set(9999, 0, 0);
  };
  const frame = (dt) => {
    el += dt; const { sdt, gh } = simUpdate(dt); entitiesUpdate(sdt, gh, dt); let f;
    if (menu.on) { menu.t += dt; const a = -0.5 + Math.sin(menu.t * 0.035) * 0.55, r = 21; W.camera.position.set(tileX(28) + Math.sin(a) * r, 4.6, tileZ(36) + Math.cos(a) * r); W.camera.lookAt(tileX(20) + Math.sin(a) * 2, 2.4, tileZ(37)); G.hour = 17.7; f = { x: tileX(23), z: tileZ(38), r: 24 }; } else if (G.mode === 'scene') { updatePlayer(dt); updateScene(dt); const d = new THREE.Vector3(); W.camera.getWorldDirection(d); f = { x: W.camera.position.x + d.x * 9, z: W.camera.position.z + d.z * 9, r: Math.max(20, W.camera.position.y * 2.2) }; } else if (P.active) { updatePlayer(dt); f = { x: P.x - Math.sin(P.yaw) * 7, z: P.z - Math.cos(P.yaw) * 7, r: 25 }; } else { updatePlayer(dt); rig.update(dt); f = { x: rig.target.x, z: rig.target.z, r: Math.max(16, rig.dist * 0.95) }; }
    // 遮挡溶解的焦点
    const FR = FADE.uFocusR; if (menu.on) FR.value = 0; else if (G.mode === 'scene' && S.cam) { FADE.uFocus.value.copy(S.cam.l0).lerp(S.cam.l, Math.min(1, S.cam.t / S.cam.d)); FR.value = 1.5; } else if (G.mode === 'walk') { FADE.uFocus.value.set(P.x, P.y + 1.0, P.z); FR.value = 1.05; } else FR.value = 0;
    W.camera.updateMatrixWorld(); if (G.started) updateStory(dt, el); updatePhoto(dt); bend(); updateLampLights(f, W.night); setTime(G.hour, f); worldFrame(dt, el, G.hour, f); updateFx(dt); updateHud();
    updateAudio(dt, { x: f.x, z: f.z, r: P.active ? 14 : rig.dist, night: W.night, rain: SKY.rain, snow: U.uSnow.value > 0.3, hour: G.hour, guests: G.guests.length, high: Math.min(1, W.camera.position.y / 60) });
    const p = sel.cur; if (p && ['animal', 'guest', 'staff'].includes(p.kind)) { const o = p.obj; ring.visible = true; ring.scale.setScalar((p.kind === 'animal' ? Math.max(0.55, o.height * o.scale * 0.62) : 0.5) * (1 + Math.sin(el * 4) * 0.035)); ring.position.set(o.x, Math.max(o.y || 0, isWater(inB(toI(o.x), toJ(o.z)) ? idx(toI(o.x), toJ(o.z)) : 0) ? -0.12 : 0) + 0.07, o.z); } else ring.visible = false;
    render();
  };
  const loop = () => {
    const raw = clock.getDelta(); frame(Math.min(0.05, raw));
    // 首次运行时根据帧率自动降档
    if (auto && G.started && !document.hidden) { if (raw > 0.2) { requestAnimationFrame(loop); return; } fcount++; slow += raw; if (fcount > 150) { const fps = fcount / slow; if (fps < 32) { const n = { ultra: 'high', high: 'mid', mid: 'low' }[W.qName]; if (n) { setQuality(n); notify('已自动调整画质，可在设置里修改', 'gear'); } else auto = false; } else if (fps > 45) auto = false; fcount = slow = 0; } }
    requestAnimationFrame(loop);
  };
  loop();
  if (import.meta.env.DEV) window.__z = { setQ: setQuality, G, W, P, S, rig, SKY, U, frame, STEPS, cur, begin, sel, THREE, step: (n, dt = 0.05) => { for (let i = 0; i < n; i++) frame(dt); }, mods: { zoo: await import('./game/zoo.js'), animal: await import('./entities/animal.js'), grid: await import('./core/grid.js'), sim: await import('./game/sim.js'), scene: await import('./game/scene.js'), tools: await import('./game/tools.js'), ev: await import('./game/events.js'), story: await import('./game/story.js'), ui: await import('./ui/ui.js'), photo: await import('./game/photo.js'), player: await import('./game/player.js'), staff: await import('./entities/staff.js') } };
}
boot().catch((e) => { console.error(e); $('#loadMsg').textContent = '加载失败：' + e.message; });
