import { readFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import WebSocket from '/home/runner/work/palm/palm/node_modules/ws/index.js'
const [a,b] = process.argv.slice(2)
const port = 9900 + Math.floor(Math.random()*90)
const chrome = spawn('/usr/bin/chromium',['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${port}`,`--user-data-dir=/tmp/atomaton-workspace/chrome-bb-${port}`,'about:blank'],{stdio:'ignore'})
let version
for (let i=0;i<200;i++){ try { version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); break } catch { await new Promise(r=>setTimeout(r,100)) } }
const ws = new WebSocket(version.webSocketDebuggerUrl)
await new Promise((r,j)=>{ws.once('open',r);ws.once('error',j)})
let next=0; const pending=new Map()
ws.on('message',(raw)=>{const m=JSON.parse(raw.toString()); if(m.id!==undefined&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}})
const send=(method,params={},sessionId)=>new Promise((res,rej)=>{const id=++next;pending.set(id,(m)=>m.error?rej(new Error(JSON.stringify(m.error))):res(m.result));ws.send(JSON.stringify({id,method,params,sessionId}))})
const {targetId}=await send('Target.createTarget',{url:'about:blank'})
const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true})
await send('Runtime.enable',{},sessionId)
const aUrl='data:image/png;base64,'+readFileSync(a).toString('base64')
const bUrl='data:image/png;base64,'+readFileSync(b).toString('base64')
const expression=`(async()=>{
 const load=(src)=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=src})
 const [ia,ib]=await Promise.all([load(${JSON.stringify(aUrl)}),load(${JSON.stringify(bUrl)})])
 const px=(img)=>{const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const x=c.getContext('2d');x.drawImage(img,0,0);return x.getImageData(0,0,img.width,img.height).data}
 const da=px(ia),db=px(ib)
 const rows={}, cols={}
 let minX=1e9,minY=1e9,maxX=-1,maxY=-1
 for(let i=0;i<da.length;i+=4){
  const d=Math.max(Math.abs(da[i]-db[i]),Math.abs(da[i+1]-db[i+1]),Math.abs(da[i+2]-db[i+2]))
  if(d>0){const x=(i/4)%ia.width,y=Math.floor((i/4)/ia.width);minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);rows[y]=(rows[y]??0)+1;cols[x]=(cols[x]??0)+1}
 }
 const samples=[]
 for(let i=0;i<da.length;i+=4){const d=Math.max(Math.abs(da[i]-db[i]),Math.abs(da[i+1]-db[i+1]),Math.abs(da[i+2]-db[i+2])); if(d>0&&samples.length<12){samples.push({x:(i/4)%ia.width,y:Math.floor((i/4)/ia.width),a:[da[i],da[i+1],da[i+2]],b:[db[i],db[i+1],db[i+2]]})}}
 return {bbox:[minX,minY,maxX,maxY],rowCount:Object.keys(rows).length,rows:Object.entries(rows).slice(0,20),samples}
})()`
const res=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true},sessionId)
console.log(JSON.stringify(res.result.value,null,1))
ws.close(); chrome.kill('SIGKILL'); process.exit(0)
