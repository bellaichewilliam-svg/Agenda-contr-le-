"""Bande-son du film « ville » : voix Sulafat + musique et bruitages synthétisés (aucun droit d'auteur), calés sur src/ville/timeline.json
-> public/ville/mix.mp3 (ou mix_he.mp3). Usage : /root/cbx/bin/python scripts/ville_son.py [he]"""
import sys, json, os, subprocess, tempfile
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt, fftconvolve
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SR = 48000; SUF = '_he' if sys.argv[1:] == ['he'] else ''; TL = json.load(open(f'{R}/src/ville/timeline{SUF}.json')); L, DUR = TL['lignes'], TL['fin']; N = int(DUR * SR); rng = np.random.default_rng(5)
D = {k: v['de'] for k, v in L.items()}; mot = lambda l, m: L[l].get('reperes', {}).get(m) or next(x['t'] for x in L[l]['mots'] if m in x['w'].lower())
V = np.zeros(N)
for k in L:
    t = tempfile.mktemp('.wav'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{R}/aiprod2/voix{SUF}/{k}.wav', '-af', f'atempo={L[k].get("vitesse", 1)},highpass=f=70,equalizer=f=3400:t=q:w=1.2:g=2,equalizer=f=220:t=q:w=1:g=1,acompressor=threshold=-20dB:ratio=2.6:attack=6:release=120,loudnorm=I=-16:TP=-2:LRA=7', '-ar', str(SR), '-ac', '1', t], check=True)
    a = wavfile.read(t)[1] / 32768; i = int(D[k] * SR); a = a[:N - i]; V[i:i + len(a)] += a
M = np.zeros((N, 2)); F = np.zeros((N, 2))   # musique, bruitages
flt = lambda x, k, f: sosfilt(butter(2, f, btype=k, fs=SR, output='sos'), x); hz = lambda m: 440 * 2 ** ((m - 69) / 12); ts = lambda d: np.arange(int(SR * d)) / SR
def add(s, at, g=1., pan=0., B=None):
    B = M if B is None else B; i = int(at * SR)
    if i < 0: s = s[-i:]; i = 0
    if i >= N: return
    s = s[:N - i]; B[i:i + len(s), 0] += s * g * (1 - max(0, pan)); B[i:i + len(s), 1] += s * g * (1 + min(0, pan))
fx = lambda s, at, g=1., pan=0.: add(s, at, g, pan, F)
scie = lambda f, x: sum(np.sin(2 * np.pi * f * k * x) / k for k in range(1, 9))
def kick(): x = ts(.32); return np.tanh(1.5 * np.sin(2 * np.pi * (47 * x + 95 * (1 - np.exp(-x * 34)) / 34)) * np.exp(-x * 9))
def clap(): x = ts(.2); return flt(rng.standard_normal(len(x)), 'band', [900, 6000]) * (np.exp(-x * 24) + .5 * np.exp(-np.abs(x - .012) * 300))
def hat(o=0): x = ts(.05 + .12 * o); return flt(rng.standard_normal(len(x)), 'high', 8000) * np.exp(-x * (90 - 62 * o))
def pluck(m, d=.42, c=3400): x = ts(d); return flt(scie(hz(m), x) + .6 * scie(hz(m) * 1.004, x), 'low', c) * np.exp(-x * 8.5) * np.minimum(1, x * 600)
def basse(m, d=.24): x = ts(d); return flt(np.tanh(1.8 * scie(hz(m), x)), 'low', 520) * np.minimum(1, x * 300) * np.minimum(1, (d - x) * 30)
def nappe(ms, d, c=1700): x = ts(d); return flt(sum(scie(hz(m) * (1 + e), x) for m in ms for e in (-.004, 0, .004)), 'low', c) * np.minimum(1, x / .25) * np.minimum(1, (d - x) / .35) / (3 * len(ms))
def souffle(d=.8, h=5000): x = ts(d); e = np.sin(np.pi * (x / d) ** 1.6) ** 2; return flt(rng.standard_normal(len(x)), 'band', [350, h]) * e
def montee(d): x = ts(d); return (flt(rng.standard_normal(len(x)), 'high', 2500) * .5 + np.sin(2 * np.pi * (200 * x + 500 * x ** 2 / d)) * .22) * (x / d) ** 2.4
def boom(): x = ts(1.6); return np.sin(2 * np.pi * (34 * x + 70 * (1 - np.exp(-x * 12)) / 12)) * np.exp(-x * 2.6) + flt(rng.standard_normal(len(x)), 'low', 900) * np.exp(-x * 14) * .4
def pop(m=76): x = ts(.12); return np.sin(2 * np.pi * (hz(m) * x + 260 * (1 - np.exp(-x * 50)) / 50)) * np.exp(-x * 34)
def tinte(m): x = ts(1.3); return (np.sin(2 * np.pi * hz(m) * x) + .35 * np.sin(2 * np.pi * hz(m) * 2.76 * x) * np.exp(-x * 6)) * np.exp(-x * 4.5)
def papier(): x = ts(.09 + .06 * rng.random()); return flt(rng.standard_normal(len(x)), 'band', [2500, 9000]) * np.sin(np.pi * x / x[-1]) ** 2
def moteur(d=.9): x = ts(d); return flt(scie(62 + 30 * 0, x) * .4 + rng.standard_normal(len(x)) * .3, 'low', 420) * np.sin(np.pi * x / d) ** 1.5
B = .5; CH = [(38, [62, 65, 69, 74]), (34, [58, 62, 65, 70]), (41, [60, 65, 69, 72]), (36, [60, 64, 67, 72])]
visite = (D['a06'] + .2, D['a07'] - .1); climax = D['a09']; fin = D['a10']; nb = int(DUR / B)
for b in range(nb):
    x = b * B; r, ns = CH[(b // 4) % 4]; plein = D['a02'] <= x < visite[0] or visite[1] <= x < fin - .3; doux = visite[0] <= x < visite[1]; grand = climax <= x < fin - .3
    if b % 4 == 0 and x < fin: add(nappe([r + 12] + ns, B * 4.3, 900 if x < D['a02'] else 1500 if not grand else 2600), x, .7 if not grand else .85)
    if plein:
        add(kick(), x, .8)
        if b % 2: add(clap(), x, .2)
        add(hat(1), x + B / 2, .12, .2); [add(hat(), x + j * B / 4, .06, -.3) for j in (1, 3)]; [add(basse(r + (12 if j == 3 else 0)), x + j * B / 4, .34) for j in (0, 2, 3)]
    if x < fin - .2: [add(pluck(ns[(b * 4 + j * 3) % 4] + (12 if (b + j) % 3 else 0), .35, 1600 if x < D['a02'] else 3600), x + j * B / 4, .075 if not doux else .11, (j % 2 - .5) * .9) for j in range(4) if not doux or j % 2 == 0]
    if grand and b % 2 == 0: add(pluck(ns[b // 2 % 4] + 12, .9, 5200), x, .22)
# une grande arrivée, la caméra qui file, les choses qui s'ouvrent
fx(boom(), .05, .7); fx(montee(1.6), 1.2, .28); fx(boom(), 2.75, .6)
for k in ('a02', 'a03', 'a04', 'a05', 'a06', 'a07', 'a08'): fx(souffle(1.25), D[k] - 1.05, .5, .3 if int(k[1:]) % 2 else -.3); fx(boom(), D[k] + .1, .34)
fx(moteur(), 9.7, .3); fx(moteur(), 15.3, .3); fx(moteur(), 25.0, .25)
fx(souffle(.5), mot('a02', 'site') - .4, .3); fx(tinte(86), mot('a02', 'site') + .3, .14); fx(montee(.5), mot('a02', 'vidéos') - .45, .2); fx(boom(), mot('a02', 'vidéos') + .1, .45); fx(tinte(81), mot('a02', 'vidéos') + .15, .16)
for i in range(8): fx(pop(70 + i * 2), D['a03'] - .6 + i * .1, .16, (i % 2 - .5) * .8); fx(pop(79 + i), mot('a03', 'crm') + .12 + i * .13, .2, (i % 3 - 1) * .5)
fx(boom(), mot('a03', 'construit') - .1, .4)
for i in range(46): fx(papier(), D['a04'] - .4 + i * .045 + .03 * rng.random(), .26, rng.random() * 1.6 - .8)
for k, m in zip(('devis', 'factures', 'rappels'), (79, 83, 86)): fx(souffle(.35, 8000), mot('a04', k) - .05, .2); fx(tinte(m), mot('a04', k) + .42, .26)
for i in range(6): fx(pop(74 + i * 2), mot('a05', 'développe') + .12 + i * .1, .22, (-.6 if i % 2 else .6))
for i in range(16): fx(pop(62 + i), mot('a06', 'plan') + .6 + i * .07, .1, (i % 3 - 1) * .5)
fx(souffle(1.6), mot('a06', 'visite') - 1.3, .4); [fx(tinte(m), mot('a06', 'visite') + i * .22, .08, (i % 2 - .5) * .8) for i, m in enumerate((74, 77, 81, 86))]
for i in range(7): fx(pluck(62 + [0, 3, 5, 7, 10, 12, 17][i], .5, 5000), mot('a07', 'chiffres') - .4 + i * .1, .24, (i - 3) / 5)
fx(tinte(86), mot('a07', 'tableau') + .1, .2)
for i in range(15): fx(pop(66 + i % 7 * 2), D['a08'] - .35 + i * .04, .13, (i % 5 - 2) * .35)
fx(montee(1.8), climax - 1.7, .34); fx(boom(), climax + .1, .7); fx(montee(1.2), mot('a09', 'rentable') - 1.1, .22); fx(boom(), mot('a09', 'rentable') + .05, .6)
fx(montee(1.3), fin - 1.2, .36); fx(boom(), fin + .05, 1.0); [fx(boom(), fin + .05 + i * .05, .06) for i in range(10)]
add(nappe([38, 50, 57, 62, 65, 69, 74], DUR - fin, 2400), fin, 1.0); [add(pluck(m, 1.4, 5200), fin + .1 + i * .14, .24, (i % 2 - .5) * .7) for i, m in enumerate((62, 69, 74, 77, 81, 86))]; fx(tinte(86), mot('a10', 'écrivez') + .1, .24)
rev = rng.standard_normal((int(SR * 1.3), 2)) * np.exp(-ts(1.3) * 4.5)[:, None]; rev /= np.sqrt((rev ** 2).sum(0)); wet = lambda X: np.stack([fftconvolve(X[:, c], rev[:, c])[:N] for c in (0, 1)], 1)
M += .16 * wet(M); F += .22 * wet(F); M /= np.percentile(np.abs(M), 99.8); M = np.tanh(M * 1.1) * .5; F /= max(1e-9, np.percentile(np.abs(F), 99.9)); F = np.tanh(F) * .42
e = np.convolve(np.abs(V), np.ones(4800) / 4800, 'same'); e = np.convolve(np.clip(e / .035, 0, 1), np.ones(7200) / 7200, 'same')
mix = M * (1 - .66 * e)[:, None] + F * (1 - .45 * e)[:, None] + V[:, None]; mix *= np.minimum(1, np.arange(N)[::-1] / SR / .8)[:, None]
os.makedirs(f'{R}/public/ville', exist_ok=True); t = tempfile.mktemp('.wav'); wavfile.write(t, SR, (np.clip(mix / max(1, np.abs(mix).max()), -1, 1) * 32767).astype(np.int16))
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', t, '-af', 'loudnorm=I=-14:TP=-1.2:LRA=9', '-ar', str(SR), '-b:a', '256k', f'{R}/public/ville/mix{SUF}.mp3'], check=True); print('ok', DUR)
