#!/usr/bin/env python3
"""Report any character in the mock-ups that no embedded font carries.

The design files embed Palm, a 348-glyph subset of Noto Sans JP, and
`font-extra.json` adds one face per glyph it lacks. A word using anything else
renders as tofu — which is invisible in the SVG source and obvious only in a
render, so it is checked here instead of by eye.
"""
import glob
import json
import re
from pathlib import Path

HERE = Path('/tmp/atomaton-workspace/design')
EXTRA = {ord(k) for k in json.loads((HERE / 'font-extra.json').read_text())}
# Palm's own coverage, recorded once, so this check needs no font toolchain.
PALM = set(json.loads((HERE / 'palm-cmap.json').read_text()))

have = PALM | EXTRA
bad = {}
for path in sorted(glob.glob('/tmp/atomaton-workspace/design/out2/*.svg')):
    for body in re.findall(r'<text[^>]*>(.*?)</text>', Path(path).read_text(), re.S):
        for ch in body:
            if ord(ch) not in have:
                bad.setdefault(ch, set()).add(Path(path).name)

if bad:
    for ch, files in bad.items():
        print(f'U+{ord(ch):04X} {ch!r} in {", ".join(sorted(files))}')
    raise SystemExit(f'{len(bad)} character(s) would render as tofu')
print(f'all {len(have)} glyphs covered')
