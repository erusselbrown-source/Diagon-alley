"""Eeylops Owl Emporium — a dim, crooked owlery of a house (original design).

Ground floor: a muted bottle-green shopfront sunk in shadow under two deep jetties: a wide
bow window, a glazed door and a narrow side light, with a gilt fascia.
Above: dark oak close-studding over smoke-browned plaster, each storey jettied further over
the street on curved brackets. The facade bristles with owl furniture: perch poles with
cross-bars, a landing board under a hatch, iron brackets from which cages hang, cages slung
under the jetty. Crown: a steep half-hipped (jerkinhead) roof whose little hip shelters a
round owl hole in the timbered gable, with a perch beneath it; a tall crooked chimney.
"""
import math
import random

from mathutils import Vector

import dakit as K
import herokit_a as H
from dakit import Opening

W = 6.2
D = 8.0
hx = W / 2
FLOOR = 0.16
H0 = 4.1                 # ground storey (the walk-in interior uses this height)
S1, S2 = 3.0, 2.8
Z1, Z2 = H0, H0 + S1
Z3 = Z2 + S2             # 9.9
J1, J2 = 0.45, 0.35      # jetties
DOOR_X, DOOR_W = 1.125, 1.2
BAY_X, BAY_W, BAY_P, BAY_SILL, BAY_H = -1.45, 2.75, 0.55, 0.66, 2.35
SIDE_X, SIDE_W = 2.6, 0.62
PITCH = 56.0

GREEN = 'tint:paint-emerald:#a8c4b0'
OAK = 'tint:oak:#6a4a36'
PLASTER = 'tint:plaster:#b8996e'
IRON = 'iron'
CAGE = 'brass'


def build():
    with H.lite():
        _build()


def perch(name, loc, yaw=0.0, species='tawny', scale=1.0, look=0.0):
    K.empty(name, loc, {'yaw': yaw, 'species': species, 'scale': scale, 'look': look})


def pole(prefix, at, length, z_tilt=0.04, cross=0.0, r=0.035):
    """A perch pole from the wall at `at` toward the street, with an optional T cross-bar."""
    at = Vector(at)
    tip = at + Vector((0, -length, length * z_tilt))
    objs = [K.tube(f'{prefix}-pole', [at + Vector((0, 0.1, 0)), tip], r, OAK, segs=6)]
    if cross:
        objs.append(K.tube(f'{prefix}-x', [tip + Vector((-cross / 2, 0, 0.0)), tip + Vector((cross / 2, 0, 0))], r * 0.8, OAK, segs=6))
    return objs, tip


def _build():
    rng = random.Random('eeylops')
    objs = []

    # ================= Ground storey =================
    door_top = FLOOR + 2.3 + 0.4
    ops = [Opening(DOOR_X, 0, DOOR_W + 0.04, door_top + 0.04), Opening(BAY_X, BAY_SILL + 0.02, BAY_W - 0.1, BAY_H + 0.02),
           Opening(SIDE_X, BAY_SILL, SIDE_W, BAY_H)]
    objs.append(K.wall('ey-g', W, H0, 0.3, GREEN, openings=ops))
    objs.append(K.sweep('ey-plinth', K.PROFILE['plinth'], [Vector((-hx, 0, 0)), Vector((hx, 0, 0))], 'granite'))
    bay, info = K.bow_window('ey-bay', BAY_X, 0.0, BAY_W, BAY_H, BAY_P, OAK, facets=5, cols_per=3, rows=3,
                             roof_mat='lead', stall_mat=GREEN, sill_h=BAY_SILL)
    objs += bay
    K.empty('display.0', (BAY_X, 0.08, BAY_SILL), {'halfWidth': info['halfWidth'], 'depth': info['depth'], 'interiorDepth': 1.5,
                                                   'height': BAY_H, 'theme': 'owls', 'glow': '#ffb050'})
    side = Opening(SIDE_X, BAY_SILL, SIDE_W, BAY_H)
    objs += H.window('ey-side', side, 0.0, OAK, cols=1, rows=3, sill_mat='sandstone', recess=0.08, frame=0.06)
    K.empty('display.1', (SIDE_X, 0.12, BAY_SILL), {'halfWidth': round(SIDE_W / 2 - 0.08, 3), 'depth': 0.0, 'interiorDepth': 1.3,
                                                    'height': BAY_H, 'theme': 'owls', 'glow': '#ffb050'})
    K.empty('door.0', (DOOR_X, 0, 0), {'width': DOOR_W, 'height': 2.3, 'floor': FLOOR, 'transom': 0.4, 'openable': True,
                                       'glazed': True, 'fanlight': True, 'leaf': 'oak', 'glow': '#ffb050'})
    # posts: dark oak with chamfer stops, carved owl-head capitals on the end posts
    for px, pw in ((-hx + 0.13, 0.26), (2.16, 0.16), (hx - 0.1, 0.2)):
        objs.append(K.box(f'ey-post{px:.2f}', (pw, 0.12, H0 - 0.55), (px, -0.06, (H0 - 0.55) / 2), OAK, bevel=0.02))
        objs.append(K.box(f'ey-postb{px:.2f}', (pw + 0.06, 0.16, 0.36), (px, -0.08, 0.18), 'granite', bevel=0.02))
    for sx in (-1, 1):
        px = sx * (hx - 0.13) if sx < 0 else hx - 0.1
        hd = Vector((px, -0.2, H0 - 0.88))
        objs.append(K.lathe(f'ey-owlhead{sx}', [(0.0, -0.14), (0.1, -0.12), (0.13, 0.0), (0.12, 0.09), (0.07, 0.15), (0.0, 0.16)], hd, OAK, segs=10))
        for ex in (-1, 1):
            objs.append(K.cylinder(f'ey-owleye{sx}{ex}', 0.035, 0.03, hd + Vector((ex * 0.05, -0.12, 0.03)), 'brass', segs=8, rot=(math.pi / 2, 0, 0)))
            objs.append(K.cylinder(f'ey-owlear{sx}{ex}', 0.03, 0.09, hd + Vector((ex * 0.07, 0, 0.17)), OAK, segs=5, r2=0.0, rot=(0, ex * 0.3, 0)))
    fz0, fz1 = H0 - 0.48, H0 - 0.1
    objs.append(K.box('ey-fascia', (W - 0.4, 0.1, fz1 - fz0 + 0.06), (0, -0.05, (fz0 + fz1) / 2), GREEN, bevel=0.012))
    objs.append(K.sweep('ey-fframe', [(0, 0), (0.02, 0), (0.03, 0.02), (0.03, 0.04), (0, 0.04)],
                        [Vector((-hx + 0.32, -0.1, fz0 + 0.02)), Vector((hx - 0.32, -0.1, fz0 + 0.02)), Vector((hx - 0.32, -0.1, fz1 - 0.02)),
                         Vector((-hx + 0.32, -0.1, fz1 - 0.02)), Vector((-hx + 0.32, -0.1, fz0 + 0.02))], 'brass'))
    K.empty('fascia.0', (0, -0.105, (fz0 + fz1) / 2), {'width': round(W - 0.8, 3), 'height': round(fz1 - fz0 - 0.08, 3)})

    # ================= First floor (jettied) =================
    objs += K.jetty('ey-j1', -hx, hx, Z1, J1, OAK, n_joists=12)
    s1 = []
    wl = Opening(-1.55, Z1 + 0.85, 1.45, 1.25)
    hatch = Opening(1.25, Z1 + 0.45, 0.8, 1.75, arch='segmental', rise=0.15)
    s1.append(K.wall('ey-s1', W + 0.02, S1, 0.3, PLASTER, openings=[Opening(o.x, o.z - Z1, o.w, o.h, o.arch, o.rise) for o in (wl, hatch)], base=Z1))
    s1 += K.timber_frame('ey-s1t', -hx - 0.01, hx + 0.01, Z1, Z1 + S1, -0.05, OAK, openings=[Opening(o.x, o.z - Z1, o.w, o.h) for o in (wl, hatch)],
                         rng=rng, post_step=0.42, braces=False)
    s1 += H.window('ey-w1', wl, 0.0, OAK, cols=4, rows=3, sill_mat=OAK, recess=0.1)
    # the owl hatch: dark opening with a half-open boarded shutter and a landing board
    s1.append(K.box('ey-hatch-dark', (0.8, 0.04, 1.7), (1.25, 0.2, Z1 + 1.3), 'tint:oak:#2a1e16'))
    sh = K.box('ey-hatch-leaf', (0.4, 0.05, 1.6), (0.85 - 0.14, -0.1, Z1 + 1.27), OAK, bevel=0.01)
    sh.rotation_euler = (0, 0, -1.1)
    s1.append(sh)
    for k in range(4):
        b = K.box(f'ey-hleaf-b{k}', (0.38, 0.02, 0.06), (0.71, -0.14, Z1 + 0.65 + k * 0.42), 'iron')
        b.rotation_euler = (0, 0, -1.1)
        s1.append(b)
    s1.append(K.box('ey-landing', (0.95, 0.75, 0.06), (1.25, -0.3, Z1 + 0.42), OAK, bevel=0.012))
    for sx in (-1, 1):
        s1.append(K.corbel(f'ey-land-c{sx}', Vector((1.25 + sx * 0.38, 0.0, Z1 + 0.39)), 0.6, 0.45, OAK, thick=0.08))
    for o in s1:
        o.location.y -= J1
    objs += s1
    perch('perch.2', (1.05, -J1 - 0.45, Z1 + 0.45), yaw=0.3, species='barn', scale=1.05, look=0.3)
    # perch poles off the left of the storey
    p, tip = pole('ey-pp1', (-2.75, -J1, Z1 + 0.55), 0.9, cross=0.45)
    objs += p
    perch('perch.3', tuple(tip + Vector((0.12, 0, 0.035))), yaw=-0.4, species='little', scale=0.9, look=-0.5)

    # ================= Second floor (jettied again) =================
    j2 = K.jetty('ey-j2', -hx - 0.02, hx + 0.02, Z2, J2, OAK, n_joists=12)
    H.shift(j2, dy=-J1)
    objs += j2
    s2 = []
    w2a = Opening(-1.3, Z2 + 0.8, 0.95, 1.15)
    w2b = Opening(1.45, Z2 + 0.85, 0.75, 1.0, arch='round')
    s2.append(K.wall('ey-s2', W + 0.04, S2, 0.3, PLASTER, openings=[Opening(o.x, o.z - Z2, o.w, o.h, o.arch, o.rise) for o in (w2a, w2b)], base=Z2))
    s2 += K.timber_frame('ey-s2t', -hx - 0.02, hx + 0.02, Z2, Z2 + S2, -0.05, OAK, openings=[Opening(o.x, o.z - Z2, o.w, o.h) for o in (w2a, w2b)],
                         rng=rng, post_step=0.6)
    s2 += H.window('ey-w2a', w2a, 0.0, OAK, cols=3, rows=3, sill_mat=OAK, recess=0.1)
    s2 += H.window('ey-w2b', w2b, 0.0, OAK, cols=2, rows=2, sill_mat=OAK, recess=0.1)
    for o in s2:
        o.location.y -= J1 + J2
    objs += s2
    # perch ladder to the right of the round window
    for k, (zz, L) in enumerate(((Z2 + 0.45, 0.75), (Z2 + 1.15, 0.6), (Z2 + 1.85, 0.85))):
        p, tip = pole(f'ey-lad{k}', (2.55 - 0.1 * k, -J1 - J2, zz), L, cross=0.36 if k != 1 else 0.0)
        objs += p
        if k != 1:
            perch(f'perch.{4 + k // 2}', tuple(tip + Vector((0.0, 0, 0.035))), yaw=0.5 - 0.6 * k / 2, species='tawny' if k == 0 else 'scops', scale=0.9)
    objs.append(K.tube('ey-lad-rail', [Vector((2.58, -J1 - J2 - 0.7, Z2 + 0.5)), Vector((2.4, -J1 - J2 - 0.8, Z2 + 1.9))], 0.025, OAK, segs=5))
    # cages slung under the second jetty and one on a bracket at the left of the second floor
    for k, x in enumerate((-0.25, 0.55)):
        c = Vector((x, -J1 - 0.25 - 0.1 * k, Z2 - 0.12))
        drop = 0.35 + 0.25 * k
        objs.append(K.tube(f'ey-chain{k}', [c, c - Vector((0, 0, drop))], 0.006, IRON, segs=4))
        objs += H.cage(f'ey-cage{k}', c - Vector((0, 0, drop)), 0.17, 0.36, CAGE, OAK)
        base = c - Vector((0, 0, drop + 0.36 + 0.17 * 0.7 + 0.06))
        perch(f'perch.{6 + k}', tuple(base + Vector((0, 0, 0.04))), yaw=0.2 - 0.4 * k, species='little' if k == 0 else 'scops', scale=0.7)
    br = H.wall_bracket('ey-br2', (-2.55, -J1 - J2, Z2 + 2.0), 0.85, IRON, drop=0.15)
    objs += br
    c = Vector((-2.55, -J1 - J2 - 0.85, Z2 + 2.0 - 0.15))
    objs += H.cage('ey-cage2', c, 0.2, 0.42, CAGE, OAK)
    perch('perch.8', tuple(c - Vector((0, 0, 0.42 + 0.2 * 0.7 + 0.06 - 0.04))), yaw=0.0, species='brown', scale=0.85)

    # ================= Jerkinhead roof and timbered gable =================
    yf = -J1 - J2
    t = math.tan(math.radians(PITCH))
    ov = 0.25
    span = hx + 0.04
    zE = Z3 - 0.04 * t
    ridge = Z3 + hx * t
    zc = Z3 + 0.68 * (ridge - Z3)          # where the hip clips the gable
    xc = hx - (zc - Z3) / t
    yh = yf + (ridge - zc) / math.tan(math.radians(62))
    yb = D + 0.2
    gable = [(-hx, Z3), (hx, Z3), (xc, zc), (-xc, zc)]
    owl_c = (0.0, zc - 0.62)
    objs.append(H.poly_wall('ey-gable', gable, 0.28, PLASTER, y=yf, holes_xz=[H.circle_xz(owl_c[0], owl_c[1], 0.2, 16, rev=True)]))
    objs.append(H.ring_xz('ey-owlring', owl_c[0], owl_c[1], 0.2, 0.3, yf - 0.06, 0.08, OAK, n=16))
    objs.append(K.cylinder('ey-owldark', 0.22, 0.02, (owl_c[0], yf + 0.2, owl_c[1]), 'tint:iron:#202020', segs=16, rot=(math.pi / 2, 0, 0)))
    pl, tip = pole('ey-owlperch', (0.0, yf, owl_c[1] - 0.33), 0.55, z_tilt=0.0, r=0.03)
    objs += pl
    perch('perch.9', tuple(Vector((0.0, yf - 0.3, owl_c[1] - 0.33 + 0.03))), yaw=0.0, species='snowy', scale=0.85, look=0.2)
    # gable timbers: tie beam, posts, curved braces
    gy = yf - 0.05
    objs.append(K.timber('ey-tie', (-hx, gy, Z3 + 0.1), (hx, gy, Z3 + 0.1), 0.2, OAK))
    for sx in (-1, 1):
        objs.append(K.timber(f'ey-gp{sx}', (sx * 1.0, gy, Z3 + 0.2), (sx * 1.0, gy, Z3 + (hx - 1.0) * t - 0.1), 0.13, OAK))
        objs.append(K.timber(f'ey-gb{sx}', (sx * 2.2, gy, Z3 + 0.2), (sx * 0.45, gy, zc - 0.1), 0.12, OAK))
    objs.append(K.timber('ey-collar', (-xc, gy, zc - 0.08), (xc, gy, zc - 0.08), 0.16, OAK))
    # roof planes (front hip + two pentagonal side slopes), slate courses on boards
    for sx in (-1, 1):
        poly = [Vector((sx * span, yf - ov, zE)), Vector((sx * span, yb, zE)), Vector((0, yb, ridge)), Vector((0, yh, ridge)),
                Vector((sx * xc, yf - ov * 0.4, zc))]
        objs += H.tile_poly(f'ey-roof{sx}', poly, 'slate-tile', course=0.22, deck='oak')
    hip = [Vector((-xc, yf - ov * 0.4, zc)), Vector((xc, yf - ov * 0.4, zc)), Vector((0, yh, ridge))]
    objs += H.tile_poly('ey-hip', hip, 'slate-tile', course=0.2, deck='oak')
    objs.append(K.cylinder('ey-ridge', 0.07, yb - yh, (0, (yh + yb) / 2, ridge + 0.04), 'lead', segs=8, rot=(math.pi / 2, 0, 0)))
    for sx in (-1, 1):
        objs.append(K.tube(f'ey-hipr{sx}', [Vector((sx * (xc + 0.05), yf - ov * 0.4, zc + 0.08)), Vector((0, yh, ridge + 0.06))], 0.06, 'lead', segs=6))
        # bargeboards on the gable rakes
        objs.append(K.sweep(f'ey-barge{sx}', [(0.0, -0.2), (0.05, -0.2), (0.05, 0.03), (0.0, 0.03)],
                            [Vector((sx * span, yf - ov + 0.01, zE)), Vector((sx * (xc + 0.05), yf - ov * 0.4 + 0.01, zc + 0.03))], OAK,
                            twist_up=Vector((0, -1, 0))))
    # party and back walls closing the house (they follow the jetties at the front)
    for sx in (-1, 1):
        objs.append(H.side_wall(f'ey-party{sx}', sx * hx, -sx * 0.3, [(0.0, 0.0), (D, 0.0), (D, Z3), (yf, Z3), (yf, Z2), (-J1, Z2), (-J1, Z1), (0.0, Z1)], 'brick'))
    objs.append(H.poly_wall('ey-back', [(-hx, 0), (hx, 0), (hx, Z3), (0, ridge), (-hx, Z3)], 0.3, 'brick', y=D - 0.3))
    # crooked chimney through the left slope
    ch = K.chimney('ey-ch', -1.5, 3.4, Z3 + 1.4 * t - 0.4, 0.66, 0.55, 2.9, pots=2, rng=rng)
    for o in ch:
        if o.type == 'MESH':
            o.rotation_euler = (0.03, -0.06, 0.02)
    objs += ch

    # owls on the bay roof (lead), brackets for the game's swinging cage (left) and board (right)
    rz = BAY_SILL + BAY_H + 0.24 + 0.36 * 0.5
    perch('perch.0', (BAY_X - 0.75, -0.33, rz), yaw=0.2, species='tawny', scale=1.0, look=0.5)
    perch('perch.1', (BAY_X + 0.55, -0.36, rz - 0.02), yaw=-0.25, species='snowy', scale=0.9, look=-0.4)
    K.empty('bracket.0', (-hx + 0.38, -J1 - 0.05, Z1 + 1.25), {})
    K.empty('bracket.1', (hx - 0.38, -J1 - 0.05, Z1 + 1.2), {})
    # a dim lantern by the door
    lc = Vector((DOOR_X - 0.95, -0.45, 2.75))
    objs += H.wall_bracket('ey-lb', (lc.x, -0.08, lc.z + 0.2), 0.37, IRON)
    objs.append(K.lathe('ey-lant', [(0.0, -0.18), (0.05, -0.18), (0.08, -0.1), (0.09, 0.08), (0.12, 0.11), (0.05, 0.2), (0.0, 0.22)], lc, IRON, segs=6))
    objs.append(K.cylinder('ey-lglow', 0.075, 0.17, lc, 'glow:#ffa040:1.8', segs=6))
    K.empty('lamp.0', tuple(lc + Vector((0, -0.12, 0))), {'color': '#ffa850', 'intensity': 1.4, 'distance': 5})

    K.deform([o for o in K.bpy.context.scene.objects], K.lean_fn(H0, Z3 + 5, 0.22, -0.2, bulge=0.06, width=W))
