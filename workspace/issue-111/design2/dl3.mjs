import https from 'node:https'
import fs from 'node:fs'
const base='https://raw.githubusercontent.com/yuma-seno/palm/business-docs/designs/111/'
const files=['palm-stats.svg','palm-stats-info.svg','palm-table.svg','palm-table-wait.svg','palm-table-raise.svg','palm-table-peek.svg','palm-showdown.svg','palm-direction.svg','palm-join.svg','palm-seat.svg','palm-wait.svg','palm-dealer.svg','palm-dealer-wait.svg']
for (const f of files) {
  await new Promise((res,rej)=>https.get(base+f,r=>{
    if(r.statusCode!==200){console.error(f,r.statusCode);return rej(new Error('status'))}
    const w=fs.createWriteStream('/tmp/atomaton-workspace/design2/'+f);r.pipe(w);w.on('finish',()=>{console.log(f,fs.statSync('/tmp/atomaton-workspace/design2/'+f).size);res()})
  }).on('error',rej))
}
