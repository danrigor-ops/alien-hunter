#!/usr/bin/env python3
"""Alien Hunter soundtrack, composed in code (original, owned by the studio).

Renders every cue to audio/music/<name>.ogg with numpy + ffmpeg (libvorbis).
Loops are rendered with their reverb/delay tails wrapped onto the start, so they loop without a seam.
Run: python3 tools/compose.py [name ...]
"""
import os, subprocess, sys
import numpy as np

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), "..", "audio", "music")
NOTE = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
rng = np.random.default_rng(7)
NOISE = rng.uniform(-1, 1, SR * 4)

def midi(s):
    """'A4', 'C#5', 'Bb3' -> midi number."""
    n = NOTE[s[0]]
    i = 1
    while i < len(s) and s[i] in "#b":
        n += 1 if s[i] == "#" else -1
        i += 1
    return n + 12 * (int(s[i:]) + 1)

def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)

CHORD = {"": [0, 4, 7], "m": [0, 3, 7], "7": [0, 4, 7, 10], "m7": [0, 3, 7, 10], "maj7": [0, 4, 7, 11],
         "sus4": [0, 5, 7], "5": [0, 7, 12], "dim": [0, 3, 6], "add9": [0, 4, 7, 14], "m9": [0, 3, 7, 10, 14]}

def chord(name, octave=3):
    root = name[0] + ("#" if name[1:2] == "#" else "b" if name[1:2] == "b" else "")
    q = name[len(root):]
    r = midi(root + str(octave))
    return r, [r + i for i in CHORD[q]]

# ---------------------------------------------------------------- oscillators
def osc(f, n, kind="saw", cutoff=8000.0, vib=0.0, vib_rate=5.5, detune=0.0, reso=0.0):
    t = np.arange(n) / SR
    fr = f * (2 ** (detune / 1200))
    if vib:
        ramp = np.clip(t / 0.25, 0, 1)
        inst = fr * (1 + vib * ramp * np.sin(2 * np.pi * vib_rate * t))
        ph = 2 * np.pi * np.cumsum(inst) / SR
    else:
        ph = 2 * np.pi * fr * t
    if kind == "sine":
        return np.sin(ph)
    kmax = int(min(64, 17000 / fr))
    out = np.zeros(n)
    for k in range(1, kmax + 1):
        if kind == "saw":
            a = 1 / k
        elif kind == "square":
            a = 1 / k if k % 2 else 0
        elif kind == "pulse":
            a = abs(np.sin(k * np.pi * 0.25)) / k
        elif kind == "tri":
            a = (1 / k ** 2) * (1 if (k // 2) % 2 == 0 else -1) if k % 2 else 0
        else:
            a = 0
        if not a:
            continue
        x = k * fr / cutoff
        a *= 1 / np.sqrt(1 + x ** 4)
        if reso:
            a *= 1 + reso * np.exp(-((x - 1) ** 2) * 18)
        out += a * np.sin(k * ph)
    return out

def env(n, a=0.005, d=0.1, s=0.7, hold=None, r=0.1):
    """ADSR. hold = samples the key is down; the release follows."""
    hold = n if hold is None else hold
    t = np.arange(n) / SR
    e = np.where(t < a, t / max(a, 1e-6), s + (1 - s) * np.exp(-(t - a) / max(d, 1e-6)))
    ht = hold / SR
    rel = t >= ht
    if rel.any():
        lvl = e[min(hold, n - 1)] if hold < n else e[-1]
        e[rel] = lvl * np.exp(-(t[rel] - ht) / max(r, 1e-6))
    return e

def noise(n, off=0):
    off = off % (len(NOISE) - n - 1) if n < len(NOISE) - 1 else 0
    if n >= len(NOISE):
        return rng.uniform(-1, 1, n)
    return NOISE[off:off + n].copy()

def smooth(x, w):
    if w <= 1:
        return x
    c = np.cumsum(np.concatenate([[0], x]))
    y = (c[w:] - c[:-w]) / w
    return np.concatenate([y, np.full(len(x) - len(y), y[-1] if len(y) else 0)])

# ---------------------------------------------------------------- instruments
def inst_bass(f, dur, vel, p):
    n = int((dur + 0.15) * SR)
    h = int(dur * SR)
    cut = p.get("cut", 900)
    x = osc(f, n, "saw", cut, reso=p.get("reso", 0.6)) * 0.7 + osc(f / 2, n, "sine") * 0.22
    if p.get("drive"):
        x = np.tanh(x * p["drive"]) / np.tanh(p["drive"])
    return x * env(n, 0.004, p.get("dec", 0.18), p.get("sus", 0.55), h, 0.05) * vel

def inst_lead(f, dur, vel, p):
    n = int((dur + 0.3) * SR)
    h = int(dur * SR)
    x = osc(f, n, p.get("wave", "pulse"), p.get("cut", 6500), vib=p.get("vib", 0.006))
    x += 0.35 * osc(f, n, "saw", p.get("cut", 6500), detune=8)
    return x * env(n, p.get("att", 0.01), 0.25, 0.75, h, 0.12) * vel * 0.5

def inst_pad(f, dur, vel, p):
    n = int((dur + 0.9) * SR)
    h = int(dur * SR)
    cut = p.get("cut", 1800)
    x = sum(osc(f, n, "saw", cut, detune=d) for d in (-11, 0, 9)) / 3
    return x * env(n, p.get("att", 0.6), 1.0, 0.85, h, 0.8) * vel * 0.45

def inst_arp(f, dur, vel, p):
    n = int((dur + 0.12) * SR)
    x = osc(f, n, p.get("wave", "square"), p.get("cut", 4500))
    return x * env(n, 0.002, p.get("dec", 0.09), 0.0, n, 0.05) * vel * 0.4

def inst_keys(f, dur, vel, p):
    """Electric-piano-ish FM bell."""
    n = int((dur + 0.6) * SR)
    t = np.arange(n) / SR
    mi = 2.2 * np.exp(-t * 6)
    x = np.sin(2 * np.pi * f * t + mi * np.sin(2 * np.pi * f * t)) + 0.15 * np.sin(2 * np.pi * 2 * f * t)
    return x * env(n, 0.003, 0.6, 0.25, int(dur * SR), 0.35) * vel * 0.55

def inst_bell(f, dur, vel, p):
    n = int((dur + 1.4) * SR)
    t = np.arange(n) / SR
    x = np.sin(2 * np.pi * f * t + 1.4 * np.exp(-t * 3) * np.sin(2 * np.pi * f * 3.5 * t))
    return x * np.exp(-t * 2.2) * np.minimum(1, t / 0.003) * vel * 0.4

def inst_stab(f, dur, vel, p):
    n = int((dur + 0.2) * SR)
    x = osc(f, n, "saw", p.get("cut", 2200), detune=-7) + osc(f, n, "saw", p.get("cut", 2200), detune=7)
    return x * env(n, 0.003, 0.12, 0.2, int(dur * SR), 0.08) * vel * 0.35

def inst_choir(f, dur, vel, p):
    n = int((dur + 1.0) * SR)
    t = np.arange(n) / SR
    x = np.zeros(n)
    for k, a in ((1, 1), (2, 0.5), (3, 0.6), (4, 0.25), (5, 0.3), (6, 0.1)):
        for d in (-6, 6):
            x += a * np.sin(2 * np.pi * f * k * 2 ** (d / 1200) * t * (1 + 0.003 * np.sin(2 * np.pi * 4.8 * t)))
    return x / 6 * env(n, 0.5, 1.0, 0.9, int(dur * SR), 0.7) * vel * 0.5

def drum(kind, vel, off=0):
    if kind == "kick":
        n = int(0.45 * SR); t = np.arange(n) / SR
        f = 48 + 130 * np.exp(-t * 32)
        x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7)
        x[:60] += noise(60, off) * np.linspace(0.5, 0, 60)
        return np.tanh(x * 1.6) * vel
    if kind == "snare":
        n = int(0.35 * SR); t = np.arange(n) / SR
        nz = noise(n, off); nz = nz - smooth(nz, 6)
        x = nz * np.exp(-t * 16) * 0.8 + np.sin(2 * np.pi * 185 * t) * np.exp(-t * 28) * 0.6
        return x * vel
    if kind == "clap":
        n = int(0.3 * SR); t = np.arange(n) / SR
        nz = noise(n, off); nz = smooth(nz - smooth(nz, 10), 2)
        e = np.exp(-t * 20) + sum(np.where((t > d) & (t < d + 0.006), 0.8, 0) for d in (0.0, 0.011, 0.022))
        return nz * e * vel * 0.9
    if kind in ("hat", "ohat"):
        n = int((0.06 if kind == "hat" else 0.3) * SR); t = np.arange(n) / SR
        nz = noise(n, off); nz = nz - smooth(nz, 3)
        return nz * np.exp(-t * (70 if kind == "hat" else 11)) * vel * 0.5
    if kind == "tom":
        n = int(0.5 * SR); t = np.arange(n) / SR
        f = 90 + 70 * np.exp(-t * 12)
        return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 6) * vel
    if kind == "crash":
        n = int(2.0 * SR); t = np.arange(n) / SR
        nz = noise(n, off); nz = nz - smooth(nz, 2)
        return nz * np.exp(-t * 2.2) * vel * 0.3
    if kind == "riser":
        n = int(2.0 * SR); t = np.arange(n) / SR
        nz = noise(n, off)
        w = np.maximum(1, (12 * (1 - t / 2.0)).astype(int))
        y = np.array(nz)
        y = nz - smooth(nz, 4)
        return y * (t / 2.0) ** 2 * vel * 0.35
    raise ValueError(kind)

INST = {"bass": inst_bass, "lead": inst_lead, "pad": inst_pad, "arp": inst_arp, "keys": inst_keys,
        "bell": inst_bell, "stab": inst_stab, "choir": inst_choir}

# ---------------------------------------------------------------- song
class Song:
    def __init__(self, name, bpm, bars, loop=True, tail=3.0):
        self.name, self.bpm, self.bars, self.loop = name, bpm, bars, loop
        self.beat = 60.0 / bpm
        self.length = int(round(bars * 4 * self.beat * SR))
        n = self.length + int(tail * SR)
        self.dry = np.zeros((2, n)); self.rev = np.zeros((2, n)); self.dly = np.zeros((2, n))
        self.k = 0
        # per-instrument mix: gain, pan, reverb send, delay send
        self.mix = {"bass": (0.42, 0, 0.05, 0), "lead": (0.85, 0.05, 0.3, 0.28), "pad": (0.55, 0, 0.45, 0),
                    "arp": (0.6, -0.25, 0.25, 0.22), "keys": (0.75, 0.15, 0.35, 0.15), "bell": (0.6, 0.3, 0.5, 0.3),
                    "stab": (0.5, -0.1, 0.3, 0.1), "choir": (0.5, 0, 0.55, 0),
                    "kick": (0.5, 0, 0.02, 0), "snare": (0.85, 0.05, 0.25, 0), "clap": (0.7, -0.05, 0.3, 0),
                    "hat": (0.7, 0.3, 0.05, 0), "ohat": (0.4, 0.3, 0.1, 0), "tom": (0.7, -0.2, 0.2, 0),
                    "crash": (0.5, 0.15, 0.3, 0), "riser": (0.6, 0, 0.3, 0)}
        self.params = {k: {} for k in INST}

    def t(self, bar, beat=0.0):
        return (bar * 4 + beat) * self.beat

    def _add(self, key, x, sec):
        g, pan, rv, dl = self.mix[key]
        i = int(sec * SR)
        if i >= self.dry.shape[1]:
            return
        x = x[: self.dry.shape[1] - i]
        l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        for ch, a in ((0, l), (1, r)):
            seg = x * g * a * 1.41
            self.dry[ch, i:i + len(x)] += seg
            if rv: self.rev[ch, i:i + len(x)] += seg * rv
            if dl: self.dly[ch, i:i + len(x)] += seg * dl

    def note(self, key, m, bar, beat, beats, vel=0.8, **p):
        prm = dict(self.params[key]); prm.update(p)
        f = hz(m)
        self._add(key, INST[key](f, beats * self.beat, vel, prm), self.t(bar, beat))

    def hit(self, kind, bar, beat, vel=0.8):
        self.k += 977
        self._add(kind, drum(kind, vel, self.k), self.t(bar, beat))

    # ---- pattern helpers
    def drums(self, bar0, bars, pat, vel=1.0):
        """pat: {'kick': 'x...x...x...x...', ...} 16 steps per bar; x loud, o soft."""
        for b in range(bar0, bar0 + bars):
            for kind, s in pat.items():
                steps = len(s)
                for i, c in enumerate(s):
                    if c in "xo":
                        self.hit(kind, b, i * 4 / steps * (steps / 16) if steps == 16 else i * 4 / steps,
                                 (1.0 if c == "x" else 0.55) * vel)

    def melody(self, key, bar0, text, transpose=0, vel=0.8, **p):
        """'A4:1.5 C5:.5 r:1 ...' durations in beats, sequential from bar0."""
        pos = 0.0
        for tok in text.split():
            nm, d = tok.split(":")
            d = float(d)
            if nm != "r":
                legato = d * 0.92
                self.note(key, midi(nm) + transpose, bar0, pos, legato, vel, **p)
            pos += d
        return pos

    def chords(self, key, bar0, prog, beats=4, octave=3, vel=0.6, transpose=0, **p):
        for i, c in enumerate(prog):
            _, notes = chord(c, octave)
            for m in notes:
                self.note(key, m + transpose, bar0, i * beats, beats * 0.98, vel, **p)

    def bassline(self, bar0, prog, rhythm, octave=2, vel=0.85, transpose=0, beats=4):
        """rhythm: list of (beat, length, interval) per chord."""
        for i, c in enumerate(prog):
            root, notes = chord(c, octave)
            for (bt, ln, iv) in rhythm:
                m = root + (notes[iv] - root if isinstance(iv, int) and iv < len(notes) and iv >= 0 else 0)
                if iv == "o": m = root + 12
                if iv == "5": m = root + 7
                if iv == "b": m = root - 2
                self.note("bass", m + transpose, bar0, i * beats + bt, ln, vel)

    def arp(self, bar0, prog, step=0.25, octave=4, order=(0, 1, 2, 1), vel=0.6, transpose=0, beats=4, span=None):
        for i, c in enumerate(prog):
            _, notes = chord(c, octave)
            notes = notes + [n + 12 for n in notes]
            nsteps = int(beats / step)
            for s in range(nsteps):
                m = notes[order[s % len(order)] % len(notes)]
                self.note("arp", m + transpose, bar0, i * beats + s * step, step * 0.9, vel * (1.0 if s % 4 == 0 else 0.75))

    # ---- render
    def render(self):
        n = self.dry.shape[1]
        # ping-pong delay (dotted eighth)
        d = int(self.beat * 0.75 * SR)
        wet = np.zeros_like(self.dly)
        src = self.dly.copy()
        fb = 0.42
        for i in range(1, 6):
            sh = d * i
            if sh >= n: break
            ch = i % 2
            wet[ch, sh:] += smooth(src[(ch + i) % 2, :n - sh], 3) * (fb ** (i - 1))
        # convolution reverb with a synthetic stereo IR
        L = int(2.4 * SR); t = np.arange(L) / SR
        out = self.dry + wet * 0.8
        revin = self.rev + wet * 0.2
        size = 1 << int(np.ceil(np.log2(n + L)))
        for ch in range(2):
            ir = rng.uniform(-1, 1, L) * np.exp(-t * 2.9)
            ir = smooth(ir, 2 + ch)
            ir[: int(0.012 * SR)] = 0
            ir /= np.sqrt(np.sum(ir ** 2))
            y = np.fft.irfft(np.fft.rfft(revin[ch], size) * np.fft.rfft(ir, size), size)[:n]
            out[ch] += y * 0.55
        if self.loop:
            L0 = self.length
            tail = out[:, L0:]
            out = out[:, :L0].copy()
            out[:, : tail.shape[1]] += tail[:, : L0]
        # gentle low cut (remove DC / rumble)
        for ch in range(2):
            out[ch] -= smooth(out[ch], 600)
        rms = np.sqrt(np.mean(out ** 2))
        out *= 0.16 / max(rms, 1e-9)
        out = np.tanh(out * 1.1) / 1.1
        pk = np.max(np.abs(out))
        if pk > 0.95: out *= 0.95 / pk
        return out

    def save(self):
        os.makedirs(OUT, exist_ok=True)
        out = self.render()
        pcm = (out.T * 32767).astype("<i2").tobytes()
        path = os.path.join(OUT, self.name + ".ogg")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(SR), "-ac", "2", "-i", "-",
                        "-c:a", "libvorbis", "-q:a", "4", path], input=pcm, check=True)
        print(f"{self.name}: {out.shape[1] / SR:.1f}s -> {os.path.getsize(path) // 1024} KB")

# ---------------------------------------------------------------- the main theme
# A minor; over Am F C G | Am F Dm E (two beats per note group, 8 bars).
THEME = ("A4:1.5 C5:.5 E5:1 D5:1 C5:1.5 B4:.5 A4:1 F4:1 "
         "G4:1.5 C5:.5 E5:1 G5:1 F5:1 E5:1 D5:2 "
         "A4:1.5 C5:.5 E5:1 A5:1 G5:1 F5:.5 E5:.5 D5:1 C5:1 "
         "D5:1.5 E5:.5 F5:1 D5:1 E5:1 B4:1 G#4:1 E4:1")
THEME_PROG = ["Am", "F", "C", "G", "Am", "F", "Dm", "E"]

def title():
    s = Song("title", 84, 32)
    s.params["pad"] = {"att": 1.2, "cut": 1400}
    s.params["arp"] = {"wave": "tri", "dec": 0.25, "cut": 2200}
    s.params["lead"] = {"att": 0.04, "cut": 5000, "vib": 0.008}
    P = THEME_PROG
    for blk in range(4):
        s.chords("pad", blk * 8, P, octave=3, vel=0.55)
    s.hit("riser", 2, 0, 0.6)
    s.arp(4, P[4:], step=0.5, octave=4, order=(0, 1, 2, 3, 2, 1), vel=0.4)
    for blk in (1, 2, 3):
        s.arp(blk * 8, P, step=0.5, octave=4, order=(0, 1, 2, 3, 2, 1), vel=0.5)
        s.bassline(blk * 8, P, [(0, 1.5, 0), (1.5, 0.5, 0), (2, 1.5, "o"), (3.5, 0.5, 0)], vel=0.7)
    s.hit("crash", 16, 0, 0.7)
    s.melody("lead", 16, THEME, vel=0.75)
    s.melody("lead", 24, THEME, transpose=12, vel=0.6)
    s.melody("bell", 24, THEME, vel=0.5)
    s.drums(16, 16, {"kick": "x.......x.......", "snare": "....x.......x...", "hat": "..o...o...o...o."}, vel=0.7)
    s.drums(31, 1, {"tom": "........x.o.x.oo"}, vel=0.6)
    s.save()

def hub():
    s = Song("hub", 92, 32)
    s.params["bass"] = {"cut": 600, "reso": 0.2, "sus": 0.7}
    prog = ["Am7", "Dm7", "G7", "Cmaj7", "Fmaj7", "Dm7", "Esus4", "E7"]
    mel = ("E5:1 C5:.5 A4:.5 r:2 F5:1 D5:.5 A4:.5 r:1 C5:1 B4:1.5 D5:.5 F5:1 E5:1 E5:3 r:1 "
           "A5:1 G5:.5 E5:.5 r:1 C5:1 D5:1.5 F5:.5 A5:1 G5:1 A5:1 E5:1 r:1 B4:1 G#4:2 B4:1 D5:1")
    for blk in range(4):
        b0 = blk * 8
        for i, c in enumerate(prog):  # keys comp: off-beat chords
            _, notes = chord(c, 4)
            for bt in (0, 1.5, 2.5):
                for m in notes[:4]:
                    s.note("keys", m - 12 if m > 72 else m, b0 + i, bt, 0.6, 0.35)
        s.bassline(b0, prog, [(0, 1.2, 0), (1.5, 0.4, 0), (2, 1, "5"), (3, 0.5, "o"), (3.5, 0.4, "5")], vel=0.75)
        s.chords("pad", b0, prog, octave=3, vel=0.28, att=1.0, cut=1200)
        if blk >= 1:
            s.drums(b0, 8, {"kick": "x.........x.....", "snare": "....o.......o...", "hat": "o.o.o.o.o.o.o.oo"}, vel=0.7)
    s.melody("lead", 8, mel, vel=0.55, wave="tri", cut=2600)
    s.melody("bell", 24, mel, vel=0.45)
    s.melody("lead", 24, mel, vel=0.35, wave="tri", cut=2000)
    s.save()

def explore():
    s = Song("explore", 96, 32)
    prog = ["Dm", "Bb", "F", "C"]
    s.params["arp"] = {"wave": "pulse", "dec": 0.18, "cut": 2000}
    g = np.random.default_rng(11)
    pent = [midi(x) for x in ("D5", "F5", "G5", "A5", "C6", "D6")]
    for blk in range(8):
        b0 = blk * 4
        s.chords("pad", b0, prog, octave=3, vel=0.5, att=1.5, cut=1100)
        s.arp(b0, prog, step=0.25, octave=4, order=(0, 2, 1, 3, 2, 4, 3, 1), vel=0.42)
        if blk >= 2:
            s.bassline(b0, prog, [(0, 2.5, 0), (2.5, 0.5, "5"), (3, 1, 0)], vel=0.6)
        if blk in (2, 3, 6, 7):
            s.drums(b0, 4, {"kick": "x.....x...x.....", "hat": "..o...o...o...o.", "clap": "....o.......o..."}, vel=0.55)
        if blk >= 3:
            for bar in range(4):
                for bt in (0, 1.5, 3):
                    if g.random() < 0.55:
                        s.note("bell", int(g.choice(pent)), b0 + bar, bt, 1, 0.45)
    s.save()

def hunt():
    s = Song("hunt", 108, 32)
    s.params["bass"] = {"cut": 700, "reso": 0.9, "dec": 0.12, "sus": 0.3}
    s.params["stab"] = {"cut": 1600}
    A = ["Am", "Am", "Bb", "Am"]
    B = ["Dm", "Bb", "Dm", "E"]
    for blk in range(8):
        b0 = blk * 4
        prog = A if blk % 4 < 2 or blk % 4 == 3 else B
        s.chords("pad", b0, prog, octave=3, vel=0.35, att=1.2, cut=900)
        osti = [(i * 0.5, 0.4, 0 if i not in (4, 6) else ("o" if i == 4 else "5")) for i in range(8)]
        s.bassline(b0, prog, osti, vel=0.7)
        if blk >= 1:
            s.drums(b0, 4, {"kick": "x.....x...x.....", "hat": "oooxoooxoooxooox", "tom": ".............o.o"}, vel=0.6)
        if blk >= 2:
            for bar in range(4):  # sonar ping
                s.note("bell", midi("A5") if bar % 2 == 0 else midi("Bb5"), b0 + bar, 0, 2, 0.35)
        if blk in (4, 5, 6, 7):
            for bar in range(4):
                _, nt = chord(prog[bar], 4)
                for bt in (0, 0.75, 2.5):
                    for m in nt:
                        s.note("stab", m, b0 + bar, bt, 0.3, 0.4)
    s.melody("lead", 16, "E5:3 F5:1 E5:4 D5:3 C5:1 B4:4 A4:3 Bb4:1 A4:4 G#4:6 r:2", vel=0.4, wave="saw", cut=1800, vib=0.012)
    s.melody("lead", 24, "A5:3 Bb5:1 A5:4 F5:3 E5:1 D5:4 E5:3 F5:1 E5:4 B4:6 r:2", vel=0.45, wave="saw", cut=2200, vib=0.012)
    s.save()

def _battle(s, key_shift, drive, apex):
    P = THEME_PROG
    s.params["bass"] = {"cut": 1100 if not apex else 900, "reso": 0.8, "dec": 0.1, "sus": 0.4, "drive": drive}
    s.params["lead"] = {"wave": "pulse" if not apex else "saw", "cut": 7000, "vib": 0.007, "att": 0.005}
    s.params["arp"] = {"wave": "square", "dec": 0.07, "cut": 5000}
    tr = key_shift
    beat_main = {"kick": "x...x...x...x...", "snare": "....x.......x...", "hat": "o.x.o.x.o.x.o.xo"}
    beat_drive = {"kick": "x...x...x.x.x...", "snare": "....x.......x..o", "hat": "xoxoxoxoxoxoxoxo"}
    bass16 = [(i * 0.25, 0.22, "o" if i % 4 == 2 else 0) for i in range(16)]
    bass8 = [(i * 0.5, 0.45, "o" if i % 2 else 0) for i in range(8)]
    # intro 4
    s.bassline(0, P[:4], bass8, transpose=tr, vel=0.8)
    s.drums(0, 3, {"kick": "x...x...x...x...", "hat": "..x...x...x...x."})
    s.drums(3, 1, {"snare": "x.x.x.x.xxxxxxxx", "kick": "x...x...x...x..."})
    s.hit("riser", 2, 0, 0.8)
    # A 8: groove + arps
    s.hit("crash", 4, 0)
    s.bassline(4, P, bass16, transpose=tr, vel=0.8)
    s.arp(4, P, step=0.25, octave=4, order=(0, 1, 2, 3, 2, 1), vel=0.5, transpose=tr)
    s.drums(4, 8, beat_main)
    s.chords("pad", 4, P, octave=3, vel=0.3, transpose=tr, att=0.3)
    # Theme 8
    s.hit("crash", 12, 0)
    s.bassline(12, P, bass16, transpose=tr, vel=0.85)
    s.melody("lead", 12, THEME, transpose=tr, vel=0.8)
    s.drums(12, 8, beat_drive)
    s.chords("pad", 12, P, octave=3, vel=0.35, transpose=tr)
    if apex:
        s.chords("choir", 12, P, octave=4, vel=0.4, transpose=tr)
    # Break 4
    s.chords("pad", 20, P[:4], octave=3, vel=0.5, transpose=tr, att=0.2)
    s.arp(20, P[:4], step=0.125 if apex else 0.25, octave=5, order=(0, 2, 1, 3), vel=0.45, transpose=tr)
    s.drums(20, 3, {"kick": "x.......x.......", "hat": "x.x.x.x.x.x.x.x."})
    s.drums(23, 1, {"tom": "x.x.x.x.xxxxxxxx", "kick": "x...x...x...x..."})
    s.hit("riser", 22, 0, 0.9)
    # Theme high 8, with harmony a third below
    s.hit("crash", 24, 0)
    s.bassline(24, P, bass16, transpose=tr, vel=0.85)
    s.melody("lead", 24, THEME, transpose=tr + 12, vel=0.7)
    s.melody("lead", 24, THEME, transpose=tr + 8, vel=0.35)
    s.arp(24, P, step=0.25, octave=4, order=(0, 1, 2, 3), vel=0.4, transpose=tr)
    s.drums(24, 8, beat_drive)
    # B 8: riff section
    B = ["Dm", "Bb", "C", "E"] * 2
    s.hit("crash", 32, 0)
    s.bassline(32, B, bass16, transpose=tr, vel=0.85)
    riff = "D5:.75 D5:.75 F5:.5 E5:1 D5:1 " * 2 + "C5:.75 C5:.75 E5:.5 D5:1 C5:1 B4:.75 B4:.75 D5:.5 E5:2 "
    riff = riff + riff.replace("E5:2", "G#5:2")
    s.melody("lead", 32, riff, transpose=tr, vel=0.7)
    s.chords("stab", 32, B, octave=4, vel=0.45, transpose=tr, beats=4)
    s.drums(32, 8, beat_main)
    if apex:
        s.drums(32, 8, {"tom": "x.....x.....x..."}, vel=0.7)
        s.chords("choir", 32, B, octave=4, vel=0.4, transpose=tr)
    # Theme final 8
    s.hit("crash", 40, 0)
    s.bassline(40, P, bass16, transpose=tr, vel=0.85)
    s.melody("lead", 40, THEME, transpose=tr, vel=0.8)
    s.melody("bell", 40, THEME, transpose=tr + 12, vel=0.3)
    s.arp(40, P, step=0.25, octave=4, order=(0, 1, 2, 3, 2, 1), vel=0.4, transpose=tr)
    s.drums(40, 7, beat_drive)
    s.drums(47, 1, {"snare": "x.x.x.x.x.x.xxxx", "kick": "x...x...x...x..."})

def fight():
    s = Song("fight", 140, 48)
    _battle(s, 0, 1.4, False)
    s.save()

def apex():
    s = Song("apex", 150, 48)
    _battle(s, 5, 3.0, True)
    s.save()

def win():
    s = Song("win", 120, 2, loop=False, tail=2.5)
    s.params["lead"] = {"wave": "pulse", "cut": 4200, "vib": 0.006}
    s.melody("lead", 0, "E5:.5 A5:.5 C#6:.5 E6:2.5", vel=0.8)
    s.melody("lead", 0, "C#5:.5 E5:.5 A5:.5 C#6:2.5", vel=0.4)
    s.chords("pad", 0, ["F", "A"], beats=1.5, octave=3, vel=0.6, att=0.05)
    s.bassline(0, ["F", "A"], [(0, 1.4, 0)], beats=1.5, vel=0.8)
    s.hit("crash", 0, 1.5, 0.8)
    s.drums(0, 1, {"snare": "..x.x.x........."}, vel=0.7)
    s.hit("kick", 0, 1.5)
    s.save()

def fail():
    s = Song("fail", 90, 2, loop=False, tail=2.5)
    s.params["lead"] = {"wave": "tri", "cut": 2000, "vib": 0.01}
    s.melody("lead", 0, "E5:1 D5:1 C5:1 B4:1 A4:3", vel=0.7)
    s.chords("pad", 0, ["Am", "F", "Dm", "E"], beats=1, octave=3, vel=0.5, att=0.1)
    s.chords("pad", 1, ["Am"], beats=3, octave=3, vel=0.5, att=0.1)
    s.bassline(0, ["A", "F", "D", "E"], [(0, 0.9, 0)], beats=1, vel=0.7)
    s.bassline(1, ["A"], [(0, 3, 0)], beats=3, vel=0.7)
    s.save()

CUES = {"title": title, "hub": hub, "explore": explore, "hunt": hunt, "fight": fight, "apex": apex, "win": win, "fail": fail}

if __name__ == "__main__":
    for name in (sys.argv[1:] or CUES):
        CUES[name]()
