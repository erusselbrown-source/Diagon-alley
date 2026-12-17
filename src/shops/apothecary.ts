/**
 * Slug & Jiggers, apothecary. A deep-teal front with one wide five-faceted bow
 * window full of glowing show-globes (great glass carboys of jewel-coloured
 * tinctures on brass stands), bunches of drying herbs strung across the top
 * of the glass, gold lettering on a bottle-green fascia, a half-timbered,
 * jettied, leaning upper house under a fretted gable, and a gilded mortar and
 * pestle swinging from a scrolled bracket. Walk in through the double doors
 * (interiors/apothecaryInterior.ts).
 */
import * as THREE from 'three';
import { GeometryBucket, buildHangingSign, buildShell, buildTownhouse, hasShell, mergeStatic, planShopfront, type Animator, type Kit, type PlacedDisplay } from '../architecture/kit';
import type { SeededRandom } from '../core/random';
import { dressWindow } from '../props/dioramas';
import { buildApothecaryInterior } from './interiors/apothecaryInterior';
import { lathe, merge } from './interiors/roomKit';
import type { ShopModule } from './index';

const W = 5.5, DEPTH = 8, H0 = 3.9, FLOOR = 0.32;
const SHELL = 'apothecary';

/** A glass show-globe on a brass foot: returns the glass (separately, for transparency) and the liquid. */
function showGlobe(kit: Kit, liquid: number, r: number): THREE.Group {
  const M = kit.mats;
  const g = new THREE.Group();
  const brass = M.get('brass');
  const glass = M.memo('ap-globe-glass', () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, emissive: 0xfff0d0, emissiveIntensity: 0.06 }));
  const liq = M.memo(`ap-globe-liq-${liquid.toString(16)}`, () => new THREE.MeshStandardMaterial({ color: liquid, roughness: 0.2, emissive: liquid, emissiveIntensity: 0.45, transparent: true, opacity: 0.9 }));
  const foot = new GeometryBucket();
  foot.add(brass, lathe([[0, 0], [0.12, 0], [0.13, 0.02], [0.06, 0.05], [0.035, 0.12], [0.05, 0.3], [0.035, 0.34], [0.09, 0.36], [0, 0.37]], 18));
  g.add(foot.build('globe-foot'));
  const body = lathe([[0, 0], [r * 0.55, 0.005], [r * 0.95, r * 0.45], [r, r * 0.9], [r * 0.9, r * 1.4], [r * 0.5, r * 1.75], [r * 0.22, r * 1.9], [r * 0.2, r * 2.15], [r * 0.26, r * 2.2], [0, r * 2.2]], 24);
  const gm = new THREE.Mesh(body, glass);
  gm.position.y = 0.37;
  gm.renderOrder = 2;
  g.add(gm);
  const lm = new THREE.Mesh(lathe([[0, 0], [r * 0.5, 0.01], [r * 0.88, r * 0.45], [r * 0.93, r * 0.9], [r * 0.85, r * 1.25], [0, r * 1.25]], 22), liq);
  lm.position.y = 0.38;
  lm.renderOrder = 1;
  g.add(lm);
  const stopper = new THREE.Mesh(lathe([[0, 0], [r * 0.24, 0], [r * 0.3, r * 0.12], [r * 0.2, r * 0.3], [r * 0.12, r * 0.42], [0, r * 0.45]], 14), brass);
  stopper.position.y = 0.37 + r * 2.18;
  g.add(stopper);
  return g;
}

/** A gilded mortar and pestle hanging body (origin at the hanging point). */
function mortarBody(kit: Kit): THREE.Group {
  const M = kit.mats;
  const gold = M.memo('ap-ext-gold', () => new THREE.MeshStandardMaterial({ color: 0xf2c04a, metalness: 1, roughness: 0.3, emissive: 0x4a3000, emissiveIntensity: 0.35 }));
  const teal = M.get('paint-teal');
  const g = new THREE.Group();
  const b = new GeometryBucket();
  // hanger bar + two rings
  b.add(M.get('iron'), new THREE.CylinderGeometry(0.012, 0.012, 0.5, 8).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, -0.06, 0));
  for (const z of [-0.18, 0.18]) b.add(M.get('iron'), new THREE.TorusGeometry(0.03, 0.007, 6, 14), new THREE.Matrix4().makeTranslation(0, -0.03, z));
  for (const z of [-0.18, 0.18]) b.add(M.get('iron'), new THREE.CylinderGeometry(0.006, 0.006, 0.14, 5), new THREE.Matrix4().makeTranslation(0, -0.13, z));
  // bowl: outer + rim + foot (lathe has real normals)
  b.add(gold, lathe([[0, 0], [0.12, 0], [0.13, 0.03], [0.1, 0.06], [0.16, 0.1], [0.24, 0.2], [0.27, 0.32], [0.29, 0.36], [0.27, 0.38], [0.22, 0.3], [0.13, 0.18], [0, 0.16]], 28), new THREE.Matrix4().makeTranslation(0, -0.62, 0));
  b.add(teal, new THREE.TorusGeometry(0.255, 0.018, 8, 32).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, -0.62 + 0.27, 0));
  // pestle leaning out of the bowl
  const pestle = lathe([[0, 0], [0.05, 0.01], [0.06, 0.06], [0.04, 0.14], [0.03, 0.4], [0.038, 0.46], [0, 0.48]], 16);
  b.add(gold, pestle, new THREE.Matrix4().makeRotationX(0.5).setPosition(0, -0.5, -0.06));
  g.add(b.build('mortar-sign'));
  // two little gold hooks tying it to the bar
  const hooks = new GeometryBucket();
  for (const z of [-0.18, 0.18]) hooks.add(gold, new THREE.SphereGeometry(0.02, 10, 8), new THREE.Matrix4().makeTranslation(0, -0.2, z * 0.9));
  g.add(hooks.build('mortar-hooks'));
  return g;
}

/** Apothecary dressing, three show-globes and a rail of drying herbs in the bow window. */
function dressApothecaryWindow(kit: Kit, d: PlacedDisplay, rng: SeededRandom): Animator[] {
  const M = kit.mats;
  if (!kit.instances.has('ap:herb')) {
    kit.instances.define('ap:herb', merge(
      new THREE.ConeGeometry(0.07, 0.34, 7, 1, true).translate(0, -0.17, 0).rotateX(Math.PI),
      new THREE.CylinderGeometry(0.018, 0.018, 0.05, 6).translate(0, -0.02, 0),
    ), M.display('plaster', 0.12), false);
  }
  const animators = dressWindow(kit, d, 'apothecary', rng, { glow: 0xc89058 });
  const { halfWidth, height } = d.bay.displaySize;
  const globes: [number, number, number][] = [[-halfWidth * 0.62, 0x2ee88a, 0.2], [0, 0xff3ea8, 0.24], [halfWidth * 0.62, 0x3cb4ff, 0.2]];
  for (const [x, col, r] of globes) {
    const sg = showGlobe(kit, col, r);
    sg.position.set(x, 0.0, -0.62 + (x === 0 ? -0.12 : 0));
    d.anchor.add(sg);
  }
  // a brass rail across the top of the glass, hung with drying herbs
  const rail = new GeometryBucket();
  rail.add(M.get('brass'), new THREE.CylinderGeometry(0.014, 0.014, halfWidth * 2 - 0.1, 8).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, height - 0.14, -0.08));
  for (const sx of [-1, 1]) rail.add(M.get('brass'), new THREE.SphereGeometry(0.03, 10, 8), new THREE.Matrix4().makeTranslation(sx * (halfWidth - 0.05), height - 0.14, -0.08));
  d.anchor.add(rail.build('herb-rail'));
  const herbCols = [0x6a8a3a, 0x8a7a3a, 0x9a5a7a, 0x5a7a4a, 0xa08840];
  const n = Math.round(halfWidth * 2 / 0.16);
  for (let k = 0; k < n; k++) {
    const x = -halfWidth + 0.1 + (k * (halfWidth * 2 - 0.2)) / (n - 1);
    kit.instances.put('ap:herb', d.anchor, { x, y: height - 0.15, z: -0.08 }, new THREE.Euler(rng.range(-0.08, 0.08), rng.range(0, 6), rng.range(-0.08, 0.08)), { x: 1, y: rng.range(0.75, 1.15), z: 1 }, new THREE.Color(rng.pick(herbCols)));
  }
  return animators;
}

export const APOTHECARY: ShopModule = {
  id: 'apothecary',
  name: 'Slug & Jiggers Apothecary',
  frontage: W,
  depth: DEPTH,
  build({ kit }) {
    if (hasShell(SHELL)) return buildFromShell(kit);
    const rng = kit.useRng('apothecary');
    const M = kit.mats;
    const teal = M.get('paint-teal');
    const bottle = M.tinted('paint-emerald', 0x1c5a46, 'ap-bottle-green');
    const cream = M.tinted('plaster', 0xf4e2b8, 'ap-cream');
    const beam = M.tinted('oak', 0x5a3a24, 'ap-beam');
    const gold = M.memo('ap-ext-gold', () => new THREE.MeshStandardMaterial({ color: 0xf2c04a, metalness: 1, roughness: 0.3, emissive: 0x4a3000, emissiveIntensity: 0.35 }));
    const sf = planShopfront(kit, W, {
      height: H0,
      items: [{ kind: 'bay', width: 3.0, projection: 0.55, panes: [2, 3], facets: 5 }, { kind: 'door', width: 1.2, glazed: true, fanlight: true, openable: true }],
      name: 'SLUG & JIGGERS', sub: 'Apothecary · Remedies & Rarities', letterStyle: 'gold', fasciaColor: '#0e2e26',
      paint: teal, muntin: bottle, doorLeaf: bottle, floor: FLOOR, wear: 0.04, interiorGlow: 0xffcf90, interior: 'plaster', fasciaHeight: 0.66,
    });
    const house = buildTownhouse(kit, {
      name: 'apothecary', width: W, depth: DEPTH, side: 'brick', trim: bottle,
      storeys: [
        { height: H0, material: teal, worldSize: 0.9, openings: sf.openings, lean: [0.3, -0.2] },
        { height: 3.1, material: cream, worldSize: 1.5, jetty: 0.34, timber: true, timberMaterial: beam, openings: [{ kind: 'window', x: 0.55, y: 0.85, width: 1.5, height: 1.45 }, { kind: 'window', x: W - 0.55 - 1.5, y: 0.85, width: 1.5, height: 1.45 }], lean: [1.4, 0.9] },
        { height: 2.7, material: cream, worldSize: 1.5, jetty: 0.28, timber: true, timberMaterial: beam, openings: [{ kind: 'window', x: W / 2 - 0.55, y: 0.75, width: 1.1, height: 1.25 }], lean: [1.8, -0.7] },
      ],
      roof: { kind: 'gable', pitch: 56, chimneys: [{ x: -W / 2 + 0.6, flues: 2 }], trim: bottle, fretwork: true },
    });
    const [g0, g1] = house.storeys;
    const built = sf.build(g0);
    const animators: Animator[] = [];

    // ---- The bow window: apothecary dressing, show-globes, drying herbs --------------------------------
    built.displays.forEach((d) => animators.push(...dressApothecaryWindow(kit, d, rng)));

    // ---- First floor: herb window boxes; a painted pestle roundel in the gable -------------------------
    if (!kit.instances.has('ap:sprig')) kit.instances.define('ap:sprig', new THREE.IcosahedronGeometry(0.075, 0).scale(1, 1.3, 1), M.display('plaster', 0.15), false);
    const boxB = new GeometryBucket();
    for (const cx of [0.55 + 0.75 - W / 2, W / 2 - 0.55 - 0.75]) {
      boxB.box(teal, 1.6, 0.22, 0.26, 0.02, { x: cx, y: 0.73, z: 0.17 });
      boxB.box(gold, 1.62, 0.025, 0.02, 0.005, { x: cx, y: 0.8, z: 0.305 });
      for (const sx of [-0.6, 0.6]) boxB.box(M.get('iron'), 0.03, 0.18, 0.18, 0.005, { x: cx + sx, y: 0.57, z: 0.1 }, new THREE.Euler(0.6, 0, 0));
      for (let k = 0; k < 14; k++) {
        const x = cx - 0.7 + (k / 13) * 1.4 + rng.range(-0.03, 0.03);
        kit.instances.put('ap:sprig', g1, { x, y: 0.9 + rng.range(0, 0.06), z: 0.17 + rng.range(-0.06, 0.06) }, new THREE.Euler(0, rng.range(0, 6), 0), { x: 1, y: rng.range(0.8, 1.4), z: 1 }, new THREE.Color(rng.pick([0x4a8a3a, 0x6aa040, 0x3a7a5a, 0x9a70c0, 0xd0c050])));
      }
    }
    g1.add(boxB.build('herb-boxes'));

    // ---- Hanging sign: a gilded mortar & pestle -----------------------------------------------------
    const sign = buildHangingSign(kit, { armLength: 1.1, body: mortarBody(kit), length: 0.7 });
    sign.group.position.set(W / 2 - 0.35, 0.6, 0.02);
    g1.add(sign.group);
    animators.push(sign);

    // ---- The shop behind the doors -------------------------------------------------------------------
    const door = built.doors[0];
    const interior = buildApothecaryInterior(kit, kit.useRng('apothecary-interior'), door?.leaves ?? [], {
      XW: W / 2 - 0.3, ZB: -DEPTH + 0.3, ZP: -2.15, ZF: -0.3, DX: door?.x ?? 1.6, VX: 0.9, DW: 0.6, FL: FLOOR, CY: H0 - 0.18,
    });
    house.group.add(interior.group);

    // ---- Two lanterns flanking the fascia (emissive) + pooled lights --------------------------------
    const lampB = new GeometryBucket();
    const glow = M.glow(0xffc070, 2.4);
    for (const x of [-W / 2 + 0.3, W / 2 - 0.3]) {
      lampB.add(M.get('iron'), new THREE.CylinderGeometry(0.012, 0.012, 0.36, 6).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(x, H0 - 0.35, 0.2));
      lampB.add(M.get('iron'), lathe([[0, 0], [0.09, 0], [0.1, 0.02], [0.02, 0.1], [0, 0.11]], 8), new THREE.Matrix4().makeTranslation(x, H0 - 0.38, 0.4));
      lampB.add(glow, new THREE.CylinderGeometry(0.06, 0.05, 0.2, 8), new THREE.Matrix4().makeTranslation(x, H0 - 0.49, 0.4));
      lampB.add(M.get('iron'), new THREE.CylinderGeometry(0.065, 0.065, 0.02, 8), new THREE.Matrix4().makeTranslation(x, H0 - 0.6, 0.4));
    }
    g0.add(lampB.build('fascia-lanterns'));
    interior.lights.push({ position: new THREE.Vector3(0, H0 - 0.2, 0.9), color: new THREE.Color(0xffc080), distance: 6, decay: 1.5, intensity: () => 4.5 });

    mergeStatic(house.group, 'apothecary-static');
    return { group: house.group, doors: built.doors, animators, interior };
  },
};

/**
 * Blender-modelled exterior (tools/blender/buildings/apothecary.py): the crooked jettied
 * house, bottle-glass oriel, carboys and lanterns are shell geometry; the show-globe window,
 * the herb box and the swinging gilded mortar stay dynamic here.
 */
function buildFromShell(kit: Kit) {
  const rng = kit.useRng('apothecary');
  const M = kit.mats;
  const teal = M.get('paint-teal');
  const gold = M.memo('ap-ext-gold', () => new THREE.MeshStandardMaterial({ color: 0xf2c04a, metalness: 1, roughness: 0.3, emissive: 0x4a3000, emissiveIntensity: 0.35 }));
  const shell = buildShell(kit, SHELL, {
    fascias: [{ text: 'SLUG & JIGGERS', sub: 'Apothecary · Remedies & Rarities', style: 'gold', ground: '#0e2e26', wear: 0.04 }],
    doorLeaf: M.tinted('paint-emerald', 0x1c5a46, 'ap-bottle-green'),
    interior: 'plaster',
  });
  const group = new THREE.Group();
  group.add(shell.group);
  const animators: Animator[] = [...shell.animators];
  for (const d of shell.displays) animators.push(...dressApothecaryWindow(kit, d, rng));

  if (!kit.instances.has('ap:sprig')) kit.instances.define('ap:sprig', new THREE.IcosahedronGeometry(0.075, 0).scale(1, 1.3, 1), M.display('plaster', 0.15), false);
  const boxB = new GeometryBucket();
  for (const [name, a] of shell.anchors) {
    if (!name.startsWith('wbox.')) continue;
    const w = Number(a.userData.width ?? 1.4), { x, y, z } = a.position;
    boxB.box(teal, w, 0.22, 0.26, 0.02, { x, y: y - 0.02, z: z + 0.15 });
    boxB.box(gold, w + 0.02, 0.025, 0.02, 0.005, { x, y: y + 0.05, z: z + 0.285 });
    for (const sx of [-w / 2 + 0.15, w / 2 - 0.15]) boxB.box(M.get('iron'), 0.03, 0.18, 0.18, 0.005, { x: x + sx, y: y - 0.18, z: z + 0.08 }, new THREE.Euler(0.6, 0, 0));
    for (let k = 0; k < 12; k++) {
      const fx = x - w / 2 + 0.1 + (k / 11) * (w - 0.2) + rng.range(-0.03, 0.03);
      kit.instances.put('ap:sprig', group, { x: fx, y: y + 0.15 + rng.range(0, 0.06), z: z + 0.15 + rng.range(-0.06, 0.06) }, new THREE.Euler(0, rng.range(0, 6), 0), { x: 1, y: rng.range(0.8, 1.4), z: 1 }, new THREE.Color(rng.pick([0x4a8a3a, 0x6aa040, 0x3a7a5a, 0x9a70c0, 0xd0c050])));
    }
  }
  group.add(boxB.build('herb-boxes'));

  const sign = buildHangingSign(kit, { armLength: 1.1, body: mortarBody(kit), length: 0.7 });
  sign.group.position.copy(shell.anchors.get('mortar.0')?.position ?? new THREE.Vector3(W / 2 - 0.35, H0 + 0.6, 0.36));
  group.add(sign.group);
  animators.push(sign);

  const door = shell.doors[0];
  const interior = buildApothecaryInterior(kit, kit.useRng('apothecary-interior'), door?.leaves ?? [], {
    XW: W / 2 - 0.3, ZB: -DEPTH + 0.3, ZP: -2.15, ZF: -0.3, DX: door?.x ?? 1.62, VX: 0.9, DW: 0.6, FL: FLOOR, CY: H0 - 0.18,
  });
  group.add(interior.group);
  interior.lights.push({ position: new THREE.Vector3(0, H0 - 0.2, 0.9), color: new THREE.Color(0xffc080), distance: 6, decay: 1.5, intensity: () => 4.5 });

  mergeStatic(group, 'apothecary-static');
  return { group, doors: shell.doors, animators, interior };
}
