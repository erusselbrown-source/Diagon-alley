"""Madam Puddingfoot's Tea Shop — a frilly twin-gabled tea room (original design).

Emerald shopfront with a wide bowed tea-room window under a scalloped green-and-cream
awning, and a glazed door. Above, cream render with pink "lace": a jettied first floor with
two shuttered sashes and flower boxes over a frill of pink scallops, then twin steep gables
with lace-fretted pink bargeboards, round-headed attic windows, and a giant teapot perched
in the valley between them.
"""
import math

from mathutils import Vector

import dakit as K
from fillerkit_r import House, V

W = 5.99
EM = 'paint-emerald'
CREAM = 'paint-cream'
PINK = 'tint:plaster:#f2b4c6'
RENDER = 'tint:plaster:#f6ecdc'
FRAME = 'tint:oak:#f6f0e4'


def teapot(name, x, y, z, s):
    K.lathe(f'{name}-body', [(0.0, 0), (0.3 * s, 0.0), (0.42 * s, 0.12 * s), (0.47 * s, 0.3 * s), (0.42 * s, 0.5 * s), (0.25 * s, 0.62 * s),
                              (0.27 * s, 0.66 * s), (0.0, 0.66 * s)], (x, y, z), PINK, segs=16)
    K.lathe(f'{name}-lid', [(0.0, 0.0), (0.24 * s, 0.0), (0.18 * s, 0.08 * s), (0.05 * s, 0.12 * s), (0.07 * s, 0.18 * s), (0.0, 0.22 * s)],
            (x, y, z + 0.66 * s), CREAM, segs=12)
    K.tube(f'{name}-spout', K.bezier_path((x + 0.4 * s, y, z + 0.2 * s), (x + 0.65 * s, y, z + 0.25 * s), (x + 0.7 * s, y, z + 0.55 * s),
                                          (x + 0.85 * s, y, z + 0.65 * s)), 0.06 * s, PINK, segs=8)
    K.tube(f'{name}-handle', K.bezier_path((x - 0.4 * s, y, z + 0.5 * s), (x - 0.8 * s, y, z + 0.55 * s), (x - 0.75 * s, y, z + 0.1 * s),
                                           (x - 0.42 * s, y, z + 0.18 * s)), 0.05 * s, CREAM, segs=8)
    K.lathe(f'{name}-band', [(0.475 * s, 0.26 * s), (0.49 * s, 0.3 * s), (0.475 * s, 0.34 * s)], (x, y, z), EM, segs=16)


def scallops(prefix, a, b, n, y, r, mat):
    a, b = Vector(a), Vector(b)
    for k in range(n):
        p = a.lerp(b, (k + 0.5) / n)
        K.cylinder(f'{prefix}{k}', r, 0.02, (p.x, y, p.z), mat, segs=8, rot=(math.pi / 2, 0, 0))


def build():
    h = House('madam-puddingfoots-tea-shop', W, interior='interior:#ffc8a8')
    G = 3.8
    h.shopfront(h=G, floor=0.16, paint=EM, trim=EM, pilaster='panel', fascia_h=0.48, fascia_mat=CREAM, pil_w=0.24,
                items=[dict(kind='bay', x=-0.95, w=3.2, proj=0.55, facets=5, cols=2, rows=3, theme='tea', frame=FRAME, stall=EM),
                       dict(kind='door', x=1.8, w=1.0, transom=0.4, fanlight=True, glazed=True, case=CREAM)],
                glow='#ffd0a8', door_leaf='paint-emerald')
    h.awning(-2.6, 0.7, G - 0.8, proj=1.1, drop=0.5, stripes=(EM, CREAM), stripe_w=0.24, y=-0.02)
    # 1st floor: jettied, pink lace frill under the jetty, shuttered sashes with flower boxes
    sw = dict(w=1.0, h=1.45, z=0.8, kind='sash', cols=2, rows=3, frame=FRAME, shutters=PINK, box=('#e84a7a',))
    h.storey(2.85, wall='render', mat=RENDER, jetty=0.3, timber=EM, bracket_mat=EM, frame=FRAME, quoins=None,
             windows=[dict(x=-1.5, **sw), dict(x=1.5, **sw), dict(x=0.0, w=0.55, h=0.55, z=1.3, kind='sash', cols=1, rows=1, arch='round')])
    z1 = h.z - 2.85
    scallops('mp-frill', (-W / 2 + 0.1, 0, z1 - 0.06), (W / 2 - 0.1, 0, z1 - 0.06), 24, h.fy - 0.06, 0.13, PINK)
    # heart-ish medallion between windows
    K.lathe('mp-medal', [(0.0, 0), (0.22, 0.0), (0.22, 0.04), (0.18, 0.06), (0.0, 0.06)], (0, h.fy - 0.02, z1 + 0.65), PINK, segs=16).rotation_euler = (math.pi / 2, 0, 0)
    # twin gables with a valley between them
    hx = W / 2
    r = (hx / 2) * math.tan(math.radians(58))
    top = h.gable_roof(prof=[(-hx, 0.0), (-hx / 2, r), (0.0, 0.45), (hx / 2, r), (hx, 0.0)], mat='slate-tile', gable=RENDER, barge=PINK,
                       overhang=0.3, fret=True, jetty=0.22, gable_jetty_mat=EM, finial=False, barge_w=0.24)
    zg = h.z
    fy = h.fy
    K.cylinder('mp-ridge2', 0.07, 7.5 - fy + 0.3, (hx / 2, (fy - 0.3 + 7.5) / 2, top + 0.05), 'slate-tile', segs=8, rot=(math.pi / 2, 0, 0))
    # lace scallops along each bargeboard
    pts = [(-hx, zg), (-hx / 2, zg + r), (0.0, zg + 0.45), (hx / 2, zg + r), (hx, zg)]
    for i in range(4):
        (xa, za), (xb, zb) = pts[i], pts[i + 1]
        L = math.hypot(xb - xa, zb - za)
        nx, nz = (zb - za) / L, -(xb - xa) / L
        if nz > 0:
            nx, nz = -nx, -nz
        scallops(f'mp-lace{i}-', (xa + nx * 0.26, 0, za + nz * 0.26 + 0.02), (xb + nx * 0.26, 0, zb + nz * 0.26 + 0.02), max(2, int(L / 0.2)),
                 fy - 0.3 + 0.08, 0.07, PINK)
    for gx in (-hx / 2, hx / 2):
        from dakit import Opening
        import fillerkit_r as F
        op = Opening(gx, 0.55, 0.85, 1.3, arch='round')
        objs = F.window_joinery(f'mp-aw{gx:.1f}', op, FRAME, base=zg, cols=2, rows=2, recess=0.08, sill_mat=FRAME, frame=0.06, bar=0.03)
        objs.append(K.sweep(f'mp-awa{gx:.1f}', [(0, 0), (0.1, 0), (0.1, 0.04), (0, 0.04)],
                            [V(x, 0, zg + z) for (x, z) in K._opening_outline(op)[1:]] + [V(gx - 0.425, 0, zg + 0.55)], PINK, twist_up=V(0, -1, 0)))
        for o in objs:
            o.location.y += fy - 0.16
        # the gable is solid: a thin glowing room panel sits just behind the glass
        K.box(f'mp-awh{gx:.1f}', (0.8, 0.02, 1.25), (gx, fy - 0.03, zg + 1.2), h.interior)
        K.lathe(f'mp-fin{gx:.1f}', [(0.06, -0.3), (0.06, -0.05), (0.05, 0), (0.07, 0.06), (0.03, 0.14), (0.06, 0.22), (0.0, 0.42)],
                (gx, fy - 0.26, top + 0.02), PINK, segs=8)
    K.box('mp-teaplinth', (0.9, 0.7, 0.12), (0.0, fy - 0.05, zg + 0.5), EM, bevel=0.02)
    teapot('mp-tea', 0.0, fy - 0.05, zg + 0.56, 0.95)
    h.chimney(-2.4, 5.4, h=1.6, w=0.7, d=0.55, pots=2, mat='tint:brick:#a06858')
    h.chimney(2.4, 5.4, h=1.4, w=0.6, d=0.5, pots=1, mat='tint:brick:#a06858')
    h.hang(W / 2 - 0.28, G + 1.2, 'Tea', arm=0.95, width=0.56, height=0.5, ground='#173a26', style='cream', y=0.0)
    h.lantern(-W / 2 + 0.2, G - 1.25, y=0.0, arm=0.34)
    h.finish(lean_dx=0.08, lean_dy=-0.14, bulge=0.04)
