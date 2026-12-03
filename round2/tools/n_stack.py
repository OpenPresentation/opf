"""Stack labeled sheets vertically into one viewing image. Usage: n_stack.py <out.png> <sheet.png>..."""
import sys
from PIL import Image
ims = [Image.open(p).convert('RGB') for p in sys.argv[2:]]
w = max(i.width for i in ims); h = sum(i.height for i in ims) + 6 * (len(ims) - 1)
out = Image.new('RGB', (w, h), (255, 255, 255)); y = 0
for i in ims:
    out.paste(i, (0, y)); y += i.height + 6
out.save(sys.argv[1])
