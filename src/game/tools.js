// 建造与交互工具：选择、道路、栖息地、地形、植物、动物、建筑、拆除
import * as THREE from 'three';
import { W } from '../world/world.js';
import { grid, N, TILE, HALF, idx, inB, tileX, tileZ, toI, toJ, T, TERRAINS, isWater } from '../core/grid.js';
import { G, emit, notify, spend, refund } from './state.js';
import { SPECIES, FOLIAGE, BUILDINGS, PRICES } from '../data/defs.js';
import { canPath, setPath, pathChanged, paintTile, rectNorm, canHabitat, createHabitat, habitatCost, removeHabitat, habitatAt, canBuilding, placeBuilding, removeBuilding, canFoliage, placeFoliage, removeFoliage, computeStats, habBounds } from './zoo.js';
import { buildCreature, disposeCreature } from '../sculpt/creature.js';
import { animate } from '../sculpt/anim.js';
import { buildBuilding } from '../models/props.js';
import { ghostFoliage, plantFromHit, plantPickList } from '../models/plants.js';
import { sfx, cry } from '../audio/audio.js';
import { matGhostOK, matGhostBad } from '../core/mats.js';
import { Animal } from '../entities/animal.js';
import { clamp } from '../core/geom.js';

export const tool = { kind: 'select', item: null, brush: 1, sex: 'F', moving: null, fence: 'wood' };
let dom, tipEl;
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hit = new THREE.Vector3();
let hover = null; // {x,z,i,j}
let drag = null;
let ghost = null, ghostKey = '';
let lastMouse = { x: 0, y: 0 };

export function initTools(canvas, tooltip) {
  dom = canvas;
  tipEl = tooltip;
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointerleave', () => { tipEl.style.display = 'none'; });
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || G.mode !== 'build') return;
    if (e.code === 'Escape') { setTool('select'); emit('select', null); }
    if (e.code === 'KeyR' && tool.kind === 'building') { tool.rot = ((tool.rot || 0) + Math.PI / 2) % (Math.PI * 2); refreshPreview(); }
    if (e.code === 'BracketRight' || e.code === 'Equal') { tool.brush = Math.min(4, tool.brush + 1); emit('tool'); refreshPreview(); }
    if (e.code === 'BracketLeft' || e.code === 'Minus') { tool.brush = Math.max(1, tool.brush - 1); emit('tool'); refreshPreview(); }
  });
}

export function setTool(kind, item = null) {
  tool.kind = kind;
  tool.item = item;
  tool.rot = 0;
  if (kind !== 'move') tool.moving = null;
  drag = null;
  clearGhost();
  setHL([]);
  tipEl.style.display = 'none';
  dom.style.cursor = kind === 'select' ? 'default' : 'crosshair';
  emit('tool');
}

function updateRay(e) {
  const r = dom.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, W.camera);
  if (!ray.ray.intersectPlane(plane, hit)) return null;
  const i = toI(hit.x), j = toJ(hit.z);
  return { x: hit.x, z: hit.z, i, j, ok: inB(i, j) };
}

// ---------- 高亮 ----------
const _m = new THREE.Matrix4(), _c = new THREE.Color();
const COL = { ok: new THREE.Color('#3fa9ff'), bad: new THREE.Color('#ff4a3a'), del: new THREE.Color('#ff8a3a'), info: new THREE.Color('#ffffff') };
function setHL(tiles) {
  const hl = W.hl;
  let n = 0;
  for (const t of tiles) {
    if (n >= N * N) break;
    _m.makeTranslation(tileX(t.i), (t.y ?? 0.06), tileZ(t.j));
    hl.setMatrixAt(n, _m);
    hl.setColorAt(n, COL[t.c] || COL.ok);
    n++;
  }
  hl.count = n;
  hl.instanceMatrix.needsUpdate = true;
  if (hl.instanceColor) hl.instanceColor.needsUpdate = true;
}
function tip(html, bad = false) {
  tipEl.innerHTML = html;
  tipEl.classList.toggle('bad', bad);
  tipEl.style.display = 'block';
  tipEl.style.left = lastMouse.x + 18 + 'px';
  tipEl.style.top = lastMouse.y + 18 + 'px';
}

// ---------- 幽灵预览 ----------
function makeGhost(key, make) {
  if (ghostKey === key && ghost) return ghost;
  clearGhost();
  const obj = make();
  obj.traverse((o) => { if (o.isSprite) o.visible = false; else if (o.isMesh) { o.material = matGhostOK; o.castShadow = false; } });
  W.scene.add(obj);
  ghost = obj;
  ghostKey = key;
  return obj;
}
function ghostOK(ok) { if (ghost) ghost.traverse((o) => { if (o.isMesh) o.material = ok ? matGhostOK : matGhostBad; }); }
function clearGhost() { if (ghost) { W.scene.remove(ghost); ghost = null; ghostKey = ''; } }

// L 形道路
function lineTiles(a, b) {
  const out = [];
  const [i0, j0] = a, [i1, j1] = b;
  const si = Math.sign(i1 - i0) || 1, sj = Math.sign(j1 - j0) || 1;
  const horizFirst = Math.abs(i1 - i0) >= Math.abs(j1 - j0);
  if (horizFirst) {
    for (let i = i0; i !== i1 + si; i += si) out.push([i, j0]);
    for (let j = j0 + sj; j !== j1 + sj; j += sj) out.push([i1, j]);
  } else {
    for (let j = j0; j !== j1 + sj; j += sj) out.push([i0, j]);
    for (let i = i0 + si; i !== i1 + si; i += si) out.push([i, j1]);
  }
  return out.filter(([i, j]) => inB(i, j));
}
function brushTiles(i, j) {
  const out = [];
  const b = tool.brush;
  const o = Math.floor((b - 1) / 2);
  for (let dj = 0; dj < b; dj++) for (let di = 0; di < b; di++) if (inB(i - o + di, j - o + dj)) out.push([i - o + di, j - o + dj]);
  return out;
}

function onMove(e) {
  lastMouse = { x: e.clientX, y: e.clientY };
  hover = updateRay(e);
  if (drag && tool.kind === 'terrain' && (e.buttons & 1)) paintAt(hover);
  if (drag && tool.kind === 'foliage' && (e.buttons & 1) && hover) {
    if (Math.hypot(hover.x - drag.lx, hover.z - drag.lz) > (FOLIAGE[tool.item].r * 1.6 + 0.4)) { tryFoliage(hover); drag.lx = hover.x; drag.lz = hover.z; }
  }
  refreshPreview();
}

export function refreshPreview() {
  const h = hover;
  if (G.mode !== 'build') { setHL([]); clearGhost(); tipEl.style.display = 'none'; return; }
  if (!h || !h.ok) { setHL([]); clearGhost(); tipEl.style.display = 'none'; return; }
  const k = tool.kind;
  if (k === 'select') {
    tipEl.style.display = 'none';
    const hab = habitatAt(idx(h.i, h.j));
    setHL(hab ? [] : []);
    return;
  }
  if (k === 'path') {
    const tiles = drag ? lineTiles(drag.start, [h.i, h.j]) : [[h.i, h.j]];
    let cost = 0, bad = 0;
    const hl = tiles.map(([i, j]) => { const c = canPath(idx(i, j)); if (c.ok) cost += PRICES.path; else if (!grid.path[idx(i, j)]) bad++; return { i, j, c: c.ok || grid.path[idx(i, j)] ? 'ok' : 'bad' }; });
    setHL(hl);
    const one = !drag && canPath(idx(h.i, h.j));
    tip(drag ? `道路 · ${tiles.length} 格<br><b>$${cost.toLocaleString()}</b>${bad ? `<br><span class="r">${bad} 格无法修建</span>` : ''}` : one.ok ? `道路 <b>$${PRICES.path}</b>/格 · 按住拖拽` : `<span class="r">${one.reason}</span>`, !drag && !one.ok);
    return;
  }
  if (k === 'habitat') {
    if (!drag) { setHL([{ i: h.i, j: h.j, c: 'ok' }]); tip('按住左键拖出栖息地范围（至少 3×3）'); return; }
    const [i0, j0, i1, j1] = rectNorm(drag.start, [h.i, h.j]);
    const c = canHabitat(i0, j0, i1, j1);
    const tiles = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (i === i0 || i === i1 || j === j0 || j === j1 || (i1 - i0 + 1) * (j1 - j0 + 1) < 400) tiles.push({ i, j, c: c.ok ? 'ok' : 'bad' });
    setHL(tiles);
    const cost = habitatCost(i0, j0, i1, j1);
    tip(`栖息地 ${i1 - i0 + 1}×${j1 - j0 + 1}（${(i1 - i0 + 1) * (j1 - j0 + 1)} 格）<br><b>$${cost.toLocaleString()}</b>${c.ok ? '' : `<br><span class="r">${c.reason}</span>`}`, !c.ok);
    return;
  }
  if (k === 'terrain') {
    const tiles = brushTiles(h.i, h.j).map(([i, j]) => ({ i, j, c: 'ok', y: isWater(idx(i, j)) ? -0.1 : 0.06 }));
    setHL(tiles);
    const t = TERRAINS[tool.item];
    tip(`${t.name} · 笔刷 ${tool.brush}×${tool.brush}<br><b>$${t.price}</b>/格 · [ ] 调整笔刷`);
    return;
  }
  if (k === 'foliage') {
    const f = FOLIAGE[tool.item];
    const c = canFoliage(tool.item, h.x, h.z);
    const g = makeGhost('f:' + tool.item, () => ghostFoliage(tool.item));
    g.position.set(h.x, 0, h.z);
    ghostOK(c.ok);
    setHL([]);
    tip(c.ok ? `${f.name} <b>$${f.price}</b> · 可拖拽连续种植` : `<span class="r">${c.reason}</span>`, !c.ok);
    return;
  }
  if (k === 'building') {
    const def = BUILDINGS[tool.item];
    const c = canBuilding(tool.item, h.i, h.j);
    const g = makeGhost('b:' + tool.item, () => buildBuilding(tool.item).group);
    g.position.set(tileX(h.i), 0, tileZ(h.j));
    g.rotation.y = def.place === 'path' && c.ok ? c.rot : tool.rot || 0;
    ghostOK(c.ok);
    setHL([{ i: h.i, j: h.j, c: c.ok ? 'ok' : 'bad' }]);
    tip(c.ok ? `${def.name} <b>$${def.price.toLocaleString()}</b>${def.place === 'hab' ? ' · R 旋转' : ''}` : `<span class="r">${c.reason}</span>`, !c.ok);
    return;
  }
  if (k === 'move' && !tool.moving) return;
  if (k === 'animal' || k === 'move') {
    const sp = SPECIES[k === 'move' ? tool.moving.species : tool.item];
    const hab = habitatAt(idx(h.i, h.j));
    const g = makeGhost('a:' + (k === 'move' ? tool.moving.species : tool.item) + tool.sex, () => { const r = buildCreature(k === 'move' ? tool.moving.species : tool.item, 3, tool.sex); if (r.fur) r.fur.visible = false; animate(r, { speed: 0, pose: 'stand', t: 1 }, 0.1); return r.root; });
    g.position.set(h.x, 0, h.z);
    ghostOK(!!hab);
    if (hab) {
      const tiles = [];
      for (let j = hab.j0; j <= hab.j1; j++) for (let i = hab.i0; i <= hab.i1; i++) tiles.push({ i, j, c: 'ok', y: 0.06 });
      setHL(tiles);
    } else setHL([]);
    tip(hab ? (k === 'move' ? `把 ${tool.moving.name} 移到「${hab.name}」` : `${sp.name}（${tool.sex === 'M' ? '♂' : '♀'}）放入「${hab.name}」<br><b>$${sp.price.toLocaleString()}</b>${sp.cc ? ` · 保育点 ${sp.cc}` : ''}`) : '<span class="r">请点击一个栖息地</span>', !hab);
    return;
  }
  if (k === 'demolish') {
    clearGhost();
    if (drag) {
      const [i0, j0, i1, j1] = rectNorm(drag.start, [h.i, h.j]);
      const tiles = [];
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (grid.path[idx(i, j)] && !grid.locked[idx(i, j)]) tiles.push({ i, j, c: 'del' });
      setHL(tiles);
      tip(`拆除 ${tiles.length} 格道路（返还 50%）`);
    } else {
      setHL([{ i: h.i, j: h.j, c: 'del' }]);
      tip('点击拆除物体 · 拖拽拆除道路');
    }
  }
}

// ---------- 拾取 ----------
const _c0 = new THREE.Vector3(), _c1 = new THREE.Vector3();
// 实体用包围球求交（蒙皮网格逐三角检测太慢），静态物体用真实射线
function pickEntity() {
  let best = null, bd = 1e9;
  const test = (o, h, r, kind) => { _c0.set(o.x, (o.y || 0) + h * 0.5, o.z); const d2 = ray.ray.distanceSqToPoint(_c0); if (d2 < r * r) { const t = _c1.copy(_c0).sub(ray.ray.origin).dot(ray.ray.direction); if (t > 0 && t < bd) { bd = t; best = { kind, obj: o }; } } };
  for (const a of G.animals) test(a, a.height * a.scale, Math.max(0.45, a.height * a.scale * 0.56), 'animal');
  for (const g of G.guests) if (g.rig.root.visible) test(g, 1.6 * g.rig.root.scale.x, 0.75, 'guest');
  for (const s of G.staff) test(s, 1.6, 0.8, 'staff');
  for (const n of G.npcs) if (n.visible) test(n, 1.6, 0.9, 'npc');
  return best && { ...best, dist: bd };
}
export function pick(e, tileHab = true) {
  updateRay(e);
  const ent = pickEntity(), list = [];
  for (const b of G.buildings.values()) list.push(b.mesh);
  for (const h of G.habitats) if (h.mesh) list.push(h.mesh);
  list.push(...plantPickList());
  for (const it of ray.intersectObjects(list, true)) {
    if (it.object.isSprite) continue;
    if (ent && ent.dist < it.distance + 1.5) return ent;
    const f = it.object.userData.batch && plantFromHit(it);
    if (f) return { kind: 'foliage', obj: f };
    let o = it.object;
    while (o) { if (o.userData.building) return { kind: 'building', obj: o.userData.building }; if (o.userData.habitat) return { kind: 'habitat', obj: o.userData.habitat }; o = o.parent; }
  }
  if (ent) return ent;
  const h = tileHab ? updateRay(e) : null;
  if (h && h.ok) { const hab = habitatAt(idx(h.i, h.j)); if (hab) return { kind: 'habitat', obj: hab }; }
  return null;
}

function onDown(e) {
  if (e.button !== 0 || G.mode !== 'build') return;
  lastMouse = { x: e.clientX, y: e.clientY };
  hover = updateRay(e);
  const k = tool.kind;
  if (k === 'select') {
    const p = pick(e);
    emit('select', p);
    return;
  }
  if (!hover || !hover.ok) return;
  if (k === 'path' || k === 'habitat') { drag = { start: [hover.i, hover.j] }; refreshPreview(); return; }
  if (k === 'terrain') { drag = { done: new Set() }; paintAt(hover); return; }
  if (k === 'foliage') { drag = { lx: hover.x, lz: hover.z }; tryFoliage(hover); return; }
  if (k === 'building') { tryBuilding(hover); return; }
  if (k === 'animal') { tryAnimal(hover); return; }
  if (k === 'move') { tryMove(hover); return; }
  if (k === 'demolish') {
    const p = pick(e, false);
    if (p && demolish(p)) return;
    drag = { start: [hover.i, hover.j] };
  }
}

function onUp(e) {
  if (e.button !== 0 || !drag) return;
  const h = hover;
  const k = tool.kind;
  if (k === 'path' && h && h.ok) {
    const tiles = lineTiles(drag.start, [h.i, h.j]).map(([i, j]) => idx(i, j)).filter((t) => canPath(t).ok);
    if (tiles.length && spend(tiles.length * PRICES.path, 'build')) {
      for (const t of tiles) setPath(t, true);
      pathChanged(); sfx('build');
    }
  }
  if (k === 'habitat' && h && h.ok) {
    const [i0, j0, i1, j1] = rectNorm(drag.start, [h.i, h.j]);
    const c = canHabitat(i0, j0, i1, j1);
    if (!c.ok) notify(c.reason, 'bang', 'bad');
    else if (spend(habitatCost(i0, j0, i1, j1), 'build')) {
      const hab = createHabitat(i0, j0, i1, j1, { style: tool.fence });
      sfx('build');
      if (!hab.gate) notify(`「${hab.name}」还没有连接道路，饲养员和游客无法到达。让栖息地一边紧贴道路即可自动生成大门`, 'fence', 'info');
      else notify(`建成「${hab.name}」！接下来绘制地形、种植植物，再领养动物`, 'check', 'good');
      emit('select', { kind: 'habitat', obj: hab });
    }
  }
  if (k === 'demolish' && h && h.ok && drag.start) {
    const [i0, j0, i1, j1] = rectNorm(drag.start, [h.i, h.j]);
    let n = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const t = idx(i, j);
      if (grid.path[t] && !grid.locked[t]) { setPath(t, false); n++; }
    }
    if (n) { refund(Math.floor(n * PRICES.path * 0.5)); pathChanged(); }
  }
  if (k === 'terrain') for (const h2 of G.habitats) computeStats(h2);
  drag = null;
  refreshPreview();
}

function paintAt(h) {
  if (!h || !h.ok || !drag) return;
  const t = tool.item;
  const price = TERRAINS[t].price;
  let changed = false;
  for (const [i, j] of brushTiles(h.i, h.j)) {
    const k = idx(i, j);
    if (grid.terrain[k] === t) continue;
    if (G.money < price) { notify('资金不足', 'coin', 'bad'); break; }
    if (paintTile(k, t)) { G.money -= price; G.fin.build += price; changed = true; }
  }
  if (changed) emit('money');
}

function tryFoliage(h) {
  const c = canFoliage(tool.item, h.x, h.z);
  if (!c.ok) return;
  if (!spend(FOLIAGE[tool.item].price, 'build')) return;
  placeFoliage(tool.item, h.x, h.z); sfx('plant');
  const hab = habitatAt(idx(h.i, h.j));
  if (hab) computeStats(hab);
}

function tryBuilding(h) {
  const c = canBuilding(tool.item, h.i, h.j);
  if (!c.ok) { notify(c.reason, 'bang', 'bad'); return; }
  if (!spend(BUILDINGS[tool.item].price, 'build')) return;
  const b = placeBuilding(tool.item, h.i, h.j, { rot: BUILDINGS[tool.item].place === 'hab' ? tool.rot || 0 : undefined });
  clearGhost();
  refreshPreview();
  sfx('build'); emit('built', b);
  return b;
}

export function animalLocked(key) {
  const sp = SPECIES[key];
  if (G.bestStars < sp.star) return `需要 ${sp.star} 星评级`;
  return null;
}

function landPoint(hab, x, z, swim) {
  if (swim || !isWater(idx(toI(x), toJ(z)))) return { x, z };
  const b = habBounds(hab, 0.8);
  for (let t = 0; t < 40; t++) {
    const px = b.x0 + Math.random() * (b.x1 - b.x0), pz = b.z0 + Math.random() * (b.z1 - b.z0);
    if (!isWater(idx(toI(px), toJ(pz)))) return { x: px, z: pz };
  }
  return null;
}

function tryAnimal(h) {
  const sp = SPECIES[tool.item];
  const hab = habitatAt(idx(h.i, h.j));
  if (!hab) { notify('动物必须放进栖息地里', 'bang', 'bad'); return; }
  const lock = animalLocked(tool.item);
  if (lock) { notify(lock, 'lock', 'bad'); return; }
  if (G.cc < sp.cc) { notify(`保育点数不足（需要 ${sp.cc}）`, 'leaf', 'bad'); return; }
  const b = habBounds(hab, 0.7);
  const p = landPoint(hab, clamp(h.x, b.x0, b.x1), clamp(h.z, b.z0, b.z1), sp.swim);
  if (!p) { notify('栖息地里没有陆地', 'bang', 'bad'); return; }
  if (!spend(sp.price, 'animals')) return;
  G.cc -= sp.cc;
  const a = new Animal({ species: tool.item, sex: tool.sex, hab: hab.id, x: p.x, z: p.z });
  G.animals.push(a);
  a.emote.show('heart', 2.5); cry(a.species, a.x, a.z);
  computeStats(hab);
  emit('animals');
  notify(`${a.name}（${a.sex === 'M' ? '雄' : '雌'}${sp.name}）来到了「${hab.name}」${a.morph ? '，毛色非常罕见！' : ''}`, 'paw', 'good', a);
  if (a.morph) { G.stats.morphs++; emit('morph', a); }
}

function tryMove(h) {
  const a = tool.moving;
  const hab = habitatAt(idx(h.i, h.j));
  if (!hab || !a) return;
  const b = habBounds(hab, 0.7);
  const p = landPoint(hab, clamp(h.x, b.x0, b.x1), clamp(h.z, b.z0, b.z1), a.sp.swim);
  if (!p) return;
  const old = a.habitat();
  a.hab = hab.id;
  a.x = p.x; a.z = p.z;
  a.state = 'idle'; a.timer = 1;
  if (old) computeStats(old);
  computeStats(hab);
  notify(`${a.name} 搬进了「${hab.name}」`, 'truck', 'good');
  setTool('select');
  emit('select', { kind: 'animal', obj: a });
}

function demolish(p) {
  if (p.kind === 'building') { if (p.obj.type === 'statue') { notify('这座雕像不能拆', 'heart', 'info'); return true; } const ruin = p.obj.type === 'ruin'; removeBuilding(p.obj, 0.5); sfx('build'); if (ruin) emit('ruin', p.obj); return true; }
  if (p.kind === 'foliage') { const hab = p.obj.hab; removeFoliage(p.obj); refund(Math.floor(FOLIAGE[p.obj.type].price * 0.5)); if (hab >= 0) { const h = G.habitats.find((x) => x.id === hab); if (h) computeStats(h); } return true; }
  if (p.kind === 'habitat') {
    const h = p.obj;
    if (!confirm(`确定拆除「${h.name}」吗？内部设施将一并拆除。`)) return true;
    removeHabitat(h);
    emit('select', null);
    return true;
  }
  if (p.kind === 'animal') { notify('请在动物信息面板中出售或放归动物', 'help'); return true; }
  return false;
}
