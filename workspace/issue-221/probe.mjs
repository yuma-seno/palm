import { spawn } from 'node:child_process'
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
const screen=process.argv[3]??'09'
await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false})
await send('Page.navigate',{url:`${ORIGIN}/dev?s=${screen}`})
await sleep(2000)
const expr=`(() => {
  const frame=document.querySelector('.frame')
  const fr=frame.getBoundingClientRect()
  const out={frame:{w:fr.width,h:fr.height}, u:getComputedStyle(frame).getPropertyValue('--u')}
  const num=document.querySelector('.num')
  if(num){const r=num.getBoundingClientRect();out.num={w:r.width,h:r.height,top:r.top,fh:getComputedStyle(num).fontSize,text:num.textContent.slice(0,10)}}
  for(const el of document.querySelectorAll('.screen div')){
    const t=el.textContent.slice(0,8)
    if(t.startsWith('スタック')){const r=el.getBoundingClientRect();out.stack={top:r.top,h:r.height,text:t}}
    if(t.startsWith('あなたが次')||t.startsWith('まもなく')||t.startsWith('勝った人')){const r=el.getBoundingClientRect();out.wait={top:r.top,h:r.height}}
  }
  const cards=[...document.querySelectorAll('.screen div[style*="position:relative"]')].map(el=>{const r=el.getBoundingClientRect();return {top:r.top,w:r.width,h:r.height}})
  out.cardRows=cards.slice(0,4)
  return out
})()`
const answer=await send('Runtime.evaluate',{expression:expr,returnByValue:true})
console.log(JSON.stringify(answer.result.value,null,1))
close();chromium.kill()
