"""
fillerkit — parametric parts for the LEFT-side filler townhouses (headless Blender).

Every building script configures a `House` and adds its signature features:

    h = House('sugarplums-sweet-shop', W=6.0)
    h.shopfront(G=3.9, floor=0.16, items=[...], paint=..., trim=...)
    h.storey(h=2.9, jetty=0.3, wall='render', windows=[Win(...), ...])
    h.profile_roof(...)            # or h.hip_roof / h.parapet ...
    h.chimney(...); h.lantern(...); h.hang(...)
    h.finish(lean=..., twist=..., rack=...)

Conventions follow dakit: facade along X (exactly ±W/2), street toward −Y, the
ground-floor front face on y = 0, depth to +Y. Upper storeys step toward the street
(`yf` < 0) by their jetties; `finish()` applies a crooked lean that keeps the party
walls on x = ±W/2 (sideways racking fades to zero at the walls) so the frontage
contract holds exactly.
"""
from __future__ import annotations

import math
import random
from dataclasses import dataclass, field

import bpy  # noqa: F401
import bmesh
from mathutils import Vector

import dakit as K
from dakit import Opening

FOLIAGE = 'tint:plaster:#5a7f3e'
WARM = 'interior:#ffb070'
DIM = 'interior:#6a7c98'


# ---------------------------------------------------------------------------
# small mesh helpers
# ---------------------------------------------------------------------------

def shift(objs, dx=0.0, dy=0.0, dz=0.0):
    for o in objs:
        o.location.x += dx
        o.location.y += dy
        o.location.z += dz
    return objs


def poly_slab(name, pts, ext, material):
    """Planar polygon (any shape, may be concave) extruded by vector `ext`."""
    bm = bmesh.new()
    vs = [bm.verts.new(Vector(p)) for p in pts]
    f = bm.faces.new(vs)
    res = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=Vector(ext), verts=[v for v in res['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return K.new_obj(name, bm, material)


def quad_box(bm, c, skip=()):
    """Add a hexahedron from 8 corners: c[0..3] bottom ring, c[4..7] top ring (same order).
    skip: face indices to omit (0 bottom, 1 top, 2..5 sides 01, 12, 23, 30) where they're hidden."""
    v = [bm.verts.new(p) for p in c]
    for i, f in enumerate(((0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0))):
        if i in skip:
            continue
        try:
            bm.faces.new([v[i] for i in f])
        except ValueError:
            pass


def finish_bm(name, bm, material):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return K.new_obj(name, bm, material)


def beam(name, a, b, w, d, material, up=Vector((0, 0, 1))):
    """Rectangular beam between two arbitrary points (w across, d along `up`-ish)."""
    a, b = Vector(a), Vector(b)
    t = (b - a).normalized()
    s = t.cross(up)
    if s.length < 1e-4:
        s = t.cross(Vector((0, -1, 0)))
    s.normalize()
    u = s.cross(t).normalized()
    bm = bmesh.new()
    c = []
    for p in (a, b):
        pass
    ring = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    corners = [a + s * (i * w / 2) + u * (j * d / 2) for (i, j) in ring] + [b + s * (i * w / 2) + u * (j * d / 2) for (i, j) in ring]
    c = [corners[0], corners[4], corners[5], corners[1], corners[3], corners[7], corners[6], corners[2]]
    quad_box(bm, c)
    return finish_bm(name, bm, material)


def wall_poly(name, outline, thickness, material, openings=(), base=0.0, y=0.0):
    """Like dakit.wall but with any outer outline [(x, z)] (gables, stepped or shaped parapets).
    Front face on y, thickness toward +Y; opening z is relative to `base`."""
    bm = bmesh.new()
    loops = [list(outline)] + [[(x, base + zz) for (x, zz) in K._opening_outline(o)] for o in openings]
    edges = []
    for loop in loops:
        vs = [bm.verts.new((x, y, zz)) for (x, zz) in loop]
        for i in range(len(vs)):
            edges.append(bm.edges.new((vs[i], vs[(i + 1) % len(vs)])))
    res = bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=edges, normal=Vector((0, -1, 0)))
    faces = [f for f in res['geom'] if isinstance(f, bmesh.types.BMFace)]

    def inside(px, pz, poly):
        c = False
        j = len(poly) - 1
        for i in range(len(poly)):
            xi, zi = poly[i]
            xj, zj = poly[j]
            if ((zi > pz) != (zj > pz)) and (px < (xj - xi) * (pz - zi) / ((zj - zi) or 1e-9) + xi):
                c = not c
            j = i
        return c
    holes = [[(x, base + zz) for (x, zz) in K._opening_outline(o)] for o in openings]
    kill = []
    for f in faces:
        cx = sum(v.co.x for v in f.verts) / len(f.verts)
        cz = sum(v.co.z for v in f.verts) / len(f.verts)
        if any(inside(cx, cz, h) for h in holes) or not inside(cx, cz, outline):
            kill.append(f)
    bmesh.ops.delete(bm, geom=kill, context='FACES_ONLY')
    for f in bm.faces:
        if f.normal.y > 0:
            f.normal_flip()
    ext = bmesh.ops.extrude_face_region(bm, geom=list(bm.faces))
    bmesh.ops.translate(bm, vec=Vector((0, thickness, 0)), verts=[v for v in ext['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return K.new_obj(name, bm, material)


def star(name, x, y, z, r, material, points=5, inner=0.45, depth=0.04, rot=0.0):
    """Flat star rosette facing the street."""
    pts = []
    for i in range(points * 2):
        a = rot + math.pi / 2 + math.pi * i / points
        rr = r if i % 2 == 0 else r * inner
        pts.append((x + rr * math.cos(a), y, z + rr * math.sin(a)))
    return poly_slab(name, pts, (0, depth, 0), material)


def sweep_split(name, prof, path, material, max_turn=55.0, **kw):
    """dakit.sweep, but broken at sharp corners (where a mitre would spike)."""
    pts = [Vector(p) for p in path]
    runs, cur = [], [pts[0]]
    for i in range(1, len(pts) - 1):
        cur.append(pts[i])
        a = (pts[i] - pts[i - 1]).normalized()
        b = (pts[i + 1] - pts[i]).normalized()
        if math.degrees(a.angle(b)) > max_turn:
            runs.append(cur)
            cur = [pts[i]]
    cur.append(pts[-1])
    runs.append(cur)
    return [K.sweep(f'{name}{k}', prof, r, material, **kw) for k, r in enumerate(runs) if len(r) > 1]


def outline_xlim(outline):
    """xlim(z) for hung_courses: horizontal extent of a polygon outline [(x, z)] at height z."""
    def f(z):
        xs = []
        n = len(outline)
        for i in range(n):
            (xa, za), (xb, zb) = outline[i], outline[(i + 1) % n]
            if (za <= z <= zb or zb <= z <= za) and abs(zb - za) > 1e-9:
                xs.append(xa + (xb - xa) * (z - za) / (zb - za))
        return (min(xs), max(xs)) if len(xs) >= 2 else (0.0, 0.0)
    return f


def cage(name, x, y, z, r=0.17, h=0.4, mat='brass'):
    """Domed birdcage hanging with its top at z."""
    K.lathe(f'{name}-dome', [(r, 0), (r, 0.02), (r * 0.82, 0.1), (r * 0.4, 0.17), (0.02, 0.2), (0.0, 0.22)], (x, y, z - 0.22), mat, segs=12)
    K.cylinder(f'{name}-base', r + 0.02, 0.04, (x, y, z - 0.22 - h), mat, segs=12)
    for k in range(10):
        a = 2 * math.pi * k / 10
        K.box(f'{name}-bar{k}', (0.01, 0.01, h), (x + (r - 0.005) * math.cos(a), y + (r - 0.005) * math.sin(a), z - 0.22 - h / 2), mat)
    K.lathe(f'{name}-ring', [(0.0, 0.0), (0.02, 0.0), (0.02, 0.06), (0.0, 0.06)], (x, y, z - 0.02), mat, segs=6)


def owl(name, x, y, z, s=1.0, body='tint:oak:#8a6a48', face='tint:plaster:#e8dcc0', yaw=0.0):
    """A perched owl (about 0.4 m tall at s = 1): egg body, facial disc, ear tufts, amber eyes."""
    K.lathe(f'{name}-body', [(0.0, 0.0), (0.1 * s, 0.02 * s), (0.14 * s, 0.12 * s), (0.13 * s, 0.24 * s), (0.11 * s, 0.32 * s), (0.12 * s, 0.38 * s),
                             (0.08 * s, 0.44 * s), (0.0, 0.46 * s)], (x, y, z), body, segs=8)
    fy = y - 0.1 * s * math.cos(yaw)
    fx = x + 0.1 * s * math.sin(yaw)
    K.cylinder(f'{name}-face', 0.09 * s, 0.02, (fx, fy, z + 0.36 * s), face, segs=10, rot=(math.pi / 2, 0, -yaw))
    for sx in (-1, 1):
        ex = fx + sx * 0.04 * s * math.cos(yaw)
        ey = fy - 0.012 + sx * 0.04 * s * math.sin(yaw)
        K.cylinder(f'{name}-eye{sx}', 0.022 * s, 0.02, (ex, ey, z + 0.37 * s), 'glow:#ffb020:2', segs=6, rot=(math.pi / 2, 0, -yaw))
        K.cylinder(f'{name}-ear{sx}', 0.03 * s, 0.1 * s, (x + sx * 0.07 * s * math.cos(yaw), y + sx * 0.07 * s * math.sin(yaw), z + 0.47 * s), body,
                   segs=5, r2=0.0)
    K.cylinder(f'{name}-beak', 0.015 * s, 0.05 * s, (fx, fy - 0.02, z + 0.33 * s), 'tint:brass:#806020', segs=4, r2=0.0, rot=(math.pi, 0, 0))


def gable_room(name, outline, y, material, shrink=0.12, depth=0.35):
    """Inside-out room shaped like a gable outline [(x, z)], just behind a gable wall at y
    (so lit windows/holes in a gable never poke a box through the roof slopes)."""
    cx = sum(p[0] for p in outline) / len(outline)
    cz = sum(p[1] for p in outline) / len(outline)
    pts = []
    for (x, z) in outline:
        d = Vector((x - cx, z - cz))
        L = d.length
        k = max(0.0, (L - shrink) / L) if L > 1e-6 else 0.0
        pts.append((cx + (x - cx) * k, y, cz + (z - cz) * k))
    return poly_slab(name, pts, (0, depth, 0), material)


def lerp(a, b, t):
    return a + (b - a) * t


# ---------------------------------------------------------------------------
# tiled roof planes, hung tiles, weatherboard
# ---------------------------------------------------------------------------

def tiled_slope(name, ea, eb, ra, rb, material, rng, course=0.19, th=0.024, out=None, segs=(2, 4), slip=0.03, deck=True,
                deck_mat=None, lift=0.03):
    """Courses of tiles/slates on a planar quad (or triangle) from the eave line ea→eb up to ra→rb.

    Each course is a thin slab whose lower edge kicks out (lift) so the roof reads as overlapping
    courses; courses are broken into a few jittered runs and the odd slipped slate.
    """
    ea, eb, ra, rb = Vector(ea), Vector(eb), Vector(ra), Vector(rb)
    mid_e, mid_r = (ea + eb) / 2, (ra + rb) / 2
    slope = (mid_r - mid_e)
    L = slope.length
    along = (eb - ea).normalized() if (eb - ea).length > 1e-6 else (rb - ra).normalized()
    n = along.cross(slope.normalized()).normalized()
    if out is not None and n.dot(Vector(out)) < 0:
        n = -n
    elif out is None and n.z < 0:
        n = -n
    rows = max(2, int(math.ceil(L / course)))
    bm = bmesh.new()

    def P(u, t, h):
        return lerp(lerp(ea, ra, t), lerp(eb, rb, t), u) + n * h

    for r in range(rows):
        t0 = r / rows
        t1 = min(1.0, (r + 1.45) / rows)
        k = rng.randint(*segs)
        cuts = [0.0] + sorted(rng.uniform(0.15, 0.85) for _ in range(k - 1)) + [1.0]
        for j in range(k):
            u0, u1 = cuts[j], cuts[j + 1]
            l0 = lift + rng.uniform(-0.006, 0.01)
            l1 = lift + rng.uniform(-0.006, 0.01)
            base = [P(u0, t0, l0), P(u1, t0, l1), P(u1, t1, 0.004), P(u0, t1, 0.004)]
            top = [p + n * th for p in base]
            quad_box(bm, base + top, skip=(0, 4))
        if slip and rng.random() < slip * 6:
            u = rng.uniform(0.1, 0.9)
            w = 0.22 / max(0.3, (lerp(eb, rb, t0) - lerp(ea, ra, t0)).length)
            c = [P(u, t0 - 0.4 / rows, lift + 0.02), P(u + w, t0 - 0.35 / rows, lift + 0.02), P(u + w, t0 + 0.6 / rows, 0.03), P(u, t0 + 0.6 / rows, 0.03)]
            quad_box(bm, c + [p + n * th for p in c])
    objs = [finish_bm(name, bm, material)]
    if deck:
        bm = bmesh.new()
        c = [ea - n * 0.02, eb - n * 0.02, rb - n * 0.02, ra - n * 0.02]
        quad_box(bm, c + [p + n * 0.025 for p in c])
        objs.append(finish_bm(name + '-deck', bm, deck_mat or material))
    return objs


def hung_courses(name, x0, x1, z0, z1, y, material, rng, openings=(), base=0.0, course=0.15, th=0.02, lift=0.025, margin=0.09,
                 boards=False, jitter=0.006, xlim=None):
    """Tile hanging (or weatherboarding with boards=True) on a vertical face at y, skipping openings.
    Openings use wall-relative z (as dakit.Opening) above `base`."""
    bm = bmesh.new()
    rows = max(1, int((z1 - z0) / course))
    step = (z1 - z0) / rows
    for r in range(rows):
        za = z0 + r * step
        zb = za + step * (1.35 if not boards else 1.2)
        zb = min(zb, z1)
        blocked = []
        for o in openings:
            oz0, oz1 = base + o.z - 0.05, base + o.z + o.h + 0.1
            if zb > oz0 and za < oz1:
                blocked.append((o.x - o.w / 2 - margin, o.x + o.w / 2 + margin))
        blocked.sort()
        rx0, rx1 = x0, x1
        if xlim:
            lo_a, hi_a = xlim(za)
            lo_b, hi_b = xlim(zb)
            rx0, rx1 = max(x0, lo_a, lo_b), min(x1, hi_a, hi_b)
            if rx1 - rx0 < 0.06:
                continue
        spans, cur = [], rx0
        for (a, b) in blocked:
            if a > cur:
                spans.append((cur, a))
            cur = max(cur, b)
        if cur < rx1:
            spans.append((cur, rx1))
        for (a, b) in spans:
            a, b = max(a, rx0), min(b, rx1)
            if b - a < 0.06:
                continue
            # break long runs so courses read as hand-laid
            pieces = max(1, int((b - a) / (1.6 if boards else 0.9)))
            for p in range(pieces):
                pa, pb = a + (b - a) * p / pieces, a + (b - a) * (p + 1) / pieces
                l0 = lift + rng.uniform(-jitter, jitter)
                l1 = lift + rng.uniform(-jitter, jitter)
                c = [Vector((pa, y - l0, za)), Vector((pb, y - l1, za)), Vector((pb, y - 0.004, zb)), Vector((pa, y - 0.004, zb))]
                quad_box(bm, c + [Vector((q.x, q.y - th, q.z)) for q in c], skip=(0, 4))
    return finish_bm(name, bm, material)


# ---------------------------------------------------------------------------
# windows
# ---------------------------------------------------------------------------

@dataclass
class Win:
    x: float
    z: float                 # sill height above the storey floor
    w: float
    h: float
    arch: str = 'flat'
    rise: float = 0.0
    cols: int = 2
    rows: int = 3
    kind: str = 'window'     # window | oriel | bow | blind | boarded | door (balcony door)
    lit: str = WARM
    sill: bool = True
    lintel: str | None = None
    keystone: bool = False
    architrave: str | None = None
    shutters: str | None = None
    box: bool = False         # window box with flowers
    flowers: str = 'tint:plaster:#c8486a'
    hood: str | None = None   # 'pediment' | 'flat' | 'segment'
    meeting: bool = False     # sash meeting rail
    proj: float = 0.45        # oriel / bow projection
    facets: int = 3
    recess: float = 0.1
    frame: str | None = None  # override frame material

    def opening(self) -> Opening:
        return Opening(self.x, self.z, self.w, self.h, arch=self.arch, rise=self.rise)


# ---------------------------------------------------------------------------
# the house
# ---------------------------------------------------------------------------

class House:
    def __init__(self, sid: str, W: float, D: float = 7.5, seed=None):
        self.sid = sid
        self.W = W
        self.hx = W / 2
        self.D = D
        self.rng = random.Random(seed or sid)
        self.z = 0.0          # current storey base
        self.yf = 0.0         # current storey front plane
        self.G = 0.0
        self.storeys = []     # (z0, h, yf)
        self.n_display = 0
        self.n_door = 0
        self.n_lamp = 0
        self.n_fascia = 0
        self.n_hang = 0
        self.side_mat = 'brick'
        self.timber = 'tint:oak:#3b2618'
        self.trim = 'paint-cream'
        self.sill_mat = 'sandstone'
        K.BOX_SEGMENTS = 1
        K.MIN_BEVEL = 0.009

    # ---- shells ---------------------------------------------------------------
    def _box_walls(self, z, h, yf, front=True, back=True):
        hx, D = self.hx, self.D
        for sx in (-1, 1):
            K.box(f'party{sx}-{z:.2f}', (0.3, D - (yf + 0.3), h), (sx * (hx - 0.15), (yf + 0.3 + D) / 2, z + h / 2), self.side_mat)
        if back:
            K.box(f'back-{z:.2f}', (self.W - 0.6, 0.3, h), (0, D - 0.15, z + h / 2), self.side_mat)

    def room(self, x, z, w, h, yf, lit=WARM, depth=0.9):
        """Inside-out lit room box behind an upper window (back faces render in game)."""
        return K.box(f'room-{x:.2f}-{z:.2f}', (w + 0.3, depth, h + 0.3), (x, yf + 0.3 + depth / 2, z + h / 2), lit)

    def window(self, prefix, wd: Win, base, yf, frame_mat=None, wall_t=0.3):
        """Joinery, sill, dressings and room box for an opening already cut in a wall at y = yf."""
        frame_mat = wd.frame or frame_mat or self.trim
        o = wd.opening()
        objs = []
        if wd.kind in ('window', 'door'):
            objs += K.window_joinery(prefix, o, frame_mat, base=base, cols=wd.cols, rows=wd.rows, sill=wd.sill and wd.kind == 'window',
                                     sill_mat=self.sill_mat, recess=wd.recess, lintel_mat=wd.lintel, keystone=wd.keystone,
                                     architrave_mat=wd.architrave)
            if wd.meeting:
                objs.append(K.box(f'{prefix}-meet', (wd.w - 0.1, 0.06, 0.06), (wd.x, wd.recess + 0.01, base + wd.z + wd.h * 0.5), frame_mat, bevel=0.01))
            if wd.lit:
                self.room(wd.x, base + wd.z, wd.w, wd.h, yf, wd.lit)
        elif wd.kind == 'blind':
            # painted-out "blind" window: recessed panel with a sill
            objs.append(K.box(f'{prefix}-blind', (wd.w, 0.06, wd.h), (wd.x, 0.2, base + wd.z + wd.h / 2), frame_mat, bevel=0.01))
        elif wd.kind == 'boarded':
            objs += K.window_joinery(prefix, o, frame_mat, base=base, cols=1, rows=1, sill_mat=self.sill_mat, recess=wd.recess)
            for k in range(max(2, int(wd.h / 0.3))):
                pl = K.box(f'{prefix}-board{k}', (wd.w + 0.12, 0.03, 0.16), (wd.x, -0.03, base + wd.z + 0.25 + k * 0.29), 'tint:oak:#6a5236', bevel=0.008)
                pl.rotation_euler = (0, self.rng.uniform(-0.14, 0.14), 0)
                objs.append(pl)
            self.room(wd.x, base + wd.z, wd.w, wd.h, yf, DIM)
        if wd.hood == 'pediment':
            hw = wd.w / 2 + 0.16
            zt = base + wd.z + wd.h + (0.12 if not wd.lintel else 0.24)
            objs.append(K.box(f'{prefix}-hd-ent', (wd.w + 0.36, 0.12, 0.1), (wd.x, -0.06, zt + 0.05), frame_mat, bevel=0.015))
            objs.append(poly_slab(f'{prefix}-hd-ped', [(wd.x - hw, -0.12, zt + 0.1), (wd.x + hw, -0.12, zt + 0.1), (wd.x, -0.12, zt + 0.1 + hw * 0.38)],
                                  (0, 0.12, 0), frame_mat))
        elif wd.hood == 'flat':
            zt = base + wd.z + wd.h + 0.08
            objs.append(K.sweep(f'{prefix}-hd', K.PROFILE['string'], [Vector((wd.x - wd.w / 2 - 0.14, 0, zt)), Vector((wd.x + wd.w / 2 + 0.14, 0, zt))], frame_mat))
            for sx in (-1, 1):
                objs.append(K.corbel(f'{prefix}-hdc{sx}', Vector((wd.x + sx * (wd.w / 2 + 0.07), 0, zt)), 0.08, 0.22, frame_mat, thick=0.07))
        if wd.shutters:
            for sx in (-1, 1):
                sw = wd.w / 2 * 0.95
                sh = K.box(f'{prefix}-sh{sx}', (sw, 0.04, wd.h - 0.04), (0, 0, 0), wd.shutters, bevel=0.008)
                ang = sx * self.rng.uniform(0.15, 0.5)
                hxp = wd.x + sx * (wd.w / 2 + 0.03)
                sh.location = (hxp + sx * math.cos(ang) * sw / 2, -0.04 - math.sin(abs(ang)) * sw / 2, base + wd.z + wd.h / 2)
                sh.rotation_euler = (0, 0, -ang)
                objs.append(sh)
                for k in range(2):
                    p = K.box(f'{prefix}-shp{sx}{k}', (sw - 0.12, 0.02, wd.h / 2 - 0.16), (0, 0, 0), wd.shutters, bevel=0.006)
                    p.location = (sh.location.x - math.sin(ang) * 0.0, sh.location.y - 0.025, base + wd.z + wd.h * (0.27 + 0.48 * k))
                    p.rotation_euler = (0, 0, -ang)
                    objs.append(p)
        if wd.box:
            bz = base + wd.z - 0.02
            objs.append(K.box(f'{prefix}-wbox', (wd.w + 0.1, 0.24, 0.2), (wd.x, -0.2, bz + 0.1), 'tint:oak:#5a3a22', bevel=0.015))
            for k in range(max(3, int(wd.w / 0.2))):
                x = wd.x - wd.w / 2 + 0.06 + k * (wd.w - 0.1) / max(1, int(wd.w / 0.2) - 1)
                hgt = self.rng.uniform(0.14, 0.3)
                objs.append(K.box(f'{prefix}-leaf{k}', (0.2, 0.18, hgt), (x, -0.22 + self.rng.uniform(-0.03, 0.03), bz + 0.15 + hgt / 2), FOLIAGE, bevel=0.06))
                if self.rng.random() < 0.6:
                    objs.append(K.cylinder(f'{prefix}-fl{k}', 0.045, 0.05, (x + self.rng.uniform(-0.05, 0.05), -0.27, bz + 0.2 + hgt), wd.flowers, segs=5))
        shift(objs, dy=yf)
        return objs

    def oriel(self, prefix, wd: Win, base, yf, frame_mat, stall_mat, roof_mat='lead', corbel_mat=None, lit=WARM, drop=True):
        objs, info = K.bow_window(prefix, wd.x, base + wd.z - 0.4, wd.w, wd.h, wd.proj, frame_mat, facets=wd.facets, cols_per=wd.cols,
                                  rows=wd.rows, roof_mat=roof_mat, stall_mat=stall_mat, sill_h=0.4, corbels=False)
        for sx in (-1, 1):
            objs.append(K.corbel(f'{prefix}-cb{sx}', Vector((wd.x + sx * (wd.w / 2 - 0.16), -0.02, base + wd.z - 0.4)), wd.proj * 0.8, 0.7,
                                 corbel_mat or frame_mat, thick=0.12))
        if drop:
            objs.append(K.lathe(f'{prefix}-drop', [(0.0, -0.38), (0.05, -0.3), (0.07, -0.18), (0.04, -0.1), (0.08, 0.0), (0.0, 0.0)],
                                (wd.x, -wd.proj * 0.7, base + wd.z - 0.4), corbel_mat or frame_mat, segs=10))
        self.room(wd.x, base + wd.z, wd.w - 0.12, wd.h, yf, lit)
        shift(objs, dy=yf)
        return objs

    # ---- ground storey -----------------------------------------------------------
    def shopfront(self, G, floor, items, *, paint, trim=None, wall_mat=None, gold='brass', fascia_h=0.52, fascia_inset=None,
                  pilaster='fluted', pil_w=0.3, piers=(), plinth_mat='sandstone', glow='#ffb060', consoles=True, door_leaf=None,
                  fascia_ground=None, cornice='fascia_top', stall_mat=None, panel_stall=True):
        """Ground storey: shopfront wall with real openings, pilasters, consoles, fascia + cornice,
        bow/flat display windows (display.N anchors) and doors (door.N anchors)."""
        self.G = G
        hx, W = self.hx, self.W
        trim = trim or paint
        wall_mat = wall_mat or paint
        stall_mat = stall_mat or paint
        self.trim = trim
        rng = self.rng
        openings = []
        for it in items:
            k = it['kind']
            if k == 'door':
                it.setdefault('h', 2.2)
                it.setdefault('transom', 0.4)
                openings.append(Opening(it['x'], 0.0, it['w'] + 0.04, floor + it['h'] + it['transom'] + 0.04))
            elif k in ('bow', 'canted'):
                it.setdefault('sill', 0.6)
                openings.append(Opening(it['x'], it['sill'] + 0.02, it['w'] - 0.14, it['h'] + 0.06))
            elif k == 'win':
                openings.append(Opening(it['x'], it['sill'], it['w'], it['h'], arch=it.get('arch', 'flat'), rise=it.get('rise', 0.0)))
            elif k == 'flat':
                it.setdefault('sill', 0.62)
                openings.append(Opening(it['x'], it['sill'], it['w'], it['h'], arch=it.get('arch', 'flat'), rise=it.get('rise', 0.0)))
        K.wall('gf-front', W, G, 0.3, wall_mat, openings=openings)
        self._box_walls(0.0, G, 0.0)
        # plinth (skips doors and bows)
        cuts = sorted((it['x'] - it['w'] / 2 - (0.02 if it['kind'] == 'door' else 0.0), it['x'] + it['w'] / 2 + (0.02 if it['kind'] == 'door' else 0.0))
                      for it in items if it['kind'] in ('door', 'bow', 'canted'))
        cur = -hx
        for (a, b) in cuts + [(hx, hx)]:
            if a - cur > 0.05:
                K.sweep(f'gf-plinth{cur:.2f}', [(0, 0), (0.05, 0), (0.05, 0.22), (0.03, 0.26), (0, 0.27)], [Vector((cur, 0, 0)), Vector((a, 0, 0))], plinth_mat)
            cur = max(cur, b)
        # fascia zone
        corn_h = 0.16
        fz1 = G - corn_h
        fz0 = fz1 - fascia_h
        fin = fascia_inset if fascia_inset is not None else pil_w
        # pilasters
        pxs = [-hx + pil_w / 2, hx - pil_w / 2] + list(piers)
        for i, px in enumerate(pxs):
            ph = fz0 - 0.08
            K.box(f'gf-pb{i}', (pil_w + 0.04, 0.13, 0.42), (px, -0.065, 0.21), trim, bevel=0.02)
            if pilaster == 'column':
                K.lathe(f'gf-col{i}', [(pil_w * 0.42, 0.42), (pil_w * 0.38, 0.5), (pil_w * 0.34, ph - 0.2), (pil_w * 0.42, ph - 0.1), (pil_w * 0.42, ph)],
                        (px, -pil_w * 0.42, 0), trim, segs=14)
            else:
                K.box(f'gf-ps{i}', (pil_w - 0.06, 0.09, ph - 0.42), (px, -0.045, 0.42 + (ph - 0.42) / 2), trim, bevel=0.015)
                if pilaster == 'fluted':
                    for k in range(3):
                        K.box(f'gf-fl{i}-{k}', (0.028, 0.02, ph - 0.7), (px - 0.075 + k * 0.075, -0.095, 0.56 + (ph - 0.7) / 2), trim, bevel=0.008)
                elif pilaster == 'panel':
                    K.box(f'gf-pp{i}', (pil_w - 0.14, 0.02, ph - 0.8), (px, -0.1, 0.42 + (ph - 0.42) / 2), gold, bevel=0.006)
            K.box(f'gf-cap{i}', (pil_w + 0.06, 0.15, 0.1), (px, -0.075, ph - 0.05), trim, bevel=0.02)
            K.box(f'gf-cap2-{i}', (pil_w + 0.02, 0.12, 0.06), (px, -0.06, ph - 0.13), trim, bevel=0.01)
        if consoles:
            for sx in (-1, 1):
                K.corbel(f'gf-console{sx}', Vector((sx * (hx - pil_w / 2), -0.02, fz1 + 0.02)), 0.24, fascia_h + 0.12, trim, thick=pil_w - 0.08)
        # fascia board, frame and lettering
        fw = W - 2 * fin - 0.1
        fzc = (fz0 + fz1) / 2
        K.box('gf-fascia-back', (W - 2 * fin + 0.02, 0.08, fascia_h + 0.06), (0, -0.04, fzc), fascia_ground or trim, bevel=0.012)
        x0f, x1f = -fw / 2, fw / 2
        frame = [Vector((x0f, -0.08, fz0 + 0.02)), Vector((x1f, -0.08, fz0 + 0.02)), Vector((x1f, -0.08, fz1 - 0.02)), Vector((x0f, -0.08, fz1 - 0.02)),
                 Vector((x0f, -0.08, fz0 + 0.02))]
        K.sweep('gf-fascia-frame', [(0, 0), (0.025, 0), (0.035, 0.02), (0.035, 0.04), (0, 0.04)], frame, gold)
        self.fascia_plane(0, 0, fzc, fw - 0.12, fascia_h - 0.12, -0.085)
        K.sweep('gf-cornice', K.PROFILE[cornice], [Vector((-hx, 0, fz1)), Vector((hx, 0, fz1))], trim)
        K.box('gf-cornice-cap', (W, 0.2, 0.04), (0, -0.08, G - 0.0), 'lead')
        # transom / shopfront head rail under the fascia
        K.box('gf-headrail', (W - 2 * pil_w, 0.1, 0.1), (0, -0.05, fz0 - 0.05), trim, bevel=0.015)
        # items
        for it in items:
            k = it['kind']
            x, w = it['x'], it['w']
            if k == 'door':
                self.door_item(it, floor, trim, door_leaf or paint, glow)
            elif k in ('bow', 'canted'):
                proj = it.get('proj', 0.55)
                objs, info = K.bow_window(f'gf-bow{self.n_display}', x, 0.0, w, it['h'], proj, it.get('frame', trim),
                                          facets=it.get('facets', 5 if k == 'bow' else 3), cols_per=it.get('cols', 2), rows=it.get('rows', 4),
                                          roof_mat=it.get('roof', 'lead'), stall_mat=stall_mat, sill_h=it['sill'])
                K.empty(f'display.{self.n_display}', (x, 0.08, it['sill']), {'halfWidth': info['halfWidth'], 'depth': info['depth'],
                        'interiorDepth': it.get('idepth', 1.5), 'height': it['h'], 'glow': it.get('glow', glow)})
                self.n_display += 1
            elif k == 'win':
                self.window(f'gf-pw{x:.2f}', Win(x, it['sill'], w, it['h'], arch=it.get('arch', 'flat'), cols=it.get('cols', 2), rows=it.get('rows', 2),
                                                 frame=it.get('frame', trim), architrave=it.get('architrave')), 0.0, 0.0)
            elif k == 'flat':
                o = Opening(x, it['sill'], w, it['h'], arch=it.get('arch', 'flat'), rise=it.get('rise', 0.0))
                K.window_joinery(f'gf-win{self.n_display}', o, it.get('frame', trim), cols=it.get('cols', 3), rows=it.get('rows', 3),
                                 sill_mat=it.get('sill_mat', trim), recess=0.08)
                if panel_stall and it['sill'] > 0.45:
                    K.box(f'gf-stallp{self.n_display}', (w - 0.2, 0.03, it['sill'] - 0.42), (x, -0.012, 0.3 + (it['sill'] - 0.42) / 2 + 0.02),
                          stall_mat, bevel=0.012)
                    K.box(f'gf-stallp2{self.n_display}', (w - 0.36, 0.02, it['sill'] - 0.56), (x, -0.03, 0.3 + (it['sill'] - 0.42) / 2 + 0.02),
                          stall_mat, bevel=0.008)
                K.empty(f'display.{self.n_display}', (x, 0.12, it['sill']), {'halfWidth': w / 2 - 0.1, 'depth': 0.0,
                        'interiorDepth': it.get('idepth', 1.4), 'height': it['h'] - 0.05, 'glow': it.get('glow', glow)})
                self.n_display += 1
        self.z = G
        self.yf = 0.0
        self.storeys.append((0.0, G, 0.0))

    def door_item(self, it, floor, trim, leaf, glow):
        x, w = it['x'], it['w']
        h, tr = it['h'], it['transom']
        top = floor + h + tr + 0.04
        # moulded architrave round the door hole
        path = [Vector((x - w / 2 - 0.02, 0, 0.0)), Vector((x - w / 2 - 0.02, 0, top)), Vector((x + w / 2 + 0.02, 0, top)), Vector((x + w / 2 + 0.02, 0, 0.0))]
        K.sweep(f'door{self.n_door}-arch', [(0, 0.0), (0.0, 0.11), (0.035, 0.11), (0.05, 0.09), (0.05, 0.03), (0.03, 0.0)], path, it.get('architrave', trim))
        if it.get('hood'):
            K.box(f'door{self.n_door}-hood', (w + 0.5, 0.32, 0.08), (x, -0.16, top + 0.2), trim, bevel=0.02)
            K.sweep(f'door{self.n_door}-hoodm', K.PROFILE['string'], [Vector((x - w / 2 - 0.25, -0.0, top + 0.08)), Vector((x + w / 2 + 0.25, -0.0, top + 0.08))], trim)
            for sx in (-1, 1):
                K.corbel(f'door{self.n_door}-hc{sx}', Vector((x + sx * (w / 2 + 0.16), -0.0, top + 0.16)), 0.3, 0.42, trim, thick=0.08)
        K.empty(f'door.{self.n_door}', (x, 0.0, 0.0), {'width': w, 'height': h, 'floor': floor, 'transom': tr, 'openable': False,
                                                       'glazed': it.get('glazed', True), 'fanlight': it.get('fanlight', True),
                                                       'recess': it.get('recess', 0.22), 'leaf': it.get('leaf', leaf), 'glow': glow})
        self.n_door += 1

    def fascia_plane(self, idx, x, z, w, h, y, tilt=0.0):
        K.box(f'lettering{idx}', (w, 0.004, h), (x, y + 0.002, z), f'lettering:{idx}')
        K.empty(f'fascia.{idx}', (x, y - 0.004, z), {'width': w, 'height': h, 'tilt': tilt})

    def sign_board(self, idx, x, z, w, h, yf, ground, frame='brass', depth=0.06):
        """A small framed lettering board (fascia.N) on a wall whose face is at yf."""
        K.box(f'sb{idx}-back', (w + 0.1, depth, h + 0.1), (x, yf - depth / 2, z), ground, bevel=0.012)
        p = [Vector((x - w / 2, yf - depth, z - h / 2)), Vector((x + w / 2, yf - depth, z - h / 2)), Vector((x + w / 2, yf - depth, z + h / 2)),
             Vector((x - w / 2, yf - depth, z + h / 2)), Vector((x - w / 2, yf - depth, z - h / 2))]
        K.sweep(f'sb{idx}-frame', [(0, 0), (0.02, 0), (0.03, 0.015), (0.03, 0.03), (0, 0.03)], p, frame)
        self.fascia_plane(idx, x, z, w - 0.08, h - 0.08, yf - depth - 0.006)

    # ---- upper storeys -------------------------------------------------------------
    def storey(self, h, wall, windows, *, jetty=0.0, wall_mat=None, frame=None, timber=None, string=None, string_mat='sandstone',
               jetty_mat=None, post_step=0.6, quoins=None, hung_mat=None, hung_from=0.0, hung_course=0.15, bressumer=True,
               oriel_stall=None, oriel_roof='lead', braces=True):
        """One upper storey. wall: 'brick' | 'render' | 'timber' | 'tile' | 'board'.
        windows: list of Win (z relative to the storey floor)."""
        rng = self.rng
        z = self.z
        yf_prev = self.yf
        if jetty > 0:
            j = K.jetty(f'j{z:.2f}', -self.hx, self.hx, z, jetty, jetty_mat or timber or self.timber,
                        n_joists=max(4, round(self.W / 0.55))) if bressumer else []
            # keep jetty parts within the frontage
            for o in j:
                if o.dimensions.x > self.W:
                    o.scale.x = self.W / o.dimensions.x
            shift(j, dy=yf_prev)
        yf = yf_prev - jetty
        hx = self.hx
        openings = []
        for wd in windows:
            if wd.kind in ('window', 'boarded', 'door'):
                openings.append(wd.opening())
            elif wd.kind == 'oriel':
                openings.append(Opening(wd.x, wd.z, wd.w - 0.14, wd.h + 0.02))
        wm = wall_mat or ('brick' if wall == 'brick' else 'plaster')
        front = K.wall(f'st{z:.2f}', self.W, h, 0.3, wm, openings=openings, base=z)
        shift([front], dy=yf)
        self._box_walls(z, h, yf)
        if wall == 'timber':
            fr = K.timber_frame(f'tf{z:.2f}', -hx + 0.02, hx - 0.02, z, z + h, -0.05, timber or self.timber,
                                openings=[w.opening() if w.kind != 'oriel' else Opening(w.x, w.z - 0.5, w.w + 0.1, w.h + 1.0) for w in windows],
                                rng=rng, post_step=post_step, braces=braces)
            shift(fr, dy=yf)
        elif wall in ('tile', 'board'):
            ops = [w.opening() if w.kind != 'oriel' else Opening(w.x, w.z - 0.5, w.w, w.h + 1.0) for w in windows]
            hung_courses(f'hung{z:.2f}', -hx + 0.01, hx - 0.01, z + hung_from + 0.02, z + h - 0.04, yf, hung_mat or ('terracotta' if wall == 'tile' else 'paint-cream'),
                         rng, openings=ops, base=z, course=hung_course if wall == 'tile' else 0.2, th=0.018 if wall == 'tile' else 0.024,
                         lift=0.025 if wall == 'tile' else 0.03, boards=wall == 'board')
            # corner boards
            for sx in (-1, 1):
                K.box(f'cb{z:.2f}{sx}', (0.12, 0.1, h), (sx * (hx - 0.06), yf - 0.06, z + h / 2), timber or self.trim, bevel=0.01)
        if string:
            K.sweep(f'str{z:.2f}', K.PROFILE[string], [Vector((-hx, yf, z)), Vector((hx, yf, z))], string_mat)
        if quoins:
            for sx in (-1, 1):
                zz = z
                k = 0
                while zz < z + h - 0.1:
                    qh = min(0.3, z + h - zz)
                    qw = 0.42 if k % 2 == 0 else 0.28
                    K.box(f'q{z:.2f}{sx}{k}', (qw, 0.05, qh - 0.03), (sx * (hx - qw / 2), yf - 0.02, zz + qh / 2), quoins)
                    zz += qh
                    k += 1
        for i, wd in enumerate(windows):
            if wd.kind == 'oriel':
                self.oriel(f'or{z:.2f}-{i}', wd, z, yf, frame or self.trim, oriel_stall or frame or self.trim, roof_mat=oriel_roof, lit=wd.lit)
            else:
                self.window(f'w{z:.2f}-{i}', wd, z, yf, frame_mat=frame)
        self.storeys.append((z, h, yf))
        self.z = z + h
        self.yf = yf
        return yf

    # ---- roofs --------------------------------------------------------------------------
    def profile_roof(self, axis, prof, mat, *, a0=None, a1=None, eave=0.25, front_ov=0.25, ends=None, end_t=0.3, ridge_mat=None,
                     barge=None, barge_prof=None, course=0.19, gutter=True, fret=False, finial=None, out_ridge=True,
                     front_openings=None, front_base=0.0):
        """Roof from a cross-section profile.

        axis 'x': prof = [(y, z), ...] from the front eave to the back eave; extruded x = a0..a1
                  (default ±W/2); end walls (party gables) at both ends.
        axis 'y': prof = [(x, z), ...] from the left eave to the right eave; extruded from the front
                  (a0, default current yf) to the back (a1 = D); gable walls at front and back.
        ends: (material at a0, material at a1) or None (no end walls).
        """
        rng = self.rng
        hx = self.hx
        objs = []
        if axis == 'x':
            a0 = -hx if a0 is None else a0
            a1 = hx if a1 is None else a1
        else:
            a0 = self.yf if a0 is None else a0
            a1 = self.D if a1 is None else a1
        pts = [Vector((p[0], p[1])) for p in prof]
        # extended copy: eaves overhang along the first/last segment
        ext = list(pts)
        if eave > 0:
            d0 = (pts[0] - pts[1]).normalized()
            d1 = (pts[-1] - pts[-2]).normalized()
            ext[0] = pts[0] + d0 * eave
            ext[-1] = pts[-1] + d1 * eave
            if axis == 'y':  # don't cross the party line
                for idx in (0, -1):
                    if abs(ext[idx].x) > hx:
                        s = (hx - abs(pts[idx].x)) / max(1e-6, abs(ext[idx].x - pts[idx].x))
                        ext[idx] = pts[idx] + (ext[idx] - pts[idx]) * max(0.0, s)

        def P(p2, a):
            return Vector((a, p2.x, p2.y)) if axis == 'x' else Vector((p2.x, a, p2.y))

        lo_a = a0 - (front_ov if axis == 'y' else 0.0)
        for i in range(len(ext) - 1):
            p, q = ext[i], ext[i + 1]
            low, high = (p, q) if p.y <= q.y else (q, p)
            objs += tiled_slope(f'rf{i}', P(low, lo_a), P(low, a1), P(high, lo_a), P(high, a1), mat, rng, course=course)
        # ridge rolls and break flashings at interior profile points
        for i in range(1, len(pts) - 1):
            a, b = P(pts[i], lo_a), P(pts[i], a1)
            up = pts[i].y >= pts[i - 1].y and pts[i].y >= pts[i + 1].y
            r = 0.075 if up else 0.04
            off = Vector((0, 0, 0.03))
            objs.append(K.tube(f'ridge{i}', [a + off, b + off], r, ridge_mat or mat, segs=8))
        # end walls
        if ends:
            base_z = min(p.y for p in pts) - 0.02
            poly = [p for p in pts]
            for k, (aa, em) in enumerate(((a0, ends[0]), (a1, ends[1]))):
                if not em:
                    continue
                q = [P(Vector((poly[0].x, base_z)), aa)] + [P(p - Vector((0, 0.015)), aa) for p in poly] + [P(Vector((poly[-1].x, base_z)), aa)]
                # drop the duplicates at the base when the profile starts at base_z
                dedup = []
                for v in q:
                    if not dedup or (v - dedup[-1]).length > 1e-4:
                        dedup.append(v)
                if (dedup[0] - dedup[-1]).length < 1e-4:
                    dedup.pop()
                sgn = 1 if k == 0 else -1
                e = Vector((end_t * sgn, 0, 0)) if axis == 'x' else Vector((0, end_t * sgn, 0))
                if k == 0 and axis == 'y' and front_openings:
                    objs.append(wall_poly('end0', [(v.x, v.z) for v in dedup], end_t, em, openings=front_openings, base=front_base, y=aa))
                else:
                    objs.append(poly_slab(f'end{k}', dedup, e, em))
        # knee walls where an eave sits above the storey top (crooked / asymmetric gables)
        if axis == 'y' and ends:
            base_z = min(p.y for p in pts)
            for idx, sx in ((0, -1), (-1, 1)):
                ez = pts[idx].y
                if ez - base_z > 0.05:
                    objs.append(K.box(f'knee{sx}', (0.3, a1 - a0 - 0.3, ez - base_z + 0.05), (sx * (hx - 0.15), (a0 + 0.3 + a1) / 2, (ez + base_z) / 2),
                                      self.side_mat))
        # bargeboards along the front verge (axis y)
        if barge and axis == 'y':
            prof_b = barge_prof or [(0.0, -0.2), (0.045, -0.2), (0.045, 0.03), (0.0, 0.03)]
            path = [P(p, lo_a - 0.03) + Vector((0, 0, 0.02)) for p in ext]
            objs.append(K.sweep('barge', prof_b, path, barge, twist_up=Vector((0, -1, 0))))
            if fret:
                for i in range(len(ext) - 1):
                    for k in range(1, 7):
                        p = path[i].lerp(path[i + 1], k / 7)
                        objs.append(K.cylinder(f'fret{i}-{k}', 0.025, 0.14, (p.x, p.y - 0.01, p.z - 0.24), barge, segs=6, r2=0.005))
        if finial and axis == 'y':
            top = max(pts, key=lambda p: p.y)
            objs.append(K.lathe('finial', [(0.05, 0), (0.06, 0.05), (0.03, 0.12), (0.05, 0.22), (0.02, 0.34), (0.0, 0.5)],
                                (top.x, lo_a - 0.05, top.y + 0.02), finial, segs=10))
        if gutter:
            # gutters along the street-side eaves
            if axis == 'x':
                e0 = ext[0]
                objs.append(K.box('gutter', (a1 - a0, 0.12, 0.1), ((a0 + a1) / 2, e0.x - 0.04, e0.y - 0.05), 'lead', bevel=0.02))
        self.roof_prof = (axis, pts, a0, a1)
        return objs

    def roof_z(self, c):
        """Height of the last profile roof at coordinate c (y for axis 'x', x for axis 'y')."""
        axis, pts, a0, a1 = self.roof_prof
        best = None
        for i in range(len(pts) - 1):
            p, q = pts[i], pts[i + 1]
            lo, hi = min(p.x, q.x), max(p.x, q.x)
            if lo - 1e-6 <= c <= hi + 1e-6 and hi - lo > 1e-6:
                z = p.y + (q.y - p.y) * (c - p.x) / (q.x - p.x)
                best = z if best is None else max(best, z)
        return best if best is not None else pts[0].y

    def hip_roof(self, z, pitch, mat, *, y0=None, y1=None, ov=0.3, hip_back=False, ridge_mat=None, back_end=None):
        """Hipped toward the street (ridge front-to-back), sides on the party walls."""
        rng = self.rng
        hx = self.hx
        y0 = (self.yf if y0 is None else y0)
        y1 = self.D if y1 is None else y1
        t = math.tan(math.radians(pitch))
        zr = z + hx * t
        run = hx  # same pitch on the hip
        yr0 = y0 + run - ov * 0.5
        yr1 = y1 - (run if hip_back else 0)
        objs = []
        F = (Vector((-hx, y0 - ov, z)), Vector((hx, y0 - ov, z)))
        R0 = Vector((0, yr0, zr))
        R1 = Vector((0, yr1, zr))
        objs += tiled_slope('hip-front', F[0], F[1], R0, R0, mat, rng, out=(0, -1, 1))
        objs += tiled_slope('hip-l', Vector((-hx, y0 - ov, z)), Vector((-hx, y1, z)), R0, R1, mat, rng, out=(-1, 0, 1))
        objs += tiled_slope('hip-r', Vector((hx, y0 - ov, z)), Vector((hx, y1, z)), R0, R1, mat, rng, out=(1, 0, 1))
        for sx in (-1, 1):
            objs.append(K.tube(f'hiproll{sx}', [Vector((sx * hx, y0 - ov, z + 0.04)), R0 + Vector((0, 0, 0.05))], 0.055, ridge_mat or mat, segs=8))
        objs.append(K.tube('ridge', [R0 + Vector((0, 0, 0.05)), R1 + Vector((0, 0, 0.05))], 0.07, ridge_mat or mat, segs=8))
        if not hip_back:
            objs.append(poly_slab('hip-backgable', [(-hx, y1, z - 0.02), (hx, y1, z - 0.02), (0, y1, zr - 0.02)], (0, -0.3, 0), back_end or self.side_mat))
        # party-wall fill: the side slopes rest on the walls, close the triangle under each slope at the eave line
        objs.append(K.box('gutter', (self.W, 0.12, 0.1), (0, y0 - ov - 0.04, z - 0.05), 'lead', bevel=0.02))
        self.hip = (z, zr, y0 - ov, yr0, yr1, t)
        return objs, zr

    def dormer(self, prefix, cx, y_face, z_base, w, h, *, wall_mat, frame, roof_mat, pitch=50, depth=1.4, arch='flat', kind='gable',
               cols=2, rows=2, lit=WARM, cheek_mat=None):
        """Dormer on a street-facing slope: face, cheeks, glazed window + room, gabled/hipped/round/flat roof."""
        objs = []
        op = Opening(cx, 0.15, w - 0.3, h - 0.26, arch=arch)
        face = K.wall(f'{prefix}-face', w, h, 0.1, wall_mat, openings=[op], base=z_base, x0=cx - w / 2)
        objs.append(face)
        objs += K.window_joinery(f'{prefix}-win', op, frame, base=z_base, recess=0.05, cols=cols, rows=rows, sill=True, sill_mat=frame)
        objs.append(K.box(f'{prefix}-room', (w - 0.1, 0.8, h), (cx, 0.5, z_base + h / 2), lit))
        for sx in (-1, 1):
            objs.append(K.box(f'{prefix}-cheek{sx}', (0.08, depth, h), (cx + sx * (w / 2 - 0.04), depth / 2, z_base + h / 2), cheek_mat or wall_mat, bevel=0.01))
        zt = z_base + h
        if kind == 'gable':
            r = self.rng
            hw = w / 2 + 0.1
            rz = zt + hw * math.tan(math.radians(pitch))
            for sx in (-1, 1):
                objs += tiled_slope(f'{prefix}-rf{sx}', Vector((cx + sx * hw, -0.12, zt - 0.04)), Vector((cx + sx * hw, depth, zt - 0.04)),
                                    Vector((cx, -0.12, rz)), Vector((cx, depth, rz)), roof_mat, r, out=(sx, 0, 1), course=0.16)
            objs.append(poly_slab(f'{prefix}-gab', [(cx - w / 2, 0.0, zt), (cx + w / 2, 0.0, zt), (cx, 0.0, rz - 0.03)], (0, 0.1, 0), wall_mat))
            objs.append(K.sweep(f'{prefix}-barge', [(0.0, -0.12), (0.03, -0.12), (0.03, 0.02), (0.0, 0.02)],
                                [Vector((cx - hw, -0.14, zt - 0.02)), Vector((cx, -0.14, rz + 0.02)), Vector((cx + hw, -0.14, zt - 0.02))], frame,
                                twist_up=Vector((0, -1, 0))))
            objs.append(K.tube(f'{prefix}-ridge', [Vector((cx, -0.12, rz + 0.02)), Vector((cx, depth, rz + 0.02))], 0.04, roof_mat))
        elif kind == 'round':
            # half-barrel lead roof
            r = w / 2 + 0.08
            bm = bmesh.new()
            n = 10
            ring0, ring1 = [], []
            for i in range(n + 1):
                a = math.pi * i / n
                ring0.append(bm.verts.new((cx + r * math.cos(a), -0.1, zt + r * 0.8 * math.sin(a))))
                ring1.append(bm.verts.new((cx + r * math.cos(a), depth, zt + r * 0.8 * math.sin(a))))
            for i in range(n):
                bm.faces.new((ring0[i], ring0[i + 1], ring1[i + 1], ring1[i]))
            res = bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=0.05)
            del res
            objs.append(finish_bm(f'{prefix}-barrel', bm, roof_mat))
            # tympanum
            pts = [(cx + (w / 2) * math.cos(math.pi * i / n), 0.0, zt + (w / 2) * 0.8 * math.sin(math.pi * i / n)) for i in range(n + 1)]
            objs.append(poly_slab(f'{prefix}-tymp', pts, (0, 0.1, 0), wall_mat))
            objs.append(K.sweep(f'{prefix}-arch', [(0, 0), (0.05, 0), (0.05, 0.06), (0, 0.06)],
                                [Vector((p[0] + (p[0] - cx) * 0.04, -0.06, p[2] + (p[2] - zt) * 0.05)) for p in pts], frame))
        elif kind == 'flat':
            objs.append(K.box(f'{prefix}-flat', (w + 0.24, depth + 0.2, 0.1), (cx, depth / 2 - 0.12, zt + 0.05), roof_mat, bevel=0.02))
            objs.append(K.sweep(f'{prefix}-corn', K.PROFILE['string'], [Vector((cx - w / 2 - 0.12, -0.0, zt - 0.06)), Vector((cx + w / 2 + 0.12, -0.0, zt - 0.06))], frame))
        shift(objs, dy=y_face)
        return objs

    # ---- details ----------------------------------------------------------------------
    def chimney(self, x, y, z_base, top, w=0.7, d=0.55, pots=2, mat='brick', lean=0.0, rng=None):
        objs = K.chimney(f'ch{x:.2f}{y:.2f}', x, y, z_base, w, d, top - z_base, material=mat, pots=pots, rng=rng or self.rng)
        if lean:
            for o in objs:
                if o.type == 'MESH':
                    o.rotation_euler = (lean * 0.5, lean, 0)
        return objs

    def lantern(self, x, z, yf, glow='#ffc46a', side=1, arm=0.42, body='iron'):
        """Wall lantern on a scrolled bracket (lamp.N anchor at the lantern)."""
        i = self.n_lamp
        ly = yf - arm
        K.tube(f'lan{i}-arm', K.bezier_path((x, yf - 0.02, z + 0.05), (x, yf - arm * 0.5, z + 0.12), (x, ly + 0.05, z + 0.32), (x, ly, z + 0.2)), 0.016, body)
        K.tube(f'lan{i}-scroll', K.bezier_path((x, yf - 0.02, z - 0.25), (x, yf - arm * 0.4, z - 0.25), (x, yf - arm * 0.6, z + 0.05), (x, yf - arm * 0.45, z + 0.12)), 0.012, body)
        K.box(f'lan{i}-plate', (0.12, 0.03, 0.42), (x, yf - 0.015, z - 0.06), body, bevel=0.01)
        lz = z - 0.08
        K.lathe(f'lan{i}-cap', [(0.0, 0.0), (0.15, 0.0), (0.15, 0.03), (0.05, 0.14), (0.03, 0.2), (0.045, 0.24), (0.0, 0.27)], (x, ly, lz + 0.2), body, segs=4)
        K.cylinder(f'lan{i}-glass', 0.1, 0.3, (x, ly, lz + 0.05), f'glow:{glow}:3', segs=4, r2=0.12)
        for k in range(4):
            a = math.pi / 4 + k * math.pi / 2
            K.box(f'lan{i}-bar{k}', (0.02, 0.02, 0.32), (x + 0.115 * math.cos(a), ly + 0.115 * math.sin(a), lz + 0.05), body)
        K.lathe(f'lan{i}-base', [(0.0, -0.2), (0.03, -0.17), (0.11, -0.11), (0.11, -0.09), (0.0, -0.09)], (x, ly, lz), body, segs=4)
        for o in [bpy.data.objects[n] for n in (f'lan{i}-cap', f'lan{i}-glass', f'lan{i}-base')]:
            o.rotation_euler = (0, 0, math.pi / 4)
        K.empty(f'lamp.{i}', (x, ly - 0.05, lz + 0.05), {'color': glow, 'intensity': 2.2, 'distance': 6})
        self.n_lamp += 1

    def hang(self, x, z, yf, text, ground, arm=1.0, width=0.62, height=0.44, style='gold', sub=None, plate=True):
        """Hanging-sign anchor (the game builds bracket and board) with a modelled wall plate."""
        i = self.n_hang
        if plate:
            K.box(f'hang{i}-plate', (0.1, 0.04, 0.5), (x, yf - 0.02, z - 0.1), 'iron', bevel=0.012)
        props = {'arm': arm, 'width': width, 'height': height, 'text': text, 'ground': ground, 'style': style}
        if sub:
            props['sub'] = sub
        K.empty(f'hang.{i}', (x, yf - 0.05, z), props)
        self.n_hang += 1

    def gutter_pipe(self, x, z_top, yf):
        K.tube(f'dp{x:.2f}', [Vector((x, yf - 0.08, 0.15)), Vector((x, yf - 0.08, z_top))], 0.045, 'lead', segs=8)
        K.cylinder(f'dp-shoe{x:.2f}', 0.06, 0.18, (x, yf - 0.1, 0.12), 'lead', segs=8, rot=(0.5, 0, 0))
        K.box(f'dp-hopper{x:.2f}', (0.2, 0.18, 0.18), (x, yf - 0.1, z_top), 'lead', bevel=0.02)

    def awning(self, x0, x1, z_top, proj, drop, mats, yf=0.0, stripe=0.3, valance=0.26, arms='iron', billow=0.05):
        """Striped canvas awning with a scalloped valance, side cheeks and iron arms."""
        n = max(2, round((x1 - x0) / stripe))
        zf = z_top - drop
        for i in range(n):
            xa, xb = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
            m = mats[i % 2]
            bm = bmesh.new()
            for k in range(3):
                t0, t1 = k / 3, (k + 1) / 3
                def pt(x, t):
                    return Vector((x, yf - 0.03 - proj * t, z_top - drop * t - billow * math.sin(math.pi * t)))
                c = [pt(xa, t0), pt(xb, t0), pt(xb, t1), pt(xa, t1)]
                quad_box(bm, c + [q + Vector((0, 0, 0.02)) for q in c])
            finish_bm(f'aw{i}', bm, m)
            # scalloped tongue
            pts = [(xa, yf - proj - 0.02, zf + 0.02), (xb, yf - proj - 0.02, zf + 0.02)]
            for k in range(9):
                a = math.pi * k / 8
                pts.append(((xa + xb) / 2 + (xb - xa) / 2 * math.cos(a), yf - proj - 0.02, zf - valance * 0.55 - valance * 0.45 * math.sin(a)))
            poly_slab(f'awv{i}', pts, (0, 0.015, 0), m)
        for sx, xx in ((-1, x0), (1, x1)):
            poly_slab(f'awc{sx}', [(xx, yf - 0.03, z_top), (xx, yf - proj, zf), (xx, yf - 0.03, zf + 0.25)], (-sx * 0.015, 0, 0), mats[0])
            K.tube(f'awarm{sx}', [Vector((xx - sx * 0.05, yf - 0.02, zf - 0.35)), Vector((xx - sx * 0.05, yf - proj + 0.05, zf - 0.02))], 0.016, arms)
        K.tube('awrail', [Vector((x0, yf - proj + 0.03, zf + 0.0)), Vector((x1, yf - proj + 0.03, zf + 0.0))], 0.022, arms)
        K.box('awbox', (x1 - x0 + 0.1, 0.16, 0.14), ((x0 + x1) / 2, yf - 0.08, z_top + 0.04), arms, bevel=0.02)

    # ---- final -------------------------------------------------------------------------
    def finish(self, lean=0.25, twist=0.08, rack=0.1, sag=0.04, bulge=0.05, ztop=None):
        """Crooked character: forward lean (more on one side), sideways racking that fades to zero at
        the party walls (so the frontage stays exactly ±W/2), sagging floors and a bulging middle."""
        z0 = self.G
        z1 = ztop or (self.z + 4.0)
        hx = self.hx

        def f(p):
            if p.z <= z0:
                return p
            t = min(1.0, (p.z - z0) / max(1e-6, z1 - z0))
            s = t * t * (3 - 2 * t) * 0.4 + t * 0.6
            u = max(-1.0, min(1.0, p.x / hx))
            edge = math.cos(u * math.pi / 2)
            x = p.x + rack * s * edge
            y = p.y - (lean + twist * u) * s - bulge * math.sin(math.pi * t) * edge
            z = p.z - sag * edge * min(1.0, (p.z - z0) / 0.8)
            return Vector((x, y, z))
        K.deform([o for o in bpy.context.scene.objects], f)
        # frontage contract: nothing may poke past the party lines or the back of the plot
        D = self.D
        for o in bpy.context.scene.objects:
            if o.type != 'MESH':
                continue
            me = o.data
            moved = False
            for v in me.vertices:
                if abs(v.co.x) > hx or v.co.y > D:
                    v.co.x = max(-hx, min(hx, v.co.x))
                    v.co.y = min(D, v.co.y)
                    moved = True
            if moved:
                me.update()
