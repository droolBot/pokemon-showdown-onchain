# The landing's three films, in the room the battles are fought in (../arena-scene.py): real cards, the battle sprites,
# and the words standing in the room as letters. This file is the room and the tools; reserve.py, pick.py and pot.py are
# the films. make.mjs renders and encodes them, from the folder that holds tex/ (prepare.py).
# blender --background --python films.py -- <film> <out folder> <width> <height> <samples> <first frame> <last> [tall]
import bpy, bmesh, json, math, os, random, sys
import numpy as np
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]
film, out, W, H, spp, F0, F1 = argv[0], os.path.abspath(argv[1]), *map(int, argv[2:7])
tall = 'tall' in argv[7:]; TEX = os.path.abspath('tex')     # tall: the closer picture for phones, without the words
FPS = 30; LEN = {'reserve': 286, 'pick': 234, 'pot': 732}[film]
WARM, COOL, WHITE = (1.0, .50, .20), (.22, .56, 1.0), (1.0, .97, .93)

bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'OPTIX'; prefs.get_devices()
for d in prefs.devices: d.use = d.type == 'OPTIX'
c = sc.cycles; c.device = 'GPU'; c.samples = spp; c.use_adaptive_sampling = True; c.adaptive_threshold = 0.02; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = True
c.max_bounces = 6; c.diffuse_bounces = 2; c.glossy_bounces = 3; c.transparent_max_bounces = 12; c.caustics_reflective = False; c.caustics_refractive = False; c.sample_clamp_indirect = 5; c.sample_clamp_direct = 40; c.blur_glossy = 0.4
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, H, 100
sc.render.fps = FPS; sc.frame_start, sc.frame_end = 0, LEN - 1
sc.render.use_motion_blur = True; sc.render.motion_blur_position = 'START'; sc.render.motion_blur_shutter = .55; sc.render.use_persistent_data = True
sc.view_settings.view_transform = 'Raw'
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1)

# ---------- small tools ----------
CUTS = set()                                                            # frames that open a new shot
clamp = lambda x, a=0., b=1.: max(a, min(b, x))
def run(t, a, b): return clamp((t - a) / (b - a))                      # how far t is from a to b
def soft(x): return x * x * (3 - 2 * x)
def outq(x, k=3): return 1 - (1 - x) ** k
def back(x, s=1.7): return 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2  # goes a little too far and comes back
def mix(a, b, x): return a + (b - a) * x
def shake(t, t0, amp, dur=.6, f=19): return amp * math.exp(-5 * (t - t0) / dur) * math.sin(f * (t - t0)) if t > t0 else 0.
def bake(target, prop, fn, const=False):
    """keys for every frame, so whatever moves is also blurred by its movement"""
    bpy.context.preferences.edit.keyframe_new_interpolation_type = 'CONSTANT' if const else 'LINEAR'; v = [fn(f / FPS) for f in range(LEN)]
    for f in range(LEN):
        if 0 < f < LEN - 1 and v[f] == v[f - 1] == v[f + 1]: continue
        setattr(target, prop, v[f]); target.keyframe_insert(prop, frame=f)
def mat(name, **k):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    for key, val in k.items(): b.inputs[key].default_value = val
    return m, b, m.node_tree
def add(name, me, *ms, loc=(0, 0, 0), parent=None, smooth=False):
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); o.location = loc; o.parent = parent
    for m in ms: me.materials.append(m)
    if smooth: [setattr(p, 'use_smooth', True) for p in me.polygons]
    return o
def area(loc, aim, size, power, color=WHITE, sy=None, spread=180, glossy=True):
    l = bpy.data.lights.new('l', 'AREA'); l.energy = power if not callable(power) else 0; l.color = color; l.size = size; l.spread = math.radians(spread)
    if sy: l.shape = 'RECTANGLE'; l.size_y = sy
    o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False; o.visible_glossy = glossy
    if callable(power): bake(l, 'energy', power)
    return o
def bulb(pos, energy, color, r=.12):
    l = bpy.data.lights.new('b', 'POINT'); l.color = color; l.shadow_soft_size = r; o = bpy.data.objects.new('b', l); sc.collection.objects.link(o); o.visible_camera = False; o.visible_glossy = False
    if callable(pos): bake(o, 'location', pos)
    else: o.location = pos
    if callable(energy): bake(l, 'energy', energy)
    else: l.energy = energy
    return o
def tex(nt, path, closest=False):
    n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(os.path.join(TEX, path)); n.interpolation = 'Closest' if closest else 'Cubic'; n.extension = 'CLIP' if closest else 'EXTEND'; return n
def glow(name, verts, faces, col, k, loc=(0, 0, 0)):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*col, 1); o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(e.outputs[0], o.inputs[0]); ob = add(name, me, m, loc=loc)
    if callable(k): bake(e.inputs[1], 'default_value', k)
    else: e.inputs[1].default_value = k
    return ob, e

# ---------- the room ----------
me = bpy.data.meshes.new('t'); me.from_pydata([(-20, -9, 0), (20, -9, 0), (20, 14, 0), (-20, 14, 0)], [], [(0, 1, 2, 3)]); tm, tb, tt = mat('table', **{'Base Color': (.006, .006, .0065, 1), 'Specular IOR Level': .45}); add('table', me, tm)
n = tt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 70; n.inputs['Detail'].default_value = 5; mr = tt.nodes.new('ShaderNodeMapRange'); mr.inputs[3].default_value = .13; mr.inputs[4].default_value = .23
tc = tt.nodes.new('ShaderNodeTexCoord'); tt.links.new(tc.outputs['Object'], n.inputs['Vector']); tt.links.new(n.outputs[0], mr.inputs[0]); tt.links.new(mr.outputs[0], tb.inputs['Roughness'])
plat = mat('plat', **{'Base Color': (.020, .020, .020, 1), 'Roughness': .34, 'Coat Weight': .4, 'Coat Roughness': .15})[0]
def platform(at, R, col, k):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=160, radius1=R, radius2=R, depth=.05); me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free()
    o = add('p', me, plat, loc=(*at, .025), smooth=True); bv = o.modifiers.new('b', 'BEVEL'); bv.width = .012; bv.segments = 4; bv.limit_method = 'ANGLE'
    N = 200; ps = [((R - .035 - j * .010) * math.cos(6.28318531 * i / N), (R - .035 - j * .010) * math.sin(6.28318531 * i / N), 0) for i in range(N) for j in (0, 1)]
    return glow('ring', ps, [(2 * i, 2 * ((i + 1) % N), 2 * ((i + 1) % N) + 1, 2 * i + 1) for i in range(N)], col, k, (*at, .0515))
def beam(p, q, col, k, wide=.0052, z=.0015):
    p, q = Vector(p), Vector(q); d = (q - p).normalized(); nn = Vector((-d.y, d.x)) * wide
    return glow('line', [(*v, z) for v in (p - nn, p + nn, q + nn, q - nn)], [(0, 1, 2, 3)], col, k)

cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
def look(loc, aim, lens):
    """both may move: functions of time"""
    cam.lens = lens; f = loc if callable(loc) else (lambda t: loc); g = aim if callable(aim) else (lambda t: aim)
    bake(co, 'location', lambda t: tuple(f(t))); co.rotation_mode = 'XYZ'
    bake(co, 'rotation_euler', lambda t: tuple((Vector(g(t)) - Vector(f(t))).to_track_quat('-Z', 'Y').to_euler()))

# ---------- a real card ----------
def card(id, h=1.25, lit=.10, dark=False):
    """its scan on a card's body, standing on the middle of its lower edge, face to -y"""
    wd, T, r = h * 63 / 88, h * .0095, h * .0385; pts = []
    for cx, cz, a0 in ((wd / 2 - r, h - r, 0), (-wd / 2 + r, h - r, 90), (-wd / 2 + r, r, 180), (wd / 2 - r, r, 270)):
        pts += [(cx + r * math.cos(math.radians(a0 + 90 * i / 12)), cz + r * math.sin(math.radians(a0 + 90 * i / 12))) for i in range(13)]
    N = len(pts); vs = [(x, -T / 2, z) for x, z in pts] + [(x, T / 2, z) for x, z in pts]
    me = bpy.data.meshes.new('card'); me.from_pydata(vs, [], [tuple(range(N))[::-1], tuple(range(N, 2 * N))] + [(i, (i + 1) % N, N + (i + 1) % N, N + i) for i in range(N)])
    uv = me.uv_layers.new(name='UV')
    for p in me.polygons:
        p.material_index = min(p.index, 2)
        for li in p.loop_indices: v = me.vertices[me.loops[li].vertex_index].co; uv.data[li].uv = (v.x / wd + .5, v.z / h)
    fm, fb, ft = mat('face', **{'Roughness': .42, 'Coat Weight': .55, 'Coat Roughness': .09}); im = tex(ft, id + '.png'); ft.links.new(im.outputs[0], fb.inputs['Base Color']); ft.links.new(im.outputs[0], fb.inputs['Emission Color']); fb.inputs['Emission Strength'].default_value = lit
    bm_, _, _ = mat('back', **{'Base Color': (.005, .005, .006, 1), 'Roughness': .5, 'Coat Weight': .12}); em_, _, _ = mat('edge', **{'Base Color': (.62, .60, .56, 1), 'Roughness': .6})
    o = add('card ' + id, me, fm, bm_, em_); o.rotation_mode = 'XYZ'; return o, fb

# ---------- its Pokémon, as the battles show it ----------
MON = json.load(open(os.path.join(TEX, 'sprites.json')))
def mon(name, px, flip=False, base=.80, clock=None, flash=(1, 1, 1)):
    """the sprite on a plane standing on the middle of its lower edge; `clock` says which moment of its animation is seen"""
    s = MON[name]; wd, h = s['w'] * px, s['h'] * px; me = bpy.data.meshes.new(name); me.from_pydata([(-wd / 2, 0, -px), (wd / 2, 0, -px), (wd / 2, 0, h - px), (-wd / 2, 0, h - px)], [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new(name='UV'); us = [(1, 0), (0, 0), (0, 1), (1, 1)] if flip else [(0, 0), (1, 0), (1, 1), (0, 1)]
    for li, u in enumerate(us): uv.data[li].uv = u
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); N, L = nt.nodes.new, nt.links.new
    co_, mp, im = N('ShaderNodeTexCoord'), N('ShaderNodeMapping'), tex(nt, name + '.png', True); mp.inputs['Scale'].default_value = (1 / s['cols'], 1 / s['rows'], 1); L(co_.outputs['UV'], mp.inputs['Vector']); L(mp.outputs[0], im.inputs[0])
    white = N('ShaderNodeMix'); white.data_type = 'RGBA'; white.inputs[7].default_value = (*flash, 1); L(im.outputs[0], white.inputs[6])
    em, df, ad, tr, mx, o_ = N('ShaderNodeEmission'), N('ShaderNodeBsdfDiffuse'), N('ShaderNodeAddShader'), N('ShaderNodeBsdfTransparent'), N('ShaderNodeMixShader'), N('ShaderNodeOutputMaterial')
    L(white.outputs[2], em.inputs[0]); dim = N('ShaderNodeMix'); dim.data_type = 'RGBA'; dim.inputs[0].default_value = .66; dim.inputs[7].default_value = (0, 0, 0, 1); L(white.outputs[2], dim.inputs[6]); L(dim.outputs[2], df.inputs[0]); em.inputs[1].default_value = base; L(em.outputs[0], ad.inputs[0]); L(df.outputs[0], ad.inputs[1])
    L(im.outputs[1], mx.inputs[0]); L(tr.outputs[0], mx.inputs[1]); L(ad.outputs[0], mx.inputs[2]); L(mx.outputs[0], o_.inputs[0])
    ends = np.cumsum(s['ms']); total = float(ends[-1])
    def cell(t):
        i = int(np.searchsorted(ends, (clock(t) if clock else t) * 1000 % total, side='right')) % s['n']; return (i % s['cols'] / s['cols'], 1 - (i // s['cols'] + 1) / s['rows'], 0)
    bake(mp.inputs['Location'], 'default_value', cell, const=True)
    o = add(name, me, m); o.rotation_mode = 'XYZ'; return o, white.inputs[0], em.inputs[1]
def group(objs):
    e = bpy.data.objects.new('g', None); sc.collection.objects.link(e); e.rotation_mode = 'XYZ'
    for o in objs: o.parent = e
    return e
def seen(o, fn):
    bake(o, 'hide_render', lambda t: not fn(t), const=True)

# ---------- words ----------
TYPE = json.load(open(os.path.join(TEX, 'type.json'), encoding='utf8')); FONT = bpy.data.fonts.load(os.path.join(TEX, 'archivo.ttf'))
def glyph(ch, deep):
    cu = bpy.data.curves.new('g', 'FONT'); cu.body = ch; cu.font = FONT; cu.size = 1; cu.extrude = deep; cu.resolution_u = 10; o = bpy.data.objects.new('g', cu); sc.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    for v in me.vertices: x, y, z = v.co; v.co = (x, -z, y)       # stand it up, face to -y
    return me
UNIT = None
def words(s, em, at, k=.95, deep=.05, edge=(.30, .30, .30)):
    """a line centred on `at`, one object a letter, each standing on its baseline; k = how much light the letters give"""
    global UNIT
    if UNIT is None: g = glyph('H', 0); UNIT = TYPE['cap'] / max(v.co.z for v in g.vertices)
    m = bpy.data.materials.new('type'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.86, .86, .86, 1); b.inputs['Roughness'].default_value = .38; b.inputs['Emission Color'].default_value = (1, 1, 1, 1)
    if callable(k): bake(b.inputs['Emission Strength'], 'default_value', k)
    else: b.inputs['Emission Strength'].default_value = k
    side = mat('side', **{'Base Color': (*edge, 1), 'Roughness': .35, 'Coat Weight': .5})[0]; t = TYPE[s]; objs = []
    for ch, x in t['at']:
        if ch == ' ': continue
        me = glyph(ch, deep); me.materials.clear(); me.materials.append(m); me.materials.append(side)
        for p in me.polygons: p.material_index = 0 if p.normal.y < -.9 else 1
        o = bpy.data.objects.new(ch, me); sc.collection.objects.link(o); o.scale = (em * UNIT,) * 3; o.location = (at[0] + (x - t['w'] / 2) * em, at[1], at[2]); o.rotation_mode = 'XYZ'; o['x'] = o.location.x; objs.append(o)
    return objs

# ---------- fire, sparks: square like the sprites' own pixels, worked out anew for every frame ----------
class Bits:
    def __init__(self, n, px):
        self.n, self.px, self.jobs = n, px, []; v = np.zeros((n * 4, 3), np.float32); me = self.me = bpy.data.meshes.new('fx'); me.from_pydata(v.tolist(), [], [(4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 3) for i in range(n)])
        self.col = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); m = bpy.data.materials.new('fx'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
        a, e, o = nt.nodes.new('ShaderNodeVertexColor'), nt.nodes.new('ShaderNodeEmission'), nt.nodes.new('ShaderNodeOutputMaterial'); a.layer_name = 'col'; nt.links.new(a.outputs[0], e.inputs[0]); nt.links.new(e.outputs[0], o.inputs[0]); e.inputs[1].default_value = 1; m.cycles.emission_sampling = 'NONE'
        self.ob = add('fx', me, m); self.ob.visible_shadow = False; self.ob.visible_diffuse = False
        bpy.app.handlers.frame_change_pre.append(self.set)
    def set(self, scene, *_):
        t = scene.frame_current / FPS; P, S, C = [], [], []
        for j in self.jobs:
            r = j(t)
            if r is not None and len(r[0]): P.append(r[0]); S.append(r[1]); C.append(r[2])
        co_ = np.zeros((self.n * 4, 3), np.float32); co_[:, 2] = -5; cl = np.zeros((self.n * 4, 4), np.float32); cl[:, 3] = 1
        if P:
            p, s, q = np.concatenate(P)[:self.n], np.concatenate(S)[:self.n], np.concatenate(C)[:self.n]; g = self.px
            s = np.maximum(1, np.round(s / g)) * g; p = p.copy(); p[:, 0] = np.round(p[:, 0] / g) * g; p[:, 2] = np.maximum(np.round(p[:, 2] / g) * g, s / 2 + .002); k = len(p)
            for i, (dx, dz) in enumerate(((-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5))): co_[i:4 * k:4] = p + np.stack([dx * s, np.zeros(k), dz * s], 1); cl[i:4 * k:4, :3] = q
        self.me.vertices.foreach_set('co', co_.ravel()); self.col.data.foreach_set('color', cl.ravel()); self.me.update()
def ramp(tab, u): return np.stack([np.interp(u, tab[:, 0], tab[:, i]) for i in (1, 2, 3)], 1)
def burst(at, t0, n, speed, life, tab, seed=2, up=.6, g=-1.6, size=(.02, .055), flat=1., drag=2.2):
    rng = np.random.default_rng(seed); d = rng.normal(size=(n, 3)); d /= np.linalg.norm(d, axis=1)[:, None]; d *= np.array([1, .55, 1]); d[:, 2] = np.abs(d[:, 2]) * flat + .1; v = d * speed * rng.uniform(.25, 1, (n, 1)); v[:, 2] += up * rng.uniform(.2, 1, n); L = life * rng.uniform(.4, 1, n); s = rng.uniform(*size, n); at = np.array(at)
    def job(t):
        a = t - t0; on = (a > 0) & (a < L)
        if a <= 0 or not on.any(): return None
        e = (1 - math.exp(-drag * a)) / drag; pos = at + v[on] * e; pos[:, 2] += .5 * g * a * a; pos[:, 2] = np.abs(pos[:, 2]); return pos, s[on] * (1 - .6 * (a / L[on])), ramp(tab, a / L[on])
    return job
def embers(box, t0, t1, rate, tab, seed=3, rise=.28, life=2.2, size=(.012, .026)):
    rng = np.random.default_rng(seed); n = int((t1 - t0) * rate); born = rng.uniform(t0, t1, n); r = rng.uniform(size=(n, 5)); lo, hi = map(np.array, box)
    def job(t):
        a = t - born; L = life * (.5 + .5 * r[:, 3]); on = (a > 0) & (a < L)
        if not on.any(): return None
        a, L, q = a[on], L[on], r[on]; pos = lo + (hi - lo) * q[:, :3]; pos[:, 2] += rise * a * (.5 + q[:, 4]); pos[:, 0] += .07 * np.sin(2.4 * a + 9 * q[:, 4]); u = a / L; return pos, (size[0] + (size[1] - size[0]) * q[:, 3]) * np.minimum(1, 4 * (1 - u)), ramp(tab, .25 + .75 * u) * np.minimum(1, 6 * a / L)[:, None]
    return job

exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), f'{film}.py'), encoding='utf8').read())

for a in bpy.data.actions:                                              # nothing smears across a cut
    for bag in (b for l in a.layers for st in l.strips for b in st.channelbags):
        for k in (k for fc in bag.fcurves for k in fc.keyframe_points):
            if round(k.co.x) + 1 in CUTS: k.interpolation = 'CONSTANT'
sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_mode = 'RGB'; sc.render.image_settings.color_depth = '16'; sc.render.image_settings.exr_codec = 'ZIP'
os.makedirs(out, exist_ok=True)
for f in range(F0, F1 + 1):
    p = os.path.join(out, f'{f:04d}.exr')
    if os.path.exists(p): continue                                      # stopped halfway? the same command goes on
    sc.frame_set(f); sc.render.filepath = p; bpy.ops.render.render(write_still=True)
