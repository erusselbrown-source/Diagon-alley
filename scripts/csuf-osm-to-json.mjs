#!/usr/bin/env node
/**
 * Convert an Overpass `out body geom` dump of the Cal State Fullerton campus into the
 * compact, offline `src/csuf/data/campus.json` the 3D scene reads.
 *
 *   node scripts/csuf-osm-to-json.mjs raw-overpass.json src/csuf/data/campus.json
 *
 * Map data © OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright).
 *
 * Projection: local tangent plane around ORIGIN, metres. +X = east, +Z = south
 * (so a camera looking down -Z faces north). Coordinates rounded to 0.1 m.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const [, , inPath, outPath] = process.argv;
const raw = JSON.parse(readFileSync(inPath, 'utf8'));

const ORIGIN = { lat: 33.8823, lon: -117.8851 };
const KX = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);
const KZ = 110574;
const r1 = (v) => Math.round(v * 10) / 10;
const proj = (p) => [r1((p.lon - ORIGIN.lon) * KX), r1(-(p.lat - ORIGIN.lat) * KZ)];

/** Drop the closing duplicate vertex and consecutive duplicates. */
function ring(geom) {
  const pts = geom.map(proj);
  const out = [];
  for (const p of pts) {
    const q = out[out.length - 1];
    if (!q || q[0] !== p[0] || q[1] !== p[1]) out.push(p);
  }
  if (out.length > 1) {
    const a = out[0], b = out[out.length - 1];
    if (a[0] === b[0] && a[1] === b[1]) out.pop();
  }
  return out;
}

/** Stitch multipolygon member ways into closed rings. */
function stitch(ways) {
  const segs = ways.map((w) => w.map(proj));
  const rings = [];
  const key = (p) => `${p[0]},${p[1]}`;
  while (segs.length) {
    let cur = segs.shift();
    let guard = 0;
    while (key(cur[0]) !== key(cur[cur.length - 1]) && guard++ < 1000) {
      const end = key(cur[cur.length - 1]);
      const i = segs.findIndex((s) => key(s[0]) === end || key(s[s.length - 1]) === end);
      if (i < 0) break;
      let s = segs.splice(i, 1)[0];
      if (key(s[0]) !== end) s = s.slice().reverse();
      cur = cur.concat(s.slice(1));
    }
    const r = cur.slice();
    if (r.length > 1 && key(r[0]) === key(r[r.length - 1])) r.pop();
    if (r.length >= 3) rings.push(r);
  }
  return rings;
}

function num(v) {
  if (v == null) return undefined;
  const n = parseFloat(String(v).replace(/[^0-9.\-]/g, ''));
  return Number.isFinite(n) ? n : undefined;
}

const out = {
  attribution: 'Map data © OpenStreetMap contributors (ODbL). Heights/details hand-tuned.',
  origin: ORIGIN,
  campus: [],      // amenity=university outline(s)
  buildings: [],   // { id, name, ref, kind, levels, height, minHeight, roofShape, outer, holes }
  areas: [],       // { kind, outer, holes, tags }
  lines: [],       // { kind, width?, name?, pts, layer?, bridge?, tunnel? }
  trees: [],       // [x, z]
  pois: [],        // { kind, name, at }
};

const isArea = (t) =>
  t.building || t['building:part'] || t.landuse || t.leisure || t.natural === 'water' || t.natural === 'wood' ||
  t.natural === 'scrub' || t.natural === 'grassland' || t.amenity === 'parking' || t.amenity === 'university' ||
  t.area === 'yes' || t['area:highway'] || t.water || t.amenity === 'fountain' || t.place === 'square' || t.surface && t.highway === 'pedestrian' && t.area === 'yes';

function areaKind(t) {
  if (t.amenity === 'university') return 'campus';
  if (t.amenity === 'parking' && t.parking !== 'multi-storey') return 'parking';
  if (t.leisure === 'pitch') return `pitch:${t.sport || 'generic'}`;
  if (t.leisure === 'track') return 'track';
  if (t.leisure === 'stadium') return 'stadium';
  if (t.leisure === 'garden') return 'garden';
  if (t.leisure === 'park') return 'park';
  if (t.leisure === 'swimming_pool') return 'pool';
  if (t.natural === 'water' || t.water || t.landuse === 'reservoir' || t.landuse === 'basin' || t.amenity === 'fountain') return 'water';
  if (t.natural === 'wood' || t.landuse === 'forest' || t.natural === 'scrub') return 'wood';
  if (t.landuse === 'grass' || t.natural === 'grassland' || t.landuse === 'meadow' || t.landuse === 'recreation_ground' || t.leisure === 'common') return 'grass';
  if (t.landuse === 'orchard' || t.landuse === 'farmland' || t.landuse === 'allotments') return 'orchard';
  if (t.highway === 'pedestrian' || t['area:highway'] || t.place === 'square') return 'plaza';
  if (t.landuse) return `landuse:${t.landuse}`;
  return null;
}

function addBuilding(el, outer, holes) {
  const t = el.tags || {};
  if (outer.length < 3) return;
  out.buildings.push({
    id: `${el.type[0]}${el.id}`,
    name: t.name || t['name:en'] || undefined,
    ref: t.ref || undefined,
    kind: t.building || (t['building:part'] ? `part:${t['building:part']}` : 'yes'),
    part: !!t['building:part'] || undefined,
    levels: num(t['building:levels']),
    height: num(t.height),
    minHeight: num(t.min_height),
    minLevel: num(t['building:min_level']),
    roofShape: t['roof:shape'] || undefined,
    material: t['building:material'] || t['building:facade:material'] || undefined,
    colour: t['building:colour'] || undefined,
    parking: t.parking || (t.amenity === 'parking' ? 'yes' : undefined),
    amenity: t.amenity || undefined,
    leisure: t.leisure || undefined,
    power: t.power || undefined,
    outer,
    holes: holes.length ? holes : undefined,
  });
}

for (const el of raw.elements) {
  const t = el.tags || {};
  if (el.type === 'node') {
    const at = proj(el);
    if (t.natural === 'tree') out.trees.push(at);
    else if (t.amenity && t.name) out.pois.push({ kind: t.amenity, name: t.name, at });
    continue;
  }
  if (el.type === 'way' && el.geometry) {
    const closed = el.nodes && el.nodes[0] === el.nodes[el.nodes.length - 1];
    if (closed && (t.building || t['building:part'])) { addBuilding(el, ring(el.geometry), []); continue; }
    if (closed && isArea(t)) {
      const kind = areaKind(t);
      if (kind === 'campus') { out.campus.push(ring(el.geometry)); continue; }
      if (kind) { out.areas.push({ kind, name: t.name, sport: t.sport, surface: t.surface, outer: ring(el.geometry) }); continue; }
    }
    if (t.highway || t.railway || t.barrier || t.natural === 'tree_row' || t.waterway || t.man_made === 'bridge') {
      const kind = t.highway ? `hw:${t.highway}` : t.railway ? `rail:${t.railway}` : t.barrier ? `barrier:${t.barrier}` : t.waterway ? `water:${t.waterway}` : t.natural === 'tree_row' ? 'tree_row' : 'bridge';
      out.lines.push({
        kind,
        name: t.name || undefined,
        width: num(t.width),
        lanes: num(t.lanes),
        oneway: t.oneway === 'yes' || undefined,
        footway: t.footway || undefined,
        service: t.service || undefined,
        surface: t.surface || undefined,
        layer: num(t.layer),
        bridge: t.bridge && t.bridge !== 'no' ? true : undefined,
        tunnel: t.tunnel && t.tunnel !== 'no' ? true : undefined,
        pts: el.geometry.map(proj),
        closed: closed || undefined,
      });
    }
    continue;
  }
  if (el.type === 'relation' && el.members) {
    const outers = el.members.filter((m) => m.type === 'way' && m.role !== 'inner' && m.geometry).map((m) => m.geometry);
    const inners = el.members.filter((m) => m.type === 'way' && m.role === 'inner' && m.geometry).map((m) => m.geometry);
    if (!outers.length) continue;
    const oRings = stitch(outers);
    const iRings = stitch(inners);
    if (t.building || t['building:part']) {
      for (const o of oRings) addBuilding(el, o, iRings);
      continue;
    }
    const kind = areaKind(t);
    if (kind === 'campus') { out.campus.push(...oRings); continue; }
    if (kind) for (const o of oRings) out.areas.push({ kind, name: t.name, sport: t.sport, outer: o, holes: iRings.length ? iRings : undefined });
  }
}

writeFileSync(outPath, JSON.stringify(out));
const c = (k) => out[k].length;
console.log(`buildings ${c('buildings')} areas ${c('areas')} lines ${c('lines')} trees ${c('trees')} pois ${c('pois')} campus ${c('campus')}`);
