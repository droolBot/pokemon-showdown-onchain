# 2. Four shots. The question, the answer, two stakes that crash into each other, and the pot they make, with the winner on it.
B_, C_, D_ = 42, 84, 130; CUTS.update((B_, C_, D_)); tb, tc, td = B_ / FPS, C_ / FPS, D_ / FPS; HIT = td - 1 / FPS; END = LEN / FPS
shot = lambda t: 0 if t < tb - 1e-6 else 1 if t < tc - 1e-6 else 2 if t < td - 1e-6 else 3
PX = .0150 if tall else .0125; w1 = TYPE['1 SOL']['w']; w2 = TYPE['2 SOL']['w']; WIDE = 1.62; E1 = WIDE / w1; E2 = 3.3 / w2; CAP1, CAP2 = TYPE['cap'] * E1, TYPE['cap'] * E2
out_ = lambda t: 1 - soft(run(t, END - .34, END - .06))                       # the lights go out before it starts again

# the lines, each standing on the floor in its own shot
a = words('Think you’d win?', .505, (0, 0, .115), lambda t: .62, deep=.075)
for i, o in enumerate(a): seen(o, lambda t: shot(t) == 0)
b = words('Put SOL on it.', .60, (0, 0, .004), lambda t: .62, deep=.09)
for i, o in enumerate(b):
    seen(o, lambda t: shot(t) == 1); z = o.location.z; x = o.location.x
    bake(o, 'location', lambda t, i=i, x=x, z=z: (x, 0, z + .016 * run(t, tc - .42, tc) * abs(math.sin(71 * t + 2.1 * i))))      # something heavy is coming
def slide(t):  # how far each stake still is from the middle: in, a stare, a step back, and the crash
    u = t - tc; h = HIT - tc; return mix(2.35, .40, outq(run(u, 0, .34), 3)) + .05 * soft(run(u, h - .30, h - .13)) - .45 * run(u, h - .13, h) ** 2.4 + (.003 * math.sin(90 * t) if .34 < u < h - .13 else 0)
for s in (-1, 1):
    g = group(words('1 SOL', E1, (0, 0, .004), lambda t: .62 + 5 * run(t, HIT - .02, HIT), deep=.13)); half = WIDE / 2
    for o in g.children: seen(o, lambda t: shot(t) == 2)
    bake(g, 'location', lambda t, s=s: (s * (half + .015 + slide(t)), 0, 0)); bake(g, 'rotation_euler', lambda t, s=s: (0, s * .05 * (1 - run(t, tc + .12, tc + .34)) - s * .05 * run(t, HIT - .13, HIT), 0))
E3 = 1.95 / TYPE['SOL']['w']; ROW = TYPE['cap'] * E3 + .045; TOPZ = ROW - .035 if tall else CAP2 + .006      # on phones he stands beside the 2, on SOL
d = sum((words(s_, E3 if tall else E2, (x_, 0, .004 + z_), lambda t: (.64 + 6 * (1 - run(t, td, td + .22)) ** 2) * out_(t), deep=.13) for s_, x_, z_ in ((('SOL', 0, 0), ('2', -.40, ROW)) if tall else (('2 SOL', 0, 0),))), []); g = group(d)
for o in d: seen(o, lambda t: shot(t) == 3)
bake(g, 'scale', lambda t: (1 + .16 * (1 - outq(run(t, td, td + .20), 3)),) * 3)

# the two who put it there: one rides each stake in, one is left
def ride(name, s, flip):
    o, w, e = mon(name, PX, flip=flip, base=.80); seen(o, lambda t: shot(t) == 2 or (shot(t) == 3 and (s < 0 or t < td + .5)))
    return o, w, e
two = .40 if tall else next(o for o in d if o.name.startswith('2')).location.x + E2 * .34
p, wp, ep = ride('pikachu', -1, True); LAND = td + .86
def hop(t):
    if shot(t) < 3: return (-(WIDE / 2 + .015 + slide(t)) - .1, .02, CAP1 + .006)
    u = run(t, td, LAND); return (mix(-1.1, two, soft(u)), .02, mix(CAP1, TOPZ, u) + 4 * .78 * u * (1 - u) * (1 - .15 * u))
bake(p, 'location', hop); bake(p, 'rotation_euler', lambda t: (0, (-.26 * (1 - soft(run(t, tc + .1, tc + .4))) - .20 * run(t, HIT - .30, HIT - .13) * (1 - run(t, HIT - .12, HIT - .04)) + .24 * run(t, HIT - .12, HIT - .04)) * (shot(t) == 2) + (2 * math.pi * soft(run(t, td, LAND - .06)) if shot(t) == 3 else 0), 0))
bake(p, 'scale', lambda t: (1 + .16 * math.sin(math.pi * run(t, LAND, LAND + .20)), 1, 1 - .20 * math.sin(math.pi * run(t, LAND, LAND + .20)) + .06 * math.sin(math.pi * run(t, LAND + .20, LAND + .36))))
bake(wp, 'default_value', lambda t: (1 - run(t, td, td + .25)) if shot(t) == 3 else 0); bake(ep, 'default_value', lambda t: .80 * out_(t))
m, wm, em_ = ride('mewtwo', 1, False)
bake(m, 'location', lambda t: (WIDE / 2 + .015 + slide(t) + .1, .02, CAP1 + .05 + .02 * math.sin(6 * t)) if shot(t) < 3 else (1.1 + 7.5 * (t - td), .3, CAP1 + 2.2 * (t - td)))
bake(m, 'rotation_euler', lambda t: (0, (.22 * (1 - soft(run(t, tc + .1, tc + .4))) + .16 * run(t, HIT - .30, HIT - .13) * (1 - run(t, HIT - .12, HIT - .04)) - .20 * run(t, HIT - .12, HIT - .04)) if shot(t) == 2 else 9 * (t - td), 0)); bake(wm, 'default_value', lambda t: 1 if shot(t) == 3 else 0)

# the line on the floor they meet on, and the ring the crash throws
for s, col in ((-1, WARM), (1, COOL)): beam((s * 6, -.34), (0, -.34), col, lambda t: (1.6 * run(t, tc, tc + .10) if shot(t) == 2 else 0))
beam((-6, -.34), (6, -.34), WHITE, lambda t: (1.5 * (1 - run(t, td, td + 1.1)) ** 2 + .22) * out_(t) if shot(t) == 3 else 0)
N = 200; ro, _ = glow('shock', [(r * math.cos(6.28318531 * i / N), r * math.sin(6.28318531 * i / N), 0) for i in range(N) for r in (.93, 1.0)], [(2 * i, 2 * ((i + 1) % N), 2 * ((i + 1) % N) + 1, 2 * i + 1) for i in range(N)], (1, .80, .52), lambda t: 5 * (1 - run(t, td, td + .75)) ** 2 if shot(t) == 3 else 0, (0, 0, .003)); bake(ro, 'scale', lambda t: (.2 + 6.4 * outq(run(t, td, td + .8), 2) if shot(t) == 3 else .001,) * 2 + (1,))

# light: a key from above, one side warm, one side cool
key = lambda t: (34, 40, 26, 40)[shot(t)] * out_(t); area((0, -2.6, 3.4), (0, 0, .3), 2.6, key, WHITE, sy=.8, spread=80)
sweep = area((-4, -1.3, 1.7), (0, 0, .3), .5, lambda t: 60 * (shot(t) == 0) + 30 * (shot(t) == 1), WHITE, sy=1.4, spread=60); bake(sweep, 'location', lambda t: (mix(-3.6, 3.6, run(t, -.2, tb + .2)) if shot(t) == 0 else -2.4, -1.3, 1.5))
near = lambda t: run(t, tc - .42, tc) ** 2
for s, col in ((-1, WARM), (1, COOL)):
    area((s * 3.4, 1.3, .9), (0, 0, .3), .6, lambda t: ((26, 34 + 130 * near(t), 130, 44)[shot(t)]) * out_(t), col, sy=1.8, glossy=False); area((s * 3.2, -1.7, .5), (s * .4, 0, .3), .4, lambda t: ((0, 26 * near(t), 60, 5)[shot(t)]) * out_(t), col, sy=1.0, spread=90)
    area((s * 2.6, 2.6, .30), (s * 1.8, 4.4, 1.0), 2.4, lambda t: ((4, 4, 4, 6)[shot(t)]) * out_(t), col, sy=.5)
bulb((0, -.7, .7), lambda t: 520 * (1 - run(t, td, td + .30)) ** 2 if shot(t) == 3 else 0, (1, .72, .42), r=.4)

GOLD = np.array([(0, 5, 4.4, 3.2), (.22, 3.8, 2.2, .5), (.6, 2.2, .6, .05), (1, .25, .04, .012)], np.float32); ICE = np.array([(0, 3.4, 4.6, 5.4), (.35, .8, 2.0, 4.4), (1, .03, .10, .28)], np.float32); HOT = np.array([(0, 5, 4.2, 2.8), (.35, 3.6, 1.7, .4), (1, .3, .07, .015)], np.float32)
bits = Bits(6000, PX * .5)
def scrape(s, tab, seed):
    rng = np.random.default_rng(seed); n = 900; born = np.sort(rng.uniform(tc, tc + .30, n)); r = rng.uniform(size=(n, 5)); x0 = np.array([s * (.03 + slide(b) + WIDE * q) for b, q in zip(born, r[:, 0])])
    def job(t):
        if shot(t) != 2: return None
        a = t - born; L = .16 + .30 * r[:, 1]; on = (a > 0) & (a < L)
        if not on.any(): return None
        a, L, q = a[on], L[on], r[on]; v = 2.6 * q[:, 2] * s; P = np.stack([x0[on] + v * a, -.16 - .3 * q[:, 3] * a, .01 + (1.6 * q[:, 4]) * a - 3.0 * a * a], 1); return P, .010 + .018 * q[:, 1] * (1 - a / L), ramp(tab, a / L)
    return job
def cut(job):  # only in the last shot, and gone with its lights
    def f(t): r = job(t) if shot(t) == 3 else None; return r and (r[0], r[1], r[2] * out_(t))
    return f
bits.jobs = [scrape(-1, HOT, 3), scrape(1, ICE, 4), cut(burst((0, -.15, .35), HIT, 460, 13.5, 1.5, GOLD, seed=8, up=3.6, g=-.9, drag=5.5, size=(.014, .046))), cut(burst((0, -.15, .30), HIT, 170, 11.5, 1.35, ICE, seed=9, up=3.2, g=-.9, drag=5.5, size=(.014, .040))), cut(embers(((-2.3, -.9, .0), (2.3, 1.2, 1.0)), td + .5, END - .5, 22, np.array([(0, 3.0, 1.9, .7), (1, .25, .09, .02)], np.float32)))]

if tall: look((0, -3.2, .78), (0, 0, .66), 50)
else:
    def seat(t):
        k = shot(t)
        if k == 0: u = t / tb; return (0, -6.35 + .30 * u, .62), (0, 0, .24)
        if k == 1: u = (t - tb) / (tc - tb); return (-1.74 + .16 * u, -4.36, .30), (-.29 + .08 * u, 0, .25)
        if k == 2: return (0, -6.30 + .16 * run(t, tc, td), .66), (0, 0, .42)
        u = soft(run(t, td, END)); return (0, -6.05 + .35 * u, .72 - .10 * u), (0, 0, .47)
    def cam_at(t):
        l = Vector(seat(t)[0]); q = .004 * near(t) if shot(t) == 1 else 0; return tuple(l + Vector((shake(t, td, .05, .7, 15) + q * math.sin(80 * t), 0, shake(t, td, .045, .7, 18) + q * math.sin(97 * t))))
    look(cam_at, lambda t: seat(t)[1], 50); bake(cam, 'lens', lambda t: 38 if shot(t) == 1 else 50)
