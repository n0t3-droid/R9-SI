"""R9-SI | Abend am Mühlenbach
blender --factory-startup --python model.py
Run only in a new factory session. Rebuilds the adjacent Village.blend.
"""
import bpy
import sys
import json
import random
from math import sin, cos, pi, tau, radians
from pathlib import Path
from mathutils import Vector as V, Matrix, Euler

out = Path(__file__).resolve().parent
status = out.parent / 'live' / 'Blender.json'

def milestone(detail, state='active'):
    print(detail, flush=True)
    status.write_text(json.dumps(dict(name='Blender', state=state, detail=detail),
                                 ensure_ascii=False), encoding='utf-8')

if ('--factory-startup' not in sys.argv or bpy.data.filepath or bpy.data.is_dirty
        or set(bpy.data.objects.keys()) != {'Camera', 'Cube', 'Light'}):
    raise RuntimeError('Bitte eine neue Blender-Sitzung mit --factory-startup verwenden.')

milestone('Die Landschaft am Mühlenbach entsteht.')
for ob in list(bpy.data.objects):
    bpy.data.objects.remove(ob, do_unlink=True)
scene = bpy.context.scene
scene.name = 'R9-SI | Abend am Mühlenbach'
scene.frame_start, scene.frame_end, scene.render.fps = 1, 240, 24
rng = random.Random(919)
pick = rng.choice
R = rng.uniform
mats = {}
parts = {}
group = scene.collection
NIGHT = '253347'
WOOD = '6b3b32'
CEDAR = 'a55b38'
BRASS = 'f7aa42'
LIGHT = 'ffdc78'
IVORY = 'fff0ca'
PINE = '245962'
SEA = '198a8c'
ROSE = 'ed5060'
COAL = '212839'

def color(c):
    return tuple(((v/255+0.055)/1.055)**2.4 if v>10 else v/3294.6
                 for v in bytes.fromhex(c))+(1.0,)

def material(c):
    if c not in mats:
        m = bpy.data.materials.new('Pigment · '+c)
        m.diffuse_color = color(c)
        m.use_nodes = True
        bs = m.node_tree.nodes.get('Principled BSDF')
        bs.inputs['Base Color'].default_value = color(c)
        bs.inputs['Roughness'].default_value = .74
        if c == LIGHT:
            bs.inputs['Emission Color'].default_value = color(c)
            bs.inputs['Emission Strength'].default_value = 2.8
        mats[c] = m
    return mats[c]

def section(name):
    global group
    group = bpy.data.collections.new(name)
    scene.collection.children.link(group)

def obj(name, data=None, p=(0,0,0), parent=None):
    ob = bpy.data.objects.new(name, data)
    group.objects.link(ob)
    ob.parent = parent
    ob.location = p
    if data is None:
        ob.empty_display_size = .08
    return ob

# One mesh per moving assembly and pigment. No primitive operators or booleans.
def mesh(c, points, faces, parent=None):
    v, f = parts.setdefault((group, parent, c), ([], []))
    n = len(v)
    v.extend(points)
    f.extend(tuple(n+i for i in face) for face in faces)

def finish():
    global group
    for (group, parent, c), (verts, faces) in parts.items():
        name = (parent.name if parent else group.name)+' · '+c
        data = bpy.data.meshes.new(name)
        data.from_pydata(verts, [], faces)
        data.update()
        data.materials.append(material(c))
        ob = obj(name, data, parent=parent)
        ob.color = color(c)

cube = [(x,y,z) for z in (-.5,.5) for x,y in
        ((-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5))]
sides = [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]

def box(c, p, size, parent=None, rot=(0,0,0)):
    M = (rot if isinstance(rot, Matrix) else Euler(rot).to_matrix()) @ Matrix.Diagonal(V(size))
    mesh(c, [V(p)+M@V(q) for q in cube], sides, parent)

def beam(c, a, b, w, parent=None, thick=None):
    d = V(b)-V(a)
    box(c, (V(a)+V(b))*.5, (w, thick or w, d.length),
        parent, d.to_track_quat('Z','Y').to_matrix())

def rod(c, a, b, r, parent=None, top=None, n=10):
    M = (V(b)-V(a)).to_track_quat('Z','Y').to_matrix()
    verts = [V(p)+M@V((rad*cos(tau*i/n),rad*sin(tau*i/n),0))
             for p,rad in ((a,r),(b,r if top is None else top)) for i in range(n)]
    faces = [tuple(reversed(range(n))),tuple(range(n,2*n))]
    mesh(c, verts, faces+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)], parent)

def tuft(c, p, size, parent=None, jag=.08, n=8):
    verts, faces = [V(p)-V((0,0,size[2]))], []
    for j in range(3):
        a = (j-1)*pi/4
        for i in range(n):
            t = (i+.33*j)*tau/n
            verts.append(V(p)+V((size[0]*cos(a)*cos(t),size[1]*cos(a)*sin(t),
                                 size[2]*sin(a)))*R(1-jag,1+jag))
    verts.append(V(p)+V((0,0,size[2])))
    for i in range(n):
        k, l = i+1, 1+(i+1)%n
        faces.extend([(0,l,k),(k+2*n,l+2*n,len(verts)-1)])
        for j in (0,n):
            faces.extend([(j+k,j+l,j+n+k),(j+n+k,j+l,j+n+l)])
    mesh(c, verts, faces, parent)

def key(ob, frame, loc=None, rot=None):
    if loc is not None:
        ob.location = loc
        ob.keyframe_insert(data_path='location', frame=frame)
    if rot is not None:
        ob.rotation_euler = rot
        ob.keyframe_insert(data_path='rotation_euler', frame=frame)

section('01 · Wieseninsel')
for z,w,h,d,c in [(-.72,12.72,8.72,.24,NIGHT),(-.54,12.9,8.90,.12,'cf9051'),
                  (-.29,13,9,.4,'91533e'),(-.07,13.04,9.04,.14,'79ac52')]:
    box(c,(0,0,z),(w,h,d))
for i in range(26):
    box(pick(['9c644a','824b38','ba7454']),(-6.25+.5*i,-4.509,-.31),(.49,.024,R(.16,.29)))
# Curving stream, near bank and silver surface marks
for j in range(36):
    y = -4.375+j*.25
    edge = 4.78+.48*sin(y*1.14)
    box(pick(['42b4bc','36a9b5','44bbbf']),((edge+6.5)/2,y,.009),(6.5-edge,.25,.025))
    if j%2 == 0:
        tuft(pick(['91a893','677f76','d4c6a9']),(edge,y,.042),(.21,.32,R(.09,.25)))
    if j%3 == 0:
        box('b4f4e3',(R(edge+.3,6.17),y,.029),(.43,.025,.013))
for x,y in [(5.4,-3.45),(5.9,-2.8),(5.66,1.9),(5.4,2.2)]:
    rod('55974e',(x,y,.03),(x,y,.055),.21,n=9)
    tuft('ff95a0',(x,y,.1),(.1,.1,.07))
# Setts, grass borders and the path to the porch
pavers = ['d5ad79','dab77d','e5c494','d2a570','e4c08c']
for j in range(5):
    for i in range(18):
        x,y = -6.12+i*.57+.12*(j%2), -3.78+j*.47
        box(pick(pavers),(x,y,.022),(.553,.455,.048),rot=(0,0,R(-.023,.023)))
for j in range(3):
    for i in range(4):
        box(pick(pavers),(-2.39+i*.46,-1.58+j*.42,.023),(.45,.405,.055))
for i in range(5):
    box(CEDAR,(3.86+i*.49,-2.92,.1),(.47,1.84,.17))
for y in (-3.82,-2.02):
    for x in (3.75,5.93):
        rod(WOOD,(x,y,0),(x,y,.74),.082)
        rod(BRASS,(x,y,.73),(x,y,.79),.097)
    beam(CEDAR,(3.75,y,.62),(5.93,y,.62),.095)

milestone('Fachwerk, Ziegeldach und Fenster werden gebaut.')
section('02 · Das Haus zur goldenen Sonne')
house = obj('Sonnenhaus',p=(-1.6,1.34,.0))
def h(c,x,y,z,w,d,a,rot=(0,0,0)):
    box(c,(x,y,z),(w,d,a),house,rot)

h('6a6960',0,0,.24,4.87,3.8,.47)
h('ffd491',0,0,1.72,4.64,3.55,2.78)
mesh('ffdfaa',[(x,y,z) for y in (-1.78,1.78) for x,z in
                 ((-2.32,3.08),(2.32,3.08),(0,5.28))],
     [(0,1,2),(5,4,3),(3,4,1,0),(1,4,5,2),(2,5,3,0)],house)
for x in (-2.28,-.7,.7,2.28):
    h(WOOD,x,-1.81,1.78,.16,.17,2.87)
for z in (.48,2.88,3.1):
    h(WOOD,0,0,z,4.86,3.75,.115)
for y in (-1.68,0,1.68):
    h(WOOD,2.31,y,1.68,.16,.17,2.66)
for s in (-1,1):
    beam(WOOD,(s*.64,-1.84,3.11),(s*1.37,-1.84,3.88),.12,house)
    beam(CEDAR,(s*2.28,-1.88,2.29),(s*1.67,-1.88,2.88),.125,house)
    beam(WOOD,(0,-2.14,5.34),(s*2.77,-2.14,2.72),.21,house)
    h('753332',s*1.387,0,4.06,3.86,4.46,.17,(0,s*.758,0))
    for j in range(11):
        t = (j+.5)/11
        for i in range(11):
            h(pick(['ab3732','ba4232','d45436','c4462d','dd6236']),
              s*(2.78*t+.067),-2.025+i*.405,5.48-2.63*t,
              .386,.39,.124,(0,s*.697,0))
    h(WOOD,s*2.8,0,2.79,.16,4.56,.19)
    for i in range(6):
        h(CEDAR,s*2.54,i*.74-1.88,2.69,.55,.13,.14)
for i in range(12):
    h('e26c43',0,-2.1+i*.38,5.48,.29,.364,.24)
h('903c2d',1.25,1.03,4.89,.59,.65,1.84)
for i in range(6):
    h('cc6742',1.25,1.03,4.33+i*.26,.61,.67,.074)
h('f5bc7b',1.25,1.03,5.87,.78,.85,.19)
h(NIGHT,1.25,1.03,5.98,.49,.59,.045)
for s in (-1,1):
    x = s*1.48
    h(PINE,x,-1.88,1.78,1.16,.11,1.53)
    h(LIGHT,x,-1.948,1.78,.94,.06,1.31)
    h(CEDAR,x,-2,1.78,.07,.07,1.35)
    h(CEDAR,x,-2,1.8,.99,.07,.07)
    h(SEA,x,-2.01,1.04,1.27,.41,.24)
    for i in range(7):
        tx = x-.51+i*.17
        tuft('478148',(tx,-2.1,1.24),(.15,.16,.13),house)
        tuft(pick([ROSE,IVORY,BRASS]),(tx,-2.17,R(1.3,1.44)),(.088,.09,.09),house)
    y = .83*s
    h(WOOD,2.355,y,1.8,.095,1.12,1.4)
    h(LIGHT,2.42,y,1.8,.058,.93,1.2)
    h(PINE,2.47,y,1.8,.055,.064,1.25)
    h(PINE,2.47,y,1.8,.055,1,.08)
    h(CEDAR,2.47,y,1.09,.23,1.19,.12)
h(WOOD,0,-1.83,1.44,1.25,.17,2.38)
for i in range(6):
    h(SEA if i%2 else '18817e',-.43+.172*i,-1.935,1.44,.162,.09,2.18)
h(PINE,0,-2,1.96,.79,.05,.69)
h(LIGHT,0,-2.04,1.96,.65,.051,.56)
h(PINE,0,-2.09,1.96,.055,.06,.65)
tuft(BRASS,(.35,-2.07,1.25),(.08,.075,.08),house)
for i in range(3):
    h(['a48370','bc9e7b','dfc196'][i],0,-2.48+i*.265,.09+i*.116,1.54-i*.09,.36,.17)
for y,r,c in [(-1.85,.54,WOOD),(-1.94,.45,BRASS),(-2.01,.36,LIGHT)]:
    rod(c,(0,y,3.96),(0,y-.08,3.96),r,house,n=16)
h(WOOD,0,-2.125,3.96,.065,.09,.78)
h(WOOD,0,-2.125,3.96,.78,.09,.065)


milestone('Baumkronen, Garten und Festbeleuchtung entstehen.')
section('03 · Obstgarten und Festplatz')
for j,(x,y,H) in enumerate([(-5.32,-.24,2.38),(3.28,1.97,2.84),(-5.56,3.2,2.8),(1.54,3.67,1.95)]):
    rod(WOOD,(x,y,0),(x+.07,y,H),.24,top=.125)
    tree = obj('Wind · Baum '+str(j+1),p=(x,y,H*.63))
    colors = [['d36c2e','f4aa38','ffcc50'],['438761','66a654','93bf55'],
              ['317561','54a260','8cbd52'],['ca6336','eb873d','f7bd4c']][j]
    for k in range(7):
        a = tau*k/6
        s = 0 if k==6 else .76
        p = (s*cos(a),s*sin(a),H*.47+(.91 if k==6 else R(-.14,.28)))
        rod(CEDAR,(0,0,.03),p,.115,tree,top=.056)
        tuft(pick(colors),p,(.91,.92,.88),tree,.13)
        for t in range(3):
            off = V((R(-.66,.66),R(-.7,.7),R(-.22,.58)))
            tuft(pick(colors),V(p)+off,(.47,.45,.43),tree,.14,6)
        if k<6:
            tuft(ROSE,(1.48*cos(a),1.48*sin(a),p[2]-.16),(.128,.128,.145),tree)
    for f in range(0,241,10):
        a = f*tau/240
        key(tree,f+1,rot=(.031*sin(a*2+j),.047*cos(a*3+j),.015*sin(a)))
for y in (3.85,):
    for i in range(9):
        x = .8+i*.39
        box('e5aa66',(x,y,.46),(.27,.12,.89))
        box('f1c58a',(x,y,.91),(.2,.14,.2),rot=(0,.785,0))
    for z in (.23,.66):
        box(CEDAR,(2.21,y-.08,z),(3.51,.13,.105))
for i in range(188):
    x,y = R(-6.3,4),R(-1.61,4.29)
    if -4.18<x<.9 and y>-.63 or abs(x+1.6)<1.02 and y<-.63: continue
    for s in (-1,1):
        beam(pick(['498648','99bf51','699841']),(x,y,.015),
             (x+s*.08,y+.01,R(.11,.23)),.043)
    if i%4==0:
        rod('52833f',(x,y,.01),(x,y,.27),.02,n=5)
        tuft(pick([ROSE,BRASS,IVORY,'aa78bd']),(x,y,.29),(.097,.097,.083),n=5)
for i in range(19):
    x = R(-6.11,3.21)
    tuft(pick(['4b8842','92b552','659642']),(x,-4.21,.084),(.24,.17,.14),n=6)

def point(name,p,power):
    data = bpy.data.lights.new(name,'POINT')
    data.energy, data.color, data.shadow_soft_size = power,(1,.47,.13),.44
    return obj(name,data,p)

def lamppost(x,y,h):
    rod(NIGHT,(x,y,0),(x,y,h),.067,top=.05)
    rod(PINE,(x,y,.01),(x,y,.34),.19,top=.125)
    for z in (.35,h-.15,h+.41):
        rod(BRASS,(x,y,z),(x,y,z+.065),.106)
    rod(NIGHT,(x,y,h-.05),(x,y,h+.05),.13,top=.23,n=6)
    rod(LIGHT,(x,y,h+.05),(x,y,h+.47),.176,top=.23,n=6)
    for i in range(6):
        a,b = cos(i*tau/6),sin(i*tau/6)
        beam(NIGHT,(x+.178*a,y+.178*b,h+.05),(x+.23*a,y+.23*b,h+.47),.029)
    rod(PINE,(x,y,h+.47),(x,y,h+.73),.31,top=.045,n=6)
    tuft(BRASS,(x,y,h+.75),(.07,.07,.07))
    point('Laterne',(x,y-.16,h+.24),36)
lamppost(-5.6,-1.62,2.02)
lamppost(3.88,-1.41,2.63)
point('Veranda',(-1.6,-1.07,2.44),48)
for j,(a,b) in enumerate([((.94,-.66,2.79),(3.88,-1.41,3.07)),((-5.6,-1.62,2.47),(-4.33,-.74,2.84))]):
    def arc(t):
        return V(a).lerp(V(b),t)-V((0,0,.36*sin(pi*t)))
    n = 9 if not j else 5
    for i in range(n):
        p,q = arc(i/n),arc((i+1)/n)
        beam(NIGHT,p,q,.022)
        flag = obj('Wimpel',p=(p+q)*.5)
        d = (q-p)*.42
        mesh([ROSE,BRASS,SEA,IVORY][i%4],[-d,d,(.02,0,-.344)],[(0,2,1)],flag)
        for f in range(0,241,12):
            key(flag,1+f,rot=(.14+.26*sin(tau*f/48+i*.6),.04,0))
        tuft(LIGHT,p,(.056,.056,.068),n=5)

milestone('Der kleine Reisebus und seine Dachladung entstehen.')
section('04 · Sonnengelber Reisebus')
bus = obj('Bus · Feierabend',p=(1.74,-2.87,.065))
def van(c,x,y,z,w,d,h):
    box(c,(x,y,z),(w,d,h),bus)
van(NIGHT,0,0,.385,2.62,1.21,.25)
van('ea8631',0,0,.70,2.75,1.39,.57)
van(IVORY,0,0,.982,2.78,1.41,.138)
van('315469',0,0,1.31,2.65,1.29,.55)
van(IVORY,0,0,1.62,2.75,1.41,.16)
van('f9dba0',0,0,1.72,2.54,1.26,.075)
for s in (-1,1):
    van(IVORY,1.34*s,0,1.32,.08,.07,.55)
    van('b5cbc7',1.389*s,0,.444,.12,1.48,.13)
    van(PINE,1.39*s,0,.71,.036,.6,.25)
    for z in (.63,.71,.79):
        van('9dbab4',1.417*s,0,z,.037,.58,.022)
    for x in (-1.30,-.45,.42,1.30):
        van(IVORY,x,.647*s,1.31,.085,.097,.58)
    for x in (-.93,-.02,.83):
        van('84c3c4',x,.65*s,1.48,.44,.02,.035)
    van(NIGHT,.57,.714*s,.88,.18,.036,.052)
    for t in (-1,1):
        x = .91*t
        rod(COAL,(x,.48*s,.34),(x,.788*s,.34),.337,bus,n=16)
        rod(IVORY,(x,.787*s,.34),(x,.808*s,.34),.199,bus,n=16)
        rod(SEA,(x,.808*s,.34),(x,.843*s,.34),.128,bus)
        rod(LIGHT if t==1 else ROSE,(1.38*t,.49*s,.731),(1.424*t,.49*s,.731),.124,bus)
    van(WOOD,0,s*.394,1.81,1.94,.085,.079)
van('c94744',-.32,0,2.002,1.01,.71,.32)
for x in (-.64,0):
    van('883932',x,0,2.002,.066,.74,.34)
rod(SEA,(.55,-.485,2),(.55,.485,2),.24,bus)
rod(PINE,(.55,-.5,2),(.55,-.485,2),.16,bus)
for x in (-.84,-.64,-.44,-.24,-.04,.16,.36,.56,.76):
    van(CEDAR,x,0,1.847,.122,1.11,.056)

milestone('Spaziergang und Schwanzwedeln werden animiert.')
section('05 · Spaziergang mit Hund')
walker = obj('Mira · Spaziergang')
body = obj('Mira · Mantel',parent=walker)
skin = 'c98159'
def wearer(c,p,d):
    box(c,p,d,body)
wearer('216c76',(0,0,.87),(.46,.31,.59))
wearer(SEA,(0,0,.83),(.52,.33,.32))
wearer('84453b',(0,.203,.91),(.39,.21,.45))
wearer(CEDAR,(0,.24,1.05),(.416,.2,.11))
wearer(skin,(0,-.02,1.48),(.539,.475,.5))
wearer(WOOD,(0,.13,1.52),(.59,.29,.49))
wearer(ROSE,(0,-.028,1.19),(.57,.4,.136))
wearer(ROSE,(-.13,-.199,1.03),(.114,.077,.32))
wearer('ce6635',(0,0,1.752),(.67,.58,.16))
wearer('ed9943',(0,0,1.856),(.54,.51,.146))
tuft(BRASS,(0,0,1.991),(.123,.117,.117),body)
limbs = []
for s in (-1,1):
    wearer(COAL,(s*.117,-.268,1.495),(.058,.034,.081))
    wearer(WOOD,(s*.24,-.119,1.595),(.09,.34,.19))
    wearer('ef9b74',(s*.177,-.264,1.401),(.094,.02,.045))
    leg = obj('Schritt',p=(s*.132,0,.602),parent=walker)
    box(NIGHT,(0,0,-.242),(.19,.21,.48),leg)
    box(WOOD,(0,-.044,-.507),(.21,.32,.161),leg)
    arm = obj('Ärmel',p=(s*.303,0,1.059),parent=body)
    box(PINE,(0,0,-.168),(.165,.23,.365),arm)
    box(skin,(0,0,-.406),(.152,.163,.15),arm)
    limbs.append((s,leg,arm))
wearer('8a4131',(0,-.266,1.358),(.101,.023,.023))
for i in range(81):
    t = i*tau/80
    stride = sin(8*t)*.46
    # Narrow oval with smooth turns, following the tangent.
    key(walker,1+3*i,(-2.51+1.42*sin(t),-2.852-.49*cos(t),.056),
        (0,0,pi/2+t))
    key(body,1+3*i,(0,0,.033*abs(sin(t*8))),(0,.037*cos(t*8),0))
    for s,leg,arm in limbs:
        key(leg,1+3*i,rot=(s*stride,0,0))
        key(arm,1+3*i,rot=(-s*stride*.79,0,0))

dog = obj('Keks · Hütehund',p=(-.356,-2.256,.064))
dog.rotation_euler.z = -.41
def pet(c,p,d):
    box(c,p,d,dog)
pet('b75c32',(0,0,.436),(.38,.57,.36))
pet(IVORY,(0,-.26,.466),(.385,.135,.361))
pet(SEA,(0,-.232,.662),(.397,.23,.065))
pet('ce7741',(0,-.32,.838),(.486,.439,.41))
pet(IVORY,(0,-.546,.762),(.291,.17,.147))
pet(COAL,(0,-.642,.811),(.134,.074,.083))
pet(IVORY,(0,-.546,.94),(.084,.04,.235))
for s in (-1,1):
    pet(WOOD,(s*.237,-.297,.984),(.112,.182,.272))
    pet(COAL,(s*.116,-.55,.889),(.066,.038,.073))
    for k in (-1,1):
        pet('c27646',(s*.137,k*.18,.18),(.11,.137,.31))
        pet(IVORY,(s*.137,k*.18-.024,.063),(.126,.172,.12))
tail = obj('Keks · Freude',p=(0,.25,.5),parent=dog)
beam(CEDAR,(0,0,0),(0,.25,.264),.104,tail)
beam(IVORY,(0,.25,.264),(0,.33,.39),.105,tail)
for i in range(61):
    key(tail,1+4*i,rot=(.12,0,.92*sin(i*pi/2)))

milestone('Ich bündele die Geometrie und richte die Kamera ein.')
finish()
section('06 · Abendlicht')
def aim(ob,at):
    ob.rotation_euler = (V(at)-ob.location).to_track_quat('-Z','Y').to_euler()
for name, pos, power, tint, size in [
        ('Honiglicht',(-5,-6,11),1700,(1,.71,.43),6),
        ('Himmel',(6,-3,8),1030,(.58,.79,1),7),
        ('Saumlicht',(-1,5,8),1480,(1,.76,.44),4)]:
    light = bpy.data.lights.new(name,'AREA')
    light.energy,light.color,light.shape,light.size = power,tint,'DISK',size
    aim(obj(name,light,pos),(0,0,1))
cam = bpy.data.cameras.new('Dorfansicht')
scene.camera = obj('R9-SI | Dorfansicht',cam,(9,-22,13.6))
aim(scene.camera,(0,0,1.52))
cam.type = 'ORTHO'
cam.ortho_scale = 16.8
cam.passepartout_alpha = .92
scene.render.resolution_x,scene.render.resolution_y = 1500,1150
scene.render.resolution_percentage = 100
scene.render.engine = 'CYCLES'
scene.cycles.samples = 32
scene.cycles.use_denoising = True
scene.world.color = color('23364b')[:3]
scene.world.use_nodes = True
scene.world.node_tree.nodes.get('Background').inputs[0].default_value = color('354864')
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.sync_mode = 'FRAME_DROP'

def studio(sh):
    sh.light = 'STUDIO'
    sh.color_type = 'OBJECT'
    sh.show_object_outline = False
    sh.show_cavity = True
    sh.cavity_type = 'BOTH'
    sh.curvature_ridge_factor = 1.18
    sh.curvature_valley_factor = 1.45
    sh.show_shadows = True
    sh.shadow_intensity = .32
    sh.background_type = 'WORLD'
    for light in bpy.context.preferences.studio_lights:
        if light.name == 'paint.sl':
            sh.studio_light = light.name
            break

studio(scene.display.shading)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            space.shading.type = 'SOLID'
            studio(space.shading)
            space.overlay.show_overlays = False
            space.show_gizmo = False
            space.region_3d.view_perspective = 'CAMERA'
            space.region_3d.view_camera_zoom = 18
            space.region_3d.view_camera_offset = (0,0)
            space.camera = scene.camera
scene.frame_set(1)
bpy.context.view_layer.update()
save_versions = bpy.context.preferences.filepaths.save_version
try:
    bpy.context.preferences.filepaths.save_version = 0
    result = bpy.ops.wm.save_as_mainfile(filepath=str(out/'Village.blend'),compress=True)
    if 'FINISHED' not in result:
        raise RuntimeError('Speichern fehlgeschlagen.')
finally:
    bpy.context.preferences.filepaths.save_version = save_versions
counts = f"{len(parts)} Meshes, {sum(len(f) for v,f in parts.values())} Flächen"
milestone('Dorf gespeichert · '+counts+' · 240 Bilder', 'done')
if not bpy.app.background:
    def play():
        if not bpy.context.screen.is_animation_playing:
            bpy.ops.screen.animation_play()
        return None
    bpy.app.timers.register(play,first_interval=.6)

