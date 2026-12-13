#!/bin/bash
# render.sh <svg> <out.png> <width> <height>
svg="$1"; out="$2"; w="$3"; h="$4"
html="/tmp/atomaton-workspace/design/.wrap-$(basename "$svg" .svg).html"
cat > "$html" <<HTML
<!doctype html><html><body style="margin:0;background:#070708;width:${w}px;height:${h}px;overflow:hidden"><img src="$(basename "$svg")" width="${w}" style="display:block"></body></html>
HTML
google-chrome --headless --disable-gpu --no-sandbox --hide-scrollbars --force-device-scale-factor=1 \
  --window-size="${w},${h}" --screenshot="$out" "file://$html" 2>/dev/null
