import bpy,os
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath('.cache/tree_small_02/tree_small_02.gltf'))
objs=[o for o in bpy.context.scene.objects if o.type=='MESH']
for ob in objs:print(ob.name,ob.dimensions,ob.location)
bpy.ops.object.select_all(action='DESELECT')
for ob in objs:ob.select_set(True)
bpy.context.view_layer.objects.active=objs[0]
if len(objs)>1:bpy.ops.object.join()
tree=bpy.context.view_layer.objects.active
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
low=tree.bound_box[0][2]
factor=16/tree.dimensions.z
tree.data.name='Canopy'
for v in tree.data.vertices:
    v.co.z-=low
    v.co*=factor
print('Output size',tree.dimensions,'leaves',len(tree.data.vertices))
for m in tree.data.materials:print(m.name)
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('.cache/Canopy.blend'),compress=True)
