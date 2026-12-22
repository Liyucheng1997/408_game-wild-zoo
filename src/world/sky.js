// 天空、昼夜、季节、天气粒子（雨雪、萤火虫、落叶、蝴蝶）
import * as THREE from 'three';
import { rng, lerp, smooth, clamp } from '../core/geom.js';
import { U } from './env.js';
import { matLampOn, matWindow } from '../core/mats.js';
import { lanternMats, sprayTime } from '../models/props.js';

export const SKY = { cloud: 0.35, cloudT: 0.35, rain: 0, rainT: 0, snow: 0, snowT: 0, fog: 0, fogT: 0, flash: 0, rainbow: 0, rainbowT: 0, moonPhase: 0.5, aurora: 0, auroraT: 0 };

export function buildSky(scene) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: U.uSunDir, sunCol: { value: new THREE.Color() }, sunVis: { value: 1 }, uTime: U.uTime, uNoise2: U.uNoise2, uCloud: { value: 0.3 }, uNight: U.uNight, uFlash: { value: 0 }, uRainbow: { value: 0 }, uMoonDir: { value: new THREE.Vector3(-0.3, 0.8, -0.5) }, uMoon: { value: 0.5 }, uAurora: { value: 0 }, uTrueSun: { value: new THREE.Vector3(0, 1, 0) } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w * 0.999999; }',
    fragmentShader: `uniform vec3 top, hor, sunDir, sunCol, uMoonDir, uTrueSun; uniform float sunVis, uTime, uCloud, uNight, uFlash, uRainbow, uMoon, uAurora; uniform sampler2D uNoise2; varying vec3 vDir;
      float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float fb(vec2 p){ return texture2D(uNoise2, p).r * 0.6 + texture2D(uNoise2, p * 2.7 + 0.13).g * 0.28 + texture2D(uNoise2, p * 6.3 + 0.41).b * 0.16; }
      void main(){
        vec3 d = normalize(vDir); float h = d.y; vec3 S = normalize(uTrueSun); float sd = max(dot(d, S), 0.0);
        vec3 c = mix(hor, top, pow(clamp(h * 1.15, 0.0, 1.0), 0.52)); c = mix(c, hor * 0.8, smoothstep(0.0, -0.2, h));
        c += sunCol * (pow(sd, 6.0) * 0.20 + pow(sd, 40.0) * 0.30) * sunVis; c += sunCol * smoothstep(0.99955, 0.99975, sd) * 22.0 * sunVis;
        if (uNight > 0.02 && h > 0.0) {
          vec2 g = vec2(atan(d.x, d.z) * 60.0, asin(h) * 80.0); vec2 gi = floor(g), gf = fract(g) - 0.5; float r = h21(gi); vec2 o = vec2(h21(gi + 3.1), h21(gi + 7.7)) - 0.5; float st = smoothstep(0.09 * fract(r * 57.0) + 0.02, 0.0, length((gf - o * 0.7) * vec2(cos(asin(h)), 1.0))) * step(0.72, r); st *= 0.6 + 0.4 * sin(uTime * (2.0 + r * 4.0) + r * 40.0);
          vec3 sc = mix(vec3(0.7, 0.8, 1.0), vec3(1.0, 0.85, 0.7), fract(r * 13.0)); float mw = exp(-pow(dot(d, normalize(vec3(0.6, 0.35, -0.5))) * 3.6, 2.0)); float mn = fb(vec2(atan(d.x, d.z) * 0.35, h * 0.9)); c += (sc * st * 1.6 + mw * mn * mn * vec3(0.26, 0.28, 0.42) * 0.75) * uNight * smoothstep(0.0, 0.2, h) * (1.0 - uCloud * 0.7);
          float md = dot(d, normalize(uMoonDir)); if (md > 0.9985) { vec3 m = normalize(uMoonDir), mx = normalize(cross(vec3(0.0, 1.0, 0.0), m)), my = cross(m, mx); vec2 q = vec2(dot(d, mx), dot(d, my)) / 0.048; float rr = length(q); if (rr < 1.0) { float z = sqrt(1.0 - rr * rr); float ph = (uMoon * 2.0 - 1.0) * 3.14159; float l = smoothstep(-0.05, 0.12, dot(vec3(q, z), vec3(sin(ph), 0.0, cos(ph)))); float cr = texture2D(uNoise2, q * 0.23 + 0.5).r; c = mix(c, vec3(1.0, 0.96, 0.86) * (0.65 + 0.7 * cr) * 1.5, l * smoothstep(1.0, 0.94, rr) * uNight); } }
          c += vec3(0.5, 0.6, 0.85) * (pow(max(md, 0.0), 260.0) * 0.5 + pow(max(md, 0.0), 18.0) * 0.06) * uNight * (1.0 - abs(uMoon * 2.0 - 1.0));
          if (uAurora > 0.01) { float a = atan(d.x, -d.z); float band = fb(vec2(a * 0.35 + uTime * 0.004, 0.2)); float y = (h - 0.16 - band * 0.35) * 5.0; float cur = exp(-max(y, 0.0) * 1.4) * smoothstep(-0.12, 0.05, y); cur *= 0.5 + 0.7 * texture2D(uNoise2, vec2(a * 2.6 + uTime * 0.012, 0.5)).b; c += mix(vec3(0.12, 0.95, 0.52), vec3(0.55, 0.22, 0.95), clamp(y * 0.55, 0.0, 1.0)) * cur * uAurora * uNight * 0.75 * smoothstep(1.6, 0.6, abs(a)); }
        }
        if (h > 0.01) {
          vec2 p = d.xz / (h + 0.10) * 0.11 + uTime * vec2(0.0011, 0.0005); float n = fb(p); float cov = mix(0.66, 0.22, uCloud); float a = smoothstep(cov, cov + 0.24, n) * smoothstep(0.01, 0.17, h);
          float n2 = fb(p + S.xz * 0.028); float lit = clamp(0.55 + (n - n2) * 3.8, 0.0, 1.0); vec3 day = mix(hor * 0.70 + vec3(0.04), vec3(1.0) * (0.55 + 0.6 * sunCol), lit); day = mix(day, vec3(0.30, 0.33, 0.38), smoothstep(0.65, 1.0, uCloud) * 0.75); vec3 ngt = vec3(0.030, 0.038, 0.062) * (0.6 + lit); vec3 cc = mix(day, ngt, uNight); cc += sunCol * pow(sd, 10.0) * (1.0 - a) * 0.9 * sunVis; c = mix(c, cc + uFlash * vec3(0.7, 0.75, 1.0), a * 0.94);
        }
        if (uRainbow > 0.01) { float ang = acos(clamp(dot(d, -normalize(vec3(S.x, -0.12, S.z))), -1.0, 1.0)); float t = (ang - 0.70) / 0.05; if (t > 0.0 && t < 1.0) { vec3 rb = clamp(abs(mod(t * 0.80 * 6.0 + vec3(4.6, 2.6, 0.6), 6.0) - 3.0) - 1.0, 0.0, 1.0); c += rb * sin(t * 3.14159) * uRainbow * 0.34 * smoothstep(0.0, 0.12, h); } }
        c += uFlash * vec3(0.35, 0.38, 0.5) * 0.5; gl_FragColor = vec4(c, 1.0); }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1600, 48, 24), mat);
  m.frustumCulled = false; m.renderOrder = -10; scene.add(m);
  return m;
}

// ---------- 昼夜关键帧 ----------
const KF = [
  { h: 0, top: '#050b1c', hor: '#132040', sun: '#8ea6ea', si: 1.15, hs: '#5670b8', hg: '#1f2940', hi: 0.74, fog: '#101a33', env: 0.12, exp: 1.5, night: 1 },
  { h: 4.8, top: '#081230', hor: '#1f2d57', sun: '#8ea6ea', si: 1.05, hs: '#5670b8', hg: '#1f2940', hi: 0.72, fog: '#152240', env: 0.12, exp: 1.5, night: 1 },
  { h: 5.9, top: '#35518f', hor: '#e8906a', sun: '#ff9a62', si: 1.4, hs: '#8893c4', hg: '#5a4538', hi: 0.60, fog: '#c78f7c', env: 0.22, exp: 1.08, night: 0.35 },
  { h: 7.0, top: '#4d7fc4', hor: '#ffd2a0', sun: '#ffc78c', si: 3.2, hs: '#b2c6ea', hg: '#7d6842', hi: 0.95, fog: '#ecc9a4', env: 0.38, exp: 1.04, night: 0 },
  { h: 9.0, top: '#2f74cf', hor: '#b4d6f2', sun: '#fff0d6', si: 4.3, hs: '#b2d2f5', hg: '#6f6a45', hi: 0.88, fog: '#c0dbef', env: 0.48, exp: 1.0, night: 0 },
  { h: 15.6, top: '#2f74cf', hor: '#b4d6f2', sun: '#fff0d6', si: 4.3, hs: '#b2d2f5', hg: '#6f6a45', hi: 0.88, fog: '#c0dbef', env: 0.48, exp: 1.0, night: 0 },
  { h: 17.8, top: '#3f69b5', hor: '#ffc27c', sun: '#ffb468', si: 3.9, hs: '#b4bfe4', hg: '#86683f', hi: 1.0, fog: '#f0c08e', env: 0.36, exp: 1.05, night: 0 },
  { h: 19.0, top: '#34427f', hor: '#f27a50', sun: '#ff7c42', si: 2.0, hs: '#8b86bc', hg: '#5c4238', hi: 0.60, fog: '#cf7f68', env: 0.24, exp: 1.1, night: 0.2 },
  { h: 20.2, top: '#10183c', hor: '#40376f', sun: '#8ea6ea', si: 1.0, hs: '#5668b0', hg: '#202840', hi: 0.72, fog: '#251f45', env: 0.12, exp: 1.4, night: 0.9 },
  { h: 24, top: '#050b1c', hor: '#132040', sun: '#8ea6ea', si: 1.15, hs: '#5670b8', hg: '#1f2940', hi: 0.74, fog: '#101a33', env: 0.12, exp: 1.5, night: 1 },
];
const ca = new THREE.Color(), cb = new THREE.Color(), gray = new THREE.Color();
const lc = (k, a, b, t, o) => o.copy(ca.set(a[k])).lerp(cb.set(b[k]), t);

export function applyTime(W, hour) {
  let a = KF[0], b = KF[1];
  for (let i = 0; i < KF.length - 1; i++) if (hour >= KF[i].h && hour <= KF[i + 1].h) { a = KF[i]; b = KF[i + 1]; break; }
  const t = smooth(0, 1, (hour - a.h) / (b.h - a.h || 1)), u = W.sky.material.uniforms;
  const over = smooth(0.55, 1, SKY.cloud), ov = Math.max(over, SKY.fog * 0.8);
  lc('top', a, b, t, u.top.value); lc('hor', a, b, t, u.hor.value); lc('sun', a, b, t, W.sun.color);
  const night = lerp(a.night, b.night, t);
  gray.setRGB(0.42, 0.47, 0.54).multiplyScalar(lerp(1, 0.15, night));
  u.top.value.lerp(gray, ov * 0.82); u.hor.value.lerp(gray.multiplyScalar(1.25), ov * 0.85);
  u.sunCol.value.copy(W.sun.color).multiplyScalar(1 - ov * 0.9);
  W.sun.intensity = lerp(a.si, b.si, t) * (1 - ov * 0.80) + SKY.flash * 6;
  lc('hs', a, b, t, W.hemi.color); lc('hg', a, b, t, W.hemi.groundColor);
  W.hemi.intensity = lerp(a.hi, b.hi, t) * (1 + ov * (0.55 + night * 0.7)) + SKY.flash * 1.5;
  lc('fog', a, b, t, W.scene.fog.color); W.scene.fog.color.lerp(gray.setRGB(0.55, 0.60, 0.66).multiplyScalar(lerp(1, 0.10, night)), ov * 0.85);
  W.scene.fog.near = lerp(lerp(110, 40, over), 2, SKY.fog); W.scene.fog.far = lerp(lerp(900, 330, over), 70, SKY.fog);
  W.scene.environmentIntensity = lerp(a.env, b.env, t) * (1 - ov * 0.3);
  W.exposure = lerp(a.exp, b.exp, t);
  W.night = night; U.uNight.value = night;
  // 太阳沿弧线运动；夜间改由月光投影
  const ang = ((hour - 5.7) / 13.8) * Math.PI, el = Math.sin(ang), day = hour > 5.7 && hour < 19.5;
  const sun = u.uTrueSun.value.set(Math.cos(ang) * 0.92, Math.max(-0.3, el) * 0.92 + 0.02, 0.42).normalize();
  const ma = ((((hour + 24 - 19.2) % 24) / 11) * Math.PI), md = u.uMoonDir.value.set(Math.cos(ma) * 0.85, Math.sin(Math.min(ma, Math.PI)) * 0.8 + 0.12, -0.45).normalize();
  if (day) U.uSunDir.value.copy(sun); else U.uSunDir.value.copy(md);
  if (U.uSunDir.value.y < 0.12) { U.uSunDir.value.y = 0.12; U.uSunDir.value.normalize(); }
  u.sunVis.value = day ? smooth(-0.05, 0.05, el) * (1 - ov) : 0;
  u.uCloud.value = SKY.cloud; u.uFlash.value = SKY.flash; u.uRainbow.value = SKY.rainbow; u.uMoon.value = SKY.moonPhase; u.uAurora.value = SKY.aurora;
  U.uSunCol.value.copy(W.sun.color).multiplyScalar(clamp(W.sun.intensity / 4.3, 0, 1)); U.uSkyCol.value.copy(u.top.value); U.uHorCol.value.copy(u.hor.value);
  const lit = Math.max(night, over * 0.6);
  matLampOn.emissiveIntensity = lit * 5; matWindow.emissiveIntensity = lit * 1.5;
  for (const m of lanternMats) m.emissiveIntensity = 0.12 + lit * 1.5;
  sprayTime.value = U.uTime.value;
}

// ---------- 粒子 ----------
export function buildWeather(scene) {
  const R = rng(9), o = {};
  const box = 34, mk = (n, vs, fs, tr = {}) => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 1, 3, 2]);
    const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = R();
    g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uC: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uNight: U.uNight, uAutumn: U.uAutumn, uSpring: U.uSpring, uWind: U.uWind }, vertexShader: `attribute vec4 aR; uniform float uTime, uAmt, uNight, uAutumn, uSpring, uWind; uniform vec3 uC; varying vec2 vU; varying float vA; varying vec4 vR; ${vs}`, fragmentShader: `varying vec2 vU; varying float vA; varying vec4 vR; uniform float uTime, uNight, uAutumn, uSpring; ${fs}`, ...tr }));
    m.frustumCulled = false; m.visible = false; m.renderOrder = 8; m.raycast = () => {}; scene.add(m);
    return m;
  };
  const wrap = `vec3 W(vec3 p, float b){ return mod(p - uC + b, 2.0 * b) - b + uC; }`;
  const bb = `vec3 X = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Yv = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);`;
  o.rain = mk(5200, `${wrap} void main(){ ${bb} vec3 p = vec3(aR.x * ${box * 2}.0, -uTime * (19.0 + aR.w * 6.0) + aR.y * 40.0, aR.z * ${box * 2}.0); p.x += uTime * 2.2; vec3 q = vec3(W(p, ${box}.0).x, mod(p.y, 26.0), W(p, ${box}.0).z); vec3 up = normalize(vec3(-0.11, 1.0, 0.0)); vU = position.xy; vA = step(aR.w, uAmt) * 0.32 * smoothstep(2.0, 6.0, distance(q, cameraPosition)); vR = aR; vec3 w = q + X * position.x * 0.016 + up * position.y * (0.55 + aR.w * 0.5); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`, 'void main(){ gl_FragColor = vec4(mix(vec3(0.78, 0.85, 0.95), vec3(0.35, 0.42, 0.6), uNight), vA * (1.0 - abs(vU.x * 2.0)) * smoothstep(0.0, 0.3, vU.y)); }');
  o.splash = mk(1400, `${wrap} void main(){ float t = fract(uTime * 1.7 + aR.w * 9.0), id = floor(uTime * 1.7 + aR.w * 9.0); vec3 p = vec3(fract(aR.x + id * 0.37) * 44.0, 0.04, fract(aR.z + id * 0.61) * 44.0); vec3 q = W(p, 22.0); vU = vec2(position.x * 2.0, position.y * 2.0 - 1.0); vA = step(aR.y, uAmt) * (1.0 - t) * 0.55; vR = vec4(t); gl_Position = projectionMatrix * viewMatrix * vec4(q.x + position.x * 0.30, 0.05, q.z + (position.y - 0.5) * 0.30, 1.0); }`, 'void main(){ float d = length(vU); float r = smoothstep(0.12, 0.0, abs(d - vR.x * 0.9)); gl_FragColor = vec4(vec3(0.85, 0.92, 1.0), r * vA); }');
  o.snow = mk(5200, `${wrap} void main(){ ${bb} vec3 p = vec3(aR.x * ${box * 2}.0 + sin(uTime * 0.7 + aR.w * 20.0) * 0.9 + uTime * 0.6, -uTime * (1.1 + aR.w * 0.8) + aR.y * 40.0, aR.z * ${box * 2}.0 + cos(uTime * 0.6 + aR.y * 20.0) * 0.9); vec3 q = vec3(W(p, ${box}.0).x, mod(p.y, 24.0), W(p, ${box}.0).z); float s = 0.035 + aR.w * 0.05; vU = vec2(position.x * 2.0, position.y * 2.0 - 1.0); vA = step(aR.z, uAmt) * 0.95; vR = aR; gl_Position = projectionMatrix * viewMatrix * vec4(q + (X * position.x + Yv * (position.y - 0.5)) * s * 2.0, 1.0); }`, 'void main(){ float d = length(vU); gl_FragColor = vec4(mix(vec3(1.0), vec3(0.55, 0.62, 0.85), uNight), smoothstep(1.0, 0.3, d) * vA); }');
  o.fly = mk(420, `${wrap} void main(){ ${bb} float t = uTime * 0.35; vec3 p = vec3(aR.x * 60.0 + sin(t * (1.0 + aR.w) + aR.y * 40.0) * 1.8, 0.35 + aR.y * 1.9 + sin(t * 2.0 + aR.x * 30.0) * 0.35, aR.z * 60.0 + cos(t * (1.2 + aR.y) + aR.x * 40.0) * 1.8); vec3 q = W(p, 30.0); q.y = p.y; float b = pow(max(0.0, sin(uTime * (0.9 + aR.w) + aR.x * 60.0)), 2.0); vU = vec2(position.x * 2.0, position.y * 2.0 - 1.0); vA = b * uAmt; vR = aR; gl_Position = projectionMatrix * viewMatrix * vec4(q + (X * position.x + Yv * (position.y - 0.5)) * 0.30, 1.0); }`, 'void main(){ float d = length(vU); float g = exp(-d * d * 7.0) * 0.8 + smoothstep(0.16, 0.04, d) * 5.0; gl_FragColor = vec4(vec3(0.75, 1.0, 0.28) * g * vA * smoothstep(1.0, 0.7, d), 1.0); }', { blending: THREE.AdditiveBlending });
  o.leaf = mk(260, `${wrap} void main(){ float sp = 0.5 + aR.w * 0.5; vec3 p = vec3(aR.x * 60.0 + uTime * 1.1 * uWind + sin(uTime * 1.3 + aR.y * 20.0) * 0.8, -uTime * sp + aR.y * 30.0, aR.z * 60.0 + cos(uTime * 1.1 + aR.x * 20.0) * 0.8); vec3 q = W(p, 30.0); q.y = mod(p.y, 9.0); float a = uTime * (1.5 + aR.w * 2.0) + aR.x * 20.0, b = uTime * 1.1 + aR.z * 20.0; vec3 X = vec3(cos(a), sin(a) * 0.6, sin(a) * 0.8), Yv = vec3(-sin(b) * 0.6, cos(b) * 0.5, cos(b)); vU = vec2(position.x * 2.0, position.y * 2.0 - 1.0); vA = step(aR.w, uAmt); vR = aR; gl_Position = projectionMatrix * viewMatrix * vec4(q + (X * position.x + normalize(Yv) * (position.y - 0.5)) * mix(0.16, 0.10, uSpring), 1.0); }`, 'void main(){ if (vA < 0.5 || abs(vU.x) > (1.0 - vU.y * vU.y) * 0.62) discard; vec3 au = mix(vec3(0.85, 0.35, 0.06), vec3(0.95, 0.70, 0.12), vR.x), sp = mix(vec3(1.0, 0.72, 0.80), vec3(1.0, 0.92, 0.95), vR.x); gl_FragColor = vec4(mix(au, sp, step(uAutumn, uSpring)) * mix(0.9, 0.18, uNight), 1.0); }', { transparent: false, depthWrite: true });
  o.mote = mk(500, `${wrap} void main(){ ${bb} vec3 p = vec3(aR.x * 40.0 + uTime * 0.25 + sin(uTime * 0.4 + aR.w * 30.0), 0.3 + aR.y * 5.0 + sin(uTime * 0.3 + aR.x * 40.0) * 0.4, aR.z * 40.0 + cos(uTime * 0.33 + aR.y * 30.0)); vec3 q = W(p, 20.0); q.y = p.y; vU = vec2(position.x * 2.0, position.y * 2.0 - 1.0); vA = uAmt * (0.4 + 0.6 * aR.w); vR = aR; gl_Position = projectionMatrix * viewMatrix * vec4(q + (X * position.x + Yv * (position.y - 0.5)) * (0.02 + aR.w * 0.03), 1.0); }`, 'void main(){ gl_FragColor = vec4(vec3(1.0, 0.92, 0.70), smoothstep(1.0, 0.0, length(vU)) * vA); }');
  return o;
}

export function updateWeather(W, dt, hour, cam, target) {
  const k = 1 - Math.exp(-dt * 0.35), S = SKY;
  S.cloud = lerp(S.cloud, S.cloudT, k); S.rain = lerp(S.rain, S.rainT, k); S.snow = lerp(S.snow, S.snowT, k); S.fog = lerp(S.fog, S.fogT, k * 0.7); S.rainbow = lerp(S.rainbow, S.rainbowT, k * 0.8); S.aurora = lerp(S.aurora, S.auroraT, k);
  S.flash = Math.max(0, S.flash - dt * 3.2);
  U.uWet.value = lerp(U.uWet.value, S.rain > 0.1 ? Math.min(1, S.rain * 1.1) : 0, 1 - Math.exp(-dt * (S.rain > 0.1 ? 0.25 : 0.05)));
  U.uSnow.value = lerp(U.uSnow.value, W.snowGround ?? 0, 1 - Math.exp(-dt * 0.12));
  U.uWind.value = lerp(U.uWind.value, 0.8 + S.rain * 1.6 + S.cloud * 0.4, k);
  const P = W.weather, c = target;
  const set = (m, a, y = 0) => { m.visible = a > 0.01; if (m.visible) { m.material.uniforms.uAmt.value = a; m.material.uniforms.uC.value.set(c.x, y, c.z); } };
  // 粒子围绕镜头附近
  set(P.rain, S.rain); set(P.splash, S.rain); set(P.snow, S.snow);
  const warm = U.uSnow.value < 0.3 && S.rain < 0.2;
  set(P.fly, warm ? smooth(0.6, 0.95, W.night) * 0.9 : 0);
  set(P.leaf, warm ? Math.max(U.uAutumn.value * 0.8, U.uSpring.value * 0.55) : 0);
  set(P.mote, S.rain < 0.1 && W.night < 0.3 ? 0.5 * (hour < 9 || hour > 16.5 ? 1 : 0.4) : 0);
}
