"""Name, version, units per em and advance width of a sample string for font files. Usage: n_fontmeta.py <text> <font file>..."""
import sys
from PIL import ImageFont
text = sys.argv[1]
for p in sys.argv[2:]:
    f = ImageFont.truetype(p, 100)
    print(p.split('/')[-1], f.getname(), 'width@100px', round(f.getlength(text)))
