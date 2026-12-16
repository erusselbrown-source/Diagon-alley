"""Gambol & Japes Joke Shop — a lopsided, giddy joke shop in mustard and violet (original design).

Violet shopfront with a canted display bay, a glazed door and a small side window; above,
a jettied mustard weatherboarded storey, then violet half-timbering over cream plaster, and a
tall, wildly crooked front gable (one long slope, one short, the apex knocked off-centre)
trimmed with star rosettes and spiky drops, topped by a firework rocket mid-launch. A
corkscrew chimney twists out of the short slope.
"""
import math

from mathutils import Vector

import dakit as K
import fillerkit as F
from fillerkit import Win, Opening

W = 6.26
VIOLET = 'paint-violet'
MUSTARD = 'paint-mustard'
CREAM = 'tint:plaster:#efe2c4'


def rocket(x, y, z, tilt=0.18):
    objs = []
    objs.append(K.cylinder('rk-body', 0.11, 0.75, (0, 0, 0.375), VIOLET, segs=10))
    objs.append(K.lathe('rk-nose', [(0.115, 0), (0.1, 0.12), (0.06, 0.26), (0.0, 0.38)], (0, 0, 0.75), MUSTARD, segs=10))
    for k in range(3):
        a = k * 2 * math.pi / 3
        f = K.box(f'rk-fin{k}', (0.16, 0.02, 0.24), (math.cos(a) * 0.16, math.sin(a) * 0.16, 0.12), MUSTARD)
        f.rotation_euler = (0, 0, a)
        objs.append(f)
    objs.append(K.cylinder('rk-band', 0.118, 0.06, (0, 0, 0.55), MUSTARD, segs=10))
    objs.append(K.cylinder('rk-flame', 0.09, 0.35, (0, 0, -0.17), 'glow:#ffb040:4', segs=8, r2=0.0, rot=(math.pi, 0, 0)))
    objs.append(K.cylinder('rk-stick', 0.015, 1.0, (0, 0, -0.3), 'tint:oak:#8a6a40', segs=6))
    for o in objs:
        o.location = Vector((x, y, z)) + Vector(o.location)
    # tilt the rocket about its base
    import bpy
    pivot = Vector((x, y, z))
    from mathutils import Matrix
    R = Matrix.Translation(pivot) @ Matrix.Rotation(tilt, 4, 'Y') @ Matrix.Translation(-pivot)
    bpy.context.view_layer.update()
    for o in objs:
        o.matrix_world = R @ o.matrix_world
    return objs


def corkscrew_chimney(x, y, z0, top, rng):
    n = 8
    hseg = (top - z0) / n
    for i in range(n):
        b = K.box(f'cork{i}', (0.62, 0.62, hseg + 0.02), (x + math.sin(i * 0.5) * 0.04, y, z0 + hseg * (i + 0.5)), 'brick')
        b.rotation_euler = (0, 0, i * 0.16)
    zt = top
    K.box('cork-cap', (0.82, 0.82, 0.1), (x, y, zt + 0.05), 'sandstone', rot=(0, 0, n * 0.16))
    for k, (dx, dy) in enumerate(((-0.14, 0.0), (0.16, 0.05))):
        ph = rng.uniform(0.45, 0.7)
        K.lathe(f'cork-pot{k}', [(0.1, 0), (0.11, 0.05), (0.08, ph * 0.7), (0.1, ph), (0.07, ph)], (x + dx, y + dy, zt + 0.1), 'tint:sandstone:#d98a5a', segs=10)
        K.empty(f'smoke.cork{k}', (x + dx, y + dy, zt + 0.1 + ph))


def build():
    h = F.House('gambol-and-japes-joke-shop', W)
    h.timber = VIOLET
    h.side_mat = 'brick'
    rng = h.rng
    G, floor = 3.8, 0.32
    h.shopfront(G, floor, [
        {'kind': 'canted', 'x': -1.5, 'w': 2.35, 'h': 1.95, 'sill': 0.55, 'proj': 0.62, 'cols': 2, 'rows': 3, 'facets': 3, 'glow': '#ffcf70'},
        {'kind': 'door', 'x': 0.72, 'w': 1.0, 'h': 2.2, 'transom': 0.38, 'glazed': True, 'fanlight': False, 'leaf': MUSTARD, 'hood': True},
        {'kind': 'flat', 'x': 2.18, 'w': 0.96, 'h': 1.75, 'sill': 0.75, 'cols': 2, 'rows': 4, 'glow': '#d890ff'},
    ], paint=VIOLET, trim=MUSTARD, pilaster='plain', fascia_ground=MUSTARD, piers=(-0.17,))
    # stars along the shopfront cornice
    for k in range(7):
        x = -W / 2 + 0.45 + k * (W - 0.9) / 6
        F.star(f'gf-star{k}', x, -0.2, G + 0.12, 0.1, MUSTARD if k % 2 else VIOLET, depth=0.03, rot=k * 0.3)

    # first floor: jettied, mustard weatherboard, mismatched casements
    yf1 = h.storey(2.9, 'board', [
        Win(-1.35, 0.85, 1.55, 1.25, cols=3, rows=2, frame=VIOLET, box=True, flowers='tint:plaster:#e05ad0'),
        Win(1.65, 0.7, 0.95, 1.45, cols=2, rows=3, frame=VIOLET, shutters=VIOLET),
    ], jetty=0.38, wall_mat=CREAM, hung_mat=MUSTARD, timber=VIOLET, jetty_mat='tint:oak:#4a3424')
    h.sign_board(1, 0.2, G + 1.6, 1.0, 0.32, yf1, MUSTARD)
    # second floor: violet half-timbering, two mismatched windows at different heights
    h.storey(2.7, 'timber', [
        Win(-1.55, 0.95, 0.85, 1.15, cols=2, rows=2, frame=VIOLET),
        Win(0.85, 0.7, 1.45, 1.4, cols=3, rows=3, frame=VIOLET, box=True, flowers='tint:plaster:#f0c030'),
    ], jetty=0.32, wall_mat=CREAM, timber=VIOLET, post_step=0.55, jetty_mat='tint:oak:#4a3424')
    z, yf = h.z, h.yf
    hx = W / 2
    # wildly crooked front gable: long left slope with a kink, apex off-centre, short right slope
    apex = (0.85, z + 4.6)
    prof = [(-hx, z), (-1.7, z + 1.7), apex, (hx, z + 0.55)]
    gable_ops = [Opening(-0.55, 0.55, 1.25, 1.35, arch='segmental', rise=0.25), Opening(0.55, 2.75, 0.5, 0.5, arch='round')]
    h.profile_roof('y', prof, 'slate-tile', front_ov=0.4, ends=(CREAM, 'brick'), barge=VIOLET, fret=True, front_openings=gable_ops,
                   front_base=z, gutter=False)
    for i, o in enumerate(gable_ops):
        h.window(f'gw{i}', Win(o.x, o.z, o.w, o.h, arch=o.arch, rise=o.rise, cols=3 if i == 0 else 1, rows=2 if i == 0 else 1,
                               frame=VIOLET, recess=0.08), z, yf)
    # gable timbers: a crooked collar and studs around the window
    T = VIOLET
    K.timber('g-sole', (-hx + 0.05, yf - 0.05, z + 0.1), (hx - 0.05, yf - 0.05, z + 0.1), 0.16, T)
    K.timber('g-collar', (-1.45, yf - 0.05, z + 2.25), (1.65, yf - 0.05, z + 2.45), 0.13, T)
    for x0, x1 in ((-1.35, -1.35), (0.25, 0.25), (1.3, 1.25), (-2.4, -2.35)):
        top = h.roof_z(x0) - 0.25
        lim = z + 2.2 if -1.25 < x0 < 0.15 else top
        K.timber(f'g-stud{x0:.2f}', (x0, yf - 0.05, z + 0.18), (x1, yf - 0.05, min(lim, top)), 0.12, T)
    # star rosettes along the bargeboards
    lo = yf - 0.4
    for i in range(len(prof) - 1):
        a, b = Vector((prof[i][0], lo - 0.08, prof[i][1])), Vector((prof[i + 1][0], lo - 0.08, prof[i + 1][1]))
        n = max(1, int((b - a).length / 0.75))
        for k in range(n):
            p = a.lerp(b, (k + 0.5) / n)
            F.star(f'bs{i}-{k}', p.x, p.y, p.z - 0.08, 0.11, MUSTARD if (i + k) % 2 else 'brass', depth=0.03, rot=rng.uniform(0, 1))
    rocket(apex[0] - 0.05, lo + 0.05, apex[1] + 0.15)
    corkscrew_chimney(hx - 0.55, 3.6, h.roof_z(hx - 0.55) - 0.6, apex[1] - 0.2, rng)
    h.chimney(-hx + 0.45, 5.6, z + 0.6, apex[1] + 0.2, w=0.6, d=0.6, pots=1)
    h.hang(-hx + 0.3, G + 1.75, yf1, 'Jokes', '#6a4e10', style='cream')
    h.lantern(hx - 0.35, 2.75, 0.0)
    h.finish(lean=0.3, twist=0.14, rack=0.22, sag=0.07, bulge=0.06)
