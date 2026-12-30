# Builds the third golfer (a trial) from Mixamo's "Brian", dressed for golf, with the captured Mixamo swings on him:
#   models/golfer_brian.glb       the character + full swing      models/golfer_brian_putt.glb  putting stroke only
# His own body, face, polo and trousers; the shirt's tag is taken off, the shirt tucked in, the jeans cut to a taper and
# plain, and our own shoes, belt and glove put on (tools/golf_outfit.py). His one 4096 picture is cut up small.
# Reads models/mixamo/Standard Walk (1).fbx (git-ignored: any Mixamo download of him "with skin" does), keeping a quicker copy
# of it in assets/raw/brian. Another character made the same way (one picture, separate clothes) needs only the numbers below.
#   "/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b -P tools/brian_golfer.py [-- preview.png]
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from golfer_kit import *

FBX = 'Standard Walk (1).fbx'
RAW = os.path.join(ROOT, 'assets', 'raw', 'brian')
wear.BELT = (0.962, 0.995)
wear.SOLE = 0.026  # (plain shoes on a good thick sole)
# how wide each trouser leg is, against how it came, at each height: (height, k)
TAPER = [(0.06, 0.91), (0.16, 0.91), (0.32, 0.92), (0.50, 0.95), (0.66, 0.98), (0.82, 1.0)]


def cache():
    os.makedirs(RAW, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=os.path.join(SRC, FBX))
    for im in list(bpy.data.images):
        k = {'file1': 'color', 'file3': 'normal'}.get(im.name)
        if k and im.size[0]:
            a = np.empty(im.size[0] * im.size[1] * 4, np.float32)
            im.pixels.foreach_get(a)
            np.save(os.path.join(RAW, k + '.npy'), (np.clip(a.reshape(im.size[1], im.size[0], 4)[..., :3], 0, 1) * 255 + 0.5).astype(np.uint8))
    for im in list(bpy.data.images):
        bpy.data.images.remove(im)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(RAW, 'brian.blend'))


if not os.path.exists(os.path.join(RAW, 'brian.blend')):
    cache()
bpy.ops.wm.open_mainfile(filepath=os.path.join(RAW, 'brian.blend'))
sc = bpy.context.scene
sc.render.fps = 30
arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
arm.data.pose_position = 'REST'
bpy.context.view_layer.update()
short = lambda n: n.split(':')[-1]
H = {short(b.name): arm.matrix_world @ b.head_local for b in arm.data.bones}


def part(name):
    """One of his meshes, in metres where it stands, its weights by our names."""
    o = next(o for o in bpy.data.objects if o.type == 'MESH' and o.name.endswith(name))
    W = []
    names = [short(g.name) for g in o.vertex_groups]
    for v in o.data.vertices:
        d = {}
        for g in v.groups:
            n = names[g.group].replace('LeftToe_End', 'LeftToeBase').replace('RightToe_End', 'RightToeBase').replace('HeadTop_End', 'Head')
            if n[-1:] == '4':
                n = n[:-1] + '3'
            d[n] = d.get(n, 0) + g.weight
        W.append(d)
    mw = o.matrix_world.copy()
    o.parent = None
    for m in list(o.modifiers):
        o.modifiers.remove(m)
    o.data.transform(mw)
    o.matrix_world = Matrix.Identity(4)
    if o.data.shape_keys:
        o.shape_key_clear()
    set_weights(o, W)
    weld(o)
    smooth(o)
    return o


body, shirt, slacks, shoes = part('Body'), part('Shirt'), part('Pants'), part('Sneakers')
bpy.data.objects.remove(next(o for o in bpy.data.objects if o.name.endswith('Eyelashes')), do_unlink=True)

# the forearm turns gradually towards the hand (the game turns this extra bone half as far as the hand)
for S in ('Left', 'Right'):
    H[S + 'ForeArmTwist'] = H[S + 'ForeArm'].lerp(H[S + 'Hand'], 0.5)


def twisty(o):
    W = get_weights(o)
    for v, d in zip(o.data.vertices, W):
        for S in ('Left', 'Right'):
            w = d.get(S + 'ForeArm', 0)
            if w:
                a, b = H[S + 'ForeArm'], H[S + 'Hand']
                t = wear.sm(((v.co - a).dot(b - a) / (b - a).length_squared - 0.12) / 0.72)
                d[S + 'ForeArm'], d[S + 'ForeArmTwist'] = w * (1 - t), w * t
    set_weights(o, W)


twisty(body)

# ── Shoes ── plain ones like Version 3's, on a last a little inside the trainers he came in, which they take the place of
last = wear.copy(shoes, 'Last')
for sx in (1, -1):
    vs = [v for v in last.data.vertices if v.co.x * sx > 0]
    mx, my = (sum(v.co[i] for v in vs) / len(vs) for i in (0, 1))
    lo, hi = min(v.co.y for v in vs), max(v.co.y for v in vs)
    print('TRAINER', round(hi - lo, 3), 'long', round(max(v.co.x for v in vs) - min(v.co.x for v in vs), 3), 'wide', round(max(v.co.z for v in vs), 3), 'high')
    for v in vs:
        v.co.x, v.co.y = mx + (v.co.x - mx) * 0.93, my + (v.co.y - my) * (1 - 0.034 / (hi - lo))
made = [wear.shoe(last, S, H[S + 'Foot'], H[S + 'ToeBase']) for S in ('Left', 'Right')]
for o in (last, shoes):
    bpy.data.objects.remove(o, do_unlink=True)
frames = [m[3] for m in made]
shoes, soles, laces = (wear.join([m[i] for m in made], n) for i, n in enumerate(('Shoes', 'Soles', 'Laces')))
for o in (shoes, soles, laces):
    out = []
    for v in o.data.vertices:
        v.co.z += wear.SOLE
        S = 'Left' if v.co.x > 0 else 'Right'
        fr = frames[S == 'Right']
        t = wear.sm(((v.co.dot(fr['d']) - fr['heel']) / fr['L'] - 0.60) / 0.16)  # (a shoe only bends at the ball of the foot)
        out.append({S + 'Foot': 1 - t, S + 'ToeBase': t})
    set_weights(o, out)
    smooth(o)

# ── The picture, cut up ──
COLOR = np.load(os.path.join(RAW, 'color.npy')).astype(np.float32) / 255
NORMAL = np.load(os.path.join(RAW, 'normal.npy')).astype(np.float32) / 255


def shrink(a, k):
    return a.reshape(a.shape[0] // k, k, a.shape[1] // k, k, 3).mean((1, 3)) if k > 1 else a


def repack(o, sizes, margin=0.006):
    """His piece of the big picture, on a small one of its own: its patches only slid and scaled (never turned, so the bumps stay right).
    Returns the pictures asked for: [(source, size)]."""
    me = o.data
    old = me.uv_layers.active
    old.name = 'from'
    src = np.array([l.uv[:] for l in old.data], np.float32)
    new = me.uv_layers.new(name='UVMap')
    me.uv_layers.active = new
    for x in bpy.context.selected_objects:
        x.select_set(False)
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=False, scale=True, margin=margin, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    me = o.data
    uv = np.array([l.uv[:] for l in me.uv_layers['UVMap'].data], np.float32)
    me.calc_loop_triangles()
    L = np.array([t.loops[:] for t in me.loop_triangles])
    # how much smaller it's become: which size of the source to read
    area = lambda q: np.abs((q[:, 1, 0] - q[:, 0, 0]) * (q[:, 2, 1] - q[:, 0, 1]) - (q[:, 2, 0] - q[:, 0, 0]) * (q[:, 1, 1] - q[:, 0, 1])).sum()
    grew = math.sqrt(area(uv[L]) / area(src[L]))
    out = []
    for a, size in sizes:
        at = np.zeros((size, size, 2), np.float32)
        hit = np.zeros((size, size), bool)
        for tri in L:
            q, s = uv[tri] * size, src[tri]
            x0, y0 = np.maximum(np.floor(q.min(0)).astype(int) - 2, 0)
            x1, y1 = np.minimum(np.ceil(q.max(0)).astype(int) + 2, size - 1)
            gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
            (ax, ay), (bx, by), (cx, cy) = q
            d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
            if abs(d) < 1e-9 or gx.size == 0:
                continue
            u = ((by - cy) * (gx - cx) + (cx - bx) * (gy - cy)) / d
            v = ((cy - ay) * (gx - cx) + (ax - cx) * (gy - cy)) / d
            w = 1 - u - v
            px = 2.2 * max(np.hypot(*(q[0] - q[1])), np.hypot(*(q[1] - q[2])), np.hypot(*(q[2] - q[0]))) / abs(d)
            core = (u >= 0) & (v >= 0) & (w >= 0)
            near = (u >= -px) & (v >= -px) & (w >= -px)
            sub, sh = at[y0:y1 + 1, x0:x1 + 1], hit[y0:y1 + 1, x0:x1 + 1]
            use = core | (near & ~sh)
            p = u[..., None] * s[0] + v[..., None] * s[1] + w[..., None] * s[2]
            sub[use] = p[use]
            sh |= use
        k = 1
        while k < 16 and a.shape[0] / (k * 2) >= size * grew:
            k *= 2
        m = shrink(a, k)
        n = m.shape[0]
        fx, fy = np.clip(at[..., 0] * n - 0.5, 0, n - 1.001), np.clip(at[..., 1] * n - 0.5, 0, n - 1.001)
        ix, iy = fx.astype(int), fy.astype(int)
        fx, fy = (fx - ix)[..., None], (fy - iy)[..., None]
        r = (m[iy, ix] * (1 - fx) + m[iy, ix + 1] * fx) * (1 - fy) + (m[iy + 1, ix] * (1 - fx) + m[iy + 1, ix + 1] * fx) * fy
        r[~hit] = r[hit].mean(0)
        out.append(r)
    me.uv_layers.remove(me.uv_layers['from'])
    size3 = sum(p.area for p in me.polygons)
    print('REPACK', round(math.sqrt(2 * size3 / area(uv[L])), 2), 'm across', o.name, 'texture scale', round(grew, 2))
    return out


def split(o, name, test):
    """Those of its faces that pass (given their middle on the model and on the picture), as a mesh of their own."""
    uv = o.data.uv_layers.active.data
    want = set()
    for p in o.data.polygons:
        q = [uv[l].uv for l in p.loop_indices]
        if test(p.center, sum((c.x for c in q)) / len(q), sum((c.y for c in q)) / len(q)):
            want.add(p.index)
    n = wear.copy(o, name)

    def drop(out):
        def fn(bm, b):
            bm.faces.ensure_lookup_table()
            b.ops.delete(bm, geom=[f for f in bm.faces if (f.index in want) == out], context='FACES')
        return fn
    edit(n, drop(False))
    edit(o, drop(True))
    return n


# ── His parts ──
# (the eyes are the two balls at the top of the picture)
eyes = split(body, 'Eyes', lambda c, u, v: 0.33 < u < 0.52 and v > 0.90 and c.z > 1.6 and c.y < 0 and abs(c.x) < 0.06)
head = split(body, 'Head', lambda c, u, v: c.z > 1.40 and abs(c.x) < 0.2)
print('EYES', len(eyes.data.vertices), 'HEAD', len(head.data.vertices), 'SKIN', len(body.data.vertices))
full = wear.copy(body, 'Full')  # (his arms and hands as they are, to cut the glove from)
W = get_weights(full)

# ── Slacks: a taper from the knee down, no denim ──
KNEE = {S: H[S + 'Leg'] for S in ('Left', 'Right')}


def leg_axis(c):
    S = 'Left' if c.x > 0 else 'Right'
    a, k, f = H[S + 'UpLeg'], H[S + 'Leg'], H[S + 'Foot']
    return a.lerp(k, (a.z - c.z) / (a.z - k.z)) if c.z > k.z else k.lerp(f, (k.z - c.z) / (k.z - f.z))


rings = {}
for v in slacks.data.vertices:  # (about the middle of the cloth at that height, not the bone)
    if v.co.z < 0.86:
        rings.setdefault(('L' if v.co.x > 0 else 'R', int(v.co.z / 0.03)), []).append(v.co.copy())
mid = {k: ((min(c.x for c in q) + max(c.x for c in q)) / 2, (min(c.y for c in q) + max(c.y for c in q)) / 2) for k, q in rings.items()}


def middle(c):
    s = 'L' if c.x > 0 else 'R'
    z = c.z / 0.03 - 0.5
    i = math.floor(z)
    a = mid.get((s, i)) or mid.get((s, i + 1))
    b = mid.get((s, i + 1)) or a
    a = a or b
    return wear.lerp(a[0], b[0], z - i), wear.lerp(a[1], b[1], z - i)


moved = {}
for v in slacks.data.vertices:
    if v.co.z < 0.82:
        k = wear.table(TAPER, v.co.z)[0]
        x, y = middle(v.co)
        moved[v.index] = Vector((x + (v.co.x - x) * k, y + (v.co.y - y) * k, v.co.z))
for i, p in moved.items():
    slacks.data.vertices[i].co = p
# denim's tight little puckers eased out, so they hang like slacks
wear.apply(slacks, 'SMOOTH', factor=0.5, iterations=3)
smooth(slacks)

# ── Tucked in, belt on ──
belt, buckle, loops = wear.belt(slacks)
wear.tuck(shirt, slacks)
for v in shirt.data.vertices:  # (its tail well inside the waistband)
    if v.co.z < wear.BELT[1] + 0.004:
        d = Vector((v.co.x, v.co.y + 0.02, 0)).normalized()
        v.co -= d * 0.006
edit(slacks, lambda bm, b: b.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, wear.BELT[1] - 0.004), plane_no=(0, 0, 1), clear_outer=True))
smooth(shirt)
bpy.data.objects.remove(loops, do_unlink=True)


def by_waist(o, lo, hi, up):
    out = []
    for v, d in zip(o.data.vertices, get_weights(o)):
        t = wear.sm((v.co.z - lo) / (hi - lo))
        t = t if up else 1 - t
        s = wear.sm((v.co.z - 0.94) / 0.15)
        e = {n: x * (1 - t) for n, x in d.items()}
        e['Hips'] = e.get('Hips', 0) + t * (1 - s)
        e['Spine'] = e.get('Spine', 0) + t * s
        out.append(e)
    set_weights(o, out)


for o in (belt, buckle):
    set_weights(o, [{'Hips': 1.0}] * len(o.data.vertices))
    by_waist(o, 0.4, 0.5, True)
by_waist(shirt, 1.02, 1.10, False)
by_waist(slacks, 0.86, 0.94, True)

# ── Glove ── (his hats and hair are made by tools/headwear.py)
glove, g_ax, g_cut = wear.glove(full, W, H['LeftHand'], H['LeftForeArm'], H['LeftHandMiddle1'])
transfer_weights(glove, full, W, 1)
bpy.data.objects.remove(full, do_unlink=True)

# ── Skin that can't be seen ──
hide_covered(body, [shirt, slacks, shoes, glove], margin=lambda c: 0.03 if c.x < H['LeftHand'].x - 0.05 else 0.012,
             sure=lambda c: c.z < 0.9, never=lambda c: 0.55 < c.x < H['LeftHand'].x + 0.035)
hide_covered(head, [shirt], margin=lambda c: 0.03, never=lambda c: c.z > 1.56)


# (lighter to draw: nobody can tell)
for o, k in ((shirt, 0.62), (slacks, 0.66), (head, 0.70), (eyes, 0.40)):
    decimate(o, k)
    smooth(o)

# ── Pictures ──
face, face_n = repack(head, [(COLOR, 1024), (NORMAL, 1024)])
pos, hit = wear.position_map(head, 1024)
x, y, z = pos[..., 0], pos[..., 1], pos[..., 2]
material(head, 'face', image('face', face), image('face_n', face_n, data=True), 0.55)
skin, skin_n = repack(body, [(COLOR, 1024), (NORMAL, 512)])
hit_s = wear.position_map(body, 1024)[1]
# his arms are a good deal pinker than his face: most of the way to its tone
cheek = hit & (z > 1.60) & (z < 1.64) & (y < -0.06) & (np.abs(x) > 0.03)
skin = enc(np.clip(dec(skin) * (1 + 0.75 * (dec(face)[cheek].mean(0) * 0.92 / dec(skin).reshape(-1, 3).mean(0) - 1)), 0, 1))
skin = skin * 0.6 + skin[hit_s].mean(0) * 0.4  # (and less blotchy)
material(body, 'skin', image('skin', skin), image('skin_n', skin_n, data=True), 0.6)
white, = repack(eyes, [(COLOR, 256)])
material(eyes, 'eyes', image('eyes', white), None, 0.15)

grey = lambda k: enc(np.clip(k, 0, 1)[..., None] * np.ones(3, np.float32))
lum = lambda a: dec(a) @ np.array((0.21, 0.72, 0.07), np.float32)


def blur(a, r, n=2):
    for _ in range(n):
        for ax in (0, 1):
            a = sum(np.roll(a, k, ax) for k in range(-r, r + 1)) / (2 * r + 1)
    return a


# the tag comes off his shirt first: its red goes, and its edges out of the bumps
red = (COLOR[..., 0] - np.maximum(COLOR[..., 1], COLOR[..., 2]) > 0.10)
box = np.zeros(red.shape, bool)
box[int(4096 * 0.20):int(4096 * 0.30), int(4096 * 0.41):int(4096 * 0.48)] = True
rows, cols = np.nonzero(red & box)
print('TAG', len(rows), rows.min(), rows.max(), cols.min(), cols.max())
r0, r1, c0, c1 = rows.min() - 14, rows.max() + 15, cols.min() - 14, cols.max() + 15
for a in (COLOR, NORMAL):  # (smoothly across from edge to edge)
    t = np.linspace(0, 1, r1 - r0)[:, None, None]
    a[r0:r1, c0:c1] = a[r0 - 6:r0, c0:c1].mean(0)[None] * (1 - t) + a[r1:r1 + 6, c0:c1].mean(0)[None] * t
cloth, cloth_n = repack(shirt, [(COLOR, 1024), (NORMAL, 1024)])
k = lum(cloth)
k = np.clip(k / np.percentile(k, 80), 0, 1.05)
material(shirt, 'shirt', image('shirt', grey(0.45 + 0.55 * k)), image('shirt_n', cloth_n, data=True), 0.86, tint=WEAR['shirt'])
# (his shirt has an inside of its own, a hair's breadth under the outside: only ever drawn from its own side, or it shows through in dark specks)
shirt.data.materials[0].use_backface_culling = True
leg, leg_n = repack(slacks, [(COLOR, 1024), (NORMAL, 1024)])
pos, hit = wear.position_map(slacks, 1024)
J = {n: v for n, v in H.items()}
# plain cloth: only the broad shading of what was there, none of the washed-out patches or yellow stitching
k = wear.slacks_shade(pos, J)
k[~hit] = 1
soft_n = leg_n * 2 - 1
soft_n[..., :2] = blur(soft_n[..., :2], 3) * 0.8
soft_n[..., 2] = np.sqrt(np.clip(1 - (soft_n[..., :2] ** 2).sum(-1), 0.05, 1))
material(slacks, 'slacks', image('slacks', grey(k)), image('slacks_n', soft_n * 0.5 + 0.5, data=True), 0.84, tint=WEAR['slacks'])
material(soles, 'soles', None, None, 0.7, tint=WEAR['soles'])
material(laces, 'laces', None, None, 0.8, tint=WEAR['shoes'])
for o, n, r, size, fn in ((shoes, 'shoes', 0.42, 1024, lambda p: wear.shoe_shade(p - np.array((0, 0, wear.SOLE), np.float32), frames)),
                          (glove, 'glove', 0.6, 512, lambda p: wear.glove_shade(p, H['LeftHand'], H['LeftHandMiddle1'], H['LeftHandPinky1'] - H['LeftHandIndex1'])),):
    wear.unwrap(o)
    pos, hit = wear.position_map(o, size)
    k = fn(pos)
    k[~hit] = 1
    material(o, n, image(n, grey(k)), None, r, tint=WEAR[n])
material(belt, 'belt', None, None, 0.45, tint=WEAR['belt'])
material(buckle, 'buckle', None, None, 0.3, tint=(0.62, 0.62, 0.64), metal=1.0)

# ── Skeleton and swings ──
cap_fbx, objs = import_capture('golf_drive.fbx')
rig = build_rig(None, cap_fbx, body, H)
remove([arm])
meshes = [body, head, eyes, shirt, slacks, belt, buckle, shoes, soles, laces, glove]
for o in meshes:
    bind(o, rig)
sc.frame_end = 200
drive, rng = retarget(rig, cap_fbx, 'drive')
remove(objs)
tot = 0
for o in meshes:
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    tot += n
    print('MESH', o.name, len(o.data.vertices), 'verts', n, 'tris')
print('TOTAL tris', tot)
if ARGS:
    preview(ARGS[0], rng)
else:
    export(os.path.join(OUT, 'golfer_brian.glb'), rig, meshes, drive)
    putt_cap, objs = import_capture('golf_putt.fbx')
    putt, _ = retarget(rig, putt_cap, 'putt')
    remove(objs)
    export(os.path.join(OUT, 'golfer_brian_putt.glb'), rig, [], putt)
