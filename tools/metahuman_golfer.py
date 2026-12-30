# Builds the realistic golfer from the MetaHuman made in Unreal and puts the captured Mixamo swings on it:
#   models/golfer_real.glb       the character + full swing (from models/mixamo/golf_drive.fbx)
#   models/golfer_real_putt.glb  putting stroke only (from models/mixamo/golf_putt.fbx)
# Reads the raw Unreal exports in assets/raw/unreal/GolferLab/Lab/out/export (git-ignored).
# Run from the project folder (Git Bash):
#   "/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b -P tools/metahuman_golfer.py [-- preview.png]
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from golfer_kit import *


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
cloth, _ = load('cloth0')
for o in (body, head, eyes):
    weld(o)

# Unreal scrambles the bone weights of the lighter body, so take them from the full-detail one
full, mh_full = load('full0')
remap_weights(full, mh_full)
W = get_weights(full)
transfer_weights(body, full, W, 0)
remap_weights(head, mh_head)
set_weights(eyes, [{'Head': 1.0}] * len(eyes.data.vertices))

shirt, shorts = split_clothes(cloth)
bpy.data.objects.remove(shorts, do_unlink=True)
decimate(shirt, CLOTH_KEEP)
for o in (body, head, eyes, shirt):
    smooth(o)

cap_fbx, objs = import_capture('golf_drive.fbx')
rig = build_rig(mh, cap_fbx, body)
J = {b.name[len(P):]: b.head_local.copy() for b in rig.data.bones}

# ── Dress him ── (his hats and hair are made by tools/headwear.py, from the finished model: run that after this)
for v in shirt.data.vertices:  # a little room between the shirt and what's under it
    v.co = v.co + v.normal * 0.003
wear.loosen(shirt, J)
uppers, soles, laces, frames = [], [], [], []
for S in ('Left', 'Right'):
    u, so, la, fr = wear.shoe(full, S, J[S + 'Foot'], J[S + 'ToeBase'])
    uppers.append(u); soles.append(so); laces.append(la); frames.append(fr)
slacks, plain = wear.slacks(full, J, uppers)
bpy.data.objects.remove(plain, do_unlink=True)
wear.unwrap(slacks)
belt, buckle, loops = wear.belt(slacks)
wear.tuck(shirt, slacks)
# plain spots in the shirt's texture, for the collar (untouched cloth) and the buttons (slightly darker)
col, placket, buttons = wear.collar(shirt, head, body, J['Neck'], (0.30, 0.28), (0.30, 0.28))
glove, g_ax, g_cut = wear.glove(full, W, J['LeftHand'], J['LeftForeArm'], J['LeftHandMiddle1'])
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
wrist, g_k = J['LeftHand'], J['LeftHandMiddle1']

# ── Real folds: the polo and slacks through the swing in a cloth simulation (see golf_drape.py) ──
swing = drape.Swing(os.path.join(drape.CACHE, 'swing.json'))
HOME, POSES = 'addr', ['back1.00', 'thru0.80']
nk = J['Neck']


# a collar and a button strip are stiff: the shirt keeps its shape under them, and folds start past their edges
sewn = KDTree(sum(len(o.data.vertices) for o in (col, placket)))
for i, c in enumerate(v.co for o in (col, placket) for v in o.data.vertices):
    sewn.insert(c, i)
sewn.balance()
give = lambda c: wear.sm((sewn.find(c)[2] - 0.014) / 0.045)


def shirt_room(c):
    """How far each part of the polo may wander from him (m): sewn at the collar and tucked in at the belt."""
    S = 'Left' if c.x > 0 else 'Right'
    a, f = J[S + 'Arm'], J[S + 'ForeArm']
    d = (f - a).normalized()
    on = wear.sm((abs(c.x) - abs(a.x) + 0.02) / 0.05)
    t = (c - a).dot(d) / 0.16
    body = wear.lerp(0.030, 0.012, wear.sm((c.z - 1.28) / 0.14))
    r = wear.lerp(body, wear.lerp(0.012, 0.030, wear.sm(t)), on)
    r *= wear.sm((math.hypot(c.x, c.y - nk.y + 0.012) - 0.082) / 0.05) if c.z > 1.42 else 1
    return r * give(c) * wear.sm((c.z - wear.BELT[1] - 0.004) / 0.04)


def slacks_room(c):
    return wear.table([(0.0, 0.022), (0.10, 0.034), (0.45, 0.034), (0.70, 0.026), (0.86, 0.014), (0.95, 0.007), (0.995, 0.0), (1.2, 0.0)], max(0, c.z))[0]


shirt_high, shirt_sim = drape.simulate(shirt, swing, full, shirt_room, [HOME] + POSES, P)
slacks_high, slacks_sim = drape.simulate(slacks, swing, full, slacks_room, [HOME] + POSES, P, squash=0.7, bend=0.16)
if 'SIMSHOT' in os.environ:
    swing.drive(rig, P)
    drape.sim_shots(os.environ['SIMSHOT'], rig, swing, [(shirt_high, shirt_sim, (0.1, 0.35, 0.7)), (slacks_high, slacks_sim, (0.45, 0.46, 0.48))], [full, head])
    sys.exit()
bpy.data.objects.remove(full, do_unlink=True)

shoulders = [J[S + 'Arm'] for S in ('Left', 'Right')]
legs = lambda c: c.z < 1.06 and abs(c.x) < 0.31
gloved = lambda c: c.x > 0.35 and (c - wrist).dot(g_ax) > g_cut + 0.010
# (the arm inside a sleeve pokes out at the armpit when the sleeve bunches: keep only what shows up the opening)
sleeves = {}
get_shirt = get_weights(shirt)
for S in ('Left', 'Right'):
    a, f = J[S + 'Arm'], J[S + 'ForeArm']
    d = (f - a).normalized()
    along = []
    for v in shirt.data.vertices:
        r = v.co - a
        t = r.dot(d)
        if (v.co.x > 0) == (S == 'Left') and t > 0.05 and (r - d * t).length < 0.095 and max(get_shirt[v.index], key=get_shirt[v.index].get).startswith(S + 'Arm'):
            along.append(t)
    sleeves[S] = (a, d, max(along) - 0.105)
    print('SLEEVE', S, 'ends', round(max(along), 3), 'm down the arm')


def in_sleeve(c):
    a, d, end = sleeves['Left' if c.x > 0 else 'Right']
    return (c - a).dot(d) < end


# (a raised arm slides well out of its sleeve, so there the skin goes further in than at the collar)
hide_covered(body, [shirt], lambda c: 0.10 if abs(c.x) > abs(shoulders[0].x) else 0.028, lambda c: min((c - s).length for s in shoulders) < 0.105 or in_sleeve(c) or legs(c) or gloved(c))
hide_covered(head, [shirt])
# the mesh, creases and vertex moves of each, from the simulation
before = drape.coords(shirt.data)
sh_fr, sh_maps, sh_moves = drape.fit(shirt, shirt_high, shirt_sim, swing, HOME, POSES, P, give=np.array([give(Vector(c)) for c in before]))
near = KDTree(len(before))
for i, c in enumerate(before):
    near.insert(c, i)
near.balance()
extra = [col, placket, buttons]
after = drape.coords(shirt.data)
for o in extra:  # what's sewn on goes where the cloth under it goes
    for v in o.data.vertices:
        n = near.find_n(v.co, 4)
        w = np.array([1 / (q[2] + 0.004) for q in n]); w /= w.sum()
        ids = [q[1] for q in n]
        v.co = v.co + Vector((w[:, None] * (after[ids] - before[ids])).sum(0))
        for k in POSES:
            o[f'{k}_{v.index}'] = (w[:, None] * sh_moves[k][ids]).sum(0).tolist()
sl_fr, sl_maps, sl_moves = drape.fit(slacks, slacks_high, slacks_sim, swing, HOME, POSES, P)
parts = []
wear.sleeve_end(shirt, J)
hang = [wear.looseness(o, J) for o in (shirt, slacks)]
rows = lambda o, k: np.array([list(o[f'{k}_{i}']) for i in range(len(o.data.vertices))]).reshape(-1, 3)
parts.append(('shirt', np.concatenate([drape.coords(o.data) for o in [shirt] + extra]), [np.concatenate([sh_moves[k]] + [rows(o, k) for o in extra]) for k in POSES],
              np.concatenate([hang[0][0]] + [np.zeros(len(o.data.vertices)) for o in extra]), np.concatenate([hang[0][1]] + [np.full(len(o.data.vertices), 2) for o in extra])))
parts.append(('slacks', np.concatenate([drape.coords(slacks.data), drape.coords(loops.data)]), [np.concatenate([sl_moves[k], np.zeros((len(loops.data.vertices), 3))]) for k in POSES],
              np.concatenate([hang[1][0], np.zeros(len(loops.data.vertices))]), np.concatenate([hang[1][1], np.full(len(loops.data.vertices), 3)])))
for o in extra:
    for k in list(o.keys()):
        del o[k]
to_game = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], -1)  # z up → y up
parts = [(n, to_game(p), [to_game(d) for d in ds], l, a) for n, p, ds, l, a in parts]
sh_ao = np.kron(wear.bake(shirt, shirt_high, 512, 'AO', 0.012)[..., 0], np.ones((2, 2), np.float32))
sl_ao = np.kron(wear.bake(slacks, slacks_high, 512, 'AO', 0.012)[..., 0], np.ones((2, 2), np.float32))
sh_pos, sh_hit = wear.position_map(shirt, 1024)
sl_pos, sl_hit = wear.position_map(slacks, 1024)


def soft(a, hit, r=7, n=3):
    """Blur within the garment's own patches. (Baked as he stands, the shade where a sleeve lies on his ribs has a
    hard edge, and lifting his arm brings it into the sun as a stain.)"""
    h = hit.astype(np.float32)
    a = a * h
    for _ in range(n):
        for ax in (0, 1):
            a = sum(np.roll(a, k, ax) for k in range(-r, r + 1))
            h = sum(np.roll(h, k, ax) for k in range(-r, r + 1))
    return np.where(h > 1e-6, a / np.maximum(h, 1e-6), 1)


sh_ao, sl_ao = soft(sh_ao, sh_hit), soft(sl_ao, sl_hit)
for o in (shirt_high, slacks_high):
    bpy.data.objects.remove(o, do_unlink=True)
shirt = wear.join([shirt] + extra, 'Shirt')

# textures
A = os.path.join(EXP, 'actor1')
face = pixels(os.path.join(A, 'MID_MI_Skin_Head_UI_LOD0_Editable_0_Face_BaseColor.png'), 1024)[..., :3]
brow = pixels(os.path.join(EXP, 'tex_Eyebrows_M_Full_baked.png'), 1024, True)[..., 3]
face = mix(face, BROW, np.clip(brow * 2.2, 0, 0.92))
nrm = lambda f, s: pixels(f, s, True)[..., :3]
material(head, 'face', image('face', face), image('face_n', nrm(os.path.join(A, 'MID_MI_Skin_Head_UI_LOD0_Editable_0_Face_Normal.png'), 1024), data=True), 0.55)
material(body, 'skin', image('skin', pixels(os.path.join(A, 'MID_MI_Skin_Body_MHC_Editable_0_Body_BaseColor.png'), 1024)[..., :3]),
         image('skin_n', nrm(os.path.join(A, 'MID_MI_Skin_Body_MHC_Editable_0_Body_Normal.png'), 512), data=True), 0.6)
material(eyes, 'eyes', image('eyes', pixels(os.path.join(A, 'MID_MI_Eye_Left_MHC_Editable_0_Face_BaseColor.png'), 256)[..., :3]), None, 0.15)
grey = lambda k: enc(np.clip(k, 0, 1)[..., None] * np.ones(3, np.float32))
seams, lines = wear.shirt_seams(sh_pos, J)
folds = {}
for name, fr, maps, high_lines in (('shirt', sh_fr, sh_maps, seams), ('slacks', sl_fr, sl_maps, wear.slacks_seams(sl_pos, J))):
    for k, (m, ok) in maps.items():
        folds[name, k] = drape.packed(drape.emboss(m, fr, high_lines), ok)
shade = (0.80 + 0.20 * np.clip(sh_ao * 1.15, 0, 1)) * lines
shade[~sh_hit] = 1
flat_spot = lambda hit, shade, n: hit & (shade > 0.9) & (np.abs(n - np.array((0.5, 0.5, 1.0))).max(-1) < 0.10)


def plain(flat, img, nmap):
    """A clean patch in a garment's texture for its trimmings to share."""
    h = img.shape[0]
    ok = np.argwhere(~flat)
    tree = KDTree(len(ok[::7]))
    for i, (r, c) in enumerate(ok[::7]):
        tree.insert((r, c, 0), i)
    tree.balance()
    spots = np.argwhere(flat)[::61]
    r, c = max(spots, key=lambda q: tree.find((q[0], q[1], 0))[2]) if len(spots) else (h // 2, h // 2)
    for m in nmap:
        m[r - 5:r + 6, c - 5:c + 6] = (0.5, 0.5, 1.0)
    img[r - 5:r + 6, c - 5:c + 6] = 1
    return (c + 0.5) / h, (r + 0.5) / h


uv0 = plain(flat_spot(sh_hit, shade, folds['shirt', HOME]), shade, [folds['shirt', k] for k in [HOME] + POSES])
sewn = {i for i, v in enumerate(shirt.data.vertices) if i >= len(before)}
for p in shirt.data.polygons:
    if p.vertices[0] in sewn:
        for l in p.loop_indices:
            shirt.data.uv_layers.active.data[l].uv = uv0
material(shirt, 'shirt', image('shirt', grey(shade)), image('shirt_n', folds['shirt', HOME], data=True), 0.86, tint=WEAR['shirt'])

shade = (0.70 + 0.30 * np.clip(sl_ao * 1.15, 0, 1)) * wear.slacks_shade(sl_pos, J)
shade[~sl_hit] = 1
uv0 = plain(flat_spot(sl_hit, shade, folds['slacks', HOME]), shade, [folds['slacks', k] for k in [HOME] + POSES])
loops.data.uv_layers.new(name=slacks.data.uv_layers.active.name)
for l in loops.data.uv_layers.active.data:
    l.uv = uv0
slacks = wear.join([slacks, loops], 'Slacks')
material(slacks, 'slacks', image('slacks', grey(shade)), image('slacks_n', folds['slacks', HOME], data=True), 0.84, tint=WEAR['slacks'])
# the other poses' creases, as grey tiles of x and y on one sheet
half = lambda a: a.reshape(512, 2, 512, 2).mean((1, 3))
sheet = np.zeros((1024, 2048), np.float32)
for r, name in enumerate(('shirt', 'slacks')):
    for c, k in enumerate(POSES):
        for q in (0, 1):  # (top row first: images are stored bottom up here)
            x = (c * 2 + q) * 512
            sheet[1024 - (r + 1) * 512:1024 - r * 512, x:x + 512] = half(folds[name, k][..., q])
if not ARGS:
    drape.write_fit(os.path.join(OUT, 'golfer_real_fit.bin'), parts)
    im = image('sheet', np.repeat(sheet[..., None], 3, -1), data=True)
    drape.save_grey(im, os.path.join(OUT, 'golfer_real_folds.jpg'), 88)

for o, n, r, size, fn in ((shoe_up, 'shoes', 0.42, 1024, lambda p: wear.shoe_shade(p, frames)), 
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
meshes = [body, head, eyes, shirt, slacks, belt, buckle, shoe_up, shoe_so, shoe_la, glove]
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
