"""
Helpers for the hero shop exteriors (Wheezes, Quidditch, Malkin's, apothecary).

Everything here builds on dakit's conventions (Z up, street toward -Y, facade front on
y = 0, x centred). Nothing here changes dakit; it only composes its primitives.
"""
from __future__ import annotations

import math

import bmesh
from mathutils import Vector

import dakit as K

# ---------------------------------------------------------------------------
# Extruded outlines
# ---------------------------------------------------------------------------


def _prism(name, loop3, offset, normal, material, coll=None):
    """Fill a (possibly concave) planar loop with triangle_fill and extrude it by `offset`."""
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in loop3]
    edges = [bm.edges.new((vs[i], vs[(i + 1) % len(vs)])) for i in range(len(vs))]
    bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=edges, normal=Vector(normal))
    ext = bmesh.ops.extrude_face_region(bm, geom=list(bm.faces))
    bmesh.ops.translate(bm, vec=Vector(offset), verts=[v for v in ext['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return K.new_obj(name, bm, material, coll)


def prism_xz(name, pts, y0, y1, material, coll=None):
    """Polygon [(x, z)] in the facade plane (concave is fine), extruded from y0 (front) to y1 (back)."""
    return _prism(name, [(x, y0, z) for (x, z) in pts], (0, y1 - y0, 0), (0, -1, 0), material, coll)


def prism_yz(name, pts, x0, x1, material, coll=None):
    """Polygon [(y, z)] in a side-wall plane, extruded from x0 to x1 (party walls with gable heads)."""
    return _prism(name, [(x0, y, z) for (y, z) in pts], (x1 - x0, 0, 0), (1, 0, 0), material, coll)


def rect_profile(t, b):
    """Closed rectangular sweep profile: t across (u), b along the binormal (v)."""
    return [(-t / 2, -b / 2), (t / 2, -b / 2), (t / 2, b / 2), (-t / 2, b / 2), (-t / 2, -b / 2)]


# ---------------------------------------------------------------------------
# Scrolls, volutes and brackets
# ---------------------------------------------------------------------------


def spiral(cu, cv, r0, r1, a0, a1, n=14):
    """Points (u, v) of a spiral round (cu, cv), angle a0 → a1, radius r0 → r1."""
    out = []
    for i in range(n + 1):
        t = i / n
        a = a0 + (a1 - a0) * t
        r = r0 + (r1 - r0) * t
        out.append((cu + r * math.cos(a), cv + r * math.sin(a)))
    return out


def _bez2(p0, p1, p2, p3, n=10):
    out = []
    for i in range(1, n):
        t = i / n
        a = (1 - t) ** 3; b = 3 * (1 - t) ** 2 * t; c = 3 * (1 - t) * t * t; d = t ** 3
        out.append((p0[0] * a + p1[0] * b + p2[0] * c + p3[0] * d, p0[1] * a + p1[1] * b + p2[1] * c + p3[1] * d))
    return out


def scroll_uv(depth, height, r_top=0.17, r_bot=0.12, turns=0.8):
    """2D outline of an S-scroll console: u outward from the wall, v up (top at v = 0)."""
    Rb, Rt = r_bot, r_top
    bot = spiral(Rb, -height + Rb, Rb * 0.25, Rb, math.pi + 2 * math.pi * turns, math.pi)
    B = bot[-1]
    T = (depth - Rt, 0.0)
    mid = _bez2(B, (B[0], B[1] + height * 0.5), (T[0] - (T[0] - B[0]) * 0.55, T[1]), T, 10)
    top = spiral(depth - Rt, -Rt, Rt, Rt * 0.3, math.pi / 2, math.pi / 2 - 2 * math.pi * turns)
    return bot + mid + top


def scroll_bracket(name, x, y, z, depth, height, material, t=0.07, b=0.11, r_top=0.17, r_bot=0.12, yaw=0.0, coll=None):
    """Curled S-scroll console under a jetty/bay: the top sits at (x, y, z) on the wall and
    reaches `depth` toward the street. A swept band (t thick in its own plane, b wide in X)."""
    pts2 = scroll_uv(depth, height, r_top, r_bot)
    ca, sa = math.cos(yaw), math.sin(yaw)
    path = []
    for (u, v) in pts2:
        # u outward (−Y) rotated by yaw around Z
        dx, dy = -u * (-sa), -u * ca
        path.append(Vector((x + dx, y + dy, z + v)))
    ax = Vector((ca, sa, 0))
    return K.sweep(name, rect_profile(t, b), path, material, coll=coll, twist_up=ax)


def volute(name, x, y, z, r, material, plane='xz', turns=1.6, t=0.05, b=0.06, flip=1, coll=None):
    """A flat spiral curl (on a gable shoulder, a pediment end). plane 'xz' faces the street."""
    pts = spiral(0, 0, r, r * 0.18, 0, flip * 2 * math.pi * turns, 22)
    if plane == 'xz':
        path = [Vector((x + u, y, z + v)) for (u, v) in pts]
        up = Vector((0, -1, 0))
    else:
        path = [Vector((x, y - u, z + v)) for (u, v) in pts]
        up = Vector((1, 0, 0))
    return K.sweep(name, rect_profile(t, b), path, material, coll=coll, twist_up=up)


# ---------------------------------------------------------------------------
# Bays: lofted plan rings (oriel undersides, domed caps)
# ---------------------------------------------------------------------------


def bay_plan(cx, w, proj, facets):
    """Plan points of dakit.bow_window's front (x, y), left → right."""
    pts = []
    for i in range(facets + 1):
        t = i / facets
        a = math.pi * t
        pts.append((cx - (w / 2) * math.cos(a), -proj * math.sin(a) ** 0.85))
    return pts


def bay_loft(name, cx, w, proj, facets, rings, material, grow=0.0, coll=None, cap=True):
    """Loft the bay plan through rings [(z, scale)] (scale shrinks toward (cx, 0)).
    `grow` pushes the plan outward (cornice overhang). Used for corbelled oriel bases
    (scales 1 → 0 going down) and domed / ogee caps (1 → 0 going up)."""
    plan = bay_plan(cx, w + 2 * grow, proj + grow, facets)
    bm = bmesh.new()
    vr = []
    for (z, s) in rings:
        s = max(s, 0.02)
        vr.append([bm.verts.new((cx + (px - cx) * s, py * s, z)) for (px, py) in plan])
    for j in range(len(vr) - 1):
        for i in range(len(plan) - 1):
            bm.faces.new((vr[j][i], vr[j][i + 1], vr[j + 1][i + 1], vr[j + 1][i]))
    if cap:
        for ring in (vr[0], vr[-1]):
            if len(ring) >= 3:
                try:
                    bm.faces.new(ring)
                except ValueError:
                    pass
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return K.new_obj(name, bm, material, coll)


def oriel_base(prefix, cx, w, proj, facets, z, drop, material, pendant_mat=None, coll=None):
    """Corbelled, stepped underside of an oriel (cyma curve down to a pendant)."""
    objs = []
    rings = []
    n = 6
    for k in range(n + 1):
        t = k / n
        s = 1 - (0.5 - 0.5 * math.cos(math.pi * t)) * 0.92
        rings.append((z - drop * t, s))
    objs.append(bay_loft(f'{prefix}-under', cx, w, proj, facets, rings, material, coll=coll))
    objs.append(bay_loft(f'{prefix}-bead', cx, w, proj, facets, [(z - 0.1, 1.0), (z, 1.0)], material, grow=0.05, coll=coll))
    if pendant_mat:
        objs.append(K.lathe(f'{prefix}-pendant', [(0.0, -0.3), (0.05, -0.22), (0.03, -0.12), (0.07, -0.04), (0.06, 0.0)],
                            (cx, -proj * 0.08 - 0.06, z - drop), pendant_mat, segs=10, coll=coll))
    return objs


# ---------------------------------------------------------------------------
# Small set pieces
# ---------------------------------------------------------------------------


def carboy(prefix, x, y, z, r, glass_mat, liquid_mat, coll=None):
    """A great pear-shaped glass carboy with a jewel-coloured liquid core (glowing)."""
    objs = [K.lathe(f'{prefix}-glass', [(0.0, 0), (r * 0.6, 0.0), (r * 0.98, r * 0.5), (r, r * 0.95), (r * 0.85, r * 1.45),
                                        (r * 0.45, r * 1.8), (r * 0.22, r * 1.95), (r * 0.2, r * 2.2), (r * 0.28, r * 2.25), (0.0, r * 2.25)],
                    (x, y, z), glass_mat, segs=14, coll=coll)]
    objs.append(K.lathe(f'{prefix}-liq', [(0.0, 0.0), (r * 0.55, 0.02), (r * 0.9, r * 0.5), (r * 0.92, r * 0.95), (r * 0.8, r * 1.3), (0.0, r * 1.3)],
                        (x, y, z + 0.01), liquid_mat, segs=12, coll=coll))
    return objs


def poster(prefix, idx, x, y, z, w, h, ground_mat, roll=0.0, text='', sub='', ground='#ffd23f', style='neon', coll=None):
    """A bill posted on the wall: a thin backing sheet with a curled corner, plus a fascia.N
    anchor so the game paints the (procedural) lettering on it."""
    objs = []
    b = K.box(f'{prefix}-sheet', (w + 0.06, 0.012, h + 0.06), (x, y - 0.006, z), ground_mat)
    b.rotation_euler = (0, -roll, 0)
    objs.append(b)
    # a curled lower corner
    cu = K.box(f'{prefix}-curl', (0.14, 0.01, 0.12), (x + (w / 2 - 0.02), y - 0.03, z - h / 2 + 0.03), ground_mat)
    cu.rotation_euler = (0.5, -roll, 0.4)
    objs.append(cu)
    props = {'width': w, 'height': h, 'roll': roll, 'resolution': 384}
    if text:
        props.update({'text': text, 'ground': ground, 'style': style})
        if sub:
            props['sub'] = sub
    K.empty(f'fascia.{idx}', (x, y - 0.014, z), props, coll=coll)
    return objs


# ---------------------------------------------------------------------------
# Point lists carried by anchors (marquee bulbs etc.)
# ---------------------------------------------------------------------------

_POINT_ANCHORS: list = []


def points_anchor(name, pts, props=None):
    """An anchor carrying a polyline (e.g. marquee bulb positions). Points are stored in
    the GAME frame (x, z, −y), relative to the anchor, after `finish_points(fn)`."""
    e = K.empty(name, tuple(pts[0]), props or {})
    _POINT_ANCHORS.append((e, [Vector(p) for p in pts]))
    return e


def finish_points(fn=None):
    """Bake the stored points (optionally through the same deformation as the building)."""
    K.bpy.context.view_layer.update()
    for (e, pts) in _POINT_ANCHORS:
        base = e.location.copy()
        flat = []
        for p in pts:
            q = fn(p.copy()) if fn else p
            d = q - base
            flat += [round(d.x, 4), round(d.z, 4), round(-d.y, 4)]
        e['pts'] = flat
    _POINT_ANCHORS.clear()


def resample(pts, step):
    """Evenly spaced points along a polyline."""
    pts = [Vector(p) for p in pts]
    out = [pts[0].copy()]
    acc = 0.0
    for a, b in zip(pts, pts[1:]):
        seg = (b - a).length
        d = step - acc
        while d <= seg:
            out.append(a.lerp(b, d / seg))
            d += step
        acc = seg - (d - step)
    return out


def side_walls(prefix, W, poly_yz, material='brick', t=0.3, coll=None):
    """Both party walls (x = ±W/2, t thick, inside the plot) from one side outline [(y, z)]."""
    hx = W / 2
    return [prism_yz(f'{prefix}-L', poly_yz, -hx, -hx + t, material, coll),
            prism_yz(f'{prefix}-R', poly_yz, hx - t, hx, material, coll)]


def circle_loop(cx, cz, r, n=24):
    """A round hole outline (x, z), counter-clockwise."""
    return [(cx + r * math.cos(2 * math.pi * i / n), cz + r * math.sin(2 * math.pi * i / n)) for i in range(n)]


def wall_loops(name, width, height, thickness, material, holes=(), openings=(), base=0.0, x0=None, coll=None):
    """Like dakit.wall, but also accepts arbitrary hole outlines [(x, z)] (absolute z), e.g.
    round oculi; `openings` are dakit Openings (z relative to base)."""
    x0 = -width / 2 if x0 is None else x0
    loops = [[(x, base + z) for (x, z) in K._opening_outline(o)] for o in openings] + [list(h) for h in holes]
    bm = bmesh.new()
    outer = [(x0, base), (x0 + width, base), (x0 + width, base + height), (x0, base + height)]
    edges = []
    for loop in [outer] + loops:
        vs = [bm.verts.new((x, 0.0, z)) for (x, z) in loop]
        for i in range(len(vs)):
            edges.append(bm.edges.new((vs[i], vs[(i + 1) % len(vs)])))
    res = bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=edges, normal=Vector((0, -1, 0)))
    faces = [f for f in res['geom'] if isinstance(f, bmesh.types.BMFace)]

    def inside(px, pz, poly):
        c = False
        j = len(poly) - 1
        for i in range(len(poly)):
            xi, zi = poly[i]; xj, zj = poly[j]
            if ((zi > pz) != (zj > pz)) and (px < (xj - xi) * (pz - zi) / ((zj - zi) or 1e-9) + xi):
                c = not c
            j = i
        return c
    kill = [f for f in faces if any(inside(sum(v.co.x for v in f.verts) / len(f.verts), sum(v.co.z for v in f.verts) / len(f.verts), h) for h in loops)]
    bmesh.ops.delete(bm, geom=kill, context='FACES_ONLY')
    for f in bm.faces:
        if f.normal.y > 0:
            f.normal_flip()
    ext = bmesh.ops.extrude_face_region(bm, geom=list(bm.faces))
    bmesh.ops.translate(bm, vec=Vector((0, thickness, 0)), verts=[v for v in ext['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return K.new_obj(name, bm, material, coll)


def ring(name, cx, y, cz, r, tube_r, material, segs=28, sides=8, coll=None):
    """A torus (open hole) facing the street: hoops, roundel frames."""
    bm = bmesh.new()
    rings = []
    for i in range(segs):
        a = 2 * math.pi * i / segs
        ca, sa = math.cos(a), math.sin(a)
        rr = []
        for j in range(sides):
            b = 2 * math.pi * j / sides
            rad = r + tube_r * math.cos(b)
            rr.append(bm.verts.new((cx + rad * ca, y + tube_r * math.sin(b), cz + rad * sa)))
        rings.append(rr)
    for i in range(segs):
        for j in range(sides):
            a0, a1 = rings[i], rings[(i + 1) % segs]
            bm.faces.new((a0[j], a1[j], a1[(j + 1) % sides], a0[(j + 1) % sides]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return K.new_obj(name, bm, material, coll)


def gored_cone(prefix, cx, cy, z0, z1, rx, ry, mats, gores=8, coll=None):
    """A pointed tent roof of alternating-colour gores (base ellipse rx × ry at z0, apex at z1)."""
    objs = []
    apex = Vector((cx, cy, z1))
    for g in range(gores):
        a0 = 2 * math.pi * g / gores
        a1 = 2 * math.pi * (g + 1) / gores
        bm = bmesh.new()
        p0 = bm.verts.new((cx + rx * math.cos(a0), cy + ry * math.sin(a0), z0))
        p1 = bm.verts.new((cx + rx * math.cos(a1), cy + ry * math.sin(a1), z0))
        m0 = bm.verts.new((cx + rx * 0.5 * (math.cos(a0) + math.cos(a1)) * 1.02, cy + ry * 0.5 * (math.sin(a0) + math.sin(a1)) * 1.02, z0 - 0.12))
        ap = bm.verts.new(apex)
        bm.faces.new((p0, p1, ap))
        bm.faces.new((p0, m0, p1))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        for f in bm.faces:
            c = f.calc_center_median()
            if (f.normal.x * (c.x - cx) + f.normal.y * (c.y - cy)) < 0 and f.normal.z < 0.9:
                f.normal_flip()
        objs.append(K.new_obj(f'{prefix}-gore{g}', bm, mats[g % len(mats)], coll))
    return objs


def orient(o, up=True):
    """Face every polygon of an open surface up (+Z) or down (single-sided roofs, soffits)."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    for f in bm.faces:
        f.normal_update()
        if (f.normal.z < 0) == up:
            f.normal_flip()
    bm.to_mesh(o.data)
    bm.free()
    o.data.update()
    return o
