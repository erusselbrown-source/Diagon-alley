"""
Street face of the Leaky Cauldron courtyard archway (the alley's entrance portal).

The magic brick wall itself stays in the game (2,600 instanced, animated bricks that fold
into the lining of an arched passage). This is the static masonry on the STREET side of
that wall: a projecting brick gatehouse with a deep semicircular arch whose soffit is where
the animated bricks land, gauged rubbed-brick voussoirs, a big carved keystone, rusticated
stone quoins, moulded imposts, a hood mould with label stops, pilasters on stone bases with
capitals, an entablature with a brick dentil course, a parapet with a lettered tablet under
a segmental pediment, ball finials and two wall lanterns.

Blender frame (dakit convention): x along the wall, street toward −Y, ground z = 0.
Game: the courtyard frame turned 180° about Y, with y = 0 at courtyard z = −FACE.
The arch opening matches the game's: half-width 1.7, springing 2.75 (semicircular).
"""
import math
import random

from mathutils import Vector

import dakit as K
from street import _skit as S

BRICK = 'brick'
STONE = 'sandstone'
RUBBED = ('tint:sandstone:#e0906c', 'tint:sandstone:#cf7f60')  # gauged, rubbed brick (fine, warm)
IRON = 'iron'
GLOW = 'glow:#ffbe70:4'

OPEN_HALF = 1.7
SPRING = 2.75
TUNNEL_R = 2.02          # passage behind the frame (animated lining fills 1.7 … 2.0)
BACK = 1.34              # back of the gatehouse (touches the brick wall's street face)
HALF = 3.3               # gatehouse half-width
WING = 4.3               # side wings out to the building lines
TOP = 5.15               # top of the gatehouse wall (under the entablature)
FRAME_Y0 = -0.18         # front of voussoirs / quoins
FRAME_Y1 = 0.0  # the animated lining starts just behind this plane


def gatehouse():
    # Main mass with the deep arched tunnel.
    K.wall('gatehouse', HALF * 2, TOP + 0.3, BACK, BRICK, openings=[K.Opening(0, 0.3, TUNNEL_R * 2, SPRING + 0.3 + TUNNEL_R - 0.3, 'round')],
           base=-0.3)
    # Side wings back to the building lines (set back, courtyard-wall height), with stone coping.
    for sx in (-1, 1):
        x0, x1 = sorted((sx * HALF, sx * WING))
        S.wall_box(f'wing{sx}', x0, x1, 0.95, BACK, -0.3, 5.1, BRICK)
        S.wall_box(f'wingcope{sx}', x0 - 0.02, x1 + 0.02, 0.9, BACK + 0.04, 5.1, 5.18, STONE, bevel=0.015)
        S.wall_box(f'wingcope2{sx}', x0, x1, 0.94, BACK, 5.18, 5.26, STONE, bevel=0.02)
        S.wall_box(f'wingplinth{sx}', x0, x1, 0.88, 0.96, 0.0, 0.42, STONE, bevel=0.012)


def plinth():
    # Stone plinth course across the front, stopping at the quoins.
    for sx in (-1, 1):
        x0, x1 = sorted((sx * 2.25, sx * (HALF + 0.02)))
        K.sweep(f'plinth{sx}', [(0, 0), (0.07, 0), (0.07, 0.36), (0.04, 0.4), (0.025, 0.44), (0, 0.44)],
                [Vector((x0, 0, 0)), Vector((x1, 0, 0))] if sx > 0 else [Vector((x0, 0, 0)), Vector((x1, 0, 0))], STONE)


def quoins(rng):
    # Rusticated, alternating long/short stone blocks up each jamb (chamfered), deep reveal.
    z = 0.0
    k = 0
    while z < SPRING - 0.2:
        h = min(0.34, SPRING - 0.17 - z)
        long = k % 2 == 0
        for sx in (-1, 1):
            x_in = sx * OPEN_HALF
            x_out = sx * (OPEN_HALF + (0.6 if long else 0.42))
            x0, x1 = sorted((x_in, x_out))
            S.wall_box(f'quoin{sx}-{k}', x0, x1, FRAME_Y0 + rng.uniform(-0.006, 0.006), FRAME_Y1, z + 0.006, z + h - 0.006, STONE, bevel=0.022)
        z += h
        k += 1
    # moulded impost blocks at the springing
    prof = [(0, 0), (0.03, 0), (0.03, 0.05), (0.07, 0.09), (0.1, 0.13), (0.1, 0.17), (0, 0.17)]
    for sx in (-1, 1):
        xa, xb = sx * (OPEN_HALF - 0.02), sx * (OPEN_HALF + 0.68)
        path = [Vector((xa, FRAME_Y1, SPRING - 0.17)), Vector((xa, FRAME_Y0, SPRING - 0.17)), Vector((xb, FRAME_Y0, SPRING - 0.17)),
                Vector((xb, FRAME_Y1, SPRING - 0.17))]
        if sx < 0:
            path = list(reversed(path))
        K.sweep(f'impost{sx}', prof, path, STONE)
        # soffit side of the impost (fills the profile's back)
        S.wall_box(f'impostcore{sx}', min(xa, xb), max(xa, xb), FRAME_Y0, FRAME_Y1, SPRING - 0.17, SPRING, STONE)


def voussoirs():
    # Gauged rubbed-brick arch: 27 voussoirs with fine joints, two alternating tints,
    # the centre one replaced by a carved stone keystone.
    n = 27
    gap = 0.004
    r_in, r_out = OPEN_HALF, OPEN_HALF + 0.52
    for i in range(n):
        a0 = math.pi * i / n + gap
        a1 = math.pi * (i + 1) / n - gap
        if i == n // 2:
            continue
        # every other voussoir slightly longer (stepped extrados reads as gauged work)
        ro = r_out + (0.06 if i % 2 else 0.0)
        S.voussoir(f'vous{i}', 0, SPRING, r_in, ro, a0, a1, FRAME_Y0, FRAME_Y1, RUBBED[i % 2], bevel=0.008, steps=2)
    # keystone: tapered wedge, proud of the voussoirs, with a carved scroll face
    a_half = math.pi / n * 0.62
    k_in, k_out = OPEN_HALF - 0.06, TOP + 0.15 - SPRING
    S.voussoir('keystone', 0, SPRING, k_in, k_out, math.pi / 2 - a_half, math.pi / 2 + a_half * 1.0, FRAME_Y0 - 0.09, FRAME_Y1, STONE,
               bevel=0.015, steps=1)
    kz = SPRING + k_in
    # scroll volutes on the keystone face and a fielded panel
    for sx in (-1, 1):
        S.poly_tube(f'kscroll{sx}', S.scroll_path(sx * 0.07, kz + 0.2, 0.06, turns=1.3, shrink=0.75, start=0.0, mirror=sx, y=FRAME_Y0 - 0.105),
                    0.014, STONE, segs=6)
    S.wall_box('kpanel', -0.09, 0.09, FRAME_Y0 - 0.12, FRAME_Y0 - 0.07, kz + 0.32, kz + 0.64, STONE, bevel=0.02)
    S.wall_box('kpanel2', -0.06, 0.06, FRAME_Y0 - 0.14, FRAME_Y0 - 0.11, kz + 0.38, kz + 0.58, STONE, bevel=0.012)
    # hood mould (dripstone) over the arch with label stops at the springing
    hood = [(0.0, 0.02), (0.0, -0.05), (0.03, -0.09), (0.07, -0.1), (0.1, -0.08), (0.12, -0.04), (0.12, 0.02)]
    r_h = r_out + 0.08
    S.arc_moulding('hood', [(r_h + u, FRAME_Y0 + v) for (u, v) in hood], 0, SPRING, -0.02, math.pi + 0.02, STONE, steps=40)
    for sx in (-1, 1):
        x = sx * (r_h + 0.06)
        S.wall_box(f'label{sx}', x - 0.09, x + 0.09, FRAME_Y0 - 0.12, FRAME_Y0 + 0.05, SPRING - 0.3, SPRING - 0.02, STONE, bevel=0.02)
        K.lathe(f'labelboss{sx}', [(0.0, 0.0), (0.06, 0.0), (0.065, 0.03), (0.04, 0.06), (0.0, 0.07)], (x, FRAME_Y0 - 0.12, SPRING - 0.16), STONE, segs=10)\
            .rotation_euler = (math.pi / 2, 0, 0)


def pilasters():
    # Brick pilasters with stone bases, banded shafts and moulded capitals, at the gatehouse corners.
    proj = 0.16
    for sx in (-1, 1):
        x0, x1 = sorted((sx * (HALF - 0.62), sx * (HALF + 0.04)))
        S.wall_box(f'pil{sx}', x0, x1, -proj, 0.05, 0.0, TOP - 0.02, BRICK)
        # rusticated stone bands every ~0.9 m
        for j, z in enumerate((1.35, 2.3, 3.25, 4.2)):
            S.wall_box(f'pilband{sx}-{j}', x0 - 0.015, x1 + 0.015, -proj - 0.025, 0.04, z, z + 0.16, STONE, bevel=0.015)
        base = [(0, 0), (0.09, 0), (0.09, 0.32), (0.07, 0.34), (0.07, 0.4), (0.05, 0.43), (0.05, 0.5), (0.025, 0.55), (0, 0.56)]
        path = [Vector((x0 - 0.0, 0.05, 0)), Vector((x0, -proj, 0)), Vector((x1, -proj, 0)), Vector((x1, 0.05, 0))]
        K.sweep(f'pilbase{sx}', base, path, STONE)
        cap = [(0, 0), (0.02, 0), (0.02, 0.06), (0.05, 0.09), (0.09, 0.12), (0.09, 0.18), (0, 0.18)]
        path = [Vector((x0, 0.05, TOP - 0.2)), Vector((x0, -proj, TOP - 0.2)), Vector((x1, -proj, TOP - 0.2)), Vector((x1, 0.05, TOP - 0.2))]
        K.sweep(f'pilcap{sx}', cap, path, STONE)


def entablature():
    # Architrave + frieze band, a brick dentil course, and a moulded stone cornice.
    y_front = -0.2
    S.wall_box('architrave', -HALF - 0.12, HALF + 0.12, y_front, 0.1, TOP - 0.02, TOP + 0.2, STONE, bevel=0.012)
    S.wall_box('frieze', -HALF - 0.08, HALF + 0.08, y_front + 0.04, 0.1, TOP + 0.2, TOP + 0.5, BRICK)
    # dentils (rubbed brick) under the cornice
    x = -HALF - 0.02
    i = 0
    while x < HALF + 0.02:
        S.wall_box(f'dent{i}', x, x + 0.07, y_front - 0.04, y_front + 0.05, TOP + 0.4, TOP + 0.5, RUBBED[i % 2], bevel=0.006)
        x += 0.13
        i += 1
    corn = [(0, 0), (0.04, 0.0), (0.05, 0.03), (0.08, 0.05), (0.08, 0.08), (0.13, 0.1), (0.2, 0.13), (0.26, 0.17), (0.27, 0.21), (0.27, 0.24), (0, 0.24)]
    K.sweep('cornice', corn, [Vector((-HALF - 0.12, y_front + 0.04, TOP + 0.5)), Vector((HALF + 0.12, y_front + 0.04, TOP + 0.5))], STONE)
    # cornice returns along the sides back to the wall
    for sx in (-1, 1):
        S.wall_box(f'cornret{sx}', min(sx * (HALF + 0.11), sx * (HALF - 0.3)), max(sx * (HALF + 0.11), sx * (HALF - 0.3)), y_front + 0.05, BACK,
                   TOP + 0.5, TOP + 0.74, STONE, bevel=0.02)
    S.wall_box('corntop', -HALF - 0.11, HALF + 0.11, y_front + 0.05, BACK, TOP + 0.5, TOP + 0.735, STONE)


def parapet():
    zb = TOP + 0.74
    # brick parapet with stone coping, pedestals over the pilasters with ball finials
    S.wall_box('parapet', -HALF + 0.3, HALF - 0.3, 0.05, BACK - 0.05, zb, zb + 0.62, BRICK)
    S.wall_box('parcope', -HALF + 0.25, HALF - 0.25, 0.0, BACK, zb + 0.62, zb + 0.72, STONE, bevel=0.02)
    for sx in (-1, 1):
        cx = sx * (HALF - 0.29)
        S.wall_box(f'ped{sx}', cx - 0.3, cx + 0.3, -0.12, BACK - 0.02, zb, zb + 0.78, STONE, bevel=0.02)
        S.wall_box(f'pedcap{sx}', cx - 0.34, cx + 0.34, -0.16, BACK + 0.02, zb + 0.78, zb + 0.88, STONE, bevel=0.025)
        K.lathe(f'ball{sx}', [(0.0, 0.0), (0.16, 0.0), (0.16, 0.04), (0.09, 0.07), (0.07, 0.12), (0.12, 0.16), (0.2, 0.26), (0.22, 0.36),
                              (0.2, 0.46), (0.13, 0.54), (0.06, 0.57), (0.04, 0.6), (0.05, 0.63), (0.0, 0.66)],
                (cx, BACK / 2 - 0.1, zb + 0.88), STONE, segs=20)
    # central tablet under a segmental pediment (the game letters it: fascia.0)
    tw, th = 2.5, 0.62
    tz = zb + 0.1
    S.wall_box('tabletback', -tw / 2 - 0.2, tw / 2 + 0.2, 0.0, BACK - 0.02, zb, tz + th + 0.38, BRICK)
    S.wall_box('tablet', -tw / 2 - 0.12, tw / 2 + 0.12, -0.08, 0.05, tz - 0.08, tz + th + 0.08, STONE, bevel=0.02)
    S.wall_box('tabletfield', -tw / 2, tw / 2, -0.1, 0.0, tz, tz + th, STONE, bevel=0.012)
    for sx in (-1, 1):  # scrolled ears either side of the tablet
        S.poly_tube(f'ear{sx}', S.scroll_path(sx * (tw / 2 + 0.3), tz + th * 0.45, 0.16, turns=1.35, shrink=0.78, start=math.pi, mirror=-sx, y=-0.04),
                    0.035, STONE, segs=8)
    # segmental pediment: a moulded arc with its chord cornice
    r = 2.4
    rise = 0.55
    cz = tz + th + 0.32 - (r - rise)
    half = math.asin((tw / 2 + 0.35) / r)
    ped = [(0.0, 0.05), (0.0, -0.08), (0.05, -0.12), (0.1, -0.12), (0.16, -0.1), (0.2, -0.06), (0.2, 0.05)]
    S.arc_moulding('pediment', [(r + u, v) for (u, v) in ped], 0, cz, math.pi / 2 - half, math.pi / 2 + half, STONE, steps=20)
    # tympanum infill (brick) under the arc
    import bmesh
    bm = bmesh.new()
    pts = [(r * math.cos(a), cz + r * math.sin(a)) for a in [math.pi / 2 - half + 2 * half * i / 16 for i in range(17)]]
    front = [bm.verts.new((x, -0.01, z)) for (x, z) in pts]
    back = [bm.verts.new((x, BACK - 0.03, z)) for (x, z) in pts]
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    for i in range(len(pts)):
        j = (i + 1) % len(pts)
        bm.faces.new((front[i], front[j], back[j], back[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    K.new_obj('tympanum', bm, BRICK)
    K.empty('fascia.0', (0, -0.105, tz + th / 2), {'width': tw - 0.12, 'height': th - 0.12})


def lantern(cx, cz, idx):
    """Wall lantern on an iron scroll bracket, projecting toward the street (−Y)."""
    yw = -0.17  # pilaster face
    S.wall_box(f'lplate{idx}', cx - 0.07, cx + 0.07, yw - 0.02, yw + 0.01, cz - 0.28, cz + 0.12, IRON, bevel=0.008)
    arm = [Vector((cx, yw, cz)), Vector((cx, yw - 0.45, cz))]
    S.poly_tube(f'larm{idx}', arm, 0.018, IRON, segs=6)
    pts = []
    for i in range(20):
        t = i / 19
        pts.append(Vector((cx, yw - 0.4 * t, cz - 0.26 + 0.26 * t ** 0.6 - 0.04 * math.sin(math.pi * t))))
    S.poly_tube(f'lbrace{idx}', pts, 0.012, IRON, segs=5)
    ly = yw - 0.46
    # hanging lantern: ring hook, canopy, hex frame with glowing panes, bottom cup
    K.lathe(f'lhook{idx}', [(0.0, 0.0), (0.02, 0.0), (0.02, 0.1), (0.0, 0.1)], (cx, ly, cz - 0.1), IRON, segs=6)
    S.lathe_fn(f'lcan{idx}', [(0.0, 0.0), (0.035, 0.0), (0.06, -0.04), (0.11, -0.08), (0.15, -0.11), (0.15, -0.13), (0.0, -0.13)], IRON,
               segs=6, loc=(cx, ly, cz - 0.08), phase=math.pi / 6)
    S.lathe_fn(f'lpane{idx}', [(0.0, 0.0), (0.115, 0.0), (0.13, 0.34), (0.0, 0.34)], GLOW, segs=6, loc=(cx, ly, cz - 0.55), phase=math.pi / 6)
    for k in range(6):
        a = math.pi / 6 + k * math.pi / 3
        S.strut(f'lrib{idx}-{k}', (cx + 0.12 * math.cos(a), ly + 0.12 * math.sin(a), cz - 0.56), (cx + 0.137 * math.cos(a), ly + 0.137 * math.sin(a), cz - 0.2),
                0.018, IRON)
    S.lathe_fn(f'lcup{idx}', [(0.0, -0.1), (0.03, -0.1), (0.08, -0.06), (0.13, -0.01), (0.13, 0.0), (0.0, 0.0)], IRON, segs=6,
               loc=(cx, ly, cz - 0.55), phase=math.pi / 6)
    K.lathe(f'ldrop{idx}', [(0.0, 0.0), (0.02, 0.0), (0.012, -0.05), (0.0, -0.07)], (cx, ly, cz - 0.65), IRON, segs=8)
    K.lathe(f'lfin{idx}', [(0.0, 0.0), (0.03, 0.0), (0.02, 0.04), (0.035, 0.07), (0.0, 0.12)], (cx, ly, cz - 0.21), IRON, segs=8)
    K.empty(f'lamp.{idx}', (cx, ly - 0.05, cz - 0.42), {'color': '#ffb25e', 'intensity': 3.5, 'distance': 9})


def tunnel_floor_kerb():
    # worn stone threshold strips at the portal mouth (flush with the street; slight lip)
    S.wall_box('sill', -OPEN_HALF - 0.05, OPEN_HALF + 0.05, FRAME_Y0 - 0.05, 0.28, -0.2, 0.025, STONE, bevel=0.015)
    for sx in (-1, 1):  # cart guard stones (chamfered bollards) against the jambs
        K.lathe(f'guard{sx}', [(0.0, 0.0), (0.16, 0.0), (0.16, 0.25), (0.13, 0.5), (0.08, 0.62), (0.0, 0.66)], (sx * (OPEN_HALF + 0.2), FRAME_Y0 - 0.1, 0.0),
                STONE, segs=12)


def build():
    rng = random.Random('entry-arch')
    gatehouse()
    plinth()
    quoins(rng)
    voussoirs()
    pilasters()
    entablature()
    parapet()
    lantern(HALF - 0.29, 3.95, 0)
    lantern(-(HALF - 0.29), 3.95, 1)
    tunnel_floor_kerb()
