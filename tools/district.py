"""Additional streetscape library, Blender 4.5 LTS. Run in the project root."""
import bpy,os,math,random
from mathutils import Vector
src=open('tools/architecture.py',encoding='utf8').read()
exec(src[:src.index('def tree(')])
# Preprocess Poly Haven meshes and anchor them at their ground contact.
for asset,name,height in [('shrub_01','Wild',3.2),('street_lamp_01','Lantern',17),('painted_wooden_bench','Seat',2.8)]:
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.import_scene.gltf(filepath=os.path.abspath('.cache/'+asset+'/'+asset+'.gltf'))
    objects=[ob for ob in bpy.context.selected_objects if ob.type=='MESH']
    coords=[ob.matrix_world@v.co for ob in objects for v in ob.data.vertices]
    lo=Vector([min(p[i] for p in coords) for i in range(3)])
    hi=Vector([max(p[i] for p in coords) for i in range(3)])
    scale=height/(hi.z-lo.z)
    print('Asset',name,(hi-lo)*scale)
    mid=(lo+hi)*.5;mid.z=lo.z
    a=Model()
    for obj in objects:
        if name=='Wild':
            bpy.context.view_layer.objects.active=obj
            dec=obj.modifiers.new('Simplify','DECIMATE');dec.ratio=.045
            bpy.ops.object.modifier_apply(modifier=dec.name)
        mesh=obj.data
        offset=len(a.verts)
        for v in mesh.vertices:
            p=(obj.matrix_world@v.co-mid)*scale
            a.verts.append(p)
            a.cols.append(rgb(random.choice(['426023','4d671e','70812e','597f2a','345925']),R(.63,1.21)) if name=='Wild' else rgb(('424848' if p.z<16 else 'cccabf') if name=='Lantern' else ('423327' if p.z<1 else '926242'),R(.83,1.1)))
        a.faces.extend([[offset+idx for idx in poly.vertices] for poly in mesh.polygons])
        bpy.data.objects.remove(obj,do_unlink=True)
    a.build(name)

# Contemporary residential floor with full-height glazed openings, vertical oak
# sun screens, masonry, steel rails, planters, balcony furniture and fins.
b=Model();box=b.box
stone='ded7c8';slate='38332f';steel='262b2e';tile='ae9d8c';oak='986337'
box(0,.33,0,48,.66,41,stone)
box(0,.75,0,47,.21,40,tile)
box(0,4.65,0,43,8,30,'c6bcaa')
for sign in [-1,1]:
    for x in [-18,-11,-4,4,11,18]:
        box(x,4.45,sign*15.15,6.73,7,.26,steel)
        for j in [-1,1]:
            box(x+j*1.61,4.45,sign*15.33,3.05,6.62,.12,random.choice(['354959','263d48','546671','283842']))
        box(x,8.15,sign*15.64,6.8,.29,1,stone)
    for x in [-22.6,-8.1,8.1,22.6]:
        box(x,4.65,sign*17.42,1,8.02,5.2,stone)
    for i in range(17):
        box(-3.2+i*.4,4.65,sign*20,.19,8.12,.65,oak,R(.68,1.14))
    box(0,3.91,sign*20.18,47,.15,.14,steel)
    box(0,1.15,sign*20.18,47,.09,.18,steel)
    for j in range(60): box(-23.3+.79*j,2.48,sign*20.18,.073,2.85,.09,steel)
    for j in range(4):
        z=-11.25+7.5*j
        box(21.6*sign,4.9,z,.43,6.35,6.9,steel)
        for s in [-1,1]: box(21.9*sign,4.9,z+1.66*s,.22,6.05,3.02,'405969')
    for j in range(6):
        box(22.5*sign,4.65,-9.8+j*.34,.89,8.1,.17,oak)
    for j in [-1,1]:
        box(j*17,1.72,sign*19,8,1.63,1.72,'988376')
        for k in range(33):
            x=j*17+R(-3.8,3.8)
            b.rod((x,2.45,19*sign),(x+R(-.65,.65),R(2.73,4.64),19*sign+R(-.61,.61)),.34,.068,random.choice(['4f5e29','798042','45572a']),4)
        b.rod((j*6,1,sign*17.8),(j*6,2.8,sign*17.8),.1,.1,steel)
        b.rod((j*6,2.8,sign*17.8),(j*6,2.92,sign*17.8),1,1,oak,12)
b.build('Terrace')
# Roof pavilion with shade slats and an open-air roof garden.
b=Model();box=b.box
for x in [-11,10]:
    for z in [-6,7]:box(x,3.7,z,.32,7.4,.32,steel)
    box(x,7.3,.5,.45,.41,14.8,steel)
for i in range(27):box(-11.55+.85*i,7.74,.5,.27,.57,15.2,oak,R(.65,1.22))
box(-8,1.55,.5,3.9,2.2,11,'beb099');box(-9.8,2.86,.5,.39,1.3,11,stone)
box(-3,1.32,.5,3,1.42,6,slate)
b.build('Pergola')
# Date palm. Each compound frond bends under its own weight.
b=Model()
for i in range(39):
    y=.52*i
    b.rod((0,y,0),(0,y+.58,0),.57-.003*i,.64-.003*i,random.choice(['7d705c','6c5a42','867555']),8)
for i in range(26):
    angle=i*2.39996
    unit=Vector((math.cos(angle),0,math.sin(angle)))
    side=Vector((-unit.z,0,unit.x))
    spread=R(7,10)*(1-i/39)
    rise=R(5.8,8.3)+i*.33
    def axis(t):return unit*(t*spread)+Vector((0,19.9+rise*t-10.5*t*t,0))
    for j in range(19):
        t=j/19;p=axis(t);q=axis(t+1/19)
        b.rod(p,q,.095*(1-t),.08*(1-t),'6e7138',3)
        for s in [-1,1]:
            tip=p+side*s*(1.6*math.sin(math.pi*t)**.5+.12)+unit*.85+Vector((0,-R(.45,1.39),0))
            b.add([p,q,tip+unit*.14,tip],[(0,1,2),(0,2,3)],random.choice(['4c642a','7b8739','456631','607832']),R(.73,1.18))
b.build('Palm')
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('.cache/District.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.abspath('public/district.glb'),export_format='GLB',export_apply=True,export_materials='NONE',export_vertex_color='ACTIVE',export_all_vertex_colors=True,export_yup=True)
