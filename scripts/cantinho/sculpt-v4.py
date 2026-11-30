"""Reference-led organic sculpt, in mm; exports actual watertight mesh candidates."""
import bpy, math, json, sys
from pathlib import Path
from mathutils import Vector
out=Path(sys.argv[sys.argv.index('--')+1]);out.mkdir(parents=True,exist_ok=True)
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)

def ell(name,p,r):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64,ring_count=40,location=p)
    o=bpy.context.object;o.name=name;o.scale=r
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return o

def tube(name,points,widths,depths=None):
    # Catmull-Rom sweep: smooth, tapered locks, rather than chains of spheres.
    pts=[Vector(p) for p in points];v=[];faces=[];samples=[]
    depths=depths or widths
    for j in range(len(pts)-1):
        p0=pts[max(j-1,0)];p1=pts[j];p2=pts[j+1];p3=pts[min(j+2,len(pts)-1)]
        for k in range(8):
            t=k/8;p=.5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+(-p0+3*p1-3*p2+p3)*t*t*t)
            samples.append((p,widths[j]*(1-t)+widths[j+1]*t,depths[j]*(1-t)+depths[j+1]*t))
    samples.append((pts[-1],widths[-1],depths[-1]))
    for i,(p,w,d) in enumerate(samples):
        tangent=(samples[min(i+1,len(samples)-1)][0]-samples[max(0,i-1)][0]).normalized()
        a=Vector((0,1,0));a=(a-tangent*a.dot(tangent)).normalized();b=tangent.cross(a).normalized()
        for n in range(16):
            th=2*math.pi*n/16;v.append(tuple(p+a*(d*math.cos(th))+b*(w*math.sin(th))))
    for i in range(len(samples)-1):
        for n in range(16):a=i*16+n;b=i*16+(n+1)%16;faces.append((a,b,b+16,a+16))
    faces.append(tuple(reversed(range(16))));faces.append(tuple((len(samples)-1)*16+n for n in range(16)))
    m=bpy.data.meshes.new(name);m.from_pydata(v,[],faces);m.update();o=bpy.data.objects.new(name,m);bpy.context.collection.objects.link(o)
    return o

def merge(name,objects,voxel=.12):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objects:o.select_set(True)
    bpy.context.view_layer.objects.active=objects[0];bpy.ops.object.join();o=bpy.context.object;o.name=name
    mod=o.modifiers.new('Sculpt continuous surface','REMESH');mod.mode='VOXEL';mod.voxel_size=voxel;mod.use_smooth_shade=True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    mod=o.modifiers.new('Relax sculpt','SMOOTH');mod.factor=.65;mod.iterations=5;bpy.ops.object.modifier_apply(modifier=mod.name)
    return o

skin=merge('pele',[
    ell('Face oval',(151,36.6,102),(12.9,9.8,15)),
    ell('Queixo',(151,33,91.8),(8,6.5,5.5)),
    ell('Bochecha E',(144.4,29.9,99.4),(4.3,1.9,3.4)),ell('Bochecha D',(157.6,29.9,99.4),(4.3,1.9,3.4)),
    ell('Ponte nasal',(151,27.5,102),(1.35,1.5,3.8)),ell('Ponta nasal',(151,25.8,99.8),(1.75,1.85,1.6)),
    ell('Orelha E',(138.7,36,101),(2.4,2,4)),ell('Orelha D',(163.3,36,101),(2.4,2,4)),
    ell('Pescoco',(151,40,87),(4.8,4.8,6.6))])

# Scalp with a scalloped forehead boundary, a center part and a full back.
verts=[(151,39,121)];faces=[];N=128;R=36
for i in range(1,R+1):
    for j in range(N):
        th=2*math.pi*j/N;front=(1+math.cos(th))/2
        pmax=2.55-1.63*front**2
        p=i/R*pmax
        verts.append((151+14.6*math.sin(p)*math.sin(th),39-12.1*math.sin(p)*math.cos(th),103+18*math.cos(p)))
for j in range(N):faces.append((0,1+j,1+(j+1)%N))
for i in range(R-1):
    for j in range(N):a=1+i*N+j;b=1+i*N+(j+1)%N;faces.append((a,b,b+N,a+N))
inner=len(verts);verts.append((151,39,119.8))
for i in range(1,R+1):
    for j in range(N):
        th=2*math.pi*j/N;front=(1+math.cos(th))/2;p=i/R*(2.55-1.63*front**2)
        verts.append((151+13.4*math.sin(p)*math.sin(th),39-10.9*math.sin(p)*math.cos(th),103+16.8*math.cos(p)))
for j in range(N):faces.append((inner,inner+1+(j+1)%N,inner+1+j))
for i in range(R-1):
    for j in range(N):a=inner+1+i*N+j;b=inner+1+i*N+(j+1)%N;faces.append((a,a+N,b+N,b))
for j in range(N):
    a=1+(R-1)*N+j;b=1+(R-1)*N+(j+1)%N;faces.append((a,b,b+inner,a+inner))
m=bpy.data.meshes.new('Scalp');m.from_pydata(verts,[],faces);m.update();cap=bpy.data.objects.new('Scalp',m);bpy.context.collection.objects.link(cap)
hair=[cap]
for sign in [-1,1]:
    for j in range(5):
        # Broad diagonal forehead sweeps, meeting at the center part.
        hair.append(tube('Franja',[(151+sign*.4,35+j*.85,119-j*.1),(151+sign*4,29.2+j*.7,118-j*.65),(151+sign*9,28.4+j*.8,114.3-j*.6),(151+sign*13,31+j*.8,110.5-j*.55)], [.5,2.1,2,1.1],[.45,1.2,1.2,.7]))
    for j in range(4):
        y=32.5+j*3.5
        hair.append(tube('Mecha ondulada',[(151+sign*12.9,y,111.5),(151+sign*14,y-1,105),(151+sign*13.1,y-1.8,99),(151+sign*15,y-.6,93),(151+sign*14.4,y-2,87.3),(151+sign*11.2,y-1.3,85.5)], [1.9,2.5,2.3,2.6,1.9,.25],[1.5,1.8,1.7,1.8,1.4,.25]))
# Beard tapers to the chin, with overlapping locks forming continuous sculpted waves.
hair.append(ell('Barba base',(151,31,94),(10.8,6.4,8.2)))
for sign in [-1,1]:
    for j in range(4):
        hair.append(tube('Mecha barba',[(151+sign*(8.9-j*1.8),28.1-j*.65,98-j*.55),(151+sign*(8.3-j*1.5),25-j*.35,94-j*.6),(151+sign*(5.5-j*1.2),25.5-j*.25,89.7-j*.3),(151+sign*(3-j*.7),28,86.5)], [1.35,1.65,1.5,.4],[.85,1.05,.95,.4]))
    hair.append(tube('Bigode',[(151,24.4,98.6),(151+sign*2.8,23.6,97.6),(151+sign*5,24.7,97.2),(151+sign*6.5,25.6,98.2)],[.7,1.15,1,.15],[.7,.85,.7,.15]))
hair=merge('cabelo_barba',hair,.11)

# Separate inlaid facial curves are clipped to the face and share its surface.
details=[]
def surface_y(x,z):return 36.6-9.8*math.sqrt(max(.02,1-((x-151)/12.9)**2-((z-102)/15)**2))
for sign in [-1,1]:
    cx=151+sign*5.5
    for kind,z,w,r in [('Olho',104,2.25,.43),('Sobrancelha',110,2.5,.65)]:
        points=[]
        for k in range(7):
            t=-1+2*k/6;x=cx+t*w;zz=z+(.95 if kind=='Olho' else .8)*(1-t*t)
            points.append((x,surface_y(x,zz)-.08,zz))
        details.append(tube(kind,points,[r*.65]+[r]*5+[r*.65],[.55]*7))
# Smile opening and lip, deliberately shaped instead of an angular white rod.
mouth=tube('Sorriso',[(147.7,24.5,95.1),(149.2,23.9,94.3),(151,23.7,94.05),(152.8,23.9,94.3),(154.3,24.5,95.1)],[.28,.65,.8,.65,.28],[1,1.2,1.3,1.2,1])
details.append(mouth)

def encode(o):
    if len(o.data.polygons)>100000:
        bpy.context.view_layer.objects.active=o
        mod=o.modifiers.new('Adaptive print mesh','DECIMATE');mod.ratio=.18
        bpy.ops.object.modifier_apply(modifier=mod.name)
    m=o.data.copy();m.transform(o.matrix_world);m.calc_loop_triangles()
    return {'vertices':[c for v in m.vertices for c in v.co], 'triangles':[i for t in m.loop_triangles for i in t.vertices]}
(out/'sculpt-raw.json').write_text(json.dumps({'skin':encode(skin),'hair':encode(hair),'details':[encode(o) for o in details]}))
# A continuous draped surface follows knees, lap, waist and chest.
v=[];f=[];N=160
rows=[(19,23,19,12),(21,23.4,19.2,12.3),(25,25,19,13),(31,28,18,14.8),(37,32,16.8,15.4),(43,35,16,14),(49,39,12.8,10.3),(57,40,12.5,10),(66,40,12.5,10),(73,40,11.4,8.8),(78,40,7.6,6)]
for z,cy,rx,ry in rows:
    for j in range(N):
        t=2*math.pi*j/N
        fold=(.55*math.cos(9*t+.12*z)+.22*math.cos(15*t))*(.4+.6*max(0,math.cos(t)))
        v.append((151+(rx+fold)*math.sin(t),cy-(ry+fold)*math.cos(t),z+.3*math.cos(7*t)))
for i in range(len(rows)-1):
    for j in range(N):a=i*N+j;b=i*N+(j+1)%N;f.append((a,b,b+N,a+N))
f.append(tuple(reversed(range(N))));f.append(tuple((len(rows)-1)*N+j for j in range(N)))
m=bpy.data.meshes.new('Drape');m.from_pydata(v,[],f);m.update();o=bpy.data.objects.new('Drape',m);bpy.context.collection.objects.link(o)
robe=merge('tunica',[o,tube('Manga E',[(140,40,72),(137,34,67),(136,28,61)],[5.5,4.9,4.1]),tube('Manga D',[(162,40,72),(165,34,67),(166,28,61)],[5.5,4.9,4.1])],.15)
(out/'robe-raw.json').write_text(json.dumps(encode(robe)))
print('Organic sculpt exported',out)
