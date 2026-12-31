# blender --background --python arena-grade.py -- <a.exr> <b.exr> <pot.exr> <name>:<a>,<b>,<pot> ...   mixes the three lights and writes <name>.png
# a name that ends in + is written as it is, without the tone curve: the battle's stage adds the lights up itself (components/battle/roomPicture.ts)
import bpy, numpy as np, sys
argv = sys.argv[sys.argv.index('--') + 1:]
def load(p):
    im = bpy.data.images.load(p); im.colorspace_settings.name = 'Non-Color'; w, h = im.size; return np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4)[..., :3]
A, B, P = (load(__import__('os').path.abspath(p)) for p in argv[:3])
def srgb(y): return np.where(y <= .0031308, y * 12.92, 1.055 * np.power(np.maximum(y, 1e-8), 1 / 2.4) - .055)
def tone(x):  # a soft shoulder, so highlights roll off and the cards keep their colours
    x = np.maximum(x, 0); k = .72; return srgb(np.where(x < k, x, k + (1 - k) * (1 - np.exp(-(x - k) / (1 - k)))))
for spec in argv[3:]:
    name, k = spec.split(':'); a, b, p = map(float, k.split(',')); mix = A * a + B * b + P * p; out = srgb(np.clip(mix, 0, 1)) if name.endswith('+') else tone(mix); name = name.rstrip('+'); h, w, _ = out.shape
    im = bpy.data.images.new(name, w, h); im.colorspace_settings.name = 'sRGB'; px = np.ones((h, w, 4), dtype=np.float32); px[..., :3] = out; im.pixels = px.ravel(); im.filepath_raw = __import__('os').path.abspath(name + '.png'); im.file_format = 'PNG'; im.save(); print('OUT', name, [round(float(q), 3) for q in np.percentile(out, (5, 50, 95, 99.5))])
