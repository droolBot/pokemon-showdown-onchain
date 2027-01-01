# 3. The fight, as a scene out of a film. Two cards are thrown in, and what is on them comes out: Charizard out of the picture
# itself, in fire, and Blastoise up out of the water its card sank into. Each has 1 SOL on it, and one is left with both.
STARTS = (0, 45, 99, 129, 225, 312, 393, 459, 483, 507, 594, 642); CUTS.update(f for f in STARTS[1:] if f != 99)   # the dive (2) goes on from the landing (1)
T = [f / FPS for f in STARTS]; END = LEN / FPS
def shot(t): return max(k for k, s in enumerate(T) if t > s - 1e-6)
def since(t): return t - T[shot(t)]
def on(*k): return lambda t: shot(t) in k
def per(*v): return lambda t: v[shot(t)](since(t)) if callable(v[shot(t)]) else v[shot(t)]      # one value, or one function of its own time, a shot
X, R = (1.22, .74) if tall else (1.55, .95); PX = .0135; HC, WC, CY = 1.15, 1.15 * 63 / 88, .34; FL = .052     # the platforms, a sprite's pixel, a card and where it stands, the platform's top
out_ = lambda t: 1 - soft(run(t, END - .34, END - .06)); fl = lambda t: .88 + .12 * math.sin(23 * t) * math.sin(13.3 * t + 1)
OUT, UP, RISE = T[3] + .22, T[3] + 1.25, T[5] + .74                         # he leaps out, he shows himself, the other one rises
DIP = T[4] + 1.10; MEET = T[9] + .24; WIN = T[9] + 2.42; GONE = T[10] + .20; BACK = T[10] + .78; LAND = T[11] + .74; HIT0 = T[0] + .92; HIT1 = T[1] + .40

# ---------- the two cards ----------
def pixels(path):
    im = bpy.data.images.load(os.path.join(TEX, path), check_existing=True); w_, h_ = im.size; p = np.array(im.pixels[:], np.float32).reshape(h_, w_, 4); p[..., :3] = np.where(p[..., :3] <= .04045, p[..., :3] / 12.92, ((p[..., :3] + .055) / 1.055) ** 2.4); return p
def thrown(id, lit):
    o, b = card(id, HC, .1); o.location = (0, 0, -HC / 2); bake(b.inputs['Emission Strength'], 'default_value', lit); g = group([o]); g.rotation_mode = 'YXZ'; return g, o, b
def burn(o, k):
    """it burns away: behind the edge of the fire it is gone, and the edge glows; k(t) goes from 0 to 1"""
    for m in o.data.materials:
        nt = m.node_tree; N, L = nt.nodes.new, nt.links.new; end = next(x for x in nt.nodes if x.type == 'OUTPUT_MATERIAL'); was = end.inputs[0].links[0].from_socket
        c_, no, d, here, edge, em, a, b = N('ShaderNodeTexCoord'), N('ShaderNodeTexNoise'), N('ShaderNodeMath'), N('ShaderNodeMath'), N('ShaderNodeMapRange'), N('ShaderNodeEmission'), N('ShaderNodeMixShader'), N('ShaderNodeMixShader')
        no.inputs['Scale'].default_value = 4.5; no.inputs['Detail'].default_value = 7; L(c_.outputs['Object'], no.inputs['Vector']); d.operation = 'SUBTRACT'; L(no.outputs[0], d.inputs[0]); bake(d.inputs[1], 'default_value', lambda t: mix(.16, .84, k(t)))
        here.operation = 'GREATER_THAN'; here.inputs[1].default_value = 0; L(d.outputs[0], here.inputs[0]); edge.inputs[2].default_value = .05; edge.inputs[3].default_value = 1; edge.inputs[4].default_value = 0; L(d.outputs[0], edge.inputs[0])
        em.inputs[0].default_value = (1, .30, .05, 1); em.inputs[1].default_value = 11; L(edge.outputs[0], a.inputs[0]); L(was, a.inputs[1]); L(em.outputs[0], a.inputs[2])
        L(here.outputs[0], b.inputs[0]); L(N('ShaderNodeBsdfTransparent').outputs[0], b.inputs[1]); L(a.outputs[0], b.inputs[2]); L(b.outputs[0], end.inputs[0])
ca, co1, fa = thrown('base1-4', per(.55, lambda u: .30 + .25 * run(u, .4, 1.8), lambda u: .55 + .6 * u, .5, 0, 0, 0, 0, 0, 0, 0, 0)); seen(co1, lambda t: shot(t) in (0, 1, 2) or (shot(t) == 3 and t < T[3] + 2.9)); burn(co1, lambda t: run(t, T[3] + 1.45, T[3] + 2.85))
HOME = Vector((-X, CY, FL + HC / 2))
def fly(t):
    k, u = shot(t), since(t)
    if k == 0: q = (u - .50) / .42; a, b = Vector((1.35, -6.7, 1.05)), Vector((.30, 0, .42)); return a.lerp(b, max(q, 0)) if q < 1 else b + Vector((-7.5, 11, 1.2)) * (u - .92)
    if k == 1: q = run(u, 0, .40); return Vector((-X + 1.5, -2.7, 1.55)).lerp(HOME, q ** 1.6) + Vector((0, 0, .30 * math.sin(math.pi * q)))
    return HOME
def turn(t):
    k, u = shot(t), since(t)
    if k == 0: return (math.radians(-58), 19 * u, .25)
    if k == 1: q = run(u, 0, .40); return (-1.15 * (1 - q) ** 1.3 - shake(t, HIT1, .13, .5, 26), -9.42 * (1 - q), .5 * (1 - q))
    return (0, 0, 0)
bake(ca, 'location', lambda t: tuple(fly(t))); bake(ca, 'rotation_euler', turn)

def leaf(t):                                                                 # it comes down like a leaf, lies on the water and goes under
    u = since(t); q = run(t, T[4], DIP); a = (1 - q) ** .8; return Vector((X + 1.25 * (1 - q) ** 2.4 + .22 * a * math.sin(5.2 * u), -.02 - .12 * a * math.cos(4.1 * u), FL + .012 + 1.45 * (1 - q) ** 1.25 - 1.5 * run(t, DIP + .25, T[5]) ** 1.5))
cb, co2, fb_ = thrown('base1-2', per(0, 0, 0, 0, lambda u: .42 * (1 - soft(run(u, 1.5, 2.6))), 0, 0, 0, 0, 0, lambda u: .5 + 5 * (1 - run(u, .78, 1.0)) ** 2, 0)); seen(co2, lambda t: shot(t) == 4 or (shot(t) == 10 and t >= BACK))
def drop(t):
    if shot(t) == 4: return tuple(leaf(t))
    a = -math.pi / 2 * tip(t); return (X, .30 - HC / 2 * math.sin(a), FL + .008 + HC / 2 * math.cos(a))
tip = lambda t: min(1, run(t, BACK + .14, BACK + .42) ** 2.2 + (.05 * math.sin(math.pi * run(t, BACK + .42, BACK + .56)) * -1))
bake(cb, 'location', drop); bake(cb, 'rotation_euler', lambda t: ((-math.pi / 2 + .42 * (1 - run(t, T[4], DIP)) * math.sin(4.6 * since(t) + 1), .55 * (1 - run(t, T[4], DIP)) * math.cos(3.4 * since(t)) + .10, .38 * (1 - run(t, T[4], DIP)) * math.sin(5.2 * since(t))) if shot(t) == 4 else (-math.pi / 2 * tip(t), 0, 0)))
nt = co2.data.materials[0].node_tree; im = next(x for x in nt.nodes if x.type == 'TEX_IMAGE'); deep = nt.nodes.new('ShaderNodeMix'); deep.data_type = 'RGBA'; deep.blend_type = 'MULTIPLY'; deep.inputs[0].default_value = 1
for l in list(im.outputs[0].links): nt.links.new(deep.outputs[2], l.to_socket)
nt.links.new(im.outputs[0], deep.inputs[6]); under = lambda t: soft(run(t, DIP + .2, T[5] - .15)) if shot(t) == 4 else 0
bake(deep.inputs[7], 'default_value', lambda t: tuple(mix(1, v, under(t)) for v in (.0, .01, .03)) + (1,))
for key, v in (('Coat Weight', .55), ('Specular IOR Level', .5)): bake(fb_.inputs[key], 'default_value', lambda t, v=v: v * max(0, 1 - 1.6 * under(t)))     # its gloss goes with it, or a black card mirrors the lamps

# ---------- the room: two platforms, and for one shot a pool in place of the second ----------
pa = platform((-X, 0), R, WARM, per(0, lambda u: 9 * math.exp(-5 * max(0, u - .40)) * (u > .40) + 1.1 * (u > .40), 1.3, lambda u: 1.3 + 5 * math.exp(-4 * abs(u - .74)) + 1.5 * (u > 1.25), 0, 0, 2.2, 2.2, 0, 2.2, 0, 0))
pb = platform((X, 0), R, COOL, per(0, 0, 0, 0, 0, lambda u: .5 + 2.2 * math.exp(-9 * abs(u - .12)) + 2.2 * math.exp(-9 * abs(u - .46)) + 3 * run(u, .7, .8) * math.exp(-1.6 * max(0, u - .8)) + 1.4 * run(u, .7, 1), 2.2, 0, 2.2, 2.2, lambda u: 2.2 * (1 - soft(run(u, 1.05, 1.4))), 0))
floor = [o for o in sc.objects if o.name.startswith(('table', 'p')) and o.type == 'MESH']
for o in floor: seen(o, lambda t: shot(t) != 4)
pads = [o for o in floor if not o.name.startswith('table')]
for o in pads: seen(o, lambda t: shot(t) not in (0, 4, 11))
M = 160; rim = [(r * math.cos(2 * math.pi * i / M), r * math.sin(2 * math.pi * i / M), 0) for i in range(M) for r in (R - .04, 9)]; me = bpy.data.meshes.new('rim'); me.from_pydata(rim, [], [(2 * i, 2 * i + 1, 2 * ((i + 1) % M) + 1, 2 * ((i + 1) % M)) for i in range(M)]); seen(add('rim', me, mat('shore', **{'Base Color': (.016, .019, .024, 1), 'Roughness': 1, 'Specular IOR Level': 0})[0], loc=(X, 0, .05)), on(4))
me = bpy.data.meshes.new('pool'); me.from_pydata([(-R, -R, 0), (R, -R, 0), (R, R, 0), (-R, R, 0)], [], [(0, 1, 2, 3)]); wm = bpy.data.materials.new('water'); wm.use_nodes = True; nt = wm.node_tree; nt.nodes.clear(); N, L = nt.nodes.new, nt.links.new
def num(op, a, b=0.): n_ = N('ShaderNodeMath'); n_.operation = op; [L(v, n_.inputs[i]) if hasattr(v, 'links') else setattr(n_.inputs[i], 'default_value', v) for i, v in enumerate((a, b))]; return n_
gl, c_, le, no = N('ShaderNodeBsdfGlass'), N('ShaderNodeTexCoord'), N('ShaderNodeVectorMath'), N('ShaderNodeTexNoise'); gl.inputs['IOR'].default_value = 1.33; gl.inputs['Roughness'].default_value = 0; le.operation = 'LENGTH'; L(c_.outputs['Object'], le.inputs[0])
ph = num('SUBTRACT', num('MULTIPLY', le.outputs['Value'], 44).outputs[0]); bake(ph.inputs[1], 'default_value', lambda t: 26 * (t - DIP)); reach = num('SUBTRACT', 0., le.outputs['Value']); bake(reach.inputs[0], 'default_value', lambda t: 1.15 * max(0, t - DIP)); inside = num('MINIMUM', num('MAXIMUM', num('MULTIPLY', reach.outputs[0], 9).outputs[0], 0.).outputs[0], 1.)
wave = num('MULTIPLY', num('MULTIPLY', num('SINE', ph.outputs[0]).outputs[0], inside.outputs[0]).outputs[0]); bake(wave.inputs[1], 'default_value', lambda t: 1.0 * math.exp(-1.1 * max(0, t - DIP)))
no.noise_dimensions = '4D'; no.inputs['Scale'].default_value = 4.2; no.inputs['Detail'].default_value = 1.6; L(c_.outputs['Object'], no.inputs['Vector']); bake(no.inputs['W'], 'default_value', lambda t: .9 * t); bp = N('ShaderNodeBump'); bp.inputs['Strength'].default_value = .55; bp.inputs['Distance'].default_value = .012; L(num('ADD', wave.outputs[0], num('MULTIPLY', no.outputs[0], 1.4).outputs[0]).outputs[0], bp.inputs['Height']); L(bp.outputs[0], gl.inputs['Normal']); L(gl.outputs[0], N('ShaderNodeOutputMaterial').inputs[0])
pool = add('pool', me, wm, loc=(X, 0, .046)); pool.visible_shadow = False; seen(pool, on(4))
def hoop(at, t0, dur, far, col, k, k_, thin=.03, z=.0035):                     # a ring of light that runs outwards over the floor
    n_ = 200; o, _ = glow('hoop', [(r * math.cos(2 * math.pi * i / n_), r * math.sin(2 * math.pi * i / n_), 0) for i in range(n_) for r in (1 - thin, 1.)], [(2 * i, 2 * ((i + 1) % n_), 2 * ((i + 1) % n_) + 1, 2 * i + 1) for i in range(n_)], col, lambda t: k * (1 - run(t, t0, t0 + dur)) ** 2 if k_(t) and t > t0 else 0, (*at, z)); bake(o, 'scale', lambda t: (.04 + far * outq(run(t, t0, t0 + dur), 2),) * 2 + (1,)); seen(o, lambda t: k_(t) and t0 < t < t0 + dur); return o
for i in range(4): hoop((X, -.06), DIP + .02 + .26 * i, 1.3, R * .93, COOL, 2.4 - .4 * i, on(4), .016, .060)
for i, a in enumerate((.10, .44)): hoop((X, 0), T[5] + a, .9, R * .9, COOL, 3.2, on(5), .03, FL + .002)

# ---------- the two of them ----------
z, zw, ze = mon('charizard', PX, flip=True, base=.80, flash=(1, .58, .20)); b, bw, be = mon('blastoise', PX, base=.80, flash=(.42, .74, 1)); ZC = HC * .682 + FL
E2 = 2.75 / TYPE['2 SOL']['w']; TOP = TYPE['cap'] * E2 + .010
def z_at(t):
    k, u = shot(t), since(t)
    if k == 3: q = run(t, OUT, OUT + .50); return (-X + .02, mix(CY - .03, 0, q), mix(ZC - .12, FL, q) + 1.5 * q * (1 - q))
    if k == 9: return (-X - .05 * run(t, MEET - .1, MEET) + .03 * run(t, WIN - .5, WIN - .2) + .004 * math.sin(83 * t), 0, FL)
    if k == 11: q = run(t, T[11] + .16, LAND); return (mix(-2.7, .05, soft(q)), .02, mix(TOP + .5, TOP, q) + 2.2 * q * (1 - q))
    return (-X, 0, FL)
def z_tall(t):                                                                 # crouches, stretches, draws breath, leans into it
    k, u = shot(t), since(t); s = mix(.20, 1, soft(run(t, OUT, OUT + .44))) if k == 3 else 1; land = LAND if k == 11 else OUT + .50
    y = 1 - .20 * math.sin(math.pi * run(t, land, land + .22)) if k in (3, 11) else 1
    if k == 3: y *= 1 - .10 * run(u, .9, 1.2) * (1 - run(t, UP, UP + .08)) + .13 * math.sin(math.pi * run(t, UP, UP + .42))
    if k == 7: y *= 1 + .05 * soft(run(u, .1, .7))
    if k == 11: y *= 1 + .09 * math.sin(math.pi * run(t, LAND + .55, LAND + 1.15))
    return (s * (2 - y), s, s * y)
bake(z, 'location', z_at); bake(z, 'scale', z_tall); bake(z, 'rotation_euler', per((0, 0, 0), (0, 0, 0), (0, 0, 0), lambda u: (0, -.45 * (1 - run(u, .22, .70)) - .05 * math.sin(math.pi * run(u, 1.25, 1.75)), 0), (0, 0, 0), (0, 0, 0), (0, 0, 0), lambda u: (0, -.11 * soft(run(u, .05, .65)), 0), (0, 0, 0), lambda u: (0, -.11 + .17 * run(u, .02, .14), 0), (0, 0, 0), lambda u: (0, -.25 * (1 - run(u, .2, .74)) - .08 * math.sin(math.pi * run(u, 1.25, 1.95)), 0)))
bake(zw, 'default_value', lambda t: (1 - soft(run(t, UP, UP + .38))) if shot(t) == 3 else .45 * (1 - run(t, T[11] + .3, LAND + .1)) if shot(t) == 11 else 0); bake(ze, 'default_value', lambda t: (mix(2.6, .80, run(t, UP, UP + .38)) if shot(t) == 3 else .80) * out_(t))
seen(z, lambda t: shot(t) in (6, 7, 9) or (shot(t) == 3 and t >= OUT) or (shot(t) == 11 and t > T[11] + .15))
bake(b, 'location', per(*[(X, 0, FL)] * 5, lambda u: (X, 0, mix(-1.02, FL, outq(run(u, .74, 1.16), 2)) + .16 * math.sin(math.pi * run(u, 1.10, 1.42))), *[(X, 0, FL)] * 3, lambda u: (X + .05 * run(u, .12, .22) + .10 * run(u, 1.9, 2.42) + .004 * math.sin(79 * u), 0, FL), (X + .10, 0, FL), (X, 0, FL)))
bake(b, 'scale', lambda t: (lambda y: (2 - y, 1, y))(1 - .18 * math.sin(math.pi * run(t, T[5] + 1.42, T[5] + 1.64)) if shot(t) == 5 else 1 - .04 * soft(run(t, T[8], T[8] + .7)) if shot(t) == 8 else 1))
bake(b, 'rotation_euler', per(*[(0, 0, 0)] * 9, lambda u: (0, .07 * run(u, .10, .2) + .12 * run(u, 1.9, 2.42), 0), lambda u: (0, .19 + .10 * u, 0), (0, 0, 0)))
bake(bw, 'default_value', per(0, 0, 0, 0, 0, lambda u: 1 - soft(run(u, 1.25, 1.75)), 0, 0, 0, lambda u: .5 * run(u, 2.42, 2.5), 1, 0)); bake(be, 'default_value', per(.8, .8, .8, .8, .8, lambda u: mix(1.9, .8, run(u, 1.25, 1.75)), .8, .8, .8, .8, 2.2, .8))
seen(b, lambda t: shot(t) in (6, 8, 9) or (shot(t) == 5 and t > RISE - .02) or (shot(t) == 10 and t < GONE))

# ---------- the words ----------
def flung(i, o):                                                               # the card goes through them
    x, z0 = o['x'], o.location.z; rng = random.Random(40 + i); d = x - .30; t0 = HIT0 + .05 * abs(d); v = Vector(((1.1 + rng.random()) * (1 if d > 0 else -1) * (.4 + .5 * abs(d)), 2.2 + 2.4 * rng.random(), 1.5 + 1.5 * rng.random())); s = [(rng.random() * 9 + 3) * rng.choice((-1, 1)) for _ in range(3)]
    def at(t): a = max(0, t - t0); return (x + v.x * a, v.y * a, z0 + v.z * a - 2.6 * a * a)
    bake(o, 'location', at); bake(o, 'rotation_euler', lambda t: tuple(k * max(0, t - t0) for k in s)); seen(o, on(0))
for i, o in enumerate(words('Think you’d win?', .505, (0, 0, .115), lambda t: .62, deep=.075)): flung(i, o)
E1 = (1.02 if tall else 1.22) / TYPE['1 SOL']['w']; STAKE = (T[6] + .42, T[6] + .78)
for s, t0 in zip((-1, 1), STAKE):
    g = group(words('1 SOL', E1, (0, 0, .004), lambda t, t0=t0: .62 + 3.5 * math.exp(-9 * max(0, t - t0)), deep=.09))
    for o in g.children: seen(o, lambda t, t0=t0: shot(t) == 6 and t > t0 - .2)
    bake(g, 'location', lambda t, s=s, t0=t0: (s * (X - (.10 if tall else .28)), -1.32, 2.3 * (1 - run(t, t0 - .2, t0)) ** 1.4)); bake(g, 'rotation_euler', lambda t, s=s, t0=t0: (.35 * (1 - run(t, t0 - .2, t0)), s * shake(t, t0, .03, .5, 24), 0))
d = words('2 SOL', E2, (0, 0, .004), lambda t: (.64 + 4.5 * math.exp(-8 * max(0, t - T[11])) + 1.2 * math.exp(-9 * max(0, t - LAND)) * (t > LAND)) * out_(t), deep=.13); g = group(d)
for o in d: seen(o, on(11))
bake(g, 'scale', lambda t: (1 + .14 * (1 - outq(run(t, T[11], T[11] + .22))) - .012 * math.sin(math.pi * run(t, LAND, LAND + .16)),) * 3)
for s, col in ((-1, WARM), (1, COOL)):                                          # the line between them, and the light on the floor at the end
    seen(beam((s * (X - R + .05), 0), (0, 0), col, lambda t: 4.2 * run(t, T[6] + 1.15, T[6] + 1.3) if shot(t) == 6 else 0, .013)[0], on(6))
seen(beam((-6, -.34), (6, -.34), WHITE, lambda t: (1.5 * (1 - run(t, T[11], T[11] + 1.1)) ** 2 + .22) * out_(t) if shot(t) == 11 else 0)[0], on(11))
hoop((-X, 0), OUT + .50, .55, 1.6, (1, .55, .18), 7, on(3)); hoop((-X, 0), UP, .75, 3.4, (1, .62, .25), 9, on(3)); hoop((X, 0), T[5] + 1.42, .7, 2.6, (.5, .8, 1), 6, on(5)); hoop((-X, 0), HIT1, .6, 1.7, (1, .7, .4), 5, on(1)); hoop((0, 0), T[11], .8, 6.4, (1, .80, .52), 5, on(11)); hoop((X, 0), BACK + .42, .6, R * .9, (.6, .85, 1), 3, on(10), .03, FL + .002)

# ---------- fire and water, in squares ----------
HOT = np.array([(0, 6, 5.0, 3.2), (.18, 5, 2.7, .6), (.5, 2.9, .75, .07), (.8, .9, .10, .012), (1, .12, .012, .004)], np.float32); ICE = np.array([(0, 3.6, 4.9, 5.8), (.25, 1.1, 2.7, 5.2), (.6, .18, .85, 2.9), (1, .02, .10, .40)], np.float32); DUST = np.array([(0, 1.6, 1.0, .5), (1, .08, .04, .02)], np.float32)
FLAME = np.array([(0, 5.2, 3.9, 1.7), (.10, 4.2, 1.9, .28), (.30, 2.6, .66, .045), (.60, 1.15, .15, .012), (1, .09, .009, .003)], np.float32); WATER = np.array([(0, 2.6, 3.7, 4.4), (.10, .80, 2.0, 3.6), (.34, .15, .66, 2.2), (.70, .035, .20, .98), (1, .008, .04, .20)], np.float32)
bits = Bits(64000, PX * .5); G = PX * .5
def flow(n, t0, t1, life, size, tab, path, seed, k=None, end=.25, trail=2, dt=.014, hue=None):
    """n squares born between t0 and t1; path(a, u, q) says where each is after a seconds, u of its life, by its own six
    numbers q, and hue(u, q) how far along the colours it is; a row with nan isn't drawn"""
    rng = np.random.default_rng(seed); born = np.sort(rng.uniform(t0, t1, n)); q = rng.uniform(size=(n, 6)); lf = life * (.45 + .55 * q[:, 5])
    def job(t):
        P, S, C = [], [], []
        for j in range(trail + 1):
            a = t - born - j * dt; now = (a > 0) & (a < lf)
            if not now.any(): continue
            a, l, r = a[now], lf[now], q[now]; u = a / l; p = path(a, u, r); ok = ~np.isnan(p[:, 0]); h_ = np.clip((u if hue is None else hue(u, r)) + .10 * j, 0, 1)
            P.append(p[ok]); S.append(((size[0] + (size[1] - size[0]) * r[:, 4] ** 1.6) * (1 - (1 - end) * u) * (1 - .18 * j))[ok]); C.append((ramp(tab, h_) * (1 if k is None else k(t)))[ok])
        return (np.concatenate(P), np.concatenate(S), np.concatenate(C)) if P else None
    return job
def only(k, job): return lambda t: job(t) if shot(t) in k else None
def wob(a, q, s=.06): return s * np.sin(7 * a + 40 * q)
S3 = lambda *v: np.stack(np.broadcast_arrays(*v), 1).astype(np.float64)
sm = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
def tube(q, j, wide): th = 2 * math.pi * q[:, j]; r = wide * q[:, j + 1] ** 1.5; return r * np.cos(th), r * np.sin(th)     # round the middle of a stream, most of it close to it
core = lambda u, q, j=1: .06 + .62 * u + .34 * q[:, j]

# the card's picture comes off in squares, and behind it there is fire
NX, NZ, CELL = 32, 22, 3 * G; art = pixels('base1-4.png'); hh, ww = art.shape[:2]; ci, cj = (a.ravel() for a in np.meshgrid(np.arange(NX), np.arange(NZ))); fx, fz = .505 + (ci - (NX - 1) / 2) * CELL / WC, .682 + (cj - (NZ - 1) / 2) * CELL / HC
hue = np.stack([art[int((v - .008) * hh):int((v + .008) * hh) + 1, int((u - .012) * ww):int((u + .012) * ww) + 1, :3].mean((0, 1)) for u, v in zip(fx, fz)]); CELLS = S3(-X + (fx - .5) * WC, CY - .012, FL + fz * HC)
rng = np.random.default_rng(5); VAL = rng.uniform(size=(64, 64)); far = np.hypot(ci - 14, (cj - 9) * 1.3) / 20; opens = T[2] + .02 + .50 * far + .22 * rng.uniform(size=len(ci)); push = rng.uniform(-1, 1, (len(ci), 3))
def val(x, y):
    i, j = np.floor(x).astype(int), np.floor(y).astype(int); u, v = sm(x - i), sm(y - j); q = lambda a, b_: VAL[a % 64, b_ % 64]; return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v
def window(t):
    o = (t > opens) & (t < T[3] + 1.5 + 1.0 * VAL[ci, cj])
    if not o.any(): return None
    v = .62 * val(ci[o] * .22, cj[o] * .20 - 7 * t) + .38 * val(ci[o] * .5 + 9, cj[o] * .45 - 12 * t); heat = np.clip(1.15 - 1.25 * v + .25 * cj[o] / NZ, .04, 1); return CELLS[o], np.full(o.sum(), CELL), ramp(HOT, heat) * .62
def lift(t):
    a = t - opens; o = (a > 0) & (a < .62)
    if not o.any(): return None
    a, p = a[o][:, None], push[o]; c0 = CELLS[o] + np.concatenate([p[:, :1] * .5 * a + (CELLS[o][:, :1] + X) * 1.1 * a, -.02 - 1.0 * a - 3.2 * a * a, p[:, 2:] * .35 * a + .7 * a * a], 1); w_ = np.clip(a / .22, 0, 1); return c0, CELL * (1 - .5 * a[:, 0] / .62), hue[o] * 1.1 * (1 - w_) + ramp(HOT, .1 + .8 * a[:, 0] / .62) * w_
def pour(a, u, q):                                                            # out of the picture, and round him in three ribbons, and up
    s0 = S3(-X + (q[:, 2] - .5) * .58, CY - .03, ZC + (q[:, 3] - .5) * .40); arm = np.floor(q[:, 2] * 3) / 3; th = 2 * math.pi * arm + .9 + 8.2 * a; r = R * (.74 - .16 * u); ox, oz = tube(q, 0, .10 + .12 * u)
    v = S3(-X + (r + ox) * np.cos(th), (r + ox) * .80 * np.sin(th), .10 + 1.62 * np.maximum(0, u - .16) ** 1.1 + oz + .04 * np.sin(11 * a + 6 * arm)); w_ = sm(u / .30); m = s0 * (1 - w_[:, None]) + v * w_[:, None]; m[:, 2] += .20 * np.sin(np.pi * np.clip(u / .30, 0, 1)); return m
def blown(a, u, q):                                                           # the fire round him is thrown off
    th = 2 * math.pi * q[:, 0]; r = .50 + 3.4 * (1 - np.exp(-3.4 * a)) * (.25 + .75 * q[:, 1]); return S3(-X + r * np.cos(th), .8 * r * np.sin(th), .05 + 1.3 * q[:, 2] ** 2.2 + 1.2 * a * q[:, 3] * q[:, 2] + wob(a, q[:, 1], .03))
def hearth(x0, r, tall_, low):                                                # flames all along a ring, lower in front
    def path(a, u, q): th = 2 * math.pi * q[:, 0]; f = np.where(np.sin(th) < 0, low, 1) * (.45 + .55 * np.sin(7 * th + 3 * np.floor(q[:, 2] * 3)) ** 2); return S3(x0 + (r + .05 * (q[:, 1] - .5)) * np.cos(th) + .05 * np.sin(13 * a + 30 * q[:, 2]) * u, (r + .05 * (q[:, 1] - .5)) * np.sin(th), FL + tall_ * f * u ** .8)
    return path
def ashes(a, u, q): return S3(-X + (q[:, 0] - .5) * WC + wob(a, q[:, 2], .10) + .10 * a, CY - .05 - .15 * a, FL + q[:, 1] * HC + .55 * a * (.4 + q[:, 3]))
def curtain(a, u, q):                                                         # a wall of water goes up round him, and comes down
    th = 2 * math.pi * q[:, 0]; ox, oz = tube(q, 1, .07); r = R * .66 + ox + .10 * a; v = (4.5 + .35 * np.sin(5 * th)) * (1 - .10 * q[:, 3]); z_ = FL + v * a - 3.5 * a * a; y = r * np.sin(th); z_[(y < 0) & (q[:, 4] > .42)] = np.nan; return S3(np.where(np.isnan(z_), np.nan, X + r * np.cos(th)), y * .9, np.maximum(z_, FL))
def geyser(a, u, q): ox, oy = tube(q, 0, .30); return S3(X + ox * (1 + 1.4 * a), oy + .10, FL + (5.6 - 2.2 * q[:, 1]) * a - 3.5 * a * a)
def crown(a, u, q): th = 2 * math.pi * q[:, 0]; r = R * .72 + (.6 + 1.9 * q[:, 1] ** 1.5) * a; return S3(X + r * np.cos(th), .8 * r * np.sin(th), np.maximum(FL * .4, FL + (1.0 + 1.5 * q[:, 2]) * a - 3.4 * a * a))
foam = lambda u, q: np.where(q[:, 4] > .90, .04, .22 + .55 * q[:, 2] + .15 * u)
def rising(a, u, q): th = 2 * math.pi * q[:, 0]; r = R * .85 * np.sqrt(q[:, 1]); return S3(X + r * np.cos(th), r * np.sin(th) * .8, FL + .9 * a * a * (.4 + q[:, 2]) + .03)
def drawn(p, far_, turns):                                                    # pulled in from all round
    def path(a, u, q): w_ = (1 - u) ** .75; th = 2 * math.pi * q[:, 0] + turns * u; r = far_ * (.35 + .65 * q[:, 1]) * w_ + .03 * q[:, 3]; return S3(p[0] + r * np.cos(th), p[1] - .25 * (q[:, 2] - .3) * w_, p[2] + .8 * r * np.sin(th))
    return path
MOUTH = (-X + 28.5 * PX, -.03, FL + 32 * PX); GUNS = ((X - 25 * PX, -.03, FL + 56 * PX), (X + 22 * PX, -.05, FL + 43 * PX)); HITZ = .66
def meet(t):                                                                  # where fire and water meet: pushed back, and then through
    u = t - MEET; x = .10 - .42 * soft(run(u, .1, .8)) + .34 * soft(run(u, .85, 1.35)) + .035 * math.sin(17 * t) + .025 * math.sin(29 * t); return np.array((mix(x, X - .30, run(t, WIN - .34, WIN) ** 2), -.04, HITZ + .03 * math.sin(11 * t)))
def jet(src, side, t0, t1, n, v, tab, seed, wide, arc=0., size=(.016, .050)):
    """a stream from src to where the two meet, and the spray where it breaks"""
    rng = np.random.default_rng(seed); born = np.sort(rng.uniform(t0, t1, n)); q = rng.uniform(size=(n, 6)); src = np.array(src)
    def at(t, j):
        m = meet(max(t, MEET)); far_ = np.linalg.norm(m - src) / v; a = t - born - .010 * j; now = (a > 0) & (a < far_ + .12 + .46 * q[:, 5] ** 2)
        if not now.any(): return None
        a, r = a[now], q[now]; s = np.minimum(1, a / far_); w_ = np.maximum(0, a - far_); big = 1 + .8 * run(t, WIN - .55, WIN - .2) * (side < 0); ox, oz = tube(r, 0, wide * big); g_ = .34 + .66 * s ** 1.3; roll = .035 * s * np.sin(26 * (t - .22 * s))
        p = src + (m - src) * s[:, None] + S3(0, ox * g_, oz * g_ + arc * 4 * s * (1 - s) + roll); el = 2 * math.pi * r[:, 3]; sp = (.7 + 3.6 * r[:, 2] ** 1.6)
        p += S3(side * (.15 + .75 * r[:, 1]), .7 * np.cos(el), np.sin(el) + .25) * (sp * w_)[:, None]; p[:, 2] += (1.0 if side < 0 else -2.8) * w_ * w_; h_ = np.clip(.02 + .50 * r[:, 1] * (1 - .5 * run(t, WIN - .5, WIN) * (side < 0)) + 1.5 * w_ + .08 * j, 0, 1)
        return p, (size[0] + (size[1] - size[0]) * r[:, 4] ** 1.5) * (1 - .6 * np.clip(w_ / .5, 0, 1)) * (1 - .15 * j), ramp(tab, h_)
    def job(t):
        if shot(t) != 9: return None
        r = [x for x in (at(t, j) for j in range(3)) if x]; return tuple(np.concatenate(v_) for v_ in zip(*r)) if r else None
    return job
def clash(a, u, q): th, el = 2 * math.pi * q[:, 0], 2 * math.pi * q[:, 1]; r = (.05 + .42 * u) * q[:, 2]; return S3(r * np.cos(th) * .5, -.06 + r * np.sin(th) * .4, r * np.sin(el))
def clashing(job): return lambda t: (lambda r: r and (r[0] + meet(max(t, MEET)), r[1], r[2]))(job(t))
def roar(a, u, q): ox, oz = tube(q, 0, 1); w_ = .05 + .34 * u + .05 * np.sin(17 * a + 9 * q[:, 2]) * u; return S3(.05 + 28.5 * PX + (3.0 - 1.1 * q[:, 1]) * a, -.03 + ox * w_, TOP + 34 * PX + 1.25 * a + .9 * a * a + oz * w_)

# and the one who lost goes back into its card: its own pixels fly up, turn, and lie down as the picture
s = MON['blastoise']; i = int(np.searchsorted(np.cumsum(s['ms']), GONE * 1000 % sum(s['ms']), side='right')) % s['n']; sheet = pixels('blastoise.png')[::-1]; cell = sheet[i // s['cols'] * s['h']:(i // s['cols'] + 1) * s['h'], i % s['cols'] * s['w']:(i % s['cols'] + 1) * s['w']]; py, px_ = np.nonzero(cell[..., 3] > .5); n = len(py); rng = np.random.default_rng(12); q = rng.uniform(size=(n, 4)); tilt = .20
lx, lz = (px_ + .5 - s['w'] / 2) * PX, (s['h'] - py - 1.5) * PX; P0 = S3(X + .10 + lx * math.cos(tilt) + lz * math.sin(tilt), -.03, FL + lz * math.cos(tilt) - lx * math.sin(tilt)); CG = 4 * G; NU, NV = int(WC / CG), int(HC / CG); k_ = rng.permutation(n) % (NU * NV); cu, cv = k_ % NU, k_ // NU; P1 = S3(X + (cu - (NU - 1) / 2) * CG, .28, FL + .008 + HC / 2 + (cv - (NV - 1) / 2) * CG); back_ = pixels('base1-2.png'); col1 = back_[np.clip(((cv + .5) / NV * hh).astype(int), 0, hh - 1), np.clip(((cu + .5) / NU * ww).astype(int), 0, ww - 1), :3]; late = .16 * lz / lz.max() + .10 * q[:, 0]
def home(t):
    if shot(t) != 10 or not GONE <= t < BACK + .05: return None
    u = sm((t - GONE - late) / (BACK - GONE - .27)); c0 = np.array((X, 0, .62)); th = 5.5 * u * (1 - .4 * u); m = P0 * (1 - u[:, None]) + P1 * u[:, None]; d_ = m - c0; swell = 1 + 1.5 * np.sin(np.pi * u) * (.35 + .65 * q[:, 1]); x, z_ = d_[:, 0] * swell, d_[:, 2] * swell; m = np.stack([c0[0] + x * np.cos(th) - z_ * np.sin(th) * (1 - u), m[:, 1] - .35 * np.sin(np.pi * u) * q[:, 2], c0[2] + (z_ * np.cos(th) + x * np.sin(th) * (1 - u) if False else z_ + .5 * np.sin(np.pi * u) * (q[:, 3] - .25))], 1)
    w_ = np.clip(1.6 * u - .6, 0, 1)[:, None]; return m, np.where(u > .97, CG, PX * (1 + .2 * np.sin(np.pi * u))), np.array((1.6, 2.9, 4.2)) * (1 - w_) + (col1 * 1.2 + .15) * w_
def trailing(n, t0, t1, seed):                                                # born where he is
    rng = np.random.default_rng(seed); born = np.sort(rng.uniform(t0, t1, n)); q = rng.uniform(size=(n, 6)); at0 = np.array([z_at(x) for x in born]); lf = .22 + .36 * q[:, 5]; ox, oz = tube(q, 0, .42)
    def job(t):
        a = t - born; now = (a > 0) & (a < lf)
        if shot(t) != 11 or not now.any(): return None
        a = a[now]; u = a / lf[now]; return at0[now] + S3(ox[now] * (1 - .5 * u), .06, .55 + oz[now] + .5 * a), (.018 + .044 * q[now, 4]) * (1 - .7 * u), ramp(FLAME, np.clip(.08 + .8 * u + .2 * q[now, 1], 0, 1))
    return job
IN = lambda tab: tab[::-1] * np.array([-1, 1, 1, 1]) + np.array([1, 0, 0, 0])      # the same colours the other way round
bits.jobs = [only((2, 3), window), only((2, 3), lift), only((0,), burst((.30, -.1, .42), HIT0, 420, 9, .7, HOT, seed=8, up=1.2, g=-3, drag=4, size=(.012, .040))),
    only((1,), burst((-X, CY - .1, FL + .02), HIT1, 420, 4.6, .9, DUST, seed=9, up=.35, g=-1.5, drag=5, flat=.16, size=(.010, .026))), only((1, 2), embers(((-X - .7, -.5, .05), (-X + .7, .5, .7)), HIT1 + .2, T[3], 44, HOT, seed=10, rise=.5, life=1.4, size=(.008, .020))),
    only((3,), flow(9000, T[3] - .30, UP + .02, 1.0, (.016, .056), FLAME, pour, 11, hue=lambda u, q: .02 + .55 * u + .42 * q[:, 1] * np.clip(4 * u, 0, 1))), only((3,), flow(5200, UP, UP + .05, .9, (.014, .050), FLAME, blown, 12, hue=lambda u, q: .10 + .75 * u + .2 * q[:, 2], dt=.018)), only((3,), flow(1100, T[3] + 1.5, T[3] + 2.9, 1.1, (.008, .026), HOT, ashes, 13, trail=0)), only((3,), embers(((-X - 1.3, -.9, .05), (-X + 1.3, .8, 1.0)), UP, T[4], 60, HOT, seed=14, rise=.45, life=1.7, size=(.008, .022))),
    only((3,), flow(15000, OUT + .48, T[4] + .2, .50, (.014, .042), FLAME, hearth(-X, R - .05, .42, .38), 37, hue=lambda u, q: .08 + .80 * u + .15 * q[:, 1], trail=0)), only((6, 7, 9), flow(26000, T[6] - .4, T[10], .40, (.012, .034), FLAME, hearth(-X, R - .05, .17, .5), 38, hue=lambda u, q: .14 + .80 * u + .15 * q[:, 1], trail=0)),
    only((5,), flow(520, T[5] + .05, RISE, 1.0, (.008, .022), ICE, rising, 15, end=1, trail=0)), only((5,), flow(15000, RISE - .06, RISE + .46, 2.4, (.014, .046), WATER, curtain, 16, end=.8, hue=foam)), only((5,), flow(3600, RISE - .06, RISE + .16, 1.3, (.014, .050), WATER, geyser, 39, end=.6, hue=foam)), only((5,), flow(3800, RISE - .04, RISE + .12, 1.0, (.012, .038), WATER, crown, 17, end=.6, hue=foam)), only((5,), flow(4200, T[5] + 1.40, T[5] + 1.52, .9, (.012, .036), WATER, crown, 40, end=.6, hue=foam)),
    only((6, 7), embers(((-X - .9, -.5, .05), (-X + .9, .5, 1.0)), T[6] - 1, T[8], 34, HOT, seed=19, rise=.5, life=1.5, size=(.008, .024))), only((6,), embers(((X - .9, -.5, .05), (X + .9, .5, 1.1)), T[6] - 1, T[7], 30, ICE, seed=20, rise=-.3, life=1.3, size=(.008, .020))), *(only((6,), burst((s_ * (X - .2), -1.32, .02), t_, 300, 4.2, .8, c, seed=21 + s_, up=.5, g=-2, drag=4.5, flat=.3, size=(.010, .028))) for s_, t_, c in zip((-1, 1), STAKE, (HOT, ICE))),
    only((7,), flow(1000, T[7] - .4, T[8] - .03, .50, (.010, .026), IN(FLAME), drawn(MOUTH, 1.05, 2.2), 24, end=.7)), *(only((8,), flow(620, T[8] - .4, T[9] - .03, .5, (.010, .026), IN(ICE), drawn(p, .80, -2.2), 25 + j, end=.7)) for j, p in enumerate(GUNS)),
    jet(MOUTH, -1, T[9] + .02, WIN, 15000, 8.5, FLAME, 27, .20, size=(.016, .058)), jet(GUNS[0], 1, T[9] + .02, WIN - .2, 7600, 8.5, WATER, 28, .115), jet(GUNS[1], 1, T[9] + .02, WIN - .2, 5600, 8.5, WATER, 29, .10, arc=.27), only((9,), clashing(flow(3200, MEET, WIN - .1, .16, (.020, .060), HOT, clash, 41, end=.6, trail=0, hue=lambda u, q: .05 + .45 * u * q[:, 3]))), only((9, 10), burst((X - .15, -.1, .5), WIN, 2600, 8.5, 1.2, FLAME, seed=31, up=1.4, g=.6, drag=3.4, size=(.016, .060))), home,
    only((10,), embers(((X - 1.0, -.6, .05), (X + 1.0, .5, 1.2)), T[10] - 1, T[11], 60, HOT, seed=32, rise=.5, life=1.2, size=(.010, .026))), only((11,), burst((0, -.15, .35), T[11], 420, 12, 1.3, HOT, seed=33, up=3.2, g=-.9, drag=5.5, size=(.014, .044))), trailing(5200, T[11] + .16, LAND + .02, 42), only((11,), burst((.05, -.05, TOP + .02), LAND, 520, 4.6, .9, HOT, seed=34, up=.5, g=-1.5, drag=4, flat=.35, size=(.012, .036))), only((11,), flow(11000, LAND + .56, LAND + 1.30, .66, (.016, .060), FLAME, roar, 35, hue=lambda u, q: .02 + .62 * u + .30 * q[:, 1])), lambda t: (lambda r: r and (r[0], r[1], r[2] * out_(t)))(embers(((-2.4, -.9, .0), (2.4, 1.2, 1.6)), T[11] + .4, END - .4, 30, HOT, seed=36, rise=.35)(t)) if shot(t) == 11 else None]

# ---------- light ----------
mid = lambda t: (0, -X, -X, -X, X, X, 0, -X, X, 0, X, 0)[shot(t)]
def follow(o, x0=0.): z0, y0 = o.location.z, o.location.y; bake(o, 'location', lambda t: (mid(t) + x0, y0, z0)); return o
follow(area((0, -2.6, 3.4), (0, 0, .3), 2.6, per(34, 7, 5, 3, 0, 2, 24, 9, 9, 8, 8, lambda u: 40 * out_(u + T[11])), WHITE, sy=.8, spread=80)); follow(area((0, .2, 3.2), (0, 0, 0), .9, per(*[0] * 4, 11, *[0] * 7), (.72, .86, 1), spread=46, glossy=False))
for x_, w_ in ((-1.30, .07), (-1.62, .03), (1.34, .05), (1.72, .03)): follow(area((x_, 0, 2.6), (x_, 0, 0), w_, per(*[0] * 4, 200 * w_, *[0] * 7), (.50, .76, 1), sy=3.4), x_).visible_diffuse = False     # their light lies on the water, left and right of the card
sweep = area((-4, -1.3, 1.5), (0, 0, .3), .5, lambda t: 60 * (shot(t) == 0), WHITE, sy=1.4, spread=60); bake(sweep, 'location', lambda t: (mix(-3.6, 3.6, run(t, -.2, 1.3)), -1.3, 1.5))
for s_, col, e1, e2 in ((-1, WARM, (26, 30, 30, 40, 0, 0, 60, 46, 0, 34, 0, 44), (0, 6, 6, 0, 0, 0, 26, 26, 0, 0, 0, 5)), (1, COOL, (26, 12, 12, 8, 4, 46, 60, 0, 46, 34, 30, 44), (0, 0, 0, 0, 0, 20, 26, 0, 26, 0, 10, 5))):
    follow(area((s_ * 2.9, 1.3, .9), (0, 0, .3), .6, lambda t, e=e1: e[shot(t)] * out_(t), col, sy=1.8, glossy=False), s_ * 2.9); follow(area((s_ * 2.4, -1.7, .7), (s_ * .3, 0, .4), .5, lambda t, e=e2: e[shot(t)] * out_(t), col, sy=1.0, spread=90), s_ * 2.4)
FIRE, SEA = (1, .46, .13), (.28, .62, 1)
bulb(lambda t: (mix(1.2, .3, run(t, .5, .92)), -5 + 11 * run(t, .5, .95), .6) if shot(t) == 0 else (-X, CY - .25 - .3 * run(t, OUT, UP), ZC), lambda t: fl(t) * per(lambda u: 30 * run(u, .5, .6) + 260 * math.exp(-10 * max(0, u - .92)) * (u > .92), lambda u: 90 * math.exp(-7 * max(0, u - .4)) * (u > .4), lambda u: 46 * soft(run(u, .05, .9)), lambda u: 62 * (1 - .4 * run(u, 1.3, 2.4)) + 190 * math.exp(-5 * max(0, u - 1.25)) * (u > 1.25), *[0] * 8)(t), FIRE, r=.25)
bulb((X, -.5, .85), lambda t: fl(t) * per(*[0] * 5, lambda u: 10 * (math.exp(-9 * abs(u - .12)) + math.exp(-9 * abs(u - .46))) + 120 * run(u, .7, .85) * math.exp(-1.5 * max(0, u - .85)), *[0] * 4, lambda u: 90 * math.exp(-4 * u) + 60 * math.exp(-9 * abs(u - .78)), 0)(t), SEA, r=.3)
bulb((MOUTH[0] + .06, -.25, MOUTH[2]), lambda t: fl(t) * per(*[0] * 7, lambda u: 16 * soft(run(u, .1, .75)), 0, lambda u: 46 * run(u, .02, .1), 0, 0)(t), FIRE, r=.1); bulb((GUNS[0][0] - .05, -.3, GUNS[0][2]), lambda t: fl(t + 3) * per(*[0] * 8, lambda u: 16 * soft(run(u, .1, .75)), lambda u: 40 * run(u, .02, .1) * (1 - run(u, 2.2, 2.42)), 0, 0)(t), SEA, r=.1)
bulb(lambda t: tuple(meet(max(t, MEET)) + np.array((0, -.5, 0))), lambda t: fl(t + 1) * (70 * run(t, MEET - .03, MEET) + 130 * math.exp(-6 * max(0, t - MEET)) * (t > MEET) + 330 * math.exp(-6 * max(0, t - WIN)) * (t > WIN)) if shot(t) == 9 else 260 * math.exp(-6 * (t - WIN)) if shot(t) == 10 else 0, (1, .66, .42), r=.3)
bulb((0, -.7, .9), lambda t: (300 * math.exp(-9 * (t - T[11])) + 120 * math.exp(-7 * max(0, t - LAND)) * (t > LAND) + 60 * math.sin(math.pi * run(t, LAND + .55, LAND + 1.5))) if shot(t) == 11 else 0, (1, .66, .34), r=.4)

# ---------- the camera ----------
JOLTS = ((HIT0, .05), (HIT1, .045), (OUT + .50, .04), (UP, .075), (RISE + .04, .06), (T[5] + 1.42, .05), (STAKE[0], .04), (STAKE[1], .04), (MEET, .05), (WIN, .11), (BACK + .42, .02), (T[11], .05), (LAND, .06))
def seat(t):
    """where it stands, what it looks at, the lens, and how blurred what isn't in focus gets (f-stop)"""
    k, u = shot(t), since(t); e = u / ((T[k + 1] if k < 11 else END) - T[k]); near = 1.18 if tall else 1.
    if k == 0: return (0, -6.35 + .18 * u, .62), (0, 0, .24), 50, 99
    if k in (1, 2):
        q = run(t, T[1], T[2] + .25); a, w_ = Vector((mix(-X + .62, -X + .30, outq(q, 2)), mix(-3.5, -2.75, outq(q, 2)), mix(.30, .55, q))), run(t, T[2], T[3]) ** 2.6; c_ = Vector((-X + .004, CY - .16, ZC)); return a.lerp(c_, w_), Vector((-X, CY, .62)).lerp(Vector((-X + .004, CY, ZC)), min(1, 1.5 * w_)), mix(44 * near, 34, w_), 2.2
    if k == 3: return (-X + mix(.50, -.15, soft(e)), mix(-3.75, -3.25, e), mix(.34, .46, e)), (-X + .02, 0, mix(.72, .70, e)), 37 * near, 99
    if k == 4: return (X - .08 + .10 * e, mix(-1.45, -1.05, e), mix(3.30, 3.10, e)), (X, .02, .05), 64 if tall else 42, 3.2
    if k == 5: return (X + mix(-.45, .12, soft(e)), mix(-3.95, -3.45, e), mix(.24, .42, e)), (X, 0, mix(.60, .64, run(u, .6, 1.2))), 38 * near, 99
    if k == 6: return (mix(-.60, .28, soft(e)), mix(-6.75, -6.25, e) * (1.0 if not tall else .90), .92), (0, 0, .52), 45, 99
    if k == 7: return (-X + .50, mix(-2.55, -2.2, e), .70), (-X + .18, 0, FL + 42 * PX), 46, 99
    if k == 8: return (X - .50, mix(-2.55, -2.2, e), .78), (X - .10, 0, FL + 42 * PX), 46, 99
    if k == 9: w_ = soft(run(t, WIN - .42, WIN + .12)); return (mix(mix(.10, -.14, e), .42, w_), mix(-6.1, -5.45, soft(e)) * (1 if not tall else .92), mix(.60, .70, e)), (.34 * w_, 0, .66), 45, 99
    if k == 10: return (X - .35, mix(-3.7, -3.4, e), mix(.50, .62, e)), (X, 0, mix(.60, .46, run(u, 1.0, 1.35))), 54 if tall else 40, 99
    return (mix(-.25, .10, soft(e)), mix(-6.9, -6.15, soft(e)), mix(.62, .80, e)), (.10, 0, .89), 46 * (1 if not tall else .98), 99
def stand(t): l = Vector(seat(t)[0]); return tuple(l + Vector((sum(shake(t, a, k, .7, 15) for a, k in JOLTS if shot(t) == shot(a)), 0, sum(shake(t, a, .9 * k, .7, 18) for a, k in JOLTS if shot(t) == shot(a)) + .006 * math.sin(61 * t) * (shot(t) == 9))))
look(stand, lambda t: tuple(seat(t)[1]), 50); bake(cam, 'lens', lambda t: seat(t)[2]); cam.dof.use_dof = True; bake(cam.dof, 'aperture_fstop', lambda t: seat(t)[3]); bake(cam.dof, 'focus_distance', lambda t: (Vector(fly(t)) - Vector(seat(t)[0])).length if shot(t) == 1 else (leaf(t) - Vector(seat(t)[0])).length if shot(t) == 4 and t < DIP else (Vector(seat(t)[1]) - Vector(seat(t)[0])).length)
