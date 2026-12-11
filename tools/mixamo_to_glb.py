# Converts the private Mixamo downloads in models/mixamo/ into the small, compressed models the game loads.
#   golf_drive.fbx (With Skin)     -> models/golfer.glb       (the character + full swing)
#   golf_putt.fbx  (Without Skin)  -> models/golfer_putt.glb  (putting stroke only)
# Run from the project folder:
#   "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" -b --factory-startup -P tools/mixamo_to_glb.py
import bpy, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'models', 'mixamo')
OUT = os.path.join(ROOT, 'models')
JOBS = [('golf_drive.fbx', 'golfer.glb', 'drive', True), ('golf_putt.fbx', 'golfer_putt.glb', 'putt', False)]

for fbx, glb, name, with_mesh in JOBS:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=os.path.join(SRC, fbx))
    arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
    arm.animation_data.action.name = name
    for o in list(bpy.context.scene.objects):
        if o.type not in ('ARMATURE', 'MESH') or (o.type == 'MESH' and not with_mesh):
            bpy.data.objects.remove(o, do_unlink=True)
    path = os.path.join(OUT, glb)
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', export_animations=True, export_animation_mode='ACTIONS',
        export_apply=False, export_skins=True, export_morph=False, export_cameras=False, export_lights=False,
        export_draco_mesh_compression_enable=with_mesh, export_draco_mesh_compression_level=7,
        export_draco_position_quantization=14, export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12, export_optimize_animation_size=True, export_def_bones=False)
    print('wrote', glb, os.path.getsize(path), 'bytes')
