import https from 'node:https'
import fs from 'node:fs'
const base='https://raw.githubusercontent.com/yuma-seno/palm/business-docs/designs/111/'
const files=['palm-home.svg','palm-home-me.svg','palm-icon.svg','palm-icon-maskable.svg','palm-screens.png']
for (const f of files) {
  await new Promise((res,rej)=>https.get(base+f,r=>{
    if(r.statusCode!==200){console.error(f,r.statusCode);return rej(new Error('status'))}
    const w=fs.createWriteStream('/tmp/atomaton-workspace/design2/'+f);r.pipe(w);w.on('finish',()=>{console.log(f,fs.statSync('/tmp/atomaton-workspace/design2/'+f).size);res()})
  }).on('error',rej))
}
