# python flash.py <film>...   fails if a film flashes in a way that can bring on a seizure (WCAG 2.3.1): more than three times
# within a second, over a quarter of any 10 degrees of view (341x256 of a 1024 px wide picture), in brightness or in deep red.
# It also says how much of a view flickers that fast with every spot in its own time, as fire does: allowed, but keep it low.
import subprocess as sp, sys, numpy as np
from scipy.ndimage import uniform_filter
FPS = 30
def film(p, W, H):
    b = sp.run(['ffmpeg', '-v', 'error', '-i', p, '-vf', f'scale={W}:{H}:flags=area,format=rgb24', '-f', 'rawvideo', '-'], capture_output=True).stdout
    a = np.frombuffer(b, np.uint8).reshape(-1, H, W, 3) / 255.; a = np.concatenate([a, a[:FPS]]); return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)  # it loops
def turns(x, step, bright=9):
    """+1 or -1 where a spot has just gone up or down by a step since it last turned"""
    ext = x[0].copy(); d = np.zeros(ext.shape, int); ev = np.zeros(x.shape, np.int8); lo = ext.copy(); hi = ext.copy()
    for i in range(1, len(x)):
        v = x[i]; lo = np.minimum(lo, v); hi = np.maximum(hi, v)
        dn = (d >= 0) & (hi - v >= step) & (v < bright); up = (d <= 0) & (v - lo >= step) & (lo < bright)
        ev[i][dn] = -1; ev[i][up & ~dn] = 1; new = dn | up; d = np.where(dn, -1, np.where(up, 1, d)); lo = np.where(new, v, lo); hi = np.where(new, v, hi)
        lo = np.where(d < 0, np.minimum(lo, v), lo); hi = np.where(d > 0, np.maximum(hi, v), hi)
    return ev
def per_second(t): c = np.cumsum(np.concatenate([np.zeros((1, *t.shape[1:]), int), t.astype(int)]), 0); return (c[FPS:] - c[:-FPS]) // 2
def share(e, view): return np.stack([uniform_filter(f.astype(np.float32), view, mode='constant') for f in e])
def together(ev, view):
    """flashes a second that a quarter of a view makes in step, give or take a frame"""
    side = [share(e | np.roll(e, 1, 0) | np.roll(e, -1, 0), view) for e in (ev == 1, ev == -1)]; net = side[0] - side[1]; last = np.zeros(ev.shape[1:], int); t = np.zeros(ev.shape, bool)
    for i, m in enumerate(net): now = np.where(m >= .25, 1, np.where(m <= -.25, -1, last)); t[i] = now != last; last = now
    return per_second(t)
bad = False
for p in sys.argv[1:]:
    worst = {'brightness': (0, 0), 'deep red': (0, 0)}; own = 0
    for W, H in ((128, 64), (64, 32)):                                  # spots of 8 and of 16 px
        a = film(p, W, H); view = (H // 2, W // 3); red = np.where(a[..., 0] >= .8 * a.sum(-1), np.maximum(a[..., 0] - a[..., 1] - a[..., 2], 0), 0)
        for name, ev in (('brightness', turns(a @ np.array([.2126, .7152, .0722]), .1, .8)), ('deep red', turns(red, 20 / 320))):
            n = together(ev, view).reshape(len(a) - FPS + 1, -1).max(1); worst[name] = max(worst[name], (int(n.max()), n.argmax() / FPS)); own = max(own, share((per_second(ev != 0) > 3)[::3], view).max())
    bad |= max(w[0] for w in worst.values()) > 3
    print(p, f'{len(a) - FPS} frames;', '; '.join(f'{k}: at most {n} flashes in a second' + (f' (at {s:.1f} s)' if n else '') for k, (n, s) in worst.items()) + f'; {own:.0%} of a view flickers')
sys.exit(int(bad))
