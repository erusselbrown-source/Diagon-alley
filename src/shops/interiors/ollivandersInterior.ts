/**
 * The walk-in shop floor of Ollivanders.
 *
 * Shop-local metres: party-wall linings at x = ±1.865, facade inside face
 * z = −0.335, back wall z = −7.665, floor 0.32, ceiling 3.6. The door sits
 * off-centre (x ≈ 1.21); a narrow entry passage runs from it past a solid
 * partition that hides the bay-window diorama, then opens into the shop.
 *
 *   front   waiting corner (spindly chair, towers of boxes on the floor)
 *   middle  the worn counter: brass-bound ledger, desk lamp, inkwell, a
 *           self-measuring tape and an open box on tissue ("try a wand")
 *   back    a double-sided stack between two narrow aisles that recede
 *           into warm shadow, the rolling library ladder on the right wall
 *
 * Every wall is floor-to-ceiling shelving packed end-on with ~10 000 narrow
 * wand boxes (one InstancedMesh, plus one for their handwritten labels drawn
 * from a procedural 8×8 atlas). Dust motes drift in a shaft of light from the
 * transom over the door.
 *
 * Things to do (cast at them with the wand):
 *  1  Door bell — rings (it also swings whenever the door opens)
 *  2  Library ladder — rolls along its brass rail
 *  3  Any shelf — a box slides out and flips open (sparkles, chime), and a
 *     few neighbours tumble to the floor, then float back home
 *  4  Measuring tape — measures you by itself
 *  5  The open box on the counter — try a wand: golden success or a mishap
 *  ★  Two Golden Ducks hidden in the shop
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GeometryBucket, PROFILES, extrudeProfile, mergeStatic, normalizeForMerge, type Animator, type Kit } from '../../architecture/kit';
import { SeededRandom } from '../../core/random';
import type { Circle, Interactable, InteractionFx, LocalLight, Rect, ShopInterior } from '../interior';

const FL = 0.32, CY = 3.6;
const WALL_IN = 0.035;
const XI = 1.9 - WALL_IN;     // party-wall lining faces (±)
const ZFR = -0.3 - WALL_IN;   // facade inside face
const ZBK = -7.7 + WALL_IN;   // back wall lining
const ZP = -2.13;             // room face of the window partition
const VX = 0.5;               // entry-passage partition (x)
const TOP = 3.3;              // shelving height (top of the carcass)
const ROW = 0.42;             // shelf pitch
const BOX_W = 0.074;          // column pitch of boxes (end-on)
const BOX_H = 0.0515;         // stacking pitch

// Counter, central stack, ladder
const CT = { x0: -1.505, x1: 0.3, z0: -4.05, z1: -3.55, h: 0.98 };
const STK = { x: 0.3, z0: -6.6, z1: -4.8, top: 3.15 };
const LAD = { rail: 1.495, y: 3.12, foot: 1.075, z0: -2.85, z1: -6.95, w: 0.46 };

const V3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const C = (hex: number) => new THREE.Color(hex);
const lathe = (pts: number[][], seg = 16) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const smooth = (x: number) => { const k = THREE.MathUtils.clamp(x, 0, 1); return k * k * (3 - 2 * k); };

/** Jewel-tone box board, cardboard and ebony (warm and cheerful even when dusty). */
const BOX_COLS = [0x6a1c26, 0x18402f, 0x1e2f58, 0x40214f, 0x7a5a32, 0x231c18, 0x8a7656, 0x4e2e1a, 0x5a1430, 0x1c4a4c, 0x2e2846, 0x8a6424, 0x36421f, 0x3a2a20, 0x5a3a28, 0x2a2220];
const WOODS = ['Rowan', 'Holly', 'Hornbeam', 'Walnut', 'Cherry', 'Elm', 'Larch', 'Hazel', 'Blackthorn', 'Applewood', 'Pear', 'Willow', 'Cedar', 'Fir', 'Ash', 'Vine', 'Maple', 'Alder', 'Beech', 'Sycamore'];
const CORES = ['unicorn hair', 'dragon heartstring', 'phoenix feather'];
const FLEX = ['pleasantly supple', 'quite springy', 'unyielding', 'a touch whippy', 'surprisingly swishy', 'brittle when cross', 'reassuringly firm'];
const LENGTHS = ['9', '9½', '10', '10¼', '10¾', '11', '11½', '12', '12¾', '13', '13½', '14'];
const WAND_WOOD = [0x6a4028, 0x3a2418, 0x9a6a40, 0xc8a070, 0x4a2a20, 0x7a5030, 0x2a1a14, 0xb08050];
const SUCCESS = [
  'A warm rush runs up your arm. This one rather likes you.',
  'Golden sparks! The wand seems to have made up its mind.',
  'The whole shop sighs with relief. A perfect match.',
];
const MISHAP = [
  'Not that one! Definitely not that one.',
  'The wand sulks — and the shelves empty themselves at you.',
  'Hmm. Perhaps something a little less… enthusiastic.',
];
const MEASURES = ['shoulder to fingertip', 'wrist to elbow', 'around the head', 'knee to ankle', 'ear to ear (twice, to be sure)', 'elbow to armpit'];

// ---------------------------------------------------------------------------
// Procedural canvas textures (tileable where they repeat)
// ---------------------------------------------------------------------------

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}
function tex(c: HTMLCanvasElement, repeat = true, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Worn honey-oak floorboards running into the shop; one repeat = 1.6 m square (10 boards). */
function floorboards(seed: string): { map: THREE.CanvasTexture; rough: THREE.CanvasTexture } {
  const S = 512, N = 10, BW = S / N, rng = new SeededRandom(seed);
  const [c, g] = canvas(S, S);
  const [rc, rg] = canvas(S, S);
  for (let i = 0; i < N; i++) {
    const x0 = i * BW;
    // two or three planks per board column, butt joints wrapped vertically
    const joints = [rng.range(0, S)];
    if (rng.chance(0.6)) joints.push((joints[0] + rng.range(S * 0.35, S * 0.65)) % S);
    const segs = joints.sort((a, b) => a - b);
    for (let k = 0; k < segs.length; k++) {
      const y0 = segs[k], y1 = k + 1 < segs.length ? segs[k + 1] : segs[0] + S;
      const h = 24 + rng.range(-6, 6), l = 30 + rng.range(-7, 6), s = 52 + rng.range(-8, 8);
      g.fillStyle = `hsl(${h},${s}%,${l}%)`;
      for (const dy of [0, -S]) g.fillRect(x0, y0 + dy, BW, y1 - y0);
      rg.fillStyle = `rgb(255,${Math.round(255 * rng.range(0.5, 0.68))},0)`;
      for (const dy of [0, -S]) rg.fillRect(x0, y0 + dy, BW, y1 - y0);
      // grain: wavy lines, periodic in y
      for (let j = 0; j < 9; j++) {
        const gx = x0 + rng.range(3, BW - 3), amp = rng.range(0.6, 2.4), f = rng.int(1, 4), ph = rng.range(0, 6.28);
        g.strokeStyle = rng.chance(0.5) ? `rgba(40,18,6,${rng.range(0.12, 0.3)})` : `rgba(255,214,150,${rng.range(0.05, 0.12)})`;
        g.lineWidth = rng.range(0.6, 1.6);
        g.beginPath();
        for (let y = 0; y <= S; y += 8) { const xx = gx + amp * Math.sin((y / S) * Math.PI * 2 * f + ph); if (y === 0) g.moveTo(xx, y); else g.lineTo(xx, y); }
        g.stroke();
      }
      // knots
      if (rng.chance(0.5)) {
        const kx = x0 + rng.range(10, BW - 10), ky = rng.range(0, S);
        g.fillStyle = 'rgba(50,22,8,0.45)';
        for (const dy of [0, S, -S]) { g.beginPath(); g.ellipse(kx, ky + dy, 3.5, 6, 0, 0, Math.PI * 2); g.fill(); }
      }
      // joint + nails
      g.fillStyle = 'rgba(20,8,2,0.85)';
      g.fillRect(x0, y0 - 1, BW, 2);
      g.fillStyle = 'rgba(30,24,20,0.9)';
      for (const nx of [x0 + 7, x0 + BW - 7]) { g.beginPath(); g.arc(nx, (y0 + 6) % S, 1.6, 0, Math.PI * 2); g.fill(); }
    }
    g.fillStyle = 'rgba(16,6,2,0.9)';
    g.fillRect(x0 - 1, 0, 2, S);
    rg.fillStyle = 'rgb(255,250,0)';
    rg.fillRect(x0 - 1, 0, 2, S);
  }
  // dust & scuffs
  for (let i = 0; i < 520; i++) {
    const x = rng.range(0, S), y = rng.range(0, S), r = rng.range(0.6, 3.2);
    g.fillStyle = rng.chance(0.7) ? `rgba(220,190,140,${rng.range(0.03, 0.09)})` : `rgba(25,10,4,${rng.range(0.05, 0.14)})`;
    for (const [dx, dy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) { g.beginPath(); g.arc(x + dx, y + dy, r, 0, Math.PI * 2); g.fill(); }
  }
  return { map: tex(c), rough: tex(rc, true, false) };
}

/** 8×8 atlas of handwritten box-end labels (cell 128×64), aged paper, sepia ink. */
function labelAtlas(seed: string): THREE.CanvasTexture {
  const CW = 128, CH = 64, rng = new SeededRandom(seed);
  const [c, g] = canvas(CW * 8, CH * 8);
  const papers = ['#c8b48e', '#bca47a', '#d2c098', '#b09a70', '#c4b69a', '#ccb08a', '#a8987a', '#c6b47e'];
  const inks = ['rgba(52,30,14,0.92)', 'rgba(30,24,40,0.9)', 'rgba(70,40,20,0.85)', 'rgba(30,40,80,0.8)', 'rgba(90,30,20,0.85)'];
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    const x = i * CW, y = j * CH;
    // backing board around the label (the box end shows a little round it)
    g.fillStyle = '#7a6448';
    g.fillRect(x, y, CW, CH);
    g.save();
    g.translate(x + CW / 2, y + CH / 2);
    g.rotate(rng.range(-0.04, 0.04));
    g.fillStyle = rng.pick(papers);
    g.fillRect(-CW / 2 + 5, -CH / 2 + 5, CW - 10, CH - 10);
    // foxing and edge wear
    for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(150,100,40,${rng.range(0.04, 0.16)})`; g.beginPath(); g.arc(rng.range(-CW / 2, CW / 2), rng.range(-CH / 2, CH / 2), rng.range(1, 6), 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = 'rgba(120,80,40,0.35)'; g.lineWidth = 1.5; g.strokeRect(-CW / 2 + 9, -CH / 2 + 9, CW - 18, CH - 18);
    const ink = rng.pick(inks);
    g.fillStyle = ink; g.strokeStyle = ink;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `italic ${rng.int(19, 23)}px Georgia, 'Times New Roman', serif`;
    g.fillText(`${rng.pick(WOODS)} ${rng.pick(LENGTHS)}`, rng.range(-3, 3), -7);
    // a scribbled second line (core / number), handwriting squiggle
    g.lineWidth = 1.3;
    g.beginPath();
    let sx = -CW / 2 + 22 + rng.range(0, 10);
    g.moveTo(sx, 14);
    while (sx < CW / 2 - 24) { sx += rng.range(4, 9); g.quadraticCurveTo(sx - 3, 14 + rng.range(-7, 5), sx, 14 + rng.range(-2, 3)); }
    g.stroke();
    if (rng.chance(0.5)) { g.font = `italic 12px Georgia, serif`; g.fillText(`No. ${rng.int(100, 9999)}`, CW / 2 - 30, 16); }
    g.restore();
  }
  const t = tex(c, false);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

/** Ledger pages: ruled columns, a hand of tiny scribbled entries, the odd blot. */
function ledgerTexture(): THREE.CanvasTexture {
  const W = 512, H = 360, rng = new SeededRandom('olli-ledger');
  const [c, g] = canvas(W, H);
  const grad = g.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, '#d8c49a'); grad.addColorStop(0.46, '#f2e6c8'); grad.addColorStop(0.5, '#b8a27a'); grad.addColorStop(0.54, '#f2e6c8'); grad.addColorStop(1, '#d8c49a');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  for (const px of [0, W / 2]) {
    g.strokeStyle = 'rgba(150,60,50,0.45)'; g.lineWidth = 1;
    for (const cx of [px + 34, px + 190]) { g.beginPath(); g.moveTo(cx, 20); g.lineTo(cx, H - 16); g.stroke(); }
    g.strokeStyle = 'rgba(70,90,140,0.25)';
    for (let y = 36; y < H - 16; y += 15) { g.beginPath(); g.moveTo(px + 14, y); g.lineTo(px + W / 2 - 14, y); g.stroke(); }
    g.strokeStyle = 'rgba(40,24,12,0.85)'; g.lineWidth = 1.1;
    for (let y = 33; y < H - 22; y += 15) {
      if (rng.chance(0.08)) continue;
      let x = px + 40;
      const end = px + 40 + rng.range(60, 140);
      g.beginPath(); g.moveTo(x, y);
      while (x < end) { x += rng.range(3, 7); g.quadraticCurveTo(x - 2, y + rng.range(-5, 3), x, y + rng.range(-1, 1.5)); }
      g.stroke();
      g.font = 'italic 10px Georgia, serif'; g.fillStyle = 'rgba(40,24,12,0.8)';
      g.fillText(`${rng.int(1, 31)}/${rng.int(1, 12)}`, px + 16, y + 1);
      g.fillText(`${rng.int(7, 21)} g.`, px + 200, y + 1);
    }
  }
  g.fillStyle = 'rgba(20,10,30,0.55)';
  g.beginPath(); g.ellipse(W * 0.72, H * 0.62, 9, 6, 0.4, 0, Math.PI * 2); g.fill();
  return tex(c, false);
}

/** Tailor's tape: aged yellow cloth with inch ticks; u repeats every 4 inches. */
function tapeTexture(): THREE.CanvasTexture {
  const W = 256, H = 32;
  const [c, g] = canvas(W, H);
  g.fillStyle = '#e8c860'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#2a1a10';
  for (let i = 0; i < 32; i++) {
    const x = (i / 32) * W, h = i % 8 === 0 ? 14 : i % 4 === 0 ? 10 : 6;
    g.fillRect(x, 0, 1.5, h); g.fillRect(x, H - h, 1.5, h);
  }
  g.font = 'bold 11px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < 4; i++) g.fillText(String(i + 1), ((i + 0.5) / 4) * W + 32, H / 2);
  g.fillStyle = 'rgba(160,40,30,0.7)'; g.fillRect(W - 3, 0, 3, H);
  return tex(c);
}

/** Corner cobweb: radial threads + spiral from a hub near the top, fading downward. */
function cobwebTexture(): THREE.CanvasTexture {
  const S = 256, rng = new SeededRandom('olli-web');
  const [c, g] = canvas(S, S);
  const cx = S / 2, cy = S * 0.12;
  g.strokeStyle = 'rgba(255,248,236,0.7)';
  const spokes = 13, ang: number[] = [];
  for (let i = 0; i < spokes; i++) ang.push(Math.PI * (i / (spokes - 1)) + rng.range(-0.05, 0.05));
  g.lineWidth = 1.1;
  for (const a of ang) { g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * S, cy + Math.sin(a) * S); g.stroke(); }
  g.lineWidth = 0.8;
  for (let r = 10; r < S * 0.95; r += rng.range(9, 15)) {
    g.beginPath();
    ang.forEach((a, i) => { const rr = r * (1 + 0.06 * Math.sin(i * 2.1)); const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr * 0.95; if (i === 0) g.moveTo(x, y); else g.quadraticCurveTo((x + cx) / 2 + (x - cx) * 0.45, (y + cy) / 2 + (y - cy) * 0.45, x, y); });
    g.stroke();
  }
  // fade the lower edge out
  g.globalCompositeOperation = 'destination-in';
  const fade = g.createRadialGradient(cx, cy, S * 0.25, cx, cy, S * 0.85);
  fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fade; g.fillRect(0, 0, S, S);
  return tex(c, false);
}

/** Soft light-shaft gradient: bright at the source (v = 1), soft side edges. */
function shaftTexture(): THREE.CanvasTexture {
  const W = 64, H = 256;
  const [c, g] = canvas(W, H);
  const img = g.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / (W - 1), v = 1 - y / (H - 1);
    const edge = Math.sin(Math.PI * u) ** 1.6;
    const along = Math.pow(v, 0.7) * (0.35 + 0.65 * smooth((1 - v) * 6)) ;
    const streak = 1;
    const k = Math.max(0, Math.min(1, edge * along * streak));
    const i = (y * W + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = Math.round(255 * k); img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = tex(c, false);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

function dotTexture(): THREE.CanvasTexture {
  const S = 32;
  const [c, g] = canvas(S, S);
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  return tex(c, false);
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

interface Run { len: number; phi: number; m: THREE.Matrix4; q: THREE.Quaternion }
/** A wall run from a to b; local u along it, v into the room (inset from the wall). */
function run(ax: number, az: number, bx: number, bz: number, inset = WALL_IN): Run {
  const d = new THREE.Vector2(bx - ax, bz - az);
  const len = d.length();
  d.normalize();
  const phi = Math.atan2(-d.y, d.x);
  const m = new THREE.Matrix4().makeRotationY(phi).setPosition(ax - d.y * inset, 0, az + d.x * inset);
  return { len, phi, m, q: new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), phi) };
}
const at = (r: Run, u: number, y: number, v: number) => V3(u, y, v).applyMatrix4(r.m);

function tiledPlane(w: number, h: number, tile: number): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * h / tile);
  return g;
}

/** Wand box with a lid lip, unit length along z (+z end carries the label). */
function boxGeometry(): THREE.BufferGeometry {
  return mergeGeometries([
    normalizeForMerge(new THREE.BoxGeometry(0.068, 0.044, 1)),
    normalizeForMerge(new THREE.BoxGeometry(0.072, 0.014, 1.012).translate(0, 0.022, 0)),
  ])!;
}

/** Open tray (bottom + four sides), for boxes that open. Length L along z. */
function trayGeometry(L: number): THREE.BufferGeometry {
  const t = 0.004;
  return mergeGeometries([
    new THREE.BoxGeometry(0.068, t, L).translate(0, -0.022 + t / 2, 0),
    new THREE.BoxGeometry(t, 0.044, L).translate(-0.034 + t / 2, 0, 0),
    new THREE.BoxGeometry(t, 0.044, L).translate(0.034 - t / 2, 0, 0),
    new THREE.BoxGeometry(0.068, 0.044, t).translate(0, 0, -L / 2 + t / 2),
    new THREE.BoxGeometry(0.068, 0.044, t).translate(0, 0, L / 2 - t / 2),
  ].map(normalizeForMerge))!;
}

/** A turned wand lying along +z from the butt (z = 0) to the tip (z = 0.34). */
function wandGeometry(): THREE.BufferGeometry {
  return lathe([[0, 0], [0.0105, 0], [0.012, 0.012], [0.0125, 0.03], [0.0092, 0.04], [0.0112, 0.052], [0.0104, 0.088], [0.0078, 0.097], [0.0074, 0.105], [0.0052, 0.33], [0.0022, 0.34], [0, 0.34]], 10).rotateX(Math.PI / 2);
}

/** Crinkled tissue paper sheet (real normals). */
function tissueGeometry(w: number, l: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, l, 10, 18).rotateX(-Math.PI / 2);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const edge = Math.max(Math.abs(x) / (w / 2), Math.abs(z) / (l / 2));
    p.setY(i, 0.004 * Math.sin(x * 190 + seed) * Math.sin(z * 133 + seed * 2) + 0.012 * edge ** 3);
  }
  g.computeVertexNormals();
  return g;
}

function duckGeometry(): THREE.BufferGeometry {
  return mergeGeometries([
    normalizeForMerge(new THREE.SphereGeometry(0.06, 16, 12).scale(1.25, 0.85, 1).translate(0, 0.05, 0)),
    normalizeForMerge(new THREE.SphereGeometry(0.038, 14, 10).translate(0.045, 0.115, 0)),
    normalizeForMerge(new THREE.ConeGeometry(0.018, 0.045, 10).rotateZ(-Math.PI / 2).scale(1, 0.6, 1).translate(0.095, 0.108, 0)),
    normalizeForMerge(new THREE.ConeGeometry(0.03, 0.05, 10).rotateZ(Math.PI / 2 + 0.6).translate(-0.075, 0.08, 0)),
  ])!;
}

/** Box-end label material: the instance colour's red channel picks the atlas cell (no tint). */
function labelMaterial(atlas: THREE.Texture): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.9 });
  m.name = 'olli-label';
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
#ifdef USE_INSTANCING_COLOR
  { float cell = floor(instanceColor.r * 63.0 + 0.5); vMapUv = (vMapUv + vec2(mod(cell, 8.0), floor(cell / 8.0))) / 8.0; }
#else
  vMapUv = vMapUv / 8.0;
#endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '');
  };
  m.customProgramCacheKey = () => 'olli-label';
  return m;
}

// ---------------------------------------------------------------------------

interface Slot {
  p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3;
  out: THREE.Vector3; col: THREE.Color;
  body: number; label: number; L: number;
  pick: boolean; busy: boolean; run: number; u: number;
}

interface Flyer {
  slot: number; state: 'fly' | 'rest' | 'home' | 'off';
  p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; w: THREE.Vector3;
  t: number; from: THREE.Vector3; fromQ: THREE.Quaternion; flat: THREE.Quaternion;
}

export function buildOllivandersInterior(kit: Kit, rng: SeededRandom, door: { x: number; leaves: THREE.Object3D[] }): ShopInterior {
  const M = kit.mats;
  const DX = door.x;
  const group = new THREE.Group();
  group.name = 'ollivanders-interior';
  group.userData.keep = true;
  const staticG = new THREE.Group();
  staticG.name = 'interior-static';
  group.add(staticG);
  const b = new GeometryBucket();
  const interactables: Interactable[] = [];
  const lights: LocalLight[] = [];
  const blockers: Rect[] = [];
  const circles: Circle[] = [];
  const tickers: ((dt: number, t: number) => void)[] = [];
  let now = 0;
  let fxLast: InteractionFx | null = null;
  const camLocal = V3(0, 2, 2);
  const toWorld = (p: THREE.Vector3) => p.clone().applyMatrix4(group.matrixWorld);
  const toLocal = (p: THREE.Vector3) => p.clone().applyMatrix4(new THREE.Matrix4().copy(group.matrixWorld).invert());

  // ---- Materials --------------------------------------------------------------------
  const brass = M.get('brass'), iron = M.get('iron'), leather = M.get('leather');
  const shelfWood = M.tinted('oak', 0xa06a48, 'olli-shelf');
  const darkWood = M.tinted('oak', 0x7a5640, 'olli-dark');
  const counterWood = M.tinted('oak', 0xd09868, 'olli-counter');
  const plaster = M.tinted('plaster', 0xc8a888, 'olli-plaster');
  const velvet = M.tinted('velvet', new THREE.Color(1.9, 1.5, 1.9), 'olli-velvet');
  const floorTex = floorboards('olli-floor');
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTex.map, roughnessMap: floorTex.rough, roughness: 1, metalness: 0 });
  floorMat.name = 'olli-floor';
  const flat = (hex: number, rough = 0.7) => M.memo(`olli-flat-${hex}-${rough}`, () => new THREE.MeshStandardMaterial({ color: hex, roughness: rough })) as THREE.MeshStandardMaterial;
  const gold = M.memo('olli-gold', () => new THREE.MeshStandardMaterial({ color: 0xffc640, metalness: 1, roughness: 0.28, emissive: 0x6a4200, emissiveIntensity: 0.22 }));
  const paperWhite = flat(0xf4eee2, 0.9);
  const boxBase = M.memo('olli-box-base', () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 }));
  const boxMat = M.displayFrom('olli-box', boxBase, 0.1);
  const atlas = labelAtlas('olli-labels');
  const labelMat = labelMaterial(atlas);
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });

  // ---- Shell: floor, ceiling, linings, partitions ------------------------------------------
  {
    const fw = XI * 2, fd = ZFR - ZBK;
    const fg = new THREE.PlaneGeometry(fw, fd).rotateX(-Math.PI / 2);
    const uv = fg.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * fw / 1.6, uv.getY(i) * fd / 1.6);
    b.add(floorMat, fg, new THREE.Matrix4().makeTranslation(0, FL, (ZFR + ZBK) / 2));
    // threshold strip in the door's wall opening (just under the stone sill)
    const tg = new THREE.PlaneGeometry(1.0, 0.16).rotateX(-Math.PI / 2);
    b.add(floorMat, tg, new THREE.Matrix4().makeTranslation(DX, FL - 0.003, ZFR + 0.08));
    b.box(darkWood, fw, 0.1, fd, 0.01, { x: 0, y: FL - 0.055, z: (ZFR + ZBK) / 2 });
    // ceiling boards and beams, slab above (keeps moonlight out)
    const cg = tiledPlane(fw, fd, 1.4).rotateX(Math.PI / 2);
    b.add(darkWood, cg, new THREE.Matrix4().makeTranslation(0, CY, (ZFR + ZBK) / 2));
    b.box(darkWood, fw + 0.06, 0.1, fd + 0.06, 0.01, { x: 0, y: CY + 0.055, z: (ZFR + ZBK) / 2 });
    for (let z = ZBK + 0.75; z < ZFR - 0.3; z += 1.3) b.box(darkWood, fw, 0.17, 0.15, 0.02, { x: 0, y: CY - 0.085, z });
    // plaster linings (behind the shelving; seen above it and in the entry)
    const lining = (r: Run, u0: number, u1: number, y0: number, y1: number) => {
      const g = tiledPlane(u1 - u0, y1 - y0, 1.2);
      b.add(plaster, g, new THREE.Matrix4().makeTranslation((u0 + u1) / 2, (y0 + y1) / 2, 0.002).premultiply(r.m));
    };
    const rl = run(-1.9, -0.3, -1.9, -7.7), rb = run(-1.9, -7.7, 1.9, -7.7), rr = run(1.9, -7.7, 1.9, -0.3), rf = run(1.9, -0.3, VX, -0.3);
    lining(rl, 1.8, rl.len, FL, CY);
    lining(rb, 0, rb.len, FL, CY);
    lining(rr, 0, rr.len, FL, CY);
    // facade inside face around the door opening
    const hole0 = 1.9 - (DX + 0.5), hole1 = 1.9 - (DX - 0.5);
    lining(rf, 0, hole0, FL, CY);
    lining(rf, hole1, rf.len, FL, CY);
    lining(rf, hole0, hole1, FL + 2.7, CY);
    // door casing (architrave) on the inside
    b.box(shelfWood, 0.08, 2.72, 0.04, 0.01, { x: DX - 0.54, y: FL + 1.36, z: ZFR - 0.02 });
    b.box(shelfWood, 0.08, 2.72, 0.04, 0.01, { x: DX + 0.54, y: FL + 1.36, z: ZFR - 0.02 });
    b.box(shelfWood, 1.16, 0.1, 0.05, 0.012, { x: DX, y: FL + 2.75, z: ZFR - 0.025 });
    // partitions: behind the window diorama (z) and along the entry passage (x)
    b.box(darkWood, XI + VX + 0.04, CY - FL, 0.08, 0.01, { x: (VX - XI) / 2 + 0.02, y: (FL + CY) / 2, z: ZP + 0.04 });
    b.box(darkWood, 0.08, CY - FL, ZFR - ZP, 0.01, { x: VX - 0.04, y: (FL + CY) / 2, z: (ZFR + ZP) / 2 });
    // entry-passage wainscot on both sides (in front of the shelving)
    for (const [x, dir] of [[VX, 1], [XI, -1]] as const) {
      b.box(shelfWood, 0.03, 1.0, -0.85 - ZFR, 0.008, { x: x + dir * 0.015, y: FL + 0.5, z: (ZFR - 0.85) / 2 });
      for (let z = ZFR - 0.12; z > -0.8; z -= 0.26) b.box(shelfWood, 0.02, 0.6, 0.18, 0.006, { x: x + dir * 0.035, y: FL + 0.52, z: z - 0.09 });
      b.box(shelfWood, 0.05, 0.06, -0.85 - ZFR, 0.01, { x: x + dir * 0.025, y: FL + 1.02, z: (ZFR - 0.85) / 2 });
      b.box(shelfWood, 0.04, 0.14, -0.85 - ZFR, 0.008, { x: x + dir * 0.02, y: FL + 0.07, z: (ZFR - 0.85) / 2 });
    }
    // cornice round the ceiling
    for (const r of [rl, rb, rr]) b.add(shelfWood, extrudeProfile(PROFILES.cornice(0.09), r.len), new THREE.Matrix4().makeTranslation(0, CY - 0.1, 0).premultiply(r.m));
  }

  // ---- Wand-box stock ---------------------------------------------------------------------
  const slots: Slot[] = [];
  const bodyM: THREE.Matrix4[] = [], bodyC: THREE.Color[] = [];
  const labM: THREE.Matrix4[] = [], labC: THREE.Color[] = [];
  const tmpM = new THREE.Matrix4();
  const labelOffset = (L: number) => new THREE.Matrix4().makeTranslation(0, -0.004, 0.5 + 0.0012 / L);
  const boxColour = () => {
    const c = C(rng.pick(BOX_COLS)).multiplyScalar(rng.range(0.8, 1.15));
    return c.lerp(C(0x9a8a70), rng.range(0, 0.35) ** 2); // dust
  };
  const addBox = (p: THREE.Vector3, q: THREE.Quaternion, L: number, col: THREE.Color, label: boolean, extra: Partial<Slot> = {}): Slot => {
    const s = V3(1, 1, L);
    const m = new THREE.Matrix4().compose(p, q, s);
    bodyM.push(m); bodyC.push(col);
    let li = -1;
    if (label) {
      li = labM.length;
      labM.push(m.clone().multiply(labelOffset(L)).multiply(tmpM.makeScale(1, 1, 1 / L)));
      labC.push(new THREE.Color(rng.int(0, 63) / 63, 0, 0));
    }
    const slot: Slot = { p: p.clone(), q: q.clone(), s, out: V3(0, 0, 1).applyQuaternion(q), col, body: bodyM.length - 1, label: li, L, pick: false, busy: false, run: -1, u: 0, ...extra };
    slots.push(slot);
    return slot;
  };

  const proxies = new THREE.Group();
  proxies.name = 'shelf-proxies';
  group.add(proxies);
  const runs: Run[] = [];
  const reserve: { run: number; u: number; y: number }[] = [];

  /** Shelving along run r (u0..u1), depth d, carcass to `top`; stocked end-on with boxes. */
  const shelving = (r: Run, u0: number, u1: number, d: number, top: number, o: { pick?: boolean; ends?: [boolean, boolean]; topClutter?: boolean } = {}) => {
    const ri = runs.push(r) - 1;
    const sb = new GeometryBucket();
    const L = u1 - u0;
    sb.box(shelfWood, L, top - FL, 0.02, 0.004, { x: u0 + L / 2, y: (FL + top) / 2, z: 0.012 });
    sb.box(darkWood, L, 0.12, d - 0.02, 0.01, { x: u0 + L / 2, y: FL + 0.06, z: (d - 0.02) / 2 });
    sb.box(shelfWood, L + 0.04, 0.05, d + 0.04, 0.012, { x: u0 + L / 2, y: top + 0.025, z: d / 2 + 0.01 });
    sb.add(shelfWood, extrudeProfile(PROFILES.cornice(0.07), L + 0.04), new THREE.Matrix4().makeTranslation(u0 - 0.02, top - 0.05, d + 0.03));
    const nBays = Math.max(1, Math.round(L / 0.86));
    const ups: number[] = [];
    for (let i = 0; i <= nBays; i++) ups.push(u0 + (L * i) / nBays);
    ups.forEach((u, i) => {
      const end = i === 0 || i === nBays;
      const w = end ? 0.04 : 0.032;
      const uu = i === 0 ? u + w / 2 : i === nBays ? u - w / 2 : u;
      if (end && o.ends && !o.ends[i === 0 ? 0 : 1]) return;
      sb.box(shelfWood, w, top - FL, d, 0.008, { x: uu, y: (FL + top) / 2, z: d / 2 });
      sb.box(shelfWood, w + 0.012, top - FL - 0.2, 0.014, 0.004, { x: uu, y: (FL + top) / 2 + 0.04, z: d + 0.004 });
    });
    const rows: number[] = [];
    for (let y = FL + 0.12; y + ROW <= top - 0.02; y += ROW) rows.push(y);
    for (const y of rows) {
      sb.box(shelfWood, L, 0.022, d, 0.005, { x: u0 + L / 2, y: y + 0.011, z: d / 2 });
      sb.box(shelfWood, L, 0.032, 0.014, 0.004, { x: u0 + L / 2, y: y + 0.006, z: d + 0.004 });
    }
    // stock
    const bl = d - 0.045;
    for (let k = 0; k < nBays; k++) {
      const a = ups[k] + 0.022, e = ups[k + 1] - 0.022;
      const n = Math.floor((e - a) / BOX_W);
      const pitch = (e - a) / n;
      rows.forEach((y, ri2) => {
        const shelfTop = y + 0.022;
        const layers = Math.floor((ROW - 0.03) / BOX_H);
        for (let c = 0; c < n; c++) {
          const u = a + pitch * (c + 0.5);
          if (reserve.some((q) => q.run === ri && Math.abs(q.u - u) < 0.16 && Math.abs(q.y - shelfTop) < 0.05)) continue;
          if (rng.chance(0.035)) continue; // the odd empty pigeonhole
          const h = layers - (rng.chance(0.3) ? rng.int(1, 3) : 0);
          for (let l = 0; l < h; l++) {
            const out = rng.chance(0.06) ? rng.range(0.03, 0.12) : rng.range(0, 0.01);
            const yaw = rng.range(-0.025, 0.025), roll = l === h - 1 ? rng.range(-0.03, 0.03) : rng.range(-0.008, 0.008);
            const p = at(r, u + rng.range(-0.003, 0.003), shelfTop + 0.0225 + l * BOX_H, d - 0.012 - bl / 2 + out);
            const q = r.q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, roll)));
            const yy = shelfTop + l * BOX_H;
            addBox(p, q, bl, boxColour(), rng.chance(0.5), { pick: (o.pick ?? true) && out < 0.02 && yy > FL + 0.3 && yy < 2.75, run: ri, u });
          }
        }
        void ri2;
      });
    }
    // piles of boxes lying on top of the carcass
    if (o.topClutter !== false) {
      for (let u = u0 + 0.25; u < u1 - 0.3; u += rng.range(0.5, 1.1)) {
        const n = rng.int(1, 5), yaw0 = rng.range(-0.3, 0.3);
        for (let l = 0; l < n; l++) {
          const q = r.q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2 + yaw0 + rng.range(-0.15, 0.15), 0)));
          addBox(at(r, u + rng.range(-0.02, 0.02), top + 0.05 + 0.0225 + l * BOX_H, d * 0.5), q, 0.32, boxColour(), false);
        }
      }
    }
    const g = sb.build('shelving');
    g.applyMatrix4(r.m);
    staticG.add(g);
    // invisible face for the wand
    const pg = new THREE.Mesh(new THREE.PlaneGeometry(L, top - FL - 0.15), proxyMat);
    pg.position.copy(at(r, u0 + L / 2, (FL + top) / 2 + 0.05, d + 0.02));
    pg.quaternion.copy(r.q);
    proxies.add(pg);
  };

  // Hidden-duck pigeonhole on the back wall (reserved before stocking)
  const rBack = run(-1.9, -7.7, 1.9, -7.7);
  const duckRow = FL + 0.12 + ROW * 5 + 0.022;
  reserve.push({ run: 1, u: 3.0, y: duckRow });

  const rLeft = run(-1.9, ZP, -1.9, -7.7);
  shelving(rLeft, 0, rLeft.len, 0.36, TOP);                                          // 0
  shelving(rBack, 0.395, 3.8 - 0.355, 0.36, TOP, { ends: [false, false] });         // 1
  const rRight = run(1.9, -7.7, 1.9, -0.3);
  shelving(rRight, 0, 7.7 - 0.85, 0.32, TOP);                                        // 2
  const rPartB = run(VX, ZP, -1.9, ZP, 0);
  shelving(rPartB, 0, VX + 1.505, 0.36, TOP, { ends: [true, false] });               // 3
  const rPartA = run(VX, -0.3, VX, ZP, 0);
  shelving(rPartA, 0.55, ZP * -1 - 0.3, 0.22, TOP, { pick: false, ends: [true, false] }); // 4
  const rStkW = run(-0.02, STK.z0, -0.02, STK.z1, 0);
  shelving(rStkW, 0, STK.z1 - STK.z0, 0.28, STK.top);                                // 5
  const rStkE = run(0.02, STK.z1, 0.02, STK.z0, 0);
  shelving(rStkE, 0, STK.z1 - STK.z0, 0.28, STK.top);                                // 6
  // carved end panels on the stack
  for (const z of [STK.z1, STK.z0]) {
    const s = Math.sign(z - (STK.z0 + STK.z1) / 2);
    b.box(shelfWood, 0.64, STK.top - FL + 0.02, 0.03, 0.01, { x: 0, y: (FL + STK.top) / 2, z: z + s * 0.015 });
    b.box(shelfWood, 0.46, 1.1, 0.02, 0.01, { x: 0, y: FL + 1.95, z: z + s * 0.035 });
    b.box(shelfWood, 0.46, 0.9, 0.02, 0.01, { x: 0, y: FL + 0.65, z: z + s * 0.035 });
  }
  blockers.push(
    { x0: -XI, x1: -1.48, z0: ZBK, z1: ZP },
    { x0: -XI, x1: XI, z0: ZBK, z1: ZBK + 0.38 },
    { x0: XI - 0.34, x1: XI, z0: ZBK, z1: -0.85 },
    { x0: -XI, x1: VX, z0: ZP - 0.38, z1: ZP },
    { x0: VX - 0.1, x1: VX + 0.24, z0: ZP, z1: -0.85 },
    { x0: -STK.x - 0.01, x1: STK.x + 0.01, z0: STK.z0 - 0.02, z1: STK.z1 + 0.02 },
  );

  // Floor towers of boxes (lying flat, gently leaning)
  const tower = (x: number, z: number, n: number, yaw: number, cols = 1) => {
    for (let c = 0; c < cols; c++) {
      let ox = 0, lean = 0, yw = yaw;
      const h = n + rng.int(-3, 3);
      for (let l = 0; l < h; l++) {
        lean += rng.range(-0.0015, 0.0025);
        ox += lean;
        yw += rng.range(-0.06, 0.06);
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yw, 0));
        const off = V3((c - (cols - 1) / 2) * 0.078 + ox, 0, 0).applyAxisAngle(V3(0, 1, 0), yaw);
        addBox(V3(x + off.x, FL + 0.0225 + l * BOX_H, z + off.z), q, 0.32, boxColour(), rng.chance(0.6));
      }
    }
    circles.push({ x, z, r: 0.2 + cols * 0.04 });
  };
  tower(-1.3, -3.3, 14, 0.25, 2);
  tower(-0.38, -2.78, 22, -0.4, 1);
  tower(-0.12, -2.72, 11, 0.9, 2);
  tower(-1.28, -6.98, 25, 0.1, 2);
  tower(-0.88, -7.08, 16, -0.6, 1);

  // ---- Counter ------------------------------------------------------------------------------
  const ctTop = FL + CT.h;
  {
    const cb = new GeometryBucket();
    const w = CT.x1 - CT.x0, dz = CT.z1 - CT.z0, cx = (CT.x0 + CT.x1) / 2, cz = (CT.z0 + CT.z1) / 2;
    cb.box(counterWood, w, CT.h - 0.06, dz - 0.04, 0.02, { x: cx, y: FL + (CT.h - 0.06) / 2, z: cz });
    cb.box(counterWood, w + 0.06, 0.06, dz + 0.1, 0.02, { x: cx + 0.03, y: ctTop - 0.03, z: cz + 0.03 });
    cb.box(darkWood, w, 0.1, 0.03, 0.01, { x: cx, y: FL + 0.05, z: CT.z1 });
    // raised panels on the customer face
    for (let x = CT.x0 + 0.14; x + 0.36 < CT.x1; x += 0.43) {
      cb.box(counterWood, 0.36, 0.62, 0.025, 0.012, { x: x + 0.18, y: FL + 0.5, z: CT.z1 - 0.005 });
      cb.box(counterWood, 0.27, 0.5, 0.02, 0.01, { x: x + 0.18, y: FL + 0.5, z: CT.z1 + 0.01 });
    }
    cb.box(counterWood, 0.03, CT.h - 0.06, dz, 0.01, { x: CT.x1 + 0.005, y: FL + (CT.h - 0.06) / 2, z: cz });
    cb.add(brass, new THREE.CylinderGeometry(0.012, 0.012, w, 10).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(cx, FL + 0.9, CT.z1 + 0.05));
    // staff side: open shelves with boxes
    for (const y of [FL + 0.3, FL + 0.62]) cb.box(counterWood, w - 0.06, 0.02, dz - 0.12, 0.005, { x: cx, y, z: cz - 0.04 });
    staticG.add(cb.build('counter'));
    const back = run(CT.x0 + 0.03, CT.z0 + 0.02, CT.x1 - 0.03, CT.z0 + 0.02, 0); // faces +z; we need -z: flip
    void back;
    for (const y of [FL + 0.3 + 0.01, FL + 0.62 + 0.01]) {
      for (let x = CT.x0 + 0.08; x < CT.x1 - 0.08; x += BOX_W) {
        const h = rng.int(2, 5);
        for (let l = 0; l < h; l++) addBox(V3(x, y + 0.0225 + l * BOX_H, CT.z0 + 0.19), new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), Math.PI + rng.range(-0.04, 0.04)), 0.3, boxColour(), rng.chance(0.7));
      }
    }
    blockers.push({ x0: CT.x0 - 0.02, x1: CT.x1 + 0.04, z0: CT.z0 - 0.02, z1: CT.z1 + 0.06 });
    // a little stack of boxes at the counter's end
    for (let l = 0; l < 5; l++) addBox(V3(-1.3 + rng.range(-0.01, 0.01), ctTop + 0.0225 + l * BOX_H, -3.7), new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), Math.PI / 2 + rng.range(-0.25, 0.25)), 0.32, boxColour(), true);
  }

  // Ledger (brass-bound, lying open, the right way up for the wandmaker)
  {
    const lb = new GeometryBucket();
    const lx = -0.68, lz = -3.84, yaw = Math.PI + 0.1;
    const R = new THREE.Matrix4().makeRotationY(yaw).setPosition(lx, ctTop, lz);
    const put = (mat: THREE.Material, geo: THREE.BufferGeometry, x: number, y: number, z: number) => lb.add(mat, geo, new THREE.Matrix4().makeTranslation(x, y, z).premultiply(R));
    for (const sx of [-1, 1]) {
      put(leather, new THREE.BoxGeometry(0.27, 0.012, 0.36), sx * 0.137, 0.006, 0);
      for (const cz of [-1, 1]) put(brass, new THREE.BoxGeometry(0.045, 0.014, 0.045), sx * 0.248, 0.007, cz * 0.158);
      put(brass, new THREE.BoxGeometry(0.012, 0.014, 0.33), sx * 0.266, 0.007, 0);
    }
    // pages: two gently curved stacks
    const pages = new THREE.PlaneGeometry(0.5, 0.34, 24, 1).rotateX(-Math.PI / 2);
    const pp = pages.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pp.count; i++) { const x = pp.getX(i); pp.setY(i, 0.03 * Math.sin(Math.min(1, Math.abs(x) / 0.25) * Math.PI) ** 0.7 * (1 - Math.abs(x) / 0.25 * 0.4)); }
    pages.computeVertexNormals();
    const pageMat = M.memo('olli-ledger', () => new THREE.MeshStandardMaterial({ map: ledgerTexture(), roughness: 0.9, emissive: 0xfff0d0, emissiveIntensity: 0.05 }));
    put(pageMat, pages, 0, 0.016, 0);
    put(flat(0xd8c8a0, 0.95), new THREE.BoxGeometry(0.48, 0.014, 0.33), 0, 0.012, 0);
    put(flat(0x9a1a2a, 0.6), new THREE.BoxGeometry(0.008, 0.002, 0.24), 0.02, 0.05, 0.25);
    // inkwell + quill
    lb.add(flat(0x101418, 0.15), lathe([[0, 0], [0.04, 0], [0.045, 0.01], [0.042, 0.05], [0.018, 0.065], [0.02, 0.075], [0, 0.075]]), new THREE.Matrix4().makeTranslation(-0.3, ctTop, -3.98));
    lb.add(flat(0xd8ccb8, 0.8), new THREE.ConeGeometry(0.016, 0.28, 6).translate(0, 0.14, 0), new THREE.Matrix4().compose(V3(-0.3, ctTop + 0.05, -3.98), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.55, 0, 0.55)), V3(1, 1, 0.25)));
    staticG.add(lb.build('ledger'));
  }

  // Desk lamp (warm amber shade)
  const lampLight = { k: 1 };
  {
    const lb = new GeometryBucket();
    const x = -1.1, z = -3.98;
    lb.add(brass, lathe([[0, 0], [0.09, 0], [0.09, 0.015], [0.05, 0.03], [0.014, 0.05], [0.012, 0.36], [0, 0.36]], 20), new THREE.Matrix4().makeTranslation(x, ctTop, z));
    lb.add(brass, new THREE.TorusGeometry(0.12, 0.008, 6, 16, Math.PI * 0.55).rotateY(Math.PI / 2), new THREE.Matrix4().makeTranslation(x, ctTop + 0.36, z + 0.12));
    const shade = lathe([[0.045, 0.1], [0.07, 0.07], [0.11, 0.01], [0.115, 0], [0.105, 0]], 24);
    lb.add(M.glow(0xffa040, 0.9), shade, new THREE.Matrix4().makeTranslation(x, ctTop + 0.36, z + 0.2));
    lb.add(M.glow(0xffe0a0, 2.2), new THREE.SphereGeometry(0.03, 12, 10), new THREE.Matrix4().makeTranslation(x, ctTop + 0.4, z + 0.2));
    staticG.add(lb.build('desk-lamp'));
    lights.push({ position: V3(x, ctTop + 0.32, z + 0.22), color: C(0xffb868), distance: 5, decay: 1.6, intensity: () => 3 * lampLight.k });
  }

  // Hanging lanterns: one over the entry walk, one dim over the back aisles
  const lantern = (x: number, y: number, z: number, glowK: number) => {
    const lb = new GeometryBucket();
    lb.add(iron, new THREE.CylinderGeometry(0.006, 0.006, CY - y - 0.2, 5), new THREE.Matrix4().makeTranslation(x, (CY + y + 0.2) / 2, z));
    lb.add(brass, new THREE.ConeGeometry(0.13, 0.12, 6), new THREE.Matrix4().makeTranslation(x, y + 0.17, z));
    lb.add(brass, new THREE.CylinderGeometry(0.1, 0.08, 0.04, 6), new THREE.Matrix4().makeTranslation(x, y - 0.17, z));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; lb.add(brass, new THREE.BoxGeometry(0.012, 0.32, 0.012), new THREE.Matrix4().makeTranslation(x + Math.cos(a) * 0.095, y, z + Math.sin(a) * 0.095)); }
    lb.add(M.glow(0xffb050, glowK), new THREE.CylinderGeometry(0.09, 0.075, 0.3, 6, 1, true), new THREE.Matrix4().makeTranslation(x, y, z));
    lb.add(M.glow(0xfff0c0, 5), new THREE.SphereGeometry(0.025, 8, 6).scale(1, 1.6, 1), new THREE.Matrix4().makeTranslation(x, y - 0.02, z));
    staticG.add(lb.build('lantern'));
  };
  lantern(0.95, 2.9, -2.95, 1.3);
  lantern(-0.85, 2.95, -5.6, 0.9);
  // the bracket lantern by the front door (built with the facade) lights the step, window and fascia
  lights.push({ position: V3(2.06, 2.58, 0.5), color: C(0xffb868), distance: 5.5, decay: 1.5, intensity: () => 4 });
  lights.push({ position: V3(0.95, 2.85, -2.95), color: C(0xffb060), distance: 6.5, decay: 1.4, intensity: () => 6 });
  lights.push({ position: V3(-0.85, 2.85, -5.6), color: C(0xff9a50), distance: 5, decay: 1.5, intensity: () => 3.2 });

  // ---- Light shaft from the transom, dust motes ----------------------------------------------
  const shaftDir = V3(0, -0.55, -1).normalize();
  const shaftSrc = V3(DX, FL + 2.45, ZFR + 0.05);
  {
    const len = (shaftSrc.y - FL) / -shaftDir.y;
    const end = shaftSrc.clone().addScaledVector(shaftDir, len);
    const a0 = [V3(DX - 0.42, shaftSrc.y + 0.14, shaftSrc.z), V3(DX + 0.42, shaftSrc.y + 0.14, shaftSrc.z), V3(DX + 0.42, shaftSrc.y - 0.14, shaftSrc.z), V3(DX - 0.42, shaftSrc.y - 0.14, shaftSrc.z)];
    const a1 = [V3(end.x - 0.4, FL + 0.02, end.z + 0.5), V3(end.x + 0.32, FL + 0.02, end.z + 0.5), V3(end.x + 0.32, FL + 0.02, end.z - 0.35), V3(end.x - 0.4, FL + 0.02, end.z - 0.35)];
    const pos: number[] = [], uvs: number[] = [], nor: number[] = [];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const quad = [a0[i], a0[j], a1[j], a1[i]];
      const n = quad[1].clone().sub(quad[0]).cross(quad[3].clone().sub(quad[0])).normalize();
      for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(quad[k].x, quad[k].y, quad[k].z); nor.push(n.x, n.y, n.z); }
      uvs.push(0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    const shaftMat = new THREE.MeshBasicMaterial({ map: shaftTexture(), color: 0xffd8a0, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    // fade out as the camera walks into the beam (a flat sheet up close reads as haze, not light)
    shaftMat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vShaftZ;').replace('#include <project_vertex>', '#include <project_vertex>\n  vShaftZ = -mvPosition.z;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vShaftZ;').replace('#include <opaque_fragment>', 'diffuseColor.a *= smoothstep(0.5, 2.2, vShaftZ);\n#include <opaque_fragment>');
    };
    shaftMat.customProgramCacheKey = () => 'olli-shaft';
    const shaft = new THREE.Mesh(g, shaftMat);
    shaft.name = 'light-shaft';
    shaft.renderOrder = 2;
    group.add(shaft);
    // pool of light where it lands
    const pool = new THREE.Mesh(new THREE.CircleGeometry(0.5, 32).rotateX(-Math.PI / 2).scale(0.9, 1, 1.5), new THREE.MeshBasicMaterial({ map: dotTexture(), color: 0xffd8a0, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    pool.position.set(end.x - 0.04, FL + 0.004, end.z + 0.08);
    group.add(pool);
    tickers.push((_dt, t) => { shaftMat.opacity = 0.09 + 0.02 * Math.sin(t * 0.37) * Math.sin(t * 0.23 + 1); });
  }
  // dust motes
  let motesExcite = 0;
  const motesAt = V3(0, 1.6, -3.8);
  {
    const N = 360, mrng = rng.fork('motes');
    const base = new Float32Array(N * 3), ph = new Float32Array(N), pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      let x: number, y: number, z: number;
      if (i < N * 0.55) { // in the shaft
        const s = mrng.range(0.2, 4.2);
        const p = shaftSrc.clone().addScaledVector(shaftDir, s);
        x = p.x + mrng.range(-0.38, 0.32); y = p.y + mrng.range(-0.25, 0.25); z = p.z + mrng.range(-0.25, 0.25);
      } else { x = mrng.range(-1.35, 1.35); y = mrng.range(FL + 0.4, CY - 0.3); z = mrng.range(-7.1, -2.6); }
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z; ph[i] = mrng.range(0, 100);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.PointsMaterial({ size: 0.011, sizeAttenuation: true, map: dotTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const pts = new THREE.Points(g, mat);
    pts.name = 'dust-motes';
    pts.frustumCulled = false;
    pts.renderOrder = 3;
    group.add(pts);
    const lamp = V3(-1.1, ctTop + 0.3, -3.78);
    const q = V3(0, 0, 0), rel = V3(0, 0, 0);
    tickers.push((dt, t) => {
      motesExcite = Math.max(0, motesExcite - dt * 0.3);
      const ex = motesExcite;
      for (let i = 0; i < N; i++) {
        const k = ph[i];
        q.set(
          base[i * 3] + 0.12 * Math.sin(t * 0.11 + k) + 0.05 * Math.sin(t * 0.31 + k * 2.3),
          base[i * 3 + 1] + 0.1 * Math.sin(t * 0.07 + k * 1.7) - 0.03 * ((t * 0.02 + k) % 1),
          base[i * 3 + 2] + 0.12 * Math.cos(t * 0.09 + k * 0.7),
        );
        if (ex > 0) { // swirl round the counter when a wand chooses its owner
          rel.copy(q).sub(motesAt);
          const a = ex * 2.2 * dt * 30 / (0.6 + rel.length());
          q.set(motesAt.x + rel.x * Math.cos(a * ex) - rel.z * Math.sin(a * ex), q.y + ex * 0.15 * Math.sin(t * 3 + k), motesAt.z + rel.x * Math.sin(a * ex) + rel.z * Math.cos(a * ex));
        }
        pos[i * 3] = q.x; pos[i * 3 + 1] = q.y; pos[i * 3 + 2] = q.z;
        // brightness: in the shaft, near the lamp, a faint glimmer elsewhere
        rel.copy(q).sub(shaftSrc);
        const s = rel.dot(shaftDir);
        const off = rel.addScaledVector(shaftDir, -s).length();
        const inShaft = s > 0 && s < 4.6 ? Math.max(0, 1 - off / 0.42) : 0;
        const nearLamp = Math.max(0, 1 - q.distanceTo(lamp) / 1.4);
        const tw = 0.6 + 0.4 * Math.sin(t * 1.7 + k * 5);
        const v = (0.05 + 0.75 * inShaft + 0.5 * nearLamp) * tw;
        col[i * 3] = v * (1 + ex * 0.6); col[i * 3 + 1] = v * (0.84 + ex * 0.3); col[i * 3 + 2] = v * (0.62 - ex * 0.3);
      }
      g.attributes.position.needsUpdate = true;
      g.attributes.color.needsUpdate = true;
    });
  }

  // Cobwebs in the high corners
  {
    const webMat = new THREE.MeshBasicMaterial({ map: cobwebTexture(), color: 0xd8c8b0, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
    for (const [x, z, yaw, s] of [[-XI, ZBK, Math.PI / 4, 0.8], [XI, ZBK, -Math.PI / 4, 0.6], [-XI, ZP, (3 * Math.PI) / 4, 0.55], [0.02, STK.z0, 0, 0.4]] as const) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(s, s * 0.7), webMat);
      const d = x === 0.02 ? 0 : 0.2;
      w.position.set(x + Math.sign(-x) * d * 0.7, CY - s * 0.35, z + Math.sign(-z - 4) * d * 0.7);
      if (x === 0.02) w.position.set(0.02, STK.top + 0.2, STK.z0 + 0.1);
      w.rotation.y = yaw;
      w.renderOrder = 1;
      group.add(w);
    }
  }

  // ---- Dynamic pieces -----------------------------------------------------------------------
  const dyn = (name: string) => { const g = new THREE.Group(); g.name = name; group.add(g); return g; };
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m;
  };
  const bake = (g: THREE.Object3D, keep: THREE.Object3D[] = []) => { for (const k of keep) k.userData.keep = true; mergeStatic(g, `${g.name}-baked`); };
  const proxy = (parent: THREE.Object3D, geo: THREE.BufferGeometry, x = 0, y = 0, z = 0) => mesh(geo, proxyMat, parent, x, y, z);
  const say = (fx: InteractionFx, text: string) => fx.toast(text, 'rgba(255,198,96,0.85)');

  // 1. The bell over the door, on a coiled spring
  {
    const g = dyn('door-bell');
    const by = FL + 2.95, bz = ZFR - 0.05;
    const coil = new THREE.CatmullRomCurve3(Array.from({ length: 60 }, (_, i) => {
      const t = i / 59;
      return V3(DX + 0.035 * Math.sin(t * Math.PI * 8), by + 0.16 - 0.05 * t + 0.035 * Math.cos(t * Math.PI * 8), bz - t * 0.22);
    }));
    mesh(new THREE.TubeGeometry(coil, 120, 0.004, 5, false), iron, g);
    mesh(new THREE.BoxGeometry(0.05, 0.08, 0.012), iron, g, DX, by + 0.16, bz + 0.004);
    const pivot = new THREE.Group();
    pivot.position.set(DX, by + 0.11, bz - 0.22);
    g.add(pivot);
    mesh(new THREE.TorusGeometry(0.012, 0.003, 6, 12), brass, pivot, 0, -0.012, 0);
    mesh(lathe([[0.05, -0.135], [0.068, -0.14], [0.064, -0.122], [0.044, -0.08], [0.026, -0.042], [0.016, -0.026], [0, -0.022]], 28), brass, pivot);
    mesh(lathe([[0, -0.13], [0.058, -0.134], [0.04, -0.08], [0.02, -0.04], [0, -0.03]].reverse(), 20), flat(0x3a2a14, 0.5), pivot);
    const clapper = mesh(new THREE.SphereGeometry(0.014, 10, 8), iron, pivot, 0, -0.13, 0);
    proxy(g, new THREE.SphereGeometry(0.13, 8, 6), DX, by - 0.02, bz - 0.2);
    bake(pivot, [clapper]);
    bake(g, [pivot]);
    let t0 = -10, prevOpen = 0;
    const ring = (strength: number) => { t0 = now; amp = strength; };
    let amp = 0;
    tickers.push(() => {
      const open = door.leaves[0]?.rotation.y ?? 0;
      if (open > 0.12 && prevOpen <= 0.12) ring(0.55);
      prevOpen = open;
      const k = now - t0;
      const a = k > 0 && k < 4 ? amp * Math.exp(-k * 1.4) : 0;
      pivot.rotation.x = a * Math.sin(k * 13);
      pivot.rotation.z = a * 0.4 * Math.sin(k * 9 + 1);
      clapper.position.x = a * 0.012 * Math.sin(k * 21);
    });
    interactables.push({
      object: g, activate(fx) {
        ring(0.8);
        fx.sound('jingle', toWorld(V3(DX, by, bz - 0.2)));
        fx.sound('ding', toWorld(V3(DX, by, bz - 0.2)));
        fx.sparkle(toWorld(V3(DX, by - 0.1, bz - 0.22)), [C(0xffd27a), C(0xfff2c0)], 24, 1.2);
        say(fx, 'Ting-a-ling! Somewhere in the back, a box shuffles hopefully.');
      },
    });
  }

  // 2. Rolling library ladder on a brass rail (right wall)
  const ladderBlock: Rect = { x0: LAD.foot - 0.08, x1: XI, z0: -5.6, z1: -5.0 };
  blockers.push(ladderBlock);
  {
    const rail = new GeometryBucket();
    rail.add(brass, new THREE.CylinderGeometry(0.014, 0.014, LAD.z0 - LAD.z1 + 0.8, 12).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(LAD.rail, LAD.y, (LAD.z0 + LAD.z1) / 2));
    for (let z = LAD.z1 - 0.35; z <= LAD.z0 + 0.4; z += (LAD.z0 - LAD.z1 + 0.7) / 4) {
      rail.add(brass, new THREE.CylinderGeometry(0.008, 0.008, 1.9 - WALL_IN - 0.32 - LAD.rail + 0.06 + 0.02, 8).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation((LAD.rail + XI - 0.32) / 2 + 0.01, LAD.y, z));
      rail.add(brass, new THREE.SphereGeometry(0.02, 10, 8), new THREE.Matrix4().makeTranslation(LAD.rail, LAD.y, z));
    }
    staticG.add(rail.build('ladder-rail'));
    const g = dyn('ladder');
    const top = V3(LAD.rail - 0.035, LAD.y - 0.06, 0), foot = V3(LAD.foot, FL + 0.06, 0);
    const len = top.distanceTo(foot);
    const tilt = Math.atan2(top.x - foot.x, top.y - foot.y);
    const frame = new THREE.Group();
    frame.position.copy(foot);
    frame.rotation.z = -tilt;
    g.add(frame);
    for (const sz of [-1, 1]) {
      mesh(new THREE.BoxGeometry(0.05, len, 0.03), shelfWood, frame, 0, len / 2, sz * LAD.w / 2);
      // hooks over the rail
      const hook = new THREE.TorusGeometry(0.028, 0.007, 6, 12, Math.PI * 1.3);
      const h = mesh(hook, iron, frame, 0.012, len + 0.03, sz * LAD.w / 2);
      h.rotation.z = -0.4 + tilt;
    }
    for (let y = 0.28; y < len - 0.1; y += 0.28) mesh(new THREE.CylinderGeometry(0.014, 0.014, LAD.w, 10).rotateX(Math.PI / 2), counterWood, frame, 0, y, 0);
    const wheels: THREE.Mesh[] = [];
    for (const sz of [-1, 1]) {
      mesh(new THREE.BoxGeometry(0.06, 0.05, 0.05), iron, g, LAD.foot, FL + 0.065, sz * LAD.w / 2);
      wheels.push(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.025, 14).rotateZ(Math.PI / 2), brass, g, LAD.foot, FL + 0.035, sz * LAD.w / 2));
    }
    proxy(g, new THREE.BoxGeometry(0.6, 2.9, LAD.w + 0.1), (LAD.foot + LAD.rail) / 2, FL + 1.45, 0);
    bake(frame);
    bake(g, [frame, ...wheels]);
    let lz = -5.3, target = lz, vel = 0;
    g.position.z = lz;
    tickers.push((dt) => {
      const dz = target - lz;
      const want = THREE.MathUtils.clamp(dz * 2.2, -1.6, 1.6);
      vel += (want - vel) * Math.min(1, dt * 4);
      // don't roll over the visitor
      const blocked = camLocal.x > LAD.foot - 0.45 && Math.abs(camLocal.z - (lz + Math.sign(vel) * 0.35)) < 0.4 && Math.abs(vel) > 0.05;
      if (blocked) { vel = 0; target = lz; }
      lz += vel * dt;
      if (Math.abs(dz) < 0.003 && Math.abs(vel) < 0.02) { vel = 0; }
      g.position.z = lz;
      for (const w of wheels) w.rotation.x -= (vel * dt) / 0.035;
      ladderBlock.z0 = lz - LAD.w / 2 - 0.06;
      ladderBlock.z1 = lz + LAD.w / 2 + 0.06;
    });
    interactables.push({
      object: g, activate(fx) {
        const away = camLocal.z > lz ? -1 : 1;
        let tz = lz + away * (1.4 + Math.random() * 1.2);
        if (tz < LAD.z1 || tz > LAD.z0) tz = lz - away * (1.4 + Math.random() * 1.2);
        target = THREE.MathUtils.clamp(tz, LAD.z1, LAD.z0);
        fx.sound('creak', toWorld(V3(LAD.foot, FL + 0.5, lz)));
        fx.sound('crank', toWorld(V3(LAD.rail, LAD.y, lz)));
        fx.sparkle(toWorld(V3(LAD.foot, FL + 0.1, lz)), [C(0xffe0a0)], 14, 0.8);
      },
    });
  }

  // 3. Wand boxes: pulled-out "hero" boxes, tumbling flyers ------------------------------------
  const bodyGeo = boxGeometry();
  const labelGeo = new THREE.PlaneGeometry(0.05, 0.025);
  const bodies = new THREE.InstancedMesh(bodyGeo, boxMat, bodyM.length);
  const labels = new THREE.InstancedMesh(labelGeo, labelMat, Math.max(1, labM.length));
  bodyM.forEach((m, i) => { bodies.setMatrixAt(i, m); bodies.setColorAt(i, bodyC[i]); });
  labM.forEach((m, i) => { labels.setMatrixAt(i, m); labels.setColorAt(i, labC[i]); });
  bodies.name = 'interior:wand-boxes'; labels.name = 'interior:wand-labels';
  for (const im of [bodies, labels]) { im.computeBoundingSphere(); im.receiveShadow = true; group.add(im); }
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const hideSlot = (s: Slot, hide: boolean) => {
    bodies.setMatrixAt(s.body, hide ? ZERO : bodyM[s.body]);
    bodies.instanceMatrix.needsUpdate = true;
    if (s.label >= 0) { labels.setMatrixAt(s.label, hide ? ZERO : labM[s.label]); labels.instanceMatrix.needsUpdate = true; }
  };
  const pickable = slots.map((s, i) => (s.pick ? i : -1)).filter((i) => i >= 0);

  // Flyers (one InstancedMesh each for bodies and labels)
  const NF = 40;
  const flyB = new THREE.InstancedMesh(bodyGeo, boxMat, NF);
  const flyL = new THREE.InstancedMesh(labelGeo, labelMat, NF);
  for (let i = 0; i < NF; i++) { flyB.setMatrixAt(i, ZERO); flyL.setMatrixAt(i, ZERO); flyB.setColorAt(i, C(0xffffff)); flyL.setColorAt(i, new THREE.Color(i / 63, 0, 0)); }
  for (const im of [flyB, flyL]) { im.frustumCulled = false; im.name = 'interior:flyers'; group.add(im); }
  const flyers: Flyer[] = Array.from({ length: NF }, () => ({ slot: -1, state: 'off', p: V3(0, 0, 0), v: V3(0, 0, 0), q: new THREE.Quaternion(), w: V3(0, 0, 0), t: 0, from: V3(0, 0, 0), fromQ: new THREE.Quaternion(), flat: new THREE.Quaternion() }));
  const obstacles = [
    { x0: CT.x0, x1: CT.x1 + 0.03, z0: CT.z0, z1: CT.z1 + 0.05, top: ctTop },
    { x0: -STK.x, x1: STK.x, z0: STK.z0, z1: STK.z1, top: STK.top + 0.05 },
  ];
  const launch = (si: number, vel: THREE.Vector3, spin: number) => {
    const f = flyers.find((x) => x.state === 'off');
    const s = slots[si];
    if (!f || s.busy) return;
    s.busy = true;
    hideSlot(s, true);
    f.slot = si; f.state = 'fly'; f.t = 0;
    f.p.copy(s.p); f.q.copy(s.q); f.v.copy(vel);
    f.w.set(rng.range(-1, 1), rng.range(-1, 1), rng.range(-1, 1)).multiplyScalar(spin);
    flyB.setColorAt(flyers.indexOf(f), s.col);
    flyB.instanceColor!.needsUpdate = true;
  };
  {
    const sv = V3(1, 1, 1), lo = new THREE.Matrix4(), mm = new THREE.Matrix4(), dq = new THREE.Quaternion(), e = new THREE.Euler();
    tickers.push((dt) => {
      let any = false;
      flyers.forEach((f, i) => {
        if (f.state === 'off') return;
        any = true;
        const s = slots[f.slot];
        f.t += dt;
        if (f.state === 'fly') {
          f.v.y -= 9.8 * dt;
          const prevY = f.p.y;
          f.p.addScaledVector(f.v, dt);
          dq.setFromEuler(e.set(f.w.x * dt, f.w.y * dt, f.w.z * dt));
          f.q.multiply(dq);
          // walls of shelving
          const lim = [-1.46, 1.5, -7.26, -2.53];
          if (f.p.x < lim[0]) { f.p.x = lim[0]; f.v.x = Math.abs(f.v.x) * 0.4; }
          if (f.p.x > lim[1]) { f.p.x = lim[1]; f.v.x = -Math.abs(f.v.x) * 0.4; }
          if (f.p.z < lim[2]) { f.p.z = lim[2]; f.v.z = Math.abs(f.v.z) * 0.4; }
          if (f.p.z > lim[3] && f.p.x < VX + 0.2) { f.p.z = lim[3]; f.v.z = -Math.abs(f.v.z) * 0.4; }
          let ground = FL;
          for (const o of obstacles) {
            if (f.p.x > o.x0 - 0.03 && f.p.x < o.x1 + 0.03 && f.p.z > o.z0 - 0.03 && f.p.z < o.z1 + 0.03) {
              if (prevY >= o.top + 0.02) ground = o.top;
              else if (f.p.y < o.top + 0.03) { // hit the side: push out to the nearest edge
                const dx0 = f.p.x - (o.x0 - 0.03), dx1 = o.x1 + 0.03 - f.p.x, dz0 = f.p.z - (o.z0 - 0.03), dz1 = o.z1 + 0.03 - f.p.z;
                const m = Math.min(dx0, dx1, dz0, dz1);
                if (m === dx0) { f.p.x = o.x0 - 0.031; f.v.x = -Math.abs(f.v.x) * 0.4; } else if (m === dx1) { f.p.x = o.x1 + 0.031; f.v.x = Math.abs(f.v.x) * 0.4; } else if (m === dz0) { f.p.z = o.z0 - 0.031; f.v.z = -Math.abs(f.v.z) * 0.4; } else { f.p.z = o.z1 + 0.031; f.v.z = Math.abs(f.v.z) * 0.4; }
              }
            }
          }
          if (f.p.y < ground + 0.026) {
            f.p.y = ground + 0.026;
            f.v.y = Math.abs(f.v.y) * 0.32;
            f.v.x *= 0.55; f.v.z *= 0.55; f.w.multiplyScalar(0.45);
            if (f.v.y < 0.45) {
              f.state = 'rest'; f.t = 0;
              const yaw = new THREE.Euler().setFromQuaternion(f.q, 'YXZ').y;
              f.flat.setFromEuler(new THREE.Euler(0, yaw, 0));
            }
          }
        } else if (f.state === 'rest') {
          f.q.slerp(f.flat, Math.min(1, dt * 10));
          if (f.t > 6 + (i % 5) * 0.4) { f.state = 'home'; f.t = 0; f.from.copy(f.p); f.fromQ.copy(f.q); fxLast?.sparkle(toWorld(f.p), [C(0xffe6a0), C(0xc8b0ff)], 8, 0.5); }
        } else if (f.state === 'home') {
          const k = smooth(f.t / 1.5);
          f.p.lerpVectors(f.from, s.p, k);
          f.p.y += Math.sin(k * Math.PI) * 0.45;
          f.q.slerpQuaternions(f.fromQ, s.q, k);
          dq.setFromAxisAngle(V3(0, 1, 0), Math.sin(k * Math.PI) * 2.5);
          f.q.multiply(dq);
          if (f.t >= 1.5) { f.state = 'off'; s.busy = false; hideSlot(s, false); flyB.setMatrixAt(i, ZERO); flyL.setMatrixAt(i, ZERO); return; }
        }
        sv.set(1, 1, s.L);
        mm.compose(f.p, f.q, sv);
        flyB.setMatrixAt(i, mm);
        lo.copy(mm).multiply(labelOffset(s.L)).multiply(tmpM.makeScale(1, 1, 1 / s.L));
        flyL.setMatrixAt(i, s.label >= 0 ? lo : ZERO);
      });
      if (any) { flyB.instanceMatrix.needsUpdate = true; flyL.instanceMatrix.needsUpdate = true; }
    });
  }

  // Hero boxes (slide out, tilt, flip the lid, a wand rises)
  const wandGeo = wandGeometry();
  const tipGlow = M.glow(0xffd070, 3);
  interface Hero { g: THREE.Group; tilt: THREE.Group; lid: THREE.Group; wand: THREE.Mesh; tip: THREE.Mesh; body: THREE.MeshStandardMaterial; lidM: THREE.MeshStandardMaterial; slot: number; t0: number }
  const makeOpenBox = (name: string, L: number): Omit<Hero, 'slot' | 't0'> => {
    const g = dyn(name);
    const tilt = new THREE.Group(); g.add(tilt);
    const body = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 });
    const lidM = body;
    mesh(trayGeometry(L), body, tilt);
    mesh(tissueGeometry(0.06, L - 0.01, name.length), paperWhite, tilt, 0, -0.016, 0);
    const lab = mesh(labelGeo, labelMat, tilt, 0, -0.004, L / 2 + 0.0015);
    void lab;
    const lid = new THREE.Group(); lid.position.set(-0.036, 0.022, 0); tilt.add(lid);
    mesh(new THREE.BoxGeometry(0.072, 0.012, L + 0.012), lidM, lid, 0.036, 0.006, 0);
    const wand = mesh(wandGeo, new THREE.MeshStandardMaterial({ color: 0x6a4028, roughness: 0.5 }), tilt, 0, -0.002, -0.16);
    wand.rotation.y = 0;
    const tip = mesh(new THREE.SphereGeometry(0.012, 10, 8), tipGlow, wand, 0, 0, 0.34);
    tip.visible = false;
    return { g, tilt, lid, wand, tip, body, lidM };
  };
  const heroes: Hero[] = [0, 1].map((i) => ({ ...makeOpenBox(`hero-box-${i}`, 0.31), slot: -1, t0: -10 }));
  for (const h of heroes) h.g.visible = false;
  {
    const out = V3(0, 0, 0);
    tickers.push(() => {
      for (const h of heroes) {
        if (h.slot < 0) continue;
        const s = slots[h.slot];
        const k = now - h.t0;
        const slide = smooth(k / 0.5) * (1 - smooth((k - 4.2) / 0.5));
        const tilt = smooth((k - 0.45) / 0.4) * (1 - smooth((k - 3.8) / 0.4));
        const lid = smooth((k - 0.8) / 0.35) * (1 - smooth((k - 3.4) / 0.35));
        const rise = smooth((k - 1.05) / 0.5) * (1 - smooth((k - 3.0) / 0.4));
        out.copy(s.out).multiplyScalar(0.3 * slide);
        h.g.position.copy(s.p).add(out).add(V3(0, 0.05 * tilt, 0));
        h.g.quaternion.copy(s.q);
        h.tilt.rotation.x = -0.75 * tilt;
        h.lid.rotation.z = 2.1 * lid;
        h.wand.position.set(0, -0.002 + 0.05 * rise, -0.16 + 0.12 * rise);
        h.wand.rotation.x = -0.5 * rise;
        h.tip.visible = rise > 0.05;
        h.tip.scale.setScalar(0.4 + 0.8 * rise * (0.85 + 0.15 * Math.sin(now * 14)));
        if (k > 4.75) { h.g.visible = false; hideSlot(s, false); s.busy = false; h.slot = -1; }
      }
    });
  }
  const describe = () => `${rng.pick(WOODS)}, ${rng.pick(LENGTHS)} inches, ${rng.pick(CORES)} — ${rng.pick(FLEX)}.`;
  interactables.push({
    object: proxies,
    activate(fx, hitWorld) {
      fxLast = fx;
      const p = toLocal(hitWorld);
      let best = -1, bd = 0.45 ** 2;
      for (const i of pickable) {
        const s = slots[i];
        if (s.busy) continue;
        const d = s.p.distanceToSquared(p);
        if (d < bd) { bd = d; best = i; }
      }
      const h = heroes.find((x) => x.slot < 0);
      if (best < 0 || !h) { fx.sound('puff', hitWorld); return; }
      const s = slots[best];
      s.busy = true;
      hideSlot(s, true);
      h.slot = best; h.t0 = now;
      h.body.color.copy(s.col);
      (h.wand.material as THREE.MeshStandardMaterial).color.setHex(rng.pick(WAND_WOOD));
      h.g.visible = true;
      fx.sound('swish', hitWorld);
      setTimeout(() => {
        const w = toWorld(s.p.clone().addScaledVector(s.out, 0.42).add(V3(0, 0.1, 0)));
        fx.sparkle(w, [C(0xffd27a), C(0xfff4d0), C(0xb89aff)], 46, 1.4);
        fx.sound('chime', w);
        say(fx, describe());
      }, 1050);
      // a few neighbours above lose their footing
      const nb = pickable.concat().filter((i) => i !== best && slots[i].run === s.run && !slots[i].busy && Math.abs(slots[i].u - s.u) < 0.26 && slots[i].p.y > s.p.y + 0.04 && slots[i].p.y < s.p.y + 0.6);
      const n = Math.min(nb.length, rng.int(2, 4));
      for (let k = 0; k < n; k++) {
        const si = nb.splice(rng.int(0, nb.length - 1), 1)[0];
        const o = slots[si].out;
        setTimeout(() => launch(si, o.clone().multiplyScalar(rng.range(0.8, 1.6)).add(V3(rng.range(-0.3, 0.3), rng.range(0.2, 0.9), rng.range(-0.3, 0.3))), rng.range(4, 9)), 250 + k * 140);
      }
      if (n) setTimeout(() => fx.sound('puff', hitWorld), 900);
    },
  });

  // 4. Self-measuring tape on the counter
  {
    const cx = 0.14, cz = -3.82;
    const cg = new GeometryBucket();
    cg.add(brass, new THREE.CylinderGeometry(0.045, 0.045, 0.028, 24), new THREE.Matrix4().makeTranslation(cx, ctTop + 0.014, cz));
    cg.add(leather, new THREE.CylinderGeometry(0.036, 0.036, 0.002, 20), new THREE.Matrix4().makeTranslation(cx, ctTop + 0.029, cz));
    cg.add(brass, new THREE.CylinderGeometry(0.008, 0.008, 0.012, 10), new THREE.Matrix4().makeTranslation(cx, ctTop + 0.034, cz));
    cg.add(brass, new THREE.BoxGeometry(0.02, 0.016, 0.012), new THREE.Matrix4().makeTranslation(cx, ctTop + 0.014, cz + 0.046));
    staticG.add(cg.build('tape-case'));
    const g = dyn('tape');
    const hit = proxy(g, new THREE.CylinderGeometry(0.09, 0.09, 0.1, 10), cx, ctTop + 0.05, cz);
    void hit;
    const N = 48, W = 0.018;
    const pos = new Float32Array(N * 2 * 3), nor = new Float32Array(N * 2 * 3), uv = new Float32Array(N * 2 * 2);
    const idx: number[] = [];
    for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage));
    geo.setIndex(idx);
    const tapeMat = new THREE.MeshStandardMaterial({ map: tapeTexture(), roughness: 0.85, side: THREE.DoubleSide, emissive: 0x3a2a10, emissiveIntensity: 0.25 });
    const ribbon = new THREE.Mesh(geo, tapeMat);
    ribbon.frustumCulled = false;
    ribbon.visible = false;
    g.add(ribbon);
    const tipM = mesh(new THREE.BoxGeometry(0.024, 0.006, 0.014), brass, g);
    tipM.visible = false;
    const A = V3(cx, ctTop + 0.014, cz + 0.05);
    let t0 = -100, auto = 9, target = V3(0, 0, 0), side = V3(0, 0, 0);
    const p = V3(0, 0, 0), tg = V3(0, 0, 0), sd = V3(0, 0, 0), nn = V3(0, 0, 0), up = V3(0, 1, 0), ctrl = V3(0, 0, 0), tip = V3(0, 0, 0);
    const start = (fx: InteractionFx | null) => {
      t0 = now;
      // reach toward the visitor's chest, but not too far
      target = camLocal.clone().add(V3(0, -0.5, 0));
      const d = target.clone().sub(A);
      if (d.length() > 1.5) target = A.clone().addScaledVector(d.normalize(), 1.5);
      target.y = Math.max(target.y, ctTop + 0.25);
      side = V3(0, 1, 0).cross(target.clone().sub(A)).normalize();
      if (fx) fx.sound('swish', toWorld(A));
    };
    const bez = (u: number, o: THREE.Vector3) => {
      const m = 1 - u;
      return o.set(m * m * A.x + 2 * m * u * ctrl.x + u * u * tip.x, m * m * A.y + 2 * m * u * ctrl.y + u * u * tip.y, m * m * A.z + 2 * m * u * ctrl.z + u * u * tip.z);
    };
    tickers.push((dt, t) => {
      auto -= dt;
      if (auto < 0) { auto = 22; if (camLocal.distanceTo(A) < 3.2) { start(null); fxLast?.sound('swish', toWorld(A)); } }
      const k = now - t0;
      if (k > 4.6) { ribbon.visible = false; tipM.visible = false; return; }
      // tip: out (0..1.1), measure along an arm (1.1..3.4), snap back (3.4..4.1)
      const ext = smooth(k / 1.1) * (1 - smooth((k - 3.5) / 0.6));
      const slide = smooth((k - 1.3) / 1.6);
      tip.copy(target).addScaledVector(side, -0.28 + 0.56 * slide);
      tip.y += 0.06 * Math.sin(k * 5);
      ctrl.copy(A).lerp(tip, 0.45); ctrl.y += 0.45;
      ribbon.visible = tipM.visible = ext > 0.01;
      let arc = 0;
      const prev = V3(0, 0, 0);
      for (let i = 0; i < N; i++) {
        const u = (i / (N - 1)) * ext;
        bez(u, p);
        const wob = 0.02 * Math.sin(u * 18 - t * 9) * u;
        p.addScaledVector(side, wob);
        bez(Math.min(1, u + 0.01), tg).addScaledVector(side, wob).sub(p);
        if (tg.lengthSq() < 1e-10) tg.set(0, 0, 1);
        tg.normalize();
        sd.crossVectors(tg, up);
        if (sd.lengthSq() < 1e-6) sd.set(1, 0, 0);
        sd.normalize();
        nn.crossVectors(sd, tg).normalize();
        if (i) arc += p.distanceTo(prev);
        prev.copy(p);
        for (const [j, s] of [[0, -1], [1, 1]] as const) {
          const o = (i * 2 + j) * 3;
          pos[o] = p.x + sd.x * s * W / 2; pos[o + 1] = p.y + sd.y * s * W / 2; pos[o + 2] = p.z + sd.z * s * W / 2;
          nor[o] = nn.x; nor[o + 1] = nn.y; nor[o + 2] = nn.z;
          uv[(i * 2 + j) * 2] = arc / 0.1016; uv[(i * 2 + j) * 2 + 1] = j;
        }
        if (i === N - 1) { tipM.position.copy(p); tipM.lookAt(p.clone().add(tg)); }
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.normal.needsUpdate = true;
      geo.attributes.uv.needsUpdate = true;
    });
    interactables.push({
      object: g, activate(fx) {
        fxLast = fx;
        if (now - t0 < 4.6) return;
        start(fx);
        auto = 22;
        setTimeout(() => say(fx, `The tape measures you all by itself: ${rng.int(9, 38)}½ inches, ${rng.pick(MEASURES)}.`), 3000);
      },
    });
  }

  // 5. Try a wand: an open box on tissue paper, facing the customer
  const flare = { k: 0, col: C(0xffc860) };
  lights.push({ position: V3(-0.15, ctTop + 0.45, -3.6), color: flare.col, distance: 6, decay: 1.4, intensity: () => flare.k * 14 });
  {
    const bx = -0.2, bz = -3.74;
    const box = makeOpenBox('try-box', 0.33);
    box.g.position.set(bx, ctTop + 0.0225, bz);
    box.g.rotation.y = Math.PI / 2 - 0.25;
    box.body.color.setHex(0x5a2e72);
    box.lid.rotation.z = 0;
    box.g.visible = true;
    // the lid lies open on the counter beside it
    box.lid.visible = false;
    const lidRest = mesh(new THREE.BoxGeometry(0.072, 0.012, 0.342), box.body, group, bx - 0.02, ctTop + 0.006, bz - 0.1);
    lidRest.rotation.y = Math.PI / 2 - 0.1;
    // a fan of tissue under the box
    mesh(tissueGeometry(0.22, 0.44, 7), paperWhite, group, bx, ctTop + 0.001, bz).rotation.y = Math.PI / 2 - 0.25;
    proxy(box.g, new THREE.BoxGeometry(0.2, 0.18, 0.44), 0, 0.06, 0);
    const wandMat = box.wand.material as THREE.MeshStandardMaterial;
    let wi = 0;
    wandMat.color.setHex(WAND_WOOD[0]);
    let t0 = -100, outcome = 0, flicker = 0, tries = 0;
    const tryRng = rng.fork('try-a-wand');
    tickers.push((dt) => {
      const k = now - t0;
      const lift = smooth(k / 0.5) * (1 - smooth((k - 3.2) / 0.6));
      box.wand.position.set(0, -0.002 + 0.22 * lift, -0.16 + 0.06 * lift);
      box.wand.rotation.x = -0.9 * lift + (outcome < 0 && k > 0.6 && k < 2.4 ? 0.5 * Math.sin(k * 31) * Math.exp(-(k - 0.6)) : 0);
      box.wand.rotation.y = outcome < 0 && k > 0.6 && k < 2.6 ? (k - 0.6) * 9 : 0;
      box.tip.visible = lift > 0.05;
      box.tip.scale.setScalar(outcome > 0 && k > 0.6 ? 1.6 + 0.4 * Math.sin(now * 20) : 0.7);
      flare.k = Math.max(0, flare.k - dt * (outcome > 0 ? 0.45 : 2.5));
      flicker = Math.max(0, flicker - dt);
      lampLight.k = flicker > 0 ? (Math.sin(now * 53) > 0.2 ? 1 : 0.1) : 1;
      if (k > 3.8 && k < 3.9 + dt) { wi = (wi + 1) % WAND_WOOD.length; wandMat.color.setHex(WAND_WOOD[wi]); }
    });
    interactables.push({
      object: box.g, activate(fx) {
        fxLast = fx;
        if (now - t0 < 4.2) return;
        t0 = now;
        outcome = tries++ === 0 || tryRng.chance(0.5) ? 1 : -1; // the first customer of the day is always lucky
        const tipW = () => toWorld(box.wand.localToWorld(V3(0, 0, 0.34)).applyMatrix4(new THREE.Matrix4().copy(group.matrixWorld).invert()));
        fx.sound('swish', toWorld(V3(bx, ctTop + 0.2, bz)));
        setTimeout(() => {
          const p = tipW();
          if (outcome > 0) {
            flare.col.setHex(0xffc860); flare.k = 1;
            motesExcite = 1;
            fx.sound('fanfare', p);
            fx.sparkle(p, [C(0xffc640), C(0xfff0a0), C(0xffffff)], 160, 2.6);
            for (let i = 1; i <= 5; i++) setTimeout(() => fx.sparkle(tipW(), [C(0xffd060), C(0xfff6c8)], 40, 1.2 + i * 0.2), i * 260);
            say(fx, tryRng.pick(SUCCESS));
          } else {
            flare.col.setHex(0xff6a3a); flare.k = 1;
            flicker = 1.4;
            fx.sound('thunderlet', p);
            fx.sound('puff', p);
            fx.sparkle(p, [C(0xff5a2a), C(0x6a5a50), C(0xffd060)], 70, 3.2);
            fx.darkness(0.12);
            setTimeout(() => fx.darkness(0.08), 260);
            setTimeout(() => fx.darkness(0.14), 520);
            // boxes leap off the nearby shelves
            const centre = V3(-0.2, 1.6, -4.3);
            const near = pickable.filter((i) => !slots[i].busy && slots[i].p.distanceTo(centre) < 2.6);
            for (let n = 0; n < 16 && near.length; n++) {
              const si = near.splice(tryRng.int(0, near.length - 1), 1)[0];
              const o = slots[si].out;
              setTimeout(() => launch(si, o.clone().multiplyScalar(tryRng.range(2.2, 4)).add(V3(tryRng.range(-0.8, 0.8), tryRng.range(1, 2.6), tryRng.range(-0.8, 0.8))), tryRng.range(10, 18)), n * 45);
            }
            say(fx, tryRng.pick(MISHAP));
          }
        }, 650);
      },
    });
  }

  // Spindly chair for waiting customers
  {
    const g = new GeometryBucket();
    const cx = -1.0, cz = -2.95, yaw = Math.PI + 0.45;
    const R = new THREE.Matrix4().makeRotationY(yaw).setPosition(cx, FL, cz);
    const put = (mat: THREE.Material, geo: THREE.BufferGeometry, x: number, y: number, z: number, rot?: THREE.Euler) => g.add(mat, geo, new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(rot ?? new THREE.Euler()), V3(1, 1, 1)).premultiply(R));
    const leg = lathe([[0, 0], [0.014, 0], [0.012, 0.06], [0.017, 0.12], [0.01, 0.2], [0.011, 0.44], [0, 0.44]], 10);
    const back = lathe([[0, 0], [0.013, 0], [0.01, 0.2], [0.014, 0.45], [0.009, 0.95], [0.016, 1.0], [0, 1.02]], 10);
    for (const [x, z] of [[-0.17, 0.16], [0.17, 0.16]]) put(darkWood, leg, x, 0, z, new THREE.Euler(0.05, 0, x > 0 ? -0.04 : 0.04));
    for (const x of [-0.16, 0.16]) put(darkWood, back, x, 0, -0.16, new THREE.Euler(-0.08, 0, 0));
    put(counterWood, new THREE.CylinderGeometry(0.21, 0.2, 0.028, 24).scale(1, 1, 0.92), 0, 0.455, 0);
    put(velvet, new THREE.CylinderGeometry(0.18, 0.19, 0.03, 24).scale(1, 1, 0.9), 0, 0.48, 0.005);
    for (let i = 0; i < 5; i++) put(darkWood, new THREE.CylinderGeometry(0.006, 0.006, 0.48, 6), -0.1 + i * 0.05, 0.75, -0.16 - 0.028 * ((0.75 - 0.47) / 0.5) + 0.01, new THREE.Euler(-0.08, 0, 0));
    put(darkWood, new THREE.BoxGeometry(0.36, 0.07, 0.028), 0, 1.0, -0.24, new THREE.Euler(-0.08, 0, 0));
    for (const [y, z] of [[0.16, 0.16], [0.16, -0.16]]) put(darkWood, new THREE.CylinderGeometry(0.007, 0.007, 0.34, 6).rotateZ(Math.PI / 2), 0, y, z);
    for (const x of [-0.17, 0.17]) put(darkWood, new THREE.CylinderGeometry(0.007, 0.007, 0.32, 6).rotateX(Math.PI / 2), x, 0.2, 0);
    staticG.add(g.build('chair'));
    circles.push({ x: cx, z: cz, r: 0.26 });
  }

  // ★ Two Golden Ducks
  {
    const duckGeo = duckGeometry();
    const spots: [THREE.Vector3, number][] = [
      [V3(-1.0, FL + 0.005, -2.95), Math.PI * 0.65],                       // under the waiting chair
      [at(rBack, 3.0, duckRow + 0.002, 0.2), -Math.PI / 2],                 // in an empty pigeonhole, back wall
    ];
    spots.forEach(([p, yaw], i) => {
      const g = dyn(`golden-duck-${i}`);
      const d = mesh(duckGeo, gold, g);
      d.scale.setScalar(i === 1 ? 0.9 : 1.05);
      proxy(g, new THREE.SphereGeometry(0.13, 8, 6), 0.01, 0.08, 0);
      g.position.copy(p);
      g.rotation.y = yaw;
      let found = false;
      tickers.push((_dt, t) => { if (!found) d.rotation.y = 0.15 * Math.sin(t * 1.3 + i); });
      interactables.push({
        object: g, activate(fx) {
          if (found) return;
          found = true;
          const w = toWorld(p.clone().add(V3(0, 0.08, 0)));
          g.visible = false;
          fx.sparkle(w, [C(0xffc640), C(0xfff0a0), C(0xffffff)], 70, 1.8);
          fx.collect(`olli-duck-${i}`, w);
        },
      });
    });
  }

  // ---- Finish ---------------------------------------------------------------------------------
  staticG.add(...[...b.build('shell').children]);
  const bakedStatic = mergeStatic(staticG, 'ollivanders-interior-static');
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.receiveShadow = true;
    m.castShadow = m.parent === bakedStatic && m.material === darkWood;
  });

  const animators: Animator[] = [{ update(dt, t) { now = t; for (const f of tickers) f(dt, t); } }];
  return {
    group,
    room: {
      floor: FL,
      ceiling: CY,
      rects: [
        { x0: -XI, x1: XI, z0: ZBK, z1: ZP },
        { x0: VX, x1: XI, z0: ZP - 0.05, z1: ZFR },
        { x0: DX - 0.7, x1: DX + 0.7, z0: 0.02, z1: 0.75 },
      ],
      doorRects: [{ x0: DX - 0.42, x1: DX + 0.42, z0: ZFR - 0.05, z1: 0.05 }],
      blockers,
      circles,
    },
    interactables,
    lights,
    animators,
    door: { center: V3(DX, FL, 0.1), leaves: door.leaves },
    collectibles: 2,
    look(camera) { camLocal.copy(toLocal(camera.position)); },
  };
}
