# 3. What a card is for. Real cards glide past; whichever stands in the light sends its Pokémon out.
ROW = [('sv8-238', 'pikachu', (1.0, .72, .20), .0168), ('swsh7-215', 'umbreon', (.20, .92, .78), .0168), ('base1-2', 'blastoise', (.22, .60, 1.0), .0142), ('swsh7-218', 'rayquaza', (.30, 1.0, .46), .0122), ('base1-10', 'mewtwo', (.62, .44, 1.0), .0136), ('swsh8-271', 'gengar', (1.0, .28, .52), .0142)]   # card, Pokémon, the colour of its art, size of a pixel
N_, T, D, Hc, TOP = len(ROW), LEN / FPS / len(ROW), 1.06, 1.12, .0515; GO, POP, BACK = .40, .34, 1.12
if tall: D = 1.0
inst = lambda k, t: t - k * T                                             # time since card k's turn began (its turn starts with the glide)
def pos(t): k = math.floor(t / T + 1e-9); u = (t / T - k) * T; return k - 1 + (soft(run(u, 0, GO)) * .5 + outq(run(u, 0, GO), 3) * .5)       # which card stands in the light
def here(k, t): return max(0, 1 - abs((pos(t) - k + N_ / 2) % N_ - N_ / 2))
def tint(t):
    p = pos(t) % N_; i = int(math.floor(p)); f = p - i; a, b = ROW[i % N_][2], ROW[(i + 1) % N_][2]; return tuple(mix(a[j], b[j], f) for j in range(3))
_, ring = platform((0, -.14), .66, WHITE, 1.9); bake(ring.inputs[0], 'default_value', lambda t: (*tint(t), 1))
for k, (id, name, col, px) in enumerate(ROW):
    o, fb = card(id, Hc); x = lambda t, k=k: ((k - pos(t) + N_ / 2) % N_ - N_ / 2) * D
    out_t = lambda t, k=k: (t - k * T) % (N_ * T)                           # seconds into this card's own turn, however far round the loop
    e = lambda t, q=out_t: run(q(t), POP, POP + .12) * (1 - run(q(t), BACK, BACK + .16))    # its Pokémon is out
    bake(o, 'location', lambda t, x=x, k=k: (x(t), -.02 + .10 * (1 - here(k, t)), TOP + .035 + .012 * math.sin(2 * math.pi * t / (LEN / FPS) * 2 + k)))
    seen(o, lambda t, x=x: abs(x(t)) < (N_ / 2 - .35) * D); bake(o, 'rotation_euler', lambda t, x=x: (0, 0, -.16 * clamp(x(t) / D, -2, 2)))
    bake(fb.inputs['Emission Strength'], 'default_value', lambda t, k=k, e=e, q=out_t: .035 + .16 * here(k, t) - .10 * e(t) + .9 * math.exp(-((q(t) - POP) / .05) ** 2) + .5 * math.exp(-((q(t) - BACK - .15) / .05) ** 2))
    s, w, em = mon(name, px, base=.80, clock=lambda t, q=out_t: max(0, q(t) - POP)); seen(s, lambda t, q=out_t: POP <= q(t) < BACK + .15)
    grow = lambda t, q=out_t: back(run(q(t), POP, POP + .22), 1.5) * (1 - soft(run(q(t), BACK + .02, BACK + .15))) * .94 + .06
    bake(s, 'scale', lambda t, g=grow: (g(t),) * 3); bake(s, 'location', lambda t, q=out_t: (0, -.44, TOP + .16 * (1 - soft(run(q(t), POP, POP + .2))) + .5 * soft(run(q(t), BACK + .02, BACK + .15))))
    bake(w, 'default_value', lambda t, q=out_t: max(1 - run(q(t), POP + .08, POP + .24), run(q(t), BACK - .04, BACK + .04))); bake(em, 'default_value', lambda t, q=out_t: .80 + 1.6 * (1 - run(q(t), POP, POP + .26)) + 1.0 * run(q(t), BACK, BACK + .1))
pulse = lambda t: math.exp(-(((t % T) - POP - .03) / .07) ** 2)
for args in (((0, -1.7, 2.9), (0, -.2, .4), .8, 11, .7, 60),):
    l = area(args[0], args[1], args[2], lambda t: args[3] + 14 * pulse(t), (1, .97, .93), sy=args[4], spread=args[5])
for s in (-1, 1): l = area((s * 1.9, 1.0, 1.0), (0, -.1, .6), .5, lambda t: 60 + 70 * pulse(t), WHITE, sy=1.6, glossy=False); bake(l.data, 'color', tint)
l = area((0, 3.0, .35), (0, 4.4, 1.0), 3.2, lambda t: 8 + 8 * pulse(t), WHITE, sy=.5); bake(l.data, 'color', tint)
area((0, -4.2, 2.6), (0, 0, .5), 3.6, 4.6, (1, .97, .94), sy=1.0, spread=120)                                     # just enough to read the ones that wait
b = bulb((0, -.75, .75), lambda t: 60 * pulse(t), WHITE, r=.25); bake(b.data, 'color', tint)
bits = Bits(3600, .0061)
def puff(k):
    c = np.array(ROW[k][2]); tab = np.array([(0, *(1.6 + 3.0 * c)), (.3, *(3.2 * c)), (1, *(.12 * c))], np.float32); j = burst((0, -.42, .50), k * T + POP + .02, 420, 2.4, .62, tab, seed=20 + k, up=.35, g=-1.4, size=(.009, .026)); return j
bits.jobs = [puff(k) for k in range(N_)]
if tall: look((0, -3.02, .98), (0, -.1, .55), 50)
else:
    # the words turn over like a departures board while the cards glide. A rarer card has a higher level, so it does hit harder (docs: how cards become Pokémon)
    HALF, h, z0 = LEN / FPS / 2, .66 * TYPE['cap'] / 2, 1.46
    for s, first in (('Rarer hits harder.', 2 * T + BACK), ('Cards that fight.', 2 * T + BACK + HALF)):
        for i, o in enumerate(words(s, .66, (0, 2.6, z0), .95)):
            p = lambda t, a=first + .016 * i: (t - a) % (2 * HALF)          # since the letter in its place began to give way
            tip = lambda t, p=p: math.pi / 2 * (run(p(t), HALF, HALF + .13) ** 2 - (1 - outq(run(p(t), .13, .36), 3)))
            seen(o, lambda t, p=p: .13 <= p(t) < HALF + .13); bake(o, 'rotation_euler', lambda t, r=tip: (r(t), 0, 0))
            bake(o, 'location', lambda t, r=tip, x=o.location.x: (x, 2.6 + h * math.sin(r(t)), z0 + h - h * math.cos(r(t))))
    look(lambda t: (.07 * math.sin(2 * math.pi * t * FPS / LEN), -6.30, 1.30), lambda t: (0, 0, .80), 50)
