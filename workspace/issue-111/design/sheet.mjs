import fs from 'node:fs'
const base='file:///tmp/atomaton-workspace/design/out'
const font=fs.readFileSync('/tmp/atomaton-workspace/design/font.css','utf8')
const phones=[
 ['01','ホーム','palm-home.png'],
 ['02','ホーム（ログイン後）','palm-home-me.png'],
 ['03','参加','palm-join.png'],
 ['04','着席','palm-wait.png'],
 ['05','対局','palm-table.png'],
 ['06','レイズ','palm-table-raise.png'],
 ['07','手札と役','palm-table-peek.png'],
 ['08','番を待つ','palm-table-wait.png'],
]
const W=1300, CW=260, CH=563, GX=24, GY=26
const x0=(W-4*CW-3*GX)/2
const rowY=(r)=>250+r*(CH+34+GY)
let cells=''
phones.forEach(([n,label,file],i)=>{
  const col=i%4, row=Math.floor(i/4)
  const x=x0+col*(CW+GX), y=rowY(row)
  cells+=`<div style="position:absolute;left:${x}px;top:${y}px;width:${CW}px;height:${CH}px"><img src="${base}/${file}" style="width:${CW}px;height:${CH}px;border-radius:6px"></div>
  <div style="position:absolute;left:${x}px;top:${y+CH+12}px;width:${CW}px;font-size:12px;letter-spacing:0.06em;color:#F2F0EA"><span style="color:#7A7A80;margin-right:8px">${n}</span>${label}</div>`
})
// the third row: the showdown phone, then the two dealer screens stacked in the second column
const y3=rowY(2)
const dw=560, dh=dw*780/1688
cells+=`<div style="position:absolute;left:${x0}px;top:${y3}px;width:${CW}px;height:${CH}px"><img src="${base}/palm-showdown.png" style="width:${CW}px;height:${CH}px;border-radius:6px"></div>
<div style="position:absolute;left:${x0}px;top:${y3+CH+12}px;width:${CW}px;font-size:12px;letter-spacing:0.06em;color:#F2F0EA"><span style="color:#7A7A80;margin-right:8px">09</span>ショーダウン</div>`
;[['10','ディーラー（待機）','palm-dealer-wait.png'],['11','ディーラー（ハンド中）','palm-dealer.png']].forEach(([n,label,file],i)=>{
  const x=x0+CW+36
  const y=y3+i*(dh+34)
  cells+=`<div style="position:absolute;left:${x}px;top:${y}px;width:${dw}px;height:${dh}px"><img src="${base}/${file}" style="width:${dw}px;height:${dh}px;border-radius:6px"></div>
  <div style="position:absolute;left:${x}px;top:${y+dh+12}px;width:${dw}px;font-size:12px;letter-spacing:0.06em;color:#F2F0EA"><span style="color:#7A7A80;margin-right:8px">${n}</span>${label}</div>`
})
const H=Math.ceil(y3+CH+44)
const html=`<!doctype html><html><head><meta charset="utf-8"><style>${font}
*{box-sizing:border-box}body{margin:0;background:#070708;font-family:Palm,'Noto Sans JP',sans-serif}
</style></head><body style="width:${W}px;height:${H}px;position:relative">
<div style="position:absolute;left:${x0}px;top:72px;font-size:11px;letter-spacing:0.22em;color:#7A7A80">PALM POKER / SCREENS</div>
<div style="position:absolute;left:${x0-2}px;top:118px;font-size:40px;font-weight:300;letter-spacing:-0.02em;color:#F2F0EA">画面一覧</div>
<div style="position:absolute;left:${x0}px;top:186px;font-size:13px;color:#9A999E">自分の席の画面と、卓の中央の画面</div>
${cells}
</body></html>`
fs.writeFileSync('/tmp/atomaton-workspace/design/sheet.html',html)
console.log('sheet written', W, H)
