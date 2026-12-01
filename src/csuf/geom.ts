import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Pt } from './campusData';

// ─── polygons ───────────────────────────────────────────────────────────────

export function signedArea(p: Pt[]): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [x0, z0] = p[i], [x1, z1] = p[(i + 1) % p.length];
    a += x0 * z1 - x1 * z0;
  }
  return a / 2;
}

/** Orientation used throughout: signedArea > 0, so the outward edge normal is (dz, -dx). */
export function orient(p: Pt[], positive = true): Pt[] {
  return (signedArea(p) > 0) === positive ? p : p.slice().reverse();
}

export function centroid(p: Pt[]): Pt {
  let x = 0, z = 0;
  for (const q of p) { x += q[0]; z += q[1]; }
  return [x / p.length, z / p.length];
}

export function bounds(p: Pt[]): { x0: number; z0: number; x1: number; z1: number } {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  return { x0, z0, x1, z1 };
}

export function pointInPoly(x: number, z: number, p: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i], [xj, zj] = p[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

/** Closest point on segment ab to (x, z). */
export function closestOnSeg(x: number, z: number, a: Pt, b: Pt): Pt {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const l2 = dx * dx + dz * dz || 1;
  const t = THREE.MathUtils.clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0, 1);
  return [a[0] + dx * t, a[1] + dz * t];
}

export function distToPoly(x: number, z: number, p: Pt[]): number {
  let d = Infinity;
  for (let i = 0; i < p.length; i++) {
    const c = closestOnSeg(x, z, p[i], p[(i + 1) % p.length]);
    d = Math.min(d, Math.hypot(x - c[0], z - c[1]));
  }
  return pointInPoly(x, z, p) ? -d : d;
}

export function distToPolyline(x: number, z: number, pts: Pt[]): number {
  let d = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const c = closestOnSeg(x, z, pts[i], pts[i + 1]);
    d = Math.min(d, Math.hypot(x - c[0], z - c[1]));
  }
  return d;
}

/** Simplify: drop vertices that are collinear (within `tol` m) or closer than `minLen`. */
export function cleanRing(p: Pt[], tol = 0.05, minLen = 0.3): Pt[] {
  let out = p.slice();
  for (let pass = 0; pass < 3; pass++) {
    const next: Pt[] = [];
    for (let i = 0; i < out.length; i++) {
      const a = out[(i - 1 + out.length) % out.length], b = out[i], c = out[(i + 1) % out.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const cross = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / (Math.hypot(c[0] - a[0], c[1] - a[1]) || 1);
      if (len < minLen || cross < tol) continue;
      next.push(b);
    }
    if (next.length < 3) break;
    out = next;
  }
  return out;
}

// ─── mesh builders ──────────────────────────────────────────────────────────

/** Geometry accumulator with explicit normals and metre-scaled UVs. */
export class GeoBuilder {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly uv: number[] = [];
  readonly idx: number[] = [];

  /** Outward-facing vertical walls of a ring (positive orientation) from y0 to y1. UVs: u = run (m) / tile, v = y / tile. */
  walls(ring: Pt[], y0: number, y1: number, tileU: number, tileV = tileU, inward = false): void {
    let run = 0;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const dx = b[0] - a[0], dz = b[1] - a[1];
      const len = Math.hypot(dx, dz);
      if (len < 1e-4) continue;
      let nx = dz / len, nz = -dx / len;
      if (inward) { nx = -nx; nz = -nz; }
      const base = this.pos.length / 3;
      this.pos.push(a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y1, a[1]);
      for (let k = 0; k < 4; k++) this.nor.push(nx, 0, nz);
      const u0 = run / tileU, u1 = (run + len) / tileU;
      this.uv.push(u0, y0 / tileV, u1, y0 / tileV, u1, y1 / tileV, u0, y1 / tileV);
      // a0,a1,b0 / b0,a1,b1 faces outward for positive orientation
      if (!inward) this.idx.push(base, base + 3, base + 1, base + 1, base + 3, base + 2);
      else this.idx.push(base, base + 1, base + 3, base + 1, base + 2, base + 3);
      run += len;
    }
  }

  /** Flat cap (roof / ground patch) at height y, facing up (or down). UVs world-planar. */
  cap(outer: Pt[], holes: Pt[][], y: number, tile: number, down = false): void {
    const contour = orient(outer).map(([x, z]) => new THREE.Vector2(x, z));
    const hs = holes.map((h) => orient(h, false).map(([x, z]) => new THREE.Vector2(x, z)));
    let tris: number[][];
    try { tris = THREE.ShapeUtils.triangulateShape(contour, hs); } catch { return; }
    const all = contour.concat(...hs);
    const base = this.pos.length / 3;
    for (const v of all) {
      this.pos.push(v.x, y, v.y);
      this.nor.push(0, down ? -1 : 1, 0);
      this.uv.push(v.x / tile, v.y / tile);
    }
    for (const [a, b, c] of tris) {
      // determine facing from the triangle's winding (in x,z: up-facing needs cross.y > 0)
      const A = all[a], Bv = all[b], C = all[c];
      const cy = (C.x - A.x) * (Bv.y - A.y) - (Bv.x - A.x) * (C.y - A.y);
      const up = cy > 0;
      if (up !== down) this.idx.push(base + a, base + b, base + c);
      else this.idx.push(base + a, base + c, base + b);
    }
  }

  /** Ribbon along a polyline at height y (roads, paths). u across (0..width/tileU), v along (m/tileV). */
  ribbon(pts: Pt[], width: number, y: number, tileU: number, tileV: number): void {
    if (pts.length < 2) return;
    const base = this.pos.length / 3;
    let run = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let tx = b[0] - a[0], tz = b[1] - a[1];
      const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      // miter, limited at sharp corners
      let mx = -tz, mz = tx, scale = 1;
      if (i > 0 && i < pts.length - 1) {
        const ux = p[0] - a[0], uz = p[1] - a[1], ul = Math.hypot(ux, uz) || 1;
        const n1x = -uz / ul, n1z = ux / ul;
        scale = 1 / Math.max(0.5, mx * n1x + mz * n1z);
      }
      if (i > 0) run += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      const hw = (width / 2) * scale;
      this.pos.push(p[0] + mx * hw, y, p[1] + mz * hw, p[0] - mx * hw, y, p[1] - mz * hw);
      this.nor.push(0, 1, 0, 0, 1, 0);
      this.uv.push(0, run / tileV, width / tileU, run / tileV);
      if (i > 0) {
        const k = base + (i - 1) * 2;
        // ensure up-facing: compute with the first quad's winding
        const ax = this.pos[k * 3], az = this.pos[k * 3 + 2];
        const bx = this.pos[(k + 1) * 3], bz = this.pos[(k + 1) * 3 + 2];
        const cx = this.pos[(k + 2) * 3], cz = this.pos[(k + 2) * 3 + 2];
        const up = (cx - ax) * (bz - az) - (bx - ax) * (cz - az) > 0;
        if (up) this.idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
        else this.idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    }
  }

  get empty(): boolean { return this.idx.length === 0; }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

// ─── instanced batching ─────────────────────────────────────────────────────

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();

/**
 * Collects transforms for one shared geometry + material and emits a single InstancedMesh.
 * Used for every repeated architectural element: window units, fins, sills, cornices,
 * parapet caps, rooftop units, lamp posts, cars, trees.
 */
export class InstanceBatch {
  private readonly mats: number[] = [];
  private readonly cols: number[] = [];
  private tinted = false;
  /** Colour used when `add` gets none (lets a whole building's trims share its tint). */
  defaultColor: THREE.Color | null = null;

  constructor(readonly geometry: THREE.BufferGeometry, readonly material: THREE.Material, readonly opts: { castShadow?: boolean; receiveShadow?: boolean; name?: string; maxDist?: number } = {}) {}

  /** Place with position, yaw (rad around Y) and non-uniform scale. */
  add(x: number, y: number, z: number, yaw: number, sx = 1, sy = 1, sz = 1, color?: THREE.Color, pitch = 0): void {
    _e.set(pitch, yaw, 0, 'YXZ');
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(sx, sy, sz));
    for (let i = 0; i < 16; i++) this.mats.push(_m.elements[i]);
    const c = color ?? this.defaultColor;
    if (c) { this.cols.push(c.r, c.g, c.b); this.tinted = true; } else this.cols.push(1, 1, 1);
  }

  /** Oriented box spanning segment a→b (plan), `out` metres outward of the line, from y0 to y1, `depth` thick. */
  addAlong(a: Pt, b: Pt, y0: number, y1: number, depth: number, out: number, extend = 0): void {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len < 1e-3) return;
    const nx = dz / len, nz = -dx / len;
    const cx = (a[0] + b[0]) / 2 + nx * out, cz = (a[1] + b[1]) / 2 + nz * out;
    const yaw = Math.atan2(-dz, dx);
    this.add(cx, (y0 + y1) / 2, cz, yaw, len + extend * 2, y1 - y0, depth);
  }

  get count(): number { return this.mats.length / 16; }

  /**
   * One InstancedMesh per 300 m cell (large batches only), so frustum culling can skip
   * what is off-screen; cells carry `userData.maxDist` for distance culling of small details.
   */
  build(): THREE.Object3D | null {
    const n = this.count;
    if (!n) return null;
    const CELL = 300;
    const buckets = new Map<string, number[]>();
    for (let i = 0; i < n; i++) {
      const key = n > 1500 || this.opts.maxDist ? `${Math.floor(this.mats[i * 16 + 12] / CELL)},${Math.floor(this.mats[i * 16 + 14] / CELL)}` : '0';
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key)!.push(i);
    }
    const meshes = [...buckets.values()].map((ids) => {
      const mesh = new THREE.InstancedMesh(this.geometry, this.material, ids.length);
      ids.forEach((id, k) => {
        mesh.instanceMatrix.array.set(this.mats.slice(id * 16, id * 16 + 16), k * 16);
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (this.tinted) {
        const c = new Float32Array(ids.length * 3);
        ids.forEach((id, k) => c.set(this.cols.slice(id * 3, id * 3 + 3), k * 3));
        mesh.instanceColor = new THREE.InstancedBufferAttribute(c, 3);
      }
      mesh.castShadow = !!this.opts.castShadow;
      mesh.receiveShadow = this.opts.receiveShadow ?? true;
      mesh.name = this.opts.name ?? '';
      mesh.computeBoundingSphere();
      mesh.computeBoundingBox();
      if (this.opts.maxDist) {
        const c = mesh.boundingSphere!.center;
        mesh.userData.cull = { x: c.x, z: c.z, r: this.opts.maxDist + mesh.boundingSphere!.radius };
      }
      return mesh;
    });
    if (meshes.length === 1) return meshes[0];
    const g = new THREE.Group();
    g.name = this.opts.name ?? '';
    g.add(...meshes);
    return g;
  }
}

/** Unit box centred at origin (1×1×1) with proper UVs/normals. */
export const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

/** Merge geometries that share one material into a single mesh. */
export function mergedMesh(geos: THREE.BufferGeometry[], material: THREE.Material, cast = true, receive = true): THREE.Mesh | null {
  const g = geos.filter((x) => x.getIndex()?.count || x.getAttribute('position')?.count);
  if (!g.length) return null;
  const merged = g.length === 1 ? g[0] : mergeGeometries(g, false);
  if (!merged) return null;
  const mesh = new THREE.Mesh(merged, material);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}
