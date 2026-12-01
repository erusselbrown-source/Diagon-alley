import * as THREE from 'three';
import { SeededRandom } from '../core/random';

/**
 * Procedural, tileable campus textures (offline: canvas + seeded noise only).
 * Every texture is authored at `size` px and wraps seamlessly; UVs are sized in
 * metres by the caller (see `worldSize`).
 */

type Paint = (ctx: CanvasRenderingContext2D, s: number, rng: SeededRandom) => void;

/** Periodic value noise on an integer lattice → tileable. */
function makeNoise(rng: SeededRandom, period: number): (x: number, y: number) => number {
  const g = new Float32Array(period * period);
  for (let i = 0; i < g.length; i++) g[i] = rng.next();
  const at = (x: number, y: number) => g[((y % period + period) % period) * period + ((x % period + period) % period)];
  const sm = (t: number) => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const fx = sm(x - xi), fy = sm(y - yi);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

/** Fractal noise in [0,1], tileable over the unit square (u,v in [0,1)). */
function fbm(rng: SeededRandom, base: number, octaves: number): (u: number, v: number) => number {
  const layers = Array.from({ length: octaves }, (_, i) => makeNoise(rng.fork(i), base << i));
  return (u, v) => {
    let sum = 0, amp = 0.5, norm = 0;
    for (let i = 0; i < octaves; i++) {
      const p = base << i;
      sum += layers[i](u * p, v * p) * amp;
      norm += amp;
      amp *= 0.5;
    }
    return sum / norm;
  };
}

/** Speckle/grain pass over a filled canvas: modulates every pixel by tileable fbm + white noise. */
function grain(ctx: CanvasRenderingContext2D, s: number, rng: SeededRandom, base: number, amount: number, speck: number): void {
  const img = ctx.getImageData(0, 0, s, s);
  const n = fbm(rng.fork('g'), base, 4);
  const d = img.data;
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const i = (y * s + x) * 4;
      const k = 1 + (n(x / s, y / s) - 0.5) * amount + (rng.next() - 0.5) * speck;
      d[i] = Math.min(255, d[i] * k);
      d[i + 1] = Math.min(255, d[i + 1] * k);
      d[i + 2] = Math.min(255, d[i + 2] * k);
    }
  }
  ctx.putImageData(img, 0, 0);
}

const cache = new Map<string, THREE.CanvasTexture>();

function make(id: string, size: number, paint: Paint, srgb = true): THREE.CanvasTexture {
  const hit = cache.get(id);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  paint(ctx, size, new SeededRandom(`csuf-tex:${id}`));
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  cache.set(id, t);
  return t;
}

/** Tileable 2D canvas paint helper: draws `fn` at the 9 wrapped offsets so shapes cross edges seamlessly. */
function wrapDraw(s: number, fn: (ox: number, oy: number) => void): void {
  for (const ox of [-s, 0, s]) for (const oy of [-s, 0, s]) fn(ox, oy);
}

// ─── Recipes ────────────────────────────────────────────────────────────────

/** Board-formed / precast concrete (CSUF's 1960s–70s brutalist halls). worldSize 4 m. */
export const concreteTex = (tint = '#c9c3b6') => make(`concrete${tint}`, 512, (ctx, s, rng) => {
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, s, s);
  // form-tie holes and faint board lines
  ctx.strokeStyle = 'rgba(0,0,0,0.06)';
  ctx.lineWidth = 2;
  for (let y = 0; y < s; y += s / 16) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(s, y); ctx.stroke(); }
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let y = s / 8; y < s; y += s / 4) for (let x = s / 8; x < s; x += s / 4) { ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 7); ctx.fill(); }
  grain(ctx, s, rng, 4, 0.22, 0.12);
});

/** Smooth stucco / painted plaster. worldSize 4 m. */
export const stuccoTex = (tint = '#e2d8c4') => make(`stucco${tint}`, 256, (ctx, s, rng) => {
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, s, s);
  grain(ctx, s, rng, 4, 0.1, 0.09);
});

/** Running-bond brick. worldSize 2 m (≈ 9 courses × 0.2 m … approx). */
export const brickTex = (tint = '#9a5a44') => make(`brick${tint}`, 512, (ctx, s, rng) => {
  ctx.fillStyle = '#b8ab98';
  ctx.fillRect(0, 0, s, s);
  const rows = 26, cols = 8, bh = s / rows, bw = s / cols;
  const base = new THREE.Color(tint);
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * bw / 2;
    for (let c = -1; c < cols; c++) {
      const col = base.clone().offsetHSL(rng.range(-0.015, 0.015), rng.range(-0.05, 0.05), rng.range(-0.06, 0.05));
      ctx.fillStyle = `#${col.getHexString()}`;
      ctx.fillRect(c * bw + off + 1.5, r * bh + 1.5, bw - 3, bh - 3);
    }
  }
  grain(ctx, s, rng, 8, 0.16, 0.14);
});

/** Asphalt with patching. worldSize 6 m. */
export const asphaltTex = () => make('asphalt', 512, (ctx, s, rng) => {
  ctx.fillStyle = '#4a4a4c';
  ctx.fillRect(0, 0, s, s);
  const n = fbm(rng.fork('p'), 3, 3);
  const img = ctx.getImageData(0, 0, s, s);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const i = (y * s + x) * 4;
    const v = n(x / s, y / s);
    const k = v > 0.62 ? 0.82 : 1; // darker patches
    const r = rng.next();
    const sp = r > 0.985 ? 1.6 : r < 0.01 ? 0.6 : 1; // aggregate
    for (let ch = 0; ch < 3; ch++) img.data[i + ch] = Math.min(255, img.data[i + ch] * k * sp);
  }
  ctx.putImageData(img, 0, 0);
  grain(ctx, s, rng, 8, 0.12, 0.1);
});

/** Broom-finished concrete walkway with expansion joints every 1.5 m. worldSize 3 m. */
export const walkwayTex = () => make('walkway', 512, (ctx, s, rng) => {
  ctx.fillStyle = '#cfc9bd';
  ctx.fillRect(0, 0, s, s);
  grain(ctx, s, rng, 4, 0.14, 0.1);
  ctx.strokeStyle = 'rgba(60,55,50,0.45)';
  ctx.lineWidth = 2;
  for (const p of [0, s / 2]) {
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(s, p); ctx.stroke();
  }
});

/** Red-brick paver plazas (the Quad, TSU / Becker plaza). worldSize 2 m. */
export const paverTex = () => make('paver', 512, (ctx, s, rng) => {
  ctx.fillStyle = '#8f7d6a';
  ctx.fillRect(0, 0, s, s);
  const n = 10, w = s / n;
  // herringbone-ish basketweave: alternate 2-brick blocks
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const c = new THREE.Color('#a4624a').offsetHSL(rng.range(-0.02, 0.02), rng.range(-0.08, 0.04), rng.range(-0.08, 0.06));
    ctx.fillStyle = `#${c.getHexString()}`;
    if ((i + j) % 2 === 0) {
      ctx.fillRect(i * w + 1, j * w + 1, w - 2, w / 2 - 2);
      ctx.fillRect(i * w + 1, j * w + w / 2 + 1, w - 2, w / 2 - 2);
    } else {
      ctx.fillRect(i * w + 1, j * w + 1, w / 2 - 2, w - 2);
      ctx.fillRect(i * w + w / 2 + 1, j * w + 1, w / 2 - 2, w - 2);
    }
  }
  grain(ctx, s, rng, 8, 0.12, 0.12);
});

/** Turf grass. worldSize 8 m. */
export const grassTex = () => make('grass', 512, (ctx, s, rng) => {
  const n = fbm(rng.fork('n'), 4, 4);
  const img = ctx.createImageData(s, s);
  const a = new THREE.Color('#4f7a2e'), b = new THREE.Color('#7a9a3d'), c = new THREE.Color();
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const v = n(x / s, y / s);
    c.copy(a).lerp(b, THREE.MathUtils.clamp((v - 0.3) * 1.8, 0, 1));
    const k = 0.85 + rng.next() * 0.3;
    const i = (y * s + x) * 4;
    img.data[i] = c.r * 255 * k; img.data[i + 1] = c.g * 255 * k; img.data[i + 2] = c.b * 255 * k; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
});

/** Athletic turf with mowing stripes. worldSize 20 m (stripe every 5 m). */
export const turfTex = () => make('turf', 256, (ctx, s, rng) => {
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? '#3f8a35' : '#4a9a3e';
    ctx.fillRect(0, (i * s) / 4, s, s / 4);
  }
  grain(ctx, s, rng, 8, 0.12, 0.12);
});

/** Running track rubber. worldSize 4 m. */
export const trackTex = () => make('track', 256, (ctx, s, rng) => {
  ctx.fillStyle = '#a8483a';
  ctx.fillRect(0, 0, s, s);
  grain(ctx, s, rng, 8, 0.1, 0.2);
});

/** Baseball infield clay. worldSize 4 m. */
export const clayTex = () => make('clay', 256, (ctx, s, rng) => {
  ctx.fillStyle = '#b07a52';
  ctx.fillRect(0, 0, s, s);
  grain(ctx, s, rng, 8, 0.15, 0.2);
});

/** Gravel/membrane flat roof. worldSize 6 m. */
export const roofTex = () => make('roof', 256, (ctx, s, rng) => {
  ctx.fillStyle = '#9a968d';
  ctx.fillRect(0, 0, s, s);
  grain(ctx, s, rng, 4, 0.2, 0.35);
});

/** Mulch / planter soil under trees. worldSize 3 m. */
export const mulchTex = () => make('mulch', 256, (ctx, s, rng) => {
  ctx.fillStyle = '#5d4632';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = rng.chance(0.5) ? 'rgba(120,90,60,0.6)' : 'rgba(40,28,18,0.6)';
    const x = rng.next() * s, y = rng.next() * s, w = rng.range(2, 7), h = rng.range(1, 2.5);
    wrapDraw(s, (ox, oy) => ctx.fillRect(x + ox, y + oy, w, h));
  }
});

/** Water (pond / fountain): base colour, the material adds gloss. worldSize 8 m. */
export const waterTex = () => make('water', 256, (ctx, s, rng) => {
  ctx.fillStyle = '#3b5f6a';
  ctx.fillRect(0, 0, s, s);
  grain(ctx, s, rng, 4, 0.25, 0.04);
});

/**
 * Window-glazing pattern used on curtain-wall faces (Mihaylo, TSU, Student Rec):
 * mullion grid with reflective panes. One tile = 1.5 m × 4 m (one storey).
 */
export const curtainWallTex = () => make('curtain', 256, (ctx, s, rng) => {
  ctx.fillStyle = '#d7dadc';
  ctx.fillRect(0, 0, s, s);
  const pad = 6;
  const g = ctx.createLinearGradient(0, 0, 0, s);
  g.addColorStop(0, '#5b7488'); g.addColorStop(0.55, '#3d5466'); g.addColorStop(1, '#2c3c49');
  ctx.fillStyle = g;
  ctx.fillRect(pad, pad, s - pad * 2, s * 0.72 - pad);
  ctx.fillStyle = '#4a5a64'; // spandrel
  ctx.fillRect(pad, s * 0.76, s - pad * 2, s * 0.24 - pad);
  grain(ctx, s, rng, 4, 0.08, 0.05);
});

export function tiled(tex: THREE.Texture, repeatX = 1, repeatY = 1): THREE.Texture {
  const t = tex.clone();
  t.repeat.set(repeatX, repeatY);
  t.needsUpdate = true;
  return t;
}

// ─── normal maps ────────────────────────────────────────────────────────────

const normals = new Map<THREE.Texture, THREE.CanvasTexture>();

/**
 * Tangent-space normal map derived from a texture's luminance (Sobel, wrapped so it
 * stays tileable). Dark joints/mortar become grooves; `strength` < 0 inverts.
 */
export function normalFor(tex: THREE.Texture, strength = 2): THREE.CanvasTexture {
  const hit = normals.get(tex);
  if (hit) return hit;
  const src = tex.image as HTMLCanvasElement;
  const s = src.width;
  const sctx = src.getContext('2d', { willReadFrequently: true })!;
  const d = sctx.getImageData(0, 0, s, s).data;
  const h = new Float32Array(s * s);
  for (let i = 0; i < s * s; i++) h[i] = (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114) / 255;
  const at = (x: number, y: number) => h[((y + s) % s) * s + ((x + s) % s)];
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(s, s);
  const k = strength * (s / 256);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
    const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
    let nx = -dx * k, ny = dy * k, nz = 1;
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * s + x) * 4;
    img.data[i] = (nx * 0.5 + 0.5) * 255; img.data[i + 1] = (ny * 0.5 + 0.5) * 255; img.data[i + 2] = (nz * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = 8;
  normals.set(tex, t);
  return t;
}

// ─── foliage & glow sprites (alpha, not tiled) ──────────────────────────────

function sprite(id: string, size: number, paint: Paint): THREE.CanvasTexture {
  const t = make(id, size, paint);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.generateMipmaps = true;
  return t;
}

/** A clump of leaves on transparent ground, near-white so instance colour tints it. */
export const leafClusterTex = () => sprite('leaves', 256, (ctx, s, rng) => {
  ctx.clearRect(0, 0, s, s);
  for (let i = 0; i < 260; i++) {
    const a = rng.range(0, Math.PI * 2), r = Math.sqrt(rng.next()) * s * 0.42;
    const x = s / 2 + Math.cos(a) * r, y = s / 2 + Math.sin(a) * r;
    const l = rng.range(150, 245);
    ctx.fillStyle = `rgb(${l * 0.92 | 0},${l | 0},${l * 0.85 | 0})`;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rng.range(0, Math.PI * 2));
    ctx.beginPath();
    ctx.ellipse(0, 0, rng.range(7, 13), rng.range(3.5, 6), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
});

/** Feather palm frond: rib down the middle with drooping leaflets. */
export const frondTex = () => sprite('frond', 256, (ctx, s, rng) => {
  ctx.clearRect(0, 0, s, s);
  ctx.strokeStyle = 'rgb(200,205,170)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(s / 2, 0); ctx.lineTo(s / 2, s); ctx.stroke();
  for (let y = 6; y < s - 4; y += 5) {
    const len = (s * 0.48) * Math.sin((y / s) * Math.PI) * rng.range(0.85, 1.05);
    for (const side of [-1, 1]) {
      const l = rng.range(170, 235);
      ctx.strokeStyle = `rgb(${l * 0.9 | 0},${l | 0},${l * 0.8 | 0})`;
      ctx.lineWidth = rng.range(2, 3.2);
      ctx.beginPath(); ctx.moveTo(s / 2, y); ctx.quadraticCurveTo(s / 2 + side * len * 0.6, y + 4, s / 2 + side * len, y + 14); ctx.stroke();
    }
  }
});

/** Soft radial falloff (light pools under lamps). */
export const glowTex = () => sprite('glow', 128, (ctx, s) => {
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.clearRect(0, 0, s, s);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
});
