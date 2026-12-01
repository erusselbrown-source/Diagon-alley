import * as THREE from 'three';
import type { Building } from './buildings';
import { InstanceBatch, UNIT_BOX } from './geom';

/**
 * Building identification: brushed-aluminium lettering on each named facade and
 * a navy CSUF monument sign (name + building code) out front. All text lives in
 * one canvas atlas so every sign on campus is two draw calls.
 */
export function buildSigns(buildings: Building[]): THREE.Group {
  const group = new THREE.Group();
  group.name = 'signs';

  // one entry per distinct name (Visual Arts A/B… keep their own), skip anonymous / off-campus blocks
  const named = buildings.filter((b) => b.name && !/^Campus building|Off-campus|Grandstand|Press Box/.test(b.name));
  const seen = new Set<string>();
  const list = named.filter((b) => (seen.has(b.name) ? false : (seen.add(b.name), true)));
  if (!list.length) return group;

  const CELL_W = 1024, CELL_H = 96, COLS = 2;
  const rows = Math.ceil(list.length / COLS) * 2; // facade row + monument row per entry
  const canvas = document.createElement('canvas');
  canvas.width = CELL_W * COLS;
  canvas.height = THREE.MathUtils.ceilPowerOfTwo(rows * CELL_H);
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const facadeGeo: THREE.BufferGeometry[] = [];
  const monumentGeo: THREE.BufferGeometry[] = [];
  const stone = new InstanceBatch(UNIT_BOX, new THREE.MeshStandardMaterial({ color: 0x0f2747, roughness: 0.55, metalness: 0.2 }), { castShadow: true, name: 'monuments' });
  const base = new InstanceBatch(UNIT_BOX, new THREE.MeshStandardMaterial({ color: 0xbdb7ab, roughness: 0.9 }), { name: 'monument-bases' });

  list.forEach((b, i) => {
    const col = i % COLS, row = Math.floor(i / COLS) * 2;
    // facade lettering (transparent bg)
    const fx = col * CELL_W, fy = row * CELL_H;
    ctx.font = '600 58px "Helvetica Neue", Arial, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    const label = b.name.replace(/\s*\(.*\)$/, '');
    const fw = Math.min(CELL_W - 20, ctx.measureText(label.toUpperCase()).width + 20);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillText(label.toUpperCase(), fx + CELL_W / 2 + 2, fy + CELL_H / 2 + 3, CELL_W - 30);
    ctx.fillStyle = '#e9ecef';
    ctx.fillText(label.toUpperCase(), fx + CELL_W / 2, fy + CELL_H / 2, CELL_W - 30);
    // monument face: navy panel, white name, orange code
    const my = (row + 1) * CELL_H;
    ctx.fillStyle = '#0f2747';
    ctx.fillRect(fx, my, CELL_W, CELL_H);
    ctx.fillStyle = '#ff7f2a';
    ctx.fillRect(fx, my + CELL_H - 10, CELL_W, 10);
    ctx.font = '600 44px "Helvetica Neue", Arial, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(label, fx + 24, my + CELL_H / 2 - 4, CELL_W - (b.code ? 220 : 48));
    if (b.code) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ff9a4a';
      ctx.fillText(b.code, fx + CELL_W - 24, my + CELL_H / 2 - 4);
    }

    const u0 = col / COLS, u1 = (col + 1) / COLS;
    const vF0 = 1 - (row + 1) * CELL_H / canvas.height, vF1 = 1 - row * CELL_H / canvas.height;
    const vM0 = 1 - (row + 2) * CELL_H / canvas.height, vM1 = 1 - (row + 1) * CELL_H / canvas.height;

    // facade lettering on the entrance (longest) edge
    if (b.style !== 'house') {
      const { x, z, yaw } = b.entrance;
      // entrance point is 9 m out; the wall is 9 m back along -normal
      const nx = Math.sin(yaw), nz = Math.cos(yaw);
      // walk back from the entrance to the wall it faces
      let wd = 9;
      for (let k = 0; k < b.ring.length; k++) {
        const p = b.ring[k], q = b.ring[(k + 1) % b.ring.length];
        const ex = q[0] - p[0], ez = q[1] - p[1], el = Math.hypot(ex, ez) || 1;
        const enx = ez / el, enz = -ex / el;
        if (enx * nx + enz * nz < 0.99) continue;
        const d = (x - p[0]) * enx + (z - p[1]) * enz;
        const t = ((x - p[0]) * ex + (z - p[1]) * ez) / (el * el);
        if (d > 0 && t > 0 && t < 1) { wd = d; break; }
      }
      const wx = x - nx * wd, wz = z - nz * wd;
      const garage = b.style === 'garage';
      const out = garage ? 0.35 : b.style === 'brutalist' ? 0.8 : b.style === 'finned' ? 0.75 : b.style === 'glass' ? 0.6 : 0.3;
      const y = garage ? b.height - 0.55 : Math.min(b.base + b.floorH + 0.5, b.height - 1.2);
      // quad spans the whole atlas cell (text centred); clamp so the inked text fits the wall
      let h = garage ? 1.2 : 1.5;
      const longest = Math.max(...b.ring.map((p, k) => { const q = b.ring[(k + 1) % b.ring.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]); }));
      const inked = (fw / CELL_W) * h * (CELL_W / CELL_H);
      if (inked > longest * 0.85) h *= (longest * 0.85) / inked;
      facadeGeo.push(quad(wx + nx * out, y, wz + nz * out, yaw, h * (CELL_W / CELL_H), h, u0, u1, vF0, vF1));
    }
    // monument sign beside the entrance walk
    const { x, z, yaw } = b.entrance;
    const sx = x + Math.cos(yaw) * 5 - Math.sin(yaw) * 3, sz = z - Math.sin(yaw) * 5 - Math.cos(yaw) * 3;
    stone.add(sx, 0.75, sz, yaw, 3.2, 0.9, 0.35);
    base.add(sx, 0.15, sz, yaw, 3.5, 0.3, 0.55);
    for (const side of [1, -1]) {
      const r = side > 0 ? yaw : yaw + Math.PI;
      monumentGeo.push(quad(sx + Math.sin(r) * 0.18, 0.75, sz + Math.cos(r) * 0.18, r, 3.2, 0.3, u0, u1, vM0, vM1));
    }
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const merge = (gs: THREE.BufferGeometry[], mat: THREE.Material) => {
    if (!gs.length) return;
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
    for (const g of gs) {
      const off = pos.length / 3;
      pos.push(...(g.getAttribute('position').array as Float32Array));
      nor.push(...(g.getAttribute('normal').array as Float32Array));
      uv.push(...(g.getAttribute('uv').array as Float32Array));
      idx.push(...Array.from(g.getIndex()!.array, (v) => v + off));
    }
    const m = new THREE.BufferGeometry();
    m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    m.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    m.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    m.setIndex(idx);
    group.add(new THREE.Mesh(m, mat));
  };
  merge(facadeGeo, new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.35, roughness: 0.35, metalness: 0.6, depthWrite: false }));
  merge(monumentGeo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  for (const b of [stone, base]) { const m = b.build(); if (m) group.add(m); }
  return group;
}

/** Vertical quad centred at (x, y, z) facing direction yaw (normal = (sin yaw, 0, cos yaw)). */
function quad(x: number, y: number, z: number, yaw: number, w: number, h: number, u0: number, u1: number, v0: number, v1: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) ? u1 : u0, uv.getY(i) ? v1 : v0);
  g.rotateY(yaw);
  g.translate(x, y, z);
  return g;
}
