"""The Seeker's Shed — a sports-pavilion broom shop (original design).

Emerald shopfront with two windows and a glazed door, a pair of crossed broomsticks over the
fascia. Above, a jettied mustard-weatherboarded storey with a cast-iron viewing gallery like a
stand, a jettied storey of green tile hanging, and a deep-eaved pavilion gable with fretted
bargeboards and a half-timbered sunburst. Three goal hoops of different heights rise from
the ridge, and a winged golden ball tops the gable.
"""
import math

from mathutils import Vector

import dakit as K
from fillerkit_r import House, V

W = 6.45
EM = 'paint-emerald'
MUS = 'paint-mustard'
FRAME = 'tint:oak:#f2ecd8'
TIMBER = 'tint:oak:#3e2a1a'


def broom(name, a, b, r=0.035):
    a, b = Vector(a), Vector(b)
    d = (b - a)
    K.tube(f'{name}-h', [a, b], r, 'tint:oak:#8a6038', segs=6)
    n = d.normalized()
    # bristle cone at b
    c = b + n * 0.35
    o = K.cylinder(f'{name}-br', 0.16, 0.7, c, 'tint:sandstone:#c8a050', segs=8, r2=0.05)
    o.rotation_euler = n.to_track_quat('-Z', 'Y').to_euler()
    K.cylinder(f'{name}-bind', 0.06, 0.08, b, 'brass', segs=8).rotation_euler = n.to_track_quat('Z', 'Y').to_euler()


def build():
    h = House('the-seekers-shed', W, interior='interior:#ffc070')
    G = 3.9
    h.shopfront(h=G, floor=0.16, paint=EM, trim=EM, pilaster='fluted', fascia_h=0.5, fascia_mat=EM, pil_w=0.26, gold='brass',
                items=[dict(kind='window', x=-1.8, w=2.0, cols=4, rows=3, theme='quidditch', frame=FRAME),
                       dict(kind='door', x=0.35, w=1.05, transom=0.4, fanlight=False, glazed=True, case=MUS),
                       dict(kind='window', x=2.1, w=1.5, cols=3, rows=3, theme='quidditch', frame=FRAME)],
                glow='#ffc070', door_leaf='paint-mustard')
    # 1st: mustard weatherboard with a viewing gallery
    fw = dict(w=1.0, h=2.0, z=0.25, kind='casement', cols=2, rows=4, frame=FRAME)
    h.storey(3.0, wall='weather', mat='tint:plaster:#efe6cc', board_mat=MUS, jetty=0.3, timber=TIMBER, frame=FRAME,
             windows=[dict(x=-2.1, **fw), dict(x=0.0, **fw), dict(x=2.1, **fw)])
    z1 = h.z - 3.0
    h.balcony(-W / 2 + 0.05, W / 2 - 0.05, z1 + 0.25, depth=0.7, slab=EM, rail='iron', h=0.95)
    # gallery canopy posts and a lead roof over the gallery
    for x in (-W / 2 + 0.12, -1.05, 1.05, W / 2 - 0.12):
        K.cylinder(f'ss-gp{x:.2f}', 0.05, 2.1, (x, h.fy - 0.64, z1 + 1.3), EM, segs=8)
    c = K.box('ss-canopy', (W - 0.02, 0.85, 0.05), (0, h.fy - 0.38, z1 + 2.42), 'lead')
    c.rotation_euler = (-0.2, 0, 0)
    for k in range(int(W / 0.3)):
        K.box(f'ss-val{k}', (0.12, 0.02, 0.14), (-W / 2 + 0.16 + k * 0.3, h.fy - 0.8, z1 + 2.27), EM, bevel=0.01)
    # 2nd: green tile hanging, two windows
    h.storey(2.6, wall='tile', mat='tint:plaster:#efe6cc', tile_mat='tint:slate:#6a9a74', jetty=0.25, timber=TIMBER, frame=FRAME,
             windows=[dict(x=-1.6, w=1.1, h=1.25, z=0.8, kind='sash', cols=2, rows=3, shutters=MUS),
                      dict(x=1.6, w=1.1, h=1.25, z=0.8, kind='sash', cols=2, rows=3, shutters=MUS)])
    z2 = h.z - 2.6
    broom('ss-broom1', (-0.7, h.fy - 0.12, z2 + 0.45), (0.45, h.fy - 0.12, z2 + 1.7))
    broom('ss-broom2', (0.7, h.fy - 0.17, z2 + 0.45), (-0.45, h.fy - 0.17, z2 + 1.7))
    top = h.gable_roof(pitch=40, mat='slate-tile', gable='tint:plaster:#efe6cc', barge=EM, overhang=0.55, fret=True, jetty=0.25,
                       finial=False, barge_w=0.3)
    zg = h.z
    # sunburst timbers in the gable
    t40 = math.tan(math.radians(40))
    for k in range(7):
        a = math.pi * (k + 1) / 8
        L = 2.4
        while L > 0.3:
            ex, ez = L * math.cos(a), 0.2 + L * math.sin(a)
            if ez < (W / 2 - abs(ex)) * t40 - 0.35:
                break
            L -= 0.05
        h.beam((0, h.fy - 0.04, zg + 0.2), (L * math.cos(a), h.fy - 0.04, zg + 0.2 + L * math.sin(a)), 0.09, TIMBER)
    h.beam((-W / 2 + 0.2, h.fy - 0.04, zg + 0.12), (W / 2 - 0.2, h.fy - 0.04, zg + 0.12), 0.14, TIMBER)
    K.cylinder('ss-hub', 0.25, 0.08, (0, h.fy - 0.08, zg + 0.22), MUS, segs=14, rot=(math.pi / 2, 0, 0))
    # three goal hoops on the ridge
    for k, (y, hh) in enumerate(((1.6, 2.0), (3.0, 2.6), (4.4, 1.7))):
        zb = top - 0.05
        K.cylinder(f'ss-hp{k}', 0.035, hh, (0, y, zb + hh / 2), MUS, segs=6)
        K.tube(f'ss-hr{k}', [V(0.34 * math.sin(2 * math.pi * i / 16), y, zb + hh + 0.34 - 0.34 * math.cos(2 * math.pi * i / 16)) for i in range(17)],
               0.03, MUS, segs=6)
    # winged golden ball at the gable apex
    ay = h.fy - 0.5
    K.cylinder('ss-fpost', 0.04, 0.45, (0, ay, top + 0.18), EM, segs=6)
    K.lathe('ss-snitch', [(0.0, -0.12), (0.08, -0.1), (0.12, 0.0), (0.08, 0.1), (0.0, 0.12)], (0, ay, top + 0.55), 'brass', segs=12)
    for sx in (-1, 1):
        bm = K.bmesh.new()
        pts = [(0.1, 0.0), (0.35, 0.18), (0.6, 0.22), (0.5, 0.08), (0.42, 0.0), (0.3, -0.04)]
        vs = [bm.verts.new((sx * x, ay, top + 0.55 + z)) for (x, z) in pts]
        bm.faces.new(vs if sx > 0 else list(reversed(vs)))
        K.bmesh.ops.triangulate(bm, faces=bm.faces)
        wing = K.new_obj(f'ss-wing{sx}', bm, 'tint:plaster:#f4f0e4')
        sol = wing.modifiers.new('s', 'SOLIDIFY'); sol.thickness = 0.02
        K.bpy.context.view_layer.objects.active = wing
        K.bpy.ops.object.modifier_apply(modifier='s')
    h.chimney(-2.3, 5.2, h=1.8, w=0.7, d=0.55, pots=2, mat='tint:brick:#9a6050')
    h.hang(W / 2 - 0.3, G - 0.25, 'Quidditch', arm=0.9, width=0.66, height=0.44, ground='#143a24', style='cream', y=0.0)
    h.lantern(-W / 2 + 0.2, G - 1.25, y=0.0, arm=0.34)
    h.finish(lean_dx=-0.06, lean_dy=-0.12, bulge=0.04)
