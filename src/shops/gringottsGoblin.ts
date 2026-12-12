/**
 * Original stylised goblins for Gringotts: oversized domed heads, long
 * hooked noses, huge leaf-shaped ears, little round spectacles, waistcoats
 * under black tailcoats. Every part is painted with VERTEX COLOURS on one
 * shared material, so a whole row of clerks draws as three InstancedMeshes
 * (bodies, heads, writing arms) animated by updating instance matrices.
 *
 * Seated frame: origin at the top of the stool seat, facing +Z, metres.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { taperTube } from './gringottsDragon';

const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export const SKIN = 0xb3a57f, SKIN_DARK = 0x9c8e69, EAR_IN = 0xc48f7e;
const COAT = 0x1f1c24, TROUSER = 0x2c2a31, SHIRT = 0xe9e2d2, GOLD = 0xc9a24a, SHOE = 0x141214, HAIR = 0xa7a39b, EYE = 0xf2ede2, PUPIL = 0x0d0b0a;

/** Non-indexed, position/normal/color only, transformed — mergeable. */
function part(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, m?: THREE.Matrix4): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  if (m) g.applyMatrix4(m);
  const c = new THREE.Color(color);
  const n = g.getAttribute('position').count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.clearGroups();
  return g;
}
const T = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(sx, sy, sz));
const sphere = (r: number, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h);
/** Capsule spanning a → b. */
function limb(a: THREE.Vector3, b: THREE.Vector3, r: number): { geo: THREE.BufferGeometry; m: THREE.Matrix4 } {
  const d = b.clone().sub(a), len = d.length();
  const geo = new THREE.CapsuleGeometry(r, Math.max(0.001, len), 4, 10);
  const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.normalize());
  return { geo, m: new THREE.Matrix4().compose(a.clone().lerp(b, 0.5), q, V3(1, 1, 1)) };
}
function limbPart(a: THREE.Vector3, b: THREE.Vector3, r: number, color: number): THREE.BufferGeometry {
  const l = limb(a, b, r);
  return part(l.geo, color, l.m);
}

/** A big pointed goblin ear (right-hand: points to +X), thin and cupped. */
function earGeometry(): THREE.BufferGeometry[] {
  const s = new THREE.Shape();
  s.moveTo(0, -0.045);
  s.bezierCurveTo(0.08, -0.06, 0.16, -0.02, 0.22, 0.07);  // lower edge sweeping up to the tip
  s.bezierCurveTo(0.15, 0.06, 0.07, 0.07, 0, 0.05);       // upper edge back to the head
  s.lineTo(0, -0.045);
  const outer = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 1, curveSegments: 10 });
  const inner = new THREE.ShapeGeometry(s, 10).scale(0.8, 0.62, 1).translate(0.02, 0.004, 0.02);
  // cup the blade: bend z by x
  for (const g of [outer, inner]) {
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, p.getZ(i) - 0.25 * x * x - 0.02 * Math.abs(p.getY(i)) * 4); }
    g.computeVertexNormals();
  }
  return [part(outer, SKIN), part(inner, EAR_IN)];
}

export interface GoblinParts {
  body: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  arm: THREE.BufferGeometry;
  /** Head pivot and right-shoulder pivot in the seated frame. */
  neck: THREE.Vector3;
  shoulder: THREE.Vector3;
}

/** The head, pivot at the top of the neck. */
function headGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  parts.push(part(new THREE.CylinderGeometry(0.045, 0.05, 0.09, 12), SKIN_DARK, T(0, 0.02, -0.01)));
  parts.push(part(sphere(0.15, 24, 18), SKIN, T(0, 0.17, -0.015, 0, 0, 0, 1, 1.05, 1.06)));     // cranium
  parts.push(part(sphere(0.12, 20, 14), SKIN, T(0, 0.25, 0.02, 0, 0, 0, 1.08, 0.9, 1)));         // domed forehead
  parts.push(part(sphere(0.075, 16, 12), SKIN, T(0, 0.055, 0.075, 0, 0, 0, 1.1, 0.8, 1)));       // jaw
  parts.push(part(sphere(0.04, 12, 10), SKIN, T(0, 0.02, 0.12, 0, 0, 0, 1, 1.2, 1)));            // pointed chin
  parts.push(part(new THREE.CapsuleGeometry(0.022, 0.12, 4, 8), SKIN_DARK, T(0, 0.205, 0.118, 0, 0, Math.PI / 2))); // brow ridge
  for (const sx of [-1, 1]) {
    parts.push(part(sphere(0.026, 12, 10), EYE, T(sx * 0.052, 0.165, 0.118)));
    parts.push(part(sphere(0.012, 8, 6), PUPIL, T(sx * 0.05, 0.165, 0.142)));
    parts.push(part(sphere(0.03, 12, 8, ), SKIN_DARK, T(sx * 0.052, 0.178, 0.112, -0.5, 0, 0, 1, 0.55, 1))); // heavy lids
    parts.push(part(sphere(0.03, 10, 8), SKIN, T(sx * 0.085, 0.105, 0.1, 0, 0, 0, 1, 0.8, 0.8)));     // cheek
    // grey tufts behind the ears
    for (let k = 0; k < 3; k++) parts.push(part(sphere(0.034 - k * 0.006, 8, 6), HAIR, T(sx * (0.12 + k * 0.02), 0.2 - k * 0.035, -0.07 - k * 0.012)));
  }
  // long hooked nose
  const nose = new THREE.CatmullRomCurve3([V3(0, 0.185, 0.12), V3(0, 0.15, 0.2), V3(0, 0.105, 0.245), V3(0, 0.07, 0.235)]);
  parts.push(part(taperTube(nose, 0.03, 0.012, 20, 10), SKIN));
  parts.push(part(sphere(0.016, 8, 6), SKIN, T(0, 0.072, 0.234)));
  for (const sx of [-1, 1]) parts.push(part(sphere(0.014, 8, 6), SKIN_DARK, T(sx * 0.014, 0.095, 0.205))); // nostrils
  // a thin, sly mouth
  parts.push(part(new THREE.CapsuleGeometry(0.006, 0.07, 2, 6), 0x4a2a24, T(0, 0.058, 0.133, 0, 0, Math.PI / 2 + 0.08)));
  // ears
  const [eo, ei] = earGeometry();
  for (const sx of [-1, 1]) {
    const m = T(sx * 0.13, 0.17, -0.02, 0, sx * -0.35, sx * 0.32, sx, 1, 1);
    const flip = sx < 0;
    for (const g of [eo, ei]) {
      const gg = g.clone().applyMatrix4(m);
      if (flip) { // mirrored: fix winding so normals face out
        const p = gg.getAttribute('position') as THREE.BufferAttribute, n = gg.getAttribute('normal') as THREE.BufferAttribute, c = gg.getAttribute('color') as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i += 3) for (const a of [p, n, c]) { const t = [a.getX(i + 1), a.getY(i + 1), a.getZ(i + 1)]; a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2)); a.setXYZ(i + 2, t[0], t[1], t[2]); }
        gg.computeVertexNormals();
      }
      parts.push(gg);
    }
  }
  // round spectacles perched on the nose
  for (const sx of [-1, 1]) {
    parts.push(part(new THREE.TorusGeometry(0.03, 0.0045, 6, 20), GOLD, T(sx * 0.052, 0.163, 0.158)));
    parts.push(part(new THREE.CylinderGeometry(0.003, 0.003, 0.14, 5), GOLD, T(sx * 0.085, 0.168, 0.09, Math.PI / 2, 0, 0)));
  }
  parts.push(part(new THREE.TorusGeometry(0.018, 0.004, 6, 10, Math.PI), GOLD, T(0, 0.168, 0.165)));
  return mergeGeometries(parts, false)!;
}

/** Writing arm: pivot at the right shoulder; hand forward on the desk with a quill. */
function armGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const S = V3(0, 0, 0), E = V3(0.03, -0.19, 0.12), H = V3(-0.04, -0.19, 0.32);
  parts.push(part(sphere(0.07, 12, 10), COAT, T(0, 0.01, 0)));
  parts.push(limbPart(S, E, 0.048, COAT));
  parts.push(limbPart(E, H.clone().lerp(E, 0.18), 0.042, COAT));
  parts.push(part(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 12), SHIRT, new THREE.Matrix4().compose(H.clone().lerp(E, 0.18), new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), H.clone().sub(E).normalize()), V3(1, 1, 1))));
  parts.push(part(sphere(0.042, 12, 10), SKIN, T(H.x, H.y, H.z, 0, 0, 0, 0.9, 0.75, 1.2)));
  // long bony fingers pinching a quill
  for (let k = 0; k < 3; k++) parts.push(limbPart(V3(H.x - 0.02 + k * 0.018, H.y, H.z + 0.03), V3(H.x - 0.03 + k * 0.02, H.y - 0.03, H.z + 0.08), 0.009, SKIN));
  const quillBase = V3(H.x - 0.01, H.y - 0.04, H.z + 0.07), quillTop = V3(H.x + 0.03, H.y + 0.2, H.z - 0.02);
  parts.push(limbPart(quillBase, quillTop, 0.004, 0xf4eee0));
  const vane = new THREE.SphereGeometry(1, 10, 8).scale(0.022, 0.1, 0.004);
  const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), quillTop.clone().sub(quillBase).normalize());
  parts.push(part(vane, 0xf7f2e6, new THREE.Matrix4().compose(quillBase.clone().lerp(quillTop, 0.68), q, V3(1, 1, 1))));
  return mergeGeometries(parts, false)!;
}

/** Seated body (torso, waistcoat, legs on the stool, resting left arm). */
function seatedBody(waistcoat: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const lathe = (pts: number[][], seg = 24) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  parts.push(part(lathe([[0, 0], [0.16, 0.0], [0.2, 0.08], [0.205, 0.2], [0.18, 0.36], [0.17, 0.44], [0.12, 0.5], [0.06, 0.54], [0, 0.55]]), COAT, T(0, 0.02, 0, 0, 0, 0, 1, 1, 0.82)));
  // waistcoat front & shirt
  parts.push(part(new THREE.SphereGeometry(1, 20, 14, -Math.PI * 0.32, Math.PI * 0.64, Math.PI * 0.18, Math.PI * 0.55), waistcoat, T(0, 0.27, -0.005, 0, 0, 0, 0.19, 0.24, 0.175)));
  parts.push(part(new THREE.SphereGeometry(1, 12, 10, -Math.PI * 0.1, Math.PI * 0.2, Math.PI * 0.1, Math.PI * 0.3), SHIRT, T(0, 0.33, -0.004, 0, 0, 0, 0.175, 0.2, 0.18)));
  parts.push(part(sphere(0.03, 10, 8), 0xd8c9a2, T(0, 0.475, 0.11, 0, 0, 0, 1.4, 0.8, 0.7)));    // cravat knot
  parts.push(part(new THREE.ConeGeometry(0.03, 0.07, 8), 0xd8c9a2, T(0, 0.43, 0.13, 0.2, 0, Math.PI)));
  for (let k = 0; k < 4; k++) parts.push(part(sphere(0.011, 8, 6), GOLD, T(0, 0.36 - k * 0.055, 0.168 + Math.sin(k * 0.6) * 0.008)));
  parts.push(part(new THREE.TorusGeometry(0.07, 0.004, 4, 16, Math.PI * 0.6), GOLD, T(0.04, 0.2, 0.165, 0, 0.3, -0.4))); // watch chain
  for (const sx of [-1, 1]) {
    // lapels
    parts.push(part(new THREE.BoxGeometry(0.05, 0.22, 0.012), COAT, T(sx * 0.085, 0.38, 0.145, -0.25, sx * 0.35, sx * 0.25)));
    // thighs (seated), shins dangling from the high stool, pointed shoes
    parts.push(limbPart(V3(sx * 0.085, 0.05, 0.02), V3(sx * 0.095, 0.05, 0.27), 0.068, TROUSER));
    parts.push(limbPart(V3(sx * 0.095, 0.04, 0.28), V3(sx * 0.09, -0.3, 0.3), 0.05, TROUSER));
    parts.push(part(sphere(0.05, 12, 8), SHOE, T(sx * 0.09, -0.35, 0.34, 0, 0, 0, 0.8, 0.55, 1.6)));
    parts.push(part(new THREE.ConeGeometry(0.03, 0.09, 8), SHOE, T(sx * 0.09, -0.35, 0.43, Math.PI / 2 + 0.4, 0, 0)));
    // coat tails over the stool
    parts.push(part(new THREE.BoxGeometry(0.13, 0.26, 0.02), COAT, T(sx * 0.08, -0.06, -0.14, 0.18, 0, sx * 0.08)));
  }
  // left arm resting on the desk, hand on the ledger
  const S = V3(-0.19, 0.44, 0), E = V3(-0.21, 0.25, 0.1), H = V3(-0.12, 0.25, 0.3);
  parts.push(part(sphere(0.07, 12, 10), COAT, T(S.x, S.y + 0.01, S.z)));
  parts.push(limbPart(S, E, 0.048, COAT));
  parts.push(limbPart(E, H, 0.042, COAT));
  parts.push(part(sphere(0.042, 12, 10), SKIN, T(H.x + 0.01, H.y - 0.01, H.z + 0.04, 0, 0, 0, 1.1, 0.6, 1.3)));
  return mergeGeometries(parts, false)!;
}

let cached: GoblinParts | null = null;
export function goblinParts(): GoblinParts {
  if (!cached) cached = { body: seatedBody(0x6e1f2c), head: headGeometry(), arm: armGeometry(), neck: V3(0, 0.55, 0.0), shoulder: V3(0.19, 0.45, 0) };
  return cached;
}

/** One vertex-coloured material for every goblin (instance colour tints the whole figure). */
export function goblinMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.0 });
  m.name = 'goblin';
  return m;
}

/**
 * A standing door guard in a scarlet, gold-frogged uniform coat, holding a
 * halberd upright in the right hand. One merged vertex-coloured geometry;
 * origin at the feet, facing +Z.
 */
export function guardGeometry(): THREE.BufferGeometry {
  const RED = 0x7c1419, BRAID = 0xd4aa4e;
  const parts: THREE.BufferGeometry[] = [];
  const lathe = (pts: number[][], seg = 24) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  for (const sx of [-1, 1]) {
    parts.push(limbPart(V3(sx * 0.08, 0.1, 0), V3(sx * 0.085, 0.52, 0), 0.06, TROUSER));
    parts.push(part(sphere(0.055, 12, 8), SHOE, T(sx * 0.085, 0.04, 0.05, 0, 0, 0, 0.8, 0.6, 1.7)));
    parts.push(part(new THREE.ConeGeometry(0.03, 0.09, 8), SHOE, T(sx * 0.085, 0.035, 0.15, Math.PI / 2 + 0.3, 0, 0)));
  }
  // long uniform coat flaring to the knees
  parts.push(part(lathe([[0, 0.34], [0.2, 0.34], [0.19, 0.5], [0.2, 0.62], [0.21, 0.74], [0.19, 0.9], [0.17, 0.98], [0.11, 1.04], [0.05, 1.08], [0, 1.09]]), RED, T(0, 0, 0, 0, 0, 0, 1, 1, 0.82)));
  parts.push(part(new THREE.CylinderGeometry(0.205, 0.205, 0.04, 24), 0x2a1a12, T(0, 0.66, 0, 0, 0, 0, 1, 1, 0.82)));       // belt
  parts.push(part(new THREE.BoxGeometry(0.06, 0.05, 0.02), BRAID, T(0, 0.66, 0.17)));                                     // buckle
  for (let k = 0; k < 5; k++) {
    const y = 0.96 - k * 0.07;
    parts.push(part(new THREE.CapsuleGeometry(0.006, 0.16, 2, 6), BRAID, T(0, y, 0.165 - k * 0.002, 0, 0, Math.PI / 2))); // frogging
    for (const sx of [-1, 1]) parts.push(part(sphere(0.012, 8, 6), BRAID, T(sx * 0.085, y, 0.16)));
  }
  for (const sx of [-1, 1]) parts.push(part(new THREE.BoxGeometry(0.12, 0.03, 0.1), BRAID, T(sx * 0.17, 1.03, 0, 0, 0, sx * -0.3))); // epaulettes
  parts.push(part(new THREE.CylinderGeometry(0.07, 0.075, 0.06, 16), RED, T(0, 1.07, 0.0)));                             // collar
  // arms: left on the hip, right gripping the halberd
  const SL = V3(-0.21, 0.98, 0), EL = V3(-0.3, 0.78, 0.02), HL = V3(-0.19, 0.66, 0.08);
  parts.push(limbPart(SL, EL, 0.05, RED), limbPart(EL, HL, 0.044, RED), part(sphere(0.042, 10, 8), SKIN, T(HL.x, HL.y, HL.z)));
  const SR = V3(0.21, 0.98, 0), ER = V3(0.27, 0.8, 0.1), HR = V3(0.24, 0.86, 0.22);
  parts.push(limbPart(SR, ER, 0.05, RED), limbPart(ER, HR, 0.044, RED), part(sphere(0.045, 10, 8), SKIN, T(HR.x, HR.y, HR.z)));
  // halberd: ash shaft, steel axe blade and spike, brass ferrule
  parts.push(part(new THREE.CylinderGeometry(0.018, 0.02, 2.3, 8), 0x5a3a22, T(0.24, 1.05, 0.22)));
  parts.push(part(new THREE.CylinderGeometry(0.024, 0.024, 0.08, 8), BRAID, T(0.24, 0.02, 0.22)));
  parts.push(part(new THREE.ConeGeometry(0.03, 0.28, 4), 0xb8bcc2, T(0.24, 2.33, 0.22)));
  const blade = new THREE.Shape();
  blade.moveTo(0, -0.1); blade.quadraticCurveTo(0.22, -0.16, 0.26, 0.02); blade.quadraticCurveTo(0.24, 0.16, 0, 0.12); blade.lineTo(0, -0.1);
  parts.push(part(new THREE.ExtrudeGeometry(blade, { depth: 0.012, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 1 }), 0xaeb3b8, T(0.25, 2.06, 0.215)));
  parts.push(part(new THREE.ConeGeometry(0.025, 0.14, 4), 0xaeb3b8, T(0.18, 2.08, 0.22, 0, 0, Math.PI / 2)));
  // head on top (shared design), with a pillbox cap
  const head = headGeometry().clone().applyMatrix4(T(0, 1.07, 0.0));
  parts.push(head);
  parts.push(part(new THREE.CylinderGeometry(0.105, 0.11, 0.07, 20), RED, T(0, 1.07 + 0.32, -0.01, -0.15, 0, 0)));
  parts.push(part(new THREE.CylinderGeometry(0.112, 0.112, 0.015, 20), BRAID, T(0, 1.07 + 0.29, -0.006, -0.15, 0, 0)));
  return mergeGeometries(parts, false)!;
}

/**
 * Pose state for a row of seated goblins drawn as three InstancedMeshes.
 * Call `pose(i, base, head, arm)` per goblin each frame, then `commit()`.
 */
export class GoblinCrowd {
  readonly object = new THREE.Group();
  private readonly body: THREE.InstancedMesh;
  private readonly head: THREE.InstancedMesh;
  private readonly arm: THREE.InstancedMesh;
  private readonly p = goblinParts();
  private readonly m = new THREE.Matrix4();
  private readonly r = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();

  constructor(readonly count: number, material: THREE.Material, tints: THREE.Color[]) {
    const mk = (g: THREE.BufferGeometry, name: string) => {
      const im = new THREE.InstancedMesh(g, material, count);
      im.name = name;
      im.frustumCulled = false; // poses move every frame; a handful of verts — cheaper than bounds upkeep
      im.receiveShadow = true;
      for (let i = 0; i < count; i++) im.setColorAt(i, tints[i] ?? new THREE.Color(1, 1, 1));
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.object.add(im);
      return im;
    };
    this.body = mk(this.p.body, 'goblin-bodies');
    this.head = mk(this.p.head, 'goblin-heads');
    this.arm = mk(this.p.arm, 'goblin-arms');
    this.object.name = 'goblins';
    this.object.userData.keep = true;
  }

  /** base: seated frame → parent. head: [yaw, pitch, roll]. arm: [x, y, z] Euler at the shoulder. */
  pose(i: number, base: THREE.Matrix4, head: [number, number, number], arm: [number, number, number], bodyLean = 0): void {
    this.m.copy(base).multiply(this.r.makeRotationX(bodyLean));
    this.body.setMatrixAt(i, this.m);
    const b = this.m.clone();
    this.e.set(head[1], head[0], head[2], 'YXZ');
    this.m.copy(b).multiply(this.r.makeTranslation(this.p.neck.x, this.p.neck.y, this.p.neck.z)).multiply(this.r.makeRotationFromQuaternion(this.q.setFromEuler(this.e)));
    this.head.setMatrixAt(i, this.m);
    this.e.set(arm[0], arm[1], arm[2], 'XYZ');
    this.m.copy(b).multiply(this.r.makeTranslation(this.p.shoulder.x, this.p.shoulder.y, this.p.shoulder.z)).multiply(this.r.makeRotationFromQuaternion(this.q.setFromEuler(this.e)));
    this.arm.setMatrixAt(i, this.m);
  }

  commit(): void {
    this.body.instanceMatrix.needsUpdate = true;
    this.head.instanceMatrix.needsUpdate = true;
    this.arm.instanceMatrix.needsUpdate = true;
  }
}
