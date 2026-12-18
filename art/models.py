# Blender 5.2 / --background --factory-startup --python models.py [-- slice]
import bpy,math,sys,json,os
from mathutils import Vector,Quaternion
from pathlib import Path
from math import cos,sin,pi
root=Path(__file__).resolve().parent
(root/'glb').mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
palette='754336 56332A AE6B41 E6A456 E9AF4A CD5237 217589 FFDFA3 A8A59C 716F73 37252C 49856C 943D32 C78A48 F4C968 587080 F6E3BC 475868 F07626 91ADB1'.split()
oak,dark,pine,gold,straw,red,blue,plaster,rock,shadow,void,teal,rust,maple,lite,slate,linen,iron,fire,silver=range(len(palette))
mats=[]
for val in palette:
 m=bpy.data.materials.new('Atlas_'+val)
 m.diffuse_color=[((int(val[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4)]+[1]
 m.use_nodes=True
 m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=m.diffuse_color
 m.node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value=.89
 mats.append(m)
def pivot(name,x=0,y=0,z=0):
 global part
 part=name
 parts[name]=[Vector((x,y,z)),[],[],[]]
def poly(verts,faces,col):
 o,v,f,p=parts[part]; base=len(v)
 v.extend((a,-c,b) for a,b,c in (Vector(t)-o for t in verts))
 f.extend([base+i for i in face] for face in faces)
 p.extend([col]*len(faces))
def solid(a,b,col):
 n=len(a)
 poly(a+b, [list(range(n)),list(reversed(range(n,n*2)))]+[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)],col)
def rect(x,z,w,d,y):
 return [(x+i*w/2,y,z+j*d/2) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
def box(x,y,z,w,h,d,col,angle=0,axis=(0,0,1)):
 q=Quaternion(axis,angle); v=Vector((x,y,z))
 def slab(t):return [q@Vector(p)+v for p in rect(0,0,w,d,t)]
 solid(slab(-h/2),slab(h/2),col)
def beam(a,b,w,col,d=None):
 a,b=Vector(a),Vector(b);v=b-a;q=Vector((0,1,0)).rotation_difference(v)
 def end(t):return [q@Vector(p)+t for p in rect(0,0,w,d or w,0)]
 solid(end(a),end(b),col)
def cyl(x,y,z,r,h,col,n=8,axis=(0,1,0),end=None):
 q=Vector((0,1,0)).rotation_difference(Vector(axis))
 def ring(t,r):return [Vector((x,y,z))+q@Vector((r*cos(2*pi*i/n),t,r*sin(2*pi*i/n))) for i in range(n)]
 solid(ring(-h/2,r),ring(h/2,end if end!=None else r),col)
def roof(x,y,z,w,h,d,col,orn=True,along=False,trim=gold):
 def point(i,j,t):return (x+t,y+j,z+i) if along else (x+i,y+j,z+t)
 def side(t):return [point(-w/2,0,t),point(w/2,0,t),point(0,h,t)]
 solid(side(-d/2),side(d/2),col)
 if far:return
 for i in [-1,1]:
  if close:
   for j in range(1,4):
    s=i*w*j/8
    beam(point(s,h*(1-j/4),-d/2),point(s,h*(1-j/4),d/2),.008,rust if col==red else dark)
  for t in ([d/2,-d/2] if close else [d/2]):
   beam(point(i*w/2,-.005,t),point(-i*.035 if orn else 0,h+(.032 if orn else 0),t),.023,trim)
   if close and orn:beam(point(-i*.035,h+.032,t),point(-i*.053,h+.018,t),.022,trim)
 beam(point(0,h,-d*.53),point(0,h,d*.53),.024,trim if orn else dark)
def house(x,z,w,d,e,h,col,y=0,wall=plaster,orn=True,along=False,door=True):
 if not far:box(x,y+.018,z,w+.025,.055,d+.02,shadow)
 box(x,y+e/2,z,w,e,d,wall)
 roof(x,y+e,z,(d if along else w)+.05,h,(w if along else d)+.045,col,orn,along)
 if door:box(x,y+e*.38,z+d/2,.088,e*.76,.017,dark)
 if far:return
 for i in [-1,1]:
  for j in [-1,1]:box(x+i*w*.47,y+e*.5,z+j*d*.48,.026,e+.008,.024,oak)
  if close:
   for v in (-1,0,1):box(x+i*w*.49,y+e*.5,z+v*d*.24,.022,e,.018,oak)
   if door:
    box(x+i*.052,y+e*.38,z+d/2+.006,.014,e*.76,.022,gold)
    if w>.27:
     box(x+i*w*.32,y+e*.59,z+d/2,.045,.049,.008,oak)
     box(x+i*w*.32,y+e*.59,z+d/2+.006,.011,.049,.007,lite)
  box(x,y+e*.95,z+i*d*.49,w,.024,.022,oak)
 if close and door:box(x,y+e*.77,z+d/2+.01,.125,.017,.022,gold)
def stairs(z,steps=3,width=.15,rise=.06,x=0):
 n=steps if close else 1
 for i in range(n):
  y=rise*(1-i/n);box(x,y/2,z+i*.032,width,y,.05,maple if i%2 else rock)
def wheel(x,y,z,r):
 pivot('Wheel',x,y,z)
 n=14 if close else 8
 for i in range(n):
  a=2*pi*i/n;b=2*pi*(i+1)/n
  def rim(t,l):return (x+l,y+r*cos(t),z+r*sin(t))
  beam(rim(a,.042),rim(b,.042),.023,gold)
  if close:beam(rim(a,-.037),rim(b,-.037),.022,oak)
  if close or i%2==0:beam(rim(a,-.037),rim(a,.042),.033,pine)
  if i%2==0:beam((x+.05,y,z),rim(a,.05),.017,maple)
 cyl(x,y,z,.028,.156,gold,8,(1,0,0))
 pivot('Axle');cyl(x-.086,y,z,.02,.06,dark,6,(1,0,0))
def make(k,level=3):
 if k=='townHall':
  box(0,.019,0,.5,.066,.35,shadow)
  house(0,-.025,.456,.308,.182,.178,red,.043,orn=level>0,along=True,door=False)
  if level>1:house(0,-.025,.224,.108,.088,.077,red,.336,wall=oak,along=True,door=False)
  if close and level>1:
   for i in range(-2,3):box(.039*i,.393,.033,.016,.056,.012,gold)
  house(0,.165,.168,.117,.18,.091,red,.067,oak,level>0)
  stairs(.245,rise=.079)
  if level==3:
   for i in [-1,1]:
    box(.155*i,.156,.154,.069,.141,.019,blue)
    if not far:
     box(.155*i,.229,.154,.094,.013,.025,gold)
     box(.155*i,.154,.166,.028,.028,.01,straw,.785)
 elif k=='longhouse':
  house(0,0,.55,.25,.13,.16,straw,along=True)
  if not far:
   for i in [-1,1]:
    beam((i*.237,0,.158),(i*.213,.14,.13),.027,oak)
    box(i*.11,.186,-.045,.044,.163,.044,shadow)
 elif k=='waterMill':
  house(-.087,-.02,.291,.338,.182,.147,red,.025)
  stairs(.181,x=-.087)
  if far:cyl(.158,.162,-.018,.154,.089,maple,8,(1,0,0))
  else:wheel(.156,.171,-.018,.147)
 elif k=='farm':
  house(-.111,-.119,.228,.171,.115,.116,straw,wall=pine,orn=False,along=True)
  for j in range(4 if not far else 2):
   box(0,.018,.039+j*(.063 if not far else .119),.426,.05,.052 if not far else .092,straw if j%2==0 else maple)
   if close:
    for i in range(10):cyl(-.19+i*.042,.062,.04+j*.063,.014,.065,lite if i%3 else gold,4,end=.003)
  box(.157,.041,-.107,.111,.083,.096,straw)
  if not far:box(.157,.044,-.107,.022,.092,.106,oak)
 elif k=='granary':
  for i in [-1,1]:
   for j in [-1,1]:box(i*.157,.074,j*.101,.045,.15,.045,oak)
  box(0,.134,0,.44,.036,.31,gold)
  house(0,0,.37,.229,.145,.12,straw,.145,pine,False,True)
  stairs(.177,4,.112,.145)
  if close:
   for i in [-1,1]:
    for n in range(4):box(i*(.074+n*.03),.216,.119,.011,.128,.01,oak)
 elif k=='loreHall':
  house(0,-.035,.393,.296,.17,.146,teal,.02,along=True)
  roof(0,.281,-.035,.26,.102,.316,teal,True,True)
  roof(0,.19,.123,.237,.129,.14,teal)
  box(.228,.111,.133,.06,.234,.068,rock)
  box(0,.061,.222,.09,.123,.059,oak)
  for i in [-1,1]:
   box(i*.049,.131,.223,.098,.022,.087,linen,i*.205)
   if not far:box(.228,.15,.17,.03,.03,.011,slate,.79)
 else: other(k)

def finish(key,label,level=3):
 global parts,far,close
 collection=bpy.data.collections.new(label)
 scene.collection.children.link(collection)
 objects=[]
 for lod in range(3):
  far=lod==2;close=lod==0
  parts={};pivot('Core')
  make(key,level)
  for name,(off,v,f,colors) in parts.items():
   if not f:continue
   ident=label+'_LOD'+str(lod)+'_'+name
   mesh=bpy.data.meshes.new(ident)
   mesh.from_pydata(v,[],f)
   for m in mats:mesh.materials.append(m)
   for face,idx in zip(mesh.polygons,colors):face.material_index=idx
   import bmesh
   bm=bmesh.new();bm.from_mesh(mesh);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));
   # Eliminate both sides of a shared internal seam, retain one surface on coplanar trim.
   bmesh.ops.triangulate(bm,faces=list(bm.faces))
   bm.normal_update()
   group={}
   for face in bm.faces:
    signature=tuple(sorted(tuple(round(x*1000) for x in p.co) for p in face.verts))
    group.setdefault(signature,[]).append(face)
   discard=[]
   for faces in group.values():
    if len(faces)>1:
     start=0 if any(f.normal.dot(faces[0].normal)<-.99 for f in faces[1:]) else 1
     discard.extend(faces[start:])
   if discard:bmesh.ops.delete(bm,geom=discard,context='FACES')
   bm.to_mesh(mesh);bm.free()
   mesh.update();ob=bpy.data.objects.new(ident,mesh);collection.objects.link(ob)
   ob.location=(off.x,-off.z,off.y)
   objects.append(ob);ob.select_set(True)
 bpy.ops.export_scene.gltf(filepath=str(root/'glb'/(label+'.glb')),use_selection=True,export_yup=True,
   export_format='GLB',export_cameras=False,export_lights=False,export_animations=False)
 for o in objects:
  o.select_set(False);o.hide_set('_LOD0_' not in o.name);o.hide_render='_LOD0_' not in o.name
  o.location.x+=len(done)%4*1.12;o.location.y-=len(done)//4*1.15
 done.append(label)

exec(compile((root/'details.py').read_text(),'details.py','exec'))
keys='townHall longhouse well palisade farm pasture granary waterMill logging sawmill quarry mine storehouse workshop smithy loreHall market tradePost treasury royalMint barracks hirdHall stable camp fort watchtower fieldShrine shrine fishery harbor shipyard greatTemple'.split()
done=[]
for i,k in enumerate(keys):
 if 'slice' in sys.argv and k not in ['townHall','farm','waterMill','longhouse','granary','loreHall']:continue
 finish(k,'%02d%s_'%(i//4+1,'ABCD'[i%4])+k)
for j,level in enumerate(['settlement','village','city']):finish('townHall','01A_'+level,j)
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'Asgard.blend'))
