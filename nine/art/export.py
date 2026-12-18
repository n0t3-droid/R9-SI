"""Read Village.blend in Blender background mode without saving changes."""
import bpy
import json
from pathlib import Path
from bpy_extras.object_utils import world_to_camera_view

art = Path(__file__).resolve().parent
live = art.parent/'live'/'Blender.json'

def milestone(detail, state='active'):
    print(detail, flush=True)
    live.write_text(json.dumps({'name':'Blender','state':state,'detail':detail},
                               ensure_ascii=False),encoding='utf-8')

if not bpy.app.background or Path(bpy.data.filepath).resolve() != art/'Village.blend':
    raise RuntimeError('Run in background with Village.blend as input.')
milestone('Ich exportiere Dreiecke und Farbdaten für die Webansicht.')
scene = bpy.context.scene
scene.frame_set(1)
bpy.context.view_layer.update()
meshes = []
ntri = 0

def srgb(x):
    return min(255, max(0, round(255*(12.92*x if x<=.0031308 else 1.055*x**(1/2.4)-.055))))

def compact(x):
    return int(x) if x.is_integer() else round(x,5)

for ob in scene.objects:
    if ob.type != 'MESH' or ob.hide_render:
        continue
    mesh = ob.data
    mesh.calc_loop_triangles()
    c = '#'+bytes(srgb(v) for v in ob.color[:3]).hex()
    m = ob.matrix_world.transposed()
    vertices = [compact(v) for p in mesh.vertices for v in p.co]
    faces = [i for t in mesh.loop_triangles for i in t.vertices]
    assert len(faces)%3 == 0 and min(faces)>=0 and max(faces)<len(vertices)//3
    meshes.append(dict(name=ob.name,color=c,vertices=vertices,faces=faces,
                       matrix=[compact(v) for col in m for v in col]))
    ntri += len(faces)//3
manifest = dict(version=1,frame=1,meshes=meshes)
out = art/'manifest.json'
out.write_text(json.dumps(manifest,ensure_ascii=False,separators=(',',':'),allow_nan=False),encoding='utf-8')
assert json.loads(out.read_text(encoding='utf-8')) == manifest
print(len(meshes), 'meshes', ntri,'triangles',out.stat().st_size,'bytes',flush=True)
camera = scene.camera
projected = [world_to_camera_view(scene,camera,ob.matrix_world @ p.co)
             for ob in scene.objects if ob.type=='MESH' for p in ob.data.vertices]
extents = [(min(p[k] for p in projected),max(p[k] for p in projected)) for k in (0,1)]
print('camera x and y',extents,flush=True)
assert all(0<=a<b<=1 for a,b in extents)
milestone('Blender rendert die Dorfansicht für die Vorschau.')
scene.render.engine = 'BLENDER_WORKBENCH'
scene.render.resolution_percentage = 80
scene.render.image_settings.file_format = 'JPEG'
scene.render.image_settings.quality = 92
scene.render.filepath = str(art/'preview.jpg')
scene.display.render_aa = '8'
bpy.ops.render.render(write_still=True)
assert (art/'preview.jpg').stat().st_size > 10000
milestone(f'Dorf fertig · {len(meshes)} Meshes · {ntri} Dreiecke · 240 Bilder','done')

