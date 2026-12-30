# Tour clothes for the realistic golfer, each its own piece so the game can recolour it:
# slacks (draped with a cloth simulation), polo details (collar, placket, buttons; tucked in), belt, cap,
# golf shoes and a left-hand glove. All made here from the golfer's own shape; no outside assets or logos.
# Used by tools/metahuman_golfer.py. Metres; he faces -y, his left is +x.
import bpy, bmesh, math
import numpy as np
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

SOLE = 0.022        # thickness of the shoes' soles: he stands this much taller in them
BELT = (1.012, 1.046)  # the belt's bottom and top


def lerp(a, b, t):
    return a + (b - a) * t


def sm(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def table(rows, s):
    """Smoothly read a row of numbers from a table of (s, values...)."""
    for a, b in zip(rows, rows[1:]):
        if s <= b[0]:
            t = sm((s - a[0]) / (b[0] - a[0]))
            return [lerp(x, y, t) for x, y in zip(a[1:], b[1:])]
    return list(rows[-1][1:])


def make(name, verts, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    recalc(o)
    me.shade_smooth()
    return o


def edit(o, fn):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    r = fn(bm)
    bm.to_mesh(o.data)
    bm.free()
    o.data.update()
    return r


def recalc(o):
    edit(o, lambda bm: bmesh.ops.recalc_face_normals(bm, faces=bm.faces))


def apply(o, kind, **kw):
    bpy.context.view_layer.objects.active = o
    for x in bpy.context.selected_objects:
        x.select_set(False)
    o.select_set(True)
    m = o.modifiers.new('m', kind)
    for k, v in kw.items():
        setattr(m, k, v)
    bpy.ops.object.modifier_apply(modifier=m.name)


def tree(*objs):
    vs, fs = [], []
    for o in objs:
        n = len(vs)
        vs += [v.co.copy() for v in o.data.vertices]
        fs += [[n + i for i in p.vertices] for p in o.data.polygons]
    return BVHTree.FromPolygons(vs, fs)


def join(objs, name):
    for x in bpy.context.selected_objects:
        x.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    return o


def copy(o, name):
    n = o.copy()
    n.data = o.data.copy()
    n.name = name
    bpy.context.scene.collection.objects.link(n)
    return n


def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def thin(o, target):
    n = tris(o)
    if n > target:
        apply(o, 'DECIMATE', ratio=target / n)


def unwrap(o, margin=0.012):
    for x in bpy.context.selected_objects:
        x.select_set(False)
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    while o.data.uv_layers:
        o.data.uv_layers.remove(o.data.uv_layers[0])
    o.data.uv_layers.new(name='UVMap')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=margin)
    bpy.ops.object.mode_set(mode='OBJECT')


def position_map(o, size):
    """Per texture pixel: where on the piece it is (x, y, z), and a mask of the pixels that are used."""
    out = np.zeros((size, size, 3), np.float32)
    hit = np.zeros((size, size), bool)
    me = o.data
    uv = me.uv_layers.active.data
    me.calc_loop_triangles()
    for t in me.loop_triangles:
        P = np.array([me.vertices[v].co[:] for v in t.vertices], np.float32)
        q = np.array([uv[l].uv[:] for l in t.loops]) * size
        x0, y0 = np.maximum(np.floor(q.min(0)).astype(int) - 2, 0)
        x1, y1 = np.minimum(np.ceil(q.max(0)).astype(int) + 2, size - 1)
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        (ax, ay), (bx, by), (cx, cy) = q
        d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(d) < 1e-9 or gx.size == 0:
            continue
        a = ((by - cy) * (gx - cx) + (cx - bx) * (gy - cy)) / d
        b = ((cy - ay) * (gx - cx) + (ax - cx) * (gy - cy)) / d
        c = 1 - a - b
        px = 1.6 * max(np.hypot(*(q[0] - q[1])), np.hypot(*(q[1] - q[2])), np.hypot(*(q[2] - q[0]))) / abs(d)
        inside = (a >= -px) & (b >= -px) & (c >= -px)
        core = (a >= 0) & (b >= 0) & (c >= 0)
        sub, sh = out[y0:y1 + 1, x0:x1 + 1], hit[y0:y1 + 1, x0:x1 + 1]
        use = core | (inside & ~sh)
        p = a[..., None] * P[0] + b[..., None] * P[1] + c[..., None] * P[2]
        sub[use] = p[use]
        sh |= use
    return out, hit


def bake(low, high, size, kind, dist=0.012):
    """Bake the high-detail piece's normals or shading (AO) into the light one's texture."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 48 if kind == 'AO' else 8
    im = bpy.data.images.new('bake', size, size, alpha=False, float_buffer=False)
    im.colorspace_settings.name = 'Non-Color'
    m = bpy.data.materials.new('bake')
    m.use_nodes = True
    n = m.node_tree.nodes.new('ShaderNodeTexImage')
    n.image = im
    m.node_tree.nodes.active = n
    low.data.materials.clear()
    low.data.materials.append(m)
    low.data.polygons.foreach_set('material_index', [0] * len(low.data.polygons))
    hidden = [o for o in bpy.data.objects if o.type == 'MESH' and o not in (low, high) and not o.hide_render]
    for o in hidden:
        o.hide_render = True
    for x in bpy.context.selected_objects:
        x.select_set(False)
    if high:
        high.select_set(True)
    low.select_set(True)
    bpy.context.view_layer.objects.active = low
    kw = dict(use_selected_to_active=True, cage_extrusion=dist, max_ray_distance=dist * 2.5) if high else {}
    bpy.ops.object.bake(type=kind, margin=6, **kw)
    for o in hidden:
        o.hide_render = False
    a = np.array(im.pixels[:], np.float32).reshape(size, size, 4)[..., :3]
    bpy.data.images.remove(im)
    low.data.materials.clear()
    bpy.data.materials.remove(m)
    return a


# ── Shoes ──
# Cross-sections along the shoe from the heel (0) to the toe (1): outer and inner half-width, height of
# the upper above the sole, and how square the top is.
SHOE = [(0.00, 0.012, 0.012, 0.052), (0.03, 0.026, 0.026, 0.058), (0.12, 0.035, 0.034, 0.066), (0.25, 0.037, 0.035, 0.076),
        (0.40, 0.039, 0.034, 0.083), (0.52, 0.044, 0.038, 0.068), (0.66, 0.050, 0.045, 0.054), (0.78, 0.049, 0.045, 0.044),
        (0.88, 0.041, 0.041, 0.037), (0.955, 0.027, 0.031, 0.031), (1.00, 0.008, 0.012, 0.022)]


def shoe(full, side, ankle, ball):
    """One shoe round the foot: returns (upper, sole, laces) and its frame."""
    sx = 1 if side == 'Left' else -1
    foot = [v.co for v in full.data.vertices if v.co.z < 0.075 and v.co.x * sx > 0.02]
    d = Vector((ball.x - ankle.x, ball.y - ankle.y, 0)).normalized()
    out = Vector((-d.y, d.x, 0))
    if out.x * sx < 0:
        out = -out
    s = [c.dot(d) for c in foot]
    heel, toe = min(s) - 0.012, max(s) + 0.016
    mid = [c.dot(out) for c in foot if abs(c.dot(d) - lerp(heel, toe, 0.68)) < 0.02]
    heelmid = [c.dot(out) for c in foot if c.dot(d) - heel < 0.06]
    c0, c1 = (min(heelmid) + max(heelmid)) / 2, (min(mid) + max(mid)) / 2
    L = toe - heel
    wide = max(1.0, (max(mid) - min(mid) + 0.010) / 0.095)
    at = lambda u, w, z: d * (heel + L * u) + out * (lerp(c0, c1, sm(u / 0.7)) - 0.004 * sm((u - 0.7) / 0.3) + w) + Vector((0, 0, z))
    N, M = 34, 22
    vs, fs = [], []
    for i in range(N + 1):
        u = 0.5 - 0.5 * math.cos(math.pi * i / N)
        wo, wi, h = table(SHOE, u)
        rise = 0.010 * sm((u - 0.80) / 0.2) - 0.0  # the toe turns up a little
        for j in range(M + 1):
            a = math.pi * j / M  # outer edge → over the top → inner edge
            c, t = math.cos(a), math.sin(a)
            p = 0.72 if u > 0.45 else 0.62  # squarer sides near the sole, rounder over the top
            w = (wo if c > 0 else wi) * wide * math.copysign(abs(c) ** p, c)
            bulge = 1 + 0.05 * math.sin(math.pi * min(1, t * 1.2))
            vs.append(at(u, w * bulge, h * t ** 0.92 + rise))
        vs.append(at(u, 0, rise - 0.001))
    K = M + 2
    for i in range(N):
        for j in range(M + 1):
            a, b = i * K + j, (i + 1) * K + j
            fs.append([a, a + 1, b + 1, b])
        fs.append([i * K + M + 1, i * K, (i + 1) * K, (i + 1) * K + M + 1])
    fs.append(list(range(K)))
    fs.append(list(range(N * K, N * K + K))[::-1])
    upper = make('upper' + side, vs, fs)
    # the sole: the outline, a few mm wider, with a rounded edge and a slight heel
    vs, fs = [], []
    ring = []
    for i in range(N + 1):
        u = 0.5 - 0.5 * math.cos(math.pi * i / N)
        ring.append((u, table(SHOE, u)[0] * wide + 0.0035))
    for i in range(N, -1, -1):
        u = 0.5 - 0.5 * math.cos(math.pi * i / N)
        ring.append((u, -table(SHOE, u)[1] * wide - 0.0035))
    R = len(ring)
    for z, grow in ((0.004, -0.0015), (0.002, 0.0), (-SOLE + 0.004, 0.0008), (-SOLE, -0.003)):
        for u, w in ring:
            e = 0.010 * sm((u - 0.80) / 0.2)
            uu = u + (0.004 / L) * (1 if u > 0.99 else -1 if u < 0.01 else 0)
            waist = 0.004 * math.exp(-((u - 0.42) / 0.12) ** 2) if z < -0.01 else 0
            vs.append(at(uu, w + math.copysign(grow, w) - math.copysign(waist, w), z + e * (1 if z > -0.01 else 0.8) + (waist * 0.7)))
    for k in range(3):
        for i in range(R):
            fs.append([k * R + i, k * R + (i + 1) % R, (k + 1) * R + (i + 1) % R, (k + 1) * R + i])
    fs.append(list(range(R)))
    fs.append(list(range(3 * R, 4 * R))[::-1])
    sole = make('sole' + side, vs, fs)
    # laces: five bars over the tongue
    vs, fs = [], []
    T = tree(upper)
    for k in range(5):
        u = lerp(0.40, 0.58, k / 4)
        n0 = len(vs)
        for i in range(9):
            w = lerp(-0.019, 0.019, i / 8)
            top = at(u + 0.006 * math.sin(i / 8 * math.pi), w, 0.2)
            hit = T.ray_cast(top, Vector((0, 0, -1)))
            c, n = (hit[0], hit[1]) if hit[0] else (top, Vector((0, 0, 1)))
            if n.z < 0:
                n = -n
            for a in range(6):
                q = a / 6 * math.tau
                vs.append(c + n * (0.0016 + 0.0019 * math.cos(q)) + d * 0.0030 * math.sin(q))
        for i in range(8):
            for a in range(6):
                fs.append([n0 + i * 6 + a, n0 + i * 6 + (a + 1) % 6, n0 + (i + 1) * 6 + (a + 1) % 6, n0 + (i + 1) * 6 + a])
        fs.append([n0 + a for a in range(6)])
        fs.append([n0 + 48 + a for a in range(6)][::-1])
    laces = make('laces' + side, vs, fs)
    frame = dict(d=d, out=out, heel=heel, L=L, c0=c0, c1=c1, sx=sx)
    return upper, sole, laces, frame


def shoe_shade(pos, frames):
    """Leather shading drawn from where each pixel is on the shoe: saddle seams, toe line, tongue, stitching."""
    h, w = pos.shape[:2]
    out = np.ones((h, w), np.float32)
    for f in frames:
        m = pos[..., 0] * f['sx'] > 0
        s = (pos[..., 0] * f['d'].x + pos[..., 1] * f['d'].y - f['heel']) / f['L']
        q = pos[..., 0] * f['out'].x + pos[..., 1] * f['out'].y
        c = f['c0'] + (f['c1'] - f['c0']) * np.clip(s / 0.7, 0, 1)
        side = q - c
        z = pos[..., 2]
        k = np.ones_like(out)

        def line(dist, width, dark):
            return 1 - dark * np.exp(-(dist / width) ** 2)
        # toe cap, curved across the foot, with a second row of stitching
        toe = s - (0.80 - 7 * side ** 2)
        k *= line(toe, 0.0045, 0.45) * line(toe - 0.016, 0.0022, 0.16)
        # the eyestay either side of the laces
        stay = np.abs(side) - (0.021 + 0.004 * (0.6 - s))
        on = (s > 0.36) & (s < 0.635) & (z > 0.02)
        k = np.where(on, k * line(stay, 0.0012, 0.45) * line(stay - 0.0045, 0.0008, 0.18), k)
        front = np.where(np.abs(side) < 0.024, s - 0.635, 1)
        k *= np.where(z > 0.02, line(front, 0.004, 0.4), 1)
        # saddle: two slanted seams down each side, and the heel counter
        for a, b in ((0.60, 1.3), (0.40, -0.6), (0.17, 0.9)):
            e = s - (a + b * (0.045 - z))
            k *= np.where((np.abs(side) > 0.02) & (z < 0.064), line(e, 0.0042, 0.4) * line(e - 0.013, 0.002, 0.15), 1)
        k *= 0.80 + 0.20 * np.clip(z / 0.010, 0, 1)  # shaded where it meets the sole
        out = np.where(m, k, out)
    return out


# ── Slacks ──
# Smallest radius of a trouser leg at each height, and extra room all round.
LEG = [(0.0, 0.074, 0.014), (0.12, 0.074, 0.014), (0.30, 0.079, 0.014), (0.50, 0.087, 0.014), (0.70, 0.097, 0.012), (0.86, 0.100, 0.008)]
HEM = 0.120  # the legs are modelled down to here, then run straight to the hem


def slacks(full, joints, shoes):
    p = copy(full, 'Slacks')


    def lower(bm):
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > 1.12 or v.co.z < 0.05 or abs(v.co.x) > 0.31], context='VERTS')
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
        bmesh.ops.delete(bm, geom=[e for e in bm.edges if e.is_wire], context='EDGES')
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        # close every opening with a fan, so the inside is properly sealed
        left = {e for e in bm.edges if e.is_boundary}
        while left:
            loop, todo = [], [left.pop()]
            while todo:
                e = todo.pop()
                loop.append(e)
                for v in e.verts:
                    for f in v.link_edges:
                        if f in left:
                            left.remove(f)
                            todo.append(f)
            vs = {v for e in loop for v in e.verts}
            m = bm.verts.new(sum((v.co for v in vs), Vector()) / len(vs))
            for e in loop:
                bm.faces.new((e.verts[0], e.verts[1], m))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.normal_update()
        for v in bm.verts:
            v.co += v.normal * 0.009
    edit(p, lower)
    for m in list(p.vertex_groups):
        p.vertex_groups.remove(m)
    if 'custom_normal' in p.data.attributes:
        p.data.attributes.remove(p.data.attributes['custom_normal'])
    apply(p, 'REMESH', mode='VOXEL', voxel_size=0.010)
    apply(p, 'SMOOTH', factor=0.5, iterations=14)
    crotch = 0.865
    soft = p.vertex_groups.new(name='soft')  # cloth bridges the front rather than clinging
    for v in p.data.vertices:
        w = sm((0.10 - abs(v.co.x)) / 0.04) * sm((v.co.z - 0.80) / 0.04) * sm((1.0 - v.co.z) / 0.04)
        if v.co.y < 0 and w > 0:
            soft.add([v.index], w, 'REPLACE')
    apply(p, 'SMOOTH', factor=0.5, iterations=60, vertex_group='soft')
    for v in p.data.vertices:
        c = v.co
        if c.z > crotch + 0.05:
            continue
        S = 'Left' if c.x > 0 else 'Right'
        H, K, A = joints[S + 'UpLeg'], joints[S + 'Leg'], joints[S + 'Foot']
        ax = H.lerp(K, (H.z - c.z) / (H.z - K.z)) if c.z > K.z else K.lerp(A, (K.z - c.z) / (K.z - A.z))
        r = Vector((c.x - ax.x, c.y - ax.y, 0))
        R = r.length or 1e-6
        small, ease = table(LEG, max(0, c.z))
        want = max(R + ease, small)
        # deeper front to back than side to side, and never across the middle
        want *= 1 + 0.05 * (abs(r.y) / R)
        t = sm((crotch + 0.05 - c.z) / 0.10)
        n = ax + r / R * lerp(R, want, t)
        x = n.x
        if (x > 0) != (S == 'Left') or abs(x) < 0.004:
            x = math.copysign(0.004, 1 if S == 'Left' else -1)
        v.co = Vector((x, n.y, c.z))
    apply(p, 'SMOOTH', factor=0.5, iterations=4)

    def trim(bm):
        for z, up in ((BELT[1] - 0.006, True), (HEM, False)):
            g = bm.verts[:] + bm.edges[:] + bm.faces[:]
            bmesh.ops.bisect_plane(bm, geom=g, plane_co=(0, 0, z), plane_no=(0, 0, 1), clear_outer=up, clear_inner=not up)
    edit(p, trim)

    def hem(bm):
        """Run each leg straight down over the shoe, longer at the heel than over the laces."""
        for s in (1, -1):
            ring = [e for e in bm.edges if e.is_boundary and e.verts[0].co.z < 0.5 and e.verts[0].co.x * s > 0]
            rv = {v for e in ring for v in e.verts}
            mid = sum((v.co for v in rv), Vector()) / len(rv)
            for k in range(8):
                r = bmesh.ops.extrude_edge_only(bm, edges=ring)['geom']
                ring = [x for x in r if isinstance(x, bmesh.types.BMEdge) and x.is_boundary]
                for v in (x for x in r if isinstance(x, bmesh.types.BMVert)):
                    back = max(-1, min(1, (v.co.y - mid.y) / 0.068))
                    v.co.z = lerp(HEM, 0.040 - 0.018 * back, (k + 1) / 8)
    edit(p, hem)
    recalc(p)
    pin = p.vertex_groups.new(name='pin')
    for v in p.data.vertices:
        k = sm((v.co.z - 0.93) / 0.05)
        if k > 0:
            pin.add([v.index], k, 'REPLACE')
    legs = copy(full, 'collide')
    edit(legs, lambda bm: bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > 1.1 or v.co.z < 0.05 or abs(v.co.x) > 0.31], context='VERTS'))
    apply(legs, 'DECIMATE', ratio=0.35)
    hard = [legs] + [copy(s, 'hard') for s in shoes]
    for h in hard:
        bpy.context.view_layer.objects.active = h
        h.modifiers.new('c', 'COLLISION')
        h.collision.thickness_outer = 0.004
        h.collision.cloth_friction = 12
    m = p.modifiers.new('cloth', 'CLOTH')
    s = m.settings
    s.quality = 9
    s.mass = 0.28
    s.tension_stiffness = s.compression_stiffness = 22
    s.shear_stiffness = 12
    s.bending_stiffness = 1.1
    s.air_damping = 2
    s.vertex_group_mass = 'pin'
    s.pin_stiffness = 1
    m.collision_settings.collision_quality = 4
    m.collision_settings.distance_min = 0.004
    m.collision_settings.use_self_collision = False
    m.point_cache.frame_start, m.point_cache.frame_end = 1, 70
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 1, 70
    for f in range(1, 71):
        sc.frame_set(f)
    bpy.context.view_layer.objects.active = p
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(p.evaluated_get(dg))
    p.modifiers.remove(m)
    p.data = me
    sc.frame_set(1)
    for h in hard:
        bpy.data.objects.remove(h, do_unlink=True)
    zs = [v.co.z for v in p.data.vertices]
    print('SLACKS sim: z', round(min(zs), 3), round(max(zs), 3), 'tris', tris(p))
    p.vertex_groups.clear()
    apply(p, 'SMOOTH', factor=0.4, iterations=2)
    high = copy(p, 'SlacksHigh')
    apply(high, 'SUBSURF', levels=1)
    thin(p, 4200)
    p.data.shade_smooth()
    high.data.shade_smooth()
    return p, high


def slacks_shade(pos, joints):
    """Seams drawn by where each pixel is: side seams, slanted front pockets, fly, back pockets, a soft front crease."""
    x, y, z = pos[..., 0], pos[..., 1], pos[..., 2]
    k = np.ones(x.shape, np.float32)
    line = lambda d, w, dark: 1 - dark * np.exp(-(d / w) ** 2)
    S = np.where(x > 0, 1, -1)
    H, K, A = joints['LeftUpLeg'], joints['LeftLeg'], joints['LeftFoot']
    t1 = np.clip((H.z - z) / (H.z - K.z), 0, 1)
    t2 = np.clip((K.z - z) / (K.z - A.z), 0, 1)
    ax = np.where(z > K.z, H.x + (K.x - H.x) * t1, K.x + (A.x - K.x) * t2)
    ay = np.where(z > K.z, H.y + (K.y - H.y) * t1, K.y + (A.y - K.y) * t2)
    outer = np.abs(x) > ax
    k *= np.where(outer, line(y - ay - 0.004, 0.0018, 0.32), 1)                       # side seam
    k *= np.where((y < ay) & (z < 0.88), line(np.abs(x) - ax, 0.0022, 0.14), 1)       # pressed crease
    # front pockets: from the waist seam slanting out to the side seam
    e = (np.abs(x) - 0.095) - (1.0 - z) * 0.45
    k *= np.where((y < ay - 0.012) & (z > 0.86) & (z < 1.0), line(e, 0.0022, 0.5) * line(e + 0.006, 0.0010, 0.14), 1)
    # fly
    k *= np.where((y < 0) & (z > 0.885), line(x - 0.0, 0.0014, 0.34), 1)
    f = np.hypot(np.maximum(0, 0.93 - z), 0) + np.abs(x + 0.030)
    k *= np.where((y < 0) & (z > 0.905), line(f, 0.0011, 0.16), 1)
    # back pockets, welted, with a button
    back = y > 0.03
    b = np.where((np.abs(np.abs(x) - 0.088) < 0.058), z - 0.935, 1)
    k *= np.where(back, line(b, 0.0022, 0.5) * line(b - 0.011, 0.0011, 0.22), 1)
    k *= np.where(back, 1 - 0.35 * np.exp(-(np.hypot(np.abs(x) - 0.088, z - 0.922) / 0.0045) ** 4), 1)
    k *= np.where(back & (z > 0.86), line(x, 0.0016, 0.32), 1)                         # seat seam
    k *= line(z - (BELT[0] - 0.006), 0.0016, 0.3)                                      # waistband
    return k


def slacks_seams(pos, J):
    """The same seams as slacks_shade, as heights (metres) to press into the creases."""
    k = slacks_shade(pos, J)
    return (k - 1).astype(np.float32) * 0.0014


# ── Belt ──
def waist_ring(objs, z, n, off):
    T = tree(*objs)
    c = Vector((0, -0.02, z))
    pts = []
    for i in range(n):
        a = i / n * math.tau
        d = Vector((math.sin(a), -math.cos(a), 0))  # starts at the front, goes round to his left
        hits = []
        o = c + d * 0.4
        r = T.ray_cast(o, -d, 0.4)
        pts.append(c + d * ((r[0] - c).length + off if r[0] else 0.16))
    # a belt bridges the hollows
    R = [(p - c).length for p in pts]
    for _ in range(6):
        R = [max(R[i], (R[i - 1] + R[(i + 1) % n]) / 2) for i in range(n)]
    for _ in range(3):
        R = [(R[i - 1] + 2 * R[i] + R[(i + 1) % n]) / 4 for i in range(n)]
    return c, [c + (p - c).normalized() * r for p, r in zip(pts, R)]


def belt(sl):
    n = 64
    z0, z1 = BELT
    c, ring = waist_ring([sl], z0 + 0.006, n, 0.0035)
    vs, fs = [], []
    prof = [(-0.004, z0 + 0.001), (0.0, z0), (0.0022, z0 + 0.002), (0.0022, z1 - 0.002), (0.0, z1), (-0.008, z1 - 0.001)]
    for p in ring:
        d = (p - c).normalized()
        for o, z in prof:
            vs.append(Vector((p.x + d.x * o, p.y + d.y * o, z)))
    m = len(prof)
    for i in range(n):
        for j in range(m - 1):
            a, b = i * m + j, ((i + 1) % n) * m + j
            fs.append([a, b, b + 1, a + 1])
    b = make('Belt', vs, fs)
    f = ring[0]
    y = f.y - 0.0055
    # the buckle: a rounded frame with a bar
    vs, fs = [], []

    def bar(x0, x1, za, zb, t=0.0032):
        q = len(vs)
        for yy in (y - t, y + 0.004):
            for xx, zz in ((x0, za), (x1, za), (x1, zb), (x0, zb)):
                vs.append(Vector((xx, yy + abs(xx) * 0.03, zz)))
        fs.extend([[q, q + 1, q + 2, q + 3], [q + 7, q + 6, q + 5, q + 4], [q, q + 4, q + 5, q + 1], [q + 1, q + 5, q + 6, q + 2],
                   [q + 2, q + 6, q + 7, q + 3], [q + 3, q + 7, q + 4, q]])
    a, h = 0.0235, 0.0045
    bar(-a, a, z0 - 0.002, z0 - 0.002 + h)
    bar(-a, a, z1 + 0.002 - h, z1 + 0.002)
    bar(-a, -a + h, z0 - 0.002, z1 + 0.002)
    bar(a - h, a, z0 - 0.002, z1 + 0.002)
    bar(-a + 0.004, a - 0.002, (z0 + z1) / 2 - 0.0016, (z0 + z1) / 2 + 0.0016, 0.0036)
    buckle = make('Buckle', vs, fs)
    buckle.data.polygons.foreach_set('use_smooth', [False] * len(buckle.data.polygons))
    # belt loops of the trousers
    vs, fs = [], []
    for i in (7, 18, 32, 46, 57):
        p = ring[i]
        d = (p - c).normalized()
        t = Vector((-d.y, d.x, 0))
        q = len(vs)
        for w in (-0.005, 0.005):
            for o, z in ((0.0, z0 - 0.006), (0.0048, z0 - 0.002), (0.0048, z1 + 0.001), (-0.002, z1 + 0.003)):
                vs.append(Vector((p.x, p.y, z)) + d * o + t * w)
        for j in range(3):
            fs.append([q + j, q + j + 1, q + j + 5, q + j + 4])
    loops = make('Loops', vs, fs)
    return b, buckle, loops


# ── Polo ──
def loosen(shirt, J):
    """Cut it like a golf polo rather than a T-shirt: room round the chest and waist, sleeves that stand off the arm."""
    nk = J['Neck']

    def fn(bm):
        bm.normal_update()
        grow = {}
        for v in bm.verts:
            c = v.co
            S = 'Left' if c.x > 0 else 'Right'
            a, f = J[S + 'Arm'], J[S + 'ForeArm']
            ax = (f - a).normalized()
            t = (c - a).dot(ax) / (f - a).length
            on = sm((abs(c.x) - abs(a.x) + 0.015) / 0.05)
            body = 0.003 + 0.015 * sm((1.46 - c.z) / 0.14)
            grow[v] = lerp(body, 0.004 + 0.013 * sm(t / 0.55), on) * sm((math.hypot(c.x, c.y - nk.y) - 0.07) / 0.06)
        for _ in range(6):
            grow = {v: (g + sum(grow[e.other_vert(v)] for e in v.link_edges) / max(1, len(v.link_edges))) / 2 for v, g in grow.items()}
        n = {v: v.normal.copy() for v in bm.verts}
        for _ in range(4):
            n = {v: (n[v] + sum((n[e.other_vert(v)] for e in v.link_edges), Vector())).normalized() for v in n}
        for v in bm.verts:
            v.co += n[v] * grow[v]
    edit(shirt, fn)


def tuck(shirt, sl):
    """Cut the shirt's tail and gather it into the waistband, with a little blousing above the belt."""
    c, ring = waist_ring([sl], BELT[0] + 0.004, 96, -0.001)
    R = [(p - c).length for p in ring]
    lo, hi = BELT[1] + 0.003, BELT[1] + 0.085

    def fn(bm):
        for v in bm.verts:
            if abs(v.co.x) > 0.30 or v.co.z > hi:
                continue
            d = Vector((v.co.x - c.x, v.co.y - c.y, 0))
            a = (math.atan2(d.x, -d.y) % math.tau) / math.tau * 96
            i = int(a) % 96
            rw = lerp(R[i], R[(i + 1) % 96], a - int(a))
            t = sm((hi - v.co.z) / (hi - lo))
            r = lerp(d.length, rw, t)
            r += 0.007 * math.sin(math.pi * min(1, max(0, (v.co.z - lo) / 0.06))) * (1 if v.co.z > lo else 0)
            # soft gathers where it goes in
            r += 0.0022 * math.sin(a / 96 * math.tau * 19 + 3 * noise.noise(Vector((a * 0.2, 0, 1)))) * math.exp(-((v.co.z - lo - 0.012) / 0.022) ** 2)
            d.normalize()
            v.co.x, v.co.y = c.x + d.x * r, c.y + d.y * r
        g = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=g, plane_co=(0, 0, BELT[1] - 0.012), plane_no=(0, 0, 1), clear_inner=True)
    edit(shirt, fn)


def shirt_seams(pos, J):
    """How the polo is put together, drawn by where each pixel is: height in metres (stitching, seams) and shading."""
    x, y, z = pos[..., 0], pos[..., 1], pos[..., 2]
    ax = np.abs(x)
    a, f = J['LeftArm'], J['LeftForeArm']
    d = (f - a).normalized()
    along = (ax - a.x) * d.x + (y - a.y) * d.y + (z - a.z) * d.z
    out_y = y - a.y
    h = np.zeros(x.shape, np.float32)
    k = np.ones(x.shape, np.float32)

    def seam(dist, on, width=0.0016, deep=0.0007, dark=0.22, stitch=0.0):
        nonlocal h, k
        g = np.exp(-(dist / width) ** 2) * on
        h -= deep * g
        k *= 1 - dark * g
        if stitch:  # a row of stitching beside it
            g = np.exp(-((dist - stitch) / 0.0009) ** 2) * on
            h -= 0.0003 * g
            k *= 1 - 0.10 * g
    step = lambda v, w=0.004: 1 / (1 + np.exp(-np.clip(v / w, -30, 30)))
    sleeve = step(ax - a.x - 0.0)
    # armhole, where the sleeve is set in; shoulder seam; side seam
    hole = along + 0.012 - 0.35 * np.clip(a.z - 0.02 - z, 0, 0.12)
    seam(hole, step(z - (a.z - 0.15)), stitch=-0.006)
    seam(out_y - 0.004, step(a.x - 0.02 - ax) * step(z - (a.z - 0.02)) * step(ax - 0.075), stitch=0.006)
    seam(y + 0.010, step(a.z - 0.13 - z) * step(ax - 0.10), 0.0014, 0.0005, 0.16)
    # the sleeve's hem, a turned band with a double row of stitching
    end = SLEEVE_END[0]
    band = end - along
    h += 0.0006 * step(0.024 - band, 0.0008) * sleeve
    seam(band - 0.025, sleeve, 0.0011, 0.0004, 0.16)
    seam(band - 0.021, sleeve, 0.0009, 0.0003, 0.10)
    return h, k


SLEEVE_END = [0.16]


def sleeve_end(shirt, J):
    """Where the sleeves stop, measured down the arm from the shoulder."""
    a, f = J['LeftArm'], J['LeftForeArm']
    d = (f - a).normalized()
    SLEEVE_END[0] = max((v.co - a).dot(d) for v in shirt.data.vertices if v.co.x > a.x)
    print('SLEEVE to', round(SLEEVE_END[0], 3), 'of', round((f - a).length, 3))


def looseness(o, J):
    """How freely each vertex hangs (0-1), and from which of the game's anchors (see HANGS in src/fabric.js)."""
    loose, anchor = np.zeros(len(o.data.vertices)), np.zeros(len(o.data.vertices), int)
    for v in o.data.vertices:
        c = v.co
        S, i = ('Left', 0) if c.x > 0 else ('Right', 1)
        if c.z > BELT[0] and o.name.startswith('Shirt'):
            a, f = J[S + 'Arm'], J[S + 'ForeArm']
            d = (f - a).normalized()
            t = (c - a).dot(d) / max(1e-3, SLEEVE_END[0])
            on = sm((abs(c.x) - abs(a.x) + 0.01) / 0.03)
            under = 0.6 + 0.4 * sm((a.lerp(f, max(0, min(1, t))).z - c.z) / 0.04)
            if on > 0.5:
                loose[v.index], anchor[v.index] = sm((t - 0.25) / 0.75) * under * on, i
            else:
                loose[v.index], anchor[v.index] = 0.55 * sm((c.z - BELT[1] - 0.01) / 0.06) * sm((1.36 - c.z) / 0.16), 2
        else:
            loose[v.index] = 0.75 * sm((0.60 - c.z) / 0.35) * sm((c.z - 0.015) / 0.03)
            anchor[v.index] = 3 + i
    return loose, anchor


def collar(shirt, head, body, neck, flat_uv, dark_uv):
    """Collar, placket and buttons, sharing the shirt's material (flat_uv: a plain spot in its texture)."""
    skin = tree(head, body)
    cloth = tree(shirt)
    n = 56
    gap = 0.16  # half the opening at the front (radians)
    # the neckline: the highest the shirt comes up on each side of the neck
    axis = lambda z: Vector((0, lerp(neck.y - 0.004, neck.y - 0.020, sm((z - 1.55) / 0.09)), z))
    base = []
    for i in range(n + 1):
        a = lerp(gap, math.tau - gap, i / n)
        d = Vector((math.sin(a), -math.cos(a), 0))
        best = None
        for zi in range(40):
            z = 1.655 - zi * 0.004
            r = cloth.ray_cast(axis(z) + d * 0.25, -d, 0.25)
            if r[0] is not None and (r[0] - axis(z)).length < 0.125:
                best = r[0]
                break
        base.append((d, best))
    zs = [b.z if b else None for _, b in base]
    known = [z for z in zs if z is not None]
    zs = [z if z is not None else sum(known) / len(known) for z in zs]
    for _ in range(10):
        zs = [zs[0]] + [(zs[i - 1] + 2 * zs[i] + zs[i + 1]) / 4 for i in range(1, n)] + [zs[-1]]
    print('NECKLINE front', round(zs[0], 3), 'side', round(zs[n // 4], 3), 'back', round(zs[n // 2], 3))

    def outside(p, d, off):
        """The point this far out from both skin and shirt, at p's height along d."""
        c = axis(p.z)
        r = 0.0
        for T in (skin, cloth):
            h = T.ray_cast(c + d * 0.16, -d, 0.16)
            if h[0] is not None:
                r = max(r, (h[0] - c).length)
        return c + d * (r + off)
    neckr = []
    for i, (d, _) in enumerate(base):
        c = axis(zs[i] + 0.022)
        h = skin.ray_cast(c + d * 0.15, -d, 0.15)
        neckr.append((h[0] - c).length if h[0] is not None else 0.06)
    for _ in range(4):
        neckr = [neckr[0]] + [(neckr[i - 1] + 2 * neckr[i] + neckr[i + 1]) / 4 for i in range(1, n)] + [neckr[-1]]
    vs, fs = [], []
    P = 9
    for i, (d, _) in enumerate(base):
        f = abs(2 * i / n - 1)          # 1 at the front edges, 0 at the back
        z = zs[i]
        top = z + lerp(0.026, 0.014, sm((f - 0.45) / 0.55))
        fall = lerp(0.036, 0.058, sm((f - 0.62) / 0.38))  # the points hang longer
        lean = 0.010 * sm((f - 0.85) / 0.15)
        c = axis(top)
        rt = neckr[i] + 0.0055
        s0 = outside(Vector((0, 0, z - 0.008)), d, 0.001)
        s1 = axis(z + 0.012) + d * (lerp((s0 - axis(s0.z)).length, rt, 0.75))
        t0 = c + d * rt
        t1 = c + d * (rt + 0.0035) + Vector((0, 0, 0.0025))
        t2 = c + d * (rt + 0.0075) + Vector((0, 0, 0.0002))
        row = [s0, s1, t0, t1, t2]
        side = Vector((-d.y, d.x, 0)) * (1 if i > n / 2 else -1)
        # follow the cloth down and out from the fold, measuring along it
        path, run, z2, last = [t2], [0.0], t2.z, t2
        while run[-1] < fall and z2 > t2.z - 0.075:
            z2 -= 0.0015
            rr = max((outside(Vector((0, 0, z2)), d, 0.0085) - axis(z2)).length, (last - axis(last.z)).length)
            pt = axis(z2) + d * rr
            run.append(run[-1] + (pt - last).length)
            path.append(pt)
            last = pt
        for q in range(1, 4):
            w = min(fall * q / 3, run[-1])
            k = next(x for x in range(1, len(run)) if run[x] >= w)
            pt = path[k - 1].lerp(path[k], (w - run[k - 1]) / max(1e-6, run[k] - run[k - 1]))
            row.append(pt - side * lean * (q / 3))
        row.append(row[-1] - d * 0.0025 + Vector((0, 0, 0.0015)))
        vs += row
    for _ in range(3):  # even out the folds along the collar
        vs = [vs[k] if k < P or k >= n * P else (vs[k - P] + 2 * vs[k] + vs[k + P]) / 4 for k in range(len(vs))]
    for i in range(n):
        for j in range(P - 1):
            a, b = i * P + j, (i + 1) * P + j
            fs.append([a, b, b + 1, a + 1])
    col = make('Collar', vs, fs)
    # the placket: a strip down the front from the neckline, lying on the shirt
    vs, fs = [], []
    top, bottom = zs[0] + 0.004, zs[0] - 0.135
    m = 16
    for i in range(m + 1):
        z = lerp(top, bottom, i / m)
        cs = []
        for x in (-0.0165, -0.0155, 0.0155, 0.0165):
            h = cloth.ray_cast(Vector((x, -0.4, z)), Vector((0, 1, 0)))
            y = h[0].y if h[0] is not None and h[0].y < -0.02 else None
            cs.append(y)
        cs = [y if y is not None else (vs[-4].y if vs else base[0][1].y if base[0][1] else -0.06) for y in cs]
        for x, y, o in zip((-0.0165, -0.0155, 0.0155, 0.0165), cs, (0.0005, 0.0030, 0.0030, 0.0005)):
            vs.append(Vector((x, y - o, z)))
    for i in range(m):
        for j in range(3):
            a, b = i * 4 + j, (i + 1) * 4 + j
            fs.append([a, a + 1, b + 1, b])
    q = m * 4
    pl = make('Placket', vs, fs)
    pt = tree(pl)
    vs, fs = [], []
    for z in (zs[0] - 0.018, zs[0] - 0.062, zs[0] - 0.106):
        h = pt.ray_cast(Vector((0, -0.4, z)), Vector((0, 1, 0)))
        if h[0] is None:
            continue
        nrm = h[1] if h[1].y < 0 else -h[1]
        up = Vector((0, 0, 1)) - nrm * nrm.z
        up.normalize()
        rt = up.cross(nrm)
        q = len(vs)
        for r, o in ((0.0058, 0.0), (0.0056, 0.0018), (0.0040, 0.0021), (0.0034, 0.0014)):
            for a in range(12):
                t = a / 12 * math.tau
                vs.append(h[0] + (up * math.cos(t) + rt * math.sin(t)) * r + nrm * o)
        for k in range(3):
            for a in range(12):
                fs.append([q + k * 12 + a, q + k * 12 + (a + 1) % 12, q + (k + 1) * 12 + (a + 1) % 12, q + (k + 1) * 12 + a])
        fs.append([q + 36 + a for a in range(12)])
    but = make('Buttons', vs, fs)
    for o, uv in ((col, flat_uv), (pl, flat_uv), (but, dark_uv)):
        o.data.uv_layers.new(name=shirt.data.uv_layers.active.name)
        for l in o.data.uv_layers.active.data:
            l.uv = uv
    return col, pl, but


# ── Cap ──
def cap_line(f):
    """Height of the cap's edge above the brow level, from the front (0) round to the back (1)."""
    return table([(0, 0.030), (0.25, 0.026), (0.5, 0.012), (0.75, -0.010), (1, -0.024)], f)[0]


def cap(head, brow_z, centre, badge=0.080):
    """A six-panel golf cap fitted over the skull, with a curved bill. Returns (cap, emblem)."""
    T = tree(head)
    na, nb = 72, 16
    top = max(v.co.z for v in head.data.vertices)
    c0 = Vector((0, centre.y, brow_z + 0.02))
    dirs = []
    R = np.zeros((nb + 1, na))
    for i in range(nb + 1):
        for j in range(na):
            a = j / na * math.tau
            f = abs(((j / na + 0.5) % 1) - 0.5) * 2
            z0 = brow_z + cap_line(f) - c0.z
            # elevation runs from the edge of the cap to straight up
            e0 = math.atan2(z0, 0.10)
            e = lerp(e0, math.pi / 2, i / nb)
            d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
            h = T.ray_cast(c0 + d * 0.4, -d, 0.4)
            R[i, j] = (h[0] - c0).length if h[0] is not None else 0.1
            if abs(d.x) > 0.3:
                R[i, j] = min(R[i, j], 0.082 / abs(d.x))  # the skull, not the ears
            dirs.append(d)
    base = R.copy()
    for _ in range(14):  # smooth over the bumps of the skull and ears
        R = np.maximum(base, (R + np.roll(R, 1, 1) + np.roll(R, -1, 1) + np.vstack([R[:1], R[:-1]]) + np.vstack([R[1:], R[-1:]])) / 5)
    for _ in range(5):
        R = (2 * R + np.roll(R, 1, 1) + np.roll(R, -1, 1) + np.vstack([R[:1], R[:-1]]) + np.vstack([R[1:], R[-1:]])) / 6
    R[-1] = R[-1].mean()
    vs, fs = [], []
    for i in range(nb + 1):
        for j in range(na):
            d = dirs[i * na + j]
            u = i / nb
            front = max(0, math.cos(j / na * math.tau))
            room = 0.006 + 0.008 * math.sin(math.pi * u ** 0.8) ** 0.8                 # hair under it, and a crown that stands up
            room += 0.010 * front ** 2 * math.sin(math.pi * min(1, u * 1.1)) ** 1.5    # structured front
            vs.append(c0 + d * (R[i, j] + max(0.004, room)))
    for i in range(nb):
        for j in range(na):
            a, b = i * na + j, i * na + (j + 1) % na
            fs.append([a, b, b + na, a + na])
    # the inside edge (sweatband), so the rim has thickness
    n0 = len(vs)
    for j in range(na):
        p = vs[j]
        d = Vector((p.x - c0.x, p.y - c0.y, 0)).normalized()
        vs.append(p - d * 0.0035 + Vector((0, 0, 0.0005)))
    for j in range(na):
        vs.append(vs[n0 + j] + Vector((0, 0, 0.020)) - Vector((vs[j].x - c0.x, vs[j].y - c0.y, 0)).normalized() * 0.001)
    for j in range(na):
        k = (j + 1) % na
        fs.append([k, j, n0 + j, n0 + k])
        fs.append([n0 + k, n0 + j, n0 + na + j, n0 + na + k])
    # button on top
    tip = vs[nb * na] + Vector((0, 0, 0.0005))
    q = len(vs)
    for r, z in ((0.0070, 0.0), (0.0062, 0.0030), (0.0030, 0.0044)):
        for a in range(12):
            t = a / 12 * math.tau
            vs.append(tip + Vector((math.cos(t) * r, math.sin(t) * r, z)))
    for k in range(2):
        for a in range(12):
            fs.append([q + k * 12 + a, q + k * 12 + (a + 1) % 12, q + (k + 1) * 12 + (a + 1) % 12, q + (k + 1) * 12 + a])
    fs.append([q + 24 + a for a in range(12)])
    # the bill: springs from the front edge, curved down at the sides
    span = 13  # columns either side of the middle
    q = len(vs)
    cols = []
    rows = 8
    for s in (1, -1):  # top and bottom faces
        for i in range(rows + 1):
            t = i / rows
            for j in range(-span, span + 1):
                e = vs[j % na]
                u = j / span
                full = math.sqrt(max(0, 1 - abs(u) ** 2.6))
                reach = 0.072 * full
                p = Vector((e.x * (1 + 0.05 * t), e.y, e.z)) + Vector((0, -1, 0)) * reach * t
                p.z -= full * (0.010 * t + 0.010 * t * t + 0.030 * u * u * t)   # tilts down, more at the sides
                p.z += (0.0013 if s > 0 else -0.0013) * (1 if 0 < t < 1 else 0.6)
                vs.append(p)
    W = 2 * span + 1
    B = (rows + 1) * W
    for k in range(2):
        for i in range(rows):
            for j in range(W - 1):
                a = q + k * B + i * W + j
                f4 = [a, a + 1, a + W + 1, a + W]
                fs.append(f4 if k == 0 else f4[::-1])
    for j in range(W - 1):  # front edge
        a = q + rows * W + j
        fs.append([a, a + 1, a + B + 1, a + B])
    o = make('Cap', vs, fs)
    # a small original emblem on the front: a flag on its pin
    CT = tree(o)
    z = brow_z + badge
    pts2 = {'pin': [(-0.0085, -0.014), (-0.0062, -0.014), (-0.0062, 0.017), (-0.0085, 0.017)],
            'flag': [(-0.0062, 0.017), (0.0125, 0.0105), (-0.0062, 0.0035)]}
    ev, ef = [], []
    for name, pts in pts2.items():
        # split into small pieces so it follows the curve of the cap
        poly = [Vector((x, y)) for x, y in pts]
        g = 7
        if len(poly) == 4:
            grid = [[poly[0].lerp(poly[1], b / 1).lerp(poly[3].lerp(poly[2], b / 1), a / g) for b in range(2)] for a in range(g + 1)]
        else:
            grid = [[poly[0].lerp(poly[1], a / g).lerp(poly[2].lerp(poly[1], a / g), b / 3) for b in range(4)] for a in range(g + 1)]
        q = len(ev)
        w = len(grid[0])
        for row in grid:
            for p in row:
                h = CT.ray_cast(Vector((p.x, -0.6, z + p.y)), Vector((0, 1, 0)))
                n = h[1] if h[1].y < 0 else -h[1]
                ev.append(h[0] + n * 0.0011)
        for a in range(g):
            for b in range(w - 1):
                ef.append([q + a * w + b, q + a * w + b + 1, q + (a + 1) * w + b + 1, q + (a + 1) * w + b])
    em = make('Emblem', ev, ef)
    for p in em.data.polygons:  # facing out
        if p.normal.y > 0:
            p.flip()
    return o, em, c0


def cap_shade(pos, c0):
    """Six panel seams with stitching, eyelets, and rows of stitching round the bill."""
    x, y, z = pos[..., 0] - c0.x, pos[..., 1] - c0.y, pos[..., 2] - c0.z
    k = np.ones(x.shape, np.float32)
    line = lambda d, w, dark: 1 - dark * np.exp(-(d / w) ** 2)
    r = np.hypot(x, y)
    a = np.arctan2(x, -y)
    bill = (y < -0.05) & (z < 0.030 - 0.0) & (r > 0.118)
    for i in range(6):
        s = i * math.pi / 3
        d = np.sin(a - s) * r
        on = (np.cos(a - s) > 0) & ~bill
        k *= np.where(on, line(d, 0.0011, 0.42) * line(np.abs(d) - 0.0042, 0.0007, 0.14), 1)
        e = s + math.pi / 6
        el = np.hypot(np.sin(a - e) * r, r - 0.058)
        k *= np.where((np.cos(a - e) > 0) & (z > 0.04), 1 - 0.45 * np.exp(-((el - 0.0032) / 0.0012) ** 2), 1)
    for i in range(6):
        k *= np.where(bill, line(np.hypot(x * 0.82, y + 0.012) - (0.122 + i * 0.0095), 0.0007, 0.16), 1)
    return k


# ── Glove ──
def glove(full, W, wrist, elbow, knuckle):
    """His left hand's glove: the hand's own shape, smoothed (no nails or veins) and a touch bigger."""
    g = copy(full, 'Glove')
    ax = (wrist - elbow).normalized()
    cut = -0.020  # how far back up the wrist it reaches

    def fn(bm):
        bm.verts.ensure_lookup_table()
        near = lambda v: v.co.x > 0.35 and (v.co - wrist).dot(ax) > cut - 0.012 and (v.co - wrist).length < 0.25
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not near(v)], context='VERTS')
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=wrist + ax * cut, plane_no=ax, clear_inner=True)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    edit(g, fn)
    if 'custom_normal' in g.data.attributes:
        g.data.attributes.remove(g.data.attributes['custom_normal'])
    apply(g, 'SMOOTH', factor=0.5, iterations=5)

    def grow(bm):
        bm.normal_update()
        move = {v: v.normal * 0.0021 for v in bm.verts}
        for v, m in move.items():
            v.co += m
        # the cuff flares very slightly and turns in, so it reads as cloth
        edge = [v for v in bm.verts if any(e.is_boundary for e in v.link_edges)]
        for v in edge:
            v.co += (v.co - wrist - ax * (v.co - wrist).dot(ax)).normalized() * 0.0012
        r = bmesh.ops.extrude_edge_only(bm, edges=[e for e in bm.edges if e.is_boundary])
        for v in r['geom']:
            if isinstance(v, bmesh.types.BMVert):
                v.co += -(v.co - wrist - ax * (v.co - wrist).dot(ax)).normalized() * 0.0045 + ax * 0.004
    edit(g, grow)
    g.vertex_groups.clear()
    thin(g, 3200)
    g.data.shade_smooth()
    return g, ax, cut


def glove_shade(pos, wrist, knuckle, side):
    """Leather: a closing tab across the back of the wrist, a seam round the hand, vents over the knuckles."""
    p = pos - np.array(wrist[:], np.float32)
    f = np.array((knuckle - wrist).normalized()[:])
    S = np.array(side[:])
    S = S - f * (S @ f)
    S /= np.linalg.norm(S)
    B = np.cross(f, S)  # out of the back of his left hand
    along, across, up = p @ f, p @ S, p @ B
    k = np.ones(along.shape, np.float32)
    line = lambda d, w, dark: 1 - dark * np.exp(-(d / w) ** 2)
    back = up > 0.004
    # the tab: a rounded rectangle
    qx, qy = np.abs(along - 0.016) - 0.013, np.abs(across + 0.002) - 0.017
    d = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - 0.004
    k *= np.where(back, line(d, 0.0010, 0.5) * line(d + 0.0032, 0.0006, 0.2), 1)
    # little round vents
    for i in range(4):
        for j in range(3):
            a, c = 0.064 + j * 0.006, -0.026 + i * 0.0165
            k *= np.where(back, 1 - 0.5 * np.exp(-(np.hypot(along - a, across - c) / 0.0011) ** 2), 1)
    k *= np.where(np.abs(up) < 0.012, line(up + 0.001, 0.0008, 0.16), 1)
    k *= line(along + 0.014, 0.0009, 0.3)  # hem of the cuff
    return k


def under_cap(o, hat, brow_z, c0):
    """Take away the hair the cap covers, and tuck what's left in under its edge."""
    T = tree(hat)
    line = lambda p: brow_z + cap_line(abs(math.atan2(p.x - c0.x, -(p.y - c0.y))) / math.pi)

    def covered(f):
        p = f.calc_center_median()
        fr = abs(math.atan2(p.x - c0.x, -(p.y - c0.y))) / math.pi
        return fr < 0.36 or p.z > line(p) + 0.008

    def fn(bm):
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if covered(f)], context='FACES')
        for v in bm.verts:
            e = line(v.co)
            if v.co.z < e - 0.014:
                continue
            c = Vector((c0.x, c0.y, max(v.co.z, e + 0.003)))
            d = Vector((v.co.x - c.x, v.co.y - c.y, 0))
            h = T.ray_cast(c, d.normalized(), 0.2)
            if h[0] is not None:
                r = min(d.length, (h[0] - c).length - 0.006)
                r = lerp(d.length, r, sm((v.co.z - e + 0.014) / 0.012))
                v.co.x, v.co.y = c.x + d.normalized().x * r, c.y + d.normalized().y * r
    edit(o, fn)
