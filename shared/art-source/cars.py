import bpy, math, sys
from mathutils import Vector
OUT=sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
sc.render.engine="CYCLES"; sc.cycles.samples=40; sc.cycles.use_denoising=True; sc.render.film_transparent=True
sc.render.image_settings.color_mode="RGBA"; sc.view_settings.view_transform="Standard"
w=bpy.data.worlds.new("w"); sc.world=w; w.use_nodes=True; w.node_tree.nodes["Background"].inputs[0].default_value=(.95,.97,1,1); w.node_tree.nodes["Background"].inputs[1].default_value=.75
def srgb(h):
    c=[int(h[i:i+2],16)/255 for i in (1,3,5)]; return [x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c]+[1]
M={}
def mat(col,rough=.35,metal=0,coat=.4):
    k=(col,rough,metal)
    if k not in M:
        m=bpy.data.materials.new(col); m.use_nodes=True; b=m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value=srgb(col); b.inputs["Roughness"].default_value=rough; b.inputs["Metallic"].default_value=metal; b.inputs["Coat Weight"].default_value=coat; M[k]=m
    return M[k]
def light(loc,size,p):
    d=bpy.data.lights.new("l","AREA"); d.size=size; d.energy=p; o=bpy.data.objects.new("l",d); sc.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector((0,0,.5))-Vector(loc)).to_track_quat("-Z","Y").to_euler()
light((-5,-8,8),5,900); light((6,-7,3),6,250)
cam=bpy.data.cameras.new("c"); cam.type="ORTHO"; co=bpy.data.objects.new("c",cam); sc.collection.objects.link(co); co.rotation_euler=(math.radians(88),0,0); sc.camera=co
cur=[]
def keep(o,m,bev=0,seg=4):
    o.data.materials.append(m); cur.append(o)
    if o.type=="MESH":
        for p in o.data.polygons: p.use_smooth=True
        if bev: e=o.modifiers.new("b","BEVEL"); e.width=bev; e.segments=seg; e.limit_method="ANGLE"
        try: o.modifiers.new("n","WEIGHTED_NORMAL")
        except Exception: pass
    return o
def box(x,z,sx,sz,m,y=0,sy=1.4,bev=.05):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z)); o=bpy.context.object; o.scale=(sx,sy,sz); bpy.ops.object.transform_apply(location=False,rotation=False,scale=True); return keep(o,m,min(bev,sx/2.1,sz/2.1,sy/2.1))
def prof(pts,m,sy=1.4,y=0,bev=.05):
    me=bpy.data.meshes.new("p"); n=len(pts); v=[(x,y-sy/2,z) for x,z in pts]+[(x,y+sy/2,z) for x,z in pts]
    me.from_pydata(v,[],[list(range(n)),list(range(2*n-1,n-1,-1))]+[[i,i+n,(i+1)%n+n,(i+1)%n][::-1] for i in range(n)]); me.update()
    o=bpy.data.objects.new("p",me); sc.collection.objects.link(o); 
    import bmesh; b=bmesh.new(); b.from_mesh(me); bmesh.ops.recalc_face_normals(b,faces=b.faces); b.to_mesh(me); b.free()
    return keep(o,m,bev)
def cyl(x,z,r,m,y=-.62,d=.22,ax="y",bev=.02):
    bpy.ops.mesh.primitive_cylinder_add(vertices=48,radius=r,depth=d,location=(x,y,z),rotation=(math.pi/2,0,0) if ax=="y" else (0,0,0)); return keep(bpy.context.object,m,bev)
def wheel(x,r=.24,z=None):
    z=r if z is None else z; cyl(x,z,r,mat("#1a1a1c",.8,0,0),d=.24,bev=.05); cyl(x,z,r*.58,mat("#c9ccd1",.25,.9),y=-.75,d=.06); cyl(x,z,r*.2,mat("#55585e",.4,.8),y=-.8,d=.05)
glass=mat("#26343f",.08); black=mat("#1b1b1e",.6); chrome=mat("#d5d8dc",.2,.9); lamp=mat("#fff3c4",.2); red=mat("#c9252b")
def win(x,z,sx,sz,y=-.705,m=glass): return box(x,z,sx,sz,m,y=y,sy=.03,bev=.03)
def done(name,l,h,px=1100):
    for o in sc.objects:
        if o.type in("MESH","CURVE"): o.hide_render=o not in cur
    L=l+.12; H=h+.1; cam.ortho_scale=max(L,H); co.location=((-.2 if name=="fuji" else 0),-20,H/2-.04+20*math.sin(math.radians(2)))
    sc.render.resolution_x=px; sc.render.resolution_y=round(px*H/L); sc.render.filepath=f"{OUT}/{name}.png"; bpy.ops.render.render(write_still=True); cur.clear()
# taxi, facing right
y=mat("#f7b500",.25,0,.8)
prof([(-2.1,.3),(-2.12,.72),(-1.95,.95),(-1.2,1.0),(-.75,1.43),(.45,1.45),(.98,1.02),(1.85,.9),(2.1,.7),(2.1,.3)],y,bev=.09)
prof([(-1.02,1.02),(-.7,1.35),(-.2,1.36),(-.2,1.02)],glass,.03,-.705,.02); prof([(-.12,1.02),(-.12,1.36),(.4,1.36),(.78,1.02)],glass,.03,-.705,.02)
box(0,.34,4.0,.09,black,sy=1.42); 
for i in range(14): box(-1.1+i*.16,.77,.08,.08,black,y=-.7,sy=.03,bev=.005)
for i in range(14): box(-1.02+i*.16,.69,.08,.08,black,y=-.7,sy=.03,bev=.005)
box(-.16,.68,.015,.62,mat("#b98500"),y=-.7,sy=.012,bev=.002); box(.02,.92,.16,.03,chrome,y=-.72,sy=.04); box(-.85,.92,.16,.03,chrome,y=-.72,sy=.04)
box(-.1,1.56,.5,.17,mat("#fff7dc",.3)); box(-.1,1.47,.6,.04,black,sy=.5)
box(2.06,.72,.1,.14,lamp,y=-.5,sy=.4); box(-2.08,.76,.08,.16,red,y=-.5,sy=.4); box(0,.42,4.3,.1,chrome,y=0,sy=1.3)
wheel(-1.35,.33); wheel(1.3,.33); done("newyork",4.4,1.7)
# bullet train, nose to the right
wh=mat("#f5f6f8",.2,0,.8); bl=mat("#1f55b5",.25)
def nose(x0): return [(x0,.22),(x0,1.5),(x0+.1,1.58),(x0+3.2,1.58),(x0+3.9,1.45),(x0+4.8,.98),(x0+5.5,.62),(x0+5.75,.42),(x0+5.7,.24)]
prof(nose(-.9),wh,bev=.1); box(-3.15,.9,4.3,1.36,wh,bev=.09); box(-.95,.9,.14,1.2,black,sy=1.2)
box(-3.15,.63,4.3,.09,bl,y=-.7,sy=.03,bev=.005); prof([(-.85,.585),(-.85,.675),(4.0,.675),(4.35,.63),(4.0,.585)],bl,.03,-.7,.004); box(-3.15,.48,4.3,.035,bl,y=-.7,sy=.03,bev=.005); box(1.2,.48,4.1,.035,bl,y=-.7,sy=.03,bev=.005)
for i in range(9): win(-4.95+i*.42,1.1,.24,.26)
for i in range(7): win(-.45+i*.42,1.1,.24,.26)
prof([(3.0,1.32),(3.35,1.32),(3.85,1.05),(3.05,1.05)],glass,.03,-.705,.02)
for x in(-5.0,-1.2,2.75): box(x,.92,.3,.98,mat("#e4e7ec"),y=-.7,sy=.02,bev=.01)
box(-.2,.14,10,.2,mat("#4a4e55",.6),sy=1.1); 
for x in(-4.6,-4,-1.9,-1.3,.2,.8,3,3.6): cyl(x,.14,.14,mat("#2a2c30",.5),y=-.55,d=.1)
done("fuji",10.4,1.65,1400)
# ferry
hull=mat("#f4f3ef",.35); dk=mat("#1d2e44",.5); yl=mat("#f2b51d"); wood=mat("#a8713e",.6)
prof([(-3.6,.05),(-3.75,.75),(3.5,.75),(4.15,1.0),(3.55,.05)],hull,bev=.05); prof([(-3.62,0),(-3.68,.28),(3.68,.28),(3.5,0)],dk,1.43,0,.02); box(-.1,.8,7.4,.07,wood,sy=1.42)
box(-.25,1.13,6.2,.6,hull); box(-.25,1.46,6.5,.06,mat("#dedbd2"),sy=1.6); box(-.4,1.74,4.6,.5,hull,sy=1.2); box(-.4,2.02,4.9,.06,mat("#dedbd2"),sy=1.5); box(1.5,2.3,.9,.5,hull,sy=1); box(1.5,2.58,1.05,.05,mat("#dedbd2"),sy=1.2); win(1.55,2.34,.72,.22,-.51)
for i in range(13): win(-3.05+i*.47,1.16,.3,.26)
for i in range(9): win(-2.4+i*.5,1.77,.32,.22,-.61)
prof([(-1.1,2.05),(-1.2,2.95),(-.55,2.95),(-.45,2.05)],yl,.55); prof([(-1.19,2.8),(-1.2,3.0),(-.55,3.0),(-.54,2.8)],black,.57); 
for i in range(20): box(-2.75+i*.24,2.13,.015,.17,chrome,y=-.72,sy=.015,bev=.002)
box(-.45,2.22,4.65,.02,chrome,y=-.72,sy=.02,bev=.004); box(2.6,2.4,.03,1.5,wood,sy=.03,bev=.005)
for x in(-2.4,-1.2,0,1.2,2.4): 
    bpy.ops.mesh.primitive_torus_add(major_radius=.1,minor_radius=.035,location=(x,-.74,.56),rotation=(math.pi/2,0,0)); keep(bpy.context.object,mat("#e4572e"))
done("istanbul",8.1,3.2)
# lisbon tram
ty=mat("#f5b81c",.3); cr=mat("#f7f0dc",.4)
box(0,.75,3.0,.7,ty,bev=.12); box(0,1.35,2.95,.62,cr,bev=.08); prof([(-1.6,1.66),(-1.45,1.86),(1.45,1.86),(1.6,1.66)],cr,1.45,0,.06); box(0,1.93,1.7,.12,mat("#d9d2bd"),sy=.8); box(0,1.02,3.03,.05,mat("#8f1d1d"),sy=1.42,bev=.01)
for i in range(5): win(-.98+i*.49,1.36,.38,.42)
for x in(-1.36,1.36): win(x,1.36,.17,.42); box(x,.85,.2,.62,mat("#e2a50f"),y=-.7,sy=.03,bev=.01)
box(0,.33,2.5,.16,black,sy=1.2); box(0,.74,.8,.24,cr,y=-.7,sy=.02,bev=.02)
wheel(-.6,.22); wheel(.6,.22); cyl(1.52,.72,.09,lamp,y=-.2,d=.3); box(-.2,2.28,.03,.7,black,sy=.03,bev=.004); box(-.2,2.62,.7,.03,black,sy=.05,bev=.004)
done("lisbon",3.3,2.7,700)
# shanghai river boat
rd=mat("#a5281f",.45); tile=mat("#34383c",.6); 
prof([(-3.0,.05),(-3.9,.85),(-3.2,.62),(3.0,.62),(3.9,.95),(3.0,.05)],rd,bev=.04); box(0,.66,6.3,.07,wood,sy=1.45); box(0,1.1,4.4,.8,cr,sy=1.1)
def roof(z,l,h=.34): prof([(-l/2-.3,z+.14),(-l/2+.05,z),(l/2-.05,z),(l/2+.3,z+.14),(l/2-.35,z+h),(-l/2+.35,z+h)],tile,1.5,0,.02)
for i in range(8): box(-2.1+i*.6,1.1,.07,.82,rd,y=-.57,sy=.07,bev=.01)
for i in range(7): win(-1.8+i*.6,1.12,.4,.46,-.56,mat("#5b2c1c",.4)); box(-1.8+i*.6,1.12,.02,.46,cr,y=-.585,sy=.02,bev=.002); box(-1.8+i*.6,1.12,.4,.02,cr,y=-.585,sy=.02,bev=.002)
roof(1.5,4.8); box(0,2.02,2.4,.42,cr,sy=.9)
for i in range(5): box(-1.1+i*.55,2.02,.06,.44,rd,y=-.46,sy=.06,bev=.01)
roof(2.22,2.7,.36); 
for x in(-2.5,2.5):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=.15,location=(x,-.6,1.28)); keep(bpy.context.object,mat("#e23a2e",.4))
done("shanghai",8,2.75)
# berlin s-bahn
bd=mat("#a3262a",.35); ye=mat("#eeb32b",.3)
prof([(-3.9,.35),(-3.95,1.0),(-3.8,1.62),(3.8,1.62),(3.95,1.0),(3.9,.35)],ye,bev=.08); box(0,.53,7.82,.36,bd,sy=1.42,bev=.03); prof([(-3.75,1.6),(-3.5,1.78),(3.5,1.78),(3.75,1.6)],mat("#b9bcc2",.5),1.3,0,.05)
for x in(-2.7,-.95,.95,2.7):
    box(x,.98,.66,1.1,mat("#d99d1c"),y=-.71,sy=.03,bev=.02); win(x-.16,1.2,.24,.44,-.735); win(x+.16,1.2,.24,.44,-.735)
for x in(-1.83,0,1.83): win(x,1.22,.86,.44)
for x in(-3.45,3.45): win(x,1.22,.5,.44)
box(0,.24,6.8,.2,black,sy=1.1)
for x in(-3,-2.4,2.4,3): cyl(x,.18,.18,mat("#2a2c30",.5),y=-.6,d=.1); cyl(x,.18,.1,mat("#8d9198",.4,.7),y=-.66,d=.05)
done("berlin",8.1,1.85,1200)
