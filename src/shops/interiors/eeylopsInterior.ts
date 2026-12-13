/**
 * The walk-in shop floor of Eeylops Owl Emporium.
 *
 * Room (shop-local metres): x ∈ [−XW, XW], z ∈ [ZB, ZP], entered through a
 * timber vestibule behind the door (the bay window's diorama sits behind the
 * front partition). Warm and cosy: honey limewash over dark oak wainscot,
 * wide scrubbed boards strewn with straw and feathers, heavy tie-beams with
 * perch rails slung beneath them, brass lanterns, and owls everywhere — on a
 * wall of cages, perch ladders, a gnarled roost tree, rafters and the counter.
 *
 * Things to do / find (cast at them with the wand):
 *  1  Any owl — it hoots, flaps and sheds a feather or two
 *  2  The snowy owl by the door — follows you with its head; hoots hello
 *  3  Open sack of owl treats — tosses treats; every owl turns to watch
 *  4  Counter bell — ding (and forty heads swivel)
 *  5  The ledger — leafs to an (original) customer note
 *  6  Jar of mouse treats — the lid hops, something squeaks
 *  7  Hanging cages — set them swinging
 *  8  The lantern — trim it brighter / dimmer
 *  ★  Two Golden Ducks hidden among the owls
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeometryBucket, PROFILES, extrudeProfile, mergeStatic, normalizeForMerge, type Animator, type Kit, type PlacedDoor } from '../../architecture/kit';
import type { SeededRandom } from '../../core/random';
import { LocalInstances, signTexture, type Interactable, type LocalLight, type Rect, type ShopInterior } from '../interior';
import { OwlFlock, owlGeometry, owlMaterials, type OwlSpec, type OwlSpecies } from './eeylopsOwls';
import { C, V3, WALL_IN, at, burlapTexture, duckGeometry, lathe, plankTexture, plasterTexture, run, tiledPlane, type Run } from './eeylopsRoomKit';

export interface EeylopsRoomOptions { width: number; depth: number; storeyHeight: number; floor: number; door: PlacedDoor }

/** Domed brass cage (unit: radius 0.2, bars 0.42 high, dome on top). */
export function domeCageGeometry(r = 0.2, h = 0.42, bars = 14): THREE.BufferGeometry {
  const g: THREE.BufferGeometry[] = [];
  for (const y of [0.04, h * 0.55, h]) g.push(new THREE.TorusGeometry(r, 0.006, 5, 28).rotateX(Math.PI / 2).translate(0, y, 0));
  for (let i = 0; i < bars; i++) { const a = (i / bars) * Math.PI * 2; g.push(new THREE.CylinderGeometry(0.0038, 0.0038, h - 0.04, 4).translate(Math.cos(a) * r, 0.04 + (h - 0.04) / 2, Math.sin(a) * r)); }
  for (let i = 0; i < bars / 2; i++) g.push(new THREE.TorusGeometry(r, 0.0038, 4, 16, Math.PI).scale(1, 0.75, 1).rotateY((i / (bars / 2)) * Math.PI).translate(0, h, 0));
  g.push(new THREE.SphereGeometry(0.018, 8, 6).translate(0, h + r * 0.75 + 0.008, 0));
  g.push(new THREE.TorusGeometry(0.03, 0.005, 5, 12).translate(0, h + r * 0.75 + 0.045, 0));
  g.push(new THREE.CylinderGeometry(0.008, 0.008, 0.04, 6).translate(0.09, h * 0.3, r)); // door latch
  return mergeGeometries(g.map(normalizeForMerge))!;
}
export function cageTrayGeometry(r = 0.2): THREE.BufferGeometry {
  return lathe([[0, 0], [r + 0.025, 0], [r + 0.03, 0.012], [r + 0.02, 0.045], [r, 0.045], [r - 0.005, 0.03], [0, 0.03]], 28);
}

/** Wooden crate cage: corner posts, solid top/back/sides, iron bars in front. */
function crateGeometry(w: number, h: number, d: number): { wood: THREE.BufferGeometry; bars: THREE.BufferGeometry } {
  const wood: THREE.BufferGeometry[] = [], bars: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) wood.push(new THREE.BoxGeometry(0.035, h, 0.035).translate(sx * (w / 2 - 0.0175), h / 2, sz * (d / 2 - 0.0175)));
  wood.push(new THREE.BoxGeometry(w, 0.025, d).translate(0, 0.0125, 0), new THREE.BoxGeometry(w + 0.02, 0.025, d + 0.02).translate(0, h - 0.0125, 0));
  wood.push(new THREE.BoxGeometry(w - 0.04, h - 0.05, 0.012).translate(0, h / 2, -d / 2 + 0.008));
  for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) wood.push(new THREE.BoxGeometry(0.012, (h - 0.06) / 3 - 0.02, d - 0.05).translate(sx * (w / 2 - 0.008), 0.03 + (k + 0.5) * (h - 0.06) / 3, 0));
  for (let i = 1; i < 10; i++) bars.push(new THREE.CylinderGeometry(0.0035, 0.0035, h - 0.05, 4).translate(-w / 2 + (w * i) / 10, h / 2, d / 2 - 0.01));
  bars.push(new THREE.BoxGeometry(w - 0.04, 0.012, 0.012).translate(0, h * 0.5, d / 2 - 0.01));
  return { wood: mergeGeometries(wood.map(normalizeForMerge))!, bars: mergeGeometries(bars.map(normalizeForMerge))! };
}

export function buildEeylopsInterior(kit: Kit, rng: SeededRandom, o: EeylopsRoomOptions): ShopInterior {
  const M = kit.mats;
  const FL = o.floor, CY = o.storeyHeight - 0.18, XW = o.width / 2 - 0.3, ZB = -o.depth + 0.3, ZP = -2.15, ZF = -0.3;
  const DX = o.door.x, VX = Math.max(0.6, o.door.width / 2 + 0.05);
  const VL = DX - VX, VR = DX + VX;
  const group = new THREE.Group();
  group.name = 'eeylops-interior';
  group.userData.keep = true;
  const staticG = new THREE.Group();
  staticG.name = 'interior-static';
  group.add(staticG);
  const b = new GeometryBucket();
  const inst = new LocalInstances();
  const interactables: Interactable[] = [];
  const lights: LocalLight[] = [];
  const blockers: Rect[] = [];
  const circles: { x: number; z: number; r: number }[] = [];
  const tickers: ((dt: number, t: number) => void)[] = [];
  const owls: OwlSpec[] = [];
  let now = 0;
  const toWorld = (p: THREE.Vector3) => p.clone().applyMatrix4(group.matrixWorld);
  const P = <T,>(a: readonly T[]) => rng.pick(a);

  // ---- Materials ---------------------------------------------------------------------
  const oak = M.get('oak'), brass = M.get('brass'), iron = M.get('iron');
  // lamplit wood: a touch of self-glow from its own grain keeps the shadows honey-brown, not black
  const warmLift = (m: THREE.MeshStandardMaterial, k: number) => M.memo(`eey-lift:${m.name}:${k}`, () => { const c = m.clone(); c.name = m.name; c.emissive.set(0xffa868); c.emissiveMap = c.map; c.emissiveIntensity = k; return c; }) as THREE.MeshStandardMaterial;
  const darkOak = warmLift(M.tinted('oak', 0xd8b48a, 'eey-dark-oak'), 0.22);
  const beamOak = M.tinted('oak', 0x9a7050, 'eey-beam');
  const green = M.tinted('paint-emerald', 0xcfe8cf, 'eey-green');
  const floorMat = new THREE.MeshStandardMaterial({ map: plankTexture('eey-floor', { base: [150, 98, 56] }), roughness: 0.78 });
  floorMat.name = 'eey-floor';
  const ceilMat = new THREE.MeshStandardMaterial({ map: plankTexture('eey-ceiling', { n: 5, base: [120, 80, 48] }), roughness: 0.9, emissive: 0x3a2008, emissiveIntensity: 0.25 });
  ceilMat.name = 'eey-ceiling';
  const plaster = new THREE.MeshStandardMaterial({ map: plasterTexture('eey-plaster', '#f6dcaa'), roughness: 0.92, emissive: 0x4a2c10, emissiveIntensity: 0.18 });
  plaster.name = 'eey-plaster';
  const glassMat = M.memo('eey-glass', () => new THREE.MeshStandardMaterial({ color: 0xfff4e0, roughness: 0.05, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 }));
  const flat = (hex: number, rough = 0.7) => M.memo(`eey-flat-${hex}-${rough}`, () => new THREE.MeshStandardMaterial({ color: hex, roughness: rough })) as THREE.MeshStandardMaterial;
  const lampGlow = M.glow(0xffb45a, 2.6);
  const haloMat = M.memo('eey-lantern-halo', () => new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }));
  const gold = M.memo('eey-gold', () => new THREE.MeshStandardMaterial({ color: 0xffc640, metalness: 1, roughness: 0.25, emissive: 0x6a4200, emissiveIntensity: 0.6 }));
  const signMat = (key: string, lines: string[], so: Parameters<typeof signTexture>[1] = {}) => M.memo(`eey-sign-${key}`, () => {
    const t = signTexture(lines, so);
    return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.16, roughness: 0.8 });
  });

  // Instanced stock
  inst.define('cage', domeCageGeometry(), M.display('brass', 0.25));
  inst.define('tray', cageTrayGeometry(), M.display('oak', 0.45));
  const crate = crateGeometry(0.46, 0.5, 0.4);
  inst.define('crate', crate.wood, M.display('oak', 0.4));
  inst.define('crate-bars', crate.bars, M.display('iron', 0.1));
  inst.define('jar', lathe([[0, 0], [0.42, 0], [0.5, 0.08], [0.5, 0.8], [0.4, 0.9], [0.4, 1], [0, 1]], 16), M.displayFrom('eey-jar', M.memo('eey-jar-base', () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12 })), 0.28));
  inst.define('lid', new THREE.CylinderGeometry(0.5, 0.5, 1, 16), M.display('brass', 0.3));
  inst.define('tin', new THREE.CylinderGeometry(0.5, 0.5, 1, 14), M.display('paint-cream', 0.35));
  inst.define('box', new THREE.BoxGeometry(1, 1, 1), M.display('paint-cream', 0.3));
  inst.define('straw', new THREE.CylinderGeometry(0.0025, 0.0025, 1, 3).rotateZ(Math.PI / 2), M.display('paint-mustard', 0.25));
  inst.define('feather', owlGeometry().feather.clone().rotateX(-Math.PI / 2), owlMaterials().feather);
  inst.define('dropping', new THREE.SphereGeometry(1, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), M.memo('eey-dropping', () => new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.6 })));
  inst.define('pellet', new THREE.IcosahedronGeometry(1, 0), M.display('leather', 0.2));
  inst.define('book', new THREE.BoxGeometry(1, 1, 1), M.display('leather', 0.6));

  // ---- Shell ---------------------------------------------------------------------------------
  const floorGeo = tiledPlane(XW * 2, ZF - ZB, 1.2).rotateX(-Math.PI / 2);
  b.add(floorMat, floorGeo, new THREE.Matrix4().makeTranslation(0, FL, (ZF + ZB) / 2));
  b.box(darkOak, XW * 2, 0.1, ZF - ZB, 0.01, { x: 0, y: FL - 0.052, z: (ZF + ZB) / 2 });
  const ceil = tiledPlane(XW * 2, ZF - ZB, 1.4).rotateX(Math.PI / 2);
  b.add(ceilMat, ceil, new THREE.Matrix4().makeTranslation(0, CY, (ZF + ZB) / 2));
  b.box(darkOak, XW * 2, 0.08, ZF - ZB, 0.01, { x: 0, y: CY + 0.045, z: (ZF + ZB) / 2 });
  // front partition behind the bay diorama, vestibule walls (solid, hide the diorama box)
  b.box(darkOak, VL + XW, CY - FL, 0.08, 0.01, { x: (VL - XW) / 2, y: (FL + CY) / 2, z: ZP + 0.04 });
  if (XW - VR > 0.1) b.box(darkOak, XW - VR, CY - FL, 0.08, 0.01, { x: (XW + VR) / 2 + 0.04, y: (FL + CY) / 2, z: ZP + 0.04 });
  b.box(darkOak, 0.08, CY - FL, ZF - ZP, 0.01, { x: VL - 0.04, y: (FL + CY) / 2, z: (ZF + ZP) / 2 });
  b.box(darkOak, 0.08, CY - FL, ZF - ZP, 0.01, { x: VR + 0.04, y: (FL + CY) / 2, z: (ZF + ZP) / 2 });
  // lintel over the way into the room
  b.box(beamOak, VX * 2 + 0.24, 0.3, 0.2, 0.02, { x: DX, y: FL + 2.55, z: ZP });
  b.box(darkOak, VX * 2, CY - FL - 2.7, 0.1, 0.01, { x: DX, y: (FL + 2.7 + CY) / 2, z: ZP });
  for (const sx of [-1, 1]) b.box(beamOak, 0.16, 2.4, 0.18, 0.02, { x: DX + sx * (VX + 0.04), y: FL + 1.2, z: ZP });

  const runs = [
    run(-XW, ZP, -XW, ZB), run(-XW, ZB, XW, ZB), run(XW, ZB, XW, ZP),
    ...(XW - VR > 0.1 ? [run(XW, ZP, VR, ZP)] : []),
    run(VR, ZP, VR, ZF), run(VL, ZF, VL, ZP), run(VL, ZP, -XW, ZP),
  ];
  const [rLeft, rBack, rRight] = runs;
  const DADO = 1.05;
  for (const r of runs) {
    const L = r.len;
    const rb = new GeometryBucket();
    const ph = CY - (FL + DADO + 0.06);
    rb.add(plaster, tiledPlane(L, ph, 1.6), new THREE.Matrix4().makeTranslation(L / 2, FL + DADO + 0.06 + ph / 2, 0.004));
    // tongue-and-groove wainscot
    rb.box(darkOak, L, DADO, 0.018, 0.003, { x: L / 2, y: FL + DADO / 2, z: 0.01 });
    for (let u = 0.07; u < L - 0.02; u += 0.14) rb.box(darkOak, 0.012, DADO - 0.08, 0.006, 0.002, { x: u, y: FL + DADO / 2, z: 0.021 });
    rb.box(beamOak, L, 0.2, 0.03, 0.008, { x: L / 2, y: FL + 0.1, z: 0.025 });
    rb.box(beamOak, L, 0.07, 0.06, 0.012, { x: L / 2, y: FL + DADO + 0.03, z: 0.03 });
    // exposed studs on the plaster
    const nS = Math.max(1, Math.round(L / 1.25));
    for (let i = 0; i <= nS; i++) {
      const u = Math.min(L - 0.06, Math.max(0.06, (L * i) / nS));
      rb.box(beamOak, 0.12, ph, 0.05, 0.012, { x: u, y: FL + DADO + 0.06 + ph / 2, z: 0.025 });
    }
    rb.add(beamOak, extrudeProfile(PROFILES.cornice(0.12), L), new THREE.Matrix4().makeTranslation(0, CY - 0.27, 0));
    const g = rb.build('wall-run');
    g.applyMatrix4(r.m);
    staticG.add(g);
  }

  // Rafters: tie-beams across, a spine beam along, perch rails slung beneath
  const BEAM_Y = CY - 0.11;
  const beamZs: number[] = [];
  for (let z = ZP - 0.45; z > ZB + 0.3; z -= 0.95) beamZs.push(z);
  for (const z of beamZs) {
    b.box(beamOak, XW * 2, 0.22, 0.17, 0.025, { x: 0, y: BEAM_Y, z });
    for (const sx of [-1, 1]) b.add(beamOak, new THREE.BoxGeometry(0.1, 0.42, 0.1).rotateZ(sx * Math.PI / 4), new THREE.Matrix4().makeTranslation(sx * (XW - 0.18), BEAM_Y - 0.22, z)); // knee braces
  }
  b.box(beamOak, 0.2, 0.16, ZP - ZB, 0.02, { x: 0, y: CY - 0.08, z: (ZP + ZB) / 2 });
  const RAIL_Y = 3.15 + (CY - 3.92);
  const rails = [-1.25, 1.25];
  for (const rx of rails) {
    b.add(darkOak, new THREE.CylinderGeometry(0.028, 0.028, beamZs[0] - beamZs[beamZs.length - 1] + 0.3, 10).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(rx, RAIL_Y, (beamZs[0] + beamZs[beamZs.length - 1]) / 2));
    for (const z of beamZs) b.box(iron, 0.03, BEAM_Y - 0.11 - RAIL_Y + 0.04, 0.02, 0.004, { x: rx, y: (BEAM_Y - 0.11 + RAIL_Y) / 2, z });
    // droppings strip under the rail on the floor? no: a newspaper-lined tray hangs under each rail
  }
  // owls along the rafter rails
  for (const rx of rails) {
    const n = 5;
    for (let i = 0; i < n; i++) {
      const z = beamZs[0] - 0.45 - i * ((beamZs[0] - beamZs[beamZs.length - 1] - 0.6) / (n - 1)) + rng.range(-0.12, 0.12);
      if (rng.chance(0.15)) continue;
      owls.push({ x: rx, y: RAIL_Y + 0.025, z, yaw: rx < 0 ? Math.PI / 2 : -Math.PI / 2, species: P(['tawny', 'brown', 'little', 'scops', 'barn', 'grey'] as OwlSpecies[]), scale: rng.range(0.85, 1.0), sleepy: rng.chance(0.35), look: rng.range(-0.6, 0.6) });
    }
  }

  // ---- Left wall: a wall of cages --------------------------------------------------------------
  {
    const sb = new GeometryBucket();
    const u0 = 0.15, u1 = Math.min(rLeft.len - 1.45, 4.1), d = 0.5;
    const tiers = [FL + 0.03, FL + 0.78, FL + 1.53, FL + 2.28];
    const L = u1 - u0;
    for (const y of tiers.slice(1)) sb.box(darkOak, L, 0.04, d, 0.008, { x: u0 + L / 2, y: y - 0.02, z: d / 2 });
    sb.box(darkOak, L + 0.06, 0.06, d + 0.04, 0.01, { x: u0 + L / 2, y: FL + 3.0, z: d / 2 });
    const nUp = Math.max(2, Math.round(L / 1.0));
    for (let i = 0; i <= nUp; i++) sb.box(beamOak, 0.06, 3.0, d, 0.01, { x: u0 + (L * i) / nUp, y: FL + 1.5, z: d / 2 });
    sb.box(darkOak, L, 0.12, 0.03, 0.006, { x: u0 + L / 2, y: FL + 0.06, z: d - 0.015 });
    const g = sb.build('cage-wall');
    g.applyMatrix4(rLeft.m);
    staticG.add(g);
    tiers.forEach((y, ti) => {
      let u = u0 + 0.06;
      while (u < u1 - 0.3) {
        if (rng.chance(0.42)) {
          const p = at(rLeft, u + 0.25, y, d * 0.5);
          const s = rng.range(0.95, 1.05);
          inst.put('crate', p.x, p.y, p.z, { x: s, y: s * (ti === 3 ? 0.98 : 1.24), z: s }, 0xf0c090, [0, rLeft.phi, 0]);
          inst.put('crate-bars', p.x, p.y, p.z, { x: s, y: s * (ti === 3 ? 0.98 : 1.24), z: s }, 0x6a6a70, [0, rLeft.phi, 0]);
          if (rng.chance(0.85)) {
            const q = at(rLeft, u + 0.25, y + 0.024, d * 0.52);
            owls.push({ x: q.x, y: q.y, z: q.z, yaw: rLeft.phi, species: P(['little', 'scops', 'tawny', 'barn', 'brown'] as OwlSpecies[]), scale: ti === 3 ? 0.62 : 0.8, look: rng.range(-0.4, 0.4), sleepy: rng.chance(0.3) });
          }
          u += 0.5;
        } else {
          const p = at(rLeft, u + 0.23, y, d * 0.5);
          const s = ti === 3 ? 0.82 : rng.range(0.9, 1.05);
          inst.put('tray', p.x, p.y, p.z, { x: s, y: s, z: s }, 0x9a6a40);
          inst.put('cage', p.x, p.y, p.z, { x: s, y: s, z: s }, P([0xffe0a0, 0xf0c880, 0xffd890]), [0, rng.range(0, 3), 0]);
          if (rng.chance(0.85)) owls.push({ x: p.x, y: p.y + 0.03 * s, z: p.z, yaw: rLeft.phi + rng.range(-0.3, 0.3), species: P(['little', 'scops', 'barn', 'tawny', 'grey'] as OwlSpecies[]), scale: 0.78 * s, look: rng.range(-0.5, 0.5), sleepy: rng.chance(0.25) });
          u += 0.48;
        }
      }
    });
    blockers.push({ x0: -XW, x1: -XW + d + 0.06, z0: ZP - u1 - 0.05, z1: ZP });
  }

  // ---- Right wall: perch ladder with owls, and the notice board ----------------------------------
  {
    const pb = new GeometryBucket();
    const u0 = rRight.len - 4.1, u1 = rRight.len - 0.35, L = u1 - u0;
    const ys = [FL + 1.25, FL + 1.85, FL + 2.45];
    for (const y of ys) {
      pb.add(darkOak, new THREE.CylinderGeometry(0.03, 0.03, L, 10).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(u0 + L / 2, y, 0.26));
      for (const u of [u0 + 0.1, u0 + L / 2, u1 - 0.1]) {
        pb.box(beamOak, 0.05, 0.05, 0.27, 0.008, { x: u, y: y - 0.04, z: 0.13 });
        pb.box(beamOak, 0.04, 0.24, 0.04, 0.006, { x: u, y: y - 0.16, z: 0.03 }, new THREE.Euler(0.6, 0, 0));
      }
    }
    // droppings tray on the floor beneath
    pb.box(darkOak, L, 0.05, 0.5, 0.01, { x: u0 + L / 2, y: FL + 0.025, z: 0.28 });
    pb.box(M.get('plaster'), L - 0.06, 0.01, 0.44, 0.002, { x: u0 + L / 2, y: FL + 0.05, z: 0.28 });
    const g = pb.build('perch-ladder');
    g.applyMatrix4(rRight.m);
    staticG.add(g);
    ys.forEach((y, k) => {
      const n = 4 - (k === 2 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const u = u0 + 0.35 + (i + rng.range(-0.15, 0.15)) * ((L - 0.7) / Math.max(1, n - 1));
        const p = at(rRight, u, y + 0.03, 0.26);
        owls.push({ x: p.x, y: p.y, z: p.z, yaw: rRight.phi + rng.range(-0.25, 0.25), species: P(['tawny', 'barn', 'brown', 'grey', 'eagle', 'little'] as OwlSpecies[]), scale: rng.range(0.82, 0.95), look: rng.range(-0.8, 0.8), sleepy: rng.chance(0.2) });
      }
      // droppings below each perch row on the tray
      for (let i = 0; i < 10; i++) { const p = at(rRight, u0 + rng.range(0.1, L - 0.1), FL + 0.056, rng.range(0.12, 0.45)); inst.put('dropping', p.x, p.y, p.z, { x: rng.range(0.008, 0.018), y: 0.004, z: rng.range(0.008, 0.016) }); }
    });
    blockers.push({ x0: XW - 0.55, x1: XW, z0: ZB + u0 - 0.05, z1: ZB + u1 + 0.05 });
    // notice board above the perches
    const poster = (r: Run, u: number, y: number, w: number, h: number, mat: THREE.Material, tilt = 0) => {
      const fb = new GeometryBucket();
      fb.box(beamOak, w + 0.08, h + 0.08, 0.03, 0.01, { x: 0, y: 0, z: 0.015 });
      const fg = fb.build('poster-frame');
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      face.position.z = 0.032;
      fg.add(face);
      fg.applyMatrix4(new THREE.Matrix4().makeRotationZ(tilt).setPosition(u, y, 0.03).premultiply(r.m));
      staticG.add(fg);
    };
    poster(rRight, u0 + 0.9, FL + 3.15, 1.1, 0.62, signMat('rates', ['OWL POST RATES', 'Local 1 Knut · Abroad 1 Sickle', 'Parcels by the pound'], { ground: '#f3e4c0', ink: '#3a2410', accent: '#7a4a1a', italicLast: true }), 0.02);
    poster(rRight, u0 + 2.45, FL + 3.12, 0.72, 0.54, signMat('care', ['Please do not', 'tap the cages', 'they tap back'], { w: 360, h: 270, ground: '#2f5a3a', ink: '#ffe6b0', accent: '#d8a84a', italicLast: true }), -0.03);
    poster(runs[runs.length - 1], 1.2, FL + 2.75, 1.4, 0.6, signMat('species', ['Tawny · Barn · Snowy', 'Screech · Eagle · Scops', 'Hand-reared · Post-trained'], { ground: '#3a2410', ink: '#ffd890', accent: '#d8a84a' }));
    poster(runs[runs.length - 3] ?? runs[4], 0.95, FL + 1.85, 0.6, 0.75, signMat('mind', ['MIND', 'YOUR', 'HAT'], { w: 256, h: 320, ground: '#f3e4c0', ink: '#5a1a10', accent: '#5a1a10' }));
  }

  // ---- Counter (back right) with ledger, bell, mouse-treat jars ------------------------------------
  const cz0 = ZB + 1.15, cz1 = ZB + 0.55, cx0 = -0.55, cx1 = XW - 0.02, CH = 1.0;
  const counterTop = FL + CH;
  {
    const cb = new GeometryBucket();
    cb.box(darkOak, cx1 - cx0, CH - 0.07, cz0 - cz1, 0.02, { x: (cx0 + cx1) / 2, y: FL + (CH - 0.07) / 2, z: (cz0 + cz1) / 2 });
    cb.box(oak, cx1 - cx0 + 0.1, 0.07, cz0 - cz1 + 0.12, 0.02, { x: (cx0 + cx1) / 2 - 0.05, y: FL + CH - 0.035, z: (cz0 + cz1) / 2 + 0.04 });
    for (let x = cx0 + 0.12; x < cx1 - 0.4; x += 0.6) {
      cb.box(green, 0.48, 0.62, 0.025, 0.01, { x: x + 0.24, y: FL + 0.5, z: cz0 + 0.012 });
      cb.box(beamOak, 0.4, 0.52, 0.02, 0.008, { x: x + 0.24, y: FL + 0.5, z: cz0 + 0.03 });
      cb.add(brass, new THREE.SphereGeometry(0.02, 8, 6), new THREE.Matrix4().makeTranslation(x + 0.24, FL + 0.5, cz0 + 0.045));
    }
    cb.box(darkOak, cx1 - cx0, 0.1, 0.05, 0.01, { x: (cx0 + cx1) / 2, y: FL + 0.05, z: cz0 - 0.02 });
    // back shelves behind the counter with treats & tins
    const sb = rBack;
    const u0 = XW + cx0 - 0.1, u1 = XW * 2 - 0.05;
    for (const [k, y] of [FL + 1.2, FL + 1.65, FL + 2.1, FL + 2.55].entries()) {
      cb.add(darkOak, new THREE.BoxGeometry(u1 - u0, 0.035, 0.32), new THREE.Matrix4().makeTranslation((u0 + u1) / 2, y, 0.16).premultiply(sb.m));
      let u = u0 + 0.06;
      while (u < u1 - 0.12) {
        const r = rng.next();
        if (r < 0.45) {
          const s = rng.range(0.11, 0.15), p = at(sb, u + s * 0.55, y + 0.018, 0.15);
          inst.put('jar', p.x, p.y, p.z, { x: s, y: s * 1.7, z: s }, P([0xe8a448, 0xc85a3a, 0x9ab85a, 0xe8c878, 0xb07848]));
          inst.put('lid', p.x, p.y + s * 1.7 + 0.008, p.z, { x: s * 0.82, y: 0.02, z: s * 0.82 }, 0xffd890);
          for (let j = 0; j < 4; j++) inst.put('pellet', p.x + rng.range(-0.3, 0.3) * s, p.y + 0.03 + j * 0.03, p.z + rng.range(-0.3, 0.3) * s, { x: 0.022, y: 0.016, z: 0.022 }, P([0x6a4a2a, 0x8a6a4a, 0x5a3a20]));
          u += s * 1.2;
        } else if (r < 0.75) {
          const s = rng.range(0.08, 0.11), n = rng.int(2, 3);
          for (let j = 0; j < n; j++) { const p = at(sb, u + s * 0.55 + j * s * 1.05, y + 0.018 + s * 0.7, 0.16); inst.put('tin', p.x, p.y, p.z, { x: s, y: s * 1.4, z: s }, P([0x2f6a4a, 0xb8402a, 0xd8a84a, 0x3a4a8a])); }
          u += n * s * 1.05 + 0.03;
        } else {
          const w = rng.range(0.16, 0.24), h = rng.range(0.14, 0.3), p = at(sb, u + w / 2, y + 0.018 + h / 2, 0.15);
          inst.put('box', p.x, p.y, p.z, { x: w, y: h, z: 0.16 }, P([0xd8b878, 0x9a6a40, 0xc8a060, 0x6a8a5a]), [0, sb.phi + rng.range(-0.1, 0.1), 0]);
          u += w + 0.02;
        }
        void k;
      }
    }
    staticG.add(cb.build('counter'));
    blockers.push({ x0: cx0 - 0.08, x1: XW, z0: ZB, z1: cz0 + 0.1 });
    // brass scales and an open ledger on the counter
    const scb = new GeometryBucket();
    scb.add(brass, lathe([[0, 0], [0.09, 0], [0.09, 0.02], [0.02, 0.03], [0.015, 0.3], [0, 0.3]], 16), new THREE.Matrix4().makeTranslation(1.25, counterTop, cz1 + 0.3));
    scb.add(brass, new THREE.CylinderGeometry(0.006, 0.006, 0.4, 6).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(1.25, counterTop + 0.3, cz1 + 0.3));
    for (const sx of [-1, 1]) {
      scb.add(brass, lathe([[0, 0], [0.08, 0.012], [0.09, 0.03], [0.085, 0.032], [0.075, 0.016], [0, 0.008]], 16), new THREE.Matrix4().makeTranslation(1.25 + sx * 0.2, counterTop + 0.16, cz1 + 0.3));
      for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; scb.add(brass, new THREE.CylinderGeometry(0.002, 0.002, 0.15, 3), new THREE.Matrix4().makeTranslation(1.25 + sx * 0.2 + Math.cos(a) * 0.04, counterTop + 0.235, cz1 + 0.3 + Math.sin(a) * 0.04)); }
    }
    for (let k = 0; k < 6; k++) inst.put('pellet', 1.05 + rng.range(-0.04, 0.04), counterTop + 0.2, cz1 + 0.3 + rng.range(-0.04, 0.04), { x: 0.02, y: 0.015, z: 0.02 }, 0x6a4a2a);
    staticG.add(scb.build('scales'));
  }

  // ---- Owl roost tree (centre-left) ----------------------------------------------------------------
  const TX = -0.7, TZ = ZB + 2.55;
  {
    const tb = new GeometryBucket();
    const bark = warmLift(M.tinted('oak', 0xc09a72, 'eey-bark'), 0.25);
    tb.add(darkOak, lathe([[0, 0], [0.42, 0], [0.45, 0.04], [0.4, 0.34], [0.43, 0.38], [0, 0.38]], 24), new THREE.Matrix4().makeTranslation(TX, FL, TZ));
    for (const y of [0.08, 0.3]) tb.add(iron, new THREE.TorusGeometry(0.425, 0.012, 6, 32).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(TX, FL + y, TZ));
    const trunk = new THREE.CatmullRomCurve3([V3(TX, FL + 0.3, TZ), V3(TX + 0.05, FL + 1.0, TZ + 0.04), V3(TX - 0.04, FL + 1.7, TZ - 0.03), V3(TX + 0.06, FL + 2.45, TZ)]);
    tb.add(bark, new THREE.TubeGeometry(trunk, 24, 0.075, 10, false));
    tb.add(bark, new THREE.SphereGeometry(0.075, 10, 8), new THREE.Matrix4().makeTranslation(TX + 0.06, FL + 2.45, TZ));
    const branches: [number, number, number, number][] = [[1.0, 0.75, 0.2, 0.0], [1.45, 0.7, 2.3, 0.15], [1.85, 0.62, 4.1, 0.1], [2.25, 0.5, 1.2, 0.05], [0.7, 0.55, 3.3, 0.0]];
    for (const [y, len, ang, rise] of branches) {
      const p0 = trunk.getPoint((y - 0.3) / 2.15);
      const dir = V3(Math.cos(ang), 0, Math.sin(ang));
      const mid = p0.clone().addScaledVector(dir, len * 0.5).add(V3(0, rise + 0.06, 0));
      const end = p0.clone().addScaledVector(dir, len).add(V3(0, rise, 0));
      tb.add(bark, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([p0, mid, end]), 12, 0.035, 8, false));
      tb.add(bark, new THREE.SphereGeometry(0.035, 8, 6), new THREE.Matrix4().makeTranslation(end.x, end.y, end.z));
      const perch = p0.clone().addScaledVector(dir, len * 0.72).add(V3(0, rise * 0.8 + 0.06 + 0.03, 0));
      const yawOut = Math.atan2(dir.x, dir.z);
      owls.push({ x: perch.x, y: perch.y, z: perch.z, yaw: yawOut + rng.range(-0.6, 0.6), species: P(['tawny', 'barn', 'brown', 'eagle', 'grey'] as OwlSpecies[]), scale: rng.range(0.85, 0.95), look: rng.range(-0.5, 0.5) });
    }
    owls.push({ x: TX + 0.06, y: FL + 2.47 + 0.03, z: TZ, yaw: 0.6, species: 'eagle', scale: 1.0, look: 0.2 });
    // straw nest in the crook
    for (let i = 0; i < 26; i++) { const a = rng.range(0, 6.28), r = rng.range(0.06, 0.13); inst.put('straw', TX + Math.cos(a) * r, FL + 1.02 + rng.range(-0.02, 0.03), TZ + Math.sin(a) * r, { x: rng.range(0.1, 0.18), y: 1, z: 1 }, 0xe8c070, [rng.range(-0.3, 0.3), rng.range(0, 6), rng.range(-0.3, 0.3)]); }
    staticG.add(tb.build('roost-tree'));
    circles.push({ x: TX, z: TZ, r: 0.72 });
  }

  // ---- Sacks of owl treats (back-left corner) --------------------------------------------------------
  const sackGeo = (() => {
    const g = lathe([[0, 0], [0.2, 0], [0.25, 0.05], [0.27, 0.2], [0.26, 0.4], [0.22, 0.52], [0.16, 0.56], [0.12, 0.6], [0.14, 0.64], [0, 0.64]], 18);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 1 + 0.06 * Math.sin(Math.atan2(z, x) * 3 + y * 9) + 0.04 * Math.sin(y * 23); p.setXYZ(i, x * k, y, z * k * 0.82); }
    g.computeVertexNormals();
    return g;
  })();
  const openSackGeo = (() => {
    const g = lathe([[0, 0], [0.2, 0], [0.25, 0.05], [0.27, 0.2], [0.26, 0.4], [0.27, 0.48], [0.3, 0.5], [0.28, 0.51], [0.24, 0.47], [0, 0.47]], 18);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 1 + 0.05 * Math.sin(Math.atan2(z, x) * 4 + y * 7); p.setXYZ(i, x * k, y, z * k * 0.86); }
    g.computeVertexNormals();
    return g;
  })();
  const sackLabels = [['Owl Nuts', 'extra crunchy'], ['Dried Mice', 'by the dozen'], ['Beetle Bites', 'for fussy beaks'], ['Moth Mix', 'night-time treat']];
  const sackMats = sackLabels.map(([a, s], i) => M.memo(`eey-sack-${i}`, () => new THREE.MeshStandardMaterial({ map: burlapTexture(a, s, P(['#5a1a10', '#1a3a20', '#20305a']), `sack-${i}`), roughness: 0.95, emissive: 0x3a2008, emissiveIntensity: 0.2 })));
  const SX = -XW + 0.45, SZ = ZB + 0.55;
  {
    const place: [number, number, number, number, number][] = [[SX, SZ, 0.3, 0, 1], [SX + 0.62, SZ - 0.02, -0.2, 1, 1], [SX + 0.05, SZ + 0.55, 0.9, 2, 0.95], [SX + 0.3, SZ + 0.2, 0.4, 3, 0.9]];
    place.forEach(([x, z, yaw, li, s], i) => {
      const m = new THREE.Mesh(sackGeo, sackMats[li]);
      m.position.set(x, FL + (i === 3 ? 0.55 : 0), z);
      m.rotation.set(i === 3 ? -0.25 : 0, yaw, i === 3 ? 0.2 : 0);
      m.scale.setScalar(s);
      staticG.add(m);
    });
    blockers.push({ x0: -XW, x1: SX + 0.95, z0: ZB, z1: SZ + 0.85 });
  }
  // The open sack is the interactive one
  const OSX = SX + 0.95, OSZ = SZ + 0.75;
  {
    const g = new THREE.Group();
    g.name = 'treat-sack';
    group.add(g);
    g.position.set(OSX, FL, OSZ);
    g.rotation.y = -0.5;
    const sk = new THREE.Mesh(openSackGeo, sackMats[0]);
    g.add(sk);
    const heap = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.35, 0.86), flat(0x7a5232, 0.85));
    heap.position.y = 0.45;
    g.add(heap);
    for (let i = 0; i < 26; i++) { const a = rng.range(0, 6.28), r = rng.range(0, 0.2); inst.put('pellet', OSX + Math.cos(a) * r * 0.9, FL + 0.47 + (0.2 - r) * 0.3, OSZ + Math.sin(a) * r * 0.8, { x: 0.022, y: 0.016, z: 0.022 }, P([0x6a4a2a, 0x8a6a4a, 0x5a3a20, 0x4a2a14])); }
    // a scoop
    const scoop = new THREE.Mesh(lathe([[0, 0], [0.05, 0], [0.06, 0.07], [0.055, 0.07], [0.045, 0.006], [0, 0.006]], 14), brass);
    scoop.position.set(0.1, 0.5, 0.05); scoop.rotation.set(0.9, 0, 0.4);
    g.add(scoop);
    circles.push({ x: OSX, z: OSZ, r: 0.34 });
    // treats in flight
    const NT = 10;
    const treats = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.018, 0), flat(0x6a4a2a, 0.8), NT);
    treats.name = 'flying-treats';
    treats.count = 0;
    group.add(treats);
    const flights: { a: THREE.Vector3; b: THREE.Vector3; t0: number; owl: number }[] = [];
    const m4 = new THREE.Matrix4();
    tickers.push(() => {
      let n = 0;
      for (const f of flights) {
        const k = (now - f.t0) / 0.75;
        if (k < 0 || k > 1) continue;
        const p = f.a.clone().lerp(f.b, k);
        p.y += Math.sin(k * Math.PI) * 0.9;
        treats.setMatrixAt(n++, m4.makeTranslation(p.x, p.y, p.z));
      }
      treats.count = n;
      treats.instanceMatrix.needsUpdate = true;
    });
    treats.frustumCulled = false;
    interactables.push({
      object: g, activate(fx) {
        const from = V3(OSX, FL + 0.55, OSZ);
        flock?.lookAt(from, 1.2);
        fx.sound('puff', toWorld(from));
        flights.length = 0;
        const picks = new Set<number>();
        while (picks.size < 5) picks.add(rng.int(0, owls.length - 1));
        [...picks].forEach((i, k) => {
          flights.push({ a: from.clone(), b: flock!.headOf(i), t0: now + 0.25 + k * 0.12, owl: i });
          setTimeout(() => { flock!.flap(i, 1); fx.sound(k % 2 ? 'hoot' : 'pop', toWorld(flock!.headOf(i))); }, (1.0 + k * 0.12) * 1000);
        });
        fx.toast('A handful of Owl Nuts — snapped up mid-air!', 'rgba(217,165,96,0.85)');
      },
    });
  }

  // ---- Floor dressing: straw, feathers, droppings (around perches) -----------------------------------
  {
    const floorFeather = (x: number, z: number) => inst.put('feather', x, FL + 0.003, z, { x: rng.range(0.8, 1.3), y: 1, z: rng.range(0.8, 1.3) }, P([0xf2ead8, 0xc89a5a, 0x9a6a40, 0xe8dcc4, 0xb08458]), [0, rng.range(0, 6.28), 0]);
    for (let i = 0; i < 60; i++) {
      const near = rng.chance(0.5);
      const x = near ? TX + rng.range(-0.9, 0.9) : rng.range(-XW + 0.6, XW - 0.6);
      const z = near ? TZ + rng.range(-0.9, 0.9) : rng.range(ZB + 1.3, ZP - 0.2);
      floorFeather(x, z);
    }
    for (let i = 0; i < 120; i++) {
      const x = rng.range(-XW + 0.55, XW - 0.6), z = rng.range(ZB + 1.25, ZP - 0.1);
      inst.put('straw', x, FL + 0.004, z, { x: rng.range(0.06, 0.16), y: 1, z: 1 }, P([0xe8c070, 0xd8b060, 0xc8a050]), [0, rng.range(0, 6.28), 0]);
    }
    for (let i = 0; i < 30; i++) {
      const a = rng.range(0, 6.28), r = rng.range(0.5, 1.0);
      inst.put('dropping', TX + Math.cos(a) * r, FL + 0.001, TZ + Math.sin(a) * r, { x: rng.range(0.01, 0.022), y: 0.004, z: rng.range(0.01, 0.02) });
    }
    for (const rx of rails) for (let i = 0; i < 14; i++) inst.put('dropping', rx + rng.range(-0.15, 0.15), FL + 0.001, rng.range(beamZs[beamZs.length - 1], beamZs[0] - 0.3), { x: rng.range(0.008, 0.02), y: 0.004, z: rng.range(0.008, 0.02) });
  }

  // ---- Hanging cages from the beams (swing when cast at) ---------------------------------------------
  const cageSwing: { g: THREE.Group; amp: number; ph: number; kick: number }[] = [];
  const cageRiders: { g: THREE.Group; body: THREE.Group; owl: number; yaw: number }[] = [];
  const riderM = new THREE.Matrix4(), riderL = new THREE.Matrix4();
  {
    const spots: [number, number, OwlSpecies | null][] = [[0.15, beamZs[1], 'barn'], [-0.1, beamZs[4], 'little'], [0.75, beamZs[2], 'scops'], [-0.65, beamZs[1], null]];
    const cageG = domeCageGeometry(0.2, 0.42, 14), trayG = cageTrayGeometry(0.2);
    const cageMat = M.tinted('brass', 0xfff0d0, 'eey-cage-brass');
    for (const [x, z, sp] of spots) {
      const g = new THREE.Group();
      g.name = 'hanging-cage';
      g.position.set(x, BEAM_Y - 0.11, z);
      group.add(g);
      const hang = 0.62;
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, hang, 5).translate(0, -hang / 2, 0), iron);
      g.add(chain);
      const body = new THREE.Group();
      body.position.y = -hang - 0.42 - 0.2 * 0.75 - 0.05;
      g.add(body);
      body.add(new THREE.Mesh(cageG, cageMat), new THREE.Mesh(trayG, M.display('oak', 0.45)));
      const prox = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.75, 8).translate(0, 0.33, 0), new THREE.MeshBasicMaterial({ visible: false }));
      body.add(prox);
      let owlIdx = -1;
      if (sp) { owlIdx = owls.length; owls.push({ x: 0, y: 0, z: 0, yaw: 0, species: sp, scale: 0.78, look: rng.range(-0.5, 0.5) }); }
      cageRiders.push({ g, body, owl: owlIdx, yaw: rng.range(0, 6) });
      const st = { g, amp: 0.015, ph: rng.range(0, 6), kick: 0 };
      cageSwing.push(st);
      interactables.push({ object: body, activate(fx) { st.kick = 1; fx.sound('creak', toWorld(g.position)); const ri = cageRiders.find((c) => c.body === body); if (ri && ri.owl >= 0) flock.flap(ri.owl, 2); } });
    }
    tickers.push((dt, t) => {
      for (const c of cageSwing) {
        c.kick = Math.max(0, c.kick - dt * 0.25);
        const a = c.amp + 0.32 * c.kick * c.kick;
        c.g.rotation.z = a * Math.sin(t * 2.4 + c.ph);
        c.g.rotation.x = a * 0.5 * Math.sin(t * 1.9 + c.ph * 2);
      }
      for (const r of cageRiders) {
        if (r.owl < 0) continue;
        r.g.updateMatrix(); r.body.updateMatrix();
        riderM.copy(r.g.matrix).multiply(r.body.matrix).multiply(riderL.makeRotationY(r.yaw).setPosition(0, 0.035, 0));
        flock.setBase(r.owl, riderM);
      }
    });
  }

  // ---- Lanterns (warm pooled light) --------------------------------------------------------------------
  let lampLevel = 1;
  {
    const lanternAt = [V3(0.35, CY - 0.95, (beamZs[2] + beamZs[3]) / 2), V3(0.6, CY - 0.95, (beamZs[3] + beamZs[4]) / 2), V3(DX, CY - 0.6, (ZP + ZF) / 2)];
    lanternAt.forEach((p, i) => {
      const g = new THREE.Group();
      g.name = `lantern-${i}`;
      g.position.copy(p);
      group.add(g);
      const lb = new GeometryBucket();
      lb.add(iron, new THREE.CylinderGeometry(0.004, 0.004, CY - p.y - 0.12, 4).translate(0, (CY - p.y - 0.12) / 2 + 0.2, 0));
      lb.add(brass, lathe([[0, 0], [0.11, 0], [0.11, 0.025], [0.06, 0.035], [0, 0.035]], 16));
      lb.add(brass, lathe([[0, 0], [0.12, 0], [0.04, 0.09], [0.025, 0.12], [0, 0.12]], 16), new THREE.Matrix4().makeTranslation(0, 0.25, 0));
      lb.add(brass, new THREE.TorusGeometry(0.025, 0.006, 6, 12), new THREE.Matrix4().makeTranslation(0, 0.39, 0));
      for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.4; lb.add(brass, new THREE.CylinderGeometry(0.006, 0.006, 0.22, 4), new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.1, 0.14, Math.sin(a) * 0.1)); }
      g.add(lb.build('lantern'));
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.22, 16, 1, true).translate(0, 0.14, 0), glassMat);
      g.add(glass);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8).scale(1, 1.7, 1).translate(0, 0.1, 0), lampGlow);
      g.add(flame);
      // warm halo filling the glass chimney so the lantern reads lit from any angle
      const halo = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10).scale(1, 1.3, 1).translate(0, 0.13, 0), haloMat);
      halo.renderOrder = 2;
      g.add(halo);
      tickers.push((_dt, t) => { flame.scale.set(1, 0.9 + 0.12 * Math.sin(t * 13 + i * 2) * Math.sin(t * 7.3 + i), 1); });
      const flick = (t: number) => (0.92 + 0.08 * Math.sin(t * 11 + i) * Math.sin(t * 4.3 + i * 2)) * lampLevel;
      lights.push({ position: p.clone().add(V3(0, 0.1, 0)), color: C(0xffb468), distance: i === 2 ? 4 : 6.5, decay: 1.5, intensity: () => (i === 2 ? 2.2 : 4.2) * flick(now) });
      if (i === 0) interactables.push({
        object: g, activate(fx) {
          lampLevel = lampLevel > 1.2 ? 0.55 : lampLevel < 0.8 ? 1 : 1.6;
          fx.sound('puff', toWorld(p));
          fx.sparkle(toWorld(p.clone().add(V3(0, 0.12, 0))), [C(0xffc070), C(0xffe0a0)], 30, 1.2);
          fx.toast(lampLevel > 1.2 ? 'The lanterns flare up golden.' : lampLevel < 0.8 ? 'Lanterns trimmed low — the owls approve.' : 'Lanterns back to a cosy glow.', 'rgba(255,190,110,0.8)');
          flock?.lookAt(p, 1.5);
        },
      });
    });
    // a warm fill from the counter
    lights.push({ position: V3(1.0, counterTop + 0.9, cz0 + 0.4), color: C(0xffc890), distance: 5, decay: 1.6, intensity: () => 2.4 * lampLevel });
    lights.push({ position: V3(-1.6, FL + 2.2, ZP - 1.6), color: C(0xffa860), distance: 5, decay: 1.6, intensity: () => 2.2 * lampLevel });
  }

  // ---- Interactive pieces ----------------------------------------------------------------------------
  const dyn = (name: string) => { const g = new THREE.Group(); g.name = name; group.add(g); return g; };
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m;
  };
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  const bake = (g: THREE.Object3D, keep: THREE.Object3D[] = []) => { for (const k of keep) k.userData.keep = true; mergeStatic(g, `${g.name}-baked`); };

  // Counter bell
  {
    const g = dyn('bell');
    g.position.set(0.05, counterTop, cz1 + 0.42);
    mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.025, 20), darkOak, g, 0, 0.012, 0);
    const dome = mesh(new THREE.SphereGeometry(0.055, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), brass, g, 0, 0.025, 0);
    mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.03, 8), brass, dome, 0, 0.065, 0);
    mesh(new THREE.SphereGeometry(0.014, 10, 8), brass, dome, 0, 0.082, 0);
    mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.18, 8).translate(0, 0.07, 0), proxyMat, g);
    bake(g, [dome]);
    let t0 = -10;
    tickers.push(() => { const k = now - t0; dome.position.y = 0.025 - (k > 0 && k < 0.12 ? 0.012 * Math.sin((k / 0.12) * Math.PI) : 0); dome.rotation.z = k > 0 && k < 1 ? 0.06 * Math.sin(k * 40) * Math.exp(-k * 5) : 0; });
    interactables.push({ object: g, activate(fx) { t0 = now; const p = V3(0.05, counterTop + 0.1, cz1 + 0.42); fx.sound('ding', toWorld(p)); flock?.lookAt(p, 2.2); fx.toast('Ding! Forty heads swivel towards the counter.', 'rgba(255,220,150,0.8)'); } });
  }

  // Ledger (open book with turning page)
  {
    const g = dyn('ledger');
    g.position.set(0.75, counterTop, cz1 + 0.4);
    g.rotation.y = -0.15;
    const pageTex = (() => {
      const c = document.createElement('canvas'); c.width = 256; c.height = 320;
      const x = c.getContext('2d')!;
      x.fillStyle = '#f2e6c8'; x.fillRect(0, 0, 256, 320);
      x.strokeStyle = 'rgba(120,80,40,0.25)';
      for (let y = 40; y < 310; y += 18) { x.beginPath(); x.moveTo(16, y); x.lineTo(240, y); x.stroke(); }
      x.fillStyle = '#3a2410'; x.font = 'italic 15px Georgia, serif';
      const lines = ['Tawny, 2 Galleons', 'Barn owl (sulks)', 'Snowy — NOT for sale', 'Mice, 3 doz.', 'Owl Nuts, 4 sacks', 'Scops, 15 Sickles', 'Cage polish', 'Owl returned: too', '  opinionated'];
      lines.forEach((l, i) => x.fillText(l, 22, 36 + i * 18 * 1.5));
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    const pageMat = new THREE.MeshStandardMaterial({ map: pageTex, roughness: 0.9, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: pageTex, emissiveIntensity: 0.12 });
    mesh(new THREE.BoxGeometry(0.46, 0.025, 0.32), M.get('leather'), g, 0, 0.0125, 0);
    for (const sx of [-1, 1]) mesh(new THREE.BoxGeometry(0.21, 0.018, 0.29), M.get('paint-cream'), g, sx * 0.11, 0.034, 0);
    for (const sx of [-1, 1]) { const pg = mesh(new THREE.PlaneGeometry(0.2, 0.28).rotateX(-Math.PI / 2), pageMat, g, sx * 0.11, 0.0435, 0); void pg; }
    const turner = new THREE.Group(); turner.position.set(0, 0.045, 0); g.add(turner);
    const leaf = mesh(new THREE.PlaneGeometry(0.2, 0.28).rotateX(-Math.PI / 2).translate(0.1, 0, 0), pageMat, turner);
    leaf.visible = false;
    // quill & inkpot
    mesh(lathe([[0, 0], [0.035, 0], [0.04, 0.045], [0.02, 0.06], [0, 0.06]]), flat(0x101018, 0.3), g, 0.3, 0, -0.08);
    const quill = mesh(new THREE.ConeGeometry(0.018, 0.28, 6).scale(1, 1, 0.3).translate(0, 0.14, 0), flat(0xf2ead8, 0.7), g, 0.3, 0.04, -0.08);
    quill.rotation.set(0.35, 0, -0.3);
    mesh(new THREE.BoxGeometry(0.55, 0.2, 0.4).translate(0, 0.08, 0), proxyMat, g);
    bake(g, [turner]);
    let t0 = -10, entry = 0;
    const notes = [
      'Ledger: “One tawny, answers to Biscuit, delivers mostly to the right address.”',
      'Ledger: “Barn owl returned — refuses to carry anything heavier than a compliment.”',
      'Ledger: “Snowy owl: NOT for sale. She chose the shop, not the other way round.”',
      'Ledger: “Scops owl exchanged for a larger scops owl. Customer satisfied.”',
    ];
    tickers.push(() => {
      const k = (now - t0) / 0.7;
      leaf.visible = k >= 0 && k <= 1;
      turner.rotation.z = Math.PI * Math.min(1, Math.max(0, k));
      turner.position.y = 0.045 + Math.sin(Math.min(1, Math.max(0, k)) * Math.PI) * 0.02;
    });
    interactables.push({ object: g, activate(fx) { t0 = now; fx.sound('swish', toWorld(V3(0.75, counterTop + 0.1, cz1 + 0.4))); fx.toast(notes[entry++ % notes.length], 'rgba(242,230,200,0.8)'); } });
  }

  // Jar of mouse treats (the lid hops)
  {
    const g = dyn('mouse-jar');
    g.position.set(1.7, counterTop, cz1 + 0.35);
    const jar = mesh(lathe([[0, 0], [0.085, 0], [0.1, 0.02], [0.1, 0.22], [0.08, 0.25], [0.08, 0.27], [0, 0.27]], 20), glassMat, g);
    void jar;
    for (let i = 0; i < 9; i++) {
      const m = mesh(new THREE.CapsuleGeometry(0.018, 0.04, 4, 8).rotateZ(Math.PI / 2), flat(0x9a8a80, 0.8), g, rng.range(-0.05, 0.05), 0.03 + (i % 3) * 0.04 + rng.range(0, 0.02), rng.range(-0.05, 0.05));
      m.rotation.y = rng.range(0, 6);
      if (i % 3 === 0) mesh(new THREE.CylinderGeometry(0.002, 0.001, 0.06, 3).rotateZ(Math.PI / 2 - 0.3), flat(0xd89a8a, 0.6), m, -0.05, 0.005, 0); // tails
    }
    const lid = new THREE.Group(); lid.position.y = 0.27; g.add(lid);
    mesh(new THREE.CylinderGeometry(0.092, 0.092, 0.025, 20), brass, lid, 0, 0.012, 0);
    mesh(new THREE.SphereGeometry(0.02, 10, 8), brass, lid, 0, 0.035, 0);
    const label = mesh(new THREE.PlaneGeometry(0.15, 0.08), signMat('mice', ['SUGAR MICE', 'for owls only'], { w: 256, h: 136, ground: '#f3e4c0', ink: '#5a1a10', accent: '#5a1a10', italicLast: true }), g, 0, 0.13, 0.1015);
    void label;
    mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.36, 8).translate(0, 0.17, 0), proxyMat, g);
    bake(g, [lid]);
    let t0 = -10;
    tickers.push(() => {
      const k = now - t0;
      const hop = k > 0 && k < 1.6 ? Math.abs(Math.sin(k * 14)) * Math.exp(-k * 2.2) : 0;
      lid.position.y = 0.27 + 0.06 * hop;
      lid.rotation.z = 0.25 * hop * Math.sin(k * 9);
    });
    // second jar & a tray of biscuits beside it (static)
    const jb = new GeometryBucket();
    jb.add(glassMat, lathe([[0, 0], [0.07, 0], [0.08, 0.02], [0.08, 0.18], [0.06, 0.2], [0.06, 0.22], [0, 0.22]], 18), new THREE.Matrix4().makeTranslation(1.98, counterTop, cz1 + 0.25));
    jb.add(brass, new THREE.CylinderGeometry(0.068, 0.068, 0.02, 18), new THREE.Matrix4().makeTranslation(1.98, counterTop + 0.23, cz1 + 0.25));
    staticG.add(jb.build('jar2'));
    for (let i = 0; i < 10; i++) inst.put('pellet', 1.98 + rng.range(-0.05, 0.05), counterTop + 0.03 + i * 0.015, cz1 + 0.25 + rng.range(-0.05, 0.05), { x: 0.024, y: 0.018, z: 0.024 }, P([0xc89a5a, 0x8a5a32]));
    interactables.push({ object: g, activate(fx) { t0 = now; fx.sound('squeak', toWorld(V3(1.7, counterTop + 0.3, cz1 + 0.35))); fx.toast('The lid hops. Something inside squeaks indignantly.', 'rgba(243,228,192,0.8)'); } });
  }

  // ---- The snowy owl on her T-perch by the entrance (follows you) -------------------------------------------
  const SNX = DX - 1.55, SNZ = ZP - 0.95;
  let snowyIndex = -1;
  {
    const pb = new GeometryBucket();
    pb.add(brass, lathe([[0, 0], [0.22, 0], [0.23, 0.03], [0.08, 0.07], [0.035, 0.12], [0.03, 1.3], [0.045, 1.34], [0, 1.34]], 20), new THREE.Matrix4().makeTranslation(SNX, FL, SNZ));
    pb.add(darkOak, new THREE.CylinderGeometry(0.03, 0.03, 0.6, 12).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(SNX, FL + 1.37, SNZ));
    for (const sx of [-1, 1]) pb.add(brass, new THREE.SphereGeometry(0.035, 10, 8), new THREE.Matrix4().makeTranslation(SNX + sx * 0.3, FL + 1.37, SNZ));
    // a little brass dish of water and a name plaque
    pb.add(brass, lathe([[0, 0], [0.07, 0], [0.08, 0.03], [0.075, 0.03], [0.065, 0.006], [0, 0.006]]), new THREE.Matrix4().makeTranslation(SNX + 0.22, FL + 1.35, SNZ));
    staticG.add(pb.build('snowy-perch'));
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.09), signMat('snowy', ['NOT FOR SALE'], { w: 300, h: 104, ground: '#6a1a10', ink: '#ffe6b0', accent: '#d8a84a' }));
    plaque.position.set(SNX, FL + 0.9, SNZ + 0.035);
    staticG.add(plaque);
    snowyIndex = owls.length;
    owls.push({ x: SNX, y: FL + 1.4, z: SNZ, yaw: 0.35, species: 'snowy', scale: 1.0, look: 0 });
    circles.push({ x: SNX, z: SNZ, r: 0.3 });
  }

  // Two owls on the counter: one on a little perch by the bell, one sleeping on the scales' end
  {
    const pb = new GeometryBucket();
    pb.add(darkOak, lathe([[0, 0], [0.1, 0], [0.1, 0.03], [0.02, 0.04], [0.02, 0.32], [0, 0.32]], 14), new THREE.Matrix4().makeTranslation(-0.35, counterTop, cz1 + 0.35));
    pb.add(darkOak, new THREE.CylinderGeometry(0.018, 0.018, 0.3, 8).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(-0.35, counterTop + 0.33, cz1 + 0.35));
    staticG.add(pb.build('counter-perch'));
    owls.push({ x: -0.35, y: counterTop + 0.345, z: cz1 + 0.35, yaw: 0.5, species: 'little', scale: 1.0, look: 0.3 });
  }

  // ---- Golden Ducks (2), hidden ----------------------------------------------------------------------
  {
    const dg = duckGeometry();
    const spots: [THREE.Vector3, number][] = [
      [at(rLeft, 2.05, FL + 3.03, 0.25), rLeft.phi + 0.3], // perched on top of the wall of cages
      [V3(0.55, BEAM_Y + 0.11, beamZs[beamZs.length - 1]), -1.2], // up on the back tie-beam
    ];
    spots.forEach(([p, yaw], i) => {
      const g = dyn(`golden-duck-eey-${i}`);
      const d = mesh(dg, gold, g);
      d.scale.setScalar(1.1);
      mesh(new THREE.SphereGeometry(0.13, 8, 6), proxyMat, g, 0.01, 0.08, 0);
      g.position.copy(p);
      g.rotation.y = yaw;
      let found = false;
      tickers.push((_dt, t) => { if (!found) d.rotation.y = 0.15 * Math.sin(t * 1.5 + i); });
      interactables.push({
        object: g, activate(fx) {
          if (found) return;
          found = true;
          const w = g.getWorldPosition(new THREE.Vector3());
          g.visible = false;
          fx.sparkle(w, [C(0xffc640), C(0xfff0a0), C(0xffffff)], 70, 1.8);
          fx.collect(`duck-eeylops-${i}`, w, 'A Golden Duck among the owls!');
        },
      });
    });
  }

  // ---- The flock -----------------------------------------------------------------------------------
  const flock = new OwlFlock(owls, 'eeylops-flock', { floorY: FL, feathers: 40, bounds: new THREE.Sphere(V3(0, CY / 2, (ZB + ZP) / 2), 6) });
  group.add(flock.group);
  tickers.push((dt, t) => flock.update(dt, t));
  const owlCalls = ['Hoo-hoo!', 'Twit… twoo.', 'A ruffle, a glare, a very dignified hoot.', 'Hoooo? (it seems to be asking about treats)', 'The owl puffs up to twice its size, then pretends nothing happened.'];
  let callIdx = 0;
  interactables.push({
    object: flock.hit, activate(fx, hitWorld) {
      const local = group.worldToLocal(hitWorld.clone());
      const i = flock.nearest(local);
      flock.flap(i, 3);
      const p = toWorld(flock.headOf(i));
      fx.sound('flap', p);
      setTimeout(() => fx.sound('hoot', p), 200);
      if (i === snowyIndex) {
        fx.sparkle(p, [C(0xffffff), C(0xdde8ff)], 30, 1.2);
        fx.toast('The snowy owl regards you, blinks slowly, and hoots a soft hello.', 'rgba(230,240,255,0.85)');
      } else fx.toast(owlCalls[callIdx++ % owlCalls.length], 'rgba(217,165,96,0.8)');
    },
  });

  // ---- Finish ------------------------------------------------------------------------------------------
  staticG.add(...[...b.build('shell').children]);
  const bakedStatic = mergeStatic(staticG, 'eeylops-interior-static');
  inst.build(staticG);
  group.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh) return;
    m.receiveShadow = true;
    m.castShadow = m.parent === bakedStatic && (m.material === ceilMat || m.material === darkOak);
  });

  const camLocal = new THREE.Vector3(), inv = new THREE.Matrix4();
  const animators: Animator[] = [{ update(dt, t) { now = t; for (const f of tickers) f(dt, t); } }];
  return {
    group,
    room: {
      floor: FL,
      ceiling: CY,
      rects: [{ x0: -XW, x1: XW, z0: ZB, z1: ZP }, { x0: VL, x1: VR, z0: ZP - 0.05, z1: ZF }, { x0: DX - 0.85, x1: DX + 0.85, z0: 0.02, z1: 0.75 }],
      doorRects: [{ x0: DX - o.door.width / 2 + 0.05, x1: DX + o.door.width / 2 - 0.05, z0: ZF - 0.05, z1: 0.05 }],
      blockers,
      circles,
    },
    interactables,
    lights,
    animators,
    door: { center: V3(DX, FL, 0.1), leaves: o.door.leaves ?? [] },
    collectibles: 2,
    look(camera) {
      inv.copy(group.matrixWorld).invert();
      camLocal.copy(camera.position).applyMatrix4(inv);
      const near = camLocal.distanceTo(V3(SNX, FL + 1.6, SNZ)) < 9 && camLocal.z < 0.8;
      flock.track(snowyIndex, near ? camLocal : null);
    },
  };
}

void WALL_IN;
