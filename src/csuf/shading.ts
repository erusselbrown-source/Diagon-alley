import * as THREE from 'three';

/**
 * Shader patches layered onto MeshStandardMaterial via onBeforeCompile.
 * All work in world space, so tiling textures never show their repeat and
 * per-window variation needs no extra geometry or textures.
 *
 *  - macro:   low-frequency colour variation (lawns, asphalt, paving)
 *  - grime:   rising damp near the ground + vertical rain streaks (walls)
 *  - windows: per-pane tint, blinds at varied heights, random lit offices at night
 *  - wind:    foliage sway, phase-shifted per instance
 */
export const SHARED = {
  uTime: { value: 0 },
  /** 0 = day … 1 = full night (drives lit windows). */
  uNight: { value: 0 },
};

export interface PatchOptions {
  macro?: { scale: number; amount: number; dry?: number; dryColor?: THREE.ColorRepresentation };
  grime?: number;
  windows?: boolean;
  wind?: number;
  /** Two-sided foliage cards keep their authored (outward) normal on both faces. */
  foliage?: boolean;
}

const COMMON = /* glsl */ `
varying vec3 vCsWP;
varying vec3 vCsInst;
uniform float uCsTime;
uniform float uCsNight;
float csHash(vec3 p) { p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float csNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = csHash(vec3(i, 0.0)), b = csHash(vec3(i + vec2(1, 0), 0.0)), c = csHash(vec3(i + vec2(0, 1), 0.0)), d = csHash(vec3(i + vec2(1, 1), 0.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float csFbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * csNoise(p); p *= 2.03; a *= 0.5; } return s / 0.9375; }
`;

export function patch(material: THREE.MeshStandardMaterial, o: PatchOptions): THREE.MeshStandardMaterial {
  const key = JSON.stringify(o);
  const dry = new THREE.Color(o.macro?.dryColor ?? 0xb8a878);
  material.customProgramCacheKey = () => `cs:${key}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCsTime = SHARED.uTime;
    shader.uniforms.uCsNight = SHARED.uNight;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${COMMON}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${o.wind ? `{
          vec3 ip = vec3(0.0);
          #ifdef USE_INSTANCING
            ip = instanceMatrix[3].xyz;
          #endif
          float h = max(position.y + 0.6, 0.0);
          float ph = uCsTime * 1.7 + ip.x * 0.21 + ip.z * 0.17;
          float gust = 0.6 + 0.4 * sin(uCsTime * 0.37 + ip.x * 0.01);
          transformed.x += sin(ph) * ${o.wind.toFixed(3)} * h * gust;
          transformed.z += cos(ph * 0.83) * ${(o.wind * 0.7).toFixed(3)} * h * gust;
        }` : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
          vec4 wp = vec4(transformed, 1.0);
          vCsInst = vec3(0.0);
          #ifdef USE_INSTANCING
            wp = instanceMatrix * wp;
            vCsInst = instanceMatrix[3].xyz;
          #endif
          vCsWP = (modelMatrix * wp).xyz;
        }`);

    let frag = shader.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}`);
    let afterMap = 'float csBlind = 0.0; float csLit = 0.0; vec3 csLitCol = vec3(0.0);\n';
    if (o.macro) {
      const m = o.macro;
      afterMap += `{
        float n = csFbm(vCsWP.xz * ${m.scale.toFixed(4)});
        diffuseColor.rgb *= mix(${(1 - m.amount).toFixed(3)}, ${(1 + m.amount).toFixed(3)}, n);
        ${m.dry ? `float d = smoothstep(0.52, 0.78, csFbm(vCsWP.xz * ${(m.scale * 0.6).toFixed(4)} + 17.3));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(${dry.r.toFixed(3)}, ${dry.g.toFixed(3)}, ${dry.b.toFixed(3)}) * 1.6, d * ${m.dry.toFixed(3)});` : ''}
      }\n`;
    }
    if (o.grime) {
      afterMap += `{
        float damp = 1.0 - smoothstep(0.0, 1.3, vCsWP.y);
        float streak = smoothstep(0.55, 0.95, csNoise(vec2((vCsWP.x + vCsWP.z) * 1.9, vCsWP.y * 0.07)));
        float blotch = csFbm(vec2(vCsWP.x + vCsWP.z, vCsWP.y) * 0.35);
        diffuseColor.rgb *= (1.0 - ${(0.2 * o.grime).toFixed(3)} * damp) * (1.0 - ${(0.12 * o.grime).toFixed(3)} * streak) * mix(0.92, 1.06, blotch);
      }\n`;
    }
    if (o.windows) {
      afterMap += `{
        vec3 cell = vec3(floor(vCsWP.x / 1.6), floor(vCsWP.y / 4.2), floor(vCsWP.z / 1.6));
        float h1 = csHash(cell), h2 = csHash(cell + 13.1), h3 = csHash(cell + 29.7);
        float f = fract(vCsWP.y / 4.2);
        float cover = h1 < 0.55 ? 0.0 : (h1 - 0.55) * 1.1;   // blinds drawn down from the head (~45% of panes)
        csBlind = step(1.0 - cover, f) * step(f, 0.97);
        diffuseColor.rgb *= mix(0.75, 1.25, h2);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.35, 0.32) * mix(0.75, 1.1, h3), csBlind * 0.85);
        // office lighting at night: about 40% of panes, warm or fluorescent
        csLit = step(0.6, csHash(cell + 41.3));
        csLitCol = mix(vec3(1.0, 0.72, 0.42), vec3(0.85, 0.92, 1.0), step(0.6, h3)) * mix(0.5, 1.4, h2);
      }\n`;
    }
    frag = frag.replace('#include <map_fragment>', `#include <map_fragment>\n${afterMap}`);
    if (o.windows) {
      frag = frag
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.6, csBlind * 0.85);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - 0.8 * csBlind;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += csLit * uCsNight * csLitCol * (1.0 - 0.6 * csBlind);');
    }
    if (o.foliage) frag = frag.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
    shader.fragmentShader = frag;
  };
  material.needsUpdate = true;
  return material;
}
