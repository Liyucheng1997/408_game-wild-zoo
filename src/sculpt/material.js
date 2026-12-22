// 动物材质：逐像素花纹、逐层毛发（shell fur）、皮肤褶皱、程序化眼睛、基因毛色
import * as THREE from 'three';
import { rng } from '../core/geom.js';

// 三维噪声贴图：r 发丝高度 g 发丝色差 b 低频 fbm a 褶皱
let noiseTex = null;
export function noise3D() {
  if (noiseTex) return noiseTex;
  const S = 64, R = rng(1234), d = new Uint8Array(S * S * S * 4);
  const lat = (n, seed) => { const r = rng(seed), a = new Float32Array(n * n * n); for (let i = 0; i < a.length; i++) a[i] = r(); return a; };
  const L = [[4, lat(4, 1)], [8, lat(8, 2)], [16, lat(16, 3)], [32, lat(32, 4)]];
  const sm = (t) => t * t * (3 - 2 * t);
  const smp = ([n, a], x, y, z) => {
    const f = n / S, fx = x * f, fy = y * f, fz = z * f;
    const ix = fx | 0, iy = fy | 0, iz = fz | 0, tx = sm(fx - ix), ty = sm(fy - iy), tz = sm(fz - iz);
    const g = (i, j, k) => a[((k % n) * n + (j % n)) * n + (i % n)];
    const l = (p, q, t) => p + (q - p) * t;
    return l(l(l(g(ix, iy, iz), g(ix + 1, iy, iz), tx), l(g(ix, iy + 1, iz), g(ix + 1, iy + 1, iz), tx), ty), l(l(g(ix, iy, iz + 1), g(ix + 1, iy, iz + 1), tx), l(g(ix, iy + 1, iz + 1), g(ix + 1, iy + 1, iz + 1), tx), ty), tz);
  };
  let k = 0;
  for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const a = smp(L[0], x, y, z), b = smp(L[1], x, y, z), c = smp(L[2], x, y, z), e = smp(L[3], x, y, z);
    d[k++] = R() * 255; d[k++] = R() * 255;
    d[k++] = (a * 0.5 + b * 0.28 + c * 0.14 + e * 0.08) * 255;
    d[k++] = (Math.abs(b * 2 - 1) * 0.5 + Math.abs(c * 2 - 1) * 0.32 + Math.abs(e * 2 - 1) * 0.18) * 255;
  }
  const t = new THREE.Data3DTexture(d, S, S, S);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true; t.unpackAlignment = 1;
  return (noiseTex = t);
}

export const PAT = { none: 0, stripes: 1, tiger: 2, giraffe: 3, rosette: 4, spots: 5, wrinkle: 6, feather: 7, cheetah: 8 };

const VERT_PARS = /* glsl */`
attribute vec4 aData; attribute vec3 aAux;
varying vec3 vRest; varying vec4 vData; varying vec3 vAux; varying float vSh; varying vec3 vWN;
uniform float uShells; uniform vec3 uComb; uniform float uTime;
`;
const VERT_BEGIN = /* glsl */`
vec3 transformed = vec3(position);
vRest = position; vData = aData; vAux = aAux; vSh = 0.0;
#ifdef FUR
  vSh = (float(gl_InstanceID) + 1.0) / uShells;
  vec3 cb = mix(uComb, vec3(0.0, -1.0, -0.15), aAux.y);
  cb = cb - normal * dot(cb, normal);
  float sway = sin(uTime * 1.7 + position.z * 5.0 + position.y * 4.0) * 0.12;
  transformed += (normal * vSh * (1.0 - 0.3 * vSh) + (cb + vec3(sway, 0.0, 0.0)) * vSh * vSh * 0.85) * aData.x;
#endif
`;
const FRAG_PARS = /* glsl */`
varying vec3 vRest; varying vec4 vData; varying vec3 vAux; varying float vSh;
precision highp sampler3D;
uniform sampler3D uNoise; uniform vec3 uSeed; uniform vec3 uPatCol; uniform vec3 uPatCol2; uniform float uPatScale;
uniform vec4 uMorph; uniform float uMorphDark; uniform vec3 uIris; uniform vec3 uLid; uniform float uBlink; uniform float uPupil; uniform float uStrand;
uniform vec3 uGlow; uniform vec3 uLidY; uniform float uDirt; uniform float uHurt; uniform float uGold;
float nz(vec3 p){ return texture(uNoise, p).b; }
vec3 hash33(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
vec3 voro(vec3 x){ vec3 n=floor(x), f=fract(x); float a=8., b=8., id=0.;
  for(int k=-1;k<=1;k++)for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec3 g=vec3(i,j,k); vec3 o=hash33(n+g); vec3 r=g+o*.86-f+.07; float d=dot(r,r); if(d<a){b=a;a=d;id=o.x;} else if(d<b) b=d; }
  return vec3(sqrt(a), sqrt(b), id); }
float skinH(vec3 Q){
  #if PATTERN == 6
    return texture(uNoise, Q * vec3(1.5, 2.2, 1.5)).a * 0.011 + texture(uNoise, Q * vec3(5.0, 6.5, 5.0)).a * 0.0055 + nz(Q * 1.2) * 0.02;
  #else
    return texture(uNoise, Q * vec3(9.0, 9.0, 3.5)).b * 0.0035;
  #endif
}
float gEye = 0.0; float gWet = 0.0;
`;
const FRAG_COLOR = /* glsl */`
#include <color_fragment>
{
  vec3 P = vRest + uSeed;
  vec3 base = diffuseColor.rgb;
  float str = vAux.x;
  if (vData.w > 0.5 && vData.w < 1.5) {
    // 眼睛
    vec3 e = normalize(vAux);
    float r = acos(clamp(e.z, -1.0, 1.0));
    vec2 q = e.xy;
    float pup = uPupil > 0.5 ? length(q * vec2(0.55, 1.35)) : length(q);
    float iris = smoothstep(0.80, 0.74, r);
    float fib = texture(uNoise, vec3(atan(q.y, q.x) * 1.3, r * 0.4, 0.3)).r;
    vec3 ic = uIris * (0.55 + 0.75 * smoothstep(0.15, 0.7, r)) * (0.8 + 0.4 * fib);
    ic = mix(ic, vec3(0.01), smoothstep(0.64, 0.80, r) * 0.85);
    ic = mix(ic, vec3(0.004), smoothstep(0.40, 0.35, pup));
    base = mix(vec3(0.09, 0.055, 0.04), ic, iris);
    base += vec3(0.95) * smoothstep(0.17, 0.10, length(q - vec2(0.22, 0.34))) + vec3(0.25) * smoothstep(0.10, 0.05, length(q + vec2(0.22, 0.26)));
    float ou = e.x * sign(vRest.x);
    float lid = mix(uLidY.x + ou * uLidY.z, -1.05, uBlink);
    float under = mix(uLidY.y + ou * uLidY.z * 0.6, -1.05, uBlink);
    float L = max(smoothstep(lid - 0.03, lid + 0.03, e.y), smoothstep(under + 0.03, under - 0.03, e.y));
    base = mix(base, uLid, L);
    gEye = 1.0 - L;
  } else {
    float n = nz(P * 0.9);
    #if PATTERN == 1
      float w = vData.z + (nz(P * 0.55) - 0.5) * 9.0 + (nz(P * 2.2) - 0.5) * 2.2;
      float s = sin(w);
      float aa = fwidth(w) * 0.9 + 0.10;
      float m = smoothstep(-aa, aa, s + 0.08);
      base = mix(base, uPatCol * (0.85 + 0.3 * n), m * str);
      base = mix(base, base * vec3(0.93, 0.86, 0.76), (1.0 - m) * smoothstep(0.45, 0.7, nz(P * 1.3 + 0.3)) * 0.5);
    #elif PATTERN == 2
      float w = vData.z + (nz(P * 0.8) - 0.5) * 13.0 + (nz(P * 3.0) - 0.5) * 3.2;
      float th = 0.42 + (nz(P * 1.7 + 0.37) - 0.5) * 1.9;
      float aa = fwidth(w) + 0.12;
      float s = sin(w);
      float m = smoothstep(th - aa, th + aa, s);
      m *= 1.0 - smoothstep(0.75, 0.98, s) * smoothstep(0.52, 0.62, nz(P * 1.1 + 0.7)) * 0.75;
      base = mix(base, uPatCol, m * str);
    #elif PATTERN == 3
      vec3 v = voro(P * uPatScale * mix(1.0, 1.7, vAux.y) + (nz(P * 1.6) - 0.5) * 0.7);
      float e = v.y - v.x;
      float aa = fwidth(e) + 0.03;
      float m = smoothstep(0.10 - aa * 0.5, 0.10 + aa, e);
      vec3 pc = mix(uPatCol, uPatCol2, v.z * 0.7 + smoothstep(0.1, 0.5, e) * 0.3);
      base = mix(base, pc * (0.9 + 0.25 * n), m * str);
    #elif PATTERN == 4
      vec3 v = voro(P * uPatScale + (nz(P * 2.0) - 0.5) * 0.55);
      float rr = 0.30 + v.z * 0.12;
      float ring = smoothstep(rr + 0.09, rr + 0.03, v.x) * (1.0 - smoothstep(rr - 0.07, rr - 0.14, v.x) * step(0.35, v.z));
      ring *= smoothstep(0.30, 0.42, nz(P * 5.0 + v.z) + 0.12);
      base = mix(base, base * vec3(0.80, 0.76, 0.72), smoothstep(rr, rr - 0.1, v.x) * 0.5 * str);
      base = mix(base, uPatCol, ring * str);
    #elif PATTERN == 5
      vec3 v = voro(P * uPatScale);
      float rr = 0.20 + v.z * 0.08;
      base = mix(base, uPatCol, smoothstep(rr + 0.05, rr - 0.03, v.x) * str);
    #elif PATTERN == 8
      vec3 v = voro(P * uPatScale);
      float rr = 0.24 + v.z * 0.09;
      base = mix(base, uPatCol, smoothstep(rr + 0.05, rr - 0.03, v.x) * str);
    #elif PATTERN == 6
      float wr = texture(uNoise, P * vec3(1.5, 2.2, 1.5)).a * 0.6 + texture(uNoise, P * vec3(5.0, 6.5, 5.0)).a * 0.4;
      base *= 0.86 + 0.26 * smoothstep(0.08, 0.42, wr);
      base = mix(base, base * vec3(1.12, 1.0, 0.86), smoothstep(0.5, 0.75, nz(P * 0.5)) * 0.6);
    #elif PATTERN == 7
      float ft = sin(vRest.y * 60.0 + abs(vRest.x) * 40.0 + nz(P * 3.0) * 6.0);
      base *= 0.93 + 0.09 * ft * str;
    #endif
    base *= 0.90 + 0.22 * n;
    // 基因毛色：保留明暗关系，换掉色相
    float lum = dot(base, vec3(0.30, 0.59, 0.11));
    base = mix(base, uMorph.rgb * (0.25 + lum * 1.35), uMorph.a);
    base *= 1.0 - uMorphDark * 0.88;
    // 泥污
    base = mix(base, vec3(0.20, 0.13, 0.075), uDirt * smoothstep(0.42, 0.62, nz(P * 1.6 + 0.2) + max(0.0, 0.35 - vRest.y * 0.5) * uDirt));
    gWet = vAux.z;
    #ifdef FUR
      if (vData.x < 0.0035) discard;
      vec3 sp = P * uStrand; 
      vec3 sq = mix(vec3(sp.x, sp.y, sp.z * 0.42), vec3(sp.x, sp.y * 0.42, sp.z), vAux.y);
      vec4 st = texture(uNoise, sq);
      float clump = nz(P * uStrand * 0.22) * 0.55;
      if (st.r * 0.72 + clump < vSh * 0.98 + 0.06) discard;
      base *= mix(0.62, 1.16, vSh) * (0.84 + 0.32 * st.g);
    #else
      base *= vData.x > 0.0035 ? 0.86 : 1.0;
    #endif
  }
  diffuseColor.rgb = base;
}
`;
const FRAG_ROUGH = /* glsl */`
float roughnessFactor = vData.w > 0.5 && vData.w < 1.5 ? mix(0.6, 0.06, gEye) : clamp(vData.y - gWet * 0.45, 0.05, 1.0);
`;
const FRAG_NORMAL = /* glsl */`
#include <normal_fragment_maps>
#ifndef FUR
if (vData.w < 0.5) {
  vec3 Q = vRest + uSeed, qx = dFdx(Q), qy = dFdy(Q); float h0 = skinH(Q), hx = skinH(Q + qx) - h0, hy = skinH(Q + qy) - h0;
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
  vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
  float det = dot(sx, r1);
  vec3 gr = sign(det) * (hx * r1 + hy * r2);
  normal = normalize(abs(det) * normal - gr);
}
#endif
`;
const FRAG_EMIS = /* glsl */`
#include <emissivemap_fragment>
{
  float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
  if (vData.w > 1.5) totalEmissiveRadiance += vec3(0.35, 0.8, 1.2) * 1.6;
  totalEmissiveRadiance += uGlow * (0.25 + 1.6 * rim) * (0.6 + 0.6 * nz(vRest * 1.5 + uSeed));
  totalEmissiveRadiance += vec3(1.0, 0.72, 0.25) * uGold * (0.08 + rim * 0.5);
}
`;

const shared = { uTime: { value: 0 } };
export const furTime = shared.uTime;

export function creatureMaterial(m, fur) {
  const pat = m.pattern ?? 0;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.FrontSide });
  const C = (c) => new THREE.Color(c ?? '#000');
  const u = {
    uNoise: { value: noise3D() }, uSeed: { value: new THREE.Vector3() }, uPatCol: { value: C(m.patCol) }, uPatCol2: { value: C(m.patCol2 ?? m.patCol) },
    uPatScale: { value: m.patScale ?? 5 }, uMorph: { value: new THREE.Vector4(1, 1, 1, 0) }, uMorphDark: { value: 0 }, uIris: { value: C(m.iris ?? '#5a3414') },
    uLid: { value: C(m.lid ?? '#3a2a20') }, uBlink: { value: 0 }, uPupil: { value: m.pupil ?? 0 }, uStrand: { value: m.strand ?? 3.2 },
    uShells: { value: 12 }, uLidY: { value: new THREE.Vector3(...(m.lidY ?? [0.55, -0.75, 0])) }, uComb: { value: new THREE.Vector3(...(m.comb ?? [0, -0.4, -1])) }, uTime: shared.uTime,
    uGlow: { value: C(m.glow ?? '#000') }, uDirt: { value: 0 }, uHurt: { value: 0 }, uGold: { value: 0 },
  };
  mat.uniforms = u;
  mat.defines = { PATTERN: pat };
  if (fur) mat.defines.FUR = 1;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace('#include <begin_vertex>', VERT_BEGIN);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS)
      .replace('#include <color_fragment>', FRAG_COLOR).replace('#include <roughnessmap_fragment>', FRAG_ROUGH)
      .replace('#include <normal_fragment_maps>', FRAG_NORMAL).replace('#include <emissivemap_fragment>', FRAG_EMIS);
  };
  mat.customProgramCacheKey = () => 'creature' + pat + (fur ? 'f' : '');
  return mat;
}
