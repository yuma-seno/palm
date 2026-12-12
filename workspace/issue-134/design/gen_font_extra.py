#!/usr/bin/env python3
"""The design file's own font, extended by the glyphs it does not carry.

`designs/111/palm-*.svg` embed a subset of Noto Sans JP named Palm that carries
only the characters those mock-ups already use (348 of them). Any new wording
lands as tofu. This builds one tiny @font-face per missing character, cut from
the same typeface's variable woff2, so the design files keep their type and a
new word still renders — including on a machine with no Japanese font at all.
"""
import base64
import io
import json
import re
import sys
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.subset import Subsetter, Options

REF = Path('/tmp/atomaton-workspace/design/ref')
SRC = Path('/tmp/atomaton-workspace/design/fonts')  # copied into the workspace: /tmp elsewhere is wiped between runs
OUT = Path('/tmp/atomaton-workspace/design/font-extra.json')


def palm_chars():
    s = (REF / 'palm-seat.svg').read_text()
    b64 = re.search(r'url\(data:font/woff2;base64,([^)]+)\)', s).group(1)
    font = TTFont(io.BytesIO(base64.b64decode(b64)))
    cps = set()
    for table in font['cmap'].tables:
        cps |= set(table.cmap)
    return cps


def source_faces():
    css = (SRC / 'wght.css').read_text()
    faces = []
    for block in re.findall(r'@font-face \{(.*?)\}', css, re.S):
        path = re.search(r'url\(\./files/([^)]+)\)', block).group(1)
        rng = re.search(r'unicode-range: ([^;]+);', block).group(1)
        faces.append((path, rng))
    return faces


def covers(ranges, cp):
    for part in ranges.split(','):
        part = part.strip().replace('U+', '')
        if '-' in part:
            low, high = part.split('-')
            if int(low, 16) <= cp <= int(high, 16):
                return True
        elif int(part, 16) == cp:
            return True
    return False


def subset_char(path, cp):
    font = TTFont(SRC / 'files' / path)
    options = Options()
    options.flavor = 'woff2'
    options.desubroutinize = False
    options.layout_features = ['*']
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 16, 17]
    options.notdef_outline = True
    subsetter = Subsetter(options=options)
    subsetter.populate(unicodes=[cp])
    subsetter.subset(font)
    buf = io.BytesIO()
    font.flavor = 'woff2'
    font.save(buf)
    return base64.b64encode(buf.getvalue()).decode()


def main(text):
    have = palm_chars()
    faces = source_faces()
    out = {}
    for ch in sorted(set(text)):
        cp = ord(ch)
        if cp in have:
            continue
        path = next((p for p, r in faces if covers(r, cp)), None)
        if path is None:
            raise SystemExit(f'no source subset for {ch!r} (U+{cp:04X})')
        out[ch] = {'cp': cp, 'woff2': subset_char(path, cp)}
        print(f'{ch} U+{cp:04X} from {path} {len(out[ch]["woff2"])} b64 chars', file=sys.stderr)
    OUT.write_text(json.dumps(out, ensure_ascii=False))
    print(f'{len(out)} extra faces -> {OUT}', file=sys.stderr)


if __name__ == '__main__':
    main(sys.argv[1])
