# The look of the finished picture: light that bleeds, white that rolls off, the page's own black, a breath of grain.
# python grade.py <folder of exr> still <frame> <out.png>
# python grade.py <folder of exr> film <frames> <loop> <out.mkv> [start] [first]   the last <loop> frames melt into the first; begins at <start>; the folder's frames count from <first>
import sys, subprocess as sp, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from concurrent.futures import ThreadPoolExecutor
src, mode = sys.argv[1:3]; BLACK = 10 / 255
def size(p): w, h = sp.run(['ffprobe', '-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', p], capture_output=True, text=True).stdout.strip().split(',')[:2]; return int(w), int(h)
def raw(b, w, h): g, bl, r = np.frombuffer(b, np.float32).reshape(3, h, w); return np.stack([r, g, bl], -1)
def load(p, w, h): return raw(sp.run(['ffmpeg', '-v', 'error', '-i', p, '-f', 'rawvideo', '-pix_fmt', 'gbrpf32le', '-'], capture_output=True).stdout, w, h)
def up(a, w, h): return np.stack([np.asarray(Image.fromarray(a[..., i]).resize((w, h), Image.BICUBIC)) for i in range(3)], -1)
def srgb(y): return np.where(y <= .0031308, y * 12.92, 1.055 * np.power(np.maximum(y, 1e-8), 1 / 2.4) - .055)
def grade(x, seed=0):
    x = np.nan_to_num(np.maximum(x, 0)); h, w, _ = x.shape; k = max(1, w // 480); q = x[:h // k * k, :w // k * k].reshape(h // k, k, w // k, k, 3).mean((1, 3))
    hot = np.maximum(q - .85, 0); hot = hot / (1 + .10 * hot)   # what is brighter than white bleeds into the air around it
    g = sum(a * np.stack([gaussian_filter(hot[..., i], s) for i in range(3)], -1) for a, s in ((.20, 1.6), (.13, 6), (.09, 22)))
    x = x + up(g.astype(np.float32), w, h)
    m = x.max(-1, keepdims=True); x = np.where(m > 1, x + (m - 1) * .10, x)          # very bright colours turn towards white, as on film
    s = .70; x = np.where(x < s, x, s + (1 - s) * (1 - np.exp(-(x - s) / (1 - s))))
    y = srgb(np.clip(x, 0, 1)); y = BLACK + (1 - BLACK) * y                             # its black is the page's
    return y + np.random.default_rng(seed).normal(0, .35 / 255, y.shape[:2] + (1,))    # a breath of grain, so dark tones never band (make.mjs lets the AV1 decoder add the rest)
if mode == 'still':
    f = int(sys.argv[3]); w, h = size(f'{src}/{f:04d}.exr'); Image.fromarray((np.clip(grade(load(f'{src}/{f:04d}.exr', w, h), f), 0, 1) * 255 + .5).astype(np.uint8)).save(sys.argv[4])
else:
    N, D, out = int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]; at, first_ = (int(a) for a in (sys.argv[6:] + ['0', '0'][len(sys.argv[6:]):])); w, h = size(f'{src}/{first_:04d}.exr')
    order = [first_ + (i + at) % N for i in range(N)]
    def frame(i): return load(f'{src}/{order[i]:04d}.exr', w, h)
    wr = sp.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb48le', '-s', f'{w}x{h}', '-r', '30', '-i', '-', '-c:v', 'ffv1', '-pix_fmt', 'gbrp16le', out], stdin=sp.PIPE); first = None
    with ThreadPoolExecutor(4) as ex:
        todo = []; i = 0
        def flush(k):
            while len(todo) > k: wr.stdin.write(todo.pop(0).result())
        while i < N:
            first = frame(0) if first is None else first
            def job(i=i):
                y = grade(frame(i), i); a = (i - (N - D) + 1) / (D + 1)
                if a > 0: a = a * a * (3 - 2 * a); y = y * (1 - a) + grade(first, i) * a
                return (np.clip(y, 0, 1) * 65535 + .5).astype('<u2').tobytes()
            todo.append(ex.submit(job)); flush(6); i += 1
        flush(0)
    wr.stdin.close(); wr.wait(); print(out, i, 'frames')
