"""Scribbulus Writing Implements — a Georgian stationer's under a crow-stepped gable (original design).

Indigo Georgian shopfront: two narrow-paned windows (small panes, slim glazing bars) either
side of a door with a fanlight and a bracketed hood. Dark red brick above with a Venetian
window, gauged-brick flat arches and keystones, and a tall crow-stepped gable with stone
copings and an oculus. A giant white quill stands in a huge indigo inkpot on an iron
bracket, leaning out over the street as the shop's sign.
"""
import math

from mathutils import Vector

import dakit as K
import fillerkit as F
from fillerkit import Win, Opening

W = 6.05
INDIGO = 'paint-indigo'
CREAM = 'paint-cream'
BRICK = 'tint:brick:#a05848'
GAUGED = 'tint:brick:#d09070'
STONE = 'tint:sandstone:#e6dac4'


def quill(bx, y0, z0):
    """Inkpot on a bracket shelf with a giant quill leaning out toward the street (feather in the YZ plane)."""
    K.box('ink-shelf', (0.7, 0.75, 0.08), (bx, y0 - 0.4, z0 - 0.04), 'iron', bevel=0.01)
    K.corbel('ink-brk', Vector((bx, y0, z0 - 0.06)), 0.7, 0.6, 'iron', thick=0.06)
    cy = y0 - 0.45
    K.lathe('inkpot', [(0.0, 0.0), (0.26, 0.0), (0.3, 0.06), (0.3, 0.3), (0.2, 0.4), (0.12, 0.44), (0.12, 0.5), (0.15, 0.52), (0.0, 0.52)],
            (bx, cy, z0), 'tint:plaster:#24305e', segs=14)
    K.cylinder('ink', 0.11, 0.01, (bx, cy, z0 + 0.5), 'glow:#101830:0.3', segs=10)
    base = Vector((bx, cy, z0 + 0.35))
    tip = Vector((bx, y0 - 1.75, z0 + 2.7))
    d = (tip - base).normalized()
    perp = Vector((0, -d.z, d.y))      # in the YZ plane, perpendicular to the shaft
    if perp.z < 0:
        perp = -perp
    L = (tip - base).length
    K.tube('quill-shaft', [base, base + d * (L * 0.98)], 0.022, 'tint:plaster:#f0e8d0', segs=6)
    K.cylinder('quill-nib', 0.03, 0.22, tuple(base - d * 0.1), 'brass', segs=6, r2=0.003)
    bpy_nib = K.bpy.data.objects['quill-nib']
    bpy_nib.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    # vane: curved outline either side of the shaft, with a couple of splits
    for side, wmax in ((1, 0.36), (-1, 0.24)):
        pts = []
        n = 14
        for i in range(n + 1):
            t = 0.22 + 0.78 * i / n
            w = wmax * math.sin(math.pi * (t - 0.22) / 0.78) ** 0.7 * (1 - 0.25 * t)
            if i in (5, 9):
                w *= 0.55
            pts.append(base + d * (L * t) + perp * (side * w) + Vector((0, 0, 0)))
        pts.append(base + d * L)
        spine = [base + d * (L * (0.22 + 0.78 * i / n)) for i in range(n, -1, -1)]
        poly = [(p.x - 0.008, p.y, p.z) for p in pts + spine]
        F.poly_slab(f'quill-vane{side}', poly, (0.016, 0, 0), 'tint:plaster:#f6f2ea')


def build():
    h = F.House('scribbulus-writing-implements', W)
    h.sill_mat = STONE
    hx = W / 2
    G, floor = 3.9, 0.32
    h.shopfront(G, floor, [
        {'kind': 'flat', 'x': -1.85, 'w': 1.68, 'h': 2.0, 'sill': 0.72, 'cols': 5, 'rows': 5, 'glow': '#ffd8a0', 'frame': CREAM},
        {'kind': 'door', 'x': 0.0, 'w': 1.0, 'h': 2.2, 'transom': 0.45, 'glazed': False, 'fanlight': True, 'leaf': INDIGO, 'hood': True,
         'architrave': CREAM},
        {'kind': 'flat', 'x': 1.85, 'w': 1.68, 'h': 2.0, 'sill': 0.72, 'cols': 5, 'rows': 5, 'glow': '#ffc890', 'frame': CREAM},
    ], paint=INDIGO, trim=INDIGO, gold='brass', pilaster='fluted', fascia_ground=INDIGO, fascia_h=0.5)
    h.lantern(-0.82, 3.15, -0.0, arm=0.3)

    # first floor: Venetian window and two outer sashes
    yf1 = h.storey(3.05, 'brick', [
        Win(0.0, 0.55, 1.0, 2.0, arch='round', cols=2, rows=4, frame=CREAM, architrave=STONE, keystone=True),
        Win(-0.86, 0.55, 0.46, 1.5, cols=1, rows=3, frame=CREAM, sill=True, lintel=STONE),
        Win(0.86, 0.55, 0.46, 1.5, cols=1, rows=3, frame=CREAM, sill=True, lintel=STONE),
        Win(-2.2, 0.55, 0.78, 1.65, cols=2, rows=3, frame=CREAM, lintel=GAUGED, keystone=True, meeting=True),
        Win(2.2, 0.55, 0.78, 1.65, cols=2, rows=3, frame=CREAM, lintel=GAUGED, keystone=True, meeting=True, lit=F.DIM),
    ], wall_mat=BRICK, string='string', string_mat=STONE, quoins=STONE)
    quill(hx - 0.42, yf1, G + 1.05)
    # second floor: three sashes, gauged flat arches
    yf2 = h.storey(2.75, 'brick', [
        Win(-1.85, 0.6, 0.8, 1.5, cols=2, rows=3, frame=CREAM, lintel=GAUGED, keystone=True, meeting=True),
        Win(0.0, 0.6, 0.8, 1.5, cols=2, rows=3, frame=CREAM, lintel=GAUGED, keystone=True, meeting=True),
        Win(1.85, 0.6, 0.8, 1.5, cols=2, rows=3, frame=CREAM, lintel=GAUGED, keystone=True, meeting=True),
    ], wall_mat=BRICK, string='string', string_mat=STONE, quoins=STONE)
    K.sweep('corn', K.PROFILE['cornice'], [Vector((-hx, yf2, h.z - 0.22)), Vector((hx, yf2, h.z - 0.22))], STONE)
    z, yf = h.z, h.yf
    # roof behind a crow-stepped parapet gable
    rh = 3.5
    h.profile_roof('y', [(-hx, z), (0.0, z + rh), (hx, z)], 'slate-tile', a0=yf + 0.3, front_ov=0.0, ends=None, gutter=False)
    F.poly_slab('roof-back', [(-hx, h.D, z - 0.02), (hx, h.D, z - 0.02), (0, h.D, z + rh - 0.02)], (0, -0.3, 0), 'brick')
    n = 5
    sw = (hx - 0.4) / n
    sh = rh * sw / hx
    left = [(-hx, z)]
    zz = z + 0.55
    x = -hx
    steps = []
    for k in range(n):
        left.append((x, zz))
        steps.append((x, x + sw, zz))
        x += sw
        zz += sh
        left.append((x, zz - sh))
    left.append((x, zz + 0.25))
    steps.append((x, -x, zz + 0.25))
    right = [(-px, pz) for (px, pz) in reversed(left[1:])]
    outline = left + right + [(hx, z)]
    gops = [Opening(-0.85, 0.55, 0.7, 1.25, arch='segmental', rise=0.12), Opening(0.85, 0.55, 0.7, 1.25, arch='segmental', rise=0.12),
            Opening(0.0, 2.35, 0.6, 0.6, arch='round')]
    F.wall_poly('gable', outline, 0.3, BRICK, openings=gops, base=z, y=yf)
    for i, o in enumerate(gops):
        h.window(f'gw{i}', Win(o.x, o.z, o.w, o.h, arch=o.arch, rise=o.rise, cols=2 if i < 2 else 1, rows=3 if i < 2 else 1, frame=CREAM,
                               lintel=GAUGED if i < 2 else None, sill=i < 2, lit=F.DIM if i == 1 else F.WARM), z, yf)
    h.sign_board(1, 0.0, z + 2.02, 1.05, 0.26, yf, INDIGO, frame='brass')
    for i, (xa, xb, top) in enumerate(steps):
        for (a, b) in ((xa, xb), (-xb, -xa)) if i < n else ((xa, xb),):
            K.box(f'cope{i}{a:.2f}', (b - a + 0.08, 0.42, 0.1), ((a + b) / 2, yf + 0.13, top + 0.05), STONE, bevel=0.015)
    K.lathe('apex-ball', [(0.0, 0.0), (0.08, 0.0), (0.06, 0.06)] + [(0.13 * math.sin(math.pi * i / 6), 0.08 + 0.13 - 0.13 * math.cos(math.pi * i / 6)) for i in range(1, 6)]
            + [(0.0, 0.34)], (0, yf + 0.13, steps[-1][2] + 0.1), STONE, segs=10)
    for sx in (-1, 1):
        h.chimney(sx * (hx - 0.4), 5.9, z + 0.3, z + rh + 0.6, w=0.7, d=0.7, pots=2)
    h.hang(-hx + 0.3, G + 2.4, yf1, 'Quills', '#121a38')
    h.finish(lean=0.12, twist=0.05, rack=0.06, sag=0.03, bulge=0.03)
