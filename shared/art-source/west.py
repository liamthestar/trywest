# West's parts, rendered one by one so the app can move them: petals, ball, and each outfit.
import bpy, math, sys
from mathutils import Vector
OUT=sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine="CYCLES"; sc.cycles.samples=48; sc.cycles.use_denoising=True; sc.cycles.device="CPU"
sc.render.film_transparent=True; sc.render.resolution_x=sc.render.resolution_y=640
sc.render.image_settings.file_format="PNG"; sc.render.image_settings.color_mode="RGBA"
sc.view_settings.view_transform="Standard"
w=bpy.data.worlds.new("w"); sc.world=w; w.use_nodes=True
bg=w.node_tree.nodes["Background"]; bg.inputs[0].default_value=(1,.97,.93,1); bg.inputs[1].default_value=.55
def srgb(h): 
    c=[int(h[i:i+2],16)/255 for i in (1,3,5)]
    return [x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c]+[1]
def mat(name,col,rough=.42,coat=.25,sss=.12,metal=0):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value=srgb(col); b.inputs["Roughness"].default_value=rough
    b.inputs["Coat Weight"].default_value=coat; b.inputs["Coat Roughness"].default_value=.25
    b.inputs["Subsurface Weight"].default_value=sss; b.inputs["Subsurface Radius"].default_value=(.3,.15,.06)
    b.inputs["Metallic"].default_value=metal
    return m
def light(loc,size,power,col=(1,1,1)):
    d=bpy.data.lights.new("l","AREA"); d.size=size; d.energy=power; d.color=col
    o=bpy.data.objects.new("l",d); sc.collection.objects.link(o); o.location=loc
    o.rotation_euler=(Vector((0,0,0))-Vector(loc)).to_track_quat("-Z","Y").to_euler()
light((-3.2,-4.5,4.2),3,260,(1,.98,.94)); light((3.5,-4,-2.5),4,150,(1,.86,.68)); light((-2.5,-4,-3.5),4,70,(1,.8,.6)); light((0,3,3.5),2.5,120,(1,.95,.85))
cam=bpy.data.cameras.new("c"); cam.type="ORTHO"; cam.ortho_scale=2.9
co=bpy.data.objects.new("c",cam); sc.collection.objects.link(co); co.location=(0,-8,0); co.rotation_euler=(math.pi/2,0,0); sc.camera=co
def smooth(o,lv=0):
    for p in o.data.polygons: p.use_smooth=True
    if lv: s=o.modifiers.new("s","SUBSURF"); s.levels=s.render_levels=lv
    return o
groups={}
def add(g,o,m): o.data.materials.append(m); groups.setdefault(g,[]).append(o); return o
gold=mat("gold","#ffc21a"); flame=mat("flame","#ff8a1f"); 
# ball
bpy.ops.mesh.primitive_uv_sphere_add(segments=96,ring_count=48,radius=.8); b=add("ball",smooth(bpy.context.object),gold); b.scale=(1,.86,.97)
# petals: plump leaf from a scaled, tapered sphere
for i in range(9):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=32,radius=1); o=bpy.context.object
    for v in o.data.vertices:
        t=(v.co.z+1)/2
        r=math.sqrt(max(0,1-v.co.z**2))*(1.08-.42*t)
        ang=math.atan2(v.co.y,v.co.x); q=math.sqrt(max(0,1-v.co.z**2)) or 1
        v.co=Vector((math.cos(ang)*r*.285, math.sin(ang)*r*.2, t*.66+.58))
        v.co.x+=.13*t*t
    add("petals",smooth(o),flame); o.rotation_euler=(0,i*2*math.pi/9,0); o.location.y=.22
# blush lives on the ball as two soft discs
blush=mat("blush","#ff7d62",.6,0,.2)
bm=blush.node_tree; pb=bm.nodes["Principled BSDF"]
grad=bm.nodes.new("ShaderNodeTexGradient"); grad.gradient_type="SPHERICAL"; tc=bm.nodes.new("ShaderNodeTexCoord"); ramp=bm.nodes.new("ShaderNodeValToRGB")
bm.links.new(tc.outputs["Object"],grad.inputs[0]); bm.links.new(grad.outputs[0],ramp.inputs[0]); ramp.color_ramp.elements[1].color=(.62,.62,.62,1); ramp.color_ramp.elements[1].position=.75
bm.links.new(ramp.outputs[0],pb.inputs["Alpha"])
for s in ():
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=16,radius=1); o=add("ball",smooth(bpy.context.object),blush); o.scale=(.15,.02,.11); o.location=(s*.5,-.58,-.19); o.rotation_euler=(0,0,s*.68)
def tube(g,pts,r,m,cyc=False):
    c=bpy.data.curves.new("t","CURVE"); c.dimensions="3D"; c.bevel_depth=r; c.bevel_resolution=8; c.resolution_u=24
    s=c.splines.new("BEZIER"); s.bezier_points.add(len(pts)-1); s.use_cyclic_u=cyc
    for p,q in zip(s.bezier_points,pts): p.co=q; p.handle_left_type=p.handle_right_type="AUTO"
    c.use_fill_caps=True
    o=bpy.data.objects.new("t",c); sc.collection.objects.link(o); o.data.materials.append(m); groups.setdefault(g,[]).append(o); return o
def box(g,loc,size,m,rot=(0,0,0),bev=.05):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc,rotation=rot); o=bpy.context.object; o.scale=size; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    e=o.modifiers.new("b","BEVEL"); e.width=bev; e.segments=8
    return add(g,smooth(o),m)
# headphones
white=mat("white","#f4f1ec",.35); red=mat("red","#ef4a4a",.45); dark=mat("dark","#1b1b1f",.18,.8,0)
tube("headphones",[(.93*math.cos(a),-.02,.93*math.sin(a)) for a in [math.radians(d) for d in range(4,177,17)]],.075,white)
for s in (-1,1):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=24,radius=1,location=(s*.86,-.06,-.02)); o=add("headphones",smooth(bpy.context.object),red); o.scale=(.17,.27,.3)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=24,radius=1,location=(s*.98,-.06,-.02)); o=add("headphones",smooth(bpy.context.object),white); o.scale=(.12,.2,.22)
# scarf: thick knitted loop around the lower ball, one end hanging
teal=mat("teal","#13968f",.85,0,.1)
nt=teal.node_tree; wv=nt.nodes.new("ShaderNodeTexWave"); wv.inputs["Scale"].default_value=9; wv.inputs["Distortion"].default_value=1.2; bp=nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value=.5; bp.inputs["Distance"].default_value=.03
nt.links.new(wv.outputs[1],bp.inputs["Height"]); nt.links.new(bp.outputs[0],nt.nodes["Principled BSDF"].inputs["Normal"])
tube("scarf",[(.75*math.cos(a),-.66*math.sin(a)-.06,-.52-.14*math.sin(a)) for a in [math.radians(d) for d in range(-8,190,22)]],.135,teal)
tube("scarf",[(.38,-.76,-.62),(.47,-.84,-.8),(.5,-.82,-1.03)],.125,teal)
# shades and glasses: lens discs with rims
for g,rim,lens,rr in (("shades",dark,dark,.035),("glasses",mat("rim","#2a2a2f",.3,.5,0),None,.03)):
    for s in (-1,1):
        c=(s*.29,-.86,.09)
        pts=[(c[0]+(.215 if g=="shades" else .2)*math.cos(a),c[1]+.12*abs(math.cos(a)*(1 if s*math.cos(a)>0 else 0)),c[2]+(.165 if g=="shades" else .2)*math.sin(a)) for a in [math.radians(d) for d in range(0,360,30)]]
        tube(g,pts,rr,rim,True)
        if lens:
            bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=24,radius=1,location=(c[0]+s*.02,c[1]+.05,c[2])); o=add(g,smooth(bpy.context.object),lens); o.scale=(.215,.07,.165); o.rotation_euler=(0,0,s*.25)
    tube(g,[(-.09,-.87,.13),(0,-.89,.155),(.09,-.87,.13)],rr,rim)
    for s in (-1,1): tube(g,[(s*.49,-.75,.12),(s*.66,-.5,.15),(s*.78,-.15,.16)],rr*.8,rim)
# sailor cap
navy=mat("navy","#23407f",.6)
bpy.ops.mesh.primitive_uv_sphere_add(segments=64,ring_count=32,radius=1,location=(0,-.1,.86)); o=add("sailor",smooth(bpy.context.object),white); o.scale=(.58,.5,.2)
bpy.ops.mesh.primitive_torus_add(major_radius=.46,minor_radius=.085,major_segments=96,minor_segments=24,location=(0,-.1,.72)); o=add("sailor",smooth(bpy.context.object),navy); o.scale=(1,.9,1.1)
tube("sailor",[(.44,-.1,.72),(.6,-.2,.66),(.7,-.2,.5)],.035,navy)
ball=groups["ball"]
allo=[o for g in groups.values() for o in g]
def shot(name,show,hold=()):
    for o in allo: o.hide_render=not(o in show or o in hold); o.is_holdout=o in hold
    sc.render.filepath=f"{OUT}/{name}.png"; bpy.ops.render.render(write_still=True)
for name in ("petals","ball","headphones","scarf","shades","glasses","sailor"):
    shot("west-"+name,groups[name],() if name in("ball","petals") else ball)
