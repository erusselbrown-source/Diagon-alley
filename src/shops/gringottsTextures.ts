/**
 * Procedural canvas textures for Gringotts' banking hall (rule 2: nothing
 * downloaded). Floors and rock tile seamlessly: every stroke is drawn with
 * wrap-around copies.
 */
import * as THREE from 'three';
import { SeededRandom } from '../core/random';
import { heightToNormal } from '../materials/texgen';

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')!];
}
function tex(c: HTMLCanvasElement, srgb = true, repeat = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}
const WRAP = (S: number) => [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S], [S, S], [-S, -S], [S, -S], [-S, S]];

/** Meandering marble veins inside a clip rect (wrap-safe because the rect lies inside the tile). */
function veins(g: CanvasRenderingContext2D, rng: SeededRandom, x0: number, y0: number, w: number, h: number, color: string, n: number): void {
  g.save();
  g.beginPath(); g.rect(x0, y0, w, h); g.clip();
  g.strokeStyle = color;
  for (let i = 0; i < n; i++) {
    g.lineWidth = rng.range(0.6, 2.4);
    g.beginPath();
    let x = x0 + rng.range(-0.2, 1) * w, y = y0 + rng.range(-0.2, 0.4) * h;
    const dx = rng.range(0.4, 1.2) * w / 10, dy = rng.range(0.4, 1.2) * h / 10;
    g.moveTo(x, y);
    for (let k = 0; k < 14; k++) { x += dx + rng.range(-w, w) * 0.05; y += dy + rng.range(-h, h) * 0.05; g.lineTo(x, y); }
    g.stroke();
  }
  g.restore();
}

export interface FloorMaps { map: THREE.CanvasTexture; orm: THREE.CanvasTexture }

/**
 * The hall's inlaid marble floor; one repeat = one 2 × 2 m bay: a cream
 * marble square, a jade lozenge with a rose-marble star inside it, rose
 * corner squares, and fine gilt fillets on the joints.
 */
export function hallFloor(seed = 'gringotts-floor'): FloorMaps {
  const S = 1024, rng = new SeededRandom(seed);
  const [c, g] = canvas(S, S);
  const [oc, og] = canvas(S, S);
  const rough = (v: number, metal = 0) => `rgb(255,${Math.round(v * 255)},${Math.round(metal * 255)})`;
  // cream field
  g.fillStyle = '#efe4cd'; g.fillRect(0, 0, S, S);
  og.fillStyle = rough(0.1); og.fillRect(0, 0, S, S);
  veins(g, rng, 0, 0, S, S, 'rgba(150,120,90,0.16)', 18);
  // jade lozenge (diamond) centred in the bay
  const C = S / 2, R = S * 0.36;
  const diamond = (r: number) => { g.beginPath(); g.moveTo(C, C - r); g.lineTo(C + r, C); g.lineTo(C, C + r); g.lineTo(C - r, C); g.closePath(); };
  g.fillStyle = '#c9a24a'; diamond(R + 8); g.fill();                                 // gilt fillet
  g.fillStyle = '#1f6b52'; diamond(R); g.fill();
  g.save(); diamond(R); g.clip(); veins(g, rng, C - R, C - R, 2 * R, 2 * R, 'rgba(160,230,200,0.2)', 14); g.restore();
  g.fillStyle = '#efe4cd'; diamond(R * 0.62); g.fill();
  // rose eight-pointed star
  g.fillStyle = '#b4485a';
  g.beginPath();
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = i % 2 ? R * 0.22 : R * 0.5; g.lineTo(C + Math.cos(a) * r, C + Math.sin(a) * r); }
  g.closePath(); g.fill();
  g.fillStyle = '#d9b45c'; g.beginPath(); g.arc(C, C, R * 0.09, 0, Math.PI * 2); g.fill();
  // rose corner squares (wrap round the tile corners)
  const q = S * 0.09;
  for (const [x, y] of [[0, 0], [S, 0], [0, S], [S, S]]) {
    g.fillStyle = '#c9a24a'; g.fillRect(x - q - 5, y - q - 5, 2 * q + 10, 2 * q + 10);
    g.fillStyle = '#9e3448'; g.fillRect(x - q, y - q, 2 * q, 2 * q);
    g.fillStyle = '#efe4cd'; g.fillRect(x - q * 0.45, y - q * 0.45, q * 0.9, q * 0.9);
  }
  // gilt joint fillets along the bay edges
  g.fillStyle = '#c9a24a';
  g.fillRect(0, 0, S, 5); g.fillRect(0, S - 5, S, 5); g.fillRect(0, 0, 5, S); g.fillRect(S - 5, 0, 5, S);
  // ORM mirror of the inlay: jade/rose a touch glossier, gilt metallic
  og.fillStyle = rough(0.4, 1); og.fillRect(0, 0, S, 6); og.fillRect(0, S - 6, S, 6); og.fillRect(0, 0, 6, S); og.fillRect(S - 6, 0, 6, S);
  og.beginPath(); og.moveTo(C, C - R - 8); og.lineTo(C + R + 8, C); og.lineTo(C, C + R + 8); og.lineTo(C - R - 8, C); og.closePath(); og.fillStyle = rough(0.4, 1); og.fill();
  og.beginPath(); og.moveTo(C, C - R); og.lineTo(C + R, C); og.lineTo(C, C + R); og.lineTo(C - R, C); og.closePath(); og.fillStyle = rough(0.07); og.fill();
  // faint scuffs (wear along the bays)
  for (let i = 0; i < 500; i++) {
    const x = rng.range(0, S), y = rng.range(0, S), r = rng.range(2, 14);
    for (const [dx, dy] of WRAP(S)) {
      g.fillStyle = `rgba(90,70,50,${rng.range(0, 0.035)})`; g.beginPath(); g.arc(x + dx, y + dy, r, 0, Math.PI * 2); g.fill();
    }
  }
  return { map: tex(c), orm: tex(oc, false) };
}

/** The central aisle runner: crimson marble with a gilt Greek-key border; repeats along v every 2 m. */
export function aisleRunner(): FloorMaps {
  const W = 512, H = 512, rng = new SeededRandom('gringotts-runner');
  const [c, g] = canvas(W, H);
  const [oc, og] = canvas(W, H);
  g.fillStyle = '#8e1f2c'; g.fillRect(0, 0, W, H);
  veins(g, rng, 60, 0, W - 120, H, 'rgba(255,170,160,0.13)', 10);
  og.fillStyle = 'rgb(255,22,0)'; og.fillRect(0, 0, W, H);
  // border bands
  for (const x of [0, W - 60]) {
    g.fillStyle = '#1b4d3c'; g.fillRect(x, 0, 60, H);
    g.strokeStyle = '#d9b45c'; g.lineWidth = 6;
    // Greek key (meander), period 64 px — 8 periods per 512 so it tiles
    for (let y = 0; y < H; y += 64) {
      g.beginPath();
      g.moveTo(x + 12, y); g.lineTo(x + 12, y + 48); g.lineTo(x + 48, y + 48); g.lineTo(x + 48, y + 16); g.lineTo(x + 26, y + 16); g.lineTo(x + 26, y + 32); g.lineTo(x + 36, y + 32);
      g.stroke();
      g.beginPath(); g.moveTo(x + 12, y + 48); g.lineTo(x + 12, y + 64); g.stroke();
    }
    og.fillStyle = 'rgb(255,80,0)'; og.fillRect(x, 0, 60, H);
  }
  g.fillStyle = '#d9b45c'; g.fillRect(60, 0, 6, H); g.fillRect(W - 66, 0, 6, H);
  // gilt lozenges down the centre
  for (let y = 0; y < H; y += 256) {
    g.fillStyle = '#d9b45c';
    g.beginPath(); g.moveTo(W / 2, y + 40); g.lineTo(W / 2 + 70, y + 128); g.lineTo(W / 2, y + 216); g.lineTo(W / 2 - 70, y + 128); g.closePath(); g.fill();
    g.fillStyle = '#8e1f2c';
    g.beginPath(); g.moveTo(W / 2, y + 62); g.lineTo(W / 2 + 52, y + 128); g.lineTo(W / 2, y + 194); g.lineTo(W / 2 - 52, y + 128); g.closePath(); g.fill();
    g.fillStyle = '#e9cf86'; g.beginPath(); g.arc(W / 2, y + 128, 14, 0, Math.PI * 2); g.fill();
  }
  return { map: tex(c), orm: tex(oc, false) };
}

/** Engraved silver plaque with an original admonition (no reproduced text). */
export function plaqueTexture(title: string, lines: string[]): THREE.CanvasTexture {
  const W = 1024, H = 1280;
  const [c, g] = canvas(W, H);
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#d9dde2'); grad.addColorStop(0.5, '#b9bec6'); grad.addColorStop(1, '#d3d7dc');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  // brushed grain
  const rng = new SeededRandom('plaque');
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${rng.chance(0.5) ? '255,255,255' : '60,64,70'},0.05)`; g.fillRect(0, rng.range(0, H), W, 1); }
  // engraved double border with corner rosettes
  g.strokeStyle = '#3a3e46'; g.lineWidth = 10; g.strokeRect(34, 34, W - 68, H - 68);
  g.lineWidth = 3; g.strokeRect(60, 60, W - 120, H - 120);
  for (const [x, y] of [[60, 60], [W - 60, 60], [60, H - 60], [W - 60, H - 60]]) {
    g.fillStyle = '#3a3e46'; g.beginPath(); g.arc(x, y, 22, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#e6e9ec'; g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.fill();
  }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const engrave = (text: string, y: number, font: string) => {
    g.font = font;
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillText(text, W / 2 + 2, y + 2, W - 170);
    g.fillStyle = '#23262c'; g.fillText(text, W / 2, y, W - 170);
  };
  engrave(title, 150, `700 64px 'Trajan Pro', 'Cinzel', Georgia, 'Times New Roman', serif`);
  g.strokeStyle = '#3a3e46'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(W * 0.25, 205); g.lineTo(W * 0.75, 205); g.stroke();
  g.fillStyle = '#3a3e46'; g.beginPath(); g.moveTo(W / 2, 192); g.lineTo(W / 2 + 14, 205); g.lineTo(W / 2, 218); g.lineTo(W / 2 - 14, 205); g.fill();
  const lh = (H - 330) / lines.length;
  lines.forEach((l, i) => engrave(l, 270 + lh * (i + 0.5), `italic 400 46px Georgia, 'Palatino Linotype', 'Times New Roman', serif`));
  return tex(c, true, false);
}

/** An open ledger spread: ruled cream pages with columns of inked figures. */
export function ledgerTexture(seed: string): THREE.CanvasTexture {
  const W = 512, H = 256, rng = new SeededRandom(seed);
  const [c, g] = canvas(W, H);
  g.fillStyle = '#efe2c2'; g.fillRect(0, 0, W, H);
  const shade = g.createLinearGradient(W / 2 - 30, 0, W / 2 + 30, 0);
  shade.addColorStop(0, 'rgba(120,90,50,0)'); shade.addColorStop(0.5, 'rgba(120,90,50,0.35)'); shade.addColorStop(1, 'rgba(120,90,50,0)');
  g.fillStyle = shade; g.fillRect(W / 2 - 30, 0, 60, H);
  for (const p0 of [16, W / 2 + 16]) {
    g.strokeStyle = 'rgba(80,110,160,0.35)'; g.lineWidth = 1;
    for (let y = 30; y < H - 10; y += 12) { g.beginPath(); g.moveTo(p0, y); g.lineTo(p0 + W / 2 - 32, y); g.stroke(); }
    g.strokeStyle = 'rgba(170,40,40,0.5)';
    for (const x of [p0 + 140, p0 + 190]) { g.beginPath(); g.moveTo(x, 20); g.lineTo(x, H - 10); g.stroke(); }
    g.fillStyle = 'rgba(30,22,40,0.82)';
    g.font = 'italic 10px Georgia, serif';
    for (let y = 40; y < H - 14; y += 12) {
      if (rng.chance(0.15)) continue;
      // squiggly "handwriting" then figures
      g.fillRect(p0 + 4, y - 4, rng.range(40, 120), 1.4);
      g.fillText(String(rng.int(10, 9999)), p0 + 150, y);
      g.fillText(String(rng.int(1, 99)), p0 + 196, y);
    }
  }
  return tex(c, true, false);
}

/** Rough-hewn rock (albedo + normal), tileable, for the cart tunnel. */
export function rockMaps(): { map: THREE.Texture; normalMap: THREE.Texture } {
  const S = 512, rng = new SeededRandom('gringotts-rock');
  const [, g] = canvas(S, S);
  g.fillStyle = '#6b5a48'; g.fillRect(0, 0, S, S);
  // chisel facets: overlapping polygons, light from above
  for (let i = 0; i < 420; i++) {
    const x = rng.range(0, S), y = rng.range(0, S), r = rng.range(14, 60), n = rng.int(5, 7), v = rng.range(60, 200);
    const pts: [number, number][] = [];
    for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + rng.range(-0.3, 0.3); pts.push([Math.cos(a) * r * rng.range(0.6, 1.2), Math.sin(a) * r * rng.range(0.6, 1.2)]); }
    for (const [dx, dy] of WRAP(S)) {
      const gr = g.createLinearGradient(x + dx, y + dy - r, x + dx, y + dy + r);
      gr.addColorStop(0, `rgb(${v},${v},${v})`); gr.addColorStop(1, `rgb(${v * 0.55},${v * 0.55},${v * 0.55})`);
      g.fillStyle = gr;
      g.beginPath(); pts.forEach(([px, py], k) => (k ? g.lineTo(x + dx + px, y + dy + py) : g.moveTo(x + dx + px, y + dy + py))); g.closePath(); g.fill();
    }
  }
  // height → normal, then colourise
  const px = g.getImageData(0, 0, S, S).data;
  const h = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) h[(S - 1 - y) * S + x] = px[(y * S + x) * 4] / 255;
  const normal = heightToNormal(h, S, 0.05);
  const [ac, ag] = canvas(S, S);
  const img = ag.createImageData(S, S);
  const H = (x: number, y: number) => h[(((S - 1 - y) % S + S) % S) * S + ((x % S) + S) % S];
  const grain = rng.fork('grain');
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const v = H(x, y), i = (y * S + x) * 4;
    // crevices: steep height steps between facets read as dark cracks
    const edge = Math.min(1, (Math.abs(H(x + 1, y) - H(x - 1, y)) + Math.abs(H(x, y + 1) - H(x, y - 1))) * 4);
    const warm = 0.5 + 0.5 * Math.sin(((x / S) * 2 + y / S) * Math.PI * 2);
    const k = (1 - 0.55 * edge) * (0.94 + 0.12 * grain.next());
    img.data[i] = (62 + 70 * v + 16 * warm) * k; img.data[i + 1] = (50 + 56 * v + 8 * warm) * k; img.data[i + 2] = (42 + 44 * v) * k; img.data[i + 3] = 255;
  }
  ag.putImageData(img, 0, 0);
  const n = new THREE.DataTexture(normal, S, S);
  n.wrapS = n.wrapT = THREE.RepeatWrapping; n.generateMipmaps = true; n.minFilter = THREE.LinearMipmapLinearFilter; n.needsUpdate = true;
  const a = tex(ac); // canvas top → v = 1, same as the v-up normal field
  return { map: a, normalMap: n };
}

/** A hanging banner: crimson velvet, gilt border and a gold key-and-coin device. */
export function bannerTexture(): THREE.CanvasTexture {
  const W = 256, H = 640;
  const [c, g] = canvas(W, H);
  const grad = g.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, '#5e0f18'); grad.addColorStop(0.5, '#9a1f2c'); grad.addColorStop(1, '#5e0f18');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 22) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(x, 0, 9, H); } // velvet folds
  g.strokeStyle = '#e0b65a'; g.lineWidth = 10; g.strokeRect(14, 14, W - 28, H - 120);
  g.lineWidth = 3; g.strokeRect(30, 30, W - 60, H - 152);
  // swallow-tail end
  g.clearRect(0, H - 90, W, 90);
  g.fillStyle = grad; g.beginPath(); g.moveTo(0, H - 90); g.lineTo(W, H - 90); g.lineTo(W, H); g.lineTo(W / 2, H - 50); g.lineTo(0, H); g.closePath(); g.fill();
  g.strokeStyle = '#e0b65a'; g.lineWidth = 6; g.beginPath(); g.moveTo(14, H - 92); g.lineTo(14, H - 14); g.lineTo(W / 2, H - 58); g.lineTo(W - 14, H - 14); g.lineTo(W - 14, H - 92); g.stroke();
  // device: a coin ringed by stars, crossed by a key
  const cx = W / 2, cy = 250;
  g.fillStyle = '#e8c468'; g.beginPath(); g.arc(cx, cy, 64, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#9a1f2c'; g.beginPath(); g.arc(cx, cy, 50, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#e8c468'; g.font = '900 72px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('G', cx, cy + 4);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2, x = cx + Math.cos(a) * 90, y = cy + Math.sin(a) * 90;
    g.beginPath();
    for (let k = 0; k < 10; k++) { const b = -Math.PI / 2 + (k * Math.PI) / 5, r = k % 2 ? 4 : 10; g.lineTo(x + Math.cos(b) * r, y + Math.sin(b) * r); }
    g.closePath(); g.fill();
  }
  g.save(); g.translate(cx, 420); g.rotate(-0.5);
  g.fillRect(-70, -5, 120, 10); g.beginPath(); g.arc(62, 0, 18, 0, Math.PI * 2); g.lineWidth = 8; g.strokeStyle = '#e8c468'; g.stroke();
  g.fillRect(-70, 0, 10, 26); g.fillRect(-50, 0, 10, 18);
  g.restore();
  const t = tex(c, true, false);
  return t;
}
