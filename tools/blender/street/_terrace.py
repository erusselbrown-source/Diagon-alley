"""
Crooked townhouse shells for the terraces lining the two lanes beyond Gringotts
(forkTerraces.ts). Usual shop frame: facade along x centred on 0, street toward −Y,
ground z = 0. No shopfront: a front door, sash/casement windows with lintels and sills,
jettied timber-framed or brick upper storeys that lean, a street-facing gable or eaves
roof with dormers and a smoking chimney.
"""
import math
import random

from mathutils import Vector

import dakit as K
from street import _skit as S

STONE = 'sandstone'
GLASS = 'glass-shop'


def collect(fn):
    import bpy
    before = set(bpy.data.objects)
    fn()
    return [o for o in bpy.data.objects if o not in before]


def house(seed, W, storeys, wall, upper, trim, door, roof='gable', lit=0.4, D=6.5, pitch=52, dormers=0, timber='tint:oak:#6a4a32'):
    """storeys: [(height, jetty, kind)] with kind 'brick' | 'timber' | 'render'."""
    rng = random.Random(seed)
    x0, x1 = -W / 2, W / 2
    with S.lite():
        # ---- ground storey ----------------------------------------------------
        h0 = storeys[0][0]
        dx = door
        door_o = K.Opening(dx, 0.0, 1.0, 2.25, 'round' if rng.random() < 0.4 else 'flat')
        if door_o.arch == 'round':
            door_o.h = 2.6
        side = 1 if dx < 0 else -1
        win_o = K.Opening(dx + side * (W / 2 - 0.2) * 0.62 + side * 0.2, 0.85, min(1.5, W / 2 - 0.9), 1.55, 'segmental', 0.12)
        K.wall('g', W, h0 + 0.5, 0.4, wall, openings=[K.Opening(o.x, o.z + 0.5, o.w, o.h, o.arch, o.rise) for o in (door_o, win_o)], base=-0.5, x0=x0)
        K.sweep('plinth', K.PROFILE['plinth'], [Vector((x0, 0, -0.05)), Vector((x1, 0, -0.05))], STONE)
        # door: panelled leaf, fanlight for round heads, step, hood on brackets
        S.wall_box('leaf', dx - 0.5, dx + 0.5, 0.2, 0.25, 0.0, 2.25, trim)
        for (px, pz, pw, ph) in ((-0.22, 0.25, 0.32, 0.7), (0.22, 0.25, 0.32, 0.7), (-0.22, 1.15, 0.32, 0.85), (0.22, 1.15, 0.32, 0.85)):
            S.wall_box(f'panel{px}{pz}', dx + px - pw / 2, dx + px + pw / 2, 0.17, 0.2, pz, pz + ph, trim, bevel=0.01)
        K.lathe('knob', [(0, 0), (0.035, 0), (0.035, 0.02), (0, 0.03)], (dx + 0.32, 0.17, 1.05), 'brass', segs=8).rotation_euler = (math.pi / 2, 0, 0)
        if door_o.arch == 'round':
            S.arch_ring('fan', dx, 2.25, 0.0, 0.5, 0.22, 0.23, 'glow:#ffb766:1.6' if rng.random() < lit else GLASS, steps=10)
            for k in range(1, 5):
                a = math.pi * k / 5
                S.strut(f'fanbar{k}', (dx, 0.21, 2.25), (dx + 0.48 * math.cos(a), 0.21, 2.25 + 0.48 * math.sin(a)), 0.025, trim)
        else:
            K.box('hood', (1.5, 0.42, 0.1), (dx, -0.2, 2.42), trim, bevel=0.02)
            for s in (-1, 1):
                K.corbel(f'hb{s}', Vector((dx + s * 0.62, 0, 2.37)), 0.36, 0.42, trim, thick=0.09)
        S.wall_box('step', dx - 0.65, dx + 0.65, -0.32, 0.22, -0.1, 0.16, STONE, bevel=0.015)
        lit_g = rng.random() < lit
        K.window_joinery('gw', win_o, trim, glass_mat=GLASS, recess=0.14, cols=3, rows=2, bar=0.03, frame=0.06, sill_mat=STONE,
                         lintel_mat=None)
        S.wall_box('groom', win_o.x - win_o.w / 2, win_o.x + win_o.w / 2, 0.44, 0.46, win_o.z, win_o.z + win_o.h,
                   'glow:#ffae5e:1.0' if lit_g else 'interior:#4a3a2c')
        K.sweep('gstring', K.PROFILE['string'], [Vector((x0, 0, h0 - 0.1)), Vector((x1, 0, h0 - 0.1))], STONE)
        # ---- upper storeys ----------------------------------------------------
        z, face = h0, 0.0
        n = max(1, round(W / 1.9))
        for i, (h, jet, kind) in enumerate(storeys[1:]):
            def make(i=i, h=h, jet=jet, kind=kind, z=z, face=face):
                nf = face + jet
                if jet > 0:
                    K.jetty(f'j{i}', x0 - 0.02, x1 + 0.02, z, nf, timber, n_joists=max(3, int(W / 0.8)))
                ops = []
                for k in range(n):
                    w = 0.85 if kind != 'timber' else 1.0
                    ops.append(K.Opening(x0 + W * (k + 0.5) / n, 0.8, w, min(h - 1.15, 1.45 - 0.1 * i), 'flat'))
                mat = wall if kind == 'brick' else upper
                w_ = K.wall(f'u{i}', W + 0.04, h, 0.24, mat, openings=ops, base=z, x0=x0 - 0.02)
                w_.location.y = -nf
                for k, o in enumerate(ops):
                    lit_w = rng.random() < lit
                    for ob in K.window_joinery(f'w{i}-{k}', o, trim if kind != 'timber' else timber, glass_mat=GLASS, recess=0.1,
                                               cols=2, rows=3 if kind != 'timber' else 2, bar=0.026, frame=0.055, base=z,
                                               sill_mat=STONE if kind != 'timber' else timber,
                                               lintel_mat=STONE if kind == 'brick' else None, keystone=kind == 'brick' and rng.random() < 0.5):
                        ob.location.y -= nf
                    S.wall_box(f'room{i}-{k}', o.x - o.w / 2, o.x + o.w / 2, -nf + 0.34, -nf + 0.36, z + o.z, z + o.z + o.h,
                               'glow:#ffb062:0.9' if lit_w else 'interior:#3c3028')
                    if kind != 'timber' and rng.random() < 0.6:  # shutters
                        for s in (-1, 1):
                            S.wall_box(f'shut{i}-{k}{s}', o.x + s * (o.w / 2 + 0.03) - 0.2, o.x + s * (o.w / 2 + 0.03) + 0.2,
                                       -nf - 0.04, -nf - 0.01, z + o.z, z + o.z + o.h, trim, bevel=0.008)
                if kind == 'timber':
                    K.timber_frame(f'tf{i}', x0, x1, z, z + h, -nf - 0.02, timber, openings=ops, rng=rng, post_step=0.75)
                else:
                    K.sweep(f'band{i}', K.PROFILE['string'], [Vector((x0 - 0.02, -nf, z + h - 0.1)), Vector((x1 + 0.02, -nf, z + h - 0.1))], STONE)
                S.wall_box(f'floor{i}', x0, x1, -nf, 0.4, z - 0.05, z + 0.02, timber)
                for s in (-1, 1):  # party-wall returns closing the jetty's ends
                    S.wall_box(f'ret{i}{s}', (x0 if s < 0 else x1 - 0.12), (x0 + 0.12 if s < 0 else x1), -nf, 0.4, z, z + h, mat)
            objs = collect(make)
            K.deform(objs, K.lean_fn(z, z + h, rng.uniform(-0.07, 0.07), -rng.uniform(0.0, 0.06)))
            z += h
            face += jet
        # ---- roof ---------------------------------------------------------------
        def make_roof():
            K.sweep('cornice', K.PROFILE['cornice'], [Vector((x0 - 0.04, -face, z - 0.22)), Vector((x1 + 0.04, -face, z - 0.22))], trim)
            if roof == 'gable':
                r, ridge = K.gable_roof('roof', x0 - 0.02, x1 + 0.02, -face, D, z, pitch, 'slate-tile', ridge_axis='y', overhang=0.25,
                                        rng=rng, gable_mat=upper, barge_mat=timber, fret=rng.random() < 0.5)
                # attic window in the gable
                gw = K.Opening(0, 0.35, 0.8, 1.0, 'round')
                for ob in K.window_joinery('attic', gw, trim, glass_mat=GLASS, recess=-0.03, cols=2, rows=2, bar=0.024, frame=0.05, base=z, sill=False, glass=False):
                    ob.location.y -= face
                S.wall_box('atticroom', -0.4, 0.4, -face - 0.012, -face - 0.004, z + 0.35, z + 1.0, 'glow:#ffb062:0.9' if rng.random() < lit else 'interior:#3c3028')
            else:
                r, ridge = K.gable_roof('roof', x0 - 0.02, x1 + 0.02, -face, D, z, pitch, 'slate-tile', ridge_axis='x', overhang=0.25,
                                        rng=rng, gable_mat=upper)
                for k in range(dormers):
                    cx = x0 + W * (k + 0.5) / dormers
                    K.dormer(f'dorm{k}', cx, -face + 0.5, z + 0.25, 1.1, 1.3, pitch, upper, trim, depth=1.2)
            K.chimney('ch', rng.uniform(x0 + 0.8, x1 - 0.8), D * 0.55, z, 0.8, 0.55, (ridge - z) + rng.uniform(0.3, 1.0), material=wall,
                      pots=rng.choice((2, 3)), rng=rng)
        objs = collect(make_roof)
        K.deform(objs, K.lean_fn(z - 3, z + 4, rng.uniform(-0.12, 0.12), -0.05))
        return z
