"""Makes the right arm with its glove for the first-person view (models/cars/arm.car, arm-lo.car). The game mirrors it for the left one.

    blender --background --factory-startup --python models/source/build_hands.py

The wrist is at 0, the fingers point ahead (-z), the palm down, the thumb to the left. Fingers rest half closed, so that an open hand and a fist both bend little.
18 bones: 0 upper arm, 1 forearm, 2 hand, then three each for thumb, index, middle, ring and little finger. Every corner follows two of them.
Kinds here name the piece, the color comes from the game: 1 fabric, 2 accent, 3 leather of the palm, 4 thread, 5 sleeve, 6 stripe of the sleeve, 9 carbon, 0 as painted."""
import bpy, bmesh, sys, os, math, json
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_cars as B
FABRIC, ACCENT, PALM, THREAD, SLEEVE, STRIPE, CARBON = 1, 2, 3, 4, 5, 6, 9
V = Vector
# finger: knuckle, lengths, radii at the joints, sideways direction in degrees, bend at rest
FINGERS = [('index', (-.0325, .003, -.092), (.045, .028, .024), (.0112, .0103, .0096, .0088), 9, (24, 34, 22)), ('middle', (-.0108, .0055, -.0965), (.050, .032, .025), (.0114, .0105, .0098, .0089), 2, (24, 36, 22)),
           ('ring', (.011, .004, -.091), (.046, .030, .025), (.0110, .0101, .0094, .0086), -6, (24, 36, 22)), ('little', (.0315, -.001, -.081), (.037, .023, .022), (.0100, .0092, .0085, .0078), -15, (24, 34, 22))]
joints, axes = {}, {}
def chain(k, lengths, side, bend):
    a, out, ax = 0, [V(k)], V((math.cos(math.radians(side)), 0, -math.sin(math.radians(side))))
    for l, b in zip(lengths, bend): a += math.radians(b); d = V((-math.sin(math.radians(side)) * math.cos(a), -math.sin(a), -math.cos(math.radians(side)) * math.cos(a))); out.append(out[-1] + d * l)
    return out, ax
for n, k, l, r, s, b in FINGERS: joints[n], axes[n] = chain(k, l, s, b)
joints['thumb'] = [V(p) for p in ((-.020, -.010, -.026), (-.046, -.022, -.058), (-.056, -.030, -.090), (-.0545, -.037, -.118))]; axes['thumb'] = V((.35, -.55, -.35)).normalized()
RAD = {f[0]: f[3] for f in FINGERS}; RAD['thumb'] = (.0155, .0130, .0118, .0100); NAMES = ['thumb', 'index', 'middle', 'ring', 'little']
UP, FORE = .285, .262; elbow, shoulder = V((0, .0, FORE)), V((0, .0, FORE + UP))

def ball(bm, p, r, s=(1, 1, 1), rot=None):
    m = Matrix.Translation(p); m = m @ rot.to_4x4() if rot else m; bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1, matrix=m @ Matrix.Diagonal((r * s[0], r * s[1], r * s[2], 1)))
def capsule(bm, a, b, r0, r1): # a row of balls is enough, the remesh melts them together
    n = max(2, int((b - a).length / .0035))
    for i in range(n + 1): t = i / n; ball(bm, a.lerp(b, t), r0 + (r1 - r0) * t)
def melt(bm, voxel, soft, tris):
    me = bpy.data.meshes.new('m'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(o)
    m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; m = o.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = soft
    me2 = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); return me2
def arrays(me, tris):
    o = bpy.data.objects.new('d', me); bpy.context.scene.collection.objects.link(o); t = sum(len(p.vertices) - 2 for p in me.polygons); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, tris / t); r = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); r.calc_loop_triangles(); p = np.array([v.co[:] for v in r.vertices], 'f4'); n = np.array([v.normal[:] for v in r.vertices], 'f4'); f = np.array([t.vertices[:] for t in r.loop_triangles]); bpy.data.objects.remove(o); return p, n, f

def glove():
    bm = bmesh.new()
    for n in NAMES:
        j, r = joints[n], RAD[n]
        for i in range(3): capsule(bm, j[i], j[i + 1] - ((j[3] - j[2]).normalized() * r[3] * .6 if i == 2 else V((0, 0, 0))), r[i], r[i + 1])
        for i in (1, 2): ball(bm, j[i], r[i] * 1.07)
        if n != 'thumb': a = V((j[0].x * .55, -.001, -.018)); capsule(bm, a, j[0], .0135, r[0] * 1.12)
    for x, y, z, r, s in ((0, -.001, -.045, .03, (1.18, .5, 1.25)), (0, .001, -.07, .03, (1.25, .47, .95)), (-.017, -.012, -.04, .016, (1, .8, 1.5)), (.021, -.010, -.04, .0145, (.9, .75, 1.9)), (0, 0, -.006, .026, (1, .74, 1)), (0, 0, .012, .0265, (1, .78, 1)), (0, 0, .03, .0285, (1, .82, 1)), (0, 0, .047, .0305, (1, .85, .8))): ball(bm, V((x, y, z)), r, s)
    ball(bm, joints['thumb'][0].lerp(joints['index'][0], .42) + V((0, -.004, 0)), .0125, (1, .6, 1.5))
    return melt(bm, .00125, 7, 0)
def sleeve(): # with folds at the elbow and above the wrist
    rows, seg = [], 40; rng = np.random.default_rng(4); ph = rng.uniform(0, 6.28, (6, 3))
    for i in range(84):
        t = i / 83; z = .022 + t * (FORE + UP + .03 - .022); q = z / FORE; r = np.interp(z, [.02, .05, .12, .2, FORE - .03, FORE + .02, FORE + .1, FORE + .22, FORE + UP + .03], [.0385, .0395, .0445, .050, .0505, .052, .056, .062, .066]); near = math.exp(-((z - FORE) / .05) ** 2) + .8 * math.exp(-((z - .07) / .035) ** 2) + .22; row = []
        for s in range(seg):
            a = s / seg * 2 * math.pi; w = sum(math.sin(z * f + math.sin(a + p[0]) * 1.7 + p[1]) * g * (.6 + .4 * math.sin(a * k + p[2])) for p, f, g, k in zip(ph, (150, 95, 230, 60, 310, 120), (.0011, .0015, .0006, .0012, .0003, .0008), (1, 2, 3, 1, 2, 2))); k = r + w * near; row.append((math.cos(a) * k, math.sin(a) * k * .95, z))
        rows.append(row)
    me = bpy.data.meshes.new('s'); n = seg; me.from_pydata([p for r in rows for p in r], [], [(i * n + j, (i + 1) * n + j, (i + 1) * n + (j + 1) % n, i * n + (j + 1) % n) for i in range(len(rows) - 1) for j in range(n)]); me.update(); return me

ALL = [(1 + 2 + i * 3 + b, joints[n][b], joints[n][b + 1]) for i, n in enumerate(NAMES) for b in range(3)]
def near(p, a, b): d = b - a; t = np.clip(((p - a) @ d) / (d @ d), 0, 1); return np.linalg.norm(p - a - t[:, None] * d, axis=1), ((p - a) @ d) / math.sqrt(d @ d)
def weights(P): # two bones for every corner: [bone, bone], share of the second
    n = len(P); best, who = np.full(n, 9.), np.zeros(n, int)
    for i, name in enumerate(NAMES):
        for b in range(3): d = near(P, np.array(joints[name][b]), np.array(joints[name][b + 1]))[0] - RAD[name][b]; m = d < best; best[m] = d[m]; who[m] = i
    bones, share = np.tile([2, 2], (n, 1)), np.zeros(n, 'f4'); ease = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
    for i, name in enumerate(NAMES):
        m = who == i; p = P[m]; j = [np.array(q) for q in joints[name]]; bb, sh = bones[m], share[m]; w = .016 if name == 'thumb' else .0095
        for b in range(3): # along the finger, soft around each joint
            d = j[b + 1] - j[b]; d /= np.linalg.norm(d); before = (j[b] - j[b - 1]) / np.linalg.norm(j[b] - j[b - 1]) if b else np.array([0, 0, -1.]) if name != 'thumb' else d; cut = d + before; cut /= np.linalg.norm(cut); s = ease(((p - j[b]) @ cut + w) / (2 * w)); on = s > 0; me = 3 + i * 3 + b; bb[on, 0] = 2 if b == 0 else me - 1; bb[on, 1] = me; sh[on] = s[on]
        if name == 'thumb': # the ball of the thumb goes along softly
            d = near(p, j[0], j[1])[0]; f = ease((.034 - d) / .018); first = bb[:, 1] == 3; sh[first] *= f[first]
        bones[m], share[m] = bb, sh
    z = P[:, 2]; m = z > -.018; s = ease((z[m] + .018) / .036); bones[m] = [2, 1]; share[m] = s; return bones, share
def arm_weights(P):
    z = P[:, 2]; e = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1)); bones, share = np.tile([1, 0], (len(P), 1)), e((z - FORE + .035) / .07).astype('f4'); return bones, share

def build(name, tris, arm, detail):
    G = glove(); tree = BVHTree.FromPolygons([v.co for v in G.vertices], [p.vertices[:] for p in G.polygons]); out = []
    def put(P, N, F, kind, tint=(1, 1, 1), rough=.6, metal=0, w=None):
        n = len(P); kinds = np.broadcast_to(kind, n).astype('f4'); b, s = w or weights(P); out.append(dict(P=P, N=N, F=F, C=np.column_stack([np.broadcast_to(np.array(tint, 'f4'), (n, 3)), np.broadcast_to(rough, n), np.broadcast_to(metal, n), np.zeros(n)]), K=kinds, B=b, S=s))
    P, N, F = arrays(G, tris)
    # which piece is which: palm and inside of the fingers leather, back fabric, knuckles and finger tips accent
    bones, share = weights(P); who = np.where(bones[:, 1] >= 3, (bones[:, 1] - 3) // 3, -1); under = np.zeros(len(P))
    for i, nme in enumerate(NAMES):
        m = who == i
        for b in range(3):
            q = m & (bones[:, 1] == 3 + i * 3 + b); d = np.array((joints[nme][b + 1] - joints[nme][b]).normalized()); ax = np.array(axes[nme]); up = np.cross(ax, d); up /= np.linalg.norm(up); up *= np.sign(up[1]) or 1; under[q] = N[q] @ up
    under[who < 0] = N[who < 0, 1]; K = np.where(under < -.18, PALM, FABRIC)
    wrist = (P[:, 2] > -.006) & (P[:, 2] < .024); K[wrist] = ACCENT; K[P[:, 2] >= .024] = FABRIC; K[(P[:, 2] > .046)] = ACCENT
    F = F[(P[F][:, :, 2] < .05).all(1)] # the sleeve covers the rest
    put(P, N, F, K, rough=np.where(K == PALM, .55, .86), w=(bones, share))
    def ray(p, d): h = tree.ray_cast(V(p), V(d).normalized(), .08); return h
    def stitch(pts, size=.00055, gap=.0042, kind=THREAD): # single stitches that lie on the surface
        q = [pts[0]]; left = gap
        for a, b in zip(pts, pts[1:]):
            l = (b - a).length; t = left
            while t < l: q.append(a.lerp(b, t / l)); t += gap
            left = t - l
        for a, b in zip(q, q[1:]):
            m, d = (a + b) / 2, (b - a).normalized(); h = tree.find_nearest(m); up = h[1]; s = d.cross(up).normalized(); c = h[0] + up * size * .5; L = gap * .31; v = [c + d * L * x + s * size * y + up * size * z for x, y, z in ((-1, -1, 0), (-1, 1, 0), (1, 1, 0), (1, -1, 0), (-.7, 0, 1.3), (.7, 0, 1.3))]; f = [(0, 3, 5), (0, 5, 4), (1, 4, 5), (1, 5, 2), (0, 4, 1), (3, 2, 5)]; p = np.array(v, 'f4'); n = np.array([(x - c).normalized() for x in v], 'f4'); put(p, n, np.array(f), kind, rough=.7)
    def around(p, d, up): # from inside of a finger to its surface
        h = ray(p, up); return h[0] if h[0] else V(p) + V(up) * .01
    if detail:
        for nme in NAMES: # seams along both sides of every finger
            j, ax = joints[nme], axes[nme]
            for e in (-1, 1): stitch([around(j[i].lerp(j[i + 1], t), 0, ax * e + V((0, .12, 0))) for i in range(3) for t in (.05, .35, .65, .95)][:11])
        stitch([ray((x, 0, -.032 - .012 * math.cos(x * 60)), (0, 1, 0))[0] for x in np.linspace(-.026, .026, 14)]); stitch([ray((x, 0, -.030 - .012 * math.cos(x * 60)), (0, 1, 0))[0] for x in np.linspace(-.026, .026, 14)])
    for i, nme in enumerate(NAMES): # knuckle guard, and ribs over the middle joints that open when the finger bends
        j, ax = joints[nme], axes[nme]
        if nme != 'thumb':
            c = j[0]; d = (j[1] - j[0]).normalized(); bm = bmesh.new(); up = (V((0, 1, 0)) - d * d.y).normalized(); h = around(c + d * .004, 0, up); rot = Matrix((ax, up, -ax.cross(up) * -1)).transposed(); ball(bm, h - up * .0015, 1, (.0098, .0052, .0135), rot); me = bpy.data.meshes.new('k'); bm.to_mesh(me); bm.free(); p, n, f = arrays(me, 220 if detail else 60); b = np.tile([2, 3 + i * 3], (len(p), 1)); put(p, n, f, CARBON, (.05, .05, .055), .3, w=(b, np.full(len(p), .45, 'f4')))
        for b in (1, 2) if nme != 'thumb' else (2,):
            d0 = (j[b + 1] - j[b - 1]).normalized(); up = ax.cross(d0); up = up if up.y > 0 else -up; r = RAD[nme][b] * 1.07
            for o in ((-.0042, 0, .0042) if detail else (0,)):
                pts = [around(j[b] + d0 * o, 0, up * math.cos(a) + ax * math.sin(a)) + (up * math.cos(a) + ax * math.sin(a)) * .0002 for a in np.linspace(-1.05, 1.05, 9 if detail else 5)]; v, nn, f, g = [], [], [], 5
                for q, a in zip(pts, np.linspace(-1.05, 1.05, len(pts))):
                    out_ = (up * math.cos(a) + ax * math.sin(a)).normalized(); rr = .00125 * (1 - .6 * abs(a) / 1.05)
                    for s in range(g): t = s / (g - 1) * math.pi; w_ = out_ * math.sin(t) + d0 * math.cos(t); v.append(q + w_ * rr); nn.append(w_)
                for x in range(len(pts) - 1):
                    for y in range(g - 1): a_, b_ = x * g + y, (x + 1) * g + y; f += [(a_, a_ + 1, b_), (b_, a_ + 1, b_ + 1)]
                p, n, f = np.array(v, 'f4'), np.array(nn, 'f4'), np.array(f); c = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); wrong = (c * n[f[:, 0]]).sum(1) < 0; f[wrong] = f[wrong][:, ::-1]; put(p, n, f, ACCENT, rough=.7)
    # the strap at the wrist with its tab
    def band(z0, z1, r, a0, a1, kind, seg, tint=(1, 1, 1), rough=.6, thick=.0016):
        rows = []
        for a in np.linspace(a0, a1, seg):
            d = V((math.cos(a), math.sin(a), 0)); h0, h1 = ray((0, 0, z0), d), ray((0, 0, z1), d); rows.append([h0[0] + d * .0002, h0[0] + d * thick * r, h1[0] + d * thick * r, h1[0] + d * .0002])
        v = [p for q in rows for p in q]; f = [(i * 4 + k, (i + 1) * 4 + k, (i + 1) * 4 + k + 1, i * 4 + k + 1) for i in range(seg - 1) for k in range(3)] + [(0, 1, 2, 3), tuple((seg - 1) * 4 + k for k in (3, 2, 1, 0))]; me = bpy.data.meshes.new('b'); me.from_pydata(v, [], f); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bmesh.ops.triangulate(bm, faces=bm.faces); bmesh.ops.split_edges(bm, edges=[e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > .6]); bm.to_mesh(me); bm.free(); me.update(); p = np.array([q.co[:] for q in me.vertices], 'f4'); n = np.array([q.normal[:] for q in me.vertices], 'f4'); put(p, n, np.array([q.vertices[:] for q in me.polygons]), kind, tint, rough)
    band(-.002, .019, 1, -.4, math.pi * 2 - .4, ACCENT, 40 if detail else 20, rough=.75); band(0, .017, 2.1, .35, 1.9, CARBON, 18 if detail else 9, (.05, .05, .055), .35)
    if detail: stitch([ray((0, 0, .0), (math.cos(a), math.sin(a), 0))[0] + V((math.cos(a), math.sin(a), 0)) * .002 for a in np.linspace(2, 5.6, 30)])
    S = sleeve(); p, n, f = arrays(S, arm); a = np.arctan2(p[:, 1], p[:, 0]); k = np.where((np.abs(a - .35) < .2) & (p[:, 2] > .05), STRIPE, SLEEVE); k[p[:, 2] < .04] = STRIPE; put(p, n, f, k, rough=.82, w=arm_weights(p))
    # everything in one piece, with the shade of its own folds
    at = 0; I = []
    for o in out: I.append(o['F'] + at); at += len(o['P'])
    P, N, C, K, Bn, S = (np.concatenate([o[k] for o in out]) for k in 'PNCKBS'); m = (Bn[:, 0] == 2) & (P[:, 2] > -.014); t = np.clip((P[:, 2] + .014) / .05, 0, 1); Bn[m, 1] = 1; S = np.where(m, t * t * (3 - 2 * t), S).astype('f4'); I = np.concatenate(I).ravel(); ao = B.shade(P, N, P[I], .05); C[:, :3] *= (.35 + .65 * ao)[:, None]
    assert (S >= 0).all() and (S <= 1).all() and Bn.max() < 18 and np.isfinite(N).all()
    bones = [shoulder, elbow, V((0, 0, 0))] + [joints[n][b] for n in NAMES for b in range(3)]; head = dict(bones=[[round(c, 5) for c in b] for b in bones], tips=[[round(c, 5) for c in joints[n][3]] for n in NAMES], axes=[[round(c, 5) for c in axes[n]] for n in NAMES], radii=[list(RAD[n]) for n in NAMES], upper=UP, fore=FORE, skin=True)
    save(name, head, P, N, C, K, I, Bn, S); print(name, len(I) // 3, 'triangles', len(P), 'corners')

def save(name, head, P, N, C, K, I, Bn, S): # as build_cars.write(), with bones behind every part
    import gzip
    q = lambda a, t, lo, hi: np.clip(np.round(a), lo, hi).astype(t).tobytes(); n = len(P); head['parts'] = {'arm': dict(v=n, i=len(I), skin=1)}; h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
    data = q(P * 8000, 'i2', -32767, 32767) + q(N * 127, 'i1', -127, 127) + q(np.sqrt(np.clip(C[:, :3], 0, 1)) * 255, 'u1', 0, 255) + q(np.column_stack([C[:, 3], C[:, 4], C[:, 5], K / 16]) * 255, 'u1', 0, 255) + I.astype('u4' if n > 65535 else 'u2').tobytes() + Bn.astype('u1').tobytes() + q(S * 255, 'u1', 0, 255)
    with open(os.path.join(B.OUT, name + '.car'), 'wb') as f: f.write(gzip.compress(b'HCAR' + len(h).to_bytes(4, 'little') + h + data, 9, mtime=0))

if __name__ == '__main__': build('arm', 9000, 2600, True); build('arm-lo', 2200, 700, False)
