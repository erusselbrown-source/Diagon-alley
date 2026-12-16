"""The Fizzing Whizzbee — a narrow sweetshop under a gambrel gable (original design).

Magenta shopfront with barley-sugar twisted columns, a fat bowed window and a glazed door;
above it a bowed oriel climbs the pink fish-scale tile-hung first floor, a cream-and-magenta
half-timbered second floor jetties out, and a steep gambrel gable carries a round attic
window and a giant swirl lollipop on its apex. Striped bonbon finials on the consoles.
"""
import math

from mathutils import Vector

import dakit as K
from fillerkit_r import House, V

W = 4.50
MAG = 'paint-magenta'
CREAM = 'paint-cream'
FRAME = 'tint:oak:#f4efe4'
TILE = 'tint:sandstone:#e6a0b4'


def barley(name, x, y, z0, z1, r=0.1):
    K.cylinder(f'{name}-core', r, z1 - z0, (x, y, (z0 + z1) / 2), CREAM, segs=10)
    pts = []
    n = int((z1 - z0) / 0.03)
    for i in range(n + 1):
        t = i / n
        a = t * (z1 - z0) / 0.32 * 2 * math.pi
        pts.append(Vector((x + r * math.cos(a), y + r * math.sin(a), z0 + t * (z1 - z0))))
    K.tube(f'{name}-twist', pts, r * 0.32, MAG, segs=5)


def build():
    h = House('the-fizzing-whizzbee', W, interior='interior:#ffc0d0')
    G = 3.9
    h.shopfront(h=G, floor=0.16, paint=MAG, trim=MAG, pilaster='plain', fascia_h=0.5, fascia_mat=CREAM, pil_w=0.26,
                items=[dict(kind='bay', x=-0.68, w=2.3, proj=0.6, facets=5, cols=2, rows=3, theme='sweets', frame=FRAME, stall=MAG),
                       dict(kind='door', x=1.42, w=0.95, transom=0.4, fanlight=True, glazed=True, case=CREAM)],
                glow='#ffc8e0', door_leaf='paint-cream')
    # barley-sugar columns standing in front of the pilasters
    for x in (-W / 2 + 0.15, 0.68, W / 2 - 0.15):
        barley(f'fw-bar{x:.2f}', x, -0.17, 0.5, G - 0.75, r=0.075)
    # bonbon finials on the consoles
    for sx in (-1, 1):
        x = sx * (W / 2 - 0.15)
        K.lathe(f'fw-bon{sx}', [(0.0, 0), (0.1, 0.03), (0.14, 0.12), (0.1, 0.21), (0.0, 0.24)], (x, -0.12, G + 0.02), MAG, segs=10)
        for k in (-1, 1):
            K.cylinder(f'fw-bonw{sx}{k}', 0.07, 0.08, (x + k * 0.17, -0.12, G + 0.14), CREAM, segs=6, r2=0.01, rot=(0, k * math.pi / 2, 0))
    # 1st floor: pink fish-scale tile hanging, an oriel over the bay and a small sash
    h.storey(2.9, wall='tile', mat='tint:plaster:#f2e2d2', tile_mat=TILE, string=CREAM, frame=FRAME,
             windows=[dict(x=-0.6, w=1.5, h=1.45, z=0.9, kind='oriel', proj=0.4, facets=3, cols=2, rows=3, stall=MAG, corbel=MAG, drop=0.5),
                      dict(x=1.45, w=0.75, h=1.3, z=0.9, kind='sash', cols=2, rows=3, shutters=MAG)])
    # tile scallops: little discs along every third course for a fish-scale edge
    for k in range(5):
        zz = G + 0.35 + k * 0.48
        for i in range(14):
            x = -W / 2 + 0.16 + i * 0.32
            if -1.45 < x < 0.3 or (1.0 < x < 1.95 and zz > G + 0.75):
                continue
            K.cylinder(f'fw-sc{k}-{i}', 0.15, 0.02, (x, -0.06, zz), TILE, segs=8, rot=(math.pi / 2 - 0.12, 0, 0))
    # 2nd floor: jettied, cream plaster with magenta timbers
    h.storey(2.6, wall='timber', mat='tint:plaster:#f6ecdc', jetty=0.32, timber=MAG, pattern='herring', frame=FRAME,
             windows=[dict(x=-1.0, w=1.05, h=1.25, z=0.75, kind='casement', cols=3, rows=3, box=('#f0e040',)),
                      dict(x=1.05, w=1.05, h=1.25, z=0.75, kind='casement', cols=3, rows=3, box=('#f0e040',))])
    # gambrel gable, jettied again
    hx = W / 2
    top = h.gable_roof(prof=[(-hx, 0.0), (-hx + 0.55, 2.0), (0.0, 3.15), (hx - 0.55, 2.0), (hx, 0.0)], mat='slate-tile',
                       gable='tint:plaster:#f6ecdc', barge=CREAM, overhang=0.3, fret=False, jetty=0.25, gable_jetty_mat=MAG, finial=False)
    zg = h.z
    # round attic window with a swirl surround
    K.lathe('fw-ocul', [(0.42, 0), (0.52, 0.0), (0.52, 0.07), (0.42, 0.07)], (0, h.fy - 0.02, zg + 1.45), CREAM, segs=20).rotation_euler = (math.pi / 2, 0, 0)
    K.cylinder('fw-ocg', 0.42, 0.02, (0, h.fy + 0.04, zg + 1.45), 'interior:#ffc0d0', segs=20, rot=(math.pi / 2, 0, 0))
    for k in range(4):
        a = k * math.pi / 4
        K.box(f'fw-ocb{k}', (0.84, 0.03, 0.03), (0, h.fy - 0.01, zg + 1.45), CREAM, rot=(0, a, 0))
    # gable timbers in magenta
    for sx in (-1, 1):
        h.beam((sx * 1.4, h.fy - 0.04, zg + 0.15), (sx * 0.62, h.fy - 0.04, zg + 1.1), 0.11, MAG)
    # the giant lollipop on the apex
    ay = h.fy - 0.32
    K.cylinder('fw-stick', 0.035, 0.9, (0, ay, top + 0.45), CREAM, segs=6)
    K.cylinder('fw-pop', 0.5, 0.12, (0, ay, top + 1.35), MAG, segs=24, rot=(math.pi / 2, 0, 0))
    sp = [Vector((math.cos(a) * 0.45 * a / 16, ay - 0.065, top + 1.35 + math.sin(a) * 0.45 * a / 16)) for a in [i * 0.4 for i in range(41)]]
    K.tube('fw-swirl', sp, 0.035, CREAM, segs=5)
    sp2 = [Vector((v.x, ay + 0.13, v.z)) for v in sp]
    K.tube('fw-swirl2', sp2, 0.035, CREAM, segs=5)
    h.chimney(1.5, 4.8, h=1.6, w=0.62, d=0.55, pots=2, base=top - 1.1, mat='tint:brick:#a07068')
    h.hang(-W / 2 + 0.3, G + 1.3, 'Sweets', arm=0.95, width=0.56, height=0.56, ground='#6a0f44', style='cream', y=0.0)
    h.lantern(W / 2 - 0.18, G - 1.15, y=-0.02, arm=0.32, glow='#ffd0e0')
    h.finish(lean_dx=-0.1, lean_dy=-0.2, bulge=0.05)
