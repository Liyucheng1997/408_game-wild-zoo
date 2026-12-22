// RTS 风格相机：WASD 平移、Q/E 旋转、滚轮缩放、右键旋转、中键平移
import * as THREE from 'three';
import { clamp, lerp } from '../core/geom.js';
import { HALF } from '../core/grid.js';

export class CameraRig {
  constructor(camera, dom) {
    this.cam = camera;
    this.dom = dom;
    this.target = new THREE.Vector3(0, 0, HALF - 18);
    this.yaw = 0;
    this.pitch = 0.85;
    this.dist = 46;
    this.goal = { x: this.target.x, z: this.target.z, yaw: this.yaw, pitch: this.pitch, dist: this.dist };
    this.keys = new Set();
    this.drag = null;
    this.follow = null;
    this.enabled = true;
    this.autoOrbit = false;
    this.on = () => this.enabled;
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    dom.addEventListener('pointerdown', (e) => {
      if (this.enabled && (e.button === 2 || e.button === 1)) {
        this.drag = { b: e.button, x: e.clientX, y: e.clientY };
        dom.setPointerCapture(e.pointerId);
      }
    });
    dom.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
      this.drag.x = e.clientX; this.drag.y = e.clientY;
      if (this.drag.b === 2 && !e.shiftKey) {
        this.goal.yaw -= dx * 0.006;
        this.goal.pitch = clamp(this.goal.pitch + dy * 0.004, 0.10, 1.45);
      } else {
        const k = this.dist * 0.0022;
        this.pan(-dx * k, -dy * k);
      }
    });
    dom.addEventListener('pointerup', (e) => { if (this.drag && (e.button === this.drag.b)) this.drag = null; });
    dom.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (!this.enabled) return;
      this.goal.dist = clamp(this.goal.dist * (1 + Math.sign(e.deltaY) * 0.12), 4, 120);
    }, { passive: false });
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }
  pan(dx, dz) {
    this.follow = null;
    const c = Math.cos(this.goal.yaw), s = Math.sin(this.goal.yaw);
    this.goal.x += dx * c + dz * s;
    this.goal.z += -dx * s + dz * c;
    this.clampGoal();
  }
  clampGoal() {
    this.goal.x = clamp(this.goal.x, -HALF - 10, HALF + 10);
    this.goal.z = clamp(this.goal.z, -HALF - 10, HALF + 30);
  }
  focus(x, z, dist) {
    this.goal.x = x; this.goal.z = z;
    if (dist) this.goal.dist = dist;
  }
  // 直接跳到某个机位
  snap(x, z, dist, pitch, yaw) { this.follow = null; Object.assign(this.goal, { x, z, dist, pitch, yaw: yaw ?? this.goal.yaw }); this.target.set(x, 0, z); this.dist = dist * 0.8; this.pitch = pitch; this.yaw = this.goal.yaw; }
  update(dt) {
    if (this.enabled) {
      const sp = this.dist * 0.9 * dt;
      let mx = 0, mz = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) mz -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) mz += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
      if (mx || mz) this.pan(mx * sp, mz * sp);
      if (this.keys.has('KeyQ')) this.goal.yaw += dt * 1.6;
      if (this.keys.has('KeyE')) this.goal.yaw -= dt * 1.6;
      if (this.keys.has('KeyZ')) this.goal.dist = clamp(this.goal.dist * (1 - dt), 6, 140);
      if (this.keys.has('KeyX')) this.goal.dist = clamp(this.goal.dist * (1 + dt), 6, 140);
    }
    if (this.autoOrbit) this.goal.yaw += dt * 0.05;
    if (this.follow) {
      const p = this.follow();
      if (p) { this.goal.x = p.x; this.goal.z = p.z; } else this.follow = null;
    }
    const k = 1 - Math.exp(-dt * 8);
    this.target.x = lerp(this.target.x, this.goal.x, k);
    this.target.z = lerp(this.target.z, this.goal.z, k);
    this.yaw = lerp(this.yaw, this.goal.yaw, k);
    this.pitch = lerp(this.pitch, this.goal.pitch, k);
    this.dist = lerp(this.dist, this.goal.dist, k);
    const ty = this.follow ? 1 : clamp((9 - this.dist) * 0.18, 0, 1);
    this.target.y = lerp(this.target.y, ty, k);
    const cp = Math.cos(this.pitch), sp2 = Math.sin(this.pitch);
    this.cam.position.set(
      this.target.x + Math.sin(this.yaw) * cp * this.dist,
      this.target.y + sp2 * this.dist,
      this.target.z + Math.cos(this.yaw) * cp * this.dist,
    );
    this.cam.position.y = Math.max(0.5, this.cam.position.y);
    this.cam.lookAt(this.target);
  }
}
