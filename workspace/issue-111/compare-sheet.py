"""The i sheet: the design's palm-stats-info against a ?s=12i render."""
import sys
from PIL import Image

def load(p):
    return Image.open(p).convert('RGB')

def lum(px):
    return 0.299 * px[0] + 0.587 * px[1] + 0.114 * px[2]

def ink_bbox(im, box, lo=100, hi=1e9):
    x0, y0, x1, y1 = [int(v * 2) for v in box]
    minx, miny, maxx, maxy = 10**9, 10**9, -1, -1
    for y in range(y0, y1):
        for x in range(x0, x1):
            v = lum(im.getpixel((x, y)))
            if lo <= v <= hi:
                if x < minx: minx = x
                if y < miny: miny = y
                if x > maxx: maxx = x
                if y > maxy: maxy = y
    if maxx < 0:
        return None
    return (minx / 2, miny / 2, maxx / 2, maxy / 2)

def sheet_top(im):
    """The first row of the sheet, read up column x=200 from the footer."""
    for y in range(840 * 2, 400 * 2, -1):
        px = im.getpixel((200 * 2, y))
        if lum(px) < 12:
            return y / 2
    return None

REGIONS = {
    'handle':       (170, 515, 220, 535, 25, 1e9),
    'title':        (20, 560, 120, 595, 60, 1e9),
    'value':        (300, 555, 370, 595, 60, 1e9),
    'def line 1':   (20, 610, 370, 640, 60, 1e9),
    'def line 2':   (20, 640, 370, 672, 60, 1e9),
    'ideal':        (20, 685, 220, 715, 30, 1e9),
    'button':       (20, 725, 372, 810, 100, 1e9),
    'close word':   (150, 755, 250, 795, 0, 60),
}

def main(a, b):
    A, B = load(a), load(b)
    print('sheet top   design', sheet_top(A), ' render', sheet_top(B))
    print(f'{"region":12} {"design":26} {"render":26} delta')
    for name, (x0, y0, x1, y1, lo, hi) in REGIONS.items():
        ba = ink_bbox(A, (x0, y0, x1, y1), lo, hi)
        bb = ink_bbox(B, (x0, y0, x1, y1), lo, hi)
        if ba is None or bb is None:
            print(f'{name:12} {str(ba):26} {str(bb):26} --')
            continue
        d = tuple(round(bb[i] - ba[i], 1) for i in range(4))
        print(f'{name:12} {str(ba):26} {str(bb):26} {d}')

main(sys.argv[1], sys.argv[2])
