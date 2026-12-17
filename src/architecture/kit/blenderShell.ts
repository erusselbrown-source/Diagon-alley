/**
 * Blender-modelled building shells.
 *
 * Exteriors authored headless in Blender (`tools/blender/`, one script per building)
 * are exported as GLB into `src/assets/buildings/<id>.glb`. The GLB carries geometry
 * only: each mesh is named after the procedural material it should wear
 * (`brick`, `tint:oak:#3a3e52`, `glow:#ffb060:3`, `glass-shop`, `lettering:0`, …)
 * and has world-projected UVs in metres, which are rescaled here by the recipe's
 * `worldSize` so texel density matches the rest of the street. No textures are
 * ever loaded from file.
 *
 * Empties in the GLB (with glTF extras) mark where the game builds its own
 * interactive/dynamic parts: `door.N` (openable doors, aligned with walk-in
 * interiors), `display.N` (window dioramas), `fascia.N` (lettering), `hang.N`
 * (swinging signs), `lamp.N` (pooled lights) and `smoke.N` (chimney smoke).
 *
 * Local frame matches every other shop: origin at front-centre ground level,
 * +Z toward the street, +X to the viewer's right.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { MaterialId } from '../../materials/recipes';
import type { Animator, Kit } from './context';
import type { Bay } from './bay';
import { buildDoor } from './door';
import { letteringMaterial, type LetterStyle } from './lettering';
import { buildHangingSign, type HangingSign } from './sign';
import { shopGlass, type PlacedDisplay, type PlacedDoor } from './shopfront';

const URLS = import.meta.glob('../../assets/buildings/*.glb', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const shells = new Map<string, THREE.Group>();

/** Ids of every Blender shell bundled with the game. */
export const SHELL_IDS = Object.keys(URLS).map((p) => p.split('/').pop()!.replace(/\.glb$/, ''));

/** Load every GLB shell (call once, before shops are built). */
export async function preloadShells(onProgress?: (done: number, total: number) => void): Promise<void> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  let done = 0;
  await Promise.all(Object.entries(URLS).map(async ([path, url]) => {
    const id = path.split('/').pop()!.replace(/\.glb$/, '');
    try {
      const gltf = await loader.loadAsync(url);
      shells.set(id, gltf.scene);
    } catch (e) {
      console.warn(`[blenderShell] failed to load ${id}`, e);
    }
    onProgress?.(++done, SHELL_IDS.length);
  }));
}

export function hasShell(id: string): boolean { return shells.has(id); }

/** Shell id for a shop name: "Florean Fortescue's Ice Cream Parlour" → "florean-fortescues-ice-cream-parlour". */
export function shellId(name: string): string {
  return name.toLowerCase().replace(/[’']/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export interface ShellOptions {
  /** Fascia lettering, indexed by `fascia.N`. */
  fascias?: { text: string; sub?: string; style?: LetterStyle; ground?: string; wear?: number; italic?: boolean }[];
  /** Door leaf material override (defaults to the door anchor's `leaf` prop, else oak). */
  doorLeaf?: THREE.Material;
  /** Material behind window glass (warm interior box). */
  interior?: MaterialId;
}

export interface Shell {
  group: THREE.Group;
  doors: PlacedDoor[];
  displays: (PlacedDisplay & { theme?: string; glow?: string })[];
  signs: HangingSign[];
  animators: Animator[];
  /** Named anchors (any empty), for module-specific decoration. */
  anchors: Map<string, THREE.Object3D>;
}

const PAINT_PREFIX = 'paint-';
const BASE_IDS = new Set<string>(['cobblestone', 'brick', 'plaster', 'oak', 'slate', 'iron', 'brass', 'marble', 'glass', 'granite', 'sandstone', 'grit', 'slate-tile', 'copper', 'leather', 'velvet', 'dragonhide']);
const ALIASES: Record<string, [MaterialId, string]> = {
  lead: ['slate', '#5c656e'],
  terracotta: ['sandstone', '#e0956a'],
  'dark-iron': ['iron', '#55565c'],
};

function isMaterialId(id: string): id is MaterialId { return BASE_IDS.has(id) || id.startsWith(PAINT_PREFIX); }

/** Resolve a GLB material name to a kit material plus the UV world size it tiles at (0 = leave UVs). */
/**
 * Shared vertex-coloured variant of a library material: every shell's tints of one
 * texture batch into a single material (and so one draw per street cell), with the
 * tint carried as a per-vertex colour multiplier instead of a cloned material.
 */
function vc(kit: Kit, id: MaterialId): THREE.Material {
  return kit.mats.memo(`shell-vc:${id}`, () => {
    const m = kit.mats.get(id).clone();
    m.vertexColors = true;
    m.name = `${id}~vc`;
    return m;
  });
}

function resolve(kit: Kit, name: string, opts: ShellOptions): { mat: THREE.Material; ws: number; tint?: THREE.Color } | null {
  const M = kit.mats;
  if (name.startsWith('lettering:')) return null;
  if (name === 'glass-shop' || name === 'glass') return { mat: shopGlass(kit), ws: 0 };
  if (name.startsWith('glow:')) {
    const [, hex, k] = name.split(':');
    return { mat: M.glow(new THREE.Color(hex).getHex(), Number(k) || 3), ws: 0 };
  }
  if (name.startsWith('interior:')) {
    const hex = name.split(':')[1];
    return { mat: M.interior(opts.interior ?? 'oak', new THREE.Color(hex).getHex(), 0.6), ws: M.worldSize(opts.interior ?? 'oak') };
  }
  if (name.startsWith('tint:')) {
    const [, id, hex] = name.split(':');
    if (!isMaterialId(id)) return null;
    return { mat: vc(kit, id), ws: M.worldSize(id), tint: new THREE.Color(hex) };
  }
  if (ALIASES[name]) {
    const [id, hex] = ALIASES[name];
    return { mat: vc(kit, id), ws: M.worldSize(id), tint: new THREE.Color(hex) };
  }
  if (isMaterialId(name)) return { mat: vc(kit, name), ws: M.worldSize(name), tint: new THREE.Color(1, 1, 1) };
  console.warn(`[blenderShell] unknown material "${name}"`);
  return { mat: M.get('plaster'), ws: M.worldSize('plaster') };
}

/** Copy with plain Float32 attributes (meshopt quantises to normalised ints, which won't merge with kit geometry). */
function toFloat(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  if (src.index) g.setIndex(Array.from(src.index.array as ArrayLike<number>));
  for (const [name, a] of Object.entries(src.attributes)) {
    const at = a as THREE.BufferAttribute;
    const out = new Float32Array(at.count * at.itemSize);
    for (let i = 0; i < at.count; i++) for (let c = 0; c < at.itemSize; c++) out[i * at.itemSize + c] = at.getComponent(i, c);
    g.setAttribute(name, new THREE.BufferAttribute(out, at.itemSize));
  }
  if (g.getAttribute('normal')) {
    const n = g.getAttribute('normal') as THREE.BufferAttribute;
    for (let i = 0; i < n.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(n, i).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  }
  return g;
}

const geomCache = new Map<string, THREE.BufferGeometry>();

/** Instantiate a shell. Geometry is shared per (shell, mesh), so repeated fillers cost no extra memory. */
export function buildShell(kit: Kit, id: string, opts: ShellOptions = {}): Shell {
  const src = shells.get(id);
  if (!src) throw new Error(`Blender shell "${id}" is not loaded`);
  const group = new THREE.Group();
  group.name = `shell:${id}`;
  const anchors = new Map<string, THREE.Object3D>();
  const empties: THREE.Object3D[] = [];
  src.updateMatrixWorld(true);

  src.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      const name = String(mesh.userData.mat ?? (mesh.parent?.userData.mat) ?? '');
      const r = resolve(kit, name, opts);
      if (!r) return;
      const key = `${id}/${mesh.uuid}/${r.ws}/${r.tint?.getHexString() ?? ''}`;
      let g = geomCache.get(key);
      if (!g) {
        g = toFloat(mesh.geometry);
        g.applyMatrix4(mesh.matrixWorld);
        const uv = g.getAttribute('uv') as THREE.BufferAttribute | undefined;
        if (uv && r.ws > 0) {
          // glTF stores v flipped (1 - v); textures here are v-up with flipY = false.
          for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / r.ws, (1 - uv.getY(i)) / r.ws);
        }
        if (!g.getAttribute('normal')) g.computeVertexNormals();
        if (r.tint) {
          const n = g.getAttribute('position').count, c = new Float32Array(n * 3);
          for (let i = 0; i < n; i++) { c[i * 3] = r.tint.r; c[i * 3 + 1] = r.tint.g; c[i * 3 + 2] = r.tint.b; }
          g.setAttribute('color', new THREE.BufferAttribute(c, 3));
        }
        geomCache.set(key, g);
      }
      const m = new THREE.Mesh(g, r.mat);
      m.name = `${id}:${name}`;
      const glassy = name.startsWith('glass') || name.startsWith('glow:') || name.startsWith('interior:');
      m.castShadow = !glassy;
      m.receiveShadow = !name.startsWith('glow:');
      group.add(m);
    } else if (typeof o.userData.anchor === 'string') {
      empties.push(o);
    }
  });

  const doors: PlacedDoor[] = [];
  const displays: Shell['displays'] = [];
  const signs: HangingSign[] = [];
  const animators: Animator[] = [];
  const M = kit.mats;
  const interiorBase = opts.interior ?? 'oak';

  for (const e of empties) {
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    e.matrixWorld.decompose(p, q, s);
    const x = (e.userData ?? {}) as Record<string, unknown>;
    const num = (k: string, d: number) => (typeof x[k] === 'number' ? (x[k] as number) : d);
    const str = (k: string, d: string) => (typeof x[k] === 'string' ? (x[k] as string) : d);
    const a = new THREE.Object3D();
    const kind = String(x.anchor), n = num('index', 0);
    a.name = String(x.label ?? `${kind}.${n}`);
    a.userData = { ...x }; // anchor props (e.g. `pts` polylines) for module-specific decoration
    a.position.copy(p);
    a.userData = { ...x }; // anchor props (glTF extras), for module-specific anchors
    anchors.set(a.name, a);
    group.add(a);

    if (kind === 'door') {
      const floor = num('floor', 0.16);
      const leafMat = opts.doorLeaf ?? (typeof x.leaf === 'string' && isMaterialId(x.leaf) ? M.get(x.leaf) : M.tinted('oak', 0x6a4a34, 'shell-door'));
      const d = buildDoor({
        width: num('width', 1), height: num('height', 2.2), floor, transom: num('transom', 0.4), fanlight: !!x.fanlight,
        glazedUpper: x.glazed !== false, recess: num('recess', 0.22), openable: !!x.openable,
        leaf: leafMat, frame: leafMat, stone: M.get('sandstone'), brass: M.get('brass'), glass: M.get('glass'),
        interior: M.interior(interiorBase, new THREE.Color(str('glow', '#ffb066')).getHex(), 0.6),
      });
      d.group.position.set(p.x, 0, p.z);
      group.add(d.group);
      doors[n] = { x: p.x, width: d.width, floor, leaves: d.leaves };
    } else if (kind === 'display') {
      const halfWidth = num('halfWidth', 0.8), depth = num('depth', 0.3), interiorDepth = num('interiorDepth', 1.5), height = num('height', 1.8);
      const glow = str('glow', '#ffb066');
      // Warm, inside-out room box behind the facade opening (the Bay kit part normally makes this).
      if (!x.noBox) {
        const W = halfWidth * 2 + 0.34;
        const box = new THREE.BoxGeometry(W, height + 0.36, interiorDepth);
        box.translate(0, height / 2 + 0.04, -interiorDepth / 2 - 0.3 + 0.001);
        const bm = new THREE.Mesh(box, M.interior(interiorBase, new THREE.Color(glow).getHex(), 0.6));
        bm.position.copy(a.position);
        group.add(bm);
      }
      const bay: Bay = { group: new THREE.Group(), display: a, hole: { x: -halfWidth, y: p.y, width: halfWidth * 2, height }, displaySize: { halfWidth, depth, interiorDepth, height } };
      displays[n] = { anchor: a, bay, kind: depth > 0.05 ? 'bay' : 'window', theme: typeof x.theme === 'string' ? x.theme : undefined, glow };
    } else if (kind === 'fascia') {
      // Lettering from the module, else from the anchor itself (posters/bills authored in Blender).
      const f = opts.fascias?.[n] ?? (typeof x.text === 'string'
        ? { text: x.text, sub: typeof x.sub === 'string' ? x.sub : undefined, style: str('style', 'gold') as LetterStyle, ground: str('ground', '#1a1a1a'), wear: num('wear', 0.2), italic: !!x.italic }
        : undefined);
      if (!f) continue;
      const w = num('width', 3), h = num('height', 0.45);
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), letteringMaterial({
        text: f.text, sub: f.sub, aspect: w / h, ground: f.ground ?? str('ground', '#1a1a1a'), style: f.style ?? 'gold', wear: f.wear ?? 0.3, seed: `${id}-${n}`, italic: f.italic,
        resolution: typeof x.resolution === 'number' ? x.resolution : undefined,
      }));
      plane.position.copy(p);
      plane.position.z += 0.004;
      plane.rotation.x = num('tilt', 0);
      plane.rotation.z = num('roll', 0);
      group.add(plane);
    } else if (kind === 'hang') {
      const sign = buildHangingSign(kit, {
        armLength: num('arm', 1.0),
        board: {
          width: num('width', 0.62), height: num('height', 0.44),
          lettering: { text: str('text', ''), sub: typeof x.sub === 'string' ? x.sub : undefined, ground: str('ground', '#1a1a1a'), style: (str('style', 'gold') as LetterStyle), wear: 0.5, seed: `${id}-sign-${n}`, italic: !!x.italic },
          frame: M.tinted('oak', 0x3a2a1c, 'shell-sign-frame'),
        },
        length: num('length', 0.6),
      });
      sign.group.position.copy(p);
      sign.group.rotation.y = num('yaw', 0);
      group.add(sign.group);
      signs.push(sign);
      animators.push(sign);
    } else if (kind === 'lamp') {
      const l = new THREE.PointLight(new THREE.Color(str('color', '#ffb458')), num('intensity', 2.4), num('distance', 6), 2);
      l.position.copy(p);
      group.add(l);
    } else if (kind === 'smoke') {
      kit.smoke.push({ anchor: a, local: new THREE.Vector3() });
    }
  }
  return { group, doors: doors.filter(Boolean), displays: displays.filter(Boolean), signs, animators, anchors };
}
