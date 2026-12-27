"""Film « la ville » : un seul plan, la caméra vole de métier en métier. python ville.py dossier image1,image2,... [largeur]
Tout est calé sur src/ville/timeline.json. Repère : la caméra avance vers +y, les stations regardent vers -y."""
import sys, os; ICI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, ICI)
from commun import *
import json, time, numpy as np
T00 = time.time()
out = sys.argv[1]; fr = [int(x) for x in sys.argv[2].split(',')]; LG = int(sys.argv[3]) if len(sys.argv) > 3 else 720; SPP = int(os.environ.get('SPP', 12)); os.makedirs(out, exist_ok=True)
HE = os.environ.get('LANGUE') == 'he'; TL = json.load(open(f'{ICI}/../src/ville/timeline{"_he" if HE else ""}.json')); D = {k: v['de'] for k, v in TL['lignes'].items()}; FIN = TL['fin']; FPS = 30
mot = lambda l, m: TL['lignes'][l].get('reperes', {}).get(m) or next(x['t'] for x in TL['lignes'][l]['mots'] if m in x['w'].lower())
s = neuf(LG, LG * 16 // 9, SPP, 0, 'None'); s.view_settings.view_transform = 'Khronos PBR Neutral'; s.cycles.adaptive_threshold = .05; s.cycles.max_bounces = 5; s.cycles.diffuse_bounces = 2; s.cycles.glossy_bounces = 3; s.cycles.transmission_bounces = 3; s.cycles.seed = 1; s.cycles.use_light_tree = False; s.cycles.denoising_quality = 'BALANCED'; s.cycles.denoising_prefilter = 'NONE'
if os.environ.get('FILS'): s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ['FILS'])
rnd = random.Random(7)
ENS = {'Fleurs': 'פרחים', 'ATELIER': 'סדנה', 'Restaurants': 'מסעדות', 'Immobilier': 'נדל״ן', 'Artisans': 'שיפוצים', 'Boutiques': 'חנויות', 'Hôtels': 'מלונות', 'Cabinets': 'משרדים', 'Agences': 'סוכנויות', 'Industrie': 'תעשייה'}
def texte(t, *a, _t=texte, **k): return _t(ENS[t][::-1], *a, police='he', **k) if HE and t in ENS else _t(t, *a, **k)   # l'hébreu s'écrit retourné dans Blender
def lien(o): bpy.context.collection.objects.link(o); return o
def vide(p=(0, 0, 0), parent=None): e = lien(bpy.data.objects.new('g', None)); e.location = p; e.parent = parent; return e
def sous(p, o): o.parent = p; return o
def lerp(a, b, t): return a + (b - a) * t
def cl(x): return max(0., min(1., x))
def rebond(x):  # arrivée souple avec un léger dépassement
    x = cl(x); return 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2
def courbe(cles, t):
    for (a, u), (b, v) in zip(cles, cles[1:]):
        if t <= b: k = ease((t - a) / (b - a)); return u + (v - u) * k if not isinstance(u, tuple) else tuple(lerp(x, y, k) for x, y in zip(u, v))
    return cles[-1][1]

# ---------- matières ----------
NUIT_V = []   # noeuds « valeur » qui suivent la nuit
def facade(nom, base, cw=.62, ch=.86, lx=.62, lz=.6, allum=.42, rug=.55, verre=False):
    m = mat(nom, base, rug, coat=.2 if verre else 0); T = m.node_tree; N, k = T.nodes, T.links; b = N['Principled BSDF']
    def M(op, a, c=None, d=None):
        n = N.new('ShaderNodeMath'); n.operation = op
        for i, v in enumerate((a, c, d)):
            if v is None: continue
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: k.new(v, n.inputs[i])
        return n.outputs[0]
    tc = N.new('ShaderNodeTexCoord'); p = N.new('ShaderNodeSeparateXYZ'); k.new(tc.outputs['Object'], p.inputs[0]); nn = N.new('ShaderNodeSeparateXYZ'); k.new(tc.outputs['Normal'], nn.inputs[0])
    f = M('GREATER_THAN', M('ABSOLUTE', nn.outputs[0]), .5); mur = M('LESS_THAN', M('ABSOLUTE', nn.outputs[2]), .5); u = M('ADD', M('MULTIPLY', p.outputs[1], f), M('MULTIPLY', p.outputs[0], M('SUBTRACT', 1, f)))
    U, Z = M('ADD', M('DIVIDE', u, cw), 100.5), M('DIVIDE', M('SUBTRACT', p.outputs[2], .35), ch); dans = lambda q, l: M('LESS_THAN', M('ABSOLUTE', M('SUBTRACT', M('FRACT', q), .5)), l / 2)
    fen = M('MULTIPLY', M('MULTIPLY', M('MULTIPLY', dans(U, lx), dans(Z, lz)), mur), M('GREATER_THAN', Z, 0))
    oi = N.new('ShaderNodeObjectInfo'); cv = N.new('ShaderNodeCombineXYZ'); k.new(M('FLOOR', U), cv.inputs[0]); k.new(M('FLOOR', Z), cv.inputs[1]); k.new(M('ADD', M('MULTIPLY', oi.outputs['Random'], 91), M('MULTIPLY', f, 17)), cv.inputs[2])
    w = N.new('ShaderNodeTexWhiteNoise'); k.new(cv.outputs[0], w.inputs[0]); val = N.new('ShaderNodeValue'); NUIT_V.append(val); on = M('MULTIPLY', M('LESS_THAN', w.outputs['Value'], allum), fen)
    mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; k.new(fen, mx.inputs[0]); mx.inputs[6].default_value = rgb(base); mx.inputs[7].default_value = rgb('#26355c' if not verre else '#3557a8'); k.new(mx.outputs[2], b.inputs['Base Color']); k.new(M('SUBTRACT', rug, M('MULTIPLY', fen, rug - .08)), b.inputs['Roughness'])
    b.inputs['Emission Color'].default_value = rgb('#ffc777'); k.new(M('MULTIPLY', M('MULTIPLY', on, val.outputs[0]), M('ADD', .8, M('MULTIPLY', w.outputs['Value'], 3))), b.inputs['Emission Strength']); m.cycles.emission_sampling = 'NONE'; return m
def lueur(nom, c, f, ech=False): m = mat(nom, c, .5, emis=f); m.cycles.emission_sampling = 'AUTO' if ech else 'NONE'; return m
IMG = {}
def image(ch, f=1.0, nom=None):
    m = mat(nom or os.path.basename(ch), '#000000', .35); N = m.node_tree.nodes; b = N['Principled BSDF']; t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(ch, check_existing=True); t.extension = 'EXTEND'; uv = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); m.node_tree.links.new(uv.outputs['UV'], mp.inputs[0]); m.node_tree.links.new(mp.outputs[0], t.inputs[0])
    m.node_tree.links.new(t.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = f; b.inputs['Specular IOR Level'].default_value = .1; m.cycles.emission_sampling = 'NONE'; m['f'] = f; IMG[m.name] = (t, mp, b); return m
UI = lambda n, f=1.0: image(f'{ICI}/ville_ui/png{"_he" if HE else ""}/{n}.png', f * 1.12)
def plaque(w, h, e, r, tranche, face=None, parent=None, p=(0, 0, 0)):
    """panneau arrondi debout, face vers -y, origine au centre ; la face porte l'image"""
    pts = []; r = min(r, w / 2 - .001, h / 2 - .001)
    for cx, cz, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(9): a = math.radians(a0 + i * 11.25); pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    n = len(pts); vs = [(x, -e / 2, z) for x, z in pts] + [(x, e / 2, z) for x, z in pts]; fs = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    me = bpy.data.meshes.new('pl'); me.from_pydata(vs, [], fs); uv = me.uv_layers.new()
    for l in me.loops: x, _, z = vs[l.vertex_index]; uv.data[l.index].uv = (x / w + .5, z / h + .5)
    me.materials.append(tranche); me.materials.append(face or tranche); me.polygons[0].material_index = 1; me.update(); o = lien(bpy.data.objects.new('pl', me)); o.location = p; o.parent = parent; return o
def bx(p, sz, m, r=.05, g=None, seg=3): return sous(g, boite(p, sz, m, r, seg))
def cy(p, r, h, m, g=None, r2=None, b=0, v=48): return sous(g, cyl(p, r, h, m, r2, v, b))

CREME, COBALT, SOLEIL, CORAIL, BLANC, ENCRE, SAUGE = [mat(n, c, .5) for n, c in (('creme', '#f0e6d3'), ('cobalt', '#2448f5'), ('soleil', '#ffc83d'), ('corail', '#e2553d'), ('blanc', '#f7f5f0'), ('encre', '#1b2140'), ('sauge', '#5a9a72'))]
OR, METAL, BITUME, TROTT, LIGNE, HERBE = mat('or', '#e0b060', .2, 1), mat('metal', '#c5cad6', .25, 1), mat('bitume', '#2a3050', .38), mat('trott', '#8f97b5', .7), mat('ligne', '#e8ebf6', .6), mat('herbe', '#5c9468', .9)
CHAUD, NEON, NEONS, PHARE, FEU = lueur('chaud', '#ffbf6b', 5, True), lueur('neon', '#3f63ff', 7), lueur('neons', '#ffc83d', 6), lueur('phare', '#fff0cc', 16), lueur('feu', '#ff3b28', 10)
FAC = [facade('f1', '#c9b8a0'), facade('f2', '#7c89b8', cw=.5, ch=.8), facade('f3', '#b5654d', cw=.8, ch=1.0, lx=.5), facade('f4', '#dcd8cf', cw=1.3, ch=.8, lx=.86, lz=.5), facade('f5', '#33447e', cw=.45, ch=.9, lx=.84, lz=.82, rug=.25, verre=True), facade('f6', '#4a5a96', cw=2.2, ch=.7, lx=.95, lz=.6, rug=.3, verre=True)]

def debout(o, h):
    """origine au pied : les étages de la façade se comptent depuis le sol"""
    o.data.transform(__import__('mathutils').Matrix.Translation((0, 0, h / 2))); o.location.z -= h / 2; return o

# ---------- la ville ----------
ESP = 34; Y = {f'a{i:02d}': (i - 1) * ESP for i in range(1, 11)}
bx((0, 170, -.55), (400, 760, 1), BITUME, 0)
LIGNES = []
for x in (-8.6, 8.6):
    LIGNES.append(x)
for i in range(-1, 12): bx((0, i * ESP - ESP / 2 - 1.5, 0), (13.4, ESP - 6.4, .16), TROTT, .06)
protos = []
def proto(f, a, p, h, style):
    """un immeuble prototype = une seule maille à plusieurs matières, puis recopiée"""
    obs = [boite((0, 0, h / 2), (a, p, h), f, .04, 2)]
    if style == 0: obs += [boite((0, 0, h + .12), (a + .16, p + .16, .24), CREME, .04, 2), boite((a * .2, p * .1, h + .55), (a * .3, p * .3, .7), TROTT, .04, 2)]
    if style == 1: obs += [boite((0, 0, h + .8), (a * .72, p * .72, 1.7), f, .04, 2), boite((0, 0, h + 2.2), (a * .4, p * .4, 1.4), f, .04, 2), cyl((0, 0, h + 4.2), .05, 3, METAL, None, 12)]
    if style == 2: obs += [boite((0, 0, h + .1), (a - .1, p - .1, .16), HERBE, .03, 2), boite((-a * .25, 0, h + .5), (.8, .8, .8), BLANC, .04, 2)] + [boule((x, y, h + .45), .38, HERBE, seg=12) for x, y in ((a * .3, p * .3), (a * .3, -p * .25), (0, p * .32))]
    if style == 3: obs += [boite((0, 0, h + .05), (a + .05, p + .05, .1), METAL, .02, 2), boite((0, 0, h * .66), (a + .12, p + .12, .14), NEON, .02, 2)]
    for o in obs:
        bpy.context.view_layer.objects.active = o
        for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); o = obs[0]
    bpy.context.view_layer.update(); o.data.transform(o.matrix_world); o.matrix_world.identity(); me = o.data; bpy.data.objects.remove(o); protos.append((me, max(a, p), h))
for f, a, p, h, st in ((0, 5, 5, 5, 0), (2, 5.6, 5, 6.5, 0), (3, 6, 5, 5.4, 2), (1, 5, 5.4, 9, 0), (0, 5, 5, 11, 2), (4, 5, 5, 16, 1), (5, 5.4, 5, 19, 3), (3, 5, 5, 14, 0), (4, 4.6, 4.6, 24, 3), (1, 5, 5, 18, 1), (5, 5, 5, 28, 1)): proto(FAC[f], a, p, h, st)
# arbres, lampadaires, voitures (mailles recopiées)
def maille(obs):
    for o in obs:
        bpy.context.view_layer.objects.active = o
        for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); o = obs[0]; bpy.context.view_layer.update(); o.data.transform(o.matrix_world); me = o.data; bpy.data.objects.remove(o); return me
def copie(me, p, rz=0, e=1): o = lien(bpy.data.objects.new('c', me)); o.location = p; o.rotation_euler.z = rz; o.scale = (e,) * 3; return o
ARBRE = maille([cyl((0, 0, .4), .07, .8, mat('tronc', '#6b4a36', .8), None, 10), boule((0, 0, 1.25), .62, HERBE, (1, 1, 1.1), 20), boule((.3, .1, .95), .38, HERBE, seg=16), boule((-.28, -.15, 1.05), .4, HERBE, seg=16)])
LAMP = maille([cyl((0, 0, 1.1), .035, 2.2, ENCRE, None, 10), boule((0, 0, 2.28), .13, PHARE, seg=16)])
def voiture(m): return maille([boite((0, 0, .32), (.86, 1.9, .36), m, .12, 4), boite((0, -.08, .62), (.74, 1.0, .34), ENCRE, .12, 4), boite((0, -.08, .8), (.66, .84, .05), m, .02, 2)] + [cyl((x, y, .17), .17, .12, ENCRE, None, 18, rot=(0, math.pi / 2, 0)) for x in (-.4, .4) for y in (-.6, .6)] + [boite((x, .95, .36), (.18, .05, .1), PHARE, .02, 2) for x in (-.27, .27)] + [boite((x, -.95, .36), (.2, .05, .08), FEU, .02, 2) for x in (-.27, .27)])
AUTOS = [voiture(m) for m in (COBALT, SOLEIL, CORAIL, BLANC)]
ANIM = []
def anim(f): ANIM.append(f); return f

# ---------- 1. petit commerce / 2. la boutique : site + écran géant ----------
def boutique(g, coul, enseigne, w=6.4, h=3.6, d=4.6, toit=True):
    """petite boutique creuse et éclairée ; façade en y = 0"""
    bx((0, d / 2, .1), (w, d, .2), CREME, .02, g); bx((0, d, h / 2), (w, .2, h), CREME, .03, g); [bx((x, d / 2, h / 2), (.2, d, h), coul, .03, g) for x in (-w / 2 + .1, w / 2 - .1)]
    bx((0, .05, h - .45), (w + .1, .3, .95), coul, .05, g); [bx((x, 0, (h - .9) / 2), (.16, .16, h - .9), ENCRE, .02, g) for x in (-w / 2 + .1, -.9, .9, w / 2 - .1)]; bx((0, 0, .25), (w, .2, .5), coul, .03, g); bx((0, d / 2, h - 1.0), (w - .5, d - .5, .04), CHAUD, 0, g)
    if toit: bx((0, d / 2, h + .06), (w + .25, d + .3, .16), CREME, .04, g)
    t = texte(enseigne, (0, -.14, h - .45), .62, NEONS, .03); t.parent = g
    for i in range(12): o = bx(((i - 5.5) * w / 12, -.5, h - 1.14), (w / 12 - .01, 1.1, .05), coul if i % 2 else BLANC, .015, g); o.rotation_euler.x = .42
    for i in range(3): # étagères
        bx((0, d - .3, .9 + i * .62), (w - .8, .3, .05), OR, .01, g)
        for j in range(14): cy(((j - 6.5) * .4, d - .3, 1.08 + i * .62), .08, .3 - .1 * (j % 3 == 1), (COBALT, SOLEIL, CORAIL, BLANC)[(i + j) % 4], g, b=.02, v=14)
    bx((-1.9, 1.5, .55), (1.4, .7, .8), BLANC, .06, g); bx((2.0, 1.3, .55), (1.2, .7, .8), SOLEIL, .06, g)
g1 = vide((0, Y['a01'], .08)); boutique(g1, SAUGE, 'Fleurs')
for i, (x, c) in enumerate(((-2.6, CORAIL), (-2.0, SOLEIL), (-1.4, BLANC), (1.5, COBALT), (2.1, CORAIL), (2.7, SOLEIL))):
    cy((x, -.75, .2), .22, .4, CREME, g1, .26, .02, 20); [sous(g1, boule((x + .17 * math.cos(a), -.75 + .17 * math.sin(a), .52 + .07 * (k % 2)), .12, c if k % 3 else HERBE, seg=12)) for k, a in enumerate([j * 1.05 for j in range(6)])]
tour = vide((0, Y['a01'] + 12.5, 0)); FT = facade('ft', '#33447e', cw=.5, ch=.86, lx=.8, lz=.74, allum=.5, rug=.25, verre=True)
for z0, h, l in ((0, 13, 7.0), (13, 8, 5.6), (21, 6, 4.0)): sous(tour, debout(boite((0, 0, z0 + h / 2), (l, l, h), FT, .05, 2), h)); bx((0, 0, z0 + h), (l + .16, l + .16, .16), NEONS if z0 else NEON, .03, tour)
[bx((sx * 3.53, -3.53, 6.5), (.1, .1, 13), NEON, .02, tour) for sx in (-1, 1)]; cy((0, 0, 29.5), .07, 5, METAL, tour, v=12); sous(tour, boule((0, 0, 32), .2, FEU, seg=16)); bx((0, 0, .5), (7.6, 7.6, 1), CREME, .05, tour)

g2 = vide((0, Y['a02'], .08)); boutique(g2, ENCRE, 'NOVA'); site_m = UI('site', 1.0)
site = vide((-1.75, -.9, 3.95), g2); plaque(3.3, 5.0, .12, .16, ENCRE, None, site, (0, .02, 2.5)); sf = plaque(3.16, 4.86, .02, .12, ENCRE, site_m, site, (0, -.06, 2.5)); IMG[site_m.name][1].inputs['Scale'].default_value = (1, .692, 1)
pub = vide((1.95, .6, 3.7), g2); [bx((x, .3, 1.6), (.14, .14, 3.4), METAL, .02, pub) for x in (-.9, .9)]; PUBS = image('/root/pubimg/parfum_0001.jpg', 1.15, 'pub'); plaque(3.5, 5.1, .3, .12, ENCRE, None, pub, (0, 0, 5.3)); plaque(3.28, 4.88, .02, .08, ENCRE, PUBS, pub, (0, -.17, 5.3)); im0 = IMG['pub'][0].image; r0 = (im0.size[0] / im0.size[1]) / (3.28 / 4.88)
IMG['pub'][1].inputs['Scale'].default_value = (1 / r0, 1, 1) if r0 > 1 else (1, r0, 1); IMG['pub'][1].inputs['Location'].default_value = ((1 - 1 / r0) / 2, 0, 0) if r0 > 1 else (0, (1 - r0) / 2, 0)
[bx((sx * 1.86, 0, 5.3), (.06, .34, 5.2), NEON, .02, pub) for sx in (-1, 1)]
PIMG = sorted(f'/root/pubimg/{x}' for x in os.listdir('/root/pubimg'))
@anim
def _(t):
    q = rebond((t - mot('a02', 'site') + .45) / .9); site.rotation_euler.x = math.radians(lerp(88, -4, q)); site.scale = [max(.001, cl(q * 3))] * 3
    IMG[site_m.name][1].inputs['Location'].default_value = (0, .308 * (1 - ease((t - mot('a02', 'site') - .5) / 2.6) * .85), 0)
    p = rebond((t - mot('a02', 'vidéos') + .35) / .9); pub.location.z = lerp(-6.5, 3.7, p); pub.scale = [max(.001, cl((t - mot('a02', 'vidéos') + .4) * 8))] * 3
    k = int(max(0, (t - mot('a02', 'vidéos')) * 30)) % len(PIMG); im0.filepath = PIMG[k]; im0.reload()

# ---------- 3. CRM ----------
g3 = vide((0, Y['a03'], .08)); W = 7.2
bx((0, 3, 1.3), (W, 5, 2.6), COBALT, .06, g3); bx((0, .4, 1.05), (4.4, .3, 1.9), ENCRE, .04, g3); [bx((0, .24, .3 + i * .36), (4.2, .05, .3), METAL, .02, g3) for i in range(5)]; e = texte('ATELIER', (0, .43, 2.28), .46, NEONS, .02, esp=1.15); e.parent = g3; bx((0, 3, 2.62), (6.6, 4.4, .06), CHAUD, 0, g3)
toitG, toitD = vide((-W / 2, 3, 2.68), g3), vide((W / 2, 3, 2.68), g3); bx((W / 4, 0, .06), (W / 2 + .06, 5.2, .14), BLANC, .03, toitG); bx((-W / 4, 0, .06), (W / 2 + .06, 5.2, .14), BLANC, .03, toitD)
crm = vide((0, 2.2, 0), g3); plaque(7.0, 7.58, .24, .3, ENCRE, None, crm, (0, .06, 3.8)); plaque(6.84, 7.41, .02, .24, ENCRE, UI('crmfond', .95), crm, (0, -.08, 3.8))
CARTES = []; COLS = {0: [0, 1, 2], 1: [3, 4], 2: [5, 6, 7]}
for c, ids in COLS.items():
    for r, i in enumerate(ids): o = plaque(2.02, .893, .1, .11, BLANC, UI(f'c{i}', 1.0), g3); CARTES.append((o, Vector(((c - 1) * (-2.13 if HE else 2.13), 2.02, 3.8 + 1.42 - r * 1.04)), i, c))
BUL = []
for i in range(8): b = vide((0, 0, 0), g3); plaque(1.15, .8, .22, .3, (SOLEIL, CORAIL, BLANC, COBALT)[i % 4], None, b); [sous(b, boule((x, -.14, 0), .08, ENCRE if i % 4 != 3 else BLANC, seg=14)) for x in (-.26, 0, .26)]; BUL.append(b)
@anim
def _(t):
    t0 = D['a03']; o = rebond((t - mot('a03', 'construit') + .5) / .7); toitG.rotation_euler.y = -math.radians(118) * o; toitD.rotation_euler.y = math.radians(118) * o; q = rebond((t - mot('a03', 'construit') + .2) / 1.0); crm.location.z = lerp(-7.9, 2.0, q)
    for n, (c, but, i, col) in enumerate(CARTES):
        a0 = mot('a03', 'crm') - .55 + n * .13; k = ease((t - a0) / .75); ang = n * .8 + (t - t0) * .9; r = 3.0 + .5 * math.sin(n * 2.1); orb = Vector((r * math.cos(ang), -1.2 + 1.3 * math.sin(ang), 5.4 + 1.3 * math.sin(n * 1.7 + t * 1.3))); ap = cl((t - t0 + .7 - n * .1) / .4)
        fin = but + Vector((0, 0, 2.0)); p = orb.lerp(fin, k) + Vector((0, -1.4 * math.sin(k * math.pi), 0)); BUL[n].location = p; BUL[n].scale = [max(.001, rebond(ap) * (1 - cl((k - .45) / .2)))] * 3; BUL[n].rotation_euler = (0, .2 * math.sin(t * 2 + n), .3 * math.sin(t + n)); c.location = p; c.scale = [max(.001, cl((k - .4) / .25))] * 3; c.rotation_euler.z = (1 - k) * 2.2

# ---------- 4. la paperasse ----------
g4 = vide((0, Y['a04'], .08)); ob4 = sous(g4, debout(boite((0, 2.6, 2.3), (6.6, 4.6, 4.6), FAC[2], .05), 4.6)); bx((0, .22, .95), (1.5, .14, 1.9), ENCRE, .04, g4); bx((0, 0, 2.05), (2.2, .7, .1), SOLEIL, .03, g4); bx((0, 2.6, 4.63), (6.0, 4.0, .04), CHAUD, 0, g4); couv = vide((0, 4.9, 4.7), g4); bx((0, -2.35, .06), (6.8, 4.9, .16), CREME, .04, couv)
DOC = [UI('devis', .92), UI('facture', .92)]; FEU_ = []
for i in range(46): o = plaque(.82, 1.14, .012, .03, BLANC, DOC[i % 2], g4); FEU_.append((o, rnd.random(), rnd.random(), rnd.random()))
OKS = [plaque(5.0, 1.5, .2, .24, BLANC, UI(f'ok{i}', 1.0), g4) for i in range(3)]
@anim
def _(t):
    t0 = D['a04'] - .5; couv.rotation_euler.x = -math.radians(112) * rebond((t - t0) / .7)
    for i, (o, a, b, c) in enumerate(FEU_):
        k = i % 3; tr = mot('a04', ('devis', 'factures', 'rappels')[k]) - .1; w = cl((t - t0 - .15 - i * .018) / 1.1); q = ease((t - tr - .1 * a) / .6); ang = i * 2.4 + (t - t0) * (1.5 + a); r = (.6 + 2.6 * b) * sortie(w)
        p = Vector((r * math.cos(ang), 1.6 + r * .75 * math.sin(ang), 4.4 + sortie(w) * (1.0 + 5.2 * c) + .3 * math.sin(t * 2 + i))); but = Vector((0, .3, 10.4 - k * 1.85)); o.location = p.lerp(but, q); o.rotation_euler = ((1 - q) * (.5 * math.sin(t * 1.7 + i)), (1 - q) * (t * (1 + b) + i), (1 - q) * .7 * math.sin(t * 1.2 + i * 2)); o.scale = [max(.001, cl(w * 6) * (1 - ease((q - .7) / .3)))] * 3
    for k, o in enumerate(OKS): q = rebond((t - mot('a04', ('devis', 'factures', 'rappels')[k]) - .32) / .5); o.location = (0, .1, 10.4 - k * 1.85); o.scale = [max(.001, q)] * 3; o.rotation_euler.x = (1 - q) * 1.2

# ---------- 5. l'application ----------
g5 = vide((0, Y['a05'], .08)); cy((0, 2.6, .12), 4.3, .3, CREME, g5, b=.06, v=96); cy((0, 2.6, .3), 3.7, .12, COBALT, g5, b=.03, v=96)
an = bpy.data.curves.new('anneau', 'CURVE'); bpy.ops.mesh.primitive_torus_add(major_radius=3.95, minor_radius=.05, major_segments=96, location=(0, 2.6, .34)); sous(g5, pose(bpy.context.object, NEONS))
tel = vide((0, 2.6, 0), g5); plaque(4.5, 9.2, .5, .68, METAL, None, tel, (0, 0, 5)); plaque(4.42, 9.12, .06, .64, ENCRE, None, tel, (0, -.25, 5)); plaque(4.14, 8.84, .02, .5, ENCRE, UI('app', 1.0), tel, (0, -.29, 5)); plaque(1.1, .28, .02, .13, ENCRE, None, tel, (0, -.31, 9.05))
TUI = [plaque(1.35, 1.35, .3, .34, m, UI(f'i{i}', 1.0), g5) for i, m in enumerate((SOLEIL, CORAIL, mat('vertu', '#17a673', .4), BLANC, COBALT, ENCRE))]
@anim
def _(t):
    q = rebond((t - D['a05'] + .7) / 1.1); tel.location.z = lerp(-10.5, .1, q); tel.rotation_euler.z = lerp(2.6, 0, sortie((t - D['a05'] + .7) / 1.9)) + .10 * math.sin((t - D['a05']) * .9)
    for i, o in enumerate(TUI):
        k = rebond((t - mot('a05', 'développe') - i * .1) / .7); sx = -1 if i % 2 else 1; o.location = Vector((0, 2.2, 5)).lerp(Vector((sx * (2.75 + .15 * (i // 2 % 2)), .7 + .25 * math.sin(i), 8.6 - (i // 2) * 2.5 - (.9 if i % 2 else 0) + .16 * math.sin(t * 1.8 + i))), k); o.scale = [max(.001, k)] * 3; o.rotation_euler = (.08 * math.sin(t + i), .12 * math.sin(t * 1.3 + i), -sx * .3)

# ---------- 6. l'appartement (même maquette que appart.py) ----------
src = open(f'{ICI}/appart.py').read(); src = src[src.index("P = lambda x"):src.index("so2 = bpy.data.lights")]; avant = set(bpy.data.objects); A = {}
src = src.replace("boite(P(5, -.32, 3.5), (120, 120, .2), mat('terrain', '#e6ecfa', .9), 0)", ''); exec('from commun import *\nH, EP = 2.6, .16\n' + src, A)
g6 = vide((-5, Y['a06'] + 7, .42)); [setattr(o, 'parent', g6) for o in set(bpy.data.objects) - avant - {g6} if o.parent is None]
pm = A['pl'].data.materials[0]; pl = A['pl']; TP = [D['a06'] - .4, mot('a06', 'plan'), mot('a06', 'maquette'), mot('a06', 'visite')]
for w in A['MURS']:  # le plan : les murs tracés en jaune
    (ax, az), (bx_, bz) = w[0], w[1]; o = boite(((ax + bx_) / 2, -(az + bz) / 2, .035), (abs(bx_ - ax) + .14, abs(bz - az) + .14, .02), NEONS, 0); o.parent = g6; A.setdefault('traits', []).append(o)
pl.data.materials[0] = COBALT
@anim
def _(t):
    u = t - TP[1] + .4; act = D['a06'] - 3.5 < t < D['a07'] + 2.5; g6.scale = [1] * 3; h = ease((u - .15) / 1.0); A['murs'].scale.z = max(.012, h); A['murs'].hide_render = h <= 0
    for x in A['murs'].children: x.hide_render = h <= 0
    p = ease((u - .1) / .5); pl.hide_render = p >= .999; pl.scale = (1 - p, 1, 1); pl.location.x = 5 + 5 * p; [setattr(o, 'hide_render', h > .05) for o in A['traits']]
    for g, at, d in A['anims']: q = sortie((u - .55 - d * .035) / .55); g.location = at + Vector((0, 0, (1 - q) * 1.6)); g.scale = [max(.001, q)] * 3; [setattr(x, 'hide_render', q < .02) for x in g.children]

# ---------- 7. les tours deviennent le graphique ----------
g7 = vide((0, Y['a07'], .08)); bx((0, 4, .14), (12.4, 6.4, .3), CREME, .06, g7); HT = [1.7, 2.5, 2.2, 3.6, 4.5, 5.2, 7.2]; BARRES = []
FB = facade('fb', '#2448f5', cw=.36, ch=.5, lx=.62, lz=.56, allum=.5, rug=.3, verre=True); FJ = facade('fj', '#ffc83d', cw=.36, ch=.5, lx=.62, lz=.56, allum=.6, rug=.35)
for i, h in enumerate(HT): e = vide((-3.72 + i * 1.24, 3.6, .28), g7); o = debout(boite((0, 0, h / 2), (.96, .96, h), FJ if i == 6 else FB, .04, 2), h); o.parent = e; BARRES.append((e, h))
def tube(pts, r, m, parent=None, res=16):
    d = bpy.data.curves.new('tube', 'CURVE'); d.dimensions = '3D'; d.bevel_depth = r; d.bevel_resolution = 4; sp = d.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for q, p in zip(sp.points, pts): q.co = (*p, 1)
    d.materials.append(m); d.use_fill_caps = True; o = lien(bpy.data.objects.new('tube', d)); o.parent = parent; return o
def lisse(pts, n=20):
    pts = [Vector(p) for p in pts]; pts = [pts[0]] + pts + [pts[-1]]; r = []
    for a, b, c, d in zip(pts, pts[1:], pts[2:], pts[3:]): r += [.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3) for u in [j / n for j in range(n)]]
    return r + [pts[-1]]
sommet = [(-3.72 + i * 1.24, 2.9, h + .95) for i, h in enumerate(HT)]; COUR = tube(lisse(sommet), .07, NEONS, g7); BILL = [sous(g7, boule(p, .17, BLANC, seg=20)) for p in sommet]
dash = plaque(6.4, 3.15, .2, .26, BLANC, UI('dash', 1.0), g7)
@anim
def _(t):
    t0 = mot('a07', 'chiffres') - .5
    for i, (e, h) in enumerate(BARRES): q = rebond((t - t0 - i * .1) / .8); e.scale = (1, 1, max(.02, q)); k = rebond((t - t0 - .75 - i * .1) / .3); BILL[i].scale = [max(.001, k)] * 3
    k = ease((t - t0 - .75) / .8); COUR.data.bevel_factor_end = k; COUR.hide_render = k <= 0; q = rebond((t - mot('a07', 'tableau') + .25) / .8); dash.location = (-.3, 3.6 + 3 * (1 - q), 10.4 + .08 * math.sin(t * 2)); dash.scale = [max(.001, q)] * 3; dash.rotation_euler.x = (1 - q) * 1.0

# ---------- 8. la formation ----------
g8 = vide((0, Y['a08'], .08)); bx((0, 5, .3), (8.6, 4.4, .6), BLANC, .08, g8); ec = vide((0, 6.4, 0), g8); plaque(7.6, 4.8, .26, .2, ENCRE, None, ec, (0, 0, 4.4)); plaque(7.4, 4.56, .02, .14, ENCRE, UI('cours', 1.0), ec, (0, -.15, 4.4)); [bx((x, .1, 1.2), (.2, .2, 2.4), ENCRE, .03, ec) for x in (-2.6, 2.6)]
def pion(m, peau): return maille([tour_([(0, 0), (.34, 0), (.36, .06), (.3, .22), (.22, .62), (.17, .84), (0, .9)], m), boule((0, 0, 1.08), .25, peau, seg=28)])
def tour_(pr, m): return tour_rev(pr, m)
tour_rev = globals().get('tour_rev') or __import__('commun').tour
PEAUX = [mat(f'p{i}', c, .5) for i, c in enumerate(('#f1c7a5', '#b97a50', '#8a5535', '#e6b08a'))]; PIONS = [pion(m, PEAUX[i % 4]) for i, m in enumerate((COBALT, SOLEIL, CORAIL, SAUGE, BLANC))]; GENS = []
for r, (n, y, z) in enumerate(((4, 2.0, .16), (5, .6, .16), (6, -.8, .16))):
    for i in range(n): o = copie(PIONS[(i * 2 + r) % 5], ((i - (n - 1) / 2) * 1.2, y, z)); o.parent = g8; GENS.append((o, z, i + r * 5))
prof = copie(PIONS[1], (-2.9, 4.0, .6), e=1.25); prof.parent = g8
@anim
def _(t):
    q = rebond((t - D['a08'] + .5) / .9); ec.location.z = lerp(-7.2, 0, q)
    for o, z, i in GENS: k = rebond((t - D['a08'] + .4 - i * .035) / .6); o.scale = [max(.001, k)] * 3; o.location.z = z + .22 * abs(math.sin((t - D['a08']) * 5 + i * 1.9)) * cl((t - mot('a08', 'forme')) / .3); o.rotation_euler.x = 0
    prof.location.x = -2.9 + .25 * math.sin(t * 2); prof.location.z = .6 + .1 * abs(math.sin(t * 4))

# ---------- 9. tout se relie : les traits de lumière courent dans les rues ----------
TR = []
for i, (x, m) in enumerate(((-8.6, NEONS), (8.6, NEON), (-5.9, NEON), (5.9, NEONS))): TR.append(tube([(x, Y['a03'], .35), (x, Y['a10'] + 24, .35)], .11, m))
for i in range(4, 11): y = i * ESP - 19.5; TR.append(tube([(-46, y, .3), (46, y, .3)], .09, NEONS if i % 2 else NEON))
@anim
def _(t):
    for i, o in enumerate(TR): k = ease((t - D['a09'] - .1 - .1 * i) / 2.2); o.hide_render = k <= 0; o.data.bevel_factor_end = max(.001, k)
    for o in IMM:
        if o.location.y > Y['a07'] - 10: d = (o.location.y - Y['a07']) / 200; k = rebond((t - mot('a09', 'rentable') + .5 - d * 1.0 - abs(o.location.x) * .008) / .8); o.scale.z = 1 + .38 * k
        else: o.scale.z = 1

g9 = vide((0, Y['a09'] + 1, .08)); bx((0, 2, .14), (12.6, 5, .3), ENCRE, .06, g9); PTS = lisse([(-5.4, 1.6, 1.0), (-3.9, 1.6, 3.0), (-2.4, 1.6, 2.6), (-.8, 1.6, 6.2), (.5, 1.6, 6.0), (2.3, 1.6, 13.4)], 24); ORV = lueur('orv', '#ffab00', 1.7); GAIN = tube(PTS, .4, ORV, g9); fl = sous(g9, cyl((0, 0, 0), 1.25, 2.3, ORV, 0.02, 40)); DIRF = (PTS[-1] - PTS[-6]).normalized()
METIERS = []
for i, (n, m) in enumerate((('Restaurants', CORAIL), ('Immobilier', COBALT), ('Artisans', SOLEIL), ('Boutiques', SAUGE), ('Hôtels', COBALT), ('Cabinets', CORAIL), ('Agences', SOLEIL), ('Industrie', ENCRE))):
    e = vide((0, 0, 0)); plaque(6.8, 1.75, .3, .5, m, None, e); x = texte(n, (0, -.2, -.02), 1.02, ENCRE if m is SOLEIL else BLANC, .03); x.parent = e; bx((0, .1, -2.4), (.16, .16, 3.4), METAL, .02, e); e.rotation_euler.x = -.35; METIERS.append((e, Vector(((-1 if i % 2 else 1) * (7.9 + (i // 2) * 1.5), Y['a09'] + 7 + (i // 2) * 9, 8.5 + (i // 2) * 2.4))))
@anim
def _(t):
    k = ease((t - mot('a09', 'plus') + .1) / (mot('a09', 'rentable') + .3 - mot('a09', 'plus'))); on = .002 < k and t < D['a10'] + .1; GAIN.hide_render = fl.hide_render = not on; GAIN.data.bevel_factor_end = max(.001, k)
    j = min(len(PTS) - 2, int(k * (len(PTS) - 1))); d = (PTS[min(len(PTS) - 1, j + 3)] - PTS[max(0, j - 3)]).normalized(); fl.location = PTS[j].lerp(PTS[j + 1], k * (len(PTS) - 1) - j) + d * .7; fl.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); fl.scale = [1 + .25 * rebond((t - mot('a09', 'rentable')) / .4) * cl((t - mot('a09', 'rentable')) * 9)] * 3
    for i, (e, p) in enumerate(METIERS): q = rebond((t - mot('a09', 'voilà') - .25 - i * .19) / .6); e.scale = [max(.001, q)] * 3; e.location = p - Vector((0, 0, 7 * (1 - q)))

# ---------- 10. la signature ----------
g10 = vide((0, Y['a10'] + 2, .08)); bx((0, 2, .2), (13.2, 9, .4), ENCRE, .1, g10); LET = []
def mots3(txt, z, taille, m, pas):
    for i, c in enumerate(txt): o = texte(c, ((i - (len(txt) - 1) / 2) * pas, 1.4, z), taille, m, .24); o.data.bevel_depth = .035; o.data.bevel_resolution = 3; o.parent = g10; LET.append((o, z))
mots3('AI', 5.0, 7.0, lueur('ai', '#ffb81f', .22), 4.2); mots3('PRODUCTION', 1.0, 1.78, lueur('prod', '#ffffff', .55), 1.19); bpy.context.view_layer.update()
for lot, esp in ((LET[:2], .75), (LET[2:], .17)):   # espacement réel des lettres
    x = -(sum(o.dimensions.x for o, _ in lot) + esp * (len(lot) - 1)) / 2
    for o, _ in lot: x0 = min(c[0] for c in o.bound_box); o.location.x = x - x0; x += o.dimensions.x + esp
@anim
def _(t):
    for i, (o, z) in enumerate(LET): q = rebond((t - D['a10'] + .5 - i * .05) / .8); o.location.z = lerp(-4.5, z + .4, q)

# ---------- on peuple la ville (à la fin : les recopies ne ralentissent pas la construction) ----------
GAZON = mat('gazon', '#6fae6a', .95); DALLE = mat('dalle', '#c9c3d6', .7)
def jardin(y):
    for sx in (-1, 1): bx((sx * 3.55, y, .12), (4.9, 9.0, .14), GAZON, .07); cy((sx * 3.55, y + 1.5, .2), 1.05, .22, DALLE, b=.04); cy((sx * 3.55, y + 1.5, .32), .85, .06, mat('eau2', '#5fc4e8', .06)); bx((sx * 1.35, y - 2.4, .42), (.42, 1.7, .1), CREME, .03); [bx((sx * 1.35, y - 2.4 + d, .25), (.36, .1, .3), ENCRE, .02) for d in (-.6, .6)]
    for i in range(6): JARB.append((rnd.choice((-1, 1)) * (2.4 + 3 * rnd.random()), y + rnd.choice((-1, 1)) * (3 + rnd.random()), .15))
    [bx((0, y - 4 + k * 1.15, .1), (1.5, .8, .06), DALLE, .03) for k in range(8)]
JARB = []; [jardin(Y[f'a{i:02d}'] + 13.4) for i in range(1, 10)]
trait = boite((0, 0, 0), (.14, 1.1, .012), LIGNE, 0).data
for x in LIGNES: [copie(trait, (x, i * 2.2, -.045)) for i in range(-20, 190)]
IMM = []
def immeuble(i, x, y, rz=0): o = lien(bpy.data.objects.new('im', protos[i][0])); o.location = (x, y, 0); o.rotation_euler.z = rz * math.pi / 2; IMM.append(o); return o
for ix in range(1, 9):
    for iy in range(-3, 62):
        if iy % 5 == 4: continue
        for sg in (-1, 1):
            x = sg * (14.6 + (ix - 1) * 7 + (3 if ix > 2 else 0) + (3 if ix > 5 else 0)); lot = [0, 1, 2, 2, 3] if ix == 1 else [1, 2, 3, 4, 7] if ix == 2 else [3, 4, 5, 6, 7, 9] if ix < 5 else [5, 6, 8, 9, 10, 7]
            immeuble(rnd.choice(lot), x, iy * 6.8 - 16, rnd.randint(0, 3))
for ix in range(-4, 5):   # le fond de la ville
    for iy in range(4): immeuble(rnd.choice([5, 6, 8, 9, 10]), ix * 7.2, 372 + iy * 8, rnd.randint(0, 3))
for i in range(-10, 130):
    for sg in (-1, 1):
        y = i * 3.1
        if (y + 1.5) % ESP > ESP - 5 or (y + 18.5) % ESP < 2: continue
        copie(ARBRE if i % 3 else LAMP, (sg * 6.2, y, .08), i, .85 + .3 * rnd.random()); copie(ARBRE if (i + 1) % 3 else LAMP, (sg * 11.2, y + 1, 0), i * 2, .85 + .3 * rnd.random())
CARS = [(copie(rnd.choice(AUTOS), (0, 0, 0), 0 if sg * v > 0 else math.pi), sg * 8.6 + (.95 if sg * v > 0 else -.95) * 1, i * 9.5 + rnd.random() * 4, (1 if sg * v > 0 else -1) * (4 + 2 * rnd.random())) for i in range(-3, 40) for sg in (-1, 1) for v in (1, -1)]
[copie(ARBRE, p, i, .8 + .35 * rnd.random()) for i, p in enumerate(JARB)]

# ---------- lumière : de l'heure bleue au plein soleil ----------
sol = bpy.data.lights.new('soleil', 'SUN'); sol.angle = .02; so = lien(bpy.data.objects.new('soleil', sol)); wt = s.world.node_tree; bg = wt.nodes['Background']; tc = wt.nodes.new('ShaderNodeTexCoord'); sp = wt.nodes.new('ShaderNodeSeparateXYZ'); cr = wt.nodes.new('ShaderNodeValToRGB'); wt.links.new(tc.outputs['Generated'], sp.inputs[0]); wt.links.new(sp.outputs[2], cr.inputs[0]); wt.links.new(cr.outputs[0], bg.inputs[0]); E = cr.color_ramp.elements; E[0].position, E[1].position = 0, .5; em = cr.color_ramp.elements.new(.12)
CIEL = [(0, (rgb('#e08a6a'), rgb('#6a62b8'), rgb('#1b2a78'), .75, .55, rgb('#7f9bff'), 35, -40, 1.0)), (21, (rgb('#f0a070'), rgb('#7f74c6'), rgb('#2a42a0'), .85, .9, rgb('#a9b4ff'), 32, -45, .95)), (27, (rgb('#ffd0a0'), rgb('#c9b6e0'), rgb('#6f9be8'), 1.0, 3.2, rgb('#ffc48a'), 28, -50, .45)), (40, (rgb('#ffe6c8'), rgb('#cfe0ff'), rgb('#7fb2ff'), 1.0, 3.6, rgb('#ffd9a8'), 36, -42, .18)), (54, (rgb('#fff0dc'), rgb('#cfe6ff'), rgb('#6aa8ff'), 1.0, 3.9, rgb('#ffe2ba'), 40, -38, .1))]
CLEF = lampe((-9, Y['a10'] - 20, 15), (0, Y['a10'] + 2, 4), 6, 1, '#ffe9c8')
CLES = [lampe((-6 * (1 if i % 2 else -1), Y[f'a{i:02d}'] - 13, 11), (0, Y[f'a{i:02d}'], 3.5), 5, 1, '#ffe2c0') for i in range(1, 6)]
def lumiere(t):
    for (a, u), (b, v) in zip(CIEL, CIEL[1:]):
        if t <= b: break
    k = ease((t - a) / (b - a)); q = [tuple(lerp(x, y, k) for x, y in zip(m, n)) if isinstance(m, tuple) else lerp(m, n, k) for m, n in zip(u, v)]; E = cr.color_ramp.elements; E[0].color, E[1].color, E[2].color = q[0], q[1], q[2]; bg.inputs[1].default_value = q[3]; sol.energy = q[4]; sol.color = q[5][:3]
    [setattr(l.data, 'energy', 2100 * min(1, q[8] ** .7)) for l in CLES]; CLEF.data.energy = 5200 * ease((t - 47) / 1.6) + .001; el, az = math.radians(q[6]), math.radians(q[7]); so.rotation_euler = Vector((-math.sin(az) * -math.cos(el), math.cos(az) * math.cos(el), -math.sin(el))).to_track_quat('-Z', 'Y').to_euler(); [setattr(v.outputs[0], 'default_value', q[8]) for v in NUIT_V]

# ---------- la caméra : un seul plan ----------
def S(a, *p): return (p[0], Y[a] + p[1], p[2])
B = D; G6 = lambda x, y, z: (g6.location.x + x, g6.location.y - z, g6.location.z + y)
CAM = [  # (temps, position, visée, angle vertical)
 (0.0, S('a01', -1.6, -7.5, 1.7), S('a01', -.2, 0, 2.3), 48), (1.35, S('a01', -.6, -10.5, 2.3), S('a01', 0, 0, 3.6), 48), (2.7, S('a01', 3.2, -15, 3.2), S('a01', 0, 11, 17.5), 62), (3.8, S('a01', 3.6, -14, 9), S('a01', 0, 11, 19.5), 60), (4.55, S('a01', 9.5, 6, 20), S('a02', 1, -8, 7), 58),
 (5.6, S('a02', 1.6, -17, 7.4), S('a02', 0, 0, 5.8), 50), (6.6, S('a02', -.6, -15.5, 6.2), S('a02', -.4, 0, 6.6), 50), (8.2, S('a02', .4, -16.5, 5.4), S('a02', .1, 0, 8.2), 52), (9.7, S('a02', -.9, -15, 5.8), S('a02', .3, 0, 8.4), 52), (10.35, S('a02', -8.2, -2, 6), S('a03', -1.0, -4, 5), 58),
 (11.4, S('a03', -1.8, -16, 4.2), S('a03', 0, 0, 6), 52), (12.9, S('a03', .8, -17.2, 6), S('a03', 0, 1, 6.6), 52), (14.0, S('a03', 1.4, -15.6, 7), S('a03', 0, 1, 7.0), 50), (15.2, S('a03', -.6, -14.4, 6.6), S('a03', 0, 1, 7.2), 50), (15.85, S('a03', 8.4, -1, 8), S('a04', .6, -4, 7), 58),
 (16.8, S('a04', 2.2, -16.5, 6.4), S('a04', 0, 0, 7.6), 54), (18.4, S('a04', -.8, -17, 8), S('a04', 0, 0, 8.4), 52), (20.4, S('a04', .5, -15.6, 9), S('a04', 0, 0, 9.0), 50), (21.0, S('a04', -5.5, -4, 14.5), S('a05', 0, -2, 6), 56),
 (22.1, S('a05', -2.4, -15, 3.4), S('a05', 0, 2, 6.4), 54), (23.6, S('a05', 1.2, -16, 4.6), S('a05', 0, 2, 6.4), 52), (24.9, S('a05', 1.6, -15, 5.6), S('a05', 0, 2, 6.4), 52), (25.6, S('a05', 8.6, 2, 10), S('a06', 0, 0, 1), 56),
 (26.6, G6(4.2, 17.5, 16.5), G6(5, 0, 2.2), 46), (28.0, G6(6.6, 13.5, 16.5), G6(5, 0, 2.6), 46), (28.9, G6(4.2, 6.5, 13), G6(4.2, .6, 3.0), 52), (29.6, G6(3.2, 1.75, 8.6), G6(3.0, 1.1, 2.6), 62), (30.4, G6(3.4, 1.5, 6.1), G6(2.4, 1.05, 1.6), 66), (31.2, G6(4.6, 1.5, 4.9), G6(4.0, 1.05, 1.6), 66), (31.9, G6(5.7, 1.5, 4.35), G6(8.6, .95, 4.9), 66), (32.4, G6(6.4, 2.1, 4.3), G6(9.0, .9, 4.8), 64), (33.1, G6(7.2, 9.5, -4), S('a07', 0, 0, 6), 58),
 (33.9, S('a07', -2.6, -15, 3.2), S('a07', 0, 3, 6.2), 54), (35.2, S('a07', 1.6, -16, 5.2), S('a07', 0, 3, 7.4), 54), (36.6, S('a07', 2.2, -15, 7), S('a07', 0, 3, 7.8), 54), (37.25, S('a07', -8.4, 4, 8), S('a08', 0, -2, 3), 56),
 (38.2, S('a08', -2.6, -13.5, 6.4), S('a08', 0, 2.5, 3.6), 52), (40.3, S('a08', 2.0, -12.5, 4.8), S('a08', 0, 3.5, 3.9), 52), (41.2, S('a08', 3.5, -8, 11), S('a09', 0, 0, 6), 56),
 (42.8, S('a08', 4.5, 2, 17), S('a09', 0, 6, 5.5), 56), (45.0, S('a08', -3.5, 5, 20), S('a09', 0, 6, 7.5), 58), (46.5, S('a08', -2.0, 10, 22), S('a09', 0, 10, 8.5), 58), (47.35, S('a09', -5.5, 2, 21), S('a10', 0, 0, 4), 56),
 (48.4, S('a10', -2.6, -19, 6), S('a10', 0, 3, 5.6), 52), (50.5, S('a10', 1.0, -24, 4.6), S('a10', 0, 3, 5.6), 52), (54.2, S('a10', 4.2, -22.4, 3.6), S('a10', 0, 3, 5.6), 52)]
KT = np.array([c[0] for c in CAM]); KV = np.array([[*c[1], *c[2], c[3]] for c in CAM], float); hh = np.diff(KT)[:, None]; de = np.diff(KV, axis=0) / hh; DV = np.zeros_like(KV)
for i in range(1, len(KT) - 1):
    a, b = de[i - 1], de[i]; w1, w2 = 2 * hh[i] + hh[i - 1], hh[i] + 2 * hh[i - 1]; ok = a * b > 0; DV[i] = np.where(ok, (w1 + w2) / (w1 / np.where(ok, a, 1) + w2 / np.where(ok, b, 1)), 0)
def cle(t):
    t = max(KT[0], min(KT[-1] - 1e-6, t)); i = int(np.searchsorted(KT, t, 'right') - 1); h = hh[i][0]; u = (t - KT[i]) / h; return (1 + 2 * u) * (1 - u) ** 2 * KV[i] + u * (1 - u) ** 2 * h * DV[i] + u * u * (3 - 2 * u) * KV[i + 1] + u * u * (u - 1) * h * DV[i + 1]
def camera_a(t): P = np.linspace(-.22, .22, 11); W = np.cos(P / .22 * math.pi / 2) + .05; return sum(w * cle(t + p) for p, w in zip(P, W)) / W.sum()
cam = camera(35, 0); cam.data.sensor_fit = 'VERTICAL'; cam.data.sensor_height = 24; cam.data.clip_end = 900; cam.data.clip_start = .05
def scene(i):
    t = i / FPS; lumiere(t); [f(t) for f in ANIM]
    for o, x, y0, v in CARS: o.location = (x, -30 + (y0 + 30 + v * t) % 400, -.04)
    for o in tour.children: o.visible_camera = t < 5.25   # la caméra frôle le coin arrière de la tour : on la retire de la vue, ombres et reflets gardés
    c = camera_a(t); viser(cam, c[:3], c[3:6]); cam.data.lens = 12 / math.tan(math.radians(c[6]) / 2); pf = A['plafond']; pf.hide_render = bool(c[2] > g6.location.z + 2.6 or not (D['a06'] < t < D['a07'] + 1))
    for n, g in STA.items():   # une station loin derrière ou pas encore visible ne coûte rien
        cache = not (n - 2.3 < c[1] / ESP + 1 < n + 1.4) and c[2] < 18
        for o in g: o.hide_viewport = cache
if __name__ == '__main__':
    STA = {}; print('objets', len(bpy.data.objects), 'construit en', round(time.time() - T00, 1), 's', flush=True)
    for i in fr:
        f = f'{out}/{i:04d}.jpg'
        if os.path.exists(f): continue
        t0 = time.time(); scene(i); s.render.filepath = f; bpy.ops.render.render(write_still=True); print('image', i, round(time.time() - t0, 1), 's', flush=True)
