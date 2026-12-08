#!/bin/bash
# sheet.sh <out.png> <cols> <css-width> <svg...>  — contact sheet, one look covers all
set -e
out="$1"; cols="$2"; cw="$3"; shift 3
tmp=$(mktemp -d)
i=0; cells=""
for f in "$@"; do
  abs="$(readlink -f "$f")"
  dims=$(python3 - "$abs" <<'PY'
import re,sys
s=open(sys.argv[1]).read(2000)
m=re.search(r'viewBox="([\d.\s,-]+)"',s)
n=[float(x) for x in re.split(r'[\s,]+',m.group(1).strip())]
print(int(round(n[2])),int(round(n[3])))
PY
)
  vw=$(echo $dims|cut -d' ' -f1); vh=$(echo $dims|cut -d' ' -f2)
  cw2=$cw; [ "$vw" -gt 500 ] && cw2=$((cw*3/2))
  ph=$(python3 -c "print(int(round($vh/$vw*$cw2)))")
  cells="$cells<div class=c><img src=\"file://$abs\" style=\"width:${cw2}px\"><div class=l>$(basename $f .svg)</div></div>"
  i=$((i+1))
done
cat > "$tmp/s.html" <<HTML
<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;background:#1a1a1a;font:11px/1.4 monospace;color:#aaa}
.grid{display:grid;grid-template-columns:repeat($cols,auto);gap:16px;padding:16px;justify-content:start}
.c img{display:block;border-radius:4px}
.l{padding-top:4px}
</style></head><body><div class=grid>$cells</div></body></html>
HTML
export XDG_DATA_HOME=/tmp/fonts-data XDG_CACHE_HOME=/tmp/fc-cache
chromium --headless --no-sandbox --disable-gpu --hide-scrollbars --screenshot="$out" \
  --window-size=1500,4000 "file://$tmp/s.html" >/dev/null 2>&1
rm -rf "$tmp"
echo "sheet $out"
