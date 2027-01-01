# blender --background --python arena-scene.py -- <mode> <out> <width> <height> <samples> <view>
# mode: a | b | pot: which lights are on, your side's, their side's, or the even one for both (arena-grade.py mixes them)
# view: arena | arenatall (two platforms side by side) | fight | fighttall (a battle as the games frame it: yours close,
# theirs further off; 1.2 times wider than the screen shows, so the camera can move) | stand (one platform alone: a is its
# light, b its ring in white, for a page to colour)
import bpy, bmesh, math, sys, os
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]
mode, out, W, H, spp, view = argv[0], argv[1], int(argv[2]), int(argv[3]), int(argv[4]), argv[5]
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'OPTIX'; prefs.get_devices()
for d in prefs.devices: d.use = d.type == 'OPTIX'
c = sc.cycles; c.device = 'GPU'; c.samples = spp; c.use_adaptive_sampling = True; c.adaptive_threshold = 0.012; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'
c.max_bounces = 10; c.caustics_reflective = False; c.caustics_refractive = False; c.sample_clamp_indirect = 6; c.blur_glossy = 0.4
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W, H, 100
sc.view_settings.view_transform = 'Raw'
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0, 0, 0, 1)

def mat(name, **k):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    for key, v in k.items():
        b.inputs[key].default_value = v
    return m, b, m.node_tree
def add(name, me, m, loc=(0, 0, 0), parent=None, smooth=True):
    o = bpy.data.objects.new(name, me); sc.collection.objects.link(o); o.location = loc; o.parent = parent
    if m: me.materials.append(m)
    if smooth: [setattr(p, 'use_smooth', True) for p in me.polygons]
    return o
def area(name, loc, aim, size, power, color=(1, 1, 1), sy=None, spread=180):
    l = bpy.data.lights.new(name, 'AREA'); l.energy = power; l.color = color; l.size = size; l.spread = math.radians(spread)
    if sy: l.shape = 'RECTANGLE'; l.size_y = sy
    o = bpy.data.objects.new(name, l); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False
    return o

cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
def look(loc, aim, lens, f=None, focus=None):
    co.location = loc; co.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); cam.lens = lens
    if f: cam.dof.use_dof = True; cam.dof.aperture_fstop = f; cam.dof.focus_distance = focus

fight = view.startswith('fight')
# where the platforms stand, seen from above; the battle's stage (components/battle/stage.ts) has the same numbers
spots = {'arena': ((-.98, -.10), (.98, -.10)), 'arenatall': ((-.60, -.10), (.60, -.10)), 'fight': ((-.84, -.62), (.90, .80)), 'fighttall': ((-.62, -.75), (.66, .85)), 'stand': ((0, 0), (0, 0))}[view]
R = {'arena': .52, 'arenatall': .40, 'fight': .62, 'fighttall': .66, 'stand': .62}[view]
mid = (Vector(spots[0]) + Vector(spots[1])) / 2   # what both sides put up meets here
# a low round platform each, with a ring of light let into its top
plat, _, _ = mat('plat', **{'Base Color': (.020, .020, .020, 1), 'Roughness': .34, 'Coat Weight': .4, 'Coat Roughness': .15})
for at in set(spots):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=160, radius1=R, radius2=R, depth=.05); me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free()
    o = add('p', me, plat, (*at, .025)); bv = o.modifiers.new('b', 'BEVEL'); bv.width = .012; bv.segments = 4; bv.limit_method = 'ANGLE'
# the table: near-black, polished enough to give the lights back softly
me = bpy.data.meshes.new('t'); me.from_pydata([(-14, -8, 0), (14, -8, 0), (14, 12, 0), (-14, 12, 0)], [], [(0, 1, 2, 3)]); tm, tb, tt = mat('table', **{'Base Color': (.006, .006, .0065, 1), 'Roughness': 0.20, 'Specular IOR Level': 0.45}); table = add('table', me, tm, smooth=False)
n = tt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 70; n.inputs['Detail'].default_value = 5; mr = tt.nodes.new('ShaderNodeMapRange'); mr.inputs[3].default_value = .13; mr.inputs[4].default_value = .23
tc = tt.nodes.new('ShaderNodeTexCoord'); tt.links.new(tc.outputs['Object'], n.inputs['Vector']); tt.links.new(n.outputs[0], mr.inputs[0]); tt.links.new(mr.outputs[0], tb.inputs['Roughness'])
# a wall far behind, only there to catch a little light
wl = bpy.data.meshes.new('w'); wl.from_pydata([(-14, 4, 0), (14, 4, 0), (14, 4, 9), (-14, 4, 9)], [], [(0, 1, 2, 3)]); wm, _, _ = mat('wall', **{'Base Color': (.035, .035, .037, 1), 'Roughness': 1.0}); add('wall', wl, wm, smooth=False)
if view == 'fight': look((0, -5.2, 1.9), (0, 0, .44), 58 / 1.2, 9, 5.4)
elif view == 'fighttall': look((0, -5.0, 2.5), (0, 0, .30), 62 / 1.2, 9, 5.4)
elif view == 'stand': look((0, -5.2, 1.55), (0, 0, .02), 110)
else: look((0, -5.2, 1.55), (0, 0, .50), 62 if view == 'arenatall' else 58, 9, 5.2)
WARM, COOL = (1.0, .50, .20), (.22, .56, 1.0)
def glow(name, verts, faces, col, k, loc=(0, 0, 0)):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*col, 1); e.inputs[1].default_value = k; o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(e.outputs[0], o.inputs[0]); add(name, me, m, loc, smooth=False)
def ring(at, col):
    n = 200; ps = [((R - .035 - k * .010) * math.cos(6.28318531 * i / n), (R - .035 - k * .010) * math.sin(6.28318531 * i / n), 0) for i in range(n) for k in (0, 1)]
    glow('ring', ps, [(2 * i, 2 * ((i + 1) % n), 2 * ((i + 1) % n) + 1, 2 * i + 1) for i in range(n)], col, 1.5, (*at, .0515))
def line(at, col): # what this side puts up runs to the middle along a thin line of light let into the table
    d = (mid - Vector(at)).normalized(); p, q, nn = Vector(at) + d * (R + .03), mid, Vector((-d.y, d.x)) * .0052
    glow('line', [(*v, .0015) for v in (p - nn, p + nn, q + nn, q - nn)], [(0, 1, 2, 3)], col, 1.15)
if view == 'stand':
    if mode == 'b': ring((0, 0), (1, 1, 1))
    else: area('key', (0, -1.1, 2.6), (0, 0, 0), .7, 40, sy=.7, spread=52); [area('edge', (s * 2.6, 1.3, .7), (0, 0, .05), .4, 14, sy=1.6) for s in (-1, 1)]
elif mode == 'pot':
    area('spot', (mid.x - .2, mid.y - .9, 2.2), (*mid, 0), .8, 5 if fight else 9, sy=.5, spread=80); area('ceiling', (0, 1.6, 2.9), (0, .3, 0), 3.4, 4.5, sy=.8).visible_glossy = view != 'fighttall'   # there the floor would mirror it, as a white bar
else:
    s, col = (-1, WARM) if mode == 'a' else (1, COOL); qx, qy = spots[s > 0]; ring((qx, qy), col); line((qx, qy), col)
    area('key', (qx * 1.05, qy - 1.1, 2.6), (qx, qy, 0), .7, 34 * (R / .52) ** 2 if fight else 34, (1, .95, .90) if s < 0 else (.92, .97, 1), sy=.7, spread=60)   # a pool of light on the platform and the table round it
    area('back', (s * 1.9, 2.6, .35), (s * 1.6, 4, 1.0), 1.8, 13, col, sy=.5)                                                        # the wall behind that side
    area('edge', (s * (4.3 if fight else 2.9), qy + 1.3, .7), (qx, qy, .05), .4, 34 if fight else 16, col, sy=1.6)
sc.render.image_settings.file_format = 'OPEN_EXR'
sc.render.filepath = out; bpy.ops.render.render(write_still=True); print('DONE', out)
