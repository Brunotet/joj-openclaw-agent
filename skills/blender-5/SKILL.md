---
name: blender-5
description: Use for any headless Blender (bpy 5) scene or animation code.
---
Blender 5 bpy rules. Follow them exactly.
- Import everything you use at the top of the code (import bpy, math, mathutils).
- The scene starts empty. Add objects with bpy.ops.mesh.primitive_*_add(), then obj = bpy.context.active_object.
- Animate ONLY by setting a value and calling obj.keyframe_insert(data_path='location' or 'rotation_euler' or 'scale', frame=n). Never read or write action.fcurves, action.layers, channelbags or drivers: that old API is gone. Default interpolation already eases.
- Frames: scene.frame_start = 1; scene.frame_end = int(seconds * fps).
- Never call mesh.transform or build mathutils.Matrix by hand. Move or rotate objects instead.
- Hinges and joints: make an Empty at the pivot (bpy.data.objects.new('Pivot', None), link to scene.collection), set part.parent = pivot, give part.location relative to the pivot, then keyframe the pivot's rotation.
- Camera: cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam')); bpy.context.scene.collection.objects.link(cam); scene.camera = cam; aim it with cam.rotation_euler = (mathutils.Vector(target) - cam.location).to_track_quat('-Z', 'Y').to_euler().
- Light: sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN')); link it.
- Colour: mat = bpy.data.materials.new('m'); mat.diffuse_color = (r, g, b, 1); if mat.node_tree: for n in mat.node_tree.nodes: if n.type == 'BSDF_PRINCIPLED': n.inputs['Base Color'].default_value = (r, g, b, 1). Then obj.data.materials.append(mat).
- No UI operators, no external files.
