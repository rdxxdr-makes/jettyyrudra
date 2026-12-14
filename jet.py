"""Jettyrudra, an original, jointed courier robot. Run in Blender 4.3 with --background --python.
Arguments after -- are the frames directory, output size, sample count and a list of poses."""
import bpy, math, sys, os, json
from mathutils import Vector
from math import sin, cos, radians as rad, pi
args=sys.argv[sys.argv.index('--')+1:]
out,size,samples=args[0],int(args[1]),int(args[2])
os.makedirs(out, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=samples
scene.cycles.use_denoising=False
scene.cycles.max_bounces=4
scene.cycles.use_adaptive_sampling=True
scene.render.resolution_x=scene.render.resolution_y=size
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGBA'
scene.render.film_transparent=True
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.world=bpy.data.worlds.new('Studio')
scene.world.color=(.185,.226,.318)
def mat(name,c,metal=.35,gloss=.25,light=0):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    node=m.node_tree.nodes['Principled BSDF']
    node.inputs['Base Color'].default_value=(*c,1)
    node.inputs['Metallic'].default_value=metal
    node.inputs['Roughness'].default_value=gloss
    node.inputs['Coat Weight'].default_value=.35
    node.inputs['Coat Roughness'].default_value=.17
    if light:
        node.inputs['Emission Color'].default_value=(*c,1)
        node.inputs['Emission Strength'].default_value=light
    return m
red=mat('Vermilion',(0.71,.012,.006),.42,.23)
candy=mat('Candy',(.94,.038,.009),.32,.22)
deep=mat('Oxblood',(.34,.009,.003),.56,.29)
graph=mat('Titanium',(.048,.06,.087),.78,.27)
grey=mat('Nickel',(.27,.33,.41),.86,.21)
silver=mat('Aluminium',(.64,.72,.78),.84,.22)
dark=mat('Flex',(.009,.013,.026),.16,.36)
black=mat('Visor',(.002,.006,.018),.24,.24)
ivory=mat('Pearl',(.98,.94,.83),.29,.24)
teal=mat('Ice',(.016,.78,1),.14,.17,3.2)
pale=mat('Ice lights',(.24,1,1),.05,.19,3.8)
orange=mat('Drive',(1,.23,.011),.2,.2,4)
amber=mat('Copper',(1,.32,.013),.61,.23)
def place(o,p,pos,rot=(0,0,0)):
    o.parent=p
    o.location=pos
    o.rotation_euler=tuple(rad(v) for v in rot)
    return o
def joint(name,p,pos):
    obj=bpy.data.objects.new(name,None)
    bpy.context.collection.objects.link(obj)
    return place(obj,p,pos)
def finish(o,p,pos,m,b=0,rot=(0,0,0),smooth=True):
    o.data.materials.append(m)
    if b:
        v=o.modifiers.new('Rolled edge','BEVEL')
        v.width=b
        v.segments=5
        v.harden_normals=True
    if smooth:
        for poly in o.data.polygons:poly.use_smooth=True
    if b:o.modifiers.new('Normals','WEIGHTED_NORMAL')
    return place(o,p,pos,rot)
def box(p,pos,dims,m,b=.05,rot=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(size=1)
    obj=bpy.context.object
    for pt in obj.data.vertices:
        pt.co.x*=dims[0];pt.co.y*=dims[1];pt.co.z*=dims[2]
    return finish(obj,p,pos,m,b,rot)
def cyl(p,pos,r,h,m,b=.03,rot=(0,0,0),n=48,r2=None):
    bpy.ops.mesh.primitive_cone_add(vertices=n,radius1=r,radius2=r if r2==None else r2,depth=h)
    return finish(bpy.context.object,p,pos,m,b,rot)
def ball(p,pos,dims,m,rot=(0,0,0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=32)
    ob=finish(bpy.context.object,p,pos,m,0,rot)
    ob.scale=dims
    return ob
def mesh(verts,faces):
    md=bpy.data.meshes.new('Shell')
    md.from_pydata(verts,[],faces);md.update()
    obj=bpy.data.objects.new('Shell',md)
    bpy.context.collection.objects.link(obj)
    return obj
def plate(p,pos,pts,depth,m,b=.035,rot=(0,0,0)):
    if sum(x1*y2-y1*x2 for (x1,y1),(x2,y2) in zip(pts,pts[1:]+pts[:1]))<0:pts=pts[::-1]
    n=len(pts)
    v=[(x,y,z) for y in (-depth/2,depth/2) for x,z in pts]
    faces=[list(range(n)),list(range(2*n-1,n-1,-1))]+[(i,n+i,n+(i+1)%n,(i+1)%n) for i in range(n)]
    return finish(mesh(v,faces),p,pos,m,b,rot)
def soft(p,pos,dims,m,ex=.66,rot=(0,0,0)):
    def powr(x):return math.copysign(abs(x)**ex,x)
    q=88;v=[];f=[]
    for i in range(49):
        a=pi*(i/48-.5)
        for j in range(q):
            t=2*pi*j/q
            v.append((dims[0]*powr(cos(a)*cos(t)),dims[1]*powr(cos(a)*sin(t)),dims[2]*powr(sin(a))))
            if i:
                k=(i-1)*q+j;l=(i-1)*q+(j+1)%q
                f.append((k,l,l+q,k+q))
    return finish(mesh(v,f),p,pos,m,0,rot)
def tube(p,pts,width,m):
    curve=bpy.data.curves.new('Trace','CURVE')
    curve.dimensions='3D';curve.bevel_depth=width;curve.bevel_resolution=4
    sp=curve.splines.new('POLY');sp.points.add(len(pts)-1)
    for a,b in zip(sp.points,pts):a.co=(*b,1)
    obj=bpy.data.objects.new('Trace',curve);bpy.context.collection.objects.link(obj)
    obj.parent=p;obj.data.materials.append(m)
    for end in [pts[0],pts[-1]]:ball(p,end,(width,)*3,m)
def mirror(pts,s):return [(x*s,z) for x,z in pts]
side=(0,90,0);front=(90,0,0)
root=joint('Hips',None,(0,0,1.53))
body=joint('Spine',root,(0,0,0))
head=joint('Head',body,(0,0,2.03))
# Cranial shells and floating visor surround
soft(head,(0,.04,0),(1.32,1.06,1.07),red,.76)
soft(head,(0,-.09,-.09),(1.29,1.014,.96),candy,.74)
soft(head,(0,-.158,-.092),(1.255,1,.885),deep,.7)
soft(head,(0,-.207,-.103),(1.23,.99,.834),graph,.655)
soft(head,(0,-.272,-.121),(1.182,.965,.777),black,.65)
for s in [-1,1]:
    soft(head,(s*.484,-1.222,-.09),(.115,.055,.243),teal,.89,(0,0,s*4))
    soft(head,(s*.484,-1.247,-.09),(.082,.036,.215),pale,.92,(0,0,s*4))
    for i in range(3):
        box(head,(s*(.687+i*.078),-1.159+i*.021,-.345),(.036,.025,.097),amber,.011,(0,21,14*s))
    # swept earpieces with polished inset
    plate(head,(s*.94,.009,.824),mirror([(-.555,-.079),(.191,.67),(.315,.69),(.399,-.165)],s),.54,deep,.088)
    plate(head,(s*.94,-.055,.84),mirror([(-.52,-.15),(.183,.643),(.29,.679),(.372,-.166)],s),.5,candy,.065)
    plate(head,(s*.94,-.298,.84),mirror([(-.23,.04),(.18,.493),(.236,.485),(.266,-.157)],s),.06,graph,.027)
    plate(head,(s*.94,-.335,.84),mirror([(-.1,.027),(.154,.338),(.165,-.057)],s),.025,amber,.01)
    for x,w,r,m in [(1.21,.19,.525,graph),(1.31,.07,.456,silver),(1.381,.12,.415,red),(1.45,.043,.318,deep),(1.477,.036,.288,graph),(1.5,.035,.218,ivory),(1.53,.023,.149,red)]:
        cyl(head,(s*x,.051,-.128),r,w,m,min(w*.36,.038),side)
    for i in range(3):
        box(head,(s*1.137,-.49,-.55+i*.108),(.14,.26,.047),graph,.018,(0,0,23*s))
# A tiny smile and a wind chevron
tube(head,[(i*.014,-1.235,-.306+.00065*i*i) for i in range(-10,11)],.025,teal)
for i in range(2):
    plate(head,(0,-1.033+i*.071,.61+i*.097),[(-.21,.055),(0,-.025),(.21,.055),(.21,0),(0,-.092),(-.21,0)],.026,ivory,.01,(-40,0,0))
# Drive housing, chest, articulated waist
cyl(body,(0,0,1.105),.434,.41,graph)
soft(body,(0,.019,.229),(.593,.444,.522),dark)
for i in range(3):
    cyl(body,(0,0,.017+i*.143),.524+i*.043,.107,graph,.025,n=12)
soft(body,(0,.007,.714),(.834,.527,.52),deep)
soft(body,(0,-.018,.765),(.839,.55,.484),red)
for s in [-1,1]:
    plate(body,(0,-.479,.775),mirror([(.044,.23),(.705,.29),(.642,.03),(.339,-.184),(.06,-.1)],s),.17,candy,.051,(-12,0,s*17))
    plate(body,(0,-.634,.734),mirror([(.175,.074),(.615,.148),(.54,.061),(.18,-.023)],s),.035,ivory,.016,(-12,0,s*17))
    box(body,(s*.54,-.036,.143),(.237,.693,.262),red,.076,(0,s*7,0))
    box(body,(s*.62,.505,.799),(.545,.569,1.091),graph,.142)
    cyl(body,(s*.62,.505,.335),.246,.298,grey,.043)
    cyl(body,(s*.62,.505,.179),.213,.058,orange,.02)
    plate(body,(s*.85,.596,.991),mirror([(-.2,-.445),(.287,.471),(.842,.825),(.737,.146),(.229,-.479)],s),.197,red,.063)
    plate(body,(s*.86,.488,.991),mirror([(.25,.272),(.635,.575),(.558,.307),(.128,-.139)],s),.02,ivory,.009)
    plate(body,(s*.98,.609,.681),mirror([(-.04,-.45),(.765,.231),(.666,-.199),(.35,-.45)],s),.136,graph,.034)
for y,r,h,m in [(-.587,.274,.119,graph),(-.653,.223,.048,silver),(-.691,.183,.044,dark),(-.715,.134,.026,teal)]:
    cyl(body,(0,y,.788),r,h,m,.013,front,6)
soft(root,(0,0,-.047),(.59,.421,.365),graph)
plate(body,(0,-.477,.123),[(-.346,.135),(0,.065),(.346,.135),(.268,-.035),(0,-.118),(-.268,-.035)],.115,red,.037)
arms={};legs={};jets=[]
for s in [-1,1]:
    a=joint('Shoulder',body,(s*.857,0,.842))
    e=joint('Elbow',a,(0,0,-.686))
    w=joint('Wrist',e,(0,0,-.595))
    arms[s]=(a,e,w)
    ball(a,(0,0,0),(.31,.33,.308),graph)
    cyl(a,(0,0,-.43),.251,.492,grey,.044,n=12,r2=.282)
    cyl(a,(0,0,-.232),.319,.159,dark)
    soft(a,(s*.069,0,-.066),(.392,.429,.331),red)
    cyl(a,(s*.063,0,-.181),.391,.062,ivory,.019)
    cyl(a,(s*.063,0,-.244),.37,.063,deep,.019)
    cyl(a,(0,0,-.498),.272,.088,graph)
    ball(e,(0,0,0),(.237,.251,.232),dark)
    cyl(e,(0,0,-.35),.327,.491,red,.065,r2=.278)
    cyl(e,(0,0,-.535),.323,.054,deep,.012)
    cyl(e,(0,0,-.601),.27,.13,grey,.02)
    box(e,(0,-.284,-.319),(.297,.085,.274),deep,.04)
    for i in range(2):box(e,(0,-.33,-.271-i*.086),(.191,.028,.042),ivory,.012)
    soft(w,(0,0,-.213),(.236,.17,.239),dark)
    box(w,(0,.1,-.17),(.408,.211,.294),red,.091)
    for i in range(4):
        x=(i-1.5)*.119
        box(w,(x,0,-.353+abs(x)*.19),(.113,.28,.201),graph,.044)
        box(w,(x,-.11,-.343+abs(x)*.19),(.103,.115,.136),grey,.035)
    box(w,(-s*.207,-.095,-.163),(.156,.192,.262),graph,.06,(16,s*28,0))
    cyl(w,(0,-.156,-.135),.09,.03,teal,.01,front)
    h=joint('Hip',root,(s*.373,0,0))
    k=joint('Knee',h,(0,0,-.674))
    f=joint('Ankle',k,(0,0,-.56))
    legs[s]=(h,k,f)
    cyl(h,(0,0,-.326),.262,.617,dark,.064)
    cyl(h,(0,0,-.354),.301,.396,grey,.046,n=12,r2=.354)
    soft(h,(0,-.149,-.338),(.286,.209,.251),red)
    cyl(h,(0,0,-.55),.281,.09,graph)
    ball(k,(0,0,0),(.286,.272,.268),dark)
    cyl(k,(0,0,0),.179,.62,grey,.017,side)
    cyl(k,(s*.32,0,0),.109,.029,graph,.007,side)
    cyl(k,(0,0,-.332),.332,.489,deep,.054,r2=.363)
    cyl(k,(0,0,-.306),.351,.371,candy,.05,r2=.379)
    soft(k,(0,-.225,-.075),(.308,.214,.267),red)
    box(k,(0,-.439,-.084),(.243,.025,.06),ivory,.015)
    cyl(k,(0,0,-.504),.358,.061,ivory,.012)
    soft(f,(0,-.123,-.067),(.378,.526,.258),red,.672)
    box(f,(0,-.141,-.197),(.748,1.024,.171),graph,.079)
    box(f,(0,-.163,-.266),(.668,.911,.081),dark,.035)
    box(f,(0,-.63,-.096),(.472,.045,.08),deep,.02)
    cyl(f,(0,.023,-.299),.234,.071,grey,.027)
    cyl(f,(0,.023,-.335),.163,.021,orange,.009)
    jets.append(joint('Nozzle',f,(0,.023,-.338)))
# Orthographic product camera keeps the feet aligned with the contact surface.
def point(o,at):
    o.rotation_euler=(Vector(at)-o.location).to_track_quat('-Z','Y').to_euler()
def lamp(name,where,power,rgb,width,height):
    data=bpy.data.lights.new(name,'AREA')
    data.energy=power;data.color=rgb
    data.shape='RECTANGLE'; data.size=width;data.size_y=height
    ob=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(ob)
    ob.location=where;point(ob,(0,0,2.3))
lamp('Key',(-4,-5,9),730,(1,.935,.838),5,3)
lamp('Fill',(5,-5,5),422,(.73,.86,1),3,5)
lamp('Silver rim',(3,3,6),1250,(1,.85,.695),2,5)
lamp('Edge',(-4,2,4),810,(.65,.82,1),1.35,4)
lamp('Bounce',(0,-4,-1),75,(1,.56,.39),4,1)
bpy.ops.object.camera_add(location=(-5.5,-18,5.57))
cam=scene.camera=bpy.context.object
point(cam,(0,0,2.49))
cam.data.type='ORTHO';cam.data.ortho_scale=5.96
def turn(obj,x=0,y=0,z=0):
    obj.rotation_euler=tuple(rad(a) for a in (x,y,z))
# Each pose carries height, pitch, bank, yaw, spine and neck, then three rotations per limb.
# Positive leg pitch drives the knee forward. The shin counter-rotates into touchdown.
poses={
 -1: (1.56,3,-5,6,3,-3,-6, (3,-32, -29,-8),(9,32, -39,15), (45,-11,-69,6),(6,15,-37,7)),
 0: (1.61,57,-22,27,5,-48,-16, (26,-35,-88,0),(-13,21,-14,0), (8,-8,-12,14),(26,7,-32,11)),
 7: (1.65,25,-12,-5,7,-26,3, (29,-41,-32,-10),(23,55, -40,12), (16,-9,-29,1),(29,12,-41,-3)),
 13:(1.55,-9,1,-12,2,6,7, (15,-58,-27,-4),(24,54,-28,4),(22,-12,-24,-1),(2,14,-14,10)),
 17:(1.49,0,0,-6,3,-5,6, (0,-38,-15,-5),(0,33,-19,8),(22,-14,-29,7),(0,15,-11,11)),
 21:(.875,0,2,2,32,-8,4,(-32,-22,-12,6),(25,39,-33,19),(77,-29,-89,12),(-3,25,-93,60)),
 24:(.893,0,2,2,31,-12,5,(-30,-22,-13,7),(25,39,-33,19),(76,-29,-88,12),(-3,25,-92,60)),
 28:(1.062,0,-1,1,19,-18,1,(-26,-19,-42,4),(19,29,-32,6),(64,-19,-79,15),(1,22,-82,58)),
 35:(1.505,0,-3,0,0,-5,0,(7,-19,-34,3), (6,18,-24,4), (11,-11,-19,8),(2,12,-13,11)),
 39:(1.48,0,0,1,2,-3,-5,(5,-18,-29,1),(3,20,-21,3),(14,-13,-19,5),(6,14,-13,7)),
 46:(1.48,0,0,1,2,-3,-5,(5,-18,-29,1),(3,20,-21,3),(14,-13,-19,5),(6,14,-13,7)),
 50:(1.221,0,1,-9,12,-11,3,(25,-21,-35,2),(26,27,-34,2),(42,-16,-71,29),(32,17,-61,29)),
 55:(1.59,-8,-4,5,3,-15,0,(8,-27,-12,0),(6,26,-14,0),(14,-8,-25,5),(18,11,-22,4)),
 61:(1.58,11,14,17,3,-23,-3,(21,-16,-11,5),(-55,63,-66,0),(4,-6,-20,7),(24,6,-34,7))
}
def mix(a,b,t):
    if isinstance(a,tuple):return tuple(mix(x,y,t) for x,y in zip(a,b))
    return a+(b-a)*t
def setup(i):
    l=max(k for k in poses if k<=i);r=min(k for k in poses if k>=i)
    t=(i-l)/max(1,r-l); t=t*t*(3-2*t)
    z,pitch,roll,yaw,spine,nod,look,*limbs=mix(poses[l],poses[r],t)
    root.location.z=z
    turn(root,pitch,roll,yaw)
    turn(body,spine)
    turn(head,nod,0,look)
    for j,s in enumerate([-1,1]):
        a,e,w=arms[s];h,k,f=legs[s]
        ap,ab,el,wb=limbs[j]
        turn(a,ap,-ab,-s*6);turn(e,el,0,0);turn(w,0,-wb,0)
        hp,hb,kp,fp=limbs[j+2]
        turn(h,-hp,-hb,s*9);turn(k,-kp);turn(f,-fp,hb)
    bpy.context.view_layer.update()
    from bpy_extras.object_utils import world_to_camera_view
    pts=[world_to_camera_view(scene,cam,node.matrix_world.translation) for node in jets]
    return [[round(v.x,5),round(1-v.y,5)] for v in pts]
for i in map(int,args[3:]):
    pts=setup(i)
    base=os.path.join(out,str(i))
    with open(base+'.json','w') as fp:json.dump(pts,fp)
    scene.render.filepath=base+'.png'
    bpy.ops.render.render(write_still=True)
