"""The Owlery Mews — a wide owl emporium with a dovecote gablet (original design).

Charcoal shopfront with twin bowed windows either side of a hooded door. Ochre plaster
between charcoal timbers on the jettied first floor, with an iron perch rail along the
sills where owls sit; brass cages hang on hooks beneath the jetty. A slate-hung second
floor and a steep side-gabled roof, out of which a timber dovecote gablet rises, pierced
by rows of arched owl holes with landing ledges and topped by a little louvred lantern.
"""
import math

from mathutils import Vector

import dakit as K
import fillerkit as F
from fillerkit import Win, Opening

W = 8.35
CHAR = 'paint-charcoal'
OCHRE = 'paint-ochre'
PLASTER = 'tint:plaster:#d2a65c'
TIMBER = 'tint:oak:#2e2a26'


def build():
    h = F.House('the-owlery-mews', W)
    h.timber = TIMBER
    rng = h.rng
    hx = W / 2
    G, floor = 3.8, 0.16
    h.shopfront(G, floor, [
        {'kind': 'bow', 'x': -2.5, 'w': 2.5, 'h': 1.9, 'sill': 0.6, 'proj': 0.6, 'cols': 2, 'rows': 4, 'facets': 5, 'glow': '#ffb860'},
        {'kind': 'door', 'x': 0.0, 'w': 1.1, 'h': 2.25, 'transom': 0.42, 'glazed': True, 'fanlight': True, 'leaf': CHAR, 'hood': True},
        {'kind': 'bow', 'x': 2.5, 'w': 2.5, 'h': 1.9, 'sill': 0.6, 'proj': 0.6, 'cols': 2, 'rows': 4, 'facets': 5, 'glow': '#ffc878'},
    ], paint=CHAR, trim=OCHRE, pilaster='fluted', piers=(-1.0, 1.0), fascia_ground=CHAR, fascia_h=0.52)
    # brass cages on hooks beneath the jetty
    for i, x in enumerate((-3.75, 3.75, -1.0)):
        K.tube(f'hook{i}', [Vector((x, -0.05, G - 0.05)), Vector((x, -0.3, G - 0.05)), Vector((x, -0.3, G - 0.2))], 0.012, 'iron', segs=4)
        F.cage(f'cg{i}', x, -0.3, G - 0.2, r=0.15 if i % 2 else 0.18, h=0.36)
    # first floor: timbered, perch rail with owls along the sills
    yf1 = h.storey(2.9, 'timber', [
        Win(-2.7, 0.8, 1.35, 1.3, cols=3, rows=2, frame=TIMBER),
        Win(0.0, 0.8, 1.35, 1.3, cols=3, rows=2, frame=TIMBER),
        Win(2.7, 0.8, 1.35, 1.3, cols=3, rows=2, frame=TIMBER, lit=F.DIM),
    ], jetty=0.38, wall_mat=PLASTER, frame=TIMBER, timber=TIMBER, post_step=0.7, jetty_mat=TIMBER)
    pz = G + 0.62
    K.tube('perch', [Vector((-hx + 0.25, yf1 - 0.42, pz)), Vector((hx - 0.25, yf1 - 0.42, pz))], 0.03, 'tint:oak:#5a3e26', segs=8)
    for x in (-3.8, -1.35, 1.35, 3.8):
        K.tube(f'perch-br{x:.1f}', [Vector((x, yf1 - 0.02, pz - 0.3)), Vector((x, yf1 - 0.42, pz - 0.02))], 0.018, 'iron', segs=5)
        K.tube(f'perch-br2{x:.1f}', [Vector((x, yf1 - 0.02, pz)), Vector((x, yf1 - 0.42, pz))], 0.014, 'iron', segs=5)
    owls = [(-3.3, 1.0, 'tint:oak:#8a6a48', 0.3), (-1.9, 0.85, 'tint:plaster:#f0e6d0', -0.4), (0.6, 0.95, 'tint:oak:#8a6a48', 0.1),
            (2.0, 0.8, 'tint:oak:#8a6a48', -0.2), (3.45, 0.9, 'tint:oak:#8a6a48', 0.5)]
    for i, (x, s, m, yaw) in enumerate(owls):
        F.owl(f'owl{i}', x, yf1 - 0.42, pz + 0.025, s=s, body=m, face='tint:plaster:#f0e6d0', yaw=yaw)
    # second floor: slate-hung, four small windows, trade board in the middle
    yf2 = h.storey(2.6, 'tile', [
        Win(-3.1, 0.7, 0.8, 1.15, cols=2, rows=2, frame=TIMBER),
        Win(-1.35, 0.7, 0.8, 1.15, cols=2, rows=2, frame=TIMBER, lit=F.DIM),
        Win(1.35, 0.7, 0.8, 1.15, cols=2, rows=2, frame=TIMBER),
        Win(3.1, 0.7, 0.8, 1.15, cols=2, rows=2, frame=TIMBER),
    ], jetty=0.3, wall_mat=PLASTER, timber=TIMBER, hung_mat='tint:slate-tile:#6a6660', hung_course=0.15, jetty_mat=TIMBER)
    h.sign_board(1, 0.0, G + 2.9 + 1.25, 1.2, 0.36, yf2, CHAR, frame='brass')
    z, yf = h.z, h.yf
    D = h.D
    ym = (yf + D) / 2
    rz = z + (ym - yf) * math.tan(math.radians(42))
    h.profile_roof('x', [(yf - 0.05, z), (ym, rz), (D, z)], 'slate-tile', eave=0.3, ends=('brick', 'brick'), course=0.23)
    for sx in (-1, 1):
        h.chimney(sx * (hx - 0.45), ym + 0.6, rz - 1.0, rz + 1.3, w=0.7, d=0.7, pots=2 if sx > 0 else 3)
    # dovecote gablet: rows of arched owl holes with landing ledges
    gw = 2.8
    gy = yf - 0.1
    gz = z + 0.02
    gpk = gz + 3.0
    holes = []
    for r, n in enumerate((4, 3, 2, 1)):
        for k in range(n):
            x = (k - (n - 1) / 2) * 0.46
            holes.append(Opening(x, 0.2 + r * 0.58, 0.22, 0.32, arch='round'))
    h.profile_roof('y', [(-gw / 2, gz), (0.0, gpk), (gw / 2, gz)], 'slate-tile', a0=gy, a1=gy + 3.6, front_ov=0.25, ends=('tint:oak:#c8a878', None),
                   barge=TIMBER, fret=True, front_openings=holes, front_base=gz, gutter=False, finial=OCHRE)
    F.gable_room('dove-dark', [(-gw / 2, gz), (gw / 2, gz), (0.0, gpk)], gy + 0.31, F.DIM, shrink=0.1)
    for i, o in enumerate(holes):
        K.box(f'ledge{i}', (0.36, 0.2, 0.04), (o.x, gy - 0.08, gz + o.z - 0.02), 'tint:oak:#5a3e26')
    for r in range(4):
        K.box(f'dove-band{r}', (gw * (1 - (0.14 + r * 0.58) / 3.0) - 0.2, 0.05, 0.06), (0, gy - 0.03, gz + 0.12 + r * 0.58), TIMBER)
    # little louvred lantern on the ridge above the gablet
    lz = rz - 0.05
    lyy = ym - 0.2
    K.box('lant-base', (0.8, 0.8, 0.3), (0, lyy, lz + 0.15), 'tint:oak:#c8a878', bevel=0.02)
    for k in range(4):
        K.box(f'lant-post{k}', (0.08, 0.08, 0.6), ((-0.33 if k % 2 else 0.33), lyy + (-0.33 if k < 2 else 0.33), lz + 0.6), TIMBER)
    for j in range(4):
        K.box(f'lant-louvre{j}', (0.6, 0.04, 0.1), (0, lyy - 0.33, lz + 0.4 + j * 0.13), TIMBER, rot=(0.6, 0, 0))
    K.box('lant-dark', (0.6, 0.6, 0.6), (0, lyy, lz + 0.6), F.DIM)
    K.cylinder('lant-roof', 0.62, 0.55, (0, lyy, lz + 1.18), 'lead', segs=4, r2=0.02, rot=(0, 0, math.pi / 4))
    K.lathe('lant-fin', [(0.04, 0), (0.05, 0.08), (0.02, 0.15), (0.04, 0.22), (0.0, 0.4)], (0, lyy, lz + 1.44), 'brass', segs=8)
    F.owl('owl-top', 0.0, gy - 0.3, gpk - 0.12, s=0.9, body='tint:oak:#8a6a48')
    h.hang(-hx + 0.3, G + 1.9, yf1, 'Owls', '#2a2622')
    h.lantern(-1.0, 2.95, -0.15, arm=0.3)
    h.finish(lean=0.24, twist=0.08, rack=0.18, sag=0.07, bulge=0.06)
