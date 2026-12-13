#!/bin/bash
end=$((SECONDS+1300))
while [ $SECONDS -lt $end ]; do
  npx vitest run test/room.test.ts 2>&1 | tee /tmp/atomaton-workspace/hunt2/out$SECONDS.log | grep -q "until-stall.*log has" || true
  grep -l "until-stall.*log has" /tmp/atomaton-workspace/hunt2/*.log 2>/dev/null | head -1 | grep -q . && { echo "STALL CAPTURED"; break; }
done
