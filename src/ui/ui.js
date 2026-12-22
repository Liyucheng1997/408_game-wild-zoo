// HUD、任务、工具坞、检视面板、图鉴、相册、管理与设置
import * as THREE from 'three';
import { G, on, emit, notify, spend, earn, refund, seasonOf } from '../game/state.js';
import { SPECIES, FOLIAGE, BUILDINGS, STAFF, BIOMES, PRICES, TRAITS, GENES, GENE_KEYS, SEASONS, WEATHERS, ILLS, SHOTS, FACTS } from '../data/defs.js';
import { TERRAINS, grid, idx, pathField, INF, tileX, tileZ } from '../core/grid.js';
import { ENTRANCE } from '../entities/guest.js';
import { tool, setTool, animalLocked, pick } from '../game/tools.js';
import { THUMBS } from './thumbs.js';
import { computeStats, FACTOR_LABEL, removeBuilding, updateLevel, habById, removeHabitat, removeFoliage, buildingsOf, setFenceStyle } from '../game/zoo.js';
import { Staff } from '../entities/staff.js';
import { STATE_TEXT } from '../entities/animal.js';
import { save, saveAlbum } from '../game/save.js';
import { maxGuests, spawnRate, fairPrice } from '../game/sim.js';
import { cur, CH } from '../game/story.js';
import { diagnose } from '../game/vet.js';
import { P, enterWalk, exitWalk, enterPhoto, exitPhoto } from '../game/player.js';
import { cam as PC, FILTERS, shoot, grade } from '../game/photo.js';
import { advance, skipScene } from '../game/scene.js';
import { W, setQuality, QUALITY } from '../world/world.js';
import { svg } from './icons.js';
import { sfx, setVol, VOL, initAudio } from '../audio/audio.js';
import { clamp } from '../core/geom.js';

const $ = (s) => document.querySelector(s), $$ = (s) => document.querySelectorAll(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const money = (v) => (v < 0 ? '-$' : '$') + Math.abs(Math.round(v)).toLocaleString();
const meter = (v, c = '') => `<div class="lg-meter ${c}"><i style="width:${clamp(v * 100, 0, 100)}%"></i></div>`;
export const sel = { cur: null };
let rig = null, cat = 'select', fil = 'all';

const CATS = [['select', 'select', '选择'], 0, ['path', 'path', '道路'], ['habitat', 'fence', '栖息地'], ['terrain', 'terrain', '地形'], ['foliage', 'tree', '植物'], 0, ['animal', 'paw', '动物'], ['afac', 'bowl', '动物设施'], ['gfac', 'shop', '游客设施'], ['staff', 'staff', '员工'], 0, ['demolish', 'trash', '拆除']];

export function initUI(camRig) {
  rig = camRig;
  $$('[data-i]').forEach((e) => { e.innerHTML = svg(e.dataset.i, e.closest('.round') ? 26 : 20); });
  $('#toolbar').innerHTML = CATS.map((c) => (c ? `<button class="tb" data-cat="${c[0]}" title="${c[2]}">${svg(c[1], 22)}<span>${c[2]}</span></button>` : '<div class="sep"></div>')).join('');
  $('#toolbar').onclick = (e) => { const b = e.target.closest('[data-cat]'); if (b) { sfx('click'); openCat(b.dataset.cat === cat && cat !== 'select' ? 'select' : b.dataset.cat); } };
  $$('#speed button').forEach((b, i) => { b.innerHTML = svg(['pause', 'play', 'ff', 'fff'][i], 15); });
  $('#speed').onclick = (e) => { const b = e.target.closest('[data-s]'); if (b) { sfx('click'); setSpeed(+b.dataset.s); } };
  document.addEventListener('click', (e) => { const b = e.target.closest('[data-open]'); if (b) { sfx('open'); ({ manage: openManage, dex: openDex, album: openAlbum, settings: openSettings })[b.dataset.open](); } });
  $('#bMode').onclick = toggleMode; $('#bCam').onclick = () => { sfx('click'); enterPhoto(); }; $('#bExitPh').onclick = exitPhoto; $('#bShut').onclick = snap; $('#dlg').onclick = (e) => { if (!e.target.closest('.opt')) advance(); }; $('#bSkip').onclick = () => { sfx('click'); skipScene(); };
  $('#filters').innerHTML = FILTERS.map((f, i) => `<button data-f="${i}" class="${i ? '' : 'on'}">${f.n}</button>`).join(''); $('#filters').onclick = (e) => { const b = e.target.closest('[data-f]'); if (!b) return; PC.filter = +b.dataset.f; $$('#filters button').forEach((q, i) => q.classList.toggle('on', i === PC.filter)); sfx('click'); };
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || !G.started) return; const c = e.code;
    if (G.mode === 'scene') { if (c === 'Space' || c === 'Enter') { e.preventDefault(); advance(); } return; }
    if (!$('#modal').classList.contains('hidden')) { if (c === 'Escape' && !$('#modal').dataset.lock) closeModal(); return; }
    if (c === 'Tab') { e.preventDefault(); toggleMode(); return; }
    if (G.mode === 'photo') { if (c === 'Space') { e.preventDefault(); snap(); } if (c === 'KeyC' || c === 'Escape') exitPhoto(); return; }
    if (c === 'KeyC') { enterPhoto(); return; } if (c === 'KeyB') openDex();
    if (c === 'Space') { e.preventDefault(); setSpeed(G.speed === 0 ? G.lastSpeed || 1 : 0); } if (c === 'Digit1') setSpeed(1); if (c === 'Digit2') setSpeed(2); if (c === 'Digit3') setSpeed(4);
    if (c === 'Escape' && G.mode === 'build') openCat('select');
  });
  $('#modal').onclick = (e) => { if (e.target.id === 'modal' && !$('#modal').dataset.lock) closeModal(); };
  $('#palette').onclick = onPalette; $('#inspector').addEventListener('click', onInspector);
  $('#inspector').addEventListener('change', (e) => { if (e.target.matches('.name-in') && sel.cur) { const v = e.target.value.trim().slice(0, 12); if (v) sel.cur.obj.name = v; } });
  $('#quest').onclick = (e) => { if (e.target.closest('[data-fold]')) { G.fold = !G.fold; quest(); } if (e.target.closest('[data-act]')) { sfx('click'); cur()?.action?.()?.fn(); } };
  $('#prompt').onclick = (e) => { const b = e.target.closest('[data-p]'); if (b) P.extra[+b.dataset.p]?.fn(); };
  on('toast', toast); on('select', select); on('tool', () => { if (cat !== 'select') palette(); sync(); }); on('goal', quest); on('unlock', () => cat === 'animal' && palette()); on('loaded', () => { select(null); quest(); });
  on('mode', modeUI); on('toBuild', () => { if (P.active) toggleMode(); }); on('diagnose', (a) => diagnose(a)); on('built', () => palette());
  setInterval(top, 250); let down = false; for (const id of ['#inspector', '#palette', '#quest']) $(id).addEventListener('pointerdown', () => { down = true; }); window.addEventListener('pointerup', () => setTimeout(() => { down = false; }, 70));
  setInterval(() => { if (down || G.mode === 'scene') return; if (sel.cur) inspect(); quest(); if (cat === 'staff') palette(); }, 700);
  initStick(); top(); quest(); sync(); modeUI();
}
export function setSpeed(s) { if (s > 0) G.lastSpeed = s; G.speed = s; top(); }
const sync = () => $$('.tb').forEach((b) => b.classList.toggle('on', b.dataset.cat === cat));
export function openCat(k) { cat = k; if (['path', 'habitat', 'demolish'].includes(k)) setTool(k); else if (k === 'terrain') setTool('terrain', tool.kind === 'terrain' ? tool.item : 1); else setTool('select'); sync(); palette(); }

function modeUI() {
  document.body.classList.toggle('walk', G.mode === 'walk'); document.body.classList.toggle('photo', G.mode === 'photo'); const w = P.active; $('#bMode i').innerHTML = svg(w ? 'home' : 'walk', 24); $('#bMode span').textContent = w ? '俯视建造' : '走进园子'; rig.enabled = G.mode === 'build';
  if (G.mode !== 'build') { openCat('select'); select(null); }
}
export function toggleMode() {
  if (G.mode === 'scene') return; sfx('click'); if (G.mode === 'photo') exitPhoto();
  if (P.active) { const x = P.x, z = P.z; exitWalk(); rig.snap(x, z, 26, 0.75, P.yaw); } else { const t = rig.target; P.yaw = rig.yaw; enterWalk(t.x, t.z); }
}
function snap() { const p = shoot(); if (!p) return; const e = $('#phGrade'); if (p.sp) { e.textContent = grade(p.score); toast({ msg: `${p.name} · ${p.tags.join(' · ')}，${p.score} 分`, icon: 'camera', kind: 'good' }); } }

// ---------- 顶部 ----------
const stars = (r) => [1, 2, 3, 4, 5].map((i) => `<span class="${r >= i - 0.3 ? '' : 'off'}">${svg('star', 15, 1)}</span>`).join('');
let wk = '';
function top() {
  if (!G.started) return; const m = $('#sMoney'); m.textContent = money(G.money); m.classList.toggle('neg', G.money < 0); $('#sCC').textContent = Math.floor(G.cc); $('#sGuests').textContent = G.guests.filter((g) => g.state !== 'enter').length; const s = stars(G.rating); if ($('#sRating').dataset.v !== G.rating.toFixed(1)) { $('#sRating').innerHTML = s; $('#sRating').dataset.v = G.rating.toFixed(1); }
  const h = Math.floor(G.hour), mi = Math.floor((G.hour - h) * 6) * 10; $('#clock').textContent = `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`; $('#date').textContent = `第 ${G.day} 天 · ${SEASONS[seasonOf()].name} · ${WEATHERS[G.weather].name}`;
  const k = { sunny: W.night > 0.5 ? 'moon' : 'sun', cloudy: 'cloud', rain: 'rain', storm: 'storm', snow: 'snow', fog: 'fog' }[G.weather]; if (k !== wk) { wk = k; $('#wIcon').innerHTML = svg(k, 22); }
  const bs = [...$$('#speed button')], a = bs.find((b) => +b.dataset.s === G.speed) || bs[1], t = $('#speed .thumb'); bs.forEach((b) => b.classList.toggle('on', b === a)); t.style.left = a.offsetLeft + 'px'; t.style.width = a.offsetWidth + 'px';
}
let qh = '';
function quest() {
  const s = cur(), el = $('#quest'); let h;
  if (!s) h = `<div class="ch"><span>尾声</span></div><h4>园子还在长大</h4>${G.fold ? '' : '<p>故事告一段落，动物们的日子还长。继续建设、拍照、集齐图鉴，或者只是散散步。</p>'}`;
  else { const act = s.action?.(); h = `<div class="ch"><span>第${'〇一二三四五六'[s.ch]}章 · ${CH[s.ch]}</span><button data-fold>${G.fold ? '展开' : '收起'}</button></div><h4>${s.t}</h4>${G.fold ? '' : `<p>${s.d}</p>`}${s.goals.map((g) => { const [a, b] = g.g(), ok = a >= b; return `<div class="goal ${ok ? 'ok' : ''}"><span class="ck">${ok ? svg('check', 10, 3) : ''}</span><span>${g.t}</span><span class="v">${b === 1 ? '' : `${Math.min(a, b)}${g.u || ''} / ${b}${g.u || ''}`}</span>${b > 1 && !ok ? meter(a / b) : ''}</div>`; }).join('')}${act ? `<button class="lg-pill primary act" data-act>${act.t}</button>` : ''}`; }
  if (h !== qh) { qh = h; el.innerHTML = h; }
}
function toast({ msg, icon, kind, focus }) {
  const t = document.createElement('button'); t.className = `toast lg-card ${kind || ''}`; t.style.position = 'relative'; t.innerHTML = `${svg(icon, 19)}<span>${esc(msg)}</span>`; if (focus) t.onclick = () => { if (P.active) toggleMode(); if (focus.kind === 'animal' && !focus.gone) select({ kind: 'animal', obj: focus }); rig.focus(focus.x, focus.z, 14); };
  if (kind === 'bad') sfx('bad'); const b = $('#toasts'); b.prepend(t); while (b.children.length > 4) b.lastChild.remove(); setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, 5200);
}

// ---------- 物品面板 ----------
const item = (o) => `<button class="item ${o.on ? 'on' : ''} ${o.lock ? 'lock' : ''}" data-key="${o.key}" title="${esc(o.title || '')}">${o.img ? `<img src="${o.img}" draggable="false" alt="">` : `<div class="sw" style="background:${o.sw}"></div>`}<b>${o.name}</b>${o.price ? `<span>${o.price}</span>` : ''}${o.tag ? `<em>${o.tag}</em>` : ''}${o.lock ? `<div class="lk">${svg('lock', 12, 2)}${o.lock}</div>` : ''}</button>`;
function palette() {
  const p = $('#palette'); document.body.classList.toggle('has-pal', cat !== 'select' && G.mode === 'build'); if (cat === 'select' || G.mode !== 'build') { p.classList.add('hidden'); return; } p.classList.remove('hidden'); let t = '', d = '', x = '', b = '';
  if (cat === 'path') { t = '道路'; d = '按住左键拖出 L 形道路，游客沿路行走'; b = item({ key: 'path', sw: 'repeating-linear-gradient(90deg,#d6c9ae 0 18px,#a99c82 18px 20px)', name: '石板路', price: `$${PRICES.path} / 格`, on: 1 }); }
  if (cat === 'habitat') { t = '栖息地'; d = '拖出矩形围场，紧贴道路的一边会自动开门'; b = [['wood', '原木围栏', '#a37c55'], ['stone', '石砌矮墙', '#a59c8c'], ['glass', '玻璃幕墙', 'linear-gradient(160deg,#cfe9ee,#7fb0bb)']].map(([k, n, s]) => item({ key: k, sw: s, name: n, price: `$${PRICES.fenceEdge} / 段`, on: tool.fence === k })).join(''); }
  if (cat === 'terrain') { t = '地形'; d = '给动物合适的地面，水域会下沉成池塘'; x = `<div class="lg-seg">${[1, 2, 3, 4].map((n) => `<button class="${tool.brush === n ? 'on' : ''}" style="${tool.brush === n ? 'background:var(--accent)' : ''}" data-b="${n}">${n}×${n}</button>`).join('')}</div>`; b = TERRAINS.map((q, i) => item({ key: i, sw: q.color, name: q.name, price: `$${q.price} / 格`, on: tool.kind === 'terrain' && tool.item === i })).join(''); }
  if (cat === 'foliage') { t = '植物与岩石'; d = '动物喜欢来自家乡的植物，可按住拖动连续种植'; x = ['all', 'savanna', 'wetland', 'tundra', 'forest', 'outback', 'any', 'deco'].map((k) => `<button class="chip ${fil === k ? 'on' : ''}" data-fil="${k}">${k === 'all' ? '全部' : BIOMES[k]}</button>`).join(''); b = Object.entries(FOLIAGE).filter(([, f]) => fil === 'all' || f.biome === fil).map(([k, f]) => item({ key: k, img: THUMBS['f:' + k], name: f.name, price: '$' + f.price, tag: BIOMES[f.biome], on: tool.kind === 'foliage' && tool.item === k })).join(''); }
  if (cat === 'animal') { t = '领养动物'; d = '选好物种和性别，点击栖息地放入。极少数个体会带来罕见毛色'; x = `<div class="lg-seg">${[['F', '雌'], ['M', '雄']].map(([k, n]) => `<button class="${tool.sex === k ? 'on' : ''}" style="${tool.sex === k ? 'background:var(--accent)' : ''}" data-x="${k}">${n}</button>`).join('')}</div>`; b = Object.entries(SPECIES).sort((a, c) => a[1].star - c[1].star || a[1].price - c[1].price).map(([k, s]) => item({ key: k, img: THUMBS['a:' + k], name: s.name, price: `$${s.price.toLocaleString()}${s.cc ? ` · ${s.cc} 点` : ''}`, tag: `${BIOMES[s.biome]} · ${s.group[0]}–${s.group[1]} 只`, on: tool.kind === 'animal' && tool.item === k, lock: animalLocked(k) ? `${s.star} 星` : null, title: `${s.desc}\n${s.region}，约需 ${s.space} 格起${s.waterNeed ? `，水域 ${Math.round(s.waterNeed * 100)}%` : ''}` })).join(''); }
  if (cat === 'afac' || cat === 'gfac') { const A = cat === 'afac'; t = A ? '动物设施' : '游客设施'; d = A ? '放在栖息地内，R 键旋转' : '放在道路旁，会自动朝向道路'; b = Object.entries(BUILDINGS).filter(([, q]) => (A ? q.cat === 'animal' : q.cat !== 'animal' && q.cat !== 'story')).map(([k, q]) => item({ key: k, img: THUMBS['b:' + k], name: q.name, price: '$' + q.price.toLocaleString(), tag: q.upkeep ? `每天 $${q.upkeep}` : '无维护费', on: tool.kind === 'building' && tool.item === k, title: q.desc })).join(''); }
  if (cat === 'staff') { t = '员工'; d = '他们会自己找活干'; b = Object.entries(STAFF).map(([k, s]) => { const lock = s.need && !buildingsOf(s.need).length; return `<button class="item wide ${lock ? 'lock' : ''}" data-hire="${k}">${svg({ keeper: 'bowl', janitor: 'broom', vet: 'vet', guide: 'mic' }[k], 24)}<b>${s.name} · ${G.staff.filter((q) => q.role === k).length} 人</b><span>招聘 $${s.hire}，日薪 $${s.salary}</span><em>${lock ? '需要先建造动物诊所' : s.desc}</em></button>`; }).join(''); }
  if (cat === 'demolish') { t = '拆除'; d = '点击建筑、植物或围栏拆除，返还一半费用；在道路上拖动可框选拆路'; }
  const sx = p.querySelector('.items')?.scrollLeft || 0; p.innerHTML = `<div class="ph"><h3>${t}<small>${d}</small></h3><div class="tools">${x}</div></div>${b ? `<div class="items">${b}</div>` : ''}${cat === 'staff' && G.staff.length ? `<div class="slist">${G.staff.map((s) => `<div class="srow"><b>${esc(s.name)}</b><span>${STAFF[s.role].name} · ${esc(s.task)}</span><button class="lg-pill" data-loc="${s.id}">查看</button><button class="lg-pill danger" data-fire="${s.id}">解雇</button></div>`).join('')}</div>` : ''}`; const it = p.querySelector('.items'); if (it) it.scrollLeft = sx;
}
function onPalette(e) {
  const q = (s) => e.target.closest(s); let b;
  if ((b = q('[data-b]'))) { tool.brush = +b.dataset.b; return palette(); } if ((b = q('[data-fil]'))) { fil = b.dataset.fil; sfx('click'); return palette(); } if ((b = q('[data-x]'))) { tool.sex = b.dataset.x; if (tool.kind === 'animal') setTool('animal', tool.item); return palette(); }
  if ((b = q('[data-hire]'))) { const k = b.dataset.hire, s = STAFF[k]; if (s.need && !buildingsOf(s.need).length) return notify('需要先建造动物诊所', 'lock', 'bad'); if (spend(s.hire, 'salary')) { const n = new Staff(k); G.staff.push(n); sfx('good'); notify(`${n.name} 加入团队，担任${s.name}`, 'staff', 'good'); palette(); } return; }
  if ((b = q('[data-fire]'))) { const s = G.staff.find((x) => x.id === +b.dataset.fire); if (s) { s.dispose(); G.staff.splice(G.staff.indexOf(s), 1); palette(); } return; } if ((b = q('[data-loc]'))) { const s = G.staff.find((x) => x.id === +b.dataset.loc); if (s) { select({ kind: 'staff', obj: s }); rig.focus(s.x, s.z, 12); } return; }
  const it = q('.item[data-key]'); if (!it) return; const k = it.dataset.key; sfx('click');
  if (cat === 'habitat') { tool.fence = k; setTool('habitat'); } else if (cat === 'terrain') setTool('terrain', +k); else if (cat === 'foliage') setTool('foliage', k); else if (cat === 'animal') { const l = animalLocked(k); if (l) return notify(`${SPECIES[k].name}${l}`, 'lock', 'bad'); setTool('animal', k); } else if (cat === 'afac' || cat === 'gfac') setTool('building', k); palette();
}

// ---------- 检视面板 ----------
function select(p) { if (p?.kind === 'npc') { if (p.obj.talk) { P.yaw = rig.yaw; enterWalk(p.obj.x + 1.6, p.obj.z + 1.2); setTimeout(() => p.obj.talk?.(p.obj), 300); } return; } sel.cur = p; const el = $('#inspector'); document.body.classList.toggle('has-ins', !!p); if (!p) { el.classList.add('hidden'); emit('selected', null); return; } if (el.classList.contains('hidden')) sfx('open'); el.classList.remove('hidden'); inspect(); emit('selected', p); }
const row = (l, v, tip) => `<div class="rw"><span>${l}</span>${meter(v, v >= 0.7 ? 'good' : v >= 0.4 ? 'warn' : 'bad')}<span>${Math.round(v * 100)}</span></div>${tip ? `<div class="tip">${esc(tip)}</div>` : ''}`;
const wc = (w) => (w >= 70 ? '' : w >= 40 ? 'warn' : 'bad'), wt = (w) => (w >= 85 ? '非常快乐' : w >= 70 ? '快乐' : w >= 50 ? '还行' : w >= 30 ? '不开心' : '很难过');
const head = (im, t, s) => `<div class="ih">${im.startsWith('data') ? `<img src="${im}" alt="">` : `<div class="av">${svg(im, 28)}</div>`}<div style="min-width:0;flex:1">${t}<small>${s}</small></div><button class="x" data-act="close">${svg('close', 14, 2.2)}</button></div>`;
function inspect() { const p = sel.cur; if (!p) return; const el = $('#inspector'), f = document.activeElement; if (f?.matches?.('.name-in') && el.contains(f)) return; const h = { animal: insA, habitat: insH, guest: insG, staff: insS, building: insB, foliage: insF }[p.kind]?.(p.obj); if (h == null) return select(null); if (el._h === h) return; el._h = h; const s = el.scrollTop; el.innerHTML = h; el.scrollTop = s; }
const relV = (a) => Math.round((a.bornHere ? 15 + a.sp.cc * 0.6 : 3 + a.sp.cc * 0.2) * (a.isBaby() ? 0.6 : 1) * (a.morph ? 1.6 : 1)), selV = (a) => Math.round(a.sp.price * (a.isBaby() ? 0.3 : 0.5) * (a.morph ? 2.2 : 1));
function insA(a) {
  if (!G.animals.includes(a)) return null; const s = a.sp, h = a.habitat(), e = a.eval, n = a.needs, w = a.welfare; const gk = GENE_KEYS.filter((k) => (a.genes?.[k] || []).some(Boolean)), lab = buildingsOf('clinic').length;
  let fac = ''; if (e) for (const k of ['space', 'terrain', 'water', 'foliage', 'shelter', 'social', 'enrich', 'hygiene']) fac += row(FACTOR_LABEL[k], e.f[k], e.tips[k]);
  return head(THUMBS['a:' + a.species], `<input class="name-in" value="${esc(a.name)}" maxlength="8" ${a.story ? 'readonly' : ''}>`, `${s.name} · ${a.sex === 'M' ? '雄' : '雌'} · ${a.story === 'aman' ? '41 岁' : a.story === 'ateng' ? '40 岁' : a.stage()}${a.pregnant ? ' · 怀孕中' : ''}`) + `<div class="bigv"><div><div class="n">${Math.round(w)}</div><small>福利</small></div><div><small><span class="dot ${wc(w)}"></span>&nbsp;${wt(w)}，${STATE_TEXT[a.state] || ''}</small><div class="rw" style="grid-template-columns:30px 1fr 26px;margin-bottom:0"><span>羁绊</span>${meter(a.bond / 100, 'love')}<span>${Math.floor(a.bond)}</span></div></div></div>
    <div class="tags"><span class="lg-chip accent" title="${TRAITS[a.trait]?.desc || ''}">${TRAITS[a.trait]?.name || ''}</span>${a.morph ? `<span class="lg-chip accent">${GENES[a.morph].name}个体</span>` : ''}${lab ? gk.filter((k) => k !== a.morph).map((k) => `<span class="lg-chip" title="隐性基因，父母双方都携带时宝宝才可能显现">携带${GENES[k].name}基因</span>`).join('') : ''}${a.sick ? '<span class="lg-chip bad">生病了</span>' : ''}${a.bornHere ? '<span class="lg-chip good">园内出生</span>' : ''}</div>
    ${a.sick ? `<div class="btns"><button class="lg-pill primary" data-act="cure" style="flex:1">${svg('vet', 16)}亲自诊治 $60</button></div>` : ''}<div class="sec">需求</div>${row('饱食', n.food / 100, e?.tips.food)}${row('饮水', n.water / 100)}${row('精力', n.energy / 100)}${row('乐趣', n.fun / 100)}<div class="sec">${h ? `对「${esc(h.name)}」的感受` : '还没有家'}</div>${h ? fac : ''}${e?.tips.fear ? `<div class="iss"><span class="dot bad"></span>${esc(e.tips.fear)}</div>` : ''}
    <div class="btns"><button class="lg-pill" data-act="visit">${svg('walk', 15)}去看它</button><button class="lg-pill" data-act="follow">跟随</button><button class="lg-pill" data-act="move">搬家</button>${a.story ? '' : `<button class="lg-pill" data-act="release">放归 +${relV(a)} 点</button><button class="lg-pill" data-act="sell">转让 ${money(selV(a))}</button>`}</div><p style="font-size:12.5px;color:var(--text-2);line-height:1.7;margin:14px 0 0">${a.story === 'aman' ? '野趣动物园的第一头大象。记性很好，胃口也很好。喜欢把东西戴在别人头上。' : a.story === 'xueli' ? '暴雨夜被送来的小雪豹。箱子上写着“货物 17”，现在叫雪粒。' : esc(s.desc)}</p>`;
}
function insH(h) {
  if (!G.habitats.includes(h)) return null; const st = h.stats || computeStats(h), cp = TERRAINS.map((t) => [t, st.counts[t.key]]).filter((q) => q[1]), iss = []; if (!h.gate) iss.push(['bad', '没有连接道路，游客和饲养员进不来']); else if (pathField(ENTRANCE[0])[idx(h.gate.oi, h.gate.oj)] === INF) iss.push(['bad', '门外的道路没有连通到入口']);
  if (st.animals.length) { if (!st.feeder.length) iss.push(['bad', '缺少食槽']); else if (st.feeder.some((b) => b.level < 25)) iss.push(['warn', '食槽快空了']); if (!st.water && !st.trough.length) iss.push(['bad', '没有水源']); if (!st.shelter.length) iss.push(['warn', '缺少动物小屋']); if (h.poops.length > 6) iss.push(['warn', '粪便较多，需要清理']); if (!G.staff.some((s) => s.role === 'keeper')) iss.push(['bad', '没有饲养员照料']); }
  return head('fence', `<input class="name-in" value="${esc(h.name)}" maxlength="12">`, `${h.i1 - h.i0 + 1}×${h.j1 - h.j0 + 1}，${st.animals.length} 只动物`) + `<div class="bigv"><div><div class="n">${st.animals.length ? Math.round(h.avgWelfare) : '–'}</div><small>平均福利</small></div><small>水域 ${Math.round(st.water / st.tiles * 100)}%，小屋 ${st.shelter.length}<br>丰容设施 ${st.toy.length + st.log.length + st.mud.length + st.slide.length}，粪便 ${h.poops.length}</small></div>${iss.length ? `<div class="sec">需要注意</div>${iss.map(([c, t]) => `<div class="iss"><span class="dot ${c}"></span>${t}</div>`).join('')}` : ''}<div class="sec">地形</div><div class="comp">${cp.map(([t, n]) => `<i style="width:${n / st.tiles * 100}%;background:${t.color}"></i>`).join('')}</div><div class="leg">${cp.map(([t, n]) => `<span><b style="background:${t.color}"></b>${t.name} ${Math.round(n / st.tiles * 100)}%</span>`).join('')}</div>${[...st.feeder, ...st.trough].length ? `<div class="sec">补给</div>${[...st.feeder, ...st.trough].map((b) => row(BUILDINGS[b.type].name, b.level / 100)).join('')}` : ''}<div class="sec">住户</div><div class="al">${st.animals.map((a) => `<button class="ar" data-a="${a.id}"><img src="${THUMBS['a:' + a.species]}" alt=""><span>${esc(a.name)}</span><em>${a.sp.name}${a.isBaby() ? ' · 幼崽' : ''}</em><span class="w"><span class="dot ${wc(a.welfare)}"></span>${Math.round(a.welfare)}</span></button>`).join('') || '<small style="color:var(--text-2)">空空的，等着新朋友搬进来</small>'}</div><div class="sec">围栏</div><div class="tools">${[['wood', '原木'], ['stone', '石墙'], ['glass', '玻璃']].map(([k, n]) => `<button class="chip ${h.style === k ? 'on' : ''}" data-fs="${k}">${n}</button>`).join('')}</div><div class="btns"><button class="lg-pill primary" data-act="adopt">领养动物</button><button class="lg-pill danger" data-act="delhab">拆除</button></div>`;
}
function insG(g) { if (!G.guests.includes(g)) return null; const n = g.needs; return head('people', `<div class="t">${esc(g.name)}</div>`, `${g.kid ? '小朋友' : '游客'}，看过 ${g.visited.size} 个栖息地`) + `<div class="bigv"><div><div class="n">${Math.round(g.happy)}</div><small>快乐度</small></div><small>已游玩 ${g.timeIn.toFixed(1)} 小时<br>钱包 ${money(g.money)}</small></div><div class="sec">状态</div>${row('饱腹', 1 - n.hunger / 100)}${row('解渴', 1 - n.thirst / 100)}${row('如厕', 1 - n.toilet / 100)}${row('体力', n.energy / 100)}<div class="sec">心里话</div>${g.thoughts.map((t) => `<div class="th">${svg(t.emoji || 'smile', 16)}<span>${esc(t.text)}</span></div>`).join('') || '<small style="color:var(--text-2)">正在东张西望</small>'}<div class="btns"><button class="lg-pill" data-act="follow">跟随</button></div>`; }
function insS(s) { if (!G.staff.includes(s)) return null; const d = STAFF[s.role]; return head('staff', `<div class="t">${esc(s.name)}</div>`, `${d.name}，日薪 $${d.salary}`) + `<div class="kv"><span>正在</span><b>${esc(s.task)}</b></div><p style="font-size:12.5px;color:var(--text-2)">${d.desc}</p><div class="btns"><button class="lg-pill" data-act="follow">跟随</button><button class="lg-pill danger" data-act="fire">解雇</button></div>`; }
function insB(b) { if (!G.buildings.has(b.id)) return null; const d = BUILDINGS[b.type]; let x = ''; if (d.sells) { if (d.itemPrice) x += `<div class="kv"><span>累计收入</span><b>${money(b.revenue)}</b></div><div class="kv"><span>售价（建议 $${d.itemPrice}）</span><span style="display:flex;gap:9px;align-items:center;color:var(--text)"><button class="lg-pill icon" data-act="pm">${svg('minus', 14)}</button><b>$${b.itemPrice}</b><button class="lg-pill icon" data-act="pp">${svg('plus', 14)}</button></span></div>`; x += `<div class="kv"><span>服务人次</span><b>${b.served}</b></div>`; } if (b.levelMesh) x += `${row('存量', b.level / 100)}<div class="btns"><button class="lg-pill" data-act="refill">立即补充 $40</button></div>`; if (d.upkeep) x += `<div class="kv"><span>维护费</span><b>$${d.upkeep} / 天</b></div>`; if (d.place === 'path' && b.access == null) x += '<div class="iss"><span class="dot bad"></span>没有连接道路</div>'; return head(THUMBS['b:' + b.type], `<div class="t">${d.name}</div>`, d.desc) + x + (b.type === 'statue' ? '' : `<div class="btns"><button class="lg-pill danger" data-act="delb">${b.type === 'ruin' ? '清理' : `拆除，返还 ${money(d.price * 0.5)}`}</button></div>`); }
function insF(f) { if (!G.foliage.includes(f)) return null; const d = FOLIAGE[f.type]; return head(THUMBS['f:' + f.type], `<div class="t">${d.name}</div>`, BIOMES[d.biome]) + '<div class="btns"><button class="lg-pill danger" data-act="delf">移除</button></div>'; }
async function onInspector(e) {
  const p = sel.cur; if (!p) return; const o = p.obj, q = (s) => e.target.closest(s); let b;
  if ((b = q('[data-a]'))) { const a = G.animals.find((x) => x.id === +b.dataset.a); if (a) { select({ kind: 'animal', obj: a }); rig.focus(a.x, a.z, 11); } return; } if ((b = q('[data-fs]'))) { if (o.style !== b.dataset.fs && spend(200, 'build')) { setFenceStyle(o, b.dataset.fs); sfx('build'); inspect(); } return; }
  if (!(b = q('[data-act]'))) return; const k = b.dataset.act; sfx('click');
  if (k === 'close') return select(null); if (k === 'cure') return void diagnose(o); if (k === 'visit') { select(null); P.yaw = rig.yaw; const h = o.habitat(); const g = h?.gate; enterWalk(g ? tileX(g.oi) : o.x + 2, g ? tileZ(g.oj) : o.z); return; }
  if (k === 'follow') { rig.follow = () => (o.gone || (p.kind === 'guest' && !G.guests.includes(o)) ? null : o); rig.goal.dist = Math.min(rig.goal.dist, 9); rig.goal.pitch = Math.min(rig.goal.pitch, 0.35); return; } if (k === 'move') { tool.moving = o; setTool('move'); tool.moving = o; notify(`点击目标栖息地，把 ${o.name} 搬过去`, 'truck'); return; }
  if (k === 'release' || k === 'sell') { const v = k === 'release' ? relV(o) : selV(o); if (!(await ask(k === 'release' ? `送 ${o.name} 回到野外？` : `把 ${o.name} 转让给其他动物园？`, k === 'release' ? `获得 ${v} 保育点数。它不会再回来。` : `获得 ${money(v)}。`, k === 'release' ? '放归' : '转让'))) return; if (k === 'release') { G.cc += v; G.stats.released++; } else { earn(v, 'other'); G.stats.sold++; } const h = o.habitat(); o.dispose(); G.animals.splice(G.animals.indexOf(o), 1); if (h) computeStats(h); notify(k === 'release' ? `${o.name} 回到了野外，+${v} 保育点数` : `${o.name} 去了新的家`, k === 'release' ? 'globe' : 'truck', 'good'); return select(null); }
  if (k === 'adopt') return openCat('animal'); if (k === 'delhab') { if (await ask(`拆除「${o.name}」？`, '内部设施会一起拆掉，返还一半费用。', '拆除')) { if (removeHabitat(o)) select(null); } return; } if (k === 'fire') { o.dispose(); G.staff.splice(G.staff.indexOf(o), 1); return select(null); }
  if (k === 'pm' || k === 'pp') { o.itemPrice = clamp(o.itemPrice + (k === 'pp' ? 1 : -1), 0, 99); return inspect(); } if (k === 'refill') { if (spend(40, 'upkeep')) { o.level = 100; updateLevel(o); inspect(); } return; } if (k === 'delb') { const r = o.type === 'ruin'; removeBuilding(o, 0.5); sfx('build'); if (r) emit('ruin', o); return select(null); } if (k === 'delf') { removeFoliage(o); refund(Math.floor(FOLIAGE[o.type].price * 0.5)); const h = habById(o.hab); if (h) computeStats(h); select(null); }
}

// ---------- 弹层 ----------
function modal(html, wide) { const c = $('#mcard'); c.className = 'lg-card hi mcard' + (wide ? ' w' : ''); c.innerHTML = html; c.onclick = null; c.scrollTop = 0; $('#modal').classList.remove('hidden'); $$('#mcard [data-close]').forEach((b) => { b.onclick = () => { sfx('click'); closeModal(); }; }); }
export function closeModal() { $('#modal').classList.add('hidden'); if (closeModal.cb) { const f = closeModal.cb; closeModal.cb = null; f(false); } }
const mh = (t, s = '') => `<div class="mh"><h2>${t} <small>${s}</small></h2><button class="lg-pill" data-close>关闭</button></div>`;
export function ask(t, d, ok = '确定') { return new Promise((r) => { modal(`<h2 style="margin:0 0 4px;font-size:20px">${esc(t)}</h2><p>${esc(d)}</p><div class="btns" style="justify-content:flex-end"><button class="lg-pill" data-close>取消</button><button class="lg-pill primary" data-ok>${ok}</button></div>`); $('#mcard').style.width = '420px'; const done = (v) => { $('#mcard').style.width = ''; r(v); }; closeModal.cb = done; $('#mcard [data-ok]').onclick = () => { closeModal.cb = null; closeModal(); done(true); }; }); }
function openManage() {
  const r = G.ratingParts || { species: 0, avgW: 0, sat: 60, clean: 1, fac: 0 }, f = G.fin, L = (d, n, g) => { const o = d.entry + d.shop + d.other - d.salary - d.upkeep - d.build - d.animals; return `<tr><td>${n}</td><td>${g}</td><td class="pos">${money(d.entry)}</td><td class="pos">${money(d.shop + d.other)}</td><td class="neg">${money(d.salary + d.upkeep)}</td><td class="neg">${money(d.build + d.animals)}</td><td class="${o >= 0 ? 'pos' : 'neg'}">${money(o)}</td></tr>`; }, T = (n, v, k) => `<div class="tile">${n}<b>${v}</b>${meter(k)}</div>`;
  modal(`${mh(esc(G.zooName), `第 ${G.day} 天`)}<div class="sl"><span>门票</span><input type="range" min="0" max="80" value="${G.entryFee}" id="fee"><span id="feeV">$${G.entryFee}</span></div><p>合理票价约 $${Math.round(fairPrice())}。现在每小时大约来 ${spawnRate().toFixed(1)} 人，园区最多容纳 ${maxGuests()} 人。</p><h3>评级 ${G.rating.toFixed(1)} 星</h3><div class="g2">${T('物种', `${r.species} / 10`, r.species / 10)}${T('动物福利', Math.round(r.avgW), r.avgW / 100)}${T('游客满意度', Math.round(r.sat), r.sat / 100)}${T('设施齐全', Math.round(r.fac * 100) + '%', r.fac)}${T('园区清洁', Math.round(r.clean * 100) + '%', r.clean)}</div><h3>财务</h3><table class="fin"><tr><th></th><th>游客</th><th>门票</th><th>商店与奖励</th><th>工资维护</th><th>建设领养</th><th>净收入</th></tr>${L(f, '今天', G.guestsToday || 0)}${[...G.finHistory].reverse().slice(0, 6).map((d) => L(d, `第 ${d.day} 天`, d.guests)).join('')}</table><h3>园史</h3><div class="g2">${[['累计游客', G.guestsTotal], ['在园动物', G.animals.length], ['出生', G.stats.births], ['放归', G.stats.released], ['治愈', G.stats.cured], ['罕见毛色', G.stats.morphs]].map(([a, b]) => `<div class="tile">${a}<b>${b}</b></div>`).join('')}</div>`);
  $('#fee').oninput = (e) => { G.entryFee = +e.target.value; $('#feeV').textContent = '$' + G.entryFee; };
}
function openDex() {
  const K = Object.keys(SPECIES), got = K.filter((k) => G.dex[k]).length; const card = (k, n, r) => { const d = G.dex[k] || {}, on = !!G.dex[k]; return `<div class="dx ${on ? '' : 'un'}"><img src="${THUMBS['a:' + k]}" alt=""><b>${on ? n : '？？？'}</b><small>${on ? r : ''}</small><div class="bd">${Object.entries(SHOTS).map(([s, t]) => `<i class="${d[s] ? 'on' : ''}">${t}${d[s] > 1 ? ' ' + grade(d[s]) : ''}</i>`).join('')}</div><p>${on ? FACTS[k][0] : '举起相机，拍下它的第一张照片。'}${Object.keys(d).length >= 3 ? '<br>' + (FACTS[k][1] || '') : ''}</p></div>`; };
  modal(`${mh('图鉴', `${got} / ${K.length} 种`)}<div class="dex">${K.map((k) => card(k, SPECIES[k].name, SPECIES[k].region)).join('')}${G.story?.ch >= 5 || G.dex.moondeer ? card('moondeer', '月光鹿', '？') : ''}</div>`, 1);
}
function openAlbum() {
  modal(`${mh('相册', `${G.album.length} 张`)}${G.album.length ? `<div class="album">${[...G.album].map((p, i) => [p, i]).reverse().map(([p, i]) => `<div class="pic"><img src="${p.img}" alt=""><button data-rm="${i}" title="删除">${svg('close', 13, 2.4)}</button><div><span>${p.name ? `${esc(p.name)} · ${p.tags.join(' · ')}` : '风景'}<br>第 ${p.day} 天 ${String(Math.floor(p.hour)).padStart(2, '0')}:00</span><b>${p.sp ? grade(p.score) : ''}</b></div></div>`).join('')}</div>` : '<div class="empty">还没有照片。走进园子，按 C 举起相机。</div>'}`, 1);
  $('#mcard').onclick = (e) => { const b = e.target.closest('[data-rm]'); if (b) { G.album.splice(+b.dataset.rm, 1); saveAlbum(); openAlbum(); } };
}
export function openSettings() {
  const q = W.qName; modal(`${mh('设置')}<h3 style="margin-top:0">画质</h3><div class="tools">${[['ultra', '极致'], ['high', '高'], ['mid', '中'], ['low', '流畅']].map(([k, n]) => `<button class="chip ${q === k ? 'on' : ''}" data-q="${k}">${n}</button>`).join('')}</div><h3>声音</h3>${[['music', '音乐'], ['amb', '环境'], ['sfx', '音效']].map(([k, n]) => `<div class="sl"><span>${n}</span><input type="range" min="0" max="1" step="0.05" value="${VOL[k]}" data-v="${k}"><span>${Math.round(VOL[k] * 100)}</span></div>`).join('')}<h3>怎么玩</h3><ul class="help"><li><b>Tab</b> 在俯视建造和步行之间切换。步行时可以喂食、抚摸、清理、和人聊天。</li><li><b>C</b> 举起相机。面对镜头、距离合适、清晨或傍晚的光线，都会让照片得分更高。</li><li>点击任意动物，可以看到它对家的每一项感受，以及还缺什么。</li><li>每只动物有自己的<b>性格</b>与<b>羁绊</b>。羁绊高的动物会主动来找你。</li><li>毛色基因是隐性的。建了诊所就能看到携带者，让两只携带者繁殖，就有机会得到白化、墨色或金色宝宝。</li><li>不要让食肉动物和食草动物同住。</li><li>俯视：<b>WASD</b> 平移，<b>QE</b> 旋转，滚轮缩放，右键拖动转视角，<b>空格</b> 暂停，<b>1 2 3</b> 调速。</li></ul><div class="btns"><button class="lg-pill primary" data-sv>保存进度</button></div>`);
  $('#mcard').onclick = (e) => { const b = e.target.closest('[data-q]'); if (b) { setQuality(b.dataset.q); try { localStorage.setItem('wildzoo_q', b.dataset.q); } catch { /* 忽略 */ } openSettings(); } if (e.target.closest('[data-sv]')) { notify(save() ? '已保存' : '保存失败', 'save', 'good'); closeModal(); } }; $$('#mcard [data-v]').forEach((i) => { i.oninput = () => { initAudio(); setVol(i.dataset.v, +i.value); i.nextElementSibling.textContent = Math.round(i.value * 100); }; });
}

// ---------- 每帧：互动提示、指引箭头、相机取景 ----------
const v = new THREE.Vector3(); let ph = '';
export function updateHud() {
  const w = innerWidth, h = innerHeight;
  if (G.mode === 'walk') {
    const p = P.prompt, el = $('#prompt'); el.classList.toggle('show', !!p && P.act <= 0); if (p) { const a = p.animal, s = `<h5>${esc(p.title)}<small>${a ? `${a.sp.name}，${STATE_TEXT[a.state] || ''}` : ''}</small></h5>${a ? meter(a.bond / 100, 'love') : ''}<div class="as">${p.acts.map((q, i) => `<button class="lg-pill ${i ? '' : 'primary'}" data-p="${i}">${q.t} <kbd>${q.k}</kbd></button>`).join('')}</div>`; if (s !== ph) { ph = s; el.innerHTML = s; } }
  }
  const g = $('#guide'), t = G.guide; let show = false;
  if (t && (G.mode === 'walk' || G.mode === 'build')) { v.set(t.x, 1.6, t.z).project(W.camera); const off = v.z > 1 || Math.abs(v.x) > 0.92 || Math.abs(v.y) > 0.86; if (off) { let x = v.x, y = v.y; if (v.z > 1) { x = -x; y = -y; } const m = Math.max(Math.abs(x) / 0.9, Math.abs(y) / 0.72, 0.001); x /= m; y /= m; g.style.transform = `translate(${(x * 0.5 + 0.5) * w}px,${(-y * 0.5 + 0.5) * h}px)`; const i = g.firstChild; if (!i.innerHTML) i.innerHTML = svg('next', 20, 2.6); i.firstChild.style.transform = `rotate(${-Math.atan2(y, x)}rad)`; const c = P.active ? P : rig.target; g.lastChild.textContent = Math.round(Math.hypot(t.x - c.x, t.z - c.z)) + ' 米'; show = true; } } g.style.display = show ? 'block' : 'none';
  if (G.mode === 'photo') { const s = PC.subject, f = $('#focus'); f.style.opacity = s ? 1 : 0; if (s) { f.style.left = (s.x * 0.5 + 0.5) * w + 'px'; f.style.top = (-s.y * 0.5 + 0.5) * h + 'px'; } $('#phName').textContent = s ? s.a.name : '寻找动物'; $('#phState').textContent = s ? `${SPECIES[s.a.species]?.name || '？'}，${STATE_TEXT[s.a.state] || ''}` : '把镜头对准一只动物'; const e = $('#phGrade'); e.textContent = s ? grade(PC.score) : '–'; e.classList.toggle('g', PC.score >= 75); }
}
function initStick() { const s = $('#stick'), k = s.firstChild; let id = null; const mv = (e) => { const r = s.getBoundingClientRect(); let x = (e.clientX - r.left - 62) / 48, y = (e.clientY - r.top - 62) / 48; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } P.stick = { x, y }; P.autoRun = m > 0.95; k.style.transform = `translate(${x * 38}px,${y * 38}px)`; }; s.onpointerdown = (e) => { id = e.pointerId; s.setPointerCapture(id); mv(e); }; s.onpointermove = (e) => { if (e.pointerId === id) mv(e); }; s.onpointerup = s.onpointercancel = () => { id = null; P.stick = null; P.autoRun = false; k.style.transform = ''; }; }

// ---------- 片尾 ----------
on('credits', (A) => {
  const c = $('#credits'), pics = [...G.album].sort((a, b) => b.score - a.score).slice(0, 9); c.innerHTML = `<div class="roll"><h1>归　野</h1><p>${A ? '阿蔓在第十九天抵达南境保护区。<br>护林员的记录里写着：“上午九时，04 号母象阿藤离开象群，独自向北走了六公里。<br>中午，两头大象同时出现在水源地。阿藤的鼻子一直没有从她身上拿开。”' : '阿藤在园子里住了整整一个雨季。<br>离开那天，阿蔓把她送到大门口。没有人催她们。<br>第二年雨季，第三年雨季，阿藤都来了。'}</p><p>高启明撤回了收购案，在园子对面开了一家很小的面馆，招牌上画着一顶歪帽子。</p><p>林夏的诊所多了第二盏夜灯。雪粒长到了三十八公斤，依然咬坏所有体温计。</p><p>小满升入四年级，美术课代表。她的画展现在是园子的固定项目。</p><p>老周说他要退休。他已经说了六年。</p>${pics.length ? `<div class="pics">${pics.map((p) => `<img src="${p.img}" alt="">`).join('')}</div><p>以上照片由你拍摄</p>` : ''}<p style="font-size:21px;color:var(--text)">别让它们为我们活着。<br>把园子还给它们。</p><p>沈秋禾　1948 — 2026</p><h1 style="font-size:40px;margin-top:90px">野趣动物园</h1><p>谢谢你走完这段路。园子还会继续开门。</p></div><button class="lg-pill">回到园子</button>`; c.classList.add('show'); const end = () => { c.classList.remove('show'); c.innerHTML = ''; G.creditsDone?.(); }; c.querySelector('button').onclick = end; c.querySelector('.roll').addEventListener('animationend', end);
});
export { pick, grid };
