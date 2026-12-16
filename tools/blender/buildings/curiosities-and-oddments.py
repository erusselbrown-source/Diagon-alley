"""Curiosities & Oddments — a cluttered, crooked old curio shop (original design).

Charcoal shopfront with a many-paned bow window and a narrow side light; a heavy jetty
from which hang a birdcage, a ship's bell and an old brass globe on chains. Above, ochre
plaster between dark close-studded timbers, then a storey of hung clay tiles, and a deep
side-gabled roof. A two-storey oriel climbs the front to a jettied gablet with fretted
bargeboards; a boarded-up window and a fat leaning chimney finish the junk-shop look.
"""
import math

from mathutils import Vector

import dakit as K
import fillerkit as F
from fillerkit import Win, Opening

W = 6.29
CHAR = 'paint-charcoal'
OCHRE = 'paint-ochre'
PLASTER = 'tint:plaster:#cfa35a'
TIMBER = 'tint:oak:#3a2a1e'
OX = 0.55   # oriel / gablet axis


def chain_drop(name, x, y, z_top, length):
    K.tube(f'{name}-chain', [Vector((x, y, z_top)), Vector((x, y, z_top - length))], 0.008, 'iron', segs=4)
    return z_top - length


def birdcage(x, y, z):
    K.lathe('cage-dome', [(0.17, 0), (0.17, 0.02), (0.14, 0.1), (0.07, 0.17), (0.02, 0.2), (0.0, 0.22)], (x, y, z - 0.22), 'brass', segs=12)
    K.cylinder('cage-base', 0.19, 0.04, (x, y, z - 0.62), 'brass', segs=12)
    for k in range(10):
        a = 2 * math.pi * k / 10
        K.box(f'cage-bar{k}', (0.01, 0.01, 0.4), (x + 0.165 * math.cos(a), y + 0.165 * math.sin(a), z - 0.42), 'brass')
    K.cylinder('cage-perch', 0.008, 0.3, (x, y, z - 0.45), 'oak', segs=4, rot=(0, math.pi / 2, 0))


def bell(x, y, z):
    K.lathe('bell', [(0.0, 0.0), (0.16, 0.0), (0.15, 0.03), (0.1, 0.12), (0.09, 0.22), (0.05, 0.27), (0.0, 0.28)], (x, y, z - 0.28), 'tint:brass:#a8783a', segs=14)
    K.lathe('bell-clap', [(0.0, 0.0), (0.03, 0.02), (0.0, 0.05)], (x, y, z - 0.33), 'iron', segs=6)


def globe(x, y, z):
    K.lathe('globe', [(0.0, 0.0)] + [(0.2 * math.sin(math.pi * i / 10), 0.2 - 0.2 * math.cos(math.pi * i / 10)) for i in range(1, 10)] + [(0.0, 0.4)],
            (x, y, z - 0.45), 'tint:plaster:#3e6a7a', segs=14)
    pts = [Vector((x + 0.24 * math.cos(math.pi * i / 10), y, z - 0.25 + 0.24 * math.sin(math.pi * i / 10))) for i in range(-6, 17)]
    K.tube('globe-mer', pts, 0.012, 'brass', segs=5)
    K.cylinder('globe-stand', 0.12, 0.05, (x, y, z - 0.52), 'brass', segs=10)


def build():
    h = F.House('curiosities-and-oddments', W)
    h.timber = TIMBER
    rng = h.rng
    hx = W / 2
    G, floor = 3.7, 0.16
    h.shopfront(G, floor, [
        {'kind': 'bow', 'x': -1.4, 'w': 2.5, 'h': 1.85, 'sill': 0.62, 'proj': 0.62, 'cols': 3, 'rows': 5, 'facets': 5, 'glow': '#ffb050'},
        {'kind': 'door', 'x': 0.95, 'w': 0.95, 'h': 2.15, 'transom': 0.4, 'glazed': True, 'fanlight': False, 'leaf': CHAR, 'recess': 0.3},
        {'kind': 'flat', 'x': 2.25, 'w': 0.75, 'h': 1.8, 'sill': 0.72, 'cols': 2, 'rows': 5, 'glow': '#ffa040'},
    ], paint=CHAR, trim=OCHRE, pilaster='plain', fascia_ground=CHAR, fascia_h=0.48)
    h.lantern(1.68, 2.85, 0.0, glow='#ffb050', arm=0.32)

    # first floor: heavy jetty, close studding, an oriel
    yf1 = h.storey(2.8, 'timber', [
        Win(OX, 0.75, 2.0, 1.45, kind='oriel', proj=0.5, facets=3, cols=3, rows=3),
        Win(-2.3, 0.85, 0.75, 1.1, cols=2, rows=3),
        Win(-1.25, 1.05, 0.5, 0.5, arch='round', cols=1, rows=1, lit=F.DIM),
    ], jetty=0.45, wall_mat=PLASTER, frame=TIMBER, timber=TIMBER, post_step=0.42, oriel_stall=TIMBER, oriel_roof='lead', braces=False)
    # second floor: hung tiles, the oriel continues, a boarded-up window
    yf2 = h.storey(2.6, 'tile', [
        Win(OX, 0.62, 2.0, 1.4, kind='oriel', proj=0.5, facets=3, cols=3, rows=3),
        Win(-2.15, 0.7, 0.85, 1.2, kind='boarded'),
    ], jetty=0.32, wall_mat=PLASTER, frame=TIMBER, timber=TIMBER, hung_mat='terracotta', oriel_stall=TIMBER, hung_course=0.14)
    h.sign_board(1, -0.95, G + 2.8 + 1.4, 0.95, 0.34, yf2, CHAR, frame='brass')
    z, yf = h.z, h.yf
    D = h.D
    # deep side-gabled roof, brick party gables
    ym = (yf + D) / 2
    rz = z + (ym - yf) * math.tan(math.radians(44))
    h.profile_roof('x', [(yf - 0.05, z), (ym, rz), (D, z)], 'slate-tile', eave=0.32, ends=('brick', 'brick'), ridge_mat='terracotta')
    # chimneys: a fat leaning stack on the left, a slimmer one right
    h.chimney(-hx + 0.55, ym + 0.4, rz - 1.2, rz + 1.6, w=0.9, d=0.7, pots=3, lean=0.06)
    h.chimney(hx - 0.4, ym + 1.6, rz - 1.6, rz + 1.0, w=0.6, d=0.6, pots=1, lean=-0.05)
    # jettied gablet over the oriel stack
    gy = yf - 0.38
    gw = 2.7
    K.box('gab-floor', (gw, 0.5, 0.14), (OX, gy + 0.25, z + 0.02), TIMBER, bevel=0.02)
    for sx in (-1, 1):
        K.corbel(f'gab-c{sx}', Vector((OX + sx * (gw / 2 - 0.2), yf, z - 0.02)), 0.42, 0.6, TIMBER, thick=0.14)
    gz = z + 0.08
    gpk = gz + 1.95
    gops = [Opening(OX, 0.3, 0.9, 0.72, arch='flat')]
    roof = h.profile_roof('y', [(OX - gw / 2, gz), (OX, gpk), (OX + gw / 2, gz)], 'slate-tile', a0=gy, a1=gy + 3.2, front_ov=0.22,
                          ends=(PLASTER, None), barge='tint:oak:#5a4632', fret=True, front_openings=gops, front_base=gz, gutter=False,
                          finial=TIMBER)
    h.window('gab-w', Win(OX, 0.3, 0.9, 0.72, cols=3, rows=2, frame=TIMBER, recess=0.08, lit=None), gz, gy)
    F.gable_room('gab-room', [(OX - gw / 2, gz), (OX + gw / 2, gz), (OX, gpk)], gy + 0.31, F.WARM, shrink=0.15)
    K.timber('gab-king', (OX, gy - 0.05, gz + 1.15), (OX, gy - 0.05, gpk - 0.15), 0.12, TIMBER)
    for sx in (-1, 1):
        K.timber(f'gab-post{sx}', (OX + sx * 0.62, gy - 0.05, gz + 0.1), (OX + sx * 0.62, gy - 0.05, gz + 0.62), 0.12, TIMBER)

    # clutter hung from the first-floor jetty
    jy = -0.3
    birdcage(-2.5, jy, chain_drop('c1', -2.5, jy, G - 0.06, 0.25))
    bell(-0.05, jy, chain_drop('c2', -0.05, jy, G - 0.06, 0.18))
    globe(2.5, jy - 0.05, chain_drop('c3', 2.5, jy - 0.05, G - 0.06, 0.3))
    h.hang(-hx + 0.3, G + 1.6, yf1, 'Curios', '#201c1a')
    h.finish(lean=0.32, twist=-0.16, rack=-0.2, sag=0.08, bulge=0.07)
