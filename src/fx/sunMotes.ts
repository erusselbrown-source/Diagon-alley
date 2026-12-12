/**
 * Dust motes and tiny sparkles drifting in the sunbeams. A few hundred soft
 * points in a box that wraps round the camera (GPU-animated, one draw call).
 * Each mote brightens with forward scattering when you look toward the sun
 * and drifts through slow world-space "beam" patches, so the air reads as
 * lit volume rather than uniform glitter. Driven by the lighting presets.
 */
import * as THREE from 'three';
import type { FxSystem } from './index';

export interface SunMotes extends FxSystem {
  /** 0..1 overall amount (presets). */
  setAmount(a: number): void;
  /** Direction toward the sun and its colour. */
  setSun(dir: THREE.Vector3, color: THREE.Color): void;
  follow(camera: THREE.Camera, viewportHeight: number): void;
}

export function createSunMotes(count = 700, box = new THREE.Vector3(22, 9, 22)): SunMotes {
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count * 4);
  let s = 7;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < count; i++) {
    seed.set([rnd(), rnd(), rnd(), rnd()], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  const u = {
    uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uBox: { value: box }, uAmount: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 0.85, 0.6) }, uViewH: { value: 800 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uTime, uViewH, uAmount; uniform vec3 uCam, uBox, uSunDir;
      varying float vA; varying float vSpark;
      void main() {
        vec3 p = aSeed.xyz * uBox;
        float t = uTime * (0.6 + aSeed.w * 0.8);
        // lazy drift: slow wind + per-mote wobble + gentle sinking
        p += vec3(0.18 * uTime + 0.35 * sin(t * 0.37 + aSeed.w * 40.0), -0.04 * uTime + 0.25 * sin(t * 0.23 + aSeed.x * 30.0), 0.07 * uTime + 0.35 * cos(t * 0.31 + aSeed.y * 50.0));
        vec3 C = uCam + vec3(0.0, uBox.y * 0.5 - 1.6, 0.0);   // box from knee height up past the eaves
        p = mod(p - C + uBox * 0.5, uBox) + C - uBox * 0.5;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        vec3 toP = normalize(p - uCam);
        float fwd = pow(max(dot(toP, uSunDir), 0.0), 3.0);              // forward scattering toward the sun
        float beam = smoothstep(0.35, 0.75, 0.5 + 0.5 * sin(p.x * 0.45 + p.z * 0.3 + 0.2 * uTime) * sin(p.z * 0.37 - p.y * 0.5));
        float dist = -mv.z;
        float fade = smoothstep(0.4, 1.2, dist) * (1.0 - smoothstep(7.0, 11.0, dist)); // not in your face, not beyond the box
        vSpark = step(0.93, aSeed.w) * (0.5 + 0.5 * sin(uTime * (3.0 + aSeed.x * 5.0) + aSeed.y * 60.0));
        vA = uAmount * fade * (0.18 + 0.82 * beam) * (0.25 + 1.6 * fwd);
        gl_PointSize = clamp((0.022 + 0.02 * aSeed.w + 0.02 * vSpark) * uViewH / max(dist, 0.1), 1.0, 9.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunCol; varying float vA; varying float vSpark;
      void main() {
        vec2 q = gl_PointCoord - 0.5;
        float r = length(q);
        float a = smoothstep(0.5, 0.0, r);
        a *= a;
        float star = vSpark * smoothstep(0.08, 0.0, min(abs(q.x), abs(q.y))) * smoothstep(0.5, 0.1, r);
        vec3 c = uSunCol * (a * 0.55 + star * 1.6) * vA;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  points.name = 'sun-motes';
  points.renderOrder = 7;
  points.visible = false;
  return {
    object: points,
    setAmount(a) { u.uAmount.value = a; points.visible = a > 0.01; },
    setSun(dir, color) { u.uSunDir.value.copy(dir); u.uSunCol.value.copy(color); },
    follow(camera, vh) { u.uCam.value.copy(camera.position); u.uViewH.value = vh; },
    update(_dt, t) { u.uTime.value = t; },
    dispose() { g.dispose(); mat.dispose(); },
  };
}
