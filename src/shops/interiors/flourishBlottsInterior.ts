/**
 * The walk-in bookshop of Flourish & Blotts.
 *
 * Room (shop-local metres): x ∈ [−3.42, 3.42], z ∈ [−8.0, −2.25], floor 0.16,
 * ceiling 7.1 — two storeys tall, entered through a panelled vestibule from
 * the double doors. A U-shaped mezzanine gallery (deck at 3.5 m, not
 * walkable) runs round three walls behind a wrought-iron balustrade on
 * cast-iron columns, reached by a spiral staircase.
 *
 * Shell: polished plank floor with a jewel-toned runner, beamed cream ceiling.
 * Every wall is a towering dark-wood bookcase reaching the ceiling — the upper
 * side cases lean inward — packed with thousands of instanced books (varied
 * spines, heights, leaners and flat stacks), plus precarious towers on the
 * floor and a flock of open books circling under the chandelier.
 *
 * Things to do / find (all cast at with the wand):
 *  1  The tidy shelf by the armchair — its books fly out and reshelve themselves
 *  2  The monster-book cage — rattles; one escapes, scampers, is hauled back
 *  3  The brass till — rings up a sale
 *  4  Rolling ladders (floor and gallery) — trundle along their rails
 *  5  The lectern tome — opens, pages glow and turn
 *  6  The chained "Restricted" case — chains rattle, something growls back
 *  7  The signing-table quill — signs a flourishing autograph
 *  ★  Three Golden Ducks that wandered in from the joke shop
 *
 * All titles, author and texts are original; all textures painted on canvas.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeometryBucket, PROFILES, extrudeProfile, letteringMaterial, mergeStatic, normalizeForMerge, type Animator, type Kit } from '../../architecture/kit';
import type { SeededRandom } from '../../core/random';
import { signTexture, type Interactable, type LocalLight, type Rect, type ShopInterior } from '../interior';

// ---- Room frame ---------------------------------------------------------------
const FL = 0.16, CY = 7.1, XW = 3.42, ZB = -8.0, ZP = -2.25, ZF = -0.3, VX = 0.86, VC = 3.0;
/** Gallery deck top, thickness and underside; side edge |x| and back edge z. */
const GY = 3.5, GT = 0.22, GB = GY - GT, GE = 2.3, GZ = -6.9;
/** Bookcase depth. */
const SD = 0.42;
/** Lean of the upper side cases (radians, toward the room). */
const LEAN = 0.045;
/** Spiral stair: centre, radius, steps. */
const SC = new THREE.Vector2(1.3, -6.05), SR = 0.8, NSTEP = 16;
/** Chandelier / lectern / flying-book centre. */
const CC = new THREE.Vector2(-0.25, -4.9);
/** Counter footprint. */
const KX0 = 1.15, KX1 = 1.75, KZ0 = -2.9, KZ1 = -4.7, KH = 1.0;
/** Monster cage footprint. */
const QX0 = -2.92, QX1 = -1.95, QZ0 = -4.0, QZ1 = -5.3;

const C = (hex: number) => new THREE.Color(hex);
const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const lathe = (pts: number[][], seg = 20) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const smooth = (x: number) => { const k = THREE.MathUtils.clamp(x, 0, 1); return k * k * (3 - 2 * k); };

/** Jewel-toned bindings: warm, saturated, cheerful. */
const BIND = [
  0xb3122e, 0x8e0f24, 0xc8302a, 0x0f7a4a, 0x1d6a3a, 0x1d3f9a, 0x2a55b8, 0x6a2a8e, 0x5a1f4a, 0xc8891e,
  0xd4a52a, 0xa8743c, 0x7a3e1c, 0x157a7a, 0xd2601e, 0x9a1a5a, 0x2a7ab8, 0x3a8a2a,
].map(C);
const BIND_RARE = [0x2a1a14, 0xe8d8b0, 0xf0c8a0].map(C);
const BIND_DARK = [0x2a0a10, 0x1a1420, 0x3a0a0a, 0x10241a, 0x2a1a30, 0x3a2a10].map(C);

interface Run { len: number; phi: number; m: THREE.Matrix4 }
/** A wall run from a to b; local u along the run, y up, v into the room. */
function run(ax: number, az: number, bx: number, bz: number): Run {
  const d = new THREE.Vector2(bx - ax, bz - az);
  const len = d.length();
  d.normalize();
  const phi = Math.atan2(-d.y, d.x);
  return { len, phi, m: new THREE.Matrix4().makeRotationY(phi).setPosition(ax, 0, az) };
}

function tiledPlane(w: number, h: number, tile: number): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * h / tile);
  return g;
}

/** Simple matrix-based instancing (interior-owned, hides with the interior). */
class Batch {
  private readonly kinds = new Map<string, { geo: THREE.BufferGeometry; mat: THREE.Material; m: THREE.Matrix4[]; c: THREE.Color[] }>();
  define(key: string, geo: THREE.BufferGeometry, mat: THREE.Material): void { this.kinds.set(key, { geo, mat, m: [], c: [] }); }
  add(key: string, m: THREE.Matrix4, c: THREE.Color = C(0xffffff)): void { const k = this.kinds.get(key)!; k.m.push(m); k.c.push(c); }
  count(key: string): number { return this.kinds.get(key)?.m.length ?? 0; }
  build(parent: THREE.Object3D): number {
    let n = 0;
    for (const [key, k] of this.kinds) {
      if (!k.m.length) continue;
      const im = new THREE.InstancedMesh(k.geo, k.mat, k.m.length);
      k.m.forEach((m, i) => { im.setMatrixAt(i, m); im.setColorAt(i, k.c[i]); });
      im.name = `fb:${key}`;
      im.computeBoundingSphere();
      im.receiveShadow = true;
      parent.add(im);
      n += k.m.length;
    }
    return n;
  }
}

// ---------------------------------------------------------------------------
// Procedural canvas textures
// ---------------------------------------------------------------------------

function cnv(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}
function tex(c: HTMLCanvasElement, o: { repeat?: boolean; srgb?: boolean } = {}): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (o.srgb ?? true) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/**
 * Book atlas, read as DATA by the book shader: 8 spine designs side by side.
 * Grey = leather (tinted by the instance colour, luminance = g), warm (r ≫ b)
 * = gold tooling, cool (b ≫ r) = page edges. Top 10 % = page edges, next
 * 10 % = cover board, bottom 80 % = spine.
 */
function bookAtlas(rng: SeededRandom): THREE.CanvasTexture {
  const W = 1024, H = 512, CW = 128;
  const [c, g] = cnv(W, H);
  const grey = (l: number) => { const v = Math.round(l * 255); return `rgb(${v},${v},${v})`; };
  const gold = (l = 0.85) => `rgb(250,${Math.round(l * 255)},30)`;
  const sTop = 102; // spine occupies y ∈ [102, 512]
  for (let col = 0; col < 8; col++) {
    const x0 = col * CW;
    // page edges (cool-coded) with fine lines
    g.fillStyle = 'rgb(20,225,235)'; g.fillRect(x0, 0, CW, 51);
    for (let y = 2; y < 51; y += 3) { g.fillStyle = `rgba(20,${150 + rng.int(0, 40)},${160 + rng.int(0, 40)},0.6)`; g.fillRect(x0, y, CW, 1); }
    // cover boards framing the page block (u runs across the book's thickness)
    g.fillStyle = grey(0.62); g.fillRect(x0, 0, 11, 51); g.fillRect(x0 + CW - 11, 0, 11, 51);
    g.fillStyle = grey(0.4); g.fillRect(x0 + 11, 0, 2, 51); g.fillRect(x0 + CW - 13, 0, 2, 51);
    // cover board: leather with a gold fillet
    g.fillStyle = grey(0.74); g.fillRect(x0, 51, CW, 51);
    g.strokeStyle = gold(0.8); g.lineWidth = 2; g.strokeRect(x0 + 8, 58, CW - 16, 37);
    // spine leather + grain
    g.fillStyle = grey(rng.range(0.72, 0.82)); g.fillRect(x0, sTop, CW, H - sTop);
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${rng.chance(0.5) ? '255,255,255' : '0,0,0'},${rng.range(0.02, 0.07)})`; g.fillRect(x0 + rng.range(0, CW), sTop + rng.range(0, H - sTop), rng.range(1, 3), rng.range(1, 4)); }
    const SH = H - sTop;
    const yAt = (f: number) => H - f * SH; // f = 0 bottom … 1 top
    const band = (f: number, thick = 10) => {
      g.fillStyle = grey(0.45); g.fillRect(x0, yAt(f) - thick / 2 - 2, CW, thick + 4);
      g.fillStyle = grey(0.9); g.fillRect(x0, yAt(f) - thick / 2, CW, thick * 0.4);
      g.fillStyle = gold(0.86); g.fillRect(x0, yAt(f) - thick / 2 - 5, CW, 2); g.fillRect(x0, yAt(f) + thick / 2 + 3, CW, 2);
    };
    const squiggle = (cx: number, cy: number, w: number, lines: number, colr: string, vertical = false) => {
      g.strokeStyle = colr; g.lineWidth = 3; g.lineCap = 'round';
      for (let l = 0; l < lines; l++) {
        g.beginPath();
        const n = rng.int(3, 6);
        for (let k = 0; k <= n * 3; k++) {
          const a = k / (n * 3);
          const px = vertical ? cx + (l - (lines - 1) / 2) * 14 + Math.sin(k * 1.9) * 2 : cx - w / 2 + a * w;
          const py = vertical ? cy - w / 2 + a * w : cy + (l - (lines - 1) / 2) * 13 + Math.sin(k * 2.3 + l) * 2.2;
          if (k % 3 === 0 && rng.chance(0.25)) { g.moveTo(px, py); continue; }
          if (k === 0) g.moveTo(px, py); else g.lineTo(px, py);
        }
        g.stroke();
      }
    };
    switch (col) {
      case 0: band(0.12); band(0.36); band(0.6); band(0.84);
        g.fillStyle = grey(0.28); g.fillRect(x0 + 14, yAt(0.8) + 6, CW - 28, yAt(0.64) - yAt(0.8) - 12);
        squiggle(x0 + CW / 2, (yAt(0.8) + yAt(0.64)) / 2, CW - 44, 2, gold()); break;
      case 1: g.fillStyle = gold(0.82); g.fillRect(x0, yAt(0.97), CW, 16); g.fillRect(x0, yAt(0.06), CW, 16);
        g.beginPath(); g.moveTo(x0 + CW / 2, yAt(0.62)); g.lineTo(x0 + CW - 24, yAt(0.5)); g.lineTo(x0 + CW / 2, yAt(0.38)); g.lineTo(x0 + 24, yAt(0.5)); g.closePath(); g.fill();
        g.fillStyle = grey(0.78); g.beginPath(); g.arc(x0 + CW / 2, yAt(0.5), 12, 0, Math.PI * 2); g.fill(); break;
      case 2: g.fillStyle = grey(0.97); g.fillRect(x0 + 16, yAt(0.86), CW - 32, yAt(0.62) - yAt(0.86));
        g.strokeStyle = grey(0.3); g.lineWidth = 2; g.strokeRect(x0 + 20, yAt(0.86) + 4, CW - 40, yAt(0.62) - yAt(0.86) - 8);
        squiggle(x0 + CW / 2, (yAt(0.86) + yAt(0.62)) / 2, CW - 54, 2, grey(0.25)); band(0.1, 8); break;
      case 3: for (const f of [0.93, 0.9, 0.1, 0.07]) { g.fillStyle = gold(0.84); g.fillRect(x0, yAt(f), CW, 3); }
        squiggle(x0 + CW / 2, yAt(0.5), SH * 0.55, 1, gold(), true); break;
      case 4: band(0.2); band(0.8);
        squiggle(x0 + CW / 2, yAt(0.5), SH * 0.38, 2, gold(0.8), true); break;
      case 5: g.strokeStyle = gold(0.84); g.lineWidth = 3; g.strokeRect(x0 + 10, yAt(0.95), CW - 20, SH * 0.9); g.strokeRect(x0 + 18, yAt(0.92), CW - 36, SH * 0.84);
        g.fillStyle = gold(0.84); for (const f of [0.75, 0.25]) { g.beginPath(); g.arc(x0 + CW / 2, yAt(f), 9, 0, Math.PI * 2); g.fill(); } break;
      case 6: g.fillStyle = grey(0.32); g.fillRect(x0, yAt(0.94), CW, SH * 0.12); g.fillRect(x0, yAt(0.18), CW, SH * 0.12);
        g.fillStyle = gold(0.86); g.fillRect(x0, yAt(0.94) - 3, CW, 3); g.fillRect(x0, yAt(0.82), CW, 3); g.fillRect(x0, yAt(0.18) - 3, CW, 3); g.fillRect(x0, yAt(0.06), CW, 3);
        squiggle(x0 + CW / 2, yAt(0.6), CW - 40, 3, gold(0.8)); break;
      default: band(0.08, 6); band(0.92, 6);
        g.fillStyle = grey(0.95); g.beginPath(); g.ellipse(x0 + CW / 2, yAt(0.7), CW / 2 - 16, 40, 0, 0, Math.PI * 2); g.fill();
        squiggle(x0 + CW / 2, yAt(0.7), CW - 60, 2, grey(0.3)); break;
    }
  }
  const t = tex(c, { srgb: false });
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** Instanced leather-book material: atlas variant per instance, gold tooling, cream page edges. */
function bookMaterial(atlas: THREE.Texture, glow = 0.15): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.62, metalness: 0 });
  m.name = 'fb-books';
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      #ifdef USE_INSTANCING
        vMapUv.x += floor(fract(sin(float(gl_InstanceID) * 12.9898 + 4.1) * 43758.5453) * 8.0) / 8.0;
      #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', `vec4 bk = texture2D(map, vMapUv);
        float bkGold = clamp((bk.r - bk.b) * 3.0, 0.0, 1.0);
        float bkPage = clamp((bk.b - bk.r) * 3.0, 0.0, 1.0);
        float bkL = bk.g;`)
      .replace('#include <color_fragment>', `vec3 bkBase = diffuseColor.rgb;
        #ifdef USE_COLOR
          bkBase *= vColor.rgb;
        #endif
        diffuseColor.rgb = mix(mix(bkBase * bkL, vec3(0.95, 0.62, 0.16) * bkL, bkGold), vec3(0.86, 0.74, 0.54) * bkL, bkPage);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.32, bkGold);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        metalnessFactor = mix(metalnessFactor, 0.55, bkGold);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * ${glow.toFixed(3)} + vec3(0.95, 0.62, 0.16) * bkGold * 0.12;`);
  };
  m.customProgramCacheKey = () => `fb-books-${glow}`;
  return m;
}

/** Unit book: x = thickness, y = height, z = depth; spine faces +z. UVs index the atlas (column 0). */
function bookGeometry(): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(1, 1, 1);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const u0 = 0.006, du = 1 / 8 - 0.012;
  // face order: +x, −x, +y, −y, +z, −z (4 verts each)
  const region = [[0.81, 0.08], [0.81, 0.08], [0.905, 0.085], [0.905, 0.085], [0.004, 0.792], [0.905, 0.085]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k;
    uv.setXY(i, u0 + uv.getX(i) * du, region[f][0] + uv.getY(i) * region[f][1]);
  }
  return g;
}

/** Polished plank floor: one repeat = 2 × 2 m, ten planks wide. */
function plankTexture(rng: SeededRandom): THREE.CanvasTexture {
  const S = 512, N = 10, pw = S / N;
  const [c, g] = cnv(S, S);
  for (let i = 0; i < N; i++) {
    const x = i * pw;
    const joints = [rng.range(0, S), rng.range(0, S)];
    const segs = [...joints, ...joints.map((j) => j + S)].sort((a, b) => a - b);
    for (let s = 0; s < 3; s++) {
      const y0 = segs[s] - (s === 0 ? S : 0), y1 = segs[s + 1] - (s === 0 ? S : 0);
      const tone = rng.range(-14, 14);
      const col = `rgb(${120 + tone},${66 + tone * 0.6},${36 + tone * 0.3})`;
      for (const dy of [0, S, -S]) { g.fillStyle = col; g.fillRect(x, y0 + dy, pw, y1 - y0); }
    }
    // grain streaks
    for (let k = 0; k < 26; k++) {
      const gx = x + rng.range(2, pw - 2);
      g.strokeStyle = `rgba(${rng.chance(0.5) ? '60,28,12' : '170,110,60'},${rng.range(0.08, 0.22)})`;
      g.lineWidth = rng.range(0.6, 1.8);
      g.beginPath();
      for (let y = 0; y <= S; y += 16) { const xx = gx + Math.sin(y * 0.02 + k) * 1.5; if (y === 0) g.moveTo(xx, y); else g.lineTo(xx, y); }
      g.stroke();
    }
    for (const j of joints) { g.fillStyle = 'rgba(30,12,6,0.85)'; g.fillRect(x, j, pw, 2); g.fillRect(x, j - S, pw, 2); }
    g.fillStyle = 'rgba(28,12,6,0.9)'; g.fillRect(x, 0, 1.6, S);
  }
  // knots and polish sheen blotches
  for (let i = 0; i < 18; i++) {
    const x = rng.range(0, S), y = rng.range(0, S), r = rng.range(2, 5);
    g.fillStyle = 'rgba(50,22,10,0.5)';
    for (const [dx, dy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) { g.beginPath(); g.ellipse(x + dx, y + dy, r, r * 2.2, 0, 0, Math.PI * 2); g.fill(); }
  }
  return tex(c, { repeat: true });
}

/** Jewel-toned runner rug (one piece, not tiled). */
function runnerTexture(): THREE.CanvasTexture {
  const W = 256, H = 1024;
  const [c, g] = cnv(W, H);
  g.fillStyle = '#9a1028'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#1a2a6a'; g.fillRect(0, 0, W, 30); g.fillRect(0, H - 30, W, 30); g.fillRect(0, 0, 28, H); g.fillRect(W - 28, 0, 28, H);
  g.fillStyle = '#e8b040';
  for (let y = 40; y < H - 40; y += 22) { g.beginPath(); g.arc(14, y, 4, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(W - 14, y, 4, 0, Math.PI * 2); g.fill(); }
  g.strokeStyle = '#e8b040'; g.lineWidth = 4; g.strokeRect(36, 38, W - 72, H - 76);
  g.strokeStyle = '#2a8a6a'; g.lineWidth = 3; g.strokeRect(44, 46, W - 88, H - 92);
  // medallions
  for (let k = 0; k < 4; k++) {
    const cy = 150 + k * 240;
    g.fillStyle = '#1a2a6a'; g.beginPath(); g.moveTo(W / 2, cy - 90); g.lineTo(W - 64, cy); g.lineTo(W / 2, cy + 90); g.lineTo(64, cy); g.closePath(); g.fill();
    g.fillStyle = '#e8b040'; g.beginPath(); g.moveTo(W / 2, cy - 62); g.lineTo(W - 88, cy); g.lineTo(W / 2, cy + 62); g.lineTo(88, cy); g.closePath(); g.fill();
    g.fillStyle = '#c8304a'; g.beginPath(); g.arc(W / 2, cy, 30, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f6e0a0';
    for (let p = 0; p < 8; p++) { const a = p * Math.PI / 4; g.beginPath(); g.ellipse(W / 2 + Math.cos(a) * 18, cy + Math.sin(a) * 18, 7, 3, a, 0, Math.PI * 2); g.fill(); }
  }
  // fine weave
  for (let y = 0; y < H; y += 3) { g.fillStyle = `rgba(0,0,0,${0.04 + 0.03 * Math.sin(y)})`; g.fillRect(0, y, W, 1); }
  return tex(c);
}

/** The cover of the (original) book on signing today. */
function coverTexture(): THREE.CanvasTexture {
  const W = 256, H = 352;
  const [c, g] = cnv(W, H);
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#6a2aa8'); bg.addColorStop(1, '#3a1470');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,214,120,0.22)';
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; g.beginPath(); g.moveTo(W / 2, 180); g.arc(W / 2, 180, 260, a, a + Math.PI / 30); g.fill(); }
  g.strokeStyle = '#f2c24a'; g.lineWidth = 6; g.strokeRect(10, 10, W - 20, H - 20); g.lineWidth = 2; g.strokeRect(20, 20, W - 40, H - 40);
  // a beaming sun with a quill for a nose (original emblem)
  g.fillStyle = '#ffd24a'; g.beginPath(); g.arc(W / 2, 190, 46, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#ffd24a'; g.lineWidth = 5;
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.beginPath(); g.moveTo(W / 2 + Math.cos(a) * 56, 190 + Math.sin(a) * 56); g.lineTo(W / 2 + Math.cos(a) * 74, 190 + Math.sin(a) * 74); g.stroke(); }
  g.strokeStyle = '#6a2a10'; g.lineWidth = 4; g.beginPath(); g.arc(W / 2, 196, 24, 0.2, Math.PI - 0.2); g.stroke();
  g.fillStyle = '#6a2a10'; for (const sx of [-1, 1]) { g.beginPath(); g.arc(W / 2 + sx * 16, 178, 5, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = '#fff0c8'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `900 34px Georgia, 'Times New Roman', serif`; g.fillText('CHARMING', W / 2, 62); g.fillText('MYSELF', W / 2, 100);
  g.font = `italic 17px Georgia, serif`; g.fillStyle = '#ffd24a'; g.fillText('a memoir of modest brilliance', W / 2, 128);
  g.font = `700 20px Georgia, serif`; g.fillStyle = '#fff0c8'; g.fillText('AURELIUS', W / 2, 276); g.fillText('PENNYWHISTLE', W / 2, 302);
  return tex(c);
}

/** Cloth banner over the signing table. */
function bannerTexture(): THREE.CanvasTexture {
  const W = 512, H = 576;
  const [c, g] = cnv(W, H);
  g.fillStyle = '#a0142e'; g.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 6) { g.fillStyle = `rgba(0,0,0,${0.03 + 0.03 * Math.sin(x * 0.7)})`; g.fillRect(x, 0, 3, H); }
  g.strokeStyle = '#f2c24a'; g.lineWidth = 10; g.strokeRect(16, 16, W - 32, H - 70);
  g.lineWidth = 3; g.strokeRect(32, 32, W - 64, H - 102);
  // scalloped hem
  g.fillStyle = '#f2c24a';
  for (let x = 0; x < W; x += 32) { g.beginPath(); g.arc(x + 16, H - 40, 16, 0, Math.PI); g.fill(); }
  g.fillStyle = '#fff0c8'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `italic 700 34px Georgia, serif`; g.fillText('Meet the Author!', W / 2, 78);
  g.fillStyle = '#ffd24a'; g.font = `900 50px Georgia, 'Times New Roman', serif`; g.fillText('AURELIUS', W / 2, 150); g.fillText('PENNYWHISTLE', W / 2, 206);
  g.fillStyle = '#fff0c8'; g.font = `italic 26px Georgia, serif`; g.fillText('signs copies of his memoir', W / 2, 262);
  g.font = `900 44px Georgia, serif`; g.fillText('CHARMING MYSELF', W / 2, 318);
  // stars + quill motif
  g.fillStyle = '#ffd24a';
  const star = (x: number, y: number, r: number) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.42 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); };
  star(90, 400, 22); star(W - 90, 400, 22); star(W / 2, 470, 14); star(150, 455, 9); star(W - 150, 455, 9);
  g.strokeStyle = '#fff0c8'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(W / 2 - 70, 440); g.quadraticCurveTo(W / 2, 360, W / 2 + 80, 380); g.stroke();
  g.font = `italic 22px Georgia, serif`; g.fillStyle = '#fff0c8'; g.fillText('Today · eleven till four', W / 2, 410);
  return tex(c);
}

/** Glowing illuminated pages (no real text: gilded glyphs and an orrery). */
function pageTexture(seed: SeededRandom, right: boolean): THREE.CanvasTexture {
  const W = 256, H = 320;
  const [c, g] = cnv(W, H);
  const bg = g.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, 220);
  bg.addColorStop(0, '#fff6d8'); bg.addColorStop(1, '#f0d8a0');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#c88a20'; g.lineWidth = 3; g.strokeRect(14, 14, W - 28, H - 28);
  if (right) {
    g.strokeStyle = '#b06a10'; g.lineWidth = 2;
    for (const r of [30, 52, 74]) { g.beginPath(); g.arc(W / 2, 110, r, 0, Math.PI * 2); g.stroke(); }
    g.fillStyle = '#e8a020'; g.beginPath(); g.arc(W / 2, 110, 14, 0, Math.PI * 2); g.fill();
    for (const [r, a] of [[30, 0.5], [52, 2.4], [74, 4.1]]) { g.fillStyle = '#2a6ab0'; g.beginPath(); g.arc(W / 2 + Math.cos(a) * r, 110 + Math.sin(a) * r, 6, 0, Math.PI * 2); g.fill(); }
  } else {
    g.fillStyle = '#b02030'; g.fillRect(30, 30, 46, 46);
    g.fillStyle = '#ffd24a'; g.beginPath(); g.arc(53, 53, 14, 0, Math.PI * 2); g.fill();
  }
  // glyph lines (invented script)
  g.strokeStyle = '#6a3a10'; g.lineWidth = 1.6;
  const y0 = right ? 200 : 40;
  for (let y = y0; y < H - 26; y += 13) {
    let x = right || y > 86 ? 28 : 86;
    while (x < W - 34) {
      const w = seed.range(8, 22);
      g.beginPath(); g.moveTo(x, y);
      for (let k = 1; k <= 4; k++) g.lineTo(x + (w * k) / 4, y + (k % 2 ? -3 : 2) * seed.range(0.5, 1.2));
      g.stroke();
      x += w + 5;
    }
  }
  return tex(c);
}

/** Shaggy fur for the monster books. */
function furTexture(rng: SeededRandom): THREE.CanvasTexture {
  const S = 256;
  const [c, g] = cnv(S, S);
  g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {
    const x = rng.range(0, S), y = rng.range(0, S), len = rng.range(6, 18), a = rng.range(-0.6, 0.6) + Math.PI / 2;
    const l = rng.range(0.35, 1.0);
    g.strokeStyle = `rgba(${Math.round(255 * l)},${Math.round(255 * l)},${Math.round(255 * l)},0.55)`;
    g.lineWidth = rng.range(0.8, 2);
    for (const [dx, dy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) { g.beginPath(); g.moveTo(x + dx, y + dy); g.lineTo(x + dx + Math.cos(a) * len, y + dy + Math.sin(a) * len); g.stroke(); }
  }
  return tex(c, { repeat: true });
}

function duckGeometry(): THREE.BufferGeometry {
  return mergeGeometries([
    normalizeForMerge(new THREE.SphereGeometry(0.06, 16, 12).scale(1.25, 0.85, 1).translate(0, 0.05, 0)),
    normalizeForMerge(new THREE.SphereGeometry(0.038, 14, 10).translate(0.045, 0.115, 0)),
    normalizeForMerge(new THREE.ConeGeometry(0.018, 0.045, 10).rotateZ(-Math.PI / 2).scale(1, 0.6, 1).translate(0.095, 0.108, 0)),
    normalizeForMerge(new THREE.ConeGeometry(0.03, 0.05, 10).rotateZ(Math.PI / 2 + 0.6).translate(-0.075, 0.08, 0)),
  ])!;
}

// ---------------------------------------------------------------------------

export function buildFlourishBlottsInterior(kit: Kit, rng: SeededRandom, doorLeaves: THREE.Object3D[]): ShopInterior {
  const M = kit.mats;
  const group = new THREE.Group();
  group.name = 'flourish-blotts-interior';
  group.userData.keep = true;
  const staticG = new THREE.Group();
  staticG.name = 'interior-static';
  group.add(staticG);
  const b = new GeometryBucket();
  const batch = new Batch();
  const interactables: Interactable[] = [];
  const lights: LocalLight[] = [];
  const blockers: Rect[] = [];
  const circles: { x: number; z: number; r: number }[] = [];
  const tickers: ((dt: number, t: number) => void)[] = [];
  let now = 0;
  const toWorld = (p: THREE.Vector3) => p.clone().applyMatrix4(group.matrixWorld);
  const dyn = (name: string, parent: THREE.Object3D = group) => { const g = new THREE.Group(); g.name = name; parent.add(g); return g; };
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m;
  };
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  const proxy = (parent: THREE.Object3D, geo: THREE.BufferGeometry, x = 0, y = 0, z = 0) => mesh(geo, proxyMat, parent, x, y, z);
  const bake = (g: THREE.Object3D, keep: THREE.Object3D[] = []) => { for (const k of keep) k.userData.keep = true; mergeStatic(g, `${g.name}-baked`); };

  // ---- Materials --------------------------------------------------------------------
  const dark = M.tinted('oak', 0x8a4a2a, 'fb-mahogany');
  const darkGloss = M.memo('fb-mahogany-gloss', () => { const m = dark.clone(); m.roughness = 0.3; m.name = 'fb-mahogany-gloss'; return m; }) as THREE.MeshStandardMaterial;
  const oak = M.get('oak');
  const brass = M.get('brass'), iron = M.get('iron');
  const burgundy = M.get('paint-oxblood');
  const wallPaint = M.tinted('plaster', 0x9a2a2a, 'fb-wall-red');
  const ceilMat = M.tinted('plaster', 0xfff0d0, 'fb-ceiling');
  const cream = M.memo('fb-paper', () => new THREE.MeshStandardMaterial({ color: 0xf2e6c8, roughness: 0.85 })) as THREE.MeshStandardMaterial;
  const kraft = M.memo('fb-kraft', () => new THREE.MeshStandardMaterial({ color: 0xc08a50, roughness: 0.9, side: THREE.DoubleSide })) as THREE.MeshStandardMaterial;
  const twine = M.memo('fb-twine', () => new THREE.MeshStandardMaterial({ color: 0xe8d0a0, roughness: 0.95 })) as THREE.MeshStandardMaterial;
  const gold = M.memo('fb-gold', () => new THREE.MeshStandardMaterial({ color: 0xffc640, metalness: 1, roughness: 0.22, emissive: 0x6a4200, emissiveIntensity: 0.55 })) as THREE.MeshStandardMaterial;
  const velvetBase = M.get('velvet');
  const velvetRed = M.memo('fb-velvet-red', () => new THREE.MeshPhysicalMaterial({ color: 0xc0203a, roughness: 0.85, normalMap: velvetBase.normalMap, sheen: 1, sheenColor: new THREE.Color(0xff8090), sheenRoughness: 0.5 })) as THREE.MeshStandardMaterial;
  const clothGreen = M.memo('fb-cloth-green', () => new THREE.MeshPhysicalMaterial({ color: 0x14804a, roughness: 0.85, normalMap: velvetBase.normalMap, sheen: 1, sheenColor: new THREE.Color(0x80ffb0), sheenRoughness: 0.5 })) as THREE.MeshStandardMaterial;
  const flame = M.glow(0xffc060, 3.2);
  const lampGlass = M.memo('fb-lamp-glass', () => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffb050, emissiveIntensity: 1.6, roughness: 0.2, side: THREE.DoubleSide })) as THREE.MeshStandardMaterial;
  const white = M.memo('fb-white', () => new THREE.MeshStandardMaterial({ color: 0xf7f1e6, roughness: 0.45 })) as THREE.MeshStandardMaterial;
  const black = M.memo('fb-black', () => new THREE.MeshStandardMaterial({ color: 0x1a1210, roughness: 0.4 })) as THREE.MeshStandardMaterial;

  const atlas = bookAtlas(rng.fork('atlas'));
  const bookMat = bookMaterial(atlas, 0.15);
  const bookGeo = bookGeometry();
  batch.define('book', bookGeo, bookMat);
  batch.define('scroll', mergeGeometries([
    normalizeForMerge(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 12).rotateX(Math.PI / 2)),
    normalizeForMerge(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 6).rotateX(Math.PI / 2)),
    normalizeForMerge(new THREE.TorusGeometry(0.031, 0.006, 5, 14).translate(0, 0, 0.04)),
  ])!, M.memo('fb-scroll', () => new THREE.MeshStandardMaterial({ color: 0xe6cf9e, roughness: 0.8, emissive: 0x30200c, emissiveIntensity: 0.4 })));
  batch.define('baluster', mergeGeometries([
    normalizeForMerge(new THREE.CylinderGeometry(0.011, 0.011, 0.86, 6).translate(0, 0.43, 0)),
    normalizeForMerge(new THREE.TorusGeometry(0.05, 0.008, 5, 14).rotateY(Math.PI / 2).translate(0, 0.5, 0)),
    normalizeForMerge(new THREE.TorusGeometry(0.035, 0.007, 5, 12).rotateY(Math.PI / 2).translate(0, 0.3, 0)),
    normalizeForMerge(new THREE.SphereGeometry(0.022, 8, 6).translate(0, 0.72, 0)),
  ])!, iron);
  batch.define('link', new THREE.TorusGeometry(0.028, 0.008, 5, 10), iron);

  // ---- Shell: floor, ceiling, walls ---------------------------------------------------
  {
    const floorMat = new THREE.MeshStandardMaterial({ map: plankTexture(rng.fork('planks')), roughness: 0.34, metalness: 0, envMapIntensity: 1.2 });
    floorMat.name = 'fb-floor';
    const W = XW * 2, D = ZF - ZB;
    const fg = new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2);
    const uv = fg.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * W / 2, uv.getY(i) * D / 2);
    b.add(floorMat, fg, new THREE.Matrix4().makeTranslation(0, FL, (ZF + ZB) / 2));
    b.box(black, W, 0.1, D, 0.01, { x: 0, y: FL - 0.051, z: (ZF + ZB) / 2 });
    // ceiling (plaster between dark beams)
    b.add(ceilMat, tiledPlane(W, ZP - ZB, 1.5).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, CY, (ZP + ZB) / 2));
    b.box(black, W + 0.1, 0.1, ZP - ZB + 0.1, 0.01, { x: 0, y: CY + 0.05, z: (ZP + ZB) / 2 });
    // red plaster lining every wall (only seen in the odd gap)
    const lining = (r: Run, h0: number, h1: number) => {
      const g = tiledPlane(r.len, h1 - h0, 0.9);
      b.add(wallPaint, g, new THREE.Matrix4().makeTranslation(r.len / 2, (h0 + h1) / 2, 0.002).premultiply(r.m));
    };
    lining(run(-XW, ZP, -XW, ZB), FL, CY);
    lining(run(-XW, ZB, XW, ZB), FL, CY);
    lining(run(XW, ZB, XW, ZP), FL, CY);
  }

  // Front partition (hides the window dioramas) and the panelled vestibule
  {
    const pz = ZP + 0.05;
    b.box(dark, XW - VX, CY - FL, 0.1, 0.01, { x: -(XW + VX) / 2, y: (FL + CY) / 2, z: pz });
    b.box(dark, XW - VX, CY - FL, 0.1, 0.01, { x: (XW + VX) / 2, y: (FL + CY) / 2, z: pz });
    b.box(dark, VX * 2, CY - VC, 0.1, 0.01, { x: 0, y: (VC + CY) / 2, z: pz });
    const vl = ZF - (ZP + 0.1);
    // the vestibule panelling glows faintly warm so it never reads as a black slot when the pool is busy
    const vest = M.memo('fb-vestibule', () => { const m = dark.clone(); m.emissive.set(0x3a1a0a); m.emissiveIntensity = 1; m.name = 'fb-vestibule'; return m; }) as THREE.MeshStandardMaterial;
    const vestGloss = M.memo('fb-vestibule-gloss', () => { const m = vest.clone(); m.roughness = 0.3; m.name = 'fb-vestibule-gloss'; return m; }) as THREE.MeshStandardMaterial;
    for (const sx of [-1, 1]) {
      b.box(vest, 0.08, VC - FL, ZF - ZP, 0.01, { x: sx * (VX + 0.04), y: (FL + VC) / 2, z: (ZF + ZP) / 2 });
      // raised panels on the vestibule walls
      for (let k = 0; k < 2; k++) {
        const zc = ZP + 0.1 + vl * (k + 0.5) / 2;
        b.box(vestGloss, 0.02, 0.9, vl / 2 - 0.16, 0.008, { x: sx * VX - sx * 0.01, y: FL + 0.6, z: zc });
        b.box(vestGloss, 0.02, 1.3, vl / 2 - 0.16, 0.008, { x: sx * VX - sx * 0.01, y: FL + 1.95, z: zc });
      }
      b.box(brass, 0.02, 0.03, vl, 0.004, { x: sx * VX - sx * 0.012, y: FL + 1.15, z: (ZF + ZP + 0.1) / 2 });
    }
    b.box(dark, VX * 2 + 0.16, 0.08, ZF - ZP, 0.01, { x: 0, y: VC + 0.04, z: (ZF + ZP) / 2 });
    b.add(ceilMat, tiledPlane(VX * 2, ZF - ZP, 1.5).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, VC - 0.001, (ZF + ZP) / 2));
    // hood over the opening carrying the name board (between the front cases, under the ledge)
    const hz = ZP - SD - 0.06, hy0 = VC, hy1 = GY - 0.2;
    b.box(dark, VX * 2 - 0.02, hy1 - hy0, ZP - hz, 0.012, { x: 0, y: (hy0 + hy1) / 2, z: (ZP + hz) / 2 });
    b.box(gold, VX * 2 - 0.02, 0.014, 0.012, 0.003, { x: 0, y: hy0 + 0.012, z: hz - 0.006 });
    b.box(dark, VX * 2 - 0.02, 0.02, ZP - hz, 0.004, { x: 0, y: hy0 - 0.01, z: (ZP + hz) / 2 });
    const nb = new THREE.Mesh(new THREE.PlaneGeometry(VX * 2 - 0.1, hy1 - hy0 - 0.05), letteringMaterial({ text: 'Flourish and Blotts', aspect: (VX * 2 - 0.1) / (hy1 - hy0 - 0.05), ground: '#3d0b10', style: 'gold', seed: 'fb-inside', border: true, wear: 0.05 }));
    nb.position.set(0, (hy0 + hy1) / 2 + 0.01, hz - 0.003);
    nb.rotation.y = Math.PI;
    staticG.add(nb);
  }

  // Polished runner from the door to the lectern
  {
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.35).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: runnerTexture(), roughness: 0.95 }));
    rug.position.set(-0.05, FL + 0.004, ZP - 0.05 - 2.35 / 2);
    staticG.add(rug);
  }

  // ---- Bookcases --------------------------------------------------------------------------
  interface Row { M: THREE.Matrix4; u0: number; u1: number; y: number; h: number }
  /**
   * A dark-wood case on run `r` from u0..u1 and y0..y1. Leaning cases tilt
   * toward the room about their base; their end panels are wedges that close
   * the gap to the wall. Every bay gets its own shelf spacing (crooked rows).
   */
  const bookcase = (r: Run, u0: number, u1: number, y0: number, y1: number, o: { lean?: number; plinth?: boolean; bay?: number } = {}): Row[] => {
    const lean = o.lean ?? 0, H = y1 - y0, L = u1 - u0;
    const cb = new GeometryBucket();
    const back = H * Math.tan(lean);
    cb.box(dark, L, H, 0.02, 0.004, { x: u0 + L / 2, y: y0 + H / 2, z: 0.012 });
    // crown: board back to the wall + moulding
    cb.box(dark, L, 0.07, SD + 0.06 + back, 0.012, { x: u0 + L / 2, y: y1 - 0.035, z: (SD + 0.06 - back) / 2 });
    cb.add(dark, extrudeProfile(PROFILES.cornice(0.06), L), new THREE.Matrix4().makeTranslation(u0, y1 - 0.07 - 0.2, SD));
    cb.box(gold, L, 0.012, 0.01, 0.003, { x: u0 + L / 2, y: y1 - 0.29, z: SD + 0.004 });
    const base = o.plinth !== false ? 0.13 : 0.035;
    if (o.plinth !== false) {
      cb.box(dark, L, base, SD + 0.02, 0.01, { x: u0 + L / 2, y: y0 + base / 2, z: (SD + 0.02) / 2 });
      cb.box(darkGloss, L, 0.03, 0.02, 0.006, { x: u0 + L / 2, y: y0 + base - 0.015, z: SD + 0.02 });
    }
    const nBay = Math.max(1, Math.round(L / (o.bay ?? 0.92)));
    const bw = L / nBay;
    // uprights (inner) and wedge end panels
    for (let i = 1; i < nBay; i++) cb.box(dark, 0.045, H - 0.07, SD, 0.008, { x: u0 + i * bw, y: y0 + (H - 0.07) / 2, z: SD / 2 });
    for (const [ue, s] of [[u0, 1], [u1, -1]] as const) {
      const shape = new THREE.Shape([new THREE.Vector2(0, y0), new THREE.Vector2(SD + 0.02, y0), new THREE.Vector2(SD + 0.02, y1), new THREE.Vector2(-back, y1)]);
      const eg = new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false }).rotateY(-Math.PI / 2);
      // after rotation the extrusion runs along −u: shift it to [ue, ue+0.05] (or [ue−0.05, ue])
      cb.add(dark, eg, new THREE.Matrix4().makeTranslation(s > 0 ? ue + 0.05 : ue, 0, 0));
      cb.box(darkGloss, 0.016, H - 0.1, 0.03, 0.006, { x: ue + s * 0.025, y: y0 + H / 2, z: SD + 0.035 });
    }
    const rows: Row[] = [];
    const caseM = new THREE.Matrix4().makeTranslation(0, y0, 0).multiply(new THREE.Matrix4().makeRotationX(lean)).multiply(new THREE.Matrix4().makeTranslation(0, -y0, 0)).premultiply(r.m);
    for (let i = 0; i < nBay; i++) {
      const a = u0 + i * bw + (i === 0 ? 0.05 : 0.0225), z = u0 + (i + 1) * bw - (i === nBay - 1 ? 0.05 : 0.0225);
      const avail = H - base - 0.3;
      let rh = rng.range(0.34, 0.43);
      const n = Math.max(1, Math.floor(avail / rh));
      rh = avail / n;
      const off = rng.range(-0.05, 0.05);
      for (let k = 0; k < n; k++) {
        const y = y0 + base + k * rh + (k > 0 ? off : 0);
        const h = rh + (k === 0 ? off : k === n - 1 ? -off : 0);
        if (k > 0) {
          cb.box(dark, z - a, 0.028, SD - 0.02, 0.005, { x: (a + z) / 2, y: y - 0.014, z: SD / 2 });
          cb.box(darkGloss, z - a, 0.04, 0.014, 0.004, { x: (a + z) / 2, y: y - 0.02, z: SD - 0.01 });
        }
        rows.push({ M: caseM, u0: a, u1: z, y, h: h - 0.02 });
      }
    }
    const g = cb.build('bookcase');
    g.applyMatrix4(caseM);
    staticG.add(g);
    return rows;
  };

  /** Fill a shelf row with upright books, leaners, flat stacks and the odd gap. */
  const fillRow = (row: Row, palette = BIND, rare = 0.05) => {
    let u = row.u0 + rng.range(0, 0.03);
    const maxH = row.h - 0.025;
    const colour = () => (rng.chance(rare) ? rng.pick(BIND_RARE) : rng.pick(palette)).clone().multiplyScalar(rng.range(0.78, 1.15));
    const put = (x: number, y: number, v: number, q: THREE.Quaternion, s: THREE.Vector3) =>
      batch.add('book', new THREE.Matrix4().compose(V3(x, y, v), q, s).premultiply(row.M), colour());
    const q0 = new THREE.Quaternion();
    const set = Math.min(maxH, rng.range(0.24, 0.34)); // a "set" height the row gravitates to
    while (u < row.u1 - 0.035) {
      const r = rng.next();
      const d = rng.range(0.17, Math.min(0.3, SD - 0.07));
      const v = SD - 0.03 - d / 2 + rng.range(-0.012, 0.006);
      if (r < 0.04) { u += rng.range(0.03, 0.1); continue; }
      if (r < 0.12 && row.u1 - u > 0.32) {
        // flat stack
        const hh = rng.range(0.2, 0.28);
        let y = row.y;
        const n = rng.int(2, 6);
        for (let i = 0; i < n; i++) {
          const t = rng.range(0.03, 0.06);
          if (y + t - row.y > maxH) break;
          const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rng.range(-0.08, 0.08), Math.PI / 2, 'YXZ'));
          put(u + hh / 2 + 0.01, y + t / 2, v, q, V3(t, hh, d));
          y += t;
        }
        u += hh + 0.03;
        continue;
      }
      if (r < 0.19) {
        // a leaner, resting on the next book
        const t = rng.range(0.03, 0.06);
        const a = rng.range(0.12, 0.32);
        const h = Math.min(maxH * 0.95, rng.range(0.2, 0.32));
        if (h * Math.cos(a) + t * Math.sin(a) > maxH || row.u1 - u < h * Math.sin(a) + t + 0.12) { u += 0.02; continue; }
        const pu = u + t * Math.cos(a);
        const cx = pu + (-t / 2) * Math.cos(a) + (h / 2) * Math.sin(a);
        const cy = row.y + (t / 2) * Math.sin(a) + (h / 2) * Math.cos(a);
        put(cx, cy, v, new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), -a), V3(t, h, d));
        u = pu + h * Math.sin(a) + 0.004;
        // the book it leans on must be tall enough
        const t2 = rng.range(0.035, 0.07), h2 = Math.min(maxH, Math.max(h * Math.cos(a) + 0.01, set));
        put(u + t2 / 2, row.y + h2 / 2, v, q0, V3(t2, h2, d));
        u += t2 + 0.003;
        continue;
      }
      const t = rng.chance(0.15) ? rng.range(0.07, 0.11) : rng.range(0.022, 0.06);
      const h = Math.min(maxH, rng.chance(0.6) ? set * rng.range(0.92, 1.04) : rng.range(0.16, maxH));
      put(u + t / 2, row.y + h / 2, v, q0, V3(t, h, d));
      u += t + 0.0025;
    }
  };

  const rLeft = run(-XW, ZP - SD - 0.005, -XW, ZB + SD + 0.005);
  const rRight = run(XW, ZB + SD + 0.005, XW, ZP - SD - 0.005);
  const rBack = run(-XW, ZB, XW, ZB);
  const rFront = run(XW, ZP, -XW, ZP);

  // Lower cases (under the gallery)
  const leftLower = bookcase(rLeft, 0, rLeft.len, FL, GB);
  const rightLower = bookcase(rRight, 0, rRight.len, FL, GB);
  const restrictedU1 = XW - 1.78; // back run u where the Restricted section ends (x = −1.78)
  const backLower = bookcase(rBack, 0, rBack.len, FL, GB, { bay: 0.84 });
  const frontLeftLower = bookcase(rFront, XW + VX + 0.02, 2 * XW, FL, GB);
  // Upper cases (on the gallery deck); side cases lean in
  const leftUpper = bookcase(rLeft, 0, rLeft.len, GY, CY, { lean: LEAN, plinth: true });
  const rightUpper = bookcase(rRight, 0, rRight.len, GY, CY, { lean: LEAN, plinth: true });
  const backUpper = bookcase(rBack, 0, rBack.len, GY, CY);
  const frontUpper = bookcase(rFront, 0, 2 * XW, GY, CY);

  // The tidy shelf (interactable): left lower case, first bay, the row nearest eye height
  const magicRow = leftLower.filter((r) => r.u0 < 0.2).reduce((a, r) => (Math.abs(r.y - 1.45) < Math.abs(a.y - 1.45) ? r : a));
  for (const row of [...leftLower, ...rightLower, ...frontLeftLower, ...leftUpper, ...rightUpper, ...backUpper, ...frontUpper]) if (row !== magicRow) fillRow(row);
  for (const row of backLower) fillRow(row, row.u1 < restrictedU1 + 0.05 ? BIND_DARK : BIND, row.u1 < restrictedU1 + 0.05 ? 0 : 0.05);

  // Ceiling beams between the case crowns
  {
    const topLeanX = XW - SD - 0.06 - (CY - GY) * Math.tan(LEAN);
    for (let z = ZB + SD + 0.55; z < ZP - SD - 0.3; z += 1.15) b.box(dark, topLeanX * 2 + 0.02, 0.2, 0.16, 0.02, { x: 0, y: CY - 0.1, z });
    b.box(dark, topLeanX * 2 + 0.02, 0.2, 0.16, 0.02, { x: 0, y: CY - 0.1, z: ZP - SD - 0.14 });
    b.box(dark, 0.14, 0.12, ZP - ZB - SD * 2 - 0.2, 0.02, { x: CC.x, y: CY - 0.06, z: (ZP + ZB) / 2 });
  }

  // Scroll cubbies on the front-right partition (behind the counter)
  {
    const cb = new GeometryBucket();
    const x0 = VX + 0.04, x1 = XW, y0 = FL, y1 = GB, d = 0.36;
    const z0 = ZP; // face at z = ZP − d
    cb.box(dark, x1 - x0, 0.12, d, 0.01, { x: (x0 + x1) / 2, y: y0 + 0.06, z: z0 - d / 2 });
    cb.box(dark, x1 - x0, 0.06, d + 0.04, 0.01, { x: (x0 + x1) / 2, y: y1 - 0.03, z: z0 - d / 2 - 0.02 });
    const nx = 9, ny = 10, cw = (x1 - x0) / nx, ch = (y1 - 0.06 - (y0 + 0.12)) / ny;
    for (let i = 0; i <= nx; i++) cb.box(dark, 0.022, y1 - y0 - 0.18, d, 0.004, { x: x0 + i * cw - (i === nx ? 0.011 : i === 0 ? -0.011 : 0), y: y0 + 0.12 + (y1 - y0 - 0.18) / 2, z: z0 - d / 2 });
    for (let j = 1; j < ny; j++) cb.box(dark, x1 - x0, 0.02, d, 0.004, { x: (x0 + x1) / 2, y: y0 + 0.12 + j * ch, z: z0 - d / 2 });
    staticG.add(cb.build('cubbies'));
    const scrollCols = [0xf2e6c8, 0xe8d8a8, 0xf8f0dc, 0xe0c890].map(C);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const cx = x0 + (i + 0.5) * cw, cy = y0 + 0.12 + j * ch;
      const n = rng.chance(0.12) ? 0 : rng.int(2, 5);
      for (let k = 0; k < n; k++) {
        const col = k % 3, lay = Math.floor(k / 3);
        const sx = cx + (col - 1) * 0.062 * (n < 3 ? 0.6 : 1), sy = cy + 0.042 + lay * 0.06;
        const m = new THREE.Matrix4().compose(V3(sx, sy, z0 - d + 0.12 + rng.range(-0.04, 0.03)), new THREE.Quaternion().setFromEuler(new THREE.Euler(rng.range(-0.06, 0.06), rng.range(-0.15, 0.15), 0)), V3(1, 1, rng.range(0.85, 1.15)));
        batch.add('scroll', m, rng.pick(scrollCols));
      }
    }
  }

  // ---- Gallery: deck, fascia, columns, balustrade --------------------------------------
  {
    const deck = (x0: number, x1: number, z0: number, z1: number) => {
      b.box(oak, x1 - x0, GT - 0.04, z1 - z0, 0.01, { x: (x0 + x1) / 2, y: GB + (GT - 0.04) / 2, z: (z0 + z1) / 2 });
      b.box(dark, x1 - x0, 0.04, z1 - z0, 0.005, { x: (x0 + x1) / 2, y: GY - 0.02, z: (z0 + z1) / 2 });
    };
    deck(-XW, -GE, GZ, ZP);
    deck(GE, XW, GZ, ZP);
    deck(-XW, XW, ZB, GZ);
    // joists under the decks
    for (let z = GZ + 0.45; z < ZP - 0.2; z += 0.55) for (const s of [-1, 1]) b.box(dark, XW - GE - SD, 0.1, 0.07, 0.01, { x: s * (GE + (XW - GE - SD) / 2), y: GB - 0.05, z });
    for (let x = -GE + 0.4; x < GE - 0.2; x += 0.55) b.box(dark, 0.07, 0.1, GZ - ZB - SD, 0.01, { x, y: GB - 0.05, z: (GZ + ZB + SD) / 2 });
    // fascia boards with moulding along the open edges
    const fascia = (r: Run) => {
      const fb = new GeometryBucket();
      fb.box(dark, r.len, GT + 0.06, 0.05, 0.01, { x: r.len / 2, y: GB - 0.03 + (GT + 0.06) / 2 - 0.03, z: 0.025 });
      fb.add(dark, extrudeProfile(PROFILES.cornice(0.07), r.len), new THREE.Matrix4().makeTranslation(0, GB - 0.3, 0.05));
      fb.box(gold, r.len, 0.016, 0.012, 0.004, { x: r.len / 2, y: GY - 0.06, z: 0.054 });
      for (let u = 0.3; u < r.len - 0.2; u += 0.6) fb.add(gold, new THREE.SphereGeometry(0.022, 10, 8), new THREE.Matrix4().makeTranslation(u, GB + 0.06, 0.06));
      const g = fb.build('fascia');
      g.applyMatrix4(r.m);
      staticG.add(g);
    };
    fascia(run(-GE, ZP, -GE, GZ));
    fascia(run(-GE, GZ, GE, GZ));
    fascia(run(GE, GZ, GE, ZP));
    // ledge carrying the front upper case over the vestibule
    b.box(dark, GE * 2, 0.2, SD + 0.06, 0.015, { x: 0, y: GY - 0.1, z: ZP - (SD + 0.06) / 2 });
    b.box(gold, GE * 2, 0.014, 0.012, 0.003, { x: 0, y: GY - 0.17, z: ZP - SD - 0.066 });
    // cast-iron columns
    const cols: [number, number][] = [[-2.38, -3.75], [-2.38, -5.6], [-2.38, -6.98], [2.38, -3.75], [2.38, -5.6], [2.38, -6.98], [0.35, -6.98]];
    for (const [x, z] of cols) {
      b.add(iron, lathe([[0, 0], [0.13, 0], [0.13, 0.08], [0.1, 0.12], [0.085, 0.2], [0.07, 0.26], [0.065, GB - FL - 0.4], [0.09, GB - FL - 0.3], [0.13, GB - FL - 0.12], [0.15, GB - FL - 0.1], [0.15, GB - FL], [0, GB - FL]], 16), new THREE.Matrix4().makeTranslation(x, FL, z));
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; b.box(iron, 0.018, GB - FL - 0.75, 0.018, 0.004, { x: x + Math.cos(a) * 0.066, y: FL + 0.3 + (GB - FL - 0.75) / 2, z: z + Math.sin(a) * 0.066 }); }
      b.add(gold, new THREE.TorusGeometry(0.072, 0.012, 6, 20).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(x, GB - 0.42, z));
      circles.push({ x, z, r: 0.16 });
    }
    // balustrade (instanced balusters) with an oak handrail
    const rail = (x0: number, z0: number, x1: number, z1: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(-(z1 - z0), x1 - x0);
      const n = Math.max(1, Math.round(len / 0.13));
      for (let i = 0; i <= n; i++) {
        const f = i / n;
        batch.add('baluster', new THREE.Matrix4().compose(V3(x0 + (x1 - x0) * f, GY + 0.04, z0 + (z1 - z0) * f), new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), yaw), V3(1, 1, 1)));
      }
      const m = new THREE.Matrix4().compose(V3((x0 + x1) / 2, 0, (z0 + z1) / 2), new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), yaw), V3(1, 1, 1));
      const rb = new GeometryBucket();
      rb.box(darkGloss, len + 0.08, 0.07, 0.1, 0.025, { x: 0, y: GY + 0.95, z: 0 });
      rb.box(iron, len, 0.035, 0.04, 0.008, { x: 0, y: GY + 0.06, z: 0 });
      const g = rb.build('rail');
      g.applyMatrix4(m);
      staticG.add(g);
    };
    const RX = GE + 0.045, RZ = GZ - 0.045;
    rail(-RX, ZP - SD - 0.1, -RX, RZ);
    rail(RX, RZ, RX, ZP - SD - 0.1);
    rail(-RX, RZ, 0.82, RZ);
    rail(1.78, RZ, RX, RZ);
    // newel posts with brass finials
    for (const [x, z] of [[-RX, RZ], [RX, RZ], [0.82, RZ], [1.78, RZ], [-RX, ZP - SD - 0.1], [RX, ZP - SD - 0.1]] as const) {
      b.box(dark, 0.11, 1.0, 0.11, 0.015, { x, y: GY + 0.5, z });
      b.add(brass, new THREE.SphereGeometry(0.055, 14, 10), new THREE.Matrix4().makeTranslation(x, GY + 1.06, z));
    }
  }

  // ---- Spiral staircase (wrought iron) -----------------------------------------------------
  {
    const sg = new GeometryBucket();
    const rise = (GY - FL) / NSTEP, step = THREE.MathUtils.degToRad(18);
    sg.add(iron, new THREE.CylinderGeometry(0.065, 0.075, GY + 1.0 - FL, 16), new THREE.Matrix4().makeTranslation(SC.x, (FL + GY + 1.0) / 2, SC.y));
    sg.add(brass, new THREE.SphereGeometry(0.08, 14, 10), new THREE.Matrix4().makeTranslation(SC.x, GY + 1.04, SC.y));
    sg.add(iron, new THREE.CylinderGeometry(0.16, 0.2, 0.05, 20), new THREE.Matrix4().makeTranslation(SC.x, FL + 0.025, SC.y));
    const rail: THREE.Vector3[] = [];
    for (let k = 0; k < NSTEP; k++) {
      const a = -Math.PI / 2 + (NSTEP - 1 - k) * step;
      const y = FL + (k + 1) * rise;
      // tread: a sector with three cut-outs (cast-iron filigree)
      const sh = new THREE.Shape();
      const a0 = -step / 2 - 0.03, a1 = step / 2 + 0.03;
      sh.moveTo(Math.cos(a0) * 0.06, Math.sin(a0) * 0.06);
      sh.lineTo(Math.cos(a0) * SR, Math.sin(a0) * SR);
      sh.absarc(0, 0, SR, a0, a1, false);
      sh.lineTo(Math.cos(a1) * 0.06, Math.sin(a1) * 0.06);
      sh.absarc(0, 0, 0.06, a1, a0, true);
      for (const rr of [0.28, 0.46, 0.64]) sh.holes.push(new THREE.Path().absarc(rr, 0, 0.045 + rr * 0.04, 0, Math.PI * 2, true));
      const tg = new THREE.ExtrudeGeometry(sh, { depth: 0.035, bevelEnabled: false, curveSegments: 6 }).rotateX(Math.PI / 2);
      // shape XY → XZ (y becomes −z): rotate so the tread points along angle a (x = cos a, z = sin a)
      sg.add(iron, tg, new THREE.Matrix4().makeRotationY(-a).setPosition(SC.x, y, SC.y));
      // nosing in brass
      const dir = V3(Math.cos(a), 0, Math.sin(a));
      void dir;
      // baluster at the outer end + scroll
      const bx = SC.x + Math.cos(a) * (SR - 0.04), bz = SC.y + Math.sin(a) * (SR - 0.04);
      sg.add(iron, new THREE.CylinderGeometry(0.012, 0.012, 0.92, 6), new THREE.Matrix4().makeTranslation(bx, y + 0.46, bz));
      sg.add(iron, new THREE.TorusGeometry(0.05, 0.008, 5, 12), new THREE.Matrix4().makeRotationY(-a).setPosition(bx, y + 0.45, bz));
      // bracket under the tread
      sg.add(iron, new THREE.BoxGeometry(SR - 0.1, 0.05, 0.02), new THREE.Matrix4().makeRotationY(-a).setPosition(SC.x + Math.cos(a) * (SR / 2), y - 0.06, SC.y + Math.sin(a) * (SR / 2)));
      rail.push(V3(bx, y + 0.92, bz));
    }
    // landing: a short brass-edged plate from the last tread onto the deck
    const handrail = new THREE.CatmullRomCurve3(rail);
    sg.add(darkGloss, new THREE.TubeGeometry(handrail, 96, 0.03, 8, false));
    sg.add(brass, new THREE.SphereGeometry(0.045, 12, 10), new THREE.Matrix4().makeTranslation(rail[0].x, rail[0].y, rail[0].z));
    staticG.add(sg.build('spiral-stair'));
    circles.push({ x: SC.x, z: SC.y, r: SR + 0.06 });
  }

  // ---- Counter, till and wrapping station -----------------------------------------------------
  const counterTop = FL + KH;
  {
    const cb = new GeometryBucket();
    const L = KZ0 - KZ1, zc = (KZ0 + KZ1) / 2;
    cb.box(dark, KX1 - KX0, KH - 0.07, L, 0.02, { x: (KX0 + KX1) / 2, y: FL + (KH - 0.07) / 2, z: zc });
    cb.box(darkGloss, KX1 - KX0 + 0.12, 0.07, L + 0.12, 0.025, { x: (KX0 + KX1) / 2 - 0.03, y: counterTop - 0.035, z: zc });
    cb.box(black, 0.04, 0.12, L - 0.04, 0.01, { x: KX0 - 0.0, y: FL + 0.06, z: zc });
    for (let z = KZ1 + 0.12; z < KZ0 - 0.2; z += 0.6) {
      cb.box(darkGloss, 0.03, 0.6, 0.48, 0.012, { x: KX0 - 0.015, y: FL + 0.52, z: z + 0.24 });
      cb.box(burgundy, 0.02, 0.46, 0.34, 0.01, { x: KX0 - 0.03, y: FL + 0.52, z: z + 0.24 });
      cb.add(gold, new THREE.TorusGeometry(0.07, 0.012, 8, 20).rotateY(Math.PI / 2), new THREE.Matrix4().makeTranslation(KX0 - 0.045, FL + 0.52, z + 0.24));
    }
    cb.add(brass, new THREE.CylinderGeometry(0.018, 0.018, L, 10).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(KX0 - 0.13, FL + 0.2, zc));
    for (const z of [KZ1 + 0.1, zc, KZ0 - 0.1]) cb.box(brass, 0.12, 0.03, 0.03, 0.004, { x: KX0 - 0.07, y: FL + 0.2, z });
    // brass oil lamp
    cb.add(brass, lathe([[0, 0], [0.08, 0], [0.08, 0.02], [0.03, 0.05], [0.02, 0.2], [0.06, 0.24], [0.06, 0.27], [0, 0.27]]), new THREE.Matrix4().makeTranslation(1.45, counterTop, -3.15));
    cb.add(lampGlass, lathe([[0.03, 0], [0.06, 0.05], [0.065, 0.12], [0.04, 0.2], [0.03, 0.24]], 16), new THREE.Matrix4().makeTranslation(1.45, counterTop + 0.27, -3.15));
    cb.add(flame, new THREE.SphereGeometry(0.02, 8, 6).scale(1, 2, 1), new THREE.Matrix4().makeTranslation(1.45, counterTop + 0.33, -3.15));
    // wrapping station: brown-paper roll on a brass dispenser with a sheet over the edge
    const wz = -4.32;
    cb.add(kraft, new THREE.CylinderGeometry(0.075, 0.075, 0.5, 20).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(1.5, counterTop + 0.12, wz));
    cb.add(brass, new THREE.CylinderGeometry(0.012, 0.012, 0.6, 8).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(1.5, counterTop + 0.12, wz));
    for (const s of [-1, 1]) cb.box(brass, 0.03, 0.14, 0.02, 0.005, { x: 1.5, y: counterTop + 0.06, z: wz + s * 0.29 });
    const sheet = new THREE.PlaneGeometry(0.46, 0.5, 1, 8);
    { const p = sheet.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const y = p.getY(i); const f = (0.25 - y) / 0.5; p.setXYZ(i, p.getX(i), 0, 0); const a = f * Math.PI * 0.55; p.setY(i, Math.cos(a) * 0.08 - f * 0.12); p.setZ(i, -Math.sin(a) * 0.2 - f * 0.12); } sheet.computeVertexNormals(); }
    cb.add(kraft, sheet, new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(1.42, counterTop + 0.08, wz));
    // string spool on a spike + a cut length
    cb.add(brass, new THREE.CylinderGeometry(0.006, 0.006, 0.2, 6), new THREE.Matrix4().makeTranslation(1.6, counterTop + 0.1, -4.6));
    cb.add(twine, new THREE.CylinderGeometry(0.045, 0.045, 0.08, 16), new THREE.Matrix4().makeTranslation(1.6, counterTop + 0.06, -4.6));
    cb.add(black, new THREE.CylinderGeometry(0.06, 0.06, 0.02, 16), new THREE.Matrix4().makeTranslation(1.6, counterTop + 0.01, -4.6));
    // parcels tied with string
    let py = counterTop;
    for (const [w, h, d, yaw] of [[0.3, 0.1, 0.22, 0.1], [0.24, 0.09, 0.18, -0.15], [0.18, 0.08, 0.14, 0.3]] as const) {
      const m = new THREE.Matrix4().compose(V3(1.5, py + h / 2, -3.85), new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), yaw), V3(1, 1, 1));
      cb.add(kraft, new THREE.BoxGeometry(w, h, d), m);
      cb.add(twine, new THREE.BoxGeometry(w + 0.004, h + 0.004, 0.008), m);
      cb.add(twine, new THREE.BoxGeometry(0.008, h + 0.004, d + 0.004), m);
      py += h;
    }
    cb.add(twine, new THREE.TorusGeometry(0.03, 0.006, 6, 12).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(1.5, py + 0.006, -3.85));
    staticG.add(cb.build('counter'));
    lights.push({ position: V3(1.45, counterTop + 0.4, -3.15), color: C(0xffc070), distance: 3.6, decay: 1.5, intensity: () => 3.24 });
    blockers.push({ x0: KX0 - 0.15, x1: KX1 + 0.08, z0: KZ1 - 0.08, z1: KZ0 + 0.08 });
  }

  // Till (interactable): ornate brass register facing the aisle
  {
    const g = dyn('till');
    g.position.set(1.45, counterTop, -3.55);
    g.rotation.y = -Math.PI / 2;
    const body = new GeometryBucket();
    body.box(brass, 0.44, 0.24, 0.34, 0.03, { x: 0, y: 0.12, z: 0 });
    body.box(brass, 0.4, 0.22, 0.2, 0.02, { x: 0, y: 0.32, z: -0.07 }, new THREE.Euler(-0.5, 0, 0));
    body.add(brass, new THREE.CylinderGeometry(0.17, 0.17, 0.06, 24, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), new THREE.Matrix4().makeTranslation(0, 0.46, -0.13));
    for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) body.add(white, new THREE.CylinderGeometry(0.019, 0.019, 0.03, 10), new THREE.Matrix4().compose(V3(-0.14 + c * 0.07, 0.27 + r * 0.045, 0.03 - r * 0.05), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.6, 0, 0)), V3(1, 1, 1)));
    for (const sx of [-1, 1]) body.add(gold, new THREE.TorusGeometry(0.05, 0.01, 6, 16, Math.PI).rotateZ(sx > 0 ? 0 : Math.PI), new THREE.Matrix4().makeTranslation(sx * 0.16, 0.16, 0.175));
    body.add(iron, new THREE.CylinderGeometry(0.012, 0.012, 0.22, 8).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(0.3, 0.2, 0));
    body.add(white, new THREE.SphereGeometry(0.03, 10, 8), new THREE.Matrix4().makeTranslation(0.41, 0.2, 0));
    g.add(body.build('till-body'));
    const drawer = mesh(new THREE.BoxGeometry(0.4, 0.07, 0.3), dark, g, 0, 0.035, 0.03);
    mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 16), gold, drawer, 0, 0.03, 0);
    const flagMat = new THREE.MeshStandardMaterial({ map: signTexture(['SOLD'], { w: 256, h: 100, ground: '#fff0c8', ink: '#a0142e', accent: '#a0142e' }), roughness: 0.6 });
    const flag = mesh(new THREE.PlaneGeometry(0.2, 0.08), flagMat, g, 0, 0.44, -0.1);
    const crank = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.06, 8).rotateZ(Math.PI / 2), brass, g, 0.25, 0.2, 0);
    bake(g, [drawer, flag, crank]);
    let t0 = -10;
    tickers.push(() => {
      const k = now - t0;
      const out = k < 0 ? 0 : k < 0.15 ? k / 0.15 : k < 2.5 ? 1 : k < 3 ? 1 - (k - 2.5) / 0.5 : 0;
      drawer.position.z = 0.03 + 0.24 * smooth(out);
      flag.position.y = 0.44 + 0.12 * Math.min(1, Math.max(0, k < 2.8 ? k / 0.12 : (3.2 - k) / 0.4));
      crank.rotation.x = k > 0 && k < 0.4 ? k * 15 : 0;
    });
    interactables.push({
      object: g, activate(fx) {
        t0 = now;
        fx.sound('kaching', toWorld(V3(1.45, counterTop + 0.3, -3.55)));
        fx.sparkle(toWorld(V3(1.2, counterTop + 0.2, -3.55)), [C(0xffc640), C(0xfff0a0)], 50, 2.2);
        fx.toast('Ka-ching! One copy of Charming Myself, gift-wrapped.', 'rgba(255,200,64,0.85)');
      },
    });
  }

  // ---- Reading nook --------------------------------------------------------------------------
  {
    const g = dyn('nook', staticG);
    g.position.set(-2.5, FL, -3.05);
    g.rotation.y = 0.75; // angled toward the room
    const nb = new GeometryBucket();
    // wingback armchair
    nb.box(velvetRed, 0.72, 0.2, 0.66, 0.05, { x: 0, y: 0.32, z: 0.02 });
    nb.box(velvetRed, 0.62, 0.1, 0.58, 0.05, { x: 0, y: 0.46, z: 0.04 });
    nb.box(velvetRed, 0.72, 0.8, 0.16, 0.06, { x: 0, y: 0.8, z: -0.28 }, new THREE.Euler(-0.12, 0, 0));
    for (const s of [-1, 1]) {
      nb.box(velvetRed, 0.12, 0.5, 0.46, 0.04, { x: s * 0.36, y: 1.0, z: -0.1 }, new THREE.Euler(0, s * 0.35, 0));
      nb.add(velvetRed, new THREE.CapsuleGeometry(0.07, 0.5, 6, 12).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(s * 0.33, 0.58, 0.04));
      nb.box(velvetRed, 0.1, 0.2, 0.56, 0.03, { x: s * 0.33, y: 0.46, z: 0.04 });
      for (const zz of [-0.25, 0.28]) nb.add(dark, lathe([[0, 0], [0.03, 0], [0.04, 0.08], [0.025, 0.2], [0, 0.22]], 10), new THREE.Matrix4().makeTranslation(s * 0.3, 0, zz));
    }
    for (let k = 0; k < 6; k++) nb.add(gold, new THREE.SphereGeometry(0.014, 8, 6), new THREE.Matrix4().makeTranslation(-0.3 + k * 0.12, 1.05, -0.33));
    // side table with an oil lamp and a teacup
    nb.add(dark, lathe([[0, 0], [0.16, 0], [0.12, 0.04], [0.035, 0.1], [0.03, 0.5], [0.05, 0.55], [0, 0.55]], 16), new THREE.Matrix4().makeTranslation(0.62, 0, -0.08));
    nb.add(darkGloss, new THREE.CylinderGeometry(0.24, 0.24, 0.035, 24), new THREE.Matrix4().makeTranslation(0.62, 0.57, -0.08));
    nb.add(brass, lathe([[0, 0], [0.07, 0], [0.07, 0.02], [0.025, 0.05], [0.02, 0.24], [0.05, 0.27], [0, 0.27]]), new THREE.Matrix4().makeTranslation(0.6, 0.59, -0.14));
    nb.add(lampGlass, lathe([[0.02, 0], [0.08, 0.05], [0.09, 0.13], [0.06, 0.2], [0.03, 0.23]], 16), new THREE.Matrix4().makeTranslation(0.6, 0.86, -0.14));
    nb.add(white, lathe([[0, 0], [0.03, 0], [0.045, 0.05], [0.042, 0.06], [0, 0.06]], 14), new THREE.Matrix4().makeTranslation(0.72, 0.59, 0.03));
    // footstool with an open book
    nb.box(velvetRed, 0.42, 0.14, 0.32, 0.04, { x: 0.05, y: 0.25, z: 0.65 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) nb.add(dark, new THREE.CylinderGeometry(0.02, 0.015, 0.18, 8), new THREE.Matrix4().makeTranslation(0.05 + sx * 0.17, 0.09, 0.65 + sz * 0.12));
    g.add(nb.build('nook'));
    // round rug under the chair
    const rugM = new THREE.Mesh(new THREE.CircleGeometry(0.95, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1a5a9a, roughness: 0.95 }));
    rugM.position.set(0.1, 0.005, 0.2);
    g.add(rugM);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.82, 0.88, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe8b040, roughness: 0.9 }));
    ring.position.set(0.1, 0.007, 0.2);
    g.add(ring);
    // the open book on the footstool: two instanced books, angled
    g.updateMatrix();
    const pm = g.matrix.clone();
    for (const s of [-1, 1]) {
      const m = new THREE.Matrix4().compose(V3(0.05 + s * 0.08, 0.335, 0.65), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2 + s * 0.12)), V3(0.02, 0.15, 0.22));
      batch.add('book', m.premultiply(pm), BIND[3]);
    }
    blockers.push({ x0: -3.0, x1: -1.82, z0: -3.62, z1: -2.65 });
    lights.push({ position: V3(-2.02, FL + 0.95, -3.4), color: C(0xffb868), distance: 3.2, decay: 1.5, intensity: () => 2.97 });
  }

  // ---- Floor towers of books (precarious) ------------------------------------------------------
  const towerTop: THREE.Vector3[] = [];
  const tower = (x: number, z: number, height: number, lean: number) => {
    let y = FL, ox = 0, oz = 0, yaw = rng.range(0, Math.PI), tilt = 0;
    const big = rng.range(0.26, 0.34);
    while (y - FL < height) {
      const t = rng.range(0.04, 0.085), w = big * rng.range(0.78, 1.0), d = big * rng.range(0.6, 0.78);
      ox += tilt * t * 2 + rng.range(-0.008, 0.008);
      oz += rng.range(-0.006, 0.006);
      yaw += rng.range(-0.3, 0.3) + (rng.chance(0.45) ? Math.PI : 0) + (rng.chance(0.25) ? Math.PI / 2 : 0);
      tilt = THREE.MathUtils.clamp(tilt + rng.range(-0.01, 0.02) * lean, -0.06, 0.06);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt * 0.4, 0, Math.PI / 2)));
      batch.add('book', new THREE.Matrix4().compose(V3(x + ox, y + t / 2, z + oz), q, V3(t, w, d)), rng.pick(BIND).clone().multiplyScalar(rng.range(0.8, 1.2)));
      y += t;
    }
    towerTop.push(V3(x + ox, y, z + oz));
    circles.push({ x, z, r: 0.24 });
  };
  tower(-1.55, -3.35, 1.25, 1);
  tower(0.72, -5.15, 1.7, -1);
  tower(-1.42, -5.6, 1.05, 1);
  tower(2.65, -7.2, 1.5, 1);
  tower(-0.05, -7.25, 0.85, -1);
  tower(0.6, -7.3, 0.6, 1);

  // ---- Hanging lanterns and the chandelier ---------------------------------------------------
  {
    const lb = new GeometryBucket();
    const lantern = (x: number, y: number, z: number, hangFrom: number, s = 1) => {
      lb.add(iron, new THREE.CylinderGeometry(0.008, 0.008, hangFrom - (y + 0.32 * s), 6), new THREE.Matrix4().makeTranslation(x, (hangFrom + y + 0.32 * s) / 2, z));
      lb.add(iron, new THREE.TorusGeometry(0.03 * s, 0.008, 6, 12), new THREE.Matrix4().makeTranslation(x, y + 0.33 * s, z));
      lb.add(iron, new THREE.ConeGeometry(0.16 * s, 0.14 * s, 6), new THREE.Matrix4().makeTranslation(x, y + 0.24 * s, z));
      lb.add(lampGlass, new THREE.CylinderGeometry(0.11 * s, 0.085 * s, 0.26 * s, 6, 1, true), new THREE.Matrix4().makeTranslation(x, y + 0.04 * s, z));
      lb.add(iron, new THREE.CylinderGeometry(0.12 * s, 0.1 * s, 0.04 * s, 6), new THREE.Matrix4().makeTranslation(x, y - 0.1 * s, z));
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + Math.PI / 6; lb.add(iron, new THREE.CylinderGeometry(0.008, 0.008, 0.28 * s, 4), new THREE.Matrix4().makeTranslation(x + Math.cos(a) * 0.1 * s, y + 0.04 * s, z + Math.sin(a) * 0.1 * s)); }
      lb.add(flame, new THREE.SphereGeometry(0.025 * s, 8, 6).scale(1, 1.8, 1), new THREE.Matrix4().makeTranslation(x, y + 0.02 * s, z));
      lb.add(brass, new THREE.SphereGeometry(0.02 * s, 8, 6), new THREE.Matrix4().makeTranslation(x, y - 0.14 * s, z));
    };
    lantern(-1.4, 4.0, -2.95, CY);
    lantern(1.4, 4.0, -2.95, CY);
    lantern(-2.6, 5.95, -4.6, CY);
    lantern(2.6, 5.95, -5.4, CY);
    lantern(-2.45, 2.62, -4.65, GB, 0.8);
    lantern(-2.1, 2.62, -7.25, GB, 0.8);
    lantern(0, 2.62, (ZF + ZP) / 2, VC, 0.7); // vestibule
    lights.push(
      { position: V3(0, 2.55, (ZF + ZP) / 2), color: C(0xffc078), distance: 3.2, decay: 1.4, intensity: () => 2.6 },
      { position: V3(-1.4, 4.0, -2.95), color: C(0xffbe70), distance: 4.6, decay: 1.4, intensity: () => 4.32 },
      { position: V3(1.4, 4.0, -2.95), color: C(0xffbe70), distance: 4.6, decay: 1.4, intensity: () => 4.32 },
      { position: V3(-2.4, 5.9, -4.6), color: C(0xffc078), distance: 4.5, decay: 1.4, intensity: () => 4.59 },
      { position: V3(2.4, 5.9, -5.4), color: C(0xffc078), distance: 4.5, decay: 1.4, intensity: () => 4.59 },
      { position: V3(-2.3, 2.5, -4.65), color: C(0xffb868), distance: 3.8, decay: 1.3, intensity: () => 5.2 },
      { position: V3(-2.1, 2.55, -7.1), color: C(0xffb868), distance: 3.4, decay: 1.4, intensity: () => 3.51 },
    );
    // chandelier: iron ring of candles on a chain
    const cy = 4.35;
    lb.add(iron, new THREE.TorusGeometry(0.62, 0.025, 8, 48).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(CC.x, cy, CC.y));
    lb.add(iron, new THREE.TorusGeometry(0.34, 0.02, 8, 36).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(CC.x, cy + 0.22, CC.y));
    lb.add(brass, lathe([[0, -0.3], [0.05, -0.28], [0.09, -0.15], [0.07, 0], [0.04, 0.2], [0.03, 0.4], [0, 0.42]], 18), new THREE.Matrix4().makeTranslation(CC.x, cy, CC.y));
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const x = CC.x + Math.cos(a) * 0.62, z = CC.y + Math.sin(a) * 0.62;
      const arm = new THREE.CatmullRomCurve3([V3(CC.x + Math.cos(a) * 0.05, cy + 0.05, CC.y + Math.sin(a) * 0.05), V3(CC.x + Math.cos(a) * 0.36, cy + 0.2, CC.y + Math.sin(a) * 0.36), V3(x, cy, z)]);
      lb.add(iron, new THREE.TubeGeometry(arm, 12, 0.012, 6, false));
      lb.add(brass, new THREE.CylinderGeometry(0.04, 0.025, 0.03, 12), new THREE.Matrix4().makeTranslation(x, cy + 0.03, z));
      lb.add(cream, new THREE.CylinderGeometry(0.018, 0.018, 0.14, 10), new THREE.Matrix4().makeTranslation(x, cy + 0.115, z));
      lb.add(flame, new THREE.SphereGeometry(0.016, 8, 6).scale(1, 2.2, 1), new THREE.Matrix4().makeTranslation(x, cy + 0.215, z));
    }
    // chain of links up to the beam
    for (let y = cy + 0.44; y < CY - 0.12; y += 0.085) lb.add(iron, new THREE.TorusGeometry(0.028, 0.008, 5, 10).rotateY((Math.round((y - cy) / 0.085) % 2) * Math.PI / 2), new THREE.Matrix4().makeTranslation(CC.x, y, CC.y));
    staticG.add(lb.build('lanterns'));
    lights.push({ position: V3(CC.x, cy + 0.1, CC.y), color: C(0xffc078), distance: 6.4, decay: 1.2, intensity: () => 9.45 });
  }

  // ---- 1. The tidy shelf: books fly off and reshelve themselves --------------------------------
  {
    const row = magicRow;
    const N = 16;
    const sizes = Array.from({ length: N }, () => ({ t: rng.range(0.035, 0.065), h: Math.min(row.h - 0.03, rng.range(0.18, 0.32)), d: rng.range(0.19, 0.26), c: rng.pick(BIND).clone() }));
    const slotsFor = (order: number[]) => {
      const out: number[] = new Array(N);
      let u = row.u0 + 0.04;
      for (const i of order) { out[i] = u + sizes[i].t / 2; u += sizes[i].t + 0.004; }
      return out;
    };
    const messy = Array.from({ length: N }, (_, i) => i);
    for (let i = N - 1; i > 0; i--) { const j = rng.int(0, i); [messy[i], messy[j]] = [messy[j], messy[i]]; }
    const sorted = [...messy].sort((a, b2) => sizes[b2].h - sizes[a].h);
    const orders = [slotsFor(messy), slotsFor(sorted)];
    const im = new THREE.InstancedMesh(bookGeo, bookMat, N);
    im.name = 'fb:tidy-shelf';
    sizes.forEach((s, i) => im.setColorAt(i, s.c));
    group.add(im);
    let from = 0, to = 0, t0 = -100;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const place = (dt: number) => {
      void dt;
      const k = now - t0;
      for (let i = 0; i < N; i++) {
        const s = sizes[i];
        const st = THREE.MathUtils.clamp((k - i * 0.09) / 2.6, 0, 1);
        const f = smooth(st);
        const ua = orders[from][i], ub = orders[to][i];
        const arc = Math.sin(Math.PI * f);
        const swirl = (i / N) * Math.PI * 2 + f * Math.PI * 2;
        const u = ua + (ub - ua) * f + Math.cos(swirl) * 0.35 * arc;
        const v = SD - 0.04 - s.d / 2 + arc * (1.1 + 0.25 * Math.sin(swirl));
        const y = row.y + s.h / 2 + arc * (0.55 + 0.25 * Math.sin(swirl * 1.3));
        e.set(arc * 0.6 * Math.sin(swirl), f * Math.PI * 2 * (i % 2 ? 1 : -1), arc * 0.4 * Math.cos(swirl));
        q.setFromEuler(e);
        m4.compose(V3(u, y, v), q, V3(s.t, s.h, s.d)).premultiply(row.M);
        im.setMatrixAt(i, m4);
      }
      im.instanceMatrix.needsUpdate = true;
    };
    place(0);
    im.computeBoundingSphere();
    im.boundingSphere = new THREE.Sphere(V3(0.5, row.y, 1.0).applyMatrix4(row.M), 1.8);
    let moving = false;
    tickers.push((dt) => { if (now - t0 < 2.6 + N * 0.09 + 0.1) { place(dt); moving = true; } else if (moving) { moving = false; from = to; place(dt); } });
    const hit = new THREE.Mesh(new THREE.BoxGeometry(row.u1 - row.u0, row.h, 0.2), proxyMat);
    hit.position.set((row.u0 + row.u1) / 2, row.y + row.h / 2, SD - 0.1);
    hit.applyMatrix4(row.M);
    group.add(hit);
    // a little brass label under the shelf
    interactables.push({
      object: hit, activate(fx) {
        if (now - t0 < 2.6 + N * 0.09) return;
        from = to; to = 1 - to; t0 = now;
        const c = V3((row.u0 + row.u1) / 2, row.y + 0.6, 1.0).applyMatrix4(row.M);
        fx.sound('swish', toWorld(c));
        fx.sparkle(toWorld(c), [C(0xffd870), C(0x9ad0ff), C(0xff9ad0)], 70, 1.6);
        fx.toast(to ? 'The books reshelve themselves — tallest first, naturally.' : 'Ah. They prefer it the old way.', 'rgba(255,214,120,0.85)');
        window.setTimeout(() => fx.sound('chime', toWorld(c)), 2400);
      },
    });
  }

  // ---- 2. The monster-book cage ------------------------------------------------------------------
  {
    const g = dyn('monster-cage');
    const cx = (QX0 + QX1) / 2, cz = (QZ0 + QZ1) / 2, w = QX1 - QX0, d = QZ0 - QZ1, h = 1.1;
    g.position.set(cx, FL, cz);
    const shake = dyn('cage-shake', g);
    const cb = new GeometryBucket();
    cb.box(dark, w + 0.1, 0.12, d + 0.1, 0.02, { x: 0, y: 0.06, z: 0 });
    cb.box(darkGloss, w + 0.14, 0.03, d + 0.14, 0.01, { x: 0, y: 0.135, z: 0 });
    cb.box(burgundy, w - 0.04, 0.01, d - 0.04, 0.004, { x: 0, y: 0.152, z: 0 });
    const y0 = 0.15, y1 = y0 + h;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      cb.box(iron, 0.05, h, 0.05, 0.008, { x: sx * w / 2, y: y0 + h / 2, z: sz * d / 2 });
      cb.add(brass, new THREE.SphereGeometry(0.04, 12, 8), new THREE.Matrix4().makeTranslation(sx * w / 2, y1 + 0.04, sz * d / 2));
    }
    // straps
    for (const y of [y0 + 0.03, y0 + h * 0.5, y1 - 0.02]) {
      cb.box(iron, w, 0.035, 0.03, 0.006, { x: 0, y, z: d / 2 }); cb.box(iron, w, 0.035, 0.03, 0.006, { x: 0, y, z: -d / 2 });
      cb.box(iron, 0.03, 0.035, d, 0.006, { x: -w / 2, y, z: 0 });
      if (y !== y0 + h * 0.5) cb.box(iron, 0.03, 0.035, d, 0.006, { x: w / 2, y, z: 0 });
    }
    // bars (the +x face keeps a gap for the door)
    const DZ0 = 0.12, DZ1 = -0.5; // door spans z ∈ [DZ1, DZ0] on the +x face
    const bar = (x: number, z: number) => cb.add(iron, new THREE.CylinderGeometry(0.011, 0.011, h, 6), new THREE.Matrix4().makeTranslation(x, y0 + h / 2, z));
    for (let x = -w / 2 + 0.08; x < w / 2 - 0.04; x += 0.08) { bar(x, d / 2); bar(x, -d / 2); }
    for (let z = -d / 2 + 0.08; z < d / 2 - 0.04; z += 0.08) { bar(-w / 2, z); if (z > DZ0 + 0.03 || z < DZ1 - 0.03) bar(w / 2, z); }
    // roof bars + a heavy top plate with a ring
    for (let x = -w / 2 + 0.08; x < w / 2 - 0.04; x += 0.08) cb.add(iron, new THREE.CylinderGeometry(0.011, 0.011, d, 6).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(x, y1, 0));
    cb.box(iron, 0.3, 0.04, 0.3, 0.01, { x: 0, y: y1 + 0.03, z: 0 });
    cb.add(iron, new THREE.TorusGeometry(0.07, 0.015, 8, 18), new THREE.Matrix4().makeTranslation(0, y1 + 0.12, 0));
    // warning plaque
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.16), new THREE.MeshStandardMaterial({ map: signTexture(['DO NOT FEED', 'the books'], { w: 384, h: 128, ground: '#f6e6b8', ink: '#a0142e', accent: '#6a3a10', italicLast: true }), roughness: 0.6 }));
    plaque.position.set(w / 2 + 0.02, y0 + h * 0.5 + 0.12, 0.33);
    plaque.rotation.y = Math.PI / 2;
    shake.add(plaque);
    shake.add(cb.build('cage'));
    // the door (hinged at z = DZ0 on the +x face)
    const door = dyn('cage-door', shake);
    door.position.set(w / 2, 0, DZ0);
    const db = new GeometryBucket();
    for (let z = -0.06; z > DZ1 - DZ0 + 0.02; z -= 0.08) db.add(iron, new THREE.CylinderGeometry(0.011, 0.011, h - 0.1, 6), new THREE.Matrix4().makeTranslation(0.02, y0 + h / 2, z));
    for (const y of [y0 + 0.08, y0 + h * 0.5, y1 - 0.06]) db.box(iron, 0.03, 0.035, DZ0 - DZ1, 0.006, { x: 0.02, y, z: (DZ1 - DZ0) / 2 });
    db.box(brass, 0.05, 0.12, 0.09, 0.01, { x: 0.05, y: y0 + h * 0.5, z: DZ1 - DZ0 + 0.06 });
    db.add(brass, new THREE.TorusGeometry(0.035, 0.01, 6, 14, Math.PI), new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(0.05, y0 + h * 0.5 + 0.06, DZ1 - DZ0 + 0.06));
    door.add(db.build('cage-door'));

    // monster books: instanced halves (fur cover + teeth), page blocks, glowing eyes
    const BW = 0.3, BD = 0.22, BT = 0.035, BP = 0.03;
    const coverGeo = (() => {
      const base = new THREE.BoxGeometry(BW, BT, BD, 10, 2, 8).translate(0, -BT / 2, BD / 2);
      const p = base.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        if (y < -BT + 0.001) { const x = p.getX(i), z = p.getZ(i); p.setY(i, y - 0.018 - 0.016 * Math.abs(Math.sin(x * 83 + z * 47) * Math.sin(z * 61 - x * 29))); }
      }
      base.computeVertexNormals();
      const parts = [normalizeForMerge(base)];
      // shaggy tufts on the outside
      for (let i = 0; i < 26; i++) {
        const x = -BW / 2 + 0.02 + ((i * 7) % 13) / 13 * (BW - 0.04), z = 0.02 + ((i * 5) % 11) / 11 * (BD - 0.04);
        parts.push(normalizeForMerge(new THREE.ConeGeometry(0.018, 0.05, 5).rotateX(Math.PI + 0.4 * Math.sin(i)).rotateZ(0.5 * Math.cos(i * 1.7)).translate(x, -BT - 0.035, z)));
      }
      // spine roll
      parts.push(normalizeForMerge(new THREE.CylinderGeometry(BT * 0.9, BT * 0.9, BW, 10).rotateZ(Math.PI / 2).translate(0, -BT / 2, 0)));
      return mergeGeometries(parts)!;
    })();
    const teethGeo = (() => {
      const parts: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 9; i++) parts.push(normalizeForMerge(new THREE.ConeGeometry(0.01, 0.032, 6).translate(-BW / 2 + 0.03 + 0.0075 + i * (BW - 0.06) / 8, 0.016, BD - 0.012)));
      for (const s of [-1, 1]) for (let j = 0; j < 3; j++) parts.push(normalizeForMerge(new THREE.ConeGeometry(0.008, 0.014, 6).translate(s * (BW / 2 - 0.012), 0.007, BD - 0.05 - j * 0.045)));
      return mergeGeometries(parts)!;
    })();
    const pagesGeo = new THREE.BoxGeometry(BW - 0.03, BP, BD - 0.06).translate(0, BP / 2, BD / 2 - 0.02);
    const eyesGeo = mergeGeometries([-1, 1].map((s) => normalizeForMerge(new THREE.SphereGeometry(0.021, 10, 8).translate(s * 0.06, BT + 0.03, 0.045))))!;
    const furMat = new THREE.MeshStandardMaterial({ map: furTexture(rng.fork('fur')), roughness: 1, color: 0xffffff, emissive: 0x3a2412, emissiveIntensity: 0.7 });
    furMat.name = 'fb-fur';
    const imFur = new THREE.InstancedMesh(coverGeo, furMat, 0 + 10);
    const imTeeth = new THREE.InstancedMesh(teethGeo, M.memo('fb-teeth', () => new THREE.MeshStandardMaterial({ color: 0xfff4dc, roughness: 0.3 })), 10);
    const imPages = new THREE.InstancedMesh(pagesGeo, cream, 5);
    const imEyes = new THREE.InstancedMesh(eyesGeo, M.glow(0xffd020, 2.4), 5);
    for (const im of [imFur, imTeeth, imPages, imEyes]) { im.name = 'fb:monster'; im.frustumCulled = false; shake.add(im); }
    const furCols = [0xd89040, 0x78b04c, 0xc070b0, 0xd06438, 0x48aaa4].map(C);
    const books = furCols.map((c, i) => ({
      c, ph: rng.range(0, 6.28), sp: rng.range(0.8, 1.4),
      home: V3(-w / 2 + 0.2 + (i % 3) * ((w - 0.4) / 2) * (i > 2 ? 0.8 : 1) + (i > 2 ? 0.1 : 0), 0, (i < 3 ? -0.3 : 0.3) + rng.range(-0.05, 0.05)),
      yaw: rng.range(0, 6.28),
    }));
    books.forEach((bk, i) => {
      imFur.setColorAt(i * 2, bk.c); imFur.setColorAt(i * 2 + 1, bk.c);
      imTeeth.setColorAt(i * 2, C(0xffffff)); imTeeth.setColorAt(i * 2 + 1, C(0xffffff));
      imPages.setColorAt(i, C(0xffffff)); imEyes.setColorAt(i, C(0xffffff));
    });
    let rattle = -100, escape = -100;
    const base = new THREE.Matrix4(), half = new THREE.Matrix4(), tmp = new THREE.Matrix4(), q = new THREE.Quaternion();
    const flip = new THREE.Matrix4().makeRotationZ(Math.PI);
    const BOTTOM = y0 + 0.012 + BT + 0.018 + 0.03; // rests on its fur
    // escape path (cage-local): out of the door and round the aisle
    const path = new THREE.CatmullRomCurve3([V3(0.18, 0, -0.18), V3(w / 2 + 0.2, 0, -0.2), V3(w / 2 + 0.75, 0, 0.35), V3(w / 2 + 1.05, 0, -0.45), V3(w / 2 + 0.55, 0, -0.85), V3(w / 2 + 0.25, 0, -0.3)]);
    tickers.push((_dt, t) => {
      const kr = now - rattle, ke = now - escape;
      const rage = kr >= 0 && kr < 3 ? Math.exp(-kr * 0.8) : 0;
      shake.position.set(rage * 0.025 * Math.sin(t * 61), 0, rage * 0.02 * Math.sin(t * 53 + 1));
      shake.rotation.y = rage * 0.02 * Math.sin(t * 47);
      // door: opens for the escape, slams after
      const dOpen = ke < 0 ? 0 : ke < 0.35 ? ke / 0.35 : ke < 4.2 ? 1 : ke < 4.45 ? 1 - (ke - 4.2) / 0.25 : 0;
      door.rotation.y = -1.6 * smooth(dOpen);
      books.forEach((bk, i) => {
        const p = bk.home.clone();
        let yaw = bk.yaw + 0.4 * Math.sin(t * 0.7 * bk.sp + bk.ph);
        let hop = Math.max(0, Math.sin(t * 2.6 * bk.sp + bk.ph)) ** 6 * (0.05 + 0.12 * rage);
        let snap = Math.max(0, Math.sin(t * 3.1 * bk.sp + bk.ph * 2)) ** 4 * (0.5 + 0.5 * rage);
        p.x += 0.03 * Math.sin(t * 1.3 * bk.sp + bk.ph) * (1 + 2 * rage);
        p.z += 0.03 * Math.cos(t * 1.1 * bk.sp + bk.ph) * (1 + 2 * rage);
        if (i === 0 && ke >= 0.3 && ke < 4.3) {
          // out (0.3–3.1 s) along the path, then hauled back (3.1–4.1 s) by its bookmark
          let f: number;
          if (ke < 3.1) f = smooth((ke - 0.3) / 2.8); else f = 1 - smooth((ke - 3.1) / 0.9);
          const out = path.getPointAt(Math.min(0.999, f));
          const tan = path.getTangentAt(Math.min(0.999, f));
          p.set(out.x, 0, out.z);
          yaw = Math.atan2(tan.x, tan.z) + (ke >= 3.1 ? Math.PI : 0); // faces where it's going; dragged back tail-first
          hop = Math.abs(Math.sin(ke * 14)) * 0.07;
          snap = 0.3 + 0.5 * Math.max(0, Math.sin(ke * 18));
        }
        // hop down from the tray to the floor across the threshold (and back up)
        const outK = i === 0 && ke >= 0.3 && ke < 4.3 ? smooth((p.x - (w / 2 - 0.1)) / 0.35) : 0;
        const yBase = BOTTOM - (y0 + 0.012) * outK;
        base.compose(V3(p.x, yBase + hop, p.z), q.setFromAxisAngle(V3(0, 1, 0), yaw), V3(1, 1, 1));
        // spine at z = 0 → centre the book on p
        base.multiply(tmp.makeTranslation(0, 0, -BD / 2));
        imFur.setMatrixAt(i * 2, base); imTeeth.setMatrixAt(i * 2, base);
        imPages.setMatrixAt(i, base);
        half.copy(base).multiply(tmp.makeTranslation(0, BP, 0)).multiply(tmp.makeRotationX(-snap * 0.9)).multiply(flip);
        imFur.setMatrixAt(i * 2 + 1, half); imTeeth.setMatrixAt(i * 2 + 1, half);
        imEyes.setMatrixAt(i, half.clone().multiply(flip));
      });
      for (const im of [imFur, imTeeth, imPages, imEyes]) im.instanceMatrix.needsUpdate = true;
    });
    proxy(g, new THREE.BoxGeometry(w + 0.1, h + 0.2, d + 0.1), 0, y0 + h / 2, 0);
    interactables.push({
      object: g, activate(fx) {
        const at = toWorld(V3(cx, FL + 0.9, cz));
        rattle = now;
        fx.sound('crank', at);
        window.setTimeout(() => fx.sound('squeak', at), 250);
        if (now - escape > 5) {
          escape = now;
          fx.toast('One of them has slipped the latch!', 'rgba(255,170,90,0.9)');
          window.setTimeout(() => { fx.sound('swish', at); fx.toast('…and the cage hauls it back in by its bookmark ribbon.', 'rgba(255,214,120,0.85)'); }, 3100);
          window.setTimeout(() => fx.sound('creak', at), 4200);
        } else fx.toast('The monster books snap and snarl at the bars.', 'rgba(255,170,90,0.9)');
      },
    });
    blockers.push({ x0: QX0 - 0.1, x1: QX1 + 0.1, z0: QZ1 - 0.1, z1: QZ0 + 0.1 });
  }

  // ---- 3. Rolling ladders ---------------------------------------------------------------------------
  const ladder = (name: string, base: THREE.Vector3, top: THREE.Vector3, zA: number, zB: number) => {
    const g = dyn(name);
    const len = base.distanceTo(top);
    const tilt = Math.atan2(top.x - base.x, top.y - base.y);
    const lb = new GeometryBucket();
    for (const s of [-1, 1]) lb.box(darkGloss, 0.05, len, 0.06, 0.012, { x: 0, y: len / 2, z: s * 0.24 });
    for (let y = 0.28; y < len - 0.1; y += 0.3) lb.add(brass, new THREE.CylinderGeometry(0.016, 0.016, 0.48, 8).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, y, 0));
    for (const s of [-1, 1]) {
      lb.add(brass, new THREE.TorusGeometry(0.035, 0.009, 6, 12, Math.PI), new THREE.Matrix4().makeTranslation(0.02, len - 0.02, s * 0.24));
      lb.add(brass, new THREE.CylinderGeometry(0.035, 0.035, 0.02, 14).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, 0.035, s * 0.24));
    }
    const inner = new THREE.Group();
    inner.rotation.z = -tilt;
    inner.add(lb.build(name));
    g.add(inner);
    proxy(inner, new THREE.BoxGeometry(0.2, len, 0.6), 0, len / 2, 0);
    g.position.set(base.x, base.y, zA);
    // the brass rail it hangs from
    b.add(brass, new THREE.CylinderGeometry(0.016, 0.016, Math.abs(zA - zB) + 0.8, 10).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(top.x + Math.sign(top.x - base.x) * 0.01, top.y - 0.04, (zA + zB) / 2));
    for (const z of [Math.max(zA, zB) + 0.35, Math.min(zA, zB) - 0.35, (zA + zB) / 2]) b.box(brass, 0.06, 0.03, 0.03, 0.005, { x: top.x + Math.sign(top.x - base.x) * 0.035, y: top.y - 0.04, z });
    let from = zA, to = zA, t0 = -10;
    tickers.push(() => {
      const k = THREE.MathUtils.clamp((now - t0) / 2.2, 0, 1);
      g.position.z = from + (to - from) * smooth(k);
    });
    interactables.push({
      object: g, activate(fx) {
        from = g.position.z; to = Math.abs(from - zA) < 0.05 ? zB : zA; t0 = now;
        fx.sound('creak', g.getWorldPosition(new THREE.Vector3()).add(V3(0, 1.5, 0)));
        fx.toast('The library ladder trundles along its rail.', 'rgba(255,214,120,0.8)');
      },
    });
  };
  ladder('ladder-floor', V3(2.5, FL, 0), V3(XW - SD - 0.02, 3.08, 0), -4.15, -5.2);
  {
    const yTop = 6.6, xTop = -(XW - SD - (yTop - GY) * Math.tan(LEAN)) + 0.02;
    ladder('ladder-gallery', V3(-2.48, GY, 0), V3(xTop, yTop, 0), -3.3, -6.0);
  }
  blockers.push({ x0: 2.3, x1: XW, z0: -5.55, z1: -3.85 });

  // ---- 4. Lectern with a tome that opens and glows -------------------------------------------------
  {
    const g = dyn('lectern');
    g.position.set(CC.x, FL, CC.y);
    const lb = new GeometryBucket();
    lb.add(dark, lathe([[0, 0], [0.3, 0], [0.3, 0.05], [0.22, 0.09], [0.1, 0.14], [0.07, 0.3], [0.09, 0.42], [0.06, 0.55], [0.06, 0.85], [0.09, 0.9], [0.12, 1.0], [0, 1.0]], 24), new THREE.Matrix4());
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; lb.add(dark, new THREE.BoxGeometry(0.05, 0.08, 0.36), new THREE.Matrix4().makeRotationY(-a).setPosition(Math.cos(a) * 0.2, 0.04, Math.sin(a) * 0.2)); }
    const slope = new THREE.Matrix4().makeRotationX(0.42).setPosition(0, 1.08, 0);
    lb.add(darkGloss, new THREE.BoxGeometry(0.66, 0.04, 0.48), slope);
    lb.add(dark, new THREE.BoxGeometry(0.66, 0.05, 0.03), new THREE.Matrix4().makeTranslation(0, 0.045, 0.24).premultiply(slope));
    lb.add(gold, new THREE.TorusGeometry(0.06, 0.012, 8, 20), new THREE.Matrix4().makeTranslation(0, 0.88, 0.1));
    g.add(lb.build('lectern'));
    const top = dyn('tome', g);
    top.applyMatrix4(new THREE.Matrix4().makeTranslation(0, 0.02, -0.02).premultiply(slope));
    const PW = 0.25, PL = 0.34, CT = 0.02, PT = 0.035;
    const pageL = new THREE.MeshStandardMaterial({ map: pageTexture(rng.fork('pageL'), false), roughness: 0.8, emissive: 0xffe4b0, emissiveIntensity: 0.1 });
    const pageR = new THREE.MeshStandardMaterial({ map: pageTexture(rng.fork('pageR'), true), roughness: 0.8, emissive: 0xffe4b0, emissiveIntensity: 0.1 });
    pageL.emissiveMap = pageL.map; pageR.emissiveMap = pageR.map;
    const coverMat = M.memo('fb-tome-glow', () => { const m = (M.tinted('leather', 0xd04848, 'fb-tome') as THREE.MeshStandardMaterial).clone(); m.emissive.set(0x3a0c0c); m.emissiveIntensity = 1; return m; }) as THREE.MeshStandardMaterial;
    // right half (static): cover + page block + illuminated page
    mesh(new THREE.BoxGeometry(PW + 0.01, CT, PL + 0.02), coverMat, top, PW / 2, CT / 2, 0);
    mesh(new THREE.BoxGeometry(PW - 0.01, PT, PL - 0.02), cream, top, PW / 2 - 0.005, CT + PT / 2, 0);
    const rp = mesh(new THREE.PlaneGeometry(PW - 0.02, PL - 0.03).rotateX(-Math.PI / 2), pageR, top, PW / 2 - 0.005, CT + PT + 0.0012, 0);
    void rp;
    // left half hinges about the spine at the page-top height
    const hinge = dyn('tome-left', top);
    hinge.position.set(0, CT + PT, 0);
    mesh(new THREE.BoxGeometry(PW + 0.01, CT, PL + 0.02), coverMat, hinge, -PW / 2, -PT - CT / 2, 0);
    mesh(new THREE.BoxGeometry(PW - 0.01, PT, PL - 0.02), cream, hinge, -PW / 2 + 0.005, -PT / 2, 0);
    mesh(new THREE.PlaneGeometry(PW - 0.02, PL - 0.03).rotateX(-Math.PI / 2), pageL, hinge, -PW / 2 + 0.005, 0.0012, 0);
    const goldCorner = new GeometryBucket();
    for (const sz of [-1, 1]) goldCorner.box(gold, 0.05, CT + 0.004, 0.05, 0.005, { x: -PW + 0.02, y: -PT - CT / 2, z: sz * (PL / 2 - 0.015) });
    hinge.add(goldCorner.build('tome-corners'));
    // spine
    mesh(new THREE.CylinderGeometry(0.03, 0.03, PL + 0.02, 12, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2), coverMat, top, 0, 0.02, 0);
    // a page that turns
    const leaf = dyn('tome-leaf', top);
    leaf.position.set(0, CT + PT + 0.003, 0);
    const leafMesh = mesh(new THREE.PlaneGeometry(PW - 0.03, PL - 0.04).rotateX(-Math.PI / 2), pageR, leaf, PW / 2 - 0.01, 0, 0);
    (leafMesh.material as THREE.Material).side = THREE.DoubleSide;
    leaf.visible = false;
    // collapse each tome part per material (the hinge and the turning leaf stay live)
    mergeStatic(hinge, 'tome-left-baked');
    hinge.userData.keep = true; leaf.userData.keep = true;
    mergeStatic(top, 'tome-baked');
    bake(g, [top]);
    let t0 = -100;
    const HOLD = 12;
    tickers.push(() => {
      const k = now - t0;
      const open = k < 0 ? 0 : k < 0.9 ? smooth(k / 0.9) : k < HOLD ? 1 : k < HOLD + 1 ? 1 - smooth(k - HOLD) : 0;
      hinge.rotation.z = Math.PI * (1 - open);
      const glow = open;
      pageL.emissiveIntensity = pageR.emissiveIntensity = 0.1 + 0.6 * glow * (0.85 + 0.15 * Math.sin(now * 5));
      // turn a page every 1.6 s while open
      if (open > 0.99 && k > 1.2 && k < HOLD - 0.5) {
        leaf.visible = true;
        const f = ((k - 1.2) % 1.6) / 1.2;
        leaf.rotation.z = Math.PI * smooth(Math.min(1, f));
        leafMesh.position.y = 0.0008 + 0.03 * Math.sin(Math.PI * Math.min(1, f));
      } else leaf.visible = false;
    });
    lights.push({ position: V3(CC.x, FL + 2.3, CC.y + 0.5), color: C(0xffe2a0), distance: 4.2, decay: 1.5, intensity: () => { const k = now - t0; return k < 0 || k > HOLD + 1 ? 0.15 : 0.15 + 1.8 * (k < 0.9 ? k / 0.9 : k < HOLD ? 1 : 1 - (k - HOLD)); } });
    proxy(g, new THREE.CylinderGeometry(0.35, 0.3, 1.3, 10), 0, 0.65, 0);
    interactables.push({
      object: g, activate(fx) {
        if (now - t0 < HOLD + 1) return;
        t0 = now;
        fx.sound('chime', toWorld(V3(CC.x, FL + 1.3, CC.y)));
        // burst well above the white pages: sparkle() also flashes the wand's impact light there
        fx.sparkle(toWorld(V3(CC.x, FL + 2.2, CC.y)), [C(0xffe7a0), C(0xa0d8ff), C(0xffd070)], 30, 0.9);
        fx.toast('The great tome falls open — its pages are glowing.', 'rgba(255,226,160,0.85)');
      },
    });
    circles.push({ x: CC.x, z: CC.y, r: 0.36 });
  }

  // ---- 5. The Restricted case: grille, chains and a padlock ----------------------------------------
  {
    const g = dyn('restricted');
    const x0 = -XW + 0.06, x1 = -1.82, z = ZB + SD + 0.06, y0 = FL, y1 = 2.72;
    g.position.set((x0 + x1) / 2, 0, z);
    const rattleG = dyn('restricted-rattle', g);
    const rb = new GeometryBucket();
    const W = x1 - x0;
    for (const s of [-1, 1]) rb.box(iron, 0.05, y1 - y0, 0.05, 0.008, { x: s * W / 2, y: (y0 + y1) / 2, z: 0 });
    for (const y of [y0 + 0.05, (y0 + y1) / 2, y1 - 0.03]) rb.box(iron, W, 0.04, 0.035, 0.006, { x: 0, y, z: 0 });
    for (let x = -W / 2 + 0.11; x < W / 2 - 0.05; x += 0.11) {
      rb.add(iron, new THREE.CylinderGeometry(0.012, 0.012, y1 - y0, 6), new THREE.Matrix4().makeTranslation(x, (y0 + y1) / 2, 0));
      rb.add(iron, new THREE.ConeGeometry(0.025, 0.09, 6), new THREE.Matrix4().makeTranslation(x, y1 + 0.04, 0));
    }
    // crossed chains (instanced links) + padlock
    const chain = (ax: number, ay: number, bx: number, by: number) => {
      const len = Math.hypot(bx - ax, by - ay), n = Math.floor(len / 0.05);
      const ang = Math.atan2(by - ay, bx - ax);
      for (let i = 0; i <= n; i++) {
        const f = i / n, sag = Math.sin(Math.PI * f) * 0.05;
        const p = V3(ax + (bx - ax) * f + g.position.x, ay + (by - ay) * f - sag, z + 0.045);
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(i % 2 ? Math.PI / 2 : 0, 0, ang));
        batch.add('link', new THREE.Matrix4().compose(p, q, V3(1, 1, 1)));
      }
    };
    chain(-W / 2, y0 + 0.4, W / 2, y1 - 0.25);
    chain(-W / 2, y1 - 0.25, W / 2, y0 + 0.4);
    rb.box(brass, 0.13, 0.15, 0.05, 0.02, { x: 0, y: (y0 + 0.4 + y1 - 0.25) / 2 - 0.08, z: 0.08 });
    rb.add(brass, new THREE.TorusGeometry(0.045, 0.012, 8, 16, Math.PI), new THREE.Matrix4().makeTranslation(0, (y0 + 0.4 + y1 - 0.25) / 2, 0.08));
    rb.add(black, new THREE.CylinderGeometry(0.01, 0.01, 0.01, 8).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, (y0 + 0.4 + y1 - 0.25) / 2 - 0.1, 0.106));
    rattleG.add(rb.build('grille'));
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.24), new THREE.MeshStandardMaterial({ map: signTexture(['RESTRICTED', 'ask at the counter · mind your fingers'], { w: 512, h: 128, ground: '#2a0a10', ink: '#ffd24a', accent: '#c8891e', italicLast: true }), roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.08 }));
    plaque.material.emissiveMap = plaque.material.map;
    plaque.position.set(0, y1 + 0.3, 0.02);
    rattleG.add(plaque);
    // eyes glinting among the shelved books
    const eyeIm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.012, 8, 6), M.glow(0xffb020, 3), 8);
    eyeIm.name = 'fb:restricted-eyes';
    const eyeAt = [V3(-0.5, 0.95, -0.075), V3(0.25, 1.68, -0.075), V3(-0.15, 2.32, -0.075), V3(0.55, 0.62, -0.075)];
    group.add(eyeIm);
    const em = new THREE.Matrix4();
    let rt = -100;
    tickers.push((_dt, t) => {
      eyeAt.forEach((p, i) => {
        const blink = Math.sin(t * 0.9 + i * 2.1) > 0.97 ? 0.1 : 1;
        for (const s of [-1, 1]) em.compose(V3(g.position.x + p.x + s * 0.03, p.y, z + p.z), new THREE.Quaternion(), V3(1, blink, 1)), eyeIm.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), em);
      });
      eyeIm.instanceMatrix.needsUpdate = true;
      const k = now - rt;
      const amp = k >= 0 && k < 2 ? Math.exp(-k * 2) : 0;
      rattleG.position.x = amp * 0.015 * Math.sin(t * 70);
      rattleG.rotation.z = amp * 0.006 * Math.sin(t * 55);
    });
    eyeIm.computeBoundingSphere();
    proxy(g, new THREE.BoxGeometry(W, y1 - y0 + 0.6, 0.15), 0, (y0 + y1) / 2 + 0.2, 0.05);
    interactables.push({
      object: g, activate(fx) {
        rt = now;
        const at = toWorld(V3(g.position.x, 1.5, z));
        fx.sound('crank', at);
        window.setTimeout(() => fx.sound('thunderlet', at), 300);
        fx.toast('The chains clank — and something on the other side growls back.', 'rgba(255,120,90,0.9)');
      },
    });
    blockers.push({ x0: -XW, x1: -1.75, z0: ZB, z1: z + 0.12 });
  }

  // ---- 6. Book-signing table, banner and the quill ----------------------------------------------------
  {
    const tx0 = -1.8, tx1 = -0.2, tz0 = -5.92, tz1 = -6.58, th = 0.78;
    const tb = new GeometryBucket();
    const txc = (tx0 + tx1) / 2, tzc = (tz0 + tz1) / 2;
    tb.box(dark, tx1 - tx0, 0.05, tz0 - tz1, 0.015, { x: txc, y: FL + th - 0.025, z: tzc });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) tb.add(dark, lathe([[0, 0], [0.035, 0], [0.03, 0.1], [0.045, 0.3], [0.025, 0.6], [0.035, th - 0.05], [0, th - 0.05]], 12), new THREE.Matrix4().makeTranslation(txc + sx * ((tx1 - tx0) / 2 - 0.08), FL, tzc + sz * ((tz0 - tz1) / 2 - 0.08)));
    // tablecloth drape: green velvet with gold fringe, front and sides
    tb.box(clothGreen, tx1 - tx0 + 0.06, 0.012, tz0 - tz1 + 0.06, 0.004, { x: txc, y: FL + th + 0.006, z: tzc });
    tb.box(clothGreen, tx1 - tx0 + 0.06, 0.46, 0.012, 0.004, { x: txc, y: FL + th - 0.23, z: tz0 + 0.03 });
    for (const s of [-1, 1]) tb.box(clothGreen, 0.012, 0.46, tz0 - tz1 + 0.06, 0.004, { x: txc + s * ((tx1 - tx0) / 2 + 0.03), y: FL + th - 0.23, z: tzc });
    for (let x = tx0 - 0.02; x <= tx1 + 0.02; x += 0.04) tb.box(gold, 0.012, 0.05, 0.008, 0.002, { x, y: FL + th - 0.485, z: tz0 + 0.038 });
    // the author's (empty) chair
    const chx = txc, chz = -6.85;
    tb.box(velvetRed, 0.5, 0.08, 0.46, 0.03, { x: chx, y: FL + 0.47, z: chz });
    tb.box(dark, 0.52, 0.06, 0.48, 0.015, { x: chx, y: FL + 0.41, z: chz });
    tb.box(velvetRed, 0.44, 0.62, 0.06, 0.03, { x: chx, y: FL + 0.86, z: chz - 0.21 });
    tb.box(dark, 0.56, 0.08, 0.08, 0.02, { x: chx, y: FL + 1.21, z: chz - 0.22 });
    tb.add(gold, new THREE.SphereGeometry(0.035, 10, 8), new THREE.Matrix4().makeTranslation(chx, FL + 1.28, chz - 0.22));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) tb.box(dark, 0.04, 0.42, 0.04, 0.008, { x: chx + sx * 0.22, y: FL + 0.2, z: chz + sz * 0.2 });
    for (const sx of [-1, 1]) tb.box(dark, 0.04, 0.82, 0.04, 0.008, { x: chx + sx * 0.22, y: FL + 0.83, z: chz - 0.22 });
    // inkpot
    tb.add(black, lathe([[0, 0], [0.04, 0], [0.045, 0.04], [0.02, 0.06], [0.02, 0.07], [0, 0.07]], 14), new THREE.Matrix4().makeTranslation(-0.5, FL + th + 0.012, -6.15));
    staticG.add(tb.build('signing'));
    // display stacks of the (identical) memoir
    const coverMat = new THREE.MeshStandardMaterial({ map: coverTexture(), roughness: 0.45, emissive: 0xffffff, emissiveIntensity: 0.06 });
    coverMat.emissiveMap = coverMat.map;
    const dg = new THREE.BoxGeometry(0.17, 0.034, 0.24);
    { const uv = dg.getAttribute('uv') as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) { const f = Math.floor(i / 4); if (f !== 2) uv.setXY(i, 0.02, 0.5); } }
    const stackIm: THREE.Matrix4[] = [];
    const pyramid = (x: number, z: number, n: number) => {
      for (let l = 0; l < n; l++) for (let i = 0; i < n - l; i++) for (let j = 0; j < 2; j++) {
        stackIm.push(new THREE.Matrix4().compose(V3(x + (i - (n - l - 1) / 2) * 0.18, FL + th + 0.012 + 0.017 + l * 0.034 * 2 + j * 0.034, z), new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), (l + i + j) % 3 === 0 ? 0.05 : -0.03), V3(1, 1, 1)));
      }
    };
    pyramid(-1.38, -6.2, 3);
    // standing copies on little brass stands
    const stand = (x: number, z: number, yaw: number) => stackIm.push(new THREE.Matrix4().compose(V3(x, FL + th + 0.13, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.25, yaw, 0, 'YXZ')), V3(1, 1, 1)));
    stand(-0.86, -6.25, 0.1);
    stand(-0.42, -6.4, -0.2);
    const im = new THREE.InstancedMesh(dg, coverMat, stackIm.length);
    stackIm.forEach((m, i) => im.setMatrixAt(i, m));
    im.name = 'fb:memoir';
    im.computeBoundingSphere();
    staticG.add(im);
    const sb = new GeometryBucket();
    for (const [x, z] of [[-0.86, -6.25], [-0.42, -6.4]] as const) sb.box(brass, 0.14, 0.012, 0.06, 0.004, { x, y: FL + th + 0.018, z: z - 0.02 });
    staticG.add(sb.build('stands'));
    // easel poster at the table's end
    const eb = new GeometryBucket();
    const ex = 0.12, ez = -6.35;
    for (const s of [-1, 1]) eb.box(dark, 0.04, 1.75, 0.04, 0.01, { x: ex + s * 0.3, y: FL + 0.87, z: ez }, new THREE.Euler(-0.1, 0, s * -0.08));
    eb.box(dark, 0.04, 1.6, 0.04, 0.01, { x: ex, y: FL + 0.78, z: ez - 0.25 }, new THREE.Euler(0.25, 0, 0));
    eb.box(dark, 0.7, 0.04, 0.08, 0.01, { x: ex, y: FL + 0.62, z: ez + 0.05 });
    eb.box(gold, 0.66, 0.86, 0.03, 0.01, { x: ex, y: FL + 1.08, z: ez + 0.04 }, new THREE.Euler(-0.1, 0, 0));
    staticG.add(eb.build('easel'));
    const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.8), coverMat);
    poster.position.set(ex, FL + 1.08, ez + 0.058);
    poster.rotation.x = -0.1;
    staticG.add(poster);
    circles.push({ x: ex, z: ez, r: 0.32 });
    blockers.push({ x0: tx0 - 0.08, x1: tx1 + 0.08, z0: -7.15, z1: tz0 + 0.08 });

    // Banner hung from the back balustrade, gently swaying
    const bw = 1.9, bh = 2.0;
    const bannerGeo = new THREE.PlaneGeometry(bw, bh, 16, 12);
    const bannerMat = new THREE.MeshStandardMaterial({ map: bannerTexture(), roughness: 0.85, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0.05 });
    bannerMat.emissiveMap = bannerMat.map;
    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    const bgPos = (bannerGeo.getAttribute('position') as THREE.BufferAttribute);
    const rest = Float32Array.from(bgPos.array as Float32Array);
    const BZ = GZ + 0.2;
    banner.position.set(-0.95, GY + 0.92 - bh / 2, BZ);
    staticG.parent!.add(banner);
    const rod = new GeometryBucket();
    rod.add(brass, new THREE.CylinderGeometry(0.016, 0.016, bw + 0.14, 10).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(-0.95, GY + 0.93, BZ));
    for (const s of [-1, 1]) {
      rod.add(brass, new THREE.SphereGeometry(0.03, 10, 8), new THREE.Matrix4().makeTranslation(-0.95 + s * (bw / 2 + 0.08), GY + 0.93, BZ));
      // arms back to the handrail
      rod.box(brass, 0.02, 0.02, BZ - (GZ - 0.045), 0.004, { x: -0.95 + s * (bw / 2 - 0.1), y: GY + 0.93, z: (BZ + GZ - 0.045) / 2 });
      rod.box(brass, 0.02, 0.06, 0.02, 0.004, { x: -0.95 + s * (bw / 2 - 0.1), y: GY + 0.96, z: GZ - 0.045 });
    }
    staticG.add(rod.build('banner-rod'));
    tickers.push((_dt, t) => {
      for (let i = 0; i < bgPos.count; i++) {
        const x = rest[i * 3], y = rest[i * 3 + 1];
        const f = (bh / 2 - y) / bh; // 0 at the rod, 1 at the hem
        bgPos.setZ(i, f * (0.03 * Math.sin(t * 1.3 + x * 2.2) + 0.02 * Math.sin(t * 2.1 + x * 5)) + 0.015 * Math.sin(x * 9) * f);
      }
      bgPos.needsUpdate = true;
      bannerGeo.computeVertexNormals();
    });

    // The quill (interactable): signs an autograph
    const qg = dyn('quill');
    qg.position.set(-0.5, FL + th + 0.012, -6.15);
    const feather = new THREE.Shape();
    feather.moveTo(0, 0); feather.quadraticCurveTo(0.03, 0.12, 0.012, 0.3); feather.quadraticCurveTo(-0.025, 0.16, 0, 0);
    const qm = mesh(new THREE.ShapeGeometry(feather, 8), M.memo('fb-feather', () => new THREE.MeshStandardMaterial({ color: 0xff5a8a, roughness: 0.6, side: THREE.DoubleSide, emissive: 0x401020, emissiveIntensity: 0.4 })), qg, 0, 0.05, 0);
    qm.rotation.set(0, 0.3, -0.35);
    mesh(new THREE.CylinderGeometry(0.003, 0.002, 0.34, 5).translate(0, 0.17, 0), white, qm, 0.006, -0.02, 0);
    const sheet = mesh(new THREE.PlaneGeometry(0.17, 0.22).rotateX(-Math.PI / 2), cream, qg, -0.25, 0.002, 0.05);
    sheet.rotation.y = 0.12;
    proxy(qg, new THREE.SphereGeometry(0.18, 8, 6), -0.1, 0.12, 0);
    let qt = -10;
    tickers.push(() => {
      const k = now - qt;
      if (k >= 0 && k < 2.4) {
        qm.position.set(-0.25 + 0.06 * Math.sin(k * 9) - 0.02, 0.05 + 0.02 * Math.abs(Math.sin(k * 13)), 0.05 + 0.04 * Math.sin(k * 4));
        qm.rotation.set(0, 0.3, -0.6 + 0.12 * Math.sin(k * 17));
      } else { qm.position.set(0, 0.05, 0); qm.rotation.set(0, 0.3, -0.35); }
    });
    interactables.push({
      object: qg, activate(fx) {
        qt = now;
        const at = toWorld(V3(-0.75, FL + th + 0.15, -6.1));
        fx.sound('swish', at);
        fx.sparkle(at, [C(0xff8ad0), C(0xffd870)], 40, 1.0);
        fx.toast('The quill dashes off a flamboyant autograph: “With warmest regards, A.P.”', 'rgba(255,138,208,0.85)');
      },
    });
  }

  // ---- 7. Flying books circling under the ceiling ----------------------------------------------------
  {
    const N = 18, HW = 0.16, HL = 0.23, HT = 0.008, HP = 0.022;
    const coverG = new THREE.BoxGeometry(HW, HT, HL).translate(HW / 2, -HT / 2, 0);
    const pageG = new THREE.BoxGeometry(HW - 0.012, HP, HL - 0.014).translate(HW / 2 - 0.004, HP / 2, 0);
    // a pale "fanned" page arch on top for the open spread
    const coverIm = new THREE.InstancedMesh(coverG, M.display('leather', 0.25), N * 2);
    const pageIm = new THREE.InstancedMesh(pageG, M.memo('fb-flypages', () => new THREE.MeshStandardMaterial({ color: 0xfff4dc, roughness: 0.8, emissive: 0xffe0a0, emissiveIntensity: 0.25 })), N * 2);
    coverIm.name = 'fb:flying-covers'; pageIm.name = 'fb:flying-pages';
    const birds = Array.from({ length: N }, (_, i) => ({
      r: rng.range(1.15, 1.75), y: rng.range(4.95, 6.35), a0: (i / N) * Math.PI * 2 + rng.range(-0.15, 0.15),
      w: rng.range(0.22, 0.3), ph: rng.range(0, 6.28), fs: rng.range(5, 7.5), c: rng.pick(BIND).clone().multiplyScalar(1.15),
    }));
    birds.forEach((bd, i) => { coverIm.setColorAt(i * 2, bd.c); coverIm.setColorAt(i * 2 + 1, bd.c); pageIm.setColorAt(i * 2, C(0xffffff)); pageIm.setColorAt(i * 2 + 1, C(0xffffff)); });
    const m = new THREE.Matrix4(), h = new THREE.Matrix4(), tmp = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const mirror = new THREE.Matrix4().makeRotationY(Math.PI);
    tickers.push((_dt, t) => {
      birds.forEach((bd, i) => {
        const a = bd.a0 + t * bd.w;
        const x = CC.x + Math.cos(a) * bd.r, z = CC.y + Math.sin(a) * bd.r, y = bd.y + 0.12 * Math.sin(t * 1.1 + bd.ph);
        e.set(0.12 * Math.sin(t * 1.1 + bd.ph + 1), -a, -0.25, 'YXZ'); // bank into the turn
        q.setFromEuler(e);
        m.compose(V3(x, y, z), q, V3(1, 1, 1));
        const flap = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(t * bd.fs + bd.ph));
        h.copy(m).multiply(tmp.makeRotationZ(flap));
        coverIm.setMatrixAt(i * 2, h); pageIm.setMatrixAt(i * 2, h);
        h.copy(m).multiply(mirror).multiply(tmp.makeRotationZ(flap));
        coverIm.setMatrixAt(i * 2 + 1, h); pageIm.setMatrixAt(i * 2 + 1, h);
      });
      coverIm.instanceMatrix.needsUpdate = true; pageIm.instanceMatrix.needsUpdate = true;
    });
    for (const im of [coverIm, pageIm]) { im.boundingSphere = new THREE.Sphere(V3(CC.x, 5.6, CC.y), 2.6); im.frustumCulled = true; group.add(im); }
  }

  // ★ Golden Ducks (they wandered in from the joke shop)
  {
    const duckGeo = duckGeometry();
    const spots: [THREE.Vector3, number][] = [
      [V3(-GE - 0.045, GY + 0.985, -5.05), 1.4],              // on the gallery handrail
      [V3(-2.42, FL + 0.515, -2.98), 0.4],                    // on the armchair cushion
      [towerTop[1].clone(), -0.6],                            // atop the tallest book tower
    ];
    // one instanced draw for all three; each duck keeps its own hit proxy group
    const duckIm = new THREE.InstancedMesh(duckGeo, gold, spots.length);
    duckIm.name = 'fb:golden-ducks';
    duckIm.frustumCulled = false;
    group.add(duckIm);
    const wob = new THREE.Matrix4(), sc = new THREE.Matrix4().makeScale(1.1, 1.1, 1.1), zero = new THREE.Matrix4().makeScale(0, 0, 0);
    spots.forEach(([p, yaw], i) => {
      const g = dyn(`golden-duck-${i}`);
      proxy(g, new THREE.SphereGeometry(0.13, 8, 6), 0.01, 0.08, 0);
      g.position.copy(p);
      g.rotation.y = yaw;
      g.updateMatrix();
      let found = false;
      const place = (t: number) => { duckIm.setMatrixAt(i, found ? zero : wob.makeRotationY(0.15 * Math.sin(t * 1.5 + i)).premultiply(g.matrix).multiply(sc)); duckIm.instanceMatrix.needsUpdate = true; };
      place(0);
      tickers.push((_dt, t) => { if (!found) place(t); });
      interactables.push({
        object: g, activate(fx) {
          if (found) return;
          found = true;
          const w = g.getWorldPosition(new THREE.Vector3());
          g.visible = false;
          place(0);
          fx.sparkle(w, [C(0xffc640), C(0xfff0a0), C(0xffffff)], 70, 1.8);
          fx.collect(`fb-duck-${i}`, w);
        },
      });
    });
  }

  // ---- Finish ---------------------------------------------------------------------------------------
  staticG.add(...[...b.build('shell').children]);
  // fold the visible parts of static fixtures (till body, lectern) into the shell merge; their hit proxies stay put
  group.updateMatrixWorld(true);
  for (const name of ['till-baked', 'lectern-baked']) {
    const o = group.getObjectByName(name);
    if (o) for (const c of [...o.children]) if (((c as THREE.Mesh).material as THREE.Material | undefined)?.visible !== false) staticG.attach(c);
  }
  const bakedStatic = mergeStatic(staticG, 'flourish-blotts-interior-static');
  batch.build(staticG);
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.receiveShadow = true;
    m.castShadow = m.parent === bakedStatic && m.material === ceilMat;
  });

  const animators: Animator[] = [{ update(dt, t) { now = t; for (const f of tickers) f(dt, t); } }];
  return {
    group,
    room: {
      floor: FL,
      ceiling: CY,
      rects: [{ x0: -XW, x1: XW, z0: ZB, z1: ZP }, { x0: -VX, x1: VX, z0: ZP - 0.05, z1: ZF }, { x0: -0.75, x1: 0.75, z0: 0.02, z1: 0.75 }],
      doorRects: [{ x0: -0.5, x1: 0.5, z0: ZF - 0.05, z1: 0.05 }],
      blockers: [
        ...blockers,
        { x0: -XW, x1: -XW + SD + 0.06, z0: ZB, z1: ZP }, { x0: XW - SD - 0.06, x1: XW, z0: ZB, z1: ZP },
        { x0: -XW, x1: XW, z0: ZB, z1: ZB + SD + 0.06 },
        { x0: -XW, x1: -VX - 0.02, z0: ZP - SD - 0.06, z1: ZP }, { x0: VX + 0.02, x1: XW, z0: ZP - 0.42, z1: ZP },
      ],
      circles,
    },
    interactables,
    lights,
    animators,
    door: { center: V3(0, FL, 0.1), leaves: doorLeaves },
    collectibles: 3,
  };
}
