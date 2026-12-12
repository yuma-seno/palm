import { spawn } from 'node:child_process'
const BOARD='http://127.0.0.1:9222', ORIGIN='http://127.0.0.1:5199'
const sleep=(ms)=>new Promise(r=>setTimeout(r,ms))
const chromium=spawn('chromium',['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars','--remote-debugging-port=9222','--remote-allow-origins=*','about:blank'],{stdio:'ignore'})
async function target(){for(let i=0;i<100;i++){try{const l=await (await fetch(`${BOARD}/json/list`)).json();const p=l.find(e=>e.type==='page');if(p)return p}catch{}await sleep(200)}throw new Error('no page')}
function connect(url){const s=new WebSocket(url);let n=0;const w=new Map();s.addEventListener('message',e=>{const m=JSON.parse(e.data);const r=w.get(m.id);if(r===undefined)return;w.delete(m.id);r(m.result)});const open=new Promise(r=>s.addEventListener('open',r));const send=async(method,params={})=>{await open;const id=(n+=1);return new Promise(r=>{w.set(id,r);s.send(JSON.stringify({id,method,params}))})};return {send,close:()=>s.close()}}
const page=await target()
const {send,close}=connect(page.webSocketDebuggerUrl)
await send('Emulation.setDeviceMetricsOverride',{width:600,height:600,deviceScaleFactor:1,mobile:false})
await send('Page.navigate',{url:`${ORIGIN}/dev?s=01m`})
await sleep(2000)
const expr=`(() => {
  const col = [...document.querySelectorAll('div')].find(el => getComputedStyle(el).overflowY === 'auto')
  const c = col.getBoundingClientRect()
  const cs = getComputedStyle(col)
  const bar = [...document.querySelectorAll('div')].find(el => (el.innerText||'').includes('ホーム画面に追加') && el.getBoundingClientRect().height < 80)
  const b = bar && bar.getBoundingClientRect()
  return JSON.stringify({col:{top:c.top,bottom:c.bottom,h:c.height,pb:cs.paddingBottom,bb:cs.bottom,ov:cs.overflowY}, bar: b && {top:b.top,bottom:b.bottom}})
})()`
const a=await send('Runtime.evaluate',{expression:expr,returnByValue:true})
console.log(a.result.value)
close();chromium.kill()
