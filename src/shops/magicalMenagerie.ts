/**
 * Whiskerwood's creature emporium. A sunny mustard-and-emerald front with twin bow
 * windows of cages, perches and a hanging birdcage,  gold lettering on a bottle-green fascia, warm red brick
 * upper storeys with emerald shutters and a ginger cat dozing in a window
 * box, and a gilded birdcage swinging from the sign bracket. Walk in through
 * the double doors (interiors/menagerieInterior.ts).
 */
import * as THREE from 'three';
import { GeometryBucket, buildHangingSign, buildTownhouse, mergeStatic, planShopfront, type Animator, type Kit } from '../architecture/kit';
import { dressWindow } from '../props/dioramas';
import { buildMenagerieInterior } from './interiors/menagerieInterior';
import { fuzzBall } from './interiors/roomKit';
import type { ShopModule } from './index';

const W = 5.5, DEPTH = 8, H0 = 4.0, FLOOR = 0.16;

/** A brass birdcage (origin at the hanging ring, hanging down), with a little bird on its perch. */
function birdcage(kit: Kit, gold: THREE.Material, bird: number, h = 0.42, r = 0.16): THREE.Group {
  const M = kit.mats;
  const g = new THREE.Group();
  const b = new GeometryBucket();
  const by = -h - 0.06;
  b.add(gold, new THREE.TorusGeometry(0.025, 0.005, 6, 14), new THREE.Matrix4().makeTranslation(0, -0.02, 0));
  b.add(gold, new THREE.SphereGeometry(0.02, 10, 8), new THREE.Matrix4().makeTranslation(0, -0.06, 0));
  b.add(gold, new THREE.CylinderGeometry(r + 0.01, r + 0.02, 0.03, 24), new THREE.Matrix4().makeTranslation(0, by + 0.015, 0));
  b.add(gold, new THREE.TorusGeometry(r, 0.006, 6, 28).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, by + h * 0.6, 0));
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(Math.cos(a) * r, by + 0.02, Math.sin(a) * r), new THREE.Vector3(Math.cos(a) * r, by + h * 0.62, Math.sin(a) * r), new THREE.Vector3(Math.cos(a) * r * 0.62, by + h * 0.93, Math.sin(a) * r * 0.62), new THREE.Vector3(0, -0.06, 0)]);
    b.add(gold, new THREE.TubeGeometry(c, 12, 0.004, 4, false));
  }
  b.add(gold, new THREE.CylinderGeometry(0.004, 0.004, 2 * r - 0.02, 5).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, by + 0.15, 0));
  const plume = M.memo(`mm-bird-${bird.toString(16)}`, () => new THREE.MeshStandardMaterial({ color: bird, roughness: 0.6, emissive: bird, emissiveIntensity: 0.3 }));
  b.add(plume, new THREE.SphereGeometry(0.035, 14, 10).scale(0.85, 0.9, 1.3).rotateX(-0.4), new THREE.Matrix4().makeTranslation(0, by + 0.19, 0));
  b.add(plume, new THREE.SphereGeometry(0.025, 14, 10), new THREE.Matrix4().makeTranslation(0, by + 0.235, 0.03));
  b.add(plume, new THREE.ConeGeometry(0.02, 0.06, 6).scale(1.4, 1, 0.3).rotateX(Math.PI / 2 - 0.4), new THREE.Matrix4().makeTranslation(0, by + 0.17, -0.05));
  b.add(M.memo('mm-beak', () => new THREE.MeshStandardMaterial({ color: 0xff8a20, roughness: 0.5, emissive: 0x8a3a00, emissiveIntensity: 0.3 })), new THREE.ConeGeometry(0.008, 0.022, 8).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, by + 0.233, 0.058));
  g.add(b.build('birdcage'));
  return g;
}

export const MAGICAL_MENAGERIE: ShopModule = {
  id: 'magical-menagerie',
  name: "Whiskerwood's Creature Emporium",
  frontage: W,
  depth: DEPTH,
  build({ kit }) {
    const rng = kit.useRng('menagerie');
    const M = kit.mats;
    const mustard = M.tinted('paint-mustard', 0xf2c040, 'mm-mustard');
    const emerald = M.get('paint-emerald');
    const gold = M.memo('mm-ext-gold', () => new THREE.MeshStandardMaterial({ color: 0xf2c04a, metalness: 1, roughness: 0.28, emissive: 0x4a3000, emissiveIntensity: 0.35 }));
    const sf = planShopfront(kit, W, {
      height: H0,
      items: [{ kind: 'bay', width: 1.6, projection: 0.42, panes: [2, 3], facets: 3 }, { kind: 'door', width: 1.2, glazed: true, fanlight: true, openable: true }, { kind: 'bay', width: 1.6, projection: 0.42, panes: [2, 3], facets: 3 }],
      name: "WHISKERWOOD'S", sub: 'Creature Emporium · Familiars & Pets', letterStyle: 'gold', fasciaColor: '#123a24',
      paint: mustard, muntin: emerald, doorLeaf: emerald, floor: FLOOR, wear: 0.03, interiorGlow: 0xffd8a0, interior: 'plaster', fasciaHeight: 0.66,
    });
    const up = (y: number, h: number, n: number, ww: number) => Array.from({ length: n }, (_, i) => ({ kind: 'window' as const, x: (W * (i + 0.5)) / n - ww / 2, y, width: ww, height: h }));
    const house = buildTownhouse(kit, {
      name: 'menagerie', width: W, depth: DEPTH, side: 'brick', trim: emerald,
      storeys: [
        { height: H0, material: mustard, worldSize: 0.9, openings: sf.openings, lean: [0.2, -0.25] },
        { height: 3.2, material: 'brick', worldSize: 0.9, openings: up(0.8, 1.7, 2, 1.1), lean: [0.9, 0.5], band: true },
        { height: 2.8, material: 'brick', worldSize: 0.9, openings: up(0.7, 1.45, 2, 1.0), lean: [1.2, -0.4], band: true },
      ],
      roof: { kind: 'eaves', pitch: 50, dormers: 1, chimneys: [{ x: W / 2 - 0.7, flues: 3 }], trim: emerald },
    });
    const [g0, g1, g2] = house.storeys;
    const built = sf.build(g0);
    const animators: Animator[] = [];

    // ---- Bow windows: menagerie dressing, a hanging birdcage and a heap of puffballs ---------------
    if (!kit.instances.has('mm:puff')) kit.instances.define('mm:puff', fuzzBall(0.07, 2.3, 2), M.display('plaster', 0.7), false);
    built.displays.forEach((d, i) => {
      animators.push(...dressWindow(kit, d, 'menagerie', rng, { glow: 0xffd098 }));
      const { height } = d.bay.displaySize;
      const bc = birdcage(kit, gold, i ? 0x60c8ff : 0xffd030);
      bc.position.set(i ? -0.3 : 0.3, height - 0.02, -0.35);
      d.anchor.add(bc);
      const cols = [0xc070ff, 0xff7ac8, 0xa060f0, 0xff9ae0];
      for (let k = 0; k < 5; k++) {
        const x = (i ? 0.35 : -0.35) + (k % 3) * 0.12 - 0.12, z = -0.12 + Math.floor(k / 3) * -0.12, y = 0.07 + (k > 2 ? 0.0 : 0);
        kit.instances.put('mm:puff', d.anchor, { x, y, z }, new THREE.Euler(0, rng.range(0, 6), 0), { x: 1, y: 0.92, z: 1 }, new THREE.Color(cols[k % cols.length]));
      }
    });

    // ---- Upper floor: emerald shutters, window boxes, a ginger cat dozing among the flowers ---------
    if (!kit.instances.has('mm:flower')) {
      kit.instances.define('mm:flower', new THREE.SphereGeometry(0.045, 8, 6).scale(1, 0.7, 1), M.display('plaster', 0.5), false);
      kit.instances.define('mm:leaf', new THREE.IcosahedronGeometry(0.07, 0).scale(1.2, 0.7, 1), M.display('plaster', 0.15), false);
    }
    const sh = new GeometryBucket();
    const louvre = (cx: number, y0: number, h: number, w: number) => {
      sh.box(emerald, w, h, 0.04, 0.008, { x: cx, y: y0 + h / 2, z: 0.03 });
      for (let k = 0; k < Math.floor(h / 0.09); k++) sh.box(emerald, w - 0.06, 0.02, 0.03, 0.004, { x: cx, y: y0 + 0.07 + k * 0.09, z: 0.06 }, new THREE.Euler(-0.5, 0, 0));
    };
    for (const [g, y, h, ww] of [[g1, 0.8, 1.7, 1.1], [g2, 0.7, 1.45, 1.0]] as const) {
      const b = new GeometryBucket();
      for (let i = 0; i < 2; i++) {
        const cx = -W / 2 + (W * (i + 0.5)) / 2;
        if (g === g1) {
          louvre(cx - ww / 2 - 0.27, y, h, 0.44);
          louvre(cx + ww / 2 + 0.27, y, h, 0.44);
          b.box(emerald, ww + 0.1, 0.22, 0.26, 0.02, { x: cx, y: y - 0.16, z: 0.17 });
          b.box(gold, ww + 0.12, 0.025, 0.02, 0.005, { x: cx, y: y - 0.08, z: 0.305 });
          for (const sx of [-0.4, 0.4]) b.box(M.get('iron'), 0.03, 0.18, 0.18, 0.005, { x: cx + sx * ww, y: y - 0.32, z: 0.1 }, new THREE.Euler(0.6, 0, 0));
          for (let k = 0; k < 11; k++) {
            const x = cx - ww / 2 + 0.05 + (k / 10) * (ww - 0.1);
            if (i === 1 && x > cx - 0.25 && x < cx + 0.3) continue; // room for the cat
            kit.instances.put('mm:leaf', g, { x, y: y - 0.02 + rng.range(0, 0.03), z: 0.17 + rng.range(-0.06, 0.06) }, new THREE.Euler(0, rng.range(0, 6), 0), { x: 1, y: 1, z: 1 }, new THREE.Color(0.25, 0.5, 0.2));
            kit.instances.put('mm:flower', g, { x: x + rng.range(-0.03, 0.03), y: y + 0.05, z: 0.17 + rng.range(-0.05, 0.05) }, new THREE.Euler(0, 0, 0), { x: 1, y: 1, z: 1 }, new THREE.Color(rng.pick([0xff5070, 0xffd040, 0xffffff, 0xff9a30])));
          }
        }
      }
      g.add(b.build('menagerie-boxes'));
    }
    g1.add(sh.build('shutters'));
    // the cat in the right window box (simple, warm and static)
    {
      const cx = W / 4, y = 0.8 - 0.05, fur = M.memo('mm-cat', () => new THREE.MeshStandardMaterial({ color: 0xf09040, roughness: 0.7, emissive: 0xc05a10, emissiveIntensity: 0.25 }));
      const cream = M.memo('mm-cat-bib', () => new THREE.MeshStandardMaterial({ color: 0xfff0e0, roughness: 0.7, emissive: 0x806050, emissiveIntensity: 0.2 }));
      const cb = new GeometryBucket();
      cb.add(fur, new THREE.SphereGeometry(0.13, 20, 14).scale(1.35, 0.68, 0.85), new THREE.Matrix4().makeTranslation(cx, y + 0.085, 0.18));
      cb.add(fur, new THREE.SphereGeometry(0.085, 18, 14), new THREE.Matrix4().makeTranslation(cx + 0.17, y + 0.15, 0.22));
      for (const s of [-1, 1]) cb.add(fur, new THREE.ConeGeometry(0.03, 0.07, 10), new THREE.Matrix4().makeRotationZ(s * 0.3).setPosition(cx + 0.17 + s * 0.048, y + 0.225, 0.22));
      cb.add(cream, new THREE.SphereGeometry(0.03, 12, 8), new THREE.Matrix4().makeTranslation(cx + 0.18, y + 0.125, 0.29));
      const tail = new THREE.CatmullRomCurve3([new THREE.Vector3(cx - 0.15, y + 0.06, 0.18), new THREE.Vector3(cx - 0.24, y + 0.05, 0.3), new THREE.Vector3(cx - 0.26, y - 0.05, 0.345), new THREE.Vector3(cx - 0.25, y - 0.3, 0.345)]);
      cb.add(fur, new THREE.TubeGeometry(tail, 16, 0.022, 8, false));
      cb.add(fur, new THREE.SphereGeometry(0.022, 10, 8), new THREE.Matrix4().makeTranslation(cx - 0.25, y - 0.3, 0.345));
      g1.add(cb.build('window-cat'));
    }

    // ---- Hanging sign: a gilded birdcage ------------------------------------------------------------
    const sign = buildHangingSign(kit, { armLength: 1.05, body: birdcage(kit, gold, 0xff6aa0, 0.5, 0.2), length: 0.65 });
    sign.group.position.set(-W / 2 + 0.35, 0.3, 0.02);
    g1.add(sign.group);
    animators.push(sign);

    // ---- The shop behind the doors -----------------------------------------------------------------
    const door = built.doors[0];
    const interior = buildMenagerieInterior(kit, kit.useRng('menagerie-interior'), door?.leaves ?? [], {
      XW: W / 2 - 0.3, ZB: -DEPTH + 0.3, ZP: -2.15, ZF: -0.3, DX: door?.x ?? 0, VX: 0.9, DW: 0.6, FL: FLOOR, CY: H0 - 0.18,
    });
    house.group.add(interior.group);
    interior.lights.push({ position: new THREE.Vector3(0, H0 - 0.6, 0.9), color: new THREE.Color(0xffc890), distance: 6, decay: 1.5, intensity: () => 4 });
    interior.lights.push({ position: new THREE.Vector3(0, FLOOR + 1.9, -0.6), color: new THREE.Color(0xffd0a0), distance: 4.5, decay: 1.6, intensity: () => 3.2 });

    mergeStatic(house.group, 'menagerie-static');
    return { group: house.group, doors: built.doors, animators, interior };
  },
};
