"""
Small helpers for street pieces (lamp posts, arches, lanes) on top of dakit.

Everything here is additive: it only builds meshes with dakit.new_obj / dakit.mat,
so the shared kit's conventions (material names, world UVs, export) still apply.
"""
from __future__ import annotations

import math

import bmesh
from mathutils import Vector

import dakit as K


def lathe_fn(name, profile, material, segs=24, rfn=None, loc=(0, 0, 0), phase=0.0, cap_bottom=True, cap_top=True, coll=None):
    """Revolve a (radius, z) profile around Z; `rfn(angle, z, r) -> r` perturbs the radius
    (flutes, reeding, lobes). `phase` rotates the vertex ring (e.g. π/6 for a hexagon)."""
    bm = bmesh.new()
    rings = []
    for (r, z) in profile:
        ring = []
        for i in range(segs):
            a = 2 * math.pi * i / segs + phase
            rr = rfn(a, z, r) if (rfn and r > 1e-4) else r
            ring.append(bm.verts.new((rr * math.cos(a), rr * math.sin(a), z)))
        rings.append(ring)
    for j in range(len(rings) - 1):
        for i in range(segs):
            a, b = rings[j][i], rings[j][(i + 1) % segs]
            c, d = rings[j + 1][(i + 1) % segs], rings[j + 1][i]
            try:
                bm.faces.new((a, b, c, d))
            except ValueError:
                pass
    if cap_bottom and profile[0][0] > 1e-4:
        bm.faces.new(list(reversed(rings[0])))
    if cap_top and profile[-1][0] > 1e-4:
        bm.faces.new(rings[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = K.new_obj(name, bm, material, coll)
    o.location = Vector(loc)
    return o


def flutes(n, depth, z0, z1, sharp=3.0, fade=0.03):
    """Radius function cutting n concave flutes between z0 and z1 (softly faded at the ends)."""
    def f(a, z, r):
        if z < z0 or z > z1:
            return r
        k = min(1.0, (z - z0) / fade, (z1 - z) / fade) if fade > 0 else 1.0
        c = 0.5 + 0.5 * math.cos(a * n)
        return r - depth * k * (c ** sharp)
    return f


def prism_ring(name, pts2d, z0, z1, material, coll=None):
    """Extrude a closed 2D polygon (x, y) from z0 to z1 (solid)."""
    bm = bmesh.new()
    lo = [bm.verts.new((x, y, z0)) for (x, y) in pts2d]
    hi = [bm.verts.new((x, y, z1)) for (x, y) in pts2d]
    n = len(pts2d)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
    bm.faces.new(list(reversed(lo)))
    bm.faces.new(hi)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return K.new_obj(name, bm, material, coll)


def strut(name, a, b, size, material, bevel=0.0, coll=None, round_segs=0):
    """A bar from a to b: square section (size), or round if round_segs > 0."""
    a, b = Vector(a), Vector(b)
    d = b - a
    if round_segs:
        o = K.cylinder(name, size / 2, d.length, (a + b) / 2, material, segs=round_segs, coll=coll)
    else:
        o = K.box(name, (size, size, d.length), (a + b) / 2, material, bevel=bevel, coll=coll)
    o.rotation_mode = 'QUATERNION'
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    return o


def scroll_path(cx, cz, r0, turns=1.6, shrink=0.75, start=0.0, mirror=1, y=0.0, n=28, plane='xz'):
    """A flat spiral (C/S-scroll volute) in the XZ plane (or YZ)."""
    pts = []
    for i in range(n + 1):
        t = i / n
        a = start + t * turns * 2 * math.pi
        r = r0 * (1 - shrink * t)
        u, v = mirror * math.cos(a) * r, math.sin(a) * r
        pts.append(Vector((cx + u, y, cz + v)) if plane == 'xz' else Vector((y, cx + u, cz + v)))
    return pts


def poly_tube(name, pts, radius, material, segs=6, coll=None):
    """Round tube along a polyline that may curl in any plane (uses a stable frame)."""
    bm = bmesh.new()
    pts = [Vector(p) for p in pts]
    n = len(pts)
    rings = []
    prev_side = None
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        ref = Vector((0, 1, 0)) if abs(t.y) < 0.9 else Vector((1, 0, 0))
        side = t.cross(ref).normalized() if prev_side is None else (prev_side - t * prev_side.dot(t)).normalized()
        if side.length < 1e-6:
            side = t.cross(ref).normalized()
        prev_side = side
        up = t.cross(side).normalized()
        rings.append([bm.verts.new(p + (side * math.cos(2 * math.pi * k / segs) + up * math.sin(2 * math.pi * k / segs)) * radius)
                      for k in range(segs)])
    for j in range(n - 1):
        for k in range(segs):
            a, b = rings[j][k], rings[j][(k + 1) % segs]
            c, d = rings[j + 1][(k + 1) % segs], rings[j + 1][k]
            bm.faces.new((a, b, c, d))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return K.new_obj(name, bm, material, coll)


def arch_ring(name, cx, spring, r_in, r_out, y0, y1, material, a0=0.0, a1=math.pi, steps=24, coll=None):
    """A solid semicircular (or partial) ring in the XZ plane, from y0 to y1 deep."""
    bm = bmesh.new()
    inner, outer = [], []
    for i in range(steps + 1):
        a = a0 + (a1 - a0) * i / steps
        inner.append((cx + r_in * math.cos(a), spring + r_in * math.sin(a)))
        outer.append((cx + r_out * math.cos(a), spring + r_out * math.sin(a)))
    loop = outer + list(reversed(inner))
    front = [bm.verts.new((x, y0, z)) for (x, z) in loop]
    back = [bm.verts.new((x, y1, z)) for (x, z) in loop]
    m = len(loop)
    for i in range(m):
        j = (i + 1) % m
        bm.faces.new((front[i], front[j], back[j], back[i]))
    # caps as quads between inner/outer
    for i in range(steps):
        for ring in (front, back):
            o0, o1 = ring[i], ring[i + 1]
            i0, i1 = ring[m - 1 - i], ring[m - 2 - i]
            bm.faces.new((o0, o1, i1, i0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return K.new_obj(name, bm, material, coll)


def voussoir(name, cx, spring, r_in, r_out, a0, a1, y0, y1, material, bevel=0.0, steps=2, coll=None):
    """One wedge stone/brick of an arch between angles a0..a1 (radians, XZ plane)."""
    bm = bmesh.new()
    loop = []
    for i in range(steps + 1):
        a = a0 + (a1 - a0) * i / steps
        loop.append((cx + r_out * math.cos(a), spring + r_out * math.sin(a)))
    for i in range(steps + 1):
        a = a1 - (a1 - a0) * i / steps
        loop.append((cx + r_in * math.cos(a), spring + r_in * math.sin(a)))
    front = [bm.verts.new((x, y0, z)) for (x, z) in loop]
    back = [bm.verts.new((x, y1, z)) for (x, z) in loop]
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    m = len(loop)
    for i in range(m):
        j = (i + 1) % m
        bm.faces.new((front[i], front[j], back[j], back[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=1, affect='EDGES', clamp_overlap=True)
    return K.new_obj(name, bm, material, coll)


def arc_moulding(name, profile, cx, cz, a0, a1, material, steps=24, coll=None, cap=True):
    """Revolve a (radial, y) moulding profile around a horizontal axis along Y through (cx, ·, cz),
    from angle a0 to a1 in the XZ plane: archivolts, hood moulds, round pediments."""
    bm = bmesh.new()
    rings = []
    for i in range(steps + 1):
        a = a0 + (a1 - a0) * i / steps
        c, s = math.cos(a), math.sin(a)
        rings.append([bm.verts.new((cx + r * c, y, cz + r * s)) for (r, y) in profile])
    m = len(profile)
    for i in range(steps):
        for k in range(m - 1):
            try:
                bm.faces.new((rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k]))
            except ValueError:
                pass
    if cap:
        for ring in (rings[0], rings[-1]):
            try:
                bm.faces.new(ring)
            except ValueError:
                pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return K.new_obj(name, bm, material, coll)


def wall_box(name, x0, x1, y0, y1, z0, z1, material, bevel=0.0, coll=None):
    return K.box(name, (x1 - x0, y1 - y0, z1 - z0), ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), material, bevel=bevel, coll=coll)


class lite:
    """Context manager: dakit boxes bevel with one segment (≈ 26 faces instead of ≈ 98)
    while building long runs of small parts (timber framing, joists, glazing bars)."""
    def __enter__(self):
        self._box = K.box
        orig = self._box

        def box(name, size, loc, material, bevel=0.0, rot=(0, 0, 0), segments=2, coll=None):
            return orig(name, size, loc, material, bevel=bevel, rot=rot, segments=1, coll=coll)
        K.box = box
        return self

    def __exit__(self, *exc):
        K.box = self._box
        return False
