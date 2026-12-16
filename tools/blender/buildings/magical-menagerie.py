"""Magical Menagerie — a cheerful, creature-ish pet shop (original design).

Ground floor: a mustard shopfront with twin canted bays either side of glazed double doors,
the fascia carried on consoles carved as cat heads, the pilasters capped with little owls.
Above: warm brick with a teal band; the first floor has shuttered windows with window boxes
(flowers and a dozing cat are added in the game) and a round "cat's eye" window between; the
second floor is a row of three round windows in wreathed emerald frames.
Crown: a bell-cast "curly" roof of teal slates whose eaves sweep up at the corners like a
pagoda, resting on brackets that end in carved creature heads, topped by an octagonal aviary
cupola with an onion dome and a cat-and-bird weathervane.
"""
import math
import random

from mathutils import Vector

import dakit as K
import herokit_a as H
from dakit import Opening

W = 5.5
D = 8.0
hx = W / 2
FLOOR = 0.16
H0 = 4.0                # ground storey (the walk-in interior ceiling sits at H0 - 0.18)
Z2 = H0 + 3.2           # 7.2
Z3 = Z2 + 2.6           # 9.8 eaves
DOOR_W = 1.2
BAY_X, BAY_W, BAY_P, BAY_SILL, BAY_H = 1.78, 1.4, 0.42, 0.66, 2.3

MUSTARD = 'paint-mustard'
EMERALD = 'paint-emerald'
BRICK = 'tint:brick:#f0b49a'
TEAL = 'paint-teal'
GOLD = 'brass'
ROOF = 'tint:slate-tile:#a8e0cc'
COPPER = 'tint:copper:#a0e0c8'
CREAM = 'paint-cream'


def build():
    with H.lite():
        _build()


def creature_head(prefix, at, kind, material, eye='brass'):
    """A small carved head facing the street (-Y): cat (pointed ears), owl (tufts, big eyes)
    or dragon (snout, horns)."""
    at = Vector(at)
    objs = [K.lathe(f'{prefix}-head', [(0.0, -0.11), (0.08, -0.1), (0.11, -0.02), (0.1, 0.06), (0.06, 0.11), (0.0, 0.12)], at, material, segs=10)]
    if kind == 'cat':
        for ex in (-1, 1):
            objs.append(K.cylinder(f'{prefix}-ear{ex}', 0.04, 0.1, at + Vector((ex * 0.065, 0, 0.13)), material, segs=4, r2=0.0, rot=(0, ex * 0.35, 0)))
        objs.append(K.cylinder(f'{prefix}-muzzle', 0.045, 0.06, at + Vector((0, -0.1, -0.03)), material, segs=8, rot=(math.pi / 2, 0, 0)))
    elif kind == 'owl':
        for ex in (-1, 1):
            objs.append(K.cylinder(f'{prefix}-tuft{ex}', 0.03, 0.08, at + Vector((ex * 0.06, 0, 0.13)), material, segs=4, r2=0.0, rot=(0, ex * 0.5, 0)))
        objs.append(K.cylinder(f'{prefix}-beak', 0.02, 0.06, at + Vector((0, -0.11, -0.02)), eye, segs=4, r2=0.0, rot=(math.pi / 2 + 0.4, 0, 0)))
    else:  # dragon
        objs.append(K.cylinder(f'{prefix}-snout', 0.06, 0.18, at + Vector((0, -0.14, -0.02)), material, segs=8, r2=0.04, rot=(math.pi / 2, 0, 0)))
        for ex in (-1, 1):
            objs.append(K.cylinder(f'{prefix}-horn{ex}', 0.025, 0.14, at + Vector((ex * 0.06, 0.03, 0.13)), eye, segs=5, r2=0.0, rot=(-0.6, ex * 0.3, 0)))
    for ex in (-1, 1):
        objs.append(K.cylinder(f'{prefix}-eye{ex}', 0.026 if kind != 'owl' else 0.04, 0.02, at + Vector((ex * 0.045, -0.095, 0.03)), eye, segs=8,
                               rot=(math.pi / 2, 0, 0)))
    return objs


def bell_roof(prefix, x0, x1, y0, y1, z0, rise, ov, material, n_side=10, rings=9, curl=0.35, ovx=None):
    """Hipped roof with a bell-cast (concave, flaring) profile whose corners sweep up.
    Lofted from rings: each ring is a subdivided rectangle inset by profile(t)."""
    bm = K.bmesh.new()
    ovx = ov if ovx is None else ovx
    hw = (x1 - x0) / 2 + ovx
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    hd = (y1 - y0) / 2 + ov
    rings_v = []
    for r in range(rings + 1):
        t = r / rings
        inset = hw * (1 - (1 - t) ** 1.0) ** 0.75 if t < 1 else hw
        z = z0 + rise * (t ** 1.7)
        a = max(0.0, hw - inset)
        b = max(0.05, hd - inset)
        ring = []
        pts = []
        # perimeter: front edge (−Y), right, back, left; each subdivided
        for k in range(n_side):
            u = -1 + 2 * k / n_side
            pts.append((cx + a * u, cy - b, u))
        for k in range(n_side):
            u = -1 + 2 * k / n_side
            pts.append((cx + a, cy + b * u, u))
        for k in range(n_side):
            u = -1 + 2 * k / n_side
            pts.append((cx - a * u, cy + b, u))
        for k in range(n_side):
            u = -1 + 2 * k / n_side
            pts.append((cx - a, cy - b * u, u))
        lift_w = curl * (1 - t) ** 3
        for (x, y, u) in pts:
            ring.append(bm.verts.new((x, y, z + lift_w * abs(u) ** 4)))
        rings_v.append(ring)
    m = len(rings_v[0])
    for r in range(rings):
        for i in range(m):
            j = (i + 1) % m
            try:
                bm.faces.new((rings_v[r][i], rings_v[r][j], rings_v[r + 1][j], rings_v[r + 1][i]))
            except ValueError:
                pass
    K.bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        if f.normal.z < 0:
            f.normal_flip()
    rings_co = [[v.co.copy() for v in ring] for ring in rings_v]
    # underside: a second, inward-facing skin a few cm lower so the sweep reads from below
    under = [[bm.verts.new(c - Vector((0, 0, 0.06))) for c in ring] for ring in rings_co]
    for r in range(rings):
        for i in range(m):
            j = (i + 1) % m
            try:
                bm.faces.new((under[r][i], under[r + 1][i], under[r + 1][j], under[r][j]))
            except ValueError:
                pass
    # eave edge band joining the two skins
    for i in range(m):
        j = (i + 1) % m
        try:
            bm.faces.new((rings_v[0][i], under[0][i], under[0][j], rings_v[0][j]))
        except ValueError:
            pass
    K.bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    o = K.new_obj(f'{prefix}-skin', bm, material)
    rings_v = rings_co
    return o, rings_v


def _build():
    rng = random.Random('menagerie')
    objs = []

    # ================= Ground storey =================
    door_top = FLOOR + 2.3 + 0.4
    ops = [Opening(0, 0, DOOR_W + 0.04, door_top + 0.04)] + [Opening(sx * BAY_X, BAY_SILL + 0.02, BAY_W - 0.1, BAY_H + 0.02) for sx in (-1, 1)]
    objs.append(K.wall('mm-g', W, H0, 0.3, MUSTARD, openings=ops))
    objs.append(K.sweep('mm-plinth', K.PROFILE['plinth'], [Vector((-hx, 0, 0)), Vector((hx, 0, 0))], EMERALD))
    for i, sx in enumerate((-1, 1)):
        bay, info = K.bow_window(f'mm-bay{i}', sx * BAY_X, 0.0, BAY_W, BAY_H, BAY_P, EMERALD, facets=3, cols_per=2, rows=3,
                                 roof_mat='lead', stall_mat=EMERALD, sill_h=BAY_SILL)
        objs += bay
        K.empty(f'display.{i}', (sx * BAY_X, 0.08, BAY_SILL), {'halfWidth': info['halfWidth'], 'depth': info['depth'], 'interiorDepth': 1.5,
                                                              'height': BAY_H, 'theme': 'menagerie', 'glow': '#ffd098'})
    K.empty('door.0', (0, 0, 0), {'width': DOOR_W, 'height': 2.3, 'floor': FLOOR, 'transom': 0.4, 'openable': True,
                                  'glazed': True, 'fanlight': True, 'leaf': 'paint-emerald', 'glow': '#ffd8a0'})
    # end pilasters with owl finials, consoles with cat heads
    fz0, fz1 = H0 - 0.44, H0 - 0.1
    for sx in (-1, 1):
        px = sx * (hx - 0.13)
        objs.append(K.box(f'mm-pil{sx}', (0.26, 0.1, fz0 - 0.1), (px, -0.05, (fz0 - 0.1) / 2), EMERALD, bevel=0.015))
        objs.append(K.box(f'mm-pilp{sx}', (0.14, 0.03, fz0 - 0.9), (px, -0.11, 0.45 + (fz0 - 0.9) / 2), MUSTARD, bevel=0.01))
        objs.append(K.corbel(f'mm-cons{sx}', Vector((px, -0.1, H0 - 0.04)), 0.26, 0.55, EMERALD, thick=0.24))
        objs += creature_head(f'mm-cath{sx}', (px, -0.3, fz0 - 0.22), 'cat', 'tint:paint-mustard:#ffe8b0', eye=EMERALD)
    # mid pilasters between bays and door with turned colonnettes
    for sx in (-1, 1):
        px = sx * 1.0
        objs.append(K.lathe(f'mm-col{sx}', [(0.08, 0), (0.09, 0.06), (0.06, 0.12), (0.055, 1.4), (0.07, 1.5), (0.05, 1.6), (0.05, 3.0), (0.08, 3.08), (0.09, 3.14), (0.0, 3.14)],
                            (px, -0.08, 0.0), GOLD, segs=8))
    objs.append(K.box('mm-fascia', (W - 0.5, 0.1, fz1 - fz0 + 0.06), (0, -0.05, (fz0 + fz1) / 2), EMERALD, bevel=0.012))
    objs.append(K.sweep('mm-fframe', [(0, 0), (0.02, 0), (0.03, 0.02), (0.03, 0.04), (0, 0.04)],
                        [Vector((-hx + 0.34, -0.1, fz0 + 0.02)), Vector((hx - 0.34, -0.1, fz0 + 0.02)), Vector((hx - 0.34, -0.1, fz1 - 0.02)),
                         Vector((-hx + 0.34, -0.1, fz1 - 0.02)), Vector((-hx + 0.34, -0.1, fz0 + 0.02))], GOLD))
    K.empty('fascia.0', (0, -0.105, (fz0 + fz1) / 2), {'width': round(W - 0.85, 3), 'height': round(fz1 - fz0 - 0.08, 3)})
    objs.append(K.sweep('mm-cornice', K.PROFILE['fascia_top'], [Vector((-hx - 0.03, -0.02, H0 - 0.12)), Vector((hx + 0.03, -0.02, H0 - 0.12))], EMERALD))
    # scalloped valance (a row of half-discs) under the cornice: awning-like and cheerful
    for k in range(14):
        x = -hx + 0.25 + k * (W - 0.5) / 13
        sc = K.cylinder(f'mm-scal{k}', 0.11, 0.03, (x, -0.2, H0 - 0.02), TEAL if k % 2 else MUSTARD, segs=10, rot=(math.pi / 2, 0, 0))
        objs.append(sc)

    # ================= Upper storeys: brick =================
    w1 = [Opening(sx * 1.4, H0 + 0.8, 1.1, 1.7) for sx in (-1, 1)]
    eye_c = (0.0, H0 + 1.75)
    oculi = [(x, Z2 + 1.25) for x in (-1.6, 0.0, 1.6)]
    holes = [H.circle_xz(eye_c[0], eye_c[1], 0.36, 18)] + [H.circle_xz(x, z, 0.42, 20) for (x, z) in oculi]
    objs.append(H.poly_wall('mm-up', [(-hx, H0), (hx, H0), (hx, Z3), (-hx, Z3)], 0.3, BRICK, openings=w1, holes_xz=holes))
    for i, o in enumerate(w1):
        objs += H.window(f'mm-w1{i}', o, 0.0, EMERALD, cols=2, rows=3, sill=False, recess=0.12, lintel_mat=CREAM, keystone=True)
        # louvred shutters folded back, a window box (flowers + cat in the game)
        for sx in (-1, 1):
            x = o.x + sx * (o.w / 2 + 0.25)
            objs.append(K.box(f'mm-shut{i}{sx}', (0.44, 0.04, o.h), (x, -0.03, o.z + o.h / 2), EMERALD, bevel=0.008))
            for k in range(int(o.h / 0.11)):
                sl = K.box(f'mm-sl{i}{sx}{k}', (0.36, 0.025, 0.02), (x, -0.06, o.z + 0.1 + k * 0.11), TEAL)
                sl.rotation_euler = (-0.5, 0, 0)
                objs.append(sl)
        objs.append(K.box(f'mm-wbox{i}', (o.w + 0.1, 0.26, 0.22), (o.x, -0.17, o.z - 0.16), EMERALD, bevel=0.015))
        objs.append(K.box(f'mm-wboxg{i}', (o.w + 0.12, 0.02, 0.025), (o.x, -0.305, o.z - 0.08), GOLD))
        for sx in (-0.4, 0.4):
            b = K.box(f'mm-wbb{i}{sx}', (0.03, 0.18, 0.18), (o.x + sx * o.w, -0.1, o.z - 0.32), 'iron')
            b.rotation_euler = (0.6, 0, 0)
            objs.append(b)
        K.empty(f'box.{i}', (o.x, -0.17, o.z - 0.05), {'width': o.w})
    # the round "cat's eye" window
    ex, ez = eye_c
    objs.append(H.ring_xz('mm-eye', ex, ez, 0.36, 0.48, -0.06, 0.08, CREAM, n=18))
    objs.append(K.cylinder('mm-eye-glass', 0.36, 0.01, (ex, 0.12, ez), 'glass-shop', segs=18, rot=(math.pi / 2, 0, 0)))
    objs.append(K.cylinder('mm-eye-room', 0.4, 0.01, (ex, 0.28, ez), 'interior:#ffd8a0', segs=18, rot=(math.pi / 2, 0, 0)))
    pupil = K.box('mm-eye-bar', (0.07, 0.03, 0.7), (ex, 0.1, ez), EMERALD, bevel=0.01)
    objs.append(pupil)
    # band between storeys
    objs.append(K.sweep('mm-band', K.PROFILE['string'], [Vector((-hx, 0, Z2 - 0.06)), Vector((hx, 0, Z2 - 0.06))], TEAL))
    objs.append(K.sweep('mm-band0', [(0, 0), (0.05, 0), (0.05, 0.1), (0, 0.1)], [Vector((-hx, 0, H0 + 0.02)), Vector((hx, 0, H0 + 0.02))], CREAM))
    # second floor oculi in wreathed frames with four keys
    for i, (x, z) in enumerate(oculi):
        objs.append(H.ring_xz(f'mm-oc{i}', x, z, 0.42, 0.56, -0.07, 0.09, EMERALD, n=20))
        objs.append(H.ring_xz(f'mm-ocg{i}', x, z, 0.56, 0.6, -0.05, 0.07, GOLD, n=20))
        for k in range(4):
            a = k * math.pi / 2
            kb = K.box(f'mm-ock{i}{k}', (0.14, 0.1, 0.2), (x + math.cos(a) * 0.6, -0.05, z + math.sin(a) * 0.6), CREAM, bevel=0.015)
            kb.rotation_euler = (0, -a + math.pi / 2, 0)
            objs.append(kb)
        objs.append(K.cylinder(f'mm-ocglass{i}', 0.42, 0.01, (x, 0.12, z), 'glass-shop', segs=20, rot=(math.pi / 2, 0, 0)))
        objs.append(K.cylinder(f'mm-ocroom{i}', 0.45, 0.01, (x, 0.28, z), 'interior:#ffc890', segs=20, rot=(math.pi / 2, 0, 0)))
        for k in range(2):
            b = K.box(f'mm-ocbar{i}{k}', (0.84, 0.02, 0.025), (x, 0.1, z), EMERALD)
            b.rotation_euler = (0, k * math.pi / 2, 0)
            objs.append(b)
        objs.append(K.box(f'mm-ocsill{i}', (0.7, 0.16, 0.07), (x, -0.06, z - 0.66), CREAM, bevel=0.015))
    # quoins in cream
    z = H0 + 0.05
    k = 0
    while z < Z3 - 0.3:
        wq = 0.36 if k % 2 == 0 else 0.24
        for sx in (-1, 1):
            objs.append(K.box(f'mm-q{sx}{k}', (wq, 0.05, 0.25), (sx * (hx - wq / 2), -0.02, z + 0.13), CREAM, bevel=0.01))
        z += 0.28
        k += 1

    # ================= Bell-cast curly roof on creature brackets =================
    rise = 3.0
    skin, rings = bell_roof('mm-roof', -hx, hx, 0.0, D, Z3 + 0.05, rise, 0.55, ROOF, n_side=10, rings=10, curl=0.45, ovx=0.03)
    objs.append(skin)
    # eave fascia board along the bottom ring (follows the curl)
    bottom = [c.copy() for c in rings[0]]
    front = [p for p in bottom if p.y < -0.4]
    front.sort(key=lambda p: p.x)
    objs.append(K.sweep('mm-eavefront', [(0.0, -0.16), (0.04, -0.16), (0.04, 0.0), (0.0, 0.0)], front, EMERALD, twist_up=Vector((0, 0, 1))))
    # cornice + brackets with heads
    objs.append(K.sweep('mm-cornice2', K.PROFILE['cornice'], [Vector((-hx - 0.02, 0, Z3 - 0.24)), Vector((hx + 0.02, 0, Z3 - 0.24))], CREAM))
    kinds = ['cat', 'owl', 'dragon', 'owl', 'cat']
    for k, kind in enumerate(kinds):
        x = -2.3 + k * 1.15
        objs.append(K.corbel(f'mm-ebr{k}', Vector((x, 0.0, Z3 + 0.02)), 0.45, 0.55, EMERALD, thick=0.12))
        objs += creature_head(f'mm-eh{k}', (x, -0.42, Z3 - 0.5), kind, 'tint:paint-cream:#fff4e0', eye=GOLD)
    # ridge cresting and the aviary cupola
    top = rings[-1]
    ys = [c.y for c in top]
    ry0, ry1, rz = min(ys), max(ys), max(c.z for c in top)
    for k in range(int((ry1 - ry0) / 0.3) + 1):
        y = ry0 + k * 0.3
        objs.append(K.cylinder(f'mm-crest{k}', 0.03, 0.22, (0, y, rz + 0.11), 'iron', segs=5, r2=0.0))
        objs.append(K.lathe(f'mm-crestb{k}', [(0.0, -0.04), (0.04, 0.0), (0.0, 0.04)], (0, y, rz + 0.12), GOLD, segs=6))
    objs.append(K.cylinder('mm-ridge', 0.06, ry1 - ry0, (0, (ry0 + ry1) / 2, rz + 0.02), 'lead', segs=8, rot=(math.pi / 2, 0, 0)))
    cyc = 3.7
    cz0 = rz - 0.3
    plan = H.octagon(0, cyc, 0.5)
    objs.append(H.prism('mm-cup-base', H.poly_offset(plan, 0.1), cz0 - 1.2, cz0 + 0.4, TEAL, bevel=0.015))
    # drum: eight posts with arched openings (glowing dimly), a cornice
    for k in range(8):
        phi = k * math.pi / 4
        loc = []
        side = 2 * 0.5 * math.tan(math.pi / 8)
        loc.append(K.wall(f'mm-cupf{k}', side + 0.02, 0.9, 0.06, CREAM, openings=[Opening(0, 0.12, side - 0.12, 0.7, 'round')], base=cz0 + 0.4))
        loc.append(K.box(f'mm-cupg{k}', (side - 0.1, 0.01, 0.7), (0, 0.08, cz0 + 0.4 + 0.47), 'interior:#ffd8a0'))
        H.place(loc, (0, cyc, 0), phi, 0.5)
        objs += loc
    objs.append(H.prism('mm-cup-cor', H.poly_offset(plan, 0.08), cz0 + 1.3, cz0 + 1.42, GOLD, bevel=0.012))
    dm = H.dome('mm-onion', (0, cyc, cz0 + 1.42), 0.55, COPPER, h=1.0, segs=8, rings=9, ogee=True, base_r=0.56)
    dm.rotation_euler = (0, 0, math.pi / 8)
    objs.append(dm)
    # weathervane: rod, arrow, a cat chasing a bird
    vz = cz0 + 2.42
    objs.append(K.cylinder('mm-vrod', 0.018, 0.9, (0, cyc, vz + 0.4), 'iron', segs=6))
    objs.append(K.lathe('mm-vball', [(0.0, -0.06), (0.06, 0.0), (0.0, 0.06)], (0, cyc, vz + 0.12), GOLD, segs=8))
    objs.append(K.box('mm-varrow', (0.02, 0.9, 0.03), (0, cyc, vz + 0.7), GOLD))
    objs.append(K.cylinder('mm-vhead', 0.06, 0.14, (0, cyc - 0.48, vz + 0.7), GOLD, segs=4, r2=0.0, rot=(math.pi / 2, 0, 0)))
    tail = K.box('mm-vtail', (0.02, 0.18, 0.18), (0, cyc + 0.42, vz + 0.7), GOLD)
    tail.rotation_euler = (math.pi / 4, 0, 0)
    objs.append(tail)
    # cat silhouette (body, head, ears, tail) and a bird ahead of it, as flat plates
    cat = [K.box('mm-vcat', (0.02, 0.32, 0.14), (0, cyc + 0.08, vz + 0.86), GOLD), K.box('mm-vcath', (0.02, 0.12, 0.12), (0, cyc - 0.12, vz + 0.95), GOLD)]
    for ey in (-0.16, -0.09):
        e = K.box(f'mm-vcate{ey}', (0.02, 0.05, 0.06), (0, cyc + ey, vz + 1.03), GOLD)
        e.rotation_euler = (math.pi / 4, 0, 0)
        cat.append(e)
    cat.append(K.tube('mm-vcatt', [Vector((0, cyc + 0.22, vz + 0.86)), Vector((0, cyc + 0.34, vz + 0.95)), Vector((0, cyc + 0.3, vz + 1.05))], 0.015, GOLD, segs=4))
    objs += cat
    objs.append(K.box('mm-vbird', (0.02, 0.12, 0.06), (0, cyc - 0.36, vz + 0.98), GOLD))
    w = K.box('mm-vbirdw', (0.02, 0.1, 0.03), (0, cyc - 0.36, vz + 1.03), GOLD)
    w.rotation_euler = (-0.6, 0, 0)
    objs.append(w)
    # chimney rising through the right slope
    objs += K.chimney('mm-ch', hx - 0.75, 5.6, Z3 + 0.6, 0.7, 0.55, 2.6, pots=3, rng=rng, material='brick')

    # ================= Party and back walls =================
    for sx in (-1, 1):
        objs.append(H.side_wall(f'mm-party{sx}', sx * hx, -sx * 0.3, [(0.0, 0.0), (D, 0.0), (D, Z3 + 0.06), (0.0, Z3 + 0.06)], 'brick'))
    objs.append(K.box('mm-back', (W, 0.3, Z3), (0, D - 0.15, Z3 / 2), 'brick'))
    objs.append(K.box('mm-ceil', (W, D, 0.1), (0, D / 2, Z3), 'oak'))

    # anchors: gilded birdcage sign bracket (left), cat in the right window box
    K.empty('bracket.0', (-hx + 0.35, -0.02, H0 + 0.3), {})
    K.empty('cat.0', (w1[1].x, -0.17, w1[1].z - 0.05), {})
    K.empty('lamp.0', (0, -0.8, 3.4), {'color': '#ffd090', 'intensity': 1.6, 'distance': 5})

    K.deform([o for o in K.bpy.context.scene.objects], K.lean_fn(H0, Z3 + 4, 0.08, -0.12, bulge=0.04, width=W))
