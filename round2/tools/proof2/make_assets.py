"""Placeholder artwork for the round 2 theme proof (abstract, generated; no photographs, nothing from the dataset).
Usage: python -I make_assets.py <out_dir>
Subject: kelp lines hanging in cold water (an invented cooperative). One treatment per theme:
studio teal/ink, duet plum/amber, night grayscale and dim, gazette warm sepia with grain,
plain natural sea color (the pictures bring the color), tonal indigo duotone."""
import math
import os
import random
import sys

import numpy as np
from PIL import Image

OUT = sys.argv[1]


def hexrgb(h):
    h = h.lstrip("#")
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], dtype=float)


def lerp(a, b, t):
    return a + (b - a) * t


def scene(w, h, seed, surface=0.16, strands=14):
    """Grayscale luminance field 0..1: light water surface at the top, darker depth, wavy kelp strands, light rays."""
    rng = random.Random(seed)
    y = np.linspace(0, 1, h)[:, None]
    x = np.linspace(0, 1, w)[None, :]
    lum = 0.88 - 0.72 * np.clip((y - surface * 0.3) / 1.05, 0, 1) ** 0.8
    lum = np.broadcast_to(lum, (h, w)).copy()
    # light rays from the surface
    for _ in range(6):
        cx = rng.uniform(0.1, 0.9)
        ang = rng.uniform(-0.25, 0.25)
        d = np.abs((x - cx) - (y * ang))
        lum += 0.10 * np.exp(-(d / 0.035) ** 2) * np.exp(-y * 2.2)
    # a long line at the surface (the farm rope) and strands hanging from it
    rope_y = surface
    lum -= 0.35 * np.exp(-((y - rope_y - 0.01 * np.sin(x * 9)) / 0.004) ** 2)
    xs = sorted(rng.uniform(0.04, 0.96) for _ in range(strands))
    yy, xx = np.mgrid[0:h, 0:w]
    yy = yy / h
    xx = xx / w
    for i, sx in enumerate(xs):
        length = rng.uniform(0.45, 0.85)
        amp = rng.uniform(0.01, 0.035)
        freq = rng.uniform(5, 11)
        ph = rng.uniform(0, 6.28)
        width = rng.uniform(0.006, 0.016) * (w / h if w > h else 1) ** -0.5
        cx = sx + amp * np.sin(yy * freq + ph) + 0.05 * (yy - rope_y) * math.sin(ph)
        on = (yy > rope_y) & (yy < rope_y + length)
        taper = np.clip(1 - (yy - rope_y) / length, 0, 1) ** 0.5
        d = np.abs(xx - cx)
        blade = np.exp(-(d / (width * (0.4 + taper))) ** 2) * on
        lum -= blade * rng.uniform(0.35, 0.6)
    return np.clip(lum, 0, 1)


def grain(img, amt, seed):
    rng = np.random.default_rng(seed)
    return np.clip(img + rng.normal(0, amt, img.shape), 0, 255)


def ramp(lum, stops):
    """Map luminance through color stops [(t, hex), ...]."""
    ts = [t for t, _ in stops]
    cs = [hexrgb(c) for _, c in stops]
    out = np.zeros(lum.shape + (3,))
    for k in range(3):
        out[..., k] = np.interp(lum, ts, [c[k] for c in cs])
    return out


TREAT = {
    "studio": dict(stops=[(0, "#0E2A30"), (0.45, "#1F6A6A"), (0.8, "#9CCBC6"), (1, "#F3F1EA")], grain=3),
    "duet": dict(stops=[(0, "#1E1220"), (0.4, "#5A3550"), (0.75, "#C98A3A"), (1, "#F6E3BE")], grain=3),
    "night": dict(stops=[(0, "#0E0E0D"), (0.5, "#3E3D3A"), (1, "#B9B6AE")], grain=5, dim=0.8),
    "gazette": dict(stops=[(0, "#2A2118"), (0.45, "#6E5A40"), (0.8, "#C8AE84"), (1, "#F1E6CF")], grain=9),
    "plain": dict(stops=[(0, "#0B2430"), (0.35, "#1C5A63"), (0.65, "#4F9A86"), (0.85, "#B9D9C9"), (1, "#F2F5EE")], grain=4),
    "tonal": dict(stops=[(0, "#14184A"), (0.5, "#3F4BC0"), (1, "#E6E8F7")], grain=2),
}


def make(theme, out):
    os.makedirs(out, exist_ok=True)
    t = TREAT[theme]
    for name, (w, h, seed, surf, n) in {"cover": (1200, 1350, 11, 0.14, 13), "picture": (1200, 1350, 23, 0.10, 9),
                                         "wide": (1920, 1080, 37, 0.18, 22)}.items():
        lum = scene(w, h, seed, surf, n)
        if "dim" in t:
            lum = lum * t["dim"]
        img = grain(ramp(lum, t["stops"]), t["grain"], seed)
        Image.fromarray(img.astype(np.uint8)).save(f"{out}/{name}.jpg", quality=86, optimize=True)


if __name__ == "__main__":
    for th in TREAT:
        make(th, f"{OUT}/{th}")
    print("ok")
