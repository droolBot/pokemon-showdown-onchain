# blender --background --python scene.py -- <mode> <out> <width> <height> <samples> [view]
# mode: a | b | pot (which lights are on) | ball (the ball alone, clear background)
# view: wide | tall (the landing's picture) | arena | arenatall (two platforms, the pot between them) | fight | fighttall (a battle as the games
# frame it: yours close, theirs further off; 1.2 times wider than the screen shows, so the camera can move, and the ball only as its reflection)
import bpy, bmesh, math, sys, os
from mathutils import Vector
argv = sys.argv[sys.argv.index('--') + 1:]
mode, out, W, H, spp = argv[0], argv[1], int(argv[2]), int(argv[3]), int(argv[4]); view = argv[5] if len(argv) > 5 else 'wide'
HERE = os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'OPTIX'; prefs.get_devices()
for d in prefs.devices: d.use = d.type == 'OPTIX'
c = sc.cycles; c.device = 'GPU'; c.samples = spp; c.use_adaptive_sampling = True; c.adaptive_threshold = 0.012; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'
c.max_bounces = 10; c.transmission_bounces = 10; c.transparent_max_bounces = 12; c.caustics_reflective = False; c.caustics_refractive = False; c.sample_clamp_indirect = 6; c.blur_glossy = 0.4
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
def slab(name, w, h, d, r, bevel, seg=10):
    """a rounded box standing up: x across, z up, y through it; UVs run over the front"""
    bm = bmesh.new(); pts = []
    for cx, cz, a0 in ((w/2-r, h/2-r, 0), (-w/2+r, h/2-r, 90), (-w/2+r, -h/2+r, 180), (w/2-r, -h/2+r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg); pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    f = bm.faces.new([bm.verts.new((x, -d/2, z)) for x, z in pts])
    ex = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, verts=[v for v in ex['geom'] if isinstance(v, bmesh.types.BMVert)], vec=(0, d, 0))
    if bevel:
        es = [e for e in bm.edges if abs(e.verts[0].co.y - e.verts[1].co.y) < 1e-6]
        bmesh.ops.bevel(bm, geom=es, offset=bevel, segments=3, profile=0.5, affect='EDGES')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); uv = bm.loops.layers.uv.new()
    for fc in bm.faces:
        for l in fc.loops: l[uv].uv = (l.vert.co.x / w + .5, l.vert.co.z / h + .5)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return me

# ---- materials ----
glass, gb, _ = mat('acrylic', **{'Base Color': (.985, .99, 1, 1), 'Roughness': 0.0, 'IOR': 1.49, 'Transmission Weight': 1.0})
black, _, _ = mat('border', **{'Base Color': (.006, .006, .007, 1), 'Roughness': 0.55})
stand, _, _ = mat('stand', **{'Base Color': (.012, .012, .013, 1), 'Roughness': 0.32, 'Metallic': 0.0})
def cardmat(img):
    m, b, t = mat(img, **{'Roughness': 0.36, 'Coat Weight': 0.35, 'Coat Roughness': 0.12, 'Specular IOR Level': 0.4})
    tx = t.nodes.new('ShaderNodeTexImage'); tx.image = bpy.data.images.load(os.path.join(HERE, img)); tx.interpolation = 'Cubic'
    t.links.new(tx.outputs['Color'], b.inputs['Base Color'])
    n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 5; n.inputs['Detail'].default_value = 2
    r = t.nodes.new('ShaderNodeMapRange'); r.inputs[3].default_value = 220; r.inputs[4].default_value = 760
    t.links.new(n.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], b.inputs['Thin Film Thickness']); b.inputs['Thin Film IOR'].default_value = 1.7
    return m

def case(name, img, loc, turn, lean):
    root = bpy.data.objects.new(name, None); sc.collection.objects.link(root); root.location = loc; root.rotation_euler = (math.radians(-lean), 0, math.radians(turn))
    CH = 1.02; z = CH / 2 + .03
    g = add(name + 'case', slab(name, .765, CH, .075, .04, .006), glass, (0, 0, z), root); g.visible_shadow = False
    add(name + 'rim', slab(name + 'm', .650, .900, .010, .036, .002), black, (0, .008, z), root)  # the dark lip the card sits in
    add(name + 'card', slab(name + 'c', .63, .88, .006, .032, .0008), cardmat(img), (0, -.002, z), root)
    add(name + 'foot', slab(name + 'f', .50, .042, .22, .012, .004), stand, (0, .02, .020), root)
    return root

def ball(loc, r=.36, tilt=0, turn=0):
    root = bpy.data.objects.new('ball', None); sc.collection.objects.link(root); root.location = loc; root.rotation_euler = (math.radians(tilt), 0, math.radians(turn))
    red, _, rt = mat('red', **{'Base Color': (.56, .012, .010, 1), 'Roughness': 0.30, 'Coat Weight': 1.0, 'Coat Roughness': 0.035})
    white, _, wt = mat('white', **{'Base Color': (.74, .73, .71, 1), 'Roughness': 0.32, 'Coat Weight': 1.0, 'Coat Roughness': 0.04})
    band, _, _ = mat('band', **{'Base Color': (.008, .008, .009, 1), 'Roughness': 0.28, 'Coat Weight': .5})
    metal, _, _ = mat('metal', **{'Base Color': (.62, .62, .64, 1), 'Metallic': 1.0, 'Roughness': 0.2})
    pearl, _, _ = mat('pearl', **{'Base Color': (.86, .86, .85, 1), 'Roughness': 0.16, 'Coat Weight': 1.0, 'Coat Roughness': 0.02})
    for t in (rt, wt): # the least unevenness, so the reflections aren't computer-perfect
        n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 7; bu = t.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = .012
        t.links.new(n.outputs[0], bu.inputs['Height']); t.links.new(bu.outputs[0], t.nodes['Principled BSDF'].inputs['Normal']); t.links.new(bu.outputs[0], t.nodes['Principled BSDF'].inputs['Coat Normal'])
    gap = .043 * r / .36
    for up, m in ((1, red), (-1, white)):
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=160, v_segments=96, radius=r)
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, up * gap), plane_no=(0, 0, up), clear_inner=True)
        rim = [e for e in bm.edges if e.is_boundary]; ex = bmesh.ops.extrude_edge_only(bm, edges=rim); vs = [v for v in ex['geom'] if isinstance(v, bmesh.types.BMVert)]
        for v in vs: v.co.x *= .955; v.co.y *= .955
        me = bpy.data.meshes.new('half'); bm.to_mesh(me); bm.free(); o = add('half', me, m, parent=root); bv = o.modifiers.new('b', 'BEVEL'); bv.width = .006 * r / .36; bv.segments = 3; bv.limit_method = 'ANGLE'
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=128, v_segments=64, radius=r * .957); me = bpy.data.meshes.new('core'); bm.to_mesh(me); bm.free(); add('core', me, band, parent=root)
    def disc(rad, depth, y, m, bev):
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=128, radius1=rad, radius2=rad, depth=depth); bmesh.ops.rotate(bm, verts=bm.verts, matrix=__import__('mathutils').Matrix.Rotation(math.pi / 2, 3, 'X'))
        me = bpy.data.meshes.new('disc'); bm.to_mesh(me); bm.free(); o = add('disc', me, m, (0, y, 0), root); bv = o.modifiers.new('b', 'BEVEL'); bv.width = bev; bv.segments = 5; bv.limit_method = 'ANGLE'; return o
    k = r / .36
    disc(.128 * k, .10 * k, -.318 * k, band, .010 * k); disc(.090 * k, .10 * k, -.330 * k, metal, .012 * k); disc(.064 * k, .10 * k, -.342 * k, pearl, .014 * k)
    return root

def area(name, loc, aim, size, power, color=(1, 1, 1), sy=None, spread=180):
    l = bpy.data.lights.new(name, 'AREA'); l.energy = power; l.color = color; l.size = size; l.spread = math.radians(spread)
    if sy: l.shape = 'RECTANGLE'; l.size_y = sy
    o = bpy.data.objects.new(name, l); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False
    return o

cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co); sc.camera = co
def look(loc, aim, lens, f=None, focus=None):
    co.location = loc; co.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); cam.lens = lens
    if f: cam.dof.use_dof = True; cam.dof.aperture_fstop = f; cam.dof.focus_distance = focus

if mode == 'ball':
    sc.render.film_transparent = True; ball((0, 0, 0), tilt=9)
    look((0, -4.4, .55), (0, 0, 0), 190)
    area('top', (-.9, -.7, 2.0), (0, 0, 0), 1.5, 46, sy=.9); area('side', (2.2, -.4, .4), (0, 0, 0), .5, 26, sy=1.8); area('rim', (-1.5, 1.6, .6), (0, 0, 0), .7, 40, sy=1.6); area('front', (.6, -4, 1.4), (0, 0, 0), 2.2, 34)
else:
    fight = view.startswith('fight'); tall, arena = view == 'tall', fight or view.startswith('arena')
    x, cy, by, r = (.47, .12, -.62, .27) if tall else (.90, -.24, -.24, .275) if not arena else (.60, -.10, .95, .17) if view == 'arenatall' else (.98, -.10, .95, .20)
    # where the platforms stand, seen from above; the battle's stage (components/battle/stage.ts) has the same numbers
    spots = {'fight': ((-.84, -.62), (.90, .80)), 'fighttall': ((-.62, -.75), (.66, .85))}.get(view, ((-x, cy), (x, cy))); px = 0
    if fight: px, by, r = (.04, .04, .12) if view == 'fighttall' else (.06, .02, .15)
    if arena: # a low round platform each, with a ring of light let into its top
        R = {'arenatall': .40, 'fight': .62, 'fighttall': .66}.get(view, .52); plat, _, _ = mat('plat', **{'Base Color': (.020, .020, .022, 1), 'Roughness': .34, 'Coat Weight': .4, 'Coat Roughness': .15})
        def platform(s):
            root = bpy.data.objects.new('P', None); sc.collection.objects.link(root); root.location = (*spots[s > 0], 0)
            bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=160, radius1=R, radius2=R, depth=.05); me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free()
            o = add('p', me, plat, (0, 0, .025), root); bv = o.modifiers.new('b', 'BEVEL'); bv.width = .012; bv.segments = 4; bv.limit_method = 'ANGLE'; return root
        A, B = platform(-1), platform(1)
    else:
        A = case('A', 'a.png', (-x, cy, 0), 17 if tall else 25, 5); B = case('B', 'b.png', (x, cy, 0), -17 if tall else -25, 5)
    pot = ball((px, by, r + .002), r=r, tilt=6)
    if fight:
        for o in pot.children_recursive: o.visible_camera = False
    # the table: near-black, polished enough to give the cards back softly
    me = bpy.data.meshes.new('t'); me.from_pydata([(-14, -8, 0), (14, -8, 0), (14, 12, 0), (-14, 12, 0)], [], [(0, 1, 2, 3)]); tm, tb, tt = mat('table', **{'Base Color': (.006, .006, .0065, 1), 'Roughness': 0.20, 'Specular IOR Level': 0.45}); table = add('table', me, tm, smooth=False)
    n = tt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 70; n.inputs['Detail'].default_value = 5; mr = tt.nodes.new('ShaderNodeMapRange'); mr.inputs[3].default_value = .13; mr.inputs[4].default_value = .23
    tc = tt.nodes.new('ShaderNodeTexCoord'); tt.links.new(tc.outputs['Object'], n.inputs['Vector']); tt.links.new(n.outputs[0], mr.inputs[0]); tt.links.new(mr.outputs[0], tb.inputs['Roughness'])
    # a wall far behind, only there to catch a little light
    wl = bpy.data.meshes.new('w'); wl.from_pydata([(-14, 4, 0), (14, 4, 0), (14, 4, 9), (-14, 4, 9)], [], [(0, 1, 2, 3)]); wm, _, _ = mat('wall', **{'Base Color': (.035, .035, .037, 1), 'Roughness': 1.0}); add('wall', wl, wm, smooth=False)
    if view == 'fight': look((0, -5.2, 1.9), (0, 0, .44), 58 / 1.2, 9, 5.4)
    elif view == 'fighttall': look((0, -5.0, 2.5), (0, 0, .30), 62 / 1.2, 9, 5.4)
    elif tall: look((0, -4.7, .92), (0, 0, .47), 88, 14, 4.5)
    elif arena: look((0, -5.2, 1.55), (0, 0, .50), 62 if view == 'arenatall' else 58, 9, 5.2)
    else: look((0, -4.10, .72), (0, 0, .565), 50, 13, 3.75)
    WARM, COOL = (1.0, .50, .20), (.22, .56, 1.0)
    # each side's stake runs to the pot along a thin line of light let into the table
    def line(s, col):
        p, q = (Vector((s * .86, by - .02, 0)), Vector((s * r * .3, by - .02, 0))) if tall else (Vector((s * (x - .235), cy - .02, 0)), Vector((s * r * .3, by - .02, 0))); d = (q - p).normalized(); nn = Vector((-d.y, d.x, 0)) * .0052
        lm = bpy.data.meshes.new('l'); lm.from_pydata([(*(v + Vector((0, 0, .0015))),) for v in (p - nn, p + nn, q + nn, q - nn)], [], [(0, 1, 2, 3)]); m = bpy.data.materials.new('l'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
        e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*col, 1); e.inputs[1].default_value = 1.15; o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(e.outputs[0], o.inputs[0]); add('l', lm, m, smooth=False)
    def ring(s, col):
        lm = bpy.data.meshes.new('r'); n = 200; ps = [((R - .035 - k * .010) * math.cos(6.28318531 * i / n), (R - .035 - k * .010) * math.sin(6.28318531 * i / n), 0) for i in range(n) for k in (0, 1)]
        lm.from_pydata(ps, [], [(2 * i, 2 * ((i + 1) % n), 2 * ((i + 1) % n) + 1, 2 * i + 1) for i in range(n)]); m = bpy.data.materials.new('r'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
        e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (*col, 1); e.inputs[1].default_value = 1.5; o = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(e.outputs[0], o.inputs[0]); add('r', lm, m, (*spots[s > 0], .0515), smooth=False)
    def only(light, objs):
        c = bpy.data.collections.new('only'); [c.objects.link(o) for root in objs for o in [root, *root.children_recursive]]; light.light_linking.receiver_collection = c
    for on, s, col, side in ((mode == 'a', -1, WARM, A), (mode == 'b', 1, COOL, B)):
        if not on: continue
        if arena:
            ring(s, col); qx, qy = spots[s > 0]
            area('key', (qx * 1.05, qy - 1.1, 2.6), (qx, qy, 0), .7, 34 * (R / .52) ** 2 if fight else 34, (1, .95, .90) if s < 0 else (.92, .97, 1), sy=.7, spread=60)   # a pool of light on the platform and the table round it
            area('back', (s * 1.9, 2.6, .35), (s * 1.6, 4, 1.0), 1.8, 13, col, sy=.5)                                                        # the wall behind that side
            area('edge', (s * (4.3 if fight else 2.9), qy + 1.3, .7), (qx, qy, .05), .4, 34 if fight else 16, col, sy=1.6)
            area('onball', (s * 1.4, .3, .8), (px, by, r), .5, 4.5, col, sy=.9, spread=70)
            continue
        line(s, col)
        only(area('key', (s * 1.5, -3.0, 2.9), (s * x, cy, .60), 1.0, 26, (1, .97, .94) if s < 0 else (.95, .98, 1), sy=1.0, spread=90), [side, table])     # reads the card
        area('edge', (s * 2.7, .9, 1.1), (s * x, cy, .55), .35, 24, col, sy=1.9)                                                                                # runs round the acrylic, spills on the table
        only(area('glance', (s * -.9, -2.2, .75), (s * x, cy, .6), .10, 1.1, (1, 1, 1), sy=1.6), [side])                                                       # one narrow reflection on the case
        area('back', (s * 1.7, 2.7, .5), (s * 1.5, 4, .9), 1.4, 5, col, sy=.5)                                                                                # the wall behind it
        area('onball', (s * 1.3, -.7, .9), (0, by, r), .5, 2.6, col, sy=.9, spread=70)                                                                         # each stake lights its side of the pot
    if mode == 'pot' and arena:
        only(area('spot', (px - .2, by - .9, 2.2), (px, by, r), .8, 5 if fight else 13, sy=.5, spread=80), [pot, table]); area('ceiling', (0, 1.6, 2.9), (0, .3, 0), 3.4, 4.5, sy=.8).visible_glossy = view != 'fighttall'   # there the floor would mirror it, as a pale square in front of you
    elif mode == 'pot':
        only(area('spot', (-.25, by - .9, 2.3), (0, by, r), .8, 15, sy=.5, spread=80), [pot, table]); only(area('fill', (.4, -3.4, 1.0), (0, by, r), 1.4, 5, sy=.8), [pot])
        area('ceiling', (0, 1.6, 2.9), (0, .3, 0), 3.4, 3.2, sy=.8)
sc.render.image_settings.file_format = 'PNG' if mode == 'ball' else 'OPEN_EXR'
if mode == 'ball': sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '16'
sc.render.filepath = out; bpy.ops.render.render(write_still=True); print('DONE', out)
