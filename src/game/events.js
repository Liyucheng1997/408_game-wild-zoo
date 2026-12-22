// 随机事件：每隔几天发生一次，选择会带来不同后果
import { G, on, notify, earn, pay } from './state.js';
import { setWeather } from './sim.js';
import { Guest } from '../entities/guest.js';
import { portrait } from './npc.js';
import { sfx } from '../audio/audio.js';
import { SPECIES } from '../data/defs.js';

const $ = (s) => document.querySelector(s), pick = (a) => a[Math.floor(Math.random() * a.length)], wel = (v) => { for (const a of G.animals) a.welfare = Math.max(5, Math.min(100, a.welfare + v)); }, sat = (v) => { for (let i = 0; i < 12; i++) G.satSamples.push(Math.max(0, Math.min(100, G.satisfaction + v))); while (G.satSamples.length > 60) G.satSamples.shift(); };
const EV = [
  { id: 'heat', who: 'zhou', ex: 'stern', t: '热浪预警', if: () => Math.floor((G.day - 1) / 6) % 4 === 1, d: '广播里说这两天有三十九度。老周想给每个围场加冰块和遮阳布。', o: [['买，按最好的买', '花费 $1,800', () => { pay(1800, 'upkeep'); wel(9); return '动物们围着冰块趴了一下午，谁都不肯挪窝。'; }], ['多开几次水管就好', '动物会有点难受', () => { wel(-7); return '傍晚的时候，老周一个人拖着水管走了一圈又一圈。'; }]] },
  { id: 'press', who: 'mayor', ex: 'smile', t: '记者想来拍一期节目', d: '电视台听说了你的园子，想跟拍一整天。他们问，能不能让动物“配合一下”。', o: [['可以拍，但不打扰动物', '三天内客流增加', () => { G.promo = 3; return '节目播出时，画面里有整整四十秒，只是水豚在发呆。收视率出奇地好。'; }], ['安排一些互动表演', '收入 $4,000，动物不开心', () => { earn(4000, 'other'); wel(-12); return '摄制组很满意。阿蔓一整天都背对着镜头。'; }], ['婉拒', '安静也是一种选择', () => { G.cc += 8; wel(3); return '你关上大门，继续给小鹿换水。'; }]] },
  { id: 'group', who: 'man', ex: 'happy', t: '小满全班要来春游', d: '“老师说可以带三十个小朋友！门票可以便宜一点点吗？”', o: [['孩子们免费', '满意度提升，保育点 +12', () => { G.cc += 12; sat(22); for (let i = 0; i < 14; i++) setTimeout(() => G.guests.length < 90 && G.guests.push(new Guest()), i * 350); return '三十张画贴满了售票亭的窗户。其中八张画的是便便。'; }], ['打个五折', '收入 $900', () => { earn(900, 'entry'); sat(8); return '老师认真数了三遍人头，一个都没少。'; }]] },
  { id: 'feed', who: 'lin', ex: 'stern', t: '有人往围栏里扔零食', d: '林夏拎着一袋薯片站在你面前，脸色很难看。', o: [['请他离园，立告示牌', '花费 $300，卫生改善', () => { pay(300, 'upkeep'); wel(4); return '告示牌是林夏写的：“它不需要薯片，你也不太需要。”'; }], ['请他来当一天志愿者', '满意度提升', () => { sat(12); G.cc += 6; return '那位先生铲了一天草料，走的时候给每只动物都道了歉。'; }]] },
  { id: 'donor', who: 'gran', ex: 'smile', t: '一封没有署名的汇款单', if: () => !G.story?.f?.end, d: '附言只有一句话：“1991 年欠的一张门票。”金额是 $5,000。', o: [['收下，用在动物身上', '资金 +$5,000', () => { earn(5000, 'other'); return '你把汇款单夹进了奶奶的日记里。'; }], ['转捐给野保站', '保育点 +35', () => { G.cc += 35; return '林夏盯着数字看了很久，小声说了句谢谢。'; }]] },
  { id: 'dark', who: 'zhou', ex: 'wow', t: '园区停电', d: '线路老化，今晚全园没电。老周翻出了一箱旧灯笼。', o: [['办一场灯笼夜游', '花费 $600，满意度大涨', () => { pay(600, 'upkeep'); sat(26); G.promo = Math.max(G.promo || 0, 2); return '没有人抱怨。大家提着灯笼，走得很慢，说话很轻。'; }], ['提前闭园抢修', '花费 $1,200', () => { pay(1200, 'upkeep'); return '凌晨两点，灯亮了。值夜的猫头鹰叫了一声，像是在抗议。'; }]] },
  { id: 'intern', who: 'lin', ex: 'happy', t: '兽医学院的实习生', d: '五个学生想来实习一周，不要工资，只要管饭。', o: [['欢迎，汉堡管够', '全园动物做一次体检', () => { pay(400, 'upkeep'); let n = 0; for (const a of G.animals) if (a.sick) { a.sick = null; n++; } wel(5); return n ? `他们一口气治好了 ${n} 只动物，然后在汉堡店睡着了。` : '体检结果全部健康。最激动的是那五个学生。'; }], ['现在人手够了', '', () => '他们在留言簿上画了一只很小的长颈鹿。']] },
  { id: 'name', who: 'man', ex: 'love', t: '给动物办生日会', if: () => G.animals.length > 4, d: () => { const a = pick(G.animals.filter((q) => !q.story)) || G.animals[0]; EV.cur = a; return `“今天是${a.name}的生日！我算过的！”小满举着一个胡萝卜蛋糕。`; }, o: [['一起唱歌', '羁绊提升', () => { const a = EV.cur; a.addBond(18); a.needs.fun = 100; a.emote.show('gift', 5); return `${a.name}（${SPECIES[a.species].name}）吃掉了蛋糕、蜡烛，和小满的半截袖子。`; }], ['办成园区活动', '花费 $500，满意度提升', () => { pay(500, 'upkeep'); sat(16); EV.cur.addBond(8); return '七十多个陌生人一起唱了生日歌，跑调跑得很整齐。'; }]] },
  { id: 'storm', who: 'zhou', ex: 'stern', t: '台风外围要扫过山谷', d: '还有两个小时。老周已经穿好了雨衣。', o: [['全员加固围栏', '花费 $1,000', () => { pay(1000, 'upkeep'); setWeather('storm', 5); return '风很大。每一扇小屋的门后面，都坐着一个人。'; }], ['先把动物赶进小屋', '动物安全，植物受损', () => { setWeather('storm', 5); wel(2); sat(-6); return '树倒了三棵，动物一只没少。老周说，值。'; }]] },
];
const used = [];
export function showEvent(e) {
  const m = $('#modal'), c = $('#mcard'); c.className = 'lg-card hi mcard'; m.classList.remove('hidden'); m.dataset.lock = 1; const s = G.speed; G.speed = 0; G.lock++; const d = typeof e.d === 'function' ? e.d() : e.d; sfx('open');
  c.innerHTML = `<div class="ev"><img src="${portrait(e.who, e.ex)}" alt=""><h2>${e.t}</h2><p>${d}</p>${e.o.map((o, i) => `<button class="opt" data-e="${i}">${o[0]}${o[1] ? `<small>${o[1]}</small>` : ''}</button>`).join('')}</div>`;
  c.onclick = (q) => { const b = q.target.closest('[data-e]'); if (b) { sfx('click'); const r = e.o[+b.dataset.e][2](); c.innerHTML = `<div class="ev"><img src="${portrait(e.who, 'smile')}" alt=""><p style="margin-top:12px">${r}</p><button class="lg-pill primary" data-ok style="height:40px;padding:0 30px">继续</button></div>`; } else if (q.target.closest('[data-ok]')) { m.classList.add('hidden'); delete m.dataset.lock; G.speed = s || 1; G.lock--; c.onclick = null; } };
}
on('hour', (h) => {
  if (h !== 11 || !G.started || G.lock > 0 || G.mode === 'photo' || !G.story || G.story.ch < 2 || G.day - (G.evDay || 0) < 3 || !$('#modal').classList.contains('hidden')) return;
  const p = EV.filter((e) => !used.includes(e.id) && (!e.if || e.if())); if (!p.length) { used.length = 0; return; } const e = pick(p); used.push(e.id); G.evDay = G.day; showEvent(e);
});
on('morph', (a) => notify(`罕见毛色！${a.name} 会吸引更多游客专程来看`, 'dna', 'good', a));
export { EV };
