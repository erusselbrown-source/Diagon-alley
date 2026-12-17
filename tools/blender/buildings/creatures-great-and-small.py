"""Creatures Great & Small — a polychrome-brick menagerie under a shaped Dutch gable (original design).

Teal shopfront with two wide windows and a central door between rusticated piers; above,
red brick banded in mustard, a row of three segmental-headed windows with hanging birdcages
on scrolled brackets, then a shaped (scrolled) Dutch gable with an arched window and a round
plaque, a carved stone cat on the apex, and an open hexagonal dovecote cupola on the ridge.
"""
import math

from mathutils import Vector

import dakit as K
from fillerkit_r import House, V

W = 5.60
TEAL = 'paint-teal'
MUS = 'paint-mustard'
BRICK = 'tint:brick:#b0705a'
BAND = 'tint:brick:#e8c070'
STONE = 'tint:sandstone:#e6dcc4'
FRAME = 'tint:oak:#f0ead8'


def birdcage(name, x, y, z):
    K.tube(f'{name}-arm', K.bezier_path((x, y, z + 0.55), (x, y - 0.35, z + 0.65), (x, y - 0.6, z + 0.6), (x, y - 0.62, z + 0.42)), 0.013, 'iron')
    K.lathe(f'{name}-cage', [(0.0, -0.02), (0.17, 0.0), (0.17, 0.04), (0.15, 0.36), (0.08, 0.46), (0.0, 0.5)], (x, y - 0.62, z - 0.12), 'brass', segs=8)
    K.cylinder(f'{name}-bird', 0.05, 0.1, (x, y - 0.62, z + 0.05), MUS, segs=6, r2=0.03)


def build():
    h = House('creatures-great-and-small', W, interior='interior:#ffc070')
    G = 3.95
    h.shopfront(h=G, floor=0.16, paint=TEAL, trim=TEAL, pilaster='rustic', fascia_h=0.52, fascia_mat=TEAL, pil_w=0.28,
                items=[dict(kind='window', x=-1.65, w=1.85, cols=3, rows=3, theme='menagerie', frame=FRAME),
                       dict(kind='door', x=0.0, w=1.0, transom=0.42, fanlight=True, glazed=False, case=MUS),
                       dict(kind='window', x=1.65, w=1.85, cols=3, rows=3, theme='menagerie', frame=FRAME)],
                glow='#ffc070', door_leaf='paint-mustard')
    win = dict(w=0.95, h=1.6, z=0.75, kind='sash', cols=2, rows=3, arch='segmental', rise=0.18, arch_trim=BAND, frame=FRAME)
    h.storey(3.0, wall='brick', mat=BRICK, string=STONE, frame=FRAME, sill_mat=STONE,
             windows=[dict(x=-1.75, **win), dict(x=0.0, **win), dict(x=1.75, **win)])
    z1 = h.z - 3.0
    for zz in (0.35, 2.75):
        K.box(f'cg-band{zz}', (W, 0.03, 0.16), (0, -0.015, z1 + zz), BAND)
    for x in (-0.88, 0.88):
        birdcage(f'cg-cage{x}', x, -0.02, z1 + 1.2)
    win2 = dict(w=0.9, h=1.35, z=0.7, kind='sash', cols=2, rows=3, arch='segmental', rise=0.15, arch_trim=BAND, frame=FRAME)
    h.storey(2.7, wall='brick', mat=BRICK, string=STONE, frame=FRAME, sill_mat=STONE,
             windows=[dict(x=-1.5, **win2), dict(x=1.5, **win2)])
    z2 = h.z - 2.7
    K.box('cg-band2', (W, 0.03, 0.16), (0, -0.015, z2 + 0.35), BAND)
    # a niche with a carved owl-ish figure between the 2nd-floor windows
    K.box('cg-niche', (0.6, 0.06, 1.0), (0, -0.03, z2 + 1.3), STONE, bevel=0.02)
    K.box('cg-nicheb', (0.44, 0.04, 0.84), (0, -0.07, z2 + 1.3), 'tint:sandstone:#a8a090')
    K.lathe('cg-owl', [(0.0, 0), (0.14, 0.02), (0.15, 0.2), (0.12, 0.36), (0.13, 0.44), (0.08, 0.52), (0.0, 0.54)], (0, -0.2, z2 + 0.85), STONE, segs=10)
    zg = h.z
    # ---- shaped Dutch gable in front of a steep roof
    hx = W / 2
    top = h.gable_roof(pitch=50, mat='slate-tile', gable=BRICK, overhang=0.0, finial=False, barge_w=0.01)
    def arc(cx, cz, r, a0, a1, n=6):
        return [(cx + r * math.cos(a0 + (a1 - a0) * i / n), cz + r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]
    right = [(hx, zg), (hx, zg + 0.45)]
    right += arc(hx, zg + 1.35, 0.9, -math.pi / 2, -math.pi, 6)[1:]          # concave sweep inward
    right += [(hx - 0.9, zg + 2.35)]
    right += arc(hx - 0.9 - 0.65, zg + 2.35, 0.65, 0.0, math.pi / 2, 6)[1:]  # convex shoulder
    right += [(0.75, zg + 3.0), (0.75, zg + 3.35)]
    right += arc(0.0, zg + 3.35, 0.75, 0.0, math.pi / 2, 6)[1:]
    outline = right + [(-x, z) for (x, z) in reversed(right)][1:-1]
    # dedupe near-equal points
    clean = []
    for p in outline:
        if not clean or abs(p[0] - clean[-1][0]) + abs(p[1] - clean[-1][1]) > 1e-3:
            clean.append(p)
    h.prism(clean, h.fy - 0.02, h.fy + 0.3, BRICK)
    cop = [V(x, h.fy - 0.06, z) for (x, z) in clean[1:]]
    cop = cop[:len(cop) - 0]
    K.sweep('cg-coping', [(-0.06, 0.0), (0.36, 0.0), (0.36, 0.07), (-0.06, 0.07)], [V(p.x, h.fy - 0.06, p.z) for p in cop if p.z > zg + 0.4],
            STONE, twist_up=V(0, -1, 0))
    for zz in (0.7, 2.2):
        K.box(f'cg-gband{zz}', (W - (1.5 if zz > 1.5 else 0.3), 0.03, 0.14), (0, h.fy - 0.035, zg + zz), BAND)
    # arched attic window and round plaque
    from dakit import Opening
    op = Opening(0.0, 0.85, 0.85, 1.25, arch='round')
    import fillerkit_r as F
    objs = F.window_joinery('cg-awin', op, FRAME, base=zg, cols=2, rows=2, recess=0.06, sill_mat=STONE, frame=0.06, bar=0.03)
    objs.append(K.box('cg-awin-back', (0.95, 0.06, 1.3), (0, 0.13, zg + 1.45), 'interior:#ffc070'))
    objs.append(K.sweep('cg-awin-arc', [(0, 0), (0.12, 0), (0.12, 0.04), (0, 0.04)],
                        [V(x, 0, zg + z) for (x, z) in K._opening_outline(op)[1:]] + [V(-0.425, 0, zg + 0.85)], BAND, twist_up=V(0, -1, 0)))
    for o in objs:
        o.location.y += h.fy - 0.02
    K.lathe('cg-plaque', [(0.0, 0), (0.3, 0.0), (0.3, 0.05), (0.24, 0.08), (0.0, 0.08)], (0, h.fy - 0.02, zg + 2.85), STONE, segs=16).rotation_euler = (math.pi / 2, 0, 0)
    # carved sitting cat on the apex
    ay = h.fy + 0.1
    az = zg + 4.17
    K.lathe('cg-cat', [(0.0, 0), (0.2, 0.0), (0.22, 0.12), (0.16, 0.36), (0.1, 0.46), (0.13, 0.52), (0.12, 0.64), (0.0, 0.68)], (0, ay, az), STONE, segs=10)
    for sx in (-1, 1):
        K.cylinder(f'cg-ear{sx}', 0.04, 0.1, (sx * 0.07, ay, az + 0.7), STONE, segs=4, r2=0.0)
    K.tube('cg-tail', K.bezier_path((0.15, ay + 0.05, az + 0.05), (0.32, ay, az + 0.05), (0.3, ay - 0.1, az + 0.3), (0.22, ay - 0.12, az + 0.4)), 0.03, STONE, segs=5)
    # hexagonal dovecote cupola on the ridge
    cy = 4.2
    cz = top - 0.1
    K.lathe('cg-cupb', [(0.62, 0), (0.62, 0.35), (0.68, 0.38), (0.68, 0.44), (0.0, 0.44)], (0, cy, cz), FRAME, segs=6)
    for k in range(6):
        a = k * math.pi / 3
        K.box(f'cg-cpost{k}', (0.09, 0.09, 0.8), (0.55 * math.cos(a), cy + 0.55 * math.sin(a), cz + 0.84), TEAL, bevel=0.012)
    K.cylinder('cg-cupin', 0.4, 0.8, (0, cy, cz + 0.84), 'tint:oak:#2a2420', segs=6)
    K.lathe('cg-cupr', [(0.72, 0), (0.72, 0.08), (0.5, 0.3), (0.2, 0.62), (0.1, 0.72), (0.0, 0.8)], (0, cy, cz + 1.24), 'copper', segs=6)
    K.cylinder('cg-vane', 0.015, 0.7, (0, cy, cz + 2.3), 'iron', segs=5)
    K.box('cg-vanea', (0.6, 0.015, 0.06), (0.05, cy, cz + 2.4), 'iron')
    K.lathe('cg-vball', [(0.0, 0), (0.06, 0.04), (0.06, 0.08), (0.0, 0.12)], (0, cy, cz + 2.0), 'brass', segs=8)
    for x in (-2.15, 2.2):
        h.chimney(x, 6.0, h=1.9, w=0.75, d=0.55, pots=2, mat=BRICK)
    h.hang(W / 2 - 0.32, G + 1.35, 'Menagerie', arm=1.0, width=0.66, height=0.46, ground='#0e2e2e', style='cream', y=0.0)
    h.lantern(-W / 2 + 0.2, G - 1.2, y=0.0, arm=0.34)
    h.finish(lean_dx=-0.08, lean_dy=-0.1, bulge=0.04)
