import * as THREE from 'three';
import type { CampusData, Pt } from './campusData';
import type { Building } from './buildings';
import type { ExploreMode, Explorer } from './explorer';
import type { TimeOfDay } from './sky';
import { bounds, centroid, distToPoly, pointInPoly } from './geom';

const NAVY = '#0f2747', ORANGE = '#ff7f2a';
const FONT = `'Helvetica Neue', 'Segoe UI', Arial, sans-serif`;

export interface UiHandlers {
  setMode(m: ExploreMode): void;
  setTime(t: TimeOfDay): void;
}

/** All DOM UI: title card, toolbar, minimap, directory, labels, touch joystick. */
export class CampusUi {
  private readonly mini: HTMLCanvasElement;
  private readonly miniBg: HTMLCanvasElement;
  private readonly near: HTMLDivElement;
  private readonly labels: { el: HTMLDivElement; pos: THREE.Vector3; b: Building; w: number }[] = [];
  private readonly modeBtns = new Map<ExploreMode, HTMLButtonElement>();
  private readonly timeBtns = new Map<TimeOfDay, HTMLButtonElement>();
  private readonly bb: { x0: number; z0: number; x1: number; z1: number };
  private readonly scale: number;
  private labelsOn = true;
  private readonly v = new THREE.Vector3();

  constructor(private readonly data: CampusData, private readonly buildings: Building[], private readonly explorer: Explorer, h: UiHandlers, touch: boolean) {
    const css = document.createElement('style');
    css.textContent = `
      .cs-ui { font: 13px/1.35 ${FONT}; color: #f4f6f8; }
      .cs-panel { background: rgba(10, 22, 40, 0.82); border: 1px solid rgba(255,255,255,0.14); border-radius: 10px; backdrop-filter: blur(6px); box-shadow: 0 6px 24px rgba(0,0,0,0.35); }
      .cs-btn { background: rgba(255,255,255,0.08); color: #f4f6f8; border: 1px solid rgba(255,255,255,0.18); border-radius: 7px; padding: 6px 10px; font: 600 12px ${FONT}; cursor: pointer; }
      .cs-btn:hover { background: rgba(255,255,255,0.16); }
      .cs-btn.on { background: ${ORANGE}; border-color: ${ORANGE}; color: #10161f; }
      .cs-label { position: fixed; transform: translate(-50%, -100%); padding: 3px 7px; border-radius: 5px; background: rgba(15,39,71,0.85); border-bottom: 2px solid ${ORANGE}; color: #fff; font: 600 11px ${FONT}; white-space: nowrap; pointer-events: auto; cursor: pointer; z-index: 5; }
      .cs-dir-item { padding: 6px 10px; border-radius: 6px; cursor: pointer; display: flex; justify-content: space-between; gap: 10px; }
      .cs-dir-item:hover { background: rgba(255,127,42,0.22); }
      .cs-dir-item b { color: ${ORANGE}; font-weight: 700; }
      .cs-kbd { display: inline-block; min-width: 18px; padding: 1px 5px; border: 1px solid rgba(255,255,255,0.3); border-radius: 4px; text-align: center; font: 600 11px ${FONT}; margin-right: 2px; }
    `;
    document.head.appendChild(css);
    this.bb = bounds(data.campus.flat().length ? data.campus.flat() : buildings.flatMap((b) => b.ring));
    this.bb.x0 -= 40; this.bb.x1 += 40; this.bb.z0 -= 40; this.bb.z1 += 40;

    // ── toolbar
    const bar = div('cs-ui cs-panel', { position: 'fixed', top: '10px', left: '50%', transform: 'translateX(-50%)', padding: '6px', display: 'flex', gap: '6px', zIndex: '20', flexWrap: 'wrap', justifyContent: 'center', maxWidth: 'calc(100vw - 20px)' });
    for (const [m, label] of [['walk', 'Walk'], ['fly', 'Fly'], ['overview', 'Overview']] as [ExploreMode, string][]) {
      const b = btn(label, () => h.setMode(m)); bar.appendChild(b); this.modeBtns.set(m, b);
    }
    bar.appendChild(div('', { width: '1px', background: 'rgba(255,255,255,0.2)', margin: '0 2px' }));
    for (const [t, label] of [['day', 'Day'], ['golden', 'Sunset'], ['night', 'Night']] as [TimeOfDay, string][]) {
      const b = btn(label, () => h.setTime(t)); bar.appendChild(b); this.timeBtns.set(t, b);
    }
    bar.appendChild(div('', { width: '1px', background: 'rgba(255,255,255,0.2)', margin: '0 2px' }));
    const dirBtn = btn('Directory', () => { dir.style.display = dir.style.display === 'none' ? 'flex' : 'none'; if (dir.style.display !== 'none') search.focus(); });
    bar.appendChild(dirBtn);
    const lblBtn = btn('Labels', () => { this.labelsOn = !this.labelsOn; lblBtn.classList.toggle('on', this.labelsOn); });
    lblBtn.classList.add('on');
    bar.appendChild(lblBtn);
    document.body.appendChild(bar);

    // ── directory
    const dir = div('cs-ui cs-panel', { position: 'fixed', top: '58px', right: '10px', width: '300px', maxWidth: 'calc(100vw - 20px)', maxHeight: '62vh', display: 'none', flexDirection: 'column', zIndex: '20', overflow: 'hidden' });
    const search = document.createElement('input');
    search.placeholder = 'Search buildings (e.g. "library", "MH")…';
    Object.assign(search.style, { margin: '8px', padding: '7px 9px', borderRadius: '6px', border: '1px solid rgba(255,255,255,0.2)', background: 'rgba(255,255,255,0.08)', color: '#fff', font: `13px ${FONT}` });
    const listEl = div('', { overflowY: 'auto', padding: '0 4px 8px' });
    dir.append(search, listEl);
    document.body.appendChild(dir);
    const unique = dedupe(buildings);
    const render = () => {
      const q = search.value.trim().toLowerCase();
      listEl.innerHTML = '';
      for (const b of unique) {
        if (q && !b.name.toLowerCase().includes(q) && !(b.code ?? '').toLowerCase().includes(q)) continue;
        const it = div('cs-dir-item', {});
        it.innerHTML = `<span>${esc(b.name)}</span><b>${esc(b.code ?? '')}</b>`;
        if (b.info) it.title = b.info;
        it.onclick = () => { this.goTo(b); if (touch) dir.style.display = 'none'; };
        listEl.appendChild(it);
      }
    };
    search.oninput = render;
    render();

    // ── minimap
    const W = touch ? 150 : 220;
    const ratio = (this.bb.z1 - this.bb.z0) / (this.bb.x1 - this.bb.x0);
    this.scale = W / (this.bb.x1 - this.bb.x0);
    const dpr = Math.min(2, devicePixelRatio);
    this.miniBg = document.createElement('canvas');
    this.mini = document.createElement('canvas');
    for (const c of [this.miniBg, this.mini]) { c.width = W * dpr; c.height = W * ratio * dpr; Object.assign(c.style, { width: `${W}px`, height: `${W * ratio}px`, position: 'absolute', left: '6px', top: '6px', borderRadius: '6px' }); }
    const mapBox = div('cs-ui cs-panel', { position: 'fixed', right: '10px', bottom: touch ? '10px' : '10px', width: `${W + 12}px`, height: `${W * ratio + 32}px`, zIndex: '20' });
    if (touch) Object.assign(mapBox.style, { top: '58px', bottom: 'auto', opacity: '0.9' });
    const cap = div('', { position: 'absolute', left: '8px', bottom: '6px', right: '8px', font: `600 10px ${FONT}`, color: 'rgba(255,255,255,0.7)', display: 'flex', justifyContent: 'space-between' });
    cap.innerHTML = `<span>CAL STATE FULLERTON</span><span>N ↑</span>`;
    mapBox.append(this.miniBg, this.mini, cap);
    document.body.appendChild(mapBox);
    this.mini.style.cursor = 'crosshair';
    this.mini.onclick = (e) => {
      const r = this.mini.getBoundingClientRect();
      const x = this.bb.x0 + (e.clientX - r.left) / this.scale, z = this.bb.z0 + (e.clientY - r.top) / this.scale;
      const hit = buildings.find((b) => pointInPoly(x, z, b.ring));
      if (hit) this.goTo(hit); else explorer.teleport(x, z);
    };
    this.drawMiniBg(dpr);

    // ── "you are near" + help
    this.near = div('cs-ui cs-panel', { position: 'fixed', left: '50%', bottom: '14px', transform: 'translateX(-50%)', padding: '8px 14px', zIndex: '20', textAlign: 'center', maxWidth: 'calc(100vw - 280px)', display: 'none' });
    document.body.appendChild(this.near);
    if (!touch) {
      const help = div('cs-ui cs-panel', { position: 'fixed', left: '10px', bottom: '10px', padding: '8px 11px', zIndex: '20', fontSize: '11.5px', opacity: '0.9' });
      help.innerHTML = `<div><span class="cs-kbd">W</span><span class="cs-kbd">A</span><span class="cs-kbd">S</span><span class="cs-kbd">D</span> move · <span class="cs-kbd">Shift</span> run · mouse look</div>
        <div><span class="cs-kbd">1</span> walk <span class="cs-kbd">2</span> fly <span class="cs-kbd">3</span> overview · <span class="cs-kbd">Space</span>/<span class="cs-kbd">C</span> up/down (fly)</div>
        <div><span class="cs-kbd">T</span> time of day · <span class="cs-kbd">L</span> labels · <span class="cs-kbd">F</span> directory · <span class="cs-kbd">Esc</span> free mouse</div>`;
      document.body.appendChild(help);
      window.addEventListener('keydown', (e) => {
        if ((e.target as HTMLElement)?.tagName === 'INPUT') { if (e.code === 'Escape') (e.target as HTMLElement).blur(); return; }
        if (e.code === 'Digit1') h.setMode('walk');
        else if (e.code === 'Digit2') h.setMode('fly');
        else if (e.code === 'Digit3') h.setMode('overview');
        else if (e.code === 'KeyL') lblBtn.click();
        else if (e.code === 'KeyF') { e.preventDefault(); dirBtn.click(); }
        else if (e.code === 'KeyT') {
          const order: TimeOfDay[] = ['day', 'golden', 'night'];
          const cur = [...this.timeBtns].find(([, b]) => b.classList.contains('on'))?.[0] ?? 'day';
          h.setTime(order[(order.indexOf(cur) + 1) % 3]);
        }
      });
    } else {
      this.touchStick();
    }

    // ── floating labels (one per distinct building name)
    for (const b of unique) {
      const el = div('cs-label', { display: 'none' });
      el.textContent = b.code ? `${b.name.replace(/\s*\(.*\)$/, '')} · ${b.code}` : b.name.replace(/\s*\(.*\)$/, '');
      el.onclick = () => this.goTo(b);
      document.body.appendChild(el);
      const [cx, cz] = centroid(b.ring);
      this.labels.push({ el, pos: new THREE.Vector3(cx, b.height + 4, cz), b, w: 0 });
    }
  }

  setMode(m: ExploreMode): void { for (const [k, b] of this.modeBtns) b.classList.toggle('on', k === m); }
  setTime(t: TimeOfDay): void { for (const [k, b] of this.timeBtns) b.classList.toggle('on', k === t); }

  goTo(b: Building): void {
    if (this.explorer.mode === 'overview') this.explorer.teleport(b.entrance.x, b.entrance.z);
    else this.explorer.teleport(b.entrance.x, b.entrance.z, b.entrance.yaw);
    this.flash(b);
  }

  private flashUntil = 0;
  private flash(b: Building): void {
    this.near.style.display = 'block';
    this.near.innerHTML = `<div style="font-weight:700;font-size:15px">${esc(b.name)}${b.code ? ` <span style="color:${ORANGE}">${esc(b.code)}</span>` : ''}</div>${b.info ? `<div style="opacity:.85;margin-top:2px">${esc(b.info)}</div>` : ''}<div style="opacity:.6;font-size:11px;margin-top:2px">${b.levels} storeys · ${b.height.toFixed(0)} m tall</div>`;
    this.flashUntil = performance.now() + 6000;
  }

  update(camera: THREE.PerspectiveCamera): void {
    // minimap marker
    const ctx = this.mini.getContext('2d')!;
    const dpr = this.mini.width / parseFloat(this.mini.style.width);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this.mini.width, this.mini.height);
    const p = this.explorer.planar;
    const mx = (p.x - this.bb.x0) * this.scale, my = (p.z - this.bb.z0) * this.scale;
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(-p.yaw);
    ctx.fillStyle = ORANGE; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5.5, 6); ctx.lineTo(0, 3); ctx.lineTo(-5.5, 6); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();

    // nearest building readout (walk / fly)
    if (performance.now() > this.flashUntil) {
      if (this.explorer.mode === 'overview') this.near.style.display = 'none';
      else {
        let best: Building | null = null, bd = 25;
        for (const b of this.buildings) { const d = distToPoly(p.x, p.z, b.ring); if (d < bd) { bd = d; best = b; } }
        if (best && !/Off-campus/.test(best.name)) {
          this.near.style.display = 'block';
          this.near.innerHTML = `<span style="opacity:.7">Near</span> <b>${esc(best.name)}</b>${best.code ? ` <span style="color:${ORANGE};font-weight:700">${esc(best.code)}</span>` : ''}`;
        } else this.near.style.display = 'none';
      }
    }

    // labels: nearest first, skip any that would overlap one already placed
    const w = innerWidth, h = innerHeight;
    const showAll = this.explorer.mode !== 'walk';
    const placed: { x0: number; y0: number; x1: number; y1: number }[] = [];
    const cand = this.labels.map((L) => ({ L, dist: camera.position.distanceTo(L.pos) })).sort((a, b) => a.dist - b.dist);
    for (const { L, dist } of cand) {
      const hide = () => { L.el.style.display = 'none'; };
      if (!this.labelsOn || dist > (showAll ? 1400 : 140)) { hide(); continue; }
      this.v.copy(L.pos).project(camera);
      if (this.v.z > 1 || Math.abs(this.v.x) > 1.05 || Math.abs(this.v.y) > 1.05) { hide(); continue; }
      const x = ((this.v.x + 1) / 2) * w, y = ((1 - this.v.y) / 2) * h;
      const lw = (L.w ||= Math.max(60, L.el.textContent!.length * 6.4 + 16)), lh = 22;
      const box = { x0: x - lw / 2 - 3, y0: y - lh - 2, x1: x + lw / 2 + 3, y1: y + 2 };
      if (placed.some((p) => box.x0 < p.x1 && box.x1 > p.x0 && box.y0 < p.y1 && box.y1 > p.y0)) { hide(); continue; }
      placed.push(box);
      L.el.style.display = 'block';
      L.el.style.left = `${x}px`;
      L.el.style.top = `${y}px`;
      L.el.style.opacity = String(THREE.MathUtils.clamp(1.6 - dist / (showAll ? 900 : 120), 0.35, 1));
    }
  }

  private drawMiniBg(dpr: number): void {
    const ctx = this.miniBg.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const s = this.scale;
    const P = (p: Pt) => [(p[0] - this.bb.x0) * s, (p[1] - this.bb.z0) * s] as const;
    const poly = (r: Pt[]) => { ctx.beginPath(); r.forEach((p, i) => { const [x, y] = P(p); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath(); };
    ctx.fillStyle = '#c9c4ae'; ctx.fillRect(0, 0, this.miniBg.width, this.miniBg.height);
    for (const c of this.data.campus) { poly(c); ctx.fillStyle = '#9cbf7a'; ctx.fill(); }
    const fills: Record<string, string> = { parking: '#a9a9a9', water: '#6fa8c8', pool: '#6fc0e0', plaza: '#d9c2a4', track: '#c0614f', garden: '#7fae64', wood: '#5d8f4d', grass: '#a3c785', orchard: '#86a85f' };
    for (const a of this.data.areas) {
      poly(a.outer);
      ctx.fillStyle = a.kind.startsWith('pitch') ? '#5fa352' : fills[a.kind] ?? '#b5c79a';
      ctx.fill();
    }
    for (const l of this.data.lines) {
      const k = l.kind.replace('hw:', '');
      const road = ['motorway', 'primary', 'secondary', 'tertiary', 'residential', 'service'].includes(k);
      ctx.strokeStyle = k === 'motorway' ? '#e8a54a' : road ? '#ffffff' : '#efe6d6';
      ctx.lineWidth = Math.max(road ? 1.4 : 0.8, (l.width ?? (road ? 10 : 4)) * s);
      ctx.beginPath(); l.pts.forEach((p, i) => { const [x, y] = P(p); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();
    }
    for (const b of this.buildings) { poly(b.ring); ctx.fillStyle = /Off-campus/.test(b.name) ? '#8d8a82' : NAVY; ctx.fill(); }
  }

  private touchStick(): void {
    const ring = div('', { position: 'fixed', width: '120px', height: '120px', marginLeft: '-60px', marginTop: '-60px', borderRadius: '50%', border: '1.5px solid rgba(255,255,255,0.4)', background: 'rgba(255,255,255,0.08)', pointerEvents: 'none', display: 'none', zIndex: '19' });
    const knob = div('', { position: 'fixed', width: '48px', height: '48px', marginLeft: '-24px', marginTop: '-24px', borderRadius: '50%', background: 'rgba(255,127,42,0.75)', pointerEvents: 'none', display: 'none', zIndex: '19' });
    document.body.append(ring, knob);
    const canvas = document.querySelector('canvas')!;
    const tracks = new Map<number, { kind: 'stick' | 'look'; x0: number; y0: number; x: number; y: number }>();
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') return;
      const kind = e.clientX < innerWidth * 0.45 && this.explorer.mode !== 'overview' ? 'stick' : 'look';
      if (kind === 'stick' && [...tracks.values()].some((t) => t.kind === 'stick')) return;
      tracks.set(e.pointerId, { kind, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY });
      if (kind === 'stick') { for (const el of [ring, knob]) { el.style.display = 'block'; el.style.left = `${e.clientX}px`; el.style.top = `${e.clientY}px`; } }
    });
    canvas.addEventListener('pointermove', (e) => {
      const t = tracks.get(e.pointerId);
      if (!t) return;
      if (t.kind === 'look' && this.explorer.mode !== 'overview') this.explorer.look((e.clientX - t.x) * 0.005, (e.clientY - t.y) * 0.005);
      t.x = e.clientX; t.y = e.clientY;
      if (t.kind === 'stick') {
        let dx = t.x - t.x0, dy = t.y - t.y0;
        const l = Math.hypot(dx, dy);
        if (l > 55) { dx *= 55 / l; dy *= 55 / l; }
        this.explorer.stick.x = dx / 55; this.explorer.stick.y = dy / 55;
        knob.style.left = `${t.x0 + dx}px`; knob.style.top = `${t.y0 + dy}px`;
      }
    });
    const end = (e: PointerEvent) => {
      const t = tracks.get(e.pointerId);
      if (!t) return;
      tracks.delete(e.pointerId);
      if (t.kind === 'stick') { this.explorer.stick.x = this.explorer.stick.y = 0; ring.style.display = knob.style.display = 'none'; }
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }
}

/** Title card; resolves when the visitor clicks Enter. */
export function titleCard(attribution: string, approximate: boolean): Promise<void> {
  return new Promise((resolve) => {
    const card = div('cs-ui', { position: 'fixed', inset: '0', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: '50', background: 'radial-gradient(ellipse at center, rgba(15,39,71,0.55), rgba(5,10,20,0.88))' });
    const inner = div('cs-panel', { padding: '28px 32px', maxWidth: '520px', margin: '16px', textAlign: 'center' });
    inner.innerHTML = `
      <div style="font:700 12px ${FONT};letter-spacing:.25em;color:${ORANGE}">TITANS · EST. 1957</div>
      <div style="font:800 30px ${FONT};margin:6px 0 2px;color:#fff">California State University, Fullerton</div>
      <div style="opacity:.8;margin-bottom:16px">Explore the 241-acre campus in 3D — walk the Quad, fly over Titan Stadium, find any building.</div>
      <button class="cs-btn on" style="font-size:15px;padding:10px 26px">Enter campus</button>
      <div style="opacity:.55;font-size:11px;margin-top:14px">${esc(attribution)}${approximate ? '<br>Layout reconstructed by hand: positions are approximate.' : ''}</div>`;
    card.appendChild(inner);
    document.body.appendChild(card);
    inner.querySelector('button')!.addEventListener('click', () => { card.remove(); resolve(); });
  });
}

function div(cls: string, style: Partial<CSSStyleDeclaration>): HTMLDivElement {
  const d = document.createElement('div');
  if (cls) d.className = cls;
  Object.assign(d.style, style);
  return d;
}
function btn(label: string, fn: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.className = 'cs-btn'; b.textContent = label;
  b.addEventListener('click', (e) => { e.stopPropagation(); fn(); (e.currentTarget as HTMLElement).blur(); });
  return b;
}
function esc(s: string): string { return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!); }
function dedupe(bs: Building[]): Building[] {
  const seen = new Set<string>();
  return bs
    .filter((b) => b.name && !/^Campus building$|Off-campus|Grandstand|Press Box/.test(b.name))
    .filter((b) => (seen.has(b.name) ? false : (seen.add(b.name), true)))
    .sort((a, b) => a.name.localeCompare(b.name));
}
