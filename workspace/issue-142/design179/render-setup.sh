#!/bin/sh
# A Japanese face for chromium, for looking at this design's PNGs.
#
# The run image ships no CJK font (`fc-list :lang=ja` is empty), so every glyph
# would render as nothing. /tmp does not survive a run, so this is run first.
#
#   sh render-setup.sh
#   FONTCONFIG_FILE=/tmp/font.conf node render.mjs out/x.svg png/x.png 2
set -eu
mkdir -p /tmp/font-ttf && cd /tmp/font-ttf
[ -d node_modules ] || (npm init -y >/dev/null 2>&1 && npm i @expo-google-fonts/noto-sans-jp --no-audit --no-fund)
mkdir -p fonts
cp -f node_modules/@expo-google-fonts/noto-sans-jp/*/NotoSansJP_*.ttf fonts/
cat > /tmp/font.conf <<'EOF'
<?xml version="1.0"?>
<!DOCTYPE fontconfig SYSTEM "fonts.dtd">
<fontconfig>
  <dir>/tmp/font-ttf/fonts</dir>
  <cachedir>/tmp/fc-cache</cachedir>
  <include ignore_missing="yes">/etc/fonts/fonts.conf</include>
</fontconfig>
EOF
mkdir -p /tmp/fc-cache
FONTCONFIG_FILE=/tmp/font.conf fc-match "Noto Sans JP"
