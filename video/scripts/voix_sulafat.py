"""Voix off Gemini « Sulafat » (la voix choisie par le patron) : une seule demande pour tout le texte, puis découpe sur les silences.
Le code fid_tts_key est lu sur l'entrée standard, jamais écrit : python3 scripts/voix_sulafat.py lignes.json dossier [fr|he]"""
import json, subprocess, sys, wave, os
import numpy as np
key = sys.stdin.readline().strip(); L = json.load(open(sys.argv[1], encoding='utf-8')); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
P = {"fr": "Lis ces phrases comme une pub moderne : voix chaleureuse, souriante, sûre d'elle, rythme vif et naturel. Fais une longue pause de deux secondes entre chaque paragraphe :\n\n",
     "he": "קרא את המשפטים האלה כמו פרסומת מודרנית: קול חם, מחייך ובטוח בעצמו, קצב זריז וטבעי. עשה הפסקה ארוכה של שתי שניות בין כל פסקה:\n\n"}[sys.argv[3] if len(sys.argv) > 3 else 'fr']
brut = f'{out}/_lot.wav'
body = json.dumps({"key": key, "voice": "Sulafat", "model": "gemini-2.5-flash-preview-tts", "text": P + "\n\n".join(l[1] for l in L)})
r = subprocess.run(["curl", "-s", "-m", "110", "-w", "%{http_code}", "-o", brut, "-X", "POST", "https://qwabzgmlpkazzvwhzfki.supabase.co/functions/v1/fid-tts", "-H", "Content-Type: application/json", "--data-binary", "@-"], input=body.encode(), capture_output=True); print('http', r.stdout.decode())
try: w = wave.open(brut)
except Exception: print(open(brut, 'rb').read(400).decode('utf-8', 'replace').replace(key, '***')); sys.exit(1)
sr = w.getframerate(); print('durée', w.getnframes() / sr)
