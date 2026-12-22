// 诊疗：看症状 → 做两项检查 → 选择治疗
import { G, notify, spend, emit } from './state.js';
import { ILLS, EXAMS, CURES } from '../data/defs.js';
import { sfx } from '../audio/audio.js';
import { svg } from '../ui/icons.js';
import { THUMBS } from '../ui/thumbs.js';

const $ = (s) => document.querySelector(s);
export function diagnose(a, o = {}) {
  if (!a?.sick) return Promise.resolve(false);
  const ill = ILLS[a.sick.k]; let left = o.story ? 3 : 2, tries = 0; const seen = {}; if (!o.story && !spend(60, 'upkeep')) return Promise.resolve(false);
  return new Promise((res) => {
    const m = $('#modal'), c = $('#mcard'); m.classList.remove('hidden'); m.dataset.lock = 1; c.className = 'lg-card hi mcard'; G.lock++; const spd = G.speed; if (G.mode !== 'scene') G.speed = 0; let result = null;
    const close = () => { m.classList.add('hidden'); c.innerHTML = ''; c.onclick = null; delete m.dataset.lock; G.lock--; if (G.mode !== 'scene') G.speed = spd || 1; res(result === 'ok'); };
    const draw = () => {
      c.innerHTML = `<div class="mh"><h2>诊治 ${a.name}</h2><small>${a.sp.name} · ${a.stage()}</small></div><div class="vet"><div><img src="${THUMBS['a:' + a.species] || ''}" alt=""><p>${result === 'ok' ? `是${ill.name}。它舒服多了。` : result === 'bad' ? '好像不对症，再想想。' : left ? `还能做 ${left} 项检查` : '根据线索，选一种治疗'}</p></div><div>
        <h3 style="margin-top:0">症状</h3><div class="sy">${ill.sym.map((s) => `<div>${s}</div>`).join('')}${Object.keys(seen).map((k) => `<div class="cl">${EXAMS[k]}：${ill.clue[k]}</div>`).join('')}</div>
        <h3>检查</h3><div class="ex">${Object.entries(EXAMS).map(([k, n]) => `<button class="lg-pill" data-x="${k}" ${seen[k] || !left || result === 'ok' ? 'disabled' : ''}>${n}</button>`).join('')}</div>
        <h3>治疗</h3><div class="ex">${Object.entries(CURES).map(([k, n]) => `<button class="lg-pill ${result === 'ok' && k === ill.cure ? 'cured' : ''} ${seen['!' + k] ? 'wrong' : ''}" data-c="${k}" ${seen['!' + k] || result === 'ok' ? 'disabled' : ''}>${n}</button>`).join('')}</div></div></div>${result === 'ok' ? `<div class="btns" style="justify-content:flex-end"><button class="lg-pill primary" data-ok>${svg('check', 16)}好了</button></div>` : o.story ? '' : '<div class="btns" style="justify-content:flex-end"><button class="lg-pill" data-no>先观察一下</button></div>'}`.replace(/<div class="cl">[^<]*?：undefined<\/div>/g, '');
    };
    c.onclick = (e) => {
      const x = e.target.closest('[data-x]'), q = e.target.closest('[data-c]');
      if (x) { seen[x.dataset.x] = 1; left--; sfx('page'); draw(); } else if (q) { const k = q.dataset.c; if (k === ill.cure) { result = 'ok'; sfx('good'); a.sick = null; a.welfare = Math.min(100, a.welfare + 12); a.emote.show('heart', 3); a.addBond(tries ? 6 : 12); G.stats.cured++; G.cc += 3; emit('cured', a); } else { result = 'bad'; tries++; seen['!' + k] = 1; sfx('bad'); a.welfare = Math.max(5, a.welfare - 5); } draw(); } else if (e.target.closest('[data-ok]')) { sfx('click'); close(); } else if (e.target.closest('[data-no]')) { sfx('click'); notify(`${a.name} 还需要治疗`, 'cross'); close(); }
    }; draw(); sfx('open');
  });
}
