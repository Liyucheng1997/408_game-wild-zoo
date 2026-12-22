// 动物实体：需求、性格、羁绊、毛色基因、疾病、行为状态机
import * as THREE from 'three';
import { buildCreature, setLod, disposeCreature } from '../sculpt/creature.js';
import { animate } from '../sculpt/anim.js';
import { SPECS } from '../sculpt/species.js';
import { SPECIES, ANIMAL_NAMES, TRAIT_KEYS, GENES, GENE_KEYS, ILLS } from '../data/defs.js';
import { G, newId, notify, isNight, emit } from '../game/state.js';
import { W, heightAt } from '../world/world.js';
import { grid, idx, toI, toJ, tileX, tileZ, isWater, WATER_Y, N } from '../core/grid.js';
import { habById, habBounds, addPoop, computeStats, updateLevel } from '../game/zoo.js';
import { Emote, puff } from '../game/fx.js';
import { clamp, lerp } from '../core/geom.js';
import { cry } from '../audio/audio.js';

const SURF = WATER_Y + 0.16;
const SWIM = { penguin: 0.30, hippo: 1.02, tiger: 0.66, polarbear: 0.82, capybara: 0.42 };
const HEIGHT = {};
function heightOf(k) { if (!HEIGHT[k]) HEIGHT[k] = 0; return HEIGHT[k]; }
export const STATE_TEXT = { move: '走动中', idle: '四处张望', eat: '进食', drink: '喝水', sleep: '睡觉', rest: '趴着休息', sit: '坐着发呆', play: '玩耍', graze: '觅食', swimIdle: '泡水', call: '鸣叫', greet: '和你打招呼', display: '开屏', script: '……', bamboo: '啃竹子' };

export function rollGenes() { const g = {}; for (const k of GENE_KEYS) g[k] = [Math.random() < GENES[k].p ? 1 : 0, Math.random() < GENES[k].p ? 1 : 0]; return g; }
export function mixGenes(a, b) { const g = {}; for (const k of GENE_KEYS) g[k] = [(a?.[k] || [0, 0])[Math.random() < 0.5 ? 0 : 1], (b?.[k] || [0, 0])[Math.random() < 0.5 ? 0 : 1]]; return g; }
export function morphOf(g) { for (const k of ['gold', 'white', 'dark']) if (g?.[k]?.[0] && g[k][1]) return k; return null; }

export class Animal {
  constructor(o) {
    const sp = SPECIES[o.species];
    this.kind = 'animal';
    this.id = o.id ?? newId();
    this.species = o.species;
    this.sex = o.sex ?? (Math.random() < 0.5 ? 'M' : 'F');
    this.name = o.name ?? ANIMAL_NAMES[Math.floor(Math.random() * ANIMAL_NAMES.length)];
    this.age = o.age ?? sp.adult + Math.random() * 3;
    this.seed = o.seed ?? Math.floor(Math.random() * 1e6);
    this.hab = o.hab; this.x = o.x; this.z = o.z;
    this.heading = o.heading ?? Math.random() * Math.PI * 2;
    this.needs = o.needs ?? { food: 85, water: 85, energy: 85, fun: 75 };
    this.welfare = o.welfare ?? 60;
    this.eval = null;
    this.pregnant = o.pregnant ?? 0; this.sire = o.sire ?? null;
    this.bornHere = o.bornHere ?? false; this.mother = o.mother ?? null;
    this.trait = o.trait ?? TRAIT_KEYS[Math.floor(Math.random() * TRAIT_KEYS.length)];
    this.bond = o.bond ?? 0; this.bondDay = o.bondDay ?? 0;
    this.genes = o.genes ?? rollGenes(); this.morph = o.morph !== undefined ? o.morph : morphOf(this.genes);
    this.sick = o.sick ?? null; this.story = o.story ?? null; this.met = o.met ?? G.day;
    this.state = 'idle'; this.timer = Math.random() * 2; this.target = null; this.speed = 0; this.curSpeed = 0; this.swimBlend = 0; this.poopT = 2 + Math.random() * 4; this.lookGoal = 0; this.callT = 10 + Math.random() * 40;
    this.a = { speed: 0, pose: 'stand', swim: 0, look: 0, t: Math.random() * 100, happy: 0, baby: 0 };
    this.rig = buildCreature(this.species, this.seed, this.sex, this.morph);
    const root = this.rig.root;
    root.userData.entity = this;
    if (!HEIGHT[this.species]) HEIGHT[this.species] = this.rig.mesh.geometry.boundingBox.max.y * (SPECS[this.species].scale ?? 1);
    this.height = heightOf(this.species);
    this.emote = new Emote(root, this.height + 0.35);
    W.scene.add(root);
    this.applyScale(); this.place(0); this.animate(0.016);
  }
  get sp() { return SPECIES[this.species]; }
  isBaby() { return this.age < this.sp.adult; }
  stage() { const r = this.age / this.sp.adult; return r < 0.5 ? '幼崽' : r < 1 ? '少年' : this.age > this.sp.life * 0.8 ? '老年' : '成年'; }
  applyScale() {
    const r = clamp(this.age / this.sp.adult, 0, 1);
    this.scale = (0.40 + 0.60 * r) * (this.sex === 'M' ? 1.04 : 0.97);
    this.a.baby = 1 - r;
    this.rig.root.scale.setScalar(this.scale);
  }
  habitat() { return habById(this.hab); }
  addBond(v) {
    const k = this.trait === 'clingy' ? 1.6 : this.trait === 'shy' ? 0.75 : 1, b0 = this.bond;
    this.bond = clamp(this.bond + v * k, 0, 100);
    if (b0 < 50 && this.bond >= 50) { notify(`${this.name} 认得你的脚步声了，会主动走过来`, 'heart', 'good', this); emit('bond', this); }
    if (b0 < 100 && this.bond >= 100) { G.cc += 20; notify(`你和 ${this.name} 成了挚友，+20 保育点数`, 'heart', 'good', this); emit('bond', this); }
  }

  // ---------- 目标选择 ----------
  randomPoint(h, land = true, near = null, rad = 4) {
    const b = habBounds(h, 0.8);
    for (let t = 0; t < 18; t++) {
      let x, z;
      if (near) { x = near.x + (Math.random() * 2 - 1) * rad; z = near.z + (Math.random() * 2 - 1) * rad; } else { x = lerp(b.x0, b.x1, Math.random()); z = lerp(b.z0, b.z1, Math.random()); }
      x = clamp(x, b.x0, b.x1); z = clamp(z, b.z0, b.z1);
      const k = idx(toI(x), toJ(z));
      if (grid.occ[k] >= 0) continue;
      if (land && isWater(k)) continue;
      if (!this.sp.swim && !this.clearLine(this.x, this.z, x, z)) continue;
      return { x, z };
    }
    return null;
  }
  clearLine(x0, z0, x1, z1) {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.6);
    for (let i = 1; i <= n; i++) { const t = i / n; if (isWater(idx(toI(lerp(x0, x1, t)), toJ(lerp(z0, z1, t))))) return false; }
    return true;
  }
  moveTo(p, purpose, run = false) {
    if (!p) return false;
    this.target = p; this.purpose = purpose; this.state = 'move';
    this.speed = run ? this.sp.run * (this.sick ? 0.4 : 0.85) : this.sp.walk * (0.85 + Math.random() * 0.25) * (this.sick ? 0.6 : 1);
    this.stuck = 0; this.timer = 30;
    return true;
  }
  near(b, r = 1.1) { const a = Math.atan2(this.x - tileX(b.i), this.z - tileZ(b.j)) + (Math.random() - 0.5) * 1.6, q = r + Math.max(0, (SPECS[this.species].bones.head[2] * (SPECS[this.species].scale ?? 1) * this.scale) * 0.8); return { x: tileX(b.i) + Math.sin(a) * q, z: tileZ(b.j) + Math.cos(a) * q, b }; }
  setState(s, t) { this.state = s; this.timer = t; }

  think() {
    const h = this.habitat();
    if (!h) { this.setState('idle', 2); return; }
    const st = h.stats || computeStats(h), n = this.needs, sp = this.sp, night = isNight();
    if (n.energy < 20 || (night && n.energy < 98)) {
      if (st.shelter.length && Math.random() < 0.6 && this.species !== 'elephant' && this.species !== 'giraffe') { const s = st.shelter[Math.floor(Math.random() * st.shelter.length)]; if (this.moveTo({ x: tileX(s.i) + (Math.random() - 0.5) * 2.6, z: tileZ(s.j) + 1.5 + Math.random() }, 'sleep')) return; }
      this.startSleep(); return;
    }
    // 你在附近时，亲近的动物会走过来
    const P = G.player;
    if (P && P.active && this.bond >= 35 && Math.random() < (this.trait === 'clingy' ? 0.75 : 0.45)) { const d = Math.hypot(P.x - this.x, P.z - this.z); if (d < 16 && d > 2.2) { const b = habBounds(h, 0.8), p = { x: clamp(P.x, b.x0, b.x1), z: clamp(P.z, b.z0, b.z1) }; if (sp.swim || this.clearLine(this.x, this.z, p.x, p.z)) { this.moveTo(p, 'greet', d > 9 && !this.sick); return; } } }
    if (n.water < 45) {
      const spots = [];
      for (const t of st.trough) if (t.level > 5) spots.push(this.near(t, 0.75));
      for (const [x, z] of st.banks) spots.push({ x, z });
      if (spots.length) { spots.sort((p, q) => Math.hypot(p.x - this.x, p.z - this.z) - Math.hypot(q.x - this.x, q.z - this.z)); const p = spots[Math.floor(Math.random() * Math.min(3, spots.length))]; this.moveTo(p, 'drink'); return; }
      if (Math.random() < 0.4) this.emote.show('drop', 2.5);
    }
    if (n.food < 45) {
      const fs = st.feeder.filter((b) => b.level > 3);
      if (fs.length) { fs.sort((p, q) => Math.hypot(tileX(p.i) - this.x, tileZ(p.j) - this.z) - Math.hypot(tileX(q.i) - this.x, tileZ(q.j) - this.z)); this.moveTo(this.near(fs[0], 0.7), 'eat'); return; }
      if (Math.random() < 0.5) this.emote.show('food', 2.5);
    }
    if (this.sick) { if (Math.random() < 0.5) this.emote.show('cross', 2.5); this.setState(Math.random() < 0.6 ? 'rest' : 'idle', 6 + Math.random() * 8); return; }
    const r = Math.random();
    if (this.species === 'peacock' && this.sex === 'M' && !this.isBaby() && r < (this.trait === 'show' ? 0.4 : 0.2)) { this.setState('display', 7 + Math.random() * 6); return; }
    if (this.species === 'panda' && !night && r < 0.42) { this.setState('bamboo', 10 + Math.random() * 14); return; }
    if (this.callT <= 0 && r < 0.6) { this.callT = (this.trait === 'show' ? 25 : 60) + Math.random() * 60; this.setState('call', 2.6); cry(this.species, this.x, this.z, this.isBaby() ? 1.5 : 1); return; }
    const muds = st.mud || [];
    if (muds.length && ['elephant', 'rhino', 'hippo'].includes(this.species) && r < 0.25) { const t = muds[Math.floor(Math.random() * muds.length)]; this.moveTo({ x: tileX(t.i), z: tileZ(t.j), b: t }, 'mud'); return; }
    if (sp.swim && st.waterTiles.length && r < (this.species === 'hippo' ? 0.5 : 0.24) && this.species !== 'flamingo') { const w = st.waterTiles[Math.floor(Math.random() * st.waterTiles.length)]; this.moveTo({ x: tileX(w % N) + (Math.random() - 0.5), z: tileZ((w / N) | 0) + (Math.random() - 0.5) }, 'swim'); return; }
    if (this.species === 'flamingo' && st.banks.length && r < 0.3) { const [x, z] = st.banks[Math.floor(Math.random() * st.banks.length)]; this.moveTo({ x, z }, 'graze'); return; }
    const toys = [...st.toy, ...st.log, ...(st.slide || [])];
    if (n.fun < 50 && toys.length) { const t = toys[Math.floor(Math.random() * toys.length)]; this.moveTo(this.near(t, t.type === 'toy' ? 0.5 : 0.9), 'play'); return; }
    if (this.isBaby() && this.mother) { const m = G.animals.find((a) => a.id === this.mother && a.hab === this.hab); if (m && this.moveTo(this.randomPoint(h, !sp.swim, m, 1.8), 'wander', Math.random() < 0.35)) return; }
    if (this.trait === 'curious' && r < 0.3 && h.view.length) { const v = h.view[Math.floor(Math.random() * h.view.length)], b = habBounds(h, 0.8), p = { x: clamp(tileX(v % N), b.x0, b.x1), z: clamp(tileZ((v / N) | 0), b.z0, b.z1) }; if (!isWater(idx(toI(p.x), toJ(p.z))) && (sp.swim || this.clearLine(this.x, this.z, p.x, p.z)) && this.moveTo(p, 'peek')) return; }
    if (r < 0.46) {
      let near = null;
      if (sp.group[0] > 1 && Math.random() < 0.6) { const m = st.animals.filter((a) => a !== this && a.species === this.species); if (m.length) near = m[Math.floor(Math.random() * m.length)]; }
      if (this.moveTo(this.randomPoint(h, true, near, 3.5), 'wander')) return;
    } else if (r < (this.trait === 'show' ? 0.64 : 0.55) && this.welfare > 60 && n.energy > 45) { if (this.moveTo(this.randomPoint(h, true), 'wander', true)) { if (Math.random() < 0.4) this.emote.show('heart', 2); return; } } else if (r < (this.trait === 'lazy' ? 0.86 : 0.68) && this.species !== 'flamingo') { const S = SPECS[this.species].anim.sit; this.setState(S && Math.random() < 0.45 ? 'sit' : 'rest', 8 + Math.random() * 12); return; } else if (r < 0.88 && sp.diet === 'herb') { this.setState('graze', 5 + Math.random() * 8); return; }
    this.setState('idle', 2 + Math.random() * 5); this.lookGoal = (Math.random() - 0.5) * 1.8; this.oneleg = this.species === 'flamingo' && Math.random() < 0.65;
    if (this.welfare < 35 && Math.random() < 0.5) this.emote.show('sad', 2.5);
  }
  startSleep() { this.setState('sleep', 8); }
  arrive() {
    const p = this.purpose, b = this.target?.b;
    this.speed = 0;
    if (b) this.faceTo = { x: tileX(b.i), z: tileZ(b.j) };
    if (p === 'sleep') return this.startSleep();
    if (p === 'drink') { if (b) { b.level = Math.max(0, b.level - 6); updateLevel(b); } return this.setState('drink', 4); }
    if (p === 'eat') { if (b) { b.level = Math.max(0, b.level - 9 * (this.trait === 'glutton' ? 1.4 : 1)); updateLevel(b); } return this.setState('eat', 6); }
    if (p === 'play') { if (b) b.playT = 3; return this.setState('play', 4); }
    if (p === 'mud') { this.needs.fun = 100; this.mud = 1; return this.setState('rest', 9); }
    if (p === 'swim') return this.setState('swimIdle', 6 + Math.random() * 9);
    if (p === 'graze') return this.setState('graze', 5 + Math.random() * 6);
    if (p === 'greet') { this.faceTo = { x: G.player.x, z: G.player.z }; if (Math.random() < 0.6) this.emote.show('heart', 2); return this.setState('greet', 5); }
    if (p === 'peek') { this.lookGoal = (Math.random() - 0.5); return this.setState('idle', 4 + Math.random() * 4); }
    if (p === 'script') { this.onArrive?.(); return this.setState('script', 9999); }
    this.setState('idle', 1 + Math.random() * 4);
  }

  // ---------- 每帧 ----------
  update(dt, gh) {
    const n = this.needs;
    n.food = Math.max(0, n.food - gh * 4.5 * (this.trait === 'glutton' ? 1.3 : 1)); n.water = Math.max(0, n.water - gh * 6); n.fun = Math.max(0, n.fun - gh * 4);
    n.energy = clamp(n.energy + (this.state === 'sleep' ? gh * 13 : this.state === 'rest' || this.state === 'sit' ? gh * 4 : -gh * 4.2), 0, 100);
    this.timer -= dt; this.callT -= dt;
    if (this.mud > 0) this.mud = Math.max(0, this.mud - gh * 0.12);
    switch (this.state) {
      case 'script': break;
      case 'move': this.step(dt); break;
      case 'sleep': if (this.timer <= 0) { this.timer = 5; if (Math.random() < 0.35) this.emote.show('zzz', 2.5); if (n.energy >= 99 && !isNight()) this.think(); } break;
      case 'eat': if (this.timer <= 0) { n.food = 100; this.think(); } break;
      case 'drink': if (this.timer <= 0) { n.water = 100; this.think(); } break;
      case 'play': if (this.timer <= 0) { n.fun = 100; if (Math.random() < 0.6) this.emote.show('smile', 2); this.think(); } break;
      case 'bamboo': if (this.timer <= 0) { n.food = Math.min(100, n.food + 20); this.think(); } break;
      case 'graze': if (this.timer <= 0) { n.food = Math.min(100, n.food + 4); this.think(); } break;
      case 'greet': if (G.player) this.faceTo = { x: G.player.x, z: G.player.z }; if (this.timer <= 0) this.think(); break;
      default: if (this.timer <= 0) this.think();
    }
    if (this.state !== 'move') this.curSpeed = lerp(this.curSpeed, 0, Math.min(1, dt * 6));
    this.poopT -= gh;
    if (this.poopT <= 0) { this.poopT = 3 + Math.random() * 5; const h = this.habitat(); if (h && !isWater(idx(toI(this.x), toJ(this.z)))) addPoop(h, this.x - Math.sin(this.heading) * 0.8 * this.scale, this.z - Math.cos(this.heading) * 0.8 * this.scale); }
    this.place(dt); this.animate(dt);
  }

  step(dt) {
    const t = this.target, dx = t.x - this.x, dz = t.z - this.z, d = Math.hypot(dx, dz);
    if (d < 0.35) { this.arrive(); return; }
    const want = Math.atan2(dx, dz), diff = Math.atan2(Math.sin(want - this.heading), Math.cos(want - this.heading));
    const run = this.speed > this.sp.walk * 1.5, turn = (run ? 2.6 : 2.1) * dt * (d < 2 ? 1.6 : 1);
    this.heading += clamp(diff, -turn, turn);
    this.turn = lerp(this.turn || 0, clamp(diff, -1, 1), Math.min(1, dt * 4));
    const v = this.speed * Math.max(d < 1.5 ? 0 : 0.12, Math.cos(diff)) * (d < 1.4 ? 0.45 + d / 2.6 : 1) * (this.swimBlend > 0.5 ? 0.6 : 1);
    this.curSpeed = lerp(this.curSpeed, v, Math.min(1, dt * 3.5));
    const nx = this.x + Math.sin(this.heading) * this.curSpeed * dt, nz = this.z + Math.cos(this.heading) * this.curSpeed * dt;
    if (this.purpose !== 'script') {
      const h = this.habitat(); if (!h) return;
      const b = habBounds(h, 0.55), k = idx(toI(nx), toJ(nz));
      if ((!this.sp.swim && isWater(k) && this.species !== 'flamingo') || nx < b.x0 - 0.05 || nx > b.x1 + 0.05 || nz < b.z0 - 0.05 || nz > b.z1 + 0.05) { this.stuck += dt; this.x = clamp(this.x, b.x0, b.x1); this.z = clamp(this.z, b.z0, b.z1); if (this.stuck > 0.7) this.setState('idle', 0.5); return; }
      if (this.timer < 0) this.setState('idle', 0.5);
    }
    this.x = nx; this.z = nz;
  }

  place(dt) {
    const g = heightAt(this.x, this.z), sd = SWIM[this.species];
    const deep = sd != null && g < SURF - sd * this.scale * 0.75;
    this.swimBlend = lerp(this.swimBlend, deep ? 1 : 0, Math.min(1, dt * 3));
    let y = lerp(g, SURF - (sd ?? 0) * this.scale, this.swimBlend);
    if (this.species === 'flamingo') y = Math.max(g, SURF - 0.42);
    else if (sd == null) y = Math.max(g, SURF - 0.3);
    this.y = y;
    this.rig.root.position.set(this.x, y, this.z);
    if (this.faceTo && this.state !== 'move') { const w = Math.atan2(this.faceTo.x - this.x, this.faceTo.z - this.z); this.heading += clamp(Math.atan2(Math.sin(w - this.heading), Math.cos(w - this.heading)), -dt * 2, dt * 2); } else if (this.state === 'move') this.faceTo = null;
    this.rig.root.rotation.y = this.heading;
  }

  animate(dt) {
    const a = this.a, S = this.state, sc = this.scale * (SPECS[this.species].scale ?? 1);
    const c = W.camera.position, d = Math.hypot(c.x - this.x, c.y - this.y - 0.7, c.z - this.z);
    setLod(this.rig, d, W.q?.lod ?? 1);
    // 远处隔帧更新，节省 CPU
    this.acc = (this.acc || 0) + dt;
    if (d > 60 && (this.fr = ((this.fr || 0) + 1) % 3)) return;
    dt = Math.min(0.1, this.acc); this.acc = 0;
    a.t += dt; a.speed = this.curSpeed / sc;
    const wet = this.swimBlend > 0.4;
    a.pose = this.pose || (S === 'sleep' ? (wet ? 'stand' : 'sleep') : S === 'rest' ? (wet ? 'stand' : 'lie') : S === 'sit' ? 'sit' : S === 'eat' || S === 'graze' ? 'graze' : S === 'drink' ? 'drink' : S === 'call' ? 'call' : S === 'display' ? 'display' : S === 'bamboo' ? 'siteat' : S === 'greet' ? 'alert' : S === 'idle' && this.oneleg ? 'oneleg' : 'stand');
    if (S === 'greet' && this.species === 'elephant') a.pose = 'reach';
    a.swim = this.swimBlend; a.happy = S === 'play' || S === 'greet' || this.welfare > 82; a.sad = this.sick || this.welfare < 30 || this.sadFace;
    a.pant = S === 'move' && this.sp.diet === 'carn' && this.speed > this.sp.walk * 2;
    if (S === 'idle' && Math.random() < dt * 0.35) this.lookGoal = (Math.random() - 0.5) * 1.9;
    let look = this.lookGoal;
    if (S === 'move') { look = (this.turn || 0) * 0.8; this.lookGoal = 0; }
    const P = G.player;
    if (P && P.active && (S === 'idle' || S === 'sit' || S === 'rest' || S === 'greet')) { const pd = Math.hypot(P.x - this.x, P.z - this.z); if (pd < 9) { const w = Math.atan2(P.x - this.x, P.z - this.z) - this.heading; look = clamp(Math.atan2(Math.sin(w), Math.cos(w)), -1.3, 1.3); } }
    a.look = lerp(a.look, look, Math.min(1, dt * 2.6));
    animate(this.rig, a, dt);
    const u = this.rig.mats; const dirt = Math.max(this.mud || 0, 0);
    for (const m of u) m.uniforms.uDirt.value = dirt;
    this.emote.update(dt, 1 / this.scale);
    if (this.curSpeed > this.sp.walk * 2.2 && !wet && Math.random() < dt * 7) puff(this.x, this.y + 0.08, this.z, 0.3 * sc);
  }

  // 每天调用
  daily() {
    const sp = this.sp, was = this.isBaby();
    this.age += 1;
    if (this.age < sp.adult + 1) this.applyScale();
    if (was && !this.isBaby()) notify(`${this.name} 长大成年了`, 'star', 'good', this);
    this.bond = Math.max(0, this.bond - 0.4);
    // 生病：卫生与福利差时更容易
    if (!this.sick && this.story !== 'aman') { const h = this.habitat(), p = 0.012 + Math.max(0, 55 - this.welfare) * 0.0016 + (h ? h.poops.length * 0.0015 : 0); if (G.day > 3 && Math.random() < p) { const alone = (h?.stats?.bySp?.[this.species] || 1) < sp.group[0]; const ks = Object.keys(ILLS).filter((k) => k !== 'lonely' || alone); this.sick = { k: ks[Math.floor(Math.random() * ks.length)], day: G.day }; notify(`${this.name} 看起来不太舒服，去看看它`, 'cross', 'bad', this); emit('sick', this); } } else if (this.sick) this.welfare = Math.max(5, this.welfare - 8);
    if (this.pregnant > 0) { this.pregnant -= 1; if (this.pregnant <= 0) { this.pregnant = 0; return 'birth'; } } else if (this.sex === 'F' && !this.isBaby() && this.welfare >= 65 && !this.sick && this.age < sp.life * 0.85 && this.story !== 'aman') {
      const h = this.habitat(); if (!h || !h.stats) return null;
      const mates = h.stats.animals.filter((a) => a.species === this.species && a.sex === 'M' && !a.isBaby() && a.id !== this.mother && a.mother !== this.id), count = h.stats.animals.filter((a) => a.species === this.species).length;
      if (mates.length && count < sp.group[1] && Math.random() < 0.4) { const m = mates[Math.floor(Math.random() * mates.length)]; this.sire = m.genes; this.pregnant = sp.gest; this.emote.show('heart', 3); notify(`${this.name} 怀孕了，大约 ${sp.gest} 天后出生`, 'heart', 'good', this); }
    }
    if (this.age > sp.life && !this.story) return 'old';
    return null;
  }

  dispose() { W.scene.remove(this.rig.root); disposeCreature(this.rig); this.gone = true; }
  serialize() {
    const o = {}; for (const k of ['id', 'species', 'sex', 'name', 'age', 'seed', 'hab', 'x', 'z', 'heading', 'needs', 'welfare', 'pregnant', 'sire', 'bornHere', 'mother', 'trait', 'bond', 'bondDay', 'genes', 'morph', 'sick', 'story', 'met']) o[k] = this[k];
    return o;
  }
}
export { THREE };
