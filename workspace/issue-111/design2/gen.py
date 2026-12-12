import re, math, pathlib

D = pathlib.Path('/tmp/atomaton-workspace/design2')
FAM = "Palm, 'Noto Sans JP', sans-serif"
PAPER = '#F2F0EA'; INK = '#161618'; BG = '#070708'; SURF = '#121214'; SURF2 = '#1C1C1F'
ACC = '#EE5A3C'; MUTED = '#9A999E'; DIM = '#7A7A80'; CARDINK = '#55545A'

SUIT = {
 's': 'M50 8 C46 34 17 47 17 64 c0 11 8 19 18 19 3 0 6-1 8-3 l-5 16 h24 l-5-16 c2 2 5 3 8 3 10 0 18-8 18-19 0-17-29-30-33-56Z',
 'h': 'M50 92 C20 69 8 53 8 35 8 20 19 9 32 9 c9 0 15 4 18 11 3-7 9-11 18-11 13 0 24 11 24 26 0 18-12 34-42 57Z',
}
MARK = ('<path d="M12 22 a12 12 0 0 1 12 -12 h32 l24 24 v54 a12 12 0 0 1 -12 12 h-44 a12 12 0 0 1 -12 -12 Z" fill="#F6F4EE"/>'
        '<path d="M56 10 l24 24 h-14 a10 10 0 0 1 -10 -10 Z" fill="#EE5A3C"/>'
        f'<g transform="translate(31 46) scale(0.34)"><path d="{SUIT["s"]}" fill="#161618"/></g>')

W15 = {'VPIP': 39.8, 'PFR': 35.6, '勝率': 40.0, 'ATS': 35.7, '3-BET': 49.2,
       'WTSD': 49.7, 'WSD': 41.1, 'WWSF': 51.6, 'アグレッション': 115.0}


def nameW(name, size):
    if name in W15:
        return W15[name] * size / 15
    return len(name) * size


def T(x, y, s, size=13, w=400, fill=PAPER, anchor=None, ls=None, op=None):
    a = f' text-anchor="{anchor}"' if anchor else ''
    l = f' letter-spacing="{ls}"' if ls is not None else ''
    o = f' fill-opacity="{op}"' if op is not None else ''
    return (f'<text x="{r2(x)}" y="{r2(y)}" font-family="{FAM}" font-size="{r2(size)}" '
            f'font-weight="{w}" fill="{fill}"{a}{l}{o}>{s}</text>')


def r2(v):
    v = round(v, 3)
    return int(v) if v == int(v) else v


def R(x, y, w, h, rx, fill, stroke=None, sop=None, sw=None, extra=''):
    s = f' stroke="{stroke}" stroke-opacity="{sop}" stroke-width="{sw}"' if stroke else ''
    return (f'<rect x="{r2(x)}" y="{r2(y)}" width="{r2(w)}" height="{r2(h)}" rx="{r2(rx)}" '
            f'fill="{fill}"{s}{extra}/>')


def CI(cx, cy, r, stroke=PAPER, sop=0.34, sw=1):
    return f'<circle cx="{r2(cx)}" cy="{r2(cy)}" r="{r2(r)}" fill="none" stroke="{stroke}" stroke-opacity="{sop}" stroke-width="{sw}"/>'


def ARC(cx, cy, r, f, stroke=PAPER, sop=0.75, sw=6):
    if f <= 0.0005:
        return ''
    th = math.radians(-90 + f * 360)
    x2, y2 = cx + r * math.cos(th), cy + r * math.sin(th)
    if f >= 0.9995:
        return (f'<circle cx="{r2(cx)}" cy="{r2(cy)}" r="{r2(r)}" fill="none" stroke="{stroke}" '
                f'stroke-opacity="{sop}" stroke-width="{r2(sw)}"/>')
    large = 1 if f > 0.5 else 0
    return (f'<path d="M{r2(cx)} {r2(cy - r)} A{r2(r)} {r2(r)} 0 {large} 1 {r2(x2)} {r2(y2)}" '
            f'fill="none" stroke="{stroke}" stroke-opacity="{sop}" stroke-width="{r2(sw)}" stroke-linecap="butt"/>')


def IB(x, y, size=13, r=6.5):
    """The i that opens a definition, just right of a name of the given size."""
    cx = x + r
    return CI(cx, y - 4.2, r) + T(cx, y - 0.7, 'i', 9.5, 600, MUTED, 'middle')


def ibAfter(name, x, baseline, size):
    """i badge placed after the name: returns (markup, width consumed)."""
    w = nameW(name, size)
    return IB(x + w + 11, baseline), w + 22


def ring(cx, cy, r, value, band=None, sw=6):
    out = CI(cx, cy, r, PAPER, 0.07, sw)
    out += ARC(cx, cy, r, value, PAPER, 0.72, sw)
    # No band on the rings: at 30px across, a second arc through the value is
    # one more thing to read, and the number is the point. The band lives on the
    # rows, where it is compared against a bar, and in the definition sheet.
    return out


def bar(x, y, w, value, band=None, h=4, bg=SURF):
    """A rate: track, value, and the band a good one sits in as two ticks that
    are cut where they cross the value.

    The ticks are paper at 85% rather than at full strength: white read as
    another value on the card, too loud for a reference the bar is compared
    against. 85% sits one step above the value's own 72%, so the tick is still
    the brighter of the two without competing with the number beside it."""
    out = R(x, y, w, h, h / 2, PAPER, extra=' fill-opacity="0.06"')
    ve = x + w * value
    out += R(x, y, max(w * value, 0.5), h, h / 2, PAPER, extra=' fill-opacity="0.72"')
    if band:
        for b in band:
            bx = x + w * b
            out += (f'<line x1="{r2(bx)}" y1="{r2(y - 6)}" x2="{r2(bx)}" y2="{r2(y + h + 6)}" '
                    f'stroke="{PAPER}" stroke-width="2" stroke-opacity="0.85"/>')
            if bx <= ve:
                out += (f'<line x1="{r2(bx)}" y1="{r2(y)}" x2="{r2(bx)}" y2="{r2(y + h)}" '
                        f'stroke="{bg}" stroke-width="2"/>')
    return out


def face_card(x, y, w, rank, suit):
    h = w * 1.44
    r = w * 0.115
    out = R(x, y, w, h, r, PAPER, extra=' filter="url(#cardshadow)"')
    out += T(x + w * 0.85, y + h * 0.653, rank, w * 0.30, 700, ACC, 'end', '-0.03em')
    out += (f'<path d="{SUIT[suit]}" transform="translate({r2(x + w * 0.65)} {r2(y + h * 0.70)}) '
            f'scale({r2(w * 0.0022)})" fill="{ACC}"/>')
    return out


def card_back(x, y, w):
    h = w * 1.44
    r = w * 0.115
    i = w * 0.075
    out = R(x, y, w, h, r, PAPER, extra=' filter="url(#cardshadow)"')
    out += R(x + i, y + i, w - 2 * i, h - 2 * i, r * 0.48, 'none', INK, 0.20, 1.2)
    out += (f'<g transform="translate({r2(x + w / 2)} {r2(y + h / 2)}) scale({r2(w * 0.003)})">'
            f'<path d="{SUIT["s"]}" fill="#070708" fill-opacity="0.20"/></g>')
    return out


def prefix_of(name):
    s = (D / name).read_text()
    return s[:s.index('</style>') + 8]


def write(name, body, prefix):
    (D / name).write_text(prefix + body + '</svg>\n')
    print('wrote', name, len(body))


DEFS = ('<defs><filter id="cardshadow" x="-20%" y="-20%" width="140%" height="140%">'
        '<feDropShadow dx="0" dy="2" stdDeviation="5" flood-color="#000000" flood-opacity="0.55"/>'
        '</filter></defs>')


def edge_grad(op):
    return ('<defs><linearGradient id="edge" x1="0" y1="0" x2="1" y2="0">'
            f'<stop offset="0" stop-color="#EE5A3C" stop-opacity="0"/>'
            f'<stop offset="0.16" stop-color="#EE5A3C" stop-opacity="{op}"/>'
            f'<stop offset="0.84" stop-color="#EE5A3C" stop-opacity="{op}"/>'
            f'<stop offset="1" stop-color="#EE5A3C" stop-opacity="0"/></linearGradient>'
            '<linearGradient id="edgeglow" x1="0" y1="0" x2="0" y2="1">'
            '<stop offset="0" stop-color="#F2F0EA" stop-opacity="0.10"/>'
            '<stop offset="1" stop-color="#F2F0EA" stop-opacity="0"/></linearGradient></defs>')


# ---------------------------------------------------------------- 12 成績
def stats():
    b = DEFS + R(0, 0, 390, 844, 0, BG) + edge_grad(0.35) + R(0, 0, 390, 3, 0, 'url(#edge)')
    b += T(24, 74, '成績', 30, 500, PAPER, ls='-0.01em')
    b += T(366, 72, '1,284 ハンド', 13, 500, DIM, 'end')

    rings = [('VPIP', '24%', 0.24, (0.20, 0.30), '31 / 128'),
             ('PFR', '20%', 0.20, (0.16, 0.24), '26 / 128'),
             ('勝率', '48%', 0.48, None, '614 勝')]
    for i, (name, val, frac, band, count) in enumerate(rings):
        x = 24 + i * 118
        b += R(x, 96, 106, 144, 22, SURF)
        b += ring(x + 53, 152, 30, frac, band, 5.5)
        b += T(x + 53, 158, val, 18, 600, PAPER, 'middle')
        b += T(x + 14, 206, name, 12, 500, PAPER)
        ib, _ = ibAfter(name, x + 14, 206, 12)
        b += ib
        b += T(x + 14, 226, count, 10, 400, DIM)

    b += R(24, 256, 342, 344, 24, SURF)
    rows = [('ATS', '42%', 0.42, (0.35, 0.50)),
            ('3-BET', '7%', 0.07, (0.05, 0.08)),
            ('WTSD', '27%', 0.27, (0.25, 0.30)),
            ('WSD', '54%', 0.54, (0.50, 0.60)),
            ('WWSF', '33%', 0.33, (0.30, 0.35)),
            ('アグレッション', '55%', 0.55, (0.50, 0.60))]
    for i, (name, val, frac, band) in enumerate(rows):
        top = 272 + i * 56
        b += T(44, top + 12, name, 13, 500, PAPER)
        b += ibAfter(name, 44, top + 12, 13)[0]
        b += T(346, top + 12, val, 15, 600, PAPER, 'end')
        b += bar(44, top + 24, 302, frac, band, 4, SURF)

    b += R(24, 616, 342, 156, 24, SURF)
    b += T(44, 648, 'ストリート別フォールド', 13, 500, MUTED)
    b += ibAfter('ストリート別フォールド', 44, 648, 13)[0]
    streets = [('フロップ', '14%', 14 / 14.0), ('ターン', '11%', 11 / 14.0), ('リバー', '7%', 7 / 14.0)]
    for i, (name, val, frac) in enumerate(streets):
        cx = 92 + i * 103
        h = 46 * frac
        b += R(cx - 32, 730 - h, 64, h, 4, PAPER, extra=' fill-opacity="0.72"')
        b += T(cx, 730 - h - 9, val, 12, 600, PAPER, 'middle')
        b += T(cx, 754, name, 11, 500, DIM, 'middle')
    return b


# ---------------------------------------------------- 13 成績の説明（シート）
def stats_info():
    body = stats()
    # the sheet: a 2-line definition and a 1-line band never reach the button,
    # because the button sits at the foot of the sheet and the text above it.
    sheet_top = 508
    b = body.replace(R(0, 0, 390, 844, 0, BG), R(0, 0, 390, 844, 0, BG) + R(0, 0, 390, 844, 0, '#070708', extra=' fill-opacity="0.62"'), 1)
    b += (f'<path d="M{0} {sheet_top + 28} A28 28 0 0 1 28 {sheet_top} H362 A28 28 0 0 1 390 {sheet_top + 28} V844 H0 Z" fill="{SURF}"/>')
    b += R(175, sheet_top + 16, 40, 4, 2, PAPER, extra=' fill-opacity="0.16"')
    b += T(24, sheet_top + 76, 'WTSD', 24, 600, PAPER)
    b += T(366, sheet_top + 76, '27%', 26, 300, PAPER, 'end')
    b += T(24, sheet_top + 122, 'フロップを見たハンドのうち', 15, 400, PAPER)
    b += T(24, sheet_top + 152, 'ショーダウンまで行った割合', 15, 400, PAPER)
    b += T(24, sheet_top + 196, '理想 25〜30%', 13, 400, MUTED)
    b += R(24, 740, 342, 56, 28, PAPER)
    b += T(195, 775, '閉じる', 17, 600, INK, 'middle')
    return b


# ------------------------------------------------------- 01 / 01m ホーム
def home_header():
    return (f'<g transform="translate(24 38) scale(0.28)">{MARK}</g>'
            + T(84, 58.2, 'PALM POKER', 13, 700, PAPER, ls='0.22em'))


def install_bar():
    return (R(24, 740, 342, 68, 22, SURF, PAPER, 0.10, 1)
            + f'<g transform="translate(38 760) scale(0.27)">{MARK}</g>'
            + T(78, 780, 'ホーム画面に追加', 14, 500, PAPER)
            + R(248, 755, 62, 38, 19, PAPER)
            + T(279, 779, '追加', 14, 600, INK, 'middle')
            + '<line x1="334" y1="769" x2="344" y2="779" stroke="#7A7A80" stroke-width="1.5"/>'
            + '<line x1="344" y1="769" x2="334" y2="779" stroke="#7A7A80" stroke-width="1.5"/>')


QR = None


QR_INNER = None


def qr_group(dy):
    return f'<g transform="translate(252 {288 + dy}) scale(1)">{QR_INNER}</g>'


def hero_card(y, title, sub):
    return (R(24, y, 342, 184, 30, '#F6F4EE')
            + T(48, y + 96, title, 38, 600, INK, ls='-0.01em')
            + T(48, y + 132, sub, 15, 400, CARDINK)
            + qr_group(y - 226))


def small_card(y, title, sub, pill=None):
    b = R(24, y, 342, 118, 26, SURF)
    b += T(48, y + 54, title, 26, 600, PAPER)
    b += T(48, y + 88, sub, 14, 400, MUTED)
    if pill:
        b += R(272, y + 34, 66, 34, 17, SURF2)
        b += T(305, y + 56, pill, 12, 500, MUTED, 'middle')
    return b


def home():
    b = DEFS + R(0, 0, 390, 844, 0, BG) + home_header()
    b += T(366, 66, 'ログイン', 15, 500, MUTED, 'end')
    b += hero_card(251, '卓に入る', 'QR か 4 文字のコード')
    b += small_card(455, '卓を開く', '友達に QR を見せる', 'パスキー')
    b += install_bar()
    return b


def stats_strip(y):
    b = R(24, y, 342, 148, 24, SURF)
    b += T(48, y + 32, '成績', 11, 600, DIM, ls='0.14em')
    b += T(48, y + 87, '128', 36, 300, PAPER, ls='-0.02em')
    b += T(48, y + 113, 'ハンド', 11, 500, MUTED)
    for i, (name, val, frac) in enumerate([('VPIP', '24%', 0.24), ('PFR', '20%', 0.20)]):
        x = 158 + i * 104
        b += T(x, y + 79, val, 22, 500, PAPER)
        b += bar(x, y + 93, 96, frac, None, 5, SURF)
        b += T(x, y + 113, name, 11, 500, MUTED)
    return b


def home_me():
    b = DEFS + R(0, 0, 390, 844, 0, BG) + home_header()
    b += hero_card(167, '卓を開く', '友達に QR を見せる')
    b += small_card(371, '卓に入る', 'QR か 4 文字のコード')
    b += stats_strip(509)
    b += install_bar()
    return b


def home_passkey():
    b = DEFS + R(0, 0, 390, 844, 0, BG) + home_header()
    b += T(366, 66, 'ログイン', 15, 500, MUTED, 'end')
    b += hero_card(251, '卓に入る', 'QR か 4 文字のコード')
    b += small_card(455, '卓を開く', '友達に QR を見せる', 'パスキー')
    b += R(0, 0, 390, 844, 0, BG, extra=' fill-opacity="0.62"')
    b += '<path d="M0 498 A28 28 0 0 1 28 470 H362 A28 28 0 0 1 390 498 V844 H0 Z" fill="#121214"/>'
    b += R(175, 486, 40, 4, 2, PAPER, extra=' fill-opacity="0.16"')
    b += T(28, 552, '卓を開くには', 22, 600, PAPER)
    b += T(28, 596, 'この端末にパスキーを作ります。', 14, 400, '#C9C7C0')
    b += T(28, 624, '友達は QR を読み取るだけで入れます。', 14, 400, '#C9C7C0')
    b += R(28, 660, 334, 56, 28, SURF2)
    b += T(46, 694, 'パスキーとは', 14, 500, MUTED)
    b += T(346, 694, '›', 18, 400, MUTED, 'end')
    b += R(24, 736, 342, 56, 28, PAPER)
    b += T(195, 771, 'パスキーで続ける', 17, 600, INK, 'middle')
    b += T(195, 812, 'あとで', 14, 500, MUTED, 'middle')
    return b


# ------------------------------------------------- テーブル（番・ボタン）
ROOM = T(24, 48, '7QF2', 14, 600, MUTED, ls='0.16em')
BLINDS = T(195, 48, '2 / 5 · アンティ 5', 13, 500, DIM, 'middle')
SEAT = T(366, 48, '3番', 14, 500, DIM, 'end')


def btn_pill():
    return (R(24, 66, 92, 48, 24, ACC)
            + T(70, 97.5, 'BTN', 20, 700, '#070708', 'middle', '0.04em'))


def far_numbers(bet, stack, accent=True):
    b = T(24, 158, 'ベット', 15, 600, DIM, ls='0.12em')
    b += T(366, 158, 'スタック', 15, 600, DIM, 'end', '0.12em')
    # The two numbers share a top, not a baseline: the stack is read from its
    # label down, and a 60 under a 132 is only aligned if the tops are.
    b += T(26, 268, bet, 132, 300, ACC if accent else PAPER, op=None if accent else 0.45)
    b += T(366, 216, stack, 60, 300, PAPER, 'end', '-0.01em')
    return b


def action_pill(x, w, label, size, tone='ghost'):
    if tone == 'ghost':
        return (R(x, 470, w, 58, 29, SURF, PAPER, 0.14, 1)
                + T(x + w / 2, 470 + 34.4, label, size, 500, PAPER, 'middle'))
    return R(x, 470, w, 58, 29, PAPER) + T(x + w / 2, 470 + 35, label, size, 600, INK, 'middle')


def actions_call():
    return (action_pill(24, 108, 'フォールド', 12) + action_pill(141, 108, 'コール 5', 14, 'fill')
            + action_pill(258, 108, 'レイズ', 13))


def actions_check():
    return action_pill(24, 165, 'チェック', 14, 'fill') + action_pill(201, 165, 'レイズ', 14)


def table(state):
    accent, bet, actions = {
        'call': (True, '5', actions_call()),
        'check': (True, '0', actions_check()),
        'wait': (False, '5', ''),
    }[state]
    b = DEFS + R(0, 0, 390, 844, 0, BG)
    if accent:
        b += edge_grad(1) + R(0, 0, 390, 3, 0, 'url(#edge)') + R(0, 3, 390, 46, 0, 'url(#edgeglow)')
    b += ROOM + BLINDS + SEAT
    if accent:
        b += T(195, 100, 'あなたの番', 20, 600, ACC, 'middle', '0.14em')
    elif state == 'wait':
        # Whose turn it is, in grey. 朱 is this seat's own turn and nothing else,
        # so somebody else's is said in the same place at the same size, muted.
        b += T(195, 100, '4番の番', 20, 600, MUTED, 'middle', '0.14em')
    b += btn_pill()
    b += far_numbers(bet, '1,250', bet != '0')
    b += actions
    b += card_back(67, 600, 150) + card_back(173, 600, 150)
    return b


def main():
    global QR_INNER
    src = (D / 'palm-home.svg').read_text()
    body = src[src.index('</style>') + 8:]
    m = re.search(r'<g transform="translate\(252 [\d.]+\) scale\(1\)">(.*?)</g>', body, re.S)
    QR_INNER = m.group(1)

    write('palm-stats.svg', stats(), prefix_of('palm-stats.svg'))
    write('palm-stats-info.svg', stats_info(), prefix_of('palm-stats.svg'))
    write('palm-home.svg', home(), prefix_of('palm-home.svg'))
    write('palm-home-me.svg', home_me(), prefix_of('palm-home.svg'))
    write('palm-home-passkey.svg', home_passkey(), prefix_of('palm-home.svg'))
    write('palm-table-wait.svg', table('wait'), prefix_of('palm-table.svg'))
    write('palm-table-check.svg', table('check'), prefix_of('palm-table.svg'))


if __name__ == '__main__':
    main()
