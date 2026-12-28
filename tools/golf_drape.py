# Real folds for the golfer's clothes. His polo and slacks are run through a cloth simulation on his own
# body, moving exactly as he does in the game (assets/raw/cloth/swing.json, recorded by devtest/swingdump.js),
# and what the cloth does is stored in forms that cost the game next to nothing:
#   - the garment's own shape and creases as he stands over the ball (its mesh and normal map);
#   - how it differs at the top of the backswing and at the finish: how far each vertex moves (a small table,
#     models/golfer_real_fit.bin) and the creases there (one more normal map per garment and pose).
# Used by tools/metahuman_golfer.py. Blender's axes: metres, z up, he faces -y.
import bpy, hashlib, json, math, os, struct, time
import numpy as np
from mathutils import Matrix, Vector
import golf_outfit as wear

UP = np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1]], float)  # the game's axes to Blender's
DRAPE, MOVE, SETTLE = 24, 36, 16  # frames hanging at rest, moving to the ball, and settling there
MAPS = 1024
CACHE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'assets', 'raw', 'cloth')


class Swing:
    def __init__(self, path):
        d = json.load(open(path))
        n = len(d['bones'])
        F = np.array(d['frames'], float).reshape(len(d['frames']), n, 4, 4).transpose(0, 1, 3, 2)  # row-major
        self.skin = np.einsum('ij,fbjk,kl->fbil', UP, F, UP.T)
        self.bones = [b.replace('mixamorig', '') for b in d['bones']]
        self.names = d['names']

    def frame(self, name):
        return next(i for i, n in enumerate(self.names) if n == name)

    def scene_frame(self, i):
        return 1 + DRAPE + MOVE + SETTLE + i

    @property
    def last(self):
        return self.scene_frame(len(self.names) - 1)

    def drive(self, rig, prefix):
        """Key the rig: rest, then to the ball, then the whole swing."""
        idx = {b: i for i, b in enumerate(self.bones)}
        rest = {b.name: np.array(b.matrix_local) for b in rig.data.bones}
        for b in rig.pose.bones:
            b.rotation_mode = 'QUATERNION'
            b.matrix_basis = Matrix.Identity(4)
            for f in (1, 1 + DRAPE):
                b.keyframe_insert('rotation_quaternion', frame=f)
                b.keyframe_insert('location', frame=f)
        last = {}
        for i in range(len(self.names)):
            posed = {}
            for b in rig.data.bones:
                k = idx.get(b.name[len(prefix):])
                base = rest[b.name] if b.parent is None else posed[b.parent.name] @ np.linalg.inv(rest[b.parent.name]) @ rest[b.name]
                posed[b.name] = self.skin[i, k] @ rest[b.name] if k is not None else base
                m = Matrix(np.linalg.inv(base) @ posed[b.name])
                pb = rig.pose.bones[b.name]
                q = m.to_quaternion()
                if b.name in last and last[b.name].dot(q) < 0:
                    q.negate()
                last[b.name] = q
                pb.rotation_quaternion, pb.location = q, m.translation
                for f in ([1 + DRAPE + MOVE, self.scene_frame(0)] if i == 0 else [self.scene_frame(i)]):
                    pb.keyframe_insert('rotation_quaternion', frame=f)
                    pb.keyframe_insert('location', frame=f)

    def blend(self, o, i, prefix):
        """Each vertex's blended bone matrix at moment i, from its weights."""
        idx = {b: k for k, b in enumerate(self.bones)}
        names = {g.index: idx.get(g.name.removeprefix(prefix)) for g in o.vertex_groups}
        M = np.zeros((len(o.data.vertices), 4, 4))
        for v in o.data.vertices:
            w = sorted(((g.weight, names[g.group]) for g in v.groups if names.get(g.group) is not None and g.weight > 0), reverse=True)
            t = sum(x for x, _ in w) or 1
            for x, k in w:
                M[v.index] += self.skin[i, k] * (x / t)
        return M


def coords(me):
    a = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('co', a)
    return a.reshape(-1, 3)


def put(me, P):
    me.vertices.foreach_set('co', np.asarray(P, float).ravel())
    me.update()


def normals(me):
    a = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get('normal', a)
    return a.reshape(-1, 3)


def triangles(me):
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    v, l = np.empty(n * 3, int), np.empty(n * 3, int)
    me.loop_triangles.foreach_get('vertices', v)
    me.loop_triangles.foreach_get('loops', l)
    uv = np.empty(len(me.loops) * 2)
    me.uv_layers.active.data.foreach_get('uv', uv)
    return v.reshape(-1, 3), uv.reshape(-1, 2)[l].reshape(-1, 3, 2)


def paint(uv, vals, size):
    """Fill triangles in texture space with values interpolated from their corners; also which pixels were hit."""
    out = np.zeros((size, size, vals.shape[-1]), np.float32)
    hit = np.zeros((size, size), bool)
    Q = uv * size
    for q, c in zip(Q, vals):
        x0, y0 = np.maximum(np.floor(q.min(0)).astype(int) - 1, 0)
        x1, y1 = np.minimum(np.ceil(q.max(0)).astype(int) + 1, size - 1)
        (ax, ay), (bx, by), (cx, cy) = q
        d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(d) < 1e-9 or x1 < x0 or y1 < y0:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        a = ((by - cy) * (gx - cx) + (cx - bx) * (gy - cy)) / d
        b = ((cy - ay) * (gx - cx) + (ax - cx) * (gy - cy)) / d
        e = 1 - a - b
        k = -0.6 / max(1.0, abs(d)) ** 0.5
        core = (a >= 0) & (b >= 0) & (e >= 0)
        sub, sh = out[y0:y1 + 1, x0:x1 + 1], hit[y0:y1 + 1, x0:x1 + 1]
        use = core | ((a >= k) & (b >= k) & (e >= k) & ~sh)
        sub[use] = (a[..., None] * c[0] + b[..., None] * c[1] + e[..., None] * c[2])[use]
        sh |= use
    return out, hit


def spread(a, hit, n=10):
    """Carry the edge colours outwards, so nothing foreign bleeds in at the seams of the texture."""
    a, hit = a.copy(), hit.copy()
    for _ in range(n):
        s, c = np.zeros_like(a), np.zeros(hit.shape, np.float32)
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            h = np.roll(hit, (dy, dx), (0, 1))
            s += np.roll(a, (dy, dx), (0, 1)) * h[..., None]
            c += h
        new = ~hit & (c > 0)
        a[new] = s[new] / c[new][..., None]
        hit |= new
    return a


unit = lambda a: a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)


def frames_of(low, size):
    """Texture-space maps of a mesh's smooth normal and the directions its texture runs in."""
    me = low.data
    tv, tuv = triangles(me)
    P, N = coords(me), normals(me)
    e1, e2 = P[tv[:, 1]] - P[tv[:, 0]], P[tv[:, 2]] - P[tv[:, 0]]
    d1, d2 = tuv[:, 1] - tuv[:, 0], tuv[:, 2] - tuv[:, 0]
    det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]
    det = np.where(np.abs(det) < 1e-12, 1e-12, det)[:, None]
    dPu = (e1 * d2[:, 1:2] - e2 * d1[:, 1:2]) / det
    dPv = (e2 * d1[:, 0:1] - e1 * d2[:, 0:1]) / det
    mu, mv = np.linalg.norm(dPu, axis=-1), np.linalg.norm(dPv, axis=-1)
    # One smooth direction per point (points on a texture seam get one for each side), exactly as fabric.js works
    # it out in the game. Taken triangle by triangle instead, every fold comes out faceted like crumpled paper.
    area = np.linalg.norm(np.cross(e1, e2), axis=1)[:, None]
    corner = np.concatenate([tv.reshape(-1, 1), np.round(tuv.reshape(-1, 2) * 4096).astype(int)], 1)
    _, who = np.unique(corner, axis=0, return_inverse=True)
    who = who.reshape(-1)
    T, B = np.zeros((who.max() + 1, 3)), np.zeros((who.max() + 1, 3))
    np.add.at(T, who, np.repeat(unit(dPu) * area, 3, 0))
    np.add.at(B, who, np.repeat(unit(dPv) * area, 3, 0))
    Nc = N[tv.reshape(-1)]
    Tc, Bc = T[who], B[who]
    Tc = unit(Tc - Nc * (Tc * Nc).sum(-1, keepdims=True))
    side = np.where((np.cross(Nc, Tc) * Bc).sum(-1) < 0, -1.0, 1.0)[:, None]
    vals = np.concatenate([Nc, Tc, np.repeat(side, 3, 1), np.repeat(np.stack([mu, mv], -1), 3, 0)], -1).reshape(len(tv), 3, 11)
    m, hit = paint(tuv, vals, size)
    n = unit(m[..., :3])
    t = unit(m[..., 3:6])
    b = unit(np.cross(n, t)) * np.where(m[..., 6:7] < 0, -1.0, 1.0)
    return n, t, b, m[..., 9:11], hit


def crease_map(fr, high_me, high_n):
    n, t, b, _, hit = fr
    tv, tuv = triangles(high_me)
    h, hh = paint(tuv, high_n[tv].astype(np.float32), n.shape[0])
    h = unit(h)
    m = np.stack([(h * t).sum(-1), (h * b).sum(-1), np.maximum((h * n).sum(-1), 0.25)], -1)
    ok = hit & hh
    m[~ok] = (0, 0, 1)
    return unit(m), ok


def smooth_mesh(P, E, k, n):
    """Relax points towards their neighbours' average."""
    deg = np.bincount(E.ravel(), minlength=len(P))[:, None]
    for _ in range(n):
        s = np.zeros_like(P)
        np.add.at(s, E[:, 0], P[E[:, 1]])
        np.add.at(s, E[:, 1], P[E[:, 0]])
        P = P + (s / np.maximum(deg, 1) - P) * k
    return P


def edges(me):
    e = np.empty(len(me.edges) * 2, int)
    me.edges.foreach_get('vertices', e)
    return e.reshape(-1, 2)


def colours(pairs, n):
    """Split links into groups that share no point, so each group can be solved at once."""
    used = [0] * n
    out = []
    for i, (a, b) in enumerate(pairs):
        free = ~(used[a] | used[b])
        c = (free & -free).bit_length() - 1
        used[a] |= 1 << c
        used[b] |= 1 << c
        while len(out) <= c:
            out.append([])
        out[c].append(i)
    return [np.array(o) for o in out]


def simulate(low, swing, body, room, want, prefix, slack=1.012, squash=0.55, bend=0.10, weight=0.7, steps=5, rounds=7):
    """
    Run the garment through the swing: links that won't stretch, resist being squashed only a little (so spare
    cloth buckles into folds) and resist bending. Two rules keep it on him however fast he moves: no point may go
    further than room(point) from where his skeleton would carry it (0: sewn in place), nor inside his skin.
    Returns the fine mesh and where every point of it is at each wanted moment.
    """
    high = wear.copy(low, low.name + 'High')
    high.modifiers.clear()
    wear.apply(high, 'SUBSURF', levels=1, uv_smooth='NONE', boundary_smooth='PRESERVE_CORNERS')
    me = high.data
    P0, n = coords(me), len(me.vertices)
    R = np.array([room(v.co) for v in me.vertices])
    key = hashlib.md5(P0.round(5).tobytes() + R.round(4).tobytes() + repr((slack, squash, bend, weight, steps, rounds, want, DRAPE, MOVE, SETTLE, 3)).encode()).hexdigest()[:12]
    kept = os.path.join(CACHE, f'{low.name}_{key}.npz')
    if os.path.exists(kept):
        z = np.load(kept)
        print('SIM', low.name, 'from', os.path.basename(kept))
        return high, {k: z[k] for k in want}
    t0 = time.time()
    E = edges(me)
    # bending: a weak strut across each point, between neighbours on opposite sides of it
    nb = [[] for _ in range(n)]
    for a, b in E:
        nb[a].append(b)
        nb[b].append(a)
    struts = set()
    for i, near in enumerate(nb):
        for a in near:
            da = P0[a] - P0[i]
            far = min(near, key=lambda b: float(np.dot(P0[b] - P0[i], da) / (np.linalg.norm(P0[b] - P0[i]) * np.linalg.norm(da) + 1e-12)))
            if far != a and np.dot(P0[far] - P0[i], da) < 0:
                struts.add((min(a, far), max(a, far)))
    # squares lean out of shape less readily than they fold: brace their corners
    braces = [(q.vertices[0], q.vertices[2]) for q in me.polygons if len(q.vertices) == 4] + [(q.vertices[1], q.vertices[3]) for q in me.polygons if len(q.vertices) == 4]
    links = np.concatenate([E, np.array(braces, int).reshape(-1, 2), np.array(sorted(struts), int).reshape(-1, 2)])
    L = np.linalg.norm(P0[links[:, 0]] - P0[links[:, 1]], axis=1)
    kind = np.repeat([0, 1, 2], [len(E), len(braces), len(struts)])
    L *= np.where(kind < 2, slack, 1.0)
    pull = np.array([1.0, 0.45, bend])[kind]
    push = np.array([squash, 0.2, bend])[kind]
    groups = [(links[g, 0], links[g, 1], L[g], pull[g], push[g]) for g in colours(links.tolist(), n)]
    # how far in his skin is, at rest
    bvh = wear.tree(body)
    N0 = smooth_mesh(normals(me), E, 0.5, 6)
    N0 = unit(N0)
    inside = np.empty(n)
    for i, v in enumerate(P0):
        c, _, _, _ = bvh.find_nearest(Vector(v))
        d = float(np.dot(v - np.array(c), N0[i])) if c is not None else 0.02
        inside[i] = max(0.0, min(0.05, d - 0.0060))
    W = None
    free = R > 1e-4
    # where the skeleton carries each point, moment by moment
    idx = {b: k for k, b in enumerate(swing.bones)}
    gi = {g.index: idx.get(g.name.removeprefix(prefix)) for g in high.vertex_groups}
    W = np.zeros((n, len(swing.bones)))
    for v in me.vertices:
        for g in v.groups:
            if gi.get(g.group) is not None:
                W[v.index, gi[g.group]] += g.weight
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    H = np.concatenate([P0, np.ones((n, 1))], 1)

    def carried(skin):
        M = np.einsum('vb,bij->vij', W, skin[:, :3])
        return np.einsum('vij,vj->vi', M, H), unit(np.einsum('vij,vj->vi', M[:, :, :3], N0))
    rest = np.repeat(np.eye(4)[None], len(swing.bones), 0)
    path = [rest] * DRAPE + [None] * MOVE + [swing.skin[0]] * SETTLE + list(swing.skin)
    A0, B0 = carried(rest)
    A1, B1 = carried(swing.skin[0])
    x = P0 + N0 * 0.0006 * np.sin(P0 @ np.array([310.0, 170.0, 230.0]))[:, None]  # a hint of unevenness, for folds to start from
    old = x.copy()
    prev = (A0, B0)
    dt = 1 / 60 / steps
    marks = {DRAPE + MOVE + SETTLE + swing.frame(k): k for k in want}
    out = {}
    for f, skin in enumerate(path[:max(marks) + 1]):
        if skin is None:
            t = wear.sm((f - DRAPE + 1) / MOVE)
            now = (A0 * (1 - t) + A1 * t, unit(B0 * (1 - t) + B1 * t))
        else:
            now = carried(skin)
        for s in range(steps):
            t = (s + 1) / steps
            goal = prev[0] * (1 - t) + now[0] * t
            nrm = unit(prev[1] * (1 - t) + now[1] * t)
            carry = (now[0] - prev[0]) / steps
            v = (x - old - carry) * 0.90 + carry  # drag is against him, not the world
            old = x.copy()
            x = x + v
            x[:, 2] -= 9.81 * weight * dt * dt
            for _ in range(rounds):
                for a, b, l, up, dn in groups:
                    d = x[b] - x[a]
                    q = np.sqrt((d * d).sum(1)) + 1e-9
                    e = q - l
                    m = (e * np.where(e > 0, up, dn) / q * 0.5)[:, None] * d
                    x[a] += m
                    x[b] -= m
                off = x - goal
                deep = (off * nrm).sum(1)
                off += np.maximum(0, -inside - deep)[:, None] * nrm
                r = np.sqrt((off * off).sum(1)) + 1e-9
                off *= np.minimum(1, R / r)[:, None]
                x = goal + off
            x[~free] = goal[~free]
        prev = now
        if f % 40 == 0:
            print('SIM', low.name, n, 'points', len(links), 'links, frame', f, 'of', max(marks), round(time.time() - t0), 's', flush=True)
        if f in marks:
            out[marks[f]] = x.copy()
    np.savez_compressed(kept, **out)
    return high, out


def fit(low, high, sims, swing, home, poses, prefix, relax=3, size=MAPS, cap=0.07, give=1.0):
    """
    Turn a simulation into game data. The mesh takes the shape the cloth has at 'home' (undone from the pose,
    so the bones put it back); returns that shape's crease map and, per pose, the crease map and vertex moves.
    """
    E = edges(high.data)
    nl = len(low.data.vertices)
    back = {}
    ease = lambda P: smooth_mesh(P, E, 0.5, relax)
    for k in [home] + poses:
        i = swing.frame(k)
        Ml, Mh = np.linalg.inv(swing.blend(low, i, prefix)), np.linalg.inv(swing.blend(high, i, prefix))
        P = sims[k]
        put(high.data, smooth_mesh(P, E, 0.4, 3))  # folds rather than the facets of the mesh they were worked out on
        N = unit(smooth_mesh(normals(high.data), E, 0.4, 2))
        Nr = unit(np.einsum('vij,vj->vi', Mh[:, :3, :3], N))
        S = ease(P)[:nl]
        R = np.einsum('vij,vj->vi', Ml[:, :3, :3], S) + Ml[:, :3, 3]
        rest_high = np.einsum('vij,vj->vi', Mh[:, :3, :3], P) + Mh[:, :3, 3]
        back[k] = (R, Nr, rest_high)
    give = np.broadcast_to(give, nl)[:, None]  # (0: this part keeps the shape it was made with)
    move = (back[home][0] - coords(low.data)) * give
    base = coords(low.data) + move
    print('FIT', low.name, 'moved cm: mean', round(np.linalg.norm(move, axis=1).mean() * 100, 2), 'max', round(np.linalg.norm(move, axis=1).max() * 100, 2))
    put(low.data, base)
    put(high.data, back[home][2])
    fr = frames_of(low, size)
    maps, moves = {}, {}
    for k in [home] + poses:
        m, ok = crease_map(fr, high.data, back[k][1])
        maps[k] = (m, ok)
        if k != home:
            d = (back[k][0] - back[home][0]) * give
            L = np.linalg.norm(d, axis=1, keepdims=True)
            d *= np.minimum(1, cap / np.maximum(L, 1e-9))
            moves[k] = d
            print('FIT', low.name, k, 'moves cm: mean', round(L.mean() * 100, 2), '95%', round(np.percentile(L, 95) * 100, 2), 'max', round(L.max() * 100, 2))
    return fr, maps, moves


def emboss(m, fr, height):
    """Press a drawn height (metres: seams, stitching, pocket edges) into a crease map."""
    size = height.shape[0]
    mu, mv = np.maximum(fr[3][..., 0], 1e-4) / size, np.maximum(fr[3][..., 1], 1e-4) / size  # metres per pixel
    gy, gx = np.gradient(height)
    lim = lambda a: np.clip(a, -0.7, 0.7)
    out = m.copy()
    out[..., 0] -= lim(gx / mu) * m[..., 2]
    out[..., 1] -= lim(gy / mv) * m[..., 2]
    return unit(out)


def packed(m, ok):
    return spread(m, ok) * 0.5 + 0.5


def write_fit(path, parts):
    """Per garment and vertex: where it is (to find it again in the game), its two moves, how loose it hangs and from what."""
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sI', b'FIT1', len(parts)))
        for name, P, moves, loose, anchor in parts:
            f.write(struct.pack('<8sI', name.encode(), len(P)))
            f.write((np.round(P * 10000)).astype('<i2').tobytes())
            for d in moves:
                f.write(np.clip(np.round(d / 0.08 * 127), -127, 127).astype('i1').tobytes())
            f.write(np.clip(np.round(loose * 255), 0, 255).astype('u1').tobytes())
            f.write(anchor.astype('u1').tobytes())
    print('wrote', os.path.basename(path), os.path.getsize(path), 'bytes')


def sim_shots(out, rig, swing, items, solid):
    """Pictures of the raw simulation (for tuning it)."""
    sc = bpy.context.scene
    keep = {o for o in solid} | {h for h, _, _ in items}
    for o in bpy.data.objects:
        o.hide_render = o not in keep
    for o in solid:
        if not any(m.type == 'ARMATURE' for m in o.modifiers):
            o.modifiers.new('rig', 'ARMATURE').object = rig
        o.color = (0.6, 0.4, 0.3, 1)
    sc.render.engine = 'BLENDER_WORKBENCH'
    sh = sc.display.shading
    sh.light, sh.color_type, sh.show_cavity, sh.cavity_type, sh.show_shadows = 'STUDIO', 'OBJECT', True, 'BOTH', True
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.lens = 85
    sc.render.resolution_x, sc.render.resolution_y = 480, 760
    for h, sims, col in items:
        h.color = (*col, 1)
        h.data.shade_smooth()
    for k in items[0][1]:
        sc.frame_set(swing.scene_frame(swing.frame(k)))
        for h, sims, _ in items:
            put(h.data, sims[k])
        for view, p in (('front', (0, -5.2)), ('side', (-5.2, 0)), ('back', (0, 5.2))):
            cam.location = (p[0], p[1], 1.0)
            cam.rotation_euler = (Vector((0, 0, 0.9)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
            sc.render.filepath = f'{out}_{k.replace(".", "")}_{view}.png'
            bpy.ops.render.render(write_still=True)


def save_grey(im, path, quality):
    im.filepath_raw = path
    im.file_format = 'JPEG'
    im.save(filepath=path, quality=quality)
