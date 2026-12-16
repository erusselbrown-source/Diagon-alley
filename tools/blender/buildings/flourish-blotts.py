"""Flourish & Blotts — the grandest bookshop on the street (original design).

Ground floor: a deep bottle-green shopfront with two wide bowed display windows either side
of a recessed double door, between fluted pilasters; the fascia ends rest on consoles carved
as tumbling stacks of gilt-banded books.
Above: red brick with sandstone quoins, bands and dressings. Two canted oriels sit over the
bows on corbelled bases (more books in them); between them a tall round-headed window on a
little iron balconette. Second floor: three keyed windows under a moulded cornice.
Crown: a curvilinear (scrolled) stone-coped gable rising from balustraded parapets, with an
oculus and a stone open-book finial at its apex; slate roof and two tall chimneys behind.
"""
import math
import random

from mathutils import Vector

import dakit as K
import herokit_a as H
from dakit import Opening

W = 7.6
D = 8.5
hx = W / 2
FLOOR = 0.16
G = 4.3            # ground storey (shopfront) height
S1 = 3.3
S2 = 2.8
Z1 = G
Z2 = G + S1        # 7.6
Z3 = Z2 + S2       # 10.4 (main cornice / eaves)
DOOR_W = 1.1
BAY_X, BAY_W, BAY_SILL, BAY_H, BAY_P = 2.25, 2.4, 0.66, 2.3, 0.6
ORI_W, ORI_P = 2.2, 0.55

GREEN = 'paint-emerald'
FRAME = 'paint-charcoal'
GOLD = 'brass'
STONE = 'sandstone'
BRICK = 'tint:brick:#b8806c'
PITCH = 30.0


def gable_outline():
    """Front wall outline (x, z): full-width storeys, side parapets, scrolled gable."""
    out = [(-hx, Z1), (hx, Z1), (hx, Z3 + 0.75)]
    # right scroll: from the parapet shoulder up to the gable neck (ogee curve)
    sh, nk = 2.75, 1.7
    zs, zn = Z3 + 0.75, Z3 + 2.15
    right = []
    for i in range(13):
        t = i / 12
        x = sh - (sh - nk) * (0.5 - 0.5 * math.cos(math.pi * t))
        z = zs + (zn - zs) * (t + 0.18 * math.sin(2 * math.pi * t))
        right.append((x, z))
    out += [(sh, zs)] + right[1:]
    # neck, then a segmental crown
    zc = Z3 + 2.75
    out.append((nk, zc))
    for i in range(1, 10):
        a = math.pi * i / 10
        out.append((nk * math.cos(a), zc + 0.55 * math.sin(a)))
    out.append((-nk, zc))
    out += [(-x, z) for (x, z) in reversed(right[1:])]
    out += [(-sh, zs), (-hx, zs)]
    return out, zc


def build():
    with H.lite():
        _build()


def _build():
    rng = random.Random('flourish-blotts')
    objs = []

    # ================= Ground storey: green shopfront =================
    door_top = FLOOR + 2.3 + 0.4
    openings = [Opening(0, 0.0, DOOR_W + 0.04, door_top + 0.04)]
    for sx in (-1, 1):
        openings.append(Opening(sx * BAY_X, BAY_SILL + 0.02, BAY_W - 0.1, BAY_H + 0.04))
    objs.append(K.wall('fb-g-front', W, G, 0.32, GREEN, openings=openings))
    objs.append(K.sweep('fb-plinth', K.PROFILE['plinth'], [Vector((-hx, 0, 0)), Vector((hx, 0, 0))], 'granite'))
    # fluted end pilasters with stone plinths and gilt capitals
    PZ = G - 0.72
    for px in (-hx + 0.19, hx - 0.19):
        objs.append(K.box(f'fb-pb{px:.1f}', (0.38, 0.16, 0.56), (px, -0.08, 0.28), 'granite', bevel=0.02))
        objs.append(K.box(f'fb-pil{px:.1f}', (0.3, 0.1, PZ - 0.56), (px, -0.05, 0.56 + (PZ - 0.56) / 2), FRAME, bevel=0.015))
        for k in range(4):
            objs.append(K.box(f'fb-fl{px:.1f}{k}', (0.028, 0.02, PZ - 0.8), (px - 0.09 + k * 0.06, -0.105, 0.68 + (PZ - 0.8) / 2), GREEN, bevel=0.006))
        objs.append(K.box(f'fb-cap{px:.1f}', (0.4, 0.18, 0.1), (px, -0.09, PZ + 0.05), GOLD, bevel=0.02))
        objs.append(K.box(f'fb-cap2{px:.1f}', (0.34, 0.14, 0.08), (px, -0.07, PZ - 0.04), FRAME, bevel=0.015))
        # carved book-stack console carrying the fascia end
        objs += H.book_console(f'fb-cons{px:.1f}', (px, -0.1, G - 0.05), 0.32, 0.66, 'tint:paint-oxblood:#d8b0a8', accent=GOLD, thick=0.3)
    # fascia: deep panel in a gilt bolection frame, under a heavy cornice
    fz0, fz1 = G - 0.7, G - 0.16
    fzc = (fz0 + fz1) / 2
    objs.append(K.box('fb-fascia', (W - 0.92, 0.1, fz1 - fz0 + 0.06), (0, -0.05, fzc), GREEN, bevel=0.012))
    fw = W - 1.12
    frame = [Vector((-fw / 2, -0.1, fz0 + 0.02)), Vector((fw / 2, -0.1, fz0 + 0.02)), Vector((fw / 2, -0.1, fz1 - 0.02)),
             Vector((-fw / 2, -0.1, fz1 - 0.02)), Vector((-fw / 2, -0.1, fz0 + 0.02))]
    objs.append(K.sweep('fb-fascia-frame', [(0, 0), (0.025, 0), (0.035, 0.02), (0.035, 0.05), (0, 0.05)], frame, GOLD))
    objs.append(K.box('fb-lettering', (fw - 0.16, 0.004, fz1 - fz0 - 0.12), (0, -0.104, fzc), 'lettering:0'))
    K.empty('fascia.0', (0, -0.106, fzc), {'width': round(fw - 0.16, 3), 'height': round(fz1 - fz0 - 0.12, 3)})
    objs.append(K.sweep('fb-cornice', K.PROFILE['fascia_top'], [Vector((-hx - 0.04, -0.02, G - 0.16)), Vector((hx + 0.04, -0.02, G - 0.16))], FRAME))
    # gilt bead under the cornice and dentils
    objs.append(K.box('fb-bead', (W - 0.6, 0.04, 0.04), (0, -0.12, fz1 + 0.01), GOLD, bevel=0.012))
    for k in range(25):
        x = -hx + 0.4 + k * (W - 0.8) / 24
        objs.append(K.box(f'fb-dent{k}', (0.07, 0.06, 0.07), (x, -0.13, G - 0.12), FRAME))

    # ---- the two bowed display windows
    for i, sx in enumerate((-1, 1)):
        bay, info = K.bow_window(f'fb-bay{i}', sx * BAY_X, 0.0, BAY_W, BAY_H, BAY_P, FRAME, facets=5, cols_per=2, rows=4,
                                 roof_mat='lead', stall_mat=GREEN, sill_h=BAY_SILL)
        objs += bay
        # gilt bead round the head of each bow
        K.empty(f'display.{i}', (sx * BAY_X, 0.08, BAY_SILL), {'halfWidth': info['halfWidth'], 'depth': info['depth'], 'interiorDepth': 1.5,
                                                             'height': BAY_H, 'theme': 'books', 'glow': '#ffb468'})
    # door anchor: the game builds the openable double doors, reveals, surround and step
    K.empty('door.0', (0, 0, 0), {'width': DOOR_W, 'height': 2.3, 'floor': FLOOR, 'transom': 0.4, 'openable': True,
                                  'glazed': True, 'fanlight': True, 'glow': '#ffb468'})
    # bracket lanterns on the end pilasters
    for i, px in enumerate((-hx + 0.19, hx - 0.19)):
        objs += H.wall_bracket(f'fb-lb{i}', (px, -0.1, 3.2), 0.32, 'iron')
        lc = Vector((px, -0.42, 3.0))
        objs.append(K.lathe(f'fb-lant{i}', [(0.0, -0.2), (0.05, -0.2), (0.09, -0.12), (0.1, 0.1), (0.13, 0.13), (0.06, 0.22), (0.0, 0.26)], lc, GOLD, segs=8))
        objs.append(K.cylinder(f'fb-lglow{i}', 0.085, 0.2, lc + Vector((0, 0, -0.01)), 'glow:#ffc070:2.6', segs=8))
        K.empty(f'lamp.{i}', tuple(lc + Vector((0, -0.15, 0))), {'color': '#ffbe6a', 'intensity': 2.0, 'distance': 6})

    # ================= Upper storeys: brick with stone dressings =================
    outline, zc = gable_outline()
    win_c = Opening(0, Z1 + 0.6, 1.25, 2.4, arch='round')
    oriel_holes = [Opening(sx * BAY_X, Z1 + 0.35 + 0.47, ORI_W - 0.12, 1.92) for sx in (-1, 1)]
    w2 = [Opening(x, Z2 + 0.55, 1.0, 1.65) for x in (-BAY_X, 0.0, BAY_X)]
    gwin = [Opening(sx * 0.62, Z3 + 0.95, 0.62, 1.2, arch='round') for sx in (-1, 1)]
    up_open = [win_c] + oriel_holes + w2 + gwin
    objs.append(H.poly_wall('fb-up', outline, 0.34, BRICK, openings=up_open))
    # string courses and the main cornice
    objs.append(K.sweep('fb-band1', K.PROFILE['string'], [Vector((-hx, 0, Z2 - 0.05)), Vector((hx, 0, Z2 - 0.05))], STONE))
    objs.append(K.sweep('fb-cornice2', K.PROFILE['cornice'], [Vector((-hx - 0.02, 0, Z3 - 0.2)), Vector((hx + 0.02, 0, Z3 - 0.2))], STONE))
    # sill band under the second floor windows
    objs.append(K.sweep('fb-band2', [(0, 0), (0.05, 0), (0.05, 0.08), (0, 0.1)], [Vector((-hx, 0, Z2 + 0.47)), Vector((hx, 0, Z2 + 0.47))], STONE))
    # quoins
    z = Z1 + 0.05
    k = 0
    while z < Z3 - 0.4:
        h = 0.3
        wq = 0.42 if k % 2 == 0 else 0.28
        for sx in (-1, 1):
            objs.append(K.box(f'fb-q{sx}{k}', (wq, 0.05, h - 0.03), (sx * (hx - wq / 2), -0.02, z + h / 2), STONE, bevel=0.012))
        z += h
        k += 1

    # central round-headed window with moulded stone architrave, keystone and balconette
    objs += H.window('fb-wc', win_c, 0.0, FRAME, cols=3, rows=4, sill=False, architrave_mat=STONE, recess=0.14)
    objs.append(K.box('fb-wc-key', (0.2, 0.1, 0.34), (0, -0.04, win_c.z + win_c.h + 0.08), STONE, bevel=0.02))
    objs.append(K.box('fb-balc', (1.7, 0.5, 0.12), (0, -0.22, Z1 + 0.54), STONE, bevel=0.025))
    for sx in (-1, 1):
        objs.append(K.corbel(f'fb-balc-c{sx}', Vector((sx * 0.62, 0, Z1 + 0.48)), 0.42, 0.42, STONE, thick=0.14))
    objs += H.balustrade('fb-balr-f', (-0.8, -0.44), (0.8, -0.44), Z1 + 0.6, 0.62, 'iron', step=0.12, r=0.012)
    for sx in (-1, 1):
        objs += H.balustrade(f'fb-balr-s{sx}', (sx * 0.8, -0.44), (sx * 0.8, -0.02), Z1 + 0.6, 0.62, 'iron', step=0.14, r=0.012)

    # oriels over the bows, on corbelled bases, with book displays
    for i, sx in enumerate((-1, 1)):
        cx = sx * BAY_X
        ob = Z1 + 0.35
        bay, info = K.bow_window(f'fb-ori{i}', cx, ob, ORI_W, 1.9, ORI_P, FRAME, facets=3, cols_per=3, rows=3,
                                 roof_mat='lead', stall_mat=GREEN, sill_h=0.47)
        objs += bay
        objs += H.oriel_base(f'fb-orib{i}', cx, 0.0, ob, ORI_W, ORI_P + 0.02, STONE, steps=3)
        K.empty(f'display.{i + 2}', (cx, 0.08, ob + 0.47), {'halfWidth': info['halfWidth'], 'depth': info['depth'], 'interiorDepth': 1.2,
                                                             'height': 1.9, 'theme': 'books', 'glow': '#ffb468'})

    # second floor windows: flat heads, stone lintels with keystones, sills
    for i, o in enumerate(w2):
        objs += H.window(f'fb-w2{i}', o, 0.0, FRAME, cols=2, rows=3, sill_mat=STONE, lintel_mat=STONE, keystone=True, recess=0.13)
    # gable: twin arched lights, oculus, coping, volutes, finials
    for i, o in enumerate(gwin):
        objs += H.window(f'fb-gw{i}', o, 0.0, FRAME, cols=1, rows=2, sill_mat=STONE, architrave_mat=STONE, recess=0.12)
    objs.append(H.ring_xz('fb-oculus', 0, Z3 + 2.6, 0.3, 0.42, -0.08, 0.08, STONE, n=24))
    objs.append(H.ring_xz('fb-oculus-in', 0, Z3 + 2.6, 0.27, 0.31, -0.06, 0.06, FRAME, n=24))
    objs.append(K.cylinder('fb-oculus-glass', 0.3, 0.01, (0, -0.01, Z3 + 2.6), 'interior:#ffb468', segs=24, rot=(math.pi / 2, 0, 0)))
    for k in range(4):
        a = k * math.pi / 4
        b = K.box(f'fb-ocbar{k}', (0.6, 0.02, 0.025), (0, -0.03, Z3 + 2.6), FRAME)
        b.rotation_euler = (0, a, 0)
        objs.append(b)
    # a stone tablet between the gable lights carrying a second line of lettering
    tz = Z3 + 0.55
    objs.append(K.box('fb-tablet', (2.3, 0.08, 0.4), (0, -0.04, tz), STONE, bevel=0.02))
    objs.append(K.sweep('fb-tablet-frame', [(0, 0), (0.02, 0), (0.03, 0.02), (0.03, 0.04), (0, 0.04)],
                        [Vector((-1.15, -0.08, tz - 0.2)), Vector((1.15, -0.08, tz - 0.2)), Vector((1.15, -0.08, tz + 0.2)),
                         Vector((-1.15, -0.08, tz + 0.2)), Vector((-1.15, -0.08, tz - 0.2))], STONE))
    K.empty('fascia.1', (0, -0.085, tz), {'width': 2.1, 'height': 0.3})
    # coping along the gable/parapet top (path from left wall end to right wall end over the top)
    top = [p for p in outline[2:]]
    path = [Vector((hx + 0.02, 0, outline[2][1]))] + [Vector((x, 0, z)) for (x, z) in top] + [Vector((-hx - 0.02, 0, outline[-1][1]))]
    path = list(reversed(path))
    objs.append(K.sweep('fb-coping', [(0.04, 0.08), (-0.05, 0.08), (-0.12, 0.03), (-0.12, -0.4), (0.04, -0.4)], path, STONE,
                        twist_up=Vector((0, -1, 0))))
    # volute eyes at the scroll feet and ball finials on the parapet ends / shoulders
    for sx in (-1, 1):
        v = K.lathe(f'fb-vol{sx}', [(0.0, 0), (0.24, 0), (0.24, 0.1), (0.16, 0.14), (0.0, 0.16)], (sx * 2.45, 0.02, Z3 + 1.1), STONE, segs=16)
        v.rotation_euler = (math.pi / 2, 0, 0)
        objs.append(v)
        for (x, zz) in ((sx * (hx - 0.2), Z3 + 0.84), (sx * 1.7, zc + 0.02)):
            objs.append(K.lathe(f'fb-ball{sx}{x:.1f}', [(0.14, 0), (0.14, 0.08), (0.06, 0.12), (0.05, 0.16), (0.12, 0.24), (0.14, 0.34), (0.1, 0.43), (0.0, 0.46)],
                                (x, -0.12, zz), STONE, segs=10))
    # parapet balustrade panels (blind) between the corners and the gable shoulders
    for sx in (-1, 1):
        for k in range(4):
            x = sx * (2.95 + k * 0.2)
            objs.append(K.lathe(f'fb-bal{sx}{k}', [(0.05, 0), (0.07, 0.05), (0.035, 0.15), (0.065, 0.32), (0.04, 0.45), (0.06, 0.5), (0.0, 0.5)],
                                (x, -0.06, Z3 + 0.12), STONE, segs=8))
    # open-book finial at the apex: two tilted stone leaves on a plinth
    ap = Vector((0, -0.05, zc + 0.55))
    objs.append(K.box('fb-book-plinth', (0.6, 0.36, 0.16), ap + Vector((0, 0, 0.08)), STONE, bevel=0.02))
    for sx in (-1, 1):
        leaf = K.box(f'fb-book-leaf{sx}', (0.42, 0.3, 0.06), ap + Vector((sx * 0.2, 0, 0.3)), STONE, bevel=0.015)
        leaf.rotation_euler = (0, sx * -0.42, 0)
        objs.append(leaf)
        pages = K.box(f'fb-book-pages{sx}', (0.38, 0.26, 0.05), ap + Vector((sx * 0.19, 0, 0.34)), 'tint:sandstone:#f4ead6', bevel=0.01)
        pages.rotation_euler = (0, sx * -0.42, 0)
        objs.append(pages)
    objs.append(K.cylinder('fb-book-spine', 0.05, 0.3, ap + Vector((0, 0, 0.22)), STONE, segs=8, rot=(math.pi / 2, 0, 0)))

    # ================= Party walls, back, roof, chimneys =================
    t = math.tan(math.radians(PITCH))
    ridge = Z3 + hx * t
    for sx in (-1, 1):
        objs.append(H.side_wall(f'fb-party{sx}', sx * hx, -sx * 0.3, [(0.0, 0.0), (D, 0.0), (D, Z3 + 0.05), (0.0, Z3 + 0.05)], 'brick'))
    back = [(-hx, 0), (hx, 0), (hx, Z3), (0, ridge), (-hx, Z3)]
    objs.append(H.poly_wall('fb-back', back, 0.3, 'brick', y=D - 0.3))
    # interior gable inside the front wall top (closes the roof void behind the parapet)
    objs.append(H.poly_wall('fb-roofgable', [(-hx, Z3 - 0.2), (hx, Z3 - 0.2), (hx, Z3), (0, ridge), (-hx, Z3)], 0.2, 'brick', y=0.34))
    y0, y1 = 0.34, D + 0.08
    for sx in (-1, 1):
        ea, eb = Vector((sx * (hx + 0.05), y0, Z3 - 0.03)), Vector((sx * (hx + 0.05), y1, Z3 - 0.03))
        ra, rb = Vector((0, y0, ridge)), Vector((0, y1, ridge))
        objs.append(H.slab(f'fb-deck{sx}', [ea, eb, rb, ra] if sx > 0 else [ea, ra, rb, eb], 0.06, 'oak',
                           normal=Vector((0, 0, -1))))
        objs += H.tile_courses(f'fb-tiles{sx}', ea, eb, ra, rb, 'slate-tile', course=0.24, rng=rng)
    objs.append(K.cylinder('fb-ridge', 0.08, y1 - y0, (0, (y0 + y1) / 2, ridge + 0.05), 'lead', segs=10, rot=(math.pi / 2, 0, 0)))
    for sx, yy, pots in ((-1, 3.4, 3), (1, 6.2, 2)):
        x = sx * (hx - 0.5)
        zr = Z3 + (hx - abs(x)) * t - 0.3
        objs += K.chimney(f'fb-ch{sx}', x, yy, zr, 0.9, 0.62, 2.6 if sx < 0 else 2.2, pots=pots, rng=rng)

    # hanging sign bracket (brass open book, built in the game) on the left end pilaster
    K.empty('bracket.0', (-hx + 0.19, -0.1, G + 1.2), {})

    # gentle settlement: the upper storeys lean a touch forward and to the right
    K.deform([o for o in K.bpy.context.scene.objects], K.lean_fn(G, Z3 + 4, 0.06, -0.12, bulge=0.025, width=W))
