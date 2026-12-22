// 在后台线程里雕刻模型，主线程保持流畅
import { packGeometry } from './creature.js';

self.onmessage = (e) => {
  const { id, key, sex, lod } = e.data;
  try {
    const o = packGeometry(key, sex, lod);
    self.postMessage({ id, key, sex, lod, o }, [...new Set(Object.values(o).map((a) => a.buffer))]);
  } catch (err) { self.postMessage({ id, error: String(err) }); }
};
