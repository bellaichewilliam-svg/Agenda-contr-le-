"""Pub « AI PRODUCTION » : choisit les prises, cale la voix, synthétise la musique (aucun droit d'auteur) et écrit
   public/aiprod/mix.mp3 + src/aiprod/timeline.json (tout le film se cale dessus).
Usage : /root/cbx/bin/python scripts/aiprod_montage.py dossier_prises prises.json
prises.json = {"v01": ["v01_0", "texte affiché en sous-titre"], ...} dans l'ordre du film."""
import json, os, subprocess, sys, tempfile
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt
from faster_whisper import WhisperModel

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SR, FPS = 48000, 30
src, prises = sys.argv[1], json.load(open(sys.argv[2], encoding='utf-8'))
MIN = {'v05': 4.1, 'v05b': 4.3, 'v06': 4.2, 'v08': 6.2, 'v09': 4.4, 'v10b': 4.3, 'w3a': 4.6, 'w3b': 5.6, 'wvb': 3.0, 'v10d': 4.8, 'v10e': 3.2}   # durée mini de la scène (s)
GAP = {'v02': .6, 'v03': .75, 'v10d': .5, 'v11': .5, 'wva': .5}
whisper = WhisperModel('small', device='cpu', compute_type='int8')

def voix(nom, tempo=1.):
    tmp = tempfile.mktemp('.wav')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f'{src}/{nom}.wav', '-af',
        'silenceremove=start_periods=1:start_threshold=-42dB,areverse,silenceremove=start_periods=1:start_threshold=-42dB,areverse,'
        f'atempo={tempo},highpass=f=75,equalizer=f=3200:t=q:w=1.2:g=2.5,acompressor=threshold=-20dB:ratio=3:attack=6:release=120,loudnorm=I=-16:TP=-2:LRA=7',
        '-ar', str(SR), '-ac', '1', tmp], check=True)
    return tmp, wavfile.read(tmp)[1].astype(np.float64) / 32768

t, lignes, pistes = 0.3, {}, []
for id_, (nom, texte, *tempo) in prises.items():
    p, a = voix(nom, 1.08 * (tempo[0] if tempo else 1)); dur = len(a) / SR
    w = [x for s in whisper.transcribe(p, language='fr', word_timestamps=True)[0] for x in s.words]
    # position (en part de caractères) -> temps, d'après les mots entendus
    ncar = lambda s: sum(c.isalnum() for c in s); tot = max(1, sum(ncar(x.word) for x in w)); xs, ys, c = [0], [w[0].start], 0
    for x in w:
        xs.append(c / tot + 1e-6); ys.append(x.start); c += ncar(x.word)
    xs.append(1); ys.append(w[-1].end)
    mots, c, tt = [], 0, sum(ncar(m) for m in texte.split())
    for m in texte.split():
        if ncar(m) == 0 and mots: mots[-1]['w'] += '\u00a0' + m; continue
        mots.append({'w': m, 't': round((t + float(np.interp(c / tt, xs, ys))) * FPS)}); c += ncar(m)
    lignes[id_] = {'from': round(t * FPS), 'dur': round(dur * FPS), 'mots': mots}
    pistes.append((t, a)); t += max(dur + GAP.get(id_, .3), MIN.get(id_, 0))
DUR = t + 2.6
json.dump({'total': round(DUR * FPS), 'lignes': lignes}, open(f'{ROOT}/src/aiprod/timeline.json', 'w'), ensure_ascii=False, indent=1)

N = int(DUR * SR); V = np.zeros(N)
for s, a in pistes: i = int(s * SR); V[i:i + len(a)] += a[:N - i]

# ---------- musique ----------
M = np.zeros((N, 2)); rng = np.random.default_rng(3)
flt = lambda x, k, f: sosfilt(butter(2, f, btype=k, fs=SR, output='sos'), x)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
ts = lambda d: np.arange(int(SR * d)) / SR
def add(s, at, g=1., pan=0.):
    i = int(at * SR)
    if i < 0 or i >= N: return
    s = s[:N - i]; M[i:i + len(s), 0] += s * g * (1 - max(0, pan)); M[i:i + len(s), 1] += s * g * (1 + min(0, pan))
def kick(): x = ts(.3); return np.sin(2 * np.pi * (46 * x + 80 * (1 - np.exp(-x * 30)) / 30)) * np.exp(-x * 10)
def clap(): x = ts(.16); return flt(rng.standard_normal(len(x)), 'band', [1000, 5000]) * np.exp(-x * 28)
def hat(): x = ts(.05); return flt(rng.standard_normal(len(x)), 'high', 7500) * np.exp(-x * 90)
def tic(h): x = ts(.05); return np.sin(2 * np.pi * h * x) * np.exp(-x * 110)
def pluck(m, d=.4): x = ts(d); return flt(sum(np.sin(2 * np.pi * hz(m) * k * x) / k ** 1.3 for k in (1, 2, 3, 4)), 'low', 3200) * np.exp(-x * 9) * np.minimum(1, x * 500)
def basse(m, d=.36): x = ts(d); return flt(np.tanh(1.6 * np.sin(2 * np.pi * hz(m) * x) + .3 * np.sin(4 * np.pi * hz(m) * x)), 'low', 700) * np.minimum(1, x * 200) * np.minimum(1, (d - x) * 25)
def nappe(ms, d): x = ts(d); return flt(sum(np.sin(2 * np.pi * hz(m) * x * (1 + e)) for m in ms for e in (-.003, 0, .003)), 'low', 1500) * np.minimum(1, x / .4) * np.minimum(1, (d - x) / .5) / (3 * len(ms))
def souffle(d=.45): x = ts(d); return flt(rng.standard_normal(len(x)), 'band', [700, 4200]) * (x / d) ** 2.5
def boom(): x = ts(1.2); return np.sin(2 * np.pi * (36 * x + 60 * (1 - np.exp(-x * 14)) / 14)) * np.exp(-x * 3)
def cloche(m): x = ts(1.1); return (np.sin(2 * np.pi * hz(m) * x) + .4 * np.sin(4 * np.pi * hz(m) * x)) * np.exp(-x * 5)
S = {k: (v['from'] - 6) / FPS for k, v in lignes.items()}
dit = lambda l, mot: next(m['t'] for m in lignes[l]['mots'] if mot in m['w'].lower()) / FPS
# 1. les heures perdues : une horloge, une nappe sombre
k = 0
while .1 + k * .5 < S['v03'] - .1: add(tic(1900 if k % 2 else 2500), .1 + k * .5, .3, (k % 2 - .5) * .5); k += 1
add(boom(), .02, .7); add(nappe([45, 52, 57, 60], S['v03']), 0, .55)
for m in ('recopier', 'relancer', 'chercher'): add(pluck(57), dit('v01', m), .35)
a0, a1 = lignes['v02']['from'] / FPS, dit('v02', 'cinq') + .5
for j in range(40): add(tic(900 + j * 45), a0 + (a1 - a0) * j / 40, .2, (j % 3 - 1) * .5)
add(boom(), a1, .7); add(boom(), dit('v02', 'trois'), .6)
# 2. bascule
add(souffle(.9), S['v03'] - .9 + .15, .5); add(boom(), S['v03'] + .15, .8); add(nappe([53, 57, 60, 64, 69], S['v04'] - S['v03'] + .3), S['v03'] + .1, .6)
for j, m in enumerate((69, 72, 76, 81)): add(pluck(m, .8), S['v03'] + .5 + j * .13, .35, (j % 2 - .5) * .6)
# 3. le rythme, des services jusqu'aux métiers, puis montée
B = 60 / 112; CH = [(41, [57, 60, 64, 65]), (43, [59, 62, 67, 71]), (45, [57, 60, 64, 67]), (36, [55, 60, 64, 67])]
g0, g1 = S['v04'] + .2, S['v12']; nb = int((g1 - g0) / B)
for b in range(nb):
    x = g0 + b * B; r, ns = CH[(b // 4) % 4]; calme = S['v10e'] <= x < S['v11'] + 1.0
    if not calme:
        add(kick(), x, .75)
        if b % 2: add(clap(), x, .22)
        add(basse(r), x, .42); add(basse(r, .18), x + B * .75, .28)
    add(hat(), x + B / 2, .13, .3); add(hat(), x + B * .75, .06, -.3)
    if b % 4 == 0: add(nappe(ns, B * 4.2), x, .42)
    for j in range(4): add(pluck(ns[(b + j * 3) % 4] + 12, .25), x + j * B / 4, .1, (j % 2 - .5) * .8)
# 4. chaque scène : un souffle puis l'assemblage des blocs
for l in ('v04', 'v05', 'v05b', 'v06', 'v07', 'v08', 'v09', 'v10a', 'v10b', 'w3a', 'v10d', 'v10e', 'wva'):
    add(souffle(.4), S[l] - .15, .32); add(boom(), S[l] + .75, .32)
    for j in range(7): add(tic(1400 + 160 * j), S[l] + .3 + j * .06, .1, (j % 3 - 1) * .6)
for l in ('v04', 'v10a', 'v10b', 'v10d'): add(cloche(84), (lignes[l]['from'] + lignes[l]['dur'] - 18) / FPS, .2)
for m in ('devis', 'factures', 'rappels', 'seul'): add(cloche(79), dit('v07', m), .16)
for j in range(24): add(pluck(57 + [0, 3, 5, 7, 10][j % 5] + 12 * (j // 5 % 3), .3), S['v11'] + .6 + j * .11, .13, (j % 2 - .5) * .6)
for j in range(12): add(pluck([57, 60, 64, 69][j % 4] + 12 * (j // 4), .7), S['w3b'] + .2 + j * .2, .16, (j % 2 - .5) * .7)   # la visite
add(souffle(.7), S['w3b'] - .5, .35)
# 5. fin
add(souffle(.9), S['v12'] - .9 + .1, .5); add(boom(), S['v12'] + .1, .9)
reste = DUR - S['v12'] - .1; add(nappe([41, 53, 57, 60, 64, 69], reste), S['v12'] + .1, .75)
for b in range(int(reste / B) - 3): add(kick(), S['v12'] + .1 + b * B, .4); add(hat(), S['v12'] + .1 + (b + .5) * B, .1)
for j, m in enumerate((69, 72, 76, 81, 84)): add(pluck(m, .9), S['v12'] + .8 + j * .12, .3, (j % 2 - .5) * .6)
add(cloche(88), dit('v12', 'écrivez'), .3)
M /= np.percentile(np.abs(M), 99.8); M = np.tanh(M) * .5
# la musique s'efface sous la voix
env = np.convolve(np.abs(V), np.ones(4800) / 4800, 'same'); env = np.clip(env / .035, 0, 1); env = np.convolve(env, np.ones(7200) / 7200, 'same')
mix = M * (1 - .68 * env)[:, None] + V[:, None] * 1.0
mix *= np.minimum(1, np.arange(N)[::-1] / SR / .9)[:, None]
os.makedirs(f'{ROOT}/public/aiprod', exist_ok=True); brut = tempfile.mktemp('.wav')
wavfile.write(brut, SR, (np.clip(mix / max(1, np.abs(mix).max()), -1, 1) * 32767).astype(np.int16))
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', brut, '-af', 'loudnorm=I=-14:TP=-1.2:LRA=9', '-ar', str(SR), '-b:a', '256k', f'{ROOT}/public/aiprod/mix.mp3'], check=True)
print(round(DUR, 1), 's', {k: v['from'] for k, v in lignes.items()})
