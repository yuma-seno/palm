#!/bin/bash
# render.sh <svg> <out.png> [css-width]
set -e
svg="$(readlink -f "$1")"; out="$2"; w="${3:-}"
dims=$(python3 - "$svg" <<'PY'
import re,sys
s=open(sys.argv[1]).read(2000)
m=re.search(r'viewBox="([\d.\s,-]+)"',s)
n=[float(x) for x in re.split(r'[\s,]+',m.group(1).strip())]
print(int(round(n[2])),int(round(n[3])))
PY
)
vw=$(echo $dims | cut -d' ' -f1); vh=$(echo $dims | cut -d' ' -f2)
w=${w:-$vw}
ph=$(python3 -c "print(int(round($vh/$vw*$w)))")
tmp=$(mktemp -d)
cat > "$tmp/p.html" <<HTML
<!doctype html><html><head><meta charset="utf-8">
<style>html,body{margin:0;padding:0;background:#000}img{display:block;width:${w}px}</style>
</head><body><img src="file://$svg"></body></html>
HTML
export XDG_DATA_HOME=/tmp/fonts-data XDG_CACHE_HOME=/tmp/fc-cache
chromium --headless --no-sandbox --disable-gpu --hide-scrollbars --force-device-scale-factor=${4:-2} \
  --window-size="${w},${ph}" --screenshot="$out" "file://$tmp/p.html" >/dev/null 2>&1
rm -rf "$tmp"
echo "rendered $out ($w x $ph @${4:-2}x)"
