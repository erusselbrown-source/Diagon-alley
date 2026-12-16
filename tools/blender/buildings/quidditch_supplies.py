"""Quality Quidditch Supplies — maroon and gold, built like a corner of a match ground.

Ground floor: an oxblood shopfront with a gold-lined fascia and one wide bow window where
the game floats the latest racing broom. First floor: a "pitch-stand" balcony — a timber
box with a striped crimson-and-gold parapet, slender gilt posts and three pointed, gored
tent roofs with pennants, like the spectator towers round a pitch (the game strings team
bunting under its eaves). Second floor: warm brick with a great round "hoop" window,
gold-ringed and spoked, between two round-headed windows. A steep fretted street gable is
crowned by three gilded goal hoops on poles.
"""
import math
import random

from mathutils import Vector

import dakit as K
import herokit_b as H
from dakit import Opening

W, D = 6.6, 9.0
hx = W / 2
G = 4.5
S1, S2 = 3.2, 3.0
Z1, Z2 = G, G + S1
Z3 = Z2 + S2          # 10.7
FLOOR = 0.16
DOOR_X, DOOR_W, DOOR_H, TRANSOM = 2.12, 1.3, 2.3, 0.4
BAY_X, BAY_W, BAY_SILL, BAY_H, BAY_P = -0.98, 4.0, 0.66, 2.75, 0.62

CRIMSON = 'paint-oxblood'
GOLDP = 'paint-mustard'
GOLD = 'brass'
BRICK = 'tint:brick:#f4c0a0'
OAK = 'tint:oak:#5a3a24'
ROOM = 'interior:#ffc070'


def build():
    rng = random.Random('quidditch-supplies')
    objs = []

    # ---- Ground storey -------------------------------------------------------------
    door_hole = FLOOR + DOOR_H + TRANSOM + 0.04
    openings = [Opening(DOOR_X, 0.0, DOOR_W + 0.04, door_hole), Opening(BAY_X, BAY_SILL - 0.04, BAY_W - 0.12, BAY_H + 0.1)]
    objs.append(K.wall('qq-g', W, G, 0.3, CRIMSON, openings=openings))
    objs.append(K.sweep('qq-plinth', K.PROFILE['plinth'], [Vector((-hx, 0, 0)), Vector((hx, 0, 0))], 'granite'))
    for px in (-hx + 0.15, hx - 0.15, 1.24):
        objs.append(K.box(f'qq-pil{px:.2f}', (0.26 if abs(px) > 2 else 0.22, 0.1, 3.4), (px, -0.05, 0.35 + 1.7), CRIMSON, bevel=0.015))
        for k in (-1, 0, 1):
            objs.append(K.box(f'qq-pilg{px:.2f}{k}', (0.025, 0.02, 3.1), (px + k * 0.065, -0.105, 0.5 + 1.55), GOLDP))
        objs.append(K.box(f'qq-pilc{px:.2f}', (0.32, 0.14, 0.14), (px, -0.07, 3.82), GOLD, bevel=0.02))
        objs.append(K.box(f'qq-pilb{px:.2f}', (0.32, 0.14, 0.35), (px, -0.07, 0.18), 'granite', bevel=0.02))
    for sx in (-1, 1):
        objs.append(K.corbel(f'qq-console{sx}', Vector((sx * (hx - 0.15), 0.0, G - 0.02)), 0.28, 0.6, CRIMSON, thick=0.22))
    bay, info = K.bow_window('qq-bay', BAY_X, 0.0, BAY_W, BAY_H, BAY_P, CRIMSON, facets=5, cols_per=2, rows=3, roof_mat='copper',
                             cornice_mat=GOLDP, sill_h=BAY_SILL)
    objs += bay
    K.empty('display.0', (BAY_X, 0.06, BAY_SILL), {'halfWidth': info['halfWidth'], 'depth': info['depth'], 'interiorDepth': 1.45,
                                                    'height': BAY_H, 'theme': 'quidditch', 'glow': '#ffc070'})
    K.empty('door.0', (DOOR_X, 0.0, 0.0), {'width': DOOR_W, 'height': DOOR_H, 'floor': FLOOR, 'transom': TRANSOM, 'openable': True,
                                            'glazed': True, 'fanlight': True, 'leaf': 'paint-emerald'})
    # door hood on gilt brackets
    objs.append(K.box('qq-hood', (1.75, 0.42, 0.1), (DOOR_X, -0.2, door_hole + 0.22), CRIMSON, bevel=0.02))
    objs.append(K.box('qq-hoodg', (1.79, 0.44, 0.03), (DOOR_X, -0.21, door_hole + 0.285), GOLD))
    for sx in (-1, 1):
        objs.append(H.scroll_bracket(f'qq-hoodbr{sx}', DOOR_X + sx * 0.78, -0.0, door_hole + 0.17, 0.38, 0.45, GOLD, t=0.04, b=0.06,
                                     r_top=0.07, r_bot=0.05))
    # fascia
    fz, fh, fw = 4.2, 0.5, W - 0.86
    objs.append(K.box('qq-fascia', (fw + 0.1, 0.1, fh + 0.12), (0, -0.06, fz), CRIMSON, bevel=0.015))
    frame = [Vector((-fw / 2, -0.11, fz - fh / 2)), Vector((fw / 2, -0.11, fz - fh / 2)), Vector((fw / 2, -0.11, fz + fh / 2)),
             Vector((-fw / 2, -0.11, fz + fh / 2)), Vector((-fw / 2, -0.11, fz - fh / 2))]
    objs.append(K.sweep('qq-fframe', [(0, 0), (0.03, 0), (0.04, 0.02), (0.04, 0.05), (0, 0.05)], frame, GOLD))
    K.empty('fascia.0', (0, -0.12, fz), {'width': fw - 0.12, 'height': fh - 0.08})
    objs.append(K.sweep('qq-cornice', K.PROFILE['fascia_top'], [Vector((-hx - 0.02, 0, G - 0.06)), Vector((hx + 0.02, 0, G - 0.06))], GOLDP))

    # ---- First floor: brick, three French windows behind the pitch-stand balcony ----------
    up = []
    fr = [Opening(x, 0.25, 1.0, 2.45, arch='round') for x in (-2.2, -0.4, 1.4)]
    up.append(K.wall('qq-s1', W, S1, 0.3, BRICK, openings=fr, base=Z1))
    for i, o in enumerate(fr):
        up += K.window_joinery(f'qq-fw{i}', o, CRIMSON, base=Z1, cols=2, rows=4, sill=False, recess=0.1, architrave_mat=GOLDP)
        up.append(K.box(f'qq-room1{i}', (1.2, 1.3, 2.7), (o.x, 0.3 + 0.65, Z1 + 0.25 + 1.3), ROOM))
    sx0, sx1, sd = -hx + 0.25, 2.35, 1.1
    pz = Z1 + 0.12
    up.append(K.box('qq-deck', (sx1 - sx0, sd, 0.14), ((sx0 + sx1) / 2, -sd / 2, pz), OAK, bevel=0.02))
    up.append(K.box('qq-deckface', (sx1 - sx0 + 0.04, 0.06, 0.24), ((sx0 + sx1) / 2, -sd - 0.02, pz - 0.04), GOLDP, bevel=0.01))
    # striped parapet: alternating crimson / gold boards with an oak capping rail
    n = int((sx1 - sx0) / 0.36)
    for k in range(n):
        x = sx0 + (k + 0.5) * (sx1 - sx0) / n
        up.append(K.box(f'qq-par{k}', ((sx1 - sx0) / n - 0.01, 0.05, 0.86), (x, -sd + 0.03, pz + 0.5), CRIMSON if k % 2 == 0 else GOLDP))
    up.append(K.box('qq-rail', (sx1 - sx0 + 0.08, 0.12, 0.08), ((sx0 + sx1) / 2, -sd + 0.03, pz + 0.96), OAK, bevel=0.015))
    for sx, x in ((-1, sx0), (1, sx1)):
        up.append(K.box(f'qq-parend{sx}', (0.06, sd, 0.86), (x, -sd / 2, pz + 0.5), CRIMSON))
        up.append(K.box(f'qq-railend{sx}', (0.12, sd, 0.08), (x, -sd / 2, pz + 0.96), OAK, bevel=0.015))
    # iron tie-rods back to the wall (the balcony hangs from the canopy beam)
    # posts, canopy beam, three gored tents
    posts = [sx0 + 0.06, -1.15, 0.6, sx1 - 0.06]
    top = Z1 + 2.55
    for i, x in enumerate(posts):
        up.append(K.lathe(f'qq-post{i}', [(0.07, 0), (0.07, 0.12), (0.045, 0.2), (0.04, top - pz - 0.4), (0.06, top - pz - 0.3), (0.05, top - pz)],
                          (x, -sd + 0.05, pz + 0.07), GOLDP, segs=8))
    up.append(K.box('qq-beam', (sx1 - sx0 + 0.1, 0.14, 0.2), ((sx0 + sx1) / 2, -sd + 0.05, top + 0.08), CRIMSON, bevel=0.02))
    up.append(K.box('qq-beamg', (sx1 - sx0 + 0.12, 0.02, 0.05), ((sx0 + sx1) / 2, -sd - 0.03, top + 0.08), GOLD))
    for i in range(3):
        a, b = posts[i], posts[i + 1]
        cx = (a + b) / 2
        rx = (b - a) / 2 + 0.08
        up += H.gored_cone(f'qq-tent{i}', cx, -sd / 2, top + 0.18, top + 1.15 + 0.2 * (i == 1), rx, sd / 2 + 0.1, [CRIMSON, GOLDP], gores=10)
        so = K.cylinder(f'qq-tentsoffit{i}', 1.0, 0.03, (cx, -sd / 2, top + 0.17), OAK, segs=12)
        so.scale = (rx, sd / 2 + 0.1, 1)
        up.append(so)
        pz2 = top + 1.15 + 0.2 * (i == 1)
        up.append(K.cylinder(f'qq-tpole{i}', 0.018, 0.75, (cx, -sd / 2, pz2 + 0.3), GOLD, segs=6))
        up.append(K.lathe(f'qq-tball{i}', [(0.0, 0.0), (0.04, 0.02), (0.045, 0.05), (0.0, 0.09)], (cx, -sd / 2, pz2 + 0.66), GOLD, segs=8))
        fl = H.prism_xz(f'qq-flag{i}', [(0, 0), (0.5, -0.1), (0, -0.22)], -0.008, 0.008, GOLDP if i == 1 else CRIMSON)
        fl.location = (cx + 0.02, -sd / 2, pz2 + 0.62)
        fl.rotation_euler = (0, 0, rng.uniform(-0.6, 0.6))
        up.append(fl)
    H.points_anchor('bunting.0', [Vector((sx0 + 0.1, -sd - 0.06, top - 0.05)), Vector((sx1 - 0.1, -sd - 0.06, top - 0.05))], {'sag': 0.45})
    K.empty('hang.0', (hx - 0.34, -0.02, Z1 + 1.9), {'arm': 1.05, 'width': 0.8, 'height': 0.52, 'text': 'Quidditch', 'sub': 'est. long ago',
                                                     'ground': '#5a0e14'})
    up.append(K.sweep('qq-string', K.PROFILE['string'], [Vector((-hx - 0.02, 0, Z2 - 0.1)), Vector((hx + 0.02, 0, Z2 - 0.1))], 'sandstone'))

    # ---- Second floor: the hoop window --------------------------------------------------
    hz, hr = Z2 + 1.55, 0.8
    side = [Opening(sx * 2.15, 0.7, 0.85, 1.55, arch='round') for sx in (-1, 1)]
    up.append(H.wall_loops('qq-s2', W, S2, 0.3, BRICK, holes=[H.circle_loop(0, hz, hr, 28)], openings=side, base=Z2))
    for i, o in enumerate(side):
        up += K.window_joinery(f'qq-sw{i}', o, CRIMSON, base=Z2, cols=2, rows=3, sill_mat='sandstone', recess=0.1, lintel_mat=None)
        up.append(K.box(f'qq-room2{i}', (1.0, 1.1, 1.9), (o.x, 0.3 + 0.55, Z2 + 0.7 + 0.85), ROOM))
        # banner poles beside the side windows (the game hangs rippling team banners)
        K.empty(f'banner.{i}', (o.x + (-0.75 if i == 0 else 0.75), -0.02, Z2 + 2.6))
    up.append(H.ring('qq-hoop', 0, -0.06, hz, hr + 0.06, 0.09, GOLD, segs=32, sides=8))
    up.append(H.ring('qq-hoop-in', 0, 0.06, hz, hr - 0.03, 0.04, CRIMSON, segs=28, sides=6))
    for k in range(8):
        a = math.pi * k / 8
        sp = K.box(f'qq-spoke{k}', (2 * hr - 0.06, 0.04, 0.035), (0, 0.08, hz), GOLDP)
        sp.rotation_euler = (0, -a, 0)
        up.append(sp)
    up.append(K.cylinder('qq-hoop-hub', 0.12, 0.08, (0, 0.06, hz), GOLD, segs=12, rot=(math.pi / 2, 0, 0)))
    gl = K.cylinder('qq-hoop-glass', hr - 0.02, 0.006, (0, 0.12, hz), 'glass-shop', segs=24, rot=(math.pi / 2, 0, 0))
    up.append(gl)
    up.append(K.box('qq-room-hoop', (1.9, 1.2, 1.9), (0, 0.3 + 0.6, hz), ROOM))
    # gilt keystones round the hoop
    for a in (math.pi / 2, 0, math.pi):
        ks = K.box(f'qq-hkey{a:.1f}', (0.18, 0.1, 0.26), ((hr + 0.2) * math.cos(a), -0.06, hz + (hr + 0.2) * math.sin(a)), 'sandstone', bevel=0.02)
        ks.rotation_euler = (0, -(a - math.pi / 2), 0)
        up.append(ks)
    up.append(K.sweep('qq-eaves', K.PROFILE['cornice'], [Vector((-hx - 0.02, 0, Z3 - 0.22)), Vector((hx + 0.02, 0, Z3 - 0.22))], CRIMSON))

    # ---- Steep street gable with three goal hoops -------------------------------------
    roof, ridge = K.gable_roof('qq-roof', -hx - 0.04, hx + 0.04, 0.0, D, Z3, 50, 'slate-tile', ridge_axis='y', overhang=0.28, rng=rng,
                               gable_mat=BRICK, barge_mat=CRIMSON, fret=True)
    up += roof
    gy = -0.3
    # gable: crimson-and-gold sunburst boards (a stand's scoreboard) and a small lancet
    up.append(K.box('qq-board', (2.4, 0.08, 0.9), (0, gy - 0.02, Z3 + 0.9), CRIMSON, bevel=0.02))
    up.append(K.box('qq-boardg', (2.48, 0.04, 0.98), (0, gy + 0.03, Z3 + 0.9), GOLDP))
    K.empty('fascia.1', (0, gy - 0.07, Z3 + 0.9), {'width': 2.2, 'height': 0.7, 'text': 'Brooms', 'sub': 'Repairs while you wait', 'ground': '#5a0e14',
                                                     'style': 'gold', 'resolution': 512})
    up.append(K.box('qq-lancet', (0.42, 0.06, 0.9), (0, gy - 0.01, Z3 + 2.1), 'glow:#ffc070:0.9'))
    up.append(K.box('qq-lancetf', (0.54, 0.05, 1.02), (0, gy + 0.02, Z3 + 2.1), CRIMSON, bevel=0.02))
    for (x, zb, h, r) in ((0, ridge + 0.1, 1.5, 0.38), (-hx + 0.1, Z3 - 0.1, 1.2, 0.28), (hx - 0.1, Z3 - 0.1, 1.2, 0.28)):
        up.append(K.cylinder(f'qq-gpole{x:.1f}', 0.04, h, (x, gy - 0.1, zb + h / 2), GOLD, segs=8))
        up.append(H.ring(f'qq-ghoop{x:.1f}', x, gy - 0.1, zb + h + r - 0.02, r, 0.035, GOLD, segs=20, sides=6))
        up.append(K.cylinder(f'qq-gbase{x:.1f}', 0.08, 0.12, (x, gy - 0.1, zb + 0.06), GOLDP, segs=8))
    for sx, y, h in ((-1, 5.0, 4.6), (1, 7.0, 4.2)):
        up += K.chimney(f'qq-ch{sx}', sx * (hx - 0.42), y, Z3 + 0.2, 0.62, 0.55, h, pots=2 + (sx < 0), rng=rng)

    # party walls and back wall
    objs += H.side_walls('qq-party', W, [(0.0, 0.0), (0.0, Z3), (D, Z3), (D, 0.0)], BRICK)
    objs.append(K.box('qq-back', (W, 0.3, Z3), (0, D - 0.15, Z3 / 2), BRICK))
    objs += up

    lean = K.lean_fn(G, Z3 + 5, 0.12, -0.16, bulge=0.04, width=W)
    K.deform([o for o in K.bpy.context.scene.objects], lean)
    H.finish_points(lean)
