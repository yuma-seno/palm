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
import sys
from pathlib import Path

sys.path.insert(0, '/tmp/atomaton-workspace/design')
from gen_font_extra import palm_chars  # noqa: E402

EXTRA = {ord(k) for k in json.loads(
    Path('/tmp/atomaton-workspace/design/font-extra.json').read_text())}

have = palm_chars() | EXTRA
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
