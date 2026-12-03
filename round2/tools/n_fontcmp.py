"""Width of a sample string in OPF's bundled faces vs Office's cloud faces of the same family and style.
Usage: n_fontcmp.py <opf fonts dir> <cloud fonts dir> <family>..."""
import glob, os, sys
from PIL import ImageFont
TEXT = 'The quick brown fox jumps over 1,284 lazy dogs'
opf, cloud = sys.argv[1], sys.argv[2]
def faces(files):
    out = {}
    for p in files:
        try:
            f = ImageFont.truetype(p, 100)
        except Exception:
            continue
        fam, sty = f.getname()
        out[(fam, sty)] = round(f.getlength(TEXT))
    return out
o = faces(glob.glob(os.path.join(opf, '**', '*.ttf'), recursive=True) + glob.glob(os.path.join(opf, '**', '*.otf'), recursive=True))
for fam in sys.argv[3:]:
    c = faces(glob.glob(os.path.join(cloud, fam, '*.ttf')))
    for key, w in sorted(c.items()):
        ow = o.get(key)
        print(fam, key[1], 'cloud', w, 'opf', ow, 'ratio', round(w / ow, 3) if ow else None)
