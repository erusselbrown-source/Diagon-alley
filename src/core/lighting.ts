/**
 * Storybook lighting for the whole alley.
 *
 *  - Key light: sun (or moon) DirectionalLight with soft PCF shadows. Its ortho
 *    camera is fitted round the view (biased ahead of the walker) and
 *    texel-snapped so shadows never shimmer; bias / normal bias scale with
 *    the shadow texel so there's neither acne nor peter-panning.
 *  - Rim light: a soft, shadowless counter-light from the opposite side that
 *    picks silhouettes (eaves, signs, lamp posts) out of the shade.
 *  - Hemisphere bounce: sky-tinted fill above, warm cobble bounce below, so
 *    shaded facades stay readable and never go flat black.
 *  - LightPool: a fixed set of real PointLights assigned each frame to the
 *    virtual sources (lamps, braziers, lanterns, spell lights) that matter most
 *    on screen, with hysteresis, stable slots and smooth fades — constant light
 *    count, so no shader recompiles and no popping.
 *  - Atmosphere presets cross-fade sky, key/rim/bounce, height fog, exposure,
 *    bloom, colour grade, god rays, sunbeam motes, lamp level, wetness, rain,
 *    lightning and the procedural reflection environment.
 */
import * as THREE from 'three';
import type GUI from 'lil-gui';
import { QUALITY } from './device';
import type { PostFX } from './postprocessing';
import { createSkyEnvironment } from './environment';
import type { Sky } from '../fx/sky';
import type { Rain } from '../fx/rain';
import { createSunMotes } from '../fx/sunMotes';
import { setPuddleWetness } from '../materials/puddleMaterial';

// ---------------------------------------------------------------------------
// Light pool
// ---------------------------------------------------------------------------

export interface LightSource {
  position: THREE.Vector3;
  color: THREE.Color;
  distance: number;
  decay: number;
  intensity: () => number;
  /** If set, the world position is read from this object every frame. */
  follow?: THREE.Object3D;
}

interface PoolState { weight: number; slot: number; importance: number }

export class LightPool {
  readonly lights: THREE.PointLight[] = [];
  readonly sources: LightSource[] = [];
  private readonly state = new Map<LightSource, PoolState>();
  private readonly slotOwner: (LightSource | null)[] = [];
  private readonly frustum = new THREE.Frustum();
  private readonly projView = new THREE.Matrix4();
  private readonly sphere = new THREE.Sphere();
  private readonly ranked: LightSource[] = [];

  constructor(scene: THREE.Scene, readonly size = 14) {
    for (let i = 0; i < size; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 15, 1.8);
      l.name = `pool-light-${i}`;
      scene.add(l);
      this.lights.push(l);
      this.slotOwner.push(null);
    }
  }

  add(...s: LightSource[]): void {
    for (const x of s) { this.sources.push(x); this.state.set(x, { weight: 0, slot: -1, importance: 0 }); }
  }

  /** Hide existing PointLights under `root` and drive them through the pool instead. */
  adoptPointLights(root: THREE.Object3D): number {
    let n = 0;
    root.traverse((o) => {
      const l = o as THREE.PointLight;
      if (!l.isPointLight || this.lights.includes(l)) return;
      l.visible = false; // excluded from shading; still animated by its owner
      this.add({ position: new THREE.Vector3(), follow: l, color: l.color, distance: l.distance || 15, decay: l.decay, intensity: () => l.intensity });
      n++;
    });
    return n;
  }

  /**
   * Importance ≈ how much of the visible frame a light can affect: its
   * brightness × reach² over distance², heavily discounted when its sphere of
   * influence is off-screen. Lights already on screen get a hysteresis bonus
   * so two similar candidates don't trade places every frame while walking.
   */
  update(camera: THREE.Camera, dt: number): void {
    // A negative or huge frame step (timer hiccup, tab switch, long shader compile) would push the
    // fade weights outside [0, 1], and the smoothstep below turns that into lights millions of
    // times too bright that take many seconds to settle. Clamp the step and the weights.
    dt = Number.isFinite(dt) ? THREE.MathUtils.clamp(dt, 0, 0.1) : 0;
    this.projView.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.projView);
    const cam = camera.position;
    this.ranked.length = 0;
    for (const s of this.sources) {
      const st = this.state.get(s)!;
      if (s.follow) s.follow.getWorldPosition(s.position);
      const I = Math.max(0, s.intensity());
      const reach = s.distance > 0 ? s.distance : 15;
      const d = s.position.distanceTo(cam);
      st.importance = 0;
      if (I <= 0.01 || !Number.isFinite(d) || d > reach + 45) continue;
      const visible = this.frustum.intersectsSphere(this.sphere.set(s.position, reach * 0.85));
      let imp = (I * reach * reach) / (d * d + 2);
      if (!visible) imp *= d < reach * 0.6 ? 0.5 : 0.08; // close behind you still lights what you see
      if (st.slot >= 0) imp *= 1.4;
      st.importance = imp;
      this.ranked.push(s);
    }
    this.ranked.sort((a, b) => this.state.get(b)!.importance - this.state.get(a)!.importance);
    // Want the top (size − 2): two spare slots let outgoing lights fade while incoming ones fade in.
    const want = new Set(this.ranked.slice(0, Math.max(1, this.size - 2)));
    const kIn = 1 - Math.exp(-dt * 3.2), kOut = 1 - Math.exp(-dt * 4.5);
    for (const s of this.sources) {
      const st = this.state.get(s)!;
      if (want.has(s) && st.slot < 0) {
        const free = this.slotOwner.indexOf(null);
        if (free >= 0) { st.slot = free; this.slotOwner[free] = s; }
      }
      if (st.slot < 0) { st.weight = 0; continue; }
      st.weight = THREE.MathUtils.clamp(st.weight + ((want.has(s) ? 1 : 0) - st.weight) * (want.has(s) ? kIn : kOut), 0, 1);
      if (!want.has(s) && st.weight < 0.004) { this.slotOwner[st.slot] = null; st.slot = -1; st.weight = 0; }
    }
    // If every slot is held by fading lights and a wanted one is waiting, evict the faintest fader.
    for (const s of want) {
      const st = this.state.get(s)!;
      if (st.slot >= 0) continue;
      let worst = -1, wv = Infinity;
      this.slotOwner.forEach((o, i) => { if (o && !want.has(o)) { const w = this.state.get(o)!.weight; if (w < wv) { wv = w; worst = i; } } });
      if (worst < 0 || wv > 0.15) break;
      const old = this.slotOwner[worst]!;
      const os = this.state.get(old)!; os.slot = -1; os.weight = 0;
      this.slotOwner[worst] = s; st.slot = worst; st.weight = 0;
    }
    this.lights.forEach((l, i) => {
      const s = this.slotOwner[i];
      if (!s) { l.intensity = 0; return; }
      const st = this.state.get(s)!;
      l.position.copy(s.position);
      l.color.copy(s.color);
      l.distance = s.distance;
      l.decay = s.decay;
      const e = st.weight * st.weight * (3 - 2 * st.weight); // smoothstep fade
      l.intensity = Math.max(0, s.intensity()) * e;
    });
  }
}

// ---------------------------------------------------------------------------
// Atmosphere presets
// ---------------------------------------------------------------------------

export interface Atmosphere {
  // sky
  zenith: THREE.Color; horizon: THREE.Color; glow: THREE.Color;
  cloudDark: THREE.Color; cloudLit: THREE.Color; cover: number; stars: number; sun: number; moon: number;
  // lights
  keyColor: THREE.Color; keyIntensity: number; keyDir: THREE.Vector3; shadowSoftness: number;
  rimColor: THREE.Color; rimIntensity: number;
  hemiSky: THREE.Color; hemiGround: THREE.Color; hemiIntensity: number;
  // air
  fogColor: THREE.Color; fogDensity: number; mistColor: THREE.Color;
  shafts: number; shaftColor: THREE.Color; motes: number;
  // camera / post
  exposure: number; bloom: number; bloomThreshold: number;
  lift: THREE.Color; shadowTint: THREE.Color; highlightTint: THREE.Color; saturation: number; contrast: number;
  glow2: number; glowThreshold: number; glowTint: THREE.Color; vignette: number; vignetteTint: THREE.Color; grain: number;
  // world
  lamps: number; env: number; envGround: THREE.Color; windows: number;
  wetness: number; rain: number; lightning: number;
}

const C = (hex: number) => new THREE.Color(hex);
/** Linear RGB (grade parameters are not colours to be sRGB-decoded). */
const L = (r: number, g: number, b: number) => new THREE.Color(r, g, b);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();

export type PresetName = 'Sunny Shopping Day' | 'Misty Blue Hour' | 'Golden Autumn Sunset' | 'Midnight Storm';

/** Insertion order = switcher order; the first is the default. */
export const PRESETS: Record<PresetName, Atmosphere> = {
  'Sunny Shopping Day': {
    zenith: C(0x2f6fc4), horizon: C(0xc4dcec), glow: C(0xfff0d6), cloudDark: C(0xa6b6cc), cloudLit: C(0xffffff), cover: 0.36, stars: 0, sun: 1, moon: 0,
    keyColor: C(0xffe0b0), keyIntensity: 4.4, keyDir: V(0.6, 0.74, -0.32), shadowSoftness: 2.2,
    rimColor: C(0xfff0dc), rimIntensity: 0.35,
    hemiSky: C(0x9cbfeb), hemiGround: C(0x8a6448), hemiIntensity: 0.6,
    fogColor: C(0xc9cbc4), fogDensity: 0.0052, mistColor: C(0xe6dccb),
    shafts: 1.4, shaftColor: C(0xffdba6), motes: 1,
    exposure: 0.85, bloom: 0.3, bloomThreshold: 4.0,
    lift: L(0.03, 0.026, 0.022), shadowTint: L(0.95, 1.0, 1.05), highlightTint: L(1.06, 1.0, 0.9), saturation: 1.2, contrast: 1.05,
    glow2: 0.4, glowThreshold: 1.05, glowTint: L(1.0, 0.86, 0.66), vignette: 0.2, vignetteTint: L(0.55, 0.36, 0.2), grain: 0.022,
    lamps: 0.12, env: 0.45, envGround: C(0x8c7a64), windows: 0.15,
    wetness: 0.05, rain: 0, lightning: 0,
  },
  'Misty Blue Hour': {
    zenith: C(0x1a2a62), horizon: C(0x8a8ec4), glow: C(0xe0a08c), cloudDark: C(0x2a3060), cloudLit: C(0xb4b8e2), cover: 0.45, stars: 0.6, sun: 0, moon: 1,
    keyColor: C(0xaabeff), keyIntensity: 1.15, keyDir: V(-0.45, 0.75, 0.3), shadowSoftness: 4,
    rimColor: C(0xffb878), rimIntensity: 0.28,
    hemiSky: C(0x6a7cc4), hemiGround: C(0x4c3628), hemiIntensity: 0.9,
    fogColor: C(0x343c6a), fogDensity: 0.013, mistColor: C(0x4c5486),
    shafts: 0, shaftColor: C(0xc0ccff), motes: 0.12,
    exposure: 1.35, bloom: 0.6, bloomThreshold: 1.0,
    lift: L(0.02, 0.022, 0.042), shadowTint: L(0.94, 0.99, 1.08), highlightTint: L(1.08, 0.98, 0.86), saturation: 1.15, contrast: 1.03,
    glow2: 0.5, glowThreshold: 0.7, glowTint: L(1.0, 0.74, 0.5), vignette: 0.28, vignetteTint: L(0.45, 0.32, 0.3), grain: 0.03,
    lamps: 1, env: 0.75, envGround: C(0x3a3040), windows: 1,
    wetness: 0.45, rain: 0, lightning: 0,
  },
  'Golden Autumn Sunset': {
    zenith: C(0x3a5096), horizon: C(0xffb274), glow: C(0xff8a48), cloudDark: C(0x6e4a5e), cloudLit: C(0xffd2a2), cover: 0.42, stars: 0, sun: 1, moon: 0,
    keyColor: C(0xffa65e), keyIntensity: 2.8, keyDir: V(0.85, 0.22, -0.36), shadowSoftness: 3,
    rimColor: C(0x9fb4ff), rimIntensity: 0.4,
    hemiSky: C(0xb4bce4), hemiGround: C(0x6c4830), hemiIntensity: 0.95,
    fogColor: C(0xc48e6c), fogDensity: 0.0095, mistColor: C(0xd4a484),
    shafts: 0.85, shaftColor: C(0xffb070), motes: 0.75,
    exposure: 1.0, bloom: 0.45, bloomThreshold: 2.4,
    lift: L(0.028, 0.02, 0.022), shadowTint: L(0.92, 0.98, 1.08), highlightTint: L(1.08, 0.98, 0.86), saturation: 1.2, contrast: 1.05,
    glow2: 0.55, glowThreshold: 0.75, glowTint: L(1.0, 0.7, 0.45), vignette: 0.26, vignetteTint: L(0.55, 0.3, 0.2), grain: 0.028,
    lamps: 0.6, env: 0.9, envGround: C(0x6a4a3a), windows: 0.5,
    wetness: 0.15, rain: 0, lightning: 0,
  },
  'Midnight Storm': {
    zenith: C(0x0c1030), horizon: C(0x2e3060), glow: C(0x46306a), cloudDark: C(0x12142e), cloudLit: C(0x62649a), cover: 0.95, stars: 0, sun: 0, moon: 0.3,
    keyColor: C(0x8c9cff), keyIntensity: 0.6, keyDir: V(-0.3, 0.8, 0.5), shadowSoftness: 6,
    rimColor: C(0x9c94d8), rimIntensity: 0.25,
    hemiSky: C(0x3c4a80), hemiGround: C(0x2c1c1a), hemiIntensity: 0.75,
    fogColor: C(0x1c1e3c), fogDensity: 0.02, mistColor: C(0x2c2e56),
    shafts: 0, shaftColor: C(0xb0b8ff), motes: 0,
    exposure: 1.45, bloom: 0.7, bloomThreshold: 1.0,
    lift: L(0.02, 0.018, 0.045), shadowTint: L(0.92, 0.97, 1.12), highlightTint: L(1.08, 0.96, 0.86), saturation: 1.12, contrast: 1.04,
    glow2: 0.55, glowThreshold: 0.65, glowTint: L(1.0, 0.72, 0.5), vignette: 0.34, vignetteTint: L(0.3, 0.26, 0.4), grain: 0.04,
    lamps: 1, env: 0.6, envGround: C(0x1a1828), windows: 1,
    wetness: 1, rain: 1, lightning: 1,
  },
};

export const DEFAULT_PRESET: PresetName = 'Sunny Shopping Day';

function cloneAtmo(a: Atmosphere): Atmosphere {
  const o = {} as Record<string, unknown>;
  for (const [k, v] of Object.entries(a)) o[k] = typeof v === 'number' ? v : (v as THREE.Color | THREE.Vector3).clone();
  return o as unknown as Atmosphere;
}

function lerpAtmo(out: Atmosphere, a: Atmosphere, b: Atmosphere, t: number): void {
  for (const k of Object.keys(a) as (keyof Atmosphere)[]) {
    const va = a[k], vb = b[k];
    if (typeof va === 'number') (out[k] as number) = va + ((vb as number) - va) * t;
    else if ((va as THREE.Color).isColor) (out[k] as THREE.Color).copy(va as THREE.Color).lerp(vb as THREE.Color, t);
    else (out[k] as THREE.Vector3).copy(va as THREE.Vector3).lerp(vb as THREE.Vector3, t).normalize();
  }
}

// ---------------------------------------------------------------------------
// Rig
// ---------------------------------------------------------------------------

export interface LightingRigOptions {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  post: PostFX;
  sky: Sky;
  rain: Rain;
  /** Streetlamp brightness multiplier hook. */
  setLamps?: (level: number) => void;
  /** Street wetness hook (0..1). */
  setWetness?: (w: number) => void;
  /** What lightning should light up (Gringotts). */
  lightningTarget: THREE.Vector3;
  /** Mist card colours to tint with the preset. */
  mistColors?: THREE.Color[];
  poolSize?: number;
}

export interface LightingRig {
  pool: LightPool;
  current: Atmosphere;
  preset: PresetName;
  setPreset(name: PresetName, seconds?: number): void;
  update(dt: number, elapsed: number, camera: THREE.PerspectiveCamera): void;
  installGui(gui: GUI): void;
  /** Trigger a lightning burst at scene time `t` (also handy for screenshots). */
  strike(t: number): void;
  /** Called when a lightning burst starts (thunder). */
  onStrike?: () => void;
}

/** Half-extent of the key light's shadow frustum (m) and how far ahead of the eye it is centred. */
const SH = 30, SH_AHEAD = 13;

export function createLightingRig(o: LightingRigOptions): LightingRig {
  const { scene, renderer, post, sky, rain } = o;
  let sun: THREE.DirectionalLight | undefined, hemi: THREE.HemisphereLight | undefined;
  scene.traverse((x) => {
    if ((x as THREE.DirectionalLight).isDirectionalLight && !sun) sun = x as THREE.DirectionalLight;
    if ((x as THREE.HemisphereLight).isHemisphereLight && !hemi) hemi = x as THREE.HemisphereLight;
  });
  if (!sun || !hemi) throw new Error('createLightingRig: scene needs a DirectionalLight and a HemisphereLight');
  const key = sun, bounce = hemi;
  scene.add(key.target);
  key.castShadow = true;
  key.shadow.mapSize.set(QUALITY.shadowMap, QUALITY.shadowMap);
  Object.assign(key.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 1, far: 170 });
  key.shadow.camera.updateProjectionMatrix();
  const texel = (2 * SH) / key.shadow.mapSize.x;
  // Bias in depth units of a 169 m range (≈ 2 cm) + a normal offset of ~1 texel: no acne on the setts or
  // render-plaster, and small enough that stoops and sills stay grounded (no peter-panning).
  key.shadow.bias = -0.00012;
  key.shadow.normalBias = texel * 0.9;

  // Shadowless rim / counter light.
  const rim = new THREE.DirectionalLight(0xffffff, 0);
  rim.name = 'rim';
  scene.add(rim, rim.target);

  const lightning = new THREE.DirectionalLight(0xb8c8ff, 0);
  lightning.name = 'lightning';
  lightning.position.copy(o.lightningTarget).add(new THREE.Vector3(0, 40, 0));
  lightning.target.position.copy(o.lightningTarget);
  scene.add(lightning, lightning.target);

  const motes = createSunMotes();
  scene.add(motes.object);

  const pool = new LightPool(scene, o.poolSize ?? QUALITY.lightPool);
  const fog = scene.fog as THREE.FogExp2;

  // One procedural reflection map per preset (cheap: a dome + discs through PMREM, once at start-up).
  const envMaps = new Map<PresetName, THREE.Texture>();
  for (const [name, p] of Object.entries(PRESETS) as [PresetName, Atmosphere][]) {
    envMaps.set(name, createSkyEnvironment(renderer, {
      zenith: p.zenith, horizon: p.horizon.clone().lerp(p.fogColor, 0.4), ground: p.envGround,
      // the sun itself is the (shadowed) key light: keep its disc dim here, or unshadowed IBL floods the shade
      lightDir: p.keyDir, lightColor: p.keyColor, lightPower: p.sun > 0.5 ? 2.5 : 3 * p.moon + 0.5, windows: p.windows,
    }));
  }

  let from = cloneAtmo(PRESETS[DEFAULT_PRESET]);
  let to = cloneAtmo(PRESETS[DEFAULT_PRESET]);
  let fromName: PresetName = DEFAULT_PRESET;
  const current = cloneAtmo(to);
  let blend = 1, blendDur = 1;
  const overrides = { fogDensity: current.fogDensity, bloom: current.bloom };
  let nextStrike = 4, strikeT = -10;

  const fwd = new THREE.Vector3(), focus = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(), lf = new THREE.Vector3();
  const sunPt = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const vp = new THREE.Vector2();

  const rig: LightingRig = {
    pool, current, preset: DEFAULT_PRESET,
    setPreset(name, seconds = 2.5) {
      from = cloneAtmo(current);
      fromName = blend < 0.5 ? fromName : rig.preset;
      to = cloneAtmo(PRESETS[name]);
      blend = 0;
      blendDur = Math.max(1e-4, seconds); // 0 s → applied on the next update
      rig.preset = name;
      overrides.fogDensity = to.fogDensity;
      overrides.bloom = to.bloom;
    },
    update(dt, t, camera) {
      if (blend < 1) {
        blend = Math.min(1, blend + dt / blendDur);
        const e = blend * blend * (3 - 2 * blend);
        lerpAtmo(current, from, to, e);
        overrides.fogDensity = current.fogDensity; // keep GUI overrides following the transition
        overrides.bloom = current.bloom;
      }
      const A = current;
      // The explorer has just moved the camera: refresh its matrices so the sun projection and the
      // pool's frustum test use this frame's view, not last frame's (a one-frame lag made shafts swim).
      camera.updateMatrixWorld();
      // ---- Sky
      sky.state.zenith.copy(A.zenith); sky.state.horizon.copy(A.horizon); sky.state.glow.copy(A.glow);
      sky.state.cloudDark.copy(A.cloudDark); sky.state.cloudLit.copy(A.cloudLit);
      sky.state.cover = A.cover; sky.state.stars = A.stars; sky.state.sun = A.sun; sky.state.moon = A.moon;
      sky.state.sunDir.copy(A.keyDir); sky.state.moonDir.copy(A.keyDir);
      sky.state.sunColor.copy(A.keyColor).multiplyScalar(0.6);
      sky.follow(camera);

      // ---- Key light: shadow frustum centred ahead of the eye, texel-snapped in light space.
      camera.getWorldDirection(fwd);
      const flat = fwd.clone().setY(0);
      if (flat.lengthSq() < 1e-6) flat.set(0, 0, -1);
      focus.copy(camera.position).addScaledVector(flat.normalize(), SH_AHEAD);
      focus.y = Math.max(0, camera.position.y - 1.7);
      lf.copy(A.keyDir).negate();
      right.crossVectors(Y, lf);
      if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
      right.normalize();
      up.crossVectors(lf, right).normalize();
      const a = focus.dot(right), b = focus.dot(up);
      focus.addScaledVector(right, Math.round(a / texel) * texel - a).addScaledVector(up, Math.round(b / texel) * texel - b);
      key.target.position.copy(focus);
      key.position.copy(focus).addScaledVector(A.keyDir, 80);
      key.target.updateMatrixWorld();
      key.color.copy(A.keyColor);
      key.intensity = A.keyIntensity;
      key.shadow.radius = A.shadowSoftness * (QUALITY.shadowMap / 2048);

      // ---- Rim: a shadowless, high back light from beyond what you're looking at, shining toward the camera,
      // so it catches eaves, sign edges and posts from behind — it follows the view.
      rim.position.copy(flat).multiplyScalar(24).add(focus).add(up.set(0, 34, 0)); // high: its glare on wet setts stays out of frame
      rim.target.position.copy(focus);
      rim.target.updateMatrixWorld();
      rim.color.copy(A.rimColor);
      rim.intensity = A.rimIntensity;

      bounce.color.copy(A.hemiSky); bounce.groundColor.copy(A.hemiGround); bounce.intensity = A.hemiIntensity;

      // ---- Air, exposure, bloom, grade
      fog.color.copy(A.fogColor);
      fog.density = overrides.fogDensity;
      if ((scene.background as THREE.Color | null)?.isColor) (scene.background as THREE.Color).copy(A.fogColor);
      renderer.toneMappingExposure = A.exposure;
      post.exposure = A.exposure;
      post.bloom.strength = overrides.bloom;
      post.bloom.threshold = A.bloomThreshold;
      const g = post.grade;
      g.lift.copy(A.lift); g.shadowTint.copy(A.shadowTint); g.highlightTint.copy(A.highlightTint);
      g.saturation = A.saturation; g.contrast = A.contrast;
      g.glow = A.glow2; g.glowThreshold = A.glowThreshold; g.glowTint.copy(A.glowTint);
      g.vignette = A.vignette; g.vignetteTint.copy(A.vignetteTint); g.grain = A.grain;

      // ---- Reflections: swap the environment mid-transition under an intensity dip (no pop).
      const envName = blend < 0.5 ? fromName : rig.preset;
      const envTex = envMaps.get(envName)!;
      if (scene.environment !== envTex) scene.environment = envTex;
      scene.environmentIntensity = A.env * (1 - 0.6 * Math.sin(Math.PI * blend));
      if (blend >= 1) fromName = rig.preset;

      // ---- God rays: project the sun into the frame; fade as it leaves the view.
      const facing = fwd.dot(A.keyDir);
      let shafts = A.shafts * A.sun * THREE.MathUtils.smoothstep(facing, -0.05, 0.45);
      if (shafts > 0.005) {
        sunPt.copy(camera.position).addScaledVector(A.keyDir, 300).project(camera);
        post.shafts.sun.set(sunPt.x * 0.5 + 0.5, sunPt.y * 0.5 + 0.5);
        const off = Math.max(Math.abs(sunPt.x), Math.abs(sunPt.y));
        shafts *= 1 - THREE.MathUtils.smoothstep(off, 1.6, 3.2);
      }
      post.shafts.strength = shafts;
      post.shafts.color.copy(A.shaftColor);

      // ---- Sunbeam motes
      motes.setAmount(A.motes);
      motes.setSun(A.keyDir, A.shaftColor);
      motes.follow(camera, renderer.getDrawingBufferSize(vp).y * 0.5 / Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)));
      motes.update(dt, t);

      for (const c of o.mistColors ?? []) c.copy(A.mistColor);
      o.setLamps?.(A.lamps);
      o.setWetness?.(A.wetness);
      setPuddleWetness(A.wetness);
      rain.setAmount(A.rain);
      rain.follow(camera);

      // ---- Lightning: bursts of 2–3 pulses every 5–12 s, washing Gringotts.
      let flash = 0;
      if (A.lightning > 0.01) {
        if (t > nextStrike) { strikeT = t; nextStrike = t + 5 + Math.random() * 7; rig.onStrike?.(); }
        const s = t - strikeT;
        if (s >= 0 && s < 0.9) flash = Math.exp(-s * 18) + 0.7 * Math.exp(-Math.max(0, s - 0.18) * 22) * (s > 0.18 ? 1 : 0) + 0.5 * Math.exp(-Math.max(0, s - 0.45) * 14) * (s > 0.45 ? 1 : 0);
        flash *= A.lightning;
      }
      lightning.intensity = 5 * flash;
      sky.state.flash = flash * 0.7;
      pool.update(camera, dt);
    },
    strike(t) { strikeT = t; nextStrike = t + 5 + Math.random() * 7; rig.onStrike?.(); },
    installGui(gui) {
      const f = gui.addFolder('Atmosphere');
      const ui = { get preset() { return rig.preset; }, set preset(v: PresetName) { rig.setPreset(v); } };
      f.add(ui, 'preset', Object.keys(PRESETS)).name('preset').listen();
      f.add(overrides, 'fogDensity', 0, 0.06, 0.0005).name('fog density').listen();
      f.add(overrides, 'bloom', 0, 2, 0.01).name('bloom intensity').listen();
      f.open();
    },
  };
  rig.setPreset(DEFAULT_PRESET, 0);
  const cam0 = new THREE.PerspectiveCamera();
  cam0.updateMatrixWorld();
  rig.update(0, 0, cam0);
  return rig;
}
