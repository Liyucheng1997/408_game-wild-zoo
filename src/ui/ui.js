// HUD、工具栏、物品面板、检视面板、弹层与提示
import { G, on, emit, notify, spend, earn, refund } from '../game/state.js';
import { SPECIES, FOLIAGE, BUILDINGS, STAFF, BIOMES, PRICES } from '../data/defs.js';
import { TERRAINS, grid, idx, pathField, INF } from '../core/grid.js';
import { ENTRANCE } from '../entities/guest.js';
import { tool, setTool, animalLocked } from '../game/tools.js';
import { THUMBS } from './thumbs.js';
import { currentMission, MISSIONS } from '../game/missions.js';
import { computeStats, FACTOR_LABEL, removeBuilding, updateLevel, habById, removeHabitat, removeFoliage } from '../game/zoo.js';
import { Staff } from '../entities/staff.js';
import { save } from '../game/save.js';
import { maxGuests, spawnRate } from '../game/sim.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const money = (v) => (v < 0 ? '-$' : '$') + Math.abs(Math.round(v)).toLocaleString();
export const sel = { cur: null };
let camRig = null;

const CATS = [
  { k: 'select', ic: '👆', lb: '选择' },
  { sep: true },
  { k: 'path', ic: '🛤️', lb: '道路' },
  { k: 'habitat', ic: '🚧', lb: '栖息地' },
  { k: 'terrain', ic: '⛰️', lb: '地形' },
  { k: 'foliage', ic: '🌳', lb: '植物' },
  { sep: true },
  { k: 'animal', ic: '🦁', lb: '动物' },
  { k: 'afac', ic: '🥩', lb: '动物设施' },
  { k: 'gfac', ic: '🍔', lb: '游客设施' },
  { k: 'staff', ic: '🧑‍🌾', lb: '员工' },
  { sep: true },
  { k: 'demolish', ic: '🗑️', lb: '拆除' },
];
let cat = 'select';
let folFilter = 'all';

export function initUI(rig) {
  camRig = rig;
  const tb = $('#toolbar');
  tb.innerHTML = CATS.map((c) => (c.sep ? '<div class="tb-sep"></div>' : `<button class="tb" data-cat="${c.k}"><span class="ic">${c.ic}</span><span class="lb">${c.lb}</span></button>`)).join('');
  tb.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    openCat(b.dataset.cat === cat && cat !== 'select' ? 'select' : b.dataset.cat);
  });
  $('#speed').addEventListener('click', (e) => {
    const b = e.target.closest('[data-s]');
    if (b) setSpeed(+b.dataset.s);
  });
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.code === 'Space') { e.preventDefault(); setSpeed(G.speed === 0 ? (G.lastSpeed || 1) : 0); }
    if (e.code === 'Digit1') setSpeed(1);
    if (e.code === 'Digit2') setSpeed(2);
    if (e.code === 'Digit3') setSpeed(4);
    if (e.code === 'Escape') { openCat('select'); closeModal(); }
  });
  $('#bManage').onclick = openManage;
  $('#bHelp').onclick = openHelp;
  $('#sRatingBox').onclick = openManage;
  $('#bSave').onclick = () => { if (save()) notify('游戏已保存', '💾', 'good'); else notify('保存失败', '⚠️', 'bad'); };
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
  $('#palette').addEventListener('click', onPalette);
  $('#inspector').addEventListener('click', onInspector);
  $('#inspector').addEventListener('change', (e) => {
    if (e.target.matches('.name-input') && sel.cur?.kind === 'habitat') { sel.cur.obj.name = e.target.value.slice(0, 16) || sel.cur.obj.name; emit('habitats'); }
  });
  $('#mission').addEventListener('click', (e) => { if (e.target.closest('.collapse')) { G.missionHide = !G.missionHide; renderMission(); } });
  on('toast', toast);
  on('select', (p) => select(p));
  on('tool', () => { if (cat !== 'select') renderPalette(); syncToolbar(); });
  on('mission', renderMission);
  on('unlock', () => cat === 'animal' && renderPalette());
  on('loaded', () => { renderMission(); select(null); });
  setInterval(renderTop, 250);
  // 按下鼠标期间不重绘，避免点击丢失
  let down = false;
  for (const id of ['#inspector', '#palette']) {
    $(id).addEventListener('pointerdown', () => { down = true; });
  }
  window.addEventListener('pointerup', () => setTimeout(() => { down = false; }, 60));
  setInterval(() => { if (down) return; if (sel.cur) renderInspector(); renderMission(); if (cat === 'staff') renderPalette(); }, 700);
  renderTop();
  renderMission();
  syncToolbar();
}

export function setSpeed(s) {
  if (s > 0) G.lastSpeed = s;
  G.speed = s;
  renderTop();
}

function syncToolbar() {
  document.querySelectorAll('.tb').forEach((b) => b.classList.toggle('active', b.dataset.cat === cat));
}

export function openCat(k) {
  cat = k;
  if (k === 'select') setTool('select');
  else if (k === 'path') setTool('path');
  else if (k === 'habitat') setTool('habitat');
  else if (k === 'demolish') setTool('demolish');
  else if (k === 'terrain') setTool('terrain', tool.kind === 'terrain' ? tool.item : 0);
  else setTool('select');
  syncToolbar();
  renderPalette();
}

// ---------- 顶部 ----------
function stars(r) {
  let s = '';
  for (let i = 1; i <= 5; i++) s += r >= i - 0.25 ? '★' : r >= i - 0.75 ? '<span style="position:relative">☆</span>' : '<span class="off">★</span>';
  return `<span class="stars">${s}</span>`;
}
function renderTop() {
  const m = $('#sMoney');
  m.textContent = money(G.money);
  m.classList.toggle('neg', G.money < 0);
  $('#sCC').textContent = '🌿 ' + Math.floor(G.cc);
  $('#sGuests').textContent = G.guests.filter((g) => g.state !== 'enter').length;
  $('#sRating').innerHTML = stars(G.rating);
  $('#zname').textContent = G.zooName;
  const h = Math.floor(G.hour), mi = Math.floor((G.hour - h) * 60);
  $('#clock').textContent = `第 ${G.day} 天 · ${String(h).padStart(2, '0')}:${String(Math.floor(mi / 10) * 10).padStart(2, '0')}`;
  $('#clockIcon').textContent = G.hour >= 6 && G.hour < 19 ? '☀️' : G.hour >= 19 && G.hour < 20.5 ? '🌇' : '🌙';
  document.querySelectorAll('#speed button').forEach((b) => b.classList.toggle('active', +b.dataset.s === G.speed));
}

function renderMission() {
  const el = $('#mission');
  const m = currentMission();
  if (!m) { el.innerHTML = `<div class="mh"><span class="ml">任务</span></div><div class="mt">🎊 全部任务完成</div><div class="md">你已建成世界级动物园，继续自由经营吧！</div>`; return; }
  const [a, b] = m.prog();
  const pct = Math.min(100, (a / b) * 100);
  el.innerHTML = `<div class="mh"><span class="ml">任务 ${G.missionIdx + 1} / ${MISSIONS.length}</span><button class="collapse">${G.missionHide ? '展开' : '收起'}</button></div>
    <div class="mt">${m.t}</div>
    ${G.missionHide ? '' : `<div class="md">${m.d}</div>`}
    <div class="bar"><i style="width:${pct}%"></i></div>
    <div class="mr"><span class="tabular">${Math.min(a, b)} / ${b}</span><span>奖励 $${m.money.toLocaleString()}${m.cc ? ' · 🌿' + m.cc : ''}</span></div>`;
}

// ---------- 提示 ----------
function toast({ msg, icon, kind, focus }) {
  const box = $('#toasts');
  const t = document.createElement('div');
  t.className = 'toast ' + (kind || '') + (focus ? ' click' : '');
  t.innerHTML = `<span class="ti">${icon}</span><span>${esc(msg)}</span>`;
  if (focus) t.onclick = () => { if (focus.rig) { select({ kind: 'animal', obj: focus }); camRig.focus(focus.x, focus.z, 16); } };
  box.prepend(t);
  while (box.children.length > 4) box.lastChild.remove();
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, kind === 'bad' ? 3200 : 4800);
}

// ---------- 物品面板 ----------
function item({ key, img, sw, name, price, tag, active, locked, title, wide }) {
  return `<button class="item ${active ? 'active' : ''} ${locked ? 'locked' : ''} ${wide ? 'wide-item' : ''}" data-key="${key}" title="${esc(title || '')}">
    ${img ? `<img src="${img}" draggable="false">` : `<div class="sw" style="background:${sw}"></div>`}
    <div class="nm">${name}</div>${price != null ? `<div class="pr">${price}</div>` : ''}${tag ? `<div class="tag">${tag}</div>` : ''}
    ${locked ? `<div class="lock">🔒 ${locked}</div>` : ''}</button>`;
}

function renderPalette() {
  const p = $('#palette');
  if (cat === 'select') { p.classList.add('hidden'); return; }
  p.classList.remove('hidden');
  let head = '', body = '';
  if (cat === 'path') {
    head = `<div><div class="pal-title">道路</div><div class="pal-hint">按住左键拖拽铺设 L 形道路 · 游客只能在道路上行走</div></div>`;
    body = item({ key: 'path', sw: '#c9c0ae', name: '石板路', price: `$${PRICES.path} / 格`, active: true });
  } else if (cat === 'habitat') {
    head = `<div><div class="pal-title">栖息地</div><div class="pal-hint">拖出矩形围栏 · 紧贴道路的一边自动生成大门 · 费用 $${PRICES.habitatBase} + 每段围栏 $${PRICES.fenceEdge}</div></div>`;
    body = item({ key: 'hab', sw: '#8a6643', name: '原木围栏', price: '按周长计费', active: true });
  } else if (cat === 'terrain') {
    head = `<div><div class="pal-title">地形</div><div class="pal-hint">为动物绘制合适的地面 · 水域会下沉形成池塘</div></div>
      <div class="pal-tools"><span class="pal-hint" style="margin:0 4px 0 0">笔刷</span><div class="seg" data-brush>${[1, 2, 3, 4].map((b) => `<button class="${tool.brush === b ? 'active' : ''}" data-b="${b}">${b}×${b}</button>`).join('')}</div></div>`;
    body = TERRAINS.map((t, i) => item({ key: i, sw: t.color, name: t.name, price: `$${t.price} / 格`, active: tool.kind === 'terrain' && tool.item === i })).join('');
  } else if (cat === 'foliage') {
    const biomes = ['all', 'savanna', 'wetland', 'tundra', 'forest', 'outback', 'any', 'deco'];
    head = `<div><div class="pal-title">植物与岩石</div><div class="pal-hint">动物喜欢来自家乡生态的植物 · 可按住拖拽连续种植</div></div>
      <div class="pal-tools">${biomes.map((b) => `<button class="chip ${folFilter === b ? 'active' : ''}" data-fil="${b}">${b === 'all' ? '全部' : BIOMES[b]}</button>`).join('')}</div>`;
    body = Object.entries(FOLIAGE).filter(([, f]) => folFilter === 'all' || f.biome === folFilter).map(([k, f]) => item({ key: k, img: THUMBS['f:' + k], name: f.name, price: '$' + f.price, tag: BIOMES[f.biome], active: tool.kind === 'foliage' && tool.item === k })).join('');
  } else if (cat === 'animal') {
    head = `<div><div class="pal-title">领养动物</div><div class="pal-hint">选择物种与性别，然后点击栖息地放入 · 星级越高解锁越多物种</div></div>
      <div class="pal-tools"><div class="seg" data-sex><button class="${tool.sex === 'F' ? 'active' : ''}" data-x="F">♀ 雌性</button><button class="${tool.sex === 'M' ? 'active' : ''}" data-x="M">♂ 雄性</button></div></div>`;
    body = Object.entries(SPECIES).map(([k, s]) => {
      const lock = animalLocked(k);
      return item({ key: k, img: THUMBS['a:' + k], name: s.name, price: `$${s.price.toLocaleString()}${s.cc ? ' · 🌿' + s.cc : ''}`, tag: `${BIOMES[s.biome]} · ${s.group[0]}-${s.group[1]}只`, active: tool.kind === 'animal' && tool.item === k, locked: lock ? `${s.star}★` : null, title: `${s.desc}\n地区：${s.region}　空间：${s.space}格起　${s.swim ? '会游泳　' : ''}${s.waterNeed ? '水域 ' + Math.round(s.waterNeed * 100) + '%' : ''}` });
    }).join('');
  } else if (cat === 'afac' || cat === 'gfac') {
    const want = cat === 'afac' ? 'animal' : null;
    head = cat === 'afac'
      ? `<div><div class="pal-title">动物设施</div><div class="pal-hint">放置在栖息地内部 · 食槽需要饲养员补充</div></div>`
      : `<div><div class="pal-title">游客设施</div><div class="pal-hint">放置在紧邻道路的空地上，会自动朝向道路</div></div>`;
    body = Object.entries(BUILDINGS).filter(([, b]) => (want ? b.cat === 'animal' : b.cat !== 'animal')).map(([k, b]) => item({ key: k, img: THUMBS['b:' + k], name: b.name, price: '$' + b.price.toLocaleString(), tag: b.upkeep ? `维护 $${b.upkeep}/天` : '无维护费', active: tool.kind === 'building' && tool.item === k, title: b.desc })).join('');
  } else if (cat === 'staff') {
    head = `<div><div class="pal-title">员工</div><div class="pal-hint">员工从入口出发，自动寻找工作</div></div>`;
    body = Object.entries(STAFF).map(([k, s]) => {
      const n = G.staff.filter((x) => x.role === k).length;
      return `<button class="item wide-item" data-hire="${k}"><div style="display:flex;gap:10px;align-items:center"><div style="font-size:32px">${s.icon}</div><div><div class="nm">雇佣${s.name}</div><div class="pr">招聘 $${s.hire} · 工资 $${s.salary}/天</div><div class="tag">${s.desc}</div><div class="tag">当前 ${n} 人</div></div></div></button>`;
    }).join('');
    body += `</div><div class="staff-list">${G.staff.map((s) => `<div class="staff-row"><span>${STAFF[s.role].icon}</span><span class="n">${esc(s.name)}</span><span class="t">${STAFF[s.role].name} · ${esc(s.task)}</span><button class="btn btn-sm" data-locate="${s.id}">定位</button><button class="btn btn-sm btn-danger" data-fire="${s.id}">解雇</button></div>`).join('') || '<div class="pal-hint">还没有员工</div>'}`;
  } else if (cat === 'demolish') {
    head = `<div><div class="pal-title">拆除</div><div class="pal-hint">点击建筑、植物或栖息地围栏拆除（返还 50%）· 在道路上拖拽框选批量拆除道路</div></div>`;
  }
  const sx = p.querySelector('.items')?.scrollLeft || 0;
  p.innerHTML = `<div class="pal-head">${head}</div>${body ? `<div class="items">${body}</div>` : ''}`;
  const it = p.querySelector('.items');
  if (it) it.scrollLeft = sx;
}

function onPalette(e) {
  const t = e.target;
  const b = t.closest('[data-b]');
  if (b) { tool.brush = +b.dataset.b; renderPalette(); return; }
  const f = t.closest('[data-fil]');
  if (f) { folFilter = f.dataset.fil; renderPalette(); return; }
  const x = t.closest('[data-x]');
  if (x) { tool.sex = x.dataset.x; if (tool.kind === 'animal') setTool('animal', tool.item); renderPalette(); return; }
  const hire = t.closest('[data-hire]');
  if (hire) {
    const k = hire.dataset.hire;
    if (spend(STAFF[k].hire, 'salary')) {
      const s = new Staff(k);
      G.staff.push(s);
      notify(`${STAFF[k].icon} ${s.name} 加入团队，担任${STAFF[k].name}`, '🤝', 'good');
      renderPalette();
    }
    return;
  }
  const fire = t.closest('[data-fire]');
  if (fire) {
    const s = G.staff.find((x) => x.id === +fire.dataset.fire);
    if (s) { s.dispose(); G.staff.splice(G.staff.indexOf(s), 1); notify(`${s.name} 离开了团队`, '👋'); renderPalette(); }
    return;
  }
  const loc = t.closest('[data-locate]');
  if (loc) {
    const s = G.staff.find((x) => x.id === +loc.dataset.locate);
    if (s) { select({ kind: 'staff', obj: s }); camRig.focus(s.x, s.z, 18); }
    return;
  }
  const it = t.closest('.item[data-key]');
  if (!it) return;
  const key = it.dataset.key;
  if (cat === 'terrain') setTool('terrain', +key);
  else if (cat === 'foliage') setTool('foliage', key);
  else if (cat === 'animal') {
    const lock = animalLocked(key);
    if (lock) { notify(`${SPECIES[key].name}：${lock}解锁`, '🔒', 'bad'); return; }
    setTool('animal', key);
  } else if (cat === 'afac' || cat === 'gfac') setTool('building', key);
  renderPalette();
}

// ---------- 检视面板 ----------
function select(p) {
  sel.cur = p;
  const el = $('#inspector');
  if (!p) { el.classList.add('hidden'); document.body.classList.remove('has-ins'); emit('selected', null); return; }
  el.classList.remove('hidden');
  document.body.classList.add('has-ins');
  renderInspector();
  emit('selected', p);
}
export function selectEntity(p) { select(p); }

function barRow(label, v, tipText) {
  const c = v >= 0.7 ? 'good' : v >= 0.4 ? 'warn' : 'bad';
  return `<div class="rowb"><span>${label}</span><div class="bar ${c}"><i style="width:${Math.round(v * 100)}%"></i></div><span class="val">${Math.round(v * 100)}%</span></div>${tipText ? `<div class="tipline">${esc(tipText)}</div>` : ''}`;
}
function wClass(w) { return w >= 70 ? 'good' : w >= 40 ? 'warn' : 'bad'; }
function wText(w) { return w >= 85 ? '非常快乐' : w >= 70 ? '快乐' : w >= 50 ? '还行' : w >= 30 ? '不开心' : '非常痛苦'; }

function renderInspector() {
  const p = sel.cur;
  if (!p) return;
  const el = $('#inspector');
  const scroll = el.scrollTop;
  const focus = document.activeElement;
  if (focus && focus.matches && focus.matches('.name-input') && el.contains(focus)) return;
  let h = '';
  if (p.kind === 'animal') h = insAnimal(p.obj);
  else if (p.kind === 'habitat') h = insHabitat(p.obj);
  else if (p.kind === 'guest') h = insGuest(p.obj);
  else if (p.kind === 'staff') h = insStaff(p.obj);
  else if (p.kind === 'building') h = insBuilding(p.obj);
  else if (p.kind === 'foliage') h = insFoliage(p.obj);
  if (h == null) { select(null); return; }
  el.innerHTML = h;
  el.scrollTop = scroll;
}

function head(img, title, sub, emo) {
  return `<div class="ins-head">${img ? `<img src="${img}">` : `<div class="emo">${emo || '•'}</div>`}<div style="min-width:0;flex:1">${title}<div class="sub">${sub}</div></div><button class="x" data-act="close">×</button></div>`;
}

function releaseValue(a) { return Math.round((a.bornHere ? 15 + a.sp.cc * 0.6 : 3 + a.sp.cc * 0.2) * (a.isBaby() ? 0.6 : 1)); }
function sellValue(a) { return Math.round(a.sp.price * (a.isBaby() ? 0.3 : 0.5)); }

function insAnimal(a) {
  if (!G.animals.includes(a)) return null;
  const sp = a.sp;
  const hab = a.habitat();
  const w = a.welfare;
  const e = a.eval;
  const stateTxt = { move: '走动中', idle: '四处张望', eat: '进食', drink: '喝水', sleep: '睡觉', rest: '休息', play: '玩耍', graze: '觅食', swimIdle: '游泳' }[a.state] || a.state;
  let fac = '';
  if (e) {
    for (const k of ['space', 'terrain', 'water', 'foliage', 'shelter', 'social', 'enrich', 'hygiene']) fac += barRow(FACTOR_LABEL[k], e.f[k], e.tips[k]);
    if (e.tips.fear) fac += `<div class="issue"><span class="dot bad"></span>${esc(e.tips.fear)}</div>`;
  }
  const n = a.needs;
  return head(THUMBS['a:' + a.species], `<div class="t">${esc(a.name)} <span style="color:var(--text-3);font-weight:500">${a.sex === 'M' ? '♂' : '♀'}</span></div>`, `${sp.name} · ${a.stage()} · ${Math.floor(a.age)} 天${a.pregnant ? ' · 怀孕中 🤰' : ''}`) +
    `<div class="big"><div><div class="num">${Math.round(w)}%</div><div class="lbl">福利</div></div><div class="grow"><div class="bar ${wClass(w)}"><i style="width:${w}%"></i></div><div class="lbl" style="margin-top:6px"><span class="dot ${wClass(w)}"></span>${wText(w)} · ${stateTxt}</div></div></div>
    <div class="sec">需求</div>${barRow('饱食', n.food / 100, !e ? '' : e.tips.food)}${barRow('饮水', n.water / 100)}${barRow('精力', n.energy / 100)}${barRow('乐趣', n.fun / 100)}
    <div class="sec">栖息地「${esc(hab ? hab.name : '-')}」评估</div>${fac}
    <div class="btns"><button class="btn btn-sm" data-act="follow">📷 跟随</button><button class="btn btn-sm" data-act="move">🚚 移动</button><button class="btn btn-sm" data-act="release" title="放归野外获得保育点数">🌿 放归 +${releaseValue(a)}</button><button class="btn btn-sm" data-act="sell">💰 出售 ${money(sellValue(a))}</button></div>
    <p class="pal-hint" style="margin-top:12px;line-height:1.6">${esc(sp.desc)}</p>`;
}

function insHabitat(h) {
  if (!G.habitats.includes(h)) return null;
  const st = h.stats || computeStats(h);
  const tc = st.counts;
  const comp = TERRAINS.map((t) => ({ t, n: tc[t.key] })).filter((x) => x.n);
  const compBar = comp.map((x) => `<i style="width:${(x.n / st.tiles) * 100}%;background:${x.t.color}"></i>`).join('');
  const legend = comp.map((x) => `<span><b style="background:${x.t.color}"></b>${x.t.name} ${Math.round((x.n / st.tiles) * 100)}%</span>`).join('');
  const fol = Object.entries(st.fol).map(([b, n]) => `<span>${BIOMES[b]} ${n}</span>`).join('') || '<span>暂无植物</span>';
  const issues = [];
  if (!h.gate) issues.push(['bad', '没有连接道路：游客无法观赏，饲养员无法进入']);
  else if (pathField(ENTRANCE[0])[idx(h.gate.oi, h.gate.oj)] === INF) issues.push(['bad', '大门外的道路没有连通到入口']);
  if (st.animals.length) {
    if (!st.feeder.length) issues.push(['bad', '缺少食槽']);
    else if (st.feeder.some((b) => b.level < 25)) issues.push(['warn', '食槽快空了']);
    if (!st.water && !st.trough.length) issues.push(['bad', '没有水源（水域或饮水槽）']);
    if (!st.shelter.length) issues.push(['warn', '缺少动物小屋']);
    if (h.poops.length > 6) issues.push(['warn', '粪便较多，需要饲养员清理']);
    if (!G.staff.some((s) => s.role === 'keeper')) issues.push(['bad', '没有饲养员照料']);
  }
  const animals = st.animals.map((a) => `<div class="arow" data-sel-animal="${a.id}"><img src="${THUMBS['a:' + a.species]}"><span>${esc(a.name)} ${a.sex === 'M' ? '♂' : '♀'}</span><span style="color:var(--text-3)">${a.sp.name}${a.isBaby() ? ' · 幼崽' : ''}</span><span class="w"><span class="dot ${wClass(a.welfare)}"></span>${Math.round(a.welfare)}%</span></div>`).join('');
  const feeders = [...st.feeder, ...st.trough].map((b) => barRow(BUILDINGS[b.type].name, b.level / 100)).join('');
  return head(null, `<input class="name-input" value="${esc(h.name)}" maxlength="16">`, `${h.i1 - h.i0 + 1}×${h.j1 - h.j0 + 1} · ${st.tiles} 格 · ${st.animals.length} 只动物`, '🚧') +
    `<div class="big"><div><div class="num">${st.animals.length ? Math.round(h.avgWelfare) + '%' : '—'}</div><div class="lbl">平均福利</div></div><div class="grow"><div class="lbl">水域 ${Math.round((st.water / st.tiles) * 100)}% · 庇护所 ${st.shelter.length} · 丰容 ${st.toy.length + st.log.length}</div><div class="lbl" style="margin-top:4px">粪便 ${h.poops.length} · 大门 ${h.gate ? '已连接' : '未连接'}</div></div></div>
    <div class="sec">地形组成</div><div class="comp">${compBar}</div><div class="legend">${legend}</div>
    <div class="sec">植被</div><div class="legend">${fol}</div>
    ${feeders ? `<div class="sec">补给</div>${feeders}` : ''}
    ${issues.length ? `<div class="sec">需要注意</div>${issues.map(([c, t]) => `<div class="issue"><span class="dot ${c}"></span>${t}</div>`).join('')}` : ''}
    <div class="sec">动物</div><div class="alist">${animals || '<div class="pal-hint">还没有动物，打开「动物」面板领养吧</div>'}</div>
    <div class="btns"><button class="btn btn-sm" data-act="adopt">🦁 领养动物</button><button class="btn btn-sm btn-danger" data-act="delhab">拆除栖息地</button></div>`;
}

function insGuest(g) {
  if (!G.guests.includes(g)) return null;
  const n = g.needs;
  const th = g.thoughts.map((t) => `<div class="thought"><span>${t.emoji || '💭'}</span><span>${esc(t.text)}</span></div>`).join('') || '<div class="pal-hint">还没有什么想法</div>';
  return head(null, `<div class="t">${esc(g.name)}</div>`, `${g.kid ? '小朋友' : '游客'} · 已游玩 ${g.timeIn.toFixed(1)} 小时 · 参观 ${g.visited.size} 个栖息地`, g.kid ? '🧒' : '🧑') +
    `<div class="big"><div><div class="num">${Math.round(g.happy)}%</div><div class="lbl">快乐度</div></div><div class="grow"><div class="bar ${wClass(g.happy)}"><i style="width:${g.happy}%"></i></div><div class="lbl" style="margin-top:6px">钱包 ${money(g.money)}${g.boughtGift ? ' · 买了纪念品' : ''}</div></div></div>
    <div class="sec">需求</div>${barRow('饱腹', 1 - n.hunger / 100)}${barRow('解渴', 1 - n.thirst / 100)}${barRow('如厕', 1 - n.toilet / 100)}${barRow('体力', n.energy / 100)}
    <div class="sec">想法</div>${th}
    <div class="btns"><button class="btn btn-sm" data-act="follow">📷 跟随</button></div>`;
}

function insStaff(s) {
  if (!G.staff.includes(s)) return null;
  const d = STAFF[s.role];
  return head(null, `<div class="t">${esc(s.name)}</div>`, `${d.name} · 工资 $${d.salary}/天`, d.icon) +
    `<div class="kv"><span class="k">当前任务</span><span class="v">${esc(s.task)}</span></div><p class="pal-hint" style="margin-top:10px">${d.desc}</p>
    <div class="btns"><button class="btn btn-sm" data-act="follow">📷 跟随</button><button class="btn btn-sm btn-danger" data-act="fire">解雇</button></div>`;
}

function insBuilding(b) {
  if (!G.buildings.has(b.id)) return null;
  const d = BUILDINGS[b.type];
  let body = '';
  if (d.sells && d.itemPrice) {
    body += `<div class="kv"><span class="k">累计收入</span><span class="v">${money(b.revenue)}</span></div><div class="kv"><span class="k">服务人次</span><span class="v">${b.served}</span></div>
      <div class="kv"><span class="k">售价（建议 $${d.itemPrice}）</span><span class="v price-ctl"><button class="btn btn-sm" data-act="pminus">−</button><b>$${b.itemPrice}</b><button class="btn btn-sm" data-act="pplus">＋</button></span></div>`;
  } else if (d.sells) body += `<div class="kv"><span class="k">服务人次</span><span class="v">${b.served}</span></div>`;
  if (b.type === 'feeder' || b.type === 'trough') body += barRow('存量', b.level / 100) + `<div class="btns"><button class="btn btn-sm" data-act="refill">立即补充 $40</button></div>`;
  body += `<div class="kv"><span class="k">维护费</span><span class="v">$${d.upkeep}/天</span></div>`;
  if (d.place === 'path' && b.access == null) body += `<div class="issue"><span class="dot bad"></span>没有连接道路</div>`;
  return head(THUMBS['b:' + b.type], `<div class="t">${d.name}</div>`, d.desc) + body + `<div class="btns"><button class="btn btn-sm btn-danger" data-act="delb">拆除（返还 ${money(d.price * 0.5)}）</button></div>`;
}

function insFoliage(f) {
  if (!G.foliage.includes(f)) return null;
  const d = FOLIAGE[f.type];
  const h = habById(f.hab);
  return head(THUMBS['f:' + f.type], `<div class="t">${d.name}</div>`, `${BIOMES[d.biome]}${h ? ' · 位于「' + esc(h.name) + '」' : ''}`) + `<div class="btns"><button class="btn btn-sm btn-danger" data-act="delf">移除</button></div>`;
}

function onInspector(e) {
  const p = sel.cur;
  if (!p) return;
  const sa = e.target.closest('[data-sel-animal]');
  if (sa) {
    const a = G.animals.find((x) => x.id === +sa.dataset.selAnimal);
    if (a) { select({ kind: 'animal', obj: a }); camRig.focus(a.x, a.z, 14); }
    return;
  }
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  const o = p.obj;
  if (act === 'close') { select(null); return; }
  if (act === 'follow') { camRig.follow = () => (p.kind === 'animal' ? (G.animals.includes(o) ? o : null) : p.kind === 'guest' ? (G.guests.includes(o) ? o : null) : o); camRig.goal.dist = Math.min(camRig.goal.dist, 14); return; }
  if (act === 'move') { tool.moving = o; setTool('move'); tool.moving = o; notify(`点击目标栖息地，把 ${o.name} 搬过去（Esc 取消）`, '🚚'); return; }
  if (act === 'release' || act === 'sell') {
    const v = act === 'release' ? releaseValue(o) : sellValue(o);
    if (!confirm(act === 'release' ? `把 ${o.name} 放归野外？将获得 ${v} 保育点数。` : `出售 ${o.name}？将获得 ${money(v)}。`)) return;
    if (act === 'release') { G.cc += v; G.stats.released++; } else { earn(v, 'other'); G.stats.sold++; }
    o.dispose();
    G.animals.splice(G.animals.indexOf(o), 1);
    const h = o.habitat();
    if (h) computeStats(h);
    notify(act === 'release' ? `${o.name} 回到了大自然 🌿 +${v}` : `${o.name} 去了新的动物园`, act === 'release' ? '🌍' : '💰', 'good');
    select(null);
    return;
  }
  if (act === 'adopt') { openCat('animal'); return; }
  if (act === 'delhab') {
    if (!confirm(`确定拆除「${o.name}」吗？`)) return;
    if (removeHabitat(o)) select(null);
    return;
  }
  if (act === 'fire') { o.dispose(); G.staff.splice(G.staff.indexOf(o), 1); select(null); return; }
  if (act === 'pminus') { o.itemPrice = Math.max(0, o.itemPrice - 1); renderInspector(); return; }
  if (act === 'pplus') { o.itemPrice = Math.min(99, o.itemPrice + 1); renderInspector(); return; }
  if (act === 'refill') { if (spend(40, 'upkeep')) { o.level = 100; updateLevel(o); renderInspector(); } return; }
  if (act === 'delb') { removeBuilding(o, 0.5); select(null); return; }
  if (act === 'delf') { removeFoliage(o); refund(Math.floor(FOLIAGE[o.type].price * 0.5)); const h = habById(o.hab); if (h) computeStats(h); select(null); }
}

// ---------- 弹层 ----------
function openModal(html) { $('#mcard').innerHTML = html; $('#modal').classList.remove('hidden'); }
export function closeModal() { $('#modal').classList.add('hidden'); }

function openManage() {
  const render = () => {
    const rp = G.ratingParts || { species: 0, avgW: 0, sat: 60, clean: 1, fac: 0 };
    const f = G.fin;
    const hist = [...G.finHistory].reverse().slice(0, 8);
    const rows = hist.map((d) => `<tr><td>第 ${d.day} 天</td><td>${d.guests}</td><td class="pos">${money(d.entry)}</td><td class="pos">${money(d.shop + d.other)}</td><td class="negc">${money(d.salary + d.upkeep)}</td><td class="negc">${money(d.build + d.animals)}</td><td class="${d.inc - d.exp >= 0 ? 'pos' : 'negc'}">${money(d.inc - d.exp)}</td></tr>`).join('');
    const today = `<tr><td>今天</td><td>${G.guestsToday || 0}</td><td class="pos">${money(f.entry)}</td><td class="pos">${money(f.shop + f.other)}</td><td class="negc">${money(f.salary + f.upkeep)}</td><td class="negc">${money(f.build + f.animals)}</td><td class="${f.entry + f.shop + f.other - f.salary - f.upkeep - f.build - f.animals >= 0 ? 'pos' : 'negc'}">${money(f.entry + f.shop + f.other - f.salary - f.upkeep - f.build - f.animals)}</td></tr>`;
    const staffCost = G.staff.reduce((s, x) => s + STAFF[x.role].salary, 0);
    openModal(`<div class="mhead"><div><h2>动物园管理</h2><p>${esc(G.zooName)} · 第 ${G.day} 天</p></div><button class="btn btn-sm" data-close>完成</button></div>
      <h3>门票价格</h3>
      <div class="slider-row"><input type="range" min="0" max="80" value="${G.entryFee}" id="feeR"><span class="v" id="feeV">$${G.entryFee}</span></div>
      <p id="feeHint">合理票价约 $${Math.round(10 + G.rating * 7 + rp.species * 1.5)}，过高会让游客减少并抱怨。当前客流约 ${spawnRate().toFixed(1)} 人/小时，容量上限 ${maxGuests()} 人。</p>
      <h3>评级构成 · ${G.rating.toFixed(1)} 星</h3>
      <div class="grid2">
        <div class="tile"><div class="k">物种数量（${rp.species}/8）</div><div class="bar"><i style="width:${Math.min(100, (rp.species / 8) * 100)}%"></i></div></div>
        <div class="tile"><div class="k">动物福利（${Math.round(rp.avgW)}%）</div><div class="bar"><i style="width:${rp.avgW}%"></i></div></div>
        <div class="tile"><div class="k">游客满意度（${Math.round(rp.sat)}%）</div><div class="bar"><i style="width:${rp.sat}%"></i></div></div>
        <div class="tile"><div class="k">设施齐全度（${Math.round(rp.fac * 100)}%）</div><div class="bar"><i style="width:${rp.fac * 100}%"></i></div></div>
        <div class="tile"><div class="k">园区清洁（${Math.round(rp.clean * 100)}%）</div><div class="bar"><i style="width:${rp.clean * 100}%"></i></div></div>
        <div class="tile"><div class="k">每日固定开支</div><div class="v">${money(staffCost + [...G.buildings.values()].reduce((s, b) => s + (BUILDINGS[b.type].upkeep || 0), 0) + G.animals.length * 15 + G.habitats.length * 10)}</div></div>
      </div>
      <h3>财务</h3>
      <table class="fin"><tr><th></th><th>游客</th><th>门票</th><th>商店/其他</th><th>工资维护</th><th>建设/动物</th><th>净收入</th></tr>${today}${rows}</table>
      <h3>统计</h3>
      <div class="grid2"><div class="tile"><div class="k">累计游客</div><div class="v">${G.guestsTotal}</div></div><div class="tile"><div class="k">动物 / 物种</div><div class="v">${G.animals.length} / ${rp.species}</div></div><div class="tile"><div class="k">出生宝宝</div><div class="v">${G.stats.births}</div></div><div class="tile"><div class="k">放归野外</div><div class="v">${G.stats.released}</div></div></div>
      <h3>动物园名称</h3><input class="name-input" style="font-size:15px;background:var(--bg);padding:6px 10px" id="zooNameI" value="${esc(G.zooName)}" maxlength="12">`);
    const r = $('#feeR');
    r.oninput = () => { G.entryFee = +r.value; $('#feeV').textContent = '$' + G.entryFee; };
    $('#zooNameI').onchange = (e) => { G.zooName = e.target.value.slice(0, 12) || G.zooName; };
    $('[data-close]').onclick = closeModal;
  };
  render();
}

function openHelp() {
  openModal(`<div class="mhead"><div><h2>玩法指南</h2><p>打造动物们的乐园，让游客流连忘返。</p></div><button class="btn btn-sm" data-close>知道了</button></div>
    <h3>基本流程</h3>
    <ol class="help-list">
      <li>用 <b>道路</b> 从入口向园内延伸，游客只能沿道路行走。</li>
      <li>用 <b>栖息地</b> 拖出围栏区域，让一边紧贴道路以自动生成大门。</li>
      <li>用 <b>地形</b> 和 <b>植物</b> 还原动物的家乡：狮子喜欢稀树草原，企鹅需要雪地和水，熊猫离不开竹林。</li>
      <li>放置 <b>食槽、饮水槽、小屋、玩具</b>，再从 <b>动物</b> 面板领养动物。群居动物要成群饲养！</li>
      <li>雇佣 <b>饲养员</b> 补充食物、清理粪便；雇佣 <b>清洁工</b> 清扫垃圾。</li>
      <li>在道路旁建造 <b>餐饮、洗手间、长椅、垃圾桶</b>，照顾游客需求。</li>
      <li>点击动物查看福利评估——每一项都会告诉你还缺什么。</li>
    </ol>
    <h3>进阶</h3>
    <ol class="help-list">
      <li>同一栖息地中有成年雌雄个体且福利 ≥ 65% 时会繁殖，宝宝能带来 <b>保育点数 🌿</b>。</li>
      <li>保育点数用于领养珍稀动物，也可通过放归野外、科普展牌、高福利动物获得。</li>
      <li>评级越高，客流越大，并解锁更多物种（1★ 企鹅/河马/老虎，2★ 长颈鹿/北极熊，3★ 大象/熊猫）。</li>
      <li>不要把食肉动物和食草动物关在一起！</li>
      <li>入夜后游客会离园，动物们会回到小屋睡觉。路灯会在夜晚亮起。</li>
    </ol>
    <h3>操作</h3>
    <ol class="help-list">
      <li><kbd>W A S D</kbd>/方向键 平移，<kbd>Q</kbd><kbd>E</kbd> 旋转，滚轮缩放，右键拖拽转动视角，中键拖拽平移。</li>
      <li><kbd>空格</kbd> 暂停，<kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> 调速，<kbd>Esc</kbd> 取消工具，<kbd>[</kbd><kbd>]</kbd> 调整地形笔刷，<kbd>R</kbd> 旋转动物设施。</li>
    </ol>`);
  $('[data-close]').onclick = closeModal;
}
