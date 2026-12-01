import * as THREE from 'three';
import { SeededRandom } from '../core/random';
import type { BuildingSpec, BuildingStyle, CampusData, Pt } from './campusData';
import { STYLE_HINTS } from './campusData';
import { GeoBuilder, InstanceBatch, UNIT_BOX, bounds, centroid, cleanRing, mergedMesh, orient, pointInPoly, signedArea } from './geom';
import { brickTex, concreteTex, curtainWallTex, normalFor, roofTex, stuccoTex } from './textures';
import { patch } from './shading';

/** A resolved building ready for meshing, collision and the directory. */
export interface Building {
  id: string;
  name: string;
  code?: string;
  info?: string;
  style: BuildingStyle;
  ring: Pt[];
  holes: Pt[][];
  levels: number;
  floorH: number;
  base: number;
  height: number;
  tint: THREE.Color;
  simple: boolean;
  canopy: boolean;
  /** Midpoint of the entrance wall, its outward normal, and the wall's yaw. */
  door?: { x: number; z: number; nx: number; nz: number; yaw: number };
  solar: boolean;
  /** A point on the pavement in front of the main entrance, and the yaw to face the door. */
  entrance: { x: number; z: number; yaw: number };
}

export interface BuildingsResult {
  group: THREE.Group;
  buildings: Building[];
}

const FLOOR_H: Record<BuildingStyle, number> = {
  brutalist: 4.3, finned: 4.2, glass: 4.4, stucco: 3.9, brick: 4.4, garage: 3.1, arena: 6, house: 3.3, bleachers: 8,
};

function resolve(spec: BuildingSpec): Building | null {
  const outer = cleanRing(spec.outer);
  if (outer.length < 3 || Math.abs(signedArea(outer)) < 12) return null;
  const hint = spec.name ? STYLE_HINTS.find((h) => h.match.test(spec.name!)) : undefined;
  const style: BuildingStyle = spec.style ?? hint?.style ?? 'stucco';
  const housing = /housing|residence|hall \(|\b(acacia|birch|cypress|elm|fig|holly|juniper|manzanita|oak|pine|willow|laurel|sycamore|valencia)\b/i.test(spec.name ?? '');
  const floorH = housing ? 3.2 : FLOOR_H[style];
  const levels = Math.max(1, Math.round(spec.levels ?? hint?.levels ?? (spec.height ? spec.height / floorH : 2)));
  const base = spec.minHeight ?? 0;
  const height = spec.height ?? hint?.height ?? levels * floorH + (style === 'garage' ? 1.1 : 0.9);
  const ring = orient(outer);
  // Entrance: midpoint of the longest edge, stepped 6 m outward.
  let best = 0, bi = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > best) { best = l; bi = i; }
  }
  const a = ring[bi], b = ring[(bi + 1) % ring.length];
  const nx = (b[1] - a[1]) / best, nz = -(b[0] - a[0]) / best;
  const mx = (a[0] + b[0]) / 2 + nx * 9, mz = (a[1] + b[1]) / 2 + nz * 9;
  return {
    id: spec.id,
    name: spec.name ?? 'Campus building',
    code: spec.code,
    info: spec.info,
    style,
    ring,
    holes: (spec.holes ?? []).map((h) => orient(cleanRing(h), false)),
    levels,
    floorH,
    base,
    height: Math.max(height, base + 3),
    tint: new THREE.Color(spec.tint ?? hint?.tint ?? (style === 'brick' ? '#a1614a' : '#d8cfbf')),
    entrance: { x: mx, z: mz, yaw: Math.atan2(nx, nz) },
    simple: !!spec.simple,
    canopy: !!spec.canopy,
    solar: !!spec.power,
  };
}

/** Per-edge local frame. */
function edges(ring: Pt[]) {
  return ring.map((a, i) => {
    const b = ring[(i + 1) % ring.length];
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    return { a, b, len, dx: dx / (len || 1), dz: dz / (len || 1), nx: dz / (len || 1), nz: -dx / (len || 1), yaw: Math.atan2(-dz, dx) };
  }).filter((e) => e.len > 0.5);
}

type Edge = ReturnType<typeof edges>[number];

/** Place a box on an edge: `s` metres along it, `out` metres outward, centred at y, sized (along, up, deep). */
function onEdge(batch: InstanceBatch, e: Edge, s: number, out: number, y: number, w: number, h: number, d: number, color?: THREE.Color): void {
  batch.add(e.a[0] + e.dx * s + e.nx * out, y, e.a[1] + e.dz * s + e.nz * out, e.yaw, w, h, d, color);
}

export function buildBuildings(data: CampusData, anisotropy: number): BuildingsResult {
  const group = new THREE.Group();
  group.name = 'buildings';
  const buildings = data.buildings.map(resolve).filter((b): b is Building => !!b);
  placeEntrances(buildings);

  // ── shared materials (vertex-tinted so one material covers every building of a style)
  const tex = (t: THREE.Texture) => { t.anisotropy = anisotropy; return t; };
  const pbr = (t: THREE.Texture, n: number) => ({ map: tex(t), normalMap: tex(normalFor(t, n)), normalScale: new THREE.Vector2(1, 1) });
  const mConcrete = patch(new THREE.MeshStandardMaterial({ ...pbr(concreteTex('#e6e2da'), 2.2), roughness: 0.9, vertexColors: true }), { grime: 1 });
  const mStucco = patch(new THREE.MeshStandardMaterial({ ...pbr(stuccoTex('#f2efe9'), 3), roughness: 0.85, vertexColors: true }), { grime: 0.8 });
  const mBrick = patch(new THREE.MeshStandardMaterial({ ...pbr(brickTex('#a8634b'), -3), roughness: 0.9, vertexColors: true }), { grime: 0.7 });
  const mCurtain = patch(new THREE.MeshStandardMaterial({ map: tex(curtainWallTex()), roughness: 0.14, metalness: 0.6, envMapIntensity: 1.3 }), { windows: true });
  const mRoof = patch(new THREE.MeshStandardMaterial({ ...pbr(roofTex(), 2.5), roughness: 0.95 }), { macro: { scale: 0.08, amount: 0.12 } });
  const mDeck = patch(new THREE.MeshStandardMaterial({ ...pbr(concreteTex('#b7b2a9'), 2), roughness: 0.92 }), { macro: { scale: 0.1, amount: 0.15 } });
  const mGlass = patch(new THREE.MeshStandardMaterial({ color: 0x3a4d5c, roughness: 0.05, metalness: 0.9, envMapIntensity: 1.6 }), { windows: true });
  const mTrim = new THREE.MeshStandardMaterial({ ...pbr(concreteTex('#ece9e2'), 1.6), roughness: 0.8, vertexColors: false });
  const mFrame = new THREE.MeshStandardMaterial({ color: 0x5d6266, roughness: 0.4, metalness: 0.7 });
  const mDark = new THREE.MeshStandardMaterial({ color: 0x1a1c1f, roughness: 0.9 });
  const mMech = new THREE.MeshStandardMaterial({ color: 0xb9bcbc, roughness: 0.5, metalness: 0.6 });
  const mTile = new THREE.MeshStandardMaterial({ color: 0x8e5a48, roughness: 0.8 });
  const mRail = new THREE.MeshStandardMaterial({ color: 0x8c9196, roughness: 0.4, metalness: 0.8 });

  const bodyGeo: Record<'concrete' | 'stucco' | 'brick' | 'curtain', THREE.BufferGeometry[]> = { concrete: [], stucco: [], brick: [], curtain: [] };
  const roofGeo: THREE.BufferGeometry[] = [];
  const deckGeo: THREE.BufferGeometry[] = [];
  const darkGeo: THREE.BufferGeometry[] = [];
  const tileGeo: THREE.BufferGeometry[] = [];

  const glass = new InstanceBatch(UNIT_BOX, mGlass, { name: 'glass', receiveShadow: true });
  const trim = new InstanceBatch(UNIT_BOX, mTrim, { castShadow: true, name: 'trim' });
  const trimT = new InstanceBatch(UNIT_BOX, patch(new THREE.MeshStandardMaterial({ map: mTrim.map, normalMap: mTrim.normalMap, roughness: 0.8 }), { grime: 0.6 }), { castShadow: true, name: 'trim-tinted' });
  const frame = new InstanceBatch(UNIT_BOX, mFrame, { name: 'frames', maxDist: 900 });
  const mech = new InstanceBatch(UNIT_BOX, mMech, { castShadow: true, name: 'rooftop-units' });
  const rail = new InstanceBatch(UNIT_BOX, mRail, { name: 'rails' });
  const darkB = new InstanceBatch(UNIT_BOX, mDark, { name: 'openings' });
  (trimT.material as THREE.MeshStandardMaterial).vertexColors = false;

  const tinted = (g: THREE.BufferGeometry, c: THREE.Color) => {
    const n = g.getAttribute('position').count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.Float32BufferAttribute(arr, 3));
    return g;
  };

  const trimColor = new THREE.Color();

  const pitchCentres: Pt[] = data.areas.filter((a) => a.kind.startsWith('pitch') || a.kind === 'track').map((a) => centroid(a.outer));
  const mBench = new THREE.MeshStandardMaterial({ map: mTrim.map, color: 0xb9b4aa, roughness: 0.85 });
  const benchBatch = new InstanceBatch(UNIT_BOX, mBench, { castShadow: true, name: 'bleachers' });
  const postBatch = new InstanceBatch(new THREE.CylinderGeometry(0.12, 0.12, 1, 8), mRail, { castShadow: true, name: 'canopy-posts' });

  for (const b of buildings) {
    const rng = new SeededRandom(`bldg:${b.id}`);
    const E = edges(b.ring);
    if (b.canopy) {
      // Roof slab on posts: covered walkways, carports, solar canopies.
      const g = new GeoBuilder();
      g.cap(b.ring, b.holes, b.height, 4);
      g.cap(b.ring, b.holes, b.base, 4, true);
      g.walls(b.ring, b.base, b.height, 4);
      bodyGeo.concrete.push(tinted(g.build(), new THREE.Color(b.solar ? 0x2a3550 : 0xd6d0c4)));
      for (const e of E) {
        const n = Math.max(1, Math.round(e.len / 7));
        for (let i = 0; i < n; i++) {
          const s = (e.len * i) / n;
          postBatch.add(e.a[0] + e.dx * s - e.nx * 0.4, b.base / 2, e.a[1] + e.dz * s - e.nz * 0.4, 0, 1, b.base, 1);
        }
      }
      continue;
    }
    if (b.style === 'bleachers') {
      bleachers(b);
      continue;
    }
    const { base, height: H, floorH: fh, levels } = b;
    const top = H;
    const bodyKind = b.style === 'brick' ? 'brick' : b.style === 'brutalist' || b.style === 'finned' || b.style === 'garage' || b.style === 'arena' ? 'concrete' : 'stucco';
    trimColor.copy(b.tint).lerp(new THREE.Color(1, 1, 1), 0.35);
    trimT.defaultColor = trimColor;

    // ── body
    if (b.style === 'garage') {
      // Open-deck parking: dark interior core + a slab and parapet at every level.
      const core = new GeoBuilder();
      const inset = insetRing(b.ring, 1.2);
      core.walls(inset, base, top - 1.2, 4);
      darkGeo.push(core.build());
      const decks = new GeoBuilder();
      for (let l = 0; l <= levels; l++) {
        const y = base + l * fh;
        if (l > 0) decks.cap(b.ring, b.holes, y, 6);
        decks.cap(b.ring, b.holes, y - 0.35, 6, true);
      }
      deckGeo.push(decks.build());
      const edgeG = new GeoBuilder();
      for (let l = 0; l <= levels; l++) edgeG.walls(b.ring, base + l * fh - 0.35, base + l * fh, 4);
      bodyGeo.concrete.push(tinted(edgeG.build(), b.tint));
      for (const e of E) {
        for (let l = 1; l <= levels; l++) {
          // spandrel parapet: precast panel, then a cable rail above
          trimT.addAlong(e.a, e.b, base + l * fh, base + l * fh + 1.05, 0.22, 0.05, 0.1);
          rail.addAlong(e.a, e.b, base + l * fh + 1.06, base + l * fh + 1.1, 0.06, 0.05);
        }
        trimT.addAlong(e.a, e.b, base, base + 1.0, 0.22, 0.05, 0.1);
        // columns every ~9 m
        const n = Math.max(1, Math.round(e.len / 9));
        for (let i = 0; i <= n; i++) onEdge(trimT, e, (e.len * i) / n, -0.1, base + (top - base) / 2, 0.6, top - base, 0.6, trimColor);
      }
      // stair/elevator towers at two far corners
      const bb = bounds(b.ring);
      for (const [x, z] of [[bb.x0 + 4, bb.z0 + 4], [bb.x1 - 4, bb.z1 - 4]] as Pt[]) {
        if (!pointInPoly(x, z, b.ring)) continue;
        trimT.add(x, (top + 3.2) / 2, z, 0, 6.5, top + 3.2, 6.5, trimColor);
        glass.add(x, (top + 3.2) / 2, z, 0, 6.6, top - 1, 2.5);
      }
    } else {
      const g = new GeoBuilder();
      if (b.style === 'glass' && levels > 1) {
        // stucco ground floor, curtain wall above
        g.walls(b.ring, base, base + fh, 4);
        const cw = new GeoBuilder();
        cw.walls(b.ring, base + fh, top - 0.9, 1.5, fh);
        bodyGeo.curtain.push(cw.build());
        g.walls(b.ring, top - 0.9, top, 4);
      } else {
        g.walls(b.ring, base, top, b.style === 'brick' ? 2 : 4);
      }
      for (const h of b.holes) g.walls(h, base, top, 4, 4, true);
      if (base > 0.1) g.cap(b.ring, b.holes, base, 4, true);
      bodyGeo[bodyKind].push(tinted(g.build(), b.tint));
    }

    // ── roof
    if (b.style === 'house') {
      tileGeo.push(gableRoof(b.ring, top, 0.6));
    } else {
      const r = new GeoBuilder();
      r.cap(b.ring, b.holes, top - (b.style === 'garage' ? 0 : 0.6), 6);
      if (b.style === 'garage') deckGeo.push(r.build()); else roofGeo.push(r.build());
    }

    // ── facade detail by style
    for (const e of E) facade(b, e, rng);

    // ── parapet / cornice / plinth
    if (b.style !== 'house' && b.style !== 'garage') {
      for (const e of E) {
        trimT.addAlong(e.a, e.b, top - 0.05, top + 0.12, 0.5, 0.05, 0.25);                      // coping
        if (b.style === 'brutalist' || b.style === 'finned') trimT.addAlong(e.a, e.b, top - 1.6, top - 0.05, 0.7, 0.3, 0.6); // deep fascia
        else if (b.style === 'glass') trimT.addAlong(e.a, e.b, top - 0.5, top - 0.2, 2.2, 1.0, 1.0); // roof overhang blade
        else trimT.addAlong(e.a, e.b, top - 0.55, top - 0.25, 0.35, 0.15, 0.2);                  // cornice
        if (base < 0.1) trimT.addAlong(e.a, e.b, 0, 0.55, 0.3, 0.1, 0.12);                      // plinth
      }
    }

    // ── rooftop mechanical units and penthouse
    if (b.style !== 'house' && b.style !== 'garage' && !b.simple) {
      const bb = bounds(b.ring);
      const area = Math.abs(signedArea(b.ring));
      const n = Math.min(14, Math.floor(area / 500));
      for (let i = 0, tries = 0; i < n && tries < 60; tries++) {
        const x = rng.range(bb.x0 + 4, bb.x1 - 4), z = rng.range(bb.z0 + 4, bb.z1 - 4);
        if (!pointInPoly(x, z, b.ring) || pointInPoly(x + 3, z + 3, b.ring) === false) continue;
        const w = rng.range(2, 5), d = rng.range(1.5, 3.5), h = rng.range(1.2, 2.4);
        mech.add(x, top - 0.6 + h / 2, z, Math.round(rng.next()) * Math.PI / 2 + E[0].yaw, w, h, d);
        i++;
      }
      if (levels >= 3 && area > 900) {
        const [cx, cz] = centroid(b.ring);
        if (pointInPoly(cx, cz, b.ring)) trimT.add(cx, top + 1.4, cz, E[0].yaw, 8, 4, 6, trimColor);
      }
    }
  }

  /** Stepped seating over the footprint's oriented box, rising away from the nearest field. */
  function bleachers(b: Building): void {
    let best = 0, ang = 0;
    for (const e of edges(b.ring)) if (e.len > best) { best = e.len; ang = Math.atan2(e.dz, e.dx); }
    const c = Math.cos(ang), s = Math.sin(ang);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, z] of b.ring) {
      const u = x * c + z * s, v = -x * s + z * c;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    const [cx, cz] = centroid(b.ring);
    let field: Pt = [cx, cz + 1], fd = Infinity;
    for (const p of pitchCentres) { const d = Math.hypot(p[0] - cx, p[1] - cz); if (d < fd) { fd = d; field = p; } }
    const fv = -field[0] * s + field[1] * c;
    const towardLow = fv < (v0 + v1) / 2; // field on the v0 side → seats rise toward v1
    const depth = v1 - v0, rows = Math.max(3, Math.floor(depth / 0.85));
    const rowD = depth / rows, rise = Math.min(0.45, (b.height - 0.6) / rows);
    const um = (u0 + u1) / 2;
    for (let r = 0; r < rows; r++) {
      const v = towardLow ? v0 + (r + 0.5) * rowD : v1 - (r + 0.5) * rowD;
      const h = 0.45 + r * rise;
      benchBatch.add(um * c - v * s, h / 2, um * s + v * c, -ang, u1 - u0, h, rowD + 0.02);
    }
    const back = towardLow ? v1 : v0, top = 0.45 + rows * rise;
    rail.add(um * c - back * s, top + 0.55, um * s + back * c, -ang, u1 - u0, 1.1, 0.06);
  }

  /** Style-specific facade for one edge. */
  function facade(b: Building, e: Edge, rng: SeededRandom): void {
    const { base, floorH: fh, levels, height: H } = b;
    const L = e.len;
    const tc = trimColor;
    switch (b.style) {
      case 'brutalist': {
        // Continuous ribbon windows recessed behind deep cast spandrels + slim mullions.
        for (let l = 0; l < levels; l++) {
          const y0 = base + l * fh;
          if (l === 0 && L > 14) {
            // ground floor: recessed glazed colonnade with piers every 6 m
            glass.addAlong(e.a, e.b, y0 + 0.5, y0 + fh - 0.4, 0.06, -0.8);
            const n = Math.max(1, Math.round(L / 6));
            for (let i = 0; i <= n; i++) onEdge(trimT, e, (L * i) / n, 0.05, y0 + fh / 2, 0.9, fh, 0.9, tc);
          } else {
            glass.addAlong(e.a, e.b, y0 + 1.25, y0 + fh - 0.25, 0.06, 0.02);
            const n = Math.max(1, Math.round(L / 1.6));
            for (let i = 1; i < n; i++) onEdge(frame, e, (L * i) / n, 0.08, y0 + (fh + 1.0) / 2, 0.08, fh - 1.5, 0.12);
          }
          trimT.addAlong(e.a, e.b, y0 + fh - 0.25, y0 + fh + 1.25, 0.75, 0.38, 0.75); // spandrel band
          trimT.addAlong(e.a, e.b, y0 + fh + 1.15, y0 + fh + 1.25, 0.85, 0.48, 0.85); // drip edge
        }
        break;
      }
      case 'finned': {
        // Vertical precast fins every 1.5 m over full height, glass between, thin floor lines.
        glass.addAlong(e.a, e.b, base + 0.6, H - 1.6, 0.06, 0.02);
        const n = Math.max(2, Math.round(L / 1.5));
        for (let i = 0; i <= n; i++) onEdge(trimT, e, (L * i) / n, 0.35, base + (H - 1.6 + 0.6) / 2 + 0.3, 0.28, H - 1.6, 0.7, tc);
        for (let l = 1; l < levels; l++) trimT.addAlong(e.a, e.b, base + l * fh - 0.3, base + l * fh + 0.45, 0.4, 0.2, 0.2);
        break;
      }
      case 'glass': {
        // Curtain wall above; storefront at grade; horizontal sunshade louvres on each floor.
        if (levels > 1) {
          glass.addAlong(e.a, e.b, base + 0.3, base + fh - 0.5, 0.06, 0.03);
          const n = Math.max(1, Math.round(L / 3));
          for (let i = 0; i <= n; i++) onEdge(frame, e, (L * i) / n, 0.08, base + fh / 2, 0.12, fh - 0.6, 0.16);
          for (let l = 1; l < levels; l++) {
            const y = base + (l + 1) * fh - 1.3;
            frame.addAlong(e.a, e.b, y, y + 0.06, 1.0, 0.55);
            frame.addAlong(e.a, e.b, y - 0.35, y - 0.29, 0.9, 0.5);
          }
          // stucco corner piers
          onEdge(trimT, e, 0, 0.2, (base + H) / 2, 1.2, H - base, 0.8, tc);
        } else {
          glass.addAlong(e.a, e.b, base + 1.0, H - 2.5, 0.06, 0.03);
          const n = Math.max(1, Math.round(L / 2));
          for (let i = 0; i <= n; i++) onEdge(frame, e, (L * i) / n, 0.08, (base + 1 + H - 2.5) / 2, 0.14, H - 3.5 - base, 0.2);
        }
        break;
      }
      case 'stucco':
      case 'brick': {
        // Punched windows with jambs, head, projecting sill. Doors on long ground-floor edges.
        const spacing = b.style === 'brick' ? 3.2 : b.floorH < 3.5 ? 3.4 : 3.8;
        const n = Math.floor((L - 2) / spacing);
        if (n < 1) break;
        const w = b.style === 'brick' ? 1.4 : b.floorH < 3.5 ? 1.5 : 2.1;
        const h = Math.min(fh - 1.3, 2.0);
        for (let l = 0; l < levels; l++) {
          const yc = base + l * fh + 0.9 + h / 2 + (l === 0 ? 0.1 : 0);
          for (let i = 0; i < n; i++) {
            const s = (L - n * spacing) / 2 + spacing * (i + 0.5);
            const door = l === 0 && L > 18 && i === Math.floor(n / 2);
            if (door) {
              onEdge(glass, e, s, 0.03, base + 1.35, 2.6, 2.7, 0.06);
              onEdge(frame, e, s, 0.1, base + 1.35, 0.1, 2.7, 0.14);
              onEdge(trimT, e, s, 1.0, base + 3.05, 4.0, 0.22, 2.0, tc); // entrance canopy
              continue;
            }
            onEdge(glass, e, s, 0.03, yc, w, h, 0.06);
            if (b.simple) continue;
            onEdge(trimT, e, s - w / 2 - 0.09, 0.1, yc, 0.18, h + 0.1, 0.22, tc);
            onEdge(trimT, e, s + w / 2 + 0.09, 0.1, yc, 0.18, h + 0.1, 0.22, tc);
            onEdge(trimT, e, s, 0.1, yc + h / 2 + 0.1, w + 0.36, 0.2, 0.22, tc);
            onEdge(trimT, e, s, 0.16, yc - h / 2 - 0.06, w + 0.45, 0.12, 0.34, tc); // sill
            if (w > 1.8) onEdge(frame, e, s, 0.06, yc, 0.06, h, 0.08);
          }
          if (l > 0 && b.style === 'brick') trimT.addAlong(e.a, e.b, base + l * fh - 0.15, base + l * fh + 0.15, 0.25, 0.1, 0.1);
        }
        if (b.floorH < 3.5 && levels >= 3 && L > 30 && rng.chance(0.6)) {
          // residence-hall balconies stacked at one bay
          const s = L * rng.range(0.25, 0.75);
          for (let l = 1; l < levels; l++) {
            onEdge(trimT, e, s, 0.9, base + l * fh, 3.4, 0.2, 1.8, tc);
            onEdge(rail, e, s, 1.75, base + l * fh + 0.55, 3.4, 0.06, 0.06);
          }
        }
        break;
      }
      case 'arena': {
        // Tall blank precast wall, clerestory band near the top, ribbed panels.
        glass.addAlong(e.a, e.b, H - 4.2, H - 1.6, 0.06, 0.02);
        const n = Math.max(2, Math.round(L / 4));
        for (let i = 0; i <= n; i++) onEdge(trimT, e, (L * i) / n, 0.18, (base + H - 4.2) / 2, 0.5, H - 4.2 - base, 0.36, tc);
        if (L > 40) {
          const s = L / 2;
          onEdge(glass, e, s, 0.03, base + 2.4, 10, 4.4, 0.06);
          onEdge(trimT, e, s, 2.5, base + 4.9, 13, 0.5, 5, tc);
        }
        break;
      }
      case 'house': {
        // Tall Victorian sash windows with pediment heads + porch on the longest side.
        const n = Math.max(1, Math.floor((L - 1.5) / 2.6));
        for (let l = 0; l < levels; l++) {
          const yc = base + l * fh + 1.6;
          for (let i = 0; i < n; i++) {
            const s = (L - n * 2.6) / 2 + 2.6 * (i + 0.5);
            onEdge(glass, e, s, 0.03, yc, 0.9, 1.7, 0.06);
            if (b.simple) continue;
            onEdge(trimT, e, s, 0.08, yc + 1.0, 1.3, 0.22, 0.18, new THREE.Color(1, 1, 1));
            onEdge(trimT, e, s, 0.12, yc - 0.92, 1.25, 0.1, 0.26, new THREE.Color(1, 1, 1));
            onEdge(frame, e, s, 0.05, yc, 0.9, 0.06, 0.08);
          }
        }
        trimT.addAlong(e.a, e.b, base, base + 0.7, 0.3, 0.1, 0.1);
        break;
      }
      case 'garage':
      case 'bleachers':
        break;
    }
  }

  // ── main entrances: glazed double doors, canopy on two columns, three steps
  for (const b of buildings) {
    const d = b.door;
    if (!d || b.simple || b.canopy || b.base > 0.1 || /garage|bleachers|house/.test(b.style) || /^(Campus building|Off-campus)$/.test(b.name)) continue;
    trimColor.copy(b.tint).lerp(new THREE.Color(1, 1, 1), 0.35);
    const at = (along: number, out: number): [number, number] => [d.x + Math.cos(-d.yaw) * along + d.nx * out, d.z + Math.sin(-d.yaw) * along + d.nz * out];
    // doors: two leaves + transom, recessed into a dark reveal
    let [x, z] = at(0, 0.02); darkB.add(x, 1.6, z, d.yaw, 5.2, 3.2, 0.08);
    for (const s of [-1.2, 1.2]) { [x, z] = at(s, 0.08); glass.add(x, 1.25, z, d.yaw, 2.2, 2.45, 0.05); }
    [x, z] = at(0, 0.08); glass.add(x, 2.85, z, d.yaw, 4.6, 0.6, 0.05);
    for (const s of [-2.35, -0.05, 0.05, 2.35]) { [x, z] = at(s, 0.12); frame.add(x, 1.6, z, d.yaw, 0.1, 3.2, 0.14); }
    [x, z] = at(0, 0.12); frame.add(x, 2.53, z, d.yaw, 4.8, 0.1, 0.14);
    for (const s of [-0.35, 0.35]) { [x, z] = at(s, 0.2); rail.add(x, 1.1, z, d.yaw, 0.04, 0.9, 0.04); }
    // canopy slab with fascia, carried on two round columns
    [x, z] = at(0, 2.2); trimT.add(x, 3.55, z, d.yaw, 8, 0.35, 4.4, trimColor);
    [x, z] = at(0, 4.35); frame.add(x, 3.45, z, d.yaw, 8.1, 0.55, 0.12);
    for (const s of [-3.4, 3.4]) { [x, z] = at(s, 3.9); postBatch.add(x, 1.7, z, 0, 2.2, 3.4, 2.2); }
    // landing + steps
    for (let k = 0; k < 3; k++) {
      const depth = 2.0 + 0.45 * k, h = 0.16 * (3 - k); // top landing first; each lower tread reaches further out
      [x, z] = at(0, depth / 2); trimT.add(x, h / 2, z, d.yaw, 9 + k * 0.4, h, depth, new THREE.Color(0xd9d4ca));
    }
  }

  // ── assemble
  const add = (o: THREE.Object3D | null) => { if (o) group.add(o); };
  add(mergedMesh(bodyGeo.concrete, mConcrete));
  add(mergedMesh(bodyGeo.stucco, mStucco));
  add(mergedMesh(bodyGeo.brick, mBrick));
  add(mergedMesh(bodyGeo.curtain, mCurtain));
  add(mergedMesh(roofGeo, mRoof, false));
  add(mergedMesh(deckGeo, mDeck, true));
  add(mergedMesh(darkGeo, mDark, false));
  add(mergedMesh(tileGeo, mTile, true));
  for (const batch of [glass, trimT, trim, frame, mech, rail, darkB, benchBatch, postBatch]) add(batch.build());

  return { group, buildings };
}

/**
 * The main entrance faces open ground: take the longest wall whose standing spot
 * (12 m out from its midpoint) is clear of every footprint, so a concave
 * footprint never puts the visitor in a courtyard or inside a neighbouring wing.
 */
function placeEntrances(all: Building[]): void {
  const boxes = all.map((b) => ({ b, ...bounds(b.ring) }));
  const blocked = (x: number, z: number) => boxes.some((o) => !o.b.canopy && x > o.x0 - 2 && x < o.x1 + 2 && z > o.z0 - 2 && z < o.z1 + 2 &&
    (pointInPoly(x, z, o.b.ring) || o.b.ring.some((p, i) => { const q = o.b.ring[(i + 1) % o.b.ring.length]; return distSeg(x, z, p, q) < 2; })));
  for (const b of all) {
    if (b.canopy) continue;
    const es = edges(b.ring).sort((p, q) => q.len - p.len);
    for (const e of es) {
      const mx = (e.a[0] + e.b[0]) / 2, mz = (e.a[1] + e.b[1]) / 2;
      const x = mx + e.nx * 12, z = mz + e.nz * 12;
      if (blocked(x, z) || blocked(mx + e.nx * 4, mz + e.nz * 4)) continue;
      const far = !blocked(mx + e.nx * 24, mz + e.nz * 24) && !blocked(mx + e.nx * 18, mz + e.nz * 18);
      const d = far ? 21 : 9;
      b.entrance = { x: mx + e.nx * d, z: mz + e.nz * d, yaw: Math.atan2(e.nx, e.nz) };
      b.door = { x: mx, z: mz, nx: e.nx, nz: e.nz, yaw: e.yaw };
      break;
    }
  }
}

function distSeg(x: number, z: number, a: Pt, b: Pt): number {
  const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}

/** Inset a positive-oriented ring by `d` metres (simple per-vertex bisector offset). */
function insetRing(ring: Pt[], d: number): Pt[] {
  return ring.map((p, i) => {
    const a = ring[(i - 1 + ring.length) % ring.length], b = ring[(i + 1) % ring.length];
    const n1 = norm2(p[1] - a[1], -(p[0] - a[0])), n2 = norm2(b[1] - p[1], -(b[0] - p[0]));
    const bx = n1[0] + n2[0], bz = n1[1] + n2[1];
    const bl = Math.hypot(bx, bz) || 1;
    const cos = Math.max(0.35, (bx / bl) * n1[0] + (bz / bl) * n1[1]);
    return [p[0] - (bx / bl) * (d / cos), p[1] - (bz / bl) * (d / cos)] as Pt;
  });
}
function norm2(x: number, z: number): Pt { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; }

/** Gable roof over the oriented bounding box of a (roughly rectangular) footprint. */
function gableRoof(ring: Pt[], eave: number, overhang: number): THREE.BufferGeometry {
  // principal axis from the longest edge
  let best = 0, ang = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > best) { best = l; ang = Math.atan2(b[1] - a[1], b[0] - a[0]); }
  }
  const c = Math.cos(ang), s = Math.sin(ang);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (const [x, z] of ring) {
    const u = x * c + z * s, v = -x * s + z * c;
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
  }
  u0 -= overhang; u1 += overhang; v0 -= overhang; v1 += overhang;
  const ridge = eave + (v1 - v0) * 0.5 * 0.75; // ~37° pitch
  const vm = (v0 + v1) / 2;
  const P = (u: number, v: number, y: number) => new THREE.Vector3(u * c - v * s, y, u * s + v * c);
  const A = P(u0, v0, eave), Bv = P(u1, v0, eave), C = P(u1, vm, ridge), D = P(u0, vm, ridge), E = P(u0, v1, eave), F = P(u1, v1, eave);
  const g = new THREE.BufferGeometry();
  const tri = (p: THREE.Vector3[]) => p.flatMap((v) => [v.x, v.y, v.z]);
  // two slopes + two gable ends, each emitted both ways so winding never matters
  const faces = [[A, Bv, C], [A, C, D], [E, D, C], [E, C, F], [A, D, E], [Bv, F, C]];
  const pos: number[] = [];
  for (const f of faces) { pos.push(...tri(f)); pos.push(...tri([f[0], f[2], f[1]])); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  const uv = new Float32Array((pos.length / 3) * 2);
  for (let i = 0; i < pos.length / 3; i++) { uv[i * 2] = pos[i * 3] / 2; uv[i * 2 + 1] = (pos[i * 3 + 1] + pos[i * 3 + 2]) / 2; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
