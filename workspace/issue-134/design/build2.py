#!/usr/bin/env python3
"""v2 of the 席を移動 design: the away button, the seat chip, the ring colours.

Built from the shipped design files (designs/111): the table screen comes from
palm-table.svg, its peeked state from palm-table-peek.svg, the ring from
palm-seat.svg. They carry an embedded subset of Noto Sans JP named Palm; the
glyphs it lacks are added per character from `font-extra.json`, so every word
below renders without a Japanese font installed.

Design px, 390 x 844. The numbers are the app's own (src/ui/design.ts).
"""
import json
from pathlib import Path

REF = Path('/tmp/atomaton-workspace/design/ref')
OUT = Path('/tmp/atomaton-workspace/design/out2')
OUT.mkdir(parents=True, exist_ok=True)

INK = '#070708'
FACE = '#121214'
FACE2 = '#1C1C1F'
FACE3 = '#2A2A2E'      # 面 3 — a seat with somebody in it (new value, see the board)
PLATE = '#0D0D10'
PAPER = '#F6F4EE'
PAPER64 = '#9A999E'
PAPER50 = '#7A7A80'
ACC = '#EE5A3C'
INK_ON_PAPER = '#161618'

FONT = "Palm, PalmExtra, 'Noto Sans JP', sans-serif"


def palm_extra():
    extra = json.loads(Path('/tmp/atomaton-workspace/design/font-extra.json').read_text())
    return ''.join(
        '@font-face{font-family:PalmExtra;src:url(data:font/woff2;base64,'
        f"{face['woff2']}) format(\"woff2-variations\");font-weight:100 900;"
        f"unicode-range:U+{face['cp']:04X};}}"
        for face in extra.values()
    )


def load(name):
    raw = (REF / f'palm-{name}.svg').read_text()
    head = raw[:raw.index('</style>')] + palm_extra() + '</style>'
    body = raw[raw.index('</style>') + len('</style>'):raw.rindex('</svg>')]
    return head, body.replace("Palm, 'Noto Sans JP', sans-serif", FONT)


HEAD, TABLE = load('table')
_, PEEK = load('table-peek')
_, SEAT_SCREEN = load('seat')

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

SEAT_NUMBER = (f'<text x="366" y="48" font-family="{FONT}" '
               'font-size="14" font-weight="500" fill="#7A7A80" text-anchor="end">3番</text>')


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


def width(s, size):
    """Enough of a measurement to lay a chip out; the phone does the real one."""
    return sum(0.56 * size if ord(ch) < 0x2000 else size for ch in s)


# ---------------------------------------------------------------- seat marks

def seat_disc(cx, cy, n, state, r=22):
    """Four marks that never rely on colour alone: outline, disc, paper, ring."""
    if state == 'taken':
        # 面 3 rather than 面 2: a seat with somebody in it is a disc you can see,
        # and its number is paper, not a 50% grey.
        return (f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{FACE3}"/>'
                + text(cx, round(cy + 3.96, 2), 11, 600, PAPER, n, 'middle'))
    if state == 'free':
        return (f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{PAPER}" stroke-opacity="0.22"/>'
                + text(cx, round(cy + 3.96, 2), 11, 500, PAPER64, n, 'middle'))
    if state == 'mine':
        # 紙 — your seat is the paper the numbers are written on, and the ink
        # number is the one figure on the screen that is not the table's.
        return (f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="{PAPER}"/>'
                + text(cx, round(cy + 4.4, 2), 13, 700, INK_ON_PAPER, n, 'middle'))
    # 朱 for the seat you are taking next — a ring, never a disc, so it cannot be
    # mistaken for the one you already hold.
    return (
        f'<circle cx="{cx}" cy="{cy}" r="{r + 8}" fill="none" stroke="{ACC}" stroke-opacity="0.28"/>'
        f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{ACC}" stroke-width="2"/>'
        + text(cx, round(cy + 4.4, 2), 13, 700, ACC, n, 'middle')
    )


# ------------------------------------------------------------------- controls

def chevron(x, cy):
    return (f'<path d="M{x} {cy - 2.5} L{x + 3} {cy + 2.5} L{x + 6} {cy - 2.5}" fill="none" '
            f'stroke="{PAPER50}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>')


def arrow(x, cy, length=12):
    return (f'<path d="M{x} {cy} H{x + length} M{x + length - 4} {cy - 3.5} L{x + length} {cy} '
            f'L{x + length - 4} {cy + 3.5}" fill="none" stroke="{PAPER50}" stroke-width="1.5" '
            f'stroke-linecap="round" stroke-linejoin="round"/>')


def seat_chip(seat, target=None, right=366, cy=48):
    """The number you hold, made pressable: 〔3番 ⌄〕, or 〔3番 → 7番〕 while a move waits."""
    height, pad = 30, 12
    items = []
    cursor = right - pad - 6
    items.append(chevron(cursor, cy))
    cursor -= 6
    if target is None:
        label = f'{seat}番'
        items.append(text(cursor, cy + 4.6, 13, 500, PAPER, label, 'end'))
        left = cursor - width(label, 13) - pad
    else:
        # 3番 → 7番: the arrow is drawn, not typed, so the glyph never depends on
        # whatever font the phone has.
        a, b = f'{seat}番', f'{target}番'
        items.append(text(cursor, cy + 4.6, 13, 500, PAPER, b, 'end'))
        cursor -= width(b, 13) + 5
        items.append(arrow(cursor - 12, cy))
        cursor -= 12 + 5
        items.append(text(cursor, cy + 4.6, 13, 500, PAPER, a, 'end'))
        left = cursor - width(a, 13) - pad
    box = (f'<rect x="{left:.1f}" y="{cy - height / 2}" width="{right - left:.1f}" height="{height}" '
           f'rx="{height / 2}" fill="{FACE}" stroke="{PAPER}" stroke-opacity="0.18"/>')
    return box + ''.join(reversed(items))


def away_button(state, right=366, top=540, height=44, size=13, pad=36):
    """離席 / 復席, made of the action row's own material."""
    label = '復席' if state == 'away' else '離席'
    w = width(label, size) + pad
    if state == 'hidden':
        return (f'<rect x="{right - w:.1f}" y="{top}" width="{w:.1f}" height="{height}" '
                f'rx="{height / 2}" fill="none" stroke="{PAPER}" stroke-opacity="0.12" '
                f'stroke-dasharray="4 4"/>')
    opacity = 1.0 if state in ('idle', 'away') else 0.4
    stroke = 0.45 if state == 'away' else 0.18
    return (
        f'<g opacity="{opacity}">'
        f'<rect x="{right - w:.1f}" y="{top}" width="{w:.1f}" height="{height}" rx="{height / 2}" '
        f'fill="{FACE}" stroke="{PAPER}" stroke-opacity="{stroke}"/>'
        + text(right - w / 2, top + height / 2 + 4.6, size, 600 if state == 'away' else 500,
               PAPER64 if state == 'disabled' else PAPER, label, 'middle', '0.04em')
        + '</g>'
    )


# -------------------------------------------------------------------- screens

def with_turn_word(body, word, lit=False):
    old = f'<text x="195" y="100" font-family="{FONT}" font-size="20" font-weight="600"'
    assert old + ' fill="#EE5A3C"' in body
    body = body.replace(old + ' fill="#EE5A3C"', old + f' fill="{ACC if lit else PAPER64}"')
    body = body.replace('letter-spacing="0.14em">あなたの番</text>',
                        f'letter-spacing="-0.01em">{word}</text>')
    return body


def table_screen(*, turn, lit, chip, away, row_dim=1.0, hand='cards', hand_dim=1.0,
                 slot='corner'):
    """A table screen. `hand='folded'` is what src/table/Hand.tsx draws once you
    have folded: the cards go and one word stands where they were."""
    assert SEAT_NUMBER in TABLE
    body = with_turn_word(TABLE, turn, lit).replace(SEAT_NUMBER, chip)
    row = body.index('<rect x="24" y="470"')
    hand_at = body.rindex('<g', 0, body.index('<rect x="173" y="600"'))
    if hand == 'folded':
        tail = text(195, 706.6, 13, 500, PAPER50, 'フォールド', 'middle', '0.18em')
    else:
        tail = f'<g opacity="{hand_dim}">{body[hand_at:]}</g>'
    body = (body[:row]
            + f'<g opacity="{row_dim}">{body[row:hand_at]}</g>'
            + tail)
    return body + away_control(away, slot)


def away_control(state, slot):
    """Where 離席 sits. 'corner' is the one chosen: the right end of the badge row,
    under the seat button. None means the screen does not carry the control at all
    (the move sheet, where it would be a modal's stray button)."""
    if slot is None:
        return ''
    # The two rejected candidates are kept so designs/134/palm-away-above and
    # -toprow can still be regenerated.
    if slot == 'above':
        return away_button(state, right=366, top=404, height=40, size=13, pad=34)
    if slot == 'toprow':
        return away_button(state, right=300, top=33, height=30, size=12, pad=18)
    return away_button(state, right=366, top=74, height=36, size=13, pad=32)


def peek_screen():
    # The shipped peek file, untouched: its turn word is not drawn and its top band
    # sits under the 55% layer, so the only change is the seat number becoming the
    # chip. Nothing of the away button appears — that is the point.
    assert SEAT_NUMBER in PEEK
    return PEEK.replace(SEAT_NUMBER, seat_chip(3))


def sheet_screen():
    assert SEAT_NUMBER in TABLE
    body = with_turn_word(TABLE, '8番の番', lit=False).replace(SEAT_NUMBER, seat_chip(3))
    body = body.replace('stop-color="#EE5A3C" stop-opacity="1"',
                        'stop-color="#EE5A3C" stop-opacity="0.35"')
    body = body.replace('<rect x="0" y="3" width="390" height="46" fill="url(#edgeglow)" />', '')
    out = [body,
           f'<path d="M0 150 Q0 126 24 126 H366 Q390 126 390 150 V844 H0 Z" fill="{INK}"/>',
           f'<rect x="0" y="126" width="390" height="1" fill="#F2F0EA" fill-opacity="0.08"/>',
           text(195, 182, 20, 600, PAPER64, '席を移動', 'middle', '0.14em'),
           f'<rect x="67" y="334" width="256" height="156" rx="78" fill="{PLATE}" stroke="{PAPER}" stroke-opacity="0.12"/>',
           f'<rect x="75" y="342" width="240" height="140" rx="70" fill="none" stroke="{PAPER}" stroke-opacity="0.06"/>']
    taken = {6, 8, 1}
    for n, (cx, cy) in SEATS.items():
        state = 'mine' if n == 3 else 'target' if n == 7 else 'taken' if n in taken else 'free'
        out.append(seat_disc(cx, cy, n, state))
    out += [text(195, 620, 13, 500, PAPER64, '次のハンドから', 'middle'),
            f'<rect x="24" y="660" width="342" height="62" rx="31" fill="{PAPER}"/>',
            text(195, 697.48, 18, 600, INK_ON_PAPER, '7番へ移動', 'middle'),
            text(195, 774, 14, 500, PAPER50, '閉じる', 'middle')]
    return ''.join(out)


# ---------------------------------------------------------------- states board

def panel(y0, y1, title, note=None):
    out = [f'<rect x="40" y="{y0}" width="700" height="{y1 - y0}" rx="12" fill="{PLATE}" '
           f'stroke="{PAPER}" stroke-opacity="0.08"/>',
           text(64, y0 + 38, 13, 600, PAPER50, title, spacing='0.12em')]
    if note:
        out.append(text(64, y1 - 26, 13, 500, PAPER50, note))
    return out


def states_board():
    W, H = 780, 1440
    cols = [148.5, 317.5, 486.5, 655.5]
    out = [f'<rect x="0" y="0" width="{W}" height="{H}" fill="{INK}"/>',
           text(40, 66, 13, 600, PAPER50, 'PALM POKER / SEATS', spacing='0.16em'),
           text(40, 132, 44, 500, PAPER, '席と離席'),
           text(40, 176, 16, 500, PAPER64, '席番号はハンドの境目でだけ変わる。離席も復席も、同じ境目で扱う。')]

    # 1. the seat chip, which is the way into the move sheet
    out += panel(210, 452, '席のボタン',
                 '押すとシートが開く。移動待ちの間は行き先を矢印で出し、席番号そのものは動かさない。')
    out.append(seat_chip(3, right=270, cy=310))
    out.append(text(242, 350, 13, 500, PAPER64, 'ふだん', 'middle'))
    out.append(seat_chip(3, 7, right=610, cy=310))
    out.append(text(561, 350, 13, 500, PAPER64, '移動待ち', 'middle'))

    # 2. the away button, four states at 1:1
    out += panel(480, 740, '離席ボタン',
                 '押せるものだけが紙で光る。ハンドを持っていない間だけ押せる。')
    for cx, state, cap in zip(cols,
                              ['idle', 'disabled', 'away', 'hidden'],
                              ['ハンドの外', 'ハンド中', '復席', '覗いている間']):
        w = width('離席', 13) + 36
        out.append(away_button(state, right=cx + w / 2, top=556, height=44))
        out.append(text(cx, 636, 13, 500, PAPER64 if state != 'hidden' else PAPER50, cap, 'middle'))

    # 3. the four seat marks
    out += panel(770, 1040, '席の印',
                 '色だけに頼らない。空席は輪、人がいる席は面、今いる席は紙、移る先は朱の輪。')
    for cx, state, cap in zip(cols, ['free', 'taken', 'mine', 'target'],
                              ['空席', '人がいる', '今いる', '移る先']):
        out.append(seat_disc(cx, 882, 5, state))
        out.append(text(cx, 960, 13, 500, PAPER64, cap, 'middle'))

    # 4. the four things the turn word can say
    out += panel(1070, 1340, '手番の語',
                 '復席したら、BBが回るまで配られない。待っている間は「BB待ち」と言う。')
    for cx, word, cap, lit in zip(cols,
                                  ['あなたの番', '8番の番', '離席中', 'BB待ち'],
                                  ['自分の番', 'ほかの席', '席を外した', '復席した'],
                                  [True, False, False, False]):
        out.append(text(cx, 1170, 21, 600, ACC if lit else PAPER64, word, 'middle', '-0.01em'))
        out.append(text(cx, 1220, 13, 500, PAPER64, cap, 'middle'))

    out += [text(40, 1382, 13, 500, PAPER50, '① 離席できるのはハンドを持っていないときだけ。フォールド済みか、オールインで判断が残っていない人。'),
            text(40, 1412, 13, 500, PAPER50, '② 席を移るのはハンドの境目。③ 押せないものは40%に落とす。')]
    return ''.join(out)


def doc(body, w=390, h=844):
    return HEAD.replace('viewBox="0 0 390 844"', f'viewBox="0 0 {w} {h}"') + body + '</svg>\n'


(OUT / 'palm-table-move.svg').write_text(doc(table_screen(
    turn='あなたの番', lit=True, chip=seat_chip(3), away='disabled')))
(OUT / 'palm-table-move-pending.svg').write_text(doc(table_screen(
    turn='あなたの番', lit=True, chip=seat_chip(3, 7), away='disabled')))
(OUT / 'palm-table-folded.svg').write_text(doc(table_screen(
    turn='8番の番', lit=False, chip=seat_chip(3), away='idle', row_dim=0.4, hand='folded')))
(OUT / 'palm-table-away.svg').write_text(doc(table_screen(
    turn='離席中', lit=False, chip=seat_chip(3), away='away', row_dim=0.4, hand_dim=0.45)))
(OUT / 'palm-table-peek.svg').write_text(doc(peek_screen()))
(OUT / 'palm-seat-move.svg').write_text(doc(sheet_screen()))
(OUT / 'palm-away-states.svg').write_text(doc(states_board(), 780, 1440))
for p in sorted(OUT.glob('*.svg')):
    print(p.name, p.stat().st_size)


for name, slot in (('above', 'above'), ('toprow', 'toprow'), ('corner', 'badgerow')):
    (OUT / f'palm-away-{name}.svg').write_text(doc(table_screen(
        turn='あなたの番', lit=True, chip=seat_chip(3), away='disabled', slot=slot)))
(OUT / 'palm-away-corner-away.svg').write_text(doc(table_screen(
    turn='離席中', lit=False, chip=seat_chip(3), away='away', row_dim=0.4,
    hand_dim=0.45, slot='badgerow')))
