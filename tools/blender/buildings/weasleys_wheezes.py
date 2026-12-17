"""Weasleys' Wizard Wheezes — a towering, top-heavy joke-shop front (original design).

Ground floor: a shocking-magenta shopfront with two oversized orange bow windows and a
round-headed portal over the double doors (sunburst tympanum, marquee bulbs added by the
game), a long violet fascia under a projecting cornice that carries the showman's stage
apron. Above: a two-storey proscenium niche, papered with bills, where the game's giant
clockwork showman performs; violet and orange storeys either side with round-headed
windows and, on the second floor, two great bulging oriels on curled brackets. The left
oriel wears an ogee copper cap; the right one grows into a crooked octagonal tower with a
bent witch's-hat spire. A bell-shaped Dutch gable with scrolled shoulders and a
Catherine-wheel medallion crowns the front; tall leaning chimneys at both party walls.
"""
import math
import random

from mathutils import Vector

import dakit as K
import herokit_b as H
from dakit import Opening

W = 9.6
D = 9.0
hx = W / 2
G = 4.6            # ground storey (interior ceiling 4.42)
S1, S2 = 3.6, 3.4
Z1, Z2 = G, G + S1
Z3 = Z2 + S2       # eaves 11.6
J = 0.35           # upper storeys jetty
FLOOR = 0.16
DOOR_W, DOOR_H, TRANSOM = 1.5, 2.3, 0.4
BAY_X, BAY_W, BAY_SILL, BAY_H, BAY_P = 2.84, 3.2, 0.66, 2.54, 0.7
NICHE = 1.8        # half width of the showman's niche
NICHE_SPRING = 9.6

MAGENTA, ORANGE, VIOLET, MUSTARD, EMERALD = 'paint-magenta', 'paint-weasley', 'paint-violet', 'paint-mustard', 'paint-emerald'
GOLD = 'brass'
PAPER = 'tint:plaster:#fff1d6'
ROOM = 'interior:#ffb070'

POSTERS = [
    # x, z (on the niche back wall unless y given), w, h, roll, text, sub, ground
    (-1.32, 5.45, 0.72, 0.92, 0.06, 'BOOM!', 'Wildfire Whiz-bangs', '#e8344e'),
    (1.30, 5.6, 0.7, 0.9, -0.08, 'Hiccups!', 'Humbugs, 3 a Sickle', '#2fd39a'),
    (-1.28, 6.85, 0.7, 0.86, -0.1, 'Rain?', 'Pocket Thunderclouds', '#5a6ad8'),
    (1.32, 7.0, 0.72, 0.9, 0.05, 'BLUSH', 'Ever-Blushing Bonbons', '#ff4fa3'),
    (-1.25, 8.4, 0.74, 0.9, 0.04, 'Pop!', 'Belch-Bubble Gum', '#ff7a1a'),
    (1.27, 8.5, 0.72, 0.88, -0.06, 'Achoo', 'Sneezing Snuff Puffs', '#c04de0'),
]


def crest_outline():
    """Bell-shaped Dutch gable (x, z above the eaves), left base → apex → right base."""
    def bez(p0, p1, p2, p3, n=12):
        return [(p0[0] * (1 - t) ** 3 + 3 * p1[0] * (1 - t) ** 2 * t + 3 * p2[0] * (1 - t) * t * t + p3[0] * t ** 3,
                 p0[1] * (1 - t) ** 3 + 3 * p1[1] * (1 - t) ** 2 * t + 3 * p2[1] * (1 - t) * t * t + p3[1] * t ** 3)
                for t in (i / n for i in range(n + 1))]
    left = bez((-2.7, 0.0), (-2.7, 1.5), (-1.35, 0.55), (-1.35, 2.0)) + bez((-1.35, 2.0), (-1.35, 3.0), (-0.75, 3.65), (0.0, 3.7))[1:]
    right = [(-x, z) for (x, z) in reversed(left)][1:]
    return left + right


def build():
    rng = random.Random('weasleys-wheezes')
    objs = []
    tower = []

    # =====================================================================
    # Ground storey
    # =====================================================================
    door_hole = FLOOR + DOOR_H + TRANSOM + 0.04
    openings = [Opening(0.0, 0.0, DOOR_W + 0.04, door_hole)]
    for sx in (-1, 1):
        openings.append(Opening(sx * BAY_X, BAY_SILL - 0.04, BAY_W - 0.12, BAY_H + 0.1))
    objs.append(K.wall('ww-g', W, G, 0.3, MAGENTA, openings=openings))
    objs.append(K.sweep('ww-plinth', K.PROFILE['plinth'], [Vector((-hx, 0, 0)), Vector((hx, 0, 0))], VIOLET))

    # outer pilasters (orange, mustard capitals) and the consoles that carry the cornice
    for sx in (-1, 1):
        px = sx * (hx - 0.16)
        objs.append(K.box(f'ww-pil{sx}', (0.3, 0.12, 3.6), (px, -0.06, 0.35 + 1.8), ORANGE, bevel=0.02))
        objs.append(K.box(f'ww-pilb{sx}', (0.36, 0.16, 0.36), (px, -0.08, 0.18), MUSTARD, bevel=0.02))
        objs.append(K.box(f'ww-pilc{sx}', (0.38, 0.18, 0.14), (px, -0.09, 3.9), MUSTARD, bevel=0.02))
        objs.append(K.corbel(f'ww-console{sx}', Vector((px, 0.0, G - 0.04)), 0.32, 0.62, MUSTARD, thick=0.24))

    # bow windows (game dresses them as joke-shop dioramas)
    for i, sx in enumerate((-1, 1)):
        bay, info = K.bow_window(f'ww-bay{sx}', sx * BAY_X, 0.0, BAY_W, BAY_H, BAY_P, ORANGE, facets=5, cols_per=1, rows=3,
                                 roof_mat=MUSTARD, stall_mat=VIOLET, cornice_mat=MAGENTA, sill_h=BAY_SILL)
        objs += bay
        K.empty(f'display.{i}', (sx * BAY_X, 0.06, BAY_SILL), {'halfWidth': info['halfWidth'], 'depth': info['depth'], 'interiorDepth': 1.45,
                                                              'height': BAY_H, 'theme': 'jokes', 'glow': '#ff9ae6'})

    # portal: pilasters, round archivolt, sunburst tympanum
    R = 0.95
    spring = FLOOR + DOOR_H + TRANSOM + 0.05
    for sx in (-1, 1):
        objs.append(K.box(f'ww-dpil{sx}', (0.22, 0.14, spring - 0.3), (sx * (R + 0.02), -0.07, 0.3 + (spring - 0.3) / 2), ORANGE, bevel=0.02))
        objs.append(K.box(f'ww-dpilb{sx}', (0.3, 0.18, 0.3), (sx * (R + 0.02), -0.09, 0.15), MUSTARD, bevel=0.02))
        objs.append(K.box(f'ww-dpilc{sx}', (0.32, 0.2, 0.12), (sx * (R + 0.02), -0.1, spring - 0.04), MUSTARD, bevel=0.02))
    arc = [Vector((-R * math.cos(math.pi * i / 24), 0.0, spring + R * math.sin(math.pi * i / 24))) for i in range(25)]
    objs.append(K.sweep('ww-archivolt', [(0.0, 0.0), (0.0, 0.08), (0.06, 0.12), (0.16, 0.12), (0.2, 0.06), (0.22, 0.0)], arc, ORANGE,
                        twist_up=Vector((0, -1, 0))))
    objs.append(K.box('ww-key', (0.22, 0.2, 0.34), (0, -0.1, spring + R + 0.02), MUSTARD, bevel=0.03))
    objs.append(H.prism_xz('ww-tymp', [((R - 0.06) * math.cos(math.pi * i / 20), spring + (R - 0.06) * math.sin(math.pi * i / 20)) for i in range(21)],
                           -0.04, 0.0, 'glow:#ffb8e8:1.3'))
    objs.append(K.box('ww-tymp-sill', (2 * R, 0.1, 0.08), (0, -0.05, spring - 0.02), MUSTARD, bevel=0.015))
    for k in range(9):
        a = math.pi * (k + 0.5) / 9
        ray = K.box(f'ww-ray{k}', (R - 0.12, 0.03, 0.035), ((R - 0.06) / 2 * math.cos(a), -0.06, spring + (R - 0.06) / 2 * math.sin(a)), MUSTARD)
        ray.rotation_euler = (0, -a, 0)
        objs.append(ray)
    objs.append(H.prism_xz('ww-tymp-hub', [(0.15 * math.cos(math.pi * i / 10), spring + 0.15 * math.sin(math.pi * i / 10)) for i in range(11)], -0.09, -0.03, MAGENTA))
    K.empty('door.0', (0.0, 0.0, 0.0), {'width': DOOR_W, 'height': DOOR_H, 'floor': FLOOR, 'transom': TRANSOM, 'openable': True,
                                         'glazed': True, 'fanlight': True, 'leaf': ORANGE})
    # marquee bulbs: up the portal pilasters, round the arch, then along the fascia's lower edge
    rb = R + 0.17
    arch_pts = [Vector((-rb, -0.2, 0.9)), Vector((-rb, -0.2, spring))]
    arch_pts += [Vector((-rb * math.cos(math.pi * i / 30), -0.2, spring + rb * math.sin(math.pi * i / 30))) for i in range(1, 30)]
    arch_pts += [Vector((rb, -0.2, spring)), Vector((rb, -0.2, 0.9))]
    bulbs = H.resample(arch_pts, 0.19)
    fz = 3.97
    bulbs += [Vector((x, -0.22, fz - 0.06)) for x in [-hx + 0.5 + k * 0.26 for k in range(int((W - 1.0) / 0.26) + 1)]]
    H.points_anchor('marquee.0', bulbs)

    # fascia (lettering by the game), moulded frame, cornice
    fw, fh, fzc = W - 0.9, 0.56, fz + 0.3
    objs.append(K.box('ww-fascia', (fw + 0.1, 0.1, fh + 0.1), (0, -0.06, fzc), VIOLET, bevel=0.015))
    frame = [Vector((-fw / 2, -0.11, fzc - fh / 2)), Vector((fw / 2, -0.11, fzc - fh / 2)), Vector((fw / 2, -0.11, fzc + fh / 2)),
             Vector((-fw / 2, -0.11, fzc + fh / 2)), Vector((-fw / 2, -0.11, fzc - fh / 2))]
    objs.append(K.sweep('ww-fframe', [(0, 0), (0.03, 0), (0.04, 0.02), (0.04, 0.05), (0, 0.05)], frame, GOLD))
    K.empty('fascia.0', (0, -0.12, fzc), {'width': fw - 0.12, 'height': fh - 0.1})
    objs.append(K.sweep('ww-cornice', K.PROFILE['fascia_top'], [Vector((-hx - 0.02, 0, G - 0.08)), Vector((hx + 0.02, 0, G - 0.08))], ORANGE))

    # the showman's stage apron: an oval platform on the cornice, brass rim, footlights
    ap = K.cylinder('ww-apron', 1.55, 0.2, (0, -0.15, G + 0.08), MAGENTA, segs=28)
    ap.scale = (1.0, 0.82, 1.0)
    objs.append(ap)
    rim = K.lathe('ww-apron-rim', [(1.52, 0.0), (1.6, 0.02), (1.6, 0.08), (1.52, 0.1)], (0, -0.15, G + 0.13), GOLD, segs=28)
    rim.scale = (1.0, 0.82, 1.0)
    objs.append(rim)
    for k in range(7):
        a = math.pi * (0.15 + 0.7 * k / 6)
        x, y = 1.38 * math.cos(a), -0.15 - 1.38 * 0.82 * math.sin(a)
        objs.append(K.cylinder(f'ww-foot{k}', 0.05, 0.08, (x, y, G + 0.24), GOLD, segs=8))
        objs.append(K.cylinder(f'ww-footg{k}', 0.035, 0.06, (x, y, G + 0.3), 'glow:#fff0c0:3', segs=8))
    K.empty('showman.0', (0, -0.82, G + 0.18))

    # =====================================================================
    # Upper storeys (jettied J), the proscenium niche
    # =====================================================================
    # party walls (with the jettied front returned) and the back wall
    side = [(-J, Z1), (-J, Z3), (D, Z3), (D, 0.0), (0.0, 0.0), (0.0, Z1)]
    objs += H.side_walls('ww-party', W, side)
    objs.append(K.box('ww-back', (W, 0.3, Z3), (0, D - 0.15, Z3 / 2), 'brick'))
    pre_up = set(K.bpy.data.objects)

    up = []
    win1 = [Opening(sx * 3.3, 0.85, 1.3, 2.0, arch='round') for sx in (-1, 1)]
    ori_w, ori_p = 2.5, 1.0
    ori2 = [Opening(sx * 3.3, 0.45, 2.2, 2.4) for sx in (-1, 1)]
    for sx in (-1, 1):
        x0 = -hx if sx < 0 else NICHE
        up.append(K.wall(f'ww-s1{sx}', hx - NICHE, S1, 0.3, VIOLET, openings=[win1[0 if sx < 0 else 1]], base=Z1, x0=x0))
        up.append(K.wall(f'ww-s2{sx}', hx - NICHE, S2, 0.3, ORANGE, openings=[ori2[0 if sx < 0 else 1]], base=Z2, x0=x0))
        o = win1[0 if sx < 0 else 1]
        up += K.window_joinery(f'ww-w1{sx}', o, MAGENTA, base=Z1, cols=2, rows=3, sill_mat=MUSTARD, recess=0.1, architrave_mat=MUSTARD)
        up.append(K.box(f'ww-room1{sx}', (1.6, 1.4, 2.4), (sx * 3.3, 0.3 + 0.7, Z1 + 0.75 + 1.1), ROOM))
        up.append(K.box(f'ww-room2{sx}', (2.4, 1.5, 2.6), (sx * 3.3, 0.3 + 0.75, Z2 + 0.3 + 1.25), ROOM))
        # string course between the floors
        up.append(K.sweep(f'ww-string{sx}', K.PROFILE['string'], [Vector((sx * NICHE, 0, Z2 - 0.05)), Vector((sx * (hx + 0.02), 0, Z2 - 0.05))], MUSTARD))
    # jetty: bressumer + joists under the first floor, eaves cornice
    up.append(K.box('ww-bress', (W + 0.04, 0.22, 0.24), (0, 0.0, Z1 + 0.1), ORANGE, bevel=0.02))
    up.append(K.sweep('ww-eaves', K.PROFILE['cornice'], [Vector((-hx - 0.02, 0, Z3 - 0.22)), Vector((hx + 0.02, 0, Z3 - 0.22))], MUSTARD))

    # niche: back wall (bill-posted), reveals, round head, proscenium frame
    nb = 0.6
    up.append(K.box('ww-nback', (2 * NICHE + 0.1, 0.12, Z3 - Z1), (0, nb + 0.06, (Z1 + Z3) / 2), EMERALD))
    for sx in (-1, 1):
        up.append(K.box(f'ww-nrev{sx}', (0.3, nb, NICHE_SPRING - Z1), (sx * (NICHE + 0.15), nb / 2, (Z1 + NICHE_SPRING) / 2), VIOLET))
    head = [(NICHE * math.cos(math.pi * i / 20), NICHE_SPRING + NICHE * math.sin(math.pi * i / 20)) for i in range(21)]
    up.append(H.prism_xz('ww-spandrel', [(NICHE, Z3), (-NICHE, Z3)] + list(reversed(head)), 0.0, 0.3, ORANGE))
    arc_n = [Vector((-NICHE * math.cos(math.pi * i / 20), 0.0, NICHE_SPRING + NICHE * math.sin(math.pi * i / 20))) for i in range(21)]
    up.append(K.sweep('ww-soffit', [(0.0, 0.0), (0.0, -nb), (-0.03, -nb), (-0.03, 0.0)], arc_n, VIOLET, twist_up=Vector((0, -1, 0))))
    prosc = [Vector((-NICHE - 0.02, 0, Z1 + 0.25))] + [Vector((p.x * (NICHE + 0.02) / NICHE, 0, p.z)) for p in arc_n] + [Vector((NICHE + 0.02, 0, Z1 + 0.25))]
    up.append(K.sweep('ww-prosc', [(0.0, 0.0), (0.0, 0.1), (-0.06, 0.14), (-0.2, 0.14), (-0.26, 0.08), (-0.3, 0.0)], prosc, MAGENTA,
                      twist_up=Vector((0, -1, 0))))
    up.append(K.sweep('ww-prosc-bead', H.rect_profile(0.05, 0.05), [Vector((p.x, -0.15, p.z)) for p in prosc], GOLD, twist_up=Vector((0, -1, 0))))
    for sx in (-1, 1):
        up.append(H.volute(f'ww-pvol{sx}', sx * (NICHE + 0.22), -0.17, NICHE_SPRING - 0.25, 0.3, MUSTARD, flip=-sx))
    up.append(K.box('ww-pkey', (0.34, 0.24, 0.5), (0, -0.12, NICHE_SPRING + NICHE + 0.05), MUSTARD, bevel=0.03))
    # bills pasted over the niche's back wall
    for i, (x, z, w, h, roll, text, sub, ground) in enumerate(POSTERS):
        up += H.poster(f'ww-bill{i}', i + 1, x, nb - 0.0, z, w, h, PAPER, roll=roll, text=text, sub=sub, ground=ground)

    # =====================================================================
    # Second-floor oriels on curled brackets; ogee cap (left), tower (right)
    # =====================================================================
    o_base = Z2 + 0.3
    for sx in (-1, 1):
        cx = sx * 3.3
        bay, _ = K.bow_window(f'ww-ori{sx}', cx, o_base, ori_w, 2.0, ori_p, MAGENTA, facets=5, cols_per=1, rows=2, roof_mat='copper',
                              stall_mat=ORANGE, cornice_mat=MUSTARD, sill_h=0.5)
        up += bay
        up += H.oriel_base(f'ww-ob{sx}', cx, ori_w, ori_p, 5, o_base, 0.75, VIOLET, pendant_mat=GOLD)
        for k in (-1, 1):
            up.append(H.scroll_bracket(f'ww-obr{sx}{k}', cx + k * 0.9, 0.0, o_base - 0.02, 0.85, 1.25, MUSTARD, t=0.08, b=0.12))
    zt = o_base + 0.5 + 2.0 + 0.24
    # left: ogee copper cap with a gilt ball
    cap = [(zt, 1.0), (zt + 0.22, 0.97), (zt + 0.5, 0.78), (zt + 0.75, 0.45), (zt + 1.0, 0.22), (zt + 1.2, 0.08), (zt + 1.3, 0.0)]
    capo = H.bay_loft('ww-cap', -3.3, ori_w, ori_p, 5, cap, 'copper', grow=0.1)
    capo.location.y = 0.0
    up.append(capo)
    up.append(K.lathe('ww-capball', [(0.0, 0.0), (0.06, 0.02), (0.1, 0.1), (0.06, 0.18), (0.02, 0.22), (0.03, 0.4), (0.0, 0.5)],
                      (-3.3, -0.06, zt + 1.25), GOLD, segs=10))
    # right: crooked octagonal tower rising from the oriel
    tcx, tcy = 3.3, -0.45
    body = K.lathe('ww-tower', [(0.6, zt - 0.4), (1.08, zt - 0.05), (1.12, zt + 0.05), (1.0, zt + 0.2), (1.0, zt + 3.1), (1.14, zt + 3.25),
                                (1.18, zt + 3.4), (1.0, zt + 3.45)], (tcx, tcy, 0), MUSTARD, segs=8)
    body.rotation_euler = (0, 0, math.pi / 8)
    tower.append(body)
    tower.append(K.lathe('ww-tbelt', [(1.03, zt + 1.55), (1.07, zt + 1.6), (1.07, zt + 1.72), (1.03, zt + 1.76)], (tcx, tcy, 0), MAGENTA, segs=8))
    tower[-1].rotation_euler = (0, 0, math.pi / 8)
    spire = K.lathe('ww-spire', [(1.3, zt + 3.4), (1.2, zt + 3.5), (0.9, zt + 3.85), (0.55, zt + 4.9), (0.28, zt + 6.0), (0.1, zt + 7.0), (0.0, zt + 7.5)],
                    (tcx, tcy, 0), EMERALD, segs=8)
    spire.rotation_euler = (0, 0, math.pi / 8)
    tower.append(spire)
    tower.append(K.lathe('ww-tfinial', [(0.0, 0.0), (0.05, 0.03), (0.09, 0.12), (0.04, 0.2), (0.02, 0.6), (0.06, 0.65), (0.0, 0.75)],
                         (tcx, tcy, zt + 7.35), GOLD, segs=8))
    # tower windows on the three street faces (glowing, with mustard glazing bars) and clock-like roundels
    for k, a in enumerate((-math.pi / 2 - math.pi / 4, -math.pi / 2, -math.pi / 2 + math.pi / 4)):
        r = 1.0 * math.cos(math.pi / 8) + 0.01
        px, py = tcx + r * math.cos(a), tcy + r * math.sin(a)
        for nm, (zz, hh, mat_) in {'w': (zt + 1.95, 0.95, 'glow:#ffcf80:1.1'), 'l': (zt + 0.45, 0.85, 'glow:#ffcf80:1.1')}.items():
            pane = K.box(f'ww-tw{nm}{k}', (0.42, 0.03, hh), (px, py, zz + hh / 2), mat_)
            pane.rotation_euler = (0, 0, a + math.pi / 2)
            tower.append(pane)
            for (dz, sz) in ((0, (0.52, 0.07, 0.07)), (hh, (0.52, 0.07, 0.09)), (hh / 2, (0.44, 0.05, 0.035))):
                bar = K.box(f'ww-twb{nm}{k}{dz:.2f}', sz, (px, py, zz + dz), MAGENTA)
                bar.rotation_euler = (0, 0, a + math.pi / 2)
                tower.append(bar)
            for dx in (-0.24, 0.24, 0.0):
                post = K.box(f'ww-twp{nm}{k}{dx}', (0.06 if dx else 0.035, 0.07 if dx else 0.05, hh), (px + dx * math.cos(a + math.pi / 2), py + dx * math.sin(a + math.pi / 2), zz + hh / 2),
                             MAGENTA)
                post.rotation_euler = (0, 0, a + math.pi / 2)
                tower.append(post)

    # =====================================================================
    # Roof: deep slate roof (eaves to the street), bell gable, chimneys
    # =====================================================================
    roof, ridge = K.gable_roof('ww-roof', -hx, hx, -0.05, D, Z3, 40, 'slate-tile', ridge_axis='x', overhang=0.15, rng=rng, gable_mat='brick')
    up += roof
    xroof, xr = K.gable_roof('ww-xroof', -2.45, 2.45, 0.1, 3.6, Z3, 56, 'slate-tile', ridge_axis='y', overhang=0.05, rng=rng, barge_mat=ORANGE)
    up += xroof
    crest = [(x, Z3 + z) for (x, z) in crest_outline()]
    up.append(H.prism_xz('ww-crest', crest, -0.02, 0.32, EMERALD))
    edge = [Vector((x, -0.06, z)) for (x, z) in crest]
    up.append(K.sweep('ww-crest-edge', [(0.0, -0.06), (0.09, -0.06), (0.11, 0.0), (0.09, 0.06), (0.0, 0.06), (0.0, -0.06)], edge, ORANGE,
                      twist_up=Vector((0, -1, 0))))
    up.append(K.box('ww-crest-sill', (5.6, 0.4, 0.2), (0, -0.1, Z3 + 0.06), MUSTARD, bevel=0.02))
    for sx in (-1, 1):
        up.append(H.volute(f'ww-cvol{sx}', sx * 1.52, -0.12, Z3 + 2.05, 0.34, MUSTARD, flip=sx))
        up.append(H.volute(f'ww-cvolb{sx}', sx * 2.42, -0.12, Z3 + 0.55, 0.25, MUSTARD, flip=-sx))
        up.append(K.lathe(f'ww-curn{sx}', [(0.0, 0.0), (0.16, 0.0), (0.16, 0.08), (0.1, 0.12), (0.18, 0.3), (0.14, 0.45), (0.04, 0.55), (0.0, 0.62)],
                          (sx * 2.55, -0.1, Z3 + 0.16), GOLD, segs=10))
    # Catherine-wheel medallion round the game's WWW roundel
    mz = Z3 + 1.95
    ring = K.lathe('ww-medring', [(0.58, 0.0), (0.7, 0.0), (0.72, 0.06), (0.7, 0.12), (0.58, 0.12)], (0, -0.04, mz), GOLD, segs=28)
    ring.rotation_euler = (math.pi / 2, 0, 0)
    up.append(ring)
    for k in range(12):
        a = 2 * math.pi * k / 12
        sp = K.box(f'ww-medray{k}', (0.28, 0.06, 0.07), (0.88 * math.cos(a), -0.06, mz + 0.88 * math.sin(a)), MAGENTA, bevel=0.02)
        sp.rotation_euler = (0, -a, 0)
        up.append(sp)
    K.empty('medal.0', (0, -0.15, mz), {'radius': 0.56})
    H.points_anchor('marquee.1', H.resample([Vector((x, -0.2, z + 0.12)) for (x, z) in crest[3:-3]], 0.24))
    # chimneys: tall, leaning away from each other
    for sx, y, h in ((-1, 5.6, 5.4), (1, 6.4, 4.6)):
        ch = K.chimney(f'ww-ch{sx}', sx * (hx - 0.45), y, Z3 + 1.0, 0.7, 0.55, h, pots=3, rng=rng)
        for o in ch:
            if o.type == 'MESH':
                o.rotation_euler = (0.03, sx * 0.05, 0)
        up += ch

    # shift the whole jettied upper house forward
    for o in K.bpy.data.objects:
        if o not in pre_up:
            o.location.y -= J
    for (e, pts) in H._POINT_ANCHORS:
        if e not in pre_up:
            for p in pts:
                p.y -= J
    objs += up

    # crooked tower, then the whole upper house leans forward and to the right
    K.deform(tower, K.lean_fn(zt, zt + 7.5, 0.38, -0.22))
    lean = K.lean_fn(G, Z3 + 6, 0.2, -0.28, bulge=0.05, width=W)
    K.deform([o for o in K.bpy.context.scene.objects], lean)
    H.finish_points(lean)
