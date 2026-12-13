/**
 * The walk-in shop of Whiskerwood's creature emporium: cramped, noisy and cheerful.
 *
 * Room (shop-local metres): x ∈ [−2.45, 2.45], z ∈ [−7.7, −2.15], entered
 * through a central vestibule. Honey floorboards, sunny striped paper over
 * emerald matchboard, two brass lanterns and a pair of singing birdcages.
 *
 * Fixtures: a wall of stacked wooden cages (rats, toads, kittens, ravens,
 * puffballs, a running wheel and one cage of nothing but blinking eyes), a
 * brass-edged aquarium and a terrarium of tortoises with glowing jewelled
 * shells, a raven branch, a wicker pen full of purple and pink puffballs, a
 * lily-pad basin with fat toads, a counter with a ginger cat, a carpeted
 * cat tree and a crate of something lumpy that will not keep still.
 *
 * Every creature here is an original, stylised design.
 *
 * Things to do (cast at them with the wand):
 *  1  Puffball pen — squeak, hum and roll round the pen
 *  2  Big toad — croaks (throat sac) and hops between the pads
 *  3  Ginger cat — sits up, meows, swishes its tail
 *  4  Black cat on the cat tree — the same, from up high
 *  5  Raven — caws, bobs and tilts its head
 *  6  Aquarium — the fish dart about in a burst of bubbles
 *  7  Tortoise terrarium — the shells flare through every colour
 *  8  Lumpy crate — jumps, the lid pops, something peeks out
 *  9  Cage wall — a chorus from every cage, and the wheel spins
 * 10  Birdcages — the canaries hop and whistle
 *  ★  Golden Ducks hidden around the shop
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeometryBucket, PROFILES, extrudeProfile, type Kit } from '../../architecture/kit';
import type { SeededRandom } from '../../core/random';
import type { InteractionFx, SfxName, ShopInterior } from '../interior';
import { C, V3, Room, at, merge, boardsTexture, canvasTexture, fuzzBall, lathe, matchboardTexture, stripeTexture, weaveTexture, type RoomDims, type Run } from './roomKit';

// ---- Vertex-coloured critters: every creature is one material, one draw per moving part -----------

const paint = (g: THREE.BufferGeometry, hex: number): THREE.BufferGeometry => {
  const o = g.index ? g.toNonIndexed() : g;
  const n = o.getAttribute('position').count, c = new THREE.Color(hex), a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  o.setAttribute('color', new THREE.BufferAttribute(a, 3));
  for (const name of Object.keys(o.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) o.deleteAttribute(name);
  if (!o.getAttribute('uv')) o.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  o.clearGroups();
  return o;
};

/** Collects coloured parts (each with an optional transform) and merges them keeping vertex colours. */
class Sculpt {
  readonly parts: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, hex: number, x = 0, y = 0, z = 0, rot?: THREE.Euler): this {
    const p = paint(g, hex);
    if (rot) p.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(rot));
    p.translate(x, y, z);
    this.parts.push(p);
    return this;
  }
  /** Append another sculpt's parts under a transform. */
  put(s: Sculpt | THREE.BufferGeometry, m: THREE.Matrix4): this {
    const gs = s instanceof Sculpt ? s.parts : [s];
    for (const g of gs) this.parts.push(g.clone().applyMatrix4(m));
    return this;
  }
  build(): THREE.BufferGeometry { const g = mergeGeometries(this.parts)!; g.computeBoundingSphere(); return g; }
}

const sph = (r: number, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h);
const M4 = (x: number, y: number, z: number, ry = 0, s = 1, rx = 0, rz = 0) => new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V3(s, s, s));

interface Creature { body: Sculpt; head?: { s: Sculpt; pivot: THREE.Vector3 }; tail?: { s: Sculpt; pivot: THREE.Vector3 }; sac?: { s: Sculpt; pivot: THREE.Vector3 } }

/** Flatten a creature into one sculpt (for static placement). */
function whole(c: Creature): Sculpt {
  const s = new Sculpt();
  s.put(c.body, new THREE.Matrix4());
  for (const p of [c.head, c.tail, c.sac]) if (p) s.put(p.s, new THREE.Matrix4().makeTranslation(p.pivot.x, p.pivot.y, p.pivot.z));
  return s;
}

/** A loafing cat facing +Z. */
function cat(main: number, bib: number, eye: number, stripes?: number): Creature {
  const body = new Sculpt()
    .add(sph(0.13, 22, 16).scale(0.85, 0.68, 1.35), main, 0, 0.088, 0)
    .add(sph(0.07).scale(1, 1, 0.6), bib, 0, 0.078, 0.145)
    .add(sph(0.032).scale(1, 0.6, 1.3), bib, -0.05, 0.02, 0.17)
    .add(sph(0.032).scale(1, 0.6, 1.3), bib, 0.05, 0.02, 0.17);
  if (stripes !== undefined) for (const z of [-0.09, -0.035, 0.02, 0.075]) {
    const f = Math.sqrt(1 - (z / 0.1755) ** 2);
    body.add(new THREE.TorusGeometry(0.111 * f, 0.008, 6, 18, Math.PI * 0.9).scale(1, 0.8, 1), stripes, 0, 0.088, z, new THREE.Euler(0, 0, Math.PI * 0.05));
  }
  const head = new Sculpt()
    .add(sph(0.085, 22, 16).scale(1.08, 0.92, 0.95), main, 0, 0.04, 0.04)
    .add(sph(0.03), bib, -0.02, 0.012, 0.105)
    .add(sph(0.03), bib, 0.02, 0.012, 0.105)
    .add(sph(0.012), 0xf08aa0, 0, 0.032, 0.13);
  for (const sx of [-1, 1]) {
    head.add(new THREE.ConeGeometry(0.034, 0.075, 10), main, sx * 0.05, 0.115, 0.03, new THREE.Euler(0, 0, -sx * 0.35))
      .add(new THREE.ConeGeometry(0.02, 0.05, 8).scale(1, 1, 0.5), 0xf0a0b0, sx * 0.049, 0.11, 0.045, new THREE.Euler(0, 0, -sx * 0.35))
      .add(sph(0.018).scale(1, 1.15, 0.6), eye, sx * 0.034, 0.056, 0.104)
      .add(sph(0.009).scale(0.5, 1.25, 0.5), 0x101010, sx * 0.034, 0.056, 0.114)
      .add(sph(0.004, 8, 6), 0xffffff, sx * 0.03, 0.066, 0.116);
    for (const dy of [-0.006, 0.006]) head.add(new THREE.CylinderGeometry(0.0016, 0.0016, 0.08, 4), 0xf4f0e8, sx * 0.06, 0.02 + dy, 0.11, new THREE.Euler(0, sx * 0.25, Math.PI / 2 + sx * dy * 20));
  }
  const tc = new THREE.CatmullRomCurve3([V3(0, 0, 0), V3(0.08, -0.02, -0.06), V3(0.17, -0.03, 0.0), V3(0.2, -0.035, 0.13)]);
  const tail = new Sculpt().add(new THREE.TubeGeometry(tc, 16, 0.022, 8, false), main).add(sph(0.022), stripes ?? main, 0.2, -0.035, 0.13);
  return { body, head: { s: head, pivot: V3(0, 0.15, 0.13) }, tail: { s: tail, pivot: V3(0, 0.05, -0.15) } };
}

/** A perched raven facing +Z (blue-black with an amber eye). */
function raven(): Creature {
  const k = 0x262a3a, sheen = 0x34406a;
  const body = new Sculpt()
    .add(sph(0.09, 20, 14).scale(0.78, 0.82, 1.45), k, 0, 0.13, 0, new THREE.Euler(-0.55, 0, 0))
    .add(new THREE.ConeGeometry(0.05, 0.18, 8).scale(1.5, 1, 0.3), k, 0, 0.07, -0.15, new THREE.Euler(Math.PI / 2 - 0.5, 0, 0));
  for (const sx of [-1, 1]) {
    body.add(sph(0.08, 14, 10).scale(0.3, 0.7, 1.5), sheen, sx * 0.058, 0.13, -0.02, new THREE.Euler(-0.5, 0, 0))
      .add(new THREE.CylinderGeometry(0.006, 0.006, 0.07, 6), 0x3a3a3a, sx * 0.025, 0.035, 0.02)
      .add(sph(0.012).scale(1, 0.4, 1.8), 0x3a3a3a, sx * 0.025, 0.004, 0.03);
  }
  const head = new Sculpt()
    .add(sph(0.055, 18, 14), k, 0, 0.02, 0.01)
    .add(new THREE.ConeGeometry(0.018, 0.085, 10), 0x4a4650, 0, 0.012, 0.085, new THREE.Euler(Math.PI / 2, 0, 0))
    .add(new THREE.ConeGeometry(0.02, 0.05, 8), k, 0, 0.07, -0.01, new THREE.Euler(-0.6, 0, 0));
  for (const sx of [-1, 1]) head.add(sph(0.013), 0xffb030, sx * 0.034, 0.03, 0.04).add(sph(0.0065, 8, 6), 0x101010, sx * 0.039, 0.032, 0.048).add(sph(0.0025, 6, 4), 0xffffff, sx * 0.036, 0.037, 0.05);
  return { body, head: { s: head, pivot: V3(0, 0.21, 0.07) } };
}

/** A fat, cheerful toad facing +Z. */
function toad(main: number, spots: number): Creature {
  const body = new Sculpt()
    .add(sph(0.1, 22, 16).scale(1.2, 0.72, 1.05), main, 0, 0.072, 0)
    .add(sph(0.095, 18, 12).scale(1.1, 0.55, 0.95), 0xeadc94, 0, 0.05, 0.02);
  for (const sx of [-1, 1]) {
    body.add(sph(0.05).scale(1, 0.55, 1.5), main, sx * 0.1, 0.03, -0.03)
      .add(new THREE.CylinderGeometry(0.014, 0.016, 0.06, 8), main, sx * 0.066, 0.03, 0.08, new THREE.Euler(0, 0, sx * 0.3))
      .add(sph(0.022).scale(1.4, 0.4, 1.2), main, sx * 0.075, 0.006, 0.1)
      .add(sph(0.024).scale(1.4, 0.4, 1.3), main, sx * 0.13, 0.006, 0.03)
      .add(sph(0.038), main, sx * 0.055, 0.128, 0.05)
      .add(sph(0.03), 0xf2c030, sx * 0.06, 0.136, 0.067)
      .add(sph(0.014).scale(1.6, 0.6, 0.5), 0x101010, sx * 0.064, 0.139, 0.094)
      .add(sph(0.005, 6, 4), 0xffffff, sx * 0.058, 0.149, 0.094);
  }
  for (const [x, z, s] of [[0.04, -0.02, 1], [-0.05, 0.01, 0.8], [0.0, -0.07, 1.1], [-0.07, -0.06, 0.7], [0.08, -0.07, 0.8]]) body.add(sph(0.018 * s, 10, 6).scale(1, 0.35, 1), spots, x, 0.07 + 0.072 * 0.72 * Math.sqrt(Math.max(0, 1 - (x / 0.12) ** 2 - (z / 0.105) ** 2)) - 0.004, z);
  const sac = new Sculpt().add(sph(0.04).scale(1.2, 0.9, 0.9), 0xf0e2a0);
  return { body, sac: { s: sac, pivot: V3(0, 0.045, 0.085) } };
}

/** A small rat facing +Z. */
function rat(main: number): THREE.BufferGeometry {
  const tc = new THREE.CatmullRomCurve3([V3(0, 0.03, -0.06), V3(0.04, 0.01, -0.14), V3(0.0, 0.006, -0.21), V3(-0.05, 0.006, -0.24)]);
  const s = new Sculpt()
    .add(sph(0.05).scale(0.85, 0.7, 1.5), main, 0, 0.038, 0)
    .add(new THREE.ConeGeometry(0.034, 0.08, 12), main, 0, 0.042, 0.09, new THREE.Euler(Math.PI / 2, 0, 0))
    .add(sph(0.008), 0xf08aa0, 0, 0.042, 0.13)
    .add(new THREE.TubeGeometry(tc, 10, 0.006, 5, false), 0xe8a0a8);
  for (const sx of [-1, 1]) s.add(sph(0.018).scale(1, 1, 0.35), 0xf0a0b0, sx * 0.022, 0.072, 0.07).add(sph(0.007, 8, 6), 0x101010, sx * 0.018, 0.056, 0.098);
  return s.build();
}

/** Tortoise body (the jewelled shell is a separate glowing material). */
function tortoiseBody(): Sculpt {
  const s = new Sculpt()
    .add(new THREE.TorusGeometry(0.12, 0.012, 6, 28).scale(1, 1.15, 1), 0x6a5030, 0, 0.042, 0, new THREE.Euler(Math.PI / 2, 0, 0))
    .add(new THREE.CylinderGeometry(0.118, 0.118, 0.014, 24).scale(1, 1, 1.15), 0xb8a070, 0, 0.038, 0)
    .add(new THREE.CylinderGeometry(0.018, 0.022, 0.07, 8), 0x8aa86a, 0, 0.05, 0.14, new THREE.Euler(1.2, 0, 0))
    .add(sph(0.036).scale(1, 0.85, 1.2), 0x8aa86a, 0, 0.062, 0.175)
    .add(new THREE.ConeGeometry(0.014, 0.04, 6), 0x8aa86a, 0, 0.03, -0.15, new THREE.Euler(-Math.PI / 2 - 0.3, 0, 0));
  for (const sx of [-1, 1]) {
    s.add(sph(0.007, 8, 6), 0x101010, sx * 0.024, 0.072, 0.2);
    for (const sz of [-1, 1]) s.add(new THREE.CylinderGeometry(0.022, 0.026, 0.05, 8), 0x8aa86a, sx * 0.085, 0.025, sz * 0.085);
  }
  return s;
}

/** Glowing jewelled shell plates: base colour map + a seams/gems emissive map. */
function shellTextures(): [THREE.CanvasTexture, THREE.CanvasTexture] {
  const S = 256;
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return [c, c.getContext('2d')!] as const; };
  const [ca, a] = mk(), [cb, b] = mk();
  a.fillStyle = '#2a5a3a'; a.fillRect(0, 0, S, S);
  b.fillStyle = '#000'; b.fillRect(0, 0, S, S);
  const hex = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => { g.beginPath(); for (let k = 0; k < 6; k++) { const t = (k / 6) * Math.PI * 2 + Math.PI / 6; g.lineTo(x + r * Math.cos(t), y + r * Math.sin(t)); } g.closePath(); };
  const r = S / 8;
  for (let j = -1; j < 7; j++) for (let i = -1; i < 9; i++) {
    const x = i * r * Math.sqrt(3) * 0.5 * 2 * 0.5 * 2 / 1.0 * 0.5 + (j % 2 ? r * 0.866 : 0) + i * r * 0.866, y = j * r * 1.5;
    hex(a, x, y, r * 0.9); a.fillStyle = ['#2e6a44', '#3a7a4a', '#24604a', '#36704e'][(i + j * 3 + 8) % 4]; a.fill();
    hex(a, x, y, r * 0.5); a.fillStyle = 'rgba(255,240,200,0.12)'; a.fill();
    hex(b, x, y, r * 0.95); b.strokeStyle = '#fff'; b.lineWidth = 3; b.stroke();
    hex(b, x, y, r * 0.32); b.fillStyle = 'rgba(255,255,255,0.75)'; b.fill();
  }
  return [canvasTexture(ca), canvasTexture(cb, true, false)];
}

/** Basket-weave wicker. */
function wickerTexture(): THREE.CanvasTexture {
  const S = 128, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = '#9a6a30'; g.fillRect(0, 0, S, S);
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    const x = i * 16, y = j * 16, v = (i + j) % 2;
    const gr = v ? g.createLinearGradient(x, 0, x + 16, 0) : g.createLinearGradient(0, y, 0, y + 16);
    gr.addColorStop(0, '#a8763a'); gr.addColorStop(0.5, '#e8b870'); gr.addColorStop(1, '#a8763a');
    g.fillStyle = gr; g.fillRect(x + 1, y + 1, 14, 14);
  }
  return canvasTexture(c);
}

/** Flip a geometry inside out (normals and winding). */
function inward(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  const idx = g.getIndex();
  if (idx) for (let i = 0; i < idx.count; i += 3) { const t = idx.getX(i + 1); idx.setX(i + 1, idx.getX(i + 2)); idx.setX(i + 2, t); }
  return g;
}

export function buildMenagerieInterior(kit: Kit, rng: SeededRandom, doorLeaves: THREE.Object3D[], dims: RoomDims): ShopInterior {
  const M = kit.mats;
  const room = new Room(kit, 'menagerie-interior', dims);
  const { ZB, ZP, FL, CY } = dims;
  let tortoiseCageShells: THREE.Matrix4[] = [];
  let branchY = 0, branchZ = 0;

  // ---- Materials ------------------------------------------------------------------------------
  const warm = (key: string, base: THREE.Material, color: number, e: number, eCol = 0xffd0a0) => M.memo(`mn-${key}`, () => {
    const m = (base as THREE.MeshStandardMaterial).clone(); m.color.set(color); m.emissive = new THREE.Color(eCol); m.emissiveMap = m.map; m.emissiveIntensity = e; m.name = `mn-${key}`; return m;
  }) as THREE.MeshStandardMaterial;
  const plain = (key: string, color: number, o: { e?: number; rough?: number; metal?: number; side?: THREE.Side } = {}) => M.memo(`mn-${key}`, () => new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.75, metalness: o.metal ?? 0, emissive: color, emissiveIntensity: o.e ?? 0.1, side: o.side ?? THREE.FrontSide })) as THREE.MeshStandardMaterial;
  const oak = warm('oak', M.get('oak'), 0xc08a58, 0.14), pine = warm('pine', M.get('oak'), 0xf0c890, 0.16);
  const emerald = warm('emerald', M.get('paint-emerald'), 0x3a9a64, 0.2, 0x2a7a4a);
  const brass = M.get('brass');
  const floorMat = new THREE.MeshStandardMaterial({ map: boardsTexture('menagerie-boards', 0xb8803e), roughness: 0.7, emissive: 0xffc890, emissiveIntensity: 0.07 });
  floorMat.emissiveMap = floorMat.map; floorMat.name = 'mn-floor';
  const paper = M.memo('mn-paper', () => { const t = stripeTexture('#f8e6a8', '#eecb78', 12); const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffe0b0, emissiveIntensity: 0.14, roughness: 0.85 }); m.name = 'mn-paper'; return m; });
  const wains = M.memo('mn-wainscot', () => { const t = matchboardTexture('mn-wainscot', '#2f8a5a'); const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0x80ffc0, emissiveIntensity: 0.1, roughness: 0.6 }); m.name = 'mn-wainscot'; return m; });
  const ceil = warm('ceiling', M.get('plaster'), 0xf4e0c0, 0.14, 0xffd8a8);
  const cream = warm('cream', M.get('paint-cream'), 0xfff0d8, 0.12);
  const straw = M.memo('mn-straw', () => { const t = weaveTexture('mn-straw'); const m = new THREE.MeshStandardMaterial({ map: t, color: 0xf0c860, roughness: 0.95, emissive: 0x6a4a10, emissiveIntensity: 0.25 }); m.name = 'mn-straw'; return m; });
  const glass = plain('glass', 0xe8fff8, { e: 0.05, rough: 0.05 });
  glass.transparent = true; glass.opacity = 0.14; glass.depthWrite = false; glass.side = THREE.DoubleSide;
  const water = plain('water', 0x50d8d0, { e: 0.55, rough: 0.1 });
  water.emissive.set(0x1890a0); water.transparent = true; water.opacity = 0.42; water.depthWrite = false;
  const critterBase = M.memo('mn-critter', () => {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.6, emissive: new THREE.Color(1, 0.9, 0.8).multiplyScalar(0.28) });
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= diffuseColor.rgb;'); };
    m.customProgramCacheKey = () => 'mn-critter-tint';
    m.name = 'mn-critter';
    return m;
  }) as THREE.MeshStandardMaterial;
  const critter = critterBase;
  const glowEye = M.glow(0xffd84a, 3.2);

  room.shell({
    floor: floorMat, floorTile: 2.0, paper, paperTile: 1.2, wainscot: wains, panel: wains, dado: 1.0,
    rail: oak, skirting: emerald, cornice: cream, ceiling: ceil, ceilingTile: 1.5, partition: emerald, pictureRail: oak,
  });
  const rLeft = room.walls.left!, rBack = room.walls.back!, rRight = room.walls.right!, rPartL = room.walls.partL!, rPartR = room.walls.partR!;
  const inst = room.inst;
  const staticCritters = new Sculpt();
  const placeStatic = (c: Creature | THREE.BufferGeometry | Sculpt, m: THREE.Matrix4) => {
    if (c instanceof THREE.BufferGeometry) staticCritters.put(c, m);
    else staticCritters.put(c instanceof Sculpt ? c : whole(c), m);
  };
  /** A run-local transform: position at (u, y, v) on the run, facing into the room (+v) turned by `yaw`. */
  // (run-local +Z is "into the room"; creatures face +Z, so facing the room is yaw = r.phi)
  const onRun = (r: Run, u: number, y: number, v: number, yaw = 0, s = 1) => { const p = at(r, u, y, v); return M4(p.x, p.y, p.z, r.phi + yaw, s); };
  const say = (fx: InteractionFx, text: string, col = 'rgba(255,236,190,0.9)') => fx.toast(text, col);

  // ---- 1. Puffballs (pen + cage dwellers) share one instanced mesh --------------------------------
  const puffMat = M.displayFrom('mn-puff', M.memo('mn-puff-base', () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 })), 0.6);
  const puffCols = [0xc070ff, 0xff7ac8, 0xa060f0, 0xff9ae0, 0xd890ff, 0xff60b0];
  interface Puff { home: THREE.Vector3; s: number; ph: number; yaw: number; pen: boolean; a: number; rr: number }
  const puffs: Puff[] = [];

  // ---- Left wall: stacked cages -----------------------------------------------------------------
  const CW = 0.72, NCAGE = 5, TIER = 0.56, D = 0.56, PL = 0.22, U0 = 0.2;
  const cageTop = FL + PL + 3 * TIER;
  const capTop = cageTop + 0.075;
  const eyePairs: THREE.Object3D[] = [];
  let wheel: THREE.Object3D | null = null, runner: THREE.Object3D | null = null;
  {
    const r = rLeft, L = CW * NCAGE;
    const b = new GeometryBucket();
    b.box(emerald, L + 0.04, PL, D + 0.02, 0.012, { x: U0 + L / 2, y: FL + PL / 2, z: (D + 0.02) / 2 });
    b.box(oak, L, 3 * TIER, 0.02, 0.004, { x: U0 + L / 2, y: FL + PL + 1.5 * TIER, z: 0.06 }); // proud of the wainscot
    for (let k = 0; k <= 3; k++) b.box(oak, L + 0.04, 0.03, D, 0.006, { x: U0 + L / 2, y: FL + PL + k * TIER + (k === 0 ? 0.015 : k === 3 ? -0.015 : 0), z: D / 2 });
    for (let i = 0; i <= NCAGE; i++) b.box(oak, 0.03, 3 * TIER, D, 0.006, { x: U0 + i * CW + (i === 0 ? 0.015 : i === NCAGE ? -0.015 : 0), y: FL + PL + 1.5 * TIER, z: D / 2 });
    b.box(cream, L + 0.08, 0.05, D + 0.04, 0.012, { x: U0 + L / 2, y: cageTop + 0.025, z: (D + 0.04) / 2 });
    b.box(oak, L + 0.1, 0.025, D + 0.06, 0.008, { x: U0 + L / 2, y: cageTop + 0.0625, z: (D + 0.06) / 2 });
    inst.define('bar', new THREE.CylinderGeometry(0.005, 0.005, 1, 6), M.display('brass', 0.3));
    for (let k = 0; k < 3; k++) {
      const y0 = FL + PL + k * TIER + 0.015, h = TIER - 0.03;
      b.box(brass, L, 0.018, 0.018, 0.004, { x: U0 + L / 2, y: y0 + 0.03, z: D - 0.03 });
      b.box(brass, L, 0.018, 0.018, 0.004, { x: U0 + L / 2, y: y0 + h - 0.03, z: D - 0.03 });
      for (let i = 0; i < NCAGE; i++) {
        b.box(straw, CW - 0.05, 0.012, D - 0.08, 0.003, { x: U0 + i * CW + CW / 2, y: y0 + 0.006 + 0.002, z: D / 2 - 0.01 });
        for (let j = 1; j < 15; j++) {
          const p = at(r, U0 + i * CW + (j * CW) / 15, y0 + h / 2, D - 0.03);
          inst.put('bar', p.x, p.y, p.z, { x: 1, y: h, z: 1 });
        }
        // little brass name plate
        b.box(brass, 0.12, 0.035, 0.006, 0.002, { x: U0 + i * CW + CW / 2, y: y0 + 0.03, z: D - 0.017 });
      }
    }
    const g = b.build('cage-wall');
    g.applyMatrix4(r.m);
    room.staticG.add(g);
    room.blockers.push({ x0: room.xl(ZP) - 0.1, x1: room.xl(ZP) + D + 0.05, z0: ZP - U0 - L - 0.05, z1: ZP - U0 + 0.05 });

    // Occupants
    const plan: string[][] = [
      ['rats', 'toads', 'eyes', 'tortoise', 'puffs'],
      ['kitten', 'wheel', 'puffs', 'raven', 'toads'],
      ['raven', 'puffs', 'rats', 'kitten2', 'eyes'],
    ];
    const tortShellParts: THREE.Matrix4[] = [];
    for (let k = 0; k < 3; k++) for (let i = 0; i < NCAGE; i++) {
      const y = FL + PL + k * TIER + 0.022, u = U0 + i * CW + CW / 2, v = D / 2 - 0.02;
      switch (plan[k][i]) {
        case 'rats':
          placeStatic(rat(0xf2ece4), onRun(r, u - 0.12, y, v, 0.6));
          placeStatic(rat(0x9a8a7a), onRun(r, u + 0.13, y, v + 0.05, -0.9));
          break;
        case 'toads':
          placeStatic(toad(0x7aa040, 0x4a7020), onRun(r, u - 0.1, y, v, 0.3, 0.9));
          placeStatic(toad(0xc08a3a, 0x8a5a20), onRun(r, u + 0.16, y, v - 0.05, -0.4, 0.7));
          break;
        case 'kitten':
          placeStatic(cat(0xf0a050, 0xfff0e0, 0x70d070, 0xd07830), onRun(r, u, y, v, 0.15, 0.8));
          break;
        case 'kitten2':
          placeStatic(cat(0xe8e4e0, 0xffffff, 0x60b0ff, 0x9a9aa0), onRun(r, u, y, v, -0.25, 0.75));
          break;
        case 'raven': {
          placeStatic(new Sculpt().add(new THREE.CylinderGeometry(0.012, 0.012, CW - 0.08, 8), 0x8a5a30, 0, 0.16, 0, new THREE.Euler(0, 0, Math.PI / 2)), onRun(r, u, y, v));
          placeStatic(raven(), onRun(r, u, y + 0.17, v - 0.02, k === 1 ? 0.4 : -0.3, 0.9));
          break;
        }
        case 'tortoise':
          tortShellParts.push(onRun(r, u, y + 0.004, v, 0.5, 0.75));
          placeStatic(tortoiseBody(), onRun(r, u, y + 0.004, v, 0.5, 0.75));
          break;
        case 'puffs':
          for (let n = 0; n < 2; n++) {
            const s = rng.range(0.85, 1.05);
            const p = at(r, u + (n ? 0.14 : -0.14), y + 0.085 * s, v + (n ? 0.04 : -0.03));
            puffs.push({ home: p, s, ph: rng.range(0, 6.28), yaw: r.phi + rng.range(-0.4, 0.4), pen: false, a: 0, rr: 0 });
          }
          break;
        case 'eyes': {
          const g = room.dyn(`eyes-${k}-${i}`);
          const p = at(r, u, y + 0.16, 0.27);
          g.position.copy(p); g.rotation.y = r.phi;
          room.mesh(merge(sph(0.02, 12, 8).scale(1, 1.2, 0.5).translate(-0.04, 0, 0), sph(0.02, 12, 8).scale(1, 1.2, 0.5).translate(0.04, 0, 0)), glowEye, g);
          // a shy dark shape behind them
          const q = at(r, u, y + 0.13, 0.17);
          staticCritters.put(paint(fuzzBall(0.1, 7 + i, 2).scale(1.3, 1, 1), 0x2a1a3a), M4(q.x, q.y, q.z, r.phi));
          eyePairs.push(g);
          break;
        }
        case 'wheel': {
          const g = room.dyn('rat-wheel');
          const p = at(r, u, y + 0.2, v);
          g.position.copy(p); g.rotation.y = r.phi; // the wheel faces the room
          const wb = new GeometryBucket();
          wb.add(brass, new THREE.TorusGeometry(0.17, 0.008, 6, 32));
          wb.add(brass, new THREE.TorusGeometry(0.17, 0.008, 6, 32), new THREE.Matrix4().makeTranslation(0, 0, 0.1));
          for (let s = 0; s < 18; s++) { const a = (s / 18) * Math.PI * 2; wb.add(brass, new THREE.CylinderGeometry(0.004, 0.004, 0.1, 4).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0.05)); }
          for (let s = 0; s < 6; s++) { const a = (s / 6) * Math.PI * 2; wb.add(brass, new THREE.CylinderGeometry(0.004, 0.004, 0.17, 4).rotateZ(a + Math.PI / 2).translate(Math.cos(a) * 0.085, Math.sin(a) * 0.085, 0)); }
          const w = wb.build('wheel');
          g.add(w);
          wheel = w;
          staticCritters.put(new Sculpt().add(new THREE.CylinderGeometry(0.015, 0.02, 0.2, 8), 0x8a6a3a, 0, -0.1, -0.02).add(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 6), 0x8a6a3a, 0, 0, 0.0, new THREE.Euler(Math.PI / 2, 0, 0)), M4(p.x, p.y, p.z, r.phi));
          const rr = new THREE.Mesh(rat(0xd8c8b0), critter);
          rr.position.set(0, -0.165, 0.05);
          rr.rotation.y = Math.PI / 2;
          const rg = new THREE.Group(); rg.add(rr); g.add(rg);
          runner = rr;
          break;
        }
      }
    }
    // The glowing-shelled tortoise in the cage shares the terrarium's shell material (added below).
    tortoiseCageShells = tortShellParts;
    // Cat asleep on top of the stack, and a seed sack or two
    placeStatic(cat(0x6a5a50, 0xe8dcc8, 0xd0e060, 0x4a3a30), onRun(r, U0 + 3.7 * CW, capTop, D / 2, 0.9, 1.0));
    room.proxy(room.dyn('cage-hit'), new THREE.BoxGeometry(0.2, 3 * TIER, L), room.xl(ZP) + D - 0.05, FL + PL + 1.5 * TIER, ZP - U0 - L / 2);
  }

  // Seed sacks in the left back corner
  {
    const sack = lathe([[0, 0], [0.16, 0], [0.2, 0.06], [0.21, 0.22], [0.17, 0.36], [0.07, 0.42], [0.06, 0.46], [0.09, 0.5], [0, 0.52]], 18);
    const sb = new GeometryBucket();
    const burlap = M.memo('mn-burlap', () => { const t = weaveTexture('mn-burlap'); const m = new THREE.MeshStandardMaterial({ map: t, color: 0xd8b078, roughness: 0.95, emissive: 0x5a3a10, emissiveIntensity: 0.25 }); m.name = 'mn-burlap'; return m; });
    const x0 = room.xl(-6.4);
    sb.add(burlap, sack.clone(), M4(x0 + 0.3, FL, -6.25, 0.4, 1.05));
    sb.add(burlap, sack.clone(), M4(x0 + 0.28, FL, -6.72, 1.2, 0.95));
    sb.add(burlap, sack.clone().rotateX(Math.PI / 2 - 0.25).translate(0, 0.21, 0), M4(x0 + 0.74, FL, -6.62, 0.5, 0.85));
    // spilled seeds and a scoop
    sb.add(brass, lathe([[0, 0], [0.05, 0], [0.06, 0.05], [0.055, 0.06], [0.045, 0.012], [0, 0.012]], 14), M4(x0 + 0.68, FL + 0.003, -6.12, 0));
    room.staticG.add(sb.build('sacks'));
    inst.define('seed', sph(1, 6, 4).scale(1, 0.6, 1.4), M.display('plaster', 0.35));
    for (let i = 0; i < 40; i++) { const a = rng.range(0, 6.28), d = rng.range(0, 0.22); inst.put('seed', x0 + 0.85 + Math.cos(a) * d, FL + 0.005, -6.15 + Math.sin(a) * d * 0.6, { x: 0.008, y: 0.008, z: 0.008 }, rng.pick([0xe8c070, 0xc89050, 0x8a6a3a]), [0, rng.range(0, 6), 0]); }
    room.blockers.push({ x0: x0 - 0.1, x1: x0 + 1.05, z0: -7.0, z1: -5.95 });
  }

  // ---- Back wall: aquarium + terrarium on a cabinet; raven branch above -------------------------
  const STAND_H = 0.75, STAND_D = 0.6;
  const aq = { x0: room.xl(ZB) + 0.35, x1: room.xl(ZB) + 1.75, h: 0.62 };
  const te = { x0: aq.x1 + 0.12, x1: aq.x1 + 1.42, h: 0.5 };
  const tankZ0 = ZB + 0.06, tankZ1 = ZB + STAND_D - 0.06, tankY = FL + STAND_H + 0.035;
  const fishData: { cx: number; cz: number; ax: number; az: number; y: number; ph: number; w: number }[] = [];
  let fish: THREE.InstancedMesh, bubbles: THREE.InstancedMesh;
  const NFISH = 9, NBUB = 14;
  const shellTex = shellTextures();
  const shellMat = M.memo('mn-shell', () => new THREE.MeshStandardMaterial({ map: shellTex[0], emissiveMap: shellTex[1], emissive: 0x60ffd0, emissiveIntensity: 0.9, roughness: 0.35, metalness: 0.1 })) as THREE.MeshStandardMaterial;
  {
    const b = new GeometryBucket();
    const sx0 = aq.x0 - 0.1, sx1 = te.x1 + 0.1, L = sx1 - sx0;
    b.box(emerald, L, STAND_H, STAND_D, 0.012, { x: (sx0 + sx1) / 2, y: FL + STAND_H / 2, z: ZB + STAND_D / 2 });
    b.box(oak, L + 0.05, 0.04, STAND_D + 0.04, 0.01, { x: (sx0 + sx1) / 2, y: FL + STAND_H + 0.015, z: ZB + STAND_D / 2 + 0.01 });
    const nd = 4;
    for (let i = 0; i < nd; i++) {
      const cx = sx0 + (L * (i + 0.5)) / nd;
      b.box(cream, L / nd - 0.08, STAND_H - 0.2, 0.02, 0.006, { x: cx, y: FL + STAND_H / 2 + 0.02, z: ZB + STAND_D + 0.004 });
      b.box(emerald, L / nd - 0.16, STAND_H - 0.28, 0.02, 0.006, { x: cx, y: FL + STAND_H / 2 + 0.02, z: ZB + STAND_D + 0.012 });
      b.add(brass, sph(0.014, 10, 8), new THREE.Matrix4().makeTranslation(cx + (i % 2 ? -1 : 1) * (L / nd / 2 - 0.09), FL + STAND_H / 2, ZB + STAND_D + 0.03));
    }
    // tanks: glass box + brass edges
    for (const t of [aq, te]) {
      const w = t.x1 - t.x0, d = tankZ1 - tankZ0, cx = (t.x0 + t.x1) / 2, cz = (tankZ0 + tankZ1) / 2;
      b.add(glass, new THREE.BoxGeometry(w, t.h, d), new THREE.Matrix4().makeTranslation(cx, tankY + t.h / 2, cz));
      const e = 0.018;
      for (const y of [tankY + e / 2, tankY + t.h - e / 2]) for (const z of [tankZ0, tankZ1]) b.box(brass, w + e, e, e, 0.003, { x: cx, y, z });
      for (const y of [tankY + e / 2, tankY + t.h - e / 2]) for (const x of [t.x0, t.x1]) b.box(brass, e, e, d + e, 0.003, { x, y, z: cz });
      for (const x of [t.x0, t.x1]) for (const z of [tankZ0, tankZ1]) b.box(brass, e, t.h, e, 0.003, { x, y: tankY + t.h / 2, z });
    }
    // aquarium: water, sand, weed, rocks, a little arch
    const aw = aq.x1 - aq.x0, ad = tankZ1 - tankZ0, acx = (aq.x0 + aq.x1) / 2, acz = (tankZ0 + tankZ1) / 2;
    const sand = warm('sand', M.get('plaster'), 0xf0d898, 0.2);
    b.box(sand, aw - 0.02, 0.05, ad - 0.02, 0.01, { x: acx, y: tankY + 0.025, z: acz });
    const wm = new THREE.Mesh(new THREE.BoxGeometry(aw - 0.02, aq.h - 0.11, ad - 0.02), water);
    wm.position.set(acx, tankY + 0.05 + (aq.h - 0.11) / 2, acz);
    wm.renderOrder = 1;
    room.dyn('aquarium-water').add(wm);
    b.add(M.get('paint-charcoal'), new THREE.TorusGeometry(0.08, 0.025, 8, 14, Math.PI), new THREE.Matrix4().makeTranslation(acx + 0.35, tankY + 0.05, acz + 0.04));
    inst.define('weed', new THREE.ConeGeometry(0.025, 1, 6), M.display('plaster', 0.45));
    inst.define('rock', new THREE.IcosahedronGeometry(1, 1), M.display('plaster', 0.2));
    for (let i = 0; i < 16; i++) {
      const x = aq.x0 + rng.range(0.06, aw - 0.06), z = tankZ0 + rng.range(0.05, 0.18);
      inst.put('weed', x, tankY + 0.05 + 0.12, z, { x: 1, y: rng.range(0.25, 0.42), z: 1 }, rng.pick([0x40b050, 0x60c060, 0x30a080]), [rng.range(-0.15, 0.15), 0, rng.range(-0.15, 0.15)]);
    }
    for (let i = 0; i < 9; i++) inst.put('rock', aq.x0 + rng.range(0.05, aw - 0.05), tankY + 0.05, tankZ0 + rng.range(0.05, ad - 0.05), { x: rng.range(0.025, 0.05), y: rng.range(0.02, 0.035), z: rng.range(0.025, 0.05) }, rng.pick([0xb0a0c0, 0xc0b090, 0x9a90b0]), [0, rng.range(0, 6), 0]);
    const fishGeo = merge(sph(1, 12, 8).scale(0.4, 0.75, 1), new THREE.ConeGeometry(0.6, 0.7, 6).scale(1, 1, 0.25).rotateX(-Math.PI / 2).translate(0, 0, -1.2));
    fishGeo.scale(0.022, 0.022, 0.022);
    fish = new THREE.InstancedMesh(fishGeo, M.displayFrom('mn-fish', M.memo('mn-fish-base', () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 })), 0.7), NFISH);
    for (let i = 0; i < NFISH; i++) {
      fish.setColorAt(i, C(rng.pick([0xff8a20, 0xffc020, 0x40a0ff, 0xff60a0, 0xff5030])));
      fishData.push({ cx: acx + rng.range(-0.15, 0.15), cz: acz, ax: aw / 2 - 0.12 - rng.range(0, 0.15), az: ad / 2 - 0.08, y: tankY + rng.range(0.15, aq.h - 0.14), ph: rng.range(0, 6.28), w: rng.range(0.35, 0.6) * (rng.chance(0.5) ? 1 : -1) });
    }
    fish.frustumCulled = false;
    room.dyn('fish').add(fish);
    bubbles = new THREE.InstancedMesh(sph(1, 8, 6), M.glow(0xd0fff8, 0.6), NBUB);
    bubbles.frustumCulled = false;
    bubbles.renderOrder = 2;
    room.dyn('bubbles').add(bubbles);
    // terrarium: moss bank, a log, a water dish, three tortoises with jewelled shells
    const tw = te.x1 - te.x0, tcx = (te.x0 + te.x1) / 2, tcz = (tankZ0 + tankZ1) / 2;
    const moss = warm('moss', M.get('plaster'), 0x6aa040, 0.25, 0x8aff60);
    b.box(moss, tw - 0.02, 0.05, ad - 0.02, 0.01, { x: tcx, y: tankY + 0.025, z: tcz });
    b.add(oak, new THREE.CylinderGeometry(0.04, 0.045, 0.5, 10).rotateZ(Math.PI / 2), M4(tcx - 0.2, tankY + 0.09, tankZ0 + 0.1, 0.15));
    b.add(brass, lathe([[0, 0], [0.08, 0], [0.09, 0.025], [0.08, 0.025], [0.07, 0.008], [0, 0.008]], 18), new THREE.Matrix4().makeTranslation(te.x1 - 0.16, tankY + 0.05, tankZ1 - 0.12));
    b.add(water, new THREE.CircleGeometry(0.075, 18).rotateX(-Math.PI / 2), new THREE.Matrix4().makeTranslation(te.x1 - 0.16, tankY + 0.071, tankZ1 - 0.12));
    const shellGeo = new THREE.SphereGeometry(0.12, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 1.15);
    const tSpots: [number, number, number][] = [[tcx - 0.3, tcz + 0.02, 0.6], [tcx + 0.05, tcz + 0.06, -0.5], [tcx + 0.33, tcz - 0.04, 2.6]];
    for (const [x, z, yaw] of tSpots) {
      const m = M4(x, tankY + 0.05, z, yaw, 0.85);
      placeStatic(tortoiseBody(), m);
      b.add(shellMat, shellGeo.clone().translate(0, 0.042, 0), m);
    }
    for (const m of tortoiseCageShells) b.add(shellMat, shellGeo.clone().translate(0, 0.042, 0), m);
    // raven branch on brass brackets
    const by = FL + 2.38, bz = ZB + 0.26;
    const branch = new THREE.CatmullRomCurve3([V3(aq.x0 - 0.15, by + 0.02, bz), V3(aq.x0 + 0.6, by - 0.03, bz + 0.03), V3(aq.x1 + 0.4, by + 0.02, bz - 0.02), V3(te.x1 - 0.1, by + 0.06, bz + 0.02), V3(te.x1 + 0.12, by + 0.12, bz)]);
    b.add(oak, new THREE.TubeGeometry(branch, 40, 0.028, 8, false));
    for (const x of [aq.x0 + 0.1, te.x1 - 0.25]) {
      b.box(brass, 0.025, 0.025, 0.26, 0.005, { x, y: by - 0.04, z: ZB + 0.13 });
      b.box(brass, 0.08, 0.14, 0.012, 0.003, { x, y: by - 0.04, z: ZB + 0.006 });
    }
    b.add(oak, new THREE.SphereGeometry(0.03, 10, 8), new THREE.Matrix4().makeTranslation(aq.x0 - 0.15, by + 0.02, bz));
    b.add(oak, new THREE.SphereGeometry(0.03, 10, 8), new THREE.Matrix4().makeTranslation(te.x1 + 0.12, by + 0.12, bz));
    room.staticG.add(b.build('tank-stand'));
    room.blockers.push({ x0: sx0 - 0.05, x1: sx1 + 0.05, z0: ZB, z1: ZB + STAND_D + 0.08 });
    // two static ravens on the branch (the third is the talker)
    placeStatic(raven(), M4(aq.x1 + 0.05, by + 0.028, bz + 0.02, 0.35));
    placeStatic(raven(), M4(te.x1 - 0.35, by + 0.065, bz, -0.5, 0.92));
    // sign over the tanks
    room.frame(rBack, (aq.x0 + te.x1) / 2 - room.xl(ZB) + 0.0, FL + 2.95, 1.3, 0.34, room.signMat('mn-tap', ['Kindly Do Not Tap the Glass'], { w: 512, h: 128, ground: '#f6ecd0', ink: '#2a5a3a', accent: '#c08a2a' }, 0.3), brass, 0.03);
    branchY = by; branchZ = bz;
  }

  // ---- The talking raven on the branch ----------------------------------------------------------
  {
    const rv = raven();
    const g = room.dyn('raven');
    g.position.set(aq.x0 + 0.35, branchY + 0.012, branchZ + 0.02);
    g.rotation.y = -0.25;
    room.mesh(rv.body.build(), critter, g);
    const hg = room.dyn('raven-head', g);
    hg.position.copy(rv.head!.pivot);
    room.mesh(rv.head!.s.build(), critter, hg);
    room.proxy(g, new THREE.BoxGeometry(0.25, 0.4, 0.35), 0, 0.17, 0);
    let t0 = -10;
    room.tick((_dt, t) => {
      const k = room.now - t0;
      const act = k > 0 && k < 2.4;
      hg.rotation.z = act ? 0.45 * Math.sin(k * 3.2) : 0.18 * Math.sin(t * 0.7) * (Math.sin(t * 0.23) > 0.3 ? 1 : 0);
      hg.rotation.x = act ? -0.3 * Math.abs(Math.sin(k * 9)) : 0.05 * Math.sin(t * 1.1);
      g.position.y = branchY + 0.012 + (act ? 0.03 * Math.abs(Math.sin(k * 6)) : 0);
      g.rotation.y = -0.25 + (act ? 0.3 * Math.sin(k * 2) : 0);
    });
    room.interactables.push({
      object: g, activate(fx) {
        t0 = room.now;
        const p = g.getWorldPosition(V3(0, 0, 0));
        fx.sound('caw', p);
        say(fx, 'The raven bobs, tilts its head and caws a cheerful hello.');
      },
    });
  }

  // ---- Right wall: counter with the ginger cat, supply shelves above ---------------------------
  const cu0 = (-5.9) - ZB, cu1 = (-3.2) - ZB, CD = 0.62, CH = 0.95;
  {
    const r = rRight, L = cu1 - cu0;
    const b = new GeometryBucket();
    b.box(emerald, L, CH - 0.05, CD - 0.04, 0.012, { x: cu0 + L / 2, y: FL + (CH - 0.05) / 2, z: (CD - 0.04) / 2 });
    b.box(oak, L + 0.06, 0.05, CD + 0.02, 0.012, { x: cu0 + L / 2, y: FL + CH - 0.025, z: (CD + 0.02) / 2 });
    const np = 4;
    for (let i = 0; i < np; i++) {
      const cx = cu0 + (L * (i + 0.5)) / np;
      b.box(cream, L / np - 0.1, CH - 0.32, 0.02, 0.006, { x: cx, y: FL + CH / 2 - 0.02, z: CD - 0.03 });
      b.box(emerald, L / np - 0.2, CH - 0.42, 0.02, 0.006, { x: cx, y: FL + CH / 2 - 0.02, z: CD - 0.022 });
    }
    b.box(oak, L, 0.08, 0.03, 0.006, { x: cu0 + L / 2, y: FL + 0.04, z: CD - 0.03 });
    // bell, ledger, treat jar, oil lamp (built straight in room space)
    const rb = new GeometryBucket();
    const top = FL + CH;
    const lp = (u: number, v: number) => at(r, u, top, v);
    { const p = lp(cu1 - 0.3, CD - 0.2); rb.add(brass, lathe([[0, 0], [0.05, 0], [0.05, 0.01], [0.035, 0.02], [0.04, 0.05], [0.03, 0.07], [0.008, 0.08], [0.01, 0.1], [0, 0.1]], 16), new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)); }
    { const p = lp(cu1 - 1.15, CD - 0.28); rb.add(M.tinted('leather', 0x8a2a2a, 'mn-ledger'), new THREE.BoxGeometry(0.32, 0.04, 0.24), M4(p.x, p.y + 0.02, p.z, r.phi + 0.2)); rb.add(cream, new THREE.BoxGeometry(0.3, 0.03, 0.225), M4(p.x, p.y + 0.0225, p.z, r.phi + 0.2).multiply(new THREE.Matrix4().makeTranslation(0.012, 0, 0))); }
    { // treat jar with colourful biscuits
      const p = lp(cu1 - 0.6, CD - 0.25);
      rb.add(glass, lathe([[0, 0], [0.09, 0], [0.1, 0.02], [0.1, 0.2], [0.07, 0.23], [0.075, 0.25], [0, 0.25]], 18), new THREE.Matrix4().makeTranslation(p.x, p.y, p.z));
      rb.add(brass, new THREE.CylinderGeometry(0.08, 0.08, 0.02, 16), new THREE.Matrix4().makeTranslation(p.x, p.y + 0.26, p.z));
      inst.define('treat', sph(1, 8, 6).scale(1, 0.5, 1), M.display('plaster', 0.4));
      for (let i = 0; i < 26; i++) { const a = rng.range(0, 6.28), d = rng.range(0, 0.07); inst.put('treat', p.x + Math.cos(a) * d, p.y + 0.02 + (i / 26) * 0.12 + rng.range(0, 0.02), p.z + Math.sin(a) * d, { x: 0.018, y: 0.018, z: 0.018 }, rng.pick([0xff7090, 0xffd040, 0x70d0ff, 0x90e070, 0xffa040]), [rng.range(-1, 1), rng.range(0, 6), rng.range(-1, 1)]); }
    }
    { // oil lamp (emissive glass chimney)
      const p = lp(cu0 + 0.2, CD - 0.42);
      rb.add(brass, lathe([[0, 0], [0.07, 0], [0.075, 0.015], [0.03, 0.03], [0.06, 0.09], [0.05, 0.12], [0.02, 0.13], [0, 0.13]], 16), new THREE.Matrix4().makeTranslation(p.x, p.y, p.z));
      rb.add(M.glow(0xffc070, 0.7), lathe([[0, 0], [0.03, 0], [0.045, 0.05], [0.03, 0.12], [0.025, 0.18], [0, 0.18]], 14), new THREE.Matrix4().makeTranslation(p.x, p.y + 0.13, p.z));
      { const q = lp(cu0 + 0.2, CD + 0.5); room.lights.push({ position: V3(q.x, q.y + 0.6, q.z), color: C(0xffc078), distance: 3.5, decay: 1.8, intensity: () => 1.1 + 0.1 * Math.sin(room.now * 7) }); }
    }
    // supply shelves above the counter
    const y0 = FL + 1.45, rows = 3, rowH = 0.45, SD = 0.3;
    b.box(oak, L, rows * rowH, 0.02, 0.004, { x: cu0 + L / 2, y: y0 + (rows * rowH) / 2, z: 0.012 });
    for (let k = 0; k <= rows; k++) b.box(emerald, L + 0.04, 0.03, SD, 0.006, { x: cu0 + L / 2, y: y0 + k * rowH, z: SD / 2 });
    for (const u of [cu0, cu0 + L / 2, cu1]) b.box(emerald, 0.04, rows * rowH + 0.03, SD, 0.006, { x: u, y: y0 + (rows * rowH) / 2, z: SD / 2 });
    b.add(cream, extrudeProfile(PROFILES.cornice(0.07), L + 0.1), new THREE.Matrix4().makeTranslation(cu0 - 0.05, y0 + rows * rowH + 0.015, SD - 0.05).premultiply(new THREE.Matrix4()));
    const g = b.build('counter');
    g.applyMatrix4(r.m);
    room.staticG.add(g, rb.build('counter-top'));
    inst.define('tin', new THREE.CylinderGeometry(1, 1, 1, 16), M.display('paint-cream', 0.35));
    inst.define('box', new THREE.BoxGeometry(1, 1, 1), M.display('paint-cream', 0.35));
    inst.define('bag', lathe([[0, 0], [0.8, 0], [1, 0.3], [0.9, 0.8], [0.5, 1.0], [0.55, 1.15], [0, 1.15]], 12), M.display('plaster', 0.4));
    const cols = [0xe84a5a, 0x3a8ad8, 0xf0c030, 0x4ab070, 0xc060c0, 0xf08a30, 0x40c0c0];
    for (let k = 0; k < rows; k++) {
      let u = cu0 + 0.06;
      while (u < cu1 - 0.12) {
        const kind = rng.int(0, 2), c = rng.pick(cols), y = y0 + k * rowH + 0.015;
        if (Math.abs(u - (cu0 + L / 2)) < 0.06) { u += 0.08; continue; }
        if (kind === 0) { const s = rng.range(0.05, 0.075), h = rng.range(0.09, 0.16); const p = at(r, u + s, y + h / 2, SD / 2); inst.put('tin', p.x, p.y, p.z, { x: s, y: h, z: s }, c); u += 2 * s + 0.02; }
        else if (kind === 1) { const w = rng.range(0.1, 0.18), h = rng.range(0.12, 0.3); const p = at(r, u + w / 2, y + h / 2, SD / 2); inst.put('box', p.x, p.y, p.z, { x: w, y: h, z: 0.16 }, c, [0, r.phi, 0]); u += w + 0.02; }
        else { const s = rng.range(0.06, 0.09); const p = at(r, u + s, y, SD / 2); inst.put('bag', p.x, p.y, p.z, { x: s, y: s * 1.6, z: s }, rng.pick([0xd8b078, 0xc8a068, 0xe8c890]), [0, rng.range(0, 6), 0]); u += 2 * s + 0.03; }
      }
    }
    room.blockers.push({ x0: room.xr(-4.5) - CD - 0.08, x1: room.xr(-4.5) + 0.1, z0: -5.9 - 0.05, z1: -3.2 + 0.05 });
  }

  // ---- Ginger cat on the counter (3) + black cat on the cat tree (4) -----------------------------
  const cats: { g: THREE.Group; head: THREE.Group; tail: THREE.Group; t0: number; base: number }[] = [];
  const makeCat = (name: string, c: Creature, pos: THREE.Vector3, yaw: number, s: number, line: string) => {
    const g = room.dyn(name);
    g.position.copy(pos); g.rotation.y = yaw; g.scale.setScalar(s);
    room.mesh(c.body.build(), critter, g);
    const head = room.dyn(`${name}-head`, g); head.position.copy(c.head!.pivot);
    room.mesh(c.head!.s.build(), critter, head);
    const tail = room.dyn(`${name}-tail`, g); tail.position.copy(c.tail!.pivot);
    room.mesh(c.tail!.s.build(), critter, tail);
    room.proxy(g, new THREE.BoxGeometry(0.32, 0.36, 0.5), 0, 0.15, 0);
    const rec = { g, head, tail, t0: -10, base: pos.y };
    cats.push(rec);
    room.interactables.push({ object: g, activate(fx) { rec.t0 = room.now; fx.sound('meow', g.getWorldPosition(V3(0, 0, 0))); say(fx, line); } });
  };
  {
    const p = at(rRight, cu0 + 0.8, FL + CH, CD * 0.5);
    makeCat('ginger-cat', cat(0xf09040, 0xfff2e0, 0x80e060, 0xc86a20), p, rRight.phi + 0.5, 1.1, 'The ginger cat sits up, purrs like a kettle and gives you a slow blink.');
  }
  // cat tree near the door, right
  {
    const tx = room.xr(-2.7) - 0.42, tz = -2.72;
    const b = new GeometryBucket();
    const carpet = M.memo('mn-carpet', () => { const t = weaveTexture('mn-carpet'); const m = new THREE.MeshStandardMaterial({ map: t, color: 0xb04a8a, roughness: 1, emissive: 0x6a1a4a, emissiveIntensity: 0.3 }); m.name = 'mn-carpet'; return m; });
    const rope = M.memo('mn-rope', () => { const t = stripeTexture('#e0c088', '#b89058', 24); t.rotation = Math.PI / 2; const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.95, emissive: 0x4a3010, emissiveIntensity: 0.25 }); m.name = 'mn-rope'; return m; });
    b.add(carpet, new THREE.BoxGeometry(0.62, 0.06, 0.62), new THREE.Matrix4().makeTranslation(tx, FL + 0.03, tz));
    b.add(rope, new THREE.CylinderGeometry(0.06, 0.06, 1.2, 16), new THREE.Matrix4().makeTranslation(tx, FL + 0.66, tz));
    b.add(rope, new THREE.CylinderGeometry(0.05, 0.05, 0.6, 16), new THREE.Matrix4().makeTranslation(tx - 0.16, FL + 0.36, tz + 0.12));
    b.add(carpet, new THREE.CylinderGeometry(0.26, 0.26, 0.05, 24), new THREE.Matrix4().makeTranslation(tx - 0.12, FL + 0.68, tz + 0.08));
    b.add(carpet, new THREE.CylinderGeometry(0.3, 0.3, 0.05, 24), new THREE.Matrix4().makeTranslation(tx, FL + 1.28, tz));
    b.add(carpet, new THREE.TorusGeometry(0.27, 0.035, 8, 28).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(tx, FL + 1.31, tz));
    // a dangling pompom toy
    b.add(M.get('paint-cream'), new THREE.CylinderGeometry(0.003, 0.003, 0.28, 4), new THREE.Matrix4().makeTranslation(tx - 0.3, FL + 0.52, tz + 0.08));
    b.add(M.display('plaster', 0.5), fuzzBall(0.035, 3, 2), new THREE.Matrix4().makeTranslation(tx - 0.3, FL + 0.38, tz + 0.08));
    room.staticG.add(b.build('cat-tree'));
    room.circles.push({ x: tx, z: tz, r: 0.36 });
    makeCat('black-cat', cat(0x2e2a36, 0x3a3644, 0xffd040), V3(tx, FL + 1.305, tz + 0.02), -1.3, 1.1, 'The black cat stretches, flicks its tail and meows down at you.');
  }
  room.tick((_dt, t) => {
    for (const [i, c] of cats.entries()) {
      const k = room.now - c.t0, act = k > 0 && k < 3;
      const up = act ? Math.sin(Math.min(1, k / 0.4) * Math.PI / 2) * (k > 2.4 ? Math.max(0, 1 - (k - 2.4) / 0.6) : 1) : 0;
      c.head.rotation.x = -0.25 * up + 0.04 * Math.sin(t * 0.5 + i);
      c.head.rotation.z = act ? 0.3 * Math.sin(k * 2.5) : 0.08 * Math.sin(t * 0.3 + i * 2);
      c.head.position.y = (c.head.userData.y0 ??= c.head.position.y) + 0.06 * up;
      c.tail.rotation.y = act ? 0.7 * Math.sin(k * 7) : 0.25 * Math.sin(t * 0.9 + i * 1.7);
      c.g.position.y = c.base + 0.003 * Math.sin(t * 1.6 + i); // breathing
    }
  });

  // ---- Puffball pen (1) ---------------------------------------------------------------------------
  const pen = { x: 0.22, z: -5.12, r: 0.62, h: 0.3 };
  {
    const b = new GeometryBucket();
    const wtex = wickerTexture(); wtex.repeat.set(16, 1.2);
    const wicker = M.memo('mn-wicker', () => new THREE.MeshStandardMaterial({ map: wtex, roughness: 0.85, emissive: 0x6a3a10, emissiveIntensity: 0.3 }));
    b.add(wicker, new THREE.CylinderGeometry(pen.r, pen.r, pen.h, 48, 1, true), new THREE.Matrix4().makeTranslation(pen.x, FL + pen.h / 2, pen.z));
    b.add(wicker, inward(new THREE.CylinderGeometry(pen.r - 0.035, pen.r - 0.035, pen.h, 48, 1, true)), new THREE.Matrix4().makeTranslation(pen.x, FL + pen.h / 2, pen.z));
    b.add(wicker, new THREE.TorusGeometry(pen.r - 0.017, 0.028, 8, 48).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(pen.x, FL + pen.h, pen.z));
    const cushion = M.memo('mn-cushion', () => { const t = weaveTexture('mn-cushion'); const m = new THREE.MeshStandardMaterial({ map: t, color: 0xff9ad0, roughness: 0.9, emissive: 0xa03a7a, emissiveIntensity: 0.35 }); m.name = 'mn-cushion'; return m; });
    b.add(cushion, lathe([[0, 0], [pen.r - 0.04, 0], [pen.r - 0.035, 0.04], [pen.r - 0.08, 0.075], [0, 0.08]], 40), new THREE.Matrix4().makeTranslation(pen.x, FL + 0.004, pen.z));
    // a little hand-lettered sign on a stake
    b.add(oak, new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6), new THREE.Matrix4().makeTranslation(pen.x + pen.r + 0.02, FL + 0.25, pen.z + 0.12));
    b.add(room.signMat('mn-puffsign', ['Puffballs', 'please pet gently'], { w: 256, h: 128, ground: '#fff2d8', ink: '#a03a7a', accent: '#c08a2a', italicLast: true }, 0.35), new THREE.PlaneGeometry(0.26, 0.13), M4(pen.x + pen.r + 0.02, FL + 0.52, pen.z + 0.13, 0.35));
    b.add(oak, new THREE.BoxGeometry(0.28, 0.15, 0.015), M4(pen.x + pen.r + 0.02, FL + 0.52, pen.z + 0.12, 0.35).multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.009)));
    room.staticG.add(b.build('pen'));
    room.circles.push({ x: pen.x, z: pen.z, r: pen.r + 0.08 });
    const N = 11;
    for (let i = 0; i < N; i++) {
      const ring = i < 7, a = ring ? (i / 7) * Math.PI * 2 + 0.3 : ((i - 7) / 4) * Math.PI * 2 + 1.0, rr = ring ? 0.38 : 0.15, s = rng.range(0.9, 1.2);
      puffs.push({ home: V3(pen.x + Math.cos(a) * rr, FL + 0.08 + 0.085 * s, pen.z + Math.sin(a) * rr), s, ph: rng.range(0, 6.28), yaw: rng.range(-0.6, 0.6), pen: true, a, rr });
    }
  }
  const NP = puffs.length;
  const puffMesh = new THREE.InstancedMesh(fuzzBall(0.085, 4.2, 3), puffMat, NP);
  const eyeMesh = new THREE.InstancedMesh(sph(0.013, 10, 8), plain('puff-eye', 0x0c0810, { e: 0, rough: 0.12 }), NP * 2);
  puffMesh.frustumCulled = false; eyeMesh.frustumCulled = false;
  puffs.forEach((_, i) => puffMesh.setColorAt(i, C(puffCols[i % puffCols.length])));
  const pg = room.dyn('puffballs');
  pg.add(puffMesh, eyeMesh);
  room.proxy(pg, new THREE.CylinderGeometry(pen.r, pen.r, 0.45, 16), pen.x, FL + 0.22, pen.z);
  let puffT0 = -10;
  {
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pos = V3(0, 0, 0), sc = V3(1, 1, 1), eye = V3(0, 0, 0), roll = new THREE.Quaternion(), ax = V3(0, 0, 0);
    const rollQ = puffs.map(() => new THREE.Quaternion());
    room.tick((dt, t) => {
      const k = room.now - puffT0, act = k > 0 && k < 4;
      const env = act ? Math.min(1, k / 0.3) * Math.min(1, (4 - k) / 0.8) : 0;
      puffs.forEach((p, i) => {
        let yaw = p.yaw;
        pos.copy(p.home);
        let hop = 0.5 + 0.5 * Math.sin(t * 2.4 + p.ph);
        hop = 0.012 * hop * hop;
        if (p.pen) {
          const w = 2.2 * (i % 2 ? 1 : 0.8) * env;
          p.a += dt * w;
          const a = p.a;
          pos.set(pen.x + Math.cos(a) * p.rr, p.home.y, pen.z + Math.sin(a) * p.rr);
          if (env > 0) {
            hop += env * 0.08 * Math.abs(Math.sin(k * 7 + p.ph));
            // turn (smoothly) to face along the circle, and roll
            let d = -a - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
            p.yaw += d * Math.min(1, dt * 8);
            ax.set(Math.cos(a), 0, Math.sin(a));
            roll.setFromAxisAngle(ax, dt * w * p.rr / (0.085 * p.s));
            rollQ[i].premultiply(roll);
          }
          yaw = p.yaw;
        }
        pos.y += hop;
        const squash = 1 - 0.06 * Math.sin(t * 2.4 + p.ph + 1.2) - (act ? 0.08 * Math.sin(k * 14 + i) : 0);
        sc.set(p.s / Math.sqrt(squash), p.s * squash, p.s / Math.sqrt(squash));
        q.copy(rollQ[i]);
        puffMesh.setMatrixAt(i, m4.compose(pos, q, sc));
        e.set(0, yaw, 0); q.setFromEuler(e);
        for (const sx of [-1, 1]) {
          eye.set(sx * 0.03, 0.022, 0.078).multiply(sc).applyQuaternion(q).add(pos);
          const blink = Math.sin(t * 0.7 + p.ph * 3) > 0.985 ? 0.15 : 1;
          eyeMesh.setMatrixAt(i * 2 + (sx > 0 ? 1 : 0), m4.compose(eye, q, V3(p.s, p.s * 1.25 * blink, p.s * 0.7)));
        }
      });
      puffMesh.instanceMatrix.needsUpdate = true;
      eyeMesh.instanceMatrix.needsUpdate = true;
    });
    room.interactables.push({
      object: pg, activate(fx, hit) {
        puffT0 = room.now;
        fx.sound('squeak', hit);
        fx.sound('hum', hit);
        fx.sparkle(hit, [C(0xff7ac8), C(0xc070ff), C(0xfff0ff)], 60, 1.2);
        say(fx, 'The puffballs squeak, hum in harmony and roll round and round the pen.', 'rgba(255,200,240,0.9)');
      },
    });
  }

  // ---- Lily-pad basin with toads; the big toad hops (2) -----------------------------------------
  {
    const tx = -1.02, tz = -3.38;
    const b = new GeometryBucket();
    b.add(oak, lathe([[0, 0], [0.2, 0], [0.22, 0.03], [0.06, 0.06], [0.05, 0.42], [0.1, 0.46], [0.44, 0.47], [0.45, 0.5], [0, 0.5]], 32), new THREE.Matrix4().makeTranslation(tx, FL, tz));
    const copper = M.memo('mn-copper', () => new THREE.MeshStandardMaterial({ color: 0xd88050, metalness: 0.9, roughness: 0.35, emissive: 0x4a1a08, emissiveIntensity: 0.3 }));
    b.add(copper, lathe([[0, 0], [0.34, 0], [0.4, 0.04], [0.42, 0.12], [0.44, 0.13], [0.41, 0.135], [0.39, 0.05], [0.33, 0.012], [0, 0.012]], 36), new THREE.Matrix4().makeTranslation(tx, FL + 0.5, tz));
    b.add(water, new THREE.CircleGeometry(0.395, 36).rotateX(-Math.PI / 2), new THREE.Matrix4().makeTranslation(tx, FL + 0.5 + 0.1, tz));
    room.staticG.add(b.build('basin'));
    inst.define('pad', new THREE.CircleGeometry(1, 20, 0.3, Math.PI * 2 - 0.6).rotateX(-Math.PI / 2), M.display('paint-cream', 0.3));
    const pads: [number, number, number][] = [[tx - 0.16, tz + 0.12, 0.13], [tx + 0.15, tz + 0.15, 0.11], [tx + 0.05, tz - 0.17, 0.14], [tx - 0.2, tz - 0.12, 0.09]];
    const padY = FL + 0.5 + 0.103;
    for (const [x, z, s] of pads) inst.put('pad', x, padY, z, { x: s, y: 1, z: s }, rng.pick([0x5ab040, 0x6ac050, 0x48a048]), [0, rng.range(0, 6), 0]);
    inst.define('bloom', lathe([[0, 0], [0.5, 0.2], [0.7, 0.6], [0.3, 0.5], [0, 0.3]], 8), M.display('plaster', 0.6));
    inst.put('bloom', tx + 0.15 + 0.04, padY + 0.002, tz + 0.15 + 0.02, { x: 0.06, y: 0.06, z: 0.06 }, 0xff90c0);
    placeStatic(toad(0x5a9a8a, 0x3a6a5a), M4(tx - 0.2, padY + 0.002, tz - 0.12, 0.9, 0.75));
    placeStatic(toad(0xa0a040, 0x6a7020), M4(tx + 0.15, padY + 0.002, tz + 0.15, -0.7, 0.7));
    // the big one
    const td = toad(0x6aa83a, 0x3a7a20);
    const g = room.dyn('big-toad');
    room.mesh(td.body.build(), critter, g);
    const sac = room.dyn('toad-sac', g); sac.position.copy(td.sac!.pivot);
    room.mesh(td.sac!.s.build(), critter, sac);
    room.proxy(g, new THREE.SphereGeometry(0.2, 8, 6), 0, 0.08, 0);
    const hops = [pads[2], pads[0], pads[1]].map(([x, z]) => V3(x, padY + 0.002, z));
    let cur = 0, t0 = -10;
    const from = hops[0].clone(), to = hops[0].clone();
    g.position.copy(hops[0]);
    g.scale.setScalar(1.1);
    g.rotation.y = 0.4;
    room.circles.push({ x: tx, z: tz, r: 0.5 });
    room.tick((_dt, t) => {
      const k = room.now - t0;
      const croak = (u: number) => Math.max(0, Math.sin(u * Math.PI * 2.5));
      if (k > 0 && k < 0.9) { sac.scale.setScalar(1 + 0.9 * croak(k / 0.9)); }
      else if (k >= 0.9 && k < 1.5) {
        const u = (k - 0.9) / 0.6;
        g.position.lerpVectors(from, to, u);
        g.position.y += 0.22 * Math.sin(Math.PI * u);
        sac.scale.setScalar(1);
        g.scale.set(1.1 * (1 - 0.1 * Math.sin(Math.PI * u)), 1.1 * (1 + 0.15 * Math.sin(Math.PI * u)), 1.1);
      } else {
        g.position.copy(k >= 1.5 ? to : from);
        g.scale.setScalar(1.1);
        sac.scale.setScalar(1 + 0.25 * Math.max(0, Math.sin(t * 0.8)) ** 8 + 0.03 * Math.sin(t * 3)); // idle throat pulse
      }
    });
    room.interactables.push({
      object: g, activate(fx) {
        if (room.now - t0 < 1.6) return;
        from.copy(hops[cur]); cur = (cur + 1) % hops.length; to.copy(hops[cur]);
        g.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
        t0 = room.now;
        fx.sound('croak', g.getWorldPosition(V3(0, 0, 0)));
        say(fx, 'The fat toad puffs out its throat — CROAK! — and hops to the next lily pad.', 'rgba(210,255,180,0.9)');
      },
    });
  }

  // ---- Aquarium (6) + terrarium (7) interactions; fish & bubbles animation ------------------------
  {
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pos = V3(0, 0, 0), s1 = V3(1, 1, 1);
    let fishT0 = -10, shellT0 = -10;
    const bubSeeds = Array.from({ length: NBUB }, () => [rng.range(0, 1), rng.range(-0.04, 0.04), rng.range(-0.04, 0.04), rng.range(0.006, 0.012)]);
    const bx = aq.x0 + 0.18, bz = (tankZ0 + tankZ1) / 2;
    const shellCol = new THREE.Color(0x60ffd0), hsl = { h: 0, s: 0, l: 0 };
    room.tick((dt, t) => {
      const fk = room.now - fishT0, dart = fk > 0 && fk < 2.5 ? 1 + 3 * (1 - fk / 2.5) : 1;
      fishData.forEach((f, i) => {
        f.ph += dt * f.w * dart;
        const a = f.ph;
        pos.set(f.cx + Math.cos(a) * f.ax, f.y + 0.03 * Math.sin(a * 2 + i), f.cz + Math.sin(a) * f.az);
        const dx = -Math.sin(a) * f.ax * Math.sign(f.w), dz = Math.cos(a) * f.az * Math.sign(f.w);
        e.set(0, Math.atan2(dx, dz), 0.15 * Math.sin(t * 8 + i)); q.setFromEuler(e);
        fish.setMatrixAt(i, m4.compose(pos, q, s1));
      });
      fish.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < NBUB; i++) {
        const [ph, ox, oz, r] = bubSeeds[i];
        const u = (t * (fk > 0 && fk < 2.5 ? 0.9 : 0.35) + ph) % 1;
        pos.set(bx + ox + 0.01 * Math.sin(u * 20 + i), tankY + 0.06 + u * (aq.h - 0.14), bz + oz);
        bubbles.setMatrixAt(i, m4.compose(pos, q.identity(), s1.set(r, r, r)));
        s1.set(1, 1, 1);
      }
      bubbles.instanceMatrix.needsUpdate = true;
      const sk = room.now - shellT0;
      if (sk > 0 && sk < 4) {
        shellCol.setHSL((sk * 0.5) % 1, 1, 0.55);
        shellMat.emissive.copy(shellCol);
        shellMat.emissiveIntensity = 0.9 + 2.2 * Math.sin((sk / 4) * Math.PI);
      } else {
        shellMat.emissive.set(0x60ffd0).getHSL(hsl);
        shellMat.emissive.setHSL((hsl.h + 0.04 * Math.sin(t * 0.4)) % 1, hsl.s, hsl.l);
        shellMat.emissiveIntensity = 0.8 + 0.25 * Math.sin(t * 1.3);
      }
    });
    const ag = room.dyn('aquarium-hit');
    room.proxy(ag, new THREE.BoxGeometry(aq.x1 - aq.x0, aq.h, tankZ1 - tankZ0 + 0.04), (aq.x0 + aq.x1) / 2, tankY + aq.h / 2, (tankZ0 + tankZ1) / 2);
    room.interactables.push({ object: ag, activate(fx, hit) { fishT0 = room.now; fx.sound('bubble', hit); fx.sparkle(hit, [C(0x60e0ff), C(0xffffff)], 30, 0.6); say(fx, 'The fish dart about in a fizz of bubbles.', 'rgba(190,240,255,0.9)'); } });
    const tg = room.dyn('terrarium-hit');
    room.proxy(tg, new THREE.BoxGeometry(te.x1 - te.x0, te.h, tankZ1 - tankZ0 + 0.04), (te.x0 + te.x1) / 2, tankY + te.h / 2, (tankZ0 + tankZ1) / 2);
    room.interactables.push({ object: tg, activate(fx, hit) { shellT0 = room.now; fx.sound('chime', hit); fx.sparkle(hit, [C(0x60ffd0), C(0xffd050), C(0xff70c0), C(0x70a0ff)], 60, 1.0); say(fx, 'The tortoises glow through every colour of the rainbow, very pleased with themselves.', 'rgba(200,255,230,0.9)'); } });
    room.lights.push({ position: V3((aq.x0 + aq.x1) / 2, tankY + 0.5, tankZ1 + 0.45), color: C(0x70e8e0), distance: 3.2, decay: 1.6, intensity: () => 1.8 + (room.now - fishT0 < 2.5 ? 1.2 : 0) });
  }

  // ---- The lumpy crate (8) ----------------------------------------------------------------------
  {
    const cx = room.xr(-7.0) - 0.5, cz = ZB + STAND_D + 0.02 + 0.42, S = 0.62;
    const g = room.dyn('lumpy-crate');
    g.position.set(cx, FL, cz);
    g.rotation.y = -0.35;
    const b = new GeometryBucket();
    for (const [rx, rz, ry] of [[0, S / 2 - 0.012, 0], [0, -S / 2 + 0.012, 0], [S / 2 - 0.012, 0, Math.PI / 2], [-S / 2 + 0.012, 0, Math.PI / 2]] as const) {
      for (let k = 0; k < 3; k++) b.box(pine, S - 0.03, S / 3 - 0.012, 0.024, 0.004, { x: rx, y: (S / 3) * (k + 0.5), z: rz }, new THREE.Euler(0, ry, 0));
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(pine, 0.05, S, 0.05, 0.006, { x: sx * (S / 2 - 0.02), y: S / 2, z: sz * (S / 2 - 0.02) });
    b.box(pine, S - 0.04, 0.02, S - 0.04, 0.004, { x: 0, y: 0.03, z: 0 });
    b.add(room.signMat('mn-crate', ['THIS WAY UP', 'do not feed'], { w: 256, h: 128, ground: '#e8c890', ink: '#a02818', accent: '#a02818' }, 0.2), new THREE.PlaneGeometry(0.4, 0.17), new THREE.Matrix4().makeTranslation(0, S * 0.55, S / 2 + 0.003));
    g.add(b.build('crate'));
    const lid = room.dyn('crate-lid', g);
    lid.position.set(0, S, -S / 2);
    const lb = new GeometryBucket();
    for (let k = 0; k < 4; k++) lb.box(pine, S + 0.02, 0.025, S / 4 - 0.01, 0.004, { x: 0, y: 0.0125, z: (S / 4) * (k + 0.5) });
    lb.box(pine, S - 0.1, 0.03, 0.05, 0.006, { x: 0, y: 0.035, z: S / 2 });
    lid.add(lb.build('lid'));
    const lumps = new Sculpt();
    for (const [x, y, z, r, c] of [[-0.1, 0.45, 0.02, 0.13, 0x8a4ac0], [0.12, 0.47, -0.08, 0.12, 0x6a3a9a], [0.06, 0.5, 0.12, 0.09, 0xa05ad0]] as const) lumps.add(fuzzBall(r, x * 30 + 2, 2), c, x, y, z);
    const lm = room.mesh(lumps.build(), critter, g);
    const eyes = room.dyn('crate-eyes', g);
    eyes.position.set(-0.02, S - 0.02, S / 2 - 0.12);
    room.mesh(merge(sph(0.022, 12, 8).scale(1, 1.25, 0.6).translate(-0.05, 0, 0), sph(0.022, 12, 8).scale(1, 1.25, 0.6).translate(0.05, 0, 0)), glowEye, eyes);
    room.circles.push({ x: cx, z: cz, r: 0.48 });
    let t0 = -10;
    room.tick((_dt, t) => {
      const k = room.now - t0;
      const jolt = Math.max(0, Math.sin(t * 1.7) * Math.sin(t * 0.61 + 1)) ** 12;
      if (k > 0 && k < 2.2) {
        const u = k / 2.2;
        g.position.y = FL + 0.14 * Math.abs(Math.sin(k * 6)) * (1 - u);
        g.rotation.z = 0.08 * Math.sin(k * 13) * (1 - u);
        lid.rotation.x = -1.2 * Math.sin(Math.min(1, u * 3) * Math.PI / 2) * (u > 0.75 ? (1 - u) / 0.25 : 1);
        eyes.position.y = S - 0.02 + 0.09 * Math.sin(Math.min(1, u * 3) * Math.PI / 2) * (u > 0.75 ? (1 - u) / 0.25 : 1);
        eyes.scale.set(1.3, 1.3, 1.3);
        lm.position.y = 0.04 * Math.sin(k * 9);
      } else {
        g.position.y = FL + 0.025 * jolt;
        g.rotation.z = 0.03 * jolt * Math.sin(t * 20);
        lid.rotation.x = -0.12 - 0.15 * jolt;
        eyes.position.y = S - 0.02;
        const blink = Math.sin(t * 0.9) > 0.97 ? 0.1 : 1;
        eyes.scale.set(1, blink, 1);
        lm.position.y = 0.01 * jolt;
      }
    });
    room.interactables.push({
      object: g, activate(fx) {
        t0 = room.now;
        const p = g.getWorldPosition(V3(0, 0, 0)).add(V3(0, S, 0));
        fx.sound('boing', p); fx.sound('squeak', p);
        fx.sparkle(p, [C(0xc070ff), C(0xffd84a)], 40, 1.0);
        say(fx, 'The crate jumps, the lid pops and two bright eyes peek out… then it giggles and shuts again.', 'rgba(230,200,255,0.9)');
      },
    });
  }

  // ---- Cage chorus (9) + wheel ----------------------------------------------------------------------
  {
    let t0 = -10;
    const wheelSpin = { a: 0 };
    room.tick((dt, t) => {
      const k = room.now - t0, fast = k > 0 && k < 3.5;
      if (wheel && runner) {
        const sp = fast ? 9 : 1.6 + 1.2 * Math.max(0, Math.sin(t * 0.3));
        wheelSpin.a += dt * sp;
        wheel.rotation.z = -wheelSpin.a;
        runner.position.y = -0.165 + 0.008 * Math.abs(Math.sin(t * sp * 2.2));
        runner.rotation.x = 0.06 * Math.sin(t * sp * 2.2);
      }
      for (const [i, e] of eyePairs.entries()) {
        const blink = Math.sin(t * (0.7 + i * 0.23) + i * 2) > 0.96 ? 0.1 : 1;
        e.scale.set(fast ? 1.4 : 1, (fast ? 1.4 : 1) * blink, 1);
        e.position.x += 0;
      }
    });
    const hit = room.group.getObjectByName('cage-hit')!;
    const seq: [number, SfxName][] = [[0, 'meow'], [0.25, 'caw'], [0.5, 'squeak'], [0.75, 'croak'], [1.0, 'hum']];
    let pending: { at: number; s: SfxName; p: THREE.Vector3 }[] = [];
    let fxRef: InteractionFx | null = null;
    room.tick(() => {
      if (!fxRef) return;
      const due = pending.filter((x) => x.at <= room.now);
      pending = pending.filter((x) => x.at > room.now);
      for (const d of due) fxRef.sound(d.s, d.p);
    });
    room.interactables.push({
      object: hit, activate(fx, hitP) {
        t0 = room.now; fxRef = fx;
        pending = seq.map(([dt, s]) => ({ at: room.now + dt, s, p: hitP.clone() }));
        say(fx, 'The whole cage wall bursts into song: mews, caws, squeaks, croaks and a happy hum.');
      },
    });
  }

  // ---- Birdcages with canaries (10) + hanging lanterns ----------------------------------------------
  {
    const cages: { g: THREE.Group; bird: THREE.Object3D; ph: number }[] = [];
    let t0 = -10;
    const spots: [number, number][] = [[-1.05, -4.55], [1.15, -6.55]];
    spots.forEach(([x, z], i) => {
      const g = room.dyn(`birdcage-${i}`);
      const top = CY, y0 = FL + 2.25;
      g.position.set(x, top, z);
      const b = new GeometryBucket();
      const h = 0.42, r = 0.17, by = y0 - top;
      b.add(brass, new THREE.CylinderGeometry(r + 0.01, r + 0.02, 0.03, 24), new THREE.Matrix4().makeTranslation(0, by + 0.015, 0));
      b.add(brass, new THREE.TorusGeometry(r, 0.006, 6, 28).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, by + h * 0.6, 0));
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2;
        const c = new THREE.CatmullRomCurve3([V3(Math.cos(a) * r, by + 0.02, Math.sin(a) * r), V3(Math.cos(a) * r, by + h * 0.62, Math.sin(a) * r), V3(Math.cos(a) * r * 0.62, by + h * 0.93, Math.sin(a) * r * 0.62), V3(0, by + h + 0.02, 0)]);
        b.add(brass, new THREE.TubeGeometry(c, 14, 0.004, 4, false));
      }
      b.add(brass, sph(0.022, 10, 8), new THREE.Matrix4().makeTranslation(0, by + h + 0.02, 0));
      b.add(brass, new THREE.TorusGeometry(0.03, 0.005, 6, 14), new THREE.Matrix4().makeTranslation(0, by + h + 0.06, 0));
      b.add(brass, new THREE.CylinderGeometry(0.004, 0.004, -by - h - 0.09, 4), new THREE.Matrix4().makeTranslation(0, (by + h + 0.09) / 2, 0));
      b.add(brass, new THREE.CylinderGeometry(0.004, 0.004, 2 * r - 0.02, 5).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, by + 0.16, 0));
      b.add(brass, new THREE.CylinderGeometry(0.05, 0.05, 0.015, 12), new THREE.Matrix4().makeTranslation(0, -0.008, 0));
      g.add(b.build('birdcage'));
      const bird = new Sculpt()
        .add(sph(0.035, 14, 10).scale(0.85, 0.9, 1.3), i ? 0xffd030 : 0x60c8ff, 0, 0.04, 0, new THREE.Euler(-0.4, 0, 0))
        .add(sph(0.025, 14, 10), i ? 0xffd030 : 0x60c8ff, 0, 0.08, 0.03)
        .add(new THREE.ConeGeometry(0.008, 0.022, 8), 0xff8a20, 0, 0.078, 0.058, new THREE.Euler(Math.PI / 2, 0, 0))
        .add(new THREE.ConeGeometry(0.02, 0.06, 6).scale(1.4, 1, 0.3), i ? 0xe0a820 : 0x3a90e0, 0, 0.02, -0.05, new THREE.Euler(Math.PI / 2 - 0.4, 0, 0));
      for (const sx of [-1, 1]) bird.add(sph(0.006, 8, 6), 0x101010, sx * 0.018, 0.088, 0.045).add(sph(0.02, 10, 8).scale(0.3, 0.6, 1.2), i ? 0xe8b828 : 0x48a8f0, sx * 0.028, 0.045, -0.005, new THREE.Euler(-0.4, 0, 0));
      const bm = room.mesh(bird.build(), critter, g, 0, by + 0.165, 0);
      bm.rotation.y = i ? -0.6 : 0.8;
      room.proxy(g, new THREE.CylinderGeometry(r + 0.04, r + 0.04, h + 0.1, 10), 0, by + h / 2, 0);
      cages.push({ g, bird: bm, ph: i * 2.1 });
      room.interactables.push({ object: g, activate(fx) { t0 = room.now; fx.sound('whistle', g.getWorldPosition(V3(0, 0, 0)).add(V3(0, by, 0))); say(fx, 'The canary hops and trills a merry little tune.', 'rgba(255,240,170,0.9)'); } });
    });
    room.tick((_dt, t) => {
      const k = room.now - t0;
      for (const c of cages) {
        c.g.rotation.z = 0.03 * Math.sin(t * 0.8 + c.ph) + (k > 0 && k < 2 ? 0.06 * Math.sin(k * 8) * (1 - k / 2) : 0);
        c.g.rotation.x = 0.02 * Math.sin(t * 0.6 + c.ph * 2);
        const hop = k > 0 && k < 2 ? Math.abs(Math.sin(k * 9)) * 0.05 : (Math.sin(t * 1.3 + c.ph) > 0.9 ? 0.02 : 0);
        c.bird.position.y = (c.bird.userData.y0 ??= c.bird.position.y) + hop;
        c.bird.rotation.y += k > 0 && k < 2 ? 0.05 : 0;
      }
    });
    // two lanterns
    const lb = new GeometryBucket();
    const lglow = M.glow(0xffc870, 2.2);
    for (const [x, z] of [[0.2, -3.55], [0.05, -6.15]] as const) {
      const y = FL + 2.62;
      lb.add(M.get('iron'), new THREE.CylinderGeometry(0.005, 0.005, CY - y - 0.4, 4), new THREE.Matrix4().makeTranslation(x, (CY + y + 0.4) / 2, z));
      lb.add(brass, lathe([[0, 0], [0.12, 0], [0.13, 0.02], [0.05, 0.08], [0.03, 0.12], [0, 0.13]], 16), new THREE.Matrix4().makeTranslation(x, y + 0.3, z));
      lb.add(lglow, lathe([[0, 0], [0.09, 0], [0.11, 0.1], [0.1, 0.24], [0.08, 0.3], [0, 0.3]], 16), new THREE.Matrix4().makeTranslation(x, y, z));
      for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + Math.PI / 4; lb.add(brass, new THREE.CylinderGeometry(0.006, 0.006, 0.31, 4), new THREE.Matrix4().makeTranslation(x + Math.cos(a) * 0.105, y + 0.15, z + Math.sin(a) * 0.105)); }
      lb.add(brass, new THREE.CylinderGeometry(0.1, 0.06, 0.04, 16), new THREE.Matrix4().makeTranslation(x, y - 0.02, z));
      lb.add(brass, sph(0.025, 10, 8), new THREE.Matrix4().makeTranslation(x, y - 0.06, z));
      room.lights.push({ position: V3(x, y - 0.2, z), color: C(0xffcf90), distance: 7.5, decay: 1.4, intensity: () => 7 });
    }
    room.staticG.add(lb.build('lanterns'));
  }

  // ---- Framed notices on the partitions and right wall ------------------------------------------
  room.frame(rPartL, 0.85, FL + 2.45, 0.8, 0.52, room.signMat('mn-fam', ['Familiars', 'found here', 'for witches & wizards of every age'], { w: 512, h: 320, ground: '#fff4dc', ink: '#2a6a44', accent: '#c08a2a', italicLast: true }, 0.3), oak);
  room.frame(rPartR, 0.75, FL + 2.45, 0.62, 0.5, room.signMat('mn-care', ['Puffball Care', 'Feed twice daily', 'Hum along gently', 'Never on Tuesdays'], { w: 384, h: 320, ground: '#ffe8f4', ink: '#9a2a6a', accent: '#c08a2a', italicLast: true }, 0.3), brass);
  room.frame(rRight, (-2.72) - ZB + 0.02, FL + 2.45, 0.5, 0.62, room.signMat('mn-rules', ['Opening Hours', 'Dawn till', 'the owls wake'], { w: 320, h: 400, ground: '#f4f0e0', ink: '#3a2a6a', accent: '#c08a2a' }, 0.3), oak);

  // ---- Bake the static critters as one vertex-coloured mesh ---------------------------------------
  const crit = new THREE.Mesh(staticCritters.build(), critter);
  crit.name = 'menagerie-critters';
  room.dyn('critters').add(crit);

  // ★ Golden Ducks
  room.hideDucks('menagerie', [
    [at(rLeft, U0 + 0.6, capTop, D / 2 - 0.05), rLeft.phi],                     // on top of the cage stack
    [V3(te.x1 + 0.02, branchY + 0.115, branchZ), -0.6],                        // at the end of the raven branch
    [at(rRight, cu1 - 0.25, FL + 1.45 + 3 * 0.45 + 0.015, 0.15), rRight.phi],      // on top of the supply shelves
  ]);

  return room.finish(doorLeaves);
}
