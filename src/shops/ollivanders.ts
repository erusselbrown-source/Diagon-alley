/**
 * Ollivanders, the wand shop. A narrow, peeling dark-navy front with
 * faded gold-leaf serif lettering over a bowed bay window, a visibly sagging
 * first floor, a steep fretted gable, and a single velvet cushion bearing one
 * wand in the window, with wand boxes stacked to the ceiling behind.
 */
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeometryBucket, buildHangingSign, buildShell, buildTownhouse, hasShell, mergeStatic, planShopfront, sagStorey, type Kit, type PlacedDisplay } from '../architecture/kit';
import { dressWindow } from '../props/dioramas';
import { buildOllivandersInterior } from './interiors/ollivandersInterior';
import type { ShopModule } from './index';

export const OLLIVANDERS: ShopModule = {
  id: 'ollivanders',
  name: 'Ollivanders',
  frontage: 4.4,
  depth: 8,
  build({ kit }) {
    if (hasShell('ollivanders')) return buildFromShell(kit);
    const rng = kit.useRng('ollivanders');
    const M = kit.mats;
    const w = 4.4;
    const navy = M.get('paint-indigo');
    const floor = 0.32;
    const sf = planShopfront(kit, w, {
      height: 3.85,
      items: [{ kind: 'bay', width: 2.35, projection: 0.55, panes: [2, 4], facets: 5 }, { kind: 'door', width: 0.92, glazed: false, openable: true }],
      name: 'OLLIVANDERS', sub: 'Wandmakers of Very Long Standing', letterStyle: 'gold', fasciaColor: '#141d3c',
      paint: navy, muntin: M.tinted('oak', 0x5a5a6a, 'dark-muntin'), floor, wear: 0.48, interiorGlow: 0xffb060, interior: 'oak',
    });
    const house = buildTownhouse(kit, {
      name: 'ollivanders', width: w, depth: 8, side: 'brick', trim: navy,
      storeys: [
        { height: 3.85, material: navy, worldSize: 0.9, openings: sf.openings, lean: [0.4, -0.2] },
        { height: 3.05, material: navy, worldSize: 0.9, lean: [2.2, -1.1], openings: [{ kind: 'window', x: 1.3, y: 0.8, width: 1.8, height: 1.5 }] },
        { height: 2.7, material: navy, worldSize: 0.9, lean: [2.6, 0.9], openings: [{ kind: 'window', x: 0.75, y: 0.75, width: 0.9, height: 1.3 }, { kind: 'boarded', x: 2.75, y: 0.8, width: 0.9, height: 1.2 }] },
      ],
      roof: { kind: 'gable', pitch: 57, chimneys: [{ x: -0.6, zf: 0.78, flues: 2, height: 1.5 }], gableMaterial: navy, gableWorldSize: 0.9, fretwork: true },
    });
    const ground = house.storeys[0];
    const built = sf.build(ground);
    const brass = M.get('brass');
    const bay = built.displays[0];

    windowCushion(kit, built.displays[0]);

    // A little bracket lantern by the door, so the step is warmly lit.
    {
      const lb = new GeometryBucket();
      const lx = w / 2 - 0.14, ly = 2.62, lz = 0.36;
      const scroll = new THREE.CatmullRomCurve3([new THREE.Vector3(lx, ly + 0.3, 0.1), new THREE.Vector3(lx, ly + 0.36, 0.22), new THREE.Vector3(lx, ly + 0.3, lz), new THREE.Vector3(lx, ly + 0.2, lz)]);
      lb.add(M.get('iron'), new THREE.TubeGeometry(scroll, 24, 0.012, 6, false));
      lb.add(M.get('iron'), new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(lx, ly - 0.05, 0.1), new THREE.Vector3(lx, ly + 0.12, 0.2), new THREE.Vector3(lx, ly + 0.3, 0.22)]), 16, 0.009, 6, false));
      lb.box(navy, 0.1, 0.16, 0.04, 0.01, { x: lx, y: ly + 0.1, z: 0.12 });
      lb.add(brass, new THREE.ConeGeometry(0.1, 0.1, 6), new THREE.Matrix4().makeTranslation(lx, ly + 0.15, lz));
      lb.add(brass, new THREE.CylinderGeometry(0.075, 0.06, 0.03, 6), new THREE.Matrix4().makeTranslation(lx, ly - 0.15, lz));
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; lb.add(brass, new THREE.BoxGeometry(0.01, 0.26, 0.01), new THREE.Matrix4().makeTranslation(lx + Math.cos(a) * 0.072, ly - 0.01, lz + Math.sin(a) * 0.072)); }
      lb.add(M.glow(0xffb458, 1.4), new THREE.CylinderGeometry(0.068, 0.056, 0.25, 6, 1, true), new THREE.Matrix4().makeTranslation(lx, ly - 0.01, lz));
      lb.add(M.glow(0xfff0c8, 5), new THREE.SphereGeometry(0.02, 8, 6).scale(1, 1.6, 1), new THREE.Matrix4().makeTranslation(lx, ly - 0.03, lz));
      ground.add(lb.build('olli-door-lantern'));
    }

    // Behind: hundreds of dusty wand boxes on floor-to-ceiling shelves and in precarious towers.
    const animators = dressWindow(kit, bay, 'wands', rng, { noFront: true, glow: 0xffb060 });

    sagStorey(house.storeys[1], w, 3.05, 0.13);

    const sign = buildHangingSign(kit, {
      armLength: 1.0,
      board: { width: 0.62, height: 0.44, lettering: { text: 'Wands', ground: '#121a34', style: 'gold', wear: 0.65, seed: 'olli-sign', italic: true }, frame: navy },
      length: 0.6,
    });
    sign.group.position.set(w / 2 - 0.32, 1.25, 0.02);
    house.storeys[1].add(sign.group);

    // ---- Walk-in shop behind the door ---------------------------------------------
    const d0 = built.doors[0];
    const interior = buildOllivandersInterior(kit, kit.useRng('ollivanders-interior'), { x: d0?.x ?? 1.21, leaves: d0?.leaves ?? [] });
    house.group.add(interior.group);

    mergeStatic(house.group, 'ollivanders-static');
    return { group: house.group, doors: built.doors, animators: [sign, ...animators], interior };
  },
};

/** The window: one wand on a faded purple, gold-piped cushion atop a turned stand. */
function windowCushion(kit: Kit, bay: PlacedDisplay): void {
    // The window: one wand on a faded purple, gold-piped cushion atop a turned stand.
  const M = kit.mats;
    const brass = M.get('brass');
    const velvet = M.tinted('velvet', new THREE.Color(2.1, 1.75, 2.2), 'olli-velvet-window');
    const cushion = new THREE.Group();
    {
      const HX = 0.3, HZ = 0.2;
      let pillow: THREE.BufferGeometry = new THREE.BoxGeometry(HX * 2, 0.12, HZ * 2, 24, 4, 16);
      pillow.deleteAttribute('normal'); pillow.deleteAttribute('uv');
      pillow = mergeVertices(pillow);
      const p = pillow.getAttribute('position') as THREE.BufferAttribute;
      const uv: number[] = [];
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        const nx = x / HX, nz = z / HZ;
        const puff = (1 - nx ** 4) * (1 - nz ** 4);
        let yy = y * (0.3 + 0.7 * puff);
        if (y > 0) yy -= 0.022 * Math.exp(-(x * x + z * z) / 0.004); // centre tuft
        p.setXYZ(i, x * (1 - 0.04 * Math.abs(y) / 0.06), yy, z * (1 - 0.04 * Math.abs(y) / 0.06));
        uv.push(x / 0.4 + 0.5, z / 0.4 + 0.5 + (y > 0 ? 0 : 0.5));
      }
      pillow.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      pillow.computeVertexNormals();
      const pad = new THREE.Mesh(pillow, velvet);
      pad.position.y = 0.355;
      // gold piping round the seam, a button, tassels at the corners
      const rim: THREE.Vector3[] = [];
      for (let i = 0; i <= 64; i++) {
        const a = (i / 64) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
        rim.push(new THREE.Vector3(Math.sign(c) * Math.abs(c) ** 0.25 * HX * 0.985, 0.355, Math.sign(sn) * Math.abs(sn) ** 0.25 * HZ * 0.985));
      }
      const piping = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true), 160, 0.008, 6, true), brass);
      const button = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), brass);
      button.position.set(0, 0.392, 0);
      const stand = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.16, 0], [0.17, 0.03], [0.07, 0.08], [0.05, 0.22], [0.09, 0.27], [0.13, 0.29], [0, 0.29]].map(([x, y]) => new THREE.Vector2(x, y)), 18), M.tinted('oak', 0x8a5a3a, 'olli-stand'));
      cushion.add(stand, pad, piping, button);
      for (const [x, z] of [[-HX, -HZ], [HX, -HZ], [-HX, HZ], [HX, HZ]]) {
        const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.08, 10), brass);
        tassel.position.set(x * 1.02, 0.3, z * 1.02);
        const knot = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 6), brass);
        knot.position.set(x * 1.02, 0.345, z * 1.02);
        cushion.add(tassel, knot);
      }
      // the wand: a turned handle with collars, tapering shaft, a faint warm glint at the tip
      const wand = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.0115, 0], [0.013, 0.012], [0.0135, 0.034], [0.0098, 0.045], [0.012, 0.058], [0.0112, 0.095], [0.0082, 0.105], [0.0078, 0.113], [0.0054, 0.36], [0.0022, 0.372], [0, 0.372]].map(([r, y]) => new THREE.Vector2(r, y)), 12).rotateZ(-Math.PI / 2), M.tinted('oak', 0xb08058, 'olli-window-wand'));
      wand.position.set(-0.17, 0.42, -0.05);
      wand.rotation.set(0, 0.3, 0.035);
      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), M.glow(0xffd88a, 4));
      glint.position.set(0.372, 0, 0);
      wand.add(glint);
      cushion.add(wand);
    }
    cushion.position.set(0, 0, bay.bay.displaySize.depth * 0.35);
    cushion.traverse((o) => { o.castShadow = true; });
    bay.anchor.add(cushion);
}

/** Blender-modelled exterior (tools/blender/buildings/ollivanders.py). */
function buildFromShell(kit: Kit) {
  const rng = kit.useRng('ollivanders');
  const shell = buildShell(kit, 'ollivanders', {
    fascias: [{ text: 'OLLIVANDERS', sub: 'Wandmakers of Very Long Standing', style: 'gold', ground: '#141d3c', wear: 0.48 }],
    doorLeaf: kit.mats.get('paint-indigo'),
  });
  const group = new THREE.Group();
  group.add(shell.group);
  const bay = shell.displays[0];
  windowCushion(kit, bay);
  const animators = [...shell.animators, ...dressWindow(kit, bay, 'wands', rng, { noFront: true, glow: 0xffb060 })];
  const d0 = shell.doors[0];
  const interior = buildOllivandersInterior(kit, kit.useRng('ollivanders-interior'), { x: d0?.x ?? 1.21, leaves: d0?.leaves ?? [] });
  group.add(interior.group);
  mergeStatic(group, 'ollivanders-static');
  return { group, doors: shell.doors, animators, interior };
}
