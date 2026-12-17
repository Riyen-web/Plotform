"""Build the original, metre-independent studio assets in Blender 4.5 LTS.
Run from the repository root: blender -b --factory-startup -P tools/architecture.py
Coordinates are local design feet, with Y up and the street facing positive Z.
"""
import bpy, math, random, os
from mathutils import Vector
from math import sin, cos, pi
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(476)
R = random.uniform
def linear(x):
    x=x/255
    return x/12.92 if x<.04045 else ((x+.055)/1.055)**2.4
def rgb(c,k=1):
    return [min(1,k*linear(int(c[i:i+2],16))) for i in (0,2,4)]+[1]
def point(x,y,z): return (x,-z,y)

class Model:
    def __init__(self):
        self.verts=[];self.faces=[];self.cols=[]
    def add(self,points,faces,c,k=1):
        idx=len(self.verts)
        self.verts.extend([point(*p) for p in points])
        self.faces.extend([[idx+i for i in face] for face in faces])
        self.cols.extend([rgb(c,k) for p in points])
    def box(self,x,y,z,w,h,d,c,k=1):
        p=[(x+i*w/2,y+j*h/2,z+l*d/2) for l in (-1,1) for j in (-1,1) for i in (-1,1)]
        self.add(p,[(0,2,3,1),(4,5,7,6),(0,4,6,2),(1,3,7,5),(0,1,5,4),(2,6,7,3)],c,k)
    def rod(self,p,q,a,b,c,n=7):
        p,q=Vector(p),Vector(q)
        axis=(q-p).normalized()
        u=axis.orthogonal().normalized()
        v=axis.cross(u)
        ring=[u*cos(t*pi*2/n)+v*sin(t*pi*2/n) for t in range(n)]
        self.add([p+a*x for x in ring]+[q+b*x for x in ring],[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]+[tuple(reversed(range(n))),tuple(range(n,2*n))],c)
    def build(self,name,bevel=0):
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(self.verts,[],self.faces);mesh.update()
        ob=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(ob)
        attr=mesh.color_attributes.new(name='Color',type='FLOAT_COLOR',domain='POINT')
        attr.data.foreach_set('color',[f for c in self.cols for f in c])
        mesh.color_attributes.active_color=attr
        if bevel:
            mod=ob.modifiers.new('Rounded edges','BEVEL');mod.segments=2;mod.width=bevel;mod.harden_normals=True
            ob.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
        return ob

def tree(name,slim):
    b=Model()
    bark='61513e'
    b.rod((0,0,0),(.14,6,.02),.39,.19,bark)
    b.rod((.14,6,.02),(-.38,11,.27),.21,.075,bark)
    colors=['657e35','566f33','778d3e','6c883f','8d9d52','406438']
    for i in range(21):
        t=i*2.39996
        y=5+i*.46+R(-.85,.85)
        d=R(2.1,4.95)*(1-.65*(i/21)**3)*slim
        p=Vector((d*cos(t),y,d*sin(t)))
        elbow=p*.53-Vector((0,.22,0))
        b.rod((0,max(2,y*.44),0),elbow,.14,.101,bark,5)
        b.rod(elbow,p,.1,.025,bark,5)
        for j in range(6):
            a=t+j*1.05
            mid=p+Vector((1.34*cos(a)*slim,R(-1.6,1.6),1.34*sin(a)*slim))
            b.rod(p,mid,.055,.013,bark,4)
            col=random.choice(colors)
            for _ in range(32):
                r=R(.2,1.65)
                h=R(-.83,.83)
                f=R(0,2*pi)
                c=mid+Vector((cos(f)*r*slim,h,sin(f)*r*slim))
                e=R(0,2*pi)
                u=Vector((cos(e),R(-1,1.1),sin(e)))*R(.25,.62)
                v=Vector((-sin(e),R(-.65,.9),cos(e)))*R(.13,.39)
                k=R(.54,1.23)*(.55+c.y*.038)*(.55+r*.34)
                b.add([c-u,c+v,c+u,c-v],[(0,1,2),(0,2,3)],col,k)
    b.build(name)
tree('Ash',1)
tree('Elm',.66)

def villa():
    b=Model();box=b.box
    chalk='f4f0e9';concrete='c2b9a9';oak='a2714d';char='383a3c';metal='444b4d';blue='3c5766'
    box(0,.6,-2,25.5,1.2,33,concrete)
    box(0,5.7,-4,23,9.4,25,chalk)
    box(0,10.7,-2.7,26,1.15,31.8,chalk)
    box(-1,15.9,-4,22,9.4,24,concrete)
    box(-1,20.8,-3,24.7,.86,28.9,chalk)
    def glazing(x,y,z,w,h,n):
        box(x,y,z,w,h,.15,blue)
        for i in range(n):
            box(x-w/2+w/n*(i+.5),y,z+.09,w/n-.12,h-.2,.06,random.choice(['304555','456373','466272','587684']))
        for i in range(n+1):
            box(x-w/2+w/n*i,y,z+.21,.16,h,.25,metal)
        for t in [-1,1]:box(x,y+t*h/2,z+.15,w,.23,.3,metal)
    glazing(-5.7,5.55,8.7,9.6,8,4)
    glazing(-1,15.84,8.17,20.9,8.22,8)
    box(5.6,5.56,8.75,11.9,9.25,.6,char)
    for j in range(35):box(.25+j*.31,5.6,9.09,.24,8.5,.15,oak,R(.74,1.15))
    for s in (-1,1):
        for i in range(2):
            x=11.59*s if i==0 else 11.1*s-1
            for z in (-11,-4,3):
                box(x,5.65+i*10,z,.21,6.4,5,blue)
                for j in (-2.5,0,2.5):box(x+.15*s,5.65+i*10,z+j,.24,6.5,.13,char)
                box(x+.19*s,2.37+i*10,z,.48,.2,5.4,concrete)
        box(s*11.8,5.7,11,.7,9.65,.7,char)
        box(s*11-1,15.94,9.4,.65,9.3,3.7,chalk)
        box(s*12.04-1,21.78,-3,.47,1.23,28.8,chalk)
        box(-1,21.78,-3+s*14.15,24.55,1.23,.46,chalk)
    # Timber sun screen, recessed entrance and a slim steel terrace railing.
    for j in range(14):box(-10.8+j*.42,15.85,10.7,.2,9,.78,oak,R(.77,1.1))
    box(-1,21.28,-3,23.5,.2,27.7,'afb0a8')
    box(-4.5,23.1,-8,8,3.7,8.5,'e3dfd4')
    box(-4.5,25,-8,8.7,.42,9.2,chalk)
    for i in range(2):
        for j in range(3):
            box(3.5+i*3.6,21.76,-9+j*6,3.4,.34,5.75,'324b5d')
            for k in range(6):box(3.5+i*3.6,21.94,-11.3+j*6+k*.92,3.25,.018,.033,'95a2ac')
    for j in range(19):box(-11+j*1.22,12.75,12.86,.075,3,.075,metal)
    for j in range(4):box(0,12+j*.75,12.86,22,.088,.086,metal)
    box(0,10.95,13.22,25,.17,.17,char)
    box(-5,13,13.25,9,1.5,1,'a5a59b')
    for j in range(44):
        x=R(-9.2,-.8)
        b.rod((x,13.6,13.25),(x+R(-.45,.45),R(13.9,15),13.25+R(-.55,.55)),.26,.05,'4d6835',5)
    b.build('Courtyard',.045)
villa()

def car():
    b=Model()
    paint='e5e4df';tint='253646'
    def shell(sections,col):
        p=[]
        for z,w,y0,y1 in sections:
            p.extend([(-w,y0,z),(w,y0,z),(w*.98,y1-.33,z),(w*.83,y1,z),(-w*.83,y1,z),(-w*.98,y1-.33,z)])
        faces=[tuple(reversed(range(6))),tuple(range(len(p)-6,len(p)))]
        for n in range(0,len(p)-6,6):
            for i in range(6):faces.append((n+i,n+(i+1)%6,n+6+(i+1)%6,n+6+i))
        b.add(p,faces,col)
    shell([(-6.85,2.48,.77,2.8),(-5.72,2.91,.52,3.16),(2.7,2.9,.54,2.98),(5.7,2.84,.67,2.64),(6.96,2.49,.92,2.39)],paint)
    shell([(-5.6,2.56,2.69,3.23),(-3.7,2.38,2.91,4.65),(1.25,2.35,2.9,4.67),(3.66,2.61,2.74,3.04)],tint)
    b.box(0,4.64,-1.25,4.19,.25,5.12,paint)
    b.box(0,4.77,-.5,3.48,.036,2.69,tint)
    b.box(0,1.54,6.93,3.3,.66,.121,'25272a')
    for s in [-1,1]:
        for t in [-1,1]:
            b.rod((2.34*s,1.07,t*4.31),(3.01*s,1.07,t*4.31),1.1,1.1,'222326',20)
            b.rod((3*s,1.07,t*4.31),(3.1*s,1.07,t*4.31),.7,.7,'989b9f',16)
            b.rod((3.1*s,1.07,t*4.31),(3.13*s,1.07,t*4.31),.45,.45,'4d555b',12)
        b.box(2.11*s,2.04,6.95,.92,.43,.15,'ecf2fd')
        b.box(2*s,2.2,-6.85,1.3,.45,.11,'bc372b')
        b.box(2.81*s,3.41,2.15,.61,.32,.48,paint)
        b.box(2.37*s,3.57,-.9,.16,1.98,.28,'212b33')
    b.build('Touring',.084)
car()
root=os.path.abspath('.')
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(root,'.cache','architecture.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.join(root,'public','architecture.glb'),export_format='GLB',export_apply=True,export_materials='NONE',export_vertex_color='ACTIVE',export_all_vertex_colors=True,export_yup=True)
