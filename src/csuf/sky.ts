import * as THREE from 'three';
import { SHARED } from './shading';

export type TimeOfDay = 'day' | 'golden' | 'night';

interface Preset {
  sunDir: THREE.Vector3;
  sunColor: number; sunIntensity: number;
  hemiSky: number; hemiGround: number; hemiIntensity: number;
  zenith: number; horizon: number; fog: number; fogNear: number; fogFar: number;
  exposure: number; lampGlow: number; windowGlow: number; cloud: number;
}

const dir = (az: number, el: number) => new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).normalize();

/** Southern California: clear, hazy-blue days; warm smoggy sunsets; sodium-orange nights. */
export const PRESETS: Record<TimeOfDay, Preset> = {
  day: {
    sunDir: dir(-0.5, 1.05), sunColor: 0xfff4e0, sunIntensity: 3.0,
    hemiSky: 0xbfd8ff, hemiGround: 0x8a7f66, hemiIntensity: 1.1,
    zenith: 0x4f86c6, horizon: 0xcfe0ec, fog: 0xc9d9e6, fogNear: 250, fogFar: 2600,
    exposure: 0.95, lampGlow: 0.2, windowGlow: 0, cloud: 0xf4f6f8,
  },
  golden: {
    sunDir: dir(-1.35, 0.14), sunColor: 0xffb46a, sunIntensity: 2.6,
    hemiSky: 0x9fb2d6, hemiGround: 0x7a5a40, hemiIntensity: 0.75,
    zenith: 0x3d5f9a, horizon: 0xf5b27a, fog: 0xe8b88e, fogNear: 200, fogFar: 2200,
    exposure: 1.05, lampGlow: 1.2, windowGlow: 0.25, cloud: 0xf2b88c,
  },
  night: {
    sunDir: dir(0.8, 0.9), sunColor: 0x9fb4ff, sunIntensity: 0.35,
    hemiSky: 0x23304d, hemiGround: 0x1a140e, hemiIntensity: 0.45,
    zenith: 0x050912, horizon: 0x2a2430, fog: 0x1b1a22, fogNear: 120, fogFar: 1600,
    exposure: 1.25, lampGlow: 9, windowGlow: 1.6, cloud: 0x1a1d28,
  },
};

export function createSky(): { mesh: THREE.Mesh; set(p: Preset): void } {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() },
      uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() }, uNight: { value: 0 }, uTime: SHARED.uTime, uCloud: { value: new THREE.Color() },
    },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform vec3 uZenith, uHorizon, uSun, uSunColor, uCloud; uniform float uNight, uTime;
      varying vec3 vDir;
      float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); float a = hash(vec3(i,0.0)), b = hash(vec3(i+vec2(1,0),0.0)), c = hash(vec3(i+vec2(0,1),0.0)), d = hash(vec3(i+vec2(1,1),0.0)); return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
      float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.07 + 3.1; a *= 0.5; } return s; }
      void main(){
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 c = mix(uHorizon, uZenith, pow(h, 0.55));
        if (d.y < 0.0) c = mix(uHorizon, uHorizon * 0.6, min(-d.y * 4.0, 1.0));
        float s = max(dot(d, normalize(uSun)), 0.0);
        c += uSunColor * (pow(s, 900.0) * 30.0 + pow(s, 12.0) * 0.25) * (1.0 - uNight);
        // stars at night
        // fair-weather cumulus on a flat cloud deck, drifting with the sea breeze
        if (d.y > 0.0) {
          vec2 cp = d.xz / (d.y + 0.12) * 1.3 + vec2(uTime * 0.004, uTime * 0.0015);
          float n = fbm(cp);
          float cov = smoothstep(0.52, 0.78, n) * smoothstep(0.0, 0.18, d.y);
          float lit = 0.7 + 0.5 * max(dot(normalize(uSun), vec3(0.0, 1.0, 0.0)), 0.0) + 0.6 * pow(s, 6.0);
          vec3 cc = uCloud * mix(0.72, 1.0, smoothstep(0.55, 0.85, fbm(cp + 0.35))) * lit;
          c = mix(c, cc, cov * 0.9);
        }
        if (uNight > 0.5 && d.y > 0.05) { float st = step(0.998, hash(floor(d * 700.0))); c += st * 0.55 * uNight; }
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(4000, 48, 24), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  return {
    mesh,
    set(p) {
      mat.uniforms.uZenith.value.set(p.zenith);
      mat.uniforms.uHorizon.value.set(p.horizon);
      mat.uniforms.uSun.value.copy(p.sunDir);
      mat.uniforms.uSunColor.value.set(p.sunColor);
      mat.uniforms.uNight.value = p === PRESETS.night ? 1 : 0;
      mat.uniforms.uCloud.value.set(p.cloud);
    },
  };
}

/** PMREM environment from the current sky, so glass and cars reflect the right time of day. */
export function skyEnvironment(renderer: THREE.WebGLRenderer, p: Preset): THREE.Texture {
  const scene = new THREE.Scene();
  const sky = createSky();
  sky.set(p);
  sky.mesh.scale.setScalar(0.01);
  scene.add(sky.mesh);
  // a ring of pale "buildings" on the horizon so reflections aren't pure sky
  const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(p.horizon).multiplyScalar(0.55) });
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2, h = 2 + (i * 7919 % 5);
    const m = new THREE.Mesh(new THREE.BoxGeometry(8, h, 2), ringMat);
    m.position.set(Math.cos(a) * 30, h / 2 - 1, Math.sin(a) * 30);
    m.lookAt(0, h / 2 - 1, 0);
    scene.add(m);
  }
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(scene, 0.03).texture;
  pm.dispose();
  return tex;
}
