"""Musique moderne de « Fidelite3 » (patron, 29/11 : « la musique fait vieillot ») — tout synthétisé, sans droits.
Style pub actuelle (house / future pop, 120 BPM) : kick rond et sec, accords « supersaw » filtrés qui pompent au rythme
du kick (sidechain), basse sub, petite mélodie pluck en écho, claps et charleston groovés, montées et chutes.
Arrangement suivant les scènes (src/fid3.json) : intro filtrée, « drop » quand le téléphone arrive, accalmie sur l'écran
verrouillé, reprise, final ouvert sur la carte de fin.
Utilisé par scripts/fid3_mix.py (fonction build_music).
"""
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

SR = 44100
BPM = 120
BEAT = 60 / BPM
rng = np.random.default_rng(7)


def ts(d):
    return np.arange(int(SR * d)) / SR


def lp(x, f, o=2):
    return sosfilt(butter(o, min(f, SR / 2 - 100), "lowpass", fs=SR, output="sos"), x)


def hp(x, f, o=2):
    return sosfilt(butter(o, f, "highpass", fs=SR, output="sos"), x)


def bp(x, lo, hi, o=2):
    return sosfilt(butter(o, [lo, hi], "bandpass", fs=SR, output="sos"), x)


def hz(m):
    return 440 * 2 ** ((m - 69) / 12)


def saw(f, t, ph=0.0):
    return 2 * ((f * t + ph) % 1) - 1


# ---------- Instruments ----------
def kick():
    t = ts(0.45)
    f = 45 + 110 * np.exp(-t * 32)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7.5)
    click = hp(rng.standard_normal(len(t)), 2500) * np.exp(-t * 260) * 0.35
    return np.tanh((body + click) * 1.6) * 0.9


def clap():
    t = ts(0.35)
    n = rng.standard_normal(len(t))
    env = np.zeros_like(t)
    for d in (0.0, 0.009, 0.019):
        env += np.exp(-np.clip(t - d, 0, None) * 60) * (t >= d)
    env += 0.5 * np.exp(-t * 14)
    return bp(n, 900, 5200) * env * 0.5


def snap():
    t = ts(0.12)
    return bp(rng.standard_normal(len(t)), 1800, 7000) * np.exp(-t * 70) * 0.35


def hat(open_=False):
    t = ts(0.26 if open_ else 0.05)
    return hp(rng.standard_normal(len(t)), 8000) * np.exp(-t * (16 if open_ else 95)) * 0.28


def sub(m, d):
    t = ts(d)
    f = hz(m)
    s = np.sin(2 * np.pi * f * t) + 0.25 * np.sin(4 * np.pi * f * t)
    env = np.minimum(1, t / 0.008) * np.minimum(1, (d - t) / 0.04)
    return np.tanh(s * 1.4) * env * 0.55


def supersaw(notes, d, cutoff=2600):
    t = ts(d)
    out = np.zeros_like(t)
    for m in notes:
        for k, det in enumerate((-0.012, -0.007, -0.003, 0.0, 0.003, 0.007, 0.012)):
            out += saw(hz(m) * (1 + det), t, ph=(k * 0.137) % 1)
    out /= len(notes) * 7
    env = np.minimum(1, t / 0.02) * np.minimum(1, (d - t) / 0.05)
    return lp(out, cutoff, 2) * env


def pluck(m, d=0.32):
    t = ts(d)
    s = saw(hz(m), t) * 0.6 + saw(hz(m) * 2.003, t) * 0.25
    # filtre qui se referme vite (attaque brillante, queue ronde)
    seg, out = 256, np.zeros_like(t)
    for i in range(0, len(t), seg):
        c = 600 + 5200 * np.exp(-(i / SR) * 22)
        out[i:i + seg] = lp(s[i:i + seg + 32], c, 1)[:len(out[i:i + seg])]
    return out * np.exp(-t * 9) * 0.5


def riser(d):
    t = ts(d)
    n = rng.standard_normal(len(t))
    seg, out = 512, np.zeros_like(t)
    for i in range(0, len(t), seg):
        c = 500 + 9000 * (i / len(t)) ** 2
        out[i:i + seg] = bp(n[i:i + seg + 64], c * 0.7, min(18000, c * 1.4), 1)[:len(out[i:i + seg])]
    return out * (t / d) ** 2 * 0.35


def downlifter(d=1.2):
    t = ts(d)
    f = 1200 * np.exp(-t * 3) + 60
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.3 + lp(rng.standard_normal(len(t)), 3000) * 0.15) * np.exp(-t * 2.5)


def ir(seconds=1.8, decay=3.0, seed=1):
    r = np.random.default_rng(seed)
    t = ts(seconds)
    return lp(r.standard_normal(len(t)) * np.exp(-t * decay), 6500) * 0.05


IRL, IRR = ir(seed=11), ir(seed=12)


# ---------- Morceau ----------
def build_music(dur, sections):
    """sections : liste de (début s, fin s, type) avec type parmi intro, drop, calm, end."""
    N = int(SR * dur)
    D = np.zeros((2, N))   # batterie
    B = np.zeros(N)        # basse
    C = np.zeros((2, N))   # accords
    P = np.zeros((2, N))   # pluck
    FX = np.zeros((2, N))

    def put(bus, sig, t, g=1.0, pan=0.0):
        i = int(t * SR)
        if i < 0 or i >= N:
            return
        x = sig[: N - i] * g
        if bus.ndim == 1:
            bus[i:i + len(x)] += x
        else:
            bus[0, i:i + len(x)] += x * (1 - max(0, pan))
            bus[1, i:i + len(x)] += x * (1 + min(0, pan))

    def kind(t):
        for a, b, k in sections:
            if a <= t < b:
                return k
        return "drop"

    # Am – F – C – G (vi IV I V), une mesure chacun
    prog = [([57, 60, 64, 69], 45), ([53, 57, 60, 65], 41), ([55, 60, 64, 67], 48), ([55, 59, 62, 67], 43)]
    motif = [76, 72, 74, 72, 69, 72, 74, 76]
    bar = BEAT * 4
    kicks = []
    t, k = 0.0, 0
    while t < dur:
        notes, root = prog[k % 4]
        kd = kind(t)
        cut = 900 + 1700 * min(1, t / 3.5) if kd == "intro" else (1600 if kd == "calm" else 3000)
        put(C, supersaw(notes, bar, cut), t, 1.0, 0.0)
        put(C, supersaw([n + 12 for n in notes[:2]], bar, cut * 0.8), t, 0.35, 0.3)
        for b in range(4):
            tb = t + b * BEAT
            if tb >= dur:
                break
            if kd in ("drop", "end"):
                put(D, kick(), tb, 1.0)
                kicks.append(tb)
                if b in (1, 3):
                    put(D, clap(), tb, 0.8)
                put(B, sub(root, BEAT * 0.42), tb + BEAT * 0.5, 1.0)
                put(B, sub(root, BEAT * 0.2), tb + BEAT * 0.75, 0.7)
            elif kd == "calm":
                if b == 0:
                    put(B, sub(root, bar * 0.9), tb, 0.6)
                if b in (1, 3):
                    put(D, snap(), tb, 0.7, 0.1)
            # charleston : doubles croches avec groove
            for s16 in range(4):
                th = tb + s16 * BEAT / 4 + (0.012 if s16 % 2 else 0)
                vel = (0.55, 0.22, 0.38, 0.22)[s16] * (0.6 if kd in ("intro", "calm") else 1.0)
                put(D, hat(), th, vel, 0.3)
            if kd in ("drop", "end"):
                put(D, hat(True), tb + BEAT / 2, 0.45, -0.25)
            # pluck : motif sur les croches, une mesure sur deux pendant le drop, toujours pendant le calme
            if kd in ("calm", "end") or (kd == "drop" and k % 2 == 1):
                for e in range(2):
                    m = motif[(b * 2 + e + k * 3) % 8]
                    put(P, pluck(m), tb + e * BEAT / 2, 0.75 if kd != "calm" else 0.6, (-0.35, 0.35)[e])
        t += bar
        k += 1

    # écho stéréo du pluck (croche pointée)
    dl = int(SR * BEAT * 0.75)
    P2 = np.zeros_like(P)
    P2[0, dl:] = P[1, :-dl] * 0.45
    P2[1, dl:] = P[0, :-dl] * 0.45
    P = P + P2

    # sidechain : tout (sauf la batterie) baisse à chaque kick et remonte en 0,22 s
    sc = np.ones(N)
    tt = ts(0.3)
    curve = 1 - 0.78 * np.exp(-tt / 0.07)
    for kt in kicks:
        i = int(kt * SR)
        seg = curve[: N - i]
        sc[i:i + len(seg)] = np.minimum(sc[i:i + len(seg)], seg)

    # montées / chutes aux changements de section
    for a, b, kd in sections:
        if kd in ("drop", "end") and a > 1:
            put(FX, riser(2.0), a - 2.0, 1.0)
        if kd == "calm":
            put(FX, downlifter(), a, 0.8)

    def verb(x, wet):
        return x + wet * np.stack([fftconvolve(x[0], IRL)[:N], fftconvolve(x[1], IRR)[:N]])

    Cs = verb(C, 0.6) * sc
    Ps = verb(P, 0.5) * sc
    Bs = np.vstack([B, B]) * sc
    Ds = verb(D, 0.18)
    mix = Ds * 0.95 + Bs * 0.9 + Cs * 0.55 + Ps * 0.5 + verb(FX, 0.5)
    mix = hp(mix[0], 28), hp(mix[1], 28)
    return np.stack(mix)
