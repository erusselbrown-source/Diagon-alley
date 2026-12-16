"""Sugarplum's Sweet Shop — a confectioner's in candy pink and cream (original design).

Twin bowed display windows either side of a door framed by barley-sugar twist columns,
under a striped, scallop-edged awning. Above: a wide bowed oriel on the first floor, three
pedimented sashes on the second, then a bell-curved mansard (like an iced cake) with two
round-headed dormers, crowned by a giant swirled lollipop finial. Pink render, cream trim.
"""
import math

from mathutils import Vector

import dakit as K
import fillerkit as F
from fillerkit import Win

W = 6.0
PINK = 'paint-magenta'
CREAM = 'paint-cream'
RENDER = 'tint:plaster:#f4b8cc'
ROOF = 'tint:slate-tile:#a493b4'


def barley_column(name, x, y, h, r=0.085):
    """Pink column with two cream helical stripes (barley-sugar twist)."""
    K.cylinder(f'{name}-core', r, h, (x, y, h / 2 + 0.42), PINK, segs=12)
    for k in range(2):
        pts = []
        n = 34
        for i in range(n + 1):
            t = i / n
            a = t * math.pi * 2 * 5 + k * math.pi
            pts.append(Vector((x + (r + 0.004) * math.cos(a), y + (r + 0.004) * math.sin(a), 0.42 + t * h)))
        K.tube(f'{name}-stripe{k}', pts, 0.022, CREAM, segs=5)
    K.lathe(f'{name}-base', [(0.13, 0), (0.13, 0.1), (0.11, 0.16), (0.12, 0.3), (0.1, 0.42), (0.0, 0.42)], (x, y, 0), CREAM, segs=12)
    K.lathe(f'{name}-cap', [(0.09, 0), (0.13, 0.08), (0.15, 0.14), (0.15, 0.2), (0.0, 0.2)], (x, y, 0.42 + h), CREAM, segs=12)


def lollipop(x, y, z):
    K.cylinder('lolly-stick', 0.03, 1.1, (x, y, z + 0.55), CREAM, segs=8)
    K.cylinder('lolly-disc', 0.42, 0.1, (x, y, z + 1.45), PINK, segs=24, rot=(math.pi / 2, 0, 0))
    pts = []
    for i in range(48):
        t = i / 47
        a = t * math.pi * 2 * 3
        r = 0.05 + 0.34 * t
        pts.append(Vector((x + r * math.cos(a), y - 0.055, z + 1.45 + r * math.sin(a))))
    K.tube('lolly-swirl', pts, 0.028, CREAM, segs=6)


def build():
    h = F.House('sugarplums-sweet-shop', W)
    h.timber = CREAM
    G, floor = 3.95, 0.16
    h.shopfront(G, floor, [
        {'kind': 'bow', 'x': -1.72, 'w': 2.0, 'h': 1.85, 'sill': 0.55, 'proj': 0.6, 'cols': 2, 'rows': 4, 'facets': 5, 'glow': '#ffb8c8'},
        {'kind': 'door', 'x': 0.0, 'w': 0.95, 'h': 2.2, 'transom': 0.42, 'glazed': True, 'fanlight': True, 'leaf': PINK},
        {'kind': 'bow', 'x': 1.72, 'w': 2.0, 'h': 1.85, 'sill': 0.55, 'proj': 0.6, 'cols': 2, 'rows': 4, 'facets': 5, 'glow': '#ffc890'},
    ], paint=PINK, trim=CREAM, pilaster='panel', fascia_ground=PINK, fascia_h=0.5)
    for sx in (-1, 1):
        barley_column(f'col{sx}', sx * 0.6, -0.1, 2.5)
    # striped awning under the fascia, with the trade word on the valance
    h.awning(-2.7, 2.7, 3.2, 1.25, 0.62, (PINK, CREAM), yf=0.0, stripe=0.3)

    # first floor: wide bowed oriel flanked by narrow sashes with window boxes
    h.storey(3.0, 'render', [
        Win(0.0, 0.7, 2.5, 1.55, kind='oriel', proj=0.5, facets=5, cols=2, rows=3),
        Win(-2.15, 0.75, 0.72, 1.55, cols=2, rows=3, architrave=CREAM, box=True, meeting=True),
        Win(2.15, 0.75, 0.72, 1.55, cols=2, rows=3, architrave=CREAM, box=True, meeting=True, flowers='tint:plaster:#f0e070'),
    ], wall_mat=RENDER, frame=CREAM, string='string', string_mat=CREAM, quoins=CREAM, oriel_stall=PINK)
    # second floor: three pedimented sashes
    h.storey(2.7, 'render', [
        Win(-1.75, 0.7, 0.8, 1.35, cols=2, rows=3, architrave=CREAM, hood='pediment', meeting=True),
        Win(0.0, 0.7, 0.8, 1.35, cols=2, rows=3, architrave=CREAM, hood='pediment', meeting=True, lit=F.DIM),
        Win(1.75, 0.7, 0.8, 1.35, cols=2, rows=3, architrave=CREAM, hood='pediment', meeting=True),
    ], wall_mat=RENDER, frame=CREAM, string='string', string_mat=CREAM, quoins=CREAM)
    z = h.z
    yf = h.yf
    # cream eaves cornice
    K.sweep('eave-cornice', K.PROFILE['cornice'], [Vector((-W / 2, yf, z - 0.22)), Vector((W / 2, yf, z - 0.22))], CREAM)
    # bell-curved mansard (ridge along x), party gables in brick
    D = h.D
    bell = [(yf - 0.18, z), (yf + 0.05, z + 0.55), (yf + 0.3, z + 1.15), (yf + 0.7, z + 1.75), (yf + 1.25, z + 2.2), (yf + 2.2, z + 2.55),
            ((yf + D) / 2, z + 2.75)]
    back = [(yf + D - p[0], p[1]) for p in reversed(bell)][1:]
    h.profile_roof('x', bell + back, ROOF, eave=0.0, ends=('brick', 'brick'), ridge_mat=CREAM)
    # cream cresting along the ridge
    rz = z + 2.75
    for k in range(9):
        x = -W / 2 + 0.3 + k * (W - 0.6) / 8
        K.lathe(f'crest{k}', [(0.03, 0), (0.05, 0.06), (0.02, 0.12), (0.04, 0.18), (0.0, 0.24)], (x, (yf + D) / 2, rz + 0.06), CREAM, segs=6)
    # round-headed dormers in the bell
    for sx in (-1, 1):
        h.dormer(f'dm{sx}', sx * 1.45, yf + 0.12, z + 0.5, 1.0, 1.35, wall_mat=CREAM, frame=CREAM, roof_mat='lead', kind='round',
                 cols=2, rows=2, depth=1.5)
    # chimneys on the party walls
    for sx in (-1, 1):
        h.chimney(sx * (W / 2 - 0.4), (yf + D) / 2 + 0.9, z + 2.0, rz + 1.25, w=0.62, d=0.8, pots=2 if sx < 0 else 3)
    lollipop(0.0, (yf + D) / 2, rz + 0.05)

    h.hang(W / 2 - 0.3, G + 1.85, 0.0, 'Sweets', '#6a0f44', style='cream')
    h.lantern(-W / 2 + 0.42, G + 1.55, 0.0)
    # trade word on a board over the door transom, under the awning
    h.sign_board(1, 0.0, 2.95, 1.0, 0.2, -0.02, PINK)
    h.finish(lean=0.18, twist=0.06, rack=0.08, sag=0.04, bulge=0.04)
