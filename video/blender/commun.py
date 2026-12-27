"""Outils communs aux rendus 3D (Blender Cycles, processeur). Installer : uv venv -p 3.11 ; pip install bpy numpy"""
import bpy, math, random
from mathutils import Vector
POLICES = '/root/polices/'

def neuf(w, h, spp=48, expo=0.0, look='AgX - Medium High Contrast'):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene
    s.render.engine = 'CYCLES'; c = s.cycles; c.device = 'CPU'; c.samples = spp; c.use_adaptive_sampling = True; c.adaptive_threshold = 0.03
    c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 10; c.diffuse_bounces = 3; c.glossy_bounces = 5; c.transmission_bounces = 9; c.transparent_max_bounces = 8
    c.caustics_reflective = False; c.caustics_refractive = False; c.sample_clamp_indirect = 6
    s.render.resolution_x, s.render.resolution_y = w, h; s.render.use_persistent_data = True; s.render.image_settings.file_format = 'JPEG'; s.render.image_settings.quality = 96
    s.view_settings.view_transform = 'AgX'; s.view_settings.look = look; s.view_settings.exposure = expo
    s.render.use_motion_blur = False; s.world = bpy.data.worlds.new('monde'); s.world.use_nodes = True; return s
def rgb(h, a=1): h = h.lstrip('#'); return tuple(((int(h[i:i + 2], 16) / 255) ** 2.2) for i in (0, 2, 4)) + (a,)
def monde(c, f): b = bpy.context.scene.world.node_tree.nodes['Background']; b.inputs[0].default_value = rgb(c); b.inputs[1].default_value = f
def mat(nom, c='#ffffff', rug=0.5, metal=0, trans=0, ior=1.45, coat=0, emis=0, sheen=0):
    m = bpy.data.materials.new(nom); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; I = b.inputs
    I['Base Color'].default_value = rgb(c); I['Roughness'].default_value = rug; I['Metallic'].default_value = metal; I['Transmission Weight'].default_value = trans; I['IOR'].default_value = ior; I['Coat Weight'].default_value = coat; I['Coat Roughness'].default_value = 0.04; I['Sheen Weight'].default_value = sheen
    if emis: I['Emission Color'].default_value = rgb(c); I['Emission Strength'].default_value = emis
    return m
def pose(o, m=None, lisse=True):
    if m: o.data.materials.clear(); o.data.materials.append(m)
    if lisse and o.type == 'MESH':
        for p in o.data.polygons: p.use_smooth = True
    return o
def boite(p, s, m, r=0.03, seg=4, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=p, rotation=rot); o = bpy.context.object; o.scale = s; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if r:
        b = o.modifiers.new('b', 'BEVEL'); b.width = min(r, min(s) * 0.49); b.segments = seg; b.limit_method = 'NONE'; n = o.modifiers.new('n', 'WEIGHTED_NORMAL'); n.keep_sharp = False
    return pose(o, m, bool(r))
def cyl(p, r, h, m, r2=None, v=96, b=0.0, rot=(0, 0, 0)):
    if r2 is None: bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, vertices=v, location=p, rotation=rot)
    else: bpy.ops.mesh.primitive_cone_add(radius1=r, radius2=r2, depth=h, vertices=v, location=p, rotation=rot)
    o = bpy.context.object
    if b: x = o.modifiers.new('b', 'BEVEL'); x.width = b; x.segments = 4; x.angle_limit = 0.6
    pose(o, m); 
    for q in o.data.polygons: q.use_smooth = len(q.vertices) == 4
    return o
def boule(p, r, m, s=(1, 1, 1), seg=48):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=p, segments=seg, ring_count=seg // 2); o = bpy.context.object; o.scale = s; return pose(o, m)
def tour(profil, m, v=160, uv=False):
    """révolution d'un profil [(r, z), ...] autour de l'axe z"""
    vs, fs = [], []; n = len(profil)
    for i in range(v + 1):
        a = 2 * math.pi * i / v
        for r, z in profil: vs.append((r * math.cos(a), r * math.sin(a), z))
    for i in range(v):
        for j in range(n - 1): fs.append((i * n + j, (i + 1) * n + j, (i + 1) * n + j + 1, i * n + j + 1))
    me = bpy.data.meshes.new('tour'); me.from_pydata(vs, [], fs); u = me.uv_layers.new(); z0, z1 = profil[0][1], profil[-1][1]
    for l in me.loops: i, j = divmod(l.vertex_index, n); u.data[l.index].uv = (i / v, (profil[j][1] - z0) / (z1 - z0))
    o = bpy.data.objects.new('tour', me); bpy.context.collection.objects.link(o); return pose(o, m)
def lampe(p, vers, t, w, c='#ffffff', ty=None, cam=False):
    d = bpy.data.lights.new('l', 'AREA'); d.energy = w; d.color = rgb(c)[:3]; d.size = t
    if ty: d.shape = 'RECTANGLE'; d.size_y = ty
    o = bpy.data.objects.new('l', d); bpy.context.collection.objects.link(o); o.location = p; o.rotation_euler = (Vector(vers) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = cam; return o
def texte(t, p, taille, m, prof=0.01, police='titre', rot=(math.pi / 2, 0, 0), esp=1.0):
    d = bpy.data.curves.new('t', 'FONT'); d.body = t; d.font = bpy.data.fonts.load(POLICES + police + '.ttf', check_existing=True); d.size = taille; d.extrude = prof; d.bevel_depth = prof * 0.25; d.align_x = 'CENTER'; d.align_y = 'CENTER'; d.space_character = esp
    o = bpy.data.objects.new('t', d); bpy.context.collection.objects.link(o); o.location = p; o.rotation_euler = rot; d.materials.append(m); return o
def camera(focale=70, f=2.8):
    d = bpy.data.cameras.new('c'); d.lens = focale; d.dof.use_dof = bool(f); d.dof.aperture_fstop = f or 8; o = bpy.data.objects.new('c', d); bpy.context.collection.objects.link(o); bpy.context.scene.camera = o; return o
def viser(c, p, vers, net=None):
    c.location = p; c.rotation_euler = (Vector(vers) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); c.data.dof.focus_distance = (Vector(net or vers) - Vector(p)).length
def ease(x): x = max(0, min(1, x)); return x * x * (3 - 2 * x)
def sortie(x): x = max(0, min(1, x)); return 1 - (1 - x) ** 4
