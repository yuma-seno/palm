import https from 'node:https'
import fs from 'node:fs'
const base='https://raw.githubusercontent.com/yuma-seno/palm/business-docs/designs/111/'
const files=['palm-table.png','palm-table-wait.png','palm-table-peek.png','palm-stats.png','palm-stats-info.png','palm-table-raise.png']
for (const f of files) await new Promise((res,rej)=>https.get(base+f,r=>{
  if(r.statusCode!==200) return rej(new Error(f+' '+r.statusCode))
  const w=fs.createWriteStream('/tmp/atomaton-workspace/design2/'+f); r.pipe(w); w.on('finish',res)
}).on('error',rej))
console.log('ok')
