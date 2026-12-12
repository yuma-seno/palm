#!/usr/bin/env python3
"""Fetch whichever @fontsource Japanese subsets cover the text we need.

`gen_font_extra.py` cuts one glyph per character out of Noto Sans JP, and looks
the glyph up in the @fontsource variable package's per-range files. This pulls
only the ranges the corpus actually falls in, into `fonts/` — inside the
workspace, because /tmp outside it is wiped between runs.
"""
import pathlib
import re
import sys
import urllib.request

SRC = pathlib.Path('/tmp/atomaton-workspace/design/fonts')
BASE = 'https://cdn.jsdelivr.net/npm/@fontsource-variable/noto-sans-jp@5.2.5/files/'


def covers(ranges, cp):
    for part in ranges.split(','):
        part = part.strip().replace('U+', '')
        if '-' in part:
            lo, hi = part.split('-')
            if int(lo, 16) <= cp <= int(hi, 16):
                return True
        elif int(part, 16) == cp:
            return True
    return False


def main(text):
    css = (SRC / 'wght.css').read_text()
    (SRC / 'files').mkdir(exist_ok=True)
    need = {ord(c) for c in text}
    fetched = []
    for block in re.findall(r'@font-face \{(.*?)\}', css, re.S):
        path = re.search(r'url\(\./files/([^)]+)\)', block).group(1)
        rng = re.search(r'unicode-range: ([^;]+);', block).group(1)
        if not any(covers(rng, cp) for cp in need):
            continue
        dest = SRC / 'files' / path
        if dest.exists():
            continue
        dest.write_bytes(urllib.request.urlopen(BASE + path, timeout=60).read())
        fetched.append(path)
    print(f'{len(fetched)} files fetched', file=sys.stderr)


if __name__ == '__main__':
    main(sys.argv[1])
