#!/bin/bash
cd /tmp/atomaton-workspace/design2
for f in "$@"; do
  /usr/bin/chromium --headless=new --no-sandbox --disable-gpu --hide-scrollbars --force-device-scale-factor=2 --window-size=390,844 --screenshot=$f.png file:///tmp/atomaton-workspace/design2/$f.svg 2>/dev/null
done
