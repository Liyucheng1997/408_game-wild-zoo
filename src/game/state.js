// 全局游戏状态与事件总线
export const G = {
  money: 60000,
  cc: 0,
  day: 1,
  hour: 8,
  speed: 1,
  entryFee: 18,
  rating: 0,
  bestStars: 0,
  guestsTotal: 0,
  satisfaction: 60,
  satSamples: [],
  nextId: 1,
  habitats: [],
  buildings: new Map(),
  foliage: [],
  animals: [],
  guests: [],
  staff: [],
  litter: [],
  fin: null,
  finHistory: [],
  missionIdx: 0,
  stats: { births: 0, released: 0, sold: 0 },
  zooName: '野趣动物园',
  started: false,
  time: 0,
};

export function resetFin() {
  G.fin = { entry: 0, shop: 0, other: 0, build: 0, animals: 0, salary: 0, upkeep: 0 };
}
resetFin();

const listeners = {};
export function on(evt, fn) { (listeners[evt] ||= []).push(fn); }
export function emit(evt, data) { for (const f of listeners[evt] || []) f(data); }
export function notify(msg, icon = 'ℹ️', kind = 'info', focus = null) { emit('toast', { msg, icon, kind, focus }); }
export const newId = () => G.nextId++;

export const INCOME = ['entry', 'shop', 'other'];

export function spend(x, cat = 'build') {
  if (G.money < x) { notify('资金不足！还需要 $' + Math.ceil(x - G.money).toLocaleString(), '💸', 'bad'); return false; }
  G.money -= x;
  G.fin[cat] = (G.fin[cat] || 0) + x;
  emit('money');
  return true;
}
export function pay(x, cat) { // 强制支出（可为负债）
  G.money -= x;
  G.fin[cat] = (G.fin[cat] || 0) + x;
  emit('money');
}
export function earn(x, cat = 'other') {
  G.money += x;
  G.fin[cat] = (G.fin[cat] || 0) + x;
  emit('money');
}
export function refund(x) {
  G.money += x;
  G.fin.build -= x;
  emit('money');
}

export const isNight = () => G.hour >= 20.5 || G.hour < 6;
export const isOpen = () => G.hour >= 8 && G.hour < 18;
