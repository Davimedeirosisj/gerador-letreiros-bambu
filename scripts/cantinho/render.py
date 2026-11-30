"""Blender background renderer of the actual production meshes (not AI artwork)."""
import bpy, json, sys, math
from pathlib import Path
from mathutils import Vector

args=sys.argv[sys.argv.index('--')+1:]
folder=Path(args[0]); data=json.loads((folder/'montagem-malhas.json').read_text(encoding='utf-8'))
project=json.loads((folder/'projeto.json').read_text(encoding='utf-8'))
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'; scene.unit_settings.length_unit='MILLIMETERS'
materials={}
def linear(v): return v/12.92 if v<=0.04045 else ((v+0.055)/1.055)**2.4
for key,h in project['palette'].items():
    m=bpy.data.materials.new('PLA '+key);m.diffuse_color=tuple(linear(int(h[i:i+2],16)/255) for i in (1,3,5))+(1,)
    m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=m.diffuse_color;p.inputs['Roughness'].default_value=0.72
    materials[key]=m
objects=[]
for part in data['parts']:
    if part['id'].startswith('T'):continue
    collection=bpy.data.collections.new(part['id']+' '+part['label']);scene.collection.children.link(collection)
    for c in part['components']:
        v=c['vertices'];t=c['triangles'];mesh=bpy.data.meshes.new(part['id']+' '+c['color'])
        mesh.from_pydata([tuple(v[j+k]*.001 for k in range(3)) for j in range(0,len(v),3)],[],[t[j:j+3] for j in range(0,len(t),3)])
        mesh.update();obj=bpy.data.objects.new(mesh.name,mesh);collection.objects.link(obj);obj.data.materials.append(materials[c['color']]);obj['part_id']=part['id'];obj['filamento']=c['color'];obj['units']='metres'
        if part['id'] in ['J01','J02','J03','J04','V02']:
            for polygon in mesh.polygons:polygon.use_smooth=True
        objects.append(obj)
ground=bpy.data.materials.new('Fundo creme');ground.diffuse_color=(.67,.59,.47,1)
bpy.ops.mesh.primitive_plane_add(size=2000,location=(.095,.045,-.00015));plane=bpy.context.object;plane.name='Fundo - não imprimir';plane.data.materials.append(ground)
def aim(obj,target): obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
def area(name,p,power,size):
    d=bpy.data.lights.new(name,'AREA');d.energy=power;d.shape='DISK';d.size=size;o=bpy.data.objects.new(name,d);scene.collection.objects.link(o);o.location=p;aim(o,(.095,.04,.07))
area('Luz principal',(.04,-.24,.39),1.8,.28);area('Preenchimento',(.35,-.04,.22),0.75,.24);area('Recorte',(-.09,.2,.3),1.25,.2)
scene.world.color=(.25,.25,.25)
camera_data=bpy.data.cameras.new('Camera');camera=bpy.data.objects.new('Camera',camera_data);scene.collection.objects.link(camera);scene.camera=camera;camera_data.type='ORTHO';camera_data.clip_start=.001;camera_data.clip_end=20
scene.render.engine='CYCLES';scene.cycles.samples=40;scene.cycles.use_denoising=True;scene.cycles.device='CPU'
scene.render.resolution_x=1300;scene.render.resolution_y=1400;scene.render.resolution_percentage=100
scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=0
scene.render.image_settings.file_format='PNG';scene.render.film_transparent=False
def render(name,p,target,ortho):
    camera.location=p;aim(camera,target);camera_data.ortho_scale=ortho;scene.render.filepath=str(folder/name);bpy.ops.render.render(write_still=True)
camera.location=(.27,-.39,.235);aim(camera,(.095,.042,.084));camera_data.ortho_scale=.24
if '--face' in args:
    scene.render.resolution_x=1500;scene.render.resolution_y=1500
    render('rosto-real-detalhe.png',(.179,-.22,.119),(.151,.033,.101),.052)
    render('rosto-real-perfil.png',(.31,-.18,.125),(.151,.036,.102),.058)
    sys.exit(0)
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'cantinho-com-jesus-editavel.blend'))
render('montagem-real-frente.png',(.27,-.39,.235),(.095,.042,.084),.24)
if '--single' in args:sys.exit(0)
scene.render.resolution_x=1300;scene.render.resolution_y=1600
render('livros-detalhe-real.png',(.074,-.38,.12),(.067,.05,.091),.185)
# Exploded view is derived only from translations of the same production components.
for obj in objects:
    pid=obj['part_id']
    if pid=='B02':obj.location.z-=.018
    elif pid=='E01':obj.location.y+=.018;obj.location.z+=.025
    elif pid.startswith('L'):obj.location.y-=.025;obj.location.z+=.025
    elif pid.startswith('J'):obj.location.x+=.02;obj.location.z+=.03
    elif pid.startswith('V'):obj.location.x-=.025;obj.location.z+=.018
plane.location.z=-.02
scene.render.resolution_x=1500;scene.render.resolution_y=1400
render('montagem-explodida-real.png',(.32,-.43,.29),(.1,.035,.09),.31)
print('Renderizações e fonte Blender gravados:',folder)
