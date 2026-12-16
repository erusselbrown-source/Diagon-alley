"""
Right-side filler kit: a parametric, film-flavoured townhouse built from dakit parts.

A `House` is assembled bottom-up — `shopfront()` (ground storey with pilasters, consoles,
fascia, cornice, stallboards, bow/flat display windows and a door hole), any number of
`storey()` calls (jettied or flush; brick, render, half-timber, tile-hanging or weather-
board; varied windows, oriels, shutters, window boxes), then a roof (`gable_roof`,
`eaves_roof` incl. mansard/gambrel/catslide profiles, `crow_gable`), chimneys, a lantern,
a hanging-sign anchor, and finally `finish()` which closes the box (party + back walls)
and applies the crooked lean, clamped so the X extent stays exactly ±W/2.

Conventions follow dakit: facade along X centred on x = 0, street toward −Y, the ground
storey's front face on y = 0, the building runs back to y = D. `self.fy` is the current
front face of the storey being built (negative once jettied).
"""
from __future__ import annotations

import math
import random

import bmesh
from mathutils import Vector

import dakit as K
from dakit import Opening

GLASS = 'glass-shop'


def V(x, y, z):
    return Vector((x, y, z))


class cheap:
    """Scoped: dakit boxes get a single bevel segment (glazing bars etc. are tiny — keeps poly counts down)."""
    def __enter__(self):
        self.orig = K.box
        orig = self.orig
        K.box = lambda *a, **k: orig(*a, **{**k, 'segments': 1})
    def __exit__(self, *exc):
        K.box = self.orig


def bow_window(*a, **k):
    with cheap():
        return K.bow_window(*a, **k)


def window_joinery(*a, **k):
    with cheap():
        return K.window_joinery(*a, **k)


class House:
    def __init__(self, bid: str, W: float, D: float = 7.5, interior: str = 'interior:#ffb868'):
        self.bid, self.W, self.hx, self.D = bid, W, W / 2, D
        self.rng = random.Random(bid)
        self.z = 0.0          # base of the next storey
        self.fy = 0.0         # front face of the current storey
        self.k = 0
        self.ground_h = 0.0
        self.levels = []      # (z0, z1, fy) per storey, for party walls
        self.interior = interior
        self.top_z = 0.0
        self.disp = 0
        self.fascias = 0

    # ------------------------------------------------------------------ utils
    def nm(self, s):
        self.k += 1
        return f'{self.bid[:8]}-{s}-{self.k}'

    def box(self, size, loc, mat, bevel=0.0, rot=(0, 0, 0), seg=1):
        return K.box(self.nm('b'), size, loc, mat, bevel=bevel, rot=rot, segments=seg)

    def beam(self, a, b, size, mat, depth=None, jitter=0.008):
        """Bevelled timber from a to b in the XZ plane (one bevel segment — cheap)."""
        a, b = Vector(a), Vector(b)
        d = b - a
        o = K.box(self.nm('tb'), (d.length + size * 0.15, depth or size, size), (a + b) / 2, mat, bevel=0.012, segments=1)
        o.rotation_euler = (self.rng.uniform(-jitter, jitter), -math.atan2(d.z, d.x), 0)
        return o

    @staticmethod
    def shift(objs, dy):
        for o in objs:
            o.location.y += dy
        return objs

    def prism(self, poly, a0, a1, mat, axis='y'):
        """Extrude a closed 2D polygon. axis 'y': poly is (x, z), extruded y∈[a0,a1];
        axis 'x': poly is (y, z), extruded x∈[a0,a1]."""
        bm = bmesh.new()
        def P(u, z, a):
            return (u, a, z) if axis == 'y' else (a, u, z)
        f0 = [bm.verts.new(P(u, z, a0)) for (u, z) in poly]
        f1 = [bm.verts.new(P(u, z, a1)) for (u, z) in poly]
        n = len(poly)
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((f0[i], f0[j], f1[j], f1[i]))
        bm.faces.new(f0)
        bm.faces.new(list(reversed(f1)))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        caps = [f for f in bm.faces if len(f.verts) > 4]
        if caps:
            bmesh.ops.triangulate(bm, faces=caps)
        return K.new_obj(self.nm('pr'), bm, mat)

    def interior_box(self, cx, z0, w, h, y_front, depth=0.9, mat=None):
        """Inside-out room behind a window (the game renders it BackSide with a warm glow)."""
        return self.box((w + 0.25, depth, h + 0.25), (cx, y_front + 0.32 + depth / 2, z0 + h / 2), mat or self.interior)

    # ------------------------------------------------------------- shopfront
    def shopfront(self, h=3.9, floor=0.16, paint='paint-teal', trim=None, wall=None, items=(), gold='brass',
                  sill=0.55, fascia_h=0.5, pilaster='fluted', consoles=True, theme=None, glow='#ffb060',
                  fascia_mat=None, door_leaf=None, plinth='sandstone', cornice_mat=None, fascia_inset=0.31, pil_w=0.24,
                  console_mat=None, fascia_y=0.0):
        """Ground storey. items: dicts with kind 'door' | 'bay' | 'window' and x, w (+ options)."""
        hx = self.hx
        trim = trim or paint
        cornice_mat = cornice_mat or trim
        fascia_mat = fascia_mat or trim
        self.ground_h = h
        f_top = h - 0.16
        f_bot = f_top - fascia_h
        glaze_top = f_bot - 0.1
        openings, out = [], []
        edges = []
        for it in items:
            k, x, w = it['kind'], it['x'], it['w']
            if k == 'door':
                dh, tr = it.get('h', 2.15), it.get('transom', 0.4)
                total = floor + dh + tr + 0.04
                openings.append(Opening(x, 0.0, w + 0.04, total, arch=it.get('arch', 'flat')))
                K.empty(f'door.{it.get("n", 0)}', (x, 0.0, 0.0), {'width': w, 'height': dh, 'floor': floor, 'transom': tr,
                                                                  'openable': False, 'glazed': it.get('glazed', True),
                                                                  'fanlight': it.get('fanlight', False), 'recess': it.get('recess', 0.22),
                                                                  **({'leaf': door_leaf} if door_leaf else {}), 'glow': glow})
                # moulded door case: architrave and a hood/pediment
                hz = total
                out.append(K.sweep(self.nm('dcase'), [(0, 0), (0.11, 0), (0.11, 0.03), (0.09, 0.03), (0.07, 0.05), (0.02, 0.05), (0, 0.04)],
                                   [V(x + w / 2 + 0.02, 0, 0.0), V(x + w / 2 + 0.02, 0, hz), V(x - w / 2 - 0.02, 0, hz), V(x - w / 2 - 0.02, 0, 0.0)],
                                   it.get('case', trim), twist_up=Vector((0, -1, 0))))
                edges.append((x - w / 2 - 0.09, x + w / 2 + 0.09))
            elif k == 'bay':
                proj = it.get('proj', 0.5)
                gh = glaze_top - 0.5 - sill
                openings.append(Opening(x, sill + 0.02, w - 0.1, gh))
                objs, info = bow_window(self.nm('bay'), x, 0.0, w, gh, proj, it.get('frame', trim), facets=it.get('facets', 5),
                                          cols_per=it.get('cols', 2), rows=it.get('rows', 3), roof_mat=it.get('roof', 'lead'),
                                          stall_mat=it.get('stall', paint), sill_h=sill, cornice_mat=it.get('cornice', None))
                out += objs
                K.empty(f'display.{self.disp}', (x, 0.08, sill), {'halfWidth': info['halfWidth'], 'depth': info['depth'], 'interiorDepth': 1.5,
                                                                   'height': gh, **({'theme': it.get('theme', theme)} if it.get('theme', theme) else {}),
                                                                   'glow': it.get('glow', glow)})
                self.disp += 1
                edges.append((x - w / 2, x + w / 2))
            else:  # flat shop window in a moulded frame over a panelled stallboard
                s = it.get('sill', sill)
                gh = glaze_top - s
                op = Opening(x, s, w, gh, arch=it.get('arch', 'flat'), rise=it.get('rise', 0.0))
                openings.append(op)
                out += window_joinery(self.nm('sw'), op, it.get('frame', trim), cols=it.get('cols', 3), rows=it.get('rows', 2),
                                        recess=0.08, sill_mat=it.get('sill_mat', 'sandstone'), frame=0.06, bar=0.03)
                # stallboard panels
                out.append(self.box((w - 0.2, 0.035, max(0.1, s - 0.32)), (x, -0.017, s / 2 + 0.06), it.get('stall', paint), bevel=0.012))
                out.append(self.box((w - 0.36, 0.02, max(0.06, s - 0.46)), (x, -0.04, s / 2 + 0.06), it.get('stall', paint), bevel=0.008))
                K.empty(f'display.{self.disp}', (x, 0.1, s), {'halfWidth': w / 2 - 0.08, 'depth': 0.0, 'interiorDepth': 1.5, 'height': gh,
                                                                **({'theme': it.get('theme', theme)} if it.get('theme', theme) else {}),
                                                                'glow': it.get('glow', glow)})
                self.disp += 1
                edges.append((x - w / 2 - 0.06, x + w / 2 + 0.06))
        out.append(K.wall(self.nm('gwall'), self.W, h, 0.3, wall or paint, openings=openings))
        # pilasters at both ends and between items
        edges.sort()
        pxs = [-hx + pil_w / 2 + 0.02, hx - pil_w / 2 - 0.02]
        for (a0, a1), (b0, b1) in zip(edges, edges[1:]):
            if b0 - a1 > pil_w * 0.8:
                pxs.append((a1 + b0) / 2)
        for px in pxs:
            out += self.pilaster(px, f_bot, trim, pilaster, gold, pil_w)
        if consoles:
            for sx in (-1, 1):
                out.append(K.corbel(self.nm('cons'), V(sx * (hx - pil_w / 2 - 0.02), fascia_y, f_top + 0.02), 0.22, fascia_h + 0.12,
                                    console_mat or trim, thick=pil_w - 0.04))
        # fascia: recessed board in a gilt frame, cornice over, bed mould under
        fz = (f_top + f_bot) / 2
        fw = self.W - 2 * fascia_inset
        out.append(self.box((fw + 0.06, 0.07, fascia_h + 0.04), (0, fascia_y - 0.035, fz), fascia_mat, bevel=0.012))
        fy = fascia_y - 0.07
        frame = [V(-fw / 2, fy, fz - fascia_h / 2 + 0.02), V(fw / 2, fy, fz - fascia_h / 2 + 0.02), V(fw / 2, fy, fz + fascia_h / 2 - 0.02),
                 V(-fw / 2, fy, fz + fascia_h / 2 - 0.02)]
        out.append(K.sweep(self.nm('ffr'), [(0, 0), (0.02, 0), (0.03, 0.015), (0.03, 0.035), (0, 0.035)], frame, gold, closed=True,
                           twist_up=Vector((0, -1, 0))))
        K.empty('fascia.0', (0, fy - 0.006, fz), {'width': fw - 0.12, 'height': fascia_h - 0.12})
        self.fascias = 1
        out.append(K.sweep(self.nm('corn'), K.PROFILE['fascia_top'], [V(-hx, fascia_y, f_top), V(hx, fascia_y, f_top)], cornice_mat))
        out.append(K.sweep(self.nm('bed'), [(0, 0), (0.05, 0), (0.05, 0.03), (0.02, 0.06), (0, 0.06)],
                           [V(-hx + 0.02, fascia_y, f_bot - 0.06), V(hx - 0.02, fascia_y, f_bot - 0.06)], trim))
        # lead flashing over the cornice
        out.append(self.box((self.W, 0.24, 0.03), (0, fascia_y - 0.09, h + 0.0), 'lead'))
        # plinth, broken at doors
        if plinth:
            cuts = sorted([(it['x'] - it['w'] / 2 - 0.02, it['x'] + it['w'] / 2 + 0.02) for it in items if it['kind'] == 'door'])
            x = -hx
            for (c0, c1) in cuts + [(hx, hx)]:
                if c0 - x > 0.05:
                    out.append(K.sweep(self.nm('plinth'), [(0, 0), (0.05, 0), (0.05, 0.22), (0.03, 0.26), (0, 0.27)],
                                       [V(x, 0, 0), V(c0, 0, 0)], plinth))
                x = c1
        self.levels.append((0.0, h, 0.0))
        self.z = h
        self.fy = 0.0
        return out

    def pilaster(self, px, top, mat, style, gold, w=0.24):
        out = []
        hgt = top - 0.5
        out.append(self.box((w + 0.06, 0.12, 0.5), (px, -0.06, 0.25), mat, bevel=0.02))
        if style == 'column':  # engaged round half-column with a turned base
            out.append(K.cylinder(self.nm('col'), w * 0.42, hgt - 0.15, (px, -0.0, 0.5 + (hgt - 0.15) / 2), mat, segs=12, r2=w * 0.38))
            out.append(K.lathe(self.nm('colb'), [(w * 0.5, 0), (w * 0.5, 0.05), (w * 0.44, 0.08), (w * 0.42, 0.1)], (px, 0.0, 0.5), mat, segs=12))
        else:
            out.append(self.box((w, 0.08, hgt - 0.1), (px, -0.04, 0.5 + (hgt - 0.1) / 2), mat, bevel=0.015))
            if style == 'fluted':
                for k in range(3):
                    out.append(self.box((0.028, 0.02, hgt - 0.35), (px - w * 0.29 + k * w * 0.29, -0.085, 0.62 + (hgt - 0.35) / 2), mat, bevel=0.008))
            elif style == 'panel':
                out.append(self.box((w - 0.08, 0.02, hgt - 0.5), (px, -0.09, 0.75 + (hgt - 0.5) / 2), mat, bevel=0.01))
            elif style == 'rustic':
                for k in range(int((hgt - 0.1) / 0.36)):
                    out.append(self.box((w + 0.02, 0.1, 0.3), (px, -0.06, 0.66 + k * 0.36), mat, bevel=0.025))
        out.append(self.box((w + 0.08, 0.14, 0.12), (px, -0.07, top - 0.06), mat, bevel=0.02))
        if gold:
            out.append(self.box((w + 0.02, 0.02, 0.04), (px, -0.145, top - 0.06), gold))
        return out

    # ----------------------------------------------------------------- storeys
    def storey(self, h, wall='render', mat='tint:plaster:#e6dcc4', jetty=0.0, windows=(), frame='tint:oak:#e8e0d0',
               timber='tint:oak:#3b2618', sill_mat='sandstone', string=None, pattern='square', quoins=None, post_step=0.55,
               tile_mat='terracotta', board_mat=None, bracket_mat=None, side_overhang=0.0, room=True):
        """One upper storey. windows: dicts x, w, h, z (sill above base, default 0.85), arch, cols, rows,
        kind ('sash' | 'casement' | 'blind' | 'boarded' | 'oriel' | 'round'), shutters, box (window box), lintel."""
        hx, z = self.hx, self.z
        out = []
        if jetty > 0:
            j = K.jetty(self.nm('jet'), -hx + 0.02, hx - 0.02, z, jetty, timber if wall in ('timber',) else (bracket_mat or timber),
                        bracket_mat=bracket_mat)
            # keep the jetty brackets and joists inside the frontage
            self.shift(j, self.fy)
            out += j
        elif string:
            out.append(K.sweep(self.nm('str'), K.PROFILE['string'], [V(-hx, self.fy, z - 0.02), V(hx, self.fy, z - 0.02)], string))
        fy = self.fy - jetty
        loc = []
        ops = []
        for w in windows:
            ops.append(Opening(w['x'], w.get('z', 0.85), w['w'], w['h'], arch=w.get('arch', 'flat'), rise=w.get('rise', 0.0)))
        holes = [o for o, w in zip(ops, windows) if w.get('kind', 'sash') not in ('blind',)]
        loc.append(K.wall(self.nm('wall'), self.W, h, 0.3, mat, openings=holes, base=z))
        # finishes
        if wall == 'timber':
            loc += self.timber_frame(-hx, hx, z, z + h, -0.04, timber, ops, pattern, post_step)
        elif wall == 'tile':
            loc += self.cladding(z, h, ops, tile_mat, 'tile')
        elif wall == 'weather':
            loc += self.cladding(z, h, ops, board_mat or mat, 'board')
        if quoins:
            for sx in (-1, 1):
                n = int((h - 0.1) / 0.32)
                for k in range(n):
                    long = k % 2 == 0
                    qw = 0.42 if long else 0.26
                    loc.append(self.box((qw, 0.05, 0.28), (sx * (hx - qw / 2), -0.02, z + 0.06 + k * 0.32 + 0.14), quoins, bevel=0.02))
        for o, w in zip(ops, windows):
            loc += self.window(o, w, z, frame, sill_mat, wall, timber)
            if room and w.get('kind', 'sash') not in ('blind', 'boarded'):
                loc.append(self.interior_box(o.x, z + o.z, o.w, o.h, 0.0))
        self.shift(loc, fy)
        out += loc
        self.levels.append((z, z + h, fy))
        self.fy = fy
        self.z = z + h
        return out

    def window(self, o: Opening, w, z, frame, sill_mat, wall, timber):
        kind = w.get('kind', 'sash')
        out = []
        if kind == 'blind':   # painted-out blind window: a recessed panel with a sill
            out.append(self.box((o.w, 0.04, o.h), (o.x, -0.0, z + o.z + o.h / 2), w.get('blind_mat', frame), bevel=0.01))
            return out
        if kind == 'oriel':
            proj = w.get('proj', 0.45)
            objs, _ = bow_window(self.nm('ori'), o.x, z + o.z - 0.45, o.w + 0.1, o.h, proj, frame, facets=w.get('facets', 3),
                                   cols_per=w.get('cols', 2), rows=w.get('rows', 3), roof_mat=w.get('roof', 'lead'),
                                   stall_mat=w.get('stall', frame), sill_h=0.45)
            out += objs
            # corbelled support under the oriel
            bm = bmesh.new()
            n = 7
            top, bot = [], []
            for i in range(n + 1):
                a = math.pi * i / n
                x = o.x - (o.w / 2 + 0.05) * math.cos(a)
                y = -(proj - 0.02) * math.sin(a) ** 0.85
                top.append(bm.verts.new((x, y, z + o.z - 0.45)))
            tip = bm.verts.new((o.x, 0.0, z + o.z - 0.45 - w.get('drop', 0.7)))
            for i in range(n):
                bm.faces.new((top[i], top[i + 1], tip))
            bm.faces.new(list(reversed(top)))
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            out.append(K.new_obj(self.nm('orib'), bm, w.get('corbel', frame)))
            out.append(K.lathe(self.nm('oridrop'), [(0.06, 0), (0.07, -0.08), (0.03, -0.18), (0.0, -0.3)],
                               (o.x, -0.04, z + o.z - 0.45 - w.get('drop', 0.7) + 0.05), w.get('corbel', frame), segs=8))
            return out
        cols = w.get('cols', 2 if kind == 'sash' else 3)
        rows = w.get('rows', 3 if kind == 'sash' else 2)
        recess = 0.06 if wall == 'timber' else 0.12
        out += window_joinery(self.nm('win'), o, w.get('frame', frame), cols=cols, rows=rows, recess=recess, base=z,
                                sill=w.get('sill', wall != 'timber'), sill_mat=sill_mat, frame=0.06, bar=0.03,
                                lintel_mat=w.get('lintel'), keystone=w.get('keystone', False))
        if kind == 'boarded':
            for k in range(3):
                pl = self.box((o.w + 0.14, 0.03, 0.15), (o.x, -0.03, z + o.z + 0.25 + k * (o.h - 0.4) / 2), 'tint:oak:#6a5034', bevel=0.008)
                pl.rotation_euler = (0, self.rng.uniform(-0.15, 0.15), 0)
                out.append(pl)
        if w.get('arch_trim'):
            out.append(K.sweep(self.nm('arc'), [(0, 0), (0.1, 0), (0.1, 0.03), (0.08, 0.05), (0.02, 0.05), (0, 0.04)],
                               [V(x, 0, z + zz) for (x, zz) in K._opening_outline(o)[1:]] + [V(o.x - o.w / 2, 0, z + o.z)],
                               w['arch_trim'], twist_up=Vector((0, -1, 0))))
        if w.get('pediment'):
            pm = w['pediment']
            top = z + o.z + o.h
            out.append(self.box((o.w + 0.3, 0.12, 0.08), (o.x, -0.06, top + 0.1), pm, bevel=0.015))
            out.append(self.prism([(o.x - o.w / 2 - 0.18, top + 0.14), (o.x + o.w / 2 + 0.18, top + 0.14), (o.x, top + 0.42)], -0.12, 0.0, pm))
        if w.get('hood'):
            hm = w['hood']
            top = z + o.z + o.h
            out.append(self.box((o.w + 0.24, 0.16, 0.06), (o.x, -0.08, top + 0.12), hm, bevel=0.012))
            for sx in (-1, 1):
                out.append(K.corbel(self.nm('hc'), V(o.x + sx * (o.w / 2 + 0.06), 0, top + 0.1), 0.15, 0.24, hm, thick=0.06))
        if w.get('shutters'):
            sm = w['shutters']
            for sx in (-1, 1):
                cx = o.x + sx * (o.w / 2 + 0.03 + o.w * 0.25)
                out.append(self.box((o.w * 0.48, 0.04, o.h), (cx, -0.03, z + o.z + o.h / 2), sm, bevel=0.01))
                for k in range(int(o.h / 0.14)):
                    out.append(self.box((o.w * 0.42, 0.015, 0.05), (cx, -0.055, z + o.z + 0.1 + k * 0.14), sm))
        if w.get('box'):
            out += self.window_box(o.x, o.w, z + o.z, w['box'])
        return out

    def window_box(self, cx, w, z, flowers=('#c84a6a',)):
        out = [self.box((w + 0.1, 0.24, 0.2), (cx, -0.16, z - 0.12), 'tint:oak:#4a2e1c', bevel=0.015)]
        n = max(3, int(w / 0.2))
        for k in range(n):
            x = cx - w / 2 + (k + 0.5) * w / n
            out.append(self.box((0.2, 0.16, self.rng.uniform(0.12, 0.26)), (x, -0.18, z), 'tint:plaster:#4a7a3a', bevel=0.05, seg=1))
            if k % 2 == 0 and flowers:
                out.append(K.box(self.nm('fl'), (0.09, 0.09, 0.09), (x + 0.04, -0.25, z + 0.12), f'tint:plaster:{flowers[k // 2 % len(flowers)]}', bevel=0.04, segments=1))
        # trailing ivy
        for k in range(2):
            out.append(self.box((0.12, 0.05, self.rng.uniform(0.3, 0.6)), (cx - w / 2 + 0.1 + k * (w - 0.2), -0.27, z - 0.4), 'tint:plaster:#4a7a3a', bevel=0.02))
        return out

    def timber_frame(self, x0, x1, z0, z1, y, mat, ops, pattern='square', step=0.55):
        out = []
        out.append(self.beam((x0, y, z0 + 0.08), (x1, y, z0 + 0.08), 0.16, mat))
        out.append(self.beam((x0, y, z1 - 0.09), (x1, y, z1 - 0.09), 0.18, mat))
        def blocked(x, z, m=0.08):
            return any(o.x - o.w / 2 - m < x < o.x + o.w / 2 + m and o.z - 0.12 < z - z0 < o.z + o.h + 0.12 for o in ops)
        def seg_runs(x):
            runs, cur = [], None
            N = 24
            for k in range(N + 1):
                zz = z0 + 0.16 + (z1 - z0 - 0.34) * k / N
                if blocked(x, zz):
                    if cur is not None:
                        runs.append((cur, zz)); cur = None
                elif cur is None:
                    cur = zz
            if cur is not None:
                runs.append((cur, z1 - 0.18))
            return runs
        if pattern == 'close':
            step = 0.34
        n = max(2, round((x1 - x0) / step))
        xs = [x0 + 0.08 + (x1 - x0 - 0.16) * i / n for i in range(n + 1)]
        # window posts: always frame each opening
        for o in ops:
            for sx in (-1, 1):
                xx = o.x + sx * (o.w / 2 + 0.07)
                if x0 + 0.1 < xx < x1 - 0.1:
                    out.append(self.beam((xx, y, z0 + 0.16), (xx, y, z1 - 0.18), 0.13, mat))
            out.append(self.beam((o.x - o.w / 2 - 0.07, y, z0 + o.z - 0.07), (o.x + o.w / 2 + 0.07, y, z0 + o.z - 0.07), 0.12, mat))
            out.append(self.beam((o.x - o.w / 2 - 0.07, y, z0 + o.z + o.h + 0.07), (o.x + o.w / 2 + 0.07, y, z0 + o.z + o.h + 0.07), 0.12, mat))
        for x in xs:
            for (za, zb) in seg_runs(x):
                if zb - za > 0.2:
                    out.append(self.beam((x, y, za), (x, y, zb), 0.13, mat))
        zm = z0 + (z1 - z0) * 0.45
        if pattern in ('square', 'braced', 'herring'):
            for i in range(n):
                xa, xb = xs[i], xs[i + 1]
                if not any(blocked(xa + (xb - xa) * t, zm) for t in (0.1, 0.5, 0.9)):
                    out.append(self.beam((xa, y, zm), (xb, y, zm), 0.1, mat))
                    if pattern == 'braced' and i in (0, n - 1):
                        lo = (xa, y, z0 + 0.18) if i == 0 else (xb, y, z0 + 0.18)
                        hi = (xb, y, zm - 0.04) if i == 0 else (xa, y, zm - 0.04)
                        out.append(self.beam(lo, hi, 0.1, mat))
                    if pattern == 'herring':
                        ok = not any(blocked(xa + (xb - xa) * t, zm + (z1 - zm) * t * 0.8) for t in (0.1, 0.5, 0.9))
                        if ok:
                            xm_ = (xa + xb) / 2
                            out.append(self.beam((xa, y, zm + 0.05), (xm_, y, z1 - 0.2), 0.08, mat))
                            out.append(self.beam((xb, y, zm + 0.05), (xm_, y, z1 - 0.2), 0.08, mat))
        if pattern == 'cross':  # St Andrew's crosses in clear panels under the windows
            for o in ops:
                if o.z > 0.55:
                    for k in range(max(1, round(o.w / 0.6))):
                        ka = o.x - o.w / 2 + o.w * k / max(1, round(o.w / 0.6))
                        kb = o.x - o.w / 2 + o.w * (k + 1) / max(1, round(o.w / 0.6))
                        out.append(self.beam((ka, y + 0.01, z0 + 0.18), (kb, y + 0.01, z0 + o.z - 0.12), 0.08, mat))
                        out.append(self.beam((kb, y + 0.01, z0 + 0.18), (ka, y + 0.01, z0 + o.z - 0.12), 0.08, mat))
        return out

    def cladding(self, z0, h, ops, mat, kind):
        """Tile-hanging (small overlapping courses) or weatherboard, broken around openings."""
        out = []
        step = 0.15 if kind == 'tile' else 0.2
        n = int((h - 0.1) / step)
        hx = self.hx
        for k in range(n):
            zc = z0 + 0.12 + k * step
            spans = [(-hx, hx)]
            for o in ops:
                if z0 + o.z - 0.02 < zc + step * 0.5 and zc - step * 0.2 < z0 + o.z + o.h + 0.06:
                    a, b = o.x - o.w / 2 - 0.1, o.x + o.w / 2 + 0.1
                    nxt = []
                    for (s0, s1) in spans:
                        if b <= s0 or a >= s1:
                            nxt.append((s0, s1))
                        else:
                            if a > s0:
                                nxt.append((s0, a))
                            if b < s1:
                                nxt.append((b, s1))
                    spans = nxt
            for (s0, s1) in spans:
                if s1 - s0 < 0.06:
                    continue
                if kind == 'tile':
                    o = self.box((s1 - s0, 0.022, step + 0.03), ((s0 + s1) / 2, -0.03, zc + step / 2), mat)
                    o.rotation_euler = (-0.12, 0, 0)
                else:
                    o = self.box((s1 - s0, 0.024, step + 0.02), ((s0 + s1) / 2, -0.03, zc + step / 2), mat)
                    o.rotation_euler = (-0.1, 0, 0)
                out.append(o)
        # corner boards
        if kind == 'board':
            for sx in (-1, 1):
                out.append(self.box((0.12, 0.06, h), (sx * (hx - 0.06), -0.04, z0 + h / 2), mat, bevel=0.01))
        return out

    # ------------------------------------------------------------------- roofs
    def _slab(self, pts, a0, a1, mat, axis, thick=0.06, course=0.0, out_sign=1):
        """Roof covering: the open polyline `pts` (u, z), offset outward, given thickness; extruded along
        axis between a0 and a1. course > 0 adds a sawtooth tile course step on each segment."""
        top, bot = [], []
        n = len(pts)
        def normal(i):
            if i == 0:
                d = pts[1] - pts[0]
            elif i == n - 1:
                d = pts[-1] - pts[-2]
            else:
                d = (pts[i + 1] - pts[i]).normalized() + (pts[i] - pts[i - 1]).normalized()
            d = d.normalized()
            nn = Vector((-d.y, d.x)) * out_sign
            if 0 < i < n - 1:
                a = (pts[i] - pts[i - 1]).normalized(); b = (pts[i + 1] - pts[i]).normalized()
                nn = nn / max(0.3, math.sqrt((1 + a.dot(b)) / 2))
            return nn
        for i, p in enumerate(pts):
            nv = normal(i)
            top.append(p + nv * 0.02)
            bot.append(p - nv * (thick - 0.02))
        poly = []
        for i in range(n - 1):
            a, b = top[i], top[i + 1]
            poly.append(a)
            L = (b - a).length
            if course > 0 and L > course * 2:
                d = (b - a).normalized()
                nv = Vector((-d.y, d.x)) * out_sign
                m = int(L / course)
                # descend-the-slope steps: each course's lower edge stands proud
                for k in range(1, m):
                    q = a + d * (L * k / m)
                    up_dir = 1 if b.y > a.y else -1
                    if up_dir > 0:   # going up the slope: step out then continue
                        poly.append(q)
                        poly.append(q + nv * 0.022)
                    else:
                        poly.append(q + nv * 0.022)
                        poly.append(q)
        poly.append(top[-1])
        ring = [(p.x, p.y) for p in poly] + [(p.x, p.y) for p in reversed(bot)]
        return self.prism(ring, a0, a1, mat, axis)

    def gable_roof(self, prof=None, pitch=52, mat='slate-tile', gable='tint:plaster:#e2d6bc', barge='tint:oak:#3b2618',
                   overhang=0.3, fret=False, finial=True, jetty=0.0, gutter=True, course=0.24, back=None, gable_jetty_mat=None,
                   barge_w=0.2):
        """Street-facing gable: ridge front-to-back. prof: list of (x, dz) from left eave (−hx) to right eave (+hx);
        defaults to a symmetric pitch. Returns the ridge height."""
        hx, z = self.hx, self.z
        if jetty:
            j = K.jetty(self.nm('gjet'), -hx + 0.02, hx - 0.02, z, jetty, gable_jetty_mat or barge)
            self.shift(j, self.fy)
            self.fy -= jetty
        if prof is None:
            prof = [(-hx, 0.0), (0.0, hx * math.tan(math.radians(pitch))), (hx, 0.0)]
        y0, y1 = self.fy, self.D
        poly = [(x, z + dz) for (x, dz) in prof]
        closed = ([(prof[0][0], z)] if prof[0][1] > 1e-4 else []) + poly + ([(prof[-1][0], z)] if prof[-1][1] > 1e-4 else [])
        self.prism(closed, y0, y1, gable)
        pts = [Vector((x, z + dz)) for (x, dz) in prof]
        self._slab(pts, y0 - overhang, y1 + 0.02, mat, 'y', course=course)
        top = max(dz for _, dz in prof) + z
        # bargeboards follow the front verge, ridge roll, finial
        path = [V(x, y0 - overhang + 0.06, zz + 0.02) for (x, zz) in poly]
        K.sweep(self.nm('barge'), [(0.0, 0.0), (barge_w, 0.0), (barge_w, 0.04), (0.0, 0.04)], path, barge, twist_up=Vector((0, -1, 0)))
        if fret:
            for i in range(len(poly) - 1):
                a, b = Vector(poly[i]), Vector(poly[i + 1])
                m = max(2, int((b - a).length / 0.32))
                for k in range(1, m):
                    p = a.lerp(b, k / m)
                    K.cylinder(self.nm('fret'), 0.028, 0.16, (p.x, y0 - overhang + 0.08, p.y - barge_w - 0.06), barge, segs=6, r2=0.006)
        ix = max(range(len(prof)), key=lambda i: prof[i][1])
        rx = prof[ix][0]
        K.cylinder(self.nm('ridge'), 0.07, y1 - y0 + overhang, (rx, (y0 - overhang + y1) / 2, top + 0.05), mat, segs=8, rot=(math.pi / 2, 0, 0))
        if finial:
            K.lathe(self.nm('fin'), [(0.06, -0.3), (0.06, -0.05), (0.05, 0), (0.06, 0.05), (0.03, 0.12), (0.05, 0.2), (0.02, 0.32), (0.0, 0.5)],
                    (rx, y0 - overhang + 0.04, top + 0.02), barge, segs=8)
        self.top_z = top
        self.roof = ('gable', prof, y0, z)
        return top

    def eaves_roof(self, prof=None, pitch=48, mat='slate-tile', end_mat='brick', fascia='tint:oak:#3b2618', overhang=0.3,
                   course=0.24, gutter='iron'):
        """Eaves to the street: ridge along X. prof: list of (y, dz) from the front eave (y = fy) to the back (y = D)."""
        hx, z = self.hx, self.z
        y0, y1 = self.fy, self.D
        if prof is None:
            r = (y1 - y0) / 2 * math.tan(math.radians(pitch))
            prof = [(y0, 0.0), ((y0 + y1) / 2, r), (y1, 0.0)]
        poly = [(y, z + dz) for (y, dz) in prof]
        closed = ([(prof[0][0], z)] if prof[0][1] > 1e-4 else []) + poly + ([(prof[-1][0], z)] if prof[-1][1] > 1e-4 else [])
        self.prism(closed, -hx, hx, end_mat, axis='x')
        # covering: extend the front slope down past the eave by the overhang
        pts = [Vector((y, z + dz)) for (y, dz) in prof]
        d = (pts[1] - pts[0]).normalized()
        pts[0] = pts[0] - d * (overhang / max(0.2, abs(d.x)))
        self._slab(pts, -hx, hx, mat, 'x', course=course)
        # eaves fascia board and gutter
        e = pts[0]
        K.box(self.nm('efas'), (self.W, 0.04, 0.2), (0, e.x - 0.02, e.y - 0.06), fascia, bevel=0.008)
        if gutter:
            K.cylinder(self.nm('gut'), 0.06, self.W, (0, e.x - 0.08, e.y - 0.1), gutter, segs=8, rot=(0, math.pi / 2, 0))
        top = z + max(dz for _, dz in prof)
        self.top_z = top
        self.roof = ('eaves', prof, y0, z)
        return top

    def roof_z_at(self, x, y):
        """Height of the roof surface above (x, y)."""
        kind, prof, y0, z = self.roof
        u = x if kind == 'gable' else y
        for (ua, da), (ub, db) in zip(prof, prof[1:]):
            if ua <= u <= ub:
                return z + da + (db - da) * (u - ua) / max(1e-6, ub - ua)
        return z

    def roof_y_at(self, height):
        """For an eaves roof: y on the front slope at absolute height `height`."""
        _, prof, y0, z = self.roof
        for (ya, da), (yb, db) in zip(prof, prof[1:]):
            if db > da and z + da <= height <= z + db:
                return ya + (yb - ya) * (height - z - da) / (db - da)
        return prof[0][0]

    def dormer(self, cx, w, h, z_base=None, wall_mat='tint:plaster:#e6dcc4', frame='tint:oak:#e8e0d0', pitch=50, roof_mat='slate-tile',
               kind='gable', cols=2, rows=2, arch='flat'):
        """Dormer sitting on an eaves roof's front slope."""
        z_base = self.z + 0.25 if z_base is None else z_base
        yf = self.roof_y_at(z_base + 0.05) - 0.05
        depth = max(0.6, self.roof_y_at(z_base + h + 0.4) - yf + 0.4)
        out = []
        op = Opening(cx, 0.12, w - 0.3, h - 0.22, arch=arch)
        wl = K.wall(self.nm('dw'), w, h, 0.1, wall_mat, openings=[op], base=z_base, x0=cx - w / 2)
        out.append(wl)
        out += window_joinery(self.nm('dwin'), op, frame, base=z_base, recess=0.05, cols=cols, rows=rows, sill=False, frame=0.05, bar=0.028)
        out.append(self.interior_box(cx, z_base + 0.12, w - 0.3, h - 0.22, -0.3, depth=0.7))
        for sx in (-1, 1):
            out.append(self.box((0.08, depth, h), (cx + sx * (w / 2 - 0.04), depth / 2, z_base + h / 2), wall_mat))
        self.shift(out, yf)
        if kind == 'gable':
            r = (w / 2 + 0.1) * math.tan(math.radians(pitch))
            self.prism([(cx - w / 2, z_base + h), (cx + w / 2, z_base + h), (cx, z_base + h + r - 0.05)], yf, yf + depth, wall_mat)
            pts = [Vector((cx - w / 2 - 0.12, z_base + h - 0.12 * math.tan(math.radians(pitch)))), Vector((cx, z_base + h + r)),
                   Vector((cx + w / 2 + 0.12, z_base + h - 0.12 * math.tan(math.radians(pitch))))]
            self._slab(pts, yf - 0.12, yf + depth, roof_mat, 'y', course=0)
            K.sweep(self.nm('dbarge'), [(0.0, 0.0), (0.12, 0.0), (0.12, 0.03), (0.0, 0.03)],
                    [V(p.x, yf - 0.1, p.y) for p in pts], frame, twist_up=Vector((0, -1, 0)))
        elif kind == 'segment':  # curved lead roof
            pts = [Vector((cx - w / 2 - 0.08 + (w + 0.16) * i / 8, z_base + h + 0.22 * math.sin(math.pi * i / 8))) for i in range(9)]
            self.prism([(p.x, p.y - 0.01) for p in pts] + [(cx + w / 2, z_base + h - 0.05), (cx - w / 2, z_base + h - 0.05)],
                       yf, yf + depth, wall_mat)
            self._slab(pts, yf - 0.1, yf + depth, 'lead', 'y', course=0)
        else:  # flat-topped with a cornice
            K.box(self.nm('dtop'), (w + 0.2, depth + 0.1, 0.12), (cx, yf + depth / 2 - 0.05, z_base + h + 0.06), 'lead', bevel=0.02)
            K.sweep(self.nm('dcorn'), K.PROFILE['string'], [V(cx - w / 2 - 0.02, yf, z_base + h - 0.1), V(cx + w / 2 + 0.02, yf, z_base + h - 0.1)], frame)
        return out

    def crow_gable(self, steps=5, pitch=55, mat='brick', coping='sandstone', roof_mat='slate-tile', thick=0.3):
        """Crow-stepped parapet gable in front of a ridge-front roof (call instead of gable_roof)."""
        hx, z = self.hx, self.z
        top = self.gable_roof(pitch=pitch, mat=roof_mat, gable=mat, overhang=0.0, finial=False, barge_w=0.01)
        rise = top - z
        sw = hx / (steps + 0.5)
        st = [(hx - i * sw, z + rise * (i + 1) / (steps + 0.5) + 0.25) for i in range(steps)]
        apex = z + rise + 0.55
        pts = [(-hx, z), (hx, z)]
        for (x, zz) in st:
            pts += [(x, zz), (x - sw, zz)]
        pts += [(sw / 2, apex), (-sw / 2, apex)]
        for (x, zz) in reversed(st):
            pts += [(-(x - sw), zz), (-x, zz)]
        self.prism(pts, self.fy - 0.02, self.fy + thick, mat)
        for (x, zz) in st:
            for sx in (-1, 1):
                K.box(self.nm('cop'), (sw + 0.06, thick + 0.1, 0.08), (sx * (x - sw / 2), self.fy + thick / 2 - 0.02, zz + 0.04), coping, bevel=0.015)
        K.box(self.nm('cop'), (sw + 0.06, thick + 0.1, 0.08), (0, self.fy + thick / 2 - 0.02, apex + 0.04), coping, bevel=0.015)
        K.lathe(self.nm('cball'), [(0.0, 0), (0.08, 0.02), (0.04, 0.08), (0.1, 0.18), (0.0, 0.3)], (0, self.fy + 0.12, apex + 0.08), coping, segs=10)
        self.top_z = apex + 0.38
        return top

    # ---------------------------------------------------------- extras
    def chimney(self, x, y, h=2.0, w=0.6, d=0.5, pots=2, mat='brick', base=None, tilt=(0.0, 0.0)):
        """Stack rising from `base` (defaults to the roof top minus a bit)."""
        if base is None:
            base = min(self.roof_z_at(x + sx * w / 2, y + sy * d / 2) for sx in (-1, 1) for sy in (-1, 1)) - 0.1
        objs = K.chimney(self.nm('ch'), x, y, base, w, d, h, material=mat, pots=pots, rng=self.rng)
        for o in objs:
            if o.type == 'MESH':
                o.rotation_euler = (tilt[0], tilt[1], 0)
        return objs

    def lantern(self, x, z, y=None, arm=0.42, glow='#ffc27a', frame='iron', light=True):
        """Wall bracket with a hexagonal glazed lantern (glass centred at height z); a lamp.0 anchor at its flame."""
        y = self.fy if y is None else y
        out = []
        ct = z + 0.36
        out.append(self.box((0.12, 0.04, 0.34), (x, y - 0.02, ct - 0.05), frame, bevel=0.01))
        out.append(K.tube(self.nm('larm'), K.bezier_path((x, y - 0.03, ct + 0.06), (x, y - arm * 0.6, ct + 0.16), (x, y - arm, ct + 0.14), (x, y - arm, ct - 0.02)), 0.014, frame))
        out.append(K.tube(self.nm('lscr'), K.bezier_path((x, y - 0.03, ct - 0.18), (x, y - arm * 0.5, ct - 0.2), (x, y - arm * 0.75, ct - 0.02), (x, y - arm * 0.55, ct + 0.1)), 0.01, frame))
        cy = y - arm
        out.append(K.lathe(self.nm('lbody'), [(0.0, -0.3), (0.03, -0.28), (0.07, -0.2), (0.09, -0.16), (0.09, -0.14), (0.12, -0.13), (0.0, -0.13)], (x, cy, z), frame, segs=6))
        out.append(K.cylinder(self.nm('lglass'), 0.1, 0.26, (x, cy, z), f'glow:{glow}:2.5', segs=6, r2=0.12))
        out.append(K.lathe(self.nm('ltop'), [(0.0, 0.12), (0.145, 0.12), (0.145, 0.145), (0.08, 0.22), (0.03, 0.26), (0.04, 0.3), (0.0, 0.36)], (x, cy, z), frame, segs=6))
        for k in range(6):
            a = 2 * math.pi * k / 6
            out.append(K.box(self.nm('lbar'), (0.016, 0.016, 0.27), (x + 0.11 * math.cos(a), cy + 0.11 * math.sin(a), z), frame,
                             rot=(math.sin(a) * 0.08, -math.cos(a) * 0.08, 0)))
        if light:
            K.empty('lamp.0', (x, cy, z), {'color': glow, 'intensity': 2.2, 'distance': 6})
        return out

    def hang(self, x, z, text, arm=1.0, width=0.62, height=0.44, ground='#1a1a1a', style='gold', y=None):
        K.empty('hang.0', (x, (self.fy if y is None else y) - 0.05, z), {'arm': arm, 'width': width, 'height': height, 'text': text,
                                                                          'ground': ground, 'style': style})
        # wall plate the bracket bolts to
        self.box((0.14, 0.05, 0.5), (x, (self.fy if y is None else y) - 0.02, z - 0.05), 'iron', bevel=0.01)

    def board(self, x, z, w, h, mat, gold='brass', y=None, index=1, tilt=0.0):
        """A small lettering board with a gilt edge (fascia.N anchor)."""
        y = self.fy if y is None else y
        self.box((w + 0.08, 0.05, h + 0.08), (x, y - 0.025, z), mat, bevel=0.012)
        fr = [V(x - w / 2, y - 0.05, z - h / 2), V(x + w / 2, y - 0.05, z - h / 2), V(x + w / 2, y - 0.05, z + h / 2), V(x - w / 2, y - 0.05, z + h / 2)]
        K.sweep(self.nm('bfr'), [(0, 0), (0.015, 0), (0.02, 0.012), (0.02, 0.028), (0, 0.028)], fr, gold, closed=True, twist_up=Vector((0, -1, 0)))
        K.empty(f'fascia.{index}', (x, y - 0.056, z), {'width': w - 0.06, 'height': h - 0.06, 'tilt': tilt})

    def awning(self, x0, x1, z_top, proj=1.3, drop=0.6, stripes=('paint-magenta', 'paint-cream'), stripe_w=0.25, y=0.0,
               valance=0.2, scallop=True, frame='iron'):
        """Striped canvas shop awning sloping from the wall (z_top) out over the pavement, scalloped valance."""
        out = []
        L = math.hypot(proj, drop)
        ang = math.atan2(drop, proj)
        n = max(2, round((x1 - x0) / stripe_w))
        sw = (x1 - x0) / n
        for i in range(n):
            cx = x0 + (i + 0.5) * sw
            o = self.box((sw + 0.002, L, 0.02), (cx, y - proj / 2, z_top - drop / 2), stripes[i % len(stripes)])
            o.rotation_euler = (ang, 0, 0)
            out.append(o)
            # valance
            out.append(self.box((sw + 0.002, 0.015, valance), (cx, y - proj - 0.01, z_top - drop - valance / 2 + 0.01), stripes[i % len(stripes)]))
            if scallop:
                out.append(K.cylinder(self.nm('scal'), sw / 2, 0.014, (cx, y - proj - 0.01, z_top - drop - valance + 0.01),
                                      stripes[i % len(stripes)], segs=8, rot=(math.pi / 2, 0, 0)))
        # roller box at the wall, iron arms and a front rail
        out.append(self.box((x1 - x0 + 0.1, 0.16, 0.16), ((x0 + x1) / 2, y - 0.08, z_top + 0.04), stripes[0], bevel=0.02))
        out.append(K.cylinder(self.nm('arail'), 0.022, x1 - x0, ((x0 + x1) / 2, y - proj - 0.01, z_top - drop + 0.01), frame, segs=6,
                              rot=(0, math.pi / 2, 0)))
        for x in (x0 + 0.05, x1 - 0.05):
            out.append(K.tube(self.nm('aarm'), [V(x, y, z_top - drop - 0.35), V(x, y - proj, z_top - drop)], 0.016, frame, segs=5))
        return out

    def balustrade(self, x0, x1, z, y, h=0.75, mat='tint:sandstone:#ece2cc', step=0.23, depth=0.28, pedestals=()):
        """Stone balustrade: plinth, turned balusters, handrail; pedestals at given x."""
        out = [self.box((x1 - x0, depth, 0.14), ((x0 + x1) / 2, y + depth / 2, z + 0.07), mat, bevel=0.015),
               self.box((x1 - x0, depth + 0.06, 0.12), ((x0 + x1) / 2, y + depth / 2, z + h - 0.06), mat, bevel=0.02)]
        bh = h - 0.26
        prof = [(0.05, 0), (0.04, 0.06), (0.075, bh * 0.35), (0.035, bh * 0.82), (0.055, bh * 0.9), (0.05, bh)]
        n = int((x1 - x0) / step)
        for k in range(n):
            x = x0 + (k + 0.5) * (x1 - x0) / n
            if any(abs(x - p) < 0.2 for p in pedestals):
                continue
            out.append(K.lathe(self.nm('bal'), prof, (x, y + depth / 2, z + 0.14), mat, segs=6))
        for p in pedestals:
            out.append(self.box((0.32, depth + 0.04, h), (p, y + depth / 2, z + h / 2), mat, bevel=0.02))
            out.append(self.box((0.38, depth + 0.1, 0.08), (p, y + depth / 2, z + h + 0.04), mat, bevel=0.02))
        return out

    def balcony(self, x0, x1, z, depth=0.55, y=None, slab='tint:sandstone:#ece2cc', rail='iron', h=0.9):
        """Cast-iron balcony on scroll brackets: stone slab, balusters, scrolls, handrail."""
        y = self.fy if y is None else y
        out = [self.box((x1 - x0, depth, 0.1), ((x0 + x1) / 2, y - depth / 2, z - 0.05), slab, bevel=0.02)]
        for x in (x0 + 0.2, x1 - 0.2):
            out.append(K.corbel(self.nm('bbr'), V(x, y, z - 0.1), depth - 0.08, 0.4, slab, thick=0.12))
        fy = y - depth + 0.05
        out.append(self.box((x1 - x0 - 0.04, 0.04, 0.04), ((x0 + x1) / 2, fy, z + h), rail, bevel=0.01))
        out.append(self.box((x1 - x0 - 0.04, 0.025, 0.025), ((x0 + x1) / 2, fy, z + 0.12), rail))
        for sx, xx in ((-1, x0 + 0.02), (1, x1 - 0.02)):
            out.append(self.box((0.04, depth - 0.05, 0.04), (xx, y - depth / 2 + 0.02, z + h), rail, bevel=0.01))
        n = int((x1 - x0) / 0.12)
        for k in range(n + 1):
            x = x0 + 0.02 + (x1 - x0 - 0.04) * k / n
            out.append(self.box((0.016, 0.016, h - 0.02), (x, fy, z + h / 2), rail))
        # scrolls between every fourth bar
        for k in range(0, n, 4):
            x = x0 + 0.02 + (x1 - x0 - 0.04) * (k + 2) / n
            out.append(K.tube(self.nm('bscr'), [V(x + 0.12 * math.cos(a) * (1 - a / 9), fy, z + h * 0.55 + 0.12 * math.sin(a) * (1 - a / 9))
                                                 for a in [i * 0.6 for i in range(12)]], 0.01, rail, segs=4))
        return out

    # ----------------------------------------------------------------- finish
    def finish(self, lean_dx=0.08, lean_dy=-0.18, bulge=0.04, party='brick', back='brick'):
        """Close the box (party walls per storey, back wall up to the eaves) and apply the crooked lean."""
        hx, D = self.hx, self.D
        for (z0, z1, fy) in self.levels:
            for sx in (-1, 1):
                K.box(self.nm('party'), (0.3, D - (fy + 0.3), z1 - z0), (sx * (hx - 0.15), (fy + 0.3 + D) / 2, (z0 + z1) / 2), party)
        zt = self.levels[-1][1]
        K.box(self.nm('back'), (self.W - 0.6, 0.3, zt), (0, D - 0.15, zt / 2), back)
        # ceiling/floor slabs keep the hollow interior out of view
        K.box(self.nm('slab'), (self.W - 0.6, D - 0.6, 0.1), (0, D / 2, self.ground_h - 0.05), 'oak')
        z0, z1 = self.ground_h, self.top_z + 1.0
        W = hx

        def f(p):
            if p.z <= z0:
                q = Vector(p)
            else:
                t = min(1.0, (p.z - z0) / max(1e-6, z1 - z0))
                s = t * t * (3 - 2 * t) * 0.4 + t * 0.6
                q = Vector((p.x * (1 - abs(lean_dx) * s / W) + lean_dx * s, p.y + lean_dy * s, p.z))
                if bulge:
                    q.y -= bulge * math.sin(math.pi * t) * max(0.0, 1 - (p.x / W) ** 2) * (1 if p.y < 1.0 else 0)
            q.x = max(-hx, min(hx, q.x))
            return q
        K.deform([o for o in K.bpy.context.scene.objects], f)
        self.lean = f
