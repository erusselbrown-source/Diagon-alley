/**
 * Side features off the main street:
 *  - Knockturn Alley: a dark, descending mouth branching off the left side
 *    halfway down, with sooty walls, layered gloom and an ominous iron gate.
 *  - Narrow alcoves between future shopfronts: recessed passages with a back
 *    door, roofed by a timber bressumer.
 * (Lane floors are paved by streetSurface from the LaneSpecs in the layout.)
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SeededRandom } from '../core/random';
import { withBaseGrime, withInstanceUvJitter, type MaterialLibrary } from '../materials';
import { GeometryBucket, chamferBox, mergeStatic, normalizeForMerge } from './kit/geometry';
import { corbelGeometry } from './kit/bay';
import { buildWall, type WallMaterials, type WallOpening } from './kit/wall';
import { createFrame, type StreetLayout } from './street';
import type { Kit } from './kit/context';
import { buildHangingSign } from './kit/sign';
import type { LetterStyle } from './kit/lettering';
import { buildStreetPiece, hasStreetAsset } from './kit/streetAssets';

export interface SideAlleys {
  group: THREE.Group;
  /** The gate's ajar leaf (for future creak animations). */
  gateLeaf: THREE.Object3D;
  stats: Record<string, number>;
}

export function buildSideAlleys(layout: StreetLayout, lib: MaterialLibrary, kit?: Kit): SideAlleys {
  const group = new THREE.Group();
  group.name = 'side-alleys';
  const knock = buildKnockturn(layout, lib, kit);
  group.add(knock.group);
  const alcoves = buildAlcoves(layout, lib);
  group.add(alcoves);
  return { group, gateLeaf: knock.leaf, stats: { knockturnDraws: knock.group.children.length } };
}

// ---------------------------------------------------------------------------
// Knockturn Alley
// ---------------------------------------------------------------------------

function buildKnockturn(layout: StreetLayout, lib: MaterialLibrary, kit?: Kit): { group: THREE.Group; leaf: THREE.Object3D } {
  const group = new THREE.Group();
  group.name = 'knockturn-alley';
  const { lane, gateS } = layout.knockturn;
  const S = lane.sampler;
  const hw = lane.halfWidth;
  const f = createFrame();

  const sootyBrick = withBaseGrime(lib.get('brick'), { height: 2.2, strength: 0.9, groundY: S.frame(10).y });
  (sootyBrick as THREE.MeshStandardMaterial).color.setRGB(0.36, 0.34, 0.34);
  const mats: WallMaterials = { wall: sootyBrick, stone: lib.get('sandstone'), timber: lib.get('oak'), door: lib.get('paint-charcoal'), iron: lib.get('iron'), glass: lib.get('glass') };
  const W = layout.widthAtS(layout.knockturn.s);
  const H = 8.5;
  // Cobwebs strung across corners of the gate and under the jetties (one merged, alpha-tested mesh).
  const webs: THREE.BufferGeometry[] = [];
  const wr = new SeededRandom('knockturn-webs');
  const webAt = (s: number, d: number, yAbs: number, size: number, yaw: number, roll: number) => {
    S.frame(s, f);
    const g = new THREE.PlaneGeometry(size, size);
    g.rotateZ(roll).rotateY(yaw + Math.atan2(f.tx, f.tz));
    g.translate(f.x + f.nx * d, yAbs, f.z + f.nz * d);
    webs.push(normalizeForMerge(g));
  };
  const grimPlaster = withBaseGrime(lib.get('plaster'), { height: 2.0, strength: 0.6, groundY: S.frame(10).y + 4.5 });
  (grimPlaster as THREE.MeshStandardMaterial).color.setRGB(0.3, 0.31, 0.28);
  const darkOak = lib.get('oak').clone();
  darkOak.color.setRGB(0.35, 0.3, 0.28);
  darkOak.name = 'oak-sooty';

  // Crooked, jettied Blender buildings lining the lane (tools/blender/street/knockturn.py),
  // bent along the lane's curve; else the kit's brick walls with a single jetty.
  const modelled = !!kit && hasStreetAsset('knockturn');
  if (modelled) group.add(buildKnockturnBuildings(layout, kit!));
  // Walls on both sides of the lane, starting where they meet the main building line.
  for (const side of modelled ? [] : [-1, 1]) {
    const dl = side * (hw + 0.22);
    const at = (s: number) => { S.frame(s, f); return new THREE.Vector3(f.x + f.nx * dl, f.y, f.z + f.nz * dl); };
    let s0 = 0;
    for (let s = 0; s < 6; s += 0.05) {
      const p = at(s);
      if (layout.lateralOf(p.x, p.z, layout.knockturn.s) < -W / 2) { s0 = s; break; }
    }
    const legs: [number, number][] = [[s0, 10.5], [10.5, S.length - 0.5]];
    legs.forEach(([a, b], li) => {
      const pa = at(a), pb = at(b);
      const len = pa.distanceTo(pb);
      const base = Math.min(pa.y, pb.y) - 0.45;
      const dir = pb.clone().sub(pa).setY(0).normalize();
      const openings: WallOpening[] = li === 0
        ? side < 0
          ? [{ kind: 'boarded', x: 2.2, y: 2.9, width: 0.8, height: 1.3 }, { kind: 'door', x: 5.2, y: 0.42, width: 1.0, height: 2.1, archRise: 0.18 }, { kind: 'blind', x: 3.6, y: 5.2, width: 0.9, height: 1.4 }]
          : [{ kind: 'window', x: 3.0, y: 2.7, width: 0.9, height: 1.2 }, { kind: 'boarded', x: 6.4, y: 3.0, width: 0.8, height: 1.4 }, { kind: 'blind', x: 1.6, y: 5.4, width: 1.0, height: 1.4 }]
        : [{ kind: 'boarded', x: 2.5, y: 2.6, width: 0.8, height: 1.2 }];
      const wall = buildWall({ name: `knockturn-wall-${side}-${li}`, length: len + (li === 0 ? 0.25 : 0), height: H, thickness: 0.4, wallWorldSize: lib.recipe('brick').worldSize, openings, materials: mats });
      // Local +X along the lane for the left wall (front faces lane-right), reversed for the right wall.
      const xAxis = side < 0 ? dir : dir.clone().negate();
      const zAxis = new THREE.Vector3().crossVectors(xAxis, new THREE.Vector3(0, 1, 0));
      const origin = side < 0 ? pa : pb;
      wall.matrixAutoUpdate = false;
      wall.matrix.makeBasis(xAxis, new THREE.Vector3(0, 1, 0), zAxis).setPosition(origin.x, base, origin.z);
      group.add(wall);
      // Overhanging upper storey: oversailing 0.5 m into the lane on a sooty bressumer and
      // brackets, so the strip of sky between the eaves pinches to a crack.
      const lenU = len + (li === 0 ? 0.25 : 0);
      const upY = 5.4;
      // cobwebs in the corner under the jetty
      for (let sw = (li === 0 ? Math.max(a, 2.5) : a) + 0.6; sw < b - 0.5; sw += wr.range(2.0, 3.4)) {
        const size = wr.range(0.45, 0.75);
        webAt(sw, side * (hw + 0.02 - size / 2), base + upY - 0.2 - size / 2, size, 0, side > 0 ? 0 : -Math.PI / 2);
      }
      const over = 0.5;
      const upper = buildWall({
        name: `knockturn-upper-${side}-${li}`, length: lenU, height: H + 0.8 - upY, thickness: 0.3, wallWorldSize: lib.recipe('plaster').worldSize, plinth: false, top: 'cornice',
        openings: li === 0
          ? [{ kind: 'boarded', x: 1.2, y: 0.9, width: 0.7, height: 1.1 }, { kind: 'blind', x: lenU - 2.2, y: 0.8, width: 0.8, height: 1.2 }]
          : [{ kind: 'blind', x: 2.0, y: 0.8, width: 0.7, height: 1.1 }],
        materials: { ...mats, wall: grimPlaster },
      });
      upper.position.set(0, upY, over - 0.05);
      wall.add(upper);
      const jb = new GeometryBucket();
      jb.box(darkOak, lenU, 0.26, 0.3, 0.02, { x: lenU / 2, y: upY - 0.05, z: over + 0.05 });
      for (let x = 0.5; x < lenU - 0.3; x += 1.6) jb.add(darkOak, corbelGeometry(over + 0.15, 0.7, 0.12), new THREE.Matrix4().makeTranslation(x, upY - 0.18, 0.2));
      wall.add(jb.build('knockturn-jetty'));
    });
  }

  // End wall closing the far end (lost in the gloom anyway).
  S.frame(S.length - 0.3, f);
  const endWall = buildWall({ name: 'knockturn-end', length: hw * 2 + 1.2, height: H, thickness: 0.4, wallWorldSize: lib.recipe('brick').worldSize, materials: mats, openings: [{ kind: 'door', x: 1.4, y: 0.45, width: 1.0, height: 2.0, archRise: 0.2 }] });
  endWall.matrixAutoUpdate = false;
  const tX = new THREE.Vector3(f.nx, 0, f.nz).negate(); // facing back toward the mouth
  endWall.matrix.makeBasis(tX, new THREE.Vector3(0, 1, 0), new THREE.Vector3(-f.tx, 0, -f.tz))
    .setPosition(f.x + f.nx * (hw + 0.6), f.y - 0.45, f.z + f.nz * (hw + 0.6));
  group.add(endWall);

  mergeStatic(group, 'knockturn-static');

  // Layered gloom: translucent black veils deepening toward the far end.
  const gloomMat = (a: number) => new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: a, depthWrite: false, side: THREE.DoubleSide, fog: false });
  [[4.2, 0.18], [6, 0.26], [8, 0.36], [10, 0.46], [12.5, 0.58], [15, 0.72], [17.5, 0.9]].forEach(([s, a]) => {
    S.frame(s, f);
    const veil = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2 + 0.5, 9), gloomMat(a));
    veil.position.set(f.x, f.y + 4.2, f.z);
    veil.lookAt(f.x + f.tx, f.y + 4.2, f.z + f.tz);
    veil.renderOrder = 3;
    veil.name = 'gloom';
    group.add(veil);
  });
  // Faint sickly light deep inside.
  S.frame(11, f);
  const sick = new THREE.PointLight(0x7fd08a, 2.2, 9, 2);
  sick.position.set(f.x + f.nx * 0.6, f.y + 2.6, f.z + f.nz * 0.6);
  group.add(sick);

  for (const sd of [-1, 1]) {
    S.frame(gateS, f);
    const size = 0.5;
    webAt(gateS + 0.04, sd * (hw - 0.03 - size / 2), f.y + 0.02 + 2.93 - size / 2, size, 0, sd > 0 ? 0 : -Math.PI / 2);
  }
  const web = new THREE.Mesh(mergeGeometries(webs)!, cobwebMaterial());
  web.name = 'cobwebs';
  web.renderOrder = 2;
  group.add(web);

  // A crooked, sinister hanging sign deep in the lane, and a sickly green lantern.
  S.frame(7.2, f);
  const sgnY = f.y + 3.1;
  const bracket = new GeometryBucket();
  const iron = lib.get('iron');
  const wallPt = new THREE.Vector3(f.x - f.nx * (hw + 0.02), sgnY, f.z - f.nz * (hw + 0.02));
  const inward = new THREE.Vector3(f.nx, 0, f.nz);
  const armQ = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), inward);
  bracket.add(iron, chamferBox(0.03, 0.03, 1.3, 0.005), new THREE.Matrix4().compose(wallPt.clone().addScaledVector(inward, 0.65), armQ, new THREE.Vector3(1, 1, 1)));
  bracket.add(iron, chamferBox(0.025, 0.025, 0.8, 0.005), new THREE.Matrix4().compose(wallPt.clone().addScaledVector(inward, 0.3).add(new THREE.Vector3(0, -0.25, 0)), armQ.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.6, 0, 0))), new THREE.Vector3(1, 1, 1)));
  group.add(bracket.build('knockturn-bracket'));
  const board = new THREE.Mesh(chamferBox(0.04, 0.26, 1.1, 0.01), new THREE.MeshStandardMaterial({ map: makeSignTexture('CURSES & CURIOS', '#1a1612', '#7fa070'), roughness: 0.75, metalness: 0.1 }));
  {
    const uv = board.geometry.getAttribute('uv') as THREE.BufferAttribute;
    const nrm = board.geometry.getAttribute('normal') as THREE.BufferAttribute;
    const pos = board.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      const sx = Math.sign(nrm.getX(i)) || 1;
      uv.setXY(i, sx * pos.getZ(i) / 1.1 + 0.5, pos.getY(i) / 0.26 + 0.5);
    }
  }
  board.position.copy(wallPt).addScaledVector(inward, 0.72).add(new THREE.Vector3(0, -0.2, 0));
  board.quaternion.copy(armQ).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.09)));
  board.castShadow = true;
  group.add(board);
  S.frame(12.5, f);
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.3, 6), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color(0.45, 1, 0.5), emissiveIntensity: 2.2 }));
  lantern.position.set(f.x + f.nx * (hw - 0.25), f.y + 2.7, f.z + f.nz * (hw - 0.25));
  group.add(lantern);

  // The gate
  const gate = buildGate(lib, hw * 2 + 0.06);
  S.frame(gateS, f);
  gate.group.matrixAutoUpdate = false;
  gate.group.matrix.makeBasis(new THREE.Vector3(f.nx, 0, f.nz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-f.tx, 0, -f.tz))
    .setPosition(f.x, f.y + 0.02, f.z);
  group.add(gate.group);
  return { group, leaf: gate.leaf };
}

/**
 * Place the Blender lane piece: its frame is x across the lane (+x = lane right),
 * y along the lane from the mouth, z up from the lane floor. Each vertex is bent onto
 * the lane curve, and y is offset per x so y = 0 lies on the main street's building line.
 */
function buildKnockturnBuildings(layout: StreetLayout, kit: Kit): THREE.Group {
  const { lane, s: ks } = layout.knockturn;
  const S = lane.sampler;
  const W = layout.widthAtS(ks);
  const f = createFrame();
  const lateralAt = (s: number, x: number) => { S.frame(s, f); return layout.lateralOf(f.x + f.nx * x, f.z + f.nz * x, ks) + W / 2; };
  // s where the lateral line x crosses the building line (bisection; lateral decreases with s)
  const sLineTable: number[] = [];
  for (let x = -4; x <= 4.001; x += 0.5) {
    let a = -2, b = 8;
    for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (lateralAt(m, x) > 0) a = m; else b = m; }
    sLineTable.push((a + b) / 2);
  }
  const sLine = (x: number) => {
    const u = THREE.MathUtils.clamp((x + 4) / 0.5, 0, sLineTable.length - 1.001);
    const i = Math.floor(u);
    return sLineTable[i] + (sLineTable[i + 1] - sLineTable[i]) * (u - i);
  };
  const warp = (bx: number, by: number, bz: number, out: THREE.Vector3) => {
    S.frame(sLine(bx) + by, f);
    return out.set(f.x + f.nx * bx, f.y + bz, f.z + f.nz * bx);
  };
  const piece = buildStreetPiece(kit.mats, 'knockturn');
  const group = new THREE.Group();
  group.name = 'knockturn-buildings';
  const p = new THREE.Vector3();
  for (const child of [...piece.group.children]) {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) continue;
    const g = mesh.geometry.clone();
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    const nrm = g.getAttribute('normal') as THREE.BufferAttribute | undefined;
    for (let i = 0; i < pos.count; i++) {
      // glTF (x, y, z) = Blender (x, z, −y)
      const bx = pos.getX(i), by = -pos.getZ(i), bz = pos.getY(i);
      warp(bx, by, bz, p);
      pos.setXYZ(i, p.x, p.y, p.z);
      if (nrm) {
        // rotate the normal into the local lane frame (x → n, y → t, z → up)
        const nx = nrm.getX(i), ny = -nrm.getZ(i), nz = nrm.getY(i);
        nrm.setXYZ(i, f.nx * nx + f.tx * ny, nz, f.nz * nx + f.tz * ny);
      }
    }
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mesh.material);
    m.name = mesh.name;
    m.castShadow = mesh.castShadow; m.receiveShadow = mesh.receiveShadow;
    group.add(m);
  }
  for (const a of piece.anchors) {
    const bx = a.position.x, by = -a.position.z, bz = a.position.y;
    warp(bx, by, bz, p);
    if (a.kind === 'smoke') {
      if (!a.name.endsWith('-0')) continue; // one plume per stack
      const o = new THREE.Object3D();
      o.position.copy(p);
      group.add(o);
      kit.smoke.push({ anchor: o, local: new THREE.Vector3() });
    } else if (a.kind === 'hang') {
      const x = a.props;
      const num = (k: string, d: number) => (typeof x[k] === 'number' ? (x[k] as number) : d);
      const sign = buildHangingSign(kit, {
        armLength: num('arm', 1),
        board: {
          width: num('width', 0.9), height: num('height', 0.34),
          lettering: { text: String(x.text ?? ''), ground: String(x.ground ?? '#1d1a17'), style: String(x.style ?? 'cream') as LetterStyle, wear: 0.6, seed: 'knockturn-street-sign' },
          frame: kit.mats.tinted('oak', 0x2e2620, 'knockturn-sign-frame'),
        },
        length: 0.5,
      });
      // Arm straight out from the building line into the main street.
      layout.sampler.frame(ks, f);
      sign.group.position.copy(p);
      sign.group.rotation.y = Math.atan2(f.nx, f.nz);
      sign.group.userData.keep = true;
      group.add(sign.group);
      kit.animators.push(sign);
    }
  }
  return group;
}

/** Wrought-iron double gate with spear-topped bars, arched overthrow, scrolls and a hanging sign. Faces +Z. */
function buildGate(lib: MaterialLibrary, span: number): { group: THREE.Group; leaf: THREE.Object3D } {
  const rng = new SeededRandom('knockturn-gate');
  const iron = withInstanceUvJitter(lib.get('iron'), 'gate');
  const ironPlain = lib.get('iron');
  const group = new THREE.Group();
  group.name = 'knockturn-gate';
  const leafW = span / 2 - 0.08;
  const H = 2.45;

  // Posts
  const posts = new GeometryBucket();
  for (const sx of [-1, 1]) {
    posts.box(ironPlain, 0.09, 3.05, 0.09, 0.012, { x: sx * (span / 2 - 0.045), y: 1.525, z: 0 });
    posts.add(ironPlain, new THREE.SphereGeometry(0.07, 10, 8), new THREE.Matrix4().makeTranslation(sx * (span / 2 - 0.045), 3.12, 0));
  }
  // Overthrow arch + spikes + scrolls
  const arch = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-span / 2 + 0.05, 2.95, 0), new THREE.Vector3(0, 3.9, 0), new THREE.Vector3(span / 2 - 0.05, 2.95, 0));
  posts.add(ironPlain, new THREE.TubeGeometry(arch, 40, 0.02, 6, false));
  posts.box(ironPlain, span - 0.1, 0.035, 0.035, 0.006, { x: 0, y: 2.93, z: 0 });
  const scroll = (cx: number, mirror: number) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40, a = t * Math.PI * 3.2, r = 0.16 * (1 - t * 0.85);
      pts.push(new THREE.Vector3(cx + mirror * Math.cos(a) * r, 3.12 + Math.sin(a) * r, 0));
    }
    posts.add(ironPlain, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.011, 5, false));
  };
  scroll(-0.55, 1); scroll(0.55, -1); scroll(-0.95, 1); scroll(0.95, -1);
  group.add(posts.build('gate-frame'));

  const spikeGeo = mergeGeometries([
    normalizeForMerge(new THREE.ConeGeometry(0.028, 0.16, 6).translate(0, 0.08, 0)),
    normalizeForMerge(new THREE.SphereGeometry(0.022, 6, 4).translate(0, -0.005, 0)),
  ])!;
  const archSpikes = new THREE.InstancedMesh(spikeGeo, iron, 9);
  for (let i = 0; i < 9; i++) {
    const t = (i + 0.5) / 9;
    const p = arch.getPoint(t);
    archSpikes.setMatrixAt(i, new THREE.Matrix4().compose(p, new THREE.Quaternion(), new THREE.Vector3(1, 1.2 + 0.6 * Math.sin(t * Math.PI), 1)));
  }
  group.add(archSpikes);

  // Hanging sign (procedural lettering on an offscreen canvas)
  const sign = makeSignTexture('KNOCKTURN ALLEY');
  const plate = new THREE.Mesh(chamferBox(1.15, 0.26, 0.025, 0.008), [
    new THREE.MeshStandardMaterial({ map: sign, roughness: 0.6, metalness: 0.4 }),
  ][0]);
  // chamferBox UVs are metric; remap the front face to 0..1.
  const uv = plate.geometry.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 1.15 + 0.5, uv.getY(i) / 0.26 + 0.5);
  plate.position.set(0, 3.42, 0.03);
  plate.rotation.z = 0.035;
  plate.castShadow = true;
  group.add(plate);

  // Leaves (each pivots on its hinge post)
  let ajar: THREE.Object3D = group;
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * (span / 2 - 0.09), 0, 0);
    const leaf = new GeometryBucket();
    const x0 = -side * 0; // leaf spans from hinge toward the centre
    const cx = -side * leafW / 2;
    leaf.box(ironPlain, leafW, 0.05, 0.04, 0.008, { x: cx, y: 0.12, z: 0 });
    leaf.box(ironPlain, leafW, 0.05, 0.04, 0.008, { x: cx, y: 0.95, z: 0 });
    leaf.box(ironPlain, leafW, 0.05, 0.04, 0.008, { x: cx, y: H, z: 0 });
    leaf.box(ironPlain, 0.05, H + 0.05, 0.05, 0.008, { x: x0 - side * 0.025, y: H / 2, z: 0 });
    leaf.box(ironPlain, 0.045, H + 0.05, 0.045, 0.008, { x: -side * (leafW - 0.02), y: H / 2, z: 0 });
    // Circle motifs between the lower rails
    for (let k = 0; k < 3; k++) {
      const ring = new THREE.TorusGeometry(0.11, 0.012, 6, 20);
      leaf.add(ironPlain, ring, new THREE.Matrix4().makeTranslation(-side * (0.18 + k * (leafW - 0.36) / 2), 0.54, 0));
    }
    pivot.add(leaf.build('gate-leaf'));

    const nBars = Math.round(leafW / 0.11);
    const bars = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.011, 0.011, 1, 6).translate(0, 0.5, 0), iron, nBars);
    const tips = new THREE.InstancedMesh(spikeGeo, iron, nBars);
    for (let k = 0; k < nBars; k++) {
      const x = -side * (0.06 + (k * (leafW - 0.12)) / Math.max(1, nBars - 1));
      const tall = H + 0.08 + 0.12 * Math.sin((k / (nBars - 1)) * Math.PI) * (side < 0 ? 1 : 1);
      bars.setMatrixAt(k, new THREE.Matrix4().compose(new THREE.Vector3(x, 0.1, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rng.range(-0.008, 0.008))), new THREE.Vector3(1, tall - 0.1, 1)));
      tips.setMatrixAt(k, new THREE.Matrix4().makeTranslation(x, tall, 0));
    }
    for (const m of [bars, tips]) { m.castShadow = true; m.computeBoundingSphere(); pivot.add(m); }
    if (side < 0) { pivot.rotation.y = THREE.MathUtils.degToRad(24); ajar = pivot; } // left leaf hangs ajar
    else pivot.rotation.y = THREE.MathUtils.degToRad(-2);
    group.add(pivot);
  }
  group.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true; });
  return { group, leaf: ajar };
}

/** Procedural cobweb: radial threads and a sagging spiral, alpha-tested, faintly catching light. */
function cobwebMaterial(): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const rng = new SeededRandom('cobweb');
  g.strokeStyle = 'rgba(235,235,225,0.85)';
  g.lineWidth = 1.3;
  const cx = 18, cy = 18; // anchored in a corner
  const rays = 9;
  const angles = Array.from({ length: rays }, (_, i) => (i / (rays - 1)) * (Math.PI / 2) + rng.range(-0.05, 0.05));
  for (const a of angles) { g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * 250, cy + Math.sin(a) * 250); g.stroke(); }
  g.lineWidth = 1;
  for (let r = 22; r < 240; r += rng.range(11, 17)) {
    g.beginPath();
    angles.forEach((a, i) => {
      const rr = r + rng.range(-3, 3);
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      if (i === 0) g.moveTo(x, y);
      else { const pa = angles[i - 1]; const m = (a + pa) / 2; g.quadraticCurveTo(cx + Math.cos(m) * rr * 0.9, cy + Math.sin(m) * rr * 0.9, x, y); }
    });
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ color: 0xcfcfc4, map: tex, alphaMap: tex, transparent: true, alphaTest: 0.08, depthWrite: false, side: THREE.DoubleSide, roughness: 0.6 });
}

function makeSignTexture(text: string, bg = '#2a2622', ink = '#b9a47f'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 232;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, bg); grad.addColorStop(1, '#14110f');
  g.fillStyle = grad; g.fillRect(0, 0, c.width, c.height);
  // pitting
  const rng = new SeededRandom('sign');
  for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${rng.pick(['70,40,20', '0,0,0', '110,90,70'])},${rng.range(0.08, 0.3)})`; g.fillRect(rng.range(0, c.width), rng.range(0, c.height), rng.range(1, 5), rng.range(1, 4)); }
  g.strokeStyle = '#8a7a62'; g.lineWidth = 8; g.strokeRect(14, 14, c.width - 28, c.height - 28);
  g.font = 'bold 104px Georgia, "Times New Roman", serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#050403'; g.fillText(text, c.width / 2 + 3, c.height / 2 + 6);
  g.fillStyle = ink; g.fillText(text, c.width / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// ---------------------------------------------------------------------------
// Alcoves
// ---------------------------------------------------------------------------

function buildAlcoves(layout: StreetLayout, lib: MaterialLibrary): THREE.Group {
  const group = new THREE.Group();
  group.name = 'alcoves';
  const brick = lib.recipe('brick').worldSize;
  const mats: WallMaterials = { wall: lib.get('brick'), stone: lib.get('sandstone'), timber: lib.get('oak'), door: lib.get('oak'), iron: lib.get('iron') };
  const flagMats: THREE.Matrix4[] = [];
  const rng = new SeededRandom('alcoves');
  const H = 4.4;

  for (const al of layout.alcoves) {
    const tr = layout.getStreetTransform(al.s / layout.length, al.side, 0);
    const local = new THREE.Group();
    local.name = `alcove-${al.s}`;
    local.matrixAutoUpdate = false;
    local.matrix.copy(tr.matrix);
    const hw = al.width / 2, D = al.depth;
    const grime = withBaseGrime(lib.get('brick'), { groundY: tr.groundY, height: 1.0, strength: 0.6 });
    const m = { ...mats, wall: grime };

    const lw = buildWall({ name: 'alcove-l', length: D, height: H, thickness: 0.3, wallWorldSize: brick, materials: m, plinth: false });
    lw.rotation.y = Math.PI / 2; lw.position.set(-hw - 0.15, 0, 0);
    const rw = buildWall({ name: 'alcove-r', length: D, height: H, thickness: 0.3, wallWorldSize: brick, materials: m, plinth: false });
    rw.rotation.y = -Math.PI / 2; rw.position.set(hw + 0.15, 0, -D);
    const bw = buildWall({
      name: 'alcove-back', length: al.width + 0.6, height: H, thickness: 0.3, wallWorldSize: brick, materials: m,
      openings: [{ kind: 'door', x: 0.3 + hw - 0.45, y: 0.02, width: 0.9, height: 2.05, archRise: 0.16 }],
    });
    bw.position.set(-hw - 0.3, 0, -D - 0.15);
    local.add(lw, rw, bw);

    // Timber bressumer bridging the mouth, on carved brackets
    const top = new GeometryBucket();
    top.box(mats.timber, al.width + 0.7, 0.28, 0.34, 0.03, { x: 0, y: 3.15, z: -0.17 });
    for (const sx of [-1, 1]) top.box(mats.timber, 0.14, 0.55, 0.14, 0.02, { x: sx * (hw - 0.05), y: 2.8, z: -0.12 }, new THREE.Euler(0, 0, sx * -0.6));
    local.add(top.build('alcove-beam'));

    for (let z = -0.02; z > -D; ) {
      const dz = Math.min(rng.range(0.45, 0.7), D + z);
      for (let x = -hw; x < hw; ) {
        const w = Math.min(rng.range(0.45, 0.75), hw - x);
        if (w > 0.1) flagMats.push(tr.matrix.clone().multiply(new THREE.Matrix4().compose(
          new THREE.Vector3(x + w / 2, -0.045 + rng.range(-0.006, 0.006), z - dz / 2),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(rng.range(-0.015, 0.015), rng.range(-0.02, 0.02), rng.range(-0.015, 0.015))),
          new THREE.Vector3(w - 0.012, 1, dz - 0.012))));
        x += w;
      }
      z -= dz;
    }
    group.add(local);
  }
  mergeStatic(group, 'alcoves-static');
  const flags = new THREE.InstancedMesh(chamferBox(1, 0.08, 1, 0.012, lib.recipe('sandstone').worldSize), withInstanceUvJitter(lib.get('sandstone'), 'alcove-flags'), flagMats.length);
  flagMats.forEach((mm, i) => flags.setMatrixAt(i, mm));
  flags.castShadow = flags.receiveShadow = true;
  flags.computeBoundingSphere();
  flags.name = 'alcove-flags';
  group.add(flags);
  return group;
}
