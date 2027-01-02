"""Makes the cockpits for the first-person view of Highway Rush (models/cars/*-cab.car, *-cab-lo.car).

    blender --background --factory-startup --python models/source/build_cabs.py -- [car ...]

Keeps only what the driver's eye can reach, turned towards the eye, with the steering wheel (and its paddles) cut out so that the game can turn it.
Porsche, Bugatti and coupe bring their own interior. The sedan has only a rough one and the Lamborghini none, so those two are modelled here.
Same file format and axes as build_cars.py: x right, y up, -z ahead, meters. Points are written here as (x, y, ahead)."""
import bpy, bmesh, sys, os, re, math, json
import numpy as np
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_cars as B
from build_cars import mat, dark, metal, pane, carbon, grille, PAINT, GLASS, CARBON, GRILLE

LEATHER, SUEDE, WOOD, MIRROR, CARPET, GLOW = 10, 11, 15, 13, 14, 6 # kinds only the cockpit material knows
def leather(t=None, r=.52, part='inside'): return mat(t, r, 0, 0, LEATHER, part)
def suede(t=None, r=.95, part='inside'): return mat(t, r, 0, 0, SUEDE, part)
def on(part, m): return dict(m, part=part)
def soft(v=.02, r=.6): return mat((v, v, v * 1.03), r, 0, 0, 0, 'inside')
def shiny(v=.5, r=.22): return mat((v, v, v * 1.02), r, 1, 0, 0, 'inside')
def light(c, g): return mat(c, .4, 0, g / 8, GLOW, 'inside')
thread = lambda c: mat(c, .7, 0, 0, 0, 'inside')
mirror, carpet = mat((.8, .82, .85), .03, 1, 0, MIRROR, 'inside'), mat((.016, .016, .018), 1, 0, 0, CARPET, 'inside')

# eye: where the driver's eye is. rules go before the ones of the outside. cut: (material, box) that is thrown away
CABS = {
    'porsche': dict(eye=(-.345, 1.085, -.27), wheel=r'steer_3', rim=r'steer_3_(TwiXeR_992_)?carpet', rules=[
        (r'gauges_1\.003|gauges_9000\.001_0|gauges_screen|needle_tacho|gps_screen|(brake|clutch|gas)pedal|shifter_\w*_?M_|shifter_M|dash_noclock', None), (r'(dash|clock|gauge).*\|.*glass', None),
        (r'steer_3.*\|.*carpet', on('wheel', suede((.022, .022, .024)))), (r'steer_3.*\|.*stitch', on('wheel', thread((.55, .02, .02)))), (r'steer_3.*\|.*Interior_D', on('wheel', mat((.3, .3, .31), .3, 1))), (r'steer_3.*\|.*symbols', on('wheel', mat((.5, .5, .5), .5, 0))), (r'steer_3', on('wheel', dark(.018, .42))),
        (r'mirror\.001', mirror), (r'stitch|rubbertrim_FF|ID08_fabric_002_B6', thread((.42, .012, .014))), (r'carpet|floor', carpet), (r'upper_leather|headliner|pillar|fabric', suede((.02, .02, .022))), (r'(seat|doorpanel|dash).*leather|leather', leather((.019, .019, .021))), (r'(dash|door|shift|clock|console).*chrome', shiny(.35, .3)), (r'dash_clock_dash_clock', mat((.6, .6, .6), .5, 0, 0, 0, 'inside')), (r'rubbertrim', soft(.014, .7)), (r'(dash|doorpanel|shift|console|seat).*plastic', soft(.02, .5))]),
    'chiron': dict(eye=(-.392, .985, .12), wheel=r'Steering-wheel', rim=r'Steering-wheel.*\|Interior_1$', rules=[
        (r'\|Speedo', None), (r'Steering.*\|Silver', on('wheel', metal(.55, .2))), (r'Steering.*\|Interior_1', on('wheel', leather((.018, .07, .26)))), (r'Steering.*\|', on('wheel', dark(.02, .4))),
        (r'\|Interior_1$', leather((.018, .07, .26))), (r'\|Interior_2', leather((.01, .028, .1))), (r'\|Interior_1_Darker|\|Interior_3', leather((.014, .016, .022))), (r'\|seats', mat(None, .6, 0, 0, LEATHER, 'inside', True)), (r'\|Interior-light', light((.55, .75, 1), 2.2)), (r'Interior.*\|Silver|Door.*\|Silver', shiny(.6, .2)), (r'Interior.*\|Plastic|Door.*\|Plastic', suede((.014, .015, .02))), (r'Interior.*\|Mirror', mirror), (r'\|Buttons', shiny(.5, .3))]),
    'coupe': dict(eye=(-.43, 1.07, -.50), wheel=r'steering-wheel', rim=r'steering-wheel-rim', rules=[
        (r'\|(media|wipers)', None), (r'steering-wheel-rim', on('wheel', leather((.02, .02, .022)))), (r'steering-wheel-center', on('wheel', dark(.02, .5))), (r'steering-wheel-base', soft(.018, .55)), (r'steering-wheel', on('wheel', metal(.16, .38))),
        (r'seat.*\|interior', leather((.02, .02, .022))), (r'roof.*\|interior', suede((.03, .03, .033))), (r'floor.*\|interior', carpet), (r'door-panel.*\|interior', leather((.019, .019, .021))), (r'\|interior', soft(.02, .55)), (r'\|mirror', mirror)], seam=(.5, .02, .025)),
    'sedan': dict(eye=(-.33, 1.215, -.1), wheel=r'(?!x)x', rules=[(r'SteeringWheel', None)], cut=(r'Plastic', (-.77, .77), (.2, 1.078), (-1.7, 1.12))),
    'lambo': dict(eye=(-.37, .905, -.03), wheel=r'(?!x)x', rules=[(r'\|intPlasticDkPlain', leather((.016, .016, .018))), (r'\|intAlcantara', suede((.02, .02, .022))), (r'\|int', soft(.02, .5)), (r'\|Undercarriage', suede((.016, .016, .018)))]),
}

# ---------- modelling ----------
class Kit:
    def __init__(s): s.out = []
    def mesh(s, v, f, m, bevel=0, seg=2, sub=0, angle=34, at=None):
        me = bpy.data.meshes.new('k'); me.from_pydata([(x, y, -z) for x, y, z in v], [], f); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        if at: bm.transform(at)
        if bevel: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True)
        bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('k', me); bpy.context.scene.collection.objects.link(o)
        if sub: d = o.modifiers.new('s', 'SUBSURF'); d.levels = d.render_levels = sub
        e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); r = e.to_mesh(); r.set_sharp_from_angle(angle=math.radians(angle)); r.calc_loop_triangles(); t = len(r.loop_triangles); L = np.empty(t * 3, 'i4'); r.loop_triangles.foreach_get('loops', L); V = np.empty(t * 3, 'i4'); r.loop_triangles.foreach_get('vertices', V); co = np.empty(len(r.vertices) * 3, 'f4'); r.vertices.foreach_get('co', co); no = np.empty(len(r.loops) * 3, 'f4'); r.corner_normals.foreach_get('vector', no)
        P, N = co.reshape(-1, 3)[V], no.reshape(-1, 3)[L]; bpy.data.objects.remove(o); bpy.data.meshes.remove(me); s.out.append((P, N, np.tile(np.array([*(m['tint'] or (.5, .5, .5)), m['rough'], m['metal'] or 0, m['glow'], 0], 'f4'), (len(P), 1)), np.full(t, m['kind'] if isinstance(m['kind'], int) else 0), m['part'])); return s
    def box(s, c, size, m, rot=(0, 0, 0), bevel=.006, seg=2, sub=0): # rot in degrees: around x (front edge up), y, z
        w, h, d = (a / 2 for a in size); M = Matrix.Translation((c[0], c[1], -c[2])) @ Matrix.Rotation(math.radians(rot[1]), 4, 'Y') @ Matrix.Rotation(math.radians(rot[0]), 4, 'X') @ Matrix.Rotation(math.radians(rot[2]), 4, 'Z')
        v = [(x, y, z) for x in (-w, w) for y in (-h, h) for z in (-d, d)]; f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]; return s.mesh(v, f, m, min(bevel, w * .9, h * .9, d * .9), seg, sub, at=M)
    def grid(s, rows, m, closed=False, angle=34, sub=0):
        n = len(rows[0]); v = [p for r in rows for p in r]; f = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(rows) - 1) for j in range(n if closed else n - 1)]; return s.mesh(v, f, m, angle=angle, sub=sub)
    def tube(s, pts, r, m, seg=10, flat=1., cap=True):
        pts = [Vector(p) for p in pts]; n = len(pts); R = r if callable(r) else lambda t: r; rows, side = [], Vector((0, 1, 0))
        for i, p in enumerate(pts):
            t = (pts[min(n - 1, i + 1)] - pts[max(0, i - 1)]).normalized(); side = side - t * side.dot(t); side = side.normalized() if side.length > 1e-4 else t.orthogonal().normalized(); o = t.cross(side); k = R(i / max(1, n - 1)); rows.append([tuple(p + side * (math.cos(a) * k * flat) + o * (math.sin(a) * k)) for a in [j / seg * 2 * math.pi for j in range(seg)]])
        s.grid(rows, m, True, 50)
        if cap:
            for r0 in (rows[0], rows[-1]): s.mesh(r0, [tuple(range(seg))], m)
        return s
    def cyl(s, a, b, r, m, seg=24, r1=None, bevel=.002): # from a to b
        a, b = Vector(a), Vector(b); t = (b - a).normalized(); u = t.orthogonal().normalized(); w = t.cross(u); r1 = r if r1 is None else r1; e = min(bevel, r * .4, r1 * .4, (b - a).length * .4); rows = [[tuple(p + u * (math.cos(x) * k) + w * (math.sin(x) * k)) for x in [j / seg * 2 * math.pi for j in range(seg)]] for p, k in ((a, r - e), (a + t * e, r), (b - t * e, r1), (b, r1 - e))]; s.grid(rows, m, True, 30)
        for q in (rows[0], rows[-1]): s.mesh(q, [tuple(range(seg))], m)
        return s
    def sweep(s, bands, xs, warp=lambda x, a, y: (a, y), fine=4, angle=34):
        """A dash: bands of (material, [(ahead, y), ...]) drawn along x. Each band is a smooth line; where two bands meet there is an edge."""
        for m, pts in bands:
            p = np.array(pts, 'f4'); line = smooth(p, fine) if len(p) > 2 else p; s.grid([[(x, *reversed(warp(x, float(a), float(y)))) for a, y in line] for x in xs], m, angle=angle)
        return s
    def vent(s, c, w, h, m, frame, n=4, hexed=False, rot=(0, 0, 0)):
        s.box(c, (w, h, .03), soft(.004, .9), rot, .004)
        for i in range(n): s.box((c[0], c[1] + (i - (n - 1) / 2) * h / n, c[2] - .012), (w * .94, .0035, .022), m, (-18 + rot[0], rot[1], rot[2]), .001, 1)
        k = [(-w / 2 - h * .22, 0), (-w / 2, h / 2), (w / 2, h / 2), (w / 2 + h * .22, 0), (w / 2, -h / 2), (-w / 2, -h / 2)] if hexed else [(-w / 2, h / 2), (w / 2, h / 2), (w / 2, -h / 2), (-w / 2, -h / 2)]; k.append(k[0]); k.append(k[1])
        return s.tube([(c[0] + x, c[1] + y, c[2] - .016) for x, y in k], .0045, frame, 6, cap=False)
def smooth(p, k): # a line through the points (Catmull-Rom)
    q = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]]); out = []
    for i in range(1, len(q) - 2):
        for t in np.linspace(0, 1, k, endpoint=False): a, b, c, d = q[i - 1:i + 3]; out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - 3 * c + d - a) * t ** 3))
    return np.array([*out, p[-1]])
lin = lambda a, b, n: [a + (b - a) * i / n for i in range(n + 1)]

def seat(k, x, z, hip, main, side, seam, bucket=.0, head=True): # z: where the back meets the cushion
    k.box((x, hip + .02, z + .25), (.36, .13, .5), main, (6, 0, 0), .05, 4); k.box((x, hip + .33, z - .05), (.34, .58, .11), main, (-20, 0, 0), .05, 4)
    for e in (-1, 1): k.box((x + e * .215, hip + .04, z + .24), (.1, .15, .48), side, (6, 0, e * 10), .045, 4); k.box((x + e * .21, hip + .32, z - .02), (.1, .54, .15 + bucket), side, (-20, e * 12, 0), .045, 4); k.tube([(x + e * .165, hip + .092 + t * .03, z + .02 + t * .46) for t in lin(0, 1, 5)], .0035, seam, 5)
    for t in lin(-1, 1, 3): k.tube([(x + t * .12, hip + .09 + i * .5, z + .0 - i * .185) for i in lin(.06, 1, 5)], .003, seam, 5)
    if head: k.box((x, hip + .73, z - .2), (.25, .17, .1), main, (-14, 0, 0), .045, 4); [k.cyl((x + e * .07, hip + .6, z - .17), (x + e * .07, hip + .7, z - .19), .007, shiny()) for e in (-1, 1)]

def tub(k, w, y, z0, z1, top): # floor, toe board and sides: nothing may be seen through gaps below the dash
    k.grid([[(x, y + (.0 if z < z1 - .25 else (z - z1 + .25) * .9), z) for z in lin(z0, z1, 14)] + [(x, y + .22 + (top - y - .22) * t, z1 + .02) for t in lin(0, 1, 4)] for x in lin(-w, w, 12)], carpet, angle=60); [k.grid([[(e * w, y + (top - y) * t, z) for t in lin(0, 1, 5)] for z in lin(z0, z1, 12)], carpet) for e in (-1, 1)]

def rim(k, R, r, m, flat=0, arcs=None, seg=72, fat=.0): # steering wheel in its own plane, looking at it: x right, y up. flat: how much is cut from the bottom
    def at(a): x, y = math.sin(a) * R, math.cos(a) * R; return (x, max(y, -R * (1 - flat)) if flat else y, 0)
    for lo, hi, mm in arcs or [(0, 360, m)]: k.tube([at(math.radians(a)) for a in lin(lo, hi, max(4, int(seg * (hi - lo) / 360)))], lambda t, lo=lo, hi=hi: r + fat * max(0, 1 - ((abs(((lo + (hi - lo) * t) + 180) % 360 - 180) - 78) / 26) ** 2), mm, 14, cap=False)

def sedan(k):
    """Calm and horizontal: light leather, open-pored wood, two round dials"""
    tan, black, wood, chrome, seam = leather((.33, .235, .15), .55), leather((.02, .019, .019), .58), mat((.16, .066, .026), .32, 0, 0, WOOD, 'inside'), shiny(.62, .18), thread((.55, .44, .32)); xs = lin(-.735, .735, 40); X = -.33
    bend = lambda x, a, y: (a - .07 * (abs(x) / .735) ** 5, y - .012 * (abs(x) / .735) ** 4); hood = lambda x: max(0, 1 - (abs(x - X) / .2) ** 4)
    def warp(x, a, y): a2, y2 = bend(x, a, y); h = hood(x) * max(0, 1 - abs(a - .56) / .17); return a2 - h * .05, y2 + h * .034
    k.sweep([(black, [(1.12, 1.058), (.9, 1.062), (.7, 1.058), (.58, 1.047), (.535, 1.03), (.53, 1.012)])], xs, warp); k.sweep([(soft(.012, .5), [(.53, 1.012), (.56, 1.004)])], xs, warp); k.sweep([(chrome, [(.545, 1.004), (.539, 1.0), (.545, .996)])], xs, bend); k.sweep([(wood, [(.546, .996), (.54, .965), (.55, .925)])], xs, bend); k.sweep([(chrome, [(.545, .925), (.538, .921), (.545, .917)])], xs, bend); k.sweep([(tan, [(.56, .917), (.515, .9), (.505, .86), (.54, .8), (.64, .735), (.8, .7), (1.05, .69)])], xs, bend)
    k.tube([(x, 1.0562 + .035 * hood(x), .575 - .05 * hood(x) - .07 * (abs(x) / .735) ** 5) for x in xs], .0022, seam, 5)
    k.box((X, .982, .505), (.37, .135, .07), soft(.006, .6), (-14, 0, 0), .014, 3); [k.tube([(X + e * .095 + math.sin(a) * .058, .986 + math.cos(a) * .058, .472 - math.cos(a) * -.0145) for a in lin(0, 2 * math.pi, 40)], .0032, chrome, 7, cap=False) for e in (-1, 1)]
    k.box((.02, 1.0, .495), (.3, .165, .016), soft(.006, .25), (-10, 6, 0), .007); k.box((.02, .905, .55), (.1, .06, .04), soft(.02), bevel=.01)
    for x, w in ((-.66, .1), (.02, .24), (.66, .1)): k.vent((x, .955 if abs(x) > .5 else .862, .5 - .07 * (abs(x) / .735) ** 5 + (.005 if abs(x) < .5 else 0)), w, .046, chrome, chrome, 4)
    [k.cyl((.02 + e * .1, .80, .535), (.02 + e * .1, .806, .49), .022, chrome, 28) for e in (-1, 1)]; [k.box((.02 + (i - 2) * .028, .803, .517), (.022, .016, .016), soft(.02, .35), (-25, 0, 0), .003) for i in range(5)]
    # console with selector, cups, armrest
    k.box((.02, .6, .12), (.25, .17, .82), black, (4, 0, 0), .03, 3); k.box((.02, .692, .24), (.19, .012, .44), wood, (4, 0, 0), .005); k.box((.02, .74, -.26), (.2, .09, .34), tan, (0, 0, 0), .035, 4); k.tube([(-.08, .702, .44), (-.08, .69, .04)], .003, chrome, 6); k.tube([(.12, .702, .44), (.12, .69, .04)], .003, chrome, 6); [k.cyl((.02 + e * .045, .688, .1), (.02 + e * .045, .697, .1), .036, chrome, 28) for e in (-1, 1)]; [k.cyl((.02 + e * .045, .69, .1), (.02 + e * .045, .699, .1), .031, soft(.004), 28) for e in (-1, 1)]
    k.cyl((.02, .7, .33), (.02, .712, .33), .034, chrome, 28); k.tube([(.02, .7, .33), (.02, .75, .325), (.02, .775, .315)], lambda t: .01 + .008 * t, chrome, 12); k.box((.02, .79, .31), (.045, .035, .07), black, (8, 0, 0), .014, 4)
    for e in (-1, 1): # doors
        d = lambda y, t: e * (.735 + .03 * max(0, (y - .9)) - .02 * math.sin(max(0, min(1, (y - .45) / .5)) * math.pi)); zs = lin(-1.15, .74, 16)
        k.grid([[(e * (.79 - .025 * i), 1.045 - .004 * i * i, z) for i in range(4)] for z in zs], black); k.grid([[(d(y, 0), y, z) for y in (1.01, .98, .95)] for z in zs], wood); k.tube([(d(.95, 0) - e * .002, .948, z) for z in zs], .004, chrome, 6); k.tube([(d(1.01, 0) - e * .002, 1.012, z) for z in zs], .003, chrome, 6); k.grid([[(d(y, 0), y, z) for y in lin(.95, .42, 8)] for z in zs + lin(.79, 1.1, 5)], tan); k.box((e * .69, .8, .02), (.09, .05, .62), tan, (3, 0, 0), .022, 4); k.tube([(e * .69, .9, .26), (e * .665, .905, .2), (e * .665, .905, .12), (e * .69, .9, .08)], .009, chrome, 10); k.cyl((e * .735, .56, .5), (e * .715, .56, .5), .07, soft(.03, .5), 32); [k.box((e * .682, .829, .2 - i * .045), (.03, .012, .03), soft(.02, .3), (0, 0, 0), .004) for i in range(4)]
    seat(k, .36, -.36, .62, tan, black, seam); seat(k, -.36, -.52, .6, tan, black, seam)
    k.box((0, .66, -1.1), (1.3, .2, .5), tan, (5, 0, 0), .07, 4); k.box((0, .96, -1.36), (1.3, .62, .16), tan, (-20, 0, 0), .07, 4); [k.box((x, 1.27, -1.47), (.24, .13, .09), tan, (-10, 0, 0), .04, 3) for x in (-.36, .36)]
    tub(k, .8, .3, -1.3, 1.1, .8); k.box((.0, .42, .7), (.3, .3, .6), carpet, bevel=.05)
    k.box((0, 1.385, .43), (.235, .07, .03), soft(.015, .3), (8, -14, 0), .012, 3); k.box((0, 1.385, .4145), (.215, .052, .001), mirror, (8, -14, 0), 0); k.tube([(0, 1.39, .44), (0, 1.43, .46), (0, 1.46, .43)], .008, soft(.02)); return dict(at=(X, .945, .40), tilt=24, R=.186, r=.0165)
def sedan_wheel(k):
    w = lambda m: on('wheel', m); tan, black, wood, chrome = (w(m) for m in (leather((.3, .21, .135), .5), leather((.02, .019, .019), .5), mat((.16, .066, .026), .25, 0, 0, WOOD), shiny(.62, .18)))
    rim(k, .186, .0155, black, arcs=[(-38, 38, wood), (38, 142, black), (142, 218, wood), (218, 322, black)], fat=.0015)
    for a in (38, 142, 218, 322): k.tube([(math.sin(math.radians(a + d)) * .186, math.cos(math.radians(a + d)) * .186, 0) for d in (-.8, .8)], .0172, chrome, 16)
    k.box((0, -.005, .012), (.15, .1, .05), black, bevel=.022, seg=5); k.cyl((0, .002, -.008), (0, .002, -.016), .02, chrome, 32)
    for e in (-1, 1): k.tube([(e * .06, .006, .01), (e * .12, .012, .006), (e * .178, .008, 0)], lambda t: .02 - .006 * t, black, 12, .5); k.box((e * .108, .01, -.006), (.05, .03, .008), chrome, bevel=.004, seg=3); [k.box((e * .108 + (i - .5) * .022, .01, -.0115), (.018, .02, .004), w(soft(.015, .35)), bevel=.0015) for i in range(2)]
    for e in (-1, 1): k.tube([(e * .02, -.045, .01), (e * .024, -.11, .006), (e * .03, -.18, 0)], .009, chrome, 10, .6)

def lambo(k):
    """Wedges and hexagons: suede, carbon, red threads, one wide screen"""
    top, skin, seam, alu, red = suede((.018, .018, .02)), leather((.02, .02, .022), .5), thread((.6, .02, .015)), shiny(.3, .35), mat((.5, .01, .01), .4, 0, 0, 0, 'inside'); carb = on('inside', carbon); X = -.37; xs = sorted([*lin(-.78, .78, 26), X - .19, X + .19, X - .15, X + .15, -.13, .13])
    lift = lambda x: max(0, min(1, (.19 - abs(x - X)) / .04)); warp = lambda x, a, y: (a - .06 * (abs(x) / .78) ** 3 - .05 * lift(x) * max(0, 1 - abs(a - .68) / .2), y + .034 * lift(x) * max(0, 1 - abs(a - .68) / .24))
    k.sweep([(top, [(1.5, .742), (1.1, .765), (.82, .77)]), (top, [(.82, .77), (.66, .752)]), (seamless := carb, [(.66, .752), (.648, .73)]), (soft(.006, .5), [(.648, .73), (.70, .715)]), (skin, [(.70, .715), (.655, .655)]), (carb, [(.655, .655), (.64, .625)]), (top, [(.64, .625), (.74, .52), (1.1, .46)])], xs, warp, 2, 22); k.tube([(x, warp(x, .668, .7555)[1], warp(x, .668, .7555)[0]) for x in xs], .0024, seam, 5)
    k.box((X, .715, .66), (.345, .135, .03), soft(.005, .35), (-20, 0, 0), .006, 1)
    for x in (-.69, -.115, .115, .6): k.vent((x, .688, .655 - .06 * (abs(x) / .78) ** 3), .085, .05, alu, alu, 3, True)
    # the spine in the middle
    side = lambda e: [(e * .15, .69, .69), (e * .145, .60, .565), (e * .13, .505, .40), (e * .125, .47, .16), (e * .125, .5, -.12), (e * .13, .5, -.42)]; a, b = side(-1), side(1); k.grid([[p, tuple((Vector(p) + Vector(q)) / 2 + Vector((0, .006, 0))), q] for p, q in zip(a, b)], top, angle=20)
    for s in (a, b): k.grid([[p, (p[0] * 1.28, p[1] - .09, p[2] + .02), (p[0] * 1.4, .1, p[2] + .03)] for p in s], carb, angle=20); k.tube([(p[0], p[1] + .002, p[2]) for p in s], .0045, alu, 6); k.tube([(p[0] * .9, p[1] + .006, p[2]) for p in s], .0022, seam, 5)
    k.box((0, .628, .605), (.225, .135, .012), soft(.006, .2), (-47, 0, 0), .006, 1)
    for i in range(6): k.box(((i - 2.5) * .034, .556, .487), (.024, .014, .02), alu, (-55, 0, 0), .003); k.tube([((i - 2.5) * .034, .565, .48), ((i - 2.5) * .034, .58, .462)], .0035, alu, 8)
    k.cyl((0, .487, .34), (0, .503, .334), .034, alu, 6); k.cyl((0, .49, .338), (0, .512, .33), .024, mat((.6, .012, .01), .3, 0, .9 / 8, GLOW, 'inside'), 28); k.box((0, .517, .325), (.05, .006, .05), red, (18, 0, 0), .002)
    for i, e in ((0, -1), (1, 0), (2, 1)): k.box((e * .046, .486, .22), (.036, .012, .05), soft(.02, .3), (6, 0, 0), .004)
    k.tube([(0, .48, .1), (0, .535, .085), (0, .545, .04), (0, .49, .02)], .012, alu, 10); k.box((0, .535, -.28), (.19, .05, .26), skin, (2, 0, 0), .02, 3)
    for e in (-1, 1): # doors
        zs = lin(-.55, .82, 10); k.grid([[(e * (.86 - .02 * i), .775 - .012 * i, z) for i in range(3)] for z in zs], top); k.grid([[(e * .82, .751, z), (e * (.775 + .03 * (z > .3)), .68, z), (e * .8, .58, z)] for z in zs], skin, angle=18); k.grid([[(e * .8, .58, z), (e * .76, .47, z), (e * .8, .3, z), (e * .8, .1, z)] for z in zs], carb, angle=18); k.tube([(e * (.778 + .03 * (z > .3)), .683, z) for z in zs], .0026, seam, 5); k.tube([(e * .775, .64, .34), (e * .735, .635, .28), (e * .73, .62, .1), (e * .77, .61, .03)], .0105, red, 8, .5); k.cyl((e * .785, .44, .46), (e * .765, .44, .46), .062, alu, 6); k.cyl((e * .78, .44, .46), (e * .762, .44, .46), .05, soft(.01, .8), 28)
    tub(k, .82, .1, -.6, 1.25, .6); k.box((0, 1.0, .5), (.2, .055, .026), soft(.012, .3), (6, -16, 0), .01, 2); k.box((0, 1.0, .4865), (.184, .041, .001), mirror, (6, -16, 0), 0); k.tube([(0, 1.01, .51), (0, 1.045, .5)], .008, soft(.02)); return dict(at=(X, .662, .475), tilt=19, R=.18, r=.017)
def lambo_wheel(k):
    w = lambda m: on('wheel', m); rimm, skin, red, alu, carb = (w(m) for m in (suede((.02, .02, .022)), leather((.02, .02, .022), .5), thread((.6, .02, .015)), shiny(.25, .35), carbon)); rim(k, .18, .016, rimm, .17, [(0, 360, rimm)], 90, .0022); k.tube([(math.sin(math.radians(a)) * .18, math.cos(math.radians(a)) * .18, 0) for a in (-3, 0, 3)], .0172, red, 16); k.tube([(math.sin(math.radians(a)) * .1655, max(math.cos(math.radians(a)) * .1655, -.136), -.0045) for a in lin(0, 360, 90)], .0014, red, 5, cap=False)
    k.cyl((0, .0, .03), (0, .0, -.008), .052, skin, 6, .046, .008); k.cyl((0, 0, -.006), (0, 0, -.012), .017, w(mat((.55, .4, .1), .3, 1)), 6)
    for e in (-1, 1): k.mesh([(e * .035, .024, .004), (e * .168, .032, 0), (e * .168, -.004, 0), (e * .04, -.03, .004), (e * .035, .024, .018), (e * .168, .026, .01), (e * .168, .002, .01), (e * .04, -.03, .018)], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], carb, .004, 2); [k.box((e * (.082 + .026 * i), .012, -.001), (.018, .018, .01), alu, bevel=.003) for i in range(3)]; k.cyl((e * .066, -.026, .0), (e * .066, -.026, -.01), .01, red, 20)
    k.mesh([(-.03, -.03, .006), (.03, -.03, .006), (.022, -.142, 0), (-.022, -.142, 0), (-.03, -.03, .016), (.03, -.03, .016), (.022, -.142, .01), (-.022, -.142, .01)], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], carb, .004, 2); k.cyl((0, -.088, .006), (0, -.088, -.006), .016, red, 24)
MADE = {'sedan': (sedan, sedan_wheel), 'lambo': (lambo, lambo_wheel)}

def paddles(k, f=1): # behind the spokes, in the plane of the wheel; the game moves them with the fingers
    for e, part in ((-1, 'padL'), (1, 'padR')): k.mesh([(x * f, y * f, z) for x, y, z in [(e * .075, .012, .034), (e * .135, .03, .036), (e * .15, .085, .038), (e * .128, .088, .038), (e * .112, .05, .037), (e * .075, .034, .035)] + [(e * x, y, z + .005) for x, y, z in ((.075, .012, .034), (.135, .03, .036), (.15, .085, .038), (.128, .088, .038), (.112, .05, .037), (.075, .034, .035))]], [(0, 1, 2, 3, 4, 5), (11, 10, 9, 8, 7, 6), *[(i, i + 6, (i + 1) % 6 + 6, (i + 1) % 6) for i in range(6)]], on(part, metal(.3, .3)), .0016, 2)

SIDE = {'sedan': r'^Glass$', 'coupe': r'^mirror$', 'lambo': r'^Chrome$', 'porsche': r'headlight_1$', 'chiron': r'^Mirror$'} # the glass of the mirrors outside
TUBS = {'porsche': (.74, .24, -1, .98, .62), 'chiron': (.74, .22, -.5, 1.34, .6), 'coupe': (.84, .27, -1, .62, .6)} # half width, floor, back, front, height

# ---------- from the driver's eye ----------
def seen(P, solid, eye, few=False):
    b = B.tree(P[solid.repeat(3)]); T = P.reshape(-1, 3, 3); c = T.mean(1, keepdims=True); pts = np.concatenate([c, T * .86 + c * .14, T * .97 + c * .03, (T + np.roll(T, 1, 1)) * .48 + c * .04], 1); eyes = [Vector((eye[0] + x, eye[1] + y, -eye[2] + z)) for x, y, z in ((0, 0, 0), (-.07, 0, 0), (.09, 0, 0), (0, .05, 0), (0, -.07, -.04), (0, 0, -.1), (.05, .03, -.07), (-.05, -.04, .03), (0, .08, -.1), (0, .08, .1), (0, -.08, -.1), (0, -.08, .1))[:1 if few else 12]]; out = np.zeros(len(T), bool); cast = b.ray_cast
    for i, q in enumerate(pts.tolist()):
        for e in eyes:
            for p in q:
                d = Vector(p) - e; l = d.length
                if cast(e, d, l - .004)[0] is None: out[i] = True; break
            if out[i]: break
    return out

def build(name):
    c, cfg = CABS[name], B.CARS[name]; rules = [*c['rules'], *cfg['rules']]; wheelre = cfg['wheel']; P, N, C, K, W, looks, _ = B.load(dict(cfg, rules=rules)); part = np.array([l[0] for l in looks], object)[W]; road = np.array([l[2] for l in looks])[W] & (part != 'wheel'); name_of = np.array([l[4] for l in looks], object)[W]; mid = P.reshape(-1, 3, 3).mean(1); keep = np.ones(len(K), bool)
    if 'cut' in c: m, x, y, z = c['cut']; keep = ~((name_of == m) & (mid[:, 0] > x[0]) & (mid[:, 0] < x[1]) & (mid[:, 1] > y[0]) & (mid[:, 1] < y[1]) & (-mid[:, 2] > z[0]) & (-mid[:, 2] < z[1]))
    T = P.reshape(-1, 3, 3); side = np.array([bool(re.search(SIDE[name], n)) for n in name_of]) & (np.abs(mid[:, 0]) > .8) & (mid[:, 1] > .7) & (mid[:, 2] > -.8) & (mid[:, 2] < .1); fz = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); side &= fz[:, 2] > .6 * np.linalg.norm(fz, axis=1); part[side], K[side] = 'body', MIRROR; C[side.repeat(3)] = (.8, .82, .85, .03, 1, 0, 0)[:C.shape[1]]
    keep &= ~road; P, N, C, K, part = P[keep.repeat(3)], N[keep.repeat(3)], C[keep.repeat(3)], K[keep], part[keep]; eye = c['eye']; kit, wk = Kit(), Kit(); w = None
    if name in MADE: w = MADE[name][0](kit); MADE[name][1](wk); t = math.radians(w['tilt']); ax = np.array([0, math.sin(t), math.cos(t)]); at = np.array([w['at'][0], w['at'][1], -w['at'][2]]); R, r, off = w['R'], w['r'], 0
    else: # the plane, middle and size of the steering wheel, from its rim
        own = part == 'wheel'; q = P[own.repeat(3)]; far = np.ptp(q, axis=0); at = (q.max(0) + q.min(0)) / 2; d = np.linalg.norm(q[:, :2] - at[:2], axis=1); ring = q[d > d.max() * .86]; _, v = np.linalg.eigh(np.cov((ring - ring.mean(0)).T)); ax = v[:, 0] * np.sign(v[2, 0]); ax[0] = 0; ax /= np.linalg.norm(ax)
    Y = np.cross(ax, (1, 0, 0)); M = np.stack([np.array((1, 0, 0)), Y, ax])
    if w is None:
        u = (q - at) @ M.T; rad = np.hypot(u[:, 0], u[:, 1]); s3 = (np.abs(u[:, 1]) < .03) & (rad > rad.max() * .72); hi = rad[s3].max(); rimz = u[s3 & (rad > hi - .045), 2]; off = float((rimz.max() + rimz.min()) / 2); band = np.abs(u[:, 1]) < .012; r = float(min(.021, np.ptp(u[band & (rad > hi - .02), 2]) / 2)); R = float(hi - r); wk.out.append((u, N[own.repeat(3)] @ M.T, C[own.repeat(3)], K[own], 'wheel')); k2 = ~own; P, N, C, K, part = P[k2.repeat(3)], N[k2.repeat(3)], C[k2.repeat(3)], K[k2], part[k2]
    if name in ('porsche', 'lambo', 'chiron'): paddles(wk, R / .18)
    if name in TUBS: tub(kit, *TUBS[name])
    if name == 'coupe': kit.box((0, 1.165, .05), (.22, .06, .026), soft(.012, .3), (8, -16, 0), .01, 2); kit.box((0, 1.165, .0365), (.2, .045, .001), mirror, (8, -16, 0), 0); kit.tube([(0, 1.17, .06), (0, 1.215, .05)], .008, soft(.02))
    for p, n, col, kk, pt in kit.out: P, N, C, K, part = np.concatenate([P, p]), np.concatenate([N, n]), np.concatenate([C, col]), np.concatenate([K, kk]), np.concatenate([part, np.full(len(kk), pt, object)])
    glass = part == 'glass'; ok = seen(P, ~glass, eye); P, N, C, K, part, glass = P[ok.repeat(3)], N[ok.repeat(3)], C[ok.repeat(3)], K[ok], part[ok], glass[ok]; E = np.array([eye[0], eye[1], -eye[2]]); T = P.reshape(-1, 3, 3); fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); back = (fn * (E - T.mean(1))).sum(1) < 0
    order = np.arange(len(P)).reshape(-1, 3); order[back] = order[back][:, ::-1]; order = order.ravel(); P, N, C = P[order], N[order], C[order]; N[back.repeat(3)] *= -1; inner = seen(P, np.ones(len(K), bool), eye, True) & (np.abs(P.reshape(-1, 3, 3).mean(1)[:, 0]) < 1); lining = (back | inner) & (part == 'body') & ((K == PAINT) | (K == CARBON)); C[((part == 'body') & ~lining & ~inner).repeat(3), 5] = 1; C[lining.repeat(3), :6] = (.02, .02, .022, .95, 0, 0) if name != 'sedan' else (.3, .26, .21, .95, 0, 0); K[lining] = SUEDE
    solid = P[(~glass).repeat(3)]; near = np.abs(P.reshape(-1, 3, 3).mean(1)[:, 2] + eye[2]) < 1.9
    mid = P.reshape(-1, 3, 3).mean(1); glassy = K == MIRROR; spots = [[round(float(v), 3) for v in mid[glassy & g].mean(0) * (1, 1, -1)] if (glassy & g).any() else None for g in (np.abs(mid[:, 0]) < .35, mid[:, 0] < -.35, mid[:, 0] > .35)]
    def level(budget, wheel_at):
        out = {}; g = [(pt, kind, tuple(x)) for pt in ('body', 'inside', 'glass') for kind in np.unique(K[part == pt]) for x in [()]]; n = [int(((part == a) & (K == b)).sum()) for a, b, _ in g]; s = [x ** .7 * (1.5 if a == 'inside' else 1.3 if a == 'glass' else 1) for x, (a, *_) in zip(n, g)]; acc = {'cab': [], 'glass': []}
        for (a, kind, _), x, y in zip(g, n, s):
            if not x: continue
            m = ((part == a) & (K == kind)).repeat(3); q = B.simplify(P[m], N[m], C[m], int(budget * y / sum(s)) + 4, 36); acc['glass' if a == 'glass' else 'cab'].append((*q, np.full(len(q[0]) // 3, kind)))
        for key, l in acc.items():
            if l: out[key] = [np.concatenate(a) for a in zip(*l)]
        a = B.shade(out['cab'][0], out['cab'][1], solid, .34); kk = out['cab'][3].repeat(3); a = np.where((kk == GLOW) | ((kk >= 2) & (kk <= 5)), 1, .1 + .9 * a); out['cab'][2][:, :3] *= a[:, None]
        for key in ('wheel', 'padL', 'padR'):
            l = [x for x in wk.out if x[4] == key]
            if not l: continue
            p, n2, cc, k3 = (np.concatenate([x[i] for x in l]) for i in range(4)); res = []
            for kind in np.unique(k3): m = (k3 == kind).repeat(3); q = B.simplify(p[m], n2[m], cc[m], int(wheel_at * (k3 == kind).sum() / len(k3)) + 8, 40); res.append((*q, np.full(len(q[0]) // 3, kind)))
            o = [np.concatenate(a) for a in zip(*res)]; o[2][:, :3] *= (.2 + .8 * B.shade(o[0], o[1], o[0], .1))[:, None]; out[key] = o
        return out
    head = dict(eye=eye, mirrors=spots, wheel=dict(at=[round(float(at[0]), 4), round(float(at[1]), 4), round(float(-at[2]), 4)], tilt=round(math.degrees(math.atan2(ax[1], ax[2])), 2), R=round(R, 4), r=round(r, 4), off=round(off, 4))); print(name, json.dumps(head), 'seen', len(K))
    B.write(name + '-cab', head, level(40000, 7000)); B.write(name + '-cab-lo', head, level(10000, 1800))

if __name__ == '__main__':
    for n in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []) or CABS: build(n)
