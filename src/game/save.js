// 存档 / 读档（localStorage）
import { G, resetFin, emit } from './state.js';
import { grid, N, idx, resetGrid, T } from '../core/grid.js';
import { createHabitat, placeBuilding, placeFoliage, pathChanged, removeBuilding, removeFoliage, computeStats } from './zoo.js';
import { Animal } from '../entities/animal.js';
import { Staff } from '../entities/staff.js';
import { W, markTerrainDirty } from '../world/world.js';

const KEY = 'zoo3d_save_v1';

export function hasSave() {
  try { return !!localStorage.getItem(KEY); } catch { return false; }
}

export function serialize() {
  const paths = [];
  for (let k = 0; k < N * N; k++) if (grid.path[k]) paths.push(k);
  return {
    v: 1,
    g: { money: G.money, cc: G.cc, day: G.day, hour: G.hour, entryFee: G.entryFee, bestStars: G.bestStars, guestsTotal: G.guestsTotal, satisfaction: G.satisfaction, nextId: G.nextId, missionIdx: G.missionIdx, stats: G.stats, finHistory: G.finHistory, zooName: G.zooName },
    terrain: Array.from(grid.terrain).join(''),
    paths,
    habitats: G.habitats.map((h) => ({ id: h.id, name: h.name, i0: h.i0, j0: h.j0, i1: h.i1, j1: h.j1 })),
    buildings: [...G.buildings.values()].map((b) => ({ id: b.id, type: b.type, i: b.i, j: b.j, rot: b.rot, level: b.level, revenue: b.revenue, served: b.served, itemPrice: b.itemPrice })),
    foliage: G.foliage.map((f) => ({ id: f.id, type: f.type, x: +f.x.toFixed(2), z: +f.z.toFixed(2), rot: +f.rot.toFixed(2), s: +f.s.toFixed(2), v: f.v })),
    animals: G.animals.map((a) => a.serialize()),
    staff: G.staff.map((s) => ({ id: s.id, role: s.role, name: s.name, seed: s.seed })),
  };
}

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(serialize()));
    return true;
  } catch (e) {
    console.error(e);
    return false;
  }
}

export function clearWorld() {
  for (const a of G.animals) a.dispose();
  for (const g of G.guests) g.dispose();
  for (const s of G.staff) s.dispose();
  for (const l of G.litter) W.scene.remove(l.mesh);
  for (const h of G.habitats) { if (h.mesh) W.scene.remove(h.mesh); for (const p of h.poops) W.scene.remove(p); }
  for (const b of G.buildings.values()) W.scene.remove(b.mesh);
  for (const f of G.foliage) W.scene.remove(f.mesh);
  G.animals = []; G.guests = []; G.staff = []; G.litter = []; G.habitats = []; G.foliage = [];
  G.buildings = new Map();
  G.satSamples = [];
  resetGrid();
  resetFin();
}

export function load() {
  let d;
  try { d = JSON.parse(localStorage.getItem(KEY)); } catch { return false; }
  if (!d || d.v !== 1) return false;
  clearWorld();
  Object.assign(G, d.g);
  for (let k = 0; k < N * N; k++) grid.terrain[k] = +d.terrain[k] || 0;
  for (const k of d.paths) grid.path[k] = 1;
  lockEntrance();
  for (const h of d.habitats) createHabitat(h.i0, h.j0, h.i1, h.j1, { id: h.id, name: h.name });
  pathChanged();
  for (const b of d.buildings) placeBuilding(b.type, b.i, b.j, b);
  for (const f of d.foliage) placeFoliage(f.type, f.x, f.z, f);
  for (const a of d.animals) G.animals.push(new Animal(a));
  for (const s of d.staff) G.staff.push(new Staff(s.role, s));
  for (const h of G.habitats) computeStats(h);
  markTerrainDirty();
  emit('loaded');
  return true;
}

export function lockEntrance() {
  for (let j = N - 1; j >= N - 1; j--) for (const i of [31, 32]) { grid.path[idx(i, j)] = 1; grid.locked[idx(i, j)] = 1; }
}

// 新游戏初始布局
export function newGame() {
  clearWorld();
  Object.assign(G, { money: 60000, cc: 0, day: 1, hour: 8, entryFee: 18, rating: 0, bestStars: 0, guestsTotal: 0, satisfaction: 60, missionIdx: 0, stats: { births: 0, released: 0, sold: 0 }, finHistory: [], time: 0 });
  for (let j = N - 6; j < N; j++) for (const i of [31, 32]) grid.path[idx(i, j)] = 1;
  lockEntrance();
  pathChanged();
  // 入口附近的装饰
  for (const [x, z, t] of [[-6, 56, 'oak'], [6, 57, 'oak'], [-5, 60, 'flowers'], [5, 60, 'flowers'], [-9, 52, 'bush'], [9, 53, 'bush']]) placeFoliage(t, x, z);
  // 零散自然景观
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let n = 0; n < 70; n++) {
    const x = -60 + rnd() * 120, z = -60 + rnd() * 108;
    if (Math.abs(x) < 10 && z > 40) continue;
    const t = ['oak', 'oak', 'bush', 'rock', 'pine', 'bush', 'fern', 'tallgrass'][Math.floor(rnd() * 8)];
    placeFoliage(t, x, z);
  }
  // 一片天然小湖
  for (let j = 10; j < 15; j++) for (let i = 8; i < 14; i++) if ((i - 10.5) ** 2 / 9 + (j - 12) ** 2 / 5 < 1) grid.terrain[idx(i, j)] = T.WATER;
  for (const f of [...G.foliage]) { const i = Math.floor((f.x + 64) / 2), j = Math.floor((f.z + 64) / 2); if (grid.terrain[idx(i, j)] === T.WATER) removeFoliage(f); }
  markTerrainDirty();
  emit('loaded');
}
