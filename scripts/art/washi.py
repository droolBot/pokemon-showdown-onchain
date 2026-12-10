"""Procedural washi + sumi art for the landing (no stock assets).

  python scripts/art/washi.py            -> apps/web/public/art/*.webp

washi.webp   tileable kozo-paper grain, centred on mid grey so CSS can lay it over any
             colour with `background-blend-mode: overlay` (lighter fibres + darker ones).
enso.webp    a one-stroke ensō, simulated bristle by bristle: ink runs out unevenly, so the
             tail breaks into dry-brush streaks (kasure) where only the paper's tooth catches ink.
band-l/-r    the Poké Ball's band, two brush strokes either side of the button.
button.webp  the button ring, a small ensō.
wash.webp    vermilion watercolour for the ball's top half: blotchy, granulated, darker edges.
sun.webp     a round vermilion wash (the sun behind the card stage).
mark.webp    the painted ball, flattened and cropped small: the brand mark in the nav.
slash.webp   one fast vermilion stroke, top right to bottom left: an attack in the hero film.
ring.webp    a thin vermilion ensō that fills its frame: circles things in the hero film.
"""
import os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'apps', 'web', 'public', 'art')
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(1996)


def fbm(n, beta, seed):
    """Periodic (tileable) noise with a 1/f^beta spectrum, zero mean, unit std."""
    r = np.random.default_rng(seed)
    f = np.fft.fft2(r.standard_normal((n, n)))
    ky = np.fft.fftfreq(n)[:, None]
    kx = np.fft.fftfreq(n)[None, :]
    k = np.hypot(kx, ky)
    k[0, 0] = 1
    f /= k ** beta
    f[0, 0] = 0
    x = np.real(np.fft.ifft2(f))
    return (x - x.mean()) / x.std()


def band(n, lo, hi, seed):
    """Periodic band-pass noise: features between lo and hi pixels across."""
    r = np.random.default_rng(seed)
    f = np.fft.fft2(r.standard_normal((n, n)))
    k = np.hypot(np.fft.fftfreq(n)[:, None], np.fft.fftfreq(n)[None, :])
    f *= (k > 1 / hi) & (k < 1 / lo)
    x = np.real(np.fft.ifft2(f))
    return (x - x.mean()) / x.std()


def splat(buf, xs, ys, vs, wrap):
    """Bilinear splat of values at float positions into buf (wrapping for tiles)."""
    h, w = buf.shape
    x0 = np.floor(xs).astype(int)
    y0 = np.floor(ys).astype(int)
    fx, fy = xs - x0, ys - y0
    for dx, dy, wt in ((0, 0, (1 - fx) * (1 - fy)), (1, 0, fx * (1 - fy)), (0, 1, (1 - fx) * fy), (1, 1, fx * fy)):
        xi, yi = x0 + dx, y0 + dy
        if wrap:
            xi %= w
            yi %= h
            np.add.at(buf, (yi, xi), vs * wt)
        else:
            ok = (xi >= 0) & (xi < w) & (yi >= 0) & (yi < h)
            np.add.at(buf, (yi[ok], xi[ok]), (vs * wt)[ok])


def smooth_noise_1d(n, scale, seed):
    r = np.random.default_rng(seed)
    pts = r.standard_normal(int(n / scale) + 3)
    t = np.arange(n) / scale
    i = np.floor(t).astype(int)
    f = t - i
    f = f * f * (3 - 2 * f)
    return pts[i] * (1 - f) + pts[i + 1] * f


# ------------------------------------------------------------------ washi paper
def washi(n=1024):
    lum = np.zeros((n, n))
    lum += 0.010 * fbm(n, 1.9, 1)          # large, soft unevenness
    lum += 0.016 * band(n, 14, 70, 2)      # formation: flocs of pulp
    lum += 0.006 * gaussian_filter(rng.standard_normal((n, n)), 0.6, mode='wrap')  # tooth

    def fibres(count, lmean, w, seed):
        r = np.random.default_rng(seed)
        buf = np.zeros((n, n))
        for _ in range(count):
            length = r.lognormal(np.log(lmean), 0.55)
            steps = int(length / 0.6)
            a = r.uniform(0, 2 * np.pi)
            da = np.cumsum(r.normal(0, 0.035, steps)) + a
            xs = r.uniform(0, n) + np.cumsum(np.cos(da) * 0.6)
            ys = r.uniform(0, n) + np.cumsum(np.sin(da) * 0.6)
            v = np.full(steps, r.uniform(0.35, 1.0)) * np.sin(np.linspace(0, np.pi, steps)) ** 0.4
            splat(buf, xs, ys, v * w, True)
        return gaussian_filter(buf, 0.75, mode='wrap')

    light = fibres(1500, 55, 1.0, 3)
    dark = fibres(420, 38, 1.0, 4)
    # fibres catch the light and throw a hair of shadow down-right
    shadow = np.roll(np.roll(light, 1, 0), 1, 1)
    lum += 0.075 * np.tanh(light * 1.6) - 0.035 * np.tanh(shadow * 1.6) - 0.05 * np.tanh(dark * 1.4)

    # a few specks of bark (chiri)
    r = np.random.default_rng(5)
    specks = np.zeros((n, n))
    for _ in range(18):
        cx, cy = r.uniform(0, n, 2)
        pts = r.normal(0, r.uniform(0.6, 1.8), (40, 2))
        splat(specks, cx + pts[:, 0], cy + pts[:, 1], np.full(40, 0.6), True)
    lum -= 0.10 * np.tanh(gaussian_filter(specks, 0.6, mode='wrap'))

    tex = np.clip(0.5 + lum * 2.4, 0, 1)   # overlay-ready: 0.5 = no change
    Image.fromarray((tex * 255).astype(np.uint8), 'L').save(os.path.join(OUT, 'washi.webp'), quality=82, method=6)
    return tex


# ------------------------------------------------------------------ brush strokes
def stroke(canvas, path, width, seed, bristles=340, dry_at=0.9, dry_spread=0.1, press=1.12, head=0.03, lift=0.12):
    """Paint one stroke along `path` (N x 2 points) into canvas = (density, inkweighted, wet).

    The brush is a bundle of bristles in clumps. Centre bristles land first (a rounded head)
    and edge ones lift first (a tapered tail). Each bristle carries its own ink; as it runs low
    it skips in long dashes along the stroke, which is what dry brush (kasure) looks like.
    """
    r = np.random.default_rng(seed)
    dens, inkw, wet = canvas
    p = np.asarray(path, float)
    seg = np.diff(p, axis=0)
    s = np.concatenate([[0], np.cumsum(np.hypot(seg[:, 0], seg[:, 1]))])
    total = s[-1]
    m = int(total / 0.5)
    t = np.linspace(0, 1, m)
    x = np.interp(t * total, s, p[:, 0])
    y = np.interp(t * total, s, p[:, 1])
    dx, dy = np.gradient(x), np.gradient(y)
    norm = np.hypot(dx, dy) + 1e-9
    nx, ny = -dy / norm, dx / norm

    pressure = 1 + 0.06 * smooth_noise_1d(m, m / 5, seed + 1) + 0.03 * smooth_noise_1d(m, m / 23, seed + 2)
    land = np.clip(t / head, 0, 1)
    w = width * pressure * (0.86 + (press - 0.86) * np.sin(land * np.pi / 2))
    w *= np.where(t < head * 1.5, 1.0, 1 - 0.08 * np.clip((t - head) / 0.6, 0, 1))
    w *= 1 - 0.55 * np.clip((t - 0.7) / 0.3, 0, 1) ** 1.3      # the brush lifts

    # most bristles spread evenly (a solid body); the rest bunch into clumps (streaks, uneven ink)
    k = int(r.integers(8, 13))
    centres = np.sort(r.uniform(-0.46, 0.46, k))
    spread = r.uniform(0.03, 0.08, k)
    clump_ink = np.clip(r.normal(1, 0.16, k), 0.6, 1.35)
    which = r.integers(0, k, bristles)
    even = r.random(bristles) < 0.6
    u = np.where(even, r.uniform(-0.5, 0.5, bristles), centres[which] + r.normal(0, 1, bristles) * spread[which])
    u = np.clip(u, -0.5, 0.5)
    head_t = 0.5 * width / total                             # a round head, radius = half the brush

    for i in range(bristles):
        ui = u[i]
        edge = abs(ui) * 2
        t0 = (1 - np.sqrt(max(0.0, 1 - edge ** 2))) * head_t * r.uniform(0.8, 1.25)
        t1 = 1 - lift * edge ** 1.3 * r.uniform(0.4, 1.4)
        dry = np.clip(r.normal(dry_at, dry_spread) * (0.85 + 0.15 * clump_ink[which[i]]) - 0.16 * edge ** 2, 0.45, 1.4)
        ink = np.clip(1 - (t / dry) ** 3, 0, 1) * clump_ink[which[i]]
        dash = smooth_noise_1d(m, r.uniform(30, 90), seed * 7919 + i)
        on = (ink * 1.6 + 0.42 * dash) > 0.42
        alive = (t >= t0) & (t <= t1) & on & (ink > 0.02)
        wob = 0.012 * smooth_noise_1d(m, r.uniform(200, 600), seed * 131 + i)
        off = (ui + wob) * w
        v = np.where(alive, 0.5 + 0.5 * np.clip(ink, 0, 1), 0)
        px, py = x + nx * off, y + ny * off
        splat(dens, px, py, v, False)
        splat(inkw, px, py, v * np.clip(ink, 0, 1), False)
        # where the brush first lands it is wettest: that ink bleeds into the fibres
        wetv = v * np.clip(1 - t / (head * 4), 0, 1)
        if wetv.any():
            splat(wet, px, py, wetv, False)


def finish(canvas, tooth, gain=1.0):
    dens, inkw, wet = canvas
    dens = gaussian_filter(dens, 0.9)
    level = gaussian_filter(inkw, 0.9) / (dens + 1e-6)
    a = 1 - np.exp(-dens * 1.1 * gain)
    a *= 0.84 + 0.16 * np.clip(level, 0, 1)               # fresh ink is a touch darker
    a *= np.where(level > 0.3, 1, np.clip((tooth - 0.25) / 0.3 + level, 0, 1))   # the very driest bits break up
    bleed = gaussian_filter(np.clip(wet, 0, 4), 5.5)
    a = np.maximum(a, np.clip(bleed * 0.22, 0, 0.75) * np.clip((tooth - 0.35) * 2.2, 0, 1))
    return np.clip(a, 0, 1)


def save_ink(a, name, rgb=(29, 26, 23), size=1200):
    h, w = a.shape
    img = np.zeros((h, w, 4), np.uint8)
    img[..., 0], img[..., 1], img[..., 2] = rgb
    img[..., 3] = (a * 255).astype(np.uint8)
    Image.fromarray(img, 'RGBA').resize((size, size), Image.LANCZOS).save(os.path.join(OUT, name), quality=84, method=6)


def tooth_map(n, seed):
    t = 0.5 + 0.30 * band(n, 2, 9, seed) + 0.18 * band(n, 9, 40, seed + 1)
    return np.clip(t, 0, 1)


def enso_set(n=1600):
    cx = cy = n / 2
    R = n * 0.385
    W = n * 0.068
    tooth = tooth_map(n, 11)

    # the ensō: starts lower-left, runs clockwise, leaves a gap where it began
    a0 = np.radians(122)
    sweep = np.radians(336)
    t = np.linspace(0, 1, 2400)
    a = a0 + sweep * t
    rr = R * (1 + 0.022 * np.sin(a + 0.8) + 0.010 * np.sin(3 * a + 1.7)) - R * 0.035 * np.clip((t - 0.78) / 0.22, 0, 1) ** 2
    path = np.stack([cx + rr * np.cos(a), cy + rr * np.sin(a)], 1)
    cv = (np.zeros((n, n)), np.zeros((n, n)), np.zeros((n, n)))
    stroke(cv, path, W, seed=21, bristles=300, dry_at=0.93)
    save_ink(finish(cv, tooth), 'enso.webp')

    # band: two strokes either side of the button
    rb = R * 0.2
    yb = cy + R * 0.01
    for name, x0, x1, seed in (('band-l.webp', cx - R * 0.985, cx - rb * 0.98, 31), ('band-r.webp', cx + rb * 0.98, cx + R * 0.99, 37)):
        xs = np.linspace(x0, x1, 600)
        ys = yb + R * 0.012 * np.sin((xs - x0) / (x1 - x0) * np.pi)
        cv = (np.zeros((n, n)), np.zeros((n, n)), np.zeros((n, n)))
        stroke(cv, np.stack([xs, ys], 1), W * 0.78, seed=seed, bristles=240, dry_at=1.05 if seed == 31 else 0.94, press=1.08, lift=0.07)
        save_ink(finish(cv, tooth), name)

    # button ring
    ab = np.radians(200) + np.radians(352) * t
    rb2 = rb * (1 + 0.02 * np.sin(2 * ab))
    cv = (np.zeros((n, n)), np.zeros((n, n)), np.zeros((n, n)))
    stroke(cv, np.stack([cx + rb2 * np.cos(ab), yb + rb2 * np.sin(ab)], 1), W * 0.56, seed=41, bristles=180, dry_at=1.0, press=1.05)
    save_ink(finish(cv, tooth), 'button.webp')

    # vermilion wash over the top half, kept off the button and a little inside the ring
    yy, xx = np.mgrid[0:n, 0:n].astype(float)
    wide = 0.006 * n * band(n, 150, 700, 51)
    wob = wide + 0.001 * n * band(n, 6, 24, 54)
    d = np.hypot(xx - cx, yy - cy)
    inside = (R - W * 0.3 + wob) - d                              # the edge tucks under the ring
    above = (yb - W * 0.5 + wide * 0.5) - yy
    off_btn = np.hypot(xx - cx, yy - yb) - rb * 1.08 - wob * 0.3
    edge = np.minimum(np.minimum(inside, above), off_btn)
    region = np.clip(edge / 2.5, 0, 1)
    pigment = 0.6 + 0.045 * band(n, 180, 1000, 52) + 0.022 * band(n, 2, 7, 53) + 0.018 * band(n, 9, 40, 55)
    pigment += 0.07 * ((cx - xx) + (cy - yy)) / n                  # the brush loaded it from the top left
    pigment += 0.24 * np.exp(-np.clip(edge, 0, None) / 6)       # pigment pools at the edge as it dries
    wash = np.clip(region * pigment, 0, 1)
    save_ink(gaussian_filter(wash, 0.7), 'wash.webp', rgb=(206, 52, 26))


def sun(n=1200):
    cx = cy = n / 2
    yy, xx = np.mgrid[0:n, 0:n].astype(float)
    wob = 0.006 * n * band(n, 70, 500, 61) + 0.0015 * n * band(n, 6, 24, 64)
    edge = (n * 0.44 + wob) - np.hypot(xx - cx, yy - cy)
    pigment = 0.5 + 0.05 * band(n, 180, 1000, 62) + 0.02 * band(n, 2, 7, 63) + 0.07 * ((cx - xx) + (cy - yy)) / n
    pigment += 0.22 * np.exp(-np.clip(edge, 0, None) / 7)
    save_ink(gaussian_filter(np.clip(np.clip(edge / 2.5, 0, 1) * pigment, 0, 1), 0.7), 'sun.webp', rgb=(206, 52, 26), size=900)


def slash(n=1000):
    t = np.linspace(0, 1, 900)
    x = n * (0.8 - 0.6 * t) + n * 0.05 * np.sin(t * np.pi)
    y = n * (0.14 + 0.72 * t)
    cv = (np.zeros((n, n)), np.zeros((n, n)), np.zeros((n, n)))
    stroke(cv, np.stack([x, y], 1), n * 0.075, seed=71, bristles=260, dry_at=0.78, dry_spread=0.14, press=1.2, lift=0.2)
    save_ink(finish(cv, tooth_map(n, 72)), 'slash.webp', rgb=(200, 48, 24), size=700)


def ring(n=900):
    t = np.linspace(0, 1, 2000)
    a = np.radians(200) + np.radians(340) * t
    r = n * 0.43 * (1 + 0.025 * np.sin(2 * a + 0.4))
    cv = (np.zeros((n, n)), np.zeros((n, n)), np.zeros((n, n)))
    stroke(cv, np.stack([n / 2 + r * np.cos(a), n / 2 + r * np.sin(a)], 1), n * 0.03, seed=81, bristles=200, dry_at=0.95, press=1.1)
    save_ink(finish(cv, tooth_map(n, 82)), 'ring.webp', rgb=(200, 48, 24), size=600)


def mark(size=128):
    """Flatten the ball's layers (they share one 1200px frame) and crop to the ring."""
    layers = [Image.open(os.path.join(OUT, f + '.webp')).convert('RGBA') for f in ('wash', 'enso', 'band-l', 'band-r', 'button')]
    out = layers[0]
    for l in layers[1:]:
        out = Image.alpha_composite(out, l)
    n = out.width
    c, h = n / 2, n * 0.445
    out.crop((round(c - h), round(c - h), round(c + h), round(c + h))).resize((size, size), Image.LANCZOS).save(
        os.path.join(OUT, 'mark.webp'), quality=92, method=6)


if __name__ == '__main__':
    washi()
    enso_set()
    sun()
    slash()
    ring()
    mark()
    for f in sorted(os.listdir(OUT)):
        print(f, os.path.getsize(os.path.join(OUT, f)) // 1024, 'KB')
