#!/bin/bash
# Measure the screen with the title after the column (HEAD), then restore the fix.
set -u
cd /home/runner/work/palm/palm || exit 1
cp src/screens/Stats.tsx /tmp/atomaton-workspace/Stats.fixed.tsx || exit 1
restore() { cp /tmp/atomaton-workspace/Stats.fixed.tsx src/screens/Stats.tsx; }
trap restore EXIT

git show HEAD:src/screens/Stats.tsx > src/screens/Stats.tsx || exit 1
sleep 3

cd /tmp/atomaton-workspace || exit 1
rm -rf chrome-profile
chromium --headless=new --no-sandbox --disable-gpu --disable-dev-shm-usage \
  --remote-debugging-port=9222 --user-data-dir=/tmp/atomaton-workspace/chrome-profile about:blank \
  > chrome.log 2>&1 &
CHROME=$!
sleep 5
echo "=== title AFTER the column (the state before this change) ==="
node /tmp/atomaton-workspace/measure.mjs 'http://localhost:5199/dev?s=12'
STATUS=$?
kill $CHROME 2>/dev/null
exit $STATUS
