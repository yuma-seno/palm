#!/usr/bin/env python3
"""Builds every Palm Poker mockup as an SVG.

The design idea, in one line: the screen's vertical axis is depth on the table.
The bottom edge is your chest, the top edge is the pot. What you own sits at the
bottom, what you have pushed away sits at the top, and every gesture moves along
that axis.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *  # noqa

OUT = os.path.dirname(os.path.abspath(__file__))

# the vertical grammar, in screen px
Y_STATE = 92       # the state word (your turn)
Y_BET = 210        # chips you have already committed, out on the table
Y_COMMIT = 520     # your edge of the table: a drag must cross it to count
HAND_CY = 670      # centre of the face-down hand
CALL_Y = 700       # the call chips, at the thumb
FEET = 792         # your stack

CARD1_X, CARD2_X = 84, 168     # 96-wide cards, fanned
STACK_X = 300


def hand_down():
    return "\n".join([card_back(CARD1_X, HAND_CY - 69, 96, rot=-7),
                      card_back(CARD2_X, HAND_CY - 69, 96, rot=7)])


def bet_zone(amount="125", dim=False):
    """Your committed bet, past the line, toward the pot."""
    op = 0.5 if dim else 1.0
    col = IVORY_64 if dim else IVORY
    tw = len(amount) * 9.8
    x0 = 195 - (34 + 10 + tw) / 2
    out = [f'<g opacity="{op}">']
    out.append(chip_stack(x0 + 17, Y_BET, 500, 2, 34))
    out.append(t(x0 + 44, Y_BET + 7, amount, 17, col, 500))
    out.append('</g>')
    return "\n".join(out)


def my_stack(amount="1,250", dim=False, hi=False):
    """Your stack, at the thumb, bottom right."""
    op = 0.35 if dim else 1.0
    col = IVORY_50 if dim else IVORY
    out = []
    if hi:
        out.append(f'<circle cx="{STACK_X}" cy="{FEET-14}" r="26" fill="none" stroke="{BRASS}" '
                   f'stroke-opacity="0.5" stroke-dasharray="3 5"/>')
    out.append(f'<g opacity="{op}">')
    out.append(chip_stack(STACK_X, FEET, 500, 4, 36))
    out.append(t(366, FEET - 4, amount, 17, col, 500, anchor="end"))
    out.append('</g>')
    return "\n".join(out)


def call_chips(amount="250"):
    """The exact chips for a call, pulled out of the stack, ready to drag."""
    x, y = 314, CALL_Y
    out = [f'<circle cx="{x}" cy="{y}" r="27" fill="{BRASS}" fill-opacity="0.06"/>']
    out.append(f'<circle cx="{x}" cy="{y}" r="27" fill="none" stroke="{BRASS}" '
               f'stroke-opacity="0.45" stroke-dasharray="3 6"/>')
    out.append(chip_stack(x, y + 8, 100, 3, 32))
    out.append(t(x, y - 40, f"コール {amount}", 13, IVORY, 500, track="0.02em", anchor="middle"))
    return "\n".join(out)


# ---- screens -------------------------------------------------------------

def home():
    b = [ground(), status_bar()]
    b.append(f'<circle cx="195" cy="300" r="78" fill="{BRASS}" fill-opacity="0.05"/>')
    b.append(card_mark(195, 300, 124, IVORY, BRASS_DEEP, INK))
    b.append(t(195, 432, "PALM POKER", 13, IVORY, 600, track="0.34em", anchor="middle"))
    b.append(t(195, 464, "スマホを伏せて、卓を囲む", 15, IVORY_64, 400, track="0.02em", anchor="middle"))
    # one action, and it is the only button in the whole app
    b.append(f'<rect x="24" y="606" width="342" height="58" rx="29" fill="{FELT_700}"/>')
    b.append(f'<rect x="24.5" y="606.5" width="341" height="57" rx="28.5" fill="none" '
             f'stroke="{BRASS}" stroke-opacity="0.45"/>')
    b.append(t(195, 641, "パスキーで続ける", 17, IVORY, 500, track="0.04em", anchor="middle"))
    b.append(t(195, 694, "指紋か顔で、すぐ入れます", 12, IVORY_50, 400, track="0.03em", anchor="middle"))
    b.append(f'<line x1="24" y1="754" x2="366" y2="754" stroke="{IVORY}" stroke-opacity="0.08"/>')
    b.append(t(195, 786, "ホーム画面に追加すると、アプリとして開けます", 11, IVORY_50, 400,
               track="0.02em", anchor="middle"))
    return "\n".join(b)

def qr(x, y, size, data):
    """A real QR code, drawn module by module."""
    import qrcode
    from qrcode.constants import ERROR_CORRECT_M
    q = qrcode.QRCode(error_correction=ERROR_CORRECT_M, border=0, box_size=1)
    q.add_data(data)
    q.make(fit=True)
    m = q.get_matrix()
    n = len(m)
    s = size / n
    out = [f'<rect x="{x}" y="{y}" width="{size}" height="{size}" fill="{IVORY}"/>']
    for r in range(n):
        run = None
        for c in range(n + 1):
            on = c < n and m[r][c]
            if on and run is None:
                run = c
            elif not on and run is not None:
                out.append(f'<rect x="{x + run*s:.2f}" y="{y + r*s:.2f}" width="{(c-run)*s:.2f}" '
                           f'height="{s:.2f}" fill="{INK}"/>')
                run = None
    return "\n".join(out)


def room_create():
    b = [ground(), status_bar(), live_edge(on=False)]
    b.append(t(195, 112, "ルームを作成しました", 13, IVORY_64, 400, track="0.04em", anchor="middle"))
    b.append(f'<rect x="69" y="142" width="252" height="252" rx="22" fill="#000000" fill-opacity="0.35"/>')
    b.append(f'<rect x="65" y="138" width="260" height="260" rx="22" fill="{IVORY}"/>')
    b.append(qr(87, 160, 216, "https://palm.poker/r/7QF2"))
    b.append(t(195, 448, "この QR を読み取ってもらう", 15, IVORY, 400, track="0.02em", anchor="middle"))
    b.append(t(195, 476, "読み取れないときは、コードを伝える", 11, IVORY_50, 400, anchor="middle"))
    b.append(f'<rect x="150" y="494" width="90" height="34" rx="17" fill="none" stroke="{BRASS}" stroke-opacity="0.3"/>')
    b.append(t(195, 516, "7 Q F 2", 15, BRASS, 500, track="0.22em", anchor="middle"))
    b.append(t(195, 578, "ブラインド 25 / 50 ・ 6 人まで", 13, IVORY_50, 400, track="0.02em", anchor="middle"))
    b.append(f'<rect x="24" y="706" width="342" height="58" rx="29" fill="{IVORY}" fill-opacity="0.05"/>')
    b.append(f'<rect x="24.5" y="706.5" width="341" height="57" rx="28.5" fill="none" '
             f'stroke="{IVORY}" stroke-opacity="0.12"/>')
    b.append(t(195, 741, "全員そろったら、はじめる", 15, IVORY_50, 500, track="0.02em", anchor="middle"))
    return "\n".join(b)

def join_scan():
    b = [f'<rect width="390" height="844" fill="#070C09"/>']
    b.append(f'<rect width="390" height="844" fill="url(#lamp)"/>')
    b.append(f'<rect width="390" height="844" fill="url(#weave)"/>')
    # what the camera sees: a friend's phone, its QR tilted in the frame
    b.append(f'<g transform="rotate(-7 250 300)">')
    b.append(f'<rect x="150" y="192" width="200" height="252" rx="20" fill="{IVORY}" fill-opacity="0.28"/>')
    b.append(f'<g opacity="0.85">{qr(172, 214, 156, "https://palm.poker/r/7QF2")}</g>')
    b.append('</g>')
    b.append(f'<path fill="#050A07" fill-opacity="0.62" fill-rule="evenodd" d="M0 0H390V844H0Z M74 224H316V466H74Z"/>')
    b.append(f'<rect x="74" y="224" width="242" height="242" rx="20" fill="none" stroke="{IVORY}" stroke-opacity="0.08"/>')
    for (cx, cy, sx, sy) in ((74, 224, 1, 1), (316, 224, -1, 1), (74, 466, 1, -1), (316, 466, -1, -1)):
        b.append(f'<path d="M{cx + 34*sx} {cy} H{cx + 10*sx} a10 10 0 0 1 {10*sx} {10*sy} V{cy + 34*sy}" '
                 f'fill="none" stroke="{BRASS}" stroke-width="3" stroke-linecap="round"/>')
    b.append(f'<rect x="86" y="343" width="218" height="1.5" fill="{BRASS}" fill-opacity="0.9"/>')
    b.append(f'<rect x="86" y="343" width="218" height="22" fill="url(#glowUp)"/>')
    b.append(status_bar(IVORY))
    b.append(f'<g stroke="{IVORY}" stroke-opacity="0.65" stroke-width="2" stroke-linecap="round">'
             f'<path d="M342 88 l16 16 M358 88 l-16 16"/></g>')
    b.append(t(195, 140, "友達のルームの QR を枠に入れる", 13, IVORY, 400, track="0.03em", anchor="middle", op=0.8))
    b.append(t(195, 552, "読み取ると、そのまま着席します", 11, IVORY_50, 400, anchor="middle"))
    b.append(t(195, 704, "コードを手入力", 15, IVORY, 400, track="0.04em", anchor="middle"))
    b.append(home_indicator())
    return "\n".join(b)

def seat_wait():
    b = [ground(), status_bar(), live_edge(on=False)]
    b.append(f'<circle cx="195" cy="374" r="66" fill="{BRASS}" fill-opacity="0.04"/>')
    b.append(f'<circle cx="195" cy="374" r="56" fill="none" stroke="{BRASS}" stroke-opacity="0.18" stroke-dasharray="2 6"/>')
    b.append(f'<circle cx="195" cy="374" r="42" fill="{FELT_700}"/>')
    b.append(f'<circle cx="195" cy="374" r="42" fill="none" stroke="{BRASS}" stroke-opacity="0.35"/>')
    b.append(f'<circle cx="195" cy="332" r="3" fill="{BRASS}"/>')
    b.append(t(195, 384, "3", 26, IVORY, 500, anchor="middle"))
    b.append(t(195, 486, "3 番目に着席しました", 17, IVORY, 500, track="0.02em", anchor="middle"))
    b.append(t(195, 516, "親がはじめるのを待っています", 13, IVORY_64, 400, track="0.02em", anchor="middle"))
    b.append(t(195, 792, "ルームを出る", 13, IVORY_50, 400, track="0.04em", anchor="middle"))
    return "\n".join(b)


def table(state="idle"):
    """The table screen. Only your own information, ever."""
    on = state == "turn"
    b = [ground(), status_bar(), live_edge(on=on, glow=on)]
    if on:
        b.append(t(195, Y_STATE, "あなたの番", 13, BRASS, 500, track="0.18em", anchor="middle"))
        b.append(bet_zone("125"))
        b.append(commit_line(on=False))
        b.append(call_chips("250"))
    else:
        b.append(bet_zone("125", dim=True))
    b.append(hand_down())
    b.append(my_stack("1,250"))
    return "\n".join(b)


def peek():
    out = table("turn")
    out = out.replace(hand_down(), "")
    out = out.replace(call_chips("250"), "")
    out = out.replace(t(195, Y_STATE, "あなたの番", 13, BRASS, 500, track="0.18em", anchor="middle"), "")
    b = [out]
    # the felt steps back while the cards are held
    b.append(f'<rect width="390" height="844" fill="#050A07" fill-opacity="0.26"/>')
    b.append(card_face(72, 600, 118, "A", "s", rot=-8))
    b.append(card_face(166, 594, 118, "K", "h", rot=6))
    b.append(my_stack("1,250", dim=True))
    b.append(bet_zone("125", dim=True))
    b.append(home_indicator())
    return "\n".join(b)

def bet_drag():
    out = table("turn")
    out = out.replace(hand_down(), "")
    out = out.replace(call_chips("250"), "")
    b = [out]
    b.append(commit_line(on=True))
    # the trail from the stack to the chip in hand
    b.append(f'<path d="M300 752 C296 660 232 540 202 470" fill="none" stroke="{BRASS}" '
             f'stroke-opacity="0.20" stroke-width="1.5" stroke-dasharray="2 7"/>')
    # the chip, lifted and larger, already past the line
    b.append(soft_shadow(196, 468, 46, 18))
    b.append(chip_stack(195, 452, 500, 4, 48))
    b.append(t(195, 384, "400", 40, IVORY, 700, anchor="middle"))
    b.append(haptic(195, 404, BRASS, 0.5))
    b.append(my_stack("850", dim=True))
    b.append(t(195, Y_STATE, "あなたの番", 13, BRASS, 500, track="0.18em", anchor="middle"))
    # the cards wait, dimmed: dropping them is the fold
    b.append(card_back(CARD1_X, HAND_CY - 69, 96, rot=-7, dim=0.45))
    b.append(card_back(CARD2_X, HAND_CY - 69, 96, rot=7, dim=0.45))
    b.append(t(195, 812, "ラインを越えると確定 ・ 手前で離すと戻る", 11, IVORY_50, 400, anchor="middle"))
    return "\n".join(b)

def showdown():
    b = [ground(), status_bar(), live_edge(on=False)]
    b.append(card_face(74, 214, 118, "A", "s", rot=-6))
    b.append(card_face(178, 210, 118, "K", "h", rot=5))
    b.append(t(195, 470, "フラッシュ", 17, IVORY, 500, track="0.06em", anchor="middle"))
    b.append(t(195, 536, "+375", 40, BRASS, 700, anchor="middle"))
    b.append(my_stack("1,875"))
    b.append(t(195, 640, "まもなく次の手", 11, IVORY_50, 400, track="0.06em", anchor="middle"))
    b.append(f'<rect x="24" y="654" width="342" height="2" rx="1" fill="{IVORY}" fill-opacity="0.10"/>')
    b.append(f'<rect x="24" y="654" width="188" height="2" rx="1" fill="{BRASS}" fill-opacity="0.7"/>')
    return "\n".join(b)


def first_hint():
    out = table("turn")
    b = [f'<g opacity="0.55">{out}</g>']
    b.append(f'<rect width="390" height="844" fill="#050A07" fill-opacity="0.30"/>')
    # where the cards will end up, as a ghost
    b.append(card_back(CARD1_X - 6, HAND_CY - 69 + 40, 108, rot=-8, shadow=False, dim=0.30))
    b.append(card_back(CARD2_X - 2, HAND_CY - 69 + 36, 108, rot=6, shadow=False, dim=0.22))
    b.append(hand_down())
    # the fingertip: a contact point with the pad of the thumb over it
    b.append(f'<ellipse cx="196" cy="708" rx="34" ry="38" fill="{IVORY}" fill-opacity="0.13"/>')
    b.append(f'<circle cx="196" cy="700" r="21" fill="none" stroke="{BRASS}" stroke-width="2" stroke-opacity="0.85"/>')
    b.append(f'<circle cx="196" cy="700" r="6" fill="{BRASS}" fill-opacity="0.55"/>')
    # and the direction: toward you
    b.append(f'<path d="M196 726 V784" fill="none" stroke="{BRASS}" stroke-width="2" '
             f'stroke-opacity="0.55" stroke-linecap="round" stroke-dasharray="1 8"/>')
    b.append(f'<path d="M187 774 l9 14 l9 -14" fill="none" stroke="{BRASS}" stroke-width="2" '
             f'stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.9"/>')
    b.append(t(195, 462, "押したまま、手前に", 17, IVORY, 500, track="0.04em", anchor="middle"))
    b.append(t(195, 490, "離すと、伏せたまま戻ります", 13, IVORY_64, 400, track="0.02em", anchor="middle"))
    for i, x in enumerate((177, 195, 213)):
        b.append(f'<circle cx="{x}" cy="532" r="3" fill="{BRASS if i == 0 else IVORY}" '
                 f'fill-opacity="{0.9 if i == 0 else 0.22}"/>')
    b.append(t(195, 812, "どこでもタップで閉じる", 11, IVORY_64, 400, track="0.04em", anchor="middle"))
    b.append(home_indicator())
    return "\n".join(b)

def language_board():
    w, h = 780, 1560
    b = [ground(w, h), f'<rect width="{w}" height="{h}" fill="#000000" fill-opacity="0.25"/>']
    b.append(t(48, 86, "Palm Poker", 24, IVORY, 700, track="0.02em"))
    b.append(t(48, 114, "ビジュアル言語 — パレット、タイポグラフィ、カードとチップ", 13, IVORY_64, 400, track="0.02em"))
    b.append(f'<line x1="48" y1="140" x2="{w-48}" y2="140" stroke="{IVORY}" stroke-opacity="0.10"/>')

    b.append(t(48, 180, "パレット", 13, BRASS, 500, track="0.18em"))
    sw = [("felt-900", FELT_900, "地", "画面全体", "—"),
          ("felt-700", FELT_700, "面", "パネル・座面", "—"),
          ("ivory", IVORY, "文字", "本文・カード", "15.2:1"),
          ("ivory-64", IVORY_64, "補助", "副次テキスト", "7.5:1"),
          ("ivory-50", IVORY_50, "第三", "注記・無効", "5.0:1"),
          ("brass", BRASS, "合図", "手番・金額", "8.8:1"),
          ("red", RED, "スート", "ハート・ダイヤ", "3.7:1")]
    for i, (name, col, role, use, ratio) in enumerate(sw):
        x = 48 + i * 100
        b.append(f'<rect x="{x}" y="200" width="90" height="72" rx="10" fill="{col}"/>')
        b.append(f'<rect x="{x+0.5}" y="200.5" width="89" height="71" rx="9.5" fill="none" '
                 f'stroke="{IVORY}" stroke-opacity="0.12"/>')
        b.append(t(x, 294, name, 11, IVORY, 500))
        b.append(t(x, 310, col.upper(), 10, IVORY_64, 400, track="0.04em"))
        b.append(t(x, 326, f"{role} / {use}", 10, IVORY_50, 400))
        b.append(t(x, 342, ("地に対して " + ratio) if ratio != "—" else "—", 10, IVORY_50, 400))
    b.append(f'<line x1="48" y1="372" x2="{w-48}" y2="372" stroke="{IVORY}" stroke-opacity="0.10"/>')

    b.append(t(48, 412, "タイポグラフィ", 13, BRASS, 500, track="0.18em"))
    rows = [("金額", "40 / 700 / tabular", 40, 700, IVORY, "1,250"),
            ("見出し", "24 / 700", 24, 700, IVORY, "ルームを作成しました"),
            ("本文", "17 / 500", 17, 500, IVORY, "3 番目に着席しました"),
            ("補助", "13 / 400 / +0.02em", 13, 400, IVORY_64, "親がはじめるのを待っています"),
            ("ラベル", "11 / 500 / +0.18em", 11, 500, BRASS, "あなたの番")]
    yy = 450
    for label, spec, size, weight, col, sample in rows:
        b.append(t(48, yy + size * 0.34, label, 11, IVORY_50, 400))
        b.append(t(124, yy + size * 0.34, sample, size, col, weight))
        b.append(t(w - 48, yy + size * 0.34, spec, 10, IVORY_50, 400, anchor="end"))
        yy += size + 32
    b.append(f'<line x1="48" y1="{yy+6}" x2="{w-48}" y2="{yy+6}" stroke="{IVORY}" stroke-opacity="0.10"/>')

    yc = yy + 46
    b.append(t(48, yc, "カード", 13, BRASS, 500, track="0.18em"))
    b.append(card_face(48, yc + 22, 118, "A", "s"))
    b.append(card_face(178, yc + 22, 118, "10", "h"))
    b.append(card_back(308, yc + 22, 118))
    b.append(t(48, yc + 224, "表: 象牙 #F2EDDF ・ 角丸 10%（118px で r12）・ ランクとスートは左上と右下のみ", 11, IVORY_64))
    b.append(t(48, yc + 244, "裏: フェルト #1A3128 ・ 真鍮の二重罫 ・ 中央にマーク 28%", 11, IVORY_64))
    b.append(t(48, yc + 264, "比率 1 : 1.44 ・ 手札は 96px 幅（390 幅で 2 枚が親指の届く範囲に収まる）", 11, IVORY_64))
    b.append(card_face(470, yc + 56, 60, "K", "d"))
    b.append(card_face(546, yc + 72, 44, "7", "c"))
    b.append(card_face(604, yc + 84, 32, "A", "s"))
    b.append(t(470, yc + 200, "実寸 / 60 / 44 / 32 — 32 でもランクは読める", 11, IVORY_50))
    b.append(f'<line x1="48" y1="{yc+292}" x2="{w-48}" y2="{yc+292}" stroke="{IVORY}" stroke-opacity="0.10"/>')

    yk = yc + 334
    b.append(t(48, yk, "チップ", 13, BRASS, 500, track="0.18em"))
    for i, d in enumerate(sorted(DENOM)):
        cx = 96 + i * 118
        b.append(chip_disc(cx, yk + 54, 34, d))
        b.append(t(cx, yk + 112, str(d), 13, IVORY, 500, anchor="middle"))
    b.append(chip_stack(600, yk + 92, 500, 4, 36))
    b.append(t(600, yk + 112, "スタック", 11, IVORY_50, 400, anchor="middle"))
    b.append(t(48, yk + 142, "額は色と縁の点の数で二重に表す — 色だけに頼らない", 11, IVORY_64))
    b.append(f'<line x1="48" y1="{yk+182}" x2="{w-48}" y2="{yk+182}" stroke="{IVORY}" stroke-opacity="0.10"/>')

    ys = yk + 222
    b.append(t(48, ys, "余白と半径", 13, BRASS, 500, track="0.18em"))
    for i, (name, val) in enumerate([("外周", "24"), ("行間", "8"), ("パネル半径", "22"),
                                     ("ピル半径", "28"), ("カード半径", "10%")]):
        b.append(t(48 + i * 140, ys + 30, name, 11, IVORY_50, 400))
        b.append(t(48 + i * 140, ys + 56, val, 17, IVORY, 500))
    ym = ys + 112
    b.append(t(48, ym, "マーク — カードの角がめくれる。24px でも白い面と折れ角だけで読める", 13, BRASS, 500, track="0.06em"))
    b.append(card_mark(96, ym + 62, 72, IVORY, BRASS_DEEP, INK))
    b.append(card_mark(196, ym + 66, 48, IVORY, BRASS_DEEP, INK))
    b.append(card_mark(266, ym + 68, 24, IVORY, BRASS_DEEP, INK))
    b.append(t(320, ym + 56, "72 / 48 / 24 — 実寸で確認済み（PWA アイコンは 192 を書き出し、24 で点検）", 11, IVORY_50, 400))
    return svg(w, h, "\n".join(b), defs_common(w, h))


def motion_board():
    """Five gestures as filmstrips: what moves, how far, how long."""
    fw = 180
    fh = int(round(844 * fw / 390))
    gapx, gapy = 20, 64
    cols = 3
    w = 2 * gapx + cols * (fw + gapx)
    header = 150
    h = header + 5 * (fh + gapy)
    b = [ground(w, h), f'<rect width="{w}" height="{h}" fill="#000000" fill-opacity="0.3"/>']
    b.append(t(gapx + 8, 58, "ジェスチャーのフィードバック", 20, IVORY, 700))
    b.append(t(gapx + 8, 84, "5 つの動きを 3 コマずつ — 何が、どれだけ、どれくらいで動くか", 11, IVORY_50, 400))
    b.append(f'<line x1="{gapx+8}" y1="108" x2="{w-gapx-8}" y2="108" stroke="{IVORY}" stroke-opacity="0.10"/>')
    clips = []

    def frame(idx, x, y, inner):
        cid = f"clip{idx}"
        clips.append(f'<clipPath id="{cid}"><rect x="{x}" y="{y}" width="{fw}" height="{fh}" rx="14"/></clipPath>')
        return (f'<g clip-path="url(#{cid})"><g transform="translate({x} {y}) scale({fw/390:.6f})">'
                f'<rect width="390" height="844" fill="{FELT_800}"/>'
                f'<rect width="390" height="844" fill="url(#lamp)"/>'
                f'<rect width="390" height="844" fill="url(#weave)"/>{inner}</g></g>'
                f'<rect x="{x+0.5}" y="{y+0.5}" width="{fw-1}" height="{fh-1}" rx="13.5" fill="none" '
                f'stroke="{IVORY}" stroke-opacity="0.12"/>')

    base_turn = lambda: live_edge(on=True) + t(195, Y_STATE, "あなたの番", 13, BRASS, 500,
                                              track="0.18em", anchor="middle")

    specs = []

    # 1 — peek: down, lifting, held
    specs.append((
        "覗く（押している間だけ）",
        "押下 240ms cubic-bezier(0.2, 0, 0, 1) ・ 解放 180ms ・ 触覚 light",
        [
            base_turn() + bet_zone("125") + commit_line(on=False) + hand_down() + my_stack("1,250") + call_chips("250"),
            base_turn() + bet_zone("125") + commit_line(on=False)
            + '<rect width="390" height="844" fill="#050A07" fill-opacity="0.16"/>'
            + card_back(CARD1_X - 3, HAND_CY - 69 + 18, 104, rot=-7, dim=0.95)
            + card_back(CARD2_X + 1, HAND_CY - 69 + 14, 104, rot=7, dim=0.95)
            + my_stack("1,250") + call_chips("250"),
            base_turn() + bet_zone("125", dim=True) + commit_line(on=False)
            + '<rect width="390" height="844" fill="#050A07" fill-opacity="0.26"/>'
            + card_face(72, 600, 118, "A", "s", rot=-8)
            + card_face(166, 594, 118, "K", "h", rot=6)
            + my_stack("1,250", dim=True),
        ]))

    # 2 — chip to pot: at the stack, in flight, across the line
    specs.append((
        "チップを運ぶ（ベット / レイズ）",
        "指に直結（ラグ 0）・ ライン通過で 200ms の haptic（medium）・ 確定 160ms",
        [
            base_turn() + bet_zone("125") + commit_line(on=False) + hand_down() + my_stack("1,250", hi=True) + call_chips("250"),
            base_turn() + bet_zone("125")
            + '<path d="M300 752 C296 660 232 540 202 640" fill="none" stroke="%s" stroke-opacity="0.20" '
              'stroke-width="1.5" stroke-dasharray="2 7"/>' % BRASS
            + soft_shadow(212, 616, 40, 14) + chip_stack(210, 600, 500, 4, 44)
            + t(210, 540, "400", 40, IVORY, 700, anchor="middle")
            + commit_line(on=False) + hand_down() + my_stack("850", dim=True),
            base_turn() + bet_zone("125")
            + '<path d="M300 752 C296 660 232 540 202 470" fill="none" stroke="%s" stroke-opacity="0.20" '
              'stroke-width="1.5" stroke-dasharray="2 7"/>' % BRASS
            + soft_shadow(196, 468, 46, 18) + chip_stack(195, 452, 500, 4, 48)
            + t(195, 384, "400", 40, IVORY, 700, anchor="middle") + haptic(195, 404, BRASS, 0.5)
            + commit_line(on=True) + hand_down() + my_stack("850", dim=True),
        ]))

    # 3 — fold
    specs.append((
        "フォールド（カードをポットへ流す）",
        "220ms cubic-bezier(0.4, 0, 0.7, 0.2) — 加速して手を離れる ・ 触覚 heavy",
        [
            base_turn() + bet_zone("125") + hand_down() + my_stack("1,250"),
            base_turn() + bet_zone("125")
            + '<rect width="390" height="844" fill="#050A07" fill-opacity="0.14"/>'
            + card_back(96, 560, 96, rot=-20, dim=0.8) + card_back(190, 540, 96, rot=4, dim=0.8)
            + my_stack("1,250"),
            base_turn() + bet_zone("125")
            + '<rect width="390" height="844" fill="#050A07" fill-opacity="0.26"/>'
            + card_back(120, 330, 76, rot=-28, dim=0.16) + card_back(232, 300, 76, rot=18, dim=0.08)
            + my_stack("1,250"),
        ]))

    # 4 — knock
    specs.append((
        "ノック（チェック）— 卓を 2 回たたく",
        "1 打目から 320ms 以内の 2 打で確定 ・ 波紋 480ms ・ 触覚 light ×2",
        [
            base_turn() + bet_zone("125") + hand_down() + my_stack("1,250"),
            base_turn() + bet_zone("125")
            + f'<circle cx="195" cy="410" r="16" fill="{IVORY}" fill-opacity="0.20"/>'
            + f'<circle cx="195" cy="410" r="34" fill="none" stroke="{BRASS}" stroke-opacity="0.5" stroke-width="2"/>'
            + hand_down() + my_stack("1,250"),
            base_turn() + bet_zone("125")
            + f'<circle cx="195" cy="410" r="52" fill="none" stroke="{BRASS}" stroke-opacity="0.45" stroke-width="2"/>'
            + f'<circle cx="195" cy="410" r="92" fill="none" stroke="{BRASS}" stroke-opacity="0.16" stroke-width="2"/>'
            + t(195, 424, "チェック", 34, BRASS, 500, anchor="middle")
            + hand_down() + my_stack("1,250"),
        ]))

    # 5 — release before the line
    specs.append((
        "ラインの手前で離す（取り消し）",
        "線を戻ると数字が減り続ける ・ 離すと 200ms spring(320, 30) で戻る ・ 触覚なし",
        [
            base_turn() + bet_zone("125") + soft_shadow(196, 468, 46, 18) + chip_stack(195, 452, 500, 4, 48)
            + t(195, 384, "400", 40, IVORY, 700, anchor="middle") + commit_line(on=True) + hand_down(),
            base_turn() + bet_zone("125") + soft_shadow(196, 592, 42, 16) + chip_stack(195, 578, 500, 4, 44)
            + t(195, 520, "380", 34, IVORY_64, 700, anchor="middle") + commit_line(on=False) + hand_down(),
            base_turn() + bet_zone("125") + commit_line(on=False) + hand_down() + my_stack("1,250", hi=True),
        ]))

    idx = 0
    for r, (title, note, frames) in enumerate(specs):
        y = header + r * (fh + gapy)
        b.append(t(gapx + 8, y - 30, title, 15, IVORY, 500, track="0.02em"))
        b.append(t(gapx + 8, y - 12, note, 10, IVORY_50, 400))
        for c in range(cols):
            x = gapx + c * (fw + gapx)
            b.append(frame(idx, x, y, frames[c]))
            idx += 1
    defs = defs_common(w, h) + "\n" + "\n".join(clips)
    return svg(w, h, "\n".join(b), defs)
def frags_of(frags, n):
    per = max(1, len(frags) // n)
    return ["\n".join(frags[i * per:(i + 1) * per]) for i in range(n)]


def icon():
    w = 192
    b = [f'<rect width="{w}" height="{w}" rx="42" fill="{FELT_800}"/>',
         f'<rect width="{w}" height="{w}" rx="42" fill="url(#lamp)"/>',
         f'<rect width="{w}" height="{w}" rx="42" fill="url(#weave)"/>']
    b.append(card_mark(96, 96, 148, IVORY, BRASS_DEEP, INK))
    return svg(w, w, "\n".join(b), defs_common(w, w))


def main():
    files = {
        "00-language.svg": language_board(),
        "01-home.svg": svg(W, H, home(), defs_common(W, H)),
        "02-room-create.svg": svg(W, H, room_create(), defs_common(W, H)),
        "03-join-scan.svg": svg(W, H, join_scan(), defs_common(W, H)),
        "04-seat-wait.svg": svg(W, H, seat_wait(), defs_common(W, H)),
        "05-table-idle.svg": svg(W, H, table("idle"), defs_common(W, H)),
        "06-table-turn.svg": svg(W, H, table("turn"), defs_common(W, H)),
        "07-peek.svg": svg(W, H, peek(), defs_common(W, H)),
        "08-bet-drag.svg": svg(W, H, bet_drag(), defs_common(W, H)),
        "09-showdown.svg": svg(W, H, showdown(), defs_common(W, H)),
        "10-first-hint.svg": svg(W, H, first_hint(), defs_common(W, H)),
        "11-motion.svg": motion_board(),
        "12-icon.svg": icon(),
    }
    for name, body in files.items():
        with open(os.path.join(OUT, name), "w") as fh:
            fh.write(body)
        print("wrote", name, len(body))


if __name__ == "__main__":
    main()
