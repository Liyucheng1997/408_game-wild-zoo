// 场景总装：渲染器、光照、地形、植被、天空、后期与每帧更新
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { N, TILE, HALF, grid } from '../core/grid.js';
import { rng, clamp } from '../core/geom.js';
import { U, initTextures } from './env.js';
import { buildTerrain, buildGrass, buildWater, refreshTerrain, refreshCells, heightAt, outerHeight, EXT } from './terrain.js';
import { buildSky, buildWeather, applyTime, updateWeather, SKY } from './sky.js';
import { initPlants, addPlant } from '../models/plants.js';
import { buildEntrance } from '../models/props.js';
import { Post } from './post.js';
import { furTime } from '../sculpt/material.js';

export const W = { night: 0, exposure: 1, snowGround: 0 };
export { heightAt, SKY, U };

export const QUALITY = {
  ultra: { grass: 110000, R: 46, shadow: 4096, msaa: 4, pr: 2, ao: 1, lod: 1.35 },
  high: { grass: 70000, R: 42, shadow: 4096, msaa: 4, pr: 1.5, ao: 1, lod: 1.1 },
  mid: { grass: 34000, R: 34, shadow: 2048, msaa: 2, pr: 1, ao: 1, lod: 0.8 },
  low: { grass: 0, R: 30, shadow: 1024, msaa: 0, pr: 1, ao: 0, lod: 0.5 },
};

export function initWorld(container, quality = 'high') {
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setSize(window.innerWidth, window.innerHeight);
  container.appendChild(renderer.domElement);
  W.renderer = renderer;
  const scene = (W.scene = new THREE.Scene());
  const camera = (W.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.15, 2200));
  initTextures();
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;

  W.sky = buildSky(scene);
  const sun = (W.sun = new THREE.DirectionalLight(0xffffff, 3));
  sun.castShadow = true; sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.035; sun.shadow.radius = 2.2;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 280;
  scene.add(sun, sun.target);
  W.hemi = new THREE.HemisphereLight(0xbcd7f0, 0x6a6248, 0.9);
  scene.add(W.hemi);
  scene.fog = new THREE.Fog(0xc4dcef, 110, 900);

  W.terrain = buildTerrain(scene);
  W.water = buildWater(scene);
  initPlants(scene);
  buildScenery();
  W.weather = buildWeather(scene);
  W.entrance = buildEntrance();
  W.entrance.position.set(0, 0, HALF + 0.6);
  scene.add(W.entrance);

  const hl = new THREE.InstancedMesh(new THREE.PlaneGeometry(TILE * 0.94, TILE * 0.94).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), N * N);
  hl.count = 0; hl.renderOrder = 5; hl.frustumCulled = false;
  hl.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * N * 3), 3);
  scene.add(hl);
  W.hl = hl;

  W.post = new Post(renderer, scene, camera);
  setQuality(quality);
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight); W.post.resize();
  });
  return W;
}

export function setQuality(name) {
  const q = QUALITY[name] || QUALITY.high;
  W.q = q; W.qName = name;
  W.renderer.setPixelRatio(Math.min(window.devicePixelRatio, q.pr));
  if (W.grass) { W.scene.remove(W.grass); W.grass.geometry.dispose(); W.grass.material.dispose(); W.grass = null; }
  if (q.grass) W.grass = buildGrass(W.scene, q.grass, q.R);
  const s = W.sun.shadow;
  if (s.mapSize.x !== q.shadow) { s.mapSize.set(q.shadow, q.shadow); if (s.map) { s.map.dispose(); s.map = null; } }
  Object.assign(W.post.opt, { msaa: q.msaa, ao: q.ao });
  W.post.resize();
}

// ---------- 地形与道路 ----------
let terrainDirty = true, cellsDirty = true;
export function markTerrainDirty() { terrainDirty = cellsDirty = true; }
export function rebuildPaths() { cellsDirty = true; }
export function markCells() { cellsDirty = true; }

function buildScenery() {
  const R = rng(77), dummy = () => ({});
  const near = [['oak', 0, 190], ['oak', 1, 190], ['oak', 2, 170], ['pine', 0, 210], ['pine', 1, 190], ['pine', 2, 180], ['maple', 0, 24], ['cherry', 1, 20], ['bush', 0, 150], ['bush', 1, 150]];
  for (const [t, v, n] of near) {
    let c = 0;
    for (let k = 0; k < 3000 && c < n; k++) {
      const x = R.range(-EXT + 3, EXT - 3), z = R.range(-EXT + 3, EXT - 3), d = Math.max(Math.abs(x), Math.abs(z)) - HALF;
      if (d < 4 || (z > HALF && Math.abs(x) < 10)) continue;
      const h = outerHeight(x, z);
      if (t === 'pine' && h < 7) continue;
      if ((t === 'cherry' || t === 'maple') && (z < HALF || d > 34)) continue;
      const s = t === 'bush' ? R.range(0.9, 1.7) : R.range(1.0, 1.75);
      addPlant(dummy(), t, v, x, h - 0.15, z, R() * 6.28, s, false);
      c++;
    }
  }
  // 园界绿篱
  for (let a = -HALF - 1; a <= HALF + 1; a += 1.25) {
    for (const [x, z] of [[a, -HALF - 1.4], [-HALF - 1.4, a], [HALF + 1.4, a], ...(Math.abs(a) > 11.5 ? [[a, HALF + 1.4]] : [])]) addPlant(dummy(), 'bush', Math.floor(R() * 3), x + R.range(-0.2, 0.2), -0.1, z + R.range(-0.2, 0.2), R() * 6.28, R.range(1.25, 1.6), false);
  }
}

// ---------- 昼夜 ----------
export function setTime(hour, focus) {
  applyTime(W, hour);
  if (focus) placeSun(focus.x, focus.z, focus.r);
}
const _d = new THREE.Vector3();
export function placeSun(x, z, r) {
  const s = W.sun, sc = s.shadow.camera, size = clamp(Math.ceil(r / 4) * 4, 14, 84);
  if (sc.right !== size) { sc.left = -size; sc.right = size; sc.top = size; sc.bottom = -size; sc.updateProjectionMatrix(); }
  const dir = _d.copy(U.uSunDir.value);
  // 在光源平面上对齐到阴影像素，避免移动时闪烁
  const tx = (size * 2) / s.shadow.mapSize.x * 2;
  x = Math.round(x / tx) * tx; z = Math.round(z / tx) * tx;
  s.target.position.set(x, 0, z);
  s.position.set(x + dir.x * 130, dir.y * 130, z + dir.z * 130);
}

const _sp = new THREE.Vector3();
export function worldFrame(dt, t, hour, focus) {
  if (terrainDirty) { terrainDirty = false; refreshTerrain(W.terrain); }
  if (cellsDirty) { cellsDirty = false; refreshCells(); }
  U.uTime.value = t; furTime.value = t;
  const c = W.camera.position, f = focus || c;
  // 草海中心：贴近镜头前方可见区域
  if (W.grass) { const far = Math.min(1, W.q.R * 0.55 / Math.max(1, Math.hypot(f.x - c.x, f.z - c.z))); U.uCamXZ.value.set(c.x + (f.x - c.x) * far, c.z + (f.z - c.z) * far); W.grass.visible = c.y < 75; }
  updateWeather(W, dt, hour ?? 12, c, { x: (c.x + f.x) / 2, z: (c.z + f.z) / 2 });
  for (const fl of W.entrance.userData.flags || []) {
    const p = fl.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 0.55; p.setZ(i, Math.sin(x * 5 - t * 6) * 0.08 * x); }
    p.needsUpdate = true;
  }
  const u = W.post.u;
  u.uTime.value = t; u.uExposure.value = W.exposure;
  _sp.copy(U.uSunDir.value).multiplyScalar(800).add(W.camera.position).project(W.camera);
  const vis = _sp.z < 1 && Math.abs(_sp.x) < 1.6 && Math.abs(_sp.y) < 1.6 ? 1 : 0;
  u.uSunPos.value.set(_sp.x * 0.5 + 0.5, _sp.y * 0.5 + 0.5);
  u.uRays.value += ((W.night < 0.4 ? vis * W.sky.material.uniforms.sunVis.value * 0.55 : 0) - u.uRays.value) * Math.min(1, dt * 3);
  u.uSunTint.value.copy(W.sun.color);
  u.uBloom.value = 0.085 + W.night * 0.10;
}

export function render() { W.post.render(null); }
export { grid };
