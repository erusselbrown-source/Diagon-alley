/**
 * Shared scaffolding for the smaller walk-in shop interiors (Madam Malkin's,
 * the apothecary, the menagerie): a room builder that lines the townhouse
 * shell (floor, papered/panelled walls, cornice, ceiling, a vestibule behind
 * the door with display partitions that hide the window dioramas), plus the
 * bookkeeping every interior needs — interactables, pooled local lights,
 * animators, collision footprints, golden-duck collectibles and the final
 * `ShopInterior` record.
 *
 * Everything lives in the shop's LOCAL frame (origin front-centre at pavement
 * level, +Z toward the street). All textures are painted on canvases (rule 2).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeometryBucket, PROFILES, extrudeProfile, mergeStatic, normalizeForMerge, type Animator, type Kit } from '../../architecture/kit';
import { SeededRandom } from '../../core/random';
import { LocalInstances, type Circle, type Interactable, type LocalLight, type Rect, type ShopInterior } from '../interior';

export const WALL_IN = 0.035;
export const C = (hex: number) => new THREE.Color(hex);
export const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const lathe = (pts: number[][], seg = 20) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
/** Merge geometries (normalised attributes) into one. */
export const merge = (...gs: THREE.BufferGeometry[]) => mergeGeometries(gs.map((g) => normalizeForMerge(g)))!;

// ---------------------------------------------------------------------------
// Wall runs
// ---------------------------------------------------------------------------

export interface Run { len: number; phi: number; m: THREE.Matrix4 }
/** A straight wall from (ax, az) to (bx, bz); the room is on its left (u along, v into the room). */
export function run(ax: number, az: number, bx: number, bz: number): Run {
  const d = new THREE.Vector2(bx - ax, bz - az), len = d.length();
  d.normalize();
  const phi = Math.atan2(-d.y, d.x);
  const m = new THREE.Matrix4().makeRotationY(phi).setPosition(ax - d.y * WALL_IN, 0, az + d.x * WALL_IN);
  return { len, phi, m };
}
/** Run-local (u along, y, v into the room) → room coordinates. */
export const at = (r: Run, u: number, y: number, v: number) => V3(u, y, v).applyMatrix4(r.m);

/** A plane with UVs in units of `tile` metres. */
export function tiledPlane(w: number, h: number, tile: number, tileY = tile): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * h / tileY);
  return g;
}

// ---------------------------------------------------------------------------
// Canvas textures (all tile seamlessly)
// ---------------------------------------------------------------------------

function canvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}
export function canvasTexture(c: HTMLCanvasElement, repeat = true, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** Draw `f` at (x, y) and its wrapped copies so a motif straddling an edge tiles. */
function wrapped(S: number, x: number, y: number, f: (x: number, y: number) => void, H = S): void {
  for (const dx of [-S, 0, S]) for (const dy of [-H, 0, H]) f(x + dx, y + dy);
}
const rgb = (c: THREE.Color, k = 1, a = 1) => `rgba(${Math.round(Math.min(1, c.r * k) * 255)},${Math.round(Math.min(1, c.g * k) * 255)},${Math.round(Math.min(1, c.b * k) * 255)},${a})`;
const sc = (hex: number) => new THREE.Color(hex).convertLinearToSRGB();

/** Basket-weave oak parquet: 2×2 squares of four planks, alternating direction. One repeat = 1.2 m. */
export function parquetTexture(seed: string, base = 0xa8743e): THREE.CanvasTexture {
  const S = 512, N = 4, sq = S / N, rng = new SeededRandom(seed);
  const [c, g] = canvas(S);
  const col = sc(base);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const horiz = (i + j) % 2 === 0;
    for (let k = 0; k < 4; k++) {
      const f = rng.range(0.78, 1.12);
      g.fillStyle = rgb(col, f);
      const [x, y, w, h] = horiz ? [i * sq, j * sq + k * sq / 4, sq, sq / 4] : [i * sq + k * sq / 4, j * sq, sq / 4, sq];
      g.fillRect(x, y, w, h);
      // grain
      g.strokeStyle = `rgba(70,35,10,${rng.range(0.08, 0.18)})`;
      g.lineWidth = 1;
      for (let l = 0; l < 7; l++) {
        g.beginPath();
        if (horiz) { const yy = y + rng.range(2, h - 2); g.moveTo(x, yy); g.bezierCurveTo(x + w / 3, yy + rng.range(-3, 3), x + 2 * w / 3, yy + rng.range(-3, 3), x + w, yy); }
        else { const xx = x + rng.range(2, w - 2); g.moveTo(xx, y); g.bezierCurveTo(xx + rng.range(-3, 3), y + h / 3, xx + rng.range(-3, 3), y + 2 * h / 3, xx, y + h); }
        g.stroke();
      }
      g.strokeStyle = 'rgba(40,20,8,0.55)';
      g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    }
  }
  // wax sheen and scuffs
  for (let i = 0; i < 90; i++) {
    const x = rng.range(0, S), y = rng.range(0, S), r = rng.range(8, 40);
    wrapped(S, x, y, (xx, yy) => {
      const gr = g.createRadialGradient(xx, yy, 0, xx, yy, r);
      gr.addColorStop(0, `rgba(255,220,170,${rng.range(0.02, 0.06)})`); gr.addColorStop(1, 'rgba(255,220,170,0)');
      g.fillStyle = gr; g.fillRect(xx - r, yy - r, r * 2, r * 2);
    });
  }
  return canvasTexture(c);
}

/** Wide, worn floorboards with staggered butt joints and nail heads. One repeat = 1.6 m square. */
export function boardsTexture(seed: string, base = 0x9a6a3c, rows = 8): THREE.CanvasTexture {
  const S = 512, rng = new SeededRandom(seed), bh = S / rows;
  const [c, g] = canvas(S);
  const col = sc(base);
  for (let r = 0; r < rows; r++) {
    let x = rng.range(-S / 2, 0);
    const y = r * bh;
    while (x < S) {
      const len = rng.range(S * 0.4, S * 0.9);
      const f = rng.range(0.75, 1.15);
      // draw with wrap so the row joins up seamlessly
      const draw = (xx: number) => {
        g.fillStyle = rgb(col, f); g.fillRect(xx, y, len, bh);
        g.strokeStyle = `rgba(60,30,10,0.12)`;
        for (let l = 0; l < 6; l++) { const yy = y + rng.range(3, bh - 3); g.beginPath(); g.moveTo(xx, yy); g.bezierCurveTo(xx + len / 3, yy + rng.range(-4, 4), xx + 2 * len / 3, yy + rng.range(-4, 4), xx + len, yy); g.stroke(); }
        g.fillStyle = 'rgba(30,15,5,0.7)'; g.fillRect(xx, y, 2, bh);
        g.fillStyle = 'rgba(30,20,15,0.6)';
        for (const nx of [xx + 8, xx + len - 8]) for (const ny of [y + bh * 0.25, y + bh * 0.75]) { g.beginPath(); g.arc(nx, ny, 1.6, 0, Math.PI * 2); g.fill(); }
      };
      draw(x);
      if (x + len > S) draw(x - S);
      if (x < 0) draw(x + S);
      x += len;
    }
    g.fillStyle = 'rgba(25,12,5,0.65)'; g.fillRect(0, y, S, 2);
  }
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(40,20,8,${rng.range(0.02, 0.07)})`; const x = rng.range(0, S), y = rng.range(0, S), r = rng.range(2, 10); wrapped(S, x, y, (xx, yy) => { g.beginPath(); g.arc(xx, yy, r, 0, Math.PI * 2); g.fill(); }); }
  return canvasTexture(c);
}

/** Warm sandstone flags in running courses with mortar joints. One repeat = 2 m. */
export function flagstoneTexture(seed: string, base = 0xb89670): THREE.CanvasTexture {
  const S = 512, rng = new SeededRandom(seed), rows = 4, rh = S / rows;
  const [c, g] = canvas(S);
  g.fillStyle = '#4a3a2c'; g.fillRect(0, 0, S, S);
  const col = sc(base);
  for (let r = 0; r < rows; r++) {
    const cols = rng.int(3, 4), off = rng.range(0, S / cols);
    for (let k = 0; k < cols; k++) {
      const x0 = off + (k * S) / cols, w = S / cols, y0 = r * rh;
      const f = rng.range(0.78, 1.1), hue = rng.range(-0.04, 0.04);
      const cc = col.clone().offsetHSL(hue, 0, 0);
      wrapped(S, x0, y0, (x, y) => {
        g.fillStyle = rgb(cc, f);
        g.beginPath(); g.roundRect(x + 3, y + 3, w - 6, rh - 6, 6); g.fill();
      });
      for (let i = 0; i < 30; i++) {
        const x = x0 + rng.range(6, w - 6), y = y0 + rng.range(6, rh - 6), rr = rng.range(3, 14);
        g.fillStyle = rng.chance(0.5) ? `rgba(255,240,210,${rng.range(0.03, 0.08)})` : `rgba(60,40,20,${rng.range(0.04, 0.1)})`;
        wrapped(S, x, y, (xx, yy) => { g.beginPath(); g.arc(xx, yy, rr, 0, Math.PI * 2); g.fill(); });
      }
    }
  }
  return canvasTexture(c);
}

/** Damask wallpaper: soft stripes and a curled medallion on a diamond lattice. One repeat ≈ 0.6 m. */
export function damaskTexture(seed: string, ground: string, ink: string, accent: string): THREE.CanvasTexture {
  const S = 256, rng = new SeededRandom(seed);
  const [c, g] = canvas(S);
  g.fillStyle = ground; g.fillRect(0, 0, S, S);
  for (let x = 0; x < S; x += 32) { g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(x, 0, 12, S); }
  const motif = (x: number, y: number, k: number) => {
    g.save(); g.translate(x, y); g.scale(k, k);
    g.fillStyle = ink;
    g.beginPath();
    g.moveTo(0, -46);
    g.bezierCurveTo(18, -30, 30, -10, 10, 4); g.bezierCurveTo(26, 6, 30, 24, 14, 30); g.bezierCurveTo(10, 40, 4, 44, 0, 50);
    g.bezierCurveTo(-4, 44, -10, 40, -14, 30); g.bezierCurveTo(-30, 24, -26, 6, -10, 4); g.bezierCurveTo(-30, -10, -18, -30, 0, -46);
    g.fill();
    g.fillStyle = ground;
    g.beginPath(); g.ellipse(0, 8, 6, 14, 0, 0, Math.PI * 2); g.fill();
    for (const sx of [-1, 1]) { g.beginPath(); g.arc(sx * 13, -14, 4, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = accent;
    g.beginPath(); g.ellipse(0, 8, 2.5, 7, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  };
  wrapped(S, 0, 0, (x, y) => motif(x, y, 1.2));
  wrapped(S, S / 2, S / 2, (x, y) => motif(x, y, 1.2));
  g.fillStyle = accent;
  for (const [x, y] of [[S / 2, 0], [0, S / 2]]) wrapped(S, x, y, (xx, yy) => {
    g.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, r = i % 2 ? 3 : 8; g.lineTo(xx + Math.cos(a) * r, yy + Math.sin(a) * r); }
    g.closePath(); g.fill();
  });
  for (let i = 0; i < 80; i++) { g.fillStyle = `rgba(40,20,10,${rng.range(0, 0.04)})`; const x = rng.range(0, S), y = rng.range(0, S), r = rng.range(2, 8); wrapped(S, x, y, (xx, yy) => { g.beginPath(); g.arc(xx, yy, r, 0, Math.PI * 2); g.fill(); }); }
  return canvasTexture(c);
}

/** Vertical tongue-and-groove boarding, painted (with a little wear). One repeat = 1 m. */
export function matchboardTexture(seed: string, paint: string): THREE.CanvasTexture {
  const S = 256, rng = new SeededRandom(seed), n = 8, w = S / n;
  const [c, g] = canvas(S);
  g.fillStyle = paint; g.fillRect(0, 0, S, S);
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(255,255,255,${rng.range(0.0, 0.07)})`; g.fillRect(i * w + 2, 0, w - 4, S);
    g.fillStyle = 'rgba(20,10,5,0.45)'; g.fillRect(i * w, 0, 2, S);
    g.fillStyle = 'rgba(255,240,220,0.12)'; g.fillRect(i * w + 2, 0, 1, S);
  }
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(120,80,40,${rng.range(0.05, 0.15)})`; const x = rng.range(0, S), y = rng.range(0, S); wrapped(S, x, y, (xx, yy) => g.fillRect(xx, yy, rng.range(1, 4), rng.range(4, 18))); }
  return canvasTexture(c);
}

/** Neutral woven cloth (white, tinted per instance / material colour). One repeat = 0.25 m. */
export function weaveTexture(seed: string): THREE.CanvasTexture {
  const S = 128, rng = new SeededRandom(seed);
  const [c, g] = canvas(S);
  g.fillStyle = '#e8e4e0'; g.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 2) for (let x = 0; x < S; x += 4) {
    const o = ((y / 2) % 2) * 2;
    g.fillStyle = `rgba(255,255,255,${rng.range(0.1, 0.3)})`; g.fillRect((x + o) % S, y, 2, 1);
    g.fillStyle = `rgba(60,50,50,${rng.range(0.04, 0.12)})`; g.fillRect((x + o + 2) % S, y + 1, 2, 1);
  }
  return canvasTexture(c);
}

/** Silvered mirror glass: a soft warm-to-cool gradient with faint diagonal sheens and foxed edges. */
export function mirrorTexture(): THREE.CanvasTexture {
  const W = 128, H = 256;
  const [c, g] = canvas(W, H);
  const grad = g.createLinearGradient(0, 0, W * 0.4, H);
  grad.addColorStop(0, '#d8e2ea'); grad.addColorStop(0.45, '#9aa8b8'); grad.addColorStop(0.7, '#b8a8b4'); grad.addColorStop(1, '#8a7a80');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'lighter';
  for (const [x, w, a] of [[30, 18, 0.22], [62, 6, 0.3], [90, 26, 0.12]] as const) {
    g.save(); g.translate(x, H / 2); g.rotate(0.35);
    const sg = g.createLinearGradient(-w, 0, w, 0);
    sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, `rgba(255,250,240,${a})`); sg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sg; g.fillRect(-w, -H, w * 2, H * 2); g.restore();
  }
  g.globalCompositeOperation = 'source-over';
  const vg = g.createRadialGradient(W / 2, H / 2, W * 0.3, W / 2, H / 2, H * 0.62);
  vg.addColorStop(0, 'rgba(60,40,30,0)'); vg.addColorStop(1, 'rgba(60,40,30,0.4)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  return canvasTexture(c, false);
}

/** Stripes for hat boxes and awnings (horizontal bands across u). */
export function stripeTexture(a: string, b: string, n = 8, edge?: string): THREE.CanvasTexture {
  const S = 256;
  const [c, g] = canvas(S);
  for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect((i * S) / n, 0, S / n, S); }
  if (edge) { g.fillStyle = edge; g.fillRect(0, 0, S, 10); g.fillRect(0, S - 10, S, 10); }
  return canvasTexture(c);
}

/** A small painted label / sign with up to four lines. */
export function labelTexture(lines: string[], o: { w?: number; h?: number; ground?: string; ink?: string; accent?: string; font?: string; italicLast?: boolean } = {}): THREE.CanvasTexture {
  const W = o.w ?? 512, H = o.h ?? 256;
  const [c, g] = canvas(W, H);
  g.fillStyle = o.ground ?? '#efe2c0'; g.fillRect(0, 0, W, H);
  const grad = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.7);
  grad.addColorStop(0, 'rgba(255,255,255,0.06)'); grad.addColorStop(1, 'rgba(60,30,10,0.22)');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  g.strokeStyle = o.accent ?? '#8a5a2a'; g.lineWidth = Math.max(3, H * 0.03); g.strokeRect(H * 0.05, H * 0.05, W - H * 0.1, H - H * 0.1);
  g.lineWidth = 1.5; g.strokeRect(H * 0.09, H * 0.09, W - H * 0.18, H - H * 0.18);
  g.fillStyle = o.ink ?? '#3a1a0a';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const n = lines.length;
  lines.forEach((l, i) => {
    const small = o.italicLast && i === n - 1 && n > 1;
    const fs = Math.min((small ? 0.13 : 0.24) * H * (n > 2 ? 0.85 : 1), (W * 0.84) / Math.max(4, l.length) * 1.75);
    g.font = `${small ? 'italic 400' : '700'} ${fs}px ${o.font ?? "Georgia, 'Times New Roman', serif"}`;
    g.fillText(l, W / 2, H / 2 + (i - (n - 1) / 2) * H * (n > 2 ? 0.22 : 0.27));
  });
  return canvasTexture(c, false);
}

// ---------------------------------------------------------------------------
// The room builder
// ---------------------------------------------------------------------------

export interface RoomDims {
  /** Inner half-width (party wall faces). */
  XW: number;
  /**
   * Optional skewed party-wall faces, as x at the partition (ZP) and at the back (ZB).
   * On the inside of the street's bend a neighbour's wall cuts diagonally into the
   * plot; the lining follows it so no foreign brick shows through.
   */
  left?: [number, number];
  right?: [number, number];
  /** Back wall face (z). */
  ZB: number;
  /** Display partition (front of the room proper). */
  ZP: number;
  /** Vestibule front (behind the facade). */
  ZF: number;
  /** Door centre x and vestibule half-width. */
  DX: number;
  VX: number;
  /** Door half-width (threshold). */
  DW: number;
  FL: number;
  CY: number;
}

export interface ShellSpec {
  floor: THREE.Material;
  floorTile: number;
  paper: THREE.Material;
  paperTile: number;
  /** Wainscot panelling below the dado rail (null: paper to the skirting). */
  wainscot: THREE.Material | null;
  panel?: THREE.Material;
  dado?: number;
  rail: THREE.Material;
  skirting: THREE.Material;
  cornice: THREE.Material;
  ceiling: THREE.Material;
  ceilingTile: number;
  /** Partition / vestibule wall body material. */
  partition: THREE.Material;
  /** Picture rail (thin) material, or none. */
  pictureRail?: THREE.Material;
}

export class Room {
  readonly group = new THREE.Group();
  readonly staticG = new THREE.Group();
  readonly bucket = new GeometryBucket();
  readonly inst = new LocalInstances();
  readonly interactables: Interactable[] = [];
  readonly lights: LocalLight[] = [];
  readonly blockers: Rect[] = [];
  readonly circles: Circle[] = [];
  readonly tickers: ((dt: number, t: number) => void)[] = [];
  readonly runs: Run[] = [];
  /** Named wall runs: party walls, back wall and (when present) the two display partitions. */
  readonly walls: { left?: Run; back?: Run; right?: Run; partL?: Run; partR?: Run } = {};
  /** Animation clock (seconds) — use with `t0 = room.now` for one-shot reactions. */
  now = 0;
  ducks = 0;
  private readonly proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  private readonly shadowMats = new Set<THREE.Material>();
  private duckGeo?: THREE.BufferGeometry;

  constructor(readonly kit: Kit, name: string, readonly d: RoomDims) {
    this.group.name = name;
    this.group.userData.keep = true; // street batching leaves it alone; the world hides it with distance
    this.staticG.name = `${name}-static`;
    this.group.add(this.staticG);
  }

  toWorld = (p: THREE.Vector3) => p.clone().applyMatrix4(this.group.matrixWorld);
  /** Left / right wall face x at depth z. */
  xl(z: number): number { const l = this.d.left; return l ? l[0] + (l[1] - l[0]) * (z - this.d.ZP) / (this.d.ZB - this.d.ZP) : -this.d.XW; }
  xr(z: number): number { const r = this.d.right; return r ? r[0] + (r[1] - r[0]) * (z - this.d.ZP) / (this.d.ZB - this.d.ZP) : this.d.XW; }

  /** A named dynamic group (kept out of the static bake). */
  dyn(name: string, parent: THREE.Object3D = this.group): THREE.Group {
    const g = new THREE.Group(); g.name = name; parent.add(g); return g;
  }
  mesh(geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m;
  }
  /** Invisible, generous click volume for small or thin targets. */
  proxy(parent: THREE.Object3D, geo: THREE.BufferGeometry, x = 0, y = 0, z = 0): THREE.Mesh { return this.mesh(geo, this.proxyMat, parent, x, y, z); }
  /** Merge a piece's static meshes per material; `keep` parts stay separate (animated). */
  bake(g: THREE.Object3D, keep: THREE.Object3D[] = []): void {
    for (const k of keep) k.userData.keep = true;
    mergeStatic(g, `${g.name}-baked`);
  }
  tick(f: (dt: number, t: number) => void): void { this.tickers.push(f); }

  /** Floor, ceiling, papered walls with wainscot, cornice, display partitions and the vestibule. */
  shell(s: ShellSpec): void {
    const { XW, ZB, ZP, ZF, DX, VX, FL, CY } = this.d;
    const b = this.bucket, M = this.kit.mats;
    const charcoal = M.get('paint-charcoal');
    this.shadowMats.add(s.ceiling).add(s.partition).add(charcoal);
    // floor + a backing slab (so the shadow map sees solid ground)
    const fg = tiledPlane(XW * 2, ZF - ZB, s.floorTile).rotateX(-Math.PI / 2);
    b.add(s.floor, fg, new THREE.Matrix4().makeTranslation(0, FL, (ZF + ZB) / 2));
    b.box(charcoal, XW * 2, 0.1, ZF - ZB, 0.01, { x: 0, y: FL - 0.052, z: (ZF + ZB) / 2 });
    const cg = tiledPlane(XW * 2, ZF - ZB, s.ceilingTile).rotateX(Math.PI / 2);
    b.add(s.ceiling, cg, new THREE.Matrix4().makeTranslation(0, CY, (ZF + ZB) / 2));
    b.box(charcoal, XW * 2 + 0.1, 0.1, ZF - ZB + 0.1, 0.01, { x: 0, y: CY + 0.055, z: (ZF + ZB) / 2 });

    // Display partitions + vestibule walls (solid: they hide the diorama boxes and the street).
    const xl = (z: number) => this.xl(z), xr = (z: number) => this.xr(z);
    const vL = DX - VX, vR = Math.min(DX + VX, xr(ZP));
    const rightOpen = DX + VX > xr(ZP) - 0.25, leftOpen = DX - VX < xl(ZP) + 0.25;
    const wallBox = (x0: number, x1: number, z0: number, z1: number) => b.box(s.partition, Math.max(0.02, x1 - x0), CY - FL, Math.max(0.02, z1 - z0), 0.01, { x: (x0 + x1) / 2, y: (FL + CY) / 2, z: (z0 + z1) / 2 });
    if (!leftOpen) { wallBox(xl(ZP) - 0.1, vL, ZP - 0.04, ZP + 0.04); wallBox(vL - 0.04, vL + 0.04, ZP, ZF); }
    if (!rightOpen) { wallBox(vR, xr(ZP) + 0.1, ZP - 0.04, ZP + 0.04); wallBox(vR - 0.04, vR + 0.04, ZP, ZF); }
    const lx0 = leftOpen ? xl(ZP) : vL, lx1 = rightOpen ? xr(ZP) : vR;
    // lintel + cornice over the opening into the room
    b.box(s.partition, lx1 - lx0, 0.6, 0.12, 0.01, { x: (lx0 + lx1) / 2, y: CY - 0.3, z: ZP });
    b.add(s.cornice, extrudeProfile(PROFILES.cornice(0.1), lx1 - lx0), new THREE.Matrix4().makeRotationY(Math.PI).setPosition(lx1, CY - 0.66, ZP - 0.06));
    b.box(s.rail, lx1 - lx0, 0.05, 0.14, 0.01, { x: (lx0 + lx1) / 2, y: CY - 0.6, z: ZP });

    const R = this.runs;
    R.push(this.walls.left = run(xl(ZP), ZP, xl(ZB), ZB), this.walls.back = run(xl(ZB), ZB, xr(ZB), ZB), this.walls.right = run(xr(ZB), ZB, xr(ZP), ZP));
    if (rightOpen) R.push(run(xr(ZP), ZP, xr(ZF), ZF)); else R.push(this.walls.partR = run(xr(ZP), ZP, vR, ZP), run(vR, ZP, vR, ZF));
    if (leftOpen) R.push(run(xl(ZF), ZF, xl(ZP), ZP)); else R.push(run(vL, ZF, vL, ZP), this.walls.partL = run(vL, ZP, xl(ZP), ZP));
    // the inside of the facade either side of the door (vestibule)
    const dw = this.d.DW + 0.12;
    if (DX - dw - lx0 > 0.05) R.push(run(lx0, ZF, DX - dw, ZF));
    if (lx1 - (DX + dw) > 0.05) R.push(run(DX + dw, ZF, lx1, ZF));
    const DADO = s.dado ?? 0.95;
    for (const r of R) {
      const L = r.len;
      if (L < 0.04) continue;
      const rb = new GeometryBucket();
      const y0 = s.wainscot ? FL + DADO + 0.04 : FL + 0.16;
      const ph = CY - 0.18 - y0;
      rb.add(s.paper, tiledPlane(L, ph, s.paperTile), new THREE.Matrix4().makeTranslation(L / 2, y0 + ph / 2, 0.004));
      rb.box(s.skirting, L, 0.16, 0.03, 0.008, { x: L / 2, y: FL + 0.08, z: 0.016 });
      if (s.wainscot) {
        rb.box(s.wainscot, L, DADO, 0.018, 0.004, { x: L / 2, y: FL + DADO / 2, z: 0.009 });
        const pm = s.panel ?? s.wainscot;
        const n = Math.max(1, Math.round((L - 0.2) / 0.62));
        const pw = (L - 0.2) / n;
        if (L > 0.45) for (let i = 0; i < n; i++) {
          rb.box(pm, pw - 0.14, DADO - 0.42, 0.022, 0.01, { x: 0.1 + pw * (i + 0.5), y: FL + 0.2 + (DADO - 0.42) / 2 + 0.04, z: 0.026 });
        }
        rb.box(s.rail, L, 0.055, 0.05, 0.012, { x: L / 2, y: FL + DADO + 0.02, z: 0.025 });
      }
      if (s.pictureRail) rb.box(s.pictureRail, L, 0.025, 0.02, 0.004, { x: L / 2, y: CY - 0.5, z: 0.012 });
      rb.add(s.cornice, extrudeProfile(PROFILES.cornice(0.18), L), new THREE.Matrix4().makeTranslation(0, CY - 0.2, 0));
      const g = rb.build('wall-run');
      g.applyMatrix4(r.m);
      this.staticG.add(g);
    }
  }

  /** A framed panel (sign / poster / painting) on a run. */
  frame(r: Run, u: number, y: number, w: number, h: number, face: THREE.Material, frameMat: THREE.Material, depth = 0.035, v = 0.008): void {
    const fb = new GeometryBucket();
    const t = 0.045;
    fb.box(frameMat, w + 2 * t, t, depth, 0.01, { x: 0, y: h / 2 + t / 2, z: depth / 2 });
    fb.box(frameMat, w + 2 * t, t, depth, 0.01, { x: 0, y: -h / 2 - t / 2, z: depth / 2 });
    fb.box(frameMat, t, h, depth, 0.01, { x: -w / 2 - t / 2, y: 0, z: depth / 2 });
    fb.box(frameMat, t, h, depth, 0.01, { x: w / 2 + t / 2, y: 0, z: depth / 2 });
    fb.add(face, new THREE.PlaneGeometry(w, h), new THREE.Matrix4().makeTranslation(0, 0, 0.012));
    const g = fb.build('frame');
    g.applyMatrix4(new THREE.Matrix4().makeTranslation(u, y, v).premultiply(r.m));
    this.staticG.add(g);
  }

  /** An emissive-faced sign material from a label texture. */
  signMat(key: string, lines: string[], o: Parameters<typeof labelTexture>[1] = {}, glow = 0.25): THREE.Material {
    return this.kit.mats.memo(`room-sign-${key}`, () => {
      const t = labelTexture(lines, o);
      return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: glow, roughness: 0.75 });
    });
  }

  /** Hide golden ducks (collectibles) at the given spots: [position, yaw]. */
  hideDucks(prefix: string, spots: [THREE.Vector3, number][]): void {
    const M = this.kit.mats;
    const gold = M.memo('room-duck-gold', () => new THREE.MeshStandardMaterial({ color: 0xffc640, metalness: 1, roughness: 0.22, emissive: 0x6a4200, emissiveIntensity: 0.6 }));
    this.duckGeo ??= merge(
      new THREE.SphereGeometry(0.06, 16, 12).scale(1.25, 0.85, 1).translate(0, 0.05, 0),
      new THREE.SphereGeometry(0.038, 14, 10).translate(0.045, 0.115, 0),
      new THREE.ConeGeometry(0.018, 0.045, 10).rotateZ(-Math.PI / 2).scale(1, 0.6, 1).translate(0.095, 0.108, 0),
      new THREE.ConeGeometry(0.03, 0.05, 10).rotateZ(Math.PI / 2 + 0.6).translate(-0.075, 0.08, 0),
    );
    spots.forEach(([p, yaw], i) => {
      const g = this.dyn(`golden-duck-${prefix}-${i}`);
      const d = this.mesh(this.duckGeo!, gold, g);
      d.scale.setScalar(1.1);
      this.proxy(g, new THREE.SphereGeometry(0.14, 8, 6), 0.01, 0.08, 0);
      g.position.copy(p);
      g.rotation.y = yaw;
      let found = false;
      this.tick((_dt, t) => { if (!found) d.rotation.y = 0.18 * Math.sin(t * 1.5 + i * 2); });
      this.interactables.push({
        object: g,
        activate: (fx) => {
          if (found) return;
          found = true;
          const w = g.getWorldPosition(new THREE.Vector3());
          g.visible = false;
          fx.sparkle(w, [C(0xffc640), C(0xfff0a0), C(0xffffff)], 70, 1.8);
          fx.collect(`duck-${prefix}-${i}`, w);
        },
      });
    });
    this.ducks += spots.length;
  }

  /** Bake the static shell + pieces, build instances and return the interior record. */
  finish(doorLeaves: THREE.Object3D[]): ShopInterior {
    const { XW, ZB, ZP, ZF, DX, VX, DW, FL, CY } = this.d;
    this.staticG.add(...[...this.bucket.build('shell').children]);
    const baked = mergeStatic(this.staticG, `${this.group.name}-baked`);
    this.inst.build(this.staticG);
    const shadow = this.shadowMats;
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.receiveShadow = true;
      // only the shell's ceiling and partitions cast (they stop moonlight leaking through upper windows)
      m.castShadow = m.parent === baked && shadow.has(m.material as THREE.Material);
    });
    const tickers = this.tickers;
    const animators: Animator[] = [{ update: (dt, t) => { this.now = t; for (const f of tickers) f(dt, t); } }];
    const vL = Math.max(this.xl(ZP), DX - VX), vR = Math.min(this.xr(ZP), DX + VX);
    // the room as conservative axis-aligned slices (the side walls may be skewed)
    const slices: Rect[] = [];
    const N = this.d.left || this.d.right ? 6 : 1;
    for (let i = 0; i < N; i++) {
      const z1 = ZP + ((ZB - ZP) * i) / N, z0 = ZP + ((ZB - ZP) * (i + 1)) / N;
      slices.push({ x0: Math.max(this.xl(z0), this.xl(z1)), x1: Math.min(this.xr(z0), this.xr(z1)), z0, z1 });
    }
    void XW;
    return {
      group: this.group,
      room: {
        floor: FL,
        ceiling: CY,
        rects: [
          ...slices,
          { x0: vL, x1: vR, z0: ZP - 0.05, z1: ZF },
          { x0: DX - DW - 0.25, x1: DX + DW + 0.25, z0: 0.02, z1: 0.75 },
        ],
        doorRects: [{ x0: DX - DW + 0.02, x1: DX + DW - 0.02, z0: ZF - 0.05, z1: 0.05 }],
        blockers: this.blockers,
        circles: this.circles,
      },
      interactables: this.interactables,
      lights: this.lights,
      animators,
      door: { center: V3(DX, FL, 0.1), leaves: doorLeaves },
      collectibles: this.ducks,
    };
  }
}

/** Fluffy, lumpy sphere (puffballs, pompoms). */
export function fuzzBall(r: number, seed: number, detail = 3): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const v = V3(p.getX(i), p.getY(i), p.getZ(i));
    const h = Math.sin(v.x * 91.3 / r * 0.1 + seed) * Math.sin(v.y * 73.1 / r * 0.1 + seed * 2) * Math.sin(v.z * 57.7 / r * 0.1 + seed * 3);
    v.multiplyScalar(1 + 0.14 * Math.abs(h) + 0.05 * Math.sin(((v.x * 12.9898 + v.y * 78.233 + v.z * 37.719) / r) * 7 + seed)); // position-hashed: duplicated corners move together (no cracks)
    p.setXYZ(i, v.x, v.y, v.z);
  }
  // Icosahedron vertices are not shared, so averaging needs a merge: recompute smooth normals by position.
  const smooth = new Map<string, THREE.Vector3>();
  const key = (i: number) => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
  g.computeVertexNormals();
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const k = key(i); const s = smooth.get(k) ?? V3(0, 0, 0); s.add(V3(n.getX(i), n.getY(i), n.getZ(i))); smooth.set(k, s); }
  for (let i = 0; i < p.count; i++) { const s = smooth.get(key(i))!.clone().normalize(); n.setXYZ(i, s.x, s.y, s.z); }
  return g;
}
