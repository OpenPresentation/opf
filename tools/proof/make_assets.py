"""Generate the proof deck's placeholder artwork (abstract, no photographs).
Usage: python -I make_assets.py <out_dir>
One consistent treatment: ink-teal night gradient, warm horizon glow, layered ridge
silhouettes, sparse stars, fine grain. Palette shared with the deck's color scheme."""
import sys, math, random
import numpy as np
from PIL import Image, ImageFilter

out = sys.argv[1]
INK = np.array([16, 31, 38]); DEEP = np.array([30, 54, 64]); MIST = np.array([124, 154, 160])
CORAL = np.array([217, 88, 59]); SAND = np.array([233, 201, 168])

def lerp(a, b, t): return a + (b - a) * t

def sky(w, h, horizon, glow=1.0, seed=1):
    y = np.linspace(0, 1, h)[:, None, None]
    x = np.linspace(0, 1, w)[None, :, None]
    t = np.clip(y / horizon, 0, 1)
    base = lerp(INK, DEEP, t ** 1.6)
    # warm glow just above the horizon, centered a little off-center
    g = np.exp(-((y - horizon) / (0.16 * horizon + 0.02)) ** 2) * np.exp(-((x - 0.62) / 0.55) ** 2) * glow
    base = lerp(base, SAND, np.clip(g * 0.55, 0, 1))
    base = lerp(base, CORAL, np.clip(g * 0.35, 0, 1))
    img = np.broadcast_to(base, (h, w, 3)).copy()
    rng = random.Random(seed)
    for _ in range(int(w * h / 2600)):
        sx, sy = rng.random() * w, rng.random() * h * horizon * 0.92
        b = rng.random() ** 3
        r = 0.6 + b * 1.4
        yy, xx = int(sy), int(sx)
        ys, xs = slice(max(0, yy - 3), min(h, yy + 4)), slice(max(0, xx - 3), min(w, xx + 4))
        gy, gx = np.mgrid[ys, xs]
        a = np.exp(-(((gy - sy) ** 2 + (gx - sx) ** 2) / (r * r))) * (0.25 + 0.6 * b)
        img[ys, xs] = lerp(img[ys, xs], np.array([240, 236, 226]), a[..., None])
    return img

def ridge(img, base_y, amp, color, seed, soft=0):
    h, w, _ = img.shape
    rng = random.Random(seed)
    ph = [rng.random() * 6.28 for _ in range(4)]
    xs = np.arange(w) / w
    yline = base_y + amp * (0.55 * np.sin(xs * 2.1 * math.pi + ph[0]) + 0.3 * np.sin(xs * 5.3 * math.pi + ph[1])
                            + 0.15 * np.sin(xs * 11.7 * math.pi + ph[2]))
    yy = np.arange(h)[:, None] / h
    mask = (yy >= yline[None, :]).astype(float)
    m = Image.fromarray((mask * 255).astype(np.uint8))
    if soft: m = m.filter(ImageFilter.GaussianBlur(soft))
    a = np.asarray(m).astype(float)[..., None] / 255
    img[:] = lerp(img, np.array(color, dtype=float), a)

def grain(img, amt=5, seed=3):
    rng = np.random.default_rng(seed)
    img += rng.normal(0, amt, img.shape)
    return np.clip(img, 0, 255)

def save(img, name):
    Image.fromarray(img.astype(np.uint8)).save(f"{out}/{name}", optimize=True)

def landscape(w, h, horizon, seed, glow=1.0, light=None, trails=None):
    img = sky(w, h, horizon, glow, seed)
    if trails:  # concentric star-trail arcs around a point above the frame
        cx, cy = trails
        yy, xx = np.mgrid[0:h, 0:w]
        r = np.hypot(xx - cx * w, yy - cy * h)
        rng = np.random.default_rng(seed)
        radii = np.sort(rng.uniform(0.05, 1.6, 90)) * w
        acc = np.zeros((h, w))
        ang = np.arctan2(yy - cy * h, xx - cx * w)
        for i, rr in enumerate(radii):
            start = rng.uniform(-math.pi, math.pi); span = rng.uniform(0.3, 1.2)
            on = ((ang - start) % (2 * math.pi)) < span
            acc += np.exp(-((r - rr) / 0.9) ** 2) * on * rng.uniform(0.15, 0.6)
        sky_mask = (yy < horizon * h)[..., None]
        img = lerp(img, np.array([236, 230, 218.]), np.clip(acc, 0, 0.8)[..., None] * sky_mask)
    ridge(img, horizon + 0.02, 0.05, lerp(DEEP, MIST, 0.25), seed + 1, soft=1)
    ridge(img, horizon + 0.09, 0.06, lerp(INK, DEEP, 0.6), seed + 2, soft=1)
    ridge(img, horizon + 0.18, 0.05, INK * 0.8, seed + 3, soft=1)
    if light:  # one small warm red light on the ridge (a warden's lamp)
        lx, ly = light
        yy, xx = np.mgrid[0:h, 0:w]
        d = np.hypot(xx - lx * w, yy - ly * h)
        img = lerp(img, CORAL.astype(float), np.clip(np.exp(-(d / (0.012 * w)) ** 2) * 1.0 + np.exp(-(d / (0.06 * w)) ** 2) * 0.25, 0, 1)[..., None])
    return grain(img)

save(landscape(1200, 1350, 0.66, 11), "ridge-cover.png")
save(landscape(1200, 1350, 0.72, 21, glow=0.6, light=(0.38, 0.775), trails=(0.55, -0.15)), "ridge-warden.png")
save(landscape(1920, 1080, 0.74, 31, glow=0.8), "ridge-wide.png")
save(landscape(1600, 900, 0.80, 41, glow=0.5, trails=(0.5, 0.05)), "trails-wide.png")
print("ok")
