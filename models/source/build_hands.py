"""Makes the right arm with its glove for the first-person view (models/cars/arm.car, arm-lo.car). The game mirrors it for the left one.

    blender --background --factory-startup --python models/source/build_hands.py [-- picture.png]

The hand is that of the MakeHuman base mesh (CC0). Not in git, put them in models/source/hands/: base.obj (data/3dobjs), default.mhskel and default_weights.mhw (data/rigs) from github.com/makehumancommunity/makehuman
A glove is put over it: nails and skin lines go, the leather adds its thickness, the knuckles get their padding. Seams, stitches, panels and folds are drawn by the game (games/highway-glove.js), which knows the joints from here.
The wrist is at 0, the fingers point ahead (-z), the palm down, the thumb to the left. The hand rests nearly flat, so that a picture from above and one from below show all of it.
18 bones: 0 upper arm, 1 forearm, 2 hand, then three each for thumb, index, middle, ring and little finger. Every corner follows two of them.
Kinds here name the piece, the color comes from the game: 1 glove, 5 sleeve."""
import bpy, bmesh, sys, os, math, json
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import build_cars as B
GLOVE, SLEEVE = 1, 5
V, NAMES, LONG, UP, FORE = Vector, ['thumb', 'index', 'middle', 'ring', 'little'], .186, .285, .262 # LONG: wrist to the tip of the middle finger
unit = lambda v: v / np.linalg.norm(v)

def person(): # the right arm of the base mesh in our frame: corners, faces, share of each of our bones, joints
    P, F, on = [], [], ''
    for l in open(os.path.join(HERE, 'hands', 'base.obj')):
        if l.startswith('v '): P.append([float(c) for c in l.split()[1:4]])
        elif l.startswith('g '): on = l[2:].strip()
        elif l.startswith('f ') and on == 'body': F.append([int(t.split('/')[0]) - 1 for t in l.split()[1:]])
    P = np.array(P); rig = json.load(open(os.path.join(HERE, 'hands', 'default.mhskel'))); W = json.load(open(os.path.join(HERE, 'hands', 'default_weights.mhw')))['weights']
    at = lambda b, e='head': P[rig['joints'][rig['bones'][b + '.R'][e]]].mean(0)
    wrist, mid = at('wrist'), at('finger3-1'); z = -unit(mid - wrist); x = at('finger5-1') - at('finger2-1'); x = unit(x - z * (x @ z)); y = np.cross(z, x)
    M = np.stack([x, y, z]); k = LONG / (sum(np.linalg.norm(at(f'finger3-{i}', 'tail') - at(f'finger3-{i}')) for i in (1, 2, 3)) + np.linalg.norm(mid - wrist)); to = lambda p: (p - wrist) @ M.T * k
    G = np.zeros((len(P), 18)); ours = {'wrist': 2, 'lowerarm01': 1, 'lowerarm02': 1, 'upperarm01': 0, 'upperarm02': 0, **{f'metacarpal{i}': 2 for i in (1, 2, 3, 4)}, **{f'finger{i + 1}-{b + 1}': 3 + i * 3 + b for i in range(5) for b in range(3)}}
    for b, i in ours.items():
        for v, w in W.get(b + '.R', []): G[int(v), i] += w
    J = np.array([to(at('upperarm01')), to(at('lowerarm01')), [0, 0, 0]] + [to(at(f'finger{i + 1}-{b + 1}')) for i in range(5) for b in range(3)]); T = np.array([to(at(f'finger{i + 1}-3', 'tail')) for i in range(5)]); return to(P), F, G, J, T

def rotate(a, b): # the turn that takes direction a to b
    return np.array(V(a).rotation_difference(V(b)).to_matrix())
def turn(ax, a): c, s = math.cos(a), math.sin(a); x, y, z = ax; K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]]); return np.eye(3) + s * K + (1 - c) * K @ K

def hand(fine):
    P, F, G, J, T = person()
    # forearm straight back. Fingers a little straighter and closer together than at rest, as a glove lies on a table
    rest = P.copy(); R = [None] * 18; A = rotate(J[1] - J[2], (0, 0, 1)); R[0] = R[1] = A; R[2] = np.eye(3); J2, T2 = J.copy(), T.copy(); axes = []
    for f in range(5):
        i = 3 + f * 3; d = [unit((list(J[i:i + 3]) + [T[f]])[b + 1] - J[i + b]) for b in range(3)]; now = np.eye(3); at = J[i].copy()
        want = [unit(np.array(v, float)) for v in ([(-.66, -.26, -.70), (-.40, -.22, -.89), (-.30, -.22, -.93)] if not f else [(math.sin(s), -math.sin(b), -math.cos(s) * math.cos(b)) for s, b in zip([[-.10, -.07, -.05], [-.015, -.01, 0], [.075, .05, .04], [.17, .12, .10]][f - 1], (.20, .32, .40))])]
        for b in range(3): R[i + b] = rotate(R[i + b - 1] @ d[b] if b else d[b], want[b]) @ (R[i + b - 1] if b else np.eye(3)); J2[i + b] = at; at = at + R[i + b] @ ((list(J[i:i + 3]) + [T[f]])[b + 1] - J[i + b])
        T2[f] = at; axes.append(unit(np.array([.30, -.62, -.50])) if not f else unit(np.cross(want[0], [0, 1, 0]) * 1.) )
    Q = np.zeros_like(P); tot = G.sum(1); on = tot > 1e-6
    for b in range(18): w = G[:, b] / np.maximum(tot, 1e-9); Q += w[:, None] * ((P - J[b]) @ R[b].T + J2[b] if b > 1 else (P @ A.T)) 
    # all corners of hand and wrist, and the rings of the forearm up to the sleeve
    use = on & (G[:, 2:].sum(1) + (Q[:, 2] < .085) * G[:, 1] > .0) & (Q[:, 2] < .085) & (np.abs(Q[:, 0]) < .2); faces = [f for f in F if all(use[c] for c in f)]; ids = sorted({c for f in faces for c in f}); new = {c: n for n, c in enumerate(ids)}
    me = bpy.data.meshes.new('h'); me.from_pydata(Q[ids].tolist(), [], [[new[c] for c in f] for f in faces]); o = bpy.data.objects.new('h', me); bpy.context.scene.collection.objects.link(o)
    for b in range(18):
        g = o.vertex_groups.new(name=str(b))
        for c in ids:
            if G[c, b] > 0: g.add([new[c]], float(G[c, b] / tot[c]), 'REPLACE')
    # no nails, no skin lines: soft where the hand is bare skin. The tips most
    tips = o.vertex_groups.new(name='tip'); near = np.zeros(len(ids)); q = Q[ids]
    for f in range(5):
        a, b = J2[5 + f * 3], T2[f]; d = unit(b - a); t = (q - a) @ d; r = np.linalg.norm(q - a - t[:, None] * d, axis=1); near = np.maximum(near, np.clip((t - .004) / .012, 0, 1) * (r < .02))
    for n in range(len(ids)): tips.add([n], float(near[n]), 'REPLACE')
    for it, grp in ((9, 'tip'), (1, None)): m = o.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = it; m.vertex_group = grp or ''
    m = o.modifiers.new('u', 'SUBSURF'); m.levels = m.render_levels = 1 if fine else 0
    m = o.modifiers.new('k', 'DISPLACE'); m.strength = .0026; m.mid_level = 0 # the leather and its lining
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); h = ev.to_mesh(); h.calc_loop_triangles(); n = len(h.vertices); p = np.array([v.co[:] for v in h.vertices]); N = np.array([v.normal[:] for v in h.vertices]); tri = np.array([t.vertices[:] for t in h.loop_triangles]); w = np.zeros((n, 18))
    for v in h.vertices:
        for g in v.groups:
            if g.group < 18: w[v.index, g.group] = g.weight
    bpy.data.objects.remove(o); return p, N, tri, w, J2, T2, np.array(axes)

def two(w): # the two strongest bones of every corner
    k = np.argsort(-w, 1)[:, :2]; a = np.take_along_axis(w, k, 1); return k, (a[:, 1] / np.maximum(a.sum(1), 1e-9)).astype('f4')
def sleeve(seg, rings, mid): # mid: middle of the wrist where it begins; cloth with folds at the elbow and above the wrist, a hem at the end
    rows, rng = [], np.random.default_rng(4); ph = rng.uniform(0, 6.28, (8, 3)); start = .046
    zs = [start + .006, start, start, start + .0015, start + .010] + list(np.linspace(start + .016, FORE + UP + .03, rings))
    for i, z in enumerate(zs):
        r = np.interp(z, [.03, .05, .09, .14, .2, FORE - .03, FORE + .02, FORE + .1, FORE + .22, FORE + UP + .03], [.0335, .0345, .0385, .0435, .048, .0485, .050, .054, .060, .064]); near = math.exp(-((z - FORE) / .05) ** 2) + .75 * math.exp(-((z - .085) / .03) ** 2) + .2; near *= min(1, max(0, (z - start - .008) / .02)); flat = np.interp(z, [.04, .12, .3], [.80, .92, .98])
        if i < 2: r -= .0042 - .001 * i
        e = 1 - min(1, max(0, (z - .05) / .1)); e = e * e * (3 - 2 * e)
        row = []
        for s in range(seg):
            a = s / seg * 2 * math.pi; w = sum(math.sin(z * f + math.sin(a + p[0]) * 1.9 + p[1]) * g * (.55 + .45 * math.sin(a * k + p[2])) for p, f, g, k in zip(ph, (150, 95, 230, 60, 310, 120, 185, 42), (.0011, .0016, .0007, .0014, .0004, .0009, .0007, .0012), (1, 2, 3, 1, 2, 2, 3, 2))); w = w if w < 0 else w * 1.5; k = r + w * near; row.append((math.cos(a) * k + mid[0] * e, math.sin(a) * k * flat + mid[1] * e, z))
        rows.append(row)
    p = np.array(rows, 'f8').reshape(-1, 3); f = []
    for i in range(len(rows) - 1):
        for j in range(seg): a, b, c, d = i * seg + j, (i + 1) * seg + j, (i + 1) * seg + (j + 1) % seg, i * seg + (j + 1) % seg; f += [(a, c, b), (a, d, c)]
    f = np.array(f); n = normals(p, f); return p, n, f
def normals(p, f):
    c = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); n = np.zeros_like(p); [np.add.at(n, f[:, i], c) for i in range(3)]; return n / np.maximum(np.linalg.norm(n, axis=1), 1e-12)[:, None]

def build(name, fine, picture=None):
    P, N, F, W, J, T, axes = hand(fine); out = []; tree = BVHTree.FromPolygons([V(p) for p in P], F.tolist())
    def put(P, N, F, kind, bones, share, tint=(1, 1, 1), rough=.6, metal=0): n = len(P); out.append(dict(P=P, N=N, F=np.array(F), C=np.column_stack([np.broadcast_to(np.array(tint, 'f4'), (n, 3)), np.broadcast_to(rough, n), np.broadcast_to(metal, n), np.zeros(n)]), K=np.broadcast_to(kind, n).astype('f4'), B=bones, S=share))
    # the cuff: elastic at the wrist, then a little wider, ends under the sleeve
    z = P[:, 2]; a = np.arctan2(P[:, 1], P[:, 0]); k = np.exp(-((z - .012) / .010) ** 2); pad = np.zeros(len(P))
    for f in range(1, 5): # padding over the knuckles, a softer one over the middle joints
        for b, l, s, t in ((0, .0115, .0072, .0024), (1, .0075, .0062, .0011)): i = 3 + f * 3 + b; d = unit((list(J[3 + f * 3:6 + f * 3]) + [T[f]])[b + 1] - J[i]); up = unit(np.cross(axes[f], d)); up *= np.sign(up[1]); q = P - J[i] - d * .001; e = np.maximum(0, 1 - ((q @ d) / l) ** 4) * np.maximum(0, 1 - ((q @ np.cross(d, up)) / s) ** 4) * np.clip(N @ up * 2, 0, 1); pad = np.maximum(pad, e ** .7 * t)
    P = P + N * (pad - .0006 * k + np.clip((z - .024) / .03, 0, 1) * .0012)[:, None]; ring = P[(P[:, 2] > .045) & (P[:, 2] < .055)]; mid = (ring.max(0) + ring.min(0)) / 2
    keep = (P[F][:, :, 2] < .068).all(1); F = F[keep]; N = normals(P, F); bones, share = two(W); put(P, N, F, GLOVE, bones, share, rough=.7)
    sp, sn, sf = sleeve(48 if fine else 20, 72 if fine else 26, mid); e = np.clip((sp[:, 2] - FORE + .035) / .07, 0, 1); put(sp, sn, sf, SLEEVE, np.tile([1, 0], (len(sp), 1)), (e * e * (3 - 2 * e)).astype('f4'), rough=.82)
    at, I = 0, []
    for o in out: I.append(o['F'] + at); at += len(o['P'])
    P, N, C, K, Bn, S = (np.concatenate([o[k] for o in out]) for k in 'PNCKBS'); I = np.concatenate(I).ravel(); ao = B.shade(P.astype('f4'), N.astype('f4'), P[I].astype('f4'), .03); C[:, :3] *= (.4 + .6 * ao)[:, None]
    # how far the skin is from each joint, towards the palm: so the fingers close until they touch
    radii = []
    for f in range(5):
        r = []
        for b in range(4):
            c = J[3 + f * 3 + b] if b < 3 else T[f] * .35 + J[5 + f * 3] * .65; d = unit((J[4 + f * 3 + min(b, 1)] if b < 2 else T[f]) - J[3 + f * 3 + min(b, 2)]); up = unit(np.cross(axes[f], d)); up *= np.sign(up[1]) or 1; h = tree.ray_cast(V(c), V(-up), .04)[0]; r.append(round(float((V(c) - h).length) if h else .009, 5))
        radii.append(r)
    bones = [[0, 0, FORE + UP], [0, 0, FORE], [0, 0, 0]] + J[3:].tolist(); R5 = lambda a: [[round(float(c), 5) for c in b] for b in a]
    assert (S >= 0).all() and (S <= 1).all() and np.isfinite(N).all()
    head = dict(bones=R5(bones), tips=R5(T), axes=R5(axes), radii=radii, upper=UP, fore=FORE, skin=True); save(name, head, P, N, C, K, I, Bn, S); print(name, len(I) // 3, 'triangles', len(P), 'corners', 'radii', radii, 'joints', R5(J[3:]), 'tips', R5(T))
    if picture: show(P, I.reshape(-1, 3), picture)

def show(P, F, file): # from above, from below, from the side
    me = bpy.data.meshes.new('p'); me.from_pydata(P.tolist(), [], F.tolist()); me.shade_smooth(); s = bpy.context.scene
    for o in list(s.objects): bpy.data.objects.remove(o)
    for i, r in enumerate(((math.pi / 2 * 0 - math.pi / 2 * 0, 0, 0), (0, 0, math.pi), (0, 0, math.pi / 2))): o = bpy.data.objects.new('p', me); s.collection.objects.link(o); o.rotation_euler = r; o.location.x = i * .22
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = .68; cam.location = (.21, 1, -.05); cam.rotation_euler = (-math.pi / 2, 0, 0); s.collection.objects.link(cam); s.camera = cam; s.render.engine = 'BLENDER_WORKBENCH'; s.display.shading.light = 'MATCAP'; s.display.shading.show_cavity = True; s.render.resolution_x, s.render.resolution_y = 1800, 760; s.render.filepath = file; bpy.ops.render.render(write_still=True)

def save(name, head, P, N, C, K, I, Bn, S): # as build_cars.write(), with bones behind every part
    import gzip
    q = lambda a, t, lo, hi: np.clip(np.round(a), lo, hi).astype(t).tobytes(); n = len(P); head['parts'] = {'arm': dict(v=n, i=len(I), skin=1)}; h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
    data = q(P * 8000, 'i2', -32767, 32767) + q(N * 127, 'i1', -127, 127) + q(np.sqrt(np.clip(C[:, :3], 0, 1)) * 255, 'u1', 0, 255) + q(np.column_stack([C[:, 3], C[:, 4], C[:, 5], K / 16]) * 255, 'u1', 0, 255) + I.astype('u4' if n > 65535 else 'u2').tobytes() + Bn.astype('u1').tobytes() + q(S * 255, 'u1', 0, 255)
    with open(os.path.join(B.OUT, name + '.car'), 'wb') as f: f.write(gzip.compress(b'HCAR' + len(h).to_bytes(4, 'little') + h + data, 9, mtime=0))

if __name__ == '__main__': pic = (sys.argv[sys.argv.index('--') + 1:] + [None])[0] if '--' in sys.argv else None; build('arm', True, pic); build('arm-lo', False)
