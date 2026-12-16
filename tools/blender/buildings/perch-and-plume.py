"""Perch & Plume — an owl emporium with an owl-loft cross gable (original design).

Ochre shopfront with a broad canted bay and a door with a fanlight. Above, a jettied storey
of ochre limewash in square timber panels, then a charcoal-timbered storey with St Andrew's
crosses. The eaves roof is broken by a big jettied cross gable fitted out as an owl loft:
round flight holes with perch pegs and landing ledges in a weatherboarded face, a carved owl
on the apex; a lead-roofed dormer and two tall chimneys on the right.
"""
import math

from mathutils import Vector

import dakit as K
from fillerkit_r import House, V

W = 6.49
OCH = 'paint-ochre'
CH = 'paint-charcoal'
TIMBER = 'tint:oak:#2e2620'
LIME = 'tint:plaster:#e6cf98'
FRAME = 'tint:oak:#ece4cc'


def owl(name, x, y, z, s, mat):
    K.lathe(f'{name}-body', [(0.0, 0), (0.16 * s, 0.02 * s), (0.2 * s, 0.18 * s), (0.17 * s, 0.38 * s), (0.15 * s, 0.46 * s),
                              (0.17 * s, 0.56 * s), (0.12 * s, 0.68 * s), (0.0, 0.7 * s)], (x, y, z), mat, segs=10)
    for sx in (-1, 1):
        K.cylinder(f'{name}-ear{sx}', 0.04 * s, 0.12 * s, (x + sx * 0.09 * s, y, z + 0.72 * s), mat, segs=4, r2=0.0)
        K.cylinder(f'{name}-eye{sx}', 0.045 * s, 0.02, (x + sx * 0.065 * s, y - 0.15 * s, z + 0.58 * s), 'brass', segs=8, rot=(math.pi / 2, 0, 0))


def build():
    h = House('perch-and-plume', W, interior='interior:#ffb868')
    G = 3.85
    h.shopfront(h=G, floor=0.16, paint=OCH, trim=OCH, pilaster='panel', fascia_h=0.5, fascia_mat=CH, pil_w=0.26,
                items=[dict(kind='door', x=-1.85, w=1.0, transom=0.42, fanlight=True, glazed=True, case=CH),
                       dict(kind='bay', x=1.05, w=3.3, proj=0.55, facets=3, cols=3, rows=3, theme='owls', frame=FRAME, stall=CH)],
                glow='#ffb868', door_leaf='paint-charcoal')
    h.storey(2.9, wall='timber', mat=LIME, jetty=0.36, timber=TIMBER, pattern='square', post_step=0.7,
             windows=[dict(x=-1.75, w=1.45, h=1.2, z=0.9, kind='casement', cols=4, rows=2, frame=TIMBER, box=('#e8e0a0',)),
                      dict(x=1.65, w=1.45, h=1.2, z=0.9, kind='casement', cols=4, rows=2, frame=TIMBER, box=('#e8e0a0',))])
    h.storey(2.6, wall='timber', mat=LIME, jetty=0.28, timber=CH, pattern='cross', post_step=0.6,
             windows=[dict(x=-1.75, w=1.2, h=1.1, z=0.85, kind='casement', cols=3, rows=2, frame=CH),
                      dict(x=1.65, w=1.2, h=1.1, z=0.85, kind='casement', cols=3, rows=2, frame=CH)])
    zr = h.z
    fy = h.fy
    h.eaves_roof(pitch=48, mat='slate-tile', end_mat='brick', fascia=CH, overhang=0.3, course=0.24, gutter=None)
    # ---- owl-loft cross gable over the left part (jettied 0.3, ridge front-to-back)
    xa, xb = -W / 2, 0.55
    xm = (xa + xb) / 2
    span = xb - xa
    rise = span / 2 * math.tan(math.radians(54))
    gy = fy - 0.3
    K.jetty('pp-gj', xa + 0.02, xb, zr, 0.3, TIMBER)
    for o in [o for o in K.bpy.context.scene.objects if o.name.startswith('pp-gj')]:
        o.location.y += fy
    gb = h.prism([(xa, zr - 0.02), (xb, zr - 0.02), (xb, zr + 0.35), (xm, zr + 0.35 + rise), (xa, zr + 0.35)], gy, 4.0, 'brick')
    # weatherboard face
    for k in range(int((rise + 0.3) / 0.2)):
        zz = zr + 0.12 + k * 0.2
        half = span / 2 if zz < zr + 0.35 else span / 2 * (1 - (zz - zr - 0.35) / rise)
        if half < 0.12:
            break
        b = K.box(f'pp-wb{k}', (2 * half - 0.04, 0.024, 0.22), (xm, gy - 0.02, zz + 0.1), CH)
        b.rotation_euler = (-0.1, 0, 0)
    pts = [Vector((xa - 0.05, zr + 0.35 - 0.05 * math.tan(math.radians(54)))), Vector((xm, zr + 0.35 + rise + 0.03)),
           Vector((xb + 0.25, zr + 0.35 - 0.25 * math.tan(math.radians(54))))]
    h._slab(pts, gy - 0.35, 4.2, 'slate-tile', 'y', course=0.24)
    K.sweep('pp-gbarge', [(0.0, 0.0), (0.22, 0.0), (0.22, 0.045), (0.0, 0.045)], [V(p.x, gy - 0.3, p.y + 0.02) for p in pts], TIMBER,
            twist_up=V(0, -1, 0))
    for i in range(2):
        a, b = pts[i], pts[i + 1]
        for k in range(1, 7):
            p = a.lerp(b, k / 7)
            K.cylinder(f'pp-fret{i}{k}', 0.03, 0.16, (p.x, gy - 0.28, p.y - 0.3), TIMBER, segs=6, r2=0.006)
    # flight holes with perch pegs and landing ledges
    holes = [(xm - 0.9, zr + 0.75), (xm, zr + 0.75), (xm + 0.9, zr + 0.75), (xm - 0.45, zr + 1.45), (xm + 0.45, zr + 1.45), (xm, zr + 2.1)]
    for k, (x, z) in enumerate(holes):
        K.lathe(f'pp-hr{k}', [(0.17, 0), (0.23, 0), (0.23, 0.05), (0.17, 0.05)], (x, gy - 0.1, z), FRAME, segs=14).rotation_euler = (math.pi / 2, 0, 0)
        K.cylinder(f'pp-hole{k}', 0.175, 0.02, (x, gy - 0.07, z), 'tint:oak:#141210', segs=14, rot=(math.pi / 2, 0, 0))
        K.box(f'pp-ledge{k}', (0.62, 0.22, 0.05), (x, gy - 0.12, z - 0.27), FRAME, bevel=0.01)
        K.cylinder(f'pp-peg{k}', 0.018, 0.26, (x, gy - 0.16, z - 0.2), TIMBER, segs=5, rot=(math.pi / 2, 0, 0))
    owl('pp-owl1', xm - 0.9, gy - 0.12, zr + 0.5, 0.42, 'tint:plaster:#c8b898')
    owl('pp-owl2', xm + 0.45, gy - 0.12, zr + 1.2, 0.38, 'tint:plaster:#f2eee4')
    # carved owl on the apex
    owl('pp-finial', xm, gy - 0.25, zr + 0.35 + rise - 0.05, 0.9, 'tint:oak:#6a5034')
    # dormer on the right slope
    h.dormer(2.05, 1.25, 1.3, z_base=zr + 0.55, wall_mat=LIME, frame=TIMBER, kind='flat', cols=3, rows=2)
    h.chimney(2.6, 3.9, h=2.2, w=0.7, d=0.55, pots=2, mat='tint:brick:#8a5a48')
    h.chimney(-1.0, 5.8, h=1.8, w=0.65, d=0.5, pots=3, mat='tint:brick:#8a5a48')
    h.hang(W / 2 - 0.3, G + 1.25, 'Owls', arm=1.0, width=0.58, height=0.5, ground='#2a2622', style='gold', y=-0.36)
    h.lantern(-W / 2 + 0.2, G - 1.2, y=0.0, arm=0.34)
    h.finish(lean_dx=0.1, lean_dy=-0.16, bulge=0.05)
