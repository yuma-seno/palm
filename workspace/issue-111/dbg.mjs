import { spawn } from 'node:child_process'
import WebSocket from '/home/runner/work/palm/palm/node_modules/ws/index.js'
const port = 9777
const chrome = spawn('/usr/bin/chromium', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',`--remote-debugging-port=${port}`,`--user-data-dir=/tmp/atomaton-workspace/chrome-dbg`,'about:blank'],{stdio:'ignore'})
let version
for (let i=0;i<200;i++){ try { version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); break } catch { await new Promise(r=>setTimeout(r,100)) } }
const ws = new WebSocket(version.webSocketDebuggerUrl)
await new Promise((r,j)=>{ws.once('open',r);ws.once('error',j)})
let next=0; const pending=new Map()
ws.on('message',(raw)=>{const m=JSON.parse(raw.toString()); if(m.id!==undefined&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}})
const send=(method,params={},sessionId)=>new Promise((res,rej)=>{const id=++next;pending.set(id,(m)=>m.error?rej(new Error(method+': '+JSON.stringify(m.error))):res(m.result));ws.send(JSON.stringify({id,method,params,sessionId}))})
const {targetId}=await send('Target.createTarget',{url:'about:blank'})
const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true})
await send('Page.enable',{},sessionId); await send('Runtime.enable',{},sessionId)
await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:false},sessionId)
await send('Page.navigate',{url:'http://127.0.0.1:5199/dev?s=12'},sessionId)
await new Promise(r=>setTimeout(r,4000))
const res=await send('Runtime.evaluate',{expression:`JSON.stringify({url:location.href, html:document.body.innerHTML.slice(0,1200)})`,returnByValue:true},sessionId)
console.log(res.result.value)
ws.close(); chrome.kill('SIGKILL'); process.exit(0)
