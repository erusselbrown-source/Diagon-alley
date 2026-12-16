"""The Copper Kettle Tea Rooms — a cosy twin-gabled tea shop (original design).

Cream shopfront with emerald trim, two many-paned tea-room windows and a central door
under a long emerald-and-cream striped awning. A jettied cream-rendered first floor with
shuttered casements; above, two steep twin gables side by side (an M-shaped skyline),
hung with clay tiles, with fretted emerald bargeboards and a valley between them. A huge
copper kettle hangs from a scrolled iron bracket as the sign, steam curling from its spout.
"""
import math

from mathutils import Vector

import dakit as K
import fillerkit as F
from fillerkit import Win, Opening

W = 6.8
CREAM = 'paint-cream'
EMERALD = 'paint-emerald'
RENDER = 'tint:plaster:#efe4c8'


def kettle(x, y, z):
    """Copper kettle (about 0.9 m across) hanging with its handle top at z."""
    s = 1.65
    bz = z - 0.62 * s
    K.lathe('kettle-body', [(0.0, 0.0), (0.2 * s, 0.0), (0.26 * s, 0.04 * s), (0.3 * s, 0.14 * s), (0.29 * s, 0.24 * s), (0.22 * s, 0.32 * s),
                            (0.12 * s, 0.36 * s), (0.11 * s, 0.38 * s), (0.0, 0.38 * s)], (x, y, bz), 'copper', segs=18)
    K.lathe('kettle-lid', [(0.12 * s, 0.0), (0.1 * s, 0.03 * s), (0.04 * s, 0.05 * s), (0.03 * s, 0.08 * s), (0.04 * s, 0.1 * s), (0.0, 0.11 * s)],
            (x, y, bz + 0.38 * s), 'brass', segs=12)
    K.lathe('kettle-foot', [(0.2 * s, 0.0), (0.21 * s, 0.02 * s), (0.0, 0.02 * s)], (x, y, bz - 0.02 * s), 'brass', segs=18)
    # spout, pointing along the street (+X), curving up
    sp = K.bezier_path((x + 0.22 * s, y, bz + 0.1 * s), (x + 0.38 * s, y, bz + 0.12 * s), (x + 0.46 * s, y, bz + 0.22 * s), (x + 0.52 * s, y, bz + 0.34 * s), n=8)
    for i in range(len(sp) - 1):
        r = 0.055 * s * (1 - i / len(sp) * 0.55)
        K.tube(f'kettle-spout{i}', [sp[i], sp[i + 1]], r, 'copper', segs=8)
    # arched handle
    hp = [Vector((x + 0.2 * s * math.cos(math.pi * i / 10), y, bz + 0.34 * s + 0.26 * s * math.sin(math.pi * i / 10))) for i in range(11)]
    K.tube('kettle-handle', hp, 0.022 * s, 'brass', segs=6)
    K.empty('smoke.kettle', (sp[-1].x + 0.02, y, sp[-1].z + 0.04))
    return bz + 0.6 * s


def build():
    h = F.House('the-copper-kettle-tea-rooms', W)
    h.timber = EMERALD
    hx = W / 2
    G, floor = 3.8, 0.16
    h.shopfront(G, floor, [
        {'kind': 'flat', 'x': -2.0, 'w': 1.9, 'h': 1.8, 'sill': 0.72, 'cols': 4, 'rows': 3, 'glow': '#ffc080'},
        {'kind': 'door', 'x': 0.0, 'w': 1.0, 'h': 2.2, 'transom': 0.38, 'glazed': True, 'fanlight': True, 'leaf': EMERALD},
        {'kind': 'flat', 'x': 2.0, 'w': 1.9, 'h': 1.8, 'sill': 0.72, 'cols': 4, 'rows': 3, 'glow': '#ffb870'},
    ], paint=CREAM, trim=EMERALD, pilaster='fluted', piers=(-0.82, 0.82), fascia_ground=CREAM, fascia_h=0.5)
    h.awning(-3.08, 3.08, 3.08, 1.15, 0.55, (EMERALD, CREAM), stripe=0.34)

    yf1 = h.storey(2.75, 'render', [
        Win(-2.05, 0.75, 1.15, 1.3, cols=3, rows=2, shutters=EMERALD, frame=EMERALD, box=True, flowers='tint:plaster:#e86a6a'),
        Win(2.05, 0.75, 1.15, 1.3, cols=3, rows=2, shutters=EMERALD, frame=EMERALD, box=True, flowers='tint:plaster:#f0d040'),
    ], jetty=0.3, wall_mat=RENDER, frame=EMERALD, jetty_mat='tint:oak:#4a3424')
    h.sign_board(1, 0.0, G + 1.45, 1.3, 0.4, yf1, CREAM, frame='copper')
    # the kettle sign on its bracket
    bx = hx - 0.35
    bz = G + 2.3
    arm = 1.25
    K.tube('kb-arm', [Vector((bx, yf1, bz)), Vector((bx, yf1 - arm, bz))], 0.028, 'iron', segs=8)
    K.tube('kb-strut', K.bezier_path((bx, yf1, bz - 0.7), (bx, yf1 - 0.4, bz - 0.6), (bx, yf1 - 0.8, bz - 0.25), (bx, yf1 - 0.95, bz)), 0.018, 'iron', segs=6)
    pts = []
    for i in range(22):
        t = i / 21
        a = t * math.pi * 2.6
        r = 0.18 * (1 - t * 0.8)
        pts.append(Vector((bx, yf1 - 0.45 + r * math.cos(a), bz - 0.3 + r * math.sin(a))))
    K.tube('kb-scroll', pts, 0.012, 'iron', segs=5)
    K.box('kb-plate', (0.12, 0.04, 0.8), (bx, yf1 - 0.02, bz - 0.3), 'iron', bevel=0.012)
    ky = yf1 - arm + 0.18
    K.tube('kb-chain', [Vector((bx, ky, bz)), Vector((bx, ky, bz - 0.18))], 0.01, 'iron', segs=4)
    kettle(bx - 0.05, ky, bz - 0.18)
    h.lantern(-hx + 0.4, G + 1.4, yf1, arm=0.32)

    # twin gables
    z, yf = h.z, h.yf
    apex = z + 3.3
    for k, (xa, xb) in enumerate(((-hx, 0.0), (0.0, hx))):
        xc = (xa + xb) / 2
        prof = [(xa, z), (xc, apex), (xb, z)]
        gop = [Opening(xc, 0.45, 1.05, 1.25, arch='segmental', rise=0.15)]
        h.profile_roof('y', prof, 'slate-tile', front_ov=0.3, ends=('plaster', 'brick'), barge=EMERALD, fret=True, front_openings=gop, front_base=z,
                       gutter=False, finial=EMERALD)
        F.hung_courses(f'gtile{k}', xa, xb, z + 0.02, apex - 0.1, yf, 'terracotta', h.rng, openings=gop, base=z, course=0.14,
                       xlim=F.outline_xlim(prof), margin=0.07)
        h.window(f'gw{k}', Win(xc, 0.45, 1.05, 1.25, arch='segmental', rise=0.15, cols=3, rows=3, frame=EMERALD, recess=0.08,
                               lit=F.WARM if k == 0 else F.DIM), z, yf)
        K.timber(f'gsole{k}', (xa + 0.05, yf - 0.05, z + 0.08), (xb - 0.05, yf - 0.05, z + 0.08), 0.14, 'tint:oak:#4a3424')
    K.box('valley', (0.36, h.D - yf, 0.08), (0.0, (yf + h.D) / 2, z + 0.02), 'lead')
    h.chimney(0.0, 5.2, z + 0.1, apex + 1.0, w=0.75, d=0.7, pots=3)
    h.chimney(hx - 0.35, 6.4, z + 0.1, apex - 0.2, w=0.6, d=0.6, pots=1)
    h.finish(lean=0.2, twist=-0.08, rack=0.12, sag=0.05, bulge=0.05)
