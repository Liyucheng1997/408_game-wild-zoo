// 全局游戏状态与事件总线
export const G = {
  money: 60000, cc: 0, day: 1, hour: 8, speed: 1, entryFee: 18, rating: 0, bestStars: 0, guestsTotal: 0, satisfaction: 60, satSamples: [], nextId: 1,
  habitats: [], buildings: new Map(), foliage: [], animals: [], guests: [], staff: [], litter: [], npcs: [],
  fin: null, finHistory: [], stats: { births: 0, released: 0, sold: 0, cured: 0, photos: 0, fed: 0, morphs: 0 },
  zooName: '野趣动物园', started: false, time: 0,
  weather: 'sunny', weatherT: 6, player: null, mode: 'build', // build 俯视建造 | walk 步行 | photo 相机 | scene 剧情
  story: null, album: [], dex: {}, music: null, lock: 0,
};
export function resetFin() { G.fin = { entry: 0, shop: 0, other: 0, build: 0, animals: 0, salary: 0, upkeep: 0 }; }
resetFin();

const listeners = {};
export function on(e, f) { (listeners[e] ||= []).push(f); }
export function emit(e, d) { for (const f of listeners[e] || []) f(d); }
export function notify(msg, icon = 'bang', kind = 'info', focus = null) { emit('toast', { msg, icon, kind, focus }); }
export const newId = () => G.nextId++;

export function spend(x, cat = 'build') {
  if (G.money < x) { notify('资金不足，还需要 $' + Math.ceil(x - G.money).toLocaleString(), 'coin', 'bad'); return false; }
  G.money -= x; G.fin[cat] = (G.fin[cat] || 0) + x; emit('money'); return true;
}
export function pay(x, cat) { G.money -= x; G.fin[cat] = (G.fin[cat] || 0) + x; emit('money'); }
export function earn(x, cat = 'other') { G.money += x; G.fin[cat] = (G.fin[cat] || 0) + x; emit('money'); }
export function refund(x) { G.money += x; G.fin.build -= x; emit('money'); }

export const isNight = () => G.hour >= 20.5 || G.hour < 6;
export const isOpen = () => G.hour >= 8 && G.hour < 18;
export const seasonOf = (d = G.day) => Math.floor((d - 1) / 6) % 4;
// 月相：每 8 天一个循环，第 5 天满月
export const moonPhase = (d = G.day) => ((d + 3) % 8) / 8;
export const isFullMoon = (d = G.day) => (d + 3) % 8 === 4;
