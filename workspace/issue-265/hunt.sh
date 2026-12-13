#!/bin/bash
mkdir -p /tmp/atomaton-workspace/hunt
n=0
end=$((SECONDS+1500))
while [ $SECONDS -lt $end ]; do
  n=$((n+1))
  npx vitest run test/room.test.ts --reporter=json --outputFile=/tmp/atomaton-workspace/hunt/r$n.json >/dev/null 2>&1
  node -e '
  const fs=require("fs");
  try{
    const j=JSON.parse(fs.readFileSync(process.argv[1]));
    const rows=j.testResults.flatMap(f=>f.assertionResults.map(a=>({t:a.fullName,d:a.duration})));
    rows.sort((a,b)=>b.d-a.d);
    const max=rows[0].d;
    if(max>8000) console.log("SLOW", max+"ms", rows.slice(0,5).map(s=>`${s.d}ms ${s.t}`).join(" | "));
  }catch(e){console.log("ERR",e.message)}
  ' /tmp/atomaton-workspace/hunt/r$n.json
done
