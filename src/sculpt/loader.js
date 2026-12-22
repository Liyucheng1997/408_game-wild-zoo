// 模型加载：优先读 IndexedDB 缓存，否则分发给多个 Worker 雕刻
import { installGeometry, isBuilt } from './creature.js';
import { SPECS } from './species.js';

export const MODEL_VERSION = 'm1';
const DB = 'wildzoo-models';

function openDB() {
  return new Promise((res) => {
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('g');
      r.onsuccess = () => res(r.result);
      r.onerror = () => res(null);
    } catch { res(null); }
  });
}
const get = (db, k) => new Promise((res) => { const q = db.transaction('g').objectStore('g').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(null); });
const put = (db, k, v) => { try { db.transaction('g', 'readwrite').objectStore('g').put(v, k); } catch { /* 存不下就算了 */ } };

const sexes = (k) => (SPECS[k].dimorphic ? ['F', 'M'] : ['F']);
export function jobsFor(keys) { return keys.flatMap((k) => sexes(k).flatMap((sex) => [0, 1].map((lod) => ({ key: k, sex, lod })))); }

export async function loadModels(keys, onProgress = () => {}) {
  const jobs = jobsFor(keys).filter((j) => !isBuilt(j.key, j.sex, j.lod));
  const total = jobs.length;
  let done = 0;
  const tick = (k) => onProgress(++done / total, k);
  if (!total) return;
  const db = import.meta.env.DEV ? null : await openDB();
  const miss = [];
  if (db) {
    await Promise.all(jobs.map(async (j) => { const o = await get(db, MODEL_VERSION + j.key + j.sex + j.lod); if (o) { installGeometry(j.key, j.sex, j.lod, o); tick(j.key); } else miss.push(j); }));
  } else miss.push(...jobs);
  if (!miss.length) return;
  const n = Math.min(miss.length, Math.max(2, Math.min(8, (navigator.hardwareConcurrency || 4) - 1)));
  // 重活先做，减少尾部等待
  miss.sort((a, b) => a.lod - b.lod);
  await new Promise((resolve, reject) => {
    let left = miss.length;
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      const next = () => { const j = miss.shift(); if (!j) { w.terminate(); return; } w.postMessage(j); };
      w.onerror = (e) => reject(new Error(e.message || 'Worker 启动失败'));
      w.onmessage = (e) => {
        const { key, sex, lod, o, error } = e.data;
        if (error) { reject(new Error(error)); return; }
        if (db) put(db, MODEL_VERSION + key + sex + lod, o);
        installGeometry(key, sex, lod, o);
        tick(key);
        if (--left === 0) resolve();
        next();
      };
      next();
    }
  });
}
