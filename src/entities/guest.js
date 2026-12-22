// 游客：沿道路网络行走，观赏动物、消费、休息、制造垃圾
import * as THREE from 'three';
import { buildHuman, animateHuman, randomLook, disposeHuman, setExpr, setHumanLod } from '../sculpt/human.js';
import { G, newId, earn, isOpen, emit } from '../game/state.js';
import { W, SKY } from '../world/world.js';
import { sfx } from '../audio/audio.js';
import { grid, N, HALF, idx, tileX, tileZ, toI, toJ, routeTo, pathField, INF } from '../core/grid.js';
import { BUILDINGS, SPECIES, SURNAMES, GIVEN } from '../data/defs.js';
import { buildingsOf, habById } from '../game/zoo.js';
import { Emote, floatText } from '../game/fx.js';
import { litterGeo } from '../models/props.js';
import { matVC } from '../core/mats.js';
import { clamp, lerp, rng } from '../core/geom.js';

export const ENTRANCE = [idx(31, N - 1), idx(32, N - 1)];
const SPAWN_Z = HALF + 16;
const balloonGeo = new THREE.SphereGeometry(0.22, 14, 10);
const umbGeo = new THREE.ConeGeometry(0.62, 0.3, 10, 1, true), umbStick = new THREE.CylinderGeometry(0.01, 0.01, 0.75, 6), matVCd = new THREE.MeshStandardMaterial({ color: 0x3a3a3a });
const stringGeo = new THREE.CylinderGeometry(0.004, 0.004, 0.9, 4);

export class Guest {
  constructor() {
    this.id = newId();
    const R = rng(this.id * 7919 + 13);
    this.kid = R() < 0.18;
    this.name = this.kid ? '小' + GIVEN[Math.floor(R() * GIVEN.length)].slice(-1) : SURNAMES[Math.floor(R() * SURNAMES.length)] + GIVEN[Math.floor(R() * GIVEN.length)];
    this.rig = buildHuman(this.look = this.kid ? { ...randomLook(this.id * 31 + 7), glasses: null } : { ...randomLook(this.id * 31 + 7), glasses: R() < 0.12 ? '#2b2f33' : null }, this.kid ? 0.60 + R() * 0.08 : 0.95 + R() * 0.12, this.kid);
    this.kind = 'guest'; this.brolly = R() < 0.7;
    this.rig.root.userData.entity = this;
    this.money = Math.floor(this.kid ? 20 + R() * 30 : 60 + R() * 180);
    this.needs = { hunger: 10 + R() * 45, thirst: 10 + R() * 45, toilet: R() * 35, energy: 80 + R() * 20 };
    this.happy = 62;
    this.visited = new Set();
    this.thoughts = [];
    this.ox = (R() - 0.5) * 1.1; this.oz = (R() - 0.5) * 1.1;
    this.speed = 1.1 + R() * 0.45;
    if (this.kid) this.speed *= 1.1;
    this.x = (R() - 0.5) * 4;
    this.z = SPAWN_Z;
    this.heading = Math.PI;
    this.state = 'enter';
    this.tile = ENTRANCE[R() < 0.5 ? 0 : 1];
    this.route = null;
    this.goal = null;
    this.timer = 0;
    this.trash = 0;
    this.timeIn = 0;
    this.envT = Math.random() * 5;
    this.boughtGift = false;
    this.emote = new Emote(this.rig.root, 1.85);
    this.mode = 'walk';
    this.tx = tileX(this.tile % N) + this.ox * 0.5;
    this.tz = tileZ(N - 1) + 1.5;
    W.scene.add(this.rig.root);
  }

  think(text, emoji) {
    this.thoughts.unshift({ text, emoji, day: G.day, hour: G.hour });
    if (this.thoughts.length > 6) this.thoughts.pop();
    if (emoji) this.emote.show(emoji, 2.6, 0.5 / this.rig.root.scale.x);
  }

  setRoute(target, goal) {
    const r = routeTo(this.tile, target);
    if (!r) return false;
    this.route = r;
    this.ri = 0;
    this.goal = goal;
    this.state = 'walk';
    this.nextWaypoint();
    return true;
  }
  nextWaypoint() {
    if (!this.route || this.ri >= this.route.length) {
      this.tx = null;
      return;
    }
    const k = this.route[this.ri];
    this.tx = tileX(k % N) + this.ox;
    this.tz = tileZ((k / N) | 0) + this.oz;
  }
  dist(target) {
    const f = pathField(target);
    return f[this.tile];
  }
  nearestBuilding(types) {
    let best = null, bd = INF;
    for (const t of types) for (const b of buildingsOf(t)) {
      if (b.access == null) continue;
      const d = this.dist(b.access);
      if (d < bd) { bd = d; best = b; }
    }
    return best;
  }

  decide() {
    const n = this.needs;
    const nHab = G.habitats.filter((h) => h.view.length).length;
    if ((!isOpen() && G.hour >= 17.5) || n.energy < 8 || this.happy < 12 || this.timeIn > 9 || (this.money < 2 && n.hunger > 80)) return this.leave();
    if (n.toilet > 65) {
      const b = this.nearestBuilding(['restroom']);
      if (b && this.setRoute(b.access, { type: 'shop', b })) return;
      if (Math.random() < 0.5) this.think('厕所在哪儿？急死了！', 'wc');
      this.happy -= 4;
    }
    // 附近有店时的冲动消费
    const near = (types, lim) => { const b = this.nearestBuilding(types); return b && this.dist(b.access) <= lim ? b : null; };
    if (n.thirst > 35 && this.money >= 5 && Math.random() < 0.5) { const b = near(['drinks', 'icecream'], 6); if (b && this.setRoute(b.access, { type: 'shop', b })) return; }
    if (n.hunger > 35 && this.money >= 8 && Math.random() < 0.5) { const b = near(['burger', 'icecream'], 6); if (b && this.setRoute(b.access, { type: 'shop', b })) return; }
    if (n.thirst > 55 && this.money >= 4) {
      const b = this.nearestBuilding(['drinks', 'icecream']);
      if (b && this.money >= b.itemPrice && this.setRoute(b.access, { type: 'shop', b })) return;
      if (!b && Math.random() < 0.5) { this.think('好渴，找不到卖饮料的地方', 'cup'); this.happy -= 3; }
    }
    if (n.hunger > 55 && this.money >= 5) {
      const b = this.nearestBuilding(['burger', 'icecream']);
      if (b && this.money >= b.itemPrice && this.setRoute(b.access, { type: 'shop', b })) return;
      if (!b && Math.random() < 0.5) { this.think('肚子饿了，这里没有吃的吗？', 'burger'); this.happy -= 3; }
    }
    if (n.energy < 35) {
      const benches = buildingsOf('bench').filter((b) => b.access != null && !b.seat);
      let best = null, bd = INF;
      for (const b of benches) { const d = this.dist(b.access); if (d < bd) { bd = d; best = b; } }
      if (best && bd < 30 && this.setRoute(best.access, { type: 'bench', b: best })) { best.seat = this.id; return; }
    }
    // 观赏未参观的栖息地
    const cands = [];
    for (const h of G.habitats) {
      if (this.visited.has(h.id) || !h.view.length) continue;
      const v = h.view[Math.floor(Math.random() * h.view.length)];
      const d = this.dist(v);
      if (d < INF) cands.push({ h, v, d });
    }
    if (cands.length) {
      cands.sort((a, b) => a.d - b.d);
      const c = cands[Math.random() < 0.7 ? 0 : Math.floor(Math.random() * cands.length)];
      if (this.setRoute(c.v, { type: 'view', h: c.h })) return;
    }
    if (!this.boughtGift && this.money >= 15 && this.timeIn > 1.5 && Math.random() < 0.6) {
      const b = this.nearestBuilding(['gift']);
      if (b && this.setRoute(b.access, { type: 'shop', b })) return;
    }
    if (nHab === 0 && this.timeIn > 0.3) { this.think('这个动物园里一只动物都没有…', 'yuck'); this.happy -= 15; return this.leave(); }
    if (this.timeIn > 2.5 && (this.visited.size >= nHab || Math.random() < 0.3)) return this.leave();
    // 随便逛逛
    for (let t = 0; t < 6; t++) {
      const k = Math.floor(Math.random() * N * N);
      if (grid.path[k] && this.dist(k) < 25 && this.setRoute(k, { type: 'wander' })) return;
    }
    this.state = 'idle';
    this.timer = 3;
  }

  leave() {
    this.record();
    this.leaving = true;
    this.speed = Math.max(this.speed, 2.3);
    this.rig.root.visible = true;
    if (this.sitOn) {
      this.sitOn.seat = 0;
      this.sitOn = null;
      this.x = tileX(this.tile % N) + this.ox; this.z = tileZ((this.tile / N) | 0) + this.oz;
    }
    if (this.tile === ENTRANCE[0] || this.tile === ENTRANCE[1]) { this.exitPark(); return; }
    if (!this.setRoute(ENTRANCE[0], { type: 'exit' }) && !this.setRoute(ENTRANCE[1], { type: 'exit' })) { this.exitPark(); }
  }
  record() {
    if (this.recorded) return;
    this.recorded = true;
    G.satSamples.push(clamp(this.happy, 0, 100));
    if (G.satSamples.length > 60) G.satSamples.shift();
  }
  exitPark() {
    this.state = 'exiting';
    this.tx = (Math.random() - 0.5) * 4;
    this.tz = SPAWN_Z + 2;
    this.record();
  }

  arrive() {
    const g = this.goal;
    if (!g) return this.decide();
    if (g.type === 'exit') return this.exitPark();
    if (g.type === 'view') return this.view(g.h);
    if (g.type === 'shop') return this.useShop(g.b);
    if (g.type === 'bench') {
      const b = g.b;
      if (!G.buildings.has(b.id)) { b.seat = 0; return this.decide(); }
      this.state = 'sit';
      this.timer = 8 + Math.random() * 6;
      this.sitOn = b;
      this.x = tileX(b.i) - Math.sin(b.rot) * 0.05;
      this.z = tileZ(b.j) - Math.cos(b.rot) * 0.05;
      this.heading = b.rot;
      return;
    }
    this.state = 'idle';
    this.timer = 1 + Math.random() * 3;
  }

  view(h) {
    if (!G.habitats.includes(h)) return this.decide();
    this.visited.add(h.id);
    this.state = 'view';
    this.timer = 6 + Math.random() * 5;
    this.viewH = h;
    // 站到靠近围栏的一侧
    const cx = (tileX(h.i0) + tileX(h.i1)) / 2, cz = (tileZ(h.j0) + tileZ(h.j1)) / 2;
    const tx = tileX(this.tile % N), tz = tileZ((this.tile / N) | 0);
    const dx = clamp(cx - tx, -1, 1), dz = clamp(cz - tz, -1, 1);
    this.tx = tx + (Math.abs(dx) > Math.abs(dz) ? Math.sign(dx) * 0.55 : this.ox * 0.8);
    this.tz = tz + (Math.abs(dz) >= Math.abs(dx) ? Math.sign(dz) * 0.55 : this.oz * 0.8);
    const animals = G.animals.filter((a) => a.hab === h.id);
    if (!animals.length) { this.think(`「${h.name}」里什么也没有`, 'ask'); this.happy -= 3; return; }
    let appeal = 0, wsum = 0;
    const sps = new Set();
    for (const a of animals) { appeal += a.sp.appeal * (a.isBaby() ? 1.4 : 1) * (a.morph ? 1.8 : 1) * (a.trait === 'curious' || a.trait === 'show' ? 1.15 : 1); wsum += a.welfare; sps.add(a.species); }
    const avgW = wsum / animals.length;
    const gain = Math.min(22, Math.sqrt(appeal) * 1.1) * (0.35 + 0.65 * avgW / 100);
    this.happy = clamp(this.happy + gain, 0, 100);
    const best = SPECIES[[...sps][0]];
    const rare = animals.find((a) => a.morph);
    if (rare && Math.random() < 0.7) { this.think(`天哪，${rare.morph === 'gold' ? '金色' : rare.morph === 'white' ? '白色' : '黑色'}的${best.name}！我要告诉所有人！`, 'star'); this.happy += 5; }
    else if (animals.some((a) => a.isBaby())) this.think(`哇！有${best.name}宝宝！好可爱！`, 'heart');
    else if (avgW < 40) { this.think(`${best.name}看起来很不开心…`, 'sad'); this.happy -= 5; }
    else if (gain > 14) this.think(`${best.name}太棒了！`, 'star');
    else this.think(`看到了${best.name}`, 'smile');
    // 科普
    const vi = this.tile % N, vj = (this.tile / N) | 0;
    for (const b of buildingsOf('edu')) if (Math.abs(b.i - vi) <= 2 && Math.abs(b.j - vj) <= 2) { G.cc += 0.15; G.eduToday = (G.eduToday || 0) + 1; if (Math.random() < 0.3) this.think('从展牌上学到了新知识', 'book'); break; }
  }

  useShop(b) {
    if (!G.buildings.has(b.id)) return this.decide();
    const def = BUILDINGS[b.type];
    const price = b.itemPrice || 0;
    const fair = def.itemPrice || 0;
    if (price > this.money) { this.think('钱不够了…', 'coin'); return this.decide(); }
    if (price > fair * 1.8 && Math.random() < 0.7) { this.think(`${def.name}太贵了！`, 'angry'); this.happy -= 4; return this.decide(); }
    this.money -= price;
    if (price > 0) {
      earn(price, 'shop');
      b.revenue += price;
      floatText('+$' + price, tileX(b.i), 2.8, tileZ(b.j));
    }
    b.served++;
    const n = this.needs;
    if (def.sells === 'food') { n.hunger = 0; this.trash = 20 + Math.random() * 25; this.think('汉堡真好吃', 'burger'); }
    if (def.sells === 'drink') { n.thirst = 0; this.trash = 15 + Math.random() * 20; this.think('冰镇饮料，爽！', 'cup'); }
    if (def.sells === 'treat') { n.thirst = Math.max(0, n.thirst - 50); n.hunger = Math.max(0, n.hunger - 35); this.trash = 15 + Math.random() * 20; this.think('冰淇淋甜甜的', 'ice'); }
    if (def.sells === 'toilet') { n.toilet = 0; this.think('舒服多了', 'smile'); }
    if (def.sells === 'gift') { this.boughtGift = true; this.happy += 8; this.think('买了个纪念品！', 'gift'); this.giveBalloon(); }
    this.happy = clamp(this.happy + 3 - Math.max(0, price - fair) * 0.6, 0, 100);
    this.state = 'shopping';
    this.timer = def.sells === 'toilet' ? 4 : 2;
    if (def.sells === 'toilet') this.rig.root.visible = false;
  }
  makeUmbrella() {
    const g = new THREE.Group(), cols = [0xe5533f, 0x3f8fd6, 0xf2b134, 0x4fae7a, 0x9a6fd0, 0xf58fb0];
    const m = new THREE.Mesh(umbGeo, new THREE.MeshStandardMaterial({ color: cols[this.id % cols.length], roughness: 0.6, side: THREE.DoubleSide })); m.castShadow = true;
    const s = new THREE.Mesh(umbStick, matVCd); m.position.y = 0.62; s.position.y = 0.35; g.add(m, s); g.position.set(0.12, 1.25, 0.12); g.traverse((o) => { o.raycast = () => {}; }); this.rig.root.add(g); this.umb = g;
  }
  giveBalloon() {
    if (this.balloon) return;
    const g = new THREE.Group();
    const cols = [0xe74c3c, 0x3498db, 0xf1c40f, 0x2ecc71, 0x9b59b6, 0xff7eb6];
    const b = new THREE.Mesh(balloonGeo, new THREE.MeshStandardMaterial({ color: cols[this.id % cols.length], roughness: 0.25 }));
    b.position.y = 0.9;
    b.scale.y = 1.15;
    const s = new THREE.Mesh(stringGeo, matVCd);
    s.position.y = 0.45;
    g.add(b, s);
    g.position.set(0.25, 1.35, 0.05);
    this.rig.root.add(g);
    this.balloon = g;
  }

  update(dt, gh) {
    const n = this.needs;
    this.timeIn += gh;
    n.hunger = Math.min(100, n.hunger + gh * 11);
    n.thirst = Math.min(100, n.thirst + gh * 14);
    n.toilet = Math.min(100, n.toilet + gh * 9);
    n.energy = Math.max(0, n.energy - gh * (this.state === 'sit' ? -40 : 7));
    if (!this.leaving && (n.hunger > 85 || n.thirst > 85 || n.toilet > 90)) this.happy -= gh * 8;
    this.timer -= dt;
    // 周边环境
    this.envT -= dt;
    if (this.envT <= 0 && this.state !== 'enter' && this.state !== 'exiting') {
      this.envT = 3 + Math.random() * 2;
      let dirt = 0;
      for (const l of G.litter) if (Math.abs(l.x - this.x) < 3 && Math.abs(l.z - this.z) < 3) dirt++;
      if (dirt > 2) { this.happy -= Math.min(2.5, dirt * 0.25); if (Math.random() < 0.12) this.think('地上好脏啊', 'yuck'); }
      for (const b of G.buildings.values()) {
        if ((b.type === 'fountain' || b.type === 'photospot' || b.type === 'statue' || (b.type === 'lamp' || b.type === 'lantern') && W.night > 0.3) && Math.abs(tileX(b.i) - this.x) < 5 && Math.abs(tileZ(b.j) - this.z) < 5) { this.happy = Math.min(100, this.happy + 0.6); }
      }
      for (const f of G.foliage) if ((f.type === 'flowers' || f.type === 'cherry' || f.type === 'maple') && Math.abs(f.x - this.x) < 4 && Math.abs(f.z - this.z) < 4) { this.happy = Math.min(100, this.happy + 0.4); break; }
    }
    // 垃圾
    if (this.trash > 0) {
      this.trash -= dt;
      if (this.trash <= 0) this.dropTrash();
    }
    switch (this.state) {
      case 'enter': {
        if (this.walkTo(dt)) {
          if (G.entryFee > 0) earn(G.entryFee, 'entry');
          emit('guest', this);
          G.guestsTotal++;
          const fair = 10 + G.rating * 7 + new Set(G.animals.map((a) => a.species)).size * 1.5;
          if (G.entryFee > fair) { this.happy -= (G.entryFee - fair) * 0.8; this.think('门票有点贵', 'ticket'); }
          this.x = this.tx; this.z = this.tz;
          this.decide();
        }
        break;
      }
      case 'walk': {
        if (this.tx == null) { this.arrive(); break; }
        if (this.walkTo(dt)) {
          this.tile = this.route[this.ri];
          if (!grid.path[this.tile]) { this.rescue(); break; }
          this.ri++;
          this.nextWaypoint();
          if (this.tx == null) this.arrive();
        }
        break;
      }
      case 'view':
        this.walkTo(dt, 0.6);
        if (this.viewH) {
          const h = this.viewH;
          const cx = (tileX(h.i0) + tileX(h.i1)) / 2, cz = (tileZ(h.j0) + tileZ(h.j1)) / 2;
          if (this.walkDone) this.heading = turnTo(this.heading, Math.atan2(cx - this.x, cz - this.z), dt * 3);
        }
        if (this.timer <= 0) this.decide();
        break;
      case 'sit':
        if (this.timer <= 0) {
          if (this.sitOn) this.sitOn.seat = 0;
          this.sitOn = null;
          const k = this.tile;
          this.x = tileX(k % N) + this.ox; this.z = tileZ((k / N) | 0) + this.oz;
          this.think('休息好了', 'smile');
          this.decide();
        }
        break;
      case 'shopping':
        if (this.timer <= 0) { this.rig.root.visible = true; this.decide(); }
        break;
      case 'idle':
        if (this.timer <= 0) this.decide();
        break;
      case 'exiting':
        if (this.walkTo(dt) || this.z > HALF + 9) return 'remove';
        break;
    }
    if (this.state !== 'enter' && this.state !== 'exiting' && !this.leaving && (G.hour >= 17.8 || G.hour < 6)) this.leave();
    if ((G.hour >= 21.5 || G.hour < 6) && this.state !== 'enter') { this.record(); return 'remove'; }
    this.happy = clamp(this.happy, 0, 100);
    const r = this.rig.root;
    r.position.set(this.x, this.state === 'sit' ? 0.02 : 0.01, this.z);
    r.rotation.y = this.heading;
    const mode = this.state === 'sit' ? 'sit' : this.state === 'view' && this.walkDone ? (this.happy > 78 && (this.kid || this.id % 5 === 0) ? 'cheer' : this.id % 3 === 0 ? 'photo' : this.id % 4 === 0 ? 'point' : 'idle') : this.state === 'idle' || this.state === 'shopping' ? 'idle' : 'walk';
    const c = W.camera.position, cd = Math.hypot(c.x - this.x, c.y, c.z - this.z);
    setHumanLod(this.rig, cd);
    this.acc = (this.acc || 0) + dt; this.fr = ((this.fr || this.id) + 1) % 1000;
    if (cd < 45 || this.fr % 3 === 0) {
      setExpr(this.rig, this.happy > 82 ? (mode === 'cheer' ? 'happy' : 'smile') : this.happy < 30 ? 'sad' : 'smile');
      animateHuman(this.rig, mode === 'walk' ? this.speed / this.rig.root.scale.x : 0, Math.min(0.1, this.acc), mode, G.time + this.id); this.acc = 0;
    }
    const rain = SKY.rain > 0.25 || SKY.snow > 0.4;
    if (rain !== !!this.umb?.visible && this.brolly && (rain || this.umb)) { if (!this.umb) this.makeUmbrella(); this.umb.visible = rain; }
    this.emote.update(dt);
    if (this.balloon) this.balloon.rotation.z = Math.sin(G.time * 2 + this.id) * 0.1;
    return null;
  }

  walkTo(dt, slow = 1) {
    const dx = this.tx - this.x, dz = this.tz - this.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.08) { this.walkDone = true; return true; }
    this.walkDone = false;
    this.heading = turnTo(this.heading, Math.atan2(dx, dz), dt * 8);
    const v = Math.min(d, this.speed * slow * dt);
    this.x += (dx / d) * v;
    this.z += (dz / d) * v;
    return false;
  }

  rescue() {
    // 脚下道路被拆：寻找最近道路，否则离园
    const i = toI(this.x), j = toJ(this.z);
    let best = -1, bd = 1e9;
    for (let dj = -4; dj <= 4; dj++) for (let di = -4; di <= 4; di++) {
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
      const k = idx(ni, nj);
      if (grid.path[k] && Math.abs(di) + Math.abs(dj) < bd) { bd = Math.abs(di) + Math.abs(dj); best = k; }
    }
    if (best < 0) { this.state = 'exiting'; this.tx = this.x; this.tz = this.z; this.rig.root.visible = false; this.recorded = true; return; }
    this.tile = best;
    this.x = tileX(best % N); this.z = tileZ((best / N) | 0);
    this.decide();
  }

  dropTrash() {
    if (Math.random() < 0.35) return;
    for (const b of buildingsOf('bin')) if (Math.hypot(tileX(b.i) - this.x, tileZ(b.j) - this.z) < 12) return;
    if (G.litter.length > 250 || this.state === 'enter' || this.state === 'exiting') return;
    const m = new THREE.Mesh(litterGeo(this.id), matVC);
    const x = this.x + (Math.random() - 0.5) * 0.4, z = this.z + (Math.random() - 0.5) * 0.4;
    m.position.set(x, 0.02, z);
    m.rotation.y = Math.random() * 6;
    W.scene.add(m);
    G.litter.push({ id: newId(), x, z, mesh: m, tile: idx(toI(x), toJ(z)) });
  }

  dispose() {
    if (this.sitOn) this.sitOn.seat = 0;
    W.scene.remove(this.rig.root);
    disposeHuman(this.rig);
  }
}

export function turnTo(h, want, max) {
  const d = Math.atan2(Math.sin(want - h), Math.cos(want - h));
  return h + clamp(d, -max, max);
}
