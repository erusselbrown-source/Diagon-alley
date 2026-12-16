"""Mr Pinchbeck's Junk Shop — a ramshackle, heavily leaning curio shop (original design).

Charcoal shopfront with a sagging bay and a narrow side window; above, an ochre-limewashed
timber-framed storey that jetties far out, with a boarded-up window, a stopped clock and a
patch of weatherboard nailed over the plaster; a second jettied storey of tarred weather-
boarding with mismatched windows and an old cartwheel; all under a lopsided catslide gable
with a crooked dormer, a leaning brick chimney and a tin stovepipe with a cowl.
"""
import math

from mathutils import Vector

import dakit as K
from fillerkit_r import House, V

W = 5.92
CH = 'paint-charcoal'
OCH = 'paint-ochre'
TIMBER = 'tint:oak:#3a2c22'
LIME = 'tint:plaster:#dcc48c'
TAR = 'tint:oak:#4a4038'
FRAME = 'tint:oak:#d8ccb0'


def wheel(name, x, y, z, r, mat):
    K.lathe(f'{name}-rim', [(r - 0.07, -0.04), (r, -0.04), (r, 0.04), (r - 0.07, 0.04)], (x, y, z), mat, segs=20).rotation_euler = (math.pi / 2, 0, 0)
    K.cylinder(f'{name}-hub', 0.11, 0.18, (x, y - 0.04, z), mat, segs=10, rot=(math.pi / 2, 0, 0))
    for k in range(10):
        a = k * math.pi / 5
        K.box(f'{name}-sp{k}', (r - 0.1, 0.035, 0.04), (x + (r / 2) * math.cos(a), y, z + (r / 2) * math.sin(a)), mat, rot=(0, -a, 0))


def build():
    h = House('mr-pinchbecks-junk-shop', W, interior='interior:#ffb060')
    G = 3.75
    h.shopfront(h=G, floor=0.32, paint=CH, trim=CH, pilaster='panel', fascia_h=0.5, fascia_mat=CH, pil_w=0.24, gold='tint:sandstone:#c8a050',
                items=[dict(kind='bay', x=-1.35, w=2.5, proj=0.5, facets=4, cols=2, rows=4, theme='curios', frame=FRAME, stall=CH),
                       dict(kind='door', x=0.9, w=1.0, transom=0.36, fanlight=False, glazed=True, case=OCH),
                       dict(kind='window', x=2.2, w=0.62, cols=1, rows=4, theme='curios', frame=FRAME)],
                glow='#ffa850', door_leaf='paint-ochre')
    # 1st floor: deep jetty, braced timber frame
    h.storey(2.85, wall='timber', mat=LIME, jetty=0.42, timber=TIMBER, pattern='braced', post_step=0.75,
             windows=[dict(x=-1.55, w=1.75, h=1.25, z=0.85, kind='casement', cols=4, rows=3, frame=TIMBER, box=('#d06030',)),
                      dict(x=1.55, w=0.85, h=1.2, z=0.95, kind='boarded', cols=2, rows=2, frame=TIMBER)])
    z1 = h.z - 2.85
    fy1 = h.fy
    # stopped clock between the windows
    K.cylinder('pb-clock', 0.42, 0.08, (0.05, fy1 - 0.08, z1 + 1.55), CH, segs=20, rot=(math.pi / 2, 0, 0))
    K.cylinder('pb-face', 0.35, 0.02, (0.05, fy1 - 0.13, z1 + 1.55), 'tint:plaster:#efe6cc', segs=20, rot=(math.pi / 2, 0, 0))
    K.box('pb-hand1', (0.03, 0.015, 0.28), (0.05, fy1 - 0.15, z1 + 1.65), CH, rot=(0, 0.3, 0))
    K.box('pb-hand2', (0.02, 0.015, 0.22), (0.12, fy1 - 0.155, z1 + 1.5), CH, rot=(0, 2.2, 0))
    for k in range(12):
        a = k * math.pi / 6
        K.box(f'pb-tick{k}', (0.02, 0.01, 0.05), (0.05 + 0.3 * math.cos(a), fy1 - 0.145, z1 + 1.55 + 0.3 * math.sin(a)), CH, rot=(0, -a + math.pi / 2, 0))
    # weatherboard patch nailed over the plaster
    for k in range(4):
        b = K.box(f'pb-patch{k}', (0.9 - k * 0.05, 0.025, 0.2), (2.2 + k * 0.02, fy1 - 0.08, z1 + 0.35 + k * 0.17), 'tint:oak:#8a6a48', bevel=0.006)
        b.rotation_euler = (0, 0.04 * (k - 1.5), 0)
    # 2nd floor: tarred weatherboard, mismatched windows, a cartwheel
    h.storey(2.6, wall='weather', mat=LIME, board_mat=TAR, jetty=0.32, timber=TIMBER, frame=FRAME,
             windows=[dict(x=-1.85, w=0.8, h=1.2, z=0.8, kind='sash', cols=2, rows=3, shutters=OCH),
                      dict(x=1.2, w=1.3, h=0.95, z=1.0, kind='casement', cols=3, rows=2, frame=TIMBER),
                      dict(x=-0.55, w=0.6, h=0.6, z=1.45, kind='sash', cols=1, rows=1, arch='round')])
    wheel('pb-wheel', 2.45, h.fy - 0.08, h.z - 2.6 + 1.4, 0.42, 'tint:oak:#6a5034')
    # lopsided catslide gable: long slope to the left, short steep slope to the right
    hx = W / 2
    top = h.gable_roof(prof=[(-hx, 0.0), (0.85, 3.55), (hx, 1.35)], mat='slate-tile', gable=LIME, barge=TIMBER, overhang=0.32, jetty=0.22,
                       fret=False, finial=True)
    zg = h.z
    # gable: a crooked two-light window and timbers
    for x0, x1 in ((-1.6, 0.6), (0.9, 2.6)):
        h.beam((x0, h.fy - 0.04, zg + 0.2), (x1, h.fy - 0.04, zg + 0.2), 0.12, TIMBER)
    h.beam((0.85, h.fy - 0.04, zg + 0.2), (0.85, h.fy - 0.04, top - 0.25), 0.13, TIMBER)
    h.beam((-1.6, h.fy - 0.04, zg + 0.3), (0.75, h.fy - 0.04, zg + 2.3), 0.1, TIMBER)
    K.box('pb-gwin', (0.75, 0.06, 0.7), (1.55, h.fy - 0.0, zg + 0.95), 'interior:#ffb060', rot=(0, 0.06, 0))
    for (sx, sz) in ((0.82, 0.06), (0.06, 0.78)):
        for k in (-1, 1):
            off = (k * 0.38, 0) if sx < 0.5 else (0, k * 0.36)
            K.box(f'pb-gwf{sx}{k}', (sx, 0.08, sz), (1.55 + off[0], h.fy - 0.03, zg + 0.95 + off[1]), TIMBER, rot=(0, 0.06, 0))
    K.box('pb-gwm', (0.04, 0.08, 0.7), (1.55, h.fy - 0.03, zg + 0.95), TIMBER, rot=(0, 0.06, 0))
    # leaning brick chimney and a tin stovepipe with a cowl
    h.chimney(-1.9, 3.8, h=2.3, w=0.7, d=0.55, pots=2, base=zg + 1.0, tilt=(0.05, 0.09))
    px, py = 2.2, 5.5
    K.cylinder('pb-pipe', 0.09, 2.4, (px, py, zg + 1.6), 'iron', segs=8)
    K.cylinder('pb-pipe2', 0.09, 0.9, (px + 0.18, py, zg + 3.1), 'iron', segs=8, rot=(0, 0.5, 0))
    K.lathe('pb-cowl', [(0.1, 0), (0.22, 0.1), (0.22, 0.14), (0.05, 0.28), (0.0, 0.3)], (px + 0.4, py, zg + 3.45), 'iron', segs=8)
    K.empty('smoke.pipe', (px + 0.4, py, zg + 3.5))
    # junk: a hanging birdcage on a bracket by the door
    bx, by, bz = -0.05, -0.05, G + 0.7
    K.tube('pb-cagearm', K.bezier_path((bx, by, bz + 0.6), (bx, by - 0.4, bz + 0.7), (bx, by - 0.7, bz + 0.6), (bx, by - 0.75, bz + 0.45)), 0.014, 'iron')
    K.lathe('pb-cage', [(0.0, -0.02), (0.2, 0.0), (0.2, 0.04), (0.18, 0.42), (0.1, 0.56), (0.0, 0.6)], (bx, by - 0.75, bz - 0.2), 'brass', segs=8)
    h.hang(W / 2 - 0.3, G + 1.05, 'Curios', arm=0.95, width=0.6, height=0.44, ground='#201c1a', style='gold', y=fy1)
    h.lantern(-W / 2 + 0.18, G - 1.2, y=0.0, arm=0.34, glow='#ffb050')
    h.finish(lean_dx=0.22, lean_dy=-0.32, bulge=0.09)
