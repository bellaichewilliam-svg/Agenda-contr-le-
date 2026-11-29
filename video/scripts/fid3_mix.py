"""Son et minutage de « Fidelite3 » (vidéo carte fidélité v3), une version par commerce (patron, 29/11) :
lila (onglerie Studio Lila), resto (Trattoria), barber (Barber Shop).
1) Minutage calé sur la voix : chaque scène dure le temps de ses phrases (+ un minimum pour les images), sans trou
   -> src/fid3-<marque>.json (lu par src/Fidelite3.tsx).
2) Musique moderne (scripts/fid3_music.py) + bruitages + voix Gemini (Sulafat) -> public/fid3-mix-<marque>-<fr|he>.wav
python3 scripts/fid3_mix.py [lila|resto|barber ...]
Les clips filmés (public/fid3/<clip>-<marque>-<langue>.mp4, 60 i/s) sont lus à vitesse douce (0,8 à 1,45) : fini les saccades.
Une phrase pas encore générée est estimée d'après sa longueur (le minutage se recalcule tout seul quand elle arrive).
"""
import json, os, sys, wave
import numpy as np
from scipy.signal import resample_poly, butter, sosfilt, fftconvolve
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fidelite_music import whoosh, impact, sparkle, click, stamp, notif_chime, IR_L, IR_R
from fid3_music import build_music, SR

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FPS = 30
GAP = 7            # images entre deux phrases
OV = 10            # chevauchement (fondu enchaîné) entre deux scènes
LINES = {l["id"]: l["text"] for l in json.load(open(os.path.join(ROOT, "public", "fidelite-voix", "lignes.json"), encoding="utf-8"))}
# extrait utile de chaque clip filmé [début, fin] en secondes (repéré sur les planches de contact)
CLIP = {"open": (1.9, 4.5), "join": (0.7, 10.8), "stamp": (1.6, 6.4), "menu": (1.2, 4.2), "wifi": (1.6, 4.7), "ideas": (2.0, 6.7),
        "sudoku": (2.2, 5.9), "socials": (1.4, 4.4), "book": (1.4, 12.2)}

def scenes_for(brand):
    book = ("book", ["22", "23"], 280, "book") if brand == "resto" else ("book", ["22"], 270, "book")
    return [("hook", ["01", "02"], 200, None), ("scan", ["03"], 96, "open"), ("join", ["15", "20"], 200, "join"), ("wallet", ["04"], 110, None),
      ("stamp", ["06"], 120, "stamp"), ("menuwifi", ["16"], 150, None), ("ideas", ["17"], 100, "ideas"), ("sudoku", ["18"], 90, "sudoku"), book,
      ("auto", [{"lila": "24", "barber": "25"}.get(brand, "07"), "08", "09", "10"], 200, None), ("promo", ["11"], 130, None), ("socials", ["19"], 96, "socials"), ("trades", ["21"], 150, None),
      ("colors", ["05"], 128, None), ("regulars", ["12"], 90, None), ("more", ["13"], 130, None), ("end", ["14"], 200, None)]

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

def vlen(lang, n):
    p = gem(lang, n)
    if os.path.exists(p): return tighten(trim(read(p))).shape[1] / SR
    return len(LINES.get(lang + n, "")) / (15.5 if lang == "fr" else 10.5) + 0.3   # estimation

def verb_with(bus, wet, N):
    return bus + wet * np.stack([fftconvolve(bus[0], IR_L)[:N], fftconvolve(bus[1], IR_R)[:N]])

def build(brand):
    # ---- 1) minutage (la plus longue des deux langues : même montage FR / HE) ----
    scenes, voices, f = [], [], 0
    for sid, vs, mn, clip in scenes_for(brand):
        cur, cues = 8 if sid != "hook" else 10, []
        for n in vs:
            d = max(vlen("fr", n), vlen("he", n))
            cues.append(cur); voices.append({"n": n, "at": f + cur}); cur += int(round(d * FPS)) + GAP
        dur = max(mn, cur + 8)
        sc = {"id": sid, "from": f, "dur": dur, "cues": cues}
        if sid == "hook":   # les trois mots « perdue, oubliée, jetée » dans la 1re phrase
            d1 = cues[1] - cues[0]
            sc["words"] = [cues[0] + int(d1 * k) for k in (0.47, 0.62, 0.8)]
        if clip:
            a, b = CLIP[clip]; show = (dur + OV) / FPS
            rate = max(0.8, min(1.45, (b - a) / show))
            sc["rate"] = round(rate, 3); sc["clipFrom"] = round(max(a, b - rate * show), 2)
        scenes.append(sc); f += dur
    END = f + OV
    T = {"fps": FPS, "frames": END, "ov": OV, "scenes": scenes, "voices": voices}
    json.dump(T, open(os.path.join(ROOT, "src", f"fid3-{brand}.json"), "w"), indent=1)
    print(brand, "durée", round(END / FPS, 1), "s ;", " ".join(f"{s['id']}={s['dur']}" for s in scenes))

    DUR = END / FPS + 0.4
    N = int(SR * DUR)
    S = {s["id"]: s for s in scenes}
    st = lambda sid, rel=0: (S[sid]["from"] + rel) / FPS

    X = np.zeros((2, N))
    def add(sig, t, g=1.0, pan=0.0):
        i = int(t * SR)
        if i < 0 or i >= N: return
        x = sig[: N - i] * g; X[0, i:i + len(x)] += x * (1 - max(0, pan)); X[1, i:i + len(x)] += x * (1 + min(0, pan))
    for sc in scenes[1:]: add(whoosh(0.5, 500, 6000), sc["from"] / FPS - 0.12, 0.22)
    H = S["hook"]
    add(impact(1.0, 55), st("hook", 4), 0.35)
    for i, w in enumerate(H["words"]): add(stamp(), st("hook", w), 0.85 - i * 0.05, (-0.25, 0.25, 0)[i]); add(impact(0.5, 70 - i * 6), st("hook", w), 0.25)
    add(whoosh(0.6, 400, 7000), st("hook", H["words"][2] + 14), 0.45)
    add(impact(1.4, 46), st("hook", H["cues"][1] - 4), 0.5); add(notif_chime(88), st("hook", H["cues"][1] + 34), 0.5)
    add(click(4200), st("scan", 30), 0.5); add(sparkle(), st("scan", 46), 0.35)
    add(sparkle(1.4, 2600, 11, 5), st("join", S["join"]["dur"] - 40), 0.4)
    add(whoosh(0.4, 800, 9000), st("wallet", 10), 0.45); add(click(2400), st("wallet", 26), 0.6); add(sparkle(0.9, 3000, 7, 3), st("wallet", 44), 0.35)
    add(stamp(), st("stamp", int(S["stamp"]["dur"] * 0.6)), 0.7); add(notif_chime(88), st("stamp", int(S["stamp"]["dur"] * 0.62)), 0.5)
    for i, c in enumerate(S["auto"]["cues"]): add(notif_chime(86 + (i % 2) * 3), st("auto", c), 0.5)
    P = S["promo"]
    for i in range(14): add(click(3600 + (i % 3) * 400), st("promo", 10 + i * 2.6), 0.16)
    add(click(2200), st("promo", 52), 0.6); add(whoosh(0.45, 900, 9000), st("promo", 54), 0.45)
    for i in range(5): add(notif_chime(91 + (i % 2) * 2) * 0.8, st("promo", 62 + i * 6), 0.32 - i * 0.03, (-0.4, 0.4, -0.2, 0.2, 0)[i])
    add(sparkle(0.9, 3200, 7, 9), st("socials", 50), 0.4)
    for i in range(8): add(click((3400, 2700)[i % 2]), st("trades", 8 + i * 7), 0.3)
    cyc = S["colors"]["dur"] // 4
    for i in range(4): add(whoosh(0.3, 900, 7000), st("colors", i * cyc), 0.28, (-0.3, 0.3)[i % 2])
    for i in range(4): add(click(3000 + i * 300), st("more", 4 + i * 9), 0.32)
    add(impact(1.8, 44), st("end"), 0.55)
    for i in range(8): add(click(2600 + i * 120), st("end", 34 + i * 5), 0.3)
    add(sparkle(1.6, 2400, 11, 5), st("end", 82), 0.55)

    sections = [(0, st("hook", H["cues"][1] - 4), "intro"), (st("hook", H["cues"][1] - 4), st("auto"), "drop"), (st("auto"), st("promo"), "calm"),
                (st("promo"), st("end"), "drop"), (st("end"), DUR, "end")]
    M = build_music(DUR, sections)
    Xv = verb_with(X, 0.35, N)
    for lang in ("fr", "he"):
        V = np.zeros((2, N)); missing = []
        for x in voices:
            p = gem(lang, x["n"])
            if not os.path.exists(p): missing.append(lang + x["n"]); continue
            v = tighten(trim(read(p)))
            sos = butter(2, 70, "highpass", fs=SR, output="sos"); v = np.stack([sosfilt(sos, c) for c in v]); v = v / (np.abs(v).max() + 1e-9) * 0.85
            s0 = int(x["at"] / FPS * SR); e = min(N, s0 + v.shape[1]); V[:, s0:e] += v[:, : e - s0]
        if missing: print("  voix manquantes :", " ".join(missing))
        env = (np.abs(V).max(0) > 0.02).astype(np.float32); k = np.ones(int(0.3 * SR)) / int(0.3 * SR)
        env = np.clip(np.convolve(env, k, mode="same") * 3, 0, 1)
        mix = M * (1 - 0.5 * env) * 0.8 + Xv * (1 - 0.25 * env) + V * 1.05
        t = np.arange(N) / SR; mix *= np.minimum(1, t / 0.05) * np.clip((DUR - 0.2 - t) / 1.4, 0, 1)
        mix = np.tanh(mix / (np.abs(mix).max() / 1.35)) * 0.9 / np.tanh(1.35)
        with wave.open(os.path.join(ROOT, "public", f"fid3-mix-{brand}-{lang}.wav"), "wb") as w:
            w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(mix.T, -1, 1) * 32767).astype(np.int16).tobytes())
        print("  ok", lang)

for b in (sys.argv[1:] or ["lila", "resto", "barber"]):
    build(b)
