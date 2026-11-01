// 入口：初始化场景、界面与主循环
import * as THREE from 'three';
import { initWorld, W, setTime, worldFrame } from './world/world.js';
import { CameraRig } from './world/camera.js';
import { G, on, notify } from './game/state.js';
import { simUpdate, entitiesUpdate, computeRating, updateWelfare } from './game/sim.js';
import { initTools } from './game/tools.js';
import { initUI, sel, setSpeed } from './ui/ui.js';
import { makeThumbs } from './ui/thumbs.js';
import { updateFx } from './game/fx.js';
import { newGame, load, save, hasSave } from './game/save.js';
import { tileX, tileZ } from './core/grid.js';

const $ = (s) => document.querySelector(s);

async function boot() {
  initWorld($('#view'));
  const rig = new CameraRig(W.camera, W.renderer.domElement);
  await new Promise((r) => setTimeout(r, 50));
  makeThumbs();
  $('#loadMsg').textContent = '正在搭建动物园…';
  await new Promise((r) => setTimeout(r, 10));

  initTools(W.renderer.domElement, $('#tooltip'));
  initUI(rig);

  // 菜单背景：已有存档则展示存档，否则展示新地图
  const saved = hasSave();
  if (saved) load(); else newGame();
  $('#bContinue').classList.toggle('hidden', !saved);
  rig.autoOrbit = true;
  rig.goal.dist = 70;
  rig.goal.pitch = 0.6;
  rig.goal.x = 0; rig.goal.z = 10;
  G.speed = 1;
  updateWelfare();
  computeRating();

  const start = (fresh) => {
    if (fresh) {
      if (saved && !confirm('开始新游戏会覆盖当前存档，确定吗？')) return;
      newGame();
      save();
    }
    $('#start').classList.add('hidden');
    $('#hud').classList.remove('hidden');
    rig.autoOrbit = false;
    rig.goal.yaw = Math.round(rig.goal.yaw / (Math.PI * 2)) * Math.PI * 2;
    rig.focus(0, 46, 44);
    rig.goal.pitch = 0.85;
    G.started = true;
    setSpeed(1);
    if (fresh || !saved) notify('欢迎来到你的动物园！跟随左上角的任务开始建设吧', '👋', 'good');
    else notify(`欢迎回来！第 ${G.day} 天`, '👋', 'good');
  };
  $('#bNew').onclick = () => start(true);
  $('#bContinue').onclick = () => start(false);

  on('day', () => { if (G.started) save(); });
  window.addEventListener('beforeunload', () => { if (G.started) save(); });

  // 选中标记
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.92, 40), new THREE.MeshBasicMaterial({ color: 0x0a84ff, transparent: true, opacity: 0.85, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.renderOrder = 6;
  ring.visible = false;
  W.scene.add(ring);
  const outline = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x0a84ff }));
  outline.visible = false;
  W.scene.add(outline);
  on('selected', (p) => {
    outline.visible = false;
    if (p && p.kind === 'habitat') {
      const h = p.obj;
      const x0 = tileX(h.i0) - 1, x1 = tileX(h.i1) + 1, z0 = tileZ(h.j0) - 1, z1 = tileZ(h.j1) + 1;
      outline.geometry.dispose();
      outline.geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x0, 0.2, z0), new THREE.Vector3(x1, 0.2, z0), new THREE.Vector3(x1, 0.2, z1), new THREE.Vector3(x0, 0.2, z1)]);
      outline.visible = true;
    }
  });
  const updateSel = (t) => {
    const p = sel.cur;
    if (p && (p.kind === 'animal' || p.kind === 'guest' || p.kind === 'staff')) {
      const o = p.obj;
      ring.visible = true;
      const s = p.kind === 'animal' ? Math.max(0.6, (o.rig.cfg?.L || 0.8) * o.scale * 0.8) : 0.55;
      ring.scale.setScalar(s * (1 + Math.sin(t * 4) * 0.04));
      ring.position.set(o.x, (o.rig.root.position.y > 0 ? o.rig.root.position.y : 0) + 0.15, o.z);
    } else ring.visible = false;
  };

  const loading = $('#loading');
  loading.style.opacity = 0;
  setTimeout(() => loading.remove(), 500);

  const clock = new THREE.Clock();
  let elapsed = 0;
  const loop = () => {
    const dt = Math.min(0.05, clock.getDelta());
    elapsed += dt;
    const { sdt, gh } = simUpdate(dt);
    entitiesUpdate(sdt, gh);
    rig.update(dt);
    setTime(G.hour, { x: rig.target.x, z: rig.target.z, r: rig.dist * 0.95 });
    worldFrame(dt, elapsed);
    updateFx(dt);
    updateSel(elapsed);
    W.renderer.render(W.scene, W.camera);
    requestAnimationFrame(loop);
  };
  loop();
  if (import.meta.env.DEV) {
    const [zoo, grid, ent, staff, tools, gal] = await Promise.all([import('./game/zoo.js'), import('./core/grid.js'), import('./entities/animal.js'), import('./entities/staff.js'), import('./game/tools.js'), import('./ui/gallery.js')]);
    window.__dbg = { G, W, rig, zoo, grid, Animal: ent.Animal, Staff: staff.Staff, tools, start, gallery: gal.gallery,
      tick(n, dt = 0.05) { for (let i = 0; i < n; i++) { const { sdt, gh } = simUpdate(dt); entitiesUpdate(sdt, gh); rig.update(dt); setTime(G.hour, { x: rig.target.x, z: rig.target.z, r: rig.dist }); worldFrame(dt, (elapsed += dt)); updateFx(dt); } W.renderer.render(W.scene, W.camera); } };
  }
}

boot().catch((e) => {
  console.error(e);
  $('#loadMsg').textContent = '加载失败：' + e.message;
});
