import * as THREE from 'three';

// ---------- 遮挡溶解：镜头与焦点之间的物体按抖动图案淡出 ----------
export const FADE = { uFocus: { value: new THREE.Vector3() }, uFocusR: { value: 0 } };
export const FADE_PARS = 'uniform vec3 uFocus; uniform float uFocusR;';
export const FADE_FRAG = `
if (uFocusR > 0.01) { vec3 ab = uFocus - cameraPosition; float t = dot(vWp - cameraPosition, ab) / dot(ab, ab);
  if (t < 0.90) { float d = length(vWp - cameraPosition - ab * max(t, 0.0)); if (d < uFocusR) { float ig = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (ig > smoothstep(uFocusR * 0.55, uFocusR, d) * 0.98) discard; } } }`;
export function fadeable(m) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, FADE);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <project_vertex>', '#include <project_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; ' + FADE_PARS).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>' + FADE_FRAG);
  };
  m.customProgramCacheKey = () => 'fade';
  return m;
}

// 全局共享材质：静态模型用顶点颜色，可共用一个材质
export const matVC = fadeable(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 }));
export const matVCGloss = fadeable(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 0.02 }));
export const matGlass = new THREE.MeshStandardMaterial({ color: 0xbfe3ea, roughness: 0.04, metalness: 0.35, transparent: true, opacity: 0.20, depthWrite: false });
export const matWindow = fadeable(new THREE.MeshStandardMaterial({ color: 0x5b7f92, emissive: 0xffb860, emissiveIntensity: 0, roughness: 0.12, metalness: 0.3 }));
export const matLampOn = new THREE.MeshStandardMaterial({ color: 0xfff1c4, emissive: 0xffc56a, emissiveIntensity: 0, roughness: 0.4 });
export const matGhostOK = new THREE.MeshBasicMaterial({ color: 0x5fc3ff, transparent: true, opacity: 0.5, depthWrite: false });
export const matGhostBad = new THREE.MeshBasicMaterial({ color: 0xff5a4a, transparent: true, opacity: 0.5, depthWrite: false });
