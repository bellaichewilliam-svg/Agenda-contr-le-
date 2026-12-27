"""Découpe le lot Sulafat sur ses plus longues pauses, puis repère chaque mot avec whisper -> <dossier>/<id>.wav + mots.json. python voix_decoupe.py lignes.json dossier [fr|he]"""
import json, sys, re, unicodedata
import numpy as np
from scipy.io import wavfile
from difflib import SequenceMatcher
from faster_whisper import WhisperModel
L = json.load(open(sys.argv[1], encoding='utf-8')); D = sys.argv[2]; sr, a = wavfile.read(f'{D}/_lot.wav'); a = a.astype(np.float32) / 32768
LG = sys.argv[3] if len(sys.argv) > 3 else 'fr'; n = lambda t: re.sub(r'[^a-z0-9א-ת]', '', unicodedata.normalize('NFD', t.lower()))
hop = sr // 100; env = np.array([np.abs(a[i:i + hop]).max() for i in range(0, len(a), hop)]); on = np.where(env > .012)[0]
gaps = sorted(((on[i + 1] - on[i], on[i], on[i + 1]) for i in range(len(on) - 1)), reverse=True); print('pauses', [round(g[0] / 100, 2) for g in gaps[:14]])
g = sorted(gaps[:len(L) - 1], key=lambda x: x[1]); segs = list(zip([on[0]] + [x[2] for x in g], [x[1] for x in g] + [on[-1]]))
M = WhisperModel('small', device='cpu', compute_type='int8'); sortie = {}
for l, (b, e) in zip(L, segs):
    x = a[max(0, b - 4) * hop:(e + 12) * hop]; f = f'{D}/{l[0]}.wav'; wavfile.write(f, sr, (x * 32767).astype(np.int16)); dur = len(x) / sr
    W = [w for s in M.transcribe(f, language=LG, word_timestamps=True)[0] for w in s.words]; pos, c = [], 0
    for w in W: pos.append(c); c += len(n(w.word))
    lu, dit = ''.join(n(m) for m in l[2].split()), ''.join(n(w.word) for w in W); xs, ys = [], []
    for k in SequenceMatcher(None, lu, dit, autojunk=False).get_matching_blocks():
        if k.size: xs += [k.a, k.a + k.size - .01]; ys += [k.b, k.b + k.size - .01]
    mots, i = [], 0
    for m in l[2].split():
        if n(m): mots.append({'w': m, 't': round(float(np.interp(np.interp(i, xs, ys), pos + [c], [w.start for w in W] + [dur])), 2)}); i += len(n(m))
        else: mots[-1]['w'] += '\u00a0' + m
    sortie[l[0]] = {'dur': round(dur, 2), 'mots': mots}; print(l[0], round(dur, 2), round(SequenceMatcher(None, lu, dit).ratio(), 2), '|', ''.join(w.word for w in W), '|', ' '.join(str(m['t']) for m in mots))
json.dump(sortie, open(f'{D}/mots.json', 'w'), ensure_ascii=False, indent=1)
