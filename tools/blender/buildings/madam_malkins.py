"""Madam Malkin's — robes for all occasions, in refined Regency dress (original design).

Ground floor: a mauve shopfront with two bow windows (the game dresses them with robed
dress forms and swagged drapes) either side of a columned doorcase, a deep plum fascia.
Above: rose stucco with a two-storey segmental bow front at the centre: three tall sashes
per floor, a wrought-iron balcony with hoop-pattern railings wrapping round it, and a
concave copper "tent" canopy on slender iron columns. Pedimented side windows with flower
boxes, a full cornice and balustraded parapet with urns, a shallow slate roof behind and
stuccoed chimneys at both party walls.
"""
import math
import random

import bmesh

from mathutils import Matrix, Vector

import dakit as K
import herokit_b as H
from dakit import Opening

W, D = 6.4, 8.0
hx = W / 2
G = 4.2
S1, S2 = 3.3, 2.9
Z1, Z2 = G, G + S1
Z3 = Z2 + S2         # 10.4
FLOOR = 0.16
DOOR_W, DOOR_H, TRANSOM = 1.3, 2.3, 0.4
BAY_X, BAY_W, BAY_SILL, BAY_H, BAY_P = 1.99, 1.86, 0.66, 2.3, 0.48
BOW_W, BOW_P = 3.6, 0.62      # the upper bow front
SIDE_X = 2.62

MAUVE = 'tint:paint-cream:#d6a2c8'
PLUM = 'paint-plum'
STUCCO = 'tint:plaster:#f0c8dc'
TRIM = 'tint:plaster:#fff4f8'
GOLD = 'brass'
IRON = 'iron'
ROOM = 'interior:#ffd2c0'


def facet_xf(a, b):
    """Matrix taking a local wall (along +X, front on y = 0, outward −Y) onto plan facet a → b."""
    ang = math.atan2(b[1] - a[1], b[0] - a[0])
    mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    return Matrix.Translation((mid[0], mid[1], 0)) @ Matrix.Rotation(ang, 4, 'Z'), math.hypot(b[0] - a[0], b[1] - a[1])


def place(objs, m):
    K.deform(objs, lambda p: m @ p)


def build():
    rng = random.Random('madam-malkins')
    objs = []

    # ---- Ground storey -------------------------------------------------------------------
    door_hole = FLOOR + DOOR_H + TRANSOM + 0.04
    openings = [Opening(0.0, 0.0, DOOR_W + 0.04, door_hole)]
    for sx in (-1, 1):
        openings.append(Opening(sx * BAY_X, BAY_SILL - 0.04, BAY_W - 0.12, BAY_H + 0.1))
    objs.append(K.wall('mk-g', W, G, 0.3, MAUVE, openings=openings))
    objs.append(K.sweep('mk-plinth', K.PROFILE['plinth'], [Vector((-hx, 0, 0)), Vector((hx, 0, 0))], 'sandstone'))
    for sx in (-1, 1):
        px = sx * (hx - 0.14)
        objs.append(K.box(f'mk-pil{sx}', (0.26, 0.1, 3.0), (px, -0.05, 0.35 + 1.5), MAUVE, bevel=0.015))
        for k in (-1, 0, 1):
            objs.append(K.box(f'mk-flute{sx}{k}', (0.03, 0.02, 2.7), (px + k * 0.065, -0.105, 0.5 + 1.35), TRIM))
        objs.append(K.box(f'mk-pilc{sx}', (0.32, 0.14, 0.14), (px, -0.07, 3.42), GOLD, bevel=0.02))
        objs.append(K.corbel(f'mk-console{sx}', Vector((px, 0.0, G - 0.02)), 0.26, 0.6, PLUM, thick=0.2))
    for i, sx in enumerate((-1, 1)):
        bay, info = K.bow_window(f'mk-bay{sx}', sx * BAY_X, 0.0, BAY_W, BAY_H, BAY_P, PLUM, facets=5, cols_per=1, rows=3, roof_mat='copper',
                                 stall_mat=MAUVE, cornice_mat=TRIM, sill_h=BAY_SILL)
        objs += bay
        K.empty(f'display.{i}', (sx * BAY_X, 0.06, BAY_SILL), {'halfWidth': info['halfWidth'], 'depth': info['depth'], 'interiorDepth': 1.45,
                                                              'height': BAY_H, 'theme': 'robes', 'glow': '#ffd8b8'})
    # Regency doorcase: two slim columns, entablature, a gilt patera
    for sx in (-1, 1):
        objs.append(K.lathe(f'mk-col{sx}', [(0.11, 0), (0.11, 0.12), (0.085, 0.18), (0.075, 0.3), (0.062, door_hole - 0.1), (0.09, door_hole - 0.02),
                                             (0.1, door_hole + 0.04)], (sx * 0.86, -0.11, 0.0), TRIM, segs=12))
    objs.append(K.box('mk-entab', (2.06, 0.26, 0.24), (0, -0.1, door_hole + 0.16), TRIM, bevel=0.02))
    objs.append(K.sweep('mk-entab-c', K.PROFILE['string'], [Vector((-1.06, -0.13, door_hole + 0.28)), Vector((1.06, -0.13, door_hole + 0.28))], TRIM))
    objs.append(K.cylinder('mk-patera', 0.09, 0.03, (0, -0.24, door_hole + 0.16), GOLD, segs=12, rot=(math.pi / 2, 0, 0)))
    K.empty('door.0', (0.0, 0.0, 0.0), {'width': DOOR_W, 'height': DOOR_H, 'floor': FLOOR, 'transom': TRANSOM, 'openable': True,
                                         'glazed': True, 'fanlight': True, 'leaf': PLUM})
    # fascia
    fz, fh, fw = 3.82, 0.5, W - 0.8
    objs.append(K.box('mk-fascia', (fw + 0.1, 0.1, fh + 0.12), (0, -0.06, fz), PLUM, bevel=0.015))
    frame = [Vector((-fw / 2, -0.11, fz - fh / 2)), Vector((fw / 2, -0.11, fz - fh / 2)), Vector((fw / 2, -0.11, fz + fh / 2)),
             Vector((-fw / 2, -0.11, fz + fh / 2)), Vector((-fw / 2, -0.11, fz - fh / 2))]
    objs.append(K.sweep('mk-fframe', [(0, 0), (0.025, 0), (0.035, 0.02), (0.035, 0.045), (0, 0.045)], frame, GOLD))
    K.empty('fascia.0', (0, -0.12, fz), {'width': fw - 0.12, 'height': fh - 0.08})
    objs.append(K.sweep('mk-cornice', K.PROFILE['fascia_top'], [Vector((-hx - 0.02, 0, G - 0.12)), Vector((hx + 0.02, 0, G - 0.12))], TRIM))

    # ---- Upper storeys: flat stucco either side of the bow ------------------------------------
    up = []
    bx = BOW_W / 2
    for sx in (-1, 1):
        x0 = -hx if sx < 0 else bx
        w1 = Opening(sx * SIDE_X, 0.85, 0.82, 1.95)
        w2 = Opening(sx * SIDE_X, 0.7, 0.78, 1.45)
        up.append(K.wall(f'mk-s1{sx}', hx - bx, S1, 0.3, STUCCO, openings=[w1], base=Z1, x0=x0))
        up.append(K.wall(f'mk-s2{sx}', hx - bx, S2, 0.3, STUCCO, openings=[w2], base=Z2, x0=x0))
        up += K.window_joinery(f'mk-w1{sx}', w1, 'paint-cream', base=Z1, cols=2, rows=3, sill_mat=TRIM, recess=0.1, architrave_mat=TRIM)
        up += K.window_joinery(f'mk-w2{sx}', w2, 'paint-cream', base=Z2, cols=2, rows=3, sill_mat=TRIM, recess=0.1, architrave_mat=TRIM)
        up.append(K.box(f'mk-room1{sx}', (1.0, 1.2, 2.2), (sx * SIDE_X, 0.3 + 0.6, Z1 + 0.85 + 1.0), ROOM))
        up.append(K.box(f'mk-room2{sx}', (1.0, 1.2, 1.7), (sx * SIDE_X, 0.3 + 0.6, Z2 + 0.7 + 0.75), ROOM))
        # triangular pediment on consoles over the first-floor window
        pz = Z1 + 0.85 + 1.95 + 0.14
        up.append(H.prism_xz(f'mk-ped{sx}', [(sx * SIDE_X - 0.6, pz), (sx * SIDE_X + 0.6, pz), (sx * SIDE_X, pz + 0.36)], -0.14, 0.0, TRIM))
        up.append(K.box(f'mk-pedb{sx}', (1.22, 0.16, 0.08), (sx * SIDE_X, -0.08, pz - 0.04), TRIM, bevel=0.01))
        for k in (-1, 1):
            up.append(K.corbel(f'mk-pcons{sx}{k}', Vector((sx * SIDE_X + k * 0.52, 0.0, pz - 0.08)), 0.14, 0.32, TRIM, thick=0.1))
        K.empty(f'wbox.{0 if sx < 0 else 1}', (sx * SIDE_X, -0.02, Z1 + 0.85 - 0.12), {'width': 1.0})
        # rusticated quoins at the party walls
        for k in range(9):
            z = Z1 + 0.15 + k * 0.68
            up.append(K.box(f'mk-quoin{sx}{k}', (0.42 if k % 2 else 0.3, 0.05, 0.3), (sx * (hx - (0.21 if k % 2 else 0.15)), -0.025, z), TRIM, bevel=0.02))
    up.append(K.sweep('mk-band', K.PROFILE['string'], [Vector((-hx - 0.02, 0, Z2 - 0.08)), Vector((-bx, 0, Z2 - 0.08))], TRIM))
    up.append(K.sweep('mk-band2', K.PROFILE['string'], [Vector((bx, 0, Z2 - 0.08)), Vector((hx + 0.02, 0, Z2 - 0.08))], TRIM))

    # ---- The bow front: five stucco facets, sashes in the three front ones ---------------------
    plan = H.bay_plan(0.0, BOW_W, BOW_P, 5)
    for i in range(5):
        a, b = plan[i], plan[i + 1]
        m, fwid = facet_xf(a, b)
        part = []
        for (zb, hh, wo, oz, oh) in ((Z1, S1, 0.62, 0.55, 2.3), (Z2, S2, 0.58, 0.55, 1.75)):
            if 0 < i < 4:
                o = Opening(0.0, oz, wo, oh)
                part.append(K.wall(f'mk-bow{i}-{zb:.0f}', fwid + 0.02, hh, 0.22, STUCCO, openings=[o], base=zb))
                part += K.window_joinery(f'mk-bw{i}-{zb:.0f}', o, 'paint-cream', base=zb, cols=2, rows=3 if hh > 3 else 2, sill_mat=TRIM, recess=0.08,
                                         architrave_mat=TRIM)
                part.append(K.box(f'mk-bwroom{i}-{zb:.0f}', (wo + 0.2, 0.8, oh + 0.2), (0, 0.22 + 0.4, zb + oz + oh / 2), ROOM))
            else:
                part.append(K.wall(f'mk-bow{i}-{zb:.0f}', fwid + 0.02, hh, 0.22, STUCCO, base=zb))
                part.append(K.box(f'mk-bpanel{i}-{zb:.0f}', (fwid - 0.2, 0.03, hh - 0.9), (0, -0.015, zb + hh / 2), TRIM, bevel=0.01))
        place(part, m)
        up += part
    # string course and crowning cornice round the bow + across the whole front
    up.append(H.bay_loft('mk-bowband', 0.0, BOW_W, BOW_P, 5, [(Z2 - 0.13, 1.0), (Z2 - 0.03, 1.0)], TRIM, grow=0.06))
    up.append(H.bay_loft('mk-bowcorn1', 0.0, BOW_W, BOW_P, 5, [(Z3 - 0.24, 1.0), (Z3 - 0.1, 1.0)], TRIM, grow=0.05))
    up.append(H.bay_loft('mk-bowcorn2', 0.0, BOW_W, BOW_P, 5, [(Z3 - 0.1, 1.0), (Z3 + 0.04, 1.0)], TRIM, grow=0.16))
    for sx in (-1, 1):
        up.append(K.sweep(f'mk-corn{sx}', K.PROFILE['cornice'], [Vector((sx * (hx + 0.02), 0, Z3 - 0.2)), Vector((sx * bx, 0, Z3 - 0.2))][::-sx], TRIM))

    # ---- Wrought-iron balcony round the bow, concave copper tent canopy on iron columns ----------
    bal = H.bay_plan(0.0, BOW_W + 0.9, BOW_P + 0.42, 5)
    bal = [(-2.3, 0.0)] + bal + [(2.3, 0.0)]
    bz = Z1 + 0.06
    STONE = 'sandstone'
    bm = bmesh.new()
    top = [bm.verts.new((x, y, bz + 0.08)) for (x, y) in bal]
    bot = [bm.verts.new((x, y, bz - 0.06)) for (x, y) in bal]
    bm.faces.new(top)
    bm.faces.new(list(reversed(bot)))
    for i in range(len(bal) - 1):
        bm.faces.new((bot[i], bot[i + 1], top[i + 1], top[i]))
    bm.faces.new((bot[-1], bot[0], top[0], top[-1]))
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    up.append(K.new_obj('mk-balslab', bm, STONE))
    rail = [Vector((x, y + (0.04 if abs(y) < 1e-6 else 0.06), bz)) for (x, y) in bal]
    up.append(K.tube('mk-rail', [p + Vector((0, 0, 0.98)) for p in rail], 0.025, IRON, segs=6))
    up.append(K.tube('mk-rail2', [p + Vector((0, 0, 0.16)) for p in rail], 0.016, IRON, segs=5))
    up.append(K.tube('mk-railg', [p + Vector((0, 0, 1.02)) for p in rail], 0.012, GOLD, segs=5))
    pts = H.resample(rail, 0.22)
    for k, p in enumerate(pts):
        up.append(K.cylinder(f'mk-bal{k}', 0.011, 0.82, (p.x, p.y, bz + 0.57), IRON, segs=5))
        if k + 1 < len(pts):
            q = (p + pts[k + 1]) / 2
            hoop = H.ring(f'mk-hoop{k}', 0, 0, 0, 0.085, 0.009, IRON, segs=10, sides=4)
            d = pts[k + 1] - p
            hoop.rotation_euler = (0, 0, math.atan2(d.y, d.x))
            hoop.location = (q.x, q.y, bz + 0.62)
            up.append(hoop)
    # canopy
    cz0, cz1 = Z2 - 0.25, Z2 - 0.9
    rings = [(cz0, 1.0)]
    for k in range(1, 6):
        t = k / 5
        rings.append((cz0 + (cz1 - cz0) * (1 - (1 - t) ** 2), 1.0 + 0.62 * t))
    hood = H.bay_loft('mk-hood', 0.0, BOW_W, BOW_P, 5, list(reversed(rings)), 'copper', grow=0.04, cap=False)
    H.orient(hood, up=True)
    up.append(hood)
    hood_in = H.bay_loft('mk-hood-in', 0.0, BOW_W, BOW_P, 5, rings, 'paint-cream', grow=0.02, cap=False)
    H.orient(hood_in, up=False)
    up.append(hood_in)
    edge = [Vector((x * 1.62, y * 1.62 - 0.02, cz1 - 0.01)) for (x, y) in H.bay_plan(0.0, BOW_W + 0.08, BOW_P + 0.04, 5)]
    up.append(K.tube('mk-hood-edge', edge, 0.03, GOLD, segs=6))
    for k in range(1, 5):
        p = edge[k] if k < len(edge) else edge[-1]
        up.append(K.cylinder(f'mk-hcol{k}', 0.03, cz1 - bz, (p.x * 0.97, p.y * 0.97, (bz + cz1) / 2), IRON, segs=8))
        up.append(K.lathe(f'mk-hcap{k}', [(0.0, 0.0), (0.06, 0.0), (0.04, 0.08), (0.0, 0.1)], (p.x * 0.97, p.y * 0.97, cz1 - 0.12), GOLD, segs=8))
    # picture lamps under the balcony lighting the fascia
    for x in (-1.6, 0.0, 1.6):
        up.append(K.lathe(f'mk-plamp{x}', [(0.0, 0.0), (0.09, 0.0), (0.06, 0.06), (0.0, 0.08)], (x, -0.62, bz - 0.2), GOLD, segs=10))
        up.append(K.cylinder(f'mk-plampg{x}', 0.04, 0.05, (x, -0.62, bz - 0.22), 'glow:#ffd9a0:2.6', segs=8))
        up.append(K.cylinder(f'mk-plampr{x}', 0.012, 0.16, (x, -0.62, bz - 0.12), GOLD, segs=5))

    # ---- Parapet: balustrade with urns, slate roof, chimneys ------------------------------------
    pz = Z3 + 0.04
    up.append(K.box('mk-pplinth', (W + 0.04, 0.34, 0.18), (0, 0.1, pz + 0.09), TRIM, bevel=0.015))
    up.append(K.box('mk-prail', (W + 0.06, 0.36, 0.12), (0, 0.1, pz + 0.86), TRIM, bevel=0.02))
    for k in range(26):
        x = -hx + 0.25 + k * (W - 0.5) / 25
        if abs(abs(x) - 0.0) < 0.35:
            continue
        up.append(K.lathe(f'mk-bal-{k}', [(0.07, 0), (0.07, 0.06), (0.05, 0.12), (0.08, 0.3), (0.06, 0.44), (0.035, 0.52), (0.05, 0.56), (0.06, 0.62),
                                           (0.0, 0.62)], (x, 0.1, pz + 0.18), TRIM, segs=8))
    up.append(K.box('mk-ppanel', (0.9, 0.34, 0.7), (0, 0.1, pz + 0.53), TRIM, bevel=0.02))
    up.append(H.ring('mk-ppanel-wreath', 0, -0.08, pz + 0.53, 0.2, 0.035, GOLD, segs=16, sides=5))
    for sx in (-1, 0, 1):
        up.append(K.lathe(f'mk-urn{sx}', [(0.0, 0.0), (0.12, 0.0), (0.12, 0.05), (0.06, 0.1), (0.07, 0.15), (0.18, 0.3), (0.16, 0.42), (0.09, 0.48),
                                           (0.11, 0.52), (0.04, 0.58), (0.03, 0.66), (0.0, 0.7)], (sx * (hx - 0.2) if sx else 0, 0.1, pz + 0.92 + (0.1 if sx == 0 else 0)),
                          GOLD if sx == 0 else TRIM, segs=12))
    roof, ridge = K.gable_roof('mk-roof', -hx, hx, 0.3, D, Z3 + 0.2, 32, 'slate-tile', ridge_axis='x', overhang=0.05, rng=rng, gable_mat='brick')
    up += roof
    for sx, y in ((-1, 3.6), (1, 4.6)):
        up += K.chimney(f'mk-ch{sx}', sx * (hx - 0.4), y, Z3, 0.62, 0.9, 3.4, material=STUCCO, pots=3, cap_mat=TRIM, rng=rng)
    up.append(K.box('mk-roomtop', (BOW_W - 0.3, 0.5, 0.1), (0, -0.2, Z3 - 0.06), 'lead'))

    objs += H.side_walls('mk-party', W, [(0.0, 0.0), (0.0, Z3 + 0.2), (D, Z3 + 0.2), (D, 0.0)], 'brick')
    objs.append(K.box('mk-back', (W, 0.3, Z3 + 0.2), (0, D - 0.15, (Z3 + 0.2) / 2), 'brick'))
    K.empty('sign.0', (hx - 0.18, -0.02, Z1 + 0.42))
    objs += up

    lean = K.lean_fn(G, Z3 + 4, 0.1, -0.1, bulge=0.025, width=W)
    K.deform([o for o in K.bpy.context.scene.objects], lean)
