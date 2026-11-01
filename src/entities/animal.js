// 动物实体：需求、行为状态机、移动与动画驱动
import * as THREE from 'three';
import { buildAnimal, animateAnimal, disposeRig } from '../models/animals.js';
import { SPECIES, ANIMAL_NAMES } from '../data/defs.js';
import { G, newId, notify, isNight, emit } from '../game/state.js';
import { W, heightAt } from '../world/world.js';
import { grid, idx, toI, toJ, tileX, tileZ, isWater, WATER_Y, T } from '../core/grid.js';
import { habById, habBounds, addPoop, computeStats, updateLevel } from '../game/zoo.js';
import { Emote } from '../game/fx.js';
import { clamp, lerp } from '../core/geom.js';

const SWIM_DEPTH = { penguin: 0.12, hippo: 0.62, tiger: 0.55, polarbear: 0.6 };
const box = new THREE.Box3();

export class Animal {
  constructor(o) {
    const sp = SPECIES[o.species];
    this.id = o.id ?? newId();
    this.species = o.species;
    this.sex = o.sex ?? (Math.random() < 0.5 ? 'M' : 'F');
    this.name = o.name ?? ANIMAL_NAMES[Math.floor(Math.random() * ANIMAL_NAMES.length)];
    this.age = o.age ?? sp.adult + Math.random() * 3;
    this.seed = o.seed ?? Math.floor(Math.random() * 1e6);
    this.hab = o.hab;
    this.x = o.x; this.z = o.z;
    this.heading = o.heading ?? Math.random() * Math.PI * 2;
    this.needs = o.needs ?? { food: 85, water: 85, energy: 85, fun: 75 };
    this.welfare = o.welfare ?? 60;
    this.eval = null;
    this.pregnant = o.pregnant ?? 0;
    this.bornHere = o.bornHere ?? false;
    this.mother = o.mother ?? null;
    this.state = 'idle';
    this.timer = Math.random() * 2;
    this.target = null;
    this.speed = 0;
    this.curSpeed = 0;
    this.swimBlend = 0;
    this.poopT = 2 + Math.random() * 4;
    this.a = { speed: 0, lie: 0, eat: 0, swim: 0, look: 0, t: Math.random() * 100, special: null, happy: 0 };
    this.lookGoal = 0;
    this.rig = buildAnimal(this.species, this.seed, this.sex);
    const root = this.rig.root;
    root.userData.entity = this;
    box.setFromObject(root);
    this.height = box.max.y;
    this.emote = new Emote(root, this.height + 0.5);
    W.scene.add(root);
    this.applyScale();
    this.place(0);
  }
  get sp() { return SPECIES[this.species]; }
  isBaby() { return this.age < this.sp.adult; }
  stage() { const r = this.age / this.sp.adult; return r < 0.5 ? '幼崽' : r < 1 ? '少年' : this.age > this.sp.life * 0.8 ? '老年' : '成年'; }
  applyScale() {
    const r = clamp(this.age / this.sp.adult, 0, 1);
    const s = (0.42 + 0.58 * r) * (this.sex === 'M' ? 1.05 : 0.97);
    this.scale = s;
    this.rig.root.scale.setScalar(s);
  }
  habitat() { return habById(this.hab); }

  // ---------- 目标选择 ----------
  randomPoint(h, land = true, near = null, rad = 4) {
    const b = habBounds(h, 0.7);
    for (let t = 0; t < 16; t++) {
      let x, z;
      if (near) { x = near.x + (Math.random() * 2 - 1) * rad; z = near.z + (Math.random() * 2 - 1) * rad; }
      else { x = lerp(b.x0, b.x1, Math.random()); z = lerp(b.z0, b.z1, Math.random()); }
      x = clamp(x, b.x0, b.x1); z = clamp(z, b.z0, b.z1);
      const k = idx(toI(x), toJ(z));
      if (grid.occ[k] >= 0 && this.species !== 'flamingo') continue;
      if (land && isWater(k)) continue;
      if (!this.sp.swim && !this.clearLine(this.x, this.z, x, z)) continue;
      return { x, z };
    }
    return null;
  }
  clearLine(x0, z0, x1, z1) {
    const d = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.ceil(d / 0.6);
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (isWater(idx(toI(lerp(x0, x1, t)), toJ(lerp(z0, z1, t))))) return false;
    }
    return true;
  }
  moveTo(p, purpose, run = false) {
    if (!p) return false;
    this.target = p;
    this.purpose = purpose;
    this.state = 'move';
    this.speed = run ? this.sp.run : this.sp.walk * (0.8 + Math.random() * 0.3);
    this.stuck = 0;
    return true;
  }
  near(b, r = 1.1) {
    const ang = Math.random() * Math.PI * 2;
    return { x: tileX(b.i) + Math.cos(ang) * r, z: tileZ(b.j) + Math.sin(ang) * r, b };
  }

  think() {
    const h = this.habitat();
    if (!h) return;
    const st = h.stats || computeStats(h);
    const n = this.needs, sp = this.sp;
    this.a.special = null;
    const night = isNight();
    if (n.energy < 22 || (night && n.energy < 98)) {
      if (st.shelter.length) {
        const s = st.shelter[Math.floor(Math.random() * st.shelter.length)];
        const p = { x: tileX(s.i) + (Math.random() - 0.5) * 1.0, z: tileZ(s.j) + (Math.random() - 0.5) * 0.8 };
        if (this.moveTo(p, 'sleep')) return;
      }
      this.startSleep();
      return;
    }
    if (n.water < 45) {
      const spots = [];
      for (const t of st.trough) if (t.level > 5) spots.push({ ...this.near(t, 0.95), b: t });
      for (const [x, z] of st.banks) spots.push({ x, z });
      if (sp.swim && st.waterTiles.length && this.species !== 'flamingo') for (let k = 0; k < 2; k++) { const w = st.waterTiles[Math.floor(Math.random() * st.waterTiles.length)]; spots.push({ x: tileX(w % 64), z: tileZ((w / 64) | 0) }); }
      if (spots.length) {
        spots.sort((p, q) => Math.hypot(p.x - this.x, p.z - this.z) - Math.hypot(q.x - this.x, q.z - this.z));
        const p = spots[Math.floor(Math.random() * Math.min(3, spots.length))];
        if (sp.swim || this.clearLine(this.x, this.z, p.x, p.z) || p.b) { this.moveTo(p, 'drink'); return; }
      }
      if (Math.random() < 0.4) this.emote.show('💧', 2.5);
    }
    if (n.food < 45) {
      const fs = st.feeder.filter((b) => b.level > 3);
      if (fs.length) {
        fs.sort((p, q) => Math.hypot(tileX(p.i) - this.x, tileZ(p.j) - this.z) - Math.hypot(tileX(q.i) - this.x, tileZ(q.j) - this.z));
        this.moveTo(this.near(fs[0], 1.0), 'eat');
        return;
      }
      if (Math.random() < 0.5) this.emote.show('🍖', 2.5);
    }
    const r = Math.random();
    if (sp.swim && st.waterTiles.length && r < 0.22 && this.species !== 'flamingo') {
      const w = st.waterTiles[Math.floor(Math.random() * st.waterTiles.length)];
      this.moveTo({ x: tileX(w % 64) + (Math.random() - 0.5), z: tileZ((w / 64) | 0) + (Math.random() - 0.5) }, 'swim');
      return;
    }
    if (this.species === 'flamingo' && st.banks.length && r < 0.3) {
      const [x, z] = st.banks[Math.floor(Math.random() * st.banks.length)];
      this.moveTo({ x, z }, 'graze');
      return;
    }
    const toys = [...st.toy, ...st.log];
    if (n.fun < 45 && toys.length) {
      const t = toys[Math.floor(Math.random() * toys.length)];
      this.moveTo(this.near(t, t.type === 'log' ? 1.2 : 0.75), 'play');
      return;
    }
    // 幼崽跟随母亲
    if (this.isBaby() && this.mother) {
      const m = G.animals.find((a) => a.id === this.mother && a.hab === this.hab);
      if (m) { if (this.moveTo(this.randomPoint(h, !sp.swim, m, 1.5), 'wander')) return; }
    }
    if (r < 0.42) {
      let near = null;
      if (sp.group[0] > 1 && Math.random() < 0.6) {
        const mates = st.animals.filter((a) => a !== this && a.species === this.species);
        if (mates.length) near = mates[Math.floor(Math.random() * mates.length)];
      }
      if (this.moveTo(this.randomPoint(h, true, near, 3), 'wander')) return;
    } else if (r < 0.52 && this.welfare > 65 && n.energy > 50) {
      if (this.moveTo(this.randomPoint(h, true), 'wander', true)) { if (Math.random() < 0.5) this.emote.show('❤️', 2); return; }
    } else if (r < 0.62 && this.species !== 'flamingo') {
      this.state = 'rest';
      this.timer = 6 + Math.random() * 10;
      return;
    } else if (r < 0.75) {
      this.state = 'graze';
      this.timer = 4 + Math.random() * 6;
      return;
    }
    this.state = 'idle';
    this.timer = 2 + Math.random() * 6;
    this.lookGoal = (Math.random() - 0.5) * 1.6;
    if (this.species === 'flamingo' && Math.random() < 0.6) this.a.special = 'oneleg';
    if (this.species === 'hippo' && Math.random() < 0.3) this.a.special = 'yawn';
    if (this.welfare < 35 && Math.random() < 0.5) this.emote.show('😢', 2.5);
  }
  startSleep() {
    this.state = 'sleep';
    this.timer = 8;
  }
  arrive() {
    const p = this.purpose;
    this.speed = 0;
    if (p === 'sleep') { this.startSleep(); return; }
    if (p === 'drink') {
      this.state = 'drink'; this.timer = 3.5;
      if (this.target.b) { this.target.b.level = Math.max(0, this.target.b.level - 6); updateLevel(this.target.b); }
      this.faceTo = this.target.b ? { x: tileX(this.target.b.i), z: tileZ(this.target.b.j) } : null;
      return;
    }
    if (p === 'eat') {
      this.state = 'eat'; this.timer = 5;
      const b = this.target.b;
      if (b) { b.level = Math.max(0, b.level - 9); updateLevel(b); this.faceTo = { x: tileX(b.i), z: tileZ(b.j) }; }
      return;
    }
    if (p === 'play') {
      this.state = 'play'; this.timer = 4;
      const b = this.target.b;
      if (b) { b.playT = 3; this.faceTo = { x: tileX(b.i), z: tileZ(b.j) }; }
      return;
    }
    if (p === 'swim') { this.state = 'swimIdle'; this.timer = 5 + Math.random() * 8; return; }
    if (p === 'graze') { this.state = 'graze'; this.timer = 5 + Math.random() * 6; return; }
    this.state = 'idle';
    this.timer = 1 + Math.random() * 4;
  }

  // ---------- 每帧 ----------
  update(dt, gh) {
    const n = this.needs;
    const sleeping = this.state === 'sleep' || this.state === 'rest';
    n.food = Math.max(0, n.food - gh * 4.5);
    n.water = Math.max(0, n.water - gh * 6);
    n.fun = Math.max(0, n.fun - gh * 4);
    n.energy = clamp(n.energy + (this.state === 'sleep' ? gh * 13 : this.state === 'rest' ? gh * 4 : -gh * 4.2), 0, 100);
    this.timer -= dt;
    switch (this.state) {
      case 'move': this.step(dt); break;
      case 'sleep':
        if (this.timer <= 0) {
          this.timer = 4;
          if (Math.random() < 0.4) this.emote.show('💤', 2.5);
          if (n.energy >= 99 && !isNight()) this.think();
        }
        break;
      case 'eat': if (this.timer <= 0) { n.food = 100; this.think(); } break;
      case 'drink': if (this.timer <= 0) { n.water = 100; this.think(); } break;
      case 'play': if (this.timer <= 0) { n.fun = 100; if (Math.random() < 0.6) this.emote.show('😊', 2); this.think(); } break;
      case 'graze': if (this.timer <= 0) { n.food = Math.min(100, n.food + 4); this.think(); } break;
      default: if (this.timer <= 0) this.think();
    }
    if (this.state !== 'move') this.curSpeed = lerp(this.curSpeed, 0, Math.min(1, dt * 6));
    // 便便
    this.poopT -= gh;
    if (this.poopT <= 0) {
      this.poopT = 3 + Math.random() * 5;
      const h = this.habitat();
      if (h && !isWater(idx(toI(this.x), toJ(this.z)))) addPoop(h, this.x - Math.sin(this.heading) * 0.8 * this.scale, this.z - Math.cos(this.heading) * 0.8 * this.scale);
    }
    this.place(dt);
    this.animate(dt);
  }

  step(dt) {
    const t = this.target;
    const dx = t.x - this.x, dz = t.z - this.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.3) { this.arrive(); return; }
    const want = Math.atan2(dx, dz);
    let diff = want - this.heading;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    const turn = (this.speed > this.sp.walk * 1.5 ? 2.5 : 3.2) * dt;
    this.heading += clamp(diff, -turn, turn);
    const align = Math.max(0, Math.cos(diff));
    const slow = d < 1.2 ? 0.5 + d / 2.4 : 1;
    const v = this.speed * align * slow * (this.swimBlend > 0.5 ? 0.6 : 1);
    this.curSpeed = lerp(this.curSpeed, v, Math.min(1, dt * 4));
    const nx = this.x + Math.sin(this.heading) * this.curSpeed * dt;
    const nz = this.z + Math.cos(this.heading) * this.curSpeed * dt;
    const h = this.habitat();
    if (!h) return;
    const b = habBounds(h, 0.45);
    const k = idx(toI(nx), toJ(nz));
    const blocked = (!this.sp.swim && isWater(k)) || nx < b.x0 || nx > b.x1 || nz < b.z0 || nz > b.z1;
    if (blocked) {
      this.stuck += dt;
      if (this.stuck > 0.6) { this.state = 'idle'; this.timer = 0.5; }
      return;
    }
    this.x = nx; this.z = nz;
    this.timer = Math.max(this.timer, -30);
    if (this.timer < -25) { this.state = 'idle'; this.timer = 0.5; }
  }

  place(dt) {
    const root = this.rig.root;
    const g = heightAt(this.x, this.z);
    const deep = g < WATER_Y - 0.45 && SWIM_DEPTH[this.species] != null;
    this.swimBlend = lerp(this.swimBlend, deep ? 1 : 0, Math.min(1, dt * 3));
    const swimY = WATER_Y - (SWIM_DEPTH[this.species] ?? 0) * this.scale;
    let y = lerp(g, swimY, this.swimBlend);
    if (this.species === 'flamingo') y = Math.max(g, WATER_Y - 0.55);
    if (!SWIM_DEPTH[this.species] && this.species !== 'flamingo') y = Math.max(g, -0.6);
    root.position.set(this.x, y, this.z);
    if (this.faceTo && this.state !== 'move') {
      const want = Math.atan2(this.faceTo.x - this.x, this.faceTo.z - this.z);
      let diff = Math.atan2(Math.sin(want - this.heading), Math.cos(want - this.heading));
      this.heading += clamp(diff, -dt * 2, dt * 2);
    } else if (this.state === 'move') this.faceTo = null;
    root.rotation.y = this.heading;
  }

  animate(dt) {
    const a = this.a;
    a.t += dt;
    a.speed = this.curSpeed / this.scale;
    const lie = this.state === 'sleep' || this.state === 'rest' ? 1 : 0;
    const eat = this.state === 'eat' || this.state === 'drink' || this.state === 'graze' ? 1 : 0;
    const k = Math.min(1, dt * 2.5);
    a.lie = lerp(a.lie, lie * (this.swimBlend > 0.5 ? 0 : 1), k);
    a.eat = lerp(a.eat, eat * (1 - this.swimBlend), k * 1.5);
    a.swim = this.swimBlend;
    a.happy = this.state === 'play' || this.welfare > 80 ? 1 : 0;
    if (this.state === 'idle' && Math.random() < dt * 0.3) this.lookGoal = (Math.random() - 0.5) * 1.6;
    if (this.state !== 'idle') this.lookGoal *= 0.98;
    a.look = lerp(a.look, this.lookGoal, Math.min(1, dt * 2));
    if (this.state === 'play') a.lie = 0;
    animateAnimal(this.rig, a, dt);
    this.emote.update(dt, 1 / this.scale);
  }

  // 每天调用
  daily() {
    const sp = this.sp;
    const wasBaby = this.isBaby();
    this.age += 1;
    if (this.age < sp.adult + 1) this.applyScale();
    if (wasBaby && !this.isBaby()) notify(`${sp.icon} ${this.name} 长大成年了！`, '🎓', 'good', this);
    if (this.pregnant > 0) {
      this.pregnant -= 1;
      if (this.pregnant <= 0) { this.pregnant = 0; return 'birth'; }
    } else if (this.sex === 'F' && !this.isBaby() && this.welfare >= 65 && this.age < sp.life * 0.85) {
      const h = this.habitat();
      if (!h) return null;
      const st = h.stats;
      const mates = st.animals.filter((a) => a.species === this.species && a.sex === 'M' && !a.isBaby());
      const count = st.animals.filter((a) => a.species === this.species).length;
      if (mates.length && count < sp.group[1] && Math.random() < 0.4) {
        this.pregnant = sp.gest;
        this.emote.show('❤️', 3);
        notify(`${sp.icon} ${this.name} 怀孕了！预计 ${sp.gest} 天后出生`, '💕', 'good', this);
      }
    }
    if (this.age > sp.life) return 'old';
    return null;
  }

  dispose() {
    W.scene.remove(this.rig.root);
    disposeRig(this.rig);
  }

  serialize() {
    return { id: this.id, species: this.species, sex: this.sex, name: this.name, age: this.age, seed: this.seed, hab: this.hab, x: this.x, z: this.z, heading: this.heading, needs: this.needs, welfare: this.welfare, pregnant: this.pregnant, bornHere: this.bornHere, mother: this.mother };
  }
}
