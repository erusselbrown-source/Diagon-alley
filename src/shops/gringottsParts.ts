/**
 * Shared Gringotts parts: column geometry (fluted shaft, acanthus, volutes)
 * and the chased-metal relief panels for the bronze street doors and the
 * silver inner doors. Used by the exterior (gringotts.ts) and the banking
 * hall (interiors/gringottsInterior.ts).
 */
import * as THREE from 'three';
import type { Kit } from '../architecture/kit';
import { heightToNormal } from '../materials/texgen';
import { SeededRandom } from '../core/random';

/** Fluted shaft with entasis: 24 concave flutes with sharp arrises, fading at the ends. */
export function flutedShaft(r0: number, h: number): THREE.BufferGeometry {
  const RS = 96, HS = 16;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= HS; j++) {
    const t = j / HS, y = t * h;
    const R = r0 * (1 - 0.12 * Math.pow(t, 1.5)) * (1 + 0.02 * Math.sin(t * Math.PI));
    const fade = Math.min(1, t / 0.04, (1 - t) / 0.04);
    for (let i = 0; i <= RS; i++) {
      const a = (i / RS) * Math.PI * 2;
      const d = Math.pow(Math.abs(Math.sin(a * 12)), 0.7);
      const r = R * (1 - 0.055 * d * fade);
      pos.push(Math.cos(a) * r, y, Math.sin(a) * r);
      uv.push(((i / RS) * (2 * Math.PI * r0)) / 3.2, y / 3.2);
    }
  }
  for (let j = 0; j < HS; j++) for (let i = 0; i < RS; i++) {
    const a = j * (RS + 1) + i, b = a + 1, c = a + RS + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A bent acanthus leaf with lobed edges, curling outward at the tip. */
export function acanthusGeometry(w: number, h: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-w * 0.18, 0);
  const lobes = 4;
  for (let i = 0; i <= lobes; i++) {
    const t = i / lobes, y = t * h * 0.9;
    const ww = w * 0.5 * Math.sin(Math.PI * (0.15 + 0.7 * t));
    s.lineTo(-ww, y);
    s.lineTo(-ww * 0.65, y + h * 0.08);
  }
  s.lineTo(0, h);
  for (let i = lobes; i >= 0; i--) {
    const t = i / lobes, y = t * h * 0.9;
    const ww = w * 0.5 * Math.sin(Math.PI * (0.15 + 0.7 * t));
    s.lineTo(ww * 0.65, y + h * 0.08);
    s.lineTo(ww, y);
  }
  s.lineTo(w * 0.18, 0);
  const g = new THREE.ShapeGeometry(s, 3);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / h, x = p.getX(i) / w;
    // bow outward, curl the tip forward and down, cup the blade
    p.setZ(i, 0.16 * h * y * y + 0.05 * h * Math.max(0, y - 0.8) * 8 - 0.04 * h * x * x * 4);
    if (y > 0.85) p.setY(i, p.getY(i) - (y - 0.85) * h * 0.9);
  }
  g.computeVertexNormals();
  return g;
}

export function voluteGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * Math.PI * 3.2, r = 0.11 * (1 - 0.75 * t); pts.push(new THREE.Vector3(0, Math.sin(a) * r, Math.cos(a) * r)); }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.024, 6, false);
}

export type ReliefTone = 'bronze' | 'silver';

/**
 * Chased-metal relief for one door leaf: a height field painted on canvas
 * (egg-and-dart border, stud rows, five carved panels: sunburst, rosette,
 * interlaced lozenge, coin stacks, fielded panel) → Sobel normal map, with
 * polished highs and patinated lows. `aspect` = leaf height / width.
 */
export function reliefMaterial(kit: Kit, tone: ReliefTone, aspect: number): THREE.MeshStandardMaterial {
  return kit.mats.memo(`gringotts-relief-${tone}-${aspect.toFixed(2)}`, () => {
    const S = 1024;
    const c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d')!;
    const lv = (v: number) => `rgb(${v},${v},${v})`;
    const rng = new SeededRandom(`relief-${tone}`);
    g.fillStyle = lv(196); g.fillRect(0, 0, S, S);
    // Every motif is drawn in "true" proportion: y is scaled by 1/aspect.
    const ty = (y: number) => y; // canvas y (0..S) maps to leaf height
    const mx = S * 0.1;
    // egg-and-dart border round the leaf
    g.fillStyle = lv(120); g.fillRect(mx * 0.45, mx * 0.45 / aspect, S - mx * 0.9, S - mx * 0.9 / aspect);
    g.fillStyle = lv(205); g.fillRect(mx * 0.6, mx * 0.6 / aspect, S - mx * 1.2, S - mx * 1.2 / aspect);
    const eggs = (x0: number, y0: number, x1: number, y1: number) => {
      const len = Math.hypot((x1 - x0), (y1 - y0) * aspect), n = Math.floor(len / (S * 0.05));
      for (let i = 0; i <= n; i++) {
        const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * i) / n;
        g.save(); g.translate(x, y); g.scale(1, 1 / aspect);
        g.fillStyle = lv(240); g.beginPath(); g.ellipse(0, 0, S * 0.014, S * 0.014, 0, 0, Math.PI * 2); g.fill();
        g.restore();
      }
    };
    const bx0 = mx * 0.53, by0 = (mx * 0.53) / aspect, bx1 = S - mx * 0.53, by1 = S - (mx * 0.53) / aspect;
    eggs(bx0, by0, bx1, by0); eggs(bx0, by1, bx1, by1); eggs(bx0, by0, bx0, by1); eggs(bx1, by0, bx1, by1);
    // five panels
    const panels = [0.17, 0.2, 0.22, 0.2, 0.21];
    const gap = 0.012;
    let y = (mx * 0.75) / aspect;
    const total = S - (mx * 1.5) / aspect - gap * S * (panels.length - 1);
    panels.forEach((frac, k) => {
      const ph = total * frac, x0 = mx * 0.85, w = S - mx * 1.7;
      // sunk field with raised moulded rim
      g.fillStyle = lv(70); g.fillRect(x0, ty(y), w, ph);
      g.strokeStyle = lv(175); g.lineWidth = S * 0.016; g.strokeRect(x0 + S * 0.02, y + S * 0.02 / aspect, w - S * 0.04, ph - S * 0.04 / aspect);
      g.strokeStyle = lv(225); g.lineWidth = S * 0.005; g.strokeRect(x0 + S * 0.035, y + S * 0.035 / aspect, w - S * 0.07, ph - S * 0.07 / aspect);
      g.save();
      g.translate(S / 2, y + ph / 2);
      g.scale(1, 1 / aspect);
      const R = Math.min(w * 0.36, ph * aspect * 0.36);
      if (k === 0) {
        // sunburst under a shell arch
        for (let i = 0; i < 17; i++) {
          const a = Math.PI + (i / 16) * Math.PI;
          g.strokeStyle = lv(i % 2 ? 150 : 225); g.lineWidth = R * 0.11;
          g.beginPath(); g.moveTo(0, R * 0.5); g.lineTo(Math.cos(a) * R * 1.15, R * 0.5 + Math.sin(a) * R * 1.15); g.stroke();
        }
        g.fillStyle = lv(245); g.beginPath(); g.arc(0, R * 0.5, R * 0.22, 0, Math.PI * 2); g.fill();
      } else if (k === 1) {
        // rosette roundel
        g.fillStyle = lv(160); g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.fill();
        g.fillStyle = lv(95); g.beginPath(); g.arc(0, 0, R * 0.86, 0, Math.PI * 2); g.fill();
        for (let i = 0; i < 12; i++) {
          g.save(); g.rotate((i / 12) * Math.PI * 2);
          g.fillStyle = lv(215); g.beginPath(); g.ellipse(0, -R * 0.45, R * 0.13, R * 0.38, 0, 0, Math.PI * 2); g.fill();
          g.restore();
        }
        g.fillStyle = lv(245); g.beginPath(); g.arc(0, 0, R * 0.16, 0, Math.PI * 2); g.fill();
      } else if (k === 2) {
        // lozenge with interlaced rings and bosses; ring knocker plate sits here
        g.fillStyle = lv(140);
        g.beginPath(); g.moveTo(0, -R * 1.35); g.lineTo(R * 1.1, 0); g.lineTo(0, R * 1.35); g.lineTo(-R * 1.1, 0); g.closePath(); g.fill();
        g.strokeStyle = lv(220); g.lineWidth = R * 0.08;
        for (const [x, yy] of [[0, -R * 0.5], [0, R * 0.5], [-R * 0.42, 0], [R * 0.42, 0]]) { g.beginPath(); g.arc(x, yy, R * 0.36, 0, Math.PI * 2); g.stroke(); }
        g.fillStyle = lv(245);
        for (const [x, yy] of [[0, -R * 1.12], [0, R * 1.12], [-R * 0.9, 0], [R * 0.9, 0], [0, 0]]) { g.beginPath(); g.arc(x, yy, R * 0.09, 0, Math.PI * 2); g.fill(); }
      } else if (k === 3) {
        // three stacks of coins flanked by laurel sprigs
        for (const sx of [-1, 0, 1]) {
          const n = sx === 0 ? 6 : 4;
          for (let i = 0; i < n; i++) {
            g.fillStyle = lv(i % 2 ? 190 : 230);
            g.beginPath(); g.ellipse(sx * R * 0.62, R * 0.7 - i * R * 0.2, R * 0.26, R * 0.09, 0, 0, Math.PI * 2); g.fill();
          }
        }
        g.fillStyle = lv(200);
        for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) {
          g.beginPath(); g.ellipse(sx * R * (1.05 + 0.04 * i), R * 0.6 - i * R * 0.22, R * 0.05, R * 0.12, sx * 0.6, 0, Math.PI * 2); g.fill();
        }
      } else {
        // fielded panel: a raised bevelled tablet with a boss
        g.fillStyle = lv(130); g.fillRect(-R * 1.1, -R * 0.75, R * 2.2, R * 1.5);
        g.fillStyle = lv(170); g.fillRect(-R * 0.95, -R * 0.6, R * 1.9, R * 1.2);
        g.fillStyle = lv(235); g.beginPath(); g.arc(0, 0, R * 0.18, 0, Math.PI * 2); g.fill();
      }
      g.restore();
      y += ph + gap * S;
    });
    // stud rows along the stiles
    g.fillStyle = lv(250);
    for (let yy = S * 0.03; yy < S; yy += S * 0.028) for (const x of [mx * 0.3, S - mx * 0.3]) { g.beginPath(); g.ellipse(x, yy, S * 0.009, (S * 0.009) / aspect * 1.0, 0, 0, Math.PI * 2); g.fill(); }
    // hand-chased texture
    for (let i = 0; i < 6000; i++) { g.fillStyle = `rgba(${rng.chance(0.5) ? '255,255,255' : '0,0,0'},0.05)`; g.fillRect(rng.range(0, S), rng.range(0, S), 2, 2); }
    // soften into bevels
    const blur = document.createElement('canvas'); blur.width = blur.height = S;
    const bg = blur.getContext('2d')!; bg.filter = 'blur(2.5px)'; bg.drawImage(c, 0, 0);
    const px = bg.getImageData(0, 0, S, S).data;
    const h = new Float32Array(S * S);
    for (let yy = 0; yy < S; yy++) for (let x = 0; x < S; x++) h[(S - 1 - yy) * S + x] = px[(yy * S + x) * 4] / 255; // v-up
    const normal = heightToNormal(h, S, 0.018 / 1.8);
    const albedo = new Uint8ClampedArray(S * S * 4), orm = new Uint8ClampedArray(S * S * 4);
    const silver = tone === 'silver';
    for (let i = 0; i < S * S; i++) {
      const v = h[i];
      const polish = Math.min(1, Math.max(0, (v - 0.55) * 2.5));
      const patina = Math.min(1, Math.max(0, (0.45 - v) * 3));
      let r: number, gg: number, b: number;
      if (silver) { r = 0.55 + 0.35 * polish - 0.25 * patina; gg = 0.56 + 0.34 * polish - 0.25 * patina; b = 0.58 + 0.32 * polish - 0.22 * patina; }
      else { r = 0.58 + 0.36 * polish - 0.2 * patina; gg = 0.38 + 0.26 * polish - 0.06 * patina; b = 0.2 + 0.14 * polish + 0.04 * patina; }
      albedo.set([r * 255, gg * 255, b * 255, 255], i * 4);
      orm.set([255 * (0.55 + 0.45 * v), 255 * ((silver ? 0.45 : 0.55) - 0.35 * polish + 0.2 * patina), 255 * (1 - 0.35 * patina), 255], i * 4);
    }
    const tex = (d: Uint8ClampedArray, srgb: boolean) => {
      const t = new THREE.DataTexture(d as Uint8ClampedArray<ArrayBuffer>, S, S);
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
      t.anisotropy = 8; t.needsUpdate = true;
      return t;
    };
    const ormT = tex(orm, false);
    const m = new THREE.MeshStandardMaterial({ map: tex(albedo, true), normalMap: tex(normal, false), roughnessMap: ormT, metalnessMap: ormT, aoMap: ormT, metalness: 1, roughness: 1 });
    m.name = `relief-${tone}`;
    return m;
  }) as THREE.MeshStandardMaterial;
}

/**
 * Weathered white marble for the exterior: the library marble plus
 * world-space rain run-off streaks, soot under ledges, and damp at the base.
 */
export function weatheredMarble(base: THREE.MeshStandardMaterial, groundY: number): THREE.MeshStandardMaterial {
  const m = base.clone() as THREE.MeshStandardMaterial;
  m.name = `${base.name}~weathered`;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uGround = { value: groundY };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWxW;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wxP = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wxP = instanceMatrix * wxP;
        #endif
        vWxW = (modelMatrix * wxP).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWxW;
        uniform float uGround;
        float wxH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float wxN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(wxH(i), wxH(i + vec2(1, 0)), f.x), mix(wxH(i + vec2(0, 1)), wxH(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          float y = vWxW.y - uGround;
          float u = vWxW.x * 0.83 + vWxW.z * 0.61;
          // long vertical run-off streaks (noise stretched 40x in y)
          float s = wxN(vec2(u * 7.0, y * 0.18)) * 0.65 + wxN(vec2(u * 19.0, y * 0.35)) * 0.35;
          float streak = smoothstep(0.55, 0.95, s) * (0.55 + 0.45 * wxN(vec2(u * 2.0, y * 0.5)));
          float base = 1.0 - smoothstep(0.0, 1.4 + 0.5 * wxN(vec2(u * 3.0, 0.0)), y);
          float blotch = smoothstep(0.62, 0.9, wxN(vWxW.xz * 0.7 + y * 0.9));
          float dirt = clamp(streak * 0.22 + base * 0.32 + blotch * 0.08, 0.0, 0.5);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.6, 0.55), dirt);
        }`);
  };
  m.customProgramCacheKey = () => 'gringotts-weathered-marble';
  return m;
}

/**
 * Polished Carrara for the whole bank: a soft grey-white ground with gentle
 * clouding, fine wispy blue-grey veins that fade in and out, and hairline
 * cross-veins. Tileable (periodic noise, integer line directions) at the
 * library marble's 1 m world size, so it drops into the same UVs. Albedo
 * tops out around 0.75 linear so sunlit faces stay clear of clipping.
 */
export function carraraMap(seed = 'gringotts-carrara'): THREE.CanvasTexture {
  const S = 1024;
  const rng = new SeededRandom(seed);
  const tables = Array.from({ length: 6 }, () => { const t = new Float32Array(256 * 256); for (let i = 0; i < t.length; i++) t[i] = rng.next(); return t; });
  // periodic value noise: period `p` cells across the tile (p ≤ 256)
  const vn = (t: Float32Array, x: number, y: number, p: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const i0 = ((xi % p) + p) % p, j0 = ((yi % p) + p) % p, i1 = (i0 + 1) % p, j1 = (j0 + 1) % p;
    const a = t[j0 * 256 + i0], b = t[j0 * 256 + i1], c = t[j1 * 256 + i0], d = t[j1 * 256 + i1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  const fbm = (t: Float32Array, u: number, v: number, f: number, oct: number) => {
    let s = 0, amp = 0.5, n = 0;
    for (let k = 0; k < oct; k++, f *= 2, amp *= 0.5) { s += amp * vn(t, u * f, v * f, f); n += amp; }
    return s / n;
  };
  const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const data = new Uint8ClampedArray(S * S * 4);
  const TAU = Math.PI * 2;
  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const w1 = fbm(tables[0], u, v, 2, 3) - 0.5, w2 = fbm(tables[1], u, v, 2, 3) - 0.5;
      const cloud = fbm(tables[2], u + 0.2 * w1, v + 0.2 * w2, 4, 4);
      // main wispy veins: diagonal drift (2, 1), warped, with breaks
      const pa = 2 * u + v + 1.1 * (fbm(tables[3], u + 0.35 * w2, v + 0.35 * w1, 3, 4) - 0.5);
      const da = Math.abs(Math.sin(pa * TAU * 1.0));
      const strA = sm(0.42, 0.72, fbm(tables[4], u, v, 3, 3));
      const veinA = Math.exp(-(da * da) / 0.0016) * strA;
      const haloA = Math.exp(-(da * da) / 0.03) * strA;
      // hairline cross-veins: (-1, 3), fainter and patchier
      const pb = -u + 3 * v + 0.8 * (fbm(tables[5], u - 0.3 * w1, v + 0.3 * w2, 4, 4) - 0.5);
      const db = Math.abs(Math.sin(pb * TAU));
      const strB = sm(0.5, 0.8, fbm(tables[2], v + 0.37, u + 0.11, 3, 3));
      const veinB = Math.exp(-(db * db) / 0.0005) * strB;
      // grain: tiny crystalline sparkle
      const grain = vn(tables[5], u * 256, v * 256, 256) - 0.5;
      let r = 0.885, g = 0.878, b = 0.862;                          // sRGB ≈ 0.75 linear
      const cl = Math.min(1, Math.max(0, (0.56 - cloud) * 1.8));    // grey clouding
      r -= 0.045 * cl; g -= 0.043 * cl; b -= 0.035 * cl;
      const k = Math.min(0.42, haloA * 0.07 + veinA * 0.26 + veinB * 0.16);
      r += (0.6 - r) * k; g += (0.62 - g) * k; b += (0.66 - b) * k;
      r += grain * 0.012; g += grain * 0.012; b += grain * 0.012;
      const j = (y * S + x) * 4;
      data[j] = r * 255; data[j + 1] = g * 255; data[j + 2] = b * 255; data[j + 3] = 255;
    }
  }
  const c = document.createElement('canvas'); c.width = c.height = S;
  c.getContext('2d')!.putImageData(new ImageData(data as Uint8ClampedArray<ArrayBuffer>, S, S), 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.flipY = false;
  t.anisotropy = 8;
  return t;
}

/** The library marble (polish, clearcoat, ORM) wearing the Carrara albedo; normal relief softened to match. */
export function carraraMarble(kit: Kit): THREE.MeshStandardMaterial {
  return kit.mats.memo('gringotts-carrara', () => {
    const m = kit.mats.get('marble').clone();
    m.map = carraraMap();
    m.color.set(0xffffff);
    m.normalScale = new THREE.Vector2(0.35, 0.35);
    m.name = 'gringotts-carrara';
    return m;
  }) as THREE.MeshStandardMaterial;
}
