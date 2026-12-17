/**
 * Procedurally varied filler shops built entirely from the architecture kit.
 * Twelve trades, each with two possible names, themed window displays, a
 * palette and lettering style; every building varies storeys, walling
 * (brick / Tudor half-timber / painted stucco), jetties, upper windows,
 * optional upper bow window, roof type, dormers, chimneys and signage.
 */
import * as THREE from 'three';
import {
  GeometryBucket, buildBayWindow, buildHangingSign, buildShell, buildTownhouse, hasShell, shellId, chamferBox, mergeStatic, planShopfront,
  type Animator, type ChimneySpec, type Kit, type LetterStyle, type ShopfrontItem, type StoreySpec, type WallOpening,
} from '../architecture/kit';
import type { SeededRandom } from '../core/random';
import type { MaterialId } from '../materials';
import { propKind, trunkStack, type DisplayTheme } from '../props/displays';
import { dressWindow } from '../props/dioramas';
import type { ShopBuild, ShopModule } from './index';

export interface Trade {
  id: string;
  names: [string, string];
  sub: string;
  sign: string;
  theme: DisplayTheme;
  paints: MaterialId[];
  fascia: string[];
  letter: LetterStyle;
  awning?: [string, string];
}

export const TRADES: Trade[] = [
  { id: 'apothecary', names: ['Nettle & Gall Apothecary', "Mr Mulpepper's Apothecary"], sub: 'Ingredients · Remedies · Rare Roots', sign: 'Apothecary', theme: 'apothecary', paints: ['paint-teal', 'paint-emerald'], fascia: ['#0f3a36', '#123a22'], letter: 'gold' },
  { id: 'robes', names: ["Hemlock & Hem Tailoring", "Twilfitt & Tatting's"], sub: 'Robes · Cloaks · Hats', sign: 'Robes', theme: 'robes', paints: ['paint-plum', 'paint-violet'], fascia: ['#3a1226', '#2a1240'], letter: 'gold' },
  { id: 'quidditch', names: ['Broomstix', 'The Seeker’s Shed'], sub: 'Brooms · Balls · Team Robes', sign: 'Quidditch', theme: 'quidditch', paints: ['paint-emerald', 'paint-mustard'], fascia: ['#143a24', '#6a4e10'], letter: 'cream' },
  { id: 'owls', names: ['The Owlery Mews', 'Perch & Plume'], sub: 'Tawny · Screech · Barn · Brown · Snowy', sign: 'Owls', theme: 'owls', paints: ['paint-ochre', 'paint-charcoal'], fascia: ['#2a2622', '#5a4214'], letter: 'gold' },
  { id: 'icecream', names: ["Florean Fortescue's Ice Cream Parlour", "Fortescue's Sundae Salon"], sub: 'Ices · Sundaes · Sherbets', sign: 'Ices', theme: 'icecream', paints: ['paint-cream', 'paint-magenta'], fascia: ['#f1e6cc', '#5a0e36'], letter: 'black', awning: ['#e8577f', '#f6ecd8'] },
  { id: 'cauldrons', names: ["Potage's Cauldron Shop", 'Cauldrons of Every Size'], sub: 'Pewter · Brass · Copper · Collapsible', sign: 'Cauldrons', theme: 'cauldrons', paints: ['paint-charcoal', 'paint-oxblood'], fascia: ['#1d1f22', '#3a0d10'], letter: 'gold' },
  { id: 'quills', names: ['Scribbulus Writing Implements', "Amanuensis Quills"], sub: 'Quills · Inks · Parchment', sign: 'Quills', theme: 'quills', paints: ['paint-indigo', 'paint-cream'], fascia: ['#121a38', '#efe4c8'], letter: 'gold' },
  { id: 'menagerie', names: ['Wicker & Whisker Pets', 'Creatures Great & Small'], sub: 'Familiars · Feed · Cages', sign: 'Menagerie', theme: 'menagerie', paints: ['paint-teal', 'paint-mustard'], fascia: ['#0e2e2e', '#5c4810'], letter: 'cream' },
  { id: 'sweets', names: ["Sugarplum's Sweet Shop", 'The Fizzing Whizzbee'], sub: 'Bonbons · Toffees · Sherbet Lemons', sign: 'Sweets', theme: 'sweets', paints: ['paint-magenta', 'paint-cream'], fascia: ['#6a0f44', '#3e0a2c'], letter: 'cream', awning: ['#b23c8a', '#f8eedc'] },
  { id: 'curios', names: ['Curiosities & Oddments', "Mr Pinchbeck's Junk Shop"], sub: 'Bought · Sold · Not Asked About', sign: 'Curios', theme: 'curios', paints: ['paint-charcoal', 'paint-ochre'], fascia: ['#201c1a', '#4a3a14'], letter: 'gold' },
  { id: 'tea', names: ['The Copper Kettle Tea Rooms', "Madam Puddingfoot's Tea Shop"], sub: 'Teas · Cakes · Tea-Leaf Readings', sign: 'Tea', theme: 'tea', paints: ['paint-cream', 'paint-emerald'], fascia: ['#efe4c8', '#173a26'], letter: 'black', awning: ['#2f6a4a', '#f2ead6'] },
  { id: 'jokes', names: ['Gambol & Japes Joke Shop', 'Dr Filibuster’s Fireworks'], sub: 'Fireworks · Pranks · Wheezes', sign: 'Jokes', theme: 'jokes', paints: ['paint-mustard', 'paint-violet'], fascia: ['#6a4e10', '#2a1240'], letter: 'cream' },
];

export interface FillerOptions {
  trade: Trade;
  nameIndex: 0 | 1;
  frontage: number;
  depth?: number;
  seed: string;
}

export function createFiller(o: FillerOptions): ShopModule {
  const name = o.trade.names[o.nameIndex];
  return {
    id: `filler:${o.seed}`,
    name,
    frontage: o.frontage,
    depth: o.depth ?? 7.5,
    build({ kit }) {
      const sid = shellId(name);
      if (hasShell(sid)) return buildFillerShell(kit, o, name, sid);
      return buildFiller(kit, o, name);
    },
  };
}

type Style = 'brick' | 'tudor' | 'magpie' | 'stucco' | 'brick-tudor';

/** Opening plan for one upper storey (facade x from the left edge). */
function upperOpenings(rng: SeededRandom, w: number, h: number, style: Style, top: boolean): { openings: WallOpening[]; windows: WallOpening[] } {
  const openings: WallOpening[] = [];
  const timbered = style === 'tudor' || style === 'magpie' || style === 'brick-tudor';
  const n = Math.max(1, Math.min(5, Math.round(w / (timbered ? 2.0 : 1.75))));
  const slot = (w - 0.5) / n;
  const ww = timbered ? Math.min(slot - 0.38, rng.range(0.9, 1.25)) : Math.min(slot - 0.42, rng.range(0.78, 0.98));
  const hh = timbered ? Math.min(h - 1.25, rng.range(1.05, 1.3)) : Math.min(h - 1.15, top ? rng.range(1.1, 1.3) : rng.range(1.45, 1.7));
  const y0 = timbered ? rng.range(0.82, 0.95) : rng.range(0.78, 0.9);
  for (let k = 0; k < n; k++) {
    const cx = 0.25 + slot * (k + 0.5) + rng.range(-0.05, 0.05);
    const wk = Math.max(0.5, ww + rng.range(-0.05, 0.05));
    const kind = rng.chance(timbered ? 0.03 : 0.08) ? 'blind' : rng.chance(0.04) ? 'boarded' : 'window';
    openings.push({ kind, x: cx - wk / 2, y: y0 + rng.range(-0.05, 0.05), width: wk, height: hh + rng.range(-0.06, 0.04) });
  }
  return { openings, windows: openings.filter((o) => o.kind === 'window') };
}

/**
 * Blender-modelled filler (tools/blender/buildings/<shellId(name)>.py): the shell
 * carries the architecture; the trade supplies lettering, themed windows and signs.
 * A `display.N` anchor may override the theme with its own `theme` prop.
 */
function buildFillerShell(kit: Kit, o: FillerOptions, name: string, sid: string): ShopBuild {
  const rng = kit.useRng(o.seed);
  const t = o.trade;
  const ground = t.fascia[o.nameIndex] ?? t.fascia[0];
  const shell = buildShell(kit, sid, {
    fascias: [{ text: name.toUpperCase(), sub: t.sub, style: t.letter, ground }, { text: t.sign, style: t.letter, ground }],
  });
  const animators: Animator[] = [...shell.animators];
  shell.displays.forEach((d, i) => animators.push(...dressWindow(kit, d, (d.theme as DisplayTheme | undefined) ?? t.theme, rng, {
    floatingBroom: t.id === 'quidditch' && i === 0, glow: d.glow ? new THREE.Color(d.glow).getHex() : undefined,
  })));
  const group = new THREE.Group();
  group.add(shell.group);
  mergeStatic(group, `${o.seed}-static`);
  return { group, doors: shell.doors, animators };
}

function buildFiller(kit: Kit, o: FillerOptions, name: string): ShopBuild {
  const rng = kit.useRng(o.seed);
  const M = kit.mats;
  const w = o.frontage;
  const depth = o.depth ?? 7.5;
  const t = o.trade;
  const paint = rng.pick(t.paints);
  const fasciaColor = rng.pick(t.fascia);
  const style: Style = rng.pick(['brick', 'brick', 'tudor', 'tudor', 'tudor', 'stucco', 'stucco', 'brick-tudor', 'magpie'] as const);
  const timbered = style === 'tudor' || style === 'magpie' || style === 'brick-tudor';
  const nUp = w < 3.2 ? rng.int(2, 3) : rng.pick([2, 3, 3, 3, 4]);
  const steps = rng.int(1, 2);
  const floor = steps * 0.16;

  // Shopfront layout scaled to the frontage
  const items: ShopfrontItem[] =
    w < 3.4 ? [{ kind: 'door', width: 0.95 }, { kind: 'window', width: 1, panes: [2, 3] }]
      : w < 5.2 ? (rng.chance(0.5) ? [{ kind: 'bay', width: 2, panes: [2, 3] }, { kind: 'door' }] : [{ kind: 'door' }, { kind: 'window', width: 2, panes: [3, 3] }])
        : w < 7.2 ? (rng.chance(0.5) ? [{ kind: 'window', width: 1.6 }, { kind: 'door' }, { kind: 'window', width: 1.6 }] : [{ kind: 'bay', width: 2.6, facets: 5 }, { kind: 'door', fanlight: true }])
          : [{ kind: 'bay', width: 2.4 }, { kind: 'door', fanlight: rng.chance(0.5) }, { kind: 'bay', width: 2.4 }];
  const groundH = rng.range(3.7, 4.05);
  const sf = planShopfront(kit, w, {
    height: groundH, items, name, sub: w > 5.5 ? t.sub : undefined, letterStyle: t.letter, fasciaColor, paint,
    floor, wear: rng.range(0.15, 0.5), interiorGlow: rng.pick([0xffb066, 0xffc27a, 0xffa860]),
  });

  // ---- Walling (a small fixed palette so materials — and draw calls — are shared street-wide)
  const brickTint = rng.pick(BRICK_TINTS);
  const brick = M.tinted('brick', brickTint);
  const limewash = M.tinted('plaster', rng.pick(LIMEWASH), 'limewash');
  const stucco = M.tinted('plaster', rng.pick(STUCCO), 'stucco');
  const upperMat = style === 'brick' ? brick : style === 'stucco' ? stucco : limewash;
  const upperWS = style === 'brick' ? M.worldSize('brick') : M.worldSize('plaster');
  const groundMat = style === 'brick' || style === 'brick-tudor' ? brick : style === 'stucco' ? stucco : M.tinted('plaster', 0xd8d0c0, 'ground');
  // Honey-toned oak framing (sometimes painted in the shop colour; a rare dark "magpie" house for contrast).
  const honey = M.tinted('oak', 0xffd49a, 'honey');
  const timberMat = style === 'magpie' ? M.get('paint-charcoal') : rng.chance(0.25) ? M.get(paint) : honey;

  // ---- Storeys: jetties and a compounding lean toward the street, capped so the
  // street's sky never closes completely (≤ ~2.5 m of overhang at the eaves).
  const rollDir = rng.chance(0.5) ? -1 : 1;
  const storeys: StoreySpec[] = [{
    height: groundH, material: groundMat, worldSize: style === 'brick' || style === 'brick-tudor' ? M.worldSize('brick') : upperWS,
    openings: sf.openings, lean: [rng.range(0.3, 0.8), rng.range(-0.15, 0.15)],
  }];
  const windowsByStorey: WallOpening[][] = [[]];
  let reach = 0, tilt = THREE.MathUtils.degToRad(storeys[0].lean![0] * 0.3);
  const oriel = w > 4.0 && rng.chance(timbered ? 0.5 : 0.35) ? rng.int(1, Math.min(2, nUp - 1)) : 0;
  for (let i = 0; i < nUp; i++) {
    const top = i === nUp - 1;
    const h = rng.range(2.75, 3.15) - i * 0.08;
    let jetty = timbered ? rng.range(0.3, 0.52) : style === 'stucco' && i === 0 && rng.chance(0.4) ? 0.14 : 0;
    let pitch = timbered ? rng.range(1.2, 2.4) : rng.range(0.5, 1.3);
    // Budget the overhang: jetties + lean displacement of this storey's head.
    const extra = jetty + h * Math.sin(tilt + THREE.MathUtils.degToRad(pitch));
    if (reach + extra > 2.5) { jetty *= 0.4; pitch *= 0.3; }
    tilt += THREE.MathUtils.degToRad(pitch);
    reach += jetty + h * Math.sin(tilt);
    let { openings, windows } = upperOpenings(rng, w, h, style, top);
    if (i + 1 === oriel) {
      // An oriel window on carved brackets replaces the middle of this storey's fenestration.
      openings = openings.filter((op) => op.x + op.width < w / 2 - 1.25 || op.x > w / 2 + 1.25);
      openings.push({ kind: 'void', x: w / 2 - 1.1, y: 0.75, width: 2.2, height: 1.55 });
      windows = openings.filter((op) => op.kind === 'window');
    }
    windowsByStorey.push(windows);
    storeys.push({
      height: h, material: style === 'brick-tudor' ? limewash : upperMat, worldSize: upperWS, openings,
      jetty, timber: timbered, timberMaterial: timberMat,
      lean: [pitch, rollDir * rng.range(0, 0.22)],
    });
  }

  // ---- Roof: tall front gables on narrow houses, eaves with dormers on wide ones
  const gable = w < 6.6 && rng.chance(timbered ? 0.7 : 0.45);
  const chimneys: ChimneySpec[] = gable
    ? [{ x: rng.range(-0.25, 0.25) * w, zf: rng.range(0.6, 0.85), flues: rng.int(2, 4), height: rng.range(1.3, 2.4) }]
    : [
      { x: (rng.chance(0.5) ? -1 : 1) * (w / 2 - 0.55), zf: rng.range(0.35, 0.6), flues: rng.int(2, 5), height: rng.range(1.2, 2.6) },
      ...(w > 4.2 && rng.chance(0.55) ? [{ x: rng.range(-0.2, 0.2) * w, zf: rng.range(0.55, 0.75), flues: rng.int(1, 3), height: rng.range(0.9, 1.9) }] : []),
    ];
  const house = buildTownhouse(kit, {
    name: o.seed, width: w, depth, storeys,
    side: style === 'brick' || style === 'brick-tudor' ? brick : 'brick',
    trim: M.get(paint),
    roof: {
      kind: gable ? 'gable' : 'eaves', pitch: gable ? rng.range(52, 62) : rng.range(45, 56),
      overhang: gable ? 0.22 : 0.32,
      dormers: gable ? 0 : w > 5.2 ? rng.int(1, 2) : w > 3.6 ? rng.int(0, 1) : 0,
      chimneys,
      gableMaterial: timbered ? limewash : upperMat, gableWorldSize: upperWS,
      gableTimber: timbered ? timberMat : undefined,
      fretwork: rng.chance(0.6),
    },
  });

  const ground = house.storeys[0];
  const built = sf.build(ground);
  const animators: Animator[] = [];
  built.displays.forEach((d, i) => animators.push(...dressWindow(kit, d, t.theme, rng, { floatingBroom: t.id === 'quidditch' && i === 0 })));

  // ---- Upper-storey dressing: oriel, shutters, window boxes, tie-rod anchors
  if (oriel) {
    const bay = buildBayWindow({
      width: 2.2, height: 1.45, projection: 0.5, sill: 0, facets: 5, panes: [2, 3], frame: M.get(paint), glass: M.get('glass'),
      stone: timbered ? M.get('oak') : M.get('sandstone'), interior: M.interior('plaster', 0xffb878, 0.45), corbels: 3, corbelMaterial: M.get('oak'),
    });
    bay.group.position.set(0, 0.8, 0);
    house.storeys[oriel].add(bay.group);
  }
  const shutters = !timbered && rng.chance(0.55) ? M.get(rng.pick(['paint-emerald', 'paint-indigo', 'paint-oxblood', paint] as const)) : null;
  const boxes = rng.chance(0.7);
  const flowers = [M.get('paint-magenta'), M.get('paint-mustard'), M.get('paint-cream')];
  const leaves = M.get('paint-emerald');
  for (let i = 1; i < house.storeys.length; i++) {
    const anchor = new GeometryBucket();
    for (const win of windowsByStorey[i]) {
      const cx = win.x + win.width / 2 - w / 2;
      if (shutters) {
        // Louvred shutters folded back against the wall either side of the window.
        for (const sx of [-1, 1]) {
          const sw = win.width / 2 - 0.02;
          const ang = sx * rng.range(0.05, 0.3);
          const hx = cx + sx * (win.width / 2 + 0.1);
          const m = new THREE.Matrix4().makeTranslation(hx, win.y + win.height / 2 + 0.03, 0.03)
            .multiply(new THREE.Matrix4().makeRotationY(ang))
            .multiply(new THREE.Matrix4().makeTranslation(sx * sw / 2, 0, 0.018));
          anchor.add(shutters, chamferBox(sw, win.height, 0.035, 0.008), m);
          for (let k = 1; k < 3; k++) anchor.add(shutters, chamferBox(sw - 0.06, 0.05, 0.025, 0.006), m.clone().multiply(new THREE.Matrix4().makeTranslation(0, -win.height / 2 + (win.height * k) / 3, 0.025)));
        }
      }
      if (boxes && i < house.storeys.length - 1 && rng.chance(0.75)) {
        const bw = win.width + 0.08;
        anchor.box(M.get('oak'), bw, 0.17, 0.2, 0.015, { x: cx, y: win.y - 0.22, z: 0.11 }, undefined, M.worldSize('oak'));
        for (let k = 0; k < Math.round(bw / 0.09); k++) {
          const fx = cx - bw / 2 + 0.05 + k * 0.09 + rng.range(-0.02, 0.02);
          const r = rng.range(0.045, 0.075);
          anchor.add(rng.chance(0.55) ? leaves : rng.pick(flowers), new THREE.IcosahedronGeometry(r, 0), new THREE.Matrix4().makeTranslation(fx, win.y - 0.12 + rng.range(0, 0.06), 0.11 + rng.range(-0.06, 0.06)));
        }
      }
    }
    // Iron tie-rod anchor plates at each floor line on masonry
    if (!timbered && style !== 'stucco' && rng.chance(0.6)) {
      for (const sx of [-1, 1]) {
        const x = sx * (w / 2 - 0.45);
        const rot = rng.range(-0.3, 0.3);
        anchor.box(M.get('iron'), 0.42, 0.04, 0.03, 0.008, { x, y: 0.45, z: 0.015 }, new THREE.Euler(0, 0, Math.PI / 4 + rot));
        anchor.box(M.get('iron'), 0.42, 0.04, 0.03, 0.008, { x, y: 0.45, z: 0.015 }, new THREE.Euler(0, 0, -Math.PI / 4 + rot));
        anchor.add(M.get('iron'), new THREE.CylinderGeometry(0.035, 0.035, 0.05, 8).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(x, 0.45, 0.04));
      }
    }
    house.storeys[i].add(anchor.build(`filler-dress-${i}`));
  }

  // Awning for parlours and tea rooms
  if (t.awning) ground.add(stripedAwning(kit, w - 0.7, t.awning, groundH - 1.0));

  // Swinging bracket sign on the first floor (clear of the gas lamps below)
  if (rng.chance(0.8) && house.storeys[1]) {
    const sign = buildHangingSign(kit, {
      armLength: 0.95,
      board: { width: 0.7, height: 0.48, lettering: { text: t.sign, ground: fasciaColor, style: t.letter, wear: 0.3, seed: `${o.seed}-sign` }, frame: M.get(paint) },
    });
    const sx = rng.chance(0.5) ? -1 : 1;
    sign.group.position.set(sx * (w / 2 - 0.3), 1.3, 0.02);
    house.storeys[1].add(sign.group);
    animators.push(sign);
  }

  // A little street clutter by the door
  const door = built.doors[0];
  if (door && t.id === 'cauldrons') for (let k = 0; k < 3; k++) kit.instances.put(propKind(kit, 'cauldron'), ground, { x: door.x + (door.x > 0 ? -1 : 1) * (0.9 + k * 0.45), y: 0, z: 0.35 }, new THREE.Euler(0, rng.range(0, 6), 0), { x: 1.4, y: 1.4, z: 1.4 }, new THREE.Color(0x343436));
  if (door && t.id === 'curios') trunkStack(kit, ground, door.x + (door.x > 0 ? -1.1 : 1.1), 0, 0.4, 2, rng, 0.7);

  mergeStatic(house.group, `${o.seed}-static`);
  return { group: house.group, doors: built.doors, animators };
}

const BRICK_TINTS = [0xffffff, 0xffd8c0, 0xf0b090, 0xe8c8a8];
const LIMEWASH = [0xfff0d8, 0xf8e4c0, 0xfce8cc];
const STUCCO = [0xffe8c0, 0xe0f0d8, 0xf8dce0, 0xdce4f8];

/** Sloped, striped canvas awning with a scalloped valance. */
export function stripedAwning(kit: Kit, width: number, [c1, c2]: [string, string], y: number): THREE.Group {
  const key = `awning:${c1}:${c2}`;
  const mat = kit.mats.memo(key, () => {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 64;
    const g = cv.getContext('2d')!;
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? c2 : c1; g.fillRect(i * 32, 0, 32, 64); }
    g.fillStyle = 'rgba(30,20,10,0.18)';
    for (let i = 0; i < 300; i++) g.fillRect(Math.random() * 256, Math.random() * 64, 2, 1);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, side: THREE.DoubleSide });
  }) as THREE.MeshStandardMaterial;
  const group = new THREE.Group();
  const reach = 1.1, drop = 0.55;
  const slope = new THREE.PlaneGeometry(width, Math.hypot(reach, drop), 1, 1);
  const uv = slope.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * width / 0.5);
  const m1 = new THREE.Mesh(slope, mat);
  m1.rotation.x = -Math.PI / 2 + Math.atan2(drop, reach);
  m1.position.set(0, y - drop / 2, reach / 2);
  const val = new THREE.Shape();
  val.moveTo(-width / 2, 0); val.lineTo(width / 2, 0);
  const k = Math.round(width / 0.25);
  for (let i = k; i >= 0; i--) { const x = -width / 2 + (width * i) / k; val.lineTo(x, -0.14 - (i % 2 ? 0.05 : 0)); }
  val.lineTo(-width / 2, 0);
  const vg = new THREE.ShapeGeometry(val);
  const vuv = vg.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < vuv.count; i++) vuv.setXY(i, vuv.getX(i) / 0.5, 0.5);
  const m2 = new THREE.Mesh(vg, mat);
  m2.position.set(0, y - drop, reach);
  for (const m of [m1, m2]) { m.castShadow = true; group.add(m); }
  // iron arms
  const iron = kit.mats.get('iron');
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, Math.hypot(reach, drop), 6), iron);
    arm.position.set(sx * (width / 2 - 0.05), y - drop / 2 - 0.02, reach / 2);
    arm.rotation.x = Math.PI / 2 - Math.atan2(drop, reach);
    group.add(arm);
  }
  return group;
}
