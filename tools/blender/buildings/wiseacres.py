"""Wiseacre's Wizarding Equipment — the instrument maker's house (original design).

Ground floor: an emerald shopfront with one great window glazed in brass bars (lower lights
tall, a frieze of small panes above) beside a panelled door, under a gilt-lettered fascia.
Above: rose-red brick with stone bands. On the left corner an octagonal observatory turret
springs from a corbelled stone base, rises past the eaves and is capped by a verdigris copper
dome with an open observing slit and a brass telescope poking out, crowned by a small armillary
finial. The slate roof carries a dormer whose leaded balcony holds a telescope on a tripod.
"""
import math
import random

from mathutils import Vector

import dakit as K
import herokit_a as H
from dakit import Opening

W = 6.6
D = 8.0
hx = W / 2
FLOOR = 0.32
G = 4.1
Z2 = G + 3.1       # 7.2
Z3 = Z2 + 2.8      # 10.0 eaves
DOOR_X, DOOR_W, DOOR_H = 2.27, 1.0, 2.29
WIN_X0, WIN_X1 = -3.06, 1.3
SILL = FLOOR + 0.5
WIN_TOP = 3.3
PITCH = 35.0
TX, TY, TA = -2.38, -0.42, 0.88     # turret centre and apothem
TZ0, TZ1 = 4.55, 10.9               # turret shaft

GREEN = 'paint-emerald'
ROSE = 'tint:brick:#f4b0a0'
STONE = 'sandstone'
GOLD = 'brass'
COPPER = 'tint:copper:#9fd8c0'


def build():
    with H.lite():
        _build()


def _build():
    rng = random.Random('wiseacres')
    objs = []
    cx, ww = (WIN_X0 + WIN_X1) / 2, WIN_X1 - WIN_X0

    # ================= Ground storey =================
    door_top = FLOOR + DOOR_H + 0.4
    win = Opening(cx, SILL, ww, WIN_TOP - SILL)
    objs.append(K.wall('wa-g', W, G, 0.3, GREEN, openings=[Opening(DOOR_X, 0, DOOR_W + 0.04, door_top + 0.04), win]))
    objs.append(K.sweep('wa-plinth', K.PROFILE['plinth'], [Vector((-hx, 0, 0)), Vector((hx, 0, 0))], 'granite'))
    # window: emerald frame, brass bars, a transom of small panes
    objs += H.window('wa-win', win, 0.0, GREEN, cols=1, rows=1, sill=False, recess=0.08, frame=0.09)
    tz = WIN_TOP - 0.55
    objs.append(K.box('wa-transom', (ww - 0.1, 0.07, 0.08), (cx, 0.1, tz), GREEN, bevel=0.012))
    for k in range(1, 6):
        x = WIN_X0 + 0.05 + (ww - 0.1) * k / 6
        objs.append(K.box(f'wa-mull{k}', (0.06, 0.07, WIN_TOP - SILL - 0.14), (x, 0.1, (SILL + WIN_TOP) / 2), GREEN, bevel=0.012))
    for k in range(1, 18):
        x = WIN_X0 + 0.05 + (ww - 0.1) * k / 18
        if k % 3:
            objs.append(K.box(f'wa-tb{k}', (0.022, 0.03, 0.47), (x, 0.09, tz + 0.27), GOLD))
    for z in (SILL + 0.55, SILL + 1.1):
        objs.append(K.box(f'wa-hb{z:.2f}', (ww - 0.16, 0.03, 0.022), (cx, 0.09, z), GOLD))
    # stallboard with brass-studded panels and a stone sill
    objs.append(K.box('wa-sill', (ww + 0.2, 0.26, 0.08), (cx, -0.06, SILL - 0.04), STONE, bevel=0.02))
    for k in range(4):
        x = WIN_X0 + ww * (k + 0.5) / 4
        objs.append(K.box(f'wa-stp{k}', (ww / 4 - 0.2, 0.04, SILL - 0.42), (x, -0.02, 0.21 + (SILL - 0.42) / 2 + 0.06), GREEN, bevel=0.015))
        objs.append(K.cylinder(f'wa-stud{k}', 0.035, 0.03, (x, -0.05, 0.27 + (SILL - 0.42) / 2), GOLD, segs=8, rot=(math.pi / 2, 0, 0)))
    K.empty('display.0', (cx, 0.12, SILL), {'halfWidth': round(ww / 2 - 0.15, 3), 'depth': 0.0, 'interiorDepth': 1.5,
                                            'height': round(WIN_TOP - SILL, 3), 'theme': 'curios', 'glow': '#ffc27a'})
    K.empty('door.0', (DOOR_X, 0, 0), {'width': DOOR_W, 'height': DOOR_H, 'floor': FLOOR, 'transom': 0.4, 'openable': False,
                                       'glazed': True, 'fanlight': True, 'leaf': 'paint-emerald', 'glow': '#ffc27a'})
    # pilasters (end and between window and door) and the fascia
    for px, pw in ((-hx + 0.13, 0.26), (1.38, 0.16), (hx - 0.11, 0.22)):
        objs.append(K.box(f'wa-pil{px:.2f}', (pw, 0.1, G - 0.75), (px, -0.05, (G - 0.75) / 2), GREEN, bevel=0.015))
        objs.append(K.box(f'wa-pilb{px:.2f}', (pw + 0.06, 0.14, 0.4), (px, -0.07, 0.2), 'granite', bevel=0.02))
        objs.append(K.box(f'wa-pilc{px:.2f}', (pw + 0.08, 0.16, 0.12), (px, -0.08, G - 0.78), GOLD, bevel=0.02))
    fz0, fz1 = G - 0.68, G - 0.16
    objs.append(K.box('wa-fascia', (W - 0.3, 0.1, fz1 - fz0 + 0.06), (0, -0.05, (fz0 + fz1) / 2), GREEN, bevel=0.015))
    fw = W - 0.62
    objs.append(K.sweep('wa-fframe', [(0, 0), (0.02, 0), (0.03, 0.02), (0.03, 0.04), (0, 0.04)],
                        [Vector((-fw / 2, -0.1, fz0 + 0.03)), Vector((fw / 2, -0.1, fz0 + 0.03)), Vector((fw / 2, -0.1, fz1 - 0.03)),
                         Vector((-fw / 2, -0.1, fz1 - 0.03)), Vector((-fw / 2, -0.1, fz0 + 0.03))], GOLD))
    K.empty('fascia.0', (0, -0.105, (fz0 + fz1) / 2), {'width': round(fw - 0.12, 3), 'height': round(fz1 - fz0 - 0.1, 3)})
    objs.append(K.sweep('wa-cornice', K.PROFILE['fascia_top'], [Vector((-hx - 0.03, -0.02, G - 0.16)), Vector((hx + 0.03, -0.02, G - 0.16))], GREEN))
    # gilded star-and-crescent roundels on the consoles
    for sx in (-1, 1):
        objs.append(K.corbel(f'wa-cons{sx}', Vector((sx * (hx - 0.13), -0.1, G - 0.06)), 0.2, 0.6, GREEN, thick=0.22))
        objs.append(K.cylinder(f'wa-roundel{sx}', 0.08, 0.03, (sx * (hx - 0.13), -0.31, G - 0.24), GOLD, segs=12, rot=(math.pi / 2, 0, 0)))

    # ================= Upper storeys: rose brick =================
    w1 = [Opening(-0.15, G + 0.75, 1.15, 1.75, arch='segmental', rise=0.2), Opening(2.0, G + 0.75, 1.15, 1.75, arch='segmental', rise=0.2)]
    w2 = [Opening(-0.15, Z2 + 0.6, 1.05, 1.5), Opening(2.0, Z2 + 0.6, 1.05, 1.5)]
    objs.append(K.wall('wa-up', W, Z3 - G, 0.3, ROSE, openings=[Opening(o.x, o.z - G, o.w, o.h, o.arch, o.rise) for o in w1 + w2], base=G))
    for i, o in enumerate(w1):
        objs += H.window(f'wa-w1{i}', o, 0.0, GREEN, cols=2, rows=3, sill_mat=STONE, architrave_mat=STONE, recess=0.12)
        objs.append(K.box(f'wa-w1k{i}', (0.18, 0.08, 0.28), (o.x, -0.03, o.z + o.h + 0.06), STONE, bevel=0.015))
    for i, o in enumerate(w2):
        objs += H.window(f'wa-w2{i}', o, 0.0, GREEN, cols=2, rows=3, sill_mat=STONE, lintel_mat=STONE, keystone=True, recess=0.12)
    # little iron balconette on the right first-floor window
    objs += H.balustrade('wa-bal', (1.35, -0.3), (2.65, -0.3), G + 0.62, 0.5, 'iron', step=0.11, r=0.01)
    objs.append(K.box('wa-balf', (1.4, 0.34, 0.08), (2.0, -0.15, G + 0.6), STONE, bevel=0.02))
    objs.append(K.sweep('wa-band1', K.PROFILE['string'], [Vector((-hx, 0, Z2 - 0.06)), Vector((hx, 0, Z2 - 0.06))], STONE))
    objs.append(K.sweep('wa-band0', [(0, 0), (0.05, 0), (0.05, 0.12), (0, 0.12)], [Vector((-hx, 0, G + 0.02)), Vector((hx, 0, G + 0.02))], STONE))
    # eaves cornice on carved modillions
    objs.append(K.sweep('wa-eaves', K.PROFILE['cornice'], [Vector((-hx - 0.02, 0, Z3 - 0.22)), Vector((hx + 0.02, 0, Z3 - 0.22))], STONE))
    for k in range(11):
        x = -1.35 + k * 0.45
        objs.append(K.corbel(f'wa-mod{k}', Vector((x, 0, Z3 - 0.24)), 0.16, 0.2, STONE, thick=0.08))

    # ================= Observatory turret =================
    plan = H.octagon(TX, TY, TA)
    # corbelled base: stepped stone rings shrinking to a pendant
    for i in range(4):
        objs.append(H.prism(f'wa-tb{i}', H.poly_offset(plan, -0.16 * i - (0.0 if i == 0 else 0.05)), TZ0 - 0.14 * (i + 1), TZ0 - 0.14 * i, STONE, bevel=0.012))
    objs.append(K.lathe('wa-tdrop', [(0.0, -0.5), (0.06, -0.45), (0.12, -0.3), (0.08, -0.15), (0.22, 0.0), (0.0, 0.0)],
                        (TX, TY, TZ0 - 0.56), STONE, segs=8))
    # faces: brick, with real windows on the three street faces at each level
    side = 2 * TA * math.tan(math.pi / 8)
    levels = [(TZ0, Z2 - 0.1, 1.45, 'segmental'), (Z2 - 0.1, TZ1, 1.35, 'round')]
    for k in range(-3, 4):
        phi = k * math.pi / 4
        local = []
        ops = []
        for li, (za, zb, wh, arch) in enumerate(levels):
            if abs(k) <= 1:
                o = Opening(0, za + 0.55 + (0.0 if li == 0 else 0.15), 0.44, wh, arch=arch, rise=0.08)
                ops.append(o)
        local.append(K.wall(f'wa-tf{k}', side + 0.02, TZ1 - TZ0, 0.22, ROSE, openings=[Opening(o.x, o.z - TZ0, o.w, o.h, o.arch, o.rise) for o in ops], base=TZ0))
        for j, o in enumerate(ops):
            local += H.window(f'wa-tw{k}{j}', o, 0.0, GREEN, cols=1, rows=3, sill_mat=STONE, recess=0.08, frame=0.05)
        # stone bands at the floor lines
        for zb in (Z2 - 0.12, TZ1 - 0.02):
            local.append(K.box(f'wa-tband{k}{zb:.1f}', (side + 0.08, 0.1, 0.12), (0, -0.03, zb), STONE, bevel=0.01))
        H.place(local, (TX, TY, 0), phi, TA)
        objs += local
    # cornice and drum, the copper dome, observing slit and telescope
    objs.append(H.prism('wa-tcor1', H.poly_offset(plan, 0.08), TZ1, TZ1 + 0.1, STONE, bevel=0.015))
    objs.append(H.prism('wa-tcor2', H.poly_offset(plan, 0.16), TZ1 + 0.1, TZ1 + 0.22, STONE, bevel=0.015))
    dz = TZ1 + 0.22
    dm = H.dome('wa-dome', (TX, TY, dz), TA * 1.05, COPPER, h=1.05, segs=16, rings=8)
    objs.append(dm)
    # copper ribs
    for k in range(8):
        a = math.pi / 8 + k * math.pi / 4
        pts = [Vector((TX + math.sin(a) * TA * 1.07 * math.cos(t * math.pi / 2), TY - math.cos(a) * TA * 1.07 * math.cos(t * math.pi / 2),
                       dz + 1.07 * math.sin(t * math.pi / 2))) for t in [i / 6 for i in range(6)]]
        objs.append(K.tube(f'wa-rib{k}', pts, 0.025, COPPER, segs=4))
    # slit: two dark shutters' gap facing the street, slightly turned
    sa = -0.25
    for i in range(6):
        t0 = i / 6
        a0 = t0 * math.pi / 2 * 0.92
        p = Vector((TX + math.sin(sa) * TA * 1.06 * math.cos(a0), TY - math.cos(sa) * TA * 1.06 * math.cos(a0), dz + 1.06 * math.sin(a0)))
        s = K.box(f'wa-slit{i}', (0.32, 0.05, 0.3), p, 'interior:#40281a')
        s.rotation_euler = (-(a0), 0, sa)
        objs.append(s)
    # the telescope: tapering brass tube with rings and an eyepiece
    tel_base = Vector((TX + math.sin(sa) * 0.55, TY - math.cos(sa) * 0.55, dz + 0.7))
    tel_dir = Vector((math.sin(sa) * 0.75, -math.cos(sa) * 0.75, 0.66)).normalized()
    tel = K.cylinder('wa-tel', 0.09, 1.5, tel_base + tel_dir * 0.75, GOLD, segs=12, r2=0.12)
    tel.rotation_euler = tel_dir.to_track_quat('Z', 'Y').to_euler()
    objs.append(tel)
    for j, tt in enumerate((0.3, 0.9, 1.45)):
        rr = K.cylinder(f'wa-telr{j}', 0.1 + 0.02 * tt, 0.05, tel_base + tel_dir * tt, GOLD, segs=12)
        rr.rotation_euler = tel.rotation_euler
        objs.append(rr)
    objs.append(K.cylinder('wa-tel-lens', 0.11, 0.01, tel_base + tel_dir * 1.5, 'glow:#bfe8ff:1.5', segs=12))
    objs[-1].rotation_euler = tel.rotation_euler
    # lantern and armillary finial on the dome
    top = dz + 1.05
    objs.append(K.lathe('wa-lantern', [(0.22, 0), (0.24, 0.05), (0.16, 0.12), (0.14, 0.4), (0.2, 0.45), (0.12, 0.55), (0.04, 0.62), (0.0, 0.65)],
                        (TX, TY, top - 0.05), COPPER, segs=8))
    ac = Vector((TX, TY, top + 0.95))
    objs.append(K.cylinder('wa-armstem', 0.022, 0.5, (TX, TY, top + 0.62), GOLD, segs=6))
    objs.append(H.torus('wa-arm1', ac, 0.28, 0.014, GOLD, rot=(math.pi / 2, 0, 0.3)))
    objs.append(H.torus('wa-arm2', ac, 0.27, 0.014, GOLD, rot=(math.pi / 2, 0, 1.87)))
    objs.append(H.torus('wa-arm3', ac, 0.26, 0.018, GOLD, rot=(0.41, 0, 0)))
    objs.append(K.lathe('wa-armorb', [(0.0, -0.08), (0.06, -0.06), (0.08, 0.0), (0.06, 0.06), (0.0, 0.08)], ac, 'glow:#ffcf80:2.2', segs=10))
    objs.append(K.cylinder('wa-armaxis', 0.01, 0.75, ac, GOLD, segs=5, rot=(0.41, 0, 0)))

    # ================= Party walls, back, roof, dormer, chimneys =================
    t = math.tan(math.radians(PITCH))
    ridge = Z3 + (D / 2) * t
    for sx in (-1, 1):
        objs.append(H.side_wall(f'wa-party{sx}', sx * hx, -sx * 0.3, [(0, 0), (D, 0), (D, Z3), (D / 2, ridge), (0, Z3)], 'brick'))
    objs.append(K.box('wa-back', (W, 0.3, Z3), (0, D - 0.15, Z3 / 2), 'brick'))
    for sy in (-1, 1):
        ye = 0.0 if sy < 0 else D
        ea, eb = Vector((-hx - 0.04, ye + sy * 0.32, Z3 - 0.32 * t)), Vector((hx + 0.04, ye + sy * 0.32, Z3 - 0.32 * t))
        ra, rb = Vector((-hx - 0.04, D / 2, ridge)), Vector((hx + 0.04, D / 2, ridge))
        objs.append(H.slab(f'wa-deck{sy}', [ea, eb, rb, ra], 0.06, 'oak', normal=Vector((0, 0, -1))))
        objs += H.tile_courses(f'wa-tiles{sy}', ea, eb, ra, rb, 'slate-tile', course=0.22, rng=rng)
    objs.append(K.cylinder('wa-ridge', 0.08, W + 0.1, (0, D / 2, ridge + 0.05), 'lead', segs=10, rot=(0, math.pi / 2, 0)))
    # dormer with an observing balcony
    dx, dyf = 0.95, 0.35
    dzb = Z3 + 0.25 * t
    objs += K.dormer('wa-dorm', dx, dyf, dzb, 1.5, 1.7, 50, ROSE, GREEN, depth=1.9)
    objs.append(K.box('wa-dplat', (2.0, 0.95, 0.12), (dx, -0.12, dzb - 0.06), 'lead', bevel=0.02))
    for sx in (-1, 1):
        objs.append(K.corbel(f'wa-dpc{sx}', Vector((dx + sx * 0.8, 0.02, dzb - 0.1)), 0.5, 0.5, STONE, thick=0.12))
    objs += H.balustrade('wa-dbal', (dx - 0.98, -0.58), (dx + 0.98, -0.58), dzb, 0.62, 'iron', step=0.12, r=0.011)
    for sx in (-1, 1):
        objs += H.balustrade(f'wa-dbals{sx}', (dx + sx * 0.98, -0.58), (dx + sx * 0.98, 0.3), dzb, 0.62, 'iron', step=0.15, r=0.011)
    # telescope on a tripod on the balcony
    tb = Vector((dx + 0.45, -0.25, dzb))
    head = tb + Vector((0, 0, 1.0))
    for k in range(3):
        a = k * 2 * math.pi / 3 + 0.3
        objs.append(K.tube(f'wa-tri{k}', [tb + Vector((math.cos(a) * 0.35, math.sin(a) * 0.35, 0)), head], 0.015, 'oak', segs=4))
    td = Vector((-0.35, -0.55, 0.75)).normalized()
    t2 = K.cylinder('wa-tel2', 0.05, 1.0, head + td * 0.25, GOLD, segs=10, r2=0.07)
    t2.rotation_euler = td.to_track_quat('Z', 'Y').to_euler()
    objs.append(t2)
    # chimneys on the right party wall and the back slope
    objs += K.chimney('wa-ch1', hx - 0.45, 2.2, Z3 + 1.7 * t - 0.3, 0.8, 0.6, 2.3, pots=4, rng=rng)
    objs += K.chimney('wa-ch2', -hx + 0.5, 5.9, Z3 + 2.1 * t - 0.3, 0.7, 0.55, 2.0, pots=2, rng=rng)

    # bracket for the rotating armillary sign (built in the game)
    K.empty('bracket.0', (hx - 0.42, -0.02, G + 1.4), {})

    K.deform([o for o in K.bpy.context.scene.objects], K.lean_fn(G, Z3 + 4, -0.1, -0.14, bulge=0.04, width=W))
