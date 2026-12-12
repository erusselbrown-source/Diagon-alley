/**
 * Original stylised owls built from simple shapes, drawn as a small set of
 * InstancedMeshes (body, wings, head, eyes, pupils, beak, ear tufts, feet) so
 * a whole roost of them costs a handful of draw calls. Each owl blinks, snaps
 * its head round to look at things, ruffles its feathers and, when poked,
 * flaps and sheds a few feathers that drift to the floor.
 *
 * Used by Eeylops Owl Emporium (inside and out). Body and head carry baked
 * vertex colours (pale facial disc with a dark rim, barred belly, darker
 * back) multiplied by a per-owl species colour, over a procedural scalloped
 * feather texture.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { normalizeForMerge, type Animator } from '../../architecture/kit';
import { SeededRandom } from '../../core/random';

export type OwlSpecies = 'barn' | 'tawny' | 'snowy' | 'eagle' | 'scops' | 'little' | 'grey' | 'brown';

interface SpeciesLook { body: number; head: number; eye: number; beak: number; tufts: boolean; size: number }

export const OWL_SPECIES: Record<OwlSpecies, SpeciesLook> = {
  barn: { body: 0xd9a560, head: 0xf3e2c4, eye: 0x8a3a08, beak: 0xe8d8c0, tufts: false, size: 0.95 },
  tawny: { body: 0xa8683a, head: 0xb67c4a, eye: 0xff9a1a, beak: 0xd8c08a, tufts: false, size: 0.95 },
  snowy: { body: 0xf6f3ec, head: 0xfbf9f4, eye: 0xffc21a, beak: 0x4a4038, tufts: false, size: 1.12 },
  eagle: { body: 0x9a6a40, head: 0xa8784a, eye: 0xff6a00, beak: 0x3a3028, tufts: true, size: 1.3 },
  scops: { body: 0x9a9080, head: 0xa89e8c, eye: 0xffd21a, beak: 0x6a6050, tufts: true, size: 0.72 },
  little: { body: 0x8a7050, head: 0x9a8060, eye: 0xffd83a, beak: 0xd8c890, tufts: false, size: 0.7 },
  grey: { body: 0x8c8a86, head: 0xa09e9a, eye: 0xffc83a, beak: 0xe0d0a0, tufts: false, size: 1.05 },
  brown: { body: 0x7a5232, head: 0x8a6040, eye: 0xffa82a, beak: 0xc8b080, tufts: true, size: 1.0 },
};

export interface OwlSpec {
  x: number; y: number; z: number;
  yaw: number;
  species: OwlSpecies;
  /** Multiplies the species size. */
  scale?: number;
  /** Rest head yaw (radians, relative to the body). */
  look?: number;
  /** Sleepy owls keep their eyes half-shut. */
  sleepy?: boolean;
}

// ---------------------------------------------------------------------------
// Geometry & materials (shared between flocks)
// ---------------------------------------------------------------------------

const HEAD_PIVOT = new THREE.Vector3(0, 0.285, 0);
const smooth = (a: number, b: number, x: number) => { const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function paint(g: THREE.BufferGeometry, f: (p: THREE.Vector3, n: THREE.Vector3) => number): THREE.BufferGeometry {
  const pos = g.getAttribute('position') as THREE.BufferAttribute, nor = g.getAttribute('normal') as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  const p = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i); n.fromBufferAttribute(nor, i);
    const k = f(p, n);
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = k;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

let GEO: ReturnType<typeof makeGeometry> | null = null;
function makeGeometry() {
  // Body: an egg (fuller at the bottom), with a short tail fan.
  const egg = new THREE.SphereGeometry(1, 22, 16);
  const ep = egg.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < ep.count; i++) {
    const x = ep.getX(i), y = ep.getY(i), z = ep.getZ(i);
    const w = 1 + 0.1 * (y < 0 ? -y : -0.6 * y);
    ep.setXYZ(i, x * 0.105 * w, 0.15 + y * 0.15, z * 0.098 * w + (y > 0.2 ? -0.012 * y : 0));
  }
  egg.computeVertexNormals();
  const tail = new THREE.ConeGeometry(0.05, 0.11, 10, 1).scale(1, 1, 0.35).rotateX(Math.PI + 0.45).translate(0, 0.045, -0.085);
  const body = mergeGeometries([normalizeForMerge(egg), normalizeForMerge(tail)])!;
  paint(body, (p, n) => {
    const front = smooth(0.05, 0.6, n.z) * smooth(0.02, 0.1, p.y);
    const bars = 0.5 + 0.5 * Math.sin(p.y * 150 + Math.sin(p.x * 60) * 1.2);
    const streak = 0.5 + 0.5 * Math.sin(p.x * 95 + p.y * 40);
    return THREE.MathUtils.lerp(0.78 - 0.1 * streak, 1.28 - 0.16 * bars, front) * (p.y < 0.04 ? 1.1 : 1);
  });

  const head = new THREE.SphereGeometry(0.088, 22, 16).scale(1.08, 0.9, 0.9).translate(0, 0.02, 0);
  paint(head, (p, n) => {
    if (n.z > 0.5) return 1.3 + 0.06 * Math.sin(Math.atan2(p.y - 0.02, p.x) * 14); // facial disc, fine radial ruff
    if (n.z > 0.32) return 0.55; // the disc's dark rim
    return 0.86 + 0.08 * Math.sin(p.x * 120) * Math.sin(p.y * 90);
  });
  // Eyes sit in shallow sockets in the facial disc.
  const eye = new THREE.SphereGeometry(0.024, 16, 12).scale(1, 1, 0.5);
  const pupil = new THREE.SphereGeometry(0.0115, 12, 8).scale(1, 1, 0.45);
  const beak = new THREE.ConeGeometry(0.012, 0.034, 8).rotateX(Math.PI + 0.55).scale(1, 1, 0.8);
  const tuft = new THREE.ConeGeometry(0.017, 0.06, 8).scale(1, 1, 0.5).translate(0, 0.03, 0);
  paint(tuft, () => 0.75);
  const wing = new THREE.SphereGeometry(1, 16, 12);
  const wp = wing.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < wp.count; i++) {
    const y = wp.getY(i);
    const taper = 1 - 0.45 * Math.max(0, -y); // pointed tip at the bottom
    wp.setXYZ(i, wp.getX(i) * 0.03 * taper, -0.085 + y * 0.115, -0.005 + wp.getZ(i) * 0.072 * taper);
  }
  wing.computeVertexNormals();
  paint(wing, (p, n) => 0.72 + 0.12 * (0.5 + 0.5 * Math.sin(p.y * 160)) + 0.12 * Math.max(0, n.x));
  const feet = mergeGeometries([-1, 1].map((sx) => normalizeForMerge(new THREE.SphereGeometry(0.017, 10, 6).scale(1, 0.55, 1.4).translate(sx * 0.032, 0.006, 0.05))))!;
  const proxy = new THREE.SphereGeometry(0.2, 8, 6).translate(0, 0.2, 0);
  // A loose contour feather (for floors and drifting).
  const fs = new THREE.Shape();
  fs.moveTo(0, -0.05);
  fs.quadraticCurveTo(0.022, -0.01, 0.012, 0.045);
  fs.quadraticCurveTo(0, 0.06, -0.012, 0.045);
  fs.quadraticCurveTo(-0.022, -0.01, 0, -0.05);
  const feather = new THREE.ShapeGeometry(fs, 6);
  return { body, head, eye, pupil, beak, tuft, wing, feet, proxy, feather };
}
export function owlGeometry() { return (GEO ??= makeGeometry()); }

function featherTexture(): THREE.CanvasTexture {
  const S = 128;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = '#b8b8b8'; g.fillRect(0, 0, S, S);
  const rows = 8, cols = 8, rh = S / rows, cw = S / cols;
  for (let r = rows; r >= -1; r--) {
    for (let k = -1; k <= cols; k++) {
      const x = k * cw + (r % 2 ? cw / 2 : 0), y = r * rh;
      for (const [dx, dy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
        const gr = g.createRadialGradient(x + dx, y + dy - rh * 0.4, 1, x + dx, y + dy - rh * 0.2, cw * 0.75);
        gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.7, '#d4d4d4'); gr.addColorStop(1, '#7c7c7c');
        g.fillStyle = gr;
        g.beginPath(); g.ellipse(x + dx, y + dy, cw * 0.62, rh * 1.05, 0, 0, Math.PI); g.fill();
        g.strokeStyle = 'rgba(70,70,70,0.35)'; g.lineWidth = 0.7;
        g.beginPath(); g.moveTo(x + dx, y + dy + 1); g.lineTo(x + dx, y + dy + rh * 0.9); g.stroke(); // rachis
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(5, 3);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

let MATS: ReturnType<typeof makeMaterials> | null = null;
function makeMaterials() {
  const tex = featherTexture();
  const plumage = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.88, emissive: 0x3a2410, emissiveIntensity: 0.25 });
  plumage.name = 'owl-plumage';
  const plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
  plain.name = 'owl-tuft';
  // Glowing irises: unlit, HDR instance colours so they just kiss the bloom threshold.
  const eye = new THREE.MeshBasicMaterial({ color: 0xffffff });
  eye.name = 'owl-eye';
  const pupil = new THREE.MeshStandardMaterial({ color: 0x050302, roughness: 0.15, metalness: 0 });
  pupil.name = 'owl-pupil';
  const horn = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 });
  horn.name = 'owl-horn';
  const feather = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, side: THREE.DoubleSide, emissive: 0x2a1c10, emissiveIntensity: 0.3 });
  feather.name = 'owl-feather';
  const proxy = new THREE.MeshBasicMaterial({ visible: false });
  return { plumage, plain, eye, pupil, horn, feather, proxy };
}
export function owlMaterials() { return (MATS ??= makeMaterials()); }

// ---------------------------------------------------------------------------
// The flock
// ---------------------------------------------------------------------------

interface OwlState {
  base: THREE.Matrix4;
  inv: THREE.Matrix4;
  size: number;
  rest: number;
  yaw: number; pitch: number; roll: number;
  yawT: number; pitchT: number; rollT: number;
  nextLook: number;
  blinkAt: number; nextBlink: number;
  ruffleAt: number; nextRuffle: number;
  flapAt: number;
  hootAt: number;
  sleepy: boolean;
  tufts: boolean;
  /** External head target (owl-local yaw/pitch), e.g. following the camera. */
  track: { yaw: number; pitch: number } | null;
}

interface Feather { m: THREE.Vector3; v: THREE.Vector3; spin: number; ph: number; born: number; landed: number; rot: THREE.Euler }

export class OwlFlock implements Animator {
  readonly group = new THREE.Group();
  /** Ray target covering every owl (invisible). */
  readonly hit: THREE.InstancedMesh;
  readonly owls: OwlState[] = [];
  private readonly meshes: Record<'body' | 'wing' | 'head' | 'eye' | 'pupil' | 'beak' | 'tuft' | 'feet', THREE.InstancedMesh>;
  private readonly feathers: THREE.InstancedMesh;
  private readonly fstate: Feather[] = [];
  private fnext = 0;
  private readonly fcap: number;
  private readonly lid = new THREE.Matrix4();
  private readonly s4 = new THREE.Matrix4();
  private readonly rng: SeededRandom;
  private focus: THREE.Vector3 | null = null;
  private focusUntil = 0;
  private now = 0;
  private readonly floorY: number;
  // scratch
  private readonly m = new THREE.Matrix4();
  private readonly h = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly partEye: THREE.Matrix4[];
  private readonly partPupil: THREE.Matrix4[];
  private readonly partBeak: THREE.Matrix4;
  private readonly partTuft: THREE.Matrix4[];

  constructor(specs: OwlSpec[], seed: string, o: { floorY?: number; feathers?: number; bounds?: THREE.Sphere } = {}) {
    const G = owlGeometry(), M = owlMaterials();
    this.rng = new SeededRandom(seed);
    this.floorY = o.floorY ?? 0;
    this.group.name = 'owl-flock';
    this.group.userData.keep = true;
    const n = specs.length;
    const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, count: number, name: string) => {
      const im = new THREE.InstancedMesh(geo, mat, count);
      im.name = `owls:${name}`;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.castShadow = false;
      im.receiveShadow = true;
      this.group.add(im);
      return im;
    };
    this.meshes = {
      body: mk(G.body, M.plumage, n, 'body'),
      wing: mk(G.wing, M.plumage, n * 2, 'wing'),
      head: mk(G.head, M.plumage, n, 'head'),
      eye: mk(G.eye, M.eye, n * 2, 'eye'),
      pupil: mk(G.pupil, M.pupil, n * 2, 'pupil'),
      beak: mk(G.beak, M.horn, n, 'beak'),
      tuft: mk(G.tuft, M.plain, n * 2, 'tuft'),
      feet: mk(G.feet, M.horn, n, 'feet'),
    };
    this.hit = mk(G.proxy, M.proxy, n, 'hit');
    const nf = o.feathers ?? 0;
    this.fcap = nf;
    this.feathers = mk(G.feather, M.feather, Math.max(1, nf), 'feathers');
    this.feathers.count = 0;

    this.partEye = [-1, 1].map((sx) => new THREE.Matrix4().makeTranslation(sx * 0.034, 0.03, 0.071));
    this.partPupil = [-1, 1].map((sx) => new THREE.Matrix4().makeTranslation(sx * 0.034, 0.03, 0.083));
    this.partBeak = new THREE.Matrix4().makeTranslation(0, 0.0, 0.082);
    this.partTuft = [-1, 1].map((sx) => new THREE.Matrix4().compose(new THREE.Vector3(sx * 0.052, 0.07, 0.005), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.15, 0, -sx * 0.4)), new THREE.Vector3(1, 1, 1)));

    const c = new THREE.Color();
    specs.forEach((sp, i) => {
      const look = OWL_SPECIES[sp.species];
      const size = look.size * (sp.scale ?? 1);
      const base = new THREE.Matrix4().compose(new THREE.Vector3(sp.x, sp.y, sp.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), sp.yaw), new THREE.Vector3(size, size, size));
      const rest = sp.look ?? 0;
      this.owls.push({
        base, inv: base.clone().invert(), size, rest,
        yaw: rest, pitch: 0, roll: 0, yawT: rest, pitchT: 0, rollT: 0,
        nextLook: this.rng.range(0.5, 5), blinkAt: -10, nextBlink: this.rng.range(0.5, 6), ruffleAt: -10, nextRuffle: this.rng.range(4, 30),
        flapAt: -10, hootAt: -10, sleepy: !!sp.sleepy, tufts: look.tufts, track: null,
      });
      const tint = this.rng.range(0.9, 1.08);
      this.meshes.body.setColorAt(i, c.set(look.body).multiplyScalar(tint));
      this.meshes.wing.setColorAt(i * 2, c.set(look.body).multiplyScalar(tint * 0.92));
      this.meshes.wing.setColorAt(i * 2 + 1, c);
      this.meshes.head.setColorAt(i, c.set(look.head).multiplyScalar(tint));
      for (const k of [0, 1]) {
        this.meshes.eye.setColorAt(i * 2 + k, c.set(look.eye).multiplyScalar(1.35));
        this.meshes.tuft.setColorAt(i * 2 + k, c.set(look.body).multiplyScalar(0.85));
      }
      this.meshes.beak.setColorAt(i, c.set(look.beak));
      this.meshes.feet.setColorAt(i, c.set(0x6a5a44));
      this.hit.setMatrixAt(i, base);
      this.meshes.feet.setMatrixAt(i, base);
    });
    for (const im of Object.values(this.meshes)) if (im.instanceColor) im.instanceColor.needsUpdate = true;
    this.hit.computeBoundingSphere();
    this.update(0, 0);
    const bounds = o.bounds ?? this.hit.boundingSphere!.clone().expandByPoint(this.hit.boundingSphere!.center.clone().addScalar(this.hit.boundingSphere!.radius + 0.5));
    for (const im of [...Object.values(this.meshes), this.feathers]) im.boundingSphere = bounds.clone();
  }

  /** Move an owl (e.g. one riding a swinging cage): `m` = flock-local base transform (size is applied on top). */
  setBase(i: number, m: THREE.Matrix4): void {
    const o = this.owls[i];
    o.base.copy(m).multiply(this.s4.makeScale(o.size, o.size, o.size));
    o.inv.copy(o.base).invert();
    this.meshes.feet.setMatrixAt(i, o.base);
    this.meshes.feet.instanceMatrix.needsUpdate = true;
  }

  /** Every owl within `range` turns to look at a point (flock-local) for a while. */
  lookAt(p: THREE.Vector3, seconds = 3, range = 12): void {
    this.focus = p.clone();
    this.focusUntil = this.now + seconds;
    void range;
  }

  /** Index of the owl nearest a flock-local point. */
  nearest(p: THREE.Vector3): number {
    let best = 0, bd = Infinity;
    this.owls.forEach((o, i) => {
      this.v.setFromMatrixPosition(o.base);
      const d = this.v.distanceToSquared(p);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }

  /** Flock-local position of an owl's head. */
  headOf(i: number): THREE.Vector3 {
    return HEAD_PIVOT.clone().add(new THREE.Vector3(0, 0.03, 0)).applyMatrix4(this.owls[i].base);
  }

  flap(i: number, feathers = 4): void {
    const o = this.owls[i];
    o.flapAt = this.now;
    o.hootAt = this.now + 0.15;
    o.nextBlink = this.now + 2;
    o.sleepy = false;
    const p = this.headOf(i);
    for (let k = 0; k < feathers; k++) this.spawnFeather(p, this.owls[i].size);
  }

  /** Turn an owl's head toward a flock-local point (null to release). */
  track(i: number, p: THREE.Vector3 | null): void {
    const o = this.owls[i];
    if (!p) { o.track = null; return; }
    this.v.copy(p).applyMatrix4(o.inv).sub(HEAD_PIVOT);
    const yaw = THREE.MathUtils.clamp(Math.atan2(this.v.x, this.v.z), -2.5, 2.5);
    const pitch = THREE.MathUtils.clamp(-Math.atan2(this.v.y, Math.hypot(this.v.x, this.v.z)), -0.6, 0.6);
    o.track = { yaw, pitch };
  }

  private spawnFeather(p: THREE.Vector3, size: number): void {
    const cap = this.fcap;
    if (!cap) return;
    const f: Feather = {
      m: p.clone().add(new THREE.Vector3(this.rng.range(-0.1, 0.1), this.rng.range(-0.1, 0.05), this.rng.range(-0.1, 0.1)).multiplyScalar(size)),
      v: new THREE.Vector3(this.rng.range(-0.5, 0.5), this.rng.range(0.2, 0.7), this.rng.range(-0.5, 0.5)),
      spin: this.rng.range(-3, 3), ph: this.rng.range(0, 6.28), born: this.now, landed: -1,
      rot: new THREE.Euler(this.rng.range(0, 6), this.rng.range(0, 6), this.rng.range(0, 6)),
    };
    const c = new THREE.Color(this.rng.pick([0xf2ead8, 0xc89a5a, 0x9a6a40, 0xe8dcc4]));
    if (this.fstate.length < cap) { this.fstate.push(f); this.feathers.setColorAt(this.fstate.length - 1, c); }
    else { this.fstate[this.fnext] = f; this.feathers.setColorAt(this.fnext, c); this.fnext = (this.fnext + 1) % cap; }
    if (this.feathers.instanceColor) this.feathers.instanceColor.needsUpdate = true;
  }

  update(dt: number, t: number): void {
    this.now = t;
    const R = this.rng, { m, h, q, e, v, s } = this;
    const focusOn = this.focus && t < this.focusUntil;
    const k = 1 - Math.exp(-dt * 10);
    this.owls.forEach((o, i) => {
      // --- where to look
      if (t > o.nextLook) {
        const r = R.next();
        if (r < 0.12) o.yawT = o.rest + (R.chance(0.5) ? 1 : -1) * R.range(2.2, 2.6); // the full over-the-shoulder swivel
        else if (r < 0.8) o.yawT = o.rest + R.range(-1.2, 1.2);
        else o.yawT = o.rest;
        o.pitchT = R.range(-0.25, 0.3);
        o.rollT = R.chance(0.25) ? R.range(-0.45, 0.45) : 0; // the quizzical tilt
        o.nextLook = t + R.range(1.2, 6);
      }
      let yT = o.yawT, pT = o.pitchT, rT = o.rollT;
      if (focusOn) {
        v.copy(this.focus!).applyMatrix4(o.inv).sub(HEAD_PIVOT);
        yT = THREE.MathUtils.clamp(Math.atan2(v.x, v.z), -2.5, 2.5);
        pT = THREE.MathUtils.clamp(-Math.atan2(v.y, Math.hypot(v.x, v.z)), -0.6, 0.6);
        rT = 0;
      }
      if (o.track) { yT = o.track.yaw; pT = o.track.pitch; rT = 0.12 * Math.sin(t * 0.7); }
      o.yaw += (yT - o.yaw) * k;
      o.pitch += (pT - o.pitch) * k;
      o.roll += (rT - o.roll) * k * 0.6;

      // --- blink, ruffle, flap
      if (t > o.nextBlink) { o.blinkAt = t; o.nextBlink = t + R.range(1.8, 7); }
      const bt = t - o.blinkAt;
      let open = bt >= 0 && bt < 0.18 ? Math.abs(Math.cos((bt / 0.18) * Math.PI)) : 1;
      if (o.sleepy) open = Math.min(open, 0.28 + 0.06 * Math.sin(t * 0.4 + i));
      if (t > o.nextRuffle) { o.ruffleAt = t; o.nextRuffle = t + R.range(10, 40); }
      const rt = t - o.ruffleAt;
      const ruffle = rt >= 0 && rt < 0.9 ? Math.sin((rt / 0.9) * Math.PI) * (1 + 0.25 * Math.sin(rt * 45)) : 0;
      const ft = t - o.flapAt;
      const flapEnv = ft >= 0 && ft < 1.6 ? Math.sin(Math.min(1, ft / 0.12) * Math.PI / 2) * (ft > 1.2 ? 1 - (ft - 1.2) / 0.4 : 1) : 0;
      const beat = flapEnv * (0.55 + 0.45 * Math.sin(ft * 30));
      const hop = flapEnv * 0.05 * Math.abs(Math.sin(ft * 15));
      const hoot = t - o.hootAt >= 0 && t - o.hootAt < 1.2 ? Math.sin(((t - o.hootAt) / 1.2) * Math.PI * 3) : 0;
      const breathe = 1 + 0.015 * Math.sin(t * 2.1 + i * 1.7);

      // body
      m.copy(o.base).multiply(h.compose(v.set(0, hop, 0), q.identity(), s.set(breathe + 0.12 * ruffle, 1 - 0.03 * ruffle + 0.04 * Math.max(0, hoot), breathe + 0.12 * ruffle)));
      this.meshes.body.setMatrixAt(i, m);
      // wings
      for (const [w, sx] of [[0, -1], [1, 1]] as const) {
        const a = 0.1 + beat * 1.35 + 0.18 * ruffle;
        m.copy(o.base).multiply(h.compose(v.set(sx * (0.092 + 0.01 * ruffle), 0.24 + hop, -0.01), q.setFromEuler(e.set(-0.1 - beat * 0.3, sx * beat * 0.4, sx * a)), s.set(1, 1, 1)));
        this.meshes.wing.setMatrixAt(i * 2 + w, m);
      }
      // head frame
      q.setFromEuler(e.set(o.pitch + 0.12 * hoot, o.yaw, o.roll + 0.05 * ruffle * Math.sin(t * 30), 'YXZ'));
      h.copy(o.base).multiply(m.compose(v.set(0, HEAD_PIVOT.y + hop - 0.012 * Math.max(0, hoot), 0), q, s.set(1, 1, 1)));
      this.meshes.head.setMatrixAt(i, h);
      this.meshes.beak.setMatrixAt(i, m.copy(h).multiply(this.partBeak));
      for (const k2 of [0, 1]) {
        const lid = this.lid.makeScale(1, Math.max(0.06, open), 1);
        this.meshes.eye.setMatrixAt(i * 2 + k2, m.copy(h).multiply(this.partEye[k2]).multiply(lid));
        this.meshes.pupil.setMatrixAt(i * 2 + k2, m.copy(h).multiply(this.partPupil[k2]).multiply(lid.makeScale(1 + 0.25 * flapEnv, Math.max(0.06, open) * (1 + 0.25 * flapEnv), 1)));
        if (o.tufts) {
          const perk = 1 + 0.25 * flapEnv + 0.15 * Math.max(0, hoot);
          this.meshes.tuft.setMatrixAt(i * 2 + k2, m.copy(h).multiply(this.partTuft[k2]).multiply(lid.makeScale(1, perk, 1)));
        } else this.meshes.tuft.setMatrixAt(i * 2 + k2, m.makeScale(0, 0, 0));
      }
    });
    for (const key of ['body', 'wing', 'head', 'beak', 'eye', 'pupil', 'tuft'] as const) this.meshes[key].instanceMatrix.needsUpdate = true;

    // drifting feathers
    if (this.fstate.length) {
      this.fstate.forEach((f, i) => {
        const age = t - f.born;
        if (f.landed < 0) {
          f.v.y = Math.max(-0.35, f.v.y - dt * 1.6);
          f.v.x *= 1 - dt * 1.5; f.v.z *= 1 - dt * 1.5;
          f.m.addScaledVector(f.v, dt);
          f.m.x += Math.sin(t * 2.2 + f.ph) * 0.25 * dt;
          f.m.z += Math.cos(t * 1.9 + f.ph) * 0.25 * dt;
          f.rot.x = Math.PI / 2 + 0.6 * Math.sin(t * 2.2 + f.ph);
          f.rot.z += f.spin * dt * 0.3;
          if (f.m.y <= this.floorY + 0.004) { f.m.y = this.floorY + 0.004; f.landed = t; f.rot.x = -Math.PI / 2; }
        }
        const fade = f.landed > 0 && t - f.landed > 40 ? Math.max(0, 1 - (t - f.landed - 40) / 2) : 1;
        const sc = Math.min(1, age / 0.1) * fade;
        this.feathers.setMatrixAt(i, m.compose(f.m, q.setFromEuler(f.rot), s.set(sc, sc, sc)));
      });
      this.feathers.count = this.fstate.length;
      this.feathers.instanceMatrix.needsUpdate = true;
    }
  }
}
