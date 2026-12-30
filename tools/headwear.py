# Hats and hair for the golfers, fitted to each one's own skull:
#   models/golfer_real_head.glb, models/golfer_brian_head.glb
# Each has a fitted cap, an adjustable one (open at the back, with its strap), a visor, their badges, and the skin that hair
# and a beard grow from. The game shows one hat, and grows the hair itself (src/hair.js), so every style comes from the same
# small patch: what's in it is how far each point is inside the hairline, the beard's edge, and the rims of the hats.
# All made here from the head in models/golfer_*.glb, so run it after building a golfer:
#   "/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b -P tools/headwear.py [-- preview-folder]
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from golfer_kit import *
from golf_outfit import lerp, sm, table, make, tree

# Where things are on each head (m): brows, ears (top, bottom, front, back), under the nose, the mouth, the chin, the nape
HEADS = {
    'real': dict(brow=1.783, ear=(1.779, 1.714, -0.025, 0.013), nose=1.719, mouth=1.691, lip=(0.031, 0.0105), chin=1.639, nape=1.652, skull=0.0805, cy=-0.032),
    'brian': dict(brow=1.664, ear=(1.653, 1.595, -0.038, -0.001), nose=1.609, mouth=1.582, lip=(0.030, 0.0100), chin=1.537, nape=1.542, skull=0.0785, cy=-0.032),
}
N = 96  # points round a hat
DEG = math.pi / 180


def curve(rows, soft):
    """A line round his head from a few (angle from the front, value) points, the same both sides, rounded off over 'soft' radians."""
    A = np.linspace(-math.pi, math.pi, 1441)[:-1]
    v = np.interp(np.abs(A), [r[0] for r in rows], [r[1] for r in rows])
    k = np.exp(-0.5 * (np.arange(-200, 201) * math.tau / 1440 / soft) ** 2)
    v = np.convolve(np.concatenate([v[-200:], v, v[:200]]), k / k.sum(), 'valid')
    return lambda a: float(np.interp(abs((a + math.pi) % math.tau - math.pi), A[720:], v[720:]))


def build(who):
    M = HEADS[who]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, f'golfer_{who}.glb'))
    face = next(o for o in bpy.data.objects if o.type == 'MESH' and o.data.materials and o.data.materials[0].name.startswith('face'))
    face.parent = None
    for m in list(face.modifiers):
        face.modifiers.remove(m)
    W = face.matrix_world.copy()
    face.data.transform(W)
    face.matrix_world = Matrix.Identity(4)
    remove([o for o in bpy.data.objects if o is not face])
    skin_mat = face.data.materials[0]
    face.name = 'Head'
    T = tree(face)
    cy, brow = M['cy'], M['brow']
    et, eb, ef, eB = M['ear']
    top = max(v.co.z for v in face.data.vertices)
    e0, e1 = (math.atan2(M['skull'], -(y - cy)) for y in (ef, eB))  # how far round his head the ear starts and ends
    c0 = Vector((0, cy, brow + 0.02))
    turn = lambda a: abs((a + math.pi) % math.tau - math.pi)  # 0 at the front, pi at the back

    # Height of a hat's edge: level round his forehead, just clear of his ears, then down behind them over the back of his head
    rim = curve([(0, brow + 0.026), (0.7, brow + 0.024), (e0 - 0.3, lerp(brow + 0.021, et + 0.013, 0.5)), (e0, et + 0.011), (e1 + 0.05, et + 0.006), (e1 + 0.55, lerp(et, eb, 0.52)), (math.pi, eb + 0.019)], 0.18)
    stiff = curve([(0, 0.48), (0.5, 0.52), (1.2, 0.68), (2.2, 0.72), (math.pi, 0.72)], 0.2)

    def skull(d):
        """How far out his head is that way (the skull, not the ears)."""
        h = T.ray_cast(c0 + d * 0.4, -d, 0.4)
        r = (h[0] - c0).length if h[0] is not None else 0.1
        return min(r, M['skull'] / abs(d.x)) if abs(d.x) > 0.3 else r

    # radius of the edge, level, all the way round, evened out
    R0 = []
    for j in range(N):
        a = j / N * math.tau
        r = 0
        for dz in (0, 0.006, 0.012):
            o = Vector((0, cy, rim(a) + dz))
            d = Vector((math.sin(a), -math.cos(a), 0))
            h = T.ray_cast(o + d * 0.4, -d, 0.4)
            q = (h[0] - o).length if h[0] is not None else 0.09
            r = max(r, min(q, M['skull'] / abs(d.x)) if abs(d.x) > 0.3 else q)
        R0.append(r)
    base = R0[:]
    for _ in range(10):
        R0 = [max(base[i], (R0[i - 1] + R0[i] + R0[(i + 1) % N]) / 3) for i in range(N)]
    R0 = [(R0[i - 1] + 2 * R0[i] + R0[(i + 1) % N]) / 4 + 0.0045 for i in range(N)]
    r0 = lambda a: lerp(R0[int(a / math.tau * N) % N], R0[(int(a / math.tau * N) + 1) % N], a / math.tau * N % 1)
    zt = top + 0.013

    def crown(a, t):
        """The crown at a round and t up (0 the edge, pi/2 the top): upright in front, where it's stiffened, then rounding over."""
        p = stiff(a)
        zr = rim(a)
        r = r0(a) * max(0, math.cos(t)) ** p
        q = Vector((math.sin(a) * r, cy - math.cos(a) * r, zr + (zt - zr) * math.sin(t)))
        d = q - c0
        L = d.length
        d.normalize()
        return c0 + d * max(L, skull(d) + 0.0055)

    up = lambda a, h: math.asin(min(1, h / (zt - rim(a))))  # how far up the crown a height above the edge is

    def even(vs, rows):
        """Smooth over the bumps of his skull, never closer in than it was."""
        G = np.array([v[:] for v in vs]).reshape(rows, N, 3)
        C = np.array(c0[:])
        D = G - C
        R = np.linalg.norm(D, axis=-1)
        U = D / R[..., None]
        keep = R.copy()
        for _ in range(8):
            Q = np.vstack([R[:1], R, R[-1:]])
            S = (R + np.roll(R, 1, 1) + np.roll(R, -1, 1) + Q[:-2] + Q[2:]) / 5
            S[0] = R[0]
            R = np.maximum(keep - 0.0012, S)
        return [Vector(q) for q in (C + U * R[..., None]).reshape(-1, 3)]

    def grid(fs, q, rows):
        for i in range(rows - 1):
            for j in range(N):
                a, b = q + i * N + j, q + i * N + (j + 1) % N
                fs.append([a, b, b + N, a + N])

    def lining(vs, fs, row, inward=0.0032, deep=0.018, down=False):
        """The inside of an edge (the sweatband), so it has a thickness."""
        n0 = len(vs)
        s = -1 if down else 1
        for k in range(2):
            for j in range(N):
                p = vs[row + j]
                d = Vector((p.x, p.y - cy, 0)).normalized()
                vs.append(p - d * (inward + 0.0008 * k) + Vector((0, 0, s * (0.0004 + deep * k))))
        for j in range(N):
            k = (j + 1) % N
            for f in ([k + row, j + row, n0 + j, n0 + k], [n0 + k, n0 + j, n0 + N + j, n0 + N + k]):
                fs.append(f[::-1] if down else f)

    def bill(vs, fs):
        """Springs from the front of the edge: curved across, dipping a little."""
        span, rows = 16, 8
        q = len(vs)
        reach = 0.074
        for s in (1, -1):
            for i in range(rows + 1):
                t = i / rows
                for j in range(-span, span + 1):
                    u = j / span
                    a = u * 58 * DEG
                    e = crown(a % math.tau, 0)
                    full = max(0, 1 - abs(u) ** 2.4) ** 0.5
                    p = Vector((e.x * (1 + 0.04 * t * full), e.y - reach * full * t, e.z + 0.001))
                    p.z -= full * (0.006 * t + 0.008 * t * t) + 0.036 * u * u * t ** 0.85 * full ** 0.7
                    p.z += s * 0.0014 * (0.5 if t == 1 else 1)
                    if t == 0:
                        p.y += 0.002
                    vs.append(p)
        w = 2 * span + 1
        B = (rows + 1) * w
        for k in range(2):
            for i in range(rows):
                for j in range(w - 1):
                    a = q + k * B + i * w + j
                    f = [a, a + 1, a + w + 1, a + w]
                    fs.append(f[::-1] if k == 0 else f)
        for j in range(w - 1):
            a = q + rows * w + j
            fs.append([a + B, a + B + 1, a + 1, a])

    HOLE = 34 * DEG  # half the width of the opening at the back of the adjustable one

    def arch(a):
        x = (math.pi - turn(a)) / HOLE
        return 0.060 * math.sqrt(1 - x * x) if x < 1 else 0

    def cap(name, open_back):
        rows = 17
        vs, fs = [], []
        for i in range(rows):
            u = i / (rows - 1)
            for j in range(N):
                a = j / N * math.tau
                t0 = up(a, arch(a)) if open_back else 0
                vs.append(crown(a, lerp(t0, math.pi / 2, u)))
        vs = even(vs, rows)
        grid(fs, 0, rows)
        lining(vs, fs, 0)
        tip = Vector(vs[(rows - 1) * N]) + Vector((0, 0, 0.0003))  # the button
        q = len(vs)
        for r, z in ((0.0068, 0.0), (0.0060, 0.0026), (0.0030, 0.0038)):
            vs += [tip + Vector((math.cos(k / 12 * math.tau) * r, math.sin(k / 12 * math.tau) * r, z)) for k in range(12)]
        for k in range(2):
            for i in range(12):
                fs.append([q + k * 12 + i, q + k * 12 + (i + 1) % 12, q + (k + 1) * 12 + (i + 1) % 12, q + (k + 1) * 12 + i])
        fs.append([q + 24 + i for i in range(12)])
        bill(vs, fs)
        if open_back:  # the strap across it
            q, n = len(vs), 14
            for i in range(n + 1):
                a = math.pi + lerp(-1, 1, i / n) * (HOLE + 0.10)
                d = Vector((math.sin(a), -math.cos(a), 0))
                for h, off in ((0.0006, 0.0), (0.0006, 0.0016), (0.0165, 0.0016), (0.0165, 0.0)):
                    p = Vector((0, cy, rim(a) + h)) + d * (r0(a) + off - 0.0002)
                    vs.append(p)
            for i in range(n):
                for k in range(4):
                    a, b = q + i * 4 + k, q + i * 4 + (k + 1) % 4
                    fs.append([a, a + 4, b + 4, b])
        return make(name, vs, fs)

    # How tall the visor is
    band = curve([(0, 0.052), (0.45, 0.050), (1.15, 0.036), (1.9, 0.029), (math.pi, 0.027)], 0.2)

    def visor():
        rows = 7
        vs, fs = [], []
        for i in range(rows):
            for j in range(N):
                a = j / N * math.tau
                vs.append(crown(a, lerp(0, up(a, band(a)), i / (rows - 1))))
        vs = even(vs, rows)
        grid(fs, 0, rows)
        lining(vs, fs, 0, deep=0.020)
        lining(vs, fs, (rows - 1) * N, 0.0024, 0.016, True)
        bill(vs, fs)
        return make('Visor', vs, fs)

    def badge(hat, z, k, name):
        """Our own little emblem, a flag on its pin, lying on the hat."""
        CT = tree(hat)
        vs, fs = [], []
        for pts in ([(-0.0085, -0.014), (-0.0062, -0.014), (-0.0062, 0.017), (-0.0085, 0.017)], [(-0.0062, 0.017), (0.0125, 0.0105), (-0.0062, 0.0035)]):
            P2 = [Vector((x, y)) * k for x, y in pts]
            g = 7
            rows = [[P2[0].lerp(P2[1], b).lerp(P2[3].lerp(P2[2], b), a / g) for b in range(2)] for a in range(g + 1)] if len(P2) == 4 else \
                   [[P2[0].lerp(P2[1], a / g).lerp(P2[2].lerp(P2[1], a / g), b / 3) for b in range(4)] for a in range(g + 1)]
            q, w = len(vs), len(rows[0])
            for row in rows:
                for p in row:
                    h = CT.ray_cast(Vector((p.x, -0.6, z + p.y)), Vector((0, 1, 0)))
                    n = h[1] if h[1].y < 0 else -h[1]
                    vs.append(h[0] + n * 0.0010)
            for a in range(g):
                for b in range(w - 1):
                    fs.append([q + a * w + b, q + a * w + b + 1, q + (a + 1) * w + b + 1, q + (a + 1) * w + b])
        o = make(name, vs, fs)
        for p in o.data.polygons:
            if p.normal.y > 0:
                p.flip()
        return o

    hats = [cap('Cap', False), cap('CapBack', True), visor()]
    marks = [badge(hats[0], rim(0) + 0.036, 1.05, 'CapBadge'), badge(hats[1], rim(0) + 0.036, 1.05, 'CapBackBadge'), badge(hats[2], rim(0) + 0.027, 0.85, 'VisorBadge')]

    # ── The skin that hair grows from ──
    line = [(0, brow + 0.060), (0.42, brow + 0.061), (0.78, brow + 0.054), (e0 - 0.46, brow + 0.034), (e0 - 0.27, brow + 0.004), (e0 - 0.17, et - 0.026), (e0 - 0.06, et - 0.030),
            (e0 + 0.03, et + 0.003), (e1 - 0.04, et + 0.002), (e1 + 0.07, et - 0.022), (e1 + 0.22, eb + 0.002), (e1 + 0.48, M['nape'] + 0.012), (math.pi, M['nape'])]
    high = [(0, M['nose'] - 0.003), (0.20, M['nose'] - 0.002), (0.34, M['mouth'] + 0.021), (0.48, M['mouth'] + 0.011), (0.80, M['mouth'] + 0.018), (1.10, M['mouth'] + 0.036), (e0 - 0.26, et - 0.030), (e0 - 0.14, et - 0.008), (math.pi, et - 0.008)]
    low = [(0, M['chin'] - 0.007), (0.5, M['chin'] - 0.004), (0.9, M['chin'] + 0.010), (1.25, M['chin'] + 0.034), (e0, eb - 0.004), (math.pi, eb)]

    line, high, low = curve(line, 0.05), curve(high, 0.05), curve(low, 0.06)

    def edge(tab, a, z):
        """How far above a line (m), measured square to it."""
        s = (tab(a + 0.02) - tab(a - 0.02)) / (0.04 * 0.09)
        return (z - tab(a)) / math.sqrt(1 + s * s)

    def ear(c):
        return abs(c.x) > M['skull'] - 0.001 and ef - 0.004 < c.y < eB + 0.012 and eb - 0.01 < c.z < et + 0.004

    def grown(c):
        a = math.atan2(abs(c.x), -(c.y - cy))
        hair = -0.02 if ear(c) else edge(line, a, c.z)
        lw, lh = M['lip']
        lips = (math.hypot(c.x / lw, (c.z - M['mouth']) / (lh * 0.72)) - 1) * lh * 0.9 if c.y < -0.09 else 1
        beard = -0.02 if ear(c) else min(edge(high, a, c.z) * -1, edge(low, a, c.z), lips, (e0 - 0.01 - a) * 0.08)
        return hair, beard

    hair = wear.copy(face, 'Hair')

    def only(bm, b):
        G = {v: grown(v.co) for v in bm.verts}
        b.ops.delete(bm, geom=[f for f in bm.faces if all(max(G[v]) < -0.004 for v in f.verts)], context='FACES')
    edit(hair, only)
    decimate(hair, min(1, 2600 / wear.tris(hair)))
    smooth(hair)
    hair.data.uv_layers.active.name = 'UVMap'
    while len(hair.data.uv_layers) > 1:
        hair.data.uv_layers.remove(hair.data.uv_layers[-1])
    maps = [hair.data.uv_layers.new(name=n) for n in ('grown', 'rims', 'more')]
    maps = [hair.data.uv_layers[n].data for n in ('grown', 'rims', 'more')]
    for l in hair.data.loops:
        c = hair.data.vertices[l.vertex_index].co
        a = math.atan2(c.x, -(c.y - cy)) % math.tau
        g = grown(c)
        h = c.z - rim(a)
        # above the open-backed cap's edge, the opening not counted
        x = (math.pi - turn(a)) / (HOLE - 0.03)
        hole = -abs(math.hypot(x, h / 0.057) - 1) * 0.045 if h > 0.016 and x < 1 and math.hypot(x, h / 0.057) < 1 else h
        # (glTF keeps pictures the other way up: 1 - v)
        for m, (p, q) in zip(maps, (g, (h, hole), (h - band(a), sm((c.z - et - 0.012) / 0.05)))):
            m[l.index].uv = (p, 1 - q)
    print('HAIR', who, wear.tris(hair), 'tris')
    hair.data.materials.clear()
    hair.data.materials.append(bpy.data.materials.new('hair'))

    # ── Pictures: one for all three hats ──
    whole = wear.join([wear.copy(o, 'x') for o in hats], 'All')
    wear.unwrap(whole, 0.004)
    uv = np.array([l.uv[:] for l in whole.data.uv_layers.active.data])
    at = 0
    size = 1024
    grey = np.ones((size, size), np.float32)
    deep = np.zeros((size, size), np.float32)
    px = 0
    for i, o in enumerate(hats):
        n = len(o.data.loops)
        while o.data.uv_layers:
            o.data.uv_layers.remove(o.data.uv_layers[0])
        o.data.uv_layers.new(name='UVMap')
        o.data.uv_layers.active.data.foreach_set('uv', uv[at:at + n].ravel())
        at += n
        pos, hit = wear.position_map(o, size)
        k, h = stitched(pos, cy, rim, r0, i == 2, brow)
        grey[hit], deep[hit] = k[hit], h[hit]
        step = np.linalg.norm(np.diff(pos, axis=1), axis=-1)[hit[:, 1:] & hit[:, :-1]]
        px = float(np.median(step))
    bpy.data.objects.remove(whole, do_unlink=True)
    gy, gx = np.gradient(deep)
    nrm = np.stack([-gx / px, -gy / px, np.ones_like(gx)], -1)
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    im = image('cap', enc(grey[..., None] * np.ones(3, np.float32)))
    im_n = image('cap_n', nrm * 0.5 + 0.5, data=True)
    for i, o in enumerate(hats):
        smooth(o)
        if i == 0:
            material(o, 'cap', im, im_n, 0.8, tint=WEAR['cap'])
        else:
            o.data.materials.clear()
            o.data.materials.append(hats[0].data.materials[0])
            o.data.polygons.foreach_set('material_index', [0] * len(o.data.polygons))
        print('HAT', who, o.name, wear.tris(o), 'tris')
    material(marks[0], 'trim', None, None, 0.7, tint=WEAR['trim'])
    for o in marks[1:]:
        o.data.materials.clear()
        o.data.materials.append(marks[0].data.materials[0])
    return face, hats, marks, hair


def stitched(pos, cy, rim, r0, visor, brow):
    """Six panels with their seams and rows of stitching, eyelets, the sweatband's line round the edge and rows round the bill: (shade, height in m)."""
    x, y, z = pos[..., 0], pos[..., 1] - cy, pos[..., 2]
    r = np.hypot(x, y)
    a = np.arctan2(x, -y)
    A = np.linspace(0, math.tau, 181)
    near = np.interp(a % math.tau, A, [r0(q % math.tau) for q in A])
    edge = np.interp(a % math.tau, A, [rim(q) for q in A])
    bill = (r > near + 0.0035) & (z < edge + 0.004) & (np.abs(a) < 1.1)
    k, h = np.ones(x.shape, np.float32), np.zeros(x.shape, np.float32)

    def cut(d, w, dark, deep, on):
        nonlocal k, h
        g = np.exp(-(d / w) ** 2)
        k = np.where(on, k * (1 - dark * g), k)
        h = np.where(on, h + deep * g, h)
    for i in range(1 if visor else 6):
        s = i * math.pi / 3
        if not visor:
            d = np.sin(a - s) * r
            on = (np.cos(a - s) > 0) & ~bill
            cut(d, 0.0009, 0.34, -0.0005, on)
            cut(np.abs(d) - 0.0042, 0.0006, 0.10, -0.00025, on)
            e = s + math.pi / 6
            el = np.hypot(np.sin(a - e) * r, r - 0.052)
            on = (np.cos(a - e) > 0) & (z > brow + 0.05) & ~bill
            cut(el - 0.0030, 0.0010, 0.30, 0.0005, on)
            cut(el, 0.0016, 0.55, -0.0006, on)
    cut(z - edge - 0.0075, 0.0006, 0.10, -0.00022, ~bill)
    for i in range(6):
        cut(np.hypot(x * 0.80, y) - (r0(0) + 0.009 + i * 0.0098), 0.0006, 0.11, -0.00022, bill)
    return k, h


def look(who, face, hats, marks, hair, folder):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x = sc.render.resolution_y = 600
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.82, 0.9, 1)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3; sun.rotation_euler = (0.8, 0.2, -0.5); sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.lens = 85; sc.collection.objects.link(cam); sc.camera = cam
    hair.hide_render = True
    c = Vector((0, -0.045, HEADS[who]['brow'] + 0.0))
    for i, o in enumerate(hats):
        for p, q in zip(hats, marks):
            p.hide_render = q.hide_render = p is not o
        for n, (th, h) in {'front': (8, 0.02), 'quarter': (42, 0.05), 'side': (90, 0.02), 'back': (155, 0.12)}.items():
            d = Vector((math.sin(th * DEG), -math.cos(th * DEG), 0)) * 1.05
            cam.location = c + d + Vector((0, 0, h))
            cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
            sc.render.filepath = os.path.join(folder, f'{who}_{i}{o.name}_{n}.png')
            bpy.ops.render.render(write_still=True)


for who in HEADS:
    face, hats, marks, hair = build(who)
    if ARGS:
        look(who, face, hats, marks, hair, ARGS[0])
        continue
    remove([face])
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in hats + marks + [hair]:
        o.select_set(True)
    f = os.path.join(OUT, f'golfer_{who}_head.glb')
    bpy.ops.export_scene.gltf(filepath=f, use_selection=True, export_format='GLB', export_animations=False, export_yup=True, export_image_format='JPEG', export_image_quality=82,
                              export_draco_mesh_compression_enable=True, export_draco_position_quantization=14, export_draco_texcoord_quantization=14, export_draco_normal_quantization=10)
    print('wrote', os.path.basename(f), os.path.getsize(f), 'bytes')
