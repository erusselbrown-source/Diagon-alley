"""Potage's Cauldron Shop — a sooty brick ironmonger's with a cascade of cauldrons (original design).

Oxblood shopfront with two wide flat windows either side of a central door, rusticated
pilasters and heavy consoles. Above it a wrought-iron rack climbs the soot-darkened brick
facade between the windows and carries a cascade of iron, copper and brass cauldrons of
every size, hanging on chains and S-hooks in three tiers. A slate mansard with two
segmental lead dormers, and a fat foundry chimney stack with a cluster of pots.
"""
import math

from mathutils import Vector

import dakit as K
from fillerkit_r import House, V

W = 6.75
OX = 'paint-oxblood'
CH = 'paint-charcoal'
BRICK = 'tint:brick:#8a7670'
STONE = 'tint:sandstone:#cfc4ae'
FRAME = 'tint:oak:#e8e0d0'


def cauldron(name, x, y, z, r, mat, legs=True):
    """A pot-bellied cauldron hanging with its rim at height z (centre x, y)."""
    s = r / 0.3
    prof = [(0.0, 0.0), (0.1, 0.01), (0.2, 0.05), (0.27, 0.13), (0.3, 0.23), (0.28, 0.33), (0.25, 0.37), (0.29, 0.39), (0.3, 0.42),
            (0.26, 0.42), (0.24, 0.38)]
    objs = [K.lathe(f'{name}-pot', [(a * s, b * s) for a, b in prof], (x, y, z - 0.42 * s), mat, segs=14)]
    # rolled rim (reads as a cauldron, not a bauble, from below)
    objs.append(K.tube(f'{name}-rim', [Vector((x + 0.31 * s * math.cos(2 * math.pi * i / 14), y + 0.31 * s * math.sin(2 * math.pi * i / 14), z))
                                       for i in range(15)], 0.03 * s, 'iron', segs=5))
    # black "contents" disc just under the rim
    objs.append(K.cylinder(f'{name}-in', 0.235 * s, 0.01, (x, y, z - 0.06 * s), 'tint:iron:#1c1a18', segs=12))
    if legs:
        for k in range(3):
            a = 2 * math.pi * k / 3 + 0.4
            objs.append(K.cylinder(f'{name}-leg{k}', 0.025 * s, 0.1 * s, (x + 0.17 * s * math.cos(a), y + 0.17 * s * math.sin(a), z - 0.42 * s - 0.01),
                                   mat, segs=5, r2=0.015 * s))
    # bail handle
    pts = [Vector((x + 0.3 * s * math.cos(math.pi * i / 8), y, z + 0.3 * s * math.sin(math.pi * i / 8) * 0.9)) for i in range(9)]
    objs.append(K.tube(f'{name}-bail', pts, 0.012 * s + 0.004, 'iron', segs=5))
    return objs


def build():
    h = House('potages-cauldron-shop', W, interior='interior:#ffb060')
    G = 4.0
    h.shopfront(h=G, floor=0.32, paint=OX, trim=OX, pilaster='rustic', fascia_h=0.56, fascia_mat=CH, pil_w=0.3,
                items=[dict(kind='window', x=-1.95, w=2.1, cols=4, rows=3, theme='cauldrons'),
                       dict(kind='door', x=0.0, w=1.05, transom=0.42, fanlight=True, glazed=False),
                       dict(kind='window', x=1.95, w=2.1, cols=4, rows=3, theme='cauldrons')],
                glow='#ffa850', door_leaf='paint-charcoal')
    # 1st floor: brick, two tall sashes with stone lintels and keystones either side of the rack
    win = dict(w=1.05, h=1.75, z=0.7, kind='sash', cols=2, rows=4, lintel=STONE, keystone=True)
    h.storey(3.1, wall='brick', mat=BRICK, string=STONE, quoins=STONE, frame=FRAME, sill_mat=STONE,
             windows=[dict(x=-2.2, **win), dict(x=2.2, **win)])
    z1 = h.z
    # 2nd floor: three smaller sashes with shutters on the outer pair
    win2 = dict(w=0.9, h=1.4, z=0.65, kind='sash', cols=2, rows=3, lintel=STONE)
    h.storey(2.7, wall='brick', mat=BRICK, string=STONE, quoins=STONE, frame=FRAME, sill_mat=STONE,
             windows=[dict(x=-2.2, shutters=CH, **win2), dict(x=2.2, shutters=CH, **win2)])
    # brick parapet cornice then a slate mansard with dormers
    K.sweep('pc-corn', K.PROFILE['cornice'], [V(-W / 2, 0, h.z - 0.22), V(W / 2, 0, h.z - 0.22)], STONE)
    zr = h.z
    h.eaves_roof(prof=[(0.0, 0.0), (0.7, 2.3), (3.2, 3.2), (5.5, 2.3), (7.5, 0.0)], mat='slate-tile', end_mat='brick', fascia=CH,
                 overhang=0.08, course=0.22)
    for cx in (-1.75, 1.75):
        h.dormer(cx, 1.15, 1.35, z_base=zr + 0.35, wall_mat=CH, frame=FRAME, kind='segment', cols=2, rows=2, arch='segmental')
    # foundry chimney: a fat stack on the left party wall, a slimmer one on the right
    h.chimney(-2.6, 3.0, h=2.6, w=1.1, d=0.65, pots=4, base=zr + 1.6, mat='tint:brick:#6e5c58')
    h.chimney(2.75, 4.6, h=1.8, w=0.6, d=0.55, pots=2, base=zr + 2.0, mat='tint:brick:#6e5c58')

    # ---- the cauldron cascade: an iron rack with three rails over the door, cauldrons on chains
    rail_y = -0.55
    posts = (-1.35, 1.35)
    for px in posts:
        K.box(f'pc-post{px}', (0.06, 0.06, z1 + 1.9 - (G + 0.15)), (px, rail_y, (G + 0.15 + z1 + 1.9) / 2), 'iron', bevel=0.01)
        for zz in (G + 0.5, z1 - 0.4, z1 + 1.4):
            K.tube(f'pc-stay{px}-{zz:.1f}', K.bezier_path((px, -0.02, zz + 0.25), (px, -0.2, zz + 0.25), (px, rail_y + 0.1, zz + 0.1), (px, rail_y, zz)),
                   0.018, 'iron', segs=5)
        K.lathe(f'pc-knob{px}', [(0.0, 0), (0.05, 0.02), (0.06, 0.07), (0.03, 0.12), (0.0, 0.16)], (px, rail_y, z1 + 1.9), 'brass', segs=8)
    tiers = [  # rail height, [(x, radius, material)]
        (G + 1.45, [(-1.08, 0.22, 'iron'), (-0.55, 0.3, 'copper'), (0.08, 0.38, 'iron'), (0.68, 0.26, 'iron'), (1.12, 0.2, 'iron')]),
        (z1 + 0.6, [(-0.98, 0.3, 'iron'), (-0.3, 0.34, 'iron'), (0.38, 0.4, 'iron'), (1.02, 0.26, 'copper')]),
        (z1 + 1.8, [(-0.75, 0.28, 'copper'), (0.0, 0.34, 'iron'), (0.75, 0.3, 'iron')]),
    ]
    for ti, (rz, pots) in enumerate(tiers):
        K.cylinder(f'pc-rail{ti}', 0.03, 2.8, (0, rail_y, rz), 'iron', segs=8, rot=(0, math.pi / 2, 0))
        for k, (x, r, m) in enumerate(pots):
            drop = 0.12 + (k % 2) * 0.18 + r * 0.3
            rim = rz - drop - r * 0.3
            cauldron(f'pc-c{ti}-{k}', x, rail_y, rim, r, m)
            # chain (alternating links read as a twisted line)
            n = max(2, int((rz - (rim + 0.27 * r / 0.3)) / 0.06))
            for i in range(n):
                zc = rz - 0.03 - i * 0.06
                K.box(f'pc-ln{ti}-{k}-{i}', (0.012, 0.03 if i % 2 else 0.012, 0.055), (x, rail_y, zc - 0.03), 'iron')
    # a giant cauldron perched on the shopfront cornice as a trade sign
    cauldron('pc-giant', 0.0, -0.45, G + 0.75, 0.42, 'iron', legs=True)
    K.box('pc-plinth', (1.2, 0.5, 0.1), (0.0, -0.3, G + 0.05), CH, bevel=0.02)
    h.hang(W / 2 - 0.38, G + 1.25, 'Cauldrons', arm=1.05, width=0.7, height=0.46, ground='#3a0d10', y=0.0)
    h.lantern(-W / 2 + 0.25, 2.8, y=0.0, arm=0.36)
    h.finish(lean_dx=-0.06, lean_dy=-0.12, bulge=0.05)
