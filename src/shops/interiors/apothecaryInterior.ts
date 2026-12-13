/**
 * The walk-in shop of Mortlake & Pipp, apothecary — cluttered and mysterious,
 * but warmly lit by a crackling hearth, oil lanterns and glowing jars.
 *
 * Room (shop-local metres): x ∈ [−2.45, 2.45], z ∈ [−7.7, −2.15], floor 0.32,
 * entered through a short vestibule on the right. Warm sandstone flags,
 * limewashed walls over dark oak, exposed ceiling beams hung with dried
 * herbs and garlic, a brick hearth with a bubbling cauldron on a tripod.
 *
 * Fixtures: teal-painted shelving crammed with jars, bottles and carboys of
 * murky glowing liquids (specimen jars with things floating in them), a wall
 * of tiny labelled drawers, open barrels of ingredients, a counter with a big
 * brass scale, a pestle that grinds by itself and a pickled specimen, and the
 * skeleton of a four-winged sky-serpent hanging from the beams.
 *
 * Things to do (cast at them with the wand):
 *  1  Cauldron — bubbles up and changes colour (steam follows)
 *  2  Jar shelves — every jar flares with light
 *  3  Pickled specimen — twitches and opens an eye
 *  4  Brass scale — tips and rocks
 *  5  Sky-serpent skeleton — rattles and clacks its jaw
 *  6  Mortar & pestle — grinds furiously
 *  7  Barrel of glow-grubs — they light up
 *  ★  Golden Ducks hidden around the shop
 */
import * as THREE from 'three';
import { GeometryBucket, PROFILES, extrudeProfile, type Kit } from '../../architecture/kit';
import type { SeededRandom } from '../../core/random';
import { createSteam } from '../../fx/steam';
import type { ShopInterior } from '../interior';
import {
  C, Room, V3, at, canvasTexture, flagstoneTexture, labelTexture, lathe, merge, tiledPlane,
  type Run, type RoomDims,
} from './roomKit';

/** Murky-but-glowing potion colours. */
const MURK = [0x5aa040, 0xc06a20, 0x7a3a8a, 0x2a8a7a, 0xb03050, 0xc0a030, 0x406ab0, 0x8a5a2a, 0x60b090, 0xd06080, 0x9070c0, 0x70902a];
const HERBS = [0x6a7a3a, 0x8a8a4a, 0x7a5a8a, 0xa08a4a, 0x5a6a2a, 0x9a6a3a];

/** Tiny drawer-label texture: a grid of cream cards with scribbled names. */
function drawerTexture(seed: number): THREE.CanvasTexture {
  const S = 256, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = '#3a2414'; g.fillRect(0, 0, S, S);
  const names = ['Wormwood', 'Glimmerroot', 'Hushmoss', 'Puffcap', 'Comet Dust', 'Whistlebark', 'Sprite Salt', 'Rue', 'Dragonsnap', 'Nettles', 'Starwort', 'Owlfeather', 'Mallow', 'Galingale', 'Toadstool', 'Honeyburr'];
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const x = i * 64, y = j * 64;
    g.fillStyle = '#6a3e22'; g.fillRect(x + 3, y + 3, 58, 58);
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x + 3, y + 59, 58, 2);
    g.fillStyle = '#efe0bc'; g.fillRect(x + 12, y + 12, 40, 16);
    g.strokeStyle = '#b08a3a'; g.lineWidth = 1.5; g.strokeRect(x + 11, y + 11, 42, 18);
    g.fillStyle = '#3a2010'; g.font = 'italic 8px Georgia, serif'; g.textAlign = 'center';
    g.fillText(names[(i * 4 + j + seed) % names.length], x + 32, y + 23);
    g.fillStyle = '#e8c060'; g.beginPath(); g.arc(x + 32, y + 44, 5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#8a6020'; g.beginPath(); g.arc(x + 32, y + 45, 2.5, 0, Math.PI * 2); g.fill();
  }
  return canvasTexture(c);
}

export function buildApothecaryInterior(kit: Kit, rng: SeededRandom, doorLeaves: THREE.Object3D[], dims: RoomDims): ShopInterior {
  const M = kit.mats;
  const room = new Room(kit, 'apothecary-interior', dims);
  const { XW, ZB, ZP, FL, CY } = dims;
  const P = <T,>(a: readonly T[]) => rng.pick(a);

  // ---- Materials -----------------------------------------------------------------
  const oak = M.get('oak'), brass = M.get('brass'), iron = M.get('iron');
  const teal = M.memo('ap-teal', () => { const m = M.get('paint-teal').clone(); m.emissive = new THREE.Color(0x1a5a5a); m.emissiveMap = m.map; m.emissiveIntensity = 0.25; m.name = 'ap-teal'; return m; });
  const darkOak = M.memo('ap-dark-oak', () => { const m = M.get('oak').clone(); m.color.set(0x8a6040); m.emissive = new THREE.Color(0x5a3018); m.emissiveMap = m.map; m.emissiveIntensity = 0.18; m.name = 'ap-dark-oak'; return m; });
  const floorMat = new THREE.MeshStandardMaterial({ map: flagstoneTexture('apothecary-flags'), roughness: 0.75, emissive: 0xffc890, emissiveIntensity: 0.06 });
  floorMat.emissiveMap = floorMat.map; floorMat.name = 'ap-floor';
  const limewash = M.memo('ap-limewash', () => { const m = M.get('plaster').clone(); m.color.set(0xf2d8b0); m.emissive = new THREE.Color(0xffd0a0); m.emissiveMap = m.map; m.emissiveIntensity = 0.16; m.name = 'ap-limewash'; return m; });
  const ceilMat = M.memo('ap-ceiling', () => { const m = M.get('plaster').clone(); m.color.set(0xe8d0b0); m.emissive = new THREE.Color(0xffc890); m.emissiveMap = m.map; m.emissiveIntensity = 0.12; m.name = 'ap-ceiling'; return m; });
  const brick = M.memo('ap-brick', () => { const m = M.get('brick').clone(); m.color.set(0xf0b090); m.emissive = new THREE.Color(0x8a3a1a); m.emissiveMap = m.map; m.emissiveIntensity = 0.2; m.name = 'ap-brick'; return m; });
  const bone = M.memo('ap-bone', () => new THREE.MeshStandardMaterial({ color: 0xe6d8b8, roughness: 0.7, emissive: 0x6a5a40, emissiveIntensity: 0.12 }));
  const glossy = M.memo('ap-glossy', () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, metalness: 0 }));
  const jarGlass = M.displayFrom('ap-glass', glossy, 1.0);

  room.shell({
    floor: floorMat, floorTile: 2.0, paper: limewash, paperTile: 1.5, wainscot: darkOak, panel: darkOak, dado: 0.9,
    rail: oak, skirting: darkOak, cornice: darkOak, ceiling: ceilMat, ceilingTile: 1.5, partition: teal,
  });
  const rLeft = room.walls.left!, rBack = room.walls.back!, rRight = room.walls.right!, rPartL = room.walls.partL!;

  // ---- Instanced kinds -------------------------------------------------------------
  const inst = room.inst;
  inst.define('bottle', lathe([[0, 0], [0.42, 0], [0.5, 0.06], [0.5, 0.55], [0.22, 0.72], [0.17, 0.9], [0.22, 0.93], [0.2, 1], [0, 1]], 14), jarGlass);
  inst.define('jar', lathe([[0, 0], [0.44, 0], [0.5, 0.08], [0.5, 0.8], [0.4, 0.9], [0.42, 1], [0, 1]], 16), jarGlass);
  inst.define('flask', lathe([[0, 0], [0.18, 0.02], [0.42, 0.14], [0.5, 0.32], [0.42, 0.52], [0.16, 0.66], [0.12, 0.95], [0.16, 1], [0, 1]], 16), jarGlass);
  inst.define('cork', new THREE.CylinderGeometry(0.5, 0.42, 1, 10), M.display('oak', 0.35));
  inst.define('label', new THREE.PlaneGeometry(1, 1), M.displayFrom('ap-label', M.memo('ap-label-base', () => new THREE.MeshStandardMaterial({ map: labelTexture(['~'], { w: 64, h: 64, ground: '#efe0bc', ink: '#5a3010', accent: '#8a5a2a' }), roughness: 0.9 })), 0.35));
  const bundleGeo = merge(
    new THREE.ConeGeometry(0.07, 0.34, 9, 1, true).rotateX(Math.PI).translate(0, -0.2, 0),
    new THREE.CylinderGeometry(0.02, 0.02, 0.06, 8).translate(0, -0.03, 0),
    new THREE.CylinderGeometry(0.003, 0.003, 0.12, 4).translate(0, 0.06, 0),
  );
  inst.define('bundle', bundleGeo, M.displayFrom('ap-herb', M.memo('ap-herb-base', () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, side: THREE.DoubleSide })), 0.35));
  inst.define('garlic', merge(new THREE.SphereGeometry(0.035, 10, 8).scale(1, 0.85, 1), new THREE.ConeGeometry(0.012, 0.04, 6).translate(0, 0.045, 0)), M.display('plaster', 0.4));

  // ---- Shelving helper (teal joinery, brass rails, stocked with glass) ----------------------------
  const bottles: { p: THREE.Vector3 }[] = [];
  const shelving = (r: Run, u0: number, u1: number, y0: number, y1: number, d: number, rows: number, big = false) => {
    const sb = new GeometryBucket();
    const L = u1 - u0, rowH = (y1 - y0) / rows;
    sb.box(darkOak, L, y1 - y0, 0.02, 0.004, { x: u0 + L / 2, y: (y0 + y1) / 2, z: 0.012 });
    for (let k = 0; k <= rows; k++) {
      sb.box(teal, L + 0.04, 0.035, d, 0.008, { x: u0 + L / 2, y: y0 + k * rowH, z: d / 2 });
      if (k < rows) sb.box(brass, L, 0.012, 0.012, 0.003, { x: u0 + L / 2, y: y0 + k * rowH + 0.09, z: d - 0.01 });
    }
    const nUp = Math.max(1, Math.round(L / 1.1));
    for (let i = 0; i <= nUp; i++) sb.box(teal, 0.045, y1 - y0 + 0.04, d, 0.008, { x: u0 + (L * i) / nUp, y: (y0 + y1) / 2, z: d / 2 });
    sb.add(teal, extrudeProfile(PROFILES.cornice(0.08), L + 0.12), new THREE.Matrix4().makeTranslation(u0 - 0.06, y1 + 0.017, d - 0.06));
    const g = sb.build('shelving');
    g.applyMatrix4(r.m);
    room.staticG.add(g);
    for (let k = 0; k < rows; k++) {
      const y = y0 + k * rowH + 0.018, hMax = rowH - 0.07;
      let u = u0 + 0.05;
      while (u < u1 - 0.12) {
        const kind = rng.next(), col = P(MURK);
        const v = d * rng.range(0.42, 0.58);
        if (big && kind < 0.3) {
          const s = Math.min(hMax / 1.0, rng.range(0.2, 0.26));
          const p = at(r, u + s / 2, y, v);
          inst.put('flask', p.x, p.y, p.z, { x: s, y: s * 1.05, z: s }, col);
          inst.put('cork', p.x, p.y + s * 1.05, p.z, { x: s * 0.16, y: 0.04, z: s * 0.16 }, 0x8a6a4a);
          bottles.push({ p });
          u += s + 0.03;
        } else if (kind < 0.5) {
          const s = rng.range(0.07, 0.1), n = rng.int(2, 5), h = Math.min(hMax, s * rng.range(2.2, 2.8));
          for (let i = 0; i < n; i++) {
            const p = at(r, u + s / 2 + i * s * 1.05, y, v + rng.range(-0.03, 0.03));
            inst.put('bottle', p.x, p.y, p.z, { x: s, y: h, z: s }, i % 2 ? col : P(MURK));
            inst.put('cork', p.x, p.y + h + 0.012, p.z, { x: s * 0.36, y: 0.03, z: s * 0.36 }, 0x9a7a50);
            const lp = at(r, u + s / 2 + i * s * 1.05, y + h * 0.32, v + s * 0.51);
            inst.put('label', lp.x, lp.y, lp.z, { x: s * 0.7, y: h * 0.24, z: 1 }, 0xffffff, [0, r.phi, 0]);
          }
          u += n * s * 1.05 + 0.025;
        } else if (kind < 0.85) {
          const s = rng.range(0.11, 0.16), h = Math.min(hMax, s * rng.range(1.1, 1.6));
          const p = at(r, u + s / 2, y, v);
          inst.put('jar', p.x, p.y, p.z, { x: s, y: h, z: s }, col);
          inst.put('cork', p.x, p.y + h + 0.01, p.z, { x: s * 0.86, y: 0.025, z: s * 0.86 }, rng.chance(0.5) ? 0xc8a050 : 0x7a5a3a);
          const lp = at(r, u + s / 2, y + h * 0.45, v + s * 0.51);
          inst.put('label', lp.x, lp.y, lp.z, { x: s * 0.62, y: h * 0.3, z: 1 }, 0xffffff, [0, r.phi, 0]);
          bottles.push({ p });
          u += s + 0.02;
        } else {
          const s = Math.min(hMax, rng.range(0.14, 0.2));
          const p = at(r, u + s / 2, y, v);
          inst.put('flask', p.x, p.y, p.z, { x: s, y: s * 1.1, z: s }, col);
          u += s + 0.02;
        }
      }
    }
  };

  // ---- Specimen jars: tinted see-through glass with something floating inside -----------------------
  const specGlass = <THREE.MeshStandardMaterial>M.memo('ap-spec-glass', () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.38, depthWrite: false, emissive: 0xffffff, emissiveIntensity: 0.0 }));
  const specs: { pos: THREE.Vector3; s: number; liquid: number; kind: number; yaw: number }[] = [];
  const specKinds = [
    merge(new THREE.SphereGeometry(0.3, 16, 12), new THREE.SphereGeometry(0.16, 12, 8).translate(0, 0, 0.2), new THREE.CylinderGeometry(0.05, 0.02, 0.4, 6).rotateX(Math.PI / 2).translate(0, 0, -0.38)), // an eye with its stalk
    merge(new THREE.TorusGeometry(0.22, 0.07, 8, 20, Math.PI * 1.5), new THREE.SphereGeometry(0.11, 12, 8).translate(0.22, 0, 0), new THREE.ConeGeometry(0.05, 0.22, 6).rotateZ(Math.PI / 2).translate(0.04, -0.22, 0)), // a curled newt
    merge(new THREE.SphereGeometry(0.2, 14, 10).scale(1, 1.3, 1), ...[0, 1, 2, 3, 4].map((i) => new THREE.CylinderGeometry(0.025, 0.006, 0.4, 5).translate(0, -0.2, 0).rotateZ(0.5 * Math.cos(i * 1.26)).rotateX(0.5 * Math.sin(i * 1.26)).translate(0, -0.18, 0))), // a seed pod with roots
  ];
  const specimenColors = [0xffe8c0, 0xb8f0a0, 0xffb8d0];
  const addSpecimen = (pos: THREE.Vector3, s: number) => specs.push({ pos, s, liquid: P(MURK), kind: rng.int(0, 2), yaw: rng.range(0, 6) });

  // ---- Left wall: drawer chest below, jar shelves above ------------------------------------------------
  {
    const r = rLeft, u0 = 0.25, u1 = r.len - 0.2;
    const cb = new GeometryBucket();
    const L = u1 - u0, H = 0.95, D = 0.5;
    const tex = drawerTexture(3);
    const front = M.memo('ap-drawers', () => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: 0xffd8a0, emissiveMap: tex, emissiveIntensity: 0.08 }));
    cb.box(darkOak, L, H, D, 0.012, { x: u0 + L / 2, y: FL + H / 2, z: D / 2 });
    const fg = tiledPlane(L - 0.06, H - 0.12, 1.0);
    cb.add(front, fg, new THREE.Matrix4().makeTranslation(u0 + L / 2, FL + H / 2 + 0.01, D + 0.002));
    cb.box(oak, L + 0.06, 0.05, D + 0.06, 0.012, { x: u0 + L / 2, y: FL + H + 0.025, z: D / 2 + 0.02 });
    const g = cb.build('drawer-chest');
    g.applyMatrix4(r.m);
    room.staticG.add(g);
    // brass pulls stand proud of the painted drawer fronts (instanced)
    inst.define('pull', new THREE.SphereGeometry(0.012, 8, 6).scale(1, 1, 0.6), M.display('brass', 0.5));
    for (let u = u0 + 0.125; u < u1 - 0.05; u += 0.25) for (let y = FL + 0.06 + 0.0625 + 0.1; y < FL + H - 0.08; y += 0.25) {
      const p = at(r, u, y, D + 0.01);
      inst.put('pull', p.x, p.y, p.z, { x: 1, y: 1, z: 1 }, 0xffffff, [0, r.phi, 0]);
    }
    // jars on the counter top of the chest
    for (let u = u0 + 0.3; u < u1 - 0.2; u += rng.range(0.35, 0.6)) {
      const p = at(r, u, FL + H + 0.05, D * 0.5);
      if (rng.chance(0.5)) { addSpecimen(p, rng.range(0.16, 0.2)); } else { const s = rng.range(0.14, 0.2); inst.put('jar', p.x, p.y, p.z, { x: s, y: s * 1.3, z: s }, P(MURK)); inst.put('cork', p.x, p.y + s * 1.3 + 0.01, p.z, { x: s * 0.86, y: 0.025, z: s * 0.86 }, 0xc8a050); }
    }
    shelving(r, u0, u1, FL + 1.55, CY - 0.4, 0.3, 4, true);
    room.blockers.push({ x0: -XW, x1: -XW + D + 0.08, z0: ZB, z1: ZP });
  }

  // ---- Back wall: brick hearth with shelving either side -------------------------------------------------
  const hx = -0.35, hw = 1.7, hd = 0.5;
  {
    const b = new GeometryBucket();
    const z0 = ZB + 0.035;
    const ho = 1.15; // opening height
    // chimney breast (limewashed) to the ceiling, brick surround and hearth stone
    b.box(limewash, hw + 0.3, CY - FL - 1.6, hd, 0.01, { x: hx, y: FL + 1.6 + (CY - FL - 1.6) / 2, z: z0 + hd / 2 });
    for (const sx of [-1, 1]) b.box(brick, 0.35, ho, hd, 0.015, { x: hx + sx * (hw / 2 - 0.175), y: FL + ho / 2, z: z0 + hd / 2 }, undefined, 0.9);
    b.box(brick, hw, 1.6 - ho, hd, 0.015, { x: hx, y: FL + ho + (1.6 - ho) / 2, z: z0 + hd / 2 }, undefined, 0.9);
    // arched lintel
    const arch = new THREE.Shape();
    arch.moveTo(-(hw / 2 - 0.35), 0); arch.lineTo(hw / 2 - 0.35, 0); arch.quadraticCurveTo(0, 0.28, -(hw / 2 - 0.35), 0);
    b.add(brick, new THREE.ExtrudeGeometry(arch, { depth: 0.04, bevelEnabled: false }), new THREE.Matrix4().makeTranslation(hx, FL + ho - 0.22, z0 + hd - 0.02));
    // firebox: sooty back and hearth stone
    b.box(M.tinted('brick', 0x3a2a24, 'soot'), hw - 0.7, ho, 0.05, 0.01, { x: hx, y: FL + ho / 2, z: z0 + 0.03 });
    for (const sx of [-1, 1]) b.box(M.tinted('brick', 0x5a3a2a, 'soot-side'), 0.04, ho, hd - 0.06, 0.005, { x: hx + sx * (hw / 2 - 0.37), y: FL + ho / 2, z: z0 + hd / 2 });
    b.box(M.get('sandstone'), hw + 0.5, 0.06, 0.5, 0.015, { x: hx, y: FL + 0.03, z: z0 + hd + 0.2 });
    // mantel shelf
    b.box(darkOak, hw + 0.5, 0.09, 0.32, 0.02, { x: hx, y: FL + 1.62, z: z0 + hd + 0.1 });
    b.add(darkOak, extrudeProfile(PROFILES.cornice(0.1), hw + 0.4), new THREE.Matrix4().makeTranslation(hx - (hw + 0.4) / 2, FL + 1.48, z0 + hd));
    // log fire: logs + glowing embers (emissive) + fire dogs
    const ember = M.glow(0xff6a20, 2.4);
    for (const [dx, a] of [[-0.12, 0.25], [0.1, -0.3], [0, 0.05]] as const) b.add(M.tinted('oak', 0x4a2a18, 'log'), new THREE.CylinderGeometry(0.06, 0.07, 0.6, 10).rotateZ(Math.PI / 2).rotateY(a), new THREE.Matrix4().makeTranslation(hx + dx, FL + 0.1 + (dx === 0 ? 0.08 : 0), z0 + 0.28));
    for (let i = 0; i < 18; i++) b.add(ember, new THREE.IcosahedronGeometry(rng.range(0.025, 0.05), 0), new THREE.Matrix4().makeTranslation(hx + rng.range(-0.32, 0.32), FL + 0.05, z0 + rng.range(0.12, 0.42)));
    for (const sx of [-1, 1]) b.add(iron, new THREE.CylinderGeometry(0.015, 0.015, 0.3, 6).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(hx + sx * 0.25, FL + 0.08, z0 + 0.3));
    room.staticG.add(b.build('hearth'));
    // flame tongues (additive, flicker)
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const fl = room.dyn('hearth-flames');
    const flames: THREE.Mesh[] = [];
    for (let i = 0; i < 5; i++) {
      const f = room.mesh(new THREE.ConeGeometry(0.07, 0.34, 8, 1, true).translate(0, 0.17, 0), flameMat, fl, hx - 0.24 + i * 0.12, FL + 0.14, z0 + 0.3 + (i % 2) * 0.05);
      flames.push(f);
    }
    room.tick((_dt, t) => flames.forEach((f, i) => { f.scale.set(1, 0.7 + 0.45 * Math.abs(Math.sin(t * 7.3 + i * 1.9) + 0.4 * Math.sin(t * 13 + i)), 1); f.rotation.y = t * 2 + i; }));
    room.lights.push({ position: V3(hx, FL + 0.6, z0 + hd + 0.4), color: C(0xff9040), distance: 6, decay: 1.5, intensity: () => 5.5 + 1.2 * Math.sin(room.now * 9) * Math.sin(room.now * 5.3) });
    room.blockers.push({ x0: hx - hw / 2 - 0.25, x1: hx + hw / 2 + 0.25, z0: ZB, z1: z0 + hd + 0.45 });
    // mantel clutter: specimen jars and candles
    for (const dx of [-0.7, -0.35, 0.3, 0.68]) addSpecimen(V3(hx + dx, FL + 1.665, z0 + hd + 0.08), 0.15);
    // shelving either side
    shelving(rBack, 0.05, hx - hw / 2 - 0.2 + XW, FL + 0.15, CY - 0.35, 0.34, 6, true);
    shelving(rBack, hx + hw / 2 + 0.2 + XW, rBack.len - 0.05, FL + 0.15, CY - 0.35, 0.34, 6, true);
    room.blockers.push({ x0: -XW, x1: XW, z0: ZB, z1: ZB + 0.42 });
    // big framed chart over the chimney breast
    const chart = (() => {
      const cnv = document.createElement('canvas'); cnv.width = 320; cnv.height = 200;
      const g = cnv.getContext('2d')!;
      g.fillStyle = '#efdcb0'; g.fillRect(0, 0, 320, 200);
      g.strokeStyle = '#6a3a1a'; g.lineWidth = 3; g.strokeRect(8, 8, 304, 184);
      g.fillStyle = '#5a2a10'; g.font = '700 20px Georgia, serif'; g.textAlign = 'center'; g.fillText('Of Roots & Their Virtues', 160, 36);
      for (let i = 0; i < 5; i++) {
        const x = 40 + i * 60;
        g.strokeStyle = ['#4a7a2a', '#7a3a6a', '#8a6a2a', '#2a6a6a', '#9a3a2a'][i]; g.lineWidth = 3;
        g.beginPath(); g.moveTo(x, 70); for (let k = 0; k < 6; k++) g.lineTo(x + Math.sin(k * 2 + i) * 10, 70 + k * 18); g.stroke();
        g.beginPath(); g.ellipse(x, 66, 12, 7, 0, 0, Math.PI * 2); g.fillStyle = g.strokeStyle; g.fill();
        g.fillStyle = '#5a2a10'; g.font = 'italic 11px Georgia, serif'; g.fillText(['mandrake', 'moonwort', 'gingerroot', 'sneezewort', 'bloodroot'][i], x, 186);
      }
      const t = canvasTexture(cnv, false);
      return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.22, roughness: 0.9 });
    })();
    room.frame(rBack, hx + XW, FL + 2.45, 1.1, 0.68, chart, darkOak, 0.035, hd + 0.01);
  }

  // ---- Counter along the right wall: scale, pestle, pickled specimen ----------------------------------------
  const counter = { x0: 1.45, x1: 1.98, z0: -6.4, z1: -3.6, h: 0.98 };
  {
    const c = counter, b = new GeometryBucket();
    const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2, L = c.z1 - c.z0;
    b.box(teal, c.x1 - c.x0, c.h - 0.06, L, 0.02, { x: cx, y: FL + (c.h - 0.06) / 2, z: cz });
    b.box(darkOak, c.x1 - c.x0 + 0.1, 0.06, L + 0.1, 0.015, { x: cx - 0.03, y: FL + c.h - 0.03, z: cz });
    for (let z = c.z0 + 0.25; z < c.z1 - 0.2; z += 0.55) {
      b.box(darkOak, 0.025, 0.6, 0.42, 0.01, { x: c.x0 - 0.005, y: FL + 0.48, z: z + 0.2 });
      b.box(teal, 0.02, 0.46, 0.3, 0.008, { x: c.x0 - 0.02, y: FL + 0.48, z: z + 0.2 });
      b.add(brass, new THREE.SphereGeometry(0.018, 8, 6), new THREE.Matrix4().makeTranslation(c.x0 - 0.035, FL + 0.48, z + 0.2));
    }
    // ledger, quill, candle
    b.box(M.tinted('leather', 0x5a2a1a, 'ap-ledger'), 0.3, 0.04, 0.4, 0.008, { x: cx - 0.04, y: FL + c.h + 0.02, z: -3.95 }, new THREE.Euler(0, -0.2, 0));
    b.add(M.memo('ap-page', () => new THREE.MeshStandardMaterial({ color: 0xf2e6c8, emissive: 0xffe0b0, emissiveIntensity: 0.2, roughness: 0.9 })), new THREE.PlaneGeometry(0.27, 0.36).rotateX(-Math.PI / 2), new THREE.Matrix4().makeRotationY(-0.2).setPosition(cx - 0.04, FL + c.h + 0.042, -3.95));
    b.add(brass, lathe([[0, 0], [0.06, 0], [0.065, 0.01], [0.015, 0.03], [0.012, 0.05], [0.03, 0.06], [0, 0.06]], 14), new THREE.Matrix4().makeTranslation(cx + 0.12, FL + c.h, -6.15));
    b.add(M.memo('ap-wax', () => new THREE.MeshStandardMaterial({ color: 0xfff0d0, roughness: 0.5, emissive: 0xffc070, emissiveIntensity: 0.25 })), new THREE.CylinderGeometry(0.02, 0.022, 0.16, 10), new THREE.Matrix4().makeTranslation(cx + 0.12, FL + c.h + 0.14, -6.15));
    b.add(M.glow(0xffb050, 3), new THREE.SphereGeometry(0.014, 8, 6).scale(1, 2, 1), new THREE.Matrix4().makeTranslation(cx + 0.12, FL + c.h + 0.25, -6.15));
    room.staticG.add(b.build('counter'));
    room.lights.push({ position: V3(cx, FL + c.h + 0.45, -6.0), color: C(0xffb870), distance: 4.5, decay: 1.6, intensity: () => 2.6 });
    room.blockers.push({ x0: c.x0 - 0.05, x1: XW, z0: c.z0 - 0.05, z1: c.z1 + 0.05 });
    // tall shelving behind the counter (right wall)
    shelving(rRight, 1.0, 4.4, FL + 1.25, CY - 0.4, 0.3, 4, true);
    shelving(rRight, 1.0, 4.4, FL + 0.15, FL + 1.1, 0.3, 2, false);
  }
  const top = FL + counter.h;

  // 4. Brass scale
  {
    const g = room.dyn('scale');
    g.position.set(1.72, top, -4.65);
    const base = new GeometryBucket();
    base.add(darkOak, lathe([[0, 0], [0.16, 0], [0.16, 0.03], [0.12, 0.05], [0, 0.05]], 20));
    base.add(brass, lathe([[0, 0.05], [0.05, 0.05], [0.03, 0.09], [0.018, 0.5], [0.03, 0.52], [0.02, 0.56], [0, 0.57]], 16));
    g.add(base.build('scale-base'));
    const beam = new THREE.Group();
    beam.position.y = 0.53;
    g.add(beam);
    room.mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.56, 8).rotateX(Math.PI / 2), brass, beam);
    room.mesh(new THREE.ConeGeometry(0.02, 0.08, 4).rotateX(Math.PI), brass, beam, 0, 0.06, 0);
    const pans: THREE.Group[] = [];
    for (const sz of [-1, 1]) {
      const hang = new THREE.Group();
      hang.position.z = sz * 0.27;
      beam.add(hang);
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const ch = room.mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.3, 3), brass, hang, Math.cos(a) * 0.05, -0.15, Math.sin(a) * 0.05); ch.rotation.set(Math.sin(a) * 0.16, 0, -Math.cos(a) * 0.16); }
      room.mesh(lathe([[0, 0], [0.09, 0.005], [0.11, 0.03], [0.105, 0.035], [0, 0.01]], 20), brass, hang, 0, -0.32, 0);
      pans.push(hang);
    }
    // weights on one pan, a heap of dried berries on the other
    for (let i = 0; i < 3; i++) room.mesh(lathe([[0, 0], [0.025 - i * 0.005, 0], [0.025 - i * 0.005, 0.03 - i * 0.005], [0.008, 0.04 - i * 0.005], [0.008, 0.05 - i * 0.006], [0, 0.05 - i * 0.006]], 12), brass, pans[0], -0.04 + i * 0.04, -0.3, 0);
    for (let i = 0; i < 12; i++) room.mesh(new THREE.SphereGeometry(0.016, 8, 6), M.memo('ap-berry', () => new THREE.MeshStandardMaterial({ color: 0x8a1a3a, roughness: 0.3, emissive: 0x5a0a20, emissiveIntensity: 0.4 })), pans[1], rng.range(-0.05, 0.05), -0.29 + (i > 6 ? 0.02 : 0), rng.range(-0.05, 0.05));
    room.proxy(g, new THREE.BoxGeometry(0.3, 0.6, 0.75), 0, 0.3, 0);
    for (const p of pans) room.bake(p);
    room.bake(beam, pans);
    let t0 = -10;
    room.tick((_dt, t) => {
      const k = room.now - t0;
      const tip = 0.03 * Math.sin(t * 0.8) + (k > 0 && k < 6 ? 0.32 * Math.exp(-k * 0.8) * Math.cos(k * 4.2) : 0);
      beam.rotation.x = tip;
      for (const p of pans) p.rotation.x = -tip;
    });
    room.interactables.push({ object: g, activate(fx) { t0 = room.now; fx.sound('ding', room.toWorld(V3(1.72, top + 0.5, -4.65))); fx.toast('Two ounces of dried flitterberries, exactly. More or less.', 'rgba(232,192,96,0.85)'); } });
  }

  // 6. Mortar & pestle
  {
    const g = room.dyn('mortar');
    g.position.set(1.7, top, -5.55);
    room.mesh(lathe([[0, 0], [0.09, 0], [0.11, 0.03], [0.12, 0.1], [0.11, 0.14], [0.085, 0.14], [0.08, 0.06], [0, 0.05]], 20), M.tinted('marble', 0xd8d0c0, 'mortar'), g);
    const pestle = room.mesh(lathe([[0, 0], [0.03, 0.01], [0.032, 0.05], [0.016, 0.12], [0.02, 0.22], [0, 0.23]], 12), M.tinted('marble', 0xd8d0c0, 'mortar'), g, 0, 0.06, 0);
    room.mesh(new THREE.CircleGeometry(0.08, 16).rotateX(-Math.PI / 2), M.memo('ap-powder', () => new THREE.MeshStandardMaterial({ color: 0x9ac060, roughness: 1, emissive: 0x4a7020, emissiveIntensity: 0.35 })), g, 0, 0.07, 0);
    room.proxy(g, new THREE.SphereGeometry(0.2, 8, 6), 0, 0.12, 0);
    room.bake(g, [pestle]);
    let t0 = -10;
    room.tick((_dt, t) => {
      const k = room.now - t0;
      const sp = k > 0 && k < 4 ? 9 : 1.3;
      const a = t * sp;
      pestle.position.set(Math.cos(a) * 0.035, 0.06, Math.sin(a) * 0.035);
      pestle.rotation.set(Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45);
    });
    room.interactables.push({ object: g, activate(fx) { t0 = room.now; const p = room.toWorld(V3(1.7, top + 0.15, -5.55)); fx.sound('crank', p); fx.sparkle(p, [C(0x9ac060), C(0xd0f080)], 40, 0.9); fx.toast('Grind, grind, grind — finely powdered, as the recipe insists.', 'rgba(154,192,96,0.85)'); } });
  }

  // 3. Pickled specimen in a big jar on the counter
  {
    const g = room.dyn('pickled');
    g.position.set(1.72, top, -5.1);
    const jarMat = new THREE.MeshStandardMaterial({ color: 0xb8e890, roughness: 0.05, transparent: true, opacity: 0.4, depthWrite: false, emissive: 0x5a8a30, emissiveIntensity: 0.5 });
    const creature = new THREE.Group();
    creature.position.y = 0.18;
    g.add(creature);
    const skinM = M.memo('ap-specimen-skin', () => new THREE.MeshStandardMaterial({ color: 0xe8b0a0, roughness: 0.4, emissive: 0x8a4a3a, emissiveIntensity: 0.4 }));
    room.mesh(new THREE.SphereGeometry(0.06, 16, 12).scale(1, 0.8, 1.4), skinM, creature);
    room.mesh(new THREE.SphereGeometry(0.04, 14, 10), skinM, creature, 0, 0.02, 0.08);
    const tail = room.mesh(new THREE.TorusGeometry(0.05, 0.014, 6, 14, Math.PI * 1.4).rotateY(Math.PI / 2), skinM, creature, 0, -0.01, -0.08);
    const legs: THREE.Mesh[] = [];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const l = room.mesh(new THREE.CapsuleGeometry(0.008, 0.05, 3, 6), skinM, creature, sx * 0.05, -0.03, sz * 0.04); l.rotation.z = sx * 0.9; legs.push(l); }
    const lid = new THREE.Group(); lid.position.set(0, 0.06, 0.11); creature.add(lid);
    const eyeWhite = room.mesh(new THREE.SphereGeometry(0.014, 10, 8), M.memo('ap-eye', () => new THREE.MeshStandardMaterial({ color: 0xfff6c0, emissive: 0xffe060, emissiveIntensity: 1.2 })), creature, 0.02, 0.045, 0.105);
    const eyeLid = room.mesh(new THREE.SphereGeometry(0.016, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), skinM, creature, 0.02, 0.045, 0.105);
    eyeLid.rotation.x = Math.PI / 2;
    room.mesh(lathe([[0, 0], [0.13, 0], [0.15, 0.03], [0.15, 0.36], [0.12, 0.4], [0.12, 0.43], [0, 0.43]], 24), jarMat, g);
    room.mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.05, 24), brass, g, 0, 0.45, 0);
    room.proxy(g, new THREE.CylinderGeometry(0.17, 0.17, 0.5, 10), 0, 0.25, 0);
    let t0 = -10;
    room.tick((_dt, t) => {
      const k = room.now - t0;
      const tw = k > 0 && k < 2.2 ? Math.exp(-k * 1.5) : 0;
      creature.position.y = 0.18 + 0.015 * Math.sin(t * 0.6);
      creature.rotation.set(0.1 * Math.sin(t * 0.4) + tw * 0.4 * Math.sin(k * 30), t * 0.08 + tw * Math.sin(k * 18), tw * 0.3 * Math.sin(k * 25));
      tail.rotation.y = 0.2 * Math.sin(t * 0.9) + tw * Math.sin(k * 22);
      legs.forEach((l, i) => { l.rotation.x = tw * Math.sin(k * 26 + i); });
      const open = k > 0.2 && k < 3 ? 1 : 0;
      eyeLid.rotation.x = Math.PI / 2 - open * 1.4;
      eyeWhite.scale.setScalar(open ? 1.15 : 0.9);
      jarMat.emissiveIntensity = 0.5 + tw * 1.5;
    });
    room.interactables.push({ object: g, activate(fx) { t0 = room.now; const p = room.toWorld(V3(1.72, top + 0.3, -5.1)); fx.sound('squeak', p); fx.toast('It twitched. It definitely twitched. (It winks at you.)', 'rgba(184,232,144,0.85)'); } });
  }

  // ---- Specimen jars (built after the shelves registered their spots) ---------------------------------------
  {
    // a few extra on the right-hand shelves and among the front barrels
    const n = specs.length;
    const glassI = new THREE.InstancedMesh(lathe([[0, 0], [0.45, 0], [0.5, 0.06], [0.5, 0.86], [0.42, 0.92], [0, 0.92]], 18), specGlass, n);
    const capI = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.47, 0.47, 0.1, 16), M.display('brass', 0.3), n);
    const kindsI = specKinds.map((geo, ki) => new THREE.InstancedMesh(geo, M.memo(`ap-spec-${ki}`, () => new THREE.MeshStandardMaterial({ color: specimenColors[ki], roughness: 0.45, emissive: specimenColors[ki], emissiveIntensity: 0.5 })), Math.max(1, specs.filter((s) => s.kind === ki).length)));
    const counts = [0, 0, 0];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    specs.forEach((s, i) => {
      m4.compose(s.pos, q.identity(), V3(s.s, s.s * 1.15, s.s));
      glassI.setMatrixAt(i, m4); glassI.setColorAt(i, C(s.liquid).lerp(C(0xffffff), 0.35));
      capI.setMatrixAt(i, m4.compose(s.pos.clone().setY(s.pos.y + s.s * 1.15 * 0.92 + s.s * 0.05), q, V3(s.s, s.s, s.s)));
      const ki = s.kind, k = counts[ki]++;
      kindsI[ki].setMatrixAt(k, m4.compose(s.pos.clone().setY(s.pos.y + s.s * 0.5), q.setFromEuler(new THREE.Euler(0.3, s.yaw, 0.2)), V3(s.s * 0.62, s.s * 0.62, s.s * 0.62)));
    });
    kindsI.forEach((k, ki) => { k.count = counts[ki]; k.computeBoundingSphere(); room.staticG.add(k); });
    glassI.computeBoundingSphere(); capI.computeBoundingSphere();
    glassI.renderOrder = 2;
    room.staticG.add(glassI, capI);
  }

  // 2. Jar shelves: every jar flares (one shared material — this shop's own)
  {
    const g = room.dyn('jar-wall-hit');
    room.proxy(g, new THREE.BoxGeometry(0.12, CY - FL - 1.5, rLeft.len - 0.5), -XW + 0.18, FL + 1.55 + (CY - FL - 1.95) / 2 + 0.2, (ZP + ZB) / 2);
    room.proxy(g, new THREE.BoxGeometry(XW * 2, CY - FL - 0.6, 0.12), 0, FL + 0.3 + (CY - FL - 0.6) / 2, ZB + 0.3);
    const base = jarGlass.emissive.clone();
    let t0 = -10;
    room.tick((_dt, t) => {
      const k = room.now - t0;
      const f = 1 + 0.08 * Math.sin(t * 1.3) + (k > 0 && k < 3 ? 2.6 * Math.sin(Math.min(1, k / 3) * Math.PI) * (0.75 + 0.25 * Math.sin(k * 14)) : 0);
      jarGlass.emissive.copy(base).multiplyScalar(f);
      specGlass.emissiveIntensity = k > 0 && k < 3 ? 0.5 * Math.sin((k / 3) * Math.PI) : 0;
    });
    room.interactables.push({
      object: g, activate(fx, hit) {
        t0 = room.now;
        fx.sound('chime', hit);
        fx.sparkle(hit, [C(0x7af0a0), C(0xff70c0), C(0xffd050), C(0x70b0ff)], 70, 1.4);
        fx.toast('Every jar on the shelf lights up at once — like a jar of fireflies.', 'rgba(120,240,160,0.85)');
      },
    });
  }

  // 1. Cauldron on a tripod before the hearth, with coloured steam
  {
    const cz = ZB + 0.035 + hd + 0.62;
    const g = room.dyn('cauldron');
    g.position.set(hx, FL, cz);
    const cb = new GeometryBucket();
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5; cb.add(iron, new THREE.CylinderGeometry(0.02, 0.025, 0.4, 8).translate(0, 0.2, 0).rotateZ(-0.25).rotateY(-a), new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3)); }
    cb.add(iron, lathe([[0, 0.25], [0.18, 0.23], [0.34, 0.3], [0.42, 0.45], [0.42, 0.62], [0.36, 0.72], [0.37, 0.76], [0.4, 0.78], [0.38, 0.8], [0.33, 0.76], [0.32, 0.72], [0, 0.72]], 32));
    for (const sx of [-1, 1]) cb.add(iron, new THREE.TorusGeometry(0.05, 0.01, 6, 12).rotateY(Math.PI / 2), new THREE.Matrix4().makeTranslation(sx * 0.41, 0.7, 0));
    // coals under the pot
    for (let i = 0; i < 14; i++) cb.add(M.glow(0xff5a18, 2.2), new THREE.IcosahedronGeometry(rng.range(0.03, 0.05), 0), new THREE.Matrix4().makeTranslation(rng.range(-0.2, 0.2), 0.03, rng.range(-0.2, 0.2)));
    cb.add(iron, lathe([[0, 0], [0.32, 0], [0.34, 0.04], [0.3, 0.05], [0, 0.03]], 24));
    g.add(cb.build('cauldron-body'));
    const brewMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0x30ff80, emissiveIntensity: 1.6, roughness: 0.2 });
    const surface = room.mesh(new THREE.CircleGeometry(0.34, 32).rotateX(-Math.PI / 2), brewMat, g, 0, 0.7, 0);
    const NB = 14;
    const bubbles = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 10, 8), brewMat, NB);
    bubbles.frustumCulled = false;
    g.add(bubbles);
    const steam = createSteam([{ position: V3(0, 0.75, 0), color: C(0x60ffa0) }]);
    g.add(steam.object);
    room.proxy(g, new THREE.CylinderGeometry(0.45, 0.45, 0.85, 12), 0, 0.42, 0);
    const palette = [0x30ff80, 0xff40c0, 0x40c8ff, 0xffb020, 0xb070ff, 0xff5040];
    let ci = 0, t0 = -10;
    const from = C(palette[0]), to = C(palette[0]), cur = C(palette[0]);
    const colAttr = (steam.object as THREE.Points).geometry.getAttribute('color') as THREE.BufferAttribute;
    const m4 = new THREE.Matrix4(), seeds = Array.from({ length: NB }, () => [rng.range(0, 1), rng.range(0, 6.28), rng.range(0.05, 0.28)]);
    room.tick((_dt, t) => {
      const k = room.now - t0;
      const boil = k > 0 && k < 4 ? 1 - k / 4 : 0;
      if (k >= 0 && k < 1) { cur.copy(from).lerp(to, k); } else cur.copy(to);
      brewMat.emissive.copy(cur);
      brewMat.emissiveIntensity = 1.4 + 0.3 * Math.sin(t * 3) + boil * 2;
      for (let i = 0; i < colAttr.count; i++) colAttr.setXYZ(i, cur.r, cur.g, cur.b);
      colAttr.needsUpdate = true;
      steam.update(0, t * (1 + boil));
      surface.position.y = 0.7 + 0.01 * Math.sin(t * 4) + boil * 0.03;
      for (let i = 0; i < NB; i++) {
        const [ph, a, r] = seeds[i];
        const life = (t * (0.9 + boil * 2.5) + ph) % 1;
        const s = Math.sin(life * Math.PI) * (0.6 + boil);
        m4.compose(V3(Math.cos(a) * r, surface.position.y + life * 0.03, Math.sin(a) * r), new THREE.Quaternion(), V3(s, s * 0.7, s));
        bubbles.setMatrixAt(i, m4);
      }
      bubbles.instanceMatrix.needsUpdate = true;
    });
    room.lights.push({ position: V3(hx, FL + 1.1, cz + 0.15), color: cur, distance: 4.5, decay: 1.6, intensity: () => 3 + 3 * Math.max(0, 1 - Math.max(0, room.now - t0) / 4) });
    room.circles.push({ x: hx, z: cz, r: 0.5 });
    room.interactables.push({
      object: g, activate(fx) {
        t0 = room.now;
        from.copy(cur);
        ci = (ci + 1) % palette.length;
        to.set(palette[ci]);
        const p = room.toWorld(V3(hx, FL + 0.9, cz));
        fx.sound('bubble', p);
        fx.sparkle(p, [to.clone(), to.clone().lerp(C(0xffffff), 0.5)], 60, 1.6);
        fx.toast(P(['Blub-blub — the brew turns a brand-new colour!', 'The cauldron burps happily and changes its mind.', 'A fizz, a pop, a fresh hue. Smells of peppermint.']), 'rgba(120,255,170,0.85)');
      },
    });
  }

  // ---- Barrels of ingredients near the front -----------------------------------------------------------------
  const barrel = (x: number, z: number, h: number, label: string, fill: (top: number) => void) => {
    const b = new GeometryBucket();
    b.add(darkOak, lathe([[0, 0], [0.24, 0], [0.27, h * 0.25], [0.285, h * 0.5], [0.27, h * 0.75], [0.25, h], [0.23, h], [0.23, h - 0.04], [0, h - 0.04]], 24), new THREE.Matrix4().makeTranslation(x, FL, z));
    for (const f of [0.12, 0.45, 0.88]) b.add(iron, new THREE.TorusGeometry(0.27 + 0.015 * Math.sin(f * Math.PI), 0.012, 6, 32).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(x, FL + h * f, z));
    // label slate on a stick
    b.add(oak, new THREE.CylinderGeometry(0.006, 0.006, 0.3, 5), new THREE.Matrix4().makeTranslation(x + 0.16, FL + h + 0.08, z + 0.1));
    const lm = room.signMat(`barrel-${label}`, [label], { w: 256, h: 128, ground: '#2a2a2a', ink: '#f0f0e0', accent: '#8a7a6a', font: "'Comic Sans MS', 'Chalkboard', cursive" }, 0.25);
    b.add(lm, new THREE.PlaneGeometry(0.2, 0.1), new THREE.Matrix4().makeRotationX(-0.3).setPosition(x + 0.16, FL + h + 0.22, z + 0.11));
    room.staticG.add(b.build('barrel'));
    fill(FL + h - 0.04);
    room.circles.push({ x, z, r: 0.3 });
  };
  inst.define('eye', merge(new THREE.SphereGeometry(0.018, 8, 6), new THREE.SphereGeometry(0.008, 6, 4).translate(0, 0, 0.015)), M.memo('ap-beetle', () => new THREE.MeshStandardMaterial({ color: 0x101814, roughness: 0.15, metalness: 0.4, emissive: 0x204030, emissiveIntensity: 0.4 })));
  inst.define('root', merge(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V3(0, 0, 0), V3(0.05, 0.03, 0.02), V3(0.1, 0.0, 0.06), V3(0.16, 0.02, 0.04)]), 12, 0.014, 5, false)), M.display('oak', 0.4));
  inst.define('grub', new THREE.CapsuleGeometry(0.012, 0.03, 4, 6), M.glow(0xc8ff60, 1.6));
  barrel(-1.55, -2.85, 0.72, 'Glimmer Beans', (y) => {
    room.bucket.add(M.memo('ap-heap-dark', () => new THREE.MeshStandardMaterial({ color: 0x1a1a14, roughness: 0.6 })), new THREE.CircleGeometry(0.23, 24).rotateX(-Math.PI / 2), new THREE.Matrix4().makeTranslation(-1.55, y - 0.005, -2.85));
    for (let i = 0; i < 70; i++) { const a = rng.range(0, 6.28), r = Math.sqrt(rng.next()) * 0.21; inst.put('eye', -1.55 + Math.cos(a) * r, y + 0.01 + (0.21 - r) * 0.2, -2.85 + Math.sin(a) * r, { x: 1, y: 1, z: 1 }, 0xffffff, [rng.range(-1, 1), rng.range(0, 6), 0]); }
  });
  barrel(-0.85, -3.3, 0.62, 'Gnarled Roots', (y) => {
    room.bucket.add(M.memo('ap-heap-brown', () => new THREE.MeshStandardMaterial({ color: 0x3a2414, roughness: 1 })), new THREE.CircleGeometry(0.23, 24).rotateX(-Math.PI / 2), new THREE.Matrix4().makeTranslation(-0.85, y - 0.005, -3.3));
    for (let i = 0; i < 26; i++) { const a = rng.range(0, 6.28), r = Math.sqrt(rng.next()) * 0.17; inst.put('root', -0.85 + Math.cos(a) * r - 0.06, y + 0.02 + rng.range(0, 0.06), -3.3 + Math.sin(a) * r, { x: rng.range(0.8, 1.4), y: 1, z: 1 }, 0xb08860, [rng.range(-0.6, 0.6), rng.range(0, 6), rng.range(-0.8, 0.8)]); }
  });
  // 7. Glow-grub barrel (interactive)
  const grubStart = { v: -10 };
  barrel(-1.62, -3.75, 0.66, 'Glow-Grubs', (y) => {
    room.bucket.add(M.memo('ap-heap-moss', () => new THREE.MeshStandardMaterial({ color: 0x2a3a1a, roughness: 1, emissive: 0x1a3010, emissiveIntensity: 0.6 })), new THREE.CircleGeometry(0.23, 24).rotateX(-Math.PI / 2), new THREE.Matrix4().makeTranslation(-1.62, y - 0.005, -3.75));
    for (let i = 0; i < 40; i++) { const a = rng.range(0, 6.28), r = Math.sqrt(rng.next()) * 0.2; inst.put('grub', -1.62 + Math.cos(a) * r, y + 0.015, -3.75 + Math.sin(a) * r, { x: 1, y: 1, z: 1 }, 0xffffff, [Math.PI / 2, rng.range(0, 6), 0]); }
    const g = room.dyn('grub-hit');
    room.proxy(g, new THREE.CylinderGeometry(0.3, 0.3, 0.75, 10), -1.62, FL + 0.37, -3.75);
    const grubMat = M.glow(0xc8ff60, 1.6);
    room.tick((_dt, t) => { const k = room.now - grubStart.v; grubMat.emissiveIntensity = 1.4 + 0.4 * Math.sin(t * 2.3) + (k > 0 && k < 4 ? 5 * (1 - k / 4) : 0); });
    room.lights.push({ position: V3(-1.62, FL + 1.0, -3.75), color: C(0xc8ff60), distance: 3.2, decay: 1.8, intensity: () => { const k = room.now - grubStart.v; return 0.8 + (k > 0 && k < 4 ? 5 * (1 - k / 4) : 0); } });
    room.interactables.push({ object: g, activate(fx) { grubStart.v = room.now; const p = room.toWorld(V3(-1.62, FL + 0.8, -3.75)); fx.sound('hum', p); fx.sparkle(p, [C(0xc8ff60), C(0xffffa0)], 50, 0.8); fx.toast('The glow-grubs wake up and shine like tiny lanterns.', 'rgba(200,255,96,0.85)'); } });
  });
  // a crate of dried roots under the partition, sacks
  {
    const b = new GeometryBucket();
    const sackM = M.memo('ap-sack', () => { const m = M.get('leather').clone(); m.color.set(0xd8b888); m.emissive = new THREE.Color(0x6a4a2a); m.emissiveIntensity = 0.2; m.name = 'ap-sack'; return m; });
    for (const [x, z, s] of [[-2.05, -2.55, 1], [-1.75, -2.45, 0.85]] as const) {
      const sack = lathe([[0, 0], [0.2, 0.01], [0.26, 0.15], [0.24, 0.38], [0.14, 0.48], [0.07, 0.52], [0.09, 0.58], [0.04, 0.6], [0, 0.6]], 18).scale(s, s, s * 0.85);
      b.add(sackM, sack, new THREE.Matrix4().makeTranslation(x, FL, z));
      b.add(oak, new THREE.TorusGeometry(0.07 * s, 0.012, 6, 14).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(x, FL + 0.52 * s, z));
    }
    room.staticG.add(b.build('sacks'));
    room.circles.push({ x: -2.0, z: -2.5, r: 0.32 });
    room.frame(rPartL, rPartL.len / 2, FL + 2.0, 0.8, 0.55, room.signMat('ap-notice', ['FRESH TODAY', 'Hushmoss · Glimmerroot', 'no credit for curses'], { ground: '#efe0bc', ink: '#3a2010', accent: '#2a6a6a', italicLast: true }, 0.28), darkOak);
  }

  // ---- Beams, herb bundles, garlic, lanterns ------------------------------------------------------------------
  const beamZ = [-3.2, -4.75, -6.3];
  {
    const b = new GeometryBucket();
    for (const z of beamZ) {
      b.box(darkOak, XW * 2, 0.2, 0.18, 0.02, { x: 0, y: CY - 0.1, z });
      for (const sx of [-1, 1]) b.add(darkOak, extrudeProfile([[0, 0], [0.12, 0], [0, 0.3]], 0.16), new THREE.Matrix4().makeRotationY(sx > 0 ? Math.PI : 0).setPosition(sx * (XW - 0.0) + (sx > 0 ? 0 : 0), CY - 0.5, z + (sx > 0 ? 0.08 : -0.08)));
    }
    b.box(darkOak, 0.16, 0.14, ZP - ZB, 0.02, { x: 0, y: CY - 0.27, z: (ZP + ZB) / 2 });
    room.staticG.add(b.build('beams'));
    for (const z of beamZ) {
      for (let x = -XW + 0.25; x < XW - 0.2; x += rng.range(0.16, 0.3)) {
        if (Math.abs(x - hx) < 1.2 && z < -5.5) continue; // keep the cauldron's steam clear
        if (rng.chance(0.15)) continue;
        const drop = rng.range(0.04, 0.2);
        inst.put('bundle', x, CY - 0.2 - drop, z + rng.range(-0.05, 0.05), { x: rng.range(0.8, 1.2), y: rng.range(0.9, 1.4), z: rng.range(0.8, 1.2) }, P(HERBS), [rng.range(-0.06, 0.06), rng.range(0, 6), rng.range(-0.06, 0.06)]);
      }
    }
    // garlic strings at the beam ends
    for (const [x, z] of [[-XW + 0.12, beamZ[0]], [XW - 0.12, beamZ[1]], [-XW + 0.12, beamZ[2]]] as const) for (let i = 0; i < 9; i++) inst.put('garlic', x + Math.sin(i * 2.1) * 0.03, CY - 0.35 - i * 0.07, z + Math.cos(i * 2.1) * 0.03, { x: 1, y: 1, z: 1 }, 0xfff4e0);
    // oil lanterns hanging from the beams
    const lanternGlow = M.glow(0xffc070, 2.4);
    for (const [x, z] of [[-0.9, beamZ[0]], [0.6, beamZ[1]]] as const) {
      const lb = new GeometryBucket();
      lb.add(iron, new THREE.CylinderGeometry(0.004, 0.004, 0.4, 4), new THREE.Matrix4().makeTranslation(x, CY - 0.4, z));
      lb.add(brass, lathe([[0, 0.2], [0.03, 0.2], [0.09, 0.16], [0.1, 0.14], [0, 0.14]], 12), new THREE.Matrix4().makeTranslation(x, CY - 0.8, z));
      lb.add(brass, lathe([[0, 0], [0.08, 0], [0.09, 0.02], [0, 0.02]], 12), new THREE.Matrix4().makeTranslation(x, CY - 0.82, z));
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.78; lb.add(brass, new THREE.CylinderGeometry(0.006, 0.006, 0.16, 4), new THREE.Matrix4().makeTranslation(x + Math.cos(a) * 0.08, CY - 0.74, z + Math.sin(a) * 0.08)); }
      lb.add(M.memo('ap-lantern-glass', () => new THREE.MeshStandardMaterial({ color: 0xffe0a0, emissive: 0xffb060, emissiveIntensity: 1.2, transparent: true, opacity: 0.55, depthWrite: false })), new THREE.CylinderGeometry(0.075, 0.075, 0.14, 12, 1, true), new THREE.Matrix4().makeTranslation(x, CY - 0.74, z));
      lb.add(lanternGlow, new THREE.SphereGeometry(0.025, 8, 6).scale(1, 1.8, 1), new THREE.Matrix4().makeTranslation(x, CY - 0.75, z));
      room.staticG.add(lb.build('lantern'));
      room.lights.push({ position: V3(x, CY - 0.9, z), color: C(0xffbe78), distance: 7, decay: 1.4, intensity: () => 6 + 0.4 * Math.sin(room.now * 6 + x) });
    }
  }

  // 5. Skeleton of a four-winged sky-serpent hanging from the beams (original creature)
  {
    const g = room.dyn('sky-serpent');
    const cx = -0.4, cz = -4.75, cy = CY - 0.95;
    g.position.set(cx, cy, cz);
    // spine curve: long neck, body, whip tail (in the group's local frame, along x)
    const spine = new THREE.CatmullRomCurve3([V3(1.45, 0.25, 0.1), V3(1.15, 0.05, 0.2), V3(0.8, -0.05, 0.05), V3(0.3, 0, -0.1), V3(-0.2, 0.02, 0), V3(-0.7, 0.05, 0.15), V3(-1.1, 0.18, 0.05), V3(-1.4, 0.3, -0.15), V3(-1.6, 0.42, -0.05)]);
    const NV = 46;
    const vert = new THREE.InstancedMesh(merge(new THREE.SphereGeometry(0.035, 8, 6).scale(1.3, 1, 1), new THREE.ConeGeometry(0.012, 0.06, 5).translate(0, 0.05, 0)), bone, NV);
    vert.frustumCulled = false;
    g.add(vert);
    const tv = Array.from({ length: NV }, (_, i) => 0.06 + (i / (NV - 1)) * 0.94);
    // ribs around the body section
    const ribs = new THREE.Group();
    g.add(ribs);
    for (let i = 0; i < 9; i++) {
      const tt = 0.3 + i * 0.045, p = spine.getPointAt(tt), tg = spine.getTangentAt(tt);
      const r = 0.16 * Math.sin(((i + 1) / 10) * Math.PI) + 0.05;
      const rib = room.mesh(new THREE.TorusGeometry(r, 0.008, 5, 20, Math.PI * 1.5).rotateZ(Math.PI * 0.75 + Math.PI / 2), bone, ribs);
      rib.position.copy(p).add(V3(0, -r * 0.6, 0));
      rib.quaternion.setFromUnitVectors(V3(0, 0, 1), tg);
    }
    // skull with a long beak and swept horns
    const skull = new THREE.Group();
    const head = spine.getPointAt(0.0);
    skull.position.copy(head);
    g.add(skull);
    room.mesh(new THREE.SphereGeometry(0.09, 14, 10).scale(1.3, 0.85, 0.9), bone, skull);
    room.mesh(new THREE.ConeGeometry(0.05, 0.32, 10).rotateZ(-Math.PI / 2), bone, skull, 0.24, -0.02, 0);
    const jaw = room.mesh(new THREE.ConeGeometry(0.035, 0.26, 8).rotateZ(-Math.PI / 2), bone, skull, 0.2, -0.06, 0);
    for (const sz of [-1, 1]) {
      room.mesh(new THREE.TorusGeometry(0.1, 0.012, 6, 14, Math.PI * 0.8).rotateY(Math.PI / 2 + sz * 0.3), bone, skull, -0.07, 0.07, sz * 0.05);
      room.mesh(new THREE.SphereGeometry(0.022, 10, 8), M.glow(0x80ffd0, 1.4), skull, 0.06, 0.02, sz * 0.06); // faintly glowing sockets
    }
    // two pairs of wing struts (finger bones fanning out)
    const wings: THREE.Group[] = [];
    for (const [tt, span] of [[0.33, 0.95], [0.5, 0.75]] as const) for (const sz of [-1, 1]) {
      const w = new THREE.Group();
      w.position.copy(spine.getPointAt(tt));
      g.add(w);
      wings.push(w);
      const arm = room.mesh(new THREE.CylinderGeometry(0.012, 0.016, span * 0.55, 6).translate(0, span * 0.275, 0), bone, w);
      arm.rotation.x = sz * 1.15;
      const tip = V3(0, span * 0.55, 0).applyEuler(arm.rotation);
      for (let f = 0; f < 4; f++) {
        const fb = room.mesh(new THREE.CylinderGeometry(0.004, 0.008, span * (0.6 - f * 0.08), 5).translate(0, span * (0.3 - f * 0.04), 0), bone, w);
        fb.position.copy(tip);
        fb.rotation.set(sz * (1.25 + f * 0.25), 0, -0.5 + f * 0.35);
      }
    }
    // tail spade
    const tailEnd = spine.getPointAt(1);
    const spade = new THREE.Shape(); spade.moveTo(0, 0); spade.quadraticCurveTo(0.08, 0.06, 0.14, 0); spade.quadraticCurveTo(0.08, -0.06, 0, 0);
    const sp = room.mesh(new THREE.ShapeGeometry(spade, 8), M.memo('ap-bone-ds', () => { const m = bone.clone(); m.side = THREE.DoubleSide; return m; }), g, tailEnd.x - 0.12, tailEnd.y, tailEnd.z);
    sp.rotation.y = Math.PI;
    // chains up to the beams
    const cb = new GeometryBucket();
    for (const tt of [0.12, 0.45, 0.85]) {
      const p = spine.getPointAt(tt);
      const len = CY - 0.2 - (cy + p.y);
      cb.add(iron, new THREE.CylinderGeometry(0.004, 0.004, len, 4), new THREE.Matrix4().makeTranslation(cx + p.x, cy + p.y + len / 2, cz + p.z));
    }
    room.staticG.add(cb.build('serpent-chains'));
    room.bake(ribs);
    for (const w of wings) room.bake(w);
    room.proxy(g, new THREE.BoxGeometry(3.2, 0.6, 1.4), 0, 0.15, 0);
    let t0 = -10;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pp = V3(0, 0, 0), tg = V3(0, 0, 0);
    room.tick((_dt, t) => {
      const k = room.now - t0;
      const rattle = k > 0 && k < 3 ? Math.exp(-k * 1.2) : 0;
      g.rotation.y = 0.06 * Math.sin(t * 0.25) + rattle * 0.1 * Math.sin(k * 9);
      g.position.y = cy + 0.02 * Math.sin(t * 0.4);
      for (let i = 0; i < NV; i++) {
        spine.getPointAt(tv[i], pp);
        spine.getTangentAt(tv[i], tg);
        pp.y += rattle * 0.04 * Math.sin(k * 20 + i * 0.7);
        pp.z += 0.02 * Math.sin(t * 0.7 + i * 0.25) * (i / NV);
        q.setFromUnitVectors(V3(1, 0, 0), tg);
        const s = 1.2 - 0.7 * (i / NV);
        vert.setMatrixAt(i, m4.compose(pp, q, V3(s, s, s)));
      }
      vert.instanceMatrix.needsUpdate = true;
      jaw.rotation.z = -0.1 - (rattle > 0 ? 0.35 * Math.abs(Math.sin(k * 10)) : 0.05 * (1 + Math.sin(t * 0.5)));
      wings.forEach((w, i) => { w.rotation.x = 0.05 * Math.sin(t * 0.6 + i) + rattle * 0.25 * Math.sin(k * 12 + i); });
      sp.rotation.x = 0.3 * Math.sin(t * 0.8);
    });
    room.interactables.push({ object: g, activate(fx) { t0 = room.now; const p = room.toWorld(V3(cx, cy, cz)); fx.sound('creak', p); fx.toast('The old sky-serpent rattles its bones and clacks hello.', 'rgba(242,230,200,0.85)'); } });
  }

  // ★ Golden Ducks
  room.hideDucks('apothecary', [
    [V3(hx + 0.02, FL + 1.665, ZB + 0.035 + hd + 0.1), -0.4],     // on the mantel between the specimen jars
    [V3(-0.85, FL + 0.6, -3.3), 1.2],                            // nestled in the root barrel
    [V3(1.0, CY - 0.2, beamZ[2] - 0.0), Math.PI],                // up on the last beam
  ]);

  return room.finish(doorLeaves);
}
