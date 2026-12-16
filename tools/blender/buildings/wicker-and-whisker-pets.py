"""Wicker & Whisker Pets — a menagerie in a converted hay-loft (original design).

Teal shopfront with a wide segment-headed window, a mustard door and a side light. Brick
first floor with keystoned sashes and teal shutters; above, a barn-like gambrel gable clad
in teal weatherboarding, its loft doors flung open beneath a hoist beam, pulley and rope
from which a big wicker basket dangles. A cat weathervane prowls on the apex.
"""
import math

from mathutils import Vector

import dakit as K
import fillerkit as F
from fillerkit import Win, Opening

W = 5.9
TEAL = 'paint-teal'
MUSTARD = 'paint-mustard'
BRICK = 'tint:brick:#c08a70'
WICKER = 'tint:oak:#c8a060'


def basket(x, y, z):
    K.lathe('basket', [(0.0, 0.0), (0.22, 0.0), (0.27, 0.06), (0.3, 0.3), (0.32, 0.38), (0.29, 0.4), (0.27, 0.12), (0.0, 0.12)],
            (x, y, z - 0.4), WICKER, segs=14)
    for k in range(3):
        K.cylinder(f'basket-band{k}', 0.285 + 0.01 * k, 0.03, (x, y, z - 0.33 + k * 0.1), 'tint:oak:#8a6030', segs=14)
    for sx in (-1, 1):
        K.tube(f'basket-rope{sx}', [Vector((x + sx * 0.28, y, z - 0.04)), Vector((x, y, z + 0.35))], 0.012, 'tint:oak:#b09060', segs=4)


def cat_vane(x, y, z):
    K.cylinder('vane-rod', 0.02, 1.1, (x, y, z + 0.55), 'iron', segs=6)
    K.lathe('vane-ball', [(0.0, 0.0), (0.06, 0.03), (0.07, 0.07), (0.06, 0.11), (0.0, 0.14)], (x, y, z + 0.35), 'brass', segs=10)
    # N-S arms
    for a in (0.0, math.pi / 2):
        K.box(f'vane-arm{a:.1f}', (0.5, 0.015, 0.015), (x, y, z + 0.62), 'iron', rot=(0, 0, a))
    # arrow + cat silhouette (side-on, facing along the street)
    cy = y
    K.box('vane-arrow', (0.015, 0.9, 0.02), (x, cy, z + 0.95), 'iron')
    F.poly_slab('vane-tail', [(x, cy + 0.45, z + 0.9), (x, cy + 0.6, z + 0.85), (x, cy + 0.6, z + 1.05), (x, cy + 0.45, z + 1.0)], (0.015, 0, 0), 'iron')
    cat = [(0.0, 0.0), (0.42, 0.0), (0.44, 0.16), (0.5, 0.22), (0.52, 0.36), (0.47, 0.4), (0.44, 0.34), (0.39, 0.38), (0.36, 0.3),
           (0.37, 0.18), (0.1, 0.2), (0.02, 0.25), (-0.06, 0.45), (-0.1, 0.44), (-0.02, 0.22), (0.0, 0.1)]
    F.poly_slab('vane-cat', [(x - 0.0075, cy - 0.25 + px, z + 0.97 + pz) for (px, pz) in cat], (0.015, 0, 0), 'iron')


def build():
    h = F.House('wicker-and-whisker-pets', W)
    h.timber = TEAL
    hx = W / 2
    G, floor = 3.75, 0.16
    h.shopfront(G, floor, [
        {'kind': 'flat', 'x': -1.55, 'w': 2.1, 'h': 2.0, 'sill': 0.6, 'cols': 4, 'rows': 3, 'arch': 'segmental', 'rise': 0.22, 'glow': '#ffc070'},
        {'kind': 'door', 'x': 0.55, 'w': 1.0, 'h': 2.2, 'transom': 0.38, 'glazed': True, 'fanlight': True, 'leaf': MUSTARD},
        {'kind': 'flat', 'x': 1.95, 'w': 0.95, 'h': 1.9, 'sill': 0.7, 'cols': 2, 'rows': 4, 'glow': '#ffd080'},
    ], paint=TEAL, trim=MUSTARD, pilaster='fluted', fascia_ground=TEAL, fascia_h=0.5)
    h.lantern(1.3, 2.95, 0.0, arm=0.3)

    # brick first floor: keystoned sashes with shutters, the trade board between them
    yf1 = h.storey(2.95, 'brick', [
        Win(-1.65, 0.75, 0.9, 1.55, cols=2, rows=3, lintel='sandstone', keystone=True, shutters=TEAL, meeting=True, frame='paint-cream'),
        Win(1.65, 0.75, 0.9, 1.55, cols=2, rows=3, lintel='sandstone', keystone=True, shutters=TEAL, meeting=True, frame='paint-cream', box=True),
    ], wall_mat=BRICK, string='string', string_mat='sandstone', jetty=0.0)
    h.sign_board(1, 0.0, G + 1.55, 1.3, 0.38, yf1, TEAL, frame='brass')
    K.sweep('s1-band', K.PROFILE['string'], [Vector((-hx, yf1, h.z - 0.12)), Vector((hx, yf1, h.z - 0.12))], 'sandstone')
    z, yf = h.z, h.yf
    # gambrel gable (barn roof) to the street
    prof = [(-hx, z), (-hx + 0.62, z + 2.35), (0.0, z + 3.75), (hx - 0.62, z + 2.35), (hx, z)]
    gops = [Opening(0.0, 0.25, 1.15, 1.7), Opening(-1.55, 0.55, 0.62, 0.95), Opening(1.55, 0.55, 0.62, 0.95), Opening(0.0, 2.25, 0.42, 0.42, arch='round')]
    h.profile_roof('y', prof, 'slate-tile', front_ov=0.42, ends=('plaster', 'brick'), barge=MUSTARD, front_openings=gops, front_base=z,
                   gutter=False, ridge_mat='lead')
    F.hung_courses('gam-boards', -hx, hx, z + 0.02, z + 3.7, yf, TEAL, h.rng, openings=gops, base=z, course=0.2, th=0.024, lift=0.03,
                   boards=True, xlim=F.outline_xlim(prof), margin=0.06)
    for i, o in enumerate(gops[1:]):
        h.window(f'gw{i}', Win(o.x, o.z, o.w, o.h, arch=o.arch, cols=2 if i < 2 else 1, rows=3 if i < 2 else 1, frame=MUSTARD,
                               sill=i < 2, recess=0.08), z, yf)
    # loft doorway: frame, open batten doors, warm loft behind
    lo = gops[0]
    path = [Vector((lo.x - lo.w / 2 - 0.05, yf - 0.03, z + lo.z)), Vector((lo.x - lo.w / 2 - 0.05, yf - 0.03, z + lo.z + lo.h + 0.05)),
            Vector((lo.x + lo.w / 2 + 0.05, yf - 0.03, z + lo.z + lo.h + 0.05)), Vector((lo.x + lo.w / 2 + 0.05, yf - 0.03, z + lo.z))]
    K.sweep('loft-frame', [(0, 0), (0.0, 0.12), (0.06, 0.12), (0.06, 0.0)], path, MUSTARD)
    K.box('loft-sill', (lo.w + 0.2, 0.36, 0.08), (lo.x, yf - 0.1, z + lo.z - 0.02), 'tint:oak:#6a4a2a', bevel=0.012)
    K.box('loft-room', (lo.w + 0.3, 1.2, lo.h + 0.3), (lo.x, yf + 0.3 + 0.6, z + lo.z + lo.h / 2), F.WARM)
    for sx in (-1, 1):
        ang = sx * 1.1
        hxp = lo.x + sx * lo.w / 2
        cx = hxp + sx * math.cos(1.1) * lo.w / 4
        cy = yf - 0.06 - math.sin(1.1) * lo.w / 4
        d = K.box(f'loft-door{sx}', (lo.w / 2, 0.05, lo.h - 0.04), (cx, cy, z + lo.z + lo.h / 2), MUSTARD, rot=(0, 0, ang))
        for k, zz in enumerate((0.25, lo.h - 0.25)):
            K.box(f'loft-ledge{sx}{k}', (lo.w / 2 - 0.04, 0.03, 0.12), (cx - 0.02 * math.sin(ang), cy - 0.03, z + lo.z + zz), TEAL, rot=(0, 0, ang))
        del d
    # hoist beam, pulley, rope and the wicker basket
    by = yf - 1.05
    bz = z + 3.0
    K.box('hoist-beam', (0.18, 1.45, 0.2), (0, yf - 0.4, bz), 'tint:oak:#4a3424', bevel=0.02)
    K.corbel('hoist-strut', Vector((0, yf, bz - 0.08)), 0.75, 0.8, 'tint:oak:#4a3424', thick=0.12)
    K.cylinder('hoist-pulley', 0.13, 0.06, (0, by, bz - 0.22), 'iron', segs=12, rot=(0, math.pi / 2, 0))
    K.box('hoist-yoke', (0.12, 0.06, 0.22), (0, by, bz - 0.12), 'iron')
    K.tube('hoist-rope', [Vector((0, by - 0.13, bz - 0.22)), Vector((0, by - 0.13, z - 0.6))], 0.014, 'tint:oak:#b09060', segs=5)
    K.tube('hoist-rope2', [Vector((0, by + 0.13, bz - 0.22)), Vector((0, by + 0.13, z + 0.1)), Vector((0.12, yf - 0.05, z + 0.12))], 0.012,
           'tint:oak:#b09060', segs=5)
    basket(0, by - 0.13, z - 0.95)
    cat_vane(0.0, yf - 0.3, z + 3.75)
    # chimneys
    h.chimney(1.4, 4.4, z + 1.6, z + 4.6, w=0.65, d=0.6, pots=2)
    h.chimney(-hx + 0.4, 6.6, z + 0.5, z + 3.6, w=0.6, d=0.6, pots=1)
    h.hang(hx - 0.3, G + 2.25, yf1, 'Menagerie', '#0e2e2e', style='cream')
    h.finish(lean=0.22, twist=0.1, rack=0.14, sag=0.05, bulge=0.05)
