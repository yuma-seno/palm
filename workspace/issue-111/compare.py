"""Compare one screen's render against the design PNG, feature by feature.

Both images are the 390x844 design at 2x. The numbers below are the design's own
(1x) coordinates, doubled inside the script. Prints each region's ink bounding
box in both images, so a shifted element shows up as a difference between them.
"""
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

REGIONS = {
    'VPIP name':       (34, 194, 80, 212, 100, 1e9),
    'PFR name':        (150, 194, 200, 212, 100, 1e9),
    'won name':        (270, 194, 318, 212, 100, 1e9),
    'VPIP count':      (34, 214, 112, 232, 40, 1e9),
    'ATS name':        (40, 268, 90, 288, 100, 1e9),
    '3-BET name':      (40, 324, 90, 344, 100, 1e9),
    'WTSD name':       (40, 380, 96, 400, 100, 1e9),
    'WSD name':        (40, 436, 96, 456, 100, 1e9),
    'WWSF name':       (40, 492, 106, 512, 100, 1e9),
    'aggr name':       (40, 548, 170, 568, 100, 1e9),
    'street label':    (40, 630, 250, 660, 60, 1e9),
    'flop name':       (60, 738, 128, 766, 60, 1e9),
    'turn name':       (163, 738, 231, 766, 60, 1e9),
    'river name':      (266, 738, 334, 766, 60, 1e9),
    'ATS groove':      (44, 290, 348, 308, 22, 45),
    '3BET groove':     (44, 346, 348, 364, 22, 45),
    'ATS tick upper':  (190, 288, 200, 310, 100, 1e9),
    'ring1 arc':       (44, 118, 110, 186, 100, 1e9),
    'ring1 groove':    (44, 118, 110, 186, 22, 45),
    'card1 row':       (20, 150, 140, 152, 12, 40),
    'flop bar':        (55, 680, 130, 735, 100, 1e9),
}

def main(a, b):
    A, B = load(a), load(b)
    print(f'{"region":16} {"design":26} {"render":26} delta')
    for name, (x0, y0, x1, y1, lo, hi) in REGIONS.items():
        ba = ink_bbox(A, (x0, y0, x1, y1), lo, hi)
        bb = ink_bbox(B, (x0, y0, x1, y1), lo, hi)
        if ba is None or bb is None:
            print(f'{name:16} {str(ba):26} {str(bb):26} --')
            continue
        d = tuple(round(bb[i] - ba[i], 1) for i in range(4))
        print(f'{name:16} {str(ba):26} {str(bb):26} {d}')

main(sys.argv[1], sys.argv[2])
