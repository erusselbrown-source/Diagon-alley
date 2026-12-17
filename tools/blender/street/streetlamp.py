"""
Victorian cast-iron gas street lamp (instanced along both curbs in the game).

Local frame: origin at the foot of the post, Z up, crossbar along X (the street).
Exports one mesh per material: `iron` (the casting) and `glass` (lantern panes, used
only as geometry for the game's glowing glass). The game supplies the gas mantle,
light cone and pooled light, so the lantern keeps the old proportions:
panes 3.34 → 3.90 m, radius 0.145 → 0.235 (hexagonal), mantle at 3.62 m.
"""
import math

from mathutils import Vector

import dakit as K
from street import _skit as S

IRON = 'iron'
HEX = math.pi / 6  # flat face toward ±Y


def base():
    # Moulded plinth → fluted bell → torus → neck
    prof = [(0.0, 0.0), (0.27, 0.0), (0.27, 0.035), (0.255, 0.05), (0.255, 0.075), (0.235, 0.09), (0.232, 0.11),
            (0.245, 0.125), (0.245, 0.145), (0.225, 0.16), (0.205, 0.17), (0.2, 0.2), (0.19, 0.24), (0.178, 0.3),
            (0.17, 0.4), (0.166, 0.5), (0.164, 0.6), (0.175, 0.625), (0.19, 0.645), (0.19, 0.67), (0.172, 0.69),
            (0.15, 0.715), (0.128, 0.75), (0.112, 0.8), (0.106, 0.85), (0.118, 0.868), (0.118, 0.89), (0.096, 0.905)]
    S.lathe_fn('base', prof, IRON, segs=48, rfn=S.flutes(12, 0.016, 0.205, 0.6, sharp=2.0, fade=0.04), cap_top=False)
    # four raised shields/panels on the drum (cast relief), on the diagonals
    for i in range(4):
        a = math.pi / 4 + i * math.pi / 2
        r = 0.172
        o = K.box(f'shield{i}', (0.09, 0.018, 0.13), (r * math.cos(a), r * math.sin(a), 0.43), IRON, bevel=0.006)
        o.rotation_euler = (0, 0, a + math.pi / 2)
        K.box(f'shield{i}b', (0.05, 0.014, 0.06), ((r + 0.012) * math.cos(a), (r + 0.012) * math.sin(a), 0.43), IRON, bevel=0.005,
              rot=(0, 0, a + math.pi / 2))


def shaft():
    # Fluted, tapering column with entasis, from the base neck to the capital.
    z0, z1 = 0.9, 2.92
    prof = []
    for i in range(13):
        t = i / 12
        z = z0 + (z1 - z0) * t
        r = 0.074 - 0.022 * t + 0.004 * math.sin(math.pi * t)
        prof.append((r, z))
    S.lathe_fn('shaft', prof, IRON, segs=40, rfn=S.flutes(10, 0.008, z0 + 0.08, z1 - 0.06, sharp=2.0, fade=0.05),
               cap_bottom=False, cap_top=False)
    # collars: a lower leaf collar (acanthus-ish lobes) and a slim upper ring
    S.lathe_fn('collar1', [(0.0, 1.16), (0.082, 1.16), (0.095, 1.18), (0.1, 1.2), (0.092, 1.225), (0.104, 1.25),
                           (0.098, 1.275), (0.08, 1.29), (0.0, 1.29)], IRON, segs=32,
               rfn=lambda a, z, r: r + 0.012 * max(0.0, math.cos(8 * a)) ** 2 if 1.19 < z < 1.27 else r)
    for i in range(8):  # drooping leaf tips below the collar
        a = i * math.pi / 4
        o = K.cylinder(f'leaf{i}', 0.018, 0.09, (0.088 * math.cos(a), 0.088 * math.sin(a), 1.13), IRON, segs=6, r2=0.004)
        o.rotation_euler = (math.cos(a + math.pi / 2) * 0.35, -math.sin(a + math.pi / 2) * -0.35, 0)
    S.lathe_fn('collar2', [(0.0, 2.24), (0.066, 2.24), (0.074, 2.255), (0.074, 2.275), (0.066, 2.29), (0.0, 2.29)], IRON, segs=24)
    # capital: bell flare
    S.lathe_fn('capital', [(0.05, 2.9), (0.058, 2.93), (0.062, 2.96), (0.075, 2.98), (0.095, 3.01), (0.1, 3.03), (0.1, 3.05),
                           (0.07, 3.06), (0.065, 3.1), (0.08, 3.12), (0.08, 3.14), (0.0, 3.14)], IRON, segs=24)


def crossbar():
    # Ladder-rest arms with ball ends and scrolled spandrels under them.
    K.box('bar', (0.78, 0.034, 0.034), (0, 0, 3.0), IRON, bevel=0.008)
    for sx in (-1, 1):
        K.lathe(f'ball{sx}', [(0.0, -0.03), (0.022, -0.026), (0.032, 0.0), (0.022, 0.026), (0.0, 0.03)], (sx * 0.405, 0, 3.0), IRON, segs=10)
        # C-scroll from the bar end curling back to the shaft
        pts = []
        for i in range(30):
            t = i / 29
            # sweep from bar underside near the end, curving down & in to the shaft
            x = sx * (0.36 - 0.29 * t)
            z = 2.98 - 0.32 * math.sin(t * math.pi * 0.5) ** 1.3
            pts.append(Vector((x, 0, z)))
        S.poly_tube(f'arm{sx}', pts, 0.011, IRON, segs=6)
        # volute at the outer end
        S.poly_tube(f'vol{sx}', S.scroll_path(sx * 0.315, 2.915, 0.055, turns=1.25, shrink=0.8, start=math.pi / 2 if sx > 0 else math.pi / 2,
                                               mirror=sx), 0.009, IRON, segs=5)
        # small inner scroll
        S.poly_tube(f'vol2{sx}', S.scroll_path(sx * 0.15, 2.9, 0.04, turns=1.2, shrink=0.8, start=-math.pi / 2, mirror=-sx), 0.008, IRON, segs=5)


def lantern():
    # Seat: cup under the lantern, with four swan-neck brackets.
    S.lathe_fn('seat', [(0.0, 3.14), (0.06, 3.14), (0.1, 3.18), (0.13, 3.24), (0.16, 3.29), (0.175, 3.31), (0.175, 3.34), (0.0, 3.34)],
               IRON, segs=6, phase=HEX)
    S.lathe_fn('drip', [(0.0, 3.1), (0.025, 3.1), (0.035, 3.06), (0.02, 3.02), (0.0, 3.0)], IRON, segs=10)
    for i in range(4):
        a = i * math.pi / 2 + math.pi / 4
        c, s = math.cos(a), math.sin(a)
        pts = []
        for k in range(16):
            t = k / 15
            r = 0.07 + 0.1 * math.sin(t * math.pi * 0.5)
            z = 3.08 + 0.22 * t - 0.05 * math.sin(t * math.pi)
            pts.append(Vector((r * c, r * s, z)))
        S.poly_tube(f'neck{i}', pts, 0.009, IRON, segs=5)
    # Panes' frame: bottom & top rings, corner ribs, one glazing bar low down, door hinge.
    r0, r1, z0, z1 = 0.15, 0.24, 3.34, 3.9
    def corner(k, z):
        t = (z - z0) / (z1 - z0)
        r = r0 + (r1 - r0) * t
        a = HEX + k * math.pi / 3
        return Vector((r * math.cos(a), r * math.sin(a), z))
    for k in range(6):
        S.strut(f'rib{k}', corner(k, z0 - 0.01), corner(k, z1 + 0.01), 0.022, IRON, bevel=0.004)
        for z in (z0 + 0.012, 3.47, z1 - 0.012):
            S.strut(f'rail{k}-{z:.2f}', corner(k, z), corner((k + 1) % 6, z), 0.018 if z == 3.47 else 0.026, IRON, bevel=0.003)
    # Glass panes (slightly inside the frame)
    import bmesh
    bm = bmesh.new()
    for k in range(6):
        a = corner(k, z0 + 0.005) * 0.985; b = corner((k + 1) % 6, z0 + 0.005) * 0.985
        c = corner((k + 1) % 6, z1 - 0.005) * 0.985; d = corner(k, z1 - 0.005) * 0.985
        a.z = b.z = z0 + 0.005; c.z = d.z = z1 - 0.005
        bm.faces.new([bm.verts.new(v) for v in (a, b, c, d)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:  # outward
        ctr = f.calc_center_median()
        if f.normal.dot(Vector((ctr.x, ctr.y, 0))) < 0:
            f.normal_flip()
    K.new_obj('panes', bm, 'glass')
    # Canopy: flared hexagonal roof with a deep eave, vent drum, cap and finial
    S.lathe_fn('canopy', [(0.0, 3.89), (0.25, 3.89), (0.285, 3.9), (0.3, 3.915), (0.29, 3.93), (0.255, 3.945), (0.2, 3.985),
                          (0.15, 4.03), (0.11, 4.075), (0.09, 4.1), (0.09, 4.12), (0.0, 4.12)], IRON, segs=6, phase=HEX)
    # vent drum with slots (pierced look via lobes), cap
    S.lathe_fn('vent', [(0.0, 4.12), (0.07, 4.12), (0.07, 4.19), (0.11, 4.205), (0.095, 4.225), (0.05, 4.255), (0.0, 4.26)],
               IRON, segs=24, rfn=lambda a, z, r: r - 0.012 * (0.5 + 0.5 * math.cos(8 * a)) ** 4 if 4.13 < z < 4.18 else r)
    K.lathe('finial', [(0.0, 4.255), (0.03, 4.26), (0.018, 4.29), (0.034, 4.33), (0.03, 4.36), (0.012, 4.38), (0.016, 4.41),
                       (0.004, 4.5), (0.0, 4.52)], (0, 0, 0), IRON, segs=10)
    # cresting: little fleur spikes on each eave corner, and crown scrolls on the roof ridges
    for k in range(6):
        a = HEX + k * math.pi / 3
        c, s = math.cos(a), math.sin(a)
        K.cylinder(f'crest{k}', 0.016, 0.09, (0.29 * c, 0.29 * s, 3.965), IRON, segs=6, r2=0.002)
        K.lathe(f'crestball{k}', [(0, -0.015), (0.015, 0), (0, 0.015)], (0.295 * c, 0.295 * s, 3.92), IRON, segs=6)
        pts = []
        for i in range(12):
            t = i / 11
            r = 0.27 - 0.17 * t
            z = 3.93 + 0.17 * t + 0.03 * math.sin(math.pi * t)
            pts.append(Vector((r * c, r * s, z)))
        S.poly_tube(f'ridge{k}', pts, 0.008, IRON, segs=4)
    # gas tap & pilot lever under the lantern (a detail the lamplighter uses)
    K.box('tap', (0.02, 0.12, 0.02), (0, 0.06, 3.2), IRON, bevel=0.004)
    K.lathe('tapknob', [(0, -0.015), (0.018, 0), (0, 0.015)], (0, 0.125, 3.2), IRON, segs=8)


def build():
    base()
    shaft()
    crossbar()
    lantern()
