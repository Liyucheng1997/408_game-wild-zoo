import * as THREE from 'three';

// 全局共享材质：大部分模型用顶点颜色，因此可共用一个材质
export const matVC = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });
export const matVCGloss = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.05 });
export const matEye = new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 0.12, metalness: 0 });
export const matGlass = new THREE.MeshStandardMaterial({ color: 0x9fd3e6, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.45 });
export const matLampOn = new THREE.MeshStandardMaterial({ color: 0xfff1c4, emissive: 0xffd27a, emissiveIntensity: 0, roughness: 0.4 });
export const matGhostOK = new THREE.MeshBasicMaterial({ color: 0x3fa9ff, transparent: true, opacity: 0.45, depthWrite: false });
export const matGhostBad = new THREE.MeshBasicMaterial({ color: 0xff4a3a, transparent: true, opacity: 0.45, depthWrite: false });

const cache = new Map();
export function flatMat(hex) {
  let m = cache.get(hex);
  if (!m) { m = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.8 }); cache.set(hex, m); }
  return m;
}
