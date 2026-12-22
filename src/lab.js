// 开发用模型实验室：/lab.html?k=tiger,lion&v=side,front,q&pose=stand
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildCreature, setLod } from './sculpt/creature.js';
import { animate } from './sculpt/anim.js';
import { SPECS } from './sculpt/species.js';

const Q = new URLSearchParams(location.search);
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#aebfae');
scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.35;
scene.add(new THREE.HemisphereLight(0xcfe4ff, 0x7a6a4a, 0.9));
const sun = new THREE.DirectionalLight(0xfff0d8, 3); sun.position.set(4, 7, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02;
Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5 }); scene.add(sun);
const gnd = new THREE.Mesh(new THREE.CircleGeometry(12, 40), new THREE.MeshStandardMaterial({ color: '#8f9a68', roughness: 1 })); gnd.rotation.x = -Math.PI / 2; gnd.receiveShadow = true; scene.add(gnd);
const cam = new THREE.PerspectiveCamera(26, 1, 0.05, 100);
window.LAB = { SPECS };
export function sheet(keys, views, o = {}) {
  const S = o.size || 420;
  r.setSize(S, S);
  const W = o.w || 320, cols = o.cols || views.length, tot = keys.length * views.length;
  const cv = document.createElement('canvas'); cv.width = cols * W; cv.height = Math.ceil(tot / cols) * W; const cx = cv.getContext('2d');
  let nn = 0;
  document.body.innerHTML = ''; document.body.style.cssText = 'margin:0;overflow:hidden'; document.body.appendChild(cv); cv.style.cssText = 'width:100vw;height:100vh;object-fit:contain;object-position:0 0';
  const times = [];
  for (const k of keys) {
    const t0 = performance.now();
    const rig = buildCreature(k, o.seed || 3, o.sex || 'M', o.morph);
    times.push(k + ' ' + Math.round(performance.now() - t0) + 'ms v' + rig.mesh.geometry.attributes.position.count);
    setLod(rig, o.dist || 1);
    const s = { speed: o.speed || 0, swim: o.swim || 0, look: o.look || 0, t: o.t || 1, pose: o.pose || 'stand', baby: o.baby || 0, happy: o.happy, sad: o.sad };
    for (let i = 0; i < (o.n || 140); i++) { s.t += 0.03; animate(rig, s, 0.03); }
    if (o.phase != null) { rig.phase = o.phase; animate(rig, s, 0.0001); }
    scene.add(rig.root); rig.root.updateMatrixWorld(true);
    const bb = rig.mesh.geometry.boundingBox;
    const c = new THREE.Vector3((bb.min.x + bb.max.x) / 2, (bb.min.y + bb.max.y) / 2, (bb.min.z + bb.max.z) / 2), sc0 = SPECS[k].scale || 1, R = Math.max(bb.max.z - bb.min.z, bb.max.y - bb.min.y) * 0.56 * sc0; c.multiplyScalar(sc0);
    for (const v of views) {
      let yaw = 1.57, pitch = 0.08, tgt = c.clone(), rad = R;
      if (v === 'q') { yaw = 0.75; pitch = 0.25; }
      if (v === 'front') yaw = 0.0;
      if (v === 'back') { yaw = 2.5; pitch = 0.3; }
      if (v === 'top') { pitch = 1.3; yaw = 1.57; }
      if (v[0] === 'h') { rig.bones.head.getWorldPosition(tgt); const M = SPECS[k].mouth || [tgt.y, tgt.z]; const m = new THREE.Vector3(0, M[0] - rig.rest.head[1], M[1] - rig.rest.head[2]).applyMatrix4(rig.bones.head.matrixWorld); tgt.lerp(m, 0.45); rad = Math.max(tgt.distanceTo(m), 0.05) * (o.hz || 2.1); yaw = v === 'hs' ? 1.57 : v === 'hf' ? 0 : 0.7; pitch = 0.1; }
      const d = rad / Math.tan((cam.fov * Math.PI) / 360) * 1.05;
      cam.position.set(tgt.x + Math.sin(yaw) * Math.cos(pitch) * d, tgt.y + Math.sin(pitch) * d, tgt.z + Math.cos(yaw) * Math.cos(pitch) * d); cam.lookAt(tgt);
      r.render(scene, cam);
      cx.drawImage(r.domElement, (nn % cols) * W, Math.floor(nn / cols) * W, W, W); nn++;
    }
    scene.remove(rig.root);
  }
  return times.join('; ');
}
window.sheet = sheet;
import { buildHuman, animateHuman, randomLook, setExpr } from './sculpt/human.js';
window.people = (looks, modes, o = {}) => {
  const W = 300, S = 600; r.setSize(S, S); const cv = document.createElement('canvas'); const cols = o.cols || 6; cv.width = cols * W; cv.height = Math.ceil(looks.length / cols) * W; const cx = cv.getContext('2d'); document.body.innerHTML = ''; document.body.appendChild(cv); cv.style.cssText = 'width:100vw;height:100vh;object-fit:contain;object-position:0 0';
  const t0 = performance.now();
  looks.forEach((l, i) => { const L = typeof l === 'number' ? randomLook(l) : typeof l === 'string' ? randomLook(3, l) : l; const g = buildHuman(L, 1, o.kid); setExpr(g, (o.ex || [])[i] || 'smile'); for (let k = 0; k < 60; k++) animateHuman(g, modes[i % modes.length] === 'walk' ? 1.3 : 0, 0.03, modes[i % modes.length], k * 0.03 + i); scene.add(g.root); g.root.updateMatrixWorld(true);
    const y = o.bust ? 1.42 : 0.9, d = o.bust ? 1.7 : 4.4, a = o.yaw ?? 0.45; cam.position.set(Math.sin(a) * d, y + 0.15, Math.cos(a) * d); cam.lookAt(0, y, 0); r.render(scene, cam); cx.drawImage(r.domElement, (i % cols) * W, Math.floor(i / cols) * W, W, W); scene.remove(g.root); });
  return Math.round(performance.now() - t0) + 'ms';
};
if (Q.get('k')) sheet(Q.get('k').split(','), (Q.get('v') || 'side,q,front,hq').split(','), { pose: Q.get('pose') || 'stand' });
window.ready = 1;
import { loadModels } from './sculpt/loader.js'; window.loadAll = async () => { const t = performance.now(); await loadModels(Object.keys(SPECS)); return performance.now() - t; };
