// 声音全部由 WebAudio 实时合成：环境（鸟鸣、风、雨、虫鸣）、动物叫声、界面音、生成式配乐
import { G } from '../game/state.js';

let ac = null, master, musicBus, ambBus, sfxBus, rev, noiseBuf;
export const VOL = { music: 0.55, amb: 0.7, sfx: 0.8 };
const listener = { x: 0, z: 0, r: 30 };
const LS = 'wildzoo_vol';
try { Object.assign(VOL, JSON.parse(localStorage.getItem(LS) || '{}')); } catch { /* 忽略 */ }

export function initAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ac = new AC();
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3; comp.connect(ac.destination);
  master = gain(0.9, comp); musicBus = gain(VOL.music, master); ambBus = gain(VOL.amb, master); sfxBus = gain(VOL.sfx, master);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate); const d = noiseBuf.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = b * 0.6 + w * 0.4; d[i] = w * 0.5 + b * 0.5; }
  const ir = ac.createBuffer(2, ac.sampleRate * 2.6, ac.sampleRate); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / q.length, 3.2); }
  rev = ac.createConvolver(); rev.buffer = ir; const rg = gain(0.5, master); rev.connect(rg);
  startAmbience(); nextBar = ac.currentTime + 1.5;
}
export function setVol(k, v) { VOL[k] = v; try { localStorage.setItem(LS, JSON.stringify(VOL)); } catch { /* 忽略 */ } if (ac) ({ music: musicBus, amb: ambBus, sfx: sfxBus })[k].gain.setTargetAtTime(v, ac.currentTime, 0.1); }
const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
function osc(type, f, t0, dur, vol, to, o = {}) {
  const s = ac.createOscillator(), g = ac.createGain(); s.type = type; s.frequency.setValueAtTime(f, t0);
  if (o.to) s.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + (o.slide || dur));
  if (o.vib) { const l = ac.createOscillator(), lg = gain(o.vib[1]); l.frequency.value = o.vib[0]; l.connect(lg); lg.connect(s.frequency); l.start(t0); l.stop(t0 + dur + 0.1); }
  g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(vol, t0 + (o.att ?? 0.01)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); s.connect(g); g.connect(to); s.start(t0); s.stop(t0 + dur + 0.05); return s;
}
function noise(t0, dur, f, q, vol, to, o = {}) { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noiseBuf; s.loop = true; b.type = o.type || 'bandpass'; b.frequency.setValueAtTime(f, t0); if (o.to) b.frequency.exponentialRampToValueAtTime(o.to, t0 + dur); b.Q.value = q; g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(vol, t0 + (o.att ?? 0.02)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur); s.connect(b); b.connect(g); g.connect(to); s.start(t0, Math.random() * 2); s.stop(t0 + dur + 0.05); }

// ---------- 界面与事件 ----------
export function sfx(k) {
  if (!ac) return; const t = ac.currentTime, B = sfxBus;
  if (k === 'click') { osc('sine', 660, t, 0.07, 0.09, B, { to: 880 }); } else if (k === 'open') { osc('sine', 420, t, 0.16, 0.08, B, { to: 700 }); } else if (k === 'build') { noise(t, 0.12, 300, 1.2, 0.4, B); osc('triangle', 170, t, 0.14, 0.22, B, { to: 90 }); noise(t + 0.09, 0.1, 900, 2, 0.16, B); } else if (k === 'plant') { noise(t, 0.2, 2200, 1, 0.16, B, { to: 900 }); osc('sine', 520, t + 0.04, 0.12, 0.06, B, { to: 760 }); } else if (k === 'coin') { osc('triangle', 1180, t, 0.09, 0.07, B); osc('triangle', 1760, t + 0.06, 0.22, 0.07, B); } else if (k === 'bad') { osc('triangle', 260, t, 0.16, 0.13, B, { to: 190 }); osc('triangle', 200, t + 0.13, 0.22, 0.13, B, { to: 140 }); } else if (k === 'good') { [523, 659, 784, 1047].forEach((f, i) => osc('triangle', f, t + i * 0.075, 0.42, 0.085, B)); } else if (k === 'shutter') { noise(t, 0.045, 3200, 1.4, 0.5, B); noise(t + 0.09, 0.06, 2100, 1.4, 0.42, B); } else if (k === 'step') { noise(t, 0.07, 380 + Math.random() * 260, 1.1, 0.085, B); } else if (k === 'heart') { osc('sine', 740, t, 0.16, 0.09, B, { to: 990 }); osc('sine', 1110, t + 0.11, 0.32, 0.08, B); } else if (k === 'page') { noise(t, 0.28, 1500, 0.8, 0.15, B, { to: 4200 }); } else if (k === 'type') { osc('sine', 330 + Math.random() * 70, t, 0.045, 0.022, B); } else if (k === 'thunder') { noise(t, 3.4, 190, 0.6, 1.25, B, { type: 'lowpass', to: 45, att: 0.03 }); noise(t + 0.2, 2.2, 700, 0.5, 0.3, B, { to: 120 }); } else if (k === 'moon') { [659, 988, 1319, 1976].forEach((f, i) => { osc('sine', f, t + i * 0.16, 2.6, 0.055, B, { att: 0.05 }); osc('sine', f, t + i * 0.16, 2.6, 0.05, rev, { att: 0.05 }); }); } else if (k === 'fanfare') { [[392, 0], [523, 0.14], [659, 0.28], [784, 0.42], [1047, 0.62]].forEach(([f, d]) => { osc('triangle', f, t + d, 0.85, 0.12, B); osc('sine', f / 2, t + d, 0.8, 0.08, B); osc('triangle', f, t + d, 0.8, 0.07, rev); }); }
}

// ---------- 动物叫声 ----------
export function cry(sp, x, z, pitch = 1) {
  if (!ac) return; const d = Math.hypot(x - listener.x, z - listener.z), v = Math.max(0, 1 - d / Math.max(26, listener.r * 1.6)); if (v < 0.03) return;
  const g = gain(v * v * 0.85, sfxBus), p = ac.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, (x - listener.x) / 30)); const w = gain(0.35); p.connect(g); p.connect(w); w.connect(rev); const t = ac.currentTime + 0.02, P = pitch, B = p;
  const form = (f, q, vol) => { const b = ac.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const a = gain(vol, B); b.connect(a); return b; };
  switch (sp) {
    case 'lion': case 'tiger': { const n = sp === 'lion' ? 3 : 1; for (let i = 0; i < n; i++) { const s = t + i * 0.75, k = 1 - i * 0.22, L = sp === 'lion' ? 0.95 - i * 0.2 : 1.35; const A = form(420 * P, 1.4, 1.4 * k), C = form(900 * P, 2, 0.7 * k); for (const q of [A, C]) { osc('sawtooth', 92 * P, s, L, 0.7, q, { to: 58 * P, vib: [24, 16], att: 0.14 }); osc('sawtooth', 97 * P, s, L, 0.5, q, { to: 61 * P, vib: [31, 11], att: 0.14 }); } noise(s, L, 300 * P, 0.8, 0.42 * k, B, { to: 160, att: 0.12 }); } break; }
    case 'elephant': case 'aman': { const f = form(1500 * P, 0.9, 0.8), f2 = form(850 * P, 1.4, 0.7); for (const q of [f, f2]) { osc('sawtooth', 330 * P, t, 1.25, 0.55, q, { to: 560 * P, slide: 0.42, vib: [28, 38], att: 0.07 }); osc('sawtooth', 338 * P, t, 1.2, 0.35, q, { to: 548 * P, slide: 0.5, vib: [23, 30], att: 0.07 }); } noise(t, 1.0, 1700, 0.8, 0.17, B); break; }
    case 'zebra': for (let i = 0; i < 5; i++) { osc('sawtooth', (760 - i * 25) * P, t + i * 0.17, 0.09, 0.14, form(1300, 2, 0.8), { to: 520 * P }); osc('sawtooth', 430 * P, t + i * 0.17 + 0.085, 0.07, 0.11, form(900, 2, 0.8), { to: 640 * P }); } break;
    case 'hippo': for (let i = 0; i < 5; i++) osc('sawtooth', 74 * P, t + i * 0.2 + (i ? 0.35 : 0), i ? 0.15 : 0.5, 0.65, form(230, 1.5, 1.4), { to: 58 * P, vib: [19, 8] }); break;
    case 'rhino': noise(t, 0.45, 260, 1.3, 0.55, B, { to: 150 }); osc('sawtooth', 130 * P, t + 0.1, 0.4, 0.3, form(420, 2, 1), { to: 90 }); break;
    case 'polarbear': case 'panda': { const b = sp === 'panda' ? 2.6 : 1; for (let i = 0; i < (b > 1 ? 3 : 1); i++) osc('sawtooth', 100 * b * P, t + i * 0.26, b > 1 ? 0.22 : 0.9, 0.42, form(480 * b, 1.6, 1), { to: 66 * b * P, vib: [18, 10 * b], att: 0.05 }); break; }
    case 'penguin': for (let i = 0; i < 7; i++) osc('sawtooth', (430 + (i % 2) * 90) * P, t + i * 0.115, 0.095, 0.2, form(1150, 2.4, 0.9), { to: 360 * P, vib: [42, 40] }); break;
    case 'flamingo': for (let i = 0; i < 4; i++) osc('square', (300 + Math.random() * 60) * P, t + i * 0.19, 0.12, 0.1, form(900, 2, 0.9), { to: 240 * P }); break;
    case 'peacock': for (let i = 0; i < 2; i++) osc('sawtooth', 620 * P, t + i * 0.72, 0.6, 0.18, form(1500, 1.2, 0.9), { to: 1080 * P, slide: 0.3, vib: [7, 14], att: 0.06 }); break;
    case 'deer': case 'moondeer': osc('triangle', 760 * P, t, 0.55, 0.16, B, { to: 1120 * P, slide: 0.18, vib: [9, 22], att: 0.05 }); break;
    case 'snowleopard': osc('triangle', 880 * P, t, 0.5, 0.13, B, { to: 1280 * P, slide: 0.2, vib: [14, 26], att: 0.04 }); osc('triangle', 960 * P, t + 0.42, 0.5, 0.11, B, { to: 700 * P }); break;
    case 'capybara': for (let i = 0; i < 4; i++) osc('sine', 1050 * P, t + i * 0.14, 0.085, 0.13, B, { to: 1650 * P }); break;
    case 'redpanda': for (let i = 0; i < 5; i++) osc('triangle', 1350 * P, t + i * 0.1, 0.075, 0.09, B, { to: 1850 * P }); break;
    case 'kangaroo': for (let i = 0; i < 3; i++) noise(t + i * 0.18, 0.11, 820, 3, 0.34, B, { to: 500 }); break;
    case 'giraffe': osc('sine', 88 * P, t, 1.7, 0.34, B, { vib: [4, 5], att: 0.3 }); osc('sine', 176 * P, t, 1.6, 0.1, B, { att: 0.3 }); break;
    default: osc('triangle', 500 * P, t, 0.3, 0.1, B, { to: 700 });
  }
}

// ---------- 环境声 ----------
const amb = {};
function startAmbience() {
  const loop = (type, f, q) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = gain(0, ambBus); s.buffer = noiseBuf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b); b.connect(g); s.start(); return { g, b }; };
  amb.wind = loop('bandpass', 420, 0.5); amb.rain = loop('highpass', 1400, 0.3); amb.rain2 = loop('bandpass', 520, 0.5); amb.crowd = loop('bandpass', 620, 0.9);
}
let birdT = 1, insT = 0, windP = 0;
export function updateAudio(dt, E) {
  if (!ac || ac.state !== 'running') return;
  listener.x = E.x; listener.z = E.z; listener.r = E.r; const t = ac.currentTime; windP += dt;
  const set = (a, v) => a.g.gain.setTargetAtTime(v, t, 0.6);
  set(amb.wind, 0.035 + 0.03 * Math.sin(windP * 0.4) + E.rain * 0.10 + E.high * 0.05); amb.wind.b.frequency.setTargetAtTime(330 + 180 * Math.sin(windP * 0.23), t, 0.8);
  set(amb.rain, E.rain * 0.16); set(amb.rain2, E.rain * 0.14); set(amb.crowd, Math.min(0.05, E.guests * 0.0011));
  birdT -= dt;
  if (birdT < 0) { birdT = E.night > 0.5 || E.rain > 0.3 ? 9 : 0.9 + Math.random() * 3.2 * (E.hour < 9 ? 0.55 : 1); if (E.night < 0.5 && E.rain < 0.4) bird(); else if (E.night > 0.6 && Math.random() < 0.5 && E.rain < 0.2) { const q = ac.createStereoPanner(); q.pan.value = Math.random() * 1.6 - 0.8; q.connect(ambBus); q.connect(rev); osc('sine', 390, t, 0.38, 0.045, q, { att: 0.06 }); osc('sine', 340, t + 0.55, 0.75, 0.05, q, { att: 0.08 }); } }
  insT -= dt; if (insT < 0 && E.night > 0.5 && E.rain < 0.25 && !E.snow) { insT = 0.55 + Math.random() * 0.5; const q = ac.createStereoPanner(); q.pan.value = Math.random() * 1.8 - 0.9; q.connect(ambBus); for (let i = 0; i < 4; i++) osc('sine', 4300 + Math.random() * 250, t + i * 0.055, 0.045, 0.012, q); }
  music(E);
}
function bird() {
  const t = ac.currentTime, q = ac.createStereoPanner(), g = gain(0.3 + Math.random() * 0.7, q); q.pan.value = Math.random() * 1.8 - 0.9; q.connect(ambBus); q.connect(rev); const b = 2100 + Math.random() * 1900, k = Math.floor(Math.random() * 4);
  if (k === 0) for (let i = 0; i < 3 + Math.random() * 4; i++) osc('sine', b, t + i * 0.13, 0.09, 0.05, g, { to: b * 1.3 }); else if (k === 1) { osc('sine', b * 1.2, t, 0.24, 0.05, g, { to: b * 0.8 }); osc('sine', b, t + 0.28, 0.2, 0.045, g, { to: b * 1.15 }); } else if (k === 2) for (let i = 0; i < 9; i++) osc('sine', b * (1 + (i % 2) * 0.12), t + i * 0.055, 0.045, 0.035, g); else osc('sine', b * 0.8, t, 0.5, 0.045, g, { to: b * 0.95, vib: [22, 160] });
}

// ---------- 生成式配乐：五声音阶、随昼夜与剧情变化 ----------
let nextBar = 0, bar = 0; export const MUSIC = { mood: 'day' };
const SC = { day: { root: 60, sc: [0, 2, 4, 7, 9], ch: [[0, 4, 7], [-3, 0, 4], [-5, -1, 2], [-7, -3, 0]], bpm: 76 }, dusk: { root: 57, sc: [0, 3, 5, 7, 10], ch: [[0, 3, 7], [-4, 0, 3], [-2, 3, 5], [-5, -2, 2]], bpm: 64 }, night: { root: 57, sc: [0, 2, 3, 7, 10], ch: [[0, 7, 14], [-4, 3, 8], [-2, 5, 10], [-7, 0, 7]], bpm: 52 }, tense: { root: 50, sc: [0, 3, 5, 6, 10], ch: [[0, 3, 7], [-2, 1, 5], [-4, 0, 3], [-5, -1, 2]], bpm: 88 }, moon: { root: 64, sc: [0, 2, 4, 6, 9, 11], ch: [[0, 7, 11], [-3, 4, 9], [-5, 2, 6], [-1, 6, 9]], bpm: 50 }, warm: { root: 62, sc: [0, 2, 4, 7, 9], ch: [[0, 4, 7], [-5, -1, 2], [-3, 0, 4], [-7, -3, 0]], bpm: 62 } };
const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);
let mel = 2;
function pluck(n, t, v, dur = 1.6) { const f = hz(n), lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(f * 6, t); lp.frequency.exponentialRampToValueAtTime(f * 1.6, t + 0.5); const a = gain(1, musicBus), w = gain(0.5, rev); lp.connect(a); lp.connect(w); osc('triangle', f, t, dur, v, lp, { att: 0.006 }); osc('sine', f * 2, t, dur * 0.5, v * 0.28, lp, { att: 0.004 }); }
function pad(ns, t, dur, v) { const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; const g = gain(0, musicBus), w = gain(0.35, rev); lp.connect(g); lp.connect(w); g.gain.setValueAtTime(1, t); for (const n of ns) for (const d of [-0.06, 0.06]) { const s = ac.createOscillator(), a = ac.createGain(); s.type = 'sawtooth'; s.frequency.value = hz(n + d); a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(v, t + dur * 0.35); a.gain.linearRampToValueAtTime(0.0001, t + dur * 1.15); s.connect(a); a.connect(lp); s.start(t); s.stop(t + dur * 1.2); } }
function music(E) {
  if (VOL.music < 0.01) { nextBar = Math.max(nextBar, ac.currentTime + 0.5); return; }
  if (ac.currentTime < nextBar - 0.3) return;
  const mood = G.music || (E.night > 0.6 ? 'night' : E.hour > 17 || E.hour < 7 ? 'dusk' : 'day'), M = SC[mood] || SC.day, beat = 60 / M.bpm, L = beat * 4, t = Math.max(nextBar, ac.currentTime + 0.05), ch = M.ch[Math.floor(bar / 2) % 4];
  pad(ch.map((n) => M.root - 12 + n), t, L, mood === 'tense' ? 0.012 : 0.0085); if (bar % 2 === 0) osc('sine', hz(M.root - 24 + ch[0]), t, L * 1.6, 0.085, musicBus, { att: 0.15 });
  const rest = Math.floor(bar / 8) % 3 === 2;
  if (!rest || mood === 'moon') { const steps = mood === 'night' || mood === 'moon' ? [0, 1.5, 3] : [0, 1, 1.5, 2.5, 3, 3.5]; for (const s of steps) { if (Math.random() < 0.28) continue; mel = Math.max(-1, Math.min(8, mel + Math.floor(Math.random() * 5) - 2)); const n = M.sc.length, o = Math.floor(mel / n), i = ((mel % n) + n) % n; pluck(M.root + 12 * o + M.sc[i], t + s * beat + Math.random() * 0.012, 0.052 + Math.random() * 0.02, 1.8); } } else for (let i = 0; i < 4; i++) pluck(M.root + ch[i % 3] + (i === 3 ? 12 : 0), t + i * beat, 0.03, 2);
  if (mood === 'tense') for (let i = 0; i < 4; i++) osc('sine', 55, t + i * beat, 0.24, 0.16, musicBus, { to: 38 });
  bar++; nextBar = t + L;
}
