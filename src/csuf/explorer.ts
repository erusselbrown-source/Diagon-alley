import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Pt } from './campusData';
import { bounds, closestOnSeg, pointInPoly } from './geom';

export type ExploreMode = 'walk' | 'fly' | 'overview';

interface Solid { ring: Pt[]; x0: number; z0: number; x1: number; z1: number }

const EYE = 1.68;
const RADIUS = 0.35;

/**
 * First-person campus explorer.
 *  - walk: WASD / arrows + mouse-look (pointer lock), Shift to run, collides with footprints
 *  - fly: free flight (Space / C or E / Q for up / down), no collision
 *  - overview: orbit camera over the whole campus
 * `stick` is fed by the touch joystick; `look()` by touch drags.
 */
export class Explorer {
  mode: ExploreMode = 'overview';
  readonly stick = { x: 0, y: 0 };
  yaw = 0;
  pitch = 0;
  readonly pos = new THREE.Vector3(0, EYE, 0);
  private readonly keys = new Set<string>();
  private readonly solids: Solid[];
  private readonly orbit: OrbitControls;
  private bob = 0;
  private transition = 0;
  private readonly fromPos = new THREE.Vector3();
  private readonly fromQuat = new THREE.Quaternion();
  onModeChange: (m: ExploreMode) => void = () => {};

  constructor(private readonly camera: THREE.PerspectiveCamera, private readonly dom: HTMLElement, rings: Pt[][]) {
    this.solids = rings.map((ring) => ({ ring, ...bounds(ring) }));
    this.orbit = new OrbitControls(camera, dom);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.08;
    this.orbit.maxPolarAngle = Math.PI * 0.47;
    this.orbit.minDistance = 40;
    this.orbit.maxDistance = 1600;
    this.orbit.target.set(-20, 0, -150);
    camera.position.set(520, 520, 620);
    this.orbit.update();

    window.addEventListener('keydown', (e) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== this.dom || this.mode === 'overview') return;
      this.look(e.movementX * 0.0022, e.movementY * 0.0022);
    });
  }

  look(dx: number, dy: number): void {
    this.yaw -= dx;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy, -1.45, 1.45);
  }

  lock(): void {
    if (this.mode !== 'overview' && document.pointerLockElement !== this.dom) this.dom.requestPointerLock?.();
  }

  setMode(m: ExploreMode): void {
    if (m === this.mode) return;
    const prev = this.mode;
    this.mode = m;
    this.orbit.enabled = m === 'overview';
    if (m === 'overview') {
      document.exitPointerLock?.();
      // orbit around what we were looking at
      const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      this.orbit.target.copy(this.pos).addScaledVector(fwd, 30).setY(0);
      this.camera.position.copy(this.pos).addScaledVector(fwd, -160).setY(Math.max(this.pos.y, 160));
      this.orbit.update();
    } else if (prev === 'overview') {
      // drop in at the orbit target, facing the same way
      const t = this.orbit.target;
      const d = new THREE.Vector3().subVectors(t, this.camera.position);
      this.yaw = Math.atan2(-d.x, -d.z);
      this.pitch = m === 'fly' ? -0.35 : 0;
      this.fromPos.copy(this.camera.position);
      this.fromQuat.copy(this.camera.quaternion);
      this.pos.set(t.x, m === 'fly' ? 60 : EYE, t.z);
      if (m === 'walk') this.unstick();
      this.transition = 1;
    } else if (m === 'walk') {
      this.pos.y = EYE;
      this.unstick();
    }
    this.onModeChange(m);
  }

  /** Jump to a spot (from the directory / minimap). */
  teleport(x: number, z: number, yaw?: number): void {
    if (this.mode === 'overview') {
      this.orbit.target.set(x, 0, z);
      const off = new THREE.Vector3().subVectors(this.camera.position, this.orbit.target).setLength(260);
      off.y = Math.max(off.y, 140);
      this.camera.position.set(x, 0, z).add(off);
      this.orbit.update();
      return;
    }
    this.fromPos.copy(this.camera.position);
    this.fromQuat.copy(this.camera.quaternion);
    this.transition = 1;
    this.pos.set(x, this.mode === 'fly' ? Math.max(this.pos.y, 25) : EYE, z);
    if (yaw !== undefined) { this.yaw = yaw; this.pitch = this.mode === 'fly' ? -0.25 : 0.12; }
    if (this.mode === 'walk') this.unstick();
  }

  /** Planar position for the minimap. */
  get planar(): { x: number; z: number; yaw: number } {
    if (this.mode === 'overview') return { x: this.orbit.target.x, z: this.orbit.target.z, yaw: Math.atan2(this.orbit.target.x - this.camera.position.x, this.orbit.target.z - this.camera.position.z) + Math.PI };
    return { x: this.pos.x, z: this.pos.z, yaw: this.yaw };
  }

  update(dt: number): void {
    if (this.mode === 'overview') {
      const k = this.keys, pan = new THREE.Vector3();
      const fwd = new THREE.Vector3().subVectors(this.orbit.target, this.camera.position).setY(0).normalize();
      const right = new THREE.Vector3(-fwd.z, 0, fwd.x);
      if (k.has('KeyW') || k.has('ArrowUp')) pan.add(fwd);
      if (k.has('KeyS') || k.has('ArrowDown')) pan.sub(fwd);
      if (k.has('KeyD') || k.has('ArrowRight')) pan.add(right);
      if (k.has('KeyA') || k.has('ArrowLeft')) pan.sub(right);
      pan.x += right.x * this.stick.x - fwd.x * this.stick.y;
      pan.z += right.z * this.stick.x - fwd.z * this.stick.y;
      if (pan.lengthSq() > 0) {
        pan.multiplyScalar(dt * Math.max(60, this.camera.position.distanceTo(this.orbit.target) * 0.8));
        this.orbit.target.add(pan); this.camera.position.add(pan);
      }
      this.orbit.update(dt);
      return;
    }
    const k = this.keys;
    let f = 0, s = 0, u = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) f += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) f -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) s += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) s -= 1;
    if (k.has('Space') || k.has('KeyE')) u += 1;
    if (k.has('KeyC') || k.has('KeyQ') || k.has('ControlLeft')) u -= 1;
    f -= this.stick.y; s += this.stick.x;
    const mag = Math.hypot(f, s);
    if (mag > 1) { f /= mag; s /= mag; }
    const run = k.has('ShiftLeft') || k.has('ShiftRight');
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    if (this.mode === 'walk') {
      const speed = run ? 9 : 3.2; // jog by default — the campus is ~1 km across
      this.move((fx * f - fz * s) * speed * dt, (fz * f + fx * s) * speed * dt);
      this.bob += Math.hypot(f, s) * dt * (run ? 13 : 8.5);
      this.pos.y = EYE + Math.sin(this.bob) * 0.035 * Math.min(1, Math.hypot(f, s));
    } else {
      const speed = run ? 120 : 35;
      const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      this.pos.x += (fx * cp * f - fz * s) * speed * dt;
      this.pos.z += (fz * cp * f + fx * s) * speed * dt;
      this.pos.y = THREE.MathUtils.clamp(this.pos.y + (sp * f + u) * speed * dt, 2, 900);
    }
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    if (this.transition > 0) {
      this.transition = Math.max(0, this.transition - dt * 1.1);
      const t = 1 - this.transition;
      const e = t * t * (3 - 2 * t);
      this.camera.position.lerpVectors(this.fromPos, this.pos, e);
      this.camera.quaternion.slerpQuaternions(this.fromQuat, q, e);
    } else {
      this.camera.position.copy(this.pos);
      this.camera.quaternion.copy(q);
    }
  }

  /** Slide along walls: push the walker out of any footprint it overlaps. */
  private move(dx: number, dz: number): void {
    this.pos.x += dx;
    this.pos.z += dz;
    for (let iter = 0; iter < 3; iter++) {
      for (const s of this.solids) {
        const x = this.pos.x, z = this.pos.z;
        if (x < s.x0 - 1 || x > s.x1 + 1 || z < s.z0 - 1 || z > s.z1 + 1) continue;
        const inside = pointInPoly(x, z, s.ring);
        let best: Pt | null = null, bd = Infinity;
        for (let i = 0; i < s.ring.length; i++) {
          const c = closestOnSeg(x, z, s.ring[i], s.ring[(i + 1) % s.ring.length]);
          const d = Math.hypot(x - c[0], z - c[1]);
          if (d < bd) { bd = d; best = c; }
        }
        if (!best) continue;
        if (inside) {
          const l = bd || 1e-3;
          this.pos.x = best[0] + ((best[0] - x) / l) * RADIUS;
          this.pos.z = best[1] + ((best[1] - z) / l) * RADIUS;
        } else if (bd < RADIUS) {
          const l = bd || 1e-3;
          this.pos.x = best[0] + ((x - best[0]) / l) * RADIUS;
          this.pos.z = best[1] + ((z - best[1]) / l) * RADIUS;
        }
      }
    }
  }

  /** If a teleport lands inside a footprint, walk outward until free. */
  private unstick(): void {
    for (let r = 0; r < 200; r += 2) {
      for (let a = 0; a < 16; a++) {
        const x = this.pos.x + Math.cos((a / 16) * Math.PI * 2) * r, z = this.pos.z + Math.sin((a / 16) * Math.PI * 2) * r;
        if (!this.solids.some((s) => pointInPoly(x, z, s.ring))) { this.pos.x = x; this.pos.z = z; return; }
      }
    }
  }
}
