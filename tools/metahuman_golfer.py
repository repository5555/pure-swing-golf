# Builds the realistic golfer from the MetaHuman made in Unreal and puts the captured Mixamo swings on it:
#   models/golfer_real.glb       the character + full swing (from models/mixamo/golf_drive.fbx)
#   models/golfer_real_putt.glb  putting stroke only (from models/mixamo/golf_putt.fbx)
# Reads the raw Unreal exports in assets/raw/unreal/GolferLab/Lab/out/export (git-ignored).
# Run from the project folder (Git Bash):
#   "/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b -P tools/metahuman_golfer.py [-- preview.png]
import bpy, os, sys, math
import numpy as np
from mathutils import Matrix, Vector, Quaternion
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
import golf_outfit as wear
SRC = os.path.join(ROOT, 'models', 'mixamo')
OUT = os.path.join(ROOT, 'models')
EXP = os.path.join(ROOT, 'assets', 'raw', 'unreal', 'GolferLab', 'Lab', 'out', 'export')
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
P = 'mixamorig:'

# colours are linear
HAIR = (0.050, 0.026, 0.014)
BROW = (0.045, 0.026, 0.016)
STUBBLE = (0.075, 0.048, 0.032)
# what he wears to start with; the game can recolour each piece (see OUTFIT in src/golfer.js)
WEAR = {'shirt': (0.045, 0.21, 0.52), 'slacks': (0.012, 0.018, 0.042), 'cap': (0.86, 0.86, 0.86), 'shoes': (0.86, 0.86, 0.86),
        'glove': (0.88, 0.88, 0.87), 'belt': (0.012, 0.011, 0.010), 'trim': (0.012, 0.018, 0.042), 'soles': (0.62, 0.62, 0.62)}
CLOTH_KEEP = 0.34  # fraction of the clothes' triangles to keep


# ── Loading ──
def load(name):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(EXP, name, name + '.gltf'))
    new = [o for o in bpy.data.objects if o not in before]
    for o in [o for o in new if o.type == 'MESH' and o.name.startswith('Icosphere')]:
        new.remove(o)
        bpy.data.objects.remove(o, do_unlink=True)
    mesh = next(o for o in new if o.type == 'MESH')
    arm = next((o for o in new if o.type == 'ARMATURE'), None)
    bpy.context.view_layer.update()
    mw = mesh.matrix_world.copy()
    mesh.parent = None
    for m in list(mesh.modifiers):
        mesh.modifiers.remove(m)
    mesh.data.transform(mw)
    mesh.matrix_world = Matrix.Identity(4)
    mesh.animation_data_clear()
    return mesh, arm


def edit(o, fn):
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(o.data)
    r = fn(bm, bmesh)
    bm.to_mesh(o.data)
    bm.free()
    o.data.update()
    return r


def weld(o, d=1e-5):
    edit(o, lambda bm, b: b.ops.remove_doubles(bm, verts=bm.verts, dist=d))


def keep_materials(o, test):
    ids = {i for i, s in enumerate(o.material_slots) if s.material and test(s.material.name)}

    def fn(bm, b):
        b.ops.delete(bm, geom=[f for f in bm.faces if f.material_index not in ids], context='FACES')
    edit(o, fn)


def smooth(o):
    if 'custom_normal' in o.data.attributes:
        o.data.attributes.remove(o.data.attributes['custom_normal'])
    o.data.shade_smooth()


# ── Skeleton: Mixamo's bone names at the MetaHuman's joints ──
FINGERS = [('Thumb', 'thumb'), ('Index', 'index'), ('Middle', 'middle'), ('Ring', 'ring'), ('Pinky', 'pinky')]
JOINTS = {'Hips': 'pelvis', 'Spine': 'spine_01', 'Spine1': 'spine_03', 'Spine2': 'spine_05', 'Neck': 'neck_01', 'Head': 'head'}
PARENT = {'Spine': 'Hips', 'Spine1': 'Spine', 'Spine2': 'Spine1', 'Neck': 'Spine2', 'Head': 'Neck'}
for S, s in (('Left', 'l'), ('Right', 'r')):
    for a, b, p in (('Shoulder', 'clavicle', 'Spine2'), ('Arm', 'upperarm', S + 'Shoulder'), ('ForeArm', 'lowerarm', S + 'Arm'),
                    ('Hand', 'hand', S + 'ForeArm'), ('UpLeg', 'thigh', 'Hips'), ('Leg', 'calf', S + 'UpLeg'),
                    ('Foot', 'foot', S + 'Leg'), ('ToeBase', 'ball', S + 'Foot')):
        JOINTS[S + a] = b + '_' + s
        PARENT[S + a] = p
    for F, f in FINGERS:
        for i in (1, 2, 3):
            JOINTS[f'{S}Hand{F}{i}'] = f'{f}_0{i}_{s}'
            PARENT[f'{S}Hand{F}{i}'] = S + 'Hand' if i == 1 else f'{S}Hand{F}{i - 1}'
# joints that sit between two of ours share their pull
SHARED = {'spine_02': (('Spine', 0.5), ('Spine1', 0.5)), 'spine_04': (('Spine1', 0.5), ('Spine2', 0.5)),
          'neck_02': (('Neck', 0.5), ('Head', 0.5))}
for S, s in (('Left', 'l'), ('Right', 'r')):
    # the forearm turns gradually towards the hand (the game turns this extra bone half as far as the hand)
    JOINTS[S + 'ForeArmTwist'] = 'lowerarm_twist_01_' + s
    PARENT[S + 'ForeArmTwist'] = S + 'ForeArm'
BY_JOINT = {v: k for k, v in JOINTS.items()}


def weight_map(arm):
    """Every MetaHuman bone → the bone(s) of ours that carry its skin."""
    out = {}
    for b in arm.data.bones:
        q = b
        while q and q.name not in BY_JOINT and q.name not in SHARED:
            q = q.parent
        if q is None:
            out[b.name] = (('Hips', 1.0),)
        elif q.name in SHARED:
            out[b.name] = SHARED[q.name]
        else:
            out[b.name] = ((BY_JOINT[q.name], 1.0),)
    return out


def remap_weights(o, arm):
    wm = weight_map(arm)
    names = [g.name for g in o.vertex_groups]
    W = []
    for v in o.data.vertices:
        d = {}
        for g in v.groups:
            for n, k in wm.get(names[g.group], (('Hips', 1.0),)):
                d[n] = d.get(n, 0) + g.weight * k
        W.append(d)
    set_weights(o, W)


def set_weights(o, W):
    o.vertex_groups.clear()
    vg = {}
    for i, d in enumerate(W):
        top = sorted(d.items(), key=lambda e: -e[1])[:4]
        t = sum(w for _, w in top) or 1
        for n, w in top:
            if w / t < 0.004:
                continue
            if n not in vg:
                vg[n] = o.vertex_groups.new(name=P + n)
            vg[n].add([i], w / t, 'REPLACE')


def get_weights(o):
    names = [g.name[len(P):] for g in o.vertex_groups]
    return [{names[g.group]: g.weight for g in v.groups} for v in o.data.vertices]


def build_rig(mh, src, body):
    """The new skeleton. Each bone keeps the capture's roll, so the game's posture turns act the same way."""
    heads = {b.name: mh.matrix_world @ b.head_local for b in mh.data.bones}
    H = {n: heads[j] for n, j in JOINTS.items()}
    # fingertips: as far along the last joint as the skin goes
    tips = {}
    W = get_weights(body)
    for S in ('Left', 'Right'):
        for F, _ in FINGERS:
            n = f'{S}Hand{F}'
            d = (H[n + '3'] - H[n + '2']).normalized()
            L = max((d.dot(v.co - H[n + '3']) for v, w in zip(body.data.vertices, W) if w.get(n + '3', 0) > 0.5), default=0.025)
            tips[n + '4'] = H[n + '3'] + d * (L - 0.004)
    data = bpy.data.armatures.new('rig')
    rig = bpy.data.objects.new('rig', data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    top = max(v.co.z for o in bpy.data.objects if o.type == 'MESH' and o.name == 'Head' for v in o.data.vertices)
    ends = {'Hips': H['Spine'], 'Spine': H['Spine1'], 'Spine1': H['Spine2'], 'Spine2': H['Neck'], 'Neck': H['Head'],
            'Head': Vector((0, H['Head'].y, top))}
    for S in ('Left', 'Right'):
        chain = ['Shoulder', 'Arm', 'ForeArm', 'Hand']
        for a, b in zip(chain, chain[1:]):
            ends[S + a] = H[S + b]
        ends[S + 'Hand'] = H[S + 'HandMiddle1']
        ends[S + 'ForeArmTwist'] = H[S + 'Hand']
        for a, b in (('UpLeg', 'Leg'), ('Leg', 'Foot'), ('Foot', 'ToeBase')):
            ends[S + a] = H[S + b]
        d = H[S + 'ToeBase'] - H[S + 'Foot']
        ends[S + 'ToeBase'] = H[S + 'ToeBase'] + Vector((d.x, d.y, 0)).normalized() * 0.07
        for F, _ in FINGERS:
            for i in (1, 2, 3):
                n = f'{S}Hand{F}{i}'
                ends[n] = H[f'{S}Hand{F}{i + 1}'] if i < 3 else tips[f'{S}Hand{F}4']
    sb = {b.name: b for b in src.data.bones}
    order = list(PARENT)
    eb = {}
    for n in ['Hips'] + order:
        e = data.edit_bones.new(P + n)
        e.head, e.tail = H[n], ends[n]
        s = sb.get(P + n) or sb[P + n.replace('Twist', '')]
        R = (src.matrix_world @ s.matrix_local).to_quaternion()
        y = R @ Vector((0, 1, 0))
        d = (e.tail - e.head).normalized()
        e.align_roll(y.rotation_difference(d) @ (R @ Vector((0, 0, 1))))
        eb[n] = e
    for n, t in tips.items():
        e = data.edit_bones.new(P + n)
        q = eb[n[:-1] + '3']
        e.head, e.tail, e.roll = t, t + (q.tail - q.head).normalized() * 0.01, q.roll
        eb[n] = e
        PARENT[n] = n[:-1] + '3'
    for n, p in PARENT.items():
        eb[n].parent = eb[p]
    bpy.ops.object.mode_set(mode='OBJECT')
    return rig


def round_off(o):
    """One level of smoothing, so the outline of the hair is round rather than faceted."""
    weld(o, 1e-4)
    bpy.context.view_layer.objects.active = o
    m = o.modifiers.new('s', 'SUBSURF')
    m.levels = m.render_levels = 1
    bpy.ops.object.modifier_apply(modifier=m.name)
    smooth(o)


def bind(o, rig):
    o.parent = rig
    m = o.modifiers.new('rig', 'ARMATURE')
    m.object = rig


# ── Hair: fitted from the head it was modelled on to his ──
def fit_to_head(objs, legacy, head):
    """Move each point the way the nearby skin moved between the two heads (same layout, matched by UV)."""
    def uv_points(o, face_only):
        uv = o.data.uv_layers.active.data
        pts = {}
        for p in o.data.polygons:
            if face_only and not face_only(o, p):
                continue
            for l in p.loop_indices:
                pts.setdefault(o.data.loops[l].vertex_index, uv[l].uv.copy())
        return pts
    face = lambda o, p: 'Head' in (o.material_slots[p.material_index].material.name if o.material_slots[p.material_index].material else '')
    has = any('Head' in (s.material.name if s.material else '') for s in legacy.material_slots)
    A = uv_points(legacy, face if has else None)
    B = uv_points(head, None)
    kb = KDTree(len(B))
    for i, u in B.items():
        kb.insert((u.x, u.y, 0), i)
    kb.balance()
    src, off = [], []
    for i, u in A.items():
        _, j, d = kb.find((u.x, u.y, 0))
        if d < 0.004:
            src.append(legacy.data.vertices[i].co.copy())
            off.append(head.data.vertices[j].co - legacy.data.vertices[i].co)
    ks = KDTree(len(src))
    for i, c in enumerate(src):
        ks.insert(c, i)
    ks.balance()
    print('FIT', len(src), 'matched of', len(A), 'median move', sorted(o.length for o in off)[len(off) // 2])
    for o in objs:
        for v in o.data.vertices:
            near = ks.find_n(v.co, 40)
            w = [1 / (d * d + 1e-4) for _, _, d in near]
            t = sum(w)
            v.co = v.co + sum((off[i] * k for (_, i, _), k in zip(near, w)), Vector()) / t


# ── Clothes and what they hide ──
def split_clothes(cloth):
    """Loose pieces → shirt or shorts, told apart by how high they sit."""
    weld(cloth, 1e-4)
    me = cloth.data
    parent = list(range(len(me.vertices)))

    def root(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for e in me.edges:
        a, b = root(e.vertices[0]), root(e.vertices[1])
        parent[a] = b
    comp = {}
    for v in me.vertices:
        comp.setdefault(root(v.index), []).append(v.co.z)
    top = {c: max(z) for c, z in comp.items()}
    shirt = {c for c in comp if top[c] > 1.2}
    print('PIECES', {c: (len(z), round(min(z), 2), round(max(z), 2)) for c, z in comp.items()})
    out = []
    for name, inside in (('Shirt', True), ('Shorts', False)):
        o = cloth.copy()
        o.data = me.copy()
        o.name = name
        bpy.context.scene.collection.objects.link(o)

        def fn(bm, b, inside=inside):
            bm.verts.ensure_lookup_table()
            b.ops.delete(bm, geom=[v for v in bm.verts if (root(v.index) in shirt) != inside], context='VERTS')
        edit(o, fn)
        out.append(o)
    bpy.data.objects.remove(cloth, do_unlink=True)
    return out


def decimate(o, ratio):
    bpy.context.view_layer.objects.active = o
    m = o.modifiers.new('d', 'DECIMATE')
    m.ratio = ratio
    bpy.ops.object.modifier_apply(modifier=m.name)


def transfer_weights(o, body, W, soften=4):
    """Clothes move with the skin under them."""
    bvh = BVHTree.FromPolygons([v.co for v in body.data.vertices], [p.vertices[:] for p in body.data.polygons])
    out = []
    for v in o.data.vertices:
        c, _, i, _ = bvh.find_nearest(v.co)
        ids = body.data.polygons[i].vertices
        w = [1 / ((body.data.vertices[j].co - c).length + 1e-4) for j in ids]
        t = sum(w)
        d = {}
        for j, k in zip(ids, w):
            for n, x in W[j].items():
                d[n] = d.get(n, 0) + x * k / t
        out.append(d)
    # even out across the cloth, so it bends in broad folds rather than following every skin crease
    nb = [[] for _ in out]
    for e in o.data.edges:
        a, b = e.vertices
        nb[a].append(b)
        nb[b].append(a)
    for _ in range(soften):
        new = []
        for i, d in enumerate(out):
            s = {n: x * 0.5 for n, x in d.items()}
            for j in nb[i]:
                for n, x in out[j].items():
                    s[n] = s.get(n, 0) + x * 0.5 / len(nb[i])
            new.append(s if nb[i] else d)
        out = new
    set_weights(o, out)


def hide_covered(o, clothes, margin=lambda c: 0.028, sure=lambda c: False, never=lambda c: False):
    """Delete the skin well under the clothes; it can't be seen and could only poke through."""
    trees = [BVHTree.FromPolygons([v.co for v in c.data.vertices], [p.vertices[:] for p in c.data.polygons]) for c in clothes]
    cov = []
    for v in o.data.vertices:
        hit = False
        for t in trees:
            r = t.ray_cast(v.co + v.normal * 0.0005, v.normal, 0.09)
            r2 = t.find_nearest(v.co, 0.012)
            hit = hit or r[0] is not None or (r2[0] is not None and (r2[0] - v.co).dot(v.normal) > 0)
        cov.append(hit)
    # a few stray misses inside the clothes don't count as showing
    nb = [[] for _ in cov]
    for e in o.data.edges:
        a, b = e.vertices
        nb[a].append(b)
        nb[b].append(a)
    for _ in range(3):
        cov = [c or (nb[i] and sum(cov[j] for j in nb[i]) > len(nb[i]) * 0.55) for i, c in enumerate(cov)]
    shown = [v.co for v, c in zip(o.data.vertices, cov) if not c]
    if shown:  # keep a margin of skin inside every sleeve, collar and hem
        k = KDTree(len(shown))
        for i, c in enumerate(shown):
            k.insert(c, i)
        k.balance()
        cov = [c and k.find(v.co)[2] > margin(v.co) for v, c in zip(o.data.vertices, cov)]
    cov = [(c or sure(v.co)) and not never(v.co) for v, c in zip(o.data.vertices, cov)]
    n0 = len(o.data.polygons)

    def fn(bm, b):
        bm.verts.ensure_lookup_table()
        b.ops.delete(bm, geom=[bm.verts[i] for i, c in enumerate(cov) if c], context='VERTS')
    edit(o, fn)
    print('HIDE', o.name, n0, '→', len(o.data.polygons))


# ── Textures ──
def pixels(path, size, data=False):
    im = bpy.data.images.load(path)
    im.alpha_mode = 'CHANNEL_PACKED'
    if data:
        im.colorspace_settings.name = 'Non-Color'
    if tuple(im.size) != (size, size):
        im.scale(size, size)
    a = np.array(im.pixels[:], dtype=np.float32).reshape(size, size, 4)
    bpy.data.images.remove(im)
    return a


def image(name, a, alpha=False, data=False):
    h, w = a.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=alpha)
    if data:
        im.colorspace_settings.name = 'Non-Color'
    q = np.ones((h, w, 4), np.float32)
    q[..., :a.shape[2]] = a
    im.alpha_mode = 'CHANNEL_PACKED' if alpha else 'STRAIGHT'
    im.pixels = q.ravel()
    im.pack()
    return im


enc = lambda c: np.where(np.asarray(c) <= 0.0031308, np.asarray(c) * 12.92, 1.055 * np.maximum(np.asarray(c), 1e-9) ** (1 / 2.4) - 0.055).astype(np.float32)
dec = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)


def material(o, name, color, normal=None, rough=0.7, alpha=False, strength=1.0, tint=None, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if color is None:
        b.inputs['Base Color'].default_value = (*tint, 1)
    else:
        c = t.nodes.new('ShaderNodeTexImage')
        c.image = color
        if tint:  # grey texture × colour: exported as the material's colour, which the game can change
            x = t.nodes.new('ShaderNodeMix')
            x.data_type, x.blend_type = 'RGBA', 'MULTIPLY'
            x.inputs['Factor'].default_value = 1
            a_in = [i for i in x.inputs if i.type == 'RGBA']
            t.links.new(c.outputs['Color'], a_in[0])
            a_in[1].default_value = (*tint, 1)
            t.links.new(next(q for q in x.outputs if q.type == 'RGBA'), b.inputs['Base Color'])
        else:
            t.links.new(c.outputs['Color'], b.inputs['Base Color'])
    if alpha:
        t.links.new(c.outputs['Alpha'], b.inputs['Alpha'])
        m.surface_render_method = 'DITHERED'
    if normal:
        n = t.nodes.new('ShaderNodeTexImage')
        n.image = normal
        nm = t.nodes.new('ShaderNodeNormalMap')
        nm.inputs['Strength'].default_value = strength
        t.links.new(n.outputs['Color'], nm.inputs['Color'])
        t.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    o.data.materials.clear()
    o.data.materials.append(m)
    o.data.polygons.foreach_set('material_index', [0] * len(o.data.polygons))


def paint_near(head, others, size, reach):
    """Per texture pixel of the face: 1 where hair grows out of the scalp, fading to 0 'reach' metres away."""
    trees = [BVHTree.FromPolygons([v.co for v in c.data.vertices], [p.vertices[:] for p in c.data.polygons]) for c in others]
    val = np.zeros(len(head.data.vertices), np.float32)
    for v in head.data.vertices:
        d = min((r[3] for r in (t.find_nearest(v.co, 0.05) for t in trees) if r[0] is not None), default=1)
        val[v.index] = max(0, min(1, 1.6 - d / reach))
    out = np.zeros((size, size), np.float32)
    uv = head.data.uv_layers.active.data
    head.data.calc_loop_triangles()
    for t in head.data.loop_triangles:
        k = val[list(t.vertices)]
        if k.max() <= 0:
            continue
        q = np.array([uv[l].uv[:] for l in t.loops]) * size
        x0, y0 = np.maximum(np.floor(q.min(0)).astype(int), 0)
        x1, y1 = np.minimum(np.ceil(q.max(0)).astype(int), size - 1)
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        (ax, ay), (bx, by), (cx, cy) = q
        d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(d) < 1e-9 or gx.size == 0:
            continue
        l1 = ((by - cy) * (gx - cx) + (cx - bx) * (gy - cy)) / d
        l2 = ((cy - ay) * (gx - cx) + (ax - cx) * (gy - cy)) / d
        l3 = 1 - l1 - l2
        ins = (l1 >= -0.05) & (l2 >= -0.05) & (l3 >= -0.05)
        sub = out[y0:y1 + 1, x0:x1 + 1]
        sub[ins] = np.maximum(sub[ins], np.clip(l1 * k[0] + l2 * k[1] + l3 * k[2], 0, 1)[ins])
    return out


def mix(rgb, color, a):
    """Blend a linear colour into sRGB pixels."""
    return enc(dec(rgb) * (1 - a[..., None]) + np.array(color, np.float32) * a[..., None])


# ── Retargeting ──
# Upright parts (hips, spine, neck, head, collarbones, feet) stand the same way at rest in both skeletons,
# so they simply turn as much as the capture's do. Limbs hang down here but are held out sideways in the
# capture's rest pose, so those are first aimed the capture's way.
def aimed(short):
    return any(k in short for k in ('Arm', 'Leg', 'Hand'))


CHILD = {'LeftHand': 'LeftHandMiddle1', 'RightHand': 'RightHandMiddle1'}


def rest_rotations(tgt, src):
    sh = {b.name: src.matrix_world @ b.head_local for b in src.data.bones}
    for b in tgt.pose.bones:
        b.rotation_mode = 'QUATERNION'
        b.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
    out = {}
    for b in tgt.data.bones:
        pb = tgt.pose.bones[b.name]
        short = b.name[len(P):]
        kids = [c for c in b.children if 'Twist' not in c.name]
        c = next((k for k in kids if k.name == P + CHILD.get(short, '')), kids[0] if kids else None)
        if aimed(short) and 'Twist' not in short and c is not None and b.name in sh and c.name in sh:
            want = (sh[c.name] - sh[b.name]).normalized()
            have = (tgt.pose.bones[c.name].matrix.translation - pb.matrix.translation).normalized()
            q = have.rotation_difference(want)
            if short.endswith('Hand'):  # and turn the palm the same way too, by the line across the knuckles
                S = b.name
                a = q @ (tgt.pose.bones[S + 'Pinky1'].matrix.translation - tgt.pose.bones[S + 'Index1'].matrix.translation)
                w = sh[S + 'Pinky1'] - sh[S + 'Index1']
                a = (a - want * a.dot(want)).normalized()
                w = (w - want * w.dot(want)).normalized()
                q = Quaternion(want, math.atan2(a.cross(w).dot(want), a.dot(w))) @ q
                print('PALM', short, 'turned', round(math.degrees(math.atan2(a.cross(w).dot(want), a.dot(w)))))
            m = pb.matrix.copy()
            pb.matrix = Matrix.LocRotScale(m.translation, q @ m.to_quaternion(), None)
            bpy.context.view_layer.update()
        out[b.name] = pb.matrix.to_quaternion()
    for b in tgt.pose.bones:
        b.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
    return out


def retarget(tgt, src, name):
    scene = bpy.context.scene
    f0, f1 = [int(round(v)) for v in src.animation_data.action.frame_range]
    rest = {b.name: src.matrix_world @ b.matrix_local for b in src.data.bones}
    tq = rest_rotations(tgt, src)
    hips = P + 'Hips'
    leg = lambda f: (f('LeftUpLeg') - f('LeftLeg')).length + (f('LeftLeg') - f('LeftFoot')).length
    ratio = leg(lambda n: tgt.data.bones[P + n].head_local) / leg(lambda n: rest[P + n].translation)
    print('RATIO', round(ratio, 3))
    if not tgt.animation_data:
        tgt.animation_data_create()
    act = bpy.data.actions.new(name)
    tgt.animation_data.action = act
    feet = []
    for f in range(f0, f1 + 1):
        scene.frame_set(f)
        posed = {}
        for b in tgt.data.bones:
            pb = tgt.pose.bones[b.name]
            spb = src.pose.bones.get(b.name)
            base = b.matrix_local if b.parent is None else posed[b.parent.name] @ (b.parent.matrix_local.inverted() @ b.matrix_local)
            rot, loc = Quaternion(), Vector()
            if spb is not None and not b.name.endswith('4'):
                d = (src.matrix_world @ spb.matrix).to_quaternion() @ rest[b.name].to_quaternion().inverted()
                rot = base.to_quaternion().inverted() @ (d @ tq[b.name])
                if b.name == hips:
                    mv = (src.matrix_world @ spb.matrix).translation - rest[hips].translation
                    loc = base.to_quaternion().inverted() @ (mv * ratio)
            basis = Matrix.LocRotScale(loc, rot, None)
            posed[b.name] = base @ basis
            pb.matrix_basis = basis
            pb.keyframe_insert('rotation_quaternion', frame=f, group=b.name)
            if b.name == hips:
                pb.keyframe_insert('location', frame=f, group=b.name)
        feet.append([round((posed[P + n].translation.z - tgt.data.bones[P + n].head_local.z) * 100, 1) for n in ('LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase')])
    print('FEET above rest, cm (ankle L R, toe L R):', feet[::8])
    return act, (f0, f1)


def import_capture(fbx):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=os.path.join(SRC, fbx))
    new = [o for o in bpy.data.objects if o not in before]
    return next(o for o in new if o.type == 'ARMATURE'), new


def remove(objs):
    for o in objs:
        bpy.data.objects.remove(o, do_unlink=True)


def export(path, rig, meshes, action):
    for a in list(bpy.data.actions):
        if a is not action:
            bpy.data.actions.remove(a)
    bpy.ops.object.select_all(action='DESELECT')
    for o in [rig] + meshes:
        o.select_set(True)
    full = bool(meshes)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, export_animations=True, export_animation_mode='ACTIONS',
        export_apply=False, export_skins=True, export_morph=False, export_cameras=False, export_lights=False,
        export_image_format='JPEG' if full else 'NONE', export_image_quality=84,
        export_draco_mesh_compression_enable=full, export_draco_mesh_compression_level=7,
        export_draco_position_quantization=14, export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12, export_optimize_animation_size=True, export_def_bones=False,
        export_frame_range=False, export_force_sampling=True)
    print('wrote', os.path.basename(path), os.path.getsize(path), 'bytes')


def preview(out, rng):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('w'); w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.62, 0.7, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
    sc.world = w
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3.5
    sun.rotation_euler = (math.radians(50), 0, math.radians(30)); sc.collection.objects.link(sun)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    base, ext = os.path.splitext(out)
    f0 = rng[0]
    rig = bpy.data.objects['rig']
    shots = [('front', (0, -5.2, 1.0), None, 85, f) for f in (f0, f0 + 13, f0 + 26, f0 + 33, f0 + 54)]
    shots += [('side', (-5.2, 0, 1.0), None, 85, f) for f in (f0, f0 + 13, f0 + 26, f0 + 33, f0 + 54)]
    shots += [('face', (0.35, -1.0, 0), 'Head', 85, None), ('faceside', (1.0, -0.25, 0), 'Head', 85, None), ('faceback', (-0.6, 0.8, 0.2), 'Head', 85, None),
              ('hand', (0.5, -0.5, 0.1), 'LeftHand', 70, None), ('cloth', (0.9, -2.2, 0.15), 'Spine', 70, None), ('clothback', (-0.9, 2.2, 0.15), 'Spine', 70, None), ('feet', (0.9, -1.1, 0.5), 'LeftToeBase', 60, None), ('chest', (0.25, -1.1, 0.12), 'Neck', 70, None), ('rest', (1.6, -4.8, 1.0), None, 50, None)]
    for name, pos, at, lens, f in shots:
        if f is None:
            rig.data.pose_position = 'REST'
        else:
            rig.data.pose_position = 'POSE'
            sc.frame_set(f)
        c = Vector((0, 0, 0.95)) if at is None else rig.data.bones[P + at].head_local + Vector((0, 0, 0.06 if at == 'Head' else -0.04))
        p = Vector(pos) if at is None else c + Vector(pos)
        cam.data.lens = lens
        cam.location = p
        cam.rotation_euler = (c - p).to_track_quat('-Z', 'Y').to_euler()
        sc.render.resolution_x, sc.render.resolution_y = (440, 560)
        sc.render.filepath = f'{base}_{name}{"" if f is None else f - f0}{ext}'
        bpy.ops.render.render(write_still=True)


# ── Build ──
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.render.fps = 30
body, mh = load('body1')
body.name = 'Body'
head, mh_head = load('head2')
head.name = 'Head'
eyes = head.copy(); eyes.data = head.data.copy(); eyes.name = 'Eyes'
bpy.context.scene.collection.objects.link(eyes)
keep_materials(head, lambda n: 'Texture_Head' in n)
keep_materials(eyes, lambda n: 'Texture_Eyes' in n)
legacy, _ = load('legacy1')
cloth, _ = load('cloth0')
helmet, _ = load('groom_Hair_S_Casual_Helmet_LOD5')
helmet.name = 'HairCap'
cards, _ = load('groom_Hair_S_Casual_CardsMesh_Group0_LOD4')
cards.name = 'Hair'
for o in (body, head, eyes):
    weld(o)
fit_to_head([helmet, cards], legacy, head)
round_off(helmet)
bpy.data.objects.remove(legacy, do_unlink=True)

# Unreal scrambles the bone weights of the lighter body, so take them from the full-detail one
full, mh_full = load('full0')
remap_weights(full, mh_full)
W = get_weights(full)
transfer_weights(body, full, W, 0)
remap_weights(head, mh_head)
for o in (eyes, helmet, cards):
    set_weights(o, [{'Head': 1.0}] * len(o.data.vertices))

shirt, shorts = split_clothes(cloth)
bpy.data.objects.remove(shorts, do_unlink=True)
decimate(shirt, CLOTH_KEEP)
for o in (body, head, eyes, shirt):
    smooth(o)

cap_fbx, objs = import_capture('golf_drive.fbx')
rig = build_rig(mh, cap_fbx, body)
J = {b.name[len(P):]: b.head_local.copy() for b in rig.data.bones}

# ── Dress him ──
for v in shirt.data.vertices:  # a little room between the shirt and what's under it
    v.co = v.co + v.normal * 0.003
uppers, soles, laces, frames = [], [], [], []
for S in ('Left', 'Right'):
    u, so, la, fr = wear.shoe(full, S, J[S + 'Foot'], J[S + 'ToeBase'])
    uppers.append(u); soles.append(so); laces.append(la); frames.append(fr)
slacks, slacks_high = wear.slacks(full, J, uppers)
belt, buckle, loops = wear.belt(slacks)
wear.tuck(shirt, slacks)
# plain spots in the shirt's texture, for the collar (untouched cloth) and the buttons (slightly darker)
col, placket, buttons = wear.collar(shirt, head, body, J['Neck'], (0.30, 0.28), (0.30, 0.28))
glove, g_ax, g_cut = wear.glove(full, W, J['LeftHand'], J['LeftForeArm'], J['LeftHandMiddle1'])
eye_z = sum(v.co.z for v in eyes.data.vertices) / len(eyes.data.vertices)
brow_z = eye_z + 0.020
hat, emblem, cap_c = wear.cap(head, brow_z, J['Head'] + Vector((0, 0.005, 0)))
for o in (helmet, cards):
    wear.under_cap(o, hat, brow_z, cap_c)
shoe_up = wear.join(uppers, 'Shoes')
shoe_so = wear.join(soles, 'Soles')
shoe_la = wear.join(laces, 'Laces')


def by_waist(o, lo, hi, up):
    """Trousers, belt and shirt all bend the same way at the waist, so they never part or poke through."""
    out = []
    for v, d in zip(o.data.vertices, get_weights(o)):
        t = wear.sm((v.co.z - lo) / (hi - lo))
        t = t if up else 1 - t
        s = wear.sm((v.co.z - 0.97) / 0.15)
        e = {n: x * (1 - t) for n, x in d.items()}
        e['Hips'] = e.get('Hips', 0) + t * (1 - s)
        e['Spine'] = e.get('Spine', 0) + t * s
        out.append(e)
    set_weights(o, out)


for o, k in ((shirt, 4), (slacks, 6), (belt, 0), (buckle, 0), (loops, 0), (shoe_up, 3), (shoe_so, 3), (shoe_la, 1), (glove, 1)):
    transfer_weights(o, full, W, k)
for o in (col, placket, buttons):  # these ride on the shirt
    transfer_weights(o, shirt, get_weights(shirt), 0)
by_waist(shirt, 1.06, 1.13, False)
by_waist(slacks, 0.90, 0.97, True)
for o in (belt, buckle, loops):
    by_waist(o, 0.5, 0.6, True)
for o in (shoe_up, shoe_so, shoe_la):  # a shoe only bends at the ball of the foot
    out = []
    for v, d in zip(o.data.vertices, get_weights(o)):
        S = 'Left' if v.co.x > 0 else 'Right'
        fr = frames[0 if S == 'Left' else 1]
        u = (v.co.dot(fr['d']) - fr['heel']) / fr['L']
        t = wear.sm((u - 0.60) / 0.16)
        out.append({S + 'Foot': 1 - t, S + 'ToeBase': t})
    set_weights(o, out)
for o in (hat, emblem):
    set_weights(o, [{'Head': 1.0}] * len(o.data.vertices))
wrist, g_k = J['LeftHand'], J['LeftHandMiddle1']
bpy.data.objects.remove(full, do_unlink=True)

shoulders = [J[S + 'Arm'] for S in ('Left', 'Right')]
legs = lambda c: c.z < 1.06 and abs(c.x) < 0.31
gloved = lambda c: c.x > 0.35 and (c - wrist).dot(g_ax) > g_cut + 0.010
hide_covered(body, [shirt], lambda c: 0.028, lambda c: min((c - s).length for s in shoulders) < 0.105 or legs(c) or gloved(c))
hide_covered(head, [shirt])
shirt = wear.join([shirt, col, placket, buttons], 'Shirt')

# textures
A = os.path.join(EXP, 'actor1')
face = pixels(os.path.join(A, 'MID_MI_Skin_Head_UI_LOD0_Editable_0_Face_BaseColor.png'), 1024)[..., :3]
brow = pixels(os.path.join(EXP, 'tex_Eyebrows_M_Full_baked.png'), 1024, True)[..., 3]
beard = pixels(os.path.join(EXP, 'tex_Beard_S_Stubble_baked.png'), 1024, True)[..., 3]
scalp = paint_near(head, [helmet], 1024, 0.007)
face = mix(face, STUBBLE, np.clip(beard * 1.5, 0, 0.75))
face = mix(face, BROW, np.clip(brow * 2.2, 0, 0.92))
face = mix(face, HAIR, scalp * 0.85)
nrm = lambda f, s: pixels(f, s, True)[..., :3]
material(head, 'face', image('face', face), image('face_n', nrm(os.path.join(A, 'MID_MI_Skin_Head_UI_LOD0_Editable_0_Face_Normal.png'), 1024), data=True), 0.55)
material(body, 'skin', image('skin', pixels(os.path.join(A, 'MID_MI_Skin_Body_MHC_Editable_0_Body_BaseColor.png'), 1024)[..., :3]),
         image('skin_n', nrm(os.path.join(A, 'MID_MI_Skin_Body_MHC_Editable_0_Body_Normal.png'), 512), data=True), 0.6)
material(eyes, 'eyes', image('eyes', pixels(os.path.join(A, 'MID_MI_Eye_Left_MHC_Editable_0_Face_BaseColor.png'), 256)[..., :3]), None, 0.15)
grey = lambda k: enc(np.clip(k, 0, 1)[..., None] * np.ones(3, np.float32))
ao = pixels(os.path.join(EXP, 'tex_Shirt_AO.png'), 1024, True)[..., 0]
rub = pixels(os.path.join(EXP, 'tex_Shirt_Mask.png'), 1024, True)[..., 0]
shade = (0.45 + 0.55 * ao) * np.clip(1 + (rub - np.median(rub)) * 1.2, 0.6, 1.0)
material(shirt, 'shirt', image('shirt', grey(shade)), image('shirt_n', nrm(os.path.join(EXP, 'tex_Shirt_Normal.png'), 1024), data=True), 0.82, tint=WEAR['shirt'])

wear.unwrap(slacks)
n_map = wear.bake(slacks, slacks_high, 1024, 'NORMAL', 0.010)
dark = wear.bake(slacks, slacks_high, 512, 'AO', 0.010)[..., 0]
dark = np.kron(dark, np.ones((2, 2), np.float32))
pos, hit = wear.position_map(slacks, 1024)
shade = (0.45 + 0.55 * np.clip(dark * 1.15, 0, 1)) * wear.slacks_shade(pos, J)
shade[~hit] = 1
# a clean spot of cloth for the belt loops to share
flat = hit & (shade > 0.93) & (np.abs(n_map - np.array((0.5, 0.5, 1.0))).max(-1) < 0.06)
yy, xx = np.argwhere(flat)[len(np.argwhere(flat)) // 2] if flat.any() else (512, 512)
loops.data.uv_layers.new(name='UVMap')
for l in loops.data.uv_layers.active.data:
    l.uv = ((xx + 0.5) / 1024, (yy + 0.5) / 1024)
bpy.data.objects.remove(slacks_high, do_unlink=True)
slacks = wear.join([slacks, loops], 'Slacks')
material(slacks, 'slacks', image('slacks', grey(shade)), image('slacks_n', n_map, data=True), 0.78, tint=WEAR['slacks'])

for o, n, r, size, fn in ((shoe_up, 'shoes', 0.42, 1024, lambda p: wear.shoe_shade(p, frames)), (hat, 'cap', 0.8, 1024, lambda p: wear.cap_shade(p, cap_c)),
                          (glove, 'glove', 0.6, 512, lambda p: wear.glove_shade(p, wrist, g_k, J['LeftHandPinky1'] - J['LeftHandIndex1']))):
    wear.unwrap(o)
    pos, hit = wear.position_map(o, size)
    k = fn(pos)
    k[~hit] = 1
    material(o, n, image(n, grey(k)), None, r, tint=WEAR[n])
material(shoe_so, 'soles', None, None, 0.7, tint=WEAR['soles'])
material(shoe_la, 'laces', None, None, 0.8, tint=WEAR['shoes'])
material(belt, 'belt', None, None, 0.45, tint=WEAR['belt'])
material(buckle, 'buckle', None, None, 0.3, tint=(0.62, 0.62, 0.64), metal=1.0)
material(emblem, 'trim', None, None, 0.7, tint=WEAR['trim'])
at = pixels(os.path.join(EXP, 'tex_Hair_S_Casual_CardsAtlas_Attribute.png'), 512, True)  # mostly under the cap
seed = pixels(os.path.join(EXP, 'tex_Hair_S_Casual_RootUVSeedCoverage.png'), 256, True)
hair_rgb = lambda k: enc(np.array(HAIR, np.float32) * k[..., None])
hair_im = image('hair', np.concatenate([hair_rgb(0.7 + 0.8 * at[..., 1]), np.clip(at[..., :1] * 3.0, 0, 1)], 2), True)
under_im = image('haircap', np.concatenate([hair_rgb(0.35 + 1.1 * seed[..., 2]), seed[..., 3:4]], 2), True)
material(cards, 'hair', hair_im, None, 0.7, True)
material(helmet, 'haircap', under_im, None, 0.8, True)

meshes = [body, head, eyes, shirt, slacks, belt, buckle, shoe_up, shoe_so, shoe_la, glove, hat, emblem, helmet, cards]
for o in meshes:
    bind(o, rig)
remove([mh, mh_head, mh_full])
bpy.context.scene.frame_end = 200
drive, rng = retarget(rig, cap_fbx, 'drive')
remove(objs)
tot = 0
for o in meshes:
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    tot += n
    print('MESH', o.name, len(o.data.vertices), 'verts', n, 'tris', 'uv', [u.name for u in o.data.uv_layers])
print('TOTAL tris', tot)
if ARGS:
    preview(ARGS[0], rng)
else:
    export(os.path.join(OUT, 'golfer_real.glb'), rig, meshes, drive)
    putt_cap, objs = import_capture('golf_putt.fbx')
    putt, _ = retarget(rig, putt_cap, 'putt')
    remove(objs)
    export(os.path.join(OUT, 'golfer_real_putt.glb'), rig, [], putt)
