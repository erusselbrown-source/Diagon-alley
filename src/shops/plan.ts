/**
 * Street placement: hero shops at fixed slots, then every remaining stretch of
 * building line on both sides (between the courtyard, alcoves, Knockturn's
 * mouth and Gringotts) is packed with procedurally varied fillers — no voids.
 * Shop doors become the street's stoop sites.
 */
import * as THREE from 'three';
import type { ShopInterior } from './interior';
import { clearInteriorVolumes } from './interiorClip';
import { SeededRandom } from '../core/random';
import { chamferBox, mergeByCell, type Animator, type Kit } from '../architecture/kit';
import type { Side, StoopSite, StreetLayout } from '../architecture/street';
import { createFiller, TRADES } from './fillers';
import type { ShopModule } from './index';

export interface Placement { module: ShopModule; side: Side; s0: number }

export function planStreet(layout: StreetLayout, heroes: Placement[], seed = 'diagon-alley:plan'): Placement[] {
  const rng = new SeededRandom(seed);
  const out: Placement[] = [...heroes];
  for (const h of heroes) {
    if (!layout.isFrontageFree(h.side, h.s0, h.s0 + h.module.frontage)) console.warn(`[plan] ${h.module.name} overlaps a reserved stretch`);
  }
  // Deal trades round-robin (shuffled) so all twelve appear before any repeats.
  const order = [...TRADES];
  for (let i = order.length - 1; i > 0; i--) { const j = rng.int(0, i); [order[i], order[j]] = [order[j], order[i]]; }
  let deal = 0;
  const used = new Map<string, number>();

  for (const side of ['left', 'right'] as const) {
    const blocked: [number, number][] = [
      ...layout.reservations.filter((r) => r.side === side).map((r) => [r.s0, r.s1] as [number, number]),
      ...heroes.filter((h) => h.side === side).map((h) => [h.s0, h.s0 + h.module.frontage] as [number, number]),
    ].sort((a, b) => a[0] - b[0]);
    let cursor = 0.5;
    const free: [number, number][] = [];
    for (const [a, b] of blocked) {
      if (a > cursor) free.push([cursor, Math.min(a, layout.length)]);
      cursor = Math.max(cursor, b);
    }
    if (cursor < layout.length) free.push([cursor, layout.length]);

    for (const [a, b] of free) {
      const len = b - a;
      if (len < 2.2) {
        if (len > 0.05) console.warn(`[plan] ${side} frontage ${a.toFixed(2)}–${b.toFixed(2)} is too narrow for a filler; move a hero slot`);
        continue;
      }
      const n = Math.max(1, Math.round(len / 6.3));
      const raw = Array.from({ length: n }, () => rng.range(0.8, 1.2));
      const sum = raw.reduce((p, q) => p + q, 0);
      let s = a;
      raw.forEach((r) => {
        const frontage = (len * r) / sum;
        const trade = order[deal++ % order.length];
        const k = used.get(trade.id) ?? 0;
        used.set(trade.id, k + 1);
        out.push({ side, s0: s, module: createFiller({ trade, nameIndex: (k % 2) as 0 | 1, frontage, seed: `${trade.id}-${side}-${Math.round(s * 10)}` }) });
        s += frontage;
      });
    }
  }
  return out;
}

export interface BuiltShops {
  group: THREE.Group;
  animators: Animator[];
  stoops: StoopSite[];
  stats: Record<string, number>;
  names: { name: string; side: Side; s0: number; frontage: number }[];
  /** Walk-in interiors with their shop's placement matrix (local → world). */
  interiors: { name: string; interior: ShopInterior; matrix: THREE.Matrix4 }[];
}

export function buildShops(kit: Kit, layout: StreetLayout, placements: Placement[]): BuiltShops {
  const group = new THREE.Group();
  group.name = 'shops';
  const animators: Animator[] = [];
  const stoops: StoopSite[] = [];
  const names: BuiltShops['names'] = [];
  const interiors: BuiltShops['interiors'] = [];
  let seed = 0;
  const placed: PlacedShop[] = [];
  for (const p of placements) {
    const tr = layout.frontageTransform(p.side, p.s0, p.module.frontage);
    const built = p.module.build({ kit });
    built.group.matrixAutoUpdate = false;
    built.group.matrix.copy(tr.matrix);
    built.group.name = `shop:${p.module.name}`;
    group.add(built.group);
    placed.push({ side: p.side, s0: p.s0, s1: p.s0 + p.module.frontage, frontage: p.module.frontage, matrix: tr.matrix, inward: tr.inward, box: new THREE.Box3().setFromObject(built.group) });
    animators.push(...(built.animators ?? []));
    names.push({ name: p.module.name, side: p.side, s0: p.s0, frontage: p.module.frontage });
    if (built.interior) interiors.push({ name: p.module.name, interior: built.interior, matrix: tr.matrix.clone() });
    for (const d of built.doors) {
      const s = tr.s + (p.side === 'left' ? d.x : -d.x);
      stoops.push({ s, side: p.side, width: d.width + 0.45, steps: Math.max(1, Math.round(d.floor / 0.16)), seed: seed++ });
    }
  }
  addPartyPiers(kit, group, placed);
  // Batch static geometry street-wide (per material × 48 m cell). The merged
  // meshes live in world space, so they sit in a separate identity group.
  const batched = mergeByCell(group, 48, 'shops-batched');
  // Concave stretches: a neighbour's party wall can angle into a walk-in room — cut it out.
  clearInteriorVolumes(batched, interiors);
  const root = new THREE.Group();
  root.name = 'shops';
  group.name = 'shops-dynamic';
  root.add(group, batched);
  return {
    group: root, animators, stoops, names, interiors,
    stats: { shops: placements.length, fillers: placements.filter((p) => p.module.id.startsWith('filler:')).length },
  };
}

interface PlacedShop { side: Side; s0: number; s1: number; frontage: number; matrix: THREE.Matrix4; inward: THREE.Vector3; box: THREE.Box3 }

/**
 * Party-wall piers. Neighbours meet flush at the building line, but each leans and
 * turns its own way along the curve, so on the bends (and where the street opens into
 * the plaza) a wedge of sky can open between their side walls. A brick pier set just
 * behind the facades at every junction closes it; it stops below the lower eaves.
 */
function addPartyPiers(kit: Kit, group: THREE.Group, placed: PlacedShop[]): void {
  const M = kit.mats;
  const brick = M.get('brick');
  const geoCache = new Map<string, THREE.BufferGeometry>();
  const corner = (p: PlacedShop, sx: number) => new THREE.Vector3(sx * p.frontage / 2, 0, 0).applyMatrix4(p.matrix);
  for (const side of ['left', 'right'] as Side[]) {
    const row = placed.filter((p) => p.side === side).sort((a, b) => a.s0 - b.s0);
    for (let i = 0; i + 1 < row.length; i++) {
      const A = row[i], B = row[i + 1];
      if (Math.abs(A.s1 - B.s0) > 0.05) continue; // a reservation (alcove, lane) sits between them
      // The touching corners: whichever pair of A's and B's front corners lie closest.
      let best: [THREE.Vector3, THREE.Vector3] | null = null, bd = Infinity;
      for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
        const ca = corner(A, sa), cb = corner(B, sb), d = ca.distanceTo(cb);
        if (d < bd) { bd = d; best = [ca, cb]; }
      }
      if (!best) continue;
      const J = best[0].clone().lerp(best[1], 0.5);
      const ground = Math.min(best[0].y, best[1].y);
      const top = Math.min(A.box.max.y, B.box.max.y) - 1.2;
      const h = Math.round((top - ground) * 4) / 4;
      if (h < 2.5) continue;
      const inward = A.inward.clone().add(B.inward).setY(0).normalize();
      const W = 0.9, D = 4.5, SET = 0.4; // width across the joint, depth back, setback behind the facades
      const key = `${h}`;
      let geo = geoCache.get(key);
      if (!geo) { geo = chamferBox(W, h, D, 0.02, M.worldSize('brick')); geoCache.set(key, geo); }
      const pier = new THREE.Mesh(geo, brick);
      pier.position.copy(J).addScaledVector(inward, -(SET + D / 2));
      pier.position.y = ground + h / 2 - 0.05;
      pier.rotation.y = Math.atan2(inward.x, inward.z);
      pier.castShadow = pier.receiveShadow = true;
      pier.name = 'party-pier';
      group.add(pier);
    }
  }
}
