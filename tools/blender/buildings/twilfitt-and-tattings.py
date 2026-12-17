"""Twilfitt & Tatting's — a refined Regency bow-fronted tailor (original design).

Plum shopfront of fluted columns with two bowed display windows either side of a door with
a radiating fanlight. Above, cream stucco with rusticated quoins: a two-storey bow of curved
sashes rises up the middle of the facade, flanked by tall French windows with cast-iron
balconettes; a copper-green tented canopy hoods the first-floor bow. A dentilled cornice,
balustraded parapet and a central pediment with the trade board crown it.
"""
import math

import dakit as K
from fillerkit_r import House, V

W = 7.45
PLUM = 'paint-plum'
VIO = 'paint-violet'
STUCCO = 'tint:plaster:#efe4d0'
STONE = 'tint:sandstone:#eae0cb'
FRAME = 'tint:oak:#f4efe4'
COPPER = 'tint:copper:#7fb8a0'


def build():
    h = House('twilfitt-and-tattings', W, interior='interior:#ffc89a')
    G = 4.15
    h.shopfront(h=G, floor=0.16, paint=PLUM, trim=PLUM, pilaster='fluted', fascia_h=0.52, fascia_mat=PLUM, pil_w=0.28, gold='brass',
                items=[dict(kind='bay', x=-2.3, w=2.45, proj=0.45, facets=5, cols=2, rows=3, theme='robes', frame=FRAME, stall=PLUM),
                       dict(kind='door', x=0.0, w=1.1, transom=0.55, fanlight=True, glazed=False, case=STONE),
                       dict(kind='bay', x=2.3, w=2.45, proj=0.45, facets=5, cols=2, rows=3, theme='robes', frame=FRAME, stall=PLUM)],
                glow='#ffd0a0', door_leaf='paint-plum')
    # 1st floor: central bow, tall French windows with balconettes
    fw = dict(w=1.0, h=2.2, z=0.2, kind='sash', cols=2, rows=4, hood=STONE, frame=FRAME)
    h.storey(3.3, wall='render', mat=STUCCO, string=STONE, quoins=STONE, frame=FRAME, sill_mat=STONE,
             windows=[dict(x=-2.55, **fw), dict(x=0.0, w=2.3, h=2.05, z=0.55, kind='oriel', proj=0.6, facets=5, cols=1, rows=3,
                                                  stall=STUCCO, corbel=STONE, drop=0.12), dict(x=2.55, **fw)])
    z1 = h.z - 3.3
    for x in (-2.55, 2.55):
        h.balcony(x - 0.62, x + 0.62, z1 + 0.2, depth=0.3, y=0.0, slab=STONE, h=0.75)
    # copper tented canopy over the 1st-floor bow
    cz = z1 + 3.05
    pts = []
    for i in range(9):
        a = math.pi * i / 8
        pts.append(V(-1.45 * math.cos(a), -0.95 * math.sin(a) ** 0.85, cz - 0.55))
    bm = K.bmesh.new()
    ring = [bm.verts.new(p) for p in pts]
    tip = [bm.verts.new((p.x * 0.65, 0.0, cz + 0.12)) for p in pts]
    mid = [bm.verts.new((p.x * 0.85, p.y * 0.55, cz - 0.28)) for p in pts]
    for i in range(8):
        bm.faces.new((ring[i], ring[i + 1], mid[i + 1], mid[i]))
        bm.faces.new((mid[i], mid[i + 1], tip[i + 1], tip[i]))
    K.bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    can = K.new_obj('tw-canopy', bm, COPPER)
    sol = can.modifiers.new('s', 'SOLIDIFY'); sol.thickness = 0.03
    K.bpy.context.view_layer.objects.active = can
    K.bpy.ops.object.modifier_apply(modifier='s')
    K.tube('tw-canrim', pts, 0.025, 'brass', segs=5)
    for i in range(0, 9, 2):
        K.lathe(f'tw-tass{i}', [(0.0, 0), (0.04, -0.03), (0.03, -0.12), (0.0, -0.16)], (pts[i].x, pts[i].y, pts[i].z), 'brass', segs=6)
    # 2nd floor: bow continues, sashes either side
    sw = dict(w=0.95, h=1.6, z=0.6, kind='sash', cols=2, rows=3, frame=FRAME, arch_trim=STONE)
    h.storey(2.9, wall='render', mat=STUCCO, string=STONE, quoins=None, frame=FRAME, sill_mat=STONE,
             windows=[dict(x=-2.55, **sw), dict(x=0.0, w=2.1, h=1.55, z=0.6, kind='oriel', proj=0.55, facets=5, cols=2, rows=3,
                                                  stall=STUCCO, corbel=STONE, drop=0.05), dict(x=2.55, **sw)])
    zt = h.z
    # dentilled cornice
    K.sweep('tw-corn', K.PROFILE['cornice'], [V(-W / 2, 0, zt - 0.3), V(W / 2, 0, zt - 0.3)], STONE)
    for k in range(int(W / 0.2)):
        K.box(f'tw-dent{k}', (0.08, 0.08, 0.09), (-W / 2 + 0.12 + k * 0.2, -0.04, zt - 0.32), STONE)
    # parapet: balustrade wings, central pediment carrying the trade board
    h.balustrade(-W / 2, W / 2, zt - 0.08, -0.04, h=0.85, mat=STONE, pedestals=(-W / 2 + 0.16, -1.55, 1.55, W / 2 - 0.16))
    pz = zt + 0.77
    h.prism([(-1.55, zt - 0.08), (1.55, zt - 0.08), (1.55, pz), (-1.55, pz)], -0.04, 0.26, STUCCO)
    h.prism([(-1.75, pz), (1.75, pz), (0.0, pz + 0.95)], -0.12, 0.26, STONE)
    h.prism([(-1.45, pz + 0.12), (1.45, pz + 0.12), (0.0, pz + 0.82)], -0.14, -0.1, PLUM)
    h.board(0.0, zt + 0.36, 2.4, 0.5, PLUM, y=-0.04, index=1)
    K.lathe('tw-acro', [(0.0, 0), (0.12, 0), (0.08, 0.1), (0.14, 0.22), (0.06, 0.36), (0.0, 0.42)], (0, 0.04, pz + 0.9), STONE, segs=10)
    for px in (-W / 2 + 0.16, W / 2 - 0.16):
        K.lathe(f'tw-urn{px}', [(0.0, 0), (0.12, 0.0), (0.08, 0.06), (0.16, 0.18), (0.14, 0.3), (0.06, 0.34), (0.08, 0.4), (0.0, 0.44)],
                (px, 0.1, zt + 0.81), STONE, segs=10)
    h.eaves_roof(pitch=28, mat='slate-tile', end_mat='brick', fascia=STONE, overhang=0.0, course=0.25, gutter=None)
    for x in (-3.3, 3.3):
        h.chimney(x - (0.25 if x > 0 else -0.25), 3.6, h=1.6, w=1.0, d=0.6, pots=2, base=h.top_z - 1.0, mat=STUCCO)
    h.hang(-W / 2 + 0.3, G + 1.6, 'Robes', arm=1.0, width=0.62, height=0.46, ground='#3a1226', style='gold', y=0.0)
    h.lantern(W / 2 - 0.2, G - 1.2, y=-0.0, arm=0.34)
    h.finish(lean_dx=0.03, lean_dy=-0.05, bulge=0.0)
