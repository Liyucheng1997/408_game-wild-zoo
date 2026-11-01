// 开发用：模型画廊（仅 dev 模式通过 __dbg.gallery() 调用）
import * as THREE from 'three';
import { buildAnimal, animateAnimal } from '../models/animals.js';
import { SPECIES } from '../data/defs.js';

export function gallery(opts = {}) {
  const S = opts.size || 300;
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  r.setSize(S, S);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#cfdde8');
  scene.add(new THREE.HemisphereLight(0xdfeeff, 0x8a7a60, 1.3));
  const d = new THREE.DirectionalLight(0xffffff, 2.6);
  d.position.set(3, 5, 4);
  scene.add(d);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 200);
  const box = new THREE.Box3(), c = new THREE.Vector3(), sz = new THREE.Vector3();
  const out = document.createElement('div');
  out.id = 'gallery';
  out.style.cssText = 'position:fixed;inset:0;z-index:999;background:#fff;display:flex;flex-wrap:wrap;gap:4px;padding:4px;overflow:auto';
  const keys = opts.keys || Object.keys(SPECIES);
  for (const k of keys) {
    const rig = buildAnimal(k, opts.seed || 5, opts.sex || 'M');
    const st = { speed: opts.speed || 0, lie: opts.lie || 0, eat: opts.eat || 0, swim: 0, look: 0, t: 1, special: opts.special || null, happy: 0 };
    for (let i = 0; i < 10; i++) animateAnimal(rig, st, 0.1);
    scene.add(rig.root);
    rig.root.updateMatrixWorld(true);
    box.setFromObject(rig.root);
    box.getCenter(c);
    box.getSize(sz);
    const rad = Math.max(sz.x, sz.y, sz.z) * 0.6;
    const dist = (rad / Math.tan((cam.fov * Math.PI) / 360)) * 1.05;
    const yaw = opts.yaw ?? 1.2, pitch = opts.pitch ?? 0.15;
    cam.position.set(c.x + Math.sin(yaw) * Math.cos(pitch) * dist, c.y + Math.sin(pitch) * dist, c.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    cam.lookAt(c);
    r.render(scene, cam);
    const img = new Image();
    img.src = r.domElement.toDataURL();
    img.title = k;
    out.appendChild(img);
    scene.remove(rig.root);
  }
  r.dispose();
  document.getElementById('gallery')?.remove();
  document.body.appendChild(out);
  out.onclick = () => out.remove();
}
