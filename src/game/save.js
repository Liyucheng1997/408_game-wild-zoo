// 存档 / 读档与新游戏的初始布局
import { G, resetFin, emit } from './state.js';
import { grid, N, idx, resetGrid, T, toI, toJ, tileX, tileZ } from '../core/grid.js';
import { createHabitat, placeBuilding, placeFoliage, pathChanged, removeFoliage, computeStats } from './zoo.js';
import { Animal } from '../entities/animal.js';
import { Staff } from '../entities/staff.js';
import { W, markTerrainDirty } from '../world/world.js';
import { FOLIAGE, BUILDINGS, STAFF } from '../data/defs.js';
import { setWeather, applySeason } from './sim.js';
import { rng } from '../core/geom.js';

const KEY = 'wildzoo_save_v2', AKEY = 'wildzoo_album_v2';
const KEEP = ['money', 'cc', 'day', 'hour', 'entryFee', 'bestStars', 'guestsTotal', 'satisfaction', 'nextId', 'stats', 'finHistory', 'zooName', 'weather', 'weatherT', 'story', 'dex', 'promo', 'smear', 'ratingBonus', 'evDay'];

export function hasSave() { try { return !!localStorage.getItem(KEY); } catch { return false; } }
export function saveInfo() { try { const d = JSON.parse(localStorage.getItem(KEY)); return { day: d.g.day, ch: d.g.story?.ch ?? 1, animals: d.animals.length }; } catch { return null; } }

export function serialize() {
  const paths = []; for (let k = 0; k < N * N; k++) if (grid.path[k]) paths.push(k);
  const g = {}; for (const k of KEEP) g[k] = G[k];
  return {
    v: 2, g, terrain: Array.from(grid.terrain).join(''), paths,
    habitats: G.habitats.map((h) => ({ id: h.id, name: h.name, style: h.style, i0: h.i0, j0: h.j0, i1: h.i1, j1: h.j1 })),
    buildings: [...G.buildings.values()].map((b) => ({ id: b.id, type: b.type, i: b.i, j: b.j, rot: b.rot, level: b.level, revenue: b.revenue, served: b.served, itemPrice: b.itemPrice })),
    foliage: G.foliage.map((f) => ({ id: f.id, type: f.type, x: +f.x.toFixed(2), z: +f.z.toFixed(2), rot: +f.rot.toFixed(2), s: +f.s.toFixed(2), v: f.v })),
    animals: G.animals.map((a) => a.serialize()), staff: G.staff.map((s) => ({ id: s.id, role: s.role, name: s.name, seed: s.seed })),
  };
}
export function save() {
  if (G.lock > 0) return true; // 剧情演出中不存档
  try { localStorage.setItem(KEY, JSON.stringify(serialize())); return true; } catch (e) { console.error(e); return false; }
}
export function saveAlbum() { while (true) { try { localStorage.setItem(AKEY, JSON.stringify(G.album)); return; } catch { if (G.album.length < 2) return; const i = G.album.findIndex((p) => !p.keep); G.album.splice(i < 0 ? 0 : i, 1); } } }
export function loadAlbum() { try { G.album = JSON.parse(localStorage.getItem(AKEY)) || []; } catch { G.album = []; } }

export function clearWorld() {
  for (const a of G.animals) a.dispose(); for (const g of G.guests) g.dispose(); for (const s of G.staff) s.dispose(); for (const n of [...G.npcs]) n.dispose();
  for (const l of G.litter) W.scene.remove(l.mesh);
  for (const h of G.habitats) { if (h.mesh) W.scene.remove(h.mesh); for (const p of h.poops) W.scene.remove(p); }
  for (const b of G.buildings.values()) W.scene.remove(b.mesh);
  for (const f of [...G.foliage]) removeFoliage(f);
  G.animals = []; G.guests = []; G.staff = []; G.litter = []; G.habitats = []; G.foliage = []; G.npcs = []; G.buildings = new Map(); G.satSamples = [];
  G.weatherLock = false; G.freeze = false; G.music = null; G.ratingBonus = 0; G.promo = G.smear = 0;
  resetGrid(); resetFin();
}

export function load() {
  let d; try { d = JSON.parse(localStorage.getItem(KEY)); } catch { return false; }
  if (!d || d.v !== 2) return false;
  clearWorld(); Object.assign(G, d.g);
  for (let k = 0; k < N * N; k++) grid.terrain[k] = +d.terrain[k] || 0;
  for (const k of d.paths) grid.path[k] = 1;
  lockEntrance(); markTerrainDirty();
  for (const h of d.habitats) createHabitat(h.i0, h.j0, h.i1, h.j1, h);
  pathChanged();
  for (const b of d.buildings) if (BUILDINGS[b.type]) placeBuilding(b.type, b.i, b.j, b);
  for (const f of d.foliage) if (FOLIAGE[f.type]) placeFoliage(f.type, f.x, f.z, f);
  for (const a of d.animals) G.animals.push(new Animal(a));
  for (const s of d.staff) if (STAFF[s.role]) G.staff.push(new Staff(s.role, s));
  for (const h of G.habitats) computeStats(h);
  loadAlbum(); setWeather(G.weather, G.weatherT); applySeason(true); emit('loaded');
  return true;
}
export function lockEntrance() { for (const i of [31, 32]) { grid.path[idx(i, N - 1)] = 1; grid.locked[idx(i, N - 1)] = 1; } }

// ---------- 荒废的老园子 ----------
export const POND = { x: tileX(46), z: tileZ(28) };
export function newGame() {
  clearWorld();
  Object.assign(G, { money: 30000, cc: 0, day: 1, hour: 7.4, entryFee: 15, rating: 0, bestStars: 0, guestsTotal: 0, satisfaction: 60, stats: { births: 0, released: 0, sold: 0, cured: 0, photos: 0, fed: 0, morphs: 0 }, finHistory: [], time: 0, dex: {}, album: [], story: { i: 0, ch: 1, f: {}, closed: true }, guestsToday: 0, evDay: 0, nextId: 1, zooName: '野趣动物园' });
  const P = (i, j) => { grid.path[idx(i, j)] = 1; };
  for (let j = 44; j < N; j++) for (const i of [31, 32]) P(i, j);
  for (let j = 38; j < 44; j++) for (let i = 27; i < 37; i++) if (!((i === 31 || i === 32) && (j === 40 || j === 41))) P(i, j);
  for (let i = 37; i < 46; i++) P(i, 40);
  for (let j = 33; j < 40; j++) P(45, j);
  lockEntrance();
  // 阿蔓的老围场
  for (let j = 33; j <= 43; j++) for (let i = 15; i <= 26; i++) grid.terrain[idx(i, j)] = (i * 7 + j * 3) % 5 < 2 ? T.DIRT : T.SAVANNA;
  for (let j = 35; j < 38; j++) for (let i = 16; i < 19; i++) grid.terrain[idx(i, j)] = T.WATER;
  // 樱花老池塘
  for (let j = 24; j < 33; j++) for (let i = 41; i < 52; i++) if (((i - 46) / 4.4) ** 2 + ((j - 28) / 3.3) ** 2 < 1) grid.terrain[idx(i, j)] = T.WATER;
  for (let j = 8; j < 14; j++) for (let i = 8; i < 15; i++) if (((i - 11) / 3) ** 2 + ((j - 11) / 2.2) ** 2 < 1) grid.terrain[idx(i, j)] = T.WATER;
  markTerrainDirty();
  createHabitat(15, 33, 26, 43, { name: '阿蔓的家', style: 'stone' });
  pathChanged();
  const h = G.habitats[0];
  placeBuilding('statue', 31, 40, { rot: 0 }); placeBuilding('shelter', 17, 41); placeBuilding('feeder', 22, 42, { level: 22 });
  for (const [i, j, r] of [[29, 47, 0], [35, 45, 2], [39, 42, 4], [28, 36, 1], [43, 42, 3]]) placeBuilding('ruin', i, j, { rot: r });
  for (const [t, i, j] of [['bench', 33, 46], ['lamp', 30, 44], ['lamp', 33, 52], ['lamp', 46, 35]]) placeBuilding(t, i, j);
  // 植被
  const A = (t, x, z, s, v) => { const f = placeFoliage(t, x, z, { s, v }); return f; };
  A('cherry', POND.x - 9.5, POND.z + 2.5, 1.7, 0); A('cherry', POND.x + 8.5, POND.z - 3, 1.25, 1); A('lotus', POND.x - 2.5, POND.z + 1.5, 1.1, 0); A('lotus', POND.x + 2.6, POND.z - 1.5, 1, 1); A('lotus', POND.x + 1, POND.z + 2.6, 0.8, 2);
  for (const [dx, dz] of [[-6.5, -4], [6, 5], [7.6, 2]]) A('reeds', POND.x + dx, POND.z + dz, 1);
  for (const [x, z, t] of [[-6.5, 55, 'oak'], [7, 54, 'oak'], [-5.4, 60, 'flowers'], [5.4, 60, 'flowers'], [-5.6, 57.6, 'flowers'], [5.6, 57.6, 'flowers'], [-9, 50, 'bush'], [9, 49, 'maple'], [-8, 44, 'cherry'], [13, 27, 'oak']]) A(t, x, z);
  for (const [i, j] of [[25, 34], [16, 39]]) A('acacia', tileX(i), tileZ(j), 1.15);
  for (const [i, j] of [[20, 34], [24, 39], [19, 39]]) A('tallgrass', tileX(i), tileZ(j));
  const R = rng(11), pool = ['oak', 'oak', 'bush', 'rock', 'pine', 'bush', 'fern', 'tallgrass', 'maple', 'oak', 'flowers'];
  for (let n = 0; n < 130; n++) {
    const x = -61 + R() * 122, z = -61 + R() * 112, k = idx(toI(x), toJ(z));
    if ((Math.abs(x) < 9 && z > 6) || (x > POND.x - 17 && x < POND.x + 11 && z > POND.z - 10 && z < POND.z + 16) || grid.hab[k] >= 0 || grid.terrain[k] === T.WATER || grid.path[k] || grid.occ[k] >= 0) continue;
    placeFoliage(R.pick(pool), x, z, { rot: R() * 6.28, s: 0.85 + R() * 0.4, v: R.int(0, 2) });
  }
  const am = new Animal({ species: 'elephant', sex: 'F', name: '阿蔓', age: 60, hab: h.id, x: tileX(23), z: tileZ(38), trait: 'shy', bond: 12, story: 'aman', morph: null, genes: {}, seed: 41, welfare: 30, needs: { food: 30, water: 60, energy: 70, fun: 10 } });
  am.met = -14600; G.animals.push(am);
  computeStats(h); loadAlbum(); G.album = [];
  setWeather('sunny', 9); applySeason(true); emit('loaded');
}
