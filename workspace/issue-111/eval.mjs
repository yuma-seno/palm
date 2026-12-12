import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import WebSocket from '/home/runner/work/palm/palm/node_modules/ws/index.js'
const [url,w,h,exprPath] = process.argv.slice(2)
const expression = readFileSync(exprPath,'utf8')
const port = 9500 + Math.floor(Math.random()*150)
const chrome = spawn('/usr/bin/chromium',['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--force-device-scale-factor=1',`--remote-debugging-port=${port}`,`--user-data-dir=/tmp/atomaton-workspace/chrome-ev-${port}`,'about:blank'],{stdio:'ignore'})
let version
for (let i=0;i<200;i++){ try { version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); break } catch { await new Promise(r=>setTimeout(r,100)) } }
const ws = new WebSocket(version.webSocketDebuggerUrl)
await new Promise((r,j)=>{ws.once('open',r);ws.once('error',j)})
let next=0; const pending=new Map()
ws.on('message',(raw)=>{const m=JSON.parse(raw.toString()); if(m.id!==undefined&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}})
const send=(method,params={},sessionId)=>new Promise((res,rej)=>{const id=++next;pending.set(id,(m)=>m.error?rej(new Error(JSON.stringify(m.error))):res(m.result));ws.send(JSON.stringify({id,method,params,sessionId}))})
const {targetId}=await send('Target.createTarget',{url:'about:blank'})
const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true})
await send('Page.enable',{},sessionId)
await send('Runtime.enable',{},sessionId)
await send('Emulation.setDeviceMetricsOverride',{width:+w,height:+h,deviceScaleFactor:1,mobile:false},sessionId)
await send('Page.navigate',{url},sessionId)
await new Promise(r=>setTimeout(r,2500))
const res=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true},sessionId)
if(res.exceptionDetails) console.log(JSON.stringify(res.exceptionDetails))
else console.log(JSON.stringify(res.result.value,null,1))
ws.close(); chrome.kill('SIGKILL'); process.exit(0)
