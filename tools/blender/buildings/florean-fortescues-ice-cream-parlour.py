"""Florean Fortescue's Ice Cream Parlour — a pastel Regency café front (original design).

A cream shopfront of slender engaged columns framing two great segmental-headed café windows
and a glazed double door, under a deep magenta-and-cream striped, scalloped awning. Above,
blush-pink stucco: a piano nobile of three tall French windows with pediments opening onto
a long cast-iron balcony, a second floor of hooded sashes, then a balustraded parapet whose
curved centre pediment carries a giant three-scoop sundae in a stone coupe.
"""
import math

import dakit as K
from fillerkit_r import House, V

W = 7.55
CREAM = 'paint-cream'
MAG = 'paint-magenta'
PINK = 'tint:plaster:#f3d3d6'
STONE = 'tint:sandstone:#f1e7d2'
FRAME = 'tint:oak:#f4efe4'


def build():
    h = House('florean-fortescues-ice-cream-parlour', W, interior='interior:#ffc890')
    G = 4.3
    h.shopfront(h=G, floor=0.16, paint=CREAM, trim=CREAM, pilaster='column', fascia_h=0.56, fascia_mat=MAG, gold='brass', pil_w=0.28,
                sill=0.45,
                items=[dict(kind='window', x=-2.4, w=2.55, cols=5, rows=3, arch='segmental', rise=0.3, theme='icecream', frame=FRAME),
                       dict(kind='door', x=0.0, w=1.1, transom=0.5, fanlight=True, glazed=True, case=MAG),
                       dict(kind='window', x=2.4, w=2.55, cols=5, rows=3, arch='segmental', rise=0.3, theme='icecream', frame=FRAME)],
                glow='#ffd0a0', door_leaf='paint-magenta')
    # striped scalloped awning across the shopfront, under the fascia
    h.awning(-W / 2 + 0.3, W / 2 - 0.3, G - 0.82, proj=1.45, drop=0.62, stripes=(MAG, CREAM), stripe_w=0.27)
    # piano nobile: French windows with pediments onto a long balcony
    fw = dict(w=1.05, h=2.25, z=0.12, kind='sash', cols=2, rows=4, pediment=STONE, frame=FRAME)
    h.storey(3.35, wall='render', mat=PINK, string=STONE, quoins=STONE, frame=FRAME, sill_mat=STONE,
             windows=[dict(x=-2.3, **fw), dict(x=0.0, **fw), dict(x=2.3, **fw)])
    h.balcony(-3.25, 3.25, G + 0.12, depth=0.6, y=0.0, slab=STONE)
    # second floor: hooded sashes with window boxes
    sw = dict(w=0.95, h=1.45, z=0.7, kind='sash', cols=2, rows=3, hood=STONE, frame=FRAME, box=('#f2a0c0',))
    h.storey(2.75, wall='render', mat=PINK, string=STONE, quoins=None, frame=FRAME, sill_mat=STONE,
             windows=[dict(x=-2.3, **sw), dict(x=0.0, w=0.95, h=1.45, z=0.7, kind='sash', cols=2, rows=3, hood=STONE, frame=FRAME, arch='round'),
                      dict(x=2.3, **sw)])
    zt = h.z
    K.sweep('fl-corn', K.PROFILE['cornice'], [V(-W / 2, 0, zt - 0.22), V(W / 2, 0, zt - 0.22)], STONE)
    # parapet: balustrade with pedestals, curved centre pediment
    h.balustrade(-W / 2, W / 2, zt, -0.06, h=0.8, mat=STONE, pedestals=(-W / 2 + 0.17, -1.45, 1.45, W / 2 - 0.17))
    for px in (-W / 2 + 0.17, W / 2 - 0.17):
        K.lathe(f'fl-urn{px}', [(0.0, 0), (0.12, 0.0), (0.08, 0.06), (0.16, 0.18), (0.14, 0.3), (0.06, 0.34), (0.08, 0.4), (0.0, 0.44)],
                (px, 0.08, zt + 0.84), STONE, segs=10)
    # segmental pediment wall
    pts = [(-1.3, zt + 0.8)]
    for i in range(13):
        a = math.pi * i / 12
        pts.append((1.3 * math.cos(math.pi - a), zt + 0.8 + 0.85 * math.sin(a)))
    pts = [(-1.3, zt)] + pts[1:-1] + [(1.3, zt + 0.8), (1.3, zt)]
    h.prism(pts, -0.06, 0.24, PINK)
    K.sweep('fl-pedc', [(0, 0), (0.08, 0), (0.12, 0.04), (0.12, 0.1), (0, 0.1)],
            [V(x, -0.06, z + 0.02) for (x, z) in pts[1:-1]], STONE, twist_up=V(0, -1, 0))
    # a round cartouche (lettering) in the pediment
    K.cylinder('fl-cart', 0.42, 0.06, (0, -0.08, zt + 1.08), STONE, segs=20, rot=(math.pi / 2, 0, 0))
    K.cylinder('fl-cart2', 0.36, 0.03, (0, -0.12, zt + 1.08), MAG, segs=20, rot=(math.pi / 2, 0, 0))
    # the sundae: a stone coupe with three pastel scoops, a wafer and a cherry
    cz = zt + 1.72
    K.lathe('fl-coupe', [(0.12, 0), (0.14, 0.04), (0.05, 0.1), (0.04, 0.3), (0.1, 0.36), (0.34, 0.5), (0.4, 0.6), (0.36, 0.62), (0.0, 0.6)],
            (0, 0.08, cz - 0.05), STONE, segs=16)
    for k, (x, z, r, c) in enumerate([(-0.18, 0.62, 0.22, '#f4b6c8'), (0.18, 0.62, 0.22, '#f6eccb'), (0.0, 0.86, 0.24, '#b8e0c0')]):
        K.lathe(f'fl-scoop{k}', [(0.0, -r * 0.9), (r * 0.7, -r * 0.75), (r * 1.02, -r * 0.35), (r * 0.95, 0.15 * r), (r * 0.7, 0.62 * r), (r * 0.35, 0.92 * r), (0.0, r)],
                (x, 0.08, cz + z), f'tint:plaster:{c}', segs=12)
    K.cylinder('fl-cherry', 0.07, 0.14, (0.04, 0.08, cz + 1.17), 'tint:plaster:#c0203a', segs=8, r2=0.05)
    K.box('fl-wafer', (0.08, 0.06, 0.42), (-0.16, 0.08, cz + 1.02), 'tint:sandstone:#d8a868', bevel=0.01, rot=(0, 0.35, 0))
    # roof behind the parapet
    h.eaves_roof(pitch=30, mat='slate-tile', end_mat='brick', fascia=STONE, overhang=0.0, course=0.25, gutter=None)
    h.chimney(-3.2, 4.3, h=1.7, w=0.9, d=0.6, pots=3, base=h.top_z - 1.0, mat=PINK)
    h.chimney(3.25, 3.6, h=1.6, w=0.7, d=0.6, pots=2, base=h.top_z - 1.2, mat=PINK)
    h.hang(-W / 2 + 0.3, G + 1.45, 'Ices', arm=1.0, width=0.6, height=0.6, ground='#5a0e36', style='cream', y=-0.6)
    h.lantern(W / 2 - 0.2, G + 1.1, y=-0.0, arm=0.36)
    h.finish(lean_dx=0.04, lean_dy=-0.06, bulge=0.02)
