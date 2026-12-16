/**
 * Eeylops Owl Emporium. A narrow, crooked, cheerfully cluttered front: deep
 * emerald shopfront with gold lettering and warm brown timber under a jettied
 * half-timbered upper house and a steep gable. A bow window glows with
 * tiers of caged owls; owl cages are stacked by the door and swing from an
 * iron bracket, and a couple of owls keep watch from the bay's roof. Feathers
 * and droppings dust the sills. The owls outside are alive too: they blink,
 * swivel their heads and ruffle (same flock system as inside).
 *
 * Walk-in interior: shops/interiors/eeylopsInterior.ts.
 */
import * as THREE from 'three';
import { bowPoints, buildHangingSign, buildShell, buildTownhouse, hasShell, mergeStatic, planShopfront, type Animator, type Kit } from '../architecture/kit';
import type { SeededRandom } from '../core/random';
import { dressWindow } from '../props/dioramas';
import { buildEeylopsInterior, cageTrayGeometry, domeCageGeometry } from './interiors/eeylopsInterior';
import { OwlFlock, owlGeometry, owlMaterials, type OwlSpec, type OwlSpecies } from './interiors/eeylopsOwls';
import type { ShopModule } from './index';

const W = 6.2;
const DEPTH = 8;
const H0 = 4.1;
const FLOOR = 0.16;
const BAY_W = 3.0, BAY_PROJ = 0.55;

export const EEYLOPS: ShopModule = {
  id: 'eeylops-owl-emporium',
  name: 'Eeylops Owl Emporium',
  frontage: W,
  depth: DEPTH,
  build({ kit }) {
    if (hasShell('eeylops-owl-emporium')) return buildFromShell(kit);
    const rng = kit.useRng('eeylops');
    const M = kit.mats;
    const green = M.tinted('paint-emerald', 0xd8f0d8, 'eey-green');
    const brown = M.tinted('oak', 0x9a6a48, 'eey-brown');
    const sf = planShopfront(kit, W, {
      height: H0,
      items: [
        { kind: 'bay', width: BAY_W, projection: BAY_PROJ, panes: [3, 3], facets: 5 },
        { kind: 'door', width: 1.2, glazed: true, fanlight: true, openable: true },
        { kind: 'window', width: 0.7, panes: [1, 3] },
      ],
      name: 'EEYLOPS OWL EMPORIUM', sub: 'Owls for Every Errand · Hand-Reared · Post-Trained', letterStyle: 'gold', fasciaColor: '#163a22',
      paint: green, muntin: brown, doorLeaf: brown, floor: FLOOR, wear: 0.25, interiorGlow: 0xffb050, interior: 'plaster', fasciaHeight: 0.6,
    });
    const winsUp = (y: number, h: number) => [
      { kind: 'window' as const, x: 1.05, y, width: 1.15, height: h },
      { kind: 'window' as const, x: W - 2.2, y, width: 1.15, height: h },
    ];
    const house = buildTownhouse(kit, {
      name: 'eeylops', width: W, depth: DEPTH, side: M.tinted('brick', 0xe8c0a8, 'eey-brick'), trim: brown,
      storeys: [
        { height: H0, material: M.tinted('brick', 0xe8c0a8, 'eey-brick'), worldSize: M.worldSize('brick'), openings: sf.openings, lean: [0.2, -0.15] },
        { height: 3.0, material: M.tinted('plaster', 0xf6e2b8, 'eey-plaster-out'), worldSize: M.worldSize('plaster'), openings: winsUp(0.8, 1.45), jetty: 0.35, timber: true, timberMaterial: brown, lean: [1.4, -0.6] },
        { height: 2.8, material: M.tinted('plaster', 0xf6e2b8, 'eey-plaster-out'), worldSize: M.worldSize('plaster'), openings: winsUp(0.75, 1.3), jetty: 0.3, timber: true, timberMaterial: brown, lean: [1.9, 0.5] },
      ],
      roof: { kind: 'gable', pitch: 54, chimneys: [{ x: -W / 2 + 0.7, zf: 0.6, flues: 2 }], gableMaterial: M.tinted('plaster', 0xf6e2b8, 'eey-plaster-out'), gableWorldSize: M.worldSize('plaster') },
    });
    const [g0, g1] = house.storeys;
    const built = sf.build(g0);
    const animators: Animator[] = [];
    built.displays.forEach((d) => animators.push(...dressWindow(kit, d, 'owls', rng, { glow: 0xffb050 })));
    const door = built.doors[0];
    const bay = built.displays.find((d) => d.kind === 'bay')!;
    const side = built.displays.find((d) => d.kind === 'window')!;
    const bayX = bay.anchor.parent!.position.x, sideX = side.anchor.parent!.position.x;

    // ---- Owls outside, cages, signs, feathers (shared with the Blender-shell path) ----
    const bayTop = FLOOR + 0.5 + (sf.openings[0].height - 0.24) + 0.33;
    dressStreet(kit, rng, house.group, animators, {
      bayX, sideX, sideSill: FLOOR + 0.5, bayRing: bowPoints(BAY_W, BAY_PROJ, 24, -0.04).map((p) => new THREE.Vector2(bayX + p.x, p.y)), sillY: FLOOR + 0.5 + 0.003,
      owls: [
        { x: bayX - 0.75, y: bayTop, z: 0.32, yaw: 0.2, species: 'tawny', scale: 1.0, look: 0.5 },
        { x: bayX + 0.55, y: bayTop, z: 0.36, yaw: -0.25, species: 'snowy', scale: 0.9, look: -0.4 },
      ],
      signParent: g1, cageAt: new THREE.Vector3(-W / 2 + 0.38, 1.25, 0.02), boardAt: new THREE.Vector3(W / 2 - 0.38, 1.2, 0.02),
    });
    void door;

    // ---- Walk-in shop floor ----
    const interior = buildEeylopsInterior(kit, kit.useRng('eeylops-interior'), { width: W, depth: DEPTH, storeyHeight: H0, floor: FLOOR, door: built.doors[0] });
    house.group.add(interior.group);

    mergeStatic(house.group, 'eeylops-static');
    return { group: house.group, doors: built.doors, animators, interior };
  },
};

interface StreetDressing {
  /** Bay and side-window centres (shop-local x). */
  bayX: number; sideX: number;
  /** Side window glazing bottom (its stone sill is just below). */
  sideSill: number;
  /** Bow sill outline (x, z) and its top height, for feathers and droppings. */
  bayRing: THREE.Vector2[]; sillY: number;
  /** Extra owls perched on the facade (bay roof, perches, cages). */
  owls: OwlSpec[];
  /** Where the swinging cage and the trade board hang (in signParent's frame). */
  signParent: THREE.Object3D; cageAt: THREE.Vector3; boardAt: THREE.Vector3;
}

/** The living street front: caged owls by the door, a swinging cage, the trade board, feathers. */
function dressStreet(kit: Kit, rng: SeededRandom, root: THREE.Group, animators: Animator[], o: StreetDressing): void {
  const M = kit.mats;
  const brass = M.get('brass');
  const brown = M.tinted('oak', 0x9a6a48, 'eey-brown');
  const owls: OwlSpec[] = [];
  const ext = new THREE.Group();
  ext.name = 'eeylops-street-owls';
  ext.userData.keep = true;
  root.add(ext);
  const cageMat = M.memo('eey-ext-cage', () => { const m = brass.clone(); m.name = 'eey-ext-cage'; m.emissive = new THREE.Color(0x4a3010); m.emissiveIntensity = 0.4; return m; });
  const cageG = domeCageGeometry(), trayG = cageTrayGeometry();
  const stack = new THREE.Group();
  stack.name = 'cage-stack';
  root.add(stack);
  // stack of crates & cages in front of the narrow window (clear of the stoop)
  const crateMat = M.tinted('oak', 0xc89a70, 'eey-crate');
  const addCrate = (x: number, y: number, z: number, w: number, h: number, d: number, yaw: number) => {
    const c = new THREE.Group();
    c.position.set(x, y, z); c.rotation.y = yaw;
    const box = (bw: number, bh: number, bd: number, bx: number, by: number, bz: number, m: THREE.Material) => { const mm = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), m); mm.position.set(bx, by, bz); c.add(mm); };
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.04, h, 0.04, sx * (w / 2 - 0.02), h / 2, sz * (d / 2 - 0.02), crateMat);
    box(w, 0.03, d, 0, 0.015, 0, crateMat); box(w + 0.02, 0.03, d + 0.02, 0, h - 0.015, 0, crateMat);
    box(w - 0.04, h - 0.05, 0.015, 0, h / 2, -d / 2 + 0.01, crateMat);
    for (const sx of [-1, 1]) box(0.015, h - 0.05, d - 0.05, sx * (w / 2 - 0.01), h / 2, 0, crateMat);
    for (let i = 1; i < 9; i++) { const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, h - 0.05, 4), M.get('iron')); bar.position.set(-w / 2 + (w * i) / 9, h / 2, d / 2 - 0.012); c.add(bar); }
    stack.add(c);
  };
  const sx0 = o.sideX;
  // (the stone sill reaches z ≈ 0.15 at y ≈ 0.51–0.59: everything above it stands proud of that)
  addCrate(sx0 - 0.05, 0, 0.31, 0.56, 0.5, 0.5, 0.04);
  owls.push({ x: sx0 - 0.05, y: 0.035, z: 0.33, yaw: 0.1, species: 'barn', scale: 0.85, look: 0.4 });
  addCrate(sx0 + 0.0, 0.5, 0.39, 0.46, 0.44, 0.34, -0.08);
  owls.push({ x: sx0, y: 0.53, z: 0.4, yaw: -0.1, species: 'little', scale: 0.9, look: -0.3, sleepy: true });
  for (const [x, y, z, s, yaw] of [[sx0 - 0.02, 0.94, 0.39, 0.78, 0.3], [sx0 + 0.43, 0.0, 0.3, 0.88, -0.4]] as const) {
    const c = new THREE.Group();
    c.position.set(x, y, z); c.rotation.y = yaw; c.scale.setScalar(s);
    c.add(new THREE.Mesh(cageG, cageMat), new THREE.Mesh(trayG, brown));
    stack.add(c);
    owls.push({ x, y: y + 0.03 * s, z, yaw: yaw * 0.5, species: y > 0.5 ? 'scops' : 'tawny', scale: 0.78 * s, look: rng.range(-0.4, 0.4) });
  }
  owls.push(...o.owls);

  // a hanging cage on a wrought-iron bracket (swings; the wand can push it)
  const hangCage = new THREE.Group();
  hangCage.add(new THREE.Mesh(cageG, cageMat), new THREE.Mesh(trayG, brown));
  hangCage.rotation.y = Math.PI / 2;
  const hb = new THREE.Group();
  hb.add(hangCage);
  hangCage.position.y = -(0.42 + 0.15 + 0.05) - 0.1;
  const hanging = buildHangingSign(kit, { armLength: 1.0, body: hb, length: 0.7, wind: 0.6 });
  hanging.group.position.copy(o.cageAt);
  o.signParent.add(hanging.group);
  animators.push(hanging);
  const riderIdx = owls.length;
  owls.push({ x: 0, y: 0, z: 0, yaw: 0, species: 'brown', scale: 0.8, look: 0 });
  // the trade sign: a board on the other side
  const board = buildHangingSign(kit, {
    armLength: 1.05,
    board: { width: 0.78, height: 0.52, lettering: { text: 'Owls', sub: 'fresh daily', ground: '#163a22', style: 'gold', wear: 0.2, seed: 'eey-sign' }, frame: brown },
  });
  board.group.position.copy(o.boardAt);
  o.signParent.add(board.group);
  animators.push(board);

  const flock = new OwlFlock(owls, 'eeylops-street-flock', { floorY: 0, feathers: 0 });
  ext.add(flock.group);
  const rel = new THREE.Matrix4(), inv = new THREE.Matrix4(), off = new THREE.Matrix4().makeTranslation(0, 0.035, 0);
  animators.push({
    update(dt, t) {
      inv.copy(root.matrixWorld).invert();
      rel.multiplyMatrices(inv, hangCage.matrixWorld).multiply(off);
      flock.setBase(riderIdx, rel);
      flock.update(dt, t);
    },
  });

  // ---- Feathers & droppings on the sills and the pavement by the cages ----
  const I = kit.instances;
  if (!I.has('eey:feather')) {
    I.define('eey:feather', owlGeometry().feather.clone().rotateX(-Math.PI / 2), owlMaterials().feather, false);
    I.define('eey:dropping', new THREE.SphereGeometry(1, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), M.memo('eey-dropping', () => new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.6 })), false);
  }
  const ring = o.bayRing;
  for (let i = 2; i < ring.length - 2; i++) {
    if (!rng.chance(0.55)) continue;
    const p = ring[i];
    const feather = rng.chance(0.4);
    I.put(feather ? 'eey:feather' : 'eey:dropping', root, { x: p.x, y: o.sillY, z: p.y }, new THREE.Euler(0, rng.range(0, 6.28), 0),
      feather ? { x: 0.9, y: 1, z: 0.9 } : { x: rng.range(0.01, 0.02), y: 0.005, z: rng.range(0.01, 0.018) }, new THREE.Color(rng.pick([0xf2ead8, 0xc89a5a, 0x9a6a40])));
  }
  for (let i = 0; i < 6; i++) I.put('eey:dropping', root, { x: o.sideX + rng.range(-0.38, 0.38), y: o.sideSill - 0.07 + 0.003, z: rng.range(0.0, 0.12) }, null, { x: rng.range(0.008, 0.016), y: 0.004, z: rng.range(0.008, 0.014) });
  for (let i = 0; i < 9; i++) {
    I.put('eey:feather', root, { x: o.sideX + rng.range(-0.3, 0.55), y: 0.012, z: rng.range(0.62, 0.95) }, new THREE.Euler(0, rng.range(0, 6.28), 0), { x: rng.range(0.8, 1.3), y: 1, z: rng.range(0.8, 1.3) }, new THREE.Color(rng.pick([0xf2ead8, 0xc89a5a, 0x9a6a40, 0xe8dcc4])));
  }
}

/**
 * Blender-modelled exterior (tools/blender/buildings/eeylops-owl-emporium.py): a dim, doubly
 * jettied owlery hung with perches and cages under a half-hipped roof with an owl hole.
 * Owls perch on the shell's `perch.N` anchors; the cage and board hang from `bracket.0/1`.
 */
function buildFromShell(kit: Kit) {
  const rng = kit.useRng('eeylops');
  const M = kit.mats;
  const brown = M.tinted('oak', 0x9a6a48, 'eey-brown');
  const shell = buildShell(kit, 'eeylops-owl-emporium', {
    fascias: [{ text: 'EEYLOPS OWL EMPORIUM', sub: 'Owls for Every Errand · Hand-Reared · Post-Trained', style: 'gold', ground: '#163a22', wear: 0.25 }],
    doorLeaf: brown, interior: 'plaster',
  });
  const group = new THREE.Group();
  group.add(shell.group);
  const animators: Animator[] = [...shell.animators];
  shell.displays.forEach((d) => animators.push(...dressWindow(kit, d, 'owls', rng, { glow: 0xffb050 })));
  const bay = shell.displays.find((d) => d.kind === 'bay')!;
  const side = shell.displays.find((d) => d.kind === 'window')!;
  const bayX = bay.anchor.position.x, sideX = side.anchor.position.x;
  const { halfWidth, depth } = bay.bay.displaySize;
  // the Blender bow: x = −w/2·cos a, z = p·sin(a)^0.85 (sill 5 cm proud of it)
  const hw = halfWidth + 0.12, pj = depth + 0.08;
  const bayRing = Array.from({ length: 25 }, (_, i) => {
    const a = (Math.PI * i) / 24;
    return new THREE.Vector2(bayX - (hw + 0.02) * Math.cos(a), (pj + 0.02) * Math.sin(a) ** 0.85 + 0.0);
  });
  const owls: OwlSpec[] = [];
  for (const [name, a] of shell.anchors) {
    if (!name.startsWith('perch.')) continue;
    const u = a.userData as { yaw?: number; species?: OwlSpecies; scale?: number; look?: number };
    owls.push({ x: a.position.x, y: a.position.y, z: a.position.z, yaw: u.yaw ?? 0, species: u.species ?? 'tawny', scale: u.scale ?? 0.9, look: u.look ?? 0 });
  }
  const at = (n: string, d: THREE.Vector3) => shell.anchors.get(n)?.position.clone() ?? d;
  dressStreet(kit, rng, group, animators, {
    bayX, sideX, sideSill: bay.anchor.position.y, bayRing, sillY: bay.anchor.position.y + 0.003, owls,
    signParent: group, cageAt: at('bracket.0', new THREE.Vector3(-W / 2 + 0.38, H0 + 1.25, 0.5)), boardAt: at('bracket.1', new THREE.Vector3(W / 2 - 0.38, H0 + 1.2, 0.5)),
  });

  const interior = buildEeylopsInterior(kit, kit.useRng('eeylops-interior'), { width: W, depth: DEPTH, storeyHeight: H0, floor: FLOOR, door: shell.doors[0] });
  group.add(interior.group);
  mergeStatic(group, 'eeylops-static');
  return { group, doors: shell.doors, animators, interior };
}
