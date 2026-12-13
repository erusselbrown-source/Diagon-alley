/**
 * The walk-in shop floor of Quality Quidditch Supplies.
 *
 * Room (shop-local metres): x ∈ [−XW, XW], z ∈ [ZB, ZP], entered through a
 * panelled vestibule behind the door (the big bay's spotlit broom diorama
 * sits behind the front partition). Warm and gleaming: honey chevron
 * parquet, crimson wainscot with a gold rail, emerald pinstripe walls,
 * cream ceiling with oak beams, bunting of team pennants overhead.
 *
 * Things to do / find (cast at them with the wand):
 *  1  The showcase broom under its glass dome — lifts, rolls, sparkles
 *  2  The restless iron ball in the chest — strains at its strap, bangs
 *  3  Goal hoops on the back wall — the red ball loops through a hoop
 *  4  Trophy shelf — the cups gleam, a fanfare
 *  5  Team robes on the mannequins — they twirl
 *  6  Brooms hanging from the ceiling — they swing and spin
 *  7  Counter bell — ding
 *  8  The broom-care kit — a puff of polish
 *  ★  The tiny winged golden ball flitting about the room — catch it!
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeometryBucket, PROFILES, extrudeProfile, mergeStatic, normalizeForMerge, type Animator, type Kit, type PlacedDoor } from '../../architecture/kit';
import type { SeededRandom } from '../../core/random';
import { LocalInstances, signTexture, type Interactable, type LocalLight, type Rect, type ShopInterior } from '../interior';
import { C, V3, at, canvas, lathe, parquetTexture, plasterTexture, run, tiledPlane, toTexture, type Run } from './eeylopsRoomKit';
import { SeededRandom as Rand } from '../../core/random';

export interface QuidditchRoomOptions { width: number; depth: number; storeyHeight: number; floor: number; door: PlacedDoor }

/** Original made-up teams: [name, primary, secondary, ink]. */
export const TEAMS: [string, string, string, string][] = [
  ['Thornbury Thunderers', '#9a1420', '#f0b429', '#fff2cc'],
  ['Kestrel Moor Kites', '#1d5fa8', '#f4f1e6', '#ffffff'],
  ['Grimsby Gargoyles', '#2c6a3a', '#c8c8c0', '#f4f4ec'],
  ['Dunmore Drakes', '#5a2a82', '#e8a020', '#ffe8b0'],
  ['Ashcombe Hornets', '#e8b010', '#1a1a1a', '#1a1a1a'],
];

/** Emerald wall with fine gold pinstripes and a tiny gold diamond between. */
function pinstripeTexture(): THREE.CanvasTexture {
  const S = 256;
  const [c, g] = canvas(S, S);
  g.fillStyle = '#1d5a3c'; g.fillRect(0, 0, S, S);
  for (let x = 0; x < S; x += 32) {
    g.fillStyle = 'rgba(10,40,24,0.35)'; g.fillRect(x + 10, 0, 12, S);
    g.fillStyle = '#d8a83a'; g.fillRect(x, 0, 2, S);
  }
  g.fillStyle = 'rgba(240,190,80,0.75)';
  for (let x = 16; x < S; x += 32) for (let y = 16; y < S; y += 64) { g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 4, y); g.lineTo(x, y + 6); g.lineTo(x - 4, y); g.fill(); }
  const rng = new Rand('qq-pin');
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(0,0,0,${rng.range(0.02, 0.06)})`; g.fillRect(rng.range(0, S), rng.range(0, S), 2, 2); }
  return toTexture(c);
}

/** Team poster: big crest, team name, an original slogan. */
export function posterTexture(team: [string, string, string, string], slogan: string): THREE.CanvasTexture {
  const W = 320, H = 440;
  const [c, g] = canvas(W, H);
  const [name, a, b2, ink] = team;
  g.fillStyle = a; g.fillRect(0, 0, W, H);
  g.fillStyle = b2; for (let i = -H; i < W; i += 60) { g.globalAlpha = 0.18; g.beginPath(); g.moveTo(i, H); g.lineTo(i + 30, H); g.lineTo(i + 30 + H, 0); g.lineTo(i + H, 0); g.fill(); }
  g.globalAlpha = 1;
  // crest: a shield with a stylised ball and crossed brooms
  g.fillStyle = b2; g.beginPath(); g.moveTo(W / 2, 60); g.lineTo(W / 2 + 90, 90); g.lineTo(W / 2 + 80, 210); g.quadraticCurveTo(W / 2, 290, W / 2, 300); g.quadraticCurveTo(W / 2, 290, W / 2 - 80, 210); g.lineTo(W / 2 - 90, 90); g.closePath(); g.fill();
  g.fillStyle = a; g.beginPath(); g.moveTo(W / 2, 78); g.lineTo(W / 2 + 74, 102); g.lineTo(W / 2 + 66, 202); g.quadraticCurveTo(W / 2, 270, W / 2, 278); g.quadraticCurveTo(W / 2, 270, W / 2 - 66, 202); g.lineTo(W / 2 - 74, 102); g.closePath(); g.fill();
  g.strokeStyle = b2; g.lineWidth = 7; g.lineCap = 'round';
  for (const s of [-1, 1]) { g.beginPath(); g.moveTo(W / 2 - 50 * s, 120); g.lineTo(W / 2 + 50 * s, 240); g.stroke(); }
  g.fillStyle = b2; g.beginPath(); g.arc(W / 2, 175, 24, 0, Math.PI * 2); g.fill();
  g.fillStyle = a; g.beginPath(); g.arc(W / 2, 175, 14, 0, Math.PI * 2); g.fill();
  g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  const words = name.toUpperCase().split(' ');
  const l1 = words.slice(0, -1).join(' '), l2 = words[words.length - 1];
  g.font = `900 ${Math.min(42, 520 / l1.length)}px Georgia, serif`; g.fillText(l1, W / 2, 335);
  g.font = `900 ${Math.min(50, 520 / l2.length)}px Georgia, serif`; g.fillText(l2, W / 2, 380);
  g.font = 'italic 19px Georgia, serif'; g.fillText(slogan, W / 2, 418);
  g.strokeStyle = b2; g.lineWidth = 8; g.strokeRect(6, 6, W - 12, H - 12);
  return toTexture(c, false);
}

/** Pennant: long triangle in team colours with the team's initials. */
function pennantTexture(team: [string, string, string, string]): THREE.CanvasTexture {
  const W = 256, H = 96;
  const [c, g] = canvas(W, H);
  const [name, a, b2, ink] = team;
  g.fillStyle = a; g.fillRect(0, 0, W, H);
  g.fillStyle = b2; g.fillRect(0, 0, 26, H);
  g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 30px Georgia, serif';
  g.fillText(name.split(' ').slice(0, 2).join(' ').toUpperCase(), 120, H / 2 + 2);
  return toTexture(c, false);
}

/** Robe panel texture (vertical team stripe down the front, piping). */
function robeTexture(team: [string, string, string, string]): THREE.CanvasTexture {
  const S = 256;
  const [c, g] = canvas(S, S);
  const [, a, b2] = team;
  g.fillStyle = a; g.fillRect(0, 0, S, S);
  g.fillStyle = b2; g.fillRect(S * 0.47, 0, S * 0.06, S); g.fillRect(0, S * 0.9, S, S * 0.04);
  g.fillStyle = 'rgba(0,0,0,0.12)';
  for (let x = 0; x < S; x += 16) g.fillRect(x, 0, 6, S);
  return toTexture(c, false);
}

/** A sleek racing broom (unit length ≈ 1.9 m along +X, tail at −X). */
function broomParts(): { handle: THREE.BufferGeometry; tail: THREE.BufferGeometry; brass: THREE.BufferGeometry } {
  const handle = lathe([[0, -0.95], [0.017, -0.94], [0.019, -0.6], [0.017, 0.0], [0.015, 0.7], [0.012, 0.88], [0.016, 0.92], [0, 0.95]], 12).rotateZ(-Math.PI / 2).translate(0.35, 0, 0);
  const tail = mergeGeometries([
    normalizeForMerge(lathe([[0.02, 0], [0.045, 0.06], [0.085, 0.25], [0.105, 0.45], [0.1, 0.6], [0.06, 0.64], [0, 0.645]], 18).rotateZ(Math.PI / 2).translate(-0.5, 0, 0)),
  ])!;
  const brass = mergeGeometries([
    normalizeForMerge(new THREE.TorusGeometry(0.03, 0.006, 6, 18).rotateY(Math.PI / 2).translate(-0.53, 0, 0)),
    normalizeForMerge(new THREE.TorusGeometry(0.024, 0.005, 6, 18).rotateY(Math.PI / 2).translate(-0.47, 0, 0)),
    normalizeForMerge(new THREE.TorusGeometry(0.017, 0.004, 6, 14).rotateY(Math.PI / 2).translate(1.2, 0, 0)),
    normalizeForMerge(new THREE.BoxGeometry(0.02, 0.05, 0.12).translate(-0.3, -0.045, 0)),
    normalizeForMerge(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 6).translate(-0.3, -0.02, 0)),
  ])!;
  return { handle, tail, brass };
}

function twigTexture(): THREE.CanvasTexture {
  const S = 128;
  const [c, g] = canvas(S, S);
  g.fillStyle = '#b88a4a'; g.fillRect(0, 0, S, S);
  const rng = new Rand('qq-twigs');
  for (let i = 0; i < 160; i++) {
    const x = rng.range(0, S), w = rng.range(0.6, 2.2);
    g.fillStyle = rng.chance(0.5) ? `rgba(90,55,20,${rng.range(0.3, 0.7)})` : `rgba(255,220,150,${rng.range(0.2, 0.5)})`;
    g.fillRect(x, 0, w, S);
  }
  return toTexture(c);
}

export function buildQuidditchInterior(kit: Kit, rng: SeededRandom, o: QuidditchRoomOptions): ShopInterior {
  const M = kit.mats;
  const FL = o.floor, CY = o.storeyHeight - 0.18, XW = o.width / 2 - 0.3, ZB = -o.depth + 0.3, ZP = -2.15, ZF = -0.3;
  const DX = o.door.x, VX = Math.max(0.6, o.door.width / 2 + 0.05);
  const VL = DX - VX, VR = DX + VX;
  const group = new THREE.Group();
  group.name = 'quidditch-interior';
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
  let now = 0;
  const toWorld = (p: THREE.Vector3) => p.clone().applyMatrix4(group.matrixWorld);
  const P = <T,>(a: readonly T[]) => rng.pick(a);

  // ---- Materials --------------------------------------------------------------------------
  const oak = M.get('oak'), brass = M.get('brass'), leather = M.get('leather'), velvet = M.get('velvet');
  const crimson = M.tinted('paint-oxblood', 0xffd0d0, 'qq-crimson');
  const honey = M.tinted('oak', 0xd8a878, 'qq-honey');
  const cream = M.get('paint-cream');
  const floorTex = parquetTexture('qq-floor');
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.42, envMapIntensity: 1.3, emissive: 0x5a3418, emissiveMap: floorTex, emissiveIntensity: 0.35 });
  floorMat.name = 'qq-floor';
  const wallMat = new THREE.MeshStandardMaterial({ map: pinstripeTexture(), roughness: 0.8, emissive: 0x1a3a20, emissiveIntensity: 0.25 });
  wallMat.name = 'qq-wall';
  const ceilMat = new THREE.MeshStandardMaterial({ map: plasterTexture('qq-ceiling', '#f4e2bc'), roughness: 0.9, emissive: 0x5a3a18, emissiveIntensity: 0.22 });
  ceilMat.name = 'qq-ceiling';
  const gold = M.memo('qq-gold', () => new THREE.MeshStandardMaterial({ color: 0xffc640, metalness: 1, roughness: 0.22, emissive: 0x6a4200, emissiveIntensity: 0.55 }));
  const glassMat = M.memo('qq-glass', () => new THREE.MeshStandardMaterial({ color: 0xf0f8ff, roughness: 0.03, transparent: true, opacity: 0.08, envMapIntensity: 2, depthWrite: false, side: THREE.DoubleSide }));
  const handleMat = M.memo('qq-handle', () => { const m = oak.clone(); m.name = 'qq-handle'; m.color.setRGB(0.62, 0.36, 0.2); m.roughness = 0.2; return m; }) as THREE.MeshStandardMaterial;
  const twigMat = M.memo('qq-twig', () => new THREE.MeshStandardMaterial({ map: twigTexture(), roughness: 0.85, side: THREE.DoubleSide, emissive: 0x3a2008, emissiveIntensity: 0.2 }));
  const flat = (hex: number, rough = 0.6) => M.memo(`qq-flat-${hex}-${rough}`, () => new THREE.MeshStandardMaterial({ color: hex, roughness: rough })) as THREE.MeshStandardMaterial;
  const signMat = (key: string, lines: string[], so: Parameters<typeof signTexture>[1] = {}) => M.memo(`qq-sign-${key}`, () => {
    const t = signTexture(lines, so);
    return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.15, roughness: 0.7 });
  });
  const texMat = (key: string, make: () => THREE.Texture, glow = 0.15, side: THREE.Side = THREE.FrontSide) => M.memo(`qq-tex-${key}`, () => {
    const t = make();
    return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: glow, roughness: 0.8, side });
  });

  // Instanced stock: brooms (handle/tail/brass), cups, boxes, tins
  const bp = broomParts();
  inst.define('b-handle', bp.handle, M.displayFrom('qq-handle', handleMat, 0.2));
  inst.define('b-tail', bp.tail, M.displayFrom('qq-twigs', twigMat, 0.2));
  inst.define('b-brass', bp.brass, M.display('brass', 0.2));
  inst.define('cup', lathe([[0, 0], [0.07, 0], [0.07, 0.02], [0.02, 0.04], [0.018, 0.12], [0.035, 0.14], [0.09, 0.2], [0.1, 0.3], [0.092, 0.31], [0.08, 0.22], [0, 0.18]], 20), M.displayFrom('qq-cupbase', M.memo('qq-cupbase-m', () => new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.2 })), 0.5));
  inst.define('box', new THREE.BoxGeometry(1, 1, 1), M.display('paint-cream', 0.3));
  inst.define('tin', new THREE.CylinderGeometry(0.5, 0.5, 1, 14), M.display('paint-cream', 0.35));
  const broomAt = (x: number, y: number, z: number, rot: [number, number, number], s = 1, col?: number) => {
    const c = col ?? P([0xffffff, 0xf0d0b0, 0xd0a080, 0xffe0c0]);
    inst.put('b-handle', x, y, z, { x: s, y: s, z: s }, c, rot);
    inst.put('b-tail', x, y, z, { x: s, y: s, z: s }, 0xffffff, rot);
    inst.put('b-brass', x, y, z, { x: s, y: s, z: s }, 0xffe0a0, rot);
  };

  // ---- Shell ---------------------------------------------------------------------------------
  const floorGeo = tiledPlane(XW * 2, ZF - ZB, 2.4).rotateX(-Math.PI / 2);
  b.add(floorMat, floorGeo, new THREE.Matrix4().makeTranslation(0, FL, (ZF + ZB) / 2));
  b.box(oak, XW * 2, 0.1, ZF - ZB, 0.01, { x: 0, y: FL - 0.052, z: (ZF + ZB) / 2 });
  b.add(ceilMat, tiledPlane(XW * 2, ZF - ZB, 2.0).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, CY, (ZF + ZB) / 2));
  b.box(oak, XW * 2, 0.08, ZF - ZB, 0.01, { x: 0, y: CY + 0.045, z: (ZF + ZB) / 2 });
  // ceiling beams (along z) + cross beams
  for (const x of [-XW + 1.5, 0, XW - 1.5]) b.box(honey, 0.16, 0.2, ZP - ZB, 0.02, { x, y: CY - 0.1, z: (ZP + ZB) / 2 });
  for (let z = ZP - 1.6; z > ZB + 0.5; z -= 2.2) b.box(honey, XW * 2, 0.16, 0.14, 0.02, { x: 0, y: CY - 0.08, z });
  // partition behind the bay diorama + vestibule
  b.box(crimson, VL + XW, CY - FL, 0.08, 0.01, { x: (VL - XW) / 2, y: (FL + CY) / 2, z: ZP + 0.04 });
  if (XW - VR > 0.1) b.box(crimson, XW - VR, CY - FL, 0.08, 0.01, { x: (XW + VR) / 2 + 0.04, y: (FL + CY) / 2, z: ZP + 0.04 });
  b.box(crimson, 0.08, CY - FL, ZF - ZP, 0.01, { x: VL - 0.04, y: (FL + CY) / 2, z: (ZF + ZP) / 2 });
  b.box(crimson, 0.08, CY - FL, ZF - ZP, 0.01, { x: VR + 0.04, y: (FL + CY) / 2, z: (ZF + ZP) / 2 });
  b.box(crimson, VX * 2, CY - FL - 2.75, 0.12, 0.01, { x: DX, y: (FL + 2.75 + CY) / 2, z: ZP });
  b.add(gold, extrudeProfile(PROFILES.cornice(0.1), VX * 2 + 0.1), new THREE.Matrix4().makeRotationY(Math.PI).setPosition(DX + VX + 0.05, FL + 2.65, ZP - 0.06));
  for (const sx of [-1, 1]) b.box(honey, 0.14, 2.6, 0.16, 0.02, { x: DX + sx * (VX + 0.03), y: FL + 1.3, z: ZP });

  const runs = [
    run(-XW, ZP, -XW, ZB), run(-XW, ZB, XW, ZB), run(XW, ZB, XW, ZP),
    ...(XW - VR > 0.1 ? [run(XW, ZP, VR, ZP)] : []),
    run(VR, ZP, VR, ZF), run(VL, ZF, VL, ZP), run(VL, ZP, -XW, ZP),
  ];
  const [rLeft, , rRight] = runs;
  const rPartL = runs[runs.length - 1];
  const DADO = 1.0;
  for (const r of runs) {
    const L = r.len;
    const rb = new GeometryBucket();
    const ph = CY - 0.22 - (FL + DADO + 0.05);
    rb.add(wallMat, tiledPlane(L, ph, 0.9), new THREE.Matrix4().makeTranslation(L / 2, FL + DADO + 0.05 + ph / 2, 0.004));
    rb.box(crimson, L, DADO, 0.02, 0.004, { x: L / 2, y: FL + DADO / 2, z: 0.012 });
    for (let u = 0.12; u + 0.5 <= L - 0.08; u += 0.62) {
      rb.box(crimson, 0.5, DADO - 0.36, 0.025, 0.012, { x: u + 0.25, y: FL + 0.18 + (DADO - 0.36) / 2 + 0.05, z: 0.028 });
      rb.box(gold, 0.44, 0.012, 0.006, 0.002, { x: u + 0.25, y: FL + 0.2 + (DADO - 0.36) + 0.03, z: 0.04 });
    }
    rb.box(honey, L, 0.16, 0.035, 0.008, { x: L / 2, y: FL + 0.08, z: 0.018 });
    rb.box(honey, L, 0.06, 0.06, 0.012, { x: L / 2, y: FL + DADO + 0.03, z: 0.03 });
    rb.box(gold, L, 0.02, 0.012, 0.003, { x: L / 2, y: FL + DADO + 0.065, z: 0.055 });
    rb.box(gold, L, 0.025, 0.02, 0.004, { x: L / 2, y: CY - 0.62, z: 0.012 }); // picture rail
    rb.add(cream, extrudeProfile(PROFILES.cornice(0.18), L), new THREE.Matrix4().makeTranslation(0, CY - 0.24, 0));
    const g = rb.build('wall-run');
    g.applyMatrix4(r.m);
    staticG.add(g);
  }

  const framed = (r: Run, u: number, y: number, w: number, h: number, mat: THREE.Material, frameMat: THREE.Material = gold, tilt = 0) => {
    const fb = new GeometryBucket();
    fb.box(frameMat, w + 0.08, h + 0.08, 0.035, 0.012, { x: 0, y: 0, z: 0.0175 });
    const fg = fb.build('frame');
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    face.position.z = 0.037;
    fg.add(face);
    fg.applyMatrix4(new THREE.Matrix4().makeRotationZ(tilt).setPosition(u, y, 0.01).premultiply(r.m));
    staticG.add(fg);
  };

  // ---- Left wall: horizontal broom racks (3 tiers) -----------------------------------------------
  {
    const rb = new GeometryBucket();
    const u0 = 0.35, u1 = Math.min(rLeft.len - 1.2, 4.6);
    const ys = [FL + 1.2, FL + 1.75, FL + 2.3];
    for (const y of ys) {
      rb.box(honey, u1 - u0, 0.1, 0.03, 0.01, { x: (u0 + u1) / 2, y: y - 0.1, z: 0.015 });
      for (const u of [u0 + 0.25, (u0 + u1) / 2 - 0.15, (u0 + u1) / 2 + 0.15, u1 - 0.25]) {
        rb.add(brass, new THREE.CylinderGeometry(0.012, 0.012, 0.16, 8).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(u, y - 0.06, 0.08));
        rb.add(brass, new THREE.SphereGeometry(0.02, 8, 6), new THREE.Matrix4().makeTranslation(u, y - 0.04, 0.16));
      }
    }
    const g = rb.build('broom-rack-left');
    g.applyMatrix4(rLeft.m);
    staticG.add(g);
    const half = (u1 - u0) / 2;
    for (const y of ys) {
      for (const k of [0, 1]) {
        const uc = u0 + half * (k + 0.5);
        const p = at(rLeft, uc, y - 0.02 + 0.017, 0.12);
        broomAt(p.x, p.y, p.z, [0, rLeft.phi + (k ? Math.PI : 0), 0], Math.min(1, (half - 0.08) / 2.45));
      }
    }
    // price tickets under each tier
    framed(rLeft, u0 + 0.5, ys[0] - 0.42, 0.42, 0.24, signMat('price1', ['SWIFTWING 7', '48 Galleons'], { w: 256, h: 146, ground: '#f6ecd0', ink: '#5a0e14', accent: '#5a0e14' }), honey);
    framed(rLeft, u1 - 0.5, ys[0] - 0.42, 0.42, 0.24, signMat('price2', ['CLOUDCUTTER', '35 Galleons'], { w: 256, h: 146, ground: '#f6ecd0', ink: '#1d3a5a', accent: '#1d3a5a' }), honey);
    blockers.push({ x0: -XW, x1: -XW + 0.32, z0: ZP - u1, z1: ZP - u0 });
    // posters above
    framed(rLeft, u0 + 0.75, FL + 3.15, 0.62, 0.85, texMat('poster0', () => posterTexture(TEAMS[0], 'Thunder from the stands')));
    framed(rLeft, u0 + 2.0, FL + 3.15, 0.62, 0.85, texMat('poster1', () => posterTexture(TEAMS[1], 'Fly high, fly fair')));
    framed(rLeft, u0 + 3.25, FL + 3.15, 0.62, 0.85, texMat('poster3', () => posterTexture(TEAMS[3], 'Fire in the wings')));
  }

  // ---- Right wall: upright broom stand + pennants ---------------------------------------------------
  {
    const rb = new GeometryBucket();
    const u0 = 2.3, u1 = Math.min(rRight.len - 0.3, 6.2);
    rb.box(honey, u1 - u0, 0.12, 0.42, 0.015, { x: (u0 + u1) / 2, y: FL + 0.06, z: 0.21 });
    rb.box(honey, u1 - u0, 0.05, 0.1, 0.01, { x: (u0 + u1) / 2, y: FL + 1.55, z: 0.08 });
    rb.box(gold, u1 - u0, 0.015, 0.01, 0.003, { x: (u0 + u1) / 2, y: FL + 1.53, z: 0.135 });
    for (const u of [u0 + 0.04, u1 - 0.04]) rb.box(honey, 0.06, 1.6, 0.42, 0.01, { x: u, y: FL + 0.8, z: 0.21 });
    const n = Math.floor((u1 - u0 - 0.2) / 0.32);
    const g = rb.build('broom-stand');
    g.applyMatrix4(rRight.m);
    staticG.add(g);
    for (let i = 0; i < n; i++) {
      const u = u0 + 0.2 + i * 0.32;
      // standing on its tail, leaning back into the rack slot
      const p = at(rRight, u, FL + 0.12 + 0.5 * 0.92 + 0.645 * 0.92, 0.17);
      broomAt(p.x, p.y, p.z, [0, rRight.phi + rng.range(-0.3, 0.3), Math.PI / 2], 0.92);
    }
    blockers.push({ x0: XW - 0.48, x1: XW, z0: ZB + u0, z1: ZB + u1 });
    framed(rRight, (u0 + u1) / 2, FL + 3.05, 1.5, 0.5, signMat('racing', ['RACING BROOMS', 'test flights by appointment', ''], { w: 512, h: 170, ground: '#5a0e14', ink: '#ffd76a', accent: '#ffd76a', italicLast: true }));
    framed(rRight, u0 + 0.3 - 0.95, FL + 2.0, 0.55, 0.75, texMat('poster2', () => posterTexture(TEAMS[2], 'Stone-cold steady')));
  }

  // ---- Bunting across the ceiling ------------------------------------------------------------
  {
    const penMats = TEAMS.map((t, i) => texMat(`pen-${i}`, () => pennantTexture(t), 0.25, THREE.DoubleSide));
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, -0.34, 0, 0.0, -0.34, 0], 3));
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.Float32BufferAttribute([-0.11, 0, 0, 0.11, 0, 0, 0, -0.36, 0], 3));
    tri.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    tri.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 0.5], 2));
    const lines: [THREE.Vector3, THREE.Vector3][] = [
      [V3(-XW + 0.1, CY - 0.3, ZP - 0.5), V3(XW - 0.1, CY - 0.3, ZB + 1.6)],
      [V3(-XW + 0.1, CY - 0.3, ZB + 1.6), V3(XW - 0.1, CY - 0.3, ZP - 0.5)],
    ];
    const cord = new GeometryBucket();
    const flags: THREE.Mesh[] = [];
    lines.forEach(([a, c], li) => {
      const mid = a.clone().lerp(c, 0.5).add(V3(0, -0.5, 0));
      const curve = new THREE.QuadraticBezierCurve3(a, mid, c);
      cord.add(M.get('paint-cream'), new THREE.TubeGeometry(curve, 40, 0.004, 4, false));
      const n = Math.floor(curve.getLength() / 0.3);
      for (let i = 1; i < n; i++) {
        const p = curve.getPointAt(i / n), tan = curve.getTangentAt(i / n);
        const f = new THREE.Mesh(tri, penMats[(i + li * 2) % penMats.length]);
        f.position.copy(p);
        f.rotation.y = Math.atan2(-tan.z, tan.x);
        staticG.add(f);
        flags.push(f);
      }
    });
    staticG.add(cord.build('bunting-cord'));
    void pg;
  }

  // ---- Counter (back right), trophy shelf and goal hoops behind it ------------------------------
  const cx0 = -0.2, cx1 = XW - 0.02, cz0 = ZB + 1.25, cz1 = ZB + 0.62, CH = 1.0;
  const counterTop = FL + CH;
  {
    const cb = new GeometryBucket();
    cb.box(crimson, cx1 - cx0, CH - 0.07, cz0 - cz1, 0.02, { x: (cx0 + cx1) / 2, y: FL + (CH - 0.07) / 2, z: (cz0 + cz1) / 2 });
    cb.box(honey, cx1 - cx0 + 0.1, 0.07, cz0 - cz1 + 0.12, 0.02, { x: (cx0 + cx1) / 2 - 0.05, y: FL + CH - 0.035, z: (cz0 + cz1) / 2 + 0.04 });
    for (let x = cx0 + 0.15; x < cx1 - 0.4; x += 0.62) {
      cb.box(crimson, 0.5, 0.56, 0.03, 0.012, { x: x + 0.25, y: FL + 0.5, z: cz0 + 0.015 });
      cb.box(gold, 0.42, 0.012, 0.008, 0.002, { x: x + 0.25, y: FL + 0.79, z: cz0 + 0.035 });
      cb.box(gold, 0.42, 0.012, 0.008, 0.002, { x: x + 0.25, y: FL + 0.21, z: cz0 + 0.035 });
      cb.add(gold, new THREE.TorusGeometry(0.08, 0.01, 8, 24), new THREE.Matrix4().makeTranslation(x + 0.25, FL + 0.5, cz0 + 0.04));
    }
    cb.box(honey, cx1 - cx0, 0.12, 0.06, 0.01, { x: (cx0 + cx1) / 2, y: FL + 0.06, z: cz0 - 0.02 });
    // trophy shelves on the back wall
    const sy = [FL + 1.55, FL + 2.05];
    for (const y of sy) {
      cb.add(honey, new THREE.BoxGeometry(2.6, 0.04, 0.3), new THREE.Matrix4().makeTranslation(1.25, y, ZB + 0.03 + 0.15));
      for (const x of [0.1, 2.4]) cb.add(gold, new THREE.BoxGeometry(0.03, 0.14, 0.2).translate(0, -0.08, 0), new THREE.Matrix4().makeTranslation(x, y, ZB + 0.13));
      cb.box(gold, 2.6, 0.015, 0.01, 0.003, { x: 1.25, y: y + 0.005, z: ZB + 0.335 });
    }
    staticG.add(cb.build('counter'));
    blockers.push({ x0: cx0 - 0.08, x1: XW, z0: ZB, z1: cz0 + 0.1 });
    // stock behind the counter: broom-care kits, tins of polish
    for (let i = 0; i < 6; i++) inst.put('box', 1.9 + (i % 3) * 0.28, FL + 0.11 + Math.floor(i / 3) * 0.2, ZB + 0.35, { x: 0.25, y: 0.19, z: 0.22 }, P([0x9a1420, 0x2c6a3a, 0x1d5fa8, 0xe8b010]), [0, rng.range(-0.1, 0.1), 0]);
  }
  // Trophies (interactive: they gleam)
  {
    const g = new THREE.Group();
    g.name = 'trophies';
    group.add(g);
    const cups: THREE.Mesh[] = [];
    const cupGeo = lathe([[0, 0], [0.07, 0], [0.07, 0.02], [0.02, 0.04], [0.018, 0.12], [0.035, 0.14], [0.09, 0.2], [0.1, 0.3], [0.092, 0.31], [0.08, 0.22], [0, 0.18]], 22);
    const handleGeo = new THREE.TorusGeometry(0.045, 0.008, 6, 14, Math.PI).rotateZ(-Math.PI / 2);
    // cup + both handles baked into one geometry (one draw per trophy)
    const cupFull = mergeGeometries([cupGeo, ...[-1, 1].map((sx) => handleGeo.clone().rotateY(sx > 0 ? 0 : Math.PI).translate(sx * 0.1, 0.24, 0))].map((x) => normalizeForMerge(x.clone())), false)!;
    const shine = new THREE.MeshStandardMaterial({ color: 0xffc640, metalness: 1, roughness: 0.18, emissive: 0x7a5200, emissiveIntensity: 0.6 });
    const shineS = new THREE.MeshStandardMaterial({ color: 0xeef2f6, metalness: 1, roughness: 0.15, emissive: 0x40464c, emissiveIntensity: 0.5 });
    [[0.35, 0], [0.8, 1], [1.3, 0], [1.85, 1], [2.2, 0], [0.55, 2], [1.05, 3], [1.6, 2], [2.1, 3]].forEach(([x, k], i) => {
      const tier = k >= 2 ? 1 : 0;
      const silverCup = k % 2 === 1;
      const s = i === 2 ? 1.5 : rng.range(0.75, 1.1);
      const cup = new THREE.Mesh(cupFull, silverCup ? shineS : shine);
      cup.position.set(x, [FL + 1.57, FL + 2.07][tier], ZB + 0.2);
      cup.scale.setScalar(s);
      g.add(cup);
      cups.push(cup);
    });
    // plinth plaque under the big cup
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.1), signMat('cup', ['Regional Cup — Runners-up'], { w: 400, h: 118, ground: '#2a1a08', ink: '#ffd76a', accent: '#ffd76a' }));
    plaque.position.set(1.3, FL + 1.5, ZB + 0.34);
    staticG.add(plaque);
    let t0 = -10;
    tickers.push(() => {
      const k = now - t0;
      const e = k > 0 && k < 2.5 ? Math.sin((k / 2.5) * Math.PI) : 0;
      shine.emissiveIntensity = 0.6 + 3.5 * e; shineS.emissiveIntensity = 0.5 + 3 * e;
      cups.forEach((c, i) => { c.rotation.y = e * Math.sin(k * 6 + i) * 0.3; });
    });
    interactables.push({ object: g, activate(fx) { t0 = now; fx.sound('fanfare', toWorld(V3(1.25, FL + 1.8, ZB + 0.3))); fx.sparkle(toWorld(V3(1.25, FL + 1.9, ZB + 0.45)), [C(0xffd76a), C(0xffffff)], 80, 1.6); fx.toast('The trophies gleam. (Mostly runners-up. Proudly.)', 'rgba(255,215,106,0.85)'); } });
  }
  // Goal hoops on the back wall, left of the trophy shelf
  const hoopC: THREE.Vector3[] = [];
  {
    const g = new THREE.Group();
    g.name = 'goal-hoops';
    group.add(g);
    const hb = new GeometryBucket();
    [[-2.2, 2.75, 0.22], [-1.55, 3.25, 0.26], [-0.9, 2.95, 0.22]].forEach(([x, y, r]) => {
      hb.add(gold, new THREE.TorusGeometry(r, 0.022, 10, 40), new THREE.Matrix4().makeTranslation(x, FL + y, ZB + 0.16));
      hb.add(gold, new THREE.CylinderGeometry(0.02, 0.025, y - r - 0.6, 10), new THREE.Matrix4().makeTranslation(x, FL + 0.6 + (y - r - 0.6) / 2, ZB + 0.16));
      hb.add(gold, new THREE.SphereGeometry(0.035, 10, 8), new THREE.Matrix4().makeTranslation(x, FL + y + r + 0.03, ZB + 0.16));
      for (const yy of [FL + 0.9, FL + y - r - 0.2]) hb.box(brass, 0.06, 0.05, 0.14, 0.01, { x, y: yy, z: ZB + 0.08 });
      hoopC.push(V3(x, FL + y, ZB + 0.16));
    });
    // a little pitch painted on a board behind the hoops
    g.add(hb.build('hoops'));
    const prox = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.2, 0.2), new THREE.MeshBasicMaterial({ visible: false }));
    prox.position.set(-1.55, FL + 3.0, ZB + 0.18);
    g.add(prox);
  }

  // ---- Mannequins in team robes (back-left) ---------------------------------------------------------
  {
    const spots: [number, number, number][] = [[-XW + 0.55, ZB + 1.25, 0], [-XW + 1.45, ZB + 0.85, 4]];
    spots.forEach(([x, z, ti], k) => {
      const g = new THREE.Group();
      g.name = `mannequin-${k}`;
      g.position.set(x, FL, z);
      g.rotation.y = k ? -0.25 : 0.35;
      group.add(g);
      const plinth = new THREE.Mesh(lathe([[0, 0], [0.32, 0], [0.33, 0.04], [0.3, 0.1], [0, 0.1]], 28), honey);
      g.add(plinth);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 8).translate(0, 0.35, 0), brass);
      g.add(pole);
      const spin = new THREE.Group();
      g.add(spin);
      const robeMat = texMat(`robe-${ti}`, () => robeTexture(TEAMS[ti]), 0.08);
      // robe: flared lathe (front seam stripe faces +Z), sleeves, hood folded at the back, collar
      const robe = new THREE.Mesh(lathe([[0, 0.45], [0.3, 0.46], [0.27, 0.8], [0.22, 1.2], [0.2, 1.38], [0.22, 1.48], [0.15, 1.55], [0.06, 1.58], [0, 1.58]], 28).rotateY(-Math.PI / 2), robeMat);
      spin.add(robe);
      for (const sx of [-1, 1]) {
        const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.55, 12, 1, true).translate(0, -0.27, 0), robeMat);
        sl.position.set(sx * 0.22, 1.47, 0); sl.rotation.z = sx * 0.28;
        spin.add(sl);
      }
      const hood = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 0.7), robeMat);
      hood.position.set(0, 1.5, -0.12); hood.rotation.x = -0.6;
      spin.add(hood);
      // faceless form: smooth neck + egg head in pale linen
      const linen = flat(0xe8dcc4, 0.85);
      spin.add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.12, 12).translate(0, 1.62, 0), linen));
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14).scale(0.85, 1.12, 0.92), linen);
      head.position.y = 1.78;
      spin.add(head);
      // gloves and a team scarf
      const [, a, b2] = TEAMS[ti];
      const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.03, 8, 20).scale(1, 1, 0.8).rotateX(Math.PI / 2), flat(parseInt(b2.slice(1), 16), 0.9));
      scarf.position.y = 1.56;
      spin.add(scarf);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.42, 0.015), flat(parseInt(a.slice(1), 16), 0.9));
      tail.position.set(0.07, 1.33, 0.2); tail.rotation.set(-0.15, 0, 0.08);
      spin.add(tail);
      // bake the static parts of the form (the flaring robe stays its own mesh)
      robe.userData.keep = true;
      spin.add(mergeStatic(spin, `mannequin-${k}-form`));
      circles.push({ x, z, r: 0.38 });
      let t0 = -10;
      tickers.push((_dt, t) => {
        const kk = now - t0;
        spin.rotation.y = kk > 0 && kk < 1.6 ? Math.PI * 2 * (1 - Math.cos((kk / 1.6) * Math.PI)) / 2 : 0.04 * Math.sin(t * 0.6 + k);
        robe.scale.set(1 + (kk > 0 && kk < 1.6 ? 0.12 * Math.sin((kk / 1.6) * Math.PI) : 0), 1, 1 + (kk > 0 && kk < 1.6 ? 0.12 * Math.sin((kk / 1.6) * Math.PI) : 0));
      });
      interactables.push({ object: g, activate(fx) { t0 = now; fx.sound('swish', toWorld(V3(x, FL + 1.2, z))); fx.toast(`${TEAMS[ti][0]} home robes — a twirl for the customer.`, 'rgba(255,215,106,0.8)'); } });
    });
  }

  // ---- Showcase broom on a velvet plinth under a glass dome (centre) -----------------------------------
  const SCX = -0.75, SCZ = ZB + 3.3;
  {
    const sb = new GeometryBucket();
    sb.add(honey, lathe([[0, 0], [0.5, 0], [0.52, 0.04], [0.48, 0.1], [0.44, 0.12], [0.42, 0.75], [0.46, 0.8], [0.5, 0.84], [0, 0.84]], 8), new THREE.Matrix4().makeRotationY(Math.PI / 8).setPosition(SCX, FL, SCZ));
    sb.add(velvet, new THREE.CylinderGeometry(0.47, 0.48, 0.06, 8), new THREE.Matrix4().makeRotationY(Math.PI / 8).setPosition(SCX, FL + 0.87, SCZ));
    sb.add(gold, new THREE.TorusGeometry(0.432, 0.012, 6, 40).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(SCX, FL + 0.9, SCZ));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; sb.add(gold, new THREE.SphereGeometry(0.02, 8, 6), new THREE.Matrix4().makeTranslation(SCX + Math.cos(a) * 0.43, FL + 0.45, SCZ + Math.sin(a) * 0.43)); }
    staticG.add(sb.build('showcase-plinth'));
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.14), signMat('star', ['THE COMET-TAIL X', 'fastest in the shop'], { w: 400, h: 156, ground: '#2a1a08', ink: '#ffd76a', accent: '#ffd76a', italicLast: true }));
    plaque.position.set(SCX, FL + 0.55, SCZ + 0.462);
    staticG.add(plaque);
    // glass case
    const glass = new THREE.Group();
    glass.position.set(SCX, FL + 0.9, SCZ);
    group.add(glass);
    glass.add(new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 1.0, 32, 1, true).translate(0, 0.5, 0), glassMat));
    glass.add(new THREE.Mesh(new THREE.SphereGeometry(0.43, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.0, 0), glassMat));
    glass.add(new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.012, 6, 40).rotateX(Math.PI / 2).translate(0, 1.0, 0), brass));
    glass.add(new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8).translate(0, 1.45, 0), gold));
    // the broom itself
    const holder = new THREE.Group();
    holder.position.set(SCX, FL + 1.38, SCZ);
    group.add(holder);
    const hero = new THREE.Group();
    holder.add(hero);
    const heroHandle = M.memo('qq-hero-handle', () => { const m = handleMat.clone(); m.name = 'qq-hero-handle'; m.color.setRGB(0.5, 0.22, 0.1); m.roughness = 0.12; m.emissive = new THREE.Color(0.6, 0.3, 0.12); m.emissiveMap = m.map; m.emissiveIntensity = 0.6; return m; });
    // centre the broom (tail tip −1.145 … handle tip 1.3) so it spins clear of the 0.43 m dome
    const heroInner = new THREE.Group();
    heroInner.position.x = -0.0775;
    heroInner.add(new THREE.Mesh(bp.handle, heroHandle), new THREE.Mesh(bp.tail, twigMat), new THREE.Mesh(bp.brass, gold));
    hero.add(heroInner);
    hero.scale.setScalar(0.33);
    hero.rotation.y = 0.5;
    const prox = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.5, 12).translate(0, 0.75, 0), new THREE.MeshBasicMaterial({ visible: false }));
    prox.position.set(SCX, FL + 0.84, SCZ);
    group.add(prox);
    circles.push({ x: SCX, z: SCZ, r: 0.56 });
    let t0 = -10;
    tickers.push((_dt, t) => {
      const k = now - t0;
      const act = k > 0 && k < 3 ? Math.sin((k / 3) * Math.PI) : 0;
      holder.position.y = FL + 1.38 + 0.04 * Math.sin(t * 1.3) + 0.12 * act;
      hero.rotation.set(0.05 * Math.sin(t * 0.9) + (k > 0 && k < 3 ? Math.PI * 2 * Math.min(1, k / 2.4) : 0), 0.5 + t * 0.25, 0.08 * Math.sin(t * 1.1), 'YXZ');
    });
    lights.push({ position: V3(SCX, CY - 0.4, SCZ), color: C(0xfff0d0), distance: 4, decay: 1.4, intensity: () => 4 + 6 * (now - t0 > 0 && now - t0 < 3 ? Math.sin(((now - t0) / 3) * Math.PI) : 0) });
    // the spotlight fixture on the beam
    const sp = new GeometryBucket();
    sp.add(brass, lathe([[0, 0], [0.06, 0], [0.1, -0.12], [0.09, -0.13], [0.05, -0.02], [0, -0.02]], 18), new THREE.Matrix4().makeTranslation(SCX, CY - 0.05, SCZ));
    sp.add(M.glow(0xfff0c0, 3), new THREE.CircleGeometry(0.085, 18).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(SCX, CY - 0.17, SCZ));
    staticG.add(sp.build('spot'));
    interactables.push({ object: prox, activate(fx) { if (now - t0 < 3) return; t0 = now; fx.sound('whistle', toWorld(V3(SCX, FL + 1.4, SCZ))); fx.sparkle(toWorld(V3(SCX, FL + 1.45, SCZ)), [C(0xffd76a), C(0xffffff), C(0xff8a3a)], 60, 1.4); fx.toast('The Comet-Tail X does a barrel roll inside its case. Showing off.', 'rgba(255,215,106,0.85)'); } });
  }

  // ---- Ball chest (leather straps; a restless iron ball) -----------------------------------------------
  const CHX = 1.05, CHZ = ZB + 2.75;
  const quaffle = new THREE.Group();
  const quaffleRest = V3(CHX - 0.22, FL + 0.47, CHZ);
  {
    const g = new THREE.Group();
    g.name = 'ball-chest';
    g.position.set(CHX, FL, CHZ);
    g.rotation.y = 0;
    group.add(g);
    const cb = new GeometryBucket();
    const w = 0.95, d = 0.52, h = 0.42;
    cb.box(oak, w, 0.04, d, 0.01, { x: 0, y: 0.02, z: 0 });
    cb.box(oak, w, h, 0.035, 0.01, { x: 0, y: h / 2, z: d / 2 - 0.0175 });
    cb.box(oak, w, h, 0.035, 0.01, { x: 0, y: h / 2, z: -d / 2 + 0.0175 });
    for (const sx of [-1, 1]) cb.box(oak, 0.035, h, d - 0.07, 0.01, { x: sx * (w / 2 - 0.0175), y: h / 2, z: 0 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cb.box(brass, 0.05, h + 0.01, 0.05, 0.006, { x: sx * (w / 2 - 0.02), y: h / 2, z: sz * (d / 2 - 0.02) });
    for (const sx of [-1, 1]) cb.box(leather, 0.06, h + 0.004, d + 0.006, 0.004, { x: sx * 0.3, y: h / 2, z: 0 });
    for (const sx of [-1, 1]) cb.add(brass, new THREE.TorusGeometry(0.03, 0.006, 6, 14).rotateY(Math.PI / 2), new THREE.Matrix4().makeTranslation(sx * (w / 2 + 0.005), h * 0.6, 0));
    cb.box(brass, 0.08, 0.06, 0.012, 0.004, { x: 0, y: h - 0.05, z: d / 2 + 0.005 });
    // velvet lining & cradles
    cb.box(velvet, w - 0.08, 0.02, d - 0.08, 0.005, { x: 0, y: h - 0.16, z: 0 });
    cb.add(velvet, new THREE.SphereGeometry(0.06, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.Matrix4().makeTranslation(0.34, h - 0.13, 0.08)); // the empty little cradle
    const chestBody = cb.build('chest-body');
    chestBody.position.set(CHX, FL, CHZ);
    staticG.add(chestBody);
    // lid, open, with straps
    const lid = new GeometryBucket();
    lid.box(oak, w + 0.02, 0.04, d + 0.02, 0.01, { x: 0, y: 0.02, z: d / 2 });
    lid.add(oak, new THREE.CylinderGeometry(d / 2 + 0.01, d / 2 + 0.01, w + 0.02, 18, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.35, 1).translate(0, 0.04, d / 2), undefined);
    for (const sx of [-1, 1]) lid.box(leather, 0.06, 0.06, d + 0.03, 0.004, { x: sx * 0.3, y: 0.05, z: d / 2 });
    const lg = lid.build('chest-lid');
    lg.position.set(CHX, FL + h, CHZ - d / 2);
    lg.rotation.x = -1.95;
    staticG.add(lg);
    // red leather ball (quaffle-like) in its cradle
    const qMat = flat(0xa82418, 0.55);
    const qb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 22, 16), qMat);
    quaffle.add(qb);
    for (let i = 0; i < 3; i++) { const seam = new THREE.Mesh(new THREE.TorusGeometry(0.111, 0.0035, 6, 40), flat(0x5a0e08, 0.7)); seam.rotation.set(i * 1.05, i * 0.6, 0); quaffle.add(seam); }
    quaffle.position.copy(quaffleRest);
    group.add(quaffle);
    // two dark iron balls under leather straps
    const ironBall = M.memo('qq-ironball', () => new THREE.MeshStandardMaterial({ color: 0x2a2a30, metalness: 0.8, roughness: 0.35 }));
    const restless = new THREE.Group();
    const calm = new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14), ironBall);
    calm.position.set(CHX + 0.13, FL + h - 0.04, CHZ - 0.1);
    group.add(calm);
    restless.position.set(CHX + 0.13, FL + h - 0.04, CHZ + 0.12);
    group.add(restless);
    restless.add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 20, 14), ironBall));
    for (const [bx, bz] of [[CHX + 0.13, CHZ - 0.1], [CHX + 0.13, CHZ + 0.12]]) {
      const strap = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.012, 6, 24, Math.PI).scale(1, 1, 2.2), leather);
      strap.position.set(bx, FL + h - 0.05, bz);
      group.add(strap);
      strap.userData.ball = bz;
    }
    const prox = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.7, d + 0.1).translate(0, 0.35, 0), new THREE.MeshBasicMaterial({ visible: false }));
    g.add(prox);
    blockers.push({ x0: CHX - w / 2 - 0.05, x1: CHX + w / 2 + 0.05, z0: CHZ - d / 2 - 0.45, z1: CHZ + d / 2 + 0.05 });
    let t0 = -10;
    tickers.push((_dt, t) => {
      const k = now - t0;
      const fury = k > 0 && k < 2.6 ? 1 - k / 2.6 : 0;
      const idle = Math.max(0, Math.sin(t * 0.9) * Math.sin(t * 2.3)) > 0.85 ? 0.35 : 0; // every so often it tests the strap
      const a = Math.max(fury, idle);
      restless.position.set(CHX + 0.13 + a * 0.02 * Math.sin(t * 47), FL + h - 0.04 + a * 0.035 * Math.abs(Math.sin(t * 23)), CHZ + 0.12 + a * 0.02 * Math.cos(t * 39));
      restless.rotation.set(t * 3 * a, t * 2 * a, 0);
    });
    interactables.push({
      object: g, activate(fx) {
        t0 = now;
        const p = toWorld(V3(CHX + 0.13, FL + h, CHZ + 0.12));
        fx.sound('thud', p);
        setTimeout(() => fx.sound('thud', p), 330);
        setTimeout(() => fx.sound('thud', p), 700);
        fx.toast('The iron ball hurls itself at its strap. Best leave that one buckled.', 'rgba(200,200,210,0.85)');
      },
    });
  }

  // Hoops interactable: the red ball loops up through the middle hoop and back
  {
    const hoopsObj = group.getObjectByName('goal-hoops')!;
    let t0 = -10;
    const target = hoopC[1];
    tickers.push(() => {
      const k = (now - t0) / 2.6;
      if (k < 0 || k > 1) { quaffle.position.copy(quaffleRest); return; }
      // out → through the hoop (−z) → around and home
      const a = quaffleRest, c = target;
      const p = k < 0.5
        ? new THREE.Vector3().lerpVectors(a, c.clone().add(V3(0, 0, 0.6)), k * 2).add(V3(0, Math.sin(k * 2 * Math.PI) * 0.6, 0))
        : new THREE.Vector3().lerpVectors(c.clone().add(V3(0, 0, -0.05)), a, (k - 0.5) * 2).add(V3(0, Math.sin((k - 0.5) * 2 * Math.PI) * 0.5, 0.0));
      if (k > 0.45 && k < 0.55) p.copy(c).add(V3(0, 0, 0.6 - ((k - 0.45) / 0.1) * 0.65));
      quaffle.position.copy(p);
      quaffle.rotation.x += 0.3;
    });
    interactables.push({ object: hoopsObj, activate(fx) { if (now - t0 < 2.6) return; t0 = now; fx.sound('swish', toWorld(target)); setTimeout(() => { fx.sound('chime', toWorld(target)); fx.sparkle(toWorld(target), [C(0xffd76a), C(0xa82418)], 50, 1.6); fx.toast('Through the middle hoop — ten points!', 'rgba(168,36,24,0.85)'); }, 1250); } });
  }

  // ---- Brooms hanging from the ceiling -----------------------------------------------------------------
  {
    const spots: [number, number, number][] = [[0.6, ZP - 1.1, 0.3], [-1.5, ZP - 1.4, -0.4], [1.4, ZB + 4.1, 1.2]];
    spots.forEach(([x, z, yaw], i) => {
      const g = new THREE.Group();
      g.name = `hanging-broom-${i}`;
      g.position.set(x, CY - 0.2, z);
      g.rotation.y = yaw;
      group.add(g);
      const drop = 0.95;
      for (const sx of [-0.45, 0.55]) {
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, drop, 4).translate(0, -drop / 2, 0), M.get('paint-cream'));
        cord.position.x = sx;
        g.add(cord);
      }
      const br = new THREE.Group();
      br.position.y = -drop;
      br.add(new THREE.Mesh(bp.handle, handleMat), new THREE.Mesh(bp.tail, twigMat), new THREE.Mesh(bp.brass, brass));
      br.add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.0, 8).rotateZ(Math.PI / 2).translate(0.3, 0, 0), new THREE.MeshBasicMaterial({ visible: false })));
      g.add(br);
      let t0 = -10;
      tickers.push((_dt, t) => {
        const k = now - t0;
        const kick = k > 0 && k < 4 ? Math.exp(-k * 1.1) : 0;
        g.rotation.z = 0.02 * Math.sin(t * 0.8 + i) + 0.35 * kick * Math.sin(k * 5);
        br.rotation.x = kick * k * 6;
      });
      interactables.push({ object: br, activate(fx) { t0 = now; fx.sound('swish', toWorld(V3(x, CY - 0.9, z))); fx.toast('Whoosh! The display broom spins on its cords.', 'rgba(255,215,106,0.8)'); } });
    });
  }

  // ---- Counter bell + the broom-care kit ---------------------------------------------------------------
  {
    const g = new THREE.Group();
    g.name = 'bell';
    g.position.set(0.25, counterTop, cz1 + 0.45);
    group.add(g);
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.075, 0.025, 20).translate(0, 0.012, 0), honey));
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.055, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), brass);
    dome.position.y = 0.025;
    dome.add(new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8).translate(0, 0.07, 0), brass));
    g.add(dome);
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.18, 8).translate(0, 0.07, 0), new THREE.MeshBasicMaterial({ visible: false })));
    let t0 = -10;
    tickers.push(() => { const k = now - t0; dome.position.y = 0.025 - (k > 0 && k < 0.12 ? 0.012 * Math.sin((k / 0.12) * Math.PI) : 0); });
    interactables.push({ object: g, activate(fx) { t0 = now; fx.sound('ding', toWorld(V3(0.25, counterTop + 0.1, cz1 + 0.45))); fx.toast('Ding! “Be with you in a jiffy — just re-twigging a tail!”', 'rgba(255,220,150,0.8)'); } });
  }
  {
    const g = new THREE.Group();
    g.name = 'care-kit';
    g.position.set(1.25, counterTop, cz1 + 0.35);
    g.rotation.y = -0.2;
    group.add(g);
    const kb = new GeometryBucket();
    kb.box(crimson, 0.5, 0.1, 0.3, 0.01, { x: 0, y: 0.05, z: 0 });
    kb.box(velvet, 0.46, 0.01, 0.26, 0.003, { x: 0, y: 0.1, z: 0 });
    kb.box(crimson, 0.5, 0.3, 0.02, 0.006, { x: 0, y: 0.25, z: -0.16 }, new THREE.Euler(-0.25, 0, 0));
    for (const [x, c] of [[-0.15, 0xd8a83a], [-0.05, 0x2c6a3a], [0.05, 0x1d5fa8]] as const) kb.add(flat(c, 0.4), new THREE.CylinderGeometry(0.035, 0.035, 0.06, 16), new THREE.Matrix4().makeTranslation(x, 0.13, 0.03));
    kb.add(brass, new THREE.BoxGeometry(0.14, 0.012, 0.03), new THREE.Matrix4().makeTranslation(0.16, 0.11, 0.05)); // clippers
    kb.add(brass, new THREE.TorusGeometry(0.02, 0.005, 6, 12).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0.22, 0.11, 0.05));
    g.add(kb.build('care-kit'));
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.26), signMat('kit', ['BROOM CARE KIT', 'polish · clippers · tail-trimmer'], { w: 400, h: 236, ground: '#5a0e14', ink: '#ffd76a', accent: '#ffd76a', italicLast: true }));
    label.position.set(0, 0.255, -0.145); label.rotation.x = -0.25;
    g.add(label);
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.35).translate(0, 0.18, 0), new THREE.MeshBasicMaterial({ visible: false })));
    interactables.push({ object: g, activate(fx) { const p = toWorld(V3(1.25, counterTop + 0.2, cz1 + 0.35)); fx.sound('puff', p); fx.sparkle(p, [C(0xfff0c0), C(0xffd76a)], 40, 1.0); fx.toast('A puff of Fleetfoot Polish. The whole shop smells of beeswax.', 'rgba(255,240,192,0.8)'); } });
  }

  // ---- Lights: brass gasoliers (emissive globes) + pooled warm lights ---------------------------------
  {
    const lamp = M.glow(0xffc880, 2.4);
    const lb = new GeometryBucket();
    for (const [x, z] of [[-1.5, ZP - 2.2], [1.3, ZB + 2.0]]) {
      lb.add(brass, new THREE.CylinderGeometry(0.012, 0.012, 0.6, 6), new THREE.Matrix4().makeTranslation(x, CY - 0.3, z));
      lb.add(brass, lathe([[0, 0], [0.08, 0], [0.04, 0.08], [0, 0.08]], 16), new THREE.Matrix4().makeTranslation(x, CY - 0.68, z));
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        lb.add(brass, new THREE.CylinderGeometry(0.008, 0.008, 0.3, 6).rotateZ(Math.PI / 2).rotateY(a), new THREE.Matrix4().makeTranslation(x + Math.cos(a) * 0.15, CY - 0.64, z - Math.sin(a) * 0.15));
        lb.add(lamp, new THREE.SphereGeometry(0.055, 14, 10), new THREE.Matrix4().makeTranslation(x + Math.cos(a) * 0.3, CY - 0.58, z - Math.sin(a) * 0.3));
      }
      lights.push({ position: V3(x, CY - 0.7, z), color: C(0xffc078), distance: 7, decay: 1.4, intensity: () => 4.5 });
    }
    staticG.add(lb.build('gasoliers'));
    lights.push({ position: V3(1.4, counterTop + 0.9, cz0 + 0.2), color: C(0xffd090), distance: 4.5, decay: 1.6, intensity: () => 2.2 });
  }

  // ---- The tiny winged golden ball (flits about; catch it with the wand) ----------------------------------
  {
    const g = new THREE.Group();
    g.name = 'golden-ball';
    group.add(g);
    const ballMat = M.memo('qq-golden-ball', () => new THREE.MeshStandardMaterial({ color: 0xffd040, metalness: 1, roughness: 0.15, emissive: 0xffa800, emissiveIntensity: 1.6 }));
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.03, 18, 14), ballMat));
    const seam = new THREE.Mesh(new THREE.TorusGeometry(0.0305, 0.002, 4, 24), gold);
    g.add(seam);
    const wingMat = M.memo('qq-wing', () => new THREE.MeshStandardMaterial({ color: 0xfff6dc, roughness: 0.3, metalness: 0.2, emissive: 0xffe8a0, emissiveIntensity: 0.9, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    const ws = new THREE.Shape();
    ws.moveTo(0, 0); ws.quadraticCurveTo(0.05, 0.05, 0.12, 0.03); ws.quadraticCurveTo(0.09, 0.0, 0.11, -0.015); ws.quadraticCurveTo(0.05, -0.01, 0, 0);
    const wingGeo = new THREE.ShapeGeometry(ws, 8);
    const wings: THREE.Mesh[] = [];
    for (const sx of [-1, 1]) {
      const piv = new THREE.Group(); piv.position.set(sx * 0.025, 0.008, 0); g.add(piv);
      const wmesh = new THREE.Mesh(wingGeo, wingMat);
      wmesh.scale.set(sx, 1, 1);
      piv.add(wmesh);
      wings.push(piv as unknown as THREE.Mesh);
    }
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 6), new THREE.MeshBasicMaterial({ visible: false })));
    const box = { x0: -XW + 0.6, x1: XW - 0.6, z0: ZB + 1.6, z1: ZP - 0.5, y0: FL + 1.85, y1: FL + 2.75 };
    const pos = V3(0, FL + 2.2, (box.z0 + box.z1) / 2), vel = V3(0, 0, 0), target = pos.clone();
    let nextDart = 0, caught = false, caughtAt = 0;
    const R = new Rand('qq-golden-ball');
    tickers.push((dt, t) => {
      if (caught) { if (now - caughtAt > 45) { caught = false; g.visible = true; } else return; }
      if (t > nextDart) {
        target.set(R.range(box.x0, box.x1), R.range(box.y0, box.y1), R.range(box.z0, box.z1));
        nextDart = t + (R.chance(0.3) ? R.range(1.8, 3.2) : R.range(0.5, 1.2)); // hover now and then
      }
      const acc = target.clone().sub(pos).multiplyScalar(9).sub(vel.clone().multiplyScalar(3.2));
      vel.addScaledVector(acc, Math.min(dt, 0.05));
      pos.addScaledVector(vel, Math.min(dt, 0.05));
      pos.x += Math.sin(t * 7.3) * 0.002; pos.y += Math.sin(t * 11) * 0.003;
      g.position.copy(pos);
      if (vel.lengthSq() > 0.01) g.rotation.y = Math.atan2(vel.x, vel.z);
      const flap = Math.sin(t * 70);
      wings[0].rotation.set(0.2, 0, 0.9 * flap);
      wings[1].rotation.set(0.2, 0, -0.9 * flap);
    });
    lights.push({ position: pos, color: C(0xffc040), distance: 1.8, decay: 2, intensity: () => (caught ? 0 : 1.6) });
    interactables.push({
      object: g, activate(fx) {
        if (caught) return;
        caught = true; caughtAt = now;
        const w = g.getWorldPosition(new THREE.Vector3());
        g.visible = false;
        fx.sparkle(w, [C(0xffd040), C(0xfff6dc), C(0xffffff)], 90, 2.0);
        fx.sound('chime', w);
        fx.collect('golden-ball-quidditch', w, 'You caught the little golden ball!');
      },
    });
  }

  // Seasonal signboard by the door and a poster on the partition
  framed(rPartL, 1.0, FL + 2.7, 1.3, 0.62, signMat('season', ['LEAGUE SEASON', 'robes · scarves · rattles', 'all teams stocked'], { ground: '#1d3a5a', ink: '#ffe6b0', accent: '#d8a83a' }));
  framed(runs[runs.length - 3], 0.9, FL + 1.8, 0.55, 0.75, texMat('poster4', () => posterTexture(TEAMS[4], 'Buzzing since forever')));
  framed(runs[runs.length - 2], 0.9, FL + 1.9, 0.55, 0.42, signMat('repairs', ['REPAIRS', 'tails re-twigged', 'while-u-wait'], { w: 300, h: 230, ground: '#f6ecd0', ink: '#5a0e14', accent: '#5a0e14', italicLast: true }));

  // ---- Finish ---------------------------------------------------------------------------------------------
  staticG.add(...[...b.build('shell').children]);
  const bakedStatic = mergeStatic(staticG, 'quidditch-interior-static');
  inst.build(staticG);
  group.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh) return;
    m.receiveShadow = true;
    m.castShadow = m.parent === bakedStatic && (m.material === ceilMat || m.material === crimson);
  });
  const animators: Animator[] = [{ update(dt, t) { now = t; for (const f of tickers) f(dt, t); } }];
  return {
    group,
    room: {
      floor: FL,
      ceiling: CY,
      rects: [{ x0: -XW, x1: XW, z0: ZB, z1: ZP }, { x0: VL, x1: VR, z0: ZP - 0.05, z1: ZF }, { x0: DX - 0.9, x1: DX + 0.9, z0: 0.02, z1: 0.75 }],
      doorRects: [{ x0: DX - o.door.width / 2 + 0.05, x1: DX + o.door.width / 2 - 0.05, z0: ZF - 0.05, z1: 0.05 }],
      blockers,
      circles,
    },
    interactables,
    lights,
    animators,
    door: { center: V3(DX, FL, 0.1), leaves: o.door.leaves ?? [] },
    collectibles: 1,
  };
}
