"""Ollivanders — a narrow, tall, slightly sinister wandmaker's house (original design).

Ground floor: deep indigo shopfront, one bowed display window on the left and a recessed
door on the right under a gilded fascia between fluted pilasters and scroll consoles.
Above: a jettied, sagging first floor of dark timber framing over ochre plaster with a
wide leaded casement; a second floor that leans further forward with a small round-headed
window; a steep, fretted street gable and a tall crooked chimney.
"""
import math
import random

from mathutils import Vector

import dakit as K
from dakit import Opening

W = 4.4          # frontage (game contract)
D = 8.0          # depth
FLOOR = 0.32     # shop floor above the pavement (door threshold)
G = 3.85         # ground storey height
S1 = 3.05
S2 = 2.7
DOOR_X, DOOR_W = 1.21, 0.92
BAY_X, BAY_W = -0.62, 2.35

NAVY = 'paint-indigo'
TRIM = 'tint:oak:#3a3e52'
PLASTER = 'tint:plaster:#c9a46a'
TIMBER = 'tint:oak:#3b2618'
GOLD = 'brass'


def build():
    rng = random.Random('ollivanders')
    objs = []
    hx = W / 2

    # ---- Ground storey: painted timber shopfront wall with a door opening and a bay opening
    door_h = 2.2 + 0.42 + FLOOR + 0.04
    bay_sill = 0.55
    openings = [
        Opening(DOOR_X, 0.0, DOOR_W + 0.04, door_h),
        Opening(BAY_X, bay_sill + 0.02, BAY_W - 0.1, 2.25),
    ]
    objs.append(K.wall('ol-g-front', W, G, 0.3, NAVY, openings=openings))
    # plinth course and stallboard skirting
    objs.append(K.sweep('ol-plinth', K.PROFILE['plinth'], [Vector((-hx, 0, 0)), Vector((hx, 0, 0))], 'sandstone'))
    # fluted pilasters with plinth blocks and capitals, flanking consoles
    for px in (-hx + 0.16, hx - 0.16, DOOR_X - DOOR_W / 2 - 0.16):
        objs.append(K.box(f'ol-pil-base{px:.2f}', (0.3, 0.12, 0.5), (px, -0.06, 0.25), TRIM, bevel=0.02))
        objs.append(K.box(f'ol-pil{px:.2f}', (0.24, 0.08, G - 1.25), (px, -0.04, 0.5 + (G - 1.25) / 2), TRIM, bevel=0.015))
        for k in range(3):  # flutes
            objs.append(K.box(f'ol-flute{px:.2f}-{k}', (0.03, 0.02, G - 1.45), (px - 0.07 + k * 0.07, -0.085, 0.6 + (G - 1.45) / 2), 'tint:oak:#2a2d3e', bevel=0.008))
        objs.append(K.box(f'ol-cap{px:.2f}', (0.32, 0.14, 0.12), (px, -0.07, G - 0.69), TRIM, bevel=0.02))
    for px in (-hx + 0.16, hx - 0.16):
        objs.append(K.corbel(f'ol-console{px:.2f}', Vector((px, 0.0, G - 0.05)), 0.24, 0.62, TRIM, thick=0.2))
    # fascia: lettering panel recessed in a moulded frame, then a projecting cornice
    fz = G - 0.36
    objs.append(K.box('ol-fascia-back', (W - 0.62, 0.06, 0.52), (0, -0.03, fz), TRIM, bevel=0.01))
    frame = [Vector((-hx + 0.34, -0.06, fz - 0.24)), Vector((hx - 0.34, -0.06, fz - 0.24)), Vector((hx - 0.34, -0.06, fz + 0.24)),
             Vector((-hx + 0.34, -0.06, fz + 0.24)), Vector((-hx + 0.34, -0.06, fz - 0.24))]
    objs.append(K.sweep('ol-fascia-frame', [(0, 0), (0.025, 0), (0.035, 0.02), (0.035, 0.045), (0, 0.045)], frame, GOLD))
    lp = K.box('ol-lettering', (W - 0.8, 0.004, 0.4), (0, -0.065, fz), 'lettering:0')
    objs.append(lp)
    K.empty('fascia.0', (0, -0.07, fz), {'width': W - 0.8, 'height': 0.4})
    objs.append(K.sweep('ol-cornice', K.PROFILE['fascia_top'], [Vector((-hx - 0.04, 0, G - 0.06)), Vector((hx + 0.04, 0, G - 0.06))], TRIM))

    # ---- Display bay (bowed) and its anchor for the game's diorama
    bay, info = K.bow_window('ol-bay', BAY_X, 0.0, BAY_W, 2.2, 0.55, TRIM, facets=5, cols_per=2, rows=4,
                             roof_mat='lead', stall_mat=NAVY, sill_h=bay_sill)
    objs += bay
    K.empty('display.0', (BAY_X, 0.08, bay_sill), {'halfWidth': info['halfWidth'], 'depth': info['depth'], 'interiorDepth': 1.5,
                                                    'height': 2.2, 'theme': 'wands', 'glow': '#ffb060'})
    # door anchor (the game builds the openable door, reveals and threshold here)
    K.empty('door.0', (DOOR_X, 0.0, 0.0), {'width': DOOR_W, 'height': 2.2, 'floor': FLOOR, 'transom': 0.42, 'openable': True,
                                            'glazed': False, 'fanlight': True})
    # bell bracket over the door
    objs.append(K.tube('ol-bell-arm', K.bezier_path((DOOR_X + 0.3, -0.02, 2.95 + FLOOR), (DOOR_X + 0.3, -0.25, 3.05 + FLOOR),
                                                     (DOOR_X + 0.1, -0.3, 3.0 + FLOOR), (DOOR_X, -0.3, 2.9 + FLOOR)), 0.012, 'iron'))

    # ---- First floor: jettied 0.35 m, timber framed, with a wide leaded casement and window box
    z1 = G
    j1 = 0.35
    objs += K.jetty('ol-j1', -hx, hx, z1, j1, TIMBER)
    s1 = []
    win1 = Opening(0.15, 0.75, 2.2, 1.45)
    s1.append(K.wall('ol-s1', W + 0.04, S1, 0.3, PLASTER, openings=[win1], base=z1))
    s1 += K.timber_frame('ol-s1t', -hx - 0.02, hx + 0.02, z1, z1 + S1, -0.05, TIMBER, openings=[win1], rng=rng, post_step=0.55)
    s1 += K.window_joinery('ol-w1', win1, TIMBER, base=z1, cols=6, rows=3, sill_mat=TIMBER, recess=0.1)
    # window box with trailing ivy clumps
    s1.append(K.box('ol-wbox', (2.3, 0.22, 0.2), (0.15, -0.16, z1 + 0.62), 'tint:oak:#4a2e1c', bevel=0.015))
    for k in range(9):
        s1.append(K.box(f'ol-ivy{k}', (0.22, 0.14, rng.uniform(0.12, 0.35)), (-0.9 + k * 0.26, -0.2, z1 + 0.62 - 0.1), 'tint:plaster:#4a7a3a', bevel=0.05))
    for o in s1:
        o.location.y -= j1
    objs += s1

    # ---- Second floor: leans further, small round-headed window flanked by a boarded one
    z2 = z1 + S1
    j2 = j1 + 0.3
    jet2 = K.jetty('ol-j2', -hx - 0.03, hx + 0.03, z2, 0.3, TIMBER, n_joists=8)
    for o in jet2:
        o.location.y -= j1
    objs += jet2
    s2 = []
    w2 = Opening(-0.75, 0.7, 0.95, 1.35, arch='round')
    w3 = Opening(1.1, 0.75, 0.8, 1.15)
    s2.append(K.wall('ol-s2', W + 0.06, S2, 0.3, PLASTER, openings=[w2, w3], base=z2))
    s2 += K.timber_frame('ol-s2t', -hx - 0.03, hx + 0.03, z2, z2 + S2, -0.05, TIMBER, openings=[w2, w3], rng=rng, post_step=0.7)
    s2 += K.window_joinery('ol-w2', w2, TIMBER, base=z2, cols=2, rows=3, sill_mat=TIMBER, recess=0.1)
    # boarded-up window: planks nailed across
    s2 += K.window_joinery('ol-w3', w3, TIMBER, base=z2, cols=1, rows=1, sill_mat=TIMBER, recess=0.12, glass=True)
    for k in range(4):
        pl = K.box(f'ol-board{k}', (0.92, 0.03, 0.16), (1.1, -0.03, z2 + 0.95 + k * 0.27), 'tint:oak:#5a4630', bevel=0.008)
        pl.rotation_euler = (0, rng.uniform(-0.12, 0.12), 0)
        s2.append(pl)
    for o in s2:
        o.location.y -= j2
    objs += s2

    # ---- Steep fretted gable to the street, and party/back walls
    z3 = z2 + S2
    roof, ridge = K.gable_roof('ol-roof', -hx - 0.05, hx + 0.05, -j2, D, z3, 58, 'slate-tile', ridge_axis='y', overhang=0.3,
                               gable_mat=PLASTER, barge_mat=TIMBER, fret=True, rng=rng)
    objs += roof
    # gable timbers: king post and collar
    objs.append(K.timber('ol-king', (0, -j2 - 0.06, z3 + 0.1), (0, -j2 - 0.06, ridge - 0.3), 0.16, TIMBER))
    objs.append(K.timber('ol-collar', (-1.2, -j2 - 0.06, z3 + 1.3), (1.2, -j2 - 0.06, z3 + 1.3), 0.14, TIMBER))
    for sx in (-1, 1):
        objs.append(K.timber(f'ol-strut{sx}', (sx * 1.5, -j2 - 0.06, z3 + 0.15), (sx * 0.15, -j2 - 0.06, z3 + 1.25), 0.12, TIMBER))
    # attic oculus in the gable
    objs.append(K.lathe('ol-oculus', [(0.24, 0), (0.3, 0.0), (0.3, 0.06), (0.24, 0.06)], (0, -j2 - 0.05, z3 + 2.0), TIMBER, segs=24))
    for o in objs[-1:]:
        o.rotation_euler = (math.pi / 2, 0, 0)
    objs.append(K.cylinder('ol-oculus-glass', 0.24, 0.01, (0, -j2 - 0.02, z3 + 2.0), 'interior:#ffb060', segs=24, rot=(math.pi / 2, 0, 0)))
    # side and back walls (brick, plain — mostly hidden by neighbours)
    for sx in (-1, 1):
        objs.append(K.box(f'ol-party{sx}', (0.3, D, z3), (sx * (hx - 0.15), D / 2, z3 / 2), 'brick'))
    objs.append(K.box('ol-back', (W, 0.3, z3), (0, D - 0.15, z3 / 2), 'brick'))

    # tall crooked chimney on the left slope
    ch = K.chimney('ol-ch', -0.9, 3.2, z3 + 0.6, 0.62, 0.5, 2.6, pots=2, rng=rng)
    for o in ch:
        if o.type == 'MESH':
            o.rotation_euler = (0.04, -0.05, 0)
    objs += ch

    # hanging sign bracket (the game hangs a swinging board here)
    K.empty('hang.0', (hx - 0.32, -j1 - 0.05, z1 + 1.25), {'arm': 1.0, 'width': 0.62, 'height': 0.44, 'text': 'Wands', 'ground': '#121a34'})
    # lantern by the door
    K.empty('lamp.0', (hx - 0.14, -0.36, 2.62), {'color': '#ffb458', 'intensity': 2.4, 'distance': 6})
    # the lantern itself: scrolled iron bracket, hexagonal brass cage, glowing glass and flame
    lx, ly, lz = hx - 0.14, -0.36, 2.62
    objs.append(K.tube('ol-lan-arm', K.bezier_path((lx, -0.02, lz + 0.42), (lx, -0.18, lz + 0.5), (lx, -0.36, lz + 0.46), (lx, ly, lz + 0.34)), 0.012, 'iron'))
    objs.append(K.tube('ol-lan-strut', K.bezier_path((lx, -0.02, lz - 0.02), (lx, -0.14, lz + 0.14), (lx, -0.2, lz + 0.32), (lx, -0.26, lz + 0.44)), 0.009, 'iron'))
    objs.append(K.box('ol-lan-plate', (0.1, 0.04, 0.18), (lx, -0.02, lz + 0.2), NAVY, bevel=0.01))
    objs.append(K.lathe('ol-lan-cap', [(0.0, 0.34), (0.11, 0.17), (0.1, 0.15), (0.05, 0.25), (0.02, 0.33), (0.0, 0.36)], (lx, ly, lz), 'brass', segs=6))
    objs.append(K.lathe('ol-lan-base', [(0.0, -0.17), (0.04, -0.2), (0.075, -0.15), (0.06, -0.12), (0.0, -0.12)], (lx, ly, lz), 'brass', segs=6))
    objs.append(K.cylinder('ol-lan-glass', 0.068, 0.27, (lx, ly, lz + 0.015), 'glow:#ffb458:1.4', segs=6, r2=0.08, cap=False))
    objs.append(K.lathe('ol-lan-flame', [(0.0, -0.05), (0.02, -0.02), (0.018, 0.02), (0.0, 0.06)], (lx, ly, lz), 'glow:#fff0c8:5', segs=8))
    for i in range(6):
        a = i / 6 * 2 * math.pi + math.pi / 6
        objs.append(K.box(f'ol-lan-bar{i}', (0.012, 0.012, 0.29), (lx + math.cos(a) * 0.075, ly + math.sin(a) * 0.075, lz + 0.015), 'brass'))

    # ---- Character: the upper storeys lean forward and to the right, the first floor sags
    K.deform([o for o in K.bpy.context.scene.objects], K.lean_fn(G, z3 + 6, 0.22, -0.25, bulge=0.06, width=W))
