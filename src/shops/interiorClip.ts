/**
 * Keep walk-in rooms clear of neighbouring buildings.
 *
 * Shops are chord-aligned boxes, so on the concave side of the S-curve a deep
 * neighbour's party wall can angle into the next shop's footprint. That is
 * invisible from the street, but a walk-in interior would show a brick wall
 * slicing through the room. After street-wide batching we cut every batched
 * triangle out of each interior's room volume (polygon clipping against the
 * room box, attributes interpolated), so only the interior's own lining is
 * left inside. Geometry outside the boxes is untouched.
 */
import * as THREE from 'three';
import type { ShopInterior } from './interior';

interface Box { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }
type Vert = { p: THREE.Vector3; a: number[] };

/** Room volume (local): the walkable rects behind the building line, floor to ceiling, as one box. */
function roomBox(it: ShopInterior): Box | null {
  const rs = it.room.rects.filter((r) => r.z1 < -1.0);
  if (!rs.length) return null;
  return {
    x0: Math.min(...rs.map((r) => r.x0)), x1: Math.max(...rs.map((r) => r.x1)),
    z0: Math.min(...rs.map((r) => r.z0)), z1: Math.max(...rs.map((r) => r.z1)),
    y0: it.room.floor - 0.2, y1: it.room.ceiling - 0.01,
  };
}

/** Planes as (axis, sign, value): inside when sign * (p[axis] − value) ≥ 0. */
function planes(b: Box): [0 | 1 | 2, number, number][] {
  return [[0, 1, b.x0], [0, -1, b.x1], [1, 1, b.y0], [1, -1, b.y1], [2, 1, b.z0], [2, -1, b.z1]];
}

function split(poly: Vert[], axis: 0 | 1 | 2, sign: number, value: number): [Vert[], Vert[]] {
  const ins: Vert[] = [], outs: Vert[] = [];
  const d = (v: Vert) => sign * (v.p.getComponent(axis) - value);
  for (let i = 0; i < poly.length; i++) {
    const A = poly[i], B = poly[(i + 1) % poly.length];
    const da = d(A), db = d(B);
    (da >= 0 ? ins : outs).push(A);
    if ((da >= 0) !== (db >= 0)) {
      const t = da / (da - db);
      const v: Vert = { p: A.p.clone().lerp(B.p, t), a: A.a.map((x, k) => x + (B.a[k] - x) * t) };
      ins.push(v); outs.push({ p: v.p.clone(), a: v.a.slice() });
    }
  }
  return [ins.length >= 3 ? ins : [], outs.length >= 3 ? outs : []];
}

/** Remove the parts of a world-space geometry that fall inside `box` (in the frame `inv` maps to). Returns null if untouched. */
function clipGeometry(geo: THREE.BufferGeometry, inv: THREE.Matrix4, worldBox: THREE.Box3, box: Box): THREE.BufferGeometry | null {
  if (!geo.boundingBox) geo.computeBoundingBox();
  if (!geo.boundingBox!.intersectsBox(worldBox)) return null;
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const names = Object.keys(g.attributes);
  const attrs = names.map((n) => g.getAttribute(n) as THREE.BufferAttribute);
  const sizes = attrs.map((a) => a.itemSize);
  const out: number[][] = attrs.map(() => []);
  const pl = planes(box);
  let changed = false;
  const tb = new THREE.Box3();
  const tv = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const emitVertex = (vals: number[]) => { let o = 0; sizes.forEach((s, k) => { for (let j = 0; j < s; j++) out[k].push(vals[o + j]); o += s; }); };
  const read = (i: number) => { const vals: number[] = []; attrs.forEach((a, k) => { for (let j = 0; j < sizes[k]; j++) vals.push(a.getComponent(i, j)); }); return vals; };
  const nrmIdx = names.indexOf('normal');
  const nrmOff = nrmIdx >= 0 ? sizes.slice(0, nrmIdx).reduce((s, x) => s + x, 0) : -1;
  for (let t = 0; t < pos.count; t += 3) {
    for (let k = 0; k < 3; k++) tv[k].fromBufferAttribute(pos, t + k);
    tb.setFromPoints(tv);
    if (!tb.intersectsBox(worldBox)) { for (let k = 0; k < 3; k++) emitVertex(read(t + k)); continue; }
    const poly: Vert[] = [0, 1, 2].map((k) => ({ p: tv[k].clone().applyMatrix4(inv), a: read(t + k) }));
    if (pl.some(([ax, sg, val]) => poly.every((v) => sg * (v.p.getComponent(ax) - val) < 0))) { for (const v of poly) emitVertex(v.a); continue; }
    // keep everything outside the box: peel off the part outside each plane in turn
    let rest = poly;
    const keep: Vert[][] = [];
    for (const [ax, sg, val] of pl) {
      if (!rest.length) break;
      const [ins, outs] = split(rest, ax, sg, val);
      if (outs.length) keep.push(outs);
      rest = ins;
    }
    changed = true;
    for (const k of keep) for (let i = 1; i + 1 < k.length; i++) for (const v of [k[0], k[i], k[i + 1]]) {
      if (nrmOff >= 0) { const n = new THREE.Vector3(v.a[nrmOff], v.a[nrmOff + 1], v.a[nrmOff + 2]).normalize(); v.a[nrmOff] = n.x; v.a[nrmOff + 1] = n.y; v.a[nrmOff + 2] = n.z; }
      emitVertex(v.a);
    }
  }
  if (!changed) return null;
  const res = new THREE.BufferGeometry();
  names.forEach((n, k) => res.setAttribute(n, new THREE.Float32BufferAttribute(out[k], sizes[k])));
  res.computeBoundingBox();
  res.computeBoundingSphere();
  return res;
}

/** Cut every batched (world-space) mesh under `batched` out of each interior's room volume. */
export function clearInteriorVolumes(batched: THREE.Object3D, interiors: { interior: ShopInterior; matrix: THREE.Matrix4 }[]): number {
  let cut = 0;
  for (const { interior, matrix } of interiors) {
    const box = roomBox(interior);
    if (!box) continue;
    const inv = matrix.clone().invert();
    const worldBox = new THREE.Box3(new THREE.Vector3(box.x0, box.y0, box.z0), new THREE.Vector3(box.x1, box.y1, box.z1)).applyMatrix4(matrix);
    batched.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh) return;
      const g = clipGeometry(m.geometry, inv, worldBox, box);
      if (!g) return;
      m.geometry.dispose();
      m.geometry = g;
      cut++;
    });
  }
  return cut;
}
