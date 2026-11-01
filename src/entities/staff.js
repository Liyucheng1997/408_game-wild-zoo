// 员工：饲养员补给食槽/饮水槽并清理粪便；清洁工清扫垃圾
import { buildHuman, animateHuman, randomLook, disposeHuman } from '../models/human.js';
import { G, newId, notify } from '../game/state.js';
import { W } from '../world/world.js';
import { grid, N, idx, tileX, tileZ, toI, toJ, routeTo, bfs, isWater } from '../core/grid.js';
import { STAFF, SURNAMES, GIVEN } from '../data/defs.js';
import { habById, cleanPoops, updateLevel, computeStats } from '../game/zoo.js';
import { ENTRANCE, turnTo } from './guest.js';
import { Emote } from '../game/fx.js';
import { rng, clamp } from '../core/geom.js';

export class Staff {
  constructor(role, o = {}) {
    this.id = o.id ?? newId();
    this.role = role;
    const R = rng(this.id * 131 + 7);
    this.seed = o.seed ?? Math.floor(R() * 1e6);
    this.name = o.name ?? SURNAMES[Math.floor(R() * SURNAMES.length)] + GIVEN[Math.floor(R() * GIVEN.length)];
    this.rig = buildHuman(randomLook(this.seed, role), 1);
    this.rig.root.userData.entity = this;
    this.tile = ENTRANCE[0];
    this.x = tileX(this.tile % N);
    this.z = tileZ(N - 1);
    this.heading = Math.PI;
    this.steps = [];
    this.cur = null;
    this.timer = 1;
    this.task = '待命';
    this.mode = 'idle';
    this.speed = 1.7;
    this.emote = new Emote(this.rig.root, 2.3);
    W.scene.add(this.rig.root);
  }
  get def() { return STAFF[this.role]; }

  // 构造步骤：walk(points) / work(dur, fn)
  walk(pts) { if (pts.length) this.steps.push({ t: 'walk', pts, i: 0 }); }
  work(dur, fn, label) { this.steps.push({ t: 'work', dur, fn, label }); }

  pathPts(from, to) {
    if (from === to) return [];
    const r = routeTo(from, to);
    return r ? r.map((k) => [tileX(k % N), tileZ((k / N) | 0), k]) : null;
  }

  findKeeperTask() {
    let best = null, bs = 0;
    for (const h of G.habitats) {
      if (!h.gate || h.keeper && h.keeper !== this.id) continue;
      const st = h.stats || computeStats(h);
      if (!st.animals.length && !h.poops.length) continue;
      let s = 0;
      for (const b of [...st.feeder, ...st.trough]) if (b.level < 60) s += 100 - b.level;
      s += h.poops.length * 8;
      if (s > bs && s > 25) { bs = s; best = h; }
    }
    if (!best) return false;
    const h = best;
    const outK = idx(h.gate.oi, h.gate.oj), inK = idx(h.gate.i, h.gate.j);
    const p1 = this.pathPts(this.tile, outK);
    if (!p1) return false;
    h.keeper = this.id;
    this.task = `前往 ${h.name}`;
    this.walk(p1);
    this.steps.push({ t: 'set', fn: () => { this.task = `照料 ${h.name}`; } });
    const st = h.stats;
    const targets = [...st.feeder, ...st.trough].filter((b) => b.level < 80);
    const passable = (k) => grid.hab[k] === h.id && !isWater(k) && (grid.occ[k] < 0);
    let at = inK;
    const legs = [[tileX(h.gate.i), tileZ(h.gate.j), inK]];
    this.walk(legs);
    for (const b of targets) {
      const bk = idx(b.i, b.j);
      const r = bfs(at, bk, passable);
      if (!r) continue;
      const pts = r.slice(0, -1).map((k) => [tileX(k % N), tileZ((k / N) | 0), k]);
      const last = r.length > 1 ? r[r.length - 2] : at;
      // 停在建筑旁边
      pts.push([(tileX(last % N) + tileX(b.i)) / 2, (tileZ((last / N) | 0) + tileZ(b.j)) / 2, last]);
      this.walk(pts);
      at = last;
      this.work(2.5, () => { b.level = 100; updateLevel(b); this.emote.show(b.type === 'feeder' ? '🥩' : '💧', 2); }, '补充');
    }
    if (h.poops.length) {
      const mid = idx(Math.round((h.i0 + h.i1) / 2), Math.round((h.j0 + h.j1) / 2));
      const r = passable(mid) ? bfs(at, mid, passable) : null;
      if (r) { this.walk(r.map((k) => [tileX(k % N), tileZ((k / N) | 0), k])); at = mid; }
      this.work(3, () => { cleanPoops(h); this.emote.show('🧹', 2); }, '清扫');
    }
    const back = bfs(at, inK, passable);
    if (back) this.walk(back.map((k) => [tileX(k % N), tileZ((k / N) | 0), k]));
    this.walk([[tileX(h.gate.oi), tileZ(h.gate.oj), outK]]);
    this.steps.push({ t: 'set', fn: () => { if (h.keeper === this.id) h.keeper = null; this.task = '待命'; } });
    return true;
  }

  findJanitorTask() {
    let best = null, bd = 1e9;
    for (const l of G.litter) {
      if (l.claimed) continue;
      const d = Math.abs(l.x - this.x) + Math.abs(l.z - this.z);
      if (d < bd && grid.path[l.tile]) { bd = d; best = l; }
    }
    if (!best) return false;
    const p = this.pathPts(this.tile, best.tile);
    if (!p) { best.claimed = true; return false; }
    best.claimed = this.id;
    this.task = '清扫垃圾';
    this.walk(p);
    this.walk([[best.x, best.z, best.tile]]);
    this.work(1.6, () => {
      const i = G.litter.indexOf(best);
      if (i >= 0) { G.litter.splice(i, 1); W.scene.remove(best.mesh); }
    }, '清扫');
    this.steps.push({ t: 'set', fn: () => { this.task = '待命'; } });
    return true;
  }

  wander() {
    for (let t = 0; t < 6; t++) {
      const i = toI(this.x) + Math.floor(Math.random() * 13) - 6, j = toJ(this.z) + Math.floor(Math.random() * 13) - 6;
      if (i < 0 || j < 0 || i >= N || j >= N) continue;
      const k = idx(i, j);
      if (!grid.path[k]) continue;
      const p = this.pathPts(this.tile, k);
      if (p) { this.task = '巡逻'; this.walk(p); return; }
    }
  }

  update(dt) {
    if (!this.cur) {
      if (this.steps.length) this.cur = this.steps.shift();
      else {
        this.timer -= dt;
        this.mode = 'idle';
        if (this.timer <= 0) {
          this.timer = 2;
          if (!grid.path[this.tile] && grid.hab[this.tile] < 0) { this.tile = ENTRANCE[0]; this.x = tileX(31); this.z = tileZ(N - 1); }
          const ok = this.role === 'keeper' ? this.findKeeperTask() : this.findJanitorTask();
          if (!ok && Math.random() < 0.5) this.wander();
        }
      }
    }
    const c = this.cur;
    if (c) {
      if (c.t === 'walk') {
        this.mode = 'walk';
        const [px, pz, k] = c.pts[c.i];
        const dx = px - this.x, dz = pz - this.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.08) {
          this.tile = k;
          c.i++;
          if (c.i >= c.pts.length) this.cur = null;
        } else {
          this.heading = turnTo(this.heading, Math.atan2(dx, dz), dt * 8);
          const v = Math.min(d, this.speed * dt);
          this.x += (dx / d) * v;
          this.z += (dz / d) * v;
        }
      } else if (c.t === 'work') {
        this.mode = 'work';
        c.dur -= dt;
        if (c.dur <= 0) { c.fn(); this.cur = null; }
      } else if (c.t === 'set') { c.fn(); this.cur = null; }
    }
    const r = this.rig.root;
    r.position.set(this.x, 0.1, this.z);
    r.rotation.y = this.heading;
    animateHuman(this.rig, this.mode === 'walk' ? this.speed : 0, dt, this.mode, G.time + this.id);
    this.emote.update(dt);
  }

  cancel() {
    for (const h of G.habitats) if (h.keeper === this.id) h.keeper = null;
    for (const l of G.litter) if (l.claimed === this.id) l.claimed = false;
  }
  dispose() {
    this.cancel();
    W.scene.remove(this.rig.root);
    disposeHuman(this.rig);
  }
}
