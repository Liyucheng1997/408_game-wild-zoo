// 用主渲染器为面板生成 3D 缩略图
import * as THREE from 'three';
import { W } from '../world/world.js';
import { buildCreature, disposeCreature, setLod } from '../sculpt/creature.js';
import { animate } from '../sculpt/anim.js';
import { SPECS } from '../sculpt/species.js';
import { buildBuilding } from '../models/props.js';
import { buildFoliage } from '../models/plants.js';
import { SPECIES, FOLIAGE, BUILDINGS } from '../data/defs.js';

export const THUMBS = {};
const S = 220; let rt, sc, cam;
// 半精度 → 8 位的查找表（含色调映射）
const LUT = new Uint8ClampedArray(65536), LA = new Uint8ClampedArray(65536);
for (let i = 0; i < 65536; i++) { let v = THREE.DataUtils.fromHalfFloat(i); if (!(v > 0)) v = 0; v = Math.min(v, 1000); LA[i] = Math.min(1, v) * 255; v *= 0.62; LUT[i] = Math.pow(Math.min(1, (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14)), 1 / 2.2) * 255; }
function setup() { sc = new THREE.Scene(); sc.environment = W.scene.environment; sc.environmentIntensity = 0.4; sc.add(new THREE.HemisphereLight(0xe3f0ff, 0x8a7a60, 1.35)); const d = new THREE.DirectionalLight(0xfff0dc, 3); d.position.set(3, 5, 4); sc.add(d); const b = new THREE.DirectionalLight(0xffd2a0, 1.4); b.position.set(-4, 3, -4); sc.add(b); cam = new THREE.PerspectiveCamera(26, 1, 0.05, 200); rt = new THREE.WebGLRenderTarget(S, S, { samples: 4, type: THREE.HalfFloatType }); }
function snap(obj, box, yaw, pitch, k = 1) {
  const r = W.renderer, c = box.getCenter(new THREE.Vector3()), z = box.getSize(new THREE.Vector3()), R = Math.max(z.x * 0.7 + z.z * 0.7, z.y) * 0.56 * k, D = R / Math.tan(13 * Math.PI / 180); sc.add(obj); obj.updateMatrixWorld(true); cam.position.set(c.x + Math.sin(yaw) * Math.cos(pitch) * D, c.y + Math.sin(pitch) * D, c.z + Math.cos(yaw) * Math.cos(pitch) * D); cam.lookAt(c);
  const cc = new THREE.Color(), ca = r.getClearAlpha(); r.getClearColor(cc); r.setClearColor(0, 0); r.setRenderTarget(rt); r.clear(); r.render(sc, cam); const px = new Uint16Array(S * S * 4); r.readRenderTargetPixels(rt, 0, 0, S, S, px); r.setRenderTarget(null); r.setClearColor(cc, ca); sc.remove(obj);
  const cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d'), im = g.createImageData(S, S);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const a = ((S - 1 - j) * S + i) * 4, b = (j * S + i) * 4; im.data[b] = LUT[px[a]]; im.data[b + 1] = LUT[px[a + 1]]; im.data[b + 2] = LUT[px[a + 2]]; im.data[b + 3] = LA[px[a + 3]]; }
  g.putImageData(im, 0, 0); return cv.toDataURL();
}
export async function makeThumbs(tick) {
  setup(); let n = 0; const all = [...Object.keys(SPECIES), 'moondeer'];
  for (const k of all) { const M = ['lion', 'deer', 'peacock', 'elephant'].includes(k), g = buildCreature(k, 7, M ? 'M' : 'F'); setLod(g, 1); for (let i = 0; i < 20; i++) animate(g, { speed: 0, pose: k === 'peacock' ? 'display' : 'stand', t: i * 0.1, look: 0.25 }, 0.1); const b = g.mesh.geometry.boundingBox.clone(), s = SPECS[k].scale ?? 1; if (k === 'peacock') b.set(new THREE.Vector3(-0.9, 0, -0.5), new THREE.Vector3(0.9, 1.6, 0.4)); b.min.multiplyScalar(s); b.max.multiplyScalar(s); THUMBS['a:' + k] = snap(g.root, b, 0.85, 0.16, k === 'giraffe' ? 0.95 : 0.9); disposeCreature(g); if (++n % 3 === 0) { tick?.(n / 80); await new Promise((r) => setTimeout(r)); } }
  for (const k of Object.keys(FOLIAGE)) { const m = buildFoliage(k, 0), b = m.geometry.boundingBox; THUMBS['f:' + k] = snap(m, b, -0.6, 0.22, 0.86); if (++n % 5 === 0) { tick?.(n / 80); await new Promise((r) => setTimeout(r)); } }
  for (const k of Object.keys(BUILDINGS)) { const g = buildBuilding(k).group; g.traverse((o) => { if (o.isMesh && o.geometry.isInstancedBufferGeometry) o.visible = false; }); const b = new THREE.Box3().setFromObject(g.children[0]); THUMBS['b:' + k] = snap(g, b, 0.5, 0.28, 0.86); if (++n % 4 === 0) { tick?.(n / 80); await new Promise((r) => setTimeout(r)); } }
  rt.dispose();
}
