// 场景、天空、昼夜光照、地形、水面、道路与园外风景
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { N, TILE, HALF, WATER_Y, T, TERRAINS, grid, idx, inB } from '../core/grid.js';
import { fbm, pnoise2, smooth, lerp, clamp, rng, lump, xf, tint, merge, paint } from '../core/geom.js';
import { matVC, matLampOn } from '../core/mats.js';
import { foliageGeo, buildEntrance } from '../models/props.js';

export const W = {};
const EXT = 128, SEG = 256, VR = SEG + 1;

// ---------- 程序化贴图 ----------
function canvasTex(size, draw, srgb = true) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const g = cv.getContext('2d');
  draw(g, size);
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function grassDetail() {
  return canvasTex(256, (g, S) => {
    const im = g.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const n = pnoise2(x / 16, y / 16, S / 16, 1) * 0.5 + pnoise2(x / 4, y / 4, S / 4, 2) * 0.3 + pnoise2(x, y, S, 3) * 0.2;
      const v = 200 + (n - 0.5) * 90;
      const k = (y * S + x) * 4;
      im.data[k] = im.data[k + 1] = im.data[k + 2] = clamp(v, 0, 255);
      im.data[k + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  });
}
function pathTexture() {
  return canvasTex(256, (g, S) => {
    g.fillStyle = '#8f8676';
    g.fillRect(0, 0, S, S);
    const R = rng(5);
    const rows = 4, h = S / rows;
    for (let r = 0; r < rows; r++) {
      const cols = 3 + (r % 2);
      const w = S / cols;
      const off = r % 2 ? w / 2 : 0;
      for (let c = -1; c < cols + 1; c++) {
        const x = c * w + off;
        const v = 196 + R() * 30;
        g.fillStyle = `rgb(${v},${v - 8},${v - 22})`;
        const pad = 5;
        g.beginPath();
        g.roundRect(x + pad, r * h + pad, w - pad * 2, h - pad * 2, 10);
        g.fill();
        for (let k = 0; k < 30; k++) {
          g.fillStyle = `rgba(80,70,50,${R() * 0.12})`;
          g.fillRect(x + pad + R() * (w - pad * 2), r * h + pad + R() * (h - pad * 2), 2, 2);
        }
      }
    }
  });
}
function waterNormal() {
  const S = 256;
  const hgt = new Float32Array(S * S);
  const waves = [];
  const R = rng(9);
  for (let k = 0; k < 14; k++) waves.push([R.int(-6, 6), R.int(-6, 6), R() * 6.28, 0.3 + R() * 0.7]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let v = 0;
    for (const [a, b, p, amp] of waves) v += Math.sin(((a * x + b * y) / S) * Math.PI * 2 + p) * amp / (Math.abs(a) + Math.abs(b) + 1);
    v += pnoise2(x / 8, y / 8, S / 8, 4) * 0.6;
    hgt[y * S + x] = v;
  }
  return canvasTex(S, (g) => {
    const im = g.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const hx = hgt[y * S + ((x + 1) % S)] - hgt[y * S + ((x - 1 + S) % S)];
      const hy = hgt[((y + 1) % S) * S + x] - hgt[((y - 1 + S) % S) * S + x];
      const nx = -hx * 2, ny = -hy * 2, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      const k = (y * S + x) * 4;
      im.data[k] = (nx / l * 0.5 + 0.5) * 255;
      im.data[k + 1] = (ny / l * 0.5 + 0.5) * 255;
      im.data[k + 2] = (nz / l * 0.5 + 0.5) * 255;
      im.data[k + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  }, false);
}

// ---------- 初始化 ----------
export function initWorld(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  container.appendChild(renderer.domElement);
  W.renderer = renderer;

  const scene = new THREE.Scene();
  W.scene = scene;
  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.3, 2500);
  W.camera = camera;

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.6;

  // 天空
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, sunVis: { value: 1 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*p; gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunCol; uniform float sunVis; varying vec3 vDir;
      void main(){ vec3 d = normalize(vDir); float h = d.y;
        vec3 c = mix(hor, top, pow(clamp(h,0.,1.), 0.55));
        c = mix(c, hor*0.75, smoothstep(0., -0.25, h));
        float s = max(dot(d, normalize(sunDir)), 0.);
        c += sunCol * (pow(s, 900.)*6. + pow(s, 12.)*0.35) * sunVis;
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), skyMat);
  sky.frustumCulled = false;
  scene.add(sky);
  W.sky = sky;

  // 星星
  const starG = new THREE.BufferGeometry();
  const sp = [];
  const R = rng(3);
  for (let i = 0; i < 1500; i++) {
    const u = R() * 2 - 1, a = R() * Math.PI * 2;
    const y = Math.abs(u) * 0.95 + 0.05;
    const r = Math.sqrt(1 - y * y);
    sp.push(Math.cos(a) * r * 1400, y * 1400, Math.sin(a) * r * 1400);
  }
  starG.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const stars = new THREE.Points(starG, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
  stars.frustumCulled = false;
  scene.add(stars);
  W.stars = stars;

  // 光照
  const sun = new THREE.DirectionalLight(0xffffff, 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 260;
  scene.add(sun, sun.target);
  W.sun = sun;
  const hemi = new THREE.HemisphereLight(0xbcd7f0, 0x6a6248, 0.9);
  scene.add(hemi);
  W.hemi = hemi;
  scene.fog = new THREE.Fog(0xc4dcef, 160, 520);

  buildTerrain();
  buildWater();
  buildPathMeshes();
  buildScenery();
  buildClouds();

  const ent = buildEntrance();
  ent.position.set(0, 0, HALF + 0.6);
  scene.add(ent);
  W.entrance = ent;

  // 选择/悬停高亮
  const hl = new THREE.InstancedMesh(new THREE.BoxGeometry(TILE * 0.96, 0.06, TILE * 0.96), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false }), N * N);
  hl.count = 0;
  hl.renderOrder = 5;
  hl.frustumCulled = false;
  hl.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * N * 3), 3);
  scene.add(hl);
  W.hl = hl;

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
  return W;
}

// ---------- 地形 ----------
const heights = new Float32Array(VR * VR);
const tcols = TERRAINS.map((t) => new THREE.Color(t.color));
const wetCol = new THREE.Color('#4f5a3c'), deepCol = new THREE.Color('#2d4a4c');
const outerA = new THREE.Color('#5f8f42'), outerB = new THREE.Color('#7ea552'), rockC = new THREE.Color('#8a8578');
const _c = new THREE.Color(), _c2 = new THREE.Color();

function outerHeight(wx, wz) {
  const d = Math.max(Math.abs(wx), Math.abs(wz)) - HALF;
  if (d <= 0) return 0;
  let h = smooth(3, 34, d) * (3 + fbm(wx * 0.035, 0, wz * 0.035, 4, 9) * 22);
  if (wz > HALF - 2) h *= smooth(7, 14, Math.abs(wx));
  return h;
}

function cellsTouching(u) {
  if (u % 2 === 1) return [(u - 1) / 2];
  const a = u / 2 - 1, b = u / 2;
  return [a, b].filter((v) => v >= 0 && v < N);
}

function computeVertex(ix, iy, pos, col) {
  const wx = -EXT + ix, wz = -EXT + iy;
  const k = iy * VR + ix;
  let h, r, g, b;
  if (Math.abs(wx) <= HALF && Math.abs(wz) <= HALF) {
    const cs = cellsTouching(wx + HALF), rs = cellsTouching(wz + HALF);
    let n = 0, wc = 0;
    _c.setRGB(0, 0, 0);
    for (const ci of cs) for (const rj of rs) {
      const t = grid.terrain[idx(ci, rj)];
      if (t === T.WATER) wc++;
      else _c.add(tcols[t]);
      n++;
    }
    const wf = wc / n;
    if (n - wc > 0) _c.multiplyScalar(1 / (n - wc)); else _c.copy(wetCol);
    const v = 0.9 + fbm(wx * 0.3, 0, wz * 0.3, 3, 2) * 0.2;
    _c.multiplyScalar(v);
    if (wf > 0) _c.lerp(wf >= 1 ? deepCol : wetCol, Math.min(1, wf * 1.4));
    h = -1.7 * Math.pow(wf, 0.85);
    r = _c.r; g = _c.g; b = _c.b;
  } else {
    h = outerHeight(wx, wz);
    _c.copy(outerA).lerp(outerB, fbm(wx * 0.08, 0, wz * 0.08, 3, 4));
    _c.lerp(rockC, smooth(12, 22, h) * 0.6);
    if (wz > HALF && Math.abs(wx) < 7) _c.lerp(_c2.set('#77706a'), smooth(6.5, 5, Math.abs(wx)));
    r = _c.r; g = _c.g; b = _c.b;
  }
  heights[k] = h;
  pos.setY(k, h);
  col[k * 3] = r; col[k * 3 + 1] = g; col[k * 3 + 2] = b;
}

function buildTerrain() {
  const g = new THREE.PlaneGeometry(EXT * 2, EXT * 2, SEG, SEG);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let iy = 0; iy < VR; iy++) for (let ix = 0; ix < VR; ix++) computeVertex(ix, iy, pos, col);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  // UV 放大用于细节贴图
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 48, uv.getY(i) * 48);
  g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: grassDetail(), roughness: 0.95, metalness: 0 });
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true;
  W.scene.add(m);
  W.terrain = m;
  W.terrainCol = col;
}

let terrainDirty = false;
export function markTerrainDirty() { terrainDirty = true; }
function refreshTerrain() {
  const g = W.terrain.geometry;
  const pos = g.attributes.position;
  const col = W.terrainCol;
  const lo = EXT - HALF, hi = EXT + HALF;
  for (let iy = lo; iy <= hi; iy++) for (let ix = lo; ix <= hi; ix++) computeVertex(ix, iy, pos, col);
  pos.needsUpdate = true;
  g.attributes.color.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingSphere();
}

export function heightAt(x, z) {
  const fx = x + EXT, fz = z + EXT;
  const ix = Math.floor(fx), iz = Math.floor(fz);
  if (ix < 0 || iz < 0 || ix >= SEG || iz >= SEG) return 0;
  const tx = fx - ix, tz = fz - iz;
  const h00 = heights[iz * VR + ix], h10 = heights[iz * VR + ix + 1], h01 = heights[(iz + 1) * VR + ix], h11 = heights[(iz + 1) * VR + ix + 1];
  return lerp(lerp(h00, h10, tx), lerp(h01, h11, tx), tz);
}

// ---------- 水面 ----------
function buildWater() {
  const nm = waterNormal();
  nm.repeat.set(12, 12);
  const nm2 = nm.clone();
  const mat = new THREE.MeshStandardMaterial({ color: 0x2c7590, roughness: 0.06, metalness: 0.15, transparent: true, opacity: 0.84, normalMap: nm, normalScale: new THREE.Vector2(0.45, 0.45) });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2 + 2, HALF * 2 + 2), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = WATER_Y;
  m.receiveShadow = true;
  W.scene.add(m);
  W.water = m;
  W.waterNM = nm;
}

// ---------- 道路 ----------
function buildPathMeshes() {
  const pg = new THREE.BoxGeometry(TILE, 0.1, TILE);
  pg.translate(0, 0.0, 0);
  const pm = new THREE.InstancedMesh(pg, new THREE.MeshStandardMaterial({ map: pathTexture(), roughness: 0.92 }), N * N);
  pm.receiveShadow = true;
  pm.count = 0;
  pm.frustumCulled = false;
  W.scene.add(pm);
  W.pathMesh = pm;
  const cg = new THREE.BoxGeometry(TILE, 0.16, 0.14);
  const cm = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ color: 0x77746c, roughness: 0.85 }), N * N * 4);
  cm.receiveShadow = true;
  cm.castShadow = true;
  cm.count = 0;
  cm.frustumCulled = false;
  W.scene.add(cm);
  W.curbMesh = cm;
  // 园外道路
  const road = new THREE.Mesh(new THREE.BoxGeometry(6, 0.1, 64), new THREE.MeshStandardMaterial({ map: pathTexture(), roughness: 0.92 }));
  road.material.map = road.material.map.clone();
  road.material.map.repeat.set(3, 32);
  road.material.map.needsUpdate = true;
  road.position.set(0, 0.02, HALF + 32);
  road.receiveShadow = true;
  W.scene.add(road);
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
export function rebuildPaths() {
  const pm = W.pathMesh, cm = W.curbMesh;
  let n = 0, c = 0;
  const yAxis = new THREE.Vector3(0, 1, 0);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = idx(i, j);
    if (!grid.path[k]) continue;
    const x = -HALF + i * TILE + 1, z = -HALF + j * TILE + 1;
    _p.set(x, 0.05, z);
    _q.identity();
    _m.compose(_p, _q, _s);
    pm.setMatrixAt(n++, _m);
    const sides = [[0, -1, 0], [0, 1, 0], [1, 0, Math.PI / 2], [-1, 0, Math.PI / 2]];
    for (const [di, dj, rot] of sides) {
      const ni = i + di, nj = j + dj;
      let open = inB(ni, nj) && grid.path[idx(ni, nj)];
      if (!inB(ni, nj) && grid.locked[k]) open = true;
      if (open) continue;
      _p.set(x + di * 0.93, 0.08, z + dj * 0.93);
      _q.setFromAxisAngle(yAxis, rot);
      _m.compose(_p, _q, _s);
      cm.setMatrixAt(c++, _m);
    }
  }
  pm.count = n;
  cm.count = c;
  pm.instanceMatrix.needsUpdate = true;
  cm.instanceMatrix.needsUpdate = true;
}

// ---------- 园外风景 ----------
function buildScenery() {
  const R = rng(77);
  const types = [['oak', 0], ['oak', 1], ['pine', 0], ['pine', 2], ['acacia', 1]];
  for (const [type, v] of types) {
    const geo = foliageGeo(type, v);
    const inst = new THREE.InstancedMesh(geo, matVC, 140);
    let n = 0;
    for (let tries = 0; tries < 2000 && n < 140; tries++) {
      const x = R.range(-EXT + 4, EXT - 4), z = R.range(-EXT + 4, EXT - 4);
      const d = Math.max(Math.abs(x), Math.abs(z)) - HALF;
      if (d < 5) continue;
      if (z > HALF && Math.abs(x) < 12) continue;
      if (type === 'pine' && outerHeight(x, z) < 8) continue;
      if (type !== 'pine' && outerHeight(x, z) > 14) continue;
      const s = R.range(0.9, 1.6);
      _p.set(x, outerHeight(x, z) - 0.2, z);
      _q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), R() * 6.28);
      _m.compose(_p, _q, new THREE.Vector3(s, s, s));
      inst.setMatrixAt(n++, _m);
    }
    inst.count = n;
    inst.castShadow = false;
    inst.receiveShadow = true;
    W.scene.add(inst);
  }
  // 园区边界绿篱
  const parts = [];
  const hedge = (x, z, sx, sz) => {
    const l = lump(1, 1, 0.25, 0.8, Math.floor(x * 3 + z * 7));
    xf(l, [x, 0.6, z], [0, 0, 0], [sx, 0.85, sz]);
    parts.push(l);
  };
  for (let a = -HALF; a < HALF; a += 1.6) {
    hedge(a + 0.8, -HALF - 1.1, 1.1, 0.8);
    hedge(-HALF - 1.1, a + 0.8, 0.8, 1.1);
    hedge(HALF + 1.1, a + 0.8, 0.8, 1.1);
    if (Math.abs(a + 0.8) > 12) hedge(a + 0.8, HALF + 1.1, 1.1, 0.8);
  }
  const hg = merge(parts);
  const a = new THREE.Color('#2f5a2a'), b = new THREE.Color('#4f8238');
  paint(hg, (x, y, z, o, nx, ny) => o.copy(a).lerp(b, fbm(x * 1.5, y * 1.5, z * 1.5, 2, 3) * 0.7 + Math.max(0, ny) * 0.3));
  const hm = new THREE.Mesh(hg, matVC);
  hm.castShadow = true;
  hm.receiveShadow = true;
  W.scene.add(hm);
}

function buildClouds() {
  const R = rng(21);
  W.clouds = [];
  const cmat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0x8899aa, emissiveIntensity: 0.25, flatShading: true, transparent: true, opacity: 0.92 });
  W.cloudMat = cmat;
  for (let k = 0; k < 14; k++) {
    const parts = [];
    const n = 4 + R.int(0, 4);
    for (let i = 0; i < n; i++) {
      const l = lump(R.range(4, 8), 1, 0.25, 0.2, k * 10 + i);
      xf(l, [i * 5 - n * 2.5 + R.range(-1, 1), R.range(-1, 2), R.range(-3, 3)], [0, 0, 0], [1, 0.55, 1]);
      parts.push(l);
    }
    const g = merge(parts);
    const m = new THREE.Mesh(g, cmat);
    m.position.set(R.range(-600, 600), R.range(110, 170), R.range(-600, 600));
    m.userData.v = R.range(1.5, 4);
    W.scene.add(m);
    W.clouds.push(m);
  }
}

// ---------- 昼夜 ----------
const KF = [
  { h: 0, top: '#081022', hor: '#16223f', sun: '#8fa4e0', si: 0.35, hs: '#34467a', hg: '#161b28', hi: 0.48, fog: '#121b30', env: 0.12, exp: 1.0, night: 1 },
  { h: 5.2, top: '#0b1430', hor: '#22305a', sun: '#8fa4e0', si: 0.35, hs: '#34467a', hg: '#161b28', hi: 0.48, fog: '#162038', env: 0.12, exp: 1.0, night: 1 },
  { h: 6.4, top: '#46659e', hor: '#f3a774', sun: '#ffb27a', si: 1.2, hs: '#8fa2c8', hg: '#5a4a3a', hi: 0.6, fog: '#d9a888', env: 0.35, exp: 1.0, night: 0.25 },
  { h: 8.5, top: '#3f82d1', hor: '#bad6ee', sun: '#fff3dc', si: 2.7, hs: '#bfd9f2', hg: '#6d6449', hi: 0.85, fog: '#c2daee', env: 0.65, exp: 1.0, night: 0 },
  { h: 16.5, top: '#3f82d1', hor: '#bad6ee', sun: '#fff3dc', si: 2.7, hs: '#bfd9f2', hg: '#6d6449', hi: 0.85, fog: '#c2daee', env: 0.65, exp: 1.0, night: 0 },
  { h: 19.0, top: '#3d5390', hor: '#f49660', sun: '#ff9a5a', si: 1.6, hs: '#9a9ac0', hg: '#5a4436', hi: 0.6, fog: '#e2a07c', env: 0.4, exp: 1.0, night: 0.15 },
  { h: 20.6, top: '#111938', hor: '#3a3263', sun: '#8fa4e0', si: 0.35, hs: '#34467a', hg: '#161b28', hi: 0.48, fog: '#1d1f3a', env: 0.12, exp: 1.0, night: 0.9 },
  { h: 24, top: '#081022', hor: '#16223f', sun: '#8fa4e0', si: 0.35, hs: '#34467a', hg: '#161b28', hi: 0.48, fog: '#121b30', env: 0.12, exp: 1.0, night: 1 },
];
const ca = new THREE.Color(), cb = new THREE.Color();
function lc(key, a, b, t, out) { return out.copy(ca.set(a[key])).lerp(cb.set(b[key]), t); }
const sunDir = new THREE.Vector3();
W.night = 0;

export function setTime(hour, focus) {
  let a = KF[0], b = KF[1];
  for (let i = 0; i < KF.length - 1; i++) if (hour >= KF[i].h && hour <= KF[i + 1].h) { a = KF[i]; b = KF[i + 1]; break; }
  const t = smooth(0, 1, (hour - a.h) / (b.h - a.h || 1));
  const sky = W.sky.material.uniforms;
  lc('top', a, b, t, sky.top.value);
  lc('hor', a, b, t, sky.hor.value);
  lc('sun', a, b, t, W.sun.color);
  sky.sunCol.value.copy(W.sun.color);
  W.sun.intensity = lerp(a.si, b.si, t);
  lc('hs', a, b, t, W.hemi.color);
  lc('hg', a, b, t, W.hemi.groundColor);
  W.hemi.intensity = lerp(a.hi, b.hi, t);
  lc('fog', a, b, t, W.scene.fog.color);
  W.scene.environmentIntensity = lerp(a.env, b.env, t);
  const night = lerp(a.night, b.night, t);
  W.night = night;
  // 太阳/月亮方向
  const ang = ((hour - 6) / 14) * Math.PI;
  const el = Math.sin(ang);
  if (el > 0.02) sunDir.set(Math.cos(ang) * 0.85, el * 0.95 + 0.05, 0.45).normalize();
  else sunDir.set(-0.35, 0.8, -0.45).normalize();
  sky.sunDir.value.copy(sunDir);
  sky.sunVis.value = el > 0.02 ? 1 : 0.15;
  W.stars.material.opacity = night * 0.9;
  matLampOn.emissiveIntensity = night * 3.2;
  W.cloudMat.color.copy(W.hemi.color).lerp(ca.set('#ffffff'), 0.6);
  W.cloudMat.emissive.copy(W.scene.fog.color).multiplyScalar(0.4);
  if (focus) placeSun(focus.x, focus.z, focus.r);
}

export function placeSun(x, z, r) {
  const s = W.sun;
  const sc = s.shadow.camera;
  const size = clamp(r, 22, 80);
  if (sc.right !== size) {
    sc.left = -size; sc.right = size; sc.top = size; sc.bottom = -size;
    sc.updateProjectionMatrix();
  }
  // 对齐到阴影贴图像素，减少闪烁
  const texel = (size * 2) / s.shadow.mapSize.x;
  x = Math.round(x / texel) * texel;
  z = Math.round(z / texel) * texel;
  s.target.position.set(x, 0, z);
  s.position.set(x + sunDir.x * 120, sunDir.y * 120, z + sunDir.z * 120);
}

export function worldFrame(dt, t) {
  if (terrainDirty) { terrainDirty = false; refreshTerrain(); }
  W.waterNM.offset.set(t * 0.012, t * 0.007);
  for (const c of W.clouds) {
    c.position.x += c.userData.v * dt;
    if (c.position.x > 700) c.position.x = -700;
  }
  const flags = W.entrance.userData.flags;
  for (const f of flags) {
    const p = f.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + 0.55;
      p.setZ(i, Math.sin(x * 5 - t * 6) * 0.08 * x);
    }
    p.needsUpdate = true;
  }
}
