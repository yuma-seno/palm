# designs/111 table comparison harness (issue #149)

Measures the built app against the designer's PNGs at 390x844.

1. Start the dev server: `cd /home/runner/work/palm/palm && npm run dev -- --port 5199 --host 127.0.0.1 &` (log to /tmp/d149/vite.log).
2. `node shoot.mjs 05 06 06n 07` — headless Chromium (port 9444, device scale 2),
   screenshots each `?s=NN` to /tmp/d149/shot-NN.png and prints a DOM geometry probe.
   It injects `font.css` (the designer's packaged Noto Sans JP, family `Palm`) first:
   this runner has no CJK font, so without it every Japanese glyph is measured in a
   fallback and the ink boxes are not comparable.
3. `node compare.mjs` — ink boxes of each element, design vs built, in design px.
4. `node montage.mjs strip out.png shot-05.png shot-06.png ...` (or
   `node montage.mjs pair out.png design.png shot.png x y w h`) to look at them.

`design-palm-table{,-wait,-check,-peek}.png` are the four design states;
`gen.py` is the designer's own SVG generator and is where the numbers came from.

Known differences that are outside #149: the card back is dark where the design's is
paper (src/ui/Card.tsx), the face's rank/pip sit at 0.78/0.82 of the height where the
design has ~0.65/0.70, the BTN badge is 52 tall where the design has 48, and the top
edge line sits at `--safe-top` (59 in the gallery) while the mock draws it at y0.
