import * as THREE from 'three';

export interface SceneBundle {
  scene: THREE.Scene;
  sun: THREE.DirectionalLight;
}

/** Height-fog shape: ground-hugging layer (e-folding height 1 / FALLOFF m) over a thin aerial-perspective floor. */
const FOG_FALLOFF = 0.12;
const FOG_FLOOR = 0.3;

let fogInstalled = false;

/**
 * Replace three's distance fog chunks with exponential *height* fog:
 * the optical depth along the eye ray is integrated analytically through a
 * density that falls off with world height, so the street floor sinks into
 * haze while rooftops and the sky stay clear — strong depth without washing
 * out the facades. `FogExp2.density` keeps its meaning as the ground density.
 * Radial distance (not view depth) is used, so the fog doesn't swim when you
 * turn your head.
 */
export function installHeightFog(): void {
  if (fogInstalled) return;
  fogInstalled = true;
  const C = THREE.ShaderChunk as unknown as Record<string, string>;
  C.fog_pars_vertex = /* glsl */ `
#ifdef USE_FOG
  varying vec3 vFogWorld;
#endif`;
  C.fog_vertex = /* glsl */ `
#ifdef USE_FOG
  vFogWorld = transpose(mat3(viewMatrix)) * (mvPosition.xyz - viewMatrix[3].xyz);
#endif`;
  C.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
  uniform vec3 fogColor;
  varying vec3 vFogWorld;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear;
    uniform float fogFar;
  #endif
#endif`;
  C.fog_fragment = /* glsl */ `
#ifdef USE_FOG
  vec3 fogRay = vFogWorld - cameraPosition;
  float fogDist = length(fogRay);
  #ifdef FOG_EXP2
    const float fogK = ${FOG_FALLOFF.toFixed(3)};
    float fogH0 = max(cameraPosition.y, -4.0);
    float fogDy = fogRay.y;
    float fogE0 = exp(-fogK * fogH0);
    // mean density along the ray (analytic integral of exp(-k·y))
    float fogMean = abs(fogDy) > 0.05 ? (fogE0 - exp(-fogK * max(fogH0 + fogDy, -4.0))) / (fogK * fogDy) : fogE0;
    float fogFactor = 1.0 - exp(-fogDensity * fogDist * (${FOG_FLOOR.toFixed(2)} + fogMean));
  #else
    float fogFactor = smoothstep(fogNear, fogFar, fogDist);
  #endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, clamp(fogFactor, 0.0, 1.0));
#endif`;
}

/** Scene with height fog, hemisphere fill and one shadow-casting key light (tuned by core/lighting). */
export function createScene(): SceneBundle {
  installHeightFog();
  const scene = new THREE.Scene();
  const base = new THREE.Color(0x8fa6c4);
  scene.background = base;
  scene.fog = new THREE.FogExp2(base, 0.012);

  scene.add(new THREE.HemisphereLight(0xbcd4f0, 0x6a5440, 0.8));

  const sun = new THREE.DirectionalLight(0xffe2b8, 2.5);
  sun.position.set(-12, 20, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  // Bias tuned for a ~160 m deep ortho shadow camera: small constant bias + normal offset
  // (no acne on the setts, no peter-panning under the stoops).
  sun.shadow.bias = -0.00012;
  sun.shadow.normalBias = 0.028;
  sun.shadow.radius = 3; // soft PCF penumbra width
  const s = sun.shadow.camera;
  s.left = -30; s.right = 30; s.top = 30; s.bottom = -30; s.near = 1; s.far = 80;
  scene.add(sun);

  return { scene, sun };
}

/** Temporary ground + grid for orientation until the street is built. */
export function createPlaceholderGround(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'placeholder-ground';

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.95, metalness: 0 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  const grid = new THREE.GridHelper(40, 40, 0x8a9cc4, 0x3c4458);
  grid.position.y = 0.001;
  group.add(grid);

  return group;
}
