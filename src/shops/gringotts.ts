/**
 * Gringotts Wizarding Bank — the focal building at the Y-junction.
 *
 * A towering white-marble temple front: broad stepped staircase between
 * carved balustrades and brass braziers with live flames; six fluted
 * Corinthian columns, several canting 2–4° off vertical; a deep coffered
 * portico with massive bronze relief doors; a gilded frieze; a stepped
 * pediment and attic; a ribbed verdigris dome and lantern; and a pale,
 * scarred dragon perched on the roofline (see gringottsDragon.ts).
 *
 * Local frame (STREET.gringottsSite()): origin at the centre of the fork line
 * on the plaza surface, +Z back down the street, +X to the viewer's right.
 * The portico and stairs step forward into the plaza; the wedge-shaped body
 * runs back between the two branch lanes, its flank walls following the
 * lanes' inner edges.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeometryBucket, PROFILES, buildWall, chamferBox, extrudeProfile, letteringMaterial, mergeStatic, scaleUVs, type Animator, type WallOpening } from '../architecture/kit';
import { STREET, createFrame } from '../architecture/street';
import { createFlame } from '../fx/flame';
import { buildDragon } from './gringottsDragon';
import { acanthusGeometry, flutedShaft, reliefMaterial, voluteGeometry, weatheredMarble, carraraMarble } from './gringottsParts';
import { goblinMaterial, guardGeometry } from './gringottsGoblin';
import { buildGringottsInterior } from './interiors/gringottsInterior';
import type { ShopModule } from './index';

// ---- Dimensions (metres) -----------------------------------------------------
const STEPS = 8, RISE = 0.18, TREAD = 0.42;
const STYLO_Y = STEPS * RISE;          // portico floor height (1.44)
const STYLO_FRONT = 2.6;               // z of the top step edge
const STAIR_HALF = 4.9;
const PORTICO_HALF = 5.05;
const FACADE_Z = -0.7;                 // the wall behind the portico
const COL_Z = 1.85, COL_N = 6, COL_SPACING = 1.7;
const COL_BASE = 0.55, COL_SHAFT = 8.0, COL_CAP = 1.05, COL_R = 0.42;
const COL_TOP = STYLO_Y + COL_BASE + COL_SHAFT + COL_CAP; // 11.04
const ARCH_H = 0.7, FRIEZE_H = 0.86, CORNICE_H = 0.65;
const ENT_TOP = COL_TOP + ARCH_H + FRIEZE_H + CORNICE_H;  // 13.25
const PED_H = 2.5, PED_HALF = 5.3;
const ATTIC_TOP = ENT_TOP + 0.95;
/** Lean (degrees) of each column — the iconic crooked silhouette. */
const COLUMN_LEAN = [-3.1, 0.6, 2.6, -1.2, 3.6, -2.2];
/** The apse that houses the long banking hall: half-width and back wall (centre line). */
const APSE_HALF = 7.5, APSE_BACK = -36.2;


/** Inner-edge points of the two branch lanes, in Gringotts-local space. */
function laneEdges(inv: THREE.Matrix4): { left: THREE.Vector3[]; right: THREE.Vector3[] } {
  const f = createFrame();
  const get = (name: string, sign: number) => {
    const lane = STREET.lanes.find((l) => l.name === name)!;
    return [3.4, 9, 15].map((s) => {
      lane.sampler.frame(s, f);
      const d = sign * (lane.halfWidth + 0.15);
      return new THREE.Vector3(f.x + f.nx * d, f.y, f.z + f.nz * d).applyMatrix4(inv);
    });
  };
  // Inner edge = the lane side facing the fork: right side of the left lane, left side of the right lane.
  return { left: get('branch-left', 1), right: get('branch-right', -1) };
}

export const GRINGOTTS: ShopModule = {
  id: 'gringotts',
  name: 'Gringotts Wizarding Bank',
  frontage: (PORTICO_HALF + 0.55) * 2,
  depth: 16,
  build({ kit }) {
    const rng = kit.useRng('gringotts');
    const M = kit.mats;
    const site = STREET.gringottsSite();
    const inv = site.matrix.clone().invert();
    const marble = M.memo('gringotts-weathered-marble', () => weatheredMarble(carraraMarble(kit), site.position.y)) as THREE.MeshStandardMaterial;
    const marbleJ = M.jitter('marble', carraraMarble(kit));
    const brass = M.get('brass');
    const bronze = M.tinted('brass', 0xb07850, 'bronze');
    const copper = M.get('copper');
    const gilt0 = M.memo('gilt', () => { const m = brass.clone(); m.color.setRGB(1.25, 1.05, 0.7); return m; });
    const group = new THREE.Group();
    group.name = 'gringotts';
    const animators: Animator[] = [];
    const b = new GeometryBucket();
    const ws = 3.2; // marble tiled at monumental scale (veins would read as wallpaper at 1 m)

    // ---- Stairs, stylobate, balustrades ---------------------------------------
    for (let i = 0; i < STEPS; i++) {
      const top = (i + 1) * RISE;
      const z0 = STYLO_FRONT + (STEPS - 1 - i) * TREAD;
      b.box(marble, STAIR_HALF * 2 - i * 0.04, top + 0.4, TREAD + 0.05, 0.02, { x: 0, y: (top - 0.4) / 2, z: z0 + TREAD / 2 }, undefined, ws);
    }
    b.box(marble, PORTICO_HALF * 2, STYLO_Y + 0.4, STYLO_FRONT - FACADE_Z + 0.3, 0.03, { x: 0, y: (STYLO_Y - 0.4) / 2, z: (STYLO_FRONT + FACADE_Z - 0.3) / 2 }, undefined, ws);
    const stairEnd = STYLO_FRONT + STEPS * TREAD;
    const slopeLen = Math.hypot(stairEnd - STYLO_FRONT, STYLO_Y);
    const slopeA = Math.atan2(STYLO_Y, stairEnd - STYLO_FRONT);
    const baluster = new THREE.LatheGeometry([[0, 0], [0.09, 0], [0.09, 0.06], [0.06, 0.1], [0.05, 0.16], [0.085, 0.3], [0.09, 0.4], [0.055, 0.56], [0.04, 0.62], [0.06, 0.66], [0.08, 0.7], [0.08, 0.74], [0, 0.74]].map(([x, y]) => new THREE.Vector2(x, y)), 12);
    kit.instances.define('baluster', baluster, marbleJ);
    for (const sx of [-1, 1]) {
      const x = sx * (STAIR_HALF + 0.22);
      // raking stringer + handrail
      const mid = new THREE.Vector3(x, STYLO_Y / 2 + 0.2, (STYLO_FRONT + stairEnd) / 2);
      b.box(marble, 0.42, 0.5, slopeLen + 0.2, 0.03, mid, new THREE.Euler(slopeA, 0, 0), ws);
      b.box(marble, 0.36, 0.13, slopeLen + 0.3, 0.03, mid.clone().add(new THREE.Vector3(0, 1.05, 0)), new THREE.Euler(slopeA, 0, 0), ws);
      for (let z = STYLO_FRONT + 0.3; z < stairEnd - 0.4; z += 0.27) {
        const y = STYLO_Y * (1 - (z - STYLO_FRONT) / (stairEnd - STYLO_FRONT)) + 0.45;
        kit.instances.put('baluster', group, { x, y, z }, null, { x: 1, y: 1, z: 1 });
      }
      // portico side balustrade
      b.box(marble, 0.36, 0.22, STYLO_FRONT - FACADE_Z, 0.03, { x: sx * (PORTICO_HALF - 0.18), y: STYLO_Y + 0.11, z: (STYLO_FRONT + FACADE_Z) / 2 }, undefined, ws);
      b.box(marble, 0.34, 0.13, STYLO_FRONT - FACADE_Z, 0.03, { x: sx * (PORTICO_HALF - 0.18), y: STYLO_Y + 1.0, z: (STYLO_FRONT + FACADE_Z) / 2 }, undefined, ws);
      for (let z = FACADE_Z + 0.4; z < STYLO_FRONT - 0.2; z += 0.27) kit.instances.put('baluster', group, { x: sx * (PORTICO_HALF - 0.18), y: STYLO_Y + 0.22, z }, null, { x: 1, y: 1, z: 1 });
      // newel pedestals: bottom (towering braziers) and top
      for (const [z, y0, tall] of [[stairEnd + 0.1, 0, true], [STYLO_FRONT - 0.05, STYLO_Y, false]] as const) {
        b.box(marble, 0.7, 1.25, 0.7, 0.04, { x, y: y0 + 0.625 - 0.2, z }, undefined, ws);
        b.box(marble, 0.86, 0.14, 0.86, 0.03, { x, y: y0 + 1.12, z }, undefined, ws);
        b.box(marble, 0.86, 0.18, 0.86, 0.03, { x, y: y0 - 0.1, z }, undefined, ws);
        const stand = new THREE.LatheGeometry((tall
          ? [[0, 0], [0.3, 0], [0.32, 0.06], [0.16, 0.14], [0.11, 0.4], [0.07, 1.1], [0.09, 1.2], [0.06, 1.6], [0.11, 1.7], [0.42, 1.95], [0.5, 2.12], [0.47, 2.16], [0.3, 2.05], [0, 2.05]]
          : [[0, 0], [0.22, 0], [0.24, 0.05], [0.1, 0.12], [0.07, 0.5], [0.1, 0.56], [0.33, 0.78], [0.38, 0.9], [0.35, 0.93], [0.22, 0.85], [0, 0.85]]).map(([a, c]) => new THREE.Vector2(a, c)), 24);
        b.add(brass, stand, new THREE.Matrix4().makeTranslation(x, y0 + 1.19, z));
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI * 2 + 0.3, h = tall ? 1.6 : 0.6;
          b.box(brass, 0.04, h, 0.04, 0.008, { x: x + Math.cos(a) * 0.22, y: y0 + 1.19 + h / 2 + 0.1, z: z + Math.sin(a) * 0.22 }, new THREE.Euler(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12));
        }
        const flame = createFlame(tall ? 1.1 : 0.6, rng.range(0, 50), tall, 11);
        flame.object.position.set(x, y0 + 1.19 + (tall ? 2.02 : 0.82), z);
        group.add(flame.object);
        animators.push(flame);
      }
    }

    // ---- Columns ------------------------------------------------------------------
    const shaft = flutedShaft(COL_R, COL_SHAFT);
    const baseG = new THREE.LatheGeometry([[0, 0], [COL_R * 1.32, 0], [COL_R * 1.32, 0.05], [COL_R * 1.38, 0.1], [COL_R * 1.32, 0.17], [COL_R * 1.14, 0.22], [COL_R * 1.12, 0.3], [COL_R * 1.2, 0.34], [COL_R * 1.16, 0.38], [COL_R * 1.04, 0.42], [COL_R, 0.46], [0, 0.46]].map(([x, y]) => new THREE.Vector2(x, y)), 32);
    const bell = new THREE.LatheGeometry([[0, 0], [COL_R * 0.88, 0], [COL_R * 0.92, 0.08], [COL_R * 1.0, 0.45], [COL_R * 1.2, 0.8], [COL_R * 1.32, 0.9], [0, 0.9]].map(([x, y]) => new THREE.Vector2(x, y)), 32);
    kit.instances.define('acanthus', acanthusGeometry(0.3, 0.5), marbleJ);
    kit.instances.define('volute', voluteGeometry(), marbleJ);
    for (let i = 0; i < COL_N; i++) {
      const col = new THREE.Group();
      col.position.set(-COL_SPACING * (COL_N - 1) / 2 + i * COL_SPACING, STYLO_Y, COL_Z);
      col.rotation.set(THREE.MathUtils.degToRad(rng.range(-0.4, 0.4)), 0, THREE.MathUtils.degToRad(COLUMN_LEAN[i]));
      const cb = new GeometryBucket();
      cb.box(marble, COL_R * 2.9, 0.12, COL_R * 2.9, 0.02, { x: 0, y: 0.06, z: 0 }, undefined, ws);
      cb.add(marble, baseG, new THREE.Matrix4().makeTranslation(0, 0.1, 0));
      cb.add(marble, shaft, new THREE.Matrix4().makeTranslation(0, COL_BASE, 0));
      const capY = COL_BASE + COL_SHAFT;
      cb.add(marble, bell, new THREE.Matrix4().makeTranslation(0, capY, 0));
      cb.box(marble, COL_R * 3.0, 0.15, COL_R * 3.0, 0.03, { x: 0, y: capY + 0.98, z: 0 }, undefined, ws);
      col.add(cb.build(`column-${i}`));
      for (let row = 0; row < 2; row++) for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + row * Math.PI / 8;
        const r = COL_R * (0.95 + row * 0.08);
        kit.instances.put('acanthus', col, { x: Math.sin(a) * r, y: capY + 0.02 + row * 0.3, z: Math.cos(a) * r }, new THREE.Euler(0, a, 0), { x: 1, y: row ? 1.05 : 0.85, z: 1 });
      }
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + (k * Math.PI) / 2;
        kit.instances.put('volute', col, { x: Math.sin(a) * COL_R * 1.42, y: capY + 0.78, z: Math.cos(a) * COL_R * 1.42 }, new THREE.Euler(0, a + Math.PI / 2, 0), { x: 1, y: 1, z: 1 });
      }
      group.add(col);
    }

    // ---- Entablature, coffered ceiling, frieze, cornice with dentils ---------------
    const entDepth = COL_Z + 0.55 - FACADE_Z;
    const entZ = (COL_Z + 0.55 + FACADE_Z) / 2;
    for (let k = 0; k < 3; k++) b.box(marble, PORTICO_HALF * 2 - 0.1 + k * 0.04, ARCH_H / 3, entDepth + k * 0.04, 0.012, { x: 0, y: COL_TOP + (k + 0.5) * ARCH_H / 3, z: entZ + k * 0.02 }, undefined, ws);
    b.box(marble, PORTICO_HALF * 2, FRIEZE_H, entDepth, 0.02, { x: 0, y: COL_TOP + ARCH_H + FRIEZE_H / 2, z: entZ - 0.02 }, undefined, ws);
    const cornY = COL_TOP + ARCH_H + FRIEZE_H;
    b.add(marble, extrudeProfile([[0, 0], [0.12, 0], [0.12, 0.14], [0.2, 0.2], [0.24, 0.36], [0.42, 0.42], [0.5, 0.55], [0.5, 0.65], [0, 0.65]], PORTICO_HALF * 2 + 0.8, ws),
      new THREE.Matrix4().makeTranslation(-PORTICO_HALF - 0.4, cornY, COL_Z + 0.53));
    kit.instances.define('dentil', chamferBox(0.11, 0.15, 0.14, 0.012, ws), marbleJ);
    for (let x = -PORTICO_HALF - 0.3; x <= PORTICO_HALF + 0.3; x += 0.2) kit.instances.put('dentil', group, { x, y: cornY + 0.08, z: COL_Z + 0.68 }, null, { x: 1, y: 1, z: 1 });
    // modillion brackets under the cornice soffit, egg-and-dart on the architrave, guttae
    kit.instances.define('modillion', (() => {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0); sh.lineTo(0.2, 0); sh.quadraticCurveTo(0.22, -0.06, 0.16, -0.08); sh.quadraticCurveTo(0.08, -0.08, 0.06, -0.14); sh.lineTo(0, -0.14); sh.lineTo(0, 0);
      return scaleUVs(new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1 }).translate(0, 0, -0.05).rotateY(-Math.PI / 2), 1 / ws);
    })(), marbleJ);
    for (let x = -PORTICO_HALF - 0.1; x <= PORTICO_HALF + 0.1; x += 0.6) kit.instances.put('modillion', group, { x, y: cornY + 0.4, z: COL_Z + 0.53 + 0.24 }, null, { x: 1, y: 1, z: 1 });
    kit.instances.define('egg', new THREE.SphereGeometry(0.05, 10, 8).scale(0.8, 1.15, 0.55), marbleJ);
    kit.instances.define('dart', new THREE.ConeGeometry(0.018, 0.11, 4).rotateX(Math.PI), gilt0);
    const archFront = entZ + 0.04 + (entDepth + 0.08) / 2;
    for (let x = -PORTICO_HALF + 0.1; x <= PORTICO_HALF - 0.1; x += 0.16) {
      kit.instances.put('egg', group, { x, y: COL_TOP + ARCH_H + 0.06, z: entZ - 0.02 + entDepth / 2 + 0.02 }, null, { x: 1, y: 1, z: 1 });
      kit.instances.put('dart', group, { x: x + 0.08, y: COL_TOP + ARCH_H + 0.06, z: entZ - 0.02 + entDepth / 2 + 0.03 }, null, { x: 1, y: 1, z: 1 });
    }
    kit.instances.define('gutta', new THREE.CylinderGeometry(0.025, 0.03, 0.06, 8), marbleJ);
    for (let i = 0; i < COL_N; i++) for (let k = -2; k <= 2; k++) kit.instances.put('gutta', group, { x: -COL_SPACING * (COL_N - 1) / 2 + i * COL_SPACING + k * 0.09, y: COL_TOP - 0.03, z: archFront - 0.04 }, null, { x: 1, y: 1, z: 1 });
    // coffered portico soffit
    b.box(marble, PORTICO_HALF * 2, 0.2, entDepth, 0.02, { x: 0, y: COL_TOP - 0.1 + 0.05, z: entZ }, undefined, ws);
    for (let x = -PORTICO_HALF + 0.5; x <= PORTICO_HALF - 0.4; x += 1.0) b.box(marble, 0.16, 0.28, entDepth - 0.4, 0.02, { x, y: COL_TOP - 0.24, z: entZ }, undefined, ws);
    for (let z = FACADE_Z + 0.6; z < COL_Z; z += 0.95) b.box(marble, PORTICO_HALF * 2 - 0.4, 0.28, 0.16, 0.02, { x: 0, y: COL_TOP - 0.24, z }, undefined, ws);
    const frieze = new THREE.Mesh(new THREE.PlaneGeometry(PORTICO_HALF * 2 - 0.3, FRIEZE_H - 0.1), letteringMaterial({
      text: 'GRINGOTTS WIZARDING BANK', aspect: (PORTICO_HALF * 2 - 0.3) / (FRIEZE_H - 0.1), ground: '#e6e2d9', style: 'gold',
      resolution: 4096, marble: true, border: false, tracking: 0.12, wear: 0.04, seed: 'gringotts-frieze',
    }));
    frieze.position.set(0, COL_TOP + ARCH_H + FRIEZE_H / 2, entZ - 0.02 + entDepth / 2 + 0.006);
    group.add(frieze);

    // ---- Pediment (stepped), roundel, acroteria, attic ---------------------------
    const pedZ = COL_Z + 0.3;
    const tri = new THREE.Shape([new THREE.Vector2(-PED_HALF + 0.4, 0), new THREE.Vector2(PED_HALF - 0.4, 0), new THREE.Vector2(0, PED_H - 0.3)]);
    const tg = scaleUVs(new THREE.ExtrudeGeometry(tri, { depth: 0.5, bevelEnabled: false }), 1 / ws);
    b.add(marble, tg, new THREE.Matrix4().makeTranslation(0, ENT_TOP, pedZ - 0.5));
    const rakeLen = Math.hypot(PED_HALF, PED_H), rakeA = Math.atan2(PED_H, PED_HALF);
    for (const sx of [-1, 1]) {
      const prof = extrudeProfile([[0, -0.3], [0.38, -0.3], [0.38, -0.18], [0.46, -0.08], [0.46, 0.12], [0, 0.12]], rakeLen + 0.35, ws);
      const m = new THREE.Matrix4().makeTranslation(sx * (PED_HALF + 0.15), ENT_TOP + 0.05, pedZ - 0.15)
        .multiply(new THREE.Matrix4().makeRotationZ(sx > 0 ? Math.PI - rakeA : rakeA))
        .multiply(new THREE.Matrix4().makeScale(1, sx > 0 ? -1 : 1, 1));
      b.add(marble, prof, m);
    }
    // stepped attic behind the pediment
    b.box(marble, 7.4, ATTIC_TOP - ENT_TOP, 4.2, 0.04, { x: 0, y: (ATTIC_TOP + ENT_TOP) / 2, z: FACADE_Z - 1.6 }, undefined, ws);
    b.box(marble, 7.7, 0.18, 4.5, 0.04, { x: 0, y: ATTIC_TOP + 0.09, z: FACADE_Z - 1.6 }, undefined, ws);
    b.box(marble, 5.6, 0.45, 3.4, 0.04, { x: 0, y: ATTIC_TOP + 0.4, z: FACADE_Z - 1.9 }, undefined, ws);
    const roundel = new THREE.Mesh(new THREE.CircleGeometry(0.62, 48), letteringMaterial({ text: 'G', aspect: 1, ground: '#ddd6c8', style: 'gold', marble: true, resolution: 1024, border: true, seed: 'g' }));
    roundel.position.set(0, ENT_TOP + 0.95, pedZ + 0.005);
    // a gilt sunburst in the tympanum behind the roundel, palmette acroteria at the corners
    for (let k = 0; k <= 12; k++) {
      const a = (k / 12) * Math.PI, r0 = 0.72, r1 = k % 2 ? 1.0 : 1.22;
      const len = Math.min(r1, (PED_H - 0.45 - 0.95) / Math.max(0.2, Math.sin(a))) - r0;
      if (len < 0.15) continue;
      const mid = new THREE.Vector3(Math.cos(a) * (r0 + len / 2), ENT_TOP + 0.95 + Math.sin(a) * (r0 + len / 2), pedZ + 0.01);
      b.add(gilt0, new THREE.BoxGeometry(len, k % 2 ? 0.05 : 0.08, 0.025), new THREE.Matrix4().compose(mid, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a), new THREE.Vector3(1, 1, 1)));
    }
    b.add(gilt0, new THREE.TorusGeometry(0.66, 0.045, 10, 48), new THREE.Matrix4().makeTranslation(0, ENT_TOP + 0.95, pedZ + 0.02));
    group.add(roundel);
    const gilt = M.memo('gilt', () => { const m = brass.clone(); m.color.setRGB(1.25, 1.05, 0.7); return m; });
    const urn = new THREE.LatheGeometry([[0, 0], [0.22, 0], [0.24, 0.05], [0.1, 0.12], [0.08, 0.2], [0.22, 0.38], [0.24, 0.5], [0.12, 0.62], [0.16, 0.7], [0.04, 0.82], [0.06, 0.9], [0, 1.0]].map(([x, y]) => new THREE.Vector2(x, y)), 20);
    for (const [x, y, s] of [[0, ENT_TOP + PED_H - 0.15, 1.1], [-PED_HALF + 0.2, ENT_TOP + 0.05, 0.9], [PED_HALF - 0.2, ENT_TOP + 0.05, 0.9]] as const) {
      b.add(gilt, urn.clone().scale(s, s, s), new THREE.Matrix4().makeTranslation(x, y, pedZ - 0.2));
    }

    // ---- Wedge body between the lanes, and the long hall's apse behind it ----------------
    const edges = laneEdges(inv);
    const FL = new THREE.Vector3(-4.45, 0, FACADE_Z), FR = new THREE.Vector3(4.45, 0, FACADE_Z);
    const BL = edges.left[2].clone().setY(0), BR = edges.right[2].clone().setY(0);
    // The banking hall runs ~25 m back, so the body continues as a narrower apse between
    // the backs of the inner lane terraces (they start at lane s = 15.6).
    const AL = new THREE.Vector3(-APSE_HALF, 0, BL.z - 2.9), AR = new THREE.Vector3(APSE_HALF, 0, BR.z - 2.9);
    const AL2 = new THREE.Vector3(-APSE_HALF, 0, APSE_BACK), AR2 = new THREE.Vector3(APSE_HALF, 0, APSE_BACK);
    const bodyH = ENT_TOP;
    const wallMats = {
      wall: marble, stone: marble, timber: M.get('paint-charcoal'), door: bronze, iron: M.get('iron'),
      glass: M.memo('gringotts-glass', () => { const g = M.get('glass').clone(); g.emissive = new THREE.Color(1, 0.72, 0.4); g.emissiveIntensity = 0.55; g.name = 'glass-gringotts'; return g; }),
      interior: M.interior('marble', 0xffc890, 0.6),
    };
    const wallBasis = (a: THREE.Vector3, c: THREE.Vector3, y0: number) => {
      const dir = c.clone().sub(a).setY(0).normalize();
      const z = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0));
      return new THREE.Matrix4().makeBasis(dir, new THREE.Vector3(0, 1, 0), z).setPosition(a.x, y0, a.z);
    };
    const placeWall = (a: THREE.Vector3, c: THREE.Vector3, y0: number, opts: Parameters<typeof buildWall>[0]) => {
      const w = buildWall(opts);
      w.matrixAutoUpdate = false;
      w.matrix.copy(wallBasis(a, c, y0));
      group.add(w);
    };
    // front wall behind the portico: the great doorway, guard alcoves, upper windows
    const doorW = 3.7, doorH = 6.4;
    const ALC_W = 1.4, ALC_H = 3.9, ALC_X = 0.55;
    placeWall(FL, FR, STYLO_Y, {
      name: 'gringotts-front', length: 8.9, height: bodyH - STYLO_Y, thickness: 1.0, wallWorldSize: ws, plinth: false, top: 'none', materials: wallMats,
      openings: [
        { kind: 'void', x: 4.45 - doorW / 2, y: 0, width: doorW, height: doorH },
        { kind: 'void', x: ALC_X, y: 0, width: ALC_W, height: ALC_H, archRise: ALC_W / 2 }, { kind: 'void', x: 8.9 - ALC_X - ALC_W, y: 0, width: ALC_W, height: ALC_H, archRise: ALC_W / 2 },
        { kind: 'window', x: 0.75, y: 6.6, width: 1.2, height: 2.4 }, { kind: 'window', x: 8.9 - 1.95, y: 6.6, width: 1.2, height: 2.4 },
      ],
    });
    // Guard alcoves: niche back, a fluted half-dome shell, plinth, and a goblin guard with halberd.
    const guards: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) {
      const cx = sx * (4.45 - ALC_X - ALC_W / 2);
      const nz = FACADE_Z - 0.22;
      b.box(marble, ALC_W + 0.1, ALC_H, 0.12, 0.02, { x: cx, y: STYLO_Y + ALC_H / 2, z: nz }, undefined, ws);
      const shellG = new THREE.SphereGeometry(ALC_W / 2 + 0.02, 24, 10, Math.PI, Math.PI, 0, Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 1, 0.8);
      b.add(marble, shellG, new THREE.Matrix4().makeTranslation(cx, STYLO_Y + ALC_H - ALC_W / 2, nz + 0.06));
      for (let k = 1; k < 8; k++) {
        const a = (k / 8) * Math.PI, r = ALC_W / 2 - 0.05;
        const p = new THREE.Vector3(cx + Math.cos(a) * r * 0.55, STYLO_Y + ALC_H - ALC_W / 2 + Math.sin(a) * r * 0.55, nz + 0.2);
        b.add(gilt, new THREE.BoxGeometry(0.025, r * 0.9, 0.02), new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5 * Math.sin(a), 0, a - Math.PI / 2)), new THREE.Vector3(1, 1, 1)));
      }
      b.box(marble, 1.0, 0.36, 0.62, 0.03, { x: cx, y: STYLO_Y + 0.18, z: FACADE_Z + 0.1 }, undefined, ws);
      b.box(gilt, 1.02, 0.03, 0.64, 0.01, { x: cx, y: STYLO_Y + 0.33, z: FACADE_Z + 0.1 });
      b.box(marble, 0.55, 0.22, 0.12, 0.02, { x: cx, y: STYLO_Y + ALC_H + 0.12, z: FACADE_Z + 0.52 }, undefined, ws);
      // a little hanging lamp in each niche
      b.add(brass, new THREE.CylinderGeometry(0.006, 0.006, 0.5, 4), new THREE.Matrix4().makeTranslation(cx, STYLO_Y + ALC_H - 0.55, nz + 0.35));
      b.add(brass, new THREE.CylinderGeometry(0.07, 0.05, 0.05, 10), new THREE.Matrix4().makeTranslation(cx, STYLO_Y + ALC_H - 0.83, nz + 0.35));
      b.add(M.glow(0xffc070, 2.2), new THREE.SphereGeometry(0.075, 12, 10), new THREE.Matrix4().makeTranslation(cx, STYLO_Y + ALC_H - 0.9, nz + 0.35));
      const gg = guardGeometry().clone();
      gg.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(cx - sx * 0.08, STYLO_Y + 0.36, FACADE_Z + 0.08), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -sx * 0.18, 0)), new THREE.Vector3(sx * 1.12, 1.12, 1.12)));
      if (sx < 0) { // mirrored: restore winding
        const p = gg.getAttribute('position') as THREE.BufferAttribute, c = gg.getAttribute('color') as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i += 3) for (const at of [p, c]) { const t = [at.getX(i + 1), at.getY(i + 1), at.getZ(i + 1)]; at.setXYZ(i + 1, at.getX(i + 2), at.getY(i + 2), at.getZ(i + 2)); at.setXYZ(i + 2, t[0], t[1], t[2]); }
        gg.computeVertexNormals();
      }
      guards.push(gg);
    }
    {
      const gm = new THREE.Mesh(mergeGeometries(guards, false)!, goblinMaterial());
      gm.name = 'gringotts-guards';
      gm.userData.keep = true; // vertex-coloured: keep out of the material merge
      gm.castShadow = gm.receiveShadow = true;
      group.add(gm);
    }

    // flank walls along each lane (a facade in their own right) and the apse
    const flankOpenings = (len: number) => {
      const o = [];
      for (let x = 1.4; x < len - 1.6; x += 2.6) o.push({ kind: 'window' as const, x, y: 1.6, width: 1.25, height: 3.0 }, { kind: 'window' as const, x, y: 7.0, width: 1.25, height: 2.4 });
      return o;
    };
    const lenL = BL.distanceTo(FL), lenR = BR.distanceTo(FR);
    const flankL = flankOpenings(lenL), flankR = flankOpenings(lenR);
    const wallOpts = (name: string, length: number, openings: WallOpening[]) =>
      ({ name, length, height: bodyH + 0.6, thickness: 0.9, wallWorldSize: ws, top: 'cornice' as const, materials: wallMats, openings: openings.map((o) => ({ ...o, y: o.y + 0.6 })) });
    placeWall(BL, FL, -0.6, wallOpts('gringotts-flank-l', lenL, flankL));
    placeWall(FR, BR, -0.6, wallOpts('gringotts-flank-r', lenR, flankR));
    const blind = (len: number) => {
      const o = [];
      for (let x = 1.2; x < len - 1.4; x += 2.6) o.push({ kind: 'blind' as const, x, y: 7.0, width: 1.25, height: 2.4 });
      return o;
    };
    placeWall(BR, AR, -0.6, wallOpts('gringotts-apse-r0', BR.distanceTo(AR), blind(BR.distanceTo(AR))));
    placeWall(AR, AR2, -0.6, wallOpts('gringotts-apse-r', AR.distanceTo(AR2), blind(AR.distanceTo(AR2))));
    placeWall(AR2, AL2, -0.6, wallOpts('gringotts-apse-back', AR2.distanceTo(AL2), []));
    placeWall(AL2, AL, -0.6, wallOpts('gringotts-apse-l', AL2.distanceTo(AL), blind(AL2.distanceTo(AL))));
    placeWall(AL, BL, -0.6, wallOpts('gringotts-apse-l0', AL.distanceTo(BL), blind(AL.distanceTo(BL))));
    // Corner piers (rusticated quoins) close the mitres where the thick walls meet.
    for (const p of [FL, FR, BL, BR, AL, AR, AL2, AR2]) {
      for (let y = -0.6; y < bodyH - 0.3; y += 0.6) {
        const big = Math.round((y + 0.6) / 0.6) % 2 === 0;
        b.box(marble, big ? 1.25 : 1.1, 0.56, big ? 1.25 : 1.1, 0.05, { x: p.x, y: y + 0.3, z: p.z }, new THREE.Euler(0, Math.atan2(p.x, p.z), 0), ws);
      }
      b.box(marble, 1.35, 0.3, 1.35, 0.04, { x: p.x, y: bodyH - 0.12, z: p.z }, new THREE.Euler(0, Math.atan2(p.x, p.z), 0), ws);
    }
    // Window bays on the flanks: pilasters, a string course, pedimented upper windows,
    // segmental-hooded lower windows on consoles, balustered aprons.
    kit.instances.define('apron-baluster', new THREE.LatheGeometry([[0, 0], [0.05, 0], [0.05, 0.04], [0.03, 0.07], [0.05, 0.18], [0.03, 0.3], [0.045, 0.34], [0.045, 0.37], [0, 0.37]].map(([x, y]) => new THREE.Vector2(x, y)), 8), marbleJ);
    const dressFlank = (a: THREE.Vector3, c: THREE.Vector3, len: number, openings: ReturnType<typeof flankOpenings>) => {
      const W = wallBasis(a, c, -0.6), fz = 0.45;
      const put = (mat: THREE.Material, geo: THREE.BufferGeometry, m: THREE.Matrix4) => b.add(mat, geo, W.clone().multiply(m));
      const box = (w: number, h: number, d: number, x: number, y: number, z: number) => put(marble, chamferBox(w, h, d, 0.02, ws), new THREE.Matrix4().makeTranslation(x, y, z));
      const xs = [...new Set(openings.map((o) => o.x))];
      const pil = [0.55, ...xs.slice(1).map((x) => x - 0.68), len - 0.55];
      for (const x of pil) {
        box(0.5, bodyH + 0.3, 0.14, x, (bodyH + 0.3) / 2, fz + 0.07);
        box(0.62, 0.22, 0.22, x, bodyH - 0.2, fz + 0.1);
        box(0.66, 0.5, 0.24, x, 0.6 + 0.25, fz + 0.12);
      }
      put(marble, extrudeProfile(PROFILES.cornice(0.22), len, ws), new THREE.Matrix4().makeTranslation(0, 0.6 + 5.9, fz));
      for (const x of xs) {
        const w = 1.25;
        // lower window: consoles + segmental hood + balustered apron
        for (const s of [-0.12, w + 0.12]) box(0.14, 0.42, 0.24, x + s, 0.6 + 1.6 + 3.0 + 0.1, fz + 0.12);
        const arc = new THREE.Shape();
        arc.moveTo(-w / 2 - 0.3, 0); arc.lineTo(w / 2 + 0.3, 0); arc.quadraticCurveTo(0, 0.55, -w / 2 - 0.3, 0);
        put(marble, scaleUVs(new THREE.ExtrudeGeometry(arc, { depth: 0.3, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 }), 1 / ws), new THREE.Matrix4().makeTranslation(x + w / 2, 0.6 + 1.6 + 3.0 + 0.32, fz - 0.05));
        box(w + 0.15, 0.08, 0.2, x + w / 2, 0.6 + 1.6 - 0.62, fz + 0.06);
        for (let k = 0; k < 6; k++) {
          const p = new THREE.Vector3(x + 0.12 + k * ((w - 0.24) / 5), 0.6 + 1.6 - 0.58, fz + 0.06).applyMatrix4(W);
          kit.instances.put('apron-baluster', group, p, null, { x: 1, y: 1, z: 1 });
        }
        box(w + 0.2, 0.06, 0.18, x + w / 2, 0.6 + 1.6 - 0.18, fz + 0.06);
        // upper window: triangular pediment on a little cornice
        put(marble, extrudeProfile(PROFILES.cornice(0.16), w + 0.6, ws), new THREE.Matrix4().makeTranslation(x - 0.3, 0.6 + 7.0 + 2.4 + 0.2, fz));
        const tri = new THREE.Shape([new THREE.Vector2(-w / 2 - 0.32, 0), new THREE.Vector2(w / 2 + 0.32, 0), new THREE.Vector2(0, 0.5)]);
        put(marble, scaleUVs(new THREE.ExtrudeGeometry(tri, { depth: 0.2, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 1 }), 1 / ws), new THREE.Matrix4().makeTranslation(x + w / 2, 0.6 + 7.0 + 2.4 + 0.42, fz - 0.02));
        put(gilt, new THREE.SphereGeometry(0.07, 12, 8), new THREE.Matrix4().makeTranslation(x + w / 2, 0.6 + 7.0 + 2.4 + 0.6, fz + 0.2));
      }
    };
    dressFlank(BL, FL, lenL, flankL);
    dressFlank(FR, BR, lenR, flankR);
    // roof deck over the whole plan (rotateX(+90°) maps shape Y → +Z: author the plan as (x, z))
    const plan = [FL, FR, BR, AR, AR2, AL2, AL, BL];
    const deck = new THREE.Shape(plan.map((p) => new THREE.Vector2(p.x, p.z)));
    const dg = new THREE.ExtrudeGeometry(deck, { depth: 0.35, bevelEnabled: false });
    dg.rotateX(Math.PI / 2);
    b.add(M.tinted('iron', 0x9aa0a6, 'lead'), dg, new THREE.Matrix4().makeTranslation(0, bodyH, 0));
    // a balustraded parapet round the apse roof
    for (let i = 2; i < plan.length - 1; i++) {
      const a = plan[i], c = plan[i + 1], L = a.distanceTo(c);
      const W = wallBasis(a, c, bodyH);
      b.add(marble, chamferBox(L, 0.9, 0.35, 0.03, ws), W.clone().multiply(new THREE.Matrix4().makeTranslation(L / 2, 0.45, 0)));
      b.add(marble, chamferBox(L + 0.2, 0.12, 0.5, 0.03, ws), W.clone().multiply(new THREE.Matrix4().makeTranslation(L / 2, 0.95, 0)));
    }

    // ---- Doorway: hinged bronze relief doors (they open as you approach) ---------------
    const leafW = doorW / 2 - 0.02, leafH = doorH - 0.06;
    const relief = reliefMaterial(kit, 'bronze', leafH / leafW);
    const hingeZ = FACADE_Z - 0.4;
    const leaves: THREE.Object3D[] = [];
    for (const sx of [-1, 1]) {
      const leaf = new THREE.Group();
      leaf.name = `gringotts-leaf-${sx}`;
      leaf.userData.keep = true;
      leaf.position.set(sx * doorW / 2, STYLO_Y, hingeZ);
      const lb = new GeometryBucket();
      const cx = -sx * leafW / 2;
      lb.box(bronze, leafW, leafH, 0.16, 0.02, { x: cx, y: leafH / 2, z: 0 }, undefined, 0.6);
      for (const face of [1, -1]) {
        const f = new THREE.PlaneGeometry(leafW - 0.04, leafH - 0.04);
        if (sx * face < 0) { const uv = f.getAttribute('uv') as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); }
        lb.add(relief, f, new THREE.Matrix4().makeRotationY(face > 0 ? 0 : Math.PI).setPosition(cx, leafH / 2, face * 0.082));
      }
      // lion-mask boss with a heavy ring knocker, hinge straps, studded stile
      const kx = cx + sx * (leafW / 2 - 0.42), ky = leafH * 0.47;
      lb.add(bronze, new THREE.SphereGeometry(0.17, 18, 12).scale(1, 1.05, 0.55), new THREE.Matrix4().makeTranslation(kx, ky, 0.1));
      lb.add(bronze, new THREE.ConeGeometry(0.05, 0.1, 10).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(kx, ky - 0.02, 0.2));
      for (const ex of [-1, 1]) lb.add(bronze, new THREE.SphereGeometry(0.03, 8, 6), new THREE.Matrix4().makeTranslation(kx + ex * 0.06, ky + 0.05, 0.18));
      for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; lb.add(bronze, new THREE.ConeGeometry(0.035, 0.09, 6), new THREE.Matrix4().compose(new THREE.Vector3(kx + Math.cos(a) * 0.19, ky + Math.sin(a) * 0.19, 0.1), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), a - Math.PI / 2), new THREE.Vector3(1, 1, 0.5))); }
      lb.add(brass, new THREE.TorusGeometry(0.2, 0.035, 10, 28), new THREE.Matrix4().makeTranslation(kx, ky - 0.24, 0.17));
      for (const y of [0.6, leafH / 2, leafH - 0.6]) {
        lb.box(bronze, leafW * 0.5, 0.12, 0.03, 0.01, { x: sx * -leafW * 0.25, y, z: 0.1 });
        lb.add(bronze, new THREE.CylinderGeometry(0.06, 0.06, 0.4, 12), new THREE.Matrix4().makeTranslation(0, y, 0));
        for (let k = 0; k < 5; k++) lb.add(brass, new THREE.SphereGeometry(0.022, 8, 6), new THREE.Matrix4().makeTranslation(-sx * (0.08 + k * leafW * 0.1), y, 0.12));
      }
      for (let y = 0.2; y < leafH - 0.1; y += 0.3) lb.add(brass, new THREE.SphereGeometry(0.028, 8, 6), new THREE.Matrix4().makeTranslation(-sx * (leafW - 0.05), y, 0.09));
      leaf.add(lb.build(`gringotts-leaf-${sx}`));
      group.add(leaf);
      leaves.push(leaf);
    }
    // bronze threshold through the reveal
    b.box(bronze, doorW + 0.04, 0.04, 1.08, 0.01, { x: 0, y: STYLO_Y + 0.02, z: FACADE_Z - 0.03 });
    const surround = [[0, 0], [0.18, 0], [0.18, 0.05], [0.24, 0.08], [0.24, 0.16], [0.3, 0.2], [0.3, 0.26], [0, 0.26]] as [number, number][];
    for (const sx of [-1, 1]) {
      b.add(marble, extrudeProfile(surround, doorH + 0.2, ws).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(sx * (doorW / 2 + 0.13), STYLO_Y, FACADE_Z + 0.48));
    }
    b.add(marble, extrudeProfile(PROFILES.cornice(0.4), doorW + 1.2, ws), new THREE.Matrix4().makeTranslation(-(doorW + 1.2) / 2, STYLO_Y + doorH + 0.2, FACADE_Z + 0.5));
    b.box(marble, 0.55, 0.75, 0.3, 0.03, { x: 0, y: STYLO_Y + doorH + 0.05, z: FACADE_Z + 0.55 }, undefined, ws);
    // inner reveal faces are lined in jade-veined marble bands
    for (const sx of [-1, 1]) b.box(gilt, 0.03, doorH, 0.03, 0.005, { x: sx * (doorW / 2 + 0.005), y: STYLO_Y + doorH / 2, z: FACADE_Z + 0.36 });


    // ---- Drum, ribbed dome and lantern -----------------------------------------------
    const domeC = new THREE.Vector3(0, bodyH, (FACADE_Z + (BL.z + BR.z) / 2) / 2 - 0.4);
    const drumR = 3.0, drumH = 2.7;
    b.add(marble, new THREE.CylinderGeometry(drumR, drumR + 0.1, drumH, 48, 1, true), new THREE.Matrix4().makeTranslation(domeC.x, domeC.y + drumH / 2, domeC.z));
    b.add(marble, new THREE.CylinderGeometry(drumR + 0.25, drumR + 0.3, 0.25, 48), new THREE.Matrix4().makeTranslation(domeC.x, domeC.y + 0.12, domeC.z));
    b.add(marble, new THREE.CylinderGeometry(drumR + 0.3, drumR + 0.1, 0.3, 48), new THREE.Matrix4().makeTranslation(domeC.x, domeC.y + drumH + 0.1, domeC.z));
    kit.instances.define('drum-pilaster', chamferBox(0.32, drumH - 0.4, 0.14, 0.02, ws), marbleJ);
    kit.instances.define('drum-window', chamferBox(0.55, 1.4, 0.12, 0.03, ws), M.interior('marble', 0xffb070, 0.6));
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const p = { x: domeC.x + Math.sin(a) * (drumR + 0.05), y: domeC.y + drumH / 2, z: domeC.z + Math.cos(a) * (drumR + 0.05) };
      kit.instances.put(k % 2 ? 'drum-window' : 'drum-pilaster', group, p, new THREE.Euler(0, a, 0), { x: 1, y: 1, z: 1 });
    }
    const domeProfile: [number, number][] = [];
    for (let i = 0; i <= 24; i++) { const t = i / 24, a = t * Math.PI / 2; domeProfile.push([(drumR + 0.05) * Math.cos(a) * (1 - 0.06 * Math.sin(a * 2)), 3.1 * Math.sin(a) + 0.15 * Math.pow(t, 6)]); }
    domeProfile.push([0, 3.3]);
    const dome = new THREE.LatheGeometry(domeProfile.map(([x, y]) => new THREE.Vector2(x, y)), 48);
    b.add(copper, dome, new THREE.Matrix4().makeTranslation(domeC.x, domeC.y + drumH + 0.25, domeC.z));
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const pts = domeProfile.slice(0, 22).map(([r, y]) => new THREE.Vector3(Math.sin(a) * (r + 0.03), y, Math.cos(a) * (r + 0.03)));
      b.add(copper, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.06, 5, false), new THREE.Matrix4().makeTranslation(domeC.x, domeC.y + drumH + 0.25, domeC.z));
    }
    const lanternY = domeC.y + drumH + 0.25 + 3.15;
    kit.instances.define('lantern-col', new THREE.CylinderGeometry(0.05, 0.06, 1.3, 10), marbleJ);
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; kit.instances.put('lantern-col', group, { x: domeC.x + Math.sin(a) * 0.62, y: lanternY + 0.75, z: domeC.z + Math.cos(a) * 0.62 }, null, { x: 1, y: 1, z: 1 }); }
    b.add(marble, new THREE.CylinderGeometry(0.8, 0.85, 0.12, 24), new THREE.Matrix4().makeTranslation(domeC.x, lanternY + 0.06, domeC.z));
    b.add(marble, new THREE.CylinderGeometry(0.82, 0.78, 0.14, 24), new THREE.Matrix4().makeTranslation(domeC.x, lanternY + 1.45, domeC.z));
    b.add(M.glow(0xffc070, 1.6), new THREE.CylinderGeometry(0.5, 0.5, 1.2, 16), new THREE.Matrix4().makeTranslation(domeC.x, lanternY + 0.75, domeC.z));
    b.add(copper, new THREE.SphereGeometry(0.8, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.Matrix4().makeTranslation(domeC.x, lanternY + 1.5, domeC.z));
    b.add(gilt, urn.clone().scale(0.8, 1.3, 0.8), new THREE.Matrix4().makeTranslation(domeC.x, lanternY + 2.25, domeC.z));

    group.add(b.build('gringotts-masonry'));

    // ---- The dragon on the roofline --------------------------------------------------
    const dragon = buildDragon(kit);
    dragon.group.position.set(0, ATTIC_TOP + 0.6, FACADE_Z - 1.6);
    group.add(dragon.group);
    animators.push(dragon);

    // ---- Floodlight washing the facade from the plaza (no shadows) -------------------
    const flood = new THREE.SpotLight(0xffd6a0, 55, 40, THREE.MathUtils.degToRad(32), 0.85, 1.6);
    flood.position.set(0, 0.6, stairEnd + 9);
    flood.target.position.set(0, 9.5, COL_Z);
    group.add(flood, flood.target);

    mergeStatic(group, 'gringotts-static');
    group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && /interior|lettering|glass|relief/.test(((m.material as THREE.Material).name ?? ''))) m.castShadow = false;
    });

    // ---- Walk-in banking hall behind the bronze doors -----------------------------------
    const interior = buildGringottsInterior(kit, kit.useRng('gringotts-interior'), { leaves });
    group.add(interior.group);
    return { group, doors: [], animators, interior };
  },
};
