// 动物园世界对象：栖息地、建筑、植物、道路、地形绘制与福利评估
import * as THREE from 'three';
import { grid, N, TILE, HALF, idx, inB, tileX, tileZ, toI, toJ, DIRS, T, TERRAIN_KEYS, isWater } from '../core/grid.js';
import { G, newId, emit, notify, refund } from './state.js';
import { W, rebuildPaths, markTerrainDirty, markCells, heightAt } from '../world/world.js';
import { buildFence, buildBuilding, getPoopGeo } from '../models/props.js';
import { addPlant, removePlant } from '../models/plants.js';
import { sfx } from '../audio/audio.js';
import { SPECIES, FOLIAGE, BUILDINGS, PRICES, BIOMES } from '../data/defs.js';
import { matVC } from '../core/mats.js';
import { clamp } from '../core/geom.js';

// ---------- 道路 ----------
export function canPath(k) {
  if (grid.path[k]) return { ok: false, reason: '已经是道路' };
  if (grid.hab[k] >= 0) return { ok: false, reason: '不能修在栖息地内' };
  if (grid.occ[k] >= 0) return { ok: false, reason: '有建筑占用' };
  if (isWater(k)) return { ok: false, reason: '不能修在水上' };
  return { ok: true };
}
export function setPath(k, on) {
  grid.path[k] = on ? 1 : 0;
  if (on) {
    // 道路上的植物清除
    const [i, j] = [k % N, (k / N) | 0];
    for (const f of [...G.foliage]) if (toI(f.x) === i && toJ(f.z) === j) removeFoliage(f);
  }
}
export function pathChanged() {
  grid.version++;
  rebuildPaths();
  for (const h of G.habitats) refreshHabitat(h);
  for (const b of G.buildings.values()) if (BUILDINGS[b.type].place === 'path') updateAccess(b);
  emit('paths');
}

// ---------- 地形 ----------
export function paintTile(k, t) {
  if (grid.terrain[k] === t) return false;
  if (t === T.WATER && (grid.path[k] || grid.occ[k] >= 0)) return false;
  grid.terrain[k] = t;
  if (t === T.WATER) {
    const i = k % N, j = (k / N) | 0;
    for (const f of [...G.foliage]) if (f.type !== 'reeds' && f.type !== 'lotus' && toI(f.x) === i && toJ(f.z) === j) removeFoliage(f);
  }
  markTerrainDirty();
  return true;
}

// ---------- 栖息地 ----------
export function habitatAt(k) { const id = grid.hab[k]; return id >= 0 ? G.habitats.find((h) => h.id === id) : null; }
export function habById(id) { return G.habitats.find((h) => h.id === id); }

export function rectNorm(a, b) {
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
}
export function habitatCost(i0, j0, i1, j1) {
  const per = 2 * (i1 - i0 + 1) + 2 * (j1 - j0 + 1);
  return PRICES.habitatBase + per * PRICES.fenceEdge;
}
export function canHabitat(i0, j0, i1, j1) {
  if (i1 - i0 + 1 < 3 || j1 - j0 + 1 < 3) return { ok: false, reason: '栖息地至少需要 3×3 格' };
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const k = idx(i, j);
    if (grid.path[k]) return { ok: false, reason: '不能覆盖道路' };
    if (grid.hab[k] >= 0) return { ok: false, reason: '与已有栖息地重叠' };
    if (grid.occ[k] >= 0) return { ok: false, reason: '不能覆盖已有建筑' };
  }
  return { ok: true };
}

export function createHabitat(i0, j0, i1, j1, o = {}) {
  const h = {
    id: o.id ?? newId(), name: o.name || '栖息地 ' + (G.habitats.length + 1), style: o.style || 'wood', i0, j0, i1, j1,
    gate: null, gateKey: '', mesh: null, poops: [], view: [], stats: null, avgWelfare: 0,
  };
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) grid.hab[idx(i, j)] = h.id;
  G.habitats.push(h);
  for (const f of G.foliage) if (inHab(h, f.x, f.z)) f.hab = h.id;
  refreshHabitat(h, true);
  computeStats(h);
  emit('habitats');
  return h;
}

export function inHab(h, x, z) {
  const i = toI(x), j = toJ(z);
  return i >= h.i0 && i <= h.i1 && j >= h.j0 && j <= h.j1;
}
export function habBounds(h, m = 0.5) {
  return { x0: tileX(h.i0) - 1 + m, x1: tileX(h.i1) + 1 - m, z0: tileZ(h.j0) - 1 + m, z1: tileZ(h.j1) + 1 - m };
}

function boundary(h) {
  const out = [];
  for (let i = h.i0; i <= h.i1; i++) { out.push([i, h.j0, 0, -1]); out.push([i, h.j1, 0, 1]); }
  for (let j = h.j0; j <= h.j1; j++) { out.push([h.i0, j, -1, 0]); out.push([h.i1, j, 1, 0]); }
  return out;
}

export function refreshHabitat(h, force = false) {
  const cands = [];
  const view = new Set();
  for (const [i, j, di, dj] of boundary(h)) {
    const oi = i + di, oj = j + dj;
    if (!inB(oi, oj)) continue;
    const ok = idx(oi, oj);
    if (grid.path[ok]) { cands.push({ i, j, oi, oj }); view.add(ok); }
  }
  h.view = [...view];
  let g = h.gate;
  if (!g || !cands.some((c) => c.i === g.i && c.j === g.j && c.oi === g.oi && c.oj === g.oj)) {
    g = cands.length ? cands[Math.floor(cands.length / 2)] : null;
  }
  h.gate = g;
  const key = g ? `${g.i},${g.j},${g.oi},${g.oj}` : 'none';
  if (key !== h.gateKey || force || !h.mesh) {
    h.gateKey = key;
    if (h.mesh) { W.scene.remove(h.mesh); h.mesh.geometry.dispose(); }
    markCells();
    const edges = [];
    for (const [i, j, di, dj] of boundary(h)) {
      const cx = tileX(i), cz = tileZ(j);
      const gate = g && g.i === i && g.j === j && g.oi === i + di && g.oj === j + dj;
      if (dj !== 0) edges.push({ x1: cx - 1, z1: cz + dj, x2: cx + 1, z2: cz + dj, gate });
      else edges.push({ x1: cx + di, z1: cz - 1, x2: cx + di, z2: cz + 1, gate });
    }
    h.mesh = buildFence(edges, h.style);
    h.mesh.userData.habitat = h;
    W.scene.add(h.mesh);
  }
}

export function removeHabitat(h) {
  const animals = G.animals.filter((a) => a.hab === h.id);
  if (animals.length) { notify('请先移走栖息地里的动物', 'bang', 'bad'); return false; }
  for (const b of [...G.buildings.values()]) if (b.hab === h.id) removeBuilding(b, 0.5);
  for (let j = h.j0; j <= h.j1; j++) for (let i = h.i0; i <= h.i1; i++) grid.hab[idx(i, j)] = -1;
  for (const f of G.foliage) if (f.hab === h.id) f.hab = -1;
  for (const p of h.poops) W.scene.remove(p);
  if (h.mesh) { W.scene.remove(h.mesh); h.mesh.geometry.dispose(); }
  G.habitats.splice(G.habitats.indexOf(h), 1);
  refund(Math.floor(habitatCost(h.i0, h.j0, h.i1, h.j1) * 0.5));
  emit('habitats');
  return true;
}

export function addPoop(h, x, z) {
  if (h.poops.length > 30) return;
  const m = new THREE.Mesh(getPoopGeo(), matVC);
  m.position.set(x, 0, z);
  m.rotation.y = Math.random() * 6;
  m.castShadow = true;
  W.scene.add(m);
  h.poops.push(m);
}
export function cleanPoops(h) {
  for (const p of h.poops) W.scene.remove(p);
  h.poops.length = 0;
}

// 统计栖息地组成
export function computeStats(h) {
  const counts = { grass: 0, savanna: 0, sand: 0, dirt: 0, snow: 0, water: 0 };
  const waterTiles = [], landTiles = [], banks = [];
  for (let j = h.j0; j <= h.j1; j++) for (let i = h.i0; i <= h.i1; i++) {
    const k = idx(i, j);
    const t = grid.terrain[k];
    counts[TERRAIN_KEYS[t]]++;
    if (t === T.WATER) waterTiles.push(k);
    else {
      if (grid.occ[k] < 0) landTiles.push(k);
      for (const [di, dj] of DIRS) {
        const ni = i + di, nj = j + dj;
        if (ni < h.i0 || ni > h.i1 || nj < h.j0 || nj > h.j1) continue;
        if (grid.terrain[idx(ni, nj)] === T.WATER) banks.push([tileX(i) + di * 0.75, tileZ(j) + dj * 0.75]);
      }
    }
  }
  const tiles = (h.i1 - h.i0 + 1) * (h.j1 - h.j0 + 1);
  const fol = {};
  let bamboo = 0;
  for (const f of G.foliage) if (f.hab === h.id) {
    const b = FOLIAGE[f.type].biome;
    fol[b] = (fol[b] || 0) + 1;
    if (f.type === 'bamboo') bamboo++;
  }
  const bs = { feeder: [], trough: [], shelter: [], toy: [], log: [], mud: [], slide: [] };
  for (const b of G.buildings.values()) if (b.hab === h.id && bs[b.type]) bs[b.type].push(b);
  const animals = G.animals.filter((a) => a.hab === h.id);
  const bySp = {};
  for (const a of animals) bySp[a.species] = (bySp[a.species] || 0) + (a.isBaby() ? 0.5 : 1);
  h.stats = { tiles, land: tiles - counts.water, water: counts.water, counts, fol, bamboo, waterTiles, landTiles, banks, ...bs, animals, bySp };
  return h.stats;
}

const FACTOR_W = { space: 0.16, terrain: 0.14, water: 0.1, foliage: 0.1, shelter: 0.07, social: 0.1, enrich: 0.06, hygiene: 0.05, food: 0.1, drink: 0.07, rest: 0.05 };
export const FACTOR_LABEL = { space: '空间', terrain: '地形', water: '水源', foliage: '植被', shelter: '庇护所', social: '群体', enrich: '丰容', hygiene: '卫生', food: '饱食', drink: '饮水', rest: '精力' };

export function evalAnimal(a, h, st) {
  const sp = SPECIES[a.species];
  const f = {}, tips = {};
  // 空间：所有物种需求之和
  let need = 0;
  for (const [s, n] of Object.entries(st.bySp)) { const d = SPECIES[s]; need += d.space + d.spacePer * Math.max(0, n - 1); }
  const usable = sp.swim ? st.tiles : st.land;
  f.space = clamp(usable / Math.max(1, need), 0, 1);
  if (f.space < 0.9) tips.space = `需要约 ${Math.ceil(need)} 格，目前 ${usable} 格`;
  // 地形
  let tsum = 0;
  for (const k of ['grass', 'savanna', 'sand', 'dirt', 'snow']) tsum += st.counts[k] * (sp.terrain[k] || 0);
  f.terrain = clamp(tsum / Math.max(1, st.land) / 0.85, 0, 1);
  if (f.terrain < 0.85) {
    const best = Object.entries(sp.terrain).sort((x, y) => y[1] - x[1]).slice(0, 2).map(([k]) => ({ grass: '草地', savanna: '稀树草原', sand: '沙地', dirt: '泥土', snow: '雪地' })[k]);
    tips.terrain = `喜欢 ${best.join('、')}`;
  }
  // 水源
  const wf = st.water / st.tiles;
  if (sp.waterNeed > 0) {
    f.water = clamp(wf / sp.waterNeed, 0, 1);
    if (f.water < 0.9) tips.water = `需要 ${Math.round(sp.waterNeed * 100)}% 水域，目前 ${Math.round(wf * 100)}%`;
  } else {
    f.water = st.water > 0 || st.trough.length ? 1 : 0;
    if (!f.water) tips.water = '需要水域或饮水槽';
  }
  // 植被
  const match = (st.fol[sp.biome] || 0) + (st.fol.any || 0) * 0.5;
  const fneed = Math.max(1, st.land * sp.fol);
  f.foliage = clamp(match / fneed, 0, 1);
  if (sp.needsBamboo) f.foliage = Math.min(f.foliage, clamp(st.bamboo / Math.max(2, (st.bySp[a.species] || 1) * 2), 0, 1));
  if (f.foliage < 0.85) tips.foliage = sp.needsBamboo ? '需要更多竹林' : `需要更多「${BIOMES[sp.biome]}」植物（${Math.round(match)}/${Math.ceil(fneed)}）`;
  f.shelter = st.shelter.length ? 1 : 0.3;
  if (!st.shelter.length) tips.shelter = '放置一个动物小屋';
  const n = st.bySp[a.species] || 1;
  const [g0, g1] = sp.group;
  if (n < g0) { f.social = 0.35 + (0.65 * (n - 1)) / Math.max(1, g0 - 1); tips.social = `喜欢 ${g0}~${g1} 只一起生活`; }
  else if (n > g1) { f.social = Math.max(0.3, 1 - (n - g1) * 0.15); tips.social = `群体过大（上限 ${g1}）`; }
  else f.social = 1;
  f.enrich = st.toy.length + st.log.length + st.mud.length + st.slide.length > 0 ? 1 : (sp.swim && st.water > 0 ? 0.7 : 0.4);
  if (f.enrich < 1) tips.enrich = '放置丰容玩具或攀爬架';
  f.hygiene = clamp(1 - h.poops.length / (st.animals.length * 2 + 3), 0, 1);
  if (f.hygiene < 0.7) tips.hygiene = '粪便太多，需要饲养员清理';
  f.food = a.needs.food / 100;
  if (!st.feeder.length) tips.food = '没有食槽！';
  else if (st.feeder.every((b) => b.level <= 0)) tips.food = '食槽空了，需要饲养员';
  f.drink = a.needs.water / 100;
  f.rest = a.needs.energy / 100;
  let score = 0;
  for (const k in FACTOR_W) score += FACTOR_W[k] * f[k];
  // 捕食者恐惧
  let fear = 1;
  if (sp.diet === 'herb') for (const s of Object.keys(st.bySp)) if (SPECIES[s].diet === 'carn') { fear = 0.45; tips.fear = `与捕食者（${SPECIES[s].name}）同住，非常害怕`; }
  const extra = (a.bond || 0) * 0.06 - (a.sick ? 28 : 0);
  if (a.sick) tips.sick = '生病了，需要诊治';
  return { score: clamp(score * fear * 100 + extra, 0, 100), f, tips };
}

// ---------- 建筑 ----------
export function canBuilding(type, i, j) {
  const def = BUILDINGS[type];
  if (!inB(i, j)) return { ok: false, reason: '超出范围' };
  const k = idx(i, j);
  if (grid.occ[k] >= 0) return { ok: false, reason: '已被占用' };
  if (grid.path[k]) return { ok: false, reason: '不能放在道路上' };
  if (isWater(k)) return { ok: false, reason: '不能放在水上' };
  if (def.place === 'any') return { ok: true, rot: 0 };
  if (def.place === 'hab') {
    if (grid.hab[k] < 0) return { ok: false, reason: '必须放在栖息地内' };
    return { ok: true, rot: 0 };
  }
  if (grid.hab[k] >= 0) return { ok: false, reason: '不能放在栖息地内' };
  for (const [di, dj] of DIRS) {
    const ni = i + di, nj = j + dj;
    if (inB(ni, nj) && grid.path[idx(ni, nj)]) return { ok: true, rot: Math.atan2(di, dj), access: idx(ni, nj) };
  }
  return { ok: false, reason: '需要紧邻道路' };
}

function updateAccess(b) {
  if (b.access != null && grid.path[b.access]) return;
  b.access = null;
  for (const [di, dj] of DIRS) {
    const ni = b.i + di, nj = b.j + dj;
    if (inB(ni, nj) && grid.path[idx(ni, nj)]) { b.access = idx(ni, nj); break; }
  }
}

let glowTex = null;
function getGlow() {
  if (glowTex) return glowTex;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,220,150,1)');
  gr.addColorStop(0.3, 'rgba(255,190,110,0.45)');
  gr.addColorStop(1, 'rgba(255,170,80,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(cv);
  return glowTex;
}
let poolTex = null;
function getPool() {
  if (poolTex) return poolTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d'), im = g.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const d = Math.min(1, Math.hypot(x - 63.5, y - 63.5) / 63), v = Math.pow(1 - d, 2.4) * 255, k = (y * 128 + x) * 4; im.data[k] = v; im.data[k + 1] = v * 0.78; im.data[k + 2] = v * 0.5; im.data[k + 3] = 255; }
  g.putImageData(im, 0, 0); return (poolTex = new THREE.CanvasTexture(cv));
}
// 离镜头最近的几盏灯使用真实点光源
const LP = [];
export function updateLampLights(c, night) {
  if (!LP.length) for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xffb468, 0, 11, 1.5); W.scene.add(l); LP.push(l); }
  if (night < 0.05) { for (const l of LP) l.intensity = 0; return; }
  const near = []; for (const b of G.buildings.values()) if (b.lightAt) near.push([Math.hypot(b.lightAt[0] - c.x, b.lightAt[2] - c.z), b]); near.sort((p, q) => p[0] - q[0]);
  LP.forEach((l, i) => { const n = near[i]; if (!n || n[0] > 45) { l.intensity = 0; return; } l.position.set(...n[1].lightAt); l.intensity = night * 17; });
}
const lampGlowMat = new THREE.SpriteMaterial({ map: null, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 });
const poolMat = new THREE.MeshBasicMaterial({ color: 0xffb060, blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false, fog: false });
export function updateLamps(night) {
  lampGlowMat.opacity = night * 0.55;
  if (!poolMat.map) { poolMat.map = getPool(); poolMat.needsUpdate = true; }
  poolMat.opacity = night * 0.5;
}

export function setFenceStyle(h, st) { h.style = st; refreshHabitat(h, true); }
export function placeBuilding(type, i, j, o = {}) {
  const chk = canBuilding(type, i, j);
  const def = BUILDINGS[type];
  const built = buildBuilding(type);
  const b = {
    id: o.id ?? newId(), type, i, j, rot: o.rot ?? chk.rot ?? 0, access: chk.access ?? null,
    hab: grid.hab[idx(i, j)], mesh: built.group, levelMesh: built.level, levelMin: built.levelMin, levelMax: built.levelMax,
    ball: built.ball, level: o.level ?? 100, revenue: o.revenue ?? 0, served: o.served ?? 0, itemPrice: o.itemPrice ?? def.itemPrice ?? 0, playT: 0,
  };
  built.group.position.set(tileX(i), 0, tileZ(j));
  built.group.rotation.y = b.rot;
  built.group.userData.building = b;
  W.scene.add(built.group);
  if (built.light) {
    const [lx, ly, lz] = built.light, cs = Math.cos(b.rot), sn = Math.sin(b.rot); b.lightAt = [tileX(i) + lx * cs + lz * sn, ly, tileZ(j) - lx * sn + lz * cs];
    if (!lampGlowMat.map) lampGlowMat.map = getGlow();
    const s = new THREE.Sprite(lampGlowMat);
    s.position.set(...built.light);
    s.scale.set(2.2, 2.2, 2.2);
    built.group.add(s);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(built.pool || 2.6, 28), poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = 0.05;
    pool.renderOrder = 1; pool.raycast = () => {}; s.raycast = () => {};
    built.group.add(pool);
  }
  grid.occ[idx(i, j)] = b.id;
  markCells();
  G.buildings.set(b.id, b);
  if (type === 'bench') b.seat = 0;
  updateLevel(b);
  if (b.hab >= 0) { const h = habById(b.hab); if (h) computeStats(h); }
  emit('buildings');
  return b;
}

export function updateLevel(b) {
  if (!b.levelMesh) return;
  if (b.type === 'feeder') { b.levelMesh.scale.y = Math.max(0.01, b.level / 100); b.levelMesh.visible = b.level > 1; }
  else if (b.type === 'trough') b.levelMesh.position.y = b.levelMin + (b.levelMax - b.levelMin) * (b.level / 100);
}

export function removeBuilding(b, refundFrac = 0.5) {
  W.scene.remove(b.mesh);
  grid.occ[idx(b.i, b.j)] = -1;
  markCells();
  G.buildings.delete(b.id);
  refund(Math.floor(BUILDINGS[b.type].price * refundFrac));
  if (b.hab >= 0) { const h = habById(b.hab); if (h) computeStats(h); }
  emit('buildings');
}

export function buildingsOf(type) { const out = []; for (const b of G.buildings.values()) if (b.type === type) out.push(b); return out; }

// ---------- 植物 ----------
export function canFoliage(type, x, z) {
  const i = toI(x), j = toJ(z);
  if (!inB(i, j)) return { ok: false, reason: '超出范围' };
  const k = idx(i, j);
  if (grid.path[k]) return { ok: false, reason: '不能种在道路上' };
  if (grid.occ[k] >= 0) return { ok: false, reason: '有建筑占用' };
  if (FOLIAGE[type].water && !isWater(k)) return { ok: false, reason: '只能种在水里' };
  if (isWater(k) && type !== 'reeds' && type !== 'lotus') return { ok: false, reason: '不能种在水中' };
  if (grid.hab[k] < 0) {
    // 栖息地外侧紧贴围栏处避免穿模
  }
  return { ok: true };
}
export function placeFoliage(type, x, z, o = {}) {
  const f = { id: o.id ?? newId(), type, x, z, rot: o.rot ?? Math.random() * Math.PI * 2, s: o.s ?? 0.85 + Math.random() * 0.35, v: o.v ?? Math.floor(Math.random() * 3), hab: grid.hab[idx(toI(x), toJ(z))] };
  const wet = isWater(idx(toI(x), toJ(z)));
  addPlant(f, type, f.v, x, type === 'lotus' ? -0.57 : wet ? Math.max(-0.75, heightAt(x, z)) : 0, z, f.rot, f.s);
  G.foliage.push(f);
  return f;
}
export function removeFoliage(f) {
  removePlant(f);
  const i = G.foliage.indexOf(f);
  if (i >= 0) G.foliage.splice(i, 1);
}
