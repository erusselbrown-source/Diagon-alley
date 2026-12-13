/**
 * The walk-in salon of Thistledown & Plum, robes and finery.
 *
 * Room (shop-local metres): x ∈ [−2.9, 2.9], z ∈ [−7.7, −2.15], entered
 * through a short vestibule from the double doors. Rose-and-plum damask over
 * cream wainscot, honey basket-weave parquet, a plaster ceiling with a
 * candle chandelier.
 *
 * Fixtures: a floor-to-ceiling pigeon-hole wall of fabric bolts and folded
 * cloth with a rolling library ladder, a rail of hanging robes under a shelf
 * of hat boxes and pointed hats, a glass-topped counter with a spool rack, a
 * velvet-curtained fitting room, and a round fitting dais with a footstool
 * before a gilded three-way mirror.
 *
 * Things to do (cast at them with the wand):
 *  1  Self-measuring tape — snakes around an invisible customer on the dais
 *  2  Shears on the counter — hop up and snip a flurry of fabric scraps
 *  3  Dress forms (×3) — their robes change colour
 *  4  Three-way mirror — a sparkle and a compliment
 *  5  Hovering pins — dart into the pin cushion
 *  6  Order book — the quill scribbles a new order
 *  7  Fitting-room curtain — swishes
 *  ★  Golden Ducks hidden around the salon
 */
import * as THREE from 'three';
import { GeometryBucket, PROFILES, extrudeProfile, type Kit } from '../../architecture/kit';
import type { SeededRandom } from '../../core/random';
import type { ShopInterior } from '../interior';
import {
  C, Room, V3, at, mirrorTexture, weaveTexture, canvasTexture, damaskTexture, lathe, merge, parquetTexture, stripeTexture, tiledPlane,
  type RoomDims,
} from './roomKit';

/** Jewel-tone robe and fabric palette. */
const JEWELS = [0x6a1f6e, 0x1f6a4a, 0x1f3f8a, 0x9a1f3a, 0xc89a2a, 0xc0507a, 0x2a7a8a, 0x5a2a9a, 0xd8743a, 0x3a5a2a, 0xe8d0b0, 0x2a2a4a];

function tapeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 32;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffd84a'; g.fillRect(0, 0, 512, 32);
  g.fillStyle = '#3a2410';
  for (let i = 0; i < 64; i++) { const x = i * 8; g.fillRect(x, 0, 1.4, i % 8 === 0 ? 16 : i % 4 === 0 ? 11 : 7); }
  g.font = '700 12px Georgia, serif';
  g.fillStyle = '#c01a1a';
  for (let i = 0; i < 8; i++) g.fillText(String(i + 1), i * 64 + 3, 29);
  return canvasTexture(c);
}

/** Fashion plate: three elegant robe silhouettes on a cream ground. */
function fashionPlate(): THREE.CanvasTexture {
  const W = 256, H = 340;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#f6ead2'); bg.addColorStop(1, '#e2cfa8');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  const cols = ['#7a2a78', '#1f6a4a', '#2a4a9a'];
  cols.forEach((col, i) => {
    const x = 50 + i * 78, y = 70;
    g.fillStyle = col;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + 16, y + 8); g.lineTo(x + 34, y + 220); g.quadraticCurveTo(x, y + 232, x - 34, y + 220); g.lineTo(x - 16, y + 8); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,230,160,0.8)'; g.fillRect(x - 2, y + 10, 4, 200);
    g.fillStyle = col; g.beginPath(); g.moveTo(x - 12, y - 4); g.lineTo(x, y - 60 + (i % 2) * 12); g.lineTo(x + 12, y - 4); g.fill(); // pointed hat
    g.fillRect(x - 18, y - 6, 36, 4);
  });
  g.fillStyle = '#5a2a3a'; g.font = 'italic 22px Georgia, serif'; g.textAlign = 'center';
  g.fillText('The Autumn Collection', W / 2, H - 40);
  g.font = '13px Georgia, serif'; g.fillText('cut to measure · charmed to fit', W / 2, H - 18);
  const t = canvasTexture(c, false);
  return t;
}

export function buildMalkinsInterior(kit: Kit, rng: SeededRandom, doorLeaves: THREE.Object3D[], dims: RoomDims): ShopInterior {
  const M = kit.mats;
  const room = new Room(kit, 'malkins-interior', dims);
  const { XW, ZB, ZP, FL, CY } = dims;
  const P = <T,>(a: readonly T[]) => rng.pick(a);

  // ---- Materials -----------------------------------------------------------------
  const oak = M.get('oak'), brass = M.get('brass'), cream = M.get('paint-cream'), plum = M.get('paint-plum');
  const gold = M.memo('mk-gold', () => new THREE.MeshStandardMaterial({ color: 0xf0c050, metalness: 1, roughness: 0.25, emissive: 0x6a4200, emissiveIntensity: 0.35 }));
  const floorMat = new THREE.MeshStandardMaterial({ map: parquetTexture('malkins-parquet'), roughness: 0.42, emissive: 0xffc890, emissiveIntensity: 0.05 });
  floorMat.emissiveMap = floorMat.map; floorMat.name = 'mk-floor';
  const paperMat = new THREE.MeshStandardMaterial({ map: damaskTexture('malkins-damask', '#9a4f86', '#b86aa2', '#f2c46a'), roughness: 0.8, emissive: 0xffb0d8, emissiveIntensity: 0.1 });
  paperMat.emissiveMap = paperMat.map; paperMat.name = 'mk-paper';
  const ceilMat = M.memo('mk-ceiling', () => { const m = M.get('plaster').clone(); m.color.set(0xfff0dc); m.emissive = new THREE.Color(0xffe0c0); m.emissiveMap = m.map; m.emissiveIntensity = 0.14; m.name = 'mk-ceiling'; return m; });
  const wains = M.memo('mk-wainscot', () => { const m = M.get('paint-cream').clone(); m.emissive = new THREE.Color(0xfff0d8); m.emissiveMap = m.map; m.emissiveIntensity = 0.08; m.name = 'mk-wainscot'; return m; });
  const velvet = M.tinted('velvet', 0xffb0c8, 'rose');
  const linen = M.tinted('plaster', 0xeadcc0, 'linen');
  const mirrorMat = M.memo('mk-mirror', () => { const t = mirrorTexture(); return new THREE.MeshStandardMaterial({ map: t, metalness: 0.55, roughness: 0.12, envMapIntensity: 1.3, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.32 }); });
  const weave = weaveTexture('malkins-weave');
  weave.repeat.set(4, 4);
  /** Plain cloth in any colour (the library velvet is already red, so tints would all turn maroon). */
  const cloth = (hex: number, glow = 0.14, side: THREE.Side = THREE.FrontSide) => M.memo(`mk-cloth-${hex}-${side}`, () => new THREE.MeshStandardMaterial({ color: hex, map: weave, roughness: 0.85, emissive: hex, emissiveIntensity: glow, side, name: `mk-cloth-${hex}` }) as THREE.MeshStandardMaterial) as THREE.MeshStandardMaterial;
  const jewel = (hex: number) => cloth(hex);
  const clothBase = M.memo('mk-cloth-white', () => new THREE.MeshStandardMaterial({ color: 0xffffff, map: weave, roughness: 0.85 }));

  room.shell({
    floor: floorMat, floorTile: 1.2, paper: paperMat, paperTile: 0.6, wainscot: wains, panel: cream, dado: 0.95,
    rail: gold, skirting: plum, cornice: cream, ceiling: ceilMat, ceilingTile: 1.5, partition: plum, pictureRail: gold,
  });
  const rBack = room.walls.back!, rRight = room.walls.right!, rLeft = room.walls.left!;
  const rPartR = room.walls.partR!, rPartL = room.walls.partL!;

  // ---- Instanced stock kinds ---------------------------------------------------------
  const inst = room.inst;
  inst.define('bolt', new THREE.CylinderGeometry(0.5, 0.5, 1, 18).rotateX(Math.PI / 2), M.displayFrom('mk-cloth', clothBase, 0.45));
  inst.define('core', new THREE.CylinderGeometry(0.5, 0.5, 1, 10).rotateX(Math.PI / 2), M.display('paint-cream', 0.35));
  inst.define('fold', new THREE.BoxGeometry(1, 1, 1), M.displayFrom('mk-cloth', clothBase, 0.45));
  const hatboxBase = M.memo('mk-hatbox-base', () => new THREE.MeshStandardMaterial({ map: stripeTexture('#ffffff', '#e8d8c8', 16, '#c8a050'), roughness: 0.7 }));
  inst.define('hatbox', merge(lathe([[0, 0], [0.5, 0], [0.5, 0.86], [0, 0.86]], 24), lathe([[0, 0.84], [0.53, 0.84], [0.53, 1], [0, 1]], 24)), M.displayFrom('mk-hatbox', hatboxBase, 0.45));
  inst.define('hat', merge(
    new THREE.CylinderGeometry(0.17, 0.17, 0.012, 24).translate(0, 0.006, 0),
    lathe([[0.09, 0], [0.075, 0.1], [0.05, 0.2], [0.025, 0.28], [0.005, 0.34], [0, 0.35]], 16),
  ), M.displayFrom('mk-cloth', clothBase, 0.45));
  inst.define('spool', merge(lathe([[0, 0], [0.5, 0], [0.5, 0.1], [0.36, 0.12], [0.36, 0.88], [0.5, 0.9], [0.5, 1], [0, 1]], 12)), M.displayFrom('mk-cloth', clothBase, 0.45));
  inst.define('button', new THREE.CylinderGeometry(0.5, 0.5, 0.25, 10), M.display('brass', 0.5));
  const robeHang = merge(
    lathe([[0, -1.32], [0.3, -1.32], [0.28, -1.0], [0.22, -0.55], [0.2, -0.2], [0.24, -0.08], [0.2, -0.02], [0.06, 0.0], [0, 0.0]], 16),
    new THREE.CapsuleGeometry(0.045, 0.62, 4, 8).rotateZ(0.18).translate(-0.24, -0.36, 0),
    new THREE.CapsuleGeometry(0.045, 0.62, 4, 8).rotateZ(-0.18).translate(0.24, -0.36, 0),
  ).scale(1, 1, 0.38);
  inst.define('robe', robeHang, M.displayFrom('mk-cloth', clothBase, 0.45));
  inst.define('hanger', merge(
    new THREE.TorusGeometry(0.035, 0.006, 6, 12, Math.PI * 1.4).rotateZ(-0.2).translate(0, 0.06, 0),
    new THREE.CylinderGeometry(0.008, 0.008, 0.46, 6).rotateZ(Math.PI / 2).translate(0, 0.0, 0),
  ), M.display('brass', 0.3));

  // ---- Pigeon-hole fabric wall (back) -----------------------------------------------------
  {
    const b = new GeometryBucket();
    const x0 = room.xl(ZB) + 0.1, x1 = 1.3, D = 0.42, z0 = ZB + 0.04;
    const base = FL + 0.85, top = FL + 3.3;
    const cols = Math.round((x1 - x0) / 0.36), rows = 7;
    const cw = (x1 - x0) / cols, rh = (top - base) / rows;
    // cupboard plinth with panelled doors
    b.box(plum, x1 - x0, 0.85, D + 0.04, 0.012, { x: (x0 + x1) / 2, y: FL + 0.425, z: z0 + (D + 0.04) / 2 });
    for (let i = 0; i < 6; i++) {
      const w = (x1 - x0) / 6, cx = x0 + w * (i + 0.5);
      b.box(plum, w - 0.1, 0.55, 0.03, 0.01, { x: cx, y: FL + 0.45, z: z0 + D + 0.05 });
      b.add(gold, new THREE.SphereGeometry(0.022, 10, 8), new THREE.Matrix4().makeTranslation(cx + (i % 2 ? -1 : 1) * (w / 2 - 0.1), FL + 0.5, z0 + D + 0.08));
    }
    b.box(oak, x1 - x0 + 0.06, 0.05, D + 0.12, 0.012, { x: (x0 + x1) / 2, y: base - 0.02, z: z0 + (D + 0.12) / 2 });
    b.box(cream, x1 - x0, top - base, 0.02, 0.004, { x: (x0 + x1) / 2, y: (base + top) / 2, z: z0 + 0.01 });
    for (let c = 0; c <= cols; c++) b.box(cream, 0.03, top - base, D, 0.006, { x: x0 + c * cw, y: (base + top) / 2, z: z0 + D / 2 });
    for (let r = 1; r <= rows; r++) b.box(cream, x1 - x0, 0.025, D, 0.006, { x: (x0 + x1) / 2, y: base + r * rh, z: z0 + D / 2 });
    b.box(gold, x1 - x0, 0.012, 0.012, 0.003, { x: (x0 + x1) / 2, y: base + 0.012, z: z0 + D + 0.006 });
    for (let r = 1; r <= rows; r++) b.box(gold, x1 - x0, 0.01, 0.01, 0.002, { x: (x0 + x1) / 2, y: base + r * rh + 0.013, z: z0 + D + 0.004 });
    b.add(cream, extrudeProfile(PROFILES.cornice(0.12), x1 - x0 + 0.12), new THREE.Matrix4().makeTranslation(x0 - 0.06, top + 0.0, z0 + D - 0.02));
    // brass ladder rail across the face
    b.add(brass, new THREE.CylinderGeometry(0.018, 0.018, x1 - x0, 10).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation((x0 + x1) / 2, top - 0.25, z0 + D + 0.1));
    for (const x of [x0 + 0.1, (x0 + x1) / 2, x1 - 0.1]) b.box(brass, 0.03, 0.03, 0.12, 0.004, { x, y: top - 0.25, z: z0 + D + 0.05 });
    room.staticG.add(b.build('pigeonholes'));
    // stock each cell
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const cx = x0 + (c + 0.5) * cw, cy = base + r * rh + 0.0125;
      const k = rng.next();
      if (k < 0.62) {
        const rad = rng.range(0.05, 0.065), n = Math.max(1, Math.floor((cw - 0.04) / (rad * 2.05)));
        const stack = rh > rad * 4.2 && rng.chance(0.5) ? 2 : 1;
        for (let s = 0; s < stack; s++) for (let i = 0; i < n; i++) {
          const x = cx - (n - 1) * rad * 1.02 + i * rad * 2.04, y = cy + rad + s * rad * 1.75, z = z0 + D / 2 + 0.02 + rng.range(-0.02, 0.02);
          const xx = s ? x + rad : x;
          if (s && i === n - 1) continue;
          inst.put('bolt', xx, y, z, { x: rad * 2, y: rad * 2, z: D - 0.04 }, P(JEWELS));
          inst.put('core', xx, y, z + 0.004, { x: rad * 0.55, y: rad * 0.55, z: D - 0.03 }, 0xe8dcc0);
        }
      } else if (k < 0.92) {
        let y = cy;
        const n = rng.int(3, 6);
        for (let i = 0; i < n && y < cy + rh - 0.06; i++) {
          const h = rng.range(0.03, 0.05);
          inst.put('fold', cx + rng.range(-0.01, 0.01), y + h / 2, z0 + D / 2 + 0.02, { x: cw - rng.range(0.05, 0.08), y: h * 0.96, z: D - rng.range(0.06, 0.12) }, P(JEWELS));
          y += h;
        }
      } else {
        for (let i = 0; i < 3; i++) inst.put('spool', cx - 0.08 + i * 0.08, cy, z0 + D / 2 + 0.06, { x: 0.06, y: 0.09, z: 0.06 }, P(JEWELS));
      }
    }
    // hat boxes along the top
    for (let x = x0 + 0.25; x < x1 - 0.1; x += rng.range(0.42, 0.6)) {
      if (Math.abs(x - 0.2) < 0.38) continue; // a gap for a hidden duck
      let y = top + 0.0;
      const n = rng.int(1, 2);
      for (let i = 0; i < n; i++) { const s = rng.range(0.32, 0.42) * (1 - i * 0.2); inst.put('hatbox', x + rng.range(-0.03, 0.03), y, z0 + 0.25, { x: s, y: s * 0.62, z: s }, P([0xffd0e0, 0xc8e8d8, 0xd8d0f8, 0xfff0c0, 0xffffff]), [0, rng.range(0, 6), 0]); y += s * 0.62; }
    }
    room.blockers.push({ x0: x0 - 0.3, x1: x1 + 0.05, z0: ZB, z1: z0 + D + 0.12 });
    // rolling library ladder leaning on the rail
    const lb = new GeometryBucket();
    const lx = -1.35, footZ = z0 + D + 0.75, topY = top - 0.25, topZ = z0 + D + 0.14;
    const len = Math.hypot(topY - FL, footZ - topZ), tilt = Math.atan2(footZ - topZ, topY - FL);
    for (const sx of [-0.22, 0.22]) lb.box(oak, 0.05, len, 0.06, 0.01, { x: lx + sx, y: FL + (topY - FL) / 2, z: (footZ + topZ) / 2 }, new THREE.Euler(-tilt, 0, 0));
    for (let i = 1; i < 11; i++) {
      const k = i / 11;
      lb.add(oak, new THREE.CylinderGeometry(0.018, 0.018, 0.44, 8).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(lx, FL + (topY - FL) * k, footZ + (topZ - footZ) * k));
    }
    for (const sx of [-0.22, 0.22]) {
      lb.add(brass, new THREE.TorusGeometry(0.035, 0.01, 6, 14).rotateY(Math.PI / 2), new THREE.Matrix4().makeTranslation(lx + sx, topY + 0.02, topZ - 0.02));
      lb.add(brass, new THREE.CylinderGeometry(0.03, 0.03, 0.03, 12).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(lx + sx, FL + 0.03, footZ));
    }
    room.staticG.add(lb.build('ladder'));
    room.blockers.push({ x0: lx - 0.3, x1: lx + 0.3, z0: z0 + D, z1: footZ + 0.1 });
  }

  // ---- Fitting room curtain (back right) ---------------------------------------------------
  {
    const x0 = 1.45, x1 = XW - 0.06, h = 2.45, z = ZB + 0.12;
    const b = new GeometryBucket();
    b.add(brass, new THREE.CylinderGeometry(0.02, 0.02, x1 - x0 + 0.1, 10).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation((x0 + x1) / 2, FL + h + 0.05, z));
    b.box(plum, x1 - x0 + 0.2, 0.34, 0.12, 0.02, { x: (x0 + x1) / 2, y: FL + h + 0.22, z: z + 0.02 });
    b.add(gold, extrudeProfile(PROFILES.cornice(0.06), x1 - x0 + 0.2), new THREE.Matrix4().makeTranslation(x0 - 0.1, FL + h + 0.39, z + 0.08));
    b.add(M.memo('mk-void', () => new THREE.MeshStandardMaterial({ color: 0x2a1020, roughness: 1, emissive: 0x401828, emissiveIntensity: 0.4 })), new THREE.PlaneGeometry(x1 - x0, h), new THREE.Matrix4().makeTranslation((x0 + x1) / 2, FL + h / 2, ZB + 0.07));
    room.staticG.add(b.build('fitting-rail'));
    room.frame(rBack, (x0 + x1) / 2 + XW, FL + h + 0.22, 0.9, 0.22, room.signMat('fitting', ['Fitting Room'], { w: 512, h: 128, ground: '#5a1f4a', ink: '#f6d690', accent: '#f6d690', font: "italic Georgia, serif" }, 0.35), gold, 0.02, 0.2);
    // pleated curtain: a sine-folded sheet that sways (two leaves, tied back slightly)
    const g = room.dyn('curtain');
    const sheet = (w: number) => {
      const geo = new THREE.PlaneGeometry(w, h, 28, 10);
      const p = geo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, 0.045 * Math.sin((x / w) * Math.PI * 14)); }
      geo.computeVertexNormals();
      return geo.translate(0, -h / 2, 0);
    };
    const cMat = cloth(0xc2386e, 0.22, THREE.DoubleSide);
    const leaves: THREE.Mesh[] = [];
    const lw = (x1 - x0) / 2 + 0.05;
    for (const sx of [-1, 1]) {
      const m = room.mesh(sheet(lw), cMat, g, (x0 + x1) / 2 + sx * lw / 2, FL + h, z + 0.03);
      leaves.push(m);
    }
    g.add(room.proxy(g, new THREE.BoxGeometry(x1 - x0, h, 0.2), (x0 + x1) / 2, FL + h / 2, z + 0.05));
    let t0 = -10;
    room.tick((_dt, t) => {
      const k = room.now - t0;
      const amp = 0.015 + (k > 0 && k < 4 ? 0.2 * Math.exp(-k * 1.3) : 0);
      leaves.forEach((l, i) => { l.rotation.x = -amp * (0.6 + 0.4 * Math.sin(t * 2.2 + i * 1.3)); l.rotation.z = amp * 0.4 * Math.sin(t * 1.7 + i); });
    });
    room.interactables.push({ object: g, activate(fx) { t0 = room.now; fx.sound('swish', room.toWorld(V3((x0 + x1) / 2, FL + 1.4, z))); fx.toast('Occupied! (Just a dress form trying on hats.)', 'rgba(184,48,106,0.85)'); } });
    room.blockers.push({ x0: x0 - 0.05, x1: XW, z0: ZB, z1: z + 0.25 });
  }

  // ---- Robe rail + hat shelf (left wall, which may run skewed) -----------------------------------
  const railU0 = 0.95, railU1 = rLeft.len - 0.7, railV = 0.34;
  {
    const r = rLeft, b = new GeometryBucket();
    const y = FL + 1.95, L = railU1 - railU0, um = (railU0 + railU1) / 2;
    b.add(brass, new THREE.CylinderGeometry(0.02, 0.02, L, 12).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(um, y, railV));
    for (const u of [railU0, um, railU1]) {
      b.add(brass, new THREE.CylinderGeometry(0.012, 0.012, railV, 8).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(u, y, railV / 2));
      b.add(brass, new THREE.CylinderGeometry(0.04, 0.04, 0.02, 12).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(u, y, 0.01));
    }
    for (const u of [railU0 - 0.02, railU1 + 0.02]) b.add(brass, new THREE.SphereGeometry(0.03, 10, 8), new THREE.Matrix4().makeTranslation(u, y, railV));
    // shelf above with brackets
    const ys = FL + 2.55;
    b.box(oak, L + 0.3, 0.04, 0.42, 0.01, { x: um, y: ys, z: 0.21 });
    b.box(gold, L + 0.3, 0.012, 0.012, 0.003, { x: um, y: ys + 0.01, z: 0.42 });
    for (const u of [railU0, um, railU1]) b.box(oak, 0.04, 0.2, 0.3, 0.01, { x: u, y: ys - 0.12, z: 0.15 }, new THREE.Euler(0.5, 0, 0));
    const g = b.build('robe-rail');
    g.applyMatrix4(r.m);
    room.staticG.add(g);
    const yaw = r.phi - Math.PI / 2;
    let k = 0;
    for (let u = railU0 + 0.12; u < railU1 - 0.1; u += rng.range(0.13, 0.19)) {
      const col = JEWELS[(k++ * 5 + rng.int(0, 2)) % JEWELS.length];
      const j = rng.range(-0.1, 0.1), sc = rng.range(0.92, 1.05);
      const p = at(r, u, y - 0.06, railV + 0.01), q = at(r, u, y - 0.03, railV);
      inst.put('robe', p.x, p.y, p.z, { x: sc, y: sc, z: 1 }, col, [0, yaw + j, 0]);
      inst.put('hanger', q.x, q.y, q.z, { x: 1, y: 1, z: 1 }, 0xffffff, [0, yaw + j, 0]);
    }
    for (let u = railU0 - 0.1; u < railU1 - 0.1; u += rng.range(0.38, 0.5)) {
      const p = at(r, u, ys + 0.02, 0.22);
      if (rng.chance(0.5)) {
        let yy = p.y;
        for (let i = 0; i < rng.int(1, 3); i++) { const sc = rng.range(0.28, 0.36) * (1 - i * 0.15); inst.put('hatbox', p.x, yy, p.z, { x: sc, y: sc * 0.6, z: sc }, P([0xffd0e0, 0xc8e8d8, 0xd8d0f8, 0xfff0c0, 0xffffff, 0xf8c8b0]), [0, rng.range(0, 6), 0]); yy += sc * 0.6; }
      } else inst.put('hat', p.x, p.y, p.z, { x: 1, y: rng.range(0.9, 1.2), z: 1 }, P(JEWELS), [rng.range(-0.1, 0.1), 0, rng.range(-0.15, 0.15)]);
    }
    const a = at(r, railU0 - 0.1, 0, 0.7), c = at(r, railU1 + 0.1, 0, 0.7), w0 = at(r, railU0 - 0.1, 0, 0), w1 = at(r, railU1 + 0.1, 0, 0);
    // conservative blockers in slices along the skewed wall
    for (let i = 0; i < 4; i++) {
      const t0 = i / 4, t1 = (i + 1) / 4;
      const z0 = a.z + (c.z - a.z) * t1, z1 = a.z + (c.z - a.z) * t0;
      room.blockers.push({ x0: Math.min(w0.x, w1.x) - 0.2, x1: Math.max(a.x + (c.x - a.x) * t0, a.x + (c.x - a.x) * t1), z0, z1 });
    }
  }

  // ---- Counter with spool rack (right wall) ------------------------------------------------------
  const counter = { x0: 1.85, x1: XW - 0.42, z0: -6.45, z1: -3.85, h: 0.96 };
  {
    const c = counter, b = new GeometryBucket();
    const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2, L = c.z1 - c.z0;
    b.box(plum, c.x1 - c.x0, c.h - 0.2, L, 0.02, { x: cx, y: FL + 0.06 + (c.h - 0.2) / 2, z: cz });
    b.box(plum, c.x1 - c.x0 - 0.04, 0.08, L - 0.04, 0.01, { x: cx, y: FL + 0.04, z: cz });
    // glass display case on top (front half)
    b.box(oak, c.x1 - c.x0 + 0.08, 0.05, L + 0.08, 0.015, { x: cx, y: FL + c.h - 0.12, z: cz });
    const glass = M.memo('mk-glass', () => new THREE.MeshStandardMaterial({ color: 0xf0f6ff, roughness: 0.04, transparent: true, opacity: 0.18, depthWrite: false, envMapIntensity: 1.6 }));
    b.box(cloth(0x4a1a4a, 0.1), c.x1 - c.x0 - 0.06, 0.02, L - 0.08, 0.005, { x: cx, y: FL + c.h - 0.085, z: cz });
    for (let i = 0; i < 4; i++) {
      // glass walls of the case
      const geo = i < 2 ? new THREE.PlaneGeometry(L - 0.04, 0.14) : new THREE.PlaneGeometry(c.x1 - c.x0 - 0.04, 0.14);
      const m = new THREE.Matrix4().makeRotationY(i < 2 ? (i ? -Math.PI / 2 : Math.PI / 2) : (i === 2 ? 0 : Math.PI));
      m.setPosition(i < 2 ? (i ? c.x1 - 0.02 : c.x0 + 0.02) : cx, FL + c.h - 0.02, i < 2 ? cz : (i === 2 ? c.z1 - 0.02 : c.z0 + 0.02));
      b.add(glass, geo, m);
    }
    b.add(glass, new THREE.PlaneGeometry(c.x1 - c.x0 - 0.04, L - 0.04).rotateX(-Math.PI / 2), new THREE.Matrix4().makeTranslation(cx, FL + c.h + 0.05, cz));
    for (const [x, z] of [[c.x0 + 0.02, c.z0 + 0.02], [c.x0 + 0.02, c.z1 - 0.02], [c.x1 - 0.02, c.z0 + 0.02], [c.x1 - 0.02, c.z1 - 0.02]]) b.box(brass, 0.02, 0.16, 0.02, 0.004, { x, y: FL + c.h - 0.02, z });
    b.box(brass, c.x1 - c.x0, 0.015, 0.015, 0.004, { x: cx, y: FL + c.h + 0.055, z: c.z0 + 0.02 });
    b.box(brass, c.x1 - c.x0, 0.015, 0.015, 0.004, { x: cx, y: FL + c.h + 0.055, z: c.z1 - 0.02 });
    b.box(brass, 0.015, 0.015, L, 0.004, { x: c.x0 + 0.02, y: FL + c.h + 0.055, z: cz });
    // panelled front (facing -x) with gold medallions
    for (let z = c.z0 + 0.3; z < c.z1 - 0.1; z += 0.62) {
      b.box(cream, 0.03, 0.5, 0.48, 0.01, { x: c.x0 - 0.01, y: FL + 0.5, z: z + 0.14 });
      b.box(plum, 0.02, 0.38, 0.36, 0.008, { x: c.x0 - 0.03, y: FL + 0.5, z: z + 0.14 });
      b.add(gold, new THREE.TorusGeometry(0.06, 0.01, 8, 20).rotateY(Math.PI / 2), new THREE.Matrix4().makeTranslation(c.x0 - 0.045, FL + 0.5, z + 0.14));
    }
    room.staticG.add(b.build('counter'));
    // buttons and ribbons in the case
    for (let i = 0; i < 40; i++) inst.put('button', rng.range(c.x0 + 0.08, c.x1 - 0.08), FL + c.h - 0.07, rng.range(c.z0 + 0.08, c.z1 - 0.08), { x: rng.range(0.025, 0.045), y: 0.04, z: rng.range(0.025, 0.045) }, P([0xffd060, 0xffffff, 0xe0e0f0, 0xc06080, 0x60a0e0, 0x80d0a0]));
    for (let i = 0; i < 5; i++) inst.put('spool', c.x0 + 0.12 + (i % 2) * 0.2, FL + c.h - 0.075, c.z0 + 0.3 + i * 0.4, { x: 0.12, y: 0.05, z: 0.12 }, P(JEWELS));
    room.blockers.push({ x0: c.x0 - 0.05, x1: XW, z0: c.z0 - 0.05, z1: c.z1 + 0.05 });

    // spool rack on the wall behind
    const sb = new GeometryBucket();
    const rz0 = -6.55, rz1 = -3.75, ry0 = FL + 1.3, ry1 = FL + 2.75, xw = XW - 0.02;
    sb.box(oak, 0.04, ry1 - ry0, rz1 - rz0, 0.01, { x: xw - 0.02, y: (ry0 + ry1) / 2, z: (rz0 + rz1) / 2 });
    const rows = 6;
    for (let r = 0; r <= rows; r++) sb.box(oak, 0.12, 0.025, rz1 - rz0, 0.006, { x: xw - 0.08, y: ry0 + (r * (ry1 - ry0)) / rows, z: (rz0 + rz1) / 2 });
    sb.add(cream, extrudeProfile(PROFILES.cornice(0.08), rz1 - rz0 + 0.1), new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(xw - 0.02, ry1 + 0.02, rz0 - 0.05));
    room.staticG.add(sb.build('spool-rack'));
    for (let r = 0; r < rows; r++) for (let z = rz0 + 0.06; z < rz1 - 0.05; z += 0.075) {
      inst.put('spool', xw - 0.08, ry0 + (r * (ry1 - ry0)) / rows + 0.013, z, { x: 0.06, y: 0.1, z: 0.06 }, JEWELS[(((r * 7 + Math.round(z * 13)) % JEWELS.length) + JEWELS.length) % JEWELS.length]);
    }
    // a fashion plate above
    const plate = new THREE.MeshStandardMaterial({ map: fashionPlate(), roughness: 0.8, emissive: 0xffffff, emissiveIntensity: 0.18 });
    plate.emissiveMap = plate.map;
    room.frame(rRight, 2.55, FL + 3.15, 0.95, 0.6, room.signMat('malkin-motto', ['Robes & Finery', 'fitted while you wait'], { w: 512, h: 256, ground: '#f6ead2', ink: '#5a1f4a', accent: '#c89a2a', italicLast: true }, 0.3), gold, 0.03);
    room.frame(rRight, 4.35, FL + 1.7, 0.55, 0.72, plate, gold, 0.03);
  }

  // ---- Fitting dais, footstool and three-way mirror ------------------------------------------------
  const dais = V3(0.45, 0, -4.75);
  {
    const b = new GeometryBucket();
    b.add(oak, lathe([[0, 0], [0.82, 0], [0.84, 0.02], [0.84, 0.1], [0.8, 0.12], [0, 0.12]], 48), new THREE.Matrix4().makeTranslation(dais.x, FL, dais.z));
    b.add(velvet, lathe([[0, 0.12], [0.76, 0.12], [0.78, 0.135], [0, 0.135]], 48), new THREE.Matrix4().makeTranslation(dais.x, FL, dais.z));
    b.add(gold, new THREE.TorusGeometry(0.83, 0.012, 6, 64).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(dais.x, FL + 0.1, dais.z));
    // round tufted footstool
    b.add(oak, lathe([[0, 0], [0.24, 0], [0.25, 0.02], [0.2, 0.06], [0.2, 0.26], [0, 0.26]], 32), new THREE.Matrix4().makeTranslation(dais.x, FL + 0.135, dais.z));
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; b.add(oak, lathe([[0, 0], [0.03, 0], [0.025, 0.06], [0.035, 0.1], [0, 0.11]], 10), new THREE.Matrix4().makeTranslation(dais.x + Math.cos(a) * 0.19, FL + 0.135, dais.z + Math.sin(a) * 0.19)); }
    b.add(cloth(0x8a3a9a, 0.12), new THREE.SphereGeometry(0.27, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.42, 1), new THREE.Matrix4().makeTranslation(dais.x, FL + 0.38, dais.z));
    b.add(gold, new THREE.TorusGeometry(0.26, 0.012, 6, 40).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(dais.x, FL + 0.385, dais.z));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.add(gold, new THREE.SphereGeometry(0.012, 8, 6), new THREE.Matrix4().makeTranslation(dais.x + Math.cos(a) * 0.14, FL + 0.48, dais.z + Math.sin(a) * 0.14)); }
    room.staticG.add(b.build('dais'));
    room.circles.push({ x: dais.x, z: dais.z, r: 0.86 });
  }
  // three-way mirror behind the dais (facing the front)
  {
    const g = room.dyn('mirror');
    const mz = dais.z - 1.25, w = 0.66, h = 1.85, y0 = FL + 0.16;
    g.position.set(dais.x, 0, mz);
    const panel = (parent: THREE.Object3D) => {
      const pb = new GeometryBucket();
      pb.box(gold, w + 0.1, 0.08, 0.06, 0.015, { x: 0, y: y0 + h + 0.04, z: 0 });
      pb.box(gold, w + 0.1, 0.08, 0.06, 0.015, { x: 0, y: y0 - 0.04, z: 0 });
      for (const sx of [-1, 1]) pb.box(gold, 0.06, h + 0.1, 0.06, 0.015, { x: sx * (w / 2 + 0.02), y: y0 + h / 2, z: 0 });
      // arched crest
      const crest = new THREE.Shape();
      crest.moveTo(-w / 2 - 0.05, 0); crest.quadraticCurveTo(0, 0.42, w / 2 + 0.05, 0); crest.lineTo(-w / 2 - 0.05, 0);
      pb.add(gold, new THREE.ExtrudeGeometry(crest, { depth: 0.04, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 1, curveSegments: 16 }), new THREE.Matrix4().makeTranslation(0, y0 + h + 0.07, -0.02));
      pb.add(gold, new THREE.SphereGeometry(0.035, 10, 8), new THREE.Matrix4().makeTranslation(0, y0 + h + 0.32, 0));
      pb.box(plum, w + 0.06, h + 0.06, 0.03, 0.008, { x: 0, y: y0 + h / 2, z: -0.035 });
      pb.add(mirrorMat, new THREE.PlaneGeometry(w, h), new THREE.Matrix4().makeTranslation(0, y0 + h / 2, 0.012));
      parent.add(pb.build('mirror-panel'));
    };
    panel(g);
    for (const sx of [-1, 1]) {
      const hinge = new THREE.Group();
      hinge.position.set(sx * (w / 2 + 0.06), 0, 0);
      hinge.rotation.y = -sx * 0.62;
      g.add(hinge);
      const inner = new THREE.Group();
      inner.position.set(sx * (w / 2 + 0.05), 0, 0);
      hinge.add(inner);
      panel(inner);
    }
    // glint: an additive diagonal streak that sweeps across the centre glass
    // (a streak texture scrolled across a plane exactly the size of the glass, so it never spills)
    const streak = (() => {
      const cnv = document.createElement('canvas'); cnv.width = 256; cnv.height = 64;
      const c2 = cnv.getContext('2d')!;
      c2.fillStyle = '#000'; c2.fillRect(0, 0, 256, 64);
      const gr = c2.createLinearGradient(0, 0, 40, 0);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,248,235,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      c2.fillStyle = gr; c2.fillRect(0, 0, 40, 64);
      const t = canvasTexture(cnv);
      t.wrapT = THREE.ClampToEdgeWrapping;
      return t;
    })();
    const glintMat = new THREE.MeshBasicMaterial({ map: streak, color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const gGeo = new THREE.PlaneGeometry(w, h);
    { const uv = gGeo.getAttribute('uv') as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (w / 1.6) + uv.getY(i) * 0.35); } // slanted streak
    const glint = room.mesh(gGeo, glintMat, g, 0, y0 + h / 2, 0.016);
    const mask = room.proxy(g, new THREE.BoxGeometry(w * 2.6, h + 0.4, 0.4), 0, y0 + h / 2, -0.1);
    void mask;
    room.bake(g, [glint]);
    let t0 = -10;
    room.tick((_dt, t) => {
      const k = room.now - t0;
      const ph = k > 0 && k < 1.2 ? k / 1.2 : ((t * 0.12) % 1);
      const strong = k > 0 && k < 1.2;
      streak.offset.x = 0.3 - ph * 0.9;
      glintMat.opacity = Math.sin(ph * Math.PI) * (strong ? 0.9 : 0.25) * (strong || ((t * 0.12) % 2) < 1 ? 1 : 0);
    });
    room.interactables.push({
      object: g, activate(fx) {
        t0 = room.now;
        const p = room.toWorld(V3(dais.x, FL + 1.3, mz + 0.1));
        fx.sparkle(p, [C(0xffffff), C(0xffe0f0), C(0xc0e8ff)], 80, 1.6);
        fx.sound('chime', p);
        fx.toast(P(['“Oh, that colour does wonders for you, dear.”', '“Stand up straight — there. Marvellous.”', '“Simply dashing. Shall I wrap it?”']), 'rgba(232,170,220,0.85)');
      },
    });
    room.blockers.push({ x0: dais.x - 1.0, x1: dais.x + 1.0, z0: mz - 0.2, z1: mz + 0.4 });
  }

  // ---- Dress forms wearing robes -------------------------------------------------------------------------
  const formSpots: [number, number, number, number][] = [[-1.4, -3.1, 0.5, 0], [-1.12, -5.95, 0.6, 2], [1.25, -2.95, -0.45, 6]];
  formSpots.forEach(([x, z, yaw, ci], idx) => {
    const g = room.dyn(`dress-form-${idx}`);
    g.position.set(x, FL, z);
    g.rotation.y = yaw;
    const body = new THREE.Group();
    g.add(body);
    // tripod castor base and pole
    const sb = new GeometryBucket();
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; sb.box(oak, 0.34, 0.04, 0.05, 0.01, { x: Math.cos(a) * 0.15, y: 0.06, z: Math.sin(a) * 0.15 }, new THREE.Euler(0, -a, 0)); sb.add(brass, new THREE.SphereGeometry(0.025, 8, 6), new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.3, 0.025, Math.sin(a) * 0.3)); }
    sb.add(brass, new THREE.CylinderGeometry(0.018, 0.022, 0.9, 10), new THREE.Matrix4().makeTranslation(0, 0.5, 0));
    room.staticG.add(sb.build('form-base').translateX(x).translateY(FL).translateZ(z));
    // torso (faceless form) on the body group
    room.mesh(lathe([[0, 0.92], [0.13, 0.92], [0.16, 1.0], [0.135, 1.12], [0.15, 1.24], [0.17, 1.34], [0.16, 1.42], [0.09, 1.47], [0.045, 1.5], [0.045, 1.58], [0, 1.6]], 28).scale(1, 1, 0.78), linen, body);
    room.mesh(lathe([[0, 1.58], [0.05, 1.58], [0.055, 1.62], [0.03, 1.66], [0, 1.67]], 14), oak, body); // neck cap knob
    // the robe: open-fronted, flared, with a lining, a collar and sleeves
    const robeMat = new THREE.MeshStandardMaterial({ map: weave, roughness: 0.8 });
    robeMat.color.set(JEWELS[ci]); robeMat.emissive = new THREE.Color(JEWELS[ci]); robeMat.emissiveIntensity = 0.14; robeMat.side = THREE.DoubleSide; robeMat.name = `mk-robe-${idx}`;
    const robeGeo = new THREE.LatheGeometry([[0.4, 0.06], [0.36, 0.3], [0.29, 0.7], [0.22, 1.05], [0.19, 1.22], [0.2, 1.36], [0.18, 1.44], [0.08, 1.5]].map(([r, y]) => new THREE.Vector2(r, y)), 40, 0.28, Math.PI * 2 - 0.56);
    // fold ripples down the skirt
    { const p = robeGeo.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const xx = p.getX(i), zz = p.getZ(i), yy = p.getY(i); const a = Math.atan2(zz, xx), k = Math.max(0, 1.1 - yy) * 0.06; p.setX(i, xx * (1 + k * Math.sin(a * 9))); p.setZ(i, zz * 0.82 * (1 + k * Math.sin(a * 9))); } robeGeo.computeVertexNormals(); }
    const robe = room.mesh(robeGeo, robeMat, body);
    room.mesh(new THREE.TorusGeometry(0.17, 0.035, 8, 28, Math.PI * 1.6).rotateZ(-1.3 * Math.PI).rotateX(Math.PI / 2).scale(1, 1, 0.8), robeMat, body, 0, 1.44, 0);
    for (const sx of [-1, 1]) {
      const sl = room.mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.62, 14, 1, true), robeMat, body, sx * 0.25, 1.12, 0);
      sl.rotation.z = sx * 0.2;
    }
    room.mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.2, 6), gold, body, 0, 0.75, 0.165).scale.z = 0.3; // gold piping placket
    room.bake(body, [robe]);
    room.circles.push({ x, z, r: 0.45 });
    const palette = [...JEWELS.slice(0, 9)];
    let idxCol = ci, t0 = -10;
    const from = new THREE.Color(), to = new THREE.Color().set(JEWELS[ci]);
    room.tick((_dt, t) => {
      body.rotation.y = 0.18 * Math.sin(t * 0.35 + idx * 2);
      const k = room.now - t0;
      if (k >= 0 && k < 0.8) {
        const e = k / 0.8;
        robeMat.color.copy(from).lerp(to, e); robeMat.emissive.copy(robeMat.color);
        body.position.y = 0.05 * Math.sin(e * Math.PI);
        body.rotation.y += e * Math.PI * 2;
      }
    });
    room.proxy(g, new THREE.CylinderGeometry(0.42, 0.42, 1.7, 10), 0, 0.85, 0);
    room.interactables.push({
      object: g, activate(fx) {
        from.copy(robeMat.color);
        idxCol = (idxCol + 1 + rng.int(0, 2)) % palette.length;
        to.set(palette[idxCol]);
        t0 = room.now;
        const p = room.toWorld(V3(x, FL + 1.1, z));
        fx.sparkle(p, [to.clone().multiplyScalar(2), C(0xffe8a0), C(0xffffff)], 60, 1.4);
        fx.sound('swish', p);
        fx.toast(P(['A swirl — and a new colour!', 'Recoloured, re-hemmed, rather fetching.', 'The robe blushes a fresh shade.']), 'rgba(200,120,200,0.8)');
      },
    });
  });

  // ---- Self-measuring tape (a ribbon geometry rewritten each frame) ------------------------------------
  {
    const N = 90, LEN = 1.6, W = 0.026;
    const pos = new Float32Array((N + 1) * 2 * 3), nor = new Float32Array((N + 1) * 2 * 3), uv = new Float32Array((N + 1) * 2 * 2);
    const idx: number[] = [];
    for (let i = 0; i <= N; i++) {
      uv.set([(i / N) * 6, 0, (i / N) * 6, 1], i * 4);
      if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const tapeMat = new THREE.MeshStandardMaterial({ map: tapeTexture(), side: THREE.DoubleSide, roughness: 0.6, emissive: 0xffe080, emissiveIntensity: 0.25 });
    tapeMat.emissiveMap = tapeMat.map;
    const tape = new THREE.Mesh(geo, tapeMat);
    tape.frustumCulled = false;
    tape.name = 'tape-measure';
    room.group.add(tape);
    // brass tip
    const tip = room.mesh(new THREE.BoxGeometry(0.03, 0.03, 0.012), brass, room.group);
    const hit = room.dyn('tape-hit');
    room.proxy(hit, new THREE.SphereGeometry(0.45, 10, 8));
    const c0 = V3(dais.x, FL + 0.95, dais.z);
    let t0 = -10;
    const pts: THREE.Vector3[] = Array.from({ length: N + 1 }, () => V3(0, 0, 0));
    const tang = V3(0, 0, 0), side = V3(0, 0, 0), nrm = V3(0, 0, 0), up = V3(0, 1, 0), idle = V3(0, 0, 0), hel = V3(0, 0, 0);
    room.tick((_dt, t) => {
      const k = room.now - t0;
      const wrap = k > 0 && k < 5 ? Math.min(1, k / 0.6) * Math.min(1, Math.max(0, (5 - k) / 0.8)) : 0;
      const ew = wrap * wrap * (3 - 2 * wrap);
      // idle: a lazy floating figure-of-eight beside the dais
      const cx = dais.x + 0.95 + 0.15 * Math.sin(t * 0.4), cz = dais.z + 0.35, cy = FL + 1.35 + 0.08 * Math.sin(t * 0.7);
      for (let i = 0; i <= N; i++) {
        const s = i / N;
        const a = s * Math.PI * 2 + t * 0.6;
        idle.set(cx + 0.42 * Math.sin(a) * (0.6 + 0.4 * s), cy + 0.16 * Math.sin(2 * a) + 0.05 * Math.sin(s * 14 - t * 3), cz + 0.25 * Math.cos(a) * s);
        const ha = s * Math.PI * 6 + k * 5;
        hel.set(c0.x + Math.cos(ha) * 0.3, FL + 0.55 + s * 1.15 + 0.03 * Math.sin(k * 6), c0.z + Math.sin(ha) * 0.24);
        pts[i].copy(idle).lerp(hel, ew);
      }
      for (let i = 0; i <= N; i++) {
        tang.copy(pts[Math.min(N, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize();
        side.copy(up).addScaledVector(tang, -tang.dot(up)).normalize();
        nrm.crossVectors(tang, side).normalize();
        pos.set([pts[i].x + side.x * W / 2, pts[i].y + side.y * W / 2, pts[i].z + side.z * W / 2, pts[i].x - side.x * W / 2, pts[i].y - side.y * W / 2, pts[i].z - side.z * W / 2], i * 6);
        nor.set([nrm.x, nrm.y, nrm.z, nrm.x, nrm.y, nrm.z], i * 6);
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.normal.needsUpdate = true;
      tip.position.copy(pts[N]);
      tip.lookAt(pts[N - 1]);
      hit.position.set(cx, cy, cz).lerp(c0.clone().setY(FL + 1.1), ew);
      void LEN;
    });
    room.interactables.push({
      object: hit, activate(fx) {
        t0 = room.now;
        fx.sound('swish', room.toWorld(c0));
        fx.toast(P(['Chest 38, sleeve 31… and a smidge.', 'Inside leg: perfectly average. How thrilling.', 'Measured, noted, and slightly tickled.']), 'rgba(255,216,74,0.85)');
      },
    });
  }

  // ---- Hovering pins (one InstancedMesh, matrices per frame) ----------------------------------------------
  {
    const NP = 16;
    const pinGeo = merge(new THREE.CylinderGeometry(0.0025, 0.0025, 0.11, 5).translate(0, -0.055, 0), new THREE.SphereGeometry(0.011, 10, 8));
    const pinMat = M.memo('mk-pin', () => new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.6, roughness: 0.25, emissive: 0xffffff, emissiveIntensity: 0.25 }));
    const pins = new THREE.InstancedMesh(pinGeo, pinMat, NP);
    pins.frustumCulled = false;
    const heads = [0xff3060, 0xffd040, 0x40a0ff, 0x60e090, 0xff80d0, 0xffffff];
    for (let i = 0; i < NP; i++) pins.setColorAt(i, C(heads[i % heads.length]));
    room.group.add(pins);
    // a tomato pin cushion on the counter (where they dart to)
    const cush = V3(counter.x0 + 0.22, FL + counter.h + 0.1, counter.z1 - 0.35);
    const cb = new GeometryBucket();
    cb.add(cloth(0xe83040), new THREE.SphereGeometry(0.07, 18, 12).scale(1, 0.75, 1), new THREE.Matrix4().makeTranslation(cush.x, cush.y, cush.z));
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; cb.add(cloth(0x40a040), new THREE.ConeGeometry(0.018, 0.05, 6).rotateZ(Math.PI / 2 - 0.3).rotateY(-a), new THREE.Matrix4().makeTranslation(cush.x + Math.cos(a) * 0.025, cush.y + 0.055, cush.z + Math.sin(a) * 0.025)); }
    room.staticG.add(cb.build('pin-cushion'));
    const hit = room.dyn('pins-hit');
    room.proxy(hit, new THREE.TorusGeometry(0.55, 0.16, 6, 16).rotateX(Math.PI / 2));
    hit.position.set(dais.x, FL + 1.75, dais.z);
    let t0 = -10;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = V3(0, 0, 0), dir = V3(0, 0, 0), one = V3(1, 1, 1), down = V3(0, -1, 0);
    room.tick((_dt, t) => {
      const k = room.now - t0;
      const go = k > 0 && k < 4.5 ? Math.min(1, k / 0.7) * Math.min(1, (4.5 - k) / 0.9) : 0;
      const e = go * go * (3 - 2 * go);
      for (let i = 0; i < NP; i++) {
        const a = (i / NP) * Math.PI * 2 + t * 0.35;
        const ring = V3(dais.x + Math.cos(a) * 0.55, FL + 1.75 + 0.06 * Math.sin(t * 1.3 + i), dais.z + Math.sin(a) * 0.55);
        const target = V3(cush.x + Math.cos(i * 2.4) * 0.05, cush.y + 0.07 + (i % 3) * 0.01, cush.z + Math.sin(i * 2.4) * 0.05);
        p.copy(ring).lerp(target, e);
        p.y += Math.sin(e * Math.PI) * 0.4;
        dir.set(Math.cos(a), 0.6, Math.sin(a)).normalize().lerp(V3(0, 1, 0), e).normalize();
        q.setFromUnitVectors(down.clone().negate(), dir);
        m4.compose(p, q, one);
        pins.setMatrixAt(i, m4);
      }
      pins.instanceMatrix.needsUpdate = true;
    });
    room.interactables.push({ object: hit, activate(fx) { t0 = room.now; fx.sound('jingle', room.toWorld(hit.position)); fx.toast('Pins! Back in your cushion, all of you.', 'rgba(255,80,120,0.8)'); } });
  }

  // ---- Shears on the counter ------------------------------------------------------------------------------
  {
    const g = room.dyn('shears');
    const base = V3(counter.x0 + 0.25, FL + counter.h + 0.06, -5.0);
    g.position.copy(base);
    g.rotation.y = 0.9;
    const steel = M.memo('mk-steel', () => new THREE.MeshStandardMaterial({ color: 0xd8dce4, metalness: 1, roughness: 0.18, emissive: 0x303038, emissiveIntensity: 0.4 }));
    const blade = (sx: number) => {
      const pivot = new THREE.Group();
      g.add(pivot);
      const s = new THREE.Shape();
      s.moveTo(0, -0.008); s.lineTo(0.2, -0.002 * sx); s.lineTo(0.2, 0.004); s.quadraticCurveTo(0.08, 0.02, 0, 0.012); s.lineTo(0, -0.008);
      const bm = room.mesh(new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: false }), steel, pivot, 0, 0, sx * 0.003);
      bm.rotation.x = Math.PI / 2;
      const ring = room.mesh(new THREE.TorusGeometry(0.03, 0.007, 8, 20), gold, pivot, -0.07, 0, sx * 0.004);
      ring.rotation.x = Math.PI / 2;
      room.mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.05, 6).rotateZ(Math.PI / 2), gold, pivot, -0.03, 0, sx * 0.004);
      return pivot;
    };
    const a = blade(1), bl = blade(-1);
    room.mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.016, 10), gold, g, 0, 0, 0);
    room.proxy(g, new THREE.BoxGeometry(0.4, 0.15, 0.2), 0.03, 0.03, 0);
    room.bake(a); room.bake(bl);
    // a fabric bolt being cut, unrolled across the counter
    const fb = new GeometryBucket();
    fb.add(jewel(0x1f6a4a), new THREE.CylinderGeometry(0.07, 0.07, 0.5, 20).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(counter.x0 + 0.3, FL + counter.h + 0.13, -5.75));
    fb.add(jewel(0x1f6a4a), new THREE.BoxGeometry(0.42, 0.006, 0.6), new THREE.Matrix4().makeTranslation(counter.x0 + 0.26, FL + counter.h + 0.065, -5.3));
    room.staticG.add(fb.build('cut-cloth'));
    let t0 = -10;
    room.tick((_dt, t) => {
      const k = room.now - t0;
      let open = 0.12 + 0.05 * Math.sin(t * 0.8);
      const idleSnip = (t % 9) > 8.4 ? Math.abs(Math.sin((t % 9 - 8.4) * Math.PI * 3.3)) * 0.5 : 0;
      open = Math.max(open, idleSnip);
      let hop = 0, spin = 0;
      if (k > 0 && k < 2.6) {
        hop = Math.sin(Math.min(1, k / 2.6) * Math.PI) * 0.28;
        open = 0.05 + 0.45 * Math.abs(Math.sin(k * 9));
        spin = k * 2.2;
      }
      a.rotation.y = open / 2; bl.rotation.y = -open / 2;
      g.position.set(base.x, base.y + hop, base.z);
      g.rotation.set(hop * 1.5, 0.9 + spin, 0);
    });
    room.interactables.push({
      object: g, activate(fx) {
        t0 = room.now;
        const p = room.toWorld(V3(base.x, base.y + 0.25, base.z));
        fx.sound('snip', p);
        setTimeout(() => fx.sound('snip', p), 260);
        setTimeout(() => fx.sound('snip', p), 520);
        fx.sparkle(p, [C(0x1f6a4a), C(0xc0507a), C(0xffd040), C(0x5a2a9a)], 50, 1.2);
        fx.toast('Snip-snip! Off with the excess hem.', 'rgba(200,210,230,0.85)');
      },
    });
  }

  // ---- Order book with a self-writing quill ------------------------------------------------------------------
  {
    const pad = V3(counter.x0 + 0.28, FL + counter.h + 0.07, -4.35);
    const ob = new GeometryBucket();
    ob.box(M.tinted('leather', 0x6a1f3a, 'ledger'), 0.32, 0.03, 0.42, 0.006, { x: pad.x, y: pad.y, z: pad.z }, new THREE.Euler(0, 0.15, 0));
    const pageTex = (() => {
      const cnv = document.createElement('canvas'); cnv.width = 128; cnv.height = 160;
      const g = cnv.getContext('2d')!;
      g.fillStyle = '#f4ead0'; g.fillRect(0, 0, 128, 160);
      g.strokeStyle = 'rgba(60,30,60,0.7)'; g.lineWidth = 1.4;
      for (let y = 18; y < 150; y += 10) { g.beginPath(); g.moveTo(10, y); for (let x = 10; x < 110 - (y % 30); x += 4) g.lineTo(x, y + Math.sin(x * 0.9 + y) * 1.6); g.stroke(); }
      return canvasTexture(cnv, false);
    })();
    ob.add(M.memo('mk-page', () => new THREE.MeshStandardMaterial({ map: pageTex, emissiveMap: pageTex, emissive: 0xffffff, emissiveIntensity: 0.2, roughness: 0.9 })), new THREE.PlaneGeometry(0.28, 0.38).rotateX(-Math.PI / 2), new THREE.Matrix4().makeRotationY(0.15).setPosition(pad.x, pad.y + 0.0165, pad.z));
    ob.add(M.get('paint-charcoal'), lathe([[0, 0], [0.03, 0], [0.034, 0.04], [0.015, 0.055], [0, 0.055]]), new THREE.Matrix4().makeTranslation(pad.x + 0.02, pad.y + 0.015, pad.z - 0.3));
    room.staticG.add(ob.build('order-book'));
    const g = room.dyn('quill');
    const feather = M.memo('mk-feather', () => new THREE.MeshStandardMaterial({ color: 0xf8f0ff, roughness: 0.7, emissive: 0xffd0f0, emissiveIntensity: 0.3, side: THREE.DoubleSide }));
    const vane = new THREE.Shape();
    vane.moveTo(0, 0); vane.quadraticCurveTo(0.04, 0.12, 0.012, 0.3); vane.quadraticCurveTo(-0.025, 0.14, 0, 0);
    room.mesh(new THREE.ShapeGeometry(vane, 10), feather, g, 0, 0.03, 0);
    room.mesh(new THREE.CylinderGeometry(0.002, 0.003, 0.34, 5).translate(0, 0.17, 0), M.tinted('plaster', 0xe8dcc0, 'quill'), g);
    room.proxy(g, new THREE.SphereGeometry(0.14, 8, 6), 0, 0.15, 0);
    room.bake(g);
    let t0 = -10;
    room.tick((_dt, t) => {
      const k = room.now - t0;
      const fast = k > 0 && k < 3 ? 3 : 1;
      const tt = t * fast;
      g.position.set(pad.x - 0.06 + 0.05 * Math.sin(tt * 2.1), pad.y + 0.03 + 0.012 * Math.abs(Math.sin(tt * 9)), pad.z - 0.1 + ((tt * 0.05) % 0.2));
      g.rotation.set(-0.35 + 0.05 * Math.sin(tt * 9), 0.3, -0.3 + 0.08 * Math.sin(tt * 4.5));
    });
    room.interactables.push({ object: g, activate(fx) { t0 = room.now; fx.sound('swish', room.toWorld(pad)); fx.toast('New order: a midnight-blue cloak with star-stitched cuffs, by Thursday.', 'rgba(240,220,255,0.85)'); } });
  }

  // ---- Hat stand and hat-box tower by the entrance ------------------------------------------------------------
  {
    const b = new GeometryBucket();
    const hx = 2.3, hz = ZP - 0.42;
    b.add(oak, lathe([[0, 0], [0.22, 0], [0.22, 0.03], [0.05, 0.06], [0.03, 0.2], [0.025, 1.75], [0.04, 1.8], [0, 1.85]], 16), new THREE.Matrix4().makeTranslation(hx, FL, hz));
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.3; b.add(brass, new THREE.CylinderGeometry(0.01, 0.01, 0.22, 6).rotateZ(0.8).rotateY(-a), new THREE.Matrix4().makeTranslation(hx + Math.cos(a) * 0.08, FL + 1.68, hz + Math.sin(a) * 0.08)); }
    room.staticG.add(b.build('hat-stand'));
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.3; inst.put('hat', hx + Math.cos(a) * 0.14, FL + 1.72 - i * 0.02, hz + Math.sin(a) * 0.14, { x: 1, y: 1.1, z: 1 }, JEWELS[i * 3], [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]); }
    room.circles.push({ x: hx, z: hz, r: 0.25 });
    let y = FL;
    const tz = ZP - 0.45, tx = room.xl(tz) + 0.32;
    for (let i = 0; i < 4; i++) { const s = 0.5 - i * 0.07; inst.put('hatbox', tx + rng.range(-0.02, 0.02), y, tz, { x: s, y: s * 0.62, z: s }, [0xffd0e0, 0xc8e8d8, 0xd8d0f8, 0xfff0c0][i], [0, i * 0.7, 0]); y += s * 0.62; }
    room.circles.push({ x: tx, z: tz, r: 0.3 });
    // a velvet pouffe by the mirror for waiting companions
    const pb = new GeometryBucket();
    pb.add(velvet, lathe([[0, 0.06], [0.28, 0.06], [0.3, 0.18], [0.28, 0.36], [0.2, 0.42], [0, 0.42]], 28), new THREE.Matrix4().makeTranslation(-1.0, FL, -4.45));
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; pb.add(gold, new THREE.CylinderGeometry(0.02, 0.015, 0.07, 8), new THREE.Matrix4().makeTranslation(-1.0 + Math.cos(a) * 0.22, FL + 0.035, -4.45 + Math.sin(a) * 0.22)); }
    room.staticG.add(pb.build('pouffe'));
    room.circles.push({ x: -1.0, z: -4.45, r: 0.32 });
  }

  // ---- Partition posters and rugs ---------------------------------------------------------------------------
  room.frame(rPartR, Math.max(0.5, rPartR.len / 2 - 0.1), FL + 1.9, 1.0, 0.62, room.signMat('alterations', ['ALTERATIONS', 'hems · sleeves · enchantments'], { ground: '#5a1f4a', ink: '#f6d690', accent: '#f6d690', italicLast: true }, 0.3), gold);
  room.frame(rPartL, Math.max(0.5, rPartL.len / 2 + 0.1), FL + 1.9, 1.0, 0.62, room.signMat('uniforms', ['Travelling Cloaks', 'lined · hooded · warm'], { ground: '#f6ead2', ink: '#3a1a3a', accent: '#7a2a78', italicLast: true }, 0.3), gold);
  {
    const rugTex = (() => {
      const S = 256, cnv = document.createElement('canvas'); cnv.width = S; cnv.height = S * 1.6;
      const g = cnv.getContext('2d')!;
      g.fillStyle = '#7a1f4a'; g.fillRect(0, 0, S, S * 1.6);
      g.strokeStyle = '#f2c46a'; g.lineWidth = 6; g.strokeRect(10, 10, S - 20, S * 1.6 - 20);
      g.fillStyle = '#4a1240'; g.fillRect(24, 24, S - 48, S * 1.6 - 48);
      g.fillStyle = '#d06090';
      for (let i = 0; i < 5; i++) { const y = 60 + i * 70; g.beginPath(); g.moveTo(S / 2, y - 26); g.lineTo(S / 2 + 40, y); g.lineTo(S / 2, y + 26); g.lineTo(S / 2 - 40, y); g.fill(); }
      g.fillStyle = '#f2c46a';
      for (let i = 0; i < 5; i++) { const y = 60 + i * 70; g.beginPath(); g.arc(S / 2, y, 7, 0, Math.PI * 2); g.fill(); }
      return canvasTexture(cnv, false);
    })();
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.3).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.95, emissive: 0xffffff, emissiveMap: rugTex, emissiveIntensity: 0.06 }));
    rug.position.set(0, FL + 0.004, -2.95);
    room.staticG.add(rug);
  }

  // ---- Ceiling: rose + candle chandelier, wall sconces ------------------------------------------------------
  {
    const b = new GeometryBucket();
    const cx = dais.x, cz = dais.z + 0.3;
    b.add(cream, lathe([[0, 0], [0.45, 0], [0.42, -0.03], [0.3, -0.05], [0.15, -0.07], [0, -0.08]], 40), new THREE.Matrix4().makeTranslation(cx, CY, cz));
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; b.add(cream, new THREE.SphereGeometry(0.04, 8, 6).scale(1.6, 0.5, 0.8).rotateY(-a), new THREE.Matrix4().makeTranslation(cx + Math.cos(a) * 0.34, CY - 0.02, cz + Math.sin(a) * 0.34)); }
    b.add(brass, new THREE.CylinderGeometry(0.012, 0.012, 0.6, 8), new THREE.Matrix4().makeTranslation(cx, CY - 0.38, cz));
    b.add(brass, lathe([[0, 0], [0.08, 0.02], [0.1, 0.08], [0.06, 0.16], [0, 0.2]], 20), new THREE.Matrix4().makeTranslation(cx, CY - 0.88, cz));
    b.add(brass, new THREE.TorusGeometry(0.42, 0.015, 8, 48).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(cx, CY - 0.8, cz));
    b.add(brass, new THREE.TorusGeometry(0.24, 0.012, 8, 36).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(cx, CY - 0.62, cz));
    const flame = M.glow(0xffc070, 3.2);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2, r = i % 2 ? 0.42 : 0.24, y = i % 2 ? CY - 0.8 : CY - 0.62;
      b.add(brass, new THREE.CylinderGeometry(0.03, 0.02, 0.03, 12), new THREE.Matrix4().makeTranslation(cx + Math.cos(a) * r, y + 0.01, cz + Math.sin(a) * r));
      b.add(cream, new THREE.CylinderGeometry(0.014, 0.014, 0.1, 8), new THREE.Matrix4().makeTranslation(cx + Math.cos(a) * r, y + 0.07, cz + Math.sin(a) * r));
      b.add(flame, new THREE.SphereGeometry(0.014, 8, 6).scale(1, 2, 1), new THREE.Matrix4().makeTranslation(cx + Math.cos(a) * r, y + 0.14, cz + Math.sin(a) * r));
      b.add(gold, new THREE.OctahedronGeometry(0.022).scale(1, 1.6, 1), new THREE.Matrix4().makeTranslation(cx + Math.cos(a) * r * 1.02, y - 0.06, cz + Math.sin(a) * r * 1.02));
    }
    // sconces with rose-glass tulip shades
    const shade = M.glow(0xffb0c8, 1.6);
    for (const [r, u] of [[rPartR, 1.72], [rPartL, 0.25], [rRight, 0.8]] as const) {
      const sb = new GeometryBucket();
      sb.add(gold, lathe([[0, 0], [0.07, 0], [0.06, 0.01], [0, 0.02]], 16).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(0, 0, 0));
      sb.add(brass, new THREE.CylinderGeometry(0.008, 0.008, 0.22, 6).rotateX(-1.0), new THREE.Matrix4().makeTranslation(0, 0.08, 0.09));
      sb.add(shade, lathe([[0.02, 0], [0.06, 0.03], [0.075, 0.09], [0.07, 0.12], [0.05, 0.1], [0.04, 0.04], [0.0, 0.02]], 16), new THREE.Matrix4().makeTranslation(0, 0.15, 0.17));
      const g = sb.build('sconce');
      g.applyMatrix4(new THREE.Matrix4().makeTranslation(u, FL + 2.05, 0.01).premultiply(r.m));
      room.staticG.add(g);
    }
    room.staticG.add(b.build('chandelier'));
    room.lights.push({ position: V3(cx, CY - 0.75, cz), color: C(0xffc890), distance: 9, decay: 1.3, intensity: () => 12 });
    room.lights.push({ position: V3(0.2, FL + 2.3, ZB + 1.2), color: C(0xffb0c8), distance: 6.5, decay: 1.4, intensity: () => 4 });
    room.lights.push({ position: V3(2.1, FL + 2.0, -3.6), color: C(0xffd4a0), distance: 5.5, decay: 1.5, intensity: () => 3.5 });
  }

  // ---- Floor offcuts and a dropped ribbon ------------------------------------------------------------------
  {
    const b = new GeometryBucket();
    b.add(jewel(0xc0507a), new THREE.PlaneGeometry(0.16, 0.1).rotateX(-Math.PI / 2).rotateY(0.6), new THREE.Matrix4().makeTranslation(1.2, FL + 0.003, -5.6));
    b.add(jewel(0xc89a2a), new THREE.PlaneGeometry(0.09, 0.14).rotateX(-Math.PI / 2).rotateY(-0.4), new THREE.Matrix4().makeTranslation(0.95, FL + 0.003, -4.0));
    const ribbon = new THREE.CatmullRomCurve3([V3(-0.4, FL + 0.006, -3.6), V3(-0.15, FL + 0.006, -3.75), V3(0.0, FL + 0.006, -3.55), V3(0.25, FL + 0.006, -3.7)]);
    b.add(jewel(0x1f3f8a), new THREE.TubeGeometry(ribbon, 24, 0.008, 4, false).scale(1, 0.3, 1).translate(0, FL * 0.7, 0));
    room.staticG.add(b.build('offcuts'));
  }
  void tiledPlane;

  // ★ Golden Ducks
  room.hideDucks('malkins', [
    [V3(0.2, FL + 3.3, ZB + 0.3), 0.6],                   // on top of the pigeon holes, between the hat boxes
    [V3(dais.x - 0.55, FL + 0.135, dais.z - 0.45), 2.4], // on the dais behind the stool
    [at(rLeft, railU1 + 0.08, FL + 2.57, 0.24), rLeft.phi], // at the far end of the hat shelf
  ]);

  return room.finish(doorLeaves);
}
