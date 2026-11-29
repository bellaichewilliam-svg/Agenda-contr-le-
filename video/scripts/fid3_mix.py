"""Son et minutage de « Fidelite3 » (vidéo carte fidélité v3).
1) Minutage calé sur la voix (patron, 29/11 : « trop de creux ») : chaque scène dure le temps de ses phrases (+ un minimum
   pour les images), les phrases s'enchaînent sans trou -> écrit src/fid3.json (lu par src/Fidelite3.tsx).
2) Musique moderne (scripts/fid3_music.py) + bruitages calés sur les scènes + voix Gemini (Sulafat) -> public/fid3-mix-<fr|he>.wav
python3 scripts/fid3_mix.py
Une phrase pas encore générée est estimée d'après sa longueur (le minutage se recalcule tout seul quand elle arrive).
"""
import json, os, sys, subprocess, wave
import numpy as np
from scipy.signal import resample_poly, butter, sosfilt, fftconvolve
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fidelite_music import whoosh, impact, sparkle, click, stamp, notif_chime, IR_L, IR_R
from fid3_music import build_music, SR

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FPS = 30
GAP = 7            # images entre deux phrases
LINES = {l["id"]: l["text"] for l in json.load(open(os.path.join(ROOT, "public", "fidelite-voix", "lignes.json"), encoding="utf-8"))}
# scène, phrases, durée minimale (images), extrait du clip filmé [début, fin] en secondes (vitesse calculée pour tenir dans la scène)
SCENES = [("hook", ["01"], 96, None), ("phone", ["02"], 66, None), ("scan", ["03", "15"], 150, (0.4, 7.6)), ("join", ["20"], 150, (0.5, 13.4)), ("wallet", ["04"], 120, None),
  ("stamp", ["06"], 130, (1.8, 6.9)), ("menuwifi", ["16"], 132, None), ("ideas", ["17"], 110, (1.4, 8.6)), ("sudoku", ["18"], 92, (1.4, 7.2)), ("bookrdv", ["22"], 250, (0.6, 14.6)), ("booktable", ["23"], 220, (0.6, 16.2)),
  ("auto", ["07", "08", "09", "10"], 200, None), ("promo", ["11"], 96, None), ("socials", ["19"], 104, (1.2, 6.0)), ("trades", ["21"], 150, None), ("colors", ["05"], 128, None),
  ("regulars", ["12"], 90, None), ("more", ["13"], 130, None), ("end", ["14"], 200, None)]

def gem(lang, n):
    return os.path.join(ROOT, "public", "fidelite-voix", "gemini", f"{lang}{n}.wav")
def read(path):
    with wave.open(path) as w:
        sr, ch, n = w.getframerate(), w.getnchannels(), w.getnframes()
        a = np.frombuffer(w.readframes(n), dtype=np.int16).astype(np.float32) / 32768
    a = a.reshape(-1, ch).T
    if sr != SR: a = np.stack([resample_poly(c, SR, sr) for c in a])
    return a if a.shape[0] == 2 else np.vstack([a, a])

def tighten(v, max_pause=0.14):
    hop = int(SR * 0.01); lvl = np.array([np.abs(v[:, i:i + hop]).max() for i in range(0, v.shape[1], hop)]); keep, run = [], 0
    for k, x in enumerate(lvl):
        run = run + 1 if x < 0.012 else 0
        if run * 0.01 <= max_pause: keep.append(v[:, k * hop:(k + 1) * hop])
    return np.concatenate(keep, axis=1)

def trim(v, thr=0.01):
    idx = np.where(np.abs(v).max(0) > thr)[0]
    return v[:, max(0, idx[0] - 400): idx[-1] + 2200] if len(idx) else v

def voices(lang):
    V = np.zeros((2, N)); cur = 0.0; vs = T["voices"]; missing = []
    for i, x in enumerate(vs):
        p = os.path.join(ROOT, "public", "fidelite-voix", "gemini", f"{lang}{x['n']}.wav")
        if not os.path.exists(p): missing.append(lang + x["n"]); continue
        nxt = vs[i + 1]["at"] if i + 1 < len(vs) else END - 12
        room = (nxt - x["at"]) / FPS - 0.12
        v = tighten(trim(read(p)))
        if v.shape[1] / SR > room:
            f = min(1.15, v.shape[1] / SR / room)
            tmp = p.replace(".wav", ".t3.wav"); subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", p, "-filter:a", f"atempo={f:.3f}", tmp], check=True)
            v = tighten(trim(read(tmp))); os.remove(tmp)
        sos = butter(2, 70, "highpass", fs=SR, output="sos"); v = np.stack([sosfilt(sos, c) for c in v]); v = v / (np.abs(v).max() + 1e-9) * 0.85
        start = max(x["at"] / FPS, cur + 0.12); s = int(start * SR); cur = start + v.shape[1] / SR
        e = min(N, s + v.shape[1]); V[:, s:e] += v[:, : e - s]
        if start - x["at"] / FPS > 0.4: print(f"  {lang}{x['n']} décalée de {start - x['at'] / FPS:.2f}s")
    if missing: print("  voix manquantes :", " ".join(missing))
    return V

def verb(bus, wet):
    return bus + wet * np.stack([fftconvolve(bus[0], IR_L)[:N], fftconvolve(bus[1], IR_R)[:N]])

def vlen(lang, n):
    p = gem(lang, n)
    if os.path.exists(p): return tighten(trim(read(p))).shape[1] / SR
    return len(LINES.get(lang + n, "")) / (15.5 if lang == "fr" else 10.5) + 0.3   # estimation

# ---- 1) minutage : on prend, pour chaque scène, la plus longue des deux langues (même montage FR / HE) ----
scenes, voices, f = [], [], 0
for sid, vs, mn, clip in SCENES:
    cur, cues = 6, []
    for n in vs:
        d = max(vlen("fr", n), vlen("he", n))
        cues.append(cur); voices.append({"n": n, "at": f + cur}); cur += int(round(d * FPS)) + GAP
    dur = max(mn, cur + 8)
    sc = {"id": sid, "from": f, "dur": dur, "cues": cues}
    if clip: sc["rate"] = round(max(0.85, min(2.6, (clip[1] - clip[0]) / (dur / FPS))), 3); sc["clipFrom"] = clip[0]
    scenes.append(sc); f += dur
END = f
json.dump({"fps": FPS, "frames": END, "scenes": scenes, "voices": voices}, open(os.path.join(ROOT, "src", "fid3.json"), "w"), indent=1)
print("durée", round(END / FPS, 1), "s ;", " ".join(f"{s['id']}={s['dur']}" for s in scenes))

DUR = END / FPS + 0.6
N = int(SR * DUR)
S = {s["id"]: s for s in scenes}
st = lambda sid, rel=0: (S[sid]["from"] + rel) / FPS

def sfx():
    X = np.zeros((2, N))
    def add(sig, t, g=1.0, pan=0.0):
        i = int(t * SR)
        if i < 0 or i >= N: return
        x = sig[: N - i] * g; X[0, i:i + len(x)] += x * (1 - max(0, pan)); X[1, i:i + len(x)] += x * (1 + min(0, pan))
    for sc in scenes[1:]: add(whoosh(0.45), sc["from"] / FPS - 0.2, 0.35)
    for i in range(3): add(stamp(), st("hook", 18 + i * 16), 0.75 - i * 0.1, (-0.2, 0.2, 0)[i])
    add(impact(1.2, 50), st("phone"), 0.45)
    add(click(4200), st("scan", 40), 0.5); add(sparkle(), st("scan", 70), 0.4)
    add(sparkle(1.4, 2600, 11, 5), st("join", S["join"]["dur"] - 40), 0.45)
    add(whoosh(0.4, 800, 9000), st("wallet", 10), 0.45); add(click(2400), st("wallet", 22), 0.6); add(sparkle(0.9, 3000, 7, 3), st("wallet", 40), 0.35)
    for i in range(8): add(click((3400, 2700)[i % 2]), st("trades", 8 + i * 7), 0.32)
    add(stamp(), st("stamp", int(S["stamp"]["dur"] * 0.6)), 0.7); add(notif_chime(88), st("stamp", int(S["stamp"]["dur"] * 0.62)), 0.5)
    for i, c in enumerate(S["auto"]["cues"]): add(notif_chime(86 + (i % 2) * 3), st("auto", c), 0.5)
    for i in range(9): add(notif_chime(91 + (i % 2) * 2) * 0.7, st("promo", 24 + i * 4), 0.26 - i * 0.018, -0.4 + 0.1 * i)
    add(sparkle(0.9, 3200, 7, 9), st("socials", 70), 0.4)
    cyc = S["colors"]["dur"] // 4
    for i in range(4): add(whoosh(0.3, 900, 7000), st("colors", i * cyc), 0.3, (-0.3, 0.3)[i % 2])
    for i in range(4): add(click(3000 + i * 300), st("more", 4 + i * 9), 0.35)
    add(impact(1.8, 44), st("end"), 0.55)
    for i in range(10): add(click(2600 + i * 120), st("end", 40 + i * 5), 0.3)
    add(sparkle(1.6, 2400, 11, 5), st("end", 95), 0.55)
    return X

def voices_bus(lang):
    V = np.zeros((2, N)); missing = []
    for x in voices:
        p = gem(lang, x["n"])
        if not os.path.exists(p): missing.append(lang + x["n"]); continue
        v = tighten(trim(read(p)))
        sos = butter(2, 70, "highpass", fs=SR, output="sos"); v = np.stack([sosfilt(sos, c) for c in v]); v = v / (np.abs(v).max() + 1e-9) * 0.85
        s0 = int(x["at"] / FPS * SR); e = min(N, s0 + v.shape[1]); V[:, s0:e] += v[:, : e - s0]
    if missing: print("  voix manquantes :", " ".join(missing))
    return V

sections = [(0, st("phone"), "intro"), (st("phone"), st("auto"), "drop"), (st("auto"), st("promo"), "calm"), (st("promo"), st("end"), "drop"), (st("end"), DUR, "end")]
M = build_music(DUR, sections)
X = verb(sfx(), 0.35)
for lang in ("fr", "he"):
    V = voices_bus(lang)
    env = (np.abs(V).max(0) > 0.02).astype(np.float32); k = np.ones(int(0.3 * SR)) / int(0.3 * SR)
    env = np.clip(np.convolve(env, k, mode="same") * 3, 0, 1)
    mix = M * (1 - 0.5 * env) * 0.8 + X * (1 - 0.25 * env) + V * 1.05
    t = np.arange(N) / SR; mix *= np.minimum(1, t / 0.15) * np.clip((DUR - 0.2 - t) / 1.4, 0, 1)
    mix = np.tanh(mix / (np.abs(mix).max() / 1.35)) * 0.9 / np.tanh(1.35)
    with wave.open(os.path.join(ROOT, "public", f"fid3-mix-{lang}.wav"), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(mix.T, -1, 1) * 32767).astype(np.int16).tobytes())
    print("ok", lang)
