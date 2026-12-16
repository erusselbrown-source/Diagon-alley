"""Nettle & Gall Apothecary — a 2.3 m sliver of a shop, five storeys tall (original design).

Teal shopfront with a single flat window and a glazed door under a gilt fascia; above, a
pale-green rendered storey carrying a glowing two-storey oriel full of green carboys, then
close-studded timber and a tile-hung top floor, crowned by a needle-steep fretted gable with
a mortar-and-pestle finial and a crooked chimney. The whole thing leans toward the street.
"""
import math

import dakit as K
from fillerkit_r import House, V

W = 2.30
TEAL = 'paint-teal'
EMER = 'paint-emerald'
TIMBER = 'tint:oak:#3a2a1e'
RENDER = 'tint:plaster:#b9d2bf'
FRAME = 'tint:oak:#e8e0d0'


def build():
    h = House('nettle-and-gall-apothecary', W)
    h.shopfront(h=3.75, floor=0.16, paint=TEAL, trim=TEAL, pilaster='panel', fascia_h=0.46, fascia_inset=0.27, pil_w=0.2,
                items=[dict(kind='window', x=-0.42, w=0.92, cols=2, rows=3, theme='apothecary', glow='#9fe0a0'),
                       dict(kind='door', x=0.58, w=0.85, transom=0.36, fanlight=False, glazed=True)],
                glow='#b8f0a8')
    # storey 1: render with a two-light window and a carboy shelf behind
    h.storey(2.75, wall='render', mat=RENDER, jetty=0.22, timber=TIMBER, string=None, quoins='tint:sandstone:#d9d2bc',
             windows=[dict(x=0.0, w=1.3, h=1.4, z=0.75, kind='oriel', proj=0.42, facets=3, cols=2, rows=3, stall=EMER, corbel=EMER,
                           drop=0.55)])
    z_oriel = h.z
    # storey 2: close-studded timber, a narrow casement
    h.storey(2.55, wall='timber', mat='tint:plaster:#e9e2cc', jetty=0.25, timber=TIMBER, pattern='close',
             windows=[dict(x=-0.15, w=0.95, h=1.25, z=0.8, kind='casement', cols=2, rows=3, frame=TIMBER, box=('#d8e070',))])
    # storey 3: tile hung, small window
    h.storey(2.35, wall='tile', mat='tint:plaster:#e9e2cc', jetty=0.2, timber=TIMBER, tile_mat='tint:sandstone:#5e7d6c',
             windows=[dict(x=0.1, w=0.8, h=1.1, z=0.75, kind='sash', cols=2, rows=2)])
    top = h.gable_roof(pitch=66, mat='slate-tile', gable='tint:plaster:#e9e2cc', barge=TIMBER, overhang=0.32, fret=True, jetty=0.18,
                       finial=False)
    # gable: a slit window and a king post
    K.box('ng-king', (0.12, 0.12, top - h.z - 0.9), (0, h.fy - 0.06, h.z + (top - h.z - 0.9) / 2 + 0.1), TIMBER, bevel=0.012)
    for sx in (-1, 1):
        K.box(f'ng-gwin{sx}', (0.26, 0.06, 0.7), (sx * 0.34, h.fy - 0.01, h.z + 0.75), 'interior:#a8e8a0')
        K.box(f'ng-gwfr{sx}', (0.34, 0.08, 0.06), (sx * 0.34, h.fy - 0.03, h.z + 0.37), FRAME)
        K.box(f'ng-gwhd{sx}', (0.34, 0.08, 0.06), (sx * 0.34, h.fy - 0.03, h.z + 1.13), FRAME)
    # mortar-and-pestle finial at the apex
    ay = h.fy - 0.28
    K.lathe('ng-mortar', [(0.07, 0), (0.12, 0.02), (0.13, 0.05), (0.1, 0.06), (0.15, 0.1), (0.2, 0.18), (0.22, 0.28), (0.2, 0.3),
                          (0.16, 0.2), (0.0, 0.16)], (0, ay, top + 0.08), 'brass', segs=14)
    K.cylinder('ng-pestle', 0.035, 0.5, (0.08, ay, top + 0.45), 'brass', segs=8, r2=0.05, rot=(0, -0.45, 0))
    K.cylinder('ng-fpost', 0.05, 0.25, (0, ay, top - 0.02), TIMBER, segs=8)
    # tall crooked chimney on the party wall
    h.chimney(-0.62, 3.6, h=2.6, w=0.55, d=0.5, pots=1, base=top - 1.9, tilt=(0.0, -0.05))
    h.chimney(0.5, 6.4, h=1.5, w=0.5, d=0.45, pots=2, base=top - 1.6)
    # hanging carboy sign anchor and a lantern by the door
    h.hang(-W / 2 + 0.28, 3.75 + 1.1, 'Apothecary', arm=0.9, width=0.52, height=0.62, ground='#0f3a36', y=-0.22)
    h.lantern(W / 2 - 0.14, 2.75, y=-0.02, arm=0.3, glow='#bff0b0')
    h.finish(lean_dx=0.16, lean_dy=-0.28, bulge=0.03)
