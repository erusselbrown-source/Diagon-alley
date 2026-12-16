"""Hemlock & Hem Tailoring — a tall, narrow, genteel robe-maker's (original design).

Plum shopfront with gilded column pilasters and a tall segment-headed display window;
lilac-grey stucco above with rusticated quoins, a French window opening onto a curly iron
balcony, pedimented and hooded sashes, and a Flemish shaped gable (scrolled shoulders,
sandstone coping, urns) that stands proud of the roof behind it. A giant pair of brass
tailor's shears hangs from an iron bracket as the shop's sign.
"""
import math

from mathutils import Vector

import dakit as K
import fillerkit as F
from fillerkit import Win, Opening

W = 4.7
PLUM = 'paint-plum'
VIOLET = 'paint-violet'
STUCCO = 'tint:plaster:#ddd0dc'
STONE = 'tint:sandstone:#e8dccb'
GOLD = 'brass'


def balcony(x, y, z, w, proj):
    K.box('bal-slab', (w, proj, 0.09), (x, y - proj / 2, z), STONE, bevel=0.02)
    K.sweep('bal-edge', K.PROFILE['string'], [Vector((x - w / 2, y - proj, z - 0.1)), Vector((x + w / 2, y - proj, z - 0.1))], STONE)
    for sx in (-1, 1):
        K.corbel(f'bal-c{sx}', Vector((x + sx * (w / 2 - 0.2), y, z - 0.04)), proj - 0.08, 0.45, STONE, thick=0.14)
    # railing: posts, balusters, rails, scrolls
    rz = z + 0.05
    top = rz + 0.95
    path = [Vector((x - w / 2 + 0.04, y - 0.02, top)), Vector((x - w / 2 + 0.04, y - proj + 0.04, top)), Vector((x + w / 2 - 0.04, y - proj + 0.04, top)),
            Vector((x + w / 2 - 0.04, y - 0.02, top))]
    K.tube('bal-rail', path, 0.022, 'iron', segs=6)
    K.tube('bal-rail2', [p - Vector((0, 0, 0.82)) for p in path], 0.014, 'iron', segs=6)
    n = int(w / 0.12)
    for k in range(n + 1):
        px = x - w / 2 + 0.04 + (w - 0.08) * k / n
        K.box(f'bal-b{k}', (0.018, 0.018, 0.82), (px, y - proj + 0.04, rz + 0.54), 'iron')
    for side in (-1, 1):
        for k in range(1, 4):
            K.box(f'bal-s{side}{k}', (0.018, 0.018, 0.82), (x + side * (w / 2 - 0.04), y - 0.02 - (proj - 0.06) * k / 4, rz + 0.54), 'iron')
    for k in range(3):
        cx = x - w / 2 + (k + 0.5) * w / 3
        pts = []
        for i in range(25):
            t = i / 24
            a = t * math.pi * 3.2
            r = 0.16 * (1 - t * 0.7)
            pts.append(Vector((cx + r * math.cos(a), y - proj + 0.035, rz + 0.5 + r * math.sin(a))))
        K.tube(f'bal-scroll{k}', pts, 0.012, 'iron', segs=5)


def shears(x, y, z):
    """Giant tailor's shears hanging open from a scrolled iron bracket (the shop sign)."""
    arm = 1.05
    K.tube('sh-arm', [Vector((x, y, z)), Vector((x, y - arm, z))], 0.025, 'iron', segs=8)
    K.tube('sh-strut', K.bezier_path((x, y, z - 0.55), (x, y - 0.3, z - 0.5), (x, y - 0.6, z - 0.2), (x, y - 0.75, z)), 0.016, 'iron', segs=6)
    K.box('sh-plate', (0.12, 0.04, 0.7), (x, y + 0.02, z - 0.25), 'iron', bevel=0.012)
    K.lathe('sh-knob', [(0.0, 0), (0.04, 0.02), (0.04, 0.05), (0.0, 0.08)], (x, y - arm - 0.02, z - 0.04), 'iron', segs=8)
    hx, hy, hz = x, y - arm * 0.7, z - 0.02
    K.tube('sh-chain', [Vector((hx, hy, z)), Vector((hx, hy, hz - 0.06))], 0.01, 'iron', segs=4)
    piv = Vector((hx, hy, hz - 0.68))
    for k, ang in enumerate((-0.28, 0.28)):
        d = Vector((math.sin(ang), 0, -math.cos(ang)))
        perp = Vector((math.cos(ang), 0, math.sin(ang)))
        # blade: long tapered slab below the pivot
        tip = piv + d * 1.35
        pts = [piv - perp * 0.08, piv + perp * 0.09, tip + perp * 0.01, tip - perp * 0.015]
        F.poly_slab(f'sh-blade{k}', [(p.x, hy - 0.015 - 0.02 * k, p.z) for p in pts], (0, 0.018, 0), 'tint:iron:#b8bcc4')
        # handle ring above the pivot, on the opposite side
        hc = piv - d * 0.42 - perp * 0.03
        ring = [Vector((hc.x + 0.17 * math.cos(2 * math.pi * i / 16), hy - 0.01 - 0.02 * k, hc.z + 0.22 * math.sin(2 * math.pi * i / 16))) for i in range(17)]
        K.tube(f'sh-ring{k}', ring, 0.035, GOLD, segs=6)
        K.tube(f'sh-shank{k}', [piv, hc + (piv - hc).normalized() * 0.16], 0.03, GOLD, segs=6)
    K.cylinder('sh-pivot', 0.045, 0.08, (piv.x, hy - 0.01, piv.z), GOLD, segs=10, rot=(math.pi / 2, 0, 0))
    # hang it from the arm at the ring
    K.tube('sh-hook', [Vector((hx, hy, hz - 0.06)), Vector((hx, hy, piv.z + 0.62))], 0.01, 'iron', segs=4)
    # turn the shears edge-on to the facade, like a hanging sign, so they read along the street
    from mathutils import Matrix
    import bpy
    bpy.context.view_layer.update()
    R = Matrix.Translation((hx, hy, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'Z') @ Matrix.Translation((-hx, -hy, 0))
    for o in list(bpy.context.scene.objects):
        if o.name.startswith(('sh-blade', 'sh-ring', 'sh-shank', 'sh-pivot')):
            o.matrix_world = R @ o.matrix_world


def build():
    h = F.House('hemlock-and-hem-tailoring', W)
    h.side_mat = 'brick'
    h.sill_mat = STONE
    G, floor = 4.05, 0.16
    hx = W / 2
    h.shopfront(G, floor, [
        {'kind': 'flat', 'x': -0.72, 'w': 2.1, 'h': 2.35, 'sill': 0.55, 'cols': 3, 'rows': 4, 'arch': 'segmental', 'rise': 0.28, 'glow': '#ffc890'},
        {'kind': 'door', 'x': 1.42, 'w': 0.95, 'h': 2.25, 'transom': 0.42, 'glazed': True, 'fanlight': True, 'leaf': PLUM},
    ], paint=PLUM, trim=PLUM, gold=GOLD, pilaster='column', piers=(0.62,), fascia_ground=PLUM, fascia_h=0.5)
    h.lantern(0.62, 2.95, -0.2, glow='#ffd48a', arm=0.3)

    # first floor: French window onto an iron balcony
    yf1 = h.storey(3.25, 'render', [
        Win(-0.15, 0.12, 1.25, 2.4, kind='door', cols=2, rows=4, architrave=STONE, hood='pediment', frame='paint-cream', arch='flat'),
    ], wall_mat=STUCCO, frame='paint-cream', string='string', string_mat=STONE, quoins=STONE)
    balcony(-0.15, yf1, G + 0.06, 2.1, 0.62)
    # second floor: two tall hooded sashes
    yf2 = h.storey(2.95, 'render', [
        Win(-1.1, 0.7, 0.82, 1.75, cols=2, rows=3, architrave=STONE, hood='flat', meeting=True, frame='paint-cream'),
        Win(1.0, 0.7, 0.82, 1.75, cols=2, rows=3, architrave=STONE, hood='flat', meeting=True, frame='paint-cream', lit=F.DIM),
    ], wall_mat=STUCCO, frame='paint-cream', string='string', string_mat=STONE, quoins=STONE)
    h.sign_board(1, -0.05, G + 3.25 + 1.55, 0.95, 0.3, yf2, PLUM, frame=GOLD)
    # third floor: two shorter sashes with keystones
    h.storey(2.55, 'render', [
        Win(-1.1, 0.6, 0.78, 1.35, cols=2, rows=3, lintel=STONE, keystone=True, meeting=True, frame='paint-cream'),
        Win(1.0, 0.6, 0.78, 1.35, cols=2, rows=3, lintel=STONE, keystone=True, meeting=True, frame='paint-cream'),
    ], wall_mat=STUCCO, frame='paint-cream', string='cornice', string_mat=STONE, quoins=STONE)
    z, yf = h.z, h.yf
    # roof behind the shaped gable
    h.profile_roof('y', [(-hx, z), (0.0, z + 2.75), (hx, z)], 'slate-tile', a0=yf + 0.3, front_ov=0.0, ends=None, gutter=False)
    F.poly_slab('roof-back', [(-hx, h.D, z - 0.02), (hx, h.D, z - 0.02), (0, h.D, z + 2.73)], (0, -0.3, 0), 'brick')
    # Flemish shaped gable: scrolled shoulders, pediment top
    out = [(-hx, z), (hx, z)]
    right = [(hx, z + 0.45)]
    for i in range(1, 9):  # concave sweep inward
        t = i / 8
        right.append((hx - 0.95 * (1 - math.cos(t * math.pi / 2)), z + 0.45 + 0.95 * math.sin(t * math.pi / 2)))
    for i in range(1, 9):  # convex scroll up to the neck
        t = i / 8
        right.append((1.4 - 0.62 * math.sin(t * math.pi / 2), z + 1.4 + 1.25 * (1 - math.cos(t * math.pi / 2))))
    right.append((0.78, z + 3.05))
    right.append((0.95, z + 3.05))
    right += [(0.0, z + 3.65)]
    left = [(-px, pz) for (px, pz) in reversed(right[:-1])]
    outline = out + right + left
    gops = [Opening(0.0, 1.05, 0.85, 1.25, arch='round'), Opening(0.0, 2.55, 0.34, 0.34, arch='round')]
    F.wall_poly('gable', outline, 0.3, STUCCO, openings=gops, base=z, y=yf)
    h.window('gw0', Win(0.0, 1.05, 0.85, 1.25, arch='round', cols=2, rows=2, architrave=STONE, frame='paint-cream'), z, yf)
    h.window('gw1', Win(0.0, 2.55, 0.34, 0.34, arch='round', cols=1, rows=1, sill=False, frame='paint-cream'), z, yf)
    # coping along the shaped edge
    cop = [Vector((p[0], yf - 0.04, p[1])) for p in outline[1:]] + [Vector((outline[0][0], yf - 0.04, outline[0][1]))]
    F.sweep_split('coping', [(0.0, -0.02), (0.06, -0.02), (0.06, 0.05), (-0.34, 0.05), (-0.34, -0.02)], cop[:-1], STONE, max_turn=40, twist_up=Vector((0, -1, 0)))
    # urns on the shoulders and apex
    for (px, pz) in ((-hx + 0.2, z + 0.47), (hx - 0.2, z + 0.47), (0.0, z + 3.66)):
        K.lathe(f'urn{px:.1f}', [(0.1, 0), (0.1, 0.06), (0.05, 0.1), (0.13, 0.22), (0.14, 0.32), (0.06, 0.42), (0.08, 0.46), (0.0, 0.58)],
                (px, yf + 0.12, pz), STONE, segs=10)
    # chimneys on both party walls
    h.chimney(-hx + 0.35, 4.2, z + 0.4, z + 4.4, w=0.6, d=0.9, pots=2)
    h.chimney(hx - 0.35, 5.6, z + 0.4, z + 4.0, w=0.6, d=0.8, pots=1)
    shears(hx - 0.42, yf1, G + 2.55)
    h.hang(-hx + 0.3, G + 2.3, yf1, 'Robes', '#3a1226')
    h.finish(lean=0.14, twist=0.05, rack=0.06, sag=0.03, bulge=0.03)
