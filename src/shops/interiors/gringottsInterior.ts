/**
 * Gringotts' banking hall, vestibule and cart tunnel.
 *
 * Frame: Gringotts-local (origin at the fork line on the plaza, +Z toward the
 * street). Everything stands on the portico level FY = 1.44.
 *
 *  Vestibule   x ∈ [−2.9, 2.9], z ∈ [−4.4, −1.2]: the bronze street doors swing
 *              in; silver inner doors (auto-opening) under an engraved plaque.
 *  Hall        x ∈ [−6, 6], z ∈ [−24, −4.9], ceiling FY + 10.2: inlaid marble
 *              floor and crimson aisle, two rows of fluted marble columns with
 *              gilt capitals, long elevated clerks' counters each side (ledgers,
 *              quills, ink, brass scales, coin stacks, gems, green banker's lamps),
 *              balcony galleries with banners, glowing arched clerestory panels,
 *              a coffered ceiling and three crystal-and-gilt chandeliers. The
 *              head clerk presides from a towering desk on a dais at the end.
 *  Cart cave   x ∈ [0.6, 6.8], z ∈ [−31.4, −24.4]: rough-hewn rock, a parked mine
 *              cart on rails that dive down a ramp into a misty tunnel mouth,
 *              lanterns, and a round vault door with mechanical bolt rings.
 *
 * Goblins are original stylised designs (gringottsGoblin.ts), all drawn as
 * three InstancedMeshes. Static geometry is baked per material; repeated stock
 * goes through LocalInstances.
 *
 * Wand interactions: head clerk's bell, the scales (weigh), each clerk (looks up
 * and stamps), the vault door (bolts retract, door swings, gold glows), the
 * gold pile inside (multiplies), the mine cart, the chandeliers, the clock.
 */
import * as THREE from 'three';
import { GeometryBucket, PROFILES, extrudeProfile, letteringMaterial, mergeStatic, type Animator, type Kit } from '../../architecture/kit';
import type { SeededRandom } from '../../core/random';
import { createMist } from '../../fx/mist';
import { LocalInstances, type Circle, type Interactable, type LocalLight, type Rect, type ShopInterior } from '../interior';
import { acanthusGeometry, carraraMarble, flutedShaft, reliefMaterial } from '../gringottsParts';
import { GoblinCrowd, goblinMaterial } from '../gringottsGoblin';
import { aisleRunner, bannerTexture, hallFloor, ledgerTexture, plaqueTexture, rockMaps } from '../gringottsTextures';

// ---- Layout (Gringotts-local metres) ---------------------------------------------
export const FY = 1.44;
const VX = 2.9, VZ0 = -1.2, VZ1 = -4.4;           // vestibule
const IW = 4.9, IDW = 1.4, IDH = 4.6;              // inner (silver) door wall back face, half-width, height
const HX = 6.0, HZ0 = -4.9, HZ1 = -24.0;           // hall
const CEIL = FY + 10.2, VCEIL = FY + 7.2;
const COLX = 3.3, COLZ = [-6.4, -9.6, -12.8, -16.0, -19.2];
const BAYS = [-8.0, -11.2, -14.4, -17.6];
const GAL_Y = FY + 5.4, GAL_X = 4.45;
const CX0 = 0.6, CX1 = 6.8, CZ0 = -24.4, CZ1 = -31.4, CTOP = FY + 4.2, RAMP_Z = -27.6, PIT = 2.4; // cave
const TRACK_X = 5.6, DOOR_X = 4.0;                 // cart track, hall→cave doorway centre
const VAULT = new THREE.Vector3(CX0, FY + 1.45, -26.0), VAULT_R = 1.2;
const CHAND_Z = [-8.0, -14.4, -20.8];
const DESK_Z = -21.0;                              // head desk front face

const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const C = (hex: number) => new THREE.Color(hex);
const lathe = (pts: number[][], seg = 20) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const TR = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s: number | [number, number, number] = 1) => {
  const sc = typeof s === 'number' ? V3(s, s, s) : V3(...s);
  return new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), sc);
};
const smooth = (x: number) => { const t = THREE.MathUtils.clamp(x, 0, 1); return t * t * (3 - 2 * t); };

/** Cheap periodic value noise for rock displacement. */
function rockNoise(x: number, y: number, z: number): number {
  return Math.sin(x * 2.1 + Math.sin(z * 1.3) * 1.7) * 0.5 + Math.sin(z * 2.7 + y * 1.9) * 0.35 + Math.sin(y * 3.3 + x * 1.1) * 0.25
    + Math.sin(x * 7.3 + z * 6.1) * 0.12 + Math.sin(y * 8.7 - z * 5.3) * 0.08;
}

/**
 * A segmented, displaced rock face. The face spans `u` × `v` from `origin`
 * along axes `ua`, `va`; displacement pushes along `n` (into the room).
 * Cells for which `hole(u, v)` is true are dropped.
 */
function rockFace(origin: THREE.Vector3, ua: THREE.Vector3, va: THREE.Vector3, n: THREE.Vector3, U: number, Vv: number, amp: number, hole?: (u: number, v: number) => boolean, cell = 0.22, uvTile = 1.6): THREE.BufferGeometry {
  const nu = Math.max(2, Math.round(U / cell)), nv = Math.max(2, Math.round(Vv / cell));
  const pos: number[] = [], uvs: number[] = [], idx: number[] = [];
  const P = new THREE.Vector3();
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = (i / nu) * U, v = (j / nv) * Vv;
    P.copy(origin).addScaledVector(ua, u).addScaledVector(va, v);
    const edge = Math.min(i, nu - i, j, nv - j) === 0 ? 0.35 : 1; // keep the seams close so faces meet
    const d = amp * (0.55 + 0.45 * rockNoise(P.x, P.y, P.z)) * edge;
    P.addScaledVector(n, d);
    pos.push(P.x, P.y, P.z);
    uvs.push(u / uvTile, v / uvTile);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    if (hole && hole(((i + 0.5) / nu) * U, ((j + 0.5) / nv) * Vv)) continue;
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    idx.push(a, b, d, a, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // orient: normals should point along n (into the room)
  const nn = g.getAttribute('normal') as THREE.BufferAttribute;
  let dot = 0;
  for (let i = 0; i < nn.count; i += 7) dot += nn.getX(i) * n.x + nn.getY(i) * n.y + nn.getZ(i) * n.z;
  if (dot < 0) {
    const ix = g.getIndex()!;
    for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, t); }
    g.computeVertexNormals();
  }
  return g;
}

function clockTexture(): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!;
  const R = S / 2;
  const grad = g.createRadialGradient(R, R, 10, R, R, R);
  grad.addColorStop(0, '#fbf1d8'); grad.addColorStop(0.8, '#efdcae'); grad.addColorStop(1, '#c99a3c');
  g.fillStyle = grad; g.beginPath(); g.arc(R, R, R, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#7a5418'; g.lineWidth = 10; g.beginPath(); g.arc(R, R, R - 16, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 3; g.beginPath(); g.arc(R, R, R - 78, 0, Math.PI * 2); g.stroke();
  const NUM = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  g.fillStyle = '#2a1a0c'; g.font = `700 44px Georgia, 'Times New Roman', serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    g.save(); g.translate(R + Math.cos(a) * (R - 48), R + Math.sin(a) * (R - 48)); g.rotate(a + Math.PI / 2); g.fillText(NUM[i], 0, 0); g.restore();
  }
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    g.fillStyle = '#4a3010';
    g.beginPath(); g.arc(R + Math.cos(a) * (R - 84), R + Math.sin(a) * (R - 84), i % 5 ? 2.5 : 5, 0, Math.PI * 2); g.fill();
  }
  // a moon-and-coin dial in the centre
  g.fillStyle = '#d9b45c'; g.beginPath(); g.arc(R, R, 70, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#1f6b52'; g.beginPath(); g.arc(R, R, 58, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#f4e6b8'; g.beginPath(); g.arc(R - 10, R, 34, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#1f6b52'; g.beginPath(); g.arc(R + 4, R - 6, 30, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#e8c468';
  for (let i = 0; i < 5; i++) { const a = i * 1.3 + 0.4; g.beginPath(); g.arc(R + Math.cos(a) * 44, R + Math.sin(a) * 40, 3, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Brass balance scales: static base and post here; the beam and pans are instanced and tilt. */
class Scales {
  readonly beams: THREE.InstancedMesh;
  readonly pans: THREE.InstancedMesh;
  private readonly sites: { m: THREE.Matrix4; s: number }[] = [];
  readonly tilt: number[] = [];
  readonly vel: number[] = [];
  private readonly tmp = new THREE.Matrix4();
  constructor(max: number, brass: THREE.Material, parent: THREE.Object3D) {
    const beam = new GeometryBucket();
    beam.box(brass, 0.36, 0.014, 0.014, 0.004, { x: 0, y: 0, z: 0 });
    beam.add(brass, new THREE.SphereGeometry(0.016, 10, 8));
    beam.add(brass, new THREE.ConeGeometry(0.014, 0.06, 8), new THREE.Matrix4().makeTranslation(0, 0.04, 0));
    for (const sx of [-1, 1]) beam.add(brass, new THREE.SphereGeometry(0.009, 8, 6), new THREE.Matrix4().makeTranslation(sx * 0.18, 0, 0));
    const pan = new GeometryBucket();
    pan.add(brass, lathe([[0, -0.17], [0.06, -0.165], [0.075, -0.15], [0.078, -0.145], [0, -0.155]], 20));
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2, p = V3(Math.cos(a) * 0.072, -0.148, Math.sin(a) * 0.072);
      const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), p.clone().normalize().negate());
      pan.add(brass, new THREE.CylinderGeometry(0.0018, 0.0018, p.length(), 4), new THREE.Matrix4().compose(p.clone().multiplyScalar(0.5), q, V3(1, 1, 1)));
    }
    const bg = (beam.build().children[0] as THREE.Mesh).geometry, pg = (pan.build().children[0] as THREE.Mesh).geometry;
    this.beams = new THREE.InstancedMesh(bg, brass, max);
    this.pans = new THREE.InstancedMesh(pg, brass, max * 2);
    for (const im of [this.beams, this.pans]) { im.count = 0; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.castShadow = false; im.receiveShadow = true; parent.add(im); }
  }
  /** Add a scale at a pose (base on the surface); returns its index. Static parts go in `b`. */
  add(b: GeometryBucket, brass: THREE.Material, wood: THREE.Material, pos: THREE.Vector3, rotY: number, s = 1): number {
    const m = TR(pos.x, pos.y, pos.z, 0, rotY, 0, s);
    b.add(wood, new THREE.BoxGeometry(0.3, 0.03, 0.14), m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.015, 0)));
    b.add(brass, lathe([[0, 0], [0.05, 0], [0.05, 0.012], [0.02, 0.03], [0.012, 0.3], [0.016, 0.31], [0, 0.32]], 14), m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.03, 0)));
    this.sites.push({ m, s });
    this.tilt.push(0); this.vel.push(0);
    this.beams.count = this.sites.length;
    this.pans.count = this.sites.length * 2;
    return this.sites.length - 1;
  }
  update(dt: number, t: number): void {
    this.sites.forEach((site, i) => {
      // damped pendulum toward a gentle idle sway
      const target = 0.03 * Math.sin(t * 0.7 + i * 1.9);
      this.vel[i] += ((target - this.tilt[i]) * 14 - this.vel[i] * 2.2) * dt;
      this.tilt[i] += this.vel[i] * dt;
      const a = this.tilt[i];
      this.tmp.copy(site.m).multiply(new THREE.Matrix4().makeTranslation(0, 0.36, 0)).multiply(new THREE.Matrix4().makeRotationZ(a));
      this.beams.setMatrixAt(i, this.tmp);
      for (const [k, sx] of [[0, -1], [1, 1]] as const) {
        const hook = V3(sx * 0.18 * Math.cos(a), 0.36 + sx * 0.18 * Math.sin(a), 0);
        this.tmp.copy(site.m).multiply(new THREE.Matrix4().makeTranslation(hook.x, hook.y - 0.008, hook.z));
        this.pans.setMatrixAt(i * 2 + k, this.tmp);
      }
    });
    this.beams.instanceMatrix.needsUpdate = true;
    this.pans.instanceMatrix.needsUpdate = true;
  }
  kick(i: number, v: number): void { this.vel[i] += v; }
}

export interface GringottsInteriorOptions {
  /** The bronze street-door leaves (hinged groups) built by the exterior. */
  leaves: THREE.Object3D[];
}

export function buildGringottsInterior(kit: Kit, rng: SeededRandom, o: GringottsInteriorOptions): ShopInterior {
  const M = kit.mats;
  const group = new THREE.Group();
  group.name = 'gringotts-interior';
  group.userData.keep = true;
  const vest = new THREE.Group(); vest.name = 'gi-vestibule'; group.add(vest);
  const hall = new THREE.Group(); hall.name = 'gi-hall'; group.add(hall);
  const cave = new THREE.Group(); cave.name = 'gi-cave'; group.add(cave);
  const interactables: Interactable[] = [];
  const lights: LocalLight[] = [];
  const blockers: Rect[] = [];
  const circles: Circle[] = [];
  const tickers: ((dt: number, t: number) => void)[] = [];
  let now = 0;
  const toWorld = (p: THREE.Vector3) => p.clone().applyMatrix4(group.matrixWorld);
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  const proxy = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Matrix4) => { const x = new THREE.Mesh(geo, proxyMat); x.applyMatrix4(m); parent.add(x); return x; };
  let hallOn = 0, caveOn = 0, vestOn = 0;

  // ---- Materials ------------------------------------------------------------------
  const warm = (base: THREE.MeshStandardMaterial, key: string, glow: number, k: number) => M.memo(`gi-${key}`, () => {
    const m = base.clone();
    m.emissive = new THREE.Color(glow);
    m.emissiveIntensity = k;
    if (m.map) m.emissiveMap = m.map;
    m.name = `gi-${key}`;
    return m;
  }) as THREE.MeshStandardMaterial;
  const marbleLib = carraraMarble(kit);
  const marble = warm(marbleLib, 'marble', 0xffe0b0, 0.1);         // columns, trims, props
  const shell = warm(marbleLib, 'shell', 0xffd9a8, 0.12);          // walls & ceiling (these alone cast shadows)
  const jade = warm(M.memo('gi-jade-base', () => { const m = marbleLib.clone(); m.color.set(0x2f8062); return m; }) as THREE.MeshStandardMaterial, 'jade', 0x2a7a58, 0.12);
  const gilt = M.memo('gi-gilt', () => new THREE.MeshStandardMaterial({ name: 'gi-gilt', color: 0xe8b84e, metalness: 1, roughness: 0.26, emissive: 0x7a5414, emissiveIntensity: 0.45 })) as THREE.MeshStandardMaterial;
  const gold = M.memo('gi-gold', () => new THREE.MeshStandardMaterial({ name: 'gi-gold', color: 0xffc840, metalness: 1, roughness: 0.2, emissive: 0x8a5a00, emissiveIntensity: 0.7 })) as THREE.MeshStandardMaterial;
  const brass = warm(M.get('brass'), 'brass', 0x6a4a18, 0.25);
  const wood = warm(M.tinted('oak', 0x9a5434, 'mahogany'), 'wood', 0x3a1408, 0.12);
  const velvet = warm(M.tinted('velvet', 0xc02838, 'crimson'), 'velvet', 0x5a0a12, 0.2);
  const leather = warm(M.get('leather'), 'leather', 0x301008, 0.15);
  const ink = M.memo('gi-ink', () => new THREE.MeshStandardMaterial({ name: 'gi-ink', color: 0x101018, roughness: 0.15, metalness: 0.2 }));
  const iron = M.get('iron');
  const steel = warm(M.tinted('iron', 0xb8bcc6, 'steel'), 'steel', 0x202428, 0.15);
  const flame = M.glow(0xffc36a, 2.4);
  const globe = M.glow(0xffdcaa, 1.8);
  const amber = M.memo('gi-amber', () => new THREE.MeshStandardMaterial({ name: 'gi-amber', color: 0x2a1404, emissive: 0xffb35a, emissiveIntensity: 1.05, roughness: 0.3 }));
  const shade = M.glow(0x40e08e, 0.9);
  const crystal = M.memo('gi-crystal', () => new THREE.MeshStandardMaterial({ name: 'gi-crystal', color: 0xfff6e8, roughness: 0.04, metalness: 0.1, emissive: 0xffe6c0, emissiveIntensity: 0.5, envMapIntensity: 2 }));
  const floorMaps = hallFloor();
  const floorMat = new THREE.MeshStandardMaterial({ name: 'gi-floor', map: floorMaps.map, roughnessMap: floorMaps.orm, metalnessMap: floorMaps.orm, roughness: 1, metalness: 1, envMapIntensity: 1.6, emissive: 0xffe2b8, emissiveIntensity: 0.06 });
  floorMat.emissiveMap = floorMaps.map;
  const runnerMaps = aisleRunner();
  const runnerMat = new THREE.MeshStandardMaterial({ name: 'gi-runner', map: runnerMaps.map, roughnessMap: runnerMaps.orm, metalnessMap: runnerMaps.orm, roughness: 1, metalness: 1, envMapIntensity: 1.4, emissive: 0xffc8a0, emissiveIntensity: 0.06 });
  runnerMat.emissiveMap = runnerMaps.map;
  const ledgerMats = [0, 1, 2].map((i) => M.memo(`gi-ledger-${i}`, () => { const t = ledgerTexture(`ledger-${i}`); return new THREE.MeshStandardMaterial({ name: 'gi-ledger', map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.16, roughness: 0.85 }); }));
  const bannerMat = M.memo('gi-banner', () => { const t = bannerTexture(); return new THREE.MeshStandardMaterial({ name: 'gi-banner', map: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9, emissive: 0x5a0a10, emissiveIntensity: 0.35 }); });
  const rock = (() => {
    const r = rockMaps();
    return new THREE.MeshStandardMaterial({ name: 'gi-rock', map: r.map, normalMap: r.normalMap, normalScale: new THREE.Vector2(1.4, 1.4), roughness: 0.92, emissive: 0x3a2412, emissiveIntensity: 0.32, emissiveMap: r.map });
  })();
  const goblinMat = goblinMaterial();

  // ---- Instanced kinds --------------------------------------------------------------
  const inst = new LocalInstances();
  inst.define('baluster', lathe([[0, 0], [0.065, 0], [0.065, 0.05], [0.042, 0.08], [0.036, 0.13], [0.062, 0.25], [0.066, 0.33], [0.04, 0.45], [0.03, 0.5], [0.045, 0.53], [0.06, 0.56], [0.06, 0.6], [0, 0.6]], 10), marble);
  inst.define('acanthus', acanthusGeometry(0.26, 0.42), gilt);
  inst.define('rosette', lathe([[0, 0.07], [0.05, 0.065], [0.1, 0.05], [0.16, 0.035], [0.2, 0.015], [0.21, 0], [0, 0]], 16), gilt);
  inst.define('dentil', new THREE.BoxGeometry(0.08, 0.11, 0.1), marble);
  inst.define('corbel', (() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0); s.lineTo(0, 0.55); s.lineTo(0.42, 0.55); s.quadraticCurveTo(0.42, 0.32, 0.2, 0.25); s.quadraticCurveTo(0.06, 0.2, 0.06, 0); s.lineTo(0, 0);
    return new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 }).translate(0, 0, -0.11);
  })(), marble);
  inst.define('coin', new THREE.CylinderGeometry(0.5, 0.5, 1, 18), gold);
  inst.define('gem', new THREE.OctahedronGeometry(0.5, 0), M.displayFrom('gi-gem', M.memo('gi-gem-base', () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0.3, envMapIntensity: 3 })), 1.1));
  inst.define('crystal', new THREE.OctahedronGeometry(0.5, 0).scale(0.5, 1, 0.5), crystal);
  inst.define('bead', new THREE.IcosahedronGeometry(0.5, 0), crystal);
  inst.define('candle', new THREE.CylinderGeometry(0.5, 0.5, 1, 8), M.memo('gi-wax', () => new THREE.MeshStandardMaterial({ name: 'gi-wax', color: 0xfff4e0, roughness: 0.5, emissive: 0xffd8a0, emissiveIntensity: 0.4 })));
  inst.define('flame', lathe([[0, 0], [0.4, 0.25], [0.45, 0.5], [0.3, 0.8], [0, 1.2]], 8), flame);
  inst.define('globe', new THREE.SphereGeometry(0.5, 14, 10), globe);
  inst.define('book', new THREE.BoxGeometry(1, 1, 1), M.display('leather', 0.25));
  inst.define('inkpot', lathe([[0, 0], [0.5, 0], [0.55, 0.15], [0.5, 0.7], [0.25, 0.85], [0.28, 1], [0, 1]], 12), ink);
  inst.define('quill', (() => { const g = new THREE.SphereGeometry(0.5, 8, 6).scale(0.12, 1, 0.02); return g; })(), M.memo('gi-feather', () => new THREE.MeshStandardMaterial({ name: 'gi-feather', color: 0xfbf6ec, roughness: 0.7, side: THREE.DoubleSide, emissive: 0xfff0d8, emissiveIntensity: 0.2 })));
  inst.define('shade', new THREE.CylinderGeometry(0.3, 0.5, 0.5, 16, 1, true).rotateZ(Math.PI / 2), shade);
  inst.define('sleeper', new THREE.BoxGeometry(1, 1, 1), wood);
  inst.define('lamp-glow', new THREE.SphereGeometry(0.5, 10, 8), M.glow(0xffb050, 2.6));

  // Shell bucket (walls/ceiling: cast shadows), detail bucket (everything else).
  const sb = new GeometryBucket();
  const db = new GeometryBucket();
  const vb = new GeometryBucket(); // vestibule
  const cb = new GeometryBucket(); // cave
  const WS = 2.0;                  // marble world size inside

  // ---- Floors -------------------------------------------------------------------------
  const floorPlane = (b: GeometryBucket, mat: THREE.Material, x0: number, x1: number, z0: number, z1: number, tile: number, y = FY) => {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) + (x0 + x1) / 2) / tile, -(p.getZ(i) + (z0 + z1) / 2) / tile);
    b.add(mat, g, new THREE.Matrix4().makeTranslation((x0 + x1) / 2, y, (z0 + z1) / 2));
  };
  // Floor tiles are 2 m bays aligned to x = 0 (bay centred on the aisle) and the column grid.
  floorPlane(sb, floorMat, -HX, HX, HZ1, HZ0 + 0.02, 2.0);
  floorPlane(vb, floorMat, -VX, VX, VZ1 - 0.5, VZ0 + 0.02, 2.0);
  // crimson aisle runner from the silver doors to the dais
  {
    const g = new THREE.PlaneGeometry(2.0, (HZ0 - 0.3) - (DESK_Z + 0.6)).rotateX(-Math.PI / 2);
    const uv = g.getAttribute('uv') as THREE.BufferAttribute, p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 2 + 0.5, -p.getZ(i) / 2);
    db.add(runnerMat, g, new THREE.Matrix4().makeTranslation(0, FY + 0.004, ((HZ0 - 0.3) + (DESK_Z + 0.6)) / 2));
  }
  // gilt edging strips along the runner
  for (const sx of [-1, 1]) db.box(gilt, 0.05, 0.008, (HZ0 - 0.3) - (DESK_Z + 0.6), 0.002, { x: sx * 1.02, y: FY + 0.004, z: ((HZ0 - 0.3) + (DESK_Z + 0.6)) / 2 });

  // ---- Vestibule shell ---------------------------------------------------------------
  {
    const len = VZ0 - VZ1;
    for (const sx of [-1, 1]) {
      // side walls: jade dado, cream field, pilasters, cornice
      vb.box(shell, 0.3, VCEIL - FY, len, 0.01, { x: sx * (VX + 0.15), y: (FY + VCEIL) / 2, z: (VZ0 + VZ1) / 2 }, undefined, WS);
      vb.box(jade, 0.06, 1.1, len, 0.01, { x: sx * (VX - 0.03), y: FY + 0.55, z: (VZ0 + VZ1) / 2 }, undefined, WS);
      vb.box(gilt, 0.05, 0.05, len, 0.01, { x: sx * (VX - 0.05), y: FY + 1.12, z: (VZ0 + VZ1) / 2 });
      for (const z of [VZ0 - 0.25, VZ1 + 0.25]) {
        vb.box(jade, 0.14, VCEIL - FY - 0.6, 0.42, 0.02, { x: sx * (VX - 0.07), y: (FY + VCEIL - 0.6) / 2, z }, undefined, WS);
        vb.box(gilt, 0.18, 0.12, 0.5, 0.02, { x: sx * (VX - 0.08), y: VCEIL - 0.66, z });
      }
      const m = new THREE.Matrix4().makeRotationY(sx > 0 ? Math.PI / 2 : -Math.PI / 2).setPosition(sx * VX, VCEIL - 0.27, sx > 0 ? VZ1 : VZ0);
      vb.add(marble, extrudeProfile(PROFILES.cornice(0.24), len, WS), m.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI)));
    }
    // ceiling with coffers
    vb.box(shell, VX * 2 + 0.6, 0.3, len + 0.4, 0.01, { x: 0, y: VCEIL + 0.15, z: (VZ0 + VZ1) / 2 }, undefined, WS);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      const x = -VX + (VX * 2) * (i + 0.5) / 3, z = VZ0 - len * (j + 0.5) / 2;
      vb.box(jade, 1.5, 0.06, 1.25, 0.02, { x, y: VCEIL - 0.03, z }, undefined, WS);
      vb.box(marble, 1.2, 0.06, 0.95, 0.02, { x, y: VCEIL - 0.07, z }, undefined, WS);
      inst.put('rosette', x, VCEIL - 0.1, z, { x: 1.2, y: 1, z: 1.2 }, 0xffffff, [Math.PI, 0, 0]);
    }
    // the inner face of the street wall, round the great doorway
    for (const sx of [-1, 1]) vb.box(shell, VX - 1.86, VCEIL - FY, 0.08, 0.01, { x: sx * (1.86 + (VX - 1.86) / 2), y: (FY + VCEIL) / 2, z: VZ0 - 0.04 }, undefined, WS);
    vb.box(shell, 3.72, VCEIL - FY - 6.4, 0.08, 0.01, { x: 0, y: (FY + 6.4 + VCEIL) / 2, z: VZ0 - 0.04 }, undefined, WS);
    // the silver-door wall (vestibule face) and its doorway surround
    for (const sx of [-1, 1]) vb.box(shell, VX - IDW, VCEIL - FY, 0.44, 0.01, { x: sx * (IDW + (VX - IDW) / 2), y: (FY + VCEIL) / 2, z: -IW + 0.28 }, undefined, WS);
    vb.box(shell, IDW * 2, VCEIL - FY - IDH, 0.44, 0.01, { x: 0, y: (FY + IDH + VCEIL) / 2, z: -IW + 0.28 }, undefined, WS);
    for (const sx of [-1, 1]) {
      vb.box(jade, 0.32, IDH + 0.1, 0.16, 0.03, { x: sx * (IDW + 0.16), y: FY + (IDH + 0.1) / 2, z: VZ1 + 0.06 }, undefined, WS);
      vb.box(gilt, 0.36, 0.12, 0.2, 0.02, { x: sx * (IDW + 0.16), y: FY + 0.06, z: VZ1 + 0.06 });
    }
    vb.add(marble, extrudeProfile(PROFILES.cornice(0.22), IDW * 2 + 0.9, WS), new THREE.Matrix4().makeTranslation(-IDW - 0.45, FY + IDH + 0.1, VZ1 + 0.14));
    vb.box(jade, IDW * 2 + 0.64, 0.4, 0.14, 0.02, { x: 0, y: FY + IDH + 0.3 - 0.2, z: VZ1 + 0.05 }, undefined, WS);
    // inner threshold plate
    vb.box(steel, IDW * 2, 0.03, 0.56, 0.01, { x: 0, y: FY + 0.015, z: -IW + 0.25 });

    // Engraved plaques (original verse) on the side walls, framed in jade and gilt.
    const verse = plaqueTexture('WELCOME, GOOD CUSTOMER', [
      'Our scales are true, our ledgers neat,',
      'our quills are sharp, our counters bright;',
      'your gold sleeps sound a mile below',
      'the cobbles, snug and out of sight.',
      'But mind: each coin recalls its owner,',
      'and every lock has long remembering.',
      'So bank with us in honest cheer,',
      'and leave with all you came to bring.',
    ]);
    const hours = plaqueTexture('NOTICE TO CUSTOMERS', [
      'Doors open at the first bell',
      'and close when the last lamp is lit.',
      'Coin is weighed, never guessed.',
      'Kindly keep your wand',
      'in your pocket, your voice low,',
      'and your hands on your own purse.',
      'Carts depart on the hour.',
      'Ask at the High Desk.',
    ]);
    const plaqueMat = (t: THREE.Texture, key: string) => M.memo(`gi-plaque-${key}`, () => new THREE.MeshStandardMaterial({ name: 'gi-plaque', map: t, metalness: 0.85, roughness: 0.28, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.12 }));
    for (const [sx, t, key] of [[-1, verse, 'verse'], [1, hours, 'hours']] as const) {
      const x = sx * (VX - 0.06);
      vb.box(jade, 0.06, 2.3, 1.9, 0.03, { x, y: FY + 2.45, z: (VZ0 + VZ1) / 2 }, undefined, WS);
      vb.box(gilt, 0.04, 2.16, 1.76, 0.02, { x: x - sx * 0.04, y: FY + 2.45, z: (VZ0 + VZ1) / 2 });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.0), plaqueMat(t, key));
      p.position.set(x - sx * 0.065, FY + 2.45, (VZ0 + VZ1) / 2);
      p.rotation.y = -sx * Math.PI / 2;
      vest.add(p);
      for (const dz of [-0.75, 0.75]) for (const dy of [-0.95, 0.95]) vb.add(gilt, new THREE.SphereGeometry(0.035, 10, 8), new THREE.Matrix4().makeTranslation(x - sx * 0.07, FY + 2.45 + dy, (VZ0 + VZ1) / 2 + dz));
      // a sconce either side of the plaque
      for (const dz of [-1.15, 1.15]) {
        const z = (VZ0 + VZ1) / 2 + dz;
        vb.add(brass, lathe([[0, 0], [0.09, 0], [0.09, 0.02], [0.03, 0.04], [0, 0.04]], 12).rotateZ(-sx * Math.PI / 2), new THREE.Matrix4().makeTranslation(sx * (VX - 0.02), FY + 3.0, z));
        vb.add(brass, new THREE.CylinderGeometry(0.015, 0.015, 0.3, 6).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(sx * (VX - 0.17), FY + 3.0, z));
        vb.add(brass, lathe([[0, 0], [0.05, 0.02], [0.06, 0.06], [0, 0.06]], 12), new THREE.Matrix4().makeTranslation(sx * (VX - 0.32), FY + 3.0, z));
        inst.put('globe', sx * (VX - 0.32), FY + 3.17, z, { x: 0.2, y: 0.24, z: 0.2 });
      }
    }
    lights.push({ position: V3(0, FY + 5.2, (VZ0 + VZ1) / 2), color: C(0xffd29a), distance: 8, decay: 1.0, intensity: () => 3.6 * vestOn });
    // blockers: the bronze leaves when open lie along the reveal
    blockers.push({ x0: -VX, x1: -1.3, z0: VZ1 + 0.4, z1: VZ0 }, { x0: 1.3, x1: VX, z0: VZ1 + 0.4, z1: VZ0 });
  }

  // ---- Silver inner doors (auto-opening) --------------------------------------------
  const silverLeaves: THREE.Group[] = [];
  {
    const relief = reliefMaterial(kit, 'silver', IDH / IDW);
    for (const sx of [-1, 1]) {
      const leaf = new THREE.Group();
      leaf.name = `gi-silver-leaf-${sx}`;
      leaf.position.set(sx * IDW, FY, -IW + 0.25);
      const lw = IDW - 0.02, lb = new GeometryBucket();
      lb.box(steel, lw, IDH - 0.04, 0.1, 0.012, { x: -sx * lw / 2, y: (IDH - 0.04) / 2, z: 0 });
      for (const face of [1, -1]) {
        const f = new THREE.PlaneGeometry(lw - 0.04, IDH - 0.08);
        if (sx * face > 0) { const uv = f.getAttribute('uv') as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); }
        lb.add(relief, f, TR(-sx * lw / 2, (IDH - 0.04) / 2, face * 0.052, 0, face > 0 ? 0 : Math.PI, 0));
      }
      for (const face of [1, -1]) {
        lb.add(steel, new THREE.TorusGeometry(0.11, 0.018, 8, 20), new THREE.Matrix4().makeTranslation(-sx * (lw - 0.25), IDH * 0.46, face * 0.08));
        lb.add(steel, new THREE.SphereGeometry(0.05, 12, 8), new THREE.Matrix4().makeTranslation(-sx * (lw - 0.25), IDH * 0.46 + 0.12, face * 0.07));
      }
      leaf.add(lb.build('silver-leaf'));
      leaf.userData.keep = true;
      group.add(leaf);
      silverLeaves.push(leaf);
    }
    blockers.push({ x0: -1.6, x1: -1.15, z0: -IW - 1.5, z1: -IW }, { x0: 1.15, x1: 1.6, z0: -IW - 1.5, z1: -IW });
  }

  // ---- Hall shell -----------------------------------------------------------------------
  const len = HZ0 - HZ1, zc = (HZ0 + HZ1) / 2;
  for (const sx of [-1, 1]) {
    const x = sx * HX;
    sb.box(shell, 0.3, CEIL - FY + 0.1, len + 0.6, 0.01, { x: x + sx * 0.15, y: (FY + CEIL) / 2, z: zc }, undefined, WS);
    // jade pilasters on each column line (behind the counters, and above the gallery)
    for (const z of [...COLZ, HZ0 - 0.3, HZ1 + 0.3]) {
      db.box(jade, 0.14, GAL_Y - FY, 0.56, 0.02, { x: x - sx * 0.07, y: (FY + GAL_Y) / 2, z }, undefined, WS);
      db.box(jade, 0.12, CEIL - 0.9 - GAL_Y - 0.3, 0.5, 0.02, { x: x - sx * 0.06, y: (GAL_Y + 0.3 + CEIL - 0.9) / 2, z }, undefined, WS);
      db.box(gilt, 0.18, 0.14, 0.62, 0.02, { x: x - sx * 0.08, y: CEIL - 0.96, z });
    }
    // gallery: slab, fascia, balustrade, corbels
    db.box(marble, HX - GAL_X + 0.1, 0.3, len, 0.03, { x: sx * (GAL_X + HX) / 2, y: GAL_Y + 0.15, z: zc }, undefined, WS);
    db.box(jade, 0.08, 0.22, len, 0.02, { x: sx * (GAL_X - 0.02), y: GAL_Y + 0.14, z: zc }, undefined, WS);
    db.box(gilt, 0.05, 0.04, len, 0.01, { x: sx * (GAL_X - 0.07), y: GAL_Y + 0.02, z: zc });
    db.box(gilt, 0.05, 0.04, len, 0.01, { x: sx * (GAL_X - 0.07), y: GAL_Y + 0.27, z: zc });
    db.box(marble, 0.22, 0.12, len, 0.02, { x: sx * (GAL_X + 0.08), y: GAL_Y + 0.36, z: zc }, undefined, WS);
    db.box(marble, 0.24, 0.1, len, 0.02, { x: sx * (GAL_X + 0.08), y: GAL_Y + 1.02, z: zc }, undefined, WS);
    db.box(gilt, 0.05, 0.03, len, 0.01, { x: sx * (GAL_X - 0.04), y: GAL_Y + 1.07, z: zc });
    for (let z = HZ0 - 0.25; z > HZ1 + 0.2; z -= 0.2) inst.put('baluster', sx * (GAL_X + 0.08), GAL_Y + 0.42, z);
    for (const z of COLZ) {
      db.box(marble, 0.3, 0.76, 0.3, 0.03, { x: sx * (GAL_X + 0.08), y: GAL_Y + 0.72, z }, undefined, WS);
      inst.put('corbel', x, GAL_Y - 0.55, z, { x: 1, y: 1, z: 1 }, 0xffffff, [0, sx > 0 ? Math.PI : 0, 0]);
      inst.put('globe', sx * (GAL_X + 0.08), GAL_Y + 1.22, z, { x: 0.2, y: 0.2, z: 0.2 });
      db.add(brass, lathe([[0, 0], [0.07, 0], [0.04, 0.05], [0.03, 0.09], [0, 0.09]], 10), new THREE.Matrix4().makeTranslation(sx * (GAL_X + 0.08), GAL_Y + 1.07, z));
    }
    // upper wall: glowing arched clerestory panels between the pilasters, with tracery
    for (let i = 0; i < COLZ.length - 1; i++) {
      const z = (COLZ[i] + COLZ[i + 1]) / 2, w = 1.5, h = 2.4, y0 = GAL_Y + 1.15;
      const arch = new THREE.Shape();
      arch.moveTo(-w / 2, 0); arch.lineTo(w / 2, 0); arch.lineTo(w / 2, h - w / 2); arch.absarc(0, h - w / 2, w / 2, 0, Math.PI, false); arch.lineTo(-w / 2, 0);
      const ry = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      db.add(amber, new THREE.ShapeGeometry(arch, 16), TR(x - sx * 0.02, y0, z, 0, ry, 0));
      const frame = new THREE.Shape();
      frame.moveTo(-w / 2 - 0.16, -0.1); frame.lineTo(w / 2 + 0.16, -0.1); frame.lineTo(w / 2 + 0.16, h - w / 2); frame.absarc(0, h - w / 2, w / 2 + 0.16, 0, Math.PI, false); frame.lineTo(-w / 2 - 0.16, -0.1);
      frame.holes.push(new THREE.Path().moveTo(-w / 2, 0).lineTo(-w / 2, h - w / 2).absarc(0, h - w / 2, w / 2, Math.PI, 0, true).lineTo(w / 2, 0).lineTo(-w / 2, 0));
      db.add(gilt, new THREE.ExtrudeGeometry(frame, { depth: 0.06, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1, curveSegments: 16 }), TR(x - sx * 0.01, y0, z, 0, ry, 0));
      // leaded tracery: mullion, transoms and a roundel
      db.box(brass, 0.04, 0.04, h - 0.1, 0.005, { x: x - sx * 0.04, y: y0 + (h - 0.1) / 2, z });
      for (const yy of [0.7, 1.4]) db.box(brass, 0.04, 0.035, w, 0.005, { x: x - sx * 0.04, y: y0 + yy, z });
      db.add(brass, new THREE.TorusGeometry(0.3, 0.02, 6, 24), TR(x - sx * 0.04, y0 + h - w / 2 + 0.05, z, 0, ry, 0));
      db.box(marble, 0.12, 0.18, w + 0.5, 0.02, { x: x - sx * 0.06, y: y0 - 0.17, z }, undefined, WS); // sill
      // sconces on the lower wall, behind the clerks
      for (const dz of [-0.55, 0.55]) {
        const zz = z + dz;
        db.add(brass, lathe([[0, 0], [0.08, 0], [0.08, 0.02], [0, 0.03]], 12).rotateZ(-sx * Math.PI / 2), new THREE.Matrix4().makeTranslation(x - sx * 0.0, FY + 3.3, zz));
        db.add(brass, new THREE.TorusGeometry(0.12, 0.012, 6, 16, Math.PI).rotateY(Math.PI / 2), new THREE.Matrix4().makeTranslation(x - sx * 0.12, FY + 3.2, zz));
        db.add(brass, lathe([[0, 0], [0.04, 0.0], [0.05, 0.05], [0, 0.05]], 10), new THREE.Matrix4().makeTranslation(x - sx * 0.24, FY + 3.22, zz));
        inst.put('globe', x - sx * 0.24, FY + 3.38, zz, { x: 0.17, y: 0.22, z: 0.17 });
      }
    }
    // banners hanging from the gallery front
    for (let i = 0; i < COLZ.length - 1; i++) {
      const z = (COLZ[i] + COLZ[i + 1]) / 2;
      const g = new THREE.PlaneGeometry(0.9, 2.25);
      db.add(bannerMat, g, TR(sx * (GAL_X - 0.08), GAL_Y - 1.1, z, 0, sx > 0 ? -Math.PI / 2 : Math.PI / 2, 0));
      db.add(brass, new THREE.CylinderGeometry(0.02, 0.02, 1.05, 8).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(sx * (GAL_X - 0.08), GAL_Y + 0.02, z));
      for (const dz of [-0.53, 0.53]) db.add(gilt, new THREE.SphereGeometry(0.035, 8, 6), new THREE.Matrix4().makeTranslation(sx * (GAL_X - 0.08), GAL_Y + 0.02, z + dz));
    }
    // cornice + dentils under the ceiling
    const cm = new THREE.Matrix4().makeRotationY(sx > 0 ? Math.PI / 2 : -Math.PI / 2).setPosition(x, CEIL - 0.36, sx > 0 ? HZ1 : HZ0);
    db.add(marble, extrudeProfile(PROFILES.cornice(0.36), len, WS).scale(1, 1.3, 1), cm.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI)));
    for (let z = HZ0 - 0.1; z > HZ1; z -= 0.17) inst.put('dentil', x - sx * 0.05, CEIL - 0.45, z);
    db.box(gilt, 0.04, 0.04, len, 0.01, { x: x - sx * 0.02, y: CEIL - 0.53, z: zc });
  }
  // front wall (hall face of the silver-door wall) and end wall
  {
    for (const sx of [-1, 1]) sb.box(shell, HX - IDW, CEIL - FY, 0.3, 0.01, { x: sx * (IDW + (HX - IDW) / 2), y: (FY + CEIL) / 2, z: HZ0 + 0.15 }, undefined, WS);
    sb.box(shell, IDW * 2, CEIL - FY - IDH, 0.3, 0.01, { x: 0, y: (FY + IDH + CEIL) / 2, z: HZ0 + 0.15 }, undefined, WS);
    for (const sx of [-1, 1]) {
      db.box(jade, 0.36, IDH + 0.2, 0.14, 0.03, { x: sx * (IDW + 0.18), y: FY + (IDH + 0.2) / 2, z: HZ0 - 0.06 }, undefined, WS);
      db.box(jade, 0.5, CEIL - FY - 1.2, 0.12, 0.02, { x: sx * 3.3, y: (FY + CEIL - 1.0) / 2, z: HZ0 - 0.06 }, undefined, WS);
    }
    db.add(marble, extrudeProfile(PROFILES.cornice(0.26), IDW * 2 + 1.1, WS), TR(IDW + 0.55, FY + IDH + 0.2, HZ0 - 0.13, 0, Math.PI, 0));
    // dentil band across the front & end walls
    for (const z of [HZ0, HZ1]) {
      const dir = z === HZ0 ? -1 : 1;
      db.add(marble, extrudeProfile(PROFILES.cornice(0.36), HX * 2, WS).scale(1, 1.3, 1), dir < 0 ? TR(HX, CEIL - 0.36, z, 0, Math.PI, 0) : TR(-HX, CEIL - 0.36, z));
      for (let x = -HX + 0.1; x < HX; x += 0.17) inst.put('dentil', x, CEIL - 0.45, z + dir * 0.05);
    }
    // end wall, with the arched doorway to the cart cave
    const endW = new THREE.Shape();
    endW.moveTo(-HX - 0.3, 0); endW.lineTo(HX + 0.3, 0); endW.lineTo(HX + 0.3, CEIL - FY + 0.1); endW.lineTo(-HX - 0.3, CEIL - FY + 0.1); endW.lineTo(-HX - 0.3, 0);
    const dw = 1.0, dh = 3.3;
    endW.holes.push(new THREE.Path().moveTo(DOOR_X - dw, 0).lineTo(DOOR_X + dw, 0).lineTo(DOOR_X + dw, dh - dw).absarc(DOOR_X, dh - dw, dw, 0, Math.PI, false).lineTo(DOOR_X - dw, 0));
    const ew = new THREE.ExtrudeGeometry(endW, { depth: 0.4, bevelEnabled: false, curveSegments: 16 });
    { const uv = ew.getAttribute('uv') as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / WS, uv.getY(i) / WS); }
    sb.add(shell, ew, new THREE.Matrix4().makeTranslation(0, FY, HZ1 - 0.4));
    // arch surround: jade jambs, gilt keystone
    const sur = new THREE.Shape();
    sur.moveTo(-dw - 0.22, 0); sur.lineTo(dw + 0.22, 0); sur.lineTo(dw + 0.22, dh - dw); sur.absarc(0, dh - dw, dw + 0.22, 0, Math.PI, false); sur.lineTo(-dw - 0.22, 0);
    sur.holes.push(new THREE.Path().moveTo(-dw, 0).lineTo(-dw, dh - dw).absarc(0, dh - dw, dw, Math.PI, 0, true).lineTo(dw, 0).lineTo(-dw, 0));
    db.add(jade, new THREE.ExtrudeGeometry(sur, { depth: 0.1, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1, curveSegments: 16 }), new THREE.Matrix4().makeTranslation(DOOR_X, FY, HZ1 + 0.0));
    db.box(gilt, 0.3, 0.42, 0.16, 0.03, { x: DOOR_X, y: FY + dh + 0.12, z: HZ1 + 0.08 });
    db.add(letteringMaterial({ text: 'TO THE VAULTS', aspect: 2.4 / 0.32, ground: '#1f6b52', style: 'gold', border: true, seed: 'gi-vaults' }), new THREE.PlaneGeometry(2.4, 0.32), new THREE.Matrix4().makeTranslation(DOOR_X, FY + dh + 0.55, HZ1 + 0.02));
    // a matching blind arch on the left with the records-room door
    db.add(jade, new THREE.ExtrudeGeometry(sur, { depth: 0.1, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1, curveSegments: 16 }), new THREE.Matrix4().makeTranslation(-DOOR_X, FY, HZ1 + 0.0));
    const leafS = new THREE.Shape();
    leafS.moveTo(-dw, 0); leafS.lineTo(dw, 0); leafS.lineTo(dw, dh - dw); leafS.absarc(0, dh - dw, dw, 0, Math.PI, false); leafS.lineTo(-dw, 0);
    db.add(wood, new THREE.ExtrudeGeometry(leafS, { depth: 0.06, bevelEnabled: false, curveSegments: 16 }), new THREE.Matrix4().makeTranslation(-DOOR_X, FY, HZ1 - 0.02));
    for (const sx of [-1, 1]) for (const yy of [0.7, 1.9]) db.box(wood, 0.7, 0.9, 0.04, 0.02, { x: -DOOR_X + sx * 0.45, y: FY + yy, z: HZ1 + 0.06 });
    db.add(brass, new THREE.TorusGeometry(0.07, 0.012, 6, 14), new THREE.Matrix4().makeTranslation(-DOOR_X + 0.6, FY + 1.3, HZ1 + 0.1));
    db.box(gilt, 0.3, 0.42, 0.16, 0.03, { x: -DOOR_X, y: FY + dh + 0.12, z: HZ1 + 0.08 });
    db.add(letteringMaterial({ text: 'RECORDS', aspect: 2.4 / 0.32, ground: '#1f6b52', style: 'gold', border: true, seed: 'gi-records' }), new THREE.PlaneGeometry(2.4, 0.32), new THREE.Matrix4().makeTranslation(-DOOR_X, FY + dh + 0.55, HZ1 + 0.02));
    // a towering aedicule behind the high desk: jade pilasters, entablature, gilt roundel
    for (const sx of [-1, 1]) {
      db.box(jade, 0.5, 7.0, 0.28, 0.03, { x: sx * 2.3, y: FY + 3.5, z: HZ1 + 0.14 }, undefined, WS);
      db.add(gilt, lathe([[0, 0], [0.32, 0], [0.32, 0.06], [0.26, 0.12], [0.3, 0.2], [0, 0.2]], 20), new THREE.Matrix4().makeTranslation(sx * 2.3, FY + 7.0, HZ1 + 0.22));
    }
    db.box(marble, 5.3, 0.5, 0.4, 0.03, { x: 0, y: FY + 7.45, z: HZ1 + 0.2 }, undefined, WS);
    db.add(letteringMaterial({ text: 'GRINGOTTS', aspect: 4.6 / 0.42, ground: '#e6dfcf', style: 'gold', marble: true, border: false, tracking: 0.16, seed: 'gi-end-frieze', resolution: 2048 }), new THREE.PlaneGeometry(4.6, 0.42), new THREE.Matrix4().makeTranslation(0, FY + 7.45, HZ1 + 0.405));
    const ped = new THREE.Shape([new THREE.Vector2(-2.75, 0), new THREE.Vector2(2.75, 0), new THREE.Vector2(0, 1.1)]);
    db.add(marble, new THREE.ExtrudeGeometry(ped, { depth: 0.3, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 }), new THREE.Matrix4().makeTranslation(0, FY + 7.72, HZ1 + 0.05));
    db.add(letteringMaterial({ text: 'G', aspect: 1, ground: '#1f6b52', style: 'gold', border: true, seed: 'gi-g' }), new THREE.CircleGeometry(0.62, 40), new THREE.Matrix4().makeTranslation(0, FY + 5.4, HZ1 + 0.3));
    db.add(gilt, new THREE.TorusGeometry(0.66, 0.06, 10, 48), new THREE.Matrix4().makeTranslation(0, FY + 5.4, HZ1 + 0.3));
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, r0 = 0.8, r1 = i % 2 ? 1.25 : 1.55;
      const mid = V3(Math.cos(a) * (r0 + r1) / 2, FY + 5.4 + Math.sin(a) * (r0 + r1) / 2, HZ1 + 0.29);
      db.add(gilt, new THREE.BoxGeometry(r1 - r0, 0.05, 0.03), TR(mid.x, mid.y, mid.z, 0, 0, a));
    }
  }
  // ceiling: slab, beams on the column grid, coffers with rosettes, chandelier medallions
  {
    sb.box(shell, HX * 2 + 0.6, 0.3, len + 0.6, 0.01, { x: 0, y: CEIL + 0.15, z: zc }, undefined, WS);
    for (const x of [-COLX, COLX]) {
      db.box(marble, 0.7, 0.75, len, 0.03, { x, y: CEIL - 0.375, z: zc }, undefined, WS);
      db.box(gilt, 0.74, 0.05, len, 0.01, { x, y: CEIL - 0.77, z: zc });
      db.box(gilt, 0.05, 0.05, len, 0.01, { x: x - 0.37, y: CEIL - 0.6, z: zc });
      db.box(gilt, 0.05, 0.05, len, 0.01, { x: x + 0.37, y: CEIL - 0.6, z: zc });
    }
    const zs = [HZ0, ...COLZ, HZ1 + 1.6, HZ1];
    for (const z of [...COLZ, HZ1 + 1.6]) {
      db.box(marble, HX * 2, 0.5, 0.5, 0.03, { x: 0, y: CEIL - 0.25, z }, undefined, WS);
      db.box(gilt, HX * 2, 0.04, 0.54, 0.01, { x: 0, y: CEIL - 0.52, z });
    }
    // coffers between the beams
    for (let k = 0; k < zs.length - 1; k++) {
      const z0 = zs[k], z1 = zs[k + 1], zm = (z0 + z1) / 2, dz = Math.abs(z0 - z1) - 0.55;
      if (dz < 0.6) continue;
      // centre bay: a big jade medallion (chandelier rose) or coffers
      const centreW = COLX * 2 - 0.75;
      db.box(jade, centreW - 0.2, 0.08, dz - 0.2, 0.02, { x: 0, y: CEIL - 0.04, z: zm }, undefined, WS);
      db.box(marble, centreW - 0.7, 0.1, dz - 0.7, 0.02, { x: 0, y: CEIL - 0.09, z: zm }, undefined, WS);
      db.box(gilt, centreW - 0.62, 0.03, dz - 0.62, 0.01, { x: 0, y: CEIL - 0.1, z: zm });
      if (CHAND_Z.some((c) => Math.abs(c - zm) < 0.9)) {
        db.add(gilt, lathe([[0, 0.12], [0.3, 0.12], [0.6, 0.1], [0.85, 0.05], [0.95, 0.0], [0, 0]], 32), new THREE.Matrix4().makeTranslation(0, CEIL - 0.26, zm));
        for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; inst.put('acanthus', Math.cos(a) * 0.9, CEIL - 0.16, zm + Math.sin(a) * 0.9, { x: 0.8, y: 0.8, z: 0.8 }, 0xffffff, [-Math.PI / 2, 0, -a + Math.PI / 2]); }
      } else {
        inst.put('rosette', 0, CEIL - 0.12, zm, { x: 2.2, y: 1.6, z: 2.2 }, 0xffffff, [Math.PI, 0, 0]);
      }
      // side bays: 2 × n small coffers
      for (const sx of [-1, 1]) {
        const xw = HX - COLX - 0.35 - 0.1, xm = sx * (COLX + 0.35 + xw / 2 + 0.05);
        db.box(jade, xw - 0.2, 0.08, dz - 0.2, 0.02, { x: xm, y: CEIL - 0.04, z: zm }, undefined, WS);
        db.box(marble, xw - 0.55, 0.1, dz - 0.55, 0.02, { x: xm, y: CEIL - 0.09, z: zm }, undefined, WS);
        inst.put('rosette', xm, CEIL - 0.12, zm, { x: 1.3, y: 1.2, z: 1.3 }, 0xffffff, [Math.PI, 0, 0]);
      }
    }
  }

  // ---- Columns ---------------------------------------------------------------------------
  {
    const R = 0.36, base = 0.9, capH = 0.95;
    const shaftH = CEIL - 0.77 - FY - base - 0.34 - capH;
    const shaft = flutedShaft(R, shaftH);
    const baseG = lathe([[0, 0], [R * 1.4, 0], [R * 1.4, 0.06], [R * 1.46, 0.11], [R * 1.36, 0.18], [R * 1.16, 0.22], [R * 1.14, 0.28], [R * 1.22, 0.31], [R * 1.05, 0.34], [0, 0.34]], 32);
    const bell = lathe([[0, 0], [R * 0.88, 0], [R * 0.92, 0.08], [R * 1.0, 0.42], [R * 1.22, 0.78], [R * 1.34, 0.86], [0, 0.86]], 32);
    for (const sx of [-1, 1]) for (const z of COLZ) {
      const x = sx * COLX;
      db.box(jade, 1.0, base, 1.0, 0.04, { x, y: FY + base / 2, z }, undefined, WS);
      db.box(marble, 1.08, 0.1, 1.08, 0.03, { x, y: FY + 0.05, z }, undefined, WS);
      db.box(marble, 1.06, 0.08, 1.06, 0.02, { x, y: FY + base - 0.04, z }, undefined, WS);
      db.box(gilt, 1.02, 0.03, 1.02, 0.01, { x, y: FY + base - 0.1, z });
      db.add(marble, baseG, new THREE.Matrix4().makeTranslation(x, FY + base, z));
      db.add(marble, shaft, new THREE.Matrix4().makeTranslation(x, FY + base + 0.34, z));
      const capY = FY + base + 0.34 + shaftH;
      db.add(gilt, new THREE.TorusGeometry(R * 0.93, 0.03, 8, 32).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(x, capY + 0.02, z));
      db.add(marble, bell, new THREE.Matrix4().makeTranslation(x, capY, z));
      db.box(marble, R * 3.1, 0.13, R * 3.1, 0.03, { x, y: capY + capH - 0.06, z }, undefined, WS);
      for (let row = 0; row < 2; row++) for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 + row * Math.PI / 8, r = R * (0.95 + row * 0.1);
        inst.put('acanthus', x + Math.sin(a) * r, capY + 0.03 + row * 0.27, z + Math.cos(a) * r, { x: 1, y: row ? 1.05 : 0.85, z: 1 }, 0xffffff, [0, a, 0]);
      }
      blockers.push({ x0: x - 0.54, x1: x + 0.54, z0: z - 0.54, z1: z + 0.54 });
    }
  }

  // ---- Clerks' counters ----------------------------------------------------------------
  const scales = new Scales(8, brass, hall);
  const goblinBases: { m: THREE.Matrix4; side: number; head?: boolean; cart?: boolean }[] = [];
  const zA = COLZ[0] - 0.2, zB = COLZ[COLZ.length - 1] + 0.2, cl = zA - zB, czc = (zA + zB) / 2;
  const PLAT = FY + 0.55, LEDGE = FY + 1.18, DESK = FY + 1.57;
  for (const sx of [-1, 1]) {
    const X = (v: number) => sx * v;
    // raised platform behind the counter
    db.box(jade, 2.05, 0.55, cl + 0.4, 0.03, { x: X(5.0), y: FY + 0.275, z: czc }, undefined, WS);
    db.box(gilt, 0.04, 0.04, cl + 0.4, 0.01, { x: X(3.97), y: PLAT - 0.02, z: czc });
    // customer counter: jade plinth, mahogany panelled front, marble ledge
    db.box(jade, 0.66, 0.26, cl, 0.02, { x: X(4.28), y: FY + 0.13, z: czc }, undefined, WS);
    db.box(wood, 0.6, LEDGE - FY - 0.26, cl, 0.02, { x: X(4.28), y: (FY + 0.26 + LEDGE) / 2, z: czc });
    db.box(marble, 0.78, 0.07, cl + 0.12, 0.02, { x: X(4.25), y: LEDGE + 0.035, z: czc }, undefined, WS);
    db.box(gilt, 0.03, 0.03, cl + 0.12, 0.01, { x: X(3.865), y: LEDGE + 0.01, z: czc });
    for (let z = zA - 0.4; z > zB + 0.3; z -= 0.8) {
      db.box(wood, 0.04, 0.52, 0.6, 0.02, { x: X(3.97), y: FY + 0.26 + (LEDGE - FY - 0.26) / 2, z });
      db.box(gilt, 0.02, 0.4, 0.48, 0.008, { x: X(3.955), y: FY + 0.26 + (LEDGE - FY - 0.26) / 2, z });
      db.box(wood, 0.03, 0.34, 0.42, 0.015, { x: X(3.945), y: FY + 0.26 + (LEDGE - FY - 0.26) / 2, z });
    }
    // the clerks' high desk: upstand, slanted top, brass gallery rail
    db.box(wood, 0.05, DESK - LEDGE, cl, 0.01, { x: X(4.5), y: (LEDGE + DESK) / 2, z: czc });
    db.box(wood, 0.52, 0.05, cl, 0.01, { x: X(4.74), y: DESK, z: czc });
    db.box(leather, 0.42, 0.012, cl - 0.2, 0.004, { x: X(4.75), y: DESK + 0.03, z: czc });
    db.add(brass, new THREE.CylinderGeometry(0.012, 0.012, cl, 8).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(X(4.5), DESK + 0.09, czc));
    for (let z = zA - 0.1; z > zB; z -= 0.4) db.add(brass, new THREE.CylinderGeometry(0.008, 0.008, 0.1, 6), new THREE.Matrix4().makeTranslation(X(4.5), DESK + 0.05, z));
    // carved partitions between clerks (on the column lines) with gilt finials
    for (const z of COLZ) {
      db.box(wood, 1.2, 1.5, 0.07, 0.02, { x: X(4.45 + 0.1), y: LEDGE + 0.75, z }, undefined);
      db.box(gilt, 1.0, 1.2, 0.02, 0.01, { x: X(4.55), y: LEDGE + 0.75, z: z + 0.04 });
      db.box(wood, 0.9, 1.05, 0.03, 0.01, { x: X(4.55), y: LEDGE + 0.75, z: z + 0.05 });
      db.box(wood, 1.3, 0.1, 0.12, 0.02, { x: X(4.55), y: LEDGE + 1.54, z });
      db.add(gilt, lathe([[0, 0], [0.06, 0], [0.04, 0.05], [0.07, 0.12], [0.02, 0.22], [0, 0.26]], 12), new THREE.Matrix4().makeTranslation(X(4.0), LEDGE + 1.59, z));
    }
    // end panels
    for (const z of [zA, zB]) db.box(wood, 2.1, LEDGE - FY + 0.4, 0.08, 0.02, { x: X(4.95), y: (FY + LEDGE + 0.4) / 2, z });
    blockers.push({ x0: Math.min(X(3.86), X(6.1)), x1: Math.max(X(3.86), X(6.1)), z0: zB - 0.1, z1: zA + 0.1 });

    BAYS.forEach((bz, bi) => {
      // stool (tall, turned, with a footring)
      const sxp = X(5.22);
      db.add(wood, lathe([[0, 0], [0.2, 0], [0.2, 0.05], [0, 0.06]], 16), new THREE.Matrix4().makeTranslation(sxp, PLAT + 0.74, bz));
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2;
        db.add(wood, new THREE.CylinderGeometry(0.018, 0.024, 0.78, 6), TR(sxp + Math.cos(a) * 0.13, PLAT + 0.37, bz + Math.sin(a) * 0.13, Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12));
      }
      db.add(brass, new THREE.TorusGeometry(0.15, 0.01, 6, 18).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(sxp, PLAT + 0.3, bz));
      goblinBases.push({ m: TR(X(5.2), PLAT + 0.8, bz, 0, sx > 0 ? -Math.PI / 2 : Math.PI / 2, 0), side: sx });
      // open ledger on the desk (in front of the goblin)
      const lm = TR(X(4.76), DESK + 0.05, bz + 0.05, 0, sx > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
      db.add(leather, new THREE.BoxGeometry(0.5, 0.02, 0.34), lm);
      db.add(ledgerMats[(bi + (sx > 0 ? 1 : 0)) % 3], new THREE.PlaneGeometry(0.47, 0.31).rotateX(-Math.PI / 2), lm.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.014, 0)));
      // ink pot & spare quill, closed ledgers stacked at the desk end, coin stacks & gems on the ledge
      inst.put('inkpot', X(4.68), DESK + 0.03, bz - 0.42, { x: 0.05, y: 0.06, z: 0.05 });
      inst.put('quill', X(4.68), DESK + 0.15, bz - 0.42, { x: 1, y: 0.2, z: 1 }, 0xffffff, [0.2, rng.range(0, 3), sx * 0.3]);
      for (let k = 0; k < 4; k++) inst.put('book', X(4.76), DESK + 0.06 + k * 0.055, bz + 0.62, { x: 0.36, y: 0.05, z: 0.26 }, rng.pick([0x7a1a22, 0x1f5a40, 0x2a2a6a, 0x6a4420]), [0, rng.range(-0.15, 0.15), 0]);
      // banker's lamp
      inst.put('shade', X(4.62), DESK + 0.36, bz + 0.38, { x: 0.32, y: 0.22, z: 0.22 }, 0xffffff, [0, Math.PI / 2, 0]);
      db.add(brass, lathe([[0, 0], [0.07, 0], [0.07, 0.015], [0.015, 0.03], [0.012, 0.3], [0, 0.32]], 12), new THREE.Matrix4().makeTranslation(X(4.62), DESK + 0.03, bz + 0.38));
      // the customer ledge: coin stacks, gem dishes, a scale on alternate bays
      const lx = X(4.12);
      const stacks = rng.int(3, 6);
      for (let k = 0; k < stacks; k++) {
        const h = rng.range(0.03, 0.14), cz = bz - 0.6 + k * 0.11 + rng.range(-0.02, 0.02);
        inst.put('coin', lx + rng.range(-0.08, 0.08), LEDGE + 0.07 + h / 2, cz, { x: 0.05, y: h, z: 0.05 }, rng.chance(0.25) ? 0xd0d4dc : rng.chance(0.2) ? 0xc87a4a : 0xffffff);
      }
      for (let k = 0; k < 6; k++) inst.put('coin', lx + rng.range(-0.15, 0.15), LEDGE + 0.072, bz + rng.range(-0.2, 0.25), { x: 0.05, y: 0.004, z: 0.05 }, 0xffffff, [rng.range(-0.05, 0.05), 0, rng.range(-0.05, 0.05)]);
      db.add(brass, lathe([[0, 0], [0.1, 0.0], [0.12, 0.025], [0.11, 0.03], [0, 0.012]], 18), new THREE.Matrix4().makeTranslation(lx, LEDGE + 0.07, bz + 0.55));
      for (let k = 0; k < 9; k++) {
        const col = rng.pick([0xe0103a, 0x10c060, 0x2050ff, 0xa040e0, 0xffc020, 0x40e0e0]);
        const s = rng.range(0.025, 0.04);
        inst.put('gem', lx + rng.range(-0.07, 0.07), LEDGE + 0.1 + rng.range(0, 0.02), bz + 0.55 + rng.range(-0.07, 0.07), { x: s, y: s * 1.2, z: s }, col, [rng.range(0, 3), rng.range(0, 3), 0]);
      }
      if (bi % 2 === (sx > 0 ? 0 : 1)) scales.add(db, brass, wood, V3(lx, LEDGE + 0.07, bz + 0.15), Math.PI / 2);
    });
  }

  // ---- The head clerk's high desk on its dais ------------------------------------------
  const bellPos = V3(0.75, FY + 1.2 + 0.04, DESK_Z + 0.28);
  let headScale = -1;
  {
    const DX = 2.5;
    db.box(jade, DX * 2, 0.5, (DESK_Z + 0.6) - HZ1, 0.03, { x: 0, y: FY + 0.25, z: (HZ1 + DESK_Z + 0.6) / 2 }, undefined, WS);
    db.box(marble, DX * 2 + 0.6, 0.25, 0.42, 0.03, { x: 0, y: FY + 0.125, z: DESK_Z + 0.8 }, undefined, WS);
    db.box(gilt, DX * 2, 0.03, 0.03, 0.01, { x: 0, y: FY + 0.5, z: DESK_Z + 0.6 });
    db.box(gilt, DX * 2 + 0.6, 0.03, 0.03, 0.01, { x: 0, y: FY + 0.25, z: DESK_Z + 1.01 });
    // the desk: a tall mahogany bureau with a jade-and-gilt front, ledge for customers
    const top = FY + 2.3;
    db.box(wood, 3.4, top - FY - 0.5, 0.9, 0.03, { x: 0, y: (FY + 0.5 + top) / 2, z: DESK_Z - 0.45 });
    db.box(marble, 3.6, 0.08, 1.05, 0.02, { x: 0, y: top + 0.04, z: DESK_Z - 0.45 }, undefined, WS);
    db.box(gilt, 3.62, 0.03, 0.03, 0.01, { x: 0, y: top, z: DESK_Z + 0.08 });
    for (let i = 0; i < 4; i++) {
      const x = -1.275 + i * 0.85;
      db.box(jade, 0.7, 1.05, 0.04, 0.02, { x, y: FY + 1.75, z: DESK_Z + 0.02 }, undefined, WS);
      db.box(gilt, 0.6, 0.95, 0.02, 0.01, { x, y: FY + 1.75, z: DESK_Z + 0.04 });
      db.box(jade, 0.52, 0.86, 0.03, 0.01, { x, y: FY + 1.75, z: DESK_Z + 0.055 }, undefined, WS);
    }
    db.box(wood, 3.5, 0.07, 0.5, 0.02, { x: 0, y: FY + 1.2, z: DESK_Z + 0.22 });          // customer ledge
    db.box(gilt, 3.5, 0.02, 0.02, 0.005, { x: 0, y: FY + 1.2, z: DESK_Z + 0.47 });
    for (const sx of [-1, 1]) db.add(wood, new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.45, 0), new THREE.Vector2(0, -0.5)]), { depth: 0.06, bevelEnabled: false }), TR(sx * 1.6 - 0.03, FY + 1.17, DESK_Z, 0, -Math.PI / 2, 0));
    // a tall chair behind it: velvet seat and back, gilt finials
    db.box(wood, 0.7, 0.08, 0.6, 0.02, { x: 0, y: FY + 2.0, z: DESK_Z - 1.25 });
    db.box(velvet, 0.62, 0.07, 0.52, 0.03, { x: 0, y: FY + 2.06, z: DESK_Z - 1.25 });
    db.box(wood, 0.74, 1.4, 0.08, 0.02, { x: 0, y: FY + 2.7, z: DESK_Z - 1.58 });
    db.box(velvet, 0.56, 1.1, 0.04, 0.03, { x: 0, y: FY + 2.68, z: DESK_Z - 1.53 });
    for (const sx of [-1, 1]) {
      db.add(gilt, lathe([[0, 0], [0.05, 0], [0.03, 0.06], [0.06, 0.12], [0, 0.2]], 10), new THREE.Matrix4().makeTranslation(sx * 0.37, FY + 3.4, DESK_Z - 1.58));
      for (const dz of [-0.26, 0.26]) db.add(wood, new THREE.CylinderGeometry(0.03, 0.035, 1.5, 8), new THREE.Matrix4().makeTranslation(sx * 0.3, FY + 1.25, DESK_Z - 1.25 + dz));
    }
    goblinBases.push({ m: TR(0, FY + 2.05, DESK_Z - 1.17, 0, 0, 0, 1.22), side: 0, head: true });
    // on top: a great ledger, ink, a lamp, and the head clerk's own scales
    const lm = TR(0.05, top + 0.09, DESK_Z - 0.6, 0.12, 0, 0, 1.4);
    db.add(leather, new THREE.BoxGeometry(0.5, 0.02, 0.34), lm);
    db.add(ledgerMats[2], new THREE.PlaneGeometry(0.47, 0.31).rotateX(-Math.PI / 2), lm.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.014, 0)));
    inst.put('inkpot', -0.6, top + 0.08, DESK_Z - 0.35, { x: 0.07, y: 0.08, z: 0.07 });
    inst.put('quill', -0.6, top + 0.24, DESK_Z - 0.35, { x: 1.3, y: 0.25, z: 1.3 }, 0xffffff, [0.25, 0.5, 0.2]);
    for (const sx of [-1, 1]) {
      inst.put('shade', sx * 1.3, top + 0.42, DESK_Z - 0.3, { x: 0.36, y: 0.24, z: 0.24 }, 0xffffff, [0, Math.PI / 2, 0]);
      db.add(brass, lathe([[0, 0], [0.08, 0], [0.08, 0.02], [0.015, 0.035], [0.012, 0.34], [0, 0.36]], 12), new THREE.Matrix4().makeTranslation(sx * 1.3, top + 0.08, DESK_Z - 0.3));
      for (let k = 0; k < 6; k++) inst.put('book', sx * 1.45, top + 0.11 + k * 0.065, DESK_Z - 0.75, { x: 0.42, y: 0.06, z: 0.3 }, rng.pick([0x7a1a22, 0x1f5a40, 0x2a2a6a, 0x6a4420]), [0, rng.range(-0.12, 0.12), 0]);
    }
    // the customer ledge: a big scale, coin towers, a gem casket, the bell
    headScale = scales.add(db, brass, wood, V3(-0.8, FY + 1.235, DESK_Z + 0.25), 0, 1.6);
    for (let k = 0; k < 7; k++) {
      const h = rng.range(0.05, 0.2);
      inst.put('coin', -1.5 + (k % 4) * 0.12, FY + 1.235 + h / 2, DESK_Z + 0.16 + Math.floor(k / 4) * 0.13, { x: 0.055, y: h, z: 0.055 });
    }
    db.box(wood, 0.32, 0.12, 0.2, 0.02, { x: 1.4, y: FY + 1.3, z: DESK_Z + 0.24 });
    db.box(gilt, 0.34, 0.02, 0.22, 0.005, { x: 1.4, y: FY + 1.365, z: DESK_Z + 0.24 });
    for (let k = 0; k < 14; k++) {
      const s = rng.range(0.025, 0.04);
      inst.put('gem', 1.4 + rng.range(-0.12, 0.12), FY + 1.39 + rng.range(0, 0.03), DESK_Z + 0.24 + rng.range(-0.07, 0.07), { x: s, y: s * 1.2, z: s }, rng.pick([0xe0103a, 0x10c060, 0x2050ff, 0xa040e0, 0xffc020]), [rng.range(0, 3), rng.range(0, 3), 0]);
    }
    blockers.push({ x0: -DX - 0.3, x1: DX + 0.3, z0: HZ1, z1: DESK_Z + 1.02 });
    lights.push({ position: V3(0, FY + 3.4, DESK_Z + 0.6), color: C(0xffd08a), distance: 6, decay: 1.0, intensity: () => 2.4 * hallOn });
  }

  // ---- Chandeliers --------------------------------------------------------------------
  const chandLights: number[] = CHAND_Z.map(() => 0);
  CHAND_Z.forEach((z, ci) => {
    const cyBody = FY + 6.9;
    db.add(gilt, new THREE.CylinderGeometry(0.025, 0.025, CEIL - 0.3 - cyBody - 1.0, 6), new THREE.Matrix4().makeTranslation(0, (CEIL - 0.3 + cyBody + 1.0) / 2, z));
    for (let k = 0; k < 6; k++) db.add(gilt, new THREE.TorusGeometry(0.05, 0.012, 6, 12), TR(0, CEIL - 0.45 - k * 0.12, z, 0, k * 1.57, 0)); // chain links
    db.add(gilt, lathe([[0, 1.2], [0.08, 1.15], [0.05, 0.9], [0.14, 0.6], [0.1, 0.4], [0.2, 0.1], [0.24, 0], [0.12, -0.2], [0.06, -0.5], [0.1, -0.62], [0, -0.75]], 20), new THREE.Matrix4().makeTranslation(0, cyBody, z));
    const tiers = [[1.25, 0, 16], [0.9, 0.5, 12], [0.55, 0.95, 8]] as const;
    for (const [r, dy, n] of tiers) {
      const y = cyBody + dy;
      db.add(gilt, new THREE.TorusGeometry(r, 0.03, 8, 64).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, y, z));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, cx = Math.cos(a) * r, cz = Math.sin(a) * r;
        // S-curved arm from the stem to the ring, a drip pan, candle and flame
        const arm = new THREE.CatmullRomCurve3([V3(0, y - 0.1, 0), V3(cx * 0.4, y - 0.22, cz * 0.4), V3(cx * 0.8, y - 0.05, cz * 0.8), V3(cx, y + 0.05, cz)]);
        db.add(gilt, new THREE.TubeGeometry(arm, 10, 0.014, 5, false), new THREE.Matrix4().makeTranslation(0, 0, z));
        db.add(gilt, lathe([[0, 0], [0.06, 0.0], [0.07, 0.03], [0, 0.02]], 10), new THREE.Matrix4().makeTranslation(cx, y + 0.06, z + cz));
        inst.put('candle', cx, y + 0.15, z + cz, { x: 0.035, y: 0.16, z: 0.035 });
        inst.put('flame', cx, y + 0.235, z + cz, { x: 0.035, y: 0.07, z: 0.035 });
        // crystal drops: a pendant under each arm and swags along the ring
        inst.put('crystal', cx, y - 0.12, z + cz, { x: 0.05, y: 0.12, z: 0.05 }, 0xffffff, [0, a, 0]);
        for (let k = 1; k < 4; k++) {
          const b = a + (k / 4) * (Math.PI * 2 / n), sag = Math.sin((k / 4) * Math.PI) * 0.1;
          inst.put('bead', Math.cos(b) * r, y - 0.05 - sag, z + Math.sin(b) * r, { x: 0.035, y: 0.035, z: 0.035 });
        }
      }
    }
    // a cascade of long crystals under the body, and a crystal ball finial
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2, r = 0.32 + (i % 2) * 0.12;
      inst.put('crystal', Math.cos(a) * r, cyBody - 0.35 - (i % 3) * 0.1, z + Math.sin(a) * r, { x: 0.05, y: 0.22, z: 0.05 }, 0xffffff, [0, a, 0]);
    }
    inst.put('bead', 0, cyBody - 0.9, z, { x: 0.16, y: 0.16, z: 0.16 });
    lights.push({ position: V3(0, cyBody + 0.2, z), color: C(0xffcf8a), distance: 11, decay: 1.0, intensity: () => (4.6 + 9 * chandLights[ci]) * hallOn });
    // invisible hit volume for the wand
    const p = proxy(hall, new THREE.CylinderGeometry(1.3, 0.6, 1.6, 12), new THREE.Matrix4().makeTranslation(0, cyBody + 0.3, z));
    interactables.push({
      object: p, activate(fx) {
        chandLights[ci] = 1;
        fx.sound('chime', toWorld(V3(0, cyBody, z)));
        fx.sparkle(toWorld(V3(0, cyBody - 0.2, z)), [C(0xffffff), C(0xffe0a0), C(0xa0e0ff)], 90, 2.0);
        fx.toast('The chandelier tinkles like a thousand tiny bells.', 'rgba(255,220,150,0.8)');
      },
    });
  });
  tickers.push((dt) => { for (let i = 0; i < chandLights.length; i++) chandLights[i] = Math.max(0, chandLights[i] - dt * 0.5); });

  // ---- The clock over the silver doors ---------------------------------------------------
  {
    const cy = FY + IDH + 1.75, cz = HZ0 - 0.12;
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.85, 48), M.memo('gi-clock', () => { const t = clockTexture(); return new THREE.MeshStandardMaterial({ name: 'gi-clock', map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.4 }); }));
    face.position.set(0, cy, cz - 0.04);
    face.rotation.y = Math.PI;
    hall.add(face);
    db.add(gilt, new THREE.TorusGeometry(0.88, 0.07, 12, 64), TR(0, cy, cz - 0.04, 0, Math.PI, 0));
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, r1 = i % 2 ? 1.18 : 1.36;
      const mid = V3(Math.cos(a) * (0.95 + r1) / 2, cy + Math.sin(a) * (0.95 + r1) / 2, cz - 0.02);
      db.add(gilt, new THREE.BoxGeometry(r1 - 0.95, 0.06, 0.03), TR(mid.x, mid.y, mid.z, 0, 0, a));
    }
    const hands = new THREE.Group(); hands.position.set(0, cy, cz - 0.07); hands.rotation.y = Math.PI; hands.userData.keep = true; hall.add(hands);
    const hourH = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.012).translate(0, 0.17, 0), ink); hands.add(hourH);
    const minH = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.66, 0.012).translate(0, 0.28, 0.012), ink); hands.add(minH);
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8), gilt); pin.position.z = 0.02; hands.add(pin);
    let spin = 0, spinT = -10;
    tickers.push((dt, t) => {
      const k = now - spinT;
      spin += dt * (k > 0 && k < 3 ? 6 * Math.sin((k / 3) * Math.PI) : 0);
      const minutes = (t / 60) * Math.PI * 2 * 0.25 + spin + 0.4;
      minH.rotation.z = -minutes;
      hourH.rotation.z = -minutes / 12 - 1.1;
    });
    interactables.push({
      object: face, activate(fx) {
        spinT = now;
        const at = toWorld(V3(0, cy, cz));
        fx.sound('chime', at);
        setTimeout(() => fx.sound('ding', at), 600);
        fx.sparkle(at, [C(0xffe0a0), C(0x7af0c0)], 50, 1.6);
        fx.toast('Time is money — and the clock knows it.', 'rgba(255,220,150,0.8)');
      },
    });
  }

  // ---- Goblins ------------------------------------------------------------------------
  // The cart driver (seated in the cart) is added below; reserve its slot now.
  const cartGroup = new THREE.Group();
  goblinBases.push({ m: new THREE.Matrix4(), side: 0, cart: true });
  const tints = goblinBases.map((_, i) => new THREE.Color().setHSL(0.1 + ((i * 0.13) % 0.08), 0.1, 0.92 + ((i * 0.37) % 0.12)));
  const crowd = new GoblinCrowd(goblinBases.length, goblinMat, tints);
  hall.add(crowd.object);
  const gstate = goblinBases.map((g, i) => ({
    phase: rng.range(0, 10), alert: -100, look: 0, lookPitch: 0, task: g.head ? 'head' : i % 3 === 1 ? 'count' : 'write',
    world: new THREE.Vector3(),
  }));
  goblinBases.forEach((g, i) => gstate[i].world.setFromMatrixPosition(g.m));
  const camLocal = new THREE.Vector3();
  const tmpM = new THREE.Matrix4();
  const QUIPS = ['Next!', 'Kindly wait your turn.', 'Ink is not free, you know.', 'Hmph. Wizards.', 'Do you have an appointment?', 'Counted twice, weighed thrice.', 'Mind the ledger.', 'Your key, please. No? Then shoo.'];
  goblinBases.forEach((g, i) => {
    if (g.cart) return;
    // a generous hit volume over head & shoulders (the instanced crowd is one mesh)
    const p = proxy(hall, new THREE.CylinderGeometry(0.3 * (g.head ? 1.3 : 1), 0.3, 1.0 * (g.head ? 1.25 : 1), 10), g.m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.5, 0.05)));
    interactables.push({
      object: p, activate(fx) {
        gstate[i].alert = now;
        const at = gstate[i].world.clone().add(V3(0, 0.7, 0));
        fx.sound(g.head ? 'thunderlet' : 'puff', toWorld(at));
        setTimeout(() => fx.sound('creak', toWorld(at)), 420);
        fx.toast(g.head ? 'The head clerk peers down his nose: “Yes?”' : `The clerk glares over his spectacles: “${QUIPS[(i + Math.floor(now)) % QUIPS.length]}”`, 'rgba(200,170,110,0.85)');
      },
    });
  });
  tickers.push((_dt, t) => {
    goblinBases.forEach((g, i) => {
      const s = gstate[i];
      const tt = t + s.phase;
      const k = now - s.alert;              // 0..2.6 s: look up, stamp, glare, back to work
      const alert = k >= 0 && k < 2.6 ? 1 : 0;
      // where is the visitor, in this goblin's frame?
      tmpM.copy(g.cart ? cartGroup.matrix.clone().multiply(g.m) : g.m).invert();
      const lp = camLocal.clone().applyMatrix4(tmpM);
      const dist = Math.hypot(lp.x, lp.z);
      const wantLook = alert || (dist < 4.5 && Math.sin(tt * 0.31) > 0.2) ? 1 : 0;
      s.look += (wantLook - s.look) * Math.min(1, _dt * 3);
      const yawTo = THREE.MathUtils.clamp(Math.atan2(lp.x, lp.z), -1.1, 1.1);
      const pitchTo = THREE.MathUtils.clamp(-Math.atan2(lp.y - 0.7, Math.max(0.5, dist)), -0.5, 0.6);
      let yaw: number, pitch: number, roll: number;
      let arm: [number, number, number];
      if (s.task === 'count') {
        // counting coins: hand dips and lifts, head nods along
        const c = Math.sin(tt * 2.4);
        arm = [-0.15 + 0.25 * Math.max(0, c), 0.25 + 0.1 * Math.sin(tt * 1.2), 0];
        yaw = 0.15 * Math.sin(tt * 0.6); pitch = 0.45 + 0.08 * c; roll = 0.05 * Math.sin(tt * 0.8);
      } else if (s.task === 'head') {
        arm = [0.06 * Math.sin(tt * 9) + 0.05 * Math.sin(tt * 1.3), 0.05 * Math.sin(tt * 5.7), 0.03 * Math.sin(tt * 11)];
        yaw = 0.12 * Math.sin(tt * 0.4); pitch = 0.5; roll = 0.04 * Math.sin(tt * 0.7);
      } else {
        // scribbling: quick small strokes, a pause, dip the quill
        const dip = (tt % 7) > 6.2;
        arm = dip ? [-0.3, -0.35, 0] : [0.05 * Math.sin(tt * 13) + 0.04 * Math.sin(tt * 1.1), 0.06 * Math.sin(tt * 7.3), 0.03 * Math.sin(tt * 17)];
        yaw = dip ? -0.4 : 0.08 * Math.sin(tt * 0.7); pitch = 0.42 + 0.04 * Math.sin(tt * 1.7); roll = 0.06 * Math.sin(tt * 0.5);
      }
      if (g.cart) { arm = [-0.6, 0.1, 0.2 + 0.05 * Math.sin(tt)]; pitch = -0.05; yaw = 0.3 * Math.sin(tt * 0.3); }
      // alert: stamp! (arm lifts then slams), head snaps up to glare
      if (alert) {
        const up = k < 0.5 ? smooth(k / 0.5) : k < 0.62 ? 1 - smooth((k - 0.5) / 0.12) : 0;
        arm = [-1.4 * up + (k > 0.62 && k < 0.75 ? 0.08 : 0), 0, 0];
      }
      yaw = THREE.MathUtils.lerp(yaw, yawTo, s.look);
      pitch = THREE.MathUtils.lerp(pitch, pitchTo, s.look);
      const base = g.cart ? cartGroup.matrix.clone().multiply(g.m) : g.m;
      crowd.pose(i, base, [yaw, pitch, roll * (1 - s.look)], arm, 0.04 + 0.03 * Math.sin(tt * 0.9) * (1 - s.look));
    });
    crowd.commit();
  });

  // ---- Interactions at the high desk: bell & scales -----------------------------------
  {
    const g = new THREE.Group(); g.name = 'gi-bell'; g.position.copy(bellPos); hall.add(g);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.085, 0.03, 20), wood); base.position.y = 0.015; g.add(base);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.065, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), gilt); dome.position.y = 0.03; g.add(dome);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.04, 8), gilt); knob.position.y = 0.075; dome.add(knob);
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.22, 8), proxyMat); p.position.y = 0.08; g.add(p);
    g.userData.keep = true;
    let t0 = -10;
    tickers.push(() => { const k = now - t0; dome.position.y = 0.03 - (k > 0 && k < 0.12 ? 0.012 * Math.sin((k / 0.12) * Math.PI) : 0); dome.rotation.z = k > 0 && k < 1.2 ? 0.07 * Math.sin(k * 40) * Math.exp(-k * 4) : 0; });
    const head = goblinBases.findIndex((gb) => gb.head);
    interactables.push({
      object: g, activate(fx) {
        t0 = now;
        gstate[head].alert = now + 0.35;
        const at = toWorld(bellPos.clone().add(V3(0, 0.1, 0)));
        fx.sound('ding', at);
        fx.sparkle(at, [C(0xffe0a0)], 24, 1.0);
        fx.toast('Ding! The head clerk lowers his quill… very… slowly.', 'rgba(255,220,150,0.85)');
      },
    });
  }
  // the scales: one hit volume per scale
  {
    const sites: THREE.Vector3[] = [];
    // rebuild the positions from the layout (same order as scales.add)
    for (const sx of [-1, 1]) BAYS.forEach((bz, bi) => { if (bi % 2 === (sx > 0 ? 0 : 1)) sites.push(V3(sx * 4.12, LEDGE + 0.07, bz + 0.15)); });
    sites.splice(headScale, 0, V3(-0.8, FY + 1.235, DESK_Z + 0.25));
    sites.forEach((p, i) => {
      const big = i === headScale;
      const hit = proxy(hall, new THREE.BoxGeometry(big ? 0.7 : 0.45, big ? 0.75 : 0.5, big ? 0.35 : 0.45), new THREE.Matrix4().makeTranslation(p.x, p.y + (big ? 0.35 : 0.25), p.z));
      interactables.push({
        object: hit, activate(fx) {
          scales.kick(i, (i % 2 ? 1 : -1) * 3.2);
          const at = toWorld(p.clone().add(V3(0, 0.4, 0)));
          fx.sound('kaching', at);
          fx.sparkle(at, [C(0xffc640), C(0xfff0a0)], 36, 1.4);
          fx.toast(big ? 'Weighed to the grain — not a flake of gold unaccounted for.' : rng.pick(['Weighed and found true.', 'A shade light. The clerk frowns.', 'Balanced to a whisker.']), 'rgba(255,200,64,0.8)');
        },
      });
    });
  }
  tickers.push((dt, t) => scales.update(dt, t));

  // ---- Floor-level life: a brass rope barrier and a tall clock-case… (kept simple) ---
  {
    // brass stanchions and crimson ropes guiding the queue to the high desk
    for (const sx of [-1, 1]) {
      const pts = [-17.4, -18.6, -19.8].map((z) => V3(sx * 1.6, FY, z));
      for (const p of pts) {
        db.add(brass, lathe([[0, 0], [0.12, 0], [0.12, 0.02], [0.03, 0.05], [0.022, 0.9], [0.04, 0.93], [0.03, 0.98], [0, 1.0]], 16), new THREE.Matrix4().makeTranslation(p.x, p.y, p.z));
        circles.push({ x: p.x, z: p.z, r: 0.14 });
      }
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i].clone().setY(FY + 0.88), c = pts[i + 1].clone().setY(FY + 0.88);
        const rope = new THREE.CatmullRomCurve3([a, a.clone().lerp(c, 0.5).add(V3(0, -0.22, 0)), c]);
        db.add(velvet, new THREE.TubeGeometry(rope, 16, 0.022, 6, false));
      }
    }
  }

  // ---- The cart cave -----------------------------------------------------------------------
  {
    const amp = 0.28;
    const yb = FY - PIT - 0.6;
    // walls: left (vault door hole), right, back (tunnel mouth), front (doorway from the hall)
    const vaultHole = (u: number, v: number) => Math.hypot(u - (VAULT.z - CZ0) * -1, v - (VAULT.y - yb)) < VAULT_R + 0.12;
    cb.add(rock, rockFace(V3(CX0, yb, CZ0), V3(0, 0, -1), V3(0, 1, 0), V3(1, 0, 0), CZ0 - CZ1, CTOP - yb, amp, vaultHole));
    cb.add(rock, rockFace(V3(CX1, yb, CZ0), V3(0, 0, -1), V3(0, 1, 0), V3(-1, 0, 0), CZ0 - CZ1, CTOP - yb, amp));
    const mouthHole = (u: number, v: number) => {
      const x = CX0 + u, y = yb + v;
      return Math.abs(x - TRACK_X) < 1.15 && y > FY - PIT - 0.4 && y < FY - PIT + 2.0 && (y < FY - PIT + 1.0 || Math.hypot(x - TRACK_X, y - (FY - PIT + 1.0)) < 1.15);
    };
    cb.add(rock, rockFace(V3(CX0, yb, CZ1), V3(1, 0, 0), V3(0, 1, 0), V3(0, 0, 1), CX1 - CX0, CTOP - yb, amp, mouthHole));
    const doorHole = (u: number, v: number) => { const x = CX0 + u, y = yb + v; return Math.abs(x - DOOR_X) < 1.0 && y > FY - 0.3 && (y < FY + 2.3 || Math.hypot(x - DOOR_X, y - (FY + 2.3)) < 1.0); };
    cb.add(rock, rockFace(V3(CX0, yb, CZ0 + 0.02), V3(1, 0, 0), V3(0, 1, 0), V3(0, 0, -1), CX1 - CX0, CTOP - yb, 0.12, doorHole));
    // ceiling
    cb.add(rock, rockFace(V3(CX0, CTOP, CZ0), V3(1, 0, 0), V3(0, 0, -1), V3(0, -1, 0), CX1 - CX0, CZ0 - CZ1, amp * 1.4));
    // floor: the landing, then the ramp diving toward the tunnel mouth
    cb.add(rock, rockFace(V3(CX0, FY - 0.06, CZ0), V3(1, 0, 0), V3(0, 0, -1), V3(0, 1, 0), CX1 - CX0, CZ0 - RAMP_Z, 0.05));
    const rampLen = Math.hypot(RAMP_Z - CZ1, PIT);
    const rampDir = V3(0, -PIT, CZ1 - RAMP_Z).normalize();
    cb.add(rock, rockFace(V3(CX0, FY - 0.06, RAMP_Z), V3(1, 0, 0), rampDir, V3(0, 1, 0).sub(rampDir.clone().multiplyScalar(rampDir.y)).normalize(), CX1 - CX0, rampLen + 0.3, 0.12));
    // a dressed-stone kerb along the landing edge, and an iron railing with a chained gap for the rails
    const dressed = warm(M.get('sandstone'), 'dressed', 0x3a2412, 0.15);
    cb.box(dressed, CX1 - CX0 - 0.2, 0.12, 0.3, 0.02, { x: (CX0 + CX1) / 2, y: FY + 0.0, z: RAMP_Z + 0.1 }, undefined, WS);
    for (let x = CX0 + 0.25; x < CX1 - 0.1; x += 0.6) {
      if (Math.abs(x - TRACK_X) < 0.55) continue;
      cb.add(iron, new THREE.CylinderGeometry(0.025, 0.03, 1.0, 8), new THREE.Matrix4().makeTranslation(x, FY + 0.56, RAMP_Z + 0.12));
      cb.add(brass, new THREE.SphereGeometry(0.04, 8, 6), new THREE.Matrix4().makeTranslation(x, FY + 1.08, RAMP_Z + 0.12));
    }
    for (const [x0, x1] of [[CX0 + 0.25, TRACK_X - 0.55], [TRACK_X + 0.55, CX1 - 0.15]]) {
      for (const y of [FY + 0.5, FY + 1.0]) cb.add(iron, new THREE.CylinderGeometry(0.018, 0.018, x1 - x0, 6).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation((x0 + x1) / 2, y, RAMP_Z + 0.12));
    }
    {
      const a = V3(TRACK_X - 0.55, FY + 0.95, RAMP_Z + 0.12), c = V3(TRACK_X + 0.55, FY + 0.95, RAMP_Z + 0.12);
      cb.add(iron, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, a.clone().lerp(c, 0.5).add(V3(0, -0.2, 0)), c]), 12, 0.014, 5, false));
    }
    // rails: flat across the landing, down the ramp, on into the tunnel
    const rail = (pts: THREE.Vector3[]) => {
      for (const off of [-0.32, 0.32]) {
        const curve = new THREE.CatmullRomCurve3(pts.map((p) => p.clone().add(V3(off, 0, 0))), false, 'catmullrom', 0.1);
        cb.add(steel, new THREE.TubeGeometry(curve, 80, 0.03, 5, false));
      }
      const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.1);
      const L = curve.getLength(), n = Math.floor(L / 0.42);
      for (let i = 0; i <= n; i++) {
        const t = i / n, p = curve.getPointAt(t), tan = curve.getTangentAt(t);
        inst.put('sleeper', p.x, p.y - 0.06, p.z, { x: 0.95, y: 0.07, z: 0.16 }, 0xffffff, [-Math.atan2(tan.y, -tan.z), 0, 0]);
      }
      return curve;
    };
    const yT = FY + 0.05, tunnelEnd = -35.0;
    rail([V3(TRACK_X, yT, CZ0 - 0.15), V3(TRACK_X, yT, RAMP_Z + 0.4), V3(TRACK_X, yT - 0.15, RAMP_Z - 0.6), V3(TRACK_X, FY - PIT + 0.05, CZ1 + 0.2), V3(TRACK_X, FY - PIT - 0.6, -32.6), V3(TRACK_X + 0.2, FY - PIT - 2.0, tunnelEnd)]);
    // buffer stop at the landing end
    cb.box(wood, 1.1, 0.35, 0.22, 0.03, { x: TRACK_X, y: FY + 0.4, z: CZ0 - 0.15 });
    for (const sx of [-1, 1]) cb.add(steel, new THREE.CylinderGeometry(0.09, 0.09, 0.2, 12).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(TRACK_X + sx * 0.32, FY + 0.42, CZ0 - 0.34));
    for (const sx of [-1, 1]) cb.box(iron, 0.06, 0.4, 0.5, 0.01, { x: TRACK_X + sx * 0.4, y: FY + 0.2, z: CZ0 - 0.05 }, new THREE.Euler(0.5, 0, 0));
    // the tunnel beyond the mouth: a descending rock tube, fading to darkness
    {
      const path = new THREE.CatmullRomCurve3([V3(TRACK_X, FY - PIT + 0.9, CZ1 + 0.2), V3(TRACK_X, FY - PIT + 0.4, -32.6), V3(TRACK_X + 0.2, FY - PIT - 1.0, tunnelEnd), V3(TRACK_X + 0.5, FY - PIT - 2.0, tunnelEnd - 1.2)]);
      const tube = new THREE.TubeGeometry(path, 24, 1.3, 16, false);
      const p = tube.getAttribute('position') as THREE.BufferAttribute, nn = tube.getAttribute('normal') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const d = 0.18 * (0.5 + 0.5 * rockNoise(p.getX(i), p.getY(i), p.getZ(i)));
        p.setXYZ(i, p.getX(i) - nn.getX(i) * d, p.getY(i) - nn.getY(i) * d, p.getZ(i) - nn.getZ(i) * d);
      }
      // flip to face inward
      const ix = tube.getIndex()!;
      for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i + 1); ix.setX(i + 1, ix.getX(i + 2)); ix.setX(i + 2, t); }
      tube.computeVertexNormals();
      cb.add(rock, tube);
      const dark = M.memo('gi-void', () => new THREE.MeshBasicMaterial({ name: 'gi-void', color: 0x0c0806 }));
      const end = path.getPointAt(1);
      cb.add(dark, new THREE.CircleGeometry(1.6, 20), TR(end.x, end.y, end.z + 0.3, 0, 0, 0));
      // a frame of dressed stone round the mouth with a keystone and signal lamp
      const mouth = new THREE.Shape();
      mouth.moveTo(-1.45, 0); mouth.lineTo(1.45, 0); mouth.lineTo(1.45, 1.0); mouth.absarc(0, 1.0, 1.45, 0, Math.PI, false); mouth.lineTo(-1.45, 0);
      mouth.holes.push(new THREE.Path().moveTo(-1.15, 0).lineTo(-1.15, 1.0).absarc(0, 1.0, 1.15, Math.PI, 0, true).lineTo(1.15, 0).lineTo(-1.15, 0));
      cb.add(dressed, new THREE.ExtrudeGeometry(mouth, { depth: 0.25, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1, curveSegments: 14 }), new THREE.Matrix4().makeTranslation(TRACK_X, FY - PIT - 0.4, CZ1 + 0.05));
      cb.box(dressed, 0.36, 0.5, 0.35, 0.03, { x: TRACK_X, y: FY - PIT + 2.55, z: CZ1 + 0.2 }, undefined, WS);
      // signal lamps along the descent, dwindling into the dark
      for (let i = 0; i < 6; i++) {
        const t = 0.15 + i * 0.15, q = path.getPointAt(Math.min(0.98, t));
        inst.put('lamp-glow', q.x - 1.0, q.y + 0.4, q.z, { x: 0.09, y: 0.12, z: 0.09 }, i % 2 ? 0xff6040 : 0xffd080);
      }
    }
    // lanterns on iron brackets
    const lantern = (x: number, y: number, z: number, wallSx: number) => {
      cb.add(iron, new THREE.BoxGeometry(0.5, 0.04, 0.04), new THREE.Matrix4().makeTranslation(x + wallSx * 0.25, y + 0.42, z));
      cb.add(iron, lathe([[0, 0], [0.12, 0], [0.12, 0.03], [0.09, 0.05], [0, 0.05]], 10), new THREE.Matrix4().makeTranslation(x, y - 0.02, z));
      cb.add(iron, lathe([[0, 0], [0.13, 0], [0.04, 0.14], [0.02, 0.2], [0, 0.2]], 10), new THREE.Matrix4().makeTranslation(x, y + 0.3, z));
      for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.78; cb.add(iron, new THREE.CylinderGeometry(0.008, 0.008, 0.32, 4), new THREE.Matrix4().makeTranslation(x + Math.cos(a) * 0.11, y + 0.15, z + Math.sin(a) * 0.11)); }
      inst.put('lamp-glow', x, y + 0.14, z, { x: 0.17, y: 0.26, z: 0.17 });
    };
    lantern(CX1 - 0.45, FY + 2.3, -25.2, 1);
    lantern(CX1 - 0.45, FY + 2.3, RAMP_Z - 1.4, 1);
    lantern(CX0 + 0.5, FY + 2.6, RAMP_Z - 0.6, -1);
    lights.push({ position: V3(CX1 - 0.7, FY + 2.3, -25.4), color: C(0xffb060), distance: 7, decay: 1.0, intensity: () => (3 + 0.35 * Math.sin(now * 9) + 0.2 * Math.sin(now * 23)) * caveOn });
    lights.push({ position: V3(4.0, FY + 1.2, RAMP_Z - 2.2), color: C(0xff9a50), distance: 7, decay: 1.0, intensity: () => (2.6 + 0.3 * Math.sin(now * 7 + 1)) * caveOn });
    // the hall-side reveal of the doorway: rock lintel shadow gap closed with a jade soffit
    cb.box(jade, 2.0, 0.08, 0.45, 0.01, { x: DOOR_X, y: FY + 3.3 + 0.02, z: HZ1 - 0.2 }, undefined, WS);
    // mist rising out of the pit
    const mist = createMist([
      { position: V3(TRACK_X - 0.4, FY - PIT - 0.6, -29.8), facing: V3(0, 0, 1), width: 6.0, height: 3.4, density: 0.55 },
      { position: V3(TRACK_X, FY - PIT - 1.2, -32.3), facing: V3(0, 0, 1), width: 3.0, height: 3.0, density: 0.9 },
    ], 0x8a7a6a);
    cave.add(mist.object);
    tickers.push((dt, t) => mist.update(dt, t));
  }

  // ---- Mine cart (with a goblin driver) -----------------------------------------------
  {
    cartGroup.name = 'gi-cart';
    cartGroup.userData.keep = true;
    cartGroup.matrixAutoUpdate = false;
    const cz = -26.0;
    cartGroup.matrix.makeTranslation(TRACK_X, FY + 0.05, cz);
    cave.add(cartGroup);
    const kb = new GeometryBucket();
    const paint = warm(M.tinted('paint-oxblood', 0xffffff, 'cart'), 'cart-paint', 0x3a0808, 0.15);
    // tub: tapered box with riveted iron straps
    const W = 0.95, L = 1.5, H = 0.7;
    kb.box(paint, W, 0.06, L, 0.01, { x: 0, y: 0.3, z: 0 });
    for (const sx of [-1, 1]) kb.box(paint, 0.06, H, L, 0.015, { x: sx * (W / 2), y: 0.3 + H / 2, z: 0 }, new THREE.Euler(0, 0, -sx * 0.08));
    for (const sz of [-1, 1]) kb.box(paint, W + 0.06, H, 0.06, 0.015, { x: 0, y: 0.3 + H / 2, z: sz * (L / 2) }, new THREE.Euler(sz * 0.08, 0, 0));
    for (const z of [-0.6, 0, 0.6]) for (const sx of [-1, 1]) kb.box(iron, 0.02, H + 0.02, 0.1, 0.005, { x: sx * (W / 2 + 0.04), y: 0.3 + H / 2, z }, new THREE.Euler(0, 0, -sx * 0.08));
    kb.box(iron, W + 0.16, 0.05, L + 0.1, 0.01, { x: 0, y: 0.3 + H, z: 0 });
    // wheels & axles
    for (const sz of [-0.5, 0.5]) {
      kb.add(iron, new THREE.CylinderGeometry(0.03, 0.03, W + 0.2, 8).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, 0.18, sz));
      for (const sx of [-1, 1]) {
        kb.add(iron, new THREE.CylinderGeometry(0.18, 0.18, 0.06, 18).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(sx * 0.32, 0.18, sz));
        kb.add(brass, new THREE.CylinderGeometry(0.05, 0.05, 0.08, 10).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(sx * 0.32, 0.18, sz));
      }
    }
    // brake lever, front lamp, a coupling hook
    kb.add(iron, new THREE.CylinderGeometry(0.02, 0.02, 0.8, 6), TR(0.55, 0.7, 0.55, 0.4, 0, -0.2));
    kb.add(velvet, new THREE.SphereGeometry(0.05, 10, 8), new THREE.Matrix4().makeTranslation(0.62, 1.07, 0.71));
    kb.add(brass, lathe([[0, 0], [0.09, 0], [0.09, 0.2], [0.05, 0.26], [0, 0.26]], 12), new THREE.Matrix4().makeTranslation(0, 1.0, -L / 2 - 0.05));
    kb.add(M.glow(0xffd080, 2.6), new THREE.SphereGeometry(0.06, 10, 8), new THREE.Matrix4().makeTranslation(0, 1.1, -L / 2 - 0.12));
    kb.add(iron, new THREE.TorusGeometry(0.06, 0.012, 6, 12), new THREE.Matrix4().makeTranslation(0, 0.35, L / 2 + 0.1));
    // a sack of coin and a lamp-lit seat plank for the driver
    kb.box(wood, W - 0.1, 0.05, 0.3, 0.01, { x: 0, y: 0.75, z: 0.4 });
    kb.add(M.tinted('leather', 0xc8a070, 'sack'), new THREE.SphereGeometry(0.2, 12, 10).scale(1, 0.8, 1), new THREE.Matrix4().makeTranslation(0.15, 0.55, -0.4));
    cartGroup.add(kb.build('cart'));
    // the driver sits on the plank facing down the track
    const drv = goblinBases.findIndex((g) => g.cart);
    goblinBases[drv].m.copy(TR(-0.12, 0.78, 0.4, 0, Math.PI, 0));
    blockers.push({ x0: TRACK_X - 0.75, x1: TRACK_X + 0.75, z0: cz - 0.95, z1: CZ0 }, { x0: CX0, x1: 3.0, z0: -25.1, z1: CZ0 });
    let t0 = -100;
    tickers.push(() => {
      const k = now - t0;
      // roll forward to the brink, a tense pause, and back
      const x = k < 0 ? 0 : k < 1.6 ? smooth(k / 1.6) : k < 3.0 ? 1 : k < 4.6 ? 1 - smooth((k - 3.0) / 1.6) : 0;
      const wob = k > 1.4 && k < 3.0 ? 0.02 * Math.sin(k * 30) * Math.exp(-(k - 1.6) * 2) : 0;
      cartGroup.matrix.makeTranslation(TRACK_X, FY + 0.05, cz - 1.0 * x).multiply(new THREE.Matrix4().makeRotationX(wob));
    });
    const p = proxy(cartGroup, new THREE.BoxGeometry(1.1, 1.2, 1.7), new THREE.Matrix4().makeTranslation(0, 0.6, 0));
    interactables.push({
      object: p, activate(fx) {
        if (now - t0 < 4.6) return;
        t0 = now;
        const at = toWorld(V3(TRACK_X, FY + 0.8, cz));
        fx.sound('crank', at);
        setTimeout(() => fx.sound('whistle', at), 900);
        fx.sparkle(toWorld(V3(TRACK_X, FY + 0.15, cz - 1.0)), [C(0xffa040), C(0xffe080)], 40, 1.6);
        fx.toast('The cart lurches to the brink… “Not today,” mutters the driver.', 'rgba(255,170,90,0.85)');
      },
    });
  }

  // ---- The vault door ------------------------------------------------------------------------
  {
    const vg = new THREE.Group(); vg.name = 'gi-vault'; vg.userData.keep = true;
    // in the left cave wall, facing +x
    vg.position.copy(VAULT); vg.rotation.y = Math.PI / 2;
    cave.add(vg);
    const fb = new GeometryBucket();
    // massive frame ring set into the rock
    fb.add(steel, new THREE.TorusGeometry(VAULT_R + 0.08, 0.16, 14, 64), new THREE.Matrix4().makeTranslation(0, 0, 0.05));
    fb.add(brass, new THREE.TorusGeometry(VAULT_R + 0.3, 0.05, 8, 64), new THREE.Matrix4().makeTranslation(0, 0, 0.02));
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; fb.add(brass, new THREE.SphereGeometry(0.045, 8, 6), new THREE.Matrix4().makeTranslation(Math.cos(a) * (VAULT_R + 0.08), Math.sin(a) * (VAULT_R + 0.08), 0.2)); }
    fb.add(steel, new THREE.CylinderGeometry(VAULT_R + 0.1, VAULT_R + 0.1, 0.5, 48, 1, true).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, 0, -0.25));
    fb.add(letteringMaterial({ text: 'No. 498', aspect: 3, ground: '#2a2c30', style: 'gold', border: true, seed: 'gi-vault-no' }), new THREE.PlaneGeometry(0.9, 0.3), new THREE.Matrix4().makeTranslation(0, VAULT_R + 0.48, 0.08));
    fb.box(steel, 1.0, 0.36, 0.06, 0.02, { x: 0, y: VAULT_R + 0.48, z: 0.04 });
    vg.add(fb.build('vault-frame'));
    // the hinged door
    const hinge = new THREE.Group(); hinge.position.set(-VAULT_R, 0, 0.12); vg.add(hinge);
    const door = new THREE.Group(); door.position.set(VAULT_R, 0, 0); hinge.add(door);
    const db2 = new GeometryBucket();
    db2.add(steel, new THREE.CylinderGeometry(VAULT_R, VAULT_R, 0.3, 64).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, 0, -0.05));
    db2.add(steel, new THREE.CylinderGeometry(VAULT_R * 0.8, VAULT_R * 0.84, 0.06, 64).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, 0, 0.13));
    db2.add(brass, new THREE.TorusGeometry(VAULT_R * 0.82, 0.03, 8, 64), new THREE.Matrix4().makeTranslation(0, 0, 0.16));
    db2.add(brass, new THREE.TorusGeometry(VAULT_R * 0.42, 0.025, 8, 48), new THREE.Matrix4().makeTranslation(0, 0, 0.17));
    for (const y of [-0.7, 0.7]) db2.box(steel, 0.5, 0.22, 0.2, 0.03, { x: -VAULT_R + 0.05, y, z: 0.0 }); // hinge knuckles
    door.add(db2.build('vault-door'));
    // rotating outer tumbler ring with cogs
    const ring = new THREE.Group(); ring.position.z = 0.17; door.add(ring);
    const rb = new GeometryBucket();
    rb.add(gilt, new THREE.TorusGeometry(VAULT_R * 0.62, 0.05, 8, 48));
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; rb.box(gilt, 0.12, 0.08, 0.08, 0.02, { x: Math.cos(a) * VAULT_R * 0.62, y: Math.sin(a) * VAULT_R * 0.62, z: 0.02 }, new THREE.Euler(0, 0, a)); }
    ring.add(rb.build('vault-ring'));
    // central wheel with spokes
    const wheel = new THREE.Group(); wheel.position.z = 0.25; door.add(wheel);
    const wb = new GeometryBucket();
    wb.add(brass, new THREE.TorusGeometry(0.34, 0.035, 10, 40));
    wb.add(brass, new THREE.CylinderGeometry(0.1, 0.12, 0.12, 20).rotateX(Math.PI / 2));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; wb.box(brass, 0.36, 0.04, 0.04, 0.01, { x: Math.cos(a) * 0.17, y: Math.sin(a) * 0.17, z: 0 }, new THREE.Euler(0, 0, a)); wb.add(brass, new THREE.SphereGeometry(0.045, 10, 8), new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0)); }
    wheel.add(wb.build('vault-wheel'));
    // radial locking bolts (instanced on the door) that retract in sequence
    const NB = 12;
    const bolts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 14), steel, NB);
    bolts.name = 'vault-bolts';
    door.add(bolts);
    const boltM = new THREE.Matrix4();
    const setBolts = (k: number) => {
      for (let i = 0; i < NB; i++) {
        const a = (i / NB) * Math.PI * 2, out = 1 - smooth(k * NB * 0.25 - i * 0.2);
        const r = VAULT_R - 0.18 + 0.3 * out;
        boltM.compose(V3(Math.cos(a) * r, Math.sin(a) * r, 0.0), new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), a - Math.PI / 2), V3(1, 1, 1));
        bolts.setMatrixAt(i, boltM);
      }
      bolts.instanceMatrix.needsUpdate = true;
    };
    setBolts(0);
    // behind it: a small vault heaped with gold (seen when open)
    const vb2 = new GeometryBucket();
    const vin = M.memo('gi-vault-in', () => { const m = marbleLib.clone(); m.side = THREE.BackSide; m.color.set(0xb89868); m.emissive = new THREE.Color(0xffb040); m.emissiveIntensity = 0.35; m.emissiveMap = m.map; m.name = 'gi-vault-in'; return m; });
    vb2.add(vin, new THREE.BoxGeometry(2.6, 2.8, 3.0), new THREE.Matrix4().makeTranslation(0, 0.0, -1.6));
    vb2.add(gold, new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.0, 0.55, 0.9), new THREE.Matrix4().makeTranslation(0.1, -1.4, -2.2));
    vb2.add(gold, new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.6, 0.4, 0.6), new THREE.Matrix4().makeTranslation(-0.8, -1.4, -1.3));
    vg.add(vb2.build('vault-room'));
    const glow = { k: 0 };
    lights.push({ position: VAULT.clone().add(V3(0.6, 0, 0)), color: C(0xffc040), distance: 6, decay: 1.0, intensity: () => 4 * glow.k * caveOn });
    // the gold pile that multiplies (inside the vault)
    const MAXC = 420;
    const coins = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, 0.01, 14), gold, MAXC);
    coins.name = 'vault-coins'; coins.count = 0; coins.frustumCulled = false;
    vg.add(coins);
    const coinState: { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; w: THREE.Vector3; rest: boolean }[] = [];
    const spawn = (n: number) => {
      for (let i = 0; i < n && coinState.length < MAXC; i++) {
        coinState.push({ p: V3(rng.range(-0.3, 0.3), -0.9, -1.4 + rng.range(-0.2, 0.2)), v: V3(rng.range(-1.2, 1.2), rng.range(1.5, 3.2), rng.range(-0.2, 1.6)), r: new THREE.Euler(rng.range(0, 3), rng.range(0, 3), 0), w: V3(rng.range(-9, 9), rng.range(-9, 9), rng.range(-9, 9)), rest: false });
      }
      coins.count = coinState.length;
    };
    spawn(40);
    const cm = new THREE.Matrix4(), cq = new THREE.Quaternion();
    const floorAt = (x: number, z: number) => {
      // heap + flat floor inside the vault, and the cave floor outside (door plane at z = 0)
      const hx = (x - 0.1) / 1.0, hz = (z + 2.2) / 0.9, heap = 1 - hx * hx - hz * hz;
      const base = z > 0.25 ? -VAULT.y + FY - 0.04 : -1.4;
      return Math.max(base, heap > 0 ? -1.4 + 0.55 * Math.sqrt(heap) : -2);
    };
    tickers.push((dt) => {
      for (const c of coinState) {
        if (!c.rest) {
          c.v.y -= 9.8 * dt;
          c.p.addScaledVector(c.v, dt);
          c.p.x = THREE.MathUtils.clamp(c.p.x, -1.2, 1.2);
          c.p.z = THREE.MathUtils.clamp(c.p.z, -3.0, 2.2);
          const f = floorAt(c.p.x, c.p.z) + 0.006;
          if (c.p.y < f) { c.p.y = f; c.v.multiplyScalar(0.35); c.v.y = Math.abs(c.v.y) * 0.3; c.w.multiplyScalar(0.5); if (c.v.lengthSq() < 0.05) { c.rest = true; c.r.x = rng.range(-0.15, 0.15); c.r.z = rng.range(-0.15, 0.15); } }
          c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt;
        }
      }
      coinState.forEach((c, i) => { cm.compose(c.p, cq.setFromEuler(c.r), V3(1, 1, 1)); coins.setMatrixAt(i, cm); });
      coins.instanceMatrix.needsUpdate = true;
    });
    const pileProxy = proxy(vg, new THREE.BoxGeometry(2.0, 0.9, 1.6), new THREE.Matrix4().makeTranslation(0, -1.1, -1.9));
    interactables.push({
      object: pileProxy, activate(fx) {
        if (open < 0.5) return;
        const before = coinState.length;
        spawn(Math.max(20, before));
        const at = toWorld(VAULT.clone().add(V3(1.2, -0.6, 0)));
        fx.sound('kaching', at);
        fx.sparkle(at, [C(0xffc640), C(0xfff0a0), C(0xffffff)], 80, 2.4);
        fx.toast(coinState.length >= MAXC ? 'The gold has stopped multiplying. Even magic has limits (and auditors).' : 'The gold multiplies at your touch! (It will not leave the vault.)', 'rgba(255,198,64,0.9)');
      },
    });
    // open / close sequence
    let open = 0, seqT = -100, dir = 0;
    tickers.push((_dt) => {
      const k = now - seqT;
      if (dir > 0) {
        wheel.rotation.z = -Math.min(k, 1.6) * 3.0;
        ring.rotation.z = Math.min(k, 2.2) * 1.2;
        setBolts(THREE.MathUtils.clamp((k - 0.8) / 1.6, 0, 1));
        open = smooth((k - 2.6) / 2.0);
        if (k > 14) { dir = -1; seqT = now; }
      } else if (dir < 0) {
        open = 1 - smooth(k / 2.0);
        setBolts(1 - THREE.MathUtils.clamp((k - 2.1) / 1.4, 0, 1));
        wheel.rotation.z = -4.8 + Math.min(Math.max(0, k - 2.1), 1.6) * 3.0;
        ring.rotation.z = 2.64 - Math.min(Math.max(0, k - 2.1), 2.2) * 1.2;
        if (k > 4.5) dir = 0;
      }
      hinge.rotation.y = -1.45 * open;
      glow.k = open;
    });
    const doorProxy = proxy(door, new THREE.CylinderGeometry(VAULT_R + 0.05, VAULT_R + 0.05, 0.6, 24).rotateX(Math.PI / 2), new THREE.Matrix4());
    interactables.push({
      object: doorProxy, activate(fx) {
        const at = toWorld(VAULT.clone().add(V3(0.3, 0, 0)));
        if (dir !== 0) return;
        dir = open > 0.5 ? -1 : 1;
        seqT = now;
        fx.sound('crank', at);
        setTimeout(() => fx.sound('creak', at), 900);
        setTimeout(() => fx.sound('thunderlet', at), 2400);
        if (dir > 0) {
          setTimeout(() => { fx.sound('chime', at); fx.sparkle(toWorld(VAULT.clone().add(V3(0.8, 0, 0))), [C(0xffc640), C(0xfff0a0)], 120, 2.6); }, 3400);
          fx.toast('Tumblers turn, bolts withdraw… Vault 498 swings open.', 'rgba(255,198,64,0.9)');
        } else fx.toast('The great door rumbles shut. The bolts shoot home.', 'rgba(200,200,210,0.8)');
      },
    });
  }

  // ---- Golden motes drifting in the lamplight (whimsy, one draw) ---------------------
  {
    const N = 160;
    const pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) { pos.set([rng.range(-5, 5), rng.range(FY + 1, CEIL - 1), rng.range(HZ1 + 1, HZ0 - 1)], i * 3); seed[i] = rng.range(0, 100); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const uniforms = { uTime: { value: 0 }, uScale: { value: 600 } };
    const mat = new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float aSeed; uniform float uTime; uniform float uScale; varying float vA;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * 0.21 + aSeed) * 0.6; p.z += cos(uTime * 0.17 + aSeed * 1.3) * 0.6;
          p.y += mod(uTime * 0.08 + aSeed, 6.0) - 3.0;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = min(uScale * 0.018 / max(-mv.z, 0.05), 18.0);
          vA = (0.5 + 0.5 * sin(uTime * 1.7 + aSeed * 3.0)) * smoothstep(0.6, 2.0, -mv.z);
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() { vec2 d = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.0, length(d)); gl_FragColor = vec4(vec3(1.0, 0.8, 0.45) * a * vA * 0.9, 1.0); }`,
    });
    const pts = new THREE.Points(g, mat);
    pts.frustumCulled = false;
    pts.name = 'gi-motes';
    hall.add(pts);
    tickers.push((_dt, t) => { uniforms.uTime.value = t; });
  }

  // ---- Bake & finish -------------------------------------------------------------------
  const staticHall = new THREE.Group(); staticHall.name = 'gi-hall-static'; hall.add(staticHall);
  staticHall.add(...[...sb.build('gi-shell').children, ...db.build('gi-detail').children]);
  mergeStatic(staticHall, 'gi-hall-baked');
  inst.build(staticHall);
  const staticVest = new THREE.Group(); vest.add(staticVest);
  staticVest.add(...[...vb.build('gi-vest').children]);
  mergeStatic(vest, 'gi-vest-baked');
  const staticCave = new THREE.Group(); cave.add(staticCave);
  staticCave.add(...[...cb.build('gi-cave').children]);
  mergeStatic(staticCave, 'gi-cave-baked');
  // Shadows: only the shell (walls & ceiling) casts; everything receives.
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.receiveShadow = true;
    m.castShadow = m.material === shell || m.material === rock;
  });
  // Instances from the shared collector go in the hall except those clearly in the vestibule/cave;
  // LocalInstances builds one mesh per kind into staticHall — fine: the vestibule is always shown with it.

  const inv = new THREE.Matrix4();
  const animators: Animator[] = [{ update(dt, t) { now = t; for (const f of tickers) f(dt, t); } }];
  let silver = 0;
  return {
    group,
    room: {
      floor: FY,
      ceiling: CEIL,
      rects: [
        { x0: -VX + 0.05, x1: VX - 0.05, z0: VZ1 + 0.05, z1: VZ0 - 0.02 },              // vestibule
        { x0: -IDW + 0.05, x1: IDW - 0.05, z0: -IW - 0.25, z1: VZ1 + 0.3 },              // silver doorway
        { x0: -HX + 0.05, x1: HX - 0.05, z0: HZ1 + 0.05, z1: HZ0 - 0.05 },               // hall
        { x0: DOOR_X - 0.95, x1: DOOR_X + 0.95, z0: CZ0 - 0.3, z1: HZ1 + 0.3 },          // cave doorway
        { x0: CX0 + 0.3, x1: CX1 - 0.3, z0: RAMP_Z + 0.25, z1: CZ0 },                     // cave landing
      ],
      doorRects: [{ x0: -1.6, x1: 1.6, z0: VZ0 - 0.4, z1: 0.6 }],
      blockers,
      circles,
    },
    interactables,
    lights,
    animators,
    door: { center: V3(0, FY, -1.1), leaves: o.leaves },
    collectibles: 0,
    look(camera) {
      inv.copy(group.matrixWorld).invert();
      camLocal.copy(camera.position).applyMatrix4(inv);
      camLocal.y -= 1.6; // feet-ish, for goblin gaze
      const inside = camLocal.z < -0.3 && Math.abs(camLocal.x) < 8;
      const leafOpen = (o.leaves[0]?.rotation.y ?? 0) > 0.03;
      vestOn = inside || leafOpen ? 1 : 0;
      const hallVis = camLocal.z < -2.0 || (leafOpen && camLocal.z < 14);
      hall.visible = hallVis; hallOn = hallVis ? 1 : 0;
      const caveVis = camLocal.z < -15;
      cave.visible = caveVis; caveOn = caveVis ? 1 : 0;
      vest.visible = vestOn > 0 || hallVis;
      // silver doors swing as you approach (either side)
      const d = Math.hypot(camLocal.x, camLocal.z + IW);
      const want = d < 3.4 ? 1 : 0;
      silver += (want - silver) * 0.06;
      const e = smooth(silver);
      silverLeaves[0].rotation.y = 1.5 * e;
      silverLeaves[1].rotation.y = -1.5 * e;
    },
  };
}
