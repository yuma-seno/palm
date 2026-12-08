#!/usr/bin/env python3
"""Assemble a contact sheet JPEG from rendered PNGs: sheet.py out.jpg cols cellw a.png b.png ..."""
import sys
from PIL import Image
out, cols, cellw = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
paths = sys.argv[4:]
ims = [Image.open(p).convert("RGB") for p in paths]
cells = [(im, max(1, round(im.width * cellw / im.width))) for im in ims]
scaled = []
for (im, _) in cells:
    s = cellw / im.width
    scaled.append(im.resize((cellw, round(im.height * s)), Image.LANCZOS))
rows = (len(scaled) + cols - 1) // cols
ch = max(i.height for i in scaled)
pad, label = 10, 16
W = cols * (cellw + pad) + pad
H = rows * (ch + pad + label) + pad
sheet = Image.new("RGB", (W, H), (26, 26, 26))
from PIL import ImageDraw
d = ImageDraw.Draw(sheet)
for i, im in enumerate(scaled):
    r, c = divmod(i, cols)
    x = pad + c * (cellw + pad)
    y = pad + r * (ch + pad + label)
    sheet.paste(im, (x, y))
    d.text((x + 2, y + ch + 3), paths[i].split("/")[-1].replace(".png", ""), fill=(160, 160, 160))
sheet.save(out, quality=82, optimize=True)
print(out, sheet.size, "%d KB" % (len(open(out, 'rb').read()) // 1024))
