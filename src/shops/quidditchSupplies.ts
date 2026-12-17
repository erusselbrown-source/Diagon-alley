/**
 * Quality Quidditch Supplies. A proud crimson-and-gold front: a wide bow
 * window where a gleaming racing broom hovers on its stand under a
 * spotlight, a striped crimson/gold awning with a scalloped, lettered
 * valance, bunting of (original) team pennants strung across the first
 * floor, two team banners rippling on iron poles, and a swinging trade sign.
 * Warm red brick above, stone bands, a dormered slate roof.
 *
 * Walk-in interior: shops/interiors/quidditchInterior.ts.
 */
import * as THREE from 'three';
import { buildHangingSign, buildShell, buildTownhouse, hasShell, mergeStatic, planShopfront, type Animator, type Kit, type PlacedDisplay } from '../architecture/kit';
import { SeededRandom } from '../core/random';
import { dressWindow } from '../props/dioramas';
import { TEAMS, buildQuidditchInterior, posterTexture } from './interiors/quidditchInterior';
import type { ShopModule } from './index';

const W = 6.6;
const DEPTH = 9;
const H0 = 4.5;
const FLOOR = 0.16;
const SHELL = 'quidditch_supplies';

/** Crimson/gold awning canvas (stripes along the slope; tiles across). */
function awningTexture(seed: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d')!;
  const rng = new SeededRandom(seed);
  for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#e8b32a' : '#a3141f'; g.fillRect(i * 64, 0, 64, 128); }
  g.fillStyle = 'rgba(255,255,255,0.08)'; for (let i = 0; i < 4; i++) g.fillRect(i * 64 + 4, 0, 3, 128);
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(40,20,10,${rng.range(0.03, 0.1)})`; g.fillRect(rng.range(0, 256), rng.range(0, 128), rng.range(1, 3), 1); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Valance canvas: stripes with gold-lettered wording on a crimson band. */
function valanceTexture(text: string, widthM: number): THREE.CanvasTexture {
  const H = 64, Wp = Math.round(widthM * 160);
  const c = document.createElement('canvas');
  c.width = Wp; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#a3141f'; g.fillRect(0, 0, Wp, H);
  g.fillStyle = '#e8b32a'; g.fillRect(0, 2, Wp, 4); g.fillRect(0, H * 0.66, Wp, 3);
  g.fillStyle = '#ffd76a'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 ${Math.round(H * 0.42)}px Georgia, 'Times New Roman', serif`;
  g.fillText(text, Wp / 2, H * 0.38);
  g.fillStyle = '#e8b32a'; g.fillRect(0, H * 0.72, Wp, H * 0.28);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Five-cell pennant atlas (one per team) so the whole bunting is one mesh. */
function pennantAtlas(): THREE.CanvasTexture {
  const cw = 128, H = 256;
  const c = document.createElement('canvas');
  c.width = cw * TEAMS.length; c.height = H;
  const g = c.getContext('2d')!;
  TEAMS.forEach(([name, a, b, ink], i) => {
    const x0 = i * cw;
    g.fillStyle = a; g.fillRect(x0, 0, cw, H);
    g.fillStyle = b; g.fillRect(x0, 0, cw, 26);
    g.save();
    g.translate(x0 + cw / 2, 120); g.rotate(Math.PI / 2);
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '900 30px Georgia, serif';
    g.fillText(name.split(' ')[0].toUpperCase(), 0, 0);
    g.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Window backdrop: crimson-and-gold striped hangings with team posters and a row of pennants. */
function teamWallTexture(): THREE.CanvasTexture {
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  for (let x = 0; x < W; x += 64) { g.fillStyle = (x / 64) % 2 ? '#b8862a' : '#8e1822'; g.fillRect(x, 0, 64, H); }
  g.fillStyle = 'rgba(255,230,170,0.18)'; for (let x = 0; x < W; x += 64) g.fillRect(x + 30, 0, 3, H);
  const slogans = ['Thunder from the stands', 'Fly high, fly fair', 'Stone-cold steady', 'Fire in the wings', 'Mind the sting'];
  const order = [0, 3, 1, 4, 2];
  order.forEach((ti, k) => {
    const img = posterTexture(TEAMS[ti], slogans[ti]).image as HTMLCanvasElement;
    const pw = 150, ph = 206, x = 52 + k * 190, y = 150 + (k % 2) * 40;
    g.fillStyle = 'rgba(40,10,5,0.45)'; g.fillRect(x + 6, y + 8, pw, ph);
    g.drawImage(img, x, y, pw, ph);
    g.strokeStyle = '#e8c060'; g.lineWidth = 5; g.strokeRect(x - 2, y - 2, pw + 4, ph + 4);
  });
  // bunting along the top
  g.strokeStyle = '#f4ead0'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, 40); g.quadraticCurveTo(W / 2, 110, W, 40); g.stroke();
  for (let i = 0; i < 18; i++) {
    const t = (i + 0.5) / 18, x = t * W, y = 40 + 70 * 2 * t * (1 - t) * 1.0;
    const [, a, b] = TEAMS[i % TEAMS.length];
    g.fillStyle = a; g.beginPath(); g.moveTo(x - 20, y); g.lineTo(x + 20, y); g.lineTo(x, y + 60); g.closePath(); g.fill();
    g.fillStyle = b; g.fillRect(x - 20, y, 40, 7);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** A sloped striped awning with cheeks, a scalloped lettered valance and iron arms. */
function awning(kit: Kit, width: number, reach: number, drop: number, text: string): THREE.Group {
  const M = kit.mats;
  const g = new THREE.Group();
  g.name = 'qq-awning';
  const cloth = M.memo('qq-awning', () => new THREE.MeshStandardMaterial({ map: awningTexture('qq-awning'), roughness: 0.85, side: THREE.DoubleSide, emissive: 0x3a1008, emissiveIntensity: 0.12 })) as THREE.MeshStandardMaterial;
  const slopeLen = Math.hypot(reach, drop);
  const slope = new THREE.PlaneGeometry(width, slopeLen, 1, 1);
  const uv = slope.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * width / 0.8);
  const m1 = new THREE.Mesh(slope, cloth);
  m1.rotation.x = -Math.PI / 2 + Math.atan2(drop, reach);
  m1.position.set(0, -drop / 2, reach / 2);
  g.add(m1);
  // cheeks
  for (const sx of [-1, 1]) {
    const s = new THREE.Shape();
    s.moveTo(0, 0); s.lineTo(reach, -drop); s.lineTo(reach, -drop - 0.22); s.lineTo(0, -0.05); s.lineTo(0, 0);
    const cg = new THREE.ShapeGeometry(s);
    const cm = new THREE.Mesh(cg, cloth);
    cm.rotation.y = -Math.PI / 2;
    cm.position.set(sx * width / 2, 0, 0);
    g.add(cm);
  }
  // scalloped valance (front), lettered
  const val = new THREE.Shape();
  const vh = 0.24, k = Math.round(width / 0.22);
  val.moveTo(-width / 2, 0); val.lineTo(width / 2, 0); val.lineTo(width / 2, -vh * 0.75);
  for (let i = k; i > 0; i--) {
    const x1 = -width / 2 + (width * i) / k, x0 = -width / 2 + (width * (i - 1)) / k;
    val.quadraticCurveTo((x0 + x1) / 2, -vh * 1.25, x0, -vh * 0.75);
  }
  val.lineTo(-width / 2, 0);
  const vg = new THREE.ShapeGeometry(val, 6);
  const vuv = vg.getAttribute('uv') as THREE.BufferAttribute, vp = vg.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < vuv.count; i++) vuv.setXY(i, (vp.getX(i) + width / 2) / width, 1 + vp.getY(i) / (vh * 1.25));
  const vt = valanceTexture(text, width);
  const vm = new THREE.Mesh(vg, new THREE.MeshStandardMaterial({ map: vt, roughness: 0.8, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: vt, emissiveIntensity: 0.1 }));
  vm.position.set(0, -drop, reach + 0.002);
  g.add(vm);
  // gold fringe bobbles under each scallop
  const bob = new THREE.InstancedMesh(new THREE.SphereGeometry(0.018, 8, 6), M.get('brass'), k);
  for (let i = 0; i < k; i++) bob.setMatrixAt(i, new THREE.Matrix4().makeTranslation(-width / 2 + (width * (i + 0.5)) / k, -drop - vh * 1.0 - 0.03, reach + 0.005));
  bob.computeBoundingSphere();
  g.add(bob);
  // iron arms + roller box
  const iron = M.get('iron');
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, slopeLen, 8), iron);
    arm.position.set(sx * (width / 2 - 0.08), -drop / 2 - 0.03, reach / 2);
    arm.rotation.x = Math.PI / 2 - Math.atan2(drop, reach);
    g.add(arm);
  }
  const roller = new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, 0.14, 0.16), M.tinted('paint-oxblood', 0xffd8d0, 'qq-crimson-out'));
  roller.position.set(0, 0.02, 0.06);
  g.add(roller);
  g.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  return g;
}

/** A cloth team banner (rippling) hung from a short iron pole. */
function banner(kit: Kit, team: number): { group: THREE.Group; anim: Animator } {
  const [, a, b, ink] = TEAMS[team];
  const c = document.createElement('canvas');
  c.width = 128; c.height = 320;
  const g2 = c.getContext('2d')!;
  g2.fillStyle = a; g2.fillRect(0, 0, 128, 320);
  g2.fillStyle = b; g2.fillRect(0, 0, 128, 18); g2.fillRect(54, 18, 20, 302);
  g2.beginPath(); g2.moveTo(64, 120); g2.lineTo(110, 140); g2.lineTo(102, 210); g2.quadraticCurveTo(64, 250, 64, 256); g2.quadraticCurveTo(64, 250, 26, 210); g2.lineTo(18, 140); g2.closePath(); g2.fill();
  g2.fillStyle = a; g2.beginPath(); g2.arc(64, 185, 22, 0, Math.PI * 2); g2.fill();
  g2.fillStyle = ink; g2.textAlign = 'center'; g2.font = '900 26px Georgia, serif'; g2.fillText(TEAMS[team][0].split(' ')[0][0], 64, 194);
  // swallow-tail cut is in the geometry; paint a gold hem
  g2.fillStyle = b; g2.fillRect(0, 300, 128, 20);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.06 });
  const group = new THREE.Group();
  group.userData.keep = true;
  const iron = kit.mats.get('iron');
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.75, 8).rotateX(Math.PI / 2).translate(0, 0, 0.375), iron);
  group.add(pole);
  const fin = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), kit.mats.get('brass'));
  fin.position.z = 0.77;
  group.add(fin);
  const bw = 0.62, bh = 1.5;
  const geo = new THREE.PlaneGeometry(bw, bh, 6, 12).translate(0, -bh / 2, 0);
  // swallow tail: pull the bottom-middle vertices up
  const p = geo.getAttribute('position') as THREE.BufferAttribute;
  const base = Float32Array.from(p.array as Float32Array);
  for (let i = 0; i < p.count; i++) {
    const x = base[i * 3], y = base[i * 3 + 1];
    if (y < -bh + 0.01) { base[i * 3 + 1] = y + 0.22 * Math.max(0, 1 - Math.abs(x) / (bw / 2)); }
  }
  p.copyArray(base); p.needsUpdate = true;
  geo.computeVertexNormals();
  const cloth = new THREE.Mesh(geo, mat);
  cloth.rotation.y = Math.PI / 2;
  cloth.position.set(0, -0.02, 0.4);
  cloth.castShadow = true;
  group.add(cloth);
  const ph = kit.rng.range(0, 6);
  return {
    group,
    anim: {
      update(_dt, t) {
        for (let i = 0; i < p.count; i++) {
          const x = base[i * 3], y = base[i * 3 + 1];
          const k = Math.min(1, -y / bh);
          p.setZ(i, k * (0.04 * Math.sin(t * 2.1 + y * 4 + x * 3 + ph) + 0.02 * Math.sin(t * 3.7 + x * 7)));
        }
        p.needsUpdate = true;
        geo.computeVertexNormals();
      },
    },
  };
}

/** Team hangings in front of the diorama's back shelving: colour instead of a wall of dark balls. */
function teamWall(bay: PlacedDisplay): void {
  const { halfWidth, interiorDepth, height } = bay.bay.displaySize;
  const tex = teamWallTexture();
  const w = (halfWidth + 0.06) * 2, h = height + 0.05;
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.3, roughness: 0.9 }));
  wall.position.set(0, h / 2, -interiorDepth + 0.1 + 0.3);
  wall.name = 'qq-team-wall';
  bay.anchor.add(wall);
}

/** Bunting of team pennants strung from a to c (one mesh), sagging by `sag`. */
function bunting(kit: Kit, a: THREE.Vector3, c: THREE.Vector3, sag: number, parent: THREE.Object3D): void {
  const M = kit.mats;
  const brass = M.get('brass');
  const atlas = pennantAtlas();
  const mat = M.memo('qq-pennant-out', () => new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.85, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: atlas, emissiveIntensity: 0.08 }));
  const curve = new THREE.QuadraticBezierCurve3(a, a.clone().lerp(c, 0.5).add(new THREE.Vector3(0, -sag, 0.12)), c);
  const pos: number[] = [], nor: number[] = [], uvs: number[] = [];
  const n = 15;
  for (let i = 1; i < n; i++) {
    const p = curve.getPointAt(i / n);
    const ti = i % TEAMS.length, u0 = ti / TEAMS.length, u1 = (ti + 1) / TEAMS.length;
    const hw = 0.12, h = 0.36;
    pos.push(p.x - hw, p.y, p.z, p.x + hw, p.y, p.z, p.x, p.y - h, p.z + 0.03);
    for (let k = 0; k < 3; k++) nor.push(0, 0, 1);
    uvs.push(u0, 1, u1, 1, (u0 + u1) / 2, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  parent.add(new THREE.Mesh(geo, mat));
  const cord = new THREE.Mesh(new THREE.TubeGeometry(curve, 30, 0.005, 4, false), M.get('paint-cream'));
  parent.add(cord);
  for (const p of [a, c]) { const hook = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), brass); hook.position.copy(p); parent.add(hook); }
}

export const QUIDDITCH_SUPPLIES: ShopModule = {
  id: 'quality-quidditch-supplies',
  name: 'Quality Quidditch Supplies',
  frontage: W,
  depth: DEPTH,
  build({ kit }) {
    if (hasShell(SHELL)) return buildFromShell(kit);
    const rng = kit.useRng('quidditch');
    const M = kit.mats;
    const crimson = M.tinted('paint-oxblood', 0xffd8d0, 'qq-crimson-out');
    const brass = M.get('brass');
    const emerald = M.get('paint-emerald');
    const sf = planShopfront(kit, W, {
      height: H0,
      items: [{ kind: 'bay', width: 4.0, projection: 0.62, panes: [4, 3], facets: 5 }, { kind: 'door', width: 1.3, glazed: true, fanlight: true, openable: true }],
      name: 'QUALITY QUIDDITCH SUPPLIES', sub: 'Brooms · Balls · Robes · Repairs', letterStyle: 'gold', fasciaColor: '#5a0e14',
      paint: crimson, muntin: brass, doorLeaf: emerald, floor: FLOOR, wear: 0.12, interiorGlow: 0xffc070, interior: 'plaster', fasciaHeight: 0.62,
    });
    const wins = (y: number, h: number) => [
      { kind: 'window' as const, x: 1.0, y, width: 1.2, height: h },
      { kind: 'window' as const, x: W - 2.2, y, width: 1.2, height: h },
    ];
    const brick = M.tinted('brick', 0xf4c0a0, 'qq-brick');
    const house = buildTownhouse(kit, {
      name: 'quidditch', width: W, depth: DEPTH, side: brick, trim: crimson,
      storeys: [
        { height: H0, material: brick, worldSize: M.worldSize('brick'), openings: sf.openings, lean: [0.15, 0.1] },
        { height: 3.2, material: brick, worldSize: M.worldSize('brick'), openings: wins(1.12, 1.5), lean: [0.6, -0.3], band: true },
        { height: 3.0, material: brick, worldSize: M.worldSize('brick'), openings: wins(0.8, 1.5), lean: [0.9, 0.35], band: true },
      ],
      roof: { kind: 'eaves', pitch: 48, dormers: 1, chimneys: [{ x: -W / 2 + 0.7, flues: 3 }, { x: W / 2 - 0.7, flues: 2 }], trim: crimson },
    });
    const [g0, g1, g2] = house.storeys;
    const built = sf.build(g0);
    const animators: Animator[] = [];
    built.displays.forEach((d) => animators.push(...dressWindow(kit, d, 'quidditch', rng, { floatingBroom: d.kind === 'bay', glow: 0xffc070 })));
    const bay = built.displays.find((d) => d.kind === 'bay')!;
    teamWall(bay);

    // ---- Striped awning over the shopfront, mounted above the fascia ----
    const aw = awning(kit, W - 0.24, 1.0, 0.42, 'BROOMS · BALLS · TEAM ROBES · REPAIRS');
    aw.position.set(0, 0.98, 0.04);
    g1.add(aw);

    // ---- Bunting of team pennants across the first floor ----
    bunting(kit, new THREE.Vector3(-W / 2 + 0.2, 2.95, 0.12), new THREE.Vector3(W / 2 - 0.2, 2.95, 0.12), 0.55, g1);

    // ---- Team banners on iron poles + the swinging trade sign ----
    for (const [x, y, ti, st] of [[-W / 2 + 0.38, 2.35, 0, g1], [0, 2.55, 1, g2]] as const) {
      const bn = banner(kit, ti);
      bn.group.position.set(x, y, 0.02);
      st.add(bn.group);
      animators.push(bn.anim);
    }
    const sign = buildHangingSign(kit, {
      armLength: 1.1,
      board: { width: 0.82, height: 0.54, lettering: { text: 'Quidditch', sub: 'est. long ago', ground: '#5a0e14', style: 'gold', wear: 0.15, seed: 'qq-sign' }, frame: crimson },
    });
    sign.group.position.set(W / 2 - 0.36, 2.3, 0.02);
    g1.add(sign.group);
    animators.push(sign);
    void g0;

    // ---- Walk-in shop floor ----
    const interior = buildQuidditchInterior(kit, kit.useRng('quidditch-interior'), { width: W, depth: DEPTH, storeyHeight: H0, floor: FLOOR, door: built.doors[0] });
    house.group.add(interior.group);

    mergeStatic(house.group, 'quidditch-static');
    return { group: house.group, doors: built.doors, animators, interior };
  },
};

/** Points carried by a shell anchor (`pts`, game frame, relative to the anchor). */
function anchorPoints(a: THREE.Object3D | undefined): THREE.Vector3[] {
  const f = (a?.userData.pts ?? []) as number[];
  const out: THREE.Vector3[] = [];
  for (let i = 0; i + 2 < f.length; i += 3) out.push(new THREE.Vector3(f[i], f[i + 1], f[i + 2]).add(a!.position));
  return out;
}

/**
 * Blender-modelled exterior (tools/blender/buildings/quidditch_supplies.py): the pitch-stand
 * balcony, hoop window and goal-hoop gable are static shell geometry; the floating broom
 * diorama, team bunting, rippling banners and the swinging sign stay dynamic here.
 */
function buildFromShell(kit: Kit) {
  const rng = kit.useRng('quidditch');
  const M = kit.mats;
  const shell = buildShell(kit, SHELL, {
    fascias: [{ text: 'QUALITY QUIDDITCH SUPPLIES', sub: 'Brooms · Balls · Robes · Repairs', style: 'gold', ground: '#5a0e14', wear: 0.12 }],
    doorLeaf: M.get('paint-emerald'),
    interior: 'plaster',
  });
  const group = new THREE.Group();
  group.add(shell.group);
  const animators: Animator[] = [...shell.animators];
  for (const d of shell.displays) animators.push(...dressWindow(kit, d, 'quidditch', rng, { floatingBroom: d.kind === 'bay', glow: 0xffc070 }));
  const bay = shell.displays.find((d) => d.kind === 'bay');
  if (bay) teamWall(bay);

  const ends = anchorPoints(shell.anchors.get('bunting.0'));
  if (ends.length >= 2) bunting(kit, ends[0], ends[ends.length - 1], Number(shell.anchors.get('bunting.0')!.userData.sag ?? 0.45), group);

  for (const [i, team] of [[0, 0], [1, 1]] as const) {
    const at = shell.anchors.get(`banner.${i}`);
    if (!at) continue;
    const bn = banner(kit, team);
    bn.group.position.copy(at.position);
    group.add(bn.group);
    animators.push(bn.anim);
  }

  const interior = buildQuidditchInterior(kit, kit.useRng('quidditch-interior'), {
    width: W, depth: DEPTH, storeyHeight: H0, floor: FLOOR, door: shell.doors[0] ?? { x: 2.12, width: 1.3, floor: FLOOR, leaves: [] },
  });
  group.add(interior.group);

  mergeStatic(group, 'quidditch-static');
  return { group, doors: shell.doors, animators, interior };
}
