#!/bin/bash
end=$((SECONDS+1250))
while [ $SECONDS -lt $end ]; do
  npx vitest run test/room.test.ts 2>&1 | tee /tmp/atomaton-workspace/hunt3/out$SECONDS.log | grep -q "until-stall" || true
  grep -q "until-stall" /tmp/atomaton-workspace/hunt3/out*.log 2>/dev/null && { echo CAPTURED; break; }
done
