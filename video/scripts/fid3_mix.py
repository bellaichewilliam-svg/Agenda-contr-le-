"""Son de « Fidelite3 » (vidéo carte fidélité v3) : musique synthétisée + bruitages calés sur les scènes + voix Gemini (Sulafat).
Minutage commun avec la vidéo : src/fid3.json. Voix : public/fidelite-voix/gemini/<fr|he><n>.wav.
python3 scripts/fid3_mix.py  ->  public/fid3-mix-fr.wav et fid3-mix-he.wav
"""
import json, os, sys, subprocess, wave
import numpy as np
from scipy.signal import resample_poly, butter, sosfilt, fftconvolve
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fidelite_music import whoosh, impact, riser, sparkle, click, stamp, notif_chime, kick, clap, hat, bass, stab, pad, IR_L, IR_R, SR, BEAT

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = json.load(open(os.path.join(ROOT, "src", "fid3.json")))
FPS, END = T["fps"], T["frames"]
DUR = END / FPS + 0.5
N = int(SR * DUR)
S = {s["id"]: s["from"] for s in T["scenes"]}
f2t = lambda f: f / FPS

def music():
    M = np.zeros((2, N))
    def add(sig, t, g=1.0, pan=0.0):
        i = int(t * SR)
        if i < 0 or i >= N: return
        x = sig[: N - i] * g; M[0, i:i + len(x)] += x * (1 - max(0, pan)); M[1, i:i + len(x)] += x * (1 + min(0, pan))
    chords = [[53, 57, 60, 64], [50, 53, 57, 60], [46, 50, 53, 57], [48, 52, 55, 58]]; roots = [41, 38, 34, 36]
    bar = BEAT * 4; t = 0.0; k = 0
    calm = [(f2t(S["auto"]), f2t(S["promo"])), (f2t(S["end"]) + 3.5, DUR)]
    while t < DUR - 0.2:
        ci = k % 4; intro = t < f2t(S["phone"]); soft = any(a <= t < b for a, b in calm)
        add(pad(chords[ci], bar), t, 1.0)
        for b in range(4):
            tb = t + b * BEAT
            if tb >= DUR: break
            if not intro: add(kick(), tb, 0.5 if soft else 0.9)
            if not intro and not soft and b in (1, 3): add(clap(), tb, 0.45)
            add(hat(), tb, 0.3, 0.25)
            if not intro:
                add(hat(open_=True), tb + BEAT / 2, 0.22 if soft else 0.4, -0.2)
                add(bass(roots[ci], BEAT * 0.45), tb + BEAT / 2, 0.75)
                if not soft: add(stab(chords[ci]), tb + BEAT / 2, 0.85, 0.15 if b % 2 else -0.15)
        t += bar; k += 1
    return M

def sfx():
    X = np.zeros((2, N))
    def add(sig, frame, g=1.0, pan=0.0):
        i = int(f2t(frame) * SR)
        if i < 0 or i >= N: return
        x = sig[: N - i] * g; X[0, i:i + len(x)] += x * (1 - max(0, pan)); X[1, i:i + len(x)] += x * (1 + min(0, pan))
    for sc in T["scenes"][1:]: add(whoosh(0.5), sc["from"] - 6, 0.45)
    add(riser(3.2), 2, 0.3)
    for i in range(3): add(stamp(), 18 + i * 16, 0.85 - i * 0.1, (-0.2, 0.2, 0)[i])
    add(impact(1.2, 50), S["phone"], 0.5)
    add(click(4200), S["scan"] + 40, 0.6); add(sparkle(), S["scan"] + 70, 0.5)
    add(sparkle(1.4, 2600, 11, 5), S["join"] + 250, 0.55)
    add(click(2400), S["stamp"] + 120, 0.6); add(stamp(), S["stamp"] + 125, 0.8); add(notif_chime(88), S["stamp"] + 140, 0.55)
    add(click(3000), S["menuwifi"] + 108, 0.4)
    add(click(2600), S["ideas"] + 150, 0.5)
    for i in range(4): add(click((3600, 2800)[i % 2]), S["sudoku"] + 40 + i * 18, 0.35)
    for i in range(4): add(notif_chime(86 + (i % 2) * 3), S["auto"] + 6 + i * 75, 0.55)
    for i in range(9): add(notif_chime(91 + (i % 2) * 2) * 0.7, S["promo"] + 24 + i * 4, 0.3 - i * 0.02, -0.4 + 0.1 * i)
    add(sparkle(0.9, 3200, 7, 9), S["socials"] + 70, 0.45)
    for i in range(4): add(whoosh(0.3, 900, 7000), S["colors"] + i * 34, 0.35, (-0.3, 0.3)[i % 2])
    for i in range(4): add(whoosh(0.22, 1200, 8000), S["regulars"] + 10 + i * 7, 0.28, 0.3)
    for i in range(4): add(click(3000 + i * 300), S["more"] + 4 + i * 9, 0.4)
    add(impact(1.8, 44), S["end"], 0.7); add(sparkle(1.4, 2400, 11, 5), S["end"] + 60, 0.5)
    return X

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

M = verb(music(), 0.85); X = verb(sfx(), 0.4)
for lang in ("fr", "he"):
    V = voices(lang)
    env = (np.abs(V).max(0) > 0.02).astype(np.float32); k = np.ones(int(0.35 * SR)) / int(0.35 * SR)
    env = np.clip(np.convolve(env, k, mode="same") * 3, 0, 1)
    mix = M * (1 - 0.62 * env) * 0.75 + X * (1 - 0.3 * env) + V
    t = np.arange(N) / SR; mix *= np.minimum(1, t / 0.3) * np.clip((DUR - 0.3 - t) / 1.6, 0, 1)
    mix = np.tanh(mix / (np.abs(mix).max() / 1.3)) * 0.9 / np.tanh(1.3)
    with wave.open(os.path.join(ROOT, "public", f"fid3-mix-{lang}.wav"), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(mix.T, -1, 1) * 32767).astype(np.int16).tobytes())
    print("ok", lang)
