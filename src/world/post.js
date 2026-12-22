// 自写后期：MSAA 场景渲染 → 屏幕空间环境光遮蔽 → 多级泛光 → 景深 / 光束 / 调色 / 暗角
import * as THREE from 'three';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const quadGeo = new THREE.PlaneGeometry(2, 2);

class Pass {
  constructor(fs, uniforms, defines) {
    this.m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, defines, depthTest: false, depthWrite: false });
    this.s = new THREE.Scene(); this.s.add(new THREE.Mesh(quadGeo, this.m)); this.c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.u = uniforms;
  }
  render(r, target) { r.setRenderTarget(target); r.render(this.s, this.c); }
}

const AO_FS = /* glsl */`
varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uProjInv, uProj; uniform vec2 uRes; uniform float uRadius;
vec3 vp(vec2 uv){ float d = texture2D(tDepth, uv).x; vec4 p = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main(){
  float d0 = texture2D(tDepth, vUv).x; if (d0 > 0.9999) { gl_FragColor = vec4(1.0, 1.0, 0.0, 1.0); return; }
  vec3 p = vp(vUv); vec2 px = 1.0 / uRes;
  vec3 dx1 = vp(vUv + vec2(px.x, 0.0)) - p, dx2 = p - vp(vUv - vec2(px.x, 0.0)), dy1 = vp(vUv + vec2(0.0, px.y)) - p, dy2 = p - vp(vUv - vec2(0.0, px.y));
  vec3 n = normalize(cross(abs(dx1.z) < abs(dx2.z) ? dx1 : dx2, abs(dy1.z) < abs(dy2.z) ? dy1 : dy2));
  float rad = clamp(uRadius * uProj[1][1] / -p.z * 0.5, 2.0 * px.y, 0.13); float wr = rad / (uProj[1][1] * 0.5) * -p.z; float a0 = ign(gl_FragCoord.xy) * 6.2832, occ = 0.0;
  for (int i = 0; i < 12; i++) { float t = (float(i) + 0.5) / 12.0, a = a0 + float(i) * 2.39996; vec2 o = vec2(cos(a) * px.x / px.y, sin(a)) * sqrt(t) * rad; vec3 q = vp(vUv + o) - p; float l = length(q); occ += max(dot(n, q) / (l + 1e-4) - 0.12, 0.0) * smoothstep(wr * 1.7, wr * 0.2, l); }
  gl_FragColor = vec4(clamp(1.0 - occ / 12.0 * 2.3, 0.0, 1.0), -p.z, 0.0, 1.0);
}`;
const BLUR_FS = /* glsl */`
varying vec2 vUv; uniform sampler2D tAO; uniform vec2 uDir;
void main(){ vec2 c = texture2D(tAO, vUv).xy; float s = c.x * 0.22, w = 0.22; for (int i = 1; i < 5; i++) for (int k = -1; k < 2; k += 2) { vec2 q = texture2D(tAO, vUv + uDir * float(i * k)).xy; float ww = (0.2 - float(i) * 0.035) * exp(-abs(q.y - c.y) * 9.0 / (0.2 + c.y * 0.05)); s += q.x * ww; w += ww; } gl_FragColor = vec4(s / w, c.y, 0.0, 1.0); }`;
const DOWN_FS = /* glsl */`
varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx; uniform float uThr;
vec3 f(vec2 o){ vec3 c = min(texture2D(tSrc, vUv + o * uPx).rgb, vec3(30.0)); if (uThr > 0.0) { float b = max(c.r, max(c.g, c.b)); c *= smoothstep(uThr, uThr * 2.2, b); } return c; }
void main(){ vec3 a = f(vec2(0.0)) * 4.0 + f(vec2(-1.0, -1.0)) + f(vec2(1.0, -1.0)) + f(vec2(-1.0, 1.0)) + f(vec2(1.0, 1.0)); gl_FragColor = vec4(a / 8.0, 1.0); }`;
const UP_FS = /* glsl */`
varying vec2 vUv; uniform sampler2D tSrc, tAdd; uniform vec2 uPx; uniform float uMix;
void main(){ vec3 s = vec3(0.0); s += texture2D(tSrc, vUv + vec2(-1.0, 0.0) * uPx).rgb * 2.0 + texture2D(tSrc, vUv + vec2(1.0, 0.0) * uPx).rgb * 2.0 + texture2D(tSrc, vUv + vec2(0.0, 1.0) * uPx).rgb * 2.0 + texture2D(tSrc, vUv + vec2(0.0, -1.0) * uPx).rgb * 2.0; s += texture2D(tSrc, vUv + vec2(-1.0, -1.0) * uPx).rgb + texture2D(tSrc, vUv + vec2(1.0, 1.0) * uPx).rgb + texture2D(tSrc, vUv + vec2(-1.0, 1.0) * uPx).rgb + texture2D(tSrc, vUv + vec2(1.0, -1.0) * uPx).rgb + texture2D(tSrc, vUv).rgb * 4.0; gl_FragColor = vec4(texture2D(tAdd, vUv).rgb + s / 16.0 * uMix, 1.0); }`;
const FINAL_FS = /* glsl */`
varying vec2 vUv; uniform sampler2D tScene, tBloom, tAO, tDepth; uniform vec2 uRes, uSunPos; uniform float uBloom, uAO, uVig, uSat, uCon, uDof, uFocus, uNear, uFar, uTime, uRays, uGrain, uFade, uLetter, uWarm, uExposure, uFlash, uAperture; uniform vec3 uTintLo, uTintHi, uSunTint;
vec3 aces(vec3 x){ x *= 0.62; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
float lin(float d){ return uNear * uFar / (uFar - d * (uFar - uNear)); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 scn(vec2 uv){ vec3 c = texture2D(tScene, uv).rgb; float ao = mix(1.0, texture2D(tAO, uv).x, uAO); return c * mix(vec3(ao), vec3(1.0), clamp(dot(c, vec3(0.12)), 0.0, 0.6)); }
void main(){
  vec2 uv = vUv; vec3 c = scn(uv); float d = lin(texture2D(tDepth, uv).x);
  if (uDof > 0.0) {
    float coc = clamp(abs(d - uFocus) / max(uFocus * uAperture, 0.2) - 0.12, 0.0, 1.0) * uDof;
    if (coc > 0.02) { vec3 s = c; float w = 1.0; float a0 = hash(gl_FragCoord.xy) * 6.28; for (int i = 0; i < 28; i++) { float t = (float(i) + 0.5) / 28.0, a = a0 + float(i) * 2.39996; vec2 o = vec2(cos(a) * uRes.y / uRes.x, sin(a)) * sqrt(t) * coc * 0.017; float dd = lin(texture2D(tDepth, uv + o).x); float cc = clamp(abs(dd - uFocus) / max(uFocus * uAperture, 0.2) - 0.12, 0.0, 1.0); float ww = dd < d - 0.6 ? cc : 1.0; vec3 q = scn(uv + o); ww *= 1.0 + 0.35 * min(dot(q, vec3(0.33)), 5.0); s += q * ww; w += ww; } c = s / w; }
  }
  if (uRays > 0.001) { vec2 dl = (uSunPos - uv) / 22.0; vec2 p = uv + dl * hash(gl_FragCoord.xy + uTime); float r = 0.0, w = 1.0; for (int i = 0; i < 22; i++) { float z = texture2D(tDepth, p).x; if (z > 0.99995) r += w * clamp(dot(texture2D(tScene, p).rgb, vec3(0.3)) - 0.35, 0.0, 1.2); w *= 0.94; p += dl; } c += uSunTint * r / 22.0 * uRays; }
  c += texture2D(tBloom, uv).rgb * uBloom;
  c *= uExposure; c = aces(c);
  float l = dot(c, vec3(0.299, 0.587, 0.114)); c = mix(vec3(l), c, uSat); c = mix(c * uTintLo, c * uTintHi, smoothstep(0.0, 0.85, l)); c = mix(c, c * c * (3.0 - 2.0 * c), uCon);
  vec2 q = (uv - 0.5) * vec2(1.05, 1.0); c *= 1.0 - uVig * smoothstep(0.32, 0.95, length(q) * 1.25);
  c = pow(c, vec3(1.0 / 2.2)); c += (hash(uv * uRes + fract(uTime) * 91.0) - 0.5) * uGrain; c = mix(c, vec3(1.0), uFlash);
  float bar = uLetter * 0.115; c *= step(bar, uv.y) * step(uv.y, 1.0 - bar) ; c *= 1.0 - uFade; gl_FragColor = vec4(c, 1.0);
}`;

export class Post {
  constructor(renderer, scene, camera) {
    this.r = renderer; this.scene = scene; this.cam = camera;
    this.opt = { ao: 1, bloom: 1, msaa: 4, scale: 1 };
    const v = (x) => ({ value: x });
    this.ao = new Pass(AO_FS, { tDepth: v(null), uProjInv: v(new THREE.Matrix4()), uProj: v(new THREE.Matrix4()), uRes: v(new THREE.Vector2()), uRadius: v(0.85) });
    this.blur = new Pass(BLUR_FS, { tAO: v(null), uDir: v(new THREE.Vector2()) });
    this.down = new Pass(DOWN_FS, { tSrc: v(null), uPx: v(new THREE.Vector2()), uThr: v(0) });
    this.up = new Pass(UP_FS, { tSrc: v(null), tAdd: v(null), uPx: v(new THREE.Vector2()), uMix: v(0.85) });
    this.fin = new Pass(FINAL_FS, { tScene: v(null), tBloom: v(null), tAO: v(null), tDepth: v(null), uRes: v(new THREE.Vector2()), uSunPos: v(new THREE.Vector2(0.5, 1.2)), uBloom: v(0.10), uAO: v(0.95), uVig: v(0.42), uSat: v(1.04), uCon: v(0.24), uDof: v(0), uFocus: v(10), uAperture: v(0.7), uNear: v(0.1), uFar: v(1000), uTime: v(0), uRays: v(0), uGrain: v(0.018), uFade: v(0), uLetter: v(0), uWarm: v(0), uExposure: v(1), uFlash: v(0), uTintLo: v(new THREE.Vector3(0.95, 1.0, 1.07)), uTintHi: v(new THREE.Vector3(1.035, 1.0, 0.955)), uSunTint: v(new THREE.Color(1, 0.85, 0.6)) });
    this.u = this.fin.u;
    this.resize();
  }
  resize() {
    const s = new THREE.Vector2(); this.r.getDrawingBufferSize(s);
    const w = Math.max(2, Math.round(s.x * this.opt.scale)), h = Math.max(2, Math.round(s.y * this.opt.scale));
    this.dispose();
    const depth = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.opt.msaa, depthTexture: depth, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });
    const mk = (a, b, t = THREE.HalfFloatType) => new THREE.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), { type: t, depthBuffer: false });
    this.a1 = mk(w / 2, h / 2); this.a2 = mk(w / 2, h / 2);
    this.lv = []; this.uv = [];
    for (let i = 1; i <= 6; i++) { this.lv.push(mk(w >> i, h >> i)); if (i < 6) this.uv.push(mk(w >> i, h >> i)); }
    this.w = w; this.h = h;
    this.u.uRes.value.set(w, h);
  }
  dispose() { for (const t of [this.main, this.a1, this.a2, ...(this.lv || []), ...(this.uv || [])]) if (t) { t.depthTexture?.dispose(); t.dispose(); } }
  render(target = null) {
    const { r, cam } = this, u = this.u;
    r.setRenderTarget(this.main); r.clear(); r.render(this.scene, cam);
    const dt = this.main.depthTexture;
    if (this.opt.ao) {
      this.ao.u.tDepth.value = dt; this.ao.u.uProj.value.copy(cam.projectionMatrix); this.ao.u.uProjInv.value.copy(cam.projectionMatrixInverse); this.ao.u.uRes.value.set(this.w / 2, this.h / 2); this.ao.render(r, this.a1);
      this.blur.u.tAO.value = this.a1.texture; this.blur.u.uDir.value.set(2 / this.w, 0); this.blur.render(r, this.a2);
      this.blur.u.tAO.value = this.a2.texture; this.blur.u.uDir.value.set(0, 2 / this.h); this.blur.render(r, this.a1);
    }
    if (this.opt.bloom) {
      let src = this.main;
      this.lv.forEach((t, i) => { this.down.u.tSrc.value = src.texture; this.down.u.uPx.value.set(1 / src.width, 1 / src.height); this.down.u.uThr.value = i ? 0 : 1.15; this.down.render(r, t); src = t; });
      for (let i = this.lv.length - 2; i >= 0; i--) { this.up.u.tSrc.value = src.texture; this.up.u.tAdd.value = this.lv[i].texture; this.up.u.uPx.value.set(1 / src.width, 1 / src.height); this.up.render(r, this.uv[i]); src = this.uv[i]; }
    }
    u.tScene.value = this.main.texture; u.tBloom.value = this.uv[0].texture; u.tAO.value = this.a1.texture; u.tDepth.value = dt; u.uNear.value = cam.near; u.uFar.value = cam.far;
    const ao = u.uAO.value, bl = u.uBloom.value;
    if (!this.opt.ao) u.uAO.value = 0;
    if (!this.opt.bloom) u.uBloom.value = 0;
    this.fin.render(r, target);
    u.uAO.value = ao; u.uBloom.value = bl;
    r.setRenderTarget(null);
  }
}
