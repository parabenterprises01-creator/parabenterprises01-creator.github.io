"""Build app icons and images from the founder's logo (logo 1.png).
Usage: python3 tools/gen_icons.py <path-to-logo-1.png>"""
import sys
from PIL import Image, ImageDraw, ImageFilter

src = Image.open(sys.argv[1]).convert('RGB')
emblem = src.crop((540, 80, 870, 410))                     # moon + Om + 27 stars
card = src.crop((360, 30, 1050, 768))                      # full logo card
# sample the emblem's own sky colour at its top and bottom edges
def avg(box):
    px = list(emblem.crop(box).getdata())
    return tuple(sum(c[i] for c in px) // len(px) for i in range(3))
EDGE_TOP = avg((0, 0, 330, 6))
EDGE_BOTTOM = avg((0, 324, 330, 330))

def gradient(size, top=None, bottom=None):
    top = top or EDGE_TOP
    bottom = bottom or EDGE_BOTTOM
    g = Image.new('RGB', (1, size))
    for y in range(size):
        t = y / (size - 1)
        g.putpixel((0, y), tuple(int(a + (b - a) * t) for a, b in zip(top, bottom)))
    return g.resize((size, size))

def plain(size):
    return emblem.resize((size, size), Image.LANCZOS)

def padded(size, scale):
    bg = gradient(size)
    inner = int(size * scale)
    e = emblem.resize((inner, inner), Image.LANCZOS)
    mask = Image.new('L', (inner, inner), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, inner, inner), fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(inner * 0.08))
    bg.paste(e, ((size - inner) // 2, (size - inner) // 2), mask)
    return bg

plain(192).save('icons/icon-192.png', optimize=True)
plain(512).save('icons/icon-512.png', optimize=True)
padded(512, 0.78).save('icons/maskable-512.png', optimize=True)   # Android safe zone
padded(180, 0.86).save('icons/apple-touch-icon.png', optimize=True)
plain(48).save('icons/favicon-48.png', optimize=True)
card.resize((520, int(520 * card.height / card.width)), Image.LANCZOS).save('img/logo-card.jpg', quality=86, optimize=True, progressive=True)
print('icons done')
