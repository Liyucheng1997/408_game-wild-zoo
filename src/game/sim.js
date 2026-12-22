// 模拟：时间、天气季节、游客生成、每日结算、评级、福利、繁殖
import { G, emit, notify, pay, resetFin, isOpen, seasonOf, moonPhase } from './state.js';
import { SPECIES, BUILDINGS, STAFF, WEATHERS, SEASONS } from '../data/defs.js';
import { computeStats, evalAnimal, habById, buildingsOf, updateLamps } from './zoo.js';
import { Animal, mixGenes } from '../entities/animal.js';
import { Guest } from '../entities/guest.js';
import { W, SKY, U } from '../world/world.js';
import { clamp } from '../core/geom.js';
import { sfx } from '../audio/audio.js';

export const secPerHour = (h) => (h >= 6 && h < 21 ? 14 : 5);
let spawnAcc = 0, slowT = 0, hourMark = -1, thunderT = 0, rainWas = 0;

export const maxGuests = () => Math.round(16 + G.rating * 20);
export function speciesCount() { return new Set(G.animals.map((a) => a.species)).size; }
export const fairPrice = () => 10 + G.rating * 7 + speciesCount() * 1.5;
export function spawnRate() {
  if (G.story && G.story.closed) return 0;
  if (!G.habitats.some((h) => h.view.length)) return 0.6;
  const base = 2 + speciesCount() * 1.7 + G.rating * 4.2 + G.animals.filter((a) => a.morph).length * 1.2, fair = fairPrice();
  const f = G.entryFee <= fair ? 1 + ((fair - G.entryFee) / fair) * 0.35 : Math.max(0.08, 1 - ((G.entryFee - fair) / fair) * 1.6);
  return base * f * WEATHERS[G.weather].guest * (G.promo > 0 ? 1.6 : 1) * (G.smear > 0 ? 0.6 : 1);
}

export function computeRating() {
  const A = G.animals, n = speciesCount(), avgW = A.length ? A.reduce((s, a) => s + a.welfare, 0) / A.length : 0;
  const cur = G.guests.filter((g) => g.state !== 'enter'), curSat = cur.length ? cur.reduce((s, g) => s + g.happy, 0) / cur.length : 60;
  const hist = G.satSamples.length ? G.satSamples.reduce((s, v) => s + v, 0) / G.satSamples.length : 60;
  G.satisfaction = G.satSamples.length ? hist * 0.6 + curSat * 0.4 : curSat;
  const clean = 1 - Math.min(1, G.litter.length / (15 + G.guests.length * 0.25));
  const types = ['burger', 'drinks', 'icecream', 'restroom', 'gift', 'bench', 'bin'], fac = types.filter((t) => buildingsOf(t).length).length / types.length;
  let s = 0.32 * Math.min(1, n / 10) + 0.27 * (avgW / 100) + 0.2 * (G.satisfaction / 100) + 0.08 * clean + 0.13 * fac;
  s *= A.length < 2 ? 0.35 : 0.55 + 0.45 * Math.min(1, A.length / 20);
  G.rating = clamp(s * 5 + (G.ratingBonus || 0), 0, 5);
  G.ratingParts = { species: n, avgW, sat: G.satisfaction, clean, fac };
  const stars = Math.floor(G.rating + 0.05);
  if (stars > G.bestStars) { G.bestStars = stars; notify(`动物园升到 ${stars} 星，新的物种可以领养了`, 'star', 'good'); sfx('fanfare'); emit('unlock'); }
}

export function updateWelfare() {
  for (const h of G.habitats) {
    const st = computeStats(h); let sum = 0;
    for (const a of st.animals) { const e = evalAnimal(a, h, st); a.eval = e; a.welfare = a.welfare * 0.6 + e.score * 0.4; sum += a.welfare; }
    h.avgWelfare = st.animals.length ? sum / st.animals.length : 0;
  }
}

function birth(m) {
  const sp = SPECIES[m.species]; if (!habById(m.hab)) return;
  const genes = mixGenes(m.genes, m.sire);
  const b = new Animal({ species: m.species, hab: m.hab, x: m.x + 0.4, z: m.z + 0.4, age: 0, bornHere: true, mother: m.id, genes, needs: { food: 100, water: 100, energy: 100, fun: 100 }, welfare: m.welfare, bond: Math.min(40, m.bond * 0.5) });
  G.animals.push(b); G.stats.births++;
  const cc = Math.round(10 + sp.cc * 0.3 + sp.appeal * 0.1) * (b.morph ? 2 : 1); G.cc += cc;
  b.emote.show('heart', 4); sfx('good');
  notify(`${m.name} 生下了宝宝「${b.name}」，+${cc} 保育点数`, 'heart', 'good', b);
  if (b.morph) { G.stats.morphs++; emit('morph', b); }
  emit('birth', b); emit('animals');
}

function dailyTick() {
  let salary = 0, upkeep = 0;
  for (const s of G.staff) salary += STAFF[s.role].salary;
  for (const b of G.buildings.values()) upkeep += BUILDINGS[b.type].upkeep || 0;
  upkeep += G.animals.length * 15 + G.habitats.length * 10;
  pay(salary, 'salary'); pay(upkeep, 'upkeep');
  G.cc += Math.round(G.animals.filter((a) => a.welfare >= 80).length * 0.5);
  if (G.promo > 0) G.promo--; if (G.smear > 0) G.smear--;
  for (const a of [...G.animals]) {
    const r = a.daily();
    if (r === 'birth') birth(a);
    if (r === 'old') { notify(`${a.name} 在睡梦中安静地离开了，陪伴了大家 ${G.day - a.met} 天`, 'heart', 'info'); a.dispose(); G.animals.splice(G.animals.indexOf(a), 1); }
  }
  const f = G.fin, inc = f.entry + f.shop + f.other, exp = f.build + f.animals + f.salary + f.upkeep;
  G.finHistory.push({ day: G.day - 1, ...f, inc, exp, guests: G.guestsToday || 0 }); if (G.finHistory.length > 30) G.finHistory.shift();
  notify(`第 ${G.day - 1} 天：收入 $${Math.round(inc).toLocaleString()}，支出 $${Math.round(exp).toLocaleString()}`, 'chart', inc >= exp ? 'good' : 'info');
  G.guestsToday = 0; resetFin();
  if (G.money < 0) notify('资金为负，试试降低开支或调整票价', 'coin', 'bad');
  if ((G.day - 1) % 6 === 0) notify(`${SEASONS[seasonOf()].name}天到了`, ['leaf', 'sun', 'leaf', 'snow'][seasonOf()], 'info');
  emit('day');
}

// ---------- 天气 ----------
const POOL = [['sunny', 'sunny', 'cloudy', 'rain', 'fog', 'sunny'], ['sunny', 'sunny', 'cloudy', 'rain', 'storm', 'sunny'], ['sunny', 'cloudy', 'cloudy', 'rain', 'fog', 'sunny'], ['snow', 'snow', 'cloudy', 'sunny', 'snow', 'fog']];
export function setWeather(k, hours = 5) {
  const w = WEATHERS[k], was = SKY.rainT; G.weather = k; G.weatherT = hours;
  SKY.cloudT = w.cloud; SKY.rainT = w.rain || 0; SKY.snowT = w.snow || 0; SKY.fogT = w.fog || 0;
  if (was > 0.2 && k === 'sunny' && W.night < 0.3) { SKY.rainbowT = 1; setTimeout(() => { SKY.rainbowT = 0; }, 45000); }
}
export function applySeason(snap = false) {
  const s = seasonOf(), p = ((G.day - 1) % 6 + G.hour / 24) / 6;
  const au = s === 2 ? clamp(p * 2.4, 0, 1) : s === 3 ? clamp(1 - p * 4, 0, 1) * 0.8 : 0, sp = s === 0 ? 1 - p * 0.5 : 0, sn = s === 3 ? clamp(p * 3, 0, 0.85) : s === 0 ? clamp(0.4 - p * 3, 0, 1) * (G.day > 6 ? 1 : 0) : 0;
  const k = snap ? 1 : 0.02; U.uAutumn.value += (au - U.uAutumn.value) * k; U.uSpring.value += (sp - U.uSpring.value) * k; W.snowGround = sn; if (snap) U.uSnow.value = sn;
}
function weatherTick(gh, dt) {
  G.weatherT -= gh;
  if (G.weatherT <= 0 && !G.weatherLock) { const p = POOL[seasonOf()]; let k = p[Math.floor(Math.random() * p.length)]; if (k === 'fog' && (G.hour > 9 || G.hour < 4)) k = 'cloudy'; if (k === 'rain' && G.weather === 'storm') k = 'sunny'; setWeather(k, k === 'storm' ? 2.5 : k === 'fog' ? 2.5 : 3 + Math.random() * 6); }
  if (SKY.rain > 0.75) { thunderT -= dt; if (thunderT < 0) { thunderT = 6 + Math.random() * 12; SKY.flash = 1; setTimeout(() => sfx('thunder'), 350 + Math.random() * 900); } }
  SKY.moonPhase = moonPhase(); SKY.auroraT = seasonOf() === 3 && G.day % 3 === 0 && SKY.cloud < 0.6 ? 1 : 0;
  rainWas = SKY.rain;
}

export function simUpdate(dt) {
  const sdt = dt * (G.mode === 'scene' ? Math.min(1, G.speed || 1) : G.speed);
  if (sdt <= 0) return { sdt: 0, gh: 0 };
  G.time += sdt;
  const gh = G.freeze ? 0 : sdt / secPerHour(G.hour);
  G.hour += gh;
  if (G.hour >= 24) { G.hour -= 24; G.day++; dailyTick(); }
  const hr = Math.floor(G.hour);
  if (hr !== hourMark) { hourMark = hr; computeRating(); emit('hour', hr); }
  weatherTick(gh, dt);
  if (isOpen() && G.hour < 17) { spawnAcc += spawnRate() * gh; while (spawnAcc >= 1) { spawnAcc -= 1; if (G.guests.length < maxGuests()) { G.guests.push(new Guest()); G.guestsToday = (G.guestsToday || 0) + 1; } } }
  slowT -= sdt; if (slowT <= 0) { slowT = 1.5; updateWelfare(); applySeason(); emit('slow'); }
  return { sdt, gh };
}

export function entitiesUpdate(sdt, gh, dt) {
  // 高倍速时拆成小步，保证移动稳定
  const n = Math.max(1, Math.ceil(sdt / 0.055)), s = sdt / n, g = gh / n;
  for (let q = 0; q < n && sdt > 0; q++) {
    for (const a of G.animals) a.update(s, g);
    for (let i = G.guests.length - 1; i >= 0; i--) { const u = G.guests[i]; if (u.update(s, g) === 'remove') { u.dispose(); G.guests.splice(i, 1); } }
    for (const t of G.staff) t.update(s);
  }
  for (const c of G.npcs) c.update(dt);
  for (const b of G.buildings.values()) if (b.ball) { if (b.playT > 0) { b.playT -= sdt; b.ball.position.y = Math.abs(Math.sin(G.time * 5)) * 0.5; b.ball.rotation.x += sdt * 3; } else b.ball.position.y *= 0.9; }
  updateLamps(Math.max(W.night, SKY.rain > 0.6 ? 0.5 : 0));
}
