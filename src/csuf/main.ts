import * as THREE from 'three';
import { createRenderer } from '../core/renderer';
import { createPostProcessing } from '../core/postprocessing';
import { DebugHud } from '../core/debugHud';
import { IS_TOUCH, QUALITY } from '../core/device';
import { SeededRandom } from '../core/random';
import { HAND_LAYOUT, loadCampus, type BuildingSpec, type CampusData, type Pt } from './campusData';
import { buildBuildings } from './buildings';
import { buildLandscape, SHARED_POOL } from './landscape';
import { SHARED } from './shading';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { buildSigns } from './signs';
import { Explorer, type ExploreMode } from './explorer';
import { createSky, PRESETS, skyEnvironment, type TimeOfDay } from './sky';
import { CampusUi, titleCard } from './ui';
import { pointInPoly } from './geom';

const container = document.getElementById('app')!;
const renderer = createRenderer(container);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, container.clientWidth / container.clientHeight, 0.3, 6000);
const post = createPostProcessing(renderer, scene, camera);
post.film.uniforms.uVignette.value = 0.22;
post.film.uniforms.uGrain.value = 0.02;
post.film.uniforms.uAberration.value = 0.6;
post.bloom.strength = 0.35;
// Ground-truth AO: contact shadows under eaves, fins, benches and trees (desktop only).
let gtao: GTAOPass | null = null;
if (!IS_TOUCH) {
  gtao = new GTAOPass(scene, camera, container.clientWidth, container.clientHeight);
  gtao.updateGtaoMaterial({ radius: 2.2, distanceExponent: 1.4, thickness: 1.5, scale: 1.1, samples: 12 });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
  gtao.blendIntensity = 0.9;
  post.composer.insertPass(gtao, 1);
}
const hud = new DebugHud(renderer);

const loading = document.createElement('div');
Object.assign(loading.style, { position: 'fixed', inset: '0', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', font: '600 15px "Helvetica Neue", Arial, sans-serif', background: '#0f2747', zIndex: '60' });
loading.textContent = 'Building Cal State Fullerton…';
document.body.appendChild(loading);
await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)));

// ── data
const data: CampusData = await loadCampus();
const approximate = data === HAND_LAYOUT;
data.buildings.push(...neighbourhood(data));

// ── lights & sky
const hemi = new THREE.HemisphereLight(0xbfd8ff, 0x8a7f66, 1);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(QUALITY.shadowMap * 2, QUALITY.shadowMap * 2);
sun.shadow.bias = -0.0003;
sun.shadow.normalBias = 0.04;
sun.shadow.radius = 2.5;
scene.add(sun, sun.target);
const sky = createSky();
scene.add(sky.mesh);
scene.fog = new THREE.Fog(0xc9d9e6, 250, 2600);

// ── world
const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const { group: bGroup, buildings } = buildBuildings(data, aniso);
scene.add(bGroup);
const land = buildLandscape(data, buildings, aniso);
scene.add(land.group);
scene.add(buildSigns(buildings));

// Glazing / lamp materials that react to time of day.
const glassMats: THREE.MeshStandardMaterial[] = [];
const lampMats: THREE.MeshStandardMaterial[] = [];
scene.traverse((o) => {
  const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
  if (!m || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial) return;
  if (o.name === 'glass') glassMats.push(m);
  if (o.name === 'lamp-heads') lampMats.push(m);
});

// Distance culling for small-detail instance cells (see InstanceBatch.build).
const culled: THREE.Object3D[] = [];
scene.traverse((o) => { if (o.userData.cull) culled.push(o); });

const explorer = new Explorer(camera, renderer.domElement, [...buildings.filter((b) => !b.canopy).map((b) => b.ring), ...land.blockers]);
// overview starts centred on the campus
{
  const ring = data.campus[0] ?? buildings[0].ring;
  const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
  explorer.teleport((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2);
}

let time: TimeOfDay = 'day';
const envCache = new Map<TimeOfDay, THREE.Texture>();
function setTime(t: TimeOfDay): void {
  time = t;
  const p = PRESETS[t];
  sky.set(p);
  sun.color.set(p.sunColor); sun.intensity = p.sunIntensity;
  hemi.color.set(p.hemiSky); hemi.groundColor.set(p.hemiGround); hemi.intensity = p.hemiIntensity;
  const fog = scene.fog as THREE.Fog;
  fog.color.set(p.fog); fog.near = p.fogNear; fog.far = p.fogFar;
  renderer.toneMappingExposure = p.exposure;
  if (!envCache.has(t)) envCache.set(t, skyEnvironment(renderer, p));
  scene.environment = envCache.get(t)!;
  scene.environmentIntensity = t === 'night' ? 0.25 : 1;
  SHARED.uNight.value = p.windowGlow;
  if (SHARED_POOL.material) SHARED_POOL.material.opacity = t === 'night' ? 0.55 : t === 'golden' ? 0.12 : 0;
  for (const m of lampMats) m.emissiveIntensity = p.lampGlow;
  post.bloom.strength = t === 'night' ? 0.8 : 0.35;
  ui?.setTime(t);
}

function setMode(m: ExploreMode): void {
  explorer.setMode(m);
}

let ui: CampusUi | null = null;
setTime('day');
// first frame compiles shaders behind the loading card
renderer.compile(scene, camera);
loading.remove();

ui = new CampusUi(data, buildings, explorer, { setMode, setTime }, IS_TOUCH);
ui.setMode(explorer.mode);
ui.setTime(time);
explorer.onModeChange = (m) => ui!.setMode(m);
renderer.domElement.addEventListener('click', () => explorer.lock());

titleCard(data.attribution, approximate).then(() => {
  // start in front of the Pollak Library
  setMode('walk');
  const lib = buildings.find((b) => /poll?ac?k|library/i.test(b.name)) ?? buildings[0];
  explorer.teleport(lib.entrance.x, lib.entrance.z, lib.entrance.yaw);
  if (!IS_TOUCH) explorer.lock();
});

// ── loop
function onResize(): void {
  const w = container.clientWidth, h = container.clientHeight;
  camera.aspect = w / h;
  camera.fov = camera.aspect < 1 ? 75 : 60;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  post.setSize(w, h);
}
window.addEventListener('resize', onResize);
onResize();

const timer = new THREE.Timer();
const focus = new THREE.Vector3();
renderer.setAnimationLoop((t) => {
  timer.update(t);
  const dt = Math.min(timer.getDelta(), 0.1);
  explorer.update(dt);
  land.update(dt);
  ui?.update(camera);

  // sky follows the camera; the shadow frustum follows what we're looking at, texel-snapped
  sky.mesh.position.copy(camera.position);
  const overview = explorer.mode === 'overview';
  const p = explorer.planar;
  const ext = overview ? 700 : explorer.mode === 'fly' ? Math.min(400, 80 + camera.position.y) : 110;
  focus.set(overview ? p.x : camera.position.x, 0, overview ? p.z : camera.position.z);
  const sc = sun.shadow.camera;
  if (sc.right !== ext) { sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = 3000; sc.updateProjectionMatrix(); }
  const texel = (ext * 2) / sun.shadow.mapSize.x;
  focus.x = Math.round(focus.x / texel) * texel; focus.z = Math.round(focus.z / texel) * texel;
  sun.target.position.copy(focus);
  sun.position.copy(focus).addScaledVector(PRESETS[time].sunDir, 1200);

  hud.beginFrame();
  SHARED.uTime.value = timer.getElapsed();
  for (const o of culled) { const c = o.userData.cull; o.visible = Math.hypot(camera.position.x - c.x, camera.position.z - c.z) < c.r + camera.position.y * 0.5; }
  post.update(timer.getElapsed());
  post.composer.render(dt);
  hud.endFrame();
});

/**
 * Off-campus context: low stucco apartments and strip retail across State College Blvd
 * and Nutwood Ave, so the campus edges read correctly. Clearly labelled as off-campus.
 */
function neighbourhood(d: CampusData): BuildingSpec[] {
  const rng = new SeededRandom('csuf-neighbourhood');
  const out: BuildingSpec[] = [];
  const occupied = (x: number, z: number) => d.campus.some((c) => pointInPoly(x, z, c)) || d.buildings.some((b) => pointInPoly(x, z, b.outer));
  const road = (x: number, z: number) => d.lines.some((l) => /primary|secondary|motorway|tertiary/.test(l.kind) && l.pts.some((p, i) => {
    const q = l.pts[i + 1]; if (!q) return false;
    const dx = q[0] - p[0], dz = q[1] - p[1], L2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / L2));
    return Math.hypot(x - p[0] - dx * t, z - p[1] - dz * t) < (l.width ?? 20) / 2 + 12;
  }));
  // Only fill beyond the mapped area: inside it, real (OSM) buildings already stand.
  const all = d.buildings.flatMap((b) => b.outer);
  const mx0 = Math.min(...all.map((p) => p[0])), mx1 = Math.max(...all.map((p) => p[0]));
  const mz0 = Math.min(...all.map((p) => p[1])), mz1 = Math.max(...all.map((p) => p[1]));
  const mapped = d !== HAND_LAYOUT;
  const blocks: [number, number, number, number][] = mapped
    ? [[mx0 - 320, mz0 - 280, mx1 + 320, mz1 + 280]]
    : [[-760, -900, -450, 440], [-700, 410, 560, 760]];
  for (const [x0, z0, x1, z1] of blocks) {
    for (let x = x0; x < x1; x += mapped ? 60 : 48) for (let z = z0; z < z1; z += mapped ? 52 : 42) {
      const cx = x + rng.range(-4, 4), cz = z + rng.range(-4, 4);
      const w = rng.range(22, 36), dd = rng.range(16, 26);
      const corners: Pt[] = [[cx - w / 2, cz - dd / 2], [cx + w / 2, cz - dd / 2], [cx + w / 2, cz + dd / 2], [cx - w / 2, cz + dd / 2]];
      if (mapped && cx > mx0 - 20 && cx < mx1 + 20 && cz > mz0 - 20 && cz < mz1 + 20) continue;
      if (corners.some(([px, pz]) => occupied(px, pz) || road(px, pz)) || rng.chance(0.15)) continue;
      out.push({ id: `nb-${out.length}`, name: 'Off-campus', simple: true, levels: rng.int(1, 3), style: 'stucco', tint: rng.pick(['#e8dcc4', '#dccbb0', '#efe4d0', '#d9c7a8', '#e4d2c0']), outer: corners });
    }
  }
  return out;
}

// Handle for automated screenshots / console exploration.
(window as unknown as { csuf: unknown }).csuf = { explorer, setMode, setTime, buildings, camera, renderer, scene };
