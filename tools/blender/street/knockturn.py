"""
Knockturn Alley: the crooked, overhanging buildings that line the narrow lane.

LANE frame (not the usual shop frame): x across the lane (lane centre x = 0, +x = lane
right), y ALONG the lane (y = 0 at the mouth on the main street's building line, +y into
the gloom), z up from the lane floor. The game bends this along the lane's curve and
shears it so y = 0 sits on the main street's building line (sideAlleys.ts).

Both sides: sooty brick ground storeys with mean little shopfronts and doors, then two or
three jettied, timber-framed storeys that lean inward until the eaves nearly touch, steep
slate roofs, chimneys (smoke anchors), and a timber-framed bridge room over the mouth on a
crooked arch brace. A swinging street sign hangs from the corner (hang.0, built in-game).
"""
import math
import random

from mathutils import Matrix, Vector

import dakit as K
from street import _skit as S

HW = 1.32           # lane wall face (half-width of the lane + a hair)
LEN = 19.4
BRICK = 'tint:brick:#8c827c'
BRICK2 = 'tint:brick:#a08a80'
PLASTER = 'tint:plaster:#a59c8c'
PLASTER2 = 'tint:plaster:#8f948a'
TIMBER = 'tint:oak:#4c3f35'
STONE = 'tint:sandstone:#8a8070'
DOOR = 'paint-charcoal'
GLASS = 'glass-shop'
SICK = 'glow:#7fd08a:1.4'
WARM = 'glow:#ffae5a:1.1'
SLATE = 'slate-tile'


def placed(objs, sx, y0, y1, x_face):
    """Move facade-local objects (facade along +x from 0 to L, face at y = 0, back +y) onto a lane side."""
    bpy_update()
    if sx < 0:   # left side: facade faces +X (into the lane); local x → +Y
        M = Matrix.Translation((-x_face, y0, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'Z')
    else:        # right side: faces −X; local x → −Y from y1
        M = Matrix.Translation((x_face, y1, 0)) @ Matrix.Rotation(-math.pi / 2, 4, 'Z')
    for o in objs:
        o.matrix_world = M @ o.matrix_world
    return objs


def bpy_update():
    import bpy
    bpy.context.view_layer.update()


def collect(fn):
    """Run fn() and return the objects it created."""
    import bpy
    before = set(bpy.data.objects)
    fn()
    return [o for o in bpy.data.objects if o not in before]


def storey_windows(rng, L, h, n, kinds):
    out = []
    for k in range(n):
        w = rng.uniform(0.6, 0.8)
        x = L * (k + 0.5) / n + rng.uniform(-0.15, 0.15)
        out.append((K.Opening(x, rng.uniform(0.75, 0.9), w, min(h - 1.2, rng.uniform(1.0, 1.25)), 'flat'), rng.choice(kinds)))
    return out


def building(rng, name, L, storeys, shop=None, door_at=None, end_wall=False, chimney=True, roof_pitch=55):
    """Facade-local building: storeys = [(height, jetty, 'brick'|'timber'|'plaster')]. Returns nothing (objects in scene)."""
    z = 0.0
    face = 0.0  # cumulative jetty (toward −y)
    # ---- ground storey --------------------------------------------------------
    h0 = storeys[0][0]
    ops = []
    if door_at is not None:
        ops.append((K.Opening(door_at, 0.0, 0.92, 2.1, 'segmental', 0.16), 'door'))
    if shop:
        sx0, sw = shop
        ops.append((K.Opening(sx0, 0.55, sw, 1.55, 'segmental', 0.14), 'shop'))
    wall_ops = [o for (o, _) in ops]
    K.wall(f'{name}-g', L, h0 + 0.6, 0.4, BRICK if rng.random() < 0.6 else BRICK2, openings=[K.Opening(o.x, o.z + 0.6, o.w, o.h, o.arch, o.rise) for o in wall_ops], base=-0.6, x0=0)
    K.sweep(f'{name}-plinth', [(0, 0), (0.05, 0), (0.05, 0.3), (0.03, 0.34), (0, 0.36)], [Vector((0, 0, -0.1)), Vector((L, 0, -0.1))], STONE)
    for (o, kind) in ops:
        if kind == 'door':
            S.wall_box(f'{name}-dleaf', o.x - o.w / 2, o.x + o.w / 2, 0.16, 0.2, 0.0, o.h + 0.05, DOOR)
            for k in range(3):  # iron straps & studs
                S.wall_box(f'{name}-strap{k}', o.x - o.w / 2 + 0.05, o.x + o.w / 2 - 0.05, 0.14, 0.16, 0.35 + k * 0.62, 0.4 + k * 0.62, 'iron')
            K.lathe(f'{name}-knock', [(0, 0), (0.05, 0), (0.05, 0.012), (0, 0.012)], (o.x + 0.25, 0.14, 1.05), 'iron', segs=10)\
                .rotation_euler = (math.pi / 2, 0, 0)
            S.wall_box(f'{name}-dstep', o.x - o.w / 2 - 0.08, o.x + o.w / 2 + 0.08, -0.12, 0.2, -0.2, 0.06, STONE, bevel=0.015)
            K.box(f'{name}-dlintel', (o.w + 0.3, 0.06, 0.2), (o.x, -0.02, o.h + 0.12), STONE, bevel=0.012)
        else:
            K.window_joinery(f'{name}-shop', o, TIMBER, glass_mat=GLASS, recess=0.1, cols=4, rows=3, bar=0.03, frame=0.06,
                             sill_mat=STONE)
            # murky interior glow behind the panes, and a dark fascia board over the window
            S.wall_box(f'{name}-murk', o.x - o.w / 2, o.x + o.w / 2, 0.36, 0.38, o.z, o.z + o.h, SICK if rng.random() < 0.6 else WARM)
            S.wall_box(f'{name}-fascia', o.x - o.w / 2 - 0.2, o.x + o.w / 2 + 0.2, -0.08, 0.0, o.z + o.h + 0.18, o.z + o.h + 0.5, TIMBER, bevel=0.01)
            K.sweep(f'{name}-fcorn', K.PROFILE['fascia_top'], [Vector((o.x - o.w / 2 - 0.26, -0.08, o.z + o.h + 0.5)), Vector((o.x + o.w / 2 + 0.26, -0.08, o.z + o.h + 0.5))], TIMBER)
    # boarded blind window in long blank stretches
    z = h0
    # ---- upper storeys --------------------------------------------------------
    upper_objs = []
    for i, (h, jet, kind) in enumerate(storeys[1:]):
        def make(i=i, h=h, jet=jet, kind=kind, z=z, face=face):
            nf = face + jet
            if jet > 0:
                K.jetty(f'{name}-j{i}', -0.05, L + 0.05, z, nf, TIMBER, n_joists=max(3, int(L / 0.75)))
            n = max(1, int(L / 1.6))
            wins = storey_windows(rng, L, h, n, [GLASS, GLASS, GLASS, SICK, WARM, 'boarded'])
            wall_mat = BRICK2 if kind == 'brick' else (PLASTER if rng.random() < 0.6 else PLASTER2)
            w = K.wall(f'{name}-u{i}', L + 0.1, h, 0.22, wall_mat, openings=[o for (o, _) in wins], base=z, x0=-0.05)
            w.location.y = -nf
            for (o, gm) in wins:
                if gm == 'boarded':
                    for b in range(4):
                        bb = K.box(f'{name}-board{i}-{b}', (o.w + 0.1, 0.025, o.h / 4 - 0.02), (o.x, -nf - 0.02, z + o.z + (b + 0.5) * o.h / 4), TIMBER, bevel=0.006)
                        bb.rotation_euler = (0, rng.uniform(-0.08, 0.08), 0)
                    S.wall_box(f'{name}-bback{i}', o.x - o.w / 2, o.x + o.w / 2, -nf + 0.12, -nf + 0.14, z + o.z, z + o.z + o.h, 'iron')
                else:
                    for ob in K.window_joinery(f'{name}-w{i}-{o.x:.1f}', o, TIMBER, glass_mat=gm if gm != GLASS else GLASS, recess=0.08, cols=2, rows=3,
                                               bar=0.022, frame=0.05, base=z, sill_mat=TIMBER):
                        ob.location.y -= nf
                    if gm == GLASS:  # dark room behind
                        S.wall_box(f'{name}-room{i}-{o.x:.1f}', o.x - o.w / 2, o.x + o.w / 2, -nf + 0.3, -nf + 0.32, z + o.z, z + o.z + o.h, 'interior:#3a3430')
            if kind == 'timber':
                ops2 = [o for (o, _) in wins]
                K.timber_frame(f'{name}-tf{i}', -0.05, L + 0.05, z, z + h, -nf - 0.02, TIMBER, openings=ops2, rng=rng, post_step=0.7)
            else:
                K.sweep(f'{name}-band{i}', K.PROFILE['string'], [Vector((-0.05, -nf, z)), Vector((L + 0.05, -nf, z))], STONE)
            # floor slab under the jettied storey (closes the soffit) and end walls
            S.wall_box(f'{name}-floor{i}', -0.05, L + 0.05, -nf, 0.6, z - 0.06, z + 0.02, TIMBER)
            if end_wall:
                S.wall_box(f'{name}-end{i}', -0.05, 0.17, -nf, 2.0, z, z + h, wall_mat)
        objs = collect(make)
        # lean the storey inward (toward −y) and a touch along the lane; more the higher it is
        lean = (rng.uniform(-0.06, 0.06), -rng.uniform(0.03, 0.08))
        K.deform(objs, K.lean_fn(z, z + h, lean[0], lean[1]))
        upper_objs += objs
        z += h
        face += jet
    # ---- roof -----------------------------------------------------------------
    def roof():
        r, ridge = K.gable_roof(f'{name}-roof', -0.1, L + 0.1, -face - 0.05, 2.4, z, roof_pitch, SLATE, ridge_axis='x', overhang=0.22,
                                rng=rng, gable_mat=PLASTER2)
        if chimney:
            K.chimney(f'{name}-ch', L * rng.uniform(0.3, 0.7), 1.6, z, 0.7, 0.5, (ridge - z) + rng.uniform(0.6, 1.4), material=BRICK, pots=rng.choice((1, 2, 3)), rng=rng)
    objs = collect(roof)
    K.deform(objs, K.lean_fn(z - 2.0, z + 3.0, rng.uniform(-0.1, 0.1), -0.08))


def bridge_room():
    """Timber-framed room bridging the lane over the mouth, on a crooked arch brace."""
    zb, zt = 4.35, 6.6
    y0, y1 = -0.15, 1.5
    x0, x1 = -HW + 0.3, HW - 0.3
    # floor beams + arch braces from the walls
    S.wall_box('br-floor', -HW - 0.5, HW + 0.5, y0 - 0.1, y1 + 0.05, zb - 0.22, zb, TIMBER, bevel=0.015)
    for yy in (y0 + 0.05, y1 - 0.15):
        pts = [Vector((HW * math.cos(a), yy, 3.25 + 0.95 * math.sin(a) ** 0.7)) for a in [i * math.pi / 18 for i in range(19)]]
        S.poly_tube(f'br-brace{yy:.1f}', pts, 0.09, TIMBER, segs=6)
    # walls of the room: street face with a crooked oriel window, plaster with framing
    face = K.wall('br-face', x1 - x0 + 0.4, zt - zb, 0.18, PLASTER, openings=[K.Opening(0.1, 0.6, 0.9, 1.1, 'flat')], base=zb, x0=x0 - 0.2)
    face.location.y = y0
    for ob in K.window_joinery('br-win', K.Opening(0.1, 0.6, 0.9, 1.1), TIMBER, glass_mat=WARM, recess=0.06, cols=3, rows=3, bar=0.02, frame=0.045, base=zb,
                               sill_mat=TIMBER):
        ob.location.y += y0
    for (a, b) in (((x0 - 0.2, zb + 0.08), (x1 + 0.2, zb + 0.08)), ((x0 - 0.2, zt - 0.08), (x1 + 0.2, zt - 0.08)),
                   ((x0 - 0.12, zb), (x0 - 0.12, zt)), ((x1 + 0.12, zb), (x1 + 0.12, zt)),
                   ((x0 - 0.12, zb + 0.1), (-0.45, zb + 0.6)), ((x1 + 0.12, zb + 0.1), (0.65, zb + 0.6)),
                   ((x0 - 0.12, zt - 0.1), (-0.45, zb + 1.7)), ((x1 + 0.12, zt - 0.1), (0.65, zb + 1.7))):
        K.timber(f'br-t{a}{b}', (a[0], y0 - 0.03, a[1]), (b[0], y0 - 0.03, b[1]), 0.13, TIMBER)
    S.wall_box('br-back', x0 - 0.2, x1 + 0.2, y1 - 0.18, y1, zb, zt, PLASTER2)
    # little catslide roof
    r, _ = K.gable_roof('br-roof', x0 - 0.35, x1 + 0.35, y0 - 0.3, y1 + 0.2, zt, 40, SLATE, ridge_axis='x', overhang=0.15)
    objs = [o for o in __import__('bpy').data.objects if o.name.startswith('br-')]
    K.deform(objs, lambda p: Vector((p.x + 0.04 * (p.z - zb), p.y, p.z - 0.05 * p.x)))


def corner_piers():
    """Stone quoined piers at both mouth corners, with the sign bracket anchor on the left one."""
    for sx in (-1, 1):
        x_in = sx * HW
        z = 0.0
        k = 0
        while z < 3.3:
            h = 0.3
            long = k % 2 == 0
            xo = sx * (HW + (0.55 if long else 0.38))
            S.wall_box(f'pier{sx}-{k}', min(x_in, xo), max(x_in, xo), -0.12 if long else -0.06, 0.35 if long else 0.25, z + 0.005, z + h - 0.005, STONE, bevel=0.02)
            z += h
            k += 1
    # cast-iron wheel guard at the left corner
    K.lathe('guard', [(0.0, 0.0), (0.12, 0.0), (0.12, 0.08), (0.09, 0.12), (0.08, 0.6), (0.1, 0.64), (0.06, 0.7), (0.0, 0.74)],
            (-HW - 0.15, -0.22, 0.0), 'iron', segs=10)
    K.empty('hang.0', (-HW - 0.3, -0.14, 3.6), {'arm': 1.0, 'width': 0.95, 'height': 0.34, 'text': 'Knockturn Alley', 'style': 'cream', 'ground': '#1d1a17'})


def build():
    with S.lite():
        _build()


def _build():
    rng = random.Random('knockturn')
    # (y0, y1, storeys, shop, door, end_wall)
    left = [
        (0.0, 4.3, [(3.3, 0, 'brick'), (2.55, 0.38, 'timber'), (2.45, 0.32, 'timber'), (2.2, 0.24, 'plaster')], (1.15, 1.5), 3.4, True),
        (4.3, 8.9, [(3.2, 0, 'brick'), (2.6, 0.32, 'plaster'), (2.4, 0.34, 'timber')], None, 1.4, False),
        (8.9, 13.9, [(3.0, 0, 'brick'), (2.6, 0.4, 'timber'), (2.5, 0.3, 'timber'), (2.2, 0.2, 'plaster')], (3.4, 1.3), 1.2, False),
        (13.9, LEN, [(3.0, 0, 'brick'), (2.7, 0.35, 'plaster'), (2.4, 0.3, 'timber')], None, 2.6, False),
    ]
    right = [
        (0.0, 3.7, [(3.3, 0, 'brick'), (2.6, 0.36, 'timber'), (2.5, 0.34, 'plaster')], None, None, True),
        (3.7, 8.6, [(3.1, 0, 'brick'), (2.5, 0.4, 'timber'), (2.4, 0.3, 'timber'), (2.2, 0.22, 'plaster')], (1.6, 1.6), 3.6, False),
        (8.6, 13.6, [(3.1, 0, 'brick'), (2.7, 0.3, 'plaster'), (2.5, 0.35, 'timber')], None, 2.2, False),
        (13.6, LEN, [(3.0, 0, 'brick'), (2.6, 0.38, 'timber'), (2.3, 0.3, 'plaster')], (2.5, 1.2), 0.9, False),
    ]
    for sx, rows in ((-1, left), (1, right)):
        for j, (y0, y1, storeys, shop, door, endw) in enumerate(rows):
            L = y1 - y0
            # facade-local x runs along +y on the left side, along −y on the right: mirror positions
            sh = None
            dr = door
            if shop:
                sh = (shop[0] if sx < 0 else L - shop[0], shop[1])
            if door is not None and sx > 0:
                dr = L - door
            nm = f'k{"L" if sx < 0 else "R"}{j}'
            objs = collect(lambda: building(rng, nm, L, storeys, shop=sh, door_at=dr, end_wall=False, chimney=j < 3))
            placed(objs, sx, y0, y1, HW)
            if endw:  # gable/end wall facing the main street, covering the jettied storeys' ends
                h_tot = sum(s[0] for s in storeys)
                jet = sum(s[1] for s in storeys)
                xa, xb = sorted((sx * (HW - jet - 0.1), sx * (HW + 2.2)))
                S.wall_box(f'{nm}-endwall', xa, xb, -0.02, 0.22, storeys[0][0], h_tot + 0.1, PLASTER2)
                K.timber_frame(f'{nm}-endtf', xa, xb, storeys[0][0], h_tot, -0.04, TIMBER, rng=rng, post_step=0.8)
    bridge_room()
    corner_piers()
