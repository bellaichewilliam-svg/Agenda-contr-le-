"""Trois pubs produit en rendu studio : parfum, canette, bague.
python produits.py parfum|canette|bague dossier n_images [images,a,rendre] [largeur]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from commun import *
import numpy as np
quoi, out, N = sys.argv[1], sys.argv[2], int(sys.argv[3]); os.makedirs(out, exist_ok=True)
fr = [int(x) for x in sys.argv[4].split(',')] if len(sys.argv) > 4 and sys.argv[4] else range(N); L = int(sys.argv[5]) if len(sys.argv) > 5 else 720
random.seed(4); s = neuf(L, L * 16 // 9, int(os.environ.get('SPP', 16))); s.cycles.adaptive_threshold = .06

def fond(c, rug=0.25, z=0):
    # sol et mur d'un seul tenant (cyclo de studio)
    pr = [(-9, z), (2.5, z)] + [(2.5 + 2.5 * math.sin(a * math.pi / 24), z + 2.5 - 2.5 * math.cos(a * math.pi / 24)) for a in range(1, 13)] + [(5, 14)]
    vs = [(x, y, zz) for y, zz in pr for x in (-14, 14)]; me = bpy.data.meshes.new('f'); me.from_pydata(vs, [], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(pr) - 1)])
    o = bpy.data.objects.new('f', me); bpy.context.collection.objects.link(o); return pose(o, mat('fond', c, rug))

if quoi == 'parfum':
    monde('#0a1030', 0.25); fond('#0b1546', 0.16)
    verre = mat('verre', '#ffffff', 0.0, trans=1, ior=1.47); jus = mat('jus', '#f08a1c', 0.0, trans=1, ior=1.34); orr = mat('or', '#f3c77a', 0.16, 1); noir = mat('noir', '#06080f', 0.2, coat=1); ecrit = mat('ecrit', '#fff3dc', 0.45)
    G = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(G)
    cyl((0, 0, 0.12), 1.25, 0.24, noir, b=0.03, v=160); cyl((0, 0, 0.245), 1.02, 0.012, orr, v=160)
    obs = [boite((0, 0, 1.06), (1.3, 0.62, 1.6), verre, 0.13, 10), boite((0, 0, 0.98), (1.08, 0.42, 1.2), jus, 0.09, 8), cyl((0, 0, 1.93), 0.2, 0.16, orr, b=0.02), cyl((0, 0, 2.27), 0.33, 0.56, orr, b=0.05), cyl((0, 0, 2.04), 0.345, 0.04, noir, b=0.01),
           texte('NOVA', (0, -0.325, 1.12), 0.36, ecrit, 0.012, esp=1.18), texte('EAU DE PARFUM', (0, -0.325, 0.82), 0.082, ecrit, 0.004, 'ui', esp=1.35), boite((0, -0.322, 0.93), (0.5, 0.006, 0.008), ecrit, 0)]
    for o in obs: o.parent = G
    G.location.z = 0
    perles = [(boule((0, 0, 0), random.uniform(0.025, 0.1), orr), random.uniform(0, 6.28), random.uniform(1.2, 2.3), random.uniform(0.6, 3.4), random.uniform(0.5, 1.2)) for _ in range(26)]
    lampe((-3.2, -1.0, 2.2), (0, 0, 1.2), 0.7, 260, '#cfdcff', 4.2); lampe((3.2, 0.4, 2.2), (0, 0, 1.2), 0.6, 300, '#ffd9a0', 4.2); lar = lampe((0, 2.6, 1.0), (0, 0, 1.1), 1.6, 70, '#ff8a2a', 1.8); lar.visible_transmission = False; lar.visible_glossy = False
    hm = mat('halo', '#ff9430', 1); nt = hm.node_tree; k = nt.links; tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1.45, 1, 1.05); mp.inputs['Location'].default_value = (0, 0, .12); gr = nt.nodes.new('ShaderNodeTexGradient'); gr.gradient_type = 'SPHERICAL'; cr = nt.nodes.new('ShaderNodeValToRGB'); e = cr.color_ramp.elements; e[0].color = rgb('#3a0c02'); e[1].color = rgb('#ffc25a'); e[1].position = .85; m2 = e.new(.4); m2.color = rgb('#e0660c')
    k.new(tc.outputs['Object'], mp.inputs[0]); k.new(mp.outputs[0], gr.inputs[0]); k.new(gr.outputs[0], cr.inputs[0]); k.new(cr.outputs[0], nt.nodes['Principled BSDF'].inputs['Emission Color']); nt.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 1.5
    ha = boite((0, .36, 1.05), (1.6, .01, 1.8), hm, 0); ha.visible_camera = False; ha.visible_glossy = False; ha.visible_shadow = False; ha.parent = G
    bal = lampe((0, -3.6, 4.2), (0, 0, 1.2), 1.4, 130, '#ffffff', 0.4); lampe((0, 4.4, 5.5), (0, 5, 2.4), 3, 420, '#3d63ff')
    cam = camera(62, 2.2)
    def anime(t):
        G.rotation_euler.z = -0.62 + 0.95 * sortie(t * 0.9); a = -0.25 + 0.3 * t; d = 8.6 - 1.7 * sortie(t)
        for o, p, r, z, v in perles: o.location = (r * math.cos(p + t * v), r * math.sin(p + t * v) * 0.9 + 0.2, z + 0.25 * t)
        bal.location.x = -3 + 6 * t; viser(cam, (math.sin(a) * d, -math.cos(a) * d, 1.75), (0, 0, 1.35), (0, -0.3, 1.2))
elif quoi == 'canette':
    s.view_settings.view_transform = 'Khronos PBR Neutral'; s.view_settings.look = 'None'; s.view_settings.exposure = -.35; monde('#ffe08a', 0.5); fond('#ffab00', 0.4)
    from PIL import Image, ImageDraw, ImageFont
    W, H = 3072, 1536; im = Image.new('RGB', (W, H), '#1a3bea'); d = ImageDraw.Draw(im)
    for k in range(-2, 9): d.polygon([(k * 512, H), (k * 512 + 170, H), (k * 512 + 700, 0), (k * 512 + 530, 0)], fill='#2f55ff')
    F = lambda n, t: ImageFont.truetype(POLICES + n + '.ttf', t)
    for cx in (W // 4, 3 * W // 4):
        d.ellipse([cx - 330, 330, cx + 330, 990], fill='#ffc83d'); d.ellipse([cx - 285, 375, cx + 285, 945], fill='#fff3cc')
        for a in range(10): x = a * math.pi / 5; d.polygon([(cx + 40 * math.cos(x + .31), 660 + 40 * math.sin(x + .31)), (cx + 262 * math.cos(x + .06), 660 + 262 * math.sin(x + .06)), (cx + 262 * math.cos(x + .57), 660 + 262 * math.sin(x + .57))], fill='#ff9f1c')
        d.text((cx, 660), 'ZEST', font=F('titre', 330), fill='#ffffff', anchor='mm', stroke_width=26, stroke_fill='#1a3bea'); d.text((cx, 1130), 'AGRUMES PÉTILLANTS', font=F('ui', 74), fill='#ffffff', anchor='mm')
    im.save('/tmp/etiquette.png'); m = mat('eti', '#ffffff', 0.24, 0.55, coat=0.6); tx = m.node_tree.nodes.new('ShaderNodeTexImage'); tx.image = bpy.data.images.load('/tmp/etiquette.png'); m.node_tree.links.new(tx.outputs[0], m.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    alu = mat('alu', '#dfe3ea', 0.2, 1); eau = mat('eau', '#ffffff', 0, trans=1, ior=1.33); glace = mat('glace', '#eaf6ff', 0.06, trans=1, ior=1.31)
    G = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(G); R = 0.66
    p = [tour([(R - .07, .16), (R - .015, .23), (R, .32), (R, 2.12), (R - .012, 2.2), (R - .05, 2.3), (R - .1, 2.38)], m), tour([(0, .1), (R - .2, .1), (R - .13, .04), (R - .1, .05), (R - .07, .16)], alu), tour([(R - .1, 2.38), (R - .09, 2.43), (R - .115, 2.45), (R - .14, 2.43), (R - .15, 2.37), (0, 2.37)], alu)]
    l = boite((0, -0.14, 2.385), (0.2, 0.36, 0.018), alu, 0.008); p.append(l); p.append(cyl((0, 0, 2.39), 0.045, 0.03, alu, b=.006))
    # condensation : gouttes posées sur la paroi
    vs, fs = [], []; bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8); b = bpy.context.object; bv = np.array([v.co for v in b.data.vertices]); bf = [tuple(q.vertices) for q in b.data.polygons]; bpy.data.objects.remove(b)
    for k in range(1500):
        a, z = random.uniform(0, 6.283), random.uniform(0.3, 2.14); t = 0.006 + 0.026 * random.random() ** 4; e = 1 + 0.5 * random.random() * (t > .015); v = bv * [t * .55, t, t * e]; c, q = math.cos(a), math.sin(a)
        x = v[:, 0] + R + t * .1; n = len(vs) and sum(map(len, vs)); vs.append(np.stack([x * c - v[:, 1] * q, x * q + v[:, 1] * c, v[:, 2] + z], 1)); fs += [tuple(i + n for i in f) for f in bf]
    me = bpy.data.meshes.new('g'); me.from_pydata(np.concatenate(vs).tolist(), [], fs); go = bpy.data.objects.new('gouttes', me); bpy.context.collection.objects.link(go); p.append(pose(go, eau))
    for o in p: o.parent = G
    # agrumes : tranches et glaçons
    def tranche(r):
        im2 = Image.new('RGB', (512, 512), '#ff8a00'); g = ImageDraw.Draw(im2); g.ellipse([22, 22, 490, 490], fill='#fff0cf')
        for a in range(10):
            x = a * math.pi / 5; pts = [(256 + 22 * math.cos(x), 256 + 22 * math.sin(x))] + [(256 + 208 * math.cos(x + u), 256 + 208 * math.sin(x + u)) for u in np.linspace(-.27, .27, 9)]; g.polygon(pts, fill='#ff9d1a')
            for _ in range(26): u, q = random.uniform(-.2, .2), random.uniform(70, 195); g.line([(256 + q * math.cos(x + u * .8), 256 + q * math.sin(x + u * .8)), (256 + (q + 22) * math.cos(x + u), 256 + (q + 22) * math.sin(x + u))], fill='#ffb84d', width=4)
        im2.save('/tmp/tr.png'); mm = mat('tr', '#ffffff', 0.22, coat=.5); mm.node_tree.nodes['Principled BSDF'].inputs['Subsurface Weight'].default_value = .15
        c = mm.node_tree.nodes.new('ShaderNodeTexCoord'); mp = mm.node_tree.nodes.new('ShaderNodeMapping'); q = mm.node_tree.nodes.new('ShaderNodeTexImage'); q.image = bpy.data.images.load('/tmp/tr.png', check_existing=True); mp.inputs['Location'].default_value = (.5, .5, 0); mp.inputs['Scale'].default_value = (.5 / r, .5 / r, 1); k = mm.node_tree.links; k.new(c.outputs['Object'], mp.inputs[0]); k.new(mp.outputs[0], q.inputs[0]); k.new(q.outputs[0], mm.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
        return cyl((0, 0, 0), r, .13, mm, b=.03)
    vol = []
    for (x, y, z, r) in [(-1.12, .5, 2.55, .5), (1.18, .3, 1.75, .44), (-1.05, -.35, .95, .36), (1.0, .9, 3.0, .4)]: vol.append((tranche(r), x, y, z, random.random() * 6))
    for (x, y, z, r) in [(1.02, -.5, .85, .4), (-1.25, .1, 1.72, .34), (.75, -.1, 2.95, .3), (-.55, .6, 3.25, .36), (1.35, .8, 2.45, .3), (-.8, -.9, .3, .3)]:
        o = boite((0, 0, 0), (r, r, r), glace, r * .16, 6); vol.append((o, x, y, z, random.random() * 6))
    lampe((-3.4, -2.2, 3), (0, 0, 1.3), 1.0, 330, '#ffffff', 4); lampe((3.6, -1, 2.6), (0, 0, 1.3), .8, 300, '#ffffff', 4); lampe((0, -1.5, 6), (0, 0, 1), 3, 420, '#fff6e0'); lampe((0, 3, 3), (0, 6, 3), 4, 380, '#ffe08a')
    cam = camera(60, 3.2)
    def anime(t):
        e = sortie(t * 1.15); G.rotation_euler = (0.10 * math.sin(t * 3), -0.14 + .1 * t, math.pi - math.pi * 2 * (1 - e) + .1 * t); G.location.z = .35 + .5 * (1 - e) + .05 * math.sin(t * 5)
        for o, x, y, z, f in vol: k = .35 + .65 * e; o.location = (x * k, y, 1.3 + (z - 1.3) * k + .06 * math.sin(f + t * 5)); o.rotation_euler = (1.2 + f + t * 1.1, f * .7 + t * .7, f * 2 + t)
        viser(cam, (.5 - 1.0 * t, -8.7 + .9 * t, 1.5), (0, 0, 1.66), (0, -.66, 1.6))
else:
    monde('#1a2036', 0.5); fond('#02061a', 0.8, -1.23).data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = .08
    orr = mat('or', '#f6cd8b', 0.09, 1); dia = mat('dia', '#ffffff', 0, trans=1, ior=2.3); s.cycles.transmission_bounces = 12; s.cycles.max_bounces = 14; s.cycles.sample_clamp_indirect = 12
    def diamant(r):
        n = 8; V, Fc = [], []; ring = lambda k, rr, z, dec: [V.append((rr * math.cos(2 * math.pi * (i + dec) / k), rr * math.sin(2 * math.pi * (i + dec) / k), z)) or len(V) - 1 for i in range(k)]
        T = ring(8, .56 * r, .32 * r, 0); M = ring(8, .82 * r, .17 * r, .5); G1 = ring(16, r, .02 * r, 0); G2 = ring(16, r, -.03 * r, 0); P = ring(8, .55 * r, -.42 * r, .5); B = len(V); V.append((0, 0, -.86 * r)); Fc.append(T)
        for i in range(8):
            j = (i + 1) % 8; a = 2 * i; Fc += [(T[i], M[i], T[j]), (T[i], M[i - 1], G1[a], M[i]), (M[i], G1[a], G1[a + 1]), (M[i], G1[a + 1], G1[(a + 2) % 16]), (G2[a], P[i], G2[a + 1]), (G2[a + 1], P[i], G2[(a + 2) % 16]), (P[i - 1], P[i], G2[a]), (P[i - 1], B, P[i])]
        for i in range(16): Fc.append((G1[i], G2[i], G2[(i + 1) % 16], G1[(i + 1) % 16]))
        me = bpy.data.meshes.new('d'); me.from_pydata(V, [], Fc); o = bpy.data.objects.new('d', me); bpy.context.collection.objects.link(o); pose(o, dia, False); bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(); bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(False); return o
    G = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(G)
    bpy.ops.mesh.primitive_torus_add(major_radius=1.1, minor_radius=.1, major_segments=200, minor_segments=40, rotation=(math.pi / 2, 0, 0)); t = pose(bpy.context.object, orr); t.scale = (1, 1, 1.25); p = [t]
    D = diamant(.5); D.location = (0, 0, 1.62); p.append(D)
    for i in range(6):
        a = i * math.pi / 3 + .26; bas, haut = Vector((.1 * math.cos(a), .1 * math.sin(a), 1.13)), Vector((.475 * math.cos(a), .475 * math.sin(a), 1.68)); o = cyl((bas + haut) / 2, .03, (haut - bas).length, orr, v=24); o.rotation_euler = (haut - bas).to_track_quat('Z', 'Y').to_euler(); p += [o, boule(haut, .045, orr)]
    for sg in (-1, 1):
        for i in range(9): a = math.pi / 2 + sg * (.29 + i * .125); o = diamant(.066); r = 1.225; o.location = (r * math.cos(a), 0, r * math.sin(a)); o.rotation_euler = (0, math.pi / 2 - a, 0); p.append(o)
    for o in p: o.parent = G
    for i in range(22): # points de lumière : ils font scintiller la pierre
        a = i * 2.4; h = .6 + (i % 6) * 1.0; x = lampe((5 * math.cos(a), 5 * math.sin(a), h + .5), (0, 0, 1.3), .55, 75, ['#ffffff', '#cfe0ff', '#ffe2b8'][i % 3])
    lampe((-3, -2, 1.6), (0, 0, .4), .5, 150, '#ffffff', 4); lampe((3.2, -1, 2), (0, 0, .5), .4, 170, '#ffdca8', 4); bl = lampe((0, 1.5, 6), (0, 6, 1.5), 3, 700, '#2f55ff'); bl.visible_glossy = False; bl.visible_transmission = False; lampe((-2.2, -3.4, 5.2), (0, 0, 1.6), 2.6, 330, '#ffffff'); lampe((2.6, 1.0, 5.4), (0, 0, 1.6), 1.6, 260, '#ffffff')
    cam = camera(85, .8)
    def anime(t):
        G.rotation_euler = (0, 0, -.75 + 1.25 * ease(t * .8 + .1)); d = 11.4 - 3.4 * ease(t); viser(cam, (1.1 - 1.2 * t, -d, 3.3 + .6 * ease(t)), (0, 0, .72 + .35 * ease(t)), (0, -.35, 1.6))

import time
for i in fr:
    t0 = time.time()
    anime(i / max(1, N - 1)); s.render.filepath = f'{out}/{i:04d}.jpg'; bpy.ops.render.render(write_still=True); print(quoi, i, round(time.time() - t0, 1), 's', flush=True)
