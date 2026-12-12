#!/usr/bin/env python3
"""Builds the 席を移動 design screens from the shipped design files.

The three pictures are edits of the design's own mock-ups (designs/111):
palm-table.svg for the table screen, palm-seat.svg for the seat ring. The
font (Palm, embedded as base64 in a <style> block) is carried over verbatim so
each file renders its Japanese without a font installed.
"""
import json
import re
from pathlib import Path

REF = Path('/tmp/atomaton-workspace/design/ref')
OUT = Path('/tmp/atomaton-workspace/design/out')
OUT.mkdir(parents=True, exist_ok=True)

INK = '#070708'      # 墨
FACE = '#121214'     # 面
FACE2 = '#1C1C1F'    # 面 2
PAPER = '#F6F4EE'    # 紙
PAPER64 = '#9A999E'
PAPER50 = '#7A7A80'
ACC = '#EE5A3C'      # 朱
INK_ON_PAPER = '#161618'

FONT = "Palm, PalmExtra, 'Noto Sans JP', sans-serif"


def palm_extra():
    """The glyphs the design's own Palm subset lacks, one @font-face each."""
    extra = json.loads((Path('/tmp/atomaton-workspace/design/font-extra.json')).read_text())
    return ''.join(
        "@font-face{font-family:PalmExtra;src:url(data:font/woff2;base64,"
        f"{face['woff2']}) format(\"woff2-variations\");font-weight:100 900;"
        f"unicode-range:U+{face['cp']:04X};}}"
        for face in extra.values()
    )


def split(name):
    s = (REF / f'palm-{name}.svg').read_text()
    head = s[:s.index('</style>')] + palm_extra() + '</style>'
    return head, s[s.index('</style>') + len('</style>'):s.rindex('</svg>')]


HEAD, TABLE_BODY = split('table')
_, SEAT_BODY = split('seat')

# The ten seats of the design's ring, as the design file places them.
SEATS = {
    1: (340.36758074399006, 453.4852328309549),
    2: (279.66863582142486, 510.05144410094846),
    3: (195.0, 516.0),
    4: (110.33136417857526, 510.0514441009485),
    5: (49.63241925600995, 453.4852328309549),
    6: (49.63241925600994, 370.5147671690451),
    7: (110.33136417857541, 313.9485558990515),
    8: (195.0, 308.0),
    9: (279.6686358214247, 313.9485558990515),
    10: (340.36758074399006, 370.5147671690451),
}


def text(x, y, size, weight, fill, content, anchor='start', spacing=None, opacity=None):
    bits = [f'x="{x}"', f'y="{y}"', f'font-family="{FONT}"', f'font-size="{size}"',
            f'font-weight="{weight}"', f'fill="{fill}"']
    if anchor != 'start':
        bits.append(f'text-anchor="{anchor}"')
    if spacing is not None:
        bits.append(f'letter-spacing="{spacing}"')
    if opacity is not None:
        bits.append(f'fill-opacity="{opacity}"')
    return f'<text {" ".join(bits)}>{content}</text>'


def seat(n, state):
    cx, cy = SEATS[n]
    if state == 'taken':
        return (f'<circle cx="{cx}" cy="{cy}" r="22" fill="{FACE2}"/>'
                + text(cx, round(cy + 3.96, 2), 11, 600, PAPER50, n, 'middle'))
    if state == 'free':
        return (f'<circle cx="{cx}" cy="{cy}" r="22" fill="none" stroke="#F2F0EA" stroke-opacity="0.20"/>'
                + text(cx, round(cy + 3.96, 2), 11, 500, PAPER64, n, 'middle'))
    # 朱 for the seat that is yours now (filled) and the seat you take next (outline).
    fill = f'{ACC}" fill-opacity="0.14' if state == 'mine' else 'none'
    return (
        f'<circle cx="{cx}" cy="{cy}" r="30" fill="none" stroke="{ACC}" stroke-opacity="0.28"/>'
        f'<circle cx="{cx}" cy="{cy}" r="22" fill="{fill}" stroke="{ACC}" stroke-width="2"/>'
        + text(cx, round(cy + 4.4, 2), 13, 700, ACC, n, 'middle')
    )


def doc(body):
    return HEAD + body + '</svg>\n'


def table_move(pending: bool):
    """05 — the table screen with the two quiet words under the seat's number."""
    extra = text(366, 339, 11, 500, PAPER50, '離席', 'end', '0.08em')
    if pending:
        extra += text(366, 381, 12, 500, PAPER, '7番へ移動・次のハンド', 'end', '0.08em')
    else:
        extra += text(366, 381, 11, 500, PAPER64, '席を移動', 'end', '0.08em')
    return doc(TABLE_BODY + extra)


def seat_move():
    """The move sheet: the chooser's ring, over the hand it is choosing for.

    The strip at the top is the table's own — the room, the badge this seat
    wears and whose turn it is — and it stays readable, because the one thing a
    player must not lose while choosing a seat is the word that says they are
    needed. Everything below it is the chooser, unchanged.
    """
    body = TABLE_BODY.replace("Palm, 'Noto Sans JP', sans-serif", FONT)
    # Nobody is waiting on this seat in the picture below, so the live edge is
    # the quiet one the chooser wears.
    body = body.replace('stop-color="#EE5A3C" stop-opacity="1"',
                        'stop-color="#EE5A3C" stop-opacity="0.35"')
    body = body.replace('<rect x="0" y="3" width="390" height="46" fill="url(#edgeglow)" />', '')
    # Whose turn it is, read from across the felt and not this seat's.
    turn = f'<text x="195" y="100" font-family="{FONT}" font-size="20" font-weight="600"'
    assert turn + ' fill="#EE5A3C"' in body, 'turns word not found'
    body = body.replace(turn + ' fill="#EE5A3C"', turn + f' fill="{PAPER64}"')
    # A seat that is to act is a seat somebody is in: 8番 is one of the taken ones.
    body = body.replace('letter-spacing="0.14em">あなたの番</text>',
                        'letter-spacing="-0.01em">8番の番</text>')

    out = [body]
    # The sheet takes the whole felt: the table keeps its top line, the badge and
    # the turn word, and nothing else. A sheet, not a dim — a dimmed hand behind a
    # chooser reads as a paused table, and nothing here is paused.
    out.append(f'<path d="M0 150 Q0 126 24 126 H366 Q390 126 390 150 V844 H0 Z" fill="{INK}"/>')
    out.append('<rect x="0" y="126" width="390" height="1" fill="#F2F0EA" fill-opacity="0.08"/>')

    out.append(text(195, 182, 20, 600, PAPER64, '席を移動', 'middle', '0.14em'))
    out.append(f'<rect x="67" y="334" width="256" height="156" rx="78" fill="#0D0D10" stroke="#F2F0EA" stroke-opacity="0.12"/>')
    out.append(f'<rect x="75" y="342" width="240" height="140" rx="70" fill="none" stroke="#F2F0EA" stroke-opacity="0.06"/>')
    taken = {6, 8, 1}
    for n in SEATS:
        state = 'mine' if n == 3 else 'target' if n == 7 else 'taken' if n in taken else 'free'
        out.append(seat(n, state))
    # What the press will make true, and when: the boundary the move waits for.
    out.append(text(195, 636, 13, 500, PAPER64, '次のハンドから', 'middle'))
    out.append(f'<rect x="24" y="672" width="342" height="62" rx="31" fill="{PAPER}"/>')
    out.append(text(195, 709.48, 18, 600, INK_ON_PAPER, '7番へ移動', 'middle'))
    out.append(text(195, 786, 14, 500, PAPER50, '閉じる', 'middle'))
    return doc(''.join(out))


(OUT / 'palm-table-move.svg').write_text(table_move(pending=False))
(OUT / 'palm-table-move-pending.svg').write_text(table_move(pending=True))
(OUT / 'palm-seat-move.svg').write_text(seat_move())
for p in sorted(OUT.glob('*.svg')):
    print(p.name, p.stat().st_size)
