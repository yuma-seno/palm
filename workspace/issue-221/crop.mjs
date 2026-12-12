import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
const BOARD='http://127.0.0.1:9222'
const ORIGIN='http://127.0.0.1:5199'
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms))
const chromium=spawn('chromium',['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--remote-debugging-port=9222','--remote-allow-origins=*','about:blank'],{stdio:'ignore'})
async function target(){for(let i=0;i<100;i++){try{const l=await (await fetch(`${BOARD}/json/list`)).json();const p=l.find(e=>e.type==='page');if(p)return p}catch{}await sleep(200)}throw new Error('no page')}
function connect(url){const s=new WebSocket(url);let n=0;const w=new Map();s.addEventListener('message',e=>{const m=JSON.parse(e.data);const r=w.get(m.id);if(r===undefined)return;w.delete(m.id);r(m.result)});const open=new Promise(r=>s.addEventListener('open',r));const send=async(method,params={})=>{await open;const id=(n+=1);return new Promise(r=>{w.set(id,r);s.send(JSON.stringify({id,method,params}))})};return {send,close:()=>s.close()}}
const page=await target()
const {send,close}=connect(page.webSocketDebuggerUrl)
await send('Emulation.setUserAgentOverride',{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'})
const [w,h]=process.argv[2].split('x').map(Number)
const screen=process.argv[3]
const [x,y,cw,ch]=process.argv[4].split(',').map(Number)
await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false})
await send('Page.navigate',{url:`${ORIGIN}/dev?s=${screen}`})
await sleep(2000)
const {data}=await send('Page.captureScreenshot',{format:'png',clip:{x,y,width:cw,height:ch,scale:2}})
writeFileSync(process.argv[5],Buffer.from(data,'base64'))
close();chromium.kill()
