"""Broomstix — a Quidditch outfitter's (original design).

The ground storey is a double-height emerald shopfront with one towering round-arched
display window, tall enough for brooms standing on end, beside a door with a mezzanine
window above. A red-brick first floor carries a pair of giant crossed brooms over the trade
board; above, a hipped slate roof with a big gabled dormer, and a flagpole flying a mustard
pennant topped by a winged golden ball.
"""
import math

from mathutils import Vector, Matrix

import dakit as K
import fillerkit as F
from fillerkit import Win

W = 5.55
EMERALD = 'paint-emerald'
MUSTARD = 'paint-mustard'
BRICK = 'tint:brick:#b86850'
TWIG = 'tint:oak:#c8a058'


def broom(name, a, b, s=1.0):
    """Broom from handle end a to bristle end b."""
    import bpy
    a, b = Vector(a), Vector(b)
    d = (b - a)
    L = d.length
    objs = [K.tube(f'{name}-handle', [Vector((0, 0, 0)), Vector((0, 0.02, L * 0.35)), Vector((0, 0, L * 0.72))], 0.035 * s, 'tint:oak:#6a4228', segs=6)]
    objs.append(K.lathe(f'{name}-tail', [(0.05 * s, L * 0.7), (0.09 * s, L * 0.76), (0.16 * s, L * 0.9), (0.2 * s, L), (0.0, L)], (0, 0, 0), TWIG, segs=10))
    for k in range(2):
        objs.append(K.cylinder(f'{name}-bind{k}', 0.075 * s + 0.01 * k, 0.05, (0, 0, L * (0.73 + 0.05 * k)), 'brass', segs=10))
    bpy.context.view_layer.update()
    R = Matrix.Translation(a) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4()
    for o in objs:
        o.matrix_world = R @ o.matrix_world
    return objs


def build():
    h = F.House('broomstix', W)
    hx = W / 2
    G, floor = 5.55, 0.16
    h.shopfront(G, floor, [
        {'kind': 'flat', 'x': -0.72, 'w': 2.25, 'h': 4.05, 'sill': 0.45, 'cols': 3, 'rows': 6, 'arch': 'round', 'glow': '#fff0c8', 'idepth': 1.8},
        {'kind': 'door', 'x': 1.72, 'w': 0.95, 'h': 2.2, 'transom': 0.42, 'glazed': True, 'fanlight': True, 'leaf': MUSTARD},
        {'kind': 'win', 'x': 1.72, 'sill': 3.25, 'w': 0.8, 'h': 1.25, 'cols': 2, 'rows': 3, 'arch': 'round', 'architrave': MUSTARD},
    ], paint=EMERALD, trim=MUSTARD, pilaster='panel', piers=(0.74,), fascia_ground=EMERALD, fascia_h=0.52)
    # gilded fan of spokes over the arched window head
    for k in range(7):
        a = math.pi * (k + 1) / 8
        r0, r1 = 1.2, 1.38
        cz = 0.45 + 4.05 - 1.125
        K.box(f'fan{k}', (0.06, 0.04, r1 - r0), (-0.72 + (r0 + r1) / 2 * math.cos(a), -0.03, cz + (r0 + r1) / 2 * math.sin(a)), 'brass',
              rot=(0, math.pi / 2 - a, 0))
    h.lantern(0.74, 2.6, -0.2, arm=0.3)

    yf1 = h.storey(2.85, 'brick', [
        Win(-1.55, 0.75, 0.85, 1.55, cols=2, rows=3, lintel='sandstone', keystone=True, meeting=True, frame='paint-cream', hood='flat'),
        Win(1.55, 0.75, 0.85, 1.55, cols=2, rows=3, lintel='sandstone', keystone=True, meeting=True, frame='paint-cream', hood='flat', box=True),
    ], wall_mat=BRICK, string='string', string_mat='sandstone', quoins='sandstone')
    h.sign_board(1, 0.0, G + 0.75, 1.1, 0.34, yf1, EMERALD)
    # giant crossed brooms over the board
    broom('br1', (-0.75, yf1 - 0.12, G + 1.0), (0.85, yf1 - 0.12, G + 2.6), s=1.2)
    broom('br2', (0.75, yf1 - 0.2, G + 1.0), (-0.85, yf1 - 0.2, G + 2.6), s=1.2)
    K.cylinder('br-boss', 0.12, 0.08, (0.0, yf1 - 0.22, G + 1.8), 'brass', segs=12, rot=(math.pi / 2, 0, 0))
    yf2 = h.storey(2.45, 'brick', [
        Win(-1.55, 0.6, 0.8, 1.25, cols=2, rows=2, lintel='sandstone', meeting=True, frame='paint-cream', lit=F.DIM),
        Win(0.0, 0.6, 0.8, 1.25, cols=2, rows=2, lintel='sandstone', meeting=True, frame='paint-cream'),
        Win(1.55, 0.6, 0.8, 1.25, cols=2, rows=2, lintel='sandstone', meeting=True, frame='paint-cream'),
    ], wall_mat=BRICK, string='string', string_mat='sandstone', quoins='sandstone')
    K.sweep('eave-corn', K.PROFILE['cornice'], [Vector((-hx, yf2, h.z - 0.22)), Vector((hx, yf2, h.z - 0.22))], 'sandstone')
    z, yf = h.z, h.yf
    objs, zr = h.hip_roof(z, 52, 'slate-tile', ov=0.3)
    hz, zr, ye, yr0, yr1, t = h.hip
    # big gabled dormer on the front hip
    h.dormer('dorm', 0.0, yf + 0.05, z + 0.15, 1.5, 1.6, wall_mat=BRICK, frame='paint-cream', roof_mat='slate-tile', kind='gable', cols=3, rows=2,
             depth=2.2, pitch=52, cheek_mat=EMERALD)
    # flagpole with pennant and a winged golden ball
    fy = yr0 + 0.05
    K.cylinder('flag-pole', 0.035, 2.6, (0, fy, zr + 1.3), 'tint:oak:#5a3a22', segs=8)
    K.cylinder('flag-foot', 0.1, 0.2, (0, fy, zr + 0.1), 'lead', segs=8)
    F.poly_slab('pennant', [(0.0, fy, zr + 2.45), (0.0, fy - 1.3, zr + 2.15), (0.0, fy, zr + 1.85)], (0.02, 0, 0), MUSTARD)
    F.poly_slab('pennant-stripe', [(0.021, fy - 0.05, zr + 2.3), (0.021, fy - 0.8, zr + 2.15), (0.021, fy - 0.05, zr + 2.0)], (0.006, 0, 0), EMERALD)
    K.lathe('flag-ball', [(0.0, 0.0)] + [(0.11 * math.sin(math.pi * i / 8), 0.11 - 0.11 * math.cos(math.pi * i / 8)) for i in range(1, 8)] + [(0.0, 0.22)],
            (0, fy, zr + 2.62), 'brass', segs=12)
    for sx in (-1, 1):
        F.poly_slab(f'wing{sx}', [(sx * 0.08, fy, zr + 2.74), (sx * 0.42, fy + 0.02, zr + 2.98), (sx * 0.5, fy + 0.02, zr + 2.86), (sx * 0.38, fy + 0.01, zr + 2.78),
                                  (sx * 0.46, fy + 0.01, zr + 2.72), (sx * 0.1, fy, zr + 2.68)], (0, 0.01, 0), 'tint:plaster:#f4f0e6')
    for sx in (-1, 1):
        h.chimney(sx * (hx - 0.35), 5.6 - (sx + 1) * 0.6, z - 0.2, zr + 0.9, w=0.6, d=0.7, pots=2)
    h.hang(-hx + 0.3, G + 2.1, yf1, 'Quidditch', '#143a24', style='cream')
    h.finish(lean=0.16, twist=0.06, rack=0.1, sag=0.04, bulge=0.04)
