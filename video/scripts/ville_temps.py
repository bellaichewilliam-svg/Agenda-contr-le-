"""Minutage du film « ville » : aiprod2/voix*/mots.json -> src/ville/timeline*.json (tout s'y cale : 3D, textes, son). python ville_temps.py [he]
Les scènes démarrent aux mêmes secondes dans les deux langues ; « reperes » donne l'instant de chaque mot clé, nommé comme en français."""
import json, os, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); HE = sys.argv[1:] == ['he']; SUF = '_he' if HE else ''; M = json.load(open(f'{R}/aiprod2/voix{SUF}/mots.json'))
D = dict(a01=.5, a02=5.0, a03=10.5, a04=16.0, a05=21.2, a06=25.8, a07=32.8, a08=37.4, a09=41.4, a10=47.6); FIN = 54.0
REP = {'a02': {'site': 'אתר', 'vidéos': 'וסרטונים'}, 'a03': {'construit': 'נבנה', 'crm': 'CRM'}, 'a04': {'devis': 'הצעות', 'factures': 'חשבוניות', 'rappels': 'תזכורות'}, 'a05': {'développe': 'נפתח'}, 'a06': {'plan': 'התוכנית', 'maquette': 'להדמיה', 'visite': 'מסייר'},
       'a07': {'chiffres': 'המספרים', 'tableau': 'הדשבורד'}, 'a08': {'forme': 'נלמד'}, 'a09': {'plus': 'יותר', 'voilà': 'ככה', 'rentable': 'משתלמת'}, 'a10': {'écrivez': 'כתבו'}} if HE else {}
L = {}
for (k, d), e in zip(D.items(), list(D.values())[1:] + [FIN]):
    v = max(1, M[k]['dur'] / (e - d - .45)); mots = [{'w': m['w'], 't': round(d + m['t'] / v, 2)} for m in M[k]['mots']]   # vitesse : une phrase trop longue est à peine resserrée
    L[k] = {'de': d, 'dur': round(M[k]['dur'] / v, 2), 'vitesse': round(v, 3), 'mots': mots, 'reperes': {f: next(m['t'] for m in mots if h in m['w']) for f, h in REP.get(k, {}).items()}}; print(k, d, '->', round(d + L[k]['dur'], 2), 'vitesse', L[k]['vitesse'], L[k]['reperes'])
os.makedirs(f'{R}/src/ville', exist_ok=True); json.dump({'fin': FIN, 'lignes': L}, open(f'{R}/src/ville/timeline{SUF}.json', 'w'), ensure_ascii=False, indent=1)
