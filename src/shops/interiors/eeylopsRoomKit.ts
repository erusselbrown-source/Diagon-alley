/**
 * Small helpers shared by the Eeylops and Quality Quidditch interiors:
 * wall runs (linings set a few cm proud of the brick), metre-tiled planes and
 * procedural, seamlessly tiling canvas textures (planks, limewash, parquet,
 * burlap) — rule 2: nothing is loaded from a URL.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { normalizeForMerge } from '../../architecture/kit';
import { SeededRandom } from '../../core/random';

export const WALL_IN = 0.035;
export const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const C = (hex: number) => new THREE.Color(hex);
export const lathe = (pts: number[][], seg = 20) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);

export interface Run { a: THREE.Vector2; b: THREE.Vector2; len: number; phi: number; m: THREE.Matrix4 }
/** A wall run from a to b with the room on its left (local +Z = into the room). */
export function run(ax: number, az: number, bx: number, bz: number): Run {
  const a = new THREE.Vector2(ax, az), b = new THREE.Vector2(bx, bz);
  const d = b.clone().sub(a), len = d.length();
  d.normalize();
  const phi = Math.atan2(-d.y, d.x);
  const m = new THREE.Matrix4().makeRotationY(phi).setPosition(ax - d.y * WALL_IN, 0, az + d.x * WALL_IN);
  return { a, b, len, phi, m };
}
/** Run-local (u along, y, v into the room) → room coordinates. */
export const at = (r: Run, u: number, y: number, v: number) => V3(u, y, v).applyMatrix4(r.m);

/** Plane with UVs in metres / tile. */
export function tiledPlane(w: number, h: number, tile: number, tileY = tile): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * h / tileY);
  return g;
}

export function duckGeometry(): THREE.BufferGeometry {
  return mergeGeometries([
    normalizeForMerge(new THREE.SphereGeometry(0.06, 16, 12).scale(1.25, 0.85, 1).translate(0, 0.05, 0)),
    normalizeForMerge(new THREE.SphereGeometry(0.038, 14, 10).translate(0.045, 0.115, 0)),
    normalizeForMerge(new THREE.ConeGeometry(0.018, 0.045, 10).rotateZ(-Math.PI / 2).scale(1, 0.6, 1).translate(0.095, 0.108, 0)),
    normalizeForMerge(new THREE.ConeGeometry(0.03, 0.05, 10).rotateZ(Math.PI / 2 + 0.6).translate(-0.075, 0.08, 0)),
  ])!;
}

// ---------------------------------------------------------------------------
// Canvas textures
// ---------------------------------------------------------------------------

export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}

export function toTexture(c: HTMLCanvasElement, repeat = true, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Draw `f` at the 9 wrapped offsets so a tile stays seamless. */
function wrap(S: number, f: (dx: number, dy: number) => void): void {
  for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) f(dx, dy);
}

/**
 * Wide wooden floorboards running along V; one repeat = `n` boards. Butt
 * joints, nail heads, wavy grain (periodic in V so it tiles) and wear.
 */
export function plankTexture(seed: string, o: { n?: number; base?: [number, number, number]; spread?: number } = {}): THREE.CanvasTexture {
  const S = 512, rng = new SeededRandom(seed), n = o.n ?? 4;
  const [c, g] = canvas(S, S);
  const [br, bg, bb] = o.base ?? [122, 78, 44];
  const pw = S / n;
  for (let i = 0; i < n; i++) {
    const k = rng.range(0.78, 1.18) * (o.spread ?? 1);
    const x0 = i * pw;
    g.fillStyle = `rgb(${Math.round(br * k)},${Math.round(bg * k)},${Math.round(bb * k)})`;
    g.fillRect(x0, 0, pw, S);
    // grain: wavy lines, sine periods are integers over S so V tiles
    for (let l = 0; l < 26; l++) {
      const gx = x0 + rng.range(2, pw - 2), amp = rng.range(1, 5), per = rng.int(1, 3), ph = rng.range(0, 6.28);
      g.strokeStyle = rng.chance(0.5) ? `rgba(40,20,8,${rng.range(0.08, 0.22)})` : `rgba(255,220,170,${rng.range(0.04, 0.1)})`;
      g.lineWidth = rng.range(0.6, 2.2);
      g.beginPath();
      for (let y = 0; y <= S; y += 8) {
        const x = Math.min(x0 + pw - 1, Math.max(x0 + 1, gx + amp * Math.sin((y / S) * Math.PI * 2 * per + ph)));
        if (y === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
    // knots
    for (let kk = 0; kk < rng.int(0, 2); kk++) {
      const kx = x0 + rng.range(10, pw - 10), ky = rng.range(0, S), r = rng.range(4, 9);
      wrap(S, (dx, dy) => {
        const gr = g.createRadialGradient(kx + dx, ky + dy, 0, kx + dx, ky + dy, r * 2.2);
        gr.addColorStop(0, 'rgba(40,18,6,0.85)'); gr.addColorStop(0.45, 'rgba(70,36,14,0.45)'); gr.addColorStop(1, 'rgba(70,36,14,0)');
        g.fillStyle = gr; g.beginPath(); g.ellipse(kx + dx, ky + dy, r * 1.4, r * 2.4, 0, 0, Math.PI * 2); g.fill();
      });
    }
    // butt joint + nails
    const jy = rng.range(0, S);
    g.fillStyle = 'rgba(25,12,4,0.8)'; g.fillRect(x0, jy, pw, 2.5);
    g.fillStyle = 'rgba(30,26,22,0.9)';
    for (const ny of [jy - 7, jy + 9, (jy + S / 2) % S]) for (const nx of [x0 + 9, x0 + pw - 9]) { g.beginPath(); g.arc(nx, ny, 2.2, 0, Math.PI * 2); g.fill(); }
    // gap to the next board
    g.fillStyle = 'rgba(20,10,4,0.85)'; g.fillRect(x0 + pw - 2, 0, 2.5, S);
  }
  // scuffs & grime
  for (let i = 0; i < 220; i++) {
    const x = rng.range(0, S), y = rng.range(0, S), r = rng.range(2, 14);
    g.fillStyle = rng.chance(0.7) ? `rgba(30,16,6,${rng.range(0.02, 0.07)})` : `rgba(255,230,190,${rng.range(0.02, 0.05)})`;
    wrap(S, (dx, dy) => { g.beginPath(); g.ellipse(x + dx, y + dy, r, r * rng.range(0.4, 1), 0, 0, Math.PI * 2); g.fill(); });
  }
  return toTexture(c);
}

/** Warm limewash plaster with soft blotches and hairline cracks. */
export function plasterTexture(seed: string, base = '#ecd5a8'): THREE.CanvasTexture {
  const S = 512, rng = new SeededRandom(seed);
  const [c, g] = canvas(S, S);
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 70; i++) {
    const x = rng.range(0, S), y = rng.range(0, S), r = rng.range(30, 110);
    const light = rng.chance(0.55);
    wrap(S, (dx, dy) => {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      gr.addColorStop(0, light ? 'rgba(255,246,220,0.22)' : 'rgba(150,100,50,0.12)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
    });
  }
  for (let i = 0; i < 1600; i++) {
    g.fillStyle = `rgba(${rng.chance(0.5) ? '90,60,30' : '255,250,235'},${rng.range(0.04, 0.12)})`;
    g.fillRect(rng.range(0, S), rng.range(0, S), rng.range(1, 2.5), rng.range(1, 2.5));
  }
  g.strokeStyle = 'rgba(110,80,50,0.25)'; g.lineWidth = 0.8;
  for (let i = 0; i < 8; i++) {
    let x = rng.range(40, S - 40), y = rng.range(40, S - 40);
    g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 7; k++) { x += rng.range(-14, 14); y += rng.range(4, 14); g.lineTo(x, y); }
    g.stroke();
  }
  return toTexture(c);
}

/** Polished chevron parquet in honey tones: 8 columns of slanted blocks; tiles both ways. */
export function parquetTexture(seed: string): THREE.CanvasTexture {
  const S = 512, rng = new SeededRandom(seed);
  const [c, g] = canvas(S, S);
  g.fillStyle = '#2a1608'; g.fillRect(0, 0, S, S);
  const cols = 8, cw = S / cols, bh = 32;
  for (let ci = 0; ci < cols; ci++) {
    const x0 = ci * cw, slant = ci % 2 ? cw * 0.75 : -cw * 0.75;
    for (let k = -3; k < S / bh + 3; k++) {
      const y0 = k * bh, tone = rng.range(0.82, 1.16);
      const warm = rng.chance(0.5) ? [206, 134, 66] : [184, 112, 52];
      g.fillStyle = `rgb(${Math.round(warm[0] * tone)},${Math.round(warm[1] * tone)},${Math.round(warm[2] * tone)})`;
      g.save();
      g.beginPath(); g.rect(x0, 0, cw, S); g.clip();
      g.beginPath();
      g.moveTo(x0, y0 + 1); g.lineTo(x0 + cw, y0 + slant + 1); g.lineTo(x0 + cw, y0 + slant + bh - 1); g.lineTo(x0, y0 + bh - 1); g.closePath();
      g.fill();
      // grain along the block
      for (let l = 0; l < 5; l++) {
        const off = rng.range(3, bh - 3);
        g.strokeStyle = `rgba(${rng.chance(0.5) ? '70,36,12' : '255,214,150'},${rng.range(0.07, 0.16)})`;
        g.lineWidth = rng.range(0.6, 1.6);
        g.beginPath(); g.moveTo(x0, y0 + off); g.lineTo(x0 + cw, y0 + slant + off + rng.range(-2, 2)); g.stroke();
      }
      g.restore();
    }
  }
  // the blocks wrap vertically (S is a multiple of bh); add a sheen of wax & wear
  for (let i = 0; i < 160; i++) {
    const x = rng.range(0, S), y = rng.range(0, S), r = rng.range(6, 30);
    wrap(S, (dx, dy) => { g.fillStyle = `rgba(${rng.chance(0.6) ? '40,20,6' : '255,236,200'},${rng.range(0.02, 0.05)})`; g.beginPath(); g.arc(x + dx, y + dy, r, 0, Math.PI * 2); g.fill(); });
  }
  return toTexture(c);
}

/** Coarse burlap weave with a stencilled label (sacks). Not tiled. */
export function burlapTexture(label: string, sub: string, ink = '#5a1a10', seed = label): THREE.CanvasTexture {
  const W = 256, H = 256, rng = new SeededRandom(seed);
  const [c, g] = canvas(W, H);
  g.fillStyle = '#b8925a'; g.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 3) { g.fillStyle = `rgba(90,60,25,${rng.range(0.15, 0.3)})`; g.fillRect(0, y, W, 1); }
  for (let x = 0; x < W; x += 3) { g.fillStyle = `rgba(255,230,180,${rng.range(0.06, 0.16)})`; g.fillRect(x, 0, 1, H); }
  g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.globalAlpha = 0.82;
  g.font = `900 ${Math.min(48, 380 / label.length)}px Georgia, 'Times New Roman', serif`;
  g.fillText(label.toUpperCase(), W / 2, H * 0.46);
  g.font = `italic 22px Georgia, serif`;
  g.fillText(sub, W / 2, H * 0.62);
  g.strokeStyle = ink; g.lineWidth = 3; g.strokeRect(24, H * 0.3, W - 48, H * 0.42);
  g.globalAlpha = 1;
  const t = toTexture(c, false);
  return t;
}
