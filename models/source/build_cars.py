"""Turns the five downloaded car models into the small files Highway Rush loads (models/cars/*.car).

    blender --background --factory-startup --python models/source/build_cars.py -- [car ...]

The originals belong in models/source/cars/ (not in git, 84 MB; where they come from: models/cars/CREDITS.md) and are only read.
For every car: keep what can be seen from outside, turn lamps, paint, glass, carbon and grilles into the kinds the game's own material knows
(games/highway-world.js), straighten and cut out the wheels, bake soft shading into the corners, and write levels of detail.

File: 'HCAR', length of the header, header (JSON), then per part: position int16 x3 (1/8000 m), normal int8 x3, tint uint8 x3 (square root), pbr uint8 x4
(roughness, metal, glow or opacity, kind), index uint16 or uint32. Everything packed with gzip. x right, y up, -z ahead, meters, tires stand on y 0."""
import bpy, sys, os, re, json, gzip, math, time
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(HERE, 'cars'); OUT = os.path.join(HERE, '..', 'cars'); os.makedirs(OUT, exist_ok=True)
PAINT, TAIL, HEAD, LEFT, RIGHT, GLASS, GRILLE, CARBON = 1, 2, 3, 4, 5, 7, 8, 9
SIGNAL = 'signal'
# tint, roughness, metal, glow (or opacity of glass), kind, part
def mat(tint=None, rough=None, metal=None, glow=0, kind=0, part='body', sample=False): return dict(tint=tint, rough=rough, metal=metal, glow=glow, kind=kind, part=part, sample=sample)
paint, rubber, drop = mat((1, 1, 1), .3, .25, 0, PAINT), mat((.02, .02, .021), .86, 0), None
tail, head, signal = mat((.75, .012, .016), .15, 0, 0, TAIL), mat((.9, .92, .95), .1, 0, 0, HEAD), mat((1, .34, .03), .2, 0, 0, SIGNAL)
pane = lambda a, t=(.012, .016, .019): mat(t, .03, 0, a, GLASS, 'glass')
dark = lambda v=.02, r=.5: mat((v, v, v * 1.03), r, 0)
metal = lambda v, r=.25: mat((v, v, v * 1.02), r, 1)
grille, carbon = mat((.03, .03, .032), .5, .3, 0, GRILLE), mat((.05, .05, .054), .32, .2, 0, CARBON)
inside = lambda t=None, r=.8, s=False: mat(t, r, 0, 0, 0, 'inside', s)

# rules: first match on "path of names|material" wins. wheel: what turns with a wheel. turn: how the file lies. length in meters. hd, mid: triangles
CARS = {
    'sedan': dict(file='midsize_luxury_sedan', length=4.78, turn='z', wheel=r'Wheel', tire=r'\|Rubber', hd=15000, mid=9000, traffic=(3600, 620), rules=[
        (r'\|Shadow', drop), (r'\|CarPaint', paint), (r'\|LightR', tail), (r'\|LightO', signal), (r'\|LightW', 'lampW'), (r'\|LightGlass', pane(.12)), (r'\|Glass', pane(.55)), (r'\|Grill', grille), (r'Wheel.*\|Rubber', rubber), (r'\|Rubber', dark(.02, .8)), (r'\|material', metal(.5, .28)), (r'\|Plastic', dark(.028, .55))]),
    'coupe': dict(file='generic_sport_coupe_car', length=4.62, turn='z', wheel=r'tire-low|wheel-full|brake-disc', tire=r'\|tire', hd=62000, mid=17000, traffic=(4200, 700), rules=[
        (r'headlight-drl|headlights[lr]_?car', head), (r'headlights[lr].*Bumps', head), (r'headlight-indicator', signal), (r'taillight.*Red', tail), (r'taillight.*\|Glass', pane(.25, (.2, .01, .01))), (r'headlight-lens', pane(.1)), (r'headlight-base', metal(.28, .3)), (r'\|Glass_ext-tinted', pane(.7)), (r'\|Glass_ext', pane(.5)), (r'\|Glass', pane(.2)),
        (r'\|car-body', mat(None, None, None, 0, 'body', 'body', True)), (r'\|front-grille', grille), (r'\|tire', rubber), (r'caliper', mat((.55, .02, .02), .35, .1)), (r'\|wheel-brake', mat(None, None, None, 0, 'wheel', 'body', True)), (r'\|mirror', metal(.7, .05)), (r'\|media', inside((.02, .05, .09), .15)), (r'\|interior', inside(None, .8, True)), (r'\|mechanics', mat(None, .7, .1, 0, 0, 'body', True)), (r'.', dark(.015, .5))]),
    'porsche': dict(file='porsche_911_gt3_rs', length=4.57, turn='z', wheel=r'chrome_wheels|\|Scene|\|amdb11_brake\.', tire=r'\|Scene', hd=92000, mid=20000, rules=[
        (r'\|TwiXeR_992_carPaint\.003', paint), (r'\|Scene', rubber), (r'\|amdb11_caliper', mat((.6, .012, .014), .3, .1)), (r'\|amdb11_brake', metal(.3, .35)), (r'\|amdb11_misc', metal(.2, .4)), (r'wheels.*\|', metal(.07, .32)),
        (r'headlight_._led.*led_lights', metal(.3, .25)), (r'headlight_high|signal_L_bumper', head), (r'\|.*(brakelight|taillight)|brakelight', tail), (r'fascia_glass.*\|.*glass', pane(.45, (.3, .008, .01))), (r'headlightglass', pane(.08)), (r'gt3rs_bumper_R.*\|.*glass\.002', tail), (r'\|.*glass_int', drop), (r'(dash|clock|gauge).*\|.*glass', drop), (r'\|.*blackGlass', mat((.008, .009, .01), .05, 0, 1, GLASS)), (r'\|.*glass\.', pane(.5)),
        (r'(seat|dash|door_?panel|shifter|steer|console|carpet|interior|stalk|pillar|headliner|gauge|belt|clock|upper_|fabric|leather|stitch|ID0)', inside()), (r'\|.*headlight_1\.001_1$|\|.*carbon', carbon), (r'\|.*radiator', grille), (r'exhausttip', metal(.45, .22)), (r'\|.*(engine|plastic|rubber|symbols|chrome|antichrome|992\.001)', dark(.022, .5)), (r'.', dark(.03, .5))]),
    'lambo': dict(file='lamborghini_aventador_svj_sdc__free', length=4.94, turn='z', wheel=r'Wheel', tire=r'\|WheelTire', hd=96000, mid=21000, rules=[
        (r'\|CARROSSERIE', paint), (r'Headlights.*\|(LightEmissive|HdLights)', head), (r'\|LightEmissive', head), (r'\|GlassRed', tail), (r'\|GlassOrange', signal), (r'Taillights.*\|GlassWhite', mat((.5, .05, .05), .2, 0)), (r'\|GLASS', pane(.86)), (r'Taillights.*\|GlassLights', pane(.2, (.05, .005, .005))), (r'\|GlassLights', pane(.12)),
        (r'\|CARBONE', carbon), (r'\|WheelTire', rubber), (r'\|WheelMetal', metal(.1, .3)), (r'Brake.*\|', mat((.55, .02, .02), .35, .1)), (r'Wheel.*\|', metal(.28, .35)), (r'\|MetalExhaust', metal(.3, .4)), (r'\|(Chrome|Aluminum)', metal(.42, .3)), (r'\|MetalGolden', metal(.6, .3)), (r'\|Undercarriage|\|int', dark(.018, .8)), (r'\|MetalDark', dark(.03, .5)), (r'\|(Material|GLS)', dark(.04, .4))]),
    'chiron': dict(file='free_bugatti_chiron', length=4.544, turn='x', wheel=r'Wheel-|\|Brake_rotor', tire=r'\|Tire', hd=76000, mid=20000, rules=[
        (r'\|Body', paint), (r'\|Darker_Parts', mat((.05, .055, .085), .26, .25, 0, PAINT)), (r'\|Turning_lights', signal), (r'\|Tail-light-glass-turning', pane(.3, (.35, .12, .02))), (r'\|Tail-light-glass', pane(.35, (.25, .006, .008))), (r'\|(Tail-light-LIGHT|Brake-lights)', tail), (r'\|Tail-light-insides', mat((.3, .012, .012), .3, 0)), (r'\|Headlights-Lights', head), (r'\|Headlights-light', head), (r'\|Headlight_glass|Headlight.*\|Glass', pane(.07)), (r'\|Windshield', pane(.62)), (r'\|Glass', pane(.2)),
        (r'\|Rims', mat(None, .28, .75, 0, 0, 'body', True)), (r'\|Brake_rotor', metal(.35, .35)), (r'\|Caliper', mat((.01, .05, .3), .3, .1)), (r'\|Tire', rubber), (r'\|Silver', metal(.72, .14)), (r'\|Steel', metal(.5, .3)), (r'\|Carbon', carbon), (r'\|Vents', grille), (r'\|Logo', mat(None, .25, .3, 0, 0, 'body', True)), (r'\|exhaust', metal(.35, .25)), (r'\|Headlight', metal(.2, .3)), (r'\|Tail-light', metal(.4, .2)),
        (r'\|Interior_2', inside((.02, .06, .21))), (r'\|Interior_1$', inside((.05, .2, .62))), (r'\|seats', inside(None, .8, True)), (r'(Interior|Steering).*\|', inside()), (r'\|Interior', inside()), (r'\|Plastic', dark(.014, .55)), (r'.', dark())]),
}

def sampler(material):
    """Colour, roughness and metal of a textured material, read as arrays."""
    def image(name):
        for n in material.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                todo = [n.inputs[name]]
                while todo:
                    s = todo.pop()
                    for l in s.links:
                        if l.from_node.type == 'TEX_IMAGE': return l.from_node.image
                        todo += list(l.from_node.inputs)
    out = {}
    for key, name in (('color', 'Base Color'), ('mr', 'Roughness')):
        im = image(name)
        if im: a = np.empty(len(im.pixels), 'f4'); im.pixels.foreach_get(a); out[key] = a.reshape(im.size[1], im.size[0], -1)
    return out
def pick(a, uv): h, w = a.shape[:2]; return a[np.clip((uv[:, 1] % 1) * h, 0, h - 1).astype(int), np.clip((uv[:, 0] % 1) * w, 0, w - 1).astype(int)]
linear = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)

def load(cfg):
    """All triangles as soup: corners, normals, look per corner, and which rule they belong to."""
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, cfg['file'] + '.glb')); P, N, C, K, W = [], [], [], [], []; looks, images, seen = [], {}, {}
    deps = bpy.context.evaluated_depsgraph_get()
    for o in bpy.data.objects:
        if o.type != 'MESH' or o.name.startswith('Icosphere'): continue
        path, p = o.name, o.parent
        while p: path = p.name + '/' + path; p = p.parent
        e = o.evaluated_get(deps); me = e.to_mesh(); me.calc_loop_triangles(); t = len(me.loop_triangles)
        if not t: continue
        L = np.empty(t * 3, 'i4'); me.loop_triangles.foreach_get('loops', L); V = np.empty(t * 3, 'i4'); me.loop_triangles.foreach_get('vertices', V); m = np.empty(t, 'i4'); me.loop_triangles.foreach_get('material_index', m)
        co = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', co); no = np.empty(len(me.loops) * 3, 'f4'); me.corner_normals.foreach_get('vector', no); M = np.array(o.matrix_world); co = co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]; no = no.reshape(-1, 3) @ np.linalg.inv(M[:3, :3]); no /= np.linalg.norm(no, axis=1, keepdims=True) + 1e-9
        uv = np.zeros((len(me.loops), 2), 'f4')
        if me.uv_layers: a = np.empty(len(me.loops) * 2, 'f4'); me.uv_layers[0].data.foreach_get('uv', a); uv = a.reshape(-1, 2)
        for i in range(max(1, len(o.material_slots))):
            s = m == i
            if not s.any(): continue
            material = o.material_slots[i].material if o.material_slots else None; name = path + '|' + (material.name if material else ''); rule = next((r for x, r in cfg['rules'] if re.search(x, name)), dark())
            if rule is None: continue
            tri = np.repeat(s, 3); p3, n3, u3 = co[V[tri]], no[L[tri]], uv[L[tri]]; bs = next((n for n in material.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None) if material else None
            base = list(bs.inputs['Base Color'].default_value)[:3] if bs else [.5] * 3; lamp = rule == 'lampW'; rule = head if lamp else rule
            look = np.tile(np.array([*(rule['tint'] or base), rule['rough'] if rule['rough'] is not None else .5, rule['metal'] or 0, rule['glow'], 0], 'f4'), (len(p3), 1))
            if rule['sample'] and material:
                if material.name not in images: images[material.name] = sampler(material)
                im = images[material.name]; c = u3.reshape(-1, 3, 2).mean(1).repeat(3, 0); u = u3 + (c - u3) * .12
                if 'color' in im: look[:, :3] = linear(np.round(pick(im['color'], u)[:, :3] * 20) / 20)
                if 'mr' in im and rule['rough'] is None: r = pick(im['mr'], u); look[:, 3] = np.round(r[:, 1] * 8) / 8; look[:, 4] = np.round(r[:, 2] * 4) / 4
            kind = np.full(len(p3) // 3, rule['kind'] if isinstance(rule['kind'], int) else 0)
            if rule['kind'] == 'body': # the red of the picture is the paint
                f = look[:, :3].reshape(-1, 3, 3).mean(1); red = f[:, 0] > 4 * np.maximum(f[:, 1], .01); kind[red] = PAINT; a = red.repeat(3); look[a, :5] = (1, 1, 1, .3, .25); look[~a, 4] = np.minimum(look[~a, 4], .6); look[~a, 3] = np.maximum(look[~a, 3], .3)
            if rule['kind'] == 'wheel': f = look[:, :3].max(1); look[:, :3] = np.where((f > .12)[:, None], (.46, .47, .48), (.03, .03, .032)); look[:, 3] = .27; look[:, 4] = np.where(f > .12, .95, .2)
            tag = 'signal' if rule['kind'] == SIGNAL else 'lamp' if lamp else ''
            key = (rule['part'], tag, bool(re.search(cfg['wheel'], name)), bool(re.search(cfg['tire'], name)), re.sub(r'\.\d+$', '', material.name if material else ''))
            if key not in seen: seen[key] = len(looks); looks.append(key)
            P.append(p3); N.append(n3); C.append(look); K.append(kind); W.append(np.full(len(kind), seen[key]))
        e.to_mesh_clear()
    P, N, C, K, W = (np.concatenate(a) for a in (P, N, C, K, W)); turn = (lambda a: np.stack([-a[:, 0], a[:, 2], a[:, 1]], 1)) if cfg['turn'] == 'z' else (lambda a: np.stack([-a[:, 1], a[:, 2], -a[:, 0]], 1)) # Blender (x, -z, y) to the game's axes
    P, N = turn(P), turn(N); body = ~np.array([looks[w][2] for w in W]).repeat(3); k = cfg['length'] / np.ptp(P[body, 2]); P *= k
    tires = np.array([looks[w][3] for w in W]).repeat(3); P[:, 1] -= P[tires, 1].min(); P[:, 0] -= (P[tires, 0].max() + P[tires, 0].min()) / 2; P[:, 2] -= (P[body, 2].max() + P[body, 2].min()) / 2
    f = P.reshape(-1, 3, 3); face = np.cross(f[:, 1] - f[:, 0], f[:, 2] - f[:, 0]); area = np.linalg.norm(face, axis=1); keep = area > 1e-9; wrong = (face * N.reshape(-1, 3, 3).sum(1)).sum(1) < 0 # the winding follows the normals
    order = np.arange(len(P)).reshape(-1, 3); order[wrong] = order[wrong][:, ::-1]; order = order[keep].ravel(); P, N, C = P[order], N[order], C[order]; K, W = K[keep], W[keep]
    mid = P.reshape(-1, 3, 3).mean(1); tags = np.array([l[1] for l in looks])[W]; K = np.where(tags == 'signal', np.where(mid[:, 0] < 0, LEFT, RIGHT), K); back = (tags == 'lamp') & (mid[:, 2] > 0); K = np.where(tags == 'lamp', np.where(back, 0, HEAD), K)
    return P, N, C, K, W, looks, k

def sphere(n, low=-1): # directions spread evenly over a sphere, above a height
    i = np.arange(n) + .5; y = 1 - (1 - low) * i / n; r = np.sqrt(np.maximum(0, 1 - y * y)); a = math.pi * (1 + 5 ** .5) * i; return np.stack([r * np.cos(a), y, r * np.sin(a)], 1)
def tree(P): return BVHTree.FromPolygons([tuple(v) for v in P.tolist()], [(i, i + 1, i + 2) for i in range(0, len(P), 3)])

def visible(P, solid):
    """Triangles that a ray from outside reaches. Glass does not hide anything."""
    b = tree(P[solid.repeat(3)]); D = sphere(72, -.38); D = D[np.random.default_rng(3).permutation(len(D))]; dirs = [Vector(d) for d in D.tolist()]; T = P.reshape(-1, 3, 3); fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); big = np.linalg.norm(fn, axis=1); fn /= big[:, None] + 1e-12; c = T.mean(1); out = np.zeros(len(T), bool); cast = b.ray_cast
    for i in range(len(T)):
        n = fn[i]; pts = [c[i]] if big[i] < 4e-4 else [c[i], *(T[i] * .8 + c[i] * .2)]; side = D @ n
        for p in pts:
            for s in (1, -1):
                o = Vector(p + n * (s * .0012))
                for j, d in enumerate(dirs):
                    if side[j] * s > .05 and cast(o, d, 9)[0] is None: out[i] = True; break
                if out[i]: break
            if out[i]: break
    return out

def simplify(P, N, C, target, angle=32):
    """Fewer triangles by folding edges; corners keep their look. Fine as it is: the normals of the artist stay."""
    n = len(P) // 3
    if target >= n: return P, N, C
    me = bpy.data.meshes.new('x'); q, inv = np.unique(np.round(P * 12000).astype('i8'), axis=0, return_inverse=True); inv = inv.ravel(); f = inv.reshape(-1, 3); ok = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2]); f = f[ok]; me.from_pydata((q / 12000).tolist(), [], f.tolist())
    for name, a in (('a', C[:, :3]), ('b', C[:, 3:6])): l = me.attributes.new(name, 'FLOAT_COLOR', 'CORNER'); l.data.foreach_set('color', np.concatenate([a, np.ones((len(a), 1))], 1)[ok.repeat(3)].astype('f4').ravel())
    o = bpy.data.objects.new('x', me); bpy.context.scene.collection.objects.link(o); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = max(.002, target / max(1, len(f))); d.use_collapse_triangulate = True; e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); r = e.to_mesh(); r.set_sharp_from_angle(angle=math.radians(angle)); r.calc_loop_triangles(); t = len(r.loop_triangles)
    if not t: bpy.data.objects.remove(o); return P[:0], N[:0], C[:0]
    L = np.empty(t * 3, 'i4'); r.loop_triangles.foreach_get('loops', L); V = np.empty(t * 3, 'i4'); r.loop_triangles.foreach_get('vertices', V); co = np.empty(len(r.vertices) * 3, 'f4'); r.vertices.foreach_get('co', co); no = np.empty(len(r.loops) * 3, 'f4'); r.corner_normals.foreach_get('vector', no); cs = []
    for name in 'ab': a = np.empty(len(r.loops) * 4, 'f4'); r.attributes[name].data.foreach_get('color', a); cs.append(a.reshape(-1, 4)[L][:, :3])
    out = co.reshape(-1, 3)[V], no.reshape(-1, 3)[L], np.concatenate([*cs, np.zeros((len(L), 1))], 1); bpy.data.objects.remove(o); bpy.data.meshes.remove(me); return out

def shade(P, N, block, far):
    """How open each corner lies, 0 to 1."""
    b = tree(block); D = sphere(28); dirs = [Vector(d) for d in D.tolist()]; cast = b.ray_cast; key = np.round(np.concatenate([P * 500, N * 4], 1)).astype('i4'); u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); ao = np.empty(len(u))
    for k, i in enumerate(first):
        n = N[i]; w = D @ n; o = Vector(P[i] + n * .006); hit = total = 0
        for j, d in enumerate(dirs):
            if w[j] > .08:
                total += w[j]; h = cast(o, d, far)
                if h[0] is not None: hit += w[j] * (1 - h[3] / far) ** .5
        ao[k] = 1 - hit / max(total, 1e-6)
    return ao[inv.ravel()]

def pack(P, N, C, K):
    q = np.round(P * 8000).astype('<i2'); n = np.clip(np.round(N * 127), -127, 127).astype('i1'); t = np.clip(np.round(np.sqrt(np.clip(C[:, :3], 0, 1)) * 255), 0, 255).astype('u1'); m = np.clip(np.round(np.stack([C[:, 3], C[:, 4], C[:, 5], K.repeat(3) / 16], 1) * 255), 0, 255).astype('u1')
    rows = np.concatenate([q.astype('i4'), n.astype('i4') // 3 * 3, t.astype('i4') // 3 * 3, m.astype('i4')], 1); _, first, inv = np.unique(rows, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); order = np.empty(len(first), 'i8') # numbered in the order of first use: packs small and draws fast
    seen = np.full(len(first), -1, 'i8'); idx = np.empty(len(inv), 'i8'); c = 0
    for i, v in enumerate(inv.tolist()):
        if seen[v] < 0: seen[v] = c; order[c] = first[v]; c += 1
        idx[i] = seen[v]
    return dict(v=c, i=len(idx)), b''.join([q[order].tobytes(), n[order].tobytes(), t[order].tobytes(), m[order].tobytes()]), idx.astype('<u2' if c < 65536 else '<u4').tobytes()

def write(name, head, parts):
    H = dict(head, parts={}); blob = []
    for k, (P, N, C, K) in parts.items():
        if not len(P): continue
        H['parts'][k], v, i = pack(P, N, C, K); blob += [v, i]
    h = json.dumps(H, separators=(',', ':')).encode(); raw = b'HCAR' + len(h).to_bytes(4, 'little') + h + b''.join(blob); z = gzip.compress(raw, 9, mtime=0); open(os.path.join(OUT, name + '.car'), 'wb').write(z); print('   ', name, sum(p['i'] for p in H['parts'].values()) // 3, 'triangles', len(z) // 1024, 'KB', {k: p['i'] // 3 for k, p in H['parts'].items()})

def build(name):
    cfg = CARS[name]; t0 = time.time(); P, N, C, K, W, looks, scale = load(cfg); total = len(K); part = np.array([l[0] for l in looks])[W]; wheel = np.array([l[2] for l in looks])[W]; tire = np.array([l[3] for l in looks])[W]; mid = P.reshape(-1, 3, 3).mean(1)
    see = visible(P, part != 'glass'); print(name, 'scale %.4f' % scale, total, 'triangles,', int(see.sum()), 'can be seen, %.0f s' % (time.time() - t0))
    # wheels: the one on the right is kept for front and back, the game mirrors it
    wheels, spots, R = {}, [], []
    for key, front in (('front', True), ('rear', False)):
        own = wheel & (mid[:, 0] > 0) & ((mid[:, 2] < 0) == front); a = P[(own & tire).repeat(3)]; c = (a.max(0) + a.min(0)) / 2; _, v = np.linalg.eigh(np.cov((a - a.mean(0)).T)); ax = v[:, 0] * np.sign(v[0, 0]); z = np.cross(ax, (0, 1, 0)); z /= np.linalg.norm(z); y = np.cross(z, ax); B = np.stack([ax, y, z]); w = (a - c) @ B.T; off = (w.max(0) + w.min(0)) / 2; c = c + off @ B; r = float(np.ptp(w[:, 1]) / 2); s = own & see; p = (P[s.repeat(3)] - c) @ B.T; wheels[key] = [p, N[s.repeat(3)] @ B.T, C[s.repeat(3)], K[s], W[s]]; spots.append([round(float(c[0]), 4), round(float(-c[2]), 4)]); R.append(round(r, 4))
    rest = ~wheel & see; w0 = P[(~wheel & (K == PAINT) & (mid[:, 1] < .62 * P[:, 1].max())).repeat(3)]; lamp = lambda k, z: (lambda a: [round(float(np.abs(a[:, 0]).mean()), 3), round(float(a[:, 1].mean()), 3), round(float(-a[:, 2].max() if z else -a[:, 2].min()), 3)])(P[((K == k) & ~wheel & see).repeat(3)])
    head0 = dict(L=cfg['length'], W=round(float(2 * np.percentile(np.abs(w0[:, 0]), 99.5)), 3), H=round(float(P[:, 1].max()), 3), spots=spots, R=R, lamps=dict(head=lamp(HEAD, 0), tail=lamp(TAIL, 1)), triangles=total)
    def groups(sel): return [(w, sel & (W == w)) for w in np.unique(W[sel])]
    def level(budget, wheels_at, opaque=False):
        """One level: every material gets a fair share of the triangles, lamps, paint and glass first."""
        out = {k: [] for k in ('body', 'inside', 'glass', 'front', 'rear')}; g = groups(rest); share = lambda w, n: n ** .62 * (2.6 if (K[(W == w) & rest] == PAINT).any() else 1.5 if looks[w][0] == 'glass' or looks[w][1] else .6 if looks[w][0] == 'inside' else 1); s = [share(w, int(m.sum())) for w, m in g]; left = budget - 2 * wheels_at; get = {}
        todo = list(range(len(g)))
        while todo: # who needs less than its share leaves the rest to the others
            k = left / sum(s[i] for i in todo); small = [i for i in todo if g[i][1].sum() <= s[i] * k]
            if not small:
                for i in todo: get[i] = int(s[i] * k)
                break
            for i in small: get[i] = int(g[i][1].sum()); left -= get[i]; todo.remove(i)
        for i, (w, m) in enumerate(g):
            for kind in np.unique(K[m]): mm = m & (K == kind); q = mm.repeat(3); r = simplify(P[q], N[q], C[q], int(get[i] * mm.sum() / m.sum()) + 2); out[looks[w][0]].append((*r, np.full(len(r[0]) // 3, kind)))
        for key in wheels:
            p, n, c, k, ww = wheels[key]; u = np.unique(ww); cnt = [int((ww == w).sum()) for w in u]; sh = [x ** .7 for x in cnt]
            for w, x, y in zip(u, cnt, sh): q = (ww == w).repeat(3); r = simplify(p[q], n[q], c[q], int(wheels_at * y / sum(sh)) + 2, 40); out[key].append((*r, np.full(len(r[0]) // 3, k[ww == w][0])))
        out = {k: [np.concatenate(a) for a in zip(*v)] if v else [P[:0], N[:0], C[:0], K[:0]] for k, v in out.items()}
        solid = np.concatenate([out['body'][0], out['inside'][0], *[np.concatenate([out[k][0] * (s, 1, 1) + (s * spots[i][0], R[i], -spots[i][1]) for s in (1, -1)]) for i, k in enumerate(('front', 'rear'))]])
        for k in ('body', 'inside'):
            if len(out[k][0]): a = shade(out[k][0], out[k][1], solid, .42); pt = out[k][3].repeat(3); a = np.where(pt == PAINT, .35 + .65 * a, np.where((pt >= TAIL) & (pt <= RIGHT), 1, .12 + .88 * a)); out[k][2][:, :3] *= a[:, None]
        for k in ('front', 'rear'): a = shade(out[k][0], out[k][1], out[k][0], .2); out[k][2][:, :3] *= (.25 + .75 * a)[:, None]
        if opaque: # traffic: one piece, dark glass, nothing inside. The axle of each wheel comes from the header
            g = out.pop('glass'); g[2][:, 5] = 1; i = out.pop('inside'); out['body'] = [np.concatenate(a) for a in zip(out['body'], g)]
        return out
    write(name + '-hd', head0, level(cfg['hd'], min(9000, cfg['hd'] // 9))); write(name, head0, level(cfg['mid'], min(1500, cfg['mid'] // 10)))
    for i, n in enumerate(cfg.get('traffic', ())): write(f'{name}-t{i}', head0, level(n, (300, 48)[i], True))
    print('   ', json.dumps(head0), '%.0f s' % (time.time() - t0))

if __name__ == '__main__':
    for n in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []) or CARS: build(n)
