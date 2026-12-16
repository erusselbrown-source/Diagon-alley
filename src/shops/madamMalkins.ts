/**
 * Madam Malkin's, robes and finery. An elegant mauve-and-plum front:
 * twin bow windows hung inside with swagged velvet drapes and tasselled
 * tails, a robed dress form in each, gold-leaf lettering on a deep plum
 * fascia, rose stucco upper storeys with flower-filled window boxes and a
 * swinging gilt-framed sign. Walk in through the double doors to the salon
 * (interiors/malkinsInterior.ts).
 */
import * as THREE from 'three';
import { GeometryBucket, PROFILES, buildHangingSign, buildShell, buildTownhouse, extrudeProfile, hasShell, mergeStatic, planShopfront, type Animator, type Kit, type PlacedDisplay } from '../architecture/kit';
import type { SeededRandom } from '../core/random';
import { dressWindow } from '../props/dioramas';
import { buildMalkinsInterior } from './interiors/malkinsInterior';
import { lathe, merge } from './interiors/roomKit';
import type { ShopModule } from './index';

const W = 6.4, DEPTH = 8, H0 = 4.2, FLOOR = 0.16;
const SHELL = 'madam_malkins';

const extGold = (M: Kit['mats']) => M.memo('mk-ext-gold', () => new THREE.MeshStandardMaterial({ color: 0xf0c050, metalness: 1, roughness: 0.28, emissive: 0x5a3800, emissiveIntensity: 0.3 }));

/** A draped swag across the top of a window plus two hanging tails, built as cloth sheets. */
export function swagDrape(width: number, drop: number, tail: number): THREE.BufferGeometry {
  const swag = new THREE.PlaneGeometry(width, drop, 40, 8);
  const p = swag.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const u = x / width + 0.5, v = 0.5 - y / drop; // v: 0 top … 1 bottom edge
    const sag = Math.sin(Math.PI * u) * drop * 0.55 * v + Math.sin(Math.PI * u) * drop * 0.25;
    p.setY(i, -v * drop * 0.55 - sag);
    p.setZ(i, 0.04 * Math.sin(Math.PI * u) + 0.02 * Math.sin(u * Math.PI * 10) * v + 0.06 * v * Math.sin(Math.PI * u));
  }
  const tails: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) {
    const t = new THREE.PlaneGeometry(0.34, tail, 10, 12);
    const q = t.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < q.count; i++) {
      const x = q.getX(i), y = q.getY(i);
      const v = 0.5 - y / tail;
      q.setZ(i, 0.035 * Math.sin((x / 0.34) * Math.PI * 4) + 0.03);
      q.setX(i, x * (1 - 0.35 * v) + sx * 0.04 * v); // gathered toward the bottom
    }
    t.translate(sx * (width / 2 - 0.13), -tail / 2, 0);
    tails.push(t);
  }
  const g = merge(swag, ...tails);
  g.computeVertexNormals();
  return g;
}

/** A robed, faceless dress form for the window (static). */
function windowForm(kit: Kit, robe: THREE.Material): THREE.Group {
  const M = kit.mats;
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, y = 0) => { const mesh = new THREE.Mesh(geo, m); mesh.position.y = y; g.add(mesh); return mesh; };
  add(lathe([[0, 0], [0.14, 0], [0.15, 0.02], [0.03, 0.05], [0.02, 0.9], [0, 0.9]], 16), M.get('brass'));
  add(lathe([[0, 0.92], [0.12, 0.92], [0.15, 1.0], [0.125, 1.1], [0.14, 1.2], [0.155, 1.3], [0.145, 1.38], [0.08, 1.42], [0.04, 1.45], [0.04, 1.52], [0, 1.54]], 20).scale(1, 1, 0.78), M.tinted('plaster', 0xeadcc0, 'linen'));
  add(new THREE.LatheGeometry([[0.36, 0.1], [0.32, 0.35], [0.26, 0.7], [0.2, 1.02], [0.18, 1.18], [0.19, 1.3], [0.17, 1.38], [0.07, 1.44]].map(([r, y]) => new THREE.Vector2(r, y)), 28, 0.3, Math.PI * 2 - 0.6).scale(1, 1, 0.8), robe);
  return g;
}

/** Robes theme, a dress form and swagged velvet drapes in one bow window. */
function dressMalkinsWindow(kit: Kit, d: PlacedDisplay, i: number, rng: SeededRandom, gold: THREE.Material): Animator[] {
  const M = kit.mats;
  const drape = M.memo('mk-drape', () => { const m = M.get('velvet').clone(); m.color.set(0xc23a7a); m.side = THREE.DoubleSide; m.emissive = new THREE.Color(0xa02860); m.emissiveIntensity = 0.35; m.name = 'mk-drape'; return m; });
  const robes = [M.memo('mk-win-robe-a', () => { const m = M.get('velvet').clone(); m.color.set(0x2a6a5a); m.emissive = new THREE.Color(0x2a6a5a); m.emissiveIntensity = 0.3; m.side = THREE.DoubleSide; m.name = 'mk-win-robe-a'; return m; }),
    M.memo('mk-win-robe-b', () => { const m = M.get('velvet').clone(); m.color.set(0x5a2a9a); m.emissive = new THREE.Color(0x5a2a9a); m.emissiveIntensity = 0.3; m.side = THREE.DoubleSide; m.name = 'mk-win-robe-b'; return m; })];
  const animators = dressWindow(kit, d, 'robes', rng, { glow: 0xffd8b8 });
  const { halfWidth, height } = d.bay.displaySize;
  const form = windowForm(kit, robes[i % 2]);
  form.position.set(i ? -0.25 : 0.25, 0, -0.5);
  form.rotation.y = i ? 0.35 : -0.35;
  d.anchor.add(form);
  const sw = new THREE.Mesh(swagDrape(halfWidth * 2 + 0.1, 0.42, Math.min(1.6, height - 0.2)), drape);
  sw.position.set(0, height - 0.06, -0.02);
  d.anchor.add(sw);
  const tb = new GeometryBucket();
  for (const sx of [-1, 1]) {
    tb.add(gold, lathe([[0, 0], [0.03, 0.01], [0.04, 0.08], [0.02, 0.12], [0.012, 0.16], [0.02, 0.18], [0, 0.2]], 12), new THREE.Matrix4().makeTranslation(sx * (halfWidth - 0.08), height - 0.3, 0.02));
    tb.add(gold, new THREE.TorusGeometry(0.06, 0.012, 6, 16), new THREE.Matrix4().makeTranslation(sx * (halfWidth - 0.08), height - 1.06, 0.0));
  }
  tb.add(gold, new THREE.CylinderGeometry(0.018, 0.018, halfWidth * 2 + 0.2, 10).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, height - 0.04, -0.02));
  for (const sx of [-1, 1]) tb.add(gold, new THREE.SphereGeometry(0.04, 12, 8), new THREE.Matrix4().makeTranslation(sx * (halfWidth + 0.1), height - 0.04, -0.02));
  d.anchor.add(tb.build('drape-trim'));
  // bolts of cloth fanned on the window floor
  if (!kit.instances.has('mk:bolt')) kit.instances.define('mk:bolt', new THREE.CylinderGeometry(0.06, 0.06, 0.5, 16).rotateZ(Math.PI / 2), M.display('velvet', 0.6), false);
  const cols = [0xc0507a, 0xc89a2a, 0x1f6a4a, 0x2a4a9a, 0x7a2a78];
  for (let k = 0; k < 4; k++) kit.instances.put('mk:bolt', d.anchor, { x: (i ? 0.45 : -0.45) + (k % 2) * 0.12 * (i ? -1 : 1), y: 0.06 + Math.floor(k / 2) * 0.11, z: -0.15 + (k % 2) * 0.05 }, new THREE.Euler(0, (i ? -1 : 1) * (0.3 + k * 0.25), 0), { x: 1, y: 1, z: 1 }, new THREE.Color(cols[(k + i * 2) % cols.length]));
  return animators;
}

export const MADAM_MALKINS: ShopModule = {
  id: 'madam-malkins',
  name: "Madam Malkin's",
  frontage: W,
  depth: DEPTH,
  build({ kit }) {
    if (hasShell(SHELL)) return buildFromShell(kit);
    const rng = kit.useRng('malkins');
    const M = kit.mats;
    const mauve = M.tinted('paint-cream', 0xd6a2c8, 'mauve');
    const plum = M.get('paint-plum');
    const stucco = M.tinted('plaster', 0xf0c8dc, 'rose-stucco');
    const gold = extGold(M);
    const sf = planShopfront(kit, W, {
      height: H0,
      items: [{ kind: 'bay', width: 2, projection: 0.48, panes: [2, 3], facets: 3 }, { kind: 'door', width: 1.3, glazed: true, fanlight: true, openable: true }, { kind: 'bay', width: 2, projection: 0.48, panes: [2, 3], facets: 3 }],
      name: "MADAM MALKIN'S", sub: 'Robes & Finery for Every Season', letterStyle: 'gold', fasciaColor: '#2e0828',
      paint: mauve, muntin: plum, doorLeaf: plum, floor: FLOOR, wear: 0.02, interiorGlow: 0xffd2c0, interior: 'plaster', fasciaHeight: 0.7,
    });
    const up = (y: number, h: number, n: number, ww: number) => Array.from({ length: n }, (_, i) => ({ kind: 'window' as const, x: (W * (i + 0.5)) / n - ww / 2, y, width: ww, height: h }));
    const house = buildTownhouse(kit, {
      name: 'malkins', width: W, depth: DEPTH, side: 'brick', trim: plum,
      storeys: [
        { height: H0, material: mauve, worldSize: 0.9, openings: sf.openings, lean: [0.2, 0.15] },
        { height: 3.3, material: stucco, worldSize: 1.5, openings: up(0.75, 1.85, 3, 1.05), lean: [0.8, -0.35], band: true },
        { height: 2.9, material: stucco, worldSize: 1.5, openings: up(0.7, 1.5, 3, 0.95), lean: [1.0, 0.4], band: true },
      ],
      roof: { kind: 'eaves', pitch: 52, dormers: 2, chimneys: [{ x: -W / 2 + 0.7, flues: 3 }, { x: W / 2 - 0.9, flues: 2 }], trim: plum },
    });
    const [g0, g1, g2] = house.storeys;
    const built = sf.build(g0);
    const animators: Animator[] = [];

    // ---- Windows: robes theme, a dress form each, swagged velvet drapes ------------------------------
    built.displays.forEach((d, i) => animators.push(...dressMalkinsWindow(kit, d, i, rng, gold)));

    // ---- Upper storeys: window boxes with flowers, gilt keystones ----------------------------------
    if (!kit.instances.has('mk:flower')) {
      kit.instances.define('mk:flower', merge(new THREE.SphereGeometry(0.045, 8, 6).scale(1, 0.7, 1).translate(0, 0.16, 0), new THREE.CylinderGeometry(0.005, 0.005, 0.16, 4).translate(0, 0.08, 0)), M.display('plaster', 0.5), false);
      kit.instances.define('mk:leaf', new THREE.IcosahedronGeometry(0.07, 0).scale(1.2, 0.7, 1), M.display('plaster', 0.15), false);
    }
    const boxB = new GeometryBucket();
    for (let i = 0; i < 3; i++) {
      const cx = -W / 2 + (W * (i + 0.5)) / 3;
      boxB.box(plum, 1.15, 0.22, 0.26, 0.02, { x: cx, y: 0.6, z: 0.17 });
      boxB.box(gold, 1.17, 0.025, 0.02, 0.005, { x: cx, y: 0.68, z: 0.305 });
      for (const sx of [-0.4, 0.4]) boxB.box(M.get('iron'), 0.03, 0.18, 0.18, 0.005, { x: cx + sx, y: 0.44, z: 0.1 }, new THREE.Euler(0.6, 0, 0));
      for (let k = 0; k < 12; k++) {
        const x = cx - 0.5 + (k / 11) * 1.0 + rng.range(-0.03, 0.03), z = 0.17 + rng.range(-0.07, 0.07);
        kit.instances.put('mk:leaf', g1, { x, y: 0.74 + rng.range(0, 0.04), z }, new THREE.Euler(0, rng.range(0, 6), 0), { x: 1, y: 1, z: 1 }, new THREE.Color(0.25, 0.5, 0.2));
        kit.instances.put('mk:flower', g1, { x: x + rng.range(-0.03, 0.03), y: 0.7, z: z + rng.range(-0.03, 0.03) }, new THREE.Euler(rng.range(-0.25, 0.25), 0, rng.range(-0.25, 0.25)), { x: 1, y: rng.range(0.8, 1.3), z: 1 }, new THREE.Color(rng.pick([0xff70b0, 0xffffff, 0xffd040, 0xd070ff, 0xff5070])));
      }
      // keystone and swag garland moulding over each first-floor window
      boxB.box(gold, 0.16, 0.22, 0.06, 0.02, { x: cx, y: 0.75 + 1.85 + 0.17, z: 0.05 });
    }
    g1.add(boxB.build('window-boxes'));
    // garland moulding along the first-floor string course
    const gar = new GeometryBucket();
    for (let i = 0; i < 6; i++) {
      const x0 = -W / 2 + 0.2 + (i * (W - 0.4)) / 6, x1 = x0 + (W - 0.4) / 6;
      const pts = Array.from({ length: 9 }, (_, k) => { const u = k / 8; return new THREE.Vector3(x0 + (x1 - x0) * u, 3.05 - 0.12 * Math.sin(Math.PI * u), 0.05); });
      gar.add(stuccoTrim(M), new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.025, 6, false));
      gar.add(gold, new THREE.SphereGeometry(0.035, 10, 8), new THREE.Matrix4().makeTranslation(x0, 3.06, 0.06));
    }
    gar.add(M.get('paint-cream'), extrudeProfile(PROFILES.cornice(0.12), W), new THREE.Matrix4().makeTranslation(-W / 2, 3.13, 0));
    g1.add(gar.build('garland'));

    // ---- Hanging sign: gilt-framed plum board -----------------------------------------------------------
    const sign = buildHangingSign(kit, {
      armLength: 1.15,
      board: { width: 0.78, height: 0.5, lettering: { text: 'Robes', sub: '& finery', ground: '#4a1240', style: 'gold', wear: 0.08, seed: 'malkin-sign', italic: true }, frame: gold },
      length: 0.62,
    });
    sign.group.position.set(W / 2 - 0.3, 0.55, 0.02);
    g1.add(sign.group);
    animators.push(sign);

    // ---- The salon behind the double doors ---------------------------------------------------------
    const door = built.doors[0];
    const interior = buildMalkinsInterior(kit, kit.useRng('malkins-interior'), door?.leaves ?? [], {
      // The next building down the street (s ≈ 9.2) sits on the inside of the bend: its party
      // wall cuts diagonally into this plot, so the salon's left lining follows it.
      XW: W / 2 - 0.3, left: [-2.6, -2.08], ZB: -DEPTH + 0.3, ZP: -2.15, ZF: -0.3, DX: door?.x ?? 0, VX: 0.95, DW: 0.65, FL: FLOOR, CY: H0 - 0.18,
    });
    house.group.add(interior.group);
    void g2;

    // ---- Swan-neck picture lamps lighting the fascia (one pooled light) ----------------------------
    const lampB = new GeometryBucket();
    const shade = M.glow(0xffd9a0, 2.6);
    for (const x of [-W / 2 + 1.1, 0, W / 2 - 1.1]) {
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(x, 0.32, 0.04), new THREE.Vector3(x, 0.46, 0.22), new THREE.Vector3(x, 0.4, 0.45), new THREE.Vector3(x, 0.26, 0.55)]);
      lampB.add(gold, new THREE.TubeGeometry(curve, 16, 0.014, 6, false));
      lampB.add(gold, new THREE.CylinderGeometry(0.05, 0.05, 0.02, 12).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(x, 0.32, 0.01));
      lampB.add(gold, lathe([[0.02, 0.1], [0.07, 0.04], [0.09, 0], [0.085, -0.01], [0.02, 0.06]], 16), new THREE.Matrix4().makeRotationX(-0.5).setPosition(x, 0.2, 0.58));
      lampB.add(shade, new THREE.SphereGeometry(0.035, 12, 8), new THREE.Matrix4().makeTranslation(x, 0.18, 0.6));
    }
    g1.add(lampB.build('fascia-lamps'));
    interior.lights.push({ position: new THREE.Vector3(0, H0 + 0.1, 0.9), color: new THREE.Color(0xffc890), distance: 6.5, decay: 1.5, intensity: () => 5 });
    // warm lamplight inside the two bow windows (pooled)
    interior.lights.push({ position: new THREE.Vector3(0, FLOOR + 2.0, -0.7), color: new THREE.Color(0xffd0a8), distance: 5, decay: 1.6, intensity: () => 4 });

    mergeStatic(house.group, 'malkins-static');
    return { group: house.group, doors: built.doors, animators, interior };
  },
};

function stuccoTrim(M: Kit['mats']): THREE.Material { return M.tinted('plaster', 0xfff4f8, 'stucco-trim'); }

function defineFlowers(kit: Kit): void {
  const M = kit.mats;
  if (kit.instances.has('mk:flower')) return;
  kit.instances.define('mk:flower', merge(new THREE.SphereGeometry(0.045, 8, 6).scale(1, 0.7, 1).translate(0, 0.16, 0), new THREE.CylinderGeometry(0.005, 0.005, 0.16, 4).translate(0, 0.08, 0)), M.display('plaster', 0.5), false);
  kit.instances.define('mk:leaf', new THREE.IcosahedronGeometry(0.07, 0).scale(1.2, 0.7, 1), M.display('plaster', 0.15), false);
}

/**
 * Blender-modelled exterior (tools/blender/buildings/madam_malkins.py): the Regency bow
 * front, iron balcony, canopy and parapet are shell geometry; dress forms, drapes, flower
 * boxes and the gilt swinging sign are added here.
 */
function buildFromShell(kit: Kit) {
  const rng = kit.useRng('malkins');
  const M = kit.mats;
  const gold = extGold(M);
  const plum = M.get('paint-plum');
  const shell = buildShell(kit, SHELL, {
    fascias: [{ text: "MADAM MALKIN'S", sub: 'Robes & Finery for Every Season', style: 'gold', ground: '#2e0828', wear: 0.02 }],
    doorLeaf: plum,
    interior: 'plaster',
  });
  const group = new THREE.Group();
  group.add(shell.group);
  const animators: Animator[] = [...shell.animators];
  shell.displays.forEach((d, i) => animators.push(...dressMalkinsWindow(kit, d, i, rng, gold)));

  // Flower boxes under the pedimented side windows
  defineFlowers(kit);
  const boxB = new GeometryBucket();
  for (const [name, a] of shell.anchors) {
    if (!name.startsWith('wbox.')) continue;
    const w = Number(a.userData.width ?? 1), { x, y, z } = a.position;
    boxB.box(plum, w, 0.22, 0.26, 0.02, { x, y: y - 0.02, z: z + 0.15 });
    boxB.box(gold, w + 0.02, 0.025, 0.02, 0.005, { x, y: y + 0.06, z: z + 0.285 });
    for (const sx of [-0.35, 0.35]) boxB.box(M.get('iron'), 0.03, 0.18, 0.18, 0.005, { x: x + sx, y: y - 0.18, z: z + 0.08 }, new THREE.Euler(0.6, 0, 0));
    for (let k = 0; k < 10; k++) {
      const fx = x - w / 2 + 0.08 + (k / 9) * (w - 0.16) + rng.range(-0.03, 0.03), fz = z + 0.15 + rng.range(-0.07, 0.07);
      kit.instances.put('mk:leaf', group, { x: fx, y: y + 0.12 + rng.range(0, 0.04), z: fz }, new THREE.Euler(0, rng.range(0, 6), 0), { x: 1, y: 1, z: 1 }, new THREE.Color(0.25, 0.5, 0.2));
      kit.instances.put('mk:flower', group, { x: fx + rng.range(-0.03, 0.03), y: y + 0.08, z: fz + rng.range(-0.03, 0.03) }, new THREE.Euler(rng.range(-0.25, 0.25), 0, rng.range(-0.25, 0.25)), { x: 1, y: rng.range(0.8, 1.3), z: 1 }, new THREE.Color(rng.pick([0xff70b0, 0xffffff, 0xffd040, 0xd070ff, 0xff5070])));
    }
  }
  group.add(boxB.build('window-boxes'));

  const sign = buildHangingSign(kit, {
    armLength: 1.15,
    board: { width: 0.78, height: 0.5, lettering: { text: 'Robes', sub: '& finery', ground: '#4a1240', style: 'gold', wear: 0.08, seed: 'malkin-sign', italic: true }, frame: gold },
    length: 0.62,
  });
  sign.group.position.copy(shell.anchors.get('sign.0')?.position ?? new THREE.Vector3(W / 2 - 0.2, H0 + 0.4, 0.02));
  group.add(sign.group);
  animators.push(sign);

  const door = shell.doors[0];
  const interior = buildMalkinsInterior(kit, kit.useRng('malkins-interior'), door?.leaves ?? [], {
    XW: W / 2 - 0.3, left: [-2.6, -2.08], ZB: -DEPTH + 0.3, ZP: -2.15, ZF: -0.3, DX: door?.x ?? 0, VX: 0.95, DW: 0.65, FL: FLOOR, CY: H0 - 0.18,
  });
  group.add(interior.group);
  interior.lights.push({ position: new THREE.Vector3(0, H0 - 0.3, 1.0), color: new THREE.Color(0xffc890), distance: 6.5, decay: 1.5, intensity: () => 5 });
  interior.lights.push({ position: new THREE.Vector3(0, FLOOR + 2.0, -0.7), color: new THREE.Color(0xffd0a8), distance: 5, decay: 1.6, intensity: () => 4 });

  mergeStatic(group, 'malkins-static');
  return { group, doors: shell.doors, animators, interior };
}
