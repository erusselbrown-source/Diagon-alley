import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SeededRandom } from '../core/random';
import type { AreaSpec, CampusData, LineSpec, Pt } from './campusData';
import type { Building } from './buildings';
import { GeoBuilder, InstanceBatch, UNIT_BOX, bounds, distToPolyline, orient, pointInPoly, signedArea } from './geom';
import {
  asphaltTex, clayTex, frondTex, glowTex, grassTex, leafClusterTex, mulchTex, normalFor, paverTex, trackTex, turfTex, walkwayTex, waterTex,
} from './textures';
import { SHARED, patch } from './shading';

export interface LandscapeResult {
  group: THREE.Group;
  /** Solid footprints the walker cannot enter besides buildings (water, fences). */
  blockers: Pt[][];
  update(dt: number): void;
}

/** Layered ground decals: each layer sits a hair higher and gets a stronger polygon offset. */
function decalMat(params: THREE.MeshStandardMaterialParameters, layer: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ ...params, polygonOffset: true, polygonOffsetFactor: -layer, polygonOffsetUnits: -layer * 4 });
}

const LAYER = { grass: 1, parking: 2, plaza: 3, road: 4, walk: 5, mark: 6 } as const;

interface Road { line: LineSpec; width: number; kind: 'motorway' | 'primary' | 'secondary' | 'tertiary' | 'service' | 'walk' | 'path'; link?: boolean }

export function buildLandscape(data: CampusData, buildings: Building[], anisotropy: number): LandscapeResult {
  const group = new THREE.Group();
  group.name = 'landscape';
  const rng = new SeededRandom('csuf-landscape');
  const blockers: Pt[][] = [];
  const tex = (t: THREE.Texture) => { t.anisotropy = anisotropy; return t; };

  // ── materials
  const pbr = (t: THREE.Texture, n: number) => ({ map: tex(t), normalMap: tex(normalFor(t, n)) });
  const mGrass = patch(decalMat({ ...pbr(grassTex(), 2.5), roughness: 1 }, LAYER.grass), { macro: { scale: 0.045, amount: 0.22, dry: 0.55, dryColor: 0xa89a62 } });
  const mDry = patch(new THREE.MeshStandardMaterial({ ...pbr(grassTex(), 2), color: 0xc9c0a0, roughness: 1 }), { macro: { scale: 0.02, amount: 0.25, dry: 0.7 } });
  const mAsphalt = patch(decalMat({ ...pbr(asphaltTex(), 1.6), roughness: 0.9 }, LAYER.road), { macro: { scale: 0.06, amount: 0.18 } });
  const mLot = patch(decalMat({ ...pbr(asphaltTex(), 1.6), color: 0xdedede, roughness: 0.9 }, LAYER.parking), { macro: { scale: 0.05, amount: 0.2 } });
  const mWalk = patch(decalMat({ ...pbr(walkwayTex(), 2.5), roughness: 0.86 }, LAYER.walk), { macro: { scale: 0.08, amount: 0.14 } });
  const mPaver = patch(decalMat({ ...pbr(paverTex(), 3), roughness: 0.82 }, LAYER.plaza), { macro: { scale: 0.07, amount: 0.12 } });
  const mTurf = patch(decalMat({ ...pbr(turfTex(), 1.2), roughness: 0.95 }, LAYER.plaza), { macro: { scale: 0.05, amount: 0.08 } });
  const mTrack = decalMat({ ...pbr(trackTex(), 2), roughness: 0.9 }, LAYER.parking);
  const mClay = patch(decalMat({ ...pbr(clayTex(), 2), roughness: 1 }, LAYER.road), { macro: { scale: 0.15, amount: 0.12 } });
  const mMulch = patch(decalMat({ ...pbr(mulchTex(), 3), roughness: 1 }, LAYER.plaza), { macro: { scale: 0.2, amount: 0.15 } });
  const waterN = normalFor(waterTex(), 6);
  const mWater = decalMat({ map: tex(waterTex()), normalMap: waterN, normalScale: new THREE.Vector2(0.35, 0.35), roughness: 0.03, metalness: 0.25, envMapIntensity: 1.6 }, LAYER.plaza);
  const mCourt = decalMat({ color: 0x3f6f8f, roughness: 0.8 }, LAYER.plaza);
  const mWhite = decalMat({ color: 0xf2f2ee, roughness: 0.7 }, LAYER.mark);
  const mYellow = decalMat({ color: 0xe8c040, roughness: 0.7 }, LAYER.mark);
  const mCurb = new THREE.MeshStandardMaterial({ color: 0xc8c4bb, roughness: 0.85 });

  // ── base ground: dry suburban fill outside, irrigated lawn inside the campus envelope
  const base = new GeoBuilder();
  base.cap([[-2000, -2000], [2000, -2000], [2000, 2000], [-2000, 2000]], [], -0.02, 8);
  const baseMesh = new THREE.Mesh(base.build(), mDry);
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  const geo: Map<THREE.Material, THREE.BufferGeometry[]> = new Map();
  const push = (m: THREE.Material, g: THREE.BufferGeometry) => { if (!geo.has(m)) geo.set(m, []); geo.get(m)!.push(g); };
  const capArea = (m: THREE.Material, outer: Pt[], holes: Pt[][] = [], y = 0, tile = 4) => {
    const g = new GeoBuilder(); g.cap(outer, holes, y, tile); if (!g.empty) push(m, g.build());
  };
  for (const c of data.campus) capArea(mGrass, c, [], 0, 8);

  const whites = new InstanceBatch(UNIT_BOX, mWhite, { name: 'markings', maxDist: 700 });
  const yellows = new InstanceBatch(UNIT_BOX, mYellow, { name: 'markings-y', maxDist: 700 });
  const curbs = new InstanceBatch(UNIT_BOX, mCurb, { name: 'curbs', maxDist: 600 });
  const stripe = (b: InstanceBatch, a: Pt, c: Pt, w: number, y = 0.012) => b.addAlong(a, c, y - 0.004, y, w, 0);
  const fences = new InstanceBatch(UNIT_BOX, new THREE.MeshStandardMaterial({ color: 0x2d3a30, roughness: 0.6, metalness: 0.4, transparent: true, opacity: 0.55, depthWrite: false }), { name: 'fences' });
  const backstop: [number, number, number][] = [];
  const soundWall = new InstanceBatch(UNIT_BOX, new THREE.MeshStandardMaterial({ map: tex(walkwayTex()), color: 0xd8cbb4, roughness: 0.9 }), { castShadow: true, name: 'soundwall' });

  // ── areas
  const parkingLots: AreaSpec[] = [];
  const lawns: AreaSpec[] = [];
  for (const a of data.areas) {
    const outer = orient(a.outer);
    const k = a.kind;
    if (k === 'grass' || k === 'park' || k === 'garden' || k === 'wood' || k === 'orchard') { capArea(mGrass, outer, a.holes, 0.003, 8); lawns.push(a); }
    else if (k === 'plaza' || k === 'stadium') capArea(mPaver, outer, a.holes, 0.006, 2);
    else if (k === 'parking') { capArea(mLot, outer, a.holes, 0.004, 6); parkingLots.push(a); }
    else if (k === 'water' || k === 'pool') {
      capArea(k === 'pool' ? new THREE.MeshStandardMaterial({ color: 0x3fa6c8, roughness: 0.05, metalness: 0.1 }) : mWater, outer, a.holes, -0.05, 8);
      // coping
      for (let i = 0; i < outer.length; i++) curbs.addAlong(outer[i], outer[(i + 1) % outer.length], -0.05, 0.12, 0.4, 0.2, 0.2);
      blockers.push(outer);
    }
    else if (k === 'track') capArea(mTrack, outer, a.holes, 0.004, 4);
    else if (k === 'mulch' || k === 'landuse:flowerbed') capArea(mMulch, outer, a.holes, 0.006, 3);
    else if (k.startsWith('pitch:')) pitch(a, outer);
  }

  function pitch(a: AreaSpec, outer: Pt[]): void {
    const sport = a.kind.slice(6);
    const bb = bounds(outer);
    const cx = (bb.x0 + bb.x1) / 2, cz = (bb.z0 + bb.z1) / 2;
    if (sport === 'american_football' || sport === 'soccer' || sport === 'generic') {
      capArea(mTurf, outer, [], 0.008, 20);
      const lenAlongZ = bb.z1 - bb.z0 > bb.x1 - bb.x0;
      const L = lenAlongZ ? bb.z1 - bb.z0 : bb.x1 - bb.x0, W = lenAlongZ ? bb.x1 - bb.x0 : bb.z1 - bb.z0;
      const P = (u: number, v: number): Pt => (lenAlongZ ? [cx + v, cz + u] : [cx + u, cz + v]);
      const hw = W / 2 - 1, hl = L / 2 - 1;
      // boundary
      stripe(whites, P(-hl, -hw), P(hl, -hw), 0.12); stripe(whites, P(-hl, hw), P(hl, hw), 0.12);
      stripe(whites, P(-hl, -hw), P(-hl, hw), 0.12); stripe(whites, P(hl, -hw), P(hl, hw), 0.12);
      if (sport === 'american_football') {
        // 100 yd + end zones = 120 yd (109.7 m); yard lines every 5 yd
        const field = Math.min(hl * 2, 120 * 0.9144), s = field / 120; // s = one yard
        for (let i = 0; i <= 24; i++) {
          const u = -field / 2 + i * 5 * s;
          stripe(whites, P(u, -hw), P(u, hw), i === 2 || i === 22 ? 0.2 : 0.1);
        }
        // end-zone fill colour (Titan blue)
        for (const sgn of [-1, 1]) {
          const u0 = sgn * field / 2, u1 = sgn * (field / 2 - 10 * s);
          const z = [P(u0, -hw), P(u1, -hw), P(u1, hw), P(u0, hw)];
          capArea(decalMat({ color: 0x1f3f7a, roughness: 0.9 }, LAYER.walk), orient(z), [], 0.01, 4);
        }
      } else {
        stripe(whites, P(0, -hw), P(0, hw), 0.12);
        const ring: Pt[] = Array.from({ length: 24 }, (_, i) => P(Math.cos((i / 24) * Math.PI * 2) * 9.15, Math.sin((i / 24) * Math.PI * 2) * 9.15));
        for (let i = 0; i < ring.length; i++) stripe(whites, ring[i], ring[(i + 1) % ring.length], 0.12);
        for (const sgn of [-1, 1]) {
          const u0 = sgn * hl, u1 = sgn * (hl - 16.5);
          stripe(whites, P(u1, -20), P(u1, 20), 0.12); stripe(whites, P(u0, -20), P(u1, -20), 0.12); stripe(whites, P(u0, 20), P(u1, 20), 0.12);
        }
      }
      return;
    }
    if (sport === 'baseball' || sport === 'softball') {
      // Fields are mapped as a quarter-circle: home plate is the sharpest (~90°) corner.
      capArea(mTurf, outer, [], 0.008, 20);
      let hi = 0, sharp = Infinity;
      for (let i = 0; i < a.outer.length; i++) {
        const p0 = a.outer[(i - 1 + a.outer.length) % a.outer.length], p1 = a.outer[i], p2 = a.outer[(i + 1) % a.outer.length];
        const v1x = p0[0] - p1[0], v1z = p0[1] - p1[1], v2x = p2[0] - p1[0], v2z = p2[1] - p1[1];
        const ang = Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1z * v2z) / ((Math.hypot(v1x, v1z) * Math.hypot(v2x, v2z)) || 1))));
        if (ang < sharp && Math.hypot(v1x, v1z) > 5 && Math.hypot(v2x, v2z) > 5) { sharp = ang; hi = i; }
      }
      const home = a.outer[hi];
      const fieldBB = bounds(a.outer);
      const span = Math.max(fieldBB.x1 - fieldBB.x0, fieldBB.z1 - fieldBB.z0);
      const base = sport === 'softball' || span < 85 ? 18.29 : 27.43;
      const [gcx, gcz] = [a.outer.reduce((t, p) => t + p[0], 0) / a.outer.length, a.outer.reduce((t, p) => t + p[1], 0) / a.outer.length];
      const ang = Math.atan2(gcz - home[1], gcx - home[0]);
      const P = (r: number, da: number): Pt => [home[0] + Math.cos(ang + da) * r, home[1] + Math.sin(ang + da) * r];
      // infield dirt: circle-ish arc + diamond
      const dirt: Pt[] = [home, P(base * 1.05, -Math.PI / 4)];
      for (let i = 0; i <= 12; i++) dirt.push(P(base * (sport === 'baseball' ? 1.45 : 1.6), -Math.PI / 4 + (i / 12) * (Math.PI / 2)));
      dirt.push(P(base * 1.05, Math.PI / 4));
      capArea(mClay, orient(dirt), [], 0.012, 4);
      // infield grass inside the base paths (baseball only)
      if (sport === 'baseball') {
        const g = [P(2, 0), P(base - 1.8, -Math.PI / 4), P(base * Math.SQRT2 - 2.5, 0), P(base - 1.8, Math.PI / 4)];
        capArea(decalMat({ map: mTurf.map, roughness: 0.95 }, LAYER.walk), orient(g), [], 0.014, 20);
      }
      // foul lines
      const far = Math.max(...a.outer.map((p) => Math.hypot(p[0] - home[0], p[1] - home[1]))) * 0.97;
      stripe(whites, home, P(far, -Math.PI / 4), 0.1, 0.02);
      stripe(whites, home, P(far, Math.PI / 4), 0.1, 0.02);
      // bases + mound
      for (const p of [P(base, -Math.PI / 4), P(base * Math.SQRT2, 0), P(base, Math.PI / 4)]) whites.add(p[0], 0.05, p[1], ang, 0.38, 0.08, 0.38);
      const mound = P(base > 20 ? 18.44 : 13.1, 0);
      const mm = new THREE.Mesh(new THREE.SphereGeometry(2.7, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2), mClay);
      mm.scale.y = 0.1; mm.position.set(mound[0], 0, mound[1]); mm.receiveShadow = true;
      group.add(mm);
      // outfield fence
      for (let i = 0; i < a.outer.length; i++) {
        const j = (i + 1) % a.outer.length;
        if (i === hi || j === hi || i === (hi - 1 + a.outer.length) % a.outer.length) continue; // foul-line sides stay open
        fences.addAlong(a.outer[i], a.outer[j], 0, 2.4, 0.15, 0);
      }
      // backstop
      backstop.push([home[0] - Math.cos(ang) * 18, home[1] - Math.sin(ang) * 18, ang]);
      return;
    }
    if (sport !== 'tennis' && sport !== 'basketball') {
      // other sports (gymnastics, beach volleyball…): plain surface
      capArea(/volley|sand/.test(sport) ? decalMat({ color: 0xd9c49a, roughness: 1 }, LAYER.plaza) : mCourt, outer, [], 0.008, 4);
      return;
    }
    if (sport === 'tennis' || sport === 'basketball') {
      capArea(mCourt, outer, [], 0.008, 4);
      const n = Math.max(1, Math.round((bb.x1 - bb.x0) / 18));
      for (let i = 0; i < n; i++) {
        const x0 = bb.x0 + ((bb.x1 - bb.x0) * i) / n + 1.5, x1 = bb.x0 + ((bb.x1 - bb.x0) * (i + 1)) / n - 1.5;
        stripe(whites, [x0, bb.z0 + 3], [x1, bb.z0 + 3], 0.08); stripe(whites, [x0, bb.z1 - 3], [x1, bb.z1 - 3], 0.08);
        stripe(whites, [x0, bb.z0 + 3], [x0, bb.z1 - 3], 0.08); stripe(whites, [x1, bb.z0 + 3], [x1, bb.z1 - 3], 0.08);
        stripe(whites, [(x0 + x1) / 2, bb.z0 + 3], [(x0 + x1) / 2, bb.z1 - 3], 0.06);
        if (sport === 'tennis') fences.addAlong([x0, cz], [x1, cz], 0, 1.0, 0.05, 0);
      }
      for (const [p, q] of [[[bb.x0, bb.z0], [bb.x1, bb.z0]], [[bb.x1, bb.z0], [bb.x1, bb.z1]], [[bb.x1, bb.z1], [bb.x0, bb.z1]], [[bb.x0, bb.z1], [bb.x0, bb.z0]]] as [Pt, Pt][]) {
        fences.addAlong(p, q, 0, 3.6, 0.05, 0);
      }
    }
  }


  // ── track lanes
  for (const a of data.areas) {
    if (a.kind !== 'track') continue;
    const o = orient(a.outer);
    for (const inset of [1.22, 2.44, 3.66, 4.88, 6.1, 7.32]) {
      const ring = shrink(o, inset);
      for (let i = 0; i < ring.length; i++) stripe(whites, ring[i], ring[(i + 1) % ring.length], 0.05, 0.012);
    }
  }

  // ── roads & paths
  const roads: Road[] = data.lines.map((line) => {
    const link = line.kind.endsWith('_link');
    const k = line.kind.replace('hw:', '').replace('_link', '');
    const kind: Road['kind'] = k === 'motorway' || k === 'trunk' ? 'motorway' : k === 'primary' ? 'primary' : k === 'secondary' ? 'secondary'
      : k === 'tertiary' || k === 'residential' || k === 'unclassified' ? 'tertiary' : k === 'service' ? 'service'
      : k === 'path' || k === 'track' || k === 'bridleway' ? 'path' : 'walk';
    const base = ({ motorway: 32, primary: 22, secondary: 15, tertiary: 10, service: 6, walk: 3, path: 2 } as const)[kind];
    const svc = line.service;
    let width = line.width ?? (line.lanes && kind !== 'walk' && kind !== 'path' ? line.lanes * 3.5 + (line.oneway ? 1 : 2) : line.oneway ? Math.max(5, base / 2) : base);
    if (!line.width && link) width = 5.5;
    if (!line.width && (svc === 'driveway' || svc === 'drive-through')) width = 4;
    if (!line.width && line.footway === 'sidewalk') width = 2;
    return { line, width, kind, link };
  }).filter((r) => !/^(rail|barrier|water|tree_row|bridge)/.test(r.line.kind) && r.line.pts.length >= 2);

  for (const r of roads) {
    const g = new GeoBuilder();
    const pts = r.line.pts;
    if (r.kind === 'walk' || r.kind === 'path') {
      g.ribbon(pts, r.width, 0.01, 3, 3);
      push(r.kind === 'path' ? mMulch : (r.line.kind === 'hw:pedestrian' && r.width >= 7 ? mPaver : mWalk), g.build());
      continue;
    }
    g.ribbon(pts, r.width, 0.01, 6, 6);
    push(mAsphalt, g.build());
    // curbs + sidewalks on city streets
    const sides = r.line.oneway ? [1] : [-1, 1]; // dual carriageways: outer (right-hand) side only
    if (r.kind !== 'motorway') {
      for (const side of [-1, 1]) {
        const off = offsetLine(pts, side * (r.width / 2 + 0.15));
        for (let i = 0; i < off.length - 1; i++) curbs.addAlong(off[i], off[i + 1], 0, 0.15, 0.3, 0);
        if (r.kind !== 'service' && !r.link && sides.includes(side)) {
          const sw = new GeoBuilder(); sw.ribbon(offsetLine(pts, side * (r.width / 2 + 1.9)), 3.2, 0.14, 3, 3); push(mWalk, sw.build());
        }
      }
    } else {
      // freeway: sound walls on both sides
      for (const side of r.link ? [] : sides) {
        const off = offsetLine(pts, side * (r.width / 2 + 3));
        for (let i = 0; i < off.length - 1; i++) soundWall.addAlong(off[i], off[i + 1], 0, 4.8, 0.35, 0);
      }
    }
    // lane markings
    const lanes = r.line.lanes ?? (r.line.oneway ? Math.max(1, Math.round(r.width / 3.6)) : r.kind === 'service' || r.kind === 'tertiary' ? 2 : 4);
    const half = lanes / 2;
    const lw = r.width / lanes;
    if (r.line.oneway && r.kind !== 'service') {
      for (let k = 1; k < lanes; k++) for (const s of segs(offsetLine(pts, -r.width / 2 + k * lw))) dashes(whites, s[0], s[1], 3, 9, 0.12);
      for (const s of segs(offsetLine(pts, r.width / 2 - 0.4))) stripe(whites, s[0], s[1], 0.12);
      for (const s of segs(offsetLine(pts, -r.width / 2 + 0.4))) stripe(yellows, s[0], s[1], 0.12);
    } else if (r.kind !== 'service') {
      if (r.kind === 'motorway' || r.kind === 'primary') {
        // centre median / double yellow
        for (const d of [-0.18, 0.18]) for (const s of segs(offsetLine(pts, d))) stripe(yellows, s[0], s[1], 0.12);
      } else for (const s of segs(pts)) dashes(yellows, s[0], s[1], 3, 6, 0.12);
      for (let k = 1; k < half; k++) for (const side of [-1, 1]) for (const s of segs(offsetLine(pts, side * k * lw))) dashes(whites, s[0], s[1], 3, 9, 0.12);
      for (const side of [-1, 1]) for (const s of segs(offsetLine(pts, side * (r.width / 2 - 0.4)))) stripe(whites, s[0], s[1], 0.12);
    } else if (!r.line.service && r.width >= 6) {
      for (const s of segs(pts)) dashes(yellows, s[0], s[1], 2, 5, 0.1);
    }
  }

  function segs(p: Pt[]): [Pt, Pt][] { const o: [Pt, Pt][] = []; for (let i = 0; i < p.length - 1; i++) o.push([p[i], p[i + 1]]); return o; }
  function dashes(b: InstanceBatch, a: Pt, c: Pt, on: number, period: number, w: number): void {
    const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const dx = (c[0] - a[0]) / L, dz = (c[1] - a[1]) / L;
    for (let s = 0; s + on < L; s += period) stripe(b, [a[0] + dx * s, a[1] + dz * s], [a[0] + dx * (s + on), a[1] + dz * (s + on)], w);
  }

  // ── parking stalls + parked cars
  const cars = carBatches();
  const carColors = ['#f2f2f2', '#1c1c1e', '#8a8d91', '#c8ccd0', '#2c3e64', '#7a1f1f', '#3d4a3a', '#d9d4c7', '#51565c', '#0f2a4a'].map((c) => new THREE.Color(c));
  for (const lot of parkingLots) {
    const o = orient(lot.outer);
    const bb = bounds(o);
    const alongX = bb.x1 - bb.x0 >= bb.z1 - bb.z0;
    const L0 = alongX ? bb.x0 : bb.z0, L1 = alongX ? bb.x1 : bb.z1;
    const W0 = alongX ? bb.z0 : bb.x0, W1 = alongX ? bb.z1 : bb.x1;
    const P = (u: number, v: number): Pt => (alongX ? [u, v] : [v, u]);
    const lr = rng.fork(lot.name ?? String(L0));
    // modules: [stall 5.5][stall 5.5][aisle 7.5]
    for (let v = W0 + 1; v + 11 <= W1; v += 18.5) {
      for (const row of [0, 1]) {
        const v0 = v + row * 5.5, v1 = v0 + 5.5;
        for (let u = L0 + 2; u + 2.7 <= L1 - 2; u += 2.7) {
          const m: Pt = P(u + 1.35, (v0 + v1) / 2);
          if (!pointInPoly(m[0], m[1], o)) continue;
          stripe(whites, P(u, v0), P(u, v1), 0.1);
          if (lr.chance(0.72)) {
            const yaw = (alongX ? Math.PI / 2 : 0) + (row ? Math.PI : 0) + lr.range(-0.04, 0.04);
            placeCar(cars, m[0] + lr.range(-0.1, 0.1), m[1], yaw, lr.pick(carColors));
          }
        }
      }
    }
  }
  // cars on the top deck of every parking structure
  for (const b of buildings) {
    if (b.style !== 'garage') continue;
    const bb = bounds(b.ring);
    const lr = rng.fork(`deck:${b.id}`);
    const alongX = bb.x1 - bb.x0 >= bb.z1 - bb.z0;
    for (let v = (alongX ? bb.z0 : bb.x0) + 3; v < (alongX ? bb.z1 : bb.x1) - 3; v += 9) {
      for (let u = (alongX ? bb.x0 : bb.z0) + 3; u < (alongX ? bb.x1 : bb.z1) - 3; u += 2.7) {
        const [x, z] = alongX ? [u, v] : [v, u];
        if (!pointInPoly(x, z, b.ring) || !lr.chance(0.55)) continue;
        placeCar(cars, x, z, (alongX ? Math.PI / 2 : 0) + (lr.chance(0.5) ? Math.PI : 0), lr.pick(carColors), b.height - 1.1);
      }
    }
  }

  // ── street trees, lawn trees, arboretum woods
  const trees = treeBatches();
  const solid = buildings.filter((b) => !b.canopy).map((b) => b.ring);
  const paved = roads;
  const isClear = (x: number, z: number, margin: number) => {
    for (const s of solid) if (pointInPoly(x, z, s) || nearRing(x, z, s, margin)) return false;
    for (const r of paved) if (distToPolyline(x, z, r.line.pts) < r.width / 2 + margin * 0.6) return false;
    for (const a of data.areas) if ((a.kind === 'parking' || a.kind.startsWith('pitch') || a.kind === 'track' || a.kind === 'water' || a.kind === 'pool' || a.kind === 'plaza') && pointInPoly(x, z, a.outer)) return false;
    return true;
  };
  for (const [x, z] of data.trees) {
    if (!solid.some((s) => pointInPoly(x, z, s))) placeTree(trees, x, z, rng, pickSpecies(rng, x, z));
  }
  for (const a of lawns) {
    const o = orient(a.outer);
    const area = Math.abs(signedArea(o));
    const density = a.kind === 'wood' || /arboretum/i.test(a.name ?? '') ? 1 / 110 : a.kind === 'garden' ? 1 / 260 : a.kind === 'orchard' ? 0 : 1 / 420;
    const n = Math.floor(area * density);
    const bb = bounds(o);
    for (let i = 0, t = 0; i < n && t < n * 6; t++) {
      const x = rng.range(bb.x0, bb.x1), z = rng.range(bb.z0, bb.z1);
      if (!pointInPoly(x, z, o) || !isClear(x, z, 4)) continue;
      placeTree(trees, x, z, rng, a.kind === 'wood' ? rng.pick(['pine', 'eucalyptus', 'oak'] as const) : pickSpecies(rng, x, z));
      i++;
    }
    if (a.kind === 'orchard') {
      for (let x = bb.x0 + 3; x < bb.x1 - 2; x += 6) for (let z = bb.z0 + 3; z < bb.z1 - 2; z += 6) {
        if (pointInPoly(x, z, o)) placeTree(trees, x + rng.range(-0.3, 0.3), z + rng.range(-0.3, 0.3), rng, 'citrus');
      }
    }
  }
  // general campus scatter (between buildings)
  for (const c of data.campus) {
    const bb = bounds(c);
    const n = Math.floor(Math.abs(signedArea(c)) / 900);
    for (let i = 0, t = 0; i < n && t < n * 5; t++) {
      const x = rng.range(bb.x0, bb.x1), z = rng.range(bb.z0, bb.z1);
      if (!pointInPoly(x, z, c) || !isClear(x, z, 5)) continue;
      placeTree(trees, x, z, rng, pickSpecies(rng, x, z));
      i++;
    }
  }
  // avenue trees + lamps + benches along walkways
  const lamps = lampBatches();
  const furniture = furnitureBatches();
  for (const r of roads) {
    const pts = r.line.pts;
    const isWalk = r.kind === 'walk';
    const lampStep = isWalk ? 26 : r.kind === 'service' ? 32 : r.kind === 'motorway' || r.kind === 'path' ? 0 : 38;
    const treeStep = isWalk ? 11 : r.kind === 'service' ? 14 : 0;
    walkAlong(pts, lampStep, (x, z, dx, dz, i) => {
      const side = i % 2 ? 1 : -1;
      const off = r.width / 2 + (isWalk ? 0.6 : 1.0);
      const px = x - dz * off * side, pz = z + dx * off * side;
      if (solid.some((s) => pointInPoly(px, pz, s))) return;
      placeLamp(lamps, px, pz, Math.atan2(dz * side, -dx * side), isWalk ? 4.2 : 9);
      if (isWalk && i % 2 === 0) {
        const bx = px + dx * 3, bz = pz + dz * 3;
        if (!solid.some((s) => pointInPoly(bx, bz, s))) {
          furniture.bench.add(bx, 0, bz, Math.atan2(dx, dz) + (side > 0 ? Math.PI : 0) + Math.PI / 2);
          furniture.bin.add(bx + dx * 1.6, 0.45, bz + dz * 1.6, 0);
        }
      }
    });
    walkAlong(pts, treeStep, (x, z, dx, dz, i) => {
      for (const side of [-1, 1]) {
        const off = r.width / 2 + 2.5;
        const px = x - dz * off * side + dx * 4, pz = z + dx * off * side + dz * 4;
        if (isClear(px, pz, 2.5) && rng.chance(0.85)) placeTree(trees, px, pz, rng, isWalk ? (i % 3 === 0 ? 'jacaranda' : 'sycamore') : 'palm');
      }
    });
  }

  // ── Becker Amphitheater: sunken stepped seating facing a stage (from the plaza sector)
  const amph = data.areas.find((a) => /becker/i.test(a.name ?? ''));
  if (amph) {
    const [cx, cz] = amph.outer[0];
    const steps = new InstanceBatch(UNIT_BOX, new THREE.MeshStandardMaterial({ map: tex(walkwayTex()), roughness: 0.85 }), { castShadow: true, receiveShadow: true, name: 'amphitheater' });
    const a0 = Math.atan2(amph.outer[1][1] - cz, amph.outer[1][0] - cx), a1 = Math.atan2(amph.outer[amph.outer.length - 1][1] - cz, amph.outer[amph.outer.length - 1][0] - cx);
    for (let k = 0; k < 9; k++) {
      const r = 9 + k * 2.6, h = 0.12 + k * 0.42;
      const n = Math.round(((a1 - a0) * r) / 2.2);
      for (let i = 0; i < n; i++) {
        const t0 = a0 + ((a1 - a0) * i) / n, t1 = a0 + ((a1 - a0) * (i + 1)) / n;
        const p: Pt = [cx + Math.cos(t0) * r, cz + Math.sin(t0) * r], q: Pt = [cx + Math.cos(t1) * r, cz + Math.sin(t1) * r];
        steps.addAlong(p, q, 0, h, 2.6, 0, 0.05);
      }
    }
    const stage = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 7.5, 0.7, 32, 1, false, 0, Math.PI), steps.material);
    stage.position.set(cx, 0.35, cz);
    stage.rotation.y = Math.PI / 2 - (a0 + a1) / 2 + Math.PI;
    stage.castShadow = stage.receiveShadow = true;
    group.add(stage);
    const m = steps.build(); if (m) group.add(m);
  }

  // ── stadium light towers + baseball backstops + scoreboards
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.5, metalness: 0.7 });
  const poles = new InstanceBatch(new THREE.CylinderGeometry(0.35, 0.5, 1, 8), steel, { castShadow: true, name: 'light-towers' });
  const banks = new InstanceBatch(UNIT_BOX, steel, { name: 'light-banks' });
  for (const a of data.areas) {
    if (!a.kind.startsWith('pitch:') || /tennis|basketball/.test(a.kind)) continue;
    const bb = bounds(a.outer);
    const corners: Pt[] = [[bb.x0 - 6, bb.z0 - 6], [bb.x1 + 6, bb.z0 - 6], [bb.x1 + 6, bb.z1 + 6], [bb.x0 - 6, bb.z1 + 6]];
    const H = /baseball|football/.test(a.kind) ? 30 : 22;
    for (const [x, z] of corners) {
      if (!isClear(x, z, 1)) continue;
      poles.add(x, H / 2, z, 0, 1, H, 1);
      banks.add(x, H + 1.2, z, Math.atan2((bb.x0 + bb.x1) / 2 - x, (bb.z0 + bb.z1) / 2 - z), 5, 2.6, 0.5);
    }
  }
  for (const [x, z, ang] of backstop) {
    fences.add(x, 4, z, -ang + Math.PI / 2, 18, 8, 0.1);
  }

  // ── context: neighbourhood blocks are added as buildings by the caller; just parkway grass here
  // ── emit merged geometry
  for (const [m, gs] of geo) {
    const merged = mergeGeometries(gs, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, m);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  const emit = (b: InstanceBatch) => { const m = b.build(); if (m) group.add(m); };
  for (const b of [whites, yellows, curbs, fences, soundWall, poles, banks, furniture.bench, furniture.bin]) emit(b);
  for (const b of Object.values(cars)) emit(b);
  for (const b of Object.values(trees)) emit(b);
  for (const b of Object.values(lamps)) emit(b);

  // ── live traffic on the arterials and SR-57
  const traffic = buildTraffic(roads.filter((r) => r.kind === 'motorway' || r.kind === 'primary' || r.kind === 'secondary'), rng.fork('traffic'), carColors);
  group.add(traffic.group);

  // ── shrub beds hugging building walls (not at doors, paths or parking)
  const shrubs = new InstanceBatch(cardCrown('shrub', 12, 'shrub'), leafMaterial(0.015), { castShadow: true, name: 'shrubs', maxDist: 450 });
  const shrubCols = ['#3f5f2c', '#4b6b33', '#56743a', '#6a5a8a', '#7b8f3e', '#3a5530'].map((c) => new THREE.Color(c));
  const walks = roads.filter((r) => r.kind === 'walk' || r.kind === 'path' || r.kind === 'service');
  const onPaving = (x: number, z: number) => {
    for (const r of paved) if (distToPolyline(x, z, r.line.pts) < r.width / 2 + 0.7) return true;
    for (const a of data.areas) if ((a.kind === 'parking' || a.kind === 'plaza' || a.kind.startsWith('pitch')) && pointInPoly(x, z, a.outer)) return true;
    return false;
  };
  for (const b of buildings) {
    if (b.canopy || b.simple || b.style === 'garage' || b.style === 'bleachers' || b.base > 0.1) continue;
    const sr = rng.fork(`shrub:${b.id}`);
    for (let i = 0; i < b.ring.length; i++) {
      const a = b.ring[i], c = b.ring[(i + 1) % b.ring.length];
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (L < 4) continue;
      const dx = (c[0] - a[0]) / L, dz = (c[1] - a[1]) / L, nx = dz, nz = -dx;
      const col = sr.pick(shrubCols);
      for (let t = 1.5; t < L - 1.2; t += sr.range(1.6, 2.4)) {
        const out = sr.range(0.9, 1.4);
        const x = a[0] + dx * t + nx * out, z = a[1] + dz * t + nz * out;
        if (b.door && Math.hypot(x - b.door.x, z - b.door.z) < 6) continue;
        if (onPaving(x, z) || solid.some((s2) => pointInPoly(x, z, s2))) continue;
        const sc = sr.range(0.9, 1.6);
        shrubs.add(x, sc * 0.4, z, sr.range(0, 6.28), sc * 1.3, sc, sc * 1.3, col.clone().offsetHSL(0, 0, sr.range(-0.04, 0.04)));
      }
    }
  }
  emit(shrubs);

  // ── lamp light pools (visible at dusk / night)
  const poolMat = new THREE.MeshBasicMaterial({ map: glowTex(), color: 0xffc98a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 });
  const pools = new InstanceBatch(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), poolMat, { receiveShadow: false, name: 'lamp-pools' });
  for (const [x, z, h] of lampSpots) pools.add(x, 0.06, z, 0, h * 1.6, 1, h * 1.6);
  emit(pools);
  SHARED_POOL.material = poolMat;

  // ── students walking the paths
  const people = buildPeople(walks.filter((r) => r.kind !== 'service'), rng.fork('people'));
  group.add(people.group);

  const update = (dt: number) => {
    traffic.update(dt);
    people.update(dt);
    waterN.offset.set(SHARED.uTime.value * 0.012, SHARED.uTime.value * 0.007);
  };
  return { group, blockers, update };
}

// ─── helpers ────────────────────────────────────────────────────────────────

function nearRing(x: number, z: number, ring: Pt[], m: number): boolean {
  const bb = bounds(ring);
  if (x < bb.x0 - m || x > bb.x1 + m || z < bb.z0 - m || z > bb.z1 + m) return false;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    if (distToPolyline(x, z, [a, b]) < m) return true;
  }
  return false;
}

/** Offset a polyline sideways by d (left positive, relative to direction of travel). */
export function offsetLine(pts: Pt[], d: number): Pt[] {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1];
    const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    let s = 1;
    if (i > 0 && i < pts.length - 1) {
      const ux = p[0] - a[0], uz = p[1] - a[1], ul = Math.hypot(ux, uz) || 1;
      s = 1 / Math.max(0.5, (-tz) * (-uz / ul) + tx * (ux / ul));
    }
    return [p[0] - tz * d * s, p[1] + tx * d * s] as Pt;
  });
}

/** Shrink a closed positive ring inward by d. */
function shrink(ring: Pt[], d: number): Pt[] {
  return ring.map((p, i) => {
    const a = ring[(i - 1 + ring.length) % ring.length], b = ring[(i + 1) % ring.length];
    const n = (x: number, z: number): Pt => { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
    const n1 = n(p[1] - a[1], -(p[0] - a[0])), n2 = n(b[1] - p[1], -(b[0] - p[0]));
    const bx = n1[0] + n2[0], bz = n1[1] + n2[1], bl = Math.hypot(bx, bz) || 1;
    const c = Math.max(0.4, (bx / bl) * n1[0] + (bz / bl) * n1[1]);
    return [p[0] - (bx / bl) * d / c, p[1] - (bz / bl) * d / c] as Pt;
  });
}

/** Visit points every `step` metres along a polyline. */
function walkAlong(pts: Pt[], step: number, fn: (x: number, z: number, dx: number, dz: number, i: number) => void): void {
  if (step <= 0) return;
  let carry = step / 2, k = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
    let s = carry;
    for (; s < L; s += step) fn(a[0] + dx * s, a[1] + dz * s, dx, dz, k++);
    carry = s - L;
  }
}

// ── cars

function carBatches() {
  // Side profile (length along +z = forward, height y), extruded across the car's width.
  const prof = (pts: [number, number][], width: number) => {
    const shape = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false, curveSegments: 1 });
    g.rotateY(-Math.PI / 2); // shape x → +z (forward), extrusion → -x
    g.translate(width / 2, 0, 0);
    return g;
  };
  const body = prof([[-2.25, 0.32], [2.25, 0.32], [2.3, 0.62], [2.15, 0.86], [0.95, 0.98], [-1.85, 0.98], [-2.25, 0.88]], 1.8);
  const glass = prof([[0.95, 0.97], [0.25, 1.42], [-1.15, 1.44], [-1.8, 0.97]], 1.62);
  // one cylinder per axle (its caps are the two wheel faces; the hidden middle costs nothing extra)
  const axle = new THREE.CylinderGeometry(0.34, 0.34, 1.84, 8); axle.rotateZ(Math.PI / 2);
  const wheels = mergeGeometries([axle.clone().translate(0, 0.34, 1.42), axle.clone().translate(0, 0.34, -1.38)])!;
  return {
    body: new InstanceBatch(body, new THREE.MeshStandardMaterial({ roughness: 0.28, metalness: 0.55, envMapIntensity: 1.3 }), { castShadow: true, name: 'cars', maxDist: 900 }),
    cabin: new InstanceBatch(glass, new THREE.MeshStandardMaterial({ color: 0x182028, roughness: 0.05, metalness: 0.9, envMapIntensity: 1.6 }), { name: 'car-glass', maxDist: 700 }),
    wheels: new InstanceBatch(wheels, new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.85 }), { name: 'car-wheels', maxDist: 450 }),
  };
}

function placeCar(c: ReturnType<typeof carBatches>, x: number, z: number, yaw: number, color: THREE.Color, y = 0): void {
  c.body.add(x, y, z, yaw, 1, 1, 1, color);
  c.cabin.add(x, y, z, yaw);
  c.wheels.add(x, y, z, yaw);
}

function buildTraffic(roads: Road[], rng: SeededRandom, colors: THREE.Color[]) {
  const group = new THREE.Group();
  group.name = 'traffic';
  const geos = carBatches();
  interface Car { road: Road; lane: number; s: number; speed: number; color: THREE.Color }
  const lanesOf = (r: Road) => r.line.lanes ?? (r.line.oneway ? Math.max(1, Math.round(r.width / 3.6)) : 4);
  const lengths = roads.map((r) => { let L = 0; for (let i = 0; i < r.line.pts.length - 1; i++) L += Math.hypot(r.line.pts[i + 1][0] - r.line.pts[i][0], r.line.pts[i + 1][1] - r.line.pts[i][1]); return L; });
  const cars: Car[] = [];
  roads.forEach((r, ri) => {
    if (r.link || lengths[ri] < 150) return; // short pieces would make cars pop at their ends
    const n = Math.floor((lengths[ri] / (r.kind === 'motorway' ? 28 : 55)) * (lanesOf(r) / (r.line.oneway ? 1 : 2)));
    for (let i = 0; i < n; i++) {
      const lane = rng.int(0, lanesOf(r) - 1);
      const base = r.kind === 'motorway' ? 27 : 15;
      cars.push({ road: r, lane, s: rng.range(0, lengths[ri]), speed: base * rng.range(0.85, 1.15), color: rng.pick(colors) });
    }
  });
  const mk = (b: InstanceBatch) => {
    const m = new THREE.InstancedMesh(b.geometry, b.material, cars.length);
    m.castShadow = b === geos.body; m.frustumCulled = false; group.add(m); return m;
  };
  const body = mk(geos.body), cabin = mk(geos.cabin), wheels = mk(geos.wheels);
  cars.forEach((c, i) => body.setColorAt(i, c.color));
  if (body.instanceColor) body.instanceColor.needsUpdate = true;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);

  const sample = (r: Road, L: number, dist: number): { x: number; z: number; dx: number; dz: number } => {
    const pts = r.line.pts;
    let d = ((dist % L) + L) % L;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const sl = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d <= sl) { const t = d / sl; return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, dx: (b[0] - a[0]) / sl, dz: (b[1] - a[1]) / sl }; }
      d -= sl;
    }
    const a = pts[pts.length - 2], b = pts[pts.length - 1], sl = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { x: b[0], z: b[1], dx: (b[0] - a[0]) / sl, dz: (b[1] - a[1]) / sl };
  };

  const update = (dt: number) => {
    cars.forEach((c, i) => {
      const ri = roads.indexOf(c.road);
      const L = lengths[ri];
      const lanes = lanesOf(c.road);
      const oneway = !!c.road.line.oneway;
      const forward = oneway || c.lane >= lanes / 2; // right-hand traffic: lanes on the right of travel go forward
      c.s += c.speed * dt * (forward ? 1 : -1);
      const at = sample(c.road, L, c.s);
      const lw = c.road.width / lanes;
      const off = (c.lane - lanes / 2 + 0.5) * lw; // + = right of the polyline direction (centred for one-ways)
      const x = at.x - at.dz * off, z = at.z + at.dx * off;
      const yaw = Math.atan2(at.dx, at.dz) + (forward ? 0 : Math.PI);
      m.compose(p.set(x, 0, z), q.setFromAxisAngle(up, yaw), s);
      body.setMatrixAt(i, m); cabin.setMatrixAt(i, m); wheels.setMatrixAt(i, m);
    });
    body.instanceMatrix.needsUpdate = cabin.instanceMatrix.needsUpdate = wheels.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { group, update };
}

// ── trees

type Species = 'oak' | 'sycamore' | 'jacaranda' | 'palm' | 'pine' | 'eucalyptus' | 'citrus';

function pickSpecies(rng: SeededRandom, _x: number, _z: number): Species {
  const r = rng.next();
  return r < 0.28 ? 'sycamore' : r < 0.5 ? 'oak' : r < 0.64 ? 'jacaranda' : r < 0.78 ? 'pine' : r < 0.9 ? 'eucalyptus' : 'palm';
}

/**
 * Leaf-card crown: alpha-tested clumps scattered over an ellipsoid. Normals point
 * away from the crown centre (soft, volumetric foliage lighting) and vertex colour
 * darkens the underside and interior.
 */
function cardCrown(seed: string, n: number, shape: 'round' | 'cone' | 'shrub'): THREE.BufferGeometry {
  const r = new SeededRandom(seed);
  const cards: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    let x: number, y: number, z: number, size: number;
    if (shape === 'cone') {
      const t = r.next();                       // 0 base … 1 tip
      const rad = (1 - t) * 0.85 * r.range(0.55, 1);
      const a = r.range(0, Math.PI * 2);
      x = Math.cos(a) * rad; z = Math.sin(a) * rad; y = t * 3.5; size = 0.62 * (1 - t * 0.5);
    } else {
      const u = r.range(-1, 1), a = r.range(0, Math.PI * 2), k = Math.cbrt(r.range(0.35, 1));
      x = Math.sqrt(1 - u * u) * Math.cos(a) * k * 0.62; z = Math.sqrt(1 - u * u) * Math.sin(a) * k * 0.62;
      y = u * k * (shape === 'shrub' ? 0.42 : 0.58); size = shape === 'shrub' ? 0.85 : 0.95;
    }
    const g = new THREE.PlaneGeometry(size, size);
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(r.range(-1.2, 1.2), r.range(0, Math.PI * 2), r.range(-0.6, 0.6)));
    g.applyMatrix4(m).translate(x, y, z);
    cards.push(g);
  }
  const g = mergeGeometries(cards)!;
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal');
  const col = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const c = shape === 'cone' ? new THREE.Vector3(0, v.y, 0) : new THREE.Vector3(0, -0.15, 0);
    const n = v.clone().sub(c).normalize().add(new THREE.Vector3(0, 0.25, 0)).normalize();
    nor.setXYZ(i, n.x, n.y, n.z);
    const lift = shape === 'cone' ? 0.55 + 0.45 * Math.min(1, Math.hypot(v.x, v.z) / 0.6) : 0.5 + 0.35 * (v.y + 0.6) + 0.25 * Math.min(1, Math.hypot(v.x, v.z) / 0.6);
    const k = Math.min(1.05, lift);
    col[i * 3] = k; col[i * 3 + 1] = k; col[i * 3 + 2] = k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function leafMaterial(wind: number): THREE.MeshStandardMaterial {
  return patch(new THREE.MeshStandardMaterial({ map: leafClusterTex(), alphaTest: 0.42, side: THREE.DoubleSide, vertexColors: true, roughness: 0.82 }), { wind, foliage: true });
}

function treeBatches() {
  const bark = new THREE.MeshStandardMaterial({ color: 0x6b5a48, roughness: 0.95 });
  const trunk = new THREE.CylinderGeometry(0.14, 0.3, 1, 7, 1, true); trunk.translate(0, 0.5, 0);
  // a few limbs fanning into the crown
  const limb = new THREE.CylinderGeometry(0.05, 0.11, 1, 5, 1, true); limb.translate(0, 0.5, 0);
  const limbs = mergeGeometries([0, 2.1, 4.2].map((a, i) => limb.clone().rotateZ(0.55 + i * 0.08).rotateY(a).scale(1, 0.5, 1).translate(0, 0.92, 0)))!;
  const trunkG = mergeGeometries([trunk, limbs])!;
  const crown = cardCrown('crown', 26, 'round');
  const cone = cardCrown('cone', 30, 'cone');
  // palm: 12 feather fronds on drooping, slightly twisted planes
  const fronds: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 12; i++) {
    const f = new THREE.PlaneGeometry(1.3, 3.4, 1, 4).rotateX(-Math.PI / 2);
    const p = f.getAttribute('position');
    for (let k = 0; k < p.count; k++) { const z = p.getZ(k) + 1.7; p.setY(k, p.getY(k) + 0.35 * z - 0.16 * z * z); p.setZ(k, z); }
    f.computeVertexNormals();
    f.rotateX(i % 2 ? 0.12 : -0.08).rotateY((i / 12) * Math.PI * 2 + (i % 3) * 0.1);
    fronds.push(f);
  }
  const palmCrown = mergeGeometries(fronds)!;
  const palmMat = patch(new THREE.MeshStandardMaterial({ map: frondTex(), alphaTest: 0.4, side: THREE.DoubleSide, color: 0x6f8a3c, roughness: 0.75 }), { wind: 0.05 });
  return {
    trunk: new InstanceBatch(trunkG, bark, { castShadow: true, name: 'tree-trunks' }),
    crown: new InstanceBatch(crown, leafMaterial(0.035), { castShadow: true, name: 'tree-crowns' }),
    cone: new InstanceBatch(cone, leafMaterial(0.02), { castShadow: true, name: 'conifers' }),
    palm: new InstanceBatch(palmCrown, palmMat, { castShadow: true, name: 'palm-crowns' }),
  };
}

const LEAF: Record<Species, string[]> = {
  oak: ['#3f5a2a', '#46622e', '#384f26'],
  sycamore: ['#5b7a36', '#6a8a3e', '#557034'],
  jacaranda: ['#8a6cc4', '#7d62b8', '#9677cf'],
  palm: ['#5c7a34'],
  pine: ['#2f4a2c', '#2b4429'],
  eucalyptus: ['#7f9472', '#8aa07c', '#76896a'],
  citrus: ['#3e6a2a', '#4a7a30'],
};

function placeTree(t: ReturnType<typeof treeBatches>, x: number, z: number, rng: SeededRandom, sp: Species): void {
  const col = new THREE.Color(rng.pick(LEAF[sp])).offsetHSL(0, 0, rng.range(-0.04, 0.04));
  const yaw = rng.range(0, Math.PI * 2);
  switch (sp) {
    case 'palm': {
      const h = rng.range(11, 18);
      t.trunk.add(x, 0, z, yaw, 1.1, h, 1.1);
      t.palm.add(x, h, z, yaw, rng.range(1.2, 1.5), 1.2, rng.range(1.2, 1.5));
      break;
    }
    case 'pine': {
      const h = rng.range(10, 17);
      t.trunk.add(x, 0, z, yaw, 1.4, h * 0.35, 1.4);
      t.cone.add(x, h * 0.18, z, yaw, h * 0.24, (h * 0.85) / 3.5, h * 0.24, col);
      break;
    }
    case 'eucalyptus': {
      const h = rng.range(14, 22);
      t.trunk.add(x, 0, z, yaw, 1.3, h * 0.62, 1.3);
      t.crown.add(x, h * 0.72, z, yaw, h * 0.22, h * 0.3, h * 0.22, col);
      break;
    }
    case 'citrus': {
      t.trunk.add(x, 0, z, yaw, 0.6, 1, 0.6);
      t.crown.add(x, 1.9, z, yaw, 1.5, 1.3, 1.5, col);
      break;
    }
    default: {
      const h = sp === 'jacaranda' ? rng.range(7, 10) : rng.range(9, 15);
      const w = h * (sp === 'oak' ? 0.38 : 0.3);
      t.trunk.add(x, 0, z, yaw, 1.6 * h / 12, h * 0.55, 1.6 * h / 12);
      t.crown.add(x, h * 0.66, z, yaw, w, h * 0.3, w, col);
    }
  }
}

// ── lamps & furniture

function lampBatches() {
  const metal = new THREE.MeshStandardMaterial({ color: 0x2f3337, roughness: 0.5, metalness: 0.7 });
  const pole = new THREE.CylinderGeometry(0.06, 0.1, 1, 8); pole.translate(0, 0.5, 0);
  const head = new THREE.BoxGeometry(0.5, 0.18, 0.9);
  return {
    pole: new InstanceBatch(pole, metal, { castShadow: true, name: 'lamp-poles' }),
    head: new InstanceBatch(head, new THREE.MeshStandardMaterial({ color: 0x3a3d40, emissive: 0xfff1d0, emissiveIntensity: 0.25, roughness: 0.4 }), { name: 'lamp-heads' }),
  };
}

const lampSpots: [number, number, number][] = [];
/** Lamp-pool material, exposed so the time-of-day preset can fade it. */
export const SHARED_POOL: { material: THREE.MeshBasicMaterial | null } = { material: null };

function placeLamp(l: ReturnType<typeof lampBatches>, x: number, z: number, yaw: number, h: number): void {
  lampSpots.push([x + Math.sin(yaw) * 0.35, z + Math.cos(yaw) * 0.35, h]);
  l.pole.add(x, 0, z, yaw, h > 6 ? 1.6 : 1, h, h > 6 ? 1.6 : 1);
  l.head.add(x + Math.sin(yaw) * 0.35, h, z + Math.cos(yaw) * 0.35, yaw);
}

function furnitureBatches() {
  const seat = new THREE.BoxGeometry(1.8, 0.08, 0.45); seat.translate(0, 0.45, 0);
  const back = new THREE.BoxGeometry(1.8, 0.4, 0.06); back.translate(0, 0.72, -0.22);
  const legs = new THREE.BoxGeometry(0.08, 0.45, 0.42);
  const bench = mergeGeometries([seat, back, legs.clone().translate(-0.75, 0.22, 0), legs.clone().translate(0.75, 0.22, 0)])!;
  const bin = new THREE.CylinderGeometry(0.3, 0.28, 0.9, 12);
  return {
    bench: new InstanceBatch(bench, new THREE.MeshStandardMaterial({ color: 0x4b3a2b, roughness: 0.8 }), { castShadow: true, name: 'benches', maxDist: 300 }),
    bin: new InstanceBatch(bin, new THREE.MeshStandardMaterial({ color: 0x24406e, roughness: 0.5, metalness: 0.3 }), { name: 'bins', maxDist: 300 }),
  };
}

// ── people

/**
 * Students walking the footpaths: legs, torso and head as three instanced meshes,
 * each walker pacing back and forth along its path with a stride bob and leg swing
 * (legs scissor via a per-frame scale flip).
 */
function buildPeople(paths: Road[], rng: SeededRandom) {
  const group = new THREE.Group();
  group.name = 'people';
  const legsG = mergeGeometries([new THREE.BoxGeometry(0.15, 0.86, 0.17).translate(-0.1, 0.43, 0), new THREE.BoxGeometry(0.15, 0.86, 0.17).translate(0.1, 0.43, 0)])!;
  const torsoG = mergeGeometries([
    new THREE.CylinderGeometry(0.2, 0.17, 0.62, 6).translate(0, 1.18, 0),
    new THREE.BoxGeometry(0.1, 0.56, 0.11).translate(-0.27, 1.16, 0),
    new THREE.BoxGeometry(0.1, 0.56, 0.11).translate(0.27, 1.16, 0),
  ])!;
  const headG = mergeGeometries([new THREE.SphereGeometry(0.115, 7, 5).translate(0, 1.62, 0), new THREE.BoxGeometry(0.3, 0.38, 0.14).translate(0, 1.22, -0.2)])!;
  interface Walker { pts: Pt[]; L: number; s: number; dir: number; speed: number; off: number; phase: number }
  const walkers: Walker[] = [];
  for (const r of paths) {
    let L = 0; for (let i = 0; i < r.line.pts.length - 1; i++) L += Math.hypot(r.line.pts[i + 1][0] - r.line.pts[i][0], r.line.pts[i + 1][1] - r.line.pts[i][1]);
    if (L < 30) continue;
    const n = Math.min(12, Math.floor(L / 45 + rng.next()));
    for (let i = 0; i < n && walkers.length < 900; i++) walkers.push({ pts: r.line.pts, L, s: rng.range(0, L), dir: rng.chance(0.5) ? 1 : -1, speed: rng.range(1.1, 1.6), off: rng.range(-0.35, 0.35) * r.width, phase: rng.range(0, 6.28) });
  }
  const mk = (g: THREE.BufferGeometry, m: THREE.Material) => { const im = new THREE.InstancedMesh(g, m, walkers.length); im.castShadow = true; im.frustumCulled = false; group.add(im); return im; };
  const legs = mk(legsG, new THREE.MeshStandardMaterial({ roughness: 0.9 }));
  const torso = mk(torsoG, new THREE.MeshStandardMaterial({ roughness: 0.85 }));
  const head = mk(headG, new THREE.MeshStandardMaterial({ roughness: 0.7 }));
  const shirts = ['#f2f2f2', '#1f2a44', '#ff7f2a', '#2b5d8a', '#8a2b2b', '#e8d8b0', '#3f6b3a', '#222222', '#6b4a8a', '#c9c9c9'];
  const pants = ['#2a3550', '#1b1b1b', '#5a5a5a', '#3b4f6b', '#c8b48a', '#2e2e3a'];
  const skins = ['#f1c9a5', '#e0ac80', '#c68e5f', '#8d5a3b', '#5c3a24', '#f5d6bc'];
  walkers.forEach((_, i) => {
    torso.setColorAt(i, new THREE.Color(rng.pick(shirts)));
    legs.setColorAt(i, new THREE.Color(rng.pick(pants)));
    head.setColorAt(i, new THREE.Color(rng.pick(skins))); // backpack shares the head mesh's tint: reads as a dark-ish pack in shadow
  });
  for (const im of [legs, torso, head]) if (im.instanceColor) im.instanceColor.needsUpdate = true;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let t = 0;
  const update = (dt: number) => {
    t += dt;
    walkers.forEach((w, i) => {
      w.s += w.speed * dt * w.dir;
      if (w.s > w.L) { w.s = w.L; w.dir = -1; } else if (w.s < 0) { w.s = 0; w.dir = 1; }
      let d = w.s, k = 0;
      for (; k < w.pts.length - 2; k++) { const sl = Math.hypot(w.pts[k + 1][0] - w.pts[k][0], w.pts[k + 1][1] - w.pts[k][1]); if (d <= sl) break; d -= sl; }
      const a = w.pts[k], b = w.pts[k + 1];
      const sl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const dx = (b[0] - a[0]) / sl, dz = (b[1] - a[1]) / sl;
      const off = w.off * w.dir; // keep to the right
      const x = a[0] + dx * d - dz * off, z = a[1] + dz * d + dx * off;
      const stride = Math.sin(t * w.speed * 5.2 + w.phase);
      q.setFromAxisAngle(up, Math.atan2(dx * w.dir, dz * w.dir));
      m.compose(p.set(x, Math.abs(stride) * 0.035, z), q, sc.set(1, 1, 1));
      torso.setMatrixAt(i, m); head.setMatrixAt(i, m);
      m.compose(p, q, sc.set(1, 1 - Math.abs(stride) * 0.06, 1 + stride * 0.9)); // leg scissor reads as a stride
      legs.setMatrixAt(i, m);
    });
    for (const im of [legs, torso, head]) im.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { group, update };
}
