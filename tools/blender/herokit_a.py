"""
Helpers for the hero shop exteriors (Flourish & Blotts, Wiseacre's, Eeylops, Magical
Menagerie). Builds on dakit: arbitrary-outline walls (shaped gables), side/party walls
from a YZ profile, roof slabs, prisms from plan polygons, domes, balustrades, carved
consoles, oriels and hanging-cage brackets.

Same conventions as dakit: Z up, facade along X centred on 0, street toward -Y, front
face of the ground-floor wall on y = 0.
"""
from __future__ import annotations

import math
import random

import bmesh
from mathutils import Vector

import dakit as K
from dakit import Opening


# ---------------------------------------------------------------------------
# Polygon solids
# ---------------------------------------------------------------------------

def _inside(px, pz, poly):
    c = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, zi = poly[i]
        xj, zj = poly[j]
        if ((zi > pz) != (zj > pz)) and (px < (xj - xi) * (pz - zi) / ((zj - zi) or 1e-9) + xi):
            c = not c
        j = i
    return c


def poly_wall(name, outline, thickness, material, openings=(), y=0.0, holes_xz=()):
    """Facade slab whose front face is the polygon `outline` [(x, z)] on the plane y,
    extruded back (+Y) by `thickness`, with dakit Openings (absolute z) cut through."""
    bm = bmesh.new()
    holes = [K._opening_outline(o) for o in openings] + [list(h) for h in holes_xz]
    edges = []
    for loop in [outline] + holes:
        vs = [bm.verts.new((x, y, z)) for (x, z) in loop]
        for i in range(len(vs)):
            edges.append(bm.edges.new((vs[i], vs[(i + 1) % len(vs)])))
    res = bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=edges, normal=Vector((0, -1, 0)))
    faces = [f for f in res['geom'] if isinstance(f, bmesh.types.BMFace)]
    kill = []
    for f in faces:
        cx = sum(v.co.x for v in f.verts) / len(f.verts)
        cz = sum(v.co.z for v in f.verts) / len(f.verts)
        if any(_inside(cx, cz, h) for h in holes) or not _inside(cx, cz, outline):
            kill.append(f)
    bmesh.ops.delete(bm, geom=kill, context='FACES_ONLY')
    for f in bm.faces:
        if f.normal.y > 0:
            f.normal_flip()
    front = list(bm.faces)
    ext = bmesh.ops.extrude_face_region(bm, geom=front)
    moved = [v for v in ext['geom'] if isinstance(v, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=Vector((0, thickness, 0)), verts=moved)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return K.new_obj(name, bm, material)


def extrude_poly(name, pts, vec, material, bevel=0.0):
    """A planar polygon `pts` (3D, any orientation) extruded by `vec`."""
    bm = bmesh.new()
    vs = [bm.verts.new(Vector(p)) for p in pts]
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    moved = [v for v in ext['geom'] if isinstance(v, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=Vector(vec), verts=moved)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=1, affect='EDGES', clamp_overlap=True)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    return K.new_obj(name, bm, material)


def side_wall(name, x, thickness, profile_yz, material):
    """Party/gable-end wall: polygon [(y, z)] in the plane x, extruded by `thickness` along X
    (negative = inward from a right-hand wall)."""
    return extrude_poly(name, [(x, y, z) for (y, z) in profile_yz], (thickness, 0, 0), material)


def prism(name, plan, z0, z1, material, bevel=0.0):
    """Vertical prism from a plan polygon [(x, y)] between z0 and z1."""
    return extrude_poly(name, [(x, y, z0) for (x, y) in plan], (0, 0, z1 - z0), material, bevel=bevel)


def slab(name, quad, thickness, material, normal=None):
    """Roof/board slab: planar polygon `quad` (3D) thickened along its normal (or `normal`)."""
    p = [Vector(q) for q in quad]
    n = normal or (p[1] - p[0]).cross(p[2] - p[0]).normalized()
    return extrude_poly(name, p, Vector(n) * thickness, material)


def tile_courses(prefix, eave_a, eave_b, ridge_a, ridge_b, material, course=0.22, lap=0.025, thick=0.02, rng=None):
    """Courses of tiles/slates laid on a (planar) roof quad: eave edge a→b, ridge edge a→b.
    Each course is a thin strip tipped slightly so its lower edge stands proud (shadow lines)."""
    rng = rng or random.Random(prefix)
    objs = []
    ea, eb, ra, rb = (Vector(v) for v in (eave_a, eave_b, ridge_a, ridge_b))
    up = ((ra + rb) / 2 - (ea + eb) / 2)
    L = up.length
    n = max(2, int(L / course))
    nrm = (eb - ea).cross(up).normalized()
    if nrm.z < 0:
        nrm = -nrm
    for i in range(n):
        t0, t1 = i / n, min(1.0, (i + 1) / n + lap / L)
        a0, b0 = ea.lerp(ra, t0), eb.lerp(rb, t0)
        a1, b1 = ea.lerp(ra, t1), eb.lerp(rb, t1)
        lift = nrm * (0.012 + thick)
        pts = [a0 + lift, b0 + lift, b1 + nrm * 0.004, a1 + nrm * 0.004]
        o = extrude_poly(f'{prefix}-{i}', pts, -nrm * thick, material)
        objs.append(o)
    return objs


# ---------------------------------------------------------------------------
# Domes, cupolas, balustrades
# ---------------------------------------------------------------------------

def dome(name, c, r, material, h=None, segs=20, rings=7, ogee=False, base_r=None):
    """Hemispherical (or ogee/onion if ogee=True) dome centred at c (base), radius r."""
    h = h or r
    prof = []
    for i in range(rings + 1):
        t = i / rings
        if ogee:
            # onion: swells beyond the base then pinches to a point
            rr = r * (math.sin(math.pi * (0.15 + 0.85 * t)) * (1.0 + 0.25 * math.sin(math.pi * t)) * (1 - t) ** 0.35)
            if i == 0:
                rr = base_r or r
        else:
            rr = r * math.cos(t * math.pi / 2)
        prof.append((max(0.0, rr), h * (math.sin(t * math.pi / 2) if not ogee else t)))
    prof[-1] = (0.0, prof[-1][1])
    return K.lathe(name, prof, c, material, segs=segs)


def balustrade(prefix, a, b, z, h, rail_mat, post_mat=None, step=0.16, r=0.018, segs=6):
    """Iron/stone balustrade from a to b (plan points) standing at z."""
    post_mat = post_mat or rail_mat
    a, b = Vector((a[0], a[1], z)), Vector((b[0], b[1], z))
    objs = [K.tube(f'{prefix}-top', [a + Vector((0, 0, h)), b + Vector((0, 0, h))], r * 1.6, rail_mat, segs=segs),
            K.tube(f'{prefix}-bot', [a + Vector((0, 0, 0.08)), b + Vector((0, 0, 0.08))], r * 1.2, rail_mat, segs=segs)]
    n = max(1, int((b - a).length / step))
    for i in range(n + 1):
        p = a.lerp(b, i / n)
        objs.append(K.cylinder(f'{prefix}-p{i}', r, h, (p.x, p.y, z + h / 2), post_mat, segs=segs))
    return objs


def book_console(name, at, depth, height, material, accent='brass', thick=0.22):
    """A console bracket carved as a tumbling stack of books (top at at.z, against the wall
    at y = at.y, projecting toward -Y)."""
    objs = []
    at = Vector(at)
    n = 5
    rng = random.Random(name)
    for i in range(n):
        t = i / (n - 1)
        bh = height / n * 0.92
        bd = depth * (1 - 0.72 * t) + 0.04
        bw = thick * (1.0 - 0.12 * (i % 2))
        z = at.z - (i + 0.5) * height / n
        o = K.box(f'{name}-b{i}', (bw, bd, bh), (at.x + rng.uniform(-0.015, 0.015), at.y - bd / 2, z), material, bevel=0.012)
        o.rotation_euler = (0, 0, rng.uniform(-0.05, 0.05))
        objs.append(o)
        # gilt spine band on each volume
        objs.append(K.box(f'{name}-band{i}', (bw + 0.004, 0.012, bh * 0.22), (at.x, at.y - bd - 0.001, z + bh * 0.18), accent))
    # a scroll at the foot curling back to the wall
    objs.append(K.corbel(f'{name}-scroll', at - Vector((0, 0, height)), depth * 0.3, 0.22, material, thick=thick * 0.8))
    return objs


def oriel_base(prefix, cx, y, z, w, proj, material, steps=4):
    """Corbelled, stepped underside for an oriel: shrinking prisms below z (plan follows a
    canted bay of width w projecting proj)."""
    objs = []
    for i in range(steps):
        t = (i + 1) / steps
        ww = w * (1 - 0.55 * t)
        pp = proj * (1 - 0.8 * t)
        h = 0.11
        plan = [(cx - ww / 2, y), (cx + ww / 2, y), (cx + ww / 2 - pp * 0.6, y - pp), (cx - ww / 2 + pp * 0.6, y - pp)]
        objs.append(prism(f'{prefix}-step{i}', plan, z - (i + 1) * h, z - i * h, material, bevel=0.01))
    # a carved pendant drop at the foot
    objs.append(K.lathe(f'{prefix}-drop', [(0.0, -0.32), (0.05, -0.28), (0.09, -0.18), (0.06, -0.08), (0.1, 0.0), (0.0, 0.0)],
                        (cx, y - proj * 0.2, z - steps * 0.11), material, segs=10))
    return objs


def cage(prefix, c, r, h, bar_mat, tray_mat, bars=10):
    """A static domed birdcage hanging with its ring at c (cage below)."""
    objs = []
    c = Vector(c)
    base = c - Vector((0, 0, h + r * 0.7 + 0.06))
    objs.append(K.lathe(f'{prefix}-tray', [(0, 0), (r + 0.025, 0), (r + 0.03, 0.012), (r + 0.015, 0.045), (0, 0.045)], base, tray_mat, segs=12))
    for i in range(bars):
        a = 2 * math.pi * i / bars
        p0 = base + Vector((math.cos(a) * r, math.sin(a) * r, 0.04))
        p1 = base + Vector((math.cos(a) * r, math.sin(a) * r, h))
        p2 = base + Vector((math.cos(a) * r * 0.55, math.sin(a) * r * 0.55, h + r * 0.55))
        p3 = c - Vector((0, 0, 0.06))
        objs.append(K.tube(f'{prefix}-bar{i}', [p0, p1, p2, p3], 0.005, bar_mat, segs=3))
    objs.append(K.lathe(f'{prefix}-hoop', [(r + 0.008, -0.008), (r + 0.008, 0.008), (r - 0.004, 0.008), (r - 0.004, -0.008)],
                        base + Vector((0, 0, h * 0.55)), bar_mat, segs=14))
    objs.append(K.lathe(f'{prefix}-ring', [(0.03, -0.006), (0.03, 0.006), (0.02, 0.006), (0.02, -0.006)], c - Vector((0, 0, 0.03)), bar_mat, segs=8))
    return objs


def wall_bracket(prefix, at, arm, material, drop=0.0):
    """Wrought-iron bracket: a straight arm from the wall (at) toward -Y with a scrolled stay."""
    at = Vector(at)
    tip = at + Vector((0, -arm, 0))
    objs = [K.tube(f'{prefix}-arm', [at, tip], 0.018, material, segs=6),
            K.tube(f'{prefix}-stay', K.bezier_path(at - Vector((0, 0, arm * 0.6)), at + Vector((0, -arm * 0.25, -arm * 0.45)),
                                                    at + Vector((0, -arm * 0.6, -arm * 0.1)), at + Vector((0, -arm * 0.85, 0)), n=10), 0.012, material, segs=5),
            K.box(f'{prefix}-plate', (0.12, 0.03, arm * 0.75), (at.x, at.y + 0.0, at.z - arm * 0.3), material, bevel=0.008)]
    # scroll curl near the wall
    curl = [at + Vector((0, -0.08 - 0.07 * math.cos(a), -0.08 + 0.07 * math.sin(a))) for a in [i * 0.5 for i in range(12)]]
    objs.append(K.tube(f'{prefix}-curl', curl, 0.008, material, segs=4))
    if drop > 0:
        objs.append(K.tube(f'{prefix}-chain', [tip, tip - Vector((0, 0, drop))], 0.006, material, segs=4))
    return objs


def shift(objs, dy=0.0, dz=0.0, dx=0.0):
    for o in objs:
        o.location += Vector((dx, dy, dz))
    return objs


def window(prefix, o: Opening, base, frame_mat, **kw):
    """window_joinery wrapper (kept here so hero scripts read uniformly)."""
    return K.window_joinery(prefix, o, frame_mat, base=base, **kw)


class lite:
    """Context manager: dakit boxes get single-segment chamfers, and thin bars (glazing
    bars, balusters) none at all — halves the triangle count of joinery-heavy fronts."""

    def __init__(self, thin=0.045):
        self.thin = thin

    def __enter__(self):
        self.orig = K.box
        orig, thin = self.orig, self.thin

        def box(name, size, loc, material, bevel=0.0, rot=(0, 0, 0), segments=2, coll=None):
            if bevel and min(size) < thin:
                bevel = 0.0
            return orig(name, size, loc, material, bevel=bevel, rot=rot, segments=1, coll=coll)
        K.box = box
        return self

    def __exit__(self, *exc):
        K.box = self.orig
        return False


def circle_xz(cx, cz, r, n=20, rev=False):
    pts = [(cx + r * math.cos(2 * math.pi * i / n), cz + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
    return list(reversed(pts)) if rev else pts


def ring_xz(name, cx, cz, r0, r1, y, depth, material, n=20):
    """Flat moulded ring (an oculus frame) facing the street, front face at y."""
    return poly_wall(name, circle_xz(cx, cz, r1, n), depth, material, y=y, holes_xz=[circle_xz(cx, cz, r0, n)])


def torus(name, c, R, r, material, rot=(0, 0, 0), n=24, segs=6):
    """A ring of radius R (tube radius r) centred at c, lying in XY before `rot`."""
    pts = [Vector((R * math.cos(2 * math.pi * i / n), R * math.sin(2 * math.pi * i / n), 0)) for i in range(n + 1)]
    o = K.tube(name, pts, r, material, segs=segs)
    o.location = Vector(c)
    o.rotation_euler = rot
    return o


def place(objs, centre, phi, offset=0.0):
    """Move objects authored in a local facade frame (front plane y = 0, facing -Y) onto a
    face of a polygonal turret: rotate by phi about Z, push out by `offset`, move to centre."""
    from mathutils import Matrix
    K.bpy.context.view_layer.update()
    M = Matrix.Translation(Vector(centre)) @ Matrix.Rotation(phi, 4, 'Z') @ Matrix.Translation(Vector((0, -offset, 0)))
    for o in objs:
        o.matrix_world = M @ o.matrix_world
    return objs


def octagon(cx, cy, apothem, n=8):
    """Plan polygon of a regular n-gon whose faces sit at angles k·2π/n from -Y."""
    R = apothem / math.cos(math.pi / n)
    return [(cx + R * math.sin(math.pi / n + 2 * math.pi * k / n), cy - R * math.cos(math.pi / n + 2 * math.pi * k / n)) for k in range(n)]


def poly_offset(plan, d):
    """Grow a convex plan polygon outward by d (approximately, via its centroid)."""
    cx = sum(p[0] for p in plan) / len(plan)
    cy = sum(p[1] for p in plan) / len(plan)
    out = []
    for (x, y) in plan:
        v = Vector((x - cx, y - cy))
        L = v.length
        out.append((cx + v.x * (L + d) / L, cy + v.y * (L + d) / L))
    return out


def _clip(poly, axis_val, keep_above, comp=2):
    out = []
    n = len(poly)
    for i in range(n):
        a, b = poly[i], poly[(i + 1) % n]
        ina = (a[comp] >= axis_val) if keep_above else (a[comp] <= axis_val)
        inb = (b[comp] >= axis_val) if keep_above else (b[comp] <= axis_val)
        if ina:
            out.append(a)
        if ina != inb:
            t = (axis_val - a[comp]) / (b[comp] - a[comp])
            out.append(a.lerp(b, t))
    return out


def tile_poly(prefix, poly, material, course=0.22, thick=0.02, deck=None):
    """Tile/slate courses over any convex planar roof polygon (3D points): the polygon is cut
    into horizontal bands; each band is thickened and tipped so its lower edge stands proud.
    deck: optional material for a solid board under the courses."""
    pts = [Vector(p) for p in poly]
    n = (pts[1] - pts[0]).cross(pts[2] - pts[0]).normalized()
    if n.z < 0:
        n = -n
    zs = [p.z for p in pts]
    z0, z1 = min(zs), max(zs)
    rows = max(1, int((z1 - z0) / (course * max(0.2, math.sqrt(max(0.0, 1 - n.z * n.z))))))
    objs = []
    for i in range(rows):
        za = z0 + (z1 - z0) * i / rows
        zb = min(z1, z0 + (z1 - z0) * (i + 1) / rows + 0.02)
        band = _clip(_clip(pts, za, True), zb, False)
        if len(band) < 3:
            continue
        span = max(1e-4, zb - za)
        lifted = [p + n * (0.004 + (thick + 0.008) * (1 - (p.z - za) / span)) for p in band]
        objs.append(extrude_poly(f'{prefix}-{i}', lifted, -n * thick, material))
    if deck:
        objs.append(extrude_poly(f'{prefix}-deck', pts, -n * 0.06, deck))
    return objs
