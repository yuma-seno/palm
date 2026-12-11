import fs from 'node:fs'
const font=fs.readFileSync('/tmp/atomaton-workspace/design/font.css','utf8')
const base='file:///tmp/atomaton-workspace/design/out'
const html=`<!doctype html><html><head><meta charset="utf-8"><style>${font}
*{box-sizing:border-box}body{margin:0;background:#070708;font-family:Palm,'Noto Sans JP',sans-serif}
.panel{position:absolute;top:126px;width:390px;height:844px;border-radius:8px;overflow:hidden;border:1px solid rgba(242,240,234,0.08)}
</style></head><body style="width:860px;height:1010px;position:relative">
<div style="position:absolute;left:30px;top:52px;font-size:11px;letter-spacing:0.22em;color:#7A7A80">PALM POKER / TABLE</div>
<div style="position:absolute;left:30px;top:86px;font-size:13px;color:#9A999E">いまの対局画面と、提案</div>
<div style="position:absolute;left:30px;top:112px;font-size:11px;color:#F2F0EA">いま</div>
<div style="position:absolute;left:450px;top:112px;font-size:11px;color:#F2F0EA">提案</div>
<div class="panel" style="left:30px;background-image:url(${base}/compare-table.png);background-size:804px 844px;background-position:left top"></div>
<div class="panel" style="left:450px;background-image:url(${base}/palm-table.png);background-size:390px 844px"></div>
</body></html>`
fs.writeFileSync('/tmp/atomaton-workspace/design/compare.html',html)
console.log('ok')
