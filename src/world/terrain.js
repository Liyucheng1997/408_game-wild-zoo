// 地形（逐像素混合的地表 + 石板路）、草海、远山、水面
import * as THREE from 'three';
import { N, TILE, HALF, WATER_Y, T, grid, idx } from '../core/grid.js';
import { fbm, smooth, lerp, rng, clamp } from '../core/geom.js';
import { U } from './env.js';

export const EXT = 128;
const SEG = 320, VR = SEG + 1, STEP = (EXT * 2) / SEG;
export const heights = new Float32Array(VR * VR);
const half = new Uint16Array(VR * VR);

export function outerHeight(wx, wz) {
  const d = Math.max(Math.abs(wx), Math.abs(wz)) - HALF;
  if (d <= 0) return 0;
  let h = smooth(3, 40, d) * (2.5 + fbm(wx * 0.03, 0, wz * 0.03, 4, 9) * 24);
  if (wz > HALF - 2) h *= smooth(8, 20, Math.abs(wx));
  return h;
}

function waterFrac(wx, wz) {
  // 双线性 + 噪声扰动，得到自然的岸线
  const n = (fbm(wx * 0.45, 0, wz * 0.45, 2, 6) - 0.5) * 0.9, m = (fbm(wx * 0.45 + 40, 0, wz * 0.45, 2, 7) - 0.5) * 0.9;
  const gx = (wx + n + HALF) / TILE - 0.5, gz = (wz + m + HALF) / TILE - 0.5;
  const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j;
  const w = (a, b) => (a < 0 || b < 0 || a >= N || b >= N ? 0 : grid.terrain[idx(a, b)] === T.WATER ? 1 : 0);
  return lerp(lerp(w(i, j), w(i + 1, j), fx), lerp(w(i, j + 1), w(i + 1, j + 1), fx), fz);
}

function vertexH(ix, iy) {
  const wx = -EXT + ix * STEP, wz = -EXT + iy * STEP;
  if (Math.abs(wx) <= HALF && Math.abs(wz) <= HALF) {
    const f = waterFrac(wx, wz);
    return f > 0 ? -1.75 * smooth(0.12, 0.95, f) : 0;
  }
  return outerHeight(wx, wz);
}

const CELL_GLSL = /* glsl */`
uniform sampler2D uCells, uNoise2, uHeight; uniform float uSnow, uWet, uAutumn, uTime, uSpring;
vec4 cellAt(ivec2 c){ if (c.y > ${N - 1} && c.x > 30 && c.x < 33) return vec4(0.0, 1.0, 0.0, 0.0); if (c.x < 0 || c.y < 0 || c.x > ${N - 1} || c.y > ${N - 1}) return vec4(0.0); return texelFetch(uCells, c, 0); }
float pathMask(vec2 wp){ vec2 g = wp / ${TILE.toFixed(1)} + ${(N / 2).toFixed(1)} - 0.5; ivec2 i = ivec2(floor(g)); vec2 f = fract(g);
  return mix(mix(cellAt(i).g, cellAt(i+ivec2(1,0)).g, f.x), mix(cellAt(i+ivec2(0,1)).g, cellAt(i+ivec2(1,1)).g, f.x), f.y); }
vec3 macroTint(vec2 wp){ float a = texture(uNoise2, wp * 0.006).r, b = texture(uNoise2, wp * 0.021 + 0.3).g; return mix(vec3(0.84, 0.90, 0.80), vec3(1.18, 1.06, 0.94), a) * (0.88 + 0.26 * b); }
`;
export const cellGLSL = CELL_GLSL;

export function buildTerrain(scene) {
  const g = new THREE.PlaneGeometry(EXT * 2, EXT * 2, SEG, SEG);
  g.rotateX(-Math.PI / 2);
  g.deleteAttribute('uv');
  const ht = new THREE.DataTexture(half, VR, VR, THREE.RedFormat, THREE.HalfFloatType);
  ht.magFilter = ht.minFilter = THREE.LinearFilter;
  U.uHeight.value = ht;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  mat.onBeforeCompile = (s) => {
    for (const k of ['uCells', 'uNoise2', 'uHeight', 'uGround', 'uSnow', 'uWet', 'uAutumn', 'uTime', 'uSpring']) s.uniforms[k] = U[k];
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW; precision highp sampler2DArray; uniform sampler2DArray uGround; ${CELL_GLSL}
      float gH = 0.0; float gPud = 0.0; float gPath = 0.0;
      vec4 layer(float l, vec2 p){ vec4 a = texture(uGround, vec3(p * 0.31, l)); vec4 b = texture(uGround, vec3(p.yx * 0.083 + 0.37, l)); return mix(a, b, 0.32); }`)
      .replace('#include <color_fragment>', `
      vec2 wp = vW.xz;
      vec4 n0 = texture(uNoise2, wp * 0.09), n1 = texture(uNoise2, wp * 0.41);
      vec2 wq = wp + (n0.rg - 0.5) * 1.5 + (n1.rg - 0.5) * 0.7;
      vec2 gc = wq / ${TILE.toFixed(1)} + ${(N / 2).toFixed(1)} - 0.5; ivec2 gi = ivec2(floor(gc)); vec2 gf = smoothstep(0.12, 0.88, fract(gc));
      vec4 acc = vec4(0.0); float tw = 0.0;
      for (int k = 0; k < 4; k++) {
        ivec2 o = ivec2(k & 1, k >> 1); float w = (o.x == 1 ? gf.x : 1.0 - gf.x) * (o.y == 1 ? gf.y : 1.0 - gf.y);
        if (w < 0.004) continue;
        float t = floor(cellAt(gi + o).r * 255.0 / 40.0 + 0.5);
        vec4 c = layer(t, wp); if (t < 0.5) { c.rgb *= macroTint(wp) * vec3(0.90, 0.84, 0.92); c.rgb = mix(vec3(dot(c.rgb, vec3(0.3, 0.6, 0.1))), c.rgb, 0.80); } if (t > 3.5 && t < 4.5) c.rgb *= 0.90; float ww = w * (0.12 + c.a * c.a) ; acc += vec4(c.rgb, c.a) * ww; tw += ww;
      }
      acc /= tw;
      float edge = max(abs(wp.x), abs(wp.y)) - ${HALF.toFixed(1)};
      if (edge > 0.0) { vec4 f = layer(6.0, wp), gr = layer(0.0, wp); gr.rgb *= macroTint(wp) * vec3(0.84, 0.76, 0.84); f.rgb *= vec3(0.62, 0.86, 0.55); float m = clamp(smoothstep(0.45, 0.70, texture(uNoise2, wp * 0.017).r) + smoothstep(5.0, 14.0, vW.y) * 0.5, 0.0, 1.0); vec4 o = mix(gr, f, m * 0.62); acc = mix(acc, o, smoothstep(0.0, 1.5, edge)); }
      // 水下渐变为湖床
      float bed = smoothstep(-0.12, -0.55, vW.y);
      vec4 bd = layer(5.0, wp); acc = mix(acc, bd * vec4(0.9, 0.92, 0.88, 1.0), bed * step(edge, 0.0));
      acc.rgb *= mix(1.0, 0.62, smoothstep(-0.05, -0.30, vW.y) * (1.0 - smoothstep(-0.5, -1.2, vW.y) * 0.5));
      // 秋色与积雪
      acc.rgb = mix(acc.rgb, acc.rgb * vec3(1.22, 0.98, 0.62), uAutumn * 0.55 * step(0.0, vW.y + 0.1));
      // 石板路
      float pm = pathMask(wp + (n1.rg - 0.5) * 0.16);
      vec4 pc = layer(7.0, wp * 1.15); pc.rgb *= 0.92 + 0.16 * texture(uNoise2, wp * 0.05).g;
      float pe = smoothstep(0.47, 0.53, pm);
      float curb = smoothstep(0.47, 0.50, pm) * (1.0 - smoothstep(0.575, 0.605, pm));
      float br = texture(uNoise2, wp * 0.9).b; vec3 cc = vec3(0.50, 0.475, 0.42) * (0.72 + 0.5 * br);
      pc.rgb = mix(pc.rgb, cc, curb * 0.85); pc.a = mix(pc.a, 0.62, curb);
      acc.rgb = mix(acc.rgb * mix(1.0, 0.72, smoothstep(0.30, 0.47, pm) * (1.0 - pe)), pc.rgb, pe); acc.a = mix(acc.a, pc.a * 0.85 + 0.1, pe); gPath = pe;
      float sn = uSnow * smoothstep(0.0, 0.35, uSnow * 1.25 - acc.a * 0.55 + n1.b * 0.35 - pe * 0.80) * step(-0.15, vW.y);
      vec4 snw = layer(4.0, wp); acc = mix(acc, snw, clamp(sn, 0.0, 1.0));
      gPud = uWet * smoothstep(0.55, 0.38, texture(uNoise2, wp * 0.045).r + acc.a * 0.18) * step(-0.05, vW.y) * step(vW.y, 0.3);
      acc.rgb *= mix(1.0, 0.62, uWet * (1.0 - clamp(sn, 0.0, 1.0)));
      gH = acc.a * (1.0 - gPud);
      diffuseColor.rgb = pow(acc.rgb, vec3(2.2)) * 1.06;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(0.96, 0.55, uWet), 0.04, gPud);')
      .replace('#include <normal_fragment_maps>', `
      { float fade = 1.0 / (1.0 + length(vViewPosition) * 0.045); float hh = gH * 0.055 * fade;
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
        normal = normalize(abs(det) * normal - sign(det) * (dFdx(hh) * r1 + dFdy(hh) * r2)); }`);
  };
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true;
  m.frustumCulled = false;
  scene.add(m);
  buildMountains(scene);
  return m;
}

function buildMountains(scene) {
  // 远山：环形网格 + 逐像素岩石 / 雪线，被雾气推远
  const rs = 46, as = 300, pos = [], ix = [];
  for (let r = 0; r <= rs; r++) for (let a = 0; a <= as; a++) {
    const t = r / rs, R = 118 + Math.pow(t, 1.6) * 1150, an = (a % as) / as * Math.PI * 2, x = Math.cos(an) * R, z = Math.sin(an) * R;
    const far = smooth(260, 760, R), rid = 1 - Math.abs(fbm(x * 0.0042 + 9, 0, z * 0.0042, 5, 31) * 2 - 1), rid2 = 1 - Math.abs(fbm(x * 0.013, 0, z * 0.013, 4, 8) * 2 - 1);
    let h = r === 0 ? -8 : 7 + fbm(x * 0.012, 0, z * 0.012, 3, 12) * 20 + far * (Math.pow(rid, 2.6) * 150 + rid2 * 26 - 22) - smooth(1050, 1268, R) * 120;
    if (z > 60) h *= lerp(0.28, 1, smooth(30, 260, Math.abs(x)));
    pos.push(x, h, z);
    if (r < rs && a < as) { const k = r * (as + 1) + a; ix.push(k, k + 1, k + as + 1, k + 1, k + as + 2, k + as + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    for (const k of ['uNoise2', 'uSnow', 'uAutumn']) s.uniforms[k] = U[k];
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vN0;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vN0 = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vN0; uniform sampler2D uNoise2; uniform float uSnow, uAutumn;')
      .replace('#include <color_fragment>', `
      float n = texture2D(uNoise2, vW.xz * 0.009).r, m = texture2D(uNoise2, vW.xz * 0.045 + vW.y * 0.02).b, st = texture2D(uNoise2, vec2(vW.x + vW.z, vW.y * 3.0) * 0.012).g; float sl = abs(normalize(vN0).y);
      vec3 forest = mix(vec3(0.055, 0.105, 0.035), vec3(0.13, 0.20, 0.055), n * 0.7 + m * 0.4); forest = mix(forest, vec3(0.34, 0.17, 0.04), uAutumn * 0.55 * smoothstep(0.35, 0.65, n));
      vec3 rock = mix(vec3(0.20, 0.19, 0.19), vec3(0.36, 0.33, 0.30), st * 0.7 + m * 0.3);
      vec3 c = mix(forest, rock, smoothstep(52.0, 88.0, vW.y + (n - 0.5) * 60.0 + (0.8 - sl) * 40.0)); float snow = smoothstep(92.0, 122.0, vW.y + (n - 0.5) * 44.0) * smoothstep(0.42, 0.72, sl + m * 0.25); snow = max(snow, uSnow * smoothstep(0.55, 0.85, sl + n * 0.2) * 0.9);
      diffuseColor.rgb = mix(c, vec3(0.86, 0.90, 0.97), snow);`);
  };
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  scene.add(m);
}

export function refreshTerrain(mesh) {
  const pos = mesh.geometry.attributes.position, first = !mesh.userData.done;
  const lo = first ? 0 : Math.floor((EXT - HALF) / STEP) - 1, hi = first ? SEG : Math.ceil((EXT + HALF) / STEP) + 1;
  for (let iy = lo; iy <= hi; iy++) for (let ix = lo; ix <= hi; ix++) {
    const k = iy * VR + ix, h = vertexH(ix, iy);
    heights[k] = h; half[k] = THREE.DataUtils.toHalfFloat(h); pos.setY(k, h);
  }
  mesh.userData.done = true;
  pos.needsUpdate = true;
  mesh.geometry.computeVertexNormals();
  U.uHeight.value.needsUpdate = true;
}

export function refreshCells(blocked) {
  const t = U.uCells.value, d = t.image.data;
  for (let k = 0; k < N * N; k++) { d[k * 4] = grid.terrain[k] * 40; d[k * 4 + 1] = grid.path[k] ? 255 : 0; d[k * 4 + 2] = grid.occ[k] >= 0 && !(blocked && blocked(k)) ? 255 : 0; d[k * 4 + 3] = grid.hab[k] >= 0 ? 255 : 0; }
  t.needsUpdate = true;
}

export function heightAt(x, z) {
  const fx = (x + EXT) / STEP, fz = (z + EXT) / STEP, ix = Math.floor(fx), iz = Math.floor(fz);
  if (ix < 0 || iz < 0 || ix >= SEG || iz >= SEG) return 0;
  const tx = fx - ix, tz = fz - iz;
  return lerp(lerp(heights[iz * VR + ix], heights[iz * VR + ix + 1], tx), lerp(heights[(iz + 1) * VR + ix], heights[(iz + 1) * VR + ix + 1], tx), tz);
}

// ---------- 草海 ----------
export function buildGrass(scene, count = 70000, R = 40) {
  const blades = 4, pos = [], ix = [], side = [];
  const rr = rng(3);
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * 6.28 + rr() * 1.2, ox = Math.cos(b * 2.4) * 0.10, oz = Math.sin(b * 2.4) * 0.10, h = 0.7 + rr() * 0.5, lean = 0.12 + rr() * 0.22, w = 0.016;
    const dx = Math.cos(a), dz = Math.sin(a), k = pos.length / 3;
    for (let i = 0; i < 3; i++) { const t = i / 3, ww = w * (1 - t * 0.45), fx = ox + -dz * lean * t * t, fz = oz + dx * lean * t * t; pos.push(fx - dx * ww, t * h, fz - dz * ww, fx + dx * ww, t * h, fz + dz * ww); side.push(t, t); }
    pos.push(ox - dz * lean, h, oz + dx * lean); side.push(1);
    ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4, k + 3, k + 5, k + 4, k + 4, k + 5, k + 6);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(side, 1)); g.setIndex(ix);
  const off = new Float32Array(count * 4), rnd = rng(17);
  for (let i = 0; i < count; i++) { off[i * 4] = rnd() * R * 2; off[i * 4 + 1] = rnd() * R * 2; off[i * 4 + 2] = rnd() * 6.28; off[i * 4 + 3] = rnd(); }
  g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4)); g.instanceCount = count;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide });
  mat.onBeforeCompile = (s) => {
    for (const k of ['uCells', 'uNoise2', 'uHeight', 'uSnow', 'uWet', 'uAutumn', 'uTime', 'uSpring', 'uWind', 'uCamXZ', 'uBend']) s.uniforms[k] = U[k];
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float aT; attribute vec4 aOff; varying vec3 vC; varying float vT; uniform float uWind; uniform vec2 uCamXZ; uniform vec3 uBend[8]; ${CELL_GLSL}`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(vec3(0.0, 1.0, 0.0) + vec3(sin(aOff.z), 0.0, cos(aOff.z)) * 0.35);')
      .replace('#include <begin_vertex>', `
      vec2 P = mod(aOff.xy - uCamXZ + ${R.toFixed(1)}, ${(R * 2).toFixed(1)}) - ${R.toFixed(1)}; float dist = length(P); P += uCamXZ;
      vec2 warp = (texture(uNoise2, P * 0.09).rg - 0.5) * 1.5;
      ivec2 cc = ivec2(floor((P + warp) / ${TILE.toFixed(1)} + ${(N / 2).toFixed(1)}));
      bool inside = max(abs(P.x), abs(P.y)) < ${HALF.toFixed(1)};
      vec4 cell = inside ? cellAt(cc) : vec4(0.0); float ty = floor(cell.r * 255.0 / 40.0 + 0.5);
      float big = texture(uNoise2, P * 0.035).r, sc = 0.0; vec3 lo = vec3(0.0), hi = vec3(0.0);
      if (ty < 0.5) { sc = mix(0.15, 0.40, smoothstep(0.3, 0.8, big)); lo = vec3(0.060, 0.092, 0.026); hi = mix(vec3(0.155, 0.235, 0.062), vec3(0.270, 0.320, 0.098), big); }
      else if (ty < 1.5) { sc = mix(0.17, 0.46, smoothstep(0.35, 0.75, big)); lo = vec3(0.20, 0.145, 0.058); hi = mix(vec3(0.44, 0.335, 0.135), vec3(0.58, 0.47, 0.22), aOff.w); }
      else if (ty > 2.5 && ty < 3.5) { sc = aOff.w > 0.86 ? 0.2 : 0.0; lo = vec3(0.14, 0.18, 0.05); hi = vec3(0.34, 0.40, 0.12); }
      if (inside) { float pm = pathMask(P); sc *= 1.0 - smoothstep(0.30, 0.44, pm); ivec2 oc = ivec2(floor(P / ${TILE.toFixed(1)} + ${(N / 2).toFixed(1)})); sc *= 1.0 - cellAt(oc).b; }
      else if (P.y > ${HALF.toFixed(1)} && abs(P.x) < 3.6) sc = 0.0;
      float hgt = texture(uHeight, (P + ${EXT.toFixed(1)}) / ${(EXT * 2).toFixed(1)}).r; if (hgt < -0.06) sc = 0.0;
      sc *= (0.65 + aOff.w * 0.7) * (1.0 - smoothstep(${(R * 0.62).toFixed(1)}, ${(R * 0.98).toFixed(1)}, dist)) * (1.0 - uSnow * 0.55);
      float ca = cos(aOff.z), sa = sin(aOff.z); vec3 q = position; q.xz = mat2(ca, sa, -sa, ca) * q.xz; q.xz *= 1.0 + dist * 0.030; q *= vec3(1.0, sc, 1.0); q.xz *= mix(1.0, sc * 2.4, 0.6);
      float gust = texture(uNoise2, P * 0.018 - uTime * vec2(0.030, 0.018)).r; float w = (sin(uTime * 2.1 + P.x * 0.6 + P.y * 0.4 + aOff.z) * 0.35 + (gust - 0.35) * 2.2) * 0.26 * uWind; q.xz += vec2(0.8, 0.45) * w * aT * aT * sc;
      for (int k = 0; k < 8; k++) { vec2 dd = P - uBend[k].xy; float r = uBend[k].z; float l = length(dd); if (l < r) { float f = 1.0 - l / r; q.xz += dd / max(l, 0.05) * f * 0.28 * aT; q.y *= 1.0 - f * 0.75; } }
      vec3 transformed = vec3(P.x + q.x, hgt + q.y - 0.01, P.y + q.z); if (sc < 0.01) transformed = vec3(0.0, -50.0, 0.0);
      vec3 mt = macroTint(P); hi *= mt; lo *= mt; if (ty < 0.5) hi = mix(vec3(dot(hi, vec3(0.3, 0.6, 0.1))), hi, 0.84); hi = mix(hi, vec3(0.62, 0.36, 0.09), uAutumn * 0.6 * (0.4 + 0.6 * aOff.w)); hi = mix(hi, vec3(0.8, 0.86, 0.95), uSnow * 0.8);
      vC = mix(lo, hi, aT) * mix(1.0, 0.7, uWet) * (0.85 + 0.3 * gust * aT); vT = aT;
      if (ty < 0.5 && aOff.w > 0.995 - uSpring * 0.03 && sc > 0.12) { transformed.y -= q.y * 0.35; vec3 fl = fract(aOff.z * 7.0) < 0.35 ? vec3(0.95, 0.80, 0.18) : fract(aOff.z * 7.0) < 0.7 ? vec3(0.92, 0.92, 0.98) : vec3(0.75, 0.35, 0.80); vC = mix(vC, fl, step(0.6, aT)); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vC; varying float vT;').replace('#include <color_fragment>', 'diffuseColor.rgb = vC * (0.55 + 0.55 * vT);')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.raycast = () => {};
  scene.add(m);
  m.userData.R = R; m.userData.max = count;
  return m;
}

// ---------- 水面 ----------
export function buildWater(scene) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
    vertexShader: `varying vec3 vW; varying vec4 vP;
#include <fog_pars_vertex>

      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition; vP = gl_Position;
#include <fog_vertex>

      }`,
    fragmentShader: `varying vec3 vW; varying vec4 vP; uniform sampler2D uNoise2, uHeight; uniform float uTime, uNight, uWet, uSnow; uniform vec3 uSunDir, uSunCol, uSkyCol, uHorCol; uniform vec3 uBend[8];
#include <fog_pars_fragment>

      float hN(vec2 p){ return texture2D(uNoise2, p * 0.055 + uTime * vec2(0.010, 0.006)).b + texture2D(uNoise2, p * 0.12 - uTime * vec2(0.011, 0.015)).r * 0.7 + texture2D(uNoise2, p * 0.33 + uTime * vec2(-0.02, 0.03)).a * 0.25; }
      void main(){
        float gh = texture2D(uHeight, (vW.xz + ${EXT.toFixed(1)}) / ${(EXT * 2).toFixed(1)}).r; float depth = vW.y - gh; if (depth < 0.0) discard;
        float e = 0.12, h0 = hN(vW.xz); vec3 V = normalize(cameraPosition - vW); float dst = length(cameraPosition - vW);
        float rip = 0.0; for (int k = 0; k < 8; k++) { float l = length(vW.xz - uBend[k].xy); float r = uBend[k].z * 2.0; if (l < r) rip += sin(l * 15.0 - uTime * 6.0) * pow(1.0 - l / r, 1.6) * 0.026; }
        vec3 n = normalize(vec3(-(hN(vW.xz + vec2(e, 0.0)) - h0) * 0.5 - dFdx(rip) * 2.0, 1.0 + dst * 0.03, -(hN(vW.xz + vec2(0.0, e)) - h0) * 0.5 - dFdy(rip) * 2.0));
        if (uWet > 0.05) { vec2 c = floor(vW.xz * 2.2), f = fract(vW.xz * 2.2) - 0.5; float r1 = fract(sin(dot(c, vec2(12.9, 78.2))) * 43758.5); float t = fract(uTime * 1.3 + r1); float d = length(f); float rg = smoothstep(0.05, 0.0, abs(d - t * 0.5)) * (1.0 - t) * uWet; n.xz += normalize(f + 0.001) * rg * 0.35; n = normalize(n); }
        vec3 R = reflect(-V, n); float fr = 0.03 + 0.97 * pow(1.0 - max(dot(V, n), 0.0), 5.0);
        vec3 sky = mix(uHorCol, uSkyCol, pow(clamp(R.y, 0.0, 1.0), 0.6)); float tr = texture2D(uNoise2, vec2(atan(R.x, R.z) * 0.9, 0.2)).r; sky = mix(sky * vec3(0.20, 0.27, 0.16), sky, smoothstep(0.05, 0.16, R.y - tr * 0.18 + 0.05));
        vec3 shal = vec3(0.20, 0.42, 0.36), deep = vec3(0.018, 0.105, 0.135); vec3 body = mix(shal, deep, 1.0 - exp(-depth * 1.9)); float lit = 0.12 + 0.88 * clamp(uSunCol.g * 1.1, 0.0, 1.0) * (1.0 - uNight * 0.85); body *= lit;
        float cau = pow(1.0 - abs(texture2D(uNoise2, vW.xz * 0.21 + uTime * 0.02).b * 2.0 - 1.0), 7.0) * exp(-depth * 2.2) * 0.35 * lit; body += cau;
        float sp = pow(max(dot(R, uSunDir), 0.0), 420.0) * 5.0 + pow(max(dot(R, uSunDir), 0.0), 60.0) * 0.25;
        float foam = smoothstep(0.17, 0.0, depth - (hN(vW.xz * 1.6 + 9.0) - 0.9) * 0.16) * (0.55 + 0.45 * sin(depth * 60.0 - uTime * 1.6)); foam = max(foam * 0.55, smoothstep(0.045, 0.0, depth) * 0.7); foam += clamp(rip * 5.0, 0.0, 0.25);
        vec3 col = mix(body, sky, fr) + uSunCol * sp * (1.0 - uNight * 0.6); col = mix(col, vec3(0.85, 0.92, 0.93) * lit, foam);
        float al = clamp(1.0 - exp(-depth * 3.4) + fr * 0.8 + foam, 0.0, 0.97); al *= smoothstep(0.0, 0.03, depth); col = mix(col, vec3(0.75, 0.84, 0.92) * lit, uSnow * 0.55); al = mix(al, 1.0, uSnow * 0.5 * step(0.03, depth));
        gl_FragColor = vec4(col, al);
#include <tonemapping_fragment>


#include <colorspace_fragment>


#include <fog_fragment>

      }`,
  });
  for (const k of ['uNoise2', 'uHeight', 'uTime', 'uNight', 'uWet', 'uSnow', 'uSunDir', 'uSunCol', 'uSkyCol', 'uHorCol', 'uBend']) mat.uniforms[k] = U[k];
  const m = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2, 1, 1), mat);
  m.rotation.x = -Math.PI / 2; m.position.y = WATER_Y + 0.16; m.renderOrder = 2; m.raycast = () => {};
  scene.add(m);
  return m;
}
export { clamp };
