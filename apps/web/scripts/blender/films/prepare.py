# python -X utf8 prepare.py <Archivo at weight 700, width 112, as .ttf>   what the films are made of -> tex/
# The font: fonttools varLib.instancer "Archivo[wdth,wght].ttf" wght=700 wdth=112
import io, json, os, shutil, sys, urllib.request
from fontTools.ttLib import TTFont
from PIL import Image
MONS = 'pikachu umbreon blastoise rayquaza mewtwo gengar'.split()
CARDS = 'base1-4 me2-125 sv3-223 ex15-100 swsh35-74 sv8-238 swsh7-215 base1-2 swsh7-218 base1-10 swsh8-271'.split()
WALL = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'reserve.py'), encoding='utf8').read().split('WALL = """')[1].split('"""')[0].split()   # smaller scans: these stand further off
LINES = 'You launch a coin.|People trade it.|It buys a Charizard.|Then another.|And another.|That’s its reserve.|Think you’d win?|Put SOL on it.|1 SOL|1.95 SOL|1.95|SOL|Buy your fighter.|From 0.01 SOL.'.split('|')
os.makedirs('tex', exist_ok=True)
def get(url): return Image.open(io.BytesIO(urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})).read()))

# every frame of a battle sprite side by side in one picture, cut to what is drawn, with its timing
info = {}
for n in MONS:
    im = get(f'https://play.pokemonshowdown.com/sprites/gen5ani/{n}.gif'); fr, ms = [], []
    for i in range(im.n_frames): im.seek(i); fr.append(im.convert('RGBA').copy()); ms.append(im.info.get('duration', 100))
    bs = [a.getbbox() for a in fr]; box = (*(min(b[k] for b in bs) for k in (0, 1)), *(max(b[k] for b in bs) for k in (2, 3)))
    w, h = box[2] - box[0] + 2, box[3] - box[1] + 2; cols = min(len(fr), 8192 // w); rows = -(-len(fr) // cols); sheet = Image.new('RGBA', (cols * w, rows * h))
    for i, a in enumerate(fr): sheet.paste(a.crop(box), ((i % cols) * w + 1, (i // cols) * h + 1))
    sheet.save(f'tex/{n}.png'); info[n] = dict(w=w, h=h, cols=cols, rows=rows, n=len(fr), ms=ms)
json.dump(info, open('tex/sprites.json', 'w'))
for id, size, to in [(c, '_hires', c) for c in CARDS] + [(c, '', 'z-' + c) for c in WALL]:
    s, no = id.rsplit('-', 1); at = f'https://images.scrydex.com/pokemon/{id}/small' if s == 'me2pt5' else f'https://images.pokemontcg.io/{s}/{no}{size}.png'  # its newest set is kept elsewhere
    get(at).convert('RGBA').save(f'tex/{to}.png')

# where each letter of a line stands, in ems, with the font's own kerning and the site's tight spacing
shutil.copy(sys.argv[1], 'tex/archivo.ttf'); f = TTFont('tex/archivo.ttf'); cmap, hm, upm, g = f.getBestCmap(), f['hmtx'], f['head'].unitsPerEm, f['GPOS'].table
ids = sorted({i for r in g.FeatureList.FeatureRecord if r.FeatureTag == 'kern' for i in r.Feature.LookupListIndex})
def kern(a, b):
    for st in (st for i in ids for st in g.LookupList.Lookup[i].SubTable):
        if st.LookupType == 9: st = st.ExtSubTable
        if st.LookupType != 2 or a not in st.Coverage.glyphs: continue
        if st.Format == 1:
            for p in st.PairSet[st.Coverage.glyphs.index(a)].PairValueRecord:
                if p.SecondGlyph == b: return (p.Value1.XAdvance or 0) if p.Value1 else 0
        else:
            v = st.Class1Record[st.ClassDef1.classDefs.get(a, 0)].Class2Record[st.ClassDef2.classDefs.get(b, 0)].Value1
            if v and getattr(v, 'XAdvance', 0): return v.XAdvance
    return 0
out = {'cap': f['OS/2'].sCapHeight / upm}
for s in LINES:
    x, at, prev = 0, [], None
    for ch in s:
        n = cmap[ord(ch)]; x += (kern(prev, n) / upm - .045) if prev else 0; at.append([ch, round(x, 4)]); x += hm[n][0] / upm; prev = n
    out[s] = dict(w=round(x, 4), at=at)
json.dump(out, open('tex/type.json', 'w', encoding='utf8'), ensure_ascii=False)
