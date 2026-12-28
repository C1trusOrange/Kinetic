#!/usr/bin/env python3
"""Build skies/*.webp from CC0 HDRI skies (Poly Haven).

    python tools/skies/build_skies.py [--src DIR]      needs numpy and pillow; downloads the .hdr files it does not find

A 4K HDRI is ~19 MB of 32-bit data for a whole sphere. The game needs the upper half, so each sky becomes one lossy
WebP of a few hundred KB that keeps the high dynamic range:

  - the sun is turned to the middle of the picture (azimuth 0), and the picture is stretched a little up or down so
    the sun stands at the height the map's shadows say it does (RECIPES sun = asin of the map's theme.sun.dir y)
  - rows: HORIZON_BELOW degrees under the horizon up to the zenith
  - brightness: divided by the sky's own average (sun left out), so theme.sky.hdri.gain means the same for all of them
  - e = (x / (x + KNEE)) ^ (1 / 2.2): eight bits hold everything from deep blue to the glow round the sun
    (src/world/Sky.js undoes it)
"""
import argparse, hashlib, json, math, os, sys, urllib.request
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
KNEE, HORIZON_BELOW, WIDTH, QUALITY = 4.0, 6.0, 4096, 94
# map id: (Poly Haven asset, height of the map's sun in degrees). Pick a sky whose own sun is within ~15 degrees of it: more
# stretch smears the clouds. Skyline's sunset stays lower than its sun (15 deg): the buildings hide that part of the sky.
RECIPES = {
    'foundry': ('kloppenheim_07_puresky', 44.6),
    'skyline': ('belfast_sunset_puresky', 4.5),
    'ruins': ('kloofendal_43d_clear_puresky', 57.3),
    'aerie': ('kloofendal_48d_partly_cloudy_puresky', 53.1),
    'spillway': ('kloofendal_38d_partly_cloudy_puresky', 24.9),
    'sandbox': ('sunflowers_puresky', 53.3),
}


def fetch(asset, folder):
    path = os.path.join(folder, asset + '.hdr')
    if not os.path.exists(path):
        get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'hdri-fetch/1.0'}), timeout=120).read()
        info = json.loads(get('https://api.polyhaven.com/files/' + asset))['hdri']['4k']['hdr']
        data = get(info['url'])
        if hashlib.md5(data).hexdigest() != info['md5']:
            sys.exit(asset + ': download does not match its checksum')
        os.makedirs(folder, exist_ok=True)
        with open(path, 'wb') as f:
            f.write(data)
    return path


def read_hdr(path):
    """Radiance RGBE (new-style run-length encoding) -> float32 [h, w, 3]."""
    b = open(path, 'rb').read()
    head = b.index(b'\n\n') + 2
    end = b.index(b'\n', head)
    t = b[head:end].split()
    h, w = int(t[1]), int(t[3])
    buf, p, out = np.frombuffer(b, np.uint8), end + 1, np.empty((h, 4, w), np.uint8)
    for y in range(h):
        if b[p] != 2 or b[p + 1] != 2 or (b[p + 2] << 8 | b[p + 3]) != w:
            sys.exit(path + ': not run-length encoded the way expected')
        p += 4
        for c in range(4):
            x = 0
            while x < w:
                n = b[p]
                if n > 128:
                    out[y, c, x:x + n - 128] = b[p + 1]; x += n - 128; p += 2
                else:
                    out[y, c, x:x + n] = buf[p + 1:p + 1 + n]; x += n; p += 1 + n
    e = out[:, 3].astype(np.int32)
    return np.moveaxis(out[:, :3], 1, 2) * np.where(e > 0, np.exp2(e - 136.0), 0)[..., None].astype(np.float32)


def convert(img, sun_deg):
    h, w, _ = img.shape
    lum = img @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    # the sun: brightest block of 8 x 8 pixels above the horizon
    small = lum[:h // 2 // 8 * 8].reshape(h // 16, 8, w // 8, 8).mean((1, 3))
    sy, sx = np.unravel_index(small.argmax(), small.shape)
    src_elev, src_x = 90 - (sy * 8 + 4) / h * 180, sx * 8 + 4
    img = np.roll(img, w // 2 - src_x, 1)
    # rows of the result: straight degrees; where each one is in the source (two straight pieces meeting at the sun)
    rows = round((90 + HORIZON_BELOW) / 360 * WIDTH)
    elev = 90 - (np.arange(rows) + 0.5) / rows * (90 + HORIZON_BELOW)
    want = np.interp(elev, [-90, 0, sun_deg, 90], [-90, 0, src_elev, 90])
    y = np.clip((90 - want) / 180 * h - 0.5, 0, h - 1.001)
    y0 = y.astype(int); f = (y - y0)[:, None, None].astype(np.float32)
    out = img[y0] * (1 - f) + img[y0 + 1] * f
    # average brightness of the upper half, weighted by solid angle, without the sun and its glare
    L, k = out @ np.array([0.2126, 0.7152, 0.0722], np.float32), np.cos(np.radians(elev)) * (elev > 0)
    cap = np.percentile(L, 97)
    out = out / float((np.minimum(L, cap).mean(1) * k).sum() / k.sum())
    rng = np.random.default_rng(1)
    enc = (out / (out + KNEE)) ** (1 / 2.2) * 255 + rng.uniform(-0.5, 0.5, out.shape)   # dither: skies are all slow gradients
    horizon = out[np.abs(elev - 2) < 1.5].mean((0, 1)); top = out[elev > 60].mean((0, 1))
    return Image.fromarray(np.clip(np.round(enc), 0, 255).astype(np.uint8)), src_elev, horizon, top


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', default=os.path.join(ROOT, 'tools', 'out', 'hdri'), help='folder for the original .hdr files')
    ap.add_argument('--only')
    a = ap.parse_args()
    os.makedirs(os.path.join(ROOT, 'skies'), exist_ok=True)
    total = 0
    for name, (asset, sun) in RECIPES.items():
        out = os.path.join(ROOT, 'skies', name + '.webp')
        if not a.only or name in a.only.split(','):
            im, was, hor, top = convert(read_hdr(fetch(asset, a.src)), sun)
            im.save(out, quality=QUALITY, method=6)
            print(f'{name:9} {asset:38} {im.size} {os.path.getsize(out) / 1024:6.0f} KB  sun {was:.0f} -> {sun:.0f} deg'
                  f'  horizon {np.round(hor, 2)}  zenith {np.round(top, 2)}')
        total += os.path.getsize(out) if os.path.exists(out) else 0
    print(f'total {total / 1048576:.2f} MB')


if __name__ == '__main__':
    main()
