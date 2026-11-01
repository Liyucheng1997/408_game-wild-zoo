// 为面板生成 3D 缩略图
import * as THREE from 'three';
import { buildAnimal } from '../models/animals.js';
import { buildBuilding, buildFoliage } from '../models/props.js';
import { SPECIES, FOLIAGE, BUILDINGS } from '../data/defs.js';

export const THUMBS = {};

export function makeThumbs() {
  const S = 160;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(S, S);
  r.setPixelRatio(1);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xdfeeff, 0x8a7a60, 1.4));
  const d = new THREE.DirectionalLight(0xffffff, 2.4);
  d.position.set(3, 5, 4);
  scene.add(d);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 200);
  const box = new THREE.Box3(), c = new THREE.Vector3(), sz = new THREE.Vector3();
  const shot = (obj, key, yaw = -0.7, pitch = 0.32) => {
    scene.add(obj);
    obj.updateMatrixWorld(true);
    box.setFromObject(obj);
    box.getCenter(c);
    box.getSize(sz);
    const rad = Math.max(sz.x, sz.y, sz.z) * 0.62;
    const dist = rad / Math.tan((cam.fov * Math.PI) / 360) * 1.05;
    cam.position.set(c.x + Math.sin(yaw) * Math.cos(pitch) * dist, c.y + Math.sin(pitch) * dist, c.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    cam.lookAt(c);
    r.render(scene, cam);
    THUMBS[key] = r.domElement.toDataURL();
    scene.remove(obj);
  };
  for (const k of Object.keys(SPECIES)) {
    const rig = buildAnimal(k, 7, k === 'lion' ? 'M' : 'F');
    shot(rig.root, 'a:' + k, 0.9, 0.18);
    rig.root.traverse((o) => o.isMesh && o.geometry.dispose());
  }
  for (const k of Object.keys(FOLIAGE)) shot(buildFoliage(k, 0), 'f:' + k, -0.6, 0.35);
  for (const k of Object.keys(BUILDINGS)) shot(buildBuilding(k).group, 'b:' + k, -0.6, 0.45);
  r.dispose();
  r.forceContextLoss();
}
