"""
Diagon Alley Blender kit (headless, bpy 5.x).

Builds building EXTERIORS as real modelled geometry (bevelled, moulded, recessed),
exported as GLB for the game. Textures are NOT authored here: every mesh carries a
material *name* that the game maps onto its procedural material library, and UVs are
world-projected in metres (the game rescales them by each recipe's worldSize).

Coordinate convention (Blender, Z up): facade along X, centred on x = 0; the street is
toward -Y (the exporter turns Blender -Y into game +Z); ground (pavement) at z = 0.
The front face of the facade wall is the plane y = 0; the building runs back to +Y.

Anchors are EMPTIES with custom properties (exported as glTF extras):
  door.N     at the doorway centre on the facade plane, threshold level z = 0
             props: width, height, floor, transom, openable, glazed, fanlight, recess
  display.N  on the display floor (centre, glazing-bottom height) behind the glass
             props: halfWidth, depth, interiorDepth, height, theme
  fascia.N   centre of a lettering panel (a plane with material 'lettering:N')
  hang.N     hanging-sign bracket root           props: arm, width, height, text, sub
  smoke.N    chimney flue top
  lamp.N     a warm light source                 props: color, intensity, distance
"""
from __future__ import annotations

import math
import random
from dataclasses import dataclass, field

import bpy  # noqa: F401  (must precede bmesh)
import bmesh
from mathutils import Matrix, Vector

# ---------------------------------------------------------------------------
# Scene / material helpers
# ---------------------------------------------------------------------------

# Optional economy knobs for box() bevels (None / 0 = original behaviour). A building script may
# set them to save polygons; reset_scene() restores the defaults before every build.
BOX_SEGMENTS: int | None = None   # force this many bevel segments on every bevelled box()
MIN_BEVEL: float = 0.0            # bevels smaller than this are skipped (plain box)


def reset_scene() -> None:
    global BOX_SEGMENTS, MIN_BEVEL
    BOX_SEGMENTS, MIN_BEVEL = None, 0.0
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for c in (bpy.data.meshes, bpy.data.materials, bpy.data.curves, bpy.data.objects):
        for b in list(c):
            c.remove(b)


def mat(name: str) -> bpy.types.Material:
    """A placeholder material whose NAME the game maps to a procedural material.

    Names: a library id ('brick', 'oak', 'paint-emerald', 'slate-tile', 'iron', 'brass',
    'sandstone', 'plaster', 'marble', 'copper', 'glass-shop'), 'tint:<id>:<#hex>',
    'glow:<#hex>:<intensity>', 'lettering:<N>', 'interior:<#hex>'.
    """
    m = bpy.data.materials.get(name)
    if m is None:
        m = bpy.data.materials.new(name)
        # a rough preview colour so .blend files read sensibly when opened in Blender
        m.diffuse_color = _preview_colour(name)
    return m


def _preview_colour(name: str):
    if name.startswith('tint:') or name.startswith('glow:') or name.startswith('interior:'):
        h = name.split(':')[2 if name.startswith('tint:') else 1]
        try:
            return tuple(int(h.lstrip('#')[i:i + 2], 16) / 255 for i in (0, 2, 4)) + (1,)
        except ValueError:
            pass
    table = {
        'brick': (0.45, 0.2, 0.15), 'oak': (0.35, 0.22, 0.12), 'plaster': (0.9, 0.85, 0.72),
        'slate-tile': (0.22, 0.24, 0.28), 'iron': (0.08, 0.08, 0.09), 'brass': (0.8, 0.6, 0.25),
        'sandstone': (0.8, 0.7, 0.5), 'glass-shop': (0.6, 0.75, 0.8), 'copper': (0.3, 0.55, 0.45),
        'marble': (0.9, 0.9, 0.88),
    }
    for k, v in table.items():
        if name.startswith(k):
            return v + (1,)
    if name.startswith('paint-'):
        return (0.3, 0.4, 0.35, 1)
    return (0.6, 0.6, 0.6, 1)


def link(obj: bpy.types.Object, coll: bpy.types.Collection | None = None) -> bpy.types.Object:
    (coll or bpy.context.scene.collection).objects.link(obj)
    return obj


def new_obj(name: str, bm: bmesh.types.BMesh, material: str, coll=None) -> bpy.types.Object:
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat(material))
    return link(bpy.data.objects.new(name, me), coll)


def empty(name: str, loc, props: dict | None = None, coll=None) -> bpy.types.Object:
    e = bpy.data.objects.new(name, None)
    e.empty_display_type = 'ARROWS'
    e.empty_display_size = 0.25
    e.location = Vector(loc)
    kind, _, idx = name.partition('.')
    e['anchor'] = kind
    e['index'] = int(idx) if idx.isdigit() else 0
    e['label'] = name
    for k, v in (props or {}).items():
        e[k] = v
    return link(e, coll)


# ---------------------------------------------------------------------------
# Primitive builders (all bevel-friendly, all with real normals)
# ---------------------------------------------------------------------------

def box(name, size, loc, material, bevel=0.0, rot=(0, 0, 0), segments=2, coll=None):
    """Axis box of `size` (x, y, z) centred at `loc`, optionally bevelled."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if BOX_SEGMENTS is not None and bevel > 0:
        segments = BOX_SEGMENTS
    if bevel < MIN_BEVEL:
        bevel = 0.0
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(size) * 0.45), segments=segments,
                        profile=0.5, affect='EDGES', clamp_overlap=True)
    o = new_obj(name, bm, material, coll)
    o.location = Vector(loc)
    o.rotation_euler = rot
    return o


def cylinder(name, r, h, loc, material, segs=16, r2=None, rot=(0, 0, 0), coll=None, cap=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=cap, cap_tris=False, segments=segs, radius1=r, radius2=r if r2 is None else r2, depth=h)
    o = new_obj(name, bm, material, coll)
    o.location = Vector(loc)
    o.rotation_euler = rot
    return o


def lathe(name, profile, loc, material, segs=20, coll=None):
    """Revolve a (radius, z) profile around Z. Profile runs bottom → top."""
    bm = bmesh.new()
    rings = []
    for (r, z) in profile:
        ring = []
        for i in range(segs):
            a = 2 * math.pi * i / segs
            ring.append(bm.verts.new((r * math.cos(a), r * math.sin(a), z)))
        rings.append(ring)
    for j in range(len(rings) - 1):
        for i in range(segs):
            a, b = rings[j][i], rings[j][(i + 1) % segs]
            c, d = rings[j + 1][(i + 1) % segs], rings[j + 1][i]
            try:
                bm.faces.new((a, b, c, d))
            except ValueError:
                pass
    if profile[0][0] > 1e-4:
        bm.faces.new(list(reversed(rings[0])))
    if profile[-1][0] > 1e-4:
        bm.faces.new(rings[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = new_obj(name, bm, material, coll)
    o.location = Vector(loc)
    return o


def sweep(name, profile, path, material, closed=False, coll=None, twist_up=Vector((0, 0, 1))):
    """Sweep a 2D profile [(u, v)] along a 3D polyline `path`.

    u runs outward from the wall (−Y, toward the street), v runs up, in the plane
    perpendicular to the path. Used for cornices, string courses, architraves.
    """
    bm = bmesh.new()
    pts = [Vector(p) for p in path]
    n = len(pts)
    rings = []
    for i, p in enumerate(pts):
        if closed:
            t = (pts[(i + 1) % n] - pts[i - 1]).normalized()
        else:
            t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        up = twist_up if abs(t.dot(twist_up)) < 0.95 else Vector((0, -1, 0))
        side = t.cross(up).normalized()   # points outward (−Y for a path along +X with up +Z)
        upv = side.cross(t).normalized()
        # mitre: scale the profile across corners so mouldings meet cleanly
        k = 1.0
        if 0 < i < n - 1 or closed:
            a = (pts[i] - pts[i - 1]).normalized()
            b = (pts[(i + 1) % n] - pts[i]).normalized()
            cos_half = math.sqrt(max(1e-4, (1 + a.dot(b)) / 2))
            k = 1.0 / cos_half
            side = (a.cross(up).normalized() + b.cross(up).normalized()).normalized()
        rings.append([bm.verts.new(p + side * (u * k) + upv * v) for (u, v) in profile])
    m = len(profile)
    for j in range(n - 1 + (1 if closed else 0)):
        r0, r1 = rings[j], rings[(j + 1) % n]
        for i in range(m - 1):
            try:
                bm.faces.new((r0[i], r0[i + 1], r1[i + 1], r1[i]))
            except ValueError:
                pass
    if not closed:
        for ring in (rings[0], rings[-1]):
            if len(ring) >= 3:
                try:
                    bm.faces.new(ring)
                except ValueError:
                    pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return new_obj(name, bm, material, coll)


def tube(name, path, radius, material, segs=8, coll=None):
    prof = [(radius * math.cos(2 * math.pi * i / segs), radius * math.sin(2 * math.pi * i / segs)) for i in range(segs + 1)]
    return sweep(name, prof, path, material, coll=coll)


def bezier_path(p0, p1, p2, p3, n=16):
    out = []
    for i in range(n + 1):
        t = i / n
        a = (1 - t) ** 3; b = 3 * (1 - t) ** 2 * t; c = 3 * (1 - t) * t * t; d = t ** 3
        out.append(Vector(p0) * a + Vector(p1) * b + Vector(p2) * c + Vector(p3) * d)
    return out


# Moulding profiles (u = projection from wall, v = height), metres.
PROFILE = {
    'cornice': [(0, 0), (0.03, 0.0), (0.04, 0.03), (0.06, 0.05), (0.06, 0.08), (0.1, 0.1), (0.16, 0.13), (0.2, 0.16),
                (0.21, 0.19), (0.21, 0.22), (0, 0.22)],
    'string': [(0, 0), (0.04, 0.0), (0.06, 0.02), (0.06, 0.07), (0.035, 0.1), (0, 0.1)],
    'sill': [(0, -0.07), (0.09, -0.07), (0.1, -0.05), (0.1, 0.0), (0.0, 0.03)],
    'architrave': [(0, 0), (0.035, 0), (0.045, 0.012), (0.045, 0.05), (0.06, 0.06), (0.06, 0.1), (0, 0.1)],
    'fascia_top': [(0, 0), (0.05, 0), (0.08, 0.03), (0.08, 0.06), (0.14, 0.09), (0.18, 0.12), (0.18, 0.16), (0, 0.16)],
    'barge': [(0, -0.12), (0.035, -0.12), (0.035, 0.0), (0, 0.0)],
    'plinth': [(0, 0), (0.07, 0), (0.07, 0.28), (0.045, 0.32), (0.03, 0.35), (0, 0.35)],
}


# ---------------------------------------------------------------------------
# Walls with real openings
# ---------------------------------------------------------------------------

@dataclass
class Opening:
    x: float          # centre x
    z: float          # bottom z (relative to the wall's base)
    w: float
    h: float
    arch: str = 'flat'   # 'flat' | 'round' | 'segmental' | 'gothic'
    rise: float = 0.0    # arch rise for segmental/gothic


def _opening_outline(o: Opening, steps=14):
    """2D outline (x, z) of an opening, counter-clockwise."""
    x0, x1 = o.x - o.w / 2, o.x + o.w / 2
    z0, z1 = o.z, o.z + o.h
    if o.arch == 'flat':
        return [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]
    pts = [(x0, z0), (x1, z0)]
    if o.arch == 'round':
        r = o.w / 2
        spring = z1 - r
        pts.append((x1, spring))
        for i in range(1, steps):
            a = math.pi * i / steps
            pts.append((o.x + r * math.cos(a), spring + r * math.sin(a)))
        pts.append((x0, spring))
    elif o.arch == 'segmental':
        rise = o.rise or o.w * 0.18
        spring = z1 - rise
        r = (o.w ** 2 / 4 + rise ** 2) / (2 * rise)
        cz = z1 - r
        half = math.asin((o.w / 2) / r)
        pts.append((x1, spring))
        for i in range(1, steps):
            a = math.pi / 2 - half + 2 * half * i / steps
            pts.append((o.x + r * math.cos(a), cz + r * math.sin(a)))
        pts.append((x0, spring))
    else:  # gothic: two-centred pointed arch, radius = rise or 0.8·w (≥ w/2)
        r = max(o.w / 2 + 1e-3, o.rise or o.w * 0.8)
        apex = math.sqrt(r * r - (r - o.w / 2) ** 2)
        spring = z1 - apex
        pts.append((x1, spring))
        cxr, cxl = x1 - r, x0 + r
        a_end = math.acos(max(-1.0, min(1.0, (o.x - cxr) / r)))
        for i in range(1, steps // 2 + 1):
            a = a_end * i / (steps // 2)
            pts.append((cxr + r * math.cos(a), spring + r * math.sin(a)))
        b0 = math.acos(max(-1.0, min(1.0, (o.x - cxl) / r)))
        for i in range(1, steps // 2):
            b = b0 + (math.pi - b0) * i / (steps // 2)
            pts.append((cxl + r * math.cos(b), spring + r * math.sin(b)))
        pts.append((x0, spring))
    return pts


def wall(name, width, height, thickness, material, openings=(), base=0.0, x0=None, coll=None, reveal_material=None):
    """A facade slab in the XZ plane (front face at y = 0, back at y = thickness) with
    openings cut clean through (real reveals). Built by extruding a polygon-with-holes."""
    x0 = -width / 2 if x0 is None else x0
    bm = bmesh.new()
    # Outer rectangle + hole outlines → triangulated front face via bmesh's polygon fill.
    outer = [(x0, base), (x0 + width, base), (x0 + width, base + height), (x0, base + height)]
    loops = [outer] + [[(x, base + z) for (x, z) in _opening_outline(o)] for o in openings]
    edges = []
    for loop in loops:
        vs = [bm.verts.new((x, 0.0, z)) for (x, z) in loop]
        for i in range(len(vs)):
            edges.append(bm.edges.new((vs[i], vs[(i + 1) % len(vs)])))
    res = bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=edges, normal=Vector((0, -1, 0)))
    faces = [f for f in res['geom'] if isinstance(f, bmesh.types.BMFace)]
    # Keep only faces outside the holes (triangle_fill fills holes too).
    holes = [_opening_outline(o) for o in openings]
    def inside(px, pz, poly):
        c = False
        j = len(poly) - 1
        for i in range(len(poly)):
            xi, zi = poly[i]; xj, zj = poly[j]
            if ((zi > pz) != (zj > pz)) and (px < (xj - xi) * (pz - zi) / ((zj - zi) or 1e-9) + xi):
                c = not c
            j = i
        return c
    kill = []
    for f in faces:
        cx = sum(v.co.x for v in f.verts) / len(f.verts)
        cz = sum(v.co.z for v in f.verts) / len(f.verts) - base
        if any(inside(cx, cz, h) for h in holes):
            kill.append(f)
    bmesh.ops.delete(bm, geom=kill, context='FACES_ONLY')
    for f in bm.faces:
        if f.normal.y > 0:
            f.normal_flip()
    # Extrude back to give thickness and reveal faces.
    front = list(bm.faces)
    ext = bmesh.ops.extrude_face_region(bm, geom=front)
    moved = [v for v in ext['geom'] if isinstance(v, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=Vector((0, thickness, 0)), verts=moved)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return new_obj(name, bm, material, coll)


# ---------------------------------------------------------------------------
# Joinery: window frames, sashes, bays
# ---------------------------------------------------------------------------

def window_joinery(prefix, o: Opening, frame_mat, glass_mat='glass-shop', recess=0.12, cols=2, rows=3, bar=0.035,
                   frame=0.07, sill=True, sill_mat='sandstone', architrave_mat=None, base=0.0, coll=None, glass=True,
                   lintel_mat=None, keystone=False):
    """Frame, glazing bars, glass, sill and (optionally) an architrave or lintel inside a wall opening."""
    objs = []
    y = recess
    pts = _opening_outline(o)
    path = [Vector((x, y, base + z)) for (x, z) in pts] + [Vector((pts[0][0], y, base + pts[0][1]))]
    # frame: a square-section sweep round the opening, inset by the frame width
    fprof = [(-frame * 0.5, 0), (0.0, 0), (0.0, frame), (-frame * 0.5, frame)]
    fr = sweep(f'{prefix}-frame', [(0.0, 0.0), (0.0, -frame), (0.05, -frame), (0.05, 0.0)], [Vector((p.x, y, p.z)) for p in path],
               frame_mat, coll=coll)
    objs.append(fr)
    x0, x1 = o.x - o.w / 2 + frame, o.x + o.w / 2 - frame
    z0, z1 = base + o.z + frame, base + o.z + o.h - frame
    if glass:
        g = wall(f'{prefix}-glass', o.w - 0.02, o.h - 0.02, 0.006, glass_mat, base=base + o.z + 0.01, x0=o.x - o.w / 2 + 0.01, coll=coll)
        # clip glass to the arch outline by rebuilding it as a filled outline
        bpy.data.objects.remove(g)
        bm = bmesh.new()
        vs = [bm.verts.new((x, y + 0.03, base + z)) for (x, z) in pts]
        bm.faces.new(vs)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        g = new_obj(f'{prefix}-glass', bm, glass_mat, coll)
        objs.append(g)
    # glazing bars (square-headed panes only below the springing)
    top_flat = z1 if o.arch == 'flat' else base + o.z + o.h - (o.w / 2 if o.arch == 'round' else (o.rise or o.w * 0.18))
    for i in range(1, cols):
        x = x0 + (x1 - x0) * i / cols
        objs.append(box(f'{prefix}-mv{i}', (bar, bar, (top_flat - z0)), (x, y + 0.02, (top_flat + z0) / 2), frame_mat, bevel=0.006, coll=coll))
    for j in range(1, rows):
        z = z0 + (top_flat - z0) * j / rows
        objs.append(box(f'{prefix}-mh{j}', (x1 - x0, bar, bar), (o.x, y + 0.02, z), frame_mat, bevel=0.006, coll=coll))
    if o.arch != 'flat':
        objs.append(box(f'{prefix}-transom', (x1 - x0, bar * 1.3, bar * 1.3), (o.x, y + 0.02, top_flat), frame_mat, bevel=0.006, coll=coll))
    if sill:
        objs.append(sweep(f'{prefix}-sill', PROFILE['sill'], [Vector((o.x - o.w / 2 - 0.08, 0.0, base + o.z)), Vector((o.x + o.w / 2 + 0.08, 0.0, base + o.z))],
                          sill_mat, coll=coll))
        objs.append(box(f'{prefix}-sillbed', (o.w, recess + 0.02, 0.05), (o.x, recess / 2, base + o.z - 0.025), sill_mat, coll=coll))
    if architrave_mat:
        apts = [(x, z) for (x, z) in pts[1:]] + [pts[0]]
        # architrave runs up the sides and over the head only
        head = [Vector((pts[0][0] - 0.0, 0.0, base + pts[0][1] + 0.0))]
        sides = [Vector((pts[1][0], 0.0, base + pts[1][1]))] + [Vector((x, 0.0, base + z)) for (x, z) in pts[2:]] + [Vector((pts[0][0], 0.0, base + pts[0][1]))]
        objs.append(sweep(f'{prefix}-arch', [(0, 0), (0.0, 0.1), (0.04, 0.1), (0.05, 0.085), (0.05, 0.03), (0.03, 0.0)],
                          [Vector((p.x, -0.0, p.z)) for p in sides], architrave_mat, coll=coll))
        del apts, head
    if lintel_mat and o.arch == 'flat':
        objs.append(box(f'{prefix}-lintel', (o.w + 0.24, 0.06, 0.2), (o.x, -0.02, base + o.z + o.h + 0.1), lintel_mat, bevel=0.015, coll=coll))
        if keystone:
            objs.append(box(f'{prefix}-key', (0.16, 0.08, 0.26), (o.x, -0.035, base + o.z + o.h + 0.12), lintel_mat, bevel=0.015, coll=coll))
    return objs


def bow_window(prefix, cx, base, w, h, proj, frame_mat, facets=5, cols_per=1, rows=3, glass_mat='glass-shop',
               roof_mat='lead', cornice_mat=None, stall_mat=None, sill_h=0.55, coll=None, corbels=False):
    """A projecting bow/canted bay: stallboard, faceted glazed body with mullions, moulded cornice
    and a lead-covered roof. Returns (objects, display_anchor_info). Footprint arcs out to y = -proj."""
    objs = []
    cornice_mat = cornice_mat or frame_mat
    stall_mat = stall_mat or frame_mat
    # plan points along a flattened arc from (cx - w/2, 0) to (cx + w/2, 0)
    pts = []
    for i in range(facets + 1):
        t = i / facets
        a = math.pi * t
        x = cx - (w / 2) * math.cos(a)
        y = -proj * math.sin(a) ** 0.85
        pts.append(Vector((x, y, 0)))
    z0, z1 = base + sill_h, base + sill_h + h
    # stallboard (panelled) beneath the glazing, and the cornice/roof above
    def ring(z, inset=0.0):
        out = []
        for p in pts:
            d = Vector((p.x - cx, p.y, 0))
            n = d.normalized() if d.length > 1e-6 else Vector((0, -1, 0))
            out.append(Vector((p.x + n.x * inset, min(0.0, p.y + n.y * inset), z)))
        return out
    # stallboard body: extruded plan polygon from base to z0
    def prism(name, zlo, zhi, inset, material):
        bm = bmesh.new()
        lo = [bm.verts.new(v) for v in ring(zlo, inset)]
        hi = [bm.verts.new(v) for v in ring(zhi, inset)]
        for i in range(len(lo) - 1):
            bm.faces.new((lo[i], lo[i + 1], hi[i + 1], hi[i]))
        bm.faces.new(list(reversed(lo)))
        bm.faces.new(hi)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bmesh.ops.bevel(bm, geom=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-6], offset=0.012, segments=2, affect='EDGES', clamp_overlap=True)
        return new_obj(name, bm, material, coll)
    objs.append(prism(f'{prefix}-stall', base, z0 - 0.06, -0.02, stall_mat))
    # stallboard panels (raised fields on each facet)
    for i in range(facets):
        a, b = pts[i], pts[i + 1]
        mid = (a + b) / 2
        fw = (b - a).length
        ang = math.atan2(b.y - a.y, b.x - a.x)
        n = Vector((math.sin(ang), -math.cos(ang), 0))
        if fw > 0.25:
            pb = box(f'{prefix}-panel{i}', (fw - 0.16, 0.03, (z0 - base) - 0.3), (0, 0, 0), stall_mat, bevel=0.01)
            pb.location = mid + n * 0.005 + Vector((0, 0, base + (z0 - base) / 2 - 0.02))
            pb.rotation_euler = (0, 0, ang)
            objs.append(pb)
    # sill (projecting moulded) under the glazing
    objs.append(prism(f'{prefix}-sill', z0 - 0.07, z0, 0.05, 'sandstone' if stall_mat == frame_mat else stall_mat))
    # mullions at each facet joint, glazing per facet, horizontal bars
    for i, p in enumerate(pts):
        d = Vector((p.x - cx, p.y, 0))
        ang = math.atan2(d.y, d.x) if d.length > 1e-6 else -math.pi / 2
        m = box(f'{prefix}-mull{i}', (0.07, 0.07, h), (p.x, p.y, (z0 + z1) / 2), frame_mat, bevel=0.012)
        m.rotation_euler = (0, 0, ang)
        objs.append(m)
    for i in range(facets):
        a, b = pts[i], pts[i + 1]
        mid = (a + b) / 2
        fw = (b - a).length
        ang = math.atan2(b.y - a.y, b.x - a.x)
        g = box(f'{prefix}-glass{i}', (max(0.01, fw - 0.06), 0.006, h - 0.04), (mid.x, mid.y + 0.012, (z0 + z1) / 2), glass_mat)
        g.rotation_euler = (0, 0, ang)
        objs.append(g)
        for j in range(1, rows):
            z = z0 + h * j / rows
            bar = box(f'{prefix}-bar{i}-{j}', (max(0.01, fw - 0.06), 0.028, 0.028), (mid.x, mid.y + 0.005, z), frame_mat, bevel=0.005)
            bar.rotation_euler = (0, 0, ang)
            objs.append(bar)
        for k in range(1, cols_per):
            t = k / cols_per
            q = a.lerp(b, t)
            bar = box(f'{prefix}-vbar{i}-{k}', (0.028, 0.028, h - 0.04), (q.x, q.y + 0.005, (z0 + z1) / 2), frame_mat, bevel=0.005)
            bar.rotation_euler = (0, 0, ang)
            objs.append(bar)
    # head rail, cornice and roof
    objs.append(prism(f'{prefix}-head', z1, z1 + 0.12, 0.01, frame_mat))
    objs.append(prism(f'{prefix}-corn1', z1 + 0.12, z1 + 0.18, 0.06, cornice_mat))
    objs.append(prism(f'{prefix}-corn2', z1 + 0.18, z1 + 0.24, 0.11, cornice_mat))
    # lead roof: a shallow cone from the cornice up to the wall
    bm = bmesh.new()
    rim = [bm.verts.new(v) for v in ring(z1 + 0.24, 0.11)]
    top = [bm.verts.new(Vector((v.x, 0.0, z1 + 0.24 + 0.32 * (1 - (-v.y / (proj + 0.11)) if proj > 0 else 0)))) for v in ring(z1 + 0.24, 0.11)]
    top = [bm.verts.new(Vector((v.x, 0.02, z1 + 0.6))) for v in ring(z1 + 0.24, 0.11)]
    for i in range(len(rim) - 1):
        bm.faces.new((rim[i], rim[i + 1], top[i + 1], top[i]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    objs.append(new_obj(f'{prefix}-roof', bm, roof_mat, coll))
    if corbels:
        for sx in (-1, 1):
            objs.append(corbel(f'{prefix}-corbel{sx}', Vector((cx + sx * (w / 2 - 0.12), 0, base)), 0.35, 0.5, frame_mat, coll=coll))
    info = dict(cx=cx, z=z0, halfWidth=w / 2 - 0.12, depth=proj - 0.08, height=h)
    return objs, info


def corbel(name, at, depth, height, material, thick=0.12, coll=None):
    """Scrolled console bracket: profile in the YZ plane extruded along X. Top at at.z."""
    prof = []
    for i in range(13):
        t = i / 12
        # S-scroll: deep at the top, curling back to the wall at the bottom
        y = -depth * (1 - t) ** 0.6 * (0.6 + 0.4 * math.cos(t * math.pi * 0.5))
        z = -height * t
        prof.append((y, z))
    bm = bmesh.new()
    left = [bm.verts.new((-thick / 2, y, z)) for (y, z) in prof] + [bm.verts.new((-thick / 2, 0.0, -height)), bm.verts.new((-thick / 2, 0.0, 0.0))]
    right = [bm.verts.new((thick / 2, v.co.y, v.co.z)) for v in left]
    bm.faces.new(left)
    bm.faces.new(list(reversed(right)))
    for i in range(len(left)):
        j = (i + 1) % len(left)
        bm.faces.new((left[i], left[j], right[j], right[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.bevel(bm, geom=[e for e in bm.edges if abs(e.verts[0].co.x - e.verts[1].co.x) < 1e-6], offset=0.008, segments=1, affect='EDGES', clamp_overlap=True)
    o = new_obj(name, bm, material, coll)
    o.location = at
    return o


# ---------------------------------------------------------------------------
# Timber framing, jetties
# ---------------------------------------------------------------------------

def timber(name, a, b, size, material, rng: random.Random | None = None, coll=None):
    """A bevelled beam from a to b (in the facade plane, slightly proud of it)."""
    a, b = Vector(a), Vector(b)
    d = b - a
    L = d.length
    o = box(name, (L + size * 0.2, size, size), (a + b) / 2, material, bevel=0.012, coll=coll)
    ang = math.atan2(d.z, d.x)
    o.rotation_euler = (0, -ang, 0)
    if rng:
        o.rotation_euler.x += rng.uniform(-0.01, 0.01)
    return o


def timber_frame(prefix, x0, x1, z0, z1, y, material, openings=(), rng=None, braces=True, coll=None, post_step=0.9):
    """Close-studded / braced frame over a plastered storey face, skipping openings."""
    rng = rng or random.Random(prefix)
    objs = []
    objs.append(timber(f'{prefix}-sole', (x0, y, z0 + 0.08), (x1, y, z0 + 0.08), 0.16, material, rng, coll))
    objs.append(timber(f'{prefix}-plate', (x0, y, z1 - 0.08), (x1, y, z1 - 0.08), 0.18, material, rng, coll))
    n = max(2, round((x1 - x0) / post_step))
    def blocked(x, z):
        return any(o.x - o.w / 2 - 0.08 < x < o.x + o.w / 2 + 0.08 and o.z - 0.1 < z - z0 < o.z + o.h + 0.1 for o in openings)
    for i in range(n + 1):
        x = x0 + 0.08 + (x1 - x0 - 0.16) * i / n
        # posts, broken around openings
        segs, zz = [], z0 + 0.16
        cur = None
        steps = 20
        for k in range(steps + 1):
            z = z0 + 0.16 + (z1 - z0 - 0.34) * k / steps
            if blocked(x, z):
                if cur is not None:
                    segs.append((cur, z)); cur = None
            elif cur is None:
                cur = z
        if cur is not None:
            segs.append((cur, z1 - 0.17))
        for (za, zb) in segs:
            if zb - za > 0.25:
                objs.append(timber(f'{prefix}-post{i}-{za:.2f}', (x, y, za), (x, y, zb), 0.14, material, rng, coll))
        del zz
    # mid rail and decorative braces in clear panels
    zm = (z0 + z1) / 2
    for i in range(n):
        xa = x0 + 0.08 + (x1 - x0 - 0.16) * i / n
        xb = x0 + 0.08 + (x1 - x0 - 0.16) * (i + 1) / n
        if not blocked((xa + xb) / 2, zm) and not blocked(xa + 0.05, zm) and not blocked(xb - 0.05, zm):
            objs.append(timber(f'{prefix}-rail{i}', (xa, y, zm), (xb, y, zm), 0.11, material, rng, coll))
            if braces and (z1 - z0) > 2.0:
                lo_clear = not any(blocked(xa + (xb - xa) * t, z0 + 0.2 + (zm - z0 - 0.2) * t) for t in (0.1, 0.5, 0.9))
                if lo_clear:
                    if i % 2 == 0:
                        objs.append(timber(f'{prefix}-brace{i}', (xa, y, z0 + 0.2), (xb, y, zm - 0.05), 0.11, material, rng, coll))
                    else:
                        objs.append(timber(f'{prefix}-brace{i}', (xa, y, zm - 0.05), (xb, y, z0 + 0.2), 0.11, material, rng, coll))
                hi_clear = not any(blocked(xa + (xb - xa) * t, zm + 0.05 + (z1 - zm - 0.25) * t) for t in (0.1, 0.5, 0.9))
                if hi_clear:
                    # herringbone-ish cross in upper panels
                    objs.append(timber(f'{prefix}-xa{i}', (xa, y, zm + 0.05), (xb, y, z1 - 0.2), 0.09, material, rng, coll))
                    objs.append(timber(f'{prefix}-xb{i}', (xb, y, zm + 0.05), (xa, y, z1 - 0.2), 0.09, material, rng, coll))
    return objs


def jetty(prefix, x0, x1, z, depth, material, bracket_mat=None, coll=None, n_joists=None):
    """Projecting floor: bressumer beam, protruding joist ends and carved brackets."""
    objs = []
    bracket_mat = bracket_mat or material
    objs.append(box(f'{prefix}-bress', (x1 - x0 + 0.04, 0.2, 0.24), ((x0 + x1) / 2, -depth - 0.02, z + 0.1), material, bevel=0.02, coll=coll))
    objs.append(box(f'{prefix}-soffit', (x1 - x0, depth + 0.3, 0.06), ((x0 + x1) / 2, -depth / 2 + 0.15, z - 0.03), material, bevel=0.005, coll=coll))
    n = n_joists or max(3, round((x1 - x0) / 0.4))
    for i in range(n + 1):
        x = x0 + 0.1 + (x1 - x0 - 0.2) * i / n
        objs.append(box(f'{prefix}-joist{i}', (0.1, depth + 0.25, 0.12), (x, -depth / 2 + 0.05, z - 0.11), material, bevel=0.015, coll=coll))
    for sx, x in ((-1, x0 + 0.18), (1, x1 - 0.18)):
        objs.append(corbel(f'{prefix}-bracket{sx}', Vector((x, -0.0, z - 0.05)), depth + 0.05, 0.8, bracket_mat, thick=0.14, coll=coll))
    return objs


# ---------------------------------------------------------------------------
# Roofs, chimneys, dormers
# ---------------------------------------------------------------------------

def gable_roof(prefix, x0, x1, y0, y1, z, pitch_deg, material='slate-tile', ridge_axis='y', overhang=0.25,
               tile=(0.3, 0.2), coll=None, rng=None, gable_mat=None, barge_mat='oak', fret=False):
    """Pitched roof built from real tile courses (staggered, slightly irregular rows).

    ridge_axis 'y': ridge runs front-to-back, so the GABLE faces the street (classic
    gable-fronted townhouse). ridge_axis 'x': eaves face the street.
    Returns (objects, ridge_height).
    """
    rng = rng or random.Random(prefix)
    objs = []
    t = math.tan(math.radians(pitch_deg))
    if ridge_axis == 'y':
        span = x1 - x0
        ridge_z = z + (span / 2) * t
        xm = (x0 + x1) / 2
        for side in (-1, 1):
            # rows of tiles running along the ridge (along y), stepping up the slope
            slope_len = (span / 2 + overhang) / math.cos(math.radians(pitch_deg))
            rows = max(2, int(slope_len / tile[1]))
            ang = math.radians(pitch_deg)
            for r in range(rows):
                u = r / rows * slope_len  # distance up the slope from the eave
                # eave edge point
                ex = xm + side * (span / 2 + overhang)
                px = ex - side * math.cos(ang) * u
                pz = z - overhang * t + math.sin(ang) * u
                off = (tile[0] / 2) * (r % 2)
                L = (y1 - y0) + 2 * overhang
                course = box(f'{prefix}-c{side}-{r}', (tile[1] * 1.35, L, 0.022), (px - side * math.cos(ang) * tile[1] * 0.5, (y0 + y1) / 2 + off * 0.0, pz + 0.016),
                             material, coll=coll)
                course.rotation_euler = (0, side * ang, 0)
                objs.append(course)
                # butt-joints: shallow notches every tile width read as individual slates
                n = int(L / tile[0])
                for k in range(n):
                    if rng.random() < 0.07:  # a slipped / odd slate
                        yk = (y0 - overhang) + (k + 0.5) * tile[0] + off
                        s = box(f'{prefix}-slip{side}-{r}-{k}', (tile[1] * 1.1, tile[0] * 0.95, 0.02),
                                (px - side * math.cos(ang) * tile[1] * 0.4, yk, pz + 0.03), material, coll=coll)
                        s.rotation_euler = (rng.uniform(-0.05, 0.05), side * ang, rng.uniform(-0.06, 0.06))
                        objs.append(s)
            # roof deck under the tiles
            deck = box(f'{prefix}-deck{side}', ((span / 2 + overhang) / math.cos(ang), (y1 - y0) + 2 * overhang, 0.06),
                       (xm + side * (span / 4 + overhang / 2), (y0 + y1) / 2, (z + ridge_z) / 2 - overhang * t / 2 - 0.02), 'oak', coll=coll)
            deck.rotation_euler = (0, side * ang, 0)
            objs.append(deck)
        # ridge
        objs.append(cylinder(f'{prefix}-ridge', 0.07, (y1 - y0) + 2 * overhang, (xm, (y0 + y1) / 2, ridge_z + 0.04), material,
                             segs=10, rot=(math.pi / 2, 0, 0), coll=coll))
        # gable wall (front and back triangles) and bargeboards
        gm = gable_mat
        for yy, nm in ((y0, 'front'), (y1, 'back')):
            if gm:
                bm = bmesh.new()
                vs = [bm.verts.new((x0, yy, z)), bm.verts.new((x1, yy, z)), bm.verts.new((xm, yy, ridge_z - 0.02))]
                bm.faces.new(vs)
                f2 = bmesh.ops.extrude_face_region(bm, geom=list(bm.faces))
                bmesh.ops.translate(bm, vec=Vector((0, 0.3 if nm == 'front' else -0.3, 0)), verts=[v for v in f2['geom'] if isinstance(v, bmesh.types.BMVert)])
                bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
                objs.append(new_obj(f'{prefix}-gable-{nm}', bm, gm, coll))
        for side in (-1, 1):
            a = Vector((xm + side * (span / 2 + overhang), y0 - overhang - 0.02, z - overhang * t))
            b = Vector((xm, y0 - overhang - 0.02, ridge_z + 0.06))
            objs.append(sweep(f'{prefix}-barge{side}', [(0.0, -0.16), (0.04, -0.16), (0.04, 0.02), (0.0, 0.02)], [a, b], barge_mat, coll=coll,
                              twist_up=Vector((0, -1, 0))))
            if fret:
                # fretted drops along the bargeboard
                for k in range(1, 9):
                    p = a.lerp(b, k / 9)
                    objs.append(cylinder(f'{prefix}-fret{side}-{k}', 0.025, 0.14, (p.x, p.y - 0.01, p.z - 0.2), barge_mat, segs=6, r2=0.005, coll=coll))
        # finial
        objs.append(lathe(f'{prefix}-finial', [(0.05, 0), (0.06, 0.05), (0.03, 0.12), (0.045, 0.2), (0.02, 0.3), (0.0, 0.45)],
                          (xm, y0 - overhang - 0.03, ridge_z + 0.02), barge_mat, segs=10, coll=coll))
        return objs, ridge_z
    else:
        span = y1 - y0
        ridge_z = z + (span / 2) * t
        ym = (y0 + y1) / 2
        ang = math.radians(pitch_deg)
        for side in (-1, 1):
            slope_len = (span / 2 + overhang) / math.cos(ang)
            rows = max(2, int(slope_len / tile[1]))
            for r in range(rows):
                u = r / rows * slope_len
                ey = ym + side * (span / 2 + overhang)
                py = ey - side * math.cos(ang) * u
                pz = z - overhang * t + math.sin(ang) * u
                L = (x1 - x0) + 2 * overhang
                course = box(f'{prefix}-c{side}-{r}', (L, tile[1] * 1.35, 0.022), ((x0 + x1) / 2, py - side * math.cos(ang) * tile[1] * 0.5, pz + 0.016),
                             material, coll=coll)
                course.rotation_euler = (-side * ang, 0, 0)
                objs.append(course)
            deck = box(f'{prefix}-deck{side}', ((x1 - x0) + 2 * overhang, (span / 2 + overhang) / math.cos(ang), 0.06),
                       ((x0 + x1) / 2, ym + side * (span / 4 + overhang / 2), (z + ridge_z) / 2 - overhang * t / 2 - 0.02), 'oak', coll=coll)
            deck.rotation_euler = (-side * ang, 0, 0)
            objs.append(deck)
        objs.append(cylinder(f'{prefix}-ridge', 0.07, (x1 - x0) + 2 * overhang, ((x0 + x1) / 2, ym, ridge_z + 0.04), material,
                             segs=10, rot=(0, math.pi / 2, 0), coll=coll))
        if gable_mat:
            for xx, nm in ((x0, 'l'), (x1, 'r')):
                bm = bmesh.new()
                vs = [bm.verts.new((xx, y0, z)), bm.verts.new((xx, y1, z)), bm.verts.new((xx, ym, ridge_z - 0.02))]
                bm.faces.new(vs)
                f2 = bmesh.ops.extrude_face_region(bm, geom=list(bm.faces))
                bmesh.ops.translate(bm, vec=Vector((0.3 if nm == 'l' else -0.3, 0, 0)), verts=[v for v in f2['geom'] if isinstance(v, bmesh.types.BMVert)])
                bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
                objs.append(new_obj(f'{prefix}-gable-{nm}', bm, gable_mat, coll))
        return objs, ridge_z


def chimney(prefix, x, y, z, w, d, h, material='brick', pots=2, pot_mat='tint:sandstone:#d98a5a', cap_mat='sandstone',
            rng=None, coll=None, smoke=True):
    """Brick stack with an oversailing corbelled cap and clay pots; smoke anchors on each pot."""
    rng = rng or random.Random(prefix)
    objs = [box(f'{prefix}-stack', (w, d, h), (x, y, z + h / 2), material, bevel=0.01, coll=coll)]
    objs.append(box(f'{prefix}-band', (w + 0.08, d + 0.08, 0.08), (x, y, z + h - 0.28), material, bevel=0.01, coll=coll))
    objs.append(box(f'{prefix}-cap1', (w + 0.1, d + 0.1, 0.07), (x, y, z + h + 0.035), cap_mat, bevel=0.012, coll=coll))
    objs.append(box(f'{prefix}-cap2', (w + 0.04, d + 0.04, 0.06), (x, y, z + h + 0.1), cap_mat, bevel=0.012, coll=coll))
    for i in range(pots):
        px = x - w / 2 + (i + 0.5) * w / pots
        ph = rng.uniform(0.38, 0.62)
        prof = [(0.11, 0), (0.12, 0.04), (0.1, 0.08), (0.085, ph * 0.7), (0.095, ph * 0.85), (0.11, ph), (0.08, ph), (0.07, ph - 0.03)]
        objs.append(lathe(f'{prefix}-pot{i}', prof, (px, y, z + h + 0.13), pot_mat, segs=12, coll=coll))
        if smoke:
            empty(f'smoke.{prefix}-{i}', (px, y, z + h + 0.13 + ph), coll=coll)
    return objs


def dormer(prefix, cx, y_face, z_base, w, h, roof_pitch, wall_mat, frame_mat, roof_mat='slate-tile', depth=1.2, coll=None,
           arch='flat'):
    """Gabled dormer projecting from a roof slope that faces the street (−Y)."""
    objs = []
    objs.append(wall(f'{prefix}-face', w, h, 0.12, wall_mat, openings=[Opening(0, 0.18, w - 0.36, h - 0.3, arch=arch)], base=z_base, x0=cx - w / 2, coll=coll))
    for o in objs:
        o.location.y = y_face
    objs += [o for o in window_joinery(f'{prefix}-win', Opening(cx, 0.18, w - 0.36, h - 0.3, arch=arch), frame_mat, base=z_base, recess=0.06,
                                         cols=2, rows=2, sill=False, coll=coll)]
    for o in objs[1:]:
        o.location.y += y_face
    for sx in (-1, 1):
        objs.append(box(f'{prefix}-cheek{sx}', (0.08, depth, h), (cx + sx * (w / 2 - 0.04), y_face + depth / 2, z_base + h / 2), wall_mat, bevel=0.01, coll=coll))
    r, ridge = gable_roof(f'{prefix}-roof', cx - w / 2, cx + w / 2, y_face, y_face + depth, z_base + h, roof_pitch, roof_mat, ridge_axis='y',
                          overhang=0.12, coll=coll, gable_mat=wall_mat, barge_mat=frame_mat)
    objs += r
    return objs


# ---------------------------------------------------------------------------
# Lean / sag deformation, UVs, merging, export
# ---------------------------------------------------------------------------

def deform(objs, fn):
    """Apply fn(world Vector) → Vector to every vertex of the given mesh objects (after baking transforms)."""
    bpy.context.view_layer.update()
    for o in objs:
        if o.type != 'MESH':
            o.location = fn(o.matrix_world.translation.copy())
            continue
        mw = o.matrix_world.copy()
        if o.data.users > 1:
            o.data = o.data.copy()
        me = o.data
        for v in me.vertices:
            v.co = fn(mw @ v.co)
        o.matrix_world = Matrix.Identity(4)
        me.update()


def lean_fn(z0, z1, dx, dy, bulge=0.0, width=1.0):
    """Shear upward from z0: at z1 the storey has moved (dx, dy). bulge sags the middle outward."""
    def f(p):
        if p.z <= z0:
            return p
        t = min(1.0, (p.z - z0) / max(1e-6, z1 - z0))
        s = t * t * (3 - 2 * t) * 0.4 + t * 0.6
        q = Vector((p.x + dx * s, p.y + dy * s, p.z))
        if bulge:
            q.y -= bulge * math.sin(math.pi * t) * max(0.0, 1 - (2 * p.x / width) ** 2)
        return q
    return f


def world_uvs(o):
    """Planar-project UVs per face along its dominant world axis, in metres."""
    me = o.data
    if not me.uv_layers:
        me.uv_layers.new(name='UVMap')
    uv = me.uv_layers.active.data
    mw = o.matrix_world
    for poly in me.polygons:
        n = (mw.to_3x3() @ poly.normal)
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in poly.loop_indices:
            p = mw @ me.vertices[me.loops[li].vertex_index].co
            if ax == 0:
                u, v = p.y * (1 if n.x > 0 else -1), p.z
            elif ax == 1:
                u, v = p.x * (-1 if n.y > 0 else 1), p.z
            else:
                u, v = p.x, p.y
            uv[li].uv = (u, v)


def finalize_and_export(path_glb: str, path_blend: str | None = None, smooth_angle=35.0):
    """Bake transforms, project UVs, join meshes per material, shade by angle, export GLB."""
    scene = bpy.context.scene
    bpy.context.view_layer.update()
    meshes = [o for o in scene.objects if o.type == 'MESH']
    for o in meshes:
        o.data = o.data.copy() if o.data.users > 1 else o.data
        o.data.transform(o.matrix_world)
        o.matrix_world = Matrix.Identity(4)
        world_uvs(o)
    by_mat: dict[str, list] = {}
    for o in meshes:
        key = o.data.materials[0].name if o.data.materials else 'default'
        by_mat.setdefault(key, []).append(o)
    joined = []
    for key, objs in by_mat.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1:
            bpy.ops.object.join()
        j = bpy.context.view_layer.objects.active
        j.name = f'mesh:{key}'
        j['mat'] = key  # glTF node names get sanitised; the game reads this extra
        # weld coincident verts and shade flat-ish by angle so bevels catch light
        bm = bmesh.new(); bm.from_mesh(j.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        bm.to_mesh(j.data); bm.free()
        for p in j.data.polygons:
            p.use_smooth = True
        try:
            bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth_angle))
        except Exception:
            pass
        joined.append(j)
    if path_blend:
        bpy.ops.wm.save_as_mainfile(filepath=path_blend, compress=True)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(
        filepath=path_glb, export_format='GLB', use_selection=False, export_extras=True, export_yup=True,
        export_apply=True, export_texcoords=True, export_normals=True, export_materials='PLACEHOLDER',
        export_cameras=False,
        export_lights=False, export_animations=False,
    )
    tris = sum(len(o.data.polygons) for o in joined)
    return {'materials': len(joined), 'polys': tris}
