import fs from 'node:fs'
const OUT='/tmp/atomaton-workspace/design/out'
const base='file:///tmp/atomaton-workspace/design/out'
const font=fs.readFileSync('/tmp/atomaton-workspace/design/font.css','utf8')
const shots=[
 ['01','ホーム','palm-home.png'],
 ['02','友達を呼ぶ','palm-create.png'],
 ['03','参加','palm-join.png'],
 ['04','着席','palm-wait.png'],
 ['05','対局','palm-table.png'],
 ['06','レイズ','palm-table-raise.png'],
 ['07','待ち','palm-table-wait.png'],
 ['08','ディーラー','palm-table-dealer.png'],
 ['09','ショーダウン','palm-showdown.png'],
 ['10','ボード','palm-board.png'],
]
const W=1300, H=2140, CW=260, CH=563, GX=24, GY=26
const x0=(W-4*CW-3*GX)/2
let cells=''
shots.forEach(([n,label,file],i)=>{
  const col=i%4, row=Math.floor(i/4)
  const x=x0+col*(CW+GX), y=250+row*(CH+34+GY)
  const landscape=file==='palm-board.png'
  const img=landscape
    ? `<img src="${base}/${file}" style="width:${CW}px;height:${CW*780/1688}px;margin-top:${(CH-CW*780/1688)/2}px;border-radius:6px">`
    : `<img src="${base}/${file}" style="width:${CW}px;height:${CH}px;border-radius:6px">`
  cells+=`<div style="position:absolute;left:${x}px;top:${y}px;width:${CW}px;height:${CH}px;display:flex;align-items:center;justify-content:center">${img}</div>
  <div style="position:absolute;left:${x}px;top:${y+CH+12}px;width:${CW}px;font-size:12px;letter-spacing:0.06em;color:#F2F0EA"><span style="color:#7A7A80;margin-right:8px">${n}</span>${label}</div>`
})
const html=`<!doctype html><html><head><meta charset="utf-8"><style>${font}
*{box-sizing:border-box}body{margin:0;background:#070708;font-family:Palm,'Noto Sans JP',sans-serif}
</style></head><body style="width:${W}px;height:${H}px;position:relative">
<div style="position:absolute;left:${x0}px;top:72px;font-size:11px;letter-spacing:0.22em;color:#7A7A80">PALM POKER / SCREENS</div>
<div style="position:absolute;left:${x0-2}px;top:118px;font-size:40px;font-weight:300;letter-spacing:-0.02em;color:#F2F0EA">画面一覧</div>
<div style="position:absolute;left:${x0}px;top:186px;font-size:13px;color:#9A999E">自分の画面と、卓のボード</div>
${cells}
</body></html>`
fs.writeFileSync('/tmp/atomaton-workspace/design/sheet.html',html)
console.log('sheet written', W, H)
