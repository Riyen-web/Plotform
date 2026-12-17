"""Render an exported Plotform presentation GLB in Blender Cycles."""
import os,sys,math,random,bpy
from pathlib import Path
from mathutils import Vector, Quaternion
args=sys.argv[sys.argv.index('--')+1:]
src=Path(args[0]).resolve()
if src.suffix.lower()!='.glb' or not src.is_file(): raise ValueError('Expected a presentation GLB')
out=src.with_name(src.stem+' - Render')
n=0
while Path(str(out)+'.blend').exists() or Path(str(out)+'.png').exists():
    n+=1
    out=src.with_name(src.stem+' ('+str(n)+')')
base=Path(__file__).resolve().parent.parent
sky=next(p/'sky.hdr' for p in [base/'public',base/'dist',base] if (p/'sky.hdr').is_file())
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(src))
s=bpy.context.scene
s.render.engine='CYCLES'
s.cycles.samples=40
s.cycles.use_denoising=True
s.cycles.max_bounces=5
s.cycles.diffuse_bounces=2
s.cycles.use_adaptive_sampling=True
s.cycles.adaptive_threshold=.045
s.cycles.sample_clamp_indirect=4
s.render.resolution_percentage=100
s.render.resolution_x=int(args[1]) if len(args)>1 else 2200
s.render.resolution_y=round(s.render.resolution_x/1.6)
s.render.image_settings.file_format='PNG'
try:
    prefs=bpy.context.preferences.addons['cycles'].preferences
    for typ in ('OPTIX','CUDA','HIP','METAL','ONEAPI'):
        try:
            prefs.compute_device_type=typ
            prefs.refresh_devices()
            if any(g.type==typ for g in prefs.devices):
                for g in prefs.devices:g.use=g.type==typ
                s.cycles.device='GPU'
                break
        except Exception: pass
except Exception: pass
cam=next((o for o in s.objects if o.type=='CAMERA'),None)
if not cam:raise ValueError('Use Export > Blender scene in Plotform to include the camera')
s.camera=cam
cam.data.clip_start=.075
cam.data.clip_end=6000
if cam.data.type=='PERSP':
    if cam.location.z>8:
        # Frame all selected corners even on a narrow or rotated parcel.
        from bpy_extras.object_utils import world_to_camera_view
        bpy.context.view_layer.update()
        cam.data.lens=48
        cam.data.shift_x=cam.data.shift_y=0
        projected=[]
        parcel=set(bpy.data.objects["Parcel"].children_recursive)
        for ob in s.objects:
            if ob.type!='MESH':continue
            if ob in parcel:
                points=(v.co for v in ob.data.vertices)
            else:points=(Vector(v) for v in ob.bound_box)
            for point in points:
                p=world_to_camera_view(s,cam,ob.matrix_world @ point)
                if p.z>0:projected.append(p)
        if projected:
            x,y=zip(*[(p.x-.5,p.y-.5) for p in projected])
            f=min(.91/max(.001,max(x)-min(x)),.85/max(.001,max(y)-min(y)))
            cam.data.lens*=f
            cam.data.shift_x=(max(x)+min(x))*f*.5
            cam.data.shift_y=(max(y)+min(y))*f*.5/1.6
    else:cam.data.lens=21
s.view_settings.view_transform='AgX'
s.view_settings.look='AgX - Medium High Contrast'
s.view_settings.exposure=.12
world=bpy.data.worlds.new('Afternoon sky')
s.world=world;world.use_nodes=True
nodes=world.node_tree.nodes
env=nodes.new('ShaderNodeTexEnvironment')
env.image=bpy.data.images.load(str(sky))
world.node_tree.links.new(env.outputs[0],nodes.get('Background').inputs[0])
nodes.get('Background').inputs[1].default_value=.35
sun=bpy.data.lights.new('Western sun','SUN');sun.energy=4.7;sun.angle=math.radians(2.8)
sun.color=(1,.812,.597)
lamp=bpy.data.objects.new('Western sun',sun);s.collection.objects.link(lamp)
lamp.rotation_euler=Vector((.77,.55,-.85)).to_track_quat('-Z','Y').to_euler()
def finish(name,rgb,rough,metal):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    bs=m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=(*rgb,1.)
    bs.inputs['Metallic'].default_value=metal
    bs.inputs['Roughness'].default_value=rough
    return m
glass=finish('Solar control glazing',(.105,.151,.19),.105,.68)
metal=finish('Powder coated metal',(.067,.074,.084),.29,.67)
stone=finish('Warm limestone',(.64,.60,.52),.77,.04)
for mat in list(bpy.data.materials):
    if not mat.use_nodes:continue
    nodes=mat.node_tree.nodes;links=mat.node_tree.links
    bs=next((o for o in nodes if o.type=='BSDF_PRINCIPLED'),None)
    if not bs:continue
    tex=next((o for o in nodes if o.type=='TEX_IMAGE'),None)
    if tex:
        bump=nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.39
        bump.inputs['Distance'].default_value=.066
        links.new(tex.outputs[0],bump.inputs['Height'])
        links.new(bump.outputs[0],bs.inputs['Normal'])
        # glTF stores these as sRGB. Adjust grass contrast for daylight.
        print('Texture',mat.name,tex.image.name)
seen=set()
for node in s.objects:
    if node.type!='MESH' or node.data in seen:continue
    mesh=node.data;seen.add(mesh)
    if not mesh.color_attributes:continue
    title=node.parent.name if node.parent else node.name
    if not any(x in title for x in ['Courtyard','Terrace','Touring','Lantern','Pergola']):continue
    c=mesh.color_attributes[0]
    ids=len(mesh.materials)
    for mat in [glass,metal,stone]:mesh.materials.append(mat)
    for face in mesh.polygons:
        i=face.vertices[0] if c.domain=='POINT' else face.loop_start
        r,g,b,_=c.data[i].color
        if b>r*1.4 and b>g*1.06 and b<.34 and b>.035:face.material_index=ids
        elif max(r,g,b)<.038:face.material_index=ids+1
        elif r>.5 and b>.45 and b<.7:face.material_index=ids+2
canopy=next((p/'Canopy.blend' for p in (base,base/'.cache',base/'tools') if (p/'Canopy.blend').exists()),None)
if canopy:
    with bpy.data.libraries.load(str(canopy),link=False) as (files,load):
        load.meshes=['Canopy']
    foliage=load.meshes[0]
    for obj in s.objects:
        if obj.type=='MESH' and obj.parent and obj.parent.name.split('.')[0] in ('Ash','Elm'):
            obj.data=foliage
            obj.scale.x*=1.25
            obj.scale.y*=1.18
            obj.scale.z*=1.12
    print('Detailed canopies',len(foliage.vertices))
# Separate vehicle body finishes while preserving rubber, glazing, lamps and trim.
paints=[finish('Vehicle '+str(i),v,.21,.47) for i,v in enumerate([(.025,.063,.115),(.026,.025,.022),(.53,.51,.48),(.37,.07,.023),(.11,.125,.14)])]
car=None
for i,node in enumerate(o for o in s.objects if o.type=='MESH' and o.parent and o.parent.name.startswith('Touring')):
    if not car:
        car=node.data
        idx=len(car.materials)
        car.materials.append(paints[0])
        col=car.color_attributes[0]
        for poly in car.polygons:
            j=poly.vertices[0] if col.domain=='POINT' else poly.loop_start
            if min(col.data[j].color[0:3])>.49:poly.material_index=idx
    node.material_slots[idx].link='OBJECT'
    node.material_slots[idx].material=paints[i%len(paints)]
# Removable visual backdrop only. Never infer public infrastructure or neighbours.
bpy.ops.mesh.primitive_plane_add(size=60000,location=(0,0,-.055))
backdrop=bpy.context.object
backdrop.name='Grass backdrop (render only)'
grass=finish('Backdrop grass',(.034,.083,.018),1,0)
backdrop.data.materials.append(grass)
nodes=grass.node_tree.nodes
links=grass.node_tree.links
noise=nodes.new('ShaderNodeTexNoise')
noise.inputs['Scale'].default_value=.38
noise.inputs['Detail'].default_value=6
noise.inputs['Roughness'].default_value=.72
ramp=nodes.new('ShaderNodeValToRGB')
ramp.color_ramp.elements[0].color=(.013,.031,.008,1)
ramp.color_ramp.elements[1].color=(.076,.14,.032,1)
links.new(nodes.new('ShaderNodeNewGeometry').outputs['Position'],noise.inputs['Vector'])
links.new(noise.outputs['Fac'],ramp.inputs[0])
links.new(ramp.outputs[0],nodes.get('Principled BSDF').inputs['Base Color'])
bpy.ops.object.select_all(action='DESELECT')
for a in bpy.context.screen.areas:
    if a.type=='VIEW_3D':a.spaces.active.region_3d.view_perspective='CAMERA'
s.render.filepath=str(Path(str(out)+'.png'))
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=str(Path(str(out)+'.blend')),compress=True)
try:bpy.ops.render.render(write_still=True)
except RuntimeError:
    s.cycles.device='CPU'
    bpy.ops.render.render(write_still=True)
