set -e
OUT=/tmp/atomaton-workspace/design/out
CH="/usr/bin/chromium --headless=new --no-sandbox --disable-gpu --hide-scrollbars"
shot() { $CH --force-device-scale-factor=$3 --window-size=$2 --screenshot=$OUT/$1.png file://$OUT/$1.svg 2>/dev/null; }
for n in palm-home palm-home-me palm-join palm-seat palm-wait palm-table palm-table-raise palm-table-peek palm-table-wait palm-showdown palm-stats palm-stats-info; do shot $n 390,844 2; done
shot palm-dealer-wait 844,390 2
shot palm-dealer 844,390 2
shot palm-direction 1200,1800 1
shot palm-numbers 1200,1240 1
shot palm-motion 1200,1240 1
shot palm-icon 512,512 1
$CH --force-device-scale-factor=1 --window-size=512,512 --screenshot=$OUT/palm-icon-512.png file://$OUT/palm-icon.svg 2>/dev/null
$CH --force-device-scale-factor=1 --window-size=180,180 --screenshot=$OUT/palm-icon-180.png file://$OUT/palm-icon.svg 2>/dev/null
$CH --force-device-scale-factor=1 --window-size=24,24 --screenshot=$OUT/palm-icon-24.png file://$OUT/palm-icon.svg 2>/dev/null
$CH --force-device-scale-factor=1 --window-size=512,512 --screenshot=$OUT/palm-icon-maskable.png file://$OUT/palm-icon-maskable.svg 2>/dev/null
echo RENDER_OK
