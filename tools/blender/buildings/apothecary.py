"""Slug & Jiggers Apothecary — dark green and gold, crooked and jettied (original design).

Ground floor: a bottle-green shopfront with a wide five-faceted bow window (the game fills it
with show-globes and drying herbs), gilt pinstriped pilasters, two hanging lanterns and a
gold-on-green fascia. Above: a jettied, timber-framed house over sage plaster that leans
and sags. Its signature is a two-storey canted oriel of bottle-glass — small leaded panes
studded with greenish bull's-eye roundels — on a corbelled base and under a pointed copper
cap; beside it great glass carboys of glowing tincture stand on wrought-iron brackets
flanking the casement (the game hangs a gilded mortar and pestle below). A second jetty,
a steep fretted street gable with a herb-loft door and hoist beam, and a twisted chimney.
"""
import math
import random

from mathutils import Vector

import dakit as K
import herokit_b as H
from dakit import Opening

W, D = 5.5, 8.0
hx = W / 2
G = 3.9
S1, S2 = 3.1, 2.7
Z1, Z2 = G, G + S1
Z3 = Z2 + S2          # 9.7
J1, J2 = 0.34, 0.62
FLOOR = 0.32
DOOR_X, DOOR_W, DOOR_H, TRANSOM = 1.62, 1.2, 2.18, 0.4
BAY_X, BAY_W, BAY_SILL, BAY_H, BAY_P = -0.93, 3.0, 0.82, 1.95, 0.55
ORI_X, ORI_W, ORI_P = -1.15, 1.9, 0.62

GREEN = 'paint-emerald'
GOLD = 'brass'
GILT = 'paint-mustard'
SAGE = 'tint:plaster:#c9d2a4'
BEAM = 'tint:oak:#3a2618'
ROOM = 'interior:#ffcf90'
BOTTLE = 'glow:#9ad890:0.5'


def bottle_glass(prefix, cx, base, w, proj, facets, h, rng, rows=3):
    """Bull's-eye roundels studding the oriel's facets."""
    objs = []
    plan = H.bay_plan(cx, w, proj, facets)
    for i in range(facets):
        a, b = Vector((*plan[i], 0)), Vector((*plan[i + 1], 0))
        ang = math.atan2(b.y - a.y, b.x - a.x)
        n = Vector((math.sin(ang), -math.cos(ang), 0))
        for r in range(rows):
            for t in (0.3, 0.7):
                p = a.lerp(b, t + rng.uniform(-0.06, 0.06)) + n * 0.012
                z = base + h * (r + 0.5) / rows
                c = K.cylinder(f'{prefix}-eye{i}-{r}-{t}', 0.065, 0.02, (p.x, p.y, z), BOTTLE, segs=8)
                c.rotation_euler = (math.pi / 2, 0, ang)
                objs.append(c)
    return objs


def build():
    rng = random.Random('apothecary')
    objs = []

    # ---- Ground storey ------------------------------------------------------------------
    door_hole = FLOOR + DOOR_H + TRANSOM + 0.04
    openings = [Opening(DOOR_X, 0.0, DOOR_W + 0.04, door_hole), Opening(BAY_X, BAY_SILL - 0.04, BAY_W - 0.12, BAY_H + 0.1)]
    objs.append(K.wall('ap-g', W, G, 0.3, GREEN, openings=openings))
    objs.append(K.sweep('ap-plinth', K.PROFILE['plinth'], [Vector((-hx, 0, 0)), Vector((hx, 0, 0))], 'granite'))
    for px in (-hx + 0.15, hx - 0.15, 0.8):
        objs.append(K.box(f'ap-pil{px:.2f}', (0.24, 0.1, 2.85), (px, -0.05, 0.35 + 1.42), GREEN, bevel=0.015))
        objs.append(K.box(f'ap-pils{px:.2f}', (0.14, 0.012, 2.6), (px, -0.105, 0.48 + 1.3), GILT))
        objs.append(K.box(f'ap-pilsi{px:.2f}', (0.1, 0.014, 2.56), (px, -0.108, 0.48 + 1.3), GREEN))
        objs.append(K.box(f'ap-pilc{px:.2f}', (0.3, 0.14, 0.12), (px, -0.07, 3.24), GOLD, bevel=0.02))
        objs.append(K.box(f'ap-pilb{px:.2f}', (0.3, 0.14, 0.35), (px, -0.07, 0.18), 'granite', bevel=0.02))
    for sx in (-1, 1):
        objs.append(K.corbel(f'ap-console{sx}', Vector((sx * (hx - 0.15), 0.0, G - 0.02)), 0.26, 0.55, GREEN, thick=0.2))
    bay, info = K.bow_window('ap-bay', BAY_X, 0.0, BAY_W, BAY_H, BAY_P, GREEN, facets=5, cols_per=2, rows=3, roof_mat='copper',
                             cornice_mat=GILT, sill_h=BAY_SILL)
    objs += bay
    K.empty('display.0', (BAY_X, 0.06, BAY_SILL), {'halfWidth': info['halfWidth'], 'depth': info['depth'], 'interiorDepth': 1.45,
                                                    'height': BAY_H, 'theme': 'apothecary', 'glow': '#c89058'})
    K.empty('door.0', (DOOR_X, 0.0, 0.0), {'width': DOOR_W, 'height': DOOR_H, 'floor': FLOOR, 'transom': TRANSOM, 'openable': True,
                                            'glazed': True, 'fanlight': True, 'leaf': GREEN})
    fz, fh, fw = 3.62, 0.44, W - 0.8
    objs.append(K.box('ap-fascia', (fw + 0.1, 0.1, fh + 0.12), (0, -0.06, fz), GREEN, bevel=0.015))
    frame = [Vector((-fw / 2, -0.11, fz - fh / 2)), Vector((fw / 2, -0.11, fz - fh / 2)), Vector((fw / 2, -0.11, fz + fh / 2)),
             Vector((-fw / 2, -0.11, fz + fh / 2)), Vector((-fw / 2, -0.11, fz - fh / 2))]
    objs.append(K.sweep('ap-fframe', [(0, 0), (0.025, 0), (0.035, 0.02), (0.035, 0.045), (0, 0.045)], frame, GOLD))
    K.empty('fascia.0', (0, -0.12, fz), {'width': fw - 0.12, 'height': fh - 0.08})
    objs.append(K.sweep('ap-cornice', K.PROFILE['fascia_top'], [Vector((-hx - 0.02, 0, G - 0.1)), Vector((hx + 0.02, 0, G - 0.1))], GREEN))
    # hanging lanterns at the fascia ends
    for sx in (-1, 1):
        x = sx * (hx - 0.3)
        objs.append(K.tube(f'ap-larm{sx}', K.bezier_path((x, 0.0, G - 0.32), (x, -0.2, G - 0.22), (x, -0.36, G - 0.3), (x, -0.4, G - 0.38), 8), 0.012, 'iron'))
        objs.append(K.lathe(f'ap-lcap{sx}', [(0.0, 0.0), (0.1, 0.0), (0.11, 0.02), (0.02, 0.1), (0.0, 0.11)], (x, -0.4, G - 0.5), 'iron', segs=8))
        objs.append(K.cylinder(f'ap-lglow{sx}', 0.06, 0.2, (x, -0.4, G - 0.61), 'glow:#ffc070:2.4', segs=8, r2=0.05))
        objs.append(K.cylinder(f'ap-lbase{sx}', 0.065, 0.02, (x, -0.4, G - 0.72), 'iron', segs=8))

    # ---- First floor: jettied, timber framed, the bottle-glass oriel and carboys ------------
    s1 = []
    s1 += K.jetty('ap-j1', -hx, hx, Z1, J1, BEAM)
    win1 = Opening(1.45, 0.85, 1.25, 1.4)
    ori_hole = Opening(ORI_X, 0.35, ORI_W - 0.15, 2.65)
    s1.append(K.wall('ap-s1', W + 0.04, S1, 0.26, SAGE, openings=[win1, ori_hole], base=Z1))
    s1 += K.timber_frame('ap-s1t', -hx - 0.02, hx + 0.02, Z1, Z1 + S1, -0.05, BEAM, openings=[win1, ori_hole], rng=rng, post_step=0.5)
    s1 += K.window_joinery('ap-w1', win1, BEAM, base=Z1, cols=3, rows=3, sill_mat=BEAM, recess=0.08)
    s1.append(K.box('ap-room1', (1.4, 1.2, 1.6), (win1.x, 0.26 + 0.6, Z1 + 0.85 + 0.7), ROOM))
    K.empty('wbox.0', (win1.x, -0.02, Z1 + 0.85 - 0.1), {'width': 1.4})
    # carboys on scrolled iron brackets either side of the casement
    for k, (x, liq) in enumerate(((0.55, 'glow:#2ee88a:1.4'), (2.38, 'glow:#ff3ea8:1.4'))):
        zb = Z1 + 1.15
        s1.append(H.scroll_bracket(f'ap-cbr{k}', x, -0.04, zb, 0.36, 0.5, 'iron', t=0.035, b=0.05, r_top=0.07, r_bot=0.06))
        s1.append(K.cylinder(f'ap-cshelf{k}', 0.2, 0.04, (x, -0.28, zb + 0.02), 'iron', segs=10))
        s1.append(K.tube(f'ap-cring{k}', [Vector((x + 0.2 * math.cos(2 * math.pi * i / 10), -0.28 + 0.2 * math.sin(2 * math.pi * i / 10), zb + 0.16))
                                          for i in range(11)], 0.01, GOLD, segs=4))
        s1 += H.carboy(f'ap-carboy{k}', x, -0.28, zb + 0.04, 0.17, 'glass-shop', liq)
        s1.append(K.lathe(f'ap-cstop{k}', [(0.0, 0.0), (0.05, 0.0), (0.06, 0.04), (0.03, 0.09), (0.0, 0.1)], (x, -0.28, zb + 0.04 + 0.17 * 2.25), GOLD, segs=8))
    K.empty('mortar.0', (hx - 0.35, -0.02, Z1 + 0.62))
    for o in s1:
        o.location.y -= J1

    # oriel through both upper floors: corbelled base, bottle glass, pointed copper cap
    o1 = Z1 + 0.35
    ori = []
    for (zb, hh) in ((o1, 2.0), (Z2 + 0.1, 1.75)):
        bay, _ = K.bow_window(f'ap-ori{zb:.0f}', ORI_X, zb, ORI_W, hh, ORI_P, BEAM, facets=3, cols_per=2, rows=3, roof_mat='copper',
                              stall_mat=GREEN, cornice_mat=GILT, sill_h=0.42)
        ori += bay
        ori += bottle_glass(f'ap-bg{zb:.0f}', ORI_X, zb + 0.42, ORI_W, ORI_P, 3, hh, rng)
    ori += H.oriel_base('ap-ob', ORI_X, ORI_W, ORI_P, 3, o1, 0.7, BEAM, pendant_mat=GOLD)
    zt = Z2 + 0.1 + 0.42 + 1.75 + 0.24
    ori.append(H.bay_loft('ap-ocap', ORI_X, ORI_W, ORI_P, 3, [(zt, 1.0), (zt + 0.25, 0.85), (zt + 0.7, 0.45), (zt + 1.25, 0.05)], 'copper', grow=0.08))
    ori.append(K.lathe('ap-ofin', [(0.0, 0.0), (0.04, 0.0), (0.07, 0.08), (0.03, 0.16), (0.015, 0.4), (0.0, 0.45)], (ORI_X, -0.05, zt + 1.15), GOLD, segs=8))
    ori.append(K.box('ap-oroom', (ORI_W + 0.1, 1.2, Z3 - o1), (ORI_X, 0.26 + 0.6, (o1 + Z3) / 2), ROOM))
    for o in ori:
        o.location.y -= J1

    # ---- Second floor: second jetty; small window; the oriel rises through it ---------------
    s2 = []
    jet2 = K.jetty('ap-j2', -hx - 0.03, hx + 0.03, Z2, J2 - J1, BEAM, n_joists=8)
    for o in jet2:
        o.location.y -= J1
    s2 += jet2
    win2 = Opening(1.4, 0.75, 1.0, 1.25)
    ori2 = Opening(ORI_X, 0.0, ORI_W + 0.3, S2)
    wall2 = K.wall('ap-s2', hx - (ORI_X + ORI_W / 2 + 0.15) + 0.03, S2, 0.26, SAGE, openings=[win2], base=Z2, x0=ORI_X + ORI_W / 2 + 0.15)
    wall2l = K.wall('ap-s2l', (ORI_X - ORI_W / 2 - 0.15) + hx + 0.03, S2, 0.26, SAGE, base=Z2, x0=-hx - 0.03)
    s2 += [wall2, wall2l]
    s2 += K.timber_frame('ap-s2t', ORI_X + ORI_W / 2 + 0.15, hx + 0.03, Z2, Z3, -0.05, BEAM, openings=[win2], rng=rng, post_step=0.5)
    s2.append(K.timber('ap-s2post', (-hx + 0.05, -0.05, Z2 + 0.1), (-hx + 0.05, -0.05, Z3 - 0.1), 0.16, BEAM))
    s2 += K.window_joinery('ap-w2', win2, BEAM, base=Z2, cols=2, rows=3, sill_mat=BEAM, recess=0.08)
    s2.append(K.box('ap-room2', (1.2, 1.1, 1.4), (win2.x, 0.26 + 0.55, Z2 + 0.75 + 0.62), ROOM))
    del ori2
    for o in s2[len(jet2):]:
        o.location.y -= J2
    # the oriel sits proud of the first-floor face; close the gap to the second jetty with cheeks
    for sx in (-1, 1):
        s2.append(K.box(f'ap-ocheek{sx}', (0.15, J2 - J1 + 0.1, S2), (ORI_X + sx * (ORI_W / 2 + 0.075), -J1 - (J2 - J1) / 2 + 0.05, Z2 + S2 / 2), SAGE))

    # ---- Steep fretted street gable: herb-loft door, hoist beam ------------------------------
    roof, ridge = K.gable_roof('ap-roof', -hx - 0.05, hx + 0.05, -J2, D, Z3, 57, 'slate-tile', ridge_axis='y', overhang=0.3, rng=rng,
                               gable_mat=SAGE, barge_mat=BEAM, fret=True)
    gy = -J2 - 0.06
    gab = [K.timber('ap-gking', (0, gy, Z3 + 0.1), (0, gy, ridge - 0.35), 0.16, BEAM),
           K.timber('ap-gcollar', (-1.5, gy, Z3 + 1.0), (1.5, gy, Z3 + 1.0), 0.14, BEAM)]
    for sx in (-1, 1):
        gab.append(K.timber(f'ap-gstrut{sx}', (sx * 1.8, gy, Z3 + 0.12), (sx * 0.15, gy, Z3 + 0.95), 0.12, BEAM))
    gab.append(K.box('ap-ldoor', (0.7, 0.05, 1.0), (0, gy + 0.02, Z3 + 1.65), GREEN, bevel=0.01))
    for k in range(3):
        gab.append(K.box(f'ap-ldoorb{k}', (0.74, 0.04, 0.08), (0, gy - 0.02, Z3 + 1.25 + k * 0.4), BEAM))
    gab.append(K.box('ap-hoist', (0.14, 1.3, 0.16), (0, gy - 0.6, ridge - 0.75), BEAM, bevel=0.015))
    gab.append(K.cylinder('ap-pulley', 0.1, 0.05, (0, gy - 1.15, ridge - 0.9), 'iron', segs=10, rot=(0, math.pi / 2, 0)))
    gab.append(K.cylinder('ap-rope', 0.012, 1.7, (0, gy - 1.25, ridge - 1.8), BEAM, segs=5))
    gab.append(K.lathe('ap-herbs', [(0.0, 0.0), (0.12, 0.05), (0.14, 0.3), (0.04, 0.45), (0.02, 0.5)], (0, gy - 1.25, ridge - 3.0), GREEN, segs=8))
    # twisted chimney: stacked, rotating courses
    ch = []
    for k in range(9):
        c = K.box(f'ap-chc{k}', (0.6, 0.6, 0.36), (-1.55, 4.2, Z3 + 0.9 + k * 0.36), 'brick')
        c.rotation_euler = (0, 0, k * 0.11)
        ch.append(c)
    ch += K.chimney('ap-chtop', -1.55, 4.2, Z3 + 0.9 + 9 * 0.36 - 0.2, 0.62, 0.62, 0.3, pots=2, rng=rng)

    objs += H.side_walls('ap-party', W, [(-J2, Z2), (-J2, Z3), (D, Z3), (D, 0.0), (0.0, 0.0), (0.0, Z1), (-J1, Z1), (-J1, Z2)], 'brick')
    objs.append(K.box('ap-back', (W, 0.3, Z3), (0, D - 0.15, Z3 / 2), 'brick'))
    objs += s1 + ori + s2 + roof + gab + ch
    for e in [o for o in K.bpy.data.objects if o.type == 'EMPTY' and o.name in ('wbox.0', 'mortar.0')]:
        e.location.y -= J1

    # crooked: leans right and forward, first floor bellies out
    K.deform([o for o in K.bpy.context.scene.objects], K.lean_fn(G, Z3 + 5, 0.32, -0.28, bulge=0.07, width=W))
