"""Builds every pack-opening model. Run from the repository folder:

    blender --background --factory-startup --python models/source/build_packs.py

Writes models/pack-0.glb ... pack-5.glb (one per rarity) and models/card-0.glb ... card-5.glb.
Each loose part is its own object with its origin at its centre, so the website can move it on its own.
Material names (front, back, inside, metal, trim, gem) are replaced by the website; see cinematic/packs.js.
"""
import bpy, bmesh, math, os, random
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
W, H = 1.05, 1.5  # half width and half height of a pack


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return {n: bpy.data.materials.new(n) for n in ('front', 'back', 'inside', 'metal', 'trim', 'gem')}


def smooth(a, b, x):
    k = max(0, min(1, (x - a) / (b - a)))
    return k * k * (3 - 2 * k)


def surface(u, v, side):
    """Foil pouch: flat seals at both ends, a filled belly between them, small creases. u is -1..1, v is 0..1."""
    full = smooth(.05, .2, v) * smooth(.95, .8, v)
    belly = max(0, 1 - abs(u) ** 2.4) ** .7
    crease = (math.sin(u * 9 + v * 31) * math.sin(v * 17 - u * 5) * .016 + math.sin(u * 27 - v * 13) * .005) * full * belly
    z = side * (.27 * full * belly + .016 * (1 - abs(u) ** 8)) + crease
    saw = abs((u * 11 + 100) % 1 - .5) * .05 if v < .002 or v > .998 else 0
    return Vector((u * W * (1 - .035 * full), -z, (v - .5) * 2 * H - (-1 if v < .5 else 1) * saw))


def patch(bm, side, u0, u1, v0, v1, nx, ny):
    """Grid between two edges. u0/u1 may depend on v, and v0/v1 on u, which gives clean torn edges."""
    uv = bm.loops.layers.uv.verify()
    rows = []
    for j in range(ny + 1):
        row = []
        for i in range(nx + 1):
            s, t = i / nx, j / ny
            u = u0(t) + (u1(t) - u0(t)) * s
            v = v0(u) + (v1(u) - v0(u)) * t
            row.append((bm.verts.new(surface(u, v, side)), u, v))
        rows.append(row)
    for j in range(ny):
        for i in range(nx):
            q = [rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]]
            if side < 0:
                q.reverse()
            f = bm.faces.new([p[0] for p in q])
            f.material_index = 0 if side > 0 else 1
            f.smooth = True
            for loop, (_, u, v) in zip(f.loops, q):
                loop[uv].uv = ((u + 1) / 2 if side > 0 else (1 - u) / 2, v)


def finish(name, bm, mats, slots, thick=0, weld=True, bevel=0, sharp=40, origin=None):
    if weld:
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0008)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for s in slots:
        me.materials.append(mats[s])
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    if thick:
        m = ob.modifiers.new('thick', 'SOLIDIFY')
        m.thickness, m.offset, m.material_offset, m.material_offset_rim = thick, -1, 2, 2
    if bevel:
        m = ob.modifiers.new('bevel', 'BEVEL')
        m.width, m.segments, m.limit_method, m.angle_limit = bevel, 2, 'ANGLE', math.radians(35)
    if thick or bevel:
        dg = bpy.context.evaluated_depsgraph_get()
        me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        ob.modifiers.clear()
        ob.data = me2
    ob.data.name = name
    if sharp:
        for p in ob.data.polygons:
            p.use_smooth = True
        ob.data.set_sharp_from_angle(angle=math.radians(sharp))
    c = Vector(origin) if origin else sum((Vector(b) for b in ob.bound_box), Vector()) / 8
    for v in ob.data.vertices:
        v.co -= c
    ob.location = c
    return ob


FOIL = ('front', 'back', 'inside', 'inside')
const = lambda k: (lambda _: k)
tear = lambda u: .845 + .009 * math.sin(u * 23) + .006 * math.sin(u * 61 + 1)


def pouch(name, mats, u0, u1, v0, v1, nx, ny, thick=.014, origin=None):
    bm = bmesh.new()
    for side in (1, -1):
        patch(bm, side, u0, u1, v0, v1, nx, ny)
    return finish(name, bm, mats, FOIL, thick, origin=origin)


def whole(sides=(1, -1), nx=34, ny=46):
    bm = bmesh.new()
    for side in sides:
        patch(bm, side, const(-1), const(1), const(0), const(1), nx, ny)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0008)
    return bm


def cut(bm, point, normal):
    """Keeps the half of the mesh on the far side from the normal."""
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-5, plane_co=point, plane_no=normal, clear_outer=True)


def box(bm, x, y, z, w, d, h, mat=0):
    """Box centred at x,y,z. UVs are projected from the front so artwork runs across parts."""
    r = bmesh.ops.create_cube(bm, size=1)
    for v in r['verts']:
        v.co = Vector((v.co.x * w + x, v.co.y * d + y, v.co.z * h + z))
    for f in {f for v in r['verts'] for f in v.link_faces}:
        f.material_index = mat


def project(bm, only=None):
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for l in f.loops:
            l[uv].uv = ((l.vert.co.x / W + 1) / 2, (l.vert.co.z / H + 1) / 2)


def gem(name, mats, r, depth, at, n=6, slot='gem'):
    bm = bmesh.new()
    ring = [bm.verts.new((math.cos(a) * r, 0, math.sin(a) * r)) for a in (i / n * math.tau + math.pi / 2 for i in range(n))]
    top = [bm.verts.new((v.co.x * .55, -depth, v.co.z * .55)) for v in ring]
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((ring[i], ring[j], top[j], top[i]))
    bm.faces.new(top)
    bm.faces.new(ring[::-1])
    bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(at))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return finish(name, bm, mats, (slot,), sharp=10)


def torus(name, mats, R, r, slot='metal', n=96, m=8, notch=0):
    bm = bmesh.new()
    rows = []
    for i in range(n):
        a = i / n * math.tau
        k = r * (1 + notch * (1 if (i // 4) % 2 else 0))
        rows.append([bm.verts.new((math.cos(a) * (R + math.cos(b) * k), math.sin(b) * k * 1.7, math.sin(a) * (R + math.cos(b) * k))) for b in (q / m * math.tau for q in range(m))])
    for i in range(n):
        for q in range(m):
            bm.faces.new((rows[i][q], rows[i][(q + 1) % m], rows[(i + 1) % n][(q + 1) % m], rows[(i + 1) % n][q]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return finish(name, bm, mats, (slot,), sharp=30)


def save(name):
    path = os.path.abspath(os.path.join(OUT, name + '.glb'))
    tris = sum(len(p.vertices) - 2 for o in bpy.data.objects for p in o.data.polygons)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_yup=True, export_apply=True, export_animations=False)
    print('MODEL', name, len(bpy.data.objects), 'parts', tris, 'triangles', os.path.getsize(path) // 1024, 'KB')


# 0 Common: one strip tears off the top
m = reset()
pouch('body', m, const(-1), const(1), const(0), tear, 34, 42)
pouch('strip', m, const(-1), const(1), tear, const(1), 34, 10)
save('pack-0')

# 1 Uncommon: the top bursts into two strips from the middle
m = reset()
mid = lambda t: .06 * math.sin(t * 9)
pouch('body', m, const(-1), const(1), const(0), tear, 34, 42)
pouch('strip_l', m, const(-1), mid, tear, const(1), 18, 10)
pouch('strip_r', m, mid, const(1), tear, const(1), 18, 10)
save('pack-1')

# 2 Rare: a jagged crack down the middle, two halves that open like doors (origins on the outer edges)
m = reset()
crack = lambda t: .1 * (abs((t * 5) % 1 - .5) * 4 - 1) + .03 * math.sin(t * 40)
pouch('door_l', m, const(-1), crack, const(0), const(1), 20, 50, .02, origin=(-W, 0, 0))
pouch('door_r', m, crack, const(1), const(0), const(1), 20, 50, .02, origin=(W, 0, 0))
save('pack-2')

# 3 Epic: seven diagonal slices
m = reset()
n = Vector((.55, 0, 1)).normalized()
levels = [-1.15, -.68, -.26, .14, .55, 1.02]
for i in range(len(levels) + 1):
    bm = whole()
    if i < len(levels):
        cut(bm, n * levels[i], n)
    if i:
        cut(bm, n * levels[i - 1], -n)
    finish(f'slice_{i}', bm, m, FOIL, .02)
save('pack-3')

# 4 Legendary: a hinged golden case with a lock, not a foil pouch
m = reset()
bm = bmesh.new()  # tray: back plate and three walls
box(bm, 0, .22, -.12, 2.1, .06, 2.7)
box(bm, -1.02, 0, -.12, .07, .44, 2.7)
box(bm, 1.02, 0, -.12, .07, .44, 2.7)
box(bm, 0, 0, -1.45, 2.1, .44, .08)
finish('tray', bm, m, ('metal',), weld=False, bevel=.018, origin=(0, 0, 0))
bm = bmesh.new()  # lid, hinged along the back edge
box(bm, 0, 0, 1.36, 2.16, .52, .24)
box(bm, 0, 0, 1.52, 1.5, .4, .1)
box(bm, 0, 0, 1.6, .7, .3, .08)
finish('lid', bm, m, ('metal',), weld=False, bevel=.03, origin=(0, .24, 1.25))
for name, s in (('door_l', -1), ('door_r', 1)):
    bm = bmesh.new()
    box(bm, s * .505, -.25, -.12, 1.0, .06, 2.7)
    project(bm)
    bm.normal_update()
    for f in bm.faces:  # artwork on the outside, plain metal on the inside
        f.material_index = 1 if f.normal.y > .5 else 0
    finish(name, bm, m, ('front', 'metal'), weld=False, bevel=.014, origin=(s * 1.02, -.22, -.12))
    bm = bmesh.new()  # raised trim that swings with the door
    box(bm, s * .505, -.295, 1.17, 1.0, .05, .09)
    box(bm, s * .505, -.295, -1.41, 1.0, .05, .09)
    box(bm, s * .97, -.295, -.12, .09, .05, 2.7)
    for z in (-1.3, 1.06):
        box(bm, s * .84, -.31, z, .22, .05, .22)
    finish('trim' + name[4:], bm, m, ('trim',), weld=False, bevel=.014, origin=(s * 1.02, -.22, -.12))
torus('lock', m, .27, .05, 'trim', 48, 8, .35).location = (0, -.33, -.12)
gem('lock_gem', m, .19, .12, (0, -.32, -.12), 8)
save('pack-4')

# 5 ARCADIUM: thick crystal shards held together inside three spinning rings
m = reset()
random.seed(5)
seeds = [Vector((x * .68 + random.uniform(-.2, .2), 0, z * .62 + random.uniform(-.2, .2) + (.3 if x == 0 else 0))) for x in (-1, 0, 1) for z in (-2, -1, 0, 1, 2)]
k = 0
for side in (1, -1):
    pts = seeds if side > 0 else seeds[::2]
    for a in pts:
        bm = whole((side,), 26, 36)
        for b in pts:
            if a is not b:
                cut(bm, (a + b) / 2, (b - a).normalized())
        if bm.faces:
            finish(f'shard_{k}', bm, m, FOIL, .06)
            k += 1
        else:
            bm.free()
torus('ring_0', m, 2.05, .035, 'metal', 160, 10)
torus('ring_1', m, 2.3, .03, 'trim', 160, 10)
torus('ring_2', m, 2.55, .025, 'metal', 160, 10)
save('pack-5')

# Collectible card: a slab with real thickness and one raised frame per rarity
CW, CH, CR = .75, 1.05, .09


def outline(grow, shape, count=240):
    """Rounded rectangle walked point by point; shape(s, corner) pushes the edge outward."""
    pts = []
    w, h, r = CW + grow, CH + grow, CR + max(0, grow)
    total = 4 * (w - r) + 4 * (h - r) + math.tau * r
    for i in range(count):
        s = i / count * total
        for length, start, step, a0 in ((2 * (h - r), (w, -(h - r)), (0, 1), 0), (2 * (w - r), (w - r, h), (-1, 0), math.pi / 2), (2 * (h - r), (-w, h - r), (0, -1), math.pi), (2 * (w - r), (-(w - r), -h), (1, 0), 1.5 * math.pi)):
            if s < length:
                p, nrm = (start[0] + step[0] * s, start[1] + step[1] * s), (math.cos(a0), math.sin(a0))
                break
            s -= length
            if s < math.pi / 2 * r:
                a = a0 + s / r
                cx = {0: (w - r, h - r), 1: (-(w - r), h - r), 2: (-(w - r), -(h - r)), 3: (w - r, -(h - r))}[round(a0 / (math.pi / 2))]
                nrm = (math.cos(a), math.sin(a))
                p = (cx[0] + nrm[0] * r, cx[1] + nrm[1] * r)
                break
            s -= math.pi / 2 * r
        d = shape(p[0], p[1])
        pts.append((p[0] + nrm[0] * d, p[1] + nrm[1] * d))
    return pts


def frame(name, mats, inner, outer, shape, depth, bevel, slot='trim'):
    bm = bmesh.new()
    a, b = outline(inner, lambda x, z: 0), outline(outer, shape)
    rings = [[bm.verts.new((x, y, z)) for x, z in ring] for ring, y in ((a, -depth), (b, -depth), (b, depth), (a, depth))]
    n = len(a)
    for q in range(4):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((rings[q][i], rings[q][j], rings[(q + 1) % 4][j], rings[(q + 1) % 4][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return finish(name, bm, mats, (slot,), weld=False, bevel=bevel, origin=(0, 0, 0))


def slab(m):
    bm = bmesh.new()
    pts = outline(0, lambda x, z: 0, 96)
    f, b = [bm.verts.new((x, -.022, z)) for x, z in pts], [bm.verts.new((x, .022, z)) for x, z in pts]
    bm.faces.new(f).material_index = 0
    bm.faces.new(b[::-1]).material_index = 1
    for i in range(len(pts)):
        j = (i + 1) % len(pts)
        bm.faces.new((f[j], f[i], b[i], b[j])).material_index = 2
    uv = bm.loops.layers.uv.verify()
    for face in bm.faces:
        for l in face.loops:
            x = (l.vert.co.x / CW + 1) / 2
            l[uv].uv = (1 - x if face.material_index == 1 else x, (l.vert.co.z / CH + 1) / 2)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    finish('slab', bm, m, ('front', 'back', 'trim'), weld=False, origin=(0, 0, 0))


corner = lambda x, z: max(0, 1 - math.hypot(CW - abs(x), CH - abs(z)) / .42)
FRAMES = [  # inner edge, outer edge, outline, half depth, bevel, material
    (-.03, .012, lambda x, z: 0, .034, .008, 'trim'),
    (-.035, .02, lambda x, z: .03 * abs(math.sin(z * 9 + x * 9)) + .05 * corner(x, z), .04, .012, 'trim'),
    (-.035, .03, lambda x, z: .075 * (abs(((x * 2.2 + z * 1.6) % 1) - .5) < .22) * .5 + .05 * (corner(x, z) > .45), .045, .012, 'trim'),
    (-.04, .03, lambda x, z: .11 * max(0, 1 - abs(((z * 1.9 + (.5 if x > 0 else 0)) % 1) - .5) * 5) + .08 * corner(x, z) ** 2, .045, .01, 'trim'),
    (-.045, .05, lambda x, z: .06 * (corner(x, z) > .3) + .16 * max(0, 1 - abs(x) * 4) * (abs(z) > CH) + .05 * max(0, 1 - abs(z) * 5) * (abs(x) > CW), .06, .016, 'trim'),
    (-.045, .05, lambda x, z: .2 * corner(x, z) ** 1.6 + .13 * max(0, 1 - abs(x) * 3) * (abs(z) > CH) + .05 * abs(math.sin(z * 12)) * (abs(x) > CW), .055, .014, 'metal'),
]
GEMS = {4: ((0, 1.11), (0, -1.11)), 5: ((.86, 1.16), (-.86, 1.16), (.86, -1.16), (-.86, -1.16), (0, 1.17), (0, -1.17))}
for i, (inner, outer, shape, depth, bevel, mat) in enumerate(FRAMES):
    m = reset()
    slab(m)
    frame('frame', m, inner, outer, shape, depth, bevel, mat)
    if i == 5:
        frame('halo', m, .0, .02, lambda x, z: 0, .075, .008)
    for k, (x, z) in enumerate(GEMS.get(i, ())):
        gem(f'gem_{k}', m, .07, .11, (x, 0, z), 6 if i == 4 else 4)
    save(f'card-{i}')
