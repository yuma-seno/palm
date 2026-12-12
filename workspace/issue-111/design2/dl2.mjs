import https from 'node:https'
import fs from 'node:fs'
const base='https://raw.githubusercontent.com/yuma-seno/palm/business-docs/designs/111/'
const files=['palm-join.png','palm-seat.png','palm-wait.png','palm-table.png','palm-table-raise.png','palm-table-peek.png','palm-table-wait.png','palm-showdown.png','palm-stats.png','palm-stats-info.png','palm-dealer-wait.png','palm-dealer.png']
for (const f of files) {
  await new Promise((res,rej)=>https.get(base+f,r=>{
    if(r.statusCode!==200){console.error(f,r.statusCode);return rej(new Error('status'))}
    const w=fs.createWriteStream('/tmp/atomaton-workspace/design2/out/'+f);r.pipe(w);w.on('finish',res)
  }).on('error',rej))
}
console.log('downloaded', files.length)
