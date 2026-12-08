"""Shared drawing helpers for the Palm Poker mockups.

Every mockup is 390x844 (iPhone 14 / 15 logical px) unless it is a board.
Colours are design tokens; changing one here changes every screen.
"""
import math

# ---- tokens ---------------------------------------------------------------
FELT_900 = "#0B120F"   # darkest ground, behind everything
FELT_800 = "#101A15"   # base screen
FELT_700 = "#16241D"   # raised surface
FELT_600 = "#1F3229"   # slot / divider
IVORY    = "#F2EDDF"   # primary text, card face
IVORY_64 = "#9FAB9F"   # secondary text
IVORY_50 = "#7E8B82"   # tertiary (5.0:1 on the felt: still text)
BRASS_DEEP = "#A9711F"  # the underside of a turned corner
BRASS    = "#E0AE55"   # accent: your turn, amounts
BRASS_30 = "#6A5730"   # dim brass: hairlines, idle line
RED      = "#C7453C"   # hearts / diamonds, loss
INK      = "#0F1A15"   # near-black for text on card faces

FONT = "Noto Sans JP"

W, H = 390, 844          # phone frame
SAFE_TOP = 59            # status bar height
SAFE_BOT = 34            # home indicator area
MARGIN = 24

# vertical grammar: screen y axis = depth on the table
Y_LINE   = SAFE_TOP          # the "live edge" line
Y_STATE  = 92                # state word / call amount
Y_BET    = 150               # chips committed toward the pot
Y_COMMIT = 330               # the confirm line (drags commit above it)
Y_HAND   = 596               # top of the hand slot
Y_FEET   = 716               # bottom row: your stack


def svg(w, h, body, defs):
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" '
        f'width="{w}" height="{h}" font-family="{FONT}">\n'
        f'<defs>\n{defs}\n</defs>\n{body}\n</svg>\n'
    )


def defs_common(w, h):
    """Ground gradients, felt weave, vignette. Same on every screen."""
    return f"""<radialGradient id="lamp" cx="50%" cy="14%" r="82%">
  <stop offset="0%" stop-color="#17291F"/>
  <stop offset="42%" stop-color="{FELT_800}"/>
  <stop offset="100%" stop-color="{FELT_900}"/>
</radialGradient>
<radialGradient id="vig" cx="50%" cy="46%" r="72%">
  <stop offset="58%" stop-color="#000000" stop-opacity="0"/>
  <stop offset="100%" stop-color="#000000" stop-opacity="0.45"/>
</radialGradient>
<pattern id="weave" width="6" height="6" patternUnits="userSpaceOnUse">
  <path d="M0 6 L6 0" stroke="#FFFFFF" stroke-opacity="0.022" stroke-width="1"/>
  <path d="M0 0 L6 6" stroke="#000000" stroke-opacity="0.10" stroke-width="1"/>
</pattern>
<linearGradient id="edge" x1="0" y1="0" x2="1" y2="0">
  <stop offset="0%" stop-color="{BRASS}" stop-opacity="0"/>
  <stop offset="18%" stop-color="{BRASS}" stop-opacity="1"/>
  <stop offset="82%" stop-color="{BRASS}" stop-opacity="1"/>
  <stop offset="100%" stop-color="{BRASS}" stop-opacity="0"/>
</linearGradient>
<linearGradient id="edgeDim" x1="0" y1="0" x2="1" y2="0">
  <stop offset="0%" stop-color="{BRASS_30}" stop-opacity="0"/>
  <stop offset="22%" stop-color="{BRASS_30}" stop-opacity="1"/>
  <stop offset="78%" stop-color="{BRASS_30}" stop-opacity="1"/>
  <stop offset="100%" stop-color="{BRASS_30}" stop-opacity="0"/>
</linearGradient>
<linearGradient id="glowDown" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0%" stop-color="{BRASS}" stop-opacity="0.16"/>
  <stop offset="100%" stop-color="{BRASS}" stop-opacity="0"/>
</linearGradient>
<linearGradient id="glowUp" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0%" stop-color="{BRASS}" stop-opacity="0"/>
  <stop offset="100%" stop-color="{BRASS}" stop-opacity="0.12"/>
</linearGradient>
<linearGradient id="cardTop" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.10"/>
  <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
</linearGradient>
<radialGradient id="glowBrass">
  <stop offset="0%" stop-color="{BRASS}" stop-opacity="0.22"/>
  <stop offset="55%" stop-color="{BRASS}" stop-opacity="0.07"/>
  <stop offset="100%" stop-color="{BRASS}" stop-opacity="0"/>
</radialGradient>
<radialGradient id="soft">
  <stop offset="0%" stop-color="#000000" stop-opacity="0.55"/>
  <stop offset="62%" stop-color="#000000" stop-opacity="0.28"/>
  <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
</radialGradient>
<linearGradient id="brassDisc" x1="0" y1="0" x2="0.4" y2="1">
  <stop offset="0%" stop-color="#F0C677"/>
  <stop offset="100%" stop-color="#C08F3C"/>
</linearGradient>"""


def ground(w=W, h=H, lamp=True):
    """Felt: lamp light from the top, weave, vignette."""
    out = [f'<rect width="{w}" height="{h}" fill="{FELT_900}"/>']
    if lamp:
        out.append(f'<rect width="{w}" height="{h}" fill="url(#lamp)"/>')
    out.append(f'<rect width="{w}" height="{h}" fill="url(#weave)"/>')
    out.append(f'<rect width="{w}" height="{h}" fill="url(#vig)"/>')
    return "\n".join(out)


def t(x, y, s, size=15, fill=IVORY, weight=400, track=None, anchor="start", op=None):
    a = f' text-anchor="{anchor}"' if anchor != "start" else ""
    tr = f' letter-spacing="{track}"' if track else ""
    o = f' fill-opacity="{op}"' if op is not None else ""
    s = s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    return (f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" '
            f'fill="{fill}"{tr}{a}{o}>{s}</text>')


def status_bar(fill=IVORY):
    """iOS status bar, drawn so the safe area can be judged."""
    bar = [t(32, 38, "9:41", 15, fill, 600)]
    # signal
    for i in range(4):
        hgt = 3 + i * 1.6
        bar.append(f'<rect x="{258+i*5}" y="{34-hgt}" width="3" height="{hgt}" rx="1" fill="{fill}"/>')
    # wifi
    bar.append(f'<path d="M285 29 a11 11 0 0 1 15 0" stroke="{fill}" stroke-width="2" fill="none" stroke-linecap="round"/>')
    bar.append(f'<path d="M288.5 33.5 a6.5 6.5 0 0 1 8.5 0" stroke="{fill}" stroke-width="2" fill="none" stroke-linecap="round"/>')
    bar.append(f'<circle cx="292.8" cy="37" r="1.6" fill="{fill}"/>')
    # battery
    bar.append(f'<rect x="312" y="28" width="22" height="11" rx="3" stroke="{fill}" stroke-opacity="0.45" fill="none"/>')
    bar.append(f'<rect x="314" y="30" width="15" height="7" rx="1.5" fill="{fill}"/>')
    bar.append(f'<path d="M336 32 v3" stroke="{fill}" stroke-opacity="0.45" stroke-width="2" stroke-linecap="round"/>')
    return "\n".join(bar)


def home_indicator(fill=IVORY, op=0.28):
    return f'<rect x="125" y="835" width="140" height="5" rx="2.5" fill="{fill}" fill-opacity="{op}"/>'


def live_edge(y=Y_LINE, on=True, glow=True):
    """The one 'live' element: a brass line at the table edge at the top."""
    g = "edge" if on else "edgeDim"
    out = [f'<rect x="0" y="{y}" width="{W}" height="2" fill="url(#{g})"/>']
    if on and glow:
        out.append(f'<rect x="0" y="{y+2}" width="{W}" height="44" fill="url(#glowDown)"/>')
    return "\n".join(out)


# ---- cards ----------------------------------------------------------------
SUIT_PATHS = {
    "s": "M50 8 C46 34 17 47 17 64 c0 11 8 19 18 19 3 0 6-1 8-3 l-5 16 h24 l-5-16 c2 2 5 3 8 3 10 0 18-8 18-19 0-17-29-30-33-56Z",
    "h": "M50 92 C20 69 8 53 8 35 8 20 19 9 32 9 c9 0 15 4 18 11 3-7 9-11 18-11 13 0 24 11 24 26 0 18-12 34-42 57Z",
    "d": "M50 6 L87 50 L50 94 L13 50Z",
}
CLUB = ('<g><circle cx="50" cy="31" r="17"/><circle cx="27" cy="60" r="17"/>'
        '<circle cx="73" cy="60" r="17"/><path d="M42 62 l-6 32 h28 l-6-32 z"/></g>')
SUIT_COLOR = {"s": INK, "h": RED, "d": RED, "c": INK}


def suit(kind, cx, cy, size, color=None):
    """Draw a suit pip centred on (cx, cy) at the given box size."""
    color = color or SUIT_COLOR[kind]
    s = size / 100.0
    if kind == "c":
        return (f'<g transform="translate({cx-50*s:.2f} {cy-50*s:.2f}) scale({s:.4f})" '
                f'fill="{color}">{CLUB}</g>')
    return (f'<g transform="translate({cx-50*s:.2f} {cy-50*s:.2f}) scale({s:.4f})">'
            f'<path d="{SUIT_PATHS[kind]}" fill="{color}"/></g>')


def card_face(x, y, w=96, rank="A", kind="s", rot=0, shadow=True):
    """Ivory face, rank and suit top-left, mirrored bottom-right."""
    h = w * 1.44
    r = w * 0.10
    cx, cy = x + w / 2, y + h / 2
    out = [f'<g transform="translate({cx:.2f} {cy:.2f}) rotate({rot}) translate({-w/2:.2f} {-h/2:.2f})">']
    if shadow:
        out.append(f'<rect x="0" y="{h*0.02:.1f}" width="{w}" height="{h}" rx="{r:.1f}" '
                   f'fill="#000000" fill-opacity="0.42"/>')
    out.append(f'<rect width="{w}" height="{h}" rx="{r:.1f}" fill="{IVORY}"/>')
    out.append(f'<rect x="0.5" y="0.5" width="{w-1}" height="{h-1}" rx="{r-0.5:.1f}" '
               f'fill="none" stroke="#0F1A15" stroke-opacity="0.10"/>')
    # rank: two glyph sizes so "10" fits the same column as "A"
    rs = w * 0.25 if len(rank) == 1 else w * 0.195
    out.append(t(w * 0.105, h * 0.215, rank, rs, INK, 700))
    out.append(suit(kind, w * 0.185, h * 0.335, w * 0.155))
    out.append(f'<g transform="translate({w} {h}) rotate(180)">')
    out.append(t(w * 0.105, h * 0.215, rank, rs, INK, 700))
    out.append(suit(kind, w * 0.185, h * 0.335, w * 0.155))
    out.append('</g></g>')
    return "\n".join(out)


def card_back(x, y, w=96, rot=0, shadow=True, dim=1.0):
    """Felt-green back with a double brass rule and the peel mark."""
    h = w * 1.44
    r = w * 0.10
    cx, cy = x + w / 2, y + h / 2
    out = [f'<g transform="translate({cx:.2f} {cy:.2f}) rotate({rot}) translate({-w/2:.2f} {-h/2:.2f})" opacity="{dim}">']
    if shadow:
        out.append(f'<rect x="0" y="{h*0.025:.1f}" width="{w}" height="{h}" rx="{r:.1f}" '
                   f'fill="#000000" fill-opacity="0.5"/>')
    out.append(f'<rect width="{w}" height="{h}" rx="{r:.1f}" fill="#16261F"/>')
    out.append(f'<rect width="{w}" height="{h}" rx="{r:.1f}" fill="url(#weave)"/>')
    out.append(f'<rect width="{w}" height="{h}" rx="{r:.1f}" fill="#000000" fill-opacity="{0.18*(1-dim):.2f}"/>')
    i = w * 0.085
    out.append(f'<rect x="{i:.1f}" y="{i:.1f}" width="{w-2*i:.1f}" height="{h-2*i:.1f}" rx="{r*0.6:.1f}" '
               f'fill="none" stroke="{BRASS}" stroke-opacity="0.30"/>')
    j = i + w * 0.055
    out.append(f'<rect x="{j:.1f}" y="{j:.1f}" width="{w-2*j:.1f}" height="{h-2*j:.1f}" rx="{r*0.45:.1f}" '
               f'fill="none" stroke="{BRASS}" stroke-opacity="0.12"/>')
    out.append(card_mark(w / 2, h * 0.5, w * 0.40, BRASS, BRASS, "#16261F", op=0.42, show_pip=False))
    out.append(f'<rect width="{w}" height="{h}" rx="{r:.1f}" fill="url(#cardTop)"/>')
    out.append('</g>')
    return "\n".join(out)


def card_mark(cx, cy, size, card=IVORY, fold=BRASS_DEEP, pip=INK, op=1.0, show_pip=True):
    """The mark: a card with its corner turned up. One idea, reads at 24px."""
    s = size / 100.0
    # portrait card, corner turned up at the top right
    body = ("M12 22 a12 12 0 0 1 12 -12 h32 l24 24 v54 a12 12 0 0 1 -12 12 h-44 "
            "a12 12 0 0 1 -12 -12 Z")
    flap = "M56 10 l24 24 h-14 a10 10 0 0 1 -10 -10 Z"
    return (f'<g transform="translate({cx-50*s:.2f} {cy-50*s:.2f}) scale({s:.4f})" opacity="{op}">'
            f'<path d="{body}" fill="{card}"/>'
            f'<path d="{flap}" fill="{fold}"/>'
            + (f'<g transform="translate(31 46) scale(0.34)"><path d="{SUIT_PATHS["s"]}" fill="{pip}"/></g>'
               if show_pip else '')
            + '</g>')


# ---- chips ----------------------------------------------------------------
DENOM = {
    25:   ("#2F6B4F", "#CFE3D2"),   # felt green
    100:  ("#3B433F", "#D3D8CE"),   # charcoal
    500:  ("#B98C41", "#FBF1D8"),   # brass
    1000: ("#8C3A34", "#F0D9CF"),   # oxblood
}


def chip_disc(cx, cy, r=22, denom=500, rot=0):
    """One chip seen from above: base, rim spots, inner ring."""
    base, spot = DENOM[denom]
    out = [f'<g transform="translate({cx} {cy}) rotate({rot})">']
    out.append(f'<circle r="{r}" fill="#000000" fill-opacity="0.45" cy="2"/>')
    out.append(f'<circle r="{r}" fill="{base}"/>')
    n = 8
    for i in range(n):
        a = 360.0 / n * i
        out.append(f'<rect x="-3.2" y="{-r+0.5}" width="6.4" height="{r*0.30}" rx="1.6" '
                   f'fill="{spot}" fill-opacity="0.85" transform="rotate({a})"/>')
    out.append(f'<circle r="{r*0.60:.1f}" fill="none" stroke="#000000" stroke-opacity="0.20"/>')
    out.append(f'<circle r="{r}" fill="none" stroke="#FFFFFF" stroke-opacity="0.10"/>')
    out.append('</g>')
    return "\n".join(out)


def chip_stack(x, y, denom=500, count=3, w=40, shadow=True):
    """A stack of chips seen from three-quarters above: top face plus its side."""
    base, spot = DENOM[denom]
    r = w / 2.0
    ry = w * 0.30
    gap = w * 0.20
    top = y - (count - 1) * gap
    out = ['<g>']
    if shadow:
        out.append(f'<ellipse cx="{x}" cy="{y + ry*0.7:.1f}" rx="{r*1.06:.1f}" ry="{ry*0.8:.1f}" '
                   f'fill="#000000" fill-opacity="0.42"/>')
    out.append(f'<rect x="{x-r:.1f}" y="{top:.1f}" width="{w:.1f}" height="{y-top:.1f}" fill="{base}"/>')
    out.append(f'<rect x="{x-r:.1f}" y="{top:.1f}" width="{w*0.30:.1f}" height="{y-top:.1f}" '
               f'fill="#000000" fill-opacity="0.22"/>')
    out.append(f'<rect x="{x+r*0.42:.1f}" y="{top:.1f}" width="{w*0.58:.1f}" height="{y-top:.1f}" '
               f'fill="#FFFFFF" fill-opacity="0.10"/>')
    out.append(f'<ellipse cx="{x}" cy="{y:.1f}" rx="{r:.1f}" ry="{ry:.1f}" fill="{base}"/>')
    out.append(f'<ellipse cx="{x}" cy="{y:.1f}" rx="{r:.1f}" ry="{ry:.1f}" fill="#000000" fill-opacity="0.28"/>')
    for i in range(1, count):
        cy = y - i * gap
        out.append(f'<ellipse cx="{x}" cy="{cy:.1f}" rx="{r:.1f}" ry="{ry:.1f}" fill="{base}"/>')
        out.append(f'<path d="M{x-r:.1f} {cy:.1f} a{r:.1f} {ry:.1f} 0 0 0 {w:.1f} 0" fill="none" '
                   f'stroke="#000000" stroke-opacity="0.30"/>')
        out.append(f'<path d="M{x-r:.1f} {cy:.1f} a{r:.1f} {ry:.1f} 0 0 1 {w:.1f} 0" fill="none" '
                   f'stroke="#FFFFFF" stroke-opacity="0.07"/>')
    # top face
    out.append(f'<ellipse cx="{x}" cy="{top:.1f}" rx="{r:.1f}" ry="{ry:.1f}" fill="{base}"/>')
    for i in range(6):
        a = math.radians(30 + i * 60)
        out.append(f'<ellipse cx="{x + r*0.62*math.cos(a):.2f}" cy="{top + ry*0.62*math.sin(a):.2f}" '
                   f'rx="{w*0.085:.1f}" ry="{w*0.055:.1f}" fill="{spot}" fill-opacity="0.9"/>')
    out.append(f'<ellipse cx="{x}" cy="{top:.1f}" rx="{r*0.46:.1f}" ry="{ry*0.46:.1f}" fill="none" '
               f'stroke="#000000" stroke-opacity="0.22"/>')
    out.append(f'<ellipse cx="{x}" cy="{top:.1f}" rx="{r:.1f}" ry="{ry:.1f}" fill="none" '
               f'stroke="#FFFFFF" stroke-opacity="0.12"/>')
    out.append('</g>')
    return "\n".join(out)


# ---- framing --------------------------------------------------------------
def commit_line(y=Y_COMMIT, on=False, dash=True):
    """The line a drag must cross before it counts."""
    if on:
        return (f'<ellipse cx="{W/2}" cy="{y}" rx="200" ry="34" fill="url(#glowBrass)"/>'
                f'<rect x="{MARGIN}" y="{y}" width="{W-2*MARGIN}" height="1.5" fill="{BRASS}"/>')
    d = ' stroke-dasharray="4 7"' if dash else ''
    return (f'<line x1="{MARGIN}" y1="{y}" x2="{W-MARGIN}" y2="{y}" stroke="{BRASS}" '
            f'stroke-opacity="0.28" stroke-width="1"{d} stroke-linecap="round"/>')


def haptic(cx, cy, color=BRASS, op=0.5):
    """Two arcs either side of a point: the vibrate cue that rides an action."""
    return (f'<g stroke="{color}" stroke-opacity="{op}" stroke-width="1.6" fill="none" stroke-linecap="round">'
            f'<path d="M{cx-11} {cy-7} a10 10 0 0 0 0 14"/>'
            f'<path d="M{cx+11} {cy-7} a10 10 0 0 1 0 14"/></g>')


def thumb(cx, cy, w=86, h=108, rot=-8, op=0.20):
    """A fingertip silhouette: soft pad plus the wrist edge."""
    out = [f'<g transform="translate({cx} {cy}) rotate({rot})" opacity="{op}">']
    out.append(f'<path d="M0 {-h*0.42:.0f} c{w*0.30:.0f} 0 {w*0.46:.0f} {h*0.16:.0f} {w*0.46:.0f} {h*0.28:.0f} '
               f'c0 {h*0.24:.0f} {-w*0.22:.0f} {h*0.36:.0f} {-w*0.46:.0f} {h*0.36:.0f} '
               f'c{-w*0.24:.0f} 0 {-w*0.46:.0f} {-h*0.14:.0f} {-w*0.46:.0f} {-h*0.34:.0f} '
               f'c0 {-h*0.16:.0f} {w*0.14:.0f} {-h*0.30:.0f} {w*0.46:.0f} {-h*0.30:.0f}Z" fill="{IVORY}"/>')
    out.append('</g>')
    return "\n".join(out)


def soft_shadow(cx, cy, rx, ry, op=1.0):
    return (f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="url(#soft)" opacity="{op}"/>')
