"""Dr Filibuster's Fireworks — a 2.4 m sliver that ends in a rocket (original design).

Violet shopfront with a narrow window and a door; a brick storey with a round-headed window
ringed by gilt stars; a mustard weatherboarded storey; a jettied violet tile-hung storey;
then, instead of a gable, a round drum turret with porthole windows rising into a striped
rocket nose-cone with four fins and a brass tip, standing proud of a steep slate roof.
"""
import math

from mathutils import Vector

import dakit as K
from fillerkit_r import House, V

W = 2.40
VIO = 'paint-violet'
MUS = 'paint-mustard'
FRAME = 'tint:oak:#f0e8d0'


def star(name, x, y, z, r, mat):
    bm = K.bmesh.new()
    pts = []
    for i in range(10):
        a = math.pi / 2 + i * math.pi / 5
        rr = r if i % 2 == 0 else r * 0.42
        pts.append((x + rr * math.cos(a), z + rr * math.sin(a)))
    f = [bm.verts.new((px, y, pz)) for (px, pz) in pts]
    b = [bm.verts.new((px, y + 0.03, pz)) for (px, pz) in pts]
    for i in range(10):
        j = (i + 1) % 10
        bm.faces.new((f[i], f[j], b[j], b[i]))
    c0 = bm.verts.new((x, y - 0.01, z)); c1 = bm.verts.new((x, y + 0.03, z))
    for i in range(10):
        j = (i + 1) % 10
        bm.faces.new((f[j], f[i], c0)); bm.faces.new((b[i], b[j], c1))
    K.bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return K.new_obj(name, bm, mat)


def build():
    h = House('dr-filibusters-fireworks', W, interior='interior:#ffb070')
    G = 3.8
    h.shopfront(h=G, floor=0.16, paint=VIO, trim=VIO, pilaster='fluted', fascia_h=0.48, fascia_mat=MUS, pil_w=0.2, fascia_inset=0.26,
                items=[dict(kind='window', x=-0.45, w=0.95, cols=2, rows=3, theme='jokes', frame=FRAME),
                       dict(kind='door', x=0.62, w=0.85, transom=0.38, fanlight=False, glazed=True, case=MUS)],
                glow='#ffb060', door_leaf='paint-mustard')
    # 1st: brick with a round-headed window ringed by stars
    h.storey(2.8, wall='brick', mat='tint:brick:#9a6a5a', string='tint:sandstone:#e0d4b8', frame=FRAME,
             windows=[dict(x=0.0, w=1.0, h=1.6, z=0.7, kind='sash', cols=2, rows=4, arch='round', arch_trim='tint:sandstone:#e0d4b8')])
    z1 = h.z - 2.8
    for k in range(7):
        a = math.pi * k / 6
        star(f'df-star{k}', 0.82 * math.cos(a), -0.02, z1 + 1.8 + 0.82 * math.sin(a) * 0.9, 0.09, 'brass')
    # 2nd: mustard weatherboard, jettied, a three-light casement
    h.storey(2.6, wall='weather', mat='tint:plaster:#efe6cc', board_mat=MUS, jetty=0.28, timber=VIO, frame=FRAME,
             windows=[dict(x=0.0, w=1.35, h=1.2, z=0.8, kind='casement', cols=3, rows=2, shutters=VIO)])
    # 3rd: violet tile hanging, jettied, small window
    h.storey(2.3, wall='tile', mat='tint:plaster:#efe6cc', tile_mat='tint:slate:#8a7ab8', jetty=0.22, timber=VIO, frame=FRAME,
             windows=[dict(x=0.0, w=0.8, h=1.0, z=0.75, kind='sash', cols=2, rows=2)])
    zt = h.z
    # roof behind the rocket: steep slate gable
    fy = h.fy
    cy = fy + 1.05
    # lead flat in front of the roof, with a low violet parapet; the slate gable starts behind the rocket
    K.box('df-flat', (W, 2.2, 0.08), (0, fy + 1.1, zt + 0.04), 'lead')
    K.box('df-para', (W, 0.16, 0.36), (0, fy + 0.08, zt + 0.18), VIO, bevel=0.02)
    K.box('df-parac', (W, 0.22, 0.06), (0, fy + 0.08, zt + 0.39), MUS, bevel=0.015)
    h.fy = fy + 2.1
    top = h.gable_roof(pitch=55, mat='slate-tile', gable='tint:brick:#9a6a5a', barge=VIO, overhang=0.1, finial=False)
    h.fy = fy
    # ---- the rocket: drum turret, banded nose cone, fins, brass tip
    R = 1.02
    K.lathe('df-drum', [(R, 0), (R, 1.7), (0.0, 1.7)], (0, cy, zt - 0.02), MUS, segs=20)
    for zz in (0.0, 1.62):
        K.lathe(f'df-band{zz}', [(R + 0.06, 0), (R + 0.06, 0.12), (R, 0.12)], (0, cy, zt + zz), VIO, segs=20)
    for k, a in enumerate((-0.45, 0.45)):
        x, y = R * math.sin(a), cy - R * math.cos(a)
        p = K.lathe(f'df-port{k}', [(0.24, 0), (0.3, 0.0), (0.3, 0.08), (0.24, 0.08)], (x, y, zt + 0.85), 'brass', segs=14)
        p.rotation_euler = (math.pi / 2, 0, a)
        K.cylinder(f'df-portg{k}', 0.25, 0.02, (x + 0.02 * math.sin(a), y + 0.04, zt + 0.85), 'interior:#ffb070', segs=14, rot=(math.pi / 2, 0, a))
    nose = []
    bands = 6
    for b in range(bands):
        z0, z1_ = 1.7 + b * 0.5, 1.7 + (b + 1) * 0.5
        r0 = R * math.cos(math.pi / 2 * (b / bands)) ** 0.8
        r1 = R * math.cos(math.pi / 2 * ((b + 1) / bands)) ** 0.8
        K.lathe(f'df-nose{b}', [(r0, z0), (r1 + 0.001, z1_)] + ([(0.0, z1_)] if b == bands - 1 else []), (0, cy, zt), VIO if b % 2 == 0 else MUS, segs=20)
    K.lathe('df-tip', [(0.06, 0), (0.08, 0.1), (0.03, 0.4), (0.0, 0.7)], (0, cy, zt + 1.7 + bands * 0.5 - 0.05), 'brass', segs=10)
    # fins
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        bm = K.bmesh.new()
        pr = [(R - 0.05, 0.0), (R + 0.55, -0.25), (R + 0.5, 0.25), (R - 0.05, 1.2)]
        f = [bm.verts.new((r, -0.04, z)) for (r, z) in pr]
        b = [bm.verts.new((r, 0.04, z)) for (r, z) in pr]
        bm.faces.new(f); bm.faces.new(list(reversed(b)))
        for i in range(4):
            j = (i + 1) % 4
            bm.faces.new((f[i], f[j], b[j], b[i]))
        K.bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        fin = K.new_obj(f'df-fin{k}', bm, VIO)
        fin.rotation_euler = (0, 0, a)
        fin.location = (0, cy, zt + 0.05)
    # stars scattered over the nose
    for k, (a, zz) in enumerate([(-0.5, 2.1), (0.3, 2.6), (-0.15, 3.3), (0.45, 3.7)]):
        r = R * math.cos(math.pi / 2 * ((zz - 1.7) / 3.0)) ** 0.8
        star(f'df-ns{k}', r * math.sin(a), cy - r * math.cos(a) - 0.04, zt + zz, 0.1, 'brass')
    h.top_z = zt + 1.7 + bands * 0.5
    h.chimney(0.6, 5.6, h=1.5, w=0.55, d=0.5, pots=2, base=top - 1.0, mat='tint:brick:#9a6a5a')
    # rocket-shaped hanging sign anchor and a lantern
    h.hang(W / 2 - 0.25, G + 1.2, 'Fireworks', arm=0.9, width=0.48, height=0.66, ground='#2a1240', style='gold', y=0.0)
    h.lantern(-W / 2 + 0.14, G - 1.2, y=-0.02, arm=0.3, glow='#ffc070')
    h.finish(lean_dx=0.12, lean_dy=-0.22, bulge=0.03)
