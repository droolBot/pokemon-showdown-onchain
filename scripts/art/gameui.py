"""Pixel art for the game interface, all of it drawn here.

  python scripts/art/gameui.py      -> apps/web/public/art/game/*.png

frame.png          the window border, a 9-slice (18x18 pixels, 6-pixel corners) drawn four times over
                   so the browser only ever scales it down.
canvas.png         the page background, tileable: Pikachu's yellow with his bolts.
ball.png           the Poke Ball mark (14x14). balls.png: 8x8 team counters (ready, hurt, out, empty).
box-foe, box-mine  the HP boxes, at one pixel per game pixel.
lens.png           the Pokedex's lens and lights.
handheld.png       the landing's two-screen handheld (180x176, one pixel here is two game pixels); the
                   page lays its screens over the two dark windows (components/landing/Handheld.tsx).
ball-xl.png        the big Poke Ball behind the card stage (64x64).
bg-<place>.png     a 240x112 battle background in bands, like a handheld battle screen.
nav.png            home, cards, market and more, for the bar on phones (16x16 each).
apps.png           the four icons of the console's menu (16x16 each). rays.png: the four frames behind its
                   cards. burst.png: the light behind the console. logo.png: the landing's title.
pad-<place>.png    the ground a Pokemon stands on (128x32), on its own layer so it can slide in.
"""
import os
import numpy as np
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'apps', 'web', 'public', 'art', 'game')


def rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def mix(a, b, t):
    return tuple(round(x + (y - x) * t) for x, y in zip(rgb(a) if isinstance(a, str) else a, rgb(b) if isinstance(b, str) else b))


def save(name, img, up=1):
    if up > 1:
        img = img.resize((img.width * up, img.height * up), Image.NEAREST)
    path = os.path.join(OUT, name + '.png')
    img.save(path, optimize=True)
    print(f'{name}.png  {img.width}x{img.height}  {os.path.getsize(path) / 1024:.1f} KB')


# ---- windows: outline, lit edge, body, shaded edge, inner line --------------------------------
FRAME = dict(line='#2a2019', lit='#8a6a4a', body='#4a382b', shade='#33261d', inner='#2a2019')


def inside(x, y, n, inset, radius):
    """is pixel (x, y) in an n x n rounded square shrunk by `inset`?"""
    lo, hi = inset, n - inset
    if not (lo <= x < hi and lo <= y < hi):
        return False
    r = max(radius - inset, 0)
    cx = min(max(x + .5, lo + r), hi - r)
    cy = min(max(y + .5, lo + r), hi - r)
    return (x + .5 - cx) ** 2 + (y + .5 - cy) ** 2 <= max(r, .5) ** 2


def frame(c, n=18):
    im = Image.new('RGBA', (n, n))
    for y in range(n):
        for x in range(n):
            ring = next((k for k in range(5, -1, -1) if inside(x, y, n, k, 4.4)), None)
            if ring is None or (6 <= x < n - 6 and 6 <= y < n - 6):
                continue
            up_left = x + y < n - 1
            col = {0: c['line'], 1: c['lit'] if up_left else c['body'], 2: c['body'], 3: c['body'],
                   4: c['shade'] if up_left else c['lit'], 5: c['inner']}[ring]
            im.putpixel((x, y), (*rgb(col), 255))
    return im


# ---- page backgrounds -------------------------------------------------------------------------
BOLT = ['....##', '...##.', '..##..', '.####.', '...##.', '..##..', '.##...', '.#....']


def stamp(px, art, x0, y0, col):
    h, w = px.shape[:2]
    for y, row in enumerate(art):
        for x, ch in enumerate(row):
            if ch == '#':
                px[(y0 + y) % h, (x0 + x) % w] = col


def tile(bg, fg, art, n=32):
    px = np.zeros((n, n, 3), np.uint8)
    px[:] = rgb(bg)
    stamp(px, art, 4, 4, rgb(fg))
    stamp(px, art, 4 + n // 2, 4 + n // 2, rgb(fg))
    return Image.fromarray(px)


# ---- Poke Balls --------------------------------------------------------------------------------
def ball(n, top='#e8402c', lit='#ff9478', dark='#b02a1c', white='#fbfbf6', grey='#c4c6d2', line='#23202a', button=True):
    im = Image.new('RGBA', (n, n))
    c = n / 2
    for y in range(n):
        for x in range(n):
            dx, dy = x + .5 - c, y + .5 - c
            r = (dx * dx + dy * dy) ** .5
            if r > c:
                continue
            band = abs(dy) < (1 if n > 10 else .6)
            if r > c - 1 or band:
                col = line
            elif dy < 0:
                col = lit if dx + dy < -c * .72 else dark if dx > c * .42 else top
            else:
                col = grey if dx + dy > c * .5 else white
            if button and n > 10:
                if r < 2.9:
                    col = line
                if r < 1.9:
                    col = white
            im.putpixel((x, y), (*rgb(col), 255))
    if button and n <= 10:
        for x in (n // 2 - 1, n // 2):
            for y in (n // 2 - 1, n // 2):
                im.putpixel((x, y), (*rgb(white), 255))
    return im


def ball_xl(n=64):
    """the same ball, big enough to need shading of its own"""
    im = Image.new('RGBA', (n, n)); px = im.load(); c = n / 2
    for y in range(n):
        for x in range(n):
            dx, dy = x + .5 - c, y + .5 - c
            r = (dx * dx + dy * dy) ** .5
            if r > c:
                continue
            lx, ly = dx + 9, dy + 10  # lit from the top left
            lr = (lx * lx + ly * ly) ** .5 / c
            if r > c - 2 or abs(dy) < 2.6 or r < 11:
                col = '#2a2019'
            elif dy < 0:
                col = '#ff8a72' if lr < .34 else '#ef4a38' if lr < .62 else '#e2382c' if lr < 1.0 else '#b8241a'
            else:
                col = '#ffffff' if lr < .72 else '#fff6dc' if lr < 1.08 else '#ead9ac'
            if r < 8.4:
                col = '#ffffff' if r < 5.6 else '#ead9ac'
                if 5.6 <= r < 6.6:
                    col = '#2a2019'
            px[x, y] = (*rgb(col), 255)
    return im


def counters():
    im = Image.new('RGBA', (32, 8))
    im.paste(ball(8), (0, 0))
    im.paste(ball(8, '#f0b428', '#ffe08a', '#c08410'), (8, 0))
    im.paste(ball(8, '#7c7c8a', '#9a9aa8', '#62626e', '#a8a8b4', '#86868f', '#3a3844'), (16, 0))
    for x, y in ((3, 3), (4, 3), (3, 4), (4, 4), (2, 3), (5, 3), (2, 4), (5, 4)):
        im.putpixel((24 + x, y), (*rgb('#5a5a6c'), 255))
    return im


# ---- the HP boxes: cream, with the pointed tail towards their Pokemon ----------------------------
def hp_box(w, h, tail):
    im = Image.new('RGBA', (w, h + 3))
    d = ImageDraw.Draw(im)
    pts = [(2, 0), (w - 9, 0), (w - 7, 2), (w - 7, h - 8), (w - 1, h - 2), (w - 1, h - 1), (7, h - 1), (0, h - 8), (0, 2)]
    if tail == 'left':
        pts = [(w - 1 - x, y) for x, y in pts]
    d.polygon([(x, y + 3) for x, y in pts], fill='#5b4a38')
    d.polygon(pts, fill='#fffbe4', outline='#2a2019')
    px = im.load()
    for y in range(1, h - 1):  # a shaded lip along the bottom, a lit one along the top
        for x in range(w):
            if px[x, y] == (*rgb('#fffbe4'), 255) and y >= h - 4:
                px[x, y] = (*rgb('#e6d8a8'), 255)
    return im


# ---- speed lines for the versus screen, scrolled sideways ----------------------------------------
def streaks(w=160, h=80, seed=5):
    import random
    r = random.Random(seed)
    im = Image.new('RGBA', (w, h)); d = ImageDraw.Draw(im)
    for y in range(2, h, 5):
        x, n = r.randrange(w), r.randrange(24, 90)
        a = r.choice([40, 70, 110])
        for k in range(n):
            im.putpixel(((x + k) % w, y), (255, 255, 255, a))
            if a > 90: im.putpixel(((x + k) % w, y + 1), (255, 255, 255, a // 2))
    return im


# ---- battle places: three sky-to-ground colours, then the ground's rim, light and dark ---------
PLACES = {
    'meadow': ('#a6e8dc', '#f6f8d2', '#d6efa6', '#cfc67c', '#a6e492', '#6cc67c', '#4aa468'),
    'sea': ('#7cc0f2', '#dcf4ff', '#8accf2', '#e4f8ff', '#7cc8f4', '#4c9ce0', '#3478c0'),
    'cave': ('#58484c', '#8c7a70', '#6c5c56', '#4a3c3c', '#b8a284', '#94806a', '#6e5c50'),
    'desert': ('#f6d28c', '#fcf2cc', '#eccb84', '#fbeec0', '#ecc674', '#d2a04e', '#a87838'),
    'snow': ('#9cc0ee', '#f0f8ff', '#d2e4f6', '#98b8dc', '#ffffff', '#cfe0f2', '#a4bedc'),
    'stadium': ('#46487c', '#8488b8', '#c6c8e0', '#e2544c', '#e4e4f0', '#b4b6d0', '#7e80a8'),
}


def lens():
    """the Pokedex's blue lens and its three lights, in a row (62x28)"""
    im = Image.new('RGBA', (62, 28)); d = ImageDraw.Draw(im)
    d.ellipse((0, 0, 27, 27), fill='#2a2019'); d.ellipse((1, 1, 26, 26), fill='#f7f7f2'); d.ellipse((4, 4, 23, 23), fill='#2a2019')
    d.ellipse((5, 5, 22, 22), fill='#1f6fbf'); d.ellipse((6, 6, 20, 20), fill='#4aa8ec'); d.ellipse((8, 8, 14, 13), fill='#c9ecff'); d.point((9, 9), fill='#ffffff')
    for x, lit, body in ((32, '#ffb0a2', '#e8402c'), (43, '#fff3b8', '#ffc83a'), (54, '#c5f5b4', '#4fbf4a')):
        d.ellipse((x, 1, x + 7, 8), fill='#2a2019'); d.ellipse((x + 1, 2, x + 6, 7), fill=body); d.rectangle((x + 2, 3, x + 3, 4), fill=lit)
    return im


# ---- the handheld on the landing: two shells, a hinge, a cross, four buttons ----------------------
def shell(d, box, r, lit='#ff7a62', body='#e2382c', mid='#c92d21', dark='#96211a'):
    """a rounded slab: outline, light from the top left, shade along the bottom"""
    x0, y0, x1, y1 = box
    d.rounded_rectangle(box, r, fill='#2a2019')
    d.rounded_rectangle((x0 + 1, y0 + 1, x1 - 1, y1 - 1), r - 1, fill=dark)
    d.rounded_rectangle((x0 + 1, y0 + 1, x1 - 1, y1 - 3), r - 1, fill=lit)
    d.rounded_rectangle((x0 + 2, y0 + 2, x1 - 1, y1 - 3), r - 2, fill=mid)
    d.rounded_rectangle((x0 + 2, y0 + 2, x1 - 2, y1 - 4), r - 2, fill=body)


def handheld():
    im = Image.new('RGBA', (180, 176)); d = ImageDraw.Draw(im)
    d.fontmode = '1'
    shell(d, (0, 0, 179, 96), 9)
    shell(d, (0, 103, 179, 175), 9)
    # the hinge, its two knuckles and the ball in the middle
    d.rectangle((8, 94, 171, 105), fill='#2a2019'); d.rectangle((9, 95, 170, 103), fill='#7c1a13'); d.rectangle((9, 95, 170, 96), fill='#a5251a')
    for x in (8, 146):
        d.rectangle((x, 93, x + 25, 106), fill='#2a2019'); d.rectangle((x + 1, 94, x + 24, 105), fill='#c92d21'); d.rectangle((x + 1, 94, x + 24, 95), fill='#ff7a62'); d.rectangle((x + 1, 103, x + 24, 105), fill='#96211a')
    # screens: a dark bezel, a lit lower lip, black glass (30,8 120x80 and 30,110 120x58)
    for x0, y0, w, h in ((30, 8, 120, 80), (30, 110, 120, 58)):
        d.rounded_rectangle((x0 - 5, y0 - 4, x0 + w + 4, y0 + h + 3), 3, fill='#2a2019')
        d.rounded_rectangle((x0 - 4, y0 - 3, x0 + w + 3, y0 + h + 2), 2, fill='#43342a')
        d.rectangle((x0 - 1, y0 - 1, x0 + w, y0 + h), fill='#17120e')
    # speakers
    for cx in (13, 166):
        for y in range(5):
            for x in range(3):
                px, py = cx - 4 + x * 4, 40 + y * 4
                d.rectangle((px, py, px + 1, py + 1), fill='#7c1a13'); d.point((px + 1, py + 1), fill='#ff7a62')
    # the light that says it is on
    d.rectangle((163, 12, 168, 15), fill='#2a2019'); d.rectangle((164, 13, 167, 14), fill='#7cf0a0')
    # the cross
    ox, oy = 3, 122
    for box in ((ox + 7, oy, ox + 13, oy + 20), (ox, oy + 7, ox + 20, oy + 13)):
        d.rectangle(box, fill='#2a2019')
    for box in ((ox + 8, oy + 1, ox + 12, oy + 19), (ox + 1, oy + 8, ox + 19, oy + 12)):
        d.rectangle(box, fill='#5b4a3c')
    d.rectangle((ox + 8, oy + 1, ox + 12, oy + 1), fill='#8a7560'); d.rectangle((ox + 1, oy + 8, ox + 7, oy + 8), fill='#8a7560'); d.rectangle((ox + 13, oy + 8, ox + 19, oy + 8), fill='#8a7560')
    d.rectangle((ox + 9, oy + 9, ox + 11, oy + 11), fill='#43342a')
    # four buttons, in the colours of the old ones
    for x, y, lit, col, dark in ((166, 120, "#a9d0ff", "#4d86d6", "#2f5fa8"), (173, 127, "#fff0b0", "#ffc21a", "#c08410"), (159, 127, "#c5f5b4", "#4fbf4a", "#2b8440"), (166, 134, "#ffffff", "#fff3cc", "#cdb98a")):
        d.ellipse((x - 4, y - 4, x + 4, y + 4), fill='#2a2019'); d.ellipse((x - 3, y - 3, x + 3, y + 3), fill=dark); d.ellipse((x - 3, y - 3, x + 3, y + 2), fill=col); d.point((x - 1, y - 2), fill=lit); d.point((x - 2, y - 1), fill=lit)
    # start and select
    for y in (152, 159):
        d.rounded_rectangle((157, y, 169, y + 4), 2, fill='#2a2019'); d.rectangle((159, y + 1, 167, y + 2), fill='#5b4a3c')
    return im


def ground(c, w=128, h=32):
    im = Image.new('RGBA', (w, h))
    rim, light, mid, dark = c[3:]
    for y in range(h):
        for x in range(w):
            dx, dy = (x + .5 - w / 2) / (w / 2), (y + .5 - h * .46) / (h * .46)
            r = (dx * dx + dy * dy) ** .5
            if r <= 1:
                checker = (x + y) % 2 == 0
                if r > .93:
                    col = rim
                elif r > .84:
                    col = mix(rim, mid, .45)
                elif r > .62 or (r > .54 and checker):
                    col = mid
                else:
                    col = light if r < .30 or (r < .40 and checker) else mix(light, mid, .5)
                im.putpixel((x, y), (*(rgb(col) if isinstance(col, str) else col), 255))
            else:  # the ground's thickness, below its front edge
                dy2 = (y + .5 - h * .46 - 4) / (h * .46)
                if y > h * .46 and dx * dx + dy2 * dy2 <= 1:
                    im.putpixel((x, y), (*rgb(dark), 255))
    return im


def place(c, w=240, h=112):
    px = np.zeros((h, w, 3), np.uint8)
    for y in range(h):
        t = (y // 4) * 4 / (h - 4)
        col = mix(c[0], c[1], t / .5) if t < .5 else mix(c[1], c[2], (t - .5) / .5)
        if (y // 2) % 2:  # paired scanline bands
            col = mix(col, '#ffffff', .16) if sum(col) > 380 else mix(col, '#ffffff', .06)
        px[y] = col
    return Image.fromarray(px)


# ---- the console's apps ------------------------------------------------------------------------
INKS = dict(k='#2a2019', w='#fffdf4', g='#c4b48c', y='#ffc930', o='#d99c14', r='#e2382c', d='#96211a', s='#a3afc0', t='#e4ebf3', v='#8b4bf2', p='#5b28bd', l='#c9acff', n='#45b85e', m='#2a8443', b='#4d86d6')
APPS = ['''
................
...kkkkkkkkkk...
...kyyyyyyyyk...
...kykkkkkkyk...
...kykbbbbkyk...
...kykbrrbkyk...
...kykrrrrkyk...
...kykkwwkkyk...
...kykwwwwkyk...
...kykkkkkkyk...
...kywwwwwwyk...
...kykkkkwwyk...
...kywwwwwwyk...
...kyyyyyyyyk...
...kkkkkkkkkk...
................''', '''
................
.....kkkkkk.....
....kttsssdk....
...ktskkkkssk...
...ktk....ksk...
...ktk....ksk...
..kkkkkkkkkkkk..
..krrrrrrrrrdk..
..krrrrkkrrrdk..
..kkkkkwwkkkkk..
..kwwwkwwkwwgk..
..kwwwwkkwwwgk..
..kwwwwwwwwwgk..
..kggggggggggk..
..kkkkkkkkkkkk..
................''', '''
.......kk.......
.....kkllkk.....
...kkllllllkk...
..kllllllllllk..
..kkkllllllkkk..
..kvvkkllkkppk..
..kvvvvkkppppk..
..kvvvvvkppppk..
..kvwvvvkppppk..
..kvvwvwkppppk..
..kvvvwvkppppk..
..kkvvvvkpppkk..
....kkvvkpkk....
......kkkk......
................
................''', '''
................
............kk..
...........knnk.
...........knmk.
......kk...knmk.
......knk..knmk.
.kk...knmk.knmk.
.krk..knmk.knmk.
krrdk.knmk.knmk.
krrdk.knmk.kkk..
krrdk.kkk..kyk..
krrdk.kyk.kyyyk.
.kkk..kk.kyywyyk
.kdk.....kyyyyok
..k.......kyook.
...........kkk..''']

NAV = ['''
................
.......kk.......
......krrk......
.....krrrrk.....
....krrrrrrk....
...krrrrrrrrk...
..krrrrrrrrddk..
.krrrrrrrrrrddk.
.kkkkkkkkkkkkkk.
..kwwwwwwwwwgk..
..kwbbkwkkkwgk..
..kwbbkwkokwgk..
..kwkkkwkokwgk..
..kwwwwwkokwgk..
..kkkkkkkkkkkk..
................''', '''
................
....kkkkkkkkk...
....kbbbbbbbk...
..kkkkkkkkkbk...
..kyyyyyyykbk...
..kykkkkkykbk...
..kykbbbkykbk...
..kykbrbkykbk...
..kykrrrkykbk...
..kykkkkkykbk...
..kywwwwwykbk...
..kykkkkwykkk...
..kywwwwwyk.....
..kyyyyyyyk.....
..kkkkkkkkk.....
................''', '''
................
.kkkkkkkkkkkkkk.
.kbbwwbbwwbbwwk.
.kbbwwbbwwbbwwk.
.kbbwwbbwwbbwwk.
.kkbkkwkkbkkwkk.
..kyyyyyyyyyok..
..kywwwwykkkok..
..kywwwwykokok..
..kywwwwykokok..
..kyyyyyykokok..
..kyyyyyykkkok..
..kyyyyyyyyyok..
..kkkkkkkkkkkk..
................
................''', '''
................
.kkkkkk..kkkkkk.
.krrrdk..kyyyok.
.krrrdk..kyyyok.
.krrrdk..kyyyok.
.kddddk..kooook.
.kkkkkk..kkkkkk.
................
................
.kkkkkk..kkkkkk.
.knnnmk..kbbbbk.
.knnnmk..kbbbbk.
.knnnmk..kbbbbk.
.kmmmmk..kbbbbk.
.kkkkkk..kkkkkk.
................''']


def icons(arts):
    im = Image.new('RGBA', (16 * len(arts), 16))
    for i, art in enumerate(arts):
        for y, row in enumerate(art.strip('\n').split('\n')):
            for x, ch in enumerate(row):
                if ch != '.':
                    im.putpixel((i * 16 + x, y), (*rgb(INKS[ch]), 255))
    return im


BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16


def rays(w=240, h=160, frames=4, pairs=12):
    """light turning behind a card; one frame moves on by a quarter of a pair, so four of them loop"""
    y, x = np.mgrid[0:h, 0:w]
    a, r = np.arctan2(y - h / 2 + .5, x - w / 2 + .5) / (2 * np.pi), np.hypot(y - h / 2, x - w / 2)
    glow = np.tile(BAYER, (h // 4, w // 4)) < np.clip(1.25 - r / 62, 0, 1)
    out = np.zeros((h, w * frames, 3), np.uint8)
    for f in range(frames):
        lit = (a * pairs - f / frames) % 1 < .5
        out[:, f * w:(f + 1) * w] = np.where((lit | glow)[..., None], rgb('#ffee9c'), rgb('#ffcf33'))
    return Image.fromarray(out).quantize(4)


def burst(w=320, h=320, n=14):
    y, x = np.mgrid[0:h, 0:w]
    a, r = np.arctan2(y - h / 2 + .5, x - w / 2 + .5) / (2 * np.pi), np.hypot(y - h / 2, x - w / 2) / (w / 2)
    on = ((a * n) % 1 < .5) & (np.tile(BAYER, (h // 4, w // 4)) < np.clip((1 - r) * 2.2, 0, 1))
    out = np.zeros((h, w, 4), np.uint8)
    out[on] = (*rgb('#fff3a8'), 255)
    return Image.fromarray(out)


def epx(m):
    """Scale2x: twice the size, with the steps of a drawing smoothed instead of blown up"""
    p = np.pad(m, 1)
    c, up, right, left, down = p[1:-1, 1:-1], p[:-2, 1:-1], p[1:-1, 2:], p[1:-1, :-2], p[2:, 1:-1]
    out = np.zeros((m.shape[0] * 2, m.shape[1] * 2), bool)
    out[::2, ::2] = np.where((left == up) & (left != down) & (up != right), up, c)
    out[::2, 1::2] = np.where((up == right) & (up != left) & (right != down), right, c)
    out[1::2, ::2] = np.where((down == left) & (down != right) & (left != up), left, c)
    out[1::2, 1::2] = np.where((right == down) & (right != up) & (down != left), down, c)
    return out


def grow(m, r):
    """a drawing with a round outline of r pixels added"""
    p, out = np.pad(m, r), np.zeros((m.shape[0] + 2 * r, m.shape[1] + 2 * r), bool)
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            if dx * dx + dy * dy <= r * r + r * .8:
                out |= np.roll(p, (dy, dx), (0, 1))
    out |= np.roll(out, 1, 0) & np.roll(out, -1, 0)  # no pinholes where two outlines meet
    return out[r:-r, r:-r]


def word(text, doublings):
    """a word in the bold face of our own font (pixelfont.py)"""
    from pixelfont import glyphs
    font, x, dots = glyphs(True), 1, []
    for ch in text:
        px, adv = font[ch]
        dots += [(x + a, b + 3) for a, b in px]
        x += adv
    m = np.zeros((16, x + 1), bool)
    for a, b in dots:
        m[b, a] = True
    for _ in range(doublings):
        m = epx(m)
    return m


def logo(w=276, h=136):
    """the name as a game box prints it: two words with a side, and the version on a strip"""
    im = np.zeros((h, w, 4), np.uint8)

    def put(m, x, y, colour):
        yy, xx = np.nonzero(m)
        im[yy + y, xx + x] = (*rgb(colour), 255)

    def letters(m, x, y, bands, rings=(), deep=0, side=None, lit=None):
        m = np.pad(m, 14)
        x, y, tall = x - 14, y - 14, m.copy()
        for d in range(1, deep + 1):
            tall |= np.roll(m, d, 0)
        for r, colour in rings:
            put(grow(tall, r), x, y, colour)
        if deep:
            put(tall, x, y, side)
        rows = np.nonzero(m.any(1))[0]
        for upto, colour in bands:  # from the whole word down to its top band
            part = m.copy()
            part[rows[0] + round(upto * len(rows)):] = False
            put(part, x, y, colour)
        if lit:
            put(m & ~np.roll(m, 1, 0), x, y, lit)

    letters(word('Pokémon', 2), 8, 0, [(1, '#ffeeb0'), (.55, '#ffffff')], [(4, '#2a2019')], 3, '#2a62b4')
    letters(word('Showdown', 2), 8, 46, [(1, '#c22519'), (.7, '#e2382c'), (.3, '#ff6a55')], [(6, '#2a2019'), (4, '#fffdf4')], 3, '#7d1712', '#ffc3b5')
    on = word('Onchain', 1)
    strip = np.ones((27, on.shape[1] + 14), bool)
    strip[0, [0, -1]] = strip[-1, [0, -1]] = False
    x, y = w - strip.shape[1] - 6, 103
    put(grow(np.pad(strip, 4), 2), x - 4, y - 2, '#2a2019')
    put(strip, x, y + 2, '#17396f')
    put(strip[:-3], x, y, '#2a62b4')
    letters(on, x + 7, y - 4, [(1, '#ffffff')])
    return Image.fromarray(im)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    save('frame', frame(FRAME), 4)
    save('canvas', tile('#ffe76a', '#ffdd4a', BOLT), 2)
    save('ball', ball(14), 4)
    save('balls', counters(), 4)
    save('streaks', streaks(), 4)
    save('lens', lens(), 2)
    save('handheld', handheld(), 4)
    save('ball-xl', ball_xl(), 4)
    save('apps', icons(APPS))
    save('nav', icons(NAV))
    save('rays', rays())
    save('burst', burst())
    save('logo', logo(), 4)
    save('box-foe', hp_box(110, 28, 'right'))
    save('box-mine', hp_box(114, 38, 'left'))
    for name, c in PLACES.items():
        save(f'bg-{name}', place(c))
        save(f'pad-{name}', ground(c))
