"""Original two-level villa for Plotform. Run from the project root with Blender 4.5."""
import os
exec(open('tools/architecture.py',encoding='utf8').read().split('def tree(')[0])
b=Model()
window=Model()
water=Model()
limestone='deceb5';ivory='f3f1e9';shadow='342f2a';bronze='514435';teak='a36137';slate='555b5d'
def slab(x,y,z,w,d):
    b.box(x,y,z,w,.73,d,ivory)
    b.box(x,y-.4,z,w-.4,.1,d-.38,shadow)
def glazing(x,y,z,w,n,side=False):
    def panel(obj,x0,y0,z0,width,height,depth,color):
        if side:obj.box(x+z0,y+y0,z+x0,depth,height,width,color)
        else:obj.box(x+x0,y+y0,z+z0,width,height,depth,color)
    for i in range(n):
        dx=-w/2+(i+.5)*w/n
        panel(window,dx,0,0,w/n-.06,8.72,.11,random.choice(['557b90','496677','384e5e']))
        panel(b,dx-w/n*.5,0,.07,.125,8.98,.23,bronze)
    panel(b,w/2,0,.07,.125,8.98,.23,bronze)
    for h in [-4.41,4.41,3.1]:panel(b,0,h,.11,w,.13,.15,bronze)
slab(0,.65,-3,26.5,34)
b.box(0,5.56,-4.9,23,9,25,limestone)
b.box(-6,5.6,8.2,12,9,1.8,slate)
glazing(-6,5.6,9.17,11,4)
glazing(6,5.6,7.7,10,3)
b.box(.55,5.55,8.5,2.1,9.1,2.3,limestone)
for j in range(22):b.box(.5,1.15+j*.41,9.7,2.1,.39,.14,limestone,R(.7,1.1))
for j in range(4):b.box(-5,1.02-j*.21,14+j*.77,6,.22,1,ivory)
for x in [-11.9,11.9]:
    b.box(x,5.5,12,.43,10,.43,bronze)
    b.box(x,5.55,-6,.5,9,22,bronze)
    glazing(x+.29*(1 if x>0 else -1),5.6,-6,19,6,True)
slab(.1,10.52,-2,27,34)
b.box(-.7,15.46,-4.2,21.7,9.3,24,slate)
glazing(-.65,15.47,7.94,21.3,7)
glazing(-.65,15.47,-16.3,21,7)
for x in [-11.7,10.3]:glazing(x,15.47,-4.2,23,7,True)
# Travertine spine with alternating joints and a timber privacy screen.
for i in range(13):
    for j in range(3):b.box(-10.8+j*1.28,1.4+i*1.55,11.1,1.253,1.52,2,limestone,R(.8,1.05))
for j in range(17):b.box(3.35+j*.4,15.48,11.23,.19,9.26,.84,teak,R(.76,1.22))
for i in range(35):b.box(-11.9+i*.69,10.94,11.3,.66,.11,6.65,teak,R(.65,1.02))
for j in range(9):
    x=-11.1+j*2.72
    window.box(x,12.58,14.25,2.68,3.1,.052,'91a5ad')
    b.box(x-1.34,12.54,14.25,.06,3.2,.1,bronze)
b.box(0,14.16,14.25,24.72,.095,.14,bronze)
slab(-.6,20.38,-2,25.2,30.5)
b.box(-.6,20.81,-2,24.7,.19,30.1,'aeaaa0')
for s in [-1,1]:
    b.box(-.6+s*12.38,21.43,-2,.43,1.69,30.5,ivory)
    b.box(-.6,21.43,-2+s*15,25,1.69,.4,ivory)
# Recessed pool, copings and timber terrace at the rear.
b.box(.6,.38,-23.85,24.4,.49,9.1,limestone)
water.box(2,.66,-23.8,18,.09,7.9,'339499')
for j in range(6):b.box(-6.8+j*.58,.707,-23.75,.045,.04,7.8,'61acaa')
for s in [-1,1]:
    b.box(2,.703,-23.8+4.1*s,18.9,.17,.4,ivory)
    b.box(2+9.2*s,.703,-23.8,.4,.17,8.3,ivory)
for i in range(14):b.box(-11.9+.31*i,.695,-23.83,.295,.16,8.8,teak,R(.8,1.08))
# Roof pavilion, slatted shade and outdoor seating.
b.box(6,24,-9.7,7,6.4,9,limestone)
b.box(6,27.35,-9.7,7.75,.37,9.55,ivory)
b.box(6,24,-5.09,3.2,6.2,.24,bronze)
for x in (-10,.65):
    for z in (-11,1):b.box(x,24.09,z,.27,6.35,.27,bronze)
    b.box(x,27.24,-5,.3,.35,12.6,bronze)
for j in range(24):b.box(-4.68,27.47,-11.3+j*.55,11.3,.4,.24,teak,R(.82,1.1))
for j in range(2):
    x=-8+j*5
    b.box(x,21.33,-4,2.4,.65,6.4,bronze)
    b.box(x,21.81,-4,2.35,.43,6.39,'eee7d7')
    b.box(x,22.2,-6.05,2.02,.46,1.37,'caa982')
for j in range(3):
    for i in range(5):
        b.box(-9+i*4.21,21.24,4+j*2.55,4.12,.4,2.46,'212c36')
        for k in range(5):b.box(-10.7+i*4.21+k*.84,21.455,4+j*2.55,.026,.02,2.46,'7c8994')
b.build('Pavilion',.035)
window.build('PavilionGlazing')
water.build('PoolWater')
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('.cache/Pavilion.blend'))
bpy.ops.export_scene.gltf(filepath=os.path.abspath('public/pavilion.glb'),export_format='GLB',export_apply=True,export_materials='NONE',export_vertex_color='ACTIVE',export_all_vertex_colors=True,export_yup=True)
