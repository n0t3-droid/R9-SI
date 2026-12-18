"""Low-cost 9show mesh. Omit render lights, backdrop and bevel modifiers."""
import bpy, json
from pathlib import Path
art = Path(__file__).resolve().parent
assert bpy.app.background and Path(bpy.data.filepath).resolve()==art/'Oak.blend'
scene=bpy.context.scene
bpy.context.view_layer.update()
meshes=[]
for ob in scene.objects:
    if ob.type!='MESH' or ob.hide_render or ob.name.startswith('Backdrop'):
        continue
    mesh=ob.data
    mesh.calc_loop_triangles()
    m=ob.matrix_world.transposed()
    color=mesh.materials[0].name[:7]
    assert color.startswith('#') and len(color)==7
    meshes.append(dict(name=ob.name,color=color,
        vertices=[round(v,5) for p in mesh.vertices for v in p.co],
        faces=[i for t in mesh.loop_triangles for i in t.vertices],
        matrix=[round(v,5) for col in m for v in col]))
assert len(meshes)>198
(art/'oak.json').write_text(json.dumps(dict(version=1,meshes=meshes),separators=(',',':'),allow_nan=False),encoding='utf-8')
print(len(meshes),'oak components')
