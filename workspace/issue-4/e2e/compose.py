"""Puts the gallery render and the real-server render of one screen side by side,
with a caption bar, and measures how much of the two differs."""
import sys
from PIL import Image, ImageDraw, ImageFont

FONT = "/tmp/fonttry/extracted/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
SHOTS = "/tmp/atomaton-workspace/e2e/shots"
OUT = f"{SHOTS}/pairs"
BAR = 96
GAP = 24

import os

os.makedirs(OUT, exist_ok=True)
font = ImageFont.truetype(FONT, 40, index=0)


def label(width, text):
    strip = Image.new("RGB", (width, BAR), (18, 24, 21))
    ImageDraw.Draw(strip).text((24, 24), text, font=font, fill=(224, 174, 85))
    return strip


def pair(screen, caption):
    left = Image.open(f"{SHOTS}/gallery/{screen}.jpg").convert("RGB")
    right = Image.open(f"{SHOTS}/real/{caption}.jpg").convert("RGB")
    width, height = left.size
    canvas = Image.new("RGB", (width * 2 + GAP, height + BAR * 2), (10, 14, 12))
    canvas.paste(label(width, "gallery (design fixtures)"), (0, 0))
    canvas.paste(label(width, "real server (/r/<code>)"), (width + GAP, 0))
    canvas.paste(left, (0, BAR))
    canvas.paste(right, (width + GAP, BAR))
    canvas.save(f"{OUT}/{screen}.jpg", quality=90)

    # How much of the frame differs: the screens are the same size, so this is a
    # like-for-like count rather than an impression.
    diff = 0
    left_pixels, right_pixels = left.load(), right.load()
    for y in range(height):
        for x in range(width):
            a, b = left_pixels[x, y], right_pixels[x, y]
            if abs(a[0] - b[0]) + abs(a[1] - b[1]) + abs(a[2] - b[2]) > 24:
                diff += 1
    total = width * height
    print(f"{screen}: {100 * (1 - diff / total):.2f}% of pixels match ({diff} of {total} differ)")


pair("04", "04-seat-wait")
pair("05", "05-table-wait")
pair("06", "06-table-turn")
pair("09", "09-showdown")
