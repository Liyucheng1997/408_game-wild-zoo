// 模拟：时间流逝、游客生成、每日结算、评级、福利、任务、繁殖
import { G, emit, notify, pay, earn, resetFin, isOpen, isNight } from './state.js';
import { SPECIES, BUILDINGS, STAFF } from '../data/defs.js';
import { computeStats, evalAnimal, habById, buildingsOf, updateLamps } from './zoo.js';
import { Animal } from '../entities/animal.js';
import { Guest } from '../entities/guest.js';
import { grid } from '../core/grid.js';
import { W } from '../world/world.js';
import { clamp } from '../core/geom.js';
import { checkMissions } from './missions.js';

export function secPerHour(h) { return h >= 6 && h < 21 ? 10 : 3; }

let spawnAcc = 0, slowT = 0, hourMark = -1;

export function maxGuests() { return Math.round(20 + G.rating * 28); }

export function spawnRate() {
  const species = new Set(G.animals.map((a) => a.species)).size;
  if (!G.habitats.some((h) => h.view.length)) return 0.6;
  const base = 2 + species * 2.2 + G.rating * 5;
  const fair = 10 + G.rating * 7 + species * 1.5;
  const f = G.entryFee <= fair ? 1 + ((fair - G.entryFee) / fair) * 0.35 : Math.max(0.08, 1 - ((G.entryFee - fair) / fair) * 1.6);
  return base * f;
}

export function computeRating() {
  const adults = G.animals;
  const species = new Set(adults.map((a) => a.species)).size;
  const avgW = adults.length ? adults.reduce((s, a) => s + a.welfare, 0) / adults.length : 0;
  const cur = G.guests.filter((g) => g.state !== 'enter');
  const curSat = cur.length ? cur.reduce((s, g) => s + g.happy, 0) / cur.length : 60;
  const hist = G.satSamples.length ? G.satSamples.reduce((s, v) => s + v, 0) / G.satSamples.length : 60;
  G.satisfaction = G.satSamples.length ? hist * 0.6 + curSat * 0.4 : curSat;
  const clean = 1 - Math.min(1, G.litter.length / (15 + G.guests.length * 0.25));
  const types = ['burger', 'drinks', 'icecream', 'restroom', 'gift', 'bench', 'bin'];
  const fac = types.filter((t) => buildingsOf(t).length).length / types.length;
  let s = 0.3 * Math.min(1, species / 8) + 0.27 * (avgW / 100) + 0.2 * (G.satisfaction / 100) + 0.08 * clean + 0.15 * fac;
  if (!adults.length) s *= 0.3;
  G.rating = clamp(s * 5, 0, 5);
  G.ratingParts = { species, avgW, sat: G.satisfaction, clean, fac };
  const stars = Math.floor(G.rating + 0.05);
  if (stars > G.bestStars) {
    G.bestStars = stars;
    notify(`动物园达到 ${stars} 星！解锁了新的物种`, '⭐', 'good');
    emit('unlock');
  }
}

export function updateWelfare() {
  for (const h of G.habitats) {
    const st = computeStats(h);
    let sum = 0;
    for (const a of st.animals) {
      const e = evalAnimal(a, h, st);
      a.eval = e;
      a.welfare = a.welfare * 0.6 + e.score * 0.4;
      sum += a.welfare;
    }
    h.avgWelfare = st.animals.length ? sum / st.animals.length : 0;
  }
}

function birth(mother) {
  const sp = SPECIES[mother.species];
  const h = habById(mother.hab);
  if (!h) return;
  const baby = new Animal({ species: mother.species, hab: mother.hab, x: mother.x + 0.4, z: mother.z + 0.4, age: 0, bornHere: true, mother: mother.id, needs: { food: 100, water: 100, energy: 100, fun: 100 }, welfare: mother.welfare });
  G.animals.push(baby);
  G.stats.births++;
  const cc = Math.round(10 + sp.cc * 0.3 + sp.appeal * 0.1);
  G.cc += cc;
  baby.emote.show('❤️', 4);
  notify(`${sp.icon} ${mother.name} 生下了宝宝「${baby.name}」！+${cc} 保育点数`, '🎉', 'good', baby);
  emit('animals');
}

function dailyTick() {
  // 工资与维护
  let salary = 0, upkeep = 0;
  for (const s of G.staff) salary += STAFF[s.role].salary;
  for (const b of G.buildings.values()) upkeep += BUILDINGS[b.type].upkeep || 0;
  upkeep += G.animals.length * 15 + G.habitats.length * 10;
  pay(salary, 'salary');
  pay(upkeep, 'upkeep');
  // 保育点数：高福利动物与科普
  let ccGain = 0;
  for (const a of G.animals) if (a.welfare >= 80) ccGain += 0.5;
  ccGain = Math.round(ccGain);
  if (ccGain) G.cc += ccGain;
  // 动物成长、繁殖
  for (const a of [...G.animals]) {
    const r = a.daily();
    if (r === 'birth') birth(a);
    if (r === 'old') {
      notify(`${a.sp.icon} ${a.name} 安详地离开了我们，享年 ${Math.floor(a.age)} 天`, '🕊️', 'info');
      a.dispose();
      G.animals.splice(G.animals.indexOf(a), 1);
    }
  }
  const f = G.fin;
  const inc = f.entry + f.shop + f.other, exp = f.build + f.animals + f.salary + f.upkeep;
  G.finHistory.push({ day: G.day - 1, ...f, inc, exp, guests: G.guestsToday || 0 });
  if (G.finHistory.length > 30) G.finHistory.shift();
  notify(`第 ${G.day - 1} 天结算：收入 $${Math.round(inc).toLocaleString()}，支出 $${Math.round(exp).toLocaleString()}`, '📊', inc >= exp ? 'good' : 'info');
  G.guestsToday = 0;
  G.eduToday = 0;
  resetFin();
  if (G.money < 0) notify('资金为负！请提高收入或减少开支', '⚠️', 'bad');
  emit('day');
}

export function simUpdate(dt) {
  const sdt = dt * G.speed;
  if (sdt <= 0) return { sdt: 0, gh: 0 };
  G.time += sdt;
  const gh = sdt / secPerHour(G.hour);
  G.hour += gh;
  if (G.hour >= 24) {
    G.hour -= 24;
    G.day++;
    dailyTick();
  }
  const hr = Math.floor(G.hour);
  if (hr !== hourMark) { hourMark = hr; computeRating(); emit('hour'); }
  // 游客生成
  if (isOpen() && G.hour < 17) {
    spawnAcc += spawnRate() * gh;
    while (spawnAcc >= 1) {
      spawnAcc -= 1;
      if (G.guests.length < maxGuests()) { G.guests.push(new Guest()); G.guestsToday = (G.guestsToday || 0) + 1; }
    }
  }
  slowT -= sdt;
  if (slowT <= 0) {
    slowT = 1.5;
    updateWelfare();
    checkMissions();
  }
  return { sdt, gh };
}

export function entitiesUpdate(sdt, gh) {
  for (const a of G.animals) a.update(sdt, gh);
  for (let i = G.guests.length - 1; i >= 0; i--) {
    const g = G.guests[i];
    if (g.update(sdt, gh) === 'remove') { g.dispose(); G.guests.splice(i, 1); }
  }
  for (const s of G.staff) s.update(sdt);
  // 玩具球动画
  for (const b of G.buildings.values()) {
    if (b.ball && b.playT > 0) {
      b.playT -= sdt;
      b.ball.position.y = Math.abs(Math.sin(G.time * 5)) * 0.5;
      b.ball.rotation.x += sdt * 4;
    } else if (b.ball) b.ball.position.y *= 0.9;
  }
  updateLamps(W.night);
}
