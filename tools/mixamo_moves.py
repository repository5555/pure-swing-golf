# Turns private motion-capture downloads in models/mixamo/ into models/moves.bin: small, and with no character in it.
# Both golfers play them (see "Recorded moves" in src/golfer.js). Run from the project folder:
#   "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b --factory-startup -P tools/mixamo_moves.py
# To add one: put the .fbx (any Mixamo character) in models/mixamo/, name it below, and write an act for it in src/acts.js.
import bpy, json, math, os, struct
from mathutils import Matrix, Quaternion

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'models', 'mixamo')
P = 'mixamorig:'
BONES = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head'] + [S + b for S in ('Left', 'Right') for b in ('Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot', 'ToeBase')]
SPOTS = ['Hips', 'LeftFoot', 'RightFoot', 'LeftHand', 'RightHand']  # where these are is kept as well (for hands: see acts.js)
# name: (file, from, to (seconds of it worth keeping), frames a second (fewer for the slow ones), times round (a walk))
CLIPS = {
    # before a shot
    'teeup': ('Golf Tee Up', 0, 8.5, 20), 'teeup2': ('Golf Tee Up (2)', 0, 8.7, 20),
    'setup': ('Golf Drive Setup', 0.4, 6.5, 20), 'setup2': ('Golf Drive Setup (1)', 0.5, 5.5, 20),
    'read': ('Golf Pre-Putt', 1.0, 11, 20), 'plumb': ('Golf Pre-Putt (1)', 0.3, 11, 20),
    # how each size of shot ends, from just before the ball's struck
    'drive1': ('Golf Drive (1)', 1.1, 3.38, 30), 'drive2': ('Golf Drive (2)', 1.05, 3.08, 30), 'drive4': ('Golf Drive (4)', 1.1, 5.3, 30),
    'pitch': ('Golf Chip (3)', 0.75, 3.9, 30), 'chipLong': ('Golf Chip', 1.4, 3.95, 30), 'chip': ('Golf Chip (2)', 0.8, 3.15, 30), 'chipShort': ('Golf Chip (1)', 0.7, 1.92, 30),
    'puttLong': ('Golf Putt (1)', 0.95, 3.36, 30), 'putt': ('Golf Putt', 1.2, 3.8, 30), 'puttShort': ('Golf Putt (2)', 0.85, 2.4, 30),
    # after a full shot
    'post': ('Golf Post-Swing', 0, 9.6, 20), 'post2': ('Golf Post-Swing (2)', 0, 8.5, 20),
    'watch': ('Golf Post Shot', 0, 10.6, 20), 'steer': ('Golf Post Shot (1)', 0, 8, 30),
    'bad': ('Golf Bad Shot', 0, 9, 30), 'bad1': ('Golf Bad Shot (1)', 0, 9.5, 30), 'bad2': ('Golf Bad Shot (2)', 0, 6, 30),
    'walk': ('Standard Walk', 0, 1.1666, 30, 5),
    # after a putt
    'big': ('Golf Putt Victory', 1.5, 8.3, 30), 'fist': ('Golf Putt Victory (1)', 0.3, 9.5, 30), 'fetch': ('Golf Putt Victory (2)', 0.3, 7.5, 30), 'pump': ('Golf Putting Victory', 1.2, 6.8, 30),
    'miss': ('Golf Putt Failure', 1.0, 9, 30), 'crouch': ('Golf Putt Failure (1)', 0.7, 8, 20),
}
C = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0))).to_quaternion()  # Blender's axes (z up) to the game's (y up)
FINE = 0.0003  # positions are kept to a third of a millimetre


def load(fbx):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 60  # (as Mixamo's are recorded; the importer sets it from the file)
    bpy.ops.import_scene.fbx(filepath=os.path.join(SRC, fbx))
    arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
    rest = {b: arm.matrix_world @ arm.data.bones[P + b].matrix_local for b in BONES}
    leg = sum((rest[a].translation - rest[b].translation).length for a, b in (('LeftUpLeg', 'LeftLeg'), ('LeftLeg', 'LeftFoot')))
    return arm, rest, leg


def read(arm, rest, frame, scale=1):
    """How far each bone has turned from its rest pose (in the game's axes), where the hips, feet and hands are, and how far each hand is closed."""
    f = int(frame)
    bpy.context.scene.frame_set(f, subframe=frame - f)
    at = {b: arm.matrix_world @ arm.pose.bones[P + b].matrix for b in BONES}
    q = [C @ (at[b].to_quaternion() @ rest[b].to_quaternion().inverted()) @ C.inverted() for b in BONES]
    curl = [sum(math.degrees(arm.pose.bones[P + S + 'Hand'].y_axis.angle(arm.pose.bones[P + S + 'Hand' + F + '3'].y_axis)) for F in ('Index', 'Middle', 'Ring', 'Pinky')) / 4 for S in ('Left', 'Right')]
    return q, [C @ (at[s].translation * scale) for s in SPOTS], curl


# the swing both golfers already have, at its first frame: how the game works out what each of its bones should do
arm, rest, leg = load('golf_drive.fbx')
q, p, _ = read(arm, rest, arm.animation_data.action.frame_range[0])
head = {'bones': BONES, 'spots': SPOTS, 'fine': FINE, 'leg': round(leg, 5), 'cal': {'q': [[round(v, 6) for v in (a.x, a.y, a.z, a.w)] for a in q], 'p': [[round(v, 5) for v in a] for a in p]}, 'clips': {}}
data = bytearray()
n = 0
for name, (fbx, t0, t1, FPS, *times) in CLIPS.items():
    fbx += '.fbx'
    if not os.path.exists(os.path.join(SRC, fbx)):
        print('MISSING', fbx)
        continue
    arm, rest, own = load(fbx)
    f0, f1 = arm.animation_data.action.frame_range
    fps = bpy.context.scene.render.fps
    t1 = min(t1, (f1 - f0) / fps)
    once = (t1 - t0) * FPS
    count = int(round(once * (times[0] if times else 1))) + 1
    head['clips'][name] = [n, count, FPS, t0]
    prev = None
    if times:
        stride = read(arm, rest, f0 + t1 * fps, leg / own)[1][0] - read(arm, rest, f0 + t0 * fps, leg / own)[1][0]
        stride.y = 0
    for i in range(count):
        lap, k = divmod(i, once) if times else (0, i)
        q, p, curl = read(arm, rest, min(f1, f0 + (t0 + k / FPS) * fps), leg / own)
        if times:
            p = [a + stride * lap for a in p]
        for k, a in enumerate(q):
            if prev and prev[k].dot(a) < 0:
                a = -a
                q[k] = a
            data += struct.pack('<4h', *(int(round(max(-1, min(1, v)) * 32767)) for v in (a.x, a.y, a.z, a.w)))
        for a in p:
            data += struct.pack('<3h', *(int(round(max(-32767, min(32767, v / FINE)))) for v in a))
        data += struct.pack('<2h', *(int(round(v * 100)) for v in curl))
        prev = q
    n += count
    print('CLIP', name, count, 'frames', round((count - 1) / FPS, 2), 's', 'fps', fps, 'leg', round(own, 3), 'against', round(leg, 3))
text = json.dumps(head, separators=(',', ':')).encode()
text += b' ' * (-len(text) % 4)
path = os.path.join(ROOT, 'models', 'moves.bin')
with open(path, 'wb') as f:
    f.write(struct.pack('<I', len(text)) + text + data)
print('wrote', os.path.getsize(path), 'bytes')
