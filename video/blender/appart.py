"""L'appartement : plan -> murs qui montent -> meubles -> visite. python appart.py dossier n_images image_visite [images] [largeur]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from commun import *
import time
out, N, V0 = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); os.makedirs(out, exist_ok=True)
fr = [int(x) for x in sys.argv[4].split(',')] if len(sys.argv) > 4 and sys.argv[4] else range(N); L = int(sys.argv[5]) if len(sys.argv) > 5 else 720
SPP = int(os.environ.get('SPP', 16)); random.seed(3); s = neuf(L, L * 8 // 9, SPP, -.08, 'None'); s.view_settings.view_transform = 'Khronos PBR Neutral'; s.cycles.adaptive_threshold = .06; s.cycles.max_bounces = 6; s.cycles.transmission_bounces = 3
monde('#cfe0ff', 1.0); H, EP = 2.6, .16
P = lambda x, y, z: Vector((x, -z, y))   # repère du plan : x à droite, z vers le bas, y en hauteur

def bois(nom, c1, c2, ech=(1, 14, 1), rug=.4, lames=False):
    m = mat(nom, c1, rug, coat=.15); n = m.node_tree; k = n.links; tc = n.nodes.new('ShaderNodeTexCoord'); mp = n.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = ech; nz = n.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 2.2; nz.inputs['Detail'].default_value = 6; nz.inputs['Distortion'].default_value = .6
    cr = n.nodes.new('ShaderNodeValToRGB'); e = cr.color_ramp.elements; e[0].position, e[1].position = .32, .7; e[0].color, e[1].color = rgb(c2), rgb(c1); k.new(tc.outputs['Object'], mp.inputs[0]); k.new(mp.outputs[0], nz.inputs[0]); k.new(nz.outputs[0], cr.inputs[0]); col = cr.outputs[0]; b = n.nodes['Principled BSDF']
    if lames:
        br = n.nodes.new('ShaderNodeTexBrick'); br.inputs['Scale'].default_value = 1; br.inputs['Brick Width'].default_value = 1.5; br.inputs['Row Height'].default_value = .16; br.inputs['Mortar Size'].default_value = .004; br.inputs['Color1'].default_value = (1, 1, 1, 1); br.inputs['Color2'].default_value = (.74, .74, .74, 1); br.inputs['Mortar'].default_value = (.25, .2, .15, 1); br.offset = .37; k.new(tc.outputs['Object'], br.inputs[0])
        mx = n.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; k.new(col, mx.inputs[6]); k.new(br.outputs[0], mx.inputs[7]); col = mx.outputs[2]
    k.new(col, b.inputs['Base Color']); return m
def tissu(nom, c):
    m = mat(nom, c, .9, sheen=.35); n = m.node_tree; nz = n.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 240; bu = n.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = .25; bu.inputs['Distance'].default_value = .01; n.links.new(nz.outputs[0], bu.inputs['Height']); n.links.new(bu.outputs[0], n.nodes['Principled BSDF'].inputs['Normal']); return m
MUR = mat('mur', '#f1ebe0', .8); mi = MUR.node_tree.nodes['Principled BSDF'].inputs
CHENE, NOYER = bois('chene', '#d9b88c', '#b98d5c', (1, 12, 1), .38, True), bois('noyer', '#a8733f', '#6f4522', (2, 9, 9), .35)
BLEU, BLEU2, BLANCT, SOLEIL, TAPIS = tissu('bleu', '#2546d8'), tissu('bleu2', '#1c38b8'), tissu('blanct', '#f4efe4'), tissu('soleil', '#ffbf2b'), tissu('tapis', '#e9dfcb')
NUIT, LAITON, BLANC, INOX, MARBRE, NOIR = mat('nuit', '#1d2844', .3, coat=.3), mat('laiton', '#dcb068', .22, 1), mat('blanc', '#fbfaf6', .3, coat=.3), mat('inox', '#c9ced6', .28, .9), mat('marbre', '#f5f2ec', .12, coat=.5), mat('noir', '#20242e', .4)
VERT, VERT2, TERRE, VITRE, ROUGE, EAU = mat('vert', '#2c7a4b', .45), mat('vert2', '#4a9a5c', .45), mat('terre', '#efe6d6', .6), mat('vitre', '#dff0fa', 0, trans=1, ior=1.05), mat('rouge', '#e2553d', .4), mat('eau', '#a9dcec', .03, trans=.6)
CARREAU = mat('carreau', '#cfdfe2', .16, coat=.4)

groupe = None; anims = []
def ob(o): o.parent = groupe; return o
def B(x, y, z, a, h, p, m, r=.02, ry=0): return ob(boite(P(x, y, z), (a, p, h), m, r, 5, (0, 0, ry)))
def Cy(x, y, z, r, h, m, r2=None, b=0): return ob(cyl(P(x, y, z), r, h, m, r2, 48, b))
def objet(x, z, d): 
    global groupe
    groupe = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(groupe); anims.append((groupe, P(x, 0, z), d))

# sol, terrasse, terrain
boite(P(5, -.12, 3.5), (10.4, 7.4, .2), MUR, .03); 
so = boite(P(5, -.01, 3.5), (10, 7, .03), CHENE, 0); boite(P(8, .0, 1.5), (3.9, 2.9, .03), CARREAU, 0); boite(P(3.2, -.14, 8), (4.2, 1.7, .16), bois('terrasse', '#b98d5c', '#8f673d', (12, 1, 1), .6), .02)
boite(P(5, -.32, 3.5), (120, 120, .2), mat('terrain', '#e6ecfa', .9), 0)
pm = mat('plan', '#f5f8ff', 1); pl = boite(P(5, .02, 3.5), (10.02, 7.02, .012), pm, 0)
# murs
MURS = [((0, 0), (1.4, 0)), ((1.4, 0), (4.2, 0), (1.25, 2.25)), ((4.2, 0), (10, 0)), ((0, 0), (0, 3.2)), ((0, 3.2), (0, 5.8), (.9, 2.2)), ((0, 5.8), (0, 7)), ((10, 0), (10, 1)), ((10, 1), (10, 2), (1.3, 2.2)), ((10, 2), (10, 3.6)), ((10, 3.6), (10, 6.4), (.8, 2.2)), ((10, 6.4), (10, 7)), ((0, 7), (1.6, 7)), ((4.8, 7), (10, 7)), ((6, 0), (6, 1)), ((6, 1.9), (6, 3.8)), ((6, 4.8), (6, 7)), ((6, 3), (10, 3))]
murs = bpy.data.objects.new('murs', None); bpy.context.collection.objects.link(murs); groupe = murs
for w in MURS:
    a, b = w[0], w[1]; hz = a[1] == b[1]; l = math.hypot(b[0] - a[0], b[1] - a[1]) + (EP if len(w) == 2 else -EP); x, z = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    if not hz: l -= .008
    M = lambda y, h, m=MUR, e=EP, r=0, d=0, ll=None: B(x + (d if hz else 0), y, z + (0 if hz else d), (ll or l) if hz else e - .006, h - (0 if hz else .004), e if hz else (ll or l), m, r)
    if len(w) == 2: M(H / 2, H); M(.05, .1, BLANC, EP + .03); continue
    f0, f1 = w[2]; M(f0 / 2, f0); M((f1 + H) / 2, H - f1); M((f0 + f1) / 2, f1 - f0, VITRE, .015)
    for y in (f0 + .025, f1 - .025): M(y, .05, NOIR, .07)
    for d in (-l / 2 + .1, 0, l / 2 - .1): M((f0 + f1) / 2, f1 - f0, NOIR, .07, 0, d, .05)
plafond = boite(P(5, H + .02, 3.5), (10.1, 7.1, .02), mat('plafond', '#fffdf8', .9, emis=.28), 0)
for k in ('diffuse', 'glossy', 'transmission', 'shadow'): setattr(plafond, 'visible_' + k, False)
# séjour
objet(2.4, 4.7, 0); B(0, .015, 0, 2.9, .03, 2.3, TAPIS, .012)
objet(.72, 4.7, 3); B(.05, .27, 0, .98, .26, 2.4, BLEU2, .06); [B(.1, .47, d, .86, .2, 1.0, BLEU, .08) for d in (-.51, .51)]; [B(-.27, .74, d, .26, .5, 1.0, BLEU, .1) for d in (-.51, .51)]; [B(.05, .44, d, .98, .5, .2, BLEU2, .08) for d in (-1.13, 1.13)]; B(-.06, .74, .72, .16, .42, .42, SOLEIL, .075, .25); B(-.06, .74, -.74, .16, .42, .42, BLANCT, .075, -.2); [Cy(a, .07, d, .02, .14, LAITON) for a in (-.3, .4) for d in (-1.05, 1.05)]
objet(2.35, 4.7, 6); Cy(0, .37, .18, .52, .05, NOYER, b=.015); Cy(.05, .27, -.5, .34, .04, MARBRE, b=.012); [Cy(.36 * math.cos(a), .18, .18 + .36 * math.sin(a), .016, .36, NOIR) for a in (0, 2.1, 4.2)]; Cy(.05, .13, -.5, .03, .26, LAITON); Cy(.12, .47, .1, .07, .16, ROUGE, .05, .01); B(-.15, .41, .28, .3, .03, .22, BLEU, .006, .3); B(-.14, .44, .28, .26, .025, .2, BLANCT, .006, .1)
# cuisine
objet(2.8, .42, 9); B(0, .47, 0, 5, .82, .6, NUIT, .008); B(0, .04, .03, 4.9, .08, .5, NOIR, 0); B(0, .91, .01, 5.04, .05, .66, MARBRE, .012); [B(x, .47, .302, .008, .8, .004, NOIR, 0) for x in (-1.5, -.5, .5, 1.5)]; [B(x, .8, .325, .34, .016, .02, LAITON, .006) for x in (-2, -1, 0, 1, 2)]; B(0, 1.09, -.31, 5, .3, .02, MARBRE, 0)
bpy.ops.mesh.primitive_torus_add(major_radius=.12, minor_radius=.014, location=P(.1, 1.18, -.12), rotation=(math.pi / 2, 0, math.pi / 2)); ob(pose(bpy.context.object, LAITON)); Cy(.1, 1.03, -.24, .016, .24, LAITON); Cy(1.4, 1.03, 0, .09, .2, BLANC, .07, .01); Cy(1.62, 1.0, .05, .05, .14, ROUGE, b=.01); B(-1.5, .945, .02, .6, .012, .46, NOIR, .004)
objet(5.5, .45, 11); B(0, 1.05, 0, .75, 2.1, .68, INOX, .02); B(0, .82, .345, .74, .006, .004, NOIR, 0); B(-.3, 1.3, .37, .02, .7, .03, NOIR, .008)
objet(2.8, 2.25, 12); B(0, .46, 0, 2.3, .9, .72, BLANC, .012); [B(-1.05 + i * .105, .46, .365, .05, .86, .02, NOYER, .008) for i in range(21)]; B(0, .94, .06, 2.6, .06, .98, NOYER, .02); Cy(-.55, 1.0, .05, .2, .06, BLANC, .13, .01); [ob(boule(P(-.55 + .09 * math.cos(a), 1.07, .05 + .09 * math.sin(a)), .068, SOLEIL)) for a in (0, 1.6, 3.2, 4.7)]
for x in (-.8, 0, .8): objet(2.8 + x, 3.1, 14); Cy(0, .66, 0, .2, .08, SOLEIL, b=.03); [ob(cyl(P(.15 * math.cos(a), .31, .15 * math.sin(a)), .014, .63, NOIR, rot=(.12 * math.sin(a), .12 * math.cos(a), 0))) for a in (.8, 2.36, 3.93, 5.5)]
AMP = mat('ampoule', '#ffd9a0', .5, emis=9)
for x in (-.75, .75): objet(2.8 + x, 2.3, 16); Cy(0, 1.9, 0, .21, .2, NUIT, .06); ob(boule(P(0, 1.82, 0), .06, AMP)); Cy(0, 2.3, 0, .005, .6, NOIR)
def plante(x, z, d, h=1.0):
    objet(x, z, d); Cy(0, .2, 0, .17, .4, TERRE, .22, .02)
    for i in range(16):
        a, inc = i * 2.4, .25 + .55 * ((i * 7) % 10) / 10; lg = h * (.55 + .3 * ((i * 3) % 7) / 7); n = 9; vs, f = [], []
        for j in range(n):
            t = j / (n - 1); w = .085 * h * math.sin(math.pi * min(1, t * .93 + .06)) ** .8; r = lg * t * math.sin(inc * (.6 + .9 * t)); y = .4 + lg * t * math.cos(inc * (.6 + .9 * t))
            for q in (-1, 0, 1): vs.append((r * math.cos(a) - q * w * math.sin(a), r * math.sin(a) + q * w * math.cos(a), y - (0 if q else .02 * h)))
        for j in range(n - 1): f += [(3 * j, 3 * j + 1, 3 * j + 4, 3 * j + 3), (3 * j + 1, 3 * j + 2, 3 * j + 5, 3 * j + 4)]
        me = bpy.data.meshes.new('f'); me.from_pydata(vs, [], f); o = bpy.data.objects.new('f', me); bpy.context.collection.objects.link(o); ob(pose(o, VERT if i % 3 else VERT2))
plante(5.45, 6.35, 17, 1.25); plante(.55, 6.45, 18, 1.0); plante(9.45, 3.5, 20, 1.1)
# chambre
objet(8.85, 5, 13); B(0, .19, 0, 2.15, .2, 1.85, NOYER, .02); B(0, .4, 0, 2.02, .24, 1.72, BLANC, .07); B(-.38, .49, 0, 1.28, .16, 1.84, BLEU, .07); B(.3, .55, 0, .3, .09, 1.82, BLANCT, .04); B(1.06, .7, 0, .1, 1.1, 2.0, NUIT, .04); [B(.72, .64, d, .4, .17, .7, BLANCT, .08) for d in (-.42, .42)]; B(.5, .67, .1, .16, .3, .46, SOLEIL, .07)
objet(9.62, 6.45, 17); B(0, .25, 0, .46, .5, .42, NOYER, .015); Cy(0, .6, 0, .05, .2, LAITON, b=.01); Cy(0, .8, 0, .17, .24, mat('abat', '#ffe2ae', .8, emis=2.2), .11)
objet(8, 5, 12); B(-.2, .015, 0, 2.6, .025, 2.6, TAPIS, .01)
# salle d'eau
objet(8.9, .75, 10); B(0, .3, 0, 1.85, .58, .82, BLANC, .12); B(0, .585, 0, 1.6, .02, .58, EAU, .008)
objet(6.45, 2.45, 13); B(0, .42, 0, .55, .8, .8, NOYER, .01); B(0, .86, 0, .5, .1, .6, BLANC, .03)
# tableaux
objet(5.9, 5.9, 18); B(0, 1.55, 0, .03, .95, 1.35, NOIR, .005); B(-.018, 1.55, 0, .012, .88, 1.28, BLANCT, 0); B(-.026, 1.45, .15, .008, .5, .6, BLEU2, 0); B(-.03, 1.7, -.2, .008, .36, .4, SOLEIL, 0)
objet(8.6, 3.1, 19); B(0, 1.6, 0, 1.1, .8, .03, NOIR, .005); B(0, 1.6, .02, 1.03, .73, .01, SOLEIL, 0); B(.15, 1.5, .028, .5, .5, .008, ROUGE, 0)

so2 = bpy.data.lights.new('soleil', 'SUN'); so2.energy = 3.5; so2.angle = .03; so2.color = (1, .9, .76); o = bpy.data.objects.new('soleil', so2); bpy.context.collection.objects.link(o); o.rotation_euler = (Vector((4, 3.2, -5.4))).to_track_quat('-Z', 'Y').to_euler()
cam = camera(35, 0); cam.data.sensor_fit = 'VERTICAL'
def spline(pts, t):
    pts = [Vector(p) for p in pts]; n = len(pts) - 1; t = max(0, min(.99999, t)) * n; i = int(t); u = t - i; q = lambda j: pts[max(0, min(n, j))]; a, b, c, d = q(i - 1), q(i), q(i + 1), q(i + 2)
    return .5 * ((2 * b) + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3)
POS = [(3.2, 6.2, 12.6), (3.2, 2.3, 9.6), (3.2, 1.5, 7.2), (3.5, 1.5, 6.1), (4.5, 1.5, 5.0), (5.5, 1.5, 4.35), (6.25, 1.5, 4.2)]; VUE = [(4.8, 0, 3.2), (3.4, .9, 3.4), (2.7, 1.1, 1.2), (2.4, 1.05, 1.4), (3.2, 1.05, 1.6), (8.2, 1.0, 4.5), (9.3, .9, 5.0)]
F = 5  # première image utile
def anime(i):
    h = ease((i - 14) / 32); murs.scale.z = max(.012, h); c = [a + (b - a) * min(1, h * 1.8) for a, b in zip(rgb('#22305c'), rgb('#f1ebe0'))]; mi['Base Color'].default_value = c
    p = ease((i - 10) / 14); pl.hide_render = p >= .999; pl.location.z = .02 - .05 * p; pl.scale = (1 - p, 1, 1); pl.location.x = 5 + 5 * p
    for g, at, d in anims: q = sortie((i - 34 - d * 1.25) / 18); g.location = at + Vector((0, 0, (1 - q) * 1.5)); g.scale = [max(.001, q)] * 3; [setattr(x, 'hide_render', q < .02) for x in g.children]
    q = ease(i / V0); w = ease((i - V0 + 8) / (N - V0 + 14)); ang = .02 + .6 * math.sin(q * math.pi); el = 1.5 - q * .9; d = 15.4 - 1.6 * q; o = Vector((5 + math.sin(ang) * math.cos(el) * d, math.sin(el) * d, 3.5 + math.cos(ang) * math.cos(el) * d)); k = ease(w / .28)
    a = o.lerp(spline(POS, w), k); b = Vector((5, 0, 3.4)).lerp(spline(VUE, w), k); plafond.hide_render = a.y > H; viser(cam, P(*a), P(*b)); fov = math.radians(46 + 20 * k); cam.data.sensor_height = 24; cam.data.lens = 12 / math.tan(fov / 2)
for i in fr:
    t0 = time.time(); anime(i); s.render.filepath = f'{out}/{i:04d}.jpg'; bpy.ops.render.render(write_still=True); print('appart', i, round(time.time() - t0, 1), 's', flush=True)
