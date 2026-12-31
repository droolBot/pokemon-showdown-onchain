# 1. What a coin does. Six shots: you launch it, people trade it, it buys a card, then another, and another, until
# they fill a wall. A reserve buys any card with the name its coin picked, so every one is a Charizard, no two alike.
CUT = (42, 76, 112, 134, 158); CUTS.update(CUT); T0 = [0] + [f / FPS for f in CUT]; END = LEN / FPS
shot = lambda t: sum(t > x - 1e-6 for x in T0[1:]); out_ = lambda t: 1 - soft(run(t, END - .34, END - .06))         # which shot; the lights go out before it starts again
H1 = 1.45; STEP = H1 * 63 / 88 + .12
BUYS = [('base1-4', 0, T0[2] + 9 / FPS), ('me2-125', 1, T0[3] + 4 / FPS), ('sv3-223', -1, T0[4] + 4 / FPS), ('ex15-100', 2, T0[4] + 12 / FPS), ('swsh35-74', -2, T0[4] + 17 / FPS)]    # card, its place, when it lands
def drop(t, at, g=30): return .5 * g * (at - t) ** 2 if t < at else .045 * math.exp(-10 * (t - at)) * abs(math.sin(17 * (t - at)))   # above its place: it falls, and lands with a knock

# the lines, each on the floor of its own shot, in front of what it talks about
def line(s, k, em, at, deep=.08, on=lambda t: .62):
    objs = words(s, em, at, on, deep=deep)
    for o in objs: seen(o, lambda t: shot(t) == k)
    return objs
if not tall:
    for i, o in enumerate(line('You launch a coin.', 0, .455, (0, 0, .004))):  # and up it goes, letter by letter
        x, z = o.location.x, o.location.z; bake(o, 'location', lambda t, i=i, x=x, z=z: (x, 0, z + 34 * max(0, t - (30 + .42 * i) / FPS) ** 2))
    price = lambda x: .105 * math.sin(1.9 * x) + .075 * math.sin(4.3 * x + 1.3) + .035 * math.sin(9.1 * x + .4)                      # up and down, like any coin
    for o in line('People trade it.', 1, .505, (0, 0, .30)):
        x, z = o.location.x, o.location.z; bake(o, 'location', lambda t, x=x, z=z: (x, 0, z + price(x + 2.4 * (t - T0[1]))))
    for s, k, em, cx in (('It buys a Charizard.', 2, .37, 0), ('Then another.', 3, .50, STEP / 2), ('And another.', 4, .59, 0)):
        for o in line(s, k, em, (cx, -.55, .088 if 'y' in s else .004)):                       # every card that lands makes the letters jump, the near ones first
            x, z = o.location.x, o.location.z
            def hop(t, x=x, z=z):
                up = 0
                for _, p, at in BUYS: a = t - at - .045 * abs(x - p * STEP); up += .10 * math.exp(-9 * a) * abs(math.sin(15 * a)) if a > 0 and shot(at) == shot(t) else 0
                return (x, -.55, z + up)
            bake(o, 'location', hop)
for id, p, at in BUYS:
    o, fb = card(id, H1); seen(o, lambda t, at=at: 2 <= shot(t) < 5 and t > at - .5)
    bake(o, 'location', lambda t, p=p, at=at: (p * STEP, 0, drop(t, at))); bake(o, 'rotation_euler', lambda t, p=p, at=at: (0, (.5 if p > 0 else -.4) * max(0, at - t), 0))
    bake(fb.inputs['Emission Strength'], 'default_value', lambda t, at=at: .16 + .30 * math.exp(-(t - at) / .10) * (t >= at))

# the wall: it fills from the middle, column by column, like the cards were poured in
WALL = """xy12-13 sm10-20 swsh9-18 pl3-143 swsh35-74 sma-SV49 ex15-100 base1-4 me2-125 sv3-223 swsh3-20 g1-12 swshp-SWSH260 me2-130 xy2-12
pgo-11 me2-109 swsh12pt5-20 sv3pt5-199 xy2-69 gym2-2 me2pt5-22 swshp-SWSH050 ecard1-6 sv3-228 smp-SM60 neo4-107 swsh9-154 xy2-100 sm3-150
ecard1-39 sm10-194 xy12-101 base5-4 sv3pt5-183 smp-SM247 sv4pt5-234 swsh9-174 swshp-SWSH133 me2-13 dp3-3 swsh9-153 ex6-105 swsh45sv-SV107 g1-RC5
smp-SM211 bw8-136 swsh12pt5-18 sm12-212 swsh11tg-TG03 ecard3-146 swshp-SWSH262 sv3pt5-6 sm75-3 svp-56 pl4-1 xyp-XY121 sm10-217 swshp-SWSH075 swsh35-79"""
WALL = [r.split() for r in WALL.split('\n')]; HW, R, YW = 1.0, 9.5, 2.6; PITCH = (HW * 63 / 88 + .035) / R; rnd = random.Random(5); last = 0
for r, row in enumerate(WALL):
    for c, id in enumerate(row):
        q = c - len(row) // 2; th = q * PITCH; at = T0[5] - .24 + .075 * abs(q) + .215 * r + rnd.uniform(-.035, .035); last = max(last, at if abs(q) < 6 else 0)
        o, fb = card('z-' + id, HW); seen(o, lambda t, at=at: shot(t) == 5 and t > at - .6); o.rotation_euler = (0, 0, -th); x, y, z = R * math.sin(th), YW - R * (1 - math.cos(th)), r * (HW + .035)
        bake(o, 'location', lambda t, x=x, y=y, z=z, at=at: (x, y, z + drop(t, at, 34))); bake(fb.inputs['Emission Strength'], 'default_value', lambda t, at=at: (.035 + .16 * math.exp(-(t - at) / .10) * (t >= at)) * out_(t))
if not tall: line('That’s its reserve.', 5, .57, (0, -.9, .004), deep=.10, on=lambda t: .72 * soft(run(t, last - .10, last + .22)) * out_(t))

# light: a key from above, one side warm, one side cool
key = lambda t: (34, 34, 60, 60, 60, 0)[shot(t)]; area((0, -2.8, 3.5), (0, 0, .4), 2.6, key, WHITE, sy=.9, spread=80)
sweep = area((-4, -1.3, 1.7), (0, 0, .3), .5, lambda t: 60 * (shot(t) == 0), WHITE, sy=1.4, spread=60); bake(sweep, 'location', lambda t: (mix(-3.6, 3.6, run(t, -.2, T0[1] + .2)), -1.3, 1.5))
for s, col in ((-1, WARM), (1, COOL)):
    area((s * 3.4, 1.4, 1.0), (0, 0, .5), .6, lambda t: (26, 120, 90, 90, 90, 0)[shot(t)], col, sy=1.8, glossy=False)
    area((s * 3.0, -1.8, .7), (s * .3, 0, .4), .4, lambda t: (0, 34, 10, 10, 10, 0)[shot(t)], col, sy=1.0, spread=90)
    area((s * 5.2, -2.2, 1.6), (s * 3.6, 2.0, 1.4), 1.6, lambda t: 60 * (shot(t) == 5) * out_(t), col, sy=2.4, glossy=False, spread=110)
area((0, -2.6, 5.6), (0, 2.6, .9), 2.6, lambda t: 118 * (shot(t) == 5) * out_(t), WHITE, sy=1.2, glossy=False, spread=80)
gleam = area((0, -8.6, 2.2), (0, 2.6, 1.4), .7, lambda t: (0 if tall else 70) * (shot(t) == 5) * out_(t), WHITE, sy=4.5, spread=140); bake(gleam, 'location', lambda t: (mix(-13, 13, run(t, last - .1, END - .2)), -8.6, 2.2))      # runs over the foil
area((0, -3.4, 2.6), (0, -.9, .2), 2.0, lambda t: 26 * soft(run(t, last - .1, last + .25)) * out_(t) * (shot(t) == 5), WHITE, sy=.6, spread=80)

HOT = np.array([(0, 5, 4.2, 2.8), (.35, 3.6, 1.7, .4), (1, .3, .07, .015)], np.float32); bits = Bits(2600, .0061)
def within(job):  # what flies when a card lands stays in the shot it landed in
    return lambda t: job(t) if shot(job.at) == shot(t) else None
for i, (_, p, at) in enumerate(BUYS): j = burst((p * STEP, -.06, .02), at, 240, 3.4, .55, HOT, seed=30 + i, up=.5, g=-3.0, flat=.35, size=(.008, .022)); j.at = at; bits.jobs.append(within(j))

if tall: look((0, -6.4, 1.55), (0, 2.6, 1.42), 62)
else:
    def seat(t):
        k = shot(t); u = (t - T0[k]) / ((T0 + [END])[k + 1] - T0[k])
        if k == 0: return (0, -6.35 + .30 * u, .62), (0, 0, .24)
        if k == 1: return (.34 - .20 * u, -6.0, .74), (0, 0, .48)
        if k == 2: return (-.55 + .12 * u, -5.15, .52), (-.02, 0, .66)
        if k == 3: return (STEP / 2 - 1.55 + .10 * u, -4.85, .46), (STEP / 2 - .02, 0, .68)
        if k == 4: return (1.45 - .10 * u, -5.35 - .25 * u, .46), (-.04, 0, .70)
        q = outq(run(t, T0[5], END), 3); return (0, mix(-3.7, -7.6, q), mix(1.1, 1.90, q)), (0, 2.6, mix(1.30, .63, q))
    def cam_at(t):
        l = Vector(seat(t)[0]); hit = [at for _, _, at in BUYS if shot(at) == shot(t)]; return tuple(l + Vector((sum(shake(t, a, .012, .45, 26) for a in hit), 0, sum(shake(t, a, .030, .45, 24) for a in hit))))
    look(cam_at, lambda t: seat(t)[1], 50); bake(cam, 'lens', lambda t: (50, 50, 44, 40, 40, 40)[shot(t)])
