"""
Builds sounds/sfx.ogg (every sound effect of the game, one after another) and src/core/SoundBank.js (where each one starts)
from public-domain (CC0) RECORDINGS. The recipes are in recipes.py: each sound is a few layers cut from the recordings.

    pip install numpy scipy        (build-time only; the game itself needs nothing)
    python tools/sounds/build_sounds.py [--only name,name] [--wav DIR]

The recordings (~450 MB unpacked) are downloaded on first use into tools/out/sound_sources/ (git-ignored). Needs ffmpeg on PATH.
--only renders and reports those sounds without writing the pack; --wav also writes every variation as a .wav for listening.
"""
import os, re, subprocess, sys, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from fractions import Fraction
from functools import lru_cache
import numpy as np
from scipy.signal import butter, resample_poly, sosfilt, sosfiltfilt

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
SRC = os.path.join(ROOT, 'tools', 'out', 'sound_sources')
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
SR = 48000
PEAK = 0.9
GAP = 0.05            # silence between sounds in the pack (s)


# ------------------------------------------------------------------ sources

def fetch(packs):
    """Downloads and unpacks the packs that are missing. packs: {name: (page, author, [urls])}"""
    for name, (_, _, urls) in packs.items():
        d = os.path.join(SRC, name)
        if os.path.isdir(d) and os.listdir(d):
            continue
        os.makedirs(d, exist_ok=True)
        for u in urls:
            f = os.path.join(d, urllib.parse.unquote(os.path.basename(u)))
            print('downloading', name, os.path.basename(f), flush=True)
            urllib.request.urlretrieve('https://opengameart.org/sites/default/files/' + u, f)
            if f.lower().endswith(('.zip', '.7z')):
                tar = r'C:\Windows\System32\tar.exe' if os.name == 'nt' else 'bsdtar'      # bsdtar reads zip and 7z
                subprocess.run([tar, '-xf', f, '-C', d], check=True)
                os.remove(f)


@lru_cache(None)
def index():
    """'pack/file name without extension' -> path (the first of several formats wins, lossless first)."""
    out = {}
    order = {'.wav': 0, '.flac': 1, '.aif': 2, '.ogg': 3, '.mp3': 4}
    for d, _, files in os.walk(SRC):
        if '__MACOSX' in d:
            continue
        for f in files:
            stem, ext = os.path.splitext(f)
            if ext.lower() not in order or f.startswith('._'):
                continue
            pack = os.path.relpath(d, SRC).replace('\\', '/').split('/')[0]
            k = pack + '/' + re.sub(r'\.mp3_?$', '', stem)
            p = os.path.join(d, f)
            if k not in out or order[ext.lower()] < order[os.path.splitext(out[k])[1].lower()]:
                out[k] = p
    return out


@lru_cache(None)
def load(key):
    if key not in index():
        raise SystemExit(f'no recording called {key!r}')
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', index()[key], '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).reshape(-1, 2).astype(np.float64)


# ------------------------------------------------------------------ signal helpers

def rms_env(x, ms=5):
    w = int(SR * ms / 1000)
    m = (x ** 2).mean(1)
    n = max(1, len(m) // w)
    return np.sqrt(m[:n * w].reshape(n, -1).mean(1)) + 1e-9 if len(m) >= w else np.array([1e-9])


def loudness(x):
    """Loudest 60 ms, dB RMS: how loud the ear judges a short sound."""
    m = (x ** 2).mean(1)
    w = min(len(m), int(0.06 * SR))
    c = np.concatenate([[0], np.cumsum(m)])
    return 10 * np.log10((c[w:] - c[:-w]).max() / w + 1e-12)


def filt(x, kind, f, order=2):
    return sosfilt(butter(order, min(f, SR * 0.45), kind, fs=SR, output='sos'), x, axis=0)


def shelf(x, f, db):
    """Adds `db` below f (positive f) or above it (negative f)."""
    band = filt(x, 'low' if f > 0 else 'high', abs(f), 1)
    return x + band * (10 ** (db / 20) - 1)


def pitch(x, rate):
    if abs(rate - 1) < 1e-3:
        return x
    q = Fraction(rate).limit_denominator(40)
    return resample_poly(x, q.denominator, q.numerator, axis=0)


def onsets(x, gap=1.0):
    """Start times of the separate loud events of a recording (gunshots at least `gap` s apart)."""
    e = 20 * np.log10(rms_env(x))
    e -= e.max()
    out, last = [], -1e9
    for i in range(1, len(e)):
        if e[i] > -12 and e[i] - e[max(0, i - 4):i].min() > 10 and i - last > gap * 200:
            k = max(0, i * 240 - 480)                       # refine to the sample: where it first reaches a tenth of its peak
            w = np.abs(x[k:i * 240 + 1200]).max(1)
            out.append((k + int(np.argmax(w > w.max() * 0.1))) / SR)
            last = i
    return out


def fade(x, a=0.001, b=0.02):
    n, m = min(len(x), max(1, int(a * SR))), min(len(x), max(1, int(b * SR)))
    x = x.copy()
    x[:n] *= np.linspace(0, 1, n)[:, None]
    x[-m:] *= (np.cos(np.linspace(0, np.pi, m)) * 0.5 + 0.5)[:, None]
    return x


# ------------------------------------------------------------------ recipe building blocks

def L(key, g=0, at=0, t=None, d=None, rate=1, hp=None, lp=None, eq=None, out=None, rev=False, pan=0, shot=None, hold=None, a=0.001):
    """
    One layer: recording `key`, starting at `t` s of it (default: where it becomes audible), at most `d` s long, played at `rate`,
    filtered, placed `at` s into the sound, `g` dB relative to the other layers (all are levelled first).
    shot = n takes the n-th gunshot of the recording; out = fade-out length; rev = backwards; hold = decay time constant (s)
    that shortens the ring; eq = [(f, dB)] shelves.
    """
    x = load(key)
    if shot is not None:
        on = onsets(x)
        t = on[shot % len(on)] - 0.001
    if t is None:
        e = rms_env(x)
        t = max(0, np.argmax(e > e.max() * 0.03) * 0.005 - 0.003)
    i = int(t * SR)
    x = x[i:i + int((d or 6) * rate * SR)]
    if rev:
        x = x[::-1]
    x = pitch(x, rate)
    if hp:
        x = filt(x, 'high', hp)
    if lp:
        x = filt(x, 'low', lp)
    for f, db in eq or []:
        x = shelf(x, f, db)
    if hold:
        x = x * np.exp(-np.arange(len(x)) / (hold * SR))[:, None]
    x = fade(x, a, out or min(0.25 * len(x) / SR, 0.12))
    x = x * 10 ** ((g - 12 - loudness(x)) / 20)
    if pan:
        x = x * [min(1, 1 - pan), min(1, 1 + pan)]
    return at, x


def mix(layers, dur):
    y = np.zeros((int(dur * SR), 2))
    for at, x in layers:
        i = int(at * SR)
        x = x[:max(0, len(y) - i)]
        y[i:i + len(x)] += x
    return y


def decay(layers, dur, t20, power=0.6, most=22):
    """
    Mixes layers and makes their level fall like a gunshot in the open: 20 dB down after `t20` s, along (t / t20) ^ power.
    Dry recordings gain a body and echoes louder than the decay are held down; the sound itself stays the recorded one.
    """
    x = mix(layers, dur)
    w = int(0.012 * SR)
    m = (x ** 2).mean(1)
    e = 10 * np.log10(np.convolve(m, np.hanning(2 * w) / w, 'same') + 1e-10)
    t = np.arange(len(x)) / SR
    want = e.max() - 20 * (t / t20) ** power
    g = np.clip(want - e, -30, most) * np.clip((t - 0.004) / 0.012, 0, 1)          # the first 4 ms are the shot's own
    return [(0, x * 10 ** (g / 20)[:, None])]


def body(x, amount):
    """Upward compression: brings the decay of a sound up towards its attack (0 = off, 0.5 = strong)."""
    if not amount:
        return x
    p = np.abs(x).max(1)
    k = np.exp(-1 / (0.012 * SR))
    e = np.empty_like(p)
    v = 0.0
    for i, s in enumerate(p.tolist()):
        v = s if s > v else v * k + s * (1 - k)
        e[i] = v
    e = np.maximum(e / e.max(), 0.004)
    return x * (e ** -amount)[:, None]


def saturate(x, loud):
    """Levels x to `loud` dB; where the peaks are in the way they are rounded off (tape-like) instead of clipped."""
    x = x / np.abs(x).max()
    if loudness(x * PEAK) >= loud:
        return x * 10 ** ((loud - loudness(x)) / 20)
    lo, hi = 0.05, 14.0
    for _ in range(18):
        k = (lo * hi) ** 0.5
        if loudness(np.tanh(x * k) / np.tanh(k) * PEAK) < loud:
            lo = k
        else:
            hi = k
    return np.tanh(x * lo) / np.tanh(lo) * PEAK


def master(x, loud, o):
    """Tone, body, saturation up to the target loudness, tail trim."""
    x = filt(x, 'high', o.get('hp', 28))
    for f, db in o.get('eq', []):
        x = shelf(x, f, db)
    x = body(x, o.get('body', 0))
    if o.get('lp'):
        x = filt(x, 'low', o['lp'])
    x = saturate(x, loud)
    e = rms_env(x)
    end = (np.nonzero(e > e.max() * 0.0022)[0].max() + 2) * 0.005
    return fade(x[:int(end * SR)], 0.0005, min(0.08, end * 0.25))


def loop(x, dur, xf, flat):
    """A seamless loop of `dur` s: levels the slow swells (`flat` 0..1) and cross-fades the end into the start."""
    n, m = int(dur * SR), int(xf * SR)
    if len(x) < n + m:
        raise SystemExit(f'loop: needs {dur + xf:.2f} s of material, has {len(x) / SR:.2f}')
    if flat:
        e = np.sqrt(np.maximum(sosfiltfilt(butter(1, 3, fs=SR, output='sos'), (x ** 2).mean(1)), 1e-9))
        x = x * (np.maximum(e / e.mean(), 0.15) ** -flat)[:, None]
    u = np.linspace(0, np.pi / 2, m)[:, None]
    y = x[:n].copy()
    y[:m] = y[:m] * np.sin(u) + x[n:n + m] * np.cos(u)
    return y


def render(name, rec):
    out = []
    for v in range(rec['n']):
        np.random.seed(abs(hash_name(name)) % 2 ** 31 + v)
        o = rec['o']
        layers = rec['build'](v)
        dur = max(at + len(x) / SR for at, x in layers)
        x = mix(layers, min(dur, o.get('max', 6)))
        if not o.get('stereo'):
            x = np.repeat(x.mean(1)[:, None], 2, 1)
        if o.get('loop'):
            x = filt(x, 'high', o.get('hp', 28))
            for f, db in o.get('eq', []):
                x = shelf(x, f, db)
            x = loop(x[int(0.05 * SR):], o['loop'], o.get('xf', 0.12), o.get('flat', 0.6))
            x = saturate(x, rec['loud'])
        else:
            x = master(x, rec['loud'], o)
        out.append(x)
    return name, out


def hash_name(s):
    h = 0
    for ch in s:
        h = (h * 31 + ord(ch)) & 0xffffffff
    return h


def describe(x):
    p = np.abs(x).max(1)
    late = np.argmax(p > p.max() * 0.4) * 1000 / SR
    s = np.abs(np.fft.rfft(x.mean(1) * 1.0)) ** 2
    f = np.fft.rfftfreq(len(x), 1 / SR)
    c = np.cumsum(s) / s.sum()
    return f"{len(x) / SR:5.2f}s loud {loudness(x):6.1f} peak {np.abs(x).max():.2f} median {f[np.searchsorted(c, .5)]:5.0f} Hz  centre {(s * f).sum() / s.sum():5.0f}  <200Hz {100 * c[np.searchsorted(f, 200)]:3.0f}%  >6k {100 - 100 * c[np.searchsorted(f, 6000)]:3.0f}%  attack {late:3.0f} ms"


def main():
    import recipes
    fetch(recipes.PACKS)
    only = sys.argv[sys.argv.index('--only') + 1].split(',') if '--only' in sys.argv else None
    wav = sys.argv[sys.argv.index('--wav') + 1] if '--wav' in sys.argv else None
    names = [n for n in recipes.SOUNDS if not only or n in only]
    with ThreadPoolExecutor(6) as ex:
        done = dict(ex.map(lambda n: render(n, recipes.SOUNDS[n]), names))
    parts, table, at = [], {}, 0
    for n in names:
        print(f'{n:16} x{len(done[n])} {describe(done[n][0])}')
        table[n] = []
        for i, x in enumerate(done[n]):
            size = len(x)
            wrap = 480 if recipes.SOUNDS[n]['o'].get('loop') else 0      # a loop is packed between its own end and start, so the codec cannot click at the seam
            table[n].append(((at + wrap) / SR, size / SR))
            if wrap:
                x = np.concatenate([x[-wrap:], x, x[:wrap]])
            pad = int(GAP * SR) + (-(at + len(x) + int(GAP * SR))) % 480           # keep starts on 10 ms
            parts += [x, np.zeros((pad, 2))]
            at += len(x) + pad
            if wav:
                os.makedirs(wav, exist_ok=True)
                encode(x, os.path.join(wav, f'{n}_{i}.wav'), ['-c:a', 'pcm_s16le'])
    if only:
        return
    encode(np.concatenate(parts), os.path.join(ROOT, 'sounds', 'sfx.ogg'), ['-c:a', 'libvorbis', '-q:a', '5'])
    with open(os.path.join(ROOT, 'src', 'core', 'SoundBank.js'), 'w', newline='\n') as f:
        f.write('// GENERATED by tools/sounds/build_sounds.py - do not edit. Where every variation of a sound sits in the pack.\n\n')
        f.write("/** The recorded sound effects, one after another. */\nexport const SOUND_FILE = 'sounds/sfx.ogg';\n\n")
        f.write('/** name -> channels (1 = recorded for 3D placement) and [start s, length s] of each variation. */\nexport const SOUND_BANK = {\n')
        for n, v in table.items():
            f.write(f"  {n}: {{ channels: {2 if recipes.SOUNDS[n]['o'].get('stereo') else 1}, at: [{', '.join(f'[{a:.2f}, {round(d, 5)}]' for a, d in v)}] }},\n")
        f.write('};\n')
    with open(os.path.join(ROOT, 'sounds', 'CREDITS.md'), 'w', newline='\n') as f:
        f.write('# Sound effects: sources\n\nEvery sound in `sfx.ogg` is edited from recordings released under\n[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) (public domain: no credit required, commercial use allowed).\n'
                'Thanks to the people who recorded them. Built by `tools/sounds/build_sounds.py`.\n\n| Recordings | By | Page |\n|---|---|---|\n')
        for name, (page, author, _) in recipes.PACKS.items():
            f.write(f'| {name} | {author} | https://opengameart.org/content/{page} |\n')
    print(f"pack: {at / SR:.1f} s, {os.path.getsize(os.path.join(ROOT, 'sounds', 'sfx.ogg')) / 1e6:.2f} MB, {len(names)} sounds")


def encode(x, path, args):
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-i', '-', *args, path], input=x.astype(np.float32).tobytes(), check=True)


if __name__ == '__main__':
    main()
