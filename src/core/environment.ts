/**
 * Procedural environment maps (PMREM) for reflections on wet cobbles, glass,
 * brass and polished marble. Built from a tiny in-memory scene — a gradient
 * sky dome, a sun or moon disc, and warm "shop window" glints round the
 * horizon — so there are no HDR files and the app stays fully offline.
 *
 * One map per atmosphere preset; the lighting rig swaps them mid cross-fade
 * while it ramps `scene.environmentIntensity`, so the change never pops.
 */
import * as THREE from 'three';

export interface EnvSpec {
  zenith: THREE.Color;
  horizon: THREE.Color;
  /** Colour reflected from below the horizon (street / facades). */
  ground: THREE.Color;
  /** Direction toward the sun or moon. */
  lightDir: THREE.Vector3;
  lightColor: THREE.Color;
  /** HDR brightness of the sun/moon disc. */
  lightPower: number;
  /** 0..1 how many warm window glints ring the horizon (night ≈ 1, noon ≈ 0.2). */
  windows: number;
}

const DOME_VS = 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const DOME_FS = /* glsl */ `
  uniform vec3 uZenith, uHorizon, uGround, uLightDir, uLightCol;
  uniform float uPower;
  varying vec3 vDir;
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 c = h > 0.0 ? mix(uHorizon, uZenith, pow(h, 0.5)) : mix(uHorizon * 0.8, uGround, smoothstep(0.0, 0.25, -h));
    float l = max(dot(d, normalize(uLightDir)), 0.0);
    c += uLightCol * (pow(l, 6.0) * 0.35 + pow(l, 64.0) * 1.5) * uPower * 0.08; // broad halo (blurred reflections)
    gl_FragColor = vec4(c, 1.0);
  }`;

export function createSkyEnvironment(renderer: THREE.WebGLRenderer, spec: EnvSpec): THREE.Texture {
  const env = new THREE.Scene();
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(x: T) => { disposables.push(x); return x; };

  const domeGeo = track(new THREE.SphereGeometry(50, 48, 24));
  const domeMat = track(new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: {
      uZenith: { value: spec.zenith }, uHorizon: { value: spec.horizon }, uGround: { value: spec.ground },
      uLightDir: { value: spec.lightDir }, uLightCol: { value: spec.lightColor }, uPower: { value: spec.lightPower },
    },
    vertexShader: DOME_VS, fragmentShader: DOME_FS,
  }));
  env.add(new THREE.Mesh(domeGeo, domeMat));

  // Sun / moon disc: what makes a sharp highlight glint on wet setts and brass.
  const disc = new THREE.Mesh(
    track(new THREE.CircleGeometry(2.6, 24)),
    track(new THREE.MeshBasicMaterial({ color: spec.lightColor.clone().multiplyScalar(spec.lightPower) })),
  );
  disc.position.copy(spec.lightDir).normalize().multiplyScalar(40);
  disc.lookAt(0, 0, 0);
  env.add(disc);

  // Warm shop windows and lanterns ringing the horizon, a few cool ones (deterministic placement).
  if (spec.windows > 0.01) {
    const warm = track(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.62, 0.28).multiplyScalar(5 * spec.windows) }));
    const cool = track(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.7, 1.0).multiplyScalar(1.4 * spec.windows) }));
    const plane = track(new THREE.PlaneGeometry(1, 1));
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + 0.3 * Math.sin(i * 7.1);
      const y = 1.5 + 6 * ((i * 0.618) % 1);
      const blob = new THREE.Mesh(plane, i % 5 === 0 ? cool : warm);
      blob.scale.set(1.2 + (i % 3) * 0.6, 1.6, 1);
      blob.position.set(Math.cos(a) * 30, y, Math.sin(a) * 30);
      blob.lookAt(0, y, 0);
      env.add(blob);
    }
  }

  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, 0.015).texture;
  pmrem.dispose();
  for (const d of disposables) d.dispose();
  return tex;
}

/** Back-compat: the default night map (blue-hour sky with warm windows). */
export function createNightEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  return createSkyEnvironment(renderer, {
    zenith: new THREE.Color(0.012, 0.018, 0.045), horizon: new THREE.Color(0.11, 0.075, 0.05), ground: new THREE.Color(0.02, 0.016, 0.014),
    lightDir: new THREE.Vector3(-0.45, 0.75, 0.3).normalize(), lightColor: new THREE.Color(0.8, 0.86, 1), lightPower: 4, windows: 1,
  });
}
