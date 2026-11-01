// 地图网格：地形、道路、栖息地归属、建筑占用，以及寻路
export const N = 64;          // 每边格子数
export const TILE = 2;        // 每格世界尺寸（米）
export const HALF = (N * TILE) / 2;
export const WATER_Y = -0.32; // 水面高度

export const T = { GRASS: 0, SAVANNA: 1, SAND: 2, DIRT: 3, SNOW: 4, WATER: 5 };
export const TERRAINS = [
  { key: 'grass', name: '草地', color: '#6f9f4a', price: 2 },
  { key: 'savanna', name: '稀树草原', color: '#b9a75c', price: 3 },
  { key: 'sand', name: '沙地', color: '#e0c890', price: 3 },
  { key: 'dirt', name: '泥土', color: '#8c6a48', price: 2 },
  { key: 'snow', name: '雪地', color: '#eef3f8', price: 5 },
  { key: 'water', name: '水域', color: '#2f7086', price: 12 },
];
export const TERRAIN_KEYS = TERRAINS.map((t) => t.key);

export const grid = {
  terrain: new Uint8Array(N * N),
  path: new Uint8Array(N * N),
  locked: new Uint8Array(N * N),
  hab: new Int16Array(N * N).fill(-1),
  occ: new Int32Array(N * N).fill(-1),
  version: 0, // 道路网络版本，用于失效寻路缓存
};

export const idx = (i, j) => j * N + i;
export const inB = (i, j) => i >= 0 && j >= 0 && i < N && j < N;
export const tileX = (i) => -HALF + i * TILE + TILE / 2;
export const tileZ = (j) => -HALF + j * TILE + TILE / 2;
export const toI = (x) => Math.floor((x + HALF) / TILE);
export const toJ = (z) => Math.floor((z + HALF) / TILE);
export const ofIdx = (k) => [k % N, (k / N) | 0];
export const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export const isWater = (k) => grid.terrain[k] === T.WATER;
export const isPath = (k) => grid.path[k] === 1;

export function resetGrid() {
  grid.terrain.fill(T.GRASS);
  grid.path.fill(0);
  grid.locked.fill(0);
  grid.hab.fill(-1);
  grid.occ.fill(-1);
  grid.version++;
}

// ---------- 寻路 ----------
// 以目标为源的道路距离场（游客沿距离递减方向走）
const fieldCache = new Map();
let fieldVersion = -1;
const INF = 32767;
export { INF };

export function pathField(target) {
  if (fieldVersion !== grid.version) { fieldCache.clear(); fieldVersion = grid.version; }
  let f = fieldCache.get(target);
  if (f) return f;
  f = new Int16Array(N * N).fill(INF);
  if (grid.path[target]) {
    const q = new Int32Array(N * N);
    let h = 0, t = 0;
    q[t++] = target; f[target] = 0;
    while (h < t) {
      const k = q[h++];
      const i = k % N, j = (k / N) | 0;
      for (const [di, dj] of DIRS) {
        const ni = i + di, nj = j + dj;
        if (!inB(ni, nj)) continue;
        const nk = idx(ni, nj);
        if (!grid.path[nk] || f[nk] !== INF) continue;
        f[nk] = f[k] + 1;
        q[t++] = nk;
      }
    }
  }
  fieldCache.set(target, f);
  return f;
}

// 从 start 沿距离场走到 target 的格子序列
export function routeTo(start, target) {
  const f = pathField(target);
  if (f[start] === INF) return null;
  const out = [];
  let k = start;
  let guard = 0;
  while (k !== target && guard++ < 5000) {
    const i = k % N, j = (k / N) | 0;
    let best = -1, bv = f[k];
    for (const [di, dj] of DIRS) {
      const ni = i + di, nj = j + dj;
      if (!inB(ni, nj)) continue;
      const nk = idx(ni, nj);
      if (f[nk] < bv) { bv = f[nk]; best = nk; }
    }
    if (best < 0) break;
    out.push(best);
    k = best;
  }
  return out;
}

// 通用 BFS（员工用）：passable(k) 判断可通行，step(a,b) 判断边可通过
export function bfs(start, goal, passable, step) {
  if (start === goal) return [];
  const prev = new Int32Array(N * N).fill(-2);
  const q = new Int32Array(N * N);
  let h = 0, t = 0;
  q[t++] = start; prev[start] = -1;
  while (h < t) {
    const k = q[h++];
    if (k === goal) break;
    const i = k % N, j = (k / N) | 0;
    for (const [di, dj] of DIRS) {
      const ni = i + di, nj = j + dj;
      if (!inB(ni, nj)) continue;
      const nk = idx(ni, nj);
      if (prev[nk] !== -2) continue;
      if (nk !== goal && !passable(nk)) continue;
      if (step && !step(k, nk)) continue;
      prev[nk] = k;
      q[t++] = nk;
    }
  }
  if (prev[goal] === -2) return null;
  const out = [];
  let k = goal;
  while (k !== start) { out.push(k); k = prev[k]; }
  return out.reverse();
}
