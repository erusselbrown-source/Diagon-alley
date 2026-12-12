/**
 * Post chain (linear HDR until OutputPass, which tone-maps with ACES and
 * encodes sRGB — it stays last):
 *
 *   ScenePass   scene → 4× MSAA half-float target with a depth texture, then
 *               resolved through a NaN/Inf scrub and a firefly clamp
 *   Bloom       UnrealBloomPass, threshold ≈ 1 HDR (per preset) — only true
 *               emitters (mantles, windows, flames, sparks) bloom
 *   Glow        quarter/eighth-res soft-knee highlight glow ("halation"):
 *               dreamy storybook bloom on sunlit highlights and emitters
 *               without lowering the bloom threshold globally
 *   Shafts      half-res screen-space light scattering: sky pixels (depth
 *               = far) near the sun radially blurred → god rays between the
 *               leaning rooftops
 *   Film        composite glow + shafts, storybook grade (lifted warm/teal
 *               split tone, saturation, gentle contrast), warm vignette,
 *               fine grain/dither, faint chromatic aberration
 *   OutputPass  ACES + sRGB
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { IS_TOUCH } from './device';

/** Colour grade + film look, driven by the atmosphere presets. */
export interface GradeSettings {
  /** Shadow lift in display units (~0.01–0.05), tinted. */
  lift: THREE.Color;
  shadowTint: THREE.Color;
  highlightTint: THREE.Color;
  saturation: number;
  contrast: number;
  /** Highlight glow strength and the display brightness where it starts. */
  glow: number;
  glowThreshold: number;
  glowTint: THREE.Color;
  vignette: number;
  vignetteTint: THREE.Color;
  grain: number;
}

export interface PostFX {
  composer: EffectComposer;
  bloom: UnrealBloomPass;
  /** Grade / glow / shafts composite + vignette / grain micro-pass. */
  film: ShaderPass;
  /** God-ray settings: sun position in NDC, strength (0 disables the pass), colour. */
  shafts: { sun: THREE.Vector2; strength: number; color: THREE.Color };
  grade: GradeSettings;
  /** Tone-mapping exposure the grade is relative to (kept in sync by the lighting rig). */
  exposure: number;
  setSize(width: number, height: number): void;
  update(elapsed: number): void;
}

const QUAD_VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const LUM = 'float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }';

// ---------------------------------------------------------------------------
// Scene pass: MSAA + depth, resolved through a NaN scrub / firefly clamp
// ---------------------------------------------------------------------------

class ScenePass extends Pass {
  readonly target: THREE.WebGLRenderTarget;
  private readonly quad: FullScreenQuad;
  private readonly mat: THREE.ShaderMaterial;

  constructor(private readonly scene: THREE.Scene, private readonly camera: THREE.Camera, w: number, h: number, samples: number) {
    super();
    this.target = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      samples, // the composer's targets have no MSAA of their own: without this, edges and setts shimmer
      depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType),
    });
    this.target.texture.name = 'ScenePass.color';
    this.mat = new THREE.ShaderMaterial({
      name: 'ScrubNaN',
      uniforms: { tDiffuse: { value: this.target.texture } },
      vertexShader: QUAD_VS,
      // One non-finite pixel (a degenerate normal, 0/0 somewhere) would be smeared by the bloom blur into
      // a black frame; scrub it. Also clamp extreme specular fireflies (sun glints on wet setts) so the
      // blur passes don't turn single pixels into flickering blobs. Hue is preserved by scaling.
      fragmentShader: /* glsl */ `uniform sampler2D tDiffuse; varying vec2 vUv; ${LUM}
        void main() {
          vec4 c = texture2D(tDiffuse, vUv);
          bvec4 bad = bvec4(isnan(c.r) || isinf(c.r), isnan(c.g) || isinf(c.g), isnan(c.b) || isinf(c.b), isnan(c.a) || isinf(c.a));
          if (any(bad)) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
          c = max(c, vec4(0.0));
          float l = lum(c.rgb);
          c.rgb *= min(1.0, 16.0 / max(l, 1e-4));
          gl_FragColor = c;
        }`,
      depthTest: false, depthWrite: false,
    });
    this.quad = new FullScreenQuad(this.mat);
  }

  get depth(): THREE.DepthTexture { return this.target.depthTexture as THREE.DepthTexture; }

  setSize(w: number, h: number): void { this.target.setSize(w, h); }

  render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget): void {
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose(): void { this.target.dispose(); this.mat.dispose(); this.quad.dispose(); }
}

// ---------------------------------------------------------------------------
// Glow (halation) + god rays, rendered into side targets read by the film pass
// ---------------------------------------------------------------------------

const BRIGHT_FS = /* glsl */ `
  uniform sampler2D tDiffuse; uniform vec2 uTexel; uniform float uThreshold, uExposure;
  varying vec2 vUv; ${LUM}
  // 4-tap Karis-weighted downsample (suppresses single-pixel fireflies) with a soft knee
  vec3 tap(vec2 o) {
    vec3 c = texture2D(tDiffuse, vUv + o * uTexel).rgb * uExposure;
    float l = lum(c);
    float w = smoothstep(uThreshold, uThreshold * 2.2 + 0.2, l);
    return c * w / (1.0 + l);
  }
  void main() {
    vec3 s = tap(vec2(-1.0, -1.0)) + tap(vec2(1.0, -1.0)) + tap(vec2(-1.0, 1.0)) + tap(vec2(1.0, 1.0));
    gl_FragColor = vec4(s * 0.25, 1.0);
  }`;

const BLUR_FS = /* glsl */ `
  uniform sampler2D tDiffuse; uniform vec2 uDir; varying vec2 vUv;
  void main() {
    // 9-tap gaussian using linear filtering (5 fetches)
    vec3 c = texture2D(tDiffuse, vUv).rgb * 0.2270270270;
    c += texture2D(tDiffuse, vUv + uDir * 1.3846153846).rgb * 0.3162162162;
    c += texture2D(tDiffuse, vUv - uDir * 1.3846153846).rgb * 0.3162162162;
    c += texture2D(tDiffuse, vUv + uDir * 3.2307692308).rgb * 0.0702702703;
    c += texture2D(tDiffuse, vUv - uDir * 3.2307692308).rgb * 0.0702702703;
    gl_FragColor = vec4(c, 1.0);
  }`;

const SHAFT_MASK_FS = /* glsl */ `
  uniform sampler2D tDiffuse; uniform sampler2D tDepth; uniform vec2 uSun; uniform float uAspect, uExposure;
  varying vec2 vUv; ${LUM}
  void main() {
    float d = texture2D(tDepth, vUv).x;
    float sky = step(0.99999, d);
    vec3 c = texture2D(tDiffuse, vUv).rgb * uExposure;
    vec2 q = (vUv - uSun) * vec2(uAspect, 1.0);
    float near = exp(-dot(q, q) * 3.0);
    // only bright sky pixels near the sun scatter; clamp so the sun disc can't dominate
    float w = sky * near * smoothstep(0.25, 1.2, lum(c));
    gl_FragColor = vec4(min(c, vec3(3.0)) * w, 1.0);
  }`;

const SHAFT_BLUR_FS = /* glsl */ `
  uniform sampler2D tDiffuse; uniform vec2 uSun; uniform float uStep; uniform float uNoise;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  void main() {
    vec2 delta = (vUv - uSun) * uStep / 24.0;
    vec2 uv = vUv - delta * hash(gl_FragCoord.xy) * uNoise; // interleaved jitter → no stepping bands
    vec3 sum = vec3(0.0);
    float decay = 1.0, wsum = 0.0;
    for (int i = 0; i < 24; i++) {
      sum += texture2D(tDiffuse, uv).rgb * decay;
      wsum += decay;
      decay *= 0.955;
      uv -= delta;
    }
    gl_FragColor = vec4(sum / wsum, 1.0);
  }`;

class GlowShaftsPass extends Pass {
  readonly glowA: THREE.WebGLRenderTarget; readonly glowB: THREE.WebGLRenderTarget;
  readonly glowC: THREE.WebGLRenderTarget; readonly glowD: THREE.WebGLRenderTarget;
  readonly shaftA: THREE.WebGLRenderTarget; readonly shaftB: THREE.WebGLRenderTarget;
  private readonly quad = new FullScreenQuad();
  readonly bright: THREE.ShaderMaterial; readonly blur: THREE.ShaderMaterial;
  readonly mask: THREE.ShaderMaterial; readonly radial: THREE.ShaderMaterial;
  glowOn = true;
  shaftsOn = false;

  constructor(private readonly scenePass: ScenePass) {
    super();
    this.needsSwap = false;
    const rt = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    this.glowA = rt(); this.glowB = rt(); this.glowC = rt(); this.glowD = rt(); this.shaftA = rt(); this.shaftB = rt();
    this.bright = new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 0.8 }, uExposure: { value: 1 } }, vertexShader: QUAD_VS, fragmentShader: BRIGHT_FS, depthTest: false, depthWrite: false });
    this.blur = new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2() } }, vertexShader: QUAD_VS, fragmentShader: BLUR_FS, depthTest: false, depthWrite: false });
    this.mask = new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uAspect: { value: 1 }, uExposure: { value: 1 } }, vertexShader: QUAD_VS, fragmentShader: SHAFT_MASK_FS, depthTest: false, depthWrite: false });
    this.radial = new THREE.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uStep: { value: 0.5 }, uNoise: { value: 1 } }, vertexShader: QUAD_VS, fragmentShader: SHAFT_BLUR_FS, depthTest: false, depthWrite: false });
  }

  setSize(w: number, h: number): void {
    const q = (k: number) => [Math.max(1, Math.round(w / k)), Math.max(1, Math.round(h / k))] as const;
    this.glowA.setSize(...q(4)); this.glowB.setSize(...q(4));
    this.glowC.setSize(...q(8)); this.glowD.setSize(...q(8));
    this.shaftA.setSize(...q(2)); this.shaftB.setSize(...q(2));
    this.mask.uniforms.uAspect.value = w / Math.max(1, h);
  }

  private draw(renderer: THREE.WebGLRenderer, mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget): void {
    this.quad.material = mat;
    renderer.setRenderTarget(target);
    this.quad.render(renderer);
  }

  private gauss(renderer: THREE.WebGLRenderer, a: THREE.WebGLRenderTarget, b: THREE.WebGLRenderTarget, spread: number): void {
    const u = this.blur.uniforms;
    u.tDiffuse.value = a.texture; u.uDir.value.set(spread / a.width, 0); this.draw(renderer, this.blur, b);
    u.tDiffuse.value = b.texture; u.uDir.value.set(0, spread / a.height); this.draw(renderer, this.blur, a);
  }

  render(renderer: THREE.WebGLRenderer, _w: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget): void {
    if (this.glowOn) {
      const b = this.bright.uniforms;
      b.tDiffuse.value = readBuffer.texture;
      b.uTexel.value.set(1 / readBuffer.width, 1 / readBuffer.height);
      this.draw(renderer, this.bright, this.glowA);           // ¼ res bright pass
      this.gauss(renderer, this.glowA, this.glowB, 1.0);
      this.blur.uniforms.tDiffuse.value = this.glowA.texture;  // ⅛ res: wider halo
      this.blur.uniforms.uDir.value.set(0, 0);
      this.draw(renderer, this.blur, this.glowC);
      this.gauss(renderer, this.glowC, this.glowD, 1.6);
    }
    if (this.shaftsOn) {
      const m = this.mask.uniforms;
      m.tDiffuse.value = readBuffer.texture;
      m.tDepth.value = this.scenePass.depth;
      this.draw(renderer, this.mask, this.shaftA);
      const r = this.radial.uniforms;
      r.uSun.value.copy(m.uSun.value);
      r.tDiffuse.value = this.shaftA.texture; r.uStep.value = 0.55; this.draw(renderer, this.radial, this.shaftB);
      r.tDiffuse.value = this.shaftB.texture; r.uStep.value = 0.55 / 24 * 6; this.draw(renderer, this.radial, this.shaftA);
    }
  }

  dispose(): void {
    for (const t of [this.glowA, this.glowB, this.glowC, this.glowD, this.shaftA, this.shaftB]) t.dispose();
    for (const m of [this.bright, this.blur, this.mask, this.radial]) m.dispose();
    this.quad.dispose();
  }
}

// ---------------------------------------------------------------------------
// Film / grade composite
// ---------------------------------------------------------------------------

const FilmShader = {
  name: 'StorybookFilm',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    tGlow1: { value: null as THREE.Texture | null },
    tGlow2: { value: null as THREE.Texture | null },
    tShafts: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uExposure: { value: 1 },
    uGlow: { value: 0.35 },
    uGlowTint: { value: new THREE.Color(1, 0.85, 0.7) },
    uShafts: { value: 0 },
    uShaftColor: { value: new THREE.Color(1, 0.85, 0.6) },
    uLift: { value: new THREE.Color(0.02, 0.02, 0.03) },
    uShadowTint: { value: new THREE.Color(0.96, 1.0, 1.04) },
    uHighTint: { value: new THREE.Color(1.05, 1.0, 0.93) },
    uSat: { value: 1.1 },
    uContrast: { value: 1.04 },
    uVignette: { value: 0.3 },
    uVignetteTint: { value: new THREE.Color(0.5, 0.33, 0.22) },
    uGrain: { value: 0.03 },
    uAberration: { value: 0.35 },
  },
  vertexShader: QUAD_VS,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse, tGlow1, tGlow2, tShafts;
    uniform float uTime, uExposure, uGlow, uShafts, uSat, uContrast, uVignette, uGrain, uAberration;
    uniform vec3 uGlowTint, uShaftColor, uLift, uShadowTint, uHighTint, uVignetteTint;
    uniform vec2 uResolution;
    varying vec2 vUv;
    ${LUM}
    float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
    void main() {
      vec2 d = vUv - 0.5;
      float r2 = dot(d, d);
      // faint lateral chromatic aberration, only toward the corners (≤ ~0.6 px at 1080p)
      vec2 off = d * r2 * uAberration * 2.0 / uResolution * min(uResolution.x, uResolution.y) * 0.0025;
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      c.r = texture2D(tDiffuse, vUv + off).r;
      c.b = texture2D(tDiffuse, vUv - off).b;
      float inv = 1.0 / uExposure;
      // storybook halation: soft warm glow round highlights (computed in display units)
      vec3 glow = texture2D(tGlow1, vUv).rgb * 0.55 + texture2D(tGlow2, vUv).rgb * 0.75;
      c += glow * uGlowTint * uGlow * inv;
      // god rays
      c += texture2D(tShafts, vUv).rgb * uShaftColor * uShafts * inv;
      // --- grade (display-referred luminance) ---
      float L = lum(c) * uExposure;
      c += uLift * inv * (1.0 - smoothstep(0.0, 0.4, L));                 // lifted, tinted shadows (never crushed)
      c *= mix(uShadowTint, uHighTint, smoothstep(0.04, 0.9, L));         // teal shadows → warm highlights
      float l2 = lum(c);
      c = max(mix(vec3(l2), c, uSat), 0.0);                                // jewel-tone saturation
      vec3 e = max(c * uExposure / 0.18, vec3(1e-5));
      c = 0.18 * pow(e, vec3(uContrast)) * inv;                            // gentle contrast about mid-grey
      // warm oval vignette
      vec2 dv = d * vec2(uResolution.x / uResolution.y, 1.0) * 0.85;
      float v = smoothstep(0.98, 0.3, length(dv));
      c *= mix(mix(vec3(1.0), uVignetteTint * 1.6, 0.5) * (1.0 - uVignette), vec3(1.0), v);
      // fine film grain + dither (scaled to the local level so it's even after tone mapping)
      float lg = lum(c) * uExposure;
      float n = hash(gl_FragCoord.xy + fract(uTime * 7.31) * vec2(113.0, 71.0)) - 0.5;
      float n2 = hash(gl_FragCoord.yx * 1.37 + fract(uTime * 3.17) * 59.0) - 0.5;
      c += c * n * uGrain * (1.0 - 0.6 * smoothstep(0.0, 1.5, lg));
      c += (n + n2) * (1.5 / 255.0) * inv * (0.02 + lg);
      gl_FragColor = vec4(max(c, 0.0), 1.0);
    }`,
};

export function createPostProcessing(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
): PostFX {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, depthBuffer: false }));
  const samples = IS_TOUCH || renderer.getPixelRatio() >= 1.75 ? 2 : 4;
  const scenePass = new ScenePass(scene, camera, size.x, size.y, samples);
  composer.addPass(scenePass);

  const bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.45, 0.55, 1.1);
  composer.addPass(bloom);
  const glowShafts = new GlowShaftsPass(scenePass);
  composer.addPass(glowShafts);
  const film = new ShaderPass(FilmShader);
  film.uniforms.tGlow1.value = glowShafts.glowA.texture;
  film.uniforms.tGlow2.value = glowShafts.glowC.texture;
  film.uniforms.tShafts.value = glowShafts.shaftA.texture;
  composer.addPass(film);
  composer.addPass(new OutputPass());

  const fu = film.uniforms;
  const grade: GradeSettings = {
    lift: fu.uLift.value, shadowTint: fu.uShadowTint.value, highlightTint: fu.uHighTint.value,
    saturation: 1.1, contrast: 1.04, glow: 0.35, glowThreshold: 0.8, glowTint: fu.uGlowTint.value,
    vignette: 0.3, vignetteTint: fu.uVignetteTint.value, grain: 0.03,
  };
  const shafts = { sun: new THREE.Vector2(0.5, 0.5), strength: 0, color: fu.uShaftColor.value as THREE.Color };

  const setRes = () => {
    const b = renderer.getDrawingBufferSize(new THREE.Vector2());
    fu.uResolution.value.set(b.x, b.y);
  };
  setRes();

  const post: PostFX = {
    composer,
    bloom,
    film,
    shafts,
    grade,
    exposure: 1,
    setSize(width, height) {
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(width, height);
      setRes();
    },
    update(elapsed) {
      fu.uTime.value = elapsed;
      fu.uExposure.value = post.exposure;
      fu.uSat.value = grade.saturation;
      fu.uContrast.value = grade.contrast;
      fu.uGlow.value = grade.glow;
      fu.uVignette.value = grade.vignette;
      fu.uGrain.value = grade.grain;
      glowShafts.glowOn = grade.glow > 0.005;
      if (!glowShafts.glowOn) fu.uGlow.value = 0;
      glowShafts.bright.uniforms.uThreshold.value = grade.glowThreshold;
      glowShafts.bright.uniforms.uExposure.value = post.exposure;
      glowShafts.shaftsOn = shafts.strength > 0.005;
      fu.uShafts.value = glowShafts.shaftsOn ? shafts.strength : 0;
      glowShafts.mask.uniforms.uSun.value.copy(shafts.sun);
      glowShafts.mask.uniforms.uExposure.value = post.exposure;
    },
  };
  // composer.setSize drives every pass's setSize (scene target, bloom, glow/shaft targets)
  composer.setSize(size.x / renderer.getPixelRatio(), size.y / renderer.getPixelRatio());
  composer.setPixelRatio(renderer.getPixelRatio());
  return post;
}
