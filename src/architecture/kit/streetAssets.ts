/**
 * Blender-modelled street pieces (not shops): the archway's street portal, lamp posts,
 * Knockturn's mouth, terrace shells… authored in `tools/blender/street/<id>.py` and
 * exported to `src/assets/street/<id>.glb` (`build.py --street <id>`).
 *
 * Same contract as the building shells (`blenderShell.ts`): one mesh per procedural
 * material name, world-projected UVs in metres (rescaled here by the recipe's
 * `worldSize`), and empties with glTF extras as anchors (`lamp.N` → pooled light,
 * `fascia.N` → lettering, `smoke.N`, or anything module-specific).
 *
 * Two ways to use a piece:
 *  - `streetGeometry(id, mat, ws)` — the merged geometry for one material, for
 *    InstancedMesh use (lamp posts).
 *  - `buildStreetPiece(mats, id)` — a group of meshes (+ anchors) to place and
 *    `mergeStatic` with the rest of a static structure.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { MaterialId } from '../../materials/recipes';
import type { KitMaterials } from './materials';

const URLS = import.meta.glob('../../assets/street/*.glb', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const pieces = new Map<string, THREE.Group>();
let loading: Promise<void> | null = null;

/** Load every street GLB once (idempotent; safe to await from several builders). */
export function preloadStreetAssets(): Promise<void> {
  if (loading) return loading;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  loading = Promise.all(Object.entries(URLS).map(async ([path, url]) => {
    const id = path.split('/').pop()!.replace(/\.glb$/, '');
    try {
      const gltf = await loader.loadAsync(url);
      gltf.scene.updateMatrixWorld(true);
      pieces.set(id, gltf.scene);
    } catch (e) {
      console.warn(`[streetAssets] failed to load ${id}`, e);
    }
  })).then(() => undefined);
  return loading;
}

export function hasStreetAsset(id: string): boolean { return pieces.has(id); }

function isMaterialId(mats: KitMaterials, id: string): id is MaterialId {
  try { return !!mats.lib.recipe(id as MaterialId); } catch { return false; }
}

/** Resolve a GLB material name (`brick`, `tint:oak:#hex`, `glow:#hex:k`, `lead`…) → material + UV world size. */
export function resolveStreetMaterial(mats: KitMaterials, name: string, overrides: Record<string, THREE.Material> = {}): { mat: THREE.Material; ws: number } | null {
  const base = name.startsWith('tint:') ? name.split(':')[1] : name;
  const wsOf = (id: string) => (isMaterialId(mats, id) ? mats.worldSize(id) : 1);
  if (overrides[name]) return { mat: overrides[name], ws: wsOf(base) };
  if (name.startsWith('lettering:')) return null;
  if (name.startsWith('glow:')) {
    const [, hex, k] = name.split(':');
    return { mat: mats.glow(new THREE.Color(hex).getHex(), Number(k) || 3), ws: 0 };
  }
  if (name.startsWith('interior:')) {
    const hex = name.split(':')[1];
    return { mat: mats.interior('oak', new THREE.Color(hex).getHex(), 0.6), ws: mats.worldSize('oak') };
  }
  if (name === 'glass' || name === 'glass-shop') return { mat: mats.get('glass'), ws: 0 };
  if (name.startsWith('tint:')) {
    const [, id, hex] = name.split(':');
    if (!isMaterialId(mats, id)) return null;
    return { mat: mats.tinted(id, hex, hex), ws: mats.worldSize(id) };
  }
  const alias: Record<string, [MaterialId, string]> = { lead: ['slate', '#5c656e'], terracotta: ['sandstone', '#e0956a'], 'dark-iron': ['iron', '#55565c'] };
  if (alias[name]) {
    const [id, hex] = alias[name];
    return { mat: mats.tinted(id, hex, `alias-${name}`), ws: mats.worldSize(id) };
  }
  if (isMaterialId(mats, name)) return { mat: mats.get(name), ws: mats.worldSize(name) };
  console.warn(`[streetAssets] unknown material "${name}"`);
  return { mat: mats.get('plaster'), ws: mats.worldSize('plaster') };
}

/** Plain Float32 copy in the piece's root frame (meshopt stores quantised ints), UVs rescaled by `ws`. */
function bake(mesh: THREE.Mesh, ws: number): THREE.BufferGeometry {
  const src = mesh.geometry;
  const g = new THREE.BufferGeometry();
  if (src.index) g.setIndex(Array.from(src.index.array as ArrayLike<number>));
  for (const [name, a] of Object.entries(src.attributes)) {
    const at = a as THREE.BufferAttribute;
    const out = new Float32Array(at.count * at.itemSize);
    for (let i = 0; i < at.count; i++) for (let c = 0; c < at.itemSize; c++) out[i * at.itemSize + c] = at.getComponent(i, c);
    g.setAttribute(name, new THREE.BufferAttribute(out, at.itemSize));
  }
  g.applyMatrix4(mesh.matrixWorld);
  const n = g.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (n) { const v = new THREE.Vector3(); for (let i = 0; i < n.count; i++) { v.fromBufferAttribute(n, i).normalize(); n.setXYZ(i, v.x, v.y, v.z); } }
  else g.computeVertexNormals();
  const uv = g.getAttribute('uv') as THREE.BufferAttribute | undefined;
  if (uv) {
    // glTF stores v flipped; textures here are v-up with flipY = false.
    const k = ws > 0 ? 1 / ws : 1;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k, (1 - uv.getY(i)) * k);
  } else {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
  }
  return g;
}

const meshName = (m: THREE.Object3D) => String(m.userData.mat ?? m.parent?.userData.mat ?? '');
const geomCache = new Map<string, THREE.BufferGeometry>();

/** Material names present in a piece. */
export function streetMaterials(id: string): string[] {
  const out = new Set<string>();
  pieces.get(id)?.traverse((o) => { if ((o as THREE.Mesh).isMesh) out.add(meshName(o)); });
  return [...out];
}

/** The geometry of every mesh in piece `id` wearing material `mat`, merged (shared, don't dispose). */
export function streetGeometry(id: string, mat: string, ws: number): THREE.BufferGeometry | null {
  const key = `${id}/${mat}/${ws}`;
  const hit = geomCache.get(key);
  if (hit) return hit;
  const src = pieces.get(id);
  if (!src) return null;
  const parts: THREE.BufferGeometry[] = [];
  src.traverse((o) => { if ((o as THREE.Mesh).isMesh && meshName(o) === mat) parts.push(bake(o as THREE.Mesh, ws)); });
  if (!parts.length) return null;
  const g = parts.length === 1 ? parts[0] : mergeGeometries(parts)!;
  g.computeBoundingSphere();
  geomCache.set(key, g);
  return g;
}

export interface StreetAnchor { name: string; kind: string; index: number; position: THREE.Vector3; props: Record<string, unknown> }
export interface StreetPiece {
  group: THREE.Group;
  anchors: StreetAnchor[];
  /** Pooled lights made from `lamp.N` anchors (already added to the group). */
  lights: THREE.PointLight[];
}

/** Instantiate a piece as plain meshes (in its own frame: +Z toward the street, origin ground-centre). */
export function buildStreetPiece(mats: KitMaterials, id: string, overrides: Record<string, THREE.Material> = {}): StreetPiece {
  const src = pieces.get(id);
  if (!src) throw new Error(`street asset "${id}" is not loaded`);
  const group = new THREE.Group();
  group.name = `street:${id}`;
  const anchors: StreetAnchor[] = [];
  const lights: THREE.PointLight[] = [];
  const names = new Set<string>();
  src.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) names.add(meshName(o));
    else if (typeof o.userData.anchor === 'string') {
      const x = o.userData as Record<string, unknown>;
      anchors.push({ name: String(x.label ?? o.name), kind: String(x.anchor), index: Number(x.index ?? 0), position: new THREE.Vector3().setFromMatrixPosition(o.matrixWorld), props: x });
    }
  });
  for (const name of names) {
    const r = resolveStreetMaterial(mats, name, overrides);
    if (!r) continue;
    const g = streetGeometry(id, name, r.ws);
    if (!g) continue;
    const m = new THREE.Mesh(g, r.mat);
    m.name = `${id}:${name}`;
    const glow = name.startsWith('glow:') || name.startsWith('glass');
    m.castShadow = !glow;
    m.receiveShadow = !name.startsWith('glow:');
    group.add(m);
  }
  for (const a of anchors) {
    if (a.kind !== 'lamp') continue;
    const p = a.props;
    const l = new THREE.PointLight(new THREE.Color(typeof p.color === 'string' ? p.color : '#ffb458'), typeof p.intensity === 'number' ? p.intensity : 2.4,
      typeof p.distance === 'number' ? p.distance : 6, 2);
    l.position.copy(a.position);
    group.add(l);
    lights.push(l);
  }
  return { group, anchors, lights };
}
