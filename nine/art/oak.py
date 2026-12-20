"""Run from a fresh Blender background session with Node.js available."""
import bpy, json, random, math, subprocess
from pathlib import Path
from mathutils import Vector
if not bpy.app.background:
    raise RuntimeError("Run Blender --background --factory-startup only")
here=Path(__file__).resolve().parent
cells=json.loads(subprocess.check_output(['node','-e',"console.log(JSON.stringify(require('./trees.cjs')()['tree:oak']))"],cwd=here.parent))
assert len(cells)==len({tuple(c[:3]) for c in cells})==198
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene
S.name="R9 · Eicheninsel 75026"
rng=random.Random(75026)
pick=rng.choice
ran=rng.uniform
def group(name):
    col=bpy.data.collections.new(name)
    S.collection.children.link(col)
    return col
wood=group('01 · Oak log | 64')
crown=group('02 · Oak leaves | 134')
bark=group('03 · Bark and roots')
ground=group('04 · Earth and river stones')
flowers=group('05 · Meadow')
studio=group('06 · Studio')
materials={}
def mat(code):
    if code not in materials:
        m=bpy.data.materials.new('#'+code)
        m.diffuse_color=tuple((int(code[i:i+2],16)/255)**2.2 for i in [0,2,4])+(1,)
        m.use_nodes=True
        shader=m.node_tree.nodes.get('Principled BSDF')
        shader.inputs['Base Color'].default_value=m.diffuse_color
        shader.inputs['Roughness'].default_value=.74
        materials[code]=m
    return materials[code]
cache={}
def box(col,name,pos,dims,color,b=.025,rot=(0,0,0)):
    key=(dims,color)
    if key not in cache:
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata([(i*dims[0]/2,j*dims[1]/2,k*dims[2]/2) for k in (-1,1) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]],[],[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)])
        mesh.materials.append(mat(color))
        cache[key]=mesh
    ob=bpy.data.objects.new(name,cache[key])
    col.objects.link(ob)
    ob.location=pos
    ob.rotation_euler=rot
    if b:
        mod=ob.modifiers.new('Soft edge','BEVEL')
        mod.width=b
        mod.segments=2
        mod.harden_normals=True
    return ob
logs=['774631','864e31','72402a','8a5439']
greens=['267354','388649','49963c','68aa3f','8dbb3b','b3d34c']
for x,y,z,name in cells:
    leaf=name=='oak_leaves'
    color=greens[max(0,min(5,y-3+pick([-1,0,0,1])))] if leaf else pick(logs)
    ob=box(crown if leaf else wood,name,(x,-z,y+.5),(1,1,1),color,.085 if leaf else .032)
    ob['R9 xyz']=[x,y,z]
    if not leaf and y<4:
        for i,j in [(1,0),(-1,0),(0,1),(0,-1)]:
            if x*i-z*j<1:continue
            for k in [-.31,-.1,.12,.32]:
                box(bark,'Furrow',(x+i*.507+j*k,-z+j*.507+i*k,y+ran(.38,.62)),(.048 if i else .105,.048 if j else .105,ran(.32,.82)),pick(['54301f','ab6842','62361e']),.012)
    if leaf and rng.random()<.54:
        box(flowers,'Bud',(x+ran(-.42,.42),-z+ran(-.42,.42),y+1),(.26,.26,.23),greens[min(5,y-2)],.045,(.15,.12,ran(0,1)))
for i in range(8):
    a=math.tau*i/8
    for j in range(3):
        d=1.15+j*.48
        box(bark,'Root',(d*math.cos(a),d*math.sin(a),.44-.17*j),(.87,.41,.8-.24*j),pick(logs),.055,(0,.32,a))
for x in range(-5,6):
    for y in range(-5,6):
        d=math.hypot(x,y)
        if d>5.27+ran(-.32,.32):continue
        height=round(ran(.68,1.31),1)
        box(ground,'Loam',(x,y,-.19-height/2),(1,1,height),pick(['685451','695449','835e49','936b4c']),.058)
        box(ground,'Moss',(x,y,-.12),(1,1,.29),pick(['76a744','81ac3f','96bc49','699945']),.048)
        if d<2:continue
        if rng.random()<.18:
            box(ground,'Pebble',(x,y,.15),(.56,.45,.37),pick(['899695','aab3ae']),.095,(.1,.1,ran(0,2)))
        for k in range(3):
            u,v=x+ran(-.4,.4),y+ran(-.4,.4)
            box(flowers,'Blade',(u,v,.115),(.066,.094,ran(.18,.34)),pick(['448038','76ab38','b9d947']),.0,(ran(-.44,.44),ran(-.48,.48),0))
            if rng.random()<.16:
                box(flowers,'Flower',(u,v,.29),(.157,.157,.13),pick(['ffc12b','ffedca','ff7436']),.024)
box(studio,'Backdrop',(0,0,-1.62),(200,200,.1),'82bac4',0)
def aim(ob,at):
    ob.rotation_euler=(Vector(at)-ob.location).to_track_quat('-Z','Y').to_euler()
for label,pos,energy,size,color in [('Sun',(-6,-8,14),2600,6,(1,.82,.59)),('Sky',(8,-3,8),1150,7,(.75,.88,1)),('Rim',(1,7,11),2600,5,(1,.94,.62))]:
    light=bpy.data.lights.new(label,'AREA')
    light.energy=energy
    light.shape='DISK'
    light.size=size
    light.color=color
    obj=bpy.data.objects.new(label,light)
    studio.objects.link(obj)
    obj.location=pos
    aim(obj,(0,0,3))
cam=bpy.data.objects.new('Oak portrait',bpy.data.cameras.new('Portrait'))
studio.objects.link(cam)
cam.location=(14,-21,14)
aim(cam,(0,0,3))
cam.data.type='ORTHO'
cam.data.ortho_scale=15.5
S.camera=cam
S.world=bpy.data.worlds.new('Skylight')
S.world.use_nodes=True
S.world.node_tree.nodes.get('Background').inputs['Color'].default_value=(.38,.49,.59,1)
S.view_settings.look='AgX - Medium High Contrast'
S.render.engine='CYCLES'
S.cycles.samples=10
S.cycles.max_bounces=3
S.cycles.use_denoising=True
S.render.resolution_x=S.render.resolution_y=920
S.render.resolution_percentage=100
S.render.image_settings.file_format='JPEG'
S.render.image_settings.quality=94
S.render.filepath='//../../../9show-Oak.jpg'
S['R9 seed']=75026
assert len(wood.objects)+len(crown.objects)==198
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        area.spaces.active.region_3d.view_perspective='CAMERA'
        area.spaces.active.overlay.show_overlays=False
        area.spaces.active.shading.color_type='MATERIAL'
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(here/'Oak.blend'),compress=True)
bpy.ops.render.render(write_still=True)

