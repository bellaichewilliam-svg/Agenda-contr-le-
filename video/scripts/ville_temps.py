"""Minutage du film « ville » : aiprod2/voix/mots.json -> src/ville/timeline.json (tout s'y cale : 3D, textes, son)."""
import json, os
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); M = json.load(open(f'{R}/aiprod2/voix/mots.json'))
D = dict(a01=.5, a02=5.0, a03=10.5, a04=16.0, a05=21.2, a06=25.8, a07=32.8, a08=37.4, a09=41.4, a10=47.6); FIN = 54.0
L = {k: {'de': d, 'dur': M[k]['dur'], 'mots': [{'w': m['w'], 't': round(d + m['t'], 2)} for m in M[k]['mots']]} for k, d in D.items()}
os.makedirs(f'{R}/src/ville', exist_ok=True); json.dump({'fin': FIN, 'lignes': L}, open(f'{R}/src/ville/timeline.json', 'w'), ensure_ascii=False, indent=1)
for (k, d), e in zip(D.items(), list(D.values())[1:] + [FIN]): print(k, d, '->', round(d + M[k]['dur'], 2), 'marge', round(e - d - M[k]['dur'], 2))
