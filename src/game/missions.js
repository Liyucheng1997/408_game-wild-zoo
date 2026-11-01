// 任务引导链
import { G, emit, notify, earn } from './state.js';
import { grid } from '../core/grid.js';
import { buildingsOf } from './zoo.js';

const pathCount = () => { let n = 0; for (let k = 0; k < grid.path.length; k++) n += grid.path[k]; return n; };
const speciesCount = () => new Set(G.animals.map((a) => a.species)).size;
const avgW = () => (G.animals.length ? G.animals.reduce((s, a) => s + a.welfare, 0) / G.animals.length : 0);

export const MISSIONS = [
  { t: '铺设道路', d: '选择「道路」工具，从入口向园内拖拽铺设至少 24 格道路。', prog: () => [pathCount(), 24], money: 2000 },
  { t: '第一个栖息地', d: '用「栖息地」工具拖出一块至少 5×5 的围栏区域，并让它的一边紧贴道路（会自动生成大门）。', prog: () => [G.habitats.filter((h) => h.gate && (h.i1 - h.i0 + 1) * (h.j1 - h.j0 + 1) >= 25).length, 1], money: 2500 },
  { t: '迎接动物', d: '打开「动物」面板，领养至少 3 只动物放进栖息地。群居动物要成群饲养哦。', prog: () => [G.animals.length, 3], money: 3000 },
  { t: '照料动物', d: '在栖息地里放置食槽、饮水槽（或挖一片水域）和动物小屋。', prog: () => [G.habitats.some((h) => h.stats && h.stats.feeder.length && (h.stats.trough.length || h.stats.water) && h.stats.shelter.length) ? 1 : 0, 1], money: 2500 },
  { t: '游客服务', d: '在道路旁建造汉堡店、饮品店和洗手间。', prog: () => [['burger', 'drinks', 'restroom'].filter((t) => buildingsOf(t).length).length, 3], money: 2500 },
  { t: '组建团队', d: '在「员工」面板雇佣一名饲养员和一名清洁工。', prog: () => [(G.staff.some((s) => s.role === 'keeper') ? 1 : 0) + (G.staff.some((s) => s.role === 'janitor') ? 1 : 0), 2], money: 1500 },
  { t: '幸福的动物', d: '让所有动物的平均福利达到 75%。点击动物查看它需要什么。', prog: () => [Math.round(avgW()), 75], money: 4000, cc: 20 },
  { t: '人气渐旺', d: '累计接待 80 名游客。', prog: () => [G.guestsTotal, 80], money: 4000 },
  { t: '物种多样性', d: '饲养 3 个不同的物种。', prog: () => [speciesCount(), 3], money: 6000 },
  { t: '新生命', d: '迎来第一只动物宝宝：同一栖息地里有成年雌雄个体，且福利 ≥ 65%。', prog: () => [G.stats.births, 1], money: 3000, cc: 50 },
  { t: '三星动物园', d: '动物园评级达到 3 星。', prog: () => [Math.floor(G.rating * 10) / 10, 3], money: 10000 },
  { t: '野生动物大观园', d: '饲养 6 个不同的物种。', prog: () => [speciesCount(), 6], money: 15000, cc: 50 },
  { t: '世界级动物园', d: '动物园评级达到 4.5 星，成为世界一流的动物园！', prog: () => [Math.floor(G.rating * 10) / 10, 4.5], money: 30000 },
];

export function currentMission() { return MISSIONS[G.missionIdx] || null; }

export function checkMissions() {
  const m = currentMission();
  if (!m) return;
  const [a, b] = m.prog();
  if (a >= b) {
    if (m.money) earn(m.money, 'other');
    if (m.cc) G.cc += m.cc;
    notify(`任务完成：${m.t}！奖励 $${m.money.toLocaleString()}${m.cc ? ' + ' + m.cc + ' 保育点数' : ''}`, '🏆', 'good');
    G.missionIdx++;
    if (G.missionIdx >= MISSIONS.length) notify('恭喜！你完成了全部任务，建成了世界级动物园！可以继续自由经营。', '🎊', 'good');
    emit('mission');
  }
}
